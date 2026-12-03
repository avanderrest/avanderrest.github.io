/* The shop window is a Store-tab wall tool: a wide, low glazed pane for a wall that has the
   shop behind it. It shows only on the Store tab, closes the wall like Window, refuses a wall
   with no shop, comes away with the shop, and the scene draws it. */
const R = window.__rooms;
const problems = [];
R.sim.load([]);
R.setMode('build');
R.setTool('place');

const button = () => document.querySelector('.lr-piece[data-piece="shop_window"]');
document.querySelector('.lr-tab[data-tab="castle"]').click();
if (!button() || !button().hidden) problems.push('the Shop window shows on the Castle tab');
document.querySelector('.lr-tab[data-tab="home"]').click();
if (!button().hidden) problems.push('the Shop window shows on the Home tab');
document.querySelector('.lr-tab[data-tab="store"]').click();
if (!button() || button().hidden) problems.push('the Store tab has no Shop window button');

R.pick('shop'); R.tapCell(4, 4, true);          // cells 4,4 and 5,4
R.pick('storage'); R.tapCell(4, 5, true);        // the stock room next door, wanted for the pane
R.pick('shop_window'); R.ui.r = 1; R.tapEdge('h', 4, 5, 1, true);
const wall = () => R.sim.layout().edges.find((e) => e.axis === 'h' && e.gx === 4 && e.gz === 5);
if (!wall() || wall().kind !== 'window') problems.push(`the shop window left a ${wall() && wall().kind} wall`);
else if (!wall().shopWindow) problems.push('the wall does not read as a shopfront');
if (R.sim.reachable().size !== 2) problems.push(`the shop window opened the wall: ${R.sim.reachable().size} cells reachable`);

// it wants a shop: a plain room's wall refuses it, and says why
R.pick('corridor'); R.tapCell(8, 8, true);
const noShop = R.sim.fits('shop_window', 8, 8, 1, 0);
if (noShop.ok) problems.push('a shop window fitted a wall with no shop');
else if (!/shop/.test(noShop.why)) problems.push(`the refusal did not name the shop: ${noShop.why}`);

// a picture of it, not an error in the scene
R.draw();
const gl = R.three.renderer.getContext();
const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(4), colours = new Set();
for (let i = 0; i < 400; i++) {
  gl.readPixels(Math.floor((i % 20 + 0.5) / 20 * w), Math.floor((Math.floor(i / 20) + 0.5) / 20 * h),
    1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  colours.add((px[0] >> 3) + ',' + (px[1] >> 3) + ',' + (px[2] >> 3));
}
if (colours.size < 8) problems.push(`only ${colours.size} colours with a shopfront on the plate`);

// taking the shop away takes its window with it, and leaves the stock room alone
R.sim.removeAt(4, 4, 0);
if (R.sim.pieces.some((p) => p.t === 'shop_window')) problems.push('the shop window outlived its shop');
if (!R.sim.pieces.some((p) => p.t === 'storage')) problems.push('removing the shop took the stock room with it');

return JSON.stringify({
  pass: !problems.length,
  detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
    `${R.sim.pieces.length} pieces left; wall ${wall() ? wall().kind : 'gone'}, ${colours.size} colours`,
});
