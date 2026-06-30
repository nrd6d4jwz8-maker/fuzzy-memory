// routes/oauth.js - Fitbit OAuth 2.0 PKCE endpoints
const express = require('express');
const crypto = require('crypto');
const { getAdminClient } = require('../db/client');
const config = require('../config');
const { generatePKCE, buildAuthorizationUrl, exchangeAuthorizationCode, refreshAccessToken } = require('../services/fitbit');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

// In-memory PKCE verifier store (use Redis in production)
const verifierStore = new Map();

// Clean up expired verifiers every 10 minutes
setInterval(() => {
  const now = Date.now();
  for (const [key, value] of verifierStore) {
    if (value.expiresAt < now) {
      verifierStore.delete(key);
    }
  }
}, 600000);

/**
 * GET /oauth/fitbit/authorize
 * Step 1: Generate PKCE challenge and redirect user to Fitbit authorization page
 */
router.get('/fitbit/authorize', authenticate, async (req, res) => {
  try {
    const state = crypto.randomBytes(16).toString('hex');
    const { verifier, challenge } = generatePKCE();

    // Store verifier with state for callback
    verifierStore.set(state, {
      verifier,
      userId: req.userId,
      expiresAt: Date.now() + 10 * 60 * 1000, // 10 minute expiry
    });

    const authUrl = buildAuthorizationUrl(state, challenge);

    // In mock mode, return the auth URL directly for testing
    if (config.mockFitbitAuth) {
      return res.json({
        state,
        code_challenge: challenge,
        authorization_url: authUrl,
        redirect_uri: config.fitbit.redirectUri,
        // For testing: provide the verifier so callbacks can be simulated
        code_verifier: verifier,
      });
    }

    // In production, redirect the user to Fitbit
    res.redirect(302, authUrl);
  } catch (err) {
    console.error('OAuth authorize error:', err);
    res.status(500).json({
      error: 'oauth_error',
      message: 'Failed to initiate Fitbit authorization',
    });
  }
});

/**
 * GET /oauth/fitbit/callback
 * Step 2: Handle the OAuth callback from Fitbit, exchange code for tokens
 */
router.get('/fitbit/callback', async (req, res) => {
  try {
    const { code, state, error: oauthError } = req.query;

    if (oauthError) {
      return res.status(400).json({
        error: 'oauth_denied',
        message: `Fitbit authorization denied: ${oauthError}`,
      });
    }

    if (!code || !state) {
      return res.status(400).json({
        error: 'invalid_request',
        message: 'Missing authorization code or state parameter',
      });
    }

    // Retrieve and validate state/verifier
    const stored = verifierStore.get(state);
    if (!stored) {
      return res.status(400).json({
        error: 'invalid_state',
        message: 'Invalid or expired state parameter. Please re-initiate authorization.',
      });
    }

    verifierStore.delete(state);

    // Exchange code for tokens
    const tokenResponse = await exchangeAuthorizationCode(code, stored.verifier);

    // Store the connection in the database
    const db = getAdminClient();
    const connectionPayload = {
      user_id: stored.userId,
      provider: 'fitbit',
      external_user_id: tokenResponse.user_id,
      access_token: tokenResponse.access_token,
      refresh_token: tokenResponse.refresh_token,
      token_type: tokenResponse.token_type,
      expires_at: tokenResponse.expires_at,
      connection_status: 'active',
      last_sync_at: new Date().toISOString(),
    };

    const { data, error } = await db
      .from('wearable_connections')
      .upsert(connectionPayload, {
        onConflict: 'user_id, provider',
        ignoreDuplicates: false,
      })
      .select()
      .single();

    if (error) {
      console.error('Failed to save Fitbit connection:', error.message);
      return res.status(500).json({
        error: 'database_error',
        message: 'Failed to save Fitbit connection',
      });
    }

    // Redirect to the app with success
    const appRedirectUrl = `fitbod://oauth/fitbit/callback?success=true&provider=fitbit`;
    
    // Fallback for web: return JSON
    if (req.headers.accept?.includes('application/json') || config.mockFitbitAuth) {
      return res.json({
        success: true,
        provider: 'fitbit',
        connection_id: data.id,
        expires_at: data.expires_at,
        message: 'Fitbit connected successfully!',
      });
    }

    res.redirect(302, appRedirectUrl);
  } catch (err) {
    console.error('OAuth callback error:', err);
    res.status(500).json({
      error: 'oauth_error',
      message: `Fitbit token exchange failed: ${err.message}`,
    });
  }
});

