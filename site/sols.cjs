// Peint les sols de la planète (sols/*.webp) et prépare ville.json, à partir de planete.json.
// Lancer « npm run apercu », puis : node sols.cjs (Playwright installé globalement). À relancer après donnees.mjs, ou si une couleur de sol change ; ensuite node affiche.cjs.
const fs = require('fs'), path = require('path'), { chromium } = require(require('child_process').execSync('npm root -g').toString().trim() + '/playwright');
(async () => {
  const b = await chromium.launch({ channel: 'chrome' }), p = await b.newPage(); await p.goto('http://localhost:5330/planete.json');
  const { images, ville } = await p.evaluate(async () => (await import('/peindre.js')).tout()); await b.close();
  fs.mkdirSync(path.join(__dirname, 'sols'), { recursive: true });
  for (const [id, tailles] of Object.entries(images)) for (const [t, u] of Object.entries(tailles)) { const d = Buffer.from(u.split(',')[1], 'base64'); fs.writeFileSync(path.join(__dirname, 'sols', `${id}-${t}.webp`), d); console.log(id, t, Math.round(d.length / 1024) + ' Ko'); }
  fs.writeFileSync(path.join(__dirname, 'ville.json'), JSON.stringify(ville)); console.log('ville.json');
})().catch(e => { console.error(e.message); process.exit(1); });
