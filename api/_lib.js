// Shared helpers for the API: storage (Upstash Redis REST), admin auth, validation.
// Files in /api that start with "_" are not exposed as routes by Vercel.
import crypto from 'node:crypto';

/* ---------- storage ---------- */
const RURL = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '';
const RTOK = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';
const MEMORY = !RURL && (process.env.LOCAL_DEV === '1' || !process.env.VERCEL);
const mem = globalThis.__tsvMem || (globalThis.__tsvMem = new Map());

export class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

function memExec([cmd, key, ...a]) {
  const C = cmd.toUpperCase();
  const h = () => { if (!mem.has(key)) mem.set(key, new Map()); return mem.get(key); };
  switch (C) {
    case 'GET': return mem.has(key) ? mem.get(key) : null;
    case 'SET': mem.set(key, a[0]); return 'OK';
    case 'DEL': { let n = 0; for (const k of [key, ...a]) n += mem.delete(k) ? 1 : 0; return n; }
    case 'HSET': { const m = h(); for (let i = 0; i < a.length; i += 2) m.set(a[i], a[i + 1]); return a.length / 2; }
    case 'HGET': return mem.has(key) ? (mem.get(key).get(a[0]) ?? null) : null;
    case 'HDEL': { const m = mem.get(key); let n = 0; if (m) for (const f of a) n += m.delete(f) ? 1 : 0; return n; }
    case 'HGETALL': { const m = mem.get(key); return m ? [...m].flat() : []; }
    case 'INCR': { const v = (Number(mem.get(key)) || 0) + 1; mem.set(key, String(v)); return v; }
    case 'EXPIRE': return 1;
    default: throw new Error('memory store: unsupported ' + C);
  }
}

export async function pipe(cmds) {
  if (!cmds.length) return [];
  if (MEMORY) return cmds.map(c => memExec(c.map(String)));
  if (!RURL || !RTOK) throw new HttpError(503, 'Database belum dihubungkan. Tambahkan Upstash Redis di Vercel (Storage) lalu deploy ulang.');
  const r = await fetch(RURL.replace(/\/$/, '') + '/pipeline', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + RTOK, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmds.map(c => c.map(String))),
  });
  if (!r.ok) throw new HttpError(502, 'Database menolak permintaan (HTTP ' + r.status + ')');
  const out = await r.json();
  return out.map(x => { if (x.error) throw new HttpError(502, 'Database: ' + x.error); return x.result; });
}
export const cmd = async (...c) => (await pipe([c]))[0];
export const toObj = arr => { const o = {}; if (Array.isArray(arr)) for (let i = 0; i < arr.length; i += 2) o[arr[i]] = arr[i + 1]; else if (arr) Object.assign(o, arr); return o; };
export const parseJ = s => { try { return JSON.parse(s); } catch { return null; } };

export const K = {
  projects: 'tsv:projects',
  geo: id => 'tsv:geo:' + id,
  tasks: id => 'tsv:tasks:' + id,
  login: ip => 'tsv:login:' + ip,
};

