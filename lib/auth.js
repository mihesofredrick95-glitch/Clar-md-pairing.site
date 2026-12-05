const crypto = require('crypto');

const secret = () => {
  if (!process.env.AUTH_SECRET) throw new Error('AUTH_SECRET is not set');
  return process.env.AUTH_SECRET;
};

function hashPass(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  return salt + ':' + crypto.scryptSync(pw, salt, 64).toString('hex');
}
function checkPass(pw, stored) {
  const [salt, hash] = stored.split(':');
  const a = Buffer.from(hash, 'hex'), b = crypto.scryptSync(pw, salt, 64);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const sign = (p) => crypto.createHmac('sha256', secret()).update(p).digest('base64url');

function makeToken(uid) {
  const p = Buffer.from(JSON.stringify({ u: uid, e: Date.now() + 30 * 864e5 })).toString('base64url');
  return p + '.' + sign(p);
}
function readToken(t) {
  try {
    const [p, s] = String(t).split('.');
    if (!p || !s || sign(p) !== s) return null;
    const d = JSON.parse(Buffer.from(p, 'base64url').toString());
    return d.e > Date.now() ? d.u : null;
  } catch { return null; }
}

function userId(req) {
  const m = /(?:^|;\s*)clar=([^;]+)/.exec(req.headers.cookie || '');
  return m ? readToken(m[1]) : null;
}
const setCookie = (res, token, maxAge = 30 * 86400) =>
  res.setHeader('Set-Cookie', `clar=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`);

module.exports = { hashPass, checkPass, makeToken, userId, setCookie };
