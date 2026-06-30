// routes/health.js - Health data query endpoints for frontend consumption
const express = require('express');
const { getAdminClient } = require('../db/client');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

/**
 * GET /v1/health/daily-metrics?provider=fitbit&start_date=2026-06-01&end_date=2026-06-20
 * Query daily metrics for the authenticated user
 */
router.get('/daily-metrics', authenticate, async (req, res) => {
  try {
    const { provider, start_date, end_date, limit = 30 } = req.query;
    const db = getAdminClient();

    let query = db
      .from('health_daily_metrics')
      .select('*')
      .eq('user_id', req.userId)
      .order('metric_date', { ascending: false })
      .limit(Math.min(parseInt(limit) || 30, 365));

    if (provider) {
      query = query.eq('provider', provider);
    }

    if (start_date) {
      query = query.gte('metric_date', start_date);
    }

    if (end_date) {
      query = query.lte('metric_date', end_date);
    }

    const { data, error } = await query;

    if (error) {
      console.error('Failed to fetch daily metrics:', error.message);
      return res.status(500).json({ error: 'database_error', message: 'Failed to fetch data' });
    }

    res.json({ data: data || [], total: (data || []).length });
  } catch (err) {
    console.error('Daily metrics error:', err);
    res.status(500).json({ error: 'internal_error', message: err.message });
  }
});

/**
 * GET /v1/health/activities?provider=fitbit&start_date=...&end_date=...
 * Query workout/activity records
 */
router.get('/activities', authenticate, async (req, res) => {
  try {
    const { provider, start_date, end_date, limit = 50 } = req.query;
    const db = getAdminClient();

    let query = db
      .from('health_activities')
      .select('*')
      .eq('user_id', req.userId)
      .order('started_at', { ascending: false })
      .limit(Math.min(parseInt(limit) || 50, 200));

    if (provider) {
      query = query.eq('provider', provider);
    }
    if (start_date) {
      query = query.gte('started_at', start_date);
    }
    if (end_date) {
      query = query.lte('started_at', end_date);
    }

    const { data, error } = await query;

    if (error) {
      return res.status(500).json({ error: 'database_error', message: 'Failed to fetch data' });
    }

    res.json({ data: data || [], total: (data || []).length });
  } catch (err) {
    res.status(500).json({ error: 'internal_error', message: err.message });
  }
});

/**
 * GET /v1/health/sleep?provider=fitbit&start_date=...&end_date=...
 * Query sleep sessions
 */
router.get('/sleep', authenticate, async (req, res) => {
  try {
    const { provider, start_date, end_date, limit = 30 } = req.query;
    const db = getAdminClient();

    let query = db
      .from('health_sleep_sessions')
      .select('*')
      .eq('user_id', req.userId)
      .order('started_at', { ascending: false })
      .limit(Math.min(parseInt(limit) || 30, 90));

    if (provider) {
      query = query.eq('provider', provider);
    }
    if (start_date) {
      query = query.gte('started_at', start_date);
    }
    if (end_date) {
      query = query.lte('started_at', end_date);
    }

    const { data, error } = await query;

    if (error) {
      return res.status(500).json({ error: 'database_error', message: 'Failed to fetch data' });
    }

    res.json({ data: data || [], total: (data || []).length });
  } catch (err) {
    res.status(500).json({ error: 'internal_error', message: err.message });
  }
});

/**
 * GET /v1/health/biometrics?metric_type=weight&limit=10
 * Query biometric measurements
 */
router.get('/biometrics', authenticate, async (req, res) => {
  try {
    const { metric_type, provider, limit = 20 } = req.query;
    const db = getAdminClient();

    let query = db
      .from('health_biometrics')
      .select('*')
      .eq('user_id', req.userId)
      .order('recorded_at', { ascending: false })
      .limit(Math.min(parseInt(limit) || 20, 100));

    if (metric_type) {
      query = query.eq('metric_type', metric_type);
    }
    if (provider) {
      query = query.eq('provider', provider);
    }

    const { data, error } = await query;

    if (error) {
      return res.status(500).json({ error: 'database_error', message: 'Failed to fetch data' });
    }

    res.json({ data: data || [], total: (data || []).length });
  } catch (err) {
    res.status(500).json({ error: 'internal_error', message: err.message });
  }
});

/**
 * GET /v1/health/connections
 * List the user's wearable connections
 */
router.get('/connections', authenticate, async (req, res) => {
  try {
    const db = getAdminClient();

    const { data, error } = await db
      .from('wearable_connections')
      .select('id, provider, external_user_id, connection_status, last_sync_at, expires_at, scopes')
      .eq('user_id', req.userId);

    if (error) {
      return res.status(500).json({ error: 'database_error', message: 'Failed to fetch connections' });
    }

    res.json({ data: data || [] });
  } catch (err) {
    res.status(500).json({ error: 'internal_error', message: err.message });
  }
});

/**
 * GET /v1/health/dashboard-summary
 * Aggregated summary for the dashboard (latest daily metrics + recent activities)
 */
router.get('/dashboard-summary', authenticate, async (req, res) => {
  try {
    const db = getAdminClient();

    // Get latest daily metrics
    const { data: metrics } = await db
      .from('health_daily_metrics')
      .select('*')
      .eq('user_id', req.userId)
      .order('metric_date', { ascending: false })
      .limit(7);

    // Get recent activities
    const { data: activities } = await db
      .from('health_activities')
      .select('*')
      .eq('user_id', req.userId)
      .order('started_at', { ascending: false })
      .limit(10);

    // Get connected providers
    const { data: connections } = await db
      .from('wearable_connections')
      .select('provider, connection_status, last_sync_at')
      .eq('user_id', req.userId);

    res.json({
      daily_metrics: metrics || [],
      recent_activities: activities || [],
      connections: connections || [],
    });
  } catch (err) {
    console.error('Dashboard summary error:', err);
    res.status(500).json({ error: 'internal_error', message: err.message });
  }
});

module.exports = router;