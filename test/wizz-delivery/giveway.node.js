/* Traffic has to get through the junctions that have no lights.

   With no signal and no rule, two cars arriving at a crossroads together both
   pulled in, met in the middle, and sat nose to nose until the stuck timer
   lifted one of them off the map. Nothing on screen says "deadlock"; you just
   see cars sitting in the box and then vanishing.

   So run the town's traffic for thirty seconds of the shift's clock (60 steps a
   second) and read the game's own log of cars it had to give up on. Any of those near
   an unsignalled junction fails. In Node, three sets of dice. */
import { createWizz } from '../../wizz-delivery/sim.js';
import { mulberry32 } from '../../lib/rng.js';

export default function () {
  const problems = [], notes = [];
  for (const seed of [1, 2, 3]) {
    const wz = createWizz({ rnd: mulberry32(seed) });
    wz.startShift();
    // Half a second to settle first, as the page version had while its frame loaded: a
    // car placed overlapping another as the town is built is lifted off on the very first
    // step, and that is placement, not a jam at a junction.
    for (let i = 0; i < 30; i++) wz.step(1 / 60);
    const t0 = wz.G.ms;
    for (let i = 0; i < 1800; i++) wz.step(1 / 60);
    const log = wz.stuckLog.filter((e) => e.at >= t0);
    const boxes = wz.crossings || [];
    const atBox = log.filter((e) => boxes.some((b) => Math.hypot(e.x - b.x, e.y - b.y) < b.r + 1.5));
    const where = log.slice(0, 8).map((e) => `${e.why}@${e.x.toFixed(1)},${e.y.toFixed(1)}`).join(' ');
    if (!boxes.length) problems.push(`seed ${seed}: no unsignalled junctions found — crossings is empty`);
    if (atBox.length) problems.push(`seed ${seed}: ${atBox.length} cars given up on at unsignalled junctions`);
    notes.push(`seed ${seed}: ${boxes.length} unsignalled junctions, ${log.length} cars given up on in 30s anywhere${where ? ': ' + where : ''}`);
  }
  return { pass: !problems.length, detail: (problems.length ? problems.join(' | ') + ' | ' : '') + notes.join(' | ') };
}
