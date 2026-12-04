/* A driver takes the train twice round and brings it to a stand.

   In Node, through the same verbs the slider and buttons call, on five layouts: open the
   throttle wide, run two laps, shut off and hold the brake. The train has to get away, reach
   (and not pass) its top speed, count both laps, and stop within a few seconds of the brake
   going on. Then, with the throttle shut and no brake, a moving train has to coast to rest
   by itself.

   All the way round, the vehicles have to stay a train: each one a coupling's length from
   the next (a little less on a curve, where they cut the corner), never jumping between
   one step and the next. That is what breaks if a piece joins badly or the walk back along
   the track from the nose goes wrong. (This will become the delivery round once there are
   stations and cargo.) */
import { createTrain, TOP_SPEED, CARS, COUPLING } from '../../pocket-express/sim.js';

const DT = 1 / 60, LIMIT = 180;

function drive(seed) {
  const events = { chuff: 0, lap: 0, stop: 0 };
  const tt = createTrain({ seed, on: (e) => { events[e] = (events[e] || 0) + 1; } });
  const { S } = tt;
  const out = { seed, loop: tt.layout.length, top: 0, jump: 0, minGap: Infinity, maxGap: 0 };
  let t = 0, before = tt.cars();
  const tick = () => {
    tt.step(DT); t += DT;
    const now = tt.cars();
    now.forEach((c, i) => {
      out.jump = Math.max(out.jump, Math.hypot(c.x - before[i].x, c.z - before[i].z));
      if (i) {
        const want = CARS[i - 1].len / 2 + COUPLING + CARS[i].len / 2;
        const gap = Math.hypot(c.x - now[i - 1].x, c.z - now[i - 1].z) / want;
        out.minGap = Math.min(out.minGap, gap); out.maxGap = Math.max(out.maxGap, gap);
      }
    });
    before = now;
    out.top = Math.max(out.top, S.speed);
  };

  tt.setThrottle(1);
  while (S.laps < 2 && t < LIMIT) tick();
  out.lapsIn = t;
  tt.setThrottle(0); tt.setBrake(1);
  const braking = t;
  while (S.speed > 0 && t < LIMIT) tick();
  out.stopIn = t - braking;

  tt.setBrake(0); tt.setThrottle(1);
  for (let i = 0; i < 300; i++) tick();
  tt.setThrottle(0);
  const coasting = t;
  while (S.speed > 0 && t < LIMIT) tick();
  out.coastIn = t - coasting;
  return Object.assign(out, { laps: S.laps, speed: S.speed, events });
}

export default function () {
  const runs = [3, 11, 404, 2026, 90210].map(drive);
  const problems = [];
  for (const r of runs) {
    const tag = `seed ${r.seed}: `;
    if (r.laps < 2 || r.events.lap < 2) problems.push(`${tag}${r.laps} laps counted, ${r.events.lap} announced`);
    if (r.top < TOP_SPEED * 0.97 || r.top > TOP_SPEED + 1e-6) problems.push(`${tag}top speed ${r.top.toFixed(2)}, wanted ${TOP_SPEED}`);
    if (r.speed !== 0) problems.push(`${tag}still moving at the end`);
    if (r.stopIn > 3) problems.push(`${tag}took ${r.stopIn.toFixed(1)}s to brake`);
    if (r.coastIn > 30) problems.push(`${tag}coasted for ${r.coastIn.toFixed(1)}s`);
    if (r.events.stop !== 2) problems.push(`${tag}${r.events.stop} stops announced, wanted 2`);
    if (!r.events.chuff) problems.push(`${tag}never chuffed`);
    if (r.jump > TOP_SPEED * DT * 1.5) problems.push(`${tag}a vehicle jumped ${r.jump.toFixed(3)} in one step`);
    if (r.minGap < 0.9 || r.maxGap > 1.001) problems.push(`${tag}vehicles ${r.minGap.toFixed(3)}-${r.maxGap.toFixed(3)} of their coupling apart`);
  }
  return {
    pass: !problems.length,
    detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
      runs.map((r) => `seed ${r.seed}: two laps of ${r.loop.toFixed(0)} in ${r.lapsIn.toFixed(1)}s, top ${r.top.toFixed(2)}, braked in ${r.stopIn.toFixed(1)}s, coasted ${r.coastIn.toFixed(1)}s, spacing ${r.minGap.toFixed(3)}-${r.maxGap.toFixed(3)}`).join('; '),
  };
}
