export interface UserSummary {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  daily_limit_mins: number;
  is_staff?: boolean;
}

export interface UserProfile {
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  daily_limit_mins: number;
  quiet_start_time: string;
  quiet_end_time: string;
  notifications_enabled: boolean;
  focus_reminder_interval_mins: number;
  timezone: string;
  updated_at: string;
}

export interface AppCategory {
  id: number;
  name: string;
  is_productive: boolean;
  color: string;
  description: string;
}

export interface DailyAppUsage {
  id: number;
  package_name: string;
  app_name: string;
  category_name: string;
  is_productive: boolean;
  category_color: string;
  date: string;
  duration_seconds: number;
  duration_minutes: number;
  unlock_count: number;
  last_synced_at: string;
}

export interface CategoryUsageSummary {
  name: string;
  is_productive: boolean;
  color: string;
  duration_seconds?: number;
  duration_minutes?: number;
  total_minutes?: number;
  unlock_count: number;
  percentage: number;
}

export interface DailyUsageResponse {
  date: string;
  total_seconds: number;
  total_minutes: number;
  total_unlocks: number;
  daily_limit_mins: number;
  limit_progress_pct: number;
  apps: DailyAppUsage[];
  categories: CategoryUsageSummary[];
}

export interface Goal {
  id: number;
  app_category: number | null;
  category_name: string | null;
  package_name: string;
  title: string;
  target_minutes: number;
  period: "daily" | "weekly";
  is_active: boolean;
  actual_minutes: number;
  progress_percentage: number;
  created_at: string;
  updated_at: string;
}

export interface DailyTrendPoint {
  date: string;
  total_minutes: number;
  productive_minutes: number;
  distracting_minutes: number;
  unlock_count: number;
  limit_minutes: number;
}

export interface GoalComparison {
  id: number;
  title: string;
  category: string | null;
  package_name: string;
  period: "daily" | "weekly";
  target_minutes: number;
  actual_minutes: number;
  percentage: number;
  status: "on_track" | "warning" | "exceeded";
}

export interface Recommendation {
  severity: "info" | "success" | "warning";
  title: string;
  message: string;
}

export interface AnalyticsSummaryResponse {
  range: string;
  start_date: string;
  end_date: string;
  summary_stats: {
    total_minutes: number;
    avg_daily_minutes: number;
    total_unlocks: number;
    avg_daily_unlocks: number;
    productive_ratio_pct: number;
    daily_limit_mins: number;
    current_streak: number;
  };
  daily_trend: DailyTrendPoint[];
  category_breakdown: CategoryUsageSummary[];
  top_apps: Array<{
    package_name: string;
    app_name: string;
    category: string;
    is_productive: boolean;
    total_seconds: number;
    total_minutes: number;
    unlock_count: number;
  }>;
  goal_comparisons: GoalComparison[];
  recommendations: Recommendation[];
}

export interface DetoxSession {
  id: number;
  title: string;
  start_time: string;
  end_time: string | null;
  planned_minutes: number;
  status: "in_progress" | "completed" | "cancelled";
  notes: string;
  newly_unlocked_achievements?: string[];
}

export interface AchievementItem {
  id: number;
  code: string;
  name: string;
  description: string;
  icon: string;
  criteria_type: string;
  threshold: number;
  unlocked?: boolean;
}

export interface ProgressSummaryResponse {
  current_streak: number;
  longest_streak: number;
  earned_achievements: Array<{
    id: number;
    achievement: AchievementItem;
    earned_at: string;
  }>;
  all_achievements: AchievementItem[];
  recent_logs: Array<{
    date: string;
    total_seconds: number;
    total_minutes: number;
    productive_seconds: number;
    distracting_seconds: number;
    unlock_count: number;
    daily_limit_mins: number;
    goal_met: boolean;
    current_streak: number;
  }>;
}

export type RuleType = "app_limit" | "category_limit" | "daily_limit" | "block_app";
export type RuleEnforcement = "warn" | "block" | "track";

export interface AppRule {
  id: number;
  user: number | null;
  username: string;
  created_by: number | null;
  created_by_username: string | null;
  title: string;
  rule_type: RuleType;
  package_name: string;
  app_category: number | null;
  category_name: string | null;
  max_minutes: number;
  enforcement: RuleEnforcement;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface RuleEvaluation {
  id: number;
  title: string;
  scope: "global" | "user";
  username: string;
  rule_type: RuleType;
  package_name: string;
  app_category: number | null;
  category_name: string | null;
  max_minutes: number;
  enforcement: RuleEnforcement;
  is_active: boolean;
  actual_minutes: number;
  exceeded_by_minutes: number;
  status: "compliant" | "warning" | "violated";
  date: string;
}

export interface AdminUserOverview {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  is_staff: boolean;
  daily_limit_mins: number;
  today_minutes: number;
  today_unlocks: number;
  week_avg_minutes: number;
  productive_ratio_pct: number;
  top_apps: Array<{
    package_name: string;
    app_name: string;
    minutes: number;
    is_productive: boolean;
  }>;
  rules_count: number;
  violations_count: number;
  rule_evaluations: RuleEvaluation[];
  last_synced_at: string | null;
}

export interface AdminOverviewResponse {
  date: string;
  summary: {
    total_users: number;
    total_violations_today: number;
    active_rules_count: number;
  };
  users: AdminUserOverview[];
  rules: AppRule[];
}

export interface AdminUserDetailResponse {
  user: {
    id: number;
    username: string;
    email: string;
    first_name: string;
    last_name: string;
  };
  analytics: AnalyticsSummaryResponse;
  rule_evaluations: RuleEvaluation[];
}
