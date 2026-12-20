// Vérifie la page Caudéran / Le Bouscat dans Chrome ou Edge, sur ordinateur et téléphone. Captures dans .essais/cauderan/
// node tools/essai-cauderan.mjs [cauderan|bouscat]
import { chromium } from 'playwright-core';
import { mkdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const TOUT = { cauderan: JSON.parse(readFileSync('donnees/biens.json', 'utf8')), bouscat: JSON.parse(readFileSync('donnees/biens-bouscat.json', 'utf8')) }, OUT = '.essais/cauderan/'; mkdirSync(OUT, { recursive: true });
const erreurs = [];
let b; for (const channel of ['chrome', 'msedge']) try { b = await chromium.launch({ channel, args: ['--ignore-gpu-blocklist', '--use-angle=d3d11'] }); break; } catch {}
let echec = 0; const ok = (n, c, x = '') => { if (!c) echec++; console.log(c ? 'OK  ' : 'FAIL', n, x); };
async function run(zone, ecran, opt) {
  const tag = zone + '-' + ecran, BIENS = TOUT[zone], vus = BIENS.filter(b => b.bat !== null && b.etage !== null), maison = BIENS.find(b => b.sur === 'approche'), defaut = BIENS.find(b => b.sur === 'defaut');
  const c = await b.newContext(opt), p = await c.newPage(); p.on('pageerror', e => erreurs.push(tag + ' ' + e.message)); p.on('console', m => m.type() === 'error' && erreurs.push(tag + ' ' + m.text()));
  const still = () => p.waitForFunction(() => !('moving' in document.querySelector('#maquette').dataset) && document.getAnimations().every(a => a.playState !== 'running')), S = n => p.screenshot({ path: `${OUT}${tag}-${n}.png` });
  const t0 = Date.now(); await p.goto(pathToFileURL('cauderan.html').href + '?zone=' + zone); await p.waitForSelector('.has-3d'); console.log(tag, 'carte prête en', Date.now() - t0, 'ms'); await still(); await S('0-carte');
  ok(tag + ' tous les biens listés', await p.locator('#biens li').count() === BIENS.length); ok(tag + ' étiquettes = biens placés', await p.locator('#prix button').count() === BIENS.filter(x => x.sur !== 'defaut').length);
  const noms = await p.$$eval('#reperes div:not([hidden])', l => l.map(e => e.textContent)); ok(tag + ' repères visibles', noms.length >= 4 && (ecran === 'tel' || noms.some(n => /Église Saint|Mairie/.test(n))) && noms.some(n => /^Avenue/.test(n)), noms.join(' | ')); ok(tag + ' carte de situation', await p.locator('.situation svg:visible').count() === 1);
  const ouvrir = async id => { await p.click(`#biens [data-id="${id}"]`); await still(); }, retour = async () => { await p.keyboard.press('Escape'); await still(); };
  for (const [i, l] of vus.entries()) {
    await ouvrir(l.id); await S(`1-${i}-dehors`); await p.click('#entrer'); await p.waitForSelector('.indoors'); await still(); await S(`1-${i}-fenetre`);
    if (await p.locator('#cote').isVisible()) { await p.click('#cote'); await still(); await S(`1-${i}-fenetre2`); }
    ok(`${tag} ${l.prix} soleil`, /\d/.test(await p.textContent('#soleil')), await p.textContent('#soleil')); await retour(); ok(`${tag} ${l.prix} ressort`, !(await p.evaluate(() => document.body.classList.contains('indoors')))); await retour();
  }
  if (maison) { await ouvrir(maison.id); await S('2-approche'); ok(tag + ' pas de vue si approximatif', !(await p.locator('#entrer').count())); await retour(); }
  if (defaut) { await ouvrir(defaut.id); ok(tag + ' pas de vue sans position', !(await p.locator('#entrer').count())); ok(tag + ' texte échappé', !(await p.locator('#fiche script, #fiche iframe').count())); await retour(); }
  await p.locator('#filtres [value=location]').check(); await still(); ok(tag + ' filtre louer', await p.locator('#biens li').count() === BIENS.filter(x => x.deal === 'location').length);
  if (BIENS.length) { await p.click('#raz'); await p.selectOption('[name=dpe]', 'C'); ok(tag + ' filtre DPE', await p.locator('#biens li').count() === BIENS.filter(x => x.dpe && x.dpe <= 'C').length); await p.click('#raz'); }
  await p.locator('#heure').fill('21'); await still(); await S('3-soir'); ok(tag + ' sans débordement', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const autre = zone === 'bouscat' ? 'cauderan' : 'bouscat'; await p.click(`.zones [data-zone=${autre}]`); await p.waitForSelector('.has-3d'); ok(tag + ' change de zone', await p.getAttribute(`.zones [data-zone=${autre}]`, 'aria-current') === 'page' && await p.locator('#biens li').count() === TOUT[autre].filter(x => x.deal === 'location' || BIENS.length).length); await c.close();
}
const T = [['pc', { viewport: { width: 1440, height: 900 } }], ['tel', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }]];
for (const z of process.argv[2] ? [process.argv[2]] : Object.keys(TOUT)) await Promise.all(T.map(([t, o]) => run(z, t, o).catch(e => { echec++; console.log('FAIL', z, t, e.message.slice(0, 500)); })));
console.log('erreurs :', [...new Set(erreurs)]); await b.close(); process.exitCode = echec || erreurs.length ? 1 : 0;
