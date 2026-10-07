package com.workshop.ledger.data

import org.json.JSONException
import org.json.JSONObject

// --------------------------------------------------------------------------- JSON helpers
// org.json returns the literal string "null" from optString() for JSON null, so these helpers
// are used everywhere instead of the raw opt* accessors.

internal fun JSONObject.strOrNull(key: String): String? = if (isNull(key)) null else opt(key)?.toString()

internal fun JSONObject.numOrNull(key: String): Double? =
    (opt(key) as? Number)?.toDouble()?.takeIf { it.isFinite() }

internal fun JSONObject.boolOr(key: String, default: Boolean): Boolean = (opt(key) as? Boolean) ?: default

internal fun JSONObject.longOr(key: String, default: Long): Long = (opt(key) as? Number)?.toLong() ?: default

/**
 * Validates a full multi-project state document before it may touch the database.
 * Uses pure org.json; no external libraries.
 */
object StateValidator {

    const val MAX_IMPORT_BYTES: Long = 64L * 1024L * 1024L
    const val MIN_PROJECTS = 1
    const val MAX_PROJECTS = 100

    private const val MAX_NAME_LENGTH = 200
    private const val MAX_DESCRIPTION_LENGTH = 2000
    private const val MAX_ISSUES = 40
    private const val MAX_HOURS = 24.0

    private val ID_REGEX = Regex("^[A-Za-z0-9_.-]{1,64}$")
    private val JALALI_DATE_REGEX = Regex("^(\\d{4})/(0[1-9]|1[0-2])/(0[1-9]|[12]\\d|3[01])$")

    private val USER_TYPES = setOf("master", "apprentice", "custom")
    private val TRANSFER_KINDS = setOf("peer", "advance")
    private val ADJUSTMENT_KINDS = setOf("bonus", "penalty", "assistance", "settle")
    private val ONBOARDING_VALUES = setOf("completed", "skipped")
    private val PROFIT_BASES = setOf("cash", "commitment")
    private val THEMES = setOf("system", "light", "dark")

    /** [errors] block the save, [warnings] (e.g. orphan records) are reported but tolerated. */
    data class Result(
        val ok: Boolean,
        val errors: List<String>,
        val warnings: List<String>,
        val root: JSONObject?
    )

    private class Issues {
        val errors = ArrayList<String>()
        val warnings = ArrayList<String>()

        fun error(message: String) {
            if (errors.size < MAX_ISSUES) errors.add(message)
        }

        fun warn(message: String) {
            if (warnings.size < MAX_ISSUES) warnings.add(message)
        }
    }

    private class ProjectScope(
        val label: String,
        val userIds: Set<String>,
        val categoryIds: Set<String>
    )

    // --------------------------------------------------------------------------- entry point
    fun validate(raw: String, maxBytes: Long = MAX_IMPORT_BYTES): Result {
        if (raw.isBlank()) return failure("داده‌ای برای ذخیره ارسال نشده است")
        if (utf8Length(raw, maxBytes) > maxBytes) {
            return failure("حجم داده از سقف مجاز ${maxBytes / (1024 * 1024)} مگابایت بیشتر است")
        }

        val root = try {
            JSONObject(raw)
        } catch (e: JSONException) {
            return failure("ساختار JSON نامعتبر است")
        }

        val issues = Issues()
        val projects = root.optJSONArray("projects")
        if (projects == null) {
            return failure("فهرست پروژه‌ها (projects) وجود ندارد")
        }
        if (projects.length() < MIN_PROJECTS || projects.length() > MAX_PROJECTS) {
            return failure("تعداد پروژه‌ها باید بین $MIN_PROJECTS تا $MAX_PROJECTS باشد")
        }

        val seenProjectIds = HashSet<String>()
        for (i in 0 until projects.length()) {
            val project = projects.optJSONObject(i)
            if (project == null) {
                issues.error("پروژه ${i + 1}: ساختار نامعتبر")
                continue
            }
            validateProject(project, i, seenProjectIds, issues)
        }

        val activeId = root.strOrNull("activeProjectId")
        if (!activeId.isNullOrBlank() && activeId !in seenProjectIds) {
            issues.warn("پروژه فعال در فهرست پروژه‌ها نیست و به اولین پروژه بازمی‌گردد")
        }
        if (!root.isNull("onboarding") && root.strOrNull("onboarding") !in ONBOARDING_VALUES) {
            issues.error("مقدار onboarding باید completed یا skipped باشد")
        }
        if (!root.isNull("coachDismissed") && root.opt("coachDismissed") !is Boolean) {
            issues.error("مقدار coachDismissed باید بولی باشد")
        }

        return Result(issues.errors.isEmpty(), issues.errors, issues.warnings, if (issues.errors.isEmpty()) root else null)
    }

