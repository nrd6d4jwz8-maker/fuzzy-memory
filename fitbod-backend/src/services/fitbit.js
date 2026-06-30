// services/fitbit.js - Fitbit API integration service
const crypto = require('crypto');
const config = require('../config');

/**
 * Generate PKCE code verifier and challenge per RFC 7636
 */
function generatePKCE() {
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto
    .createHash('sha256')
    .update(verifier)
    .digest('base64url');
  return { verifier, challenge };
}

/**
 * Build the Fitbit authorization URL for the OAuth 2.0 PKCE flow
 */
function buildAuthorizationUrl(state, codeChallenge) {
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: config.fitbit.clientId,
    redirect_uri: config.fitbit.redirectUri,
    scope: config.fitbit.scopes,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    state: state,
  });

  return `${config.fitbit.authorizeUrl}?${params.toString()}`;
}

/**
 * Exchange an authorization code for access/refresh tokens
 */
async function exchangeAuthorizationCode(code, codeVerifier) {
  const params = new URLSearchParams({
    client_id: config.fitbit.clientId,
    grant_type: 'authorization_code',
    redirect_uri: config.fitbit.redirectUri,
    code: code,
    code_verifier: codeVerifier,
  });

  const basicAuth = Buffer.from(
    `${config.fitbit.clientId}:${config.fitbit.clientSecret}`
  ).toString('base64');

  const response = await fetch(config.fitbit.tokenUrl, {
    method: 'POST',
    headers: {
      'Authorization': `Basic ${basicAuth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: params.toString(),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Fitbit token exchange failed: ${response.status} - ${errorBody}`);
  }

  const data = await response.json();

  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    token_type: data.token_type,
    expires_in: data.expires_in,
    expires_at: new Date(Date.now() + data.expires_in * 1000).toISOString(),
    scope: data.scope,
    user_id: data.user_id,
  };
}

/**
 * Refresh an expired access token
 */
async function refreshAccessToken(refreshToken) {
  const params = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
  });

  const basicAuth = Buffer.from(
    `${config.fitbit.clientId}:${config.fitbit.clientSecret}`
  ).toString('base64');

  const response = await fetch(config.fitbit.tokenUrl, {
    method: 'POST',
    headers: {
      'Authorization': `Basic ${basicAuth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: params.toString(),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Fitbit token refresh failed: ${response.status} - ${errorBody}`);
  }

  const data = await response.json();

  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token || refreshToken,
    expires_in: data.expires_in,
    expires_at: new Date(Date.now() + data.expires_in * 1000).toISOString(),
  };
}

/**
 * Fetch daily activity summary from Fitbit API
 */
async function fetchDailyActivity(accessToken, userId, date) {
  const dateStr = date || new Date().toISOString().split('T')[0];
  const url = `${config.fitbit.apiBaseUrl}/user/${userId}/activities/date/${dateStr}.json`;

  const response = await fetch(url, {
    headers: {
      'Authorization': `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    throw new Error(`Fitbit daily activity fetch failed: ${response.status}`);
  }

  return response.json();
}

/**
 * Fetch sleep data from Fitbit API
 */
async function fetchSleepData(accessToken, userId, date) {
  const dateStr = date || new Date().toISOString().split('T')[0];
  const url = `${config.fitbit.apiBaseUrlV12}/user/${userId}/sleep/date/${dateStr}.json`;

  const response = await fetch(url, {
    headers: {
      'Authorization': `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    throw new Error(`Fitbit sleep fetch failed: ${response.status}`);
  }

  return response.json();
}

/**
 * Map Fitbit daily activity API response to health_daily_metrics format
 */
function mapDailyActivityToMetrics(fitbitData) {
  const summary = fitbitData.summary || {};
  const distances = summary.distances || [];
  const totalDistance = distances.find(d => d.activity === 'total') || { distance: 0 };

  return {
    steps: summary.steps || 0,
    calories_burned: summary.caloriesOut || 0,
    active_minutes: summary.activeScore || 0,
    distance_meters: (totalDistance.distance || 0) * 1000,
    floors_climbed: summary.floors || 0,
    resting_heart_rate: summary.restingHeartRate || null,
    raw_payload: fitbitData,
  };
}

/**
 * Map Fitbit sleep API response to health_sleep_sessions format
 */
function mapSleepToSessions(fitbitSleepData) {
  const sessions = fitbitSleepData.sleep || [];
  return sessions.map(session => {
    const levels = session.levels || { summary: { deep: { minutes: 0 }, light: { minutes: 0 }, rem: { minutes: 0 }, wake: { minutes: 0 } } };
    const summary = levels.summary || {};
    
    return {
      external_sleep_id: String(session.logId),
      started_at: session.startTime,
      ended_at: session.endTime,
      duration_seconds: Math.floor((session.duration || 0) / 1000),
      minutes_asleep: (summary.deep?.minutes || 0) + (summary.light?.minutes || 0) + (summary.rem?.minutes || 0),
      minutes_awake: summary.wake?.minutes || 0,
      deep_sleep_seconds: (summary.deep?.minutes || 0) * 60,
      light_sleep_seconds: (summary.light?.minutes || 0) * 60,
      rem_sleep_seconds: (summary.rem?.minutes || 0) * 60,
      sleep_score: session.efficiency || null,
      raw_payload: session,
    };
  });
}

/**
 * Verify Fitbit webhook signature
 */
function verifyWebhookSignature(payload, signature, clientSecret) {
  if (!config.enableWebhookSignatureVerification) {
    return true; // Skip verification in dev mode
  }

  const expectedSignature = crypto
    .createHmac('sha256', clientSecret)
    .update(JSON.stringify(payload))
    .digest('base64');

  return crypto.timingSafeEqual(
    Buffer.from(signature),
    Buffer.from(expectedSignature)
  );
}

module.exports = {
  generatePKCE,
  buildAuthorizationUrl,
  exchangeAuthorizationCode,
  refreshAccessToken,
  fetchDailyActivity,
  fetchSleepData,
  mapDailyActivityToMetrics,
  mapSleepToSessions,
  verifyWebhookSignature,
};