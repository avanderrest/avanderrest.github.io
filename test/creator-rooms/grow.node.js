/* The land has no ladder: it starts at 20 across and grows as you build, always MARGIN
   cells past the furthest piece (east and south), up to GRID. Past 36 cells a link
   switches to two characters a coordinate and still round-trips; old links still decode. */
import { createCastle, encode, decodeAll, GRID, MARGIN } from '../../creator-rooms/sim.js';

export default function () {
  const problems = [];
  const c = createCastle({});
  if (c.land !== 20) problems.push(`a new town has ${c.land} cells of land, wanted 20`);
  if (!c.isOpen('piece', 'studio') || !c.isOpen('npc', 'painter')) problems.push('the studio or the painter is locked');
  // A road of path east along row 2: each one lets the next go further.
  let x = 0;
  for (; x < GRID; x++) if (c.place('path', x, 2) < 0) break;
  if (x !== GRID) problems.push(`the road stopped at ${x}, wanted ${GRID}`);
  if (c.land !== GRID) problems.push(`land is ${c.land} after a road to the edge, wanted ${GRID}`);
  if (c.place('path', GRID, 2) >= 0) problems.push('a path went down past GRID');
  const mid = createCastle({});
  if (mid.place('path', 30, 3) >= 0) problems.push('a path went down past the land');
  for (let z = 0; z <= 30; z++) mid.place('path', 3, z);
  if (mid.land !== 31 + MARGIN) problems.push(`a road to row 30 gave ${mid.land} land, wanted ${31 + MARGIN}`);
  mid.place('corridor', 4, 30);
  mid.place('arch', 4, 30, 0);
  if (mid.placeNpc('guard', 4, 30) < 0) problems.push('no guard at row 30');
  // A link round-trips, people included; past 35 it goes wide.
  const link = encode(mid.pieces, mid.npcs);  // row 30 still fits one character: a narrow link
  const back = decodeAll(link);
  if (link.startsWith('_')) problems.push(`a link reaching row 30 went wide: ${link}`);
  if (!back || back.pieces[30].z !== 30 || back.npcs.length !== 1 || back.npcs[0].z !== 30) problems.push(`wide link lost the path: ${link}`);
  const far = createCastle({});
  for (let i = 0; i < 40; i++) far.place('path', i, 0);
  const farLink = encode(far.pieces, []);
  const farBack = decodeAll(farLink);
  if (!farLink.startsWith('_')) problems.push('a link reaching column 39 is not wide');
  if (!farBack || farBack.pieces.length !== 40 || farBack.pieces[39].x !== 39) problems.push(`a 40-cell road did not round-trip: ${farLink.slice(0, 40)}…`);
  const again = createCastle({ saved: farBack });
  if (again.pieces.length !== 40 || again.land !== 40 + MARGIN) problems.push(`the far road loaded ${again.pieces.length} pieces on ${again.land} land`);
  // An old narrow link still decodes.
  const old = encode([{ t: 'corridor', x: 3, z: 4, y: 0, r: 0 }], []);
  if (old.startsWith('_') || !decodeAll(old) || decodeAll(old).pieces[0].x !== 3) problems.push(`a narrow link broke: ${old}`);
  return { pass: !problems.length, detail: (problems.length ? problems.join('; ') + ' -- ' : '') + `land ${c.land} after the road; wide link ${link}; far link ${farLink.length} chars` };
}
