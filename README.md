# MindBalance — Integrated Digital Well-Being System

A 3-repository digital well-being platform helping students and everyday users understand screen habits, enforce daily/weekly limits, run guided focus detox sessions, and track streaks.

## Repository Structure

```text
├── backend-drf/          # Django + DRF + SimpleJWT + MySQL/SQLite REST API
├── web-react/            # React + TypeScript + Recharts Web Dashboard
└── mobile-react-native/  # React Native + Android Kotlin UsageStatsManager Bridge
```

---

## 1. Backend (`backend-drf/`)

### Models (`wellbeing/models.py`)
- **`UserProfile`**: `daily_limit_mins`, `quiet_start_time`, `quiet_end_time`, `notifications_enabled`, `focus_reminder_interval_mins`, `timezone`
- **`AppCategory`**: `name`, `is_productive`, `color`, `description`
- **`DailyUsage`**: `user`, `app_category`, `package_name`, `app_name`, `date`, `duration_seconds`, `unlock_count` (unique on `user + package_name + date`)
- **`Goal`**: `user`, `app_category`, `package_name`, `title`, `target_minutes`, `period` (`daily` | `weekly`), `is_active`
- **`DetoxSession`**: `user`, `title`, `start_time`, `end_time`, `planned_minutes`, `status`, `notes`
- **`Achievement` / `UserAchievement` / `ProgressLog`**: streaks, unlockable badges, and daily summary snapshots

### Setup & Run
```powershell
cd backend-drf
.\.venv\Scripts\activate
# Optional for MySQL: copy .env.example to .env, execute mysql_init.sql, set DB_ENGINE=mysql
python manage.py migrate
python manage.py seed_wellbeing --demo
python manage.py runserver 0.0.0.0:8000
```

Demo account seeded by `--demo`: `student_demo` / `DemoPass123!`.

### Core API Endpoints
- `POST /api/auth/register/` — Create user + profile, returns JWT `access` & `refresh`
- `POST /api/auth/login/` — Issue JWT tokens (accepts username or email)
- `POST /api/auth/token/refresh/` — Refresh expired access token
- `GET, PATCH /api/profile/` — Read or update daily screen limit & quiet hours
- `GET /api/categories/` — List app categories
- `POST /api/usage/sync/` — Batch upsert records (`update_or_create`) from React Native
- `GET /api/usage/daily/?date=YYYY-MM-DD` — App-wise and category-wise breakdown
- `GET, POST /api/goals/` and `GET, PATCH, DELETE /api/goals/<id>/` — Goal management
- `GET /api/analytics/summary/?range=7d` — Trends, category shares, goal comparisons, and personalized tips
- `GET, POST /api/detox/` and `PATCH, DELETE /api/detox/<id>/` — Guided detox timer sessions
- `GET /api/progress/` — Current/best streak, earned badges, and progress history

### Verify with `curl` (PowerShell)
```powershell
$login = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8000/api/auth/login/" `
  -ContentType "application/json" `
  -Body '{"username":"student_demo","password":"DemoPass123!"}'
$headers = @{ Authorization = "Bearer $($login.access)" }
Invoke-RestMethod -Uri "http://127.0.0.1:8000/api/analytics/summary/?range=7d" -Headers $headers
```

---

## 2. Web Dashboard (`web-react/`)

```powershell
cd web-react
npm install
npm run dev
```
Open `http://localhost:5173` and click **Quick Demo Login (student_demo)** or register a new account.

---

## 3. React Native Android App (`mobile-react-native/`)

### Key Modules
- **Native Bridge**: `android/app/src/main/java/com/mindbalance/usagestats/UsageStatsModule.kt`
  - Checks `PACKAGE_USAGE_STATS` via `AppOpsManager`
  - Opens `Settings.ACTION_USAGE_ACCESS_SETTINGS` when permission is missing
  - Queries `UsageStatsManager.queryEvents()` for foreground app duration & unlock/open counts
- **Offline-First Sync**: `src/storage/offlineQueue.ts` + `src/services/syncService.ts`
  - Stores unsynced records in `AsyncStorage` when offline and flushes to `POST /api/usage/sync/` when connectivity is restored via `NetInfo`.

### Run on Android
```powershell
cd mobile-react-native
npm install
npx react-native run-android
```
> **iOS Note**: UI, goals, and detox timers run on iOS, while automated third-party app usage collection relies on Android `UsageStatsManager`.
