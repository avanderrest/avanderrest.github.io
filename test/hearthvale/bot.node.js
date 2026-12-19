/* A bot plays Hearthvale for three weeks through the real verbs, on three seeds.

   The gameplay is Hearthvale's, on the old Reedwater's lake: it lays rooms round the green the way a
   player would — the boathouse first so the fisher starts, fields and pens to feed, a
   woodcutter and a mason, a well, bedrooms only as the beds fill — and it does the two things
   the plan says a bot will never choose on its own: it lays a bedroom on the far shore, and,
   once the island's old tree is felled, a room on an island. Trees and rocks in the way are
   marked for clearing; someone rows out and deals with them.

   It keeps the village fed before it grows: people only arrive while the barn holds food, a
   field goes in for every four or so, and a bedroom only goes up when there is food to spare
   and every bed is taken. Each hour it looks at the village and does one or two things.

   The case checks the village grows, eats, builds and is not glum; that a far-shore room was
   finished and the builders really crossed water (afloat time and water legs); that the
   fisher's catch reached the stores; and that nobody got stuck with no way to where they were
   going.

   plan(w, log, marked) and grow(seed, days) are exported so save.node.js can grow a village
   the same way. */
import { createHearthvale, SEC_PER_HOUR, N } from '../../hearthvale/sim.js';
import { ROOMS, PLOTS, FOODS, FURN_KEYS, FURN, footprint } from '../../hearthvale/pieces.js';
import { FW } from '../../hearthvale/world.js';

// Trades in the order a sensible village fills them: wood first (everything needs logs), then
// food off the lake and the land, then the rest.
const JOB_ORDER = ['woodcutter', 'fisher', 'farmer', 'miner', 'innkeeper', 'baker', 'henwife', 'dairy',
  'shepherd', 'maid', 'forester', 'smith', 'weaver', 'chef', 'barber', 'merchant', 'librarian', 'guard', 'royal'];

// Is build cell (x, z) worth a fits() call? Free of pieces, on land, and clear of trees and
// rocks — everything fits() would refuse, checked off the cheap arrays.
function cellClear(w, x, z) {
  if (w.pieceAt(x, z) || !w.world.cellLand(x, z)) return false;
  const bx = x * 4, bz = z * 4;
  for (let dz = 0; dz < 4; dz++) for (let dx = 0; dx < 4; dx++) {
    const n = w.nature[(bz + dz) * FW + bx + dx];
    if (n === N.TREE || n === N.ROCK) return false;
  }
  return true;
}

// A spot for room t near the green (or a plot of `size`): it fits, its doorway opens onto
// ground the village can reach (rowing counts), and it keeps a ring of clear ground round it
// so nothing later walls a doorway in. Build cells standing trees or rocks are collected in
// `blocked` (the woodcutter and miner can clear them); the scan stops early once the wood
// around is clearly too thick to search past.
export function spotFor(w, t, size = 0, blocked = [], ringTo = 12) {
  const G = w.GREEN;
  let thick = 0;
  for (let ring = 1; ring <= ringTo; ring++) {
    for (let dz = -ring; dz <= ring; dz++) for (let dx = -ring; dx <= ring; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
      const x = G.x + dx, z = G.z + dz;
      if (w.pieceAt(x, z) || !w.world.cellLand(x, z)) continue;
      if (!cellClear(w, x, z)) { blocked.push({ x, z }); if (++thick > 400) return null; continue; }
      if (size) {
        const f = w.plotFits(t, x, z, x + size - 1, z + size - 1);
        if (!f.ok) continue;
        if (f.loose) continue;
        return { x, z, x1: x + size - 1, z1: z + size - 1 };
      }
      // cheap first: is the ring round it clear of pieces? (fits floods the whole map)
      const pre = footprint(t, x, z, 0);
      if (pre.some((c) => [-1, 0, 1].some((ez) => [-1, 0, 1].some((ex) => {
        const p = w.pieceAt(c.x + ex, c.z + ez);
        return p && p.t !== 'path';
      })))) continue;
      for (let r = 0; r < 4; r++) {
        const f = w.fits(t, x, z, r);
        if (!f.ok || f.loose) continue;
        let clear = true;
        for (const c of f.cells) for (let ez = -1; ez <= 1 && clear; ez++) for (let ex = -1; ex <= 1 && clear; ex++) {
          const p = w.pieceAt(c.x + ex, c.z + ez);
          if (p && !f.cells.some((q) => q.x === c.x + ex && q.z === c.z + ez) && p.t !== 'path') clear = false;
        }
        if (!clear) continue;
        return { x, z, r };
      }
    }
  }
  return null;
}

