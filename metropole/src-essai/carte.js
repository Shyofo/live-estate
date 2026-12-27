// La carte de la métropole. Reprend la carte d'origine (src/cauderan.js) : mêmes filtres, liste, fiche et gestes ; la ville, les noms, la recherche et les prix groupés sont nouveaux.
import { BufferGeometry, Float32BufferAttribute, Mesh, MeshBasicMaterial, Shape, ShapeGeometry, Vector2, Vector3 } from 'three';
import { createStage, situer } from './stage.js';
import { creerVille } from './ville.js';
import { chercher, creerIndex, rueProche } from './recherche.js';
import { euro, heures } from './data.js';
import { reunir } from './offres.js';

const SUR_LE_WEB = true, BIENS = []; let recu = null;
const json = async (f, n = 0) => { try { const r = await fetch('ville/' + f); if (!r.ok) throw Error(r.status); return await r.json(); } catch (e) { if (n > 2) throw e; await new Promise(k => setTimeout(k, 800 * 2 ** n)); return json(f, n + 1); } };
// plan : morceaux et communes ; bats : anciens numéros de bâtiment ; places : biens situés depuis l'agrandissement
let plan = null, bats = [], places = {}, pres = {}; const fond = Promise.all([json('carte.json').then(p => { plan = p; }), json('bats.json').then(b => { bats = b; }), json('places.json').then(p => { ({ places, pres } = p); })]).catch(e => { console.error(e); });
// annonces relevées dans toute la métropole ; le texte et les photos arrivent par paquets, à l'ouverture d'une fiche
let relevees = []; const releve = json('annonces.json').then(d => { relevees = d.biens; }).catch(e => { console.error(e); });
function ajouter(l) { if (!plan) return l; const la = new Set(l.flatMap(b => b.annonces.map(a => a.url))), ids = new Set(l.map(b => b.id)), T = Date.now(); const mieux = new Set(relevees.filter(b => b.sur !== 'defaut').flatMap(b => b.annonces.map(a => a.url))); l = l.filter(b => !(b.origine === 'agence' && b.sur === 'defaut' && b.annonces.some(a => mieux.has(a.url)))); la.clear(); for (const b of l) for (const a of b.annonces) la.add(a.url); return [...l, ...relevees.filter(b => !ids.has(b.id) && !b.annonces.some(a => la.has(a.url))).map(b => ({ ...b, nouveau: !!b.publie && T - Date.parse(b.publie) < 3 * 864e5 }))]; }
const paquets = new Map(), paquet = n => { if (!paquets.has(n)) paquets.set(n, json('annonces/' + n + '.json').catch(e => { paquets.delete(n); throw e; })); return paquets.get(n); };
async function completer(l) { if (l.paquet == null || l.entier) return; try { const d = (await paquet(l.paquet))[l.id], b = byId(l.id); if (!b || !d) return; Object.assign(b, d, { entier: true }); if (chosen === b.id) { const y = $('.panel').scrollTop, dedansFiche = fiche.contains(document.activeElement), avant = fiche.querySelector('.photos'); remplir(b); if (st?.inside && $('#entrer')) $('#entrer').textContent = 'Revenir dehors'; if (dedansFiche) fiche.focus({ preventScroll: true }); $('.panel').scrollTop = y; if (st?.town.homes[b.id]) ensoleiller(); } } catch (e) { console.warn('Texte indisponible', e); } }

const $ = s => document.querySelector(s), R = Math.PI / 180, url = new URLSearchParams(location.search);
const map = $('.map'), canvas = $('#maquette'), form = $('#filtres'), fiche = $('#fiche'), liste = $('#liste'), veil = $('.veil'), hour = $('#heure'), tags = $('#prix');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const SECT = { lat: 44.8599, lon: -0.6067 };
/* communes : « cauderan », « bouscat » et « autre » (le reste de Bordeaux) gardent leurs anciens noms, les liens existants marchent toujours */
const slug = n => n === 'Bordeaux' ? 'autre' : n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^l[ea] /, '').replace(/[^a-z]+/g, '-'), CADRES = { cauderan: { x: -529, z: 567, dist: 960 }, bouscat: { x: 529, z: -567, dist: 960 } };
const nomZone = id => id === 'cauderan' ? 'Caudéran' : id === 'autre' ? 'Bordeaux' : plan?.communes.find(c => slug(c.n) === id)?.n.replace(/'/g, '’') || (id === 'bouscat' ? 'Le Bouscat' : id || 'Bordeaux'), idZone = v => v === plan.communes.length ? 'cauderan' : slug(plan.communes[v]?.n || 'Bordeaux');
// Caudéran est un quartier de Bordeaux : choisir Bordeaux le montre aussi
const dansZone = (l, id) => !id || l.commune === id || id === 'autre' && l.commune === 'cauderan';
function remplirZones(garde) { const c = form.zone, choix = c.value || garde || '', n = {}; for (const l of BIENS) if (l.commune) n[l.commune] = (n[l.commune] || 0) + 1; const ids = Object.keys(n).sort((a, b) => (b === 'autre') - (a === 'autre') || (b === 'cauderan') - (a === 'cauderan') || nomZone(a).localeCompare(nomZone(b), 'fr')); if (choix && !ids.includes(choix) && !recu) ids.push(choix); const cle = ids.join(); if (c.dataset.cle !== cle) { c.dataset.cle = cle; c.replaceChildren(new Option('Toutes', ''), ...ids.map(i => new Option(nomZone(i), i))); } c.value = ids.includes(choix) ? choix : ''; }
// passe des positions de l'ancienne carte au nouveau terrain
function situerBiens(l) { for (const b of l) { const p = plan && places[b.id]; if (b.flouPar === 'dehors' && p) { Object.assign(b, { commune: idZone(p.v), sur: p.sur, flouPar: null }); if (p.sur !== 'defaut') Object.assign(b, { x: p.x, z: p.z }); b.bat = null; if (p.bat) { b.bat = p.bat[0]; b.lieu = p.bat.slice(1); } } else if (typeof b.bat === 'number') { const q = bats[b.bat]; if (q) { b.bat = q[0]; b.lieu = q.slice(1); } else { b.bat = null; if (b.sur !== 'defaut') b.sur = b.x == null ? 'defaut' : 'approche'; } } const q = pres[b.id]; if (b.sur !== 'defaut' && plan && q && q[0] && Math.hypot(q[3] - b.x, q[4] - b.z) < 3) { b.rue = q[0]; b.repere = { n: q[1], d: q[2] }; if (b.commune === 'autre') b.commune = idZone(q[5]); } if (!plan && b.sur !== 'defaut') { b.sur = 'defaut'; b.bat = null; } } return l; }
let st, pile = !!history.state?.fiche, chosen = null, shown = BIENS, cam, tagEls = {}, look = 0, soleil = [], cible = null;

/* --- textes : les annonces viennent de l'extérieur, tout est échappé --- */
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
let parId = new Map(); const byId = id => parId.get(id), prix = l => euro(l.prix) + (l.deal === 'location' ? ' par mois' : ''), m2 = n => n.toLocaleString('fr-FR') + '\u00a0m²';
const surface = l => l.type === 'Chambre' && l.m2 > 25 ? `Logement partagé de ${m2(l.m2)}` : m2(l.m2);
const ordre = { verifie: 0, probable: 1, approche: 2, defaut: 3 };
const signe = l => [l.sur, l.bat, l.x, l.z, l.etage, l.dernier, l.deal].join(); // ce qui se voit en 3D
function preparer() {
parId = new Map(BIENS.map(l => [l.id, l]));
for (const l of BIENS) { if (l.jumeau && byId(l.jumeau)?.dernier) l.dernier = true; l.nom = l.type === 'Chambre' ? /co-?loc|co-?living/i.test(l.titre + l.texte) ? 'Chambre en colocation' : 'Chambre' : `${l.type} ${l.pieces ? l.pieces + (l.pieces > 1 ? '\u00a0pièces' : '\u00a0pièce') : ''}`.trim(); }
BIENS.sort((a, b) => b.nouveau - a.nouveau || !!b.photos.length - !!a.photos.length || ordre[a.sur] - ordre[b.sur] || a.prix - b.prix);
}
preparer();
const COURT = { verifie: 'Immeuble identifié', probable: 'Immeuble probable', approche: 'Position approximative', defaut: 'Sans position fiable' };
const sansLieu = l => l.sur === 'defaut' && (l.origine || l.flouPar);
const court = l => sansLieu(l) ? `${l.secteur || nomZone(l.commune)}, ${l.flouPar === 'dehors' ? 'position à préciser' : 'adresse non précisée'}` : l.type === 'Maison' ? COURT[l.sur].replace('Immeuble', 'Maison').replace('identifié', 'identifiée') : COURT[l.sur];
const LONG = {
  verifie: 'Le point de l’annonce tombe sur ce bâtiment, et sa taille correspond au bien.', probable: 'C’est le bâtiment le plus proche du point indiqué qui correspond à l’étage et à la surface. À confirmer avec l’agence.',
  approche: 'Le bien est près du cercle. Les données ne permettent pas de désigner un bâtiment.', defaut: 'Plusieurs annonces sans rapport partagent le même point, ou l’annonce cite un autre secteur. Ce bien n’est donc pas placé sur la carte.'
};
const metres = d => d < 1000 ? Math.round(d / 10) * 10 + '\u00a0m' : (d / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + '\u00a0km';
const etage = n => n === 0 ? 'Rez-de-chaussée' : n === 1 ? '1er étage' : n + 'e étage';

/* --- filtres et liste --- */
const BUDGET = { location: [700, 900, 1200, 1500], vente: [200000, 300000, 450000, 600000, 900000] };
function budgets(keep) { const d = form.projet.value; form.max.disabled = !d; form.max.innerHTML = `<option value="">${d ? 'Sans limite' : 'Choisir un projet'}</option>` + (BUDGET[d] || []).map(n => `<option value="${n}">${euro(n)}</option>`).join(''); form.max.value = (BUDGET[d] || []).includes(+keep) ? keep : ''; }
const TRIS = { prix: (a, b) => a.prix - b.prix, cher: (a, b) => b.prix - a.prix, surface: (a, b) => b.m2 - a.m2, m2: (a, b) => a.prix / a.m2 - b.prix / b.m2 }, tri = $('#tri');
const trier = () => { if (TRIS[tri.value]) shown = [...shown].sort(TRIS[tri.value]); };
tri.addEventListener('change', () => { if (!tri.value) lister(); else trier(); afficher(); adresse(); });
const filtre = l => { const f = form; return (!f.projet.value || l.deal === f.projet.value) && (!f.type.value || l.type === f.type.value) && (+f.pieces.value === 1 || (l.pieces || 0) >= +f.pieces.value) && (!f.max.value || l.prix <= +f.max.value); };
function lister(move) {
  const f = form; shown = BIENS.filter(l => dansZone(l, f.zone.value) && filtre(l));
  trier(); $('#compte').innerHTML = SUR_LE_WEB && !recu ? 'Chargement des annonces' : shown.length ? `${shown.length}\u00a0${shown.length > 1 ? 'biens' : 'bien'} <small>${surCarte().length} sur la carte</small>` : 'Aucun bien avec ces filtres'; $('#raz').hidden = shown.length === BIENS.length; majMobile();
  afficher();
  adresse(); if (!st) return; montrer(); if (move) { cam = accueil(); apply(900); }
}
const etiquette = l => l.alertes ? '<em>À vérifier</em>' : l.nouveau ? '<em class="neuf">Nouveau</em>' : l.ancienPrix > l.prix ? '<em class="neuf">Prix en baisse</em>' : l.prixPerime ? '<em>Prix modifié</em>' : '';
const enListe = l => `<button type="button" data-id="${esc(l.id)}" class="${l.deal}">${l.photos[0] ? `<img src="${esc(l.photos[0])}" alt="" width="300" height="300" loading="lazy">` : '<i></i>'}<strong>${esc(l.nom)}</strong><span>${surface(l)}${l.dpe ? ', DPE\u00a0' + esc(l.dpe) : ''}</span><b>${prix(l)}</b><small>${l.rue ? esc(l.rue) + ', ' + court(l).toLowerCase() : court(l)}</small>${etiquette(l)}</button>`;
let combien = 60, listeVue = ''; // la liste se complète en descendant : des milliers de lignes d'un coup figeraient la page
const suiteListe = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting) && combien < shown.length) { combien += 60; afficher(); } }, { root: null, rootMargin: '900px' });
const lignes = new Map(); // une ligne inchangée est gardée telle quelle : ni photo rechargée, ni focus perdu
function afficher() {
  const ul = $('#biens'), focus = document.activeElement?.closest?.('#biens button'), cleListe = [form.zone.value, form.projet.value, form.type.value, form.pieces.value, form.max.value, tri.value].join(); if (cleListe !== listeVue) { listeVue = cleListe; combien = 60; } const vues = shown.slice(0, combien), la = new Set(vues.map(l => l.id)); for (const id of lignes.keys()) if (!byId(id)) lignes.delete(id);
  const l = vues.map(l => { const h = enListe(l); let o = lignes.get(l.id); if (o?.h !== h) { const li = document.createElement('li'); li.innerHTML = h; lignes.set(l.id, o = { h, li }); } return o.li; });
  const gardes = new Set(l); for (const li of [...ul.children]) if (!gardes.has(li)) li.remove(); l.forEach((li, i) => { if (ul.children[i] !== li) ul.insertBefore(li, ul.children[i] || null); }); suiteListe.disconnect(); if (l.length && combien < shown.length) suiteListe.observe(l.at(-1));
  if (focus && document.activeElement !== focus) ul.querySelector(`[data-id="${focus.dataset.id}"]`)?.focus({ preventScroll: true });
}
const surCarte = () => shown.filter(l => l.sur !== 'defaut');
function montrer() { st.show(surCarte().map(l => l.id), chosen && st.town.homes[chosen] ? chosen : null); etiquettes(); }
// une fiche ouverte ajoute une étape à l'historique : le bouton Retour du navigateur la ferme au lieu de quitter le site
function adresse(ouvre) { const p = new URLSearchParams(); for (const k of ['zone', 'projet', 'type', 'max']) if (form[k].value) p.set(k, form[k].value); if (+form.pieces.value > 1) p.set('pieces', form.pieces.value); if (tri.value) p.set('tri', tri.value); if (chosen) p.set('bien', chosen); try { history[ouvre ? 'pushState' : 'replaceState']({ fiche: pile }, '', '?' + p); } catch {} }
form.addEventListener('submit', e => e.preventDefault());
form.addEventListener('change', e => { if (e.target.name === 'projet') budgets(form.max.value); if (e.target.name === 'zone') oublier(); lister(true); });
$('#raz').addEventListener('click', () => { form.reset(); budgets(); lister(true); form.projet[0].focus(); });
$('#biens').addEventListener('error', e => { if (e.target.tagName === 'IMG') e.target.style.visibility = 'hidden'; }, true);
$('#biens').addEventListener('click', e => { const b = e.target.closest('button'); if (b) choisir(b.dataset.id); });
for (const [n, on] of [['pointerover', true], ['pointerout', false], ['focusin', true], ['focusout', false]]) $('#biens').addEventListener(n, e => { const b = e.target.closest('button'); if (b) montrerSur(b.dataset.id, on); });

