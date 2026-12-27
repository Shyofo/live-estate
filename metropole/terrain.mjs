// Terrain de Bordeaux Métropole : télécharge les données publiques par cases de 2 km (node terrain.mjs <dossier de cache>). Reprend où il s'est arrêté.
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs'; import { gzipSync, gunzipSync } from 'node:zlib';
export const LAT = 44.8599, LON = -0.6067, KX = 111320 * Math.cos(LAT * Math.PI / 180), KZ = 111132, PAS = 2000; // même origine que la carte actuelle : ses positions restent valables
export const CACHE = process.argv[2], loc = ([lon, lat]) => [(lon - LON) * KX, -(lat - LAT) * KZ];
export const lire = f => JSON.parse(gunzipSync(readFileSync(`${CACHE}/${f}.gz`))), a = f => existsSync(`${CACHE}/${f}.gz`), ecrire = (f, v) => { writeFileSync(`${CACHE}/${f}.tmp`, gzipSync(JSON.stringify(v))); renameSync(`${CACHE}/${f}.tmp`, `${CACHE}/${f}.gz`); };
export const dedans = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
const dodo = ms => new Promise(r => setTimeout(r, ms));
async function wfs(couche, bb) {
  const tout = new Map(); for (let debut = 0; ; debut += 5000) {
    const q = new URLSearchParams({ SERVICE: 'WFS', VERSION: '2.0.0', REQUEST: 'GetFeature', TYPENAMES: 'BDTOPO_V3:' + couche, OUTPUTFORMAT: 'application/json', SRSNAME: 'EPSG:4326', COUNT: 5000, STARTINDEX: debut, SORTBY: 'cleabs', BBOX: bb + ',urn:ogc:def:crs:EPSG::4326' }); let d;
    for (let k = 1; ; k++) try { const r = await fetch('https://data.geopf.fr/wfs/ows?' + q, { signal: AbortSignal.timeout(90000) }); if (!r.ok) throw Error(couche + ' ' + r.status); d = await r.json(); break; } catch (e) { if (k === 5) throw e; await dodo(k * 3000); }
    for (const f of d.features) tout.set(f.id, f); if (debut + 5000 < d.numberMatched) continue; if (tout.size !== d.numberMatched) throw Error(`${couche} incomplet`); return [...tout.values()];
  }
}
const GARDE = { batiment: ['hauteur', 'nombre_d_etages', 'nombre_de_logements', 'usage_1', 'materiaux_de_la_toiture', 'construction_legere'], troncon_de_route: ['largeur_de_chaussee', 'importance', 'nom_collaboratif_gauche', 'position_par_rapport_au_sol', 'nature'], zone_de_vegetation: ['nature'], surface_hydrographique: ['nature'], troncon_de_voie_ferree: ['nature', 'position_par_rapport_au_sol'], zone_d_activite_ou_d_interet: ['toponyme', 'nature'], zone_d_habitation: ['toponyme', 'nature', 'importance'] };
export const communes = () => lire('communes').map(c => ({ n: c.nom, code: c.code, p: (c.contour.type === 'MultiPolygon' ? c.contour.coordinates : [c.contour.coordinates]).map(q => q[0].map(loc)) }));
export function cases() { // cases de 2 km touchant une des communes
  const C = communes(), out = []; for (let i = -14; i < 14; i++) for (let j = -14; j < 14; j++) { let ok = C.some(c => c.p.some(p => p.some(([x, z]) => Math.floor(x / PAS) === i && Math.floor(z / PAS) === j))); for (let u = 0; !ok && u <= 4; u++) for (let v = 0; v <= 4; v++) if (C.some(c => c.p.some(p => dedans((i + u / 4) * PAS, (j + v / 4) * PAS, p)))) { ok = true; break; } if (ok) out.push([i, j]); } return out;
}
if (process.argv[1].endsWith('terrain.mjs')) {
  mkdirSync(CACHE, { recursive: true });
  if (!a('communes')) ecrire('communes', await (await fetch('https://geo.api.gouv.fr/epcis/243300316/communes?fields=nom,code,contour')).json());
  const bb = (i, j) => [LAT - (j + 1) * PAS / KZ, LON + i * PAS / KX, LAT - j * PAS / KZ, LON + (i + 1) * PAS / KX].map(v => v.toFixed(6)).join(','), file = cases().flatMap(([i, j]) => Object.keys(GARDE).map(c => [c, i, j])).filter(([c, i, j]) => !a(`${c}_${i}_${j}`)); let n = 0; const T = Date.now(); console.log(cases().length + ' cases, ' + file.length + ' relevés');
  await Promise.all(Array.from({ length: 5 }, async () => { while (file.length) { const [c, i, j] = file.shift(); ecrire(`${c}_${i}_${j}`, (await wfs(c, bb(i, j))).map(f => ({ id: f.id, g: f.geometry, q: Object.fromEntries(GARDE[c].map(k => [k, f.properties[k]])) }))); if (++n % 100 === 0) console.log(n + ' faits, reste ' + file.length + ', ' + Math.round((Date.now() - T) / 1000) + ' s'); } }));
  console.log('terminé en ' + Math.round((Date.now() - T) / 1000) + ' s');
}
