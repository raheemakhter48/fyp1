import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  checkUsageAccessPermission,
  openUsageAccessSettings,
} from '../native/usageStatsBridge';
import { collectAndSyncUsage, type SyncOutcome } from '../services/syncService';
import { getLastSyncTimestamp, getUnsyncedRecords } from '../storage/offlineQueue';
import { useTheme } from '../theme/ThemeContext';

interface SetupScreenProps {
  onBackToDashboard: () => void;
}

export function SetupScreen({ onBackToDashboard }: SetupScreenProps) {
  const { colors, isDark } = useTheme();
  const [hasPermission, setHasPermission] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const [syncNote, setSyncNote] = useState<string | null>(null);

  const checkStatus = async () => {
    const granted = await checkUsageAccessPermission();
    setHasPermission(granted);

    const [pending, ts] = await Promise.all([
      getUnsyncedRecords(),
      getLastSyncTimestamp(),
    ]);
    setPendingCount(pending.length);
    setLastSync(ts);
  };

  useEffect(() => {
    void checkStatus();
  }, []);

  const handleSyncNow = async () => {
    setSyncing(true);
    setSyncNote(null);
    try {
      const outcome: SyncOutcome = await collectAndSyncUsage();
      if (outcome.offline) {
        setSyncNote(`Offline: ${outcome.pendingCount} usage records queued.`);
      } else {
        setSyncNote(`Synced ${outcome.syncedCount} records to cloud.`);
      }
      await checkStatus();
    } catch {
      setSyncNote('Sync failed. Records remain queued.');
    } finally {
      setSyncing(false);
    }
  };

  const minutesAgoStr = lastSync
    ? `${Math.max(1, Math.round((Date.now() - new Date(lastSync).getTime()) / 60000))}m ago`
    : 'Never';

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      {/* Header */}
      <View style={styles.headerRow}>
        <TouchableOpacity style={styles.backBtn} onPress={onBackToDashboard} activeOpacity={0.7}>
          <Text style={[styles.backBtnText, { color: colors.textPrimary }]}>← Permissions & Sync</Text>
        </TouchableOpacity>
        <Text style={[styles.stepText, { color: colors.primaryTeal }]}>Step 2 of 2</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Card 1: Android Usage Access */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.cardTopRow}>
            <View style={[styles.iconCircle, { backgroundColor: '#e8f8ec' }]}>
              <Text style={styles.iconEmoji}>📊</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>Android Usage Access</Text>
              <Text style={[styles.cardBody, { color: colors.textSecondary }]}>
                DetoxPulse needs Usage Access to measure app durations and unlock counts locally on your device. We never read messages or personal content.
              </Text>
            </View>
          </View>

          <View style={[styles.statusBox, { backgroundColor: hasPermission ? '#e8f8ec' : '#fff4e5' }]}>
            <Text style={styles.infoIcon}>{hasPermission ? '✅' : 'ℹ️'}</Text>
            <Text style={[styles.statusBoxText, { color: hasPermission ? '#34c759' : '#ff9500' }]}>
              {hasPermission ? 'Status: Permission granted' : 'Status: Permission pending in Android Settings'}
            </Text>
          </View>

          {!hasPermission ? (
            <TouchableOpacity
              style={[styles.primaryBtn, { backgroundColor: colors.primaryTeal }]}
              onPress={() => void openUsageAccessSettings()}
              activeOpacity={0.8}
            >
              <Text style={styles.primaryBtnText}>⚙ Open Settings</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Card 2: Cloud Sync Status */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.cardHeaderBetween}>
            <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>Cloud Sync Status</Text>
            <View style={[styles.queuePill, { backgroundColor: '#fff4e5' }]}>
              <Text style={styles.queuePillText}>☁ Offline Queue ({pendingCount})</Text>
            </View>
          </View>

          <Text style={[styles.cardBody, { color: colors.textSecondary, marginBottom: 14 }]}>
            Daily summaries and goal streaks are queued locally when offline and encrypted when synced to your student profile.
          </Text>

          <View style={styles.statsTwoCol}>
            <View style={[styles.statTile, { backgroundColor: isDark ? '#0f172a' : '#f8fafc' }]}>
              <Text style={[styles.statLabel, { color: colors.textSecondary }]}>Last Synced</Text>
              <Text style={[styles.statVal, { color: colors.textPrimary }]}>{minutesAgoStr}</Text>
            </View>

            <View style={[styles.statTile, { backgroundColor: isDark ? '#0f172a' : '#f8fafc' }]}>
              <Text style={[styles.statLabel, { color: colors.textSecondary }]}>Pending Events</Text>
              <Text style={[styles.statVal, { color: colors.textPrimary }]}>{pendingCount} logs</Text>
            </View>
          </View>

          {syncNote ? <Text style={[styles.noteText, { color: colors.accentGreen }]}>{syncNote}</Text> : null}

          <TouchableOpacity
            style={[styles.outlineBtn, { borderColor: colors.primaryTeal }]}
            onPress={handleSyncNow}
            disabled={syncing}
            activeOpacity={0.8}
          >
            {syncing ? (
              <ActivityIndicator color={colors.primaryTeal} size="small" />
            ) : (
              <Text style={[styles.outlineBtnText, { color: colors.primaryTeal }]}>🔄 Sync Now</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Bottom CTA Button */}
        <TouchableOpacity
          style={[styles.homeDashboardBtn, { backgroundColor: colors.primaryViolet }]}
          onPress={onBackToDashboard}
          activeOpacity={0.8}
        >
          <Text style={styles.homeDashboardBtnText}>Go to Home Dashboard</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 10,
  },
  backBtn: {},
  backBtnText: { fontSize: 18, fontWeight: '900', letterSpacing: -0.5 },
  stepText: { fontSize: 12, fontWeight: '800' },
  scrollContent: { paddingHorizontal: 18, paddingVertical: 10, paddingBottom: 32 },
  card: {
    borderRadius: 22,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 12,
    elevation: 2,
  },
  cardTopRow: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  iconCircle: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  iconEmoji: { fontSize: 20 },
  cardTitle: { fontSize: 16, fontWeight: '800' },
  cardBody: { fontSize: 13, lineHeight: 18, marginTop: 4 },
  statusBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 14,
    marginVertical: 10,
  },
  infoIcon: { fontSize: 14 },
  statusBoxText: { fontSize: 12, fontWeight: '800' },
  primaryBtn: {
    borderRadius: 16,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 6,
  },
  primaryBtnText: { color: '#ffffff', fontWeight: '800', fontSize: 14 },
  cardHeaderBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  queuePill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  queuePillText: { color: '#e67e22', fontWeight: '800', fontSize: 11 },
  statsTwoCol: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  statTile: { flex: 1, borderRadius: 16, padding: 14 },
  statLabel: { fontSize: 11, fontWeight: '700', marginBottom: 2 },
  statVal: { fontSize: 16, fontWeight: '900' },
  noteText: { fontSize: 12, fontWeight: '800', textAlign: 'center', marginBottom: 8 },
  outlineBtn: {
    borderRadius: 16,
    paddingVertical: 13,
    alignItems: 'center',
    borderWidth: 2,
  },
  outlineBtnText: { fontWeight: '800', fontSize: 14 },
  homeDashboardBtn: {
    borderRadius: 18,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 10,
  },
  homeDashboardBtnText: { color: '#ffffff', fontWeight: '900', fontSize: 15 },
});
