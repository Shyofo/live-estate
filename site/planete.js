/* La petite planète : Bordeaux et cinq vrais morceaux de l'agglomération posés sur un cube gonflé en sphère, et l'oiseau du logo qui s'y pose. */
import * as T from './vendor/three.module.min.js';
import { C, H, M, EXAG, FACES, P, R, tirage } from './commun.js';

const scene3d = document.getElementById('monde'), toile = scene3d.querySelector('canvas'), etiquette = document.getElementById('etiquette');
const calme = matchMedia('(prefers-reduced-motion: reduce)');
const petit = matchMedia('(max-width: 859px)');
const clamp = T.MathUtils.clamp, HAUT = new T.Vector3(0, 1, 0);
const pris = a => a[R() * a.length | 0];

/* Sans WebGL, cette ligne échoue et la page garde l'image fixe. */
const rendu = new T.WebGLRenderer({ canvas: toile, antialias: true, alpha: true }); rendu.shadowMap.enabled = true; rendu.shadowMap.autoUpdate = false; rendu.shadowMap.type = T.PCFSoftShadowMap;

/* La ville se construit par tranches de quelques millisecondes : entre deux, la page répond. */
const canal = new MessageChannel(), tour = () => new Promise(f => { canal.port1.onmessage = f; canal.port2.postMessage(0); });
let tranche = performance.now(); const respirer = async (force) => { if (force || performance.now() - tranche > 7) { await tour(); tranche = performance.now(); } };

/* Sols, rives, ponts et arbres sont préparés d'avance par sols.cjs. */
const TAILLE = petit.matches ? 1024 : 1536, data = await (await fetch('ville.json')).json();
const images = data.faces.map(d => fetch(`sols/${d.id}-${TAILLE}.webp`).then(r => r.ok ? r.blob() : Promise.reject(Error('sol ' + d.id))).then(b => createImageBitmap(b, { colorSpaceConversion: 'none' }))); images.forEach(i => i.catch(() => {}));

const aire = p => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;

const planete = new T.Group(), scene = new T.Scene(); scene.add(planete);

async function sol(f, d) {
  const t = new T.Texture(await images[f]); t.flipY = false; t.generateMipmaps = true; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.needsUpdate = true; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
  await respirer(); const N = 72, creux = atob(d.creux), pos = [], uv = [], ix = [];
  for (let j = 0; j <= N; j++) { await respirer(); for (let i = 0; i <= N; i++) { const v = P(f, (i / N * 2 - 1) * H, (j / N * 2 - 1) * H, -2.6 * creux.charCodeAt(j * (N + 1) + i) / 255); pos.push(v.x, v.y, v.z); uv.push(i / N, j / N); } }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * (N + 1) + i; ix.push(k, k + N + 1, k + 1, k + 1, k + N + 1, k + N + 2); }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); geo.setIndex(ix); geo.computeVertexNormals();
  const m = new T.Mesh(geo, new T.MeshLambertMaterial({ map: t })); m.receiveShadow = true; planete.add(m); await respirer();
}

