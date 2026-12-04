/* Stairs are a one-cell room with a landing above it. Eight treads climb one side, turn the
   corner and climb the next, leaving an L-shaped gap under the L-shaped landing. The sim
   raises the figure only in those two lanes; walking past the stair stays on the ground, and
   stepping off the last tread hands the figure to the landing instead of dropping it. The
   build buttons select the storey to build on; walk mode still owns the player's floor,
   which the save restores. */
import { createCastle, CELL, STOREY, encode, decode, STAIR_WIDTH, STAIR_FOOT, STAIR_TURN, STAIR_RUN, STAIR_TOP, LANDING_RISE } from '../../creator-rooms/sim.js';
import { PIECES, TYPES, PALETTE, footprint } from '../../creator-rooms/pieces.js';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export default function () {
  const problems = [];
  const spec = PIECES.stairs;
  if (!spec || !spec.stairs || spec.edge || footprint('stairs', 0, 0, 0).length !== 1)
    problems.push('stairs is not a one-cell room with a stair marker');
  if (TYPES.indexOf('stairs') !== 12)   // library and armoury are appended after it
    problems.push(`stairs was not appended as link type c: ${TYPES.join(',')}`);
  if (!PALETTE.includes('stairs')) problems.push('stairs is missing from the strip');
  if (!(STAIR_WIDTH < 1.6) || !(LANDING_RISE > 0))
    problems.push(`treads (${STAIR_WIDTH}) must fit a doorway and the landing must clear them`);

  const c = createCastle({});
  c.place('corridor', 5, 10, 0);
  if (c.place('stairs', 6, 10, 0) < 0) problems.push('the stair would not sit beside the corridor');
  if (c.place('arch', 6, 10, 0) < 0) problems.push('an arch would not open into the stair');
  c.enter();
  // The Arch in the west wall turns the flight, just as furniture moves off a cut wall.
  // Work in the flight's own coordinates so the climb is checked whichever way it faces.
  const stair = c.pieces.find((p) => p.t === 'stairs');
  if (c.pieceTurn(stair) === (stair.r & 3))
    problems.push(`the Arch in the west wall did not turn the stair: ${stair.r}`);
  // That wall now faces the landing, so the opening sits over the deck strip, not the
  // middle of the brick wall. Walking in just south of the middle proves the gap moved.
  const westDoor = c.layout().edges.find((e) => e.axis === 'v' && e.gx === 6 && e.gz === 10);
  const deckA = (-CELL / 2 + STAIR_TURN - STAIR_RUN / 2) / 2;
  const doorAt = c.stairPoint(stair, deckA, 0).z - 10 * CELL;
  if (!westDoor || westDoor.kind !== 'door' || Math.abs(westDoor.at - doorAt) > 0.01)
    problems.push(`the stair doorway stayed at the wall middle: ${westDoor && westDoor.at}, wanted ${doorAt}`);
  c.player.level = 0; c.player.x = 5.5 * CELL; c.player.z = 10 * CELL + 1.1;
  c.walk(1, 0, 0.6);
  if (c.player.x <= 6 * CELL + 0.2)
    problems.push(`the shifted stair doorway did not let the figure through: ${c.player.x}`);
  const { u, w } = c.stairDirs(stair), sz = 10.5 * CELL;
  const put = (a, b) => { const q = c.stairPoint(stair, a, b); c.player.x = q.x; c.player.z = q.z; };
  const upLeg = (d, seconds) => c.walk(u[0] * d, u[1] * d, seconds);
  const across = (d, seconds) => c.walk(w[0] * d, w[1] * d, seconds);
  put(0, STAIR_FOOT);   // middle of the first leg
  if (c.stairsAt() < 0) problems.push('standing on the stair did not find it');
  if (!(c.stairRise() > 0 && c.stairRise() < STOREY / 2))
    problems.push(`mid first leg did not lift the figure: ${c.stairRise()}`);

  // Walking up either lane climbs; the gap beside them keeps the rest of the cell grounded.
  put(STAIR_FOOT, STAIR_FOOT);
  const low = c.stairRise();
  upLeg(1, 0.25);
  if (!(c.stairRise() > low + 0.2))
    problems.push(`walking up the first leg did not raise the figure: ${low} -> ${c.stairRise()}`);
  put(STAIR_TURN, STAIR_FOOT);
  if (Math.abs(c.stairRise() - 5 * STOREY / 8) > 0.01)
    problems.push(`the square corner tread did not join the two legs: ${c.stairRise()}`);
  const turnRise = c.stairRise();
  across(1, 0.25);
  if (!(c.stairRise() > turnRise + 0.5))
    problems.push(`walking up the second leg did not raise the figure: ${turnRise} -> ${c.stairRise()}`);
  // Keep going past the last tread. The top of the flight must hand over to the landing;
  // dropping back to the plate here was the fall at the top of the stairs.
  across(1, 0.6);
  if (c.player.level !== 1) problems.push(`walking off the top did not reach the landing: ${c.text()}`);
  if (Math.abs(c.stairRise() - STOREY) > 0.001)
    problems.push(`the last tread did not reach the landing height: ${c.stairRise()}`);
  c.goDown();
  put(0, 0);
  if (c.stairRise() !== 0) problems.push('walking in the landing gap lifted the figure');
  put(STAIR_FOOT, STAIR_FOOT);

  if (!c.goUp() || c.player.level !== 1) problems.push(`Up did not reach the landing: ${c.text()}`);
  if (c.goUp() !== false) problems.push('Up worked twice');
  const before = c.stairFrame().b;
  across(1, 0.5);
  const after = c.stairFrame().b;
  if (!(after > before) || after > CELL / 2 - 0.34)
    problems.push(`the landing let the figure walk off the stair cell: ${after}`);
  if (!c.goDown() || c.player.level !== 0) problems.push('Down did not return to the ground');
  // Walking back onto the flight from the landing drops the figure without a button.
  put(STAIR_TURN, STAIR_TOP);
  if (!c.goUp() || c.player.level !== 1) problems.push('could not reach the top tread to come back down');
  across(-1, 0.25);
  if (c.player.level !== 0 || !(c.stairRise() > 0 && c.stairRise() < STOREY))
    problems.push(`walking down the flight did not hand the figure back: ${c.text()}`);
  put(0, 0); c.player.x = 5.5 * CELL; c.player.z = sz;
  if (c.goUp() !== false) problems.push('Up worked away from the stairs');

  put(0, 0);
  c.goUp();
  const saved = JSON.parse(JSON.stringify(c.save()));
  if (saved.player.level !== 1) problems.push('the save forgot the landing');
  const fresh = createCastle({ saved });
  if (fresh.player.level !== 1) problems.push('a fresh sim started downstairs');
  fresh.removeAt(6, 10);
  if (fresh.player.level !== 0) problems.push('taking the stair away left the player upstairs');

  const link = c.link(), decoded = decode(link);
  if (!decoded || decoded[1].t !== 'stairs') problems.push(`the link lost the stair: "${link}"`);
  if (encode(decoded) !== link) problems.push(`the stair link did not round-trip: "${link}"`);
  if (!same(createCastle({ saved: { pieces: decoded } }).save().pieces, saved.pieces))
    problems.push('the link rebuilt a different stair');
  // Taking the Arch away lets the flight return to the turn the player chose.
  if (!c.removeEdge('v', 6, 10) || c.pieceTurn(stair) !== (stair.r & 3))
    problems.push('the stair did not turn back when its Arch was removed');

  // More Arches on the other walls must keep an L-shaped climb. Each check uses the turn
  // chosen for the current walls, so a stair cannot be trapped by another doorway.
  for (const [x, z, r] of [[6, 10, 1], [7, 10, 0], [6, 11, 1]]) {
    if (c.place('arch', x, z, r) < 0) problems.push(`an Arch would not go on ${x},${z},r${r}`);
    const foot = c.stairPoint(stair, STAIR_FOOT, STAIR_FOOT);
    c.player.level = 0; c.player.x = foot.x; c.player.z = foot.z;
    const rise = c.stairRise();
    if (!(rise > 0 && rise < STOREY))
      problems.push(`an Arch at ${x},${z},r${r} left the stair unclimbable: ${rise}`);
  }

  // With Arches on the landing and foot walls the flight keeps its authored turn: the foot
  // wall is south, and its doorway sits in the clear ground beside the treads, not on them
  // (a door on the treads would hand the figure up to the landing instead of walking in).
  const footRoom = createCastle({});
  footRoom.place('corridor', 5, 10, 0);
  const footStair = footRoom.pieces[footRoom.place('stairs', 6, 10, 0)];
  footRoom.place('corridor', 6, 11, 0);
  footRoom.place('arch', 7, 10, 0);       // east: landing deck
  footRoom.place('arch', 6, 11, 1);       // south: clear ground at the foot
  if (footRoom.pieceTurn(footStair) !== 0)
    problems.push(`two Arches did not keep the flight's turn: ${footRoom.pieceTurn(footStair)}`);
  const footEdge = footRoom.layout().edges.find((e) => e.axis === 'h' && e.gx === 6 && e.gz === 11);
  const clearB = (STAIR_FOOT + STAIR_WIDTH / 2 + CELL / 2) / 2;
  const wantFoot = footRoom.stairPoint(footStair, 0, clearB).x - 6 * CELL;
  if (!footEdge || footEdge.kind !== 'door' || Math.abs(footEdge.at - wantFoot) > 0.01)
    problems.push(`the foot doorway was not in the clear strip: ${footEdge && footEdge.at}, wanted ${wantFoot}`);
  footRoom.player.x = 6 * CELL + wantFoot;
  footRoom.player.z = 11 * CELL + 0.2;
  footRoom.player.level = 0;
  footRoom.walk(0, -1, 0.6);
  if (footRoom.player.level !== 0 || footRoom.player.z >= 11 * CELL - 0.2)
    problems.push(`the foot doorway lifted the figure instead of letting it walk in: ${footRoom.player.z}`);
  // The remaining two sides are just gaps around the treads: no doorway can go there.
  if (footRoom.fits('arch', 6, 10, 0).ok || footRoom.fits('arch', 6, 10, 1).ok)
    problems.push('a doorway was allowed on a stair gap wall');

  return {
    pass: !problems.length,
    detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
      `one narrow stair cell, top hands to the landing, saved floor ${saved.player.level}; link "${link}" round-trips`,
  };
}
