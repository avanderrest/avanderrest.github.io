/* Played to the end of the catalogue, through the page.

   A fresh lake, one settler before any bed, and then the whole village: every room kind
   built, every plot painted and raised, the well and the outdoor pieces down, every trade
   staffed, every furniture kind placed, an arch and a window set — everything the build
   strip can offer, working as it does when you play. The day is fast-forwarded an hour at a
   time and the village is looked after the way a player would: fields before bedrooms, a
   boathouse so the fisher starts, bedrooms only when every bed is taken, a barn when the
   green fills. Whatever never made it by the day cap is reported; the pass is everything
   standing, every trade at work, every good made, nobody lost. */
const H = window.__hearthvale, w = H.w;
const problems = [], say = [];
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

const ROOM_TARGETS = ['bedroom', 'dining', 'parlour', 'kitchen', 'barn', 'woodcutter', 'mason', 'boathouse',
  'forester', 'bakery', 'forge', 'laundry', 'tavern', 'weaver', 'barber', 'shop', 'library', 'barracks', 'throne'];
const PLOT_TARGETS = ['field', 'coop', 'pen', 'paddock'];
const OUT_TARGETS = ['well', 'flowers', 'shrub', 'bench', 'lamp'];
const OUT_OWN = { well: 2, flowers: 2, shrub: 2, bench: 2, lamp: 2 };
const FURN = ['rug', 'plant', 'lamp', 'chest', 'dresser', 'bookcase', 'armchair', 'picture', 'clock', 'vase'];
const JOBS = ['farmer', 'woodcutter', 'forester', 'miner', 'fisher', 'henwife', 'shepherd', 'dairy', 'baker',
  'smith', 'weaver', 'innkeeper', 'chef', 'maid', 'barber', 'merchant', 'librarian', 'guard', 'royal'];
const HOMES = ['bedroom', 'dining', 'parlour', 'kitchen'];

H.newGame(11);
H.frame(); H.frame();   // the first frames build the layers

const G = w.GREEN;
const has = (t) => w.P.filter((p) => p.t === t).length;
const builtT = (t) => w.P.filter((p) => p.t === t && p.built).length;
const clearCell = (bx, bz) => {
  for (let dz = 0; dz < 4; dz++) for (let dx = 0; dx < 4; dx++) {
    const n = w.nature[(bz * 4 + dz) * 160 + bx * 4 + dx];
    if (n === 1 || n === 4) return false;   // tree or rock
  }
  return true;
};
// a spot near the green, cheapest ring first, clear of what already stands
const spotFor = (t, size = 0) => {
  // pieces of the same kind may abut (homes join into households), others keep their distance
  const avoid = w.P.filter((p) => p.t !== t).map((p) => ({ x: p.x, z: p.z }));
  for (let ring = 1; ring <= 19; ring++) for (let dz = -ring; dz <= ring; dz++) for (let dx = -ring; dx <= ring; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
    const x = G.x + dx, z = G.z + dz;
    if (x === G.x && z === G.z) continue;
    if (avoid.some((a) => Math.abs(a.x - x) < 3 && Math.abs(a.z - z) < 3)) continue;
    if (size) {
      const f = w.plotFits(t, x, z, x + size - 1, z + size - 1);
      if (f.ok && !f.loose) return { paint: true, x, z, x1: x + size - 1, z1: z + size - 1 };
    } else {
      for (let r = 0; r < 4; r++) {
        const f = w.fits(t, x, z, r);
        if (f.ok && !f.loose) return { x, z, r };
      }
    }
  }
  return null;
};
const marked = new Set();
const clearWay = () => {
  for (let ring = 1; ring <= 19; ring++) for (let dz = -ring; dz <= ring; dz++) for (let dx = -ring; dx <= ring; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
    const x = G.x + dx, z = G.z + dz;
    if ((x === G.x && z === G.z) || w.pieceAt(x, z) || !w.world.cellLand(x, z)) continue;
    if (!clearCell(x, z)) {
      const key = x + ',' + z;
      if (!marked.has(key) && w.mark(x, z).ok) { marked.add(key); return true; }
    }
  }
  return false;
};

// the first settler, before any bed — the village starts empty
const settler = w.placePerson(null);
if (!settler.ok) problems.push('the first settler could not come: ' + settler.why);

