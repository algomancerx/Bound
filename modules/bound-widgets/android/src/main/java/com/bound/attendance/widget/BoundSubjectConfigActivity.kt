package com.bound.attendance.widget

import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.text.TextUtils
import android.view.Gravity
import android.view.ViewGroup
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.core.content.ContextCompat
import androidx.core.content.res.ResourcesCompat
import androidx.glance.appwidget.GlanceAppWidgetManager
import androidx.glance.appwidget.updateAll
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlin.math.roundToInt

class BoundSubjectConfigActivity : Activity() {

    private var appWidgetId: Int = AppWidgetManager.INVALID_APPWIDGET_ID

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Default to CANCELED if user navigates back before selecting
        setResult(RESULT_CANCELED)

        appWidgetId = intent?.extras?.getInt(
            AppWidgetManager.EXTRA_APPWIDGET_ID,
            AppWidgetManager.INVALID_APPWIDGET_ID
        ) ?: AppWidgetManager.INVALID_APPWIDGET_ID

        if (appWidgetId == AppWidgetManager.INVALID_APPWIDGET_ID) {
            finish()
            return
        }

        val bgCanvas = ContextCompat.getColor(this, R.color.widget_bg)
        val cardBg = ContextCompat.getColor(this, R.color.widget_card_bg)
        val borderCol = ContextCompat.getColor(this, R.color.widget_border)
        val textPrimary = ContextCompat.getColor(this, R.color.widget_text_primary)
        val textMuted = ContextCompat.getColor(this, R.color.widget_text_muted)
        val amberColor = ContextCompat.getColor(this, R.color.widget_tier_warning)
        val safeColor = ContextCompat.getColor(this, R.color.widget_tier_safe)
        val dangerColor = ContextCompat.getColor(this, R.color.widget_tier_danger)
        val amberBg = ContextCompat.getColor(this, R.color.widget_pill_amber_bg)

        val fontRegular = resolveFigtreeFont("figtree_regular", Typeface.DEFAULT)
        val fontMedium = resolveFigtreeFont("figtree_medium", Typeface.DEFAULT)
        val fontBold = resolveFigtreeFont("figtree_bold", Typeface.DEFAULT_BOLD)

