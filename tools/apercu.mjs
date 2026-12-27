// Aperçu sur cet ordinateur, après « npm run build:enligne » : npm run apercu, puis http://localhost:5330
// Les annonces viennent du site publié ; rien n'y est écrit.
import http from 'node:http'; import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'; import path from 'node:path';
import { prix, vitrine } from '../lib/accueil.mjs';
const D = path.resolve('public'), PORT = Number(process.env.PORT) || 5330, SITE = 'https://live-estates.vercel.app/api/biens';
// planete.json et peindre.js ne servent qu’à refaire les sols et les images fixes : lus dans site/, absents de la version en ligne
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.txt': 'text/plain; charset=utf-8' };
const plus = () => JSON.parse(readFileSync(D + '/ville/annonces.json', 'utf8')).biens, API = { '/api/biens': d => d, '/api/prix': d => prix(d, plus()), '/api/vitrine': vitrine };
http.createServer(async (q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (API[p]) { try { const a = await fetch(SITE, { signal: AbortSignal.timeout(20000) }); if (!a.ok) throw Error(a.status); r.writeHead(200, { 'content-type': T['.json'], 'cache-control': 'no-store' }); return r.end(JSON.stringify(API[p](await a.json()))); } catch (e) { console.error(p, e.message); return r.writeHead(502).end(); } }
  if (p.endsWith('/')) p += 'index.html'; const prep = /^\/(?:planete\.json|peindre\.js)$/.test(p), f = prep ? path.resolve('site' + p) : path.join(D, p); if (!prep && !f.startsWith(D + path.sep) || !existsSync(f) || !statSync(f).isFile()) return r.writeHead(404).end('Introuvable');
  const n = statSync(f).size, h = { 'content-type': T[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store', 'accept-ranges': 'bytes' }, m = /^bytes=(\d+)-(\d*)$/.exec(q.headers.range || ''); // vidéo : lue par morceaux
  if (m && +m[1] < n) { const a = +m[1], b = Math.min(m[2] ? +m[2] : n - 1, n - 1); r.writeHead(206, { ...h, 'content-range': `bytes ${a}-${b}/${n}`, 'content-length': b - a + 1 }); return createReadStream(f, { start: a, end: b }).pipe(r); }
  r.writeHead(200, { ...h, 'content-length': n }); createReadStream(f).pipe(r);
}).listen(PORT, '127.0.0.1', () => console.log(`http://localhost:${PORT}`));
