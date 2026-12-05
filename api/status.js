const { getPool, ensureSchema } = require('../lib/db');
const { userId } = require('../lib/auth');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const uid = userId(req);
    const id = parseInt(req.query.id, 10);
    if (!uid) return res.status(401).json({ error: 'Please sign in first.' });
    if (!id) return res.status(400).json({ error: 'Bad id' });
    await ensureSchema();
    const r = await getPool().query(
      `SELECT status, pairing_code, error, GREATEST(0, EXTRACT(EPOCH FROM (expires_at - now())))::int AS ttl
       FROM skylar_pairing_requests WHERE id=$1 AND user_id=$2`, [id, uid]);
    if (!r.rowCount) return res.status(404).json({ error: 'Request not found' });
    const row = r.rows[0];
    let status = row.status;
    if (row.ttl === 0 && ['pending', 'processing', 'code_generated'].includes(status)) status = 'expired';
    res.json({ status, code: row.pairing_code, error: row.error, ttl: row.ttl });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Server error' });
  }
};
