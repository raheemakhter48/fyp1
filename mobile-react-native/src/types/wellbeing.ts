export interface UsageRecord {
  package_name: string;
  app_name: string;
  date: string; // YYYY-MM-DD
  duration_seconds: number;
  unlock_count: number;
  category?: string;
}

export interface QueuedUsageRecord extends UsageRecord {
  sync_key: string; // `${date}::${package_name}`
  synced: boolean;
  updated_at: string;
}

export interface NativeDailyUsagePayload {
  date: string;
  device_unlocks: number;
  records: UsageRecord[];
}

export interface GoalItem {
  id: number;
  app_category: number | null;
  category_name: string | null;
  package_name: string;
  title: string;
  target_minutes: number;
  period: 'daily' | 'weekly';
  is_active: boolean;
  actual_minutes: number;
  progress_percentage: number;
}

export interface Recommendation {
  severity: 'info' | 'success' | 'warning';
  title: string;
  message: string;
}

export interface AnalyticsSummary {
  summary_stats: {
    total_minutes: number;
    avg_daily_minutes: number;
    total_unlocks: number;
    avg_daily_unlocks: number;
    productive_ratio_pct: number;
    daily_limit_mins: number;
    current_streak: number;
  };
  recommendations: Recommendation[];
}
