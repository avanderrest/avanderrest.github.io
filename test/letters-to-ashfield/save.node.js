/* A saved Ashfield comes back exactly.

   In Node: play three rounds with the bot (cases half done, the gnome perhaps in hand, photos
   taken), serialize, restore into a fresh sim and serialize again: the two must match
   character for character, and both then run on alike: same bag, same people, Marmalade in
   the same place after a minute. The everyday post after the six big rounds comes from the
   dice, so two sims on one seed make the same bag. A save from another version is refused. */
import { createAshfield } from '../../letters-to-ashfield/sim.js';
import { play } from './bot.node.js';

export default function () {
  const problems = [];
  const { w: a } = play({ seed: 5, rounds: 3 });
  const json = JSON.stringify(a.serialize());
  const b = createAshfield({});
  if (!b.restore(JSON.parse(json))) problems.push('restore refused its own save');
  const again = JSON.stringify(b.serialize());
  if (again !== json) {
    let i = 0; while (i < json.length && json[i] === again[i]) i++;
    problems.push(`restored save differs at char ${i}: ...${json.slice(i - 40, i + 40)} vs ...${again.slice(i - 40, i + 40)}`);
  }
  a.restore(JSON.parse(json));
  for (let i = 0; i < 1200; i++) { a.step(0.05); b.step(0.05); }
  const ca = a.cat(), cb = b.cat();
  if (Math.hypot(ca.x - cb.x, ca.z - cb.z) > 1e-6) problems.push('Marmalade is in two places');
  for (const id of Object.keys(a.people)) if (Math.hypot(a.people[id].x - b.people[id].x, a.people[id].z - b.people[id].z) > 1e-6) problems.push(`${id} is in two places`);
  if (JSON.stringify(a.serialize()) !== JSON.stringify(b.serialize())) problems.push('two copies of one save drifted apart');

  // the everyday post is the dice's: same seed, same bag
  const bags = [1, 1, 2].map((seed) => { const { w } = play({ seed, rounds: 6 }); w.collectBag(); return w.S.bag.map((x) => x.to).join(','); });
  if (!bags[0]) problems.push('no everyday bag after round 6');
  if (bags[0] !== bags[1]) problems.push(`seed 1 made two different everyday bags: ${bags[0]} / ${bags[1]}`);

  const c = createAshfield({});
  if (c.restore({ v: 99 })) problems.push('a save from another version was taken');
  return { pass: !problems.length, detail: problems.join('; ') || `round ${a.S.round}, ${a.S.photos.length} photos, cases ${Object.keys(a.S.cases).join(',')}; save ${json.length} chars; everyday bags ${bags.join(' | ')}` };
}
