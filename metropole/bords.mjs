// Ajoute à chaque morceau les bâtiments voisins qui touchent son bord (contour et hauteur seulement) : façades, arbres et trottoirs restent justes d'un morceau à l'autre. node bords.mjs <ville>
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
const D = process.argv[2] + '/m/', T = 500, M = 8, bords = new Map(), F = readdirSync(D).filter(f => f.endsWith('.json')), cles = new Set(F.map(f => f.slice(0, -5)));
for (const f of F) { const k = f.slice(0, -5); for (const { p, h } of JSON.parse(readFileSync(D + f)).batiments) { const X = p.map(q => q[0]), Z = p.map(q => q[1]);
  for (let i = Math.floor((Math.min(...X) - M) / T); i <= Math.floor((Math.max(...X) + M) / T); i++) for (let j = Math.floor((Math.min(...Z) - M) / T); j <= Math.floor((Math.max(...Z) + M) / T); j++) { const c = i + '_' + j; if (c !== k && cles.has(c)) (bords.get(c) ?? bords.set(c, []).get(c)).push({ p, h }); } } }
let n = 0; for (const f of F) { const t = JSON.parse(readFileSync(D + f)); t.bords = bords.get(f.slice(0, -5)) || []; n += t.bords.length; writeFileSync(D + f, JSON.stringify(t)); }
console.log({ morceaux: F.length, bords: n });
