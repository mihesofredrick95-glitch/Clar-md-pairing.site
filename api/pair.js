const { getPool, ensureSchema } = require('../lib/db');
const { userId } = require('../lib/auth');
const MAX_NUMBERS = 10;

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const uid = userId(req);
    if (!uid) return res.status(401).json({ error: 'Please sign in first.' });
    const phone = String((req.body && req.body.phone) || '').replace(/\D/g, '');
    if (phone.length < 7 || phone.length > 15) return res.status(400).json({ error: 'Enter a valid number with country code.' });

    await ensureSchema();
    const db = getPool();

    const live = await db.query(`SELECT 1 FROM skylar_sessions WHERE phone=$1 AND status='connected' LIMIT 1`, [phone]);
    if (live.rowCount) return res.status(409).json({ error: 'This number is already paired. Run /delpair in the bot first.' });

    const count = await db.query(
      `SELECT count(DISTINCT phone)::int n FROM skylar_pairing_requests WHERE user_id=$1 AND status='connected'`, [uid]);
    if (count.rows[0].n >= MAX_NUMBERS) return res.status(403).json({ error: `You can link up to ${MAX_NUMBERS} numbers.` });

    const recent = await db.query(
      `SELECT id FROM skylar_pairing_requests WHERE phone=$1 AND user_id=$2 AND status IN ('pending','processing')
       AND expires_at > now() ORDER BY id DESC LIMIT 1`, [phone, uid]);
    if (recent.rowCount) return res.json({ id: recent.rows[0].id });

    await db.query(`UPDATE skylar_pairing_requests SET status='expired', updated_at=now()
                    WHERE phone=$1 AND status='code_generated'`, [phone]);
    const ins = await db.query(`INSERT INTO skylar_pairing_requests (phone, user_id) VALUES ($1,$2) RETURNING id`, [phone, uid]);
    res.json({ id: ins.rows[0].id });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Server error. Try again shortly.' });
  }
};
