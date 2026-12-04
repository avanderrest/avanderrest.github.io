/* The 3D race (the default since 2026-12-04) loads, draws, and keeps its models with the sim.

   The page cases run under ?2d (host.txt), so this one opens the real page in a frame and
   checks: the scene arrives, the WebGL canvas has pixels in it, the stood-up props and the
   gantries are built on every track that should have them, there is one car model per car
   and each moves with its car, and the chase camera ends up behind your car, not in front. */
return (async () => {
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;left:-9999px;top:0;width:1200px;height:760px';
  f.src = '/toy-racers/index.html?case=three-d';
  const errors = [];
  document.body.appendChild(f);
  await new Promise((r) => { f.onload = r; });
  const w = f.contentWindow;
  w.addEventListener('error', (e) => errors.push(e.message));
  const P = w.__toyRacers;
  let world = null;
  for (let i = 0; i < 150 && !world; i++) { await new Promise((r) => setTimeout(r, 100)); world = P.world3d; }
  if (!world) { f.remove(); return JSON.stringify({ pass: false, detail: 'the 3D scene never loaded' }); }

  const problems = [];
  const counts = {};
  for (const def of P.TRACKS) {
    await P.loadTheme(def.theme || 'desk');
    P.start(def.id, { laps: 3 });
    const kids = world.three.trackGroup.children.length;
    counts[def.id] = kids;
    if (kids < 4) problems.push(`${def.id}: only ${kids} things stand on the track`);
    if (P.THEMES[def.theme || 'desk'].road && world.three.lamps.length !== 5) problems.push(`${def.id}: no start lights`);
  }

  // race the first track a little with the player driving itself
  P.start(P.TRACKS[0].id, { laps: 3 });
  P.state.countdown = 0.01;
  const you = P.player;
  you.ai = { skill: 1, nerve: 0.5, line: 0, rubber: 0, t: 0 };
  you.isPlayer = false;
  // headless WebGL is software, so wait for the swoop by its own measure, not the clock
  let frames = 0;
  const t0 = performance.now();
  for (let i = 0; i < 200 && P.cam.k < 1; i++) {
    await new Promise((r) => w.requestAnimationFrame(r));
    frames++;
  }
  const fps = frames / ((performance.now() - t0) / 1000);
  P.sim(2);
  await new Promise((r) => setTimeout(r, 300));

  const models = world.three.carModels;
  if (models.size !== P.cars.length) problems.push(`${models.size} car models for ${P.cars.length} cars`);
  for (const car of P.cars) {
    const m = models.get(car);
    if (!m) continue;
    const d = Math.hypot(m.group.position.x - car.x, m.group.position.z - car.y);
    if (d > 1) problems.push(`${car.name || 'you'}'s model is ${d.toFixed(1)} from its car`);
  }

  // the camera is behind the car: the car is ahead of it along the way the car is going
  const cam = world.three.camera.position;
  const fx = Math.cos(you.ang), fy = Math.sin(you.ang);
  const behind = (you.x - cam.x) * fx + (you.y - cam.z) * fy;
  if (P.cam.k < 1) problems.push(`camera still swooping (k=${P.cam.k.toFixed(2)})`);
  if (behind < 40) problems.push(`camera is not behind the car (${behind.toFixed(0)} units)`);
  const sp = world.project(you.x, you.y, 10);
  const gl = w.document.querySelector('canvas.gl');
  if (sp.x < 0 || sp.x > gl.clientWidth || sp.y < 0 || sp.y > gl.clientHeight) problems.push(`your car is off screen at ${Math.round(sp.x)},${Math.round(sp.y)}`);

  // something was drawn: read the WebGL canvas back through a 2D one, right after a render
  const probe = w.document.createElement('canvas');
  probe.width = 64; probe.height = 64;
  world.render(0.016, P.cam.k, 1);
  probe.getContext('2d').drawImage(gl, 0, 0, 64, 64);
  const px = probe.getContext('2d').getImageData(0, 0, 64, 64).data;
  const tones = new Set();
  for (let i = 0; i < px.length; i += 4 * 37) tones.add((px[i] >> 4) + ',' + (px[i + 1] >> 4) + ',' + (px[i + 2] >> 4));
  if (tones.size < 8) problems.push('the 3D canvas looks blank (' + tones.size + ' tones)');

  if (errors.length) problems.push('errors: ' + errors.join('; '));
  const info = world.three.renderer.info.render;
  f.remove();
  return JSON.stringify({
    pass: problems.length === 0,
    detail: problems.length ? problems.join('; ')
      : `standing per track ${JSON.stringify(counts)}; ${models.size} cars, camera ${Math.round(behind)} behind; ${info.calls} draws, ${info.triangles} tris; ${tones.size} tones; ${fps.toFixed(1)} fps headless`,
  });
})();
