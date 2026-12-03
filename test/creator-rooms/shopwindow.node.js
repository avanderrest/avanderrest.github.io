/* A shop window is a wall tool, not a room: it glazes a wall that has the shop behind it,
   it keeps the wall shut, it refuses a wall with no shop, it comes away with the shop, and
   it rides saves and share links. */
import { createCastle, encode, decode } from '../../creator-rooms/sim.js';
import { PIECES, TYPES, PALETTE } from '../../creator-rooms/pieces.js';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export default function () {
  const problems = [];
  if (!TYPES.includes('shop_window'))
    problems.push('shop_window is missing from the link catalogue');
  if (TYPES.indexOf('shop_window') > TYPES.indexOf('path'))
    problems.push('the decoration types were inserted before the shop window');
  if (!PALETTE.includes('shop_window')) problems.push('the shop window has no strip button');
  const spec = PIECES.shop_window;
  if (!spec || !spec.edge || !spec.window || !spec.shopWindow)
    problems.push('the shop window is not a glazed wall tool');
  if (PIECES.shop_window && PIECES.shop_window.cells.length)
    problems.push('the shop window owns cells like a room');

  const c = createCastle({});
  c.place('shop', 4, 4, 0);                    // cells 4,4 and 5,4
  c.place('storage', 4, 5, 0);                 // the stock room next door, wanted for the pane
  // one pane between the shop and the next room, one on the shop's own outside wall
  if (c.place('shop_window', 4, 5, 1) < 0) problems.push('refused the wall between the shop and a room');
  if (c.place('shop_window', 5, 5, 1) < 0) problems.push("refused the shop's own outside wall");
  for (const gx of [4, 5]) {
    const e = c.layout().edges.find((q) => q.axis === 'h' && q.gx === gx && q.gz === 5);
    if (!e || e.kind !== 'window') problems.push(`the pane at ${gx},5 left a ${e && e.kind} wall`);
    else if (!e.shopWindow) problems.push(`the wall at ${gx},5 does not read as a shopfront`);
  }
  // glass, not a door: the room next door stays outside the shop
  if (c.reachable().size !== 2) problems.push(`the pane opened the wall: ${c.reachable().size} cells reachable`);

  // a wall with no shop behind it refuses it, and says so
  c.place('corridor', 8, 8, 0);
  const noShop = c.fits('shop_window', 8, 8, 1);
  if (noShop.ok) problems.push('a shop window fitted a plain room wall');
  else if (!/shop/.test(noShop.why)) problems.push(`the refusal did not name the shop: ${noShop.why}`);

  // taking the shop away takes the window with it and leaves the room next door
  c.removeAt(4, 4);
  if (c.pieces.some((p) => p.t === 'shop_window')) problems.push('a shop window outlived its shop');
  if (!c.pieces.some((p) => p.t === 'storage')) problems.push('removing the shop took the stock room with it');

  // and it rides a save and a share link
  const d = createCastle({});
  d.place('shop', 4, 4, 0);
  d.place('shop_window', 5, 5, 1);
  const saved = JSON.parse(JSON.stringify(d.save()));
  if (!same(createCastle({ saved }).save().pieces, saved.pieces)) problems.push('a save lost the shop window');
  const link = d.link();
  const fromLink = createCastle({ saved: { pieces: decode(link) } });
  if (!fromLink.pieces.some((p) => p.t === 'shop_window')) problems.push(`link ${link} lost the shop window`);
  if (encode(decode(link)) !== link) problems.push('the shop window does not round-trip through a link');

  return {
    pass: !problems.length,
    detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
      `shopfronts on both of the shop's walls, solid and shop-only; link "${link}"`,
  };
}
