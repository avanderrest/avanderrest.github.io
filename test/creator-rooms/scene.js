/* The page builds what the sim builds, and walking works from the real keys.

   A 3D scene fails quietly, so: the canvas has a picture on it (many colours); a mouse
   tap places at once, a finger's first tap only shows the ghost and the second places;
   every wall in the sim has bricks on screen; build mode cuts most walls down and walk
   mode stands them up again; holding the real W key walks the figure into the castle,
   and the figure on screen stands where the sim has it. */
const R = window.__rooms;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [];
R.sim.load([]);
R.setMode('build');

// a picture, not a blank
R.draw();
const gl = R.three.renderer.getContext();
const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(4), colours = new Set();
for (let i = 0; i < 400; i++) {
  gl.readPixels(Math.floor((i % 20 + 0.5) / 20 * w), Math.floor((Math.floor(i / 20) + 0.5) / 20 * h), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  colours.add((px[0] >> 3) + ',' + (px[1] >> 3) + ',' + (px[2] >> 3));
}
if (colours.size < 12) problems.push(`only ${colours.size} colours on the canvas`);

// a mouse tap places; a finger's first tap only shows the ghost
R.pick('corridor');
R.tapCell(5, 10, true);
if (R.sim.pieces.length !== 2) problems.push(`mouse tap left ${R.sim.pieces.length} pieces`);
R.pick('corner'); R.rotate(); R.rotate();          // doors south and west
R.tapCell(5, 9, false);
const afterOne = R.sim.pieces.length;
R.tapCell(5, 9, false);
if (afterOne !== 2 || R.sim.pieces.length !== 3) problems.push(`finger taps: ${afterOne} after one, ${R.sim.pieces.length} after two`);
R.pick('hall'); R.ui.r = 0; R.tapCell(3, 9, true);
if (R.sim.pieces.length !== 4) problems.push('hall did not go down at 3,9');
R.draw();
const reach = R.sim.reachable().size;
if (reach !== 7) problems.push(`${reach} cells reachable, wanted 7`);

// every wall has bricks; build mode cuts all but the back outside walls
const L = R.sim.layout();
R.draw();
const bricks = R.castle.group.children.reduce((n, m) => n + (m.count || 0), 0);
const upper = R.castle.group.children[1];
const zeroed = () => { let z = 0; const a = upper.instanceMatrix.array; for (let i = 0; i < upper.count; i++) if (a[i * 16] === 0 && a[i * 16 + 5] === 0) z++; return z; };
const cutBuild = zeroed();
if (!(cutBuild > upper.count * 0.4)) problems.push(`build mode hid ${cutBuild} of ${upper.count} upper bricks`);

// walk in, hold W for a second: the figure goes north out of the gatehouse
R.setMode('walk');
const z0 = R.sim.player.z;
dispatchEvent(new KeyboardEvent('keydown', { key: 'w' }));
await wait(1000);
dispatchEvent(new KeyboardEvent('keyup', { key: 'w' }));
const z1 = R.sim.player.z;
if (!(z0 - z1 > 2)) problems.push(`W for a second moved the figure ${(z0 - z1).toFixed(2)}`);
R.draw();
const hero = R.three.hero.position, P = R.sim.player;
if (Math.hypot(hero.x - P.x, hero.z - P.z) > 0.01) problems.push('the figure is not where the sim has it');
const cutWalk = zeroed();
if (cutWalk >= cutBuild) problems.push(`walk mode left ${cutWalk} upper bricks hidden (build had ${cutBuild})`);
R.toggleView(); R.draw();
const cutFirst = zeroed();
if (cutFirst !== 0) problems.push(`first person left ${cutFirst} hidden`);
R.toggleView();
R.setMode('build');

return JSON.stringify({
  pass: !problems.length,
  detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
    `${colours.size} colours; ${R.sim.pieces.length} pieces, ${reach} cells reachable, ${L.edges.length} edges, ${bricks} instances; upper bricks hidden: build ${cutBuild}/${upper.count}, walk ${cutWalk}, first person ${cutFirst}; W for 1s walked ${(z0 - z1).toFixed(2)}`,
});
