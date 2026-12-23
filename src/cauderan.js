import { BufferGeometry, Float32BufferAttribute, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { createStage, situer } from './stage.js';
import { buildQuartier, nomRue, rueProche } from './quartier3d.js';
import { chercher, creerIndex } from './recherche.js';
import { euro, heures } from './data.js';
import CFG from '../tools/zones.json';
import geo from './secteur-geo.json';
import contourCauderan from '../tools/cauderan.json';
import contourBouscat from '../tools/bouscat.json';
import API from '../donnees/biens.json'; // local, non publié : voir tools/annonces.mjs puis tools/quartier.mjs
import PLUS from '../donnees/offres.json'; // local, non publié : voir tools/collecte.mjs puis tools/tri.mjs
import { reunir } from './offres.js';

const SUR_LE_WEB = typeof EN_LIGNE !== 'undefined' && EN_LIGNE; // version publiée : les biens arrivent après la page
const BIENS = reunir(API, PLUS); let recu = null;

const $ = s => document.querySelector(s), R = Math.PI / 180, url = new URLSearchParams(location.search);
const map = $('.map'), canvas = $('#maquette'), form = $('#filtres'), fiche = $('#fiche'), liste = $('#liste'), veil = $('.veil'), hour = $('#heure'), tags = $('#prix');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const ZONES = CFG.zones, SECT = CFG.secteur;
let st, pile = !!history.state?.fiche, chosen = null, shown = BIENS, cam, tagEls = {}, look = 0, soleil = [], cible = null;

/* --- textes : les annonces viennent de l'extérieur, tout est échappé --- */
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const byId = id => BIENS.find(l => l.id === id), prix = l => euro(l.prix) + (l.deal === 'location' ? ' par mois' : ''), m2 = n => n.toLocaleString('fr-FR') + '\u00a0m²';
const surface = l => l.type === 'Chambre' && l.m2 > 25 ? `Logement partagé de ${m2(l.m2)}` : m2(l.m2);
const ordre = { verifie: 0, probable: 1, approche: 2, defaut: 3 };
const signe = l => [l.sur, l.bat, l.x, l.z, l.etage, l.dernier, l.deal].join(); // ce qui se voit en 3D
function preparer() {
for (const l of BIENS) { if (l.jumeau && byId(l.jumeau)?.dernier) l.dernier = true; l.nom = l.type === 'Chambre' ? /co-?loc|co-?living/i.test(l.titre + l.texte) ? 'Chambre en colocation' : 'Chambre' : `${l.type} ${l.pieces ? l.pieces + (l.pieces > 1 ? '\u00a0pièces' : '\u00a0pièce') : ''}`.trim(); }
for (const l of BIENS) if (l.sur !== 'defaut' && !l.rue) { l.rue = rueProche(geo, l.x, l.z); l.repere = geo.lieux.filter(q => q.k !== 'service').map(q => ({ n: q.n.replace(/'/g, '’'), d: Math.hypot(q.x - l.x, q.z - l.z) })).sort((a, b) => a.d - b.d)[0]; }
BIENS.sort((a, b) => b.nouveau - a.nouveau || ordre[a.sur] - ordre[b.sur] || a.prix - b.prix);
$('#sources').textContent = `${BIENS.length} biens : ${BIENS.filter(b => !b.origine).length} via Stream Estate, ${BIENS.filter(b => b.origine).length} relevés sur les sites d’agences. ${geo.sources} Les toits, couleurs et fenêtres sont inventés, et le terrain est à plat. ${SUR_LE_WEB ? 'Version d’essai.' : 'Essai local, non publié.'}`;
}
preparer();
const COURT = { verifie: 'Immeuble identifié', probable: 'Immeuble probable', approche: 'Position approximative', defaut: 'Sans position fiable' };
const VILLES = { cauderan: 'Caudéran', bouscat: 'Le Bouscat', autre: 'Bordeaux' }, sansLieu = l => l.sur === 'defaut' && (l.origine || l.flouPar);
const court = l => sansLieu(l) ? `${l.secteur || VILLES[l.commune]}, ${l.flouPar === 'dehors' ? 'hors de la carte 3D' : 'adresse non précisée'}` : l.type === 'Maison' ? COURT[l.sur].replace('Immeuble', 'Maison').replace('identifié', 'identifiée') : COURT[l.sur];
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
tri.addEventListener('change', e => { e.stopPropagation(); /* trier ne déplace pas la carte */ if (!tri.value) lister(); else trier(); afficher(); adresse(); });
function lister(move) {
  const f = form; shown = BIENS.filter(l => (!f.zone.value || l.commune === f.zone.value) && (!f.projet.value || l.deal === f.projet.value) && (!f.type.value || l.type === f.type.value) && (+f.pieces.value === 1 || (l.pieces || 0) >= +f.pieces.value) && (!f.max.value || l.prix <= +f.max.value));
  trier(); $('#compte').innerHTML = SUR_LE_WEB && !recu ? 'Chargement des annonces' : shown.length ? `${shown.length}\u00a0${shown.length > 1 ? 'biens' : 'bien'} <small>${surCarte().length} sur la carte</small>` : 'Aucun bien avec ces filtres'; $('#raz').hidden = shown.length === BIENS.length; majMobile();
  afficher();
  adresse(); if (!st) return; montrer(); if (move) { cam = accueil(); apply(900); }
}
const etiquette = l => l.alertes ? '<em>À vérifier</em>' : l.nouveau ? '<em class="neuf">Nouveau</em>' : l.ancienPrix > l.prix ? '<em class="neuf">Prix en baisse</em>' : l.prixPerime ? '<em>Prix modifié</em>' : '';
const enListe = l => `<button type="button" data-id="${esc(l.id)}" class="${l.deal}">${l.photos[0] ? `<img src="${esc(l.photos[0])}" alt="" width="300" height="300" loading="lazy">` : '<i></i>'}<strong>${esc(l.nom)}</strong><span>${surface(l)}${l.dpe ? ', DPE\u00a0' + esc(l.dpe) : ''}</span><b>${prix(l)}</b><small>${l.rue ? esc(l.rue) + ', ' + court(l).toLowerCase() : court(l)}</small>${etiquette(l)}</button>`;
const lignes = new Map(); // une ligne inchangée est gardée telle quelle : ni photo rechargée, ni focus perdu
function afficher() {
  const ul = $('#biens'), focus = document.activeElement?.closest?.('#biens button'), la = new Set(shown.map(l => l.id)); for (const id of lignes.keys()) if (!byId(id)) lignes.delete(id);
  const l = shown.map(l => { const h = enListe(l); let o = lignes.get(l.id); if (o?.h !== h) { const li = document.createElement('li'); li.innerHTML = h; lignes.set(l.id, o = { h, li }); } return o.li; });
  for (const li of [...ul.children]) if (!la.has(li.firstChild.dataset.id) || !l.includes(li)) li.remove(); l.forEach((li, i) => { if (ul.children[i] !== li) ul.insertBefore(li, ul.children[i] || null); });
  if (focus && document.activeElement !== focus) ul.querySelector(`[data-id="${focus.dataset.id}"]`)?.focus({ preventScroll: true });
}
const surCarte = () => shown.filter(l => l.sur !== 'defaut');
function montrer() { st.show(surCarte().map(l => l.id), chosen && st.town.homes[chosen] ? chosen : null); etiquettes(); }
// une fiche ouverte ajoute une étape à l'historique : le bouton Retour du navigateur la ferme au lieu de quitter le site
function adresse(ouvre) { const p = new URLSearchParams(); for (const k of ['zone', 'projet', 'type', 'max']) if (form[k].value) p.set(k, form[k].value); if (+form.pieces.value > 1) p.set('pieces', form.pieces.value); if (tri.value) p.set('tri', tri.value); if (chosen) p.set('bien', chosen); try { history[ouvre ? 'pushState' : 'replaceState']({ fiche: pile }, '', '?' + p); } catch {} }
form.addEventListener('submit', e => e.preventDefault());
form.addEventListener('change', e => { if (e.target.name === 'projet') budgets(form.max.value); if (e.target.name === 'zone') oublier(); lister(true); });
const sansFiltre = () => { const t = tri.value; form.reset(); tri.value = t; budgets(); }; // l'ordre choisi n'est pas un filtre, il reste
$('#raz').addEventListener('click', () => { sansFiltre(); lister(true); form.projet[0].focus(); });
$('#biens').addEventListener('error', e => { if (e.target.tagName === 'IMG') e.target.style.visibility = 'hidden'; }, true);
$('#biens').addEventListener('click', e => { const b = e.target.closest('button'); if (b) choisir(b.dataset.id); });
for (const [n, on] of [['pointerover', true], ['pointerout', false], ['focusin', true], ['focusout', false]]) $('#biens').addEventListener(n, e => { const b = e.target.closest('button'); if (b) tagEls[b.dataset.id]?.classList.toggle('on', on); });

/* --- caméra --- */
const place = ({ lat, lon }) => [(lon - SECT.lon) * 111320 * Math.cos(SECT.lat * R), (SECT.lat - lat) * 111132];
const HOME = () => {
  const n = st.w < 700, z = ZONES[form.zone.value], v = { az: -26 * R, pol: 50 * R, fov: n ? 38 : 34, ox: 0, oy: -.03 }; if (z) { const [x, y] = place(z); return { ...v, dist: n ? 940 : 960, target: new Vector3(x + (n ? -50 : -30), 0, y + (n ? 150 : 90)) }; }
  const vis = mobile.matches ? visible() : [0, 1]; return { ...v, dist: Math.min(3600, st.fit({ az: v.az, pol: v.pol, fov: v.fov, rect: [0, 0, 1, vis[1] - vis[0]] }).dist * (mobile.matches ? 1 : n ? .72 : .82)), target: new Vector3(mobile.matches ? 60 : 0, 0, n ? 120 : 60) };
};
const accueil = () => cible ? vueCible() : HOME(); // tant qu'une recherche est active, on revient à l'endroit cherché
const apply = ms => { const v = st.orbit({ ...cam, oy: (cam.oy || 0) + decal() }); ms ? st.to(v, ms) : (st.stop(), st.set(v)); };
const viser = id => { const k = st.town.homes[id]; return k.approx ? { az: -26 * R, pol: 42 * R, dist: 230, target: new Vector3(k.b.m.elements[12], 4, k.b.m.elements[14]), fov: 34, ox: 0, oy: -.02 } : { ...st.clearOrbit(id, 115), oy: -.04 }; };

/* --- fiche --- */
const ligne = (n, v) => v === null || v === undefined || v === '' ? '' : `<dt>${n}</dt><dd>${esc(v)}</dd>`;
function plages(s) { const out = []; for (const q of s) { const l = out.at(-1); l && q - l[1] < .01 ? l[1] = q + .25 : out.push([q, q + .25]); } return out.filter(p => p[1] - p[0] >= .5).slice(0, 3).map(([a, b]) => `de ${heures(a)} à ${heures(b)}`).join(' puis '); }
function ensoleiller() { // mesuré sur les vrais volumes voisins
  const k = chosen && st?.town.homes[chosen]; soleil = k?.vue ? st.sunHours(chosen) : []; const d = $('#soleil'); if (d) d.textContent = soleil.length ? `${heures(soleil.length / 4)} sur cette façade le 21\u00a0juin${plages(soleil) ? ', ' + plages(soleil) : ''}` : 'Pas de soleil direct sur cette façade le 21 juin'; etat();
}
const TITRE = document.title;
function choisir(id, focus = true, etape = focus) {
  const l = byId(id); if (!l) return; if (st?.inside) dehors(true); const ouvre = etape && !chosen; if (ouvre) pile = true; if (!chosen) depuis = feuilleEtat; chosen = id; document.title = `${l.nom}, ${prix(l)} | On se pose`; liste.hidden = true; fiche.hidden = false; remplir(l);
  $('.panel').scrollTop = 0; if (focus) fiche.focus({ preventScroll: true }); adresse(ouvre); etat(); const k = st?.town.homes[id];
  if (st) { if (!shown.includes(l)) shown = [...shown, l]; montrer(); if (k) { k.use?.(0); cam = viser(id); ensoleiller(); } else cam = accueil(); feuille('mi', false); apply(1200); } else feuille('mi', false);
}
function remplir(l) {
  const id = l.id; fiche.className = l.deal;
  const k = st?.town.homes[id], j = l.jumeau && byId(l.jumeau), sites = l.annonces.filter(a => a.url), noms = [...new Set(l.agences)].filter(n => !/^(Annonceur|Proposé par)/.test(n));
  fiche.innerHTML = `<button class="back" type="button"><svg class="croix" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg><span>${mobile.matches && depuis !== 'haut' ? 'Fermer la fiche' : 'Retour aux résultats'}</span></button><button class="deplier" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>Voir toute la fiche</button>${l.photos.length ? `<div class="photos" tabindex="0" role="group" aria-label="Photos de l’annonce">${l.photos.map((p, i) => `<img src="${esc(p)}" alt="Photo ${i + 1} de l’annonce" width="640" height="480" loading="${i ? 'lazy' : 'eager'}">`).join('')}</div>` : ''}
  <h1 id="fiche-nom" class="ts-title">${esc(l.nom)}${l.type === 'Chambre' && l.m2 > 25 ? '' : ', ' + m2(l.m2)}</h1><div><p class="price">${prix(l)}</p><p>${l.deal === 'vente' ? euro(l.prix / l.m2) + ' le m²' : l.charges === true ? 'Charges comprises' : l.charges === false ? 'Hors charges' : 'Charges non précisées'}</p></div>
  ${k?.vue ? '<button id="entrer" class="ts-button" type="button">Voir depuis la fenêtre</button>' : ''}
  ${l.parti ? '<div class="alerte parti"><strong>Cette annonce n’est plus en ligne</strong>Elle quittera la liste quand tu fermeras cette fiche.</div>' : ''}
  ${l.prixPerime ? '<div class="alerte perime"><strong>Le prix a changé</strong>L’annonceur l’a modifié depuis notre relevé. Le nouveau prix est sur l’annonce d’origine.</div>' : ''}
  ${l.alertes ? `<div class="alerte"><strong>À vérifier avant de contacter</strong><ul>${l.alertes.map(a => `<li>${esc(a[0].toUpperCase() + a.slice(1))}</li>`).join('')}</ul></div>` : ''}
  <div class="position"><strong>${court(l)}</strong>${sansLieu(l) ? l.flouPar === 'dehors' ? 'Ce bien se trouve en dehors de la partie modélisée en 3D.' : 'L’annonce ne donne pas d’adresse assez précise pour placer ce bien sur la carte 3D.' : l.preuve && l.sur === 'approche' ? 'Le cercle entoure l’adresse probable, retrouvée en comparant l’annonce aux diagnostics publics de l’ADEME.' : LONG[l.sur]}${l.bat !== null && !k?.vue && st ? ' L’étage n’est pas indiqué, la vue depuis la fenêtre n’est donc pas proposée.' : ''}</div>
  <dl>${ligne('Prix précédent', l.ancienPrix && euro(l.ancienPrix))}${ligne('Publié le', l.publie && new Date(l.publie).toLocaleDateString('fr-FR'))}${l.rue ? ligne(l.bat === null ? 'Autour de' : 'Rue proche', l.rue) + ligne('Repère', `${l.repere.n}, à ${l.bat === null ? 'environ ' : ''}${metres(l.repere.d)}`) : ''}${l.type === 'Chambre' && l.m2 > 25 ? ligne('Surface', surface(l)) : ''}${l.particulier ? ligne('Contact', 'annonce publiée par un particulier') : ''}${ligne('Étage', l.etage === null ? null : etage(l.etage) + (l.dernier ? ', le dernier' : ''))}${ligne('Chambres', l.chambres)}${ligne('Terrain', l.terrain && m2(l.terrain))}${ligne('DPE', l.dpe && l.dpe + (l.ges ? `, gaz à effet de serre ${l.ges}` : ''))}${ligne('Contrôle', l.preuve && `un diagnostic public du ${new Date(l.preuve.date).toLocaleDateString('fr-FR')} correspond`)}${ligne('Construction', l.annee)}${ligne('En plus', l.plus.join(', '))}${k?.vue ? '<dt>Soleil</dt><dd id="soleil"></dd>' : ''}</dl>
  ${j ? `<p>Une autre fiche décrit sans doute le même appartement à <b>${euro(j.prix)}</b>. <button class="back" id="jumeau" type="button">Voir cette fiche</button></p>` : ''}
  <details><summary>Texte de l’annonce</summary><p><b>${esc(l.titre)}</b>\n${esc(l.texte)}</p></details>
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
  const id = chosen, k = st.town.homes[id]; look = 0; feuille('bas', false); bascule.hidden = true; st.stop(); st.to({ pos: k.front.clone().addScaledVector(k.n, 9), look: k.front.clone(), fov: 34, ox: 0, oy: 0 }, 900);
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
  tags.innerHTML = ''; tagEls = {};
  for (const l of surCarte()) { const b = document.createElement('button'); b.type = 'button'; b.className = l.deal + (l.bat === null ? ' approx' : ''); b.innerHTML = (l.type === 'Maison' ? PICTO.maison : PICTO.immeuble) + esc(euro(l.prix)); b.setAttribute('aria-label', `${l.nom}, ${prix(l)}, ${court(l)}`); b.tabIndex = -1; b.addEventListener('click', () => choisir(l.id)); tags.append(b); tagEls[l.id] = b; } st.request();
}
function placer() {
  if (st.inside) return; const boxes = coins(), points = [], pts = surCarte().map(l => ({ l, p: st.project(st.town.homes[l.id].top) })).sort((a, b) => (b.l.id === chosen) - (a.l.id === chosen) || a.p.z - b.p.z);
  if (!chosen) for (const o of reserver()) { const p = st.project(o.pts[o.i]); if (o.k === 'cible') p.y += o.dec[0][1]; boxes.push(Object.assign([p.x - o.w / 2 - 3, p.y - o.h / 2 - 2, p.x + o.w / 2 + 3, p.y + o.h / 2 + 2], { pour: o })); }
  for (const { l, p } of pts) {
    const b = tagEls[l.id]; if (!b) continue; const w = euro(l.prix).length * 9 + 38; b.hidden = p.z > 1 || p.x < 10 || p.x > st.w - 10 || p.y < 10 || p.y > st.h;
    const r = [p.x - w / 2 - 3, p.y - 50, p.x + w / 2 + 3, p.y - 8], hit = r[0] < 0 || r[2] > st.w || r[1] < 0 || boxes.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]);
    if (hit && boxes.some(q => q.fixe && p.x > q[0] - 9 && p.x < q[2] + 9 && p.y > q[1] - 9 && p.y < q[3] + 9)) b.hidden = true; // rien sous la légende ni sous la barre du soleil
    if (hit && boxes.some(q => q.pour && p.x > q[0] - 11 && p.x < q[2] + 11 && p.y > q[1] - 11 && p.y < q[3] + 11)) b.hidden = true; // un point ne recouvre pas un grand nom, il revient en approchant
    b.classList.toggle('dot', !!hit); if (!hit) boxes.push(r); else if (!b.hidden) points.push([p.x - 11, p.y - 11, p.x + 11, p.y + 11]); b.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,${hit ? '-50%' : 'calc(-100% - 14px)'})`;
  }
  placerReperes([...boxes, ...points]);
}

/* --- repères : rues, lieux, directions et carte de situation --- */
const noms = []; let cones = [];
const PRES = 1500; // au-delà de cette distance, seuls les grands repères restent
function poserReperes() {
  const box = $('#reperes'), add = (k, t, pts, extra = '') => { t = t.replace(/'/g, '’'); const el = document.createElement('div'); el.className = k; el.innerHTML = extra; el.append(t); box.append(el); const o = { k, el, pts, i: 0, max: 1e9, w: el.offsetWidth, h: el.offsetHeight }; noms.push(o); return o; };
  for (const z of Object.values(ZONES)) { const [x, y] = place(z); add('secteur', z.nom, [new Vector3(x, 30, y), new Vector3(x, 30, y - 120), new Vector3(x, 30, y + 120)]).min = PRES; }
  for (const v of geo.vers) add('vers', v.n + ', 0,0 km', [], '<svg viewBox="0 0 16 16"><path d="M8 1l6 13-6-3-6 3z"/></svg>').dir = v;
  const grands = geo.lieux.filter(l => l.k === 'eglise' || l.k === 'mairie' || l.n === 'Parc Bordelais').sort((a, b) => (a.k !== 'eglise') - (b.k !== 'eglise'));
  for (const l of grands) { const o = add('lieu', l.n, Array(9).fill(new Vector3(l.x, l.k === 'eglise' ? 22 : 14, l.z))), w = o.w / 2 + 12; o.dec = [[0, 0], [0, 24], [0, -24], [w, 0], [-w, 0], [w, 26], [-w, 26], [w, -26], [-w, -26]]; if (l.n !== 'Parc Bordelais') o.max = PRES; } // se décale si un prix occupe la place
  const rues = {}; for (const r of geo.rues) if (r.n && r.i <= 4) for (let i = 1; i < r.p.length; i++) { const [a, b] = [r.p[i - 1], r.p[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 60), l = rues[nomRue(r.n)] ??= { i: 9, p: [] }; l.i = Math.min(l.i, r.i); for (let j = 0; j < n; j++) { const t = (j + .5) / n; l.p.push(new Vector3(a[0] + (b[0] - a[0]) * t, 1, a[1] + (b[1] - a[1]) * t)); } }
  for (const [n, { i, p }] of Object.entries(rues).sort((a, b) => a[1].i - b[1].i || b[1].p.length - a[1].p.length)) { const m = p.reduce((s, q) => s.add(q), new Vector3()).divideScalar(p.length), o = add('rue', n, p.filter(q => Math.abs(q.x) < geo.dx - 20 && Math.abs(q.z) < geo.dz - 20).sort((a, b) => a.distanceTo(m) - b.distanceTo(m))); if (i > 3) o.max = PRES; }
  for (const l of geo.lieux) if (!grands.includes(l)) add('lieu', l.n, [new Vector3(l.x, 13, l.z)]).max = l.k === 'service' ? 700 : PRES * .8;
}
// les directions partent de l'endroit regardé, avec la distance qui reste
function diriger(o) {
  const { x, z, n } = o.dir, c = cam.target, dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), u = dx / d, w = dz / d, bord = Math.min(u ? (Math.sign(u) * geo.dx - c.x) / u : 1e9, w ? (Math.sign(w) * geo.dz - c.z) / w : 1e9), L = Math.min(bord, cam.dist * .75), t = `${n}, ${metres(d)}`;
  o.pts = L < 40 ? [] : [1, .9, .8, .7, .6, .5, .42, .35].map(f => new Vector3(c.x + u * L * f, 6, c.z + w * L * f)); o.vers = new Vector3(u, 0, w).multiplyScalar(Math.max(12, cam.dist * .04)); if (o.el.lastChild.data !== t) o.el.lastChild.data = t;
}
let coinsVus = null, bas = 0; // mesurés une fois par taille d'écran, pas à chaque image
function coins() { if (coinsVus) return [...coinsVus]; const hb = $('.hourbar'); bas = hb.offsetParent ? hb.offsetTop : mobile.matches ? Math.min(st.h, visible()[1] * innerHeight) - 8 : st.h; /* au téléphone, la carte visible s'arrête au panneau */ const p = $('.map .situation'), c = $('.controls'); return [...coinsVus = [p.offsetWidth ? [0, 0, p.offsetLeft + p.offsetWidth + 6, p.offsetTop + p.offsetHeight + 6] : [0, 0, st.w, 64], [c.offsetLeft - 8, 0, st.w, c.offsetTop + c.offsetHeight + 6], ...['.map > .legende', '.hourbar'].map(s => $(s)).filter(e => e.offsetParent).map(e => { const r = e.getBoundingClientRect(), o = map.getBoundingClientRect(); return Object.assign([r.left - o.left - 6, r.top - o.top - 6, r.right - o.left + 6, r.bottom - o.top + 6], { fixe: true }); })]]; }
const rang = o => o.k === 'secteur' || o.k === 'cible' || o.dec && cam.dist <= o.max && cam.dist > 400 ? 0 : o.k === 'rue' ? 1 : o.dir ? 3 : 2;
// noms qui passent avant les prix : les communes vues de loin, sinon un lieu et deux rues proches sur petit écran
function reserver() {
  const la = noms.filter(o => o.k === 'cible'); if (cam.dist > PRES) return [...la, ...noms.filter(o => o.k === 'secteur' || o.k === 'lieu' && o.dec && o.max > 1e8 && !enDouble(o))]; if (la.length || st.w >= 700) return la;
  const loin = q => Math.hypot(q.x - cam.target.x, q.z - cam.target.z), voit = q => { const p = st.project(q); return p.z < 1 && p.x > 90 && p.x < st.w - 90 && p.y > 130 && p.y < bas - 14; }, out = [], lieu = noms.find(o => o.k === 'lieu' && o.dec && cam.dist <= o.max && loin(o.pts[0]) < cam.dist * .4); if (lieu) { lieu.i = 0; out.push(lieu); }
  for (const o of noms) if (o.k === 'rue' && out.length < 3 && cam.dist <= o.max) { if (!o.pts[o.i] || !voit(o.pts[o.i])) { const i = o.pts.findIndex(voit); if (i < 0) continue; o.i = i; } const p = st.project(o.pts[o.i]); if (out.every(q => Math.abs(st.project(q.pts[q.i]).y - p.y) > 40)) out.push(o); }
  return out;
}
function placerReperes(pris) {
  const loin = cam.dist; for (const o of st.w < 700 ? [...noms].sort((a, b) => rang(a) - rang(b)) : noms) { // petit écran : les rues et lieux d'abord
    if (loin > o.max || loin < (o.min || 0) || enDouble(o)) { o.el.hidden = true; continue; } if (o.dir) diriger(o);
    const essai = i => { if (!o.pts[i]) return null; const p = st.project(o.pts[i]); if (p.z > 1) return null; let x = p.x + (o.dec?.[i][0] || 0), y = p.y + (o.dec?.[i][1] || 0); if (o.k === 'vers') x = clamp(x, o.w / 2 + 6, st.w - o.w / 2 - 6); if (!o.dec && Math.abs(x - p.x) > o.w / 2) return null; const r = [x - o.w / 2 - 3, y - o.h / 2 - 2, x + o.w / 2 + 3, y + o.h / 2 + 2]; return r[0] < 0 || r[2] > st.w || r[1] < 4 || r[3] > bas || pris.some(q => q.pour !== o && r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]) ? null : { r, x, y, p }; };
    if (o.dir || o.dec) o.i = 0; let v = essai(o.i); for (let i = 0, p = Math.max(1, Math.floor(o.pts.length / 12)); !v && i < o.pts.length; i += p) if (v = essai(i)) o.i = i; // garde sa place tant qu'elle est libre
    o.el.hidden = !v; if (!v) continue; pris.push(v.r); o.el.style.transform = `translate(${(v.x - o.w / 2).toFixed(1)}px,${(v.y - o.h / 2).toFixed(1)}px)`;
    if (o.dir) { const q = st.project(o.pts[o.i].clone().add(o.vers)); o.el.firstChild.style.transform = `rotate(${Math.atan2(q.x - v.p.x, v.p.y - q.y).toFixed(3)}rad)`; }
  }
  for (const c of cones) c.setAttribute('transform', `translate(${cam.target.x.toFixed()} ${cam.target.z.toFixed()}) rotate(${(-cam.az / R).toFixed(1)})`);
}
function situation() {
  const forme = (c, f) => `<path d="${'M' + c.contour.coordinates[0].map(([lon, lat]) => place({ lon, lat }).map(Math.round)).join('L') + 'Z'}" fill="${f}" stroke="#fff" stroke-width="50"/>`;
  const svg = `<svg viewBox="-3450 -2500 6850 5450" role="img" aria-label="Plan de situation : la carte couvre l’est de Caudéran et le sud du Bouscat, au nord-ouest du centre de Bordeaux">${forme(contourCauderan, '#bcd8e9')}${forme(contourBouscat, '#a3cae2')}<rect x="${-geo.dx}" y="${-geo.dz}" width="${2 * geo.dx}" height="${2 * geo.dz}" rx="60" fill="#fff" fill-opacity=".45" stroke="#14232e" stroke-width="70"/><g class="cone"><path d="M0 0L-620 -1150A1300 1300 0 0 1 620 -1150Z" fill="#14232e" opacity=".3"/><circle r="150" fill="#14232e"/></g><text x="-1500" y="1300" text-anchor="middle">Caudéran</text><text x="1300" y="-1400">Le Bouscat</text><text x="3300" y="2750" text-anchor="end">Bordeaux centre</text><text x="-3400" y="2750">Mérignac</text><text x="-3400" y="-1500">Eysines</text></svg>`;
  document.querySelectorAll('.situation').forEach(e => { e.innerHTML = svg; }); cones = [...document.querySelectorAll('.cone')];
}
situation();

/* --- recherche de rue ou de lieu --- */
const barre = $('#recherche'), ou = $('#ou'), boite = $('.trouve'), choix = $('#ou-liste'), avis = $('#ou-note'); let index = null, trouves = [], actif = -1, ruban = null;
const indexer = () => index ??= creerIndex(geo, [['Caudéran', contourCauderan], ['Le Bouscat', contourBouscat]].map(([n, c]) => [n, c.contour.coordinates[0].map(([lon, lat]) => place({ lon, lat }))]), Object.entries(ZONES).map(([id, z]) => { const [x, y] = place(z); return { n: z.nom, x, z: y, id }; }));
const enDouble = o => !!cible && o.k !== 'cible' && (o.k === 'rue' || o.k === 'lieu') && o.el.textContent.replace(/'/g, '’') === cible.n && (o.k === 'rue' ? cible.k === 'rue' : Math.hypot(o.pts[0].x - cible.x, o.pts[0].z - cible.z) < 1);
function vueCible() {
  const c = cible, v = { az: -26 * R, pol: 44 * R, fov: st.w < 700 ? 38 : 34, ox: 0, oy: -.03 }; if (c.k === 'rue') return { ...v, dist: clamp(c.long * (st.w < 700 ? 2.3 : 2), 300, 1450), target: new Vector3(c.long > 650 ? c.x : c.milieu[0], 0, c.long > 650 ? c.z : c.milieu[1]) };
  return { ...v, dist: c.n === 'Parc Bordelais' ? 900 : c.k === 'parc' ? 420 : 330, target: new Vector3(c.x, 0, c.z) };
}
function oublier() { // retire le repère, sans toucher aux filtres
  if (ruban) { ruban.removeFromParent(); ruban.geometry.dispose(); ruban.material.dispose(); ruban = null; } const i = noms.findIndex(o => o.k === 'cible'); if (i >= 0) noms.splice(i, 1)[0].el.remove();
  cible = null; ou.value = ''; $('#ou-vide').hidden = true; replier(); st?.request();
}
function surligner(segs) { // bande posée sur la rue
  const p = [], l = 2.6; for (const [[ax, az], [bx, bz]] of segs) { const d = Math.hypot(bx - ax, bz - az) || 1, u = (bx - ax) / d * l, w = (bz - az) / d * l, q = [[ax - u - w, az - w + u], [ax - u + w, az - w - u], [bx + u + w, bz + w - u], [bx + u - w, bz + w + u]]; for (const i of [0, 2, 1, 0, 3, 2]) p.push(q[i][0], .45, q[i][1]); }
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(p, 3)); ruban = new Mesh(g, new MeshBasicMaterial({ color: '#ffc42e', side: 2, toneMapped: false })); st.town.group.add(ruban);
}
function replier() { boite.hidden = true; actif = -1; ou.setAttribute('aria-expanded', 'false'); ou.removeAttribute('aria-activedescendant'); }
function marquer(i) { actif = i; [...choix.children].forEach((e, j) => e.setAttribute('aria-selected', j === i)); if (i < 0) ou.removeAttribute('aria-activedescendant'); else { ou.setAttribute('aria-activedescendant', 'ou-' + i); choix.children[i].scrollIntoView({ block: 'nearest' }); } }
function proposer() {
  const t = ou.value.trim(); $('#ou-vide').hidden = !ou.value; if (!t) { trouves = []; return replier(); }
  const r = chercher(indexer(), t); trouves = r.res; actif = -1; ou.removeAttribute('aria-activedescendant'); choix.hidden = !trouves.length; boite.hidden = false; ou.setAttribute('aria-expanded', String(trouves.length > 0));
  choix.innerHTML = trouves.map((o, i) => `<li id="ou-${i}" role="option" aria-selected="false"><strong>${esc(o.n)}</strong><span>${esc(o.sous)}</span></li>`).join('');
  avis.textContent = !trouves.length ? 'Aucune rue ni lieu de ce nom sur la carte. Elle couvre l’est de Caudéran et le sud du Bouscat.' : r.numero ? 'La recherche va jusqu’à la rue, sans le numéro.' : ''; avis.hidden = !avis.textContent;
}
function aller(o) {
  if (!o) return; if (chosen) fermer(); oublier(); feuille('bas', false);
  if (o.k === 'commune') { form.zone.value = o.id; lister(true); etat(); ou.blur(); return; }
  if (form.zone.value && !o.zones.includes(ZONES[form.zone.value].nom)) form.zone.value = ''; // sinon les offres autour resteraient cachées
  cible = o; ou.value = o.n; $('#ou-vide').hidden = false; if (o.k === 'rue') surligner(o.segs);
  const el = document.createElement('div'); el.className = 'cible'; el.textContent = o.n; $('#reperes').append(el); noms.unshift({ k: 'cible', el, pts: [new Vector3(o.x, o.k === 'rue' ? 1 : o.k === 'parc' ? 10 : 16, o.z)], dec: [[0, -30]], i: 0, max: 1e9, w: el.offsetWidth, h: el.offsetHeight });
  lister(true); etat(); if (st.w < 700) ou.blur();
}
ou.addEventListener('input', proposer); ou.addEventListener('focus', () => { if (cible) ou.select(); else if (ou.value) proposer(); }); ou.addEventListener('blur', replier);
ou.addEventListener('keydown', e => {
  if (e.isComposing) return; const n = trouves.length, ouvert = !boite.hidden;
  if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && n) { e.preventDefault(); if (!ouvert) proposer(); marquer(e.key === 'ArrowDown' ? (actif + 1) % n : (actif < 1 ? n : actif) - 1); }
  else if (e.key === 'Escape') { e.stopPropagation(); if (ouvert) replier(); else if (ou.value) effacer(); }
});
barre.addEventListener('submit', e => { e.preventDefault(); if (boite.hidden) proposer(); aller(trouves[Math.max(0, actif)]); });
choix.addEventListener('pointerdown', e => e.preventDefault()); choix.addEventListener('click', e => { const li = e.target.closest('li'); if (li) aller(trouves[[...choix.children].indexOf(li)]); });
function effacer() { const avait = cible; oublier(); if (avait && !chosen) { cam = HOME(); apply(900); } ou.focus(); }
$('#ou-vide').addEventListener('click', effacer);

/* --- gestes --- */
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), zoom = f => { cam.dist = clamp(cam.dist * f, 45, 3600); };
function pan(dx, dy) { const s = cam.dist * 2 * Math.tan(cam.fov * R / 2) / st.h, c = Math.cos(cam.az), n = Math.sin(cam.az); cam.target.x = clamp(cam.target.x - dx * s * c - dy * s * n * 1.3, -geo.dx, geo.dx); cam.target.z = clamp(cam.target.z + dx * s * n - dy * s * c * 1.3, -geo.dz, geo.dz); }
function turn(dx, dy) { if (st.inside) { look = clamp(look - dx * .0025, -.75, .75); st.stop(); st.set(st.window(chosen, { turn: look, oy: -.04 })); return; } cam.az -= dx * .006; cam.pol = clamp(cam.pol - dy * .005, .12, 1.42); apply(); }
function gestes() {
  const ps = new Map(); let moved = 0, gap = 0, mid, angle = 0, depart = null;
  // le clic droit sert à pivoter : pas de menu sur la carte ni sur ses étiquettes (sauf dans un champ de saisie)
  map.addEventListener('contextmenu', e => { if (!e.target.closest('input, textarea')) e.preventDefault(); });
  const debut = e => { if (e.isPrimary) ps.clear(); /* un premier doigt posé : aucun autre n'est sur l'écran, on oublie tout doigt resté en mémoire */ canvas.setPointerCapture(e.pointerId); ps.set(e.pointerId, [e.clientX, e.clientY]); if (ps.size === 1) moved = 0; gap = 0; canvas.classList.add('drag'); };
  canvas.addEventListener('pointerdown', e => { depart = null; debut(e); });
  // une étiquette de prix ou un nom de lieu ne bloque pas la carte : on glisse depuis lui comme depuis le fond, un clic bref garde son effet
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
  recu = d; const neuf = reunir(d.biens, d.offres), avant = new Map(BIENS.map(l => [l.id, l])), vus = new Map([...avant].map(([i, l]) => [i, signe(l)])), tenu = chosen && avant.get(chosen), contenu = tenu && fiche.innerHTML.length + JSON.stringify([tenu.prix, tenu.alertes, tenu.annonces, tenu.parti, tenu.prixPerime]);
  for (const l of neuf) { const a = avant.get(l.id); if (a && a.x === l.x && a.z === l.z) { l.rue = a.rue; l.repere = a.repere; } if (l.jumeau && neuf.find(j => j.id === l.jumeau)?.dernier) l.dernier = true; }
  if (tenu) { // la fiche ouverte ne disparaît pas sous les yeux, et son bâtiment ne bouge pas
    const i = neuf.findIndex(l => l.id === chosen), n = neuf[i]; if (!n) { neuf.push({ ...tenu, parti: true }); retenu = true; } else if (signe(n) !== signe(tenu)) { neuf[i] = { ...tenu, parti: false, prix: n.prix, ancienPrix: n.ancienPrix, alertes: n.alertes, annonces: n.annonces, prixPerime: n.prixPerime }; retenu = true; }
  }
  const la = new Set(neuf.filter(l => !l.parti).map(l => l.id)), bilan = { plus: [...la].filter(i => !avant.has(i)).length, moins: [...avant].filter(([i, l]) => !la.has(i) && !l.parti).length, prix: neuf.filter(l => avant.has(l.id) && avant.get(l.id).prix !== l.prix).length };
  BIENS.splice(0, BIENS.length, ...neuf); preparer();
  if (st) { const carte = new Map(BIENS.filter(l => l.sur !== 'defaut').map(l => [l.id, l])); for (const id of Object.keys(st.town.homes)) if (!carte.has(id) || vus.get(id) !== signe(carte.get(id))) st.town.oter(id); for (const [id, l] of carte) if (!st.town.homes[id]) st.town.poser(l); st.setHour(+hour.value); }
  const panneau = $('.panel'), y = panneau.scrollTop, repere = !liste.hidden && y > 0 && [...$('#biens').children].find(e => e.getBoundingClientRect().bottom > panneau.getBoundingClientRect().top), haut = repere && repere.getBoundingClientRect().top, rid = repere && repere.firstChild.dataset.id;
  lister(); if (chosen) { const l = byId(chosen); if (!shown.includes(l)) { shown = [...shown, l]; if (st) montrer(); } if (contenu && JSON.stringify([tenu.prix, tenu.alertes, tenu.annonces, tenu.parti, tenu.prixPerime]) !== JSON.stringify([l.prix, l.alertes, l.annonces, l.parti, l.prixPerime])) { const dansFiche = fiche.contains(document.activeElement); remplir(l); if (st?.inside && $('#entrer')) $('#entrer').textContent = 'Revenir dehors'; if (dansFiche) fiche.focus({ preventScroll: true }); if (st?.town.homes[chosen]) ensoleiller(); } panneau.scrollTop = y; }
  else if (repere) { const e = $(`#biens [data-id="${rid}"]`); if (e) panneau.scrollTop += e.getBoundingClientRect().top - haut; } // la lecture de la liste ne saute pas
  return bilan;
}
const moment = d => { const t = new Date(d), h = t.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', ' h '); return t.toDateString() === new Date().toDateString() ? `à ${h}` : `le ${t.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} à ${h}`; };
let arrivees; const premieres = new Promise(r => { arrivees = r; }); // premières annonces affichées, ou échec
function direct() {
  const p = $('#direct'), q = $('#direct-texte'), f = $('#fraiche'); if (!/^https?:$/.test(location.protocol)) { p.className = 'note'; q.textContent = PLUS.releve ? `Relevé du ${new Date(PLUS.releve).toLocaleDateString('fr-FR')}. Lance Survol en direct pour suivre les annonces.` : ''; return; }
  let version = null, dernier = null, chargement = false, suite = false; const s = (n, t, v = t + 's') => n ? `${n} ${n > 1 ? v : t}` : '';
  const montre = ok => { if (SUR_LE_WEB) { const le = [dernier?.api, dernier?.sites].filter(Boolean).sort().at(-1); p.className = ''; q.textContent = le ? `Vérifié ${moment(le)}` : ''; return; } const le = [dernier?.api, dernier?.sites].filter(Boolean).sort().at(-1), vieux = SUR_LE_WEB && le && Date.now() - Date.parse(le) > 4 * 36e5; p.className = ok && !dernier?.panne && !vieux ? 'vit' : 'arret'; q.textContent = !ok ? `Mise à jour interrompue${le ? `, dernière vérification ${moment(le)}` : ''}` : dernier.panne ? `Stream Estate ne répond pas${dernier.api ? `, dernière vérification ${moment(dernier.api)}` : ''}` : vieux ? `Surveillance en retard, dernière vérification ${moment(le)}` : le ? SUR_LE_WEB ? `À jour, vérifié ${moment(le)}` : `En direct, vérifié ${moment(le)}` : 'En direct, première vérification en cours'; };
  const annonce = b => [s(b.plus, 'bien ajouté', 'biens ajoutés'), s(b.moins, 'bien retiré', 'biens retirés'), s(b.prix, 'prix modifié', 'prix modifiés')].filter(Boolean).join(', '), attendues = () => { if (SUR_LE_WEB) return; $('#attente').textContent = dernier.attente ? `${s(dernier.attente, 'nouveau bien repéré', 'nouveaux biens repérés')}, pas encore récupéré${dernier.attente > 1 ? 's' : ''}` : ''; };
  const charger = async () => {
    if (chargement) { suite = true; return; } chargement = true;
    try { do { suite = false; const r = await fetch('/api/biens', { cache: 'no-store' }); if (!r.ok) throw Error(r.status); const d = await r.json(), premiere = !version, b = actualiser(d); version = r.headers.get('X-Version'); const t = annonce(b); if (!premiere && t) f.textContent = `${t} ${moment(Date.now())}`; } while (suite); } catch (e) { console.warn('Mise à jour impossible', e); } finally { chargement = false; }
  };
  if (SUR_LE_WEB) { // pas de flux en ligne : la page ouverte redemande toutes les cinq minutes, et à chaque retour dessus
    let tag = null, enCours = false, fait = 0; const demander = async () => {
      if (enCours || document.hidden && recu) return; enCours = true; let attente = 3e5;
      try { const r = await fetch('/api/biens', { cache: 'no-cache' }); if (!r.ok) throw Error(r.status); const t = r.headers.get('etag'), d = await r.json(); dernier = d.etat; if (!tag || t !== tag) { const premiere = !recu, b = actualiser(d); tag = t; const n = annonce(b); if (premiere) { if (ask && !chosen) choisir(ask, false); } else if (n) f.textContent = `${n} ${moment(Date.now())}`; } montre(true); attendues(); }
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
  $('#biens').inert = mobile.matches && e === 'bas'; /* repliée, la liste est cachée : le clavier ne doit pas s'y perdre */ if (!mobile.matches) return; coinsVus = null; const avant = bande; feuilleEtat = e; if (e !== 'haut') bande = e; /* tout en haut, le panneau couvre la carte : elle garde son cadrage, rien n'est redessiné pour rien */ const p = positions(); panneau.classList.toggle('haut', e === 'haut'); panneau.style.top = p[e] + 'px'; if (e !== 'haut') panneau.scrollTop = 0;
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
  bascule.hidden = !vers || !!st?.inside; if (!vers) return; bascule.classList.toggle('dessus', vers === 'liste'); $('.hourbar').style.setProperty('--bascule', vers === 'liste' ? '3.9rem' : '0px');
  bascule.querySelector('svg').innerHTML = ICONES[vers]; bascule.querySelector('span').textContent = vers === 'carte' ? 'Voir la carte' : vers === 'haut' ? 'Voir toute la fiche' : 'Voir la liste';
}
bascule.addEventListener('click', () => feuille(feuilleEtat === 'haut' ? chosen ? 'mi' : 'bas' : 'haut'));
// toucher le panneau replié ouvre la liste
panneau.addEventListener('click', e => { if (mobile.matches && feuilleEtat === 'bas' && !chosen && !e.target.closest('button, a, input, select')) feuille('haut'); });
$('#ouvrir-filtres').addEventListener('click', () => dialogue.showModal());
$('#filtres-voir').addEventListener('click', () => { dialogue.close(); if (chosen) fermer(); feuille('bas'); });
$('#filtres-dialogue .fermer').addEventListener('click', () => dialogue.close());
$('#filtres-raz').addEventListener('click', () => { sansFiltre(); lister(true); });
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
if (url.get('projet')) form.projet.value = url.get('projet'); for (const k of ['zone', 'type', 'pieces']) if (url.get(k)) { form[k].value = url.get(k); if (form[k].selectedIndex < 0) form[k].selectedIndex = 0; }
tri.value = url.get('tri') || ''; if (tri.selectedIndex < 0) tri.selectedIndex = 0; budgets(url.get('max')); const ask = url.get('bien'); lister(); etat(); situer(44.855, 14.07); if (SUR_LE_WEB) direct();
// construire la 3D bloque la page : la liste passe d'abord, sans attendre plus de trois secondes
Promise.all([document.fonts.load('600 20px Figtree').catch(() => {}), SUR_LE_WEB && Promise.race([premieres, new Promise(r => setTimeout(r, 3000))])]).then(() => requestAnimationFrame(() => setTimeout(() => {
  try { st = createStage(canvas, { ville: () => buildQuartier(geo, BIENS, { leger: innerWidth < 760 }), shadow: innerWidth < 760 ? 2048 : 4096, onSky: (a, b) => { map.style.setProperty('--sky', a); map.style.setProperty('--sky-low', b); } }); }
  catch (e) { console.error(e); map.classList.add('indoors'); $('.controls').hidden = true; $('.hourbar').hidden = true; $('#sans3d').hidden = false; if (ask) choisir(ask); if (!SUR_LE_WEB) direct(); return; }
  st.after.push(placer); st.setHour(+hour.value); st.size(map.clientWidth, map.clientHeight); cam = HOME(); poserReperes(); st.set(st.orbit(cam)); gestes(); lister(); if (ask) choisir(ask, false); document.documentElement.classList.add('has-3d'); if (!SUR_LE_WEB) direct();
  new ResizeObserver(() => { coinsVus = null; const w = map.clientWidth, h = map.clientHeight; if (w === st.w && h === st.h) return; const large = w !== st.w; st.size(w, h); if (!chosen && large) { cam = accueil(); apply(); } else if (cam) apply(); st.draw(); }).observe(map);
})));
