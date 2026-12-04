/* Rowing in the page: real keys and a held pointer move the boat through the sim, the boat bar
   shows, the lake's creatures are drawn, and E steps her ashore by the bank.

   Through the debug handle: a dock and a boat are built near the camp (materials handed over),
   Isla gets in, and then only real input: W held rows her ahead, A alone turns her left
   (the right-hand oar), a mouse held still on the water rows toward it, and on the bank E
   lands her with the hold emptied into the pack as salvage. */
const L = window.__reed, w = L.w;
const problems = [], notes = [];
const help = document.getElementById('dl-help'); if (help.open) help.close();
w.newGame(4242);
for (const [k, n] of Object.entries({ wood: 80, stone: 40, stick: 20, nails: 60 })) w.give(k, n);
w.S.money = 500;
const c = w.S.camp, cands = [];
for (let z = 3; z < w.H - 3; z++) for (let x = 3; x < w.W - 3; x++) if (w.ground[w.idx(x, z)] === 0 && w.landDist[w.idx(x, z)] <= 1 && w.region[w.idx(x, z)] === 1) cands.push({ x: x + 0.5, z: z + 0.5, d: Math.hypot(x - c.x, z - c.z) });
cands.sort((a, b) => a.d - b.d);
const spot = cands.find((q) => w.fits('dock', q.x, q.z).ok);
const finish = (o) => { o.left = 0.01; for (let i = 0; i < 400 && !o.done; i++) { if (!w.P.cur && !w.P.queue.length) w.act('build', o.id); w.step(0.1); } };
finish(w.place('dock', spot.x, spot.z).thing);
const boat = w.place('boat', 0, 0).thing; finish(boat);
w.act('row', boat.id);
for (let i = 0; i < 400 && !w.P.inBoat; i++) w.step(0.1);
if (!w.P.inBoat) problems.push('could not get into the boat');
// out into open water facing east, so there is room to row
let open = null;
for (let z = 4; z < w.H - 4 && !open; z++) for (let x = 30; x < w.W - 30 && !open; x++) if (w.sdAt(x + 0.5, z + 0.5) > 9) open = { x: x + 0.5, z: z + 0.5 };
Object.assign(w.P, { x: open.x, z: open.z }); Object.assign(w.P.b, { a: 0, vx: 0, vz: 0, w: 0 });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
L.frame(0.016);
await wait(150);
if (document.getElementById('rw-boatbar').hidden) problems.push('the boat bar is hidden afloat');
if (!document.body.classList.contains('afloat')) problems.push('body is not marked afloat');

// W: both oars, she makes way ahead (east, +x)
let x0 = w.P.x, z0 = w.P.z;
key('keydown', 'KeyW'); await wait(2200); key('keyup', 'KeyW');
const ahead = w.P.x - x0, drift = Math.abs(w.P.z - z0);
notes.push(`W 2.2s: ${ahead.toFixed(1)} ahead, ${drift.toFixed(1)} off line`);
if (ahead < 4) problems.push(`W rowed her only ${ahead.toFixed(1)} ahead`);
if (drift > 1.5) problems.push(`W pulled her ${drift.toFixed(1)} off her line`);
// A: the right-hand oar alone brings her round to the left (north, -z, a falls)
await wait(1500);
const a0 = w.P.b.a;
key('keydown', 'KeyA'); await wait(1600); key('keyup', 'KeyA');
const turned = w.P.b.a - a0;
notes.push(`A 1.6s: turned ${turned.toFixed(2)} rad`);
if (turned > -0.4) problems.push(`A did not turn her left (${turned.toFixed(2)} rad)`);

// the mouse held still on the water rows toward it
await wait(1200);
Object.assign(w.P.b, { a: 0, vx: 0, vz: 0, w: 0 });
L.frame(0.016);
const canvas = document.getElementById('screen'), rect = canvas.getBoundingClientRect();
const target = { x: w.P.x + 10, z: w.P.z + 5 };           // ahead and off to her right (south)
const sp = L.screenOf(target.x, 0, target.z);
const d0 = Math.hypot(target.x - w.P.x, target.z - w.P.z);
const ev = (type) => canvas.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'mouse', button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: rect.left + sp.x, clientY: rect.top + sp.y, bubbles: true }));
ev('pointerdown'); await wait(3500);
const rowingHeld = !!(L.drag && L.drag.rowing);
ev('pointerup');
const d1 = Math.hypot(target.x - w.P.x, target.z - w.P.z);
notes.push(`held pointer: ${d0.toFixed(1)} -> ${d1.toFixed(1)} from the spot`);
if (!rowingHeld) problems.push('holding the mouse on the water did not start rowing');
if (d1 > d0 - 3) problems.push(`holding the mouse rowed her only from ${d0.toFixed(1)} to ${d1.toFixed(1)} of the spot`);
await wait(300);
if (L.drag) problems.push('the held pointer did not let go');

// creatures and litter are drawn
L.frame(0.016);
const drawn = L.lakeMeshes.size, want = w.S.litter.filter((l) => l.state === 'water').length + w.S.young.length;
notes.push(`${drawn} lake meshes for ${want}+ things`);
if (drawn < want) problems.push(`${drawn} lake meshes drawn for ${want} litter and young`);

// E by the bank steps her ashore, and the hold comes out as salvage
const bank = cands.find((q) => w.region[w.idx(Math.floor(q.x), Math.floor(q.z))] === 1 && q.d > 6);
let moor = null;
for (let dz = -4; dz <= 4 && !moor; dz++) for (let dx = -4; dx <= 4 && !moor; dx++) { const x = bank.x + dx, z = bank.z + dz; const sd = w.sdAt(x, z); if (sd > 0.3 && sd < 1.6 && w.ground[w.idx(Math.floor(x), Math.floor(z))] === 1) moor = { x, z }; }
Object.assign(w.P, { x: moor.x, z: moor.z }); Object.assign(w.P.b, { vx: 0, vz: 0, w: 0, a: Math.atan2(bank.z - moor.z, bank.x - moor.x) });
w.S.hold.push('bottle', 'crate');
const wood0 = w.S.inv.wood || 0, bottles0 = w.S.inv.bottle || 0;
await wait(100);
if (!w.landing()) problems.push('no landing found right by the bank');
key('keydown', 'KeyE'); key('keyup', 'KeyE');
await wait(200);
if (w.P.inBoat) problems.push('E by the bank did not step her ashore');
if ((w.S.inv.bottle || 0) !== bottles0 + 1 || (w.S.inv.wood || 0) !== wood0 + 2) problems.push(`the hold did not come out as salvage (bottles ${bottles0}->${w.S.inv.bottle}, wood ${wood0}->${w.S.inv.wood})`);
if (!document.getElementById('rw-boatbar').hidden) problems.push('the boat bar stayed up ashore');
return JSON.stringify({ pass: !problems.length, detail: (problems.length ? problems.join(' | ') + ' -- ' : '') + notes.join('; ') });
