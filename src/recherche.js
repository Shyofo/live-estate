// Recherche de rue ou de lieu : tout se passe dans la page, rien n'est envoyé
import { nomRue, rueProche } from './quartier3d.js';
const plat = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const COURTS = { r: 'rue', av: 'avenue', ave: 'avenue', bd: 'boulevard', bld: 'boulevard', pl: 'place', imp: 'impasse', all: 'allee', ch: 'chemin', che: 'chemin', sq: 'square', res: 'residence', st: 'saint', ste: 'sainte', gal: 'general', mal: 'marechal', dr: 'docteur', pr: 'professeur' };
const VIDES = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'l', 'd', 'et']), TYPES = new Set([...Object.values(COURTS), 'cours', 'passage', 'quai', 'cite', 'esplanade', 'voie', 'ecole', 'college', 'lycee', 'eglise', 'parc', 'mairie', 'maternelle']);
const dans = (x, z, p) => { let o = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) o = !o; return o; };
const entre = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// contours : [['Caudéran', anneau], …] en mètres ; communes : [{ n, x, z }]
export function creerIndex(geo, contours, communes) {
  const ou = (x, z) => contours.find(([, p]) => dans(x, z, p))?.[0] || 'Bordeaux', rues = {}, out = [];
  for (const c of communes) out.push({ k: 'commune', ...c, sous: 'Partie visible sur la carte', zones: [c.n] });
  for (const r of geo.rues) if (r.n) for (let i = 1; i < r.p.length; i++) { // découpé finement pour ne garder que ce qui est sur la carte
    const [a, b] = [r.p[i - 1], r.p[i]], n = Math.max(1, Math.ceil(entre(a, b) / 15)), q = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    for (let j = 0; j < n; j++) { const s = [q(j / n), q((j + 1) / n)]; if (s.every(([x, z]) => Math.abs(x) <= geo.dx && Math.abs(z) <= geo.dz)) (rues[nomRue(r.n)] ??= []).push(s); }
  }
  for (const [n, segs] of Object.entries(rues)) {
    const groupes = []; // deux rues du même nom dans deux communes restent deux résultats
    for (const s of segs) { const pres = groupes.filter(g => g.some(t => entre(t[0], s[0]) < 150)); if (!pres.length) groupes.push([s]); else { pres[0].push(s); for (const g of pres.slice(1)) { pres[0].push(...g); groupes.splice(groupes.indexOf(g), 1); } } }
    for (const g of groupes) {
      const m = g.map(([a, b]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]), c = [0, 1].map(k => m.reduce((s, p) => s + p[k], 0) / m.length), [x, z] = m.reduce((a, b) => entre(b, c) < entre(a, c) ? b : a), nb = {};
      for (const p of m) { const v = ou(...p); nb[v] = (nb[v] || 0) + 1; }
      const zones = Object.keys(nb).filter(v => nb[v] >= m.length / 4).sort((a, b) => nb[b] - nb[a]), xs = g.flat().map(p => p[0]), zs = g.flat().map(p => p[1]);
      out.push({ k: 'rue', n, segs: g, x, z, milieu: [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2], long: Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)), zones, sous: zones.join(' et ') });
    }
  }
  const vus = []; for (const l of geo.lieux) { if (vus.some(q => q.n === l.n && Math.hypot(q.x - l.x, q.z - l.z) < 150)) continue; vus.push(l); const v = ou(l.x, l.z); out.push({ k: l.k, n: l.n[0].toUpperCase() + l.n.slice(1).replace(/'/g, '’'), x: l.x, z: l.z, zones: [v], sous: `${rueProche(geo, l.x, l.z)}, ${v}` }); }
  for (const o of out) { // même nom, même rue : on précise avec le lieu voisin
    if (o.k !== 'rue' && out.some(q => q !== o && q.n === o.n && q.sous === o.sous)) o.pres = geo.lieux.filter(l => l.n !== o.n).sort((a, b) => Math.hypot(a.x - o.x, a.z - o.z) - Math.hypot(b.x - o.x, b.z - o.z))[0].n;
  }
  for (const o of out) { if (o.pres) o.sous += `, côté ${o.pres}`; o.mots = plat(o.n).split(' '); o.plat = plat(o.n); o.coeur = o.mots.filter(m => !VIDES.has(m) && !TYPES.has(m)); o.ville = plat(o.zones.join(' ') + ' Bordeaux').split(' '); }
  return out;
}

// { res, numero } ; numero : la saisie contient un numéro qui n'existe pas dans les noms
export function chercher(index, saisie, max = 6) {
  const tous = plat(saisie).split(' ').filter(Boolean), q = tous.filter(m => !VIDES.has(m)); if (!q.length) return { res: [], numero: false };
  const va = (liste, m) => liste.some(w => w.startsWith(m) || COURTS[m] && w.startsWith(COURTS[m])), essai = mots => {
    if (!mots.length) return []; const debut = tous.map(m => COURTS[m] || m).join(' '), out = [];
    for (const o of index) { const hors = mots.filter(m => !va(o.mots, m)); if (hors.length === mots.length || hors.some(m => m.length < 4 || o.k === 'commune' || !va(o.ville, m))) continue;
      const dans = mots.filter(m => !hors.includes(m)); out.push({ o, s: (o.plat === debut ? -4 : 0) + (o.k === 'commune' ? -2 : 0) + (dans.some(m => o.coeur.some(w => w === m)) ? -1 : 0) + (dans.some(m => o.coeur[0]?.startsWith(m)) ? 0 : 1) + (o.k === 'service' ? .5 : 0) - Math.min(.4, (o.long || 0) / 4000) }); }
    return out.sort((a, b) => a.s - b.s || a.o.n.localeCompare(b.o.n, 'fr')).slice(0, max).map(r => r.o);
  };
  let res = essai(q); if (res.length) return { res, numero: false };
  const sans = q.filter(m => !/^\d/.test(m) && !/^(bis|ter)$/.test(m)); res = sans.length < q.length ? essai(sans) : []; return { res, numero: res.length > 0 && /^\d{1,3}(?!\d)/.test(tous[0]) };
}
