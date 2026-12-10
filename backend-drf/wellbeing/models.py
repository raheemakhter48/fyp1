from datetime import time
from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models


class UserProfile(models.Model):
    """User well-being preferences, daily screen limit, and quiet hours."""

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="profile",
    )
    daily_limit_mins = models.PositiveIntegerField(
        default=180,
        validators=[MinValueValidator(15), MaxValueValidator(1440)],
        help_text="Target maximum daily screen time in minutes.",
    )
    quiet_start_time = models.TimeField(default=time(23, 0))
    quiet_end_time = models.TimeField(default=time(7, 0))
    notifications_enabled = models.BooleanField(default=True)
    focus_reminder_interval_mins = models.PositiveIntegerField(
        default=45,
        validators=[MinValueValidator(10), MaxValueValidator(240)],
    )
    timezone = models.CharField(max_length=64, default="UTC")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self) -> str:
        return f"Profile({self.user.username}, limit={self.daily_limit_mins}m)"


class AppCategory(models.Model):
    """Classification of mobile apps (e.g., Social, Study/Productivity)."""

    name = models.CharField(max_length=80, unique=True)
    is_productive = models.BooleanField(default=False)
    color = models.CharField(max_length=16, default="#64748B")
    description = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        verbose_name_plural = "App Categories"
        ordering = ["name"]

    def __str__(self) -> str:
        kind = "Productive" if self.is_productive else "Distracting"
        return f"{self.name} ({kind})"


class DailyUsage(models.Model):
    """Per-user, per-app, per-day foreground usage duration and unlock count."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="daily_usages",
    )
    app_category = models.ForeignKey(
        AppCategory,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="daily_usages",
    )
    package_name = models.CharField(max_length=255, db_index=True)
    app_name = models.CharField(max_length=255)
    date = models.DateField(db_index=True)
    duration_seconds = models.PositiveIntegerField(default=0)
    unlock_count = models.PositiveIntegerField(default=0)
    last_synced_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-date", "-duration_seconds"]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "package_name", "date"],
                name="uniq_user_package_date",
            )
        ]

    def __str__(self) -> str:
        return f"{self.user.username} | {self.app_name} | {self.date} ({self.duration_seconds}s)"


class Goal(models.Model):
    """User screen-time target per app category or specific package."""

    PERIOD_DAILY = "daily"
    PERIOD_WEEKLY = "weekly"
    PERIOD_CHOICES = [
        (PERIOD_DAILY, "Daily"),
        (PERIOD_WEEKLY, "Weekly"),
    ]

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="goals",
    )
    app_category = models.ForeignKey(
        AppCategory,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="goals",
    )
    package_name = models.CharField(max_length=255, blank=True, default="")
    title = models.CharField(max_length=150, blank=True, default="")
    target_minutes = models.PositiveIntegerField(
        validators=[MinValueValidator(1), MaxValueValidator(10080)]
    )
    period = models.CharField(
        max_length=16,
        choices=PERIOD_CHOICES,
        default=PERIOD_DAILY,
    )
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-is_active", "-created_at"]

    def __str__(self) -> str:
        target = self.title or (self.app_category.name if self.app_category else self.package_name) or "Overall"
        return f"{self.user.username}: {target} <= {self.target_minutes}m ({self.period})"


class DetoxSession(models.Model):
    """Extended feature: Guided focus / digital detox timer session."""

    STATUS_IN_PROGRESS = "in_progress"
    STATUS_COMPLETED = "completed"
    STATUS_CANCELLED = "cancelled"
    STATUS_CHOICES = [
        (STATUS_IN_PROGRESS, "In Progress"),
        (STATUS_COMPLETED, "Completed"),
        (STATUS_CANCELLED, "Cancelled"),
    ]

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="detox_sessions",
    )
    title = models.CharField(max_length=120, default="Focus Detox")
    start_time = models.DateTimeField()
    end_time = models.DateTimeField(null=True, blank=True)
    planned_minutes = models.PositiveIntegerField(
        default=25,
        validators=[MinValueValidator(5), MaxValueValidator(480)],
    )
    status = models.CharField(
        max_length=20,
        choices=STATUS_CHOICES,
        default=STATUS_IN_PROGRESS,
    )
    notes = models.TextField(blank=True, default="")

    class Meta:
        ordering = ["-start_time"]

    def __str__(self) -> str:
        return f"{self.user.username} Detox({self.planned_minutes}m, {self.status})"


class Achievement(models.Model):
    """Extended feature: Unlockable well-being badges."""

    code = models.CharField(max_length=64, unique=True)
    name = models.CharField(max_length=120)
    description = models.CharField(max_length=255)
    icon = models.CharField(max_length=32, default="award")
    criteria_type = models.CharField(max_length=40, default="streak")
    threshold = models.PositiveIntegerField(default=1)

    class Meta:
        ordering = ["threshold", "name"]

    def __str__(self) -> str:
        return self.name


class UserAchievement(models.Model):
    """Achievements earned by a user."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="achievements",
    )
    achievement = models.ForeignKey(
        Achievement,
        on_delete=models.CASCADE,
        related_name="earned_by",
    )
    earned_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-earned_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "achievement"],
                name="uniq_user_achievement",
            )
        ]

    def __str__(self) -> str:
        return f"{self.user.username} -> {self.achievement.code}"


