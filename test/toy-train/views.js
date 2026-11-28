/* Driver and Passenger really put you on the train, and Table really brings you back.

   Through the real view buttons: in Driver the camera is in the locomotive and in Passenger
   in the first carriage (within a vehicle's width of its middle), looking the way the seat
   faces: ahead for the driver, out of the side towards the middle of the loop for the
   passenger. It stays there while the train runs a quarter of the table away, there is
   still a picture on the canvas (a camera inside a solid box could show nothing at all),
   and only the passenger gets the window frame. A drag on the canvas looks round without
   turning the table. Back on Table the camera is where it was left, to the unit. */
const T = window.__train;
const { THREE, camera, controls, renderer } = T.three;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [], notes = [];
const windowFrame = document.getElementById('tt-window'), buildPanel = document.getElementById('tt-builder');
if (!windowFrame || !buildPanel) {
  return JSON.stringify({ pass: false, detail: 'a view overlay is missing from the page' });
}
const press = (v) => document.querySelector(`.tt-view[data-view="${v}"]`).click();
const frameHidden = () => windowFrame.hidden;

function colours() {
  T.draw();
  const gl = renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(4), seen = new Set();
  for (let i = 0; i < 400; i++) {
    gl.readPixels(Math.floor((i % 20 + 0.5) / 20 * w), Math.floor((Math.floor(i / 20) + 0.5) / 20 * h), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    seen.add((px[0] >> 3) + ',' + (px[1] >> 3) + ',' + (px[2] >> 3));
  }
  return seen.size;
}
// how far the camera is from a vehicle's middle, and how its gaze sits against the way
// the vehicle faces: ahead is +1, and side is +1 looking squarely at the middle of the loop
function seat(i) {
  T.draw();
  const car = T.cars[i], h = -car.rotation.y;
  const gaze = camera.getWorldDirection(new THREE.Vector3());
  const turn = Math.sign(T.layout.pieces.reduce((s, p) => s + (p.turn || 0), 0));
  return {
    from: Math.hypot(camera.position.x - car.position.x, camera.position.z - car.position.z),
    ahead: gaze.x * Math.cos(h) + gaze.z * Math.sin(h),
    side: (gaze.x * -Math.sin(h) + gaze.z * Math.cos(h)) * turn,
  };
}

T.setView('table'); T.draw();
const home = camera.position.clone();
if (buildPanel.hidden) problems.push('builder hidden in Table view');

for (const [name, i] of [['driver', 0], ['passenger', 1]]) {
  press(name);
  if (T.view !== name) { problems.push(`the ${name} button left the view on ${T.view}`); continue; }
  if (!buildPanel.hidden) problems.push(`${name}: builder is still shown`);
  if (controls.enabled) problems.push(`${name}: the table can still be turned`);
  if (frameHidden() !== (name !== 'passenger')) problems.push(`${name}: window frame ${frameHidden() ? 'missing' : 'showing'}`);
  const a = seat(i), at = T.cars[i].position.clone();
  T.setThrottle(1); await wait(2600); T.setThrottle(0);
  const b = seat(i), moved = T.cars[i].position.distanceTo(at), n = colours();
  for (const s of [a, b]) {
    if (s.from > 1.3) problems.push(`${name}: camera ${s.from.toFixed(2)} from its vehicle`);
    if (name === 'driver' && s.ahead < 0.9) problems.push(`driver looking ${s.ahead.toFixed(2)} ahead`);
    if (name === 'passenger' && s.side < 0.7) problems.push(`passenger looking ${s.side.toFixed(2)} towards the middle`);
  }
  if (moved < 3) problems.push(`${name}: the train only ran ${moved.toFixed(1)}`);
  if (n < 6) problems.push(`${name}: only ${n} colours on the canvas`);

  // a drag looks round
  const c = document.getElementById('screen'), r = c.getBoundingClientRect();
  const ev = (type, x) => c.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 7, pointerType: 'touch', clientX: r.left + x, clientY: r.top + r.height / 2 }));
  const before = camera.getWorldDirection(new THREE.Vector3());
  ev('pointerdown', 300); ev('pointermove', 180); ev('pointerup', 180);
  T.draw();
  const swung = THREE.MathUtils.radToDeg(before.angleTo(camera.getWorldDirection(new THREE.Vector3())));
  if (swung < 20) problems.push(`${name}: a 120px drag turned the view ${swung.toFixed(0)} degrees`);
  notes.push(`${name} ${b.from.toFixed(2)} from its vehicle after ${moved.toFixed(1)} of running, ${n} colours, drag looked ${swung.toFixed(0)} deg round`);
}

press('table'); T.draw();
const back = camera.position.distanceTo(home);
if (T.view !== 'table' || !controls.enabled || !frameHidden()) problems.push('Table did not put the table view back');
if (buildPanel.hidden) problems.push('builder stayed hidden after returning to Table');
if (back > 1) problems.push(`back on Table the camera is ${back.toFixed(1)} from where it was`);

T.brake(true); await wait(900); T.brake(false);
return JSON.stringify({
  pass: !problems.length,
  detail: (problems.length ? problems.join(' | ') + ' -- ' : '') + notes.join('; ') + `; table camera back within ${back.toFixed(2)}`,
});
