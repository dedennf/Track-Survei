// Shared helpers for the API: admin auth, validation, http wrapper. Storage lives in _store.js.
// Files in /api that start with "_" are not exposed as routes by Vercel.
import crypto from 'node:crypto';

import { HttpError, store } from './_store.js';
export { HttpError, store, storeName } from './_store.js';
export const parseJ = s => { try { return JSON.parse(s); } catch { return null; } };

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

// Owner accounts come from env (ADMIN_USERNAME/ADMIN_PASSWORD or ADMIN_USERS): full access, manage accounts.
// Extra accounts are stored in the database (tsv:users), with a scrypt hash and a list of project ids they manage.
export function checkEnvPassword(u, p) {
  const all = users(); let ok = false;
  for (const [name, pass] of Object.entries(all)) if (sameStr(name, u) & sameStr(pass, p)) ok = true;
  return ok;
}
export const isEnvUser = u => Object.prototype.hasOwnProperty.call(users(), u);
export const hashPw = (pw, salt = crypto.randomBytes(16).toString('hex')) => ({ salt, hash: crypto.scryptSync(String(pw), salt, 32).toString('hex') });
export const checkDbPassword = (acc, pw) => !!acc && sameStr(hashPw(pw, acc.salt).hash, acc.hash);
export const USER_RE = /^[a-z0-9._-]{3,32}$/;
export function cleanPw(pw) { pw = String(pw || ''); if (pw.length < 8 || pw.length > 128) throw new HttpError(400, 'Password minimal 8 karakter'); return pw; }
export const SESSION_DAYS = 7;
export function makeToken(u, s) { const body = b64u(JSON.stringify({ u, s: s || undefined, exp: Date.now() + SESSION_DAYS * 864e5 })); return body + '.' + hmac(body); }
async function readToken(t) {
  if (!t || typeof t !== 'string') return null;
  const [body, sig] = t.split('.');
  if (!body || !sig || !sameStr(sig, hmac(body))) return null;
  const v = parseJ(Buffer.from(body, 'base64url').toString());
  if (!v || !v.u || v.exp < Date.now()) return null;
  if (isEnvUser(v.u)) return { u: v.u, name: v.u, owner: true, projects: null };
  if (!v.s) return null;
  const acc = await store.getUser(v.u);
  if (!acc || acc.stamp !== v.s) return null; // deleted account or password changed
  return { u: acc.u, name: acc.name || acc.u, owner: false, projects: acc.projects || [] };
}
export function cookies(req) {
  const o = {};
  for (const p of String(req.headers.cookie || '').split(';')) { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); }
  return o;
}
export const COOKIE = 'tsv_sess';
export const session = req => readToken(cookies(req)[COOKIE]);
export const canProject = (ss, id) => !!ss && (ss.owner || ss.projects.includes(id));
// Returns the username for "by" fields. With a project id, also checks the account may manage that project.
export async function requireAdmin(req, pid) {
  const ss = await session(req);
  if (!ss) throw new HttpError(401, 'Perlu masuk sebagai admin');
  if (pid !== undefined && !canProject(ss, pid)) throw new HttpError(403, 'Akun ini tidak punya akses ke project ini. Minta admin utama menambahkan aksesnya.');
  req.ss = ss;
  return ss.u;
}
export async function requireOwner(req) { const ss = await session(req); if (!ss) throw new HttpError(401, 'Perlu masuk sebagai admin'); if (!ss.owner) throw new HttpError(403, 'Hanya admin utama yang bisa mengelola akun'); return ss; }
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
    out.push({ id, name: str(p?.name, 40) || 'Personel ' + (i + 1), role: str(p?.role, 40), color, active: p?.active !== false });
    if (out.length >= 50) break;
  }
  return out;
}
export function cleanMeta(b) {
  const name = str(b.name, 80);
  if (!name) throw new HttpError(400, 'Nama project wajib diisi');
  return { name, client: str(b.client, 120), note: str(b.note, 400), drive: httpsUrl(b.drive, 'Link Drive project'), driveView: !!b.driveView };
}
// https link (Drive folder etc). Empty is allowed.
export function httpsUrl(v, what) {
  const s = str(v, 600); if (!s) return '';
  let u; try { u = new URL(s); } catch { throw new HttpError(400, what + ' tidak valid'); }
  if (u.protocol !== 'https:') throw new HttpError(400, what + ' harus diawali https://');
  return u.href;
}
// Hide a project's Drive link from people who may not see it (viewers, unless the admin allowed it).
export const viewProject = (p, ss) => (p && p.drive && !p.driveView && !canProject(ss, p.id) ? { ...p, drive: '' } : p);
// Map sheet branding (per project). Empty fields fall back to the Altimetri defaults in the client.
export function cleanBrand(b) {
  b = b && typeof b === 'object' ? b : {};
  return { org: str(b.org, 80), title: str(b.title, 60), sub: str(b.sub, 60), name: str(b.name, 80), mode: ['def', 'own', 'none'].includes(b.mode) ? b.mode : 'def' };
}
// Logo: '' removes it, otherwise a small PNG/JPEG data URI.
export function cleanLogo(v) {
  if (v === '' || v === null) return '';
  const s = String(v);
  if (!/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(s)) throw new HttpError(400, 'Logo harus berupa gambar PNG atau JPG');
  if (s.length > 400000) throw new HttpError(400, 'Logo terlalu besar (maks. sekitar 300 KB)');
  return s;
}
// Project finance (admin only): a Drive folder link and entries that point to Drive, no receipts stored here.
const url = v => { const s = str(v, 600); if (!s) return ''; let u; try { u = new URL(s); } catch { throw new HttpError(400, 'Link tidak valid: ' + s.slice(0, 60)); } if (u.protocol !== 'https:') throw new HttpError(400, 'Link harus diawali https://'); return u.href; };
export const FIN_KIND = ['keluar', 'masuk'];
export function cleanFin(b) {
  b = b && typeof b === 'object' ? b : {};
  const items = (Array.isArray(b.items) ? b.items : []).slice(0, 2000).map(v => {
    if (!v || typeof v !== 'object') return null;
    const date = str(v.date, 10), amt = Math.round(Number(v.amount) || 0);
    if (!/^\d{4}-\d\d-\d\d$/.test(date)) return null;
    return { id: str(v.id, 16).replace(/[^\w-]/g, '') || crypto.randomBytes(4).toString('hex'), date, kind: FIN_KIND.includes(v.kind) ? v.kind : 'keluar', cat: str(v.cat, 40), desc: str(v.desc, 200), amount: Math.max(0, Math.min(1e13, amt)), link: url(v.link) };
  }).filter(Boolean);
  return { folder: url(b.folder), note: str(b.note, 1000), items };
}
// Daily report: report header settings live on the project, each day's report in its own hash field.
const W3 = ['cerah', 'berawan', 'hujan'];
export function cleanRepCfg(b) {
  b = b && typeof b === 'object' ? b : {};
  return { logo: b.logo === 'none' ? 'none' : 'brand', right: str(b.right, 160), lokasi: str(b.lokasi, 120), zone: str(b.zone, 8) || 'WITA' };
}
const durl = v => { const s = str(v, 600); if (!s) return ''; let u; try { u = new URL(s); } catch { throw new HttpError(400, 'Link foto tidak valid'); } if (u.protocol !== 'https:') throw new HttpError(400, 'Link foto harus diawali https://'); return u.href; };
export function cleanReport(b) {
  b = b && typeof b === 'object' ? b : {};
  const w = b.weather && typeof b.weather === 'object' ? b.weather : {}, tm = Array.isArray(b.times) ? b.times : [];
  const arr = (a, n) => (Array.isArray(a) ? a : []).slice(0, n);
  return {
    weather: { pagi: W3.includes(w.pagi) ? w.pagi : '', siang: W3.includes(w.siang) ? w.siang : '', sore: W3.includes(w.sore) ? w.sore : '' },
    times: [0, 1, 2].map(i => str(tm[i], 24)),
    briefing: str(b.briefing, 200),
    notes: Object.fromEntries(['pasang', 'ukur', 'terbang'].map(k => [k, str(b.notes?.[k], 1000)])),
    body: Object.fromEntries(['pasang', 'ukur', 'terbang'].map(k => [k, str(b.body?.[k], 2000)])),
    pel: Object.fromEntries(['pasang', 'ukur', 'terbang'].map(k => [k, str(b.pel?.[k], 200)])),
    titles: Object.fromEntries(['pasang', 'ukur', 'terbang'].map(k => [k, str(b.titles?.[k], 80)])),
    extra: arr(b.extra, 10).map(x => ({ title: str(x?.title, 80), text: str(x?.text, 1500) })).filter(x => x.title || x.text),
    issues: arr(b.issues, 15).map(x => ({ text: str(x?.text, 500), impact: str(x?.impact, 200), action: str(x?.action, 500), status: ['belum', 'proses', 'selesai'].includes(x?.status) ? x.status : 'belum' })).filter(x => x.text),
    manpower: b.manpower === null ? null : arr(b.manpower, 30).map(x => ({ role: str(x?.role, 60), count: Math.max(0, Math.min(999, Math.round(Number(x?.count) || 0))), note: str(x?.note, 100) })).filter(x => x.role),
    docs: arr(b.docs, 40).map(x => ({ title: str(x?.title, 80), link: durl(x?.link), note: str(x?.note, 300) })).filter(x => x.title || x.link),
    next: str(b.next, 2000),
    closing: str(b.closing, 600),
    docTitle: str(b.docTitle, 80),
  };
}
export function cleanTask(v, targets) {
  if (!v || typeof v !== 'object') return null;
  const t = { date: str(v.date, 10), type: str(v.type, 10), target: tid(v.target), person: str(v.person, 12), status: str(v.status, 10), note: str(v.note, 300), ts: Date.now() };
  const o = Number(v.ord); if (Number.isFinite(o) && o >= 1) t.ord = Math.min(9999, Math.round(o));
  // reschedule links: re = date it was moved to (on the missed task), from = date it came from (on the new task)
  for (const k of ['re', 'from']) if (/^\d{4}-\d\d-\d\d$/.test(String(v[k] || ''))) t[k] = v[k];
  if (!/^\d{4}-\d\d-\d\d$/.test(t.date) || !TYPES.includes(t.type) || !STATUS.includes(t.status) || !t.person) return null;
  if (!(t.type === 'terbang' ? targets.grids : targets.pts).has(t.target)) return null;
  t.id = t.date + '_' + t.type + '_' + t.target;
  return t;
}
export const targetsOf = geo => ({ pts: new Set(geo.pts.filter(p => p.k !== 'CORS').map(p => p.id)), grids: new Set(geo.grids.map(g => g.id)) });
export const newId = name => (String(name).toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_-]+/g, '-').slice(0, 32) || 'project') + '-' + crypto.randomBytes(2).toString('hex');