// Mark what stands in the way of the next build, nearest first, at most a woodcutter's worth:
// a marked tree or rock is felled or broken first, so the marks stay where the village wants
// to build and the reach the workers actually have.
function clearWay(w, blocked, marked, log) {
  if (marked.size >= 90) return;
  for (const c of blocked) {
    const key = c.x + ',' + c.z;
    if (marked.has(key) || w.pieceAt(c.x, c.z)) continue;
    const m = w.mark(c.x, c.z);
    if (m.ok) { marked.add(key); log.push(`d${w.S.day} mark ${key}`); return; }
  }
}

// Make room for a big room: find the nearest piece-free patch of build cells (with its ring,
// so a room there clears the spot search too), and if the wood standing in it is not too
// thick, mark exactly that patch, so the woodcutter's work opens the one spot the village is
// waiting for.
function makePatch(w, wide, marked, log) {
  const G = w.GREEN;
  for (let ring = 1; ring <= 10; ring++) {
    for (let dz = -ring; dz <= ring; dz++) for (let dx = -ring; dx <= ring; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
      const x = G.x + dx, z = G.z + dz;
      const treed = [];
      let ok = true;
      for (let pz = -1; pz <= wide && ok; pz++) for (let px = -1; px <= wide && ok; px++) {
        const bx = x + px, bz = z + pz;
        if (!w.world.cellLand(bx, bz) || w.pieceAt(bx, bz)) { ok = false; break; }
        for (let dz2 = 0; dz2 < 4; dz2++) for (let dx2 = 0; dx2 < 4; dx2++) {
          const n = w.nature[(bz * 4 + dz2) * FW + bx * 4 + dx2];
          if (n === N.TREE || n === N.ROCK) treed.push({ x: bx, z: bz, key: bx + ',' + bz });
        }
      }
      if (!ok || treed.length > 44) continue;
      for (const c of treed) {
        if (marked.has(c.key)) continue;
        const m = w.mark(c.x, c.z);
        if (m.ok) { marked.add(c.key); log.push(`d${w.S.day} clear patch ${c.key}`); }
      }
      if (treed.length) return true;
    }
  }
  return false;
}

// A bedroom on the far shore: the nearest far-shore build cell the lake cuts off. Only the
// nearest handful are tried, and only when there is nothing placed there yet.
function farShore(w, log) {
  const cands = [];
  for (let bz = 0; bz < 36; bz++) for (let bx = 0; bx < 40; bx++) {
    if (w.world.region(bx, bz) !== 2 || !w.world.cellLand(bx, bz) || w.pieceAt(bx, bz)) continue;
    cands.push({ bx, bz, d: Math.hypot(bx - w.GREEN.x, bz - w.GREEN.z) });
  }
  cands.sort((a, b) => a.d - b.d);
  for (const c of cands.slice(0, 14)) {
    if (!cellClear(w, c.bx, c.bz)) continue;
    for (let r = 0; r < 4; r++) {
      const f = w.fits('bedroom', c.bx, c.bz, r);
      if (f.ok && !f.loose) {
        const res = w.place('bedroom', c.bx, c.bz, r);
        if (res.ok) { log.push(`d${w.S.day} far-shore bedroom ${c.bx},${c.bz}r${r}`); return true; }
      }
    }
  }
  return false;
}

// A room on an island, where cellLand allows: the island's old tree must come down first, so
// mark its cell and let the woodcutter row out and fell it.
const ISLAND_ROOMS = ['kitchen', 'woodcutter', 'laundry', 'forester', 'mason', 'barber'];
function islandRoom(w, log, marked) {
  for (let bz = 0; bz < 36; bz++) for (let bx = 0; bx < 40; bx++) {
    if (w.world.region(bx, bz) < 3 || !w.world.cellLand(bx, bz) || w.pieceAt(bx, bz)) continue;
    for (const t of ISLAND_ROOMS) for (let r = 0; r < 4; r++) {
      const f = w.fits(t, bx, bz, r);
      if (f.ok && !f.loose) { const res = w.place(t, bx, bz, r); if (res.ok) { log.push(`d${w.S.day} island ${t} ${bx},${bz}r${r}`); return true; } }
      if (/tree|rock/i.test(f.why || '')) {
        const key = bx + ',' + bz;
        if (!marked.has(key)) { const m = w.mark(bx, bz); if (m.ok) { marked.add(key); log.push(`d${w.S.day} mark island tree ${bx},${bz}`); return true; } }
      }
    }
  }
  return false;
}

