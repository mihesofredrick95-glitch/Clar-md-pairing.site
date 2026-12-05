const { getPool, ensureSchema } = require('../lib/db');
const { userId } = require('../lib/auth');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const uid = userId(req);
    if (!uid) return res.status(401).json({ error: 'Please sign in first.' });
    await ensureSchema();
    const db = getPool();
    if (req.method === 'DELETE') {
      const phone = String((req.body && req.body.phone) || '').replace(/\D/g, '');
      await db.query('DELETE FROM skylar_pairing_requests WHERE user_id=$1 AND phone=$2', [uid, phone]);
      return res.json({ ok: true });
    }
    const r = await db.query(
      `SELECT DISTINCT ON (r.phone) r.phone, r.created_at, COALESCE(s.status,'disconnected') AS state
       FROM skylar_pairing_requests r
       LEFT JOIN skylar_sessions s ON s.phone = r.phone
       WHERE r.user_id=$1 AND r.status='connected'
       ORDER BY r.phone, r.id DESC`, [uid]);
    res.json({ numbers: r.rows, max: 10 });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Server error' });
  }
};
