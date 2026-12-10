package com.mindbalance.usagestats

import android.R
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import androidx.core.app.NotificationCompat
import com.mindbalance.MainActivity
import java.util.Calendar

class AppBlockerService : Service() {

    private val handler = Handler(Looper.getMainLooper())
    private val checkIntervalMs = 2000L
    private var lastLockedAtMs: Long = 0L

    private val monitorRunnable = object : Runnable {
        override fun run() {
            try {
                checkCurrentForegroundApp()
            } catch (_: Throwable) {}
            handler.postDelayed(this, checkIntervalMs)
        }
    }

    override fun onCreate() {
        super.onCreate()
        try {
            startForegroundServiceNotification()
        } catch (_: Throwable) {}
        handler.post(monitorRunnable)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        return START_STICKY
    }

    override fun onDestroy() {
        handler.removeCallbacks(monitorRunnable)
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun startForegroundServiceNotification() {
        val channelId = "mindbalance_blocker_channel"
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                channelId,
                "MindBalance Protection",
                NotificationManager.IMPORTANCE_LOW
            )
            val manager = getSystemService(NotificationManager::class.java)
            manager?.createNotificationChannel(channel)
        }

        val pendingIntent = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE
        )

        val notification = NotificationCompat.Builder(this, channelId)
            .setContentTitle("MindBalance Protection Active")
            .setContentText("Monitoring screen time and app limits")
            .setSmallIcon(R.drawable.ic_lock_lock)
            .setContentIntent(pendingIntent)
            .setOngoing(true)
            .build()

        startForeground(101, notification)
    }

    private fun checkCurrentForegroundApp() {
        val usm = getSystemService(USAGE_STATS_SERVICE) as? UsageStatsManager ?: return
        val endMs = System.currentTimeMillis()
        val startMs = endMs - 5000L

        val events = usm.queryEvents(startMs, endMs)
        var currentPkg: String? = null
        val event = UsageEvents.Event()

        while (events.hasNextEvent()) {
            events.getNextEvent(event)
            if (event.eventType == UsageEvents.Event.ACTIVITY_RESUMED ||
                @Suppress("DEPRECATION") event.eventType == UsageEvents.Event.MOVE_TO_FOREGROUND
            ) {
                currentPkg = event.packageName
            }
        }

        if (currentPkg == null || currentPkg == packageName) {
            lastLockedAtMs = 0L
            return
        }

        val prefs = getSharedPreferences("mindbalance_prefs", MODE_PRIVATE)
        val isRuleActive = prefs.getBoolean("rule_active_$currentPkg", false)
        val maxMins = prefs.getInt("rule_max_mins_$currentPkg", -1)
        val savedActualMins = prefs.getInt("rule_actual_mins_$currentPkg", 0)
        val liveMins = getTodayUsedMinutes(usm, currentPkg)
        val actualMins = maxOf(savedActualMins, liveMins)
        val extMins = prefs.getInt("ext_$currentPkg", 0)

        if (isRuleActive && maxMins > 0) {
            val effectiveLimit = maxMins + extMins
            if (actualMins >= effectiveLimit) {
                val now = System.currentTimeMillis()
                if (now - lastLockedAtMs > 3000L) {
                    lastLockedAtMs = now
                    val lockIntent = Intent(this, AppLockActivity::class.java).apply {
                        putExtra("package_name", currentPkg)
                        putExtra("app_name", currentPkg.substringAfterLast("."))
                        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                    }
                    startActivity(lockIntent)
                }
            }
        }
    }

    private fun getTodayUsedMinutes(usm: UsageStatsManager, pkgName: String): Int {
        val cal = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        val stats = usm.queryUsageStats(
            UsageStatsManager.INTERVAL_DAILY,
            cal.timeInMillis,
            System.currentTimeMillis()
        ) ?: return 0
        var totalMs = 0L
        for (item in stats) {
            if (item.packageName == pkgName) {
                totalMs += item.totalTimeInForeground
            }
        }
        return (totalMs / 60000L).toInt()
    }
}
