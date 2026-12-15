import { handler, HttpError, store, checkEnvPassword, checkDbPassword, isEnvUser, hashPw, cleanPw, makeToken, sessionCookie, session, authConfigured, clientIp, SESSION_DAYS } from './_lib.js';
import crypto from 'node:crypto';

const me = ss => ss ? { admin: true, user: ss.u, name: ss.name, owner: ss.owner, projects: ss.projects } : { admin: false, user: null };

// GET: who am I. POST: log in. PUT: change own password (database accounts). DELETE: log out.
export default handler({
  GET: async req => ({ ...me(await session(req)), configured: authConfigured() }),
  POST: async (req, res) => {
    const ip = clientIp(req);
    if (await store.loginHit(ip) > 10) throw new HttpError(429, 'Terlalu banyak percobaan. Coba lagi 15 menit lagi.');
    const u = String(req.body.username || '').trim(), pw = String(req.body.password || '');
    let stamp = null;
    if (isEnvUser(u)) { if (!checkEnvPassword(u, pw)) throw new HttpError(401, 'Username atau password salah'); }
    else {
      const acc = u ? await store.getUser(u.toLowerCase()) : null;
      if (!checkDbPassword(acc, pw)) {
        if (!authConfigured() && !acc) throw new HttpError(503, 'Login admin belum diatur. Isi ADMIN_USERNAME dan ADMIN_PASSWORD di Environment Variables Vercel.');
        throw new HttpError(401, 'Username atau password salah');
      }
      stamp = acc.stamp;
    }
    await store.loginReset(ip);
    const ss = isEnvUser(u) ? { u, name: u, owner: true, projects: null } : await (async () => { const a = await store.getUser(u.toLowerCase()); return { u: a.u, name: a.name || a.u, owner: false, projects: a.projects || [] }; })();
    res.setHeader('Set-Cookie', sessionCookie(makeToken(ss.u, stamp), SESSION_DAYS * 86400));
    return me(ss);
  },
  PUT: async (req, res) => {
    const ss = await session(req);
    if (!ss) throw new HttpError(401, 'Perlu masuk sebagai admin');
    if (ss.owner) throw new HttpError(400, 'Password admin utama diatur di Environment Variables Vercel (ADMIN_PASSWORD).');
    const acc = await store.getUser(ss.u);
    if (!checkDbPassword(acc, String(req.body.old || ''))) throw new HttpError(400, 'Password lama salah');
    Object.assign(acc, hashPw(cleanPw(req.body.password)), { stamp: crypto.randomBytes(8).toString('hex'), updated: Date.now() });
    await store.saveUser(acc);
    res.setHeader('Set-Cookie', sessionCookie(makeToken(acc.u, acc.stamp), SESSION_DAYS * 86400));
    return { ok: true };
  },
  DELETE: (req, res) => { res.setHeader('Set-Cookie', sessionCookie('', 0)); return { admin: false }; },
});