const inset = (p, d) => p.map((b, i) => { const a = p[(i + p.length - 1) % p.length], c = p[(i + 1) % p.length], u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]], lu = Math.hypot(...u) || 1, lv = Math.hypot(...v) || 1, n = [-u[1] / lu - v[1] / lv, u[0] / lu + v[0] / lv], k = d / Math.max(.5, (n[0] ** 2 + n[1] ** 2) / 2); return [b[0] + n[0] * k, b[1] + n[1] * k]; });
const convexe = p => p.every((b, i) => { const a = p[(i + p.length - 1) % p.length], c = p[(i + 1) % p.length]; return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) > -4; });
const logements = [], facade = new T.MeshLambertMaterial({ vertexColors: true });
async function batiments(f, d) {
  const mursV = [[], []], vitres = [[], []], c = new T.Color(); let pos, col; const vers = l => { [pos, col] = l; }; vers(mursV);
  const tri = (a, b, e, k) => { c.set(k); for (const v of [a, b, e]) { pos.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b); } };
  const quad = (a, b, e, g, k) => { tri(a, b, e, k); tri(a, e, g, k); };
  const lots = new Map(d.lots.map(l => [l.b, l]));
  for (const [n, b] of d.bat.entries()) { await respirer();
    let p = b.p; if (aire(p) < 0) p = p.slice().reverse();
    const A = Math.abs(aire(p)), l = lots.get(n), h = Math.max(b.h, 3.2), mur = l ? C[l.deal === 'vente' ? 'vente' : 'location'] : pris(C.murs), plat = d.ville ? !b.s && A > 900 : h > 9.5 || A > 420;
    const toit = l ? C[l.deal === 'vente' ? 'venteToit' : 'locationToit'] : b.s ? C.ardoise : pris(plat ? C.plats : C.tuiles), vitre = l ? '#ffffff' : C.vitre;
    const etages = Math.max(1, Math.round(h / 3));
    p.forEach((s, i) => { const t = p[(i + 1) % p.length], L = Math.hypot(t[0] - s[0], t[1] - s[1]); const bas = b.e?.[i] || -1; if (L < .3 || bas > h - .2) return;
      quad(P(f, t[0], t[1], bas), P(f, s[0], s[1], bas), P(f, s[0], s[1], h), P(f, t[0], t[1], h), mur);
      vers(vitres); const w = bas > 0 ? 0 : Math.floor(L / (d.ville ? 4 : 3.4)), ox = (t[1] - s[1]) / L * .12, oz = -(t[0] - s[0]) / L * .12;
      for (let k = 0; k < w; k++) for (let e = 0; e < etages; e++) { const m = (k + .5) / w, q = .62 / L, y = (e + .32) * h / etages, y2 = (e + .78) * h / etages, X = m => s[0] + (t[0] - s[0]) * m + ox, Z = m => s[1] + (t[1] - s[1]) * m + oz; quad(P(f, X(m + q), Z(m + q), y), P(f, X(m - q), Z(m - q), y), P(f, X(m - q), Z(m - q), y2), P(f, X(m + q), Z(m + q), y2), vitre); }
      vers(mursV);
    });
    const cx = p.reduce((s, a) => s + a[0], 0) / p.length, cz = p.reduce((s, a) => s + a[1], 0) / p.length;
    const dessus = (q, y, k) => { for (const [a, e, g] of T.ShapeUtils.triangulateShape(q.map(a => new T.Vector2(...a)), [])) tri(P(f, ...q[a], y), P(f, ...q[g], y), P(f, ...q[e], y), k); };
    let top = h;
    if (plat) dessus(p, h, toit);
    else if (d.ville && (b.s || !convexe(p) || A > 260)) { const q = inset(p, b.s ? 2.6 : 1.8), mt = b.s ? 4 : 1.9; p.forEach((s, i) => { const j = (i + 1) % p.length; quad(P(f, ...p[j], h), P(f, ...s, h), P(f, ...q[i], h + mt), P(f, ...q[j], h + mt), toit); }); dessus(q, h + mt, b.s ? C.ardoise2 : toit); top = h + mt; }
    else { /* toit en croupe : le contour remonte vers le faîte */
      const db = d.ville ? 1 : 1.045, mt = Math.min(2.6, 1.1 + Math.sqrt(A) * .11), rd = p.map(a => [cx + (a[0] - cx) * .34, cz + (a[1] - cz) * .34]), dbd = p.map(a => [cx + (a[0] - cx) * db, cz + (a[1] - cz) * db]);
      p.forEach((s, i) => { const j = (i + 1) % p.length; quad(P(f, ...dbd[j], h - .15), P(f, ...dbd[i], h - .15), P(f, ...rd[i], h + mt), P(f, ...rd[j], h + mt), toit); });
      dessus(rd, h + mt, toit); top = h + mt;
    }
    if (l) logements.push({ ...l, f, dir: P(f, cx, cz).normalize(), sommet: 1 + top * EXAG * M });
    b.top = top; b.c = [cx, cz];
  }
  await monuments(f, d, { tri, quad, dessus: (q, y, k) => { for (const [a, e, g] of T.ShapeUtils.triangulateShape(q.map(a => new T.Vector2(...a)), [])) tri(P(f, ...q[a], y), P(f, ...q[g], y), P(f, ...q[e], y), k); } });
  /* Un demi-pont par côté, sauf là où coule la Garonne : ils se rejoignent au milieu de l'eau. */
  for (const [dx, dz] of d.ponts) { const px = -dz, pz = dx, N = 6, l = 4.2; for (let i = 0; i < N; i++) { const a = (.9 + .1 * i / N) * H, b = (.9 + .1 * (i + 1) / N) * H, y = t => .35 + 2.2 * Math.sin((t / H - .9) / .1 * Math.PI / 2);
    const q = (t, s, y) => P(f, dx * t + px * s, dz * t + pz * s, y); quad(q(a, -l, y(a)), q(b, -l, y(b)), q(b, l, y(b)), q(a, l, y(a)), C.quai);
    for (const s of [-l, l]) { const o = [q(a, s, y(a) - 1.6), q(b, s, y(b) - 1.6), q(b, s, y(b) + .9), q(a, s, y(a) + .9)]; quad(...o, '#eadfc6'); quad(...o.reverse(), '#eadfc6'); } } }
  for (const l of [mursV, vitres]) { await respirer(); const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(l[0], 3)); geo.setAttribute('color', new T.Float32BufferAttribute(l[1], 3)); geo.computeVertexNormals();
    const m = new T.Mesh(geo, facade); m.castShadow = l === mursV; m.receiveShadow = true; planete.add(m); }
}