/* --- caméra --- */
// cadre un ensemble de biens, sans se laisser tirer par les plus éloignés
function cadrer(l, v, min = 700, serre) {
  const q = (k, t) => { const a = l.map(b => b[k]).sort((a, b) => a - b); return a[Math.round((a.length - 1) * t)]; }, t = l.length > 12 ? serre ?? (st.w < 700 ? .24 : .12) : 0, x0 = q('x', t), x1 = q('x', 1 - t), z0 = q('z', t), z1 = q('z', 1 - t), h = Math.tan(v.fov * R / 2) * 2, vis = mobile.matches ? visible() : [0, 1], larg = st.w / st.h / (vis[1] - vis[0]);
  const u = Math.abs(Math.cos(v.az)), w = Math.abs(Math.sin(v.az)), L = (x1 - x0) * u + (z1 - z0) * w, P = ((z1 - z0) * u + (x1 - x0) * w) * Math.cos(v.pol); return { ...v, dist: clamp(Math.max(L / larg, P) / h / (vis[1] - vis[0]) * 1.12, min, 24000), target: new Vector3((x0 + x1) / 2, 0, (z0 + z1) / 2 + (z1 - z0) * .04) };
}
const VUE_COMMUNES = 9500, deLoin = () => !!cam && !!plan && cam.dist > (st.w < 700 ? VUE_COMMUNES : 6800);
const HOME = () => {
  const n = st.w < 700, id = form.zone.value, z = CADRES[id], v = { az: -26 * R, pol: 50 * R, fov: n ? 38 : 34, ox: 0, oy: -.03 }; if (z && !recu) return { ...v, dist: z.dist, target: new Vector3(z.x + (n ? -50 : -30), 0, z.z + (n ? 150 : 90)) };
  const l = BIENS.filter(b => b.sur !== 'defaut' && dansZone(b, id)); if (l.length) { if (!id) return { ...v, pol: 36 * R, az: -12 * R, dist: n ? 40000 : 31000, target: new Vector3(n ? -300 : 200, 0, n ? -600 : -1100) }; const o = cadrer(l, v, 700, n ? .16 : .06); if (id) o.dist = Math.min(o.dist, n ? 8400 : 6400); return o; } const c = id && plan.lieux.find(q => q.i === 1 && slug(q.n) === id); return { ...v, dist: c ? 3200 : 2800, target: new Vector3(c?.x ?? 0, 0, c?.z ?? 100) };
};
const accueil = () => cible ? vueCible() : HOME(); // tant qu'une recherche est active, on revient à l'endroit cherché
const apply = ms => { const v = st.orbit({ ...cam, oy: (cam.oy || 0) + decal() }); ms ? st.to(v, ms) : (st.stop(), st.set(v)); };
let suit = null; // bien vers lequel la vue doit encore s'ajuster, quand ses voisins seront là
const viser = id => { const k = st.town.homes[id]; if (!k.approx && !(k.pret && st.town.autour(k.x, k.z))) { suit = id; return { az: -26 * R, pol: 46 * R, dist: 190, target: new Vector3(k.x, k.front.y, k.z), fov: 34, ox: 0, oy: -.04 }; } suit = null; return k.approx ? { az: -26 * R, pol: 42 * R, dist: 230, target: new Vector3(k.b.m.elements[12], 4, k.b.m.elements[14]), fov: 34, ox: 0, oy: -.02 } : { ...st.clearOrbit(id, 115), oy: -.04 }; };

