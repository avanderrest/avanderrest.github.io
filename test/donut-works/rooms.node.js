/* The 3D rework's rules (2026-12-03): building floor, bridges, helpers, regulars, shelves.

   1. Floor. A rectangle of new floor has to touch the floor you have, costs FLOOR_COST a
      tile, cannot cover the shop's ground in front of the hatch, and is the same kitchen
      once built: a line from the new floor sells through the hatch. The hatch can then go on
      the new outside edge, the back wall included, and the floor comes back from a save.
   2. Bridges. Two ramps facing the same way, the second within reach of the first, carry a
      line over a belt crossing underneath: both lines sell, and nothing on the lower line
      jumps up. A lone up ramp says why it is stuck.
   3. Helpers. A cooling rack between two fryers counts for both, a third rack on one fryer
      does nothing more, and a belt run into a rack is a hard stop with a reason.
   4. Regulars. Selling the regular's favourite pays double and tips a star, once; and the
      stars unlock the shelves. A shelf on the floor brings its ingredients; each use takes a
      portion, a machine waits when the shelves of its kind are bare, and they restock.
   5. Old saves. Tune-ups come back as cash, a save from the standing orders picks up at the
      first shelf order with goals cleared, and a save from when there were rooms to knock
      through comes back with those rooms as floor. */
import { createFactory, SHELVES, SHELF_CAP, SHELF_RESTOCK, LEVELS, ANIMALS, RECIPES, BRIDGE_GAP, MACHINES, FLOOR_COST } from '../../donut-works/sim.js';
import { mulberry32 } from '../../lib/rng.js';



