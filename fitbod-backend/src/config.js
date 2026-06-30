// config.js - Centralized configuration
require('dotenv').config();

const config = {
  port: parseInt(process.env.PORT || '3000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  isDevelopment: process.env.NODE_ENV !== 'production',

  // Supabase
  supabase: {
    url: process.env.SUPABASE_URL,
    anonKey: process.env.SUPABASE_ANON_KEY,
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
    projectRef: process.env.SUPABASE_PROJECT_REF,
  },

  // Fitbit
  fitbit: {
    clientId: process.env.FITBIT_CLIENT_ID || 'FITBIT_CLIENT_ID_PLACEHOLDER',
    clientSecret: process.env.FITBIT_CLIENT_SECRET || 'FITBIT_CLIENT_SECRET_PLACEHOLDER',
    redirectUri: process.env.FITBIT_REDIRECT_URI || 'http://localhost:3000/oauth/fitbit/callback',
    authorizeUrl: 'https://www.fitbit.com/oauth2/authorize',
    tokenUrl: 'https://api.fitbit.com/oauth2/token',
    apiBaseUrl: 'https://api.fitbit.com/1',
    apiBaseUrlV12: 'https://api.fitbit.com/1.2',
    scopes: 'activity%20heartrate%20sleep%20profile%20weight',
  },

  // Security
  sessionSecret: process.env.SESSION_SECRET || 'dev-secret-change-in-production',

  // Feature flags
  mockFitbitAuth: process.env.MOCK_FITBIT_AUTH !== 'false',
  enableWebhookSignatureVerification: process.env.ENABLE_WEBHOOK_SIGNATURE_VERIFICATION === 'true',
};

// Validate critical config in production
if (config.isProduction) {
  const required = [
    ['SUPABASE_URL', config.supabase.url],
    ['SUPABASE_SERVICE_ROLE_KEY', config.supabase.serviceRoleKey],
    ['FITBIT_CLIENT_ID', config.fitbit.clientId],
    ['FITBIT_CLIENT_SECRET', config.fitbit.clientSecret],
    ['SESSION_SECRET', config.sessionSecret],
  ];

  for (const [name, value] of required) {
    if (!value || value.includes('PLACEHOLDER') || value.includes('your-')) {
      console.error(`FATAL: Missing or placeholder ${name} in production`);
      process.exit(1);
    }
  }
}

module.exports = config;