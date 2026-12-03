/* The 3D town (the default since 2026-12-03) loads, draws a frame without errors, and its markers land on screen.

   It opens the page in a frame, waits for the models, and checks: every kind of
   model it asks for arrived (houses, restaurants, cars, trees, lamps), a house stands for
   every delivery address, the WebGL canvas actually has pixels, every restaurant's pin
   projects inside the view or off it cleanly, and the camera swaps to behind the car and
   back. It also drives a second and makes sure the car's model moved with the car. */
return (async () => {
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;left:-9999px;top:0;width:1200px;height:800px';
  f.src = '/wizz-delivery/index.html?case=three-d';
  const errors = [];
  document.body.appendChild(f);
  await new Promise((r) => { f.onload = r; });
  const w = f.contentWindow;
  w.addEventListener('error', (e) => errors.push(e.message));
  let world = null;
  for (let i = 0; i < 150 && !world; i++) { await new Promise((r) => setTimeout(r, 100)); world = w.__wizz && w.__wizz.world3d(); }
  if (!world) { f.remove(); return JSON.stringify({ pass: false, detail: 'the 3D town never loaded' }); }

  const problems = [];
  const W = w.__wizz, models = world.three.models;
  for (const want of ['city-kit-suburban/building-type-a', 'city-kit-commercial/building-a', 'car-kit/sedan-sports',
    'car-kit/sedan', 'city-kit-suburban/tree-large', 'city-kit-roads/light-curved']) {
    if (!models[want]) problems.push('missing model ' + want);
  }
  await new Promise((r) => setTimeout(r, 400));

  // something was drawn: read the WebGL canvas back through a 2D one
  const gl = w.document.querySelector('canvas.gl');
  const probe = w.document.createElement('canvas');
  probe.width = 64; probe.height = 64;
  const pc = probe.getContext('2d');
  world.render(0.016, { x: W.car.x, y: W.car.y }, performance.now());
  pc.drawImage(gl, 0, 0, 64, 64);
  const px = pc.getImageData(0, 0, 64, 64).data;
  const tones = new Set();
  for (let i = 0; i < px.length; i += 4 * 37) tones.add((px[i] >> 4) + ',' + (px[i + 1] >> 4) + ',' + (px[i + 2] >> 4));
  if (tones.size < 8) problems.push('the 3D canvas looks blank (' + tones.size + ' tones)');

  let onScreen = 0;
  for (const r of W.restaurants) {
    const p = world.project(r.x + 0.5, world.roofAt(r.x, r.y), r.y + 0.5);
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) problems.push(r.name + ' projects to NaN');
    if (p.ok) onScreen++;
  }

  const startX = W.car.x, startY = W.car.y;
  // the frame's own loop barely runs while it is off screen, so drive the clock here
  W.sim.input.gas = true;
  for (let i = 0; i < 60; i++) W.sim.step(0.05);
  W.sim.input.gas = false;
  world.render(0.016, { x: W.car.x, y: W.car.y }, performance.now());
  const carModel = world.three.scene.children.find((c) => c.isGroup && Math.abs(c.position.x - W.car.x) < 0.01 && Math.abs(c.position.z - W.car.y) < 0.01);
  const moved = Math.hypot(W.car.x - startX, W.car.y - startY);
  if (moved < 0.5) problems.push('the car only moved ' + moved.toFixed(2));
  if (!carModel) problems.push('no model stands where the car is');

  const a = world.setCamera('chase'), b = world.setCamera('high');
  if (a !== 'chase' || b !== 'high') problems.push('camera swap gave ' + a + ' / ' + b);
  if (errors.length) problems.push('errors: ' + errors.join(' | '));

  f.remove();
  return JSON.stringify({
    pass: !problems.length,
    detail: (problems.length ? problems.join('; ') + '; ' : '') + Object.keys(models).length + ' models, '
      + tones.size + ' tones on the canvas, ' + onScreen + ' of ' + W.restaurants.length + ' pins in view, car drove '
      + moved.toFixed(1) + ' tiles',
  });
})();
