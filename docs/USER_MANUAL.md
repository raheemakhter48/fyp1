# MindBalance — User Manual

## 1. Prerequisites
- Python 3.11+
- Node.js 20+ & npm
- MySQL 8+ (optional for local quick-start; SQLite works out of the box)
- Android Studio / Android SDK (for building and installing the Android APK)

## 2. Starting the Backend (`backend-drf/`)
1. Open a terminal in `backend-drf/`:
   ```powershell
   .\.venv\Scripts\activate
   python manage.py migrate
   python manage.py seed_wellbeing --demo
   python manage.py runserver 0.0.0.0:8000
   ```
2. **Switching to MySQL**:
   - Execute `backend-drf/mysql_init.sql` in MySQL.
   - Copy `backend-drf/.env.example` to `backend-drf/.env` and fill in `DB_USER`, `DB_PASSWORD`, `DB_HOST`, and `DB_PORT` with `DB_ENGINE=mysql`.
   - Re-run `python manage.py migrate` and `python manage.py seed_wellbeing --demo`.

## 3. Using the Web Dashboard (`web-react/`)
1. Start the dev server:
   ```powershell
   cd web-react
   npm run dev
   ```
2. Open `http://localhost:5173`.
3. Click **Quick Demo Login (student_demo)** or register a new student account.
4. **Overview**: Switch between 7-day, 14-day, and 30-day charts, review personalized tips, or click **Export CSV** to download your usage report.
5. **Daily Usage**: Pick any date (`YYYY-MM-DD`) to inspect app-wise and category-wise minutes and unlocks.
6. **Goals**: Create daily/weekly limits for an app category (e.g., Social) or a specific package (`com.instagram.android`), pause/resume, or delete goals.
7. **Detox & Badges**: Start a 15/25/45/60-minute guided focus detox timer and unlock streak/detox badges.
8. **Settings**: Adjust your daily screen-time budget (`daily_limit_mins`), quiet/sleep hours, and reminder interval.

## 4. Using the Android Companion App (`mobile-react-native/`)
1. Install packages and launch on an Android emulator or USB-debugged phone:
   ```powershell
   cd mobile-react-native
   npm install
   npx react-native run-android
   ```
   To build a release APK:
   ```powershell
   cd mobile-react-native\android
   .\gradlew assembleRelease
   ```
2. Sign in with your account (or tap **Demo Login**).
3. On the **Usage** tab, tap **Open Usage Access Settings** and enable Usage Access for **MindBalance**.
4. Return to the app and tap **Collect & Sync Now** (or pull down to refresh).
   - If the phone is offline, records are queued in local `AsyncStorage` and synced automatically once connectivity returns.
5. **Note for iOS**: UI screens, goals, and detox timers work on iOS, while automated third-party app usage tracking is supported on Android (`UsageStatsManager`).
