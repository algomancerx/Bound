package com.bound.attendance.widget

import android.content.Context
import android.content.SharedPreferences
import android.database.sqlite.SQLiteDatabase
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.round

data class WidgetSessionItem(
    val sessionId: String,
    val subjectId: String,
    val subjectName: String,
    val subjectCode: String,
    val subjectColor: String,
    val subjectCategory: String = "general",
    val startTime: String,
    val endTime: String,
    val status: String?, // "present", "absent", "cancelled", null
    val percentage: Double,
    val statusColor: String,
    val statusLabel: String
)

data class WidgetSubjectItem(
    val subjectId: String,
    val subjectName: String,
    val subjectCode: String,
    val subjectColor: String,
    val subjectCategory: String = "general",
    val attended: Int,
    val absent: Int,
    val totalHeld: Int,
    val percentage: Double,
    val effectiveTarget: Double,
    val tier: String, // "safe", "warning", "danger", "neutral"
    val statusLabel: String
)

data class WidgetSnapshot(
    val isPro: Boolean,
    val date: String,
    val formattedDate: String,
    val unmarkedCount: Int,
    val totalSessions: Int,
    val isHoliday: Boolean,
    val holidayLabel: String?,
    val overallPercentage: Double,
    val overallStatus: String, // "safe", "close", "below"
    val targetPercentage: Double,
    val sessions: List<WidgetSessionItem>,
    val subjects: List<WidgetSubjectItem> = emptyList(),
    val daysJson: String? = null
)

data class PendingSessionWrite(
    val sessionId: String,
    val status: String?,
    val markedAt: String?
)

object WidgetStorage {
    const val AUTO_SUBJECT_ID = "auto"

    private const val TAG = "BoundWidget"
    private const val PREFS_NAME = "bound_widget_prefs"
    private const val KEY_SNAPSHOT = "snapshot_json"
    private const val KEY_IS_PRO = "is_pro"
    private const val KEY_PRO_LAST_SYNCED_MS = "pro_last_synced_ms"
    private const val PRO_OFFLINE_GRACE_MS = 7L * 24L * 60L * 60L * 1000L
    private const val KEY_PINNED_PREFIX = "pinned_subject_"
    private const val KEY_PENDING_PIN = "pending_pin_subject"
    private const val KEY_PENDING_ACTIONS = "pending_widget_actions"
    private const val KEY_LAST_ERROR_MSG = "last_widget_error_msg"
    private const val KEY_LAST_ERROR_AT = "last_widget_error_at"
    private const val DB_NAME = "bound.db"
    // Must match TARGET_SCHEMA_VERSION in src/db/migrations.ts
    private const val EXPECTED_DB_USER_VERSION = 3

    private fun getPrefs(context: Context): SharedPreferences {
        return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    }

    fun isPro(context: Context): Boolean {
        val prefs = getPrefs(context)
        val stored = prefs.getBoolean(KEY_IS_PRO, false)
        if (!stored) return false
        val lastSynced = prefs.getLong(KEY_PRO_LAST_SYNCED_MS, 0L)
        if (lastSynced <= 0L) return false
        val elapsed = System.currentTimeMillis() - lastSynced
        return elapsed in 0L..PRO_OFFLINE_GRACE_MS
    }

    fun setPro(context: Context, isPro: Boolean) {
        getPrefs(context).edit()
            .putBoolean(KEY_IS_PRO, isPro)
            .putLong(KEY_PRO_LAST_SYNCED_MS, System.currentTimeMillis())
            .apply()
    }

    fun recordLastError(context: Context, message: String) {
        getPrefs(context).edit()
            .putString(KEY_LAST_ERROR_MSG, message.take(500))
            .putString(KEY_LAST_ERROR_AT, nowUtcIso())
            .apply()
    }

