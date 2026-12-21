package com.bound.attendance.widget

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.os.Build
import androidx.glance.appwidget.updateAll
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking

class BoundWidgetsModule : Module() {

    private suspend fun refreshSubjectWidgets(context: Context) {
        try {
            BoundSubjectWidget().updateAll(context)
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    override fun definition() = ModuleDefinition {
        Name("BoundWidgets")

        Function("updateSnapshot") { jsonStr: String ->
            val context = appContext.reactContext?.applicationContext ?: return@Function false
            WidgetStorage.saveSnapshotJson(context, jsonStr)
            try {
                BoundTodayWidgetReceiver.updateAllWidgets(context)
            } catch (e: Exception) {
                e.printStackTrace()
            }
            CoroutineScope(Dispatchers.Main).launch {
                refreshSubjectWidgets(context)
            }
            return@Function true
        }

        Function("setEntitlementStatus") { isPro: Boolean ->
            val context = appContext.reactContext?.applicationContext ?: return@Function false
            WidgetStorage.setPro(context, isPro)
            try {
                BoundTodayWidgetReceiver.updateAllWidgets(context)
            } catch (e: Exception) {
                e.printStackTrace()
            }
            CoroutineScope(Dispatchers.Main).launch {
                refreshSubjectWidgets(context)
            }
            return@Function true
        }

        Function("getEntitlementStatus") {
            val context = appContext.reactContext ?: return@Function false
            return@Function WidgetStorage.isPro(context)
        }

        Function("consumePendingActions") {
            val context = appContext.reactContext ?: return@Function "[]"
            return@Function WidgetStorage.consumePendingActionsJson(context)
        }

        Function("getLastWidgetError") {
            val context = appContext.reactContext ?: return@Function null
            val err = WidgetStorage.getLastError(context) ?: return@Function null
            return@Function org.json.JSONObject().apply {
                put("message", err.first)
                put("timestamp", err.second)
            }.toString()
        }

        Function("clearLastWidgetError") {
            val context = appContext.reactContext ?: return@Function false
            WidgetStorage.clearLastError(context)
            return@Function true
        }

        Function("copyTextToClipboard") { text: String ->
            val context = appContext.reactContext ?: return@Function false
            return@Function try {
                val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as? android.content.ClipboardManager
                    ?: return@Function false
                val clip = android.content.ClipData.newPlainText("Bound Widget Error", text)
                clipboard.setPrimaryClip(clip)
                true
            } catch (_: Exception) {
                false
            }
        }

        AsyncFunction("requestWidgetUpdate") {
            val context = appContext.reactContext?.applicationContext ?: return@AsyncFunction false
            try {
                BoundTodayWidgetReceiver.updateAllWidgets(context)
            } catch (e: Exception) {
                e.printStackTrace()
            }
            runBlocking {
                refreshSubjectWidgets(context)
            }
            return@AsyncFunction true
        }

        AsyncFunction("pinSubjectWidget") { subjectId: String ->
            val context = appContext.reactContext ?: return@AsyncFunction false
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
                return@AsyncFunction false
            }
            val appWidgetManager = AppWidgetManager.getInstance(context)
            if (!appWidgetManager.isRequestPinAppWidgetSupported) {
                return@AsyncFunction false
            }
            WidgetStorage.setPendingPinSubject(context, subjectId.ifBlank { WidgetStorage.AUTO_SUBJECT_ID })
            val provider = ComponentName(context, BoundSubjectWidgetReceiver::class.java)
            return@AsyncFunction appWidgetManager.requestPinAppWidget(provider, null, null)
        }
    }
}