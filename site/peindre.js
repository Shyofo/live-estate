/* Peint les sols de la planète et calcule rives, ponts et arbres. Ne sert qu'à sols.cjs : la page charge le résultat (sols/ et ville.json). */
import * as T from './vendor/three.module.min.js';
import { C, H, FACES, P, R, tirage } from './commun.js';

const data = await (await fetch('planete.json')).json(); if (data.H !== H) throw Error('H diffère entre planete.json et commun.js');
const clamp = T.MathUtils.clamp;
/* Contour des îles : carré arrondi, un peu irrégulier. Inférieur à 1 : terre. */
const terre = (f, a, b) => { const t = Math.atan2(b, a); return Math.pow(Math.abs(a) ** 6 + Math.abs(b) ** 6, 1 / 6) / (.905 + .013 * Math.sin(t * 5 + f * 2) + .01 * Math.sin(t * 9 + f)); };
/* Quel quartier se trouve sous un point de la sphère, et où. */
const chez = v => { let f = 0, m = -9; FACES.forEach((F, i) => { const d = v.dot(F.n); if (d > m) { m = d; f = i; } }); return [f, Math.atan(v.dot(FACES[f].u) / m) / Math.PI * 4 * H, Math.atan(v.dot(FACES[f].v) / m) / Math.PI * 4 * H]; };
const contour = (f, k) => { const pts = []; for (let i = 0; i < 180; i++) { const t = i / 180 * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), r = k / terre(f, c, s); pts.push([c * r * H, s * r * H]); } return pts; };

const dedans = (x, z, p) => { let r = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) r = !r; return r; };

const PAS = 4, NC = 2 * H / PAS, dansEau = (d, x, z) => d.eau.some(p => dedans(x, z, p)) || !!d.miettes?.has(Math.floor((z + H) / PAS) * NC + Math.floor((x + H) / PAS));
/* Entre le fleuve et le bord de l'île restent parfois des éclats de terre trop fins : ils rejoignent l'eau. */
function miettes(f, d) {
  if (!d.eau.length) return; const n = NC, t = new Uint8Array(n * n), o = new Uint8Array(n * n), D = []; for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) if (i * i + j * j <= 17) D.push([i, j]);
  const c = i => (i + .5) * PAS - H, en = (i, j) => i >= 0 && j >= 0 && i < n && j < n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) t[j * n + i] = terre(f, c(i) / H, c(j) / H) < 1 && !dansEau(d, c(i), c(j));
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (t[j * n + i] && D.every(([a, b]) => en(i + a, j + b) && t[(j + b) * n + i + a])) for (const [a, b] of D) o[(j + b) * n + i + a] = 1;
  const s = new Set(); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (t[j * n + i] && !D.some(([a, b]) => a * a + b * b < 3 && en(i + a, j + b) && o[(j + b) * n + i + a])) s.add(j * n + i); d.miettes = s;
}

