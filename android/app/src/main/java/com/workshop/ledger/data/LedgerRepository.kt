package com.workshop.ledger.data

import androidx.room.withTransaction
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import org.json.JSONTokener
import java.util.concurrent.ConcurrentHashMap
import kotlin.math.abs
import kotlin.math.floor

/**
 * Coordinates Room (financial records) and DataStore (per-project settings and global flags).
 *
 * The front-end owns one multi-project JSON document:
 * `{version, activeProjectId, onboarding, coachDismissed, projects:[{id,name,createdAt,settings,
 * users,wages,attendance,expenses,receipts,payouts,transfers,adjustments,categories}]}`.
 *
 * To avoid rewriting megabytes on every debounce tick, a content hash is cached per project:
 * projects whose canonical JSON did not change are skipped completely.
 */
class LedgerRepository(
    private val database: LedgerDatabase,
    private val settings: SettingsRepository
) {

    private val dao = database.ledgerDao()

    /** projectId -> canonical content hash of the last state known to be persisted. */
    private val projectHashes = ConcurrentHashMap<String, Int>()

    // ------------------------------------------------------------------ blocking entry points
    fun readStoreBlocking(): String? = runBlocking(Dispatchers.IO) { readStore() }

    fun replaceStoreBlocking(raw: String): StateValidator.Result =
        runBlocking(Dispatchers.IO) { replaceStore(raw) }

    // ------------------------------------------------------------------ read
    /** Serialises every table into the front-end state JSON, or null when nothing is stored yet. */
    suspend fun readStore(): String? = withContext(Dispatchers.IO) {
        val projects = dao.getProjects()
        if (projects.isEmpty()) return@withContext null

        val users = dao.getAllUsers().groupBy { it.projectId }
        val wages = dao.getAllWages().groupBy { it.projectId }
        val attendance = dao.getAllAttendance().groupBy { it.projectId }
        val expenses = dao.getAllExpenses().groupBy { it.projectId }
        val receipts = dao.getAllReceipts().groupBy { it.projectId }
        val payouts = dao.getAllPayouts().groupBy { it.projectId }
        val transfers = dao.getAllTransfers().groupBy { it.projectId }
        val adjustments = dao.getAllAdjustments().groupBy { it.projectId }
        val categories = dao.getAllCategories().groupBy { it.projectId }
        val settingsByProject = settings.getAllProjectSettings()

        val projectsJson = JSONArray()
        val seenIds = HashSet<String>()
        for (project in projects) {
            val json = JSONObject()
                .put("id", project.id)
                .put("name", project.name)
                .put("createdAt", project.createdAt)
                .put("settings", parseObject(settingsByProject[project.id]))
                .put("users", array(users[project.id]) { userToJson(it) })
                .put("wages", array(wages[project.id]) { wageToJson(it) })
                .put("attendance", attendanceToJson(attendance[project.id].orEmpty()))
                .put("expenses", array(expenses[project.id]) { expenseToJson(it) })
                .put("receipts", array(receipts[project.id]) { receiptToJson(it) })
                .put("payouts", array(payouts[project.id]) { payoutToJson(it) })
                .put("transfers", array(transfers[project.id]) { transferToJson(it) })
                .put("adjustments", array(adjustments[project.id]) { adjustmentToJson(it) })
                .put("categories", array(categories[project.id]) { categoryToJson(it) })
            projectsJson.put(json)
            projectHashes[project.id] = canonicalHash(json)
            seenIds.add(project.id)
        }
        projectHashes.keys.retainAll(seenIds)

        val storedActive = settings.getActiveProjectId()
        val activeId = if (storedActive != null && storedActive in seenIds) storedActive else projects.first().id

        JSONObject()
            .put("version", 2)
            .put("activeProjectId", activeId)
            .put("onboarding", settings.getOnboardingDecision() ?: JSONObject.NULL)
            .put("coachDismissed", settings.isAttendanceCoachDismissed())
            .put("projects", projectsJson)
            .toString()
    }

    // ------------------------------------------------------------------ write
    /**
     * Validates [raw] with [StateValidator]; only a valid document is written, inside one atomic
     * Room transaction. Unchanged projects (same content hash) are not written again.
     */
    suspend fun replaceStore(raw: String): StateValidator.Result = withContext(Dispatchers.IO) {
        val validation = StateValidator.validate(raw)
        val root = validation.root
        if (!validation.ok || root == null) return@withContext validation

        val projectsJson = root.getJSONArray("projects")
        val retainedIds = ArrayList<String>(projectsJson.length())
        val changed = ArrayList<ChangedProject>()
        for (i in 0 until projectsJson.length()) {
            val project = projectsJson.getJSONObject(i)
            val id = project.getString("id")
            retainedIds.add(id)
            val hash = canonicalHash(project)
            if (projectHashes[id] != hash) changed.add(ChangedProject(id, project, hash))
        }

        try {
            database.withTransaction {
                if (changed.isNotEmpty()) {
                    dao.upsertProjects(changed.map { it.toProjectEntity() })
                }
                for (item in changed) {
                    val id = item.id
                    val p = item.json
                    dao.replaceScopedProjectData(
                        projectId = id,
                        users = mapObjects(p, "users") { toUser(id, it) },
                        wages = mapObjects(p, "wages") { toWage(id, it) },
                        attendance = toAttendance(id, p.optJSONObject("attendance")),
                        expenses = mapObjects(p, "expenses") { toExpense(id, it) },
                        receipts = mapObjects(p, "receipts") { toReceipt(id, it) },
                        payouts = mapObjects(p, "payouts") { toPayout(id, it) },
                        transfers = mapObjects(p, "transfers") { toTransfer(id, it) },
                        adjustments = mapObjects(p, "adjustments") { toAdjustment(id, it) },
                        categories = mapObjects(p, "categories") { toCategory(id, it) }
                    )
                }
                // Remove data of projects that are no longer part of the state (orphans).
                dao.deleteProjectsNotIn(retainedIds)
                dao.deleteUsersNotIn(retainedIds)
                dao.deleteWagesNotIn(retainedIds)
                dao.deleteAttendanceNotIn(retainedIds)
                dao.deleteExpensesNotIn(retainedIds)
                dao.deleteReceiptsNotIn(retainedIds)
                dao.deletePayoutsNotIn(retainedIds)
                dao.deleteTransfersNotIn(retainedIds)
                dao.deleteAdjustmentsNotIn(retainedIds)
                dao.deleteCategoriesNotIn(retainedIds)
            }

            val requestedActive = root.strOrNull("activeProjectId")
            val activeId = if (requestedActive != null && requestedActive in retainedIds) requestedActive else retainedIds.first()
            settings.writeSnapshot(
                activeProjectId = activeId,
                onboardingDecision = root.strOrNull("onboarding"),
                attendanceCoachDismissed = root.boolOr("coachDismissed", false),
                changedProjectSettings = changed.associate { it.id to (it.json.optJSONObject("settings") ?: JSONObject()).toString() },
                retainedProjectIds = retainedIds.toSet()
            )
        } catch (e: Exception) {
            projectHashes.clear()
            return@withContext StateValidator.Result(
                ok = false,
                errors = listOf("ذخیره‌سازی در پایگاه داده ناموفق بود: ${e.message ?: e.javaClass.simpleName}"),
                warnings = validation.warnings,
                root = null
            )
        }

        // Only after a successful commit is the hash cache updated.
        changed.forEach { projectHashes[it.id] = it.hash }
        projectHashes.keys.retainAll(retainedIds.toSet())
        validation
    }

    private class ChangedProject(val id: String, val json: JSONObject, val hash: Int) {
        fun toProjectEntity() = ProjectEntity(
            id = id,
            name = json.strOrNull("name").orEmpty(),
            createdAt = json.longOr("createdAt", System.currentTimeMillis())
        )
    }

    // ------------------------------------------------------------------ JSON -> entities
    private inline fun <T> mapObjects(parent: JSONObject, key: String, transform: (JSONObject) -> T): List<T> {
        val array = parent.optJSONArray(key) ?: return emptyList()
        val out = ArrayList<T>(array.length())
        for (i in 0 until array.length()) {
            array.optJSONObject(i)?.let { out.add(transform(it)) }
        }
        return out
    }

    private fun now() = System.currentTimeMillis()

    private fun toUser(projectId: String, o: JSONObject) = UserEntity(
        projectId = projectId,
        id = o.getString("id"),
        name = o.strOrNull("name").orEmpty(),
        role = o.strOrNull("role").orEmpty(),
        type = o.strOrNull("type").orEmpty(),
        workFactor = o.numOrNull("workFactor") ?: 1.0,
        active = o.boolOr("active", true),
        main = o.boolOr("main", false),
        createdAt = o.longOr("createdAt", now()),
        deletedAt = if (o.isNull("deletedAt")) null else o.longOr("deletedAt", now())
    )

    private fun toWage(projectId: String, o: JSONObject) = WageEntity(
        projectId = projectId,
        id = o.getString("id"),
        userId = o.strOrNull("userId").orEmpty(),
        rate = o.numOrNull("rate") ?: 0.0,
        effectiveDate = o.strOrNull("effectiveDate").orEmpty()
    )

    private fun toAttendance(projectId: String, attendance: JSONObject?): List<AttendanceEntity> {
        if (attendance == null) return emptyList()
        val out = ArrayList<AttendanceEntity>()
        val dates = attendance.keys()
        while (dates.hasNext()) {
            val date = dates.next()
            val day = attendance.optJSONObject(date) ?: continue
            val userIds = day.keys()
            while (userIds.hasNext()) {
                val userId = userIds.next()
                val value = day.opt(userId) ?: continue
                out.add(AttendanceEntity(projectId, date, userId, JSONObject.wrap(value)?.toString() ?: value.toString()))
            }
        }
        return out
    }

    private fun toExpense(projectId: String, o: JSONObject) = ExpenseEntity(
        projectId = projectId,
        id = o.getString("id"),
        date = o.strOrNull("date").orEmpty(),
        description = o.strOrNull("description").orEmpty(),
        categoryId = o.strOrNull("categoryId")?.ifEmpty { null },
        payerId = o.strOrNull("payerId")?.ifEmpty { null },
        amount = o.numOrNull("amount") ?: 0.0,
        active = o.boolOr("active", true),
        createdAt = o.longOr("createdAt", now()),
        updatedAt = o.longOr("updatedAt", now())
    )

    private fun toReceipt(projectId: String, o: JSONObject) = ReceiptEntity(
        projectId = projectId,
        id = o.getString("id"),
        dateFrom = o.strOrNull("dateFrom").orEmpty(),
        dateTo = o.strOrNull("dateTo").orEmpty(),
        amount = o.numOrNull("amount") ?: 0.0,
        description = o.strOrNull("description").orEmpty(),
        active = o.boolOr("active", true),
        createdAt = o.longOr("createdAt", now()),
        updatedAt = o.longOr("updatedAt", now())
    )

    private fun toPayout(projectId: String, o: JSONObject) = PayoutEntity(
        projectId = projectId,
        id = o.getString("id"),
        date = o.strOrNull("date").orEmpty(),
        userId = o.strOrNull("userId").orEmpty(),
        amount = o.numOrNull("amount") ?: 0.0,
        description = o.strOrNull("description").orEmpty(),
        active = o.boolOr("active", true),
        createdAt = o.longOr("createdAt", now()),
        updatedAt = o.longOr("updatedAt", now())
    )

    private fun toTransfer(projectId: String, o: JSONObject) = TransferEntity(
        projectId = projectId,
        id = o.getString("id"),
        date = o.strOrNull("date").orEmpty(),
        fromId = o.strOrNull("fromId")?.ifEmpty { null },
        toId = o.strOrNull("toId")?.ifEmpty { null },
        amount = o.numOrNull("amount") ?: 0.0,
        description = o.strOrNull("description").orEmpty(),
        kind = o.strOrNull("kind").orEmpty(),
        active = o.boolOr("active", true),
        createdAt = o.longOr("createdAt", now()),
        updatedAt = o.longOr("updatedAt", now())
    )

    private fun toAdjustment(projectId: String, o: JSONObject) = AdjustmentEntity(
        projectId = projectId,
        id = o.getString("id"),
        date = o.strOrNull("date").orEmpty(),
        userId = o.strOrNull("userId").orEmpty(),
        kind = o.strOrNull("kind").orEmpty(),
        amount = o.numOrNull("amount") ?: 0.0,
        description = o.strOrNull("description").orEmpty(),
        active = o.boolOr("active", true),
        createdAt = o.longOr("createdAt", now()),
        updatedAt = o.longOr("updatedAt", now())
    )

    private fun toCategory(projectId: String, o: JSONObject) = CategoryEntity(
        projectId = projectId,
        id = o.getString("id"),
        name = o.strOrNull("name").orEmpty()
    )

    // ------------------------------------------------------------------ entities -> JSON
    private inline fun <T> array(items: List<T>?, transform: (T) -> JSONObject): JSONArray {
        val out = JSONArray()
        items?.forEach { out.put(transform(it)) }
        return out
    }

    private fun parseObject(json: String?): JSONObject =
        try {
            if (json.isNullOrBlank()) JSONObject() else JSONObject(json)
        } catch (e: Exception) {
            JSONObject()
        }

    private fun userToJson(e: UserEntity) = JSONObject()
        .put("id", e.id).put("name", e.name).put("role", e.role).put("type", e.type)
        .put("workFactor", e.workFactor).put("active", e.active).put("main", e.main)
        .put("createdAt", e.createdAt).put("deletedAt", e.deletedAt ?: JSONObject.NULL)

    private fun wageToJson(e: WageEntity) = JSONObject()
        .put("id", e.id).put("userId", e.userId).put("rate", e.rate).put("effectiveDate", e.effectiveDate)

    /** attendance rows -> { "YYYY/MM/DD": { userId: value } } */
    private fun attendanceToJson(rows: List<AttendanceEntity>): JSONObject {
        val out = JSONObject()
        for (row in rows) {
            val day = out.optJSONObject(row.date) ?: JSONObject().also { out.put(row.date, it) }
            val value = try {
                JSONTokener(row.valueJson).nextValue()
            } catch (e: Exception) {
                JSONObject.NULL
            }
            day.put(row.userId, value)
        }
        return out
    }

    private fun expenseToJson(e: ExpenseEntity) = JSONObject()
        .put("id", e.id).put("date", e.date).put("description", e.description)
        .put("categoryId", e.categoryId ?: JSONObject.NULL).put("payerId", e.payerId ?: JSONObject.NULL)
        .put("amount", e.amount).put("active", e.active)
        .put("createdAt", e.createdAt).put("updatedAt", e.updatedAt)

    private fun receiptToJson(e: ReceiptEntity) = JSONObject()
        .put("id", e.id).put("dateFrom", e.dateFrom).put("dateTo", e.dateTo).put("amount", e.amount)
        .put("description", e.description).put("active", e.active)
        .put("createdAt", e.createdAt).put("updatedAt", e.updatedAt)

    private fun payoutToJson(e: PayoutEntity) = JSONObject()
        .put("id", e.id).put("date", e.date).put("userId", e.userId).put("amount", e.amount)
        .put("description", e.description).put("active", e.active)
        .put("createdAt", e.createdAt).put("updatedAt", e.updatedAt)

    private fun transferToJson(e: TransferEntity) = JSONObject()
        .put("id", e.id).put("date", e.date)
        .put("fromId", e.fromId ?: JSONObject.NULL).put("toId", e.toId ?: JSONObject.NULL)
        .put("amount", e.amount).put("description", e.description).put("kind", e.kind)
        .put("active", e.active).put("createdAt", e.createdAt).put("updatedAt", e.updatedAt)

    private fun adjustmentToJson(e: AdjustmentEntity) = JSONObject()
        .put("id", e.id).put("date", e.date).put("userId", e.userId).put("kind", e.kind)
        .put("amount", e.amount).put("description", e.description).put("active", e.active)
        .put("createdAt", e.createdAt).put("updatedAt", e.updatedAt)

    private fun categoryToJson(e: CategoryEntity) = JSONObject().put("id", e.id).put("name", e.name)

    // ------------------------------------------------------------------ canonical hashing
    /** Order-independent (sorted keys) and number-format-independent hash of a JSON tree. */
    private fun canonicalHash(value: Any?): Int {
        val sb = StringBuilder()
        appendCanonical(sb, value)
        return sb.toString().hashCode()
    }

    private fun appendCanonical(sb: StringBuilder, value: Any?) {
        if (value == null || value === JSONObject.NULL) {
            sb.append('n')
        } else if (value is JSONObject) {
            sb.append('{')
            value.keys().asSequence().sorted().forEach { key ->
                sb.append(key).append(':')
                appendCanonical(sb, value.opt(key))
                sb.append(',')
            }
            sb.append('}')
        } else if (value is JSONArray) {
            sb.append('[')
            for (i in 0 until value.length()) {
                appendCanonical(sb, value.opt(i))
                sb.append(',')
            }
            sb.append(']')
        } else if (value is Number) {
            val d = value.toDouble()
            if (d == floor(d) && abs(d) < 1.0e15) sb.append(d.toLong()) else sb.append(d)
        } else if (value is Boolean) {
            sb.append(if (value) 't' else 'f')
        } else {
            sb.append('"').append(value.toString()).append('"')
        }
    }
}
