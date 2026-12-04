/* The goods tools through the real page: Business, its tray of choices, Wagon.

   The Business tool opens a tray with a chip for every business; choosing the sawmill chip
   and clicking beside the track puts a sawmill there (and its model on the table). The Wagon
   tool's tray has every wagon; clicking the track puts the chosen one down as its own little
   train, drawn as a wagon. For now the page unlocks everything, for testing; goods.node checks
   that unlocks are earned without it. */
const T = window.__train;
const { THREE, camera, controls } = T.three;
const problems = [], check = (ok, message) => { if (!ok) problems.push(message); };
const canvas = document.getElementById('screen');
const tray = document.getElementById('tt-tray');
const tool = (name) => document.querySelector(`.tt-tool[data-tool="${name}"]`);

function screenPoint(x, y, z) {
  T.draw();
  const ndc = new THREE.Vector3(x, y, z).project(camera);
  const rect = canvas.getBoundingClientRect();
  return { x: rect.left + (ndc.x + 1) * rect.width / 2, y: rect.top + (1 - ndc.y) * rect.height / 2 };
}
const click = (x, y, z) => {
  const p = screenPoint(x, y, z);
  canvas.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, clientX: p.x, clientY: p.y }));
};
// look straight down on a point, close, so a click lands where it is aimed
function lookAt(x, z) {
  controls.enableDamping = false;
  controls.target.set(x, 0.6, z);
  camera.position.set(x + 0.01, 45, z + 0.01);
  controls.update();
}

try {
  T.build(77);
  T.setView('table');
  if (tool('business').classList.contains('on')) tool('business').click();
  tool('business').click();
  check(!tray.hidden && tray.querySelectorAll('.tt-chip').length === 8, `the Business tray shows ${tray.querySelectorAll('.tt-chip').length} chips`);
  tray.querySelector('.tt-chip[data-kind="sawmill"]').click();
  check(T.chosen.business === 'sawmill', 'the sawmill chip was not chosen');
  const base = T.layout.basePieces.find((p) => p.kind === 'straight' && p.len >= 16);
  const n = { x: -Math.sin(base.h), z: Math.cos(base.h) };
  let placed = false;
  for (const along of [8, 12, 4, 16]) {
    for (const off of [-5, 5]) {
      const q = { x: base.x + Math.cos(base.h) * along + n.x * off, z: base.z + Math.sin(base.h) * along + n.z * off };
      lookAt(q.x, q.z);
      click(q.x, 0, q.z);
      if (T.layout.businesses.length) { placed = true; break; }
    }
    if (placed) break;
  }
  check(placed && T.layout.businesses[0].kind === 'sawmill', `clicking beside the track placed ${JSON.stringify(T.layout.businesses.map((b) => b.kind))}`);
  let model = null;
  T.three.scene.traverse((o) => { if (o.userData.businessId != null) model = o; });
  check(!!model && model.userData.kind === 'sawmill', 'the sawmill was not drawn');

  // a wagon on the track
  tool('wagon').click();
  check(tray.querySelectorAll('.tt-chip').length === 5, 'the Wagon tray does not have five choices');
  tray.querySelector('.tt-chip[data-kind="tanker"]').click();
  const far = T.layout.pieces[3], fq = { x: far.x + Math.cos(far.h || 0) * 1, z: far.z + Math.sin(far.h || 0) * 1 };
  const spot = far.kind === 'straight' ? fq : { x: far.cx + far.r * far.turn * Math.sin(far.h + far.turn * 0.5 / far.r), z: far.cz - far.r * far.turn * Math.cos(far.h + far.turn * 0.5 / far.r) };
  lookAt(spot.x, spot.z);
  click(spot.x, 0.24, spot.z);
  check(T.trains.length === 2 && T.trains[1].cars[0].kind === 'tanker', `the Wagon tool left ${T.trains.length} trains`);
  T.draw();
  check(T.cars.length === 4 && T.cars[3].userData.loads, 'the tanker was not drawn as a wagon');
  tool('wagon').click();
  check(tray.hidden, 'the tray stayed up with no tool chosen');

  check(T.unlockAll, 'the page is not in its testing unlock-everything mode');
  return JSON.stringify({
    pass: !problems.length,
    detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
      `Business tray: 8 chips, sawmill chosen and placed beside the track; Wagon tray: tanker put on the track and drawn; everything unlocked for testing`,
  });
} catch (e) {
  return JSON.stringify({ pass: false, detail: 'threw: ' + (e && e.stack ? e.stack : String(e)) });
}
