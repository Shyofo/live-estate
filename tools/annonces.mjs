// Récupère des annonces Stream Estate pour Caudéran et Le Bouscat.
// Seuls les biens localisés à l'adresse ou à la rue sont gardés, pour pouvoir les placer sur la carte.
// npm run annonces          compte seulement les biens disponibles
// npm run annonces -- 10    récupère 10 ventes et 10 locations (facturées au résultat)
// npm run annonces -- zone [bouscat|entre]          récupère tous les biens à l'adresse dans un rond de 350 m, ou entre les deux (facturé au résultat)
// npm run annonces -- zone [bouscat|entre] compter  compte seulement, sans rien facturer
// npm run annonces -- tout locations 234            récupère toutes les locations des deux communes, jamais plus que le plafond indiqué, sans repayer celles qu'on a (ventes : tout ventes N)
// La clé est lue dans .env et n'est jamais envoyée au navigateur ni enregistrée ailleurs.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';

const MAX = 50, zone = process.argv[2] === 'zone', tout = process.argv[2] === 'tout', n = process.argv[2] === undefined || zone || tout ? 0 : Number(process.argv[2]);
const stop = m => { console.error(m); process.exit(1); };
if (!Number.isInteger(n) || n < 0 || n > MAX) stop(`Indique un nombre entier entre 0 et ${MAX}.`);
if (existsSync('.env')) process.loadEnvFile('.env');
const key = process.env.STREAM_ESTATE_KEY?.trim(), base = process.env.STREAM_ESTATE_URL || 'https://api-v2.stream.estate';
if (!key) stop('Clé absente : ouvre .env et colle ta clé après STREAM_ESTATE_KEY=');

// Pour l'API, le code postal 33200 désigne tout Bordeaux : on passe donc par le contour du quartier.
const ZONE = { countryCode: 'FR', in: { uniqueCodes: ['33069'], geoShapes: [JSON.parse(readFileSync(new URL('cauderan.json', import.meta.url), 'utf8')).contour] }, accuracy: ['PRECISE', 'STREET'] };

const CFG = JSON.parse(readFileSync(new URL('zones.json', import.meta.url), 'utf8')), ZONES = CFG.zones, reste = process.argv.slice(3), compter = reste.includes('compter'), nomZone = reste.find(a => a !== 'compter') || 'cauderan', entre = nomZone === 'entre', Z = ZONES[nomZone], LIMITE = entre ? 70 : 40;
if (!Z && !entre && !tout) stop('Zone inconnue : ' + nomZone);
// Le rectangle du secteur moins les deux ronds déjà récupérés, en deux moitiés : l'API ignore les trous d'un polygone.
function moities() {
  const { lat, lon, dx, dz } = CFG.secteur, kx = 111320 * Math.cos(lat * Math.PI / 180), kz = 111132, geo = ([x, z]) => [+(lon + x / kx).toFixed(6), +(lat - z / kz).toFixed(6)], c = k => [(ZONES[k].lon - lon) * kx, (lat - ZONES[k].lat) * kz];
  const arc = ([x, z], haut) => Array.from({ length: 41 }, (_, i) => { const a = i / 40 * Math.PI; return [x + 351 * Math.cos(a), z + (haut ? -1 : 1) * 351 * Math.sin(a)]; }), A = c('cauderan'), B = c('bouscat');
  return [true, false].map(haut => { const l = [[-dx, haut ? -dz : dz], [dx, haut ? -dz : dz], [dx, B[1]], ...arc(B, haut), ...arc(A, haut), [-dx, A[1]]]; if (haut) l.reverse(); l.push(l[0]); return { type: 'Polygon', coordinates: [l.map(geo)] }; });
}
const CERCLE = tout ? null : entre ? { countryCode: 'FR', in: { geoShapes: moities() }, accuracy: ['PRECISE'] } : { in: { centerPoint: { latitude: Z.lat, longitude: Z.lon, radiusKm: 0.35 } }, accuracy: ['PRECISE'] };

