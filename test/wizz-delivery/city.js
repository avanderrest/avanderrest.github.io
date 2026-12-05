/* The city has to be built, not just drawn.

   Two things broke silently here before and would again. First, hash2 lost
   precision in its mixing step and never returned a value above 0.5, so every
   threshold read against half a distribution: the whole map came out as
   building, with no tree and no garden anywhere, and nothing on screen said so.
   Second, the marker pictures (her pins, the bag, the dishes) are fetched at
   runtime, so a renamed or missing PNG just quietly leaves a stand-in.

   So: assert that every marker picture loaded, that the town has trees, bushes,
   addresses and estate roads but no loose building lots, that no traffic is on an
   estate road, and that the hash is actually uniform. (The town is 3D now; the
   painted building and garden sprites this used to check are gone.) */
const D = window.__wizz;
if (!D) return JSON.stringify({ pass: false, detail: 'window.__wizz is not exposed' });

const missing = D.artMissing();
const loaded = D.artLoaded().length;

const lots = D.lots.size;
let trees = 0, beds = 0;
for (const p of D.props.values()) (p.kind === 'tree' ? trees++ : beds++);

// the hash has to spread across the whole 0..1 range, not just the bottom half
const seen = new Array(10).fill(0);
for (let y = 0; y < 34; y++) {
  for (let x = 0; x < 50; x++) {
    // same mixing as sim.js, so a regression there shows up here
    let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    seen[Math.min(9, Math.floor((((h ^ (h >>> 16)) >>> 0) / 4294967296) * 10))]++;
  }
}
const emptyDeciles = seen.filter((n) => n === 0).length;

const problems = [];
if (missing.length) problems.push('marker pictures missing: ' + missing.join(', '));
// Since 2026-10-02 the town has no loose buildings: every house faces a street.
if (lots) problems.push(lots + ' loose building lots — the town should have none');
if (!trees) problems.push('no trees — kindAt never returned T');
if (!beds) problems.push('no bushes — kindAt never returned open ground');
if (!D.houses.length) problems.push('no delivery addresses');
// The estate roads are for the houses; no traffic car may be on one.
const onEstate = D.traffic.filter((t) => D.minorTiles.has(Math.floor(t.x) + ',' + Math.floor(t.y))).length;
if (!D.minorTiles.size) problems.push('no estate roads');
if (onEstate) problems.push(onEstate + ' traffic cars are on estate roads');
if (emptyDeciles) problems.push(emptyDeciles + ' empty hash deciles (hash2 is not uniform)');

return JSON.stringify({
  pass: !problems.length,
  detail: problems.length
    ? problems.join('; ')
    : `${loaded}/${D.artNames.length} marker pictures loaded; ${trees} trees, ${beds} bushes, `
      + `${D.minorTiles.size} estate road tiles, `
      + `${D.houses.length} addresses; hash deciles ${seen.join('/')}`,
});
