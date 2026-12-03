/* Hearthvale: the village itself, with no page access, so the tests run whole weeks of it in Node.

     const w = createHearthvale({ rnd, on })
       rnd   the dice for the villagers' choices; w.seedDice(n) swaps in a seeded one. The
             valley is always generated from its seed (w.newGame(seed)), which the URL carries.
       on    on(event, data):
               'sfx' name              a sound
               'toast' text            a short line for the player
               'notice' [lines]        the evening notice: what the village is short of
               'layout'                rooms, walls or deco changed (the view rebuilds)
               'nature'                a tree or rock changed
               'save'                  a good moment to save (w.serialize())

   The valley is GW x GH cells of CELL world units. Rooms snap onto cells; their walls run
   along cell edges, with openings (arches) and windows kept per edge. Anything you lay out
   starts as a site; villagers carry the logs and stone over from the barn and raise it.
   People are placed by you, one to a free bed. Time is whatever step(dt) is given: dt in
   real seconds, SEC_PER_HOUR of them to a village hour. */

import {
  CELL, GW, GH, WALL_T, DOOR_W, DIRS, GOODS, GOOD_KEYS, FOODS, ROOMS, PLOTS, PLOT_MIN, SINGLES, FURN,
  FURN_KEYS, COMFORT_EACH, JOBS, JOB_KEYS, LOOKS, HAIR, SKIN, HAIRDOS, NAMES, FIXSIZE, FLAT,
  footprint, toWorld, turnSide, frontDoor, edgeKey, edgeCells, specOf,
} from './pieces.js';
import { mulberry32, streamFor, hash2, hashString } from '../lib/rng.js';

// ---------- constants ----------
export const SEC_PER_HOUR = 30;          // real seconds in a village hour: a day is about nine minutes
export const NIGHT_SPEED = 8;            // the small hours go this much faster once everyone is abed
export const WAKE = 6, WORK = 7.5, LUNCH = 12, BACK = 13, BUILD_END = 14, SUPPER = 18, BED = 22;
const WALK_SPEED = 2.6, PATH_SPEED = 3.4, PLAYER_SPEED = 4.6;
const CARRY = 6;                         // what anyone carries at once
const CART_STORE = 50;                   // what the cart holds of each good before there is a barn
const START_STOCK = { logs: 34, stone: 14, grain: 30 };
const SAPLING_HOURS = 48, STUMP_HOURS = 96, ROCK_STONE = 8;
const TREE_REACH = 9, ROCK_REACH = 11, PLANT_REACH = 5, PLANT_TARGET = 14;
const HUNGRY_AFTER = 20;                 // hours without a meal before anyone is hungry (supper to lunch is 18)
const TIDY_DECAY = 22;                   // a home's tidiness lost a day
const CHAT_RANGE = 2.2;
const RENOWN_STINT = 0.25;               // renown for each stint of work; a finished room is worth 2

export const N = { NONE: 0, TREE: 1, SAPLING: 2, STUMP: 3, ROCK: 4 };

