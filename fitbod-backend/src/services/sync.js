// services/sync.js - Data sync service for upserting health records
const { getAdminClient } = require('../db/client');
const { v4: uuidv4 } = require('uuid');

/**
 * Upsert health activities from any provider
 */
async function upsertActivities(userId, provider, activities) {
  const db = getAdminClient();
  const results = [];

  for (const activity of activities) {
    const payload = {
      user_id: userId,
      provider: provider,
      external_activity_id: activity.external_activity_id || activity.externalActivityId || activity.id,
      name: activity.name || null,
      activity_type: activity.activity_type || activity.activityType || 'unknown',
      started_at: activity.started_at || activity.startedAt || activity.startTime,
      ended_at: activity.ended_at || activity.endedAt || activity.endTime,
      duration_seconds: activity.duration_seconds || activity.durationSeconds || 0,
      active_duration_seconds: activity.active_duration_seconds || activity.activeDurationSeconds || null,
      distance_meters: activity.distance_meters || activity.distanceMeters || null,
      calories_burned: activity.calories_burned || activity.caloriesBurned || activity.energyKcal || null,
      heart_rate_avg: activity.heart_rate_avg || activity.heartRateAvg || activity.avgHeartRate || null,
      heart_rate_max: activity.heart_rate_max || activity.heartRateMax || activity.maxHeartRate || null,
      steps: activity.steps || null,
      elevation_gain_meters: activity.elevation_gain_meters || null,
      raw_payload: activity,
    };

    const { data, error } = await db
      .from('health_activities')
      .upsert(payload, {
        onConflict: 'user_id, provider, external_activity_id',
        ignoreDuplicates: false,
      })
      .select();

    if (error) {
      console.error(`Failed to upsert activity ${payload.external_activity_id}:`, error.message);
    } else {
      results.push(data);
    }
  }

  return results;
}

/**
 * Upsert daily metrics from any provider
 */
async function upsertDailyMetrics(userId, provider, metricsArray) {
  const db = getAdminClient();
  const results = [];

  const entries = Array.isArray(metricsArray) ? metricsArray : [metricsArray];

  for (const metric of entries) {
    const payload = {
      user_id: userId,
      provider: provider,
      metric_date: metric.metric_date || metric.metricDate || metric.date,
      steps: metric.steps || 0,
      calories_burned: metric.calories_burned || metric.caloriesBurned || metric.calories || 0,
      active_minutes: metric.active_minutes || metric.activeMinutes || 0,
      distance_meters: metric.distance_meters || metric.distanceMeters || metric.distance || 0,
      floors_climbed: metric.floors_climbed || metric.floorsClimbed || 0,
      resting_heart_rate: metric.resting_heart_rate || metric.restingHeartRate || null,
      avg_heart_rate: metric.avg_heart_rate || metric.avgHeartRate || null,
      raw_payload: metric,
    };

    const { data, error } = await db
      .from('health_daily_metrics')
      .upsert(payload, {
        onConflict: 'user_id, provider, metric_date',
        ignoreDuplicates: false,
      })
      .select();

    if (error) {
      console.error(`Failed to upsert daily metric for ${payload.metric_date}:`, error.message);
    } else {
      results.push(data);
    }
  }

  return results;
}

/**
 * Upsert sleep sessions from any provider
 */
async function upsertSleepSessions(userId, provider, sessions) {
  const db = getAdminClient();
  const results = [];

  for (const session of sessions) {
    const payload = {
      user_id: userId,
      provider: provider,
      external_sleep_id: session.external_sleep_id || session.externalSleepId || session.id,
      started_at: session.started_at || session.startedAt || session.startTime,
      ended_at: session.ended_at || session.endedAt || session.endTime,
      duration_seconds: session.duration_seconds || session.durationSeconds || 0,
      minutes_asleep: session.minutes_asleep || session.minutesAsleep || 0,
      minutes_awake: session.minutes_awake || session.minutesAwake || 0,
      deep_sleep_seconds: session.deep_sleep_seconds || session.deepSleepSeconds || null,
      light_sleep_seconds: session.light_sleep_seconds || session.lightSleepSeconds || null,
      rem_sleep_seconds: session.rem_sleep_seconds || session.remSleepSeconds || null,
      sleep_score: session.sleep_score || session.sleepScore || null,
      raw_payload: session,
    };

    const { data, error } = await db
      .from('health_sleep_sessions')
      .upsert(payload, {
        onConflict: 'user_id, provider, external_sleep_id',
        ignoreDuplicates: false,
      })
      .select();

    if (error) {
      console.error(`Failed to upsert sleep ${payload.external_sleep_id}:`, error.message);
    } else {
      results.push(data);
    }
  }

  return results;
}

/**
 * Log sync audit event
 */
async function logSyncAudit(userId, provider, syncType, status, recordsSynced = 0, errorMessage = null) {
  const db = getAdminClient();

  const payload = {
    user_id: userId,
    provider: provider,
    sync_type: syncType,
    status: status,
    records_synced: recordsSynced,
    error_message: errorMessage,
    completed_at: status === 'in_progress' ? null : new Date().toISOString(),
  };

  const { data, error } = await db
    .from('sync_audit_logs')
    .insert(payload)
    .select()
    .single();

  if (error) {
    console.error('Failed to log sync audit:', error.message);
  }

  return data;
}

module.exports = {
  upsertActivities,
  upsertDailyMetrics,
  upsertSleepSessions,
  logSyncAudit,
};