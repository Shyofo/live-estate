// Construit un morceau de ville de 500 m, sans toucher à la page : tourne dans un ouvrier (ouvrier.js). Même dessin que quartier3d.js.
import * as T from 'three'; import { MeshBVH } from 'three-mesh-bvh'; import { Solid } from './town.js'; import { aire, cadre, decale, dedans, distSeg, niveaux, nomRue, rng } from './quartier3d.js'; import { lieu } from './noms.mjs';
export const PAS = 500, SORTES = ['old0', 'old1', 'old2', 'new'];
const V = (x, y, z) => new T.Vector3(x, y, z), Y = V(0, 1, 0), ONE = V(1, 1, 1), graine = (x, z) => Math.imul(Math.round(x * 10), 73856093) ^ Math.imul(Math.round(z * 10), 19349663);
const mat4 = (x, y, z, r) => new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromAxisAngle(Y, r), ONE), shift = (m, x, y, z) => m.clone().multiply(new T.Matrix4().makeTranslation(x, y, z));
const PIERRE = ['#efe4cf', '#e9dcc2', '#f3ebdb', '#e2d2b4', '#f2efe8', '#ece2d2'], CLAIR = ['#f1f0ec', '#e6e4dc', '#e9e1d4', '#dde1e0'], TUILE = ['#c9a48c', '#be9880', '#d0ae95', '#b99280'], GRIS = ['#8c949a', '#7d868d'], PLAT = ['#d3d4d0', '#c6c9c7', '#dbd8cf'], VERTS = ['#5f8a4c', '#6f9a55', '#4f7a48', '#7fa05a', '#5a8558'].map(c => new T.Color(c));

