/* You can't get stuck (Amber, 2026-12-04: "it shouldn't be possible to get stuck").

   solve.js explores every state a player can reach in each cave (where the blob is, how
   big, which drips it took, which doors are open, where the boulders lie, and where the wax
   it lost is waiting), then walks back from every state that reaches the glow. A state that
   can be reached but can't get back to the glow is a dead end: too big for every way on with
   nothing to lose a size on, or too small with the wax it needs stranded out of reach.
   The case passes if every cave is explored completely and has no dead ends.

   When it fails, the detail names the first few dead ends: their size, the cell they are
   at, how they got there, and the state before. Usually the fix is in levels.js: spikes in
   a nook beside the path where a blob can arrive too big, or a drip where it can arrive too
   small. Spikes right on the only way through are no good: the wax they knock off lands in
   the passage and you pick it straight back up. */
import { solve } from '../../wax-and-wane/solve.js';
import { LEVELS } from '../../wax-and-wane/sim.js';

export default function () {
  const problems = [], lines = [];
  LEVELS.forEach((L, i) => {
    const r = solve(i, { graph: true, limit: 40000 });
    if (!r.complete) problems.push(`${L.name}: not explored completely (${r.explored} states)`);
    if (r.dead.length) {
      const eg = r.dead.slice(0, 3).map((d) => `size ${d.size} at ${d.cx},${d.cy} via ${d.via}${d.from ? ` from ${d.from.size}@${d.from.cx},${d.from.cy}` : ''}`).join('; ');
      problems.push(`${L.name}: ${r.dead.length} dead ends, e.g. ${eg}`);
    }
    lines.push(`${i + 1} ${L.name} ${r.explored} states`);
  });
  return { pass: !problems.length, detail: (problems.length ? problems.join(' | ') + ' -- ' : '') + 'no dead ends: ' + lines.join('; ') };
}
