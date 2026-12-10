import { handler, HttpError, store, checkPassword, makeToken, sessionCookie, adminUser, authConfigured, clientIp, SESSION_DAYS } from './_lib.js';

// GET: who am I. POST: log in. DELETE: log out.
export default handler({
  GET: req => ({ admin: !!adminUser(req), user: adminUser(req), configured: authConfigured() }),
  POST: async (req, res) => {
    if (!authConfigured()) throw new HttpError(503, 'Login admin belum diatur. Isi ADMIN_USERNAME dan ADMIN_PASSWORD di Environment Variables Vercel.');
    const ip = clientIp(req);
    if (await store.loginHit(ip) > 10) throw new HttpError(429, 'Terlalu banyak percobaan. Coba lagi 15 menit lagi.');
    const u = String(req.body.username || '').trim(), pw = String(req.body.password || '');
    if (!checkPassword(u, pw)) throw new HttpError(401, 'Username atau password salah');
    await store.loginReset(ip);
    res.setHeader('Set-Cookie', sessionCookie(makeToken(u), SESSION_DAYS * 86400));
    return { admin: true, user: u };
  },
  DELETE: (req, res) => { res.setHeader('Set-Cookie', sessionCookie('', 0)); return { admin: false }; },
});
