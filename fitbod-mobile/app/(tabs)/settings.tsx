import React, { useState, useEffect } from 'react';
import { StyleSheet, ScrollView, Switch, Pressable, Platform, Alert } from 'react-native';
import { Text, View } from '@/components/Themed';
import { SymbolView } from 'expo-symbols';
import { healthService } from '@/services/healthService';
import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';

export default function SettingsScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const currentColors = Colors[colorScheme];

  // Settings State
  const [mockMode, setMockMode] = useState<boolean>(true);
  const [useMetric, setUseMetric] = useState<boolean>(true);
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(true);
  const [syncInterval, setSyncInterval] = useState<'manual' | 'hourly' | 'daily'>('hourly');

  // Load current mock mode state from healthService
  useEffect(() => {
    setMockMode(healthService.getMockMode());
  }, []);

  const handleToggleMockMode = (value: boolean) => {
    setMockMode(value);
    healthService.setMockMode(value);
    
    // Web safe announcement
    if (Platform.OS === 'web') {
      console.log(`Mock Mode changed to: ${value}`);
    } else {
      Alert.alert(
        "Data Source Changed",
        value 
          ? "The app is now running in Demo/Mock mode with simulated realistic health data."
          : "The app will now attempt to query your actual device HealthKit or Google Fit native storage.",
        [{ text: "OK" }]
      );
    }
  };

  return (
    <ScrollView style={[styles.container, { backgroundColor: currentColors.background }]}>
      {/* Settings Section: Developer options */}
      <View style={styles.sectionContainer}>
        <Text style={styles.sectionTitle}>Developer Settings</Text>
        <Text style={styles.sectionSubtitle}>Developer controls for testing and sandbox validation.</Text>

        <View style={[styles.settingRow, { backgroundColor: colorScheme === 'dark' ? '#1E1E1E' : '#FFF' }]}>
          <View style={styles.settingInfo}>
            <View style={[styles.iconContainer, { backgroundColor: 'rgba(230, 126, 34, 0.15)' }]}>
              <SymbolView name={{ ios: 'wrench.and.screwdriver.fill', android: 'build', web: 'build' } as any} tintColor="#E67E22" size={18} />
            </View>
            <View style={styles.textContainer}>
              <Text style={styles.settingName}>Demo Mock Data Mode</Text>
              <Text style={styles.settingDesc}>Use realistic simulated data for testing.</Text>
            </View>
          </View>
          <Switch
            value={mockMode}
            onValueChange={handleToggleMockMode}
            trackColor={{ false: '#767577', true: '#E67E22' }}
          />
        </View>
      </View>

      {/* Settings Section: Preferences */}
      <View style={styles.sectionContainer}>
        <Text style={styles.sectionTitle}>User Preferences</Text>
        <Text style={styles.sectionSubtitle}>Customize dashboard unit displays and alerts.</Text>

        {/* Units metric/imperial */}
        <View style={[styles.settingRow, { backgroundColor: colorScheme === 'dark' ? '#1E1E1E' : '#FFF' }]}>
          <View style={styles.settingInfo}>
            <View style={[styles.iconContainer, { backgroundColor: 'rgba(46, 204, 113, 0.15)' }]}>
              <SymbolView name={{ ios: 'scalemass.fill', android: 'straighten', web: 'ruler' } as any} tintColor="#2ECC71" size={18} />
            </View>
            <View style={styles.textContainer}>
              <Text style={styles.settingName}>Metric Units System</Text>
              <Text style={styles.settingDesc}>Display units in kg, cm, km instead of lbs, inches, miles.</Text>
            </View>
          </View>
          <Switch
            value={useMetric}
            onValueChange={setUseMetric}
            trackColor={{ false: '#767577', true: '#2ECC71' }}
          />
        </View>

        {/* Notifications */}
        <View style={[styles.settingRow, { backgroundColor: colorScheme === 'dark' ? '#1E1E1E' : '#FFF' }]}>
          <View style={styles.settingInfo}>
            <View style={[styles.iconContainer, { backgroundColor: 'rgba(52, 152, 219, 0.15)' }]}>
              <SymbolView name={{ ios: 'bell.fill', android: 'notifications', web: 'bell' } as any} tintColor="#3498DB" size={18} />
            </View>
            <View style={styles.textContainer}>
              <Text style={styles.settingName}>Push Notifications</Text>
              <Text style={styles.settingDesc}>Receive daily step goal reminders and coaching updates.</Text>
            </View>
          </View>
          <Switch
            value={notificationsEnabled}
            onValueChange={setNotificationsEnabled}
            trackColor={{ false: '#767577', true: '#3498DB' }}
          />
        </View>
      </View>

      {/* Settings Section: Wearable Sync Controls */}
      <View style={styles.sectionContainer}>
        <Text style={styles.sectionTitle}>Background Data Sync</Text>
        <Text style={styles.sectionSubtitle}>Define how frequently wearables fetch in the background.</Text>

        <View style={[styles.syncIntervalCard, { backgroundColor: colorScheme === 'dark' ? '#1E1E1E' : '#FFF' }]}>
          <Pressable 
            style={[styles.syncOption, syncInterval === 'manual' && styles.syncOptionSelected]} 
            onPress={() => setSyncInterval('manual')}
          >
            <Text style={[styles.syncOptionText, syncInterval === 'manual' && styles.syncOptionTextSelected]}>Manual</Text>
          </Pressable>
          
          <Pressable 
            style={[styles.syncOption, syncInterval === 'hourly' && styles.syncOptionSelected]} 
            onPress={() => setSyncInterval('hourly')}
          >
            <Text style={[styles.syncOptionText, syncInterval === 'hourly' && styles.syncOptionTextSelected]}>Hourly</Text>
          </Pressable>
          
          <Pressable 
            style={[styles.syncOption, syncInterval === 'daily' && styles.syncOptionSelected]} 
            onPress={() => setSyncInterval('daily')}
          >
            <Text style={[styles.syncOptionText, syncInterval === 'daily' && styles.syncOptionTextSelected]}>Daily</Text>
          </Pressable>
        </View>
      </View>

      {/* Settings Section: Legal / About Info */}
      <View style={styles.sectionContainer}>
        <Text style={styles.sectionTitle}>About Fitbod Dashboard</Text>
        <Text style={styles.sectionSubtitle}>App build version and licensing information.</Text>

        <View style={[styles.aboutCard, { backgroundColor: colorScheme === 'dark' ? '#1E1E1E' : '#F9F9F9' }]}>
          <View style={styles.aboutRow}>
            <Text style={styles.aboutLabel}>App Version</Text>
            <Text style={styles.aboutValue}>1.0.0 (Expo SDK 56)</Text>
          </View>
          <View style={styles.aboutRow}>
            <Text style={styles.aboutLabel}>Platform</Text>
            <Text style={styles.aboutValue}>{Platform.OS === 'ios' ? 'Apple iOS' : Platform.OS === 'android' ? 'Google Android' : 'Web Browser'}</Text>
          </View>
          <View style={styles.aboutRow}>
            <Text style={styles.aboutLabel}>Database Sync Status</Text>
            <Text style={styles.aboutValue}>Connected (Turso SQLite)</Text>
          </View>
        </View>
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
  sectionContainer: {
    backgroundColor: 'transparent',
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 4,
  },
  sectionSubtitle: {
    fontSize: 12,
    opacity: 0.5,
    marginBottom: 16,
  },
  settingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderRadius: 16,
    marginBottom: 8,
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 1,
  },
  settingInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    backgroundColor: 'transparent',
  },
  iconContainer: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textContainer: {
    marginLeft: 14,
    flex: 1,
    backgroundColor: 'transparent',
  },
  settingName: {
    fontSize: 14,
    fontWeight: '700',
  },
  settingDesc: {
    fontSize: 11,
    opacity: 0.5,
    marginTop: 2,
    lineHeight: 14,
  },
  syncIntervalCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 6,
    borderRadius: 16,
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 1,
  },
  syncOption: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 12,
    backgroundColor: 'transparent',
  },
  syncOptionSelected: {
    backgroundColor: '#FF5E62',
  },
  syncOptionText: {
    fontSize: 13,
    fontWeight: '600',
    opacity: 0.6,
  },
  syncOptionTextSelected: {
    color: '#fff',
    fontWeight: 'bold',
    opacity: 1,
  },
  aboutCard: {
    padding: 16,
    borderRadius: 16,
  },
  aboutRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    backgroundColor: 'transparent',
  },
  aboutLabel: {
    fontSize: 13,
    opacity: 0.6,
    fontWeight: '500',
  },
  aboutValue: {
    fontSize: 13,
    fontWeight: '700',
  },
});
