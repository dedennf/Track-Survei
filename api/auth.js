import { handler, HttpError, cmd, pipe, K, checkPassword, makeToken, sessionCookie, adminUser, authConfigured, clientIp, SESSION_DAYS } from './_lib.js';

// GET: who am I. POST: log in. DELETE: log out.
export default handler({
  GET: req => ({ admin: !!adminUser(req), user: adminUser(req), configured: authConfigured() }),
  POST: async (req, res) => {
    if (!authConfigured()) throw new HttpError(503, 'Login admin belum diatur. Isi ADMIN_USERNAME dan ADMIN_PASSWORD di Environment Variables Vercel.');
    const key = K.login(clientIp(req));
    const [n] = await pipe([['INCR', key], ['EXPIRE', key, 900]]);
    if (n > 10) throw new HttpError(429, 'Terlalu banyak percobaan. Coba lagi 15 menit lagi.');
    const { username = '', password = '' } = req.body;
    if (!checkPassword(String(username).trim(), String(password))) throw new HttpError(401, 'Username atau password salah');
    await cmd('DEL', key);
    const u = String(username).trim();
    res.setHeader('Set-Cookie', sessionCookie(makeToken(u), SESSION_DAYS * 86400));
    return { admin: true, user: u };
  },
  DELETE: (req, res) => { res.setHeader('Set-Cookie', sessionCookie('', 0)); return { admin: false }; },
});
