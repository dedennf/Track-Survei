import { handler, HttpError, cmd, pipe, K, toObj, parseJ, requireAdmin, cleanGeo, cleanTeam, cleanMeta, newId, TYPES } from './_lib.js';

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
  GET: async () => {
    const all = toObj(await cmd('HGETALL', K.projects));
    const ps = Object.values(all).map(parseJ).filter(Boolean);
    const res = await pipe(ps.map(p => ['HGETALL', K.tasks(p.id)]));
    return { projects: ps.map((p, i) => summary(p, p.counts, Object.values(toObj(res[i])).map(parseJ).filter(Boolean))).sort((a, b) => (b.updated || 0) - (a.updated || 0)) };
  },
  // Create project (admin).
  POST: async req => {
    const by = requireAdmin(req);
    const meta = cleanMeta(req.body), geo = cleanGeo(req.body.geo);
    const team = cleanTeam(req.body.team?.length ? req.body.team : [{ name: 'Personel 1' }, { name: 'Personel 2' }, { name: 'Personel 3' }]);
    const id = newId(meta.name), now = Date.now();
    const p = { id, ...meta, team, counts: { ptsN: geo.pts.filter(x => x.k !== 'CORS').length, gridN: geo.grids.length, cp: geo.pts.filter(x => x.k === 'CP').length, bm: geo.pts.filter(x => x.k === 'BM').length, cors: geo.pts.filter(x => x.k === 'CORS').map(x => x.id) }, created: now, updated: now, by };
    await pipe([['SET', K.geo(id), JSON.stringify(geo)], ['HSET', K.projects, id, JSON.stringify(p)]]);
    return { project: p };
  },
  // Update name/team/(optionally) geometry (admin).
  PUT: async req => {
    const by = requireAdmin(req);
    const id = String(req.query.id || '');
    const p = parseJ(await cmd('HGET', K.projects, id));
    if (!p) throw new HttpError(404, 'Project tidak ditemukan');
    const b = req.body, cmds = [];
    if ('name' in b) Object.assign(p, cleanMeta({ ...p, ...b }));
    if ('team' in b) { p.team = cleanTeam(b.team); if (!p.team.length) throw new HttpError(400, 'Tim minimal satu orang'); }
    if (b.geo) { const geo = cleanGeo(b.geo); p.counts = { ptsN: geo.pts.filter(x => x.k !== 'CORS').length, gridN: geo.grids.length, cp: geo.pts.filter(x => x.k === 'CP').length, bm: geo.pts.filter(x => x.k === 'BM').length, cors: geo.pts.filter(x => x.k === 'CORS').map(x => x.id) }; cmds.push(['SET', K.geo(id), JSON.stringify(geo)]); }
    p.updated = Date.now(); p.by = by;
    cmds.push(['HSET', K.projects, id, JSON.stringify(p)]);
    await pipe(cmds);
    return { project: p };
  },
  DELETE: async req => {
    requireAdmin(req);
    const id = String(req.query.id || '');
    await pipe([['HDEL', K.projects, id], ['DEL', K.geo(id), K.tasks(id)]]);
    return { ok: true };
  },
});
