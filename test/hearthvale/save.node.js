/* A saved Hearthvale comes back exactly, and a seed is a valley.

   In Node: grow a village for four days with the bot, serialize, restore into a fresh sim
   and serialize again: the two must match character for character, and both must then run
   on alike under the same dice. Two new games on one seed lay out the same valley (river,
   trees, rocks) and a different seed does not; that is what makes a #seed= link worth sending. */
import { createHearthvale } from '../../hearthvale/sim.js';
import { grow } from './bot.node.js';

const valley = (w) => Array.from(w.ground).join('') + '|' + Array.from(w.nature).join('');

export default function () {
  const problems = [];
  const { w: a } = grow(777, 4, 5);
  const json = JSON.stringify(a.serialize());

  const b = createHearthvale({});
  if (!b.restore(JSON.parse(json))) problems.push('restore refused its own save');
  const again = JSON.stringify(b.serialize());
  if (again !== json) {
    let i = 0; while (i < json.length && json[i] === again[i]) i++;
    problems.push(`restored village saves differently at char ${i}: ...${json.slice(i - 40, i + 40)} vs ...${again.slice(i - 40, i + 40)}`);
  }

  // both carry on alike from here (a restore resets what is not saved: paths, half-done tasks)
  a.restore(JSON.parse(json));
  a.seedDice(9); b.seedDice(9);
  for (let i = 0; i < 2000; i++) { a.step(0.25); b.step(0.25); }
  const sa = JSON.stringify(a.serialize()), sb = JSON.stringify(b.serialize());
  if (sa !== sb) problems.push('two copies of one save drifted apart under the same dice');

  // a seed is a valley
  const v1 = createHearthvale({}), v2 = createHearthvale({}), v3 = createHearthvale({});
  v1.seedDice(1); v2.seedDice(2); v3.seedDice(1);
  v1.newGame(4242); v2.newGame(4242); v3.newGame(4243);
  if (valley(v1) !== valley(v2)) problems.push('seed 4242 laid out two different valleys');
  if (valley(v1) === valley(v3)) problems.push('seeds 4242 and 4243 gave the same valley');

  // an old or foreign save is refused, not half-loaded
  const c = createHearthvale({});
  if (c.restore({ v: 99 })) problems.push('a save from another version was taken');

  return {
    pass: !problems.length,
    detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
      `round trip on day ${a.S.day} with ${a.V.length} villagers and ${a.P.length} pieces (${json.length} chars); seed 4242 gave the same valley twice`,
  };
}
