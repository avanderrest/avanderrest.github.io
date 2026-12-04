/* The track's height and the solid props (2026-12-04).

   Props are low-poly models now, and every one taller than PROP_SOLID is solid, so the
   rule is: none of them may stand on the track. The only things under it are the stacks a
   ramp rests on and the posts under raised stretches, and a car on the track passes over
   those. And the height has to do what it looks like: each ramp throws a car going flat
   out into the air off its lip, raised stretches hold a car on (nobody falls off the side), and nobody ends up driving
   about underneath them. */
import { createRacers } from '../../toy-racers/sim.js';

export default function () {
  const problems = [];
  const notes = [];
  const base = createRacers({});
  for (const def of base.TRACKS) {
    const tr = base.buildTrack(def);
    // 1. no solid prop on the track
    for (const c of base.solidProps(def, tr)) {
      if (c.under) continue;
      let worst = Infinity;
      for (const p of tr.pts) {
        if (c.top <= p.h + 1) continue;
        worst = Math.min(worst, Math.hypot(c.x - p.x, c.y - p.y) - p.w - c.r);
      }
      if (worst < 4) { problems.push(`${def.id}: ${c.id} is ${Math.round(-worst)} into the track`); break; }
    }
    // 2. a race with every car driven by the AI
    const R = createRacers({}); R.seedDice(3);
    R.setupRace(R.TRACKS.find((t) => t.id === def.id), { laps: 2, cls: 'mid', colour: 'red' });
    const you = R.state.player;
    you.ai = { skill: 1, nerve: 0.5, line: 0, rubber: 0, t: 0 }; you.isPlayer = false;
    R.state.countdown = 0;
    const ramps = def.nodes.filter((n) => n[3] === 'ramp' && n[4]).length;
    const maxH = Math.max(...tr.pts.map((p) => p.h));
    let jumps = 0, wasAir = false, under = 0, offRaised = 0;
    for (let i = 0; i < 120 * 30; i++) {
      R.tick(R.STEP);
      for (const c of R.state.cars) {
        const p = tr.pts[c.si];
        if (!c.onTrack && !c.air && p.h > 12 && Math.abs(c.off) < p.w) under++;
        if (c.air && p.h > 6 && Math.abs(c.off) > p.w) offRaised++;   // fallen over the side
      }
      if (you.air && !wasAir) jumps++;
      wasAir = you.air;
    }
    if (ramps && jumps < 1) problems.push(`${def.id}: the ramp never threw the car into the air`);
    if (under) problems.push(`${def.id}: ${under} car-steps spent under raised track`);
    if (offRaised) problems.push(`${def.id}: ${offRaised} car-steps falling off the side of raised track`);
    notes.push(`${def.id} up to ${Math.round(maxH)}, ${jumps} jumps`);
  }
  return { pass: !problems.length, detail: problems.length ? problems.join('; ') : notes.join('; ') };
}
