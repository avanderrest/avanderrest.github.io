/* A saved Driftwood Lake comes back exactly, and a seed is a place.

   In Node: live five days with the bot, serialize, restore into a fresh sim and serialize
   again: the two must match character for character, and both must then run on alike under
   the same dice. Two new games on one seed lay out the same lake, path and woods; another
   seed does not. A save from another version is refused rather than half-loaded. */
import { createDriftwood } from '../../driftwood-lake/sim.js';
import { live } from './bot.node.js';

const land = (w) => Array.from(w.ground).join('') + '|' + w.things.map((o) => o.k + (o.sp || '') + o.x + ',' + o.z).join(';');

export default function () {
  const problems = [];
  const { w: a } = live(777, 5);
  const json = JSON.stringify(a.serialize());

  const b = createDriftwood({});
  if (!b.restore(JSON.parse(json))) problems.push('restore refused its own save');
  const again = JSON.stringify(b.serialize());
  if (again !== json) {
    let i = 0; while (i < json.length && json[i] === again[i]) i++;
    problems.push(`restored save differs at char ${i}: ...${json.slice(i - 50, i + 50)} vs ...${again.slice(i - 50, i + 50)}`);
  }
  if (land(a) !== land(b)) problems.push('the restored land is laid out differently');

  // both carry on alike from here (a restore drops the queue and the hikers on the path)
  a.restore(JSON.parse(json));
  a.seedDice(9); b.seedDice(9);
  for (let i = 0; i < 3000; i++) { a.step(0.25); b.step(0.25); }
  const sa = JSON.stringify(a.serialize()), sb = JSON.stringify(b.serialize());
  if (sa !== sb) problems.push('two copies of one save drifted apart under the same dice');

  // a seed is a place
  const v1 = createDriftwood({}), v2 = createDriftwood({}), v3 = createDriftwood({});
  v1.seedDice(1); v2.seedDice(2); v3.seedDice(1);
  v1.newGame(4242); v2.newGame(4242); v3.newGame(4243);
  if (land(v1) !== land(v2)) problems.push('seed 4242 laid out two different places');
  if (land(v1) === land(v3)) problems.push('seeds 4242 and 4243 gave the same place');

  const c = createDriftwood({});
  if (c.restore({ v: 99 })) problems.push('a save from another version was taken');

  return {
    pass: !problems.length,
    detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
      `round trip on day ${a.day()} with ${a.things.length} things, ${a.builds().length} builds, $${a.S.money} (${json.length} chars); seed 4242 gave the same place twice`,
  };
}
