import { Vector3 } from 'three';
import { createStage, ease } from './stage.js';
import { LISTINGS, QUARTIERS, filtre, prix, euro, etage, pieces, byId, heures } from './data.js';
import { soleil, plages, auSoleil } from './soleil.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], R = Math.PI / 180;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const lien = f => 'carte.html?' + new URLSearchParams(Object.entries(f).filter(([, v]) => v));

/* --- la maquette, du ciel à la fenêtre --- */
const flight = $('.flight'), canvas = $('#maquette'), veil = $('.veil'), opening = $('.opening'), beats = $$('.beat');
let st, az = -28, views, narrow;
function buildViews() {
  const w = canvas.clientWidth, h = canvas.clientHeight; narrow = w < 760; st.size(w, h);
  const o = narrow ? { ox: 0, oy: -.17 } : { ox: .16, oy: 0 }, far = narrow ? 1.35 : 1;
  views = [null,
    st.orbit({ target: new Vector3(-26, 6, -14), az: 14 * R, pol: 56 * R, dist: 190 * far, fov: 30, ...o }),
    st.facade('quai-lanternes', { away: 40 * far, up: 10, side: -15, fov: 32, ...o }),
    st.window('quai-lanternes', { back: narrow ? 3 : 3.6, fov: narrow ? 72 : 62, ox: narrow ? 0 : .17, oy: narrow ? -.2 : 0 })];
  hero();
}
const hero = () => { views[0] = st.fit({ az: az * R, pol: (narrow ? 50 : 56) * R, rect: narrow ? [.01, .1, .99, .5] : [.27, .25, .99, .985] }); };
function place() {
  const y = -flight.getBoundingClientRect().top, marks = [0, ...beats.map(b => b.offsetTop)];
  opening.style.opacity = Math.max(0, Math.min(1, 1.25 - y / innerHeight * 3)); opening.inert = y > innerHeight * .42;
  let i = 0; while (i < marks.length - 2 && y >= marks[i + 1]) i++;
  let t = Math.min(1, Math.max(0, (y - marks[i]) / (marks[i + 1] - marks[i])));
  t = calm.matches ? Math.round(t) : i ? Math.min(1, Math.max(0, (t - .22) / .56)) : Math.min(1, t / .8);
  if (i === 2) { // on avance vers la fenêtre, la lumière nous passe dessus, on est dedans
    const inside = t > .5, k = st.town.homes['quai-lanternes'], near = { ...views[2], pos: k.front.clone().addScaledVector(k.n, 9), ox: 0, oy: 0 };
    st.enter(inside ? 'quai-lanternes' : null); veil.style.opacity = calm.matches ? 0 : Math.max(0, 1 - Math.abs(t - .5) / .16);
    st.set(inside ? st.mix(st.window('quai-lanternes', { back: 1.2 }), views[3], ease(t * 2 - 1)) : st.mix(views[2], near, (t * 2) ** 2));
  } else { st.enter(null); veil.style.opacity = 0; st.set(st.mix(views[i], views[i + 1], ease(t))); }
}
function start() {
  try { st = createStage(canvas, { shadow: innerWidth < 760 ? 2048 : 4096, onSky: (a, b) => { flight.style.setProperty('--sky', a); flight.style.setProperty('--sky-low', b); } }); }
  catch { document.documentElement.classList.add('no-3d'); return; }
  st.setHour(16.5); st.show(LISTINGS.map(l => l.id)); buildViews(); place(); st.draw(); document.documentElement.classList.add('has-3d');
  let wait = false; addEventListener('scroll', () => { if (!wait) { wait = true; requestAnimationFrame(() => { wait = false; if (flight.getBoundingClientRect().bottom > -50) place(); }); } }, { passive: true });
  let cw = canvas.clientWidth, ch = canvas.clientHeight;
  new ResizeObserver(() => { if (canvas.clientWidth === cw && canvas.clientHeight === ch) return; cw = canvas.clientWidth; ch = canvas.clientHeight; buildViews(); place(); st.draw(); }).observe(canvas);
  let drag = null; const open = $('.opening');
  open.addEventListener('pointerdown', e => { if (e.target.closest('a,button') || e.button) return; drag = [e.clientX, az]; open.setPointerCapture(e.pointerId); open.classList.add('drag'); });
  open.addEventListener('pointermove', e => { if (!drag) return; az = drag[1] - (e.clientX - drag[0]) * .25; hero(); place(); });
  for (const n of ['pointerup', 'pointercancel']) open.addEventListener(n, () => { drag = null; open.classList.remove('drag'); });
  $$('[data-turn]').forEach(b => b.addEventListener('click', () => { const from = az, to = az + +b.dataset.turn, t0 = performance.now(), go = n => { const t = calm.matches ? 1 : Math.min(1, (n - t0) / 600); az = from + (to - from) * ease(t); hero(); place(); if (t < 1) requestAnimationFrame(go); }; requestAnimationFrame(go); }));
}
requestAnimationFrame(() => setTimeout(start));

