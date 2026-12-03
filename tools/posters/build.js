/* The wall's game posters, made ahead of time.

     node tools/posters/build.js                  every poster, reusing photographed plates
     node tools/posters/build.js neon-roll        one (or a few) by slug
     node tools/posters/build.js --plates         re-photograph the games first
     node tools/posters/build.js neon-roll --plate-only

   Two steps, both in a headless Chrome (tools/cdp.js, so nothing touches a browser you
   have open):

   1. Plate. The real game is opened at 3:4, driven through its debug handle into a
      good-looking moment (a grown village, a ball mid-air), every control hidden so only
      its canvas is left, and photographed at 2x into tools/posters/_plates/<slug>.png
      (gitignored; reused until --plates). A recipe's `pieces` can also hand back pictures
      the game paints itself (donuts, a photo in each of its styles), saved beside it.
   2. Poster. tools/posters/poster.html lays the plate under the game's own title
      treatment and pieces of the game's own art (sprites, food, donuts), and is
      photographed at 720x960 into images/posters/<slug>.jpg.

   The titles are set in display fonts from @fontsource (devDependencies; the poster page
   is a dev tool, the site never loads node_modules), and shaped in SVG: outlines in
   layers, extruded shadows, gradient fills, glows, arcs. Each game's look lives in
   tools/posters/plates.js (how to drive it) and designs.js (how to dress it).

   Then run `node tools/build-wall.js` if a poster is new (sizes go into index.html). */
'use strict';

const fs = require('fs');
const path = require('path');
const { open, sleep, ROOT } = require('../cdp.js');
const GAMES = require('./plates.js');

const PLATES = path.join(__dirname, '_plates');
const W = 720, H = 960;
const args = process.argv.slice(2);
const want = args.filter((a) => !a.startsWith('--'));
const reshoot = args.includes('--plates');
const plateOnly = args.includes('--plate-only');
const keepPng = args.includes('--png');   // also write a PNG beside the JPEG, to look at

// Hide everything but the game's canvas, and stretch that canvas (and each box it sits in)
// over the window, so the game re-sizes its renderer to a clean 3:4.
const ISOLATE = (sel) => `
  const c = document.querySelector(${JSON.stringify(sel)});
  if (!c) throw new Error('no ' + ${JSON.stringify(sel)});
  const st = document.createElement('style');
  st.textContent = 'body *{visibility:hidden!important;transition:none!important;animation:none!important} html,body{overflow:hidden!important;background:#000!important}';
  document.head.append(st);
  for (let e = c; e && e !== document.body; e = e.parentElement) {
    Object.assign(e.style, { position: 'fixed', left: '0', top: '0', width: '100vw', height: '100vh',
      maxWidth: 'none', maxHeight: 'none', margin: '0', padding: '0', border: '0', transform: 'none', zIndex: 2147483000 });
  }
  c.style.setProperty('visibility', 'visible', 'important');
  window.dispatchEvent(new Event('resize'));
  await new Promise((r) => setTimeout(r, 300));`;

async function plate(slug, g) {
  const p = g;
  const [pw, ph] = p.size || [W, H];
  const page = await open({ path: p.path || '/' + slug + '/', gpu: true, size: [pw, ph], log: (m) => console.log('  ' + slug + ' ' + m) });
  try {
    await page.send('Emulation.setDeviceMetricsOverride', { width: pw, height: ph, deviceScaleFactor: 2, mobile: false });
    await sleep(p.settle || 1500);
    if (p.before) await page.eval(p.before);           // drive the game into its moment
    if (p.pieces) {                                    // pictures painted by the game's own code
      const got = await page.eval(p.pieces) || {};
      fs.mkdirSync(PLATES, { recursive: true });
      for (const [name, url] of Object.entries(got)) fs.writeFileSync(path.join(PLATES, `${slug}-${name}.png`), Buffer.from(url.split(',')[1], 'base64'));
      console.log(`  ${slug}: ${Object.keys(got).length} pieces`);
    }
    await page.eval(ISOLATE(p.canvas));
    const said = p.drive ? await page.eval(p.drive) : null;
    if (said) console.log('  ' + slug + ': ' + said);
    await sleep(p.wait || 800);
    fs.mkdirSync(PLATES, { recursive: true });
    await page.shot(path.join(PLATES, slug + '.png'));
  } finally { await page.close(); }
}

async function poster(slug, g) {
  const page = await open({ path: '/tools/posters/poster.html#' + slug, gpu: true, size: [W, H], log: (m) => console.log('  ' + slug + ' ' + m) });
  try {
    const ok = await page.eval(`for (let i = 0; i < 100 && !window.posterReady; i++) await new Promise((r) => setTimeout(r, 100));
      return window.posterReady || 'never ready'`);
    if (ok !== true) throw new Error(slug + ': ' + ok);
    const jpg = await page.send('Page.captureScreenshot', { format: 'jpeg', quality: 88 });
    const out = path.join(ROOT, 'images', 'posters', slug + '.jpg');
    fs.writeFileSync(out, Buffer.from(jpg.result.data, 'base64'));
    if (keepPng) await page.shot(path.join(PLATES, slug + '-poster.png'));
    console.log('  wrote ' + path.relative(ROOT, out));
  } finally { await page.close(); }
}

(async () => {
  const slugs = want.length ? want : Object.keys(GAMES);
  for (const slug of slugs) {
    const g = GAMES[slug];
    if (!g) { console.error('no poster recipe for ' + slug + ' (tools/posters/plates.js)'); process.exitCode = 1; continue; }
    console.log(slug);
    const have = fs.existsSync(path.join(PLATES, slug + '.png'));
    if ((reshoot || plateOnly || !have)) await plate(slug, g);
    if (!plateOnly) await poster(slug, g);
  }
})().catch((e) => { console.error(e); process.exit(1); });