// A marked rock is one the miner can reach (marks reach further than an unmarked rock):
// when sites are waiting for stone and the barn is short, mark the nearest rock that stands
// within a walk and a row of the mason.
function markRock(w, marked, log) {
  const mason = w.P.find((p) => p.t === 'mason' && p.built);
  const at = mason ? { x: mason.x * 4 + 2, z: mason.z * 4 + 2 } : { x: w.GREEN.x * 4 + 2, z: w.GREEN.z * 4 + 2 };
  const rocks = [...w.rocks].sort((a, b) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z));
  for (const r of rocks) {
    if (Math.hypot(r.x - at.x, r.z - at.z) > 68) break;
    const fi = Math.floor(r.z) * FW + Math.floor(r.x);
    if (w.marks.has(fi)) continue;
    const m = w.mark(Math.floor(r.x / 4), Math.floor(r.z / 4));
    if (m.ok) { marked.add(Math.floor(r.x / 4) + ',' + Math.floor(r.z / 4)); log.push(`d${w.S.day} mark rock ${r.x.toFixed(0)},${r.z.toFixed(0)}`); return; }
  }
}

// The bot's turn: look at the village, do one or two things.
export function plan(w, log = [], marked = new Set()) {
  const st = w.stats();
  const has = (t) => w.P.filter((p) => p.t === t).length;
  const buildingT = (t) => has(t) > builtT(t);          // placed but not finished
  const builtT = (t) => w.P.filter((p) => p.t === t && p.built).length;
  const n = st.people;
  const food = FOODS.reduce((m, g) => m + (st.stock[g] || 0), 0);
  const perHead = n ? food / n : 99;
  const open = w.openings();

  // The village starts empty: the first home goes up at once, and the first folk move into
  // it next turn. Once anyone lives here, rooms are built for them, the usual way.
  if (st.people === 0 && !w.P.some((p) => ROOMS[p.t] && p.built)) {
    const s = spotFor(w, 'bedroom', 0, []);
    if (s && w.place('bedroom', s.x, s.z, s.r).ok) log.push(`d${st.day} first home, built at once`);
    else clearWay(w, [], marked, log);
    return;
  }

  // people into free beds while the barn holds food (grain pressed against the cap is
  // production with nowhere to go, not a lean larder), with a trade while enough builders remain
  const fed = perHead >= 5 || (st.stock.grain || 0) >= st.cap - 5;
  if (w.room() > 0 && (fed || st.day <= 2)) {
    const builders = w.V.filter((v) => !v.job).length;
    const job = builders >= Math.ceil(n / 3) ? JOB_ORDER.find((j) => open[j] > 0) : null;
    const r = w.placePerson(job || null);
    if (r.ok) log.push(`d${st.day} +${r.v.name}${job ? ' ' + job : ''}`);
  }
  // anyone without a trade takes a place that has come free (leave a few builders free)
  for (const v of w.V) {
    if (v.job) continue;
    const builders = w.V.filter((q) => !q.job).length;
    if (builders <= 2) break;
    const j = JOB_ORDER.find((k) => open[k] > 0);
    if (j && w.setTrade(v.id, j).ok) { open[j]--; log.push(`d${st.day} ${v.name} ${j}`); }
  }
  // furnish a home with something it lacks, once the barn can spare it
  if (st.total > 40 && Math.floor(w.S.hour) === 17) {
    const homes = w.P.filter((p) => p.built && ROOMS[p.t] && ROOMS[p.t].kind === 'home');
    for (const h of homes) {
      const hid = w.household(h);
      const have = new Set(w.homeRooms(hid).flatMap((r) => r.decor.map((d) => d.k)));
      const k = FURN_KEYS.find((f) => !have.has(f) && Object.entries(FURN[f].cost).every(([g, c]) => (st.stock[g] || 0) >= c + 8));
      if (k && w.furnish(k, h.id).ok) { log.push(`d${st.day} furnish ${k}`); break; }
    }
  }
  // sites that can get on: two at a time is as much as the builders can raise
  const building = w.P.filter((p) => !p.built && (ROOMS[p.t] || PLOTS[p.t]) &&
    (w.delivered(p) || Object.keys(w.siteNeeds(p)).some((g) => (st.stock[g] || 0) > 0))).length;
  if (building >= 2) return;

  const farLaid = w.P.some((p) => ROOMS[p.t] && w.world.region(p.x, p.z) === 2);
  const islLaid = w.P.some((p) => ROOMS[p.t] && w.world.region(p.x, p.z) >= 3);
  const fieldWanted = () => (builtT('field') < Math.max(1, Math.ceil(n / 4)) || perHead < 6) &&
    (st.stock.grain || 0) < st.cap - 15 && !w.P.some((p) => p.t === 'field' && !p.built);
  const order = [
    ['boathouse', () => has('boathouse') < 1],
    ['field', fieldWanted, 3],
    ['woodcutter', () => has('woodcutter') < 1],
    ['mason', () => has('mason') < 1],
    ['FARSHORE', () => st.day >= 3 && !farLaid],
    ['bedroom', () => w.room() <= 0 && has('bedroom') < 9 && (fed || st.day <= 2)],
    ['well', () => builtT('well') * 8 < n + 2 && !buildingT('well')],
    ['coop', () => has('coop') < 1 && perHead < 14, 3],
    ['dining', () => has('dining') < 1],
    ['tavern', () => has('tavern') < 1],
    ['parlour', () => has('parlour') < 1],
    ['bakery', () => has('bakery') < 1],
    ['field', () => builtT('field') < Math.max(2, Math.ceil(n / 4)) &&
      (st.stock.grain || 0) < st.cap - 15 && !w.P.some((p) => p.t === 'field' && !p.built), 3],
    ['paddock', () => has('paddock') < 1, 3],
    ['pen', () => has('pen') < 1, 3],
    ['kitchen', () => has('kitchen') < 1],
    ['laundry', () => has('laundry') < 1],
    ['forester', () => has('forester') < 1],
    ['bedroom', () => w.room() <= 0 && has('bedroom') < 9 && fed],
  ];
  // The one-off goals come first, each at most one new site a turn: a bedroom on the far
  // shore, a room on an island once its old tree is down, and a barn the moment any good
  // crowds the stores (the cap throttles food and people alike). Then the usual order.
  let laid = 0, scans = 0;
  const blocked = [];
  if (st.day >= 3 && !farLaid && farShore(w, log)) laid++;
  if (laid < 2 && st.day >= 5 && !islLaid && islandRoom(w, log, marked)) laid++;
  if (laid < 2 && !w.P.some((p) => p.t === 'barn' && !p.built) &&
      Object.values(st.stock).some((q) => q > st.cap - 15) && has('barn') < 4) {
    const s = spotFor(w, 'barn', 0, blocked, 14);
    if (s && w.place('barn', s.x, s.z, s.r).ok) { log.push(`d${st.day} barn`); laid++; }
    else makePatch(w, 2, marked, log);   // the nearest 2x2 patch and its ring: mark what stands there
  }
  // more felling crews while the marks outrun the woodcutter (a lodge every dozen or so)
  if (laid < 2 && marked.size > 12 && has('woodcutter') < Math.min(3, 1 + Math.floor(marked.size / 15))) {
    const s = spotFor(w, 'woodcutter', 0, blocked);
    if (s && w.place('woodcutter', s.x, s.z, s.r).ok) { log.push(`d${st.day} woodcutter`); laid++; }
  }
  // and a rock marked when stone is wanted and the barn is short of it
  if (laid < 2 && (st.stock.stone || 0) < 8 &&
      w.P.some((p) => !p.built && (w.siteNeeds(p).stone || 0) > 0)) markRock(w, marked, log);
  // Lay what is wanted; a search that finds nothing (the wood is in the way) does not stop
  // the rest of the order, and a plot that will not fit at its full size tries one smaller.
  for (const [t, want, size] of order) {
    if (!want()) continue;
    const s = (spotFor(w, t, size || 0, blocked)) ||
      (size > 2 ? spotFor(w, t, size - 1, blocked) : null);
    if (!s) { if (++scans >= 3) break; continue; }
    const res = size ? w.paint(t, s.x, s.z, s.x1, s.z1) : w.place(t, s.x, s.z, s.r);
    if (res.ok) { log.push(`d${st.day} ${t}`); if (++laid >= 2) break; }
    else if (res.why) log.push(`d${st.day} ${t} refused: ${res.why}`);
  }
  if (laid === 0) clearWay(w, blocked, marked, log);
}

