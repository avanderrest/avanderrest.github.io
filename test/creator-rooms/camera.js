/* In build mode the mouse wheel (middle button) orbits, and WASD slides the camera and
   what it is looking at together, without changing the height or losing the plate. */
const R = window.__rooms;
const problems = [];
R.setMode('build');
const { camera, controls } = R.three;
if (controls.mouseButtons.MIDDLE !== 0) problems.push(`wheel drag is not orbit (${controls.mouseButtons.MIDDLE})`);
if (controls.mouseButtons.LEFT !== null) problems.push('left drag still orbits instead of placing');

const start = camera.position.clone(), look = controls.target.clone();
dispatchEvent(new KeyboardEvent('keydown', { key: 'w' }));
for (let i = 0; i < 20; i++) R.step(0.05);
dispatchEvent(new KeyboardEvent('keyup', { key: 'w' }));
const moved = camera.position.distanceTo(start);
if (moved < 0.5) problems.push(`W did not slide the camera (${moved.toFixed(2)})`);
if (Math.abs(camera.position.y - start.y) > 0.01) problems.push('the camera changed height');
if (Math.abs(controls.target.distanceTo(look) - moved) > 0.01) problems.push('the camera and its target did not move together');

// put it back for anything that follows
camera.position.copy(start); controls.target.copy(look); controls.update(); R.draw();

return JSON.stringify({
  pass: !problems.length,
  detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
    `W slid ${moved.toFixed(2)} units, height ${(camera.position.y - start.y).toFixed(2)}, middle button ${controls.mouseButtons.MIDDLE}`,
});
