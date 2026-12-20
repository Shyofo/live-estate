// Accès commun à Stream Estate et écriture sûre des fichiers. La clé reste dans .env.
import { existsSync, renameSync, writeFileSync } from 'node:fs';
import { setTimeout as dodo } from 'node:timers/promises';
if (existsSync('.env')) process.loadEnvFile('.env');
const key = process.env.STREAM_ESTATE_KEY?.trim(), base = process.env.STREAM_ESTATE_URL || 'https://api-v2.stream.estate';
export const cle = !!key;

// écrit à côté puis renomme : un fichier n'est jamais lu à moitié écrit
export function ecrire(f, v) {
  const t = `${f}.${process.pid}.tmp`; writeFileSync(t, typeof v === 'string' ? v : JSON.stringify(v, null, 1));
  for (let i = 0; ; i++) try { renameSync(t, f); return; } catch (e) { if (i > 20) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50); } // Windows refuse tant qu'un lecteur a le fichier ouvert
}
// Les coordonnées des annonceurs ne servent pas à la carte : on ne les garde pas.
export const sansContacts = v => Array.isArray(v) ? v.map(sansContacts) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => !/contact|e-?mail|phone/i.test(k)).map(([k, x]) => [k, sansContacts(x)])) : v;

async function appel(criteria, size, page = 1) {
  const r = await fetch(base + '/properties', { method: 'POST', signal: AbortSignal.timeout(30000), headers: { 'X-API-KEY': key, 'Content-Type': 'application/json', Accept: size ? 'application/json' : 'application/vnd.api+json' }, body: JSON.stringify({ criteria, paginationType: 'PAGE', page, size }) });
  const t = await r.text(); if (!r.ok) throw Error(`Stream Estate répond ${r.status}`); return { d: JSON.parse(t), credits: Number(r.headers.get('x-credits-charged')) };
}
// size 0 : gratuit, ne rend qu'un total
export async function compter(criteria) { const { d } = await appel(criteria, 0), n = d.meta?.totalItems; if (!Number.isInteger(n)) throw Error('Stream Estate : total illisible'); return n; }
// facturé au résultat : à n'appeler qu'après avoir réservé la somme (voir veille.mjs)
export async function acheter(criteria, n, surCredits) {
  const out = []; for (let p = 1; p <= Math.ceil(n / 100); p++) { const { d, credits } = await appel(criteria, Math.min(100, n), p); surCredits?.(credits); out.push(...(Array.isArray(d) ? d : Object.values(d).find(Array.isArray) || [])); } return sansContacts(out);
}
// parmi ces biens, lesquels répondent au critère ? On compte par moitiés : peu d'appels, tous gratuits.
export async function lesquels(ids, critere = {}) {
  const cherche = async l => { const k = await compter({ ...critere, property: { ...critere.property, id: { in: l } } }); if (!k) return []; if (k === l.length) return l; if (l.length === 1) return []; await dodo(120); const m = l.length >> 1; return [...await cherche(l.slice(0, m)), ...await cherche(l.slice(m))]; };
  const out = []; for (let i = 0; i < ids.length; i += 100) out.push(...await cherche(ids.slice(i, i + 100))); return out;
}
