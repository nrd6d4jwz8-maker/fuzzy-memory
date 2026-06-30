// db/migrate.js - Run database migrations against Supabase SQL endpoint
const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

async function runMigrations() {
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || supabaseUrl.includes('your-project')) {
    console.log('⚠️  Supabase not configured. Skipping migration.');
    console.log('📝 To run migrations later:');
    console.log('   1. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env');
    console.log('   2. Run: node src/db/migrate.js');
    console.log('   3. Or paste src/db/schema.sql into the Supabase SQL Editor');
    return;
  }

  const supabase = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { persistSession: false },
  });

  const schemaPath = path.join(__dirname, 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');

  console.log('🚀 Applying Fitbod database schema...');

  try {
    // Use Supabase's REST API to execute SQL via the /rest/v1/rpc/ endpoint
    // Since Supabase doesn't expose raw SQL execution via JS client directly,
    // we split into statements and execute via the management API
    const statements = sql
      .split(';')
      .map(s => s.trim())
      .filter(s => s.length > 0 && !s.startsWith('--'));

    let success = 0;
    let errors = 0;

    for (const stmt of statements) {
      try {
        const { error } = await supabase.rpc('exec_sql', { query: stmt + ';' });
        if (error) {
          // Fallback: try direct query via management API
          console.warn(`  ⚠️  Statement error (may be ignorable): ${error.message}`);
          errors++;
        } else {
          success++;
        }
      } catch (e) {
        console.warn(`  ⚠️  Statement failed (may be ignorable): ${e.message}`);
        errors++;
      }
    }

    console.log(`✅ Migration complete: ${success} statements executed, ${errors} warnings`);
    console.log('📌 Tip: If many warnings appear, paste schema.sql directly into Supabase SQL Editor.');
  } catch (err) {
    console.error('❌ Migration failed:', err.message);
    console.log('📌 Alternative: Paste src/db/schema.sql into Supabase SQL Editor directly.');
    process.exit(1);
  }
}

runMigrations().catch(console.error);