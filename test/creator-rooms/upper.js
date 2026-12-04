/* The Up button really builds on the second storey. It raises both the build camera and
   the pointer plane, so a tap lands on the upper cell under the mouse; rooms there need a
   room below them, and they render in a separate group lifted by one storey. Walking up
   the stair hands the figure into those upstairs rooms, and the buttons stay usable even
   if the stair is later taken away. */
const R = window.__rooms;
const problems = [];
const CELL = 4, HALF = 6 * CELL, U = R.stair.upper;
const $ = (id) => document.getElementById(id);

R.sim.load([]);
R.setMode('build');
R.pick('corridor'); R.tapCell(5, 10, true);
R.pick('stairs'); R.tapCell(6, 10, true);
R.pick('corner'); R.ui.r = 2; R.tapCell(5, 9, true);
R.draw();

const up = $('btn-up'), down = $('btn-down');
if (up.hidden || down.hidden || up.disabled || !down.disabled)
  problems.push('the build floor buttons did not enable for the stair');
if (R.upper.group.visible) problems.push('the second storey showed while building downstairs');
const camY = R.three.camera.position.y;
up.click(); R.draw();
if (!R.upper.group.visible) problems.push('the second storey vanished while building upstairs');
if (R.ui.floor !== 1 || R.three.camera.position.y <= camY + 3)
  problems.push(`Up did not raise the build view: floor ${R.ui.floor}, y ${R.three.camera.position.y}`);
if (!up.disabled || down.disabled) problems.push('the build buttons did not swap upstairs');

// The pointer aims at the selected storey, not always at the plate. Projecting an upper
// cell back through the camera must find that cell while building upstairs, and something
// else while building downstairs.
const canvas = R.three.renderer.domElement, rect = canvas.getBoundingClientRect();
const pointerAt = (x, z, y = U) => {
  const p = R.three.hero.position.clone().set(x - HALF, y, z - HALF).project(R.three.camera);
  return { clientX: rect.left + (p.x + 1) / 2 * rect.width, clientY: rect.top + (1 - p.y) / 2 * rect.height };
};
const upperPointer = pointerAt(5.5 * CELL, 10.5 * CELL);
const hitUp = R.cellUnder(upperPointer);
if (!hitUp || hitUp.x !== 5 || hitUp.z !== 10)
  problems.push(`the upper pointer plane missed its cell: ${JSON.stringify(hitUp)}`);
R.ui.floor = 0;
const hitDown = R.cellUnder(upperPointer);
R.ui.floor = 1;
if (hitDown && hitDown.x === 5 && hitDown.z === 10)
  problems.push('the pointer plane stayed on the upper storey after going back down');

R.pick('corridor');
R.ui.hover = { x: 5, z: 10 };
R.setTool('place');
const ghostY = R.ghost.position.y;
if (Math.abs(ghostY - U) > 0.01)
  problems.push(`the room ghost stayed downstairs at y=${ghostY}`);
const before = R.sim.pieces.length;
R.tapCell(0, 0, true);
if (R.sim.pieces.length !== before)
  problems.push('a room was allowed upstairs with no room below');
R.tapCell(5, 10, true);
R.pick('corridor'); R.tapCell(5, 9, true);
const sealedLanding = R.sim.layout(1).edges.find((e) => e.axis === 'v' && e.gx === 6 && e.gz === 10);
if (!sealedLanding || sealedLanding.kind !== 'wall' || sealedLanding.virtual)
  problems.push('the landing opened into the upper room without an Arch');
R.pick('arch'); R.ui.r = 1; R.tapEdge('h', 5, 10, 1, true);
R.pick('arch'); R.ui.r = 0; R.tapEdge('v', 6, 10, 0, true);
const upstairs = R.sim.pieces.filter((p) => p.y === 1);
if (upstairs.length !== 4 || R.sim.edgeAt('h', 5, 10, 1) < 0 || R.sim.edgeAt('v', 6, 10, 1) < 0)
  problems.push(`the upper rooms and their arches did not go down: ${R.sim.pieces.map((p) => `${p.t}@${p.x},${p.z}y${p.y}`).join(' ')}`);
const upperEdges = R.sim.layout(1).edges;
const landingDoor = upperEdges.find((e) => e.axis === 'v' && e.gx === 6 && e.gz === 10);
const landingWall = upperEdges.find((e) => e.axis === 'v' && e.gx === 7 && e.gz === 10);
if (!landingDoor || landingDoor.kind !== 'door' || landingDoor.virtual ||
    !landingWall || landingWall.kind !== 'wall' || landingWall.virtual)
  problems.push('the Arch did not open the walled landing into the upper corridor');
R.pick('arch');
const wall = R.edgeUnder(pointerAt(5.5 * CELL, 10 * CELL));
if (!wall || wall.axis !== 'h' || wall.gx !== 5 || wall.gz !== 10)
  problems.push(`the upper wall was not under the pointer: ${JSON.stringify(wall)}`);

R.draw();
const high = R.upper && R.upper.group.children[1];
if (!R.upper || Math.abs(R.upper.group.position.y - U) > 0.01 || !high || !high.count)
  problems.push('the upper storey did not render as its own lifted group');
const hidden = () => {
  if (!high) return 0;
  let n = 0;
  const a = high.instanceMatrix.array;
  for (let i = 0; i < high.count; i++) if (a[i * 16] === 0 && a[i * 16 + 5] === 0) n++;
  return n;
};
const cutBuild = hidden();
if (!(cutBuild > high.count * 0.4))
  problems.push(`the upper cutaway hid only ${cutBuild} of ${high.count} upper bricks`);

R.setMode('walk'); R.draw();
R.sim.player.level = 0;             // an earlier case may have left the figure upstairs
if (R.upper.group.visible) problems.push('the second storey was visible from the ground floor');
R.sim.player.x = 6.5 * CELL; R.sim.player.z = 10.5 * CELL;
if (!R.sim.goUp()) problems.push('the stair did not hand the figure to the upper floor');
R.draw();
if (!R.upper.group.visible) problems.push('the second storey was hidden after climbing');
R.sim.walk(-1, 0, 0.5); R.draw();
if (R.sim.player.level !== 1 || R.sim.player.x >= 6 * CELL || R.three.hero.position.y <= U)
  problems.push(`walking off the landing did not enter the upper room: ${R.sim.text()}`);
R.sim.player.x = 5.5 * CELL;
R.sim.walk(0, -1, 0.5); R.draw();
if (R.sim.player.level !== 1 || R.sim.player.z >= 10 * CELL)
  problems.push(`the upstairs arch did not open: ${R.sim.text()}`);
if (hidden() >= cutBuild) problems.push('the upper cutaway never stood back up in walk mode');

R.setMode('build'); R.draw();
R.sim.removeAt(6, 10, 0); R.draw();
if (up.hidden || down.hidden || down.disabled)
  problems.push('the floor buttons vanished while an upper room was still there');
down.click(); R.draw();
if (R.ui.floor !== 0 || up.disabled)
  problems.push('could not view the ground floor after the stair was taken away');

return JSON.stringify({
  pass: !problems.length,
  detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
    `${upstairs.length} upper pieces, ghost y=${ghostY.toFixed(2)}, pointer ${hitUp && hitUp.x},${hitUp && hitUp.z}, upper bricks ${cutBuild}/${high ? high.count : 0} cut in build mode`,
});
