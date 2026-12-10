from datetime import date, timedelta
from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView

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
from .serializers import (
    AchievementSerializer,
    AppCategorySerializer,
    AppRuleSerializer,
    CustomTokenObtainPairSerializer,
    DailyUsageSerializer,
    DetoxSessionSerializer,
    GoalSerializer,
    ProgressLogSerializer,
    RegisterSerializer,
    UsageRecordInputSerializer,
    UserAchievementSerializer,
    UserProfileSerializer,
)
from .services import (
    build_analytics_summary,
    ensure_default_metadata,
    evaluate_achievements,
    evaluate_rules_for_user,
    resolve_category,
    update_progress_for_dates,
)

User = get_user_model()


class RegisterView(generics.CreateAPIView):
    permission_classes = (permissions.AllowAny,)
    serializer_class = RegisterSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        ensure_default_metadata()
        refresh = RefreshToken.for_user(user)
        profile, _ = UserProfile.objects.get_or_create(user=user)
        return Response(
            {
                "user": {
                    "id": user.id,
                    "username": user.username,
                    "email": user.email,
                    "first_name": user.first_name,
                    "last_name": user.last_name,
                    "daily_limit_mins": profile.daily_limit_mins,
                    "is_staff": user.is_staff,
                },
                "access": str(refresh.access_token),
                "refresh": str(refresh),
            },
            status=status.HTTP_201_CREATED,
        )


class LoginView(TokenObtainPairView):
    permission_classes = (permissions.AllowAny,)
    serializer_class = CustomTokenObtainPairSerializer


