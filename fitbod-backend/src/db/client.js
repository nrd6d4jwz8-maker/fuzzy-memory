// db/client.js - Supabase client setup
const { createClient } = require('@supabase/supabase-js');
const config = require('../config');

// Anonymous client for user-facing operations (RLS enforced)
let supabaseClient = null;

// Service role client for backend operations (bypasses RLS)
let supabaseAdminClient = null;

function getClient() {
  if (!supabaseClient) {
    if (!config.supabase.url || config.supabase.url.includes('your-project')) {
      console.warn('Supabase URL not configured. Using mock client.');
      return createMockClient();
    }
    supabaseClient = createClient(config.supabase.url, config.supabase.anonKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: false,
      },
    });
  }
  return supabaseClient;
}

function getAdminClient() {
  if (!supabaseAdminClient) {
    if (!config.supabase.url || config.supabase.url.includes('your-project')) {
      console.warn('Supabase URL not configured. Using mock admin client.');
      return createMockClient();
    }
    supabaseAdminClient = createClient(config.supabase.url, config.supabase.serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
  return supabaseAdminClient;
}

// Mock client for development without actual Supabase connection
function createMockClient() {
  const store = {
    profiles: [],
    wearable_connections: [],
    health_activities: [],
    health_daily_metrics: [],
    health_sleep_sessions: [],
    health_biometrics: [],
    sync_audit_logs: [],
  };

  function queryTable(tableName) {
    const from = (table) => {
      const data = store[table] || [];
      let filtered = [...data];

      return {
        select: (columns = '*') => ({
          eq: (col, val) => {
            filtered = filtered.filter(row => row[col] === val);
            return {
              order: (col, { ascending } = {}) => ({
                data: [...filtered].sort((a, b) => 
                  ascending ? (a[col] > b[col] ? 1 : -1) : (a[col] < b[col] ? 1 : -1)
                ),
                error: null,
              }),
              single: () => ({ data: filtered[0] || null, error: filtered.length === 0 ? { message: 'Not found' } : null }),
              data: filtered,
              error: null,
            };
          },
          order: (col, { ascending } = {}) => ({
            data: [...filtered].sort((a, b) => 
              ascending ? (a[col] > b[col] ? 1 : -1) : (a[col] < b[col] ? 1 : -1)
            ),
            error: null,
          }),
          data: filtered,
          error: null,
        }),
        insert: (rows) => {
          if (!Array.isArray(rows)) rows = [rows];
          const entries = [];
          rows.forEach(row => {
            const entry = { ...row, id: row.id || require('uuid').v4(), created_at: new Date().toISOString() };
            store[table].push(entry);
            entries.push(entry);
          });
          return {
            data: rows,
            error: null,
            select: () => ({ data: entries, error: null, single: () => ({ data: entries[0] || null, error: null }) }),
          };
        },
        upsert: (rows, { onConflict } = {}) => {
          if (!Array.isArray(rows)) rows = [rows];
          const results = [];
          rows.forEach(row => {
            const conflictCols = onConflict ? onConflict.split(',') : ['id'];
            const idx = store[table].findIndex(existing =>
              conflictCols.every(col => existing[col] === row[col])
            );
            if (idx >= 0) {
              store[table][idx] = { ...store[table][idx], ...row, updated_at: new Date().toISOString() };
              results.push(store[table][idx]);
            } else {
              const entry = { ...row, id: row.id || require('uuid').v4(), created_at: new Date().toISOString() };
              store[table].push(entry);
              results.push(entry);
            }
          });
          return {
            data: results,
            error: null,
            select: () => ({ data: results, error: null, single: () => ({ data: results[0] || null, error: null }) }),
          };
        },
        update: (values) => ({
          eq: (col, val) => {
            store[table] = store[table].map(row => 
              row[col] === val ? { ...row, ...values, updated_at: new Date().toISOString() } : row
            );
            return { data: store[table].filter(row => row[col] === val), error: null };
          },
        }),
        delete: () => ({
          eq: (col, val) => {
            const deleted = store[table].filter(row => row[col] === val);
            store[table] = store[table].filter(row => row[col] !== val);
            return { data: deleted, error: null };
          },
        }),
      };
    };

    return { from };
  }

  return {
    from: (table) => queryTable(table).from(table),
    rpc: (fn, params) => ({ data: null, error: new Error(`RPC ${fn} not implemented in mock`) }),
    auth: {
      getUser: (jwt) => ({ data: { user: { id: 'mock-user-id' } }, error: null }),
      admin: {
        createUser: ({ email, password }) => ({ data: { user: { id: require('uuid').v4(), email } }, error: null }),
      },
    },
    // Expose store for testing/inspection
    _store: store,
    _getStore: () => store,
    _getAdminClient: () => null,
    rpc: (fn, params) => ({ data: null, error: null }),
  };
}

module.exports = { getClient, getAdminClient };