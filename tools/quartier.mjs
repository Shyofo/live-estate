// Prépare le secteur réel Caudéran, Le Bouscat et l'espace entre les deux, pour la carte 3D. Limites : tools/zones.json
// node tools/quartier.mjs          retélécharge la géographie (IGN BD TOPO, OpenStreetMap) puis place les biens
// node tools/quartier.mjs reperes  retélécharge seulement les noms de lieux
// node tools/quartier.mjs biens    replace seulement les biens de donnees/
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { ecrire } from './api.mjs';

const action = process.argv[2], CFG = JSON.parse(readFileSync('tools/zones.json', 'utf8')), Z = CFG.secteur;
if (action && !['reperes', 'biens'].includes(action)) { console.error('Action inconnue : ' + action); process.exit(1); }
const { lat: LAT, lon: LON, dx: DX, dz: DZ } = Z; // centre et demi-dimensions en mètres
const KX = 111320 * Math.cos(LAT * Math.PI / 180), KZ = 111132, r1 = v => Math.round(v * 10) / 10;
const loc = ([lon, lat]) => [r1((lon - LON) * KX), r1(-(lat - LAT) * KZ)];
const BB = [LAT - DZ / KZ, LON - DX / KX, LAT + DZ / KZ, LON + DX / KX].map(v => v.toFixed(6)).join(',');
const GEO = 'src/secteur-geo.json', COPIE = 'donnees/osm-secteur.json';
const aire = p => p.reduce((s, [x, z], i) => { const [a, b] = p[(i + 1) % p.length]; return s + x * b - a * z; }, 0) / 2;
const dedans = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
const distSeg = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(a[0] + t * dx - x, a[1] + t * dz - z); };
const distPoly = (x, z, p) => dedans(x, z, p) ? 0 : Math.min(...p.map((a, i) => distSeg(x, z, a, p[(i + 1) % p.length])));