const wantOrder = [
  ['boathouse', () => has('boathouse') < 1],
  ['field', () => builtT('field') < 1 && !w.P.some((p) => p.t === 'field' && !p.built), 3],
  ['woodcutter', () => has('woodcutter') < 1],
  ['mason', () => has('mason') < 1],
  ['bedroom', () => w.room() <= 0 && has('bedroom') < 10 && fedNow()],
  ['coop', () => builtT('coop') < 1 && !w.P.some((p) => p.t === 'coop' && !p.built), 2],
  ['forge', () => has('forge') < 1],
  ['bakery', () => has('bakery') < 1],
  ['tavern', () => has('tavern') < 1],
  ['kitchen', () => has('kitchen') < 1],
  ['pen', () => builtT('pen') < 1 && !w.P.some((p) => p.t === 'pen' && !p.built), 2],
  ['paddock', () => builtT('paddock') < 1 && !w.P.some((p) => p.t === 'paddock' && !p.built), 2],
  ['bedroom', () => w.room() <= 0 && has('bedroom') < 10 && fedNow()],
  ['weaver', () => has('weaver') < 1],
  ['laundry', () => has('laundry') < 1],
  ['barber', () => has('barber') < 1],
  ['shop', () => has('shop') < 1],
  ['library', () => has('library') < 1],
  ['barracks', () => has('barracks') < 1],
  ['throne', () => has('throne') < 1],
  ['forester', () => has('forester') < 1],
  ['barn', () => has('barn') < 2],
  ['dining', () => has('dining') < 1],
  ['parlour', () => has('parlour') < 1],
  ['bedroom', () => w.room() <= 0 && has('bedroom') < 10 && fedNow()],
  ['well', () => builtT('well') < 2],
  ['field', () => builtT('field') < 3, 3],
];
// is the larder fit to feed another mouth?
const fedNow = () => {
  const st = w.stats();
  const food = ['grain', 'eggs', 'milk', 'fish', 'bread', 'stew'].reduce((m, g) => m + (st.stock[g] || 0), 0);
  return food / Math.max(1, st.people) >= 5 || (st.stock.grain || 0) >= st.cap - 5 || st.day <= 2;
};

const DAY_CAP = 34;
let placed = 0, hungryHours = 0, trace = 0;
const peak = {};
const watchGood = (g) => { peak[g] = Math.max(peak[g] || 0, w.S.stock[g] || 0); };

