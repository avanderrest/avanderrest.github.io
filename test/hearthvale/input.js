/* The real controls, not the handle: the Bedroom button and a click on the ground lay the free
   bedroom down; the People tab's Villager button moves two people in and refuses a third; a
   click on a villager opens their card, whose Walk button starts walking; holding W walks
   them; Escape goes back to building. */
const H = window.__hearthvale, w = H.w;
const problems = [];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const canvas = document.getElementById('screen');
w.newGame(777);
H.setTab('homes');
H.setTool(null);
H.look(w.GREEN.x, w.GREEN.z, 40, 0.6, 0.95);
await wait(100);
// screen position of a world point
function screenOf(x, y, z) {
  const r = canvas.getBoundingClientRect();
  const v = H.camera.position.clone();
  v.set(x, y, z).project(H.camera);
  return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height };
}
const fire = (type, p, extra = {}) => canvas.dispatchEvent(new PointerEvent(type, { clientX: p.x, clientY: p.y, pointerId: 1, pointerType: 'mouse', button: 0, buttons: type === 'pointerup' ? 0 : 1, bubbles: true, ...extra }));
const clickAt = (p) => { fire('pointermove', p, { buttons: 0 }); fire('pointerdown', p); fire('pointerup', p); };

// the Bedroom button
const bedBtn = [...document.querySelectorAll('#hv-items .hv-item')].find((b) => b.textContent.includes('Bedroom'));
if (!bedBtn) problems.push('no Bedroom button on the Homes tab');
else bedBtn.click();
if (!H.tool || H.tool.t !== 'bedroom') problems.push('the Bedroom button did not pick the bedroom');
// find a cell near the green where it fits, and click it
let spot = null;
for (let dz = -5; dz <= 5 && !spot; dz++) for (let dx = -5; dx <= 5 && !spot; dx++) {
  const f = w.fits('bedroom', w.GREEN.x + dx, w.GREEN.z + dz, 0);
  if (f.ok && !f.loose) spot = { x: w.GREEN.x + dx, z: w.GREEN.z + dz };
}
clickAt(screenOf((spot.x + 0.5) * 4, 0, (spot.z + 0.5) * 4));
await wait(50);
const bed = w.P.find((p) => p.t === 'bedroom');
if (!bed) problems.push('clicking the ground laid no bedroom');
else if (!bed.built) problems.push('the first bedroom did not stand at once');
// the first bedroom sends you to the People tab
const villagerBtn = [...document.querySelectorAll('#hv-items .hv-item')].find((b) => b.textContent.includes('Villager'));
if (!villagerBtn) problems.push('no Villager button after the first bedroom');
else { villagerBtn.click(); [...document.querySelectorAll('#hv-items .hv-item')].find((b) => b.textContent.includes('Villager')).click(); }
const n2 = w.V.length;
[...document.querySelectorAll('#hv-items .hv-item')].find((b) => b.textContent.includes('Villager'))?.click();
if (n2 !== 2) problems.push(`${n2} people after two clicks on Villager`);
if (w.V.length !== 2) problems.push(`a third person moved into two beds (${w.V.length})`);
// click the first villager to open the card
H.select(null);
H.frame();
const v = w.V[0];
await wait(50);
clickAt(screenOf(v.x, 1.2, v.z));
await wait(50);
const card = document.getElementById('hv-card');
if (card.hidden || !card.textContent.includes(v.name)) problems.push(`clicking ${v.name} did not open their card`);
const walkBtn = document.getElementById('hv-walkas');
if (walkBtn) walkBtn.click(); else problems.push('no Walk as button');
if (H.mode !== 'walk') problems.push('Walk as did not start walking');
// hold W for half a second
const x0 = v.x, z0 = v.z;
window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w', bubbles: true }));
await wait(600);
window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', key: 'w', bubbles: true }));
const moved = Math.hypot(v.x - x0, v.z - z0);
if (moved < 0.5) problems.push(`holding W moved ${v.name} only ${moved.toFixed(2)}`);
window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }));
window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Escape', key: 'Escape', bubbles: true }));
if (H.mode !== 'build') problems.push('Escape did not go back to building');
if (w.S.walker) problems.push('the walker was not released');
return JSON.stringify({ pass: !problems.length, detail: (problems.length ? problems.join(' | ') + ' -- ' : '') + `bedroom at ${spot.x},${spot.z}; ${w.V.length} people; ${v.name} walked ${moved.toFixed(1)} units in 0.6s` });
