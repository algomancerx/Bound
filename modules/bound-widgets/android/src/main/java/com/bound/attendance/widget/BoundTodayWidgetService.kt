package com.bound.attendance.widget

import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.widget.RemoteViews
import android.widget.RemoteViewsService

class BoundTodayWidgetService : RemoteViewsService() {
    override fun onGetViewFactory(intent: Intent): RemoteViewsFactory {
        return BoundTodayRemoteViewsFactory(applicationContext)
    }
}

private class BoundTodayRemoteViewsFactory(
    private val context: Context
) : RemoteViewsService.RemoteViewsFactory {

    private var sessions: List<WidgetSessionItem> = emptyList()

    override fun onCreate() {
        loadData()
    }

    override fun onDataSetChanged() {
        loadData()
    }

    override fun onDestroy() {
        sessions = emptyList()
    }

    private fun loadData() {
        val snapshot = WidgetStorage.getSnapshot(context)
        val isPro = WidgetStorage.isPro(context)
        sessions = if (isPro && snapshot != null && !snapshot.isHoliday) {
            snapshot.sessions
        } else {
            emptyList()
        }
    }

    override fun getCount(): Int = sessions.size

    override fun getViewAt(position: Int): RemoteViews? {
        if (position < 0 || position >= sessions.size) return null
        val session = sessions[position]
        val views = RemoteViews(context.packageName, R.layout.bound_today_widget_item)

        val subjectColorInt = try {
            Color.parseColor(session.subjectColor)
        } catch (_: Exception) {
            Color.parseColor("#3DDC84")
        }
        val statusColorInt = try {
            Color.parseColor(session.statusColor)
        } catch (_: Exception) {
            Color.parseColor("#3DDC84")
        }

        views.setInt(R.id.widget_subject_squircle, "setColorFilter", subjectColorInt)
        views.setTextViewText(R.id.widget_subject_initial, session.subjectCode.take(2).uppercase())
        views.setTextViewText(R.id.widget_subject_code, session.subjectCode)
        views.setTextViewText(R.id.widget_subject_pct, "${session.percentage}%")
        views.setTextColor(R.id.widget_subject_pct, statusColorInt)
        views.setTextViewText(R.id.widget_subject_subline, "${session.startTime} · ${session.statusLabel}")

        val isPresent = session.status == "present"
        val isAbsent = session.status == "absent"

        views.setImageViewResource(
            R.id.widget_btn_present_bg,
            if (isPresent) R.drawable.bg_widget_circle_present else R.drawable.bg_widget_circle_dark
        )
        views.setImageViewResource(
            R.id.widget_btn_absent_bg,
            if (isAbsent) R.drawable.bg_widget_circle_absent else R.drawable.bg_widget_circle_dark
        )

        // Fill-in intents for ListView template
        val openStatsFill = Intent().apply {
            action = BoundTodayWidgetReceiver.ACTION_OPEN_STATS
            putExtra(BoundTodayWidgetReceiver.EXTRA_SUBJECT_ID, session.subjectId)
        }
        views.setOnClickFillInIntent(R.id.widget_row_info, openStatsFill)

        val presentFill = Intent().apply {
            action = BoundTodayWidgetReceiver.ACTION_MARK_SESSION
            putExtra(BoundTodayWidgetReceiver.EXTRA_SESSION_ID, session.sessionId)
            putExtra(BoundTodayWidgetReceiver.EXTRA_TARGET_STATUS, "present")
        }
        views.setOnClickFillInIntent(R.id.widget_btn_present, presentFill)

        val absentFill = Intent().apply {
            action = BoundTodayWidgetReceiver.ACTION_MARK_SESSION
            putExtra(BoundTodayWidgetReceiver.EXTRA_SESSION_ID, session.sessionId)
            putExtra(BoundTodayWidgetReceiver.EXTRA_TARGET_STATUS, "absent")
        }
        views.setOnClickFillInIntent(R.id.widget_btn_absent, absentFill)

        return views
    }

    override fun getLoadingView(): RemoteViews? = null

    override fun getViewTypeCount(): Int = 1

    override fun getItemId(position: Int): Long {
        if (position < 0 || position >= sessions.size) return position.toLong()
        val s = sessions[position]
        return ((s.sessionId.hashCode().toLong() shl 32) or
            (s.subjectId.hashCode().toLong() and 0xFFFFFFFFL)) and 0x7FFFFFFFFFFFFFFFL
    }

    override fun hasStableIds(): Boolean = true
}
