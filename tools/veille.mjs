// Survol en direct : surveille les annonces, retire celles qui partent, ajoute les nouvelles et prévient la page ouverte.
// npm run veille   puis http://localhost:4747   (Ctrl+C pour arrêter)
// Réglages dans tools/veille.json. budgetMensuel est en euros : à 0, rien n'est jamais acheté à l'API, seuls les contrôles gratuits tournent.
// Le serveur n'écoute que cet ordinateur et ne sert que les pages et leurs fichiers, jamais .env ni donnees/.
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { extname } from 'node:path';
import { build } from 'esbuild';
import { cle } from './api.mjs';
import { ESSAI, dire, enfants, etat, garder, lire, passageApi, passageSites, recalculer as calculer, reglages, resume as bilan } from './surveillance.mjs';

const PORT = Number(process.env.PORT) || 4747, SITES = process.env.VEILLE_SITES !== 'non'; // VEILLE_SITES : réservé aux essais

/* --- 1. recalculer et prévenir --- */
let paquet = '', version = '', file = Promise.resolve(); const clients = new Set();
const resume = () => ({ version, ...bilan() });
const charger = () => { paquet = JSON.stringify({ biens: lire('donnees/biens.json', []), offres: lire('donnees/offres.json') }); version = createHash('sha1').update(paquet).digest('hex').slice(0, 12); };
const prevenir = () => { const m = `data: ${JSON.stringify(resume())}\n\n`; for (const c of clients) c.write(m); };
const recalculer = () => file = file.catch(() => {}).then(async () => {
  await calculer(); charger(); prevenir();
  await build({ entryPoints: ['src/cauderan.js'], bundle: true, minify: true, format: 'iife', outdir: 'assets', entryNames: '[name].bundle', logLevel: 'error' }); // la page ouverte sans serveur repart aussi du dernier relevé
});

/* --- 2. rythme : comparé à l'heure réelle, pour rattraper le retard après une mise en veille --- */
const enCours = {}, prochain = { api: 0, sites: 0 };
async function tour(nom, travail, duree) {
  if (enCours[nom] || Date.now() < prochain[nom]) return; enCours[nom] = true; prochain[nom] = Date.now() + duree;
  try { if (await travail()) await recalculer(); } catch (e) { etat[nom] = { ...etat[nom], erreur: e.message }; garder(); dire('!', e.message); } finally { enCours[nom] = false; prevenir(); }
}
const battre = () => { const r = reglages(); if (cle) tour('api', passageApi, ESSAI || r.api); if (SITES) tour('sites', passageSites, r.sites); };

/* --- 3. serveur local --- */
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
