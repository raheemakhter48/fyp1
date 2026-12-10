"""Domain services: category defaults, usage classification, streaks, badges, and analytics."""
from datetime import date, timedelta
from typing import Iterable

from django.db.models import Q, Sum
from django.utils import timezone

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

DEFAULT_CATEGORIES = [
    ("Social", False, "#EF4444", "Social networking and short-form feeds"),
    ("Entertainment", False, "#F59E0B", "Video streaming, music, and media"),
    ("Gaming", False, "#EC4899", "Mobile games"),
    ("Communication", True, "#3B82F6", "Messaging, calls, and email"),
    ("Study/Productivity", True, "#10B981", "Notes, docs, learning, and coding tools"),
    ("Utilities", True, "#6366F1", "System utilities, browser, and tools"),
    ("Other", False, "#64748B", "Uncategorized applications"),
]

DEFAULT_ACHIEVEMENTS = [
    ("first_sync", "First Step", "Synced your first screen-time log.", "activity", "sync", 1),
    ("streak_3", "3-Day Balance", "Stayed within your daily limit for 3 consecutive days.", "flame", "streak", 3),
    ("streak_7", "Weekly Champion", "Stayed within your daily limit for 7 consecutive days.", "trophy", "streak", 7),
    ("detox_1", "Mindful Pause", "Completed your first guided detox session.", "shield", "detox", 1),
    ("detox_5", "Deep Focus Master", "Completed 5 guided detox sessions.", "zap", "detox", 5),
]

PACKAGE_CATEGORY_HINTS = {
    "instagram": "Social",
    "facebook": "Social",
    "katana": "Social",
    "tiktok": "Social",
    "musically": "Social",
    "snapchat": "Social",
    "twitter": "Social",
    "reddit": "Social",
    "pinterest": "Social",
    "linkedin": "Social",
    "youtube": "Entertainment",
    "netflix": "Entertainment",
    "spotify": "Entertainment",
    "twitch": "Entertainment",
    "primevideo": "Entertainment",
    "pubg": "Gaming",
    "roblox": "Gaming",
    "clash": "Gaming",
    "candycrush": "Gaming",
    "minecraft": "Gaming",
    "whatsapp": "Communication",
    "telegram": "Communication",
    "discord": "Communication",
    "slack": "Communication",
    "gmail": "Communication",
    "messaging": "Communication",
    "notion": "Study/Productivity",
    "docs": "Study/Productivity",
    "classroom": "Study/Productivity",
    "duolingo": "Study/Productivity",
    "coursera": "Study/Productivity",
    "udemy": "Study/Productivity",
    "anki": "Study/Productivity",
    "khan": "Study/Productivity",
    "office": "Study/Productivity",
    "acrobat": "Study/Productivity",
    "chrome": "Utilities",
    "calculator": "Utilities",
    "calendar": "Utilities",
    "clock": "Utilities",
}


def ensure_default_metadata() -> dict[str, AppCategory]:
    """Ensure default categories and achievements exist; returns name->AppCategory map."""
    categories = {}
    for name, is_productive, color, description in DEFAULT_CATEGORIES:
        cat, _ = AppCategory.objects.get_or_create(
            name=name,
            defaults={
                "is_productive": is_productive,
                "color": color,
                "description": description,
            },
        )
        categories[name] = cat

    for code, name, desc, icon, criteria_type, threshold in DEFAULT_ACHIEVEMENTS:
        Achievement.objects.get_or_create(
            code=code,
            defaults={
                "name": name,
                "description": desc,
                "icon": icon,
                "criteria_type": criteria_type,
                "threshold": threshold,
            },
        )
    return categories


def resolve_category(package_name: str, explicit_category: str | None = None) -> AppCategory:
    """Resolve an AppCategory from explicit name or package heuristics."""
    categories = ensure_default_metadata()
    if explicit_category:
        matched = AppCategory.objects.filter(name__iexact=explicit_category.strip()).first()
        if matched:
            return matched

    pkg_lower = (package_name or "").lower()
    for keyword, cat_name in PACKAGE_CATEGORY_HINTS.items():
        if keyword in pkg_lower and cat_name in categories:
            return categories[cat_name]
    return categories["Other"]


