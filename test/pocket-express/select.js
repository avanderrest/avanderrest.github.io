/* Picking things on the table, and the ghosts that follow the pointer.

   Through the page: with the Building tool, moving the pointer over grass shows a ghost of
   the cottage under it. With no tool, clicking a placed cottage selects it and shows its
   buttons; Rotate turns it a quarter, Move lifts it so a ghost follows the pointer and a
   click puts it down there, Delete takes it away. Clicking the train offers Couple and
   Uncouple, not Move or Delete. And the couplings between vehicles stay short all the way
   round a lap: a bar is drawn from one vehicle's end to the next one's, even on the curves. */
const T = window.__train;
const { THREE, camera, controls } = T.three;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [], notes = [], check = (ok, message) => { if (!ok) problems.push(message); };
const canvas = document.getElementById('screen');
const bar = document.getElementById('tt-select');
const button = (act) => bar.querySelector(`[data-act="${act}"]`);

function screenPoint(x, y, z) {
  T.draw();
  const ndc = new THREE.Vector3(x, y, z).project(camera);
  const rect = canvas.getBoundingClientRect();
  return { x: rect.left + (ndc.x + 1) * rect.width / 2, y: rect.top + (1 - ndc.y) * rect.height / 2 };
}
const fire = (type, target, p) => target.dispatchEvent(new PointerEvent(type, {
  bubbles: true, cancelable: true, pointerId: 3, pointerType: 'mouse', button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: p.x, clientY: p.y,
}));
// (the orbit controls are off for a synthetic click: they would try to capture a pointer that
// does not exist)
const clickAt = (x, y, z) => {
  const p = screenPoint(x, y, z), was = controls.enabled;
  controls.enabled = false;
  fire('pointerdown', canvas, p); fire('pointerup', canvas, p);
  controls.enabled = was;
};
const hover = (x, y, z) => fire('pointermove', window, screenPoint(x, y, z));
function lookAt(x, z) {
  controls.enableDamping = false;
  controls.target.set(x, 0.6, z);
  camera.position.set(x + 0.01, 45, z + 0.01);
  controls.update();
}

try {
  T.build(77);
  T.setView('table');
  const sim = T.sim;
  // somewhere clear for a cottage
  let spot = null;
  for (let x = -12; x <= 12 && !spot; x += 2) for (let z = -12; z <= 12 && !spot; z += 2) {
    if (!sim.sceneryPreviewAt('cottage', x, z).blocked) spot = { x, z };
  }
  if (!spot) return JSON.stringify({ pass: false, detail: 'no clear grass for a cottage' });
  lookAt(spot.x, spot.z);

  // the Building tool's ghost follows the pointer
  T.setBuildTool('building');
  T.chosen.building = 'cottage';
  hover(spot.x, 0, spot.z);
  check(!!T.ghost && Math.hypot(T.ghost.position.x - spot.x, T.ghost.position.z - spot.z) < 1.5, 'no cottage ghost under the pointer');
  clickAt(spot.x, 0, spot.z);
  const cottage = sim.layout.scenery.find((s) => s.kind === 'cottage');
  check(!!cottage, 'clicking did not build the cottage');
  check(T.selected && T.selected.ref === cottage && !bar.hidden, 'the new cottage was not selected');
  T.setBuildTool(null);
  T.select(null);

  // no tool: click it to select it
  clickAt(cottage.x, 0.5, cottage.z);
  check(T.selected && T.selected.ref === cottage && !bar.hidden && !button('move').hidden && !button('rotate').hidden && button('couple').hidden,
    `clicking the cottage selected ${T.selected && T.selected.type}`);
  const rot = cottage.rot;
  button('rotate').click();
  check(cottage.rot !== rot, 'Rotate did not turn the cottage');

  // Move: a ghost follows, and a click puts it down
  button('move').click();
  check(!!T.moving, 'Move did not lift the cottage');
  let to = null;
  for (let dx = 4; dx <= 12 && !to; dx += 2) for (const [sx, sz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const x = cottage.x + sx * dx, z = cottage.z + sz * dx;
    if (!to && sim.moveTo(T.selected, x, z, false).ok) to = { x, z };
  }
  if (to) {
    hover(to.x, 0, to.z);
    check(!!T.ghost, 'no ghost while moving');
    const p = screenPoint(to.x, 0, to.z);
    fire('pointerdown', canvas, p);
    check(!T.moving && Math.hypot(cottage.x - to.x, cottage.z - to.z) < 1.5, `the cottage is at (${cottage.x}, ${cottage.z}), not (${to.x}, ${to.z})`);
  } else problems.push('nowhere to move the cottage to');
  T.select({ type: 'scenery', ref: cottage });
  button('delete').click();
  check(!sim.layout.scenery.includes(cottage) && bar.hidden, 'Delete did not take the cottage away');
  notes.push('cottage ghost, built, selected, turned, moved, deleted');

  // the train offers Couple and Uncouple
  const loco = sim.cars()[0];
  lookAt(loco.x, loco.z);
  clickAt(loco.x, 1.2, loco.z);
  check(T.selected && T.selected.type === 'train' && !button('couple').hidden && !button('uncouple').hidden
    && button('move').hidden && button('delete').hidden, `clicking the engine selected ${T.selected && T.selected.type}`);
  T.select(null);

  // the couplings stay short all the way round
  T.setThrottle(1);
  let worst = 0;
  for (let i = 0; i < 60; i++) {
    await wait(100);
    T.draw();
    const bars = [];
    T.three.scene.traverse((o) => { if (o.isMesh && o.geometry.parameters && o.geometry.parameters.depth === 0.16 && o.geometry.parameters.height === 0.09) bars.push(o); });
    for (const b of bars) worst = Math.max(worst, b.scale.x - 0.5);
  }
  T.setThrottle(0); T.brake(true); await wait(900); T.brake(false);
  check(worst > 0 && worst < 0.9, `the longest coupling gap round the lap was ${worst.toFixed(2)}`);
  notes.push(`couplings at most ${worst.toFixed(2)} apart round the curves`);

  return JSON.stringify({ pass: !problems.length, detail: (problems.length ? problems.join(' | ') + ' -- ' : '') + notes.join('; ') });
} catch (e) {
  return JSON.stringify({ pass: false, detail: 'threw: ' + (e && e.stack ? e.stack : String(e)) });
}
