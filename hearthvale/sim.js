/* Hearthvale: the village on the lake, with no page access, so the tests can run whole weeks of
   it in Node. The map is world.js's â€” a lake that cuts the land in two, with two islands â€” and
   the gameplay is the old Hearthvale's: mark out rooms round the lake, and the villagers carry the
   logs and stone over, walking the shores and rowing the open water, to raise them.

     const w = createHearthvale({ saved, rnd, on })
       saved  a save from w.serialize() to open (the view keeps it as hearthvale-save-v2);
              without one the sim starts a fresh village on seed 1 â€” call w.newGame(seed) for
              any other place, because a seed is a place: the land comes from world.js, and
              the save stores only what changes.
       rnd    the dice for the villagers' choices; w.seedDice(n) swaps in a seeded one.
       on     on(event, data):
                'sfx' name        a sound
                'toast' text      a short line for the player
                'notice' [lines]  the evening notice: what the village is short of
                'layout'          rooms, walls or deco changed (the view rebuilds)
                'nature'          a tree, sapling or rock changed
                'save'            a good moment to save (w.serialize())

   Rooms, plots and walls run on the build grid, GW x GH cells of CELL units, exactly as
   Hearthvale's did. Walking and rowing run on the fine grid the land itself is made of
   (world.js's FW x FH cells of one unit) â€” the woods were drawn trunk by trunk, and people
   walk between them. A fine cell is walked when it is land and clear, and rowed when it is
   water: a route may cross the lake at ROW_SPEED against WALK_SPEED, so a doorway on the far
   shore is reachable with no bridge at all. People are placed by you, one to a free bed.
   Time is whatever step(dt) is given: dt in real seconds, SEC_PER_HOUR of them to a village
   hour. Nobody is walked about â€” there is no walking stick â€” and the villagers row
   themselves: a person on a water leg is afloat, and the view draws a skiff under them. */

import {
  CELL, GW, GH, DOOR_W, DIRS, GOODS, GOOD_KEYS, FOODS, ROOMS, PLOTS, PLOT_MIN, SINGLES, FURN,
  FURN_KEYS, COMFORT_EACH, JOBS, JOB_KEYS, HAIR, SKIN, HAIRDOS, NAMES, FIXSIZE, FLAT,
  footprint, toWorld, turnSide, frontDoor, edgeKey, edgeCells, specOf,
} from './pieces.js';
import { createWorld, FW, FH } from './world.js';
import { mulberry32, streamFor, hash2 } from '../lib/rng.js';

// ---------- constants ----------
export const SEC_PER_HOUR = 30;          // real seconds in a village hour: a day is about nine minutes
export const NIGHT_SPEED = 8;            // the small hours go this much faster once everyone is abed
export const WAKE = 6, WORK = 7.5, LUNCH = 12, BACK = 13, BUILD_END = 14, SUPPER = 18, BED = 22;
const WALK_SPEED = 4.4, PATH_SPEED = 5.6, ROW_SPEED = 6;   // units a real second, afoot and afloat
const WALK_COST = 1 / WALK_SPEED, ROW_COST = 1 / ROW_SPEED, PATH_COST = 1 / PATH_SPEED;   // a fine cell
const CARRY = 6;                         // what anyone carries at once
const CART_STORE = 50;                   // what the cart holds of each good before there is a barn
const START_STOCK = { logs: 34, stone: 14, grain: 30 };
const SAPLING_HOURS = 48, STUMP_HOURS = 96;
const TREE_REACH = 36, ROCK_REACH = 44, PLANT_REACH = 20;   // fine units
// Hearthvale's forester held off while the wood around the lodge held 14 trees in an 11x11
// box of build cells (about 12%). This box is 41x41 fine cells, so the same reading of
// "not into thick woods" is that share of the box here.
const PLANT_TARGET = Math.round((14 / 121) * (PLANT_REACH * 2 + 1) ** 2);   // 195
const MINER_STINT = 2;                   // what a miner takes from a rock of eight each stint
const DEEP_WATER = 7;                    // water this far from any bank is the fisher's best water
const HUNGRY_AFTER = 20;                 // hours without a meal before anyone is hungry (supper to lunch is 18)
const TIDY_DECAY = 22;                   // a home's tidiness lost a day
const CHAT_RANGE = 2.2;

export const N = { NONE: 0, TREE: 1, SAPLING: 2, STUMP: 3, ROCK: 4 };

