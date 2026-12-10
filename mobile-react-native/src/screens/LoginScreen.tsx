import React, { useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { mobileApi, type AuthTokens } from '../api/wellbeingApi';
import { useTheme } from '../theme/ThemeContext';

interface LoginScreenProps {
  onSuccess: (auth: AuthTokens) => void;
}

export function LoginScreen({ onSuccess }: LoginScreenProps) {
  const { colors, isDark, toggleTheme } = useTheme();
  const [activeTab, setActiveTab] = useState<'signin' | 'signup'>('signin');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [screenGoal, setScreenGoal] = useState('3h 00m');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const goalToMins = (g: string) => (g.startsWith('2h') ? 120 : g.startsWith('4h') ? 240 : 180);

  const handleSubmit = async () => {
    setError(null);
    if (!username.trim() || !password) {
      setError('Please enter username and password.');
      return;
    }
    if (activeTab === 'signup' && !email.trim()) {
      setError('Please enter a valid email address.');
      return;
    }
    setLoading(true);
    try {
      const auth = activeTab === 'signup'
        ? await mobileApi.register(
            username.trim(),
            email.trim(),
            password,
            goalToMins(screenGoal),
            fullName.trim() || username.trim()
          )
        : await mobileApi.login(username.trim(), password);
      onSuccess(auth);
    } catch (err: any) {
      const data = err?.response?.data;
      let msg = 'Cannot reach server (http://137.23.40.141/api).';
      if (typeof data?.detail === 'string') {
        msg = data.detail;
      } else if (data && typeof data === 'object') {
        const parts = Object.entries(data).map(([k, v]) =>
          Array.isArray(v) ? `${k}: ${v.join(' ')}` : `${k}: ${String(v)}`
        );
        if (parts.length > 0) {
          msg = parts.join(' | ');
        }
      } else if (err?.response) {
        msg = 'Authentication failed. Check your credentials.';
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      {/* Top DetoxPulse Branding */}
      <View style={styles.brandHeader}>
        <View style={styles.pulseBadge}>
          <Text style={styles.pulseBadgeIcon}>💚</Text>
        </View>
        <Text style={[styles.brandTitle, { color: colors.textPrimary }]}>DetoxPulse</Text>
        <Text style={[styles.brandSub, { color: colors.textSecondary }]}>
          Smart screen time & calm study focus
        </Text>
      </View>

      {/* Login Card */}
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        {/* Tab Switcher */}
        <View style={[styles.tabBarContainer, { backgroundColor: isDark ? '#0f172a' : '#f2f4f7' }]}>
          <TouchableOpacity
            style={[
              styles.tabBtn,
              activeTab === 'signin' && styles.tabBtnActive,
            ]}
            onPress={() => setActiveTab('signin')}
            activeOpacity={0.8}
          >
            <Text
              style={[
                styles.tabText,
                { color: activeTab === 'signin' ? colors.primaryTeal : colors.textSecondary },
              ]}
            >
              Sign In
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.tabBtn,
              activeTab === 'signup' && styles.tabBtnActive,
            ]}
            onPress={() => setActiveTab('signup')}
            activeOpacity={0.8}
          >
            <Text
              style={[
                styles.tabText,
                { color: activeTab === 'signup' ? colors.primaryTeal : colors.textSecondary },
              ]}
            >
              Create Account
            </Text>
          </TouchableOpacity>
        </View>

        {error ? (
          <View style={[styles.errorBox, { backgroundColor: isDark ? 'rgba(231,76,60,0.15)' : '#ffe6eb' }]}>
            <Text style={[styles.errorText, { color: colors.accentCoral }]}>{error}</Text>
          </View>
        ) : null}

        {activeTab === 'signup' ? (
          <>
            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>Full Name</Text>
              <View style={[styles.inputBoxRow, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                <Text style={styles.inputIcon}>👤</Text>
                <TextInput
                  style={[styles.inputField, { color: colors.textPrimary }]}
                  placeholder="e.g. Ali Khan"
                  placeholderTextColor={colors.textSecondary}
                  value={fullName}
                  onChangeText={setFullName}
                />
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>Email</Text>
              <View style={[styles.inputBoxRow, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                <Text style={styles.inputIcon}>✉️</Text>
                <TextInput
                  style={[styles.inputField, { color: colors.textPrimary }]}
                  placeholder="ali@example.com"
                  placeholderTextColor={colors.textSecondary}
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                />
              </View>
            </View>
          </>
        ) : null}

        {/* Username / Email Input */}
        <View style={styles.inputGroup}>
          <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>
            {activeTab === 'signup' ? 'Username' : 'Username or Email'}
          </Text>
          <View style={[styles.inputBoxRow, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
            <Text style={styles.inputIcon}>🆔</Text>
            <TextInput
              style={[styles.inputField, { color: colors.textPrimary }]}
              placeholder={activeTab === 'signup' ? 'e.g. ali_khan' : 'Username or Email'}
              placeholderTextColor={colors.textSecondary}
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
            />
          </View>
        </View>

        {/* Password Input */}
        <View style={styles.inputGroup}>
          <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>Password</Text>
          <View style={[styles.inputBoxRow, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
            <Text style={styles.inputIcon}>🔒</Text>
            <TextInput
              style={[styles.inputField, { color: colors.textPrimary }]}
              placeholder="Min 8 characters"
              placeholderTextColor={colors.textSecondary}
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />
          </View>
        </View>

        {/* Daily Screen Time Goal Selector */}
        <View style={[styles.goalBox, { backgroundColor: isDark ? '#0f172a' : '#f8fafc', borderColor: colors.border }]}>
          <View style={styles.goalHeaderRow}>
            <Text style={[styles.goalTitle, { color: colors.textPrimary }]}>Daily Screen-Time Goal</Text>
            <Text style={[styles.goalValText, { color: colors.primaryTeal }]}>{screenGoal}</Text>
          </View>

          <View style={styles.goalPillsRow}>
            {['2h 00m', '3h 00m', '4h 00m'].map((g) => {
              const isSelected = screenGoal === g;
              return (
                <TouchableOpacity
                  key={g}
                  style={[
                    styles.goalPillBtn,
                    {
                      backgroundColor: isSelected
                        ? isDark ? 'rgba(16,185,129,0.2)' : '#e8f8ec'
                        : isDark ? '#1e293b' : '#ffffff',
                      borderColor: isSelected ? colors.primaryTeal : colors.border,
                    },
                  ]}
                  onPress={() => setScreenGoal(g)}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[
                      styles.goalPillText,
                      { color: isSelected ? colors.primaryTeal : colors.textSecondary },
                    ]}
                  >
                    {g}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Continue Button */}
        <TouchableOpacity
          style={[styles.primaryBtn, { backgroundColor: colors.primaryTeal }]}
          onPress={handleSubmit}
          disabled={loading}
          activeOpacity={0.8}
        >
          {loading ? (
            <ActivityIndicator color="#ffffff" size="small" />
          ) : (
            <Text style={styles.primaryBtnText}>Continue to Setup  →</Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 20,
  },
  brandHeader: {
    alignItems: 'center',
    marginBottom: 20,
  },
  pulseBadge: {
    width: 60,
    height: 60,
    borderRadius: 20,
    backgroundColor: '#0d786a',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  pulseBadgeIcon: { fontSize: 28 },
  brandTitle: {
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: -0.8,
  },
  brandSub: {
    fontSize: 13,
    fontWeight: '500',
    marginTop: 4,
  },
  card: {
    borderRadius: 28,
    padding: 22,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.05,
    shadowRadius: 20,
    elevation: 4,
    borderWidth: 1,
  },
  tabBarContainer: {
    flexDirection: 'row',
    borderRadius: 16,
    padding: 4,
    marginBottom: 18,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 12,
  },
  tabBtnActive: {
    backgroundColor: '#ffffff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  tabText: { fontWeight: '800', fontSize: 13 },
  inputGroup: { marginBottom: 14 },
  inputLabel: { fontSize: 12, fontWeight: '700', marginBottom: 6 },
  inputBoxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 12,
    height: 48,
  },
  inputIcon: { fontSize: 16, marginRight: 8 },
  inputField: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
  },
  goalBox: {
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    marginVertical: 10,
  },
  goalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  goalTitle: { fontSize: 12, fontWeight: '800' },
  goalValText: { fontSize: 13, fontWeight: '900' },
  goalPillsRow: { flexDirection: 'row', gap: 8 },
  goalPillBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
  },
  goalPillText: { fontWeight: '800', fontSize: 12 },
  primaryBtn: {
    borderRadius: 18,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 10,
  },
  primaryBtnText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 15,
  },
  errorBox: {
    padding: 10,
    borderRadius: 12,
    marginBottom: 12,
  },
  errorText: { fontSize: 12, fontWeight: '700' },
});
