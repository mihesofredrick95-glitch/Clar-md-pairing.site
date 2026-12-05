// CLAR MD — Neon pairing bridge (website <-> Pterodactyl bot)
// Website inserts a row in skylar_pairing_requests -> this loop picks it up,
// asks WhatsApp for an 8-digit code, writes it back, and marks it connected.
const { Pool } = require('pg');

let pool = null;
function getPool() {
  if (pool) return pool;
  let url = process.env.NEON_DATABASE_URL;
  if (!url) { try { url = require('../settings').NEON_DATABASE_URL; } catch {} }
  if (!url) return null;
  url = url.replace(/[&?]channel_binding=[^&]*/g, '');
  pool = new Pool({ connectionString: url, ssl: { rejectUnauthorized: false }, max: 3 });
  pool.on('error', (e) => console.warn('[CLAR-NEON] pool error:', e.message));
  return pool;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS skylar_pairing_requests (
  id SERIAL PRIMARY KEY, phone TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending',
  pairing_code TEXT, error TEXT, created_at TIMESTAMPTZ DEFAULT now(),
  expires_at TIMESTAMPTZ DEFAULT now() + interval '5 minutes', updated_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS skylar_sessions (
  id TEXT PRIMARY KEY, phone TEXT, status TEXT DEFAULT 'disconnected', updated_at TIMESTAMPTZ DEFAULT now());
ALTER TABLE skylar_pairing_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE skylar_sessions ENABLE ROW LEVEL SECURITY;`;

const waiting = new Map(); // sessionId -> requestId

async function setReq(id, fields) {
  const db = getPool(); if (!db) return;
  const keys = Object.keys(fields);
  const sets = keys.map((k, i) => `${k} = $${i + 2}`).join(', ');
  await db.query(`UPDATE skylar_pairing_requests SET ${sets}, updated_at = now() WHERE id = $1`, [id, ...keys.map(k => fields[k])]);
}

async function markPairingConnected(id) {
  await setReq(id, { status: 'connected' });
}

async function upsertSession(sessionId, phone, status) {
  try {
    const db = getPool(); if (!db) return;
    await db.query(
      `INSERT INTO skylar_sessions (id, phone, status) VALUES ($1,$2,$3)
       ON CONFLICT (id) DO UPDATE SET phone = COALESCE(EXCLUDED.phone, skylar_sessions.phone), status = EXCLUDED.status, updated_at = now()`,
      [sessionId, phone, status]);
    if (status === 'connected' && waiting.has(sessionId)) {
      await markPairingConnected(waiting.get(sessionId));
      waiting.delete(sessionId);
    }
  } catch (e) { console.warn('[CLAR-NEON] upsertSession:', e.message); }
}

/**
 * @param {(sessionId:string, phone:string, cb:(code:string)=>Promise<void>)=>any} startFn
 */
function startSkylarPairingLoop(startFn) {
  const db = getPool();
  if (!db) { console.warn('[CLAR-NEON] NEON_DATABASE_URL missing — website pairing disabled'); return; }
  if (typeof startFn !== 'function') { console.warn('[CLAR-NEON] no start function given'); return; }

  db.query(SCHEMA).catch(e => console.warn('[CLAR-NEON] schema:', e.message));
  console.log('[CLAR-NEON] Pairing loop started (3s interval)');

  let busy = false;
  setInterval(async () => {
    if (busy) return; busy = true;
    try {
      await db.query(`UPDATE skylar_pairing_requests SET status='expired', updated_at=now()
                      WHERE status IN ('pending','processing','code_generated') AND expires_at < now()`);
      const { rows } = await db.query(
        `UPDATE skylar_pairing_requests SET status='processing', updated_at=now()
         WHERE id IN (SELECT id FROM skylar_pairing_requests WHERE status='pending' AND expires_at > now()
                      ORDER BY id LIMIT 3 FOR UPDATE SKIP LOCKED)
         RETURNING id, phone`);
      for (const r of rows) handle(r.id, r.phone.replace(/\D/g, ''), startFn);
    } catch (e) { console.warn('[CLAR-NEON] poll error:', e.message); }
    busy = false;
  }, 3000);
}

function handle(id, phone, startFn) {
  const sessionId = `web_${phone}`;
  let done = false;
  waiting.set(sessionId, id);

  const timer = setTimeout(async () => {
    if (done) return; done = true; waiting.delete(sessionId);
    await setReq(id, { status: 'failed', error: 'No code received. This number may already be paired — run /delpair in the bot, then try again.' }).catch(() => {});
  }, 30000);

  const onCode = async (code) => {
    if (done) return; done = true; clearTimeout(timer);
    const pretty = String(code).replace(/(.{4})(?=.)/, '$1-');
    await setReq(id, { status: 'code_generated', pairing_code: pretty });
    console.log(`[CLAR-NEON] Code ready for +${phone}`);
  };

  Promise.resolve(startFn(sessionId, phone, onCode)).catch(async (e) => {
    if (done) return; done = true; clearTimeout(timer); waiting.delete(sessionId);
    await setReq(id, { status: 'failed', error: 'Bot error: ' + e.message }).catch(() => {});
  });
}

module.exports = { startSkylarPairingLoop, startNeonPoll: startSkylarPairingLoop, markPairingConnected, upsertSession };
