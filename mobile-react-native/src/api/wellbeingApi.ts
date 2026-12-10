import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { Platform } from 'react-native';
import type {
  AnalyticsSummary,
  GoalItem,
  UsageRecord,
} from '../types/wellbeing';

const DEFAULT_BASE_URL = 'http://137.23.40.141/api';

const TOKEN_KEY = '@mindbalance/auth_tokens';

export interface AuthTokens {
  access: string;
  refresh: string;
  user?: {
    id: number;
    username: string;
    email: string;
    first_name: string;
    daily_limit_mins: number;
    is_staff?: boolean;
  };
}

export async function getStoredAuth(): Promise<AuthTokens | null> {
  const raw = await AsyncStorage.getItem(TOKEN_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthTokens;
  } catch {
    return null;
  }
}

export async function saveStoredAuth(tokens: AuthTokens | null): Promise<void> {
  if (!tokens) {
    await AsyncStorage.removeItem(TOKEN_KEY);
  } else {
    await AsyncStorage.setItem(TOKEN_KEY, JSON.stringify(tokens));
  }
}

export const mobileHttp = axios.create({
  baseURL: DEFAULT_BASE_URL,
  timeout: 12000,
  headers: { 'Content-Type': 'application/json' },
});

mobileHttp.interceptors.request.use(async (config) => {
  const auth = await getStoredAuth();
  if (auth?.access) {
    config.headers.Authorization = `Bearer ${auth.access}`;
  }
  return config;
});

mobileHttp.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    if (error.response?.status === 401 && !original?._retry) {
      original._retry = true;
      const auth = await getStoredAuth();
      if (!auth?.refresh) {
        await saveStoredAuth(null);
        return Promise.reject(error);
      }
      try {
        const refreshRes = await axios.post(
          `${DEFAULT_BASE_URL}/auth/token/refresh/`,
          { refresh: auth.refresh }
        );
        const nextAuth: AuthTokens = {
          ...auth,
          access: refreshRes.data.access,
        };
        await saveStoredAuth(nextAuth);
        original.headers.Authorization = `Bearer ${nextAuth.access}`;
        return mobileHttp(original);
      } catch {
        await saveStoredAuth(null);
      }
    }
    return Promise.reject(error);
  }
);

export const mobileApi = {
  async login(username: string, password: string): Promise<AuthTokens> {
    const { data } = await mobileHttp.post('/auth/login/', {
      username,
      password,
    });
    const tokens: AuthTokens = {
      access: data.access,
      refresh: data.refresh,
      user: data.user,
    };
    await saveStoredAuth(tokens);
    return tokens;
  },

  async register(
    username: string,
    email: string,
    password: string,
    daily_limit_mins = 180,
    first_name = ''
  ): Promise<AuthTokens> {
    const { data } = await mobileHttp.post('/auth/register/', {
      username,
      email,
      password,
      daily_limit_mins,
      first_name,
    });
    const tokens: AuthTokens = {
      access: data.access,
      refresh: data.refresh,
      user: data.user,
    };
    await saveStoredAuth(tokens);
    return tokens;
  },

  async syncUsageBatch(records: UsageRecord[]): Promise<{
    synced_count: number;
    created_count: number;
    updated_count: number;
  }> {
    const { data } = await mobileHttp.post('/usage/sync/', { records });
    return data;
  },

  async getDailyUsage(dateIso: string) {
    const { data } = await mobileHttp.get('/usage/daily/', {
      params: { date: dateIso },
    });
    return data;
  },

  async getGoals(): Promise<GoalItem[]> {
    const { data } = await mobileHttp.get('/goals/');
    return data;
  },

  async createGoal(payload: {
    title: string;
    package_name?: string;
    target_minutes: number;
    period: 'daily' | 'weekly';
  }): Promise<GoalItem> {
    const { data } = await mobileHttp.post('/goals/', payload);
    return data;
  },

  async getAnalyticsSummary(range: '7d' | '14d' | '30d' = '7d'): Promise<AnalyticsSummary> {
    const { data } = await mobileHttp.get('/analytics/summary/', {
      params: { range },
    });
    return data;
  },

  async startDetox(title: string, planned_minutes: number) {
    const { data } = await mobileHttp.post('/detox/', {
      title,
      planned_minutes,
    });
    return data;
  },

  async completeDetox(id: number, status: 'completed' | 'cancelled') {
    const { data } = await mobileHttp.patch(`/detox/${id}/`, { status });
    return data;
  },

  async getActiveRules(): Promise<
    Array<{
      id: number;
      title: string;
      rule_type: string;
      package_name: string;
      category_name: string | null;
      max_minutes: number;
      enforcement: 'warn' | 'block' | 'track';
      actual_minutes: number;
      exceeded_by_minutes: number;
      status: 'compliant' | 'warning' | 'violated';
    }>
  > {
    const { data } = await mobileHttp.get('/rules/');
    return data;
  },

  async createRule(payload: {
    title: string;
    rule_type: string;
    package_name?: string;
    max_minutes: number;
    enforcement: 'warn' | 'block' | 'track';
    is_active?: boolean;
  }) {
    const { data } = await mobileHttp.post('/rules/', payload);
    return data;
  },

  async getProfile(): Promise<{
    username: string;
    email: string;
    first_name: string;
    last_name: string;
    daily_limit_mins: number;
    quiet_start_time: string;
    quiet_end_time: string;
    notifications_enabled: boolean;
    focus_reminder_interval_mins: number;
  }> {
    const { data } = await mobileHttp.get('/profile/');
    return data;
  },

  async updateProfile(payload: {
    first_name?: string;
    last_name?: string;
    daily_limit_mins?: number;
    notifications_enabled?: boolean;
    focus_reminder_interval_mins?: number;
  }) {
    const { data } = await mobileHttp.patch('/profile/', payload);
    return data;
  },

  async getProgress(): Promise<{
    current_streak: number;
    longest_streak: number;
    earned_achievements: Array<{ id: number; achievement: { name: string; description: string } }>;
  }> {
    const { data } = await mobileHttp.get('/progress/');
    return data;
  },
};
