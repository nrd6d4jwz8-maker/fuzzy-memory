// routes/webhooks.js - Wearable platform webhook receivers
const express = require('express');
const crypto = require('crypto');
const config = require('../config');
const { getAdminClient } = require('../db/client');
const { verifyWebhookSignature, fetchDailyActivity, fetchSleepData, mapDailyActivityToMetrics, mapSleepToSessions } = require('../services/fitbit');
const { upsertActivities, upsertDailyMetrics, upsertSleepSessions, logSyncAudit } = require('../services/sync');

const router = express.Router();

// ==========================================
// FITBIT WEBHOOK ENDPOINTS
// ==========================================

/**
 * GET /webhooks/fitbit
 * Fitbit subscription verification endpoint
 * Fitbit sends a GET with ?verify=verification_code to verify domain ownership
 */
router.get('/fitbit', (req, res) => {
  const { verify } = req.query;
  
  if (verify) {
    console.log(`Fitbit webhook verification request received: ${verify}`);
    // Respond with 204 as per Fitbit spec to confirm domain ownership
    return res.status(204).end();
  }
  
  // If no verify param, respond 404 as per spec
  res.status(404).json({ error: 'not_found', message: 'Verification code required' });
});

/**
 * POST /webhooks/fitbit
 * Receive Fitbit event notifications (lightweight ping)
 * Fitbit sends a POST containing collectionType and date for updated data
 */
router.post('/fitbit', express.json(), async (req, res) => {
  try {
    // Verify signature (skip in dev mode)
    const signature = req.headers['x-fitbit-signature'];
    if (!verifyWebhookSignature(req.body, signature, config.fitbit.clientSecret)) {
      console.warn('Invalid Fitbit webhook signature');
      return res.status(401).json({ error: 'invalid_signature' });
    }

    const events = Array.isArray(req.body) ? req.body : [req.body];
    console.log(`Received ${events.length} Fitbit webhook event(s)`);

    // Process each event asynchronously
    for (const event of events) {
      const { collectionType, date, ownerId } = event;

      if (!collectionType || !ownerId) {
        console.warn('Invalid webhook event payload:', event);
        continue;
      }

      // Look up the user's connection by Fitbit's external_user_id
      const db = getAdminClient();
      const { data: connections } = await db
        .from('wearable_connections')
        .select('*')
        .eq('provider', 'fitbit')
        .eq('external_user_id', ownerId)
        .eq('connection_status', 'active');

      if (!connections || connections.length === 0) {
        console.warn(`No active Fitbit connection found for user ${ownerId}`);
        continue;
      }

      for (const connection of connections) {
        try {
          await logSyncAudit(
            connection.user_id,
            'fitbit',
            'webhook',
            'in_progress',
            0
          );

          let recordsSynced = 0;

          if (collectionType === 'activities' || collectionType === 'activity') {
            const activityData = await fetchDailyActivity(connection.access_token, ownerId, date);
            const metrics = mapDailyActivityToMetrics(activityData);
            await upsertDailyMetrics(connection.user_id, 'fitbit', {
              ...metrics,
              metric_date: date,
            });
            recordsSynced++;
          }

          if (collectionType === 'sleep') {
            const sleepData = await fetchSleepData(connection.access_token, ownerId, date);
            const sessions = mapSleepToSessions(sleepData);
            await upsertSleepSessions(connection.user_id, 'fitbit', sessions);
            recordsSynced += sessions.length;
          }

          if (collectionType === 'body' || collectionType === 'weight') {
            // Body/weight webhooks - can be expanded later
            console.log(`Body/weight webhook received for user ${ownerId} on ${date}`);
          }

          await logSyncAudit(
            connection.user_id,
            'fitbit',
            'webhook',
            'success',
            recordsSynced
          );

          // Update last_sync_at
          await db
            .from('wearable_connections')
            .update({ last_sync_at: new Date().toISOString() })
            .eq('id', connection.id);

        } catch (err) {
          console.error(`Webhook processing error for user ${ownerId}:`, err.message);
          await logSyncAudit(
            connection.user_id,
            'fitbit',
            'webhook',
            'failed',
            0,
            err.message
          );
        }
      }
    }

    // Always respond 204 immediately to avoid timeout, per spec
    res.status(204).end();
  } catch (err) {
    console.error('Fitbit webhook handler error:', err);
    // Still respond 204 to avoid re-delivery
    res.status(204).end();
  }
});

// ==========================================
// GARMIN WEBHOOK ENDPOINTS
// ==========================================

/**
 * POST /webhooks/garmin/dailies
 * Garmin daily summary push endpoint
 */
