import { Vector3 } from 'three';
import { createStage, situer } from './stage.js';
import { buildQuartier, nomRue, rueProche } from './quartier3d.js';
import { euro, heures } from './data.js';
import ZONES from '../tools/zones.json';
import geoCauderan from './cauderan-geo.json';
import geoBouscat from './bouscat-geo.json';
import contourCauderan from '../tools/cauderan.json';
import contourBouscat from '../tools/bouscat.json';
// annonces locales, non publiées : voir tools/annonces.mjs puis tools/quartier.mjs
import biensCauderan from '../donnees/biens.json';
import biensBouscat from '../donnees/biens-bouscat.json';

const $ = s => document.querySelector(s), R = Math.PI / 180, url = new URLSearchParams(location.search);
const map = $('.map'), canvas = $('#maquette'), form = $('#filtres'), fiche = $('#fiche'), liste = $('#liste'), veil = $('.veil'), hour = $('#heure'), tags = $('#prix');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const TOUT = { cauderan: { geo: geoCauderan, biens: biensCauderan, contour: contourCauderan }, bouscat: { geo: geoBouscat, biens: biensBouscat, contour: contourBouscat } };
const zone = Object.hasOwn(TOUT, url.get('zone')) ? url.get('zone') : 'cauderan', Z = ZONES[zone], { geo, biens: BIENS } = TOUT[zone];
let st, chosen = null, shown = BIENS, cam, tagEls = {}, look = 0, soleil = [];