const chezFace = id => data.faces.findIndex(d => d.id === id);
const EGLISES = { bouscat: 'Église Sainte-Clotilde', merignac: 'Église Saint-Vincent', bruges: 'Église Saint-Pierre' };
/* Les monuments, modelés à la main à leur vraie place. Hauteurs réduites pour rester à l'échelle de la planète. */
async function monuments(f, d, { tri, quad, dessus }) {
  const L = d.lieux, etape = (lieu, x, z, y) => logements.push({ lieu, f, dir: P(f, x, z).normalize(), sommet: 1 + y * EXAG * M });
  /* Empile des anneaux [y, rayon x, rayon z, décalage x, décalage z] ; peint(i, j) donne la couleur. */
  const tour = (x, z, A, n, peint, rot = 0, vrille = 0) => { const p = (i, j) => { const [y, rx, rz = rx, ox = 0, oz = 0] = A[i], t = (j / n) * Math.PI * 2 + vrille * i, a = Math.cos(t) * rx, b = Math.sin(t) * rz, c = Math.cos(rot), s = Math.sin(rot); return P(f, x + ox + a * c - b * s, z + oz + a * s + b * c, y); };
    for (let i = 0; i < A.length - 1; i++) for (let j = 0; j < n; j++) quad(p(i, j + 1), p(i, j), p(i + 1, j), p(i + 1, j + 1), peint(i, j)); };
  const murs = (p, a, b, k) => p.forEach((s, i) => { const t = p[(i + 1) % p.length]; quad(P(f, ...t, a), P(f, ...s, a), P(f, ...s, b), P(f, ...t, b), k); });
  const boule = (x, z, y, r, ry, rz, rot, k) => tour(x, z, [0, .15, .32, .5, .68, .85, 1].map(t => [y - ry * Math.cos(t * Math.PI), Math.max(.01, r * Math.sin(t * Math.PI)), Math.max(.01, rz * Math.sin(t * Math.PI))]), 10, () => k, rot);
  /* Église : bas-côtés, nef à deux pentes, transept, contreforts et hautes baies. */
  const eglise = (l, sens, h) => { const [cx, cz] = l.c, cov = l.p.reduce((s, [x, z]) => [s[0] + (x - cx) ** 2, s[1] + (x - cx) * (z - cz), s[2] + (z - cz) ** 2], [0, 0, 0]); let t = Math.atan2(2 * cov[1], cov[0] - cov[2]) / 2; if (Math.cos(t) * sens < 0) t += Math.PI;
    const c = Math.cos(t), s = Math.sin(t), Q = (a, b) => [cx + a * c - b * s, cz + a * s + b * c], loc = l.p.map(([x, z]) => [(x - cx) * c + (z - cz) * s, -(x - cx) * s + (z - cz) * c]), a0 = Math.min(...loc.map(a => a[0])) + 2, a1 = Math.max(...loc.map(a => a[0])) - 2, w = Math.min(-Math.min(...loc.map(a => a[1])), Math.max(...loc.map(a => a[1]))) - 2;
    const rect = (a, b, e, g) => [Q(a, e), Q(b, e), Q(b, g), Q(a, g)], nef = (a, b, e, g, y0, y1, y2, long) => { const r = rect(a, b, e, g); murs(r, y0, y1, C.pierre); const v = r.map(q => P(f, ...q, y1)), m = (e + g) / 2, n = (a + b) / 2, F = long ? [Q(a, m), Q(b, m)] : [Q(n, e), Q(n, g)], [x, y] = F.map(q => P(f, ...q, y2));
      if (long) { quad(v[1], v[0], x, y, C.ardoise); quad(v[3], v[2], y, x, C.ardoise2); tri(v[0], v[3], x, C.pierre); tri(v[2], v[1], y, C.pierre); } else { quad(v[0], v[3], y, x, C.ardoise); quad(v[2], v[1], x, y, C.ardoise2); tri(v[1], v[0], x, C.pierre); tri(v[3], v[2], y, C.pierre); } };
    murs(rect(a0, a1, -w, w), -1, h * .5, C.pierre); dessus(rect(a0, a1, -w, w), h * .5, C.ardoise2); nef(a0, a1, -w * .46, w * .46, h * .5, h * .82, h * 1.12, true); const tr = a0 + (a1 - a0) * .42; nef(tr - w * .36, tr + w * .36, -w - 1.5, w + 1.5, -1, h * .78, h * 1.06, false);
    const N = Math.round((a1 - a0) / 8); for (let i = 0; i <= N; i++) { const a = a0 + (a1 - a0) * i / N; if (Math.abs(a - tr) < w * .45) continue; for (const b of [-w, w]) { tour(...Q(a, b), [[-1, 1.5], [h * .56, 1.2], [h * .8, .05]], 4, () => C.pierre2, t + Math.PI / 4); if (i < N) { const m = a + (a1 - a0) / N / 2, y = b + Math.sign(b) * .15, q = [Q(m + 1.3, y), Q(m - 1.3, y)]; if (b < 0) q.reverse(); quad(P(f, ...q[1], 1.5), P(f, ...q[0], 1.5), P(f, ...q[0], h * .42), P(f, ...q[1], h * .42), C.baie); } } }
    return { Q, a0, a1, w, t }; };
  const fleche = (x, z, r, h, t) => { tour(x, z, [[-1, r], [h * .3, r * .94], [h * .3, r * .8], [h * .52, r * .74], [h * .52, r * .84], [h * .55, r * .84], [h * .55, r * .62], [h, .05]], 8, (i, j) => i === 6 ? (j % 2 ? C.pierre2 : C.pierre) : (i === 2 && j % 2) ? C.baie : C.pierre, t); for (let k = 0; k < 4; k++) { const a = t + Math.PI / 4 + k * Math.PI / 2; tour(x + Math.cos(a) * r * .95, z + Math.sin(a) * r * .95, [[-1, r * .2], [h * .5, r * .17], [h * .64, .04]], 4, () => C.pierre2); } };
  await respirer();
  if (d.id === 'pierre') { const e = d.bat.filter(b => b.s).sort((a, b) => b.c[1] - a.c[1])[0]; if (e) etape('Place de la Bourse', ...e.c, e.top); const [x, z] = [(-.57002 + .5697) * 78950, (44.8413 - 44.84149) * 111200]; tour(x, z, [[0, 7], [.9, 7], [.9, 6.2]], 16, () => C.pierre); tour(x, z, [[.5, 6.2], [.5, .1]], 16, () => C.miroir); tour(x, z, [[.5, 1.6], [5, 1.1], [5.4, 3], [6, 3], [6, .9], [10, .7], [11, .05]], 10, () => C.pierre2); }
  if (d.id === 'bassins') { const [x, z] = L['Cité du Vin'].c, A = [[-1, 30, 22], [2, 32, 24], [5, 30, 22], [8, 23, 17], [11, 15, 12], [15, 11, 9.5], [20, 9.5, 8.5], [25, 10, 8.5, 1], [29, 10.5, 7.5, 2.4], [32, 8.5, 5, 4], [34, 4, 2, 5.4], [34.4, .1, .1, 6]].map(a => [a[0], a[1] * .85, a[2] * .85, a[3] || 0, 0]); tour(x, z, A, 30, (i, j) => [C.or, C.or, C.or2, C.or2, C.argent, C.or2][(j + i) % 6], .6, .16); etape('Cité du Vin', x + 2.4, z, 32); }
  /* Églises des communes : nef à l'est, clocher à l'ouest. */
  if (L.eglise) { const e = eglise(L.eglise, -1, 13); fleche(...e.Q(e.a1 - 2, 0), 4.2, 34, e.t); etape(EGLISES[d.id], ...e.Q(e.a0 + (e.a1 - e.a0) * .42, 0), 13 * 1.1); }
  if (d.id === 'bastide') { const [x, z] = L.Lion.c, t = -Math.PI * .75, c = Math.cos(t), s = Math.sin(t), E = 1.55, B = (a, b, y, r, ry, rz, k) => boule(x + (a * c - b * s) * E, z + (a * s + b * c) * E, y * E, r * E, ry * E, rz * E, t, k);
    tour(x, z, [[-1, 19], [1, 19], [1, .1]], 4, () => C.pierre2, t + Math.PI / 4); B(-1, 0, 6.2, 7, 2.6, 3, C.lion); B(5.4, 0, 9.4, 3.5, 3.1, 4.1, C.lion2); B(7.6, 0, 9.6, 2.7, 1.9, 2.4, C.lion); B(10, 0, 8.9, 1.2, .8, 1.2, C.lion2); for (const b of [-1.9, 1.9]) { B(4, b, 3.2, 1.2, 2.6, 1.1, C.lion); B(-5.4, b, 3.2, 1.3, 2.6, 1.1, C.lion); B(6, b * 1.3, 11.6, .8, .8, .8, C.lion); } B(-8.4, 0, 7.6, 2.6, .5, .5, C.lion2);
    const v = d.bat.reduce((m, b) => { const e = Math.hypot(b.c[0] - x - 40, b.c[1] - z - 55); return e < m[0] ? [e, b] : m; }, [1e9])[1]; etape('Place Stalingrad', ...v.c, v.top);
    /* Le pont de pierre part de sa vraie culée et rejoint le quai de Saint-Pierre. */
    const pi = chezFace('pierre'), a = P(f, -50, 36).normalize(), b = P(pi, 106, 88).normalize(), an = a.angleTo(b), cote = a.clone().cross(b).normalize(), Z = (t, l, y) => a.clone().multiplyScalar(Math.sin((1 - t) * an)).addScaledVector(b, Math.sin(t * an)).divideScalar(Math.sin(an)).addScaledVector(cote, l * M).multiplyScalar(1 + y * EXAG * M), N = 44, G = 6.5, Y = t => .4 + 3.4 * Math.sin(Math.PI * t) ** .6;
    for (let i = 0; i < N; i++) { const p = i / N, q = (i + 1) / N; for (const [u, v, k] of [[-G, -3.6, C.pierre], [-3.6, 3.6, '#cfc8ba'], [3.6, G, C.pierre]]) quad(Z(p, u, Y(p)), Z(q, u, Y(q)), Z(q, v, Y(q)), Z(p, v, Y(p)), k); if (i % 4 === 2) for (const l of [-G + 1, G - 1]) { const h = Y(p); for (const w of [.35, -.35]) { quad(Z(p, l - w, h), Z(p, l + w, h), Z(p, l + w, h + 5), Z(p, l - w, h + 5), C.ardoise); quad(Z(p - .002, l - w * 2.4, h + 5), Z(p + .004, l + w * 2.4, h + 5), Z(p + .004, l + w * 2.4, h + 6.4), Z(p - .002, l - w * 2.4, h + 6.4), '#fff6d8'); } } for (const l of [-G, G]) { const m = [Z(p, l, -3), Z(q, l, -3), Z(q, l, Y(q) + .9), Z(p, l, Y(p) + .9)]; quad(...m, C.brique); quad(...m.reverse(), C.brique); } }
    const R = 10; for (let k = 0; k < R; k++) for (const l of [-G - .25, G + .25]) { const m = .09 + .82 * (k + .5) / R, w = .032, h = Y(m) + .9, pts = [[m - w, -2.6]]; for (let i = 0; i <= 8; i++) { const u = Math.PI * (1 - i / 8); pts.push([m + Math.cos(u) * w, -2.2 + Math.sin(u) * (h + .9)]); } pts.push([m + w, -2.6]); const o = Z(m, l, -2.6); for (let i = 0; i < pts.length - 1; i++) { const A = Z(pts[i][0], l, pts[i][1]), B = Z(pts[i + 1][0], l, pts[i + 1][1]); tri(o, A, B, '#4d93c2'); tri(o, B, A, '#4d93c2'); } } }
}

