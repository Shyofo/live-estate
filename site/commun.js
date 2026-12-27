/* Ce que partagent la planète (planete.js) et l'outil qui peint ses sols (peindre.js). */
import * as T from './vendor/three.module.min.js';

export const C = {
  eau: '#6db7e8', fond: '#5aa8dd', rive: '#f2e6c6', herbe: '#b9d98a', herbe2: '#a9cf79', parc: '#93c365', bois: '#7db255', rue: '#f7efe0', quai: '#fbf5e9', piscine: '#4fc3e8', pave: '#ebe1cb', pave2: '#e3d7bd', place: '#f8f1e2', miroir: '#b5e2f6', ardoise: '#6f8796', ardoise2: '#93a8b4', pierre: '#f7e6c4', pierre2: '#ecd5aa', brique: '#d99b78', or: '#e2b04e', or2: '#f1d28c', argent: '#d3dce0', lion: '#2f7fe0', lion2: '#1f64bd', baie: '#7d95a3',
  murs: ['#fff8ea', '#fbeed8', '#fffdf7', '#f6e6cd', '#fdf3e3'], tuiles: ['#e08a5f', '#d97b52', '#e89a70', '#cf7049'], plats: ['#eceae3', '#e0ded6', '#f4f1ea'], vitre: '#8fb0c4',
  vente: '#e23d12', venteToit: '#c22f0b', location: '#2f5be0', locationToit: '#2347bd', arbres: ['#6fae4b', '#82bd5a', '#5f9f45', '#93c968'], tronc: '#a07f5f'
};
export const H = 140, RAYON = 2 * H / (Math.PI / 2), M = 1 / RAYON, EXAG = 1.55;
/* Un hasard toujours identique : on peut reprendre le tirage là où il en était. */
let graine = 9; export const tirage = v => v === undefined ? graine : graine = v;
export const R = () => { graine = graine + 0x6D2B79F5 | 0; let t = Math.imul(graine ^ graine >>> 15, 1 | graine); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/* Repères des six faces : u = est, v = sud, n = dehors (n = v × u). La dernière est tournée pour que la Cité du Vin dépasse derrière le centre à l'ouverture. */
export const FACES = [[[1, 0, 0], [0, 0, 1]], [[0, 0, -1], [0, -1, 0]], [[0, 0, 1], [0, -1, 0]], [[1, 0, 0], [0, -1, 0]], [[-1, 0, 0], [0, -1, 0]], [[-1, 0, 0], [0, 0, 1]]]
  .map(([u, v]) => { u = new T.Vector3(...u); v = new T.Vector3(...v); return { u, v, n: v.clone().cross(u) }; });
export function P(f, x, z, h = 0, o = new T.Vector3()) {
  const a = Math.tan(x / H * Math.PI / 4), b = Math.tan(z / H * Math.PI / 4), F = FACES[f];
  return o.copy(F.n).addScaledVector(F.u, a).addScaledVector(F.v, b).normalize().multiplyScalar(1 + h * EXAG * M);
}
