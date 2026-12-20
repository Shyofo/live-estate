// Prépare la version en ligne dans public/. Aucune annonce n'y est incluse : la page les demande à /api/biens.
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';
rmSync('public', { recursive: true, force: true }); mkdirSync('public'); cpSync('assets', 'public/assets', { recursive: true, filter: f => !/\.bundle\.js$/.test(f) }); for (const f of ['index', 'carte', 'cauderan']) cpSync(f + '.html', `public/${f}.html`);
const VIDE = { 'biens.json': [], 'offres.json': { offres: [], liens: {}, finis: {}, fusions: {}, ecartes: [], suspects: {} } };
await build({ entryPoints: ['home', 'carte', 'cauderan'].map(f => `src/${f}.js`), bundle: true, minify: true, format: 'iife', outdir: 'public/assets', entryNames: '[name].bundle', define: { EN_LIGNE: 'true' }, logLevel: 'error', plugins: [{ name: 'sans-annonces', setup(b) { b.onResolve({ filter: /donnees\// }, a => ({ path: a.path.split('/').at(-1), namespace: 'vide' })); b.onLoad({ filter: /.*/, namespace: 'vide' }, a => ({ contents: JSON.stringify(VIDE[a.path]), loader: 'json' })); } }] });
writeFileSync('public/robots.txt', 'User-agent: *\nDisallow: /\n'); console.log('Version en ligne prête dans public/');
