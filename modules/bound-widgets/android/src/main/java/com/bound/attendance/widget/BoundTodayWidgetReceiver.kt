package com.bound.attendance.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.view.View
import android.widget.RemoteViews
import androidx.glance.appwidget.updateAll
import kotlinx.coroutines.runBlocking
import java.util.concurrent.Executors

class BoundTodayWidgetReceiver : AppWidgetProvider() {

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        for (appWidgetId in appWidgetIds) {
            updateSingleWidget(context, appWidgetManager, appWidgetId)
        }
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        when (intent.action) {
            ACTION_MARK_SESSION -> {
                val sessionId = intent.getStringExtra(EXTRA_SESSION_ID) ?: return
                val targetStatus = intent.getStringExtra(EXTRA_TARGET_STATUS) ?: return

                if (!WidgetStorage.isPro(context)) {
                    context.startActivity(boundDeepLinkIntent(context, "bound://paywall?source=widget_action"))
                    return
                }

                // 1. Synchronous snapshot + pending-queue update (< 2ms)
                val pendingWrite = WidgetStorage.updateSessionStatus(context, sessionId, targetStatus)

                // 2. Immediate visual redraw via native RemoteViews (no WorkManager/Glance delay)
                updateAllWidgets(context)

                // 3. Persist to SQLite and refresh Subject widgets asynchronously
                val pendingResult = goAsync()
                bgExecutor.execute {
                    try {
                        if (pendingWrite != null) {
                            WidgetStorage.persistSessionWritesToSqlite(context, listOf(pendingWrite))
                        }
                        runBlocking {
                            try {
                                BoundSubjectWidget().updateAll(context)
                            } catch (e: Exception) {
                                e.printStackTrace()
                            }
                        }
                    } finally {
                        pendingResult.finish()
                    }
                }
            }

            ACTION_BATCH_MARK -> {
                if (!WidgetStorage.isPro(context)) {
                    context.startActivity(boundDeepLinkIntent(context, "bound://paywall?source=widget_batch"))
                    return
                }

                val writes = WidgetStorage.batchMarkAllPresent(context)
                updateAllWidgets(context)

                val pendingResult = goAsync()
                bgExecutor.execute {
                    try {
                        if (writes.isNotEmpty()) {
                            WidgetStorage.persistSessionWritesToSqlite(context, writes)
                        }
                        runBlocking {
                            try {
                                BoundSubjectWidget().updateAll(context)
                            } catch (e: Exception) {
                                e.printStackTrace()
                            }
                        }
                    } finally {
                        pendingResult.finish()
                    }
                }
            }

            ACTION_OPEN_STATS -> {
                val subjectId = intent.getStringExtra(EXTRA_SUBJECT_ID) ?: return
                context.startActivity(boundDeepLinkIntent(context, "bound://stats/$subjectId"))
            }
        }
    }

    companion object {
        const val ACTION_MARK_SESSION = "com.bound.attendance.widget.ACTION_MARK_SESSION"
        const val ACTION_BATCH_MARK = "com.bound.attendance.widget.ACTION_BATCH_MARK"
        const val ACTION_OPEN_STATS = "com.bound.attendance.widget.ACTION_OPEN_STATS"
        const val EXTRA_SESSION_ID = "session_id"
        const val EXTRA_TARGET_STATUS = "target_status"
        const val EXTRA_SUBJECT_ID = "subject_id"

        private val bgExecutor = Executors.newSingleThreadExecutor()

        fun updateAllWidgets(context: Context) {
            val appWidgetManager = AppWidgetManager.getInstance(context)
            val component = ComponentName(context, BoundTodayWidgetReceiver::class.java)
            val appWidgetIds = appWidgetManager.getAppWidgetIds(component)
            if (appWidgetIds.isEmpty()) return
            for (appWidgetId in appWidgetIds) {
                updateSingleWidget(context, appWidgetManager, appWidgetId)
            }
        }

        private fun updateSingleWidget(
            context: Context,
            appWidgetManager: AppWidgetManager,
            appWidgetId: Int
        ) {
            val views = buildRemoteViews(context, appWidgetId)
            appWidgetManager.updateAppWidget(appWidgetId, views)
            appWidgetManager.notifyAppWidgetViewDataChanged(appWidgetId, R.id.widget_sessions_list)
        }

        private fun buildRemoteViews(context: Context, appWidgetId: Int): RemoteViews {
            val snapshot = WidgetStorage.getSnapshot(context)
            val isPro = WidgetStorage.isPro(context)
            val views = RemoteViews(context.packageName, R.layout.bound_today_widget)

            // Header date & remaining count
            val contextText = when {
                snapshot == null -> "Today"
                snapshot.isHoliday -> "${snapshot.formattedDate} · Holiday"
                else -> "${snapshot.formattedDate} · ${snapshot.unmarkedCount} left"
            }
            views.setTextViewText(R.id.widget_date_text, contextText)

            // Brand lockup -> open Today tab
            val openTodayPi = PendingIntent.getActivity(
                context,
                1001,
                boundDeepLinkIntent(context, "bound:///"),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.widget_brand_lockup, openTodayPi)

            // Header right pill visibility
            val showAllPresent = isPro && snapshot != null && !snapshot.isHoliday &&
                snapshot.sessions.isNotEmpty() && snapshot.unmarkedCount > 0
            val showAllMarked = isPro && snapshot != null && !snapshot.isHoliday &&
                snapshot.sessions.isNotEmpty() && snapshot.unmarkedCount == 0
            val showProBadge = !isPro

            views.setViewVisibility(R.id.widget_btn_all_present, if (showAllPresent) View.VISIBLE else View.GONE)
            views.setViewVisibility(R.id.widget_badge_all_marked, if (showAllMarked) View.VISIBLE else View.GONE)
            views.setViewVisibility(R.id.widget_badge_pro, if (showProBadge) View.VISIBLE else View.GONE)

            if (showAllPresent) {
                val batchIntent = Intent(context, BoundTodayWidgetReceiver::class.java).apply {
                    action = ACTION_BATCH_MARK
                    addFlags(Intent.FLAG_RECEIVER_FOREGROUND)
                }
                val batchPi = PendingIntent.getBroadcast(
                    context,
                    1002,
                    batchIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                views.setOnClickPendingIntent(R.id.widget_btn_all_present, batchPi)
            }

            if (showProBadge) {
                val badgePaywallPi = PendingIntent.getActivity(
                    context,
                    1003,
                    boundDeepLinkIntent(context, "bound://paywall?source=widget_badge"),
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                views.setOnClickPendingIntent(R.id.widget_badge_pro, badgePaywallPi)
            }

            // Body states
            if (!isPro) {
                views.setViewVisibility(R.id.widget_sessions_list, View.GONE)
                views.setViewVisibility(R.id.widget_state_empty_card, View.GONE)
                views.setViewVisibility(R.id.widget_state_locked_card, View.VISIBLE)

                val lockedPaywallPi = PendingIntent.getActivity(
                    context,
                    1004,
                    boundDeepLinkIntent(context, "bound://paywall?source=widget_locked"),
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                views.setOnClickPendingIntent(R.id.widget_state_locked_card, lockedPaywallPi)
            } else if (snapshot == null) {
                views.setViewVisibility(R.id.widget_sessions_list, View.GONE)
                views.setViewVisibility(R.id.widget_state_locked_card, View.GONE)
                views.setViewVisibility(R.id.widget_state_empty_card, View.VISIBLE)
                views.setTextViewText(R.id.widget_empty_title, "Tap to open Bound")
                views.setTextViewText(R.id.widget_empty_subtitle, "Today's classes will sync automatically")
                views.setViewVisibility(R.id.widget_empty_subtitle, View.VISIBLE)
                views.setOnClickPendingIntent(R.id.widget_state_empty_card, openTodayPi)
            } else if (snapshot.isHoliday) {
                views.setViewVisibility(R.id.widget_sessions_list, View.GONE)
                views.setViewVisibility(R.id.widget_state_locked_card, View.GONE)
                views.setViewVisibility(R.id.widget_state_empty_card, View.VISIBLE)
                views.setTextViewText(R.id.widget_empty_title, snapshot.holidayLabel ?: "Holiday · No classes today")
                views.setViewVisibility(R.id.widget_empty_subtitle, View.GONE)
                views.setOnClickPendingIntent(R.id.widget_state_empty_card, openTodayPi)
            } else if (snapshot.sessions.isEmpty()) {
                views.setViewVisibility(R.id.widget_sessions_list, View.GONE)
                views.setViewVisibility(R.id.widget_state_locked_card, View.GONE)
                views.setViewVisibility(R.id.widget_state_empty_card, View.VISIBLE)
                views.setTextViewText(R.id.widget_empty_title, "No classes scheduled today · Tap to view timetable")
                views.setViewVisibility(R.id.widget_empty_subtitle, View.GONE)
                views.setOnClickPendingIntent(R.id.widget_state_empty_card, openTodayPi)
            } else {
                views.setViewVisibility(R.id.widget_state_empty_card, View.GONE)
                views.setViewVisibility(R.id.widget_state_locked_card, View.GONE)
                views.setViewVisibility(R.id.widget_sessions_list, View.VISIBLE)

                val serviceIntent = Intent(context, BoundTodayWidgetService::class.java).apply {
                    putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId)
                    data = Uri.parse(toUri(Intent.URI_INTENT_SCHEME))
                }
                @Suppress("DEPRECATION")
                views.setRemoteAdapter(R.id.widget_sessions_list, serviceIntent)

                val templateIntent = Intent(context, BoundTodayWidgetReceiver::class.java).apply {
                    addFlags(Intent.FLAG_RECEIVER_FOREGROUND)
                }
                val mutableFlag = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    PendingIntent.FLAG_MUTABLE
                } else {
                    0
                }
                val templatePi = PendingIntent.getBroadcast(
                    context,
                    1005 + appWidgetId,
                    templateIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or mutableFlag
                )
                views.setPendingIntentTemplate(R.id.widget_sessions_list, templatePi)
            }

            return views
        }
    }
}
