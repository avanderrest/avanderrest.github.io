/* A bot plays Hearthvale for three weeks through the real verbs, on three seeds.

   It lays out what a player would: the free bedroom and two people first, then a woodcutter,
   a field, a mason's yard, a well and a barn; more bedrooms as the beds fill; whatever renown
   unlocks next; furniture once the barn has some to spare. Each hour it looks at the village
   and does at most a couple of things. The case checks the village grows, eats, builds and
   is not glum, and that nobody got stuck with no way to where they were going.

   plan(w) is exported so save.node.js can grow a village the same way. */
import { createHearthvale, SEC_PER_HOUR } from '../../hearthvale/sim.js';
import { ROOMS, PLOTS, JOBS, FURN_KEYS, FURN, footprint, frontDoor, DIRS } from '../../hearthvale/pieces.js';

// A spot for t near the green: it fits, its doorway opens onto open ground, and it keeps a
// cell of clear ground round it so nothing later walls a doorway in.
export function spotFor(w, t, near = w.GREEN, plot = null) {
  for (let ring = 1; ring < 16; ring++) {
    for (let dz = -ring; dz <= ring; dz++) for (let dx = -ring; dx <= ring; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
      const x = near.x + dx, z = near.z + dz;
      for (let r = 0; r < 4; r++) {
        let cells;
        if (plot) {
          const f = w.plotFits(t, x, z, x + plot - 1, z + plot - 1);
          if (!f.ok || f.loose) continue;
          cells = f.cells;
        } else {
          // cheap first: is the ring round it clear? (fits() floods the valley)
          const pre = footprint(t, x, z, r);
          if (pre.some((c) => [-1, 0, 1].some((ez) => [-1, 0, 1].some((ex) => { const p = w.pieceAt(c.x + ex, c.z + ez); return p && p.t !== 'path'; })))) continue;
          const f = w.fits(t, x, z, r);
          if (!f.ok || f.loose) continue;
          cells = f.cells;
        }
        let clear = true;
        for (const c of cells) for (let ez = -1; ez <= 1 && clear; ez++) for (let ex = -1; ex <= 1 && clear; ex++) {
          const p = w.pieceAt(c.x + ex, c.z + ez);
          if (p && !cells.some((q) => q.x === c.x + ex && q.z === c.z + ez) && p.t !== 'path') clear = false;
          if (Math.hypot(c.x + ex - w.GREEN.x, c.z + ez - w.GREEN.z) < 1.6) clear = false;   // keep the cart free
        }
        if (!clear) continue;
        if (!plot && ROOMS[t]) {
          const d = frontDoor(t, x, z, r), ox = d.x + DIRS[d.side][0], oz = d.z + DIRS[d.side][1];
          if (!w.walkable(ox, oz)) continue;
        }
        return plot ? { x, z, x1: x + plot - 1, z1: z + plot - 1 } : { x, z, r };
      }
    }
  }
  return null;
}

