// Vérifie la page Caudéran / Le Bouscat dans Chrome ou Edge, sur ordinateur et téléphone. Captures dans .essais/cauderan/
// node tools/essai-cauderan.mjs [pc|tel]
import { chromium } from 'playwright-core';
import { mkdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { reunir } from '../src/offres.js';
const lire = f => JSON.parse(readFileSync(f, 'utf8')), PLUS = lire('donnees/offres.json'), BIENS = reunir(lire('donnees/biens.json'), PLUS), OUT = '.essais/cauderan/'; mkdirSync(OUT, { recursive: true });
const erreurs = [];
let b; for (const channel of ['chrome', 'msedge']) try { b = await chromium.launch({ channel, args: ['--ignore-gpu-blocklist', '--use-angle=d3d11'] }); break; } catch {}
let echec = 0; const ok = (n, c, x = '') => { if (!c) echec++; console.log(c ? 'OK  ' : 'FAIL', n, x); };
async function run(tag, opt) {
  const vue = b => b.bat !== null && b.etage !== null, vus = ['cauderan', 'bouscat', 'autre'].flatMap(z => BIENS.filter(b => vue(b) && b.commune === z).slice(0, tag === 'pc' ? 5 : 2)), maison = BIENS.find(b => b.sur === 'approche'), defaut = BIENS.find(b => b.sur === 'defaut');
  const c = await b.newContext(opt), p = await c.newPage(); p.on('pageerror', e => erreurs.push(tag + ' ' + e.message)); p.on('console', m => m.type() === 'error' && erreurs.push(tag + ' ' + m.text()));
  const still = () => p.waitForFunction(() => !['moving', 'brouillon'].some(k => k in document.querySelector('#maquette').dataset) && document.getAnimations().every(a => a.playState !== 'running')), S = n => p.screenshot({ path: `${OUT}${tag}-${n}.png` });
  // au téléphone les filtres sont dans un écran à part, ouvert par le bouton Filtres
  const filtrer = async faire => { if (tag !== 'tel') return faire(''); await p.click('#ouvrir-filtres'); await faire('#filtres-dialogue '); await p.click('#filtres-voir'); };
  const choix = (k, v) => filtrer(d => p.selectOption(d + '[name=' + k + ']', v)), louer = () => filtrer(d => p.locator(d + '#filtres [value=location]').check()), raz = () => tag === 'tel' ? filtrer(async d => { if (await p.locator('#filtres-raz').isVisible()) await p.click('#filtres-raz'); }) : p.click('#raz');
  const t0 = Date.now(); await p.goto(pathToFileURL('cauderan.html').href); await p.waitForSelector('.has-3d'); console.log(tag, 'carte prête en', Date.now() - t0, 'ms'); await still(); await S('0-tout');
  ok(tag + ' tous les biens listés', await p.locator('#biens li').count() === BIENS.length); ok(tag + ' étiquettes = biens placés', await p.locator('#prix button').count() === BIENS.filter(x => x.sur !== 'defaut').length);
  const noms = () => p.$$eval('#reperes div:not([hidden])', l => l.map(e => e.textContent)), n0 = await noms(); ok(tag + ' vue entière', n0.includes('Caudéran') && n0.includes('Le Bouscat') && n0.includes('Parc Bordelais'), n0.join(' | ')); ok(tag + ' carte de situation', await p.locator('.situation svg:visible').count() === (tag === 'tel' ? 0 : 1));
  for (const z of ['cauderan', 'bouscat']) { // la caméra va d'une commune à l'autre sans recharger
    await choix('zone', z); await still(); await S('0-' + z); const n = await noms(); ok(`${tag} ${z} filtré`, await p.locator('#biens li').count() === BIENS.filter(x => x.commune === z).length); ok(`${tag} ${z} repères`, n.length >= (tag === 'tel' ? 3 : 4) && n.some(t => /Église Saint|Mairie/.test(t)) && n.some(t => (tag === 'tel' ? /^(Avenue|Rue|Boulevard|Cours)/ : /^Avenue/).test(t)), n.join(' | '));
  }
  await choix('zone', ''); await still();
  const ouvrir = async id => { await p.click(`#biens [data-id="${id}"]`); await still(); }, retour = async () => { await p.keyboard.press('Escape'); await still(); };
  for (const [i, l] of vus.entries()) {
    await ouvrir(l.id); await S(`1-${i}-dehors`); await p.click('#entrer'); await p.waitForSelector('.indoors'); await still(); await S(`1-${i}-fenetre`);
    if (await p.locator('#cote').isVisible()) { await p.click('#cote'); await still(); await S(`1-${i}-fenetre2`); }
    ok(`${tag} ${l.prix} soleil`, /\d/.test(await p.textContent('#soleil')), await p.textContent('#soleil')); await retour(); ok(`${tag} ${l.prix} ressort`, !(await p.evaluate(() => document.body.classList.contains('indoors')))); await retour();
  }
  if (maison) { await ouvrir(maison.id); await S('2-approche'); ok(tag + ' pas de vue si approximatif', !(await p.locator('#entrer').count())); await retour(); }
  if (defaut) { await ouvrir(defaut.id); ok(tag + ' pas de vue sans position', !(await p.locator('#entrer').count())); ok(tag + ' texte échappé', !(await p.locator('#fiche script, #fiche iframe').count())); await retour(); }
  const agence = BIENS.find(b => b.origine && b.sur === 'defaut'), trouve = BIENS.find(b => b.origine && b.sur === 'approche'), douteux = BIENS.find(b => b.alertes);
  for (const [n, l] of [['agence', agence], ['placé par agence', trouve], ['à vérifier', douteux], ['chambre', BIENS.find(b => b.type === 'Chambre' && b.m2 > 25)], ['hors carte', BIENS.find(b => b.flouPar === 'dehors')]]) if (l) { await ouvrir(l.id); await S('5-' + n.replace(/\W+/g, '-')); ok(`${tag} bien ${n}`, await p.locator('#fiche h1').isVisible() && (await p.locator('.alerte').count() === 1) === !!l.alertes && (!l.origine || await p.locator('#fiche a[href^=https]').count() > 0)); await retour(); }
  await louer(); await still(); ok(tag + ' filtre louer', await p.locator('#biens li').count() === BIENS.filter(x => x.deal === 'location').length);
  if (BIENS.length) { await raz(); for (const t of ['Maison', 'Chambre']) { await choix('type', t); ok(`${tag} filtre type ${t}`, await p.locator('#biens li').count() === BIENS.filter(x => x.type === t).length); } await raz(); }
  const tape = async t => { await p.fill('#ou', t); return p.$$eval('#ou-liste li', l => l.map(e => e.innerText.replace('\n', ' / '))); }, titre = () => p.$$eval('#reperes .cible:not([hidden])', l => l.map(e => e.textContent).join()), total = () => p.locator('#biens li').count();
  let r = await tape('velodrome'); ok(tag + ' cherche sans accent', /^Rue du Vélodrome/.test(r[0]), r.join(' | ')); await S('4-liste'); await p.keyboard.press('Enter'); await still(); await S('4-rue'); ok(tag + ' rue trouvée', await titre() === 'Rue du Vélodrome'); ok(tag + ' liste inchangée', await total() === BIENS.length);
  await louer(); await still(); ok(tag + ' reste sur la rue après un filtre', await titre() === 'Rue du Vélodrome'); await raz(); await still();
  for (const [t, att] of [['av gal leclerc', 'Avenue du Général Leclerc'], ['eglise st amand', 'Église Saint-Amand'], ['8 mai', 'Avenue du 8 Mai 1945'], ['rue pasteur bouscat', 'Rue Pasteur'], ['pressensé', 'Rue Francis de Pressensé'], ['bouscat', 'Le Bouscat'], ['parc bord', 'Parc Bordelais']]) { r = await tape(t); ok(`${tag} cherche « ${t} »`, r[0]?.startsWith(att), r.join(' | ')); }
  r = await tape('56 rue du vélodrome'); ok(tag + ' numéro signalé', /^Rue du Vélodrome/.test(r[0]) && /sans le numéro/.test(await p.textContent('#ou-note'))); r = await tape('la poste'); ok(tag + ' homonymes distingués', r.length >= 2 && new Set(r).size === r.length, r.join(' | '));
  r = await tape('zzz <b>'); ok(tag + ' rien trouvé', !r.length && /Aucune rue/.test(await p.textContent('#ou-note'))); await S('4-rien');
  await choix('zone', 'cauderan'); await still(); await tape('mairie du bouscat'); if (tag === 'tel') await p.locator('#ou-liste li').first().tap(); else { await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); } await still(); await S('4-lieu'); ok(tag + ' lieu hors du quartier choisi', await titre() === 'Mairie du Bouscat' && await p.inputValue('[name=zone]') === '');
  await ouvrir(vus[0].id); ok(tag + ' repère gardé, fiche ouverte', await p.locator('#fiche').isVisible()); await retour(); ok(tag + ' retour à l’endroit cherché', await titre() === 'Mairie du Bouscat');
  await ouvrir(vus[0].id); await tape('parc bordelais'); await p.keyboard.press('Enter'); await still(); await S('4-parc'); ok(tag + ' cherche depuis une fiche', await titre() === 'Parc Bordelais' && await p.textContent('#etat') === 'le 21 juin' && !(await p.locator('#fiche').isVisible()), [await titre(), await p.textContent('#etat'), await p.locator('#fiche').isVisible()].join(' / '));
  await p.click('#ou-vide'); await still(); ok(tag + ' recherche effacée', !(await titre()) && !(await p.inputValue('#ou')) && (await noms()).includes('Caudéran'), (await noms()).join(' | '));
  if (tag === 'tel') await p.click('[data-do=soleil]'); await p.locator('#heure').fill('21'); await still(); await S('3-soir'); ok(tag + ' sans débordement', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await c.close();
}
const T = [['pc', { viewport: { width: 1440, height: 900 } }], ['tel', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }]];
await Promise.all(T.filter(([t]) => !process.argv[2] || t === process.argv[2]).map(([t, o]) => run(t, o).catch(e => { echec++; console.log('FAIL', t, e.message.slice(0, 500)); })));
console.log('erreurs :', [...new Set(erreurs)]); await b.close(); process.exitCode = echec || erreurs.length ? 1 : 0;
