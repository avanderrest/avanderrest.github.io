/* The page builds what the sim builds, and walking works from the real keys.

   A 3D scene fails quietly, so: the canvas has a picture on it (many colours); a mouse
   tap places at once, a finger's first tap only shows the ghost and the second places;
   Arch taps cut the walls between rooms; every wall in the sim has bricks on screen;
   build mode cuts most walls down and walk mode stands them up again; holding the real W
   key walks the figure into the castle, and the figure on screen stands where the sim has
   it. */
const R = window.__rooms;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [];
R.sim.load([]);
R.setMode('build');

// a mouse tap places; a finger's first tap only shows the ghost
if (R.sim.pieces.length !== 0) problems.push(`a new castle started with ${R.sim.pieces.length} pieces`);
R.pick('corridor');
R.tapCell(5, 10, true);
if (R.sim.pieces.length !== 1) problems.push(`mouse tap left ${R.sim.pieces.length} pieces`);
R.pick('corner'); R.rotate(); R.rotate();
R.tapCell(5, 9, false);
const afterOne = R.sim.pieces.length;
R.tapCell(5, 9, false);
if (afterOne !== 1 || R.sim.pieces.length !== 2) problems.push(`finger taps: ${afterOne} after one, ${R.sim.pieces.length} after two`);
R.pick('arch'); R.ui.r = 1; R.tapEdge('h', 5, 10, 1, true);  // corridor into the corner
R.pick('hall'); R.ui.r = 0; R.tapCell(3, 9, true);
if (R.sim.pieces.length !== 4) problems.push(`hall did not go down at 3,9: ${R.sim.pieces.map((p) => `${p.t}@${p.x},${p.z}`).join(' ')}`);
R.pick('corridor'); R.ui.r = 0; R.tapCell(3, 8, true);       // the far side of the hall
R.pick('arch'); R.ui.r = 0; R.tapEdge('v', 5, 9, 0, true);   // corner into the hall
R.pick('arch'); R.ui.r = 1; R.tapEdge('h', 3, 9, 1, true);   // hall into the far corridor
if (R.sim.pieces.length !== 7) problems.push(`arch taps left ${R.sim.pieces.length} pieces`);
R.draw();

// a picture, not a blank: the castle, not just the green floor
const gl = R.three.renderer.getContext();
const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(4), colours = new Set();
for (let i = 0; i < 400; i++) {
  gl.readPixels(Math.floor((i % 20 + 0.5) / 20 * w), Math.floor((Math.floor(i / 20) + 0.5) / 20 * h), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  colours.add((px[0] >> 3) + ',' + (px[1] >> 3) + ',' + (px[2] >> 3));
}
if (colours.size < 12) problems.push(`only ${colours.size} colours on the canvas`);

const reach = R.sim.reachable().size;
if (reach !== 7) problems.push(`${reach} cells reachable, wanted 7`);

// Remove works even while an edge tool is selected: click a room, not the old wall ghost.
const canvas = R.three.renderer.domElement, rect = canvas.getBoundingClientRect();
const half = 6 * 4;
const screenAt = (x, z) => {
  const p = R.three.hero.position.clone().set(x - half, 0, z - half).project(R.three.camera);
  return { clientX: rect.left + (p.x + 1) / 2 * rect.width, clientY: rect.top + (1 - p.y) / 2 * rect.height };
};
const at = screenAt((3 + 0.5) * 4, (8 + 0.5) * 4);
const ptr = (type) => canvas.dispatchEvent(new PointerEvent(type, { ...at, bubbles: true, pointerId: 9, pointerType: 'mouse', button: 0 }));
R.pick('arch'); R.setTool('delete'); R.ui.edge = { axis: 'h', gx: 5, gz: 10, r: 1 };
const capture = canvas.setPointerCapture, release = canvas.releasePointerCapture;
canvas.setPointerCapture = () => {};   // OrbitControls cannot capture a synthetic pointer
canvas.releasePointerCapture = () => {};
ptr('pointerdown'); ptr('pointerup');
canvas.setPointerCapture = capture; canvas.releasePointerCapture = release;
if (R.sim.pieces.length !== 6 || R.sim.pieceAt(3, 8) >= 0) problems.push('Remove did not take the room away');
R.setTool('place'); R.pick('corridor'); R.tapCell(3, 8, true);   // put it back for the rest of the test
if (R.sim.pieces.length !== 7 || R.sim.reachable().size !== 7) problems.push('the room did not go back');

// every wall has bricks; build mode cuts all but the back outside walls
const L = R.sim.layout();
const torches = [...R.castle.torches.values()];
if (torches.length < 2) problems.push(`only ${torches.length} wall torches`);
for (const t of torches) {
  const wall = L.edges.find((e) => R.castle.edgeId(e) === t.id);
  if (!wall || wall.kind !== 'wall') problems.push(`a torch is hung on ${wall ? wall.kind : 'nothing'}`);
  const face = wall && (wall.axis === 'v' ? Math.abs(t.x - wall.gx * 4) : Math.abs(t.z - wall.gz * 4));
  if (face != null && Math.abs(face - 0.27) > 0.01) problems.push(`a torch stands ${face.toFixed(2)} off its wall, wanted 0.27`);
  const along = wall && (wall.axis === 'v' ? t.z - wall.gz * 4 : t.x - wall.gx * 4);
  if (along != null && (along < 0.2 || along > 3.8)) problems.push(`a torch is ${along.toFixed(2)} along a 4-unit wall`);
}

// Edge tools follow the nearest wall, never a bare cell left over from the last hover.
R.pick('arch');
R.ui.hover = { x: 5, z: 10 }; R.ui.edge = null; R.setTool('place');
if (R.ghost.visible) problems.push('the arch ghost showed on a cell with no wall');
R.ui.hover = null; R.ui.edge = { axis: 'h', gx: 5, gz: 10, r: 1 }; R.setTool('place');
if (!R.ghost.visible) problems.push('the arch ghost did not show on the wall under the pointer');
R.pick('corridor');
R.draw();
const bricks = R.castle.group.children.reduce((n, m) => n + (m.count || 0), 0);
const upper = R.castle.group.children[1];
const zeroed = () => { let z = 0; const a = upper.instanceMatrix.array; for (let i = 0; i < upper.count; i++) if (a[i * 16] === 0 && a[i * 16 + 5] === 0) z++; return z; };
const cutBuild = zeroed();
if (!(cutBuild > upper.count * 0.4)) problems.push(`build mode hid ${cutBuild} of ${upper.count} upper bricks`);

// walk in, hold W until the figure has clearly moved north (frame rate can vary in a
// headless run, so wait on the walk itself rather than a fixed second)
R.setMode('walk');
const z0 = R.sim.player.z;
dispatchEvent(new KeyboardEvent('keydown', { key: 'w' }));
for (let i = 0; i < 40 && z0 - R.sim.player.z < 2; i++) await wait(100);
dispatchEvent(new KeyboardEvent('keyup', { key: 'w' }));
const z1 = R.sim.player.z;
if (!(z0 - z1 > 2)) problems.push(`W moved the figure ${(z0 - z1).toFixed(2)}`);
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
    `${colours.size} colours; ${R.sim.pieces.length} pieces, ${reach} cells reachable, ${L.edges.length} edges, ${bricks} instances, ${torches.length} torches on walls; upper bricks hidden: build ${cutBuild}/${upper.count}, walk ${cutWalk}, first person ${cutFirst}; W walked ${(z0 - z1).toFixed(2)}`,
});