const plants = [];

for (const [f, d] of data.faces.entries()) { tirage(d.graine); await batiments(f, d); for (let i = 0; i < d.arbres.length; i += 3) plants.push([f, ...d.arbres.slice(i, i + 3)]); }
for (const [f, d] of data.faces.entries()) await sol(f, d);
tirage(data.graine);
{
  const boule = new T.IcosahedronGeometry(1, 1), n = boule.attributes.normal, p = boule.attributes.position; for (let i = 0; i < p.count; i++) n.setXYZ(i, p.getX(i), p.getY(i), p.getZ(i));
  const feuilles = new T.InstancedMesh(boule, new T.MeshLambertMaterial(), plants.length), troncs = new T.InstancedMesh(new T.CylinderGeometry(1, 1.2, 1, 5), new T.MeshLambertMaterial({ color: C.tronc }), plants.length);
  const m = new T.Matrix4(), q = new T.Quaternion(), v = new T.Vector3(), s = new T.Vector3(), c = new T.Color();
  for (const [i, [f, x, z, k]] of plants.entries()) { await respirer(); P(f, x, z, 0, v); q.setFromUnitVectors(HAUT, s.copy(v).normalize()); const r = 3.4 * k * M;
    feuilles.setMatrixAt(i, m.compose(P(f, x, z, 4.3 * k, v), q, s.set(r, r * 1.2, r))); feuilles.setColorAt(i, c.set(pris(C.arbres)));
    troncs.setMatrixAt(i, m.compose(P(f, x, z, 1 * k, v), q, s.set(.5 * k * M, 3.4 * k * M, .5 * k * M))); }
  feuilles.castShadow = feuilles.receiveShadow = true; feuilles.frustumCulled = troncs.frustumCulled = false; planete.add(feuilles, troncs);
}

