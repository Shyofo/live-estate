/* « Sur la carte en ce moment » : la sélection donnée par /api/vitrine, chargée quand la section approche. */
const section = document.getElementById('biens'), liste = section.querySelector('.cartes'), panne = section.querySelector('.panne'), tous = section.querySelector('.tous');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), nombre = n => Math.round(n).toLocaleString('fr-FR');
const etage = n => n === 0 ? ', rez-de-chaussée' : n ? `, ${n}${n === 1 ? 'er' : 'e'} étage` : '';
const choisi = () => section.querySelector('[name=vitrine]:checked').value;
let data = null, reserve = [];

const carte = (b, deal) => `<li data-id="${esc(b.id)}"><a href="/carte.html?bien=${encodeURIComponent(b.id)}"><div class="photo">${b.nouveau ? '<em>Nouveau</em>' : ''}<img src="${esc(b.photos[0])}" alt="" width="400" height="300" loading="lazy" decoding="async"></div><strong>${nombre(b.prix)} €${deal === 'location' ? ' <small>par mois</small>' : ''}</strong><span class="nom">${esc(b.type)} ${b.pieces} pièce${b.pieces > 1 ? 's' : ''}</span><span>${nombre(b.m2)} m²${etage(b.etage)}</span><span>Classe énergie ${esc(b.dpe || 'non précisée')}</span><span class="ou"><i class="${deal}${b.exact ? '' : ' approche'}"></i><span>${esc(b.lieu)}</span></span></a></li>`;
const lien = () => { const v = choisi() === 'vente'; tous.textContent = v ? 'Voir tous les biens à vendre' : 'Voir toutes les locations'; tous.href = '/carte.html?projet=' + choisi(); };
function montrer() { lien(); if (!data) return; const deal = choisi(); reserve = data[deal].slice(8); liste.innerHTML = data[deal].slice(0, 8).map(b => carte(b, deal)).join(''); liste.scrollLeft = 0; liste.removeAttribute('aria-busy'); }

async function charger() {
  panne.hidden = true; liste.hidden = false; liste.setAttribute('aria-busy', 'true');
  try {
    const r = await fetch('/api/vitrine', { signal: AbortSignal.timeout(15000) }); if (!r.ok) throw Error(r.status); data = await r.json(); montrer();
    if (data.releve) { const q = new Date(data.releve), m = q.getMinutes(); section.querySelector('.releve').textContent = `Annonces relevées le ${q.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} à ${q.getHours()} h${m ? ' ' + String(m).padStart(2, '0') : ''}`; }
  } catch { data = null; liste.hidden = true; liste.removeAttribute('aria-busy'); panne.hidden = false; }
}
/* Une photo qui ne répond plus : la suivante, puis un autre bien. */
liste.addEventListener('error', e => {
  const i = e.target; if (i.tagName !== 'IMG' || !data) return; const li = i.closest('li'), deal = choisi(), b = data[deal].find(x => x.id === li.dataset.id), n = +(i.dataset.n || 0) + 1;
  if (b?.photos[n]) { i.dataset.n = n; i.src = b.photos[n]; } else if (reserve.length) li.outerHTML = carte(reserve.shift(), deal); else li.remove();
}, true);
/* Au clavier, l'annonce choisie se cale à gauche au lieu de rester coupée au bord. */
liste.addEventListener('focusin', e => { if (liste.scrollWidth > liste.clientWidth && e.target.matches(':focus-visible')) e.target.scrollIntoView({ inline: 'start', block: 'nearest', behavior: 'instant' }); });
section.addEventListener('change', montrer); addEventListener('pageshow', () => { if (tous.href.split('=')[1] !== choisi()) montrer(); });
panne.querySelector('button').addEventListener('click', () => { charger(); tous.focus({ preventScroll: true }); });
new IntersectionObserver(([e], o) => { if (e.isIntersecting) { o.disconnect(); charger(); } }, { rootMargin: '900px' }).observe(section);
