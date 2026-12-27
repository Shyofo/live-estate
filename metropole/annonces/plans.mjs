// Compte les annonces citées par les plans de sites, sans ouvrir une seule fiche.
import { readFileSync, writeFileSync } from 'node:fs'; import { gunzipSync } from 'node:zlib';
const src = readFileSync('lecture-origine.mjs', 'utf8').replace("import { ecrire } from './api.mjs';", '').replace("if (import.meta.url === pathToFileURL(process.argv[1]).href)", 'if (false)');
writeFileSync('_lib.mjs', src + '\nexport { prendre };\n'); const { SITES, interdits, prendre } = await import('./_lib.mjs');
const dodo = ms => new Promise(r => setTimeout(r, ms)), out = {}, notes = {};
await Promise.all(SITES.map(async ([site, hote, motif]) => { const L = out[site] = [], fin = Date.now() + 75e3; let n = 0;
  try { const rb = await prendre(`https://${hote}/robots.txt`); if (rb.s >= 400 && rb.s !== 404) { notes[site] = 'robots ' + rb.s; return; } const non = interdits(rb.s === 200 ? rb.t : ''); if (non(`https://${hote}/`)) { notes[site] = 'interdit'; return; }
    let plans = rb.s === 200 ? [...rb.t.matchAll(/^sitemap:\s*(\S+)/gim)].map(m => m[1]) : []; if (!plans.length) plans = [`https://${hote}/sitemap.xml`]; const vus = new Set();
    while (plans.length && Date.now() < fin) { const u = plans.shift(); if (vus.has(u)) continue; vus.add(u); n++; await dodo(700); const r = await prendre(u); if (r.s !== 200) { notes[site] = (notes[site] || '') + ' ' + r.s; continue; }
      const l = [...r.t.matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*([^<\]\s]+)[\s\S]*?(?=<loc>|$)/gi)].map(m => [m[1].replace(/&amp;/g, '&'), m[0].match(/<lastmod>\s*([^<\s]+)/i)?.[1] || null]);
      if (/<sitemapindex/i.test(r.t)) plans.push(...l.map(x => x[0]).filter(x => !/image|video|blog|article|prix|tag|category|author/i.test(x))); else for (const x of l) if (motif.test(x[0]) && !non(x[0])) L.push(x); }
    notes[site] = (notes[site] || '') + ` ${n} plans, reste ${plans.length}`; } catch (e) { notes[site] = e.name + e.message; } }));
writeFileSync('donnees/plans.json', JSON.stringify(out)); for (const s in out) console.log(s, out[s].length, notes[s], out[s].slice(0, 2).map(x => x[0]).join('  '));
