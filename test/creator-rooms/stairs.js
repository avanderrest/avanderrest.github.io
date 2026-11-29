/* A stair is a room you can walk into and climb: four narrow treads go up one side, the
   next four carry on from the corner to the landing, and the figure/camera follow them.
   There is no separate corner platform to shimmer through the treads. Walking beside them
   stays on the ground, and walking off the top hands over to the landing. The Up/Down
   buttons belong to the build toolbar and select the storey being built; walk mode keeps
   PageUp/PageDown for the figure. */
const R = window.__rooms;
const problems = [];
const $ = (id) => document.getElementById(id);
const CELL = 4;

if (!document.querySelector('.lr-piece[data-piece="stairs"]')) problems.push('stairs has no strip button');
R.sim.load([]);
R.setTime('day');
R.setMode('build');
R.pick('corridor'); R.tapCell(5, 10, true);
R.pick('stairs'); R.tapCell(6, 10, true);
if (!R.sim.pieces.some((p) => p.t === 'stairs' && p.x === 6 && p.z === 10))
  problems.push(`the stair did not go down: ${R.sim.pieces.map((p) => p.t).join(',')}`);
R.pick('arch'); R.ui.r = 0; R.tapEdge('v', 6, 10, 0, true);
R.draw();
const stair = R.sim.pieces.find((p) => p.t === 'stairs');
if (R.sim.pieceTurn(stair) === (stair.r & 3))
  problems.push(`the stair did not turn away from the new Arch: ${stair.r}`);

const up = $('btn-up'), down = $('btn-down');
if (up.hidden || down.hidden) problems.push('Up/Down were hidden in build mode');
if (up.disabled || !down.disabled) problems.push('build floor buttons did not enable for the stair');
if (R.upper.group.visible) problems.push('the upper storey showed while building downstairs');
const camY = R.three.camera.position.y, targetY = R.three.controls.target.y;
up.click(); R.draw();
if (R.ui.floor !== 1) problems.push('Up did not switch the build view to the landing');
if (R.three.camera.position.y <= camY + 3 || R.three.controls.target.y <= targetY + 3)
  problems.push(`the build camera did not rise to the landing: ${R.three.camera.position.y}`);
if (!up.disabled || down.disabled) problems.push('the build buttons did not swap on the landing');
if (!R.upper.group.visible) problems.push('the upper storey vanished while building upstairs');
down.click(); R.draw();
if (R.ui.floor !== 0 || Math.abs(R.three.camera.position.y - camY) > 0.01)
  problems.push('Down did not bring the build view back to the ground floor');
if (R.upper.group.visible) problems.push('the upper storey stayed visible back on the ground floor');

R.setMode('walk'); R.draw();
if (R.upper.group.visible) problems.push('the upper storey showed from the ground floor in walk mode');
if (!up.hidden || !down.hidden) problems.push('Up/Down stayed visible in walk mode');
const heights = R.models.stairTreadHeights();
if (heights.length !== 8 || !heights.every((h, i) => i === 0 || h > heights[i - 1]))
  problems.push(`the treads do not climb in order: ${heights.join(',')}`);
if (!(heights[3] <= 1.5 && heights[4] > 1.5 && Math.abs(heights[7] - 3) < 0.001))
  problems.push(`the second flight did not carry on upwards: ${heights.join(',')}`);
const treads = R.models.stairTreads();
const corner = treads.filter((t) => Math.abs(t.a - R.stair.turn) < 1e-6 && Math.abs(t.b - R.stair.foot) < 1e-6);
if (corner.length !== 1 || !corner[0].corner || Math.abs(corner[0].height - heights[4]) > 1e-6)
  problems.push(`the stair corner has ${corner.length} treads, wanted one square corner piece`);

