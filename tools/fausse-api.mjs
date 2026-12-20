// Imite Stream Estate pour les essais : mêmes filtres que ceux utilisés ici, rien n'est facturé.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
export function fausseApi(port, dossier) {
  const brut = new Map(['zone', 'bouscat', 'entre', 'api'].flatMap(f => ['ventes', 'locations'].flatMap(t => { try { return JSON.parse(readFileSync(`${dossier}/${f}-${t}.json`, 'utf8')); } catch { return []; } })).map(a => [a.id, a])), o = { brut, crees: {}, chers: {}, factures: 0, mode: 'ok', appels: 0, avantCompte: null };
  o.serveur = createServer(async (q, r) => {
    let t = ''; for await (const c of q) t += c; o.appels++; o.avantCompte?.(); if (o.mode === 'panne') { r.writeHead(500); return r.end(); } const { criteria: c, size, page } = JSON.parse(t), p = c.property || {}, entre = (d, b) => d && d >= b.from && d <= b.to;
    const l = o.mode === 'vide' ? [] : [...brut.values()].filter(a => (!p.id?.in || p.id.in.includes(a.id)) && (!p.transaction || a.property.transaction.type === p.transaction.type) && (!c.dates || entre(o.crees[a.id], c.dates.createdAt)) && (!c.changes || entre(o.chers[a.id], c.changes.occurredAt)));
    const s = l.slice((page - 1) * size, page * size); o.factures += s.length; r.writeHead(200, { 'Content-Type': 'application/json', 'x-credits-charged': s.length }); r.end(JSON.stringify(size ? s : { meta: { totalItems: l.length } }));
  }).listen(port); return o;
}
