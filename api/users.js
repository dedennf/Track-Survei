import crypto from 'node:crypto';
import { handler, HttpError, store, requireOwner, isEnvUser, hashPw, cleanPw, USER_RE } from './_lib.js';

// Account management, admin utama (env accounts) only. Password hashes never leave the server.
const pub = a => ({ u: a.u, name: a.name || '', projects: a.projects || [], created: a.created, updated: a.updated, by: a.by });
const str = (v, n) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
async function cleanProjects(list) {
  const ids = new Set((await store.listProjects()).map(p => p.id));
  return [...new Set((Array.isArray(list) ? list : []).map(String))].filter(id => ids.has(id)).slice(0, 200);
}
const stamp = () => crypto.randomBytes(8).toString('hex');

export default handler({
  GET: async req => {
    await requireOwner(req);
    const [us, ps] = await Promise.all([store.listUsers(), store.listProjects()]);
    return { users: us.map(pub).sort((a, b) => a.u.localeCompare(b.u)), projects: ps.map(p => ({ id: p.id, name: p.name })).sort((a, b) => a.name.localeCompare(b.name)) };
  },
  POST: async req => {
    const ss = await requireOwner(req);
    const u = str(req.body.username, 40).toLowerCase();
    if (!USER_RE.test(u)) throw new HttpError(400, 'Username 3 sampai 32 karakter: huruf kecil, angka, titik, minus, atau garis bawah');
    if (isEnvUser(u) || await store.getUser(u)) throw new HttpError(409, 'Username sudah dipakai');
    if ((await store.listUsers()).length >= 100) throw new HttpError(400, 'Maksimal 100 akun');
    const now = Date.now();
    const acc = { u, name: str(req.body.name, 60), projects: await cleanProjects(req.body.projects), ...hashPw(cleanPw(req.body.password)), stamp: stamp(), created: now, updated: now, by: ss.u };
    await store.saveUser(acc);
    return { user: pub(acc) };
  },
  PUT: async req => {
    const ss = await requireOwner(req);
    const acc = await store.getUser(String(req.query.u || ''));
    if (!acc) throw new HttpError(404, 'Akun tidak ditemukan');
    if ('name' in req.body) acc.name = str(req.body.name, 60);
    if ('projects' in req.body) acc.projects = await cleanProjects(req.body.projects);
    if (req.body.password) Object.assign(acc, hashPw(cleanPw(req.body.password)), { stamp: stamp() }); // logs the account out everywhere
    Object.assign(acc, { updated: Date.now(), by: ss.u });
    await store.saveUser(acc);
    return { user: pub(acc) };
  },
  DELETE: async req => {
    await requireOwner(req);
    await store.deleteUser(String(req.query.u || ''));
    return { ok: true };
  },
});
