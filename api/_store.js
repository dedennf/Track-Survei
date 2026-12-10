// Storage: Supabase (Postgres via PostgREST) in production, in-memory for local dev.
// The Supabase secret / service_role key is only used here on the server, never sent to the browser.
// Tables are created by supabase/schema.sql (RLS on, no policies: only the server key can read/write).

const SB_URL = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
const SB_KEY = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const MEMORY = !SB_URL && (process.env.LOCAL_DEV === '1' || !process.env.VERCEL);

export class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

/* ---------- Supabase ---------- */
async function sb(path, { method = 'GET', body, prefer, range } = {}) {
  if (!SB_URL || !SB_KEY) throw new HttpError(503, 'Database belum dihubungkan. Isi SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY di Environment Variables Vercel lalu deploy ulang.');
  const headers = { apikey: SB_KEY, 'Content-Type': 'application/json', Accept: 'application/json' };
  if (SB_KEY.startsWith('eyJ')) headers.Authorization = 'Bearer ' + SB_KEY; // legacy JWT keys; new sb_secret_ keys go in apikey only
  if (prefer) headers.Prefer = prefer;
  if (range) headers.Range = range;
  const r = await fetch(SB_URL + '/rest/v1/' + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text();
  if (!r.ok) {
    let msg = text; try { const j = JSON.parse(text); msg = j.message || j.hint || text; } catch {}
    if (/relation .* does not exist|Could not find the table/i.test(msg)) throw new HttpError(503, 'Tabel database belum dibuat. Jalankan supabase/schema.sql di SQL Editor Supabase.');
    throw new HttpError(502, 'Database: ' + String(msg).slice(0, 200));
  }
  return text ? JSON.parse(text) : null;
}
const q = encodeURIComponent;
const inList = ids => 'in.(' + ids.map(x => '"' + String(x).replace(/["\\]/g, '') + '"').join(',') + ')';
async function sbAll(path) { // PostgREST caps rows per request (often 1000): page through.
  const out = [], size = 1000;
  for (let from = 0; ; from += size) {
    const rows = await sb(path, { range: `${from}-${from + size - 1}` });
    out.push(...rows);
    if (rows.length < size) return out;
  }
}
const iso = ms => new Date(ms || Date.now()).toISOString();

const supabase = {
  async listProjects() { return (await sbAll('tsv_projects?select=data&order=updated_at.desc')).map(r => r.data); },
  async allTasks() { // { projectId: [task, ...] }
    const o = {};
    for (const r of await sbAll('tsv_tasks?select=project_id,data&order=project_id,id')) (o[r.project_id] ??= []).push(r.data);
    return o;
  },
  async getProject(id) { const r = await sb(`tsv_projects?select=data&id=eq.${q(id)}`); return r[0]?.data || null; },
  async getGeo(id) { const r = await sb(`tsv_geo?select=geo&project_id=eq.${q(id)}`); return r[0]?.geo || null; },
  async getTasks(id) { return (await sbAll(`tsv_tasks?select=data&project_id=eq.${q(id)}&order=id`)).map(r => r.data); },
  async saveProject(p) { await sb('tsv_projects?on_conflict=id', { method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal', body: [{ id: p.id, data: p, updated_at: iso(p.updated) }] }); },
  async saveGeo(id, geo) { await sb('tsv_geo?on_conflict=project_id', { method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal', body: [{ project_id: id, geo }] }); },
  async deleteProject(id) { await sb(`tsv_projects?id=eq.${q(id)}`, { method: 'DELETE', prefer: 'return=minimal' }); }, // geo + tasks cascade
  async upsertTasks(id, list) {
    if (list.length) await sb('tsv_tasks?on_conflict=project_id,id', { method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal', body: list.map(t => ({ project_id: id, id: t.id, data: t, updated_at: iso(t.ts) })) });
  },
  async removeTasks(id, ids) {
    for (let i = 0; i < ids.length; i += 100) await sb(`tsv_tasks?project_id=eq.${q(id)}&id=${q(inList(ids.slice(i, i + 100)))}`, { method: 'DELETE', prefer: 'return=minimal' });
  },
  async loginHit(ip) { return Number(await sb('rpc/tsv_login_hit', { method: 'POST', body: { p_ip: ip } })) || 0; },
  async loginReset(ip) { await sb(`tsv_login?ip=eq.${q(ip)}`, { method: 'DELETE', prefer: 'return=minimal' }); },
};

/* ---------- memory (local dev only) ---------- */
const M = globalThis.__tsvMem || (globalThis.__tsvMem = { projects: new Map(), geo: new Map(), tasks: new Map(), login: new Map() });
const clone = v => v == null ? v : JSON.parse(JSON.stringify(v));
const memory = {
  async listProjects() { return [...M.projects.values()].map(clone).sort((a, b) => b.updated - a.updated); },
  async allTasks() { const o = {}; for (const [id, m] of M.tasks) o[id] = [...m.values()].map(clone); return o; },
  async getProject(id) { return clone(M.projects.get(id)) || null; },
  async getGeo(id) { return clone(M.geo.get(id)) || null; },
  async getTasks(id) { return [...(M.tasks.get(id)?.values() || [])].map(clone); },
  async saveProject(p) { M.projects.set(p.id, clone(p)); },
  async saveGeo(id, g) { M.geo.set(id, clone(g)); },
  async deleteProject(id) { M.projects.delete(id); M.geo.delete(id); M.tasks.delete(id); },
  async upsertTasks(id, list) { if (!M.tasks.has(id)) M.tasks.set(id, new Map()); for (const t of list) M.tasks.get(id).set(t.id, clone(t)); },
  async removeTasks(id, ids) { for (const x of ids) M.tasks.get(id)?.delete(x); },
  async loginHit(ip) { const v = M.login.get(ip); const now = Date.now(); const n = v && v.reset > now ? v.n + 1 : 1; M.login.set(ip, { n, reset: v && v.reset > now ? v.reset : now + 9e5 }); return n; },
  async loginReset(ip) { M.login.delete(ip); },
};

export const store = MEMORY ? memory : supabase;
export const storeName = MEMORY ? 'memory' : 'supabase';
