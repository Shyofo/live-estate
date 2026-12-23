// Relève les annonces du secteur sur les sites d'agences ouverts à la lecture automatique.
// npm run collecte            lit les plans de sites, puis les annonces nouvelles ou vues il y a plus de 20 h
// npm run collecte -- relire  réinterprète les pages déjà enregistrées, sans rien télécharger
// Règles : robots.txt respecté, une page par seconde et par site, arrêt du site s'il refuse. Aucune protection n'est contournée.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';
import { ecrire } from './api.mjs';

const UA = 'Mozilla/5.0 (compatible; CollecteurPersonnel/0.1)', dodo = ms => new Promise(r => setTimeout(r, ms)), JOUR = 864e5;
const SECTEUR = /bouscat|cauderan|caud%C3%A9ran|33110|33200/i;
// nom, hôte, adresses d'annonces ; tout : le plan ne cite pas la commune, on la lit dans la page
export const SITES = [
  ['SAFTI', 'www.safti.fr', /\/annonces\/(achat|location)\/(appartement|maison)\/[^/]+\/\d+$/],
  ['Absolute Habitat', 'www.absolutehabitat.com', /\/fiches\//],
  ['Century 21 Kadima', 'www.century21-kadima-cauderan-bordeaux.com', /\/detail\/\d+/, true],
  ['Orpi', 'www.orpi.com', /\/annonce-(vente|location)-(maison|appartement)/],
  ['iad', 'www.iadfrance.fr', /\/annonce\/(maison|appartement)[^/]*\/r\d+$/],
  ['Cadre d’Envies', 'cadredenvies.fr', /\/(vente|location)\/.+\/(maison|appartement|villa)\/.*\d+-[^/]+$/],
  ['Le Petit Agent', 'www.lepetitagent.fr', /\/(vente|location)\/.+\/(maison|appartement|villa)\/.*\d+-[^/]+\/?$/],
  ['Cabinet Bedin', 'www.cabinet-bedin.com', /\.com\/(maison|appartement)-[^/]*-[vl]\d+-\d+$/],
  ['Lamy', 'www.lamy-immobilier.fr', /\/(appartement|maison)[^/]*-(gb|fl)\d+$/],
  ['Alpierre', 'www.alpierreimmobilier.fr', /\/details-(?!le\+quartier)/],
  ['Archipel', 'www.archipel-immobilier.fr', /\/(vente|location)\/.+\/\d+-(maison|appartement)\/.*\d+-[^/]+\/?$/],
  ['Maison Bonaparte', 'www.bonaparte-artdevivre.com', /\/fr\/properties\//],
  ['Mansion Aquitaine', 'mansion-aquitaine.fr', /\/biens\//],
  ['33e Avenue', 'www.33-avenue.fr', /\/propriete\//],
  ['Homki', 'homki-immobilier.com', /\/nos-biens\//]
];

/* --- lecture d'une page --- */
const entites = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', euro: '€', eacute: 'é', egrave: 'è', agrave: 'à', ecirc: 'ê', ccedil: 'ç', sup2: '²', rsquo: '’', ocirc: 'ô', icirc: 'î', acirc: 'â', ucirc: 'û', ugrave: 'ù', iuml: 'ï', Eacute: 'É', Egrave: 'È', Agrave: 'À', lsquo: '‘', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', ndash: '–', mdash: '—', hellip: '…', deg: '°', oelig: 'œ' };
const clair = s => String(s ?? '').replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&(\w+);/g, (m, n) => entites[n] ?? m).replace(/[\s\u00a0\u202f]+/g, ' ').trim();
const nombre = s => { const n = parseFloat(String(s ?? '').replace(/[\s\u00a0\u202f]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')); return Number.isFinite(n) && n > 0 ? n : null; };
const sansContact = s => s.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '').replace(/(?:\+33|0)\s?[1-9](?:[\s.-]?\d{2}){4}/g, '').replace(/ {2,}/g, ' ').trim();
const meta = (t, n) => clair(t.match(new RegExp(`<meta[^>]*(?:name|property)=["']${n}["'][^>]*content="([^"]*)"`, 'i'))?.[1] ?? t.match(new RegExp(`<meta[^>]*content="([^"]*)"[^>]*(?:name|property)=["']${n}["']`, 'i'))?.[1]);
const plats = (o, out = []) => { if (Array.isArray(o)) o.forEach(v => plats(v, out)); else if (o && typeof o === 'object') { out.push(o); Object.values(o).forEach(v => plats(v, out)); } return out; };
const BIEN = /^(Apartment|House|SingleFamilyResidence|Residence|Accommodation)$/, est = (o, re) => [o['@type']].flat().some(x => re.test(x));

export function lirePage(html, url, site) {
  const ld = [...html.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/gi)].flatMap(m => { try { return plats(JSON.parse(m[1])); } catch { return []; } });
  const corps = html.replace(/<(script|style|svg|head|noscript)\b[\s\S]*?<\/\1>/gi, ' '), tout = clair(corps.replace(/<[^>]+>/g, '|')).replace(/[|\s]*\|[|\s]*/g, '|');
  const fin = tout.search(/\|[^|]{0,40}(biens? similaires?|annonces? similaires?|ces biens|autres biens|biens? qui (?:pourrai|pour)|vous aimerez|à proximité de ce bien|dans le même secteur)/i), texte = fin > 800 ? tout.slice(0, fin) : tout;
  const titre = (meta(html, 'og:title') || clair(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1])).replace(/\s*(?:[|]|- (?=Century 21|33e Avenue)).*$/i, ''), chemin = decodeURIComponent(url).replace(/^https?:\/\/[^/]+/, ''), desc = (meta(html, 'og:description') || meta(html, 'description')).replace(/Century 21 Kadima Caud[ée]ran/gi, 'l’agence'), tete = `${titre} ${desc}`, u = decodeURIComponent(url);
  const b = ld.find(o => est(o, BIEN) && (o.floorSize || o.numberOfRooms)) || ld.find(o => est(o, BIEN)) || {}, offre = ld.find(o => est(o, /^Offer$/) && nombre(o.price ?? o.priceSpecification?.price)), fiche = ld.find(o => est(o, /RealEstateListing/)) || {};
  const champ = re => nombre(texte.match(re)?.[1]);
  const val = (...res) => { for (const r of res) for (const s of [tete, texte]) { const m = s.match(r); if (m) return nombre(m[1]); } return null; };
  const location = /location|louer|\/fl\d|-l\d+-\d+$|-fl\d+$/i.test(u.replace(/^https?:\/\/[^/]+/, '')) || /LeaseOut/i.test(JSON.stringify(offre || fiche).slice(0, 4000)) || (!/vente|vendre|achat|acheter/i.test(u + titre) && /à louer|location/i.test(titre)), deal = location ? 'location' : 'vente';
  const prixOk = n => n && (location ? n >= 150 && n <= 15000 : n >= 20000 && n <= 9e6);
  let prix = nombre(offre?.price ?? offre?.priceSpecification?.price); if (!prixOk(prix)) prix = [tete, texte].flatMap(s => [...s.matchAll(/(\d{1,3}(?:[ .]\d{3})+|\d{3,7})(?:,\d{2})? ?\|? ?€/g)].map(m => nombre(m[1]))).find(prixOk) ?? null;
  const m2 = nombre(b.floorSize?.value ?? b.floorSize) ?? champ(/\|Surface(?: habitable)?(?: \(m²\))?[ :]*\|[ :]*(\d+(?:[.,]\d+)?)/i) ?? (site === 'Maison Bonaparte' ? champ(/\|(\d+)\|m2 int[ée]rieur/i) : null) ?? val(/Surface habitable(?: \(m²\))?[ :|]*(\d+(?:[.,]\d+)?) ?m/i, /Surface (?:totale|loi carrez)[ :|]*(\d+(?:[.,]\d+)?) ?m/i, /(\d{2,3}(?:[.,]\d+)?) ?\|? ?m(?:²|2|\|2)/i, /\|Surface\|(\d+(?:[.,]\d+)?)/i);
  const pieces = nombre(b.numberOfRooms?.value ?? b.numberOfRooms) ?? champ(/\|Nombre de pi[èe]ces?\|(\d+)/i) ?? champ(/\|(\d+)\|pi[èe]ces?(?:\(s\))?\|/i) ?? val(/(\d+) ?pi[èe]ce/i, /Nombre de pi[èe]ces?[ :|]*(\d+)/i, /\bT(\d)\b/), chambres = nombre(b.numberOfBedrooms) ?? champ(/\|Nombre de chambres?\|(\d+)/i) ?? champ(/\|Chambres?[ :]*\|[ :|]*(\d{1,2})\|/i) ?? champ(/\|(\d{1,2})\|chambres?\|/i) ?? val(/(?<![\d.,])(\d{1,2}) ?(?:chambres?|ch\.)/i);
  const genre = texte.match(/\|Type de (?:bien|logement)[ :]*\|[ :|]*(maison|villa|appartement|duplex|studio)/i)?.[1] || ''; const type = /\/(maison|villa)s?\//i.test(chemin) && /maison|villa|[ée]choppe/i.test(titre + ' ' + desc) ? 'Maison' : /appartement|duplex|studio/i.test(genre) ? 'Appartement' : /maison|villa/i.test(genre) ? 'Maison' : /apartment/i.test([b['@type']].flat().join()) || /appartement|\bT\d\b|studio/i.test(chemin + ' ' + titre) && !/maison|villa|[ée]choppe/i.test(titre) ? 'Appartement' : /maison|villa|[ée]choppe|house|residence/i.test(`${chemin} ${titre} ${b['@type']}`) ? 'Maison' : /appartement/i.test(desc) ? 'Appartement' : null;
  const cp = b.address?.postalCode || ld.find(o => est(o, /PostalAddress/) && SECTEUR.test(o.postalCode) && o !== ld.find(a => est(a, /Agent/))?.address)?.postalCode || chemin.match(/(?<!\d)33(?:110|200)(?!\d)/)?.[0] || texte.match(/\((33\d{3})\)/)?.[1] || tete.match(/(?<!\d)33(?:110|200)(?!\d)/)?.[0] || null;
  const quartier = /caud[ée]ran/i.test(titre + ' ' + chemin) || /caud[ée]ran/i.test(desc.slice(0, 300)), bouscat = /bouscat/i.test(b.address?.addressLocality || '') || cp === '33110' || /bouscat/i.test(titre + chemin);
  const geo = html.match(/<div[^>]*data-lat="(4[45]\.\d+)"[^>]*data-lng="(-?\d\.\d+)"/i) || html.match(/propertyMapDatas = \{[^}]*lat: (4[45]\.\d+), lng: (-?\d\.\d+)/i), agenceLat = /data-lat="44\.852196"/.test(geo?.[0] || '');
  const etat = texte.match(/\|\s*(vendu(?:e)?|sous compromis|sous offre|compromis en cours|lou[ée]e?|d[ée]j[àa] lou[ée]|r[ée]serv[ée]|indisponible|n.est plus disponible[^|]*)(?: par [^|]{0,30})?\s*[!.]?\|/i)?.[1] || (/SoldOut|OutOfStock/i.test(offre?.availability || '') ? 'vendu' : null);
  const dpe = texte.match(/(?:DPE|Classe [ée]nergie)\s*[:|]+\s*([A-G])\b(?!\|[B-G]\b)/)?.[1] || texte.match(/Consommation [ée]nergie primaire\|([A-G])\|/i)?.[1] || null, dateDpe = texte.match(/(?:Date du DPE|Date [ée]tablissement Diagnostic [ÉEée]nerg[ée]tique)[ :|]*(\d{2})\/(\d{2})\/(\d{4})/i);
  const photos = site === 'Absolute Habitat' ? [] : [...new Set([meta(html, 'og:image'), ...(site === 'Cadre d’Envies' ? [] : [fiche.image, b.image, b.photo])].flat(2).map(i => typeof i === 'string' ? i : i?.url || i?.contentUrl).filter(Boolean).map(i => i.startsWith('//') ? 'https:' + i : i))].filter(i => /^https:/.test(i) && !/\/image\/private\//.test(i)).slice(0, 10);
  const etage = val(/[ÉE]tage[ :|]*(\d{1,2})\b(?! ?m)/), kwh = val(/(\d{2,3}) ?\*?\|? ?kWh/i);
  return { url, site, deal, type, prix, m2: m2 && m2 > 8 && m2 < 1500 ? m2 : null, pieces: pieces && pieces < 30 ? pieces : null, chambres, etage: type === 'Appartement' ? etage : null, dpe, kwh, ges: val(/(\d{1,3}) ?\*?\|? ?kg/i), dateDpe: dateDpe ? `${dateDpe[3]}-${dateDpe[2]}-${dateDpe[1]}` : null, titre: sansContact(titre), texte: sansContact(clair(fiche.description || b.description || desc)), photos, cp, autre: /terrain|parking|garage [àa]|local commercial|locaux|bureaux?\b|fonds de commerce|immeuble de|colocation|cave [àa]|box\b/i.test(titre) && !/maison|villa|appartement|[ée]choppe|\bT\d\b/i.test(titre) || /\/(terrain|parking|local|bureau)/i.test(chemin), commune: bouscat && !quartier ? 'bouscat' : quartier ? 'cauderan' : cp === '33200' ? 'bordeaux' : null, geo: geo && !agenceLat ? [+geo[1], +geo[2]] : null, publie: fiche.datePosted || null, etat: etat ? etat.toLowerCase() : null };
}

/* --- réseau --- */
async function prendre(u) {
  const r = await fetch(u, { headers: { 'User-Agent': UA, 'Accept-Language': 'fr' }, signal: AbortSignal.timeout(30000) }); let b = Buffer.from(await r.arrayBuffer()); if (b[0] === 0x1f && b[1] === 0x8b) b = gunzipSync(b);
  const jeu = /charset=["']?([\w-]+)/i.exec(r.headers.get('content-type') || '')?.[1] || /charset=["']?([\w-]+)/i.exec(b.subarray(0, 3000).toString('latin1'))?.[1] || 'utf-8'; return { s: r.status, u: r.url, t: new TextDecoder(/8859|1252/.test(jeu) ? 'windows-1252' : 'utf-8').decode(b) };
}
export function interdits(txt) { // règles de « * » : [motif, autorisé ?]
  let on = false, agents = false; const out = [];
  for (const l of txt.split(/\r?\n/)) { const m = l.replace(/#.*/, '').match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/); if (!m) continue; const k = m[1].toLowerCase(); if (k === 'user-agent') { on = agents ? on || m[2] === '*' : m[2] === '*'; agents = true; } else { agents = false; if (on && m[2] && /^(dis)?allow$/.test(k)) out.push([m[2], k === 'allow']); } }
  const re = p => new RegExp('^' + p.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\?\$$/, '$')), regles = out.map(([p, a]) => [re(p), a, p.length]);
  return u => { const { pathname, search } = new URL(u), c = regles.filter(([r]) => r.test(pathname + search)).sort((a, b) => b[2] - a[2] || b[1] - a[1])[0]; return !!c && !c[1]; };
}
const DIR = 'donnees/pages/', fichier = u => DIR + createHash('sha1').update(u).digest('hex').slice(0, 20) + '.html.gz';

async function visiter([site, hote, motif, tout], base, bilan) {
  const b = bilan[site] = { plan: 0, lues: 0, retirees: 0, note: '' }, fin = Date.now() + 8.5 * 60e3;
  try {
    const rb = await prendre(`https://${hote}/robots.txt`); if (rb.s >= 400 && rb.s !== 404) { b.note = 'robots.txt refusé'; return; } const regles = rb.s === 200 ? rb.t : '', non = interdits(regles); if (non(`https://${hote}/`)) { b.note = 'lecture interdite'; return; }
    let plans = [...regles.matchAll(/^sitemap:\s*(\S+)/gim)].map(m => m[1]); if (!plans.length) plans = [`https://${hote}/sitemap.xml`]; const vus = new Set(), trouve = new Map(); let n = 0, complet = true;
    while (plans.length) { const u = plans.shift(); if (vus.has(u)) continue; if (n++ >= 25) { complet = false; break; } vus.add(u); await dodo(700); const r = await prendre(u); if (r.s !== 200) { complet = false; continue; }
      const L = [...r.t.matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*([^<\]\s]+)[\s\S]*?(?=<loc>|$)/gi)].map(m => [m[1].replace(/&amp;/g, '&'), m[0].match(/<lastmod>\s*([^<\s]+)/i)?.[1]]);
      if (/<sitemapindex/i.test(r.t)) plans.push(...L.map(l => l[0]).filter(x => !/image|video|blog|article|prix|tag|category|author/i.test(x))); else for (const [x, d] of L) if (motif.test(x) && (tout || SECTEUR.test(x)) && !non(x)) trouve.set(x, d || null); }
    b.plan = trouve.size; const now = new Date().toISOString();
    if (complet && trouve.size) for (const a of Object.values(base)) if (a.site === site && !trouve.has(a.url) && !a.retire) { a.retire = now; b.retirees++; } // sorti du plan : l'agence l'a retiré
    const file = [...trouve].filter(([u, d]) => { const a = base[u]; return !a || a.retire || Date.now() - Date.parse(a.lu) > 20 * 36e5 || d && Date.parse(d) > Date.parse(a.lu); }).sort((x, y) => !!base[x[0]] - !!base[y[0]] || String(y[1] || '').localeCompare(String(x[1] || '')));
    for (const [u, d] of file) {
      if (Date.now() > fin) { b.note += `${file.length - b.lues} à lire au prochain passage `; break; } await dodo(1000); const r = await prendre(u); b.lues++;
      if ([401, 403, 429].includes(r.s)) { b.note += `le site refuse (${r.s}), arrêt`; break; }
      const av = base[u] || { vuLe: now }, perdu = r.s === 404 || r.s === 410 || new URL(r.u).pathname.replace(/\/$/, '') !== new URL(u).pathname.replace(/\/$/, '') && !motif.test(r.u); if (perdu) { base[u] = { ...av, url: u, site, lu: now, retire: av.retire || now }; b.retirees++; continue; } if (r.s !== 200) continue;
      writeFileSync(fichier(u), gzipSync(r.t)); const p = lirePage(r.t, u, site); base[u] = { ...p, vuLe: av.vuLe, modifie: d, lu: now, retire: null, prixAvant: av.prix && p.prix && av.prix !== p.prix ? [...(av.prixAvant || []), [av.lu, av.prix]] : av.prixAvant || [] };
    }
  } catch (e) { b.note += e.name + ' ' + e.message; }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  mkdirSync(DIR, { recursive: true }); const F = 'donnees/collecte.json', base = existsSync(F) ? JSON.parse(readFileSync(F, 'utf8')) : {}, bilan = {}, garder = () => ecrire(F, base);
  if (process.argv[2] === 'relire') { for (const a of Object.values(base)) if (!a.retire && existsSync(fichier(a.url))) Object.assign(a, lirePage(gunzipSync(readFileSync(fichier(a.url))).toString('utf8'), a.url, a.site)); }
  else { const t = setInterval(garder, 20000); await Promise.all(SITES.map(s => visiter(s, base, bilan))); clearInterval(t); console.table(bilan); }
  garder(); const L = Object.values(base), ici = L.filter(a => a.commune && !a.autre && !a.retire), dispo = ici.filter(a => !a.etat);
  console.log(`${L.length} annonces connues, ${ici.length} en ligne dans le secteur, dont ${dispo.length} disponibles (${dispo.filter(a => a.deal === 'vente').length} ventes, ${dispo.filter(a => a.deal === 'location').length} locations) et ${ici.length - dispo.length} vendues, louées ou réservées`);
}