// The bot's turn: look at the village, do one or two things.
export function plan(w, log = []) {
  const st = w.stats();
  const has = (t) => w.P.filter((p) => p.t === t).length;
  // sites that can get on: the barn has something they still need, or they have it all
  const building = w.P.filter((p) => !p.built && (ROOMS[p.t] || PLOTS[p.t] || p.t === 'well') &&
    (w.delivered(p) || Object.keys(w.siteNeeds(p)).some((g) => (st.stock[g] || 0) > 0))).length;
  const lay = (t, size) => {
    if (!w.unlocked(t)) return false;
    const s = spotFor(w, t, w.GREEN, size || null);
    if (!s) return false;
    const res = size ? w.paint(t, s.x, s.z, s.x1, s.z1) : w.place(t, s.x, s.z, s.r);
    if (res.ok) log.push(`d${st.day} ${t}`);
    return res.ok;
  };
  if (!has('bedroom')) { lay('bedroom'); return; }
  // people into free beds, with a job if there is one going
  if (w.room() > 0) {
    const open = w.openings();
    const food = ['grain', 'bread', 'eggs', 'milk', 'stew'].reduce((n, g) => n + (st.stock[g] || 0), 0);
    const want = Object.keys(open).filter((j) => open[j] > 0).sort((a, b) => (b === 'farmer' && food < 40) - (a === 'farmer' && food < 40));
    w.addPerson(want[0] || null);
  }
  // anyone without a trade takes a place that has come free
  const open = w.openings();
  for (const v of w.V) {
    if (v.job && v.work) continue;
    const j = Object.keys(open).find((k) => open[k] > 0);
    if (j && w.setJob(v.id, j).ok) { open[j]--; log.push(`d${st.day} ${v.name} ${j}`); }
  }
  // furnish a home with something it lacks
  if (st.total > 40 && w.S.hour > 17 && w.S.hour < 18) {
    const homes = w.P.filter((p) => p.built && ROOMS[p.t] && ROOMS[p.t].kind === 'home');
    for (const h of homes) {
      const hid = w.household(h);
      const have = new Set(w.homeRooms(hid).flatMap((r) => r.decor.map((d) => d.k)));
      const k = FURN_KEYS.find((f) => !have.has(f) && Object.entries(FURN[f].cost).every(([g, c]) => (st.stock[g] || 0) >= c + 6));
      if (k && w.furnish(k, h.id).ok) { log.push(`d${st.day} furnish ${k}`); break; }
    }
  }
  if (building >= 2) return;
  const n = st.people;
  const food = ['grain', 'bread', 'eggs', 'milk', 'stew'].reduce((m, g) => m + (st.stock[g] || 0), 0);
  const order = [
    ['woodcutter', () => has('woodcutter') < 1 + Math.floor(n / 9)],
    ['field', () => (has('field') < Math.max(1, Math.ceil(n / 4)) || food < n * 3) && w.openings().farmer === 0 && !w.P.some((p) => p.t === 'field' && !p.built), 3],
    ['mason', () => has('mason') < 1 + Math.floor(n / 12)],
    ['bedroom', () => w.room() <= 0 && has('bedroom') < 15],
    ['well', () => has('well') * 8 < n + 2],
    ['barn', () => Object.values(st.stock).some((q) => q > st.cap - 15) && has('barn') < 4],
    ['forester', () => has('forester') < 1],
    ['dining', () => has('dining') < Math.ceil(has('bedroom') / 2)],
    ['coop', () => has('coop') < 1, 3],
    ['bakery', () => has('bakery') < 1],
    ['parlour', () => has('parlour') < 1],
    ['pen', () => has('pen') < 1, 3],
    ['forge', () => has('forge') < 1],
    ['laundry', () => has('laundry') < 1],
    ['tavern', () => has('tavern') < 1],
    ['weaver', () => has('weaver') < 1],
    ['kitchen', () => has('kitchen') < 1],
    ['paddock', () => has('paddock') < 1, 3],
    ['barber', () => has('barber') < 1],
    ['shop', () => has('shop') < 1],
    ['library', () => has('library') < 1],
    ['barracks', () => has('barracks') < 1],
    ['throne', () => has('throne') < 1],
  ];
  for (const [t, want, size] of order) {
    if (!want()) continue;
    if (!w.unlocked(t)) continue;
    if (lay(t, size)) return;
  }
}

export function grow(seed, days, dice = 7) {
  const w = createHearthvale({});
  w.seedDice(dice);
  w.newGame(seed);
  const log = [];
  const dt = 0.25;
  const perHour = Math.round(SEC_PER_HOUR / dt);
  let hungerHours = 0, i = 0;
  const minMood = [];
  while (w.S.day <= days) {
    if (i % perHour === 0) {
      plan(w, log);
      const now = w.S.day * 24 + w.S.hour;
      hungerHours += w.V.filter((v) => now - v.ate > 20).length;
    }
    if (i % (perHour * 24) === 0 && w.V.length) minMood.push(Math.min(...w.V.map((v) => v.mood)));
    w.step(dt);
    i++;
  }
  return { w, log, hungerHours, minMood };
}

export default function () {
  const problems = [];
  const rows = [];
  for (const seed of [11, 2026, 90210]) {
    const { w, log, hungerHours } = grow(seed, 21);
    const st = w.stats();
    const built = w.P.filter((p) => p.built && (ROOMS[p.t] || PLOTS[p.t])).length;
    const moods = w.V.map((v) => v.mood);
    const avg = moods.reduce((a, b) => a + b, 0) / Math.max(1, moods.length);
    const jobs = new Set(w.V.map((v) => v.job).filter(Boolean));
    const furnished = w.P.reduce((n, p) => n + (p.decor ? p.decor.length : 0), 0);
    rows.push(`seed ${seed}: ${st.people} people, ${built} built, renown ${st.renown}, mood ${Math.round(avg)}, ` +
      `${jobs.size} trades, ${furnished} furniture, lost ${w.S.lost || 0}, hungry-hours ${hungerHours}, ` +
      `stock ${Object.entries(st.stock).filter(([, n]) => n).map(([g, n]) => g + n).join(' ')}`);
    if (st.people < 10) problems.push(`seed ${seed}: only ${st.people} people after three weeks`);
    if (built < 10) problems.push(`seed ${seed}: only ${built} rooms and plots finished`);
    if (avg < 50) problems.push(`seed ${seed}: average mood ${Math.round(avg)}`);
    if ((w.S.lost || 0) > 40) problems.push(`seed ${seed}: ${w.S.lost} times someone had no way to where they were going`);
    if (hungerHours > st.people * 24) problems.push(`seed ${seed}: ${hungerHours} hungry person-hours`);
    if (st.renown < 30) problems.push(`seed ${seed}: renown only ${st.renown}`);
    void log; void JOBS;
  }
  return { pass: !problems.length, detail: (problems.length ? problems.join(' | ') + ' -- ' : '') + rows.join(' || ') };
}
