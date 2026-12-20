// Survol en direct : surveille les annonces, retire celles qui partent, ajoute les nouvelles et prévient la page ouverte.
// npm run veille   puis http://localhost:4747   (Ctrl+C pour arrêter)
// Réglages dans tools/veille.json. budgetMensuel est en euros : à 0, rien n'est jamais acheté à l'API, seuls les contrôles gratuits tournent.
// Le serveur n'écoute que cet ordinateur et ne sert que les pages et leurs fichiers, jamais .env ni donnees/.
import { createServer } from 'node:http';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { extname } from 'node:path';
import { build } from 'esbuild';
import { acheter, cle, compter, ecrire, lesquels } from './api.mjs';

const PORT = Number(process.env.PORT) || 4747, E = 'donnees/veille.json', lire = (f, d) => existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : d;
const reglages = () => { try { const r = lire('tools/veille.json', {}); return { budget: Math.max(0, Math.floor(Number(r.budgetMensuel) * 100 + 1e-6) || 0), api: Math.max(5, Number(r.minutesApi) || 15) * 6e4, sites: Math.max(60, Number(r.minutesSites) || 120) * 6e4 }; } catch { return { budget: 0, api: 9e5, sites: 72e5 }; } };
const ESSAI = Number(process.env.VEILLE_ESSAI_MS) || 0, SITES = process.env.VEILLE_SITES !== 'non'; // réservés à tools/essai-veille.mjs
const dire = (...a) => console.log(new Date().toLocaleTimeString('fr-FR'), ...a), iso = (t = Date.now()) => new Date(t).toISOString();

/* --- mémoire --- */
const bruts = readdirSync('donnees').filter(f => /^(zone|bouscat|entre|api)-(ventes|locations)\.json$/.test(f)).map(f => statSync('donnees/' + f).mtimeMs);
const etat = { api: {}, sites: {}, absents: {}, prixChanges: {}, depenses: {}, attente: { ventes: 0, locations: 0 }, depuis: iso(Math.max(...bruts)), prixDepuis: iso(Math.min(...bruts)), ...lire(E, {}) };
const garder = () => ecrire(E, etat), mois = () => iso().slice(0, 7);

/* --- achats : la somme est réservée avant l'appel, et ne dépasse jamais le budget du mois --- */
async function prendre(nom, criteres, n) {
  const m = mois(), deja = etat.depenses[m] || 0; if (!n || deja + n > reglages().budget) return null;
  etat.depenses[m] = deja + n; garder(); let compte = 0; const l = await acheter(criteres, n, c => { compte += Number.isFinite(c) ? c : 0; }); if (compte > n) etat.depenses[m] = deja + compte; garder();
  const parType = { ventes: [], locations: [] }; for (const a of l) parType[nom || (a.property.transaction.type === 'RENT' ? 'locations' : 'ventes')].push(a);
  for (const [k, v] of Object.entries(parType)) if (v.length) { const F = `donnees/api-${k}.json`; ecrire(F, [...new Map([...lire(F, []), ...v].map(a => [a.id, a])).values()]); }
  dire(`${l.length} fiche(s) achetée(s), ${(etat.depenses[m] / 100).toFixed(2)} € ce mois-ci`); return l;
}

/* --- 1. l'API : biens partis, prix modifiés, nouveautés --- */
const LIEU = { countryCode: 'FR', in: { uniqueCodes: ['33069'], geoShapes: [lire('tools/cauderan.json').contour] } };
async function passageApi() {
  const ids = lire('donnees/biens.json', []).map(b => b.id), maintenant = iso(), la = new Set(await lesquels(ids)), partis = ids.filter(i => !la.has(i)), soudains = partis.filter(i => !etat.absents[i]);
  if (soudains.length > Math.max(10, ids.length * .2)) throw Error(`${soudains.length} biens disparus d’un coup : réponse jugée anormale, rien n’est retiré`);
  const avant = JSON.stringify(etat.absents); etat.absents = Object.fromEntries(partis.map(i => [i, { le: etat.absents[i]?.le || maintenant, n: Math.min(2, (etat.absents[i]?.n || 0) + 1) }])); let change = JSON.stringify(etat.absents) !== avant; // retiré au deuxième constat
  // prix : on sait gratuitement qu'il a changé ; le nouveau prix demande de racheter la fiche
  const modifies = await lesquels([...la], { changes: { attribute: { in: ['DISPLAYED_PRICE'] }, occurredAt: { from: etat.prixDepuis, to: maintenant } } });
  for (const i of modifies) etat.prixChanges[i] = maintenant; etat.prixDepuis = maintenant; change ||= modifies.length > 0;
  const aRevoir = Object.keys(etat.prixChanges).filter(i => la.has(i)).slice(0, 100); if (aRevoir.length && await prendre(null, { property: { id: { in: aRevoir } } }, aRevoir.length)) { for (const i of aRevoir) delete etat.prixChanges[i]; change = true; }
  // nouveautés : fenêtre fermée cinq minutes avant maintenant, pour ne rien manquer ni payer deux fois
  const fin = iso(Date.now() - (ESSAI ? 0 : 3e5)), fenetre = t => ({ property: { type: { in: ['FLAT', 'HOUSE'] }, transaction: { type: t }, locations: LIEU }, dates: { createdAt: { from: etat.depuis, to: fin } } }), n = { ventes: await compter(fenetre('SELL')), locations: await compter(fenetre('RENT')) };
  if (n.ventes + n.locations && (etat.depenses[mois()] || 0) + n.ventes + n.locations <= reglages().budget) { for (const [k, t] of [['ventes', 'SELL'], ['locations', 'RENT']]) if (n[k]) { await prendre(k, fenetre(t), n[k]); n[k] = 0; } change = true; }
  if (!n.ventes && !n.locations) etat.depuis = iso(Date.parse(fin) + 1);
  etat.attente = n; etat.api = { le: maintenant }; garder(); dire(`API : ${la.size} biens en ligne, ${partis.length} absent(s), ${modifies.length} prix modifié(s), ${n.ventes + n.locations} nouveauté(s) en attente de budget`); return change;
}

