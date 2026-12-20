import * as T from 'three';
import { LISTINGS } from './data.js';

// La maquette : 320 × 250 m, fleuve courbe, quatre quartiers. Nord = -z.
const W = 320, D = 250, FL = 3.1, BASE = -15, WATER = -3, RW = 14;
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const river = x => 30 + 14 * Math.sin(x / 70 + .4), slope = x => .2 * Math.cos(x / 70 + .4);
const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const hill = (x, z) => 27 * smooth(-62, -128, z) * (.72 + .28 * Math.sin(x / 55 + 1.2));
export const COL = { vente: 0xe23d12, location: 0x2347d9 };
export const SIZE = { W, D };

/* --- volumes regroupés en un seul maillage --- */
// dessin gardé en mémoire ordinaire : sur la puce graphique, Chrome peut le perdre avant la copie, et le sol devient noir
const LU = { willReadFrequently: true };
export class Solid {
  p = []; n = []; c = [];
  tri(a, b, c, ca, cb, cc) {
    const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    for (const [v, k] of [[a, ca], [b, cb], [c, cc]]) { this.p.push(v.x, v.y, v.z); this.n.push(n.x, n.y, n.z); this.c.push(k.r, k.g, k.b); }
  }
  quad(a, b, c, d, lo, hi = lo) { this.tri(a, b, c, lo, lo, hi); this.tri(a, c, d, lo, hi, hi); }
  // tronc de pyramide ; une boîte en est le cas simple
  block(m, w, h, d, col, { tw = w, td = d, ao = 1, y = 0 } = {}) {
    const hi = new T.Color(col), lo = hi.clone().multiplyScalar(ao);
    const v = (x, yy, z) => new T.Vector3(x, yy + y, z).applyMatrix4(m);
    const a = [v(-w / 2, 0, d / 2), v(w / 2, 0, d / 2), v(w / 2, 0, -d / 2), v(-w / 2, 0, -d / 2)];
    const b = [v(-tw / 2, h, td / 2), v(tw / 2, h, td / 2), v(tw / 2, h, -td / 2), v(-tw / 2, h, -td / 2)];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(a[i], a[j], b[j], b[i], lo, hi); }
    this.quad(b[0], b[1], b[2], b[3], hi);
  }
  gable(m, w, h, d, y, roof, wall, over = .45) {
    const r = new T.Color(roof), k = new T.Color(wall), v = (x, yy, z) => new T.Vector3(x, yy + y, z).applyMatrix4(m);
    const o = w / 2, e = d / 2 + over, dy = -over * h / (d / 2), R = v(-o, h, 0), S = v(o, h, 0);
    this.quad(v(-o, dy, e), v(o, dy, e), S, R, r); this.quad(v(o, dy, -e), v(-o, dy, -e), R, S, r);
    this.tri(v(o, 0, d / 2), v(o, 0, -d / 2), S, k, k, k); this.tri(v(-o, 0, -d / 2), v(-o, 0, d / 2), R, k, k, k);
  }
  mesh(mat) {
    const g = new T.BufferGeometry();
    for (const [k, a] of [['position', this.p], ['normal', this.n], ['color', this.c]]) g.setAttribute(k, new T.Float32BufferAttribute(a, 3));
    const o = new T.Mesh(g, mat); o.castShadow = o.receiveShadow = true; return o;
  }
}

/* --- fenêtres dessinées une fois, puis répétées --- */
export function windowMaterials(kind, tint) {
  const draw = glow => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d', LU);
    const r = (f, x, y, w, h) => { g.fillStyle = glow ? (f === 'glass' ? '#ffd79a' : '#000') : (f === 'glass' ? '#4d6472' : f); g.fillRect(x, y, w, h); };
    if (glow) { g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128); }
    if (kind === 'old') {
      r('#d9cdb8', 36, 4, 56, 120); r('#f7f3ea', 40, 8, 48, 110); r('glass', 45, 13, 17, 100); r('glass', 66, 13, 17, 100);
      r('#f7f3ea', 44, 44, 40, 4); r('#f7f3ea', 44, 80, 40, 4); r('#c9bca5', 33, 117, 62, 8);
      for (const x of [7, 94]) { r(tint, x, 8, 27, 110); if (!glow) { g.fillStyle = 'rgba(0,0,0,.16)'; for (let y = 14; y < 112; y += 7) g.fillRect(x + 4, y, 19, 2.5); } }
    } else if (kind === 'new') { r('#3c454c', 4, 8, 120, 112); r('glass', 10, 14, 52, 100); r('glass', 67, 14, 51, 100); }
    else { r(tint, 0, 12, 128, 116); r('glass', 10, 46, 70, 76); r('glass', 90, 46, 28, 82); r('#f1e9da', 10, 20, 108, 14); }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
  };
  const map = draw(false);
  return [false, true].map(lit => new T.MeshStandardMaterial({ map, alphaTest: .5, roughness: .55, emissive: lit ? 0xffffff : 0, emissiveMap: lit ? draw(true) : null, emissiveIntensity: 0 }));
}