def update_progress_for_dates(user, dates: Iterable[date]) -> None:
    """Recompute ProgressLog entries and streaks for affected dates, then evaluate badges."""
    profile, _ = UserProfile.objects.get_or_create(user=user)
    sorted_dates = sorted(set(dates))
    if not sorted_dates:
        return

    for target_date in sorted_dates:
        usages = DailyUsage.objects.filter(user=user, date=target_date).select_related("app_category")
        total_secs = 0
        productive_secs = 0
        distracting_secs = 0
        unlocks = 0
        for row in usages:
            total_secs += row.duration_seconds
            unlocks += row.unlock_count
            if row.app_category and row.app_category.is_productive:
                productive_secs += row.duration_seconds
            else:
                distracting_secs += row.duration_seconds

        goal_met = (total_secs / 60.0) <= profile.daily_limit_mins
        prev_log = ProgressLog.objects.filter(user=user, date=target_date - timedelta(days=1)).first()
        if goal_met:
            streak = (prev_log.current_streak + 1) if (prev_log and prev_log.goal_met) else 1
        else:
            streak = 0

        ProgressLog.objects.update_or_create(
            user=user,
            date=target_date,
            defaults={
                "total_seconds": total_secs,
                "productive_seconds": productive_secs,
                "distracting_seconds": distracting_secs,
                "unlock_count": unlocks,
                "daily_limit_mins": profile.daily_limit_mins,
                "goal_met": goal_met,
                "current_streak": streak,
            },
        )

    evaluate_achievements(user)


def evaluate_achievements(user) -> list[str]:
    """Award any newly satisfied achievements and return newly unlocked codes."""
    ensure_default_metadata()
    newly_unlocked = []
    achievements = {a.code: a for a in Achievement.objects.all()}

    has_sync = DailyUsage.objects.filter(user=user).exists()
    latest_log = ProgressLog.objects.filter(user=user).order_by("-date").first()
    max_streak = max(
        ProgressLog.objects.filter(user=user).values_list("current_streak", flat=True),
        default=0,
    )
    completed_detox = DetoxSession.objects.filter(
        user=user, status=DetoxSession.STATUS_COMPLETED
    ).count()

    checks = {
        "first_sync": has_sync,
        "streak_3": (latest_log and latest_log.current_streak >= 3) or max_streak >= 3,
        "streak_7": (latest_log and latest_log.current_streak >= 7) or max_streak >= 7,
        "detox_1": completed_detox >= 1,
        "detox_5": completed_detox >= 5,
    }

    for code, satisfied in checks.items():
        if satisfied and code in achievements:
            _, created = UserAchievement.objects.get_or_create(
                user=user, achievement=achievements[code]
            )
            if created:
                newly_unlocked.append(code)
    return newly_unlocked


def compute_goal_actual_minutes(user, goal: Goal, reference_date: date | None = None) -> float:
    """Compute actual minutes matching a goal's scope (category or package) and period."""
    ref = reference_date or timezone.localdate()
    if goal.period == Goal.PERIOD_WEEKLY:
        start_date = ref - timedelta(days=6)
    else:
        start_date = ref

    qs = DailyUsage.objects.filter(user=user, date__range=(start_date, ref))
    if goal.package_name:
        qs = qs.filter(package_name=goal.package_name)
    elif goal.app_category_id:
        qs = qs.filter(app_category_id=goal.app_category_id)

    total_seconds = qs.aggregate(total=Sum("duration_seconds"))["total"] or 0
    return round(total_seconds / 60.0, 1)


