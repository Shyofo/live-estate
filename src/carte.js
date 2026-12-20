import { Vector3 } from 'three';
import { createStage } from './stage.js';
import { LISTINGS, QUARTIERS, filtre, prix, euro, etage, pieces, byId, heures } from './data.js';
import { soleil, plages, auSoleil } from './soleil.js';

const $ = s => document.querySelector(s), R = Math.PI / 180, url = new URLSearchParams(location.search);
const map = $('.map'), canvas = $('#maquette'), form = $('#filtres'), fiche = $('#fiche'), liste = $('#liste'), veil = $('.veil'), hour = $('#heure'), tags = $('#prix');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let st, chosen = null, shown = LISTINGS, cam, tagEls = {}, look = 0;

/* --- filtres et liste --- */
const BUDGET = { location: [500, 700, 900, 1200, 1500], vente: [150000, 250000, 400000, 600000] };
function budgets(keep) {
  const d = form.projet.value; form.max.disabled = !d;
  form.max.innerHTML = `<option value="">${d ? 'Sans limite' : 'Choisir un projet'}</option>` + (BUDGET[d] || []).map(n => `<option value="${n}">${euro(n)}</option>`).join(''); form.max.value = (BUDGET[d] || []).includes(+keep) ? keep : '';
}
function lister(move) {
  const f = { deal: form.projet.value, q: form.q.value, type: form.type.value, rooms: +form.pieces.value, max: +form.max.value }; shown = filtre(f);
  $('#compte').textContent = shown.length ? shown.length + (shown.length > 1 ? ' biens' : ' bien') : 'Aucun bien avec ces filtres';
  $('#raz').hidden = !(f.deal || f.q || f.type || f.rooms > 1 || f.max);
  $('#biens').innerHTML = shown.map(l => `<li><button type="button" data-id="${l.id}" class="${l.deal}"><img src="assets/img/bien-${l.id}.webp" alt="" width="800" height="600" loading="lazy"><strong>${l.nom}</strong><span>${l.m2} m², ${QUARTIERS[l.q].nom}</span><b>${prix(l)}</b></button></li>`).join('');
  adresse(); if (!st) return; st.show(shown.map(l => l.id), chosen); etiquettes(); if (move) cadrer(f.q);
}
function adresse() { const p = new URLSearchParams(); for (const k of ['projet', 'q', 'type', 'max']) if (form[k].value) p.set(k, form[k].value); if (+form.pieces.value > 1) p.set('pieces', form.pieces.value); if (chosen) p.set('bien', chosen); try { history.replaceState(null, '', '?' + p); } catch {} }
form.addEventListener('submit', e => e.preventDefault());
form.addEventListener('change', e => { if (e.target.name === 'projet') budgets(form.max.value); lister(true); });
$('#raz').addEventListener('click', () => { form.reset(); budgets(); lister(true); form.projet[0].focus(); });
$('#biens').addEventListener('click', e => { const b = e.target.closest('button'); if (b) choisir(b.dataset.id); });
for (const [n, on] of [['pointerover', true], ['pointerout', false], ['focusin', true], ['focusout', false]]) $('#biens').addEventListener(n, e => { const b = e.target.closest('button'); if (b) tagEls[b.dataset.id]?.classList.toggle('on', on); });

/* --- caméra --- */
const HOME = () => { const n = st.w < 700, v = st.fit({ az: -28 * R, pol: 50 * R, rect: n ? [-.1, .12, 1.1, .8] : [.03, .06, .93, .86] }); return { az: -28 * R, pol: 50 * R, dist: v.dist, target: new Vector3(), fov: 24, ox: v.ox, oy: v.oy }; };
const LIEU = { vieille: [-40, 4, -30, 14, 230], port: [-10, 2, 84, 190, 260], gare: [106, 4, -20, 24, 210], coteaux: [0, 16, -98, 4, 260] };
const apply = ms => { const v = st.orbit(cam); ms ? st.to(v, ms) : (st.stop(), st.set(v)); };
function cadrer(q) { if (q) { const [x, y, z, az, d] = LIEU[q]; cam = { az: az * R, pol: 52 * R, dist: d, target: new Vector3(x, y, z), fov: 34, ox: 0, oy: -.03 }; } else cam = HOME(); apply(900); }
const viser = id => ({ ...st.clearOrbit(id, 100), oy: -.04 });

