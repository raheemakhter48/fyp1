from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView

from .views import (
    AdminUserDetailView,
    AdminUsersOverviewView,
    AnalyticsSummaryView,
    CategoryListView,
    DailyUsageView,
    DetoxSessionDetailView,
    DetoxSessionListCreateView,
    GoalDetailView,
    GoalListCreateView,
    LoginView,
    ProfileView,
    ProgressSummaryView,
    RegisterView,
    RuleDetailView,
    RuleListCreateView,
    UsageSyncView,
)

urlpatterns = [
    path("auth/register/", RegisterView.as_view(), name="auth-register"),
    path("auth/login/", LoginView.as_view(), name="auth-login"),
    path("auth/token/refresh/", TokenRefreshView.as_view(), name="token-refresh"),
    path("profile/", ProfileView.as_view(), name="profile"),
    path("categories/", CategoryListView.as_view(), name="category-list"),
    path("usage/sync/", UsageSyncView.as_view(), name="usage-sync"),
    path("usage/daily/", DailyUsageView.as_view(), name="usage-daily"),
    path("goals/", GoalListCreateView.as_view(), name="goal-list-create"),
    path("goals/<int:pk>/", GoalDetailView.as_view(), name="goal-detail"),
    path("rules/", RuleListCreateView.as_view(), name="rule-list-create"),
    path("rules/<int:pk>/", RuleDetailView.as_view(), name="rule-detail"),
    path("admin/users-overview/", AdminUsersOverviewView.as_view(), name="admin-users-overview"),
    path("admin/users/<int:user_id>/details/", AdminUserDetailView.as_view(), name="admin-user-details"),
    path("analytics/summary/", AnalyticsSummaryView.as_view(), name="analytics-summary"),
    path("detox/", DetoxSessionListCreateView.as_view(), name="detox-list-create"),
    path("detox/<int:pk>/", DetoxSessionDetailView.as_view(), name="detox-detail"),
    path("progress/", ProgressSummaryView.as_view(), name="progress-summary"),
]
