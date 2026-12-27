import * as T from 'three';
import { buildTown, buildRoom, SIZE, COL } from './town.js';

const RAD = Math.PI / 180, DECL = 23.44 * RAD;
let LAT = 45.5 * RAD, MIDI = 13.8;
export const situer = (lat, midi) => { LAT = lat * RAD; MIDI = midi; };
// Position du soleil un 21 juin, en heure d'été française
export function sunAt(h) {
  const H = (h - MIDI) * 15 * RAD, s = Math.sin(LAT) * Math.sin(DECL) + Math.cos(LAT) * Math.cos(DECL) * Math.cos(H), el = Math.asin(s);
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(LAT) - Math.tan(DECL) * Math.cos(LAT));
  return { el: el / RAD, dir: new T.Vector3(-Math.sin(az) * Math.cos(el), s, Math.cos(az) * Math.cos(el)) };
}
const mixKeys = (keys, x) => { // [élévation, ...couleurs]
  let i = 0; while (i < keys.length - 2 && x > keys[i + 1][0]) i++;
  const a = keys[i], b = keys[i + 1], t = Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0])));
  return a.slice(1).map((c, j) => new T.Color(c).lerp(new T.Color(b[j + 1]), t));
};
//            élévation  haut du ciel  horizon     soleil      ambiance ciel  ambiance sol
const SKY = [[-4, '#3d5684', '#f0a98c', '#ff9a5c', '#8f9fd0', '#7a6470'], [5, '#7aa0ca', '#f8cda6', '#ffb070', '#b4c0da', '#9c8878'], [18, '#8dbce0', '#cfe0e6', '#ffdfb0', '#cfe0f2', '#b8ac98'], [40, '#93c4e8', '#bcdcf0', '#fff3dc', '#dcebf8', '#c4b9a4'], [70, '#93c4e8', '#bcdcf0', '#fffaf0', '#dcebf8', '#c4b9a4']];
export const ease = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;