function groundTexture(cells, lanes) {
  const s = 6.4, c = document.createElement('canvas'); c.width = W * s; c.height = D * s;
  const g = c.getContext('2d', LU), rnd = rng(9); g.scale(s, s); g.translate(W / 2, D / 2);
  g.fillStyle = '#86a86a'; g.fillRect(-W / 2, -D / 2, W, D);
  for (let i = 0; i < 500; i++) { g.fillStyle = i % 2 ? 'rgba(120,158,88,.35)' : 'rgba(160,190,118,.3)'; g.beginPath(); g.ellipse((rnd() - .5) * W, (rnd() - .5) * D, 3 + rnd() * 8, 2 + rnd() * 5, rnd() * 3, 0, 7); g.fill(); }
  // surface suivant la courbe du fleuve
  const strip = (u0, u1, v0, v1, sd, col) => { g.fillStyle = col; g.beginPath(); for (let x = u0; x <= u1; x += 2) g.lineTo(x, river(x) + sd * (RW + v0)); for (let x = u1; x >= u0; x -= 2) g.lineTo(x, river(x) + sd * (RW + v1)); g.fill(); };
  const road = '#aeb4b6', pave = '#d8d3c7';
  strip(-162, 162, -1, 88, -1, road); strip(-162, 162, -1, 84, 1, road); strip(-162, 162, -1, 5, -1, pave); strip(-162, 162, -1, 5, 1, pave);
  for (const k of cells) {
    const sd = k.side; strip(k.u0 - 1.6, k.u1 + 1.6, k.v0 - 1.6, k.v1 + 1.6, sd, pave);
    if (k.kind !== 'place' && k.kind !== 'gare') { const i = k.kind === 'parc' ? 1.2 : 9; strip(k.u0 + i, k.u1 - i, k.v0 + i, k.v1 - i, sd, k.kind === 'parc' ? '#8fb56c' : '#9db781'); }
    if (k.kind === 'parc') {
      const cx = (k.u0 + k.u1) / 2, cz = river(cx) + sd * (RW + (k.v0 + k.v1) / 2); g.strokeStyle = '#e2d8bf'; g.lineWidth = 2.2;
      g.beginPath(); g.ellipse(cx, cz, (k.u1 - k.u0) * .26, 7, 0, 0, 7); g.stroke();
      g.beginPath(); g.moveTo(k.u0, river(k.u0) + sd * (RW + k.v0 + 2)); g.quadraticCurveTo(cx, cz - 12, k.u1, river(k.u1) + sd * (RW + k.v1 - 2)); g.stroke();
    }
    if (k.kind === 'gare') for (const v of [17, 22, 27]) { g.beginPath(); for (let x = k.u0; x <= 162; x += 4) g.lineTo(x, river(x) + sd * (RW + k.v0 + v)); g.lineWidth = 2.6; g.strokeStyle = '#a0968a'; g.stroke(); g.lineWidth = .3; g.strokeStyle = '#5c5a57'; g.stroke(); }
  }
  g.strokeStyle = '#f3f2ee'; g.lineWidth = .35; g.setLineDash([2.4, 2.4]);
  for (const [v, sd] of [[8, -1], [47, -1], [8, 1], [45, 1]]) { g.beginPath(); for (let x = -162; x <= 162; x += 4) g.lineTo(x, river(x) + sd * (RW + v)); g.stroke(); }
  for (const x of [-55, 62]) { g.beginPath(); g.moveTo(x, river(x) - RW - 86); g.lineTo(x, river(x) - RW); g.moveTo(x, river(x) + RW); g.lineTo(x, river(x) + RW + 84); g.stroke(); }
  g.setLineDash([]); g.lineJoin = g.lineCap = 'round';
  for (const l of lanes) { g.strokeStyle = '#c9c6bb'; g.lineWidth = 4.2; g.beginPath(); l.forEach(p => g.lineTo(...p)); g.stroke(); }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
}