async function ign(couche, bb = BB) { // par pages de 5000, limite du service
  const tout = new Map();
  for (let debut = 0; ; debut += 5000) {
    const q = new URLSearchParams({ SERVICE: 'WFS', VERSION: '2.0.0', REQUEST: 'GetFeature', TYPENAMES: 'BDTOPO_V3:' + couche, OUTPUTFORMAT: 'application/json', SRSNAME: 'EPSG:4326', COUNT: 5000, STARTINDEX: debut, SORTBY: 'cleabs', BBOX: bb + ',urn:ogc:def:crs:EPSG::4326' });
    const r = await fetch('https://data.geopf.fr/wfs/ows?' + q, { signal: AbortSignal.timeout(120000) }); if (!r.ok) throw Error(couche + ' ' + r.status); const d = await r.json();
    for (const f of d.features) tout.set(f.id, f); if (debut + 5000 < d.numberMatched) continue;
    if (tout.size !== d.numberMatched) throw Error(`${couche} incomplet : ${tout.size} sur ${d.numberMatched}`); return [...tout.values()];
  }
}
// lieux connus dans la zone, et directions des lieux voisins (IGN)
async function reperes() {
  const nom = n => /^Poste/.test(n) ? 'La Poste' : /^Commissariat/.test(n) ? 'Commissariat' : /Mairie de Quartier/.test(n) ? 'Mairie de Caudéran' : n.replace('Élémentaire ', '').replace('Primaire ', '').replace('EHPAD ', '');
  const centre = g => { const p = polys(g).flatMap(c => c[0]), q = p.length ? p : [g.coordinates.flat(2).slice(0, 2)]; return loc([q.reduce((s, a) => s + a[0], 0) / q.length, q.reduce((s, a) => s + a[1], 0) / q.length]); };
  const large = [...await ign('zone_d_activite_ou_d_interet'), ...await ign('zone_d_activite_ou_d_interet', '44.836,-0.582,44.841,-0.576')].filter(f => f.properties.toponyme).map(f => ({ n: f.properties.toponyme, k: f.properties.nature, p: centre(f.geometry) }));
  const trouve = (cherche, n) => { const l = large.find(q => q.n === cherche); if (!l) throw Error('repère absent : ' + cherche); return { n, x: l.p[0], z: l.p[1] }; };
  const communes = (await ign('zone_d_habitation', '44.82,-0.67,44.89,-0.57')).filter(f => Z.communes.includes(f.properties.toponyme) && f.properties.nature === 'Lieu-dit habité').map(f => { const [x, z] = centre(f.geometry); return { n: f.properties.toponyme, x, z }; });
  const vus = new Set(); return {
    lieux: large.filter(({ n, k, p }) => !/retraite/.test(k) && Math.abs(p[0]) < DX - 5 && Math.abs(p[1]) < DZ - 5 && !vus.has(n + p) && vus.add(n + p)).map(({ n, k, p }) => ({ n: nom(n), k: /Culte/.test(k) ? 'eglise' : /Mairie/.test(k) ? 'mairie' : /Espace/.test(k) ? 'parc' : /Enseign|Coll/.test(k) ? 'ecole' : 'service', x: p[0], z: p[1] })),
    vers: [...Z.vers.map(v => trouve(...v)), ...communes]
  };
}
// limite de la commune du Bouscat, tracée au sol
async function limite() {
  const q = new URLSearchParams({ SERVICE: 'WFS', VERSION: '2.0.0', REQUEST: 'GetFeature', TYPENAMES: 'BDTOPO_V3:commune', OUTPUTFORMAT: 'application/json', SRSNAME: 'EPSG:4326', CQL_FILTER: "code_insee='33069'" });
  const r = await fetch('https://data.geopf.fr/wfs/ows?' + q, { signal: AbortSignal.timeout(60000) }); if (!r.ok) throw Error('commune ' + r.status); return polys((await r.json()).features[0].geometry).map(c => anneau(c[0]));
}
async function osm() {
  const q = `[out:json][timeout:60];(node["natural"="tree"](${BB});way["leisure"~"swimming_pool|park|garden|pitch|track"](${BB});way["landuse"="grass"](${BB}););out geom;`;
  // serveur public souvent chargé : trois essais, de plus en plus espacés
  for (let essai = 1; ; essai++) {
    const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: new URLSearchParams({ data: q }), headers: { 'User-Agent': 'projet-carte-local/0.1' }, signal: AbortSignal.timeout(90000) });
    if (r.ok) { const e = (await r.json()).elements; writeFileSync(COPIE, JSON.stringify(e)); return e; }
    if (existsSync(COPIE)) { console.warn('OpenStreetMap ' + r.status + ' : copie locale utilisée (' + COPIE + ')'); return JSON.parse(readFileSync(COPIE, 'utf8')); }
    if (essai === 3) return osmDirect();
    if (![429, 502, 503, 504].includes(r.status)) throw Error('OpenStreetMap ' + r.status);
    await r.body?.cancel(); await new Promise(k => setTimeout(k, essai * 6000));
  }
}
// secours si Overpass est indisponible : l'API officielle d'OpenStreetMap, pour ce seul rectangle
async function osmDirect() {
  const [a, b, c, d] = BB.split(',').map(Number), N = 3, tous = new Map(), f = v => v.toFixed(6);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { // une case après l'autre, pour ménager ce service public
    const r = await fetch(`https://api.openstreetmap.org/api/0.6/map.json?bbox=${f(b + (d - b) * i / N)},${f(a + (c - a) * j / N)},${f(b + (d - b) * (i + 1) / N)},${f(a + (c - a) * (j + 1) / N)}`, { headers: { 'User-Agent': 'projet-carte-local/0.1' }, signal: AbortSignal.timeout(90000) }); if (!r.ok) throw Error('OpenStreetMap ' + r.status);
    for (const e of (await r.json()).elements) tous.set(e.type + e.id, e);
  }
  const l = [...tous.values()], pts = new Map(l.filter(e => e.type === 'node').map(e => [e.id, e])); console.warn('Overpass indisponible : API OpenStreetMap utilisée');
  const e = l.filter(e => e.type === 'node' ? e.tags?.natural === 'tree' : e.type === 'way' && (/^(swimming_pool|park|garden|pitch|track)$/.test(e.tags?.leisure || '') || e.tags?.landuse === 'grass')).map(e => e.type === 'node' ? e : { type: 'way', id: e.id, tags: e.tags, geometry: e.nodes.map(n => pts.get(n)).filter(Boolean).map(n => ({ lon: n.lon, lat: n.lat })) });
  writeFileSync(COPIE, JSON.stringify(e)); return e;
}
// anneau local, sans point final ni points confondus, toujours dans le même sens
function anneau(c) { let p = c.map(loc).filter((a, i, l) => !i || Math.hypot(a[0] - l[i - 1][0], a[1] - l[i - 1][1]) > .25); while (p.length > 1 && Math.hypot(p[0][0] - p.at(-1)[0], p[0][1] - p.at(-1)[1]) < .25) p.pop(); return aire(p) < 0 ? p.reverse() : p; }
const polys = g => g.type === 'MultiPolygon' ? g.coordinates : g.type === 'Polygon' ? [g.coordinates] : [];
const lignes = g => g.type === 'MultiLineString' ? g.coordinates : g.type === 'LineString' ? [g.coordinates] : [];

