import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { mobileApi } from '../api/wellbeingApi';
import { syncRuleToNativeBridge } from '../native/usageStatsBridge';
import { getParentPin } from '../storage/parentPinStorage';
import { useTheme } from '../theme/ThemeContext';
import type { GoalItem } from '../types/wellbeing';
import { getAppBrand } from '../utils/appIcons';

const LOCAL_RULES_KEY = '@mindbalance/local_rules';
const DAILY_LIMIT_STORAGE_KEY = '@mindbalance/daily_limit_mins';

const PRESET_APPS = [
  { name: 'Instagram', pkg: 'com.instagram.android', symbol: '📷' },
  { name: 'Snapchat', pkg: 'com.snapchat.android', symbol: '👻' },
  { name: 'WhatsApp', pkg: 'com.whatsapp', symbol: '💬' },
  { name: 'Facebook', pkg: 'com.facebook.katana', symbol: '👤' },
  { name: 'YouTube', pkg: 'com.google.android.youtube', symbol: '▶' },
  { name: 'TikTok', pkg: 'com.zhiliaoapp.musically', symbol: '🎵' },
  { name: 'Chrome', pkg: 'com.android.chrome', symbol: '🌐' },
];

export function GoalsScreen() {
  const { colors, isDark } = useTheme();
  const [goals, setGoals] = useState<GoalItem[]>([]);
  const [rulesList, setRulesList] = useState<any[]>([]);

  // Daily Total Screen Limit State
  const [dailyTotalLimit, setDailyTotalLimit] = useState('180');
  const [customDailyInput, setCustomDailyInput] = useState('180');

  // Configurator state
  const [selectedApp, setSelectedApp] = useState(PRESET_APPS[0]);
  const [customAppName, setCustomAppName] = useState('');
  const [targetMins, setTargetMins] = useState('10');
  const [enforcement, setEnforcement] = useState<'block' | 'warn'>('block');
  const [note, setNote] = useState<string | null>(null);

  const getStoredLocalRules = async (): Promise<any[]> => {
    const raw = await AsyncStorage.getItem(LOCAL_RULES_KEY);
    if (!raw) return [];
    try {
      return JSON.parse(raw);
    } catch {
      return [];
    }
  };

  const loadData = async () => {
    const [localRules, storedLimit] = await Promise.all([
      getStoredLocalRules(),
      AsyncStorage.getItem(DAILY_LIMIT_STORAGE_KEY),
    ]);
    if (storedLimit) {
      setDailyTotalLimit(storedLimit);
    }
    try {
      const [gList, rList, profile] = await Promise.all([
        mobileApi.getGoals(),
        mobileApi.getActiveRules(),
        mobileApi.getProfile(),
      ]);
      setGoals(gList);
      if (profile?.daily_limit_mins) {
        const limitStr = String(profile.daily_limit_mins);
        setDailyTotalLimit(limitStr);
        setCustomDailyInput(limitStr);
        await AsyncStorage.setItem(DAILY_LIMIT_STORAGE_KEY, limitStr);
      }

      const mergedMap = new Map<string, any>();
      for (const r of [...localRules, ...rList]) {
        const key = r.package_name || r.title;
        mergedMap.set(key, r);
      }
      setRulesList(Array.from(mergedMap.values()));
    } catch {
      setRulesList(localRules);
    }
  };

  const handleSelectDailyLimit = async (val: string) => {
    const cleanMins = Math.min(1440, Math.max(1, Number(val) || 180));
    const cleanStr = String(cleanMins);
    setDailyTotalLimit(cleanStr);
    setCustomDailyInput(cleanStr);
    await AsyncStorage.setItem(DAILY_LIMIT_STORAGE_KEY, cleanStr);
    try {
      await mobileApi.updateProfile({ daily_limit_mins: cleanMins });
      setNote(`Daily Total Screen Limit updated to ${cleanStr}m!`);
    } catch {
      setNote(`Daily Total Screen Limit set to ${cleanStr}m locally!`);
    }
    setTimeout(() => setNote(null), 3000);
  };

  useEffect(() => {
    void loadData();
  }, []);

  const resolvePackageName = (customInput: string, fallbackPkg: string): string => {
    const clean = customInput.trim().toLowerCase();
    if (!clean) return fallbackPkg;
    if (clean.includes('.')) return clean;
    const known: Record<string, string> = {
      instagram: 'com.instagram.android',
      snapchat: 'com.snapchat.android',
      whatsapp: 'com.whatsapp',
      facebook: 'com.facebook.katana',
      youtube: 'com.google.android.youtube',
      tiktok: 'com.zhiliaoapp.musically',
      chrome: 'com.android.chrome',
      roblox: 'com.roblox.client',
      minecraft: 'com.mojang.minecraftpe',
      pubg: 'com.tencent.ig',
    };
    return known[clean] || fallbackPkg;
  };

  const handleCreateRule = async () => {
    const mins = Math.max(1, Number(targetMins) || 10);
    const appName = customAppName.trim() || selectedApp.name;
    const pkgName = resolvePackageName(customAppName, selectedApp.pkg);

    const newRuleObj = {
      id: Date.now(),
      title: appName,
      rule_type: 'app_limit',
      package_name: pkgName,
      max_minutes: mins,
      enforcement: enforcement,
      is_active: true,
      actual_minutes: 0,
      status: 'compliant',
    };

    // Save locally
    const existing = await getStoredLocalRules();
    const updated = [newRuleObj, ...existing.filter((r) => r.package_name !== pkgName)];
    await AsyncStorage.setItem(LOCAL_RULES_KEY, JSON.stringify(updated));

    // Sync to Native Android System Service for Foreground App Locking
    try {
      const currentPin = await getParentPin();
      await syncRuleToNativeBridge(pkgName, mins, 0, enforcement === 'block', currentPin);
    } catch {
      // Ignored
    }

    try {
      await mobileApi.createRule({
        title: appName,
        rule_type: 'app_limit',
        package_name: pkgName,
        max_minutes: mins,
        enforcement: enforcement,
        is_active: true,
      });

      await mobileApi.createGoal({
        title: `${appName} ${mins}m Limit`,
        package_name: pkgName,
        target_minutes: mins,
        period: 'daily',
      });
    } catch {
      // Handled locally
    }

    setNote(`Saved! Time Limit set for ${appName}: ${mins}m (${enforcement === 'block' ? '🔒 Parent PIN Lock' : '⚠️ Warn'})`);
    setCustomAppName('');
    setTimeout(() => setNote(null), 3500);
    await loadData();
  };

  return (
    <ScrollView style={[styles.screen, { backgroundColor: colors.bg }]} contentContainerStyle={styles.contentContainer}>
      {/* Card 1: Daily Total Screen Limit */}
      <View style={[styles.appleCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.rowBetween}>
          <View>
            <Text style={[styles.cardHeading, { color: colors.textPrimary }]}>Daily Total Screen Limit</Text>
            <Text style={[styles.cardSubText, { color: colors.textSecondary }]}>Applies across all non-study apps</Text>
          </View>
          <Text style={[styles.bigGoalText, { color: colors.primaryTeal }]}>{dailyTotalLimit}m</Text>
        </View>

        <View style={styles.presetLimitRow}>
          {['60', '180', '360'].map((val) => {
            const isSelected = dailyTotalLimit === val;
            return (
              <TouchableOpacity
                key={val}
                style={[
                  styles.presetLimitPill,
                  {
                    backgroundColor: isSelected
                      ? isDark ? 'rgba(13,120,106,0.3)' : '#E8F8EC'
                      : isDark ? '#1E293B' : '#F8FAFC',
                    borderColor: isSelected ? colors.primaryTeal : colors.border,
                  },
                ]}
                onPress={() => void handleSelectDailyLimit(val)}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.presetLimitText,
                    { color: isSelected ? colors.primaryTeal : colors.textSecondary },
                  ]}
                >
                  {val}m
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 }}>
          <TextInput
            style={{
              flex: 1,
              borderWidth: 1,
              borderRadius: 10,
              paddingHorizontal: 12,
              paddingVertical: 10,
              fontSize: 14,
              backgroundColor: colors.inputBg,
              borderColor: colors.border,
              color: colors.textPrimary,
            }}
            value={customDailyInput}
            onChangeText={setCustomDailyInput}
            keyboardType="numeric"
            placeholder="Custom minutes (e.g. 90)"
            placeholderTextColor="#64748b"
          />
          <TouchableOpacity
            style={{
              backgroundColor: colors.primaryTeal,
              paddingHorizontal: 16,
              paddingVertical: 12,
              borderRadius: 10,
            }}
            onPress={() => void handleSelectDailyLimit(customDailyInput)}
            activeOpacity={0.8}
          >
            <Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>Set Limit</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Parental App Time Limit Configurator */}
      <View style={[styles.appleCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.headerTitleRow}>
          <Text style={[styles.cardHeading, { color: colors.textSecondary }]}>🔒 PARENT APP TIME LIMIT CONFIGURATOR</Text>
        </View>

        <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>1. Select Application to Limit</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
          {PRESET_APPS.map((app) => {
            const isSelected = selectedApp.pkg === app.pkg && !customAppName;
            return (
              <TouchableOpacity
                key={app.pkg}
                style={[
                  styles.appChip,
                  {
                    backgroundColor: isSelected
                      ? colors.primaryTeal
                      : isDark ? '#1E293B' : '#F2F4F7',
                    borderColor: isSelected ? colors.primaryTeal : colors.border,
                  },
                ]}
                onPress={() => {
                  setSelectedApp(app);
                  setCustomAppName('');
                }}
                activeOpacity={0.8}
              >
                <Text style={styles.chipSymbol}>{app.symbol}</Text>
                <Text
                  style={[
                    styles.chipText,
                    { color: isSelected ? '#FFFFFF' : colors.textPrimary },
                  ]}
                >
                  {app.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <View style={styles.inputGroup}>
          <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Or Custom App Name</Text>
          <TextInput
            style={[styles.appleInput, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary }]}
            placeholder="e.g. Roblox, Minecraft, Instagram"
            placeholderTextColor={colors.textSecondary}
            value={customAppName}
            onChangeText={setCustomAppName}
          />
        </View>

        <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>2. Set Daily Time Limit (Minutes)</Text>
        <View style={styles.presetMinsRow}>
          {['1', '5', '10', '15', '30', '60'].map((val) => {
            const isSelected = targetMins === val;
            return (
              <TouchableOpacity
                key={val}
                style={[
                  styles.minsBtn,
                  {
                    backgroundColor: isSelected
                      ? isDark ? 'rgba(231,76,60,0.25)' : '#FFE6EB'
                      : isDark ? '#1E293B' : '#F8FAFC',
                    borderColor: isSelected ? colors.accentCoral : colors.border,
                  },
                ]}
                onPress={() => setTargetMins(val)}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.minsBtnText,
                    { color: isSelected ? colors.accentCoral : colors.textSecondary },
                  ]}
                >
                  {val}m
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={styles.inputGroup}>
          <TextInput
            style={[styles.appleInput, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary }]}
            placeholder="Custom limit in minutes"
            placeholderTextColor={colors.textSecondary}
            keyboardType="numeric"
            value={targetMins}
            onChangeText={setTargetMins}
          />
        </View>

        <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>3. Enforcement Mode after Limit Reached</Text>
        <View style={styles.enforceGroup}>
          <TouchableOpacity
            style={[
              styles.enforcePill,
              {
                backgroundColor: enforcement === 'block'
                  ? isDark ? 'rgba(231,76,60,0.2)' : '#FFE6EB'
                  : isDark ? '#1E293B' : '#F8FAFC',
                borderColor: enforcement === 'block' ? colors.accentCoral : colors.border,
              },
            ]}
            onPress={() => setEnforcement('block')}
            activeOpacity={0.8}
          >
            <Text
              style={[
                styles.enforcePillText,
                { color: enforcement === 'block' ? colors.accentCoral : colors.textSecondary },
              ]}
            >
              🔒 Lock App (Requires Parent PIN)
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.enforcePill,
              {
                backgroundColor: enforcement === 'warn'
                  ? isDark ? 'rgba(230,126,34,0.2)' : '#FFF4E5'
                  : isDark ? '#1E293B' : '#F8FAFC',
                borderColor: enforcement === 'warn' ? colors.accentOrange : colors.border,
              },
            ]}
            onPress={() => setEnforcement('warn')}
            activeOpacity={0.8}
          >
            <Text
              style={[
                styles.enforcePillText,
                { color: enforcement === 'warn' ? colors.accentOrange : colors.textSecondary },
              ]}
            >
              ⚠️ Warning Alert Only
            </Text>
          </TouchableOpacity>
        </View>

        {note ? <Text style={[styles.noteText, { color: colors.accentMint }]}>{note}</Text> : null}

        <TouchableOpacity
          style={[styles.applePrimaryBtn, { backgroundColor: colors.primaryTeal }]}
          onPress={handleCreateRule}
          activeOpacity={0.8}
        >
          <Text style={styles.applePrimaryBtnText}>🔒 Save App Time Limit</Text>
        </TouchableOpacity>
      </View>

      {/* Active Rules List */}
      <View style={[styles.appleCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.rowBetween}>
          <Text style={[styles.cardHeading, { color: colors.textSecondary }]}>ACTIVE PARENTAL APP LIMITS</Text>
          <Text style={[styles.badgeText, { color: colors.primaryTeal }]}>{rulesList.length} Rules</Text>
        </View>

        {rulesList.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>No Rules Set Yet</Text>
            <Text style={[styles.emptySub, { color: colors.textSecondary }]}>
              Use the Configurator above to set app time limits and PIN locks.
            </Text>
          </View>
        ) : (
          rulesList.map((r) => {
            const brand = getAppBrand(r.package_name || '', r.title);
            const isBlocked = r.enforcement === 'block';
            return (
              <View key={r.id} style={[styles.ruleRowItem, { borderBottomColor: colors.border }]}>
                <View style={[styles.ruleIconBox, { backgroundColor: brand.bg }]}>
                  <Text style={[styles.ruleIconText, { color: brand.color }]}>{brand.symbol}</Text>
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={[styles.ruleTitleText, { color: colors.textPrimary }]}>{r.title}</Text>
                  <Text style={[styles.ruleMetaSub, { color: colors.textSecondary }]}>
                    Limit: {r.max_minutes} Mins • {isBlocked ? '🔒 Parent PIN Locked' : '⚠️ Warning Mode'}
                  </Text>
                </View>

                <View style={[styles.rulePillBadge, { backgroundColor: isBlocked ? '#FFE6EB' : '#FFF4E5' }]}>
                  <Text style={[styles.rulePillText, { color: isBlocked ? '#E74C3C' : '#E67E22' }]}>
                    {r.max_minutes}m Max
                  </Text>
                </View>
              </View>
            );
          })
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  contentContainer: { paddingHorizontal: 18, paddingVertical: 14, paddingBottom: 120 },
  appleCard: {
    borderRadius: 22,
    padding: 20,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 12,
    elevation: 2,
    borderWidth: 1,
  },
  cardHeading: { fontSize: 16, fontWeight: '800', letterSpacing: -0.3 },
  cardSubText: { fontSize: 12, fontWeight: '500', marginTop: 2 },
  bigGoalText: { fontSize: 24, fontWeight: '900' },
  presetLimitRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  presetLimitPill: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
  },
  presetLimitText: { fontWeight: '800', fontSize: 13 },
  headerTitleRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  badgeText: { fontSize: 12, fontWeight: '800' },
  chipScroll: { marginBottom: 14, flexDirection: 'row' },
  appChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 16,
    marginRight: 8,
    borderWidth: 1,
  },
  chipSymbol: { fontSize: 16 },
  chipText: { fontWeight: '800', fontSize: 13 },
  inputGroup: { marginBottom: 12 },
  inputLabel: { fontSize: 12, fontWeight: '700', marginBottom: 6, marginTop: 4 },
  appleInput: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    fontWeight: '700',
  },
  presetMinsRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  minsBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
  },
  minsBtnText: { fontWeight: '900', fontSize: 13 },
  enforceGroup: { marginBottom: 14, gap: 10 },
  enforcePill: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
  },
  enforcePillText: { fontWeight: '800', fontSize: 13 },
  applePrimaryBtn: {
    borderRadius: 16,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 4,
  },
  applePrimaryBtnText: { color: '#ffffff', fontWeight: '800', fontSize: 14 },
  noteText: { fontSize: 12, fontWeight: '800', textAlign: 'center', marginVertical: 6 },
  emptyBox: { paddingVertical: 18, alignItems: 'center' },
  emptyTitle: { fontSize: 14, fontWeight: '800' },
  emptySub: { fontSize: 12, marginTop: 4, textAlign: 'center' },
  ruleRowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 12,
  },
  ruleIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ruleIconText: { fontWeight: '900', fontSize: 15 },
  ruleTitleText: { fontWeight: '800', fontSize: 14 },
  ruleMetaSub: { fontSize: 11, fontWeight: '600', marginTop: 2 },
  rulePillBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  rulePillText: { fontWeight: '800', fontSize: 11 },
});