export function buildTown() {
  const rnd = rng(41), pick = a => a[Math.floor(rnd() * a.length)];
  const group = new T.Group(), solid = new Solid(), buildings = [], trees = [], win = {}, cells = [];
  const U = [[-152, -109], [-102, -62], [-48, -10], [-3, 23], [30, 55], [69, 106], [113, 152]];
  const rows = [[11, 43, -1, ['old', 'old', 'old', 'place', 'old', 'new', 'new']], [51, 82, -1, ['old', 'old', 'old', 'old', 'old', 'gare', 'bosquet']],
    [11, 41, 1, ['parc', 'old', 'old', 'old', 'old', 'new', 'old']], [49, 78, 1, ['old', 'old', 'parc', 'parc', 'new', 'old', 'new']]];
  U.forEach(([u0, u1], i) => rows.forEach(([v0, v1, side, kinds]) => cells.push({ u0, u1, v0, v1, side, kind: kinds[i] })));
  const zOf = (u, v, sd) => river(u) + sd * (RW + v), along = u => -Math.atan(slope(u));
  const WALL = ['#efe3cc', '#e8d8bc', '#f4ecdc', '#dfcba9', '#ead0b8', '#f0dcc4', '#e3ddd0'], WALLN = ['#f1f0ec', '#dfe3e3', '#e9e1d4', '#cfd6d8'];
  const ROOF = ['#66727c', '#74808a', '#5b6771', '#7d858b', '#6c7480'];
  const V = new T.Vector3(), Q = new T.Quaternion(), Y = new T.Vector3(0, 1, 0), ONE = new T.Vector3(1, 1, 1);
  const mat4 = (x, y, z, rot) => new T.Matrix4().compose(V.set(x, y, z), Q.setFromAxisAngle(Y, rot), ONE);
  const shift = (m, x, y, z, ry = 0) => m.clone().multiply(new T.Matrix4().makeRotationY(ry)).multiply(new T.Matrix4().makeTranslation(x, y, z));
  const putWin = (kind, m, w, h) => (win[kind] ??= []).push(m.clone().scale(new T.Vector3(w, h, 1)));

  function building(x, z, w, d, rot, floors, kind) {
    if (Math.abs(x) > W / 2 - d / 2 || Math.abs(z) > D / 2 - 6) return;
    const y = Math.min(hill(x, z), hill(x + Math.sin(rot) * 5, z + Math.cos(rot) * 5)), h = floors * FL + .7, m = mat4(x, y, z, rot);
    const wall = kind === 'new' ? pick(WALLN) : pick(WALL), roof = pick(ROOF);
    const b = { x, y, z, w, d, h, rot, floors, kind, m, nx: Math.sin(rot), nz: Math.cos(rot) };
    solid.block(m, w, h + 5, d, wall, { ao: .74, y: -5 });
    if (kind === 'new') {
      solid.block(m, w + .3, .9, d + .3, '#c9cfd0', { y: h }); solid.block(m, w * .35, 2.2, d * .35, '#aeb7ba', { y: h + .9 });
      for (let f = 1; f < floors; f++) { solid.block(shift(m, 0, f * FL + .5, d / 2 + .75), w * .86, .22, 1.5, '#f7f6f2'); solid.block(shift(m, 0, f * FL + .7, d / 2 + 1.45), w * .86, .75, .08, '#aebcc3'); }
      b.top = h + 3;
    } else if (kind === 'house' || rnd() < .62) {
      const rh = d * (.3 + rnd() * .1); if (kind !== 'house') solid.block(m, w + .25, .4, d + .5, '#f3ead8', { y: h - .4 });
      solid.gable(m, w, rh, d, h, roof, wall); solid.block(shift(m, w * (rnd() < .5 ? -.34 : .34), h + rh * .45, d * .12), 1.5, rh * .75, .9, '#c6ab92'); b.top = h + rh;
    } else {
      solid.block(m, w + .25, .4, d + .5, '#f3ead8', { y: h - .4 });
      solid.block(m, w, 3.1, d, roof, { tw: w - .4, td: d - 3, y: h }); solid.block(m, w - .4, .9, d - 3, '#87929b', { tw: w - 2, td: .8, y: h + 3.1 });
      const n = Math.max(1, Math.floor(w / 4));
      for (const s of [0, 1]) for (let i = 0; i < n; i++) { const dm = shift(m, (i + .5 - n / 2) * w / n, h + .5, d / 2 - .85, s * Math.PI); solid.block(dm, 1.5, 1.9, 1.5, '#e9e2d4'); putWin('old0', shift(dm, 0, .95, .78), 2.2, 1.7); }
      b.top = h + 4;
    }
    const sh = Math.floor(rnd() * 3), n = Math.max(1, Math.floor((w - .8) / (kind === 'new' ? 3.6 : 3.1)));
    b.n = n; b.win = kind === 'new' ? 'new' : 'old' + sh;
    for (const s of [0, 1]) for (let f = 0; f < floors; f++) {
      const shop = !f && kind === 'old' && !s && rnd() < .6, k = shop ? Math.max(1, Math.round(w / 4.6)) : n;
      for (let i = 0; i < k; i++) { const wm = shift(m, (i + .5 - k / 2) * (w - .8) / k, f * FL + (shop ? 1.7 : 1.95), d / 2 + .06, s * Math.PI); shop ? putWin('shop' + sh, wm, 3.9, 3.1) : putWin(b.win, wm, 2.5, 2.05); }
    }
    if (kind === 'house') for (const s of [1, -1]) for (let f = 0; f < floors; f++) putWin(b.win, shift(m, 0, f * FL + 1.95, w / 2 + .06, s * Math.PI / 2), 2.5, 2.05);
    buildings.push(b);
  }
  const tree = (x, z, s = 1) => { if (Math.abs(x) < W / 2 - 3 && Math.abs(z) < D / 2 - 3) trees.push([x, hill(x, z), z, s * (.8 + rnd() * .5)]); };

  for (const { u0, u1, v0, v1, side, kind } of cells) {
    const um = (u0 + u1) / 2, vm = (v0 + v1) / 2;
    if (kind === 'old') {
      const dp = 10;
      for (const [v, out, quay] of [[v0 + dp / 2, -side, v0 === 11], [v1 - dp / 2, side, false]]) {
        const n = Math.max(2, Math.round((u1 - u0) / 11)), cuts = Array.from({ length: n }, () => .8 + rnd() * .45), tot = cuts.reduce((a, b) => a + b);
        let u = u0; for (const q of cuts) { const w = q / tot * (u1 - u0), c = u + w / 2; building(c, zOf(c, v, side), w * Math.hypot(1, slope(c)), dp, along(c) + (out > 0 ? 0 : Math.PI), (quay ? 4 : 3) + Math.floor(rnd() * (quay ? 2 : 3)), 'old'); u += w; }
      }
      for (const [u, rot] of [[u0 + dp / 2, -Math.PI / 2], [u1 - dp / 2, Math.PI / 2]]) building(u, zOf(u, vm, side), v1 - v0 - 2 * dp, dp, rot, 3 + Math.floor(rnd() * 3), 'old');
      for (let i = 0; i < (u1 - u0) / 9; i++) tree(u0 + 13 + rnd() * Math.max(1, u1 - u0 - 26), zOf(um, vm + (rnd() - .5) * 6, side), .8);
    } else if (kind === 'new') {
      const w = (u1 - u0 - 8) / 2;
      for (const i of [0, 1]) { const u = u0 + w / 2 + i * (w + 8), a = along(u); building(u, zOf(u, v0 + 6.5, side), w, 12, a + (side < 0 ? 0 : Math.PI), 6 + Math.floor(rnd() * 3), 'new'); building(u, zOf(u, v1 - 6, side), w, 11, a + (side < 0 ? Math.PI : 0), 4 + Math.floor(rnd() * 3), 'new'); for (const o of [-6, 0, 6]) tree(u + o, zOf(u, vm, side), .85); }
    } else if (kind === 'parc') {
      for (let i = 0; i < 34; i++) { const u = u0 + 3 + rnd() * (u1 - u0 - 6), v = v0 + 3 + rnd() * (v1 - v0 - 6); if (Math.hypot((u - um) / (u1 - u0), (v - vm) / (v1 - v0)) > .27) tree(u, zOf(u, v, side), 1.15); }
    } else if (kind === 'place') { // église et clocher
      const z = zOf(um, 28, side), a = along(um) + Math.PI / 2, st = '#e6d9bf', m = mat4(um + 2, 0, z, a), t = mat4(um - 11, 0, z, a);
      solid.block(m, 12, 12, 24, st, { ao: .78 }); solid.gable(shift(m, 0, 0, 0, Math.PI / 2), 24, 7.5, 12, 12, '#5f6d78', st);
      solid.block(t, 8.5, 29, 8.5, st, { ao: .78 }); solid.block(t, 9.3, .9, 9.3, '#f4ead5', { y: 20 }); solid.block(t, 9.3, 1, 9.3, '#f4ead5', { y: 28.6 }); solid.block(t, 8.2, 19, 8.2, '#586672', { tw: .1, td: .1, y: 29.6 });
      for (let r = 0; r < 4; r++) putWin('new', shift(t, 0, 24.6, 4.3, r * Math.PI / 2), 3, 4.5);
      for (const s of [1, -1]) for (let i = 0; i < 4; i++) putWin('new', shift(m, -8.5 + i * 5.6, 6.5, 6.06, s * Math.PI / 2), 1.8, 5.5);
      for (let i = 0; i < 5; i++) { tree(u0 + 2 + i * 5.4, zOf(um, v0 + 2, side), .8); tree(u0 + 2 + i * 5.4, zOf(um, v1 - 1, side), .8); }
    } else if (kind === 'gare') {
      const m = mat4(um, 0, zOf(um, v0 + 6, side), along(um));
      solid.block(m, 34, 8, 9, '#ecdfc6', { ao: .78 }); solid.gable(m, 34, 3.6, 9, 8, '#5f6d78', '#ecdfc6'); solid.block(m, 9, 12, 10, '#f3e8d2', { ao: .8 }); solid.block(m, 9, 4, 10, '#5f6d78', { tw: 2, td: 2, y: 12 });
      for (let i = -3; i <= 3; i++) if (i) putWin('new', shift(m, i * 4.5 + Math.sign(i) * 1.2, 3.8, 4.57), 2.6, 4.6);
      putWin('new', shift(m, 0, 7, 5.07), 4, 4);
      for (const [v, o] of [[22, -6], [27, 14]]) for (let i = 0; i < 4; i++) { const u = um + o + i * 11.6, t = mat4(u, .5, zOf(u, v0 + v, side), along(u)); solid.block(t, 11, 3.1, 2.7, v > 24 ? '#f4f4f1' : '#d9dfe2'); solid.block(t, 10, .9, 2.8, '#33414b', { y: 1.3 }); }
    } else for (let i = 0; i < 10; i++) tree(u0 + 2 + i * 4, zOf(u0 + i * 4, v0 + 3 + (i % 2) * 3, side), .85);
  }
  // maisons du coteau, en paliers
  const lanes = [[-82, 1], [-103, -1]].map(([z0, s]) => { const l = []; for (let x = -162; x <= 162; x += 6) l.push([x, z0 + s * 4 * Math.sin(x / 38)]); return l; });
  lanes.push([[-55, -58], [-52, -70], [-38, -84]], [[62, -64], [58, -74], [44, -82]], [[-38, -85], [-10, -92], [8, -103]], [[120, -80], [105, -92], [84, -105]]);
  for (const [z0, s, off] of [[-82, 1, -9], [-103, -1, -10]]) for (let x = -144; x < 150; x += 19 + rnd() * 7) {
    const z = z0 + s * 4 * Math.sin(x / 38) + off; building(x, z, 11 + rnd() * 3, 8.5, (rnd() - .5) * .3, 2, 'house');
    tree(x + 10, z + 1); tree(x + 9, z - 5, 1.2); tree(x - 4, z - 8, 1.1);
  }
  for (let i = 0; i < 90; i++) { const x = (rnd() - .5) * 308, z = -121 + rnd() * 44; if (buildings.every(b => Math.hypot(b.x - x, b.z - z) > 10) && lanes.every(l => l.every(p => Math.hypot(p[0] - x, p[1] - z) > 5))) tree(x, z, .9 + rnd() * .5); }
  for (const sd of [1, -1]) for (let x = -150; x < 152; x += 10.5) if (Math.abs(x + 55) > 9 && Math.abs(x - 62) > 9) tree(x, zOf(x, 3, sd), .78);

  /* sol, murs de quai, tranche de la maquette */
  const gmat = new T.MeshStandardMaterial({ map: groundTexture(cells, lanes), roughness: 1 });
  const stone = new T.Color('#cdbfa5'), dark = new T.Color('#9c927f'), soil = new T.Color('#c8a987'), soil2 = new T.Color('#8d6a52'), vv = (x, y, z) => new T.Vector3(x, y, z);
  const wall = (a, b, lo, hi) => solid.quad(vv(a[0], a[2], a[1]), vv(b[0], b[2], b[1]), vv(b[0], b[3], b[1]), vv(a[0], a[3], a[1]), lo, hi);
  for (const sd of [-1, 1]) {
    const nx = 80, nz = 36, p = [], uv = [], ix = [];
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) { const x = -W / 2 + W * i / nx, a = river(x) + sd * RW, z = a + (sd * D / 2 - a) * j / nz; p.push(x, hill(x, z), z); uv.push(.5 + x / W, .5 - z / D); }
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const a = i * (nz + 1) + j, b = a + nz + 1; sd > 0 ? ix.push(a, a + 1, b, b, a + 1, b + 1) : ix.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
    const o = new T.Mesh(g, gmat); o.receiveShadow = o.castShadow = true; group.add(o);
    for (let i = 0; i < nx; i++) {
      const x0 = -W / 2 + W * i / nx, x1 = x0 + W / nx, A = [x0, river(x0) + sd * RW, WATER - 1, 0], B = [x1, river(x1) + sd * RW, WATER - 1, 0];
      sd < 0 ? wall(A, B, dark, stone) : wall(B, A, dark, stone);
      const r0 = [x0, river(x0) + sd * (RW + .25), 0, .9], r1 = [x1, river(x1) + sd * (RW + .25), 0, .9]; wall(r0, r1, stone); wall(r1, r0, stone);
      const e = sd * D / 2, E0 = [x0, e, BASE, hill(x0, e)], E1 = [x1, e, BASE, hill(x1, e)]; sd > 0 ? wall(E0, E1, soil2, soil) : wall(E1, E0, soil2, soil);
    }
    for (const X of [-W / 2, W / 2]) for (let j = 0; j < nz; j++) { const a = river(X) + sd * RW, z0 = a + (sd * D / 2 - a) * j / nz, z1 = a + (sd * D / 2 - a) * (j + 1) / nz, P = [X, z0, BASE, hill(X, z0)], R = [X, z1, BASE, hill(X, z1)]; (X > 0) === (sd > 0) ? wall(R, P, soil2, soil) : wall(P, R, soil2, soil); }
  }
  for (const X of [-W / 2, W / 2]) { const a = river(X) - RW, b = river(X) + RW, lo = new T.Color('#35718a'), hi = new T.Color('#69a9bd'), P = [X, a, BASE, WATER], R = [X, b, BASE, WATER]; X > 0 ? wall(R, P, lo, hi) : wall(P, R, lo, hi); }
  const ws = new T.PlaneGeometry(W, 64, 80, 1); ws.rotateX(-Math.PI / 2); { const p = ws.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, river(p.getX(i)) + Math.sign(p.getZ(i)) * RW); }
  const water = new T.Mesh(ws, new T.MeshStandardMaterial({ color: '#5fa3ba', roughness: .25, metalness: .1 })); water.position.y = WATER; water.receiveShadow = true; group.add(water);

  /* ponts */
  const stoneMat = new T.MeshStandardMaterial({ color: '#e2d3b6', roughness: .95 });
  for (const x of [-55, 62]) {
    const L = RW * 2 + 3, lo = WATER - 1.5, s = new T.Shape([[-L / 2, lo], [L / 2, lo], [L / 2, 1], [-L / 2, 1]].map(p => new T.Vector2(...p)));
    for (let i = -1; i <= 1; i++) { const h = new T.Path(); h.moveTo(i * 9.4 + 3.6, lo + .05); h.absarc(i * 9.4, WATER - .6, 3.6, 0, Math.PI); h.lineTo(i * 9.4 - 3.6, lo + .05); h.closePath(); s.holes.push(h); }
    const g = new T.ExtrudeGeometry(s, { depth: 10, bevelEnabled: false }); g.translate(0, 0, -5); g.rotateY(Math.PI / 2);
    const o = new T.Mesh(g, stoneMat); o.position.set(x, 0, river(x)); o.castShadow = o.receiveShadow = true; group.add(o);
    solid.block(mat4(x, .95, river(x), 0), 7.4, .12, L + 2, '#aeb4b6'); for (const e of [-4.7, 4.7]) solid.block(mat4(x + e, 1, river(x), 0), .5, .9, L, '#efe2c8');
  }
  /* péniches et voitures */
  for (const [x, o, c] of [[-118, 5, '#2f4858'], [-12, -6, '#3f5d50'], [24, 6, '#31584c'], [116, -5, '#2f4858']]) { const m = mat4(x, WATER, river(x) + o, along(x)); solid.block(m, 19, 1.7, 4.6, c, { tw: 20, td: 5 }); solid.block(m, 12, 1.5, 3.5, '#f0ead9', { y: 1.7 }); }
  for (let i = 0; i < 80; i++) { const sd = rnd() < .5 ? -1 : 1, u = -150 + rnd() * 300, v = pick([6.7, 9.3, 45.6, 48.4]), c = pick(['#f4f4f2', '#39444d', '#a9b2b7', '#7a8f9e', '#d8c8a6']); if ((sd > 0 && v > 40) || Math.abs(u + 55) < 8 || Math.abs(u - 62) < 8) continue; const m = mat4(u, .1, zOf(u, v, sd), along(u)); solid.block(m, 4.1, .9, 1.8, c, { y: .25 }); solid.block(m, 2.5, .7, 1.6, '#34424c', { tw: 1.8, td: 1.4, y: 1.15 }); }

  const solids = solid.mesh(new T.MeshStandardMaterial({ vertexColors: true, roughness: .92 })); group.add(solids);

  /* fenêtres instanciées ; une sur trois s'allume le soir */
  const plane = new T.PlaneGeometry(1, 1), lit = [];
  const mats = { old0: windowMaterials('old', '#7f97a3'), old1: windowMaterials('old', '#8ea088'), old2: windowMaterials('old', '#b9a78c'), new: windowMaterials('new'), shop0: windowMaterials('shop', '#2f4b57'), shop1: windowMaterials('shop', '#4d5f45'), shop2: windowMaterials('shop', '#6d4a3a') };
  for (const k in win) {
    const parts = [[], []]; for (const m of win[k]) parts[rnd() < .36 ? 1 : 0].push(m);
    parts.forEach((l, i) => { const o = new T.InstancedMesh(plane, mats[k][i], l.length); l.forEach((m, j) => o.setMatrixAt(j, m)); o.receiveShadow = true; o.frustumCulled = false; group.add(o); });
    lit.push(mats[k][1]);
  }

  /* arbres */
  const leaf = new T.IcosahedronGeometry(1, 1), lp = leaf.attributes.position, seen = {};
  for (let i = 0; i < lp.count; i++) { const k = [lp.getX(i), lp.getY(i), lp.getZ(i)].map(v => (v + 0).toFixed(1).replace('-0.0', '0.0')).join(), f = seen[k] ??= .86 + rnd() * .26; lp.setXYZ(i, lp.getX(i) * f, lp.getY(i) * f, lp.getZ(i) * f); }
  const crown = new T.InstancedMesh(leaf, new T.MeshStandardMaterial({ roughness: 1, flatShading: true }), trees.length), trunk = new T.InstancedMesh(new T.CylinderGeometry(.22, .3, 1, 5), new T.MeshStandardMaterial({ color: '#7b6350' }), trees.length);
  const greens = ['#5f8a4c', '#6f9a55', '#4f7a48', '#86a75c', '#5a8558'].map(c => new T.Color(c)), M = new T.Matrix4();
  trees.forEach(([x, y, z, s], i) => { Q.setFromAxisAngle(Y, rnd() * 6); crown.setMatrixAt(i, M.compose(V.set(x, y + 4.3 * s, z), Q, new T.Vector3(2.5 * s, 3.1 * s, 2.5 * s))); crown.setColorAt(i, pick(greens)); trunk.setMatrixAt(i, M.compose(V.set(x, y + s, z), Q, new T.Vector3(s, 3 * s, s))); });
  crown.castShadow = crown.receiveShadow = trunk.castShadow = true; crown.frustumCulled = trunk.frustumCulled = false; group.add(crown, trunk);

  /* annonces : chaque bien est accroché à un vrai étage de la maquette */
  const DIR = { S: [0, 1], N: [0, -1], E: [1, 0], O: [-1, 0] }, used = new Set(), homes = {};
  for (const l of LISTINGS) {
    const [dx, dz] = DIR[l.face], house = l.type === 'Maison'; let b, score = 1e9;
    for (const c of buildings) { if (used.has(c) || (c.kind === 'house') !== house || c.nx * dx + c.nz * dz < .85 || c.floors < (house ? 2 : l.floor + 1)) continue; const s = Math.hypot(c.x - l.at[0], c.z - l.at[1]); if (s < score) { score = s; b = c; } }
    used.add(b); const half = l.part && !house, w = (half ? b.w / 2 : b.w) + .5, off = half ? l.part * b.w / 4 : 0;
    const y0 = house ? 0 : l.floor * FL + .42, h = house ? b.h - .1 : FL, g = new T.Group(); g.matrixAutoUpdate = false; g.matrix.copy(b.m);
    const mat = new T.MeshStandardMaterial({ color: COL[l.deal], roughness: .7, emissive: COL[l.deal], emissiveIntensity: .12 });
    const box = new T.Mesh(new T.BoxGeometry(w, h, b.d + .6), mat); box.position.set(off, y0 + h / 2, 0); box.castShadow = box.receiveShadow = true; box.userData.id = l.id; g.add(box);
    for (const s of [0, 1]) for (let f = house ? 0 : l.floor; f <= (house ? 1 : l.floor); f++) for (let i = 0; i < b.n; i++) { const x = (i + .5 - b.n / 2) * (b.w - .8) / b.n; if (Math.abs(x - off) > w / 2 - 1) continue; const p = new T.Mesh(plane, mats[b.win][1]); p.scale.set(2.5, 2.05, 1); p.position.set(x, f * FL + 1.95, (b.d / 2 + .36) * (s ? -1 : 1)); p.rotation.y = s * Math.PI; g.add(p); }
    group.add(g);
    const at = (x, y, z) => new T.Vector3(x, y, z).applyMatrix4(b.m);
    homes[l.id] = { b, g, mat, n: new T.Vector3(b.nx, 0, b.nz), at, off, floorY: (house ? FL : l.floor * FL) + .5, front: at(off, house ? b.h / 2 : y0 + h / 2, b.d / 2), top: at(off, b.top + 1.5, 0), score };
  }
  return { group, solids, crown, lit, homes };
}

