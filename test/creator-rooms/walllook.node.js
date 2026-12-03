/* Walls read as the building they belong to: castle stone, a house's plaster, the shop and
   stock room painted. Where two kinds share a wall the sturdier one wins, so a house built
   against the castle keeps the castle's stone. */
import { createCastle } from '../../creator-rooms/sim.js';
import { PIECES } from '../../creator-rooms/pieces.js';

const lookAt = (c, axis, gx, gz) => {
  const e = c.layout().edges.find((q) => q.axis === axis && q.gx === gx && q.gz === gz);
  return e && e.look;
};

export default function () {
  const problems = [];
  const declared = {
    corridor: 'brick', hall: 'brick', dormitory: 'brick', barracks: 'brick',
    throne_room: 'brick', kitchen: 'brick', stairs: 'brick', library: 'brick', armoury: 'brick',
    home_bedroom: 'plaster', home_kitchen: 'plaster', home_dining: 'plaster',
    shop: 'paint', storage: 'paint',
  };
  for (const [t, look] of Object.entries(declared)) {
    const got = PIECES[t].wall || 'brick';
    if (got !== look) problems.push(`${t} declares ${got}, wanted ${look}`);
  }

  const c = createCastle({});
  c.place('home_bedroom', 1, 1, 0);          // cells 1,1 and 2,1
  if (lookAt(c, 'h', 1, 1) !== 'plaster') problems.push(`the house's outside wall is ${lookAt(c, 'h', 1, 1)}`);
  c.place('home_kitchen', 3, 1, 0);          // next door, house to house
  if (lookAt(c, 'v', 3, 1) !== 'plaster') problems.push(`the wall between two house rooms is ${lookAt(c, 'v', 3, 1)}`);
  // A building stays its own kind: the hall may not be laid against the house.
  if (c.fits('hall', 1, 2, 0).ok) problems.push('a hall was allowed to lean on the house');
  // An older castle can still hold a house against its wall: that shared wall stays stone.
  const mixed = createCastle({ saved: { pieces: [
    { t: 'home_bedroom', x: 1, z: 1, y: 0, r: 0 },
    { t: 'hall', x: 1, z: 2, y: 0, r: 0 },
  ] } });
  if (lookAt(mixed, 'h', 1, 2) !== 'brick')
    problems.push(`the wall between an old house and the hall is ${lookAt(mixed, 'h', 1, 2)}`);

  c.place('shop', 6, 6, 0);                  // cells 6,6 and 7,6
  if (lookAt(c, 'h', 6, 6) !== 'paint') problems.push(`the shop's outside wall is ${lookAt(c, 'h', 6, 6)}`);
  c.place('storage', 6, 7, 0);               // stock room behind the shop, painted like it
  if (lookAt(c, 'h', 6, 7) !== 'paint') problems.push(`the wall between shop and store is ${lookAt(c, 'h', 6, 7)}`);
  if (lookAt(c, 'h', 6, 8) !== 'paint') problems.push(`the stock room's outside wall is ${lookAt(c, 'h', 6, 8)}`);
  if (lookAt(c, 'v', 8, 6) !== 'paint') problems.push(`the shop's side wall is ${lookAt(c, 'v', 8, 6)}`);

  if (lookAt(c, 'h', 9, 9) != null) problems.push('a wall with no rooms still reports a look');

  return {
    pass: !problems.length,
    detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
      'plaster house, painted shop and stock room; stone kept for the castle and shared walls',
  };
}
