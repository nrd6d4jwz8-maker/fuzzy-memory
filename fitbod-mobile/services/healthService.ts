import { Platform } from 'react-native';

export interface HealthData {
  steps: number;
  calories: number; // in kcal
  heartRate: number; // in bpm
  sleepDuration: number; // in hours
  weight: number; // in kg
}

export interface DailySteps {
  day: string; // e.g., 'Mon', 'Tue'
  steps: number;
}

class HealthService {
  private isMockMode: boolean = true;

  constructor() {
    // Enable mock mode by default on Web or Simulator/Expo Go to prevent crashes
    this.isMockMode = Platform.OS === 'web' || __DEV__;
  }

  setMockMode(enabled: boolean) {
    this.isMockMode = enabled;
  }

  getMockMode() {
    return this.isMockMode;
  }

  /**
   * Checks if HealthKit or Google Fit is available on the current device
   */
  async isAvailable(): Promise<boolean> {
    if (this.isMockMode) {
      return true;
    }

    if (Platform.OS === 'ios') {
      try {
        // Dynamic import to prevent crash on non-iOS or Expo Go
        const AppleHealthKit = require('react-native-health').default;
        return new Promise((resolve) => {
          AppleHealthKit.isAvailable((err: any, available: boolean) => {
            resolve(!err && available);
          });
        });
      } catch (e) {
        console.warn('react-native-health not available or linked.');
        return false;
      }
    } else if (Platform.OS === 'android') {
      try {
        const GoogleFit = require('react-native-google-fit').default;
        return GoogleFit.isAvailable || false;
      } catch (e) {
        console.warn('react-native-google-fit not available or linked.');
        return false;
      }
    }

    return false;
  }

  /**
   * Request permissions from Apple HealthKit or Google Fit / Health Connect
   */
  async requestPermissions(): Promise<boolean> {
    if (this.isMockMode) {
      return new Promise((resolve) => {
        setTimeout(() => resolve(true), 1000);
      });
    }

    if (Platform.OS === 'ios') {
      try {
        const AppleHealthKit = require('react-native-health').default;
        const permissions = {
          permissions: {
            read: [
              AppleHealthKit.Constants.Permissions.Steps,
              AppleHealthKit.Constants.Permissions.ActiveEnergyBurned,
              AppleHealthKit.Constants.Permissions.HeartRate,
              AppleHealthKit.Constants.Permissions.SleepAnalysis,
              AppleHealthKit.Constants.Permissions.Weight,
            ],
            write: []
          }
        };

        return new Promise((resolve) => {
          AppleHealthKit.initHealthKit(permissions, (error: string) => {
            if (error) {
              console.error('[HealthKit] Initialization failed:', error);
              resolve(false);
            } else {
              resolve(true);
            }
          });
        });
      } catch (e) {
        console.error('Failed to initialize Apple HealthKit:', e);
        return false;
      }
    } else if (Platform.OS === 'android') {
      try {
        const GoogleFit = require('react-native-google-fit').default;
        const options = {
          scopes: [
            'https://www.googleapis.com/auth/fitness.activity.read',
            'https://www.googleapis.com/auth/fitness.body.read',
            'https://www.googleapis.com/auth/fitness.sleep.read',
          ],
        };

        const result = await GoogleFit.authorize(options);
        return result.success || false;
      } catch (e) {
        console.error('Failed to initialize Google Fit:', e);
        return false;
      }
    }

    return false;
  }

