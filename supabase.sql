-- Run ONCE in Supabase → SQL Editor → New query → Run
CREATE TABLE IF NOT EXISTS skylar_pairing_requests (
  id SERIAL PRIMARY KEY, phone TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending',
  pairing_code TEXT, error TEXT, user_id INTEGER,
  created_at TIMESTAMPTZ DEFAULT now(),
  expires_at TIMESTAMPTZ DEFAULT now() + interval '5 minutes',
  updated_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS skylar_sessions (
  id TEXT PRIMARY KEY, phone TEXT, status TEXT DEFAULT 'disconnected', updated_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS clar_users (
  id SERIAL PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL,
  pass TEXT NOT NULL, created_at TIMESTAMPTZ DEFAULT now());

-- Supabase exposes public tables over its REST API. Turn RLS on (with no policies)
-- so the public anon key can NOT read users or pairing codes. Our server connects
-- as the postgres role, which bypasses RLS, so nothing breaks.
ALTER TABLE skylar_pairing_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE skylar_sessions         ENABLE ROW LEVEL SECURITY;
ALTER TABLE clar_users              ENABLE ROW LEVEL SECURITY;
