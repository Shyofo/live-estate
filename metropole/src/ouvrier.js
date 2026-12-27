// Ouvrier : télécharge et construit les morceaux pendant que la page reste fluide
import { construire, detail } from './morceau.js';
const police = (async () => { try { const f = new FontFace('Figtree', 'url(figtree.woff2)', { weight: '300 900' }); self.fonts.add(await f.load()); } catch {} })();
onmessage = async ({ data: { k, px, fiches } }) => {
  if (fiches) { try { const r = await fetch(`m/${k}.json`); if (!r.ok) throw Error(r.status); const geo = await r.json(); postMessage({ k, fiches: fiches.map(([id, n]) => [id, detail(geo, n)]) }); } catch { postMessage({ k, fiches, echec: true }); } return; }
  try { await police; const r = await fetch(`m/${k}.json`); if (!r.ok) throw Error(r.status); const geo = await r.json(), t = performance.now(), [i, j] = k.split('_').map(Number), { r: m, buf } = construire(geo, i, j, { px }); postMessage({ k, ms: Math.round(performance.now() - t), m }, [...new Set(buf)]); }
  catch (e) { postMessage({ k, erreur: String(e) }); }
};
