// Storage: Upstash Redis (REST API) in production, in-memory for local dev.
// The Upstash token is only used here on the server, never sent to the browser.
// Keys: tsv:projects (hash id -> project JSON), tsv:geo:<id> (KML geometry JSON),
//       tsv:tasks:<id> (hash taskId -> task JSON), tsv:login:<ip> (login attempt counter),
//       tsv:logo:<id> (map sheet logo as a data URI, loaded only when exporting),
//       tsv:fin:<id> (project finance JSON, admin only), tsv:rep:<id> (hash date -> daily report JSON),
//       tsv:users (hash username -> account JSON with scrypt hash, never sent to the browser).

const R_URL = (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '').replace(/\/$/, '');
const R_TOK = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
const MEMORY = !R_URL && (process.env.LOCAL_DEV === '1' || !process.env.VERCEL);

export class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

/* ---------- Upstash Redis ---------- */
async function pipe(cmds) {
  if (!cmds.length) return [];
  if (!R_URL || !R_TOK) throw new HttpError(503, 'Database belum dihubungkan. Tambahkan Upstash for Redis di Vercel (Storage) lalu deploy ulang.');
  const r = await fetch(R_URL + '/pipeline', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + R_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmds.map(c => c.map(String))),
  });
  if (r.status === 401 || r.status === 403) throw new HttpError(502, 'Token database ditolak. Cek KV_REST_API_TOKEN di Vercel (jangan pakai token read-only).');
  if (!r.ok) throw new HttpError(502, 'Database menolak permintaan (HTTP ' + r.status + ')');
  return (await r.json()).map(x => { if (x.error) throw new HttpError(502, 'Database: ' + x.error); return x.result; });
}
const one = async (...c) => (await pipe([c]))[0];
const hvals = a => { const o = []; if (Array.isArray(a)) for (let i = 1; i < a.length; i += 2) o.push(a[i]); else if (a) o.push(...Object.values(a)); return o; };
const pj = s => { try { return JSON.parse(s); } catch { return null; } };
const K = { projects: 'tsv:projects', geo: id => 'tsv:geo:' + id, tasks: id => 'tsv:tasks:' + id, login: ip => 'tsv:login:' + ip, logo: id => 'tsv:logo:' + id, fin: id => 'tsv:fin:' + id, rep: id => 'tsv:rep:' + id, users: 'tsv:users' };

const redis = {
  async listProjects() { return hvals(await one('HGETALL', K.projects)).map(pj).filter(Boolean); },
  async allTasks() {
    const ids = hvals(await one('HGETALL', K.projects)).map(pj).filter(Boolean).map(p => p.id);
    const res = await pipe(ids.map(id => ['HGETALL', K.tasks(id)]));
    return Object.fromEntries(ids.map((id, i) => [id, hvals(res[i]).map(pj).filter(Boolean)]));
  },
  async getProject(id) { return pj(await one('HGET', K.projects, id)); },
  async getGeo(id) { return pj(await one('GET', K.geo(id))); },
  async getTasks(id) { return hvals(await one('HGETALL', K.tasks(id))).map(pj).filter(Boolean); },
  async saveProject(p) { await one('HSET', K.projects, p.id, JSON.stringify(p)); },
  async saveGeo(id, geo) { await one('SET', K.geo(id), JSON.stringify(geo)); },
  async deleteProject(id) { await pipe([['HDEL', K.projects, id], ['DEL', K.geo(id), K.tasks(id), K.logo(id), K.fin(id), K.rep(id)]]); },
  async getReport(id, d) { return pj(await one('HGET', K.rep(id), d)); },
  async reportDates(id) { const a = await one('HKEYS', K.rep(id)); return Array.isArray(a) ? a.sort() : []; },
  async saveReport(id, d, r) { await one('HSET', K.rep(id), d, JSON.stringify(r)); },
  async deleteReport(id, d) { await one('HDEL', K.rep(id), d); },
  async getFin(id) { return pj(await one('GET', K.fin(id))); },
  async saveFin(id, f) { await one('SET', K.fin(id), JSON.stringify(f)); },
  async getLogo(id) { return (await one('GET', K.logo(id))) || ''; },
  async saveLogo(id, v) { await (v ? one('SET', K.logo(id), v) : one('DEL', K.logo(id))); },
  async upsertTasks(id, list) { if (list.length) await one('HSET', K.tasks(id), ...list.flatMap(t => [t.id, JSON.stringify(t)])); },
  async removeTasks(id, ids) { if (ids.length) await one('HDEL', K.tasks(id), ...ids); },
  async loginHit(ip) { const [n, ttl] = await pipe([['INCR', K.login(ip)], ['TTL', K.login(ip)]]); if (ttl < 0) await one('EXPIRE', K.login(ip), 900); return Number(n) || 0; },
  async loginReset(ip) { await one('DEL', K.login(ip)); },
  async listUsers() { return hvals(await one('HGETALL', K.users)).map(pj).filter(Boolean); },
  async getUser(u) { return pj(await one('HGET', K.users, u)); },
  async saveUser(a) { await one('HSET', K.users, a.u, JSON.stringify(a)); },
  async deleteUser(u) { await one('HDEL', K.users, u); },
};

