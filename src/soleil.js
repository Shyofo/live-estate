import mesures from './mesures.js';
import { heures } from './data.js';
// mesures[id].soleil : quarts d'heure où la façade reçoit le soleil, le 21 juin
export const soleil = id => mesures[id].soleil.length / 4;
export const auSoleil = (id, h) => mesures[id].soleil.some(q => h >= q && h < q + .25);
export function plages(id) {
  const out = []; for (const q of mesures[id].soleil) { const l = out.at(-1); l && q - l[1] < .01 ? l[1] = q + .25 : out.push([q, q + .25]); }
  const long = out.filter(p => p[1] - p[0] >= .5); if (!long.length) return 'par courts moments';
  return long.slice(0, 3).map(([a, b]) => `de ${heures(a)} à ${heures(b)}`).join(' puis ');
}
