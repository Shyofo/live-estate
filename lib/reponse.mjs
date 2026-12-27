// Réponse commune aux petites demandes de l'accueil : lit les annonces en ligne, garde le résultat cinq minutes.
import { lireEtat } from './stockage.mjs';
const J = { 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex' };
export async function repondre(calcul) {
  try {
    const e = await lireEtat(); if (!e) throw Error('pas encore de données');
    const f = e.fichiers, v = JSON.parse(f['veille.json']), d = { biens: JSON.parse(f['biens.json']), offres: JSON.parse(f['offres.json']), etat: { api: v.api?.le || null, sites: v.sites?.le || null } };
    return new Response(JSON.stringify(calcul(d)), { headers: { ...J, 'Cache-Control': 'public, max-age=0, must-revalidate', 'CDN-Cache-Control': 'public, s-maxage=300, stale-while-revalidate=1800' } });
  } catch (e) { console.error('Lecture impossible :', e.name); return new Response('{"erreur":"données indisponibles"}', { status: 503, headers: { ...J, 'Cache-Control': 'no-store' } }); }
}
