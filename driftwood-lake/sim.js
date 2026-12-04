/* Driftwood Lake: one person, a tent and a lake, with no page access, so the tests can live
   whole weeks of it in Node.

     const w = createDriftwood({ rnd, on })
       rnd   the dice for everything that happens (bites, hikers, weather); w.seedDice(n) swaps
             in a seeded one. The land itself comes from the seed alone (w.newGame(seed)).
       on    on(event, data):
               'sfx' name          a sound
               'toast' text        a short line for the player
               'panel' { k, id }   Wes has reached something with a menu (cook, craft, stall, laptop)
               'bite'              a fish is on: reel now
               'world'             things were added, removed or changed (the view rebuilds them)
               'save'              a good moment to save (w.serialize())

   The map is W x H cells of one unit. Water is ground 1; a dock's planks are ground 2 (you can
   stand on them); anything solid (a tree, a bush, a build) owns its cells in `solid`. Wes is
   the player; he does what is in his queue, one thing at a time, walking to each first, as a
   Sim does. Time is game hours: step(dt) takes real seconds, SEC_PER_HOUR of them to an hour,
   and runs SLEEP_WARP times faster while he sleeps. */

import {
  W, H, SEC_PER_HOUR, SLEEP_WARP, START, ITEMS, base, item, isFine, valueOf, hasTag, CROPS, WILD,
  RECIPES, CRAFTS, SHOP_BY, SEED_OF, DELIVERY_HOURS, BUILDS, HOUSE_PARTS, HOUSE_SLOTS, HOUSE_DOOR,
  NEEDS, NEED_INFO, MOODLETS, HIKER_NAMES, NOTES, CHATS, HIKER_COLS, SKIN, HAIR, GOALS,
} from './content.js';
import { mulberry32, streamFor, hash2, hashString } from '../lib/rng.js';
import { createPather } from '../lib/path.js';

// ---------- constants ----------
const WALK = 4.4, BOAT = 3.4, HIKE = 1.7;     // units per real second
const QUEUE_MAX = 5;
const REACH = 1.6;
const BITE_SECS = 1.7;                        // real seconds to reel in once a fish is on
const STALL_SLOTS = 6, STALL_EACH = 5;
const INSPIRED = 72;
const MAX = { stick: 12, pebble: 16, drift: 6 };
export const VERSION = 1;