router.post('/garmin/dailies', express.json(), async (req, res) => {
  try {
    const payloads = Array.isArray(req.body) ? req.body : [req.body];
    console.log(`Received ${payloads.length} Garmin daily summary push(es)`);

    for (const payload of payloads) {
      const { userId, calendarDate, steps, activeCalories, bmrCalories, activeTimeInSeconds, distanceInMeters, restingHeartRateInBeatsPerMinute, averageHeartRateInBeatsPerMinute } = payload;

      // Look up user by Garmin external_user_id
      const db = getAdminClient();
      const { data: connections } = await db
        .from('wearable_connections')
        .select('*')
        .eq('provider', 'garmin')
        .eq('external_user_id', userId)
        .eq('connection_status', 'active');

      if (!connections || connections.length === 0) {
        console.warn(`No active Garmin connection for user ${userId}`);
        continue;
      }

      for (const conn of connections) {
        await upsertDailyMetrics(conn.user_id, 'garmin', {
          metric_date: calendarDate,
          steps: steps || 0,
          calories_burned: (activeCalories || 0) + (bmrCalories || 0),
          active_minutes: Math.floor((activeTimeInSeconds || 0) / 60),
          distance_meters: distanceInMeters || 0,
          resting_heart_rate: restingHeartRateInBeatsPerMinute || null,
          avg_heart_rate: averageHeartRateInBeatsPerMinute || null,
        });

        await logSyncAudit(conn.user_id, 'garmin', 'webhook', 'success', 1);
      }
    }

    res.status(204).end();
  } catch (err) {
    console.error('Garmin dailies webhook error:', err);
    res.status(204).end();
  }
});

/**
 * POST /webhooks/garmin/activities
 * Garmin workout/activity push endpoint
 */
router.post('/garmin/activities', express.json(), async (req, res) => {
  try {
    const payloads = Array.isArray(req.body) ? req.body : [req.body];
    console.log(`Received ${payloads.length} Garmin activity push(es)`);

    for (const payload of payloads) {
      const { userId, summaryId, activityType, startTimeInSeconds, durationInSeconds, activeDurationInSeconds, distanceInMeters, calories, averageHeartRateInBeatsPerMinute, maxHeartRateInBeatsPerMinute, steps } = payload;

      const db = getAdminClient();
      const { data: connections } = await db
        .from('wearable_connections')
        .select('*')
        .eq('provider', 'garmin')
        .eq('external_user_id', userId)
        .eq('connection_status', 'active');

      if (!connections || connections.length === 0) continue;

      for (const conn of connections) {
        await upsertActivities(conn.user_id, 'garmin', [{
          external_activity_id: summaryId,
          name: `Garmin Workout: ${activityType || 'Unknown'}`,
          activity_type: (activityType || 'unknown').toLowerCase(),
          started_at: new Date(startTimeInSeconds * 1000).toISOString(),
          ended_at: new Date((startTimeInSeconds + durationInSeconds) * 1000).toISOString(),
          duration_seconds: durationInSeconds || 0,
          active_duration_seconds: activeDurationInSeconds || null,
          distance_meters: distanceInMeters || null,
          calories_burned: calories || null,
          heart_rate_avg: averageHeartRateInBeatsPerMinute || null,
          heart_rate_max: maxHeartRateInBeatsPerMinute || null,
          steps: steps || null,
        }]);

        await logSyncAudit(conn.user_id, 'garmin', 'webhook', 'success', 1);
      }
    }

    res.status(204).end();
  } catch (err) {
    console.error('Garmin activities webhook error:', err);
    res.status(204).end();
  }
});

/**
 * POST /webhooks/garmin/sleeps
 * Garmin sleep data push endpoint
 */
router.post('/garmin/sleeps', express.json(), async (req, res) => {
  try {
    const payloads = Array.isArray(req.body) ? req.body : [req.body];
    console.log(`Received ${payloads.length} Garmin sleep push(es)`);

    for (const payload of payloads) {
      const { userId, ...sleepData } = payload;

      const db = getAdminClient();
      const { data: connections } = await db
        .from('wearable_connections')
        .select('*')
        .eq('provider', 'garmin')
        .eq('external_user_id', userId)
        .eq('connection_status', 'active');

      if (!connections || connections.length === 0) continue;

      for (const conn of connections) {
        await upsertSleepSessions(conn.user_id, 'garmin', [{
          external_sleep_id: sleepData.id || sleepData.summaryId,
          started_at: sleepData.startTimeInSeconds ? new Date(sleepData.startTimeInSeconds * 1000).toISOString() : new Date().toISOString(),
          ended_at: sleepData.endTimeInSeconds ? new Date(sleepData.endTimeInSeconds * 1000).toISOString() : new Date().toISOString(),
          duration_seconds: sleepData.durationInSeconds || 0,
          minutes_asleep: sleepData.minutesAsleep || 0,
          minutes_awake: sleepData.minutesAwake || 0,
          deep_sleep_seconds: sleepData.deepSleepSeconds || null,
          light_sleep_seconds: sleepData.lightSleepSeconds || null,
          rem_sleep_seconds: sleepData.remSleepSeconds || null,
          sleep_score: sleepData.sleepScore || null,
        }]);

        await logSyncAudit(conn.user_id, 'garmin', 'webhook', 'success', 1);
      }
    }

    res.status(204).end();
  } catch (err) {
    console.error('Garmin sleeps webhook error:', err);
    res.status(204).end();
  }
});

module.exports = router;