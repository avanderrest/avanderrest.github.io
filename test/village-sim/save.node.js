/* A saved village comes back exactly, and a seed is a village.

   In Node: lay out a cottage, a grocer and an allotment, hire, and run two days. Serialize,
   restore into a fresh sim, serialize again: the two must match character for character.
   Then both run on alike under the same dice. Two new games on one seed lay out the same
   ground and trees; a different seed does not, which is what makes a #seed= link worth
   sending. */
import { createVillage } from '../../village-sim/sim.js';

const lay = (w) => Array.from(w.ground).join('') + '|' + Array.from(w.obst).join('');

function firstPlace(w, kind, wd, ht) {
  for (let r = 0; r < 20; r++) for (let y = w.LANE_Y - 1 - r; y <= w.LANE_Y + 2 + r; y++) for (let x = w.GREEN.x + 4 - r; x <= w.GREEN.x + 4 + r; x++) {
    if (!w.whyNot(kind, x, y, wd, ht)) { w.build(kind, x, y, wd, ht); const p = w.P[w.P.length - 1]; w.pathToDoor(p); return p; }
  }
  return null;
}

export default function () {
  const problems = [];
  const a = createVillage({});
  a.seedDice(5);
  a.newGame(4242);
  const places = [firstPlace(a, 'cottage', 4, 5), firstPlace(a, 'grocer', 4, 4), firstPlace(a, 'allotment', 5, 5)];
  if (places.some((p) => !p)) problems.push('could not lay out the first three places');
  a.living().forEach((v, i) => places[i] && a.hire(v, places[i]));
  for (let i = 0; i < 48 * 20; i++) a.step(0.5);
  const json = JSON.stringify(a.serialize());

  const b = createVillage({});
  b.restore(JSON.parse(json));
  const again = JSON.stringify(b.serialize());
  if (again !== json) problems.push(`restored village saves differently (${again.length} vs ${json.length} chars)`);

  // both carry on alike from here (a fresh restore drops paths and half-done tasks, so put a on the same footing)
  a.restore(JSON.parse(json));
  a.seedDice(9); b.seedDice(9);
  for (let i = 0; i < 600; i++) { a.step(0.5); b.step(0.5); }
  const sa = JSON.stringify(a.serialize()), sb = JSON.stringify(b.serialize());
  if (sa !== sb) problems.push('two copies of one save drifted apart under the same dice');

  // a seed is a village
  const v1 = createVillage({}), v2 = createVillage({}), v3 = createVillage({});
  v1.seedDice(1); v2.seedDice(2); v3.seedDice(1);
  v1.newGame(31337); v2.newGame(31337); v3.newGame(31338);
  if (lay(v1) !== lay(v2)) problems.push('seed 31337 laid out two different villages');
  if (lay(v1) === lay(v3)) problems.push('seeds 31337 and 31338 gave the same village');

  const s = JSON.parse(json);
  return {
    pass: !problems.length,
    detail: (problems.length ? problems.join('; ') + '; ' : '') +
      `save is ${json.length} chars after two days: ${s.people.length} people, ${s.places.filter(Boolean).length} places, ${s.crates.length} crates, purse £${Math.round(s.S.purse)}`,
  };
}
