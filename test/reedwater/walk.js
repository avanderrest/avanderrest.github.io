/* Walking with the keys in the page: W held walks Isla, letting go stops her (she must not go
   on walking on the spot), a key held into a single tree edges her round it, and an oar pad
   left held from the boat does not stop the keys working ashore. */
const L = window.__reed, w = L.w;
const problems = [], notes = [];
const help = document.getElementById('dl-help'); if (help.open) help.close();
w.newGame(4242);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
const errors = [];
window.addEventListener('error', (e) => errors.push(e.message));

// 1. W walks her, and letting go stops her
let x0 = w.P.x, z0 = w.P.z;
key('keydown', 'KeyW'); await wait(600);
const walked = Math.hypot(w.P.x - x0, w.P.z - z0);
if (walked < 1) problems.push(`W held 0.6 s only moved her ${walked.toFixed(2)}`);
if (!w.P.moving) problems.push('not walking while W is held');
key('keyup', 'KeyW'); await wait(300);
if (w.P.moving) problems.push('still walking after W was let go');
x0 = w.P.x; z0 = w.P.z; await wait(300);
if (Math.hypot(w.P.x - x0, w.P.z - z0) > 0.01) problems.push('still moving after W was let go');
notes.push(`W 0.6 s: ${walked.toFixed(1)} units, stopped on release`);

// 2. a key held into a lone tree edges her round it
const tree = w.things.find((o) => o.k === 'tree' && w.region[w.idx(Math.floor(o.x), Math.floor(o.z))] === 1 &&
  !w.things.some((q) => q !== o && q.cells && Math.hypot(q.x - o.x, q.z - o.z) < 4) &&
  [-3, -2, -1, 1, 2, 3].every((d) => w.feetOK(w.idx(Math.floor(o.x), Math.floor(o.z) + d)) && w.feetOK(w.idx(Math.floor(o.x) - 1, Math.floor(o.z) + d)) && w.feetOK(w.idx(Math.floor(o.x) + 1, Math.floor(o.z) + d))));
if (!tree) problems.push('no lone tree to walk into');
else {
  // stand south of it, a little off centre, and walk "north" in world terms: turn the camera so W is +z
  L.cam.yaw = Math.PI;
  Object.assign(w.P, { x: Math.floor(tree.x) + 0.6, z: Math.floor(tree.z) - 2.5 });
  const zStart = w.P.z;
  key('keydown', 'KeyW'); await wait(1500); key('keyup', 'KeyW');
  const got = w.P.z - zStart;
  if (got < 4) problems.push(`stuck at the tree: only ${got.toFixed(1)} units past in 1.5 s`);
  notes.push(`walked ${got.toFixed(1)} units round a lone ${tree.sp}`);
}

// 3. an oar pad still held ashore does not break the keys
L.cam.yaw = 0;
const pad = document.querySelector('[data-pad="PadLeft"]');
pad.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 7, bubbles: true }));
x0 = w.P.x; z0 = w.P.z;
key('keydown', 'KeyD'); await wait(500); key('keyup', 'KeyD');
pad.dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, bubbles: true }));
if (Math.hypot(w.P.x - x0, w.P.z - z0) < 0.8) problems.push('D did not walk her with an oar pad held');
if (errors.length) problems.push('errors: ' + errors.slice(0, 2).join(' | '));

return JSON.stringify({ pass: !problems.length, detail: [...problems, ...notes].join('; ') });
