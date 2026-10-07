package com.workshop.ledger.data

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class StateValidatorTest {

    // ------------------------------------------------------------------ fixtures
    private fun user(id: String, type: String, name: String = "کاربر $id") = JSONObject()
        .put("id", id).put("name", name).put("role", "نقش").put("type", type)
        .put("workFactor", 1).put("active", true).put("main", type == "master")
        .put("createdAt", 1L).put("deletedAt", JSONObject.NULL)

    private fun validProject(id: String = "p1"): JSONObject {
        val attendance = JSONObject()
            .put("1404/01/05", JSONObject().put("u1", 1).put("u2", 0.5))
            .put("1404/01/06", JSONObject().put("u2", JSONObject().put("t", "h").put("h", 10)))
        return JSONObject()
            .put("id", id).put("name", "ساختمان نمونه").put("createdAt", 1L)
            .put("settings", JSONObject().put("profitBasis", "cash").put("overtimeFactor", 1.4).put("theme", "system").put("locked", false))
            .put("users", JSONArray().put(user("u1", "master")).put(user("u2", "apprentice")))
            .put("wages", JSONArray().put(JSONObject().put("id", "w1").put("userId", "u2").put("rate", 1_500_000).put("effectiveDate", "1404/01/01")))
            .put("attendance", attendance)
            .put(
                "expenses",
                JSONArray().put(
                    JSONObject().put("id", "e1").put("date", "1404/01/05").put("description", "سیمان")
                        .put("categoryId", "c1").put("payerId", "shared").put("amount", 250_000).put("active", true)
                        .put("createdAt", 1L).put("updatedAt", 1L)
                )
            )
            .put(
                "receipts",
                JSONArray().put(
                    JSONObject().put("id", "r1").put("dateFrom", "1404/01/01").put("dateTo", "1404/01/10")
                        .put("amount", 9_000_000).put("description", "پیش‌پرداخت").put("active", true)
                        .put("createdAt", 1L).put("updatedAt", 1L)
                )
            )
            .put("payouts", JSONArray())
            .put("transfers", JSONArray())
            .put("adjustments", JSONArray())
            .put("categories", JSONArray().put(JSONObject().put("id", "c1").put("name", "مصالح")))
    }

    private fun state(vararg projects: JSONObject): JSONObject {
        val array = JSONArray()
        projects.forEach { array.put(it) }
        return JSONObject()
            .put("version", 2)
            .put("activeProjectId", projects.first().getString("id"))
            .put("onboarding", "completed")
            .put("coachDismissed", false)
            .put("projects", array)
    }

    // ------------------------------------------------------------------ tests
    @Test
    fun acceptsHealthyStandardBackup() {
        val result = StateValidator.validate(state(validProject()).toString())
        assertTrue("errors: ${result.errors}", result.ok)
        assertTrue(result.errors.isEmpty())
        assertNotNull(result.root)
    }

    @Test
    fun rejectsInvalidUserType() {
        val project = validProject()
        project.getJSONArray("users").put(user("u3", "root"))

        val result = StateValidator.validate(state(project).toString())

        assertFalse(result.ok)
        assertNull(result.root)
        assertTrue(result.errors.any { it.contains("master") && it.contains("apprentice") && it.contains("custom") })
    }

    @Test
    fun oversizedPayloadIsRejectedWithoutCrashing() {
        val tooBig = "a".repeat((StateValidator.MAX_IMPORT_BYTES + 1).toInt())

        val result = StateValidator.validate(tooBig)

        assertFalse(result.ok)
        assertNull(result.root)
        assertEquals(1, result.errors.size)
    }

    @Test
    fun customByteLimitIsHonoured() {
        val json = state(validProject()).toString()
        val result = StateValidator.validate(json, maxBytes = 128)
        assertFalse(result.ok)
    }

    @Test
    fun rejectsNegativeAmountsAndBadDates() {
        val project = validProject()
        project.getJSONArray("expenses").getJSONObject(0).put("amount", -5).put("date", "1404/13/40")

        val result = StateValidator.validate(state(project).toString())

        assertFalse(result.ok)
        assertTrue(result.errors.size >= 2)
    }

    @Test
    fun duplicateProjectIdsAreRejected() {
        val result = StateValidator.validate(state(validProject("p1"), validProject("p1")).toString())
        assertFalse(result.ok)
    }

    @Test
    fun orphanRecordsProduceWarningsButStayValid() {
        val project = validProject()
        project.getJSONObject("attendance").put("1404/01/07", JSONObject().put("ghost", 1))

        val result = StateValidator.validate(state(project).toString())

        assertTrue(result.ok)
        assertTrue(result.warnings.any { it.contains("یتیم") })
    }

    @Test
    fun malformedJsonDoesNotThrow() {
        val result = StateValidator.validate("{ not json")
        assertFalse(result.ok)
    }
}