  /**
   * Fetch daily summary for a specific date
   */
  async fetchDailySummary(date: Date): Promise<HealthData> {
    if (this.isMockMode) {
      // Return beautiful, randomized realistic mock data based on date
      const dayFactor = date.getDate() % 5;
      return {
        steps: 8420 + dayFactor * 930 - (date.getDay() === 0 ? 3000 : 0), // Sundays are lower steps!
        calories: 2150 + dayFactor * 140,
        heartRate: 68 + (date.getDate() % 3) * 4,
        sleepDuration: 7.2 + (dayFactor % 2 ? 0.8 : -0.5),
        weight: 74.5 + (date.getDate() % 4) * 0.1 - 0.2,
      };
    }

    const startOfDay = new Date(date.setHours(0, 0, 0, 0));
    const endOfDay = new Date(date.setHours(23, 59, 59, 999));

    const defaultData: HealthData = {
      steps: 0,
      calories: 0,
      heartRate: 0,
      sleepDuration: 0,
      weight: 0,
    };

    if (Platform.OS === 'ios') {
      try {
        const AppleHealthKit = require('react-native-health').default;
        
        const fetchSteps = () => new Promise<number>((resolve) => {
          AppleHealthKit.getStepCount({ date: startOfDay.toISOString() }, (err: any, results: any) => {
            resolve(err ? 0 : results?.value || 0);
          });
        });

        const fetchCalories = () => new Promise<number>((resolve) => {
          AppleHealthKit.getActiveEnergyBurned({ startDate: startOfDay.toISOString() }, (err: any, results: any[]) => {
            if (err || !results) resolve(0);
            const total = results.reduce((sum, item) => sum + (item.value || 0), 0);
            resolve(Math.round(total));
          });
        });

        const fetchHeartRate = () => new Promise<number>((resolve) => {
          AppleHealthKit.getHeartRateSamples({ startDate: startOfDay.toISOString() }, (err: any, results: any[]) => {
            if (err || !results || results.length === 0) resolve(0);
            const avg = results.reduce((sum, item) => sum + (item.value || 0), 0) / results.length;
            resolve(Math.round(avg));
          });
        });

        const [steps, calories, heartRate] = await Promise.all([
          fetchSteps(),
          fetchCalories(),
          fetchHeartRate()
        ]);

        return {
          steps,
          calories: calories || 1800, // Fallback to BMR-like active calories
          heartRate: heartRate || 72,
          sleepDuration: 7.5, // placeholder
          weight: 74.5 // placeholder
        };

      } catch (e) {
        console.error('Error fetching HealthKit data:', e);
        return defaultData;
      }
    } else if (Platform.OS === 'android') {
      try {
        const GoogleFit = require('react-native-google-fit').default;
        
        const stepsRes = await GoogleFit.getDailySteps(startOfDay);
        // Find bucket for daily steps
        let steps = 0;
        const stepsSource = stepsRes.find((s: any) => s.source === 'com.google.android.gms:estimated_steps');
        if (stepsSource && stepsSource.rawSteps && stepsSource.rawSteps.length > 0) {
          steps = stepsSource.rawSteps[0].steps || 0;
        }

        return {
          steps,
          calories: 2100, // mock fallback
          heartRate: 70, // mock fallback
          sleepDuration: 6.8, // mock fallback
          weight: 74.5, // mock fallback
        };
      } catch (e) {
        console.error('Error fetching Google Fit data:', e);
        return defaultData;
      }
    }

    return defaultData;
  }

  /**
   * Fetch weekly trends (steps over the last 7 days)
   */
  async fetchWeeklyTrends(): Promise<DailySteps[]> {
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const results: DailySteps[] = [];

    if (this.isMockMode) {
      const today = new Date();
      for (let i = 6; i >= 0; i--) {
        const date = new Date(today);
        date.setDate(today.getDate() - i);
        const dayName = days[date.getDay()];
        const stepMock = 6200 + (date.getDate() % 4) * 1400 + (date.getDay() === 6 || date.getDay() === 5 ? 2500 : 0); // Friday/Saturday are higher steps!
        results.push({
          day: dayName,
          steps: stepMock,
        });
      }
      return results;
    }

    // Return dummy empty list or implement native history if needed (pro features)
    // For local setup, we populate past 7 days steps
    const today = new Date();
    for (let i = 6; i >= 0; i--) {
      const date = new Date(today);
      date.setDate(today.getDate() - i);
      results.push({
        day: days[date.getDay()],
        steps: 0
      });
    }
    return results;
  }
}

export const healthService = new HealthService();