if (action === 'reperes' && existsSync(GEO)) {
  const g = { ...JSON.parse(readFileSync(GEO, 'utf8')), ...await reperes() }; writeFileSync(GEO, JSON.stringify(g)); console.log(g.lieux, g.vers);
} else if (action !== 'biens' || !existsSync(GEO)) {
  const [bat, routes, veg, o, noms] = await Promise.all([ign('batiment'), ign('troncon_de_route'), ign('zone_de_vegetation'), osm(), reperes()]);
  const batiments = bat.flatMap(({ geometry, properties: q }) => polys(geometry).map(c => ({ p: anneau(c[0]), o: c.slice(1).map(anneau).filter(x => x.length > 2), h: q.hauteur ?? 4, f: q.nombre_d_etages || 0, l: q.nombre_de_logements || 0, u: { 'Résidentiel': 'r', 'Commercial et services': 'c', Annexe: 'a', Religieux: 'e' }[q.usage_1] || 'i', t: (q.materiaux_de_la_toiture || '')[0] || '' }))).filter(b => b.p.length > 2 && b.p.every(([x, z]) => Math.abs(x) < DX - 2 && Math.abs(z) < DZ - 2) && Math.abs(aire(b.p)) > 4);
  const geo = {
    sources: 'Bâtiments, rues et bois : IGN BD TOPO (Licence Ouverte). Arbres, parcs et piscines : © les contributeurs OpenStreetMap (ODbL).', dx: DX, dz: DZ, ...noms, limite: await limite(), batiments,
    rues: routes.filter(x => +x.properties.position_par_rapport_au_sol >= 0).flatMap(({ geometry, properties: q }) => lignes(geometry).map(c => ({ p: c.map(loc), w: q.largeur_de_chaussee || 3, i: +q.importance || 6, n: q.nom_collaboratif_gauche || '' }))),
    bois: veg.flatMap(x => polys(x.geometry).map(c => anneau(c[0]))),
    arbres: o.filter(e => e.type === 'node').map(e => loc([e.lon, e.lat])),
    verts: o.filter(e => e.type === 'way' && (['park', 'garden', 'pitch', 'track'].includes(e.tags.leisure) || e.tags.landuse === 'grass') && e.geometry?.length > 3).map(e => ({ k: e.tags.leisure || 'grass', p: anneau(e.geometry.map(g => [g.lon, g.lat])) })),
    piscines: o.filter(e => e.tags?.leisure === 'swimming_pool' && e.geometry).map(e => anneau(e.geometry.map(g => [g.lon, g.lat]))).filter(p => p.length > 2)
  };
  writeFileSync(GEO, JSON.stringify(geo)); console.log('géographie', Object.entries(geo).filter(([, v]) => Array.isArray(v)).map(([k, v]) => k + ' ' + v.length).join(', '));
}

