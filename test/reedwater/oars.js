/* The on-screen oars on a touch screen: they show only afloat, the left one brings her round
   to the left and both together row her ahead (the same as A, D and W), Back backs water, and
   nothing else on the page sits under them. Real pointer events on the buttons. */
const L = window.__reed, w = L.w;
const problems = [], notes = [];
const help = document.getElementById('dl-help'); if (help.open) help.close();
document.body.classList.add('has-touch');
w.newGame(4242);
for (const [k, n] of Object.entries({ wood: 80, nails: 60 })) w.give(k, n);
w.S.money = 500;
const c = w.S.camp, cands = [];
for (let z = 3; z < w.H - 3; z++) for (let x = 3; x < w.W - 3; x++) if (w.ground[w.idx(x, z)] === 0 && w.landDist[w.idx(x, z)] <= 1 && w.region[w.idx(x, z)] === 1) cands.push({ x: x + 0.5, z: z + 0.5, d: Math.hypot(x - c.x, z - c.z) });
cands.sort((a, b) => a.d - b.d);
const spot = cands.find((q) => w.fits('dock', q.x, q.z).ok);
const finish = (o) => { o.left = 0.01; for (let i = 0; i < 400 && !o.done; i++) { if (!w.P.cur && !w.P.queue.length) w.act('build', o.id); w.step(0.1); } };
finish(w.place('dock', spot.x, spot.z).thing);
const boat = w.place('boat', 0, 0).thing; finish(boat);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const pads = [...document.querySelectorAll('.rw-oar')];
const shown = () => pads.filter((b) => b.getBoundingClientRect().width > 0).length;
await wait(100);
if (shown()) problems.push('the oars show ashore');
w.act('row', boat.id);
for (let i = 0; i < 400 && !w.P.inBoat; i++) w.step(0.1);
let open = null;
for (let z = 4; z < w.H - 4 && !open; z++) for (let x = 30; x < w.W - 30 && !open; x++) if (w.sdAt(x + 0.5, z + 0.5) > 9) open = { x: x + 0.5, z: z + 0.5 };
Object.assign(w.P, { x: open.x, z: open.z }); Object.assign(w.P.b, { a: 0, vx: 0, vz: 0, w: 0 });
await wait(150);
if (shown() !== 3) problems.push(`${shown()} oar buttons show afloat`);
const hold = async (sel, ms) => {
  const bs = sel.map((s) => document.querySelector('.rw-oar.' + s));
  bs.forEach((b, i) => b.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 20 + i, pointerType: 'touch', bubbles: true })));
  await wait(ms);
  bs.forEach((b, i) => b.dispatchEvent(new PointerEvent('pointerup', { pointerId: 20 + i, pointerType: 'touch', bubbles: true })));
};
const a0 = w.P.b.a;
await hold(['left'], 1600);
const turned = w.P.b.a - a0;
notes.push(`left oar: turned ${turned.toFixed(2)}`);
if (turned > -0.4) problems.push(`the left oar did not bring her round to the left (${turned.toFixed(2)})`);
await wait(1200);
Object.assign(w.P.b, { a: 0, vx: 0, vz: 0, w: 0 });
const x0 = w.P.x;
await hold(['left', 'right'], 2200);
notes.push(`both: ${(w.P.x - x0).toFixed(1)} ahead`);
if (w.P.x - x0 < 4) problems.push(`both oars rowed her only ${(w.P.x - x0).toFixed(1)} ahead`);
await wait(1500);
Object.assign(w.P.b, { a: 0, vx: 0, vz: 0, w: 0 });
const x1 = w.P.x;
await hold(['back'], 2000);
notes.push(`back: ${(w.P.x - x1).toFixed(1)}`);
if (w.P.x - x1 > -1.5) problems.push(`Back did not back her (${(w.P.x - x1).toFixed(1)})`);
await wait(200);
if (pads.some((b) => b.classList.contains('held'))) problems.push('an oar stayed held');
// nothing else under the oars
const boxes = pads.map((b) => b.getBoundingClientRect());
for (const id of ['rw-boatbar', 'dl-needs', 'dl-dock']) {
  const el = document.getElementById(id);
  const r = el.getBoundingClientRect();
  if (!r.width || getComputedStyle(el).display === 'none') continue;
  for (const o of boxes) if (r.left < o.right && r.right > o.left && r.top < o.bottom && r.bottom > o.top) problems.push(`${id} sits under an oar`);
}
return JSON.stringify({ pass: !problems.length, detail: (problems.length ? problems.join(' | ') + ' -- ' : '') + notes.join('; ') + ` (${innerWidth}x${innerHeight})` });