def build_analytics_summary(user, range_str: str = "7d") -> dict:
    """Build daily trends, category breakdowns, goal comparisons, and tailored recommendations."""
    ensure_default_metadata()
    profile, _ = UserProfile.objects.get_or_create(user=user)
    days = 7
    if range_str == "14d":
        days = 14
    elif range_str == "30d":
        days = 30
    else:
        range_str = "7d"

    end_date = timezone.localdate()
    start_date = end_date - timedelta(days=days - 1)

    usages = list(
        DailyUsage.objects.filter(user=user, date__range=(start_date, end_date))
        .select_related("app_category")
        .order_by("date")
    )

    daily_map = {
        start_date + timedelta(days=offset): {
            "date": (start_date + timedelta(days=offset)).isoformat(),
            "total_minutes": 0.0,
            "productive_minutes": 0.0,
            "distracting_minutes": 0.0,
            "unlock_count": 0,
            "limit_minutes": profile.daily_limit_mins,
        }
        for offset in range(days)
    }

    category_totals: dict[str, dict] = {}
    app_totals: dict[str, dict] = {}

    total_seconds_all = 0
    productive_seconds_all = 0
    total_unlocks_all = 0

    for row in usages:
        mins = row.duration_seconds / 60.0
        day_entry = daily_map[row.date]
        day_entry["total_minutes"] += mins
        day_entry["unlock_count"] += row.unlock_count

        is_prod = bool(row.app_category and row.app_category.is_productive)
        cat_name = row.app_category.name if row.app_category else "Other"
        cat_color = row.app_category.color if row.app_category else "#64748B"

        if is_prod:
            day_entry["productive_minutes"] += mins
            productive_seconds_all += row.duration_seconds
        else:
            day_entry["distracting_minutes"] += mins

        total_seconds_all += row.duration_seconds
        total_unlocks_all += row.unlock_count

        if cat_name not in category_totals:
            category_totals[cat_name] = {
                "name": cat_name,
                "is_productive": is_prod,
                "color": cat_color,
                "total_seconds": 0,
                "unlock_count": 0,
            }
        category_totals[cat_name]["total_seconds"] += row.duration_seconds
        category_totals[cat_name]["unlock_count"] += row.unlock_count

        if row.package_name not in app_totals:
            app_totals[row.package_name] = {
                "package_name": row.package_name,
                "app_name": row.app_name,
                "category": cat_name,
                "is_productive": is_prod,
                "total_seconds": 0,
                "unlock_count": 0,
            }
        app_totals[row.package_name]["total_seconds"] += row.duration_seconds
        app_totals[row.package_name]["unlock_count"] += row.unlock_count

    daily_trend = [
        {
            **entry,
            "total_minutes": round(entry["total_minutes"], 1),
            "productive_minutes": round(entry["productive_minutes"], 1),
            "distracting_minutes": round(entry["distracting_minutes"], 1),
        }
        for entry in daily_map.values()
    ]

    category_breakdown = []
    for item in sorted(category_totals.values(), key=lambda c: c["total_seconds"], reverse=True):
        pct = round((item["total_seconds"] / total_seconds_all) * 100, 1) if total_seconds_all else 0.0
        category_breakdown.append(
            {
                "name": item["name"],
                "is_productive": item["is_productive"],
                "color": item["color"],
                "total_minutes": round(item["total_seconds"] / 60.0, 1),
                "unlock_count": item["unlock_count"],
                "percentage": pct,
            }
        )

    top_apps = [
        {
            **item,
            "total_minutes": round(item["total_seconds"] / 60.0, 1),
        }
        for item in sorted(app_totals.values(), key=lambda a: a["total_seconds"], reverse=True)[:8]
    ]

    goals = Goal.objects.filter(user=user, is_active=True).select_related("app_category")
    goal_comparisons = []
    for goal in goals:
        actual = compute_goal_actual_minutes(user, goal, end_date)
        pct = round((actual / goal.target_minutes) * 100, 1) if goal.target_minutes else 0.0
        if pct >= 100:
            status = "exceeded"
        elif pct >= 80:
            status = "warning"
        else:
            status = "on_track"
        goal_comparisons.append(
            {
                "id": goal.id,
                "title": goal.title
                or (goal.app_category.name if goal.app_category else goal.package_name)
                or "Daily Screen Limit",
                "category": goal.app_category.name if goal.app_category else None,
                "package_name": goal.package_name,
                "period": goal.period,
                "target_minutes": goal.target_minutes,
                "actual_minutes": actual,
                "percentage": pct,
                "status": status,
            }
        )

    active_days = sum(1 for d in daily_trend if d["total_minutes"] > 0) or 1
    avg_daily_minutes = round((total_seconds_all / 60.0) / active_days, 1)
    avg_daily_unlocks = round(total_unlocks_all / active_days, 1)
    productive_ratio = (
        round((productive_seconds_all / total_seconds_all) * 100, 1) if total_seconds_all else 0.0
    )

    latest_log = ProgressLog.objects.filter(user=user).order_by("-date").first()
    current_streak = latest_log.current_streak if latest_log else 0

    recommendations = generate_recommendations(
        profile=profile,
        avg_daily_minutes=avg_daily_minutes,
        avg_daily_unlocks=avg_daily_unlocks,
        productive_ratio=productive_ratio,
        category_breakdown=category_breakdown,
        goal_comparisons=goal_comparisons,
        total_seconds_all=total_seconds_all,
    )

    return {
        "range": range_str,
        "start_date": start_date.isoformat(),
        "end_date": end_date.isoformat(),
        "summary_stats": {
            "total_minutes": round(total_seconds_all / 60.0, 1),
            "avg_daily_minutes": avg_daily_minutes,
            "total_unlocks": total_unlocks_all,
            "avg_daily_unlocks": avg_daily_unlocks,
            "productive_ratio_pct": productive_ratio,
            "daily_limit_mins": profile.daily_limit_mins,
            "current_streak": current_streak,
        },
        "daily_trend": daily_trend,
        "category_breakdown": category_breakdown,
        "top_apps": top_apps,
        "goal_comparisons": goal_comparisons,
        "recommendations": recommendations,
    }