export function createStage(canvas, { shadow = 4096, keep = false, onSky, ville = buildTown } = {}) {
  const gl = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: keep, powerPreference: 'high-performance' });
  gl.setClearColor(0, 0); gl.toneMapping = T.NeutralToneMapping; gl.toneMappingExposure = 1.02;
  gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap; gl.shadowMap.autoUpdate = false; gl.debug.checkShaderErrors = false;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, 1, 1600), town = ville(), room = buildRoom(), murs = town.vaste ? town.solids : [].concat(town.solids), feuilles = town.vaste ? town.crown : [].concat(town.crown); // ville par morceaux : listes vivantes
  scene.add(town.group, room); if (town.vaste) scene.fog = new T.Fog('#bcdcf0', 6000, 40000); // l'air du lointain, jusqu'à l'horizon
  const sun = new T.DirectionalLight('#fff', 3), hemi = new T.HemisphereLight('#fff', '#fff', 1.6);
  sun.castShadow = true; sun.shadow.mapSize.set(shadow, shadow); sun.shadow.bias = -.0006; sun.shadow.normalBias = .25;
  const size = town.size || { ...SIZE, haut: 30 }, loin = town.rayon ? town.rayon + 100 : 350;
  if (town.rayon) Object.assign(sun.shadow.camera, { near: 10, far: loin + town.rayon + 200 });
  else Object.assign(sun.shadow.camera, { left: -190, right: 190, top: 165, bottom: -165, near: 50, far: 700 }); scene.add(sun, sun.target, hemi);
  // au loin, seulement depuis une fenêtre : la plaine et des collines
  const far = new T.Group(), plain = new T.MeshBasicMaterial({ color: '#9db58f' }), ridge = new T.MeshBasicMaterial({ color: '#9fb9c4' });
  const disc = new T.Mesh(new T.RingGeometry(1, town.rayon ? town.rayon * 2.5 : 1200, 48), plain); disc.rotation.x = -Math.PI / 2; disc.position.y = -3.6; far.add(disc);
  if (!town.plat) for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2, m = new T.Mesh(new T.SphereGeometry(1, 20, 10), ridge); m.position.set(Math.cos(a) * 760, -10, Math.sin(a) * 760); m.scale.set(150 + 60 * Math.sin(i * 2.3), 34 + 22 * Math.sin(i * 1.7), 150); far.add(m); }
  far.visible = false; if (!town.vaste) scene.add(far);

  let w = 1, h = 1, queued = false, hour = 16.5, view, inside = null, tween = 0;
  const api = { town, scene, cam, gl, get view() { return view; }, get hour() { return hour; }, get w() { return w; }, get h() { return h; }, after: [] };
  let check = 0, net = 1, vite = false;
  // grand secteur : un peu moins de pixels pendant le mouvement, image nette dès l'arrêt
  const finesse = v => { v = v && !!town.rayon && w * h * net * net > 6e5; if (v === vite) return; vite = v; v ? canvas.dataset.brouillon = '' : delete canvas.dataset.brouillon; gl.setPixelRatio(v ? Math.sqrt(5.2e5 / (w * h)) : net); };
  const draw = () => {
    queued = false; if (!view) return; gl.render(scene, cam); api.after.forEach(f => f());
    // rendu à la demande : une image ratée resterait affichée, on redessine donc une fois au repos
    clearTimeout(check); check = setTimeout(() => { if ('moving' in canvas.dataset) return; finesse(false); gl.shadowMap.needsUpdate = true; gl.render(scene, cam); }, 250);
  };
  const again = () => { gl.shadowMap.needsUpdate = true; api.request(); };
  canvas.addEventListener('webglcontextrestored', again); document.addEventListener('visibilitychange', () => { if (!document.hidden) again(); });
  api.draw = draw;
  api.request = () => { if (!queued) { queued = true; requestAnimationFrame(draw); } };

  api.size = (nw, nh, dpr = Math.min(devicePixelRatio || 1, 1.75)) => { w = Math.max(1, nw); h = Math.max(1, nh); net = dpr; vite = false; delete canvas.dataset.brouillon; gl.setPixelRatio(dpr); gl.setSize(w, h, false); if (view) api.set(view); };

  // grand secteur : l'ombre se concentre sur la partie regardée, pour rester nette
  const ombre = { r: 0, c: new T.Vector3(), dir: new T.Vector3(0, 1, 0) };
  const poser = () => { sun.target.position.copy(ombre.c); sun.position.copy(ombre.dir).multiplyScalar(loin).add(ombre.c); sun.target.updateMatrixWorld(); };
  const cadrer = v => {
    town.detail?.(v.pos.distanceTo(v.look));
    const r = Math.min(town.rayon, Math.max(450, v.pos.distanceTo(v.look) * 1.05)), c = r >= town.rayon && !town.vaste ? new T.Vector3() : v.look.clone().setY(0);
    if (ombre.r && r / ombre.r < 1.3 && r / ombre.r > .6 && c.distanceTo(ombre.c) < ombre.r * .25) return;
    ombre.r = r; ombre.c.copy(c); Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r }); sun.shadow.camera.updateProjectionMatrix(); sun.shadow.normalBias = Math.max(.35, r / 1100); poser(); gl.shadowMap.needsUpdate = true;
  };
  const tag = new T.Color();
  api.setHour = v => {
    hour = v; const s = sunAt(v), [top, low, light, sky, ground] = mixKeys(SKY, s.el), day = Math.min(1, Math.max(0, (s.el + 3) / 12));
    const dir = s.dir.clone(); if (dir.y < .06) { dir.y = .06; dir.normalize(); }
    ombre.dir.copy(dir); poser(); sun.color.copy(light); sun.intensity = 2.9 * day ** .6; hemi.color.copy(sky); hemi.groundColor.copy(ground); hemi.intensity = 1.55 + 1.35 * day;
    const glow = Math.max(0, 1 - Math.max(0, s.el - 1) / 9); new Set(town.lit).forEach(m => { m.emissiveIntensity = glow * 1.15; });
    for (const k in town.homes) town.homes[k].mat.emissiveIntensity = .12 + glow * .5;
    for (const [m, c] of room.userData.mats) m.color.copy(c).multiply(tag.copy(sky).lerp(new T.Color('#fff'), .75)).multiplyScalar(.5 + .5 * day);
    plain.color.set('#9db58f').lerp(low, .35).multiplyScalar(.55 + .45 * day); ridge.color.set('#8fb0c0').lerp(low, .45).multiplyScalar(.6 + .4 * day);
    scene.fog?.color.copy(low); gl.shadowMap.needsUpdate = true; onSky?.('#' + top.getHexString(), '#' + low.getHexString(), day); api.request(); return s;
  };

  /* --- vues --- */
  api.set = v => {
    finesse(true); view = v; cam.fov = v.fov; cam.aspect = w / h; cam.near = v.near || (town.rayon ? Math.min(town.vaste ? 1e3 : 40, Math.max(2, v.pos.distanceTo(v.look) * .02)) : 2); cam.far = Math.max(1800, v.pos.distanceTo(v.look) + (town.vaste ? 45000 : town.rayon ? town.rayon * 2.5 : 700)); if (town.rayon) cadrer(v); if (scene.fog) { const d = v.pos.distanceTo(v.look); scene.fog.near = d + 2500; scene.fog.far = d * 2 + 26000; }
    cam.position.copy(v.pos); cam.up.set(0, 1, 0); cam.lookAt(v.look);
    cam.setViewOffset(w, h, -(v.ox || 0) * w, -(v.oy || 0) * h, w, h); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); town.voir?.(v, cam); api.request();
  };
  api.orbit = ({ az, pol, dist, target, fov = 30, ox = 0, oy = 0 }) => ({ pos: new T.Vector3(Math.sin(pol) * Math.sin(az), Math.cos(pol), Math.sin(pol) * Math.cos(az)).multiplyScalar(dist).add(target), look: target.clone(), fov, ox, oy });
  // cadre toute la maquette dans un rectangle exprimé en parts de l'écran
  api.fit = ({ az, pol, fov = 24, rect: [l, t, r, b] }) => {
    const pts = []; for (const x of [-size.W / 2, size.W / 2]) for (const z of [-size.D / 2, size.D / 2]) pts.push(new T.Vector3(x, -15, z), new T.Vector3(x, town.plat ? size.haut : z < 0 ? 30 : 6, z));
    const c = new T.PerspectiveCamera(fov, w / h, 1, 9000), target = new T.Vector3(0, 0, 0); let lo = 100, hi = 6000, box;
    for (let i = 0; i < 26; i++) {
      const d = (lo + hi) / 2, v = api.orbit({ az, pol, dist: d, target, fov }); c.position.copy(v.pos); c.lookAt(v.look); c.updateMatrixWorld();
      box = [9, 9, -9, -9]; for (const p of pts) { const q = p.clone().project(c), x = q.x / 2 + .5, y = .5 - q.y / 2; box = [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)]; }
      (box[2] - box[0] > r - l || box[3] - box[1] > b - t) ? lo = d : hi = d;
    }
    return { ...api.orbit({ az, pol, dist: hi, target, fov }), ox: (l + r - box[0] - box[2]) / 2, oy: (t + b - box[1] - box[3]) / 2, dist: hi };
  };
  api.mix = (a, b, t) => ({ pos: a.pos.clone().lerp(b.pos, t), look: a.look.clone().lerp(b.look, t), fov: a.fov + (b.fov - a.fov) * t, near: t < .5 ? a.near : b.near, ox: (a.ox || 0) + ((b.ox || 0) - (a.ox || 0)) * t, oy: (a.oy || 0) + ((b.oy || 0) - (a.oy || 0)) * t });
  api.stop = () => { cancelAnimationFrame(tween); delete canvas.dataset.moving; };
  api.to = (b, ms = 1100, done) => {
    api.stop(); if (!ms || !view || matchMedia('(prefers-reduced-motion: reduce)').matches) { api.set(b); done?.(); return; }
    canvas.dataset.moving = ''; const a = view, t0 = performance.now(); const step = n => { const t = Math.min(1, (n - t0) / ms); api.set(api.mix(a, b, ease(t))); t < 1 ? tween = requestAnimationFrame(step) : (delete canvas.dataset.moving, done?.()); }; tween = requestAnimationFrame(step);
  };
  // dehors, face à l'étage
  api.facade = (id, { away = 34, up = 9, side = -12, ox = 0, oy = 0, fov = 32 } = {}) => { const k = town.homes[id]; return { pos: k.at(k.off + side, k.floorY + up, k.b.d / 2 + away), look: k.front.clone(), fov, ox, oy }; };
  // dedans, le dos au mur, devant les fenêtres ; turn en radians
  api.window = (id, { back = 3.6, turn = 0, tilt = 0, fov, ox = 0, oy = 0 } = {}) => {
    const k = town.homes[id], f = fov || (w < h ? 72 : 52), e = k.floorY + 1.55, z = k.b.d / 2 - back, pos = k.at(k.off, e, z);
    return { pos, look: k.at(k.off + Math.sin(turn) * 10, e - .35 + tilt * 10, z + Math.cos(turn) * 10), fov: f, near: .12, ox, oy };
  };
  api.enter = id => {
    if (inside === id && !town.homes[id]?.use) return; if (inside) town.homes[inside].g.visible = true; inside = id; room.visible = far.visible = !!id;
    if (id) { const k = town.homes[id], p = k.at(k.off, k.floorY, k.b.d / 2 - .1); room.position.copy(p); room.rotation.y = k.b.rot; room.scale.x = k.roomW || 1; k.g.visible = false; } api.request();
  };
  Object.defineProperty(api, 'inside', { get: () => inside });

  // un bien ouvert dont on ignore l'étage colore tout l'immeuble : les autres fiches du même immeuble s'effacent, et l'inverse
  const dessus = (a, b) => a && a !== b && a.pile?.cle === b.pile?.cle && a.vue !== undefined && b.vue !== undefined && (!a.vue || !b.vue);
  api.prechauffer = l => { for (const g of l) gl.compileAsync?.(g, cam, scene).catch(() => {}); };
  api.show = (ids, chosen) => { const liste = new Set(ids), vus = new Set([town.homes[chosen]?.zone]); for (const k in town.homes) { const o = town.homes[k]; o.g.visible = liste.has(k) && k !== inside && !dessus(town.homes[chosen], o); if (o.zone && k !== chosen && o.g.visible) { if (vus.has(o.zone)) o.g.visible = false; else vus.add(o.zone); } o.mat.color.set(o.teinte ??= o.mat.color.getHex()); if (chosen && k !== chosen) o.mat.color.lerp(new T.Color('#dfe4e6'), .55); } gl.shadowMap.needsUpdate = true; api.request(); };
  api.project = p => { const q = p.clone().project(cam); return { x: (q.x / 2 + .5) * w, y: (.5 - q.y / 2) * h, z: q.z }; };
  const ray = new T.Raycaster();
  api.hit = (x, y) => { ray.setFromCamera(new T.Vector2(x / w * 2 - 1, 1 - y / h * 2), cam); ray.far = Infinity; const o = ray.intersectObjects([...murs, ...Object.values(town.homes).filter(k => k.g.visible && k.g.parent).map(k => k.g)], true)[0]; return o?.object.userData.id || (o && o.object.parent?.children[0]?.userData.id); };
  // tourne autour du bien jusqu'à trouver un angle où rien ne le cache
  api.clearOrbit = (id, dist) => {
    const k = town.homes[id], base = Math.atan2(k.n.x, k.n.z), ends = [-.35, 0, .35].map(f => k.at(k.off + f * k.b.w / (k.b.kind === 'house' ? 1 : 2), k.floorY + 1.2, k.b.d / 2 + .6)); let best, top = -1;
    for (const pol of [60, 52, 44, 34, 24]) for (const a of [.5, -.5, .2, -.2, .9, -.9]) {
      const o = { az: base + a, pol: pol * RAD, dist, target: k.front.clone(), fov: 30 }, v = api.orbit(o); let n = 0;
      for (const p of ends) { const d = v.pos.clone().sub(p), far = d.length(); ray.set(p, d.normalize()); ray.far = far; if (!ray.intersectObjects([...murs, ...feuilles], false).length) n++; }
      if (n > top) { top = n; best = o; } if (n === 3) return o;
    } return best;
  };
  // heures de soleil direct sur la façade, mesurées sur la maquette
  api.sunHours = id => {
    const k = town.homes[id], p = k.at(k.off, k.floorY + 1.3, k.b.d / 2 + (k.b.kind === 'new' ? 1.7 : .9)), out = [];
    for (let t = 5.5; t < 22; t += .25) { const s = sunAt(t); if (s.el < 1 || s.dir.dot(k.n) < .05) continue; ray.set(p, s.dir); ray.far = 600; if (!ray.intersectObjects([...murs, ...feuilles], false).length) out.push(t); }
    return out;
  };
  town.brancher?.({ prechauffer: l => api.prechauffer(l), peint: () => api.setHour(hour), nouveau: () => { gl.shadowMap.needsUpdate = true; api.request(); } });
  return api;
}
export { COL };
