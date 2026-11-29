/* Stairs work on any floor, not just the ground: a flight on the second storey reaches a
   third, rooms up there need the storey below them, and the top of one flight does not
   accidentally hand the figure up the next. People keep their storey through a save or a
   link, can be placed in an upper room (but not on a bare landing), and taking a stair away
   drops the landing and the wall tools that leaned on it. */
import { createCastle, CELL, STOREY, FLOORS, STAIR_FOOT, STAIR_TURN, encode, decodeAll } from '../../creator-rooms/sim.js';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Walk an L-shaped flight in its own coordinates, from the first leg to the landing. An
// Arch can turn the stairs, so the test follows the flight rather than fixed world axes.
function climb(c, floor) {
  const stair = c.pieces.find((p) => p.t === 'stairs' && (p.y || 0) === floor);
  const { u, w } = c.stairDirs(stair);
  const put = (a, b) => { const q = c.stairPoint(stair, a, b); c.player.x = q.x; c.player.z = q.z; };
  put(0, STAIR_FOOT); c.walk(u[0], u[1], 0.25);
  put(STAIR_TURN, STAIR_FOOT); c.walk(w[0], w[1], 0.85);
}

export default function () {
  const problems = [];
  const c = createCastle({});
  if (FLOORS !== 3) problems.push(`there should be three storeys, not ${FLOORS}`);

  c.place('corridor', 5, 10, 0, 0);
  if (c.place('stairs', 6, 10, 0, 0) < 0) problems.push('the ground-floor stair did not fit');
  if (!c.fits('stairs', 6, 10, 0, 1).ok)
    problems.push(`a stair would not fit on the second floor: ${c.fits('stairs', 6, 10, 0, 1).why}`);
  if (c.place('corridor', 5, 10, 0, 1) < 0) problems.push('the second-floor room did not fit');
  if (c.place('stairs', 6, 10, 0, 1) < 0) problems.push('the second-floor stair did not fit');
  if (c.place('corridor', 5, 10, 0, 2) < 0) problems.push('the third-floor room did not fit');
  const top = c.fits('stairs', 6, 10, 0, 2);
  if (top.ok || top.why !== 'the stairs already reach the top')
    problems.push('a stair was allowed above the third floor');
  for (const floor of [0, 1, 2]) if (c.place('arch', 6, 10, 0, floor) < 0)
    problems.push(`an Arch would not open the storey ${floor} landing`);

  if (c.fitsNpc('villager', 6, 10, 1).ok || c.fitsNpc('villager', 6, 10, 2).ok)
    problems.push('a person was allowed to live on a bare stair landing');
  if (c.placeNpc('villager', 5, 10, 0, 2) < 0) problems.push('a person did not move into the third storey');
  if (c.placeNpc('guard', 5, 10, 0, 1) < 0) problems.push('a person did not move into the second storey');

  // A saved castle and a link both keep where every person lives.
  const saved = JSON.parse(JSON.stringify(c.save()));
  const fresh = createCastle({ saved });
  const floors = fresh.npcs.map((n) => n.y || 0).sort();
  if (!same(floors, [1, 2])) problems.push(`a save lost the people's floors: ${floors}`);
  const link = c.link(), all = decodeAll(link);
  if (!all || !same(all.pieces.map((p) => p.y), saved.pieces.map((p) => p.y)))
    problems.push(`the link lost the upper storeys: "${link}"`);
  if (!all || !same(all.npcs.map((n) => n.y || 0).sort((a, b) => a - b), [1, 2]))
    problems.push(`the link lost upstairs people: "${link}"`);
  if (!all || encode(all.pieces, all.npcs) !== link) problems.push(`the three-storey link did not round-trip: "${link}"`);

  // Climb one flight, take a step on the landing, then climb the next flight.
  climb(c, 0);
  if (c.player.level !== 1) problems.push(`the first flight did not reach storey two: ${c.text()}`);
  const topRise = c.stairRise();
  if (Math.abs(topRise - STOREY) > 0.001) problems.push(`the first flight stopped short: ${topRise}`);
  const back = c.stairDirs(c.pieces.find((p) => p.t === 'stairs' && !(p.y || 0))).w;
  c.walk(-back[0], -back[1], 0.05);
  if (c.player.level !== 1) problems.push('stepping onto the landing jumped straight to storey three');
  climb(c, 1);
  const climbed = c.player.level;
  if (climbed !== 2) problems.push(`the second flight did not reach storey three: ${c.text()}`);

  // Removing the lower stair takes the landing above it and the Arches that used it, but
  // the room beside that landing stays; Undo puts them all back.
  const before = c.pieces.length;
  if (!c.removeAt(6, 10, 1)) problems.push('could not take away the second-floor stair');
  if (c.pieces.length >= before) problems.push('taking the stair left its landing tools behind');
  if (c.edgeAt('v', 6, 10, 2) >= 0) problems.push('an Arch survived the landing it opened onto');
  if (c.pieceAt(5, 10, 2) < 0) problems.push('the third-floor room fell with the stair');
  if (!c.undo() || c.edgeAt('v', 6, 10, 2) < 0) problems.push('Undo did not restore the stair and its Arch');

  return {
    pass: !problems.length,
    detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
      `${FLOORS} storeys, two flights reached floor ${climbed}, people on ${floors.join('/')}, link "${link}"`,
  };
}
