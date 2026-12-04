/* The page draws the lake and Isla, and building shows up on it.

   Through the debug handle: a new game on a fixed seed, then the camp and house are built the
   way the build panel does it (place, then work), with materials handed over so it is quick.
   Checks the layers exist and change, that tapping Isla's tent offers sleep, that a tap on the
   water offers fishing, that hikers are drawn, and that the cabin's windows glow at night. */
const L = window.__reed, w = L.w;
const problems = [];
w.newGame(4242);
L.rebuild(true);
L.frame(0.016);
const count = (g) => { let n = 0; g.traverse((o) => { if (o.isMesh) n += o.geometry.attributes.position.count; }); return n; };
const treesV = count(L.layers.trees), plantsV = count(L.layers.plants);
if (treesV < 20000) problems.push(`only ${treesV} tree vertices`);
if (plantsV < 2000) problems.push(`only ${plantsV} plant vertices`);

// hand Isla what the camp and the house need, and build them
for (const [k, n] of Object.entries({ wood: 80, stone: 40, stick: 20, nails: 60, glass: 8, tarp: 2 })) w.give(k, n);
w.S.money = 1000;
const placed = [];
const at = (b, dx, dz) => { const r = w.place(b, w.S.camp.x + dx, w.S.camp.z + dz, 0); if (!r.ok) problems.push(`${b}: ${r.why}`); else placed.push(r.thing); return r.thing; };
at('campfire', 4, 2);
at('seat', 4, 5);
at('workbench', -4, 4);
const stallSpot = (() => { for (let s = -20; s < 30; s++) { const p = w.pathAt(w.pathS(w.S.camp.x, w.S.camp.z + 28) + s); for (const off of [-2.6, 2.6]) { const x = p.x + Math.cos(p.dir) * off, z = p.z - Math.sin(p.dir) * off; if (w.fits('stall', x, z).ok) return { x, z }; } } return null; })();
const stall = stallSpot && w.place('stall', stallSpot.x, stallSpot.z, 0).thing;
if (!stall) problems.push('no spot for the stall');
const finishAll = () => { for (const o of w.builds()) if (!o.done) { o.left = 0.01; } for (let i = 0; i < 40; i++) { for (const o of w.builds()) if (!o.done && !w.P.cur && !w.P.queue.length) w.act('build', o.id); w.step(0.25); } };
for (const b of ['frame']) w.place(b, 0, 0);
finishAll(); finishAll();
w.place('cabin', 0, 0); finishAll(); finishAll();
w.place('porch', 0, 0); w.place('loft', 0, 0); finishAll(); finishAll(); finishAll();
L.frame(0.016);
const built = w.builds().filter((o) => o.done).map((o) => o.b);
for (const b of ['campfire', 'stall', 'frame', 'cabin', 'porch', 'loft']) if (!built.includes(b)) problems.push(`${b} did not get built (${built.join(',')})`);
const houseV = count(L.layers.house);
if (houseV < 3000) problems.push(`house has only ${houseV} vertices`);
const lights = (L.layers.house.userData.lights || []).length;
if (lights < 5) problems.push(`${lights} windows`);

// tapping: the tent offers sleep; the water offers fishing
const tent = w.things.find((o) => o.k === 'tent');
const sleepOpt = w.options(tent.id).map((q) => q.verb);
if (!sleepOpt.includes('sleep')) problems.push('the tent does not offer sleep: ' + sleepOpt.join(','));
const r = L.camera;
let wetTap = null;
const canvas = document.getElementById('screen'), rect = canvas.getBoundingClientRect();
for (let y = 20; y < rect.height && !wetTap; y += 20) for (let x = 20; x < rect.width && !wetTap; x += 20) { const p = L.pickAt(x, y); if (!p.best && p.point && p.point.wet) wetTap = { x, y }; }
if (wetTap) { L.tap(wetTap.x, wetTap.y); const m = document.getElementById('dl-menu'); if (m.hidden || !/Fish/.test(m.textContent)) problems.push('a tap on the water did not offer fishing: ' + m.textContent); m.hidden = true; }
else problems.push('no water on screen to tap');

// hikers come by and are drawn; at night the windows glow
w.S.t = Math.floor(w.S.t / 24) * 24 + 10;
for (let i = 0; i < 4; i++) w.spawnHiker();
L.frame(0.016);
const drawn = L.hikers.size;
if (drawn < 4) problems.push(`${drawn} hikers drawn for ${w.hikers.length}`);
w.S.t = Math.floor(w.S.t / 24) * 24 + 22;
L.frame(0.016);
const lit = (L.layers.house.userData.lights || []).filter((m) => m.material.emissiveIntensity > 0).length;
if (!lit) problems.push('no window glows at night');
w.S.t = Math.floor(w.S.t / 24) * 24 + 17;
w.P.x = w.S.camp.x + 1; w.P.z = w.S.camp.z + 4;
L.frame(0.016);
return JSON.stringify({ pass: !problems.length, detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
  `${treesV} tree and ${plantsV} plant vertices; built ${built.join(', ')}; house ${houseV} vertices with ${lights} windows (${lit} lit at night); ${drawn} hikers drawn` });