    fun getLastError(context: Context): Pair<String, String>? {
        val prefs = getPrefs(context)
        val msg = prefs.getString(KEY_LAST_ERROR_MSG, null) ?: return null
        val at = prefs.getString(KEY_LAST_ERROR_AT, "") ?: ""
        return Pair(msg, at)
    }

    fun clearLastError(context: Context) {
        getPrefs(context).edit()
            .remove(KEY_LAST_ERROR_MSG)
            .remove(KEY_LAST_ERROR_AT)
            .apply()
    }

    fun todayDateString(): String {
        return SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
    }

    fun isSnapshotStale(snapshot: WidgetSnapshot): Boolean {
        if (snapshot.date.isBlank()) return true
        return snapshot.date != todayDateString()
    }

    fun setPinnedSubject(context: Context, appWidgetId: Int, subjectIdOrAuto: String) {
        getPrefs(context).edit().putString("$KEY_PINNED_PREFIX$appWidgetId", subjectIdOrAuto).apply()
    }

    fun getPinnedSubject(context: Context, appWidgetId: Int): String {
        return getPrefs(context).getString("$KEY_PINNED_PREFIX$appWidgetId", AUTO_SUBJECT_ID) ?: AUTO_SUBJECT_ID
    }

    fun clearPinnedSubject(context: Context, appWidgetId: Int) {
        getPrefs(context).edit().remove("$KEY_PINNED_PREFIX$appWidgetId").apply()
    }

    fun setPendingPinSubject(context: Context, subjectIdOrAuto: String) {
        getPrefs(context).edit().putString(KEY_PENDING_PIN, subjectIdOrAuto).apply()
    }

    fun consumePendingPinSubject(context: Context): String? {
        val prefs = getPrefs(context)
        val pending = prefs.getString(KEY_PENDING_PIN, null)
        if (pending != null) {
            prefs.edit().remove(KEY_PENDING_PIN).apply()
        }
        return pending
    }

    /**
     * Resolves which subject a specific Subject Progress widget instance should display,
     * along with whether it is in Auto (lowest-attendance) mode.
     */
    fun resolveSubjectForWidget(
        context: Context,
        appWidgetId: Int,
        snapshot: WidgetSnapshot?
    ): Pair<WidgetSubjectItem?, Boolean> {
        if (snapshot == null || snapshot.subjects.isEmpty()) {
            val isAuto = getPinnedSubject(context, appWidgetId) == AUTO_SUBJECT_ID
            return Pair(null, isAuto)
        }

        val pinnedKey = getPinnedSubject(context, appWidgetId)
        if (pinnedKey == AUTO_SUBJECT_ID) {
            val lowestHeld = snapshot.subjects
                .filter { it.totalHeld > 0 }
                .minByOrNull { it.percentage }
            return Pair(lowestHeld ?: snapshot.subjects.firstOrNull(), true)
        }

        val exact = snapshot.subjects.find { it.subjectId == pinnedKey }
        if (exact != null) {
            return Pair(exact, false)
        }

        // Fallback if the pinned subject was archived or deleted
        val fallback = snapshot.subjects
            .filter { it.totalHeld > 0 }
            .minByOrNull { it.percentage } ?: snapshot.subjects.firstOrNull()
        return Pair(fallback, false)
    }

    fun saveSnapshotJson(context: Context, jsonStr: String) {
        getPrefs(context).edit().putString(KEY_SNAPSHOT, jsonStr).commit()
    }

