/* The table on screen is the one in the sim, and the real controls drive it.

   A 3D scene fails quietly: a thrown error in the render loop, a camera looking the wrong
   way or a model left at the origin all leave a page with no complaint in it. So: the
   canvas has a picture on it (many colours, not one); there is a model for every vehicle
   and each sits where the sim says, facing along the track; the track has rails and
   sleepers for every piece. Then the real slider's input event has to get the train
   moving and the wheels turning, the real Brake button held down has to stop it, and
   letting go has to let it pull away again. */
const T = window.__train;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [];
const slider = document.getElementById('throttle'), brake = document.getElementById('btn-brake');
const setSlider = (v) => { slider.value = String(v); slider.dispatchEvent(new Event('input', { bubbles: true })); };

// a picture, not a blank
T.draw();
const gl = T.three.renderer.getContext();
const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(4), colours = new Set();
for (let i = 0; i < 400; i++) {
  gl.readPixels(Math.floor((i % 20 + 0.5) / 20 * w), Math.floor((Math.floor(i / 20) + 0.5) / 20 * h), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  colours.add((px[0] >> 3) + ',' + (px[1] >> 3) + ',' + (px[2] >> 3));
}
if (colours.size < 8) problems.push(`only ${colours.size} colours on the canvas`);
const grassPlanes = [];
T.three.scene.traverse((o) => { if (o.isMesh && o.geometry.type === 'PlaneGeometry') grassPlanes.push(o); });
if (grassPlanes.length !== 1 ||
    grassPlanes[0].material.color.g <= grassPlanes[0].material.color.r ||
    grassPlanes[0].material.color.g <= grassPlanes[0].material.color.b) problems.push('green grass plane is missing');

// every vehicle on screen is where the sim has it
const off = () => {
  T.draw();
  return Math.max(...T.sim.cars().map((c, i) => {
    const m = T.cars[i];
    return Math.hypot(m.position.x - c.x, m.position.z - c.z) + Math.abs(Math.sin((m.rotation.y + c.h) / 2));
  }));
};
if (T.cars.length !== T.sim.cars().length) problems.push(`${T.cars.length} models for ${T.sim.cars().length} vehicles`);
const off0 = off();
if (off0 > 1e-6) problems.push(`a model is ${off0.toFixed(3)} from its vehicle at rest`);
const track = T.three.scene.getObjectsByProperty('isInstancedMesh', true);
const pieces = T.layout.pieces.length;
if (track.length !== 3 || track.some((m) => m.count < pieces)) problems.push(`track meshes: ${track.map((m) => m.count).join('/')} for ${pieces} pieces`);

// the slider drives it
const wheel = T.cars[0].userData.wheels[0];
const turn0 = wheel.rotation.z, odo0 = T.S.odo;
setSlider(100);
await wait(1800);
const speedOpen = T.S.speed, ran = T.S.odo - odo0;
if (!(speedOpen > 1)) problems.push(`throttle wide open for 1.8s: speed ${speedOpen.toFixed(2)}`);
const off1 = off();
if (off1 > 1e-6) problems.push(`a model is ${off1.toFixed(3)} from its vehicle on the move`);
if (wheel.rotation.z === turn0) problems.push('the wheels did not turn');
const steam = T.three.scene.getObjectsByProperty('visible', true).filter((o) => o.userData.puff).length;
if (!steam) problems.push('no steam while pulling away');

// the brake stops it, with the throttle still open; letting go lets it away again
brake.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1, pointerType: 'touch' }));
await wait(1500);
const speedBraked = T.S.speed;
if (speedBraked !== 0) problems.push(`brake held 1.5s: still doing ${speedBraked.toFixed(2)}`);
brake.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1, pointerType: 'touch' }));
await wait(800);
const speedAgain = T.S.speed;
if (!(speedAgain > 0.3)) problems.push(`brake released: speed ${speedAgain.toFixed(2)}`);

setSlider(0);
T.brake(true); await wait(900); T.brake(false);
return JSON.stringify({
  pass: !problems.length,
  detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
    `${colours.size} colours on a ${w}x${h} canvas with a green grass plane; ${T.cars.length} vehicles on their marks; track ${track.map((m) => m.count).join('/')} instances over ${pieces} pieces; ` +
    `slider: ${speedOpen.toFixed(2)} after 1.8s and ${ran.toFixed(1)} run, ${steam} puffs; braked to ${speedBraked}, away again at ${speedAgain.toFixed(2)}`,
});
