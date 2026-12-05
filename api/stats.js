const { getPool, ensureSchema } = require('../lib/db');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'public, s-maxage=15, stale-while-revalidate=30');
  try {
    await ensureSchema();
    const db = getPool();
    const [a, b, c] = await Promise.all([
      db.query(`SELECT count(*)::int n FROM skylar_sessions`),
      db.query(`SELECT count(*)::int n FROM skylar_sessions WHERE status='connected'`),
      db.query(`SELECT count(*)::int n FROM skylar_pairing_requests WHERE status='connected' AND updated_at > now() - interval '1 day'`),
    ]);
    // bot is "online" if it has touched the DB recently
    const hb = await db.query(`SELECT count(*)::int n FROM skylar_pairing_requests WHERE updated_at > now() - interval '10 minutes'`);
    res.json({ paired: a.rows[0].n, online: b.rows[0].n, today: c.rows[0].n, botSeen: hb.rows[0].n > 0 || b.rows[0].n > 0 });
  } catch (e) {
    res.status(500).json({ error: 'Server error' });
  }
};
