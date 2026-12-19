/* A saved Hearthvale comes back exactly, and a seed is a place.

   In Node: grow a village for four days with the bot, serialize, restore into a fresh sim and
   serialize again: the two must match character for character, and both must then run on alike
   under the same dice. One seed is one place — the lake, its islands, the woods and the rocks
   come from the seed alone — and a different seed is a different place. A save taken while a
   villager is afloat comes back with them afloat again (mid-lake), and the fisher goes on
   rowing the catch home. An old or foreign save is refused, not half-loaded. */
import { createHearthvale } from '../../hearthvale/sim.js';
import { FW, FH } from '../../hearthvale/world.js';
import { grow } from './bot.node.js';

const place = (w) => Array.from(w.world.landFine).join('') + '|' + Array.from(w.nature).join('');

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

  // both carry on alike from here (a restore resets what is not saved: routes, half-done tasks)
  a.restore(JSON.parse(json));
  a.seedDice(9); b.seedDice(9);
  for (let i = 0; i < 2000; i++) { a.step(0.25); b.step(0.25); }
  const sa = JSON.stringify(a.serialize()), sb = JSON.stringify(b.serialize());
  if (sa !== sb) problems.push('two copies of one save drifted apart under the same dice');

  // a seed is a place
  const v1 = createHearthvale({}), v2 = createHearthvale({}), v3 = createHearthvale({});
  v1.seedDice(1); v2.seedDice(2); v3.seedDice(1);
  v1.newGame(4242); v2.newGame(4242); v3.newGame(4243);
  if (place(v1) !== place(v2)) problems.push('seed 4242 laid out two different places');
  if (place(v1) === place(v3)) problems.push('seeds 4242 and 4243 gave the same place');

  // an old or foreign save is refused, not half-loaded
  const c = createHearthvale({});
  if (c.restore({ v: 99 })) problems.push('a save from another version was taken');
  if (c.restore({ v: 1, seed: 4 })) problems.push('a save from the old game was taken');
  if (c.restore(null) || c.restore({})) problems.push('a broken save was taken');

  // a save taken while someone is afloat comes back with them afloat, and the fisher resumes
  const f = createHearthvale({});
  f.seedDice(4);
  f.newGame(2026);
  // the first home goes up at once while nobody lives here (the empty start), and then a
  // boathouse, stood up by hand (the tests are about saving, not building)
  const homeSpot = (() => {
    for (let ring = 1; ring <= 10; ring++) for (let dz = -ring; dz <= ring; dz++) for (let dx = -ring; dx <= ring; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
      for (let r = 0; r < 4; r++) {
        const t = f.fits('bedroom', f.GREEN.x + dx, f.GREEN.z + dz, r);
        if (t.ok && !t.loose) return { x: f.GREEN.x + dx, z: f.GREEN.z + dz, r };
      }
    }
    return null;
  })();
  if (!homeSpot) problems.push('no spot for a bedroom in the save test');
  else if (!f.place('bedroom', homeSpot.x, homeSpot.z, homeSpot.r).ok) problems.push('the first bedroom was refused');
  const spot = (() => {
    for (let ring = 1; ring <= 10; ring++) for (let dz = -ring; dz <= ring; dz++) for (let dx = -ring; dx <= ring; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
      for (let r = 0; r < 4; r++) {
        const t = f.fits('boathouse', f.GREEN.x + dx, f.GREEN.z + dz, r);
        if (t.ok && !t.loose) return { x: f.GREEN.x + dx, z: f.GREEN.z + dz, r };
      }
    }
    return null;
  })();
  if (!spot) problems.push('no spot for a boathouse in the save test');
  else {
    const boat = f.place('boathouse', spot.x, spot.z, spot.r).piece;
    boat.built = true; boat.left = 0;
    const fisher = f.placePerson('fisher');
    if (!fisher.ok) problems.push('no fisher could be placed: ' + fisher.why);
    else {
      // run to a moment the fisher is afloat mid-lake, then save under them
      let saved = null;
      for (let i = 0; i < 2 * 24 * 120 && !saved; i++) {
        f.step(0.25);
        if (fisher.v.afloat && fisher.v.task && fisher.v.task.k === 'fish') saved = f.serialize();
      }
      if (!saved) problems.push(`the fisher never rowed out in two days (task ${fisher.v.task && fisher.v.task.k})`);
      else {
        const mid = { x: fisher.v.x, z: fisher.v.z };
        const g = createHearthvale({});
        if (!g.restore(saved)) problems.push('the afloat save was refused');
        else {
          const same = g.V.find((q) => q.id === fisher.v.id);
          if (!same) problems.push('the fisher did not come back in the save');
          else {
            // they are saved dry (a restore resets what is not saved), but still out on the
            // water, and they go on rowing: afloat again soon, with the catch to show for it
            const near = Math.hypot(same.x - mid.x, same.z - mid.z) < 3;
            let afloatAgain = false, fishEver = (g.S.stock.fish || 0) > 0;
            for (let i = 0; i < 2 * 24 * 120 && !(afloatAgain && fishEver); i++) {
              g.step(0.25);
              if (same.afloat) afloatAgain = true;
              if ((g.S.stock.fish || 0) > 0) fishEver = true;
            }
            if (!near) problems.push(`the saved fisher came back at ${same.x.toFixed(0)},${same.z.toFixed(0)}, not mid-lake (${mid.x.toFixed(0)},${mid.z.toFixed(0)})`);
            if (!afloatAgain) problems.push('the fisher never went afloat again after the restore');
            if (!fishEver) problems.push('no fish ever reached the stores after the restore');
          }
        }
      }
    }
  }
  void FH;
  return {
    pass: !problems.length,
    detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
      `round trip on day ${a.S.day} with ${a.V.length} villagers and ${a.P.length} pieces (${json.length} chars); seed 4242 gave the same place twice`,
  };
}
