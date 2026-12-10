from datetime import date, timedelta
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from .models import AppCategory, DailyUsage, DetoxSession, Goal, ProgressLog


class WellbeingAPITests(APITestCase):
    def setUp(self):
        self.register_url = reverse("auth-register")
        self.login_url = reverse("auth-login")
        self.refresh_url = reverse("token-refresh")
        self.profile_url = reverse("profile")
        self.sync_url = reverse("usage-sync")
        self.daily_url = reverse("usage-daily")
        self.goals_url = reverse("goal-list-create")
        self.analytics_url = reverse("analytics-summary")
        self.detox_url = reverse("detox-list-create")
        self.progress_url = reverse("progress-summary")

    def _register_and_auth(self, username="alice", email="alice@example.com"):
        res = self.client.post(
            self.register_url,
            {
                "username": username,
                "email": email,
                "password": "StrongPassword123!",
                "first_name": "Alice",
                "daily_limit_mins": 120,
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        token = res.data["access"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        return res.data

    def test_auth_register_login_refresh_and_profile(self):
        reg_data = self._register_and_auth()
        self.assertEqual(reg_data["user"]["daily_limit_mins"], 120)

        # Login with email
        login_res = self.client.post(
            self.login_url,
            {"username": "alice@example.com", "password": "StrongPassword123!"},
            format="json",
        )
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)
        self.assertIn("access", login_res.data)
        self.assertIn("refresh", login_res.data)

        # Refresh token
        refresh_res = self.client.post(
            self.refresh_url,
            {"refresh": login_res.data["refresh"]},
            format="json",
        )
        self.assertEqual(refresh_res.status_code, status.HTTP_200_OK)
        self.assertIn("access", refresh_res.data)

        # Read & update profile
        prof_res = self.client.get(self.profile_url)
        self.assertEqual(prof_res.status_code, status.HTTP_200_OK)
        self.assertEqual(prof_res.data["daily_limit_mins"], 120)

        patch_res = self.client.patch(
            self.profile_url,
            {"daily_limit_mins": 150, "quiet_start_time": "22:30:00"},
            format="json",
        )
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_res.data["daily_limit_mins"], 150)

    def test_usage_sync_upsert_and_daily_summary(self):
        self._register_and_auth()
        today_str = timezone.localdate().isoformat()

        payload = {
            "records": [
                {
                    "package_name": "com.instagram.android",
                    "app_name": "Instagram",
                    "date": today_str,
                    "duration_seconds": 3600,
                    "unlock_count": 15,
                },
                {
                    "package_name": "notion.id",
                    "app_name": "Notion",
                    "date": today_str,
                    "duration_seconds": 1800,
                    "unlock_count": 4,
                },
            ]
        }
        sync_res = self.client.post(self.sync_url, payload, format="json")
        self.assertEqual(sync_res.status_code, status.HTTP_200_OK)
        self.assertEqual(sync_res.data["created_count"], 2)

        # Re-sync updated duration for Instagram -> should update, not duplicate
        payload["records"][0]["duration_seconds"] = 4200
        resync_res = self.client.post(self.sync_url, payload, format="json")
        self.assertEqual(resync_res.status_code, status.HTTP_200_OK)
        self.assertEqual(resync_res.data["updated_count"], 2)
        self.assertEqual(DailyUsage.objects.count(), 2)

        # Daily usage breakdown
        daily_res = self.client.get(f"{self.daily_url}?date={today_str}")
        self.assertEqual(daily_res.status_code, status.HTTP_200_OK)
        self.assertEqual(daily_res.data["total_seconds"], 6000)
        self.assertEqual(daily_res.data["total_unlocks"], 19)
        self.assertEqual(len(daily_res.data["apps"]), 2)
        self.assertEqual(len(daily_res.data["categories"]), 2)

        # Invalid date returns 400
        bad_res = self.client.get(f"{self.daily_url}?date=not-a-date")
        self.assertEqual(bad_res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_goals_crud_and_analytics_summary(self):
        self._register_and_auth()
        today = timezone.localdate()

        # Sync usage first so categories exist and analytics have data
        self.client.post(
            self.sync_url,
            {
                "records": [
                    {
                        "package_name": "com.instagram.android",
                        "app_name": "Instagram",
                        "date": today.isoformat(),
                        "duration_seconds": 3600,
                        "unlock_count": 20,
                    },
                    {
                        "package_name": "com.duolingo",
                        "app_name": "Duolingo",
                        "date": (today - timedelta(days=1)).isoformat(),
                        "duration_seconds": 1800,
                        "unlock_count": 3,
                    },
                ]
            },
            format="json",
        )

        social = AppCategory.objects.get(name="Social")
        goal_res = self.client.post(
            self.goals_url,
            {
                "app_category": social.id,
                "title": "Social Cap",
                "target_minutes": 45,
                "period": "daily",
            },
            format="json",
        )
        self.assertEqual(goal_res.status_code, status.HTTP_201_CREATED)
        goal_id = goal_res.data["id"]
        self.assertEqual(goal_res.data["actual_minutes"], 60.0)

        detail_url = reverse("goal-detail", kwargs={"pk": goal_id})
        patch_res = self.client.patch(detail_url, {"target_minutes": 90}, format="json")
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_res.data["target_minutes"], 90)

        analytics_res = self.client.get(f"{self.analytics_url}?range=7d")
        self.assertEqual(analytics_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(analytics_res.data["daily_trend"]), 7)
        self.assertEqual(len(analytics_res.data["goal_comparisons"]), 1)
        self.assertTrue(len(analytics_res.data["recommendations"]) >= 1)

        del_res = self.client.delete(detail_url)
        self.assertEqual(del_res.status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(Goal.objects.count(), 0)

    def test_detox_session_and_progress_achievements(self):
        self._register_and_auth()
        start_res = self.client.post(
            self.detox_url,
            {"title": "Study Sprint", "planned_minutes": 25},
            format="json",
        )
        self.assertEqual(start_res.status_code, status.HTTP_201_CREATED)
        detox_id = start_res.data["id"]

        complete_res = self.client.patch(
            reverse("detox-detail", kwargs={"pk": detox_id}),
            {"status": DetoxSession.STATUS_COMPLETED},
            format="json",
        )
        self.assertEqual(complete_res.status_code, status.HTTP_200_OK)
        self.assertIn("detox_1", complete_res.data["newly_unlocked_achievements"])

        progress_res = self.client.get(self.progress_url)
        self.assertEqual(progress_res.status_code, status.HTTP_200_OK)
        earned_codes = [item["achievement"]["code"] for item in progress_res.data["earned_achievements"]]
        self.assertIn("detox_1", earned_codes)