/* --- recherche en une phrase --- */
const form = $('.phrase'), BUDGET = { location: [500, 700, 900, 1200, 1500], vente: [150000, 250000, 400000, 600000] };
const carte = l => `<li><a class="bien" href="${lien({ bien: l.id })}"><img src="assets/img/bien-${l.id}.webp" alt="L’immeuble sur la carte 3D, ${l.type === 'Maison' ? 'maison' : 'étage'} en couleur" width="800" height="600" loading="lazy"><strong>${l.nom}</strong><span>${pieces(l)}, ${l.m2} m², ${QUARTIERS[l.q].nom}</span><b class="${l.deal}">${prix(l)}</b></a></li>`;
function budgets() { const d = form.deal.value, keep = form.max.value; form.max.innerHTML = '<option value="">sans limite de prix</option>' + BUDGET[d].map(n => `<option value="${n}">pour ${euro(n)} maximum</option>`).join(''); form.max.value = BUDGET[d].includes(+keep) ? keep : d === 'location' ? '900' : '400000'; }
function chercher() {
  const f = { deal: form.deal.value, type: form.type.value, rooms: +form.rooms.value, q: form.q.value, max: +form.max.value }, r = filtre(f).sort((a, b) => a.price - b.price);
  $('#compte').textContent = r.length ? r.length + (r.length > 1 ? ' biens correspondent' : ' bien correspond') + (r.length > 3 ? '. Voici les trois moins chers.' : '.') : 'Aucun bien ne correspond. Essayez sans limite de prix ou dans tout le secteur.';
  $('#resultats').innerHTML = r.slice(0, 3).map(carte).join('');
  const a = $('#voir'); a.hidden = !r.length; a.href = lien({ projet: f.deal, type: f.type, pieces: f.rooms > 1 ? f.rooms : '', q: f.q, max: f.max });
  $('#elargir').hidden = !!r.length;
}
form.addEventListener('submit', e => e.preventDefault());
form.addEventListener('change', e => { if (e.target === form.deal) budgets(); chercher(); });
$('#elargir').addEventListener('click', () => { form.max.value = ''; form.q.value = ''; form.rooms.value = '1'; form.type.value = ''; chercher(); form.deal.focus(); });
budgets(); chercher();

/* --- soleil : deux images voisines fondues selon l’heure --- */
const sun = $('#heure'), frames = $$('.jour img'), bien = byId('quai-lanternes');
function jour() {
  const h = +sun.value; frames.forEach(i => { const d = h - i.dataset.h; i.style.opacity = d < 0 ? Math.max(0, 1 + d / 2) : 1; });
  const on = auSoleil(bien.id, h); sun.setAttribute('aria-valuetext', heures(h) + (on ? ', façade au soleil' : ", façade à l’ombre"));
  $('#heure-texte').textContent = heures(h); $('#etat').textContent = on ? 'La façade est au soleil' : "La façade est à l’ombre";
}
sun.addEventListener('input', jour); $('#soleil-total').textContent = `${heures(soleil(bien.id))} de soleil direct sur cette façade le 21 juin, ${plages(bien.id)}.`; jour();

/* --- quartiers --- */
const median = a => { a = a.sort((x, y) => x - y); const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
function quartier(q) {
  const l = filtre({ q }), m = d => median(l.filter(x => x.deal === d).map(x => x.price / x.m2)), n = d => l.filter(x => x.deal === d).length;
  $$('.lieux button').forEach(b => b.setAttribute('aria-pressed', b.value === q)); $$('.lieu-vue img').forEach(i => i.classList.toggle('on', i.dataset.q === q));
  $('#lieu-texte').textContent = QUARTIERS[q].texte;
  $('#lieu-chiffres').innerHTML = `<div><dt>À vendre</dt><dd>${n('vente')} ${n('vente') > 1 ? 'biens' : 'bien'}</dd><dd>${euro(m('vente'))} le m²</dd></div><div><dt>À louer</dt><dd>${n('location')} ${n('location') > 1 ? 'biens' : 'bien'}</dd><dd>${m('location').toLocaleString('fr-FR', { maximumFractionDigits: 1, minimumFractionDigits: 1 })} € le m² par mois</dd></div>`;
  const a = $('#lieu-lien'); a.href = lien({ q }); a.textContent = 'Voir ce quartier en 3D';
}
$$('.lieux button').forEach(b => b.addEventListener('click', () => quartier(b.value))); quartier('vieille');

/* --- comparaison --- */
const sel = $$('.duel select');
sel.forEach((s, i) => { s.innerHTML = [['vente', 'À vendre'], ['location', 'À louer']].map(([d, n]) => `<optgroup label="${n}">${LISTINGS.filter(l => l.deal === d).map(l => `<option value="${l.id}">${l.nom}, ${QUARTIERS[l.q].nom}</option>`).join('')}</optgroup>`).join(''); s.value = ['quai-lanternes', 'rue-chantier'][i]; s.addEventListener('change', comparer); });
function comparer() {
  const [a, b] = sel.map(s => byId(s.value)), rows = [['Prix', prix], ['Surface', l => l.m2 + ' m²'], ['Prix au m²', l => euro(l.price / l.m2) + (l.deal === 'location' ? ' par mois' : '')], ['Étage', etage], ['Soleil le 21 juin', l => heures(soleil(l.id))], ['En plus', l => l.extra]];
  [a, b].forEach((l, i) => { const im = $$('.duel img')[i]; im.src = `assets/img/vue-${l.id}.webp`; im.alt = `Vue depuis la fenêtre : ${l.nom}`; $$('.duel .va')[i].href = lien({ bien: l.id }); });
  $('#duel-corps').innerHTML = rows.map(([n, f]) => `<tr><th scope="row">${n}</th><td>${f(a)}</td><td>${f(b)}</td></tr>`).join('');
  $('#duel-a').textContent = a.nom; $('#duel-b').textContent = b.nom;
}
comparer();
