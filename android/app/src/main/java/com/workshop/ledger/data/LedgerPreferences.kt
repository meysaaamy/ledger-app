package com.workshop.ledger.data

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking

private val Context.ledgerSettingsStore: DataStore<Preferences> by preferencesDataStore(name = "ledger_settings")

/** Preference keys used by the "ledger_settings" DataStore. */
object LedgerPreferenceKeys {
    /** Id of the project that is currently open. */
    val ACTIVE_PROJECT_ID = stringPreferencesKey("active_project_id")

    /** True once the user dismissed the attendance coach-mark. */
    val ATTENDANCE_COACH_DISMISSED = booleanPreferencesKey("attendance_coach_dismissed")

    /** JSON envelope containing the rotating automatic backups (last 3 snapshots). */
    val AUTO_BACKUP_ENVELOPE = stringPreferencesKey("auto_backup_envelope")

    /** Walk-through decision: 'completed' | 'skipped'. */
    val ONBOARDING_DECISION = stringPreferencesKey("onboarding_decision")

    private const val PROJECT_PREFIX = "project_"
    private const val PROJECT_SUFFIX = "_settings"

    /**
     * Per-project settings blob (range, name, theme, overtime factor, profit basis, lock)
     * stored as a JSON string under `project_{id}_settings`.
     */
    fun projectSettings(projectId: String) =
        stringPreferencesKey("$PROJECT_PREFIX$projectId$PROJECT_SUFFIX")

    /** Extracts the project id from a `project_{id}_settings` key name, or null. */
    fun projectIdFromKeyName(keyName: String): String? {
        if (!keyName.startsWith(PROJECT_PREFIX) || !keyName.endsWith(PROJECT_SUFFIX)) return null
        val id = keyName.substring(PROJECT_PREFIX.length, keyName.length - PROJECT_SUFFIX.length)
        return id.ifEmpty { null }
    }
}

/**
 * Thin wrapper over Preferences DataStore. The JavaScript bridge is synchronous, therefore every
 * setting has a *Blocking twin that runs on [Dispatchers.IO] and waits for the result.
 */
class SettingsRepository(context: Context) {

    private val store: DataStore<Preferences> = context.applicationContext.ledgerSettingsStore

    // ------------------------------------------------------------------ suspend API
    suspend fun getActiveProjectId(): String? = store.data.first()[LedgerPreferenceKeys.ACTIVE_PROJECT_ID]

    suspend fun setActiveProjectId(projectId: String) {
        store.edit { it[LedgerPreferenceKeys.ACTIVE_PROJECT_ID] = projectId }
    }

    suspend fun isAttendanceCoachDismissed(): Boolean =
        store.data.first()[LedgerPreferenceKeys.ATTENDANCE_COACH_DISMISSED] ?: false

    suspend fun setAttendanceCoachDismissed(dismissed: Boolean) {
        store.edit { it[LedgerPreferenceKeys.ATTENDANCE_COACH_DISMISSED] = dismissed }
    }

    suspend fun getAutoBackupEnvelope(): String? = store.data.first()[LedgerPreferenceKeys.AUTO_BACKUP_ENVELOPE]

    suspend fun setAutoBackupEnvelope(envelope: String) {
        store.edit { it[LedgerPreferenceKeys.AUTO_BACKUP_ENVELOPE] = envelope }
    }

    suspend fun getOnboardingDecision(): String? = store.data.first()[LedgerPreferenceKeys.ONBOARDING_DECISION]

    suspend fun setOnboardingDecision(decision: String?) {
        store.edit {
            if (decision == null) it.remove(LedgerPreferenceKeys.ONBOARDING_DECISION)
            else it[LedgerPreferenceKeys.ONBOARDING_DECISION] = decision
        }
    }

    suspend fun getProjectSettings(projectId: String): String? =
        store.data.first()[LedgerPreferenceKeys.projectSettings(projectId)]

    suspend fun setProjectSettings(projectId: String, json: String) {
        store.edit { it[LedgerPreferenceKeys.projectSettings(projectId)] = json }
    }

    /** All stored per-project settings blobs, keyed by project id. */
    suspend fun getAllProjectSettings(): Map<String, String> {
        val result = HashMap<String, String>()
        store.data.first().asMap().forEach { (key, value) ->
            val projectId = LedgerPreferenceKeys.projectIdFromKeyName(key.name)
            if (projectId != null && value is String) result[projectId] = value
        }
        return result
    }

    /**
     * Writes global flags and the changed per-project settings in ONE DataStore edit and removes
     * the settings of projects that are no longer part of [retainedProjectIds].
     */
    suspend fun writeSnapshot(
        activeProjectId: String?,
        onboardingDecision: String?,
        attendanceCoachDismissed: Boolean,
        changedProjectSettings: Map<String, String>,
        retainedProjectIds: Set<String>
    ) {
        store.edit { prefs ->
            if (activeProjectId != null) prefs[LedgerPreferenceKeys.ACTIVE_PROJECT_ID] = activeProjectId
            else prefs.remove(LedgerPreferenceKeys.ACTIVE_PROJECT_ID)

            if (onboardingDecision != null) prefs[LedgerPreferenceKeys.ONBOARDING_DECISION] = onboardingDecision
            else prefs.remove(LedgerPreferenceKeys.ONBOARDING_DECISION)

            prefs[LedgerPreferenceKeys.ATTENDANCE_COACH_DISMISSED] = attendanceCoachDismissed

            changedProjectSettings.forEach { (id, json) ->
                prefs[LedgerPreferenceKeys.projectSettings(id)] = json
            }

            val staleKeyNames = prefs.asMap().keys
                .map { it.name }
                .filter { name ->
                    val id = LedgerPreferenceKeys.projectIdFromKeyName(name)
                    id != null && id !in retainedProjectIds
                }
            staleKeyNames.forEach { prefs.remove(stringPreferencesKey(it)) }
        }
    }

    // ------------------------------------------------------------------ blocking API
    fun getActiveProjectIdBlocking(): String? = runBlocking(Dispatchers.IO) { getActiveProjectId() }

    fun setActiveProjectIdBlocking(projectId: String) =
        runBlocking(Dispatchers.IO) { setActiveProjectId(projectId) }

    fun isAttendanceCoachDismissedBlocking(): Boolean =
        runBlocking(Dispatchers.IO) { isAttendanceCoachDismissed() }

    fun setAttendanceCoachDismissedBlocking(dismissed: Boolean) =
        runBlocking(Dispatchers.IO) { setAttendanceCoachDismissed(dismissed) }

    fun getAutoBackupEnvelopeBlocking(): String? =
        runBlocking(Dispatchers.IO) { getAutoBackupEnvelope() }

    fun setAutoBackupEnvelopeBlocking(envelope: String) =
        runBlocking(Dispatchers.IO) { setAutoBackupEnvelope(envelope) }

    fun getOnboardingDecisionBlocking(): String? =
        runBlocking(Dispatchers.IO) { getOnboardingDecision() }

    fun setOnboardingDecisionBlocking(decision: String?) =
        runBlocking(Dispatchers.IO) { setOnboardingDecision(decision) }

    fun getProjectSettingsBlocking(projectId: String): String? =
        runBlocking(Dispatchers.IO) { getProjectSettings(projectId) }

    fun setProjectSettingsBlocking(projectId: String, json: String) =
        runBlocking(Dispatchers.IO) { setProjectSettings(projectId, json) }
}
