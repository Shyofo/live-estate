// Les lieux viennent des annonces présentes : un nouveau secteur apparaît de lui-même dans l'accueil et sur la carte.
// Ici, seulement ce que les annonces ne disent pas : l'orthographe exacte et l'image. Un lieu absent de cette liste marche aussi.
const CONNUS = {
  cauderan: { nom: 'Caudéran', image: 'accueil-maquette-cauderan' },
  bouscat: { nom: 'Le\u00a0Bouscat', image: 'accueil-maquette-bouscat' },
  autre: { nom: 'Bordeaux', long: 'Bordeaux, autres secteurs' }, // biens bordelais hors des contours suivis
};
export const nomLieu = id => CONNUS[id]?.nom || String(id || '').split(/[-_ ]+/).map(m => m.charAt(0).toUpperCase() + m.slice(1)).join('\u00a0');
export const nomLong = id => CONNUS[id]?.long || nomLieu(id);
export const imageLieu = id => `assets/img/${CONNUS[id]?.image || 'accueil-maquette-lieu'}.webp`;
// les lieux qui ont des biens, le plus fourni d'abord ; « autres secteurs » ferme la liste
export function lieux(biens) {
  const m = new Map();
  for (const b of biens) if (b.commune) { const l = m.get(b.commune) || { id: b.commune, n: 0, vente: 0 }; l.n++; if (b.deal === 'vente') l.vente++; m.set(b.commune, l); }
  return [...m.values()].sort((a, b) => (a.id === 'autre') - (b.id === 'autre') || b.n - a.n);
}
// remplit un champ « Quartier » sans perdre le choix en cours ; garde est un lieu demandé avant l'arrivée des annonces
export function remplirLieux(champ, biens, garde = '') {
  const choix = champ.value || garde || '', ids = lieux(biens).map(l => l.id); if (!biens.length && choix) ids.push(choix);
  champ.replaceChildren(new Option('Tous', ''), ...ids.map(id => new Option(nomLong(id), id))); champ.value = ids.includes(choix) ? choix : '';
}
