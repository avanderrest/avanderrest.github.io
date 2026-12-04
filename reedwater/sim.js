/* Reedwater: one young wild swimmer, a tent and a long lake, with no page access, so the tests
   can live whole weeks of it in Node. Driftwood Lake's life on the shore (needs, foraging,
   the honesty stall, building a home tent to cabin) on a lake as big as Willow Mere's, which
   cuts the land in two: the camp and the path on the south shore, the wild far shore, the
   islands and the boathouse only by boat. Out on the water Isla rows herself, one oar at a
   time, as in Willow Mere: litter to sweep up (salvage, once ashore), lost ducklings and
   cygnets to lead home, little animals adrift on logs, birds caught in fishing line.

     const w = createReedwater({ rnd, on })
       rnd   the dice for everything that happens (bites, hikers, weather, the young startling);
             w.seedDice(n) swaps in a seeded one. The land comes from the seed alone.
       on    on(event, data):
               'sfx' name          a sound
               'toast' text        a short line for the player
               'panel' { k, id }   Isla has reached something with a menu (cook, craft, stall, laptop)
               'bite'              a fish is on: reel now
               'stroke' {oars, rhythm}  an oar (or both) bit the water
               'bump' {v}          the boat nudged the bank
               'world'             things were added, removed or changed (the view rebuilds them)
               'lake'              something on the lake changed state (joined, home, freed...)
               'save'              a good moment to save (w.serialize())

   The map is W x H cells of one unit. Water is ground 1; a dock's planks are ground 2 (you can
   stand on them); anything solid (a tree, a bush, a build) owns its cells in `solid`. On land
   Isla does what is in her queue, one thing at a time, walking to each first, as a Sim does;
   in the boat she is rowed directly through row({ L, R, back }). Time is game hours: step(dt)
   takes real seconds, SEC_PER_HOUR of them to an hour, SLEEP_WARP times faster asleep. */

import {
  W, H, SEC_PER_HOUR, SLEEP_WARP, START, ITEMS, base, item, isFine, valueOf, hasTag, CROPS, WILD,
  RECIPES, CRAFTS, SHOP_BY, SEED_OF, DELIVERY_HOURS, BUILDS, HOUSE_PARTS, HOUSE_SLOTS, HOUSE_DOOR,
  NEEDS, NEED_INFO, MOODLETS, HIKER_NAMES, NOTES, CHATS, HIKER_COLS, SKIN, HAIR, GOALS,
  LITTER, LITTER_MIX, HOLD_CAP, YOUNG, FRIENDS, TANGLED, SPOTS,
} from './content.js';
import { mulberry32, streamFor, hash2, hashString } from '../lib/rng.js';
import { createPather } from '../lib/path.js';

// ---------- constants ----------
const WALK = 4.4, HIKE = 1.7;                 // units per real second
const QUEUE_MAX = 5;
const REACH = 1.6;
const BITE_SECS = 1.7;                        // real seconds to reel in once a fish is on
const STALL_SLOTS = 6, STALL_EACH = 5;
const INSPIRED = 72;
const MAX = { stick: 18, pebble: 22, drift: 8, flotsam: 4 };
export const VERSION = 1;
// rowing, from Willow Mere, in units (Willow Mere's px / 20): each oar strokes on its own
export const STROKE = 1.05, PULL = 0.42, RHYTHM_WIN = 0.3, RHYTHM_POWER = 1.2;
const FMAX = 7.5;                             // peak thrust of one oar, u/s²
const ALPHA = 5.2;                            // peak turn from one oar, rad/s²
const K1 = 0.35, K2 = 0.07;                   // forward drag: the glide
const KLAT = 4, KW = 2.4;                     // sideways and turning drag: the keel
const BACKP = -0.7;                           // backing water pushes this hard, the other way
export const HULL = [1.6, 0.55, -0.55, -1.4], HULL_R = 0.95, STERN = 1.6;     // points along the keel (the drawn boat is 3.6 long, 1.8 wide)
export const TRUST_SPEED = 1.5, TRUST_TIME = 1.2, PADDLE = 4.1, LAG_TIME = 2.5, GENTLE = 2.9;
export const HELP_TIME = 2.4;                 // seconds to untangle a bird
const DRIFT = 0.17;                           // how fast loose things drift, u/s
const LAND_REACH = 2.0;                       // how near the bank the bow must be to step ashore
const LAKE_MAX = { litter: 20 };