def generate_recommendations(
    profile: UserProfile,
    avg_daily_minutes: float,
    avg_daily_unlocks: float,
    productive_ratio: float,
    category_breakdown: list[dict],
    goal_comparisons: list[dict],
    total_seconds_all: int,
) -> list[dict]:
    """Generate actionable, personalized digital well-being tips."""
    tips = []
    if total_seconds_all == 0:
        tips.append(
            {
                "severity": "info",
                "title": "Sync Your Android Usage",
                "message": "Open the Android companion app and grant Usage Access to start receiving personalized screen-time insights.",
            }
        )
        return tips

    if avg_daily_minutes > profile.daily_limit_mins:
        excess = round(avg_daily_minutes - profile.daily_limit_mins, 1)
        tips.append(
            {
                "severity": "warning",
                "title": "Daily Screen Limit Exceeded",
                "message": f"Your daily average ({avg_daily_minutes}m) is {excess}m above your {profile.daily_limit_mins}m limit. Enable a 25-minute Focus Detox session during peak distraction hours.",
            }
        )
    else:
        tips.append(
            {
                "severity": "success",
                "title": "Within Daily Screen Budget",
                "message": f"Great balance — your average ({avg_daily_minutes}m) stays within your {profile.daily_limit_mins}m daily goal.",
            }
        )

    distracting_cats = [c for c in category_breakdown if not c["is_productive"] and c["total_minutes"] > 0]
    if distracting_cats:
        top_dist = distracting_cats[0]
        if top_dist["percentage"] >= 35:
            tips.append(
                {
                    "severity": "warning",
                    "title": f"High {top_dist['name']} Usage",
                    "message": f"{top_dist['name']} accounts for {top_dist['percentage']}% of your screen time. Try setting a dedicated daily cap for {top_dist['name']} in Goals.",
                }
            )

    if avg_daily_unlocks >= 50:
        tips.append(
            {
                "severity": "info",
                "title": "Frequent Phone Pickups",
                "message": f"You unlock your phone ~{avg_daily_unlocks} times/day. Batch notifications and turn on Quiet Hours ({profile.quiet_start_time.strftime('%H:%M')}–{profile.quiet_end_time.strftime('%H:%M')}) to cut mindless pickups.",
            }
        )

    exceeded_goals = [g for g in goal_comparisons if g["status"] == "exceeded"]
    if exceeded_goals:
        names = ", ".join(g["title"] for g in exceeded_goals[:2])
        tips.append(
            {
                "severity": "warning",
                "title": "Goals Need Attention",
                "message": f"You exceeded your target for: {names}. Start a short detox block before opening distracting apps.",
            }
        )

    if productive_ratio < 30:
        tips.append(
            {
                "severity": "info",
                "title": "Boost Study & Productive Time",
                "message": f"Only {productive_ratio}% of your logged usage is in productive apps. Pair a 45-minute study block with 10 minutes of break time.",
            }
        )

    return tips