/* Pièce vue de l'intérieur, posée derrière la vraie façade */
export function buildRoom() {
  const g = new T.Group(), w = 6, h = 2.75, d = 4.6, basic = o => new T.MeshBasicMaterial(o);
  const wall = basic({ color: '#e7e2d8' }), white = basic({ color: '#fbf9f4' }), shade = basic({ color: '#d2cbbf' }), rail = basic({ color: '#34424c' });
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d', LU);
  for (let i = 0; i < 8; i++) for (let j = -1; j < 2; j++) { x.fillStyle = ['#b98d5f', '#c2976a', '#ae8256', '#c79e72'][(i * 3 + j + 4) % 4]; x.fillRect(i * 32, j * 128 + (i % 2) * 64, 31, 127); }
  const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; tx.wrapS = tx.wrapT = T.RepeatWrapping; tx.repeat.set(3, 2); tx.anisotropy = 8; const floor = basic({ map: tx });
  const box = (m, sx, sy, sz, px, py, pz) => { const o = new T.Mesh(new T.BoxGeometry(sx, sy, sz), m); o.position.set(px, py, pz); g.add(o); };
  box(floor, w, .05, d, 0, 0, -d / 2); box(white, w, .05, d, 0, h, -d / 2); box(shade, .05, h, d, -w / 2, h / 2, -d / 2); box(wall, .05, h, d, w / 2, h / 2, -d / 2);
  const ow = 3.9, y0 = .1, y1 = 2.42, ym = (y0 + y1) / 2; // une large baie en trois vantaux
  box(shade, w, h - y1, .3, 0, (h + y1) / 2, -.1); box(shade, w, y0, .3, 0, y0 / 2, -.1);
  for (const s of [-1, 1]) { box(shade, (w - ow) / 2, h, .3, s * (w + ow) / 4, h / 2, -.1); box(white, .06, y1 - y0, .36, s * (ow / 2 - .03), ym, -.1); box(white, .06, y1 - y0, .06, s * ow / 6, ym, -.1); }
  box(white, ow, .06, .36, 0, y1 - .03, -.1); box(white, ow, .06, .36, 0, y0 + .03, -.1);
  for (const s of [-1, 1]) box(white, .03, .1, d, s * (w / 2 - .04), .08, -d / 2);
  box(rail, ow, .045, .045, 0, 1, .2); for (let i = 0; i < 31; i++) box(rail, .016, .88, .016, -ow / 2 + .06 + i * (ow - .12) / 30, .56, .2);
  g.visible = false; g.userData.mats = [wall, white, shade, floor].map(m => [m, m.color.clone()]); return g;
}
