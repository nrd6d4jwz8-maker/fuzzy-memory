import { Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';

export interface GarminConnection {
  oauthToken: string;
  oauthTokenSecret: string;
  userId: string;
  status: 'active' | 'revoked';
  lastSyncAt: string;
}

class GarminAuthService {
  private connection: GarminConnection | null = null;
  private listeners: Set<(conn: GarminConnection | null) => void> = new Set();

  // Subscribe to connection changes
  subscribe(listener: (conn: GarminConnection | null) => void) {
    this.listeners.add(listener);
    listener(this.connection);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    this.listeners.forEach(listener => listener(this.connection));
  }

  getConnection(): GarminConnection | null {
    return this.connection;
  }

  isConnected(): boolean {
    return this.connection !== null && this.connection.status === 'active';
  }

  disconnect() {
    this.connection = null;
    this.notify();
  }

  /**
   * Generates a mock OAuth 1.0a Authorization URL for Garmin
   * Step 1 (Request Token) would have happened on backend
   */
  getAuthorizationUrl(): string {
    const oauthToken = 'GARMIN_REQUEST_TOKEN_MOCK_' + Math.random().toString(36).substring(7);
    // In OAuth 1.0a, we redirect to Garmin's oauthConfirm page
    return `https://connect.garmin.com/oauthConfirm?oauth_token=${oauthToken}`;
  }

  /**
   * Initiates Garmin OAuth 1.0a flow
   */
  async initiateAuth(): Promise<GarminConnection | null> {
    const authUrl = this.getAuthorizationUrl();
    
    try {
      console.log('[GarminAuth] Opening Garmin auth browser:', authUrl);
      // We expect redirect back to our callback with oauth_token and oauth_verifier
      const result = await WebBrowser.openAuthSessionAsync(authUrl, Linking.createURL('oauth/garmin/callback'));
      
      if (result.type === 'success' && result.url) {
        return await this.handleRedirect(result.url);
      }
    } catch (error) {
      console.error('[GarminAuth] Failed to open Garmin auth session:', error);
    }
    
    return null;
  }

  /**
   * Mock exchange of oauth_verifier for permanent Access Tokens (Step 3 of OAuth 1.0a)
   */
  async exchangeVerifierForToken(verifier: string): Promise<GarminConnection> {
    return new Promise((resolve) => {
      setTimeout(() => {
        const mockConnection: GarminConnection = {
          oauthToken: 'garmin_permanent_access_token_' + Math.random().toString(36).substring(7),
          oauthTokenSecret: 'garmin_permanent_secret_' + Math.random().toString(36).substring(7),
          userId: 'GARMIN_USER_88294',
          status: 'active',
          lastSyncAt: new Date().toISOString()
        };
        resolve(mockConnection);
      }, 1000);
    });
  }

  /**
   * Handles incoming deep link for Garmin callback
   */
  async handleRedirect(urlStr: string): Promise<GarminConnection | null> {
    try {
      const parsedUrl = Linking.parse(urlStr);
      const { queryParams } = parsedUrl;
      
      if (!queryParams) return null;

      const { oauth_token, oauth_verifier } = queryParams;

      if (!oauth_verifier) {
        console.warn('[GarminAuth] No oauth_verifier returned.');
        return null;
      }

      console.log('[GarminAuth] Garmin callback received. Exchanging verifier:', oauth_verifier);
      const connectionData = await this.exchangeVerifierForToken(oauth_verifier as string);
      
      this.connection = connectionData;
      this.notify();
      
      return connectionData;
    } catch (e) {
      console.error('[GarminAuth] Error handling Garmin redirect:', e);
      return null;
    }
  }
}

export const garminAuthService = new GarminAuthService();
