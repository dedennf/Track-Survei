import { handler, HttpError, store, requireAdmin, cleanReport } from './_lib.js';

// Daily report. Anyone can read (viewers print it), only admin writes.
// Photos are links to Google Drive, nothing is uploaded here.
const day = v => { const d = String(v || ''); if (!/^\d{4}-\d\d-\d\d$/.test(d)) throw new HttpError(400, 'Tanggal tidak valid'); return d; };
export default handler({
  GET: async req => {
    const id = String(req.query.id || '');
    if (!(await store.getProject(id))) throw new HttpError(404, 'Project tidak ditemukan');
    if (!req.query.date) return { dates: await store.reportDates(id) };
    return { report: await store.getReport(id, day(req.query.date)) };
  },
  PUT: async req => {
    const id = String(req.query.id || ''), d = day(req.query.date);
    const by = await requireAdmin(req, id);
    if (!(await store.getProject(id))) throw new HttpError(404, 'Project tidak ditemukan');
    const report = { ...cleanReport(req.body), updated: Date.now(), by };
    await store.saveReport(id, d, report);
    return { report };
  },
  DELETE: async req => {
    const id = String(req.query.id || '');
    await requireAdmin(req, id);
    await store.deleteReport(id, day(req.query.date));
    return { ok: true };
  },
});
