/* The furnished rooms are real pieces, not just labels: they are appended to the link
   catalogue, they fit on the plate, their seats land inside their own cells at every turn,
   and they survive a save and a share link. */
import { createCastle, encode, decode } from '../../creator-rooms/sim.js';
import { PIECES, TYPES, PALETTE, footprint, seats } from '../../creator-rooms/pieces.js';

const ROOMS = ['dormitory', 'barracks', 'throne_room', 'kitchen', 'stairs', 'library', 'armoury'];
const BASE = ['gate', 'corridor', 'corner', 'hall', 'junction', 'crossing', 'hidden_door', 'arch',
  ...ROOMS, 'window', 'torch'];
const NEW = [...ROOMS, 'home_bedroom', 'home_kitchen', 'home_dining', 'shop', 'storage'];
const SEATS = { dormitory: 2, barracks: 4, throne_room: 1, kitchen: 1, stairs: 0, library: 1, armoury: 1,
  home_bedroom: 2, home_kitchen: 1, home_dining: 4, shop: 0, storage: 0 };
const SPOTS = {
  dormitory: [1, 1], barracks: [7, 1], throne_room: [1, 5], kitchen: [7, 5],
  stairs: [6, 10], library: [1, 3], armoury: [7, 3],
  home_bedroom: [1, 8], home_kitchen: [4, 8], home_dining: [7, 8], shop: [1, 10], storage: [4, 10],
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export default function () {
  const problems = [];
  if (TYPES.slice(0, BASE.length).join(',') !== BASE.join(','))
    problems.push(`existing link types were reordered: ${TYPES.join(',')}`);

  for (const t of NEW) {
    if (!PALETTE.includes(t)) problems.push(`${t} is missing from the strip`);
    const spec = PIECES[t];
    if (!spec || spec.edge || !spec.name) { problems.push(`${t} has no room spec`); continue; }
    const cells = footprint(t, 0, 0, 0);
    if (cells.some((c) => c.doors.length)) problems.push(`${t} came with a built-in doorway`);
    if (footprint(t, SPOTS[t][0], SPOTS[t][1], 0).length !== cells.length)
      problems.push(`${t} footprint moved when placed`);

    for (let r = 0; r < 4; r++) {
      const cs = footprint(t, 0, 0, r), ss = seats(t, 0, 0, r, 4);
      if (ss.length !== SEATS[t]) problems.push(`${t} at r${r} has ${ss.length} seats, wanted ${SEATS[t]}`);
      for (const s of ss) {
        const inCell = cs.some((c) => s.x > c.x * 4 && s.x < (c.x + 1) * 4 &&
          s.z > c.z * 4 && s.z < (c.z + 1) * 4);
        if (!inCell) problems.push(`${t} at r${r} put a seat on a wall at ${s.x},${s.z}`);
        if (Math.abs(Math.hypot(s.face[0], s.face[1]) - 1) > 1e-6)
          problems.push(`${t} at r${r} has a bad facing`);
        if (!cs.some((c) => s.x + s.face[0] * 0.5 > c.x * 4 && s.x + s.face[0] * 0.5 < (c.x + 1) * 4 &&
          s.z + s.face[1] * 0.5 > c.z * 4 && s.z + s.face[1] * 0.5 < (c.z + 1) * 4))
          problems.push(`${t} at r${r} faces out of the room`);
      }
      if (new Set(ss.map((s) => s.key)).size !== ss.length)
        problems.push(`${t} at r${r} gave two seats the same key`);
    }
  }

  const c = createCastle({});
  c.place('corridor', 10, 10, 0);
  for (const t of NEW) {
    const [x, z] = SPOTS[t];
    if (c.place(t, x, z, 0) < 0) problems.push(`${t} did not fit at ${x},${z}`);
  }
  if (c.pieces.length !== NEW.length + 1)
    problems.push(`placed ${c.pieces.length} pieces, wanted ${NEW.length + 1}`);

  const saved = JSON.parse(JSON.stringify(c.save()));
  if (!same(createCastle({ saved }).save(), saved)) problems.push('a fresh castle lost the new rooms');
  const link = c.link(), fromLink = createCastle({ saved: { pieces: decode(link) } });
  if (!same(fromLink.save().pieces, saved.pieces))
    problems.push(`link ${link} did not carry the new rooms`);
  if (encode(decode(link)) !== link) problems.push('the new link types do not round-trip');

  return {
    pass: !problems.length,
    detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
      `${NEW.length} new rooms in the strip and link catalogue; seats and saves checked; link "${link}"`,
  };
}
