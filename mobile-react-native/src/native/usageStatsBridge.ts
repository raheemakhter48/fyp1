import { NativeModules, Platform } from 'react-native';
import type { NativeDailyUsagePayload } from '../types/wellbeing';

interface UsageStatsNativeInterface {
  hasUsageAccessPermission(): Promise<boolean>;
  openUsageAccessSettings(): Promise<boolean>;
  hasOverlayPermission(): Promise<boolean>;
  openOverlaySettings(): Promise<boolean>;
  syncRuleToNative(
    pkgName: string,
    maxMins: number,
    actualMins: number,
    isBlocked: boolean,
    parentPin: string
  ): Promise<boolean>;
  triggerAppLockActivity(pkgName: string, appName: string): Promise<boolean>;
  getDailyUsageStats(dateIso: string): Promise<NativeDailyUsagePayload>;
  getBatteryStats(): Promise<{
    battery_pct: number;
    is_charging: boolean;
    last_charged_text: string;
    since_last_charge_mins: number;
    was_full_charge: boolean;
  }>;
}

const nativeModule = NativeModules.UsageStatsModule as
  | UsageStatsNativeInterface
  | undefined;

export function isAndroidUsageTrackingSupported(): boolean {
  return Platform.OS === 'android' && Boolean(nativeModule);
}

export async function checkUsageAccessPermission(): Promise<boolean> {
  if (!isAndroidUsageTrackingSupported() || !nativeModule) {
    return false;
  }
  return nativeModule.hasUsageAccessPermission();
}

export async function openUsageAccessSettings(): Promise<boolean> {
  if (!isAndroidUsageTrackingSupported() || !nativeModule) {
    return false;
  }
  return nativeModule.openUsageAccessSettings();
}

export async function checkOverlayPermission(): Promise<boolean> {
  if (!isAndroidUsageTrackingSupported() || !nativeModule?.hasOverlayPermission) {
    return true;
  }
  return nativeModule.hasOverlayPermission();
}

export async function openOverlaySettings(): Promise<boolean> {
  if (!isAndroidUsageTrackingSupported() || !nativeModule?.openOverlaySettings) {
    return false;
  }
  return nativeModule.openOverlaySettings();
}

export async function syncRuleToNativeBridge(
  pkgName: string,
  maxMins: number,
  actualMins: number,
  isBlocked: boolean,
  parentPin = '1234'
): Promise<boolean> {
  if (!isAndroidUsageTrackingSupported() || !nativeModule?.syncRuleToNative) {
    return false;
  }
  return nativeModule.syncRuleToNative(pkgName, maxMins, actualMins, isBlocked, parentPin);
}

export async function triggerNativeAppLock(pkgName: string, appName: string): Promise<boolean> {
  if (!isAndroidUsageTrackingSupported() || !nativeModule?.triggerAppLockActivity) {
    return false;
  }
  return nativeModule.triggerAppLockActivity(pkgName, appName);
}

export async function fetchNativeDailyUsage(
  dateIso: string
): Promise<NativeDailyUsagePayload> {
  if (!isAndroidUsageTrackingSupported() || !nativeModule) {
    return {
      date: dateIso,
      device_unlocks: 0,
      records: [],
    };
  }
  return nativeModule.getDailyUsageStats(dateIso);
}

export async function fetchBatteryStats() {
  if (!isAndroidUsageTrackingSupported() || !nativeModule?.getBatteryStats) {
    return {
      battery_pct: 100,
      is_charging: false,
      last_charged_text: 'Not available',
      since_last_charge_mins: 0,
      was_full_charge: false,
    };
  }
  return nativeModule.getBatteryStats();
}
