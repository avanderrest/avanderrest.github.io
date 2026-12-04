/* Windows and torches are wall tools, not rooms: they sit on a plain wall, keep that wall
   through saves and links, and do not open it for walking. A torch is a real sconce on that
   wall rather than one of the automatic lamps the old little rooms were given. */
import { createCastle, encode, decode } from '../../creator-rooms/sim.js';
import { PIECES, TYPES, PALETTE } from '../../creator-rooms/pieces.js';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const edge = (L, axis, gx, gz) => L.edges.find((e) => e.axis === axis && e.gx === gx && e.gz === gz);

export default function () {
  const problems = [];
  if (TYPES.indexOf('window') < 0 || TYPES.indexOf('torch') !== TYPES.indexOf('window') + 1)
    problems.push(`the wall tools moved in the link types: ${TYPES.join(',')}`);
  for (const t of ['window', 'torch']) {
    if (!PIECES[t] || !PIECES[t].edge || !PALETTE.includes(t))
      problems.push(`${t} has no strip button as a wall tool`);
  }

  const c = createCastle({});
  c.place('corridor', 5, 10, 0);
  c.place('corner', 5, 9, 2);
  if (c.place('window', 5, 10, 0) < 0)
    problems.push(`a window would not fit on a plain outside wall: ${c.text()}`);
  const glassWall = edge(c.layout(), 'v', 5, 10);
  if (!glassWall || glassWall.kind !== 'window' || c.between(4, 10, 5, 10) !== 'window')
    problems.push('the window did not glaze the wall without opening it');
  if (c.fits('torch', 5, 10, 0).ok)
    problems.push('a second wall tool was allowed on the window wall');

  if (c.place('torch', 5, 10, 1) < 0)
    problems.push(`a torch would not hang on a plain wall: ${c.text()}`);
  const sconceWall = edge(c.layout(), 'h', 5, 10);
  if (!sconceWall || sconceWall.kind !== 'wall' || !(sconceWall.torch >= 0))
    problems.push('the torch did not attach to its wall');
  if (c.between(5, 9, 5, 10) !== 'wall')
    problems.push('the torch opened the wall it hung on');

  const kept = JSON.parse(JSON.stringify(c.save()));
  const fresh = createCastle({ saved: kept });
  if (!same(fresh.save(), kept)) problems.push(`the wall tools did not survive a save: ${JSON.stringify(fresh.save())}`);
  const link = c.link(), decoded = decode(link);
  if (!decoded || decoded.length !== 4 || decoded[2].t !== 'window' || decoded[3].t !== 'torch')
    problems.push(`the link lost the window or torch: "${link}"`);
  if (encode(decoded) !== link) problems.push(`the wall-tool link did not round-trip: "${link}"`);
  if (!same(createCastle({ saved: { pieces: decoded } }).save().pieces, kept.pieces))
    problems.push('the link rebuilt different wall tools');

  if (!c.removeEdge('v', 5, 10) || c.edgeAt('v', 5, 10) >= 0)
    problems.push('the window could not be taken off its wall');
  if (!c.undo() || c.edgeAt('v', 5, 10) < 0)
    problems.push('Undo did not put the window back');

  return {
    pass: !problems.length,
    detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
      `window kind ${glassWall && glassWall.kind}, torch on wall ${sconceWall && sconceWall.torch}; link "${link}" round-trips`,
  };
}