// geo : le fichier du morceau. Tout est rendu par rapport à son centre.
export function construire(geo, i, j, { px = 2.6 } = {}) {
  const H = PAS / 2, CX = i * PAS + H, CZ = j * PAS + H, d = p => p.map(([x, z]) => [x - CX, z - CZ]), S = new Solid(), win = {}, buf = [];
  const B = geo.batiments.map(b => ({ f: 0, l: 0, t: '', ...b, p: d(b.p), o: (b.o || []).map(d) })), bords = (geo.bords || []).map(b => ({ h: b.h, p: d(b.p) })), tous = [...B, ...bords];
  const G = 20, grille = new Map(), put = (k, v) => { const l = grille.get(k); l ? l.push(v) : grille.set(k, [v]); }, cle = (x, z) => Math.floor(x / G) * 4096 + Math.floor(z / G);
  tous.forEach((b, n) => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of b.p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } for (let x = Math.floor(x0 / G); x <= Math.floor(x1 / G); x++) for (let z = Math.floor(z0 / G); z <= Math.floor(z1 / G); z++) put(x * 4096 + z, n); });
  const voisin = (x, z, sauf) => { let h = 0; for (const n of grille.get(cle(x, z)) || []) if (n !== sauf && tous[n].h > h && dedans(x, z, tous[n].p)) h = tous[n].h; return h; };
  const couvercle = (p, trous, y, col) => { const v = [p, ...trous].flat(); for (const f of T.ShapeUtils.triangulateShape(p.map(q => new T.Vector2(...q)), trous.map(t => t.map(q => new T.Vector2(...q))))) { let [a, b, c] = f.map(n => V(v[n][0], y, v[n][1])); if ((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x) > 0) [b, c] = [c, b]; S.tri(a, b, c, col, col, col); } };
  const murs = (p, q, y0, y1, lo, hi) => p.forEach((a, n) => { const m = (n + 1) % p.length, b = p[m], c = q[n], e = q[m]; S.quad(V(b[0], y0, b[1]), V(a[0], y0, a[1]), V(c[0], y1, c[1]), V(e[0], y1, e[1]), lo, hi); });

  B.forEach((b, n) => {
    // le hasard dépend de la place du bâtiment : il garde ses couleurs quand le morceau est rechargé
    const rnd = rng(graine(b.p[0][0] + CX, b.p[0][1] + CZ)), pick = a => a[Math.floor(rnd() * a.length)];
    const s = Math.abs(aire(b.p)), petit = b.u === 'a' || b.u === 'i' && s < 120, ancien = b.t === '1' && b.h < 26 && s < 2500, haut = b.h > 9.5 && !ancien, wall = new T.Color(pick(haut ? CLAIR : PIERRE)), lo = wall.clone().multiplyScalar(.74), et = niveaux(b), fh = b.h / et;
    murs(b.p, b.p, -.5, b.h, lo, wall); for (const o of b.o) murs(o.slice().reverse(), o.slice().reverse(), -.5, b.h, lo, wall);
    const plat = haut || b.t === '4' || b.u === 'c' && s > 250 || s > 600 && !ancien || b.o.length && !ancien, c = plat ? pick(PLAT) : b.t === '2' || b.t === '3' ? pick(GRIS) : pick(TUILE), col = new T.Color(c);
    if (b.u === 'e') { const k = cadre(b.p); if (k) S.gable(mat4(k.x, 0, k.z, k.rot + (k.w < k.d ? Math.PI / 2 : 0)), Math.max(k.w, k.d), 6, Math.min(k.w, k.d), b.h, '#6b7680', wall); }
    else if (plat) { couvercle(b.p, b.o, b.h, col); const e = haut && s > 120 && decale(b.p, -Math.min(3, Math.sqrt(s) * .2)), k = e && cadre(e); if (k) S.block(mat4(k.x, 0, k.z, k.rot), k.w * .3, 2, k.d * .35, '#b9bfc0', { y: b.h }); }
    else {
      const k = cadre(b.p); if (!k) return; const w = Math.max(k.w, k.d), D = Math.min(k.w, k.d), r = k.rot + (k.w < k.d ? Math.PI / 2 : 0);
      if (s / k.a > .9 && !b.o.length && D < 16) S.gable(mat4(k.x, 0, k.z, r), w, Math.min(2.8, D * .2), D, b.h, c, wall, .2);
      else { const e = Math.min(2.4, s / w * .28), q = decale(b.p, -e); if (q) { murs(b.p, q, b.h, b.h + e * .45, col, col); couvercle(q, b.o, b.h + e * .45, col.clone().multiplyScalar(1.04)); } else couvercle(b.p, b.o, b.h, col); for (const o of b.o) murs(o.slice().reverse(), o.slice().reverse(), b.h, b.h + (q ? e * .45 : 0), wall, wall); }
    }
    if (petit) return; const sorte = haut ? 3 : Math.floor(rnd() * 3);
    b.p.forEach((a, m) => {
      const q = b.p[(m + 1) % b.p.length], L = Math.hypot(q[0] - a[0], q[1] - a[1]); if (L < 1.8) return; const nx = (q[1] - a[1]) / L, nz = -(q[0] - a[0]) / L, x = (a[0] + q[0]) / 2, z = (a[1] + q[1]) / 2;
      const gene = voisin(x + nx * .7, z + nz * .7, n), M = mat4(x, 0, z, Math.atan2(nx, nz)), nb = Math.max(1, Math.floor((L - .4) / (haut ? 3.2 : 2.9)));
      for (let f = 0; f < et; f++) if (gene <= f * fh + 1) for (let w = 0; w < nb; w++) (win[sorte * 2 + (rnd() < .34 ? 1 : 0)] ??= []).push(...shift(M, (w + .5 - nb / 2) * L / nb, f * fh + fh * .56, .05).scale(V(Math.min(2.4, L * .9), Math.min(2.05, fh * .72), 1)).elements);
    });
  });

  /* arbres */
  const rnd = rng(graine(CX, CZ)), libre = ([x, z, s]) => [0, 1, 2, 3, 4, 5, 6, 7].every(n => voisin(x + Math.cos(n * .785) * 2.8 * s, z + Math.sin(n * .785) * 2.8 * s, -1) < 3 * s), arbres = d(geo.arbres).filter(([x, z]) => !voisin(x, z, -1)).map(([x, z]) => [x, z, 1.3 + rnd() * .5]);
  for (const p of geo.bois.map(d)) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } for (let x = x0; x <= x1; x += 10.5) for (let z = z0; z <= z1; z += 10.5) { const a = x + (rnd() - .5) * 4, c = z + (rnd() - .5) * 4; if (dedans(a, c, p) && !voisin(a, c, -1)) arbres.push([a, c, 1.8 + rnd() * .7]); } }
  for (let n = arbres.length; n--;) { if (libre(arbres[n])) continue; arbres[n][2] *= .6; if (!libre(arbres[n])) arbres.splice(n, 1); }
  const Q = new T.Quaternion(), M = new T.Matrix4(), N = arbres.length, cime = new Float32Array(N * 16), tronc = new Float32Array(N * 16), vert = new Float32Array(N * 3);
  arbres.forEach(([x, z, s], n) => { Q.setFromAxisAngle(Y, rnd() * 6); M.compose(V(x, 4.6 * s, z), Q, V(2.6 * s, 3.1 * s, 2.6 * s)).toArray(cime, n * 16); M.compose(V(x, s, z), Q, V(s, 3 * s, s)).toArray(tronc, n * 16); VERTS[Math.floor(rnd() * 5)].toArray(vert, n * 3); });

  /* sol */
  const cv = new OffscreenCanvas(Math.round(PAS * px), Math.round(PAS * px)), g = cv.getContext('2d', { willReadFrequently: true }); g.scale(px, px); g.translate(H, H);
  g.lineCap = g.lineJoin = 'round'; const trace = (p, ferme) => { g.beginPath(); p.forEach(q => g.lineTo(...q)); if (ferme) g.closePath(); };
  g.fillStyle = '#b3c295'; g.fillRect(-H, -H, PAS, PAS);
  for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const r = rng(graine(CX + a * PAS, CZ + b * PAS) + 1); for (let n = 0; n < 625; n++) { const x = (r() - .5 + a) * PAS, z = (r() - .5 + b) * PAS, u = 3 + r() * 9, v = 2 + r() * 6, t = r() * 3; if (Math.abs(x) > H + 12 || Math.abs(z) > H + 12) continue; g.fillStyle = n % 2 ? 'rgba(140,168,104,.28)' : 'rgba(214,206,178,.3)'; g.beginPath(); g.ellipse(x, z, u, v, t, 0, 7); g.fill(); } } // les taches se prolongent dans les morceaux voisins
  g.lineWidth = 9; g.strokeStyle = '#d3cfc3'; for (const b of tous) if (b.h > 9.5 || b.u === 'c') { trace(b.p, true); g.stroke(); }
  for (const v of geo.verts) { trace(d(v.p), true); g.fillStyle = v.k === 'pitch' ? '#79a883' : v.k === 'track' ? '#c98f78' : '#93b873'; g.fill(); }
  g.fillStyle = '#8bad6c'; for (const v of geo.bois) { trace(d(v), true); g.fill(); }
  g.fillStyle = g.strokeStyle = '#8fb9c9'; g.lineWidth = 1.2; for (const v of geo.eau) { trace(d(v), true); g.fill(); g.stroke(); }
  const rails = geo.rails.map(d), rues = geo.rues.map(r => ({ ...r, p: d(r.p) }));
  for (const [c, w] of [['#bdb5a6', 5], ['#8f8a82', 1.6]]) for (const p of rails) { trace(p); g.lineWidth = w; g.strokeStyle = c; g.stroke(); }
  for (const [c, w] of [['#d9d4c8', 3.4], ['#aeb4b6', .6]]) for (const r of rues) { trace(r.p); g.lineWidth = r.w + w; g.strokeStyle = c; g.stroke(); }
  g.fillStyle = '#5cb6d3'; g.strokeStyle = '#f3efe4'; g.lineWidth = 1.4; for (const p of geo.piscines) { trace(d(p), true); g.stroke(); g.fill(); }
  const longs = {}; for (const r of rues) if (r.n && r.i > 4) r.p.slice(1).forEach((b, n) => { const a = r.p[n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > (longs[r.n]?.l || 0)) longs[r.n] = { l, x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, r: Math.atan2(b[1] - a[1], b[0] - a[0]) }; });
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '600 5px Figtree, system-ui, sans-serif'; g.fillStyle = '#2b3942';
  for (const n in longs) { const o = longs[n], t = nomRue(n), w = g.measureText(t).width; let a = o.r; if (w > o.l + 12 || Math.abs(o.x) + Math.abs(Math.cos(a)) * w / 2 > H - 4 || Math.abs(o.z) + Math.abs(Math.sin(a)) * w / 2 > H - 4) continue; g.save(); g.translate(o.x, o.z); if (a > Math.PI / 2) a -= Math.PI; if (a <= -Math.PI / 2) a += Math.PI; g.rotate(a); g.fillText(t, 0, .2); g.restore(); }

  /* tout en tableaux compacts, transmis sans copie */
  const nv = S.p.length / 3, p = new Float32Array(S.p), n = new Int8Array(nv * 4), c = new Uint8Array(nv * 4), garde = a => { buf.push(a.buffer); return a; };
  for (let v = 0; v < nv; v++) for (let k = 0; k < 3; k++) { n[v * 4 + k] = Math.round(S.n[v * 3 + k] * 127); c[v * 4 + k] = Math.round(Math.min(1, S.c[v * 3 + k]) * 255); } for (let v = 0; v < nv; v++) c[v * 4 + 3] = 255;
  let bvh = null; if (nv) { const ge = new T.BufferGeometry(); ge.setAttribute('position', new T.BufferAttribute(p, 3)); bvh = MeshBVH.serialize(new MeshBVH(ge), { cloneBuffers: false }); bvh.roots.forEach(r => buf.push(r)); buf.push(bvh.index.buffer); }
  const fen = Object.entries(win).map(([k, l]) => [+k, garde(new Float32Array(l))]), sol = cv.transferToImageBitmap(); buf.push(sol);
  // noms affichés sur la carte : rues importantes (un point tous les 60 m) et lieux, en mètres sur la carte entière
  const nr = {}; for (const r of geo.rues) if (r.n && r.i <= 4) for (let n = 1; n < r.p.length; n++) { const [a, b] = [r.p[n - 1], r.p[n]], q = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 60), o = nr[nomRue(r.n)] ??= [r.i]; o[0] = Math.min(o[0], r.i); for (let u = 0; u < q; u++) { const t = (u + .5) / q, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; if (Math.abs(x - CX) < H && Math.abs(z - CZ) < H) o.push(Math.round(x), Math.round(z)); } }
  const noms = { rues: Object.entries(nr).filter(([, l]) => l.length > 1), lieux: geo.lieux.map(lieu).filter(Boolean) };
  return { r: { noms, nb: B.length, haut: B.reduce((m, b) => Math.max(m, b.h), 0) + 8, p: garde(p), n: garde(n), c: garde(c), bvh, fen, arbres: N, cime: garde(cime), tronc: garde(tronc), vert: garde(vert), sol }, buf };
}