    private fun parseSessionList(sessionsArray: JSONArray): List<WidgetSessionItem> {
        val sessionList = mutableListOf<WidgetSessionItem>()
        for (i in 0 until sessionsArray.length()) {
            val s = sessionsArray.optJSONObject(i) ?: continue
            val sessionId = s.optString("sessionId", "")
            val subjectId = s.optString("subjectId", "")
            val subjectName = s.optString("subjectName", "")
            if (sessionId.isBlank() || subjectId.isBlank() || subjectName.isBlank()) continue
            val rawPct = s.optDouble("percentage", 0.0)
            val safePct = if (rawPct.isFinite() && rawPct >= 0.0) rawPct else 0.0
            sessionList.add(
                WidgetSessionItem(
                    sessionId = sessionId,
                    subjectId = subjectId,
                    subjectName = subjectName,
                    subjectCode = s.optString("subjectCode", subjectName).ifBlank { subjectName },
                    subjectColor = s.optString("subjectColor", "#3DDC84").ifBlank { "#3DDC84" },
                    subjectCategory = s.optString("subjectCategory", "general").ifBlank { "general" },
                    startTime = s.optString("startTime", "09:00").ifBlank { "09:00" },
                    endTime = s.optString("endTime", "10:00").ifBlank { "10:00" },
                    status = if (s.isNull("status")) null else s.optString("status", "").ifBlank { null },
                    percentage = safePct,
                    statusColor = s.optString("statusColor", "#3DDC84").ifBlank { "#3DDC84" },
                    statusLabel = s.optString("statusLabel", "Can miss 0").ifBlank { "Can miss 0" }
                )
            )
        }
        return sessionList
    }

    fun getSnapshot(context: Context): WidgetSnapshot? {
        val jsonStr = getPrefs(context).getString(KEY_SNAPSHOT, null) ?: return null
        return try {
            val root = JSONObject(jsonStr)
            val isPro = isPro(context)
            var date = root.optString("date", "")
            var formattedDate = root.optString("formattedDate", "Today")
            var unmarkedCount = root.optInt("unmarkedCount", 0)
            var totalSessions = root.optInt("totalSessions", 0)
            var isHoliday = root.optBoolean("isHoliday", false)
            var holidayLabel = if (root.has("holidayLabel") && !root.isNull("holidayLabel")) {
                root.optString("holidayLabel")
            } else {
                null
            }
            val overallPercentage = root.optDouble("overallPercentage", 0.0)
            val overallStatus = root.optString("overallStatus", "safe")
            val targetPercentage = root.optDouble("targetPercentage", 75.0)

            var sessionList = parseSessionList(root.optJSONArray("sessions") ?: JSONArray())
            val daysObj = root.optJSONObject("days")
            val todayStr = todayDateString()

            // Automatic midnight rollover: promote today's schedule from the 7-day rolling map
            if (date != todayStr && daysObj != null) {
                val rolledDay = daysObj.optJSONObject(todayStr)
                if (rolledDay != null) {
                    date = todayStr
                    formattedDate = rolledDay.optString("formattedDate", "Today")
                    isHoliday = rolledDay.optBoolean("isHoliday", false)
                    holidayLabel = if (rolledDay.has("holidayLabel") && !rolledDay.isNull("holidayLabel")) {
                        rolledDay.optString("holidayLabel")
                    } else {
                        null
                    }
                    sessionList = parseSessionList(rolledDay.optJSONArray("sessions") ?: JSONArray())
                    totalSessions = sessionList.size
                    unmarkedCount = sessionList.count { it.status == null }
                }
            }

            val subjectsArray = root.optJSONArray("subjects") ?: JSONArray()
            val subjectList = mutableListOf<WidgetSubjectItem>()
            for (i in 0 until subjectsArray.length()) {
                val sub = subjectsArray.optJSONObject(i) ?: continue
                val subjectId = sub.optString("subjectId", "")
                val subjectName = sub.optString("subjectName", "")
                if (subjectId.isBlank() || subjectName.isBlank()) continue
                val rawPct = sub.optDouble("percentage", 0.0)
                val safePct = if (rawPct.isFinite() && rawPct >= 0.0) rawPct else 0.0
                subjectList.add(
                    WidgetSubjectItem(
                        subjectId = subjectId,
                        subjectName = subjectName,
                        subjectCode = sub.optString("subjectCode", subjectName).ifBlank { subjectName },
                        subjectColor = sub.optString("subjectColor", "#3DDC84").ifBlank { "#3DDC84" },
                        subjectCategory = sub.optString("subjectCategory", "general").ifBlank { "general" },
                        attended = sub.optInt("attended", 0).coerceAtLeast(0),
                        absent = sub.optInt("absent", 0).coerceAtLeast(0),
                        totalHeld = sub.optInt("totalHeld", 0).coerceAtLeast(0),
                        percentage = safePct,
                        effectiveTarget = sub.optDouble("effectiveTarget", targetPercentage),
                        tier = sub.optString("tier", "neutral").ifBlank { "neutral" },
                        statusLabel = sub.optString("statusLabel", "No classes yet").ifBlank { "No classes yet" }
                    )
                )
            }

            WidgetSnapshot(
                isPro = isPro,
                date = date,
                formattedDate = formattedDate,
                unmarkedCount = unmarkedCount,
                totalSessions = totalSessions,
                isHoliday = isHoliday,
                holidayLabel = holidayLabel,
                overallPercentage = overallPercentage,
                overallStatus = overallStatus,
                targetPercentage = targetPercentage,
                sessions = sessionList,
                subjects = subjectList,
                daysJson = daysObj?.toString()
            )
        } catch (e: Exception) {
            Log.e(TAG, "Failed to parse widget snapshot JSON", e)
            recordLastError(context, "Snapshot parse error: ${e.message ?: e.javaClass.simpleName}")
            null
        }
    }

