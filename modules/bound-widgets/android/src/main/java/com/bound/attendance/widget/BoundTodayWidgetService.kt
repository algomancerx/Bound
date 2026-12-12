package com.bound.attendance.widget

import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.widget.RemoteViews
import android.widget.RemoteViewsService
import androidx.core.content.ContextCompat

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

    private fun resolveSubjectIconDrawable(category: String): Int {
        return when (category) {
            "physics" -> R.drawable.ic_subject_physics
            "computer-science" -> R.drawable.ic_subject_computer_science
            "economics" -> R.drawable.ic_subject_economics
            "chemistry" -> R.drawable.ic_subject_chemistry
            "mathematics" -> R.drawable.ic_subject_mathematics
            "biology" -> R.drawable.ic_subject_biology
            "medicine" -> R.drawable.ic_subject_medicine
            "electrical" -> R.drawable.ic_subject_electrical
            "engineering" -> R.drawable.ic_subject_engineering
            "literature" -> R.drawable.ic_subject_literature
            "languages" -> R.drawable.ic_subject_languages
            "history" -> R.drawable.ic_subject_history
            "law" -> R.drawable.ic_subject_law
            "psychology" -> R.drawable.ic_subject_psychology
            "art" -> R.drawable.ic_subject_art
            "music" -> R.drawable.ic_subject_music
            "geography" -> R.drawable.ic_subject_geography
            "sports" -> R.drawable.ic_subject_sports
            "media" -> R.drawable.ic_subject_media
            "environment" -> R.drawable.ic_subject_environment
            "veterinary" -> R.drawable.ic_subject_veterinary
            "anatomy" -> R.drawable.ic_subject_anatomy
            "physiology" -> R.drawable.ic_subject_physiology
            "livestock" -> R.drawable.ic_subject_livestock
            "pathology" -> R.drawable.ic_subject_pathology
            "pharmacology" -> R.drawable.ic_subject_pharmacology
            "database" -> R.drawable.ic_subject_database
            "architecture" -> R.drawable.ic_subject_architecture
            "farm-practices" -> R.drawable.ic_subject_farm_practices
            "public-health" -> R.drawable.ic_subject_public_health
            "extension" -> R.drawable.ic_subject_extension
            "clinical" -> R.drawable.ic_subject_clinical
            "genetics" -> R.drawable.ic_subject_genetics
            "nutrition" -> R.drawable.ic_subject_nutrition
            "biochemistry" -> R.drawable.ic_subject_biochemistry
            "microbiology" -> R.drawable.ic_subject_microbiology
            "parasitology" -> R.drawable.ic_subject_parasitology
            else -> R.drawable.ic_subject_general
        }
    }

    private fun resolveTierColor(statusColorHex: String): Int {
        val colorRes = when (statusColorHex.uppercase()) {
            "#FF6B72" -> R.color.widget_tier_danger
            "#FFB020" -> R.color.widget_tier_warning
            else -> R.color.widget_tier_safe
        }
        return ContextCompat.getColor(context, colorRes)
    }

    override fun getViewAt(position: Int): RemoteViews? {
        if (position < 0 || position >= sessions.size) return null
        val session = sessions[position]
        val views = RemoteViews(context.packageName, R.layout.bound_today_widget_item)

        val subjectColorInt = try {
            Color.parseColor(session.subjectColor)
        } catch (_: Exception) {
            Color.parseColor("#3DDC84")
        }
        val statusColorInt = resolveTierColor(session.statusColor)

        views.setInt(R.id.widget_subject_squircle, "setColorFilter", subjectColorInt)
        views.setImageViewResource(
            R.id.widget_subject_icon,
            resolveSubjectIconDrawable(session.subjectCategory)
        )
        views.setTextViewText(R.id.widget_subject_code, session.subjectCode)
        views.setTextViewText(R.id.widget_subject_pct, "${session.percentage}%")
        views.setTextColor(R.id.widget_subject_pct, statusColorInt)
        views.setTextViewText(R.id.widget_subject_subline, "${session.startTime} · ${session.statusLabel}")

        val isPresent = session.status == "present"
        val isAbsent = session.status == "absent"
        val unmarkedIconColor = ContextCompat.getColor(context, R.color.widget_action_icon_unmarked)

        views.setImageViewResource(
            R.id.widget_btn_present_bg,
            if (isPresent) R.drawable.bg_widget_circle_present else R.drawable.bg_widget_circle_dark
        )
        views.setInt(
            R.id.widget_btn_present_icon,
            "setColorFilter",
            if (isPresent) Color.WHITE else unmarkedIconColor
        )

        views.setImageViewResource(
            R.id.widget_btn_absent_bg,
            if (isAbsent) R.drawable.bg_widget_circle_absent else R.drawable.bg_widget_circle_dark
        )
        views.setInt(
            R.id.widget_btn_absent_icon,
            "setColorFilter",
            if (isAbsent) Color.WHITE else unmarkedIconColor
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
