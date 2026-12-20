// Les données du site en ligne : un seul objet compressé, dans un stockage Vercel Blob privé.
// Il contient les réponses de l'API, les annonces relevées, la mémoire des prix et les dépenses. Il n'est jamais dans le dépôt.
import { brotliCompressSync, brotliDecompressSync, constants as Z } from 'node:zlib';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const NOM = 'survol/etat.json.br', local = process.env.SURVOL_STOCKAGE; // un fichier, pour les essais
export const FICHIERS = /^(?:(?:zone|bouscat|entre|api)-(?:ventes|locations)|dpe-ademe|collecte|biens|offres|veille)\.json$/;
const fort = e => e?.replace(/^W\//, ''); // la lecture renvoie une étiquette « faible » (W/…), l'écriture attend la forte
const emballer = o => brotliCompressSync(JSON.stringify(o), { params: { [Z.BROTLI_PARAM_QUALITY]: 9, [Z.BROTLI_PARAM_LGWIN]: 24 } }), deballer = b => JSON.parse(brotliDecompressSync(b).toString('utf8'));

export async function lireEtat({ frais = false } = {}) {
  if (local) { if (!existsSync(local)) return null; const b = readFileSync(local); return { fichiers: deballer(b), etag: createHash('sha1').update(b).digest('hex') }; }
  const { get } = await import('@vercel/blob'), r = await get(NOM, { access: 'private', useCache: !frais }); if (!r?.stream) return null;
  return { fichiers: deballer(Buffer.from(await new Response(r.stream).arrayBuffer())), etag: fort(r.blob.etag) };
}
// ifMatch : si quelqu'un d'autre a écrit entre-temps, on refuse au lieu d'écraser
export async function ecrireEtat(fichiers, etag) {
  const b = emballer(fichiers);
  if (local) { if (etag && existsSync(local) && createHash('sha1').update(readFileSync(local)).digest('hex') !== etag) throw Error('État modifié entre-temps'); writeFileSync(local, b); return createHash('sha1').update(b).digest('hex'); }
  const { put } = await import('@vercel/blob'); return fort((await put(NOM, b, { access: 'private', contentType: 'application/octet-stream', cacheControlMaxAge: 60, ...(etag ? { ifMatch: etag, allowOverwrite: true } : { allowOverwrite: false }) })).etag);
}