/* --- placer les biens, en restant prudent --- */
const geo = JSON.parse(readFileSync(GEO, 'utf8')), lire = f => existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : [];
const niveaux = b => Math.max(b.f, Math.floor((b.h + .6) / 2.8), 1);
const bruts = [...new Map(['zone', 'bouscat', 'entre'].flatMap(f => [...lire(`donnees/${f}-ventes.json`), ...lire(`donnees/${f}-locations.json`)]).concat(lire('donnees/api-ventes.json'), lire('donnees/api-locations.json')).map(a => [a.id, a])).values()].filter(a => a.property.pricing?.displayed && a.property.area?.displayed && a.property.body?.title);
// l'annonce ne donne pas d'adresse : rue, quartier ou commune seulement ; ou le point est hors de la carte 3D
const precis = a => a.property.location.accuracy === 'PRECISE' && !!a.property.location.geometry?.coordinates, rueSeule = a => a.property.location.accuracy === 'STREET' && !!a.property.location.geometry?.coordinates, surPlan = (x, z) => Math.abs(x) < DX - 5 && Math.abs(z) < DZ - 5;
const contour = JSON.parse(readFileSync('tools/cauderan.json', 'utf8')).contour.coordinates[0].map(loc), commune = (x, z) => geo.limite.some(p => dedans(x, z, p)) ? 'bouscat' : dedans(x, z, contour) ? 'cauderan' : 'autre';
// Un même point pour des maisons et des appartements sans rapport est une position par défaut, pas une adresse.
const cle = a => a.property.location.geometry?.coordinates?.join() ?? a.id, types = {}; for (const a of bruts) if (precis(a)) (types[cle(a)] ??= new Map()).set(a.property.area.displayed + ' ' + a.property.pricing.displayed, a.property.propertyType); // un même bien publié deux fois ne compte qu'une fois
const AILLEURS = new RegExp(CFG.ailleurs, 'i'), TEXTE = new RegExp(CFG.texteAilleurs, 'i');
// le titre nomme une des deux communes alors que le point est dans l'autre
const NOMS = { cauderan: /caud[ée]ran/i, bouscat: /bouscat/i }, contredit = (t, c) => c !== 'autre' && !NOMS[c].test(t) && Object.keys(NOMS).some(k => k !== c && NOMS[k].test(t));
// rue donnée comme adresse du bien dans le texte (« situé rue… ») : distance entre cette rue et le point de l'annonce
const net = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(), VOIES = { r: 'rue', av: 'avenue', bd: 'boulevard', pl: 'place', all: 'allee', imp: 'impasse', crs: 'cours', pas: 'passage' }, RUES = {};
for (const r of geo.rues) if (r.n) (RUES[net(r.n).split(' ').map((m, i) => i ? m : VOIES[m] || m).join(' ')] ??= []).push(r.p);
function ecartAdresse(texte, x, z) {
  const t = net(texte) + ' '; let d = null;
  for (const n in RUES) if (n.includes(' ') && new RegExp(`(situee?s?|adresse du bien|au|sise?|si) (a |au |sur |le |la |l |\\d+ )*${n} `).test(t)) d = Math.min(d ?? 1e9, ...RUES[n].flatMap(p => p.slice(1).map((q, i) => distSeg(x, z, p[i], q))));
  return d;
}
const biens = bruts.map(a => {
  const p = a.property, u = p.unit || {}, [x, z] = p.location.geometry?.coordinates ? loc(p.location.geometry.coordinates) : [0, 0], flouPar = !precis(a) && !rueSeule(a) ? 'zone' : !surPlan(x, z) ? 'dehors' : null, maison = p.propertyType === 'HOUSE', et = u.floor ?? (u.groundFloor ? 0 : null), m2 = p.area.displayed;
  const c = geo.batiments.map((b, i) => ({ i, b, d: distPoly(x, z, b.p), s: aire(b.p) })).filter(({ b, d, s }) => {
    if (d > 15 || b.u === 'a' || b.u === 'e' || s < 25 || b.h < 2.4) return false;
    if (maison) return b.u === 'r' && b.l <= 3 && b.h < 12 && s * niveaux(b) > m2 * .6;
    return (b.l > 1 || b.u !== 'r' && s > 80 || s * niveaux(b) > m2 * 1.7) && (et === null || niveaux(b) > et) && s > m2 * .35;
  }).sort((a, b) => a.d - b.d);
  // sûr : le point est sur le bâtiment ou tout près, et aucun autre candidat n'est aussi proche
  const com = flouPar === 'zone' ? (p.location.city?.uniqueCode === '33069' ? 'bouscat' : 'cauderan') : commune(x, z), ecart = flouPar ? null : ecartAdresse(p.body.title + ' . ' + p.body.description, x, z), flou = flouPar || new Set(types[cle(a)]?.values()).size > 1 || AILLEURS.test(p.body.title) || contredit(p.body.title, com) || TEXTE.test(p.body.description || '') || ecart > 150;
  // probable : étage élevé, et un seul immeuble assez haut dans les 60 m
  const hauts = maison || flou || !precis(a) || ecart > 40 || !(et >= 3) ? [] : geo.batiments.map((b, i) => ({ i, b, d: distPoly(x, z, b.p) })).filter(({ b, d }) => d < 60 && b.u !== 'a' && b.u !== 'e' && aire(b.p) > m2 && b.h >= et * 2.8 + 2);
  const ok = !flou && precis(a) && !(ecart > 40) && (maison || et !== null) && c[0] && c[0].d <= 6.2 && (!c[1] || c[0].d === 0 && c[1].d > 0 || c[1].d - c[0].d > 2.5), agences = {}; for (const q of a.publishers || []) agences[q.agencyName || (/INDIVIDUAL/.test(q.publisherType) ? 'Particulier' : 'Annonceur')] = 1;
  const sc = u.diagnostic?.scores || {};
  return {
    id: a.id, deal: p.transaction.type === 'RENT' ? 'location' : 'vente', type: maison ? 'Maison' : 'Appartement', prix: p.pricing.displayed, charges: p.pricing.rental?.rent?.includesCharges ?? null, m2, terrain: p.area.land?.value ?? null, pieces: u.rooms ?? null, chambres: u.bedrooms ?? null, etage: maison ? null : et, dernier: /(?:\d|[eè]me|ᵉ)\s*[^ ]{0,4}\s+et dernier [ée]tage/i.test(p.body.description || ''),
    dpe: sc.ENERGY_CONSUMPTION?.rating ?? null, ges: sc.CARBON_EMISSIONS?.rating ?? null, annee: p.building?.constructionYear ?? null, plus: [['ascenseur', p.amenities?.elevator], ['balcon', u.balcony], ['terrasse', u.terrace], ['jardin', u.garden], ['cave', u.cellar], ['parking', u.parking?.total > 0], ['piscine', p.amenities?.swimmingPool], ['meublé', u.furnished === true || u.furnished === 'FURNISHED']].filter(e => e[1]).map(e => e[0]),
    titre: p.body.title, texte: p.body.description, photos: (p.pictures || []).map(q => q.url).filter(v => /^https:\/\//.test(v)).slice(0, 12), agences: Object.keys(agences), annonces: (a.listings || []).filter(l => !l.expiredAt).map(l => ({ url: /^https:\/\//.test(l.url || '') ? l.url : null, site: l.source?.slug ?? null, prix: l.price ?? l.pricing?.displayed ?? null })), vu: (a.listings || []).map(l => l.lastSeenAt).filter(Boolean).sort().at(-1) || p.updatedAt, publie: (a.listings || []).map(l => l.publishedAt).filter(Boolean).sort()[0] || null, x: flouPar ? null : x, z: flouPar ? null : z, flouPar, quartier: p.location.neighborhood?.name ?? null, particulier: (a.publishers || []).some(q => /INDIVIDUAL/.test(q.publisherType)), commune: com, bat: ok ? c[0].i : hauts.length === 1 ? hauts[0].i : null, jumeau: null, sur: ok ? (c[0].d < 1 ? 'verifie' : 'probable') : hauts.length === 1 ? 'probable' : flou ? 'defaut' : 'approche', hauts: hauts.map(q => `${r1(q.d)}m h${q.b.h} ${q.b.l}log`), dist: c[0] ? r1(c[0].d) : null, autres: c.length
  };
});
// deux fiches au même endroit, même surface et même étage : sans doute le même bien
for (const a of biens) if (a.sur !== 'defaut') a.jumeau = biens.find(b => b !== a && b.deal === a.deal && b.m2 === a.m2 && (a.etage !== null && b.etage === a.etage || b.prix === a.prix) && b.x === a.x && b.z === a.z)?.id ?? null;
ecrire('donnees/biens.json', JSON.stringify(biens.map(({ hauts, ...b }) => b)));
console.log(biens.length + ' biens, ' + biens.filter(b => b.bat !== null).length + ' rattachés à un bâtiment');
for (const b of biens) console.log([b.deal.slice(0, 3), b.type.slice(0, 3), b.prix, b.m2 + 'm2', (b.pieces ?? '?') + 'p', 'ét ' + b.etage, 'DPE ' + b.dpe, `(${b.x},${b.z})`, b.sur, JSON.stringify(b.hauts), b.bat === null ? '' : 'bat ' + JSON.stringify({ ...geo.batiments[b.bat], p: undefined, o: undefined }), 'd ' + b.dist, b.autres + ' cand', b.photos.length + ' ph', b.agences.join('/'), b.annonces.length + ' ann', b.annonces.filter(a => a.url).length + ' url', b.titre.slice(0, 50)].join(' | '));