/* ---------- memory (local dev only) ---------- */
const M = globalThis.__tsvMem || (globalThis.__tsvMem = { projects: new Map(), geo: new Map(), tasks: new Map(), login: new Map(), logo: new Map(), fin: new Map(), rep: new Map(), users: new Map() });
const clone = v => v == null ? v : JSON.parse(JSON.stringify(v));
const memory = {
  async listProjects() { return [...M.projects.values()].map(clone).sort((a, b) => b.updated - a.updated); },
  async allTasks() { const o = {}; for (const [id, m] of M.tasks) o[id] = [...m.values()].map(clone); return o; },
  async getProject(id) { return clone(M.projects.get(id)) || null; },
  async getGeo(id) { return clone(M.geo.get(id)) || null; },
  async getTasks(id) { return [...(M.tasks.get(id)?.values() || [])].map(clone); },
  async saveProject(p) { M.projects.set(p.id, clone(p)); },
  async saveGeo(id, g) { M.geo.set(id, clone(g)); },
  async deleteProject(id) { M.projects.delete(id); M.geo.delete(id); M.tasks.delete(id); M.logo.delete(id); M.fin.delete(id); M.rep.delete(id); },
  async getReport(id, d) { return clone(M.rep.get(id)?.get(d)) || null; },
  async reportDates(id) { return [...(M.rep.get(id)?.keys() || [])].sort(); },
  async saveReport(id, d, r) { if (!M.rep.has(id)) M.rep.set(id, new Map()); M.rep.get(id).set(d, clone(r)); },
  async deleteReport(id, d) { M.rep.get(id)?.delete(d); },
  async getFin(id) { return clone(M.fin.get(id)) || null; },
  async saveFin(id, f) { M.fin.set(id, clone(f)); },
  async getLogo(id) { return M.logo.get(id) || ''; },
  async saveLogo(id, v) { if (v) M.logo.set(id, v); else M.logo.delete(id); },
  async upsertTasks(id, list) { if (!M.tasks.has(id)) M.tasks.set(id, new Map()); for (const t of list) M.tasks.get(id).set(t.id, clone(t)); },
  async removeTasks(id, ids) { for (const x of ids) M.tasks.get(id)?.delete(x); },
  async loginHit(ip) { const v = M.login.get(ip); const now = Date.now(); const n = v && v.reset > now ? v.n + 1 : 1; M.login.set(ip, { n, reset: v && v.reset > now ? v.reset : now + 9e5 }); return n; },
  async loginReset(ip) { M.login.delete(ip); },
  async listUsers() { return [...M.users.values()].map(clone); },
  async getUser(u) { return clone(M.users.get(u)) || null; },
  async saveUser(a) { M.users.set(a.u, clone(a)); },
  async deleteUser(u) { M.users.delete(u); },
};

export const store = MEMORY ? memory : redis;
export const storeName = MEMORY ? 'memory' : 'upstash';
