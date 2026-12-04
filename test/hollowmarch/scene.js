/* The board is a three.js scene. It must draw the fixed tiles and every building placed, put
   each cell's button over its own tile, and a click on the canvas over a tile must build on
   that tile (the ray picks it), both on open ground and on top of a tall building. A wave
   must put monsters into the scene and take them out again. */
const H = window.__hollowmarch;
const notes = [];
let pass = true;
const check = (name, ok, extra) => { if (!ok) pass = false; notes.push(name + (ok ? ' ok' : ' FAILED') + (extra ? ' (' + extra + ')' : '')); };
const frames = (n) => new Promise((r) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });

H.newGame();
await frames(3);
const canvas = document.querySelector('canvas.board3d');
check('there is a WebGL canvas', !!canvas && canvas.width > 100, canvas ? canvas.width + 'x' + canvas.height : 'none');
let sc = H.scene();
check('the keep and the three gates are in the scene', sc.buildings === 4, JSON.stringify(sc));

// every cell's button over its tile: inside the canvas, rows further back drawn higher
const box = canvas.getBoundingClientRect();
const rs = [...Array(64).keys()].map((i) => H.cellRect(i));
const inside = rs.every((r) => r.x > 0 && r.x < box.width && r.y > 0 && r.y < box.height);
check('every tile is on the canvas', inside);
check('the far row is above the near row', rs[3].y < rs[59].y && rs[3].w < rs[59].w, `far y ${rs[3].y.toFixed(0)} w ${rs[3].w.toFixed(0)}, near y ${rs[59].y.toFixed(0)} w ${rs[59].w.toFixed(0)}`);
check('a near tile is a fair target', rs[59].w > 30, rs[59].w.toFixed(0) + 'px');

// a real click on the canvas: pointerdown and pointerup at the tile's centre
const click = (x, y, type = 'mouse') => {
  for (const t of ['pointerdown', 'pointerup']) canvas.dispatchEvent(new PointerEvent(t, { clientX: box.left + x, clientY: box.top + y, pointerType: type, bubbles: true }));
};
const S = () => H.state();
const pick = 6 * 8 + 6;              // beside the keep, never a road gate
const tool = (t) => document.querySelector('#palette .tool.t-' + t).click();
tool('tower');
click(rs[pick].x, rs[pick].y);
check('a click on a tile builds there', S().grid[pick] === 'tower', String(S().grid[pick]));
await frames(2);
sc = H.scene();
check('and the tower is in the scene', sc.buildings === 5, JSON.stringify(sc));
// click the tower's top: well above its tile's centre, over the tile behind it
const top = H.cellRect(pick);
tool('wall');
const gold = S().gold;
click(top.x, top.y - top.h * 0.6);
check('a click on the tower\'s top picks the tower, not the tile behind', S().grid[pick - 8] !== 'wall' && S().gold === gold, `behind=${S().grid[pick - 8]}, gold ${gold} -> ${S().gold}`);

// a finger: the first tap arms, the second builds
const farm = 2 * 8 + 4;
tool('smithy');
click(rs[farm].x, rs[farm].y, 'touch');
check('a first tap on the canvas only arms the tile', !S().grid[farm] && document.querySelectorAll('.cell')[farm].classList.contains('armed'));
click(rs[farm].x, rs[farm].y, 'touch');
check('a second tap builds', S().grid[farm] === 'smithy', String(S().grid[farm]));

