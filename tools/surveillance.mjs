// Cœur de la surveillance, partagé par la version locale (veille.mjs) et la version en ligne (nuage.mjs).
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { acheter, compter, ecrire, lesquels } from './api.mjs';

const E = 'donnees/veille.json', EN_LIGNE = process.env.SURVOL_NUAGE === '1'; export const lire = (f, d) => existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : d;
export const ESSAI = Number(process.env.VEILLE_ESSAI_MS) || 0; // réservé aux essais
export const reglages = () => // une fois la surveillance en ligne, l'ordinateur n'achète plus rien : un seul acheteur, un seul plafond
  { try { const r = lire('tools/veille.json', {}); return { budget: etat.nuage && !EN_LIGNE ? 0 : Math.max(0, Math.floor(Number(r.budgetMensuel) * 100 + 1e-6) || 0), api: Math.max(5, Number(r.minutesApi) || 15) * 6e4, sites: Math.max(60, Number(r.minutesSites) || 120) * 6e4 }; } catch { return { budget: 0, api: 9e5, sites: 72e5 }; } };
export const dire = (...a) => console.log(new Date().toLocaleTimeString('fr-FR'), ...a);
const iso = (t = Date.now()) => new Date(t).toISOString();
let avantAchat = async () => {}; export const brancher = f => { avantAchat = f; }; // en ligne : enregistre la réservation ailleurs avant de payer

/* --- mémoire --- */
const bruts = readdirSync('donnees').filter(f => /^(zone|bouscat|entre|api)-(ventes|locations)\.json$/.test(f)).map(f => statSync('donnees/' + f).mtimeMs);
export const etat = { api: {}, sites: {}, absents: {}, prixChanges: {}, depenses: {}, attente: { ventes: 0, locations: 0 }, depuis: iso(Math.max(...bruts)), prixDepuis: iso(Math.min(...bruts)), ...lire(E, {}) };
export const garder = () => ecrire(E, etat), mois = () => iso().slice(0, 7);

/* --- achats : la somme est réservée avant l'appel, et ne dépasse jamais le budget du mois --- */
async function prendre(nom, criteres, n) {
  const m = mois(), deja = etat.depenses[m] || 0; if (!n || deja + n > reglages().budget) return null;
  etat.depenses[m] = deja + n; garder(); try { await avantAchat(); } catch (e) { etat.depenses[m] = deja; garder(); throw e; } let compte = 0; const l = await acheter(criteres, n, c => { compte += Number.isFinite(c) ? c : 0; }); if (compte > n) etat.depenses[m] = deja + compte; garder();
  const parType = { ventes: [], locations: [] }; for (const a of l) parType[nom || (a.property.transaction.type === 'RENT' ? 'locations' : 'ventes')].push(a);
  for (const [k, v] of Object.entries(parType)) if (v.length) { const F = `donnees/api-${k}.json`; ecrire(F, [...new Map([...lire(F, []), ...v].map(a => [a.id, a])).values()]); }
  dire(`${l.length} fiche(s) achetée(s), ${(etat.depenses[m] / 100).toFixed(2)} € ce mois-ci`); return l;
}

/* --- 1. l'API : biens partis, prix modifiés, nouveautés --- */
const LIEU = { countryCode: 'FR', in: { uniqueCodes: ['33069'], geoShapes: [lire('tools/cauderan.json').contour] } };
export async function passageApi() {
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
export const enfants = new Set();
export const lancer = (...a) => new Promise((ok, non) => { const p = spawn(process.execPath, a, { windowsHide: true }); let t = ''; enfants.add(p); for (const s of [p.stdout, p.stderr]) s.on('data', d => { t = (t + d).slice(-4000); }); p.on('error', non); p.on('close', c => { enfants.delete(p); c ? non(Error(`${a[0]} : ${t.trim().slice(-400)}`)) : ok(t); }); });
export async function passageSites() { const t = await lancer('tools/collecte.mjs'); etat.sites = { le: iso() }; garder(); dire('Sites :', t.trim().split('\n').at(-1)); return true; }


/* --- 3. recalculer --- */
export const recalculer = async () => { await lancer('tools/quartier.mjs', 'biens'); await lancer('tools/tri.mjs'); };
export const resume = () => ({ api: etat.api.le || null, sites: etat.sites.le || null, panne: !!etat.api.erreur, attente: etat.attente.ventes + etat.attente.locations });
