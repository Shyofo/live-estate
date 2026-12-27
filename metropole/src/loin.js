// Dessine la ville vue de loin, à plat, avec les mêmes couleurs que les morceaux 3D. Utilisé seulement par ../loin.cjs, jamais par le site.
import { aire, decale, rng } from './quartier3d.js';
const graine = (x, z) => Math.imul(Math.round(x * 10), 73856093) ^ Math.imul(Math.round(z * 10), 19349663);
const PIERRE = 6, CLAIR = 4, TUILE = ['#c9a48c', '#be9880', '#d0ae95', '#b99280'], GRIS = ['#8c949a', '#7d868d'], PLAT = ['#d3d4d0', '#c6c9c7', '#dbd8cf'], VERTS = ['#5f8a4c', '#6f9a55', '#4f7a48', '#7fa05a', '#5a8558'];
let motif; const foret = px => { if (motif?.px === px) return motif.cv; const T = 200, cv = new OffscreenCanvas(T * px, T * px), g = cv.getContext('2d'), r = rng(3); g.scale(px, px); g.fillStyle = '#5c8350'; g.fillRect(0, 0, T, T); for (let i = 0; i < 620; i++) { const x = r() * T, z = r() * T, q = 3.6 + r() * 2.6; g.fillStyle = VERTS[Math.floor(r() * 5)]; for (const a of [-T, 0, T]) for (const b of [-T, 0, T]) { g.beginPath(); g.arc(x + a, z + b, q, 0, 7); g.fill(); } } motif = { px, cv }; return cv; };
const caches = new Map(); async function morceau(k) { if (caches.has(k)) return caches.get(k); const p = fetch(`/ville/m/${k}.json`).then(r => r.ok ? r.json() : null); caches.set(k, p); if (caches.size > 160) caches.delete(caches.keys().next().value); return p; }
// case ci,cj : N morceaux de côté ; px : pixels par mètre
export async function dessiner(ci, cj, { N = 4, PAS = 500, px = .4, plan }) {
  const L = N * PAS, x0 = ci * L, z0 = cj * L, cv = new OffscreenCanvas(L * px, L * px), g = cv.getContext('2d', { willReadFrequently: true }), T = [];
  for (let i = -1; i <= N; i++) for (let j = -1; j <= N; j++) { const k = (ci * N + i) + '_' + (cj * N + j); if (plan.has(k)) T.push(morceau(k)); } const l = (await Promise.all(T)).filter(Boolean); if (!l.length) return null;
  g.scale(px, px); g.translate(-x0, -z0); g.lineCap = g.lineJoin = 'round'; const trace = (p, f) => { g.beginPath(); for (const q of p) g.lineTo(q[0], q[1]); if (f) g.closePath(); }, tout = n => l.flatMap(t => t[n]);
  g.fillStyle = '#b3c295'; g.fillRect(x0, z0, L, L); const m = g.createPattern(foret(px), 'repeat'); m.setTransform(new DOMMatrix().scale(1 / px));
  for (const v of tout('verts')) { trace(v.p, true); g.fillStyle = v.k === 'pitch' ? '#79a883' : v.k === 'track' ? '#c98f78' : '#93b873'; g.fill(); }
  g.fillStyle = m; for (const v of tout('bois')) { trace(v, true); g.fill(); }
  g.fillStyle = g.strokeStyle = '#8fb9c9'; g.lineWidth = 1.2; for (const v of tout('eau')) { trace(v, true); g.fill(); g.stroke(); }
  const B = tout('batiments'); g.lineWidth = 9; g.strokeStyle = '#d3cfc3'; for (const b of B) if (b.h > 9.5 || b.u === 'c') { trace(b.p, true); g.stroke(); }
  g.strokeStyle = '#a39c8f'; g.lineWidth = 4; for (const p of tout('rails')) { trace(p); g.stroke(); }
  const R = tout('rues').sort((a, b) => b.i - a.i); for (const [c, d] of [['#d9d4c8', 3.4], ['#aeb4b6', .6]]) for (const r of R) { trace(r.p); g.lineWidth = r.w + d; g.strokeStyle = c; g.stroke(); }
  // arbres, ombres portées, puis toits
  for (const [x, z] of tout('arbres')) { g.fillStyle = VERTS[Math.abs(graine(x, z)) % 5]; g.beginPath(); g.arc(x, z, 3.6, 0, 7); g.fill(); }
  g.fillStyle = 'rgba(38,52,66,.3)'; for (const b of B) { const d = [b.h * .72, -b.h * .34]; g.beginPath(); b.p.forEach((a, i) => { const c = b.p[(i + 1) % b.p.length], q = [a, c, [c[0] + d[0], c[1] + d[1]], [a[0] + d[0], a[1] + d[1]]]; const s = q.reduce((t, u, n) => { const w = q[(n + 1) % 4]; return t + u[0] * w[1] - w[0] * u[1]; }, 0); if (s < 0) q.reverse(); q.forEach((u, n) => n ? g.lineTo(...u) : g.moveTo(...u)); g.closePath(); }); g.fill('nonzero'); }
  for (const b of B) {
    const s = Math.abs(aire(b.p)), rnd = rng(graine(...b.p[0])), ancien = b.t === '1' && b.h < 26 && s < 2500, haut = b.h > 9.5 && !ancien, trous = (b.o || []).length, plat = haut || b.t === '4' || b.u === 'c' && s > 250 || s > 600 && !ancien || trous && !ancien; rnd(); const c = plat ? PLAT : b.t === '2' || b.t === '3' ? GRIS : TUILE;
    g.fillStyle = b.u === 'e' ? '#6b7680' : c[Math.floor(rnd() * c.length)]; g.beginPath(); for (const p of [b.p, ...(b.o || [])]) { p.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.closePath(); } g.fill('evenodd');
    // la façade à l'ombre se devine d'un trait
    if (b.h > 6 && s > 60) { g.lineWidth = 1.1; g.strokeStyle = 'rgba(255,250,238,.5)'; g.stroke(); }
  }
  return cv;
}
export const enWebp = async (cv, q) => { const b = await cv.convertToBlob({ type: 'image/webp', quality: q }), a = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode(...a.subarray(i, i + 32768)); return btoa(s); };
