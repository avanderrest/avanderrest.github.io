/* The new rooms are on the strip, placeable, and drawn without upsetting the scene. */
const R = window.__rooms;
const problems = [];
R.sim.load([]);
R.setMode('build');

const rooms = [
  ['dormitory', 1, 1],
  ['barracks', 7, 1],
  ['throne_room', 1, 5],
  ['kitchen', 7, 5],
  ['library', 1, 3],
  ['armoury', 7, 3],
  ['home_bedroom', 1, 8],
  ['home_kitchen', 4, 8],
  ['home_dining', 7, 8],
  ['shop', 1, 10],
  ['storage', 4, 10],
];
for (const [t] of rooms) {
  const button = document.querySelector(`.lr-piece[data-piece="${t}"]`);
  if (!button) problems.push(`${t} has no button on the strip`);
}
for (const [t, x, z] of rooms) {
  R.pick(t); R.tapCell(x, z, true);
  const p = R.sim.pieces.find((q) => q.t === t && q.x === x && q.z === z);
  if (!p) problems.push(`${t} did not go down at ${x},${z}`);
}
R.draw();
if (R.sim.pieces.length !== rooms.length)
  problems.push(`placed ${R.sim.pieces.length} rooms, wanted ${rooms.length}`);
const gl = R.three.renderer.getContext();
const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(4), colours = new Set();
for (let i = 0; i < 400; i++) {
  gl.readPixels(Math.floor((i % 20 + 0.5) / 20 * w), Math.floor((Math.floor(i / 20) + 0.5) / 20 * h),
    1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  colours.add((px[0] >> 3) + ',' + (px[1] >> 3) + ',' + (px[2] >> 3));
}
if (colours.size < 8) problems.push(`only ${colours.size} colours after furnishing the new rooms`);

return JSON.stringify({
  pass: !problems.length,
  detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
    `${rooms.length} rooms on the strip and on the plate; ${colours.size} colours on screen`,
});
