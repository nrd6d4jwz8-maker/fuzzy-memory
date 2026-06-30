-- Fitbod Database Schema
-- Migration: 20260620_init
-- Target: Supabase PostgreSQL 15+
-- This file is the source of truth for all Fitbod database tables.
-- Execute this in the Supabase SQL Editor or via the migration runner.

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ==========================================
-- 1. PROFILES TABLE
-- ==========================================
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email VARCHAR(255) UNIQUE NOT NULL,
    full_name VARCHAR(255),
    avatar_url TEXT,
    subscription_tier VARCHAR(50) NOT NULL DEFAULT 'free' 
        CONSTRAINT chk_subscription_tier CHECK (subscription_tier IN ('free', 'pro')),
    timezone VARCHAR(100) NOT NULL DEFAULT 'UTC',
    preferences JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==========================================
-- 2. WEARABLE CONNECTIONS TABLE
-- ==========================================
CREATE TABLE IF NOT EXISTS public.wearable_connections (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    provider VARCHAR(50) NOT NULL 
        CONSTRAINT chk_provider CHECK (provider IN ('fitbit', 'garmin', 'samsung', 'apple_healthkit', 'google_fit')),
    external_user_id VARCHAR(255) NOT NULL,
    
    -- OAuth credentials (encrypted storage recommended in production)
    access_token TEXT NOT NULL,
    refresh_token TEXT,
    token_type VARCHAR(50) DEFAULT 'Bearer',
    expires_at TIMESTAMPTZ,
    scopes TEXT[] NOT NULL DEFAULT '{}'::text[],
    
    connection_status VARCHAR(50) NOT NULL DEFAULT 'active'
        CONSTRAINT chk_conn_status CHECK (connection_status IN ('active', 'expired', 'revoked', 'error')),
    last_sync_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    
    -- Ensure a user connects only one account per wearable provider
    CONSTRAINT uq_user_provider UNIQUE (user_id, provider)
);

-- ==========================================
-- 3. HEALTH ACTIVITIES TABLE (Workouts)
-- ==========================================
CREATE TABLE IF NOT EXISTS public.health_activities (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    provider VARCHAR(50) NOT NULL,
    external_activity_id VARCHAR(255) NOT NULL,
    
    name VARCHAR(255),
    activity_type VARCHAR(100) NOT NULL, -- e.g., 'run', 'ride', 'swim', 'strength_training'
    started_at TIMESTAMPTZ NOT NULL,
    ended_at TIMESTAMPTZ NOT NULL,
    duration_seconds INTEGER NOT NULL,
    active_duration_seconds INTEGER,
    distance_meters NUMERIC(10, 2),
    calories_burned NUMERIC(8, 2), -- kCal
    
    -- Heart rate metrics
    heart_rate_avg INTEGER,
    heart_rate_max INTEGER,
    
    steps INTEGER,
    elevation_gain_meters NUMERIC(8, 2),
    
    -- Storage for provider-specific high-frequency metadata
    raw_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    
    CONSTRAINT uq_activity_dedup UNIQUE (user_id, provider, external_activity_id)
);

-- ==========================================
-- 4. DAILY SUMMARIES TABLE
-- ==========================================
CREATE TABLE IF NOT EXISTS public.health_daily_metrics (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    provider VARCHAR(50) NOT NULL,
    metric_date DATE NOT NULL,
    
    steps INTEGER NOT NULL DEFAULT 0,
    calories_burned NUMERIC(8, 2) NOT NULL DEFAULT 0.0,
    active_minutes INTEGER NOT NULL DEFAULT 0,
    distance_meters NUMERIC(10, 2) NOT NULL DEFAULT 0.0,
    floors_climbed INTEGER NOT NULL DEFAULT 0,
    
    -- Heart rate
    resting_heart_rate INTEGER,
    avg_heart_rate INTEGER,
    
    raw_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    
    CONSTRAINT uq_daily_dedup UNIQUE (user_id, provider, metric_date)
);

-- ==========================================
-- 5. SLEEP SESSIONS TABLE
-- ==========================================
CREATE TABLE IF NOT EXISTS public.health_sleep_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    provider VARCHAR(50) NOT NULL,
    external_sleep_id VARCHAR(255) NOT NULL,
    
    started_at TIMESTAMPTZ NOT NULL,
    ended_at TIMESTAMPTZ NOT NULL,
    duration_seconds INTEGER NOT NULL,
    minutes_asleep INTEGER NOT NULL,
    minutes_awake INTEGER,
    
    -- Sleep phases (seconds)
    deep_sleep_seconds INTEGER,
    light_sleep_seconds INTEGER,
    rem_sleep_seconds INTEGER,
    
    sleep_score INTEGER, -- 1 to 100
    
    raw_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    
    CONSTRAINT uq_sleep_dedup UNIQUE (user_id, provider, external_sleep_id)
);

-- ==========================================
-- 6. BIOMETRICS TABLE (Weigh-ins, Body Composition)
-- ==========================================
CREATE TABLE IF NOT EXISTS public.health_biometrics (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    provider VARCHAR(50) NOT NULL,
    external_sample_id VARCHAR(255),
    
    recorded_at TIMESTAMPTZ NOT NULL,
    metric_type VARCHAR(100) NOT NULL, -- e.g., 'weight', 'body_fat_percentage', 'spo2', 'blood_pressure_systolic'
    value NUMERIC(10, 3) NOT NULL,
    unit VARCHAR(50) NOT NULL, -- e.g., 'kg', 'percent', 'mmHg'
    
    raw_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    
    CONSTRAINT uq_biometrics_dedup UNIQUE (user_id, provider, metric_type, recorded_at)
);