// un seul bâtiment, pour colorer l'étage d'un bien : mêmes tirages au sort que dans construire
export function detail(geo, num) {
  const b = { f: 0, l: 0, t: '', o: [], ...geo.batiments[num] }; if (!b.p) return null; const tous = [...geo.batiments, ...(geo.bords || [])], proche = tous.filter((q, i) => i !== num && q.p.some(([x, z]) => Math.abs(x - b.p[0][0]) < 150 && Math.abs(z - b.p[0][1]) < 150)), voisin = (x, z) => proche.reduce((h, q) => q.h > h && dedans(x, z, q.p) ? q.h : h, 0);
  const rnd = rng(graine(...b.p[0])), s = Math.abs(aire(b.p)), ancien = b.t === '1' && b.h < 26 && s < 2500, haut = b.h > 9.5 && !ancien; rnd(); rnd(); const n = niveaux(b), fh = b.h / n, plat = haut || b.t === '4' || b.u === 'c' && s > 250 || s > 600 && !ancien || b.o.length && !ancien, k = !plat && cadre(b.p), D = k ? Math.min(k.w, k.d) : 0, top = b.h + (plat ? haut ? 2 : 0 : D < 16 ? Math.min(2.8, D * .2) : 1.1);
  const cotes = b.p.map((a, m) => { const q = b.p[(m + 1) % b.p.length], L = Math.hypot(q[0] - a[0], q[1] - a[1]); if (L < 1.8) return null; const nx = (q[1] - a[1]) / L, nz = -(q[0] - a[0]) / L, x = (a[0] + q[0]) / 2, z = (a[1] + q[1]) / 2; let r = 1e9; for (const t of geo.rues) for (let i = 1; i < t.p.length; i++) r = Math.min(r, distSeg(x, z, t.p[i - 1], t.p[i])); return { L, nx, nz, x, z, r, gene: voisin(x + nx * .7, z + nz * .7), n: Math.max(1, Math.floor((L - .4) / (haut ? 3.2 : 2.9))) }; }).filter(Boolean);
  return cotes.length ? { p: b.p, h: b.h, n, fh, top, win: haut ? 3 : Math.floor(rnd() * 3), cotes } : null;
}
