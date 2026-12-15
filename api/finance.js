import { handler, HttpError, store, requireAdmin, cleanFin } from './_lib.js';

// Project finance, admin only (viewers get 401). Saved as one document with a revision
// number so two admins editing at once do not silently overwrite each other.
export default handler({
  GET: async req => {
    const id = String(req.query.id || '');
    await requireAdmin(req, id);
    if (!(await store.getProject(id))) throw new HttpError(404, 'Project tidak ditemukan');
    return { fin: (await store.getFin(id)) || { folder: '', note: '', items: [], rev: 0 } };
  },
  PUT: async req => {
    const id = String(req.query.id || '');
    const by = await requireAdmin(req, id);
    if (!(await store.getProject(id))) throw new HttpError(404, 'Project tidak ditemukan');
    const cur = (await store.getFin(id)) || { rev: 0 };
    if (Number(req.body.rev || 0) !== Number(cur.rev || 0)) throw new HttpError(409, 'Data keuangan baru saja diubah admin lain. Muat ulang lalu ulangi.');
    const fin = { ...cleanFin(req.body), rev: (cur.rev || 0) + 1, updated: Date.now(), by };
    await store.saveFin(id, fin);
    return { fin };
  },
});
