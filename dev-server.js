// Local dev server that mimics Vercel: static files + /api/* functions.
// Without KV_REST_API_URL it uses an in-memory store (data is lost on restart).
//   ADMIN_USERNAME=admin ADMIN_PASSWORD=rahasia node dev-server.js
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
process.env.LOCAL_DEV ??= '1';
const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.kml': 'application/vnd.google-earth.kml+xml', '.webmanifest': 'application/manifest+json' };
http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  res.status = c => { res.statusCode = c; return res; };
  res.json = o => { if (!res.getHeader('Content-Type')) res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)); };
  const m = u.pathname.match(/^\/api\/([\w-]+)$/);
  if (m && !m[1].startsWith('_')) {
    const f = path.join(ROOT, 'api', m[1] + '.js');
    if (!fs.existsSync(f)) return res.status(404).json({ error: 'not found' });
    req.query = Object.fromEntries(u.searchParams);
    let raw = ''; for await (const c of req) raw += c;
    req.body = raw ? (() => { try { return JSON.parse(raw); } catch { return raw; } })() : undefined;
    return (await import(pathToFileURL(f))).default(req, res);
  }
  let p = path.normalize(decodeURIComponent(u.pathname)).replace(/^([/\\])+/, '');
  if (!p || p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end('404'); }
  res.setHeader('Content-Type', MIME[path.extname(f)] || 'application/octet-stream');
  fs.createReadStream(f).pipe(res);
}).listen(PORT, () => console.log('http://localhost:' + PORT));
