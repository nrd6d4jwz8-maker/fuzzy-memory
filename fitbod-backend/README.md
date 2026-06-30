# Fitbod Backend API

Unified health and fitness dashboard backend for Fitbod.

## Tech Stack
- **Runtime:** Node.js (Express 4.x)
- **Database:** Supabase (PostgreSQL 15+)
- **Auth:** Supabase JWT + Fitbit OAuth 2.0 PKCE

## Quick Start

```bash
cd fitbod-backend
cp .env.example .env
# Edit .env with your Supabase and Fitbit credentials
npm install
npm run dev
```

## Database Setup

The complete DDL schema is in `src/db/schema.sql`. To apply it:

```bash
npm run db:migrate
```

Or paste the schema directly into the Supabase SQL Editor.

## API Endpoints

### Health Check
- `GET /health` - Server health status
- `GET /db-check` - Database connection status

### Fitbit OAuth 2.0 PKCE Flow
- `GET /oauth/fitbit/authorize` - Generate PKCE challenge and get authorization URL (requires auth)
- `GET /oauth/fitbit/callback` - Handle OAuth callback, exchange code for tokens
- `POST /oauth/fitbit/refresh` - Refresh expired access token (requires auth)
- `DELETE /oauth/fitbit/disconnect` - Disconnect Fitbit (requires auth)
- `GET /oauth/fitbit/status` - Check connection status (requires auth)

### Webhook Receivers
- `GET /webhooks/fitbit` - Fitbit subscription verification
- `POST /webhooks/fitbit` - Fitbit event notifications
- `POST /webhooks/garmin/dailies` - Garmin daily summary push
- `POST /webhooks/garmin/activities` - Garmin workout push
- `POST /webhooks/garmin/sleeps` - Garmin sleep data push

### Health Data Sync (Client-Mediated)
- `POST /v1/sync/health-connect` - Mobile client pushes structured metrics from Health Connect/Apple Health (requires auth)

### Health Data Queries
- `GET /v1/health/daily-metrics` - Daily metrics (requires auth)
- `GET /v1/health/activities` - Workout activities (requires auth)
- `GET /v1/health/sleep` - Sleep sessions (requires auth)
- `GET /v1/health/biometrics` - Biometrics (requires auth)
- `GET /v1/health/connections` - Connected providers (requires auth)
- `GET /v1/health/dashboard-summary` - Aggregated dashboard data (requires auth)

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `SUPABASE_URL` | Yes | Supabase project URL |
| `SUPABASE_ANON_KEY` | Yes | Supabase anonymous key |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Supabase service role key (bypasses RLS) |
| `FITBIT_CLIENT_ID` | Yes | Fitbit OAuth app client ID |
| `FITBIT_CLIENT_SECRET` | Yes | Fitbit OAuth app client secret |
| `FITBIT_REDIRECT_URI` | Yes | OAuth callback URL |
| `PORT` | No | Server port (default: 3000) |
| `SESSION_SECRET` | Yes | Secret for signing state tokens |

## Architecture

```
Mobile App → Backend API (Express) → Supabase (PostgreSQL)
                  ↕
         Fitbit API (OAuth 2.0 PKCE)
         Garmin API (Webhooks)
```

See `../backend_spec.md` for the full architecture specification.