// Donne à la page les biens du dernier passage. Seul ce qui s'affiche sort d'ici : ni réponses brutes, ni dépenses.
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { lireEtat } from '../lib/stockage.mjs';
const J = { 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex' };
export async function GET(q) {
  try {
    const e = await lireEtat(); if (!e) return new Response('{"erreur":"pas encore de données"}', { status: 503, headers: { ...J, 'Cache-Control': 'no-store' } });
    const f = e.fichiers, v = JSON.parse(f['veille.json']), { suivi, ...offres } = JSON.parse(f['offres.json']), ids = new Set([...JSON.parse(f['biens.json']).map(b => b.id), ...offres.offres.map(b => b.id)]);
    const corps = JSON.stringify({ biens: JSON.parse(f['biens.json']), offres: { ...offres, suivi: Object.fromEntries(Object.entries(suivi || {}).filter(([i]) => ids.has(i))) }, etat: { api: v.api?.le || null, sites: v.sites?.le || null, panne: !!v.api?.erreur, attente: (v.attente?.ventes || 0) + (v.attente?.locations || 0) } });
    const etag = `"${createHash('sha1').update(corps).digest('hex').slice(0, 20)}"`, h = { ...J, ETag: etag, 'Cache-Control': 'public, max-age=0, must-revalidate', 'CDN-Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' };
    if (q.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers: h });
    return new Response(gzipSync(corps), { headers: { ...h, 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' } });
  } catch (e) { console.error('Lecture impossible :', e.name); return new Response('{"erreur":"données indisponibles"}', { status: 503, headers: { ...J, 'Cache-Control': 'no-store' } }); }
}