export function createReedwater({ rnd = Math.random, on = () => {} } = {}) {
  let dice = rnd;
  const emit = (e, d) => { try { on(e, d); } catch (err) { /* the page's problem */ } };
  const R = () => dice();
  const rint = (a, b) => a + Math.floor(R() * (b - a + 1));

  // ---------- state ----------
  const ground = new Uint8Array(W * H);       // 0 land, 1 water, 2 deck
  const solid = new Int32Array(W * H);        // id of the thing standing on a cell
  const pathMask = new Uint8Array(W * H);     // the dirt path
  const keep = new Uint8Array(W * H);         // cells kept clear: the house plot, the camp
  const landDist = new Float32Array(W * H);   // how far each land cell is from water
  const waterDist = new Float32Array(W * H);  // how far each water cell is from land
  const hc = new Float32Array(W * H);         // cell heights
  const vh = new Float32Array((W + 1) * (H + 1));   // vertex heights, for the ground mesh and walking
  const region = new Uint8Array(W * H);       // 1 the home shore, 2 the far shore, 3 an island
  let things = [];
  let byId = new Map();
  const hikers = [];
  const S = {
    seed: 1, t: 6, money: START.money, inv: {}, tools: {}, decor: {}, needs: {}, ml: [], weather: 'sun',
    stats: { fish: 0, cooked: 0, sold: 0, earned: 0, planted: 0, crafted: 0, island: 0, chats: 0, built: 0, tidied: 0, young: 0, friends: 0, freed: 0, salvaged: 0 },
    orders: [], mail: [], called: 0, petted: 0, dawn: 0, nextId: 1, goals: [], speed: 1, found: [], rummaged: 0,
    lake: null, island: null, islands: [], bays: [], lakeZ: 0, plot: null, camp: null, signal: null, pathPts: [], hikerSeq: 0, hikerCD: 0.3,
    spots: {}, nests: {}, homes: {}, windA: 0,
    litter: [], young: [], mothers: {}, friends: [], tangled: [], hold: [], chain: [], trail: [], lakeSeq: 0, clock: 0,
  };
  // what comes from the seed alone and is laid out again on restore, so is never saved
  const GEO = ['lake', 'island', 'islands', 'bays', 'lakeZ', 'plot', 'camp', 'signal', 'pathPts', 'spots', 'nests', 'homes', 'windA'];
  const P = { x: 0, z: 0, face: 0, queue: [], cur: null, inBoat: false, hidden: false, pose: 'stand', moving: false, route: null, b: null, boat: 0 };
  let pathLen = [];

  const idx = (x, z) => z * W + x;
  const inside = (x, z) => x >= 0 && z >= 0 && x < W && z < H;
  const dist = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
  const hour = () => ((S.t % 24) + 24) % 24;
  const day = () => Math.floor(S.t / 24) + 1;
  const get = (id) => byId.get(id) || null;

  // ---------- noise ----------
  function vnoise(x, z, scale, k) {
    const fx = x / scale, fz = z / scale, ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz;
    const s = (t) => t * t * (3 - 2 * t);
    const a = hash2(ix, iz, k), b = hash2(ix + 1, iz, k), c = hash2(ix, iz + 1, k), d = hash2(ix + 1, iz + 1, k);
    const top = a + (b - a) * s(tx), bot = c + (d - c) * s(tx);
    return top + (bot - top) * s(tz);
  }

  // ---------- the land ----------
  // Everything here comes from the seed alone, so a restore can lay the same land out again.
  // The lake is Willow Mere's kind: wobbly ellipses (a radius wandering with harmonics 2-6),
  // the main water plus bays, less the islands, and a channel that runs off the map at both
  // ends, so the far shore can only be reached by boat.
  function harmonics(r, amp) { const h = []; for (let k = 2; k <= 6; k++) h.push([k, (r() * 2 - 1) * amp / Math.sqrt(k), r() * Math.PI * 2]); return h; }
  const shRad = (sh, th) => { let q = 1; for (const [k, a, p] of sh.h) q += a * Math.sin(k * th + p); return q; };
  function inShape(sh, x, z) {
    const dx = x - sh.x, dz = z - sh.z, c = Math.cos(sh.rot), s = Math.sin(sh.rot);
    const u = (dx * c + dz * s) / sh.sx, v = (-dx * s + dz * c) / sh.sz;
    return Math.hypot(u, v) < shRad(sh, Math.atan2(v, u));
  }
  function rim(sh, th, f = 1) {
    const q = shRad(sh, th) * f, c = Math.cos(sh.rot), s = Math.sin(sh.rot);
    const u = Math.cos(th) * sh.sx * q, v = Math.sin(th) * sh.sz * q;
    return { x: sh.x + u * c - v * s, z: sh.z + u * s + v * c };
  }
  function genTerrain(seed) {
    const r = streamFor(seed, 'land');
    const kl = hashString(seed + '|lake') & 0xffff, kh = hashString(seed + '|hills') & 0xffff;
    ground.fill(0); pathMask.fill(0); keep.fill(0);
    const lakeZ = 55 + r() * 4;
    const main = { x: W / 2 + (r() - 0.5) * 12, z: lakeZ, sx: 46 + r() * 6, sz: 19 + r() * 3, rot: (r() - 0.5) * 0.12, h: harmonics(r, 0.07) };
    // bays: round the north and the two ends, never toward the camp
    const bays = [];
    const bayTh = [-2.6, -1.9, -1.2, -0.5].filter(() => r() < 0.75).slice(0, 3);
    if (bayTh.length < 2) bayTh.push(-1.55);
    for (const th0 of bayTh) {
      const th = th0 + (r() - 0.5) * 0.25, c = rim(main, th, 0.96);
      bays.push({ x: c.x, z: c.z, sx: 8 + r() * 4, sz: 5 + r() * 3, rot: Math.atan2(c.z - main.z, c.x - main.x), h: harmonics(r, 0.08), th });
    }
    const chP = r() * 6.28, chA = 3 + r() * 3;
    const chZ = (x) => lakeZ + Math.sin(x * 0.045 + chP) * chA + (x < W / 2 ? -2 : 2);
    const islands = [];
    for (let tries = 0; islands.length < 2 && tries < 300; tries++) {
      const p = rim(main, r() * Math.PI * 2, 0.2 + r() * 0.42);
      const isl = { x: p.x, z: p.z, sx: 3.6 + r() * 2.2, sz: 3 + r() * 1.8, rot: r() * Math.PI, h: harmonics(r, 0.1) };
      if (islands.some((o) => dist(o.x, o.z, p.x, p.z) < 26)) continue;
      if (Math.abs(p.z - lakeZ) > main.sz * 0.6) continue;
      isl.r = Math.max(isl.sx, isl.sz);
      islands.push(isl);
    }
    const camp = { x: Math.floor(W / 2 - 6 + r() * 12), z: Math.floor(lakeZ + 40 + r() * 3) };
    const plot = { x: camp.x - 24, z: camp.z + 2 };
    const signal = { x: camp.x + 24 + Math.floor(r() * 5), z: camp.z + 5 + Math.floor(r() * 4) };
    S.lakeZ = lakeZ; S.lake = main; S.bays = bays; S.islands = islands; S.island = islands[0];
    S.camp = camp; S.plot = plot; S.signal = signal;
    // the water
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
      const cx = x + 0.5, cz = z + 0.5;
      const hw = 4.2 + 2.2 * vnoise(cx, cz, 7, kl);
      let wet = inShape(main, cx, cz) || bays.some((b) => inShape(b, cx, cz)) || Math.abs(cz - chZ(cx)) < hw;
      if (wet && islands.some((s) => inShape(s, cx, cz))) wet = false;
      if (wet) ground[idx(x, z)] = 1;
    }
    // keep the plot, the camp and the signal rock dry, and the top and bottom edges
    const keepRect = (x0, z0, x1, z1) => { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (inside(x, z)) { keep[idx(x, z)] = 1; ground[idx(x, z)] = 0; } };
    keepRect(plot.x - 5, plot.z - 6, plot.x + 12, plot.z + 9);
    keepRect(camp.x - 4, camp.z - 4, camp.x + 4, camp.z + 4);
    keepRect(signal.x - 2, signal.z - 2, signal.x + 3, signal.z + 3);
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) if (z < 3 || z > H - 4) ground[idx(x, z)] = 0;
    // the dirt path, along the south, off the map at both ends
    const pts = [];
    let pz = camp.z + 28 + r() * 4;
    const steps = Math.ceil((W + 12) / 10.8);
    for (let i = 0; i <= steps; i++) {
      pts.push({ x: -6 + i * 10.8, z: pz });
      pz = Math.max(camp.z + 24, Math.min(camp.z + 36, pz + (r() - 0.5) * 5));
    }
    S.pathPts = pts;
    pathLen = [0];
    for (let i = 1; i < pts.length; i++) pathLen.push(pathLen[i - 1] + dist(pts[i].x, pts[i].z, pts[i - 1].x, pts[i - 1].z));
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) if (pathDist(x + 0.5, z + 0.5) < 1.25) { pathMask[idx(x, z)] = 1; ground[idx(x, z)] = 0; }
    distances();
    // heights: low by the water, rolling further back, a hill under the signal rock
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
      const i = idx(x, z);
      if (ground[i] === 1) { hc[i] = -0.35 - Math.min(2.4, waterDist[i] * 0.32); continue; }
      const n = vnoise(x, z, 17, kh) * 0.75 + vnoise(x, z, 6, kh + 3) * 0.25;
      const t = Math.min(1, landDist[i] / 9);
      let h = 0.12 + t * t * (3 - 2 * t) * (0.5 + 2.2 * n);
      const ds = dist(x, z, signal.x, signal.z);
      h += 3.2 * Math.exp(-(ds * ds) / 90);
      if (pathMask[i]) h -= 0.05;
      hc[i] = h;
    }
    // flatten the plot and the camp to their own level
    const flat = (x0, z0, x1, z1) => {
      let s = 0, n = 0;
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (inside(x, z)) { s += hc[idx(x, z)]; n++; }
      const m = s / n;
      for (let z = z0 - 2; z <= z1 + 2; z++) for (let x = x0 - 2; x <= x1 + 2; x++) {
        if (!inside(x, z) || ground[idx(x, z)] === 1) continue;
        const e = Math.max(x0 - x, x - x1, z0 - z, z - z1, 0);
        const k = e === 0 ? 1 : e === 1 ? 0.6 : 0.3;
        hc[idx(x, z)] = hc[idx(x, z)] * (1 - k) + m * k;
      }
    };
    flat(plot.x - 4, plot.z - 5, plot.x + 11, plot.z + 8);
    flat(camp.x - 3, camp.z - 3, camp.x + 3, camp.z + 3);
    for (let z = 0; z <= H; z++) for (let x = 0; x <= W; x++) {
      let s = 0, n = 0;
      for (let dz = -1; dz <= 0; dz++) for (let dx = -1; dx <= 0; dx++) { const cx = x + dx, cz = z + dz; if (inside(cx, cz)) { s += hc[idx(cx, cz)]; n++; } }
      vh[z * (W + 1) + x] = s / n;
    }
    // which land is which: the home shore (reachable on foot from the camp), the far shore, the islands
    region.fill(0);
    const q = [idx(camp.x, camp.z)]; region[q[0]] = 1;
    for (let k = 0; k < q.length; k++) {
      const c = q[k], x = c % W, z = (c - x) / W;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, nz = z + dz;
        if (!inside(nx, nz)) continue;
        const n = idx(nx, nz);
        if (region[n] || ground[n] === 1) continue;
        region[n] = 1; q.push(n);
      }
    }
    for (let i = 0; i < W * H; i++) if (!region[i] && ground[i] !== 1) {
      const x = i % W, z = (i - x) / W;
      region[i] = islands.some((s) => dist(x + 0.5, z + 0.5, s.x, s.z) < s.r + 2) ? 3 : 2;
    }
    lakeGeo(r);
  }
  // the places on the far shore, the nests, and where each little animal lives (from the seed)
  function lakeGeo(r) {
    const cells = (test) => { const out = []; for (let z = 3; z < H - 3; z++) for (let x = 3; x < W - 3; x++) if (test(x, z, idx(x, z))) out.push({ x, z }); return out; };
    const pick = (arr) => arr[Math.floor(r() * arr.length)] || null;
    const land3 = (x, z) => { for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const i = idx(x + dx, z + dz); if (!inside(x + dx, z + dz) || ground[i] !== 0 || region[i] !== 2) return false; } return true; };
    const boathouse = pick(cells((x, z, i) => region[i] === 2 && landDist[i] >= 2.4 && landDist[i] <= 3.6 && x > W * 0.15 && x < W * 0.5 && land3(x, z)))
      || pick(cells((x, z, i) => region[i] === 2 && landDist[i] >= 2 && land3(x, z)));
    const orchard = pick(cells((x, z, i) => region[i] === 2 && landDist[i] >= 5 && landDist[i] <= 12 && x > W * 0.55 && x < W * 0.88))
      || pick(cells((x, z, i) => region[i] === 2 && landDist[i] >= 4));
    // the cove: the far shore at the head of a bay
    const far = S.bays.length ? rim(S.bays[S.bays.length - 1], 0, 1.05) : rim(S.lake, -Math.PI / 2, 1.1);
    let cove = null, cd = Infinity;
    for (const c of cells((x, z, i) => region[i] === 2 && landDist[i] <= 1.5)) { const d = dist(c.x, c.z, far.x, far.z); if (d < cd) { cd = d; cove = c; } }
    S.spots = { boathouse, orchard, cove };
    // the nests: out on the water by the reeds of two bays (or the north shore)
    const water = (lo, hi) => cells((x, z, i) => ground[i] === 1 && waterDist[i] >= lo && waterDist[i] <= hi && x > 6 && x < W - 6);
    const near = (arr, p) => { let b = null, bd = Infinity; for (const c of arr) { const d = dist(c.x, c.z, p.x, p.z); if (d < bd) { bd = d; b = c; } } return b; };
    const shallows = water(2.5, 4.5);
    S.nests = {};
    ['duck', 'swan'].forEach((who, i) => {
      const b = S.bays[i] || S.bays[0];
      const p = b ? rim(b, 0, 0.55) : rim(S.lake, -1 - i, 0.9);
      const c = near(shallows, p);
      S.nests[who] = { x: c.x + 0.5, z: c.z + 0.5 };
    });
    // homes along the banks, spread out, none by the camp
    S.homes = {};
    const banks = cells((x, z, i) => ground[i] === 0 && landDist[i] <= 1 && region[i] !== 3 && dist(x, z, S.camp.x, S.camp.z) > 20);
    const taken = [S.nests.duck, S.nests.swan];
    for (const kind of Object.keys(FRIENDS)) {
      let c = null;
      for (let t = 0; t < 200; t++) { const q = pick(banks); if (q && taken.every((o) => dist(o.x, o.z, q.x, q.z) > 30 - t * 0.1)) { c = q; break; } }
      c = c || pick(banks);
      const a = near(water(2.5, 6), c);
      taken.push(c);
      S.homes[kind] = { x: c.x + 0.5, z: c.z + 0.5, ax: a.x + 0.5, az: a.z + 0.5 };
    }
    S.windA = r() * Math.PI * 2;
  }
  // chamfer distance from the water's edge, both ways
  function distances() {
    const pass = (out, isSrc) => {
      for (let i = 0; i < W * H; i++) out[i] = isSrc(i) ? 0 : 1e9;
      const rel = (x, z, i, dx, dz, c) => { if (inside(x + dx, z + dz)) { const v = out[idx(x + dx, z + dz)] + c; if (v < out[i]) out[i] = v; } };
      for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) { const i = idx(x, z); rel(x, z, i, -1, 0, 1); rel(x, z, i, 0, -1, 1); rel(x, z, i, -1, -1, 1.414); rel(x, z, i, 1, -1, 1.414); }
      for (let z = H - 1; z >= 0; z--) for (let x = W - 1; x >= 0; x--) { const i = idx(x, z); rel(x, z, i, 1, 0, 1); rel(x, z, i, 0, 1, 1); rel(x, z, i, 1, 1, 1.414); rel(x, z, i, -1, 1, 1.414); }
    };
    pass(landDist, (i) => ground[i] === 1);
    pass(waterDist, (i) => ground[i] !== 1);
  }
  function pathDist(x, z) {
    let best = Infinity;
    const p = S.pathPts;
    for (let i = 1; i < p.length; i++) {
      const ax = p[i - 1].x, az = p[i - 1].z, bx = p[i].x, bz = p[i].z;
      const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L));
      best = Math.min(best, dist(x, z, ax + dx * t, az + dz * t));
    }
    return best;
  }
  // a point along the path, s units from its west end; and the s nearest a point
  function pathAt(s) {
    const p = S.pathPts;
    for (let i = 1; i < p.length; i++) {
      if (s <= pathLen[i] || i === p.length - 1) {
        const t = Math.max(0, Math.min(1, (s - pathLen[i - 1]) / (pathLen[i] - pathLen[i - 1])));
        return { x: p[i - 1].x + (p[i].x - p[i - 1].x) * t, z: p[i - 1].z + (p[i].z - p[i - 1].z) * t, dir: Math.atan2(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z) };
      }
    }
    return { x: p[0].x, z: p[0].z, dir: 0 };
  }
  function pathS(x, z) {
    let best = Infinity, bs = 0;
    const p = S.pathPts;
    for (let i = 1; i < p.length; i++) {
      const ax = p[i - 1].x, az = p[i - 1].z, dx = p[i].x - ax, dz = p[i].z - az, L = dx * dx + dz * dz;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L));
      const d = dist(x, z, ax + dx * t, az + dz * t);
      if (d < best) { best = d; bs = pathLen[i - 1] + Math.sqrt(L) * t; }
    }
    return bs;
  }
  function heightAt(x, z) {
    const fx = Math.max(0, Math.min(W - 0.001, x)), fz = Math.max(0, Math.min(H - 0.001, z));
    const ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz;
    const a = vh[iz * (W + 1) + ix], b = vh[iz * (W + 1) + ix + 1], c = vh[(iz + 1) * (W + 1) + ix], d = vh[(iz + 1) * (W + 1) + ix + 1];
    return (a + (b - a) * tx) * (1 - tz) + (c + (d - c) * tx) * tz;
  }

  // ---------- things ----------
  function add(o) { o.id = S.nextId++; things.push(o); byId.set(o.id, o); occupy(o, true); return o; }
  function drop(o) { occupy(o, false); things = things.filter((t) => t !== o); byId.delete(o.id); }
  // the cells a thing covers, if it blocks
  function cellsOf(o) {
    if (o.cells) return o.cells;
    return [{ x: Math.floor(o.x), z: Math.floor(o.z) }];
  }
  function blocks(o) {
    if (o.k === 'tree' || o.k === 'rock' || o.k === 'tent' || o.k === 'mailbox' || o.k === 'signal' || o.k === 'ruin') return true;
    if (o.k === 'wild') return !!WILD[o.sp].solid;
    if (o.k === 'build') return !['porch', 'dock', 'boat', 'loft'].includes(o.b);
    return false;
  }
  function occupy(o, on) {
    if (!blocks(o)) return;
    for (const c of cellsOf(o)) if (inside(c.x, c.z)) {
      const i = idx(c.x, c.z);
      if (on) solid[i] = o.id; else if (solid[i] === o.id) solid[i] = 0;
    }
  }
  function rebuildCells() {
    solid.fill(0);
    for (const o of things) occupy(o, true);
    for (const o of things) if (o.k === 'build' && o.b === 'dock' && o.done) layDeck(o);
  }
  // a finished dock's planks are ground you can stand on, and part of the shore it leaves from
  function layDeck(o) {
    for (const c of o.deck) { ground[idx(c.x, c.z)] = 2; region[idx(c.x, c.z)] = region[idx(o.land.x, o.land.z)]; }
    distances();
  }
  const rectCells = (x0, z0, w, d) => { const out = []; for (let z = z0; z < z0 + d; z++) for (let x = x0; x < x0 + w; x++) out.push({ x, z }); return out; };
  const free = (x, z) => inside(x, z) && ground[idx(x, z)] === 0 && !solid[idx(x, z)] && !pathMask[idx(x, z)];
  const spaced = (x, z, r) => { for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (inside(x + dx, z + dz) && solid[idx(x + dx, z + dz)]) return false; return true; };
  const softAt = new Set();   // cells with a plant or pickup on, so two never share one
  const softKey = (x, z) => x + ',' + z;

  function genNature(seed) {
    const r = streamFor(seed, 'nature');
    const kt = hashString(seed + '|trees') & 0xffff;
    things = []; byId = new Map(); solid.fill(0); softAt.clear();
    const fixed = (o) => add(o);
    const { camp, plot, signal } = S;
    fixed({ k: 'tent', x: camp.x + 1, z: camp.z + 1, cells: rectCells(camp.x, camp.z, 2, 2), tarp: false });
    const ps = pathS(camp.x + 2, camp.z + 28);
    const pm = pathAt(ps);
    const mbx = Math.floor(pm.x) + 1, mbz = Math.floor(pm.z) - 2;
    fixed({ k: 'mailbox', x: mbx + 0.5, z: mbz + 0.5 });
    fixed({ k: 'signal', x: signal.x + 1, z: signal.z + 1, cells: rectCells(signal.x, signal.z, 2, 2) });
    const ok = (x, z) => inside(x, z) && x > 2 && z > 2 && x < W - 3 && z < H - 3 && ground[idx(x, z)] === 0 && !keep[idx(x, z)] && !pathMask[idx(x, z)] && !solid[idx(x, z)] && !softAt.has(softKey(x, z));
    const forest = (x, z) => vnoise(x, z, 11, kt) * 0.8 + vnoise(x, z, 4, kt + 5) * 0.2;
    // trees, in woods
    for (let z = 3; z < H - 3; z++) for (let x = 3; x < W - 3; x++) {
      if (!ok(x, z) || pathDist(x + 0.5, z + 0.5) < 3 || landDist[idx(x, z)] < 1.5 || dist(x, z, camp.x, camp.z) < 9) continue;
      const f = forest(x, z);
      if (!((f > 0.55 && r() < 0.42) || r() < 0.012)) continue;
      if (!spaced(x, z, 1)) continue;
      const ld = landDist[idx(x, z)];
      // the far shore is darker, older wood: more pine
      const sp = ld < 5 && r() < 0.6 ? 'birch' : (f > 0.66 || x < 30 || region[idx(x, z)] === 2) && r() < 0.75 ? 'pine' : 'oak';
      add({ k: 'tree', sp, x: x + 0.5, z: z + 0.5, stump: 0, fruit: 0, wait: 0, s: 0.85 + r() * 0.4 });
    }
    const scatter = (n, test, make, tries = 3000) => {
      let made = 0;
      for (let i = 0; i < tries && made < n; i++) {
        const x = 3 + Math.floor(r() * (W - 6)), z = 3 + Math.floor(r() * (H - 6));
        if (!ok(x, z) || !test(x, z)) continue;
        const o = make(x, z);
        if (!o) continue;
        if (!blocks(o)) softAt.add(softKey(x, z));
        add(o); made++;
      }
    };
    const nearTree = (x, z, d) => things.some((t) => t.k === 'tree' && Math.abs(t.x - x - 0.5) <= d && Math.abs(t.z - z - 0.5) <= d);
    const fromCamp = (x, z) => dist(x, z, camp.x, camp.z);
    // a few apple trees round the meadow
    scatter(6, (x, z) => fromCamp(x, z) > 7 && fromCamp(x, z) < 26 && landDist[idx(x, z)] > 2 && spaced(x, z, 2) && pathDist(x, z) > 3,
      (x, z) => ({ k: 'tree', sp: 'apple', x: x + 0.5, z: z + 0.5, stump: 0, fruit: 4 + Math.floor(r() * 3), wait: 0, s: 0.9 }));
    // boulders
    scatter(18, (x, z) => landDist[idx(x, z)] > 2 && spaced(x, z, 1) && fromCamp(x, z) > 6, (x, z) => ({ k: 'rock', x: x + 0.5, z: z + 0.5, left: 9, s: 0.8 + r() * 0.5 }));
    // bushes at the wood's edge
    const edge = (x, z) => { const f = forest(x, z); return f > 0.4 && f < 0.6 && spaced(x, z, 1) && pathDist(x, z) > 2; };
    const wild = (sp) => (x, z) => ({ k: 'wild', sp, x: x + 0.5, z: z + 0.5, ready: true, wait: 0 });
    scatter(22, edge, wild('blackberry'));
    scatter(13, edge, wild('raspberry'));
    scatter(11, edge, wild('hazel'));
    // garlic in the shade, mint and reeds at the water, flowers in clumps in the open
    scatter(24, (x, z) => nearTree(x, z, 2), wild('garlic'));
    scatter(18, (x, z) => landDist[idx(x, z)] <= 2.5 && landDist[idx(x, z)] >= 1, wild('mint'));
    scatter(32, (x, z) => landDist[idx(x, z)] <= 1.5, wild('reeds'));
    for (let c = 0; c < 10; c++) {
      let cx = 0, cz = 0, tries = 0;
      do { cx = 6 + Math.floor(r() * (W - 12)); cz = 8 + Math.floor(r() * (H - 16)); tries++; }
      while (tries < 200 && (!ok(cx, cz) || forest(cx, cz) > 0.45 || (c < 2 && fromCamp(cx, cz) > 16)));
      for (let i = 0; i < 6; i++) {
        const x = cx + Math.round((r() - 0.5) * 6), z = cz + Math.round((r() - 0.5) * 6);
        if (!ok(x, z)) continue;
        softAt.add(softKey(x, z)); add(wild('flower')(x, z));
      }
    }
    // the islands: old trees and orchids on one, a raspberry and flowers on the other
    S.islands.forEach((isl, n) => {
      const onIsland = (x, z) => dist(x + 0.5, z + 0.5, isl.x, isl.z) < isl.r + 0.5;
      const islandCells = [];
      for (let z = Math.floor(isl.z - 8); z <= isl.z + 8; z++) for (let x = Math.floor(isl.x - 8); x <= isl.x + 8; x++) if (inside(x, z) && ground[idx(x, z)] === 0 && onIsland(x, z)) islandCells.push({ x, z });
      islandCells.sort((a2, b2) => landDist[idx(b2.x, b2.z)] - landDist[idx(a2.x, a2.z)] || r() - 0.5);
      const want = n === 0 ? ['tree', 'tree', 'raspberry', 'orchid', 'orchid', 'orchid'] : ['tree', 'raspberry', 'flower', 'flower', 'mint'];
      for (const c of islandCells) {
        if (!want.length) break;
        if (!ok(c.x, c.z) || !spaced(c.x, c.z, 1)) continue;
        const k = want.shift();
        const o = k === 'tree' ? { k: 'tree', sp: n === 0 ? 'oak' : 'birch', x: c.x + 0.5, z: c.z + 0.5, stump: 0, fruit: 0, wait: 0, s: 1.3 } : wild(k)(c.x, c.z);
        if (!blocks(o)) softAt.add(softKey(c.x, c.z));
        add(o);
      }
    });
    // the far shore: the old boathouse, an orchard gone wild
    const sp = S.spots;
    if (sp.boathouse) {
      const bx = sp.boathouse.x, bz = sp.boathouse.z;
      for (const o of things.filter((t) => t.k !== 'build' && Math.abs(t.x - bx - 0.5) < 3 && Math.abs(t.z - bz - 0.5) < 3)) drop(o);
      add({ k: 'ruin', x: bx + 0.5, z: bz + 0.5, cells: rectCells(bx - 1, bz - 1, 3, 3) });
    }
    if (sp.orchard) {
      let made = 0;
      for (let t = 0; t < 400 && made < 5; t++) {
        const x = sp.orchard.x + Math.round((r() - 0.5) * 12), z = sp.orchard.z + Math.round((r() - 0.5) * 10);
        if (!ok(x, z) || region[idx(x, z)] !== 2 || !spaced(x, z, 1)) continue;
        add({ k: 'tree', sp: 'apple', x: x + 0.5, z: z + 0.5, stump: 0, fruit: 5 + Math.floor(r() * 3), wait: 0, s: 1.05 }); made++;
      }
    }
    // lilies out on the water
    for (let i = 0, made = 0; i < 4000 && made < 22; i++) {
      const x = Math.floor(r() * W), z = Math.floor(r() * H);
      if (!inside(x, z) || ground[idx(x, z)] !== 1 || waterDist[idx(x, z)] < 2 || waterDist[idx(x, z)] > 5 || softAt.has(softKey(x, z))) continue;
      softAt.add(softKey(x, z)); add({ k: 'wild', sp: 'lily', x: x + 0.5, z: z + 0.5, ready: true, wait: 0 }); made++;
    }
    // the first things on the ground: sticks, pebbles, driftwood, a few mushrooms
    respawn(r, true);
  }
  // keep the ground stocked: sticks under trees, pebbles, driftwood on the shore, mushrooms in shade
  function respawn(r, first = false) {
    const count = (sp) => things.filter((t) => t.k === 'pickup' && t.sp === sp).length;
    const trees = things.filter((t) => t.k === 'tree' && !t.stump && t.sp !== 'apple');
    const tryPut = (sp, cond, n, around = null) => {
      for (let i = 0, made = 0; i < 600 && made < n; i++) {
        const x = around ? around.x + Math.round((r() - 0.5) * 14) : 3 + Math.floor(r() * (W - 6));
        const z = around ? around.z + Math.round((r() - 0.5) * 14) : 3 + Math.floor(r() * (H - 6));
        if (!inside(x, z) || ground[idx(x, z)] !== 0 || solid[idx(x, z)] || pathMask[idx(x, z)] || keep[idx(x, z)]) continue;
        if (softAt.has(softKey(x, z)) || things.some((t) => !blocks(t) && Math.floor(t.x) === x && Math.floor(t.z) === z)) continue;
        if (!cond(x, z)) continue;
        add(sp === 'mushroom' ? { k: 'pickup', sp, x: x + 0.5, z: z + 0.5, age: 0 } : { k: 'pickup', sp, x: x + 0.3 + r() * 0.4, z: z + 0.3 + r() * 0.4, rot: r() * 6.28 });
        made++;
      }
    };
    const nearTree = (x, z, d) => trees.some((t) => Math.abs(t.x - x - 0.5) <= d && Math.abs(t.z - z - 0.5) <= d);
    const nearCamp = (x, z) => dist(x, z, S.camp.x, S.camp.z) < 22;
    // most of it on the home shore, where she can walk to it
    const home = (x, z) => region[idx(x, z)] === 1 || r() < 0.3;
    const offIsland = (x, z) => S.islands.every((s) => dist(x, z, s.x, s.z) > s.r + 1);
    tryPut('stick', (x, z) => nearTree(x, z, 1.5) && home(x, z), Math.min(first ? MAX.stick : 7, MAX.stick - count('stick')));
    // a few sticks and pebbles near camp on the first morning, so the first campfire is quick
    if (first) {
      tryPut('stick', (x, z) => nearCamp(x, z), 4);
      tryPut('pebble', (x, z) => nearCamp(x, z), 6);
    }
    tryPut('pebble', (x, z) => (landDist[idx(x, z)] < 6 || r() < 0.2) && home(x, z), Math.min(first ? MAX.pebble - 6 : 8, MAX.pebble - count('pebble')));
    tryPut('drift', (x, z) => landDist[idx(x, z)] <= 1.5 && offIsland(x, z) && home(x, z), Math.min(first ? MAX.drift : 5, MAX.drift - count('drift')));
    // what the lake loses washes up in the cove on the far shore
    const cv = S.spots && S.spots.cove;
    if (cv) tryPut('flotsam', (x, z) => dist(x, z, cv.x, cv.z) < 7 && region[idx(x, z)] === 2 && landDist[idx(x, z)] <= 2.5, Math.min(first ? 3 : 2, MAX.flotsam - count('flotsam')), cv);
    const shrooms = (first ? 4 : 2) + (S.weather === 'rain' ? 3 : 0);
    tryPut('mushroom', (x, z) => nearTree(x, z, 1.5) && landDist[idx(x, z)] > 3, shrooms);
  }

  // ---------- pathing ----------
  const feetOK = (c) => (ground[c] === 0 || ground[c] === 2) && !solid[c] && (c % W) > 0 && (c % W) < W - 1 && c >= W && c < W * (H - 1);
  const boatOK = (c) => ground[c] === 1;
  const feet = createPather(W, H, { walkable: feetOK, cost: (c) => (pathMask[c] ? 0.75 : 1) });
  const cellAt = (x, z) => idx(Math.floor(x), Math.floor(z));

  // cells Wes could stand on (or float on) within reach of a rect of the world
  function goalsNear(x0, z0, x1, z1, reach, boat) {
    const out = [];
    const ok = boat ? boatOK : feetOK;
    for (let z = Math.floor(z0 - reach - 1); z <= z1 + reach + 1; z++) for (let x = Math.floor(x0 - reach - 1); x <= x1 + reach + 1; x++) {
      if (!inside(x, z)) continue;
      const c = idx(x, z);
      if (!ok(c)) continue;
      const cx = x + 0.5, cz = z + 0.5;
      const dx = Math.max(x0 - cx, 0, cx - x1), dz = Math.max(z0 - cz, 0, cz - z1);
      if (Math.hypot(dx, dz) <= reach) out.push(c);
    }
    return out;
  }
  function rectOf(o) {
    if (o.cells && o.cells.length) {
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (const c of o.cells) { x0 = Math.min(x0, c.x); z0 = Math.min(z0, c.z); x1 = Math.max(x1, c.x + 1); z1 = Math.max(z1, c.z + 1); }
      return [x0, z0, x1, z1];
    }
    return [o.x - 0.5, o.z - 0.5, o.x + 0.5, o.z + 0.5];
  }
  // land cells by the water nearest a point (for fishing and swimming)
  function shoreGoals(x, z, ok = null) {
    for (const r of [7, 14, 28, 48]) { const g = shoreGoalsR(x, z, r, ok); if (g.length) return g; }
    return [];
  }
  function shoreGoalsR(x, z, R7, ok) {
    const cands = [];
    for (let dz = -R7; dz <= R7; dz++) for (let dx = -R7; dx <= R7; dx++) {
      const cx = Math.floor(x) + dx, cz = Math.floor(z) + dz;
      if (!inside(cx, cz) || !feetOK(idx(cx, cz))) continue;
      let wet = false;
      for (const [ex, ez] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inside(cx + ex, cz + ez) && ground[idx(cx + ex, cz + ez)] === 1) wet = true;
      if (wet && (!ok || ok[idx(cx, cz)])) cands.push({ c: idx(cx, cz), d: dist(cx + 0.5, cz + 0.5, x, z) });
    }
    cands.sort((a, b) => a.d - b.d);
    if (!cands.length) return [];
    return cands.filter((c) => c.d <= cands[0].d + 1.5).map((c) => c.c);
  }
  // ---------- needs and mood ----------
  const clamp = (v) => Math.max(0, Math.min(100, v));
  function moodlet(k, hours) {
    const m = S.ml.find((q) => q.k === k);
    const h = hours != null ? hours : MOODLETS[k].h;
    if (m) m.h = Math.max(m.h, h); else S.ml.push({ k, h });
  }
  function mood() {
    let s = 0, wsum = 0;
    for (const n of NEEDS) { s += S.needs[n] * NEED_INFO[n].w; wsum += NEED_INFO[n].w; }
    let m = s / wsum;
    for (const q of S.ml) m += MOODLETS[q.k].v;
    return clamp(m);
  }
  const inspired = () => mood() >= INSPIRED;
  const pace = () => 0.75 + 0.5 * mood() / 100;          // how briskly Wes works: 0.75x to 1.25x
  function moodWord() {
    const m = mood();
    return m >= INSPIRED ? 'Inspired' : m >= 50 ? 'Content' : m >= 30 ? 'Meh' : 'Struggling';
  }
  function bump(n, v) { S.needs[n] = clamp(S.needs[n] + v); }
  function bumpAll(eff, scale = 1) { for (const [n, v] of Object.entries(eff || {})) if (S.needs[n] != null) bump(n, v * scale); }

  // ---------- the pack ----------
  const have = (k, n = 1) => (S.inv[k] || 0) >= n;
  function give(k, n = 1) { if (n <= 0) return; S.inv[k] = (S.inv[k] || 0) + n; }
  function take(k, n = 1) { if (!have(k, n)) return false; S.inv[k] -= n; if (S.inv[k] <= 0) delete S.inv[k]; return true; }
  // the cheapest items in the pack with a tag, enough for n (fine ones last)
  function tagged(tag, n) {
    const ks = Object.keys(S.inv).filter((k) => hasTag(k, tag)).sort((a, b) => valueOf(a) - valueOf(b));
    const out = {};
    let left = n;
    for (const k of ks) { const m = Math.min(left, S.inv[k]); if (m > 0) { out[k] = m; left -= m; } if (!left) break; }
    return left ? null : out;
  }
  // what a recipe would take from the pack, or null if it can't be made
  function needsFor(inp) {
    const out = {};
    for (const [k, n] of Object.entries(inp)) {
      if (k.startsWith('#')) {
        const got = tagged(k.slice(1), n);
        if (!got) return null;
        for (const [g, m] of Object.entries(got)) { out[g] = (out[g] || 0) + m; }
      } else {
        // a fine one counts too
        const plain = S.inv[k] || 0, fine = S.inv[k + '*'] || 0;
        if (plain + fine < n) return null;
        const a = Math.min(plain, n);
        if (a) out[k] = (out[k] || 0) + a;
        if (n - a) out[k + '*'] = (out[k + '*'] || 0) + n - a;
      }
    }
    for (const [k, n] of Object.entries(out)) if ((S.inv[k] || 0) < n) return null;
    return out;
  }
  function missing(inp) {
    const out = [];
    for (const [k, n] of Object.entries(inp)) {
      if (k.startsWith('#')) { const t = k.slice(1); const got = Object.keys(S.inv).filter((q) => hasTag(q, t)).reduce((s, q) => s + S.inv[q], 0); if (got < n) out.push(`${n - got} ${t}`); }
      else { const got = (S.inv[k] || 0) + (S.inv[k + '*'] || 0); if (got < n) out.push(`${n - got} ${(ITEMS[k] || { n: k }).n.toLowerCase()}`); }
    }
    return out;
  }
  const packCount = () => Object.values(S.inv).reduce((a, b) => a + b, 0);

  // ---------- builds ----------
  const builds = (b) => things.filter((o) => o.k === 'build' && (!b || o.b === b));
  const has = (b) => builds(b).some((o) => o.done);
  const started = (b) => builds(b).length > 0;
  const hens = () => builds('coop').reduce((s, o) => s + (o.done ? o.hens : 0), 0);
  function footprint(b, x, z, rot) {
    const sz = BUILDS[b].size || [1, 1];
    const w = rot % 2 ? sz[1] : sz[0], d = rot % 2 ? sz[0] : sz[1];
    const x0 = Math.round(x - w / 2), z0 = Math.round(z - d / 2);
    return { x0, z0, w, d, cells: rectCells(x0, z0, w, d) };
  }
  function slotCells(b) { const [sx, sz, w, d] = HOUSE_SLOTS[b]; return rectCells(S.plot.x + sx, S.plot.z + sz, w, d); }
  // can b stand here? { ok, why, cells, x, z, ... }
  function fits(b, x, z, rot = 0) {
    const spec = BUILDS[b];
    if (!spec) return { ok: false, why: 'Unknown' };
    if (spec.one && started(b)) return { ok: false, why: `You already have a ${spec.n.toLowerCase()}` };
    if (spec.needs && !has(spec.needs)) return { ok: false, why: `Needs the ${BUILDS[spec.needs].n.toLowerCase()} first` };
    if (spec.at === 'plot') {
      const cells = slotCells(b);
      for (const c of cells) { const o = get(solid[idx(c.x, c.z)]); if (o && !(o.k === 'build' && HOUSE_PARTS.includes(o.b))) return { ok: false, why: 'Something is in the way on the plot', cells }; }
      const [sx, sz, w, d] = HOUSE_SLOTS[b];
      return { ok: true, cells, x: S.plot.x + sx + w / 2, z: S.plot.z + sz + d / 2, w, d };
    }
    if (spec.at === 'dock') {
      const dock = builds('dock').find((o) => o.done);
      if (!dock) return { ok: false, why: 'Build a dock first' };
      const e = dock.deck[dock.deck.length - 1], [dx, dz] = dock.dir;
      const side = [{ x: e.x - dz * 2, z: e.z + dx * 2 }, { x: e.x + dz * 2, z: e.z - dx * 2 }, { x: e.x - dz, z: e.z + dx }, { x: e.x + dz, z: e.z - dx }]
        .find((c) => inside(c.x, c.z) && ground[idx(c.x, c.z)] === 1);
      if (!side) return { ok: false, why: 'No water beside the dock' };
      return { ok: true, cells: [side], x: side.x + 0.5, z: side.z + 0.5, rot: Math.atan2(dx, dz) };
    }
    if (spec.at === 'shore') {
      // the land cell by the water nearest the point, and the deck out from it
      const goals = [];
      for (let ez = -3; ez <= 3; ez++) for (let ex = -3; ex <= 3; ex++) {
        const cx = Math.floor(x) + ex, cz = Math.floor(z) + ez;
        if (!inside(cx, cz) || ground[idx(cx, cz)] !== 0 || solid[idx(cx, cz)]) continue;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const deck = [];
          let wet = 0, okk = true;
          for (let s = 1; s <= 6; s++) {
            const qx = cx + dx * s, qz = cz + dz * s;
            if (!inside(qx, qz) || solid[idx(qx, qz)]) { okk = false; break; }
            if (ground[idx(qx, qz)] === 1) wet++; else if (s > 1) { okk = false; break; }
            deck.push({ x: qx, z: qz });
          }
          if (okk && wet >= 5 && ground[idx(cx + dx, cz + dz)] === 1) goals.push({ cx, cz, dx, dz, deck, d: dist(cx + 0.5, cz + 0.5, x, z) });
        }
      }
      if (!goals.length) return { ok: false, why: 'A dock needs open water straight out from the shore' };
      goals.sort((a, b) => a.d - b.d);
      const g = goals[0];
      return { ok: true, cells: g.deck, x: g.cx + 0.5, z: g.cz + 0.5, dir: [g.dx, g.dz], deck: g.deck, land: { x: g.cx, z: g.cz } };
    }
    const fp = footprint(b, x, z, rot);
    for (const c of fp.cells) {
      if (!inside(c.x, c.z) || c.x < 2 || c.z < 2 || c.x > W - 3 || c.z > H - 3) return { ok: false, why: 'Too near the edge', ...fp };
      const i = idx(c.x, c.z);
      if (ground[i] !== 0) return { ok: false, why: 'Not on the water', ...fp };
      if (pathMask[i]) return { ok: false, why: 'Not on the path itself', ...fp };
      if (keep[i] && inPlot(c.x, c.z)) return { ok: false, why: 'That is the house plot', ...fp };
      if (solid[i]) return { ok: false, why: 'Something is in the way', ...fp };
    }
    const cx = fp.x0 + fp.w / 2, cz = fp.z0 + fp.d / 2;
    if (spec.at === 'path' && pathDist(cx, cz) > 3) return { ok: false, why: 'Put it right by the path, where hikers pass', ...fp };
    return { ok: true, ...fp, x: cx, z: cz, rot };
  }
  function inPlot(x, z) { const p = S.plot; return x >= p.x - 4 && x <= p.x + 10 && z >= p.z - 5 && z <= p.z + 7; }
  function canAfford(cost) {
    const m = [];
    for (const [k, n] of Object.entries(cost)) {
      if (k === '$') { if (S.money < n) m.push(`$${n - S.money}`); }
      else if (!have(k, n)) m.push(`${n - (S.inv[k] || 0)} ${ITEMS[k].n.toLowerCase()}`);
    }
    return m;
  }
  function place(b, x, z, rot = 0) {
    const spec = BUILDS[b];
    const f = fits(b, x, z, rot);
    if (!f.ok) return f;
    const lack = canAfford(spec.cost);
    if (lack.length) return { ok: false, why: 'Still need ' + lack.join(', ') };
    for (const [k, n] of Object.entries(spec.cost)) { if (k === '$') S.money -= n; else take(k, n); }
    const o = { k: 'build', b, x: f.x, z: f.z, rot: f.rot || 0, cells: f.cells, done: spec.hours === 0, left: spec.hours };
    if (b === 'dock') { o.deck = f.deck; o.dir = f.dir; o.land = f.land; o.cells = [f.land]; o.x = f.land.x + 0.5; o.z = f.land.z + 0.5; }
    if (b === 'boat') { o.home = { x: f.x, z: f.z }; o.cells = []; }
    if (b === 'bed') Object.assign(o, { crop: null, grown: 0, watered: false, ready: false });
    if (b === 'coop') Object.assign(o, { hens: 0, feed: 0, eggs: 0 });
    if (b === 'stall') Object.assign(o, { stock: {}, cash: 0, notes: [], gifts: {}, sign: false, flowers: 0, s: pathS(f.x, f.z) });
    add(o);
    unstick();
    if (o.done) finish(o);
    emit('sfx', 'place'); emit('world');
    return { ok: true, thing: o };
  }
  function finish(o) {
    o.done = true; o.left = 0;
    S.stats.built++;
    if (o.b === 'dock') layDeck(o);
    if (o.b === 'cabin') moodlet('home');
    if (o.b !== 'campfire' && o.b !== 'seat' && o.b !== 'bed') emit('toast', `${BUILDS[o.b].i} The ${BUILDS[o.b].n.toLowerCase()} is finished!`);
    emit('sfx', 'built'); emit('world'); emit('save');
  }
  // a build you can take down again gives its things back
  function remove(o) {
    if (!o || o.k !== 'build' || HOUSE_PARTS.includes(o.b) || o.b === 'dock' || o.b === 'boat') return { ok: false, why: 'That stays' };
    for (const [k, n] of Object.entries(BUILDS[o.b].cost)) if (k !== '$') give(k, n);
    if (o.b === 'stall') { S.money += o.cash; for (const [k, n] of Object.entries(o.stock)) give(k, n); }
    if (o.b === 'coop') { give('egg', o.eggs); give('feed', o.feed); if (o.hens) S.money += o.hens * 10; }
    drop(o);
    emit('sfx', 'remove'); emit('world');
    return { ok: true };
  }
  // after placing something on Wes, step him off it
  function unstick() {
    const c = cellAt(P.x, P.z);
    if (P.inBoat || feetOK(c)) return;
    for (let r = 1; r < 6; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      const x = Math.floor(P.x) + dx, z = Math.floor(P.z) + dz;
      if (inside(x, z) && feetOK(idx(x, z))) { P.x = x + 0.5; P.z = z + 0.5; return; }
    }
  }

  // ---------- verbs ----------
  // Each verb says where Wes must be (reach), whether he can (can -> '' or why not), how long
  // it takes in game hours (dur), what it does to his needs each hour while doing it (rates),
  // and what happens when it starts and when it is done.
  const nearLake = (x, z) => { for (let dz = -9; dz <= 9; dz += 3) for (let dx = -9; dx <= 9; dx += 3) { const cx = Math.floor(x) + dx, cz = Math.floor(z) + dz; if (inside(cx, cz) && ground[idx(cx, cz)] === 1) return true; } return false; };
  const houseOK = (b) => has(b);
  const doorPt = () => ({ x: S.plot.x + HOUSE_DOOR.x, z: S.plot.z + HOUSE_DOOR.z });
  const bedQuality = (o) => {
    if (!o) return 'ground';
    if (o.k === 'tent') return o.tarp ? 'tarp' : 'tent';
    return has('bedroom') ? 'bedroom' : 'cabin';
  };
  const SLEEP = { ground: [7, -2], tent: [10, 1], tarp: [11, 3], cabin: [13, 5], bedroom: [14, 7] };
  const isHouse = (o) => o && o.k === 'build' && HOUSE_PARTS.includes(o.b);
  const siteOf = (o) => (o && o.k === 'build' && !o.done ? o : null);
  const fishSpot = () => {
    if (P.inBoat) return S.islands.some((s) => dist(P.x, P.z, s.x, s.z) < s.r + 6) ? 'island' : sdAt(P.x, P.z) > 7 ? 'deep' : 'boat';
    return ground[cellAt(P.x, P.z)] === 2 ? 'dock' : 'shore';
  };
  const FISH = {
    shore: { perch: 45, roach: 45, trout: 10 },
    dock: { perch: 30, roach: 20, trout: 35, pike: 15 },
    boat: { perch: 30, roach: 20, trout: 35, pike: 15 },
    deep: { perch: 15, roach: 5, trout: 35, pike: 35, carp: 10 },
    island: { perch: 15, trout: 30, pike: 30, carp: 25 },
  };

  const VERBS = {
    go: { label: 'Walk here', reach: 'point', dur: () => 0 },
    pick: {
      label: (o) => (o.k === 'tree' ? 'Pick apples' : o.sp === 'reeds' ? 'Cut reeds' : o.sp === 'hazel' ? 'Gather hazelnuts' : `Pick ${WILD[o.sp].n.toLowerCase()}`),
      can: (o) => (o.k === 'tree' ? (o.sp !== 'apple' ? 'Not that kind of tree' : o.stump ? 'Just a stump' : o.fruit ? '' : 'No apples yet')
        : !o.ready ? `Picked; back in ${o.wait} day${o.wait === 1 ? '' : 's'}` : WILD[o.sp].water && !P.inBoat ? 'Out on the water: you need the boat' : ''),
      boat: (o) => !!(o.k === 'wild' && WILD[o.sp].water),
      dur: () => 0.25, rates: { fun: 4 },
      done(c, o) {
        if (o.k === 'tree') { give('apple', o.fruit); emit('toast', `🍎 ${o.fruit} apples`); o.fruit = 0; o.wait = 4; }
        else {
          const sp = WILD[o.sp], n = rint(sp.amt[0], sp.amt[1]);
          give(sp.gives, n); o.ready = false; o.wait = sp.regrow;
          emit('toast', `${ITEMS[sp.gives].i} ${n} ${ITEMS[sp.gives].n.toLowerCase()}`);
        }
        emit('sfx', 'pick'); emit('world');
      },
    },
    gather: {
      label: (o) => ({ stick: 'Pick up sticks', pebble: 'Pick up stones', drift: 'Take the driftwood', mushroom: 'Pick chanterelles', flotsam: 'Sort through what washed up' }[o.sp]),
      dur: () => 0.1,
      done(c, o) {
        const fl = [['bottle', 1], ['scrap', 1], ['rope', 1], ['wood', 2], ['bottle', 2]][rint(0, 4)];
        const g = { stick: ['stick', rint(2, 3)], pebble: ['stone', rint(1, 2)], drift: ['wood', rint(1, 2)], mushroom: ['mushroom', rint(1, 2)], flotsam: fl }[o.sp];
        give(g[0], g[1]); drop(o);
        emit('toast', `${ITEMS[g[0]].i} +${g[1]} ${ITEMS[g[0]].n.toLowerCase()}`);
        emit('sfx', 'pick'); emit('world');
      },
    },
    chop: {
      label: 'Chop for wood',
      can: (o) => (!S.tools.axe ? 'Needs an axe (order one on the laptop)' : o.stump ? 'Just a stump' : o.sp === 'apple' ? 'You would rather keep the apple tree' : region[cellAt(o.x, o.z)] === 3 ? 'Leave the old island trees be' : ''),
      dur: () => 0.6, rates: { energy: -8, hygiene: -5 },
      done(c, o) { give('wood', 3); give('stick', 1); o.stump = 6; emit('toast', '🪵 +3 wood'); emit('sfx', 'chop'); emit('world'); },
    },
    mine: {
      label: 'Break up for stone',
      can: () => (S.tools.pick ? '' : 'Needs a pickaxe (order one on the laptop)'),
      dur: () => 0.5, rates: { energy: -8, hygiene: -4 },
      done(c, o) { give('stone', 3); o.left -= 3; emit('toast', '🪨 +3 stone'); emit('sfx', 'mine'); if (o.left <= 0) drop(o); emit('world'); },
    },
    fish: {
      label: 'Fish', reach: 'shore',
      dur: () => Infinity, rates: { fun: 9, comfort: -1 },
      can: () => (P.inBoat && boatSpeed() > 1.2 ? 'Let her drift to a stop first' : ''),
      start(c) { c.wait = 0.1 + R() * 0.3; c.bite = false; c.spot = fishSpot(); P.pose = 'fish'; },
      tick(c, h, dt) {
        if (c.bite) {
          c.biteLeft -= dt;
          if (c.biteLeft <= 0) { c.bite = false; c.wait = 0.05 + R() * 0.2; emit('toast', 'It got away...'); emit('sfx', 'splash'); }
        } else {
          c.wait -= h;
          if (c.wait <= 0) { c.bite = true; c.biteLeft = BITE_SECS; emit('bite'); emit('sfx', 'bite'); }
        }
        if (S.needs.energy < 6) cancel();
      },
    },
    swim: {
      label: 'Go for a wild swim', reach: 'shore', dur: () => 0.5, rates: { hygiene: 110, fun: 30, energy: -8, comfort: -2 },
      start() { P.pose = 'swim'; },
      done() { moodlet('swim'); emit('sfx', 'splash'); },
    },
    sleep: {
      label: (o) => (o && o.k === 'tent' ? 'Sleep in the tent' : 'Sleep'),
      can: (o) => (isHouse(o) && !houseOK('cabin') ? 'Not until the cabin is finished' : ''),
      house: true,
      dur() { const hh = hour(); return hh >= 17 || hh < 4 ? ((WAKE_AT() - S.t)) : 2; },
      start(c, o) {
        const q = c.passOut ? 'ground' : bedQuality(o);
        c.q = q; c.rates = { energy: SLEEP[q][0], comfort: SLEEP[q][1] };
        P.pose = 'sleep'; P.hidden = q !== 'ground';
        S.sleeping = true;
      },
      tick(c) { if (S.needs.energy >= 100 && hour() >= 6 && hour() < 17) c.t = c.dur; },
      done(c) {
        S.sleeping = false; P.hidden = false;
        if (c.q === 'cabin' || c.q === 'bedroom') moodlet('realBed');
        else if (c.q === 'tent') moodlet('stiff');
        else if (c.q === 'ground') moodlet('passedOut');
        emit('save');
      },
    },
    nap: {
      label: (o) => (o && o.b === 'hammock' ? 'Nap in the hammock' : 'Nap'),
      can: (o) => (isHouse(o) && !houseOK('cabin') ? 'Not until the cabin is finished' : ''),
      house: true,
      dur: () => 1.5, rates: { energy: 9, comfort: 6, fun: 2 },
      start(c, o) { P.pose = 'sleep'; P.hidden = !(o && o.b === 'hammock'); S.sleeping = true; },
      done() { S.sleeping = false; P.hidden = false; },
    },
    sit: {
      label: (o) => (o.k === 'signal' ? 'Sit and take in the view' : o.b === 'hammock' ? 'Swing in the hammock' : o.b === 'swing' ? 'Have a go on the tyre swing' : o.b === 'campfire' ? 'Warm up by the fire' : 'Sit a while'),
      dur: () => 1, rates: { comfort: 24, fun: 5 },
      start(c, o) { P.pose = 'sit'; if (o.b === 'campfire' && (hour() >= 18 || hour() < 6)) c.rates = { comfort: 26, fun: 10 }; if (o.b === 'swing') c.rates = { fun: 34, comfort: 6 }; },
      done(c, o) { if (o.k === 'signal' || nearLake(o.x, o.z)) moodlet('lovelyView'); },
    },
    play: {
      label: 'Sketch the view', reach: 'here',
      dur: () => 1, rates: { fun: 24, comfort: 4, energy: -2 },
      start() { P.pose = 'play'; },
      done() { moodlet('sketched'); },
    },
    // near the bank she can swim out for a bit of litter (she is a wild swimmer, after all)
    wade: {
      label: (l) => `Swim out for ${LITTER[l.kind].n}`, reach: 'litter',
      can: (l) => (l.state !== 'water' ? 'Gone' : sdAt(l.x, l.z) > 4.2 ? 'Too far out to swim for: that needs the boat' : ''),
      dur: () => 0.3, rates: { hygiene: 30, fun: 10, energy: -6 },
      start() { P.pose = 'swim'; },
      done(c, l) { if (l.state !== 'water') return; l.state = 'gone'; landLitter([l.kind]); moodlet('swim'); emit('sfx', 'splash'); },
    },
    rummage: {
      label: 'Rummage in the old boathouse', can: () => (S.rummaged === day() ? 'You have been through it today' : ''),
      dur: () => 0.4, rates: { fun: 10, hygiene: -6 },
      done() {
        S.rummaged = day();
        const got = { scrap: rint(1, 3), rope: rint(0, 2), bottle: rint(0, 2) };
        if (R() < 0.35) got.nails = 4;
        if (R() < 0.15) got.glass = 1;
        for (const [k, n] of Object.entries(got)) give(k, n);
        emit('toast', '🏚️ ' + Object.entries(got).filter(([, n]) => n).map(([k, n]) => `${ITEMS[k].i}${n}`).join(' '));
        emit('sfx', 'pick');
      },
    },
    use: {
      label: (o) => (o.k === 'signal' ? 'Open the laptop (one bar of signal)' : o.b === 'workbench' ? 'Make something' : o.b === 'stall' ? 'See to the stall' : isHouse(o) ? 'Open the laptop at the desk' : 'Cook something'),
      can: (o) => (isHouse(o) && !houseOK('loft') ? 'Needs the loft studio' : ''),
      house: true,
      dur: () => 0,
      done(c, o) {
        const k = o.k === 'signal' || isHouse(o) ? 'laptop' : o.b === 'workbench' ? 'craft' : o.b === 'stall' ? 'stall' : 'cook';
        emit('panel', { k, id: o.id });
      },
    },
    cookAt: {
      label: 'Cook in the kitchen', can: () => (houseOK('kitchen') ? '' : 'Needs the kitchen'), house: true, dur: () => 0,
      done(c, o) { emit('panel', { k: 'cook', id: o.id, oven: true }); },
    },
    cook: {
      label: (o, a) => `Cook ${ITEMS[a].n.toLowerCase()}`,
      can(o, a) {
        const r = RECIPES[a];
        if (!r) return 'No such recipe';
        if (r.at === 'oven' && !(isHouse(o) && houseOK('kitchen'))) return 'Needs the kitchen oven';
        const m = missing(r.in);
        return m.length ? 'Need ' + m.join(', ') : '';
      },
      house: true, dur: () => 0.5, rates: { fun: 8 },
      start(c, o, a) { const use = needsFor(RECIPES[a].in); if (!use) return cancel(); for (const [k, n] of Object.entries(use)) take(k, n); P.pose = 'cook'; },
      done(c, o, a) {
        const k = inspired() ? a + '*' : a;
        give(k, 1); S.stats.cooked++;
        emit('toast', `${ITEMS[a].i} ${ITEMS[a].n}${isFine(k) ? ' (fine!)' : ''}`); emit('sfx', 'sizzle');
      },
    },
    craft: {
      label: (o, a) => (CRAFTS[a] && CRAFTS[a].makes ? `Make ${ITEMS[a].n.toLowerCase()}` : `Make a ${ITEMS[a].n.toLowerCase()}`),
      can(o, a) {
        const r = CRAFTS[a];
        if (!r) return 'No such thing';
        if (!r.anywhere && !(o && o.b === 'workbench')) return 'Needs the workbench';
        const m = missing(r.in);
        return m.length ? 'Need ' + m.join(', ') : '';
      },
      reach: (o) => (o ? 'thing' : 'here'),
      dur: () => 0.75, rates: { fun: 12 },
      start(c, o, a) { const use = needsFor(CRAFTS[a].in); if (!use) return cancel(); for (const [k, n] of Object.entries(use)) take(k, n); P.pose = 'craft'; },
      done(c, o, a) {
        if (CRAFTS[a].makes) { give(a, CRAFTS[a].makes); S.stats.salvaged++; emit('toast', `${ITEMS[a].i} +${CRAFTS[a].makes} ${ITEMS[a].n.toLowerCase()}`); emit('sfx', 'craft'); return; }
        const k = inspired() ? a + '*' : a;
        give(k, 1); S.stats.crafted++;
        emit('toast', `${ITEMS[a].i} ${ITEMS[a].n}${isFine(k) ? ' (fine!)' : ''}`); emit('sfx', 'craft');
      },
    },
    eat: {
      label: (o, a) => `Eat ${ITEMS[base(a)].n.toLowerCase()}`, reach: 'here',
      can: (o, a) => (!item(a) || !item(a).food ? 'Not something to eat as it is' : have(a) ? '' : 'You have none'),
      dur: () => 0.25,
      start(c, o, a) { if (!take(a)) return cancel(); P.pose = 'eat'; },
      done(c, o, a) {
        const f = item(a).food;
        bumpAll(f, isFine(a) ? 1.25 : 1);
        if ((f.hunger || 0) >= 24) moodlet('ateWell');
        emit('sfx', 'eat');
      },
    },
    plant: {
      label: (o, a) => `Plant ${ITEMS[a].n.toLowerCase()}`,
      can: (o, a) => (!o.done ? 'Not built yet' : o.crop ? 'Already growing something' : have(a + 'Seed') ? '' : `No ${ITEMS[a + 'Seed'].n.toLowerCase()} (order on the laptop)`),
      dur: () => 0.25, rates: { hygiene: -6 },
      done(c, o, a) {
        take(a + 'Seed'); Object.assign(o, { crop: a, grown: 0, ready: false, watered: S.weather === 'rain' });
        S.stats.planted++; emit('sfx', 'dig'); emit('world');
      },
    },
    water: {
      label: 'Water the bed', can: (o) => (!o.crop ? 'Nothing planted' : o.watered ? 'Already watered today' : o.ready ? 'Ready to pick' : ''),
      dur: () => 0.12,
      done(c, o) { o.watered = true; emit('sfx', 'water'); emit('world'); },
    },
    harvest: {
      label: (o) => `Harvest the ${o.crop ? ITEMS[o.crop].n.toLowerCase() : 'bed'}`,
      can: (o) => (o.ready ? '' : o.crop ? `Growing: ${o.grown}/${CROPS[o.crop].days} days` : 'Nothing planted'),
      dur: () => 0.25, rates: { fun: 6 },
      done(c, o) {
        const cr = CROPS[o.crop];
        give(o.crop, cr.yield);
        emit('toast', `${ITEMS[o.crop].i} +${cr.yield} ${ITEMS[o.crop].n.toLowerCase()}`);
        if (cr.regrow) { o.ready = false; o.grown = cr.days - cr.regrow; }
        else Object.assign(o, { crop: null, grown: 0, ready: false });
        emit('sfx', 'pick'); emit('world');
      },
    },
    feed: {
      label: 'Fill the feeder', can: (o) => (!o.done ? 'Not built yet' : have('feed') ? '' : 'No chicken feed (order on the laptop)'),
      dur: () => 0.12,
      done(c, o) { const n = Math.min(S.inv.feed || 0, 24 - o.feed); take('feed', n); o.feed += n; emit('toast', `🌽 The feeder holds ${o.feed}`); },
    },
    eggs: {
      label: (o) => `Collect eggs (${o.eggs})`, can: (o) => (o.eggs ? '' : 'No eggs yet'), dur: () => 0.1,
      done(c, o) { give('egg', o.eggs); emit('toast', `🥚 +${o.eggs} eggs`); o.eggs = 0; emit('sfx', 'pick'); emit('world'); },
    },
    pet: {
      label: 'Fuss over the hens', can: (o) => (!o.hens ? 'No hens yet' : S.petted === day() ? 'They have had enough fuss today' : ''),
      dur: () => 0.3, rates: { fun: 26, social: 18 },
      done() { S.petted = day(); moodlet('hens'); emit('sfx', 'cluck'); },
    },
    collect: {
      label: (o) => `Empty the honesty box ($${o.cash}${o.notes.length ? ', ' + o.notes.length + ' note' + (o.notes.length > 1 ? 's' : '') : ''})`,
      can: (o) => (o.cash || o.notes.length || Object.keys(o.gifts).length ? '' : 'The box is empty'),
      dur: () => 0.1,
      done(c, o) { collectBox(o); },
    },
    sign: {
      label: 'Paint a sign for the stall', can: (o) => (o.sign ? 'It has a sign' : have('wood') ? '' : 'Needs 1 wood'), dur: () => 0.5, rates: { fun: 10 },
      done(c, o) { take('wood'); o.sign = true; emit('toast', '🪧 "Fresh from the lake. Pay what you like."'); emit('world'); },
    },
    decorate: {
      label: 'Put flowers on the stall', can: (o) => (o.flowers > 0 ? 'It has flowers' : have('flower', 2) ? '' : 'Needs 2 wildflowers'), dur: () => 0.15,
      done(c, o) { take('flower', 2); o.flowers = 3; emit('world'); },
    },
    mail: {
      label: (o) => (S.mail.length ? `Open the parcel${S.mail.length > 1 ? 's' : ''} (${S.mail.length})` : 'Check the mailbox'),
      can: () => (S.mail.length ? '' : S.orders.length ? 'Your order is on its way' : 'Nothing in it'), dur: () => 0.1,
      done() { openMail(); },
    },
    call: {
      label: 'Video-call home', can: (o) => (S.called === day() ? 'Already called today' : isHouse(o) && !houseOK('loft') ? 'Needs the loft studio' : hour() < 8 || hour() >= 22 ? 'Too early or late to call' : ''),
      house: true,
      dur: () => 1, rates: { social: 46, fun: 8 },
      start() { P.pose = 'laptop'; },
      done() { S.called = day(); moodlet('calledHome'); },
    },
    chat: {
      label: (h) => `Chat with ${h.name}`, reach: 'hiker',
      can: (h) => (h.chatted ? `${h.name} has to get going` : ''),
      dur: () => 0.3, rates: { social: 55, fun: 14 },
      start(c, h) { h.hold = 1; P.pose = 'chat'; if (S.needs.hygiene < 20) c.rates = { social: 26, fun: 8 }; emit('toast', `${h.name}: "${CHATS[Math.floor(R() * CHATS.length)]}"`); emit('sfx', 'talk'); },
      done(c, h) { h.chatted = true; h.hold = 0; S.stats.chats++; moodlet('chat'); },
      cancel(c, h) { if (h) h.hold = 0; },
    },
    build: {
      label: (o) => `Work on the ${BUILDS[o.b].n.toLowerCase()} (${Math.ceil(o.left)}h left)`,
      can: (o) => (o.done ? 'Already built' : S.needs.energy < 8 ? 'Too tired to swing a hammer' : ''),
      reach: (o) => (o.b === 'boat' ? 'boatyard' : 'thing'),
      dur: (o) => Math.min(1, o.left / pace()), rates: { energy: -8, hygiene: -6, fun: 4 },
      start() { P.pose = 'hammer'; },
      tick(c, h, dt, o) { o.left -= h * pace(); if (o.left <= 0) { finish(o); c.t = c.dur; } },
    },
    tarp: {
      label: 'Rig the tarp over the tent', can: (o) => (o.tarp ? 'Already rigged' : have('tarp') ? '' : 'Needs a tarp (order on the laptop)'), dur: () => 0.3,
      done(c, o) { take('tarp'); o.tarp = true; emit('world'); emit('toast', '⛺ Snug and dry'); },
    },
    shower: {
      label: 'Take a shower', can: () => (houseOK('bathroom') ? '' : 'Needs the bathroom'), house: true,
      dur: () => 0.4, rates: { hygiene: 220, comfort: 24 },
      start() { P.hidden = true; },
      done() { P.hidden = false; emit('sfx', 'water'); },
    },
    relax: {
      label: () => (S.decor.armchair ? 'Curl up in the armchair' : 'Rock on the porch'),
      can: () => (S.decor.armchair && houseOK('cabin') ? '' : houseOK('porch') ? '' : 'Needs a porch or an armchair'),
      house: true, dur: () => 1,
      start(c) {
        const tune = S.decor.turntable ? 12 : 0, decor = Object.keys(S.decor).length;
        c.rates = { comfort: 28 + decor * 2, fun: 8 + tune };
        P.pose = 'sit'; P.hidden = !!S.decor.armchair;
      },
      done() { P.hidden = false; if (S.decor.turntable) moodlet('music'); if (!S.decor.armchair) moodlet('lovelyView'); },
    },
    row: {
      label: 'Get in the boat', can: (o) => (o.done ? '' : 'Not built yet'), reach: 'boatyard', dur: () => 0.05,
      done(c, o) {
        P.inBoat = true; P.x = o.x; P.z = o.z; P.boat = o.id; P.pose = 'row';
        P.b = { a: Math.PI / 2 - (o.rot || 0), vx: 0, vz: 0, w: 0 };
        S.trail = [];
        emit('sfx', 'splash'); emit('world');
      },
    },
    remove: {
      label: (o) => `Take the ${BUILDS[o.b].n.toLowerCase()} down`, dur: () => 0.2,
      can: (o) => (HOUSE_PARTS.includes(o.b) || o.b === 'dock' || o.b === 'boat' ? 'That stays' : ''),
      done(c, o) { remove(o); },
    },
  };
  function WAKE_AT() { const d = Math.floor(S.t / 24); const tw = d * 24 + 6; return S.t < tw ? tw : tw + 24; }

  // ---------- the menu for a thing ----------
  function options(id) {
    const o = typeof id === 'object' ? id : get(id);
    if (!o) return [];
    const out = [];
    const opt = (verb, arg) => {
      const V = VERBS[verb];
      const why = V.can ? V.can(o, arg) : '';
      const label = typeof V.label === 'function' ? V.label(o, arg) : V.label;
      out.push({ verb, arg, label, ok: !why, why });
    };
    if (o.hiker) { opt('chat'); return out; }
    if (o.litter) { opt('wade'); return out; }
    const site = siteOf(o);
    if (site && !isHouse(o)) { opt('build'); return out; }
    switch (o.k) {
      case 'tree': if (o.sp === 'apple') opt('pick'); if (!o.stump) opt('chop'); break;
      case 'rock': opt('mine'); break;
      case 'wild': opt('pick'); break;
      case 'pickup': opt('gather'); break;
      case 'tent': opt('sleep'); opt('nap'); if (!o.tarp) opt('tarp'); break;
      case 'mailbox': opt('mail'); break;
      case 'signal': opt('use'); opt('call'); opt('sit'); break;
      case 'ruin': opt('rummage'); break;
      case 'build':
        if (isHouse(o)) {
          const siteH = builds().find((q) => isHouse(q) && !q.done);
          if (siteH) out.push({ verb: 'build', id: siteH.id, label: VERBS.build.label(siteH), ok: !VERBS.build.can(siteH), why: VERBS.build.can(siteH) });
          if (has('cabin')) {
            opt('sleep'); opt('nap');
            if (has('bathroom')) opt('shower');
            if (has('kitchen')) opt('cookAt');
            if (has('porch') || S.decor.armchair) opt('relax');
            if (has('loft')) { opt('use'); opt('call'); }
          }
          break;
        }
        switch (o.b) {
          case 'campfire': opt('use'); opt('sit'); opt('remove'); break;
          case 'seat': opt('sit'); opt('remove'); break;
          case 'hammock': opt('nap'); opt('sit'); opt('remove'); break;
          case 'swing': opt('sit'); opt('remove'); break;
          case 'workbench': opt('use'); opt('remove'); break;
          case 'bed':
            if (o.ready) opt('harvest');
            else if (o.crop) { opt('water'); opt('harvest'); }
            else for (const c of Object.keys(CROPS)) if (have(c + 'Seed')) opt('plant', c);
            if (!o.crop && !Object.keys(CROPS).some((c) => have(c + 'Seed'))) out.push({ verb: 'plant', label: 'Plant something', ok: false, why: 'No seeds: order some on the laptop' });
            opt('remove'); break;
          case 'coop': opt('eggs'); opt('feed'); opt('pet'); opt('remove'); break;
          case 'stall': opt('use'); opt('collect'); if (!o.sign) opt('sign'); if (!o.flowers) opt('decorate'); opt('remove'); break;
          case 'dock': if (has('boat')) { const b = builds('boat')[0]; out.push({ verb: 'row', id: b.id, label: VERBS.row.label, ok: !VERBS.row.can(b), why: VERBS.row.can(b) }); } opt('fishDock'); break;
          case 'boat': opt('row'); break;
          default: break;
        }
        break;
      default: break;
    }
    return out.map((q) => ({ id: q.id || o.id, ...q }));
  }
  // fishing off the end of the dock is fishing from its last plank
  VERBS.fishDock = { ...VERBS.fish, label: 'Fish off the end', reach: 'dockEnd' };

  // ---------- the queue ----------
  function act(verb, id = null, arg = null, extra = {}) {
    const V = VERBS[verb];
    if (!V) return { ok: false, why: 'Unknown' };
    const o = id == null ? null : typeof id === 'object' ? id : (get(id) || hikers.find((h) => h.id === id) || S.litter.find((l) => l.id === id) || null);
    if (id != null && !o && !extra.x) return { ok: false, why: 'It is gone' };
    const why = V.can ? V.can(o, arg) : '';
    if (why) { emit('toast', why); emit('sfx', 'none'); return { ok: false, why }; }
    if (P.queue.length >= QUEUE_MAX) return { ok: false, why: 'The queue is full' };
    const job = { verb, id: o ? o.id : null, hiker: !!(o && o.hiker), litter: !!(o && o.litter), arg, ...extra };
    P.queue.push(job);
    return { ok: true, job };
  }
  // do this now: drop what is going on and the queue
  function now(verb, id, arg, extra) { clearQueue(); cancel(); return act(verb, id, arg, extra); }
  function clearQueue() { P.queue.length = 0; }
  function cancel(i = -1) {
    if (i >= 0) { P.queue.splice(i, 1); return; }
    const c = P.cur;
    if (!c) return;
    const V = VERBS[c.verb];
    if (V.cancel) V.cancel(c, target(c));
    if (c.phase === 'do' && (c.verb === 'sleep' || c.verb === 'nap')) { S.sleeping = false; }
    P.cur = null; P.hidden = false; P.route = null; P.moving = false;
    if (!P.inBoat) P.pose = 'stand';
  }
  const target = (c) => (c.id == null ? null : c.hiker ? hikers.find((h) => h.id === c.id) || null : c.litter ? S.litter.find((l) => l.id === c.id && l.state === 'water') || null : get(c.id));

  function begin(job) {
    const V = VERBS[job.verb];
    const o = target(job);
    if (job.id != null && !o) return;     // it went (a hiker walked off, a pickup was taken)
    const why = V.can ? V.can(o, job.arg) : '';
    if (why) { emit('toast', why); return; }
    const c = { ...job, phase: 'walk', t: 0, dur: 0 };
    P.cur = c;
    let reach = typeof V.reach === 'function' ? V.reach(o) : V.reach || 'thing';
    if (V.house && isHouse(o)) reach = 'door';
    // in the boat she rows herself: only what she can do sitting in it, or reach over the side
    if (P.inBoat) {
      const here = reach === 'here' || (reach === 'shore' && !o);
      const over = o && o.k === 'wild' && WILD[o.sp].water;
      if (over && dist(o.x, o.z, P.x, P.z) > 2.8) { emit('toast', 'Row up alongside it first'); emit('sfx', 'none'); P.cur = null; return; }
      if (!here && !over) { emit('toast', 'Step ashore first'); emit('sfx', 'none'); P.cur = null; return; }
      P.route = [];
      return;
    }
    // where to go
    let goals = [], boat = P.inBoat;
    const here = cellAt(P.x, P.z);
    const reachable = feet.flood([here]);
    if (reach === 'here') goals = null;
    else if (reach === 'point') goals = P.inBoat ? [cellAt(job.x, job.z)].filter(boatOK) : [cellAt(job.x, job.z)].filter(feetOK);
    else if (reach === 'shore') {
      if (P.inBoat) goals = null; else goals = o ? goalsNear(...rectOf(o), REACH, false) : shoreGoals(job.x, job.z, reachable);
    } else if (reach === 'dockEnd') {
      const e = o.deck[o.deck.length - 1];
      goals = [idx(e.x, e.z)];
    } else if (reach === 'boatyard') {
      // the boat (or its site) is on the water: stand on the dock beside it, or by it on the shore
      // as far as she could have stepped ashore from it: off the bow, as near as the bank allows
      goals = goalsNear(o.x - 0.5, o.z - 0.5, o.x + 0.5, o.z + 0.5, 1.8 + LAND_REACH + 0.2, false);
      if (P.inBoat && P.boat === o.id) goals = null;
    } else if (reach === 'door') {
      const d = doorPt(); goals = goalsNear(d.x - 0.5, d.z, d.x + 0.5, d.z + 0.6, 1.2, false);
    } else if (reach === 'litter') {
      goals = goalsNear(o.x - 0.5, o.z - 0.5, o.x + 0.5, o.z + 0.5, 4.6, false);
    } else if (reach === 'hiker') {
      goals = goalsNear(o.x - 0.4, o.z - 0.4, o.x + 0.4, o.z + 0.4, 1.8, false);
      o.hold = 1;
    } else {
      const big = o && o.k === 'wild' && WILD[o.sp].water;
      goals = goalsNear(...rectOf(o), big ? 2.2 : REACH, big || P.inBoat);
      if (P.inBoat && !big) { emit('toast', 'Row ashore first'); P.cur = null; return; }
    }
    if (goals) goals = goals.filter((g) => reachable[g] || g === here);
    if (goals && !goals.length) {
      const across = !P.inBoat && o && !o.hiker && !o.litter && region[cellAt(o.x, o.z)] !== region[here];
      emit('toast', across ? 'That is across the water: it needs the boat' : 'Isla cannot get there'); emit('sfx', 'none'); P.cur = null; if (o && o.hiker) o.hold = 0; return;
    }
    if (goals) {
      if (goals.includes(here) && reach !== 'point') P.route = [];
      else {
        const pr = feet;
        const route = pr.find(Math.floor(P.x), Math.floor(P.z), goals, { minCost: 0.75, maxSteps: 20000 });
        if (!route) { emit('toast', 'Isla cannot find a way there'); emit('sfx', 'none'); P.cur = null; if (o && o.hiker) o.hold = 0; return; }
        P.route = route.slice(1).map((i) => ({ x: (i % W) + 0.5, z: Math.floor(i / W) + 0.5 }));
        if (reach === 'point' && P.route.length) { const last = P.route[P.route.length - 1]; last.x = Math.max(Math.floor(last.x), Math.min(Math.floor(last.x) + 0.99, job.x)); last.z = Math.max(Math.floor(last.z), Math.min(Math.floor(last.z) + 0.99, job.z)); }
      }
    } else P.route = [];
  }
  function startDo(c) {
    const V = VERBS[c.verb];
    const o = target(c);
    c.phase = 'do';
    P.route = null; P.moving = false;
    if (o && !o.hiker) P.face = Math.atan2(o.x - P.x, o.z - P.z);
    if (o && o.hiker) P.face = Math.atan2(o.x - P.x, o.z - P.z);
    if (c.verb === 'fish' || c.verb === 'swim') {
      // face the water
      let best = null;
      for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
        const x = Math.floor(P.x) + dx, z = Math.floor(P.z) + dz;
        if (inside(x, z) && ground[idx(x, z)] === 1) { const d = Math.hypot(dx, dz); if (!best || d < best.d) best = { d, x: x + 0.5, z: z + 0.5 }; }
      }
      if (c.x != null && P.inBoat) P.face = Math.atan2(c.x - P.x, c.z - P.z);
      else if (best) P.face = Math.atan2(best.x - P.x, best.z - P.z);
    }
    if (c.verb === 'fishDock') { const d = o.dir; P.face = Math.atan2(d[0], d[1]); }
    c.rates = V.rates ? { ...V.rates } : null;
    c.dur = (V.dur ? V.dur(o, c.arg) : 0);
    if (Number.isFinite(c.dur) && !['sleep', 'nap', 'build', 'call', 'chat', 'sit', 'relax', 'swim', 'play', 'shower', 'pet'].includes(c.verb)) c.dur /= pace();
    if (V.start) V.start(c, o, c.arg);
    if (P.cur !== c) return;
    if (V.house && isHouse(o) && c.verb !== 'use' && c.verb !== 'cookAt' && c.verb !== 'build') P.hidden = true;
  }
  function endDo(c) {
    const V = VERBS[c.verb];
    const o = target(c);
    P.cur = null;
    if (V.done) V.done(c, o, c.arg);
    P.pose = P.inBoat ? 'row' : 'stand';
    P.hidden = false;
  }
  function reel() {
    const c = P.cur;
    if (!c || (c.verb !== 'fish' && c.verb !== 'fishDock') || c.phase !== 'do') return { ok: false };
    if (!c.bite) { c.wait = Math.max(c.wait, 0.04 + R() * 0.12); emit('toast', 'Too soon: nothing on the line yet'); return { ok: false, why: 'early' }; }
    c.bite = false; c.wait = 0.1 + R() * 0.3;
    const table = { ...FISH[c.spot] };
    const hh = hour();
    if ((hh >= 5 && hh < 9) || (hh >= 18 && hh < 21)) table.trout = (table.trout || 0) * 2;
    let roll = R() * Object.values(table).reduce((a, b) => a + b, 0), f = 'perch';
    for (const [k, v] of Object.entries(table)) { roll -= v; if (roll <= 0) { f = k; break; } }
    if (hasTag(f, 'big') && !S.tools.goodRod && R() < 0.55) { emit('toast', `Something huge snapped the line! A carbon rod would hold it.`); emit('sfx', 'splash'); return { ok: false, why: 'snapped' }; }
    give(f); S.stats.fish++;
    bump('fun', 5);
    if (hasTag(f, 'big')) moodlet('bigOne');
    emit('toast', `${ITEMS[f].i} A ${ITEMS[f].n.toLowerCase()}!`); emit('sfx', 'catch');
    return { ok: true, fish: f };
  }

  // ---------- moving ----------
  function walkTick(dt) {
    const c = P.cur;
    if (!P.route) return true;
    if (c && c.hiker) {
      // a hiker who stops for a chat is caught up with where they stand
      const h = target(c);
      if (!h) { cancel(); return false; }
    }
    let left = dt * WALK * (0.85 + 0.3 * mood() / 100) * (S.needs.energy < 12 ? 0.7 : 1);
    while (left > 0 && P.route.length) {
      const n = P.route[0];
      const dx = n.x - P.x, dz = n.z - P.z, d = Math.hypot(dx, dz);
      if (d <= left) { P.x = n.x; P.z = n.z; left -= d; P.route.shift(); }
      else { P.x += dx / d * left; P.z += dz / d * left; left = 0; }
      if (d > 0.001) P.face = Math.atan2(dx, dz);
    }
    P.moving = P.route.length > 0;
    return P.route.length === 0;
  }
  // WASD and the stick: move Isla directly, dropping any walk in progress
  let edgeSide = 0;   // while a held key edges her round something: which way (1 left, -1 right)
  function steer(dx, dz, dt) {
    if (P.inBoat) return;
    if (!dx && !dz) { P.moving = false; return; }
    if (P.cur && P.cur.phase === 'walk') { cancel(); clearQueue(); }
    if (P.cur && P.cur.phase === 'do') { if (P.cur.verb === 'sleep') return; cancel(); }
    const L = Math.hypot(dx, dz);
    const sp = WALK * (0.85 + 0.3 * mood() / 100) * dt;
    const ok = (x, z) => { const ix = Math.floor(x), iz = Math.floor(z); if (!inside(ix, iz)) return false; const c = idx(ix, iz); return P.inBoat ? boatOK(c) : feetOK(c); };
    const r = 0.25;
    const okR = (x, z) => ok(x + r, z + r) && ok(x - r, z + r) && ok(x + r, z - r) && ok(x - r, z - r);
    // straight on; else slide along the wall; else edge round the corner (a little slower), so a
    // tree or a rock never stops her dead while a key is held
    const ux = dx / L, uz = dz / L;
    const tryDir = (a, k) => {
      const c = Math.cos(a), s = Math.sin(a), vx = ux * c - uz * s, vz = ux * s + uz * c;
      const nx = P.x + vx * sp * k, nz = P.z + vz * sp * k;
      if (okR(nx, nz)) { P.x = nx; P.z = nz; return true; }
      return false;
    };
    const nx = P.x + ux * sp, nz = P.z + uz * sp;
    if (okR(nx, nz)) { P.x = nx; P.z = nz; edgeSide = 0; }
    else if (Math.abs(ux) > 0.2 && okR(nx, P.z)) P.x = nx;
    else if (Math.abs(uz) > 0.2 && okR(P.x, nz)) P.z = nz;
    else {
      // only edge round something small: there must be ground she can stand on just past it
      // (pushing into the lake or a long wall leaves her standing, as before)
      let past = false;
      for (const d of [1.5, 2.5]) if (ok(P.x + ux * d, P.z + uz * d)) past = true;
      if (past) {
        // pick the side that clears soonest, then keep to it until she is past (no dithering)
        if (!edgeSide) {
          const clear = (sg) => { for (let k = 0.25; k <= 2; k += 0.25) if (okR(P.x - uz * sg * k + ux, P.z + ux * sg * k + uz)) return k; return 9; };
          edgeSide = clear(1) <= clear(-1) ? 1 : -1;
        }
        if (!(tryDir(0.5 * edgeSide, 0.8) || tryDir(1.0 * edgeSide, 0.8) || tryDir(Math.PI / 2 * edgeSide, 0.8))) edgeSide = -edgeSide;
      } else for (const a of [0.5, 1.0]) if (tryDir(a, 0.8) || tryDir(-a, 0.8)) break;
    }
    P.face = Math.atan2(dx, dz);
    P.moving = true;
    if (!P.inBoat) P.pose = 'stand';
  }

  // ---------- the lake: rowing ----------
  // A signed distance to the bank from the cell grid: positive out on the water, negative
  // inland. The boat bumps off it; drifting things and the young keep clear of it.
  const sdCell = (i) => (ground[i] === 1 ? waterDist[i] - 0.5 : -(landDist[i] - 0.5));
  function sdAt(x, z) {
    const gx = Math.max(0, Math.min(W - 1.001, x - 0.5)), gz = Math.max(0, Math.min(H - 1.001, z - 0.5));
    const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j;
    const g = (a, b) => sdCell(idx(Math.min(W - 1, a), Math.min(H - 1, b)));
    return (g(i, j) * (1 - fx) + g(i + 1, j) * fx) * (1 - fz) + (g(i, j + 1) * (1 - fx) + g(i + 1, j + 1) * fx) * fz;
  }
  function gradAt(x, z) {
    const e = 0.35, gx = sdAt(x + e, z) - sdAt(x - e, z), gz = sdAt(x, z + e) - sdAt(x, z - e), l = Math.hypot(gx, gz) || 1;
    return { x: gx / l, z: gz / l };
  }
  const cap = (t) => t[0].toUpperCase() + t.slice(1);
  const wrapA = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  const turnTo = (a, b, k) => wrapA(a + Math.max(-k, Math.min(k, wrapA(b - a))));
  function segDist(x, z, a, b) {
    const vx = b.x - a.x, vz = b.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / (vx * vx + vz * vz)));
    return Math.hypot(x - a.x - vx * t, z - a.z - vz * t);
  }
  // a point s units back along a trail (newest first), starting from `from`
  function along(from, trail, s) {
    let px = from.x, pz = from.z;
    for (const p of trail) {
      const l = Math.hypot(p.x - px, p.z - pz);
      if (l >= s) { const f = s / l; return { x: px + (p.x - px) * f, z: pz + (p.z - pz) * f }; }
      s -= l; px = p.x; pz = p.z;
    }
    return { x: px, z: pz };
  }
  function pushTrail(trail, x, z, gap, cap) {
    if (!trail.length || Math.hypot(trail[0].x - x, trail[0].z - z) > gap) { trail.unshift({ x: +x.toFixed(2), z: +z.toFixed(2) }); if (trail.length > cap) trail.length = cap; }
  }

  // Each oar is its own stroke (Willow Mere's rule): a pull shaped like half a sine, then the
  // recovery. Held, an oar keeps stroking; pressed again just before the catch it pulls harder.
  const oars = { L: newOar(), R: newOar() };
  let input = { L: false, R: false, back: false }, helping = false, bumpT = 0, fullT = 0;
  function newOar() { return { ph: -1, dir: 1, power: 1, held: false, queued: false }; }
  function row({ L = false, R = false, back = false } = {}) { input = { L: !!L, R: !!R, back: !!back }; }
  function help(on2) { helping = !!on2; }
  const boatSpeed = () => (P.inBoat && P.b ? Math.hypot(P.b.vx, P.b.vz) : 0);
  function stepOars(dt) {
    const want = { L: input.back || input.L, R: input.back || input.R };
    const startedN = [];
    let rhythm = false;
    for (const side of ['L', 'R']) {
      const o = oars[side], other = oars[side === 'L' ? 'R' : 'L'], otherWant = want[side === 'L' ? 'R' : 'L'];
      const edge = want[side] && !o.held;
      o.held = want[side];
      if (edge && o.ph >= STROKE - RHYTHM_WIN) o.queued = true;
      if (o.ph >= 0) { o.ph += dt; if (o.ph >= STROKE) { o.ph = -1; if (!o.held) o.queued = false; } }
      if (o.ph < 0 && o.held) {
        // keep the pair together: join one still early in its pull, wait for one coming round
        if (other.ph >= 0 && otherWant) { if (other.ph < PULL * 0.5) startOar(o, other.ph); else continue; }
        else startOar(o, 0);
        startedN.push(side);
        if (o.power > 1) rhythm = true;
      }
    }
    if (startedN.length) emit('stroke', { oars: startedN.length === 2 ? 'both' : startedN[0], rhythm });
    const tired = S.needs.energy < 10 ? 0.6 : 1;
    const f = (o) => (o.ph >= 0 && o.ph < PULL ? FMAX * Math.sin(Math.PI * o.ph / PULL) * o.dir * o.power * tired : 0);
    return { fL: f(oars.L), fR: f(oars.R) };
  }
  function startOar(o, ph) { o.ph = ph; o.dir = input.back ? BACKP : 1; o.power = o.queued ? RHYTHM_POWER : 1; o.queued = false; }
  function stepBoat(dt) {
    const b = P.b;
    if ((input.L || input.R || input.back) && P.cur) cancel();
    const { fL, fR } = stepOars(dt);
    let hx = Math.cos(b.a), hz = Math.sin(b.a);
    let fwd = b.vx * hx + b.vz * hz, lat = -b.vx * hz + b.vz * hx;
    fwd += (fL + fR - K1 * fwd - K2 * fwd * Math.abs(fwd)) * dt;
    lat *= Math.exp(-KLAT * dt);
    // pulling the left oar turns her to the right (z is south, so that is a turn clockwise seen from above)
    b.w += ((fL - fR) * ALPHA / FMAX - KW * b.w) * dt;
    b.a = wrapA(b.a + b.w * dt);
    hx = Math.cos(b.a); hz = Math.sin(b.a);
    b.vx = fwd * hx - lat * hz; b.vz = fwd * hz + lat * hx;
    P.x += b.vx * dt; P.z += b.vz * dt;
    // the bank and the dock: a soft bump, never a stop
    for (const p of HULL) {
      const px = P.x + hx * p, pz = P.z + hz * p, d = sdAt(px, pz);
      if (d >= HULL_R) continue;
      const g = gradAt(px, pz), pen = HULL_R - d;
      P.x += g.x * pen; P.z += g.z * pen;
      const vn = b.vx * g.x + b.vz * g.z;
      if (vn < 0) {
        b.vx -= g.x * vn * 1.25; b.vz -= g.z * vn * 1.25;
        b.w += p * (hx * g.z - hz * g.x) * -vn * 0.13;
        if (-vn > 1.5 && bumpT <= 0) { emit('bump', { v: -vn }); bumpT = 0.6; }
      }
    }
    // the ends of the channel: as far as she goes (the reeds there are too thick to row through)
    if (P.x < 2 || P.x > W - 2) { P.x = Math.max(2, Math.min(W - 2, P.x)); b.vx *= -0.3; }
    if (P.z < 3 || P.z > H - 3) { P.z = Math.max(3, Math.min(H - 3, P.z)); b.vz *= -0.3; }
    P.face = Math.PI / 2 - b.a;
    P.moving = Math.hypot(b.vx, b.vz) > 0.3;
    const bt = get(P.boat);
    if (bt) { bt.x = P.x; bt.z = P.z; bt.rot = P.face; }
    pushTrail(S.trail, P.x - hx * STERN, P.z - hz * STERN, 0.25, 120);
  }
  // where she would step ashore from here: a cell she can stand on by the bow or beside her
  function landing() {
    if (!P.inBoat) return null;
    const hx = Math.cos(P.b.a), hz = Math.sin(P.b.a);
    const pts = [{ x: P.x + hx * 1.8, z: P.z + hz * 1.8 }, { x: P.x, z: P.z }];
    let best = null, bd = LAND_REACH;
    for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
      const cx = Math.floor(P.x) + dx, cz = Math.floor(P.z) + dz;
      if (!inside(cx, cz) || !feetOK(idx(cx, cz))) continue;
      for (const p of pts) { const d = dist(cx + 0.5, cz + 0.5, p.x, p.z); if (d < bd) { bd = d; best = { x: cx, z: cz }; } }
    }
    return best;
  }
  function ashore() {
    const c = landing();
    if (!c) return { ok: false, why: 'Row right up to the bank first' };
    cancel(); clearQueue(); row({});
    const bt = get(P.boat);
    if (bt) { bt.x = +P.x.toFixed(3); bt.z = +P.z.toFixed(3); bt.rot = +P.face.toFixed(3); }
    P.inBoat = false; P.b = null; P.x = c.x + 0.5; P.z = c.z + 0.5; P.pose = 'stand'; P.moving = false;
    P.face = bt ? Math.atan2(P.x - bt.x, P.z - bt.z) : P.face;
    unloadHold();
    discover();
    emit('sfx', 'splash'); emit('world'); emit('save');
    return { ok: true };
  }

  // Steering toward a point the way a rower would: turn with one oar until she points near
  // enough at it, then pull both; glide (or back water) when going faster than vmax.
  function pilot(tx, tz, vmax = 9) {
    if (!P.inBoat) return { L: false, R: false, back: false };
    const b = P.b, want = Math.atan2(tz - P.z, tx - P.x), diff = wrapA(want - b.a), v = boatSpeed();
    const fwd = b.vx * Math.cos(b.a) + b.vz * Math.sin(b.a);
    if (fwd > vmax + 1.2) return { L: false, R: false, back: true };
    if (Math.abs(diff) > 0.45) return diff > 0 ? { L: true, R: false, back: false } : { L: false, R: true, back: false };
    if (v > vmax) return { L: false, R: false, back: false };
    return { L: true, R: true, back: false };
  }
  // a way over the water with room for the hull, as points every few units (for the pilot)
  const waterway = createPather(W, H, { walkable: (c) => ground[c] === 1 && sdCell(c) >= 1.4 });
  function boatRoute(tx, tz) {
    const sx = Math.floor(P.x), sz = Math.floor(P.z);
    const goals = [];
    for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
      const x = Math.floor(tx) + dx, z = Math.floor(tz) + dz;
      if (inside(x, z) && ground[idx(x, z)] === 1 && sdCell(idx(x, z)) >= 1.4) goals.push(idx(x, z));
    }
    if (!goals.length) return null;
    const r = waterway.find(sx, sz, goals, { maxSteps: 40000 });
    return r ? r.map((i) => ({ x: (i % W) + 0.5, z: Math.floor(i / W) + 0.5 })) : null;
  }

  // ---------- the lake: what lives on it ----------
  const boatRef = () => {
    if (P.inBoat) return { x: P.x, z: P.z, vx: P.b.vx, vz: P.b.vz, rowing: true };
    const bt = builds('boat').find((o) => o.done);
    return bt ? { x: bt.x, z: bt.z, vx: 0, vz: 0, rowing: false } : null;
  };
  const wid = (k) => k + (++S.lakeSeq);
  // a water cell far enough out and reachable from the main lake, for placing things
  function waterSpot(r, test, tries = 3000) {
    for (let t = 0; t < tries; t++) {
      const x = 4 + r() * (W - 8), z = 4 + r() * (H - 8);
      const d = sdAt(x, z);
      if (d < 0.8 || ground[cellAt(x, z)] !== 1) continue;
      if (test(x, z, d, t / tries)) return { x, z };
    }
    return null;
  }
  const farFrom = (x, z, pts, d) => pts.every((p) => dist(x, z, p.x, p.z) >= d);
  function addLitter(r, n, nearShore = 0.35) {
    const placed = S.litter.filter((l) => l.state === 'water');
    for (let i = 0; i < n; i++) {
      const reeds = r() < nearShore;
      const p = waterSpot(r, (x, z, d, slack) => (reeds ? d >= 1.2 && d <= 3.2 : d >= 3) && farFrom(x, z, placed, 6 * (1 - slack)) && dist(x, z, S.camp.x, S.camp.z) > 6)
        || waterSpot(r, (x, z, d) => d >= 1.2);
      if (!p) continue;
      const l = { id: wid('l'), litter: true, kind: LITTER_MIX[Math.floor(r() * LITTER_MIX.length)], x: +p.x.toFixed(2), z: +p.z.toFixed(2), a: +(r() * 6.28).toFixed(2), reeds, ph: +(r() * 100).toFixed(1), state: 'water' };
      S.litter.push(l); placed.push(l);
    }
  }
  function addYoung(r, kind) {
    const m = S.nests[YOUNG[kind].mother];
    const c = waterSpot(r, (x, z, d, slack) => d >= 3 && dist(x, z, m.x, m.z) > 34 * (1 - slack) && dist(x, z, P.x, P.z) > 22 * (1 - slack)) || waterSpot(r, (x, z, d) => d >= 2.5);
    if (!c) return;
    const n = kind === 'duckling' ? 2 + Math.floor(r() * 2) : 2;
    for (let k = 0; k < n; k++) {
      let x = c.x, z = c.z;
      for (let t = 0; t < 20; t++) { const a = r() * 6.28, rr = 0.6 + r() * 1.1; if (sdAt(c.x + Math.cos(a) * rr, c.z + Math.sin(a) * rr) > 2) { x = c.x + Math.cos(a) * rr; z = c.z + Math.sin(a) * rr; break; } }
      S.young.push({ id: wid('y'), kind, x, z, hx: x, hz: z, a: r() * 6.28, ph: +(r() * 100).toFixed(1), state: 'lost', t: 0, trust: 0, lag: 0 });
    }
  }
  function addFriend(r, kind) {
    const h = S.homes[kind];
    const p = waterSpot(r, (x, z, d, slack) => d >= 4 && dist(x, z, h.ax, h.az) > 40 * (1 - slack) && dist(x, z, S.camp.x, S.camp.z) > 16 * (1 - slack)) || waterSpot(r, (x, z, d) => d >= 2);
    if (!p) return;
    S.friends.push({ id: wid('f'), kind, raft: FRIENDS[kind].raft, rx: p.x, rz: p.z, ra: r() * 6.28, ph: +(r() * 100).toFixed(1), x: p.x, z: p.z, state: 'adrift', t: 0 });
  }
  function addTangled(r, kind) {
    const p = waterSpot(r, (x, z, d, slack) => d >= 1.5 && d <= 2.8 && dist(x, z, S.camp.x, S.camp.z) > 20 * (1 - slack) && farFrom(x, z, Object.values(S.nests), 15 * (1 - slack))) || waterSpot(r, (x, z, d) => d >= 1.3);
    if (!p) return;
    S.tangled.push({ id: wid('t'), kind, x: p.x, z: p.z, ox: p.x, oz: p.z, a: r() * 6.28, ph: +(r() * 100).toFixed(1), state: 'tangled', p: 0 });
  }
  function genLake(seed) {
    const r = streamFor(seed, 'lake-life');
    Object.assign(S, { litter: [], young: [], friends: [], tangled: [], hold: [], chain: [], trail: [], lakeSeq: 0, clock: 0 });
    S.mothers = {};
    for (const [who, n] of Object.entries(S.nests)) S.mothers[who] = { x: n.x, z: n.z, a: 0, trail: [], brood: [] };
    addLitter(r, 18);
    addYoung(r, 'duckling'); addYoung(r, 'cygnet');
    for (const k of Object.keys(FRIENDS).slice(0, 2)) addFriend(r, k);
    addTangled(r, 'coot');
  }
  // what new the lake brings overnight: litter washing in, a lost brood, someone adrift
  function lakeDawn() {
    S.litter = S.litter.filter((l) => l.state !== 'gone');
    const afloat = S.litter.filter((l) => l.state === 'water').length;
    if (afloat < LAKE_MAX.litter) addLitter(R, Math.min(LAKE_MAX.litter - afloat, 2 + Math.floor(R() * 3)));
    // broods that came home a while ago have grown up and gone off with their mothers
    for (const m of Object.values(S.mothers)) m.brood = m.brood.filter((id) => { const y = S.young.find((q) => q.id === id); return y && (y.homeDay || 0) > day() - 2; });
    S.young = S.young.filter((y) => y.state !== 'home' || (y.homeDay || 0) > day() - 2);
    for (const kind of Object.keys(YOUNG)) if (!S.young.some((y) => y.kind === kind && y.state !== 'home') && R() < 0.3) addYoung(R, kind);
    S.friends = S.friends.filter((f) => f.state !== 'home');
    const out = S.friends.map((f) => f.kind);
    const free = Object.keys(FRIENDS).filter((k) => !out.includes(k));
    if (free.length && S.friends.length < 2 && R() < 0.45) addFriend(R, free[Math.floor(R() * free.length)]);
    S.tangled = S.tangled.filter((t) => t.state === 'tangled');
    if (!S.tangled.length && R() < 0.4) { const ks = Object.keys(TANGLED); addTangled(R, ks[Math.floor(R() * ks.length)]); }
    emit('lake', { e: 'dawn' });
  }

  function drift(o, xk, zk, dt) {
    const a = S.windA + 0.6 * Math.sin(S.clock * 0.013) + 0.7 * Math.sin(S.clock * 0.05 + o.ph);
    o[xk] += Math.cos(a) * DRIFT * dt; o[zk] += Math.sin(a) * DRIFT * dt;
    const d = sdAt(o[xk], o[zk]);
    if (d < 2.2) { const g = gradAt(o[xk], o[zk]); o[xk] += g.x * 0.6 * dt; o[zk] += g.z * 0.6 * dt; }
    // the channel runs off the map: an eddy at each end turns things back
    if (o[xk] < 10) o[xk] += (10 - o[xk]) * 0.08 * dt;
    if (o[xk] > W - 10) o[xk] -= (o[xk] - W + 10) * 0.08 * dt;
    o[xk] = Math.max(3, Math.min(W - 3, o[xk]));
  }
  // move a creature toward a point, staying on the water
  function swimTo(o, tx, tz, maxV, dt) {
    const dx = tx - o.x, dz = tz - o.z, l = Math.hypot(dx, dz);
    if (l < 0.01) return 0;
    const v = Math.min(maxV, l * 2.5), s = Math.min(l, v * dt);
    o.x += dx / l * s; o.z += dz / l * s;
    const d = sdAt(o.x, o.z);
    if (d < 0.4) { const g = gradAt(o.x, o.z); o.x += g.x * (0.4 - d); o.z += g.z * (0.4 - d); }
    if (v > 0.2) o.a = turnTo(o.a, Math.atan2(dz, dx), 6 * dt);
    return v;
  }
  const holdWeight = () => S.hold.reduce((s, k) => s + LITTER[k].w, 0);
  function landLitter(kinds) {
    const got = {};
    for (const k of kinds) for (const [i, n] of Object.entries(LITTER[k].gives)) got[i] = (got[i] || 0) + n;
    for (const [i, n] of Object.entries(got)) give(i, n);
    S.stats.tidied += kinds.length;
    moodlet('tidy');
    const list = Object.entries(got).map(([i, n]) => `${ITEMS[i].i}${n}`).join(' ');
    emit('toast', `♻️ ${kinds.length} bit${kinds.length > 1 ? 's' : ''} of litter out of the lake${list ? ': ' + list : ' (straight in the bin)'}`);
    emit('lake', { e: 'landed' });
  }
  function unloadHold() {
    if (!S.hold.length) return;
    const kinds = S.hold.splice(0);
    landLitter(kinds);
  }
  function stepLitter(dt) {
    const b = P.inBoat ? P.b : null;
    const hx = b ? Math.cos(b.a) : 0, hz = b ? Math.sin(b.a) : 0;
    const bow = { x: P.x + hx * 1.6, z: P.z + hz * 1.6 }, stern = { x: P.x - hx * 1.5, z: P.z - hz * 1.5 };
    for (const l of S.litter) {
      if (l.state !== 'water') continue;
      if (!l.reeds) drift(l, 'x', 'z', dt);
      if (!b || segDist(l.x, l.z, bow, stern) > 1.0) continue;
      const wgt = LITTER[l.kind].w;
      if (holdWeight() + wgt > HOLD_CAP) { if (fullT <= 0) { emit('toast', '🛶 The boat is full of litter: land her to empty it'); fullT = 12; } continue; }
      l.state = 'gone'; S.hold.push(l.kind);
      emit('sfx', 'pickup'); emit('lake', { e: 'pickup', kind: l.kind, x: l.x, z: l.z });
    }
    // the dock is as good as the bank for emptying her
    if (b && S.hold.length) {
      const dk = builds('dock').find((o) => o.done);
      if (dk) { const e = dk.deck[dk.deck.length - 1]; if (dist(P.x, P.z, e.x + 0.5, e.z + 0.5) < 3.2 && boatSpeed() < 1.5) unloadHold(); }
    }
  }
  function stepYoung(dt) {
    const bt = boatRef();
    const v = bt ? Math.hypot(bt.vx, bt.vz) : 0;
    const stern = S.trail[0] || bt;
    for (const y of S.young) {
      const d = bt ? Math.hypot(y.x - bt.x, y.z - bt.z) : 99;
      if (y.state === 'lost') {
        // only rowing straight at them is too much: gliding past, or in slowly, is fine
        const toward = bt && d > 0.05 ? (bt.vx * (y.x - bt.x) + bt.vz * (y.z - bt.z)) / d : 0;
        if (d < 5.2 && toward > GENTLE) {
          const a = Math.atan2(y.z - bt.z, y.x - bt.x) + (R() - 0.5) * 0.8;
          y.state = 'startle'; y.t = 1.3; y.vx = Math.cos(a) * 3.75; y.vz = Math.sin(a) * 3.75;
          emit('lake', { e: 'startle', kind: y.kind, x: y.x, z: y.z }); emit('sfx', 'quack');
        } else {
          // they have to come to trust the boat: sit nearly still beside them for a moment
          const near = bt && bt.rowing && d < 4 && v < TRUST_SPEED;
          y.trust = Math.max(0, Math.min(TRUST_TIME, (y.trust || 0) + (near ? dt : -dt * 0.5)));
          if (y.trust >= TRUST_TIME) {
            y.state = 'follow'; y.trust = 0; y.lag = 0; S.chain.push(y.id);
            emit('lake', { e: 'join', kind: y.kind, n: S.chain.length }); emit('sfx', 'peep');
            emit('toast', `${y.kind === 'duckling' ? '🐥' : '🦢'} A lost ${YOUNG[y.kind].n} falls in behind the boat`);
          } else {
            swimTo(y, y.hx + Math.sin(S.clock * 0.6 + y.ph) * 0.7, y.hz + Math.cos(S.clock * 0.45 + y.ph) * 0.5, 1.1, dt);
            if (y.trust > 0 && bt) y.a = turnTo(y.a, Math.atan2(bt.z - y.z, bt.x - y.x), 4 * dt);
          }
        }
      } else if (y.state === 'startle') {
        y.t -= dt;
        const g = gradAt(y.x, y.z);
        if (sdAt(y.x, y.z) < 1.7) { const vn = y.vx * g.x + y.vz * g.z; if (vn < 0) { y.vx -= g.x * vn; y.vz -= g.z * vn; } }
        swimTo(y, y.x + y.vx, y.z + y.vz, Math.hypot(y.vx, y.vz), dt);
        y.vx *= Math.exp(-0.8 * dt); y.vz *= Math.exp(-0.8 * dt);
        if (y.t <= 0) { y.state = 'lost'; y.hx = y.x; y.hz = y.z; }
      } else if (y.state === 'follow') {
        const i = S.chain.indexOf(y.id);
        const p = along(stern || y, S.trail, 0.9 + i * 0.85);
        // never under the boat (she can back over her own trail), and a little room each
        const keep2 = 2 + i * 0.25, bx = p.x - bt.x, bz = p.z - bt.z, bl = Math.hypot(bx, bz);
        if (bl < keep2) { const ox = y.x - bt.x, oz = y.z - bt.z, ol = Math.hypot(ox, oz) || 1; p.x = bt.x + ox / ol * keep2; p.z = bt.z + oz / ol * keep2; }
        for (const id of S.chain) {
          if (id === y.id) continue;
          const o = S.young.find((q) => q.id === id); if (!o) continue;
          const dx = y.x - o.x, dz = y.z - o.z, l = Math.hypot(dx, dz);
          if (l < 0.65 && l > 0.01) { p.x += dx / l * (0.65 - l); p.z += dz / l * (0.65 - l); }
        }
        swimTo(y, p.x, p.z, PADDLE, dt);
        // a little one paddles slower than a boat rowed flat out: left behind too long, it gives up
        y.lag = Math.hypot(p.x - y.x, p.z - y.z) > 6 ? (y.lag || 0) + dt : 0;
        if (y.lag > LAG_TIME) {
          S.chain.splice(i, 1);
          y.state = 'lost'; y.hx = y.x; y.hz = y.z; y.lag = 0; y.trust = 0;
          emit('lake', { e: 'left', kind: y.kind }); emit('toast', `${y.kind === 'duckling' ? '🐥' : '🦢'} A ${YOUNG[y.kind].n} could not keep up: go back for it, gently`);
          continue;
        }
        const m = S.mothers[YOUNG[y.kind].mother];
        if (Math.hypot(bt.x - m.x, bt.z - m.z) < 8) { S.chain.splice(i, 1); y.state = 'going'; emit('lake', { e: 'deliver', kind: y.kind }); }
      } else {
        const m = S.mothers[YOUNG[y.kind].mother];
        if (y.state === 'going') {
          swimTo(y, m.x, m.z, 4, dt);
          if (Math.hypot(y.x - m.x, y.z - m.z) < 1.1) {
            y.state = 'home'; y.homeDay = day(); m.brood.push(y.id);
            S.stats.young++; moodlet('helped');
            emit('toast', `${y.kind === 'duckling' ? '🦆' : '🦢'} Home with its mother. She fusses over it.`); emit('sfx', 'home'); emit('lake', { e: 'home', kind: y.kind }); emit('save');
          }
        } else {
          const p = along(m, m.trail, 0.7 + m.brood.indexOf(y.id) * 0.6);
          swimTo(y, p.x, p.z, 3, dt);
        }
      }
    }
    // the mothers paddle lazy loops off their nests
    for (const [who, m] of Object.entries(S.mothers)) {
      const n = S.nests[who], k = who === 'duck' ? 0 : 2;
      swimTo(m, n.x + Math.cos(S.clock * 0.12 + k) * 1.7, n.z + Math.sin(S.clock * 0.12 + k) * 1.1, 1.5, dt);
      pushTrail(m.trail, m.x, m.z, 0.15, 60);
    }
  }
  function stepFriends(dt) {
    const v = boatSpeed();
    for (const f of S.friends) {
      // the raft keeps drifting whoever is on it
      drift(f, 'rx', 'rz', dt);
      f.ra += Math.sin(S.clock * 0.2 + f.ph) * 0.03 * dt;
      if (f.state === 'adrift') {
        f.x = f.rx; f.z = f.rz;
        if (P.inBoat && Math.hypot(P.x - f.rx, P.z - f.rz) < 2.9 && v <= GENTLE + 0.75) {
          f.state = 'aboard';
          emit('toast', `${cap(FRIENDS[f.kind].n)} hops aboard. Take them home: watch for the little ✦ on the bank.`);
          emit('sfx', 'hop'); emit('lake', { e: 'board', kind: f.kind });
        }
      } else if (f.state === 'aboard') {
        const bt = boatRef();
        if (bt) { f.x = bt.x; f.z = bt.z; }
        const h = S.homes[f.kind];
        if (P.inBoat && Math.hypot(P.x - h.ax, P.z - h.az) < 6.5) { f.state = 'hop'; f.t = 0; f.fx = P.x; f.fz = P.z; emit('sfx', 'hop'); }
      } else if (f.state === 'hop') {
        f.t += dt;
        const h = S.homes[f.kind], k = Math.min(1, f.t / 1.6);
        f.x = f.fx + (h.x - f.fx) * k; f.z = f.fz + (h.z - f.fz) * k;
        if (k >= 1) {
          f.state = 'home'; S.stats.friends++; moodlet('helped');
          emit('toast', `🏡 ${cap(FRIENDS[f.kind].n)} is home, and scurries off into the grass.`);
          emit('sfx', 'home'); emit('lake', { e: 'home', kind: f.kind }); emit('save');
        }
      }
    }
  }
  // the bird you could be helping right now, if you are close and nearly still
  function nearHelp() {
    if (!P.inBoat || boatSpeed() > 2.25) return null;
    let best = null, bd = 4;
    for (const t of S.tangled) if (t.state === 'tangled') { const d = Math.hypot(t.x - P.x, t.z - P.z); if (d < bd) { bd = d; best = t; } }
    return best;
  }
  function stepTangled(dt) {
    const near = helping ? nearHelp() : null;
    for (const t of S.tangled) {
      if (t.state === 'tangled') {
        t.a += Math.sin(S.clock * 1.7 + t.ph) * 0.6 * dt;
        if (near === t) {
          t.p = Math.min(1, t.p + dt / HELP_TIME);
          if (t.p >= 1) {
            t.state = 'free'; S.stats.freed++; moodlet('helped');
            emit('toast', `🪶 Free! ${cap(TANGLED[t.kind])} shakes out its feathers and paddles off.`);
            emit('sfx', 'home'); emit('lake', { e: 'freed', kind: t.kind }); emit('save');
          }
        }
      } else swimTo(t, t.ox + Math.cos(S.clock * 0.08 + t.ph) * 3, t.oz + Math.sin(S.clock * 0.08 + t.ph) * 2, 1.3, dt);
    }
  }
  function lakeStep(dt) {
    S.clock += dt;
    bumpT -= dt; fullT -= dt;
    if (P.inBoat && P.b) stepBoat(dt);
    stepLitter(dt);
    stepYoung(dt);
    stepFriends(dt);
    stepTangled(dt);
  }
  // first landings: the far shore, its places, the islands
  function discover() {
    if (P.inBoat) return;
    const reg = region[cellAt(P.x, P.z)];
    const found = (k, text) => { if (S.found.includes(k)) return; S.found.push(k); moodlet('far'); emit('toast', text); emit('sfx', 'goal'); emit('save'); };
    if (reg === 3 && !S.stats.island) { S.stats.island = 1; moodlet('far'); emit('toast', '🏝️ The island! Orchids, old trees, and golden carp in the water round it.'); }
    if (reg === 2) found('far', SPOTS.far);
    for (const k of ['boathouse', 'orchard', 'cove']) { const p = S.spots[k]; if (p && reg === 2 && dist(P.x, P.z, p.x, p.z) < 9) found(k, SPOTS[k]); }
  }

  // ---------- the stall and the hikers ----------
  function stallOf() { return builds('stall').find((o) => o.done) || null; }
  function stock(k, n = 1) {
    const st = stallOf();
    if (!st) return { ok: false, why: 'No stall yet' };
    if (dist(P.x, P.z, st.x, st.z) > 3.2) return { ok: false, why: 'Walk to the stall first' };
    if (!have(k, n)) return { ok: false, why: 'Not enough in the pack' };
    if (!st.stock[k] && Object.keys(st.stock).length >= STALL_SLOTS) return { ok: false, why: 'The stall is full' };
    const room = STALL_EACH - (st.stock[k] || 0);
    const m = Math.min(n, room);
    if (m <= 0) return { ok: false, why: `Five ${item(k).n.toLowerCase()} is plenty` };
    take(k, m); st.stock[k] = (st.stock[k] || 0) + m;
    emit('world');
    return { ok: true, n: m };
  }
  function unstock(k) {
    const st = stallOf();
    if (!st || !st.stock[k]) return { ok: false };
    if (dist(P.x, P.z, st.x, st.z) > 3.2) return { ok: false, why: 'Walk to the stall first' };
    give(k, st.stock[k]); delete st.stock[k]; emit('world');
    return { ok: true };
  }
  function collectBox(o) {
    const cash = o.cash;
    S.money += cash; o.cash = 0;
    const notes = o.notes.splice(0);
    for (const [k, n] of Object.entries(o.gifts)) give(k, n);
    const gifts = Object.entries(o.gifts).map(([k, n]) => `${n} ${ITEMS[k].n.toLowerCase()}`);
    o.gifts = {};
    if (notes.length) { moodlet('note'); bump('social', Math.min(3, notes.length) * 6); }
    emit('toast', `💵 $${cash} from the honesty box` + (gifts.length ? `, and someone left ${gifts.join(', ')}` : ''));
    for (const n of notes.slice(0, 3)) emit('toast', `✉️ "${n}"`);
    emit('sfx', 'coins'); emit('world');
    return { cash, notes };
  }
  function appeal(st) {
    return 0.15 + (st.sign ? 0.12 : 0) + (st.flowers > 0 ? 0.1 : 0) + Math.min(4, Object.keys(st.stock).length) * 0.04;
  }
  function spawnHiker() {
    const dir = R() < 0.5 ? 1 : -1;
    const total = pathLen[pathLen.length - 1];
    const gen = (() => { const q = R(); return q < 0.08 ? 0 : q < 0.8 ? 0.6 + R() * 0.65 : 1.3 + R() * 0.7; })();
    const h = {
      hiker: true, id: 'h' + (++S.hikerSeq), name: HIKER_NAMES[Math.floor(R() * HIKER_NAMES.length)],
      s: dir > 0 ? 0 : total, dir, speed: HIKE * (0.8 + R() * 0.4), gen, hold: 0, wait: 0, shopped: false, chatted: false,
      look: { skin: SKIN[Math.floor(R() * SKIN.length)], hair: HAIR[Math.floor(R() * HAIR.length)], shirt: HIKER_COLS[Math.floor(R() * HIKER_COLS.length)], pack: HIKER_COLS[Math.floor(R() * HIKER_COLS.length)], hat: R() < 0.4, dog: R() < 0.15 },
      x: 0, z: 0, face: 0,
    };
    const p = pathAt(h.s); h.x = p.x; h.z = p.z;
    hikers.push(h);
  }
  function hikerTick(h, dt, hrs) {
    if (h.hold) { h.face = Math.atan2(P.x - h.x, P.z - h.z); h.holdT = (h.holdT || 0) + hrs; if (h.holdT > 0.6) { h.hold = 0; h.chatted = true; } return; }
    if (h.wait > 0) { h.wait -= hrs; if (h.wait <= 0) shopAt(h); return; }
    const st = stallOf();
    if (st && !h.shopped && Math.abs(h.s - st.s) < 0.6 && Object.keys(st.stock).length) {
      h.shopped = true;
      if (R() < Math.min(0.95, 0.4 + appeal(st))) { h.wait = 0.12 + R() * 0.15; h.face = Math.atan2(st.x - h.x, st.z - h.z); return; }
    }
    h.s += h.dir * h.speed * dt;
    const p = pathAt(h.s);
    // keep to the right, so two passing hikers do not walk through each other
    const off = 0.45 * h.dir;
    h.x = p.x + Math.cos(p.dir) * off; h.z = p.z - Math.sin(p.dir) * off;
    h.face = h.dir > 0 ? p.dir : p.dir + Math.PI;
  }
  function shopAt(h) {
    const st = stallOf();
    if (!st) return;
    const ks = Object.keys(st.stock);
    if (!ks.length) return;
    const n = R() < 0.35 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const ks2 = Object.keys(st.stock);
      if (!ks2.length) break;
      const wts = ks2.map((k) => valueOf(k) * (hasTag(k, 'cooked') || hasTag(k, 'crafted') ? 1.6 : 1));
      let roll = R() * wts.reduce((a, b) => a + b, 0), k = ks2[0];
      for (let j = 0; j < ks2.length; j++) { roll -= wts[j]; if (roll <= 0) { k = ks2[j]; break; } }
      st.stock[k]--; if (!st.stock[k]) delete st.stock[k];
      const paid = Math.max(0, Math.round(valueOf(k) * h.gen * (1 + appeal(st) * 0.4)));
      st.cash += paid; S.stats.sold++; S.stats.earned += paid;
    }
    if (R() < 0.18) st.notes.push(NOTES[Math.floor(R() * NOTES.length)]);
    if (R() < 0.05) { const g = ['jar', 'flour', 'feed', 'carrotSeed', 'tomatoSeed', 'apple'][Math.floor(R() * 6)]; st.gifts[g] = (st.gifts[g] || 0) + 1; }
    emit('sfx', 'coins-far'); emit('world');
  }

  // ---------- the laptop and the mailbox ----------
  function nearLaptop() {
    if (dist(P.x, P.z, S.signal.x + 1, S.signal.z + 1) < 3.4) return true;
    const d = doorPt();
    return has('loft') && dist(P.x, P.z, d.x, d.z) < 2.5;
  }
  function buy(k, qty = 1) {
    const s = SHOP_BY[k];
    if (!s) return { ok: false, why: 'Not in the shop' };
    if (!nearLaptop()) return { ok: false, why: 'No signal here: the laptop works up on the big rock' };
    if (s.tool && (S.tools[k] || S.orders.some((o) => o.k === k) || S.mail.some((o) => o.k === k))) return { ok: false, why: 'You have one coming or already' };
    if (s.decor && (S.decor[k] || S.orders.some((o) => o.k === k) || S.mail.some((o) => o.k === k))) return { ok: false, why: 'You have one' };
    if (s.decor && !has('cabin')) return { ok: false, why: 'Nowhere to put it until the cabin is up' };
    if (s.needs && !has(s.needs)) return { ok: false, why: `Needs a ${BUILDS[s.needs].n.toLowerCase()} first` };
    if (k === 'hen') { const room = builds('coop').filter((o) => o.done).length * 4 - hens() - S.orders.concat(S.mail).filter((o) => o.k === 'hen').reduce((a, o) => a + o.n, 0); if (room < qty) return { ok: false, why: 'The coop has room for four hens' }; }
    const cost = s.price * qty;
    if (S.money < cost) return { ok: false, why: `That is $${cost}; you have $${S.money}` };
    S.money -= cost;
    let at = S.t + DELIVERY_HOURS;
    const ah = ((at % 24) + 24) % 24;
    if (ah >= 20 || ah < 8) at = Math.floor(at / 24 + (ah >= 20 ? 1 : 0)) * 24 + 9;
    S.orders.push({ k, n: qty * (s.n10 || 1), at });
    emit('sfx', 'click');
    return { ok: true, at };
  }
  function openMail() {
    const got = [];
    for (const o of S.mail) {
      const s = SHOP_BY[o.k];
      if (s.tool) S.tools[o.k] = true;
      else if (s.decor) S.decor[o.k] = true;
      else if (o.k === 'hen') { let n = o.n; for (const c of builds('coop')) { const m = Math.min(n, 4 - c.hens); c.hens += m; n -= m; } }
      else give(o.k, o.n);
      got.push(`${s.i} ${s.n.replace(/ ×\d+/, '')}${o.n > 1 && !s.n10 ? ' ×' + o.n : ''}`);
    }
    S.mail = [];
    emit('toast', '📦 ' + got.join(', '));
    emit('sfx', 'parcel'); emit('world');
  }

  // ---------- the day ----------
  function dawn() {
    S.dawn = day();
    // what grew overnight
    for (const o of builds('bed')) {
      if (o.crop && !o.ready && o.watered) { o.grown++; if (o.grown >= CROPS[o.crop].days) o.ready = true; }
      o.watered = false;
    }
    for (const o of things) {
      if (o.k === 'wild' && !o.ready && --o.wait <= 0) { o.ready = true; o.wait = 0; }
      if (o.k === 'tree') {
        if (o.stump > 0 && --o.stump <= 0) { o.stump = 0; o.s = 0.6; }
        else if (!o.stump && o.s < 1) o.s = Math.min(1, o.s + 0.1);
        if (o.sp === 'apple' && !o.fruit && --o.wait <= 0) { o.fruit = 4 + Math.floor(R() * 3); o.wait = 0; }
      }
      if (o.k === 'pickup' && o.sp === 'mushroom' && ++o.age > 2) drop(o);
      if (o.k === 'build' && o.b === 'coop' && o.done) {
        const fed = Math.min(o.hens, o.feed);
        o.feed -= fed; o.eggs = Math.min(16, o.eggs + fed);
      }
      if (o.k === 'build' && o.b === 'stall' && o.flowers > 0) o.flowers--;
    }
    // the weather
    const q = R();
    S.weather = day() === 1 ? 'sun' : q < 0.2 ? 'rain' : q < 0.48 ? 'cloud' : 'sun';
    if (S.weather === 'rain') for (const o of builds('bed')) if (o.crop) o.watered = true;
    respawn(R);
    lakeDawn();
    emit('world'); emit('save');
  }
  function needsTick(h) {
    const asleep = !!S.sleeping;
    for (const n of NEEDS) bump(n, -(asleep ? NEED_INFO[n].asleep : NEED_INFO[n].awake) * h);
    const c = P.cur;
    if (c && c.phase === 'do' && c.rates) bumpAll(c.rates, h);
    if (S.needs.hunger <= 0) { bump('energy', -3 * h); moodlet('starving', 0.2); }
    if (S.needs.hygiene < 15) moodlet('stinky', 0.2);
    if (S.needs.social < 10) moodlet('lonely', 0.2);
    if (S.needs.comfort < 10) moodlet('sore', 0.2);
    if (S.weather === 'rain' && !asleep && !P.hidden) moodlet('rain', 0.2);
    for (const m of S.ml) m.h -= h;
    S.ml = S.ml.filter((m) => m.h > 0);
    // out on his feet: he sleeps where he stands
    if (S.needs.energy <= 0 && !asleep && !P.inBoat) {
      cancel(); clearQueue();
      emit('toast', '😴 Wes nodded off where he stood...');
      P.cur = { verb: 'sleep', id: null, passOut: true, phase: 'walk', t: 0 };
      startDo(P.cur);
      P.cur.dur = Math.max(4, WAKE_AT() - S.t);
    }
  }
  function goalsTick() {
    for (const g of GOALS) {
      if (S.goals.includes(g.k)) continue;
      if (g.test(api)) { S.goals.push(g.k); emit('toast', `✔️ ${g.n}`); emit('sfx', 'goal'); emit('save'); }
    }
  }
  let goalClock = 0;

  function step(dt) {
    lakeStep(dt);
    const warp = S.sleeping ? SLEEP_WARP : S.speed;
    const h = dt / SEC_PER_HOUR * warp;
    const before = S.t;
    S.t += h;
    if (Math.floor((before - 5) / 24) !== Math.floor((S.t - 5) / 24)) dawn();
    // orders arrive
    for (const o of S.orders.filter((q) => q.at <= S.t)) { S.mail.push(o); emit('toast', '📦 A parcel has come to the mailbox by the path'); emit('sfx', 'parcel'); emit('world'); }
    S.orders = S.orders.filter((q) => q.at > S.t);
    // Wes
    if (!P.cur && P.queue.length) begin(P.queue.shift());
    const c = P.cur;
    if (c) {
      if (c.phase === 'walk') { if (walkTick(dt * (S.sleeping ? 1 : S.speed))) startDo(c); }
      else {
        const V = VERBS[c.verb];
        c.t += h;
        if (V.tick) V.tick(c, h, dt, target(c));
        if (P.cur === c && c.t >= c.dur) endDo(c);
      }
    }
    needsTick(h);
    // the path
    const hh = hour();
    if (hh >= 7 && hh < 19 && !S.sleeping) {
      const rate = (S.weather === 'rain' ? 0.4 : S.weather === 'cloud' ? 0.8 : 1.15) * (day() % 7 === 6 || day() % 7 === 0 ? 1.5 : 1);
      S.hikerCD -= h * rate;
      if (S.hikerCD <= 0) { spawnHiker(); S.hikerCD = 0.4 + R() * 1.0; }
    }
    const total = pathLen[pathLen.length - 1];
    const hdt = dt * (S.sleeping ? 4 : S.speed);
    for (const hk of hikers) hikerTick(hk, hdt, h);
    for (let i = hikers.length - 1; i >= 0; i--) if (hikers[i].s < -1 || hikers[i].s > total + 1) hikers.splice(i, 1);
    goalClock += h;
    if (goalClock > 0.25) { goalClock = 0; discover(); goalsTick(); }
  }

  // ---------- new game, save and restore ----------
  function freshNeeds() { for (const n of NEEDS) S.needs[n] = 72; S.needs.energy = 85; S.needs.hunger = 70; }
  function newGame(seed) {
    Object.assign(S, {
      seed, t: START.hour, money: START.money, inv: { granola: 3 }, tools: {}, decor: {}, needs: {}, ml: [], weather: 'sun',
      stats: { fish: 0, cooked: 0, sold: 0, earned: 0, planted: 0, crafted: 0, island: 0, chats: 0, built: 0, tidied: 0, young: 0, friends: 0, freed: 0, salvaged: 0 },
      orders: [], mail: [], called: 0, petted: 0, dawn: 1, nextId: 1, goals: [], hikerSeq: 0, hikerCD: 0.3, sleeping: false, found: [], rummaged: 0,
    });
    freshNeeds();
    genTerrain(seed);
    genNature(seed);
    hikers.length = 0;
    Object.assign(P, { x: S.camp.x + 1, z: S.camp.z + 3.5, face: Math.PI, queue: [], cur: null, inBoat: false, hidden: false, pose: 'stand', moving: false, route: null, boat: 0, b: null });
    genLake(seed);
    row({}); helping = false;
    unstick();
    emit('world');
  }
  function serialize() {
    return {
      v: VERSION, S: JSON.parse(JSON.stringify({ ...S, ...Object.fromEntries(GEO.map((k) => [k, undefined])), trail: [] })),
      things: things.map((o) => ({ ...o })),
      P: { x: P.inBoat ? P.x : +P.x.toFixed(3), z: P.inBoat ? P.z : +P.z.toFixed(3), face: +P.face.toFixed(3), inBoat: P.inBoat, boat: P.boat || 0, b: P.b ? { ...P.b } : null },
    };
  }
  function restore(d) {
    if (!d || d.v !== VERSION || !d.S || !Array.isArray(d.things)) return false;
    genTerrain(d.S.seed);
    const keepGeo = Object.fromEntries(GEO.map((k) => [k, S[k]]));
    Object.assign(S, JSON.parse(JSON.stringify(d.S)), keepGeo, { sleeping: false });
    things = d.things.map((o) => ({ ...o }));
    byId = new Map(things.map((o) => [o.id, o]));
    softAt.clear();
    for (const o of things) if (!blocks(o)) softAt.add(softKey(Math.floor(o.x), Math.floor(o.z)));
    rebuildCells();
    hikers.length = 0;
    Object.assign(P, { x: d.P.x, z: d.P.z, face: d.P.face, inBoat: !!(d.P.inBoat && d.P.b), boat: d.P.boat || 0, b: d.P.b ? { ...d.P.b } : null, queue: [], cur: null, hidden: false, pose: d.P.inBoat ? 'row' : 'stand', moving: false, route: null });
    row({}); helping = false;
    for (const k of ['L', 'R']) Object.assign(oars[k], newOar());
    if (!P.inBoat) unstick();
    emit('world');
    return true;
  }

  // a short line of state, for a failing test
  function text() {
    return JSON.stringify({ day: day(), hour: +hour().toFixed(2), money: S.money, needs: Object.fromEntries(NEEDS.map((n) => [n, Math.round(S.needs[n])])), mood: Math.round(mood()), cur: P.cur && P.cur.verb, q: P.queue.map((j) => j.verb), built: builds().filter((o) => o.done).map((o) => o.b), inv: S.inv });
  }

  const api = {
    S, P, ground, solid, pathMask, keep, hc, vh, landDist, waterDist, region, hikers, VERBS, oars,
    get helping() { return helping; },
    row, help, ashore, landing, boatSpeed, pilot, boatRoute, nearHelp, holdWeight, sdAt, gradAt, unloadHold, discover,
    get things() { return things; },
    W, H, idx, inside, get, day, hour, heightAt, pathAt, pathS, pathDist, mood, moodWord, inspired, pace, have, give, take, needsFor, missing, packCount,
    builds, has, started, hens, fits, place, remove, canAfford, options, act, now, cancel, clearQueue, reel, steer, stock, unstock, collectBox, stallOf, appeal,
    buy, nearLaptop, openMail, dawn, step, newGame, serialize, restore, text, feetOK, boatOK, isHouse, doorPt, fishSpot, inPlot,
    seedDice: (n) => { dice = mulberry32(n); },
    spawnHiker,
  };
  return api;
}