/* Nuages : ils restent autour de la planète, jamais au-dessus de l'oiseau. */
const nuages = []; {
  const g = new T.SphereGeometry(1, 20, 14), mat = new T.MeshLambertMaterial({ color: '#ffffff', emissive: '#c9dcf0', emissiveIntensity: .42 });
  for (const [az, pol, k] of [[-1.25, 1.5, .9], [1.2, 1.05, 1.15], [.42, 1.5, .8], [-.5, 1.72, 1], [2.6, 1.2, 1], [-2.5, 1.15, .9], [1.75, 1.6, 1]]) {
    const n = new T.InstancedMesh(g, mat, 6), m = new T.Matrix4(); [[0, 0, 0, .1], [.11, -.015, .01, .075], [-.11, -.02, 0, .07], [.045, .05, -.02, .07], [-.05, .035, .03, .065], [.18, -.035, 0, .045]].forEach(([x, y, z, r], i) => n.setMatrixAt(i, m.makeScale(r, r * .8, r).setPosition(x, y, z))); n.castShadow = true; n.frustumCulled = false;
    n.scale.setScalar(k); n.userData = { az, pol }; nuages.push(n); scene.add(n);
  }
}

/* L'oiseau du logo, en volume. Il regarde vers +x. */
const ECHELLE = .106, oiseau = new T.Group(), corps = new T.Group(), ailes = []; {
  const nuit = new T.MeshStandardMaterial({ color: '#1b303d', roughness: .55 }), aile = new T.MeshStandardMaterial({ color: '#2b4a5c', roughness: .6 }), rouge = new T.MeshStandardMaterial({ color: '#e8461a', roughness: .5 }), blanc = new T.MeshStandardMaterial({ color: '#ffffff', roughness: .3 });
  const D = 1.12, r = .5, a0 = Math.acos(r / D), prof = []; for (let i = 0; i <= 26; i++) { const t = Math.PI - (Math.PI - a0) * i / 26; prof.push(new T.Vector2(Math.max(1e-4, Math.sin(t) * r), Math.cos(t) * r)); }
  for (let i = 1; i <= 10; i++) { const t = i / 10, y = T.MathUtils.lerp(Math.cos(a0) * r, D - .09, t), x = T.MathUtils.lerp(Math.sin(a0) * r, .045, t); prof.push(new T.Vector2(x, y)); } prof.push(new T.Vector2(.03, D - .055), new T.Vector2(1e-4, D - .045));
  const goutte = new T.Mesh(new T.LatheGeometry(prof, 40), nuit); goutte.rotation.z = Math.PI * .5 + .62; goutte.scale.z = .88; corps.add(goutte);
  for (const z of [-1, 1]) { const o = new T.Mesh(new T.SphereGeometry(.115, 20, 16), blanc); o.position.set(.25, .12, z * .347); o.scale.set(1, 1, .2); o.rotation.y = z * .5; const pu = new T.Mesh(new T.SphereGeometry(.055, 16, 12), nuit); pu.position.set(.27, .125, z * .352); pu.scale.z = .5; pu.rotation.y = z * .5; corps.add(o, pu);
    const pv = new T.Group(); pv.position.set(-.02, .06, z * .36); const w = new T.Mesh(new T.SphereGeometry(1, 24, 14), aile); w.scale.set(.25, .055, .3); w.position.set(-.1, 0, z * .26); w.rotation.y = z * .35; pv.add(w); pv.userData.z = z; ailes.push(pv); corps.add(pv);
    const j = new T.Mesh(new T.CylinderGeometry(.028, .028, .2, 8), rouge); j.position.set(.0, -.56, z * .13); const pied = new T.Mesh(new T.SphereGeometry(.07, 12, 8), rouge); pied.scale.set(1.3, .4, .8); pied.position.set(.04, -.655, z * .13); corps.add(j, pied); }
  const bec = new T.Mesh(new T.ConeGeometry(.12, .27, 24), rouge); bec.rotation.z = -Math.PI / 2; bec.position.set(.58, .02, 0); corps.add(bec);
  oiseau.add(corps); corps.traverse(o => { o.castShadow = true; }); oiseau.scale.setScalar(ECHELLE); scene.add(oiseau);
}
const PIED = .67 * ECHELLE;

/* Lumière et caméra */
scene.add(new T.HemisphereLight('#eaf4ff', '#cfe0c0', 1.75));
const soleil = new T.DirectionalLight('#fff1d6', 2.7); soleil.position.set(-2.4, 3.6, 2.3); soleil.castShadow = true; soleil.shadow.mapSize.setScalar(petit.matches ? 1024 : 2048); Object.assign(soleil.shadow.camera, { left: -1.45, right: 1.45, top: 1.45, bottom: -1.45, near: 1, far: 8 }); soleil.shadow.bias = -.0006; soleil.shadow.normalBias = .006; scene.add(soleil);
const cam = new T.PerspectiveCamera(20, 1, .5, 30), EL = 27 * Math.PI / 180, DIST = 7.4; cam.position.set(0, Math.sin(EL) * DIST, Math.cos(EL) * DIST); cam.lookAt(0, 0, 0);
const titre = document.querySelector('h1');
let lent = 0, finesse = Math.min(devicePixelRatio, petit.matches ? 1.5 : 1.75);
let rayon = 400, L = 1, Ht = 1, pret = false;
function cadrer() {
  L = scene3d.clientWidth; Ht = scene3d.clientHeight; rendu.setPixelRatio(finesse); rendu.setSize(L, Ht, false);
  /* Le contenu tient dans 1440 px, centré ; mêmes valeurs que --g, --r, --px et --py dans index.html. */
  const g = Math.max(L * .055, (L - 1440) / 2), r = petit.matches ? Math.min(L * .5, 300) : Math.min((L - 2 * g) * .305, Ht * .5), px = petit.matches ? L * .5 : L - g - r * .97, perchoir = petit.matches ? 180 + parseFloat(getComputedStyle(titre.parentElement).paddingTop) + Math.min(L * .18, 110) + r * .28 : clamp(Ht * .385, 272, 365), py = perchoir + r * .9;
  rayon = r;
  /* Rayon projeté de la sphère unité, puis décalage du cadre pour placer son centre. */
  const pr = Math.tan(Math.asin(1 / DIST)), demi = Ht / 2 / r * pr; cam.fov = 2 * Math.atan(demi) * 180 / Math.PI; cam.aspect = L / Ht; cam.setViewOffset(L, Ht, L / 2 - px, Ht / 2 - py, L, Ht); cam.updateProjectionMatrix();
}
new ResizeObserver(() => { cadrer(); dessiner(); }).observe(scene3d); cadrer(); await respirer();