-- ==========================================
-- 7. SYNC AUDIT LOGS TABLE (Operations Monitoring)
-- ==========================================
CREATE TABLE IF NOT EXISTS public.sync_audit_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    provider VARCHAR(50) NOT NULL,
    sync_type VARCHAR(50) NOT NULL, -- e.g., 'webhook', 'scheduled_pull', 'historical_onboarding'
    status VARCHAR(50) NOT NULL, -- e.g., 'success', 'failed', 'partial'
    records_synced INTEGER DEFAULT 0,
    error_message TEXT,
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ
);

-- ==========================================
-- OPTIMIZATION INDEXES
-- ==========================================
CREATE INDEX IF NOT EXISTS idx_profiles_sub ON public.profiles(subscription_tier);
CREATE INDEX IF NOT EXISTS idx_wearable_connections_user ON public.wearable_connections(user_id);

-- Speed up time-series lookups & ranges for dashboard rendering
CREATE INDEX IF NOT EXISTS idx_activities_user_date ON public.health_activities(user_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_daily_metrics_user_date ON public.health_daily_metrics(user_id, metric_date DESC);
CREATE INDEX IF NOT EXISTS idx_sleep_user_date ON public.health_sleep_sessions(user_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_biometrics_user_metric ON public.health_biometrics(user_id, metric_type, recorded_at DESC);

-- Audit log indexing for system health monitoring
CREATE INDEX IF NOT EXISTS idx_sync_audit_status ON public.sync_audit_logs(provider, status, started_at DESC);

-- ==========================================
-- ROW LEVEL SECURITY POLICIES
-- ==========================================
ALTER TABLE IF EXISTS public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.wearable_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.health_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.health_daily_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.health_sleep_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.health_biometrics ENABLE ROW LEVEL SECURITY;

-- Drop existing policies to allow idempotent re-runs
DROP POLICY IF EXISTS "Users can view their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can view their own connections" ON public.wearable_connections;
DROP POLICY IF EXISTS "Users can insert/update their own connections" ON public.wearable_connections;
DROP POLICY IF EXISTS "Users can read their own activities" ON public.health_activities;
DROP POLICY IF EXISTS "Users can write their own activities" ON public.health_activities;
DROP POLICY IF EXISTS "Users can read their own daily metrics" ON public.health_daily_metrics;
DROP POLICY IF EXISTS "Users can write their own daily metrics" ON public.health_daily_metrics;
DROP POLICY IF EXISTS "Users can read their own sleep sessions" ON public.health_sleep_sessions;
DROP POLICY IF EXISTS "Users can write their own sleep sessions" ON public.health_sleep_sessions;
DROP POLICY IF EXISTS "Users can read their own biometrics" ON public.health_biometrics;
DROP POLICY IF EXISTS "Users can write their own biometrics" ON public.health_biometrics;

-- 1. Profiles Policies
CREATE POLICY "Users can view their own profile"
    ON public.profiles FOR SELECT
    USING (auth.uid() = id);

CREATE POLICY "Users can update their own profile"
    ON public.profiles FOR UPDATE
    USING (auth.uid() = id);

-- 2. Wearable Connections Policies
CREATE POLICY "Users can view their own connections"
    ON public.wearable_connections FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can insert/update their own connections"
    ON public.wearable_connections FOR ALL
    USING (auth.uid() = user_id);

-- 3. Health Data Policies (Same-pattern isolation for all tables)
CREATE POLICY "Users can read their own activities"
    ON public.health_activities FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can write their own activities"
    ON public.health_activities FOR ALL
    USING (auth.uid() = user_id);

CREATE POLICY "Users can read their own daily metrics"
    ON public.health_daily_metrics FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can write their own daily metrics"
    ON public.health_daily_metrics FOR ALL
    USING (auth.uid() = user_id);

CREATE POLICY "Users can read their own sleep sessions"
    ON public.health_sleep_sessions FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can write their own sleep sessions"
    ON public.health_sleep_sessions FOR ALL
    USING (auth.uid() = user_id);

CREATE POLICY "Users can read their own biometrics"
    ON public.health_biometrics FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can write their own biometrics"
    ON public.health_biometrics FOR ALL
    USING (auth.uid() = user_id);

-- ==========================================
-- AUTOMATED UPDATED_AT TRIGGERS
-- ==========================================
CREATE OR REPLACE FUNCTION update_modified_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_profiles_modtime ON public.profiles;
DROP TRIGGER IF EXISTS update_wearable_connections_modtime ON public.wearable_connections;
DROP TRIGGER IF EXISTS update_health_daily_metrics_modtime ON public.health_daily_metrics;

CREATE TRIGGER update_profiles_modtime
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION update_modified_column();

CREATE TRIGGER update_wearable_connections_modtime
    BEFORE UPDATE ON public.wearable_connections
    FOR EACH ROW EXECUTE FUNCTION update_modified_column();

CREATE TRIGGER update_health_daily_metrics_modtime
    BEFORE UPDATE ON public.health_daily_metrics
    FOR EACH ROW EXECUTE FUNCTION update_modified_column();