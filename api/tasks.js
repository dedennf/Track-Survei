import { handler, HttpError, store, requireAdmin, cleanTask, targetsOf } from './_lib.js';

// Admin: batch upsert / delete tasks of one project. Each task is its own row,
// so two admins editing different tasks never overwrite each other.
export default handler({
  POST: async req => {
    const id = String(req.query.id || '');
    const by = await requireAdmin(req, id);
    const [project, geo] = await Promise.all([store.getProject(id), store.getGeo(id)]);
    if (!project || !geo) throw new HttpError(404, 'Project tidak ditemukan');
    const tg = targetsOf(geo);
    const up = (Array.isArray(req.body.upsert) ? req.body.upsert : []).slice(0, 500).map(t => cleanTask(t, tg)).filter(Boolean).map(t => ({ ...t, by }));
    const rm = (Array.isArray(req.body.remove) ? req.body.remove : []).slice(0, 500).map(String).filter(x => /^\d{4}-\d\d-\d\d_\w+_[\w.\- ]+$/.test(x));
    if (!up.length && !rm.length) throw new HttpError(400, 'Tidak ada perubahan yang valid');
    await store.upsertTasks(id, up);
    await store.removeTasks(id, rm);
    project.updated = Date.now();
    await store.saveProject(project);
    return { ok: true, saved: up.map(t => t.id), removed: rm, ts: project.updated };
  },
});
