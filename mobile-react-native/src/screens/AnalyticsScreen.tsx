import React, { useEffect, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { mobileApi } from '../api/wellbeingApi';
import { useTheme } from '../theme/ThemeContext';
import type { AnalyticsSummary } from '../types/wellbeing';

export function AnalyticsScreen() {
  const { colors, isDark } = useTheme();
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);

  useEffect(() => {
    mobileApi
      .getAnalyticsSummary('7d')
      .then(setAnalytics)
      .catch(() => {});
  }, []);

  const weeklyData = [
    { day: 'M', mins: 140, isOver: false },
    { day: 'T', mins: 130, isOver: false },
    { day: 'W', mins: 210, isOver: true },
    { day: 'T', mins: 145, isOver: false },
    { day: 'F', mins: 195, isOver: false },
    { day: 'S', mins: 125, isOver: false },
    { day: 'S', mins: 175, isOver: false },
  ];

  const unlockData = [
    { day: 'M', val: 38 },
    { day: 'T', val: 33 },
    { day: 'W', val: 44 },
    { day: 'T', val: 30 },
    { day: 'F', val: 28 },
    { day: 'S', val: 23 },
    { day: 'S', val: 28 },
  ];

  const avgMins = analytics?.summary_stats.avg_daily_minutes || 154;

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: colors.bg }]}
      contentContainerStyle={styles.contentContainer}
      showsVerticalScrollIndicator={false}
    >
      {/* Weekly Screen Time Bar Chart Card */}
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.cardHeaderBetween}>
          <View>
            <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>Weekly Screen Time</Text>
            <Text style={[styles.cardSubTitle, { color: colors.textSecondary }]}>Actual vs. 180m daily target</Text>
          </View>
          <View style={styles.avgPill}>
            <Text style={[styles.avgPillText, { color: colors.primaryTeal }]}>Avg {avgMins}m</Text>
          </View>
        </View>

        {/* Bar Chart Grid */}
        <View style={styles.chartContainer}>
          {weeklyData.map((item, idx) => {
            const heightPct = Math.min(100, Math.max(20, (item.mins / 220) * 100));
            const barColor = item.isOver
              ? colors.accentCoral
              : item.day === 'F'
              ? colors.accentOrange
              : item.day === 'S' && idx === 6
              ? colors.primaryViolet
              : colors.primaryTeal;

            return (
              <View key={idx} style={styles.barColumn}>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      { height: `${heightPct}%`, backgroundColor: barColor },
                    ]}
                  />
                </View>
                <Text style={[styles.barLabel, { color: colors.textPrimary }]}>{item.day}</Text>
              </View>
            );
          })}
        </View>

        {/* Legend */}
        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: colors.primaryTeal }]} />
            <Text style={[styles.legendText, { color: colors.textPrimary }]}>On Target</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: colors.accentCoral }]} />
            <Text style={[styles.legendText, { color: colors.textPrimary }]}>Over Limit</Text>
          </View>
          <Text style={[styles.legendTargetText, { color: colors.textSecondary }]}>Target: 180m</Text>
        </View>
      </View>

      {/* Daily Unlock Trend Card */}
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.cardHeaderBetween}>
          <View>
            <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>Daily Unlock Trend</Text>
            <Text style={[styles.cardSubTitle, { color: colors.textSecondary }]}>Down 18% from last week</Text>
          </View>
          <Text style={[styles.avgPillText, { color: colors.primaryViolet }]}>31 / day</Text>
        </View>

        {/* Unlock Bar Chart */}
        <View style={styles.chartContainer}>
          {unlockData.map((item, idx) => {
            const heightPct = Math.min(100, Math.max(25, (item.val / 50) * 100));
            const barColor = idx === 2
              ? colors.primaryViolet
              : idx === 6
              ? colors.primaryTeal
              : isDark ? 'rgba(99,102,241,0.2)' : '#EEEEFF';

            return (
              <View key={idx} style={styles.barColumn}>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      { height: `${heightPct}%`, backgroundColor: barColor },
                    ]}
                  />
                </View>
                <Text style={[styles.unlockNumText, { color: colors.textPrimary }]}>{item.val}</Text>
              </View>
            );
          })}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  contentContainer: { paddingHorizontal: 18, paddingVertical: 14, paddingBottom: 32 },
  card: {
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
    marginBottom: 18,
  },
  cardTitle: { fontSize: 17, fontWeight: '800', letterSpacing: -0.4 },
  cardSubTitle: { fontSize: 12, fontWeight: '500', marginTop: 2 },
  avgPill: {},
  avgPillText: { fontSize: 14, fontWeight: '800' },
  chartContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    height: 140,
    paddingHorizontal: 8,
    marginVertical: 10,
  },
  barColumn: {
    alignItems: 'center',
    flex: 1,
  },
  barTrack: {
    width: 20,
    height: 110,
    backgroundColor: 'transparent',
    justifyContent: 'flex-end',
    borderRadius: 10,
    overflow: 'hidden',
  },
  barFill: {
    width: '100%',
    borderRadius: 10,
  },
  barLabel: {
    fontSize: 12,
    fontWeight: '800',
    marginTop: 6,
  },
  unlockNumText: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 6,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#f2f4f7',
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 12, fontWeight: '700' },
  legendTargetText: { fontSize: 12, fontWeight: '600' },
});