async function chercher(type, size, lieu = ZONE, sauf = [], page = 1) {
  const r = await fetch(base + '/properties', {
    method: 'POST', signal: AbortSignal.timeout(30000),
    headers: { 'X-API-KEY': key, 'Content-Type': 'application/json', Accept: size ? 'application/json' : 'application/vnd.api+json' },
    body: JSON.stringify({ criteria: { property: { type: { in: ['FLAT', 'HOUSE'] }, transaction: { type }, locations: lieu, ...(sauf.length ? { id: { nin: sauf } } : {}) } }, paginationType: 'PAGE', page, size })
  });
  const texte = (await r.text()).replaceAll(key, '[clé]');
  if (r.status === 401 || r.status === 403) stop(`Clé refusée (${r.status}). L'API v2 demande une clé v2 : une clé créée pour l'ancienne API ne fonctionne pas.`);
  if (r.status === 402) stop('Crédits épuisés (402). Rien de plus n’a été récupéré.');
  if (!r.ok) stop(`Réponse ${r.status} pour ${type} : ${texte.slice(0, 600)}`);
  return JSON.parse(texte);
}
// Les coordonnées des annonceurs ne servent pas à la carte : on ne les garde pas.
const sansContacts = v => Array.isArray(v) ? v.map(sansContacts) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => !/contact|e-?mail|phone/i.test(k)).map(([k, x]) => [k, sansContacts(x)])) : v;

mkdirSync('donnees', { recursive: true });
if (tout) {
  const nom = process.argv[3], plafond = Number(process.argv[4]), type = { ventes: 'SELL', locations: 'RENT' }[nom], LIEU = { countryCode: ZONE.countryCode, in: ZONE.in }; if (!type || !Number.isInteger(plafond) || plafond < 1) stop('Exemple : npm run annonces -- tout locations 234');
  const F = `donnees/api-${nom}.json`, acquis = () => [...new Set(readdirSync('donnees').filter(f => new RegExp(`(^|-)${nom}\\.json$`).test(f)).flatMap(f => { const j = JSON.parse(readFileSync('donnees/' + f, 'utf8')); return Array.isArray(j) ? j : Object.values(j).find(Array.isArray) || []; }).map(a => a.id))];
  const deja = acquis(); if (deja.length > 100) stop('Plus de 100 biens déjà acquis : l’API n’en exclut que 100, il faut d’abord prévoir un découpage.');
  const reste = (await chercher(type, 0, LIEU, deja)).meta.totalItems; console.log(`${reste} ${nom} à récupérer, ${deja.length} déjà acquises`); if (reste > plafond) stop(`Plus que le plafond de ${plafond} : rien n’a été récupéré.`);
  const avant = existsSync(F) ? JSON.parse(readFileSync(F, 'utf8')) : [], brut = []; for (let page = 1; brut.length < reste && page <= Math.ceil(reste / 100); page++) { const l = sansContacts(await chercher(type, 100, LIEU, deja, page)); brut.push(...(Array.isArray(l) ? l : Object.values(l).find(Array.isArray))); writeFileSync(F, JSON.stringify([...new Map([...avant, ...brut].map(a => [a.id, a])).values()], null, 1)); }
  console.log(`${brut.length} ${nom} reçues, enregistrées dans ${F}`);
} else if (zone) {
  const types = [['ventes', 'SELL'], ['locations', 'RENT']], totaux = await Promise.all(types.map(([, t]) => chercher(t, 0, CERCLE).then(d => d.meta.totalItems)));
  console.log(`Dans la zone : ${totaux[0]} ventes, ${totaux[1]} locations`);
  if (!compter && totaux.some(t => t > MAX) || !compter && totaux[0] + totaux[1] > LIMITE) stop('Plus de ' + LIMITE + ' biens : rien n’a été récupéré, pour ne pas dépenser plus que prévu.');
  if (!compter) for (const [i, [nom, t]] of types.entries()) if (totaux[i]) writeFileSync(`donnees/${nomZone === 'cauderan' ? 'zone' : nomZone}-${nom}.json`, JSON.stringify(sansContacts(await chercher(t, totaux[i], CERCLE)), null, 1));
} else for (const [nom, type] of [['ventes', 'SELL'], ['locations', 'RENT']]) {
  const d = sansContacts(await chercher(type, n)), f = `donnees/${nom}${n ? '' : '-comptage'}.json`;
  writeFileSync(f, JSON.stringify(d, null, 1));
  const liste = Array.isArray(d) ? d : d.data ?? d.items ?? [];
  // le format à plat ne donne pas de total, seul le comptage (JSON:API) l'indique
  console.log(n ? `${nom} : ${liste.length} récupérées, enregistrées dans ${f}` : `${nom} : ${d.meta?.totalItems ?? 'total non indiqué'} disponibles`);
}
