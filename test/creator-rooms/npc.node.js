/* People live in rooms, not on the grid: they share a cell with a room, travel with a save
   and a link, and leave when the room goes. Remove takes a person before the room, and
   Undo brings them back. */
import { createCastle, decode, decodeAll } from '../../creator-rooms/sim.js';
import { NPC_TYPES } from '../../creator-rooms/pieces.js';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export default function () {
  const problems = [];
  const c = createCastle({});
  c.place('corridor', 5, 10, 0);
  c.place('hall', 3, 9, 0);

  if (c.fitsNpc('villager', 12, 12).ok) problems.push('a person stood on bare plate');
  if (!c.fitsNpc('villager', 5, 10).ok) problems.push('a person could not stand in a room');
  c.placeNpc('villager', 5, 10, 1);
  c.placeNpc('guard', 3, 9);
  c.placeNpc('royal', 4, 9, 2);
  c.placeNpc('merchant', 4, 10, 3);
  if (c.npcs.length !== 4) problems.push(`placed ${c.npcs.length} people, wanted 4`);
  if (c.fitsNpc('villager', 5, 10).ok) problems.push('two people shared one cell');
  if (c.placeNpc('king', 5, 9) >= 0) problems.push('an unknown person was added');

  const kept = JSON.parse(JSON.stringify(c.save()));
  if (!same(kept.npcs, c.npcs)) problems.push(`save lost people: ${JSON.stringify(kept.npcs)}`);
  const back = createCastle({ saved: kept });
  if (!same(back.npcs, c.npcs)) problems.push(`restore lost people: ${JSON.stringify(back.npcs)}`);

  const link = c.link();
  const shared = createCastle({ saved: decodeAll(link) });
  if (!same(shared.npcs, c.npcs)) problems.push(`link lost people: ${link}`);
  if (!Array.isArray(decode(link)) || decodeAll(link).pieces.length !== 2) problems.push('the old piece decoder broke');
  if (same(c.link(), encodeWithoutNpcs(c))) problems.push('link carried no people');

  c.removeNpc(3, 9);
  if (c.npcs.length !== 3 || c.npcAt(3, 9) >= 0) problems.push('Remove did not take the person away');
  c.undo();
  if (c.npcs.length !== 4 || c.npcs[1].t !== 'guard') problems.push('Undo did not bring the person back');
  c.removeAt(5, 10);
  if (c.npcs.length !== 3) problems.push('taking a room left a person standing on bare plate');
  c.undo();
  if (c.npcs.length !== 4 || c.pieceAt(5, 10) < 0) problems.push('Undo lost the room or its person');
  if (NPC_TYPES.length < 4) problems.push('there are not enough kinds of person');

  return {
    pass: !problems.length,
    detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
      `${c.npcs.length} people in ${kept.pieces.length} pieces; link "${link}"; removed and restored a person and a room`,
  };
}

function encodeWithoutNpcs(castle) {
  return castle.pieces.map((p) => ['gate', 'corridor', 'corner', 'hall', 'junction', 'crossing', 'hidden_door', 'arch'].indexOf(p.t)
    .toString(36) + [p.x, p.z, p.y || 0, p.r].map((n) => n.toString(36)).join('')).join('');
}