def evaluate_rules_for_user(user, target_date: date | None = None) -> list[dict]:
    """Evaluate active global and user-specific AppRules against a user's daily usage."""
    if target_date is None:
        target_date = timezone.localdate()

    rules = (
        AppRule.objects.filter(is_active=True)
        .filter(Q(user=user) | Q(user__isnull=True))
        .select_related("app_category", "user", "created_by")
    )
    usages = list(
        DailyUsage.objects.filter(user=user, date=target_date).select_related("app_category")
    )

    results = []
    for rule in rules:
        if rule.rule_type in (AppRule.TYPE_APP_LIMIT, AppRule.TYPE_BLOCK_APP) and rule.package_name:
            pkg_lower = rule.package_name.strip().lower()
            total_sec = sum(
                u.duration_seconds for u in usages if pkg_lower in u.package_name.lower()
            )
        elif rule.rule_type == AppRule.TYPE_CATEGORY_LIMIT and rule.app_category_id:
            total_sec = sum(
                u.duration_seconds for u in usages if u.app_category_id == rule.app_category_id
            )
        else:
            total_sec = sum(u.duration_seconds for u in usages)

        actual_minutes = round(total_sec / 60.0, 1)
        limit_mins = 0 if rule.rule_type == AppRule.TYPE_BLOCK_APP else rule.max_minutes

        if rule.rule_type == AppRule.TYPE_BLOCK_APP:
            status = "violated" if actual_minutes > 0 else "compliant"
            exceeded_by = actual_minutes
        elif limit_mins > 0 and actual_minutes > limit_mins:
            status = "violated"
            exceeded_by = round(actual_minutes - limit_mins, 1)
        elif limit_mins > 0 and actual_minutes >= 0.8 * limit_mins:
            status = "warning"
            exceeded_by = 0.0
        else:
            status = "compliant"
            exceeded_by = 0.0

        results.append(
            {
                "id": rule.id,
                "title": rule.title,
                "scope": "global" if rule.user_id is None else "user",
                "username": rule.user.username if rule.user else "All Users (Global)",
                "rule_type": rule.rule_type,
                "package_name": rule.package_name,
                "app_category": rule.app_category_id,
                "category_name": rule.app_category.name if rule.app_category else None,
                "max_minutes": limit_mins,
                "enforcement": rule.enforcement,
                "is_active": rule.is_active,
                "actual_minutes": actual_minutes,
                "exceeded_by_minutes": exceeded_by,
                "status": status,
                "date": target_date.isoformat(),
            }
        )

    return results

    if avg_daily_minutes > profile.daily_limit_mins:
        over_by = round(avg_daily_minutes - profile.daily_limit_mins)
        tips.append(
            {
                "severity": "warning",
                "title": "Daily Limit Exceeded",
                "message": f"Your daily average is {avg_daily_minutes} mins — {over_by} mins above your {profile.daily_limit_mins}-min target. Schedule a 25-minute Focus Detox session today.",
            }
        )
    else:
        tips.append(
            {
                "severity": "success",
                "title": "On Track With Daily Target",
                "message": f"Great discipline! Your daily average ({avg_daily_minutes} mins) is within your {profile.daily_limit_mins}-min daily limit.",
            }
        )

    distracting_cats = [c for c in category_breakdown if not c["is_productive"] and c["total_minutes"] > 0]
    if distracting_cats:
        top_dist = distracting_cats[0]
        if top_dist["percentage"] >= 35:
            tips.append(
                {
                    "severity": "warning",
                    "title": f"High {top_dist['name']} Usage",
                    "message": f"{top_dist['name']} accounts for {top_dist['percentage']}% of your screen time. Try setting a dedicated daily cap for {top_dist['name']} in Goals.",
                }
            )

    if avg_daily_unlocks >= 50:
        tips.append(
            {
                "severity": "info",
                "title": "Frequent Phone Pickups",
                "message": f"You unlock your phone ~{avg_daily_unlocks} times/day. Batch notifications and turn on Quiet Hours ({profile.quiet_start_time.strftime('%H:%M')}–{profile.quiet_end_time.strftime('%H:%M')}) to cut mindless pickups.",
            }
        )

    exceeded_goals = [g for g in goal_comparisons if g["status"] == "exceeded"]
    if exceeded_goals:
        names = ", ".join(g["title"] for g in exceeded_goals[:2])
        tips.append(
            {
                "severity": "warning",
                "title": "Goals Need Attention",
                "message": f"You exceeded your target for: {names}. Start a short detox block before opening distracting apps.",
            }
        )

    if productive_ratio < 30:
        tips.append(
            {
                "severity": "info",
                "title": "Boost Study & Productive Time",
                "message": f"Only {productive_ratio}% of your logged usage is in productive apps. Pair a 45-minute study block with 10 minutes of break time.",
            }
        )

    return tips