/* Mouvement : le monde tourne sous l'oiseau, qui se pose sur le logement suivant. */
const q0 = new T.Quaternion(), dq = new T.Quaternion(), axe = new T.Vector3(), tmp = new T.Vector3(), vit = new T.Vector3();
let etat = 'pose', cible = 0, t0 = 0, duree = 2, angle = 0, alt = 0, cap = -.55, capVoulu = -.55, saisi = null, retour = 0, reste = 9, hauteur = 0, attente = 0, temps = 0, visible = true;
const vus = [];
const prochain = () => { if (vus.length === 1) return logements.findIndex(l => l.deal === 'vente'); let b = -1, m = 9; logements.forEach((l, i) => { if (l.f === logements[cible].f || vus.includes(i)) return; const a = l.dir.angleTo(logements[cible].dir); if (a < m) { m = a; b = i; } }); if (b < 0) { vus.length = 0; b = logements.findIndex(l => l.f !== logements[cible].f); } return b; };
const proche = () => { let b = 0, m = -2; logements.forEach((l, i) => { const d = tmp.copy(l.dir).applyQuaternion(planete.quaternion).y; if (d > m) { m = d; b = i; } }); return b; };
const versHaut = i => { tmp.copy(logements[i].dir).applyQuaternion(planete.quaternion); const a = Math.acos(clamp(tmp.y, -1, 1)); axe.crossVectors(tmp, HAUT); if (axe.lengthSq() < 1e-8) axe.set(0, 0, 1); axe.normalize(); return a; };
function ecrire(l) {
  if (l.lieu) { etiquette.dataset.deal = 'lieu'; etiquette.removeAttribute('href'); etiquette.querySelector('b').textContent = data.faces[l.f].nom; etiquette.querySelector('span').textContent = l.lieu; return; }
  const n = new Intl.NumberFormat('fr-FR').format(l.prix);
  etiquette.dataset.deal = l.deal; etiquette.href = '/carte.html?bien=' + encodeURIComponent(l.id);
  etiquette.querySelector('b').textContent = n + ' €' + (l.deal === 'vente' ? '' : ' par mois');
  etiquette.querySelector('span').textContent = `${l.type} ${l.pieces} pièce${l.pieces > 1 ? 's' : ''}, ${data.faces[l.f].nom}`;
}
function partir(i) {
  if (calme.matches) { versHaut(i); angle = versHaut(i); planete.quaternion.premultiply(dq.setFromAxisAngle(axe, angle)).normalize(); poser(i); dessiner(); return; }
  angle = versHaut(i); q0.copy(planete.quaternion); cible = i; t0 = 0; duree = clamp(1.05 + angle * 1.15, 1.05, 3.1); etat = 'vole'; etiquette.dataset.vu = '0'; reveiller();
  const s = tmp.crossVectors(axe, HAUT).negate(); capVoulu = Math.atan2(-s.z, s.x);
}
function poser(i) { cible = i; vus.push(i); etat = 'pose'; attente = 0; capVoulu = -.55; ecrire(logements[i]); etiquette.dataset.vu = '1'; }
/* Posé depuis un instant, l'oiseau hoche la tête une fois. */
const salue = () => etat === 'pose' && attente > 1.6 && attente < 2.3;
function avancer(dt) {
  temps += dt;
  if (etat === 'vole') { t0 += dt / duree; const t = Math.min(t0, 1), e = t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2; planete.quaternion.copy(q0).premultiply(dq.setFromAxisAngle(axe, angle * e)); if (t > .84) capVoulu = -.55; if (t >= 1) poser(cible); }
  else if (etat === 'libre') {
    const w = vit.length(); if (w > 1e-5) planete.quaternion.premultiply(dq.setFromAxisAngle(tmp.copy(vit).divideScalar(w), w * dt)).normalize(); vit.multiplyScalar(Math.exp((saisi ? -14 : -2.7) * dt));
    /* Lâchée, la planète garde son élan et glisse en même temps vers le logement choisi : l'oiseau s'y pose dans la foulée. */
    if (!saisi) { retour += dt; reste = versHaut(cible); const pas = Math.min(reste, Math.max(reste * (1 - Math.exp(-4.4 * clamp((retour - .35) / 1.3, 0, 1) * dt)), .12 * dt * Math.min(1, retour))); planete.quaternion.premultiply(dq.setFromAxisAngle(axe, pas)).normalize(); reste -= pas; if (reste < .5) capVoulu = -.55; if (reste < .002 && w < .05) poser(cible); }
  }
  else if (!calme.matches && visible) { attente += dt; if (attente > 3.8 && !etiquette.matches(':hover,:focus-visible')) partir(prochain()); }
  const vol = etat === 'vole' ? Math.sin(Math.min(1, t0) * Math.PI) ** .7 : etat === 'libre' ? (saisi ? 1 : Math.min(1, reste / .3)) : 0;
  alt = T.MathUtils.damp(alt, vol, etat === 'pose' ? 14 : 8, dt);
  hauteur = T.MathUtils.damp(hauteur, logements[cible].sommet, 9, dt);
  cap += Math.atan2(Math.sin(capVoulu - cap), Math.cos(capVoulu - cap)) * (1 - Math.exp(-7 * dt));
}
function animer() {
  const l = logements[cible]; if (calme.matches || !hauteur) hauteur = l.sommet; const base = hauteur;
  oiseau.position.set(0, base + PIED + alt * .085 + (alt > .1 ? Math.sin(temps * 9) * .008 : 0), 0); oiseau.rotation.y = cap;
  corps.rotation.z = -.16 * alt + (salue() ? Math.sin((attente - 1.6) / .7 * Math.PI) * .12 : 0);
  for (const a of ailes) { const z = a.userData.z, bat = Math.sin(temps * 26) * .85; a.rotation.x = T.MathUtils.lerp(z * 1.28, -z * (bat + .15), clamp(alt * 3, 0, 1)); a.children[0].scale.z = .24 + .2 * alt; a.children[0].position.z = z * (.2 + .2 * alt); }
  nuages.forEach((n, i) => { const { az, pol } = n.userData, a = az + Math.sin(temps * .07 + i) * .16, r = 1.24; n.position.set(Math.sin(a) * Math.sin(pol) * r, Math.cos(pol) * r, Math.cos(a) * Math.sin(pol) * r); n.quaternion.copy(cam.quaternion); });
}
function dessiner() {
  if (!pret) return; animer(); rendu.shadowMap.needsUpdate = true; rendu.render(scene, cam);
  tmp.set(0, logements[cible].sommet + PIED * 1.2, 0).project(cam); const x = (tmp.x + 1) / 2 * L, y = (1 - tmp.y) / 2 * Ht, w = etiquette.offsetWidth;
  /* Téléphone : au-dessus de l'oiseau, ou à côté si le bâtiment est si haut que l'étiquette toucherait le titre. */
  const dessus = petit.matches && y - 84 > titre.offsetTop + titre.offsetHeight + titre.offsetParent.offsetTop - scene3d.offsetTop + 4;
  const [ex, ey] = dessus ? [x - w / 2, y - 84] : [x + rayon * .105, y - 36]; etiquette.style.transform = `translate(${Math.round(clamp(ex, 12, L - w - 12))}px,${Math.round(ey)}px)`; nommer();
}
/* Les noms des quartiers : posés à un point fixe de leur secteur quand l'oiseau est là, collés au sol quand on tourne la planète, effacés pendant le vol. */
const noms = [...document.querySelectorAll('#lieux li')].map(e => ({ e, f: data.faces.findIndex(d => d.nom === e.textContent), w: 0, sol: new T.Vector3(), dx: 0, dy: 0 }));
const inverse = new T.Quaternion(), recherche = document.querySelector('form'), regard = new T.Vector3(), vers = new T.Vector3(Math.sin(.05), Math.sin(.62), Math.cos(.62)).normalize();
function nommer() {
  if (etat === 'vole') { for (const o of noms) if (o.vu) { o.vu = false; o.e.dataset.vu = 0; } return; }
  const fixe = etat === 'pose'; inverse.copy(planete.quaternion).invert();
  regard.copy(cam.position).normalize(); const g = petit.matches ? 8 : Math.max(L * .055, (L - 1440) / 2) + Math.min(L * .44, 525) + 10, haut = recherche.offsetTop + recherche.offsetParent.offsetTop - scene3d.offsetTop, fond = petit.matches ? haut - 44 : Ht - 186, bas = petit.matches ? 0 : recherche.offsetTop + recherche.offsetHeight + recherche.offsetParent.offsetTop - scene3d.offsetTop + 12, mis = [];
  for (const o of noms) { o.w ||= o.e.offsetWidth;
    if (fixe) { tmp.copy(FACES[o.f].n).applyQuaternion(planete.quaternion); const ecart = tmp.angleTo(vers); tmp.lerp(vers, Math.min(1, .62 / Math.max(ecart, 1e-3)) * .92).normalize(); o.face = tmp.dot(regard); if (o.face > .4) o.sol.copy(tmp).applyQuaternion(inverse); else o.sol.copy(FACES[o.f].n); }
    tmp.copy(o.sol).applyQuaternion(planete.quaternion); o.face = tmp.dot(regard); tmp.multiplyScalar(1.1).project(cam); const x = (tmp.x + 1) / 2 * L - o.w / 2;
    if (fixe) o.dx = o.face > .4 ? clamp(x, petit.matches ? 12 : -999, L - o.w - 12) - x : 0; o.x = x + o.dx;
    /* Un nom qui tomberait dans la brume du bas, ou derrière la recherche sur téléphone, remonte un peu. */
    const y = (1 - tmp.y) / 2 * Ht - 17, bord = fond; if (fixe) o.dy = y > bord && y < bord + 70 ? bord - y : 0; o.y = y + o.dy; }
  /* Le plus en face d'abord ; un nom qui en toucherait un autre attend son tour. */
  for (const o of [...noms].sort((a, b) => b.face - a.face)) { const { x, y, w } = o;
    const vu = o.face > (o.vu ? .4 : .44) && !(etat === 'pose' && logements[cible].f === o.f) && (x > g || (y > bas && x > g - 60)) && y < fond + 1 && mis.every(m => Math.abs(m.y - y) > 42 || x > m.x + m.w + 10 || x + w + 10 < m.x);
    if (vu) mis.push(o); if (vu !== o.vu) { o.vu = vu; o.e.dataset.vu = vu ? 1 : 0; } if (o.face > .2) o.e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; }
}
/* Si l'appareil peine, on baisse la finesse de l'image plutôt que la fluidité. */
const surveiller = dt => { lent = clamp(lent + (dt > .024 ? 1 : -1), 0, 50); if (lent >= 45 && finesse > .8) { finesse = Math.max(.8, finesse - .25); lent = 0; cadrer(); } };
/* On ne redessine que si quelque chose bouge  ; hors écran ou onglet caché, la boucle s'arrête. */
let avant = 0, court = 0, repos = false;
const remue = () => etat !== 'pose' || Math.abs(hauteur - logements[cible].sommet) > .0005 || alt > .002 || Math.abs(Math.sin((capVoulu - cap) / 2)) > .001 || salue();
const boucle = t => {
  court = 0; const ecart = Math.max(0, (t - avant) / 1000); avant = t;
  if (!pret || !visible || document.hidden) return;
  if (etat !== 'pose' && ecart < .4) surveiller(ecart);
  avancer(Math.min(.05, ecart)); const r = remue(); if (r || !repos) dessiner(); repos = !r;
  if (r || !calme.matches) court = requestAnimationFrame(boucle);
};
const reveiller = () => { if (!court && pret) { avant = performance.now(); court = requestAnimationFrame(boucle); } };
new IntersectionObserver(([e]) => { visible = e.isIntersecting; reveiller(); }).observe(scene3d); document.addEventListener('visibilitychange', reveiller);