/* --- fiche --- */
const ligne = (n, v) => v === null || v === undefined || v === '' ? '' : `<dt>${n}</dt><dd>${esc(v)}</dd>`;
function plages(s) { const out = []; for (const q of s) { const l = out.at(-1); l && q - l[1] < .01 ? l[1] = q + .25 : out.push([q, q + .25]); } return out.filter(p => p[1] - p[0] >= .5).slice(0, 3).map(([a, b]) => `de ${heures(a)} à ${heures(b)}`).join(' puis '); }
function ensoleiller() { // mesuré sur les vrais volumes voisins, une fois tous arrivés
  const k = chosen && st?.town.homes[chosen]; mesure = null; if (k?.vue && !(k.pret && st.town.complet())) { soleil = []; const d = $('#soleil'); if (d) d.textContent = ''; etat(); return; } if (k?.vue) mesure = chosen; soleil = k?.vue ? st.sunHours(chosen) : []; const d = $('#soleil'); if (d) d.textContent = soleil.length ? `${heures(soleil.length / 4)} sur cette façade le 21\u00a0juin${plages(soleil) ? ', ' + plages(soleil) : ''}` : 'Pas de soleil direct sur cette façade le 21 juin'; etat();
}
let mesure = null; const TITRE = document.title;
// la ville prévient : un bien a son vrai bâtiment, ou tout ce qu'on regarde est arrivé
function arrive() { if (!chosen || !st) return; const k = st.town.homes[chosen]; if (!k?.pret || k.approx) return; const b = $('#entrer'); if (b) b.disabled = false; if (!st.inside && suit === chosen && st.town.autour(k.x, k.z) && !('moving' in canvas.dataset)) { cam = viser(chosen); apply(800); } if (mesure !== chosen && st.town.complet()) ensoleiller(); }
function choisir(id, focus = true, etape = focus) {
  const l = byId(id); if (!l) return; if (st?.inside) dehors(true); const ouvre = etape && !chosen; if (ouvre) pile = true; if (!chosen) depuis = feuilleEtat; chosen = id; document.title = `${l.nom}, ${prix(l)} | On se pose`; liste.hidden = true; fiche.hidden = false; remplir(l); completer(l);
  $('.panel').scrollTop = 0; if (focus) fiche.focus({ preventScroll: true }); adresse(ouvre); etat(); const k = st?.town.homes[id];
  if (st) { if (!shown.includes(l)) shown = [...shown, l]; montrer(); if (k) { if (k.pret) k.use?.(0); cam = viser(id); ensoleiller(); } else cam = accueil(); feuille('mi', false); apply(1200); } else feuille('mi', false);
}
function remplir(l) {
  const id = l.id; fiche.className = l.deal;
  const k = st?.town.homes[id], j = l.jumeau && byId(l.jumeau), sites = l.annonces.filter(a => a.url), noms = [...new Set(l.agences)].filter(n => !/^(Annonceur|Proposé par)/.test(n));
  fiche.innerHTML = `<button class="back" type="button"><svg class="croix" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg><span>${mobile.matches && depuis !== 'haut' ? 'Fermer la fiche' : 'Retour aux résultats'}</span></button><button class="deplier" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>Voir toute la fiche</button>${l.photos.length ? `<div class="photos" tabindex="0" role="group" aria-label="Photos de l’annonce">${l.photos.map((p, i) => `<img src="${esc(p)}" alt="Photo ${i + 1} de l’annonce" width="640" height="480" loading="${i ? 'lazy' : 'eager'}">`).join('')}</div>` : ''}
  <h1 id="fiche-nom" class="ts-title">${esc(l.nom)}${l.type === 'Chambre' && l.m2 > 25 ? '' : ', ' + m2(l.m2)}</h1><div><p class="price">${prix(l)}</p><p>${l.deal === 'vente' ? euro(l.prix / l.m2) + ' le m²' : l.charges === true ? 'Charges comprises' : l.charges === false ? 'Hors charges' : 'Charges non précisées'}</p></div>
  ${k?.vue ? `<button id="entrer" class="ts-button" type="button"${k.pret ? '' : ' disabled'}>Voir depuis la fenêtre</button>` : ''}
  ${l.parti ? '<div class="alerte parti"><strong>Cette annonce n’est plus en ligne</strong>Elle quittera la liste quand tu fermeras cette fiche.</div>' : ''}
  ${l.prixPerime ? '<div class="alerte perime"><strong>Le prix a changé</strong>L’annonceur l’a modifié depuis notre relevé. Le nouveau prix est sur l’annonce d’origine.</div>' : ''}
  ${l.alertes ? `<div class="alerte"><strong>À vérifier avant de contacter</strong><ul>${l.alertes.map(a => `<li>${esc(a[0].toUpperCase() + a.slice(1))}</li>`).join('')}</ul></div>` : ''}
  <div class="position"><strong>${court(l)}</strong>${sansLieu(l) ? l.flouPar === 'dehors' ? 'La position de ce bien est encore à vérifier, il n’est donc pas placé sur la carte.' : 'L’annonce ne donne pas d’adresse assez précise pour placer ce bien sur la carte 3D.' : l.preuve && l.sur === 'approche' ? 'Le cercle entoure l’adresse probable, retrouvée en comparant l’annonce à un diagnostic public.' : l.preuve && l.sur === 'probable' ? 'Ce bâtiment a été retrouvé en comparant l’annonce à un diagnostic public. À confirmer avec l’agence.' : LONG[l.sur]}${l.bat !== null && !k?.vue && st ? ' L’étage n’est pas indiqué, la vue depuis la fenêtre n’est donc pas proposée.' : ''}</div>
  <dl>${ligne('Prix précédent', l.ancienPrix && euro(l.ancienPrix))}${ligne('Publié le', l.publie && new Date(l.publie).toLocaleDateString('fr-FR'))}${l.rue ? ligne(l.bat === null ? 'Autour de' : 'Rue proche', l.rue) + ligne('Repère', `${l.repere.n}, à ${l.bat === null ? 'environ ' : ''}${metres(l.repere.d)}`) : ''}${l.type === 'Chambre' && l.m2 > 25 ? ligne('Surface', surface(l)) : ''}${l.particulier ? ligne('Contact', 'annonce publiée par un particulier') : ''}${ligne('Étage', l.etage === null ? null : etage(l.etage) + (l.dernier ? ', le dernier' : ''))}${ligne('Chambres', l.chambres)}${ligne('Terrain', l.terrain && m2(l.terrain))}${ligne('DPE', l.dpe && l.dpe + (l.ges ? `, gaz à effet de serre ${l.ges}` : ''))}${ligne('Contrôle', l.preuve && `un diagnostic public du ${new Date(l.preuve.date).toLocaleDateString('fr-FR')} correspond`)}${ligne('Construction', l.annee)}${ligne('En plus', l.plus.join(', '))}${k?.vue ? '<dt>Soleil</dt><dd id="soleil"></dd>' : ''}</dl>
  ${j ? `<p>Une autre fiche décrit sans doute le même appartement à <b>${euro(j.prix)}</b>. <button class="back" id="jumeau" type="button">Voir cette fiche</button></p>` : ''}
  <details><summary>Texte de l’annonce</summary><p><b>${esc(l.titre)}</b>\n${l.texte == null ? 'Chargement du texte…' : esc(l.texte)}</p></details>
  ${noms.length ? `<div><h2>Annonceurs</h2><ul>${noms.map(n => `<li>${esc(n)}</li>`).join('')}</ul></div>` : ''}
  ${sites.length ? `<div><h2>Annonces d’origine</h2><ul>${sites.slice(0, 8).map(a => `<li><a class="link" href="${esc(a.url)}" target="_blank" rel="noopener noreferrer">Voir sur ${esc(a.site || new URL(a.url).hostname)}</a></li>`).join('')}</ul></div>` : ''}
  <p class="note">Vu en ligne le ${new Date(l.vu).toLocaleDateString('fr-FR')}.</p>`;
  fiche.querySelector('.back').addEventListener('click', retour); fiche.querySelector('.deplier').addEventListener('click', () => feuille('haut')); $('#entrer')?.addEventListener('click', () => st.inside ? dehors() : dedans()); $('#jumeau')?.addEventListener('click', () => choisir(j.id));
  for (const i of fiche.querySelectorAll('.photos img')) i.addEventListener('error', () => i.remove());
}
function fermer() { if (st?.inside) dehors(true); chosen = null; document.title = TITRE; if (pile) { pile = false; history.back(); } fiche.hidden = true; liste.hidden = false; if (retenu) { retenu = false; actualiser(recu); } majBascule(); }
function retour() { const id = chosen; fermer(); lister(); etat(); feuille(depuis === 'haut' ? 'haut' : 'bas'); if (st && cam) { cam = cible ? accueil() : { ...cam, dist: clamp(cam.dist * 3.4, 650, 1000), pol: Math.max(cam.pol, 46 * R), ox: 0, oy: -.03 }; apply(calm.matches ? 0 : 900); } /* on revient à l’endroit cherché, sinon on recule juste assez pour revoir le quartier autour du bien */ if (mobile.matches && depuis !== 'haut') { canvas.focus({ preventScroll: true }); return; } /* au téléphone, on revient sur la carte : rien ne doit faire défiler la liste repliée */ const b = $(`#biens [data-id="${id}"]`) || form.projet[0]; b.focus({ preventScroll: true }); b.scrollIntoView({ block: 'nearest' }); }
addEventListener('popstate', () => { const id = new URLSearchParams(location.search).get('bien'); pile = !!history.state?.fiche; if (id && byId(id)) { if (id !== chosen) choisir(id, true, false); } else if (chosen) retour(); else adresse(); });
function fondu(swap, then) { if (calm.matches) { swap(); then?.(); return; } veil.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, fill: 'forwards' }).onfinish = () => { swap(); veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, fill: 'forwards' }); then?.(); }; }
function dedans() {
  const id = chosen, k = st.town.homes[id]; if (!k?.pret) return; look = 0; suit = null; feuille('bas', false); bascule.hidden = true; st.stop(); st.to({ pos: k.front.clone().addScaledVector(k.n, 9), look: k.front.clone(), fov: 34, ox: 0, oy: 0 }, 900);
  setTimeout(() => fondu(() => { if (chosen !== id) return; st.stop(); st.enter(id); st.set(st.window(id, { back: 1.6, oy: -.04 })); document.body.classList.add('indoors'); $('#sortir').hidden = false; $('#cote').hidden = k.sides < 2; $('#entrer').textContent = 'Revenir dehors'; }, () => chosen === id && st.inside && st.to(st.window(id, { oy: -.04 }), 900)), calm.matches ? 0 : 620);
}
function dehors(now) {
  const f = () => { st.enter(null); montrer(); document.body.classList.remove('indoors'); $('#sortir').hidden = $('#cote').hidden = true; if ($('#entrer')) $('#entrer').textContent = 'Voir depuis la fenêtre'; if (chosen) { feuille('mi', false); cam = viser(chosen); apply(); } majBascule(); };
  if (now) return f(); fondu(f, () => $('#entrer')?.focus({ preventScroll: true }));
}
$('#sortir').addEventListener('click', () => dehors());
$('#cote').addEventListener('click', () => fondu(() => { const k = st.town.homes[chosen]; if (!k || !st.inside) return; look = 0; st.stop(); k.use((k.side + 1) % k.sides); st.enter(chosen); st.set(st.window(chosen, { oy: -.04 })); ensoleiller(); }));
addEventListener('keydown', e => { if (e.key !== 'Escape' || !chosen) return; st?.inside ? dehors() : retour(); });

