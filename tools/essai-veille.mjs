// Vérifie la surveillance de bout en bout, sans réseau ni dépense : copie isolée du projet et fausse API pilotée par le test.
// node tools/essai-veille.mjs
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { createServer, request } from 'node:http';
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
const D = mkdtempSync(join(tmpdir(), 'survol-essai-')), PORT = 4799, PAPI = 4798, J = f => JSON.parse(readFileSync(join(D, f), 'utf8')), W = (f, v) => writeFileSync(join(D, f), JSON.stringify(v));
for (const f of ['src', 'tools', 'assets', 'cauderan.html', 'index.html', 'package.json']) cpSync(f, join(D, f), { recursive: true });
cpSync('donnees', join(D, 'donnees'), { recursive: true, filter: f => !/pages|essai|veille\.json/.test(f) }); symlinkSync(resolve('node_modules'), join(D, 'node_modules'), 'junction'); writeFileSync(join(D, '.env'), 'STREAM_ESTATE_KEY=cle-de-test\n');
let echec = 0; const ok = (n, c, x = '') => { if (!c) echec++; console.log(c ? 'OK  ' : 'FAIL', n, x); }, budget = e => W('tools/veille.json', { budgetMensuel: e });

/* fausse API */
const brut = new Map(['zone', 'bouscat', 'entre', 'api'].flatMap(f => ['ventes', 'locations'].flatMap(t => { try { return J(`donnees/${f}-${t}.json`); } catch { return []; } })).map(a => [a.id, a])), crees = {}, chers = {}; let factures = 0, mode = 'ok', appels = 0;
const api = createServer(async (q, r) => {
  let t = ''; for await (const c of q) t += c; appels++; if (mode === 'panne') { r.writeHead(500); return r.end(); } const { criteria: c, size, page } = JSON.parse(t), p = c.property || {}, entre = (d, b) => d && d >= b.from && d <= b.to;
  const l = mode === 'vide' ? [] : [...brut.values()].filter(a => (!p.id?.in || p.id.in.includes(a.id)) && (!p.transaction || a.property.transaction.type === p.transaction.type) && (!c.dates || entre(crees[a.id], c.dates.createdAt)) && (!c.changes || entre(chers[a.id], c.changes.occurredAt)));
  const s = l.slice((page - 1) * size, page * size); factures += s.length; r.writeHead(200, { 'Content-Type': 'application/json', 'x-credits-charged': s.length }); r.end(JSON.stringify(size ? s : { meta: { totalItems: l.length } }));
}).listen(PAPI);

let sortie = '', veille; const demarrer = () => { veille = spawn(process.execPath, ['tools/veille.mjs'], { cwd: D, env: { ...process.env, PORT, STREAM_ESTATE_KEY: 'cle-de-test', STREAM_ESTATE_URL: `http://127.0.0.1:${PAPI}`, VEILLE_SITES: 'non', VEILLE_ESSAI_MS: 1500 } }); for (const s of [veille.stdout, veille.stderr]) s.on('data', d => { sortie += d; }); };
const arreter = () => new Promise(f => { veille.on('close', f); veille.kill(); });
const etat = () => J('donnees/veille.json'), tours = async n => { const a = appels, d = etat().api?.le; let v = d; for (let i = 0; n && i < 400; i++) { await new Promise(r => setTimeout(r, 100)); const e = etat(); if (e.api.le !== v) { v = e.api.le; n--; } } if (n) throw Error('la veille ne tourne plus (' + (appels - a) + ' appels) ' + sortie.slice(-500)); };
const demande = (chemin, host = `localhost:${PORT}`) => new Promise(f => { const q = request({ port: PORT, host: '127.0.0.1', path: chemin, headers: { host } }, r => { r.resume(); f(r.statusCode); }); q.on('error', e => f(e.code)); q.end(); });
const pret = async () => { for (let i = 0; i < 200; i++) { if (await demande('/cauderan.html') === 200) return; await new Promise(r => setTimeout(r, 50)); } throw Error('pas de serveur ' + sortie); };