// Play seed for `days` village days with the bot. Returns what the case reads, all sampled
// as the run goes: hungry person-hours, afloat seconds and water legs, the fish peak.
export function grow(seed, days, dice = 7) {
  const w = createHearthvale({});
  w.seedDice(dice);
  w.newGame(seed);
  const log = [];
  const dt = 0.25;
  const perHour = Math.round(SEC_PER_HOUR / dt);
  const marked = new Set();
  let hungerHours = 0, i = 0, afloatSec = 0, legs = 0, maxFish = 0, fishIn = 0, lastFish = 0;
  const wasAfloat = new Set();
  const minMood = [];
  while (w.S.day <= days) {
    if (i % perHour === 0) {
      plan(w, log, marked);
      const now = w.S.day * 24 + w.S.hour;
      hungerHours += w.V.filter((v) => now - v.ate > 20).length;
    }
    if (i % 4 === 0) {   // once a sim second
      for (const v of w.V) {
        if (v.afloat) { afloatSec++; if (!wasAfloat.has(v.id)) { legs++; wasAfloat.add(v.id); } }
        else wasAfloat.delete(v.id);
      }
      // fish only ever arrives by the fisher's hand: count what went in, however much was eaten
      const f = w.S.stock.fish || 0;
      if (f > lastFish) fishIn += f - lastFish;
      if (f > maxFish) maxFish = f;
      lastFish = f;
    }
    if (i % (perHour * 24) === 0 && w.V.length) minMood.push(Math.min(...w.V.map((v) => v.mood)));
    w.step(dt);
    i++;
  }
  return { w, log, hungerHours, afloatSec, legs, maxFish, fishIn, minMood, marked };
}