export function createDriftwood({ rnd = Math.random, on = () => {} } = {}) {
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
  let things = [];
  let byId = new Map();
  const hikers = [];
  const S = {
    seed: 1, t: 6, money: START.money, inv: {}, tools: {}, decor: {}, needs: {}, ml: [], weather: 'sun',
    stats: { fish: 0, cooked: 0, sold: 0, earned: 0, planted: 0, crafted: 0, island: 0, chats: 0, built: 0 },
    orders: [], mail: [], called: 0, petted: 0, dawn: 0, nextId: 1, goals: [], speed: 1,
    lake: null, island: null, plot: null, camp: null, signal: null, pathPts: [], hikerSeq: 0, hikerCD: 0.3,
  };
  const P = { x: 0, z: 0, face: 0, queue: [], cur: null, inBoat: false, hidden: false, pose: 'stand', moving: false, route: null };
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
  function genTerrain(seed) {
    const r = streamFor(seed, 'land');
    const kl = hashString(seed + '|lake') & 0xffff, kh = hashString(seed + '|hills') & 0xffff;
    ground.fill(0); pathMask.fill(0); keep.fill(0);
    const lake = { x: 58 + r() * 8, z: 33 + r() * 4, r: 19 + r() * 3 };
    const ia = r() * Math.PI * 2;
    const island = { x: lake.x + Math.cos(ia) * lake.r * 0.36, z: lake.z + Math.sin(ia) * lake.r * 0.36, r: 3.6 };
    const camp = { x: 40 + Math.floor(r() * 4), z: 64 + Math.floor(r() * 3) };
    const plot = { x: camp.x - 17, z: camp.z - 15 };
    const signal = { x: 12 + Math.floor(r() * 5), z: 20 + Math.floor(r() * 6) };
    S.lake = lake; S.island = island; S.camp = camp; S.plot = plot; S.signal = signal;
    // the lake, with a ragged shore
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
      const cx = x + 0.5, cz = z + 0.5;
      const rr = lake.r * (0.82 + 0.36 * vnoise(cx, cz, 9, kl));
      if (dist(cx, cz, lake.x, lake.z) < rr) ground[idx(x, z)] = 1;
    }
    // the island, with open water round it
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
      const d = dist(x + 0.5, z + 0.5, island.x, island.z);
      const ir = island.r * (0.85 + 0.3 * vnoise(x, z, 3, kl + 9));
      if (d < ir) ground[idx(x, z)] = 0;
      else if (d < island.r + 2.6) ground[idx(x, z)] = 1;
    }
    // keep the plot, the camp and the edges dry
    const keepRect = (x0, z0, x1, z1) => { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (inside(x, z)) { keep[idx(x, z)] = 1; ground[idx(x, z)] = 0; } };
    keepRect(plot.x - 5, plot.z - 6, plot.x + 12, plot.z + 9);
    keepRect(camp.x - 4, camp.z - 4, camp.x + 4, camp.z + 4);
    keepRect(signal.x - 2, signal.z - 2, signal.x + 3, signal.z + 3);
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) if (x < 3 || z < 3 || x > W - 4 || z > H - 4) ground[idx(x, z)] = 0;
    // the dirt path, along the south, off the map at both ends
    const pts = [];
    let pz = 82 + r() * 4;
    for (let i = 0; i <= 10; i++) {
      const px = -6 + i * 10.8;
      pts.push({ x: px, z: pz });
      pz = Math.max(78, Math.min(88, pz + (r() - 0.5) * 5));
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
    if (o.k === 'tree' || o.k === 'rock' || o.k === 'tent' || o.k === 'mailbox' || o.k === 'signal') return true;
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
    for (const o of things) if (o.k === 'build' && o.b === 'dock' && o.done) for (const c of o.deck) ground[idx(c.x, c.z)] = 2;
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
    const ps = pathS(camp.x + 2, 80);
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
      const sp = ld < 5 && r() < 0.6 ? 'birch' : (f > 0.66 || x < 22) && r() < 0.75 ? 'pine' : 'oak';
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
    scatter(11, (x, z) => landDist[idx(x, z)] > 2 && spaced(x, z, 1) && fromCamp(x, z) > 6, (x, z) => ({ k: 'rock', x: x + 0.5, z: z + 0.5, left: 9, s: 0.8 + r() * 0.5 }));
    // bushes at the wood's edge
    const edge = (x, z) => { const f = forest(x, z); return f > 0.4 && f < 0.6 && spaced(x, z, 1) && pathDist(x, z) > 2; };
    const wild = (sp) => (x, z) => ({ k: 'wild', sp, x: x + 0.5, z: z + 0.5, ready: true, wait: 0 });
    scatter(14, edge, wild('blackberry'));
    scatter(8, edge, wild('raspberry'));
    scatter(7, edge, wild('hazel'));
    // garlic in the shade, mint and reeds at the water, flowers in clumps in the open
    scatter(14, (x, z) => nearTree(x, z, 2), wild('garlic'));
    scatter(10, (x, z) => landDist[idx(x, z)] <= 2.5 && landDist[idx(x, z)] >= 1, wild('mint'));
    scatter(16, (x, z) => landDist[idx(x, z)] <= 1.5, wild('reeds'));
    for (let c = 0; c < 6; c++) {
      let cx = 0, cz = 0, tries = 0;
      do { cx = 6 + Math.floor(r() * (W - 12)); cz = 8 + Math.floor(r() * (H - 16)); tries++; }
      while (tries < 200 && (!ok(cx, cz) || forest(cx, cz) > 0.45 || (c < 2 && fromCamp(cx, cz) > 16)));
      for (let i = 0; i < 6; i++) {
        const x = cx + Math.round((r() - 0.5) * 6), z = cz + Math.round((r() - 0.5) * 6);
        if (!ok(x, z)) continue;
        softAt.add(softKey(x, z)); add(wild('flower')(x, z));
      }
    }
    // the island: two old trees, a raspberry, orchids
    const isl = S.island;
    const onIsland = (x, z) => dist(x + 0.5, z + 0.5, isl.x, isl.z) < isl.r + 0.5;
    const islandCells = [];
    for (let z = Math.floor(isl.z - 5); z <= isl.z + 5; z++) for (let x = Math.floor(isl.x - 5); x <= isl.x + 5; x++) if (inside(x, z) && ground[idx(x, z)] === 0 && onIsland(x, z)) islandCells.push({ x, z });
    islandCells.sort((a, b) => landDist[idx(b.x, b.z)] - landDist[idx(a.x, a.z)] || r() - 0.5);
    const want = ['tree', 'tree', 'raspberry', 'orchid', 'orchid', 'orchid'];
    for (const c of islandCells) {
      if (!want.length) break;
      if (!ok(c.x, c.z) || !spaced(c.x, c.z, 1)) continue;
      const k = want.shift();
      const o = k === 'tree' ? { k: 'tree', sp: 'oak', x: c.x + 0.5, z: c.z + 0.5, stump: 0, fruit: 0, wait: 0, s: 1.3 } : wild(k)(c.x, c.z);
      if (!blocks(o)) softAt.add(softKey(c.x, c.z));
      add(o);
    }
    // lilies out on the water
    for (let i = 0, made = 0; i < 2000 && made < 12; i++) {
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
    const tryPut = (sp, cond, n) => {
      for (let i = 0, made = 0; i < 600 && made < n; i++) {
        const x = 3 + Math.floor(r() * (W - 6)), z = 3 + Math.floor(r() * (H - 6));
        if (!inside(x, z) || ground[idx(x, z)] !== 0 || solid[idx(x, z)] || pathMask[idx(x, z)] || keep[idx(x, z)]) continue;
        if (softAt.has(softKey(x, z)) || things.some((t) => !blocks(t) && Math.floor(t.x) === x && Math.floor(t.z) === z)) continue;
        if (!cond(x, z)) continue;
        add(sp === 'mushroom' ? { k: 'pickup', sp, x: x + 0.5, z: z + 0.5, age: 0 } : { k: 'pickup', sp, x: x + 0.3 + r() * 0.4, z: z + 0.3 + r() * 0.4, rot: r() * 6.28 });
        made++;
      }
    };
    const nearTree = (x, z, d) => trees.some((t) => Math.abs(t.x - x - 0.5) <= d && Math.abs(t.z - z - 0.5) <= d);
    const nearCamp = (x, z) => dist(x, z, S.camp.x, S.camp.z) < 22;
    tryPut('stick', (x, z) => nearTree(x, z, 1.5), Math.min(first ? MAX.stick : 5, MAX.stick - count('stick')));
    // a few sticks and pebbles near camp on the first morning, so the first campfire is quick
    if (first) {
      tryPut('stick', (x, z) => nearCamp(x, z), 4);
      tryPut('pebble', (x, z) => nearCamp(x, z), 6);
    }
    tryPut('pebble', (x, z) => landDist[idx(x, z)] < 6 || r() < 0.2, Math.min(first ? MAX.pebble - 6 : 6, MAX.pebble - count('pebble')));
    tryPut('drift', (x, z) => landDist[idx(x, z)] <= 1.5 && dist(x, z, S.island.x, S.island.z) > S.island.r + 1, Math.min(first ? MAX.drift : 4, MAX.drift - count('drift')));
    const shrooms = (first ? 4 : 2) + (S.weather === 'rain' ? 3 : 0);
    tryPut('mushroom', (x, z) => nearTree(x, z, 1.5) && landDist[idx(x, z)] > 3, shrooms);
  }

  // ---------- pathing ----------
  const feetOK = (c) => (ground[c] === 0 || ground[c] === 2) && !solid[c] && (c % W) > 0 && (c % W) < W - 1 && c >= W && c < W * (H - 1);
  const boatOK = (c) => ground[c] === 1;
  const feet = createPather(W, H, { walkable: feetOK, cost: (c) => (pathMask[c] ? 0.75 : 1) });
  const rowing = createPather(W, H, { walkable: boatOK });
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
  // water cells next to land, nearest a land point (for landing a boat)
  function landingGoals(x, z) {
    const cands = [];
    for (let dz = -6; dz <= 6; dz++) for (let dx = -6; dx <= 6; dx++) {
      const cx = Math.floor(x) + dx, cz = Math.floor(z) + dz;
      if (!inside(cx, cz) || ground[idx(cx, cz)] !== 1) continue;
      let land = null;
      for (const [ex, ez] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inside(cx + ex, cz + ez) && feetOK(idx(cx + ex, cz + ez))) land = { x: cx + ex, z: cz + ez };
      if (land) cands.push({ c: idx(cx, cz), d: dist(cx + 0.5, cz + 0.5, x, z), land });
    }
    cands.sort((a, b) => a.d - b.d);
    return cands.slice(0, 6);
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
    if (o.b === 'dock') { for (const c of o.deck) ground[idx(c.x, c.z)] = 2; }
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
    if (P.inBoat) return dist(P.x, P.z, S.island.x, S.island.z) < S.island.r + 6 ? 'island' : 'boat';
    return ground[cellAt(P.x, P.z)] === 2 ? 'dock' : 'shore';
  };
  const FISH = {
    shore: { perch: 45, roach: 45, trout: 10 },
    dock: { perch: 30, roach: 20, trout: 35, pike: 15 },
    boat: { perch: 20, roach: 10, trout: 35, pike: 30, carp: 5 },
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
      label: (o) => ({ stick: 'Pick up sticks', pebble: 'Pick up stones', drift: 'Take the driftwood', mushroom: 'Pick chanterelles' }[o.sp]),
      dur: () => 0.1,
      done(c, o) {
        const g = { stick: ['stick', rint(2, 3)], pebble: ['stone', rint(1, 2)], drift: ['wood', rint(1, 2)], mushroom: ['mushroom', rint(1, 2)] }[o.sp];
        give(g[0], g[1]); drop(o);
        emit('toast', `${ITEMS[g[0]].i} +${g[1]} ${ITEMS[g[0]].n.toLowerCase()}`);
        emit('sfx', 'pick'); emit('world');
      },
    },
    chop: {
      label: 'Chop for wood',
      can: (o) => (!S.tools.axe ? 'Needs an axe (order one on the laptop)' : o.stump ? 'Just a stump' : o.sp === 'apple' ? 'You would rather keep the apple tree' : dist(o.x, o.z, S.island.x, S.island.z) < S.island.r + 1 ? 'Leave the old island trees be' : ''),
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
      label: 'Swim and wash', reach: 'shore', dur: () => 0.5, rates: { hygiene: 110, fun: 18, energy: -8, comfort: -4 },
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
      label: (o) => (o.k === 'signal' ? 'Sit and take in the view' : o.b === 'hammock' ? 'Swing in the hammock' : o.b === 'campfire' ? 'Warm up by the fire' : 'Sit a while'),
      dur: () => 1, rates: { comfort: 24, fun: 5 },
      start(c, o) { P.pose = 'sit'; if (o.b === 'campfire' && (hour() >= 18 || hour() < 6)) c.rates = { comfort: 26, fun: 10 }; },
      done(c, o) { if (o.k === 'signal' || nearLake(o.x, o.z)) moodlet('lovelyView'); },
    },
    play: {
      label: 'Play the ukulele', reach: 'here',
      dur: () => 1, rates: { fun: 24, social: 2, energy: -2 },
      start() { P.pose = 'play'; },
      done() { moodlet('music'); },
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
      label: (o, a) => `Make a ${ITEMS[a].n.toLowerCase()}`,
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
      label: 'Row out on the lake', can: (o) => (o.done ? '' : 'Not built yet'), reach: 'boatyard', dur: () => 0.05,
      done(c, o) {
        P.inBoat = true; P.x = o.x; P.z = o.z; P.boat = o.id; P.pose = 'row';
        emit('sfx', 'splash');
      },
    },
    land: {
      label: 'Row ashore here', reach: 'landing', dur: () => 0.05,
      done(c) {
        const boat = get(P.boat);
        if (boat) { boat.x = P.x; boat.z = P.z; }
        P.inBoat = false; P.x = c.land.x + 0.5; P.z = c.land.z + 0.5; P.pose = 'stand';
        if (dist(P.x, P.z, S.island.x, S.island.z) < S.island.r + 1.5 && !S.stats.island) { S.stats.island = 1; emit('toast', '🏝️ The island! Orchids, old trees, and golden carp in the water round it.'); }
        emit('world');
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
    const o = id == null ? null : typeof id === 'object' ? id : (get(id) || hikers.find((h) => h.id === id) || null);
    if (id != null && !o && !extra.x) return { ok: false, why: 'It is gone' };
    const why = V.can ? V.can(o, arg) : '';
    if (why) { emit('toast', why); emit('sfx', 'none'); return { ok: false, why }; }
    if (P.queue.length >= QUEUE_MAX) return { ok: false, why: 'The queue is full' };
    const job = { verb, id: o ? o.id : null, hiker: !!(o && o.hiker), arg, ...extra };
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
  const target = (c) => (c.id == null ? null : c.hiker ? hikers.find((h) => h.id === c.id) || null : get(c.id));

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
    // where to go
    let goals = [], boat = P.inBoat;
    const here = cellAt(P.x, P.z);
    const reachable = (boat ? rowing : feet).flood([here]);
    if (reach === 'here') goals = null;
    else if (reach === 'point') goals = P.inBoat ? [cellAt(job.x, job.z)].filter(boatOK) : [cellAt(job.x, job.z)].filter(feetOK);
    else if (reach === 'shore') {
      if (P.inBoat) goals = null; else goals = o ? goalsNear(...rectOf(o), REACH, false) : shoreGoals(job.x, job.z, reachable);
    } else if (reach === 'landing') {
      if (!P.inBoat) { P.cur = null; return; }
      const cands = landingGoals(job.x, job.z);
      if (!cands.length) { emit('toast', 'Nowhere to land there'); P.cur = null; return; }
      c.landings = cands; goals = cands.map((q) => q.c);
    } else if (reach === 'dockEnd') {
      const e = o.deck[o.deck.length - 1];
      goals = [idx(e.x, e.z)];
    } else if (reach === 'boatyard') {
      // the boat (or its site) is on the water: stand on the dock beside it, or by it on the shore
      goals = goalsNear(o.x - 0.5, o.z - 0.5, o.x + 0.5, o.z + 0.5, 1.6, false);
      if (P.inBoat && P.boat === o.id) goals = null;
    } else if (reach === 'door') {
      const d = doorPt(); goals = goalsNear(d.x - 0.5, d.z, d.x + 0.5, d.z + 0.6, 1.2, false);
    } else if (reach === 'hiker') {
      goals = goalsNear(o.x - 0.4, o.z - 0.4, o.x + 0.4, o.z + 0.4, 1.8, false);
      o.hold = 1;
    } else {
      const big = o && o.k === 'wild' && WILD[o.sp].water;
      goals = goalsNear(...rectOf(o), big ? 2.2 : REACH, big || P.inBoat);
      if (P.inBoat && !big) { emit('toast', 'Row ashore first'); P.cur = null; return; }
    }
    if (goals) goals = goals.filter((g) => reachable[g] || g === here);
    if (goals && !goals.length) { emit('toast', 'Wes cannot get there'); emit('sfx', 'none'); P.cur = null; if (o && o.hiker) o.hold = 0; return; }
    if (goals) {
      if (goals.includes(here) && reach !== 'point') { P.route = []; if (c.landings) c.land = (c.landings.find((q) => q.c === here) || c.landings[0]).land; }
      else {
        const pr = boat ? rowing : feet;
        const route = pr.find(Math.floor(P.x), Math.floor(P.z), goals, { minCost: boat ? 1 : 0.75, maxSteps: 20000 });
        if (!route) { emit('toast', 'Wes cannot find a way there'); emit('sfx', 'none'); P.cur = null; if (o && o.hiker) o.hold = 0; return; }
        P.route = route.slice(1).map((i) => ({ x: (i % W) + 0.5, z: Math.floor(i / W) + 0.5 }));
        if (reach === 'point' && P.route.length) { const last = P.route[P.route.length - 1]; last.x = Math.max(Math.floor(last.x), Math.min(Math.floor(last.x) + 0.99, job.x)); last.z = Math.max(Math.floor(last.z), Math.min(Math.floor(last.z) + 0.99, job.z)); }
        if (c.landings) { const end = route[route.length - 1]; c.land = (c.landings.find((q) => q.c === end) || c.landings[0]).land; }
      }
    } else P.route = [];
    if (c.landings && !c.land) c.land = c.landings[0].land;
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
    let left = dt * (P.inBoat ? BOAT : WALK) * (0.85 + 0.3 * mood() / 100) * (S.needs.energy < 12 ? 0.7 : 1);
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
  // WASD and the stick: move Wes directly, dropping any walk in progress
  function steer(dx, dz, dt) {
    if (!dx && !dz) { P.moving = false; return; }
    if (P.cur && P.cur.phase === 'walk') { cancel(); clearQueue(); }
    if (P.cur && P.cur.phase === 'do') { if (P.cur.verb === 'sleep') return; cancel(); }
    const L = Math.hypot(dx, dz);
    const sp = (P.inBoat ? BOAT : WALK) * (0.85 + 0.3 * mood() / 100) * dt;
    const nx = P.x + dx / L * sp, nz = P.z + dz / L * sp;
    const ok = (x, z) => { const ix = Math.floor(x), iz = Math.floor(z); if (!inside(ix, iz)) return false; const c = idx(ix, iz); return P.inBoat ? boatOK(c) : feetOK(c); };
    const r = 0.25;
    const okR = (x, z) => ok(x + r, z + r) && ok(x - r, z + r) && ok(x + r, z - r) && ok(x - r, z - r);
    if (okR(nx, nz)) { P.x = nx; P.z = nz; }
    else if (okR(nx, P.z)) P.x = nx;
    else if (okR(P.x, nz)) P.z = nz;
    P.face = Math.atan2(dx, dz);
    P.moving = true;
    if (!P.inBoat) P.pose = 'stand';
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
    if (goalClock > 0.25) { goalClock = 0; goalsTick(); }
  }

  // ---------- new game, save and restore ----------
  function freshNeeds() { for (const n of NEEDS) S.needs[n] = 72; S.needs.energy = 85; S.needs.hunger = 70; }
  function newGame(seed) {
    Object.assign(S, {
      seed, t: START.hour, money: START.money, inv: { granola: 3 }, tools: {}, decor: {}, needs: {}, ml: [], weather: 'sun',
      stats: { fish: 0, cooked: 0, sold: 0, earned: 0, planted: 0, crafted: 0, island: 0, chats: 0, built: 0 },
      orders: [], mail: [], called: 0, petted: 0, dawn: 1, nextId: 1, goals: [], hikerSeq: 0, hikerCD: 0.3, sleeping: false,
    });
    freshNeeds();
    genTerrain(seed);
    genNature(seed);
    hikers.length = 0;
    Object.assign(P, { x: S.camp.x + 1, z: S.camp.z + 3.5, face: Math.PI, queue: [], cur: null, inBoat: false, hidden: false, pose: 'stand', moving: false, route: null, boat: 0 });
    unstick();
    emit('world');
  }
  function serialize() {
    return {
      v: VERSION, S: JSON.parse(JSON.stringify({ ...S, lake: undefined, island: undefined, plot: undefined, camp: undefined, signal: undefined, pathPts: undefined })),
      things: things.map((o) => ({ ...o })),
      P: { x: +P.x.toFixed(3), z: +P.z.toFixed(3), face: +P.face.toFixed(3), inBoat: P.inBoat, boat: P.boat || 0 },
    };
  }
  function restore(d) {
    if (!d || d.v !== VERSION || !d.S || !Array.isArray(d.things)) return false;
    genTerrain(d.S.seed);
    const keepGeo = { lake: S.lake, island: S.island, plot: S.plot, camp: S.camp, signal: S.signal, pathPts: S.pathPts };
    Object.assign(S, JSON.parse(JSON.stringify(d.S)), keepGeo, { sleeping: false });
    things = d.things.map((o) => ({ ...o }));
    byId = new Map(things.map((o) => [o.id, o]));
    softAt.clear();
    for (const o of things) if (!blocks(o)) softAt.add(softKey(Math.floor(o.x), Math.floor(o.z)));
    rebuildCells();
    hikers.length = 0;
    Object.assign(P, { x: d.P.x, z: d.P.z, face: d.P.face, inBoat: !!d.P.inBoat, boat: d.P.boat || 0, queue: [], cur: null, hidden: false, pose: d.P.inBoat ? 'row' : 'stand', moving: false, route: null });
    if (!P.inBoat) unstick();
    emit('world');
    return true;
  }

  // a short line of state, for a failing test
  function text() {
    return JSON.stringify({ day: day(), hour: +hour().toFixed(2), money: S.money, needs: Object.fromEntries(NEEDS.map((n) => [n, Math.round(S.needs[n])])), mood: Math.round(mood()), cur: P.cur && P.cur.verb, q: P.queue.map((j) => j.verb), built: builds().filter((o) => o.done).map((o) => o.b), inv: S.inv });
  }

  const api = {
    S, P, ground, solid, pathMask, keep, hc, vh, landDist, waterDist, hikers, VERBS,
    get things() { return things; },
    W, H, idx, inside, get, day, hour, heightAt, pathAt, pathS, pathDist, mood, moodWord, inspired, pace, have, give, take, needsFor, missing, packCount,
    builds, has, started, hens, fits, place, remove, canAfford, options, act, now, cancel, clearQueue, reel, steer, stock, unstock, collectBox, stallOf, appeal,
    buy, nearLaptop, openMail, dawn, step, newGame, serialize, restore, text, feetOK, boatOK, isHouse, doorPt, fishSpot, inPlot,
    seedDice: (n) => { dice = mulberry32(n); },
    spawnHiker,
  };
  return api;
}
