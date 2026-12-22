package com.bound.attendance.widget

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.util.Log
import android.view.View
import android.widget.RemoteViews
import java.util.Calendar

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
            ACTION_MIDNIGHT_REFRESH,
            Intent.ACTION_DATE_CHANGED,
            Intent.ACTION_TIMEZONE_CHANGED,
            Intent.ACTION_TIME_CHANGED,
            Intent.ACTION_BOOT_COMPLETED,
            Intent.ACTION_MY_PACKAGE_REPLACED -> {
                scheduleMidnightRefresh(context)
                updateAllWidgets(context)
            }
        }
    }

    companion object {
        private const val TAG = "BoundWidget"
        const val ACTION_MIDNIGHT_REFRESH = "com.bound.attendance.widget.ACTION_MIDNIGHT_REFRESH"
        const val ACTION_MARK_SESSION = "com.bound.attendance.widget.ACTION_MARK_SESSION"
        const val ACTION_BATCH_MARK = "com.bound.attendance.widget.ACTION_BATCH_MARK"
        const val ACTION_OPEN_STATS = "com.bound.attendance.widget.ACTION_OPEN_STATS"
        const val EXTRA_SESSION_ID = "session_id"
        const val EXTRA_TARGET_STATUS = "target_status"
        const val EXTRA_SUBJECT_ID = "subject_id"

        fun scheduleMidnightRefresh(context: Context) {
            try {
                val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
                val nextMidnight = Calendar.getInstance().apply {
                    add(Calendar.DAY_OF_YEAR, 1)
                    set(Calendar.HOUR_OF_DAY, 0)
                    set(Calendar.MINUTE, 0)
                    set(Calendar.SECOND, 5)
                    set(Calendar.MILLISECOND, 0)
                }.timeInMillis

                val intent = Intent(context, BoundTodayWidgetReceiver::class.java).apply {
                    setPackage(context.packageName)
                    action = ACTION_MIDNIGHT_REFRESH
                }
                val pi = PendingIntent.getBroadcast(
                    context,
                    9001,
                    intent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, nextMidnight, pi)
            } catch (e: Exception) {
                Log.w(TAG, "Failed to schedule midnight widget refresh", e)
            }
        }

        fun updateAllWidgets(context: Context, snapshotOverride: WidgetSnapshot? = null) {
            try {
                scheduleMidnightRefresh(context)
                val appWidgetManager = AppWidgetManager.getInstance(context)
                val component = ComponentName(context, BoundTodayWidgetReceiver::class.java)
                val appWidgetIds = appWidgetManager.getAppWidgetIds(component)
                if (appWidgetIds.isEmpty()) return
                for (appWidgetId in appWidgetIds) {
                    updateSingleWidget(context, appWidgetManager, appWidgetId, snapshotOverride)
                }
            } catch (e: Exception) {
                Log.e(TAG, "Failed to update all Today widgets", e)
                WidgetStorage.recordLastError(context, "updateAllWidgets error: ${e.message ?: e.javaClass.simpleName}")
            }
        }

        private fun buildErrorRemoteViews(
            context: Context,
            appWidgetId: Int,
            detail: String
        ): RemoteViews {
            val openPi = PendingIntent.getActivity(
                context,
                appWidgetId * 10 + 9,
                boundDeepLinkIntent(context, "bound:///"),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            return RemoteViews(context.packageName, R.layout.bound_widget_error).apply {
                setTextViewText(R.id.bound_error_title, "Bound · Tap to open")
                setTextViewText(R.id.bound_error_detail, detail)
                setOnClickPendingIntent(R.id.bound_error_root, openPi)
            }
        }

        private fun updateSingleWidget(
            context: Context,
            appWidgetManager: AppWidgetManager,
            appWidgetId: Int,
            snapshotOverride: WidgetSnapshot? = null
        ) {
            try {
                val views = buildRemoteViews(context, appWidgetId, snapshotOverride)
                appWidgetManager.updateAppWidget(appWidgetId, views)
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
                    @Suppress("DEPRECATION")
                    appWidgetManager.notifyAppWidgetViewDataChanged(appWidgetId, R.id.widget_sessions_list)
                }
            } catch (e: Exception) {
                val detail = "${e.javaClass.simpleName}: ${e.message ?: "Unknown error"}"
                Log.e(TAG, "Failed to update Today widget id=$appWidgetId: $detail", e)
                WidgetStorage.recordLastError(context, detail)
                try {
                    appWidgetManager.updateAppWidget(
                        appWidgetId,
                        buildErrorRemoteViews(context, appWidgetId, "Tap to open Bound and retry")
                    )
                } catch (fallbackErr: Exception) {
                    Log.e(TAG, "Failed to push fallback error view", fallbackErr)
                }
            }
        }

        private fun buildRemoteViews(
            context: Context,
            appWidgetId: Int,
            snapshotOverride: WidgetSnapshot? = null
        ): RemoteViews {
            return try {
                buildRemoteViewsInternal(context, appWidgetId, snapshotOverride)
            } catch (e: Exception) {
                val detail = "${e.javaClass.simpleName}: ${e.message ?: "Unknown error"}"
                Log.e(TAG, "buildRemoteViews failed for id=$appWidgetId: $detail", e)
                WidgetStorage.recordLastError(context, detail)
                buildErrorRemoteViews(context, appWidgetId, "Tap to open Bound and retry")
            }
        }

        private fun buildRemoteViewsInternal(
            context: Context,
            appWidgetId: Int,
            snapshotOverride: WidgetSnapshot? = null
        ): RemoteViews {
            val snapshot = snapshotOverride ?: WidgetStorage.getSnapshot(context)
            val isStale = snapshot != null && WidgetStorage.isSnapshotStale(snapshot)
            val isPro = WidgetStorage.isPro(context)
            val views = RemoteViews(context.packageName, R.layout.bound_today_widget)

            // Header date & remaining count
            val contextText = when {
                snapshot == null || isStale -> "Today"
                snapshot.isHoliday -> "${snapshot.formattedDate} · Holiday"
                else -> "${snapshot.formattedDate} · ${snapshot.unmarkedCount} left"
            }
            views.setTextViewText(R.id.widget_date_text, contextText)

            // Brand lockup -> open Today tab (unique requestCode per widget instance)
            val openTodayPi = PendingIntent.getActivity(
                context,
                appWidgetId * 10 + 1,
                boundDeepLinkIntent(context, "bound:///"),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.widget_brand_lockup, openTodayPi)

            // Header right pill visibility
            val showAllPresent = isPro && snapshot != null && !isStale && !snapshot.isHoliday &&
                snapshot.sessions.isNotEmpty() && snapshot.unmarkedCount > 0
            val showAllMarked = isPro && snapshot != null && !isStale && !snapshot.isHoliday &&
                snapshot.sessions.isNotEmpty() && snapshot.unmarkedCount == 0
            val showProBadge = !isPro

            views.setViewVisibility(R.id.widget_btn_all_present, if (showAllPresent) View.VISIBLE else View.GONE)
            views.setViewVisibility(R.id.widget_badge_all_marked, if (showAllMarked) View.VISIBLE else View.GONE)
            views.setViewVisibility(R.id.widget_badge_pro, if (showProBadge) View.VISIBLE else View.GONE)

            if (showAllPresent) {
                val batchIntent = Intent(context, BoundTodayWidgetActionReceiver::class.java).apply {
                    setPackage(context.packageName)
                    action = ACTION_BATCH_MARK
                    addFlags(Intent.FLAG_RECEIVER_FOREGROUND)
                }
                val batchPi = PendingIntent.getBroadcast(
                    context,
                    appWidgetId * 10 + 2,
                    batchIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                views.setOnClickPendingIntent(R.id.widget_btn_all_present, batchPi)
            }

            if (showProBadge) {
                val badgePaywallPi = PendingIntent.getActivity(
                    context,
                    appWidgetId * 10 + 3,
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
                    appWidgetId * 10 + 4,
                    boundDeepLinkIntent(context, "bound://paywall?source=widget_locked"),
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                views.setOnClickPendingIntent(R.id.widget_state_locked_card, lockedPaywallPi)
            } else if (snapshot == null || isStale) {
                views.setViewVisibility(R.id.widget_sessions_list, View.GONE)
                views.setViewVisibility(R.id.widget_state_locked_card, View.GONE)
                views.setViewVisibility(R.id.widget_state_empty_card, View.VISIBLE)
                views.setTextViewText(R.id.widget_empty_title, if (isStale) "Open Bound to sync" else "Tap to open Bound")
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

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    val builder = RemoteViews.RemoteCollectionItems.Builder()
                    for (session in snapshot.sessions) {
                        builder.addItem(
                            stableSessionItemId(session),
                            buildTodaySessionItemViews(context, session)
                        )
                    }
                    builder.setHasStableIds(true)
                    builder.setViewTypeCount(1)
                    views.setRemoteAdapter(R.id.widget_sessions_list, builder.build())
                } else {
                    val serviceIntent = Intent(context, BoundTodayWidgetService::class.java).apply {
                        putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId)
                        data = Uri.parse(toUri(Intent.URI_INTENT_SCHEME))
                    }
                    @Suppress("DEPRECATION")
                    views.setRemoteAdapter(R.id.widget_sessions_list, serviceIntent)
                }

                val templateIntent = Intent(context, BoundTodayWidgetActionReceiver::class.java).apply {
                    setPackage(context.packageName)
                    addFlags(Intent.FLAG_RECEIVER_FOREGROUND)
                }
                val mutableFlag = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    PendingIntent.FLAG_MUTABLE
                } else {
                    0
                }
                val templatePi = PendingIntent.getBroadcast(
                    context,
                    appWidgetId * 10 + 5,
                    templateIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or mutableFlag
                )
                views.setPendingIntentTemplate(R.id.widget_sessions_list, templatePi)
            }

            return views
        }
    }
}