const ROND = [...Array(14)].map((_, i) => { const r = i < 5 ? 3 : 6.5, t = i < 5 ? i / 5 * 6.283 : (i - 5) / 9 * 6.283; return [Math.cos(t) * r, Math.sin(t) * r]; });
function peindre(f, d, TAILLE) {
  const cv = document.createElement('canvas'); cv.width = cv.height = TAILLE; const g = cv.getContext('2d', { willReadFrequently: true }), e = TAILLE / 2 / H;
  const trace = p => { g.beginPath(); p.forEach((a, i) => g[i ? 'lineTo' : 'moveTo']((a[0] + H) * e, (a[1] + H) * e)); };
  const plein = (p, c) => { trace(p); g.closePath(); g.fillStyle = c; g.fill(); };
  g.fillStyle = C.eau; g.fillRect(0, 0, TAILLE, TAILLE);
  g.lineCap = g.lineJoin = 'round';
  const bord = contour(f, 1);
  trace(bord); g.closePath(); g.strokeStyle = '#8fcaf0'; g.lineWidth = 12 * e; g.stroke();
  plein(bord, C.rive); plein(contour(f, .975), d.ville ? C.pave : C.herbe);
  g.save(); trace(contour(f, .975)); g.closePath(); g.clip();
  for (let i = 0; i < 90; i++) { g.fillStyle = d.ville ? (i % 2 ? C.pave2 : '#f1e8d5') : i % 2 ? C.herbe2 : '#c5e09a'; g.globalAlpha = .5; g.beginPath(); g.ellipse(R() * TAILLE, R() * TAILLE, (8 + R() * 22) * e, (6 + R() * 14) * e, R() * 3, 0, 7); g.fill(); } g.globalAlpha = 1;
  d.places.forEach(p => plein(p, C.place)); d.verts.forEach(p => plein(p, d.ville ? C.herbe2 : C.parc)); d.bois.forEach(p => plein(p, C.bois));
  const rue = (p, w, c) => { trace(p); g.strokeStyle = c; g.lineWidth = w * e; g.stroke(); };
  const quai = contour(f, .925); quai.push(quai[0]);
  d.rues.forEach(s => rue(s.p, Math.max(s.w, 4) + 3.4, '#e4d8bd')); rue(quai, 9, '#e4d8bd');
  d.rues.forEach(s => rue(s.p, Math.max(s.w, 4) + 1.6, C.rue)); rue(quai, 6.6, C.quai);
  /* La Garonne, puis le miroir d'eau. */
  g.restore(); g.save(); trace(bord); g.closePath(); g.clip(); for (const p of d.eau) { trace(p); g.closePath(); g.strokeStyle = C.rive; g.lineWidth = 9 * e; g.stroke(); } g.restore(); for (const p of d.eau) plein(p, C.eau);
  g.fillStyle = C.eau; for (const k of d.miettes || []) { g.beginPath(); g.arc((k % NC + .5) * PAS * e, (Math.floor(k / NC) + .5) * PAS * e, 5.5 * e, 0, 7); g.fill(); }
  for (const p of d.eau) { g.save(); trace(p); g.closePath(); g.clip(); p.forEach((a, i) => { const b = p[(i + 1) % p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2, nx = (b[1] - a[1]) / L * 2, nz = (a[0] - b[0]) / L * 2; if (Math.max(Math.abs(x), Math.abs(z)) > H * 1.03 || (dansEau(d, x + nx, z + nz) && dansEau(d, x - nx, z - nz))) return; trace([a, b]); g.strokeStyle = '#8fcaf0'; g.lineWidth = 9 * e; g.stroke(); }); g.restore(); }
  g.save(); trace(contour(f, .975)); g.closePath(); g.clip(); for (const p of d.miroir) { trace(p); g.closePath(); g.strokeStyle = '#fff'; g.lineWidth = 5 * e; g.stroke(); plein(p, C.miroir); }
  g.shadowColor = 'rgba(70,80,40,.45)'; g.shadowBlur = 5 * e; for (const b of d.bat) { plein(b.p, '#d9cfae'); } g.shadowBlur = 0;
  d.piscines.forEach(p => { trace(p); g.closePath(); g.strokeStyle = '#fff'; g.lineWidth = 1.6 * e; g.stroke(); plein(p, C.piscine); });
  g.restore();
  return cv.toDataURL('image/webp', .85);
}
/* Profondeur du sol sous l'eau et au bord de l'île, sur la grille du maillage : 0 à 255. */
const N = 72; const creux = (f, d) => { let s = ''; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const a = i / N * 2 - 1, b = j / N * 2 - 1; s += String.fromCharCode(Math.round(255 * Math.max(d.eau.length ? T.MathUtils.smoothstep(ROND.reduce((s, [x, z]) => s + dansEau(d, a * H + x, b * H + z), 0) / ROND.length, .45, 1) : 0, T.MathUtils.smoothstep(terre(f, a, b), .985, 1.03)))); } return btoa(s); };
/* Un demi-pont par côté, sauf là où coule la Garonne. */
const ponts = (f, d) => [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dz]) => { const [f2, x2, z2] = chez(P(f, dx * H * 1.12, dz * H * 1.12)); return !(dansEau(d, dx * H * .88, dz * H * .88) || dansEau(data.faces[f2], x2, z2)); });
function vegetation(f, d) {
  const lieux = Object.values(d.lieux).filter(l => l.p).map(l => l.p), max = d.ville ? 22 : 105;
  const lion = d.lieux.Lion?.c, libre = (x, z) => !dansEau(d, x, z) && !(lion && Math.hypot(x - lion[0], z - lion[1]) < 24) && !d.miroir.concat(lieux).some(p => dedans(x, z, p)) && !d.bat.some(b => Math.abs(b.p[0][0] - x) < 90 && Math.abs(b.p[0][1] - z) < 90 && dedans(x, z, b.p)) && !d.rues.some(s => s.p.some((a, i) => { const b = s.p[i + 1]; if (!b) return false; const L = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1, t = clamp(((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / L, 0, 1); return Math.hypot(a[0] + (b[0] - a[0]) * t - x, a[1] + (b[1] - a[1]) * t - z) < 5; }));
  const plants = [], met = (x, z, k) => plants.push(x, z, k);
  for (const a of d.arbres) { if (terre(f, a[0] / H, a[1] / H) < .9 && libre(...a)) met(...a, .8 + R() * .6); }
  for (let i = 0, n = 0; i < 700 && n < max; i++) { const x = (R() * 2 - 1) * H * .82, z = (R() * 2 - 1) * H * .82; if (terre(f, x / H, z / H) < .88 && libre(x, z)) { met(x, z, .55 + R() * .55); n++; } }
  for (let i = 0; i < 900; i++) { const x = (R() * 2 - 1) * H * .84, z = (R() * 2 - 1) * H * .84; if (terre(f, x / H, z / H) < .88 && d.bois.some(p => dedans(x, z, p)) && libre(x, z)) met(x, z, .8 + R() * .7); }
  contour(f, .963).forEach((a, i) => { if (i % 3 === 0 && Math.min(Math.abs(a[0]), Math.abs(a[1])) > 9 && !dansEau(d, a[0], a[1])) met(a[0], a[1], .5 + R() * .2); });
  return plants.map(n => +n.toFixed(3));
}

export function tout() {
  const images = {}, faces = data.faces.map((d, f) => {
    miettes(f, d); const avant = tirage(); images[d.id] = {}; for (const t of [1536, 1024]) { tirage(avant); images[d.id][t] = peindre(f, d, t); }
    /* Les couleurs des maisons seront tirées dans la page, à partir de cette graine. */
    const graine = tirage(), lots = new Set(d.lots.map(l => l.b)); d.bat.forEach((b, n) => { if (!lots.has(n)) { R(); if (!b.s) R(); } });
    const { id, nom, ville, bat, lots: annonces, lieux } = d, pont = ponts(f, d), arbres = vegetation(f, d);
    return { id, nom, ville, bat, lots: annonces, lieux, graine, creux: creux(f, d), ponts: pont, arbres };
  });
  return { images, ville: { graine: tirage(), faces } };
}
