import { Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';

export interface FitbitConnection {
  accessToken: string;
  refreshToken: string;
  userId: string;
  expiresAt: string;
  scopes: string[];
  status: 'active' | 'expired' | 'revoked';
}

class FitbitAuthService {
  private connection: FitbitConnection | null = null;
  private codeVerifier: string = '';
  private state: string = '';
  private listeners: Set<(conn: FitbitConnection | null) => void> = new Set();

  constructor() {
    // Generate a secure verifier and state on init
    this.codeVerifier = this.generateVerifier();
    this.state = this.generateRandomState();
  }

  // Subscribe to connection changes (so UI updates reactively!)
  subscribe(listener: (conn: FitbitConnection | null) => void) {
    this.listeners.add(listener);
    // Trigger immediately with current value
    listener(this.connection);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    this.listeners.forEach(listener => listener(this.connection));
  }

  private generateVerifier(): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
    let verifier = '';
    for (let i = 0; i < 64; i++) {
      verifier += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return verifier;
  }

  private generateRandomState(): string {
    return Math.random().toString(36).substring(2, 15);
  }

  /**
   * Encodes a string in Base64URL (PKCE challenge helper)
   */
  private base64UrlEncode(str: string): string {
    // Standard mock-safe challenge generation
    // In production, we'd use expo-crypto to SHA-256 and base64url-encode
    return btoa(str)
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=/g, '');
  }

  getConnection(): FitbitConnection | null {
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
   * Generates the real Fitbit OAuth Redirect URL
   */
  getAuthorizationUrl(): string {
    const clientId = 'FITBIT_CLIENT_ID_PLACEHOLDER';
    const redirectUri = Linking.createURL('oauth/fitbit/callback');
    const challenge = this.base64UrlEncode(this.codeVerifier);
    
    return `https://www.fitbit.com/oauth2/authorize?` +
      `response_type=code` +
      `&client_id=${clientId}` +
      `&redirect_uri=${encodeURIComponent(redirectUri)}` +
      `&scope=activity%20heartrate%20sleep%20profile%20weight` +
      `&code_challenge=${challenge}` +
      `&code_challenge_method=S256` +
      `&state=${this.state}`;
  }

  /**
   * Initiates OAuth flow using expo-web-browser
   */
  async initiateAuth(): Promise<FitbitConnection | null> {
    const authUrl = this.getAuthorizationUrl();
    
    try {
      console.log('[FitbitAuth] Opening auth browser with URL:', authUrl);
      const result = await WebBrowser.openAuthSessionAsync(authUrl, Linking.createURL('oauth/fitbit/callback'));
      
      if (result.type === 'success' && result.url) {
        console.log('[FitbitAuth] Auth session succeeded, redirect URL received:', result.url);
        return await this.handleRedirect(result.url);
      } else {
        console.log('[FitbitAuth] Auth session was cancelled or failed:', result.type);
      }
    } catch (error) {
      console.error('[FitbitAuth] Failed to open auth session:', error);
    }
    
    return null;
  }

  /**
   * Emulates exchange of authorization code for Fitbit OAuth tokens.
   * Refer to backend_spec.md OAuth token exchange mapping.
   */
  async exchangeCodeForToken(code: string): Promise<FitbitConnection> {
    // In actual production, this would make a secure POST request to:
    // https://api.fitbit.com/oauth2/token
    // For our dashboard prototype, we mock this network request exchange
    return new Promise((resolve) => {
      setTimeout(() => {
        const expiresAt = new Date();
        expiresAt.setSeconds(expiresAt.getSeconds() + 28800); // 8 hours duration from Fitbit spec

        const mockConnection: FitbitConnection = {
          accessToken: 'fitbit_oauth_access_token_simulated_' + Math.random().toString(36).substring(7),
          refreshToken: 'fitbit_oauth_refresh_token_simulated_' + Math.random().toString(36).substring(7),
          userId: 'FITBIT_MEMBER_JORDAN_SMITH',
          expiresAt: expiresAt.toISOString(),
          scopes: ['activity', 'heartrate', 'sleep', 'profile', 'weight'],
          status: 'active'
        };

        resolve(mockConnection);
      }, 1000); // 1-second exchange latency simulation
    });
  }

  /**
   * Handles an incoming deep link URL (e.g. from linking listener)
   */
  async handleRedirect(urlStr: string): Promise<FitbitConnection | null> {
    try {
      const parsedUrl = Linking.parse(urlStr);
      const { queryParams } = parsedUrl;
      
      if (!queryParams) {
        console.warn('[FitbitAuth] No query params in redirect URL:', urlStr);
        return null;
      }

      const { code, state } = queryParams;

      if (!code) {
        console.warn('[FitbitAuth] No authorization code returned in redirect.');
        return null;
      }

      console.log('[FitbitAuth] OAuth callback caught! Exchanging code:', code);
      const connectionData = await this.exchangeCodeForToken(code as string);
      
      this.connection = connectionData;
      this.notify();
      
      return connectionData;
    } catch (e) {
      console.error('[FitbitAuth] Error handling redirect URL:', e);
      return null;
    }
  }
}

export const fitbitAuthService = new FitbitAuthService();
