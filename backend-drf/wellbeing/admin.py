from django.contrib import admin

from .models import (
    Achievement,
    AppCategory,
    DailyUsage,
    DetoxSession,
    Goal,
    ProgressLog,
    UserAchievement,
    UserProfile,
)


@admin.register(UserProfile)
class UserProfileAdmin(admin.ModelAdmin):
    list_display = ("user", "daily_limit_mins", "quiet_start_time", "quiet_end_time", "notifications_enabled")


@admin.register(AppCategory)
class AppCategoryAdmin(admin.ModelAdmin):
    list_display = ("name", "is_productive", "color")


@admin.register(DailyUsage)
class DailyUsageAdmin(admin.ModelAdmin):
    list_display = ("user", "app_name", "package_name", "app_category", "date", "duration_seconds", "unlock_count")
    list_filter = ("date", "app_category")
    search_fields = ("user__username", "app_name", "package_name")


@admin.register(Goal)
class GoalAdmin(admin.ModelAdmin):
    list_display = ("user", "title", "app_category", "package_name", "target_minutes", "period", "is_active")
    list_filter = ("period", "is_active")


@admin.register(DetoxSession)
class DetoxSessionAdmin(admin.ModelAdmin):
    list_display = ("user", "title", "planned_minutes", "status", "start_time", "end_time")
    list_filter = ("status",)


@admin.register(Achievement)
class AchievementAdmin(admin.ModelAdmin):
    list_display = ("code", "name", "criteria_type", "threshold")


@admin.register(UserAchievement)
class UserAchievementAdmin(admin.ModelAdmin):
    list_display = ("user", "achievement", "earned_at")


@admin.register(ProgressLog)
class ProgressLogAdmin(admin.ModelAdmin):
    list_display = ("user", "date", "total_seconds", "goal_met", "current_streak")
    list_filter = ("goal_met", "date")