def evaluate_rules_for_user(user, target_date: date | None = None) -> list[dict]:
    """Evaluate active global and user-specific AppRules against a user's daily usage."""
    if target_date is None:
        target_date = timezone.localdate()

    rules = (
        AppRule.objects.filter(is_active=True)
        .filter(Q(user=user) | Q(user__isnull=True))
        .select_related("app_category", "user", "created_by")
    )
    usages = list(
        DailyUsage.objects.filter(user=user, date=target_date).select_related("app_category")
    )

    results = []
    for rule in rules:
        if rule.rule_type in (AppRule.TYPE_APP_LIMIT, AppRule.TYPE_BLOCK_APP) and rule.package_name:
            pkg_lower = rule.package_name.strip().lower()
            total_sec = sum(
                u.duration_seconds for u in usages if pkg_lower in u.package_name.lower()
            )
        elif rule.rule_type == AppRule.TYPE_CATEGORY_LIMIT and rule.app_category_id:
            total_sec = sum(
                u.duration_seconds for u in usages if u.app_category_id == rule.app_category_id
            )
        else:
            total_sec = sum(u.duration_seconds for u in usages)

        actual_minutes = round(total_sec / 60.0, 1)
        limit_mins = 0 if rule.rule_type == AppRule.TYPE_BLOCK_APP else rule.max_minutes

        if rule.rule_type == AppRule.TYPE_BLOCK_APP:
            status = "violated" if actual_minutes > 0 else "compliant"
            exceeded_by = actual_minutes
        elif limit_mins > 0 and actual_minutes > limit_mins:
            status = "violated"
            exceeded_by = round(actual_minutes - limit_mins, 1)
        elif limit_mins > 0 and actual_minutes >= 0.8 * limit_mins:
            status = "warning"
            exceeded_by = 0.0
        else:
            status = "compliant"
            exceeded_by = 0.0

        results.append(
            {
                "id": rule.id,
                "title": rule.title,
                "scope": "global" if rule.user_id is None else "user",
                "username": rule.user.username if rule.user else "All Users (Global)",
                "rule_type": rule.rule_type,
                "package_name": rule.package_name,
                "app_category": rule.app_category_id,
                "category_name": rule.app_category.name if rule.app_category else None,
                "max_minutes": limit_mins,
                "enforcement": rule.enforcement,
                "is_active": rule.is_active,
                "actual_minutes": actual_minutes,
                "exceeded_by_minutes": exceeded_by,
                "status": status,
                "date": target_date.isoformat(),
            }
        )

    return results
