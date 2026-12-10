import axios from "axios";
import type {
  AdminOverviewResponse,
  AdminUserDetailResponse,
  AnalyticsSummaryResponse,
  AppCategory,
  AppRule,
  DailyUsageResponse,
  DetoxSession,
  Goal,
  ProgressSummaryResponse,
  RuleEvaluation,
  UserProfile,
  UserSummary,
} from "../types/wellbeing";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000/api";

const TOKEN_STORAGE_KEY = "mindbalance_tokens";

export interface StoredTokens {
  access: string;
  refresh: string;
  user?: UserSummary;
}

export function getStoredTokens(): StoredTokens | null {
  const raw = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredTokens;
  } catch {
    return null;
  }
}

export function saveStoredTokens(tokens: StoredTokens | null): void {
  if (!tokens) {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  } else {
    localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(tokens));
  }
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: { "Content-Type": "application/json" },
});

api.interceptors.request.use((config) => {
  const tokens = getStoredTokens();
  if (tokens?.access) {
    config.headers.Authorization = `Bearer ${tokens.access}`;
  }
  return config;
});

let refreshPromise: Promise<string | null> | null = null;

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    if (error.response?.status === 401 && !original?._retry) {
      original._retry = true;
      const tokens = getStoredTokens();
      if (!tokens?.refresh) {
        saveStoredTokens(null);
        return Promise.reject(error);
      }

      if (!refreshPromise) {
        refreshPromise = axios
          .post(`${API_BASE_URL}/auth/token/refresh/`, {
            refresh: tokens.refresh,
          })
          .then((res) => {
            const nextAccess = res.data.access as string;
            saveStoredTokens({ ...tokens, access: nextAccess });
            return nextAccess;
          })
          .catch(() => {
            saveStoredTokens(null);
            return null;
          })
          .finally(() => {
            refreshPromise = null;
          });
      }

      const newAccess = await refreshPromise;
      if (newAccess) {
        original.headers.Authorization = `Bearer ${newAccess}`;
        return api(original);
      }
    }
    return Promise.reject(error);
  }
);

export const wellbeingApi = {
  async login(username: string, password: string): Promise<StoredTokens> {
    const { data } = await api.post("/auth/login/", { username, password });
    const tokens: StoredTokens = {
      access: data.access,
      refresh: data.refresh,
      user: data.user,
    };
    saveStoredTokens(tokens);
    return tokens;
  },

  async register(payload: {
    username: string;
    email: string;
    password: string;
    first_name?: string;
    last_name?: string;
    daily_limit_mins?: number;
  }): Promise<StoredTokens> {
    const { data } = await api.post("/auth/register/", payload);
    const tokens: StoredTokens = {
      access: data.access,
      refresh: data.refresh,
      user: data.user,
    };
    saveStoredTokens(tokens);
    return tokens;
  },

  async getProfile(): Promise<UserProfile> {
    const { data } = await api.get("/profile/");
    return data;
  },

  async updateProfile(payload: Partial<UserProfile>): Promise<UserProfile> {
    const { data } = await api.patch("/profile/", payload);
    return data;
  },

  async getCategories(): Promise<AppCategory[]> {
    const { data } = await api.get("/categories/");
    return data;
  },

  async getDailyUsage(dateStr: string): Promise<DailyUsageResponse> {
    const { data } = await api.get("/usage/daily/", {
      params: { date: dateStr },
    });
    return data;
  },

  async getAnalyticsSummary(range: "7d" | "14d" | "30d"): Promise<AnalyticsSummaryResponse> {
    const { data } = await api.get("/analytics/summary/", {
      params: { range },
    });
    return data;
  },

  async getGoals(): Promise<Goal[]> {
    const { data } = await api.get("/goals/");
    return data;
  },

  async createGoal(payload: {
    app_category?: number | null;
    package_name?: string;
    title?: string;
    target_minutes: number;
    period: "daily" | "weekly";
  }): Promise<Goal> {
    const { data } = await api.post("/goals/", payload);
    return data;
  },

  async updateGoal(id: number, payload: Partial<Goal>): Promise<Goal> {
    const { data } = await api.patch(`/goals/${id}/`, payload);
    return data;
  },

  async deleteGoal(id: number): Promise<void> {
    await api.delete(`/goals/${id}/`);
  },

  async getDetoxSessions(): Promise<DetoxSession[]> {
    const { data } = await api.get("/detox/");
    return data;
  },

  async startDetoxSession(title: string, planned_minutes: number): Promise<DetoxSession> {
    const { data } = await api.post("/detox/", { title, planned_minutes });
    return data;
  },

  async updateDetoxSession(
    id: number,
    payload: Partial<DetoxSession>
  ): Promise<DetoxSession> {
    const { data } = await api.patch(`/detox/${id}/`, payload);
    return data;
  },

  async getProgress(): Promise<ProgressSummaryResponse> {
    const { data } = await api.get("/progress/");
    return data;
  },

  async getRuleEvaluations(dateStr?: string): Promise<RuleEvaluation[]> {
    const { data } = await api.get("/rules/", {
      params: dateStr ? { date: dateStr } : undefined,
    });
    return data;
  },

  async createRule(payload: {
    user?: number | null;
    title: string;
    rule_type: AppRule["rule_type"];
    package_name?: string;
    app_category?: number | null;
    max_minutes: number;
    enforcement: AppRule["enforcement"];
    is_active?: boolean;
  }): Promise<AppRule> {
    const { data } = await api.post("/rules/", payload);
    return data;
  },

  async updateRule(id: number, payload: Partial<AppRule>): Promise<AppRule> {
    const { data } = await api.patch(`/rules/${id}/`, payload);
    return data;
  },

  async deleteRule(id: number): Promise<void> {
    await api.delete(`/rules/${id}/`);
  },

  async getAdminUsersOverview(): Promise<AdminOverviewResponse> {
    const { data } = await api.get("/admin/users-overview/");
    return data;
  },

  async getAdminUserDetails(
    userId: number,
    range: "7d" | "14d" | "30d" = "7d"
  ): Promise<AdminUserDetailResponse> {
    const { data } = await api.get(`/admin/users/${userId}/details/`, {
      params: { range },
    });
    return data;
  },
};
