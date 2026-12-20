import { Vector3 } from 'three';
import { createStage } from '../src/stage.js';
import { LISTINGS } from '../src/data.js';

let sky = ['#93c4e8', '#bcdcf0'];
const canvas = document.getElementById('c'), st = createStage(canvas, { keep: true, onSky: (a, b) => { sky = [a, b]; } });
const all = LISTINGS.map(l => l.id), home = id => st.town.homes[id], R = Math.PI / 180;
const orbit = (x, y, z, az, pol, dist, fov = 30) => st.orbit({ target: new Vector3(x, y, z), az: az * R, pol: pol * R, dist, fov });
const card = id => st.orbit(st.clearOrbit(id, LISTINGS.find(l => l.id === id).type === 'Maison' ? 62 : 74));
const J = {}; const add = (n, w, h, hour, v, ids = all, inside = null, clear = false) => { J[n] = { w, h, hour, v, ids, inside, clear }; };

add('hero', 1600, 1000, 16.5, () => st.fit({ az: -28 * R, pol: 56 * R, rect: [.27, .25, .99, .985] }), all, null, true);
add('hero-mobile', 780, 1000, 16.5, () => st.fit({ az: -28 * R, pol: 50 * R, rect: [.02, .03, .98, .97] }), all, null, true);
for (const id of all) { add('bien-' + id, 800, 600, 15.5, () => card(id), [id]); add('vue-' + id, 1000, 700, 15.5, () => st.window(id, { fov: 50 }), all, id); }
for (const h of [7, 9, 11, 13, 15, 17, 19, 21]) add('soleil-' + h, 1600, 900, h, () => orbit(-30, 4, 2, 22, 62, 150, 30), ['quai-lanternes']);
const Q = { vieille: [-30, 6, -24, 18, 56, 185], port: [-20, 2, 82, 205, 56, 190], gare: [112, 8, -10, 24, 58, 165], coteaux: [0, 18, -100, 8, 66, 180] };
for (const q in Q) add('quartier-' + q, 1600, 1100, 16.5, () => orbit(...Q[q]), LISTINGS.filter(l => l.q === q).map(l => l.id));
add('soir', 2000, 1100, 21.25, () => ({ ...orbit(-8, 6, -14, -24, 73, 255, 30) }), all);
add('appart', 1600, 1000, 18.5, () => st.window('quai-lanternes', { fov: 52 }), all, 'quai-lanternes');

window.jobs = k => k === 'essai' ? ['hero', 'bien-quai-lanternes', 'vue-quai-lanternes', 'soleil-19', 'soir', 'quartier-vieille', 'quartier-coteaux', 'vue-rue-tisserands'] : Object.keys(J).filter(n => !k || n.startsWith(k));
window.shoot = n => {
  const j = J[n]; st.enter(null); st.size(j.w, j.h, 1.5); st.setHour(j.hour); st.show(j.ids); st.enter(j.inside); st.set(j.v()); st.draw(); st.draw();
  const c = document.createElement('canvas'); c.width = j.w; c.height = j.h; const g = c.getContext('2d');
  if (!j.clear) { const f = g.createLinearGradient(0, 0, 0, j.h); f.addColorStop(0, sky[0]); f.addColorStop(j.inside ? .62 : 1, sky[1]); g.fillStyle = f; g.fillRect(0, 0, j.w, j.h); }
  g.imageSmoothingQuality = 'high'; g.drawImage(canvas, 0, 0, j.w, j.h); return c.toDataURL('image/webp', .84);
};
window.measures = () => { st.enter(null); st.show(all); return Object.fromEntries(all.map(id => [id, { soleil: st.sunHours(id), at: home(id).score | 0 }])); };