    private fun serializeSnapshot(snapshot: WidgetSnapshot): String {
        val rootJson = JSONObject().apply {
            put("isPro", snapshot.isPro)
            put("date", snapshot.date)
            put("formattedDate", snapshot.formattedDate)
            put("unmarkedCount", snapshot.unmarkedCount)
            put("totalSessions", snapshot.totalSessions)
            put("isHoliday", snapshot.isHoliday)
            put("holidayLabel", snapshot.holidayLabel)
            put("overallPercentage", snapshot.overallPercentage)
            put("overallStatus", snapshot.overallStatus)
            put("targetPercentage", snapshot.targetPercentage)

            val sessionsArr = JSONArray()
            for (s in snapshot.sessions) {
                sessionsArr.put(JSONObject().apply {
                    put("sessionId", s.sessionId)
                    put("subjectId", s.subjectId)
                    put("subjectName", s.subjectName)
                    put("subjectCode", s.subjectCode)
                    put("subjectColor", s.subjectColor)
                    put("subjectCategory", s.subjectCategory)
                    put("startTime", s.startTime)
                    put("endTime", s.endTime)
                    put("status", s.status)
                    put("percentage", s.percentage)
                    put("statusColor", s.statusColor)
                    put("statusLabel", s.statusLabel)
                })
            }
            put("sessions", sessionsArr)

            val subjectsArr = JSONArray()
            for (sub in snapshot.subjects) {
                subjectsArr.put(JSONObject().apply {
                    put("subjectId", sub.subjectId)
                    put("subjectName", sub.subjectName)
                    put("subjectCode", sub.subjectCode)
                    put("subjectColor", sub.subjectColor)
                    put("subjectCategory", sub.subjectCategory)
                    put("attended", sub.attended)
                    put("absent", sub.absent)
                    put("totalHeld", sub.totalHeld)
                    put("percentage", sub.percentage)
                    put("effectiveTarget", sub.effectiveTarget)
                    put("tier", sub.tier)
                    put("statusLabel", sub.statusLabel)
                })
            }
            put("subjects", subjectsArr)
            if (!snapshot.daysJson.isNullOrBlank()) {
                try {
                    put("days", JSONObject(snapshot.daysJson))
                } catch (_: Exception) {
                }
            }
        }
        return rootJson.toString()
    }

