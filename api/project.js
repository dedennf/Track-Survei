import { handler, HttpError, pipe, K, toObj, parseJ } from './_lib.js';

// Public: one project with geometry and all tasks.
export default handler({
  GET: async req => {
    const id = String(req.query.id || '');
    const [p, g, t] = await pipe([['HGET', K.projects, id], ['GET', K.geo(id)], ['HGETALL', K.tasks(id)]]);
    const project = parseJ(p);
    if (!project) throw new HttpError(404, 'Project tidak ditemukan');
    return { project, geo: parseJ(g) || { pts: [], grids: [], aoi: [], lines: [] }, tasks: Object.values(toObj(t)).map(parseJ).filter(Boolean) };
  },
});
