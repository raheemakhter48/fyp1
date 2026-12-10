import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { mobileApi } from '../api/wellbeingApi';
import { ParentalLockModal } from '../components/ParentalLockModal';
import {
  checkUsageAccessPermission,
  fetchBatteryStats,
  fetchNativeDailyUsage,
  isAndroidUsageTrackingSupported,
  openUsageAccessSettings,
} from '../native/usageStatsBridge';
import {
  collectAndSyncUsage,
  getTodayIso,
  type SyncOutcome,
} from '../services/syncService';
import {
  getAllQueuedRecords,
  getLastSyncTimestamp,
  getUnsyncedRecords,
} from '../storage/offlineQueue';
import { getGrantedExtensions } from '../storage/parentPinStorage';
import { useTheme } from '../theme/ThemeContext';
import type { QueuedUsageRecord } from '../types/wellbeing';
import { getAppBrand } from '../utils/appIcons';

export function DashboardScreen({ refreshTrigger = 0 }: { refreshTrigger?: number }) {
  const { colors, isDark } = useTheme();
  const [hasPermission, setHasPermission] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const [localRecords, setLocalRecords] = useState<QueuedUsageRecord[]>([]);
  const [syncNote, setSyncNote] = useState<string | null>(null);
  const [dailyLimitMins, setDailyLimitMins] = useState(180);
  const [extensions, setExtensions] = useState<Record<string, number>>({});
  const [ruleLimitsMap, setRuleLimitsMap] = useState<Record<string, number>>({});
  const [deviceUnlocks, setDeviceUnlocks] = useState<number | null>(null);
  const [batteryStats, setBatteryStats] = useState<{
    battery_pct: number;
    is_charging: boolean;
    last_charged_text: string;
    since_last_charge_mins: number;
    was_full_charge: boolean;
  } | null>(null);
  const [serverCategories, setServerCategories] = useState<
    Array<{ name: string; duration_minutes: number; percentage: number; color: string }>
  >([]);

  // Lock Modal State
  const [lockModalTarget, setLockModalTarget] = useState<{
    appName: string;
    packageName: string;
    usedMins: number;
    limitMins: number;
  } | null>(null);

  const loadLocalState = useCallback(async () => {
    const granted = await checkUsageAccessPermission();
    setHasPermission(granted);

    const today = getTodayIso();
    const [all, pending, ts, exts, storedLimit, rawLocalRules] = await Promise.all([
      getAllQueuedRecords(),
      getUnsyncedRecords(),
      getLastSyncTimestamp(),
      getGrantedExtensions(),
      AsyncStorage.getItem('@mindbalance/daily_limit_mins'),
      AsyncStorage.getItem('@mindbalance/local_rules'),
    ]);
    const nextRuleMap: Record<string, number> = {};
    if (rawLocalRules) {
      try {
        for (const r of JSON.parse(rawLocalRules)) {
          if (r.package_name && r.enforcement === 'block' && r.max_minutes > 0) {
            nextRuleMap[r.package_name] = r.max_minutes;
          }
        }
      } catch {
        // Ignore
      }
    }
    setRuleLimitsMap(nextRuleMap);
    if (storedLimit && Number(storedLimit) > 0) {
      setDailyLimitMins(Number(storedLimit));
    }
    const filtered = all
      .filter((r) => r.date === today)
      .sort((a, b) => b.duration_seconds - a.duration_seconds);

    setLocalRecords(filtered);
    setPendingCount(pending.length);
    setLastSync(ts);
    setExtensions(exts);

    try {
      const bat = await fetchBatteryStats();
      setBatteryStats(bat);
    } catch {
      // Ignore
    }

    if (granted) {
      try {
        const nativeData = await fetchNativeDailyUsage(today);
        setDeviceUnlocks(nativeData.device_unlocks);
        if (nativeData.records.length > 0) {
          const liveList = nativeData.records
            .map((r) => ({
              ...r,
              sync_key: `${r.package_name}_${r.date}`,
              synced: false,
              updated_at: new Date().toISOString(),
            }))
            .sort((a, b) => b.duration_seconds - a.duration_seconds);
          setLocalRecords(liveList);
        }
      } catch {
        // Ignore
      }
    }

    try {
      const serverDaily = await mobileApi.getDailyUsage(today);
      if (serverDaily?.daily_limit_mins) {
        setDailyLimitMins(serverDaily.daily_limit_mins);
        await AsyncStorage.setItem('@mindbalance/daily_limit_mins', String(serverDaily.daily_limit_mins));
      }
      if (Array.isArray(serverDaily?.categories)) {
        setServerCategories(serverDaily.categories);
      }
    } catch {
      return;
    }
  }, []);

  useEffect(() => {
    void loadLocalState();
  }, [loadLocalState, refreshTrigger]);

  // Real-time auto-sync when app comes to foreground and every 15 seconds while active
  useEffect(() => {
    const syncNow = async () => {
      try {
        await collectAndSyncUsage();
        await loadLocalState();
      } catch {
        // Ignore transient offline errors
      }
    };
    void syncNow();

    const timer = setInterval(() => {
      void syncNow();
    }, 15000);

    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void syncNow();
      }
    });

    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [loadLocalState]);

  const handleSync = async () => {
    setSyncing(true);
    setSyncNote(null);
    try {
      const outcome: SyncOutcome = await collectAndSyncUsage();
      if (outcome.offline) {
        setSyncNote(`Offline: ${outcome.pendingCount} records queued.`);
      } else {
        setSyncNote(`Synced ${outcome.syncedCount} records.`);
      }
      await loadLocalState();
    } catch {
      setSyncNote('Sync failed. Records remain queued.');
    } finally {
      setSyncing(false);
    }
  };

  const totalMinutes = Math.round(
    localRecords.reduce((acc, r) => acc + r.duration_seconds, 0) / 60
  );
  const totalUnlocks = localRecords.reduce((acc, r) => acc + r.unlock_count, 0);
  const displayMins = totalMinutes;
  const displayUnlocks = deviceUnlocks !== null ? deviceUnlocks : totalUnlocks;
  const progressPct = Math.min(
    100,
    Math.round((displayMins / Math.max(1, dailyLimitMins)) * 100)
  );

  const totalHoursStr = `${Math.floor(displayMins / 60)}h  ${displayMins % 60}m`;
  const leftMins = Math.max(0, dailyLimitMins - displayMins);

  const appsList = localRecords;

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: colors.bg }]}
      contentContainerStyle={styles.contentContainer}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl refreshing={syncing} onRefresh={handleSync} tintColor={colors.primaryTeal} />
      }
    >
      {/* Usage Permission Banner */}
      {!hasPermission && isAndroidUsageTrackingSupported() ? (
        <View style={[styles.warnBanner, { backgroundColor: isDark ? '#1e293b' : '#fff4e5' }]}>
          <Text style={[styles.bannerTitle, { color: colors.textPrimary }]}>Android Usage Access Pending</Text>
          <Text style={[styles.bannerBody, { color: colors.textSecondary }]}>
            Grant Usage Access permission so DetoxPulse can track actual phone app duration & unlocks.
          </Text>
          <TouchableOpacity
            style={styles.openSettingsBtn}
            onPress={() => void openUsageAccessSettings()}
            activeOpacity={0.8}
          >
            <Text style={styles.openSettingsBtnText}>Open Settings</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {/* Daily Screen Limit Alert / Warning Banner */}
      {displayMins >= dailyLimitMins ? (
        <View
          style={[
            styles.warnBanner,
            {
              backgroundColor: isDark ? 'rgba(239,68,68,0.18)' : '#fef2f2',
              borderLeftWidth: 4,
              borderLeftColor: '#dc2626',
            },
          ]}
        >
          <Text style={[styles.bannerTitle, { color: '#dc2626' }]}>
            🚨 Daily Screen Limit Exceeded!
          </Text>
          <Text style={[styles.bannerBody, { color: colors.textPrimary }]}>
            You have used {displayMins}m today against your {dailyLimitMins}m Daily Limit ({displayMins - dailyLimitMins}m over limit).
          </Text>
        </View>
      ) : progressPct >= 80 ? (
        <View
          style={[
            styles.warnBanner,
            {
              backgroundColor: isDark ? 'rgba(245,158,11,0.18)' : '#fffbeb',
              borderLeftWidth: 4,
              borderLeftColor: '#d97706',
            },
          ]}
        >
          <Text style={[styles.bannerTitle, { color: '#d97706' }]}>
            ⚠️ Approaching Daily Screen Limit ({progressPct}%)
          </Text>
          <Text style={[styles.bannerBody, { color: colors.textPrimary }]}>
            Only {leftMins}m remaining out of your {dailyLimitMins}m Daily Total Screen Limit.
          </Text>
        </View>
      ) : null}

      {/* Hero Card: Total Screen Time Today + Ring Gauge */}
      <View style={[styles.appleCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.heroRowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.heroLabel, { color: colors.textSecondary }]}>Total Screen Time Today</Text>
            <Text style={[styles.heroBigText, { color: displayMins >= dailyLimitMins ? '#dc2626' : colors.textPrimary }]}>{totalHoursStr}</Text>
            <Text style={[styles.heroGoalText, { color: displayMins >= dailyLimitMins ? '#dc2626' : colors.textSecondary }]}>
              Daily Limit: {dailyLimitMins}m ({Math.floor(dailyLimitMins / 60)}h {dailyLimitMins % 60}m) •{' '}
              {displayMins >= dailyLimitMins
                ? `${displayMins - dailyLimitMins}m over`
                : `${leftMins}m left`}
            </Text>
            <View style={[styles.unlocksPill, { backgroundColor: isDark ? 'rgba(91,77,245,0.15)' : '#eeeeff' }]}>
              <Text style={[styles.unlocksText, { color: colors.primaryViolet }]}>
                🔓 {displayUnlocks} unlocks
              </Text>
            </View>
          </View>

          {/* Progress Ring Indicator */}
          <View style={styles.ringOuterCircle}>
            <Text style={[styles.ringPctText, { color: colors.textPrimary }]}>{progressPct}%</Text>
          </View>
        </View>
      </View>

      {/* Battery & Charging Card */}
      {batteryStats ? (
        <View style={[styles.appleCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.cardHeaderBetween}>
            <Text style={[styles.cardHeading, { color: colors.textPrimary }]}>
              {batteryStats.is_charging ? '⚡ Battery & Charging' : '🔋 Battery & Runtime'}
            </Text>
            <Text style={[styles.cardHeaderSub, { color: colors.primaryTeal }]}>
              {batteryStats.battery_pct}% {batteryStats.is_charging ? 'Charging' : 'Active'}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
            <View style={{ flex: 1, backgroundColor: isDark ? '#0f172a' : '#f8fafc', padding: 10, borderRadius: 10 }}>
              <Text style={{ fontSize: 11, color: colors.textSecondary, fontWeight: '600' }}>Last Charged</Text>
              <Text style={{ fontSize: 14, color: colors.textPrimary, fontWeight: '700', marginTop: 2 }}>
                {batteryStats.last_charged_text}
              </Text>
            </View>
            <View style={{ flex: 1, backgroundColor: isDark ? '#0f172a' : '#f8fafc', padding: 10, borderRadius: 10 }}>
              <Text style={{ fontSize: 11, color: colors.textSecondary, fontWeight: '600' }}>
                {batteryStats.was_full_charge ? 'Since 100% Charge' : 'Since Last Charge'}
              </Text>
              <Text style={{ fontSize: 14, color: colors.textPrimary, fontWeight: '700', marginTop: 2 }}>
                {Math.floor(batteryStats.since_last_charge_mins / 60)}h {batteryStats.since_last_charge_mins % 60}m
              </Text>
            </View>
          </View>
        </View>
      ) : null}

      {/* Category Breakdown Card (Real-time from usage data) */}
      <View style={[styles.appleCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.cardHeaderBetween}>
          <Text style={[styles.cardHeading, { color: colors.textPrimary }]}>Category Breakdown</Text>
          <Text style={[styles.cardHeaderSub, { color: colors.textSecondary }]}>{displayMins}m total</Text>
        </View>

        {serverCategories.length > 0 ? (
          serverCategories.slice(0, 4).map((cat) => (
            <View key={cat.name} style={styles.catRow}>
              <View style={styles.catHeaderBetween}>
                <Text style={[styles.catName, { color: colors.textPrimary }]}>{cat.name}</Text>
                <Text style={[styles.catVal, { color: cat.color || colors.primaryTeal }]}>
                  {Math.round(cat.duration_minutes)}m ({Math.round(cat.percentage)}%)
                </Text>
              </View>
              <View style={[styles.catTrack, { backgroundColor: isDark ? '#0f172a' : '#f2f4f7' }]}>
                <View
                  style={[
                    styles.catFill,
                    {
                      width: `${Math.min(100, Math.round(cat.percentage))}%`,
                      backgroundColor: cat.color || colors.primaryTeal,
                    },
                  ]}
                />
              </View>
            </View>
          ))
        ) : (
          <Text style={[styles.cardHeaderSub, { color: colors.textSecondary }]}>
            Syncing real-time category usage...
          </Text>
        )}
      </View>

      {/* Tracked Applications / Top Apps Card */}
      <View style={[styles.appleCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.cardHeaderBetween}>
          <Text style={[styles.cardHeading, { color: colors.textPrimary }]}>Tracked Applications</Text>
          <Text style={[styles.cardHeaderSub, { color: colors.primaryTeal }]}>{appsList.length} Apps</Text>
        </View>

        {appsList.map((item: any) => {
          const mins = Math.round(item.duration_seconds / 60);
          const brand = getAppBrand(item.package_name, item.app_name);
          const extra = extensions[item.package_name] || 0;
          const configuredLimit = ruleLimitsMap[item.package_name];
          const effectiveLimit = configuredLimit ? configuredLimit + extra : 0;
          const isLocked = configuredLimit ? mins >= effectiveLimit : false;

          return (
            <TouchableOpacity
              key={item.sync_key || item.package_name}
              style={[styles.topAppRow, { borderBottomColor: colors.border }]}
              onPress={() => {
                setLockModalTarget({
                  appName: item.app_name,
                  packageName: item.package_name,
                  usedMins: mins,
                  limitMins: effectiveLimit,
                });
              }}
              activeOpacity={0.7}
            >
              <View style={[styles.appIconCircle, { backgroundColor: brand.bg }]}>
                <Text style={[styles.appEmojiIcon, { color: brand.color }]}>{brand.symbol}</Text>
              </View>

              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={[styles.appNameText, { color: colors.textPrimary }]} numberOfLines={1}>
                  {item.app_name}
                </Text>
                <Text style={[styles.appPkgText, { color: colors.textSecondary }]} numberOfLines={1}>
                  {item.package_name}
                </Text>
              </View>

              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[styles.appTimeText, { color: colors.primaryTeal }]}>{mins}m</Text>
                <Text style={[styles.appLeftText, { color: isLocked ? colors.accentCoral : colors.textSecondary }]}>
                  {isLocked ? '🔒 LOCKED' : `${item.unlock_count || 1} opens`}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Tip Card (Dynamic based on real usage) */}
      <View style={[styles.tipCardBox, { backgroundColor: isDark ? 'rgba(91,77,245,0.15)' : '#eeeeff', borderColor: colors.border }]}>
        <View style={styles.tipHeaderRow}>
          <Text style={styles.tipBulbIcon}>💡</Text>
          <Text style={[styles.tipTitleText, { color: colors.textPrimary }]}>Real-Time Well-Being Insight</Text>
        </View>
        <Text style={[styles.tipBodyText, { color: colors.textSecondary }]}>
          {displayMins >= dailyLimitMins
            ? `You are ${displayMins - dailyLimitMins}m over your ${dailyLimitMins}m daily limit. Take a 25m Focus Detox break.`
            : appsList.length > 0
              ? `Most used today: ${appsList[0].app_name} (${Math.round(appsList[0].duration_seconds / 60)}m). You have ${leftMins}m left in today's budget.`
              : `No usage logged yet today. Grant Usage Access to start real-time tracking.`}
        </Text>
      </View>

      {/* Lock Overlay Modal */}
      {lockModalTarget ? (
        <ParentalLockModal
          visible={!!lockModalTarget}
          appName={lockModalTarget.appName}
          packageName={lockModalTarget.packageName}
          usedMins={lockModalTarget.usedMins}
          limitMins={lockModalTarget.limitMins}
          onClose={() => setLockModalTarget(null)}
          onUnlocked={() => {
            setLockModalTarget(null);
            void loadLocalState();
          }}
        />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  contentContainer: { paddingHorizontal: 18, paddingVertical: 14, paddingBottom: 110 },
  appleCard: {
    borderRadius: 24,
    padding: 20,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 12,
    elevation: 2,
    borderWidth: 1,
  },
  warnBanner: {
    borderRadius: 18,
    padding: 16,
    marginBottom: 16,
  },
  bannerTitle: { fontWeight: '800', fontSize: 14 },
  bannerBody: { fontSize: 13, marginTop: 4, lineHeight: 18 },
  openSettingsBtn: {
    backgroundColor: '#0d786a',
    borderRadius: 16,
    paddingVertical: 8,
    paddingHorizontal: 14,
    marginTop: 10,
    alignSelf: 'flex-start',
  },
  openSettingsBtnText: { color: '#ffffff', fontWeight: '800', fontSize: 12 },
  heroRowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroLabel: { fontSize: 12, fontWeight: '700', marginBottom: 4 },
  heroBigText: { fontSize: 36, fontWeight: '900', letterSpacing: -1 },
  heroGoalText: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  unlocksPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    marginTop: 10,
    alignSelf: 'flex-start',
  },
  unlocksText: { fontSize: 11, fontWeight: '800' },
  ringOuterCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 7,
    borderColor: '#0d786a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringPctText: { fontSize: 18, fontWeight: '900' },
  cardHeaderBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  cardHeading: { fontSize: 17, fontWeight: '800', letterSpacing: -0.4 },
  cardHeaderSub: { fontSize: 12, fontWeight: '600' },
  catRow: { marginBottom: 14 },
  catHeaderBetween: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  catName: { fontSize: 13, fontWeight: '700' },
  catVal: { fontSize: 12, fontWeight: '800' },
  catTrack: { height: 8, borderRadius: 999, overflow: 'hidden' },
  catFill: { height: '100%', borderRadius: 999 },
  topAppRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 12,
  },
  appIconCircle: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  appEmojiIcon: { fontSize: 18, fontWeight: '900' },
  appNameText: { fontSize: 15, fontWeight: '800' },
  appPkgText: { fontSize: 11, marginTop: 2 },
  appTimeText: { fontSize: 14, fontWeight: '800' },
  appLeftText: { fontSize: 11, fontWeight: '700', marginTop: 2 },
  tipCardBox: {
    borderRadius: 20,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1,
  },
  tipHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  tipBulbIcon: { fontSize: 18 },
  tipTitleText: { fontSize: 15, fontWeight: '800' },
  tipBodyText: { fontSize: 13, lineHeight: 18, fontWeight: '500' },
});