    private fun recomputeSubjectItem(
        item: WidgetSubjectItem,
        attendedDelta: Int,
        absentDelta: Int
    ): WidgetSubjectItem {
        val attended = max(0, item.attended + attendedDelta)
        val absent = max(0, item.absent + absentDelta)
        val totalHeld = attended + absent

        if (totalHeld == 0) {
            return item.copy(
                attended = 0,
                absent = 0,
                totalHeld = 0,
                percentage = 0.0,
                tier = "neutral",
                statusLabel = "No classes yet"
            )
        }

        val rawPct = (attended.toDouble() / totalHeld.toDouble()) * 100.0
        val roundedPct = round(rawPct * 10.0) / 10.0
        val target = item.effectiveTarget
        val targetFraction = target / 100.0

        val statusLabel = if (roundedPct >= target) {
            if (totalHeld == 1 && attended == 1) {
                "100% Streak"
            } else if (targetFraction <= 0.0) {
                "Can miss 999"
            } else {
                val canMiss = max(0, floor(attended / targetFraction).toInt() - totalHeld)
                if (canMiss > 0) "Can miss $canMiss" else "Can miss 0"
            }
        } else {
            if (targetFraction >= 1.0) {
                "Cannot reach 100%"
            } else {
                val needed = max(1, ceil((targetFraction * totalHeld - attended) / (1.0 - targetFraction)).toInt())
                "Attend next $needed"
            }
        }

        val tier = when {
            roundedPct < target -> "danger"
            roundedPct < target + 3.0 -> "warning"
            else -> "safe"
        }

        return item.copy(
            attended = attended,
            absent = absent,
            totalHeld = totalHeld,
            percentage = roundedPct,
            tier = tier,
            statusLabel = statusLabel
        )
    }

    private fun tierToStatusColor(tier: String): String {
        return when (tier) {
            "danger" -> "#FF6B72"
            "warning" -> "#FFB020"
            else -> "#3DDC84"
        }
    }

    private fun parseTimeMinutes(time12h: String): Int {
        return try {
            val trimmed = time12h.trim().uppercase(Locale.US)
            val isPm = trimmed.endsWith("PM")
            val isAm = trimmed.endsWith("AM")
            val timePart = trimmed.removeSuffix("AM").removeSuffix("PM").trim()
            val parts = timePart.split(":")
            val rawHour = parts[0].trim().toInt()
            val minute = if (parts.size > 1) parts[1].trim().toInt() else 0
            val hour24 = if (isAm || isPm) {
                val base = rawHour % 12
                if (isPm) base + 12 else base
            } else {
                rawHour
            }
            hour24 * 60 + minute
        } catch (_: Exception) {
            0
        }
    }

    private fun applySubjectDeltas(
        snapshot: WidgetSnapshot,
        deltasBySubject: Map<String, Pair<Int, Int>>,
        updatedSessions: List<WidgetSessionItem>
    ): WidgetSnapshot {
        val updatedSubjects = snapshot.subjects.map { sub ->
            val delta = deltasBySubject[sub.subjectId]
            if (delta != null && !snapshot.isHoliday) {
                recomputeSubjectItem(sub, delta.first, delta.second)
            } else {
                sub
            }
        }
        val subjectById = updatedSubjects.associateBy { it.subjectId }
        val syncedSessions = updatedSessions
            .map { ses ->
                val sub = subjectById[ses.subjectId]
                if (sub != null) {
                    ses.copy(
                        percentage = sub.percentage,
                        statusColor = tierToStatusColor(sub.tier),
                        statusLabel = sub.statusLabel
                    )
                } else {
                    ses
                }
            }
            .sortedWith(
                compareBy<WidgetSessionItem> { if (it.status == null) 0 else 1 }
                    .thenBy { parseTimeMinutes(it.startTime) }
            )
        return snapshot.copy(
            unmarkedCount = syncedSessions.count { it.status == null },
            sessions = syncedSessions,
            subjects = updatedSubjects
        )
    }

