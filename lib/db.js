const { Pool } = require('pg');

let pool;
function getPool() {
  if (!pool) {
    const url = (process.env.DATABASE_URL || '').replace(/[&?]channel_binding=[^&]*/g, '');
    if (!url) throw new Error('DATABASE_URL is not set');
    pool = new Pool({ connectionString: url, ssl: { rejectUnauthorized: false }, max: 3 });
  }
  return pool;
}

let ready;
function ensureSchema() {
  if (!ready) {
    ready = getPool().query(`
      CREATE TABLE IF NOT EXISTS skylar_pairing_requests (
        id SERIAL PRIMARY KEY, phone TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending',
        pairing_code TEXT, error TEXT, created_at TIMESTAMPTZ DEFAULT now(),
        expires_at TIMESTAMPTZ DEFAULT now() + interval '5 minutes', updated_at TIMESTAMPTZ DEFAULT now());
      CREATE TABLE IF NOT EXISTS skylar_sessions (
        id TEXT PRIMARY KEY, phone TEXT, status TEXT DEFAULT 'disconnected', updated_at TIMESTAMPTZ DEFAULT now());
      CREATE TABLE IF NOT EXISTS clar_users (
        id SERIAL PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL,
        pass TEXT NOT NULL, created_at TIMESTAMPTZ DEFAULT now());
      ALTER TABLE skylar_pairing_requests ADD COLUMN IF NOT EXISTS user_id INTEGER;
      ALTER TABLE skylar_pairing_requests ENABLE ROW LEVEL SECURITY;
      ALTER TABLE skylar_sessions ENABLE ROW LEVEL SECURITY;
      ALTER TABLE clar_users ENABLE ROW LEVEL SECURITY;
    `).catch((e) => { ready = null; throw e; });
  }
  return ready;
}

module.exports = { getPool, ensureSchema };
