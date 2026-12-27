// Prépare la version en ligne dans public/. Aucune annonce n'y est incluse : les pages les demandent à /api.
//   site/        l'accueil et la page de la carte        metropole/   le code de la carte 3D
//   assets/, src/cauderan.js : l'ancienne carte, gardée à /cauderan.html
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';
const LOCAL = process.argv.includes('--annonces-locales'); // essais sur cet ordinateur seulement : ajoute les annonces relevées de site/ville
rmSync('public', { recursive: true, force: true }); mkdirSync('public');
cpSync('assets', 'public/assets', { recursive: true, filter: f => !/\.bundle\.js$/.test(f) }); cpSync('cauderan.html', 'public/cauderan.html');

// Le nouveau site. Les outils et les données de préparation ne sont pas servis, ni les annonces relevées.
const PREPARATION = /^site\/(?:[^/]+\.(?:mjs|cjs)|(?:bouscat|cauderan|planete)\.json|peindre\.js)$/, ANNONCES = /^site\/ville\/(?:annonces(?:\.json|\/|$)|places\.json$)/;
cpSync('site', 'public', { recursive: true, filter: f => { f = f.replaceAll('\\', '/'); return !PREPARATION.test(f) && (LOCAL || !ANNONCES.test(f)); } });
for (const [f, vide] of [['annonces.json', { biens: [] }], ['places.json', { places: {}, pres: {} }]]) if (!existsSync(`public/ville/${f}`)) writeFileSync(`public/ville/${f}`, JSON.stringify(vide));

const commun = { bundle: true, minify: true, format: 'iife', logLevel: 'error' };
await Promise.all([['src', 'carte-metropole', 'ouvrier'], ['src-essai', 'carte-essai', 'ouvrier-essai']].flatMap(([d, carte, ouvrier]) => [
  build({ ...commun, entryPoints: [`metropole/${d}/carte.js`], outfile: `public/${carte}.js` }),
  build({ ...commun, entryPoints: [`metropole/${d}/ouvrier.js`], outfile: `public/ville/${ouvrier}.js` })]));

// L'ancienne carte
const VIDE = { 'biens.json': [], 'offres.json': { offres: [], liens: {}, finis: {}, fusions: {}, ecartes: [], suspects: {} } };
await build({ ...commun, entryPoints: ['src/cauderan.js'], outdir: 'public/assets', entryNames: '[name].bundle', define: { EN_LIGNE: 'true' }, plugins: [{ name: 'sans-annonces', setup(b) { b.onResolve({ filter: /donnees\// }, a => ({ path: a.path.split('/').at(-1), namespace: 'vide' })); b.onLoad({ filter: /.*/, namespace: 'vide' }, a => ({ contents: JSON.stringify(VIDE[a.path]), loader: 'json' })); } }] });
writeFileSync('public/robots.txt', 'User-agent: *\nDisallow: /\n'); console.log('Version en ligne prête dans public/');