export function createHearthvale({ rnd = Math.random, on = () => {} } = {}) {
  let dice = rnd;
  const emit = (e, d) => { try { on(e, d); } catch (err) { /* the page's problem, not the sim's */ } };

  // ---------- state ----------
  const ground = new Uint8Array(GW * GH);       // 0 grass, 1 water
  const nature = new Uint8Array(GW * GH);       // N.*
  const hp = new Float32Array(GW * GH);         // a rock's stone left, a sapling's or stump's hours
  const occ = new Int32Array(GW * GH);          // id of the piece on a cell (0: none)
  const marks = new Set();                      // trees and rocks marked for clearing
  const edges = new Map();                      // edgeKey -> 'arch' | 'window'
  const P = [];                                 // every piece: rooms, plots, singles, the cart
  const V = [];                                 // the villagers
  const S = {
    seed: 1, day: 1, hour: 8, renown: 0, stock: {}, nextId: 1,
    walker: 0,                                  // the villager you are walking as (0: none)
    layoutV: 0, natureV: 0, warp: 1, notice: null, lastNotice: 0,
  };
  let byId = new Map(), houseOf = new Map(), colliders = null, dirty = true;

  const idx = (x, z) => z * GW + x;
  const inside = (x, z) => x >= 0 && z >= 0 && x < GW && z < GH;
  const cellOf = (wx, wz) => ({ x: Math.floor(wx / CELL), z: Math.floor(wz / CELL) });
  const centre = (x, z) => ({ x: (x + 0.5) * CELL, z: (z + 0.5) * CELL });
  const piece = (id) => byId.get(id) || null;
  const pieceAt = (x, z) => (inside(x, z) && occ[idx(x, z)] ? piece(occ[idx(x, z)]) : null);
  const isRoom = (p) => !!(p && ROOMS[p.t]);
  const roomAt = (x, z) => { const p = pieceAt(x, z); return isRoom(p) && p.built ? p : null; };
  const anyRoomAt = (x, z) => { const p = pieceAt(x, z); return isRoom(p) ? p : null; };
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const GREEN = { x: Math.floor(GW * 0.32), z: Math.floor(GH * 0.5) };

  // ---------- the valley ----------
  // Value noise from hash2 on a lattice, so the woods come in clumps.
  function vnoise(x, z, scale, k) {
    const fx = x / scale, fz = z / scale, ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz;
    const s = (t) => t * t * (3 - 2 * t);
    const a = hash2(ix, iz, k), b = hash2(ix + 1, iz, k), c = hash2(ix, iz + 1, k), d = hash2(ix + 1, iz + 1, k);
    return (a + (b - a) * s(tx)) + ((c + (d - c) * s(tx)) - (a + (b - a) * s(tx))) * s(tz);
  }
  function genValley(seed) {
    const r = streamFor(seed, 'valley');
    const k1 = hashString(seed + '|trees') & 0xffff, k2 = hashString(seed + '|rocks') & 0xffff;
    ground.fill(0); nature.fill(0); hp.fill(0); marks.clear();
    // the river winds down the valley, two cells wide, east of the green
    let rx = Math.floor(GW * 0.68 + r() * 6 - 3);
    const riverX = [];
    for (let z = 0; z < GH; z++) {
      if (z > 0 && r() < 0.42) rx += r() < 0.5 ? -1 : 1;
      rx = Math.max(Math.floor(GW * 0.55), Math.min(GW - 4, rx));
      riverX.push(rx);
      ground[idx(rx, z)] = 1; ground[idx(rx + 1, z)] = 1;
      if (z > 0 && riverX[z - 1] !== rx) ground[idx(riverX[z - 1], z)] = 1;   // no diagonal leaks
    }
    for (let z = 0; z < GH; z++) for (let x = 0; x < GW; x++) {
      const i = idx(x, z);
      if (ground[i]) continue;
      const dg = Math.hypot(x - GREEN.x, z - GREEN.z);
      if (dg < 5.5) continue;
      const t = vnoise(x, z, 5, k1) * 0.75 + vnoise(x, z, 2, k1 + 7) * 0.25;
      const q = vnoise(x, z, 4, k2) * 0.8 + vnoise(x, z, 1.5, k2 + 3) * 0.2;
      if (q > 0.7 || r() < 0.008) { nature[i] = N.ROCK; hp[i] = ROCK_STONE; }
      else if (t > 0.56 || r() < 0.03) nature[i] = N.TREE;
    }
    // make sure there is wood and stone within reach of the green
    const ring = (lo, hi, kind, want) => {
      let have = 0;
      for (let z = 0; z < GH; z++) for (let x = 0; x < GW; x++) {
        const d = Math.hypot(x - GREEN.x, z - GREEN.z);
        if (d >= lo && d <= hi && nature[idx(x, z)] === kind) have++;
      }
      for (let tries = 0; have < want && tries < 4000; tries++) {
        const a = r() * Math.PI * 2, d = lo + r() * (hi - lo);
        const x = Math.round(GREEN.x + Math.cos(a) * d), z = Math.round(GREEN.z + Math.sin(a) * d);
        if (!inside(x, z) || ground[idx(x, z)] || nature[idx(x, z)]) continue;
        nature[idx(x, z)] = kind; if (kind === N.ROCK) hp[idx(x, z)] = ROCK_STONE; have++;
      }
    };
    ring(6, 10, N.TREE, 18);
    ring(6, 12, N.ROCK, 6);
    return riverX;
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
    colliders = null;
    dirty = true;
  }
  function cellsOf(p) {
    if (ROOMS[p.t]) return footprint(p.t, p.x, p.z, p.r);
    if (PLOTS[p.t]) { const out = []; for (let dz = 0; dz < p.h; dz++) for (let dx = 0; dx < p.w; dx++) out.push({ x: p.x + dx, z: p.z + dz }); return out; }
    return [{ x: p.x, z: p.z }];
  }
  const household = (p) => (p ? houseOf.get(p.id) || 0 : 0);
  const homeRooms = (hid) => (hid ? P.filter((q) => houseOf.get(q.id) === hid) : []);

  // ---------- stock ----------
  // Storage is per good: the cart holds CART_STORE of each, every barn ROOMS.barn.store more,
  // so a busy miner can fill the stone and still leave room for the grain.
  const stockTotal = () => GOOD_KEYS.reduce((n, g) => n + (S.stock[g] || 0), 0);
  const stores = () => P.filter((p) => p.built && (p.t === 'cart' || p.t === 'barn'));
  const capacity = () => stores().reduce((n, p) => n + (p.t === 'cart' ? CART_STORE : ROOMS.barn.store), 0);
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
  // where you stand to put things in a store: in front of the cart, or inside a barn's door
  function storePoint(p) {
    if (p.t === 'cart') return { x: (p.x + 0.5) * CELL, z: (p.z + 1.35) * CELL };
    const d = frontDoor(p.t, p.x, p.z, p.r);
    return centre(d.x, d.z);
  }
  function nearestStore(from) {
    let best = null, bd = Infinity;
    for (const s of stores()) { const pt = storePoint(s); const d = dist(from, pt); if (d < bd) { bd = d; best = pt; } }
    return best;
  }

  // ---------- walkability and walls ----------
  function walkable(x, z) {
    if (!inside(x, z)) return false;
    const i = idx(x, z), p = occ[i] ? piece(occ[i]) : null;
    if (ground[i] === 1 && !(p && p.t === 'bridge')) return false;
    if (nature[i] === N.TREE || nature[i] === N.ROCK) return false;
    if (!p) return true;
    if (p.t === 'cart') return false;
    if (p.t === 'well') return !p.built;
    const s = SINGLES[p.t];
    if (s && s.blocks) return false;
    return true;
  }
  // a wall stands on an edge when a built room is on one side and not the same room on the other
  function wallOn(x, z, side) {
    const a = roomAt(x, z), b = roomAt(x + DIRS[side][0], z + DIRS[side][1]);
    return !!(a || b) && a !== b;
  }
  function edgeOpen(x, z, side) {
    if (!wallOn(x, z, side)) return true;
    return edges.get(edgeKey(x, z, side)) === 'arch';
  }
  // Which cells can be walked to from the cart, cached until the layout or the trees change.
  let reachKey = '', reachGrid = null;
  function reach() {
    const key = S.layoutV + ':' + S.natureV;
    if (reachKey === key && reachGrid) return reachGrid;
    reachKey = key;
    reachGrid = new Uint8Array(GW * GH);
    const cart = P.find((p) => p.t === 'cart');
    const start = cart ? cellOf(storePoint(cart).x, storePoint(cart).z) : GREEN;
    const q = [start];
    if (inside(start.x, start.z)) reachGrid[idx(start.x, start.z)] = 1;
    while (q.length) {
      const c = q.pop();
      for (let s = 0; s < 4; s++) {
        const nx = c.x + DIRS[s][0], nz = c.z + DIRS[s][1];
        if (!inside(nx, nz) || reachGrid[idx(nx, nz)] || !walkable(nx, nz) || nature[idx(nx, nz)] === N.SAPLING || !edgeOpen(c.x, c.z, s)) continue;
        reachGrid[idx(nx, nz)] = 1; q.push({ x: nx, z: nz });
      }
    }
    return reachGrid;
  }
  // The cells reachable from the cart if `solid` cells (a set of indices) were blocked too:
  // a tree about to be planted, or the room about to be built (its own floor will be walled).
  function floodWithout(solid) {
    const g = new Uint8Array(GW * GH);
    const cart = P.find((p) => p.t === 'cart');
    const start = cart ? cellOf(storePoint(cart).x, storePoint(cart).z) : GREEN;
    if (!inside(start.x, start.z)) return { g, n: 0 };
    const q = [start]; g[idx(start.x, start.z)] = 1;
    let n = 1;
    while (q.length) {
      const c = q.pop();
      for (let s = 0; s < 4; s++) {
        const nx = c.x + DIRS[s][0], nz = c.z + DIRS[s][1];
        if (!inside(nx, nz) || g[idx(nx, nz)] || solid.has(idx(nx, nz)) || !walkable(nx, nz) || nature[idx(nx, nz)] === N.SAPLING || !edgeOpen(c.x, c.z, s)) continue;
        g[idx(nx, nz)] = 1; n++; q.push({ x: nx, z: nz });
      }
    }
    return { g, n };
  }
  // the cell outside every doorway that leads out of a room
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
  const reachCountWithout = (bx, bz) => floodWithout(new Set([idx(bx, bz)])).n;
  const reachable = (x, z) => inside(x, z) && reach()[idx(x, z)] === 1;
  // a cell you can stand beside (or on), from the cart
  const besideReach = (x, z) => reachable(x, z) || [0, 1, 2, 3].some((s) => reachable(x + DIRS[s][0], z + DIRS[s][1]));
  const onPath = (x, z) => { const p = pieceAt(x, z); return !!(p && (p.t === 'path' || p.t === 'bridge')); };

  // A* over cells: four ways everywhere, diagonals only out in the open.
  const gScore = new Float32Array(GW * GH), came = new Int32Array(GW * GH), seen = new Int32Array(GW * GH);
  let stamp = 0;
  function findPath(sx, sz, goals) {
    if (!inside(sx, sz)) return null;
    const goalSet = new Set(goals.map((g) => idx(g.x, g.z)));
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
    const hEst = (x, z) => { let b = Infinity; for (const [gx, gz] of gl) { const d = Math.max(Math.abs(gx - x), Math.abs(gz - z)) * 0.6; if (d < b) b = d; } return b; };
    const s0 = idx(sx, sz);
    seen[s0] = stamp; gScore[s0] = 0; came[s0] = -1;
    push(s0, hEst(sx, sz));
    let found = -1, guard = 0;
    while (heap.length && guard++ < 20000) {
      const n = pop();
      if (goalSet.has(n)) { found = n; break; }
      const x = n % GW, z = (n / GW) | 0, g0 = gScore[n];
      const open = roomAt(x, z) == null;
      for (let s = 0; s < 4; s++) {
        const nx = x + DIRS[s][0], nz = z + DIRS[s][1];
        if (!inside(nx, nz)) continue;
        const m = idx(nx, nz);
        if (!walkable(nx, nz) && !goalSet.has(m)) continue;
        if (!edgeOpen(x, z, s)) continue;
        const g = g0 + (onPath(nx, nz) ? 0.6 : 1);
        if (seen[m] !== stamp || g < gScore[m]) { seen[m] = stamp; gScore[m] = g; came[m] = n; push(m, g + hEst(nx, nz)); }
      }
      if (!open) continue;
      for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const nx = x + dx, nz = z + dz;
        if (!inside(nx, nz) || !walkable(nx, nz) || !walkable(x + dx, z) || !walkable(x, z + dz)) continue;
        if (roomAt(nx, nz) || roomAt(x + dx, z) || roomAt(x, z + dz)) continue;
        const m = idx(nx, nz);
        const g = g0 + (onPath(nx, nz) ? 0.85 : 1.414);
        if (seen[m] !== stamp || g < gScore[m]) { seen[m] = stamp; gScore[m] = g; came[m] = n; push(m, g + hEst(nx, nz)); }
      }
    }
    if (found < 0) return null;
    const out = [];
    for (let n = found; n !== -1; n = came[n]) out.push({ x: n % GW, z: (n / GW) | 0 });
    return out.reverse();
  }
  // Set a villager walking to a point. Returns false if there is no way there.
  function route(v, pt, near = false) {
    const a = cellOf(v.x, v.z), b = cellOf(pt.x, pt.z);
    let goals = [b];
    if (near || !walkable(b.x, b.z)) {
      // stand beside it: any open neighbour that can step onto/next to it
      goals = [];
      for (let s = 0; s < 4; s++) {
        const nx = b.x + DIRS[s][0], nz = b.z + DIRS[s][1];
        if (walkable(nx, nz) && edgeOpen(nx, nz, (s + 2) & 3)) goals.push({ x: nx, z: nz });
      }
      if (walkable(b.x, b.z)) goals.push(b);
      if (!goals.length) return false;
    }
    if (a.x === b.x && a.z === b.z && !near) { v.way = [pt]; return true; }
    const path = findPath(Math.max(0, Math.min(GW - 1, a.x)), Math.max(0, Math.min(GH - 1, a.z)), goals);
    if (!path) return false;
    const way = path.map((c) => centre(c.x, c.z));
    const end = path[path.length - 1];
    if (!near || (end.x === b.x && end.z === b.z)) way.push(pt);
    else {
      // stop at the side of the goal cell, facing it
      const c = centre(end.x, end.z), t = centre(b.x, b.z);
      way.push({ x: c.x + (t.x - c.x) * 0.3, z: c.z + (t.z - c.z) * 0.3 });
    }
    v.way = way;
    v.lookAt = near ? centre(b.x, b.z) : null;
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

  // ---------- colliders (for walking as someone) ----------
  function buildColliders() {
    const boxes = [];
    const seenEdge = new Set();
    for (const p of P) {
      if (isRoom(p) && p.built) {
        for (const c of cellsOf(p)) for (let s = 0; s < 4; s++) {
          if (!wallOn(c.x, c.z, s)) continue;
          const key = edgeKey(c.x, c.z, s);
          if (seenEdge.has(key)) continue;
          seenEdge.add(key);
          const { mid, vert } = edgeCells(key);
          const open = edges.get(key) === 'arch';
          const half = CELL / 2, t = WALL_T / 2 + 0.02;
          const segs = open ? [[-half, -DOOR_W / 2], [DOOR_W / 2, half]] : [[-half, half]];
          for (const [a, b] of segs) {
            if (vert) boxes.push({ x0: mid.x - t, x1: mid.x + t, z0: mid.z + a, z1: mid.z + b });
            else boxes.push({ x0: mid.x + a, x1: mid.x + b, z0: mid.z - t, z1: mid.z + t });
          }
        }
        for (const f of fixtures(p)) if (!FLAT.has(f.k)) boxes.push({ x0: f.x - f.sx / 2, x1: f.x + f.sx / 2, z0: f.z - f.sz / 2, z1: f.z + f.sz / 2, fix: f });
      }
    }
    for (let z = 0; z < GH; z++) for (let x = 0; x < GW; x++) {
      const i = idx(x, z), p = occ[i] ? piece(occ[i]) : null;
      const c = centre(x, z);
      if (ground[i] === 1 && !(p && p.t === 'bridge')) boxes.push({ x0: x * CELL, x1: (x + 1) * CELL, z0: z * CELL, z1: (z + 1) * CELL });
      else if (nature[i] === N.TREE) boxes.push({ circle: true, x: c.x, z: c.z, r: 0.55 });
      else if (nature[i] === N.ROCK) boxes.push({ circle: true, x: c.x, z: c.z, r: 1.3 });
      else if (p && (p.t === 'cart' || (p.t === 'well' && p.built))) boxes.push({ circle: true, x: c.x, z: c.z, r: p.t === 'cart' ? 1.5 : 1.0 });
      else if (p && (p.t === 'lamp')) boxes.push({ circle: true, x: c.x, z: c.z, r: 0.3 });
      else if (p && p.t === 'fence') boxes.push({ x0: c.x - 1.9, x1: c.x + 1.9, z0: c.z - 0.15, z1: c.z + 0.15 });
    }
    // bucket them by cell for quick lookups
    const grid = new Map();
    const put = (b, x0, z0, x1, z1) => {
      for (let z = Math.floor(z0 / CELL); z <= Math.floor(z1 / CELL); z++) for (let x = Math.floor(x0 / CELL); x <= Math.floor(x1 / CELL); x++) {
        const k = x + ',' + z; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(b);
      }
    };
    for (const b of boxes) b.circle ? put(b, b.x - b.r, b.z - b.r, b.x + b.r, b.z + b.r) : put(b, b.x0, b.z0, b.x1, b.z1);
    colliders = grid;
  }
  function collide(pos, r = 0.35) {
    if (!colliders) buildColliders();
    for (let pass = 0; pass < 3; pass++) {
      const cx = Math.floor(pos.x / CELL), cz = Math.floor(pos.z / CELL);
      const seenB = new Set();
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        for (const b of colliders.get((cx + dx) + ',' + (cz + dz)) || []) {
          if (seenB.has(b)) continue; seenB.add(b);
          if (b.circle) {
            const ddx = pos.x - b.x, ddz = pos.z - b.z, d = Math.hypot(ddx, ddz), m = b.r + r;
            if (d < m && d > 1e-6) { pos.x = b.x + ddx / d * m; pos.z = b.z + ddz / d * m; }
          } else {
            const qx = Math.max(b.x0, Math.min(pos.x, b.x1)), qz = Math.max(b.z0, Math.min(pos.z, b.z1));
            const ddx = pos.x - qx, ddz = pos.z - qz, d = Math.hypot(ddx, ddz);
            if (d < r) {
              if (d > 1e-6) { pos.x = qx + ddx / d * r; pos.z = qz + ddz / d * r; }
              else {
                // the centre is inside the box: push out the shortest way
                const opts = [[b.x0 - r - pos.x, 0], [b.x1 + r - pos.x, 0], [0, b.z0 - r - pos.z], [0, b.z1 + r - pos.z]];
                opts.sort((a, c) => Math.abs(a[0] + a[1]) - Math.abs(c[0] + c[1]));
                pos.x += opts[0][0]; pos.z += opts[0][1];
              }
            }
          }
        }
      }
    }
    pos.x = Math.max(0.4, Math.min(GW * CELL - 0.4, pos.x));
    pos.z = Math.max(0.4, Math.min(GH * CELL - 0.4, pos.z));
    return pos;
  }

  // ---------- laying things out ----------
  const unlocked = (t) => { const s = specOf(t); return !!s && (S.renown >= (s.star || 0)); };
  const freeCell = (x, z, { stumpOk = true } = {}) => {
    if (!inside(x, z)) return 'Off the edge of the valley';
    const i = idx(x, z);
    if (occ[i]) return 'Something is already there';
    if (ground[i] === 1) return 'That is the river';
    const n = nature[i];
    if (n === N.TREE) return 'A tree is in the way: mark it with Remove and a woodcutter will fell it';
    if (n === N.ROCK) return 'A rock is in the way: mark it with Remove and a miner will break it up';
    if (n === N.STUMP && !stumpOk) return 'A stump is in the way';
    return '';
  };
  // Can room/single t go at (x, z) turned r? { ok, why, cells, door, loose }
  function fits(t, x, z, r = 0) {
    const s = specOf(t);
    if (!s) return { ok: false, why: 'Unknown piece', cells: [] };
    if (PLOTS[t]) return { ok: false, why: 'Drag out a plot', cells: [] };
    if (!unlocked(t)) return { ok: false, why: `Needs ${s.star} renown`, cells: footprint(t, x, z, r) };
    const cells = footprint(t, x, z, r);
    if (t === 'bridge') {
      const c = cells[0];
      if (!inside(c.x, c.z) || ground[idx(c.x, c.z)] !== 1) return { ok: false, why: 'A bridge goes on the river', cells };
      if (occ[idx(c.x, c.z)]) return { ok: false, why: 'There is a bridge there already', cells };
      return { ok: true, why: '', cells };
    }
    for (const c of cells) { const why = freeCell(c.x, c.z); if (why) return { ok: false, why, cells }; }
    // refuse anything that would shut a doorway (or the cart) off from the village
    if (ROOMS[t] || (s.blocks)) {
      const solid = new Set(cells.map((c) => idx(c.x, c.z)));
      const after = floodWithout(solid).g;
      for (const d of doorways()) {
        // a room laid on a doorstep is fine (the doorway now opens into it); anything else is not
        if (solid.has(idx(d.x, d.z))) { if (ROOMS[t]) continue; return { ok: false, why: `That would block the ${specOf(d.room.t).name.toLowerCase()}'s doorway`, cells }; }
        if (!reachable(d.x, d.z) || after[idx(d.x, d.z)]) continue;
        return { ok: false, why: `That would shut in the ${specOf(d.room.t).name.toLowerCase()}'s doorway`, cells };
      }
    }
    let door = null, loose = false;
    if (ROOMS[t]) {
      door = frontDoor(t, x, z, r);
      const ox = door.x + DIRS[door.side][0], oz = door.z + DIRS[door.side][1];
      // judged with the room's own cells solid, since its walls will stand there
      loose = !inside(ox, oz) || (!anyRoomAt(ox, oz) && !floodWithout(new Set(cells.map((c) => idx(c.x, c.z)))).g[idx(ox, oz)]);
    } else if (!cells.some((c) => besideReach(c.x, c.z))) loose = true;
    return { ok: true, why: loose ? 'Nobody can get to this yet: clear a way to it' : '', cells, door, loose };
  }
  function newPiece(t, x, z, extra = {}) {
    const p = { id: S.nextId++, t, x, z, r: 0, built: false, got: {}, left: 0, decor: [], out: {}, inp: {}, tidy: 100, ...extra };
    return p;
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
      for (const c of f.cells) { const i = idx(c.x, c.z); if (nature[i] === N.STUMP || nature[i] === N.SAPLING) nature[i] = N.NONE; }
      reindex(); S.layoutV++; S.natureV++; emit('layout'); emit('sfx', 'place');
      return { ok: true, piece: p };
    }
    // the first bedroom stands at once, so somebody can move in and start
    const first = t === 'bedroom' && !P.some((q) => q.t === 'bedroom');
    const p = newPiece(t, x, z, { r: r & 3, built: first, left: first ? 0 : s.work });
    for (const c of f.cells) { const i = idx(c.x, c.z); if (nature[i] === N.STUMP || nature[i] === N.SAPLING) nature[i] = N.NONE; }
    P.push(p);
    if (ROOMS[t]) { const d = f.door; edges.set(edgeKey(d.x, d.z, d.side), 'arch'); }
    reindex(); S.layoutV++; S.natureV++;
    emit('layout'); emit('sfx', first ? 'built' : 'place');
    if (first) { emit('toast', 'The first bedroom goes up at once. Place two people from the People tab.'); assignBeds(); }
    emit('save');
    return { ok: true, piece: p };
  }
  // Drag out a plot between two corner cells.
  function plotFits(t, x0, z0, x1, z1) {
    const s = PLOTS[t];
    if (!s) return { ok: false, why: 'Not a plot' };
    const x = Math.min(x0, x1), z = Math.min(z0, z1), w = Math.abs(x1 - x0) + 1, h = Math.abs(z1 - z0) + 1;
    const cells = [];
    for (let dz = 0; dz < h; dz++) for (let dx = 0; dx < w; dx++) cells.push({ x: x + dx, z: z + dz });
    if (!unlocked(t)) return { ok: false, why: `Needs ${s.star} renown`, cells, x, z, w, h };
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
    for (const c of f.cells) { const i = idx(c.x, c.z); if (nature[i] === N.STUMP || nature[i] === N.SAPLING) nature[i] = N.NONE; }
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
  // Mark a tree or rock for clearing (or unmark it).
  function mark(x, z) {
    if (!inside(x, z)) return { ok: false };
    const i = idx(x, z);
    if (nature[i] !== N.TREE && nature[i] !== N.ROCK) return { ok: false, why: 'Nothing to clear' };
    if (marks.has(i)) marks.delete(i); else marks.add(i);
    S.natureV++; emit('nature');
    return { ok: true, marked: marks.has(i) };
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
  function addPerson(job = null) {
    if (room() <= 0) return { ok: false, why: 'Every bed is taken: build a bedroom first' };
    if (job && !JOBS[job]) return { ok: false, why: 'No such job' };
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
      rel: {}, chat: {}, carry: null, mood: 60, act: 'stand', task: null, way: [], prog: 0,
    };
    V.push(v);
    assignBeds();
    if (job) { const w = workplaceFor(job, v); if (w) v.work = w.id; }
    emit('sfx', 'arrive');
    emit('toast', `${name} moves in${job ? ' as the ' + JOBS[job].name.toLowerCase() : ''}.`);
    emit('save');
    return { ok: true, v };
  }
  function setJob(id, job) {
    const v = V.find((q) => q.id === id);
    if (!v) return { ok: false };
    if (job && (openings()[job] || 0) <= 0 && v.job !== job) return { ok: false, why: 'No place free for that job' };
    v.job = job || null; v.work = 0; v.task = null; v.way = [];
    if (job) { const w = workplaceFor(job, v); if (w) v.work = w.id; }
    emit('save');
    return { ok: true };
  }
  function dismiss(id) {
    const i = V.findIndex((q) => q.id === id);
    if (i < 0) return { ok: false };
    const v = V[i];
    if (S.walker === id) S.walker = 0;
    if (v.carry) give(v.carry.goods);
    V.splice(i, 1);
    for (const q of V) { delete q.rel[id]; delete q.chat[id]; }
    emit('toast', `${v.name} packs up and leaves the valley.`); emit('save');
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
    if (!v.bed) add('No bed: sleeping by the cart', -10);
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
  const siteReachable = (p) => cellsOf(p).some((c) => besideReach(c.x, c.z));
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
    S.renown += 2;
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
      const c = cellOf(x, z);
      if (walkable(c.x, c.z) && !roomAt(c.x, c.z) && reachable(c.x, c.z)) return { x, z, face: Math.floor(dice() * 4) };
    }
    return { x: v.x, z: v.z, face: v.face };
  }
  function start(v, task) {
    v.task = { ph: 'go', t: 0, ...task };
    // Boxed in (a tree grew round them): squeeze out to the nearest open cell first.
    if (task.spot) {
      const c = cellOf(v.x, v.z);
      if (inside(c.x, c.z) && !reachable(c.x, c.z) && !roomAt(c.x, c.z)) {
        let best = null, bd = Infinity;
        for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) {
          const x = c.x + dx, z = c.z + dz;
          if (reachable(x, z) && !roomAt(x, z) && Math.hypot(dx, dz) < bd) { bd = Math.hypot(dx, dz); best = { x, z }; }
        }
        if (best) { const m = centre(best.x, best.z); v.x = m.x; v.z = m.z; }
      }
    }
    // No way there (walled in, or the river between): do it from here rather than stick.
    if (task.spot && !route(v, task.spot, !!task.near)) {
      v.way = [];
      // building and carrying must be done there; give up and think again (the site is
      // skipped while it is out of reach). Anything else is done from where they stand.
      if (['build', 'deliver', 'fetch', 'fetchin', 'bringin'].includes(task.k)) {
        v.task = { k: 'idle', ph: 'do', t: 0.5 };
        if (v.carry && v.carry.to) v.carry.to = 0;
        S.lost = (S.lost || 0) + 1;
        return;
      }
      v.task.ph = 'do'; S.lost = (S.lost || 0) + 1; (S.lostWhy = S.lostWhy || []).push(task.k + ' ' + Math.floor(v.x / CELL) + ',' + Math.floor(v.z / CELL) + '>' + Math.floor(task.spot.x / CELL) + ',' + Math.floor(task.spot.z / CELL)); arrive(v, v.task); }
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
        return start(v, { k: 'fell', at: wp.id, cell: target, spot: centre(target.x, target.z), near: true, t: J.hours });
      }
      case 'plant': {
        const c = plantCell(wp);
        if (!c) return start(v, { k: 'work', at: wp.id, spot: workSpot(v, wp), t: 1 });
        return start(v, { k: 'plant', at: wp.id, cell: c, spot: { ...centre(c.x, c.z) }, near: true, t: J.hours });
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
        const sp = isRoom(p) ? (() => { const d = frontDoor(p.t, p.x, p.z, p.r); const o = { x: d.x + DIRS[d.side][0], z: d.z + DIRS[d.side][1] }; return walkable(o.x, o.z) ? centre(o.x, o.z) : workSpot(v, wp); })() : centre(p.x, p.z);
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
  function findNature(v, wp, kind, reach) {
    const o = { x: wp.x, z: wp.z };
    const claimed = new Set(V.filter((q) => q !== v && q.task && q.task.cell).map((q) => idx(q.task.cell.x, q.task.cell.z)));
    let best = null, bd = Infinity;
    for (let z = Math.max(0, o.z - reach - 6); z <= Math.min(GH - 1, o.z + reach + 6); z++) for (let x = Math.max(0, o.x - reach - 6); x <= Math.min(GW - 1, o.x + reach + 6); x++) {
      const i = idx(x, z);
      if (nature[i] !== kind || claimed.has(i)) continue;
      // only ones you can get beside, not the middle of a wood
      if (![0, 1, 2, 3].some((s) => reachable(x + DIRS[s][0], z + DIRS[s][1]) && !roomAt(x + DIRS[s][0], z + DIRS[s][1]))) continue;
      const d = Math.hypot(x - o.x, z - o.z);
      const m = marks.has(i);
      if (d > reach && !(m && d <= reach + 6)) continue;
      const score = d - (m ? 100 : 0);
      if (score < bd) { bd = score; best = { x, z }; }
    }
    return best;
  }
  function plantCell(wp) {
    let trees = 0;
    const opts = [];
    for (let z = wp.z - PLANT_REACH; z <= wp.z + PLANT_REACH; z++) for (let x = wp.x - PLANT_REACH; x <= wp.x + PLANT_REACH; x++) {
      if (!inside(x, z)) continue;
      const i = idx(x, z);
      if (nature[i] === N.TREE || nature[i] === N.SAPLING) { trees++; continue; }
      if (ground[i] || occ[i] || nature[i] === N.ROCK) continue;
      if (Math.abs(x - wp.x) + Math.abs(z - wp.z) < 2) continue;
      // never beside anything built: a tree grown in front of a doorway walls people in
      let crowded = false;
      for (let dz = -1; dz <= 1 && !crowded; dz++) for (let dx = -1; dx <= 1 && !crowded; dx++) if (pieceAt(x + dx, z + dz)) crowded = true;
      if (crowded) continue;
      if (Math.hypot(x - GREEN.x, z - GREEN.z) < 5) continue;
      opts.push({ x, z, s: (nature[i] === N.STUMP ? -3 : 0) + Math.hypot(x - wp.x, z - wp.z) + hash2(x, z, S.day) * 2 });
    }
    if (trees >= PLANT_TARGET || !opts.length) return null;
    opts.sort((a, b) => a.s - b.s);
    // and never where the tree would cut anywhere off from the village
    const g = reach();
    let all = 0; for (let i = 0; i < g.length; i++) all += g[i];
    for (const o of opts.slice(0, 6)) if (reachCountWithout(o.x, o.z) >= all - (g[idx(o.x, o.z)] ? 1 : 0)) return o;
    return null;
  }

  // A stint of work, done.
  function stintDone(v, wp, task) {
    const J = JOBS[v.job];
    if (!J || !wp) return;
    let made = 1;
    switch (J.kind) {
      case 'plot': case 'craft':
        if (task.use) for (const [g, n] of Object.entries(task.use)) wp.inp[g] = Math.max(0, (wp.inp[g] || 0) - n);
        if (J.kind === 'craft' && !task.use) { made = 0; break; }
        for (const [g, n] of Object.entries(J.make)) wp.out[g] = (wp.out[g] || 0) + n;
        break;
      case 'trees': case 'rocks': {
        const i = idx(task.cell.x, task.cell.z);
        if (J.kind === 'trees') {
          if (nature[i] !== N.TREE) { made = 0; break; }
          nature[i] = N.STUMP; hp[i] = 0; marks.delete(i);
          v.carry = { goods: { ...J.make }, to: 0 };
        } else {
          if (nature[i] !== N.ROCK) { made = 0; break; }
          hp[i] -= 2;
          if (hp[i] <= 0) { nature[i] = N.NONE; hp[i] = 0; marks.delete(i); }
          v.carry = { goods: { ...J.make }, to: 0 };
        }
        S.natureV++; colliders = null; emit('nature');
        break;
      }
      case 'plant': {
        if (!task.cell) { made = 0; break; }
        const i = idx(task.cell.x, task.cell.z);
        if (occ[i] || ground[i] || nature[i] === N.TREE || nature[i] === N.ROCK) { made = 0; break; }
        nature[i] = N.SAPLING; hp[i] = 0; S.natureV++; emit('nature');
        break;
      }
      case 'tidy':
        for (const r of homeRooms(task.house)) r.tidy = 100;
        break;
      case 'cut': {
        const pool = V.filter((q) => q !== v);
        if (!pool.length) { made = 0; break; }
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
        if ((S.stock[most] || 0) < 12) { made = 0; break; }
        S.stock[most] -= 3; S.stock[least] = (S.stock[least] || 0) + 1;
        break;
      }
      case 'renown':
        S.renown += J.renown;
        break;
      case 'watch':
        break;
    }
    if (made) S.renown += RENOWN_STINT;
  }

  // Walk along the waypoints. Returns true once there.
  function walk(v, dt) {
    if (!v.way || !v.way.length) return true;
    const c = cellOf(v.x, v.z);
    let left = (onPath(c.x, c.z) ? PATH_SPEED : WALK_SPEED) * dt;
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
      case 'work': case 'fell': case 'plant': case 'tidy': case 'watch': {
        const wp = piece(t.at);
        if (!wp || !wp.built) { v.task = null; return; }
        v.act = t.k === 'watch' ? 'watch' : t.k === 'fell' ? (JOBS[v.job].kind === 'rocks' ? 'mine' : 'chop') : t.k === 'tidy' ? 'sweep' : 'work';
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
    const loose = V.filter((v) => v.id !== S.walker && v.task && v.task.ph === 'do' && ['leisure', 'potter', 'idle'].includes(v.task.k));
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

  // Once a day, at dawn: trees grow, homes get untidy, housemates and workmates warm.
  function dawn() {
    for (let i = 0; i < nature.length; i++) {
      if (nature[i] === N.SAPLING) { hp[i] += 24; if (hp[i] >= SAPLING_HOURS) { nature[i] = N.TREE; hp[i] = 0; } }
      else if (nature[i] === N.STUMP) { hp[i] += 24; if (hp[i] >= STUMP_HOURS) { nature[i] = N.NONE; hp[i] = 0; } }
    }
    S.natureV++; colliders = null; emit('nature');
    for (const p of P) if (isRoom(p) && ROOMS[p.t].kind === 'home') p.tidy = Math.max(0, p.tidy - TIDY_DECAY);
    for (let i = 0; i < V.length; i++) for (let j = i + 1; j < V.length; j++) {
      const a = V[i], b = V[j];
      const ha = a.bed ? household(piece(a.bed.id)) : 0, hb = b.bed ? household(piece(b.bed.id)) : 0;
      if (ha && ha === hb) befriend(a, b, 3);
      else if (a.work && a.work === b.work) befriend(a, b, 2);
    }
    emit('save');
  }
  // The evening notice: what the village is short of.
  function notice() {
    const out = [];
    const meals = FOODS.reduce((n, g) => n + (S.stock[g] || 0), 0);
    if (V.length && meals < V.length * 2 * 2) out.push(`Food for about ${Math.floor(meals / Math.max(1, V.length * 2))} day${meals < V.length * 4 ? '' : 's'}: lay out a field, or give someone a farmer's place.`);
    if (V.length > wells() * SINGLES.well.serves) out.push(wells() ? 'Short of water: build another well.' : 'No well yet: everyone is a little glum.');
    const homeless = V.filter((v) => !v.bed).length;
    if (homeless) out.push(`${homeless} sleeping by the cart: build a bedroom.`);
    const idle = V.filter((v) => !v.job || !v.work).length;
    if (idle && !sites().length) out.push(`${idle} with nothing to do: give them a job, or lay something out to build.`);
    const full = GOOD_KEYS.filter((g) => (S.stock[g] || 0) >= capacity() - 2);
    if (full.length) out.push(`No room for more ${full.map((g) => GOODS[g].name.toLowerCase()).join(', ')}: build another barn.`);
    S.notice = out;
    emit('notice', out);
  }

  // ---------- walking as someone ----------
  function possess(id) {
    const v = V.find((q) => q.id === id);
    if (!v) return { ok: false };
    if (S.walker && S.walker !== id) release();
    S.walker = id;
    if (v.task && v.task.k === 'fetch') v.task = null;
    v.task = null; v.way = []; v.act = 'stand'; v.sitting = null;
    return { ok: true };
  }
  function release() {
    const v = V.find((q) => q.id === S.walker);
    S.walker = 0;
    if (v) { v.task = null; v.way = []; v.sitting = null; v.handT = 0; }
    return { ok: true };
  }
  const walker = () => V.find((q) => q.id === S.walker) || null;
  // Move the walker by (dx, dz) (a direction, length up to 1) for dt real seconds.
  function steer(dx, dz, dt, run = false) {
    const v = walker();
    if (!v) return;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) { if (v.act === 'walk') v.act = 'stand'; return; }
    if (v.sitting) { v.sitting = null; }
    if (v.act === 'sleep') v.act = 'stand';
    const k = Math.min(1, len) * PLAYER_SPEED * (run ? 1.5 : 1) * dt / len;
    const pos = { x: v.x + dx * k, z: v.z + dz * k };
    collide(pos);
    v.x = pos.x; v.z = pos.z;
    v.face = Math.atan2(dx, dz);
    v.act = v.carry ? 'carry' : 'walk';
  }
  // What the walker can do from where they stand, best first.
  function prompts() {
    const v = walker();
    if (!v) return [];
    const out = [];
    const ahead = { x: v.x + Math.sin(v.face) * 0.9, z: v.z + Math.cos(v.face) * 0.9 };
    const score = (pt) => Math.min(dist(v, pt), dist(ahead, pt));
    if (v.sitting) out.push({ act: 'stand', label: 'Stand up', d: 0 });
    // people
    for (const q of V) {
      if (q === v) continue;
      const d = dist(v, q);
      if (d < 2.2) out.push({ act: 'talk', label: `Talk to ${q.name}`, who: q.id, d: score(q) + 0.3 });
    }
    const c = cellOf(v.x, v.z);
    const here = pieceAt(c.x, c.z);
    if (here && !here.built && !SINGLES[here.t]?.deco) {
      out.push({ act: 'build', label: delivered(here) ? `Build the ${specOf(here.t).name.toLowerCase()}` : `The ${specOf(here.t).name.toLowerCase()} is waiting on materials`, site: here.id, d: 0.5 });
    }
    if (here && here.built && PLOTS[here.t] && v.work === here.id) out.push({ act: 'work', label: JOBS[v.job].task, at: here.id, d: 0.4 });
    const roomsNear = new Set();
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const x = c.x + dx, z = c.z + dz;
      if (!inside(x, z)) continue;
      const i = idx(x, z), m = centre(x, z);
      if (nature[i] === N.TREE && dist(v, m) < 2.2) out.push({ act: 'chop', label: 'Fell the tree', cell: { x, z }, d: score(m) });
      if (nature[i] === N.ROCK && dist(v, m) < 2.8) out.push({ act: 'mine', label: 'Break up the rock', cell: { x, z }, d: score(m) });
      const p = pieceAt(x, z);
      if (p && p.built && isRoom(p) && !roomsNear.has(p.id)) {
        roomsNear.add(p.id);
        for (const f of fixtures(p)) {
          const sp = useSpot(f);
          if (dist(v, f) > 2.0 && dist(v, sp) > 1.2) continue;
          const d = score(f);
          if (f.use === 'work' && v.work === p.id) out.push({ act: 'work', label: JOBS[v.job].task, at: p.id, d: d - 0.2 });
          if (f.use === 'sleep' && v.bed && v.bed.id === p.id && v.bed.i === f.i) out.push({ act: 'sleep', label: S.hour >= 20 || S.hour < WAKE ? 'Sleep till morning' : 'Lie down', at: p.id, f: f.i, d });
          if (f.use === 'sit' || (f.use === 'eat' && (f.k === 'chair' || f.k === 'bench'))) {
            if (!V.some((q) => q !== v && q.task && q.task.spot && q.task.spot.key === p.id + ':' + f.i && q.task.ph === 'do')) {
              out.push({ act: 'sit', label: 'Sit down', at: p.id, f: f.i, d: d + 0.1 });
              if (f.use === 'eat' && S.day * 24 + S.hour - v.ate > 4) out.push({ act: 'eat', label: 'Eat', at: p.id, f: f.i, d: d });
            }
          }
        }
      }
    }
    out.sort((a, b) => a.d - b.d);
    return out;
  }
  // Do one of the prompts (by act name, or the best one).
  function act(which) {
    const v = walker();
    if (!v) return { ok: false };
    const list = prompts();
    const p = which ? list.find((q) => q.act === which) : list[0];
    if (!p) return { ok: false, why: 'Nothing to do here' };
    switch (p.act) {
      case 'stand': v.sitting = null; v.act = 'stand'; return { ok: true, said: '' };
      case 'talk': {
        const q = V.find((x) => x.id === p.who);
        const first = q.chat[v.id] !== S.day;
        if (first) { befriend(v, q, 8); q.chat[v.id] = v.chat[q.id] = S.day; }
        q.face = Math.atan2(v.x - q.x, v.z - q.z); v.face = Math.atan2(q.x - v.x, q.z - v.z);
        q.act = v.act = 'talk'; q.talkT = v.talkT = 0.3;
        if (q.task && q.task.ph === 'do') q.task.t = Math.max(q.task.t || 0, 0.2);
        emit('sfx', 'talk');
        return { ok: true, said: greeting(q, v, first) };
      }
      case 'chop': case 'mine': {
        const i = idx(p.cell.x, p.cell.z);
        v.act = p.act; v.handT = 0.5;
        v.face = Math.atan2((p.cell.x + 0.5) * CELL - v.x, (p.cell.z + 0.5) * CELL - v.z);
        hp[i] += p.act === 'chop' ? 1 : 0;
        emit('sfx', p.act);
        if (p.act === 'chop') {
          if (hp[i] >= 3) { nature[i] = N.STUMP; hp[i] = 0; marks.delete(i); give({ logs: 3 }); S.natureV++; colliders = null; emit('nature'); return { ok: true, said: 'Timber! Three logs to the barn.' }; }
          return { ok: true, said: `Chop... (${hp[i]} of 3)` };
        }
        hp[i] -= 1;
        give({ stone: 1 });
        if (hp[i] <= 0) { nature[i] = N.NONE; hp[i] = 0; marks.delete(i); S.natureV++; colliders = null; emit('nature'); return { ok: true, said: 'The rock is gone. One stone to the barn.' }; }
        return { ok: true, said: 'One stone to the barn.' };
      }
      case 'build': {
        const s = piece(p.site);
        if (!delivered(s)) {
          const need = Object.entries(siteNeeds(s)).map(([g, n]) => n + ' ' + GOODS[g].name.toLowerCase()).join(', ');
          return { ok: false, why: need ? `Still to carry over: ${need}` : 'The rest is on its way' };
        }
        v.act = 'build'; v.handT = 0.6;
        s.left -= 0.35;
        emit('sfx', 'hammer');
        if (s.left <= 0) { finishSite(s); return { ok: true, said: 'Finished!' }; }
        return { ok: true, said: `${Math.max(0, Math.ceil(s.left * 10) / 10)} hours of work left` };
      }
      case 'work': {
        const wp = piece(p.at), J = JOBS[v.job];
        v.act = J.kind === 'tidy' ? 'sweep' : 'work'; v.handT = 0.6;
        v.prog = (v.prog || 0) + 0.34;
        emit('sfx', 'work');
        if (v.prog >= 1) {
          v.prog = 0;
          const t = { cell: null };
          if (J.kind === 'craft') {
            const use = has(J.use) ? J.use : (J.alt && has(J.alt) ? J.alt : null);
            if (!use) return { ok: false, why: 'The barn is out of ' + Object.keys(J.use).map((g) => GOODS[g].name.toLowerCase()).join(' and ') };
            take(use);
            for (const [g, n] of Object.entries(J.make)) wp.out[g] = (wp.out[g] || 0) + n;
            const left = give(wp.out); wp.out = left;
            S.renown += RENOWN_STINT;
            return { ok: true, said: 'Made ' + Object.entries(J.make).map(([g, n]) => n + ' ' + GOODS[g].name.toLowerCase()).join(', ') + '.' };
          }
          if (J.kind === 'trees' || J.kind === 'rocks' || J.kind === 'plant') return { ok: true, said: 'Tidied up the yard.' };
          if (J.kind === 'tidy') { const homes = [...new Set([...houseOf.values()])]; t.house = homes[0]; }
          stintDone(v, wp, t);
          if (J.kind === 'plot') { const left = give(wp.out); wp.out = left; }
          return { ok: true, said: 'Done: ' + J.task.toLowerCase() + '.' };
        }
        return { ok: true, said: J.task + '...' };
      }
      case 'sit': case 'eat': {
        const r = piece(p.at), f = fixtures(r)[p.f], sp = useSpot(f);
        v.x = sp.x; v.z = sp.z; v.face = faceAngle(sp.face); v.sitting = { id: r.id, i: f.i }; v.act = 'sit';
        if (p.act === 'eat') {
          if (!eat(v, { home: ROOMS[r.t].kind === 'home' })) return { ok: false, why: 'The barn has no food' };
          if (r.t === 'tavern') v.night = S.day;
          emit('sfx', 'eat');
          return { ok: true, said: 'That was good.' };
        }
        if (r.t === 'library') v.read = S.day;
        return { ok: true, said: '' };
      }
      case 'sleep': {
        const r = piece(p.at), f = fixtures(r)[p.f];
        v.x = f.x; v.z = f.z; v.face = faceAngle(f.face); v.act = 'sleep'; v.sitting = { id: r.id, i: f.i, bed: true };
        return { ok: true, said: S.hour >= 20 || S.hour < WAKE ? 'Goodnight.' : 'A little rest.' };
      }
    }
    return { ok: false };
  }
  function greeting(q, v, first) {
    const r = q.rel[v.id] || 0;
    const job = q.job ? JOBS[q.job].name.toLowerCase() : null;
    const lines = [
      r >= 60 ? `${v.name}! Just the person.` : r >= 30 ? `Hello, ${v.name}.` : r < 0 ? 'Oh. It’s you.' : 'Good day.',
      job ? `Busy, busy: I’m the ${job} here.` : 'I’m helping wherever I’m wanted.',
      moodOf(q).mood >= 70 ? 'Lovely valley, this.' : moodOf(q).mood < 40 ? 'It’s been a long day.' : 'Can’t complain.',
    ];
    return `${q.name}: “${lines[0]} ${first ? lines[1] : lines[2]}”`;
  }

  // ---------- the step ----------
  function step(dt) {
    // the small hours go fast once everyone is abed (and you, if you are walking)
    const night = S.hour >= BED || S.hour < WAKE;
    const allAsleep = V.length > 0 && V.every((v) => (v.id === S.walker ? v.act === 'sleep' : v.act === 'sleep' || v.act === 'doze'));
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
      if (v.handT > 0) { v.handT -= dt; if (v.handT <= 0 && ['chop', 'mine', 'build', 'work', 'sweep'].includes(v.act) && v.id === S.walker) v.act = 'stand'; }
      if (v.id === S.walker) {
        // the walker eats when hungry only by hand; a walker asleep in bed wakes at six
        if (v.act === 'sleep' && S.hour >= WAKE && S.hour < BED && before < WAKE) { v.act = 'stand'; v.sitting = null; }
        continue;
      }
      if (v.talkT > 0) continue;
      runTask(v, gdt, dh);
    }
    if (Math.floor(before * 4) !== Math.floor(S.hour * 4)) chats();
  }

  // ---------- new game, save and restore ----------
  function newGame(seed) {
    S.seed = seed >>> 0;
    S.day = 1; S.hour = 8; S.renown = 0; S.nextId = 1; S.walker = 0; S.notice = null; S.lastNotice = 0;
    S.stock = {}; for (const g of GOOD_KEYS) S.stock[g] = 0;
    Object.assign(S.stock, START_STOCK);
    P.length = 0; V.length = 0; edges.clear();
    const riverX = genValley(S.seed);
    const cart = newPiece('cart', GREEN.x, GREEN.z, { built: true });
    P.push(cart);
    // one bridge where the river passes the green
    const z = GREEN.z;
    for (let x = 0; x < GW; x++) if (ground[idx(x, z)] === 1) P.push(newPiece('bridge', x, z, { built: true }));
    void riverX;
    reindex();
    S.layoutV++; S.natureV++;
    emit('layout'); emit('nature');
  }
  function serialize() {
    const natureStr = Array.from(nature).join('');
    const hps = [];
    for (let i = 0; i < hp.length; i++) if (hp[i]) hps.push([i, Math.round(hp[i] * 100) / 100]);
    return {
      v: 1, seed: S.seed, day: S.day, hour: Math.round(S.hour * 1e4) / 1e4, renown: Math.round(S.renown * 100) / 100,
      stock: { ...S.stock }, nextId: S.nextId, lastNotice: S.lastNotice,
      pieces: P.map((p) => ({ id: p.id, t: p.t, x: p.x, z: p.z, r: p.r, w: p.w, h: p.h, built: p.built, got: p.got, left: Math.round(p.left * 1e4) / 1e4, decor: p.decor, out: p.out, inp: p.inp, tidy: Math.round(p.tidy * 100) / 100 })),
      edges: [...edges.entries()].sort(),
      people: V.map((v) => ({ id: v.id, name: v.name, job: v.job, work: v.work, bed: v.bed, look: v.look,
        x: Math.round(v.x * 1000) / 1000, z: Math.round(v.z * 1000) / 1000, face: Math.round(v.face * 1000) / 1000,
        ate: Math.round(v.ate * 1e4) / 1e4, lunch: v.lunch, supper: v.supper, fine: v.fine, dined: v.dined, night: v.night, read: v.read, cut: v.cut,
        rel: v.rel, chat: v.chat, carry: v.carry })),
      nature: natureStr, hp: hps, marks: [...marks].sort((a, b) => a - b),
    };
  }
  function restore(d) {
    if (!d || d.v !== 1) return false;
    genValley(d.seed >>> 0);
    S.seed = d.seed >>> 0; S.day = d.day; S.hour = d.hour; S.renown = d.renown; S.nextId = d.nextId; S.lastNotice = d.lastNotice || 0;
    S.stock = {}; for (const g of GOOD_KEYS) S.stock[g] = d.stock[g] || 0;
    S.walker = 0; S.notice = null;
    for (let i = 0; i < nature.length && i < d.nature.length; i++) nature[i] = +d.nature[i];
    hp.fill(0); for (const [i, n] of d.hp) hp[i] = n;
    marks.clear(); for (const i of d.marks || []) marks.add(i);
    P.length = 0;
    for (const p of d.pieces) P.push({ decor: [], out: {}, inp: {}, got: {}, tidy: 100, r: 0, left: 0, ...JSON.parse(JSON.stringify(p)) });
    edges.clear(); for (const [k, v] of d.edges) edges.set(k, v);
    V.length = 0;
    for (const q of d.people) V.push({ ...JSON.parse(JSON.stringify(q)), mood: 60, act: 'stand', task: null, way: [], prog: 0, talkT: 0, handT: 0 });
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
    day: S.day, hour: S.hour, renown: Math.floor(S.renown), people: V.length, beds: beds().length,
    stock: { ...S.stock }, total: stockTotal(), cap: capacity(), sites: sites().length, wells: wells(), warp: S.warp,
  });
  const text = () => JSON.stringify({ ...stats(), V: V.map((v) => `${v.name}:${v.job || '-'}:${v.task ? v.task.k + '/' + v.task.ph : '-'}:${Math.round(v.mood)}`) });

  return {
    S, P, V, ground, nature, hp, marks, edges, GREEN,
    newGame, serialize, restore, step, seedDice: (n) => { dice = mulberry32(n); },
    fits, place, plotFits, paint, remove, mark, edgeFits, setEdge, clearEdge, furnish, unfurnish, freeSlots, slots,
    addPerson, setJob, dismiss, openings, room, moodOf, comfort, household, homeRooms,
    possess, release, steer, prompts, act, walker,
    piece, pieceAt, cellsOf, fixtures, useSpot, walls, walkable, findPath, stats, text, siteNeeds, delivered, jobsAt,
    unlocked, capacity, stockTotal, collide, frontDoor,
  };
}