class ProgressLog(models.Model):
    """Extended feature: Daily summary snapshot and streak tracker."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="progress_logs",
    )
    date = models.DateField(db_index=True)
    total_seconds = models.PositiveIntegerField(default=0)
    productive_seconds = models.PositiveIntegerField(default=0)
    distracting_seconds = models.PositiveIntegerField(default=0)
    unlock_count = models.PositiveIntegerField(default=0)
    daily_limit_mins = models.PositiveIntegerField(default=180)
    goal_met = models.BooleanField(default=True)
    current_streak = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["-date"]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "date"],
                name="uniq_user_progress_date",
            )
        ]

    def __str__(self) -> str:
        return f"{self.user.username} | {self.date} | streak={self.current_streak}"


class AppRule(models.Model):
    """Supervisor/User rule to track, warn, or restrict app or category screen time."""

    TYPE_APP_LIMIT = "app_limit"
    TYPE_CATEGORY_LIMIT = "category_limit"
    TYPE_DAILY_LIMIT = "daily_limit"
    TYPE_BLOCK_APP = "block_app"
    RULE_TYPE_CHOICES = [
        (TYPE_APP_LIMIT, "Specific App Limit"),
        (TYPE_CATEGORY_LIMIT, "Category Limit"),
        (TYPE_DAILY_LIMIT, "Total Daily Screen Limit"),
        (TYPE_BLOCK_APP, "Block App"),
    ]

    ENFORCE_WARN = "warn"
    ENFORCE_BLOCK = "block"
    ENFORCE_TRACK = "track"
    ENFORCEMENT_CHOICES = [
        (ENFORCE_WARN, "Warn User"),
        (ENFORCE_BLOCK, "Block / Restrict"),
        (ENFORCE_TRACK, "Track Silently"),
    ]

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="app_rules",
        help_text="Null means global rule applied to all users.",
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_rules",
    )
    title = models.CharField(max_length=150)
    rule_type = models.CharField(max_length=24, choices=RULE_TYPE_CHOICES, default=TYPE_APP_LIMIT)
    package_name = models.CharField(max_length=255, blank=True, default="")
    app_category = models.ForeignKey(
        AppCategory,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="app_rules",
    )
    max_minutes = models.PositiveIntegerField(
        default=30,
        validators=[MinValueValidator(0), MaxValueValidator(1440)],
    )
    enforcement = models.CharField(max_length=16, choices=ENFORCEMENT_CHOICES, default=ENFORCE_WARN)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-is_active", "-created_at"]

    def __str__(self) -> str:
        scope = self.user.username if self.user else "ALL USERS"
        return f"[{scope}] {self.title} ({self.rule_type}, {self.max_minutes}m)"