/* Départ : l'oiseau sur la place de la Bourse, la Garonne et le pont de pierre devant ; puis le premier logement. */
planete.quaternion.setFromEuler(new T.Euler(.1, .5, 0)); cible = logements.findIndex(l => l.f === chezFace('pierre'));
planete.quaternion.premultiply(dq.setFromAxisAngle((angle = versHaut(cible), axe), angle)); { const a = chezFace('bastide'); tmp.copy(FACES[a].n).applyQuaternion(planete.quaternion); planete.quaternion.premultiply(dq.setFromAxisAngle(HAUT, -Math.atan2(tmp.x, tmp.z) + .1)).normalize(); } poser(cible);

/* Glisser pour tourner */
toile.addEventListener('pointerdown', e => { if (!e.isPrimary || e.button) return; toile.setPointerCapture(e.pointerId); saisi = { x: e.clientX, y: e.clientY }; etat = 'libre'; reveiller(); vit.set(0, 0, 0); etiquette.dataset.vu = '0'; scene3d.classList.add('saisi'); });
toile.addEventListener('pointermove', e => { if (!saisi) return; const dx = e.clientX - saisi.x, dy = e.clientY - saisi.y, k = petit.matches ? .055 : .042; saisi = { x: e.clientX, y: e.clientY };
  vit.x = clamp(vit.x + dy * k, -3.2, 3.2); vit.z = clamp(vit.z - dx * k * .8, -3.2, 3.2); vit.y = clamp(vit.y + dx * k * .45, -2, 2); if (vit.lengthSq() > .02) { const s = tmp.crossVectors(vit, HAUT).negate(); capVoulu = Math.atan2(-s.z, s.x); } });
