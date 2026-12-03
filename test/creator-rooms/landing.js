/* A stair's landing and second flight are the storey above's floor, so they hide with it.
   Standing at the kitchen counter with the stair cell behind, the walk camera sits at
   landing height: with the deck still drawn it filled the whole view. Halfway up the
   flight the deck appears, and reaching the landing must not reveal the storey above it
   just because the flight below is underfoot. */
const R = window.__rooms;
const THREE = await import('three');
const problems = [];
const CELL = 4;

R.sim.load([]);
R.setTime('day');
R.setMode('build');
R.ui.floor = 0;
R.sim.place('kitchen', 5, 5, 0, 0);
R.sim.place('stairs', 5, 6, 0, 0);      // the cell behind the counter
R.setMode('walk');

const stair = R.sim.pieces.find((p) => p.t === 'stairs');
const tops = () => R.castle.parts[0].stairTop;
const shown = (o) => { for (let p = o; p; p = p.parent) if (p.visible === false) return false; return true; };

// Walk up to the counter the way the chef does, facing it, so the camera boom swings
// back over the stairwell.
R.sim.player.x = 5.5 * CELL; R.sim.player.z = 5.5 * CELL;
const spot = R.taskSpot('chef', 'kitchen');
if (!spot) problems.push('the kitchen has no counter to stand at');
const face = spot ? spot.face : [0, -1];
// Stand squarely in front of the counter, a step back from it, facing it. The boom then
// swings back over the stairwell, which is where the deck used to fill the screen.
R.sim.player.x = 5.5 * CELL + face[0] * 0.25;
R.sim.player.z = 5.5 * CELL + face[1] * 0.25;
R.sim.player.level = 0;
R.ui.yaw = Math.atan2(face[0], -face[1]);
R.ui.pitch = -0.18;
R.ui.view = 'third';
R.draw();

if (R.floors[1].visible) problems.push('the storey above showed while standing at the counter');
if (!tops()) problems.push('the stair has no separate upper half to hide');
else if (tops().visible) problems.push('the landing deck was still drawn from downstairs');

// Nothing may sit right in front of the lens: with the deck drawn, the stair filled the
// frame from less than a unit away while the figure stood three units off at the counter.
const cam = R.three.camera.position.clone();
let closest = null;
for (const ny of [-0.2, 0.2, 0.6]) for (const nx of [-0.5, 0, 0.5]) {
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(nx, ny), R.three.camera);
  const hit = ray.intersectObjects(R.floors, true)
    .find((h) => (h.object.isMesh || h.object.isInstancedMesh) && shown(h.object));
  if (hit && (!closest || hit.distance < closest.distance)) closest = hit;
}
if (closest && closest.distance < 1.5)
  problems.push(`geometry ${closest.distance.toFixed(2)} from the camera blocks the view ` +
    `(at height ${closest.point.y.toFixed(2)})`);

// Halfway up the flight the storey above and its half of the stair arrive together.
const { u, w } = R.sim.stairDirs(stair), { foot, turn, top } = R.stair;
const put = (a, b) => { const q = R.sim.stairPoint(stair, a, b); R.sim.player.x = q.x; R.sim.player.z = q.z; };
put(turn, foot);
R.sim.player.level = 0;
R.sim.walk(w[0], w[1], 0.25);
R.draw();
if (!R.floors[1].visible) problems.push('the storey above stayed hidden halfway up the flight');
if (tops() && !tops().visible) problems.push('the upper treads and landing stayed hidden halfway up');

// On the landing the flight below is underfoot, but that is not a climb towards a third
// storey: it must not appear. The deck under the figure stays, of course.
put(turn, top - 0.365);
R.sim.player.level = 1;
R.draw();
if (R.sim.stairRise(R.sim.player.x, R.sim.player.z, 0) < 2.9)
  problems.push('the landing test is not standing over the top of the flight');
if (R.floors[2].visible) problems.push('the storey above the landing appeared from the flight below');
if (tops() && !tops().visible) problems.push('the landing deck vanished under the figure standing on it');

// Back at the foot of the flight it all tucks away again.
put(foot, foot);
R.sim.player.level = 0;
R.draw();
if (R.floors[1].visible || (tops() && tops().visible))
  problems.push('the upper storey and its stair half did not hide again at the foot of the flight');

return JSON.stringify({
  pass: !problems.length,
  detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
    `camera at ${cam.y.toFixed(2)}; counter spot ${spot ? spot.kind : 'none'}; ` +
    `upper half ${tops() ? tops().count : 0} boxes, visible ${tops() && tops().visible}`,
});
