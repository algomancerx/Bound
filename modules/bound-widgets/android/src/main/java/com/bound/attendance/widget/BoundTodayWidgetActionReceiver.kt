package com.bound.attendance.widget

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log
import androidx.glance.appwidget.updateAll
import kotlinx.coroutines.runBlocking
import java.util.concurrent.Executors

/**
 * Non-exported receiver for internal Today widget actions (mark, batch mark, open stats).
 * PendingIntents created by our own app can still deliver directly to non-exported components.
 */
class BoundTodayWidgetActionReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
            BoundTodayWidgetReceiver.ACTION_MARK_SESSION -> {
                val sessionId = intent.getStringExtra(BoundTodayWidgetReceiver.EXTRA_SESSION_ID) ?: return
                val targetStatus = intent.getStringExtra(BoundTodayWidgetReceiver.EXTRA_TARGET_STATUS) ?: return

                if (!WidgetStorage.isPro(context)) {
                    try {
                        context.startActivity(boundDeepLinkIntent(context, "bound://paywall?source=widget_action"))
                    } catch (e: Exception) {
                        Log.e(TAG, "Failed to launch paywall from widget action", e)
                    }
                    return
                }

                // 1. Update snapshot & pending queue in-memory (no main-thread fsync or double JSON parse)
                val result = WidgetStorage.updateSessionStatusWithSnapshot(context, sessionId, targetStatus)
                    ?: return
                val (nextSnapshot, pendingWrite) = result

                // 2. Immediate visual redraw using the already-computed snapshot
                BoundTodayWidgetReceiver.updateAllWidgets(context, nextSnapshot)

                // 3. Persist to SQLite (guarded by user_version) and refresh Subject widgets asynchronously
                val pendingResult = goAsync()
                bgExecutor.execute {
                    try {
                        WidgetStorage.persistSessionWritesToSqlite(context, listOf(pendingWrite))
                        runBlocking {
                            try {
                                BoundSubjectWidget().updateAll(context)
                            } catch (e: Exception) {
                                Log.e(TAG, "Failed to refresh Subject widget after mark", e)
                            }
                        }
                    } finally {
                        pendingResult.finish()
                    }
                }
            }

            BoundTodayWidgetReceiver.ACTION_BATCH_MARK -> {
                if (!WidgetStorage.isPro(context)) {
                    try {
                        context.startActivity(boundDeepLinkIntent(context, "bound://paywall?source=widget_batch"))
                    } catch (e: Exception) {
                        Log.e(TAG, "Failed to launch paywall from widget batch action", e)
                    }
                    return
                }

                val result = WidgetStorage.batchMarkAllPresentWithSnapshot(context) ?: return
                val (nextSnapshot, writes) = result
                BoundTodayWidgetReceiver.updateAllWidgets(context, nextSnapshot)

                val pendingResult = goAsync()
                bgExecutor.execute {
                    try {
                        WidgetStorage.persistSessionWritesToSqlite(context, writes)
                        runBlocking {
                            try {
                                BoundSubjectWidget().updateAll(context)
                            } catch (e: Exception) {
                                Log.e(TAG, "Failed to refresh Subject widget after batch mark", e)
                            }
                        }
                    } finally {
                        pendingResult.finish()
                    }
                }
            }

            BoundTodayWidgetReceiver.ACTION_OPEN_STATS -> {
                val subjectId = intent.getStringExtra(BoundTodayWidgetReceiver.EXTRA_SUBJECT_ID) ?: return
                try {
                    context.startActivity(boundDeepLinkIntent(context, "bound://stats/$subjectId"))
                } catch (e: Exception) {
                    Log.e(TAG, "Failed to open stats deep link for subject=$subjectId", e)
                }
            }
        }
    }

    companion object {
        private const val TAG = "BoundWidget"
        private val bgExecutor = Executors.newSingleThreadExecutor()
    }
}
