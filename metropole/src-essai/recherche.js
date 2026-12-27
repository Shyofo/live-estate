// Recherche de rue, de lieu ou de commune : tout se passe dans la page, rien n'est envoyé
const plat = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const COURTS = { r: 'rue', av: 'avenue', ave: 'avenue', bd: 'boulevard', bld: 'boulevard', pl: 'place', imp: 'impasse', all: 'allee', ch: 'chemin', che: 'chemin', sq: 'square', res: 'residence', st: 'saint', ste: 'sainte', gal: 'general', mal: 'marechal', dr: 'docteur', pr: 'professeur' };
const VIDES = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'l', 'd', 'et']), TYPES = new Set([...Object.values(COURTS), 'cours', 'passage', 'quai', 'cite', 'esplanade', 'voie', 'ecole', 'college', 'lycee', 'eglise', 'parc', 'mairie', 'maternelle']);

// d : ville/index.json { communes, rues: [nom, [communes], [segments à plat]], lieux: [nom, sorte, x, z, commune, rue proche] }
export function creerIndex(d, plan, slug) {
  const out = [], C = d.communes; plan.communes.forEach((c, i) => { const l = plan.lieux.find(q => q.i === 1 && q.n === c.n), X = c.p[0].map(q => q[0]), Z = c.p[0].map(q => q[1]), e = Math.sqrt((Math.max(...X) - Math.min(...X)) * (Math.max(...Z) - Math.min(...Z))); out.push({ k: 'commune', n: C[i], id: slug(c.n), x: l?.x ?? (Math.min(...X) + Math.max(...X)) / 2, z: l?.z ?? (Math.min(...Z) + Math.max(...Z)) / 2, dist: Math.min(6000, Math.max(2200, e * .7)), sous: 'Commune de la métropole', zones: [C[i]] }); });
  out.push({ k: 'commune', n: 'Caudéran', id: 'cauderan', x: -529, z: 567, dist: 1400, sous: 'Quartier de Bordeaux', zones: ['Caudéran'] });
  for (const [n, v, segs] of d.rues) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of segs) for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); } const m = [(x0 + x1) / 2, (z0 + z1) / 2]; let x = segs[0][0], z = segs[0][1], e = 1e9; for (const p of segs) for (let i = 2; i < p.length; i += 2) { const a = (p[i] + p[i - 2]) / 2, b = (p[i + 1] + p[i - 1]) / 2, t = Math.hypot(a - m[0], b - m[1]); if (t < e) { e = t; x = a; z = b; } }
    const zones = v.map(i => C[i]); out.push({ k: 'rue', n, x, z, milieu: m, long: Math.hypot(x1 - x0, z1 - z0), zones, sous: zones.length > 2 ? zones.slice(0, 2).join(', ') + '…' : zones.join(' et '), plats: segs, get segs() { return segs.flatMap(p => Array.from({ length: p.length / 2 - 1 }, (_, i) => [[p[2 * i], p[2 * i + 1]], [p[2 * i + 2], p[2 * i + 3]]])); } }); }
  for (const [n, k, x, z, v, r] of d.lieux) out.push({ k, n, x, z, zones: [C[v]], sous: r >= 0 ? `${d.rues[r][0]}, ${C[v]}` : k === 'coin' ? 'Quartier, ' + C[v] : C[v] });
  for (const o of out) { o.plat = plat(o.n); o.mots = o.plat.split(' '); o.coeur = o.mots.filter(m => !VIDES.has(m) && !TYPES.has(m)); o.ville = plat(o.zones.join(' ')).split(' '); } return out;
}
// rue et repère les plus proches d'un point
export function rueProche(ix, x, z) {
  let d = 1e9, rue = '', e = 1e9, r = ''; for (const o of ix) if (o.k === 'rue') { if (Math.hypot(o.milieu[0] - x, o.milieu[1] - z) - o.long > d) continue; for (const p of o.plats) for (let i = 2; i < p.length; i += 2) { const a = p[i - 2], b = p[i - 1], u = p[i] - a, w = p[i + 1] - b, t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * w) / (u * u + w * w || 1))), q = Math.hypot(a + t * u - x, b + t * w - z); if (q < d) { d = q; rue = o.n; } } } else if (!/commune|service|coin/.test(o.k)) { const q = Math.hypot(o.x - x, o.z - z); if (q < e) { e = q; r = o.n; } }
  return rue && r ? { rue, repere: { n: r, d: e } } : null;
}

// { res, numero } ; numero : la saisie contient un numéro qui n'existe pas dans les noms
export function chercher(index, saisie, ici, max = 6) {
  const tous = plat(saisie).split(' ').filter(Boolean), q = tous.filter(m => !VIDES.has(m)); if (!q.length) return { res: [], numero: false };
  const va = (liste, m) => liste.some(w => w.startsWith(m) || COURTS[m] && w.startsWith(COURTS[m])), essai = mots => {
    if (!mots.length) return []; const debut = tous.map(m => COURTS[m] || m).join(' '), out = [];
    for (const o of index) { const hors = mots.filter(m => !va(o.mots, m)); if (hors.length === mots.length || hors.some(m => m.length < 4 || o.k === 'commune' || !va(o.ville, m))) continue;
      const dans = mots.filter(m => !hors.includes(m)); out.push({ o, s: (o.plat === debut ? -4 : 0) + (o.k === 'commune' ? -2 : 0) + (dans.some(m => o.coeur.some(w => w === m)) ? -1 : 0) + (dans.some(m => o.coeur[0]?.startsWith(m)) ? 0 : 1) + (o.k === 'service' ? .5 : 0) - Math.min(.4, (o.long || 0) / 4000) + (ici && o.k !== 'commune' ? Math.min(1.2, Math.hypot(o.x - ici.x, o.z - ici.z) / 9000) : 0) }); }
    return out.sort((a, b) => a.s - b.s || a.o.n.localeCompare(b.o.n, 'fr')).slice(0, max).map(r => r.o);
  };
  let res = essai(q); if (res.length) return { res, numero: false };
  const sans = q.filter(m => !/^\d/.test(m) && !/^(bis|ter)$/.test(m)); res = sans.length < q.length ? essai(sans) : []; return { res, numero: res.length > 0 && /^\d{1,3}(?!\d)/.test(tous[0]) };
}
