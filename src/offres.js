// Réunit les biens de l'API et ceux relevés sur les sites d'agences (tools/collecte.mjs puis tools/tri.mjs)
export function reunir(api, plus) {
  const lies = api.filter(b => !plus.finis[b.id]).map(b => { const l = (plus.liens[b.id] || []).filter(a => !b.annonces.some(x => x.url === a.url)); return l.length ? { ...b, annonces: [...b.annonces, ...l], agences: [...new Set([...b.agences, ...l.map(a => a.site)])] } : b; });
  return [...lies, ...plus.offres].map(b => plus.suspects[b.id] ? { ...b, alertes: plus.suspects[b.id] } : b);
}