/* --- fiche --- */
function choisir(id, focus = true) {
  const l = byId(id); if (!l) return; if (st?.inside) dehors(true); chosen = id; liste.hidden = true; fiche.hidden = false; fiche.className = l.deal;
  fiche.innerHTML = `<button class="back" type="button">Retour aux résultats</button><h1 id="fiche-nom" class="ts-title">${l.nom}</h1><div><p class="price">${prix(l)}</p><p>${l.deal === 'vente' ? 'À vendre' : 'À louer'}, ${l.rue}, ${QUARTIERS[l.q].nom}</p></div>
  ${st ? '<button id="entrer" class="ts-button" type="button">Voir depuis la fenêtre</button>' : `<img src="assets/img/vue-${id}.webp" alt="Vue depuis la fenêtre" width="1000" height="700">`}
  <dl><dt>Surface</dt><dd>${l.m2} m²</dd><dt>Pièces</dt><dd>${l.rooms}</dd><dt>${l.type === 'Maison' ? 'Type' : 'Étage'}</dt><dd>${etage(l)}</dd><dt>Prix au m²</dt><dd>${euro(l.price / l.m2)}${l.deal === 'location' ? ' par mois' : ''}</dd><dt>En plus</dt><dd>${l.extra}</dd><dt>Soleil</dt><dd>${heures(soleil(id))} sur la façade le 21 juin, ${plages(id)}</dd></dl>
  <div><h2>${l.src.length > 1 ? `Proposé par ${l.src.length} agences` : 'Proposé par une seule source'}</h2><table>${l.src.map(([n, p]) => `<tr><th scope="row">${n}</th><td>${euro(p)}</td></tr>`).join('')}</table></div><p class="note">Annonce d’exemple. Aucune demande n’est envoyée.</p>`;
  fiche.querySelector('.back').addEventListener('click', retour); $('#entrer')?.addEventListener('click', () => st.inside ? dehors() : dedans());
  $('.panel').scrollTop = 0; if (focus) fiche.focus({ preventScroll: true }); adresse(); etat();
  if (st) { if (!shown.includes(l)) shown = [...shown, l]; st.show(shown.map(x => x.id), id); etiquettes(); cam = viser(id); apply(1200); }
}
function retour() { const id = chosen; if (st?.inside) dehors(true); chosen = null; fiche.hidden = true; liste.hidden = false; lister(); etat(); if (st) cadrer(form.q.value); const b = $(`#biens [data-id="${id}"]`) || form.projet[0]; b.focus({ preventScroll: true }); b.scrollIntoView({ block: 'nearest' }); }
function fondu(swap, then) { // la lumière passe, puis on est de l’autre côté
  if (calm.matches) { swap(); then?.(); return; }
  veil.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, fill: 'forwards' }).onfinish = () => { swap(); veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, fill: 'forwards' }); then?.(); };
}
function dedans() {
  const id = chosen, k = st.town.homes[id]; look = 0; st.stop(); st.to({ pos: k.front.clone().addScaledVector(k.n, 8), look: k.front.clone(), fov: 34, ox: 0, oy: 0 }, 900);
  setTimeout(() => fondu(() => { if (chosen !== id) return; st.stop(); st.enter(id); st.set(st.window(id, { back: 1.6, oy: -.04 })); document.body.classList.add('indoors'); $('#sortir').hidden = false; if ($('#entrer')) $('#entrer').textContent = 'Revenir dehors'; }, () => chosen === id && st.inside && st.to(st.window(id, { oy: -.04 }), 900)), calm.matches ? 0 : 620);
}
function dehors(now) {
  const f = () => { st.enter(null); st.show(shown.map(l => l.id), chosen); document.body.classList.remove('indoors'); $('#sortir').hidden = true; if ($('#entrer')) $('#entrer').textContent = 'Voir depuis la fenêtre'; if (chosen) { cam = viser(chosen); apply(); } };
  if (now) return f(); fondu(f, () => $('#entrer')?.focus({ preventScroll: true }));
}
$('#sortir').addEventListener('click', () => dehors());
addEventListener('keydown', e => { if (e.key !== 'Escape' || !chosen) return; st?.inside ? dehors() : retour(); });