class ProfileView(APIView):
    def get(self, request):
        profile, _ = UserProfile.objects.get_or_create(user=request.user)
        serializer = UserProfileSerializer(profile)
        return Response(serializer.data)

    def patch(self, request):
        profile, _ = UserProfile.objects.get_or_create(user=request.user)
        serializer = UserProfileSerializer(profile, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class CategoryListView(generics.ListAPIView):
    serializer_class = AppCategorySerializer

    def get_queryset(self):
        ensure_default_metadata()
        return AppCategory.objects.all()


class UsageSyncView(APIView):
    """Batch upsert Android UsageStatsManager records into MySQL/SQLite."""

    def post(self, request):
        raw_records = request.data.get("records") if isinstance(request.data, dict) else request.data
        if not isinstance(raw_records, list) or len(raw_records) == 0:
            return Response(
                {"detail": "Provide a non-empty 'records' list."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = UsageRecordInputSerializer(data=raw_records, many=True)
        serializer.is_valid(raise_exception=True)

        affected_dates = set()
        created_count = 0
        updated_count = 0

        with transaction.atomic():
            for item in serializer.validated_data:
                category = resolve_category(item["package_name"], item.get("category"))
                _, created = DailyUsage.objects.update_or_create(
                    user=request.user,
                    package_name=item["package_name"],
                    date=item["date"],
                    defaults={
                        "app_name": item["app_name"],
                        "app_category": category,
                        "duration_seconds": item["duration_seconds"],
                        "unlock_count": item["unlock_count"],
                    },
                )
                affected_dates.add(item["date"])
                if created:
                    created_count += 1
                else:
                    updated_count += 1

            update_progress_for_dates(request.user, affected_dates)

        return Response(
            {
                "synced_count": created_count + updated_count,
                "created_count": created_count,
                "updated_count": updated_count,
                "dates": sorted(d.isoformat() for d in affected_dates),
            },
            status=status.HTTP_200_OK,
        )


class DailyUsageView(APIView):
    """Return app-wise and category-wise usage breakdown for a given YYYY-MM-DD date."""

    def get(self, request):
        ensure_default_metadata()
        date_param = request.query_params.get("date")
        if date_param:
            try:
                target_date = date.fromisoformat(date_param)
            except ValueError:
                return Response(
                    {"detail": "Invalid date format. Expected YYYY-MM-DD."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        else:
            target_date = timezone.localdate()

        profile, _ = UserProfile.objects.get_or_create(user=request.user)
        usages = (
            DailyUsage.objects.filter(user=request.user, date=target_date)
            .select_related("app_category")
            .order_by("-duration_seconds")
        )

        total_seconds = sum(u.duration_seconds for u in usages)
        total_unlocks = sum(u.unlock_count for u in usages)

        cat_map: dict[str, dict] = {}
        for row in usages:
            cat_name = row.app_category.name if row.app_category else "Other"
            is_prod = row.app_category.is_productive if row.app_category else False
            color = row.app_category.color if row.app_category else "#64748B"
            if cat_name not in cat_map:
                cat_map[cat_name] = {
                    "name": cat_name,
                    "is_productive": is_prod,
                    "color": color,
                    "duration_seconds": 0,
                    "unlock_count": 0,
                }
            cat_map[cat_name]["duration_seconds"] += row.duration_seconds
            cat_map[cat_name]["unlock_count"] += row.unlock_count

        categories = []
        for c in sorted(cat_map.values(), key=lambda x: x["duration_seconds"], reverse=True):
            pct = round((c["duration_seconds"] / total_seconds) * 100, 1) if total_seconds else 0.0
            categories.append(
                {
                    **c,
                    "duration_minutes": round(c["duration_seconds"] / 60.0, 1),
                    "percentage": pct,
                }
            )

        total_minutes = round(total_seconds / 60.0, 1)
        limit_pct = (
            round((total_minutes / profile.daily_limit_mins) * 100, 1)
            if profile.daily_limit_mins
            else 0.0
        )

        return Response(
            {
                "date": target_date.isoformat(),
                "total_seconds": total_seconds,
                "total_minutes": total_minutes,
                "total_unlocks": total_unlocks,
                "daily_limit_mins": profile.daily_limit_mins,
                "limit_progress_pct": limit_pct,
                "apps": DailyUsageSerializer(usages, many=True).data,
                "categories": categories,
            }
        )


class GoalListCreateView(generics.ListCreateAPIView):
    serializer_class = GoalSerializer

    def get_queryset(self):
        return Goal.objects.filter(user=self.request.user).select_related("app_category")

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)


class GoalDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = GoalSerializer

    def get_queryset(self):
        return Goal.objects.filter(user=self.request.user).select_related("app_category")


class AnalyticsSummaryView(APIView):
    def get(self, request):
        range_param = request.query_params.get("range", "7d")
        data = build_analytics_summary(request.user, range_param)
        return Response(data)


class DetoxSessionListCreateView(generics.ListCreateAPIView):
    serializer_class = DetoxSessionSerializer

    def get_queryset(self):
        return DetoxSession.objects.filter(user=self.request.user)

    def perform_create(self, serializer):
        serializer.save(user=self.request.user, start_time=timezone.now())


class DetoxSessionDetailView(APIView):
    def patch(self, request, pk):
        session = get_object_or_404(DetoxSession, pk=pk, user=request.user)
        serializer = DetoxSessionSerializer(session, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()
        if (
            updated.status in (DetoxSession.STATUS_COMPLETED, DetoxSession.STATUS_CANCELLED)
            and updated.end_time is None
        ):
            updated.end_time = timezone.now()
            updated.save(update_fields=["end_time"])

        newly_unlocked = evaluate_achievements(request.user)
        payload = DetoxSessionSerializer(updated).data
        payload["newly_unlocked_achievements"] = newly_unlocked
        return Response(payload)

    def delete(self, request, pk):
        session = get_object_or_404(DetoxSession, pk=pk, user=request.user)
        session.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class ProgressSummaryView(APIView):
    """Return user streaks, earned/available achievements, and historical progress logs."""

    def get(self, request):
        ensure_default_metadata()
        evaluate_achievements(request.user)

        logs = list(ProgressLog.objects.filter(user=request.user).order_by("-date")[:30])
        current_streak = logs[0].current_streak if logs else 0
        longest_streak = max((log.current_streak for log in logs), default=0)

        earned = UserAchievement.objects.filter(user=request.user).select_related("achievement")
        earned_codes = {ua.achievement.code for ua in earned}
        all_achievements = Achievement.objects.all()

        return Response(
            {
                "current_streak": current_streak,
                "longest_streak": longest_streak,
                "earned_achievements": UserAchievementSerializer(earned, many=True).data,
                "all_achievements": [
                    {
                        **AchievementSerializer(ach).data,
                        "unlocked": ach.code in earned_codes,
                    }
                    for ach in all_achievements
                ],
                "recent_logs": ProgressLogSerializer(logs, many=True).data,
            }
        )


class RuleListCreateView(APIView):
    """List rules with live compliance for current user (or all rules for staff) & create rules."""

    def get(self, request):
        date_param = request.query_params.get("date")
        target_date = date.fromisoformat(date_param) if date_param else timezone.localdate()

        if request.user.is_staff and request.query_params.get("all") == "1":
            rules = AppRule.objects.select_related("user", "app_category", "created_by").all()
            return Response(AppRuleSerializer(rules, many=True).data)

        evaluations = evaluate_rules_for_user(request.user, target_date)
        return Response(evaluations)

    def post(self, request):
        data = request.data.copy()
        if not request.user.is_staff:
            data["user"] = request.user.id
        serializer = AppRuleSerializer(data=data)
        serializer.is_valid(raise_exception=True)
        rule = serializer.save(created_by=request.user)
        return Response(AppRuleSerializer(rule).data, status=status.HTTP_201_CREATED)


class RuleDetailView(APIView):
    """Update or delete an AppRule."""

    def patch(self, request, pk):
        rule = get_object_or_404(AppRule, pk=pk)
        if not request.user.is_staff and rule.user_id != request.user.id:
            return Response({"detail": "Not permitted."}, status=status.HTTP_403_FORBIDDEN)
        serializer = AppRuleSerializer(rule, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(AppRuleSerializer(rule).data)

    def delete(self, request, pk):
        rule = get_object_or_404(AppRule, pk=pk)
        if not request.user.is_staff and rule.user_id != request.user.id:
            return Response({"detail": "Not permitted."}, status=status.HTTP_403_FORBIDDEN)
        rule.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class AdminUsersOverviewView(APIView):
    """Admin/Supervisor view: stats, top apps, and rule compliance for all users."""

    permission_classes = (permissions.IsAdminUser,)

    def get(self, request):
        ensure_default_metadata()
        today = timezone.localdate()
        start_7d = today - timedelta(days=6)

        users = User.objects.filter(is_active=True).order_by("username")
        user_rows = []
        total_violations = 0

        for u in users:
            profile, _ = UserProfile.objects.get_or_create(user=u)
            today_usages = list(
                DailyUsage.objects.filter(user=u, date=today).select_related("app_category")
            )
            week_usages = list(
                DailyUsage.objects.filter(user=u, date__range=(start_7d, today)).select_related("app_category")
            )

            today_secs = sum(r.duration_seconds for r in today_usages)
            today_unlocks = sum(r.unlock_count for r in today_usages)
            week_secs = sum(r.duration_seconds for r in week_usages)
            week_prod_secs = sum(
                r.duration_seconds
                for r in week_usages
                if r.app_category and r.app_category.is_productive
            )
            productive_ratio = round((week_prod_secs / week_secs) * 100, 1) if week_secs else 0.0

            app_map: dict[str, dict] = {}
            for r in week_usages:
                if r.package_name not in app_map:
                    app_map[r.package_name] = {
                        "package_name": r.package_name,
                        "app_name": r.app_name,
                        "minutes": 0.0,
                        "is_productive": bool(r.app_category and r.app_category.is_productive),
                    }
                app_map[r.package_name]["minutes"] += r.duration_seconds / 60.0

            top_apps = [
                {**a, "minutes": round(a["minutes"], 1)}
                for a in sorted(app_map.values(), key=lambda x: x["minutes"], reverse=True)[:4]
            ]

            rule_evals = evaluate_rules_for_user(u, today)
            violations = [r for r in rule_evals if r["status"] == "violated"]
            total_violations += len(violations)

            last_sync = (
                DailyUsage.objects.filter(user=u)
                .order_by("-last_synced_at")
                .values_list("last_synced_at", flat=True)
                .first()
            )

            user_rows.append(
                {
                    "id": u.id,
                    "username": u.username,
                    "email": u.email,
                    "first_name": u.first_name,
                    "last_name": u.last_name,
                    "is_staff": u.is_staff,
                    "daily_limit_mins": profile.daily_limit_mins,
                    "today_minutes": round(today_secs / 60.0, 1),
                    "today_unlocks": today_unlocks,
                    "week_avg_minutes": round((week_secs / 60.0) / 7.0, 1),
                    "productive_ratio_pct": productive_ratio,
                    "top_apps": top_apps,
                    "rules_count": len(rule_evals),
                    "violations_count": len(violations),
                    "rule_evaluations": rule_evals,
                    "last_synced_at": last_sync.isoformat() if last_sync else None,
                }
            )

        all_rules = AppRule.objects.select_related("user", "app_category", "created_by").all()

        return Response(
            {
                "date": today.isoformat(),
                "summary": {
                    "total_users": len(user_rows),
                    "total_violations_today": total_violations,
                    "active_rules_count": all_rules.filter(is_active=True).count(),
                },
                "users": user_rows,
                "rules": AppRuleSerializer(all_rules, many=True).data,
            }
        )


class AdminUserDetailView(APIView):
    """Admin/Supervisor view: full analytics & daily app breakdown for a specific user."""

    permission_classes = (permissions.IsAdminUser,)

    def get(self, request, user_id):
        target_user = get_object_or_404(User, pk=user_id)
        range_param = request.query_params.get("range", "7d")
        analytics = build_analytics_summary(target_user, range_param)
        rule_evals = evaluate_rules_for_user(target_user)
        return Response(
            {
                "user": {
                    "id": target_user.id,
                    "username": target_user.username,
                    "email": target_user.email,
                    "first_name": target_user.first_name,
                    "last_name": target_user.last_name,
                },
                "analytics": analytics,
                "rule_evaluations": rule_evals,
            }
        )
