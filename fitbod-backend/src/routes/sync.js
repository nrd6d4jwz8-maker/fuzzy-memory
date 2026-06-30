// routes/sync.js - Health data sync endpoints (client-mediated push)
const express = require('express');
const { getAdminClient } = require('../db/client');
const { authenticate } = require('../middleware/auth');
const { upsertActivities, upsertDailyMetrics, upsertSleepSessions, logSyncAudit } = require('../services/sync');

const router = express.Router();

/**
 * POST /v1/sync/health-connect
 * Mobile client pushes structured health metrics from Health Connect / Apple Health
 * 
 * Payload format (per backend_spec.md Section 5.2.2):
 * {
 *   "provider": "samsung",
 *   "timezone": "America/New_York",
 *   "records": {
 *     "activities": [...],
 *     "sleep": [...],
 *     "daily_metrics": {...}
 *   }
 * }
 */
router.post('/health-connect', authenticate, async (req, res) => {
  try {
    const { provider, records } = req.body;

    if (!provider || !records) {
      return res.status(400).json({
        error: 'invalid_payload',
        message: 'Missing required fields: provider, records',
      });
    }

    // Validate provider
    const validProviders = ['fitbit', 'garmin', 'samsung', 'apple_healthkit', 'google_fit'];
    if (!validProviders.includes(provider)) {
      return res.status(400).json({
        error: 'invalid_provider',
        message: `Provider must be one of: ${validProviders.join(', ')}`,
      });
    }

    const userId = req.userId;
    let totalRecords = 0;

    // Process activities
    if (records.activities && records.activities.length > 0) {
      const mappedActivities = records.activities.map(a => ({
        external_activity_id: a.id || a.external_activity_id,
        name: a.name || `${a.type || 'workout'} via ${provider}`,
        activity_type: a.type || a.activity_type || 'unknown',
        started_at: a.startTime || a.started_at || a.startedAt,
        ended_at: a.endTime || a.ended_at || a.endedAt,
        duration_seconds: a.durationSeconds || a.duration_seconds || 0,
        active_duration_seconds: a.activeDurationSeconds || a.active_duration_seconds || null,
        distance_meters: a.distanceMeters || a.distance_meters || null,
        calories_burned: a.energyKcal || a.caloriesBurned || a.calories_burned || null,
        heart_rate_avg: a.avgHeartRate || a.averageHeartRate || a.heart_rate_avg || null,
        heart_rate_max: a.maxHeartRate || a.heart_rate_max || null,
        steps: a.steps || null,
      }));

      await upsertActivities(userId, provider, mappedActivities);
      totalRecords += mappedActivities.length;
    }

    // Process sleep sessions
    if (records.sleep && records.sleep.length > 0) {
      const mappedSleep = records.sleep.map(s => ({
        external_sleep_id: s.id || s.external_sleep_id,
        started_at: s.startTime || s.started_at || s.startedAt,
        ended_at: s.endTime || s.ended_at || s.endedAt,
        duration_seconds: s.durationSeconds || s.duration_seconds || 0,
        minutes_asleep: s.minutesAsleep || s.minutes_asleep || 0,
        minutes_awake: s.minutesAwake || s.minutes_awake || 0,
        deep_sleep_seconds: s.stages?.deepSeconds || s.deepSleepSeconds || s.deep_sleep_seconds || null,
        light_sleep_seconds: s.stages?.lightSeconds || s.lightSleepSeconds || s.light_sleep_seconds || null,
        rem_sleep_seconds: s.stages?.remSeconds || s.remSleepSeconds || s.rem_sleep_seconds || null,
        sleep_score: s.sleepScore || s.sleep_score || null,
      }));

      await upsertSleepSessions(userId, provider, mappedSleep);
      totalRecords += mappedSleep.length;
    }

    // Process daily metrics
    if (records.daily_metrics) {
      const dm = records.daily_metrics;
      await upsertDailyMetrics(userId, provider, {
        metric_date: dm.date || dm.metric_date || dm.metricDate,
        steps: dm.steps || 0,
        calories_burned: dm.calories || dm.caloriesBurned || dm.calories_burned || 0,
        active_minutes: dm.activeMinutes || dm.active_minutes || 0,
        distance_meters: dm.distance || dm.distanceMeters || dm.distance_meters || 0,
      });
      totalRecords++;
    }

    // Log the sync event
    await logSyncAudit(userId, provider, 'client_push', 'success', totalRecords);

    res.json({
      success: true,
      provider,
      records_synced: totalRecords,
      message: `Successfully synced ${totalRecords} record(s) from ${provider}`,
    });
  } catch (err) {
    console.error('Health Connect sync error:', err);

    // Log failure
    try {
      await logSyncAudit(
        req.userId,
        req.body?.provider || 'unknown',
        'client_push',
        'failed',
        0,
        err.message
      );
    } catch (_) {}

    res.status(500).json({
      error: 'sync_error',
      message: `Data sync failed: ${err.message}`,
    });
  }
});

module.exports = router;