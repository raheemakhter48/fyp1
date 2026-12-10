import React, { useEffect, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { mobileApi } from '../api/wellbeingApi';
import { useTheme } from '../theme/ThemeContext';

export function DetoxScreen() {
  const { colors, isDark } = useTheme();
  const [isRunning, setIsRunning] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(1500); // Default 25:00

  useEffect(() => {
    if (!isRunning || secondsLeft <= 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setIsRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [isRunning, secondsLeft]);

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  const badges = [
    { name: 'Exam Week Calm', symbol: '🎓', bg: isDark ? 'rgba(52,199,89,0.15)' : '#e8f8ec', color: '#34c759' },
    { name: 'Sleep Guardian', symbol: '🌙', bg: isDark ? 'rgba(91,77,245,0.15)' : '#eeeeff', color: '#5b4df5' },
    { name: '7-Day Streak', symbol: '⚡', bg: isDark ? 'rgba(255,149,0,0.15)' : '#fff4e5', color: '#ff9500' },
  ];

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: colors.bg }]}
      contentContainerStyle={styles.contentContainer}
      showsVerticalScrollIndicator={false}
    >
      {/* Focus Detox Timer Card */}
      <View style={[styles.appleCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.cardHeaderBetween}>
          <View>
            <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>Focus Detox Timer</Text>
            <Text style={[styles.cardSubTitle, { color: colors.textSecondary }]}>Deep study block • Distractions paused</Text>
          </View>
          <Text style={styles.timerHeaderIcon}>⏱️</Text>
        </View>

        {/* Big Countdown Box */}
        <View style={[styles.clockBox, { backgroundColor: isDark ? '#0f172a' : '#f8fafc' }]}>
          <Text style={[styles.clockText, { color: colors.textPrimary }]}>{mm}:{ss}</Text>
          <Text style={[styles.clockStatusText, { color: colors.textSecondary }]}>
            {isRunning ? 'Focus sprint in progress' : 'Ready to start'}
          </Text>
        </View>

        {/* Start / Pause / End Controls */}
        <View style={styles.btnRow}>
          <TouchableOpacity
            style={[styles.ctrlBtn, { backgroundColor: colors.primaryTeal }]}
            onPress={() => setIsRunning(true)}
            activeOpacity={0.8}
          >
            <Text style={styles.ctrlBtnText}>Start</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.ctrlBtnOutline, { borderColor: colors.border, backgroundColor: colors.card }]}
            onPress={() => setIsRunning(false)}
            activeOpacity={0.8}
          >
            <Text style={[styles.ctrlBtnOutlineText, { color: colors.textPrimary }]}>Pause</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.ctrlBtnPink, { backgroundColor: isDark ? 'rgba(248,113,113,0.15)' : '#ffe6eb' }]}
            onPress={() => {
              setIsRunning(false);
              setSecondsLeft(1500);
            }}
            activeOpacity={0.8}
          >
            <Text style={[styles.ctrlBtnPinkText, { color: colors.accentCoral }]}>End</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Achievement Badges Card */}
      <View style={[styles.appleCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.cardHeaderBetween}>
          <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>Achievement Badges</Text>
          <Text style={[styles.badgeCountText, { color: colors.textSecondary }]}>3 unlocked</Text>
        </View>

        <View style={styles.badgeWrapRow}>
          {badges.map((b) => (
            <View key={b.name} style={[styles.badgePill, { backgroundColor: b.bg }]}>
              <Text style={styles.badgeSymbol}>{b.symbol}</Text>
              <Text style={[styles.badgeText, { color: b.color }]}>{b.name}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* Monthly Summary Card */}
      <View style={[styles.appleCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.cardTitle, { color: colors.textPrimary, marginBottom: 14 }]}>Monthly Summary</Text>

        <View style={styles.summaryGridRow}>
          <View style={[styles.summaryTile, { backgroundColor: isDark ? '#0f172a' : '#f8fafc' }]}>
            <Text style={[styles.summaryTileLabel, { color: colors.textSecondary }]}>Focus Hours</Text>
            <Text style={[styles.summaryTileVal, { color: colors.primaryTeal }]}>18.5h</Text>
          </View>

          <View style={[styles.summaryTile, { backgroundColor: isDark ? '#0f172a' : '#f8fafc' }]}>
            <Text style={[styles.summaryTileLabel, { color: colors.textSecondary }]}>Goal Hit Rate</Text>
            <Text style={[styles.summaryTileVal, { color: colors.primaryViolet }]}>83%</Text>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  contentContainer: { paddingHorizontal: 18, paddingVertical: 14, paddingBottom: 32 },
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
  cardHeaderBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  cardTitle: { fontSize: 17, fontWeight: '800', letterSpacing: -0.4 },
  cardSubTitle: { fontSize: 12, fontWeight: '500', marginTop: 2 },
  timerHeaderIcon: { fontSize: 20 },
  clockBox: {
    borderRadius: 20,
    paddingVertical: 20,
    alignItems: 'center',
    marginVertical: 10,
  },
  clockText: { fontSize: 44, fontWeight: '900', letterSpacing: -1 },
  clockStatusText: { fontSize: 12, fontWeight: '700', marginTop: 4 },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  ctrlBtn: {
    flex: 1,
    borderRadius: 16,
    paddingVertical: 13,
    alignItems: 'center',
  },
  ctrlBtnText: { color: '#ffffff', fontWeight: '800', fontSize: 14 },
  ctrlBtnOutline: {
    flex: 1,
    borderRadius: 16,
    paddingVertical: 13,
    alignItems: 'center',
    borderWidth: 1,
  },
  ctrlBtnOutlineText: { fontWeight: '800', fontSize: 14 },
  ctrlBtnPink: {
    flex: 1,
    borderRadius: 16,
    paddingVertical: 13,
    alignItems: 'center',
  },
  ctrlBtnPinkText: { fontWeight: '800', fontSize: 14 },
  badgeCountText: { fontSize: 12, fontWeight: '600' },
  badgeWrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  badgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
  },
  badgeSymbol: { fontSize: 14 },
  badgeText: { fontWeight: '800', fontSize: 12 },
  summaryGridRow: { flexDirection: 'row', gap: 12 },
  summaryTile: { flex: 1, borderRadius: 18, padding: 16 },
  summaryTileLabel: { fontSize: 12, fontWeight: '700', marginBottom: 4 },
  summaryTileVal: { fontSize: 26, fontWeight: '900', letterSpacing: -0.5 },
});
