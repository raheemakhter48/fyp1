import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import React, { useEffect, useRef, useState } from 'react';
import {
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  getStoredAuth,
  saveStoredAuth,
  type AuthTokens,
} from './api/wellbeingApi';
import { AnalyticsScreen } from './screens/AnalyticsScreen';
import { DashboardScreen } from './screens/DashboardScreen';
import { GoalsScreen } from './screens/GoalsScreen';
import { LoginScreen } from './screens/LoginScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { SetupScreen } from './screens/SetupScreen';
import { collectAndSyncUsage } from './services/syncService';
import { ThemeProvider, useTheme } from './theme/ThemeContext';

type Tab = 'dashboard' | 'goals' | 'analytics' | 'profile';

const TABS: Array<[Tab, string, string]> = [
  ['dashboard', 'Home', '🏠'],
  ['goals', 'Goals', '🎯'],
  ['analytics', 'Analytics', '📊'],
  ['profile', 'Detox/Profile', '🧘'],
];

function MainContent() {
  const [auth, setAuth] = useState<AuthTokens | null>(null);
  const [booting, setBooting] = useState(true);
  const [tab, setTab] = useState<Tab>('dashboard');
  const [dashRefresh, setDashRefresh] = useState(0);
  const [showSetup, setShowSetup] = useState(false);
  const pagerRef = useRef<ScrollView>(null);
  const { width } = useWindowDimensions();
  const { colors, isDark, toggleTheme } = useTheme();

  useEffect(() => {
    getStoredAuth()
      .then(setAuth)
      .finally(() => setBooting(false));
  }, []);

  useEffect(() => {
    if (!auth) return;
    const unsubscribe = NetInfo.addEventListener((state) => {
      if (state.isConnected) {
        void collectAndSyncUsage();
      }
    });
    const interval = setInterval(() => {
      void collectAndSyncUsage();
    }, 15 * 60 * 1000);

    return () => {
      unsubscribe();
      clearInterval(interval);
    };
  }, [auth]);

  if (booting) {
    return null;
  }

  if (!auth) {
    return <LoginScreen onSuccess={setAuth} />;
  }

  if (showSetup) {
    return (
      <SafeAreaView style={[styles.root, { backgroundColor: colors.bg }]} edges={['top', 'bottom']}>
        <SetupScreen onBackToDashboard={() => setShowSetup(false)} />
      </SafeAreaView>
    );
  }

  const handleLogout = async () => {
    await AsyncStorage.multiRemove([
      '@mindbalance/daily_limit_mins',
      '@mindbalance/usage_queue',
    ]);
    await saveStoredAuth(null);
    setAuth(null);
  };

  const selectTab = (target: Tab) => {
    setTab(target);
    if (target === 'dashboard') {
      setDashRefresh((n) => n + 1);
    }
    const index = TABS.findIndex(([id]) => id === target);
    if (index >= 0) {
      pagerRef.current?.scrollTo({ x: index * width, animated: true });
    }
  };

  const handleMomentumEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const index = Math.round(e.nativeEvent.contentOffset.x / Math.max(width, 1));
    const matched = TABS[index];
    if (matched) {
      setTab(matched[0]);
      if (matched[0] === 'dashboard') {
        setDashRefresh((n) => n + 1);
      }
    }
  };

  const getHeaderPill = () => {
    switch (tab) {
      case 'dashboard':
        return { label: '☁ Synced', bg: isDark ? 'rgba(52,199,89,0.2)' : '#E8F8EC', color: isDark ? '#4ADE80' : '#34C759' };
      case 'goals':
        return { label: '+ Add Goal', bg: isDark ? 'rgba(16,185,129,0.25)' : '#0D786A', color: isDark ? '#10B981' : '#FFFFFF' };
      case 'analytics':
        return { label: 'Last 7 Days', bg: isDark ? 'rgba(129,140,248,0.2)' : '#EEEEFF', color: isDark ? '#818CF8' : '#5B4DF5' };
      case 'profile':
        return { label: '🔥 9d Streak', bg: isDark ? 'rgba(249,115,22,0.2)' : '#FFF4E5', color: isDark ? '#F97316' : '#FF9500' };
    }
  };

  const headerPill = getHeaderPill();

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.bg }]} edges={['top', 'bottom']}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={colors.bg} />

      {/* DetoxPulse Top Header */}
      <View style={[styles.header, { backgroundColor: colors.bg }]}>
        <View style={styles.brandTitleRow}>
          <Text style={styles.brandIcon}>💚</Text>
          <Text style={[styles.brandTitle, { color: colors.textPrimary }]}>
            {tab === 'goals' ? 'Goals & Limits' : tab === 'analytics' ? 'Analytics' : tab === 'profile' ? 'Detox & Profile' : 'DetoxPulse'}
          </Text>
        </View>

        <View style={styles.headerActions}>
          <TouchableOpacity
            style={[styles.themePill, { backgroundColor: headerPill.bg }]}
            onPress={() => setShowSetup(true)}
            activeOpacity={0.7}
          >
            <Text style={[styles.themeText, { color: headerPill.color }]}>
              {headerPill.label}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.logoutPill, { backgroundColor: isDark ? 'rgba(248,113,113,0.15)' : '#FFE6EB' }]}
            onPress={handleLogout}
            activeOpacity={0.7}
          >
            <Text style={[styles.logoutText, { color: colors.accentCoral }]}>Sign Out</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Horizontal Screen Pager */}
      <ScrollView
        ref={pagerRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={handleMomentumEnd}
        style={[styles.pager, { backgroundColor: colors.bg }]}
        contentContainerStyle={{ flexGrow: 1 }}
      >
        <View style={{ width, flex: 1 }}>
          <DashboardScreen refreshTrigger={dashRefresh} />
        </View>
        <View style={{ width, flex: 1 }}>
          <GoalsScreen />
        </View>
        <View style={{ width, flex: 1 }}>
          <AnalyticsScreen />
        </View>
        <View style={{ width, flex: 1 }}>
          <ProfileScreen auth={auth} onLogout={handleLogout} />
        </View>
      </ScrollView>

      {/* DetoxPulse Floating Bottom Bar (Clean Non-Overlapping) */}
      <View style={[styles.bottomBarWrapper, { backgroundColor: colors.bg }]}>
        <View style={[styles.tabBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
          {TABS.map(([id, label, icon]) => {
            const isActive = tab === id;
            const activeColor = colors.primaryTeal;
            return (
              <TouchableOpacity
                key={id}
                style={styles.tabBtn}
                onPress={() => selectTab(id)}
                activeOpacity={0.7}
              >
                <View style={styles.tabContent}>
                  <Text style={[styles.tabIconText, { color: isActive ? activeColor : colors.textSecondary }]}>
                    {icon}
                  </Text>
                  <Text
                    style={[
                      styles.tabText,
                      { color: isActive ? activeColor : colors.textSecondary, fontWeight: isActive ? '800' : '600' },
                    ]}
                  >
                    {label}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <MainContent />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  brandTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandIcon: { fontSize: 20 },
  brandTitle: {
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -0.6,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  themePill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
  },
  themeText: { fontWeight: '800', fontSize: 11 },
  logoutPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
  },
  logoutText: { fontWeight: '800', fontSize: 11 },
  pager: { flex: 1 },
  bottomBarWrapper: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    paddingTop: 6,
  },
  tabBar: {
    flexDirection: 'row',
    borderRadius: 26,
    paddingHorizontal: 6,
    paddingVertical: 8,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  tabBtn: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tabContent: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  tabIconText: { fontSize: 16 },
  tabText: { fontSize: 11 },
});
