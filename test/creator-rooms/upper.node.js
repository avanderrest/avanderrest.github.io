/* The second storey is real: a room upstairs sits on a room below it, has its own walls
   and arches, and can be walked into from the stair landing. Saving and links keep the
   storey on every piece. Taking away the room below takes the rooms and wall tools it
   carried with it, and Undo puts them back. */
import { createCastle, CELL, encode, decode } from '../../creator-rooms/sim.js';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const edge = (L, axis, gx, gz) => L.edges.find((e) => e.axis === axis && e.gx === gx && e.gz === gz);

export default function () {
  const problems = [];
  const c = createCastle({});

  if (c.place('corridor', 0, 0, 0, 1) >= 0 || c.fits('corridor', 0, 0, 0, 1).why !== 'there is no room below')
    problems.push('a room upstairs was allowed with no room under it');

  c.place('corridor', 5, 10, 0);        // ground: start, stair and a room to build above
  c.place('stairs', 6, 10, 0);
  c.place('arch', 6, 10, 0);
  c.place('corner', 5, 9, 2);
  c.place('corridor', 4, 10, 0);        // another supported cell, for the stair check

  if (c.place('corridor', 5, 10, 0, 1) < 0 || c.place('corridor', 5, 9, 0, 1) < 0)
    problems.push(`the upper rooms would not sit on the ground rooms: ${c.text()}`);
  if (c.pieces.filter((p) => p.y === 1).length !== 2)
    problems.push(`the upper rooms kept the wrong storey: ${JSON.stringify(c.pieces)}`);
  if (!c.fits('stairs', 4, 10, 0, 1).ok)
    problems.push(`a stair would not fit on the second storey: ${c.fits('stairs', 4, 10, 0, 1).why}`);
  if (c.place('corridor', 6, 10, 0, 1) >= 0)
    problems.push('an upper room was allowed on the stair landing');

  const sealedLanding = edge(c.layout(1), 'v', 6, 10);
  if (!sealedLanding || sealedLanding.kind !== 'wall' || sealedLanding.virtual)
    problems.push('the landing opened into the upper room without an Arch');
  if (c.place('arch', 5, 10, 1, 1) < 0)
    problems.push('an arch would not open between the upper rooms');
  if (c.place('arch', 6, 10, 0, 1) < 0)
    problems.push('an arch would not open the walled landing');
  const below = edge(c.layout(0), 'h', 5, 10), above = edge(c.layout(1), 'h', 5, 10);
  if (!below || below.kind !== 'wall' || !above || above.kind !== 'door' || c.between(5, 10, 5, 9, 1) !== 'door')
    problems.push('the upper arch changed the wall downstairs or failed to open upstairs');
  const landingBelow = edge(c.layout(0), 'v', 6, 10), landingAbove = edge(c.layout(1), 'v', 6, 10);
  if (!landingBelow || landingBelow.kind !== 'door' || !landingAbove || landingAbove.kind !== 'door' || landingAbove.virtual)
    problems.push('the Arch did not open the landing into the upper room');
  const outside = edge(c.layout(1), 'v', 7, 10);
  if (!outside || outside.kind !== 'wall' || outside.virtual)
    problems.push('the outside of the landing was not a solid brick wall');

  c.enter();
  c.player.x = 6.5 * CELL; c.player.z = 10.5 * CELL;   // the landing, over the stair
  if (!c.goUp()) problems.push('could not go up to the landing');
  c.walk(-1, 0, 0.5);
  if (c.player.level !== 1 || c.player.x >= 6 * CELL)
    problems.push(`walking west from the landing did not enter the upper room: ${c.text()}`);
  c.player.x = 5.5 * CELL;
  c.walk(0, -1, 0.5);
  if (c.player.level !== 1 || c.player.z >= 10 * CELL)
    problems.push(`the upper arch did not lead to the next upper room: ${c.text()}`);

  const kept = JSON.parse(JSON.stringify(c.save()));
  const fresh = createCastle({ saved: kept });
  if (!same(fresh.save(), kept)) problems.push(`the upper storey did not survive a save: ${JSON.stringify(fresh.save())}`);
  const link = c.link(), decoded = decode(link);
  if (!decoded || decoded.filter((p) => p.y === 1).length !== 4)  // two rooms and their two arches
    problems.push(`the link lost the upper storey: "${link}"`);
  if (encode(decoded) !== link) problems.push(`the upper-storey link did not round-trip: "${link}"`);
  if (!same(createCastle({ saved: { pieces: decoded } }).save().pieces, kept.pieces))
    problems.push('the link rebuilt a different upper storey');

  c.player.x = 5.5 * CELL; c.player.z = 10.5 * CELL; c.player.level = 1;
  if (!c.removeAt(5, 10, 0)) problems.push('the room under the upper room would not come away');
  if (c.pieceAt(5, 10, 1) >= 0 || c.edgeAt('h', 5, 10, 1) >= 0 || c.edgeAt('v', 6, 10, 1) >= 0)
    problems.push('removing the floor left an upper room or its arches hanging');
  if (c.pieceAt(5, 9, 1) < 0 || c.pieceAt(5, 9, 0) < 0)
    problems.push('removing one ground room took its unsupported neighbour upstairs');
  if (c.player.level !== 0) problems.push('the figure was left standing on an upstairs room that was taken away');
  // The ground room, the unsupported room above it and both arches touching it all went
  // in one action; the upper room still sitting on the neighbour below stayed put.
  for (let i = 0; i < 4; i++) c.undo();
  if (c.pieceAt(5, 10, 1) < 0 || c.edgeAt('h', 5, 10, 1) < 0 ||
      c.edgeAt('v', 6, 10, 1) < 0 || c.pieceAt(5, 10, 0) < 0)
    problems.push('Undo did not put the floor, upper room and arches back');
  if (c.removeAt(6, 10, 1) !== false || c.pieceAt(6, 10, 0) < 0)
    problems.push('deleting on the landing took the stair underneath it');

  return {
    pass: !problems.length,
    detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
      `${c.pieces.filter((p) => p.y === 1).length} upper rooms supported from below, walked in from the landing; link "${link}" round-trips`,
  };
}