/* --- prix sur la carte --- */
const PICTO = { // maison ou appartement, lisible d’un coup d’œil
  maison: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 1.5 12H5v9h5v-5.5h4V21h5v-9h3.5L12 3ZM15.5 4H18.5v5.2L15.5 6.6Z"/></svg>',
  immeuble: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="M5 1.5h14V22.5H5ZM7.8 4.5h3v2.6h-3ZM13.2 4.5h3v2.6h-3ZM7.8 9.2h3v2.6h-3ZM13.2 9.2h3v2.6h-3ZM7.8 13.9h3v2.6h-3ZM13.2 13.9h3v2.6h-3ZM10.5 18.6h3v3.9h-3Z"/></svg>'
};
function etiquettes() {
  tags.innerHTML = ''; tagEls = {}; bulles.clear(); lot = null; if (plan) compterCommunes(); st.request();
}
// une étiquette n'est créée que lorsqu'elle devient visible
function creerEtiquette(l) { const b = document.createElement('button'); b.type = 'button'; b.className = l.deal + (l.bat === null ? ' approx' : ''); b.innerHTML = (l.type === 'Maison' ? PICTO.maison : PICTO.immeuble) + esc(euro(l.prix)); b.setAttribute('aria-label', `${l.nom}, ${prix(l)}, ${court(l)}`); b.tabIndex = -1; b.addEventListener('click', () => choisir(l.id)); tags.append(b); return tagEls[l.id] = b; }
/* vus de loin, les biens voisins se regroupent dans un rond : le nombre, et la part à vendre et à louer. Un clic approche. */
const bulles = new Map(); let lot = null;
function grouper() {
  const pas = Math.round(Math.log(cam.dist) / Math.log(1.3)); const bas_ = cam.pol > 1, cle = [pas, chosen, 'moving' in canvas.dataset, bas_ && [cam.az / .3, cam.pol / .12, cam.target.x / cam.dist * 4, cam.target.z / cam.dist * 4].map(Math.round)].join(); if (lot?.cle === cle) return lot;
  const d = 1.3 ** pas, rayon = d * 2 * Math.tan(cam.fov * R / 2) / st.h * 98, l = surCarte().filter(b => b.id !== chosen), seuls = l.length ? [] : l; let g = [];
  // vue rasante : plus un bien est loin de l'œil, plus son groupe est large
  const oeil = [cam.target.x + Math.sin(cam.pol) * Math.sin(cam.az) * d, cam.target.z + Math.sin(cam.pol) * Math.cos(cam.az) * d], ecarte = q => bas_ ? Math.max(1, Math.hypot(q.x - oeil[0], q.z - oeil[1], Math.cos(cam.pol) * d) / d) ** 1.6 : 1;
  if (d < 330) seuls.push(...l); else {
    for (const b of [...l].sort((a, c) => a.id < c.id ? -1 : 1)) { let m = null, e = rayon * ecarte(b); for (const q of g) { const t = Math.hypot(q.x - b.x, q.z - b.z); if (t < e) { e = t; m = q; } } if (m) { m.l.push(b); m.x += (b.x - m.x) / m.l.length; m.z += (b.z - m.z) / m.l.length; } else g.push({ x: b.x, z: b.z, l: [b] }); }
    for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) if (Math.hypot(g[i].x - g[j].x, g[i].z - g[j].z) < rayon * .8 * ecarte(g[i])) { const a = g[i], b = g[j], n = a.l.length + b.l.length; a.x = (a.x * a.l.length + b.x * b.l.length) / n; a.z = (a.z * a.l.length + b.z * b.l.length) / n; a.l.push(...b.l); g.splice(j, 1); j = i; }
    // deux étiquettes qui se recouvriraient à l'écran n'en font qu'une : aucun bien ne disparaît
    const ecran = q => { const p = st.project(new Vector3(q.x, 9, q.z)); q.sx = p.x; q.sy = p.y; q.sz = p.z; }; g.forEach(ecran); const LG = st.w < 700 ? 112 : 124, HT = st.w < 700 ? 56 : 60, garde = [];
    for (const q of g.sort((a, b) => b.l.length - a.l.length)) { const k = q.l.length === 1 ? .7 : 1, m = q.sz > 1 ? null : garde.filter(o => o.l.length > 1 && o.sz < 1 && Math.abs(o.sx - q.sx) < LG * k && Math.abs(o.sy - q.sy) < HT * k).sort((a, b) => Math.hypot(a.sx - q.sx, a.sy - q.sy) - Math.hypot(b.sx - q.sx, b.sy - q.sy))[0]; m ? m.l.push(...q.l) : garde.push(q); } g = garde;
    seuls.push(...g.filter(q => q.l.length === 1).map(q => q.l[0])); g = g.filter(q => q.l.length > 1);
  }
  const la = new Set(); lot = { cle, seuls: new Set([...seuls.map(b => b.id), chosen]), g, de: new Map() };
  for (const q of g) { const cle = q.l.map(b => b.id).sort().join(); la.add(cle); let o = bulles.get(cle); if (!o) { const v = q.l.filter(b => b.deal === 'vente').length, n = q.l.length, e = document.createElement('button'); e.type = 'button'; const lots = v && v < n, min = Math.min(...q.l.map(b => b.prix)); e.className = 'groupe ' + (lots ? 'mixte' : v ? 'vente' : 'location'); e.innerHTML = `<b>${n} biens</b><span>${lots ? `<i class="v">${v}</i><i class="l">${n - v}</i>` : 'dès ' + petitPrix(min) + (v ? '' : ' / mois')}</span>`; e.tabIndex = -1; e.setAttribute('aria-label', `${n} biens, ${[v && `${v} à vendre`, n - v && `${n - v} à louer`].filter(Boolean).join(' et ')}. Approcher`); e.addEventListener('click', () => approcher(q)); tags.append(e); bulles.set(cle, o = { e, w: e.offsetWidth / 2, h: e.offsetHeight / 2 }); } q.o = o; q.p = new Vector3(q.x, 9, q.z); for (const b of q.l) lot.de.set(b.id, o.e); }
  for (const [c, o] of bulles) if (!la.has(c)) { o.e.remove(); bulles.delete(c); } return lot;
}
function approcher(q) { suit = null; const xs = q.l.map(b => b.x), zs = q.l.map(b => b.z), e = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)); cam = { ...cam, dist: clamp(e * 1.9 / Math.min(1, st.w / st.h * 1.3), 250, cam.dist * .52), target: new Vector3((Math.min(...xs) + Math.max(...xs)) / 2, 0, (Math.min(...zs) + Math.max(...zs)) / 2) }; apply(900); }
const montrerSur = (id, on) => { tagEls[id]?.classList.toggle('on', on); lot?.de.get(id)?.classList.toggle('on', on); if (deLoin()) { const c = parId.get(id)?.commune, z = c === 'cauderan' ? 'autre' : c; if (communes.has(z)) { communes.get(z).e.classList.toggle('vise', on); teinter(on ? z : null); } } };
/* vue d'ensemble : une étiquette par commune, avec tous ses biens, même ceux dont l'adresse n'est pas connue. Un clic y descend et filtre la liste. */
const petitPrix = n => n >= 1e6 ? (n / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 2 }) + '\u00a0M€' : n >= 1e4 ? Math.round(n / 1e3) + '\u00a0000\u00a0€' : euro(n);
const communes = new Map(); let loinAvant = null;
function compterCommunes() {
  const f = form, n = new Map(); for (const l of BIENS) if (filtre(l)) { const c = l.commune === 'cauderan' ? 'autre' : l.commune; n.set(c, (n.get(c) || 0) + 1); }
  for (const c of plan.communes) { const id = slug(c.n); let o = communes.get(id); if (!o) { const q = plan.lieux.find(q => q.i === 1 && q.n === c.n) || { x: 0, z: 0 }, e = document.createElement('button'); e.type = 'button'; e.className = 'commune'; e.tabIndex = -1; e.hidden = true; e.innerHTML = '<b></b><span></span>'; e.firstChild.textContent = nomZone(id); e.addEventListener('click', () => { f.zone.value = id; f.zone.dispatchEvent(new Event('change', { bubbles: true })); }); for (const [t, on] of [['pointerenter', true], ['pointerleave', false]]) e.addEventListener(t, () => teinter(on ? id : null)); tags.append(e); communes.set(id, o = { id, e, c, p: id === 'autre' ? new Vector3(1900, 10, 1700) : new Vector3(q.x, 10, q.z) }); }
    if (!o.e.isConnected) tags.append(o.e); const k = n.get(id) || 0; if (o.n !== k) { o.n = k; o.e.lastChild.textContent = k ? k.toLocaleString('fr-FR') + (k > 1 ? ' biens' : ' bien') : 'aucun bien'; o.e.classList.toggle('zero', !k); o.e.disabled = !k; o.e.setAttribute('aria-label', `${nomZone(id)}, ${k} biens. Voir`); o.w = 0; } }
}
// la commune survolée se colore sur la carte
let aplat = null; function teinter(id) { if (aplat?.id === id) return; if (aplat) { aplat.m.removeFromParent(); aplat.m.geometry.dispose(); aplat.m.material.dispose(); aplat = null; } if (id) { const g = new ShapeGeometry(communes.get(id).c.p.map(q => new Shape(q.map(u => new Vector2(u[0], -u[1]))))).rotateX(-Math.PI / 2), m = new Mesh(g, new MeshBasicMaterial({ color: '#ff7a4d', transparent: true, opacity: .34, depthTest: false, depthWrite: false })); m.renderOrder = 5; st.scene.add(m); aplat = { id, m }; } st.request(); }
function placerCommunes(boxes) {
  for (const o of [...communes.values()].sort((a, b) => (b.id === form.zone.value) - (a.id === form.zone.value) || b.n - a.n)) {
    const p = st.project(o.p); o.e.classList.toggle('on', o.id === form.zone.value); if (!o.w) { const h = o.e.hidden; o.e.hidden = false; o.w = o.e.offsetWidth / 2; o.h = o.e.offsetHeight / 2; o.e.hidden = h; }
    const libre = p.z < 1 && [[0, 0], [0, 24], [0, -24], [26, 0], [-26, 0], [0, 44], [0, -44], [48, 14], [-48, 14], [48, -14], [-48, -14]].map(([a, b]) => [p.x + a, p.y + b]).find(([x, y]) => { const c = [x - o.w - 3, y - o.h - 3, x + o.w + 3, y + o.h + 3]; if (c[0] < 0 || c[2] > st.w || c[1] < 0 || c[3] > bas || boxes.some(q => c[0] < q[2] && c[2] > q[0] && c[1] < q[3] && c[3] > q[1])) return false; boxes.push(c); return true; });
    o.e.hidden = !libre; if (libre) o.e.style.transform = `translate(${libre[0].toFixed(1)}px,${libre[1].toFixed(1)}px) translate(-50%,-50%)`;
  }
}
function placer() {
  if (st.inside) return; const loin = deLoin(); if (loin !== loinAvant) { loinAvant = loin; map.classList.toggle('loin', loin); coinsVus = null; if (!loin) { teinter(null); for (const o of communes.values()) o.e.hidden = true; } else { for (const { e } of bulles.values()) e.hidden = true; for (const k in tagEls) if (k !== chosen) tagEls[k].hidden = true; } }
  if (loin) { const boxes = coins(); map.classList.remove('vide'); placerCommunes(boxes); placerReperes(boxes); return; }
  const boxes = coins(), points = [], G = grouper(), pts = surCarte().filter(l => { if (G.seuls.has(l.id)) return true; const b = tagEls[l.id]; if (b && !b.hidden) b.hidden = true; return false; }).map(l => ({ l, p: st.project(l.id === chosen && st.town.homes[l.id].pres || st.town.homes[l.id].top) })).sort((a, b) => (b.l.id === chosen) - (a.l.id === chosen) || a.p.z - b.p.z); let vus = 0;
  if (!chosen) for (const o of reserver()) { const p = st.project(o.pts[o.i]); if (o.k === 'cible') p.y += o.dec[0][1]; boxes.push(Object.assign([p.x - o.w / 2 - 3, p.y - o.h / 2 - 2, p.x + o.w / 2 + 3, p.y + o.h / 2 + 2], { pour: o })); }
  for (const { p: P, o: { e, w, h } } of [...G.g].sort((a, b) => b.l.length - a.l.length)) {
    const p = st.project(P), dedans = p.z < 1 && p.x > -8 && p.x < st.w + 8 && p.y > -8 && p.y < bas + 8, x0 = clamp(p.x, w + 5, st.w - w - 5), y0 = clamp(p.y, h + 5, bas - h - 3);
    const libre = dedans && [[0, 0], [0, 22], [0, -22], [30, 0], [-30, 0], [0, 40], [0, -40], [50, 0], [-50, 0]].map(([a, b]) => [x0 + a, y0 + b]).find(([x, y]) => { const c = [x - w - 3, y - h - 3, x + w + 3, y + h + 3]; if (c[0] < 0 || c[2] > st.w || c[1] < 0 || c[3] > bas || boxes.some(q => !q.pour && c[0] < q[2] && c[2] > q[0] && c[1] < q[3] && c[3] > q[1])) return false; boxes.push(c); return true; });
    e.hidden = !libre; if (libre) { vus++; e.style.transform = `translate(${libre[0].toFixed(1)}px,${libre[1].toFixed(1)}px) translate(-50%,-50%)`; }
  }
  boxes.push(...points);
  for (const { l, p } of pts) {
    let b = tagEls[l.id]; const loinVue = p.z > 1 || p.x < 10 || p.x > st.w - 10 || p.y < 10 || p.y > st.h; if (!b) { if (loinVue) continue; b = creerEtiquette(l); } const w = euro(l.prix).length * 9 + 38; b.hidden = loinVue;
    const r = [p.x - w / 2 - 3, p.y - 50, p.x + w / 2 + 3, p.y - 8], hit = r[0] < 0 || r[2] > st.w || r[1] < 0 || boxes.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]);
    if (hit && boxes.some(q => q.fixe && p.x > q[0] - 9 && p.x < q[2] + 9 && p.y > q[1] - 9 && p.y < q[3] + 9)) b.hidden = true; // rien sous la légende ni sous la barre du soleil
    if (hit && boxes.some(q => q.pour && p.x > q[0] - 11 && p.x < q[2] + 11 && p.y > q[1] - 11 && p.y < q[3] + 11)) b.hidden = true; // un point ne recouvre pas un grand nom, il revient en approchant
    if (!b.hidden) vus++; b.classList.toggle('dot', !!hit); if (!hit) boxes.push(r); else if (!b.hidden) points.push([p.x - 11, p.y - 11, p.x + 11, p.y + 11]); b.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,${hit ? '-50%' : 'calc(-100% - 14px)'})`;
  }
  const rien = !vus && !chosen && !!recu && surCarte().length > 0; if (map.classList.contains('vide') !== rien) map.classList.toggle('vide', rien);
  placerReperes([...boxes, ...points]);
}
$('#revenir').addEventListener('click', () => { const l = surCarte(), n = st.w < 700; oublier(); cam = cadrer(l, { az: -26 * R, pol: 50 * R, fov: n ? 38 : 34, ox: 0, oy: -.03 }, 900); apply(1400); });

/* --- repères : rues, lieux, directions et carte de situation --- */
const noms = []; let cones = [];
const PRES = 1500; // au-delà de cette distance, seuls les grands repères restent
const RANG = { cible: 0, secteur: 1, coin: 2, rue: 3, vers: 5, lieu: 4 }, pinceau = document.createElement('canvas').getContext('2d'), POLICE = { rue: '500 16px Figtree', lieu: '500 17px Gabarito', coin: '500 18px Gabarito', secteur: '600 25px Gabarito' };
const boiteNoms = $('#reperes'), large = (k, t) => { pinceau.font = POLICE[k]; return Math.ceil(pinceau.measureText(t).width) + 2; };
function nommer(k, t, pts, plus = {}) { t = t.replace(/'/g, '’'); const el = document.createElement('div'); el.className = k; el.hidden = true; el.append(t); boiteNoms.append(el); const o = { k, el, pts, i: 0, max: 1e9, rg: 0, w: large(k, t), h: k === 'secteur' ? 28 : 20, ...plus }; noms.push(o); return o; }
const autourDe = w => [[0, 0], [0, 24], [0, -24], [w, 0], [-w, 0], [w, 26], [-w, 26], [w, -26], [-w, -26]], classer = () => noms.sort((a, b) => RANG[a.k] - RANG[b.k] || a.rg - b.rg);
function poserReperes() {
  const poids = ['Bordeaux', 'Mérignac', 'Pessac', 'Talence', 'Bègles', 'Cenon', 'Lormont', 'Villenave-d\'Ornon', 'Le Bouscat', 'Gradignan', 'Bruges', 'Eysines', 'Blanquefort', 'Saint-Médard-en-Jalles', 'Floirac', 'Ambarès-et-Lagrave'];
  for (const l of plan.lieux) if (l.i === 1) { const n = poids.indexOf(l.n), x = l.n === 'Bordeaux' ? 2250 : l.x, z = l.n === 'Bordeaux' ? 2250 : l.z, o = nommer('secteur', l.n, Array(7).fill(new Vector3(x, 20, z)), { min: PRES, max: VUE_COMMUNES, rg: n < 0 ? 99 : n }); const w = o.w / 2 + 34; o.dec = [[0, 0], [0, -42], [0, 42], [w, 0], [-w, 0], [0, -62], [0, 62]]; }
  const c = new Set(plan.communes.map(q => q.n)); for (const l of plan.lieux) if (l.i > 1 && !c.has(l.n)) nommer('coin', l.n[0].toUpperCase() + l.n.slice(1), [new Vector3(l.x, 12, l.z)], { min: 900, max: l.i < 4 ? 7000 : 3600, rg: l.i });
  const el = document.createElement('div'); el.className = 'vers'; el.innerHTML = '<svg viewBox="0 0 16 16"><path d="M8 1l6 13-6-3-6 3z"/></svg>'; el.append('Bordeaux centre, 00,0 km'); boiteNoms.append(el); noms.push({ k: 'vers', el, pts: [], i: 0, max: 5000, rg: 0, w: el.offsetWidth, h: el.offsetHeight, dir: { n: 'Bordeaux centre', x: 2250, z: 2350 } }); classer();
}
// les rues et les lieux arrivent et repartent avec leur morceau de ville
const rues = new Map(), lieuxDe = new Map(); function nomsMorceau(k, n) {
  const partir = o => { o.el.remove(); const i = noms.indexOf(o); if (i >= 0) noms.splice(i, 1); };
  if (!n) { for (const o of lieuxDe.get(k) || []) partir(o); lieuxDe.delete(k); for (const [t, r] of rues) if (r.par.delete(k)) { if (!r.par.size) { partir(r.o); rues.delete(t); } else recoller(r); } return; }
  for (const [t, [i, ...p]] of n.rues) { let r = rues.get(t); if (!r) rues.set(t, r = { par: new Map(), o: nommer('rue', t, []) }); const l = []; for (let j = 0; j < p.length; j += 2) l.push(new Vector3(p[j], 1, p[j + 1])); r.par.set(k, l); r.o.imp = Math.min(r.o.imp ?? 9, i); r.o.max = r.o.imp > 3 ? PRES : 4500; recoller(r); }
  lieuxDe.set(k, n.lieux.map(([t, s, x, z]) => { const grand = s === 'eglise' || s === 'mairie', o = nommer('lieu', t, grand ? Array(9).fill(new Vector3(x, s === 'eglise' ? 22 : 14, z)) : [new Vector3(x, 13, z)], { max: s === 'service' ? 700 : s === 'ecole' ? 1000 : s === 'parc' ? 1200 : PRES, rg: grand ? 0 : s === 'parc' ? 1 : 2 }); if (grand) o.dec = autourDe(o.w / 2 + 12); if (t === 'Parc Bordelais' || t === 'Jardin Public') o.max = 3600; return o; })); classer();
}
function recoller(r) { const o = r.o, tenu = o.pts[o.i], p = [...r.par.values()].flat(), m = p.reduce((s, q) => s.add(q), new Vector3()).divideScalar(p.length); o.pts = p.sort((a, b) => a.distanceTo(m) - b.distanceTo(m)); o.i = tenu ? Math.max(0, p.indexOf(tenu)) : 0; o.rg = o.imp * 1000 - Math.min(900, p.length); }
// les directions partent de l'endroit regardé, avec la distance qui reste
function diriger(o) {
  const { x, z, n } = o.dir, c = cam.target, dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), u = dx / d, w = dz / d, L = d < cam.dist * 1.1 + 300 ? 0 : cam.dist * .75, t = `${n}, ${metres(d)}`;
  o.pts = L < 40 ? [] : [1, .9, .8, .7, .6, .5, .42, .35].map(f => new Vector3(c.x + u * L * f, 6, c.z + w * L * f)); o.vers = new Vector3(u, 0, w).multiplyScalar(Math.max(12, cam.dist * .04)); if (o.el.lastChild.data !== t) o.el.lastChild.data = t;
}
let coinsVus = null, bas = 0; // mesurés une fois par taille d'écran, pas à chaque image
function coins() { if (coinsVus) return [...coinsVus]; const hb = $('.hourbar'); bas = hb.offsetParent ? hb.offsetTop : mobile.matches ? Math.min(st.h, visible()[1] * innerHeight) - 8 : st.h; /* au téléphone, la carte visible s'arrête au panneau */ const p = $('.map .situation'), c = $('.controls'); return [...coinsVus = [p.offsetWidth ? [0, 0, Math.max(p.offsetLeft + p.offsetWidth, barre.offsetLeft + barre.offsetWidth) + 6, p.offsetTop + p.offsetHeight + 6] : [0, 0, st.w, 64], [c.offsetLeft - 8, 0, st.w, c.offsetTop + c.offsetHeight + 6], ...['.map > .legende', '.hourbar', '#guide', '#bascule'].map(s => $(s)).filter(e => e.offsetWidth).map(e => { const r = e.getBoundingClientRect(), o = map.getBoundingClientRect(); return Object.assign([r.left - o.left - 6, r.top - o.top - 6, r.right - o.left + 6, r.bottom - o.top + 6], { fixe: true }); })]]; }
const rang = o => o.k === 'secteur' || o.k === 'coin' && cam.dist > PRES || o.k === 'cible' || o.dec && cam.dist <= o.max && cam.dist > 400 ? 0 : o.k === 'rue' ? 1 : o.dir ? 3 : 2;
// noms qui passent avant les prix : les communes vues de loin, sinon un lieu et deux rues proches sur petit écran
function reserver() {
  const la = noms.filter(o => o.k === 'cible'); if (cam.dist > PRES || la.length || st.w >= 700) return la;
  const loin = q => Math.hypot(q.x - cam.target.x, q.z - cam.target.z), voit = q => { const p = st.project(q); return p.z < 1 && p.x > 90 && p.x < st.w - 90 && p.y > 130 && p.y < bas - 14; }, out = [], lieu = noms.find(o => o.k === 'lieu' && o.dec && cam.dist <= o.max && loin(o.pts[0]) < cam.dist * .4); if (lieu) { lieu.i = 0; out.push(lieu); }
  for (const o of noms) if (o.k === 'rue' && out.length < 3 && cam.dist <= o.max) { if (!o.pts[o.i] || !voit(o.pts[o.i])) { const i = o.pts.findIndex(voit); if (i < 0) continue; o.i = i; } const p = st.project(o.pts[o.i]); if (out.every(q => Math.abs(st.project(q.pts[q.i]).y - p.y) > 40)) out.push(o); }
  return out;
}
function placerReperes(pris) {
  const loin = cam.dist; for (const o of st.w < 700 ? [...noms].sort((a, b) => rang(a) - rang(b)) : noms) { // petit écran : les rues et lieux d'abord
    if (loin > o.max || loin < (o.min || 0) || o.pts.length && o.k !== 'rue' && !o.dir && Math.abs(o.pts[0].x - cam.target.x) + Math.abs(o.pts[0].z - cam.target.z) > loin * 4 || enDouble(o)) { if (!o.el.hidden) o.el.hidden = true; continue; } if (o.dir) diriger(o);
    const essai = i => { if (!o.pts[i]) return null; const p = st.project(o.pts[i]); if (p.z > 1) return null; let x = p.x + (o.dec?.[i][0] || 0), y = p.y + (o.dec?.[i][1] || 0); if (o.k === 'vers') x = clamp(x, o.w / 2 + 6, st.w - o.w / 2 - 6); if (!o.dec && Math.abs(x - p.x) > o.w / 2) return null; const r = [x - o.w / 2 - 3, y - o.h / 2 - 2, x + o.w / 2 + 3, y + o.h / 2 + 2]; return r[0] < 0 || r[2] > st.w || r[1] < 4 || r[3] > bas || pris.some(q => q.pour !== o && r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]) ? null : { r, x, y, p }; };
    if (o.dir || o.dec) o.i = 0; let v = essai(o.i); for (let i = 0, p = Math.max(1, Math.floor(o.pts.length / 12)); !v && i < o.pts.length; i += p) if (v = essai(i)) o.i = i; // garde sa place tant qu'elle est libre
    o.el.hidden = !v; if (!v) continue; pris.push(v.r); o.el.style.transform = `translate(${(v.x - o.w / 2).toFixed(1)}px,${(v.y - o.h / 2).toFixed(1)}px)`;
    if (o.dir) { const q = st.project(o.pts[o.i].clone().add(o.vers)); o.el.firstChild.style.transform = `rotate(${Math.atan2(q.x - v.p.x, v.p.y - q.y).toFixed(3)}rad)`; }
  }
  for (const c of cones) c.setAttribute('transform', `translate(${cam.target.x.toFixed()} ${cam.target.z.toFixed()}) rotate(${(-cam.az / R).toFixed(1)})`);
}
function situation() { // plan de la métropole ; les communes où il y a des biens sont plus foncées
  if (!plan) return; const avec = new Set(BIENS.map(b => b.commune === 'cauderan' ? 'autre' : b.commune)), forme = c => c.p.map(p => `<path d="M${p.map(q => q.join(' ')).join('L')}Z" fill="${avec.has(slug(c.n)) ? '#8fc0de' : '#cfe2ee'}" stroke="#fff" stroke-width="150"/>`).join('');
  const svg = `<svg viewBox="-23200 -22400 36000 37900" role="img" aria-label="Plan de situation : la carte couvre Bordeaux et les 27 communes de sa métropole">${plan.communes.map(forme).join('')}<g class="cone"><path d="M0 0L-3100 -5750A6500 6500 0 0 1 3100 -5750Z" fill="#14232e" opacity=".32"/><circle r="780" fill="#14232e" stroke="#fff" stroke-width="260"/></g></svg>`;
  document.querySelectorAll('.situation').forEach(e => { e.innerHTML = svg; }); cones = [...document.querySelectorAll('.cone')]; if (cam) for (const c of cones) c.setAttribute('transform', `translate(${cam.target.x.toFixed()} ${cam.target.z.toFixed()}) rotate(${(-cam.az / R).toFixed(1)})`);
}

/* --- recherche de rue ou de lieu --- */
const barre = $('#recherche'), ou = $('#ou'), boite = $('.trouve'), choix = $('#ou-liste'), avis = $('#ou-note'); let pretIndex = false, index = null, trouves = [], actif = -1, ruban = null;
const indexer = () => index ??= json('index.json').then(d => creerIndex(d, plan, slug)).catch(e => { index = null; throw e; });
const enDouble = o => !!cible && o.k !== 'cible' && (o.k !== "vers") && o.el.textContent.replace(/'/g, '’') === cible.n && (o.k === 'rue' ? cible.k === 'rue' : Math.hypot(o.pts[0].x - cible.x, o.pts[0].z - cible.z) < 1);
function vueCible() {
  const c = cible; if (c.k === 'commune') return { az: -26 * R, pol: 50 * R, fov: st.w < 700 ? 38 : 34, ox: 0, oy: -.03, dist: c.dist, target: new Vector3(c.x, 0, c.z) }; const v = { az: -26 * R, pol: 44 * R, fov: st.w < 700 ? 38 : 34, ox: 0, oy: -.03 }; if (c.k === 'rue') return { ...v, dist: clamp(c.long * (st.w < 700 ? 2.3 : 2), 300, 1450), target: new Vector3(c.long > 650 ? c.x : c.milieu[0], 0, c.long > 650 ? c.z : c.milieu[1]) };
  return { ...v, dist: c.n === 'Parc Bordelais' || c.k === 'coin' ? 900 : c.k === 'parc' ? 460 : 330, target: new Vector3(c.x, 0, c.z) };
}
function oublier() { // retire le repère, sans toucher aux filtres
  if (ruban) { ruban.removeFromParent(); ruban.geometry.dispose(); ruban.material.dispose(); ruban = null; } const i = noms.findIndex(o => o.k === 'cible'); if (i >= 0) noms.splice(i, 1)[0].el.remove();
  cible = null; ou.value = ''; $('#ou-vide').hidden = true; replier(); st?.request();
}
function surligner(segs) { // bande posée sur la rue
  const p = [], l = 2.6; for (const [[ax, az], [bx, bz]] of segs) { const d = Math.hypot(bx - ax, bz - az) || 1, u = (bx - ax) / d * l, w = (bz - az) / d * l, q = [[ax - u - w, az - w + u], [ax - u + w, az - w - u], [bx + u + w, bz + w - u], [bx + u - w, bz + w + u]]; for (const i of [0, 2, 1, 0, 3, 2]) p.push(q[i][0], .45, q[i][1]); }
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(p, 3)); ruban = new Mesh(g, new MeshBasicMaterial({ color: '#ffc42e', side: 2, toneMapped: false, fog: false })); st.town.group.add(ruban);
}
function replier() { boite.hidden = true; actif = -1; ou.setAttribute('aria-expanded', 'false'); ou.removeAttribute('aria-activedescendant'); }
function marquer(i) { actif = i; [...choix.children].forEach((e, j) => e.setAttribute('aria-selected', j === i)); if (i < 0) ou.removeAttribute('aria-activedescendant'); else { ou.setAttribute('aria-activedescendant', 'ou-' + i); choix.children[i].scrollIntoView({ block: 'nearest' }); } }
async function proposer() {
  const t = ou.value.trim(); $('#ou-vide').hidden = !ou.value; if (!t) { trouves = []; return replier(); }
  let ix; try { if (!pretIndex) { avis.textContent = 'Recherche…'; avis.hidden = false; choix.hidden = true; boite.hidden = false; } ix = await indexer(); pretIndex = true; } catch { avis.textContent = 'La recherche ne répond pas. Réessaie dans un instant.'; return; } if (ou.value.trim() !== t || cible && ou.value === cible.n) return;
  const r = chercher(ix, t, cam?.target); trouves = r.res; actif = -1; ou.removeAttribute('aria-activedescendant'); choix.hidden = !trouves.length; boite.hidden = false; ou.setAttribute('aria-expanded', String(trouves.length > 0));
  choix.innerHTML = trouves.map((o, i) => `<li id="ou-${i}" role="option" aria-selected="false"><strong>${esc(o.n)}</strong><span>${esc(o.sous)}</span></li>`).join('');
  avis.textContent = !trouves.length ? 'Aucune rue ni lieu de ce nom sur la carte. Elle couvre Bordeaux et les 27 communes de sa métropole.' : r.numero ? 'La recherche va jusqu’à la rue, sans le numéro.' : ''; avis.hidden = !avis.textContent;
}
function aller(o) {
  if (!o) return; if (chosen) fermer(); oublier(); feuille('bas', false);
  if (o.k === 'commune' && BIENS.some(b => b.commune === o.id)) { form.zone.value = o.id; lister(true); etat(); ou.blur(); return; }
  if (form.zone.value && !o.zones.includes(nomZone(form.zone.value))) form.zone.value = ''; // sinon les offres autour resteraient cachées
  cible = o; ou.value = o.n; $('#ou-vide').hidden = false; if (o.k === 'rue') surligner(o.segs);
  const el = document.createElement('div'); el.className = 'cible'; el.textContent = o.n; $('#reperes').append(el); noms.unshift({ k: 'cible', el, pts: [new Vector3(o.x, o.k === 'rue' ? 1 : o.k === 'parc' ? 10 : 16, o.z)], dec: [[0, -30]], i: 0, max: 1e9, w: el.offsetWidth, h: el.offsetHeight });
  lister(true); etat(); if (st.w < 700) ou.blur();
}
ou.addEventListener('input', proposer); ou.addEventListener('focus', () => { indexer().then(() => { pretIndex = true; }, () => {}); if (cible) ou.select(); else if (ou.value) proposer(); }); ou.addEventListener('blur', replier);
ou.addEventListener('keydown', e => {
  if (e.isComposing) return; const n = trouves.length, ouvert = !boite.hidden;
  if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && n) { e.preventDefault(); if (!ouvert) proposer(); marquer(e.key === 'ArrowDown' ? (actif + 1) % n : (actif < 1 ? n : actif) - 1); }
  else if (e.key === 'Escape') { e.stopPropagation(); if (ouvert) replier(); else if (ou.value) effacer(); }
});
barre.addEventListener('submit', e => { const voulu = actif; e.preventDefault(); proposer().then(() => trouves.length && aller(trouves[Math.max(0, voulu)])); });
choix.addEventListener('pointerdown', e => e.preventDefault()); choix.addEventListener('click', e => { const li = e.target.closest('li'); if (li) aller(trouves[[...choix.children].indexOf(li)]); });
function effacer() { const avait = cible; oublier(); if (avait && !chosen) { cam = HOME(); apply(900); } ou.focus(); }
$('#ou-vide').addEventListener('click', effacer);

/* --- gestes --- */
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), zoom = f => { suit = null; cam.dist = clamp(cam.dist * f, 45, 44000); };
function pan(dx, dy) { const s = cam.dist * 2 * Math.tan(cam.fov * R / 2) / st.h, c = Math.cos(cam.az), n = Math.sin(cam.az); suit = null; cam.target.x = clamp(cam.target.x - dx * s * c - dy * s * n * 1.3, -23000, 12500); cam.target.z = clamp(cam.target.z + dx * s * n - dy * s * c * 1.3, -22400, 15400); }
function turn(dx, dy) { if (st.inside) { look = clamp(look - dx * .0025, -.75, .75); st.stop(); st.set(st.window(chosen, { turn: look, oy: -.04 })); return; } suit = null; cam.az -= dx * .006; cam.pol = clamp(cam.pol - dy * .005, .12, 1.42); apply(); }
function gestes() {
  const ps = new Map(); let moved = 0, gap = 0, mid, angle = 0, depart = null;
  // le clic droit sert à pivoter : pas de menu sur la carte ni sur ses étiquettes (sauf dans un champ de saisie)
  map.addEventListener('contextmenu', e => { if (!e.target.closest('input, textarea')) e.preventDefault(); });
  const debut = e => { if (e.isPrimary) ps.clear(); /* un premier doigt posé : aucun autre n'est sur l'écran, on oublie tout doigt resté en mémoire */ canvas.setPointerCapture(e.pointerId); ps.set(e.pointerId, [e.clientX, e.clientY]); if (ps.size === 1) moved = 0; gap = 0; canvas.classList.add('drag'); };
  canvas.addEventListener('pointerdown', e => { depart = null; debut(e); });
  // une étiquette de prix ou un nom de lieu ne bloque pas la carte : on glisse depuis lui comme depuis le fond, un clic bref garde son effet
  tags.addEventListener('click', e => { if (e.isTrusted && e.detail) e.stopPropagation(); }, true); // l'appui est déjà traité au relâcher : le clic du navigateur ne compte pas une seconde fois
  for (const calque of [tags, $('#reperes')]) { calque.addEventListener('pointerdown', e => { if (e.button > 2) return; e.preventDefault(); depart = e.target.closest('button'); debut(e); }); calque.addEventListener('wheel', e => { e.preventDefault(); canvas.dispatchEvent(new WheelEvent('wheel', e)); }, { passive: false }); }
  canvas.addEventListener('pointermove', e => {
    const o = ps.get(e.pointerId); if (!o) return; const dx = e.clientX - o[0], dy = e.clientY - o[1]; moved += Math.abs(dx) + Math.abs(dy); ps.set(e.pointerId, [e.clientX, e.clientY]);
    if (ps.size === 2) { const [a, b] = [...ps.values()], g = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; const ang = Math.atan2(b[1] - a[1], b[0] - a[0]); if (gap && !st.inside) { zoom(gap / g); let da = ang - angle; da -= Math.round(da / (2 * Math.PI)) * 2 * Math.PI; cam.az += da; cam.pol = clamp(cam.pol - (m[1] - mid[1]) * .004, .12, 1.42); apply(); } gap = g; mid = m; angle = ang; }
    // souris : clic gauche déplace, clic droit (ou Maj) fait pivoter ; au doigt, un doigt déplace (pivote depuis la fenêtre)
    else if (moved > 4) { const deplacer = e.pointerType === 'mouse' ? e.buttons === 1 && !e.shiftKey : !e.shiftKey; if (deplacer && !st.inside) { pan(dx, dy); apply(); } else turn(dx, dy); }
  });
  const up = e => { if (!ps.delete(e.pointerId)) return; gap = 0; if (!ps.size) canvas.classList.remove('drag'); if (e.type === 'pointerup' && moved < 6 && e.button === 0 && depart) { const b = depart; depart = null; b.click(); return; } depart = null; if (e.type === 'pointerup' && moved < 6 && !st.inside) { const r = canvas.getBoundingClientRect(), id = st.hit(e.clientX - r.left, e.clientY - r.top); if (id) choisir(id); } };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('lostpointercapture', up);
  canvas.addEventListener('wheel', e => { e.preventDefault(); if (st.inside) return; zoom(Math.exp(clamp(e.deltaY, -120, 120) * .0012)); apply(); }, { passive: false });
  const act = { soleil: () => { const b = $('[data-do=soleil]'), o = map.classList.toggle('soleil'); b.setAttribute('aria-pressed', o); coinsVus = null; }, in: () => zoom(.7), out: () => zoom(1.4), left: () => { cam.az -= Math.PI / 4; }, right: () => { cam.az += Math.PI / 4; } };
  document.querySelectorAll('[data-do]').forEach(b => b.addEventListener('click', () => { act[b.dataset.do](); apply(350); }));
  canvas.addEventListener('keydown', e => { const z = f => { if (!st.inside) { zoom(f); apply(); } }, va = (x, y, a, b) => () => { if (e.shiftKey && !st.inside) { pan(x, y); apply(); } else turn(a, b); }, k = { ArrowLeft: va(60, 0, 22, 0), ArrowRight: va(-60, 0, -22, 0), ArrowUp: va(0, 60, 0, 16), ArrowDown: va(0, -60, 0, -16), '+': () => z(.88), '=': () => z(.88), '-': () => z(1.14) }[e.key]; if (k) { e.preventDefault(); k(); } });
}

/* --- heure --- */
function etat() { const h = +hour.value, k = chosen && st?.town.homes[chosen], t = k?.vue ? (soleil.some(q => h >= q && h < q + .25) ? 'façade au soleil' : 'façade à l’ombre') : 'le 21 juin'; $('#heure-texte').textContent = heures(h); $('#etat').textContent = t; hour.setAttribute('aria-valuetext', heures(h) + ', ' + t); }
hour.addEventListener('input', () => { st?.setHour(+hour.value); etat(); });

/* --- en direct : le serveur local (tools/veille.mjs) prévient, seules les différences sont appliquées --- */
let retenu = false;
function actualiser(d) {
  recu = d; const neuf = situerBiens(ajouter(reunir(d.biens, d.offres))), avant = new Map(BIENS.map(l => [l.id, l])), vus = new Map([...avant].map(([i, l]) => [i, signe(l)])), tenu = chosen && avant.get(chosen), contenu = tenu && fiche.innerHTML.length + JSON.stringify([tenu.prix, tenu.alertes, tenu.annonces, tenu.parti, tenu.prixPerime]);
  const ids = new Map(neuf.map(l => [l.id, l])); for (const l of neuf) { const a = avant.get(l.id); if (a?.entier && a.paquet === l.paquet) Object.assign(l, { texte: a.texte, photos: a.photos, entier: true }); if (a && a.x === l.x && a.z === l.z) { l.rue = a.rue; l.repere = a.repere; } if (l.jumeau && ids.get(l.jumeau)?.dernier) l.dernier = true; }
  if (tenu) { // la fiche ouverte ne disparaît pas sous les yeux, et son bâtiment ne bouge pas
    const i = neuf.findIndex(l => l.id === chosen), n = neuf[i]; if (!n) { neuf.push({ ...tenu, parti: true }); retenu = true; } else if (signe(n) !== signe(tenu)) { neuf[i] = { ...tenu, parti: false, prix: n.prix, ancienPrix: n.ancienPrix, alertes: n.alertes, annonces: n.annonces, prixPerime: n.prixPerime }; retenu = true; }
  }
  const la = new Set(neuf.filter(l => !l.parti).map(l => l.id)), bilan = { plus: [...la].filter(i => !avant.has(i)).length, moins: [...avant].filter(([i, l]) => !la.has(i) && !l.parti).length, prix: neuf.filter(l => avant.has(l.id) && avant.get(l.id).prix !== l.prix).length };
  BIENS.splice(0, BIENS.length, ...neuf); preparer(); remplirZones(); situation(); completerRues();
  if (st) { const carte = new Map(BIENS.filter(l => l.sur !== 'defaut').map(l => [l.id, l])); for (const id of Object.keys(st.town.homes)) if (!carte.has(id) || vus.get(id) !== signe(carte.get(id))) st.town.oter(id); for (const [id, l] of carte) if (!st.town.homes[id]) st.town.poser(l); st.setHour(+hour.value); }
  const panneau = $('.panel'), y = panneau.scrollTop, repere = !liste.hidden && y > 0 && [...$('#biens').children].find(e => e.getBoundingClientRect().bottom > panneau.getBoundingClientRect().top), haut = repere && repere.getBoundingClientRect().top, rid = repere && repere.firstChild.dataset.id;
  lister(); if (chosen) { const l = byId(chosen); if (!shown.includes(l)) { shown = [...shown, l]; if (st) montrer(); } if (contenu && JSON.stringify([tenu.prix, tenu.alertes, tenu.annonces, tenu.parti, tenu.prixPerime]) !== JSON.stringify([l.prix, l.alertes, l.annonces, l.parti, l.prixPerime])) { const dansFiche = fiche.contains(document.activeElement); remplir(l); if (st?.inside && $('#entrer')) $('#entrer').textContent = 'Revenir dehors'; if (dansFiche) fiche.focus({ preventScroll: true }); if (st?.town.homes[chosen]) ensoleiller(); } panneau.scrollTop = y; }
  else if (repere) { const e = $(`#biens [data-id="${rid}"]`); if (e) panneau.scrollTop += e.getBoundingClientRect().top - haut; } // la lecture de la liste ne saute pas
  return bilan;
}
// un bien arrivé depuis la préparation du terrain : sa rue vient de l'index de recherche
async function completerRues() { const l = BIENS.filter(b => b.sur !== 'defaut' && !b.rue); if (!l.length) return; try { const ix = await indexer(); for (const b of l) { const q = rueProche(ix, b.x, b.z); if (q) { b.rue = q.rue; b.repere = q.repere; } } afficher(); } catch {} }
const moment = d => { const t = new Date(d), h = t.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', ' h '); return t.toDateString() === new Date().toDateString() ? `à ${h}` : `le ${t.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} à ${h}`; };
let arrivees; const premieres = new Promise(r => { arrivees = r; }); // premières annonces affichées, ou échec
function direct() {
  const PLUS = {}, p = $('#direct'), q = $('#direct-texte'), f = $('#fraiche'); if (!/^https?:$/.test(location.protocol)) { p.className = 'note'; q.textContent = PLUS.releve ? `Relevé du ${new Date(PLUS.releve).toLocaleDateString('fr-FR')}. Lance Survol en direct pour suivre les annonces.` : ''; return; }
  let version = null, dernier = null, chargement = false, suite = false; const s = (n, t, v = t + 's') => n ? `${n} ${n > 1 ? v : t}` : '';
  const montre = ok => { if (SUR_LE_WEB) { const le = [dernier?.api, dernier?.sites].filter(Boolean).sort().at(-1); p.className = ''; q.textContent = le ? `Vérifié ${moment(le)}` : ''; return; } const le = [dernier?.api, dernier?.sites].filter(Boolean).sort().at(-1), vieux = SUR_LE_WEB && le && Date.now() - Date.parse(le) > 4 * 36e5; p.className = ok && !dernier?.panne && !vieux ? 'vit' : 'arret'; q.textContent = !ok ? `Mise à jour interrompue${le ? `, dernière vérification ${moment(le)}` : ''}` : dernier.panne ? `Le relevé ne répond pas${dernier.api ? `, dernière vérification ${moment(dernier.api)}` : ''}` : vieux ? `Surveillance en retard, dernière vérification ${moment(le)}` : le ? SUR_LE_WEB ? `À jour, vérifié ${moment(le)}` : `En direct, vérifié ${moment(le)}` : 'En direct, première vérification en cours'; };
  const annonce = b => [s(b.plus, 'bien ajouté', 'biens ajoutés'), s(b.moins, 'bien retiré', 'biens retirés'), s(b.prix, 'prix modifié', 'prix modifiés')].filter(Boolean).join(', '), attendues = () => { if (SUR_LE_WEB) return; $('#attente').textContent = dernier.attente ? `${s(dernier.attente, 'nouveau bien repéré', 'nouveaux biens repérés')}, pas encore récupéré${dernier.attente > 1 ? 's' : ''}` : ''; };
  const charger = async () => {
    if (chargement) { suite = true; return; } chargement = true;
    try { do { suite = false; const r = await fetch('/api/biens', { cache: 'no-store' }); if (!r.ok) throw Error(r.status); const d = await r.json(), premiere = !version, b = actualiser(d); version = r.headers.get('X-Version'); const t = annonce(b); if (!premiere && t) f.textContent = `${t} ${moment(Date.now())}`; } while (suite); } catch (e) { console.warn('Mise à jour impossible', e); } finally { chargement = false; }
  };
  if (SUR_LE_WEB) { // pas de flux en ligne : la page ouverte redemande toutes les cinq minutes, et à chaque retour dessus
    let tag = null, enCours = false, fait = 0; const demander = async () => {
      if (enCours || document.hidden && recu) return; enCours = true; let attente = 3e5;
      try { const r = await fetch('/api/biens', { cache: 'no-cache' }); if (!r.ok) throw Error(r.status); const t = r.headers.get('etag'), d = await r.json(); await fond; await releve; dernier = d.etat; if (!tag || t !== tag) { const premiere = !recu, b = actualiser(d); tag = t; const n = annonce(b); if (premiere) { if (ask && !chosen) choisir(ask, false); } else if (n) f.textContent = `${n} ${moment(Date.now())}`; } montre(true); attendues(); }
      catch (e) { console.warn('Mise à jour impossible', e); attente = 3e4; dernier ? montre(false) : (q.textContent = 'Chargement des annonces…'); } finally { arrivees(); enCours = false; fait = Date.now(); clearTimeout(minuteur); minuteur = setTimeout(demander, attente); }
    }; let minuteur; document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - fait > 6e4) demander(); }); demander(); return;
  }
  const flux = new EventSource('/api/flux'); flux.onmessage = e => { dernier = JSON.parse(e.data); montre(true); attendues(); if (dernier.version !== version) charger(); }; flux.onerror = () => montre(false);
}

