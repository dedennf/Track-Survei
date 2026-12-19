import { handler, HttpError, store, requireAdmin, session, viewProject, cleanGeo, cleanTeam, cleanMeta, cleanBrand, cleanLogo, cleanRepCfg, newId, TYPES } from './_lib.js';

function summary(p, geo, tasks) {
  const tg = { pasang: geo.ptsN, ukur: geo.ptsN, terbang: geo.gridN };
  const done = { pasang: new Set(), ukur: new Set(), terbang: new Set() }, plan = { pasang: new Set(), ukur: new Set(), terbang: new Set() };
  let last = '', s = 0, f = 0, w = 0;
  const today = new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10); // WITA
  for (const t of tasks) {
    if (t.status === 'selesai') done[t.type].add(t.target); else if (t.status === 'rencana') plan[t.type].add(t.target);
    if (t.date <= today) { if (t.status === 'selesai') s++; else if (t.status === 'tidak') f++; else w++; }
    if (t.date > last && t.date <= today) last = t.date;
  }
  const prog = {};
  for (const ty of TYPES) prog[ty] = { done: done[ty].size, plan: [...plan[ty]].filter(x => !done[ty].has(x)).length, total: tg[ty] };
  return { ...p, prog, real: { s, f, w }, last, tasksN: tasks.length };
}

export default handler({
  // Public list with progress per project.
  GET: async req => {
    const [ps, all, ss] = await Promise.all([store.listProjects(), store.allTasks(), session(req)]);
    return { projects: ps.map(p => summary(viewProject(p, ss), p.counts, all[p.id] || [])).sort((a, b) => (b.updated || 0) - (a.updated || 0)) };
  },
  // Create project (admin).
  POST: async req => {
    const by = await requireAdmin(req);
    const meta = cleanMeta(req.body), geo = cleanGeo(req.body.geo);
    const team = cleanTeam(req.body.team?.length ? req.body.team : [{ name: 'Personel 1' }, { name: 'Personel 2' }, { name: 'Personel 3' }]);
    const id = newId(meta.name), now = Date.now();
    const brand = cleanBrand(req.body.brand), logo = 'logo' in req.body ? cleanLogo(req.body.logo) : '';
    brand.logo = !!logo;
    const p = { id, ...meta, brand, team, counts: { ptsN: geo.pts.filter(x => x.k !== 'CORS').length, gridN: geo.grids.length, cp: geo.pts.filter(x => x.k === 'CP').length, bm: geo.pts.filter(x => x.k === 'BM').length, cors: geo.pts.filter(x => x.k === 'CORS').map(x => x.id) }, created: now, updated: now, by };
    await store.saveProject(p);
    await store.saveGeo(id, geo);
    if (logo) await store.saveLogo(id, logo);
    // a database account gets access to the project it created
    if (!req.ss.owner) { const acc = await store.getUser(req.ss.u); if (acc) { acc.projects = [...new Set([...(acc.projects || []), id])]; await store.saveUser(acc); } }
    return { project: p };
  },
  // Update name/team/(optionally) geometry (admin).
  PUT: async req => {
    const id = String(req.query.id || '');
    const by = await requireAdmin(req, id);
    const p = await store.getProject(id);
    if (!p) throw new HttpError(404, 'Project tidak ditemukan');
    const b = req.body;let geo = null;
    if ('name' in b) Object.assign(p, cleanMeta({ ...p, ...b }));
    let logo = null;
    if ('brand' in b) p.brand = { ...cleanBrand(b.brand), logo: !!p.brand?.logo };
    if ('logo' in b) { logo = cleanLogo(b.logo); p.brand = { ...cleanBrand(p.brand), logo: !!logo }; }
    if ('repcfg' in b) p.repcfg = cleanRepCfg(b.repcfg);
    if ('team' in b) { p.team = cleanTeam(b.team); if (!p.team.length) throw new HttpError(400, 'Tim minimal satu orang'); }
    if (b.geo) { geo = cleanGeo(b.geo); p.counts = { ptsN: geo.pts.filter(x => x.k !== 'CORS').length, gridN: geo.grids.length, cp: geo.pts.filter(x => x.k === 'CP').length, bm: geo.pts.filter(x => x.k === 'BM').length, cors: geo.pts.filter(x => x.k === 'CORS').map(x => x.id) }; }
    p.updated = Date.now(); p.by = by;
    await store.saveProject(p);
    if (geo) await store.saveGeo(id, geo);
    if (logo !== null) await store.saveLogo(id, logo);
    return { project: p };
  },
  DELETE: async req => {
    const id = String(req.query.id || '');
    await requireAdmin(req, id);
    await store.deleteProject(id);
    for (const a of await store.listUsers()) if ((a.projects || []).includes(id)) { a.projects = a.projects.filter(x => x !== id); await store.saveUser(a); }
    return { ok: true };
  },
});
