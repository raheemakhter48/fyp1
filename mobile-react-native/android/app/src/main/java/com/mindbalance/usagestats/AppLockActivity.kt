package com.mindbalance.usagestats

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast

class AppLockActivity : Activity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Make window fullscreen over other apps
        window.addFlags(
            WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                    WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD or
                    WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON or
                    WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
        )

        val pkgName = intent.getStringExtra("package_name") ?: "Target App"
        val appName = intent.getStringExtra("app_name") ?: pkgName

        val layout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(0xFF0F172A.toInt()) // Deep Dark Slate
            setPadding(40, 60, 40, 60)
        }

        val lockEmoji = TextView(this).apply {
            text = "🔒"
            textSize = 48f
            gravity = Gravity.CENTER
        }

        val title = TextView(this).apply {
            text = "$appName is Locked"
            textSize = 24f
            setTextColor(0xFFF8FAFC.toInt())
            gravity = Gravity.CENTER
            setPadding(0, 20, 0, 10)
        }

        val subtitle = TextView(this).apply {
            text = "Daily time limit reached set by your parent.\nEnter 4-Digit Parent PIN to unlock or grant +15 mins."
            textSize = 14f
            setTextColor(0xFF94A3B8.toInt())
            gravity = Gravity.CENTER
            setPadding(0, 0, 0, 30)
        }

        val pinInput = EditText(this).apply {
            hint = "Enter 4-Digit Parent PIN"
            setHintTextColor(0xFF64748B.toInt())
            setTextColor(0xFFFFFFFF.toInt())
            textSize = 18f
            gravity = Gravity.CENTER
            setBackgroundColor(0xFF1E293B.toInt())
            setPadding(30, 20, 30, 20)
            inputType = InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_VARIATION_PASSWORD
        }

        val prefs = getSharedPreferences("mindbalance_prefs", MODE_PRIVATE)
        val savedPin = prefs.getString("parent_pin", "1234") ?: "1234"

        val unlockBtn = Button(this).apply {
            text = "🔓 Unlock App (+15 Mins)"
            setBackgroundColor(0xFF0D786A.toInt()) // Teal
            setTextColor(0xFFFFFFFF.toInt())
            textSize = 16f
            setOnClickListener {
                val entered = pinInput.text.toString().trim()
                if (entered == savedPin) {
                    Toast.makeText(this@AppLockActivity, "Unlocked by Parent! +15 Mins Granted", Toast.LENGTH_LONG).show()
                    
                    // Save +15m extension
                    val currentExt = prefs.getInt("ext_$pkgName", 0)
                    prefs.edit().putInt("ext_$pkgName", currentExt + 15).apply()
                    
                    finish()
                } else {
                    Toast.makeText(this@AppLockActivity, "Incorrect Parent PIN!", Toast.LENGTH_SHORT).show()
                    pinInput.setText("")
                }
            }
        }

        val exitBtn = Button(this).apply {
            text = "🏠 Go to Home Screen"
            setBackgroundColor(0xFFE74C3C.toInt()) // Coral Red
            setTextColor(0xFFFFFFFF.toInt())
            textSize = 14f
            setOnClickListener {
                goHome()
            }
        }

        layout.addView(lockEmoji)
        layout.addView(title)
        layout.addView(subtitle)
        layout.addView(pinInput)
        layout.addView(unlockBtn)
        layout.addView(exitBtn)

        setContentView(layout)
    }

    override fun onBackPressed() {
        goHome()
    }

    private fun goHome() {
        val homeIntent = Intent(Intent.ACTION_MAIN).apply {
            addCategory(Intent.CATEGORY_HOME)
            flags = Intent.FLAG_ACTIVITY_NEW_TASK
        }
        startActivity(homeIntent)
        finish()
    }
}
