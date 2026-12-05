/* The chase camera keeps your car on screen and shows only the stretch of desk round it.

   Once the view follows the car, the failure is silent: a camera that lags off the car at
   speed or round a hairpin, one that swings in front of it in a spin, or a swoop that never
   actually lands at the car. So let the player's car drive a stretch with the AI's own
   steering while the page runs its real frame loop, and check on every frame where the car
   lands on the WebGL canvas (world.project), how far the camera is from it, and that the
   whole desk is no longer in view. Headless WebGL is software and slow, so this counts
   frames rather than seconds: the frame loop caps each step, and the race just runs slower. */
const P = window.__toyRacers;
const world = P.world3d;
const problems = [];
const frame = () => new Promise((r) => requestAnimationFrame(r));
const gl = document.querySelector('canvas.gl');

P.start(P.TRACKS[0].id, { laps: 3 });
P.state.countdown = 0.01;
let swoop = 0;
while (P.cam.k < 1 && swoop < 300) { await frame(); swoop++; }
if (P.cam.k < 1) problems.push(`camera still swooping after ${swoop} frames (k=${P.cam.k.toFixed(2)})`);
await frame();

// only part of the desk: from the chase camera at least one corner of the desk is out of view
const cornersIn = () => [[0, 0], [P.DESK_W, 0], [0, P.DESK_H], [P.DESK_W, P.DESK_H]]
  .filter(([x, y]) => { const s = world.project(x, y, 0); return !s.behind && s.x >= 0 && s.y >= 0 && s.x <= gl.clientWidth && s.y <= gl.clientHeight; }).length;
const corners = cornersIn();
if (corners === 4) problems.push('the whole desk is still on screen behind the car');

// let the player's car drive itself as an AI would
const you = P.player;
you.ai = { skill: 1, nerve: 0.5, line: 0, rubber: 0, t: 0 };
you.isPlayer = false;
const s0 = you.s, lap0 = you.lap;
let worst = 1, far = 0, ahead = Infinity, samples = 0;
const cam = world.three.camera.position;
for (let i = 0; i < 120; i++) {
  await frame();
  const p = world.project(you.x, you.y, (you.z || 0) + 8);
  const w = gl.clientWidth, h = gl.clientHeight;
  // distance from the nearest edge as a share of the smaller screen side (negative: off it)
  const m = p.behind ? -1 : Math.min(p.x, p.y, w - p.x, h - p.y) / Math.min(w, h);
  worst = Math.min(worst, m);
  far = Math.max(far, Math.hypot(cam.x - you.x, cam.y - (you.z || 0), cam.z - you.y));
  // the car is ahead of the camera along the way it is going
  const sp = Math.hypot(you.vx, you.vy);
  if (sp > 60) ahead = Math.min(ahead, ((you.x - cam.x) * you.vx + (you.y - cam.z) * you.vy) / sp);
  samples++;
}
const drove = (you.lap - lap0) * P.track.len + you.s - s0;
you.isPlayer = true;
you.ai = null;
if (worst < 0.12) problems.push(`car came within ${(worst * 100).toFixed(1)}% of the screen edge`);
if (far > 420) problems.push(`camera drifted ${Math.round(far)} units from the car`);
if (ahead < 40) problems.push(`camera got level with or ahead of the car (${Math.round(ahead)} units)`);
if (drove < 200) problems.push(`the car only drove ${Math.round(drove)} units over the samples`);

return JSON.stringify({
  pass: problems.length === 0,
  detail: `${problems.join('; ') || 'ok'} — swoop landed in ${swoop} frames, ${corners}/4 desk corners in view; ` +
    `over ${samples} frames and ${Math.round(drove)} units of lap: closest to edge ${(worst * 100).toFixed(1)}%, ` +
    `camera at most ${Math.round(far)} from the car and at least ${Math.round(ahead)} behind it`,
});
