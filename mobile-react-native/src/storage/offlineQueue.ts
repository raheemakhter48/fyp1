import AsyncStorage from '@react-native-async-storage/async-storage';
import type { QueuedUsageRecord, UsageRecord } from '../types/wellbeing';

const QUEUE_KEY = '@mindbalance/usage_queue_v1';
const LAST_SYNC_KEY = '@mindbalance/last_sync_at';

function buildSyncKey(date: string, packageName: string): string {
  return `${date}::${packageName}`;
}

export async function getAllQueuedRecords(): Promise<QueuedUsageRecord[]> {
  const raw = await AsyncStorage.getItem(QUEUE_KEY);
  if (!raw) return [];
  try {
    return JSON.parse(raw) as QueuedUsageRecord[];
  } catch {
    return [];
  }
}

export async function upsertLocalUsageRecords(
  records: UsageRecord[]
): Promise<QueuedUsageRecord[]> {
  const existing = await getAllQueuedRecords();
  const map = new Map<string, QueuedUsageRecord>();

  for (const item of existing) {
    map.set(item.sync_key, item);
  }

  const nowIso = new Date().toISOString();
  for (const rec of records) {
    const key = buildSyncKey(rec.date, rec.package_name);
    const prev = map.get(key);
    const changed =
      !prev ||
      prev.duration_seconds !== rec.duration_seconds ||
      prev.unlock_count !== rec.unlock_count;

    map.set(key, {
      ...rec,
      sync_key: key,
      synced: prev && !changed ? prev.synced : false,
      updated_at: nowIso,
    });
  }

  const next = Array.from(map.values());
  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(next));
  return next;
}

export async function getUnsyncedRecords(): Promise<QueuedUsageRecord[]> {
  const all = await getAllQueuedRecords();
  return all.filter((item) => !item.synced);
}

export async function markRecordsAsSynced(syncKeys: string[]): Promise<void> {
  if (syncKeys.length === 0) return;
  const keySet = new Set(syncKeys);
  const all = await getAllQueuedRecords();
  const updated = all.map((item) =>
    keySet.has(item.sync_key) ? { ...item, synced: true } : item
  );
  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(updated));
  await AsyncStorage.setItem(LAST_SYNC_KEY, new Date().toISOString());
}

export async function getLastSyncTimestamp(): Promise<string | null> {
  return AsyncStorage.getItem(LAST_SYNC_KEY);
}
