// Ce que l'accueil demande aux annonces : le nombre de biens de chaque recherche, et la petite sélection « Sur la carte en ce moment ».
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { reunir } from '../src/offres.js';
import { nomLieu } from '../src/lieux.js';
import { distSeg } from '../metropole/src/geo.mjs';
import { nomRue } from '../metropole/src/noms.mjs';
const RUES = JSON.parse(readFileSync(new URL('../src/rues.json', import.meta.url), 'utf8'));
// photos-vues.json : empreintes des photos regardées une à une, sans logo. Une annonce sans photo regardée n'est pas montrée.
const VUES = new Set(JSON.parse(readFileSync(new URL('photos-vues.json', import.meta.url), 'utf8')));
const vue = u => VUES.has(createHash('sha1').update(u).digest('hex').slice(0, 16)), sur = b => b.sur === 'verifie' || b.sur === 'probable';
const rueProche = (x, z) => { let d = 1e9, n = ''; for (const r of RUES.rues) if (r.n) for (let i = 1; i < r.p.length; i++) { const e = distSeg(x, z, r.p[i - 1], r.p[i]); if (e < d) { d = e; n = r.n; } } return nomRue(n); };
const lieu = b => { const r = rueProche(b.x, b.z); return r ? `${sur(b) ? r : 'Secteur ' + r[0].toLowerCase() + r.slice(1)}, ${nomLieu(b.commune)}` : nomLieu(b.commune); };

// Même compte que la carte. « plus » : les annonces relevées dans toute la métropole.
export function prix({ biens, offres }, plus = []) {
  const s = { vente: {}, location: {} }, mieux = new Set(plus.filter(b => b.sur !== 'defaut').flatMap(b => b.annonces.map(a => a.url)));
  const base = reunir(biens, offres).filter(b => !(b.origine === 'agence' && b.sur === 'defaut' && b.annonces.some(a => mieux.has(a.url)))), la = new Set(base.flatMap(b => b.annonces.map(a => a.url)));
  for (const b of [...base, ...plus.filter(b => !b.annonces.some(a => la.has(a.url)))]) if (s[b.deal]) (s[b.deal][b.type] ||= []).push(b.prix);
  return s;
}

// Placées sur la carte, avec photo, sans alerte, les plus récentes d'abord. Huit sont affichées, les autres remplacent celles dont la photo ne répond plus.
export function vitrine({ biens, offres, etat }) {
  const tous = reunir(biens, offres), choix = deal => tous.map(b => ({ b, photos: (b.photos || []).filter(vue) }))
    .filter(({ b, photos }) => b.deal === deal && photos.length && b.sur !== 'defaut' && !b.alertes && !b.prixPerime && b.type !== 'Chambre' && b.pieces && b.m2)
    .sort((p, q) => (q.b.publie || '').localeCompare(p.b.publie || '')).slice(0, 14)
    .map(({ b, photos }) => ({ id: b.id, prix: b.prix, type: b.type, pieces: b.pieces, m2: b.m2, etage: b.etage ?? null, dpe: /^[A-G]$/.test(b.dpe) ? b.dpe : null, nouveau: !!b.nouveau, exact: sur(b), lieu: lieu(b), photos }));
  return { releve: etat?.sites || etat?.api || null, vente: choix('vente'), location: choix('location') };
}