    private fun resolveDatabaseFile(context: Context): File? {
        // expo-sqlite stores databases in <filesDir>/SQLite/<name> on Android
        val expoSqliteFile = File(context.filesDir, "SQLite/$DB_NAME")
        if (expoSqliteFile.exists()) {
            return expoSqliteFile
        }
        val legacyFile = context.getDatabasePath(DB_NAME)
        if (legacyFile.exists()) {
            return legacyFile
        }
        Log.w(TAG, "Database file not found at ${expoSqliteFile.absolutePath} or ${legacyFile.absolutePath}")
        return null
    }

    private fun recordPendingActions(context: Context, writes: List<PendingSessionWrite>) {
        if (writes.isEmpty()) return
        val prefs = getPrefs(context)
        val existingJson = prefs.getString(KEY_PENDING_ACTIONS, null)
        val merged = linkedMapOf<String, PendingSessionWrite>()
        if (!existingJson.isNullOrBlank()) {
            try {
                val arr = JSONArray(existingJson)
                for (i in 0 until arr.length()) {
                    val obj = arr.getJSONObject(i)
                    val sid = obj.optString("sessionId", "")
                    if (sid.isNotEmpty()) {
                        merged[sid] = PendingSessionWrite(
                            sessionId = sid,
                            status = if (obj.isNull("status")) null else obj.optString("status"),
                            markedAt = if (obj.isNull("markedAt")) null else obj.optString("markedAt")
                        )
                    }
                }
            } catch (e: Exception) {
                Log.w(TAG, "Failed to parse existing pending widget actions", e)
            }
        }
        for (w in writes) {
            merged[w.sessionId] = w
        }
        val outArr = JSONArray()
        for (w in merged.values) {
            outArr.put(JSONObject().apply {
                put("sessionId", w.sessionId)
                put("status", w.status ?: JSONObject.NULL)
                put("markedAt", w.markedAt ?: JSONObject.NULL)
            })
        }
        prefs.edit().putString(KEY_PENDING_ACTIONS, outArr.toString()).apply()
    }

    fun consumePendingActionsJson(context: Context): String {
        val prefs = getPrefs(context)
        val raw = prefs.getString(KEY_PENDING_ACTIONS, null)
        if (raw.isNullOrBlank()) return "[]"
        prefs.edit().remove(KEY_PENDING_ACTIONS).commit()
        return raw
    }

    fun persistSessionWritesToSqlite(context: Context, writes: List<PendingSessionWrite>): Boolean {
        if (writes.isEmpty()) return true
        val dbFile = resolveDatabaseFile(context) ?: return false
        var db: SQLiteDatabase? = null
        return try {
            db = SQLiteDatabase.openDatabase(
                dbFile.absolutePath,
                null,
                SQLiteDatabase.OPEN_READWRITE
            )
            try {
                db.enableWriteAheadLogging()
            } catch (_: Exception) {
                // Ignore if already configured
            }
            db.rawQuery("PRAGMA busy_timeout = 3000", null)?.close()

            var userVersion = 0
            db.rawQuery("PRAGMA user_version", null)?.use { cursor ->
                if (cursor.moveToFirst()) {
                    userVersion = cursor.getInt(0)
                }
            }
            if (userVersion != EXPECTED_DB_USER_VERSION) {
                Log.w(
                    TAG,
                    "Skipping direct SQLite write: user_version=$userVersion != expected=$EXPECTED_DB_USER_VERSION; keeping actions in pending queue"
                )
                return false
            }

            db.beginTransaction()
            try {
                for (w in writes) {
                    if (w.markedAt != null) {
                        db.execSQL(
                            "UPDATE sessions SET status = ?, marked_at = ? WHERE id = ? AND (marked_at IS NULL OR marked_at <= ?)",
                            arrayOf(w.status, w.markedAt, w.sessionId, w.markedAt)
                        )
                    } else {
                        db.execSQL(
                            "UPDATE sessions SET status = NULL, marked_at = NULL WHERE id = ? AND status IS NOT NULL",
                            arrayOf(w.sessionId)
                        )
                    }
                }
                db.setTransactionSuccessful()
            } finally {
                db.endTransaction()
            }
            true
        } catch (e: Exception) {
            Log.e(TAG, "Failed to persist widget session writes to SQLite", e)
            recordLastError(context, "SQLite write error: ${e.message ?: e.javaClass.simpleName}")
            false
        } finally {
            try {
                db?.close()
            } catch (_: Exception) {
            }
        }
    }

