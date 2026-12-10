package com.mindbalance.usagestats

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.net.Uri
import android.os.BatteryManager
import android.os.Build
import android.os.PowerManager
import android.os.Process
import android.provider.Settings
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale

class UsageStatsModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "UsageStatsModule"

    private fun isUsagePermissionGranted(): Boolean {
        val appOps = reactContext.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
        val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            appOps.unsafeCheckOpNoThrow(
                AppOpsManager.OPSTR_GET_USAGE_STATS,
                Process.myUid(),
                reactContext.packageName
            )
        } else {
            @Suppress("DEPRECATION")
            appOps.checkOpNoThrow(
                AppOpsManager.OPSTR_GET_USAGE_STATS,
                Process.myUid(),
                reactContext.packageName
            )
        }
        return mode == AppOpsManager.MODE_ALLOWED
    }

    @ReactMethod
    fun hasUsageAccessPermission(promise: Promise) {
        try {
            promise.resolve(isUsagePermissionGranted())
        } catch (e: Exception) {
            promise.reject("PERMISSION_CHECK_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun openUsageAccessSettings(promise: Promise) {
        try {
            val intent = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            reactContext.startActivity(intent)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("OPEN_SETTINGS_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun hasOverlayPermission(promise: Promise) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                promise.resolve(Settings.canDrawOverlays(reactContext))
            } else {
                promise.resolve(true)
            }
        } catch (e: Exception) {
            promise.reject("OVERLAY_CHECK_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun openOverlaySettings(promise: Promise) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                val intent = Intent(
                    Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    Uri.parse("package:${reactContext.packageName}")
                ).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                reactContext.startActivity(intent)
            }
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("OPEN_OVERLAY_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun syncRuleToNative(pkgName: String, maxMins: Int, actualMins: Int, isBlocked: Boolean, parentPin: String, promise: Promise) {
        try {
            val prefs = reactContext.getSharedPreferences("mindbalance_prefs", Context.MODE_PRIVATE)
            prefs.edit()
                .putBoolean("rule_active_$pkgName", isBlocked)
                .putInt("rule_max_mins_$pkgName", maxMins)
                .putInt("rule_actual_mins_$pkgName", actualMins)
                .putString("parent_pin", parentPin)
                .apply()

            // Start or trigger background AppBlockerService
            val serviceIntent = Intent(reactContext, AppBlockerService::class.java)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                reactContext.startForegroundService(serviceIntent)
            } else {
                reactContext.startService(serviceIntent)
            }

            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("SYNC_RULE_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun triggerAppLockActivity(pkgName: String, appName: String, promise: Promise) {
        try {
            val lockIntent = Intent(reactContext, AppLockActivity::class.java).apply {
                putExtra("package_name", pkgName)
                putExtra("app_name", appName)
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            reactContext.startActivity(lockIntent)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("TRIGGER_LOCK_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun getDailyUsageStats(dateIso: String, promise: Promise) {
        if (!isUsagePermissionGranted()) {
            promise.reject(
                "PERMISSION_DENIED",
                "PACKAGE_USAGE_STATS permission has not been granted by the user."
            )
            return
        }

        try {
            val sdf = SimpleDateFormat("yyyy-MM-dd", Locale.US)
            val targetDate = sdf.parse(dateIso)
                ?: throw IllegalArgumentException("Invalid date format. Expected YYYY-MM-DD.")

            val cal = Calendar.getInstance()
            cal.time = targetDate
            cal.set(Calendar.HOUR_OF_DAY, 0)
            cal.set(Calendar.MINUTE, 0)
            cal.set(Calendar.SECOND, 0)
            cal.set(Calendar.MILLISECOND, 0)
            val startMs = cal.timeInMillis

            val nowMs = System.currentTimeMillis()
            cal.add(Calendar.DAY_OF_MONTH, 1)
            val endMs = minOf(cal.timeInMillis, nowMs)

            val usageStatsManager =
                reactContext.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
            val events = usageStatsManager.queryEvents(startMs, endMs)

            val totalDurationMsMap = mutableMapOf<String, Long>()
            val launchCountMap = mutableMapOf<String, Int>()
            var deviceUnlockCount = 0
            var activePkg: String? = null
            var activeStartMs: Long = 0L

            val ignoredPackages = setOf(
                reactContext.packageName,
                "com.android.systemui",
                "com.google.android.apps.nexuslauncher",
                "com.android.launcher3",
                "com.sec.android.app.launcher"
            )

            val event = UsageEvents.Event()
            while (events.hasNextEvent()) {
                events.getNextEvent(event)
                val pkg = event.packageName
                val ts = event.timeStamp

                when (event.eventType) {
                    UsageEvents.Event.ACTIVITY_RESUMED,
                    @Suppress("DEPRECATION")
                    UsageEvents.Event.MOVE_TO_FOREGROUND -> {
                        if (activePkg != null && activeStartMs > 0L && ts > activeStartMs) {
                            val delta = ts - activeStartMs
                            if (delta < 4 * 60 * 60 * 1000L && activePkg !in ignoredPackages) {
                                totalDurationMsMap[activePkg!!] =
                                    (totalDurationMsMap[activePkg!!] ?: 0L) + delta
                            }
                        }
                        if (pkg != null && pkg !in ignoredPackages) {
                            if (pkg != activePkg) {
                                launchCountMap[pkg] = (launchCountMap[pkg] ?: 0) + 1
                            }
                            activePkg = pkg
                            activeStartMs = ts
                        } else {
                            activePkg = null
                            activeStartMs = 0L
                        }
                    }
                    UsageEvents.Event.ACTIVITY_PAUSED,
                    @Suppress("DEPRECATION")
                    UsageEvents.Event.MOVE_TO_BACKGROUND -> {
                        if (pkg != null && pkg == activePkg && activeStartMs > 0L && ts > activeStartMs) {
                            val delta = ts - activeStartMs
                            if (delta < 4 * 60 * 60 * 1000L && pkg !in ignoredPackages) {
                                totalDurationMsMap[pkg] =
                                    (totalDurationMsMap[pkg] ?: 0L) + delta
                            }
                            activePkg = null
                            activeStartMs = 0L
                        }
                    }
                    UsageEvents.Event.SCREEN_NON_INTERACTIVE,
                    UsageEvents.Event.KEYGUARD_SHOWN -> {
                        if (activePkg != null && activeStartMs > 0L && ts > activeStartMs) {
                            val delta = ts - activeStartMs
                            if (delta < 4 * 60 * 60 * 1000L && activePkg !in ignoredPackages) {
                                totalDurationMsMap[activePkg!!] =
                                    (totalDurationMsMap[activePkg!!] ?: 0L) + delta
                            }
                        }
                        activePkg = null
                        activeStartMs = 0L
                    }
                    UsageEvents.Event.KEYGUARD_HIDDEN -> {
                        deviceUnlockCount += 1
                    }
                }
            }

            val powerManager = reactContext.getSystemService(Context.POWER_SERVICE) as? PowerManager
            val isScreenOn = powerManager?.isInteractive ?: true
            if (isScreenOn && activePkg != null && activeStartMs > 0L && endMs > activeStartMs) {
                val delta = endMs - activeStartMs
                if (delta < 30 * 60 * 1000L && activePkg !in ignoredPackages) {
                    totalDurationMsMap[activePkg!!] =
                        (totalDurationMsMap[activePkg!!] ?: 0L) + delta
                }
            }

            val pm = reactContext.packageManager
            val resultArray = Arguments.createArray()

            for ((pkg, durationMs) in totalDurationMsMap) {
                if (pkg == reactContext.packageName) continue
                val durationSeconds = (durationMs / 1000L).toInt()
                if (durationSeconds < 5) continue

                val appLabel = try {
                    val appInfo = pm.getApplicationInfo(pkg, 0)
                    pm.getApplicationLabel(appInfo).toString()
                } catch (_: PackageManager.NameNotFoundException) {
                    pkg
                }

                val item = Arguments.createMap().apply {
                    putString("package_name", pkg)
                    putString("app_name", appLabel)
                    putString("date", dateIso)
                    putInt("duration_seconds", durationSeconds)
                    putInt("unlock_count", launchCountMap[pkg] ?: 1)
                }
                resultArray.pushMap(item)
            }

            val payload = Arguments.createMap().apply {
                putString("date", dateIso)
                putInt("device_unlocks", deviceUnlockCount)
                putArray("records", resultArray)
            }
            promise.resolve(payload)
        } catch (e: Exception) {
            promise.reject("USAGE_QUERY_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun getBatteryStats(promise: Promise) {
        try {
            val ifilter = IntentFilter(Intent.ACTION_BATTERY_CHANGED)
            val batteryStatus = reactContext.registerReceiver(null, ifilter)
            val level = batteryStatus?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
            val scale = batteryStatus?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100
            val pct = if (level >= 0 && scale > 0) (level * 100) / scale else 0
            val status = batteryStatus?.getIntExtra(BatteryManager.EXTRA_STATUS, -1) ?: -1
            val isCharging = status == BatteryManager.BATTERY_STATUS_CHARGING ||
                status == BatteryManager.BATTERY_STATUS_FULL

            val prefs = reactContext.getSharedPreferences("mindbalance_prefs", Context.MODE_PRIVATE)
            val now = System.currentTimeMillis()
            val editor = prefs.edit()

            if (isCharging) {
                editor.putLong("last_charged_ms", now)
                if (pct >= 99) {
                    editor.putLong("last_full_charge_ms", now)
                }
            }
            editor.apply()

            val lastChargedMs = prefs.getLong("last_charged_ms", 0L)
            val lastFullMs = prefs.getLong("last_full_charge_ms", 0L)
            val timeFmt = SimpleDateFormat("hh:mm a", Locale.US)

            val lastChargedText = if (isCharging) {
                "Charging now"
            } else if (lastChargedMs > 0L) {
                "Today ${timeFmt.format(lastChargedMs)}"
            } else {
                "Not recorded yet"
            }

            var sinceFullMins = 0
            if (lastFullMs > 0L && now > lastFullMs) {
                sinceFullMins = ((now - lastFullMs) / 60000L).toInt()
            } else if (lastChargedMs > 0L && now > lastChargedMs) {
                sinceFullMins = ((now - lastChargedMs) / 60000L).toInt()
            }

            val res = Arguments.createMap().apply {
                putInt("battery_pct", pct)
                putBoolean("is_charging", isCharging)
                putString("last_charged_text", lastChargedText)
                putInt("since_last_charge_mins", sinceFullMins)
                putBoolean("was_full_charge", lastFullMs > 0L)
            }
            promise.resolve(res)
        } catch (e: Exception) {
            promise.reject("BATTERY_STATS_ERROR", e.message, e)
        }
    }
}