/* --- prix sur la carte --- */
function etiquettes() {
  tags.innerHTML = ''; tagEls = {};
  for (const l of shown) { const b = document.createElement('button'); b.type = 'button'; b.className = l.deal; b.textContent = euro(l.price); b.setAttribute('aria-label', `${l.nom}, ${prix(l)}`); b.tabIndex = -1; b.addEventListener('click', () => choisir(l.id)); tags.append(b); tagEls[l.id] = b; }
  st.request();
}
function placer() {
  if (st.inside) return; const boxes = [];
  const pts = shown.map(l => ({ l, p: st.project(st.town.homes[l.id].top) })).sort((a, b) => (b.l.id === chosen) - (a.l.id === chosen) || a.p.z - b.p.z);
  for (const { l, p } of pts) {
    const b = tagEls[l.id]; if (!b) continue; const w = euro(l.price).length * 9 + 22, off = p.z > 1 || p.x < 10 || p.x > st.w - 10 || p.y < 10 || p.y > st.h; b.hidden = off || (chosen && l.id !== chosen && Math.abs(p.x) < 0);
    const r = [p.x - w / 2 - 3, p.y - 50, p.x + w / 2 + 3, p.y - 8], hit = boxes.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]) || (chosen && l.id !== chosen);
    b.classList.toggle('dot', !!hit); if (!hit) boxes.push(r); b.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,${hit ? '-50%' : 'calc(-100% - 14px)'})`;
  }
}

/* --- gestes --- */
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), zoom = f => { cam.dist = clamp(cam.dist * f, 45, 1100); };
function pan(dx, dy) { const s = cam.dist * 2 * Math.tan(cam.fov * R / 2) / st.h, c = Math.cos(cam.az), n = Math.sin(cam.az); cam.target.x = clamp(cam.target.x - dx * s * c - dy * s * n * 1.3, -160, 160); cam.target.z = clamp(cam.target.z + dx * s * n - dy * s * c * 1.3, -125, 125); }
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
  const act = { in: () => zoom(.75), out: () => zoom(1.33), left: () => { cam.az -= Math.PI / 4; }, right: () => { cam.az += Math.PI / 4; } };
  document.querySelectorAll('[data-do]').forEach(b => b.addEventListener('click', () => { act[b.dataset.do](); apply(350); }));
  canvas.addEventListener('keydown', e => { const k = { ArrowLeft: () => turn(22, 0), ArrowRight: () => turn(-22, 0), ArrowUp: () => turn(0, 16), ArrowDown: () => turn(0, -16), '+': () => { zoom(.88); apply(); }, '=': () => { zoom(.88); apply(); }, '-': () => { zoom(1.14); apply(); } }[e.key]; if (k && !(st.inside && /[-+=]/.test(e.key))) { e.preventDefault(); k(); } });
}

/* --- heure --- */
function etat() { const h = +hour.value, t = chosen ? (auSoleil(chosen, h) ? 'façade au soleil' : "façade à l’ombre") : 'le 21 juin'; $('#heure-texte').textContent = heures(h); $('#etat').textContent = t; hour.setAttribute('aria-valuetext', heures(h) + ', ' + t); }
hour.addEventListener('input', () => { st?.setHour(+hour.value); etat(); });

/* --- départ --- */
if (url.get('projet')) form.projet.value = url.get('projet'); for (const k of ['q', 'type', 'pieces']) if (url.get(k)) { form[k].value = url.get(k); if (form[k].selectedIndex < 0) form[k].selectedIndex = 0; }
budgets(url.get('max')); const ask = url.get('bien'); lister(); etat();
requestAnimationFrame(() => setTimeout(() => {
  try { st = createStage(canvas, { shadow: innerWidth < 760 ? 2048 : 4096, onSky: (a, b) => { map.style.setProperty('--sky', a); map.style.setProperty('--sky-low', b); } }); }
  catch { map.classList.add('indoors'); $('.controls').hidden = true; $('.hourbar').hidden = true; $('#sans3d').hidden = false; if (ask) choisir(ask); return; }
  st.after.push(placer); st.setHour(+hour.value); st.size(map.clientWidth, map.clientHeight); cam = HOME(); st.set(st.orbit(cam)); gestes(); lister(!!form.q.value); if (ask) choisir(ask, false);
  new ResizeObserver(() => { const w = map.clientWidth, h = map.clientHeight; if (w === st.w && h === st.h) return; st.size(w, h); if (!chosen && !form.q.value) { cam = HOME(); apply(); } st.draw(); }).observe(map);
}));
