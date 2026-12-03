/* The Build panel shows the station tool and places a station near track on click.

   Verifies the button is present/activates, clicking near track places a station model,
   and Delete removes it. */
const T = window.__train;
const { THREE, camera } = T.three;
const problems = [];
const check = (condition, message) => { if (!condition) problems.push(message); };
const stationButton = document.querySelector('.tt-tool[data-tool="station"]');
const deleteButton = document.querySelector('.tt-tool[data-tool="delete"]');
const canvas = document.getElementById('screen');

function screenPoint(x, y, z) {
  T.draw();
  const ndc = new THREE.Vector3(x, y, z).project(camera);
  const rect = canvas.getBoundingClientRect();
  return { x: rect.left + (ndc.x + 1) * rect.width / 2, y: rect.top + (1 - ndc.y) * rect.height / 2 };
}
function pointer(type, point, buttons) {
  canvas.dispatchEvent(new PointerEvent(type, {
    bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', button: 0, buttons,
    clientX: point.x, clientY: point.y,
  }));
}
const clickWorld = (x, y, z) => pointer('pointerdown', screenPoint(x, y, z), 1);

try {
  if (!stationButton || !deleteButton) {
    return JSON.stringify({ pass: false, detail: 'the station button is missing from the Build panel' });
  }
  T.build(77);
  T.setView('table');
  const base = T.layout.basePieces.find((piece) => piece.kind === 'straight' && piece.len >= 16);
  if (!base) return JSON.stringify({ pass: false, detail: 'no straight long enough' });
  const start = { x: base.x + Math.cos(base.h) * 8, z: base.z + Math.sin(base.h) * 8 };
  const normal = { x: -Math.sin(base.h), z: Math.cos(base.h) };
  let placed = false;
  for (const off of [8, -8, 10, -10, 12, -12, 14]) {
    const clickPt = { x: start.x + normal.x * off, z: start.z + normal.z * off };
    const controls = T.three.controls;
    const damping = controls.enableDamping;
    controls.enableDamping = false;
    controls.target.set(start.x, 0.6, start.z);
    camera.position.set(
      controls.target.x + normal.x * 40,
      0.6 + 40 / Math.tan(controls.maxPolarAngle || 0.66),
      controls.target.z + normal.z * 40,
    );
    controls.update();
    if (!stationButton.classList.contains('on')) stationButton.click();   // a second press puts the tool away
    check(stationButton.classList.contains('on'), 'the station tool did not activate');
    clickWorld(clickPt.x, 0, clickPt.z);
    controls.enableDamping = damping;
    if (T.layout.stations.length === 1) { placed = true; break; }
  }
  check(placed, 'the station button did not place a station');
  const st = T.layout.stations[0];
  T.draw();
  let model = null;
  T.three.scene.traverse((object) => { if (object.userData.stationId != null) model = object; });
  check(!!model, 'the station model was not drawn');
  deleteButton.click();
  clickWorld(st.x, 0, st.z);
  check(T.layout.stations.length === 0, 'the Delete tool did not remove the station');

  return JSON.stringify({
    pass: !problems.length,
    detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
      'station tool activates, places a station near track, Delete removes it',
  });
} catch (e) {
  return JSON.stringify({ pass: false, detail: 'threw: ' + (e && e.message ? e.message : String(e)) });
}
