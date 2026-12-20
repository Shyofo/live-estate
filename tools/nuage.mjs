// Surveillance en ligne, lancée par GitHub Actions (.github/workflows/surveillance.yml), ordinateur éteint.
// node tools/nuage.mjs passage      un tour : API, sites d'agences toutes les 3 h, tri, enregistrement
// node tools/nuage.mjs installer    une seule fois : envoie les données de cet ordinateur, qui cesse alors d'acheter
// node tools/nuage.mjs recuperer    ramène les données en ligne sur cet ordinateur
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { connect } from 'node:net';
import { ecrire } from './api.mjs';
import { FICHIERS, ecrireEtat, lireEtat } from '../lib/stockage.mjs';
if (existsSync('.env.local')) process.loadEnvFile('.env.local');
const action = process.argv[2], stop = m => { console.error(m); process.exit(1); }, H = 36e5;
const ramasser = () => Object.fromEntries(readdirSync('donnees').filter(f => FICHIERS.test(f)).map(f => [f, readFileSync('donnees/' + f, 'utf8')]));
const deposer = fichiers => { mkdirSync('donnees', { recursive: true }); for (const [f, t] of Object.entries(fichiers)) if (FICHIERS.test(f)) ecrire('donnees/' + f, t); };
const ouvert = port => new Promise(r => { const s = connect(port, '127.0.0.1', () => { s.destroy(); r(true); }); s.on('error', () => r(false)); });

if (action === 'passage') {
  process.env.SURVOL_NUAGE = '1'; const la = await lireEtat({ frais: true }); if (!la) stop('Aucune donnée en ligne : lance d’abord « npm run nuage installer » sur l’ordinateur.'); deposer(la.fichiers);
  const { brancher, dire, etat, garder, lire, passageApi, passageSites, recalculer } = await import('./surveillance.mjs'); let etag = la.etag;
  // Vercel coupe un mois le stockage gratuit au-delà de 2 000 écritures : on s'arrête bien avant, en gardant une marge pour les achats
  const mois = new Date().toISOString().slice(0, 7), enregistrer = async (max = 1700) => { const n = etat.ecritures?.[mois] || 0; if (n >= max) throw Error(`${n} écritures ce mois-ci, limite de sécurité atteinte`); etat.ecritures = { [mois]: n + 1 }; etat.enregistre = new Date().toISOString(); garder(); etag = await ecrireEtat(ramasser(), etag); };
  brancher(() => enregistrer(1800)); const panne = !!etat.api.erreur, attente = JSON.stringify(etat.attente); let change = false, siteLu = false;
  try { change = await passageApi(); } catch (e) { etat.api = { ...etat.api, erreur: e.message }; garder(); change = true; console.log('::warning::API : ' + e.message); }
  if (process.env.VEILLE_SITES !== 'non' && !(Date.now() - Date.parse(etat.sites.essai || etat.sites.le || 0) < 2.8 * H)) { const essai = new Date().toISOString(); try { await passageSites(); siteLu = true; } catch (e) { etat.sites.erreur = e.message; console.log('::warning::Sites : ' + e.message); } etat.sites.essai = essai; garder(); change = true; }
  if (change) await recalculer();
  if (change || siteLu || attente !== JSON.stringify(etat.attente) || panne !== !!etat.api.erreur || !(Date.now() - Date.parse(etat.enregistre || 0) < .9 * H)) { await enregistrer(); dire(`Enregistré, ${etat.ecritures[mois]} écriture(s) ce mois-ci`); } else dire('Rien de changé, rien à enregistrer');
  const d = lire('donnees/offres.json'); dire(`${lire('donnees/biens.json').length - d.ecartes.length - Object.values(d.fusions).flat().length + d.offres.length} biens suivis, ${((etat.depenses[mois] || 0) / 100).toFixed(2)} € dépensés ce mois-ci`);
} else if (action === 'installer') {
  if (await ouvert(Number(process.env.PORT) || 4747)) stop('Survol en direct tourne : ferme sa fenêtre puis recommence, pour ne pas envoyer des données à moitié à jour.');
  if (await lireEtat({ frais: true })) stop('Des données sont déjà en ligne : rien n’a été remplacé.'); const f = ramasser(); for (const n of ['biens.json', 'offres.json', 'veille.json', 'collecte.json', 'dpe-ademe.json']) if (!f[n]) stop(`Il manque donnees/${n}.`);
  const v = { ...JSON.parse(f['veille.json']), nuage: true }; await ecrireEtat({ ...f, 'veille.json': JSON.stringify(v) }); ecrire('donnees/veille.json', v); console.log(`${JSON.parse(f['biens.json']).length} fiches de l’API et ${JSON.parse(f['offres.json']).offres.length} biens d’agences envoyés. Cet ordinateur n’achète plus rien, la version en ligne s’en charge.`);
} else if (action === 'recuperer') {
  if (await ouvert(Number(process.env.PORT) || 4747)) stop('Survol en direct tourne : ferme sa fenêtre puis recommence.'); const la = await lireEtat({ frais: true }); if (!la) stop('Aucune donnée en ligne.'); deposer(la.fichiers); console.log('Données en ligne copiées sur cet ordinateur.');
} else stop('Choisis passage, installer ou recuperer.');
