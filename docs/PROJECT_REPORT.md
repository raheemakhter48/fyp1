# MindBalance: Digital Well-Being System — Project Report

## 1. Problem Statement & Objectives
Excessive smartphone screen time and frequent app switching reduce academic focus and sleep quality among students. MindBalance provides an integrated digital well-being system combining:
1. **Passive Android Usage Telemetry** using `UsageStatsManager` (`PACKAGE_USAGE_STATS`),
2. **Offline-First Synchronization** with local `AsyncStorage` queueing and JWT-authenticated batch sync,
3. **Centralized Analytics & Goal Tracking** via Django REST Framework and MySQL, and
4. **Interactive Visualizations & Focus Tools** through a React.js web dashboard and mobile screens.

## 2. System Architecture (Three-Repository Layout)
- **`mobile-react-native/`**: React Native TypeScript mobile application with a custom Kotlin native module (`UsageStatsModule`) bridging Android `UsageStatsManager.queryEvents()` and `AppOpsManager` to JavaScript.
- **`backend-drf/`**: Python/Django REST API with `djangorestframework-simplejwt`, `django-cors-headers`, MySQL (`PyMySQL`) configuration, automatic package-to-category classification, daily progress snapshots, streak tracking, and recommendation heuristics.
- **`web-react/`**: Vite + React + TypeScript dashboard powered by Recharts (bar, line, and donut charts), CSV report export, goal management, guided detox timer, and user settings.

## 3. Database Schema (Django ORM / MySQL)
- `User` & `UserProfile`: Stores authentication credentials, `daily_limit_mins`, `quiet_start_time`, `quiet_end_time`, `focus_reminder_interval_mins`, and notification flags.
- `AppCategory`: Classifies applications (`Social`, `Entertainment`, `Gaming`, `Communication`, `Study/Productivity`, `Utilities`, `Other`) with `is_productive` and chart color metadata.
- `DailyUsage`: Enforces a composite unique constraint on `(user, package_name, date)` to support idempotent `update_or_create` syncs for `duration_seconds` and `unlock_count`.
- `Goal`: Tracks daily or weekly minute limits per `app_category` or `package_name`.
- `DetoxSession`: Logs guided focus detox sessions (`planned_minutes`, `start_time`, `end_time`, `status`).
- `Achievement`, `UserAchievement`, `ProgressLog`: Tracks daily goal compliance, streaks, and earned badges.

## 4. API & Sync Design
- **Authentication**: `POST /api/auth/register/`, `POST /api/auth/login/`, `POST /api/auth/token/refresh/`
- **Profile**: `GET, PATCH /api/profile/`
- **Batch Sync**: `POST /api/usage/sync/` accepts an array of daily usage records, resolves categories automatically when omitted, updates `DailyUsage`, and recomputes `ProgressLog` streaks and `Achievement` unlocks atomically inside a database transaction.
- **Reporting & Goals**: `GET /api/usage/daily/?date=YYYY-MM-DD`, `GET, POST /api/goals/`, `GET, PATCH, DELETE /api/goals/<id>/`, `GET /api/analytics/summary/?range=7d|14d|30d`

## 5. Verification Summary
- **Backend Automated Tests**: 4 integration test suites covering registration/login/refresh/profile, idempotent usage sync and daily summaries, goal CRUD + analytics recommendations, and detox completion + badge unlocks.
- **Web Build**: TypeScript strict typecheck and Vite production bundle verified.
- **Mobile TypeScript**: Strict TypeScript check across all React Native screens, offline queue, API client, and native bridge interfaces.