    private fun nowUtcIso(): String {
        return SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply {
            timeZone = TimeZone.getTimeZone("UTC")
        }.format(Date())
    }

    fun updateSessionStatus(
        context: Context,
        sessionId: String,
        targetStatus: String
    ): PendingSessionWrite? {
        return updateSessionStatusWithSnapshot(context, sessionId, targetStatus)?.second
    }

    fun updateSessionStatusWithSnapshot(
        context: Context,
        sessionId: String,
        targetStatus: String
    ): Pair<WidgetSnapshot, PendingSessionWrite>? {
        val snapshot = getSnapshot(context) ?: return null
        val session = snapshot.sessions.find { it.sessionId == sessionId } ?: return null

        // Toggle logic: if already targetStatus, set to null (unmarked)
        val oldStatus = session.status
        val finalStatus: String? = if (oldStatus == targetStatus) null else targetStatus
        val nowIso = nowUtcIso()
        val markedAtVal = if (finalStatus != null) nowIso else null

        // 1. Compute attendance deltas for subject stats parity
        var attendedDelta = 0
        var absentDelta = 0
        if (oldStatus == "present") attendedDelta-- else if (oldStatus == "absent") absentDelta--
        if (finalStatus == "present") attendedDelta++ else if (finalStatus == "absent") absentDelta++

        val updatedSessions = snapshot.sessions.map {
            if (it.sessionId == sessionId) it.copy(status = finalStatus) else it
        }
        val nextSnapshot = applySubjectDeltas(
            snapshot,
            mapOf(session.subjectId to Pair(attendedDelta, absentDelta)),
            updatedSessions
        )

        val write = PendingSessionWrite(sessionId, finalStatus, markedAtVal)
        // Use apply() so in-memory SharedPreferences updates immediately without blocking main thread on fsync
        getPrefs(context).edit().putString(KEY_SNAPSHOT, serializeSnapshot(nextSnapshot)).apply()
        recordPendingActions(context, listOf(write))
        return Pair(nextSnapshot, write)
    }

    fun batchMarkAllPresent(context: Context): List<PendingSessionWrite> {
        return batchMarkAllPresentWithSnapshot(context)?.second ?: emptyList()
    }

    fun batchMarkAllPresentWithSnapshot(
        context: Context
    ): Pair<WidgetSnapshot, List<PendingSessionWrite>>? {
        val snapshot = getSnapshot(context) ?: return null
        val nowIso = nowUtcIso()

        val unmarkedSessions = snapshot.sessions.filter { it.status == null }
        if (unmarkedSessions.isEmpty()) return null

        // Compute per-subject present deltas
        val deltas = mutableMapOf<String, Pair<Int, Int>>()
        val writes = mutableListOf<PendingSessionWrite>()
        for (ses in unmarkedSessions) {
            val prev = deltas[ses.subjectId] ?: Pair(0, 0)
            deltas[ses.subjectId] = Pair(prev.first + 1, prev.second)
            writes.add(PendingSessionWrite(ses.sessionId, "present", nowIso))
        }

        val updatedSessions = snapshot.sessions.map {
            if (it.status == null) it.copy(status = "present") else it
        }
        val nextSnapshot = applySubjectDeltas(snapshot, deltas, updatedSessions)

        getPrefs(context).edit().putString(KEY_SNAPSHOT, serializeSnapshot(nextSnapshot)).apply()
        recordPendingActions(context, writes)
        return Pair(nextSnapshot, writes)
    }
}