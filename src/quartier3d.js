import * as T from 'three';
import { MeshBVH, acceleratedRaycast } from 'three-mesh-bvh';
import { Solid, windowMaterials, COL } from './town.js';

// Vrais contours et hauteurs (IGN). Toits, couleurs et fenêtres sont inventés.
const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const aire = p => p.reduce((s, [x, z], i) => { const [a, b] = p[(i + 1) % p.length]; return s + x * b - a * z; }, 0) / 2;
const dedans = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
const distSeg = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(a[0] + t * dx - x, a[1] + t * dz - z); };
// décale chaque côté d'un polygone vers l'extérieur (d > 0) ou l'intérieur ; null si la forme casse
function decale(p, d) {
  const n = p.length, q = p.map((b, i) => {
    const a = p[(i + n - 1) % n], c = p[(i + 1) % n], u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]], lu = Math.hypot(...u), lv = Math.hypot(...v);
    const n1 = [u[1] / lu, -u[0] / lu], n2 = [v[1] / lv, -v[0] / lv], k = 1 + n1[0] * n2[0] + n1[1] * n2[1]; return k < .3 ? null : [b[0] + (n1[0] + n2[0]) / k * d, b[1] + (n1[1] + n2[1]) / k * d];
  });
  if (q.includes(null)) return null;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; if ((q[j][0] - q[i][0]) * (p[j][0] - p[i][0]) + (q[j][1] - q[i][1]) * (p[j][1] - p[i][1]) <= 0) return null; }
  return q;
}
function cadre(p) { // plus petit rectangle orienté sur un des côtés
  let best; for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .02) continue; const c = (b[0] - a[0]) / l, s = (b[1] - a[1]) / l;
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of p) { const u = x * c + z * s, v = -x * s + z * c; x0 = Math.min(x0, u); x1 = Math.max(x1, u); z0 = Math.min(z0, v); z1 = Math.max(z1, v); }
    const w = x1 - x0, d = z1 - z0; if (!best || w * d < best.a) { const u = (x0 + x1) / 2, v = (z0 + z1) / 2; best = { a: w * d, w, d, x: u * c - v * s, z: u * s + v * c, rot: -Math.atan2(s, c) }; }
  } return best;
}
const NOMS = { R: 'Rue', AV: 'Avenue', BD: 'Boulevard', PL: 'Place', ALL: 'Allée', IMP: 'Impasse', CHE: 'Chemin', SQ: 'Square', CRS: 'Cours', PAS: 'Passage', RES: 'Résidence', QU: 'Quai', ESP: 'Esplanade' };
const ACCENTS = { General: 'Général', Eglise: 'Église', Chateau: 'Château', Velodrome: 'Vélodrome', Ile: 'Île', Jerome: 'Jérôme', Exupery: 'Exupéry', Liberation: 'Libération', Leon: 'Léon', Republique: 'République', Felix: 'Félix', Andre: 'André', Rene: 'René', Frederic: 'Frédéric', Emile: 'Émile', Ecole: 'École', President: 'Président', Ecoles: 'Écoles', Poincare: 'Poincaré', Moliere: 'Molière', Traite: 'Traité', Leo: 'Léo', Formige: 'Formigé', Ecus: 'Écus', Hotel: 'Hôtel', Theodore: 'Théodore', Edouard: 'Édouard', Emilien: 'Émilien', Berangere: 'Bérangère', Pressense: 'Pressensé' }, mot = m => { m = m[0] + m.slice(1).toLowerCase(); return ACCENTS[m] || m; };
export const nomRue = n => n !== n.toUpperCase() ? n : n.split(' ').map((m, i) => !i && NOMS[m] || (/^(DE|DU|DES|LA|LE|LES|ET)$/.test(m) ? m.toLowerCase() : m.replace(/^[LD]'/, a => a.toLowerCase()).replace(/[A-Z]+/g, mot))).join(' ').replace(/'/g, '’');
// rue nommée la plus proche d'un point
export const rueProche = (geo, x, z) => { let d = 1e9, n = ''; for (const r of geo.rues) if (r.n) for (let i = 1; i < r.p.length; i++) { const e = distSeg(x, z, r.p[i - 1], r.p[i]); if (e < d) { d = e; n = r.n; } } return nomRue(n); };
export const niveaux = b => Math.max(1, Math.min(Math.max(b.f, Math.round(b.h / 2.95)), Math.floor(b.h / 2.5)));

export function buildQuartier(geo, biens, { leger = false } = {}) {
  const rnd = rng(7), pick = a => a[Math.floor(rnd() * a.length)], group = new T.Group(), B = geo.batiments, { dx: DX, dz: DZ } = geo;
  // découpé en cases : seules celles qu'on voit sont dessinées
  const N = 5, lots = {}, lot = (x, z) => { const k = Math.min(N - 1, Math.max(0, Math.floor((x / DX + 1) / 2 * N))) + ',' + Math.min(N - 1, Math.max(0, Math.floor((z / DZ + 1) / 2 * N))); return lots[k] ??= { S: new Solid(), win: {}, arbres: [] }; };
  const V = (x, y, z) => new T.Vector3(x, y, z), Y = V(0, 1, 0), ONE = V(1, 1, 1);
  const mat4 = (x, y, z, r) => new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromAxisAngle(Y, r), ONE), shift = (m, x, y, z) => m.clone().multiply(new T.Matrix4().makeTranslation(x, y, z));

  // grille pour trouver vite les voisins
  const G = 20, grille = new Map(), put = (k, i) => (grille.get(k) ?? grille.set(k, []).get(k)).push(i);
  B.forEach((b, i) => { const X = b.p.map(q => q[0]), Z = b.p.map(q => q[1]); for (let x = Math.floor(Math.min(...X) / G); x <= Math.floor(Math.max(...X) / G); x++) for (let z = Math.floor(Math.min(...Z) / G); z <= Math.floor(Math.max(...Z) / G); z++) put(x + ',' + z, i); });
  const voisin = (x, z, sauf) => { let h = 0; for (const i of grille.get(Math.floor(x / G) + ',' + Math.floor(z / G)) || []) if (i !== sauf && B[i].h > h && dedans(x, z, B[i].p)) h = B[i].h; return h; };
  const couvercle = (solid, p, trous, y, col) => {
    const v = [p, ...trous].flat(); for (const f of T.ShapeUtils.triangulateShape(p.map(q => new T.Vector2(...q)), trous.map(t => t.map(q => new T.Vector2(...q))))) {
      let [a, b, c] = f.map(i => V(v[i][0], y, v[i][1])); if ((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x) > 0) [b, c] = [c, b]; solid.tri(a, b, c, col, col, col);
    }
  };
  const murs = (solid, p, q, y0, y1, lo, hi) => p.forEach((a, i) => { const j = (i + 1) % p.length, b = p[j], c = q[i], d = q[j]; solid.quad(V(b[0], y0, b[1]), V(a[0], y0, a[1]), V(c[0], y1, c[1]), V(d[0], y1, d[1]), lo, hi); });

  const PIERRE = ['#efe4cf', '#e9dcc2', '#f3ebdb', '#e2d2b4', '#f2efe8', '#ece2d2'], CLAIR = ['#f1f0ec', '#e6e4dc', '#e9e1d4', '#dde1e0'], TUILE = ['#c9a48c', '#be9880', '#d0ae95', '#b99280'], GRIS = ['#8c949a', '#7d868d'], PLAT = ['#d3d4d0', '#c6c9c7', '#dbd8cf'];
  B.forEach((b, i) => {
    const { S, win } = lot(...b.p[0]), s = Math.abs(aire(b.p)), petit = b.u === 'a' || b.u === 'i' && s < 120, haut = b.h > 9.5, wall = new T.Color(pick(haut ? CLAIR : PIERRE)), lo = wall.clone().multiplyScalar(.74), n = b.n = niveaux(b), fh = b.fh = b.h / n;
    murs(S, b.p, b.p, -.5, b.h, lo, wall); for (const o of b.o) murs(S, o.slice().reverse(), o.slice().reverse(), -.5, b.h, lo, wall);
    const plat = haut || b.t === '4' || b.u === 'c' && s > 250 || s > 600 || b.o.length, c = plat ? pick(PLAT) : b.t === '2' || b.t === '3' ? pick(GRIS) : pick(TUILE), col = new T.Color(c); b.top = b.h;
    if (b.u === 'e') { const k = cadre(b.p); S.gable(mat4(k.x, 0, k.z, k.rot + (k.w < k.d ? Math.PI / 2 : 0)), Math.max(k.w, k.d), 6, Math.min(k.w, k.d), b.h, '#6b7680', wall); b.top = b.h + 6; }
    else if (plat) { couvercle(S, b.p, b.o, b.h, col); const d = haut && decale(b.p, -Math.min(3, Math.sqrt(s) * .2)); if (d && s > 120) { const k = cadre(d); S.block(mat4(k.x, 0, k.z, k.rot), k.w * .3, 2, k.d * .35, '#b9bfc0', { y: b.h }); b.top += 2; } }
    else {
      const k = cadre(b.p), w = Math.max(k.w, k.d), d = Math.min(k.w, k.d), r = k.rot + (k.w < k.d ? Math.PI / 2 : 0);
      if (s / k.a > .9) { const e = Math.min(2.8, d * .2); S.gable(mat4(k.x, 0, k.z, r), w, e, d, b.h, c, wall, .2); b.top += e; }
      else { const e = Math.min(2.4, s / w * .28), q = decale(b.p, -e); if (q) { murs(S, b.p, q, b.h, b.h + e * .45, col, col); couvercle(S, q, [], b.h + e * .45, col.clone().multiplyScalar(1.04)); b.top += e * .45; } else couvercle(S, b.p, [], b.h, col); }
    }
    // façades libres et fenêtres
    b.cotes = []; const kind = haut ? 'new' : 'old' + Math.floor(rnd() * 3); b.win = kind;
    b.p.forEach((a, j) => {
      const q = b.p[(j + 1) % b.p.length], L = Math.hypot(q[0] - a[0], q[1] - a[1]); if (L < 1.8) return; const nx = (q[1] - a[1]) / L, nz = -(q[0] - a[0]) / L, x = (a[0] + q[0]) / 2, z = (a[1] + q[1]) / 2;
      const gene = voisin(x + nx * .7, z + nz * .7, i), m = mat4(x, 0, z, Math.atan2(nx, nz)), cote = { m, L, nx, nz, x, z, gene, n: Math.max(1, Math.floor((L - .4) / (haut ? 3.2 : 2.9))) }; b.cotes.push(cote);
      if (petit) return; for (let f = 0; f < n; f++) if (gene <= f * fh + 1) for (let w = 0; w < cote.n; w++) (win[kind] ??= []).push(shift(m, (w + .5 - cote.n / 2) * L / cote.n, f * fh + fh * .56, .05).scale(V(Math.min(2.4, L * .9), Math.min(2.05, fh * .72), 1)));
    });
  });

  /* sol dessiné d'après les vraies rues */
  const taches = Array.from({ length: Math.round(DX * DZ / 100) }, (_, i) => [i % 2, (rnd() - .5) * 2 * DX, (rnd() - .5) * 2 * DZ, 3 + rnd() * 9, 2 + rnd() * 6, rnd() * 3]), longs = {};
  for (const r of geo.rues) if (r.n && r.i > 4) r.p.slice(1).forEach((b, i) => { const a = r.p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2; if (Math.abs(x) < DX - 15 && Math.abs(z) < DZ - 15 && l > (longs[r.n]?.l || 0)) longs[r.n] = { l, x, z, r: Math.atan2(b[1] - a[1], b[0] - a[0]) }; });
  const peindre = g => {
  g.lineCap = g.lineJoin = 'round'; const trace = (p, ferme) => { g.beginPath(); p.forEach(q => g.lineTo(...q)); if (ferme) g.closePath(); };
  g.fillStyle = '#b3c295'; g.fillRect(-DX, -DZ, 2 * DX, 2 * DZ); for (const [i, x, z, r, q, t] of taches) { g.fillStyle = i ? 'rgba(140,168,104,.28)' : 'rgba(214,206,178,.3)'; g.beginPath(); g.ellipse(x, z, r, q, t, 0, 7); g.fill(); }
  for (const b of B) if (b.h > 9.5 || b.u === 'c') { trace(b.p, true); g.lineWidth = 9; g.strokeStyle = '#d3cfc3'; g.stroke(); }
  for (const v of geo.verts) { trace(v.p, true); g.fillStyle = v.k === 'pitch' ? '#79a883' : v.k === 'track' ? '#c98f78' : '#93b873'; g.fill(); }
  for (const v of geo.bois) { trace(v, true); g.fillStyle = '#8bad6c'; g.fill(); }
  for (const [c, d] of [['#d9d4c8', 3.4], ['#aeb4b6', .6]]) for (const r of geo.rues) { trace(r.p); g.lineWidth = r.w + d; g.strokeStyle = c; g.stroke(); }
  for (const p of geo.piscines) { trace(p, true); g.fillStyle = '#5cb6d3'; g.strokeStyle = '#f3efe4'; g.lineWidth = 1.4; g.stroke(); g.fill(); }
  for (const l of geo.limite || []) { g.setLineDash([9, 7]); trace(l, true); g.lineWidth = 2; g.strokeStyle = '#ffffffd9'; g.stroke(); g.setLineDash([]); }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '600 5px Figtree, system-ui, sans-serif'; g.fillStyle = '#2b3942';
  for (const n in longs) { const o = longs[n], t = nomRue(n); if (g.measureText(t).width > o.l + 12) continue; g.save(); g.translate(o.x, o.z); let a = o.r; if (a > Math.PI / 2) a -= Math.PI; if (a <= -Math.PI / 2) a += Math.PI; g.rotate(a); g.fillText(t, 0, .2); g.restore(); }
  };
  // dessin gardé en mémoire ordinaire (willReadFrequently) : sinon Chrome peut le perdre avant la copie, et le sol devient noir
  const px = leger ? 1.6 : 3.2, D = 2; for (let i = 0; i < D; i++) for (let j = 0; j < D; j++) {
    const cv = document.createElement('canvas'), w = 2 * DX / D, d = 2 * DZ / D; cv.width = Math.round(w * px); cv.height = Math.round(d * px); const g = cv.getContext('2d', { willReadFrequently: true }); g.scale(cv.width / w, cv.height / d); g.translate(DX - i * w, DZ - j * d); peindre(g);
    const tx = new T.CanvasTexture(cv); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 8;
    const sol = new T.Mesh(new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map: tx, roughness: 1 })); sol.position.set(-DX + (i + .5) * w, 0, -DZ + (j + .5) * d); sol.receiveShadow = true; group.add(sol);
  }
  const socle = new Solid(); socle.block(mat4(0, -16, 0, 0), 2 * DX, 15.9, 2 * DZ, '#c8a987', { ao: .68 });

  const matiere = new T.MeshStandardMaterial({ vertexColors: true, roughness: .92 }), solids = [socle, ...Object.values(lots).map(l => l.S)].filter(s => s.p?.length !== 0).map(s => { const m = s.mesh(matiere); m.geometry.boundsTree = new MeshBVH(m.geometry); m.raycast = acceleratedRaycast; group.add(m); return m; });

  const plane = new T.PlaneGeometry(1, 1), lit = [], mats = { old0: windowMaterials('old', '#f1eee6'), old1: windowMaterials('old', '#a9b6bb'), old2: windowMaterials('old', '#c4b8a2'), new: windowMaterials('new') };
  for (const { win } of Object.values(lots)) for (const k in win) { const parts = [[], []]; for (const m of win[k]) parts[rnd() < .34 ? 1 : 0].push(m); parts.forEach((l, i) => { const o = new T.InstancedMesh(plane, mats[k][i], l.length); l.forEach((m, j) => o.setMatrixAt(j, m)); o.receiveShadow = true; o.computeBoundingSphere(); group.add(o); }); lit.push(mats[k][1]); }

  /* arbres : seulement ceux que les données signalent */
  const libre = ([x, z, s]) => [0, 1, 2, 3, 4, 5, 6, 7].every(i => voisin(x + Math.cos(i * .785) * 2.8 * s, z + Math.sin(i * .785) * 2.8 * s, -1) < 3 * s), arbres = geo.arbres.filter(([x, z]) => Math.abs(x) < DX - 3 && Math.abs(z) < DZ - 3 && !voisin(x, z, -1)).map(([x, z]) => [x, z, 1.3 + rnd() * .5]);
  for (const p of geo.bois) { const X = p.map(q => q[0]), Z = p.map(q => q[1]); const pas = 10.5; for (let x = Math.min(...X); x <= Math.max(...X); x += pas) for (let z = Math.min(...Z); z <= Math.max(...Z); z += pas) { const a = x + (rnd() - .5) * 4, c = z + (rnd() - .5) * 4; if (Math.abs(a) < DX - 4 && Math.abs(c) < DZ - 4 && dedans(a, c, p) && !voisin(a, c, -1)) arbres.push([a, c, 1.8 + rnd() * .7]); } }
  for (let i = arbres.length; i--;) { if (libre(arbres[i])) continue; arbres[i][2] *= .6; if (!libre(arbres[i])) arbres.splice(i, 1); } // pas de feuillage dans les murs
  for (const t of arbres) lot(t[0], t[1]).arbres.push(t);
  const leaf = new T.IcosahedronGeometry(1, 1), tige = new T.CylinderGeometry(.22, .3, 1, 5), mf = new T.MeshStandardMaterial({ roughness: 1, flatShading: true }), mt = new T.MeshStandardMaterial({ color: '#7b6350' }), M = new T.Matrix4(), Q = new T.Quaternion(), crown = [], troncs = [];
  const verts = ['#5f8a4c', '#6f9a55', '#4f7a48', '#7fa05a', '#5a8558'].map(c => new T.Color(c));
  for (const { arbres: l } of Object.values(lots)) if (l.length) {
    const c = new T.InstancedMesh(leaf, mf, l.length), t = new T.InstancedMesh(tige, mt, l.length);
    l.forEach(([x, z, s], i) => { Q.setFromAxisAngle(Y, rnd() * 6); c.setMatrixAt(i, M.compose(V(x, 4.6 * s, z), Q, V(2.6 * s, 3.1 * s, 2.6 * s))); c.setColorAt(i, pick(verts)); t.setMatrixAt(i, M.compose(V(x, s, z), Q, V(s, 3 * s, s))); });
    c.castShadow = c.receiveShadow = true; c.computeBoundingSphere(); t.computeBoundingSphere(); group.add(c, t); crown.push(c); troncs.push(t);
  }

  /* les biens */
  const homes = {}, empiles = {}, route = (x, z) => Math.min(...geo.rues.map(r => Math.min(...r.p.slice(1).map((b, i) => distSeg(x, z, r.p[i], b)))));
  const poser = l => {
    if (l.sur === 'defaut') return; const color = COL[l.deal], mat = new T.MeshStandardMaterial({ color, roughness: .7, emissive: color, emissiveIntensity: .12 }), gr = new T.Group(); group.add(gr);
    const cle = l.bat === null ? Math.round(l.x / 12) + ',' + Math.round(l.z / 12) : 'b' + l.bat, pris = empiles[cle] ??= new Set(); let rang = 0; while (pris.has(rang)) rang++; pris.add(rang); const pile = { cle, rang };
    if (l.bat === null) {
      Object.assign(mat, { transparent: true, opacity: .42, depthWrite: false }); const d = new T.Mesh(new T.CircleGeometry(30, 48).rotateX(-Math.PI / 2), mat); d.position.set(l.x, .25 + rang * .04, l.z); d.userData.id = l.id; gr.add(d);
      const m = mat4(l.x, 0, l.z, 0); homes[l.id] = { pile, zone: cle, b: { w: 4, d: 0, h: 8, kind: 'approche', m }, g: gr, mat, approx: true, n: V(0, 0, 1), off: 0, floorY: 1, front: V(l.x, 4, l.z), top: V(l.x, 17 + rang * 13, l.z), at: (x, y, z) => V(x, y, z).applyMatrix4(m) }; return;
    }
    const b = B[l.bat], et = l.etage ?? 0, sup = l.dernier && b.h / (et + 1) <= 3.7 ? et + 1 : b.n, fh = b.h / sup, connu = l.etage !== null, y0 = connu ? et * fh + .05 : .1, y1 = connu ? Math.min(b.h, y0 + fh) - .05 : b.h - .05;
    const ecart = connu ? .22 : .14, p = decale(b.p, ecart) || b.p, H = new Solid(), c = new T.Color('#fff'); murs(H, p, p, y0, y1, c, c); couvercle(H, p, [], y1, c); const box = H.mesh(mat); box.userData.id = l.id; gr.add(box);
    for (const k of b.cotes) for (let f = 0; f < b.n; f++) { const yy = connu ? (y0 + y1) / 2 + .1 : f * b.fh + b.fh * .56; if (connu && f || k.gene > yy - 1.2) continue; for (let w = 0; w < k.n; w++) { const o = new T.Mesh(plane, mats[b.win][1]); o.applyMatrix4(shift(k.m, (w + .5 - k.n / 2) * k.L / k.n, yy, connu ? .3 : .2)); /* l'étage connu passe devant l'immeuble entier : jamais deux couleurs au même endroit */ o.scale.set(Math.min(2.4, k.L * .9), 2, 1); gr.add(o); } }
    // côté rue d'abord, puis les autres façades dégagées
    const libres = b.cotes.filter(k => k.L >= 3 && k.gene < (connu ? et * fh + 1 : 3)).map(k => ({ ...k, r: route(k.x, k.z) })).sort((a, d) => a.r - d.r), sides = []; for (const k of [libres[0], ...libres.slice(1).sort((a, d) => d.L - a.L)]) if (k && sides.length < 4 && sides.every(s => s.nx * k.nx + s.nz * k.nz < .5)) sides.push(k);
    if (!sides.length) sides.push(b.cotes.reduce((a, d) => d.L > a.L ? d : a));
    const h = homes[l.id] = { pile, zone: cle + '/' + l.etage, g: gr, mat, off: 0, floorY: et * fh + .45, sides: sides.length, vue: connu };
    h.use = i => { const k = sides[i]; h.side = i; h.b = { w: k.L, d: 0, h: b.h, kind: 'reel', m: k.m, rot: Math.atan2(k.nx, k.nz) }; h.roomW = Math.min(1, k.L / 6.1); h.n = V(k.nx, 0, k.nz); h.at = (x, y, z) => V(x, y, z).applyMatrix4(k.m); h.front = h.at(0, (y0 + y1) / 2, 0); h.top = h.at(0, b.top + 1.5 + rang * 9, -Math.min(4, k.L / 2)); };
    h.use(0);
  };
  const oter = id => { const h = homes[id]; if (!h) return; empiles[h.pile.cle].delete(h.pile.rang); h.g.traverse(o => { if (o.geometry && o.geometry !== plane) o.geometry.dispose(); }); h.mat.dispose(); h.g.removeFromParent(); delete homes[id]; };
  for (const l of biens) poser(l);
  // de très loin, les troncs ne se voient pas
  return { detail: dist => { for (const t of troncs) t.visible = dist < 900; }, group, solids, crown, lit, homes, poser, oter, size: { W: 2 * DX, D: 2 * DZ, haut: 14 }, rayon: Math.ceil(Math.hypot(DX, DZ)) + 20, plat: true };
}