let b; for (const channel of ['chrome', 'msedge']) try { b = await chromium.launch({ channel, args: ['--ignore-gpu-blocklist', '--use-angle=d3d11'] }); break; } catch {}
try {
  budget(0); demarrer(); await pret();
  for (const [c, n] of [['/.env', 404], ['/donnees/biens.json', 404], ['/tools/veille.mjs', 404], ['/assets/..%2f.env', 404], ['/assets/%2e%2e/.env', 404], ['/', 302]]) ok('accès ' + c, await demande(c) === n); ok('accès depuis un autre nom refusé', await demande('/api/biens', 'exemple.fr') === 403);
  const erreurs = [], p = await b.newPage({ viewport: { width: 1440, height: 900 } }); p.on('pageerror', e => erreurs.push(e.message)); p.on('console', m => m.type() === 'error' && !/ERR_CONNECTION|ERR_INCOMPLETE|Failed to load/.test(m.text()) && erreurs.push(m.text()));
  await p.goto(`http://localhost:${PORT}/`); await p.waitForSelector('#direct.vit'); await p.waitForFunction(() => /vérifié à/.test(document.querySelector('#direct-texte').textContent)); await p.evaluate(() => { window.temoin = 1; });
  const total = () => p.locator('#biens li').count(), la = id => p.locator(`#biens [data-id="${id}"]`).count(), attendre = (id, n) => p.waitForFunction(([i, n]) => document.querySelectorAll(`#biens [data-id="${i}"]`).length === n, [id, n], { timeout: 40000 }), tags = () => p.locator('#prix button').count();
  const B = J('donnees/biens.json'), O = J('donnees/offres.json'), libres = B.filter(x => x.sur === 'approche' && !O.fusions[x.id] && !Object.values(O.fusions).flat().includes(x.id) && !O.liens[x.id] && !x.jumeau), [parti, regarde, cher] = libres, modele = B.find(x => x.sur === 'verifie' && x.deal === 'location'); let n = await total(), t = await tags();
  ok('page servie', n > 400, n + ' biens');

  await p.evaluate(() => { document.querySelector('.panel').scrollTop = 2600; }); const haut = () => p.evaluate(() => { const e = [...document.querySelectorAll('#biens li')].find(e => e.getBoundingClientRect().bottom > 0); return [e.firstChild.dataset.id, Math.round(e.getBoundingClientRect().top)].join(); }), h0 = await haut();
  const garde = brut.get(parti.id); brut.delete(parti.id); await attendre(parti.id, 0); ok('bien parti retiré de la liste et de la carte', await total() === n - 1 && await tags() === t - 1, await p.textContent('#fraiche')); ok('la liste ne saute pas', h0.split(',')[0] === parti.id || await haut() === h0, h0);
  brut.set(parti.id, garde); await attendre(parti.id, 1); ok('bien revenu remis', await total() === n && await tags() === t);

  const neuf = structuredClone(brut.get(modele.id)); Object.assign(neuf, { id: 'essai-nouveau-1' }); neuf.property.pricing.displayed = modele.prix + 77; for (const l of neuf.listings) l.publishedAt = new Date().toISOString(); crees[neuf.id] = new Date().toISOString(); brut.set(neuf.id, neuf);
  await p.waitForFunction(() => /^1 nouveau bien repéré/.test(document.querySelector('#attente').textContent)); await tours(1); ok('budget à 0 : nouveauté signalée, rien acheté', factures === 0 && !await la(neuf.id), await p.textContent('#attente'));
  budget(.02); await attendre(neuf.id, 1); ok('avec budget : achetée une seule fois', factures === 1, factures + ' crédit'); ok('placée en 3D et marquée Nouveau', await tags() === t + 1 && /Nouveau/.test(await p.locator(`#biens [data-id="${neuf.id}"]`).innerText())); await p.screenshot({ path: '.essais/veille-nouveau.png' });
  await p.click(`#biens [data-id="${neuf.id}"]`); ok('vue depuis la fenêtre possible', await p.locator('#entrer').count() === (modele.etage === null ? 0 : 1)); await p.keyboard.press('Escape');

  const c = structuredClone(brut.get(cher.id)); c.property.pricing.displayed = Math.round(cher.prix * .95); brut.set(c.id, c); chers[c.id] = new Date().toISOString();
  await p.waitForFunction(i => /Prix en baisse/.test(document.querySelector(`#biens [data-id="${i}"]`)?.innerText), cher.id, { timeout: 40000 }); ok('baisse de prix suivie', factures === 2, await p.textContent('#fraiche'));
  const autre = libres[3]; chers[autre.id] = new Date().toISOString(); await p.waitForFunction(i => /Prix modifié/.test(document.querySelector(`#biens [data-id="${i}"]`)?.innerText), autre.id, { timeout: 40000 }); await tours(1); ok('budget épuisé : prix signalé, rien acheté', factures === 2);

  await p.click(`#biens [data-id="${regarde.id}"]`); brut.delete(regarde.id); await p.waitForSelector('.parti', { timeout: 40000 }); ok('fiche ouverte : prévient sans se fermer', await p.locator('#fiche').isVisible()); await p.screenshot({ path: '.essais/veille-parti.png' }); await p.keyboard.press('Escape'); ok('puis quitte la liste à la fermeture', !await la(regarde.id));
  n = await total(); for (const [m, nom] of [['vide', 'réponse vide'], ['panne', 'API en panne']]) { mode = m; await p.waitForSelector('#direct.arret'); await new Promise(r => setTimeout(r, 4000)); ok(nom + ' : rien retiré', await total() === n, await p.textContent('#direct-texte')); mode = 'ok'; await p.waitForSelector('#direct.vit'); }

  const col = J('donnees/collecte.json'), o = J('donnees/offres.json').offres.find(x => x.annonces.length === 1 && x.sur === 'defaut'); col[o.annonces[0].url].retire = new Date().toISOString(); W('donnees/collecte.json', col); const x = brut.get(libres[4].id); brut.delete(x.id); await attendre(x.id, 0); ok('annonce d’agence retirée aussi', !await la(o.id));
  await arreter(); await p.waitForSelector('#direct.arret'); ok('serveur arrêté : la page le dit et reste utilisable', /interrompue/.test(await p.textContent('#direct-texte')) && await total() > 400, await p.textContent('#direct-texte')); demarrer(); await p.waitForSelector('#direct.vit', { timeout: 30000 }); ok('reprise toute seule', await p.locator('#direct.vit').count() === 1);
  ok('page jamais rechargée', await p.evaluate(() => window.temoin === 1)); ok('aucune erreur', !erreurs.length, erreurs.join(' | ').slice(0, 400)); ok('clé absente de ce que reçoit la page', !(await p.evaluate(async () => (await (await fetch('/api/biens')).text()) + (await (await fetch('/assets/cauderan.bundle.js')).text()))).includes('cle-de-test'));
} catch (e) { echec++; console.log('FAIL', e.message.slice(0, 600), '\n', sortie.slice(-1200)); }
await b.close(); await arreter(); api.close(); unlinkSync(join(D, 'node_modules')); rmSync(D, { recursive: true, force: true }); console.log(echec ? echec + ' échec(s)' : 'tout passe'); process.exitCode = echec ? 1 : 0;
