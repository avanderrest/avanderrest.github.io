/* The table's real tools place, switch, extend and delete a siding.

   Project world positions through the actual camera, then send pointer events to the
   canvas so these checks exercise the same ray and button handlers as a player. */
const T = window.__train;
const { THREE, camera } = T.three;
const problems = [];
const check = (condition, message) => { if (!condition) problems.push(message); };
const panel = document.getElementById('tt-builder');
const canvas = document.getElementById('screen');
const trackButton = document.querySelector('.tt-tool[data-tool="track"]');
const deleteButton = document.querySelector('.tt-tool[data-tool="delete"]');

function screenPoint(x, y, z) {
  T.draw();
  const ndc = new THREE.Vector3(x, y, z).project(camera);
  const rect = canvas.getBoundingClientRect();
  return { x: rect.left + (ndc.x + 1) * rect.width / 2, y: rect.top + (1 - ndc.y) * rect.height / 2 };
}

function pointer(type, point, buttons) {
  canvas.dispatchEvent(new PointerEvent(type, {
    bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', button: 0, buttons, clientX: point.x, clientY: point.y,
  }));
}

function clickWorld(x, y, z) { pointer('pointerdown', screenPoint(x, y, z), 1); }
function clickGround(x, z) { clickWorld(x, 0, z); }
function dragWorld(start, end, startY = 0, endY = 0) {
  pointer('pointerdown', screenPoint(start.x, startY, start.z), 1);
  pointer('pointermove', screenPoint(end.x, endY, end.z), 1);
  pointer('pointerup', screenPoint(end.x, endY, end.z), 0);
}

if (!panel || !trackButton || !deleteButton || document.querySelector('.tt-tool[data-tool="switch"]')) {
  return JSON.stringify({ pass: false, detail: 'layout tool controls are missing' });
}
T.setView('table');
check(!panel.hidden, 'builder is hidden in Table view');
const base = T.layout.basePieces.find((piece) => piece.kind === 'straight' && piece.len >= 16);
if (!base) return JSON.stringify({ pass: false, detail: 'no straight is long enough for a siding' });

trackButton.click();
check(!T.three.controls.enabled, 'camera controls stayed enabled while placing track');
window.dispatchEvent(new KeyboardEvent('keydown', { key: 'r' }));
const junction = { x: base.x + Math.cos(base.h) * 8, z: base.z + Math.sin(base.h) * 8 };
const sideX = -Math.sin(base.h), sideZ = Math.cos(base.h);
const controls = T.three.controls;
const savedCamera = camera.position.clone(), savedTarget = controls.target.clone();
const savedDamping = controls.enableDamping, viewDistance = 40;
const dragStart = { x: base.x + Math.cos(base.h), z: base.z + Math.sin(base.h) };
controls.enableDamping = false;
controls.target.set(junction.x, 0.6, junction.z);
camera.position.set(
  junction.x + sideX * viewDistance,
  0.6 + viewDistance / Math.tan(controls.maxPolarAngle),
  junction.z + sideZ * viewDistance,
);
controls.update();
const dragOrigin = { x: dragStart.x + sideX * 0.9, z: dragStart.z + sideZ * 0.9 };
const cameraDuringDrag = camera.position.clone();
const dragPoints = {
  start: screenPoint(dragOrigin.x, 0.24, dragOrigin.z),
  far: screenPoint(dragStart.x + sideX * 20, 0.24, dragStart.z + sideZ * 20),
  back: screenPoint(dragStart.x + sideX * 12, 0.24, dragStart.z + sideZ * 12),
  origin: screenPoint(dragStart.x, 0.24, dragStart.z),
};
pointer('pointerdown', dragPoints.start, 1);
pointer('pointermove', dragPoints.far, 1);
check(T.layout.branches.length === 1 && T.layout.branches[0].length === 16,
  'track was not placed while dragging');
pointer('pointermove', dragPoints.back, 1);
check(T.layout.branches.length === 1 && T.layout.branches[0].length === 8,
  'pulling back did not remove the last track piece');
pointer('pointermove', dragPoints.origin, 1);
check(T.layout.branches.length === 0, 'pulling back to the start did not remove the preview');
pointer('pointermove', dragPoints.far, 1);
check(camera.position.distanceTo(cameraDuringDrag) < 1e-6, 'the camera moved while track was previewed');
pointer('pointerup', dragPoints.far, 0);
controls.target.copy(savedTarget);
camera.position.copy(savedCamera);
controls.update();
controls.enableDamping = savedDamping;
const branch = T.layout.branches[0];
check(branch && branch.side === -1 && branch.d === 8 && branch.length === 16,
  'a drag near the straight end did not snap to a usable junction on the selected side');

if (branch) {
  const worldBeforeSwitch = T.cars[0].parent;
  clickWorld(junction.x - Math.sin(base.h) * 0.9, 0.52, junction.z + Math.cos(base.h) * 0.9);
  check(T.layout.branches[0].active, 'clicking the switch lever did not set the siding route');
  check(T.cars[0].parent !== worldBeforeSwitch, 'the visible switch did not refresh after changing route');
  let visibleSwitch = null;
  T.three.scene.traverse((object) => {
    if (object.userData.switchId === branch.id) visibleSwitch = object;
  });
  check(visibleSwitch && visibleSwitch.userData.active, 'the switch indicator did not show the selected route');
  clickWorld(junction.x - Math.sin(base.h) * 0.9, 0.52, junction.z + Math.cos(base.h) * 0.9);
  check(!T.layout.branches[0].active, 'clicking the switch lever again did not restore the main route');

  const straight = T.layout.pieces.find((piece) => piece.branchId === branch.id
    && piece.kind === 'straight' && piece.next.length === 0);
  const end = { x: straight.x + Math.cos(straight.h) * straight.len, z: straight.z + Math.sin(straight.h) * straight.len };
  dragWorld(end, { x: end.x + Math.cos(straight.h) * 24, z: end.z + Math.sin(straight.h) * 24 });
  check(branch.length === 40, 'dragging from the siding end did not extend it by the snapped length');
  const extendedStraight = T.layout.pieces.find((piece) => piece.branchId === branch.id
    && piece.kind === 'straight' && piece.next.length === 0);
  const extendedEnd = {
    x: extendedStraight.x + Math.cos(extendedStraight.h) * extendedStraight.len,
    z: extendedStraight.z + Math.sin(extendedStraight.h) * extendedStraight.len,
  };
  dragWorld(extendedEnd, {
    x: extendedEnd.x + Math.cos(extendedStraight.h) * 8 - Math.sin(extendedStraight.h) * 16,
    z: extendedEnd.z + Math.sin(extendedStraight.h) * 8 + Math.cos(extendedStraight.h) * 16,
  });
  check(branch.path.some((leg) => leg.turn !== 0), 'dragging left or right did not turn the visible track');

  deleteButton.click();
  const middle = { x: straight.x + Math.cos(straight.h) * straight.len / 2, z: straight.z + Math.sin(straight.h) * straight.len / 2 };
  clickGround(middle.x, middle.z);
  check(T.layout.branches.length === 0, 'the Delete tool did not remove the siding');
}

return JSON.stringify({
  pass: !problems.length,
  detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
    'track preview grew, turned and shrank during a drag; release kept it, its lever toggled directly, and Delete removed it',
});
