// Dessine la ville vue de loin, à plat, avec les mêmes couleurs que les morceaux 3D. Utilisé seulement par ../loin.cjs, jamais par le site.
import { aire, decale, rng } from './quartier3d.js';
const graine = (x, z) => Math.imul(Math.round(x * 10), 73856093) ^ Math.imul(Math.round(z * 10), 19349663);
const PIERRE = 6, CLAIR = 4, TUILE = ['#e8b096', '#dfa388', '#edbda4', '#d5997e'], GRIS = ['#9aa9b6', '#8b9cab'], PLAT = ['#ece8de', '#e2e0da', '#f1ebdd'], VERTS = ['#88b474', '#90ba7b', '#80ac6b', '#98c084', '#84b072'];
let motif; const foret = px => { if (motif?.px === px) return motif.cv; const T = 200, cv = new OffscreenCanvas(T * px, T * px), g = cv.getContext('2d'), r = rng(3); g.scale(px, px); g.fillStyle = '#7ea76a'; g.fillRect(0, 0, T, T); for (let i = 0; i < 620; i++) { const x = r() * T, z = r() * T, q = 3.6 + r() * 2.6; g.fillStyle = VERTS[Math.floor(r() * 5)]; for (const a of [-T, 0, T]) for (const b of [-T, 0, T]) { g.beginPath(); g.arc(x + a, z + b, q, 0, 7); g.fill(); } } motif = { px, cv }; return cv; };
const caches = new Map(); async function morceau(k) { if (caches.has(k)) return caches.get(k); const p = fetch(`/ville/m/${k}.json`).then(r => r.ok ? r.json() : null); caches.set(k, p); if (caches.size > 160) caches.delete(caches.keys().next().value); return p; }
// case ci,cj : N morceaux de côté ; px : pixels par mètre
export async function dessiner(ci, cj, { N = 4, PAS = 500, px = .4, plan }) {
  const L = N * PAS, x0 = ci * L, z0 = cj * L, cv = new OffscreenCanvas(L * px, L * px), g = cv.getContext('2d', { willReadFrequently: true }), T = [];
  for (let i = -1; i <= N; i++) for (let j = -1; j <= N; j++) { const k = (ci * N + i) + '_' + (cj * N + j); if (plan.has(k)) T.push(morceau(k)); } const l = (await Promise.all(T)).filter(Boolean); if (!l.length) return null;
  g.scale(px, px); g.translate(-x0, -z0); g.lineCap = g.lineJoin = 'round'; const trace = (p, f) => { g.beginPath(); for (const q of p) g.lineTo(q[0], q[1]); if (f) g.closePath(); }, tout = n => l.flatMap(t => t[n]);
  g.fillStyle = '#cddcb2'; g.fillRect(x0, z0, L, L); const m = g.createPattern(foret(px), 'repeat'); m.setTransform(new DOMMatrix().scale(1 / px));
  for (const v of tout('verts')) { trace(v.p, true); g.fillStyle = v.k === 'pitch' ? '#98c4a0' : v.k === 'track' ? '#c98f78' : '#b2cf98'; g.fill(); }
  g.fillStyle = m; for (const v of tout('bois')) { trace(v, true); g.fill(); }
  g.fillStyle = g.strokeStyle = '#6cbcf0'; g.lineWidth = 1.2; for (const v of tout('eau')) { trace(v, true); g.fill(); g.stroke(); }
  const B = tout('batiments'); g.lineWidth = 9; g.strokeStyle = '#eee4cf'; for (const b of B) if (b.h > 9.5 || b.u === 'c') { trace(b.p, true); g.stroke(); }
  g.strokeStyle = '#c9bfae'; g.lineWidth = 4; for (const p of tout('rails')) { trace(p); g.stroke(); }
  const R = tout('rues').sort((a, b) => b.i - a.i); for (const [c, d] of [['#e6dcc6', 3.4], ['#faf3e3', .6]]) for (const r of R) { trace(r.p); g.lineWidth = r.w + d; g.strokeStyle = c; g.stroke(); }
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
// la vue d'ensemble, simplifiée comme un dessin : eau franche, bois en masses, bâti réchauffé et grossi, grands axes seulement
export async function ensemble(ci, cj, { N = 4, PAS = 500, px = .25, plan }) {
  const L = N * PAS, x0 = ci * L, z0 = cj * L, cv = new OffscreenCanvas(L * px, L * px), g = cv.getContext('2d', { willReadFrequently: true }), T = [];
  for (let i = -1; i <= N; i++) for (let j = -1; j <= N; j++) { const k = (ci * N + i) + '_' + (cj * N + j); if (plan.has(k)) T.push(morceau(k)); } const l = (await Promise.all(T)).filter(Boolean); if (!l.length) return null;
  g.scale(px, px); g.translate(-x0, -z0); g.lineCap = g.lineJoin = 'round'; const trace = (p, f) => { g.beginPath(); for (const q of p) g.lineTo(q[0], q[1]); if (f) g.closePath(); }, tout = n => l.flatMap(t => t[n]);
  g.fillStyle = '#d3e1b8'; g.fillRect(x0, z0, L, L);
  g.fillStyle = '#c1d8a5'; for (const v of tout('verts')) if (Math.abs(aire(v.p)) > 6000) { trace(v.p, true); g.fill(); }
  g.fillStyle = g.strokeStyle = '#97bd81'; g.lineWidth = 14; for (const v of tout('bois')) if (Math.abs(aire(v)) > 2500) { trace(v, true); g.fill(); g.stroke(); }
  const B = tout('batiments'); g.strokeStyle = g.fillStyle = '#f4e6c9'; g.lineWidth = 46; for (const b of B) { trace(b.p, true); g.fill(); g.stroke(); }
  g.fillStyle = g.strokeStyle = '#5db4ef'; g.lineWidth = 10; for (const v of tout('eau')) if (Math.abs(aire(v)) > 1500) { trace(v, true); g.fill(); g.stroke(); }
  g.strokeStyle = '#fffaf0'; for (const r of tout('rues')) if (r.i <= 1) { trace(r.p); g.lineWidth = r.i ? 20 : 30; g.stroke(); }
  for (const b of B) { const s = Math.abs(aire(b.p)); if (s < 60) continue; const rnd = rng(graine(...b.p[0])), plat = b.t === '4' || b.u === 'c' && s > 250 || s > 900 || b.h > 14 && b.t !== '1'; rnd(); const c = plat ? ['#fbf3e2', '#efe6d4', '#e6dfd3'] : ['#ee9a78', '#e88c69', '#f3ac8c', '#e07f5c']; g.fillStyle = g.strokeStyle = c[Math.floor(rnd() * c.length)]; g.lineWidth = 3; trace(b.p, true); g.fill(); g.stroke(); }
  return cv;
}
export const enWebp = async (cv, q) => { const b = await cv.convertToBlob({ type: 'image/webp', quality: q }), a = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode(...a.subarray(i, i + 32768)); return btoa(s); };