/* --- téléphone : panneau du bas (replié ou ouvert ; une fiche s'ouvre à mi-hauteur), bouton carte / liste, filtres dans un écran à part --- */
const mobile = matchMedia('(max-width: 760px)'), panneau = $('.panel'), poignee = $('#poignee'), dialogue = $('#filtres-dialogue'), ancre = document.createComment('filtres');
form.before(ancre); let feuilleEtat = 'bas', bande = 'bas', depuis = 'bas'; const bascule = $('#bascule');
const positions = () => { const h = innerHeight, lg = $('#liste .legende'), peek = liste.hidden ? poignee.offsetHeight + 64 : lg.offsetTop + lg.offsetHeight + 14; /* replié, le panneau montre tout jusqu'à la légende */ return { haut: 70, mi: Math.round(h * .5), bas: Math.max(h * .5, h - peek) }; };
// la partie visible de la carte est au-dessus du panneau : le centre de la vue y remonte
function visible() { const p = positions(); return [64 / innerHeight, p[bande] / innerHeight]; } // bande de carte visible, en parts de l'écran, entre la barre du haut et le panneau
function decal() { if (!mobile.matches || !st) return 0; const [h, b] = visible(); return (h + b) / 2 - .5; }
const sousCarte = y => { for (const b of [$('.hourbar'), bascule]) b.style.setProperty('--sous-carte', innerHeight - y + 'px'); }; // posé seulement là où il sert : sur toute la page, les 500 lignes seraient recalculées
function feuille(e, recadrer = true) {
  $('#biens').inert = $('.tri').inert = mobile.matches && e === 'bas'; /* repliée, la liste est cachée : le clavier ne doit pas s'y perdre */ if (!mobile.matches) return; coinsVus = null; const avant = bande; feuilleEtat = e; if (e !== 'haut') bande = e; /* tout en haut, le panneau couvre la carte : elle garde son cadrage, rien n'est redessiné pour rien */ const p = positions(); panneau.classList.toggle('haut', e === 'haut'); panneau.style.top = p[e] + 'px'; if (e !== 'haut') panneau.scrollTop = 0;
  poignee.setAttribute('aria-expanded', e === 'haut'); poignee.setAttribute('aria-label', e === 'haut' ? 'Voir la carte' : chosen ? 'Voir toute la fiche' : 'Voir la liste'); majBascule(); sousCarte(p[bande]);
  if (st && recadrer && avant !== bande) apply(calm.matches ? 0 : 320);
}
function placerFiltres() { if (mobile.matches) $('#filtres-dialogue .corps').append(form); else { if (dialogue.open) dialogue.close(); ancre.after(form); panneau.classList.remove('haut', 'glisse'); panneau.style.top = ''; for (const b of [$('.hourbar'), bascule]) b.style.removeProperty('--sous-carte'); bascule.hidden = true; } }
function majMobile() {
  const n = [form.projet.value, form.zone.value, form.type.value, form.pieces.value !== '1', form.max.value].filter(Boolean).length; $('#nb-filtres').textContent = n || '';
  $('#ouvrir-filtres').setAttribute('aria-label', n ? `Filtres, ${n} actif${n > 1 ? 's' : ''}` : 'Filtres'); $('#filtres-voir').textContent = shown.length ? `Voir ${shown.length > 1 ? 'les ' + shown.length + ' biens' : 'le bien'}` : 'Aucun bien'; $('#filtres-raz').hidden = !n;
}
// un bouton toujours visible pour passer de la carte à la liste (ou à toute la fiche), sans avoir à glisser
const ICONES = { liste: '<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r=".6"/><circle cx="4" cy="12" r=".6"/><circle cx="4" cy="18" r=".6"/>', carte: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/>', haut: '<path d="M6 15l6-6 6 6"/>' };
function majBascule() {
  if (!mobile.matches) return; const vers = feuilleEtat === 'haut' ? 'carte' : chosen ? null : 'liste';
  bascule.hidden = !vers || !!st?.inside; coinsVus = null; if (!vers) return; bascule.classList.toggle('dessus', vers === 'liste'); $('.hourbar').style.setProperty('--bascule', vers === 'liste' ? '3.9rem' : '0px');
  bascule.querySelector('svg').innerHTML = ICONES[vers]; bascule.querySelector('span').textContent = vers === 'carte' ? 'Voir la carte' : vers === 'haut' ? 'Voir toute la fiche' : 'Voir la liste';
}
bascule.addEventListener('click', () => feuille(feuilleEtat === 'haut' ? chosen ? 'mi' : 'bas' : 'haut'));
// toucher le panneau replié ouvre la liste
panneau.addEventListener('click', e => { if (mobile.matches && feuilleEtat === 'bas' && !chosen && !e.target.closest('button, a, input, select')) feuille('haut'); });
$('#ouvrir-filtres').addEventListener('click', () => dialogue.showModal());
$('#filtres-voir').addEventListener('click', () => { dialogue.close(); if (chosen) fermer(); feuille('bas'); });
$('#filtres-dialogue .fermer').addEventListener('click', () => dialogue.close());
$('#filtres-raz').addEventListener('click', () => { form.reset(); budgets(); lister(true); });
dialogue.addEventListener('click', e => { if (e.target === dialogue) dialogue.close(); });
// glisser le panneau : partout tant qu'il n'est pas tout en haut, puis par la poignée et le compteur
{ let y0 = null, t0 = 0, dy = 0, glisse = false, bloque = false;
  panneau.addEventListener('pointerdown', e => { if (!mobile.matches || e.button) return; const prise = e.target.closest('#poignee, .count') && !e.target.closest('#ouvrir-filtres'); if (feuilleEtat === 'haut' && !prise) return; if (e.target.closest('.photos, select, input')) return; y0 = e.clientY; t0 = panneau.offsetTop; dy = 0; glisse = false; });
  panneau.addEventListener('pointermove', e => { if (y0 === null) return; dy = e.clientY - y0; if (!glisse && Math.abs(dy) > 8) { glisse = true; panneau.classList.add('glisse'); panneau.setPointerCapture(e.pointerId); } if (glisse) { const p = positions(); panneau.style.top = clamp(t0 + dy, p.haut, p.bas) + 'px'; } });
  const lacher = () => { if (y0 === null) return; y0 = null; panneau.classList.remove('glisse'); if (!glisse) return; bloque = true; setTimeout(() => { bloque = false; }, 0);
    // la liste a deux positions (repliée, ouverte) ; une fiche en a trois (mi-hauteur, ouverte, et glisser tout en bas la ferme)
    const ordre = chosen ? ['haut', 'mi', 'ferme'] : ['haut', 'bas'], i = Math.max(0, ordre.indexOf(chosen && feuilleEtat === 'bas' ? 'ferme' : feuilleEtat)), p = positions(), y = k => p[k === 'ferme' ? 'bas' : k], ici = panneau.offsetTop;
    const vise = Math.abs(dy) > 40 ? ordre[clamp(i + Math.sign(dy) * Math.max(1, Math.round(Math.abs(dy) / (p.bas - p.mi + 1))), 0, ordre.length - 1)] : ordre.reduce((a, b) => Math.abs(y(b) - ici) < Math.abs(y(a) - ici) ? b : a);
    if (vise === 'ferme') { if (feuilleEtat === 'bas') feuille('bas'); else retour(); } else feuille(vise); };
  panneau.addEventListener('pointerup', lacher); panneau.addEventListener('pointercancel', lacher);
  panneau.addEventListener('click', e => { if (bloque) { e.preventDefault(); e.stopPropagation(); } }, true);
}
poignee.addEventListener('click', () => feuille(feuilleEtat === 'haut' ? chosen ? 'mi' : 'bas' : 'haut'));
mobile.addEventListener('change', () => { placerFiltres(); feuille(chosen ? 'mi' : 'bas', false); });
// au clavier, atteindre un élément caché sous le bord du panneau l'ouvre en grand
panneau.addEventListener('focusin', e => { if (mobile.matches && feuilleEtat !== 'haut' && e.target !== fiche && e.target.getBoundingClientRect().bottom > innerHeight) { feuille('haut', false); e.target.scrollIntoView({ block: 'nearest' }); } });
$('.skip').addEventListener('click', e => { e.preventDefault(); canvas.focus(); });
addEventListener('resize', () => { if (mobile.matches) feuille(feuilleEtat, false); });
placerFiltres(); feuille('bas', false); document.fonts?.ready.then(() => { if (mobile.matches) feuille(feuilleEtat, false); });

/* --- départ --- */
if (new URLSearchParams(location.search).has('essai')) window.essai = { get lot() { return lot; }, get coins() { return coins(); }, get st() { return st; }, get cam() { return cam; }, set cam(c) { cam = c; }, apply: m => apply(m), get suit() { return suit; } };
if (url.get('projet')) form.projet.value = url.get('projet'); if (url.get('zone') && !form.zone.querySelector(`[value="${CSS.escape(url.get('zone'))}"]`)) form.zone.add(new Option(nomZone(url.get('zone')), url.get('zone'))); for (const k of ['zone', 'type', 'pieces']) if (url.get(k)) { form[k].value = url.get(k); if (form[k].selectedIndex < 0) form[k].selectedIndex = 0; }
tri.value = url.get('tri') || ''; if (tri.selectedIndex < 0) tri.selectedIndex = 0; budgets(url.get('max')); const ask = url.get('bien'); lister(); etat(); situer(44.855, 14.07); direct();
// la liste passe d'abord, sans attendre plus de trois secondes
Promise.all([...['600 20px Figtree', '600 20px Gabarito', '500 16px Figtree', '500 17px Gabarito'].map(p => document.fonts.load(p).catch(() => {})), fond, Promise.race([premieres, new Promise(r => setTimeout(r, 3000))])]).then(() => requestAnimationFrame(() => setTimeout(() => {
  try { if (!plan) throw Error('plan absent'); st = createStage(canvas, { ville: () => creerVille(plan, { leger: innerWidth < 760 }), shadow: innerWidth < 760 ? 2048 : 4096, onSky: (a, b) => { map.style.setProperty('--sky', a); map.style.setProperty('--sky-low', b); } }); }
  catch (e) { console.error(e); map.classList.add('indoors'); $('.controls').hidden = true; $('.hourbar').hidden = true; $('#sans3d').hidden = false; if (ask) choisir(ask); return; }
  Object.assign(st.town.ecoute, { noms: nomsMorceau, pret: id => { if (id === chosen) arrive(); }, complet: arrive }); for (const l of BIENS) st.town.poser(l);
  st.after.push(placer); st.setHour(+hour.value); st.size(map.clientWidth, map.clientHeight); situation(); cam = HOME(); poserReperes(); st.set(st.orbit(cam)); gestes(); lister(); if (ask) choisir(ask, false); document.documentElement.classList.add('has-3d');
  if (!recu) premieres.then(() => { if (!chosen && !cible && !touche) { cam = HOME(); apply(900); } }); for (const n of ['pointerdown', 'wheel', 'keydown']) map.addEventListener(n, () => { touche = true; }, { once: true, passive: true });
  new ResizeObserver(() => { coinsVus = null; lot = null; const w = map.clientWidth, h = map.clientHeight; if (w === st.w && h === st.h) return; const large = w !== st.w; st.size(w, h); if (!chosen && large) { cam = accueil(); apply(); } else if (cam) apply(); st.draw(); }).observe(map);
}))); let touche = false;
