from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from .models import (
    Achievement,
    AppCategory,
    AppRule,
    DailyUsage,
    DetoxSession,
    Goal,
    ProgressLog,
    UserAchievement,
    UserProfile,
)
from .services import compute_goal_actual_minutes

User = get_user_model()


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, validators=[validate_password])
    email = serializers.EmailField(required=True)
    daily_limit_mins = serializers.IntegerField(required=False, min_value=15, max_value=1440)

    class Meta:
        model = User
        fields = ("id", "username", "email", "password", "first_name", "last_name", "daily_limit_mins")

    def validate_email(self, value):
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("A user with this email already exists.")
        return value.lower()

    def create(self, validated_data):
        daily_limit = validated_data.pop("daily_limit_mins", None)
        user = User.objects.create_user(
            username=validated_data["username"],
            email=validated_data["email"],
            password=validated_data["password"],
            first_name=validated_data.get("first_name", ""),
            last_name=validated_data.get("last_name", ""),
        )
        if daily_limit is not None:
            profile, _ = UserProfile.objects.get_or_create(user=user)
            profile.daily_limit_mins = daily_limit
            profile.save(update_fields=["daily_limit_mins"])
        return user


class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    """Allow login using either username or email and return user profile snapshot."""

    def validate(self, attrs):
        username_or_email = attrs.get(self.username_field, "")
        if "@" in username_or_email:
            matched = User.objects.filter(email__iexact=username_or_email).first()
            if matched:
                attrs[self.username_field] = matched.username

        data = super().validate(attrs)
        profile, _ = UserProfile.objects.get_or_create(user=self.user)
        data["user"] = {
            "id": self.user.id,
            "username": self.user.username,
            "email": self.user.email,
            "first_name": self.user.first_name,
            "last_name": self.user.last_name,
            "daily_limit_mins": profile.daily_limit_mins,
            "is_staff": self.user.is_staff,
        }
        return data


class UserProfileSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source="user.username", read_only=True)
    is_staff = serializers.BooleanField(source="user.is_staff", read_only=True)
    email = serializers.EmailField(source="user.email", required=False)
    first_name = serializers.CharField(source="user.first_name", required=False, allow_blank=True)
    last_name = serializers.CharField(source="user.last_name", required=False, allow_blank=True)

    class Meta:
        model = UserProfile
        fields = (
            "username",
            "is_staff",
            "email",
            "first_name",
            "last_name",
            "daily_limit_mins",
            "quiet_start_time",
            "quiet_end_time",
            "notifications_enabled",
            "focus_reminder_interval_mins",
            "timezone",
            "updated_at",
        )
        read_only_fields = ("updated_at",)

    def update(self, instance, validated_data):
        user_data = validated_data.pop("user", {})
        if user_data:
            user = instance.user
            for attr, val in user_data.items():
                setattr(user, attr, val)
            user.save()
        return super().update(instance, validated_data)


class AppCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = AppCategory
        fields = ("id", "name", "is_productive", "color", "description")


class UsageRecordInputSerializer(serializers.Serializer):
    package_name = serializers.CharField(max_length=255)
    app_name = serializers.CharField(max_length=255)
    date = serializers.DateField()
    duration_seconds = serializers.IntegerField(min_value=0)
    unlock_count = serializers.IntegerField(min_value=0, default=0)
    category = serializers.CharField(max_length=80, required=False, allow_blank=True)


class DailyUsageSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source="app_category.name", read_only=True, default="Other")
    is_productive = serializers.BooleanField(source="app_category.is_productive", read_only=True, default=False)
    category_color = serializers.CharField(source="app_category.color", read_only=True, default="#64748B")
    duration_minutes = serializers.SerializerMethodField()

    class Meta:
        model = DailyUsage
        fields = (
            "id",
            "package_name",
            "app_name",
            "category_name",
            "is_productive",
            "category_color",
            "date",
            "duration_seconds",
            "duration_minutes",
            "unlock_count",
            "last_synced_at",
        )

    def get_duration_minutes(self, obj) -> float:
        return round(obj.duration_seconds / 60.0, 1)


class GoalSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source="app_category.name", read_only=True, default=None)
    actual_minutes = serializers.SerializerMethodField()
    progress_percentage = serializers.SerializerMethodField()

    class Meta:
        model = Goal
        fields = (
            "id",
            "app_category",
            "category_name",
            "package_name",
            "title",
            "target_minutes",
            "period",
            "is_active",
            "actual_minutes",
            "progress_percentage",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("created_at", "updated_at")

    def validate(self, attrs):
        app_cat = attrs.get("app_category", getattr(self.instance, "app_category", None))
        pkg = attrs.get("package_name", getattr(self.instance, "package_name", ""))
        title = attrs.get("title", getattr(self.instance, "title", ""))
        if not app_cat and not pkg and not title:
            attrs["title"] = "Overall Screen Time Goal"
        return attrs

    def get_actual_minutes(self, obj) -> float:
        return compute_goal_actual_minutes(obj.user, obj)

    def get_progress_percentage(self, obj) -> float:
        actual = self.get_actual_minutes(obj)
        return round((actual / obj.target_minutes) * 100, 1) if obj.target_minutes else 0.0


class DetoxSessionSerializer(serializers.ModelSerializer):
    class Meta:
        model = DetoxSession
        fields = (
            "id",
            "title",
            "start_time",
            "end_time",
            "planned_minutes",
            "status",
            "notes",
        )
        read_only_fields = ("start_time",)


class AchievementSerializer(serializers.ModelSerializer):
    class Meta:
        model = Achievement
        fields = ("id", "code", "name", "description", "icon", "criteria_type", "threshold")


class UserAchievementSerializer(serializers.ModelSerializer):
    achievement = AchievementSerializer(read_only=True)

    class Meta:
        model = UserAchievement
        fields = ("id", "achievement", "earned_at")


class ProgressLogSerializer(serializers.ModelSerializer):
    total_minutes = serializers.SerializerMethodField()

    class Meta:
        model = ProgressLog
        fields = (
            "date",
            "total_seconds",
            "total_minutes",
            "productive_seconds",
            "distracting_seconds",
            "unlock_count",
            "daily_limit_mins",
            "goal_met",
            "current_streak",
        )

    def get_total_minutes(self, obj) -> float:
        return round(obj.total_seconds / 60.0, 1)


class AppRuleSerializer(serializers.ModelSerializer):
    username = serializers.SerializerMethodField()
    category_name = serializers.CharField(source="app_category.name", read_only=True, default=None)
    created_by_username = serializers.CharField(source="created_by.username", read_only=True, default=None)

    class Meta:
        model = AppRule
        fields = (
            "id",
            "user",
            "username",
            "created_by",
            "created_by_username",
            "title",
            "rule_type",
            "package_name",
            "app_category",
            "category_name",
            "max_minutes",
            "enforcement",
            "is_active",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("created_by", "created_at", "updated_at")

    def get_username(self, obj) -> str:
        return obj.user.username if obj.user else "All Users (Global)"