let edged = false;
while (w.S.day <= DAY_CAP) {
  const st = w.stats();
  const food = ['grain', 'eggs', 'milk', 'fish', 'bread', 'stew'].reduce((m, g) => m + (st.stock[g] || 0), 0);
  const perHead = st.people ? food / st.people : 99;
  const fed = perHead >= 5 || (st.stock.grain || 0) >= st.cap - 5;

  // people into free beds, trades into free places, keeping builders early
  while (w.room() > 0 && (fed || st.day <= 2)) {
    const builders = w.V.filter((v) => !v.job).length;
    const job = builders >= Math.max(2, Math.ceil(st.people / 3)) ? JOBS.find((j) => w.openings()[j] > 0) : null;
    const r = w.placePerson(job || null);
    if (!r.ok) break;
    placed++;
  }
  for (const v of w.V) {
    if (v.job) continue;
    // one tradeless builder is kept while anything stands unbuilt; with every piece up,
    // there is nothing to keep a builder for and every trade may be taken
    const reserve = w.P.some((p) => !p.built) ? 1 : 0;
    if (w.V.filter((q) => !q.job).length <= reserve) break;
    const j = JOBS.find((k) => w.openings()[k] > 0);
    if (j && w.setTrade(v.id, j).ok) placed++;
  }

  // lay what is still wanted, two pieces an hour — the order is the discipline: the founding
  // pieces first, a bed whenever none is free and the larder can feed them, then the shops.
  // New pieces wait while two sites stand: a stalled site (no materials yet) is not an
  // excuse to lay more — it waits for the woodcutter's logs or the miner's stone.
  let laid = 0;
  // a site can progress when everything it still needs is in the stores (or already carried);
  // a starved one waits for the woodcutter's logs or the miner's stone and blocks nothing
  const progressable = (p) => {
    const need = w.siteNeeds(p);
    return !Object.keys(need).length || Object.entries(need).some(([g, n]) => (w.S.stock[g] || 0) > 0);
  };
  const building = w.P.filter((p) => !p.built && progressable(p)).length;
  // stone short with sites waiting: mark the nearest unmarked rock anywhere on the lake —
  // a player sees the whole map, and the miner rows out to a marked rock
  if ((w.S.stock.stone || 0) < 8 && w.P.some((p) => !p.built && (w.siteNeeds(p).stone || 0) > 0)) {
    const at = { x: G.x * 4 + 2, z: G.z * 4 + 2 };
    const rocks = [...w.rocks].sort((a, b) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z));
    for (const r of rocks) {
      const bx = Math.floor(r.x / 4), bz = Math.floor(r.z / 4), key = bx + ',' + bz;
      if (!marked.has(key) && w.mark(bx, bz).ok) { marked.add(key); break; }
    }
  }
  if (laid < 2 && building < 2) {
    for (const [t, want, size] of wantOrder) {
      if (laid >= 2) break;
      if (!want()) continue;
      const s = spotFor(t, size || 0);
      if (!s) continue;
      const res = s.paint ? w.paint(t, s.x, s.z, s.x1, s.z1) : w.place(t, s.x, s.z, s.r);
      if (res.ok) { laid++; placed++; }
    }
  }
  // the outdoor pieces, once the village is going
  if (laid < 1 && st.day >= 6) {
    for (const t of OUT_TARGETS) {
      if (has(t) >= OUT_OWN[t]) continue;
      const s = spotFor(t, 0);
      if (s && w.place(t, s.x, s.z, s.r).ok) { laid++; placed++; break; }
    }
  }
  // furnish the homes with what the village lacks — try each missing kind in turn, so a
  // kind the barn cannot afford yet does not block the ones it can
  if (st.total > 40) {
    const placedKinds = new Set(w.P.flatMap((p) => (p.decor || []).map((d) => d.k)));
    const homes = w.P.filter((p) => p.built && HOMES.includes(p.t));
    for (const k of FURN.filter((f) => !placedKinds.has(f))) {
      if (homes.some((h) => w.furnish(k, h.id).ok)) break;
    }
  }
  // an arch and a window, the way a player makes them: pick a wall of ANY home that will
  // take an arch, place a parlour on the far side of it, set the arch between them — and
  // the window on another wall of the pair, for one edge cannot be both
  if (!edged && w.P.some((p) => p.built && HOMES.includes(p.t))) {
    const homes = w.P.filter((p) => p.built && HOMES.includes(p.t));
    outer: for (const a of homes) for (const c of w.cellsOf(a)) for (let s = 0; s < 4; s++) {
      if (!w.edgeFits('arch', c.x, c.z, s).ok) continue;
      const nx = c.x + DIRS[s][0], nz = c.z + DIRS[s][1];
      for (let r = 0; r < 4; r++) {
        const f = w.fits('parlour', nx, nz, r);
        if (!f.ok || f.loose) continue;
        const par = w.place('parlour', nx, nz, r).piece;
        // the parlour's front door may face the wall being arched: turn it around and retry
        if (!w.setEdge('arch', c.x, c.z, s).ok) { w.remove(par.id); continue; }
        let win = false;
        outer2: for (const room of [w.piece(par.id), w.piece(a.id)]) for (const cc of w.cellsOf(room)) for (let ss = 0; ss < 4; ss++) {
          if (cc.x === c.x && cc.z === c.z && ss === s) continue;
          if (w.setEdge('window', cc.x, cc.z, ss).ok) { win = true; break outer2; }
        }
        if (win) { edged = true; break outer; }
        w.remove(par.id);
      }
    }
  }

  // with nobody tradeless, a worker changes trade to an open place — the way a player would
  // from a card — taking only from a trade the village has in duplicate
  for (const j of JOBS) {
    if ((w.openings()[j] || 0) <= 0) continue;
    if (w.V.some((v) => v.job === j)) continue;
    const cand = w.V.find((v) => w.V.filter((q) => q.job === v.job).length > 1);
    if (cand && w.setTrade(cand.id, j).ok) { placed++; break; }
  }

  // an hour passes; the wood is marked out of the way when nothing would fit
  H.fast(1);
  hungryHours += w.V.filter((v) => w.S.day * 24 + w.S.hour - v.ate > 20).length;
  for (const g of ['grain', 'stone', 'eggs', 'milk', 'fish', 'bread', 'stew', 'wool', 'cloth', 'tools']) watchGood(g);
  if (laid === 0) clearWay();
  if (w.S.day % 4 === 0) H.frame();
  if (trace !== w.S.day) {
    trace = w.S.day;
    say.push(`d${trace} logs ${(w.S.stock.logs || 0)} stone ${(w.S.stock.stone || 0)} grain ${(w.S.stock.grain || 0)} · people ${w.V.length} beds ${w.beds ? w.beds.length : '?'} · built ${w.P.filter((p) => p.built).length} sites ${w.P.filter((p) => !p.built).length} · trades ${w.V.filter((v) => v.job).map((v) => v.job).join(',') || '-'}`);
  }
}
H.frame(); H.frame();

