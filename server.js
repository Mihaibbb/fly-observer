// Pornire: node server.js, apoi http://localhost:3000
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import os from 'node:os'; import { fileURLToPath } from 'node:url';
// Variabilele din .env (dacă există) trebuie citite înainte ca lib/surse.js să fie încărcat.
try { process.loadEnvFile(); } catch { }
const { handle } = await import('./lib/surse.js');
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public'), port = +process.env.PORT || 3000, T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webp': 'image/webp', '.css': 'text/css; charset=utf-8' };
http.createServer((q, s) => {
  let p; try { p = decodeURIComponent(new URL(q.url, 'http://x').pathname); } catch { s.statusCode = 400; return s.end(); }
  if (p.startsWith('/api/')) return handle(p.slice(5), q, s);
  const f = path.join(root, p === '/' ? 'index.html' : p); if (!f.startsWith(root + path.sep) || !T[path.extname(f)]) { s.statusCode = 404; return s.end('404'); }
  fs.readFile(f, (e, b) => { if (e) { s.statusCode = 404; return s.end('404'); } s.setHeader('content-type', T[path.extname(f)]); s.setHeader('cache-control', /data/.test(p) ? 'public, max-age=86400' : 'no-cache'); if (!f.endsWith('.webp') && /gzip/.test(q.headers['accept-encoding'] || '')) { s.setHeader('content-encoding', 'gzip'); b = zlib.gzipSync(b); } s.end(b); });
}).listen(port, () => { console.log(`Fly Observer: http://localhost:${port}`); for (const l of Object.values(os.networkInterfaces()).flat()) if (l.family === 'IPv4' && !l.internal) console.log(`On another device on this network: http://${l.address}:${port} (the voice guide needs localhost or https)`); });
