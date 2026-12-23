// Trie les annonces relevées : doublons, biens vendus, rapprochement avec l'API, diagnostics publics, signaux d'alerte.
// npm run tri   lit donnees/{collecte,biens,dpe-ademe}.json, écrit donnees/offres.json (local, non publié)
import { existsSync, readFileSync } from 'node:fs';
import { ecrire } from './api.mjs';
import { createHash } from 'node:crypto';
import { estChambre, reunir } from '../src/offres.js';
const lire = (f, d) => existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : d, A = Object.values(lire('donnees/collecte.json', {})), absents = Object.entries(lire('donnees/veille.json', {}).absents || {}).filter(([, a]) => a.n > 1).map(([i]) => i), TOUS = lire('donnees/biens.json', []), API = TOUS.filter(b => !absents.includes(b.id)), AVANT = lire('donnees/offres.json', {}), MAINTENANT = new Date().toISOString(), DPE = lire('donnees/dpe-ademe.json', []), geo = lire('src/secteur-geo.json'), S = lire('tools/zones.json').secteur;
const R = Math.PI / 180, place = (lat, lon) => [(lon - S.lon) * 111320 * Math.cos(S.lat * R), (S.lat - lat) * 111132], med = l => { l = [...l].sort((a, b) => a - b); return l.length ? l[l.length >> 1] : null; };
const contour = f => lire(`tools/${f}.json`).contour.coordinates[0].map(([lon, lat]) => place(lat, lon)), dans = ([x, z], p) => { let o = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) o = !o; return o; }, C = { cauderan: contour('cauderan'), bouscat: contour('bouscat') };
// l'adresse de la page et l'annonce disent « maison » : ils l'emportent sur le reste de la fiche
for (const a of A) if (/\/(maison|villa)s?\//i.test(a.url) && /maison|villa|[ée]choppe/i.test(a.titre + ' ' + a.texte)) a.type = 'Maison';
const ecart = {}, dehors = r => { ecart[r] = (ecart[r] || 0) + 1; return false; };

/* --- 1. écarter ce qui n'est pas un logement disponible et lisible --- */
const ligne = A.filter(a => (a.commune || a.geo) && !a.retire).filter(a => Date.now() - Date.parse(a.lu) < 3 * 864e5 || dehors('non revus depuis trois jours')), lisible = ligne.filter(a => a.autre ? dehors('terrains, parkings, bureaux') : !a.type || !a.prix && !a.etat || !a.m2 ? dehors('fiche incomplète') : a.prix && (a.deal === 'vente' ? a.prix / a.m2 < 800 || a.prix / a.m2 > 14000 : a.prix / a.m2 < 5 || a.prix / a.m2 > 60) ? dehors('prix ou surface incohérents') : true);

/* --- 2. diagnostic public : même consommation, mêmes émissions, même surface --- */
const parConso = {}; for (const d of DPE) (parConso[Math.round(d.conso_5_usages_par_m2_ep)] ??= []).push(d);
for (const a of lisible) {
  if (!a.kwh || !a.ges) continue; const cps = a.commune === 'bouscat' ? ['33110'] : a.cp === '33200' || a.commune ? ['33200'] : [], tol = Math.max(1.2, a.m2 * .025);
  const c = [-1, 0, 1].flatMap(k => parConso[a.kwh + k] || []).filter(d => Math.abs(d.emission_ges_5_usages_par_m2 - a.ges) <= 1 && Math.abs(d.surface_habitable_logement - a.m2) <= tol && cps.includes(d.code_postal_ban) && (d.type_batiment === 'maison') === (a.type === 'Maison') && (!a.dateDpe || d.date_etablissement_dpe === a.dateDpe)), lieux = new Set(c.map(d => d._geopoint));
  a.diag = { n: c.length }; if (c.length && lieux.size === 1 && c[0]._geopoint) { const [lat, lon] = c[0]._geopoint.split(',').map(Number); a.diag = { n: c.length, p: [lat, lon], lettre: c[0].etiquette_dpe, ges: c[0].etiquette_ges, date: c[0].date_etablissement_dpe }; }
}
for (const a of lisible) { const p = a.geo || a.diag?.p; a.p = p ? place(...p) : null; if (a.p) a.commune = dans(a.p, C.bouscat) ? 'bouscat' : dans(a.p, C.cauderan) ? 'cauderan' : 'autre'; else if (a.commune === 'bordeaux') a.commune = 'autre'; }
const ici = lisible.filter(a => a.p && a.commune === 'autre' && (Math.abs(a.p[0]) > S.dx || Math.abs(a.p[1]) > S.dz) ? dehors('hors de Caudéran et du Bouscat') : true);

/* --- 3. regrouper les fiches du même bien --- */
const pareil = (a, b, prix = .03) => a.deal === b.deal && (!a.type || !b.type || a.type === b.type) && Math.abs(a.m2 - b.m2) <= Math.max(1, a.m2 * .012) && a.prix && b.prix && Math.abs(a.prix - b.prix) <= a.prix * prix && (a.commune === 'bouscat') === (b.commune === 'bouscat') && (!a.pieces || !b.pieces || Math.abs(a.pieces - b.pieces) <= 1);
const groupes = []; for (const a of ici) { const g = groupes.find(g => g.some(b => pareil(a, b))); g ? g.push(a) : groupes.push([a]); }
const PRIS = /compromis|offre|vendu|lou|r[ée]serv|dispo/, ventesFinies = groupes.filter(g => g.every(a => a.etat)), dispo = groupes.filter(g => g.some(a => !a.etat)); ecart['vendus, loués ou sous compromis'] = ventesFinies.flat().length; ecart['doublons entre agences'] = dispo.reduce((s, g) => s + g.length - 1, 0);

/* --- 4. rapprocher avec les biens de l'API --- */
const liens = {}, finis = {}, neufs = [];
for (const g of [...dispo, ...ventesFinies]) {
  const b = API.find(b => g.some(a => pareil(a, b, .02))); if (b) { if (g.every(a => a.etat)) finis[b.id] = { etat: g[0].etat, site: g[0].site, url: g[0].url }; else liens[b.id] = [...(liens[b.id] || []), ...g.filter(a => !a.etat).map(a => ({ url: a.url, site: a.site }))]; } else if (g.some(a => !a.etat)) neufs.push(g);
}

/* --- 4 bis. fiches de l'API : essais publiés par erreur, et même bien publié deux fois --- */
const ecartes = API.filter(b => /^\W*test\b/i.test(b.titre)).map(b => b.id), fusions = {}, rang = { verifie: 0, probable: 1, approche: 2, defaut: 3 }, parBien = {};
for (const b of API) if (!ecartes.includes(b.id) && !finis[b.id] && !estChambre(b) && b.pieces) (parBien[[b.deal, b.type, b.prix, b.m2, b.pieces, b.commune].join()] ??= []).push(b);
for (const g of Object.values(parBien)) { const [a, ...r] = g.sort((x, y) => rang[x.sur] - rang[y.sur] || y.photos.length - x.photos.length), m = r.filter(b => (b.etage == null || a.etage == null || b.etage === a.etage) && (b.sur === 'defaut' || a.x !== null && b.x !== null && Math.hypot(a.x - b.x, a.z - b.z) < 200)); if (m.length) fusions[a.id] = m.map(b => b.id); }
// même bien saisi deux fois, parfois en maison puis en appartement : même prix, même surface, et le même texte ou les mêmes photos
const mots = b => b.mots ??= new Set((b.texte || '').toLowerCase().match(/[\p{L}\d]{3,}/gu) || []), vues = b => b.vues ??= new Set(b.photos.map(p => p.split('?')[0].split('/').at(-1)));
const communs = (a, b) => [...a].filter(x => b.has(x)).length, copie = (a, b) => { const n = Math.min(mots(a).size, mots(b).size); return communs(vues(a), vues(b)) >= 3 || n >= 25 && communs(mots(a), mots(b)) / Math.max(mots(a).size, mots(b).size) >= .85; };
const pris = new Set(Object.values(fusions).flat()), libres = API.filter(b => !ecartes.includes(b.id) && !finis[b.id] && !pris.has(b.id) && !estChambre(b)).sort((x, y) => rang[x.sur] - rang[y.sur] || y.photos.length - x.photos.length);
for (const [i, a] of libres.entries()) if (!pris.has(a.id)) for (const b of libres.slice(i + 1)) if (!pris.has(b.id) && a.deal === b.deal && a.prix === b.prix && Math.abs(a.m2 - b.m2) <= 1 && (b.etage == null || a.etage == null || b.etage === a.etage) && copie(a, b)) { fusions[a.id] = [...(fusions[a.id] || []), b.id, ...(fusions[b.id] || [])]; delete fusions[b.id]; pris.add(b.id); }
for (const id in liens) { const garde = Object.keys(fusions).find(k => fusions[k].includes(id)); if (garde) { liens[garde] = [...(liens[garde] || []), ...liens[id]]; delete liens[id]; } }

/* --- 5. signaux d'alerte : des raisons de vérifier, jamais une accusation --- */
const cours = {}; for (const b of [...API, ...neufs.map(g => g[0])]) if (!estChambre(b)) (cours[b.deal + b.type] ??= []).push(b.prix / b.m2); for (const k in cours) cours[k] = med(cours[k]);
const PHRASES = [[/western union|moneygram|mandat cash|transcash|pcs mastercard|coupon recharge/i, 'demande un moyen de paiement inhabituel'], [/(?:virement|acompte|caution|paiement|loyer)[^.]{0,50}avant (?:la |toute )?visite|r[ée]servation[^.]{0,40}(?:virement|acompte)/i, 'demande de l’argent avant la visite'], [/(?:je suis|propri[ée]taire|actuellement)[^.]{0,40}(?:[àa] l.[ée]tranger|hors de france)/i, 'propriétaire annoncé à l’étranger'], [/whats ?app[^.]{0,20}(?:uniquement|seulement|exclusivement)|(?:uniquement|seulement|exclusivement)[^.]{0,30}whats ?app/i, 'contact uniquement par messagerie privée']];
const alertes = b => { const out = [], r = b.prix / b.m2 / cours[b.deal + b.type], t = `${b.titre} ${b.texte}`; if (r < .6 && b.m2 > 20 && !estChambre(b) && !/viager|coloc|nue.propri[ée]t[ée]|usufruit|occup[ée]|[àa] r[ée]nover|travaux|r[ée]habilit/i.test(t)) out.push(`prix au m² inférieur de ${Math.round((1 - r) * 100)} % à la médiane des offres relevées`); for (const [re, n] of PHRASES) if (re.test(t)) out.push(n); return out; };

/* --- 6. fiches au format de la carte --- */
const connu = new Map((AVANT.offres || []).flatMap(o => o.annonces.map(a => [a.url, o.id]))), donnes = new Set(); // un bien garde son numéro quand une agence s'ajoute ou s'en va
const numero = g => { let id = g.map(x => connu.get(x.url)).find(i => i && !donnes.has(i)) || 'r' + createHash('sha1').update(g.map(x => x.url).sort()[0]).digest('hex').slice(0, 12); while (donnes.has(id)) id += 'b'; donnes.add(id); return id; };
const offres = neufs.map(g => {
  const v = g.filter(a => !a.etat), a = [...v].sort((x, y) => !!y.p - !!x.p || y.photos.length - x.photos.length || y.texte.length - x.texte.length)[0], d = v.find(x => x.diag?.lettre)?.diag, p = v.find(x => x.p)?.p, dedans = p && Math.abs(p[0]) < S.dx - 10 && Math.abs(p[1]) < S.dz - 10, pris = g.find(x => x.etat);
  return { id: numero(g), deal: a.deal, type: a.type, prix: a.prix, charges: null, m2: a.m2, terrain: null, pieces: a.pieces, chambres: v.find(x => x.chambres)?.chambres ?? null, etage: a.etage ?? null, dernier: false, dpe: d?.lettre || v.find(x => x.dpe)?.dpe || null, ges: d?.ges || null, annee: null, plus: [], titre: a.titre, texte: a.texte, photos: a.photos, agences: [...new Set(v.map(x => x.site))], annonces: v.map(x => ({ url: x.url, site: x.site })), vu: a.lu, publie: v.map(x => x.publie).filter(Boolean).sort()[0] || null, x: dedans ? +p[0].toFixed(1) : null, z: dedans ? +p[1].toFixed(1) : null, commune: a.commune, bat: null, jumeau: null, sur: dedans ? 'approche' : 'defaut', origine: 'agence', secteur: a.commune === 'bouscat' ? 'Le Bouscat' : a.commune === 'cauderan' ? 'Caudéran' : 'Bordeaux 33200', preuve: d ? { date: d.date } : null, conflit: pris ? `${pris.site} l’indique « ${pris.etat} »` : null };
});
const suspects = {}; for (const b of [...API, ...offres]) { const s = alertes(b); if (b.conflit) s.push(b.conflit); if (s.length) suspects[b.id] = s; }

/* --- 7. mémoire : première apparition, anciens prix, départs --- */
const sortie = { releve: A.map(a => a.lu).sort().at(-1) || null, offres, liens, finis, fusions, ecartes: [...ecartes, ...absents], suspects, perimes: Object.keys(lire('donnees/veille.json', {}).prixChanges || {}) }, suivi = {}, premier = !AVANT.suivi, vivants = new Set();
for (const b of reunir(TOUS, { ...sortie, suivi: {} })) { const s = AVANT.suivi?.[b.id]; vivants.add(b.id); suivi[b.id] = s ? { le: s.le, prix: b.prix, avant: s.prix === b.prix ? s.avant : [...(s.avant || []), [MAINTENANT, s.prix]].slice(-10) } : { le: premier ? null : MAINTENANT, prix: b.prix }; }
for (const [i, s] of Object.entries(AVANT.suivi || {})) if (!vivants.has(i) && Date.now() - Date.parse(s.parti || MAINTENANT) < 60 * 864e5) suivi[i] = { ...s, parti: s.parti || MAINTENANT };
ecrire('donnees/offres.json', { ...sortie, suivi });
console.log(ligne.length, 'annonces d’agences en ligne'); console.table(ecart); console.log(`${offres.length} biens en plus de l’API (${offres.filter(o => o.deal === 'vente').length} ventes, ${offres.filter(o => o.deal === 'location').length} locations), ${Object.keys(liens).length} déjà connus, ${Object.keys(finis).length} biens de l’API à retirer`);
console.log('par commune', offres.reduce((s, o) => (s[o.secteur] = (s[o.secteur] || 0) + 1, s), {}), 'placés', offres.filter(o => o.x !== null).length, '| diagnostic public unique', offres.filter(o => o.preuve).length, 'sur', neufs.filter(g => g.some(a => a.kwh && a.ges)).length, '| médianes €/m²', cours); console.log(Object.values(fusions).flat().length, 'fiches de l’API fusionnées,', ecartes.length, 'écartée(s),', API.filter(estChambre).length, 'chambres,', Object.keys(suspects).length, 'biens à vérifier');
for (const b of [...API, ...offres]) if (suspects[b.id]) console.log('  ', b.deal, b.prix, b.m2 + ' m²', b.titre.slice(0, 50), '|', suspects[b.id].join(', '));
