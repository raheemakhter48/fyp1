from datetime import timedelta
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.utils import timezone

from wellbeing.models import AppRule, DailyUsage, DetoxSession, Goal, UserProfile
from wellbeing.services import ensure_default_metadata, resolve_category, update_progress_for_dates

User = get_user_model()


class Command(BaseCommand):
    help = "Seed default categories, achievements, and optional demo student usage data."

    def add_arguments(self, parser):
        parser.add_argument(
            "--demo",
            action="store_true",
            help="Create demo user 'student_demo' (password: DemoPass123!) with 7 days of usage data.",
        )

    def handle(self, *args, **options):
        ensure_default_metadata()
        self.stdout.write(self.style.SUCCESS("Default AppCategories and Achievements ensured."))

        if not options["demo"]:
            return

        user, created = User.objects.get_or_create(
            username="student_demo",
            defaults={
                "email": "student@example.com",
                "first_name": "Ali",
                "last_name": "Khan",
            },
        )
        if created:
            user.set_password("DemoPass123!")
            user.save()

        profile, _ = UserProfile.objects.get_or_create(user=user)
        profile.daily_limit_mins = 180
        profile.save()

        today = timezone.localdate()
        sample_apps = [
            ("com.instagram.android", "Instagram", [3200, 2900, 4100, 2400, 1800, 3500, 2600], [18, 15, 22, 12, 10, 19, 14]),
            ("com.google.android.youtube", "YouTube", [2700, 2100, 3000, 1800, 1500, 2200, 1900], [9, 7, 11, 6, 5, 8, 7]),
            ("com.whatsapp", "WhatsApp", [1500, 1200, 1600, 1100, 1300, 1400, 1250], [25, 20, 28, 19, 21, 23, 20]),
            ("notion.id", "Notion", [2400, 3100, 1800, 3400, 3600, 2800, 3200], [6, 8, 5, 9, 10, 7, 8]),
            ("com.duolingo", "Duolingo", [900, 1200, 600, 1500, 1200, 900, 1350], [2, 3, 1, 3, 2, 2, 3]),
        ]

        affected_dates = []
        for offset in range(6, -1, -1):
            d = today - timedelta(days=offset)
            affected_dates.append(d)
            idx = 6 - offset
            for pkg, app_name, secs_list, unlocks_list in sample_apps:
                DailyUsage.objects.update_or_create(
                    user=user,
                    package_name=pkg,
                    date=d,
                    defaults={
                        "app_name": app_name,
                        "app_category": resolve_category(pkg),
                        "duration_seconds": secs_list[idx],
                        "unlock_count": unlocks_list[idx],
                    },
                )

        social_cat = resolve_category("com.instagram.android")
        study_cat = resolve_category("notion.id")

        Goal.objects.get_or_create(
            user=user,
            app_category=social_cat,
            period=Goal.PERIOD_DAILY,
            defaults={"title": "Keep Social Media Under 45m", "target_minutes": 45, "is_active": True},
        )
        Goal.objects.get_or_create(
            user=user,
            package_name="com.google.android.youtube",
            period=Goal.PERIOD_DAILY,
            defaults={"title": "YouTube Daily Cap", "target_minutes": 40, "is_active": True},
        )
        Goal.objects.get_or_create(
            user=user,
            app_category=study_cat,
            period=Goal.PERIOD_WEEKLY,
            defaults={"title": "Weekly Study Apps Target", "target_minutes": 420, "is_active": True},
        )

        if not DetoxSession.objects.filter(user=user).exists():
            DetoxSession.objects.create(
                user=user,
                title="Evening Exam Prep Focus",
                start_time=timezone.now() - timedelta(hours=3),
                end_time=timezone.now() - timedelta(hours=2, minutes=35),
                planned_minutes=25,
                status=DetoxSession.STATUS_COMPLETED,
                notes="Completed distraction-free revision.",
            )

        update_progress_for_dates(user, affected_dates)

        # Create Supervisor Admin user & sample rules
        admin_user, adm_created = User.objects.get_or_create(
            username="admin",
            defaults={
                "email": "admin@mindbalance.local",
                "first_name": "Supervisor",
                "last_name": "Admin",
                "is_staff": True,
                "is_superuser": True,
            },
        )
        if adm_created:
            admin_user.set_password("admin123")
            admin_user.save()
        else:
            if not admin_user.is_staff:
                admin_user.is_staff = True
                admin_user.save(update_fields=["is_staff"])
        UserProfile.objects.get_or_create(user=admin_user)

        AppRule.objects.get_or_create(
            user=None,
            title="Global Social Media Cap (40m/day)",
            rule_type=AppRule.TYPE_CATEGORY_LIMIT,
            app_category=social_cat,
            defaults={
                "created_by": admin_user,
                "max_minutes": 40,
                "enforcement": AppRule.ENFORCE_WARN,
                "is_active": True,
            },
        )
        AppRule.objects.get_or_create(
            user=user,
            title="Instagram Daily Limit (30m)",
            rule_type=AppRule.TYPE_APP_LIMIT,
            package_name="com.instagram.android",
            defaults={
                "created_by": admin_user,
                "max_minutes": 30,
                "enforcement": AppRule.ENFORCE_BLOCK,
                "is_active": True,
            },
        )

        self.stdout.write(
            self.style.SUCCESS(
                "Seeded 'student_demo' (DemoPass123!) and 'admin' (AdminPass123!) with usage data & rules."
            )
        )
