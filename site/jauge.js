// Barre de l'heure : ajoute les repères 8 h, 12 h, 16 h, 20 h et, quand la façade d'un bien est connue, ses heures de soleil. Le réglage reste le champ #heure d'origine.
(() => {
  const boite = document.querySelector('.hourbar'), heure = document.querySelector('#heure'), fiche = document.querySelector('#fiche'); if (!boite || !heure) return;
  const min = +heure.min, max = +heure.max, x = h => `calc(var(--rond) / 2 + ${((Math.min(max, Math.max(min, h)) - min) / (max - min)).toFixed(4)} * (100% - var(--rond)))`;
  heure.insertAdjacentHTML('afterend', `<div class="reperes-heure" aria-hidden="true">${[8, 12, 16, 20].map(h => `<span style="left:${x(h)}">${h} h</span>`).join('')}</div>`);
  const lire = t => { const m = /(\d+) h(?: (\d+))?/.exec(t); return +m[1] + (m[2] || 0) / 60; };
  const eclairer = () => {
    const t = !fiche.hidden && fiche.querySelector('#soleil')?.textContent.replace(/\s/g, ' '), p = t ? [...t.matchAll(/de (\d+ h(?: \d+)?) à (\d+ h(?: \d+)?)/g)].map(m => [lire(m[1]), lire(m[2])]) : [];
    boite.classList.toggle('facade', !!t); heure.style.setProperty('--plages', p.length ? `linear-gradient(90deg,${p.map(([a, b]) => `#0000 ${x(a)},#ffc53d ${x(a)},#ffc53d ${x(b)},#0000 ${x(b)}`).join(',')})` : 'none');
  };
  new MutationObserver(eclairer).observe(fiche, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden'] }); eclairer();
})();
