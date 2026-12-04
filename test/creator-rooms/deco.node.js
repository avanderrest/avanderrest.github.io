/* The decorations are not rooms: a path, a tree, a shrub and a bed of flowers dress the plate
   beside a building. They own their cell so nothing is stacked on it, make no walls and hold
   nobody, a tree is something to walk round, and they ride saves and share links. */
import { createCastle, encode, decode } from '../../creator-rooms/sim.js';
import { PIECES, TYPES, PALETTE, seats, workspots } from '../../creator-rooms/pieces.js';

export default function () {
  const problems = [];
  const DECO = ['path', 'tree', 'shrub', 'flowers'];
  for (const t of DECO) {
    const spec = PIECES[t];
    if (!spec || !spec.deco) problems.push(`${t} is not a decoration`);
    if (!PALETTE.includes(t)) problems.push(`${t} has no strip button`);
    if (!TYPES.includes(t)) problems.push(`${t} has no link type`);
    if (seats(t, 0, 0, 0).length) problems.push(`${t} offers somewhere to sit`);
    if (workspots(t, 0, 0, 0).length) problems.push(`${t} offers work`);
  }
  if (!PIECES.tree.blocks) problems.push('a tree is not something to walk round');

  const c = createCastle({});
  c.place('home_bedroom', 2, 2, 0);                  // cells 2,2 and 3,2
  const edgesBefore = c.layout().edges.length;
  if (c.place('path', 5, 5, 0) < 0) problems.push('the path would not go on the plate');
  if (c.place('tree', 6, 5, 0) < 0) problems.push('the tree would not go on the plate');
  if (c.place('shrub', 7, 5, 0) < 0) problems.push('the shrub would not go on the plate');
  if (c.place('flowers', 8, 5, 0) < 0) problems.push('the flowers would not go on the plate');
  if (c.layout().edges.length !== edgesBefore) problems.push('a decoration made walls');
  if (c.pieceAt(5, 5) < 0) problems.push('the path does not own its cell');
  // one to a cell, and never inside a room
  if (c.place('shrub', 5, 5, 0).ok) problems.push('a shrub went on top of the path');
  if (c.place('flowers', 2, 2, 0).ok) problems.push('flowers went inside the bedroom');
  if (c.place('corridor', 5, 5, 0).ok) problems.push('a room went on top of the path');
  if (c.place('path', 5, 5, 0, 1).ok) problems.push('a decoration went on an upper storey');
  // nobody lives on decoration, and Move does not pick it up as a building
  if (c.fitsNpc('maid', 5, 5, 0).ok) problems.push('someone was allowed to stand on the path');
  if (c.buildingAt(5, 5, 0)) problems.push('the path was picked up as a building');

  // a tree is a box to walk round; a path is not
  const boxes = c.layout(0).boxes;
  const inCell = (x, z) => boxes.some((b) => b[0] >= x * 4 - 0.01 && b[2] <= x * 4 + 4.01 &&
    b[1] >= z * 4 - 0.01 && b[3] <= z * 4 + 4.01 && b[2] - b[0] > 1 && b[3] - b[1] > 1);
  if (!inCell(6, 5)) problems.push('nothing stops a figure walking through the tree');
  if (inCell(5, 5)) problems.push('the path has something in the way');

  // and they ride a save and a share link
  const saved = JSON.parse(JSON.stringify(c.save()));
  if (!createCastle({ saved }).pieces.some((p) => p.t === 'tree')) problems.push('a save lost the tree');
  const link = c.link();
  const fromLink = createCastle({ saved: { pieces: decode(link) } });
  if (DECO.some((t) => !fromLink.pieces.some((p) => p.t === t))) problems.push(`link ${link} lost a decoration`);
  if (encode(decode(link)) !== link) problems.push('the decorations do not round-trip through a link');

  // removing one takes just that one away
  c.removeAt(6, 5, 0);
  if (c.pieces.some((p) => p.t === 'tree')) problems.push('the tree survived being removed');
  if (!c.pieces.some((p) => p.t === 'path')) problems.push('removing the tree took the path with it');

  return {
    pass: !problems.length,
    detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
      'path, tree, shrub and flowers on the plate; no walls, a tree in the way, saves and links kept',
  };
}
