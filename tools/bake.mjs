// Rend les images fixes du site depuis la maquette 3D et mesure l'ensoleillement.
// node tools/bake.mjs            tout
// node tools/bake.mjs essai      quelques vues d'essai dans .essais/essai
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
const only = process.argv[2], out = only === 'essai' ? '.essais/essai/' : 'assets/img/'; mkdirSync(out, { recursive: true });
const { outputFiles } = await build({ entryPoints: ['tools/bake-page.js'], bundle: true, write: false, format: 'iife' });
let browser; for (const channel of ['chrome', 'msedge']) try { browser = await chromium.launch({ channel, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] }); break; } catch {}
if (!browser) throw Error('Chrome ou Edge est nécessaire.');
const page = await browser.newPage(); page.on('pageerror', e => console.error('PAGE', e.message)); page.on('console', m => m.type() === 'error' && console.error(m.text()));
await page.setContent('<canvas id=c></canvas>'); await page.addScriptTag({ content: outputFiles[0].text });
const jobs = await page.evaluate(k => window.jobs(k), only);
for (const j of jobs) { const d = await page.evaluate(n => window.shoot(n), j); writeFileSync(out + j + '.webp', Buffer.from(d.split(',')[1], 'base64')); }
if (only !== 'essai') writeFileSync('src/mesures.js', '// Généré par tools/bake.mjs\nexport default ' + JSON.stringify(await page.evaluate(() => window.measures())) + ';\n');
console.log(jobs.length + ' images'); await browser.close();
