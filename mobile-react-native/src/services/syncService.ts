import NetInfo from '@react-native-community/netinfo';
import { mobileApi } from '../api/wellbeingApi';
import {
  checkUsageAccessPermission,
  fetchNativeDailyUsage,
} from '../native/usageStatsBridge';
import {
  getUnsyncedRecords,
  markRecordsAsSynced,
  upsertLocalUsageRecords,
} from '../storage/offlineQueue';
import type { UsageRecord } from '../types/wellbeing';

export interface SyncOutcome {
  collectedCount: number;
  pendingCount: number;
  syncedCount: number;
  offline: boolean;
  permissionGranted: boolean;
}

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Offline-first sync pipeline:
 * 1. Read today's foreground usage from Android UsageStatsManager bridge (if permitted).
 * 2. Persist records into local AsyncStorage queue (marked unsynced if new/changed).
 * 3. If online, POST unsynced batch to /api/usage/sync/ and mark them synced.
 */
export async function collectAndSyncUsage(
  extraRecords: UsageRecord[] = []
): Promise<SyncOutcome> {
  const permissionGranted = await checkUsageAccessPermission();
  let collected: UsageRecord[] = [...extraRecords];

  if (permissionGranted) {
    const nativePayload = await fetchNativeDailyUsage(getTodayIso());
    collected = [...collected, ...nativePayload.records];
  }

  if (collected.length > 0) {
    await upsertLocalUsageRecords(collected);
  }

  const pending = await getUnsyncedRecords();
  if (pending.length === 0) {
    return {
      collectedCount: collected.length,
      pendingCount: 0,
      syncedCount: 0,
      offline: false,
      permissionGranted,
    };
  }

  const netState = await NetInfo.fetch();
  if (!netState.isConnected) {
    return {
      collectedCount: collected.length,
      pendingCount: pending.length,
      syncedCount: 0,
      offline: true,
      permissionGranted,
    };
  }

  const batchPayload: UsageRecord[] = pending.map((item) => ({
    package_name: item.package_name,
    app_name: item.app_name,
    date: item.date,
    duration_seconds: item.duration_seconds,
    unlock_count: item.unlock_count,
    category: item.category,
  }));

  const result = await mobileApi.syncUsageBatch(batchPayload);
  await markRecordsAsSynced(pending.map((item) => item.sync_key));

  return {
    collectedCount: collected.length,
    pendingCount: 0,
    syncedCount: result.synced_count,
    offline: false,
    permissionGranted,
  };
}
