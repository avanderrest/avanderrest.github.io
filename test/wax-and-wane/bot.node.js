/* Every cave can be finished, and finished with three stars, through the real physics.

   solve.js searches each cave (drips, squeezes, spikes, cold and lava, valves, boulders) for
   the biggest blob that can reach the glow, then play() steers a real sim along that plan the way a player
   would: no teleporting, every squeeze pushed into, every current swum against. A cave
   passes if the search finds a way, the best way gives three stars (arriving need + 2 or
   bigger), and the sim really gets there. The detail prints each cave's best size, the
   sizes other routes end at, and how long the bot took in game time. */
import { solve, play } from '../../wax-and-wane/solve.js';
import { LEVELS } from '../../wax-and-wane/sim.js';

export default function () {
  const problems = [], lines = [];
  LEVELS.forEach((L, i) => {
    const s = solve(i);
    if (!s.ok) { problems.push(`${L.name}: no way to the glow`); return; }
    if (s.best < L.need + 2) problems.push(`${L.name}: three stars out of reach (best ${s.best}, need ${L.need})`);
    const p = play(i, s.plan);
    if (!p.ok) problems.push(`${L.name}: the bot could not follow the plan: ${p.why}`);
    else if (p.size !== s.best) problems.push(`${L.name}: planned ${s.best}, arrived ${p.size}`);
    lines.push(`${i + 1} ${L.name} ${p.size}/${L.need} (${s.finals.join(',')}) ${p.time.toFixed(0)}s`);
  });
  return { pass: !problems.length, detail: (problems.length ? problems.join(' | ') + ' -- ' : '') + lines.join('; ') };
}
