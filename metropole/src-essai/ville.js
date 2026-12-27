// La ville qui se charge autour de ce qu'on regarde. Même forme que buildQuartier pour la scène, mais rien n'est construit d'avance.
import * as T from 'three'; import { MeshBVH, acceleratedRaycast } from 'three-mesh-bvh'; import { windowMaterials } from './town.js'; import { PAS } from './morceau.js'; import { Solid, COL } from './town.js'; import { decale } from './quartier3d.js';

export function creerVille(plan, { base = 'ville/', leger = false, sur = () => {} } = {}) {
  // plafonds : ce qu'on montre, puis ce qu'on garde en réserve pour un retour en arrière
  const MAX = leger ? 5000 : 14000, MORCEAUX = leger ? 12 : 36, RESERVE = 1.35, OUVRIERS = leger ? 1 : Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 2)), PX = leger ? 1.6 : 2.6, LOIN = leger ? 3200 : 6500; // au-delà, la ville est une image
  const group = new T.Group(), solids = [], crown = [], lit = [], M = new Map(), ouvriers = [], arrives = [], rates = new Map(), nb = k => plan.morceaux[k]?.[0] || 0;
  const matiere = new T.MeshStandardMaterial({ vertexColors: true, roughness: .92 }), plane = new T.PlaneGeometry(1, 1), mats = [['old', '#f1eee6'], ['old', '#a9b6bb'], ['old', '#c4b8a2'], ['new']].flatMap(a => windowMaterials(...a)); for (let i = 1; i < mats.length; i += 2) lit.push(mats[i]);
  const leaf = new T.IcosahedronGeometry(1, 1), leafLoin = new T.IcosahedronGeometry(1.06, 0), feuille = () => dist < 1700 ? leaf : leafLoin, tige = new T.CylinderGeometry(.22, .3, 1, 5), mf = new T.MeshStandardMaterial({ roughness: 1, flatShading: true }), mt = new T.MeshStandardMaterial({ color: '#7b6350' });
  const carre = new T.PlaneGeometry(PAS, PAS).rotateX(-Math.PI / 2), uv = carre.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); // une image venue de l'ouvrier est lue de haut en bas
  // de loin : un sol uni, l'image d'ensemble, puis des images plus fines près de la vue. Dessinés dans cet ordre, sans se gêner ; les morceaux 3D passent par-dessus
  const fond = new T.Mesh(new T.CircleGeometry(45000, 48).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: '#dfeed0', roughness: 1 })); fond.position.y = -.6; group.add(fond); const sousTout = (m, n) => { m.renderOrder = n; m.material.depthWrite = false; m.updateMatrixWorld(true); return m; }; sousTout(fond, -4);
  const plaque = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); { const u = plaque.attributes.uv; for (let i = 0; i < u.count; i++) u.setY(i, 1 - u.getY(i)); }
  const image = async (nom, x, z, l, h, n) => { const r = await fetch(base + 'loin-essai/' + nom + '.webp'); if (!r.ok) throw Error(r.status); const b = await createImageBitmap(await r.blob()), tx = new T.Texture(b); tx.flipY = false; tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 8; tx.needsUpdate = true; tx.onUpdate = () => { tx.onUpdate = null; setTimeout(() => b.close(), 4000); }; // libérée trop tôt, l'image peut rester sombre au loin
    const m = new T.Mesh(plaque, new T.MeshStandardMaterial({ map: tx, roughness: 1 })); m.scale.set(l, 1, h); m.position.set(x + l / 2, -.4, z + h / 2); return sousTout(m, n); };
  const encore = async (f, n = 0) => { try { return await f(); } catch { await new Promise(r => setTimeout(r, Math.min(60000, 3000 * 2 ** n))); return encore(f, n + 1); } }, W = plan.loin;
  for (const [nom, a, b] of leger ? [['tout', 0, 0]] : [['a', 0, 0], ['b', 0, 1], ['c', 1, 0], ['d', 1, 1]]) { const k = leger ? 2 : 1; encore(() => image(nom, W.x + a * W.l, W.z + b * W.h, W.l * k, W.h * k, -3)).then(m => { group.add(m); api?.nouveau(); }); }
  const fines = new Map(), CASES = new Set(W.cases), MAXF = leger ? 12 : 30, enRoute = new Set(); let vf = [];
  function choisirFines(c) { // les images fines utiles, les plus proches d'abord, quatre téléchargements à la fois
    const C = W.cote, r = Math.min(9000, dist * 1.7 + 900), l = []; if (dist < 9000) for (let i = Math.floor((c.x - r) / C); i <= Math.floor((c.x + r) / C); i++) for (let j = Math.floor((c.z - r) / C); j <= Math.floor((c.z + r) / C); j++) { const k = i + '_' + j; if (!CASES.has(k)) continue; boite.min.set(i * C, 0, j * C); boite.max.set((i + 1) * C, 10, (j + 1) * C); l.push([k, Math.hypot((i + .5) * C - c.x, (j + .5) * C - c.z) + (champ.intersectsBox(boite) ? 0 : 1e5)]); }
    vf = l.sort((a, b) => a[1] - b[1]).slice(0, MAXF).map(a => a[0]); suiteFines();
  }
  function suiteFines() { for (const k of vf) { if (enRoute.size >= 4) break; if (fines.has(k) || enRoute.has(k) || rates.get(k + 'f') > performance.now()) continue; enRoute.add(k); const [i, j] = k.split('_').map(Number), C = W.cote;
    image(k, i * C, j * C, C, C, -2).then(m => { fines.set(k, m); group.add(m); for (const q of [...fines.keys()]) if (fines.size > MAXF * 1.4 && !vf.includes(q)) { const o = fines.get(q); o.removeFromParent(); o.material.map.dispose(); o.material.dispose(); fines.delete(q); } api?.nouveau(); }).catch(() => { rates.set(k + 'f', performance.now() + 8000); setTimeout(suiteFines, 8100); }).finally(() => { enRoute.delete(k); suiteFines(); }); } }
  // les grands immeubles gardent leur volume au loin ; ceux d'un morceau chargé s'effacent devant le vrai bâtiment
  let hauts = null; encore(() => fetch(base + 'hauts.json').then(r => { if (!r.ok) throw Error(r.status); return r.json(); })).then(L => { const S = new Solid(), v = (x, y, z) => new T.Vector3(x, y, z), par = {}; for (const [k, h, c, ...q] of L) { const p = []; for (let i = 0; i < q.length; i += 2) p.push([q[i], q[i + 1]]); const a = S.p.length / 3, hi = new T.Color(c), lo = hi.clone().multiplyScalar(.8), toit = new T.Color('#d3d4d0'); p.forEach((u, i) => { const w = p[(i + 1) % p.length]; S.quad(v(w[0], 0, w[1]), v(u[0], 0, u[1]), v(u[0], h, u[1]), v(w[0], h, w[1]), lo, hi); });
      for (const f of T.ShapeUtils.triangulateShape(p.map(u => new T.Vector2(...u)), [])) { let [a, b, c] = f.map(i => v(p[i][0], h, p[i][1])); if ((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x) > 0) [b, c] = [c, b]; S.tri(a, b, c, toit, toit, toit); } (par[k] ??= []).push([a, S.p.length / 3]); }
    const m = S.mesh(matiere); m.castShadow = m.receiveShadow = false; m.frustumCulled = false; group.add(m); m.updateMatrixWorld(true); hauts = { m, par }; trierHauts(); api?.nouveau(); });
  function trierHauts() { if (!hauts) return; const ix = []; for (const k in hauts.par) if (!M.get(k)?.g.visible) for (const [a, b] of hauts.par[k]) for (let i = a; i < b; i++) ix.push(i); hauts.m.geometry.setIndex(ix); }

  const champ = new T.Frustum(), vp = new T.Matrix4(), boite = new T.Box3();
  let voulus = [], ordre = new Map(), dist = 1000, api; const stat = { construits: 0, retires: 0, ms: [], rates: 0 };
  const instances = (geo, mat, a) => { const o = new T.InstancedMesh(geo, mat, a.length / 16); o.instanceMatrix.array = a; o.computeBoundingSphere(); return o; };
  function poserMorceau({ k, m }) {
    const [i, j] = k.split('_').map(Number), g = new T.Group(), o = { k, g, nb: m.nb, vu: performance.now() }; g.position.set((i + .5) * PAS, 0, (j + .5) * PAS);
    const tx = o.tx = new T.Texture(m.sol); tx.flipY = false; tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 8; tx.generateMipmaps = true; tx.minFilter = T.LinearMipmapLinearFilter; tx.needsUpdate = true; tx.onUpdate = () => { tx.onUpdate = null; setTimeout(() => m.sol.close(), 4000); };
    const sol = new T.Mesh(carre, o.ms = new T.MeshStandardMaterial({ map: tx, roughness: 1 })); sol.receiveShadow = true; g.add(sol);
    if (m.bvh) { const ge = o.ge = new T.BufferGeometry(); ge.setAttribute('position', new T.BufferAttribute(m.p, 3)); ge.setAttribute('normal', new T.BufferAttribute(m.n, 4, true)); ge.setAttribute('color', new T.BufferAttribute(m.c, 4, true)); ge.boundsTree = MeshBVH.deserialize(m.bvh, ge); const s = o.s = new T.Mesh(ge, matiere); s.castShadow = s.receiveShadow = true; s.raycast = acceleratedRaycast; solids.push(s); g.add(s); }
    for (const [n, a] of m.fen) { const f = instances(plane, mats[n], a); f.receiveShadow = true; g.add(f); }
    if (m.arbres) { const c = o.c = instances(feuille(), mf, m.cime); c.instanceColor = new T.InstancedBufferAttribute(m.vert, 3); c.castShadow = c.receiveShadow = true; const t = o.t = instances(tige, mt, m.tronc); t.visible = dist < 900; crown.push(c); g.add(c, t); }
    g.visible = dist < LOIN; group.add(g); g.updateMatrixWorld(true); M.set(k, o); stat.construits++; trierHauts(); if (m.noms) ecoute.noms?.(k, m.noms); demander(k);
  }
  const sans = (l, x) => { const i = l.indexOf(x); if (i >= 0) l.splice(i, 1); };
  function oterMorceau(o) { o.g.removeFromParent(); sans(solids, o.s); sans(crown, o.c); o.g.traverse(x => x.isInstancedMesh && x.dispose()); o.ge?.dispose(); o.tx.dispose(); o.ms.dispose(); M.delete(o.k); stat.retires++; trierHauts(); ecoute.noms?.(o.k, null); }

  /* quels morceaux : les plus proches du point regardé d'abord, ceux qu'on voit avant ceux qui sont dans le dos */
  function choisir(v, cam) {
    dist = v.pos.distanceTo(v.look); champ.setFromProjectionMatrix(vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    choisirFines(v.look); trierBiens(v.look); if (dist > LOIN) { const k = M.size ? null : Object.keys(plan.morceaux).map(k => [k, k.split('_').map(Number)]).filter(([k]) => nb(k) > 60).sort((a, b) => Math.hypot((a[1][0] + .5) * PAS - v.look.x, (a[1][1] + .5) * PAS - v.look.z) - Math.hypot((b[1][0] + .5) * PAS - v.look.x, (b[1][1] + .5) * PAS - v.look.z))[0]?.[0]; voulus = k ? [k] : []; ordre = new Map(voulus.map((k, i) => [k, i])); return; } // de loin, un seul morceau, pour préparer la carte graphique avant le premier zoom
    const r = Math.min(2600, Math.max(750, dist * 1.35)), c = v.look, l = []; for (let i = Math.floor((c.x - r) / PAS); i <= Math.floor((c.x + r) / PAS); i++) for (let j = Math.floor((c.z - r) / PAS); j <= Math.floor((c.z + r) / PAS); j++) {
      const k = i + '_' + j; if (!plan.morceaux[k]) continue; const dx = Math.max(i * PAS - c.x, 0, c.x - (i + 1) * PAS), dz = Math.max(j * PAS - c.z, 0, c.z - (j + 1) * PAS), d = Math.hypot(dx, dz); if (d > r) continue;
      boite.min.set(i * PAS, 0, j * PAS); boite.max.set((i + 1) * PAS, 30, (j + 1) * PAS); l.push([k, d + Math.hypot((i + .5) * PAS - c.x, (j + .5) * PAS - c.z) * .01 + (champ.intersectsBox(boite) ? 0 : 300 + d)]);
    }
    l.sort((a, b) => a[1] - b[1]); let n = 0; voulus = []; for (const [k] of l) { n += nb(k); if (voulus.length && (n > MAX || voulus.length >= MORCEAUX)) break; voulus.push(k); }
    ordre = new Map(voulus.map((k, i) => [k, i])); const t = performance.now(); for (const k of voulus) { const o = M.get(k); if (o) o.vu = t; }
  }
  // de loin, les ronds suffisent : seuls les biens proches de ce qu'on regarde sont dessinés
  function trierBiens(c) { const r = dist > 3600 ? 0 : Math.max(1500, dist * 1.3); for (const id in homes) { const h = homes[id], la = Math.abs(h.x - c.x) < r && Math.abs(h.z - c.z) < r; if (la !== !!h.g.parent) la ? group.add(h.g) : h.g.removeFromParent(); } }
  function ranger() { // au-delà de la réserve, les morceaux vus il y a le plus longtemps partent
    let n = 0; for (const o of M.values()) n += o.nb; if (n <= MAX * RESERVE && M.size <= MORCEAUX * RESERVE) return;
    for (const o of [...M.values()].filter(o => !ordre.has(o.k)).sort((a, b) => a.vu - b.vu)) { oterMorceau(o); n -= o.nb; if (n <= MAX * RESERVE && M.size <= MORCEAUX * RESERVE) break; }
  }
  function distribuer() {
    for (const o of ouvriers) { if (o.k) continue; const t = performance.now(), k = voulus.find(k => !M.has(k) && !ouvriers.some(q => q.k === k) && !arrives.some(a => a.k === k) && !(rates.get(k)?.t > t)); if (!k) break; o.k = k; o.w.postMessage({ k, px: PX }); }
    sur(etat());
  }
  // un seul morceau posé par image : l'arrivée d'un quartier ne fait pas saccader le mouvement
  let pose = 0; const poserSuite = () => { pose = 0; const a = arrives.sort((a, b) => (ordre.get(a.k) ?? 1e3) - (ordre.get(b.k) ?? 1e3)).shift(); if (!a) return; if (ordre.has(a.k)) { poserMorceau(a); if (M.size === 1) api?.prechauffer?.([M.get(a.k).g, ...['true', 'undefined'].map(x => Object.values(homes).find(h => String(h.approx) === x)?.g).filter(Boolean)]); ranger(); api?.nouveau(); } else { a.m.sol.close(); } distribuer(); finir(); if (arrives.length) pose = requestAnimationFrame(poserSuite); };
  for (let i = 0; i < OUVRIERS; i++) { const o = { w: new Worker(base + 'ouvrier-essai.js'), k: null }; ouvriers.push(o);
    o.w.onmessage = ({ data }) => { if (data.fiches) { recevoir(data); return; } o.k = null; if (data.erreur) { const n = (rates.get(data.k)?.n || 0) + 1; rates.set(data.k, { n, t: performance.now() + Math.min(60000, 2000 * 2 ** n) }); stat.rates++; setTimeout(distribuer, Math.min(60000, 2000 * 2 ** n) + 50); } else { rates.delete(data.k); stat.ms.push(data.ms); arrives.push(data); pose ||= requestAnimationFrame(poserSuite); } distribuer(); }; }
  const etat = () => ({ voulus: voulus.length, prets: voulus.filter(k => M.has(k)).length, gardes: M.size, batiments: [...M.values()].reduce((s, o) => s + o.nb, 0), ...stat });
  let attente = 0, derniere = 0, vue = null; const suivre = () => { attente = 0; derniere = performance.now(); choisir(...vue); distribuer(); finir(); };
  /* les biens : une place dès le départ (le prix s'affiche même de loin), le vrai étage coloré quand le morceau arrive */
  const homes = {}, empiles = {}, V = (x, y, z) => new T.Vector3(x, y, z), attendus = new Set(), ecoute = {};
  const poser = l => {
    if (l.sur === 'defaut') return; const color = COL[l.deal], mat = new T.MeshStandardMaterial({ color, roughness: .7, emissive: color, emissiveIntensity: .12 }), g = new T.Group(); group.add(g);
    const cle = l.bat === null ? Math.round(l.x / 12) + ',' + Math.round(l.z / 12) : 'b' + l.bat, pris = empiles[cle] ??= new Set(); let rang = 0; while (pris.has(rang)) rang++; pris.add(rang); const pile = { cle, rang };
    if (l.bat === null) {
      Object.assign(mat, { transparent: true, opacity: .42, depthWrite: false }); const d = new T.Mesh(new T.CircleGeometry(30, 48).rotateX(-Math.PI / 2), mat); d.position.set(l.x, .25 + rang * .04, l.z); d.userData.id = l.id; g.add(d); const m = new T.Matrix4().makeTranslation(l.x, 0, l.z);
      homes[l.id] = { pile, zone: cle, pret: true, x: l.x, z: l.z, b: { w: 4, d: 0, h: 8, kind: 'approche', m }, g, mat, approx: true, n: V(0, 0, 1), off: 0, floorY: 1, front: V(l.x, 4, l.z), top: V(l.x, 17 + rang * 13, l.z), at: (x, y, z) => V(x, y, z).applyMatrix4(m) }; return;
    }
    const [x, z, h] = l.lieu, connu = l.etage !== null, [k, n] = l.bat.split(':'); homes[l.id] = { l, k, n: V(0, 0, 1), num: +n, pile, zone: cle + '/' + l.etage, g, mat, off: 0, floorY: 1, vue: connu, pret: false, x, z, front: V(x, h / 2, z), top: V(x, h + 3.5 + rang * 9, z) }; if (M.has(k)) demander(k);
  };
  let tour = 0; const demander = k => { const l = Object.values(homes).filter(h => !h.pret && h.k === k && !attendus.has(h.l.id)); if (!l.length) return; for (const h of l) attendus.add(h.l.id); ouvriers[tour++ % ouvriers.length].w.postMessage({ k, fiches: l.map(h => [h.l.id, h.num]) }); };
  function recevoir({ k, fiches, echec }) {
    for (const [id, b] of fiches) { attendus.delete(id); const h = homes[id]; if (!h || h.pret || h.k !== k) continue; if (echec || !b) { if (echec) setTimeout(() => M.has(k) && demander(k), 4000); continue; } batir(h, b); ecoute.pret?.(id); } if (!echec) api?.peint?.(); api?.nouveau();
  }
  function batir(h, b) {
    const l = h.l, et = l.etage ?? 0, sup = l.dernier && b.h / (et + 1) <= 3.7 ? et + 1 : b.n, fh = b.h / sup, connu = h.vue, y0 = connu ? Math.min(et * fh, Math.max(0, b.h - 2.5)) + .05 : .1, y1 = connu ? Math.min(b.h, y0 + fh) - .05 : b.h - .05, rang = h.pile.rang;
    const p = decale(b.p, connu ? .22 : .14) || b.p, H = new Solid(), c = new T.Color('#fff'); p.forEach((a, i) => { const d = p[(i + 1) % p.length]; H.quad(V(d[0], y0, d[1]), V(a[0], y0, a[1]), V(a[0], y1, a[1]), V(d[0], y1, d[1]), c, c); }); for (const f of T.ShapeUtils.triangulateShape(p.map(q => new T.Vector2(...q)), [])) { let [a, d, e] = f.map(i => V(p[i][0], y1, p[i][1])); if ((d.x - a.x) * (e.z - a.z) - (d.z - a.z) * (e.x - a.x) > 0) [d, e] = [e, d]; H.tri(a, d, e, c, c, c); }
    const boiteBien = H.mesh(h.mat); boiteBien.userData.id = l.id; h.g.add(boiteBien); const cotes = b.cotes.map(q => ({ ...q, m: new T.Matrix4().makeRotationY(Math.atan2(q.nx, q.nz)).setPosition(q.x, 0, q.z) })), fen = [], dec = new T.Matrix4(), ech = V(1, 1, 1);
    for (const q of cotes) for (let f = 0; f < b.n; f++) { const y = connu ? (y0 + y1) / 2 + .1 : f * b.fh + b.fh * .56; if (connu && f || q.gene > y - 1.2) continue; for (let w = 0; w < q.n; w++) fen.push(...q.m.clone().multiply(dec.makeTranslation((w + .5 - q.n / 2) * q.L / q.n, y, connu ? .3 : .2)).scale(ech.set(Math.min(2.4, q.L * .9), 2, 1)).elements); }
    if (fen.length) h.g.add(instances(plane, mats[b.win * 2 + 1], new Float32Array(fen)));
    // côté rue d'abord, puis les autres façades dégagées
    const libres = cotes.filter(q => q.L >= 3 && q.gene < (connu ? et * fh + 1 : 3)).sort((a, d) => a.r - d.r), sides = []; for (const q of [libres[0], ...libres.slice(1).sort((a, d) => d.L - a.L)]) if (q && sides.length < 4 && sides.every(s => s.nx * q.nx + s.nz * q.nz < .5)) sides.push(q); if (!sides.length) sides.push(cotes.reduce((a, d) => d.L > a.L ? d : a));
    Object.assign(h, { pret: true, floorY: y0 + .4, sides: sides.length }); h.use = i => { const q = sides[i]; h.side = i; h.b = { w: q.L, d: 0, h: b.h, kind: 'reel', m: q.m, rot: Math.atan2(q.nx, q.nz) }; h.roomW = Math.min(1, q.L / 6.1); h.n = V(q.nx, 0, q.nz); h.at = (x, y, z) => V(x, y, z).applyMatrix4(q.m); h.front = h.at(0, (y0 + y1) / 2, 0); h.top = h.at(0, b.top + 1.5 + rang * 9, -Math.min(4, q.L / 2)); h.pres = b.h - y1 > 12 ? h.at(0, y1 + 1, 0) : null; /* étage bas d'une tour : le prix du bien ouvert reste près de l'étage */ }; h.use(0); h.g.updateMatrixWorld(true);
  }
  const oter = id => { const h = homes[id]; if (!h) return; empiles[h.pile.cle].delete(h.pile.rang); h.g.traverse(o => { if (o.isInstancedMesh) o.dispose(); else if (o.geometry) o.geometry.dispose(); }); h.mat.dispose(); h.g.removeFromParent(); delete homes[id]; attendus.delete(id); };
  const complet = () => voulus.length > 0 && voulus.every(k => M.has(k)), finir = () => { if (complet()) ecoute.complet?.(); };

  return {
    group, solids, crown, lit, homes, poser, oter, ecoute, complet, autour: (x, z) => M.has(Math.floor(x / PAS) + '_' + Math.floor(z / PAS)), size: { W: 2000, D: 2000, haut: 14 }, rayon: 1800, plat: true, vaste: true, etat, brancher: a => { api = a; },
    // appelé à chaque changement de vue ; le choix est refait au plus huit fois par seconde
    voir(v, cam) { vue = [v, cam]; if (!attente) attente = setTimeout(suivre, Math.max(0, 120 - (performance.now() - derniere))); },
    detail: d => { const avant = dist < LOIN; dist = d; for (const o of M.values()) { if (o.t) { o.t.visible = d < 900; o.c.geometry = feuille(); } o.g.visible = d < LOIN; } if (avant !== d < LOIN) trierHauts(); }
  };
}