    // --------------------------------------------------------------------------- project
    private fun validateProject(project: JSONObject, index: Int, seenIds: MutableSet<String>, issues: Issues) {
        val label = "پروژه ${index + 1}"
        val id = project.strOrNull("id").orEmpty()
        if (!ID_REGEX.matches(id)) {
            issues.error("$label: شناسه نامعتبر است")
            return
        }
        if (!seenIds.add(id)) {
            issues.error("$label: شناسه «$id» تکراری است")
            return
        }
        requireText(project, "name", label, MAX_NAME_LENGTH, issues)
        validateSettings(project.optJSONObject("settings"), label, issues)

        val userIds = HashSet<String>()
        forEachObject(project, "users", label, issues) { user ->
            val userId = user.strOrNull("id").orEmpty()
            when {
                !ID_REGEX.matches(userId) -> issues.error("$label: شناسه کاربر نامعتبر است")
                !userIds.add(userId) -> issues.error("$label: شناسه کاربر «$userId» تکراری است")
                else -> validateUser(user, label, issues)
            }
        }

        val categoryIds = HashSet<String>()
        forEachObject(project, "categories", label, issues) { category ->
            val categoryId = category.strOrNull("id").orEmpty()
            if (!ID_REGEX.matches(categoryId) || !categoryIds.add(categoryId)) {
                issues.error("$label: شناسه دسته‌بندی نامعتبر یا تکراری است")
            }
            requireText(category, "name", "$label/دسته", MAX_NAME_LENGTH, issues)
        }

        val scope = ProjectScope(label, userIds, categoryIds)
        validateWages(project, scope, issues)
        validateAttendance(project, scope, issues)
        validateExpenses(project, scope, issues)
        validateReceipts(project, scope, issues)
        validatePayouts(project, scope, issues)
        validateTransfers(project, scope, issues)
        validateAdjustments(project, scope, issues)
    }

    private fun validateSettings(settings: JSONObject?, label: String, issues: Issues) {
        if (settings == null) return
        for (key in listOf("rangeFrom", "rangeTo")) {
            val value = settings.strOrNull(key)
            if (!value.isNullOrEmpty() && !isJalaliDate(value)) issues.error("$label: تاریخ بازه ($key) نامعتبر است")
        }
        if (!settings.isNull("overtimeFactor")) {
            val factor = settings.numOrNull("overtimeFactor")
            if (factor == null || factor < 1.0 || factor > 5.0) issues.error("$label: ضریب اضافه‌کار باید بین ۱ تا ۵ باشد")
        }
        if (!settings.isNull("profitBasis") && settings.strOrNull("profitBasis") !in PROFIT_BASES) {
            issues.error("$label: مبنای سود نامعتبر است")
        }
        if (!settings.isNull("theme") && settings.strOrNull("theme") !in THEMES) {
            issues.error("$label: تم نامعتبر است")
        }
        if (!settings.isNull("locked") && settings.opt("locked") !is Boolean) {
            issues.error("$label: وضعیت قفل مالی باید بولی باشد")
        }
    }

    // --------------------------------------------------------------------------- users
    private fun validateUser(user: JSONObject, label: String, issues: Issues) {
        requireText(user, "name", "$label/کاربر", MAX_NAME_LENGTH, issues)
        val role = user.strOrNull("role")
        if (role != null && role.length > MAX_NAME_LENGTH) issues.error("$label/کاربر: عنوان نقش بیش از حد طولانی است")
        val type = user.strOrNull("type")
        if (type == null || type !in USER_TYPES) {
            issues.error("$label/کاربر «${user.strOrNull("name").orEmpty()}»: نوع کاربر باید master، apprentice یا custom باشد")
        }
        val factor = user.numOrNull("workFactor")
        if (factor == null || factor < 0.0) {
            issues.error("$label/کاربر «${user.strOrNull("name").orEmpty()}»: ضریب کارکرد (workFactor) نباید منفی یا نامعتبر باشد")
        }
        for (flag in listOf("active", "main")) {
            if (!user.isNull(flag) && user.opt(flag) !is Boolean) issues.error("$label/کاربر: مقدار $flag باید بولی باشد")
        }
    }

    // --------------------------------------------------------------------------- financial tables
    private fun validateWages(project: JSONObject, scope: ProjectScope, issues: Issues) {
        val ids = HashSet<String>()
        var orphans = 0
        forEachObject(project, "wages", scope.label, issues) { wage ->
            checkRecordId(wage, ids, "${scope.label}/نرخ", issues)
            checkAmount(wage, "rate", "${scope.label}/نرخ", issues)
            checkDate(wage, "effectiveDate", "${scope.label}/نرخ", issues)
            if (wage.strOrNull("userId") !in scope.userIds) orphans++
        }
        if (orphans > 0) issues.warn("${scope.label}: $orphans نرخ دستمزد یتیم (کاربر ناموجود)")
    }

