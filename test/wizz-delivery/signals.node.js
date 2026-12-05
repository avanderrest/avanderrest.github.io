/* Traffic signals have to be obeyed, by the traffic and by the till.

   The phasing itself is checked in maps.node.js — this is about behaviour, which is
   the part that cannot be seen in a screenshot and breaks quietly. Two claims:

   1. No NPC car crosses a stop line while its signal is red. The hold is easy
      to get subtly wrong, because the same code path that keeps a car waiting
      also runs the stuck-car timer that teleports a car which has been still
      for four seconds — a queue at a red is exactly that, so an unguarded hold
      makes cars vanish from the front of the queue instead of stopping.
   2. The player is charged for running one. Nothing else in the game reads
      `redLights`, so a broken fine is invisible until someone checks the books.

   Driven in Node on the town, whose curved junctions work their approach geometry out
   from the road curves, at 60 steps a second; three sets of dice. */
import { createWizz } from '../../wizz-delivery/sim.js';
import { mulberry32 } from '../../lib/rng.js';

function run(seed) {
  const wz = createWizz({ rnd: mulberry32(seed) });
  wz.startShift();
  const { car, traffic, ST } = wz;
  const problems = [];
  const tick = () => wz.step(1 / 60);
  const js = wz.junctions;
  if (!js.length) return { problems: ['no signalised junctions on the town map'], note: '' };

  // ---- 1. nobody jumps a red ----
  // Don't wait for a car to wander into a junction: park one on each approach, pointed
  // at its stop line, and watch what it does.
  const park = (t, arm) => {
    t.curve = null;
    t.wait = 0;
    t.x = arm.x - arm.ux * 1.0;
    t.y = arm.y - arm.uy * 1.0;
    t.dirX = Math.round(arm.ux); t.dirY = Math.round(arm.uy);
    t.previous = null;
    t.target = { x: arm.x + arm.ux * 2.5, y: arm.y + arm.uy * 2.5 };
    t.heading = Math.atan2(arm.ux, -arm.uy);
  };
  const j0 = js[0];
  const staged = [];
  for (let i = 0; i < Math.min(j0.arms.length, traffic.length); i++) {
    park(traffic[i], j0.arms[i]);
    staged.push({ t: traffic[i], arm: j0.arms[i] });
  }

  let jumped = 0, heldFrames = 0, released = 0;
  const wasReleased = new Set();
  // 160 looks, three frames apart (about what the page's frames gave the in-page version)
  for (let sample = 0; sample < 160; sample++) {
    for (const s of staged) {
      const red = wz.armState(j0, s.arm) !== 'green';
      const gap = wz.armGap(s.arm, s.t.x, s.t.y);
      if (red && gap < -0.25 && !wasReleased.has(s.arm)) jumped++;
      if (red && gap > 0.02 && gap < 1.15) heldFrames++;
      if (!red && gap < -0.25) { if (!wasReleased.has(s.arm)) released++; wasReleased.add(s.arm); }
    }
    tick(); tick(); tick();
  }
  if (jumped) problems.push(jumped + ' looks show an NPC past a stop line that was not green');
  if (!heldFrames) problems.push('no car was ever seen waiting at a red — the hold is not engaging');
  if (!released) problems.push('no car ever pulled away on green — the hold never lets go');

  // ---- 2. the player is fined for running one ----
  // Find an approach that is red, put the car just short of its line doing a sensible
  // speed, then carry it across. Two frames: the watcher needs to see the car short of
  // the line before it sees it past.
  let fined = false, tried = 0;
  for (let attempt = 0; attempt < 400 && !fined; attempt++) {
    const arm = j0.arms.find((a) => wz.armState(j0, a) === 'red');
    if (!arm) { tick(); continue; }
    tried++;
    const before = ST.redLights;
    car.h = Math.atan2(arm.ux, -arm.uy); car.v = 1.4;
    car.x = arm.x - arm.ux * 0.55; car.y = arm.y - arm.uy * 0.55;
    tick();
    if (wz.armState(j0, arm) !== 'red') continue;   // it changed under us; try again
    car.v = 1.4;
    car.x = arm.x + arm.ux * 0.5; car.y = arm.y + arm.uy * 0.5;
    tick();
    if (ST.redLights > before) fined = true;
  }
  if (!fined) problems.push('drove the player across a red stop line ' + tried + ' times and was never fined');
  return {
    problems,
    note: heldFrames + ' looks waiting at red, ' + released + ' approaches released on green, ' + jumped + ' reds jumped'
      + (fined ? ', fined for running one' : ''),
  };
}

export default function () {
  const problems = [], notes = [];
  for (const seed of [1, 2, 3]) {
    const r = run(seed);
    problems.push(...r.problems.map((p) => 'seed ' + seed + ': ' + p));
    notes.push('seed ' + seed + ': ' + r.note);
  }
  return { pass: !problems.length, detail: (problems.length ? problems.join('; ') + ' | ' : '') + notes.join(' | ') };
}
