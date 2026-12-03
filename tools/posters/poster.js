/* Lays out the poster named in the hash (poster.html#hearthvale) from designs.js, waits for
   its fonts and pictures, and raises window.posterReady for build.js to take the shot. */
import DESIGNS from './designs.js';

const slug = location.hash.slice(1);
const host = document.getElementById('poster');

(async () => {
  const design = DESIGNS[slug];
  if (!design) throw new Error('no design for ' + slug);
  await document.fonts.ready;
  // make sure every family a design names has really arrived before anything measures it
  await Promise.all((design.fonts || []).map((f) => document.fonts.load(f)));
  await design.draw(host, { plate: (name = '') => `_plates/${slug}${name ? '-' + name : ''}.png` });
  await Promise.all([...host.querySelectorAll('img')].map((im) => im.decode().catch(() => { throw new Error('picture missing: ' + im.src); })));
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  window.posterReady = true;
})().catch((e) => { window.posterReady = String(e && e.message || e); console.error(e); });