// ---------- what the catalogue promised, checked against what stands ----------
const missing = [];
for (const t of ROOM_TARGETS) {
  if (!has(t)) missing.push(t);
  else if (!builtT(t)) missing.push(t + ' (site only)');
}
for (const t of PLOT_TARGETS) {
  if (!has(t)) missing.push(t);
  else if (!builtT(t)) missing.push(t + ' (painted only)');
}
for (const t of OUT_TARGETS) if (!has(t)) missing.push(t);
if (missing.length) problems.push('never made it: ' + missing.join(', '));

const jobsMissing = JOBS.filter((j) => !w.V.some((v) => v.job === j));
if (jobsMissing.length) problems.push('trades never staffed: ' + jobsMissing.join(', '));
if (jobsMissing.includes('royal')) say.push(`throne: openings ${w.openings().royal}, tradeless ${w.V.filter((v) => !v.job).map((v) => v.name).join(',') || 'none'}`);

const furnMissing = FURN.filter((k) => !w.P.some((p) => p.decor && p.decor.some((d) => d.k === k)));
if (furnMissing.length) problems.push('furniture never placed: ' + furnMissing.join(', '));

const neverMade = ['eggs', 'milk', 'fish', 'bread', 'stew', 'wool', 'cloth', 'tools'].filter((g) => !(peak[g] > 0));
if (neverMade.length) problems.push('goods never made: ' + neverMade.join(', '));

const st = w.stats();
if (st.people < 10) problems.push(`only ${st.people} villagers came`);
if (st.lost > 2) problems.push(`${st.lost} villagers lost`);
if (hungryHours > 60) problems.push(`${hungryHours} hungry hours`);

const edgeKinds = [...w.edges.values()];
if (!edgeKinds.includes('arch')) problems.push('no arch was set');
if (!edgeKinds.includes('window')) {
  problems.push('no window was set');
  const why = [];
  const homes = w.P.filter((p) => p.built && HOMES.includes(p.t)).slice(0, 8);
  for (const a of homes) for (const c of w.cellsOf(a).slice(0, 3)) for (let s = 0; s < 4; s++) {
    const win = w.edgeFits('window', c.x, c.z, s), arc = w.edgeFits('arch', c.x, c.z, s);
    why.push(`${c.x},${c.z}#${s}: win ${win.ok ? 'ok' : win.why} / arch ${arc.ok ? 'ok' : arc.why}`);
  }
  say.push('edge probes: ' + why.slice(0, 12).join(' ; '));
}

say.push(`day ${st.day}: ${st.people} people, ${st.beds} beds, ${w.P.length} pieces (${w.P.filter((p) => p.built).length} built), ` +
  `trades ${new Set(w.V.map((v) => v.job).filter(Boolean)).size}/19, ${placed} placements, hungry hours ${hungryHours}, ` +
  `peaks ` + ['grain', 'eggs', 'milk', 'fish', 'bread', 'stew', 'wool', 'cloth', 'tools'].map((g) => `${g} ${peak[g] || 0}`).join(' '));

return JSON.stringify({ pass: !problems.length, detail: (problems.length ? problems.join(' | ') + ' -- ' : '') + say.join('; ') });