export default function () {
  const problems = [];
  const rows = [];
  for (const seed of [11, 2026, 90210]) {
    const { w, log, hungerHours, afloatSec, legs, maxFish, fishIn } = grow(seed, 21);
    const st = w.stats();
    const builtCount = w.P.filter((p) => p.built && (ROOMS[p.t] || PLOTS[p.t])).length;
    const moods = w.V.map((v) => v.mood);
    const avg = moods.reduce((a, b) => a + b, 0) / Math.max(1, moods.length);
    const jobs = new Set(w.V.map((v) => v.job).filter(Boolean));
    const farBuilt = w.P.filter((p) => p.built && ROOMS[p.t] && w.world.region(p.x, p.z) === 2).length;
    const islPlaced = w.P.filter((p) => ROOMS[p.t] && w.world.region(p.x, p.z) >= 3).length;
    const islBuilt = w.P.filter((p) => p.built && ROOMS[p.t] && w.world.region(p.x, p.z) >= 3).length;
    rows.push(`seed ${seed}: ${st.people} people, ${builtCount} built, mood ${Math.round(avg)}, ` +
      `${jobs.size} trades, lost ${w.S.lost || 0}, hungry-hours ${hungerHours}, fish in ${fishIn} (peak ${maxFish}), ` +
      `afloat ${afloatSec}s in ${legs} legs, far shore ${farBuilt} built, island ${islPlaced} placed/${islBuilt} built, ` +
      `stock ${Object.entries(st.stock).filter(([, n]) => n).map(([g, n]) => g + n).join(' ')}`);
    if (st.people < 10) problems.push(`seed ${seed}: only ${st.people} people after three weeks`);
    if (builtCount < 10) problems.push(`seed ${seed}: only ${builtCount} rooms and plots finished`);
    if (avg < 50) problems.push(`seed ${seed}: average mood ${Math.round(avg)}`);
    if (avg > 75) problems.push(`seed ${seed}: average mood ${Math.round(avg)} — too easy to keep them cheery?`);
    if ((w.S.lost || 0) > 40) problems.push(`seed ${seed}: ${w.S.lost} times someone had no way to where they were going`);
    if (hungerHours > st.people * 24) problems.push(`seed ${seed}: ${hungerHours} hungry person-hours`);
    if (!farBuilt) problems.push(`seed ${seed}: no room was finished on the far shore`);
    if (legs < 5 || afloatSec < 30) problems.push(`seed ${seed}: builders hardly crossed water (${legs} legs, ${afloatSec}s afloat)`);
    if (maxFish <= 0) problems.push(`seed ${seed}: no fish ever reached the stores`);
    if (islPlaced && !islBuilt) problems.push(`seed ${seed}: an island room was laid out but never finished`);
  }
  return { pass: !problems.length, detail: (problems.length ? problems.join(' | ') + ' -- ' : '') + rows.join(' || ') };
}

