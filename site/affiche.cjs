// Refait les images fixes affichées avant la 3D. Lancer « npm run apercu », puis : node affiche.cjs (Playwright installé globalement).
// À relancer dès que la planète, l'oiseau ou le premier logement change.
const fs = require('fs'), path = require('path'), { chromium } = require(require('child_process').execSync('npm root -g').toString().trim() + '/playwright');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  await p.goto('http://localhost:5330/'); await p.waitForSelector('#monde[data-pret]');
  for (const n of [1400, 800]) {
    const u = await p.evaluate(n => { const { rendu, cam, scene } = essai, G = 2800, D = cam.position.length(); rendu.setPixelRatio(1); rendu.setSize(G, G, false); cam.clearViewOffset(); cam.aspect = 1; cam.fov = 2 * Math.atan(1.5 * Math.tan(Math.asin(1 / D))) * 180 / Math.PI; cam.updateProjectionMatrix(); rendu.render(scene, cam);
      let c = rendu.domElement; for (const t of n === 1400 ? [1400] : [1400, 800]) { const k = document.createElement('canvas'); k.width = k.height = t; const g = k.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, t, t); c = k; } return c.toDataURL('image/webp', .8); }, n);
    const d = Buffer.from(u.split(',')[1], 'base64'); fs.writeFileSync(path.join(__dirname, `affiche-${n}.webp`), d); console.log(n, Math.round(d.length / 1024) + ' Ko');
  }
  await b.close();
})();
