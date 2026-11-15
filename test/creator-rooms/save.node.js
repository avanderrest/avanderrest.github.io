/* The castle you left is the castle you come back to, and a link carries it too.

   Build a few pieces, walk a little, save, and hand it to a fresh sim: it saves back
   identical, with the figure where it stood. The link (#build=...) decodes to the same
   pieces and builds the same walls. Damaged saves and links lose only the broken pieces:
   an overlapping piece, one off the plate, an unknown type, a figure stood on bare plate. */
import { createCastle, encode, decode } from '../../creator-rooms/sim.js';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const walls = (c) => c.layout().edges.map((e) => e.axis + e.gx + ',' + e.gz + e.kind).sort().join(' ');

export default function () {
  const problems = [];
  const a = createCastle({});
  a.place('corridor', 5, 10, 0);
  a.place('corner', 5, 9, 2);          // doors south and west
  a.place('hall', 3, 9, 0);            // its east doorway at (4, 9) meets the corner
  a.place('corridor', 3, 8, 0);        // on the hall's north doorway
  if (a.pieces.length !== 5) problems.push(`built ${a.pieces.length} pieces, wanted 5: ${a.text()}`);
  for (let i = 0; i < 40; i++) a.walk(0, -1, 1 / 60);
  const kept = JSON.parse(JSON.stringify(a.save()));

  const b = createCastle({ saved: kept });
  if (!same(b.save(), kept)) problems.push(`restored as ${JSON.stringify(b.save())}`);
  if (walls(a) !== walls(b)) problems.push('restored castle has other walls');

  const link = a.link();
  const fromLink = createCastle({ saved: { pieces: decode(link) } });
  if (!same(fromLink.save().pieces, kept.pieces)) problems.push(`link ${link} decoded to ${JSON.stringify(fromLink.save().pieces)}`);
  if (encode(decode(link)) !== link) problems.push('link does not round-trip');
  for (const bad of ['zz', 'abc!d', 'z0000']) if (decode(bad) !== null) problems.push(`decoded junk "${bad}"`);

  const broken = { pieces: [...kept.pieces, { t: 'hall', x: 3, z: 8, y: 0, r: 0 }, { t: 'corridor', x: 12, z: 0, y: 0, r: 0 }, { t: 'moat', x: 0, z: 0, y: 0, r: 0 }, { t: 'corridor', x: 0, z: 0, y: 0, r: 9 }], player: { x: 1, z: 1, yaw: 0 } };
  const c = createCastle({ saved: broken });
  if (!same(c.save().pieces, kept.pieces)) problems.push(`damaged save kept ${c.pieces.length} pieces`);
  if (!c.onPiece()) problems.push('figure left standing on bare plate');
  const empty = createCastle({ saved: { pieces: 'nonsense' } });
  if (empty.pieces.length !== 1 || empty.pieces[0].t !== 'gate') problems.push('nonsense save did not give a bare gatehouse');

  return {
    pass: !problems.length,
    detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
      `${kept.pieces.length} pieces, figure at ${kept.player.x},${kept.player.z}; link "${link}" (${link.length} chars) round-trips; four broken pieces and a stranded figure dropped`,
  };
}