/* --- 2. les sites d'agences --- */
const enfants = new Set();
const lancer = (...a) => new Promise((ok, non) => { const p = spawn(process.execPath, a, { windowsHide: true }); let t = ''; enfants.add(p); for (const s of [p.stdout, p.stderr]) s.on('data', d => { t = (t + d).slice(-4000); }); p.on('error', non); p.on('close', c => { enfants.delete(p); c ? non(Error(`${a[0]} : ${t.trim().slice(-400)}`)) : ok(t); }); });
async function passageSites() { const t = await lancer('tools/collecte.mjs'); etat.sites = { le: iso() }; garder(); dire('Sites :', t.trim().split('\n').at(-1)); return true; }

/* --- 3. recalculer et prévenir --- */
let paquet = '', version = '', file = Promise.resolve(); const clients = new Set();
const resume = () => ({ version, api: etat.api.le || null, sites: etat.sites.le || null, panne: !!etat.api.erreur, attente: etat.attente.ventes + etat.attente.locations, budget: reglages().budget > 0 });
const charger = () => { paquet = JSON.stringify({ biens: lire('donnees/biens.json', []), offres: lire('donnees/offres.json') }); version = createHash('sha1').update(paquet).digest('hex').slice(0, 12); };
const prevenir = () => { const m = `data: ${JSON.stringify(resume())}\n\n`; for (const c of clients) c.write(m); };
const recalculer = () => file = file.catch(() => {}).then(async () => {
  await lancer('tools/quartier.mjs', 'biens'); await lancer('tools/tri.mjs'); charger(); prevenir();
  await build({ entryPoints: ['src/cauderan.js'], bundle: true, minify: true, format: 'iife', outdir: 'assets', entryNames: '[name].bundle', logLevel: 'error' }); // la page ouverte sans serveur repart aussi du dernier relevé
});

/* --- 4. rythme : comparé à l'heure réelle, pour rattraper le retard après une mise en veille --- */
const enCours = {}, prochain = { api: 0, sites: 0 };
async function tour(nom, travail, duree) {
  if (enCours[nom] || Date.now() < prochain[nom]) return; enCours[nom] = true; prochain[nom] = Date.now() + duree;
  try { if (await travail()) await recalculer(); } catch (e) { etat[nom] = { ...etat[nom], erreur: e.message }; garder(); dire('!', e.message); } finally { enCours[nom] = false; prevenir(); }
}
const battre = () => { const r = reglages(); if (cle) tour('api', passageApi, ESSAI || r.api); if (SITES) tour('sites', passageSites, r.sites); };

/* --- 5. serveur local --- */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
const serveur = createServer((q, r) => {
  const fin = (c, t = '', h = {}) => { r.writeHead(c, { 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache', ...h }); r.end(t); };
  if (![`localhost:${PORT}`, `127.0.0.1:${PORT}`].includes(q.headers.host)) return fin(403); if (q.method !== 'GET') return fin(405);
  let c; try { c = decodeURIComponent(new URL(q.url, 'http://localhost').pathname); } catch { return fin(400); }
  if (c === '/') return fin(302, '', { Location: '/cauderan.html' });
  if (c === '/api/biens') return fin(200, paquet, { 'Content-Type': 'application/json; charset=utf-8', 'X-Version': version });
  if (c === '/api/flux') { r.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' }); r.write(`retry: 3000\ndata: ${JSON.stringify(resume())}\n\n`); clients.add(r); q.on('close', () => clients.delete(r)); return; }
  if (!/^\/(?:(?:index|carte|cauderan)\.html|assets\/(?:[\w-]+\/)*[\w.-]+)$/.test(c) || c.includes('..') || !TYPES[extname(c)] || !existsSync('.' + c)) return fin(404);
  fin(200, readFileSync('.' + c), { 'Content-Type': TYPES[extname(c)] });
});
serveur.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Survol tourne déjà : http://localhost:${PORT}` : e.message); process.exit(1); });
serveur.listen(PORT, '127.0.0.1', async () => {
  dire(`Survol en direct : http://localhost:${PORT}   budget ${(reglages().budget / 100).toFixed(2)} € par mois`); if (!cle) dire('Clé absente de .env : seuls les sites d’agences sont surveillés.');
  charger(); battre(); setInterval(battre, ESSAI || 30000); setInterval(() => { for (const c of clients) c.write(': là\n\n'); }, 25000);
});
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { for (const p of enfants) p.kill(); process.exit(0); });
