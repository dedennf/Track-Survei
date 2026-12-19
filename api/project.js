import { handler, HttpError, store, session, viewProject } from './_lib.js';

// Public: one project with geometry and all tasks.
export default handler({
  GET: async req => {
    const id = String(req.query.id || '');
    if (req.query.logo) return { logo: await store.getLogo(id) };
    const [project, geo, tasks] = await Promise.all([store.getProject(id), store.getGeo(id), store.getTasks(id)]);
    if (!project) throw new HttpError(404, 'Project tidak ditemukan');
    return { project: viewProject(project, await session(req)), geo: geo || { pts: [], grids: [], aoi: [], lines: [] }, tasks };
  },
});