// the view: the wheel zooms towards the pointer, a drag pans, a click still finds its tile
const wheel = (x, y, dy) => canvas.dispatchEvent(new WheelEvent('wheel', { clientX: box.left + x, clientY: box.top + y, deltaY: dy, bubbles: true, cancelable: true }));
const aimAt = 1 * 8 + 2;
S().gold = 500;
const before = H.cellRect(aimAt);
for (let k = 0; k < 6; k++) wheel(before.x, before.y, -120);
await frames(2);
let v = H.view();
const after1 = H.cellRect(aimAt);
check('the wheel zooms in', v.zoom < 0.5 && after1.w > before.w * 1.6, `zoom ${v.zoom.toFixed(2)}, tile ${before.w.toFixed(0)} -> ${after1.w.toFixed(0)}px`);
check('towards the pointer', Math.hypot(after1.x - before.x, after1.y - before.y) < 6, `moved ${Math.hypot(after1.x - before.x, after1.y - before.y).toFixed(1)}px`);
tool('chapel');
click(after1.x, after1.y);
check('a click when zoomed in builds on the tile under it', S().grid[aimAt] === 'chapel', String(S().grid[aimAt]));
// a drag with the wheel held down slides the board under the pointer
const drag = (x0, y0, x1, y1, button) => {
  canvas.dispatchEvent(new PointerEvent('pointerdown', { clientX: box.left + x0, clientY: box.top + y0, button, pointerType: 'mouse', bubbles: true }));
  for (let k = 1; k <= 5; k++) canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: box.left + x0 + (x1 - x0) * k / 5, clientY: box.top + y0 + (y1 - y0) * k / 5, button: -1, pointerType: 'mouse', bubbles: true }));
  canvas.dispatchEvent(new PointerEvent('pointerup', { clientX: box.left + x1, clientY: box.top + y1, button, pointerType: 'mouse', bubbles: true }));
};
const gold2 = S().gold;
const p0 = H.cellRect(aimAt);
drag(p0.x, p0.y, p0.x + 60, p0.y + 40, 1);
await frames(2);
const p1 = H.cellRect(aimAt);
check('a wheel-button drag pans the board with the pointer', Math.abs(p1.x - p0.x - 60) < 8 && Math.abs(p1.y - p0.y - 40) < 8 && S().gold === gold2, `tile moved ${(p1.x - p0.x).toFixed(0)},${(p1.y - p0.y).toFixed(0)} for a 60,40 drag; gold ${gold2} -> ${S().gold}`);
for (let k = 0; k < 20; k++) wheel(box.width / 2, box.height / 2, 120);
await frames(2);
v = H.view();
const home = H.cellRect(aimAt);
check('scrolling all the way out is the whole board again', v.zoom === 1 && v.x === 0 && v.z === 0 && Math.abs(home.x - before.x) < 1, JSON.stringify(v));

// the table: a click on a piece on the tray takes that tool; a piece dragged off the tray and
// let go over a tile is built there; the next wave stands on the shelf beyond the board
const tr = H.thingRect('tool', 'ballista');
check('the ballista piece is on the tray, on the canvas', !!tr && tr.x > 0 && tr.x < box.width && tr.top > 0, tr ? `${tr.x.toFixed(0)},${tr.top.toFixed(0)}` : 'none');
click(tr.x, (tr.y + tr.top) / 2);
check('a click on it takes the ballista', H.tool() === 'ballista', H.tool());
const mage = H.thingRect('tool', 'mage');
const dropAt = 4 * 8 + 4;
const dr = H.cellRect(dropAt);
const goldD = S().gold;
const path = [[mage.x, (mage.y + mage.top) / 2]];
for (let k = 1; k <= 8; k++) path.push([mage.x + (dr.x - mage.x) * k / 8, (mage.y + mage.top) / 2 + (dr.y - (mage.y + mage.top) / 2) * k / 8]);
canvas.dispatchEvent(new PointerEvent('pointerdown', { clientX: box.left + path[0][0], clientY: box.top + path[0][1], pointerType: 'touch', bubbles: true }));
for (const [x, y] of path.slice(1)) canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: box.left + x, clientY: box.top + y, pointerType: 'touch', bubbles: true }));
canvas.dispatchEvent(new PointerEvent('pointerup', { clientX: box.left + dr.x, clientY: box.top + dr.y, pointerType: 'touch', bubbles: true }));
check('a mage tower dragged off the tray onto a tile is built there, even by a finger', S().grid[dropAt] === 'mage' && S().gold === goldD - 60, `${S().grid[dropAt]}, gold ${goldD} -> ${S().gold}`);
const foe = H.thingRect('foe', 'goblin');
check('the next wave\'s goblins stand above the board', !!foe && foe.y < rs[3].y && document.querySelector('#lineup .e-goblin'), foe ? `goblin at y ${foe.y.toFixed(0)}, far row at ${rs[3].y.toFixed(0)}; label "${document.querySelector('#lineup .e-goblin') && document.querySelector('#lineup .e-goblin').textContent}"` : 'none');

// a wave: monsters appear in the scene, and leave it when the wave is over
H.setSpeed(0);
H.startWave();
H.step(4);
await frames(2);
const mid = H.scene();
check('a wave puts monsters in the scene', mid.units > 0 && H.sim() && H.sim().enemies.length > 0, `units ${mid.units}, enemies ${H.sim() ? H.sim().enemies.length : '-'}`);
for (let k = 0; k < 400 && H.running(); k++) H.step(1);
await frames(2);
const after = H.scene();
check('and the wave ends with none left', !H.running() && after.units === 0, `units ${after.units}, running ${H.running()}`);
document.getElementById('overlay').hidden = true;
H.setSpeed(1);
notes.push(`draw calls ${after.calls}, triangles ${after.triangles}`);

return JSON.stringify({ pass, detail: notes.join('; ') });