        val density = resources.displayMetrics.density
        fun dp(v: Int): Int = (v * density).roundToInt()

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(bgCanvas)
            setPadding(dp(20), dp(44), dp(20), dp(24))
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        }

        // Title & Subtitle
        val titleView = TextView(this).apply {
            text = "Pin Subject Widget"
            textSize = 24f
            setTextColor(textPrimary)
            typeface = fontBold
        }
        val subtitleView = TextView(this).apply {
            text = "Choose a subject to track, or auto-pin your lowest attendance course."
            textSize = 14f
            setTextColor(textMuted)
            typeface = fontRegular
            setPadding(0, dp(4), 0, dp(18))
        }
        root.addView(titleView)
        root.addView(subtitleView)

        val scroll = ScrollView(this).apply {
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                0,
                1f
            )
        }
        val listContainer = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
        }

        val snapshot = WidgetStorage.getSnapshot(this)
        val currentSelection = WidgetStorage.getPinnedSubject(this, appWidgetId)

        // 1. Auto: Lowest Subject Option
        val lowestSub = snapshot?.subjects?.filter { it.totalHeld > 0 }?.minByOrNull { it.percentage }
            ?: snapshot?.subjects?.firstOrNull()
        val autoSubtitle = if (lowestSub != null) {
            val pctStr = if (lowestSub.totalHeld == 0) "—%" else "${lowestSub.percentage.roundToInt()}%"
            "Tracking ${lowestSub.subjectCode} ($pctStr) right now"
        } else {
            "Automatically tracks whichever course needs attention most"
        }

        val isAutoSelected = currentSelection == WidgetStorage.AUTO_SUBJECT_ID
        val autoCard = buildSelectionRow(
            badgeText = "⚡",
            badgeBgColor = amberBg,
            badgeTextColor = amberColor,
            title = "Auto: Lowest Subject",
            subtitle = autoSubtitle,
            trailingText = "AUTO",
            trailingColor = amberColor,
            isSelected = isAutoSelected,
            cardBg = cardBg,
            borderCol = if (isAutoSelected) amberColor else borderCol,
            textPrimary = textPrimary,
            textMuted = textMuted,
            fontBold = fontBold,
            fontMedium = fontMedium,
            dp = ::dp
        )
        autoCard.setOnClickListener {
            confirmSelection(WidgetStorage.AUTO_SUBJECT_ID)
        }
        listContainer.addView(autoCard)

        // 2. Fixed Subject Rows
        val subjects = snapshot?.subjects ?: emptyList()
        if (subjects.isEmpty()) {
            val emptyNote = TextView(this).apply {
                text = "Open Bound once to load your courses, or tap Auto above to get started."
                textSize = 13f
                setTextColor(textMuted)
                setPadding(dp(4), dp(14), dp(4), dp(8))
            }
            listContainer.addView(emptyNote)
        } else {
            for (sub in subjects) {
                val subColor = try {
                    Color.parseColor(sub.subjectColor)
                } catch (_: Exception) {
                    safeColor
                }
                val tierColor = when (sub.tier) {
                    "danger" -> dangerColor
                    "warning" -> amberColor
                    "safe" -> safeColor
                    else -> textMuted
                }
                val pctStr = if (sub.totalHeld == 0) "—%" else "${sub.percentage.roundToInt()}%"
                val isSelected = currentSelection == sub.subjectId

                val row = buildSelectionRow(
                    badgeText = sub.subjectCode.take(2).uppercase(),
                    badgeBgColor = subColor,
                    badgeTextColor = Color.WHITE,
                    title = sub.subjectName,
                    subtitle = "${sub.subjectCode} · ${sub.statusLabel}",
                    trailingText = pctStr,
                    trailingColor = tierColor,
                    isSelected = isSelected,
                    cardBg = cardBg,
                    borderCol = if (isSelected) subColor else borderCol,
                    textPrimary = textPrimary,
                    textMuted = textMuted,
                    fontBold = fontBold,
                    fontMedium = fontMedium,
                    dp = ::dp
                )
                row.setOnClickListener {
                    confirmSelection(sub.subjectId)
                }
                listContainer.addView(row)
            }
        }

        scroll.addView(listContainer)
        root.addView(scroll)
        setContentView(root)
    }

    private fun buildSelectionRow(
        badgeText: String,
        badgeBgColor: Int,
        badgeTextColor: Int,
        title: String,
        subtitle: String,
        trailingText: String,
        trailingColor: Int,
        isSelected: Boolean,
        cardBg: Int,
        borderCol: Int,
        textPrimary: Int,
        textMuted: Int,
        fontBold: Typeface,
        fontMedium: Typeface,
        dp: (Int) -> Int
    ): LinearLayout {
        val card = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(14), dp(14), dp(14), dp(14))
            background = GradientDrawable().apply {
                shape = GradientDrawable.RECTANGLE
                cornerRadius = dp(20).toFloat()
                setColor(cardBg)
                setStroke(dp(if (isSelected) 2 else 1), borderCol)
            }
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                bottomMargin = dp(10)
            }
        }

        val iconTile = TextView(this).apply {
            text = badgeText
            textSize = 13f
            setTextColor(badgeTextColor)
            typeface = fontBold
            gravity = Gravity.CENTER
            background = GradientDrawable().apply {
                shape = GradientDrawable.RECTANGLE
                cornerRadius = dp(12).toFloat()
                setColor(badgeBgColor)
            }
            layoutParams = LinearLayout.LayoutParams(dp(40), dp(40)).apply {
                marginEnd = dp(12)
            }
        }

        val textCol = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
                marginEnd = dp(10)
            }
        }

        val titleTv = TextView(this).apply {
            text = title
            textSize = 15f
            setTextColor(textPrimary)
            typeface = fontBold
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
        }
        val subTv = TextView(this).apply {
            text = subtitle
            textSize = 12f
            setTextColor(textMuted)
            typeface = fontMedium
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
        }
        textCol.addView(titleTv)
        textCol.addView(subTv)

        val trailingTv = TextView(this).apply {
            text = trailingText
            textSize = 14f
            setTextColor(trailingColor)
            typeface = fontBold
            fontFeatureSettings = "tnum"
        }

        card.addView(iconTile)
        card.addView(textCol)
        card.addView(trailingTv)
        return card
    }

    private fun resolveFigtreeFont(name: String, fallback: Typeface): Typeface {
        val resId = resources.getIdentifier(name, "font", packageName)
        if (resId == 0) return fallback
        return try {
            ResourcesCompat.getFont(this, resId) ?: fallback
        } catch (_: Exception) {
            fallback
        }
    }

    private fun confirmSelection(subjectIdOrAuto: String) {
        WidgetStorage.setPinnedSubject(this, appWidgetId, subjectIdOrAuto)

        val resultIntent = Intent().apply {
            putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId)
        }
        setResult(RESULT_OK, resultIntent)

        CoroutineScope(Dispatchers.Main).launch {
            try {
                val manager = GlanceAppWidgetManager(this@BoundSubjectConfigActivity)
                val glanceId = manager.getGlanceIdBy(appWidgetId)
                BoundSubjectWidget().update(this@BoundSubjectConfigActivity, glanceId)
            } catch (_: Exception) {
                try {
                    BoundSubjectWidget().updateAll(this@BoundSubjectConfigActivity)
                } catch (_: Exception) {}
            } finally {
                finish()
            }
        }
    }
}