/* ---------- auth ---------- */
function users() {
  const out = {};
  for (const part of (process.env.ADMIN_USERS || '').split(/[,\n]/)) {
    const i = part.indexOf(':');
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  if (process.env.ADMIN_USERNAME && process.env.ADMIN_PASSWORD) out[process.env.ADMIN_USERNAME.trim()] = process.env.ADMIN_PASSWORD;
  return out;
}
export const authConfigured = () => Object.keys(users()).length > 0;
const secret = () => process.env.AUTH_SECRET || crypto.createHash('sha256').update('tsv|' + JSON.stringify(users())).digest('hex');
const b64u = b => Buffer.from(b).toString('base64url');
const hmac = s => crypto.createHmac('sha256', secret()).update(s).digest('base64url');
const sameStr = (a, b) => crypto.timingSafeEqual(crypto.createHash('sha256').update(String(a)).digest(), crypto.createHash('sha256').update(String(b)).digest());

export function checkPassword(u, p) {
  const all = users(); let ok = false;
  for (const [name, pass] of Object.entries(all)) if (sameStr(name, u) & sameStr(pass, p)) ok = true;
  return ok;
}
export const SESSION_DAYS = 7;
export function makeToken(u) { const body = b64u(JSON.stringify({ u, exp: Date.now() + SESSION_DAYS * 864e5 })); return body + '.' + hmac(body); }
function readToken(t) {
  if (!t || typeof t !== 'string') return null;
  const [body, sig] = t.split('.');
  if (!body || !sig || !sameStr(sig, hmac(body))) return null;
  const v = parseJ(Buffer.from(body, 'base64url').toString());
  if (!v || !v.u || v.exp < Date.now() || !(v.u in users())) return null;
  return v.u;
}
export function cookies(req) {
  const o = {};
  for (const p of String(req.headers.cookie || '').split(';')) { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); }
  return o;
}
export const COOKIE = 'tsv_sess';
export const adminUser = req => readToken(cookies(req)[COOKIE]);
export function requireAdmin(req) { const u = adminUser(req); if (!u) throw new HttpError(401, 'Perlu masuk sebagai admin'); return u; }
export function sessionCookie(token, maxAge) {
  const secure = process.env.VERCEL || process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return `${COOKIE}=${token ? encodeURIComponent(token) : ''}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}
export const clientIp = req => String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'x').split(',')[0].trim();

/* ---------- http ---------- */
export function handler(methods) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const fn = methods[req.method];
      if (!fn) throw new HttpError(405, 'Metode tidak didukung');
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        // Same-origin check for writes (cookie auth): block cross-site form posts.
        const o = req.headers.origin, h = req.headers['x-forwarded-host'] || req.headers.host;
        if (o && h && new URL(o).host !== h) throw new HttpError(403, 'Asal permintaan tidak diizinkan');
        if (typeof req.body === 'string') req.body = parseJ(req.body);
        req.body = req.body || {};
      }
      const out = await fn(req, res);
      if (!res.writableEnded) res.status(200).json(out ?? { ok: true });
    } catch (e) {
      const st = e.status || 500;
      if (st >= 500) console.error(e);
      res.status(st).json({ error: e.status ? e.message : 'Terjadi kesalahan di server' });
    }
  };
}

/* ---------- validation ---------- */
export const TYPES = ['pasang', 'ukur', 'terbang'];
export const STATUS = ['rencana', 'selesai', 'tidak'];
const str = (v, n) => String(v ?? '').trim().slice(0, n);
const num = v => { const x = Number(v); return Number.isFinite(x) ? Math.round(x * 1e7) / 1e7 : null; };
const ring = c => Array.isArray(c) ? c.map(p => [num(p[0]), num(p[1])]).filter(p => p[0] !== null && p[1] !== null) : [];
const tid = v => str(v, 24).replace(/[^\w.\- ]/g, '');

export function cleanGeo(g) {
  if (!g || typeof g !== 'object') throw new HttpError(400, 'Data geometri KML kosong');
  const seen = new Set();
  const pts = (Array.isArray(g.pts) ? g.pts : []).map(p => ({ id: tid(p.id), k: ['CP', 'BM', 'CORS'].includes(p.k) ? p.k : 'CP', x: num(p.x), y: num(p.y), h: num(p.h) ?? 0 }))
    .filter(p => p.id && p.x !== null && p.y !== null && !seen.has(p.k + p.id) && seen.add(p.k + p.id));
  const gs = new Set();
  const grids = (Array.isArray(g.grids) ? g.grids : []).map(x => ({ id: tid(x.id), c: ring(x.c) })).filter(x => x.id && x.c.length >= 3 && !gs.has(x.id) && gs.add(x.id));
  const aoi = ring(g.aoi);
  const lines = (Array.isArray(g.lines) ? g.lines : []).map(l => ({ id: tid(l.id), c: ring(l.c) })).filter(l => l.c.length >= 2);
  if (!pts.some(p => p.k !== 'CORS') && !grids.length) throw new HttpError(400, 'KML tidak berisi titik CP/BM maupun grid terbang');
  if (pts.length > 2000 || grids.length > 2000) throw new HttpError(400, 'KML terlalu besar (maks. 2000 titik dan 2000 grid)');
  return { pts, grids, aoi, lines };
}
const PAL = ['#e0115f', '#1f5fd1', '#b96b00', '#7c3aed', '#0e7490', '#be185d', '#4d7c0f', '#c2410c', '#1e3a8a', '#9d174d'];
export function cleanTeam(t) {
  const out = [], ids = new Set();
  for (const [i, p] of (Array.isArray(t) ? t : []).entries()) {
    const id = str(p?.id, 12).replace(/[^\w-]/g, '') || 'p' + crypto.randomBytes(3).toString('hex');
    if (ids.has(id)) continue; ids.add(id);
    const color = /^#[0-9a-f]{6}$/i.test(p?.color) ? p.color : PAL[i % PAL.length];
    out.push({ id, name: str(p?.name, 40) || 'Personel ' + (i + 1), color, active: p?.active !== false });
    if (out.length >= 50) break;
  }
  return out;
}
export function cleanMeta(b) {
  const name = str(b.name, 80);
  if (!name) throw new HttpError(400, 'Nama project wajib diisi');
  return { name, client: str(b.client, 120), note: str(b.note, 400) };
}
export function cleanTask(v, targets) {
  if (!v || typeof v !== 'object') return null;
  const t = { date: str(v.date, 10), type: str(v.type, 10), target: tid(v.target), person: str(v.person, 12), status: str(v.status, 10), note: str(v.note, 300), ts: Date.now() };
  if (!/^\d{4}-\d\d-\d\d$/.test(t.date) || !TYPES.includes(t.type) || !STATUS.includes(t.status) || !t.person) return null;
  if (!(t.type === 'terbang' ? targets.grids : targets.pts).has(t.target)) return null;
  t.id = t.date + '_' + t.type + '_' + t.target;
  return t;
}
export const targetsOf = geo => ({ pts: new Set(geo.pts.filter(p => p.k !== 'CORS').map(p => p.id)), grids: new Set(geo.grids.map(g => g.id)) });
export const newId = name => (String(name).toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_-]+/g, '-').slice(0, 32) || 'project') + '-' + crypto.randomBytes(2).toString('hex');
