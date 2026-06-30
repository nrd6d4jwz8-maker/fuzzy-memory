// routes/index.js - Route aggregator
const express = require('express');
const oauthRoutes = require('./oauth');
const webhookRoutes = require('./webhooks');
const syncRoutes = require('./sync');
const healthRoutes = require('./health');

const router = express.Router();

// OAuth routes
router.use('/oauth', oauthRoutes);

// Webhook routes
router.use('/webhooks', webhookRoutes);

// Sync routes
router.use('/v1/sync', syncRoutes);

// Health data routes
router.use('/v1/health', healthRoutes);

// Health check
router.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'fitbod-api',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
  });
});

// Database status check
router.get('/db-check', async (_req, res) => {
  const { getAdminClient } = require('../db/client');
  try {
    const db = getAdminClient();
    const { data, error } = await db.from('health_daily_metrics').select('count', { count: 'exact', head: true });
    
    if (error && !error.message?.includes('relation')) {
      throw error;
    }

    res.json({
      connected: !error || error.message?.includes('mock'),
      note: error ? 'Using mock database (configure SUPABASE_URL for production)' : 'Supabase connected',
    });
  } catch (err) {
    res.json({
      connected: false,
      note: 'Database not available. Configure SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.',
      error: err.message,
    });
  }
});

module.exports = router;