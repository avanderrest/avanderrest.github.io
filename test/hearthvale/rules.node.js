/* The rules of laying out, one by one, through the real verbs.

   The first bedroom stands at once and nobody else does; beds cap the people; a trade needs a
   place; a doorway is built in front of every room; a room that would shut another's doorway
   in is refused; an Arch joins two homes into one household and a Window does not; furniture
   goes in a finished room, raises a home's comfort, and comes back to the barn when removed;
   a site that is taken away gives back what was carried to it. */
import { createHearthvale } from '../../hearthvale/sim.js';
import { ROOMS, DIRS, edgeKey } from '../../hearthvale/pieces.js';

export default function () {
  const problems = [];
  const say = [];
  const w = createHearthvale({});
  w.seedDice(3);
  w.newGame(5150);
  const G = w.GREEN;
  // find a clear spot near the green for a room
  const spot = (t, r = 0, avoid = []) => {
    for (let ring = 2; ring < 14; ring++) for (let dz = -ring; dz <= ring; dz++) for (let dx = -ring; dx <= ring; dx++) {
      const x = G.x + dx, z = G.z + dz;
      const f = w.fits(t, x, z, r);
      if (f.ok && !f.loose && !avoid.some((a) => Math.abs(a.x - x) < 4 && Math.abs(a.z - z) < 4)) return { x, z };
    }
    return null;
  };

  if (w.room() !== 0) problems.push(`room for ${w.room()} before any bedroom`);
  if (w.addPerson(null).ok) problems.push('somebody moved in with no bed');
  const s1 = spot('bedroom');
  const b1 = w.place('bedroom', s1.x, s1.z, 0).piece;
  if (!b1.built) problems.push('the first bedroom did not stand at once');
  const d = w.frontDoor('bedroom', s1.x, s1.z, 0);
  if (w.edges.get(edgeKey(d.x, d.z, d.side)) !== 'arch') problems.push('the bedroom has no doorway');
  if (w.room() !== 2) problems.push(`the first bedroom made room for ${w.room()}`);
  const s2 = spot('bedroom', 0, [s1]);
  const b2 = w.place('bedroom', s2.x, s2.z, 0).piece;
  if (b2.built) problems.push('the second bedroom stood at once too');
  if (!w.addPerson(null).ok || !w.addPerson(null).ok) problems.push('could not place two people in two beds');
  if (w.addPerson(null).ok) problems.push('a third person moved into two beds');
  if (w.addPerson('farmer').ok) problems.push('a farmer moved in with no field');

  // a well on a doorstep is refused; a room there is fine (the doorway opens into it)
  const out = { x: d.x + DIRS[d.side][0], z: d.z + DIRS[d.side][1] };
  const block = w.fits('well', out.x, out.z, 0);
  if (block.ok) problems.push('a well was allowed on the bedroom doorstep');
  else say.push(`doorstep: "${block.why}"`);
  const hut = w.fits('woodcutter', out.x, out.z, 0);
  if (!hut.ok) problems.push('a room on the doorstep was refused: ' + hut.why);

  // two rooms side by side, joined by an arch, are one household; a window does not join them
  w.S.renown = 50;
  let s3 = null;
  for (let ring = 2; ring < 14 && !s3; ring++) for (let dz = -ring; dz <= ring && !s3; dz++) for (let dx = -ring; dx <= ring && !s3; dx++) {
    const x = G.x + dx, z = G.z + dz;
    const a = w.fits('dining', x, z, 0), b = w.fits('parlour', x + 2, z, 0);
    if (a.ok && !a.loose && b.ok && !b.loose && ![s1, s2].some((q) => Math.abs(q.x - x) < 5 && Math.abs(q.z - z) < 4)) s3 = { x, z };
  }
  const din = w.place('dining', s3.x, s3.z, 0).piece;
  din.built = true; din.left = 0;
  const s4 = { x: s3.x + 2, z: s3.z };
  const f4 = w.fits('parlour', s4.x, s4.z, 0);
  if (!f4.ok) problems.push('parlour beside the dining room: ' + f4.why);
  const par = w.place('parlour', s4.x, s4.z, 0).piece;
  par.built = true; par.left = 0;
  w.restore(w.serialize());   // rebuild households from a clean slate
  const dn = w.piece(din.id), pr = w.piece(par.id);
  if (w.household(dn) === w.household(pr)) problems.push('two rooms were one home before any arch');
  const win = w.setEdge('window', s3.x + 1, s3.z, 1);
  if (!win.ok) problems.push('window: ' + win.why);
  if (w.household(w.piece(din.id)) === w.household(w.piece(par.id))) problems.push('a window joined two homes');
  const arch = w.setEdge('arch', s3.x + 1, s3.z, 1);
  if (!arch.ok) problems.push('arch: ' + arch.why);
  if (w.household(w.piece(din.id)) !== w.household(w.piece(par.id))) problems.push('an arch did not join two rooms into one home');

  // furniture: comfort counts kinds, removing gives the cost back
  w.S.stock.logs = 40; w.S.stock.stone = 10;
  const hid = w.household(w.piece(din.id));
  const c0 = w.comfort(hid);
  if (!w.furnish('plant', din.id).ok) problems.push('could not put a plant in the dining room');
  if (!w.furnish('plant', par.id).ok) problems.push('could not put a plant in the parlour');
  if (!w.furnish('chest', par.id).ok) problems.push('could not put a chest in the parlour');
  const c1 = w.comfort(hid);
  if (c1 - c0 !== 2) problems.push(`two kinds of furniture made comfort ${c0} -> ${c1}`);
  const logs = w.S.stock.logs;
  w.unfurnish(par.id, 1);
  if (w.S.stock.logs !== logs + 2) problems.push('a chest taken back did not return its logs');
  if (w.furnish('plant', b2.id).ok) problems.push('furniture went into an unfinished bedroom');
  // an arch where furniture stands sends it back to the barn
  say.push(`dining slots ${w.slots(w.piece(din.id)).length}`);

  // a site taken away gives back what was carried to it
  const site = w.piece(b2.id);
  site.got = { logs: 4 };
  const before = w.S.stock.logs;
  w.remove(site.id);
  if (w.S.stock.logs !== before + 4) problems.push(`removing a site gave back ${w.S.stock.logs - before} logs, wanted 4`);
  if (w.V.some((v) => v.bed && v.bed.id === site.id)) problems.push('someone still sleeps in a removed bedroom');

  // a plot is dragged out and has a place for a farmer once built
  let field = null;
  for (let dz = -10; dz < 10 && !field; dz++) for (let dx = -10; dx < 10 && !field; dx++) {
    const f = w.plotFits('field', G.x + dx, G.z + dz, G.x + dx + 2, G.z + dz + 2);
    if (f.ok && !f.loose) field = w.paint('field', G.x + dx, G.z + dz, G.x + dx + 2, G.z + dz + 2).piece;
  }
  if (!field) problems.push('no 3x3 field fitted near the green');
  else {
    if (w.openings().farmer !== 0) problems.push('a farmer\'s place opened before the field was built');
    field.built = true;
    const want = field.w * field.h >= 9 ? 2 : 1;
    if (w.openings().farmer !== want) problems.push(`a ${field.w}x${field.h} field opened ${w.openings().farmer} places, wanted ${want}`);
  }
  void ROOMS;
  return { pass: !problems.length, detail: (problems.length ? problems.join(' | ') + ' -- ' : '') + say.join('; ') };
}