export function createHearthvale({ saved = null, rnd = Math.random, on = () => {} } = {}) {
  let dice = rnd;
  const emit = (e, d) => { try { on(e, d); } catch (err) { /* the page's problem, not the sim's */ } };

  // ---------- state ----------
  const GREEN = { x: 0, z: 0 };                 // the cart's build cell, from world.js
  const nature = new Uint8Array(FW * FH);       // N.* per fine cell
  const hp = new Float32Array(FW * FH);         // a stump's hours rotting, a sapling's hours growing
  const occ = new Int32Array(GW * GH);          // id of the piece on a build cell (0: none)
  const marks = new Set();                      // fine cells of trees and rocks marked for clearing
  const edges = new Map();                      // edgeKey -> 'arch' | 'window'
  const trees = [], rocks = [];                 // what stands: world's woods and boulders, less what is gone
  const atTree = new Map(), atRock = new Map(); // fine cell index -> what stands there
  const P = [];                                 // every piece: rooms, plots, singles, the cart
  const V = [];                                 // the villagers
  const S = {
    seed: 1, day: 1, hour: 8, stock: {}, nextId: 1,
    layoutV: 0, natureV: 0, warp: 1, notice: null, lastNotice: 0, lost: 0, lostWhy: [], fullWarned: 0,
  };
  let world = null;
  let byId = new Map(), houseOf = new Map(), dirty = true;

  // fine grid: the land itself, one unit to a cell
  const fin = (x, z) => x >= 0 && z >= 0 && x < FW && z < FH;
  const fi = (x, z) => z * FW + x;
  const fcellOf = (wx, wz) => ({ x: Math.floor(wx), z: Math.floor(wz) });
  const fcentre = (x, z) => ({ x: x + 0.5, z: z + 0.5 });
  // build grid: rooms and walls
  const idx = (x, z) => z * GW + x;
  const inside = (x, z) => x >= 0 && z >= 0 && x < GW && z < GH;
  const cellOf = (wx, wz) => ({ x: Math.floor(wx / CELL), z: Math.floor(wz / CELL) });
  const centre = (x, z) => ({ x: (x + 0.5) * CELL, z: (z + 0.5) * CELL });
  const cellFines = (bx, bz) => {
    const out = [];
    for (let dz = 0; dz < 4; dz++) for (let dx = 0; dx < 4; dx++) out.push(fi(bx * 4 + dx, bz * 4 + dz));
    return out;
  };
  const piece = (id) => byId.get(id) || null;
  const pieceAt = (x, z) => (inside(x, z) && occ[idx(x, z)] ? piece(occ[idx(x, z)]) : null);
  const pieceFine = (fx, fz) => pieceAt(fx >> 2, fz >> 2);
  const isRoom = (p) => !!(p && ROOMS[p.t]);
  const roomAt = (x, z) => { const p = pieceAt(x, z); return isRoom(p) && p.built ? p : null; };
  const anyRoomAt = (x, z) => { const p = pieceAt(x, z); return isRoom(p) ? p : null; };
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

  // ---------- the woods and the boulders ----------
  // World.js laid them on fine cells, one thing to a cell; the sim keeps what still stands.
  // A tree or rock blocks its own fine cell to walking, and a build cell takes a room only
  // when none of its sixteen fine cells holds one â€” mark it with Remove and the woodcutter
  // or miner clears it, one trunk or two stone to a stint.
  function addTree(t) {
    t.f = fi(Math.floor(t.x), Math.floor(t.z));
    trees.push(t);
    const list = atTree.get(t.f) || [];
    if (!list.length) atTree.set(t.f, list);
    list.push(t);
    nature[t.f] = N.TREE;
  }
  function addRock(r) {
    r.f = fi(Math.floor(r.x), Math.floor(r.z));
    rocks.push(r);
    const list = atRock.get(r.f) || [];
    if (!list.length) atRock.set(r.f, list);
    list.push(r);
    if (nature[r.f] === N.NONE) nature[r.f] = N.ROCK;
  }
  // The villagers cleared the green: no trees or rocks by the cart, so the village can start.
  function clearGreen() {
    for (let bz = GREEN.z - 1; bz <= GREEN.z + 1; bz++) for (let bx = GREEN.x - 1; bx <= GREEN.x + 1; bx++) {
      if (!inside(bx, bz)) continue;
      for (const i of cellFines(bx, bz)) {
        for (const t of atTree.get(i) || []) trees.splice(trees.indexOf(t), 1);
        atTree.delete(i);
        for (const r of atRock.get(i) || []) rocks.splice(rocks.indexOf(r), 1);
        atRock.delete(i);
        if (nature[i] === N.TREE || nature[i] === N.ROCK) { nature[i] = N.NONE; hp[i] = 0; }
      }
    }
  }
  const nearestOf = (list, at) => list.reduce((b, q) => (dist(q, at) < dist(b, at) ? q : b), list[0]);

  // ---------- stock ----------
  // Storage is per good: the cart holds CART_STORE of each, every barn ROOMS.barn.store more,
  // so a busy miner can fill the stone and still leave room for the grain.
  const stockTotal = () => GOOD_KEYS.reduce((n, g) => n + (S.stock[g] || 0), 0);
  // the green is itself a store (the old cart's place and cap, with no wagon drawn): goods
  // are fetched from and delivered to the clearing until barns take the load
  const greenStore = () => ({ t: 'green', x: GREEN.x, z: GREEN.z, built: true });
  const stores = () => P.filter((p) => p.built && (p.t === 'cart' || p.t === 'barn')).concat([greenStore()]);
  const capacity = () => stores().reduce((n, p) => n + (p.t === 'barn' ? ROOMS.barn.store : CART_STORE), 0);
  const roomFor = (g) => Math.max(0, capacity() - (S.stock[g] || 0));
  const has = (cost) => Object.entries(cost || {}).every(([g, n]) => (S.stock[g] || 0) >= n);
  function take(cost) { for (const [g, n] of Object.entries(cost || {})) S.stock[g] = (S.stock[g] || 0) - n; }
  function give(goods) {
    const left = {};
    for (const [g, n] of Object.entries(goods || {})) {
      const put = Math.min(n, roomFor(g));
      if (put > 0) S.stock[g] = (S.stock[g] || 0) + put;
      if (n - put > 0) left[g] = n - put;
    }
    return left;
  }
  const sum = (o) => Object.values(o || {}).reduce((a, b) => a + b, 0);
  // where you stand to put things in a store: on the green, in front of the cart (if an old
  // save still has one), or inside a barn's door
  function storePoint(p) {
    if (p.t === 'green') return centre(p.x, p.z);
    if (p.t === 'cart') return { x: (p.x + 0.5) * CELL, z: (p.z + 1.35) * CELL };
    const d = frontDoor(p.t, p.x, p.z, p.r);
    return centre(d.x, d.z);
  }
  function nearestStore(from) {
    let best = null, bd = Infinity;
    for (const s of stores()) { const pt = storePoint(s); const d = dist(from, pt); if (d < bd) { bd = d; best = pt; } }
    return best;
  }

  // ---------- pieces, the occupancy grid and households ----------
  function reindex() {
    byId = new Map(P.map((p) => [p.id, p]));
    occ.fill(0);
    for (const p of P) for (const c of cellsOf(p)) if (inside(c.x, c.z)) occ[idx(c.x, c.z)] = p.id;
    // households: home rooms joined by arches
    houseOf = new Map();
    let hid = 0;
    for (const p of P) {
      if (!isRoom(p) || ROOMS[p.t].kind !== 'home' || houseOf.has(p.id)) continue;
      hid++;
      const q = [p];
      houseOf.set(p.id, hid);
      while (q.length) {
        const a = q.pop();
        for (const c of cellsOf(a)) for (let s = 0; s < 4; s++) {
          const nx = c.x + DIRS[s][0], nz = c.z + DIRS[s][1];
          const b = anyRoomAt(nx, nz);
          if (!b || b === a || houseOf.has(b.id) || ROOMS[b.t].kind !== 'home') continue;
          if (edges.get(edgeKey(c.x, c.z, s)) !== 'arch') continue;
          houseOf.set(b.id, hid); q.push(b);
        }
      }
    }
    dirty = true;
  }
  function cellsOf(p) {
    if (ROOMS[p.t]) return footprint(p.t, p.x, p.z, p.r);
    if (PLOTS[p.t]) { const out = []; for (let dz = 0; dz < p.h; dz++) for (let dx = 0; dx < p.w; dx++) out.push({ x: p.x + dx, z: p.z + dz }); return out; }
    return [{ x: p.x, z: p.z }];
  }
  const household = (p) => (p ? houseOf.get(p.id) || 0 : 0);
  const homeRooms = (hid) => (hid ? P.filter((q) => houseOf.get(q.id) === hid) : []);

  // ---------- walking, rowing and walls ----------
  // A fine cell is walked when it is land, clear of trees and rocks, and not under something
  // solid; it is rowed when it is water. A bridge lies on the water and is walked dry-shod.
  function walkable(fx, fz) {
    if (!fin(fx, fz)) return false;
    const i = fi(fx, fz), p = pieceFine(fx, fz);
    if (p && p.t === 'bridge') return true;
    if (world.landFine[i] !== 1) return false;
    if (nature[i] === N.TREE || nature[i] === N.ROCK) return false;
    if (!p) return true;
    if (p.t === 'cart') return false;
    if (p.t === 'well') return !p.built;
    const s = SINGLES[p.t];
    if (s && s.blocks) return false;
    return true;
  }
  const rowable = (fx, fz) => {
    if (!fin(fx, fz) || world.landFine[fi(fx, fz)] === 1) return false;
    const p = pieceFine(fx, fz);
    return !(p && p.t === 'bridge');
  };
  const passable = (fx, fz) => walkable(fx, fz) || rowable(fx, fz);
  // how the cell under a point is crossed: walked (on the land or a bridge) or rowed
  const legMode = (fx, fz) => (walkable(fx, fz) ? 'walk' : rowable(fx, fz) ? 'row' : null);
  const onPath = (fx, fz) => { const p = pieceFine(fx, fz); return !!(p && (p.t === 'path' || p.t === 'bridge')); };
  // a wall stands on an edge when a built room is on one side and not the same room on the other
  function wallOn(x, z, side) {
    const a = roomAt(x, z), b = roomAt(x + DIRS[side][0], z + DIRS[side][1]);
    return !!(a || b) && a !== b;
  }
  function edgeOpen(x, z, side) {
    if (!wallOn(x, z, side)) return true;
    return edges.get(edgeKey(x, z, side)) === 'arch';
  }
  // Can a walker pass between two fine cells? Only a wall on the build-cell edge between
  // them says no, and then only when no arch opens it.
  function fineOpen(fx, fz, nfx, nfz) {
    const bx = fx >> 2, bz = fz >> 2, nx = nfx >> 2, nz = nfz >> 2;
    if (bx === nx && bz === nz) return true;
    const side = nx > bx ? 1 : nx < bx ? 3 : nz > bz ? 2 : 0;
    return edgeOpen(bx, bz, side);
  }
  // Which fine cells can be reached from the cart, cached until the layout or the woods
  // change. Water counts: the reach test rows, so a doorway on the far shore is reachable
  // with no bridge at all.
  let reachKey = '', reachGrid = null;
  function reach() {
    const key = S.layoutV + ':' + S.natureV;
    if (reachKey === key && reachGrid) return reachGrid;
    reachKey = key;
    reachGrid = new Uint8Array(FW * FH);
    const cart = P.find((p) => p.t === 'cart');
    const start = cart ? fcellOf(storePoint(cart).x, storePoint(cart).z) : fcellOf(centre(GREEN.x, GREEN.z).x, centre(GREEN.x, GREEN.z).z);
    const q = [start];
    if (fin(start.x, start.z)) reachGrid[fi(start.x, start.z)] = 1;
    while (q.length) {
      const c = q.pop();
      for (let s = 0; s < 4; s++) {
        const nx = c.x + DIRS[s][0], nz = c.z + DIRS[s][1];
        if (!fin(nx, nz) || reachGrid[fi(nx, nz)] || !passable(nx, nz) || nature[fi(nx, nz)] === N.SAPLING || !fineOpen(c.x, c.z, nx, nz)) continue;
        reachGrid[fi(nx, nz)] = 1; q.push({ x: nx, z: nz });
      }
    }
    return reachGrid;
  }
  // The fine cells reachable from the cart if `solid` cells (a set of indices) were blocked
  // too: a tree about to be planted, or the room about to be built (its own floor walled).
  function floodWithout(solid) {
    const g = new Uint8Array(FW * FH);
    const cart = P.find((p) => p.t === 'cart');
    const start = cart ? fcellOf(storePoint(cart).x, storePoint(cart).z) : fcellOf(centre(GREEN.x, GREEN.z).x, centre(GREEN.x, GREEN.z).z);
    if (!fin(start.x, start.z)) return { g, n: 0 };
    const q = [start]; g[fi(start.x, start.z)] = 1;
    let n = 1;
    while (q.length) {
      const c = q.pop();
      for (let s = 0; s < 4; s++) {
        const nx = c.x + DIRS[s][0], nz = c.z + DIRS[s][1];
        if (!fin(nx, nz) || g[fi(nx, nz)] || solid.has(fi(nx, nz)) || !passable(nx, nz) || nature[fi(nx, nz)] === N.SAPLING || !fineOpen(c.x, c.z, nx, nz)) continue;
        g[fi(nx, nz)] = 1; n++; q.push({ x: nx, z: nz });
      }
    }
    return { g, n };
  }
  // the build cell outside every doorway that leads out of a room
  function doorways() {
    const out = [];
    for (const [key, kind] of edges) {
      if (kind !== 'arch') continue;
      const { a, b } = edgeCells(key);
      const ra = anyRoomAt(a.x, a.z), rb = anyRoomAt(b.x, b.z);
      if (ra && !rb && inside(b.x, b.z)) out.push({ x: b.x, z: b.z, room: ra });
      else if (rb && !ra && inside(a.x, a.z)) out.push({ x: a.x, z: a.z, room: rb });
    }
    return out;
  }
  const reachCountWithout = (fx, fz) => floodWithout(new Set([fi(fx, fz)])).n;
  const reachable = (fx, fz) => fin(fx, fz) && reach()[fi(fx, fz)] === 1;
  // any fine cell of a build cell reachable from the cart (rowing counts)
  const reachCell = (bx, bz) => inside(bx, bz) && cellFines(bx, bz).some((i) => reach()[i] === 1);
  // a build cell you can stand beside (or row to, or on), from the cart
  const besideReach = (bx, bz) => reachCell(bx, bz) || [0, 1, 2, 3].some((s) => reachCell(bx + DIRS[s][0], bz + DIRS[s][1]));

  // A* over the fine grid: four ways everywhere, walking diagonals only out in the open.
  // A land cell costs a walk, a water cell a row â€” cheaper, at 6 against 4.4 â€” and a path
  // cell less still.
  const gScore = new Float64Array(FW * FH), came = new Int32Array(FW * FH), seen = new Int32Array(FW * FH);
  let stamp = 0;
  const legCost = (fx, fz) => (rowable(fx, fz) ? ROW_COST : onPath(fx, fz) ? PATH_COST : WALK_COST);
  function findPath(sx, sz, goals) {
    if (!fin(sx, sz)) return null;
    const goalSet = new Set(goals.map((g) => fi(g.x, g.z)));
    if (!goalSet.size) return null;
    stamp++;
    const heap = [], hf = [];
    const push = (n, f) => {
      heap.push(n); hf.push(f);
      let i = heap.length - 1;
      while (i > 0) { const q = (i - 1) >> 1; if (hf[q] <= f) break; heap[i] = heap[q]; hf[i] = hf[q]; i = q; }
      heap[i] = n; hf[i] = f;
    };
    const pop = () => {
      const top = heap[0], ln = heap.pop(), lf = hf.pop();
      if (heap.length) {
        let i = 0;
        for (;;) {
          const l = i * 2 + 1, r = l + 1; let m = i, mf = lf;
          if (l < heap.length && hf[l] < mf) { m = l; mf = hf[l]; }
          if (r < heap.length && hf[r] < mf) m = r;
          if (m === i) break;
          heap[i] = heap[m]; hf[i] = hf[m]; i = m;
        }
        heap[i] = ln; hf[i] = lf;
      }
      return top;
    };
    const gl = goals.map((g) => [g.x, g.z]);
    // the least a step can cost is a rowed one: the heuristic may promise that much
    const hEst = (x, z) => { let b = Infinity; for (const [gx, gz] of gl) { const d = Math.max(Math.abs(gx - x), Math.abs(gz - z)) * ROW_COST; if (d < b) b = d; } return b; };
    const s0 = fi(sx, sz);
    seen[s0] = stamp; gScore[s0] = 0; came[s0] = -1;
    push(s0, hEst(sx, sz));
    let found = -1, guard = 0;
    while (heap.length && guard++ < 80000) {
      const n = pop();
      if (goalSet.has(n)) { found = n; break; }
      const x = n % FW, z = (n / FW) | 0, g0 = gScore[n];
      const open = anyRoomAt(x >> 2, z >> 2) == null;
      for (let s = 0; s < 4; s++) {
        const nx = x + DIRS[s][0], nz = z + DIRS[s][1];
        if (!fin(nx, nz)) continue;
        const m = fi(nx, nz);
        if (!passable(nx, nz) && !goalSet.has(m)) continue;
        if (!fineOpen(x, z, nx, nz)) continue;
        const g = g0 + legCost(nx, nz);
        if (seen[m] !== stamp || g < gScore[m]) { seen[m] = stamp; gScore[m] = g; came[m] = n; push(m, g + hEst(nx, nz)); }
      }
      if (!open) continue;
      for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const nx = x + dx, nz = z + dz;
        if (!fin(nx, nz) || !walkable(nx, nz) || !walkable(x + dx, z) || !walkable(x, z + dz)) continue;
        if (anyRoomAt((nx >> 2), nz >> 2) || anyRoomAt((x + dx) >> 2, z >> 2) || anyRoomAt(x >> 2, (z + dz) >> 2)) continue;
        const m = fi(nx, nz);
        const g = g0 + 1.414 * (onPath(nx, nz) ? PATH_COST : WALK_COST);
        if (seen[m] !== stamp || g < gScore[m]) { seen[m] = stamp; gScore[m] = g; came[m] = n; push(m, g + hEst(nx, nz)); }
      }
    }
    if (found < 0) return null;
    const out = [];
    for (let n = found; n !== -1; n = came[n]) out.push({ x: n % FW, z: (n / FW) | 0 });
    return out.reverse();
  }
  // Set a villager making for a point (rowing across any water on the way). False if no way there.
  function route(v, pt, near = false) {
    const a = fcellOf(v.x, v.z), b = fcellOf(pt.x, pt.z);
    let goals = [b];
    if (near || !passable(b.x, b.z)) {
      // stand beside it: any open neighbour that can step or row onto/next to it
      goals = [];
      for (let s = 0; s < 4; s++) {
        const nx = b.x + DIRS[s][0], nz = b.z + DIRS[s][1];
        if (passable(nx, nz) && fineOpen(nx, nz, b.x, b.z)) goals.push({ x: nx, z: nz });
      }
      if (passable(b.x, b.z)) goals.push(b);
      if (!goals.length) return false;
    }
    if (a.x === b.x && a.z === b.z && !near) { v.way = [pt]; return true; }
    const path = findPath(Math.max(0, Math.min(FW - 1, a.x)), Math.max(0, Math.min(FH - 1, a.z)), goals);
    if (!path) return false;
    const way = path.map((c) => fcentre(c.x, c.z));
    const end = path[path.length - 1];
    if (!near || (end.x === b.x && end.z === b.z)) way.push(pt);
    else {
      // stop at the side of the goal cell, facing it
      const c = fcentre(end.x, end.z), t = fcentre(b.x, b.z);
      way.push({ x: c.x + (t.x - c.x) * 0.3, z: c.z + (t.z - c.z) * 0.3 });
    }
    v.way = way;
    v.lookAt = near ? fcentre(b.x, b.z) : null;
    return true;
  }

  // ---------- fixtures, seats and slots ----------
  function fixtures(p) {
    const s = ROOMS[p.t];
    if (!s || !s.fix) return [];
    return s.fix.map((f, i) => {
      const w = toWorld(p, f.u, f.v), face = turnSide(f.face, p.r);
      const [su, sv] = FIXSIZE[f.k] || [1, 1];
      const turned = (p.r & 1) === 1;
      return { ...f, i, x: w.x, z: w.z, face, sx: turned ? sv : su, sz: turned ? su : sv };
    });
  }
  // where someone stands or sits to use a fixture
  function useSpot(f) {
    const d = DIRS[f.face];
    if (f.use === 'sleep' || f.use === 'sit' || (f.use === 'eat' && (f.k === 'chair' || f.k === 'bench'))) return { x: f.x, z: f.z, face: f.face };
    const off = (f.face & 1 ? f.sx : f.sz) / 2 + 0.45;
    return { x: f.x + d[0] * off, z: f.z + d[1] * off, face: (f.face + 2) & 3 };
  }
  // Where a piece of furniture can go in a room: against each solid wall, twice to a cell,
  // and on the middle of each cell for a rug. Not in a doorway, not on a fixture.
  function slots(p) {
    if (!isRoom(p)) return [];
    const fx = fixtures(p).filter((f) => !FLAT.has(f.k));
    const out = [];
    const clearOfFix = (x, z, r) => fx.every((f) => Math.abs(f.x - x) > f.sx / 2 + r || Math.abs(f.z - z) > f.sz / 2 + r);
    for (const c of cellsOf(p)) {
      for (let s = 0; s < 4; s++) {
        const nb = anyRoomAt(c.x + DIRS[s][0], c.z + DIRS[s][1]);
        if (nb === p) continue;
        const e = edges.get(edgeKey(c.x, c.z, s));
        if (e === 'arch') continue;
        const d = DIRS[s], along = [d[1], -d[0]];
        const mid = { x: (c.x + 0.5) * CELL + d[0] * (CELL / 2 - 0.55), z: (c.z + 0.5) * CELL + d[1] * (CELL / 2 - 0.55) };
        for (const t of [-1, 1]) {
          const x = mid.x + along[0] * t, z = mid.z + along[1] * t;
          if (clearOfFix(x, z, 0.35)) out.push({ x, z, face: (s + 2) & 3, wall: true, window: e === 'window' });
        }
      }
      const m = centre(c.x, c.z);
      if (fx.every((f) => Math.abs(f.x - m.x) > f.sx / 2 + 0.9 || Math.abs(f.z - m.z) > f.sz / 2 + 0.9)) out.push({ x: m.x, z: m.z, face: 2, floor: true });
    }
    return out;
  }

  // ---------- laying things out ----------
  const unlocked = () => true;   // no renown: every room is open from the start
  const freeCell = (bx, bz, { stumpOk = true } = {}) => {
    if (!inside(bx, bz)) return 'Off the edge of the map';
    if (bx === GREEN.x && bz === GREEN.z) return 'The green stays clear';
    if (occ[idx(bx, bz)]) return 'Something is already there';
    if (!world.cellLand(bx, bz)) return 'That is the lake';
    let tree = false, rock = false, stump = false;
    for (const i of cellFines(bx, bz)) {
      const n = nature[i];
      if (n === N.TREE) tree = true; else if (n === N.ROCK) rock = true; else if (n === N.STUMP) stump = true;
    }
    if (tree) return 'A tree is in the way: mark it with Remove and a woodcutter will fell it';
    if (rock) return 'A rock is in the way: mark it with Remove and a miner will break it up';
    if (stump && !stumpOk) return 'A stump is in the way';
    return '';
  };
  // Can room/single t go at build cell (x, z) turned r? { ok, why, cells, door, loose }
  function fits(t, x, z, r = 0) {
    const s = specOf(t);
    if (!s) return { ok: false, why: 'Unknown piece', cells: [] };
    if (PLOTS[t]) return { ok: false, why: 'Drag out a plot', cells: [] };
    const cells = footprint(t, x, z, r);
    if (t === 'bridge') {
      const c = cells[0];
      if (!inside(c.x, c.z) || world.cellLand(c.x, c.z)) return { ok: false, why: 'A bridge goes on the water', cells };
      if (occ[idx(c.x, c.z)]) return { ok: false, why: 'There is a bridge there already', cells };
      return { ok: true, why: '', cells };
    }
    for (const c of cells) { const why = freeCell(c.x, c.z); if (why) return { ok: false, why, cells }; }
    // refuse anything that would shut a doorway (or the cart) off from the village
    if (ROOMS[t] || s.blocks) {
      const solid = new Set(cells.flatMap((c) => cellFines(c.x, c.z)));
      const inSolid = (bx, bz) => cellFines(bx, bz).some((i) => solid.has(i));
      const fl = floodWithout(solid);
      const after = fl.g;
      for (const d of doorways()) {
        // a room laid on a doorstep is fine (the doorway now opens into it); anything else is not
        if (inSolid(d.x, d.z)) { if (ROOMS[t]) continue; return { ok: false, why: `That would block the ${specOf(d.room.t).name.toLowerCase()}'s doorway`, cells }; }
        if (!reachCell(d.x, d.z) || cellFines(d.x, d.z).some((i) => after[i])) continue;
        return { ok: false, why: `That would shut in the ${specOf(d.room.t).name.toLowerCase()}'s doorway`, cells };
      }
      // and nothing may cut the green's store off from what it could reach: the flood from
      // the store must keep everything it had, less the candidate's own ground — the same
      // monotone rule the doorways get, so no run of fine placements can seal it in bit by
      // bit. A room laid over a doorway is exempt, as for the doorways: its floor becomes
      // the passage the doorway opens into.
      const overDoor = ROOMS[t] && doorways().some((d) => inSolid(d.x, d.z));
      if (!overDoor) {
        const before = reach();
        let all = 0, own = 0;
        for (let i = 0; i < before.length; i++) if (before[i]) { all++; if (solid.has(i)) own++; }
        if (fl.n < all - own) return { ok: false, why: 'That would shut the store in', cells };
      }
    }
    let door = null, loose = false;
    if (ROOMS[t]) {
      door = frontDoor(t, x, z, r);
      const ox = door.x + DIRS[door.side][0], oz = door.z + DIRS[door.side][1];
      // judged with the room's own cells solid, since its walls will stand there
      loose = !inside(ox, oz) || (!anyRoomAt(ox, oz) && !cellFines(ox, oz).some((i) => floodWithout(new Set(cells.flatMap((c) => cellFines(c.x, c.z)))).g[i]));
    } else if (!cells.some((c) => besideReach(c.x, c.z))) loose = true;
    return { ok: true, why: loose ? 'Nobody can get to this yet: clear a way to it' : '', cells, door, loose };
  }
  function newPiece(t, x, z, extra = {}) {
    const p = { id: S.nextId++, t, x, z, r: 0, built: false, got: {}, left: 0, decor: [], out: {}, inp: {}, tidy: 100, ...extra };
    return p;
  }
  function clearUnder(cells) {
    for (const c of cells) for (const i of cellFines(c.x, c.z)) {
      if (nature[i] === N.STUMP || nature[i] === N.SAPLING) { nature[i] = N.NONE; hp[i] = 0; }
    }
  }
  function place(t, x, z, r = 0) {
    const f = fits(t, x, z, r);
    if (!f.ok) return { ok: false, why: f.why };
    const s = specOf(t);
    if (s.deco) {
      if (!has(s.cost)) return { ok: false, why: 'Not enough in the barn' };
      take(s.cost);
      const p = newPiece(t, x, z, { built: true });
      P.push(p);
      clearUnder(f.cells);
      reindex(); S.layoutV++; S.natureV++; emit('layout'); emit('sfx', 'place');
      return { ok: true, piece: p };
    }
    // until someone sleeps under a roof, what you place goes up at once: someone has to be
    // here to raise the rest, and the founding rooms must not depend on stores nobody can
    // refill yet. Once a bedroom stands, rooms are built for its sleepers.
    const housed = P.some((q) => q.built && ROOMS[q.t] && fixtures(q).some((f) => f.use === 'sleep'));
    const first = !V.some((v) => v.bed) && !housed;
    const p = newPiece(t, x, z, { r: r & 3, built: first, left: first ? 0 : s.work });
    clearUnder(f.cells);
    P.push(p);
    if (ROOMS[t]) { const d = f.door; edges.set(edgeKey(d.x, d.z, d.side), 'arch'); }
    reindex(); S.layoutV++; S.natureV++;
    emit('layout'); emit('sfx', first ? 'built' : 'place');
    if (first) { emit('toast', 'Until someone sleeps under a roof, what you place goes up at once.'); assignBeds(); }
    emit('save');
    return { ok: true, piece: p };
  }
  // Drag out a plot between two corner build cells.
  function plotFits(t, x0, z0, x1, z1) {
    const s = PLOTS[t];
    if (!s) return { ok: false, why: 'Not a plot' };
    const x = Math.min(x0, x1), z = Math.min(z0, z1), w = Math.abs(x1 - x0) + 1, h = Math.abs(z1 - z0) + 1;
    const cells = [];
    for (let dz = 0; dz < h; dz++) for (let dx = 0; dx < w; dx++) cells.push({ x: x + dx, z: z + dz });
    if (w < PLOT_MIN || h < PLOT_MIN) return { ok: false, why: `At least ${PLOT_MIN} by ${PLOT_MIN}`, cells, x, z, w, h };
    if (w > s.max || h > s.max) return { ok: false, why: `At most ${s.max} by ${s.max}`, cells, x, z, w, h };
    for (const c of cells) { const why = freeCell(c.x, c.z); if (why) return { ok: false, why, cells, x, z, w, h }; }
    const loose = !cells.some((c) => besideReach(c.x, c.z));
    return { ok: true, why: loose ? 'Nobody can get to this yet: clear a way to it' : '', cells, x, z, w, h, loose };
  }
  function paint(t, x0, z0, x1, z1) {
    const f = plotFits(t, x0, z0, x1, z1);
    if (!f.ok) return { ok: false, why: f.why };
    const p = newPiece(t, f.x, f.z, { w: f.w, h: f.h, left: PLOTS[t].work });
    clearUnder(f.cells);
    P.push(p);
    reindex(); S.layoutV++; S.natureV++; emit('layout'); emit('sfx', 'place'); emit('save');
    return { ok: true, piece: p };
  }
  const jobsAt = (p) => {
    if (!p || !p.built) return 0;
    if (PLOTS[p.t]) return p.t === 'field' && p.w * p.h >= 9 ? 2 : 1;
    return (ROOMS[p.t] && ROOMS[p.t].jobs) || 0;
  };
  // Take a piece away: a site gives back what was carried to it, a finished one half its cost.
  function remove(id) {
    const p = piece(id);
    if (!p || p.t === 'cart') return { ok: false, why: 'The cart stays' };
    const s = specOf(p.t);
    const back = {};
    if (p.built && !s.deco) for (const [g, n] of Object.entries(s.cost || {})) back[g] = Math.floor(n / 2);
    else if (s.deco) Object.assign(back, s.cost || {});
    else Object.assign(back, p.got);
    for (const d of p.decor || []) for (const [g, n] of Object.entries(FURN[d.k].cost)) back[g] = (back[g] || 0) + n;
    for (const [g, n] of Object.entries(p.out || {})) back[g] = (back[g] || 0) + n;
    for (const [g, n] of Object.entries(p.inp || {})) back[g] = (back[g] || 0) + n;
    give(back);
    P.splice(P.indexOf(p), 1);
    for (const v of V) {
      if (v.bed && v.bed.id === id) v.bed = null;
      if (v.work === id) v.work = 0;
      if (v.task && (v.task.site === id || v.task.at === id)) { v.task = null; v.way = []; }
    }
    // edges that no longer have a room beside them go
    reindex();
    for (const key of [...edges.keys()]) {
      const { a, b } = edgeCells(key);
      if (!anyRoomAt(a.x, a.z) && !anyRoomAt(b.x, b.z)) edges.delete(key);
    }
    reindex(); assignBeds(); assignWork();
    S.layoutV++; emit('layout'); emit('sfx', 'remove'); emit('save');
    return { ok: true };
  }
  // Mark every tree and rock standing in a build cell for clearing (or, if they all stand
  // marked, let them be).
  function mark(bx, bz) {
    if (!inside(bx, bz)) return { ok: false };
    const fines = cellFines(bx, bz).filter((i) => nature[i] === N.TREE || nature[i] === N.ROCK);
    if (!fines.length) return { ok: false, why: 'Nothing to clear' };
    const allMarked = fines.every((i) => marks.has(i));
    if (allMarked) for (const i of fines) marks.delete(i);
    else for (const i of fines) marks.add(i);
    S.natureV++; emit('nature');
    return { ok: true, marked: !allMarked };
  }
  // The Arch and Window tools: on a wall of a room (built or not).
  function edgeFits(tool, x, z, side) {
    const a = anyRoomAt(x, z), b = anyRoomAt(x + DIRS[side][0], z + DIRS[side][1]);
    if (!(a || b) || a === b) return { ok: false, why: 'Pick a wall of a room' };
    const key = edgeKey(x, z, side);
    if (edges.get(key) === tool) return { ok: false, why: 'Already there', key };
    if (tool === 'arch') {
      // the doorway and a step in from it on either side must be clear of fixed furniture
      const { mid, vert } = edgeCells(key);
      const hw = DOOR_W / 2 + 0.15, deep = 0.95;
      const zone = vert ? { x0: mid.x - deep, x1: mid.x + deep, z0: mid.z - hw, z1: mid.z + hw } : { x0: mid.x - hw, x1: mid.x + hw, z0: mid.z - deep, z1: mid.z + deep };
      for (const r of [a, b]) {
        if (!r) continue;
        for (const f of fixtures(r)) {
          if (FLAT.has(f.k)) continue;
          if (f.x + f.sx / 2 > zone.x0 && f.x - f.sx / 2 < zone.x1 && f.z + f.sz / 2 > zone.z0 && f.z - f.sz / 2 < zone.z1) return { ok: false, why: `The ${f.k} is in the way`, key };
        }
      }
    }
    return { ok: true, key };
  }
  function setEdge(tool, x, z, side) {
    const f = edgeFits(tool, x, z, side);
    if (!f.ok) return f;
    edges.set(f.key, tool);
    // furniture standing in a new doorway goes back to the barn
    if (tool === 'arch') {
      const { mid } = edgeCells(f.key);
      for (const p of P) {
        if (!p.decor || !p.decor.length) continue;
        p.decor = p.decor.filter((d) => {
          if (Math.hypot(d.x - mid.x, d.z - mid.z) < 1.4 && !FURN[d.k].floor) { give(FURN[d.k].cost); return false; }
          return true;
        });
      }
    }
    reindex(); S.layoutV++; emit('layout'); emit('sfx', 'place'); emit('save');
    return { ok: true };
  }
  function clearEdge(x, z, side) {
    const key = edgeKey(x, z, side);
    if (!edges.has(key)) return { ok: false, why: 'Nothing on that wall' };
    edges.delete(key);
    reindex(); S.layoutV++; emit('layout'); emit('sfx', 'remove'); emit('save');
    return { ok: true };
  }

  // ---------- furnishing ----------
  function freeSlots(p, k) {
    const f = FURN[k];
    return slots(p).filter((s) => (f.floor ? s.floor : s.wall) && !(f.wall && !s.wall) &&
      !p.decor.some((d) => Math.hypot(d.x - s.x, d.z - s.z) < 0.7 && !!FURN[d.k].floor === !!f.floor));
  }
  // Put a piece of furniture in room p at the free spot nearest (wx, wz).
  function furnish(k, id, wx, wz) {
    const p = piece(id), f = FURN[k];
    if (!f || !isRoom(p)) return { ok: false, why: 'Furniture goes in a room' };
    if (!p.built) return { ok: false, why: 'Wait until it is built' };
    if (!has(f.cost)) return { ok: false, why: 'Not enough in the barn' };
    const free = freeSlots(p, k);
    if (!free.length) return { ok: false, why: 'No room left for that in here' };
    const at = wx == null ? free[0] : free.reduce((b, s) => (Math.hypot(s.x - wx, s.z - wz) < Math.hypot(b.x - wx, b.z - wz) ? s : b));
    take(f.cost);
    p.decor.push({ k, x: at.x, z: at.z, face: at.face });
    S.layoutV++; emit('layout'); emit('sfx', 'place'); emit('save');
    return { ok: true };
  }
  function unfurnish(id, i) {
    const p = piece(id);
    if (!p || !p.decor[i]) return { ok: false };
    const d = p.decor.splice(i, 1)[0];
    give(FURN[d.k].cost);
    S.layoutV++; emit('layout'); emit('sfx', 'remove'); emit('save');
    return { ok: true };
  }
  function comfort(hid) {
    const kinds = new Set();
    for (const r of homeRooms(hid)) for (const d of r.decor) kinds.add(d.k);
    return kinds.size;
  }

  // ---------- people ----------
  const beds = () => {
    const out = [];
    for (const p of P) if (p.t === 'bedroom' && p.built) fixtures(p).forEach((f) => { if (f.use === 'sleep') out.push({ id: p.id, i: f.i }); });
    return out;
  };
  const bedTaken = (b) => V.some((v) => v.bed && v.bed.id === b.id && v.bed.i === b.i);
  function assignBeds() {
    const free = beds().filter((b) => !bedTaken(b));
    for (const v of V) if (!v.bed && free.length) v.bed = free.shift();
  }
  function openings() {
    const out = {};
    for (const j of JOB_KEYS) out[j] = 0;
    for (const p of P) { const n = jobsAt(p); if (!n) continue; const s = specOf(p.t); out[s.job] += n - V.filter((v) => v.work === p.id).length; }
    return out;
  }
  function workplaceFor(job, near) {
    let best = null, bd = Infinity;
    for (const p of P) {
      const n = jobsAt(p);
      if (!n || specOf(p.t).job !== job) continue;
      if (V.filter((v) => v.work === p.id).length >= n) continue;
      const d = near ? dist(near, centre(p.x, p.z)) : 0;
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }
  function assignWork() {
    for (const v of V) {
      if (v.work && !piece(v.work)) v.work = 0;
      if (v.job && !v.work) { const w = workplaceFor(v.job, v); if (w) v.work = w.id; }
    }
  }
  const room = () => beds().length - V.length;
  // Place a person: one to a free bed, with a trade if a workplace has a place free.
  // Before there are any beds at all, the first settler may come and camp by the green —
  // otherwise a village whose first room is not a bedroom could never get anyone to build.
  function placePerson(job = null) {
    if (room() <= 0 && V.length > 0) return { ok: false, why: 'Every bed is taken: build a bedroom first' };
    if (job && !JOBS[job]) return { ok: false, why: 'No such trade' };
    if (job && (openings()[job] || 0) <= 0) return { ok: false, why: `No ${JOBS[job].name.toLowerCase()}'s place free` };
    const used = new Set(V.map((v) => v.name));
    const free = NAMES.filter((n) => !used.has(n));
    const name = free.length ? free[Math.floor(dice() * free.length)] : 'Villager ' + (V.length + 1);
    const cart = P.find((p) => p.t === 'cart');
    const at = cart ? storePoint(cart) : centre(GREEN.x, GREEN.z);
    const v = {
      id: S.nextId++, name, job, work: 0, bed: null,
      look: { hair: Math.floor(dice() * HAIR.length), skin: Math.floor(dice() * SKIN.length), hairdo: Math.floor(dice() * HAIRDOS), skirt: dice() < 0.5 },
      x: at.x + (dice() - 0.5) * 2, z: at.z + (dice() - 0.5) * 1.5, face: 2,
      ate: S.day * 24 + S.hour, lunch: 0, supper: 0, fine: 0, dined: 0, night: 0, read: 0, cut: 0,
      rel: {}, chat: {}, carry: null, mood: 60, act: 'stand', task: null, way: [], prog: 0, afloat: false,
    };
    V.push(v);
    assignBeds();
    if (job) { const w = workplaceFor(job, v); if (w) v.work = w.id; }
    emit('sfx', 'arrive');
    emit('toast', `${name} moves in${job ? ' as the ' + JOBS[job].name.toLowerCase() : ''}.`);
    emit('save');
    return { ok: true, v };
  }
  // Change a person's trade (or take it away) from their card.
  function setTrade(id, job) {
    const v = V.find((q) => q.id === id);
    if (!v) return { ok: false };
    if (job && (openings()[job] || 0) <= 0 && v.job !== job) return { ok: false, why: 'No place free for that trade' };
    v.job = job || null; v.work = 0; v.task = null; v.way = [];
    if (job) { const w = workplaceFor(job, v); if (w) v.work = w.id; }
    emit('save');
    return { ok: true };
  }
  // Move out, from the card.
  function dismiss(id) {
    const i = V.findIndex((q) => q.id === id);
    if (i < 0) return { ok: false };
    const v = V[i];
    if (v.carry) give(v.carry.goods);
    V.splice(i, 1);
    for (const q of V) { delete q.rel[id]; delete q.chat[id]; }
    assignBeds();
    emit('toast', `${v.name} packs up and leaves the village.`); emit('save');
    return { ok: true };
  }

  // ---------- mood ----------
  const wells = () => P.filter((p) => p.t === 'well' && p.built).length;
  const guardsOn = () => V.filter((v) => v.job === 'guard' && v.work && v.act === 'watch').length;
  function moodOf(v) {
    const why = [];
    const add = (label, n) => { if (n) why.push([label, n]); };
    const now = S.day * 24 + S.hour;
    add('Hungry', now - v.ate > HUNGRY_AFTER ? -15 : 0);
    add('Ate well today', S.day - v.fine <= 1 ? 5 : 0);
    add('Ate at home at a table', S.day - v.dined <= 1 ? 3 : 0);
    if (!v.bed) add('No bed: sleeping by the green', -10);
    const hid = v.bed ? household(piece(v.bed.id)) : 0;
    if (hid) {
      const c = Math.min(comfort(hid), FURN_KEYS.length);
      add(`Home comforts (${c} kinds)`, Math.round(c * COMFORT_EACH * 10) / 10);
      const rooms = homeRooms(hid);
      const tidy = rooms.reduce((n, r) => n + r.tidy, 0) / Math.max(1, rooms.length);
      // only a maid makes a home tidy enough to notice; nobody is glum without one
      add('A tidy home', tidy > 60 && V.some((q) => q.job === 'maid' && q.work) ? 4 : 0);
      add('A parlour to sit in', rooms.some((r) => r.t === 'parlour') ? 3 : 0);
    }
    add('Short of water', wells() * SINGLES.well.serves < V.length ? -6 : 0);
    const friends = Object.values(v.rel).filter((n) => n >= 30).length;
    add('Friends', Math.min(6, friends * 2));
    add('A night at the tavern', S.day - v.night <= 1 ? 4 : 0);
    add('A good book', S.day - v.read <= 1 ? 3 : 0);
    add('A fresh haircut', v.cut && S.day - v.cut <= 3 ? 6 : 0);
    add('Guards on watch', Math.min(6, guardsOn() * 2));
    add('Has a trade', v.job && v.work ? 3 : 0);
    const mood = Math.max(0, Math.min(100, 50 + why.reduce((n, [, d]) => n + d, 0)));
    return { mood, why };
  }
  const speedOf = (v) => (0.75 + v.mood / 200) * (S.day * 24 + S.hour - v.ate > HUNGRY_AFTER ? 0.7 : 1);

  // ---------- the clock and the day ----------
  function eat(v, spot) {
    const g = FOODS.find((f) => (S.stock[f] || 0) > 0);
    if (!g) { emit('sfx', 'none'); return false; }
    S.stock[g]--;
    v.ate = S.day * 24 + S.hour;
    if (GOODS[g].fine) v.fine = S.day;
    if (spot && spot.home) v.dined = S.day;
    return true;
  }
  const workTime = (h) => (h >= WORK && h < LUNCH) || (h >= BACK && h < SUPPER);
  const sites = () => P.filter((p) => !p.built && !SINGLES[p.t]?.deco);
  // what a site still needs carried to it, less what is on its way
  function siteNeeds(p) {
    const need = {};
    const cost = specOf(p.t).cost || {};
    for (const [g, n] of Object.entries(cost)) {
      let left = n - (p.got[g] || 0);
      for (const v of V) {
        if (v.carry && v.carry.to === p.id) left -= v.carry.goods[g] || 0;
        if (v.task && v.task.k === 'fetch' && v.task.site === p.id) left -= v.task.goods[g] || 0;
      }
      if (left > 0) need[g] = left;
    }
    return need;
  }
  const delivered = (p) => Object.entries(specOf(p.t).cost || {}).every(([g, n]) => (p.got[g] || 0) >= n);
  const pickSite = (v) => {
    let best = null, bd = Infinity;
    for (const p of sites()) {
      if (!cellsOf(p).some((c) => besideReach(c.x, c.z))) continue;
      const needs = siteNeeds(p);
      const wantsHands = delivered(p) || Object.keys(needs).some((g) => (S.stock[g] || 0) > 0);
      if (!wantsHands) continue;
      const d = dist(v, centre(p.x, p.z)) + p.id * 0.5;   // older sites first, nearer first
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  };
  const siteSpot = (p) => {
    const cells = cellsOf(p);
    const c = cells[Math.floor(dice() * cells.length)];
    const m = centre(c.x, c.z);
    return { x: m.x + (dice() - 0.5) * 2, z: m.z + (dice() - 0.5) * 2 };
  };
  function finishSite(p) {
    p.built = true; p.left = 0;
    reindex(); assignBeds(); assignWork();
    S.layoutV++; emit('layout'); emit('sfx', 'built');
    emit('toast', `The ${specOf(p.t).name.toLowerCase()} is finished.`);
    emit('save');
  }
  function homeSpot(v, use) {
    const hid = v.bed ? household(piece(v.bed.id)) : 0;
    if (hid) {
      const rooms = homeRooms(hid).filter((r) => r.built);
      const taken = takenSpots(v);
      for (const want of use === 'eat' ? ['dining'] : ['parlour']) {
        for (const r of rooms.filter((q) => q.t === want)) {
          for (const f of fixtures(r)) {
            if (f.use !== (use === 'eat' ? 'eat' : 'sit')) continue;
            const key = r.id + ':' + f.i;
            if (taken.has(key)) continue;
            return { ...useSpot(f), key, home: true, piece: r.id };
          }
        }
      }
      if (v.bed) { const b = piece(v.bed.id); const f = fixtures(b)[v.bed.i]; const s = useSpot(f); return { x: s.x + (f.face & 1 ? 0 : 1.1), z: s.z + (f.face & 1 ? 1.1 : 0), face: f.face, home: false }; }
    }
    const cart = P.find((p) => p.t === 'cart');
    const c = cart ? centre(cart.x, cart.z) : centre(GREEN.x, GREEN.z);
    const a = dice() * Math.PI * 2;
    return { x: c.x + Math.cos(a) * 2.6, z: c.z + Math.sin(a) * 2.6, face: 0 };
  }
  function takenSpots(except) {
    const s = new Set();
    for (const v of V) if (v !== except && v.task && v.task.spot && v.task.spot.key) s.add(v.task.spot.key);
    return s;
  }
  function bedSpot(v) {
    if (v.bed) { const b = piece(v.bed.id); if (b) { const f = fixtures(b)[v.bed.i]; return { ...useSpot(f), bed: true }; } }
    const cart = P.find((p) => p.t === 'cart');
    const c = cart ? centre(cart.x, cart.z) : centre(GREEN.x, GREEN.z);
    const a = (v.id * 2.4) % (Math.PI * 2);
    return { x: c.x + Math.cos(a) * 3, z: c.z + Math.sin(a) * 3, face: 0, bed: false };
  }
  // somewhere to spend the evening: the tavern, the library, a parlour, a bench, the green
  function leisureSpot(v) {
    const taken = takenSpots(v);
    const opts = [];
    for (const p of P) {
      if (!p.built) continue;
      if (p.t === 'tavern' || p.t === 'library') for (const f of fixtures(p)) {
        if (!['eat', 'sit'].includes(f.use)) continue;
        const key = p.id + ':' + f.i;
        if (!taken.has(key)) opts.push({ ...useSpot(f), key, what: p.t, piece: p.id, w: p.t === 'tavern' ? 3 : 2 });
      }
      if (p.t === 'bench') { const key = p.id + ':b'; if (!taken.has(key)) { const c = centre(p.x, p.z); opts.push({ x: c.x, z: c.z, face: 2, key, what: 'bench', w: 1 }); } }
    }
    const home = homeSpot(v, 'sit');
    if (home && home.home) opts.push({ ...home, what: 'parlour', w: 2 });
    if (!opts.length || dice() < 0.25) {
      const g = centre(GREEN.x, GREEN.z), a = dice() * Math.PI * 2, d = 2 + dice() * 6;
      return { x: g.x + Math.cos(a) * d, z: g.z + Math.sin(a) * d, face: Math.floor(dice() * 4), what: 'green' };
    }
    let tot = opts.reduce((n, o) => n + o.w, 0), r = dice() * tot;
    for (const o of opts) { r -= o.w; if (r <= 0) return o; }
    return opts[0];
  }

  // What a villager does next, by the clock.
  function decide(v) {
    const h = S.hour;
    v.act = 'stand';
    if (v.carry) return startCarry(v);
    if (h >= BED || h < WAKE) return start(v, { k: 'sleep', spot: bedSpot(v) });
    if (h >= LUNCH && h < SUPPER && v.lunch !== S.day) { v.lunch = S.day; return start(v, { k: 'eat', spot: homeSpot(v, 'eat') }); }
    if (h >= SUPPER && v.supper !== S.day) { v.supper = S.day; return start(v, { k: 'eat', spot: homeSpot(v, 'eat') }); }
    if (h >= SUPPER) return start(v, { k: 'leisure', spot: leisureSpot(v) });
    if (workTime(h)) {
      const wp = v.work ? piece(v.work) : null;
      const buildHour = h >= BACK && h < BUILD_END;
      if ((!wp || buildHour) && sites().length) { const s = pickSite(v); if (s) return startBuild(v, s); }
      if (wp && wp.built) return startWork(v, wp);
      return start(v, { k: 'potter', spot: potterSpot(v), t: 0.5 + dice() * 0.6 });
    }
    // early morning: potter about near home
    return start(v, { k: 'potter', spot: potterSpot(v), t: 0.4 + dice() * 0.5 });
  }
  function potterSpot(v) {
    for (let tries = 0; tries < 12; tries++) {
      const a = dice() * Math.PI * 2, d = 2 + dice() * 7;
      const x = v.x + Math.cos(a) * d, z = v.z + Math.sin(a) * d;
      const c = fcellOf(x, z);
      if (walkable(c.x, c.z) && !roomAt(c.x >> 2, c.z >> 2) && reachable(c.x, c.z)) return { x, z, face: Math.floor(dice() * 4) };
    }
    return { x: v.x, z: v.z, face: v.face };
  }
  function start(v, task) {
    v.task = { ph: 'go', t: 0, ...task };
    // Boxed in (a room or a tree grew up round them, or they stand in a place the village
    // can no longer reach): squeeze out to the nearest reachable cell. Anyone inside a room
    // the village can still reach never gets here â€” their cell is reachable â€” so this only
    // ever rescues people who are truly shut in.
    if (task.spot) {
      const c = fcellOf(v.x, v.z);
      if (fin(c.x, c.z) && !reachable(c.x, c.z)) {
        let best = null, bd = Infinity;
        for (let dz = -16; dz <= 16; dz++) for (let dx = -16; dx <= 16; dx++) {
          const x = c.x + dx, z = c.z + dz;
          if (fin(x, z) && reachable(x, z) && !roomAt(x >> 2, z >> 2) && Math.hypot(dx, dz) < bd) { bd = Math.hypot(dx, dz); best = { x, z }; }
        }
        if (best) { const m = fcentre(best.x, best.z); v.x = m.x; v.z = m.z; }
      }
    }
    // No way there (walled in): do it from here rather than stick â€” but building and carrying
    // must be done there, so give up and think again (the site is skipped while out of reach).
    const to = task.via || task.spot;
    if (to && !route(v, to, !!task.near)) {
      v.way = [];
      if (['build', 'deliver', 'fetch', 'fetchin', 'bringin', 'fish'].includes(task.k)) {
        v.task = { k: 'idle', ph: 'do', t: 0.5 };
        if (v.carry && v.carry.to) v.carry.to = 0;
        S.lost = (S.lost || 0) + 1;
        if ((S.lostWhy = S.lostWhy || []).length < 40) S.lostWhy.push(task.k + ' ' + Math.floor(v.x) + ',' + Math.floor(v.z) + '>' + Math.floor(to.x) + ',' + Math.floor(to.z));
        return;
      }
      v.task.ph = 'do'; S.lost = (S.lost || 0) + 1;
      if ((S.lostWhy = S.lostWhy || []).length < 40) S.lostWhy.push(task.k + ' ' + Math.floor(v.x) + ',' + Math.floor(v.z) + '>' + Math.floor(to.x) + ',' + Math.floor(to.z));
      arrive(v, v.task);
    }
  }
  function startCarry(v) {
    const to = v.carry.to ? piece(v.carry.to) : null;
    if (to && !to.built) { start(v, { k: 'deliver', site: to.id, spot: siteSpot(to) }); return; }
    const st = nearestStore(v);
    if (!st) { v.carry = null; return; }
    start(v, { k: 'store', spot: st });
  }
  function startBuild(v, s) {
    const needs = siteNeeds(s);
    const goods = {};
    let n = 0;
    for (const [g, want] of Object.entries(needs)) {
      const can = Math.min(want, S.stock[g] || 0, CARRY - n);
      if (can > 0) { goods[g] = can; n += can; }
      if (n >= CARRY) break;
    }
    if (n > 0) { const st = nearestStore(v); if (st) return start(v, { k: 'fetch', site: s.id, goods, spot: st }); }
    if (delivered(s)) return start(v, { k: 'build', site: s.id, spot: siteSpot(s), t: 1 });
    return start(v, { k: 'potter', spot: potterSpot(v), t: 0.5 });
  }
  function startWork(v, wp) {
    const J = JOBS[v.job];
    if (!J) return start(v, { k: 'potter', spot: potterSpot(v), t: 0.5 });
    const full = sum(wp.out) >= CARRY;
    if (full) {
      // carry the work to the barn
      const st = nearestStore(v);
      if (st && Object.keys(wp.out).some((g) => roomFor(g) > 0)) { v.carry = { goods: { ...wp.out }, to: 0 }; wp.out = {}; return start(v, { k: 'store', spot: st }); }
      return start(v, { k: 'idle', at: wp.id, spot: workSpot(v, wp), t: 0.5 });
    }
    switch (J.kind) {
      case 'craft': {
        const use = (J.use && Object.entries(J.use).every(([g, n]) => (wp.inp[g] || 0) >= n)) ? J.use
          : (J.alt && Object.entries(J.alt).every(([g, n]) => (wp.inp[g] || 0) >= n)) ? J.alt : null;
        if (use) return start(v, { k: 'work', at: wp.id, use, spot: workSpot(v, wp), t: J.hours });
        // fetch two stints' worth from the barn
        const pickUse = has(J.use) ? J.use : (J.alt && has(J.alt) ? J.alt : null);
        if (!pickUse) return start(v, { k: 'idle', at: wp.id, spot: workSpot(v, wp), t: 0.6, short: true });
        const goods = {};
        for (const [g, n] of Object.entries(pickUse)) goods[g] = Math.min(n * 2, S.stock[g]);
        const st = nearestStore(v);
        return start(v, { k: 'fetchin', at: wp.id, goods, spot: st });
      }
      case 'trees': case 'rocks': {
        const kind = J.kind === 'trees' ? N.TREE : N.ROCK;
        const target = findNature(v, wp, kind, J.kind === 'trees' ? TREE_REACH : ROCK_REACH);
        if (!target) return start(v, { k: 'idle', at: wp.id, spot: workSpot(v, wp), t: 0.8, short: true });
        return start(v, { k: 'fell', at: wp.id, cell: target, spot: fcentre(target.x, target.z), near: true, t: J.hours });
      }
      case 'plant': {
        const c = plantCell(wp);
        if (!c) return start(v, { k: 'work', at: wp.id, spot: workSpot(v, wp), t: 1 });
        return start(v, { k: 'plant', at: wp.id, cell: c, spot: { ...fcentre(c.x, c.z) }, near: true, t: J.hours });
      }
      case 'fish': {
        const spot = fishSpot(v, wp);
        if (!spot) return start(v, { k: 'idle', at: wp.id, spot: workSpot(v, wp), t: 0.8, short: true });
        // walk to the boathouse first, then row out to the water
        return start(v, { k: 'fish', at: wp.id, spot, via: workSpot(v, wp), t: J.hours });
      }
      case 'plot': {
        const cells = cellsOf(wp), c = cells[Math.floor(dice() * cells.length)], m = centre(c.x, c.z);
        return start(v, { k: 'work', at: wp.id, spot: { x: m.x + (dice() - 0.5) * 2, z: m.z + (dice() - 0.5) * 2, face: Math.floor(dice() * 4) }, t: J.hours });
      }
      case 'tidy': {
        const homes = [...new Set([...houseOf.values()])];
        if (!homes.length) return start(v, { k: 'work', at: wp.id, spot: workSpot(v, wp), t: 1 });
        const tid = (hid) => { const r = homeRooms(hid); return r.reduce((n, q) => n + q.tidy, 0) / Math.max(1, r.length); };
        homes.sort((a, b) => tid(a) - tid(b));
        const r = homeRooms(homes[0]).filter((q) => q.built);
        if (!r.length) return start(v, { k: 'work', at: wp.id, spot: workSpot(v, wp), t: 1 });
        const rr = r[Math.floor(dice() * r.length)];
        return start(v, { k: 'tidy', at: wp.id, house: homes[0], spot: centre(rr.x, rr.z), t: J.hours });
      }
      case 'watch': {
        const built = P.filter((p) => p.built && (isRoom(p) || PLOTS[p.t]));
        const p = built[Math.floor(dice() * built.length)] || wp;
        const sp = isRoom(p) ? (() => { const d = frontDoor(p.t, p.x, p.z, p.r); const o = { x: d.x + DIRS[d.side][0], z: d.z + DIRS[d.side][1] }; return inside(o.x, o.z) && walkable(o.x * 4 + 2, o.z * 4 + 2) ? centre(o.x, o.z) : workSpot(v, wp); })() : centre(p.x, p.z);
        return start(v, { k: 'watch', at: wp.id, spot: sp, t: J.hours });
      }
      default:
        return start(v, { k: 'work', at: wp.id, spot: workSpot(v, wp), t: J.hours });
    }
  }
  function workSpot(v, wp) {
    if (PLOTS[wp.t]) { const m = centre(wp.x, wp.z); return { x: m.x, z: m.z, face: 2 }; }
    const f = fixtures(wp).find((q) => q.use === 'work') || fixtures(wp)[0];
    if (!f) return centre(wp.x, wp.z);
    return useSpot(f);
  }
  // The nearest tree or rock of a kind that anyone can get beside (rowing counts), marks first.
  // Marked ones are worked wherever they stand — the player asked for those by name — so they
  // are scanned out of the marks themselves, not out of a box round the lodge.
  function findNature(v, wp, kind, reachR) {
    const o = { x: wp.x * CELL + 2, z: wp.z * CELL + 2 };   // the workplace cell's fine centre
    const claimed = new Set(V.filter((q) => q !== v && q.task && q.task.cell).map((q) => fi(q.task.cell.x, q.task.cell.z)));
    const beside = (x, z) => [0, 1, 2, 3].some((s) => {
      const nx = x + DIRS[s][0], nz = z + DIRS[s][1];
      return fin(nx, nz) && reachable(nx, nz) && !roomAt(nx >> 2, nz >> 2);
    });
    let best = null, bd = Infinity;
    for (const i of marks) {
      if (nature[i] !== kind || claimed.has(i)) continue;
      const x = i % FW, z = (i / FW) | 0;
      if (!beside(x, z)) continue;
      const score = Math.hypot(x - o.x, z - o.z) - 1000;
      if (score < bd) { bd = score; best = { x, z }; }
    }
    for (let z = Math.max(0, o.z - reachR); z <= Math.min(FH - 1, o.z + reachR); z++) for (let x = Math.max(0, o.x - reachR); x <= Math.min(FW - 1, o.x + reachR); x++) {
      const i = fi(x, z);
      if (nature[i] !== kind || claimed.has(i) || marks.has(i)) continue;
      if (!beside(x, z)) continue;
      const d = Math.hypot(x - o.x, z - o.z);
      if (d > reachR) continue;
      if (d < bd) { bd = d; best = { x, z }; }
    }
    return best;
  }
  // A fine cell for a sapling: land, clear, out of the village's way, and never where the
  // grown tree would cut any doorway off from the village.
  function plantCell(wp) {
    let treesNear = 0;
    const opts = [];
    const ox = wp.x * CELL + 2, oz = wp.z * CELL + 2;
    for (let z = Math.max(0, oz - PLANT_REACH); z <= Math.min(FH - 1, oz + PLANT_REACH); z++) for (let x = Math.max(0, ox - PLANT_REACH); x <= Math.min(FW - 1, ox + PLANT_REACH); x++) {
      const i = fi(x, z);
      if (nature[i] === N.TREE || nature[i] === N.SAPLING) { treesNear++; continue; }
      if (!world.landFine[i] || occ[(z >> 2) * GW + (x >> 2)] || nature[i] === N.ROCK) continue;
      if (Math.abs(x - ox) + Math.abs(z - oz) < 8) continue;   // clear of the lodge itself
      // never under or beside anything built: a tree grown in front of a doorway walls people in
      const bx = x >> 2, bz = z >> 2;
      let crowded = false;
      for (let dz = -1; dz <= 1 && !crowded; dz++) for (let dx = -1; dx <= 1 && !crowded; dx++) {
        const px = bx + dx, pz = bz + dz;
        if (inside(px, pz) && pieceAt(px, pz)) crowded = true;
      }
      if (crowded) continue;
      if (Math.hypot(x - GREEN.x * CELL - 2, z - GREEN.z * CELL - 2) < 20) continue;
      opts.push({ x, z, s: (nature[i] === N.STUMP ? -12 : 0) + Math.hypot(x - ox, z - oz) + hash2(x, z, S.day) * 8 });
    }
    if (treesNear >= PLANT_TARGET || !opts.length) return null;
    opts.sort((a, b) => a.s - b.s);
    // and never where the tree would cut anywhere off from the village
    const g = reach();
    let all = 0; for (let i = 0; i < g.length; i++) all += g[i];
    for (const o of opts.slice(0, 6)) if (reachCountWithout(o.x, o.z) >= all - (g[fi(o.x, o.z)] ? 1 : 0)) return o;
    return null;
  }
  // The fisher's water: the deepest there is to row to, else the nearest open water.
  // Deep means a fine cell of water DEEP_WATER or more from any bank.
  function fishSpot(v, wp) {
    const g = reach();
    const deep = [], open = [];
    for (let z = 0; z < FH; z++) for (let x = 0; x < FW; x++) {
      const i = z * FW + x;
      if (world.landFine[i] === 1 || g[i] !== 1) continue;   // only water the village can reach
      (world.waterDist[i] >= DEEP_WATER ? deep : open).push({ x, z });
    }
    const o = { x: wp.x * CELL + 2, z: wp.z * CELL + 2 };
    const byNear = (a, b) => Math.hypot(a.x - o.x, a.z - o.z) - Math.hypot(b.x - o.x, b.z - o.z);
    const a = fcellOf(v.x, v.z);
    let path = deep.length ? findPath(a.x, a.z, deep.sort(byNear).slice(0, 60)) : null;
    if (!path && open.length) path = findPath(a.x, a.z, open.sort(byNear).slice(0, 60));
    if (!path) return null;
    const e = path[path.length - 1];
    return fcentre(e.x, e.z);
  }

  // A stint of work, done.
  function stintDone(v, wp, task) {
    const J = JOBS[v.job];
    if (!J || !wp) return;
    switch (J.kind) {
      case 'plot': case 'craft':
        if (task.use) for (const [g, n] of Object.entries(task.use)) wp.inp[g] = Math.max(0, (wp.inp[g] || 0) - n);
        if (J.kind === 'craft' && !task.use) break;
        for (const [g, n] of Object.entries(J.make)) wp.out[g] = (wp.out[g] || 0) + n;
        break;
      case 'trees': {
        const i = fi(task.cell.x, task.cell.z);
        const list = atTree.get(i);
        if (nature[i] !== N.TREE || !list || !list.length) break;
        const t = nearestOf(list, v);
        list.splice(list.indexOf(t), 1);
        trees.splice(trees.indexOf(t), 1);
        if (!list.length) {
          atTree.delete(i);
          nature[i] = (atRock.get(i) || []).some((r) => r.left > 0) ? N.ROCK : N.STUMP;   // the felled tree frees its ground
          hp[i] = 0;
        }
        marks.delete(i);
        v.carry = { goods: { ...J.make }, to: 0 };
        S.natureV++; emit('nature');
        break;
      }
      case 'rocks': {
        const i = fi(task.cell.x, task.cell.z);
        const left = (atRock.get(i) || []).filter((r) => r.left > 0);
        if (nature[i] !== N.ROCK || !left.length) break;
        const r = nearestOf(left, v);
        r.left -= MINER_STINT;
        if (r.left <= 0) {
          const list = atRock.get(i);
          list.splice(list.indexOf(r), 1);
          rocks.splice(rocks.indexOf(r), 1);
          if (!list.length) {
            atRock.delete(i);
            nature[i] = (atTree.get(i) || []).length ? N.TREE : N.NONE;
            hp[i] = 0;
            marks.delete(i);
          }
        }
        v.carry = { goods: { ...J.make }, to: 0 };
        S.natureV++; emit('nature');
        break;
      }
      case 'plant': {
        if (!task.cell) break;
        const i = fi(task.cell.x, task.cell.z);
        if (occ[(task.cell.z >> 2) * GW + (task.cell.x >> 2)] || !world.landFine[i] || nature[i] === N.TREE || nature[i] === N.ROCK) break;
        nature[i] = N.SAPLING; hp[i] = 0; S.natureV++; emit('nature');
        break;
      }
      case 'fish':
        v.carry = { goods: { ...J.make }, to: 0 };   // the catch rides to the nearest store
        break;
      case 'tidy':
        for (const r of homeRooms(task.house)) r.tidy = 100;
        break;
      case 'cut': {
        const pool = V.filter((q) => q !== v);
        if (!pool.length) break;
        pool.sort((a, b) => (a.cut || 0) - (b.cut || 0));
        const q = pool[0];
        q.cut = S.day; q.look.hairdo = (q.look.hairdo + 1 + Math.floor(dice() * (HAIRDOS - 1))) % HAIRDOS;
        emit('toast', `${q.name} has a fresh haircut.`);
        break;
      }
      case 'trade': {
        const tradeable = GOOD_KEYS.filter((g) => g !== 'stew');
        const most = tradeable.reduce((a, b) => ((S.stock[b] || 0) > (S.stock[a] || 0) ? b : a));
        const least = tradeable.filter((g) => g !== most).reduce((a, b) => ((S.stock[b] || 0) < (S.stock[a] || 0) ? b : a));
        if ((S.stock[most] || 0) < 12) break;
        S.stock[most] -= 3; S.stock[least] = (S.stock[least] || 0) + 1;
        break;
      }
      case 'renown': case 'watch':   // no renown: the work just stands
        break;
    }
  }

  // Walk along the waypoints, on foot or by skiff as the leg asks.
  function walk(v, dt) {
    if (!v.way || !v.way.length) return true;
    const c = fcellOf(v.x, v.z);
    const mode = legMode(c.x, c.z) || 'walk';
    let left = (mode === 'row' ? ROW_SPEED : onPath(c.x, c.z) ? PATH_SPEED : WALK_SPEED) * dt;
    while (left > 0 && v.way.length) {
      const t = v.way[0];
      const dx = t.x - v.x, dz = t.z - v.z, d = Math.hypot(dx, dz);
      if (d > 1e-4) v.face = Math.atan2(dx, dz);
      if (d <= left) { v.x = t.x; v.z = t.z; v.way.shift(); left -= d; }
      else { v.x += dx / d * left; v.z += dz / d * left; left = 0; }
    }
    v.act = v.carry ? 'carry' : 'walk';
    if (!v.way.length) {
      if (v.lookAt) { v.face = Math.atan2(v.lookAt.x - v.x, v.lookAt.z - v.z); v.lookAt = null; }
      return true;
    }
    return false;
  }
  const faceAngle = (side) => [Math.PI, Math.PI / 2, 0, -Math.PI / 2][side & 3];

  // Run a villager's task for dt real seconds (hours: dt / SEC_PER_HOUR * warp).
  function runTask(v, dt, dh) {
    const t = v.task;
    if (!t) return decide(v);
    if (t.ph === 'go') {
      if (!walk(v, dt)) return;
      if (t.via) {   // the fisher stops at the boathouse before rowing out
        t.via = null;
        if (t.spot && !route(v, t.spot, !!t.near)) {
          v.way = [];
          v.task = { k: 'idle', ph: 'do', t: 0.5 };
          S.lost = (S.lost || 0) + 1;
        }
        return;
      }
      t.ph = 'do';
      if (t.spot && t.spot.face != null && !t.near) v.face = faceAngle(t.spot.face);
      arrive(v, t);
      return;
    }
    // doing it
    const sp = speedOf(v);
    switch (t.k) {
      case 'sleep':
        v.act = t.spot && t.spot.bed ? 'sleep' : 'doze';
        if (S.hour >= WAKE && S.hour < BED) { v.task = null; v.act = 'stand'; }
        return;
      case 'eat':
        v.act = t.spot && t.spot.home ? 'sit' : 'eat';
        t.t -= dh;
        if (t.t <= 0) { eat(v, t.spot); v.task = null; }
        return;
      case 'leisure':
        v.act = (t.spot && (t.spot.what === 'tavern' || t.spot.what === 'library' || t.spot.what === 'bench' || t.spot.what === 'parlour')) ? 'sit' : 'stand';
        if (t.spot && t.spot.what === 'tavern') v.night = S.day;
        if (t.spot && t.spot.what === 'library') v.read = S.day;
        if (S.hour >= BED || S.hour < WAKE) { v.task = null; }
        else if ((t.t -= dh) <= 0 && t.spot.what === 'green') v.task = null;
        return;
      case 'build': {
        const s = piece(t.site);
        v.act = 'build';
        if (!s || s.built) { v.task = null; return; }
        s.left -= dh * sp;
        t.t -= dh;
        if (s.left <= 0) { finishSite(s); v.task = null; return; }
        if (t.t <= 0 || !workTime(S.hour)) v.task = null;
        return;
      }
      case 'work': case 'fell': case 'plant': case 'tidy': case 'watch': case 'fish': {
        const wp = piece(t.at);
        if (!wp || !wp.built) { v.task = null; return; }
        v.act = t.k === 'watch' ? 'watch' : t.k === 'fish' ? 'fish' : t.k === 'fell' ? (JOBS[v.job].kind === 'rocks' ? 'mine' : 'chop') : t.k === 'tidy' ? 'sweep' : 'work';
        v.prog = 1 - t.t / (JOBS[v.job] ? JOBS[v.job].hours : 1);
        t.t -= dh * sp;
        if (t.t <= 0) { stintDone(v, wp, t); v.task = null; v.prog = 0; }
        return;
      }
      default:
        v.act = 'stand';
        t.t = (t.t == null ? 0.3 : t.t) - dh;
        if (t.t <= 0) v.task = null;
    }
  }
  // Arriving: the steps that happen the moment someone gets there.
  function arrive(v, t) {
    switch (t.k) {
      case 'eat': t.t = 0.4; break;
      case 'leisure': t.t = t.t || 1.5; break;
      case 'fetch': {
        const s = piece(t.site);
        const goods = {};
        for (const [g, n] of Object.entries(t.goods)) { const c = Math.min(n, S.stock[g] || 0); if (c > 0) { goods[g] = c; S.stock[g] -= c; } }
        v.task = null;
        if (s && sum(goods)) { v.carry = { goods, to: s.id }; startCarry(v); }
        break;
      }
      case 'fetchin': {
        const wp = piece(t.at);
        const goods = {};
        for (const [g, n] of Object.entries(t.goods)) { const c = Math.min(n, S.stock[g] || 0); if (c > 0) { goods[g] = c; S.stock[g] -= c; } }
        v.task = null;
        if (wp && sum(goods)) { v.carry = { goods, to: wp.id, inp: true }; start(v, { k: 'bringin', at: wp.id, spot: workSpot(v, wp) }); }
        else if (sum(goods)) give(goods);
        break;
      }
      case 'bringin': {
        const wp = piece(t.at);
        if (wp && v.carry) for (const [g, n] of Object.entries(v.carry.goods)) wp.inp[g] = (wp.inp[g] || 0) + n;
        else if (v.carry) give(v.carry.goods);
        v.carry = null; v.task = null;
        break;
      }
      case 'deliver': {
        const s = piece(t.site);
        if (s && !s.built && v.carry) {
          for (const [g, n] of Object.entries(v.carry.goods)) s.got[g] = (s.got[g] || 0) + n;
          v.carry = null; emit('sfx', 'drop');
        }
        v.task = null;
        break;
      }
      case 'store': {
        if (v.carry) {
          if (v.carry.inp) { const wp = piece(v.carry.to); if (wp) { for (const [g, n] of Object.entries(v.carry.goods)) wp.inp[g] = (wp.inp[g] || 0) + n; v.carry = null; } }
          if (v.carry) {
            const left = give(v.carry.goods);
            if (sum(left)) {
              const wp = v.work ? piece(v.work) : null;
              if (wp) for (const [g, n] of Object.entries(left)) wp.out[g] = (wp.out[g] || 0) + n;
              if (S.fullWarned !== S.day) { S.fullWarned = S.day; emit('toast', `No room for more ${Object.keys(left).map((g) => GOODS[g].name.toLowerCase()).join(' or ')}: build another barn.`); }
            }
            v.carry = null;
          }
        }
        v.task = null;
        break;
      }
      default: break;
    }
  }

  // A chat when two people at a loose end meet.
  function chats() {
    const loose = V.filter((v) => v.task && v.task.ph === 'do' && ['leisure', 'potter', 'idle'].includes(v.task.k));
    for (let i = 0; i < loose.length; i++) for (let j = i + 1; j < loose.length; j++) {
      const a = loose[i], b = loose[j];
      if (Math.hypot(a.x - b.x, a.z - b.z) > CHAT_RANGE * 1.6) continue;
      if (a.chat[b.id] === S.day) continue;
      befriend(a, b, 8);
      a.chat[b.id] = b.chat[a.id] = S.day;
      a.face = Math.atan2(b.x - a.x, b.z - a.z); b.face = Math.atan2(a.x - b.x, a.z - b.z);
      a.act = b.act = 'talk';
      a.task.t = Math.max(a.task.t || 0, 0.3); b.task.t = Math.max(b.task.t || 0, 0.3);
      a.talkT = b.talkT = 0.3;
    }
  }
  function befriend(a, b, n) {
    a.rel[b.id] = Math.max(-50, Math.min(100, (a.rel[b.id] || 0) + n));
    b.rel[a.id] = Math.max(-50, Math.min(100, (b.rel[a.id] || 0) + n));
  }

  // Once a day, at dawn: saplings grow, stumps rot away, homes get untidy, housemates and
  // workmates warm.
  function dawn() {
    for (let i = 0; i < nature.length; i++) {
      if (nature[i] === N.SAPLING) { hp[i] += 24; if (hp[i] >= SAPLING_HOURS) growTree(i); }
      else if (nature[i] === N.STUMP) { hp[i] += 24; if (hp[i] >= STUMP_HOURS) { nature[i] = N.NONE; hp[i] = 0; } }
    }
    S.natureV++; emit('nature');
    for (const p of P) if (isRoom(p) && ROOMS[p.t].kind === 'home') p.tidy = Math.max(0, p.tidy - TIDY_DECAY);
    for (let i = 0; i < V.length; i++) for (let j = i + 1; j < V.length; j++) {
      const a = V[i], b = V[j];
      const ha = a.bed ? household(piece(a.bed.id)) : 0, hb = b.bed ? household(piece(b.bed.id)) : 0;
      if (ha && ha === hb) befriend(a, b, 3);
      else if (a.work && a.work === b.work) befriend(a, b, 2);
    }
    emit('save');
  }
  // A sapling the forester planted becomes a tree on the fine cell it stood on.
  function growTree(i) {
    const x = i % FW, z = (i / FW) | 0;
    nature[i] = N.TREE; hp[i] = 0;
    const h = hash2(x, z, S.seed + 7);
    addTree({ x: x + 0.5, z: z + 0.5, kind: h < 0.4 ? 'oak' : h < 0.75 ? 'birch' : 'pine', s: 0.9 + hash2(x, z, S.seed + 11) * 0.3 });
  }
  // The evening notice: what the village is short of.
  function notice() {
    const out = [];
    const meals = FOODS.reduce((n, g) => n + (S.stock[g] || 0), 0);
    if (V.length && meals < V.length * 2 * 2) out.push(`Food for about ${Math.floor(meals / Math.max(1, V.length * 2))} day${meals < V.length * 4 ? '' : 's'}: lay out a field, or give someone a farmer's place.`);
    if (V.length > wells() * SINGLES.well.serves) out.push(wells() ? 'Short of water: build another well.' : 'No well yet: everyone is a little glum.');
    const homeless = V.filter((v) => !v.bed).length;
    if (homeless) out.push(`${homeless} sleeping by the green: build a bedroom.`);
    const idle = V.filter((v) => !v.job || !v.work).length;
    if (idle && !sites().length) out.push(`${idle} with nothing to do: give them a trade, or lay something out to build.`);
    const full = GOOD_KEYS.filter((g) => (S.stock[g] || 0) >= capacity() - 2);
    if (full.length) out.push(`No room for more ${full.map((g) => GOODS[g].name.toLowerCase()).join(', ')}: build another barn.`);
    S.notice = out;
    emit('notice', out);
  }

  // ---------- the step ----------
  function step(dt) {
    // the small hours go fast once everyone is abed
    const night = S.hour >= BED || S.hour < WAKE;
    const allAsleep = V.length > 0 && V.every((v) => v.act === 'sleep' || v.act === 'doze');
    S.warp = night && allAsleep ? NIGHT_SPEED : 1;
    const gdt = dt * S.warp;
    const dh = gdt / SEC_PER_HOUR;
    const before = S.hour;
    S.hour += dh;
    if (S.hour >= 24) { S.hour -= 24; S.day++; }
    if (before < WAKE && S.hour >= WAKE) dawn();
    if (before < SUPPER + 1 && S.hour >= SUPPER + 1 && S.lastNotice !== S.day) { S.lastNotice = S.day; notice(); }
    // hourly: moods
    if (Math.floor(before) !== Math.floor(S.hour) || dirty) { for (const v of V) v.mood = moodOf(v).mood; dirty = false; }
    for (const v of V) {
      if (v.talkT > 0) { v.talkT -= dh; if (v.talkT <= 0 && v.act === 'talk') v.act = 'stand'; }
      if (v.talkT > 0) continue;
      runTask(v, gdt, dh);
      // afloat on a water leg (the view draws a skiff under them); dry on a bridge
      const c = fcellOf(v.x, v.z);
      v.afloat = legMode(c.x, c.z) === 'row';
    }
    if (Math.floor(before * 4) !== Math.floor(S.hour * 4)) chats();
  }

  // ---------- new game, save and restore ----------
  function loadNature() {
    nature.fill(0); hp.fill(0); marks.clear();
    trees.length = 0; rocks.length = 0; atTree.clear(); atRock.clear();
    for (const t of world.trees) addTree({ x: t.x, z: t.z, kind: t.kind, s: t.s });
    for (const r of world.rocks) addRock({ x: r.x, z: r.z, s: r.s, left: r.left });
    clearGreen();
  }
  function newGame(seed) {
    S.seed = seed >>> 0;
    S.day = 1; S.hour = 8; S.nextId = 1; S.notice = null; S.lastNotice = 0;
    S.lost = 0; S.lostWhy = []; S.fullWarned = 0;
    S.stock = {}; for (const g of GOOD_KEYS) S.stock[g] = 0;
    Object.assign(S.stock, START_STOCK);
    P.length = 0; V.length = 0; edges.clear();
    world = createWorld({ rnd: streamFor(S.seed, 'land') });
    GREEN.x = world.green.x; GREEN.z = world.green.z;
    loadNature();
    // no wagon any more: the green itself is the store until barns take the load
    reindex();
    assignWork();
    S.layoutV++; S.natureV++;
    emit('layout'); emit('nature');
  }
  function serialize() {
    const hps = [];
    for (let i = 0; i < hp.length; i++) if (hp[i]) hps.push([i, Math.round(hp[i] * 100) / 100]);
    return {
      v: 2, seed: S.seed, day: S.day, hour: Math.round(S.hour * 1e4) / 1e4,
      stock: { ...S.stock }, nextId: S.nextId, lastNotice: S.lastNotice, lost: S.lost || 0,
      pieces: P.map((p) => ({ id: p.id, t: p.t, x: p.x, z: p.z, r: p.r, w: p.w, h: p.h, built: p.built, got: p.got, left: Math.round(p.left * 1e4) / 1e4, decor: p.decor, out: p.out, inp: p.inp, tidy: Math.round(p.tidy * 100) / 100 })),
      edges: [...edges.entries()].sort(),
      people: V.map((v) => ({ id: v.id, name: v.name, job: v.job, work: v.work, bed: v.bed, look: v.look,
        x: Math.round(v.x * 1000) / 1000, z: Math.round(v.z * 1000) / 1000, face: Math.round(v.face * 1000) / 1000,
        ate: Math.round(v.ate * 1e4) / 1e4, lunch: v.lunch, supper: v.supper, fine: v.fine, dined: v.dined, night: v.night, read: v.read, cut: v.cut,
        rel: v.rel, chat: v.chat, carry: v.carry })),
      nature: Array.from(nature).join(''), hp: hps, marks: [...marks].sort((a, b) => a - b),
      trees: trees.map((t) => [Math.round(t.x * 10) / 10, Math.round(t.z * 10) / 10, t.kind, Math.round(t.s * 100) / 100]),
      rocks: rocks.map((r) => [Math.round(r.x * 10) / 10, Math.round(r.z * 10) / 10, Math.round(r.s * 100) / 100, r.left]),
    };
  }
  function restore(d) {
    if (!d || d.v !== 2) return false;
    S.seed = d.seed >>> 0;
    world = createWorld({ rnd: streamFor(S.seed, 'land') });
    GREEN.x = world.green.x; GREEN.z = world.green.z;
    S.day = d.day; S.hour = d.hour; S.nextId = d.nextId; S.lastNotice = d.lastNotice || 0;
    S.lost = d.lost || 0; S.lostWhy = []; S.fullWarned = 0;
    S.stock = {}; for (const g of GOOD_KEYS) S.stock[g] = d.stock[g] || 0;
    S.notice = null;
    nature.fill(0); hp.fill(0); marks.clear();
    trees.length = 0; rocks.length = 0; atTree.clear(); atRock.clear();
    for (const [x, z, kind, s] of d.trees || []) addTree({ x, z, kind, s });
    for (const [x, z, s, left] of d.rocks || []) addRock({ x, z, s, left });
    const ns = d.nature || '';
    for (let i = 0; i < nature.length && i < ns.length; i++) nature[i] = +ns[i];
    // the woods stand for themselves; the string only carries saplings and stumps
    for (let i = 0; i < nature.length; i++) {
      if ((atTree.get(i) || []).length) nature[i] = N.TREE;
      else if ((atRock.get(i) || []).some((r) => r.left > 0)) nature[i] = N.ROCK;
      else if (nature[i] === N.TREE) nature[i] = N.STUMP;
      else if (nature[i] === N.ROCK) nature[i] = N.NONE;
    }
    hp.fill(0); for (const [i, n] of d.hp || []) hp[i] = n;
    for (const i of d.marks || []) marks.add(i);
    P.length = 0;
    for (const p of d.pieces) P.push({ decor: [], out: {}, inp: {}, got: {}, tidy: 100, r: 0, left: 0, ...JSON.parse(JSON.stringify(p)) });
    edges.clear(); for (const [k, v] of d.edges) edges.set(k, v);
    V.length = 0;
    for (const q of d.people) V.push({ ...JSON.parse(JSON.stringify(q)), afloat: false, mood: 60, act: 'stand', task: null, way: [], prog: 0, talkT: 0 });
    reindex();
    for (const v of V) v.mood = moodOf(v).mood;
    S.layoutV++; S.natureV++;
    emit('layout'); emit('nature');
    return true;
  }

  // ---------- reading the state ----------
  function walls() {
    const out = [];
    const seenE = new Set();
    for (const p of P) {
      if (!isRoom(p)) continue;
      for (const c of cellsOf(p)) for (let s = 0; s < 4; s++) {
        const key = edgeKey(c.x, c.z, s);
        if (seenE.has(key)) continue;
        const nb = anyRoomAt(c.x + DIRS[s][0], c.z + DIRS[s][1]);
        if (nb === p) continue;
        seenE.add(key);
        const rank = { home: 0, work: 1, castle: 2 };
        const kinds = [p, nb].filter(Boolean).map((r) => ROOMS[r.t].kind);
        const look = kinds.reduce((a, b) => (rank[b] > rank[a] ? b : a));
        const both = [p, nb].filter(Boolean);
        // a wall rises with the slowest of the rooms it belongs to
        const rise = Math.min(...both.map((r) => (r.built ? 1 : Math.max(0, 1 - r.left / specOf(r.t).work) * (delivered(r) ? 1 : 0.15))));
        out.push({ key, ...edgeCells(key), open: edges.get(key) || null, look, rise, rooms: both.map((r) => r.id) });
      }
    }
    return out;
  }
  const stats = () => ({
    day: S.day, hour: S.hour, people: V.length, beds: beds().length,
    stock: { ...S.stock }, total: stockTotal(), cap: capacity(), sites: sites().length, wells: wells(), warp: S.warp,
  });
  const text = () => JSON.stringify({ ...stats(),
    V: V.map((v) => `${v.name}:${v.job || '-'}:${v.task ? v.task.k + '/' + v.task.ph : '-'}${v.afloat ? '~' : ''}:${Math.round(v.mood)}`) });

  if (saved) { if (!restore(saved)) newGame(1); } else newGame(1);

  return {
    S, P, V, nature, hp, marks, edges, trees, rocks, GREEN,
    get world() { return world; },   // live: newGame and restore swap the world out
    newGame, serialize, restore, step, seedDice: (n) => { dice = mulberry32(n); },
    fits, place, plotFits, paint, remove, mark, edgeFits, setEdge, clearEdge, furnish, unfurnish, freeSlots, slots,
    placePerson, setTrade, dismiss, openings, room, moodOf, comfort, household, homeRooms,
    piece, pieceAt, cellsOf, fixtures, useSpot, walls, walkable, rowable, reachable, reachCell, findPath, fishSpot,
    stats, text, siteNeeds, delivered, jobsAt, unlocked, capacity, stockTotal, frontDoor,
  };
}