    private fun validateAttendance(project: JSONObject, scope: ProjectScope, issues: Issues) {
        val attendance = project.optJSONObject("attendance") ?: return
        var orphans = 0
        val dates = attendance.keys()
        while (dates.hasNext()) {
            val date = dates.next()
            if (!isJalaliDate(date)) {
                issues.error("${scope.label}/حضور: تاریخ «$date» نامعتبر است")
                continue
            }
            val day = attendance.optJSONObject(date)
            if (day == null) {
                issues.error("${scope.label}/حضور $date: ساختار نامعتبر")
                continue
            }
            val userKeys = day.keys()
            while (userKeys.hasNext()) {
                val userId = userKeys.next()
                if (!isValidAttendanceValue(day.opt(userId))) {
                    issues.error("${scope.label}/حضور $date: مقدار کارکرد نامعتبر یا خارج از ۰ تا ۲۴ ساعت")
                }
                if (userId !in scope.userIds) orphans++
            }
        }
        if (orphans > 0) issues.warn("${scope.label}: $orphans رکورد حضور یتیم (کاربر ناموجود)")
    }

    private fun validateExpenses(project: JSONObject, scope: ProjectScope, issues: Issues) {
        val ids = HashSet<String>()
        var orphans = 0
        forEachObject(project, "expenses", scope.label, issues) { expense ->
            val label = "${scope.label}/هزینه"
            checkRecordId(expense, ids, label, issues)
            checkDate(expense, "date", label, issues)
            checkAmount(expense, "amount", label, issues)
            checkDescription(expense, label, issues)
            val payer = expense.strOrNull("payerId")
            if (!payer.isNullOrEmpty() && payer != "shared" && payer !in scope.userIds) orphans++
        }
        if (orphans > 0) issues.warn("${scope.label}: $orphans هزینه با پرداخت‌کننده ناموجود")
    }

    private fun validateReceipts(project: JSONObject, scope: ProjectScope, issues: Issues) {
        val ids = HashSet<String>()
        forEachObject(project, "receipts", scope.label, issues) { receipt ->
            val label = "${scope.label}/واریزی"
            checkRecordId(receipt, ids, label, issues)
            checkDate(receipt, "dateFrom", label, issues)
            checkDate(receipt, "dateTo", label, issues)
            val from = receipt.strOrNull("dateFrom")
            val to = receipt.strOrNull("dateTo")
            if (from != null && to != null && isJalaliDate(from) && isJalaliDate(to) && from > to) {
                issues.error("$label: تاریخ شروع بعد از تاریخ پایان است")
            }
            checkAmount(receipt, "amount", label, issues)
            checkDescription(receipt, label, issues)
        }
    }

    private fun validatePayouts(project: JSONObject, scope: ProjectScope, issues: Issues) {
        val ids = HashSet<String>()
        var orphans = 0
        forEachObject(project, "payouts", scope.label, issues) { payout ->
            val label = "${scope.label}/پرداختی"
            checkRecordId(payout, ids, label, issues)
            checkDate(payout, "date", label, issues)
            checkAmount(payout, "amount", label, issues)
            checkDescription(payout, label, issues)
            if (payout.strOrNull("userId") !in scope.userIds) orphans++
        }
        if (orphans > 0) issues.warn("${scope.label}: $orphans پرداختی یتیم (کاربر ناموجود)")
    }

    private fun validateTransfers(project: JSONObject, scope: ProjectScope, issues: Issues) {
        val ids = HashSet<String>()
        var orphans = 0
        forEachObject(project, "transfers", scope.label, issues) { transfer ->
            val label = "${scope.label}/انتقال"
            checkRecordId(transfer, ids, label, issues)
            checkDate(transfer, "date", label, issues)
            checkAmount(transfer, "amount", label, issues)
            checkDescription(transfer, label, issues)
            if (transfer.strOrNull("kind") !in TRANSFER_KINDS) issues.error("$label: نوع انتقال باید peer یا advance باشد")
            val from = transfer.strOrNull("fromId")
            val to = transfer.strOrNull("toId")
            if ((!from.isNullOrEmpty() && from !in scope.userIds) || (!to.isNullOrEmpty() && to !in scope.userIds)) orphans++
        }
        if (orphans > 0) issues.warn("${scope.label}: $orphans انتقال یتیم (کاربر ناموجود)")
    }