/**
 * POST /oauth/fitbit/refresh
 * Step 3: Refresh an expired Fitbit access token
 */
router.post('/fitbit/refresh', authenticate, async (req, res) => {
  try {
    const db = getAdminClient();

    // Find the user's Fitbit connection
    const { data: connections, error: findError } = await db
      .from('wearable_connections')
      .select('*')
      .eq('user_id', req.userId)
      .eq('provider', 'fitbit')
      .eq('connection_status', 'active');

    if (findError || !connections || connections.length === 0) {
      return res.status(404).json({
        error: 'not_connected',
        message: 'No active Fitbit connection found for this user',
      });
    }

    const connection = connections[0];

    if (!connection.refresh_token) {
      return res.status(400).json({
        error: 'no_refresh_token',
        message: 'No refresh token available. Please re-connect Fitbit.',
      });
    }

    // Refresh the token
    const refreshed = await refreshAccessToken(connection.refresh_token);

    // Update the stored connection
    const { error: updateError } = await db
      .from('wearable_connections')
      .update({
        access_token: refreshed.access_token,
        refresh_token: refreshed.refresh_token,
        expires_at: refreshed.expires_at,
        updated_at: new Date().toISOString(),
      })
      .eq('id', connection.id);

    if (updateError) {
      console.error('Failed to update refreshed token:', updateError.message);
      return res.status(500).json({
        error: 'database_error',
        message: 'Failed to update token',
      });
    }

    res.json({
      success: true,
      message: 'Token refreshed successfully',
      expires_at: refreshed.expires_at,
    });
  } catch (err) {
    console.error('Token refresh error:', err);
    res.status(500).json({
      error: 'refresh_error',
      message: `Failed to refresh token: ${err.message}`,
    });
  }
});

/**
 * DELETE /oauth/fitbit/disconnect
 * Disconnect Fitbit for the authenticated user
 */
router.delete('/fitbit/disconnect', authenticate, async (req, res) => {
  try {
    const db = getAdminClient();

    const { error } = await db
      .from('wearable_connections')
      .update({
        connection_status: 'revoked',
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', req.userId)
      .eq('provider', 'fitbit');

    if (error) {
      console.error('Failed to disconnect Fitbit:', error.message);
      return res.status(500).json({
        error: 'database_error',
        message: 'Failed to disconnect Fitbit',
      });
    }

    res.json({
      success: true,
      message: 'Fitbit disconnected successfully',
    });
  } catch (err) {
    console.error('Disconnect error:', err);
    res.status(500).json({
      error: 'disconnect_error',
      message: err.message,
    });
  }
});

/**
 * GET /oauth/fitbit/status
 * Check Fitbit connection status for the authenticated user
 */
router.get('/fitbit/status', authenticate, async (req, res) => {
  try {
    const db = getAdminClient();

    const { data, error } = await db
      .from('wearable_connections')
      .select('id, provider, external_user_id, connection_status, last_sync_at, expires_at, scopes')
      .eq('user_id', req.userId)
      .eq('provider', 'fitbit')
      .maybeSingle();

    if (error) {
      console.error('Failed to check connection status:', error.message);
      return res.status(500).json({
        error: 'database_error',
        message: 'Failed to check connection status',
      });
    }

    res.json({
      connected: !!data && data.connection_status === 'active',
      connection: data || null,
    });
  } catch (err) {
    console.error('Status check error:', err);
    res.status(500).json({ error: 'internal_error', message: err.message });
  }
});

module.exports = router;