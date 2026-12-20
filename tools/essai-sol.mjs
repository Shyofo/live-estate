// Cherche un sol noir : ouvre plusieurs fois les cartes, deux à la fois, et mesure la part de pixels noirs.
// node tools/essai-sol.mjs [tours] [page.html]
import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
const N = +process.argv[2] || 6, PAGE = process.argv[3] || 'cauderan.html', b = await chromium.launch({ channel: 'chrome', args: ['--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const lecteur = await b.newPage(), noirs = { pc: 0, tel: 0 };
const noir = png => lecteur.evaluate(async s => { const i = await createImageBitmap(await (await fetch('data:image/png;base64,' + s)).blob()), c = new OffscreenCanvas(i.width, i.height), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, i.width, i.height).data; let n = 0; for (let k = 0; k < d.length; k += 4) if (d[k] + d[k + 1] + d[k + 2] < 45) n++; return n / (d.length / 4); }, png.toString('base64'));
for (let i = 0; i < N; i++) await Promise.all([['pc', { viewport: { width: 1440, height: 900 } }], ['tel', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }]].map(async ([t, o]) => {
  const c = await b.newContext(o), p = await c.newPage(); await p.goto(pathToFileURL(PAGE).href); await p.waitForSelector('.has-3d, #prix button', { timeout: 60000 }); await p.waitForFunction(() => !['moving', 'brouillon'].some(k => k in document.querySelector('#maquette').dataset));
  const part = await noir(await p.locator('#maquette').screenshot()); if (part > .05) noirs[t]++; console.log(i, t, (part * 100).toFixed(1) + ' % noir'); await c.close();
}));
console.log('sols noirs :', noirs, 'sur', N, 'tours'); await b.close(); process.exitCode = noirs.pc + noirs.tel ? 1 : 0;