/* --- textes : les annonces viennent de l'extérieur, tout est échappé --- */
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const byId = id => BIENS.find(l => l.id === id), prix = l => euro(l.prix) + (l.deal === 'location' ? ' par mois' : ''), m2 = n => n.toLocaleString('fr-FR') + ' m²';
const ordre = { verifie: 0, probable: 1, approche: 2, defaut: 3 };
for (const l of BIENS) { if (l.jumeau && byId(l.jumeau)?.dernier) l.dernier = true; l.nom = `${l.type} ${l.pieces ? l.pieces + (l.pieces > 1 ? ' pièces' : ' pièce') : ''}`.trim(); }
BIENS.sort((a, b) => ordre[a.sur] - ordre[b.sur] || a.prix - b.prix);
const COURT = { verifie: 'Immeuble identifié', probable: 'Immeuble probable', approche: 'Position approximative', defaut: 'Sans position fiable' };
const court = l => l.type === 'Maison' ? COURT[l.sur].replace('Immeuble', 'Maison').replace('identifié', 'identifiée') : COURT[l.sur];
const LONG = {
  verifie: 'Le point de l’annonce tombe sur ce bâtiment, et sa taille correspond au bien.', probable: 'C’est le bâtiment le plus proche du point indiqué qui correspond à l’étage et à la surface. À confirmer avec l’agence.',
  approche: 'Le bien est près du cercle. Les données ne permettent pas de désigner un bâtiment.', defaut: 'Plusieurs annonces sans rapport partagent le même point, ou l’annonce cite un autre secteur. Ce bien n’est donc pas placé sur la carte.'
};
for (const l of BIENS) if (l.sur !== 'defaut') { l.rue = rueProche(geo, l.x, l.z); l.repere = geo.lieux.filter(q => q.k !== 'service').map(q => ({ n: q.n, d: Math.hypot(q.x - l.x, q.z - l.z) })).sort((a, b) => a.d - b.d)[0]; }
const metres = d => d < 1000 ? Math.round(d / 10) * 10 + '\u00a0m' : (d / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + '\u00a0km';
const etage = n => n === 0 ? 'Rez-de-chaussée' : n === 1 ? '1er étage' : n + 'e étage';
$('.lieu').textContent = Z.titre; document.title = Z.nom + ' en 3D, Survol'; map.setAttribute('aria-label', 'Carte 3D : ' + Z.nom);
$(`.zones [data-zone=${zone}]`).setAttribute('aria-current', 'page');
$('#sources').textContent = `${BIENS.length ? BIENS.length + ' annonces relevées via Stream Estate. ' : ''}${geo.sources} Les toits, couleurs et fenêtres sont inventés, et le terrain est à plat. Essai local, non publié.`;

/* --- filtres et liste --- */
const BUDGET = { location: [700, 900, 1200, 1500], vente: [200000, 300000, 450000, 600000, 900000] };
function budgets(keep) { const d = form.projet.value; form.max.disabled = !d; form.max.innerHTML = `<option value="">${d ? 'Sans limite' : 'Choisir un projet'}</option>` + (BUDGET[d] || []).map(n => `<option value="${n}">${euro(n)}</option>`).join(''); form.max.value = (BUDGET[d] || []).includes(+keep) ? keep : ''; }
function lister(move) {
  const f = form; shown = BIENS.filter(l => (!f.projet.value || l.deal === f.projet.value) && (!f.type.value || l.type === f.type.value) && (+f.pieces.value === 1 || (l.pieces || 0) >= +f.pieces.value) && (!f.max.value || l.prix <= +f.max.value) && (!f.dpe.value || l.dpe && l.dpe <= f.dpe.value));
  $('#compte').textContent = shown.length ? shown.length + (shown.length > 1 ? ' biens' : ' bien') : BIENS.length ? 'Aucun bien avec ces filtres' : 'Les offres de cette zone ne sont pas encore récupérées'; $('#raz').hidden = shown.length === BIENS.length;
  $('#biens').innerHTML = shown.map(l => `<li><button type="button" data-id="${esc(l.id)}" class="${l.deal}">${l.photos[0] ? `<img src="${esc(l.photos[0])}" alt="" width="300" height="300" loading="lazy">` : ''}<strong>${esc(l.nom)}</strong><span>${m2(l.m2)}${l.dpe ? ', DPE ' + esc(l.dpe) : ''}</span><b>${prix(l)}</b><small>${l.rue ? esc(l.rue) + ', ' + court(l).toLowerCase() : court(l)}</small></button></li>`).join('');
  adresse(); if (!st) return; montrer(); if (move) { cam = HOME(); apply(900); }
}
const surCarte = () => shown.filter(l => l.sur !== 'defaut');
function montrer() { st.show(surCarte().map(l => l.id), chosen && st.town.homes[chosen] ? chosen : null); etiquettes(); }
function adresse() { const p = new URLSearchParams(); for (const k of ['projet', 'type', 'max', 'dpe']) if (form[k].value) p.set(k, form[k].value); if (+form.pieces.value > 1) p.set('pieces', form.pieces.value); p.set('zone', zone); for (const a of document.querySelectorAll('[data-zone]')) { const q = new URLSearchParams(p); q.set('zone', a.dataset.zone); a.setAttribute('href', '?' + q); } if (chosen) p.set('bien', chosen); try { history.replaceState(null, '', '?' + p); } catch {} }
form.addEventListener('submit', e => e.preventDefault());
form.addEventListener('change', e => { if (e.target.name === 'projet') budgets(form.max.value); lister(true); });
$('#raz').addEventListener('click', () => { form.reset(); budgets(); lister(true); form.projet[0].focus(); });
$('#biens').addEventListener('click', e => { const b = e.target.closest('button'); if (b) choisir(b.dataset.id); });
for (const [n, on] of [['pointerover', true], ['pointerout', false], ['focusin', true], ['focusout', false]]) $('#biens').addEventListener(n, e => { const b = e.target.closest('button'); if (b) tagEls[b.dataset.id]?.classList.toggle('on', on); });

/* --- caméra --- */
const HOME = () => { const n = st.w < 700; return { az: -26 * R, pol: 50 * R, dist: n ? 940 : 960, target: new Vector3(n ? -50 : -30, 0, n ? 150 : 90), fov: n ? 38 : 34, ox: 0, oy: -.03 }; };
const apply = ms => { const v = st.orbit(cam); ms ? st.to(v, ms) : (st.stop(), st.set(v)); };
const viser = id => { const k = st.town.homes[id]; return k.approx ? { az: -26 * R, pol: 42 * R, dist: 230, target: new Vector3(k.b.m.elements[12], 4, k.b.m.elements[14]), fov: 34, ox: 0, oy: -.02 } : { ...st.clearOrbit(id, 115), oy: -.04 }; };

/* --- fiche --- */
const ligne = (n, v) => v === null || v === undefined || v === '' ? '' : `<dt>${n}</dt><dd>${esc(v)}</dd>`;
function plages(s) { const out = []; for (const q of s) { const l = out.at(-1); l && q - l[1] < .01 ? l[1] = q + .25 : out.push([q, q + .25]); } return out.filter(p => p[1] - p[0] >= .5).slice(0, 3).map(([a, b]) => `de ${heures(a)} à ${heures(b)}`).join(' puis '); }
function ensoleiller() { // mesuré sur les vrais volumes voisins
  const k = chosen && st?.town.homes[chosen]; soleil = k?.vue ? st.sunHours(chosen) : []; const d = $('#soleil'); if (d) d.textContent = soleil.length ? `${heures(soleil.length / 4)} sur cette façade le 21 juin${plages(soleil) ? ', ' + plages(soleil) : ''}` : 'Pas de soleil direct sur cette façade le 21 juin'; etat();
}
function choisir(id, focus = true) {
  const l = byId(id); if (!l) return; if (st?.inside) dehors(true); chosen = id; liste.hidden = true; fiche.hidden = false; fiche.className = l.deal;
  const k = st?.town.homes[id], j = l.jumeau && byId(l.jumeau), sites = l.annonces.filter(a => a.url), noms = [...new Set(l.agences)].filter(n => !/^(Annonceur|Proposé par)/.test(n));
  fiche.innerHTML = `<button class="back" type="button">Retour aux résultats</button>${l.photos.length ? `<div class="photos" tabindex="0" role="group" aria-label="Photos de l’annonce">${l.photos.map((p, i) => `<img src="${esc(p)}" alt="Photo ${i + 1} de l’annonce" width="640" height="480" loading="${i ? 'lazy' : 'eager'}">`).join('')}</div>` : ''}
  <h1 id="fiche-nom" class="ts-title">${esc(l.nom)}, ${m2(l.m2)}</h1><div><p class="price">${prix(l)}</p><p>${l.deal === 'vente' ? euro(l.prix / l.m2) + ' le m²' : l.charges === true ? 'Charges comprises' : l.charges === false ? 'Hors charges' : 'Charges non précisées'}</p></div>
  ${k?.vue ? '<button id="entrer" class="ts-button" type="button">Voir depuis la fenêtre</button>' : ''}
  <div class="position"><strong>${court(l)}</strong>${LONG[l.sur]}${l.bat !== null && !k?.vue && st ? ' L’étage n’est pas indiqué, la vue depuis la fenêtre n’est donc pas proposée.' : ''}</div>
  <dl>${l.rue ? ligne(l.bat === null ? 'Autour de' : 'Rue proche', l.rue) + ligne('Repère', `${l.repere.n}, à ${l.bat === null ? 'environ ' : ''}${metres(l.repere.d)}`) : ''}${ligne('Étage', l.etage === null ? null : etage(l.etage) + (l.dernier ? ', le dernier' : ''))}${ligne('Chambres', l.chambres)}${ligne('Terrain', l.terrain && m2(l.terrain))}${ligne('DPE', l.dpe && l.dpe + (l.ges ? `, gaz à effet de serre ${l.ges}` : ''))}${ligne('Construction', l.annee)}${ligne('En plus', l.plus.join(', '))}${k?.vue ? '<dt>Soleil</dt><dd id="soleil"></dd>' : ''}</dl>
  ${j ? `<p>Une autre fiche décrit sans doute le même appartement à <b>${euro(j.prix)}</b>. <button class="back" id="jumeau" type="button">Voir cette fiche</button></p>` : ''}
  <details><summary>Texte de l’annonce</summary><p><b>${esc(l.titre)}</b>\n${esc(l.texte)}</p></details>
  ${noms.length ? `<div><h2>Annonceurs</h2><ul>${noms.map(n => `<li>${esc(n)}</li>`).join('')}</ul></div>` : ''}
  ${sites.length ? `<div><h2>Annonces d’origine</h2><ul>${sites.slice(0, 8).map(a => `<li><a class="link" href="${esc(a.url)}" target="_blank" rel="noopener noreferrer">Voir sur ${esc(a.site || new URL(a.url).hostname)}</a></li>`).join('')}</ul></div>` : ''}
  <p class="note">Vu en ligne le ${new Date(l.vu).toLocaleDateString('fr-FR')}.</p>`;
  fiche.querySelector('.back').addEventListener('click', retour); $('#entrer')?.addEventListener('click', () => st.inside ? dehors() : dedans()); $('#jumeau')?.addEventListener('click', () => choisir(j.id));
  for (const i of fiche.querySelectorAll('.photos img')) i.addEventListener('error', () => i.remove());
  $('.panel').scrollTop = 0; if (focus) fiche.focus({ preventScroll: true }); adresse(); etat();
  if (st) { if (!shown.includes(l)) shown = [...shown, l]; montrer(); if (k) { k.use?.(0); cam = viser(id); ensoleiller(); } else cam = HOME(); apply(1200); }
}
function retour() { const id = chosen; if (st?.inside) dehors(true); chosen = null; fiche.hidden = true; liste.hidden = false; lister(true); etat(); const b = $(`#biens [data-id="${id}"]`) || form.projet[0]; b.focus({ preventScroll: true }); b.scrollIntoView({ block: 'nearest' }); }
function fondu(swap, then) { if (calm.matches) { swap(); then?.(); return; } veil.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, fill: 'forwards' }).onfinish = () => { swap(); veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, fill: 'forwards' }); then?.(); }; }
function dedans() {
  const id = chosen, k = st.town.homes[id]; look = 0; st.stop(); st.to({ pos: k.front.clone().addScaledVector(k.n, 9), look: k.front.clone(), fov: 34, ox: 0, oy: 0 }, 900);
  setTimeout(() => fondu(() => { if (chosen !== id) return; st.stop(); st.enter(id); st.set(st.window(id, { back: 1.6, oy: -.04 })); document.body.classList.add('indoors'); $('#sortir').hidden = false; $('#cote').hidden = k.sides < 2; $('#entrer').textContent = 'Revenir dehors'; }, () => chosen === id && st.inside && st.to(st.window(id, { oy: -.04 }), 900)), calm.matches ? 0 : 620);
}
function dehors(now) {
  const f = () => { st.enter(null); montrer(); document.body.classList.remove('indoors'); $('#sortir').hidden = $('#cote').hidden = true; if ($('#entrer')) $('#entrer').textContent = 'Voir depuis la fenêtre'; if (chosen) { cam = viser(chosen); apply(); } };
  if (now) return f(); fondu(f, () => $('#entrer')?.focus({ preventScroll: true }));
}
$('#sortir').addEventListener('click', () => dehors());
$('#cote').addEventListener('click', () => fondu(() => { const k = st.town.homes[chosen]; if (!k || !st.inside) return; look = 0; st.stop(); k.use((k.side + 1) % k.sides); st.enter(chosen); st.set(st.window(chosen, { oy: -.04 })); ensoleiller(); }));
addEventListener('keydown', e => { if (e.key !== 'Escape' || !chosen) return; st?.inside ? dehors() : retour(); });

