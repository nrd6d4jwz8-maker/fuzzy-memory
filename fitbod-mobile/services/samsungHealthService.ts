import { Platform } from 'react-native';

export interface SamsungHealthRecord {
  id: string;
  type: 'activity' | 'sleep' | 'daily_metric';
  data: any;
}

export interface SamsungConnection {
  status: 'active' | 'inactive';
  lastSyncAt: string | null;
}

class SamsungHealthService {
  private connection: SamsungConnection = { status: 'inactive', lastSyncAt: null };
  private listeners: Set<(conn: SamsungConnection) => void> = new Set();

  subscribe(listener: (conn: SamsungConnection) => void) {
    this.listeners.add(listener);
    listener(this.connection);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    this.listeners.forEach(listener => listener(this.connection));
  }

  isConnected(): boolean {
    return this.connection.status === 'active';
  }

  async connect(): Promise<boolean> {
    // Simulate permission request for Health Connect
    return new Promise((resolve) => {
      setTimeout(() => {
        this.connection = {
          status: 'active',
          lastSyncAt: new Date().toISOString()
        };
        this.notify();
        resolve(true);
      }, 1000);
    });
  }

  disconnect() {
    this.connection = { status: 'inactive', lastSyncAt: null };
    this.notify();
  }

  /**
   * Simulates fetching data from Android Health Connect (Samsung Health)
   * and pushing it to the Fitbod Backend as per backend_spec.md Section 5.2.2
   */
  async syncWithBackend(): Promise<boolean> {
    if (!this.isConnected()) return false;

    console.log('[SamsungHealth] Starting client-mediated push to backend...');
    
    // 1. Prepare the Unified Sync Payload
    const payload = {
      provider: 'samsung',
      timezone: 'America/New_York',
      records: {
        activities: [
          {
            id: 'samsung_hc_act_' + Date.now(),
            type: 'running',
            startTime: new Date().toISOString(),
            endTime: new Date().toISOString(),
            durationSeconds: 2700,
            distanceMeters: 8000.0,
            energyKcal: 620.0,
            avgHeartRate: 158,
            maxHeartRate: 172,
            steps: 7200
          }
        ],
        sleep: [
          {
            id: 'samsung_hc_sl_' + Date.now(),
            startTime: new Date().toISOString(),
            endTime: new Date().toISOString(),
            durationSeconds: 28800,
            minutesAsleep: 440,
            minutesAwake: 40,
            stages: {
              deepSeconds: 5400,
              lightSeconds: 16200,
              remSeconds: 4800
            }
          }
        ],
        daily_metrics: {
          date: new Date().toISOString().split('T')[0],
          steps: 13400,
          calories: 2540.0,
          distance: 10500.0,
          activeMinutes: 65
        }
      }
    };

    // 2. Simulate POST /v1/sync/health-connect
    return new Promise((resolve) => {
      console.log('[SamsungHealth] POSTing payload to https://api.fitbod.com/v1/sync/health-connect');
      setTimeout(() => {
        this.connection.lastSyncAt = new Date().toISOString();
        this.notify();
        console.log('[SamsungHealth] Sync successful!');
        resolve(true);
      }, 1500);
    });
  }
}

export const samsungHealthService = new SamsungHealthService();
