// Pass-through for Google Drive photos used in daily reports, so the browser can draw them
// into the PDF (Drive itself sends no CORS headers). Nothing is stored: the image is fetched
// and streamed back with a cache header. Only Drive file ids are accepted (no open proxy).
const SRC = id => [`https://drive.google.com/thumbnail?id=${id}&sz=w1600`, `https://lh3.googleusercontent.com/d/${id}=w1600`];
export default async function img(req, res) {
  const id = String(req.query.id || '');
  if (req.method !== 'GET' || !/^[\w-]{20,100}$/.test(id)) { res.statusCode = 400; return res.end('bad request'); }
  for (const u of SRC(id)) {
    try {
      const r = await fetch(u, { redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 (TrackSurvei)' } });
      const ct = r.headers.get('content-type') || '';
      if (!r.ok || !ct.startsWith('image/')) continue;
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length > 4e6) continue;
      res.setHeader('Content-Type', ct);
      res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.statusCode = 200;
      return res.end(buf);
    } catch { /* try next source */ }
  }
  res.statusCode = 404;
  res.setHeader('Cache-Control', 'no-store');
  res.end('Foto tidak bisa diambil. Pastikan akses Drive: Siapa saja yang memiliki link.');
}