/* --- prix sur la carte --- */
function etiquettes() {
  tags.innerHTML = ''; tagEls = {};
  for (const l of surCarte()) { const b = document.createElement('button'); b.type = 'button'; b.className = l.deal + (l.bat === null ? ' approx' : ''); b.textContent = euro(l.prix); b.setAttribute('aria-label', `${l.nom}, ${prix(l)}, ${court(l)}`); b.tabIndex = -1; b.addEventListener('click', () => choisir(l.id)); tags.append(b); tagEls[l.id] = b; } st.request();
}
function placer() {
  if (st.inside) return; const boxes = coins(), points = [], pts = surCarte().map(l => ({ l, p: st.project(st.town.homes[l.id].top) })).sort((a, b) => (b.l.id === chosen) - (a.l.id === chosen) || a.p.z - b.p.z);
  const garde = st.w < 700 && !chosen && noms.find(o => o.dec); // petit écran : l'église garde toujours sa place
  if (garde) { const p = st.project(garde.pts[0]); boxes.push(Object.assign([p.x - garde.w / 2 - 3, p.y - garde.h / 2 - 2, p.x + garde.w / 2 + 3, p.y + garde.h / 2 + 2], { pour: garde })); }
  for (const { l, p } of pts) {
    const b = tagEls[l.id]; if (!b) continue; const w = euro(l.prix).length * 9 + 22; b.hidden = p.z > 1 || p.x < 10 || p.x > st.w - 10 || p.y < 10 || p.y > st.h;
    const r = [p.x - w / 2 - 3, p.y - 50, p.x + w / 2 + 3, p.y - 8], hit = r[0] < 0 || r[2] > st.w || r[1] < 0 || boxes.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]) || (chosen && st.town.homes[chosen] && l.id !== chosen);
    b.classList.toggle('dot', !!hit); if (!hit) boxes.push(r); else if (!b.hidden) points.push([p.x - 11, p.y - 11, p.x + 11, p.y + 11]); b.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,${hit ? '-50%' : 'calc(-100% - 14px)'})`;
  }
  placerReperes([...boxes, ...points]);
}

/* --- repères : rues, lieux, directions et carte de situation --- */
const noms = []; let cones = [];
function poserReperes() {
  const box = $('#reperes'), add = (k, t, pts, extra = '') => { const el = document.createElement('div'); el.className = k; el.innerHTML = extra; el.append(t); box.append(el); noms.push({ k, el, pts, i: 0, w: el.offsetWidth, h: el.offsetHeight }); return noms.at(-1); };
  for (const v of geo.vers) { const f = Math.min((geo.dx - 12) / Math.abs(v.x), (geo.dz - 12) / Math.abs(v.z)), pts = [1, .92, .84, .76, .68, .6, .52].map(t => new Vector3(v.x * f * t, 6, v.z * f * t)); add('vers', `${v.n}, ${metres(Math.hypot(v.x, v.z))}`, pts, '<svg viewBox="0 0 16 16"><path d="M8 1l6 13-6-3-6 3z"/></svg>').dir = new Vector3(v.x, 0, v.z).setLength(30); }
  const grands = geo.lieux.filter(l => l.k === 'eglise' || l.k === 'mairie'); for (const l of grands) { const o = add('lieu', l.n, Array(9).fill(new Vector3(l.x, l.k === 'eglise' ? 22 : 14, l.z))), w = o.w / 2 + 12; o.dec = [[0, 0], [0, 24], [0, -24], [w, 0], [-w, 0], [w, 26], [-w, 26], [w, -26], [-w, -26]]; } // se décale si un prix occupe la place
  const rues = {}; for (const r of geo.rues) if (r.n && r.i <= 4) for (let i = 1; i < r.p.length; i++) { const [a, b] = [r.p[i - 1], r.p[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 45); for (let j = 0; j < n; j++) { const t = (j + .5) / n; (rues[nomRue(r.n)] ??= []).push(new Vector3(a[0] + (b[0] - a[0]) * t, 1, a[1] + (b[1] - a[1]) * t)); } }
  for (const [n, p] of Object.entries(rues)) { const m = p.reduce((s, q) => s.add(q), new Vector3()).divideScalar(p.length); add('rue', n, p.filter(q => Math.abs(q.x) < geo.dx - 20 && Math.abs(q.z) < geo.dz - 20).sort((a, b) => a.distanceTo(m) - b.distanceTo(m))); }
  for (const l of geo.lieux) if (!grands.includes(l)) add('lieu', l.n, [new Vector3(l.x, 13, l.z)]);
}
function coins() { const p = $('.map .situation'), c = $('.controls'); return [p.offsetWidth ? [0, 0, p.offsetLeft + p.offsetWidth + 6, p.offsetTop + p.offsetHeight + 6] : [0, 0, 140, 64], [c.offsetLeft - 8, 0, st.w, c.offsetTop + c.offsetHeight + 6]]; }
const rang = o => o === noms.find(q => q.dec) ? 0 : o.k === 'rue' ? 1 : o.dir ? 3 : 2;
function placerReperes(pris) {
  const bas = $('.hourbar').offsetTop;
  for (const o of st.w < 700 ? [...noms].sort((a, b) => rang(a) - rang(b)) : noms) { // petit écran : les rues et lieux d'abord
    const essai = i => { const p = st.project(o.pts[i]); if (p.z > 1) return null; let x = p.x + (o.dec?.[i][0] || 0), y = p.y + (o.dec?.[i][1] || 0); if (o.k === 'vers') x = clamp(x, o.w / 2 + 6, st.w - o.w / 2 - 6); if (!o.dec && Math.abs(x - p.x) > o.w / 2) return null; const r = [x - o.w / 2 - 3, y - o.h / 2 - 2, x + o.w / 2 + 3, y + o.h / 2 + 2]; return r[0] < 0 || r[2] > st.w || r[1] < 4 || r[3] > bas || pris.some(q => q.pour !== o && r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]) ? null : { r, x, y, p }; };
    if (o.dir || o.dec) o.i = 0; let v = essai(o.i); for (let i = 0; !v && i < o.pts.length; i++) if (v = essai(i)) o.i = i; // garde sa place tant qu'elle est libre
    o.el.hidden = !v; if (!v) continue; pris.push(v.r); o.el.style.transform = `translate(${(v.x - o.w / 2).toFixed(1)}px,${(v.y - o.h / 2).toFixed(1)}px)`;
    if (o.dir) { const q = st.project(o.pts[o.i].clone().add(o.dir)); o.el.firstChild.style.transform = `rotate(${Math.atan2(q.x - v.p.x, v.p.y - q.y).toFixed(3)}rad)`; }
  }
  for (const c of cones) c.setAttribute('transform', `translate(${(ICI[0] + cam.target.x).toFixed()} ${(ICI[1] + cam.target.z).toFixed()}) rotate(${(-cam.az / R).toFixed(1)})`);
}
// plan commun aux deux zones, en mètres autour du centre de Caudéran
const plan = ([lon, lat]) => [Math.round((lon - ZONES.cauderan.lon) * 111320 * Math.cos(44.8548 * R)), Math.round((ZONES.cauderan.lat - lat) * 111132)], ICI = plan([Z.lon, Z.lat]);
function situation() {
  const forme = k => `<path d="${'M' + TOUT[k].contour.contour.coordinates[0].map(plan).join('L') + 'Z'}" fill="${k === zone ? '#a9cde4' : '#d5e2ea'}" stroke="#fff" stroke-width="50"/>`;
  const carre = k => { const [x, z] = plan([ZONES[k].lon, ZONES[k].lat]), { dx, dz } = TOUT[k].geo, r = `<rect x="${x - dx}" y="${z - dz}" width="${2 * dx}" height="${2 * dz}" rx="60"/>`; return k === zone ? r.replace('/>', ' fill="#14232e"/>') : `<a class="autre" data-zone="${k}" href="?zone=${k}" aria-label="Voir ${ZONES[k].nom}">${r}</a>`; };
  const svg = `<svg viewBox="-2900 -3050 6800 5450" role="group" aria-label="Plan de situation : Caudéran et Le Bouscat, au nord-ouest du centre de Bordeaux">${Object.keys(TOUT).map(forme).join('')}<g class="cone"><path d="M0 0L-620 -1150A1300 1300 0 0 1 620 -1150Z" fill="#14232e" opacity=".22"/></g>${Object.keys(TOUT).map(carre).join('')}<text x="-420" y="1000" text-anchor="middle">Caudéran</text><text x="1750" y="-1900" text-anchor="start">Le Bouscat</text><text x="3800" y="2200" text-anchor="end">Bordeaux centre</text><text x="-2850" y="2200">Mérignac</text><text x="-2850" y="-2050">Eysines</text></svg>`;
  document.querySelectorAll('.situation').forEach(e => { e.innerHTML = svg; }); cones = [...document.querySelectorAll('.cone')];
}
situation();

/* --- gestes --- */
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), zoom = f => { cam.dist = clamp(cam.dist * f, 45, 1500); };
function pan(dx, dy) { const s = cam.dist * 2 * Math.tan(cam.fov * R / 2) / st.h, c = Math.cos(cam.az), n = Math.sin(cam.az); cam.target.x = clamp(cam.target.x - dx * s * c - dy * s * n * 1.3, -geo.dx, geo.dx); cam.target.z = clamp(cam.target.z + dx * s * n - dy * s * c * 1.3, -geo.dz, geo.dz); }
function turn(dx, dy) { if (st.inside) { look = clamp(look - dx * .0025, -.75, .75); st.stop(); st.set(st.window(chosen, { turn: look, oy: -.04 })); return; } cam.az -= dx * .006; cam.pol = clamp(cam.pol - dy * .005, .12, 1.42); apply(); }
function gestes() {
  const ps = new Map(); let moved = 0, gap = 0, mid;
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); ps.set(e.pointerId, [e.clientX, e.clientY]); if (ps.size === 1) moved = 0; gap = 0; canvas.classList.add('drag'); });
  canvas.addEventListener('pointermove', e => {
    const o = ps.get(e.pointerId); if (!o) return; const dx = e.clientX - o[0], dy = e.clientY - o[1]; moved += Math.abs(dx) + Math.abs(dy); ps.set(e.pointerId, [e.clientX, e.clientY]);
    if (ps.size === 2) { const [a, b] = [...ps.values()], g = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (gap && !st.inside) { zoom(gap / g); pan(m[0] - mid[0], m[1] - mid[1]); apply(); } gap = g; mid = m; }
    else if ((e.buttons === 2 || e.shiftKey) && !st.inside) { pan(dx, dy); apply(); } else if (moved > 4) turn(dx, dy);
  });
  const up = e => { if (!ps.delete(e.pointerId)) return; gap = 0; if (!ps.size) canvas.classList.remove('drag'); if (e.type === 'pointerup' && moved < 6 && !st.inside) { const r = canvas.getBoundingClientRect(), id = st.hit(e.clientX - r.left, e.clientY - r.top); if (id) choisir(id); } };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => { e.preventDefault(); if (st.inside) return; zoom(Math.exp(clamp(e.deltaY, -120, 120) * .0012)); apply(); }, { passive: false });
  const act = { in: () => zoom(.7), out: () => zoom(1.4), left: () => { cam.az -= Math.PI / 4; }, right: () => { cam.az += Math.PI / 4; } };
  document.querySelectorAll('[data-do]').forEach(b => b.addEventListener('click', () => { act[b.dataset.do](); apply(350); }));
  canvas.addEventListener('keydown', e => { const z = f => { if (!st.inside) { zoom(f); apply(); } }, k = { ArrowLeft: () => turn(22, 0), ArrowRight: () => turn(-22, 0), ArrowUp: () => turn(0, 16), ArrowDown: () => turn(0, -16), '+': () => z(.88), '=': () => z(.88), '-': () => z(1.14) }[e.key]; if (k) { e.preventDefault(); k(); } });
}

/* --- heure --- */
function etat() { const h = +hour.value, k = chosen && st?.town.homes[chosen], t = k?.vue ? (soleil.some(q => h >= q && h < q + .25) ? 'façade au soleil' : 'façade à l’ombre') : 'le 21 juin'; $('#heure-texte').textContent = heures(h); $('#etat').textContent = t; hour.setAttribute('aria-valuetext', heures(h) + ', ' + t); }
hour.addEventListener('input', () => { st?.setHour(+hour.value); etat(); });

/* --- départ --- */
if (url.get('projet')) form.projet.value = url.get('projet'); for (const k of ['type', 'pieces', 'dpe']) if (url.get(k)) { form[k].value = url.get(k); if (form[k].selectedIndex < 0) form[k].selectedIndex = 0; }
budgets(url.get('max')); const ask = url.get('bien'); lister(); etat(); situer(44.855, 14.07);
document.fonts.load('600 20px Figtree').catch(() => {}).then(() => requestAnimationFrame(() => setTimeout(() => {
  try { st = createStage(canvas, { ville: () => buildQuartier(geo, BIENS), shadow: innerWidth < 760 ? 2048 : 4096, onSky: (a, b) => { map.style.setProperty('--sky', a); map.style.setProperty('--sky-low', b); } }); }
  catch (e) { console.error(e); map.classList.add('indoors'); $('.controls').hidden = true; $('.hourbar').hidden = true; $('#sans3d').hidden = false; if (ask) choisir(ask); return; }
  st.after.push(placer); st.setHour(+hour.value); st.size(map.clientWidth, map.clientHeight); cam = HOME(); poserReperes(); st.set(st.orbit(cam)); gestes(); lister(); if (ask) choisir(ask, false); document.documentElement.classList.add('has-3d');
  new ResizeObserver(() => { const w = map.clientWidth, h = map.clientHeight; if (w === st.w && h === st.h) return; st.size(w, h); if (!chosen) { cam = HOME(); apply(); } st.draw(); }).observe(map);
})));
