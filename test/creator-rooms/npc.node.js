/* People live in rooms, not on the grid: they share a cell with a room, travel with a save
   and a link, and leave when the room goes. Royals are one type that turns into a king,
   queen, duke or baron when placed; the look survives saves, links and Undo. */
import { createCastle, decode, decodeAll, encode } from '../../creator-rooms/sim.js';
import { NPC_TYPES, ROYAL_VARIANTS } from '../../creator-rooms/pieces.js';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export default function () {
  const problems = [];
  const c = createCastle({});
  c.place('corridor', 5, 10, 0);
  c.place('hall', 3, 9, 0);
  for (const [x, z] of [[5, 9], [5, 8], [4, 8], [3, 8]]) c.place('corridor', x, z, 0);

  // NPC_TYPES order is packed into share links; a new kind appends at the end, never reorders.
  if (NPC_TYPES.join(',') !== 'guard,royal,merchant,chef,librarian,blacksmith,maid,baker,farmer,innkeeper,tailor,bard,toymaker,child,gardener,painter,builder,stablehand')
    problems.push(`the people in a link changed: ${NPC_TYPES.join(',')}`);
  if (ROYAL_VARIANTS.join(',') !== 'king,queen,duke,baron')
    problems.push(`royal looks changed: ${ROYAL_VARIANTS.join(',')}`);

  if (c.fitsNpc('maid', 12, 12).ok) problems.push('a person stood on bare plate');
  if (!c.fitsNpc('maid', 5, 10).ok) problems.push('a person could not stand in a room');
  c.placeNpc('maid', 5, 10, 1);
  c.placeNpc('guard', 3, 9);
  const random = Math.random;
  try {
    Math.random = () => 0;
    c.placeNpc('royal', 4, 9, 2);
    Math.random = () => 0.6;
    c.placeNpc('royal', 5, 9);
  } finally { Math.random = random; }
  c.placeNpc('merchant', 4, 10, 3);
  c.placeNpc('chef', 3, 8);
  c.placeNpc('blacksmith', 3, 10);
  const looks = [c.npcs[2].v, c.npcs[3].v];   // Undo may reorder the list later
  if (c.npcs.length !== 7) problems.push(`placed ${c.npcs.length} people, wanted 7`);
  if (c.npcs[2].v !== 'king' || c.npcs[3].v !== 'duke')
    problems.push(`royals got ${c.npcs[2].v} and ${c.npcs[3].v}, wanted king and duke`);
  if (!c.npcs.every((n) => n.t !== 'royal' || ROYAL_VARIANTS.includes(n.v)))
    problems.push('a royal was left without a look');
  if (c.npcs.some((n) => n.t !== 'royal' && 'v' in n))
    problems.push('a non-royal was given a crown');
  if (c.fitsNpc('maid', 5, 10).ok) problems.push('two people shared one cell');
  if (c.placeNpc('king', 0, 0) >= 0) problems.push('a variant was placed as its own type');
  if (c.placeNpc('wizard', 0, 0) >= 0) problems.push('an unknown person was added');

  const kept = JSON.parse(JSON.stringify(c.save()));
  if (!same(kept.npcs, c.npcs)) problems.push(`save lost people: ${JSON.stringify(kept.npcs)}`);
  const back = createCastle({ saved: kept });
  if (!same(back.npcs, c.npcs)) problems.push(`restore lost people: ${JSON.stringify(back.npcs)}`);

  const link = c.link();
  const shared = createCastle({ saved: decodeAll(link) });
  if (!same(shared.npcs, c.npcs)) problems.push(`link lost people: ${link}`);
  if (!Array.isArray(decode(link)) || decodeAll(link).pieces.length !== c.pieces.length)
    problems.push('the old piece decoder broke');
  if (c.link() === encode(c.pieces)) problems.push('link carried no people');

  // An old link has a plain turn character for its royal, with no look packed into it.
  const oldLink = encode(c.pieces, [{ t: 'royal', x: 5, z: 10, r: 1 }]);
  try {
    Math.random = () => 0.25;
    const old = createCastle({ saved: decodeAll(oldLink) });
    if (old.npcs.length !== 1 || old.npcs[0].t !== 'royal' || old.npcs[0].r !== 1)
      problems.push(`old link lost its royal: ${JSON.stringify(old.npcs)}`);
    if (old.npcs[0].v !== 'queen') problems.push(`old royal picked ${old.npcs[0].v}, wanted queen`);
  } finally { Math.random = random; }

  c.removeNpc(3, 9);
  if (c.npcs.length !== 6 || c.npcAt(3, 9) >= 0) problems.push('Remove did not take the person away');
  c.undo();
  if (c.npcs.length !== 7 || c.npcs[1].t !== 'guard' || 'v' in c.npcs[1])
    problems.push('Undo did not bring the person back');
  c.removeAt(5, 10);
  if (c.npcs.length !== 6) problems.push('taking a room left a person standing on bare plate');
  c.undo();
  if (c.npcs.length !== 7 || c.pieceAt(5, 10) < 0) problems.push('Undo lost the room or its person');

  return {
    pass: !problems.length,
    detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
      `${c.npcs.length} people in ${kept.pieces.length} pieces; royals ${looks.join(' and ')}; link "${link}"`,
  };
}