    private fun validateAdjustments(project: JSONObject, scope: ProjectScope, issues: Issues) {
        val ids = HashSet<String>()
        var orphans = 0
        forEachObject(project, "adjustments", scope.label, issues) { adjustment ->
            val label = "${scope.label}/تعدیل"
            checkRecordId(adjustment, ids, label, issues)
            checkDate(adjustment, "date", label, issues)
            checkAmount(adjustment, "amount", label, issues)
            checkDescription(adjustment, label, issues)
            if (adjustment.strOrNull("kind") !in ADJUSTMENT_KINDS) {
                issues.error("$label: نوع باید bonus، penalty، assistance یا settle باشد")
            }
            if (adjustment.strOrNull("userId") !in scope.userIds) orphans++
        }
        if (orphans > 0) issues.warn("${scope.label}: $orphans تعدیل یتیم (کاربر ناموجود)")
    }

    // --------------------------------------------------------------------------- primitives
    /** Jalali date `YYYY/MM/DD` (years 1200..1700, day within the month's maximum length). */
    fun isJalaliDate(value: String?): Boolean {
        if (value == null) return false
        val match = JALALI_DATE_REGEX.matchEntire(value) ?: return false
        val year = match.groupValues[1].toInt()
        val month = match.groupValues[2].toInt()
        val day = match.groupValues[3].toInt()
        if (year < 1200 || year > 1700) return false
        val maxDay = if (month <= 6) 31 else 30
        return day <= maxDay
    }

    /** Amounts must be finite, non-negative numbers (NaN / Infinity / negatives are rejected). */
    fun isValidAmount(value: Any?): Boolean {
        val number = value as? Number ?: return false
        val d = number.toDouble()
        return !d.isNaN() && !d.isInfinite() && d >= 0.0
    }

    private fun isValidAttendanceValue(value: Any?): Boolean = when (value) {
        is Number -> {
            val d = value.toDouble()
            d == 0.0 || d == 0.5 || d == 1.0
        }
        is JSONObject -> {
            val hours = (value.opt("h") as? Number)?.toDouble()
            value.strOrNull("t") == "h" && hours != null && !hours.isNaN() && hours >= 0.0 && hours <= MAX_HOURS
        }
        else -> false
    }

    private fun checkRecordId(record: JSONObject, seen: MutableSet<String>, label: String, issues: Issues) {
        val id = record.strOrNull("id").orEmpty()
        if (!ID_REGEX.matches(id)) issues.error("$label: شناسه نامعتبر است")
        else if (!seen.add(id)) issues.error("$label: شناسه «$id» تکراری است")
    }

    private fun checkDate(record: JSONObject, key: String, label: String, issues: Issues) {
        if (!isJalaliDate(record.strOrNull(key))) issues.error("$label: تاریخ ($key) باید به شکل YYYY/MM/DD معتبر باشد")
    }

    private fun checkAmount(record: JSONObject, key: String, label: String, issues: Issues) {
        if (!isValidAmount(record.opt(key))) issues.error("$label: مبلغ ($key) نباید منفی، تهی یا نامعتبر باشد")
    }

    private fun checkDescription(record: JSONObject, label: String, issues: Issues) {
        val text = record.strOrNull("description")
        if (text != null && text.length > MAX_DESCRIPTION_LENGTH) issues.error("$label: توضیحات بیش از حد طولانی است")
    }

    private fun requireText(record: JSONObject, key: String, label: String, max: Int, issues: Issues) {
        val text = record.strOrNull(key)
        if (text.isNullOrBlank()) issues.error("$label: فیلد $key الزامی است")
        else if (text.length > max) issues.error("$label: فیلد $key بیش از $max نویسه است")
    }

    private inline fun forEachObject(
        parent: JSONObject,
        key: String,
        label: String,
        issues: Issues,
        block: (JSONObject) -> Unit
    ) {
        val array = parent.optJSONArray(key) ?: return
        for (i in 0 until array.length()) {
            val item = array.optJSONObject(i)
            if (item == null) issues.error("$label/$key: عنصر ${i + 1} ساختار نامعتبر دارد") else block(item)
        }
    }

    private fun failure(message: String) = Result(false, listOf(message), emptyList(), null)

    /** UTF-8 size without allocating a byte array; stops early once [cap] is exceeded. */
    private fun utf8Length(text: CharSequence, cap: Long): Long {
        var bytes = 0L
        var i = 0
        while (i < text.length) {
            val c = text[i]
            bytes += when {
                c.code < 0x80 -> 1
                c.code < 0x800 -> 2
                Character.isHighSurrogate(c) && i + 1 < text.length && Character.isLowSurrogate(text[i + 1]) -> {
                    i++
                    4
                }
                else -> 3
            }
            if (bytes > cap) return bytes
            i++
        }
        return bytes
    }
}
