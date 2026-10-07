package com.workshop.ledger.data

import android.content.Context
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Runner
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.io.File

/**
 * Unit tests for [LedgerRepository] using an in-memory Room database.
 * Tests the full round-trip: JSON -> Room -> JSON.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class LedgerRepositoryTest {

    private lateinit var database: LedgerDatabase
    private lateinit var settings: SettingsRepository
    private lateinit var repository: LedgerRepository

    @Before
    fun setup() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        database = Room.inMemoryDatabaseBuilder(context, LedgerDatabase::class.java)
            .allowMainThreadQueries()
            .build()
        settings = SettingsRepository(context)
        repository = LedgerRepository(database, settings)
    }

    @After
    fun tearDown() {
        database.close()
        // Clean up DataStore files
        val filesDir = ApplicationProvider.getApplicationContext<Context>().filesDir
        File(filesDir, "datastore").deleteRecursively()
    }

    // --------------------------------------------------------------------------- fixtures
    private fun minimalState(): String {
        val project = JSONObject()
            .put("id", "p1")
            .put("name", "Test Project")
            .put("createdAt", 1000L)
            .put("settings", JSONObject())
            .put("users", JSONArray())
            .put("wages", JSONArray())
            .put("attendance", JSONObject())
            .put("expenses", JSONArray())
            .put("receipts", JSONArray())
            .put("payouts", JSONArray())
            .put("transfers", JSONArray())
            .put("adjustments", JSONArray())
            .put("categories", JSONArray())

        return JSONObject()
            .put("version", 2)
            .put("activeProjectId", "p1")
            .put("onboarding", "completed")
            .put("coachDismissed", false)
            .put("projects", JSONArray().put(project))
            .toString()
    }

    private fun fullState(): String {
        val user1 = JSONObject()
            .put("id", "u1")
            .put("name", "Master User")
            .put("role", "Owner")
            .put("type", "master")
            .put("workFactor", 1.0)
            .put("active", true)
            .put("main", true)
            .put("createdAt", 1000L)
            .put("deletedAt", JSONObject.NULL)

        val user2 = JSONObject()
            .put("id", "u2")
            .put("name", "Apprentice User")
            .put("role", "Worker")
            .put("type", "apprentice")
            .put("workFactor", 0.8)
            .put("active", true)
            .put("main", false)
            .put("createdAt", 1001L)
            .put("deletedAt", JSONObject.NULL)

        val wage = JSONObject()
            .put("id", "w1")
            .put("userId", "u2")
            .put("rate", 1500000.0)
            .put("effectiveDate", "1404/01/01")

        val attendance = JSONObject()
            .put("1404/01/01", JSONObject().put("u1", 1).put("u2", 1))
            .put("1404/01/02", JSONObject().put("u1", 1).put("u2", 0.5))

        val expense = JSONObject()
            .put("id", "e1")
            .put("date", "1404/01/01")
            .put("description", "Test Expense")
            .put("categoryId", "c1")
            .put("payerId", "shared")
            .put("amount", 500000.0)
            .put("active", true)
            .put("createdAt", 1002L)
            .put("updatedAt", 1002L)

        val receipt = JSONObject()
            .put("id", "r1")
            .put("dateFrom", "1404/01/01")
            .put("dateTo", "1404/01/31")
            .put("amount", 10000000.0)
            .put("description", "Test Receipt")
            .put("active", true)
            .put("createdAt", 1003L)
            .put("updatedAt", 1003L)

        val category = JSONObject()
            .put("id", "c1")
            .put("name", "Materials")

        val project = JSONObject()
            .put("id", "p1")
            .put("name", "Test Project")
            .put("createdAt", 1000L)
            .put("settings", JSONObject()
                .put("profitBasis", "cash")
                .put("overtimeFactor", 1.4)
                .put("theme", "system")
                .put("locked", false))
            .put("users", JSONArray().put(user1).put(user2))
            .put("wages", JSONArray().put(wage))
            .put("attendance", attendance)
            .put("expenses", JSONArray().put(expense))
            .put("receipts", JSONArray().put(receipt))
            .put("payouts", JSONArray())
            .put("transfers", JSONArray())
            .put("adjustments", JSONArray())
            .put("categories", JSONArray().put(category))

        return JSONObject()
            .put("version", 2)
            .put("activeProjectId", "p1")
            .put("onboarding", "completed")
            .put("coachDismissed", false)
            .put("projects", JSONArray().put(project))
            .toString()
    }

    // --------------------------------------------------------------------------- tests
    @Test
    fun emptyDatabaseReturnsNull() {
        val result = repository.readStoreBlocking()
        assertNull(result)
    }

    @Test
    fun minimalStateRoundTrip() {
        val input = minimalState()
        val validation = repository.replaceStoreBlocking(input)

        assertTrue("Validation should pass: ${validation.errors}", validation.ok)

        val output = repository.readStoreBlocking()
        assertNotNull(output)

        val outputJson = JSONObject(output)
        assertEquals(2, outputJson.getInt("version"))
        assertEquals("p1", outputJson.getString("activeProjectId"))
        assertEquals("completed", outputJson.getString("onboarding"))

        val projects = outputJson.getJSONArray("projects")
        assertEquals(1, projects.length())
        assertEquals("p1", projects.getJSONObject(0).getString("id"))
        assertEquals("Test Project", projects.getJSONObject(0).getString("name"))
    }

    @Test
    fun fullStateRoundTrip() {
        val input = fullState()
        val validation = repository.replaceStoreBlocking(input)

        assertTrue("Validation should pass: ${validation.errors}", validation.ok)

        val output = repository.readStoreBlocking()
        assertNotNull(output)

        val outputJson = JSONObject(output)
        val projects = outputJson.getJSONArray("projects")
        val project = projects.getJSONObject(0)

        // Check users
        val users = project.getJSONArray("users")
        assertEquals(2, users.length())

        // Check wages
        val wages = project.getJSONArray("wages")
        assertEquals(1, wages.length())
        assertEquals("w1", wages.getJSONObject(0).getString("id"))
        assertEquals("u2", wages.getJSONObject(0).getString("userId"))
        assertEquals(1500000.0, wages.getJSONObject(0).getDouble("rate"), 0.001)

        // Check attendance
        val attendance = project.getJSONObject("attendance")
        assertEquals(2, attendance.length())
        assertEquals(1, attendance.getJSONObject("1404/01/01").getInt("u1"))
        assertEquals(0.5, attendance.getJSONObject("1404/01/02").getDouble("u2"), 0.001)

        // Check expenses
        val expenses = project.getJSONArray("expenses")
        assertEquals(1, expenses.length())
        assertEquals("e1", expenses.getJSONObject(0).getString("id"))

        // Check receipts
        val receipts = project.getJSONArray("receipts")
        assertEquals(1, receipts.length())
        assertEquals("r1", receipts.getJSONObject(0).getString("id"))

        // Check categories
        val categories = project.getJSONArray("categories")
        assertEquals(1, categories.length())
        assertEquals("c1", categories.getJSONObject(0).getString("id"))
    }

    @Test
    fun invalidStateIsRejected() {
        val invalidJson = "{ invalid json }"
        val validation = repository.replaceStoreBlocking(invalidJson)

        assertTrue("Validation should fail", !validation.ok)
        assertNotNull(validation.errors)
        assertTrue(validation.errors.isNotEmpty())

        // Database should remain unchanged
        val output = repository.readStoreBlocking()
        assertNull(output)
    }

    @Test
    fun multipleProjectsRoundTrip() {
        val project1 = JSONObject()
            .put("id", "p1")
            .put("name", "Project 1")
            .put("createdAt", 1000L)
            .put("settings", JSONObject())
            .put("users", JSONArray())
            .put("wages", JSONArray())
            .put("attendance", JSONObject())
            .put("expenses", JSONArray())
            .put("receipts", JSONArray())
            .put("payouts", JSONArray())
            .put("transfers", JSONArray())
            .put("adjustments", JSONArray())
            .put("categories", JSONArray())

        val project2 = JSONObject()
            .put("id", "p2")
            .put("name", "Project 2")
            .put("createdAt", 2000L)
            .put("settings", JSONObject())
            .put("users", JSONArray())
            .put("wages", JSONArray())
            .put("attendance", JSONObject())
            .put("expenses", JSONArray())
            .put("receipts", JSONArray())
            .put("payouts", JSONArray())
            .put("transfers", JSONArray())
            .put("adjustments", JSONArray())
            .put("categories", JSONArray())

        val state = JSONObject()
            .put("version", 2)
            .put("activeProjectId", "p2")
            .put("onboarding", "completed")
            .put("coachDismissed", false)
            .put("projects", JSONArray().put(project1).put(project2))
            .toString()

        val validation = repository.replaceStoreBlocking(state)
        assertTrue("Validation should pass", validation.ok)

        val output = repository.readStoreBlocking()
        assertNotNull(output)

        val outputJson = JSONObject(output)
        val projects = outputJson.getJSONArray("projects")
        assertEquals(2, projects.length())
        assertEquals("p2", outputJson.getString("activeProjectId"))

        // Verify project order is preserved
        assertEquals("p1", projects.getJSONObject(0).getString("id"))
        assertEquals("p2", projects.getJSONObject(1).getString("id"))
    }

    @Test
    fun projectDeletionOnUpdate() {
        // First, create state with 2 projects
        val project1 = JSONObject()
            .put("id", "p1")
            .put("name", "Project 1")
            .put("createdAt", 1000L)
            .put("settings", JSONObject())
            .put("users", JSONArray())
            .put("wages", JSONArray())
            .put("attendance", JSONObject())
            .put("expenses", JSONArray())
            .put("receipts", JSONArray())
            .put("payouts", JSONArray())
            .put("transfers", JSONArray())
            .put("adjustments", JSONArray())
            .put("categories", JSONArray())

        val project2 = JSONObject()
            .put("id", "p2")
            .put("name", "Project 2")
            .put("createdAt", 2000L)
            .put("settings", JSONObject())
            .put("users", JSONArray())
            .put("wages", JSONArray())
            .put("attendance", JSONObject())
            .put("expenses", JSONArray())
            .put("receipts", JSONArray())
            .put("payouts", JSONArray())
            .put("transfers", JSONArray())
            .put("adjustments", JSONArray())
            .put("categories", JSONArray())

        val initialState = JSONObject()
            .put("version", 2)
            .put("activeProjectId", "p1")
            .put("onboarding", "completed")
            .put("coachDismissed", false)
            .put("projects", JSONArray().put(project1).put(project2))
            .toString()

        repository.replaceStoreBlocking(initialState)

        // Now update with only project1
        val updatedState = JSONObject()
            .put("version", 2)
            .put("activeProjectId", "p1")
            .put("onboarding", "completed")
            .put("coachDismissed", false)
            .put("projects", JSONArray().put(project1))
            .toString()

        val validation = repository.replaceStoreBlocking(updatedState)
        assertTrue("Validation should pass", validation.ok)

        val output = repository.readStoreBlocking()
        assertNotNull(output)

        val outputJson = JSONObject(output)
        val projects = outputJson.getJSONArray("projects")
        assertEquals(1, projects.length())
        assertEquals("p1", projects.getJSONObject(0).getString("id"))
    }

    @Test
    fun hourlyAttendanceRoundTrip() {
        val attendance = JSONObject()
            .put("1404/01/01", JSONObject()
                .put("u1", JSONObject()
                    .put("t", "h")
                    .put("h", 10.5)))

        val project = JSONObject()
            .put("id", "p1")
            .put("name", "Test Project")
            .put("createdAt", 1000L)
            .put("settings", JSONObject())
            .put("users", JSONArray().put(JSONObject()
                .put("id", "u1")
                .put("name", "User 1")
                .put("role", "Worker")
                .put("type", "master")
                .put("workFactor", 1.0)
                .put("active", true)
                .put("main", true)
                .put("createdAt", 1000L)
                .put("deletedAt", JSONObject.NULL)))
            .put("wages", JSONArray())
            .put("attendance", attendance)
            .put("expenses", JSONArray())
            .put("receipts", JSONArray())
            .put("payouts", JSONArray())
            .put("transfers", JSONArray())
            .put("adjustments", JSONArray())
            .put("categories", JSONArray())

        val state = JSONObject()
            .put("version", 2)
            .put("activeProjectId", "p1")
            .put("onboarding", "completed")
            .put("coachDismissed", false)
            .put("projects", JSONArray().put(project))
            .toString()

        val validation = repository.replaceStoreBlocking(state)
        assertTrue("Validation should pass", validation.ok)

        val output = repository.readStoreBlocking()
        assertNotNull(output)

        val outputJson = JSONObject(output)
        val projects = outputJson.getJSONArray("projects")
        val projectOutput = projects.getJSONObject(0)
        val attendanceOutput = projectOutput.getJSONObject("attendance")

        assertEquals(1, attendanceOutput.length())
        val day = attendanceOutput.getJSONObject("1404/01/01")
        val value = day.getJSONObject("u1")
        assertEquals("h", value.getString("t"))
        assertEquals(10.5, value.getDouble("h"), 0.001)
    }
}
