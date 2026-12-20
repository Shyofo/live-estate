// Réunit les biens de l'API et ceux relevés sur les sites d'agences (tools/collecte.mjs puis tools/tri.mjs)
// Une chambre louée dans un logement partagé : le loyer ne vaut pas pour tout l'appartement.
const PARTAGE = /co-?loc|co-?living/i;
export const estChambre = b => b.deal === 'location' && b.prix <= 900 && (PARTAGE.test(b.titre) || /^\W*(?:belle |grande |jolie )?chambre\b|logement chambre/i.test(b.titre) || /propose 1 chambre|chambre [àa] louer chez/i.test(b.texte || '') || b.m2 <= 14 && (/chambre/i.test(b.texte || '') || PARTAGE.test(b.texte || '')));
export function reunir(api, plus) {
  const absorbe = new Set(Object.values(plus.fusions).flat()), tous = new Map(api.map(b => [b.id, b]));
  const lies = api.filter(b => !plus.finis[b.id] && !plus.ecartes.includes(b.id) && !absorbe.has(b.id)).map(b => {
    const freres = (plus.fusions[b.id] || []).map(id => tous.get(id)).filter(Boolean), l = [...freres.flatMap(f => f.annonces), ...(plus.liens[b.id] || [])].filter(a => !a.url || !b.annonces.some(x => x.url === a.url));
    return l.length || freres.length ? { ...b, photos: b.photos.length ? b.photos : freres.flatMap(f => f.photos), annonces: [...b.annonces, ...l], agences: [...new Set([...b.agences, ...freres.flatMap(f => f.agences), ...(plus.liens[b.id] || []).map(a => a.site)])] } : b;
  });
  return [...lies, ...plus.offres].map(b => ({ ...b, type: estChambre(b) ? 'Chambre' : b.type, ...(plus.suspects[b.id] ? { alertes: plus.suspects[b.id] } : {}) }));
}
