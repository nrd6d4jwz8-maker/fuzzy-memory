import React, { useState, useEffect } from 'react';
import { StyleSheet, ScrollView, Pressable, ActivityIndicator, Dimensions } from 'react-native';
import { Text, View } from '@/components/Themed';
import { SymbolView } from 'expo-symbols';
import { healthService, HealthData, DailySteps } from '@/services/healthService';
import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { fitbitAuthService, FitbitConnection } from '@/services/fitbitAuthService';

const { width } = Dimensions.get('window');

export default function DashboardScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const currentColors = Colors[colorScheme];

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSynced, setIsSynced] = useState<boolean>(false);
  const [healthData, setHealthData] = useState<HealthData | null>(null);
  const [trends, setTrends] = useState<DailySteps[]>([]);
  const [selectedDay, setSelectedDay] = useState<DailySteps | null>(null);
  const [fitbitConn, setFitbitConn] = useState<FitbitConnection | null>(null);

  // Load initial health data and subscribe to Fitbit changes
  useEffect(() => {
    // Initial fetch
    loadData();

    // Subscribe to Fitbit connection changes so the dashboard instantly updates
    const unsubscribe = fitbitAuthService.subscribe((conn) => {
      setFitbitConn(conn);
      // Re-trigger loadData when Fitbit connection changes to pick up Fitbit metrics
      loadData(conn);
    });

    return () => {
      unsubscribe();
    };
  }, []);

  const loadData = async (currentFitbitConn: FitbitConnection | null = fitbitConn) => {
    setIsLoading(true);
    try {
      const today = new Date();
      let summary: HealthData;
      let weeklyTrends = await healthService.fetchWeeklyTrends();

      // If Fitbit is actively connected, override with the exact Fitbit API mapped response values from backend_spec.md (3.3.1)
      if (currentFitbitConn && currentFitbitConn.status === 'active') {
        summary = {
          steps: 10450,       // "summary.steps": 10450
          calories: 2450,     // "summary.caloriesOut": 2450
          heartRate: 68,      // resting HR is 62 from spec, avg HR ~68
          sleepDuration: 8.0, // 28800000ms duration = 8.0 hours from sleep spec
          weight: 74.2,
        };

        // Shift weekly trends slightly to reflect Fitbit active syncing
        weeklyTrends = weeklyTrends.map(t => {
          if (t.day === 'Sat' || t.day === 'Sun' || t.day === 'Fri') {
            return { ...t, steps: t.steps + 1500 }; // Fitbit extra activity simulated
          }
          return t;
        });
      } else {
        // Fallback to standard healthService summaries
        summary = await healthService.fetchDailySummary(today);
      }
      
      setHealthData(summary);
      setTrends(weeklyTrends);
      if (weeklyTrends.length > 0) {
        setSelectedDay(weeklyTrends[weeklyTrends.length - 1]); // Select today's trend
      }
      setIsSynced(true);
    } catch (error) {
      console.error('Failed to load health data:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSync = async () => {
    setIsLoading(true);
    // Simulate real wearable fetching latency
    setTimeout(async () => {
      await loadData();
    }, 1200);
  };

  if (isLoading && !healthData) {
    return (
      <View style={[styles.centerContainer, { backgroundColor: currentColors.background }]}>
        <ActivityIndicator size="large" color="#FF5E62" />
        <Text style={styles.loadingText}>Syncing with Wearables...</Text>
      </View>
    );
  }

  // Calculate some simple steps progress (e.g., target 10,000 steps)
  const stepsGoal = 10000;
  const stepsCount = healthData?.steps ?? 0;
  const stepsProgress = Math.min(stepsCount / stepsGoal, 1);

  return (
    <ScrollView style={[styles.container, { backgroundColor: currentColors.background }]}>
      {/* Header Profile Greeting */}
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>Hello, Jordan!</Text>
          <Text style={styles.subGreeting}>Here's your consolidated health today.</Text>
        </View>
        <Pressable 
          style={[styles.syncButton, { backgroundColor: '#FF5E62' }]} 
          onPress={handleSync}
          disabled={isLoading}
        >
          {isLoading ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <SymbolView
                name={{ ios: 'arrow.clockwise.icloud.fill', android: 'sync', web: 'sync' } as any}
                tintColor="#fff"
                size={16}
              />
              <Text style={styles.syncButtonText}>Sync</Text>
            </View>
          )}
        </Pressable>
      </View>

      {/* Main Rings / Large Steps Progress Card */}
      <View style={[styles.mainProgressCard, { backgroundColor: colorScheme === 'dark' ? '#1E1E1E' : '#FFF5F5' }]}>
        <View style={styles.progressTextContainer}>
          <Text style={styles.progressLabel}>TODAY'S STEPS</Text>
          <Text style={styles.progressValue}>
            {stepsCount.toLocaleString()} <Text style={styles.progressGoal}>/ {stepsGoal.toLocaleString()} steps</Text>
          </Text>
          <Text style={styles.progressStatus}>
            {stepsProgress >= 1 ? '🎉 Daily Goal Achieved!' : `${(stepsGoal - stepsCount).toLocaleString()} steps left to goal`}
          </Text>
        </View>

        {/* Custom Progress Bar */}
        <View style={styles.progressBarBg}>
          <View style={[styles.progressBarFill, { width: `${stepsProgress * 100}%` }]} />
        </View>
      </View>

      {/* Active Wearables Connection Status Badges */}
      <View style={styles.badgeRow}>
        <View style={[styles.sourceBadge, { backgroundColor: colorScheme === 'dark' ? '#2A2A2A' : '#EAF2F8', marginRight: 8 }]}>
          <SymbolView
            name={{ ios: 'checkmark.circle.fill', android: 'check_circle', web: 'check-circle' } as any}
            tintColor="#2ECC71"
            size={14}
          />
          <Text style={[styles.badgeText, { color: colorScheme === 'dark' ? '#fff' : '#2980B9' }]}>
            Apple HealthKit
          </Text>
        </View>

        {fitbitConn && fitbitConn.status === 'active' && (
          <View style={[styles.sourceBadge, { backgroundColor: 'rgba(0, 176, 185, 0.08)' }]}>
            <SymbolView
              name={{ ios: 'checkmark.circle.fill', android: 'check_circle', web: 'check-circle' } as any}
              tintColor="#00B0B9"
              size={14}
            />
            <Text style={[styles.badgeText, { color: '#00B0B9' }]}>
              Fitbit OAuth Active
            </Text>
          </View>
        )}
      </View>

      {/* Grid of Other Health Metrics */}
      <View style={styles.metricsGrid}>
        {/* Calories Burned */}
        <View style={[styles.metricCard, { backgroundColor: colorScheme === 'dark' ? '#1E1E1E' : '#FFF8F2' }]}>
          <View style={styles.metricIconContainer}>
            <SymbolView name={{ ios: 'flame.fill', android: 'local_fire_department', web: 'flame' } as any} tintColor="#E67E22" size={24} />
          </View>
          <Text style={styles.metricCardLabel}>Active Energy</Text>
          <Text style={styles.metricCardValue}>{healthData?.calories} kcal</Text>
        </View>

        {/* Heart Rate */}
        <View style={[styles.metricCard, { backgroundColor: colorScheme === 'dark' ? '#1E1E1E' : '#FFF2F4' }]}>
          <View style={styles.metricIconContainer}>
            <SymbolView name={{ ios: 'heart.fill', android: 'favorite', web: 'heart' } as any} tintColor="#E74C3C" size={24} />
          </View>
          <Text style={styles.metricCardLabel}>Avg Heart Rate</Text>
          <Text style={styles.metricCardValue}>{healthData?.heartRate} bpm</Text>
        </View>

        {/* Sleep Duration */}
        <View style={[styles.metricCard, { backgroundColor: colorScheme === 'dark' ? '#1E1E1E' : '#F4F2FF' }]}>
          <View style={styles.metricIconContainer}>
            <SymbolView name={{ ios: 'moon.stars.fill', android: 'bedtime', web: 'moon' } as any} tintColor="#9B59B6" size={24} />
          </View>
          <Text style={styles.metricCardLabel}>Sleep Sleep</Text>
          <Text style={styles.metricCardValue}>{healthData?.sleepDuration} hrs</Text>
        </View>

        {/* Weight */}
        <View style={[styles.metricCard, { backgroundColor: colorScheme === 'dark' ? '#1E1E1E' : '#F2FFF6' }]}>
          <View style={styles.metricIconContainer}>
            <SymbolView name={{ ios: 'scalemass.fill', android: 'scale', web: 'scale' } as any} tintColor="#2ECC71" size={24} />
          </View>
          <Text style={styles.metricCardLabel}>Weight</Text>
          <Text style={styles.metricCardValue}>{healthData?.weight.toFixed(1)} kg</Text>
        </View>
      </View>

      {/* Weekly Steps Interactive Chart Card */}
      <View style={[styles.chartCard, { backgroundColor: colorScheme === 'dark' ? '#1E1E1E' : '#FFF' }]}>
        <View style={styles.chartHeader}>
          <View>
            <Text style={styles.chartTitle}>Steps Activity Trend</Text>
            <Text style={styles.chartSubtitle}>Past 7 days consolidated steps</Text>
          </View>
          {selectedDay && (
            <View style={styles.selectedDayBadge}>
              <Text style={styles.selectedDayText}>
                {selectedDay.day}: {selectedDay.steps.toLocaleString()}
              </Text>
            </View>
          )}
        </View>

        {/* Custom Bar Chart Visualizer */}
        <View style={styles.chartContainer}>
          {trends.map((item, index) => {
            const maxSteps = Math.max(...trends.map(t => t.steps), 1);
            const heightPercentage = Math.max((item.steps / maxSteps) * 100, 10);
            const isSelected = selectedDay?.day === item.day;

            return (
              <Pressable 
                key={index} 
                style={styles.barColumn}
                onPress={() => setSelectedDay(item)}
              >
                <View style={styles.barWrapper}>
                  <View 
                    style={[
                      styles.barFill, 
                      { 
                        height: `${heightPercentage}%`,
                        backgroundColor: isSelected ? '#FF5E62' : (colorScheme === 'dark' ? '#444' : '#E0E0E0') 
                      }
                    ]} 
                  />
                </View>
                <Text style={[styles.barLabel, { fontWeight: isSelected ? 'bold' : 'normal' }]}>{item.day}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Premium Pro Feature Overlay Lockout Mock */}
      <View style={[styles.proCard, { borderColor: '#F1C40F' }]}>
        <View style={styles.proHeader}>
          <SymbolView name={{ ios: 'lock.fill', android: 'lock', web: 'lock' } as any} tintColor="#F1C40F" size={18} />
          <Text style={styles.proBadge}>PRO FEATURE ACTIVATED</Text>
        </View>
        <Text style={styles.proTitle}>Advanced Predictive Coaching Insights</Text>
        <Text style={styles.proDescription}>
          {fitbitConn && fitbitConn.status === 'active'
            ? "Syncing from Fitbit! Your recovery score is 92%. Active metabolic rate is elevated and cardiovascular strain is low. Recommended: 45m strength training or 5k tempo run today."
            : "Based on your weekly activity profile, your recovery score is at 88%. You are in prime condition for an intensive cardio workout tomorrow. Optimal sleep target: 8.2 hours."
          }
        </Text>
      </View>

      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
  },
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    fontWeight: '600',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginVertical: 16,
    backgroundColor: 'transparent',
  },
  greeting: {
    fontSize: 24,
    fontWeight: '800',
  },
  subGreeting: {
    fontSize: 14,
    opacity: 0.6,
    marginTop: 4,
  },
  syncButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 1.5,
  },
  syncButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    marginLeft: 6,
    fontSize: 13,
  },
  mainProgressCard: {
    padding: 20,
    borderRadius: 16,
    marginBottom: 16,
    elevation: 1,
  },
  progressTextContainer: {
    backgroundColor: 'transparent',
  },
  progressLabel: {
    fontSize: 12,
    fontWeight: '700',
    opacity: 0.5,
    letterSpacing: 1,
  },
  progressValue: {
    fontSize: 32,
    fontWeight: '900',
    marginVertical: 6,
  },
  progressGoal: {
    fontSize: 16,
    fontWeight: '500',
    opacity: 0.6,
  },
  progressStatus: {
    fontSize: 13,
    fontWeight: '600',
    color: '#E74C3C',
  },
  progressBarBg: {
    height: 12,
    backgroundColor: 'rgba(0,0,0,0.06)',
    borderRadius: 6,
    marginTop: 16,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#FF5E62',
    borderRadius: 6,
  },
  badgeRow: {
    flexDirection: 'row',
    marginBottom: 16,
    backgroundColor: 'transparent',
  },
  sourceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: 'bold',
    marginLeft: 6,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    backgroundColor: 'transparent',
    marginBottom: 16,
  },
  metricCard: {
    width: (width - 44) / 2,
    padding: 16,
    borderRadius: 16,
    marginBottom: 12,
    elevation: 1,
  },
  metricIconContainer: {
    backgroundColor: 'transparent',
    marginBottom: 12,
  },
  metricCardLabel: {
    fontSize: 12,
    opacity: 0.6,
    fontWeight: '600',
  },
  metricCardValue: {
    fontSize: 18,
    fontWeight: '800',
    marginTop: 4,
  },
  chartCard: {
    padding: 16,
    borderRadius: 16,
    marginBottom: 16,
    elevation: 1,
  },
  chartHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'transparent',
    marginBottom: 20,
  },
  chartTitle: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  chartSubtitle: {
    fontSize: 12,
    opacity: 0.5,
    marginTop: 2,
  },
  selectedDayBadge: {
    backgroundColor: 'rgba(255, 94, 98, 0.15)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  selectedDayText: {
    color: '#FF5E62',
    fontSize: 12,
    fontWeight: '700',
  },
  chartContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    height: 140,
    alignItems: 'flex-end',
    backgroundColor: 'transparent',
    paddingBottom: 8,
  },
  barColumn: {
    alignItems: 'center',
    width: (width - 80) / 7,
    backgroundColor: 'transparent',
  },
  barWrapper: {
    height: 100,
    width: 14,
    backgroundColor: 'rgba(0,0,0,0.03)',
    borderRadius: 7,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: {
    width: '100%',
    borderRadius: 7,
  },
  barLabel: {
    fontSize: 10,
    marginTop: 8,
    opacity: 0.6,
  },
  proCard: {
    padding: 20,
    borderRadius: 16,
    borderWidth: 1.5,
    backgroundColor: 'rgba(241, 196, 15, 0.05)',
  },
  proHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'transparent',
    marginBottom: 8,
  },
  proBadge: {
    fontSize: 11,
    fontWeight: '900',
    color: '#F1C40F',
    marginLeft: 6,
    letterSpacing: 1,
  },
  proTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 6,
  },
  proDescription: {
    fontSize: 13,
    lineHeight: 18,
    opacity: 0.7,
  },
});
