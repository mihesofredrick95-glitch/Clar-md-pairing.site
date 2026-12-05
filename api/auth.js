const { getPool, ensureSchema } = require('../lib/db');
const { hashPass, checkPass, makeToken, userId, setCookie } = require('../lib/auth');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    await ensureSchema();
    const db = getPool();
    const b = req.body || {};
    const action = req.method === 'GET' ? 'me' : b.action;

    if (action === 'me') {
      const id = userId(req);
      if (!id) return res.json({ user: null });
      const r = await db.query('SELECT id, name, email FROM clar_users WHERE id=$1', [id]);
      return res.json({ user: r.rows[0] || null });
    }
    if (action === 'logout') { setCookie(res, '', 0); return res.json({ ok: true }); }

    const email = String(b.email || '').trim().toLowerCase();
    const pw = String(b.password || '');
    if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: 'Enter a valid email.' });
    if (pw.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters.' });

    if (action === 'signup') {
      const name = String(b.name || '').trim().slice(0, 40);
      if (!name) return res.status(400).json({ error: 'Enter your name.' });
      if (pw !== b.confirm) return res.status(400).json({ error: 'Passwords do not match.' });
      const dup = await db.query('SELECT 1 FROM clar_users WHERE email=$1', [email]);
      if (dup.rowCount) return res.status(409).json({ error: 'That email already has an account. Sign in instead.' });
      const r = await db.query('INSERT INTO clar_users (name,email,pass) VALUES ($1,$2,$3) RETURNING id,name,email', [name, email, hashPass(pw)]);
      setCookie(res, makeToken(r.rows[0].id));
      return res.json({ user: r.rows[0] });
    }
    if (action === 'login') {
      const r = await db.query('SELECT id,name,email,pass FROM clar_users WHERE email=$1', [email]);
      if (!r.rowCount || !checkPass(pw, r.rows[0].pass)) return res.status(401).json({ error: 'Wrong email or password.' });
      setCookie(res, makeToken(r.rows[0].id));
      const { pass, ...user } = r.rows[0];
      return res.json({ user });
    }
    res.status(400).json({ error: 'Bad request' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Server error. Try again shortly.' });
  }
};