const lacher = () => { if (!saisi) return; saisi = null; scene3d.classList.remove('saisi'); if (calme.matches) return partir(proche());
  /* Le logement est choisi tout de suite : le plus proche de là où l'élan emmène la planète. */
  const w = vit.length(), q = q0.copy(planete.quaternion); if (w > 1e-5) planete.quaternion.premultiply(dq.setFromAxisAngle(tmp.copy(vit).divideScalar(w), w / 2.7)); cible = proche(); planete.quaternion.copy(q); retour = 0; reste = 9; }; toile.addEventListener('pointerup', lacher); toile.addEventListener('pointercancel', lacher); toile.addEventListener('lostpointercapture', lacher);

/* Envoi à la carte graphique, une pièce à la fois, puis on remplace l'image fixe. */
/* Un sol n'est jamais noir : si la carte graphique en a perdu un, on le renvoie. */
let reprises = 0; const gl = rendu.getContext();
/* Relecture sans attente : la page continue de répondre pendant que la carte graphique travaille. */
const recu = async t => { const fb = gl.createFramebuffer(), pbo = gl.createBuffer(), px = new Uint8Array(24).fill(255); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo); gl.bufferData(gl.PIXEL_PACK_BUFFER, 24, gl.STREAM_READ); let i = 0;
  for (const n of [0, 3]) { gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, rendu.properties.get(t).__webglTexture, n); for (const k of [.02, .5, .98]) gl.readPixels(TAILLE / 2 ** n * k | 0, TAILLE / 2 ** n * k | 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, 4 * i++); }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
  for (let e = 0; e < 100 && gl.clientWaitSync(f, 0, 0) === gl.TIMEOUT_EXPIRED; e++) await new Promise(r => setTimeout(r, 8));
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.deleteSync(f); gl.deleteBuffer(pbo); gl.deleteFramebuffer(fb);
  for (let j = 0; j < 24; j += 4) if (px[j] + px[j + 1] + px[j + 2] < 30) return false; return true; };
await rendu.compileAsync(scene, cam); const pieces = [...planete.children]; pieces.forEach(m => { m.visible = false; });
for (const m of pieces) { await respirer(true); const t = m.material.map; if (t) { rendu.initTexture(t); for (let i = 0; i < 3 && !await recu(t); i++) { reprises++; t.needsUpdate = true; await respirer(true); rendu.initTexture(t); } } m.visible = true; await respirer(true); rendu.render(scene, cam); m.visible = false; }
pieces.forEach(m => { m.visible = true; }); await respirer(true);
const montrer = () => { pret = true; repos = false; dessiner(); scene3d.dataset.pret = '1'; reveiller(); }; montrer();
toile.addEventListener('webglcontextlost', () => { pret = false; delete scene3d.dataset.pret; }); toile.addEventListener('webglcontextrestored', () => setTimeout(montrer));
window.essai = { reprises, logements, scene, cam,  rendu, partir, get etat() { return etat; }, get alt() { return alt; } };
