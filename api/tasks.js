import { handler, HttpError, cmd, pipe, K, parseJ, requireAdmin, cleanTask, targetsOf } from './_lib.js';

// Admin: batch upsert / delete tasks of one project. Each task is its own hash field,
// so two admins editing different tasks never overwrite each other.
export default handler({
  POST: async req => {
    const by = requireAdmin(req);
    const id = String(req.query.id || '');
    const [p, g] = await pipe([['HGET', K.projects, id], ['GET', K.geo(id)]]);
    const project = parseJ(p), geo = parseJ(g);
    if (!project || !geo) throw new HttpError(404, 'Project tidak ditemukan');
    const tg = targetsOf(geo);
    const up = (Array.isArray(req.body.upsert) ? req.body.upsert : []).slice(0, 500).map(t => cleanTask(t, tg)).filter(Boolean).map(t => ({ ...t, by }));
    const rm = (Array.isArray(req.body.remove) ? req.body.remove : []).slice(0, 500).map(String).filter(x => /^\d{4}-\d\d-\d\d_\w+_[\w.\- ]+$/.test(x));
    if (!up.length && !rm.length) throw new HttpError(400, 'Tidak ada perubahan yang valid');
    const cmds = [];
    if (up.length) cmds.push(['HSET', K.tasks(id), ...up.flatMap(t => [t.id, JSON.stringify(t)])]);
    if (rm.length) cmds.push(['HDEL', K.tasks(id), ...rm]);
    project.updated = Date.now();
    cmds.push(['HSET', K.projects, id, JSON.stringify(project)]);
    await pipe(cmds);
    return { ok: true, saved: up.map(t => t.id), removed: rm, ts: project.updated };
  },
});
