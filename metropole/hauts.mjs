// Volumes simples des grands immeubles, pour la vue de loin. node hauts.mjs <ville>
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'; import { aire } from './src/geo.mjs';
const D = process.argv[2] + '/', C = ['#f1f0ec', '#e6e4dc', '#e9e1d4', '#dde1e0'], out = []; for (const f of readdirSync(D + 'm')) { const k = f.slice(0, -5); for (const b of JSON.parse(readFileSync(D + 'm/' + f)).batiments) if (b.h >= 19 && Math.abs(aire(b.p)) > 90) out.push([k, Math.round(b.h), C[out.length % 4], ...b.p.flat().map(Math.round)]); }
writeFileSync(D + 'hauts.json', JSON.stringify(out)); console.log(out.length, 'grands immeubles');
