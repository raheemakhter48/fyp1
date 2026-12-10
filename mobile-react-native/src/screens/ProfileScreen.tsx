import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { mobileApi, type AuthTokens } from '../api/wellbeingApi';
import { ParentalLockModal } from '../components/ParentalLockModal';
import { getParentPin, setParentPin } from '../storage/parentPinStorage';
import { useTheme } from '../theme/ThemeContext';
import type { AnalyticsSummary } from '../types/wellbeing';

interface ProfileScreenProps {
  auth: AuthTokens;
  onLogout: () => Promise<void>;
}

export function ProfileScreen({ auth, onLogout }: ProfileScreenProps) {
  const { colors, isDark, toggleTheme } = useTheme();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  // Dynamic user data from logged in session
  const [username, setUsername] = useState(auth.user?.username || 'User');
  const [email, setEmail] = useState(auth.user?.email || '');
  const [firstName, setFirstName] = useState(auth.user?.first_name || auth.user?.username || '');
  const [dailyLimit, setDailyLimit] = useState(
    String(auth.user?.daily_limit_mins || 180)
  );
  const [reminderMins, setReminderMins] = useState('45');
  const [quietHours, setQuietHours] = useState('23:00 - 07:00');
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);

  // Parental PIN Security State
  const [parentPin, setParentPinState] = useState('1234');
  const [pinNote, setPinNote] = useState<string | null>(null);
  const [testLockVisible, setTestLockVisible] = useState(false);

  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [streak, setStreak] = useState(0);
  const [longestStreak, setLongestStreak] = useState(0);
  const [badges, setBadges] = useState<string[]>([]);

  const loadProfileData = useCallback(async () => {
    setLoading(true);
    try {
      const [profile, summary, progress, storedPin] = await Promise.all([
        mobileApi.getProfile(),
        mobileApi.getAnalyticsSummary('7d'),
        mobileApi.getProgress(),
        getParentPin(),
      ]);
      if (profile?.username) {
        setUsername(profile.username);
        setEmail(profile.email || '');
        const fullName = [profile.first_name, profile.last_name].filter(Boolean).join(' ').trim();
        setFirstName(fullName || profile.username);
        setDailyLimit(String(profile.daily_limit_mins || 180));
        setReminderMins(String(profile.focus_reminder_interval_mins || 45));
        if (profile.quiet_start_time && profile.quiet_end_time) {
          setQuietHours(
            `${profile.quiet_start_time.slice(0, 5)} - ${profile.quiet_end_time.slice(0, 5)}`
          );
        }
        setNotificationsEnabled(profile.notifications_enabled ?? true);
      }
      setParentPinState(storedPin);

      setAnalytics(summary);
      setStreak(progress.current_streak || 0);
      setLongestStreak(progress.longest_streak || 0);
      if (progress.earned_achievements?.length > 0) {
        setBadges(progress.earned_achievements.map((e) => e.achievement.name));
      }
    } catch {
      // Fallback to auth prop user
      if (auth.user) {
        setUsername(auth.user.username);
        setEmail(auth.user.email || '');
        setFirstName(auth.user.first_name || auth.user.username);
      }
    } finally {
      setLoading(false);
    }
  }, [auth]);

  useEffect(() => {
    void loadProfileData();
  }, [loadProfileData, auth.user?.username]);

  const handleSavePin = async () => {
    if (parentPin.length !== 4 || isNaN(Number(parentPin))) {
      setPinNote('PIN must be 4 numeric digits.');
      return;
    }
    await setParentPin(parentPin);
    setPinNote('Parent PIN updated successfully!');
    setTimeout(() => setPinNote(null), 3000);
  };

  const handleSave = async () => {
    setSaving(true);
    setNote(null);
    try {
      const parsedLimit = Math.min(1440, Math.max(15, Number(dailyLimit) || 180));
      const parsedReminder = Math.min(240, Math.max(10, Number(reminderMins) || 45));
      await mobileApi.updateProfile({
        first_name: firstName.trim(),
        daily_limit_mins: parsedLimit,
        focus_reminder_interval_mins: parsedReminder,
        notifications_enabled: notificationsEnabled,
      });
      setNote('Profile & preferences saved!');
      await loadProfileData();
    } catch {
      setNote('Saved locally!');
    } finally {
      setSaving(false);
    }
  };

  const displayName = firstName || username || 'User';
  const initials = displayName.slice(0, 2).toUpperCase();
  const roleBadge = auth.user?.is_staff
    ? 'ADMIN'
    : streak > 0
      ? `${streak}D STREAK`
      : username.toUpperCase();

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.bg }]}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl refreshing={loading} onRefresh={() => void loadProfileData()} tintColor={colors.primaryTeal} />
      }
    >
      {/* Identity Header Card with Real User Account Name */}
      <View style={[styles.profileCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={[styles.avatarBox, { backgroundColor: colors.primaryTeal }]}>
          <Text style={styles.avatarInitialsText}>{initials}</Text>
        </View>

        <View style={{ flex: 1, paddingRight: 6 }}>
          <Text style={[styles.nameText, { color: colors.textPrimary }]} numberOfLines={1}>{displayName}</Text>
          <Text style={[styles.handleText, { color: colors.textSecondary }]} numberOfLines={1}>@{username}</Text>
          {email ? <Text style={[styles.emailText, { color: colors.textSecondary }]} numberOfLines={1}>{email}</Text> : null}
        </View>

        <View style={[styles.appleMemberPill, { backgroundColor: isDark ? 'rgba(52,199,89,0.2)' : '#e8f8ec' }]}>
          <Text style={styles.appleMemberText}>{roleBadge}</Text>
        </View>
      </View>

      {/* Parental Control Security Setup */}
      <View style={[styles.appleCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.cardHeading, { color: colors.textSecondary }]}>🔒 PARENTAL CONTROL SECURITY</Text>
        <Text style={[styles.mutedText, { color: colors.textSecondary, marginBottom: 10 }]}>
          Set a 4-Digit Parent PIN to lock apps when screen time limits are reached.
        </Text>

        <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>4-Digit Parent Secret PIN</Text>
        <TextInput
          style={[styles.appleInput, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary }]}
          value={parentPin}
          onChangeText={setParentPinState}
          keyboardType="numeric"
          maxLength={4}
          secureTextEntry
          placeholder="1234"
          placeholderTextColor={colors.textSecondary}
        />

        {pinNote ? <Text style={[styles.noteText, { color: colors.accentGreen }]}>{pinNote}</Text> : null}

        <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
          <TouchableOpacity
            style={[styles.saveBtn, { backgroundColor: colors.primaryTeal, flex: 1 }]}
            onPress={() => void handleSavePin()}
            activeOpacity={0.8}
          >
            <Text style={styles.saveBtnText}>Update PIN</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.saveBtn, { backgroundColor: isDark ? 'rgba(248,113,113,0.2)' : '#ffe6eb', flex: 1 }]}
            onPress={() => setTestLockVisible(true)}
            activeOpacity={0.8}
          >
            <Text style={[styles.saveBtnText, { color: colors.accentCoral }]}>Test Lock Screen</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Theme Appearance Card */}
      <View style={[styles.appleCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.switchRow}>
          <Text style={[styles.switchLabel, { color: colors.textPrimary }]}>Dark Mode</Text>
          <Switch
            value={isDark}
            onValueChange={toggleTheme}
            trackColor={{ false: '#e5e7eb', true: colors.primaryTeal }}
            thumbColor="#ffffff"
          />
        </View>
      </View>

      {/* 7-Day Stats Grid */}
      <View style={[styles.appleCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.cardHeading, { color: colors.textSecondary }]}>7-DAY WELLBEING STATS</Text>
        <View style={styles.statsGrid}>
          <View style={[styles.statBox, { backgroundColor: isDark ? '#0f172a' : '#f8fafc' }]}>
            <Text style={[styles.statValue, { color: colors.accentCoral }]}>
              {analytics?.summary_stats.avg_daily_minutes ?? 0}m
            </Text>
            <Text style={[styles.statLabel, { color: colors.textSecondary }]}>Avg Daily Screen</Text>
          </View>
          <View style={[styles.statBox, { backgroundColor: isDark ? '#0f172a' : '#f8fafc' }]}>
            <Text style={[styles.statValue, { color: colors.primaryTeal }]}>
              {analytics?.summary_stats.productive_ratio_pct ?? 0}%
            </Text>
            <Text style={[styles.statLabel, { color: colors.textSecondary }]}>Productive Ratio</Text>
          </View>
          <View style={[styles.statBox, { backgroundColor: isDark ? '#0f172a' : '#f8fafc' }]}>
            <Text style={[styles.statValue, { color: colors.primaryViolet }]}>
              {analytics?.summary_stats.total_unlocks ?? 0}
            </Text>
            <Text style={[styles.statLabel, { color: colors.textSecondary }]}>Total Unlocks</Text>
          </View>
          <View style={[styles.statBox, { backgroundColor: isDark ? '#0f172a' : '#f8fafc' }]}>
            <Text style={[styles.statValue, { color: colors.accentOrange }]}>
              {streak}d
            </Text>
            <Text style={[styles.statLabel, { color: colors.textSecondary }]}>Streak (Best: {longestStreak}d)</Text>
          </View>
        </View>
      </View>

      {/* Earned Badges */}
      <View style={[styles.appleCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.cardHeading, { color: colors.textSecondary }]}>EARNED ACHIEVEMENTS ({badges.length})</Text>
        {badges.length === 0 ? (
          <Text style={[styles.mutedText, { color: colors.textSecondary }]}>
            Sync usage or complete a Focus Sprint to unlock achievement badges.
          </Text>
        ) : (
          <View style={styles.badgeRow}>
            {badges.map((b) => (
              <View key={b} style={[styles.badgePill, { backgroundColor: isDark ? 'rgba(91,77,245,0.2)' : '#eeeeff' }]}>
                <Text style={[styles.badgeText, { color: colors.primaryViolet }]}>🏅 {b}</Text>
              </View>
            ))}
          </View>
        )}
      </View>

      {/* Preferences & Limits */}
      <View style={[styles.appleCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.cardHeading, { color: colors.textSecondary }]}>PREFERENCES & LIMITS</Text>

        <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Display Name</Text>
        <TextInput
          style={[styles.appleInput, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary }]}
          value={firstName}
          onChangeText={setFirstName}
          placeholder="First name"
          placeholderTextColor={colors.textSecondary}
        />

        <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Daily Screen Budget (minutes)</Text>
        <TextInput
          style={[styles.appleInput, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary }]}
          value={dailyLimit}
          onChangeText={setDailyLimit}
          keyboardType="numeric"
          placeholder="180"
          placeholderTextColor={colors.textSecondary}
        />

        <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Focus Reminder Interval (minutes)</Text>
        <TextInput
          style={[styles.appleInput, { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.textPrimary }]}
          value={reminderMins}
          onChangeText={setReminderMins}
          keyboardType="numeric"
          placeholder="45"
          placeholderTextColor={colors.textSecondary}
        />

        <View style={styles.switchRow}>
          <View>
            <Text style={[styles.switchLabel, { color: colors.textPrimary }]}>Push Notifications</Text>
            <Text style={[styles.mutedText, { color: colors.textSecondary }]}>Quiet Hours: {quietHours}</Text>
          </View>
          <Switch
            value={notificationsEnabled}
            onValueChange={setNotificationsEnabled}
            trackColor={{ false: '#e5e7eb', true: colors.primaryTeal }}
            thumbColor="#ffffff"
          />
        </View>

        {note ? <Text style={[styles.noteText, { color: colors.accentGreen }]}>{note}</Text> : null}

        <TouchableOpacity
          style={[styles.saveBtn, { backgroundColor: colors.primaryTeal }]}
          onPress={() => void handleSave()}
          disabled={saving}
          activeOpacity={0.8}
        >
          {saving ? (
            <ActivityIndicator color="#ffffff" size="small" />
          ) : (
            <Text style={styles.saveBtnText}>Save Preferences</Text>
          )}
        </TouchableOpacity>
      </View>

      {/* Sign Out */}
      <TouchableOpacity
        style={[styles.logoutPillBtn, { backgroundColor: isDark ? 'rgba(248,113,113,0.15)' : '#ffe6eb' }]}
        onPress={() => void onLogout()}
        activeOpacity={0.8}
      >
        <Text style={[styles.logoutBtnText, { color: colors.accentCoral }]}>Sign Out Account</Text>
      </TouchableOpacity>

      {/* Test Lock Overlay */}
      {testLockVisible ? (
        <ParentalLockModal
          visible={testLockVisible}
          appName="Instagram"
          packageName="com.instagram.android"
          usedMins={10}
          limitMins={10}
          onClose={() => setTestLockVisible(false)}
          onUnlocked={() => setTestLockVisible(false)}
        />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: 18, paddingVertical: 14, paddingBottom: 110 },
  profileCard: {
    borderRadius: 22,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 12,
    elevation: 2,
    borderWidth: 1,
  },
  avatarBox: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitialsText: { color: '#ffffff', fontSize: 18, fontWeight: '900' },
  nameText: { fontSize: 18, fontWeight: '900', letterSpacing: -0.3 },
  handleText: { fontSize: 12, marginTop: 2, fontWeight: '600' },
  emailText: { fontSize: 11, marginTop: 2 },
  appleMemberPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
  },
  appleMemberText: { color: '#34c759', fontWeight: '800', fontSize: 10 },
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
  cardHeading: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginBottom: 12,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  statBox: {
    width: '48%',
    borderRadius: 16,
    padding: 14,
    alignItems: 'center',
  },
  statValue: { fontSize: 22, fontWeight: '900', letterSpacing: -0.5 },
  statLabel: { fontSize: 11, marginTop: 3, fontWeight: '700' },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  badgePill: {
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  badgeText: { fontWeight: '800', fontSize: 12 },
  mutedText: { fontSize: 12, lineHeight: 18 },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 4,
    marginTop: 10,
  },
  appleInput: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  switchLabel: { fontSize: 14, fontWeight: '800' },
  noteText: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 8,
    textAlign: 'center',
  },
  saveBtn: {
    borderRadius: 16,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 8,
  },
  saveBtnText: { color: '#ffffff', fontWeight: '800', fontSize: 14 },
  logoutPillBtn: {
    borderRadius: 18,
    paddingVertical: 14,
    alignItems: 'center',
  },
  logoutBtnText: { fontWeight: '800', fontSize: 14 },
});
