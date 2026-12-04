/* A saved Reedwater comes back exactly, and a seed is a place.

   In Node: live five days with the bot, serialize, restore into a fresh sim and serialize
   again: the two must match character for character, and both must then run on alike under
   the same dice. Two new games on one seed lay out the same lake, path and woods; another
   seed does not. A save from another version is refused rather than half-loaded. */
import { createReedwater } from '../../reedwater/sim.js';
import { live } from './bot.node.js';

const land = (w) => Array.from(w.ground).join('') + '|' + w.things.map((o) => o.k + (o.sp || '') + o.x + ',' + o.z).join(';');

export default function () {
  const problems = [];
  const { w: a } = live(777, 5);
  const json = JSON.stringify(a.serialize());

  const b = createReedwater({});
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
  const v1 = createReedwater({}), v2 = createReedwater({}), v3 = createReedwater({});
  v1.seedDice(1); v2.seedDice(2); v3.seedDice(1);
  v1.newGame(4242); v2.newGame(4242); v3.newGame(4243);
  if (land(v1) !== land(v2)) problems.push('seed 4242 laid out two different places');
  if (land(v1) === land(v3)) problems.push('seeds 4242 and 4243 gave the same place');

  const c = createReedwater({});
  if (c.restore({ v: 99 })) problems.push('a save from another version was taken');

  // a save made out in the boat, with litter in the hold and ducklings following, comes back afloat
  const { w: e } = live(4242, 13);
  if (!e.has('boat')) problems.push('no boat by day 13 to test a save afloat');
  else {
    if (!e.P.inBoat) { e.cancel(); e.clearQueue(); e.act('row', e.builds('boat')[0].id); for (let i = 0; i < 400 && !e.P.inBoat; i++) e.step(0.1); }
    if (!e.P.inBoat) problems.push('could not get in the boat');
    // out into open water, and row a little
    let open = null;
    for (let z = 4; z < e.H - 4 && !open; z++) for (let x = 20; x < e.W - 20 && !open; x++) if (e.sdAt(x + 0.5, z + 0.5) > 8) open = { x: x + 0.5, z: z + 0.5 };
    e.P.x = open.x; e.P.z = open.z;
    e.row({ L: true, R: true }); for (let i = 0; i < 60; i++) e.step(0.05);
    e.row({}); for (let i = 0; i < 30; i++) e.step(0.05);      // let the last stroke finish
    e.S.hold.push('bottle', 'tyre');
    const hold = e.S.hold.join();
    const y = e.S.young.find((q) => q.state === 'lost');
    if (y) { y.state = 'follow'; e.S.chain.push(y.id); }
    const sj = JSON.stringify(e.serialize());
    const f = createReedwater({});
    if (!f.restore(JSON.parse(sj))) problems.push('the afloat save was refused');
    else {
      if (!f.P.inBoat || !f.P.b) problems.push('restored ashore, not in the boat');
      if (f.S.hold.join() !== hold) problems.push('the hold came back as ' + f.S.hold.join());
      if (y && !f.S.chain.includes(y.id)) problems.push('the following duckling was lost on restore');
      if (JSON.stringify(f.serialize()) !== sj) problems.push('the afloat save does not round-trip');
      // the restored boat rows as the original does (turn away with one oar, then back water)
      const x0 = f.P.x, z0 = f.P.z;
      for (const q of [e, f]) { q.seedDice(5); for (let i = 0; i < 120; i++) { q.row(i < 60 ? { R: true } : { back: true }); q.step(0.05); } q.row({}); }
      const moved = Math.hypot(f.P.x - x0, f.P.z - z0), apart = Math.hypot(f.P.x - e.P.x, f.P.z - e.P.z);
      if (moved < 1) problems.push(`the restored boat will not row (moved ${moved.toFixed(2)})`);
      if (apart > 0.3) problems.push(`the restored boat rowed ${apart.toFixed(2)} away from the original`);
    }
  }

  return {
    pass: !problems.length,
    detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
      `round trip on day ${a.day()} with ${a.things.length} things, ${a.builds().length} builds, $${a.S.money} (${json.length} chars); seed 4242 gave the same place twice`,
  };
}