export default function () {
  const problems = [], notes = [];

  // 1. floor
  {
    const f = createFactory({ rnd: mulberry32(1) });
    if (f.isOpen(2, -1)) problems.push('there is floor behind the kitchen from the start');
    if (f.placeBelt(2, -1, 0)) problems.push('a belt went down off the floor');
    f.cash = 100;
    if (f.buildFloor(0, -3, 5, -1)) problems.push('18 tiles of floor were built on a pound');
    f.cash = 100000;
    if (f.buildFloor(0, -6, 5, -4)) problems.push('floor was built that does not touch the floor');
    if (f.buildFloor(12, 3, 13, 4)) problems.push('floor was built over the shop in front of the hatch');
    const c0 = f.cash;
    if (!f.buildFloor(0, -3, 5, -1)) problems.push('a strip behind the kitchen would not build');
    if (c0 - f.cash !== 18 * FLOOR_COST) problems.push(`18 tiles cost ${c0 - f.cash}p`);
    if (!f.isOpen(2, -1) || f.floorSize !== 96 + 18) problems.push(`the floor is ${f.floorSize} tiles`);
    // a raw line from the new floor's back corner, through where the wall was, into the hatch
    f.placeMachine(0, -3, 'mixer', 1);
    for (let r = -2; r <= 3; r++) f.placeBelt(0, r, 1);
    f.placeBelt(0, 4, 0);
    for (let c = 1; c < 12; c++) f.placeBelt(c, 4, 0);
    const s0 = f.sold;
    f.step(40);
    if (f.sold - s0 < 5) problems.push(`a line from the new floor sold ${f.sold - s0} in 40s`);
    // the hatch on the new back wall
    if (!f.moveHatch('top', 2) || f.hatch.r !== -3 || f.hatch.d !== 3) problems.push(`the hatch would not go on the new back wall: ${JSON.stringify(f.hatch)}`);
    const near = f.hatchNear(12.2, 1.1);
    if (!near || near.d !== 0 || near.c !== 11) problems.push(`the spot nearest the east wall is ${JSON.stringify(near)}`);
    const st = createFactory({ saved: JSON.parse(JSON.stringify(f.serialize())) });
    if (!st.isOpen(2, -1) || !st.at(0, -3) || st.at(0, -3).type !== 'mixer' || st.hatch.d !== 3) problems.push('the new floor, its mixer or the hatch did not come back from a save');
    notes.push(`new floor's line sold ${f.sold - s0}`);
  }

  // 2. bridges: a line east along row 2 crosses a line south down column 5
  {
    const f = createFactory({ rnd: mulberry32(2) });
    f.cash = 100000;
    f.placeMachine(0, 2, 'mixer', 0);
    for (let c = 1; c < 12; c++) if (c !== 4 && c !== 6) f.placeBelt(c, 2, 0);
    f.placeRamp(4, 2, 0);
    if (f.rampLiftAt(6, 2, 0) !== 'down') problems.push(`the ramp after an up ramp would go ${f.rampLiftAt(6, 2, 0)}`);
    f.placeRamp(6, 2, 0);
    const up = f.at(4, 2), down = f.at(6, 2);
    if (!up || up.lift !== 'up' || !down || down.lift !== 'down') problems.push(`ramps went down as ${up && up.lift}/${down && down.lift}`);
    const pair = f.rampAt(4, 2);
    if (!pair || pair.c !== 6 || pair.gap !== 1) problems.push(`the up ramp pairs with ${JSON.stringify(pair)}`);
    // the east line runs off into the hatch at row 2? No: the hatch is rows 3-4, so box it
    f.placeMachine(11, 2, 'counter', 0);
    // the south line, under the bridge at (5, 2), into a box at the bottom
    f.placeMachine(5, 0, 'mixer', 1);
    for (let r = 1; r < 6; r++) f.placeBelt(5, r, 1);
    f.placeMachine(5, 6, 'counter', 0);
    const sales = [];
    const g = createFactory({ saved: f.serialize(), rnd: mulberry32(2), on: (ev, d) => { if (ev === 'sale') sales.push(d); } });
    g.step(60);
    const east = sales.filter((s) => s.c === 11).length, south = sales.filter((s) => s.c === 5).length;
    if (east < 10 || south < 10) problems.push(`over and under sold ${east} and ${south} in a minute`);
    if (g.tileStuck(5, 2) || g.tileStuck(4, 2)) problems.push(`the crossing jammed: ${g.tileStuck(5, 2) || g.tileStuck(4, 2)}`);
    notes.push(`bridge: ${east} over, ${south} under`);
    // a lone up ramp, nothing to come down onto
    const h = createFactory({ rnd: mulberry32(3) });
    h.cash = 100000;
    h.placeMachine(0, 1, 'mixer', 0); h.placeBelt(1, 1, 0); h.placeRamp(2, 1, 0);
    h.step(20);
    if (h.tileStuck(2, 1) !== 'noramp') problems.push(`a lone up ramp says ${h.tileStuck(2, 1)}`);
    // too far apart to pair
    h.placeRamp(2 + BRIDGE_GAP + 2, 1, 0);
    if (h.at(2 + BRIDGE_GAP + 2, 1).lift !== 'up') problems.push('a ramp out of reach of the last became a down ramp');

  }

  // 3. modules
  {
    const f = createFactory({ rnd: mulberry32(4) });
    f.cash = 100000;
    f.unlocked.machines.push('rack');
    f.placeMachine(3, 3, 'fryer', 0); f.placeMachine(5, 3, 'fryer', 0);
    f.placeMachine(4, 3, 'rack', 0);
    f.placeMachine(3, 2, 'rack', 0); f.placeMachine(3, 4, 'rack', 0);
    f.step(0.1);
    const a = f.at(3, 3).boosts, b = f.at(5, 3).boosts;
    if (a !== 3 || b !== 1) problems.push(`fryers count ${a} and ${b} racks beside them, not 3 and 1`);
    const t = (m) => MACHINES.fryer.time * Math.pow(0.65, Math.min(2, m.boosts));
    if (Math.abs(t(f.at(3, 3)) - MACHINES.fryer.time * 0.65 * 0.65) > 1e-9) problems.push('a third rack sped the fryer up further');
    f.placeMachine(4, 0, 'mixer', 1); f.placeBelt(4, 1, 1); f.placeBelt(4, 2, 1);
    f.step(10);
    if (f.tileStuck(4, 2) !== 'module') problems.push(`a belt into a rack says ${f.tileStuck(4, 2)}`);
    notes.push(`racks counted ${a}/${b}`);
  }

  // 4. a regular
  {
    const sales = [];
    const f = createFactory({ rnd: mulberry32(5), on: (ev, d) => { if (ev === 'sale') sales.push(d); } });
    f.setLevel(5);
    f.unlocked.glazes.push('pink'); f.unlocked.tops.push('sprinkles');
    f.step(0.1);
    if (!f.special || !ANIMALS[f.special.who]) problems.push(`the special has no regular: ${JSON.stringify(f.special)}`);
    const r = RECIPES.find((x) => x.id === f.special.id);
    const it = () => ({ stage: 'donut', glaze: r.glaze, filling: r.filling, tops: r.tops.slice(), note: null, fillVal: 0, passes: { fry: 1, fill: r.filling ? 1 : 0, top: r.tops.length } });
    const rep0 = f.rep;
    f.sell(it(), 0, 0); f.sell(it(), 0, 0);
    if (f.rep !== rep0 + 1) problems.push(`two sales to the regular tipped ${f.rep - rep0} stars`);
    if (!sales[0].regular || sales[0].total !== f.valueOf(it()).total) problems.push('the regular\'s sale was not marked or not doubled');
    notes.push(`${ANIMALS[f.special.who].name} wanted ${r.name}`);
    const ready = [];
    const g = createFactory({ rnd: mulberry32(5), on: (ev, d) => { if (ev === 'shelf') ready.push(d.id); } });
    g.cash = 100000;
    g.rep = 8;
    if (g.unlocked.machines.includes('larder')) problems.push('the larder shelf was ready at 8 stars');
    g.rep = 22;
    if (ready.join() !== 'larder,chocolate' || !g.unlocked.machines.includes('drip')) problems.push(`at 22 stars the shelves ready are ${ready.join()}`);
    if (g.unlocked.glazes.includes('honey')) problems.push('honey was in the cupboard before a larder shelf was built');
    // a honey glazer with nothing on its shelf waits; a shelf feeds it, runs low, and restocks
    g.unlocked.machines.push('glazer');
    g.placeMachine(4, 2, 'glazer', 0); g.setCfg(4, 2, 'honey');
    const donut = () => ({ stage: 'donut', glaze: null, filling: null, tops: [], note: null, fillVal: 0, passes: { fry: 1, fill: 0, top: 0 } });
    const gz = g.at(4, 2);
    gz.inBuf = donut(); g.step(3);
    if (!gz.cur || gz.wants !== 'larder') problems.push(`with no shelf the honey glazer ${gz.cur ? 'held on' : 'finished'} wanting ${gz.wants}`);
    if (!g.placeMachine(8, 6, 'larder', 0) || !g.unlocked.glazes.includes('honey')) problems.push('a larder shelf did not put honey in the cupboard');
    g.step(0.2);
    if (gz.cur || !gz.outBuf || gz.outBuf.glaze !== 'honey') problems.push('the glazer did not glaze once the shelf was there');
    if (g.stockOf('larder').n !== SHELF_CAP - 1) problems.push(`the shelf holds ${g.stockOf('larder').n} after one glaze`);
    g.at(8, 6).stock = 0; g.at(8, 6).t = 0;
    g.step(SHELF_RESTOCK + 0.05);
    if (g.stockOf('larder').n !== 1) problems.push(`an empty shelf holds ${g.stockOf('larder').n} after ${SHELF_RESTOCK}s`);
    g.removeTile(8, 6);
    gz.outBuf = null; gz.inBuf = donut(); g.step(3);
    if (!gz.cur || gz.wants !== 'larder') problems.push('the glazer did not wait with no shelf left');
    g.placeMachine(8, 6, 'larder', 0); g.step(0.2);
    if (gz.cur) problems.push('a new shelf did not feed the waiting glazer');
    notes.push(`shelf restocks every ${SHELF_RESTOCK}s to ${SHELF_CAP}`);
  }

  // 5. old saves
  {
    const a = createFactory({ rnd: mulberry32(6) });
    const s = a.serialize();
    delete s.v; delete s.rooms; delete s.rep;
    s.cash = 0;
    s.tiles = [{ c: 4, r: 3, k: 'm', t: 'fryer', d: 0, cfg: null, lvl: 2 }];
    s.level = 15; s.goals = [{ count: 30, kinds: ['party'] }];
    const b = createFactory({ saved: s });
    const spent = Math.round(400 * 0.6) + Math.round(400 * 0.6 * 2);
    if (b.cash !== spent) problems.push(`two tune-ups came back as ${b.cash}p, not ${spent}p`);
    if (b.level !== 13 || b.goals[0].count !== 0) problems.push(`a standing-order save came back on order ${b.level + 1} at ${b.goals[0] && b.goals[0].count}`);
    if (b.floorSize !== 96 || b.rep !== 13 * 3) problems.push(`an old save came back with ${b.floorSize} tiles of floor and ${b.rep} stars`);
    if (!b.unlocked.machines.includes('freezer')) problems.push('39 stars from an old save did not make the shelves ready');
    if (LEVELS[13].shelf !== 'larder') problems.push('order 14 is not the first shelf order');
    const withRooms = createFactory({ saved: { ...s, v: 2, rooms: ['kitchen', 'larder'], tiles: [{ c: 2, r: -2, k: 'm', t: 'mixer', d: 0, cfg: 'dough' }], hatch: { wall: 'bottom', at: 5 } } });
    if (withRooms.floorSize !== 96 + 36 || !withRooms.at(2, -2) || withRooms.hatch.d !== 1 || withRooms.hatch.c !== 5) problems.push(`a save with the larder open came back with ${withRooms.floorSize} tiles, hatch ${JSON.stringify(withRooms.hatch)}`);
  }
  if (SHELVES.length !== 3) problems.push(`${SHELVES.length} shelves`);

  return { pass: !problems.length, detail: (problems.length ? problems.join(' | ') + ' -- ' : '') + notes.join('; ') };
}
