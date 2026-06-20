import React, { useState, useEffect } from 'react';
import { StyleSheet, ScrollView, Image, Switch, Pressable, Alert, Platform, ActivityIndicator } from 'react-native';
import { Text, View } from '@/components/Themed';
import { SymbolView } from 'expo-symbols';
import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { fitbitAuthService, FitbitConnection } from '@/services/fitbitAuthService';
import * as Linking from 'expo-linking';

export default function ProfileScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const currentColors = Colors[colorScheme];

  // Subscription state: false = Free, true = Pro
  const [isPro, setIsPro] = useState<boolean>(false);

  // Wearable connection states
  const [connections, setConnections] = useState({
    appleHealth: true,
    googleFit: false,
    fitbit: false,
    garmin: true,
    samsung: false,
  });

  const [isAuthenticating, setIsAuthenticating] = useState<boolean>(false);
  const [fitbitConn, setFitbitConn] = useState<FitbitConnection | null>(null);

  // Subscribe to Fitbit connection changes
  useEffect(() => {
    const unsubscribe = fitbitAuthService.subscribe((conn) => {
      setFitbitConn(conn);
      setConnections(prev => ({
        ...prev,
        fitbit: conn !== null && conn.status === 'active'
      }));
    });

    // Set up deep linking listener for OAuth redirect handling
    const handleDeepLink = (event: { url: string }) => {
      console.log('[ProfileScreen] Deep link event caught:', event.url);
      if (event.url.includes('oauth/fitbit/callback')) {
        setIsAuthenticating(true);
        fitbitAuthService.handleRedirect(event.url).then(() => {
          setIsAuthenticating(false);
          Alert.alert("Success", "Your Fitbit account has been linked successfully via OAuth 2.0 with PKCE!", [{ text: "Awesome" }]);
        });
      }
    };

    const subscription = Linking.addEventListener('url', handleDeepLink);

    // Parse initial URL if app opened from deep link
    Linking.getInitialURL().then(url => {
      if (url && url.includes('oauth/fitbit/callback')) {
        setIsAuthenticating(true);
        fitbitAuthService.handleRedirect(url).then(() => {
          setIsAuthenticating(false);
        });
      }
    });

    return () => {
      unsubscribe();
      subscription.remove();
    };
  }, []);

  const toggleConnection = async (key: keyof typeof connections, name: string) => {
    if (key === 'fitbit') {
      if (fitbitConn && fitbitConn.status === 'active') {
        // Disconnect
        fitbitAuthService.disconnect();
        Alert.alert("Disconnected", "Fitbit connection revoked.", [{ text: "OK" }]);
      } else {
        // Connect Fitbit via OAuth
        setIsAuthenticating(true);
        const conn = await fitbitAuthService.initiateAuth();
        setIsAuthenticating(false);
        if (conn) {
          Alert.alert("Connected", "Successfully authenticated Fitbit!", [{ text: "OK" }]);
        }
      }
      return;
    }

    setConnections(prev => {
      const updated = { ...prev, [key]: !prev[key] };
      return updated;
    });
  };

  const simulateFitbitCallback = async () => {
    setIsAuthenticating(true);
    // Construct a simulated callback URL complete with mock code and state
    const simulatedRedirectUrl = Linking.createURL('oauth/fitbit/callback', {
      queryParams: {
        code: 'simulated_fitbit_oauth_auth_code_9831412_pkce',
        state: 'fitbod_simulated_session_state'
      }
    });

    console.log('[ProfileScreen] Simulating callback redirect URL:', simulatedRedirectUrl);
    
    setTimeout(async () => {
      const conn = await fitbitAuthService.handleRedirect(simulatedRedirectUrl);
      setIsAuthenticating(false);
      if (conn) {
        if (Platform.OS === 'web') {
          console.log('[ProfileScreen] Web: Fitbit successfully linked!');
        } else {
          Alert.alert(
            "OAuth Flow Simulated!",
            "Redirect received and handled successfully.\n\n" +
            "1. Verified PKCE State\n" +
            "2. Exchanged Code for Access Tokens (8 hour duration)\n" +
            "3. Established secure active Fitbit Connection sync profile.",
            [{ text: "Great!" }]
          );
        }
      }
    }, 1200);
  };

  const handleUpgrade = () => {
    setIsPro(true);
  };

  const handleDowngrade = () => {
    setIsPro(false);
  };

  return (
    <ScrollView style={[styles.container, { backgroundColor: currentColors.background }]}>
      {/* Profile Bio Header */}
      <View style={styles.profileHeader}>
        <View style={styles.avatarContainer}>
          <Image 
            source={{ uri: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=200&auto=format&fit=crop' }} 
            style={styles.avatar} 
          />
          {isPro && (
            <View style={styles.proBadgeContainer}>
              <Text style={styles.proBadgeText}>PRO</Text>
            </View>
          )}
        </View>
        <Text style={styles.userName}>Jordan Smith</Text>
        <Text style={styles.userBio}>Health & fitness enthusiast. Optimizing physical well-being through data-driven decisions.</Text>
      </View>

      {/* User Physical Stats Section */}
      <View style={styles.statsRow}>
        <View style={[styles.statBox, { backgroundColor: colorScheme === 'dark' ? '#1E1E1E' : '#F9F9F9' }]}>
          <Text style={styles.statLabel}>Height</Text>
          <Text style={styles.statValue}>180 cm</Text>
        </View>
        <View style={[styles.statBox, { backgroundColor: colorScheme === 'dark' ? '#1E1E1E' : '#F9F9F9' }]}>
          <Text style={styles.statLabel}>Weight</Text>
          <Text style={styles.statValue}>74.5 kg</Text>
        </View>
        <View style={[styles.statBox, { backgroundColor: colorScheme === 'dark' ? '#1E1E1E' : '#F9F9F9' }]}>
          <Text style={styles.statLabel}>Age</Text>
          <Text style={styles.statValue}>28 yrs</Text>
        </View>
      </View>

      {/* Subscription Tier Management Card */}
      <View style={[styles.subCard, { borderColor: isPro ? '#F1C40F' : '#E0E0E0' }]}>
        <View style={styles.subHeader}>
          <Text style={styles.subTitle}>Account Status</Text>
          <View style={[styles.tierBadge, { backgroundColor: isPro ? '#F1C40F' : '#E0E0E0' }]}>
            <Text style={[styles.tierBadgeText, { color: isPro ? '#000' : '#666' }]}>
              {isPro ? 'FITBOD PRO' : 'FITBOD FREE'}
            </Text>
          </View>
        </View>

        {!isPro ? (
          <View style={styles.proMarketingContainer}>
            <Text style={styles.proMarketingTitle}>Upgrade to Pro Coaching</Text>
            <Text style={styles.proMarketingDesc}>
              Unlock the full power of your fitness data:
            </Text>
            
            <View style={styles.featureItem}>
              <SymbolView name={{ ios: 'sparkles', android: 'auto_awesome', web: 'star' } as any} tintColor="#F1C40F" size={16} />
              <Text style={styles.featureText}>Advanced Predictive Analytics</Text>
            </View>
            <View style={styles.featureItem}>
              <SymbolView name={{ ios: 'chart.xyaxis.line', android: 'trending_up', web: 'chart-line' } as any} tintColor="#F1C40F" size={16} />
              <Text style={styles.featureText}>Unlimited Historical Data Trends</Text>
            </View>
            <View style={styles.featureItem}>
              <SymbolView name={{ ios: 'brain.head.profile', android: 'psychology', web: 'brain' } as any} tintColor="#F1C40F" size={16} />
              <Text style={styles.featureText}>Personalized Health Coaching Insights</Text>
            </View>

            <Pressable style={styles.upgradeBtn} onPress={handleUpgrade}>
              <Text style={styles.upgradeBtnText}>Upgrade to Pro - $9.99/mo</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.proMarketingContainer}>
            <Text style={styles.proMarketingTitle}>You have Pro access!</Text>
            <Text style={styles.proMarketingDesc}>
              All integrations, unlimited historical trends, and predictive analytics are active.
            </Text>
            <Pressable style={styles.downgradeBtn} onPress={handleDowngrade}>
              <Text style={styles.downgradeBtnText}>Cancel Subscription (Demo)</Text>
            </Pressable>
          </View>
        )}
      </View>

      {/* Wearables Integration Checklist Section */}
      <View style={styles.sectionContainer}>
        <Text style={styles.sectionTitle}>Connected Wearables</Text>
        <Text style={styles.sectionSubtitle}>Toggle which wearable devices feed health data into your dashboard.</Text>

        {isAuthenticating && (
          <View style={styles.authLoadingRow}>
            <ActivityIndicator size="small" color="#FF5E62" />
            <Text style={styles.authLoadingText}>Authorizing Fitbit Connection...</Text>
          </View>
        )}

        {/* Apple HealthKit */}
        <View style={[styles.wearableRow, { backgroundColor: colorScheme === 'dark' ? '#1E1E1E' : '#FFF' }]}>
          <View style={styles.wearableInfo}>
            <SymbolView name={{ ios: 'apple.logo', android: 'watch', web: 'apple' } as any} tintColor="#FF3B30" size={24} />
            <View style={styles.wearableTextContainer}>
              <Text style={styles.wearableName}>Apple HealthKit</Text>
              <Text style={styles.wearableStatus}>
                {connections.appleHealth ? 'Active' : 'Disconnected'}
              </Text>
            </View>
          </View>
          <Switch
            value={connections.appleHealth}
            onValueChange={() => toggleConnection('appleHealth', 'Apple HealthKit')}
            trackColor={{ false: '#767577', true: '#FF3B30' }}
          />
        </View>

        {/* Google Fit */}
        <View style={[styles.wearableRow, { backgroundColor: colorScheme === 'dark' ? '#1E1E1E' : '#FFF' }]}>
          <View style={styles.wearableInfo}>
            <SymbolView name={{ ios: 'sparkles', android: 'fitbit', web: 'google' } as any} tintColor="#34A853" size={24} />
            <View style={styles.wearableTextContainer}>
              <Text style={styles.wearableName}>Google Fit / Health Connect</Text>
              <Text style={styles.wearableStatus}>
                {connections.googleFit ? 'Active' : 'Disconnected'}
              </Text>
            </View>
          </View>
          <Switch
            value={connections.googleFit}
            onValueChange={() => toggleConnection('googleFit', 'Google Fit')}
            trackColor={{ false: '#767577', true: '#34A853' }}
          />
        </View>

        {/* Fitbit with OAuth Connect Button */}
        <View style={[styles.wearableRow, { backgroundColor: colorScheme === 'dark' ? '#1E1E1E' : '#FFF' }]}>
          <View style={styles.wearableInfo}>
            <SymbolView name={{ ios: 'square.grid.3x3.topleft.filled', android: 'grid_view', web: 'grid' } as any} tintColor="#00B0B9" size={24} />
            <View style={styles.wearableTextContainer}>
              <Text style={styles.wearableName}>Fitbit (OAuth 2.0 + PKCE)</Text>
              <Text style={[styles.wearableStatus, connections.fitbit && { color: '#00B0B9', fontWeight: 'bold' }]}>
                {connections.fitbit ? 'Connected (Synced)' : 'Disconnected (Tap to Connect)'}
              </Text>
            </View>
          </View>
          <Switch
            value={connections.fitbit}
            onValueChange={() => toggleConnection('fitbit', 'Fitbit')}
            trackColor={{ false: '#767577', true: '#00B0B9' }}
          />
        </View>

        {/* Interactive Callback Simulator helper for Testers */}
        {!connections.fitbit && (
          <Pressable style={styles.simulatorButton} onPress={simulateFitbitCallback}>
            <SymbolView name={{ ios: 'link.badge.plus', android: 'link', web: 'link' } as any} tintColor="#00B0B9" size={16} />
            <Text style={styles.simulatorButtonText}>Simulate Fitbit OAuth Callback Redirect</Text>
          </Pressable>
        )}

        {/* Garmin */}
        <View style={[styles.wearableRow, { backgroundColor: colorScheme === 'dark' ? '#1E1E1E' : '#FFF' }]}>
          <View style={styles.wearableInfo}>
            <SymbolView name={{ ios: 'waveform.path.ecg', android: 'gps_fixed', web: 'activity' } as any} tintColor="#000" size={24} />
            <View style={styles.wearableTextContainer}>
              <Text style={styles.wearableName}>Garmin Connect</Text>
              <Text style={styles.wearableStatus}>
                {connections.garmin ? 'Active' : 'Disconnected'}
              </Text>
            </View>
          </View>
          <Switch
            value={connections.garmin}
            onValueChange={() => toggleConnection('garmin', 'Garmin')}
            trackColor={{ false: '#767577', true: '#00509D' }}
          />
        </View>

        {/* Samsung Health */}
        <View style={[styles.wearableRow, { backgroundColor: colorScheme === 'dark' ? '#1E1E1E' : '#FFF' }]}>
          <View style={styles.wearableInfo}>
            <SymbolView name={{ ios: 'heart.text.square.fill', android: 'health_and_safety', web: 'heart' } as any} tintColor="#0381FE" size={24} />
            <View style={styles.wearableTextContainer}>
              <Text style={styles.wearableName}>Samsung Health</Text>
              <Text style={styles.wearableStatus}>
                {connections.samsung ? 'Active' : 'Disconnected'}
              </Text>
            </View>
          </View>
          <Switch
            value={connections.samsung}
            onValueChange={() => toggleConnection('samsung', 'Samsung Health')}
            trackColor={{ false: '#767577', true: '#0381FE' }}
          />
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
  profileHeader: {
    alignItems: 'center',
    marginVertical: 24,
    backgroundColor: 'transparent',
  },
  avatarContainer: {
    position: 'relative',
    backgroundColor: 'transparent',
    marginBottom: 16,
  },
  avatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 3,
    borderColor: '#FF5E62',
  },
  proBadgeContainer: {
    position: 'absolute',
    bottom: -4,
    right: -4,
    backgroundColor: '#F1C40F',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#fff',
  },
  proBadgeText: {
    color: '#000',
    fontSize: 10,
    fontWeight: '900',
  },
  userName: {
    fontSize: 22,
    fontWeight: '800',
    marginBottom: 8,
  },
  userBio: {
    fontSize: 13,
    textAlign: 'center',
    opacity: 0.6,
    paddingHorizontal: 24,
    lineHeight: 18,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: 'transparent',
    marginBottom: 24,
  },
  statBox: {
    flex: 1,
    padding: 12,
    borderRadius: 12,
    alignItems: 'center',
    marginHorizontal: 4,
  },
  statLabel: {
    fontSize: 11,
    opacity: 0.5,
    fontWeight: '700',
    marginBottom: 4,
  },
  statValue: {
    fontSize: 14,
    fontWeight: '800',
  },
  subCard: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1.5,
    backgroundColor: 'transparent',
    marginBottom: 24,
  },
  subHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'transparent',
    marginBottom: 16,
  },
  subTitle: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  tierBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  tierBadgeText: {
    fontSize: 10,
    fontWeight: '900',
  },
  proMarketingContainer: {
    backgroundColor: 'transparent',
  },
  proMarketingTitle: {
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 8,
  },
  proMarketingDesc: {
    fontSize: 13,
    opacity: 0.7,
    marginBottom: 12,
  },
  featureItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'transparent',
    marginVertical: 4,
  },
  featureText: {
    fontSize: 13,
    marginLeft: 10,
    opacity: 0.8,
  },
  upgradeBtn: {
    backgroundColor: '#FF5E62',
    padding: 12,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 16,
  },
  upgradeBtnText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 14,
  },
  downgradeBtn: {
    backgroundColor: '#E74C3C',
    padding: 12,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 16,
  },
  downgradeBtnText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 14,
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
  authLoadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 94, 98, 0.08)',
    marginBottom: 12,
  },
  authLoadingText: {
    marginLeft: 10,
    fontSize: 12,
    color: '#FF5E62',
    fontWeight: 'bold',
  },
  wearableRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderRadius: 16,
    marginBottom: 12,
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 1,
  },
  wearableInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  wearableTextContainer: {
    marginLeft: 14,
    backgroundColor: 'transparent',
  },
  wearableName: {
    fontSize: 14,
    fontWeight: '700',
  },
  wearableStatus: {
    fontSize: 11,
    opacity: 0.5,
    marginTop: 2,
  },
  simulatorButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#00B0B9',
    backgroundColor: 'rgba(0, 176, 185, 0.04)',
    marginBottom: 16,
  },
  simulatorButtonText: {
    marginLeft: 8,
    fontSize: 12,
    fontWeight: 'bold',
    color: '#00B0B9',
  },
});
