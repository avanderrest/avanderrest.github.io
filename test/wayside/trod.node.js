/* One card for every new square: old ground walks free but earns nothing.

   Since the walk went first person (2026-12-03) you move freely, so "one card per step" became
   "one card per square you have never stood on". This checks the rule and its safety valve:
   - lay a card and step onto it: laying comes back;
   - step back onto home: it does not;
   - lay a card you cannot enter (a river, without a boat) with nothing else new in reach:
     laying comes back by itself, so the walk can never stop for want of new ground;
   - a v4 save (before squares were counted) loads as v5 with the squares it used marked trod. */
import { createWayside, CARDS, START } from '../../wayside/sim.js';
import { mulberry32 } from '../../lib/rng.js';

export default function () {
  const problems = [];
  const w = createWayside({ seed: 3, rnd: mulberry32(3), best: {}, on: () => {} });
  w.newGame('solo', null, 3);
  const S = w.S;
  const r = START.r, c = START.c;
  for (let rr = 0; rr < 5; rr++) for (let cc = 1; cc < 4; cc++) S.grid[rr][cc] = null;   // a clear field to test on
  const layable = () => S.hand.findIndex((id) => CARDS[id].kind === 'path');
  const giveHand = () => { S.hand = ['meadow', 'meadow', 'meadow']; };

  giveHand();
  if (!S.grid[r][c].trod) problems.push('home is not trod at the start');
  w.handPick(layable()); w.placeAt(r, c + 1);
  if (w.canPlace()) problems.push('could lay twice without moving');
  w.tryMove(r, c);                                     // stepping on home: old ground
  if (w.canPlace()) problems.push('standing still on home re-armed laying');
  w.tryMove(r, c + 1);
  if (!w.canPlace()) problems.push('new ground did not re-arm laying');
  w.handPick(layable()); w.placeAt(r - 1, c + 1);
  w.tryMove(r, c);                                     // back to home: old
  w.tryMove(r, c + 1);                                 // and back: old too
  if (w.canPlace()) problems.push('walking old ground back and forth re-armed laying');
  const steps = S.steps;

  // the valve: the only new square is a river, which you cannot enter
  w.S.grid[r - 1][c + 1].id = 'river';
  w.S.inv.boat = false;
  if (!w.canPlace()) problems.push('nothing new in reach, and laying did not come back');
  w.S.inv.boat = true;
  if (w.canPlace()) problems.push('with a boat the river is new ground, but laying came back anyway');

  // an old save
  const old = JSON.parse(JSON.stringify(w.serialize()));
  old.v = 4;
  for (const row of old.grid) for (const cell of row) if (cell) delete cell.trod;
  old.grid[r][c + 1].used = true;
  const w2 = createWayside({ saved: old, rnd: mulberry32(9), best: {} });
  if (w2.S.v !== 5) problems.push(`old save came back as v${w2.S.v}`);
  if (!w2.cellAt(r, c + 1).trod) problems.push('old save: a used card is not trod');
  if (!w2.cellAt(w2.S.hero.r, w2.S.hero.c).trod) problems.push('old save: the square you stand on is not trod');

  return {
    pass: !problems.length,
    detail: (problems.length ? problems.join(' | ') + ' -- ' : '') + `${steps} steps, ${S.placed} laid; valve and old save checked`,
  };
}
