/* Fingers on the table: a tap shows a station's ghost and a second tap on it puts it down; a
   two-finger press puts nothing down; Flip curve is there with the Track tool; a moved station
   follows a finger and lands where it lifts; Put it back puts it back; a tap with Delete
   removes it; the help line says "Tap"; and two fingers slide the table along the grass. */
const T = window.__train;
const { THREE, camera, controls } = T.three;
const problems = [];
const check = (condition, message) => { if (!condition) problems.push(message); };
const canvas = document.getElementById('screen');
const tool = (name) => document.querySelector(`.tt-tool[data-tool="${name}"]`);
const status = () => document.getElementById('tt-builder-status').textContent;

function screenPoint(x, z) {
  T.draw();
  const ndc = new THREE.Vector3(x, 0, z).project(camera);
  const rect = canvas.getBoundingClientRect();
  return { x: rect.left + (ndc.x + 1) * rect.width / 2, y: rect.top + (1 - ndc.y) * rect.height / 2 };
}
function finger(type, p, id = 11, primary = true) {
  const target = type === 'pointerdown' ? canvas : window;
  target.dispatchEvent(new PointerEvent(type, {
    bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch', isPrimary: primary, button: 0,
    buttons: type === 'pointerup' ? 0 : 1, clientX: p.x, clientY: p.y,
  }));
}
const tapAt = (x, z) => { const p = screenPoint(x, z); finger('pointerdown', p); finger('pointerup', p); };
const ghostShown = () => !!T.ghost;
// choosing a tool switches the camera's own handling back on; keep it off (see below)
const useTool = (name) => { tool(name).click(); controls.enabled = false; };

const wasEnabled = controls.enabled, damping = controls.enableDamping;
try {
  T.build(77);
  T.setView('table');
  // the camera's own pointer handling is not under test here (and cannot capture a synthetic pointer)
  controls.enabled = false;
  controls.enableDamping = false;
  check(controls.enablePan && !controls.screenSpacePanning, 'two fingers do not slide the table along the grass');

  const base = T.layout.basePieces.find((piece) => piece.kind === 'straight' && piece.len >= 16);
  if (!base) return JSON.stringify({ pass: false, detail: 'no straight long enough' });
  const along = { x: Math.cos(base.h), z: Math.sin(base.h) }, normal = { x: -Math.sin(base.h), z: Math.cos(base.h) };
  const start = { x: base.x + along.x * 8, z: base.z + along.z * 8 };
  controls.target.set(start.x, 0.6, start.z);
  camera.position.set(start.x + normal.x * 40, 0.6 + 40 / Math.tan(controls.maxPolarAngle || 0.66), start.z + normal.z * 40);
  controls.update();

  // the Track tool brings Flip curve; the others do not
  useTool('track');
  const flip = document.getElementById('tt-flip');
  check(!flip.hidden, 'Flip curve is not shown with the Track tool');
  flip.click();
  check(/curves (left|right)/.test(status()), 'Flip curve did not say which way a siding now curves');
  useTool('station');
  check(flip.hidden, 'Flip curve stays up with the Station tool');

  // a pinch: two fingers down and up puts nothing down
  const n0 = T.layout.stations.length;
  const mid = screenPoint(start.x + normal.x * 8, start.z + normal.z * 8);
  finger('pointerdown', mid, 21, true);
  finger('pointerdown', { x: mid.x + 80, y: mid.y }, 22, false);
  finger('pointermove', { x: mid.x + 120, y: mid.y }, 22, false);
  finger('pointerup', mid, 21, true);
  finger('pointerup', { x: mid.x + 120, y: mid.y }, 22, false);
  check(T.layout.stations.length === n0 && !ghostShown(), 'a two-finger press put a station down or showed its ghost');

  // one tap shows the ghost, a second on it puts it down
  let ghostFirst = false, placedFirst = false, placed = false, words = '';
  for (const off of [8, -8, 10, -10, 12, -12, 14]) {
    const at = { x: start.x + normal.x * off, z: start.z + normal.z * off };
    tapAt(at.x, at.z);
    if (T.layout.stations.length > n0) { placedFirst = true; break; }
    if (!ghostShown()) continue;
    ghostFirst = true;
    words = status();
    tapAt(at.x, at.z);
    if (T.layout.stations.length > n0) { placed = true; break; }
  }
  check(!placedFirst, 'the first tap put the station down instead of showing it');
  check(ghostFirst, 'a tap did not show the station ghost');
  check(placed, 'a second tap on the ghost did not put the station down');
  check(/\bTap\b/.test(words) && !/\bClick\b/.test(words), 'the help line still says Click to a finger: ' + words);

  // move it with a finger: it follows the finger and lands where the finger lifts
  const st = T.layout.stations[T.layout.stations.length - 1];
  const before = { x: st.x, z: st.z };
  useTool('station');                      // put the tool away
  T.select({ type: 'station', ref: st });
  T.act('move');
  check(!document.getElementById('tt-move-back').hidden, 'Put it back is not shown while moving');
  const side = (st.x - base.x) * normal.x + (st.z - base.z) * normal.z > 0 ? 1 : -1;
  const to = { x: start.x + along.x * 5 + normal.x * 8 * side, z: start.z + along.z * 5 + normal.z * 8 * side };
  const p0 = screenPoint(before.x, before.z), p1 = screenPoint(to.x, to.z);
  finger('pointerdown', p0, 31);
  finger('pointermove', { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 }, 31);
  finger('pointermove', p1, 31);
  finger('pointerup', p1, 31);
  const moved = Math.hypot(st.x - before.x, st.z - before.z);
  check(!T.moving && moved > 2, `a finger drag did not move the station (moved ${moved.toFixed(2)}, still moving: ${!!T.moving})`);

  // Put it back leaves it where it was
  const here = { x: st.x, z: st.z };
  T.select({ type: 'station', ref: st });
  T.act('move');
  document.getElementById('tt-move-back').click();
  check(!T.moving && st.x === here.x && st.z === here.z && document.getElementById('tt-move-back').hidden,
    'Put it back did not leave the station where it was');

  // a tap with Delete removes it at once
  T.select(null);
  useTool('delete');
  tapAt(st.x, st.z);
  check(T.layout.stations.length === n0, 'a tap with Delete did not remove the station');
  useTool('delete');

  return JSON.stringify({
    pass: !problems.length,
    detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
      `pinch placed nothing; tap showed the ghost ("${words.slice(0, 40)}"), second tap placed; finger moved it ${moved.toFixed(1)}; Put it back, Flip curve, Delete by tap`,
  });
} catch (e) {
  return JSON.stringify({ pass: false, detail: 'threw: ' + (e && e.message ? e.message : String(e)) });
} finally {
  controls.enabled = wasEnabled;
  controls.enableDamping = damping;
}