// Walk in the flight's own coordinates so the climb is checked whichever way it faces.
const { u, w } = R.sim.stairDirs(stair), { foot, turn, top } = R.stair;
const put = (a, b) => { const q = R.sim.stairPoint(stair, a, b); R.sim.player.x = q.x; R.sim.player.z = q.z; };
const upLeg = (d, seconds) => R.sim.walk(u[0] * d, u[1] * d, seconds);
const across = (d, seconds) => R.sim.walk(w[0] * d, w[1] * d, seconds);
R.sim.player.level = 0;
put(foot, foot); R.draw();
const bottomY = R.three.hero.position.y;
upLeg(1, 0.25); R.draw();
const firstY = R.three.hero.position.y;
if (!(firstY > bottomY + 0.2))
  problems.push(`walking up the first leg did not lift the figure: ${bottomY.toFixed(2)} -> ${firstY.toFixed(2)}`);

put(turn, foot); R.draw();
const cornerY = R.three.hero.position.y;
across(1, 0.25); R.draw();
const topY = R.three.hero.position.y;
if (!(topY > cornerY + 0.5))
  problems.push(`walking round the corner did not climb the second leg: ${cornerY.toFixed(2)} -> ${topY.toFixed(2)}`);
if (!R.upper.group.visible) problems.push('the upstairs rooms stayed hidden halfway up the stairs');

// Walking on past the very last tread must put the figure on the landing, not back on
// the plate. The camera and hero jump by only the small landing clearance.
put(turn, foot); R.draw();
across(1, 0.6); R.draw();
if (R.sim.player.level !== 1) problems.push('walking off the last tread did not hand over to the landing');
if (!(R.three.hero.position.y > 3)) problems.push(`the top of the stairs dropped the figure to y=${R.three.hero.position.y}`);
R.sim.goDown(); R.draw();

put(0, 0); R.draw();
if (R.sim.stairRise() !== 0 || R.three.hero.position.y - R.models.FLOOR_T > 0.01)
  problems.push('walking in the stair gap lifted the figure');
if (R.upper.group.visible) problems.push('the upstairs rooms came back while standing in the stair gap');

put(foot, 0); R.draw();
dispatchEvent(new KeyboardEvent('keydown', { key: 'PageUp' })); R.draw();
if (R.sim.player.level !== 1) problems.push('PageUp did not climb');
if (!(R.three.hero.position.y > 3)) problems.push(`the figure stayed below the landing at y=${R.three.hero.position.y}`);
if (!(R.three.camera.position.y > 4)) problems.push(`the walk camera did not rise: ${R.three.camera.position.y}`);
R.toggleView(); R.draw();
if (!(R.three.camera.position.y > 4.4)) problems.push('first person did not use the landing eye height');
R.toggleView();
dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown' })); R.draw();
if (R.sim.player.level !== 0) problems.push('PageDown did not descend');
const expected = R.models.FLOOR_T + R.sim.stairRise();
if (Math.abs(R.three.hero.position.y - expected) > 0.02)
  problems.push(`the figure did not return to the tread height: ${R.three.hero.position.y} vs ${expected}`);

// The reverse trip is automatic: walking back onto the upper treads hands the figure
// downstairs instead of leaving it stranded on the second floor.
put(turn, top);
R.sim.goUp(); R.draw();
across(-1, 0.25); R.draw();
if (R.sim.player.level !== 0 || !(R.sim.stairRise() > 0 && R.sim.stairRise() < 3))
  problems.push(`walking back down did not hand over to the stairs: ${R.sim.text()}`);

put(0, 0); R.sim.player.x = 5.5 * CELL; R.draw();
dispatchEvent(new KeyboardEvent('keydown', { key: 'PageUp' })); R.draw();
if (R.sim.player.level !== 0) problems.push('PageUp worked away from the stair');

return JSON.stringify({
  pass: !problems.length,
  detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
    `walked ${bottomY.toFixed(2)} -> ${topY.toFixed(2)}; build floor ${R.ui.floor}; ${R.sim.pieces.length} pieces`,
});
