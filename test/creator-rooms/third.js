/* The build buttons keep climbing: a stair on the second storey reaches a third, the camera
   and pointer follow each storey, the storeys below stay in view with their walls up, and a
   fourth flight is refused. The third-floor room and its Arch survive a save and a link. */
const R = window.__rooms;
const problems = [];
const CELL = 4, HALF = 6 * CELL, U = R.stair.upper;
const $ = (id) => document.getElementById(id);

R.sim.load([]);
R.setTime('day');
R.setMode('build');
R.draw();
if (!R.floors || R.floors.length !== R.stair.floors)
  problems.push(`the view built ${R.floors && R.floors.length} floors, wanted ${R.stair.floors}`);
const up = $('btn-up'), down = $('btn-down');

R.pick('corridor'); R.tapCell(5, 10, true);
R.pick('stairs'); R.tapCell(6, 10, true);
R.draw();
if (up.disabled || !down.disabled) problems.push('no second storey after the ground stair');
const cam0 = R.three.camera.position.y;
up.click(); R.draw();
if (R.ui.floor !== 1 || R.three.camera.position.y <= cam0 + U * 0.9)
  problems.push(`Up did not raise the camera to storey two: ${R.three.camera.position.y}`);
R.pick('corridor'); R.tapCell(5, 10, true);
R.pick('stairs'); R.tapCell(6, 10, true);
R.draw();
if (up.disabled) problems.push('the second stair did not make a third storey');
const cam1 = R.three.camera.position.y;
up.click(); R.draw();
if (R.ui.floor !== 2 || R.three.camera.position.y <= cam1 + U * 0.9)
  problems.push(`Up did not raise the camera to storey three: ${R.three.camera.position.y}`);
if (!R.floors[2].visible || !R.floors[0].visible || !R.floors[1].visible)
  problems.push('build mode did not show the third storey over the ones below it');
const hiddenHigh = (f) => {
  const mesh = R.floors[f].children[1], m = mesh.instanceMatrix.array;
  let n = 0;
  for (let i = 0; i < mesh.count; i++) if (m[i * 16] === 0 && m[i * 16 + 5] === 0) n++;
  return n;
};
const hiddenBelow = hiddenHigh(0) + hiddenHigh(1);
if (hiddenBelow > 0) problems.push(`the storeys below were cut away: ${hiddenBelow} upper bricks hidden`);
if (!(hiddenHigh(2) > 0)) problems.push('the working storey was not cut away for building');

R.pick('corridor');
R.ui.hover = { x: 5, z: 10 }; R.ui.edge = null; R.setTool('place');
if (Math.abs(R.ghost.position.y - 2 * U) > 0.01)
  problems.push(`the third-storey ghost stayed low: ${R.ghost.position.y}`);
const canvas = R.three.renderer.domElement, rect = canvas.getBoundingClientRect();
const p = R.three.hero.position.clone().set(5.5 * CELL - HALF, 2 * U, 10.5 * CELL - HALF).project(R.three.camera);
const under = R.cellUnder({ clientX: rect.left + (p.x + 1) / 2 * rect.width, clientY: rect.top + (1 - p.y) / 2 * rect.height });
if (!under || under.x !== 5 || under.z !== 10)
  problems.push(`the pointer plane missed the third storey: ${JSON.stringify(under)}`);
R.tapCell(5, 10, true);
if (!R.sim.pieces.some((q) => q.t === 'corridor' && q.y === 2 && q.x === 5 && q.z === 10))
  problems.push('the third-storey room was not placed');
R.pick('arch'); R.ui.r = 0; R.tapEdge('v', 6, 10, 0, true);
if (R.sim.edgeAt('v', 6, 10, 2) < 0) problems.push('the third-storey landing stayed sealed');
const top = R.sim.fits('stairs', 6, 10, 0, 2);
if (top.ok || top.why !== 'the stairs already reach the top')
  problems.push('a fourth flight was allowed above the third storey');

// Walk mode keeps the storeys under the figure as solid context; only its own walls are
// cut between the camera and the figure.
R.setMode('walk');
R.sim.player.x = 5.5 * CELL; R.sim.player.z = 10.5 * CELL; R.sim.player.level = 2;
R.draw();
if (!R.floors.every((g) => g.visible))
  problems.push('the storeys below the figure were not drawn in walk mode');
const hiddenWalk = hiddenHigh(0) + hiddenHigh(1);
if (hiddenWalk > 0) problems.push(`walk mode cut the storeys below: ${hiddenWalk} upper bricks hidden`);
R.setMode('build'); R.draw();

R.saveNow();
const saved = JSON.parse(localStorage.getItem('creator-rooms-save-v1'));
if (!saved || !saved.pieces.some((q) => q.y === 2))
  problems.push('the save lost the third storey');
const link = R.sim.link();
R.sim.load([]); R.sim.load({ pieces: saved.pieces, npcs: saved.npcs, found: saved.found });
if (!R.sim.pieces.some((q) => q.y === 2) || R.sim.link() !== link)
  problems.push(`the saved castle did not reload from three storeys: \"${link}\"`);

down.click(); down.click(); R.draw();
if (R.ui.floor !== 0 || !down.disabled || up.disabled)
  problems.push('Down did not walk back through both storeys to the plate');
if (R.floors[1].visible || R.floors[2].visible)
  problems.push('the upper storeys stayed visible back on the ground floor');

return JSON.stringify({
  pass: !problems.length,
  detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
    `${R.floors.length} storeys, camera ${cam0.toFixed(1)} -> ${cam1.toFixed(1)} -> ${R.three.camera.position.y.toFixed(1)}, link \"${link}\"`,
});
