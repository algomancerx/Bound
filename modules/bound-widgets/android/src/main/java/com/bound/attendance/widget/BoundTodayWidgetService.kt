package com.bound.attendance.widget

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.util.Log
import android.widget.RemoteViews
import android.widget.RemoteViewsService
import androidx.core.content.ContextCompat
import androidx.core.graphics.drawable.DrawableCompat
import java.util.concurrent.ConcurrentHashMap
import kotlin.math.roundToInt

private const val TAG = "BoundWidget"
private val iconBitmapCache = ConcurrentHashMap<String, Bitmap>()

internal fun renderTintedDrawableBitmap(
    context: Context,
    resId: Int,
    sizeDp: Int,
    tintColor: Int?
): Bitmap? {
    val density = context.resources.displayMetrics.density
    val sizePx = (sizeDp * density).roundToInt().coerceAtLeast(16)
    val key = "$resId:$sizePx:${tintColor ?: "none"}"
    iconBitmapCache[key]?.let { if (!it.isRecycled) return it }

    return try {
        val raw = ContextCompat.getDrawable(context, resId)?.mutate() ?: return null
        val drawable = DrawableCompat.wrap(raw)
        if (tintColor != null) {
            DrawableCompat.setTint(drawable, tintColor)
        }
        val bitmap = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        drawable.setBounds(0, 0, sizePx, sizePx)
        drawable.draw(canvas)
        iconBitmapCache[key] = bitmap
        bitmap
    } catch (e: Exception) {
        Log.e(TAG, "Failed to render drawable resId=$resId to bitmap", e)
        null
    }
}

internal fun stableSessionItemId(session: WidgetSessionItem): Long {
    return ((session.sessionId.hashCode().toLong() shl 32) or
        (session.subjectId.hashCode().toLong() and 0xFFFFFFFFL)) and 0x7FFFFFFFFFFFFFFFL
}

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

private fun resolveTierColor(context: Context, statusColorHex: String): Int {
    val colorRes = when (statusColorHex.uppercase()) {
        "#FF6B72" -> R.color.widget_tier_danger
        "#FFB020" -> R.color.widget_tier_warning
        else -> R.color.widget_tier_safe
    }
    return ContextCompat.getColor(context, colorRes)
}

internal fun buildTodaySessionItemViews(
    context: Context,
    session: WidgetSessionItem
): RemoteViews {
    return try {
        val views = RemoteViews(context.packageName, R.layout.bound_today_widget_item)

        val subjectColorInt = try {
            Color.parseColor(session.subjectColor)
        } catch (_: Exception) {
            Color.parseColor("#3DDC84")
        }
        val statusColorInt = resolveTierColor(context, session.statusColor)

        val squircleBmp = renderTintedDrawableBitmap(context, R.drawable.bg_widget_squircle, 32, subjectColorInt)
        if (squircleBmp != null) {
            views.setImageViewBitmap(R.id.widget_subject_squircle, squircleBmp)
        } else {
            views.setInt(R.id.widget_subject_squircle, "setColorFilter", subjectColorInt)
        }

        val iconResId = resolveSubjectIconDrawable(session.subjectCategory)
        val iconBmp = renderTintedDrawableBitmap(context, iconResId, 18, Color.WHITE)
        if (iconBmp != null) {
            views.setImageViewBitmap(R.id.widget_subject_icon, iconBmp)
        } else {
            views.setImageViewResource(R.id.widget_subject_icon, iconResId)
        }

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
        val presentTint = if (isPresent) Color.WHITE else unmarkedIconColor
        val presentBmp = renderTintedDrawableBitmap(context, R.drawable.ic_widget_check, 15, presentTint)
        if (presentBmp != null) {
            views.setImageViewBitmap(R.id.widget_btn_present_icon, presentBmp)
        } else {
            views.setInt(R.id.widget_btn_present_icon, "setColorFilter", presentTint)
        }

        views.setImageViewResource(
            R.id.widget_btn_absent_bg,
            if (isAbsent) R.drawable.bg_widget_circle_absent else R.drawable.bg_widget_circle_dark
        )
        val absentTint = if (isAbsent) Color.WHITE else unmarkedIconColor
        val absentBmp = renderTintedDrawableBitmap(context, R.drawable.ic_widget_close, 14, absentTint)
        if (absentBmp != null) {
            views.setImageViewBitmap(R.id.widget_btn_absent_icon, absentBmp)
        } else {
            views.setInt(R.id.widget_btn_absent_icon, "setColorFilter", absentTint)
        }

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

        views
    } catch (e: Exception) {
        val detail = "${e.javaClass.simpleName}: ${e.message ?: "Unknown error"}"
        Log.e(TAG, "Failed to build session item view (${session.sessionId}): $detail", e)
        WidgetStorage.recordLastError(context, "Item render error: $detail")
        RemoteViews(context.packageName, R.layout.bound_widget_error).apply {
            setTextViewText(R.id.bound_error_title, "Bound · Tap to open")
            setTextViewText(R.id.bound_error_detail, "Could not display class row")
        }
    }
}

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
        sessions = if (isPro && snapshot != null && !WidgetStorage.isSnapshotStale(snapshot) && !snapshot.isHoliday) {
            snapshot.sessions
        } else {
            emptyList()
        }
    }

    override fun getCount(): Int = sessions.size

    override fun getViewAt(position: Int): RemoteViews? {
        if (position < 0 || position >= sessions.size) return null
        return buildTodaySessionItemViews(context, sessions[position])
    }

    override fun getLoadingView(): RemoteViews? = null

    override fun getViewTypeCount(): Int = 1

    override fun getItemId(position: Int): Long {
        if (position < 0 || position >= sessions.size) return position.toLong()
        return stableSessionItemId(sessions[position])
    }

    override fun hasStableIds(): Boolean = true
}