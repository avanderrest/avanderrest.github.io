/* Pocket Express: the rules.

     const tt = createTrain({ seed, saved, on });
     tt.setThrottle(0..1); tt.setBrake(0..1); tt.setReverser(1 | -1); tt.whistle(); tt.step(dt);
     tt.S           the train being driven (tt.trains holds them all)
     tt.cars()      where every vehicle is now: [{ kind, train, x, y, z, h, pitch }]
     tt.save()      what to keep; hand it back as `saved` with the same seed

   No page access: the layout comes from the seed, time is whatever step(dt) is given, and
   anything the page should react to goes out through on(event, data), each naming its train:

     chuff { speed }   one beat of the engine, while the throttle is open
     whistle
     lap { laps }      the front passed the place it started from, going forward
     stop              the train came to rest (the page saves here)
     end               the train ran into a siding's dead end

   The layout is a track graph: `pieces` are straights and quarter curves, each with the
   ids of what follows (`next`) and what came before (`prev`). A position on it is
   { piece, d }: d units along that piece. The seeded main track is a loop; an edited
   siding adds a second outgoing entry at its junction, selected by the switch state.

   Ground coordinates are x and z (three.js's floor, y up); a heading h points along
   (cos h, sin h) in (x, z). */

import { streamFor, randInt } from '../lib/rng.js';

// ---------- constants ----------
export const CELL = 8;            // the layout's corners sit on a grid this coarse
export const RADIUS = 4;          // every curve; CELL is two of them, so two corners can meet
export const GAUGE = 1;           // between the rails
export const TOP_SPEED = 7;       // units a second with the throttle wide open
const DRAG = 0.35;                // per second: the speed settles in about three seconds
const ROLL = 0.25;                // rolling resistance, so a coasting train does stop
const POWER = TOP_SPEED * DRAG + ROLL;
const BRAKE = 7;                  // a held brake beats a wide-open throttle
export const CHUFF = 0.7;         // distance between engine beats
export const COUPLING = 0.3;      // the gap between vehicles
export const KINDS = {            // every vehicle: its length, its weight, and seats or a hold
  loco: { len: 3.6, mass: 2, label: 'Engine' },
  carriage: { len: 3.2, mass: 1, seats: 8, label: 'Coach' },
  open: { len: 2.8, mass: 0.8, hold: 4, label: 'Open wagon' },
  flat: { len: 3.0, mass: 0.7, hold: 4, label: 'Flat wagon' },
  van: { len: 2.8, mass: 0.8, hold: 4, label: 'Van' },
  tanker: { len: 2.8, mass: 0.9, hold: 4, label: 'Tanker' },
};
export const WAGONS = ['carriage', 'open', 'flat', 'van', 'tanker'];   // what the Wagon tool puts down
export const CARS = ['loco', 'carriage', 'carriage']   // the first train, front first
  .map((kind) => ({ kind, len: KINDS[kind].len }));
const REF_MASS = 4;               // the first train's weight: it pulls away as it always did
const LOAD_MASS = 0.2;            // each load in a wagon
// Goods, and the one kind of wagon that carries each.
export const GOODS = {
  logs: { label: 'logs', wagon: 'open' },
  stone: { label: 'stone', wagon: 'open' },
  planks: { label: 'planks', wagon: 'flat' },
  bricks: { label: 'bricks', wagon: 'flat' },
  grain: { label: 'grain', wagon: 'van' },
  flour: { label: 'flour', wagon: 'van' },
  milk: { label: 'milk', wagon: 'tanker' },
};
/* Businesses stand beside the line with their own goods platform. A producer makes its goods
   from nothing, a processor turns what is delivered into something else, and the bakery and
   the builders' yard take goods in for good. Every load set down at a business that takes it
   counts as a delivery, and enough deliveries of a good unlock something new to build. */
export const BUSINESSES = {
  forest: { label: 'Forest', makes: ['logs'], every: 5 },
  farm: { label: 'Farm', makes: ['grain', 'milk'], every: 6 },
  sawmill: { label: 'Sawmill', takes: ['logs'], makes: ['planks'] },
  mill: { label: 'Flour mill', takes: ['grain'], makes: ['flour'] },
  bakery: { label: 'Bakery', takes: ['flour', 'milk'] },
  yard: { label: "Builders' yard", takes: ['planks', 'bricks'] },
  quarry: { label: 'Quarry', makes: ['stone'], every: 6, unlock: { good: 'planks', n: 15 } },
  brickworks: { label: 'Brickworks', takes: ['stone'], makes: ['bricks'], unlock: { good: 'stone', n: 8 } },
};
// Buildings and trees: scenery that is placed on clear grass. Trees are always free.
export const BUILDINGS = {
  tree: { label: 'Tree', room: 2.4 },
  cottage: { label: 'Cottage', room: 3.4, unlock: { good: 'planks', n: 8 } },
  barn: { label: 'Barn', room: 3.6, unlock: { good: 'grain', n: 8 } },
  windmill: { label: 'Windmill', room: 3.4, unlock: { good: 'flour', n: 8 } },
  watertower: { label: 'Water tower', room: 2.6, unlock: { good: 'milk', n: 10 } },
  church: { label: 'Church', room: 4.2, unlock: { good: 'bricks', n: 10 } },
};
export const STATION_NAMES = ['Ashby', 'Brookfield', 'Clayhill', 'Dunmere', 'Elmstead', 'Fernley', 'Glenwood',
  'Hazelton', 'Ivybridge', 'Juniper Halt', 'Kettlewell', 'Larkspur', 'Millbrook', 'Nettlecombe', 'Oakley',
  'Pennywell', 'Quillby', 'Rosedale', 'Sunnymead', 'Thornbury'];
const TRAIN_MAX = 24;             // trains and loose rakes of wagons, together
const VEHICLE_MAX = 16;           // in one train
const SAVE_V = 7;
const STAND = 0.35;               // slower than this counts as stopped at a platform
const REACH = 4.6;                // a vehicle's middle to a platform's, to be served there
const TRANSFER = 0.5;             // seconds per passenger or load on or off one vehicle
const WAIT_MAX = 12;              // people waiting on one platform
const STOCK_MAX = 12;             // loads of one good on a business's platform
const WORK = 4;                   // seconds for a processor to turn one load into another
const COUPLE_REACH = 4;           // Couple joins a train to another standing this near either end
const BUSINESS_MAX = 24;
const CARGO_MAX = 16;             // cargo stations
export const CARGO_REACH = 14;    // a cargo station serves every business whose building is this near
const ALONGSIDE = 7;              // a business put down this near the track gets its own platform
const BUILDING_SETBACK = 4;       // a business's building, behind its platform
const STATION_OFFSET = 2.2;       // a platform's middle, out from the track's centre line
const TABLE_MARGIN = 6;           // table past the outermost track
const SCENERY_MAX = 22;
const BRANCH_LENGTH = CELL * 2;
export const GRID = CELL / 2;     // the invisible grid a station snaps to
const STATION_MAX = 20;
const STATION_SNAP = CELL * 0.75; // how close a track end must come to reach a station
const STATION_REACH = 2.4;        // once reached, the station sits at the track end

// ---------- the track ----------
// Where a point d along a piece is, and which way the track runs there. A piece starts at
// height `y` (0, the grass, unless it says otherwise) and climbs `rise` over its length.
export function poseOn(p, d) {
  const y = (p.y || 0) + (p.rise ? p.rise * d / p.len : 0);
  if (p.kind === 'straight') return { x: p.x + Math.cos(p.h) * d, y, z: p.z + Math.sin(p.h) * d, h: p.h };
  const h = p.h + p.turn * d / p.r;
  return { x: p.cx + p.r * p.turn * Math.sin(h), y, z: p.cz - p.r * p.turn * Math.cos(h), h };
}

// The position `dist` further along the track from pos (or back along it, if negative).
// onCross, when given, sees every piece boundary passed: (piece left, piece entered).
export function along(layout, pos, dist, onCross = null) {
  let p = layout.pieces[pos.piece], d = pos.d + dist;
  let laps = 0;
  while (d > p.len) {
    d -= p.len;
    const next = p.switchId != null && layout.switches[p.switchId] ? p.next[1] : p.next[0];
    if (next == null) return { piece: p.id, d: p.len, ended: true, laps, travelled: dist - d };
    if (onCross) onCross(p.id, next);
    if (p.id === layout.mainLast && next === layout.mainFirst) laps++;
    p = layout.pieces[next];
  }
  while (d < 0) {
    const prev = p.prev[0];
    if (prev == null) return { piece: p.id, d: 0, ended: true, laps };
    p = layout.pieces[prev]; d += p.len;
  }
  return { piece: p.id, d, ended: false, laps, travelled: dist };
}

/* One seed, one layout. The loop is a rectangle of grid cells, most often with one corner
   notched out (an L), mirrored and run either way round; every corner is a quarter curve.
   Scenery has its own dice, so changing how the track is rolled never moves a tree for a
   reason other than the track being somewhere else. */
export function buildLayout(seed) {
  const rnd = streamFor(seed, 'track');
  const w = randInt(rnd, 3, 5), d = randInt(rnd, 2, 3);
  let pts = [[0, 0], [w, 0], [w, d], [0, d]];
  if (rnd() < 0.65) {
    const nw = randInt(rnd, 1, w - 1), nd = randInt(rnd, 1, d - 1);
    pts = [[0, 0], [w, 0], [w, d - nd], [w - nw, d - nd], [w - nw, d], [0, d]];
  }
  if (rnd() < 0.5) pts = pts.map(([x, z]) => [w - x, z]);
  if (rnd() < 0.5) pts = pts.map(([x, z]) => [x, d - z]);
  if (rnd() < 0.5) pts.reverse();
  pts = pts.map(([x, z]) => [(x - w / 2) * CELL, (z - d / 2) * CELL]);

  // walk the corners: a straight up to each one (if there is room for any), then its curve
  let pieces = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n], c = pts[(i + 2) % n];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len;
    const next = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const ex = (c[0] - b[0]) / next, ez = (c[1] - b[1]) / next;
    const h = Math.atan2(dz, dx);
    if (len - 2 * RADIUS > 1e-6) pieces.push({ kind: 'straight', x: a[0] + dx * RADIUS, z: a[1] + dz * RADIUS, h, len: len - 2 * RADIUS });
    const turn = Math.sign(dx * ez - dz * ex);            // +1 where the heading grows
    const sx = b[0] - dx * RADIUS, sz = b[1] - dz * RADIUS;
    pieces.push({ kind: 'curve', x: sx, z: sz, h, turn, r: RADIUS, len: RADIUS * Math.PI / 2, cx: sx - dz * RADIUS * turn, cz: sz + dx * RADIUS * turn });
  }
  // the longest straight comes first: that is where the train is put down
  let first = 0;
  pieces.forEach((p, i) => { if (p.kind === 'straight' && (pieces[first].kind !== 'straight' || p.len > pieces[first].len + 1e-6)) first = i; });
  pieces = pieces.slice(first).concat(pieces.slice(0, first));
  let at = 0;
  pieces.forEach((p, i) => {
    p.id = i; p.baseId = i; p.baseStart = 0; p.baseEnd = p.len; p.at = at; at += p.len;
    p.next = [(i + 1) % pieces.length];
    p.prev = [(i + pieces.length - 1) % pieces.length];
  });

  const table = { hx: w * CELL / 2 + TABLE_MARGIN, hz: d * CELL / 2 + TABLE_MARGIN };
  const layout = {
    seed, pieces,
    basePieces: pieces.map((p) => ({ ...p, next: p.next.slice(), prev: p.prev.slice() })),
    branches: [], switches: {}, mainFirst: 0, mainLast: pieces.length - 1, length: at,
    table, baseTable: { ...table }, box: { x0: -table.hx, x1: table.hx, z0: -table.hz, z1: table.hz },
    scenery: [], stations: [], businesses: [], cargo: [],
  };
  const trainLen = CARS.reduce((s, c) => s + c.len + COUPLING, -COUPLING);
  layout.start = { piece: 0, d: Math.min(pieces[0].len, pieces[0].len / 2 + trainLen / 2) };
  layout.startBase = { baseId: 0, d: layout.start.d };
  layout.scenery = scatter(layout, streamFor(seed, 'scenery'));
  return layout;
}

// Trees, bushes, rocks and the odd house, clear of the track and of each other.
function scatter(layout, rnd) {
  const rail = [];
  for (const p of layout.pieces) for (let d = 0; d < p.len; d += 1) rail.push(poseOn(p, d));
  const { hx, hz } = layout.table;
  const out = [];
  for (let tries = 0; tries < 160 && out.length < SCENERY_MAX; tries++) {
    const r = rnd();
    const kind = r < 0.6 ? 'tree' : r < 0.78 ? 'bush' : r < 0.9 ? 'rock' : 'house';
    const room = kind === 'house' ? 3.6 : kind === 'tree' ? 2.4 : 2;      // from the track's centre line
    const x = (rnd() * 2 - 1) * (hx - 2), z = (rnd() * 2 - 1) * (hz - 2);
    const rot = kind === 'house' ? Math.floor(rnd() * 4) * Math.PI / 2 : rnd() * Math.PI * 2;
    const size = 0.8 + rnd() * 0.5;
    if (rail.some((q) => Math.hypot(q.x - x, q.z - z) < room)) continue;
    if (out.some((o) => Math.hypot(o.x - x, o.z - z) < (kind === 'house' || o.kind === 'house' ? 3.4 : 1.9))) continue;
    out.push({ kind, x: +x.toFixed(2), z: +z.toFixed(2), rot: +rot.toFixed(3), size: +size.toFixed(2), room });
  }
  return out;
}

// The camera frames the track and anything built beside it, including stations. `table` is
// the half-size of a box centred on the loop; `box` is the tighter one round what is there,
// which need not be centred (a long siding out to one side).
function updateTableBounds(layout) {
  const bounds = { ...layout.baseTable };
  const box = { x0: -bounds.hx, x1: bounds.hx, z0: -bounds.hz, z1: bounds.hz };
  const take = (x, z, margin) => {
    bounds.hx = Math.max(bounds.hx, Math.abs(x) + margin);
    bounds.hz = Math.max(bounds.hz, Math.abs(z) + margin);
    box.x0 = Math.min(box.x0, x - margin); box.x1 = Math.max(box.x1, x + margin);
    box.z0 = Math.min(box.z0, z - margin); box.z1 = Math.max(box.z1, z + margin);
  };
  for (const p of layout.pieces) {
    for (let d = 0; d <= p.len; d += 1) {
      const q = poseOn(p, d);
      take(q.x, q.z, TABLE_MARGIN);
    }
  }
  for (const s of layout.stations) take(s.x, s.z, TABLE_MARGIN + CELL / 2);
  for (const b of layout.businesses || []) take(b.x, b.z, TABLE_MARGIN + BUILDING_SETBACK + 2);
  for (const c of layout.cargo || []) take(c.x, c.z, TABLE_MARGIN + CELL / 2);
  layout.table = bounds;
  layout.box = box;
}

function rebuildGraph(layout) {
  const main = [], parts = new Map();
  const joins = new Map();
  for (const branch of layout.branches) {
    const start = poseOn(layout.basePieces[branch.baseId], branch.d);
    const turn = branch.side;
    const firstCurve = {
      kind: 'curve', h: start.h, turn, r: RADIUS, len: RADIUS * Math.PI / 2,
      cx: start.x - Math.sin(start.h) * RADIUS * turn,
      cz: start.z + Math.cos(start.h) * RADIUS * turn,
      branchId: branch.id, branchPart: 'curve',
    };
    const branchPieces = [firstCurve];
    let end = poseOn(firstCurve, firstCurve.len);
    const path = branch.path || [{ length: branch.length, turn: 0 }];
    path.forEach((leg, i) => {
      const straight = {
        kind: 'straight', x: end.x, z: end.z, h: end.h, len: leg.length,
        branchId: branch.id, branchPart: `straight-${i}`,
      };
      branchPieces.push(straight);
      end = poseOn(straight, straight.len);
      if (leg.turn) {
        const curve = {
          kind: 'curve', h: end.h, turn: leg.turn, r: RADIUS, len: RADIUS * Math.PI / 2,
          cx: end.x - Math.sin(end.h) * RADIUS * leg.turn,
          cz: end.z + Math.cos(end.h) * RADIUS * leg.turn,
          branchId: branch.id, branchPart: `curve-${i + 1}`,
        };
        branchPieces.push(curve);
        end = poseOn(curve, curve.len);
      }
    });
    parts.set(branch.id, branchPieces);
    const endpoint = poseOn(branchPieces[branchPieces.length - 1], branchPieces[branchPieces.length - 1].len);
    let nearest = null;
    for (const base of layout.basePieces) {
      if (base.kind !== 'straight') continue;
      const dx = endpoint.x - base.x, dz = endpoint.z - base.z;
      const d = dx * Math.cos(base.h) + dz * Math.sin(base.h);
      const across = -dx * Math.sin(base.h) + dz * Math.cos(base.h);
      const heading = Math.atan2(Math.sin(endpoint.h - base.h), Math.cos(endpoint.h - base.h));
      if (d < -1e-7 || d > base.len + 1e-7 || Math.abs(across) > 1.5 || Math.abs(heading) > 0.12) continue;
      if (!nearest || Math.abs(across) < nearest.distance) {
        nearest = { baseId: base.id, d: Math.max(0, Math.min(base.len, d)), distance: Math.abs(across) };
      }
    }
    if (nearest) joins.set(branch.id, nearest);
  }

  for (const base of layout.basePieces) {
    const cuts = [0, ...layout.branches.filter((branch) => branch.baseId === base.id).map((branch) => branch.d),
      ...Array.from(joins.values()).filter((join) => join.baseId === base.id).map((join) => join.d), base.len]
      .sort((a, b) => a - b)
      .filter((cut, i, all) => i === 0 || Math.abs(cut - all[i - 1]) > 1e-7);
    for (let i = 0; i < cuts.length - 1; i++) {
      const a = cuts[i], b = cuts[i + 1];
      if (base.kind === 'straight') {
        const start = poseOn(base, a);
        main.push({ kind: 'straight', x: start.x, z: start.z, h: start.h, len: b - a, baseId: base.id, baseStart: a, baseEnd: b });
      } else {
        main.push({ ...base, baseStart: 0, baseEnd: base.len, next: [], prev: [] });
      }
    }
  }

  const pieces = main.concat(...Array.from(parts.values()));
  pieces.forEach((p, i) => { p.id = i; p.next = []; p.prev = []; });
  let length = 0;
  for (let i = 0; i < main.length; i++) {
    const p = main[i], next = main[(i + 1) % main.length], prev = main[(i + main.length - 1) % main.length];
    p.next = [next.id]; p.prev = [prev.id]; p.at = length; length += p.len;
    const branch = layout.branches.find((b) => b.baseId === p.baseId && Math.abs(b.d - p.baseEnd) < 1e-7);
    if (branch) {
      p.switchId = branch.id;
      p.next.push(parts.get(branch.id)[0].id);
      parts.get(branch.id)[0].prev = [p.id];
    }
  }
  for (const branchPieces of parts.values()) {
    for (let i = 1; i < branchPieces.length; i++) {
      branchPieces[i - 1].next = [branchPieces[i].id];
      branchPieces[i].prev = [branchPieces[i - 1].id];
    }
  }
  for (const [branchId, join] of joins) {
    const branch = layout.branches.find((item) => item.id === branchId);
    const before = main.find((piece) => piece.baseId === join.baseId && Math.abs(piece.baseEnd - join.d) < 1e-7);
    const after = before ? before.next[0] : null;
    const target = after != null
      ? after
      : (main.find((piece) => piece.baseId === join.baseId && Math.abs(piece.baseStart - join.d) < 1e-7) || {}).id;
    const endpoint = parts.get(branchId).find((piece) => piece.branchPart === `straight-${branch.path.length - 1}`);
    if (target != null && endpoint) {
      endpoint.next = [target];
      main.find((piece) => piece.id === target).prev.push(endpoint.id);
    }
  }

  layout.pieces = pieces;
  layout.switches = Object.fromEntries(layout.branches.map((b) => [b.id, b.active]));
  layout.mainFirst = main[0].id;
  layout.mainLast = main[main.length - 1].id;
  layout.length = length;
  updateTableBounds(layout);
  const start = main.find((p) => p.baseId === layout.startBase.baseId
    && layout.startBase.d >= p.baseStart - 1e-7 && layout.startBase.d <= p.baseEnd + 1e-7);
  layout.start = { piece: start.id, d: layout.startBase.d - start.baseStart };
}

function validBranches(layout, branches) {
  if (!Array.isArray(branches) || branches.length > 20) return null;
  const out = [];
  for (let i = 0; i < branches.length; i++) {
    const b = branches[i], base = b && layout.basePieces[b.baseId];
    if (!b || !Number.isInteger(b.id) || b.id < 1 || !Number.isInteger(b.baseId) || !base || base.kind !== 'straight'
      || !Number.isFinite(b.d) || b.d < RADIUS || b.d > base.len - RADIUS
      || (b.side !== 1 && b.side !== -1) || !Number.isFinite(b.length) || b.length < 1 || b.length > CELL * 25
      || out.some((old) => old.id === b.id)
      || out.some((old) => old.baseId === b.baseId && Math.abs(old.d - b.d) < CELL * 2)) return null;
    const path = b.path === undefined ? [{ length: b.length, turn: 0 }] : b.path;
    if (!Array.isArray(path) || path.length < 1 || path.length > 25
      || path.some((leg, index) => !leg || !Number.isInteger(leg.length) || leg.length < CELL
        || leg.length % CELL !== 0 || ![-1, 0, 1].includes(leg.turn)
        || (index < path.length - 1 && leg.turn === 0))
      || path[path.length - 1].turn !== 0
      || path.reduce((total, leg) => total + leg.length, 0) !== b.length) return null;
    out.push({
      id: b.id, baseId: b.baseId, d: b.d, side: b.side, length: b.length,
      path: path.map((leg) => ({ length: leg.length, turn: leg.turn })),
      active: !!b.active,
    });
  }
  return out;
}

function copyPath(path) {
  return path.map((leg) => ({ length: leg.length, turn: leg.turn }));
}

function pathLength(path) {
  return path.reduce((total, leg) => total + leg.length, 0);
}

function samePath(a, b) {
  return a.length === b.length && a.every((leg, i) => leg.length === b[i].length && leg.turn === b[i].turn);
}

function branchEndPiece(layout, branchId) {
  const branch = layout.branches.find((item) => item.id === branchId);
  return layout.pieces.find((piece) => piece.branchId === branchId
    && piece.kind === 'straight' && piece.branchPart === `straight-${branch.path.length - 1}`);
}

function validScenery(items) {
  if (!Array.isArray(items) || items.length > 100) return null;
  const allowed = ['tree', 'bush', 'rock', 'house', ...Object.keys(BUILDINGS)];
  if (items.some((item) => !item || !allowed.includes(item.kind) || !Number.isFinite(item.x) || !Number.isFinite(item.z)
    || !Number.isFinite(item.rot) || !Number.isFinite(item.size) || item.size <= 0 || item.size > 2)) return null;
  return items.map((item) => ({ ...item }));
}

function validStations(items) {
  if (!Array.isArray(items) || items.length > STATION_MAX) return null;
  const out = [];
  for (const item of items) {
    if (!item || !Number.isInteger(item.id) || item.id < 1 || !Number.isFinite(item.x) || !Number.isFinite(item.z) || !Number.isFinite(item.h)) return null;
    if (out.some((old) => old.id === item.id || Math.hypot(old.x - item.x, old.z - item.z) < CELL * 0.8)) return null;
    const wait = Number.isInteger(item.wait) ? Math.max(0, Math.min(12, item.wait)) : 0;
    out.push({ id: item.id, x: item.x, z: item.z, h: ((item.h % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2), wait });
  }
  return out;
}

function validCargo(items) {
  if (!Array.isArray(items) || items.length > CARGO_MAX) return null;
  const out = [];
  for (const item of items) {
    if (!item || !Number.isInteger(item.id) || item.id < 1 || !Number.isFinite(item.x) || !Number.isFinite(item.z)
      || !Number.isFinite(item.h) || out.some((old) => old.id === item.id)) return null;
    out.push({ id: item.id, x: item.x, z: item.z, h: item.h });
  }
  return out;
}

function validBusinesses(items) {
  if (!Array.isArray(items) || items.length > BUSINESS_MAX) return null;
  const out = [];
  const goodsIn = (o) => {
    if (o == null) return {};
    if (typeof o !== 'object') return null;
    const r = {};
    for (const [good, n] of Object.entries(o)) {
      if (!Object.hasOwn(GOODS, good) || !Number.isInteger(n) || n < 0 || n > STOCK_MAX) return null;
      if (n) r[good] = n;
    }
    return r;
  };
  for (const item of items) {
    if (!item || !Number.isInteger(item.id) || item.id < 1 || !Object.hasOwn(BUSINESSES, item.kind)
      || !Number.isFinite(item.x) || !Number.isFinite(item.z) || !Number.isFinite(item.h)
      || out.some((old) => old.id === item.id)) return null;
    const stock = goodsIn(item.stock), inbox = goodsIn(item.inbox);
    if (!stock || !inbox) return null;
    out.push({ id: item.id, kind: item.kind, x: item.x, z: item.z, h: item.h, stock, inbox, ...(item.free ? { free: true } : {}) });
  }
  return out;
}

// ---------- the trains ----------
/* A train is a run of vehicles coupled together, front first, with its own position, speed,
   controls and route. Wagons standing on their own are a train too, one with no engine, which
   never moves by itself. The train being driven (`S`) is the one with your engine in it.

   A train's position is the front of its first vehicle, and "forward" is the way the track
   runs there, so every train on a line faces the same way and coupling two is joining their
   lists end to end. The reverser (dir) says which way the throttle pushes: with the train
   moving the other way, steam against the motion slows it, and once it is at a stand it pulls
   away in the new direction. Backing up retraces the route the front came by. */
export function createTrain({ seed = 1, saved = null, on = () => {}, unlockAll = false } = {}) {
  const layout = buildLayout(seed);
  const ours = !!saved && saved.seed === seed;
  let restored = false;
  if (ours && saved.v >= 2 && saved.v <= SAVE_V) {
    const branches = validBranches(layout, saved.branches), scenery = validScenery(saved.scenery);
    const stations = saved.stations === undefined ? [] : validStations(saved.stations);
    const businesses = saved.businesses === undefined ? [] : validBusinesses(saved.businesses);
    const cargo = saved.cargo === undefined ? [] : validCargo(saved.cargo);
    if (branches && scenery && stations && businesses && cargo) {
      layout.cargo = cargo;
      layout.branches = branches;
      layout.scenery = scenery;
      layout.stations = stations;
      layout.businesses = businesses;
      rebuildGraph(layout);
      restored = true;
    }
  }
  let stationTimer = 0;
  const stationWaitRng = streamFor(seed, 'station-wait');
  const clamp01 = (v) => Math.min(1, Math.max(0, +v || 0));
  let trackPreview = null;

  // deliveries made, by good, and what they have unlocked
  const delivered = {};
  const earned = new Set();
  if (ours && restored && saved.delivered && typeof saved.delivered === 'object') {
    for (const [good, n] of Object.entries(saved.delivered)) {
      if (Object.hasOwn(GOODS, good) && Number.isInteger(n) && n > 0) delivered[good] = n;
    }
  }
  if (ours && restored && Array.isArray(saved.earned)) {
    for (const kind of saved.earned) if (Object.hasOwn(BUSINESSES, kind) || Object.hasOwn(BUILDINGS, kind)) earned.add(kind);
  }
  const unlockOf = (kind) => (BUSINESSES[kind] || BUILDINGS[kind] || {}).unlock;
  const isUnlocked = (kind) => unlockAll || !unlockOf(kind) || earned.has(kind);
  function checkUnlocks() {
    for (const [kind, def] of [...Object.entries(BUSINESSES), ...Object.entries(BUILDINGS)]) {
      if (!def.unlock || earned.has(kind) || (delivered[def.unlock.good] || 0) < def.unlock.n) continue;
      earned.add(kind);
      on('unlock', { kind, label: def.label, good: def.unlock.good, n: def.unlock.n });
    }
  }

  /* At a merge a piece has two predecessors, and `prev[0]` is not necessarily the one the
     train came by. Each train keeps its front's last crossings so the vehicles behind follow
     the same route instead of hopping onto the other track, and so does a train backing up. */
  const TRAIL_MAX = 32;
  let nextVid = 1;
  const vehicle = (kind, vid = nextVid++) => ({ vid, kind, len: KINDS[kind].len, riders: [], load: null, wait: 0 });
  const trainLen = (t) => t.cars.reduce((s, c) => s + c.len + COUPLING, -COUPLING);
  const hasLoco = (t) => t.cars.some((c) => c.kind === 'loco');
  const nextTrainId = () => Math.max(0, ...trains.map((t) => t.id)) + 1;

  function newTrain(id, cars, at = layout.start) {
    const t = {
      id, cars,
      piece: at.piece, d: at.d,
      speed: 0, throttle: 0, brake: 0,
      dir: 1,                     // the reverser: 1 forward, -1 back
      moving: 1,                  // which way it is actually rolling
      odo: 0,                     // distance run since it was first put down
      roll: 0,                    // the same, signed, for turning the wheels
      laps: 0, ended: false,
      trail: null, trailD: 0,
    };
    resetTrail(t);
    return t;
  }

  function resetTrail(t) {
    t.trail = [{ piece: t.piece, from: null }];
    t.trailD = t.d;
  }

  // Track edits and the tests can move the front without going through step().
  function syncTrail(t) {
    const last = t.trail[t.trail.length - 1];
    if (!last || last.piece !== t.piece || Math.abs(t.d - t.trailD) > 1e-6) resetTrail(t);
  }

  function noteCross(t, from, to) {
    t.trail.push({ piece: to, from });
    if (t.trail.length > TRAIL_MAX) t.trail.shift();
  }

  function previousPiece(t, id) {
    for (let i = t.trail.length - 1; i >= 0; i--) {
      if (t.trail[i].piece !== id) continue;
      return t.trail[i].from != null ? t.trail[i].from : layout.pieces[id].prev[0];
    }
    return layout.pieces[id].prev[0];
  }

  // How far back along the route actually travelled, not just along the first prev.
  function backAlong(t, dist) {
    syncTrail(t);
    let p = layout.pieces[t.piece], d = t.d - dist;
    for (let guard = 0; d < 0 && guard < TRAIL_MAX * 2; guard++) {
      const prev = previousPiece(t, p.id);
      if (prev == null) return { piece: p.id, d: 0, ended: true };
      p = layout.pieces[prev]; d += p.len;
    }
    return { piece: p.id, d: Math.max(0, d), ended: false };
  }

  // The pieces a train stands on, front to tail.
  function chainOf(t) {
    syncTrail(t);
    const out = [t.piece];
    let p = layout.pieces[t.piece], left = trainLen(t) - t.d;
    while (left > 1e-9) {
      const prev = previousPiece(t, p.id);
      if (prev == null) break;
      out.push(prev);
      p = layout.pieces[prev]; left -= p.len;
    }
    return out;
  }
  // A route that runs through `chain` (front to tail), for a train whose front is chain[0].
  const trailFrom = (chain) => chain.slice().reverse().map((piece, i, all) => ({ piece, from: i ? all[i - 1] : null }));

  // Move the front back `dist`, retracing its route and forgetting the crossings undone.
  function moveBack(t, dist) {
    syncTrail(t);
    let p = layout.pieces[t.piece], d = t.d - dist;
    while (d < 0) {
      const prev = previousPiece(t, p.id);
      if (prev == null) { t.piece = p.id; t.d = 0; t.trailD = 0; return dist + d; }
      if (t.trail[t.trail.length - 1].piece === p.id) t.trail.pop();
      if (!t.trail.length || t.trail[t.trail.length - 1].piece !== prev) t.trail = [{ piece: prev, from: null }];
      p = layout.pieces[prev]; d += p.len;
    }
    t.piece = p.id; t.d = d; t.trailD = d;
    return dist;
  }

  // How far along the track, following the switches, from position a forward to position b.
  function gapAhead(a, b, limit) {
    let p = layout.pieces[a.piece], d = a.d, run = 0;
    for (let guard = 0; guard < 8; guard++) {
      if (p.id === b.piece && b.d >= d - 1e-9) return run + (b.d - d);
      run += p.len - d;
      if (run > limit) return Infinity;
      const next = p.switchId != null && layout.switches[p.switchId] ? p.next[1] : p.next[0];
      if (next == null) return Infinity;
      p = layout.pieces[next]; d = 0;
    }
    return Infinity;
  }
  const frontOf = (t) => ({ piece: t.piece, d: t.d });
  const tailOf = (t) => backAlong(t, trainLen(t));

  const mass = (t) => t.cars.reduce((m, c) => m + KINDS[c.kind].mass + (c.load ? c.load.n * LOAD_MASS : 0), 0);
  const seatsOf = (t) => t.cars.reduce((n, c) => n + (KINDS[c.kind].seats || 0), 0);
  const ridersOf = (t) => t.cars.reduce((n, c) => n + c.riders.length, 0);

  // ---------- what was saved ----------
  const trains = [];
  let drivenVid = null;

  function takePosition(t, s, routeOk) {
    if (!s || !Number.isInteger(s.piece) || !layout.pieces[s.piece] || !Number.isFinite(s.d) || s.d < 0
      || s.d > layout.pieces[s.piece].len || !Number.isFinite(s.odo) || s.odo < 0) return false;
    t.piece = s.piece; t.d = s.d; t.odo = s.odo; t.roll = s.odo;
    t.laps = restored && Number.isInteger(s.laps) && s.laps >= 0 ? s.laps : Math.floor(t.odo / layout.length);
    t.ended = !!s.ended && layout.pieces[t.piece].next.length === 0;
    resetTrail(t);
    if (routeOk && Array.isArray(s.route) && s.route.length
      && s.route.every((cross) => cross && Number.isInteger(cross.piece) && layout.pieces[cross.piece]
        && (cross.from == null || (Number.isInteger(cross.from) && layout.pieces[cross.from])))
      && s.route[s.route.length - 1].piece === t.piece) {
      t.trail = s.route.slice(-TRAIL_MAX).map((cross) => ({ piece: cross.piece, from: cross.from ?? null }));
      t.trailD = t.d;
    }
    return true;
  }
  const hasStation = (id) => layout.stations.some((st) => st.id === id);
  const riderOk = (r) => r === null || hasStation(r);

  // a saved vehicle, or null if it does not make sense
  function savedVehicle(v, seen) {
    if (!v || !Object.hasOwn(KINDS, v.kind) || !Number.isInteger(v.vid) || v.vid < 1 || seen.has(v.vid)) return null;
    const k = KINDS[v.kind], out = vehicle(v.kind, v.vid);
    if (Array.isArray(v.riders) && k.seats) out.riders = v.riders.slice(0, k.seats).map((r) => (riderOk(r) ? r : null));
    if (v.load && k.hold && Object.hasOwn(GOODS, v.load.good) && GOODS[v.load.good].wagon === v.kind
      && Number.isInteger(v.load.n) && v.load.n > 0) out.load = { good: v.load.good, n: Math.min(k.hold, v.load.n) };
    seen.add(v.vid);
    return out;
  }

  if (ours && saved.v === 7 && restored && Array.isArray(saved.trains)) {
    const seen = new Set();
    for (const s of saved.trains.slice(0, TRAIN_MAX)) {
      if (!s || !Number.isInteger(s.id) || s.id < 1 || trains.some((t) => t.id === s.id) || !Array.isArray(s.vehicles)
        || !s.vehicles.length || s.vehicles.length > VEHICLE_MAX) continue;
      const cars = s.vehicles.map((v) => savedVehicle(v, seen));
      if (cars.some((c) => !c)) continue;
      const t = newTrain(s.id, cars);
      if (!takePosition(t, s, true) && !hasLoco(t)) continue;   // a lost engine goes back to the start
      t.dir = s.dir === -1 ? -1 : 1; t.moving = t.dir;
      trains.push(t);
    }
    const all = trains.flatMap((t) => t.cars);
    nextVid = Math.max(0, ...all.map((c) => c.vid)) + 1;
    const driven = all.find((c) => c.vid === saved.driven && c.kind === 'loco') || all.find((c) => c.kind === 'loco');
    drivenVid = driven ? driven.vid : null;
  } else if (ours && saved.v === 6 && restored && Array.isArray(saved.trains)) {
    // v6 kept vehicle kinds and one shared destination for everyone on board
    const s = saved.trains[0];
    const kinds = s && Array.isArray(s.cars) && s.cars.length && s.cars.length <= VEHICLE_MAX
      && s.cars.every((k) => k === 'loco' || k === 'carriage') && s.cars.includes('loco') ? s.cars : CARS.map((c) => c.kind);
    const t = newTrain(1, kinds.map((k) => vehicle(k)));
    if (s) {
      takePosition(t, s, true);
      t.dir = s.dir === -1 ? -1 : 1; t.moving = t.dir;
      let left = Number.isInteger(s.passengers) && s.passengers > 0 ? s.passengers : 0;
      const dest = riderOk(s.dest) ? s.dest : null;
      for (const c of t.cars) {
        const seats = KINDS[c.kind].seats || 0;
        while (left > 0 && c.riders.length < seats) { c.riders.push(dest); left--; }
      }
    }
    trains.push(t);
  } else if (ours && (saved.v === 1 || restored)) {
    // v1 to v5 kept one train, its position at the top level of the save
    const t = newTrain(1, CARS.map((c) => vehicle(c.kind)));
    takePosition(t, saved, saved.v === 4 || saved.v === 5);
    trains.push(t);
  }
  if (!trains.some(hasLoco)) {
    trains.length = 0;
    trains.push(newTrain(1, CARS.map((c) => vehicle(c.kind))));
  }
  if (drivenVid == null) drivenVid = trains.flatMap((t) => t.cars).find((c) => c.kind === 'loco').vid;
  const driven = () => trains.find((t) => t.cars.some((c) => c.vid === drivenVid));

  // ---------- keeping trains in place while the track changes ----------
  function positionKey(t) {
    const p = layout.pieces[t.piece];
    return p.branchId != null
      ? { branchId: p.branchId, branchPart: p.branchPart, d: t.d }
      : { baseId: p.baseId, d: p.baseStart + t.d };
  }

  function restorePosition(t, key) {
    let p = key.branchId != null
      ? layout.pieces.find((piece) => piece.branchId === key.branchId && piece.branchPart === key.branchPart)
      : layout.pieces.find((piece) => piece.baseId === key.baseId
        && key.d >= piece.baseStart - 1e-7 && key.d <= piece.baseEnd + 1e-7);
    if (!p && key.branchId != null) {
      p = branchEndPiece(layout, key.branchId);
      if (p) {
        t.piece = p.id; t.d = p.len;
        resetTrail(t);
        return;
      }
    }
    if (p) {
      t.piece = p.id;
      t.d = key.branchId != null ? Math.min(key.d, p.len) : Math.max(0, Math.min(p.len, key.d - p.baseStart));
    } else {
      t.piece = layout.start.piece; t.d = layout.start.d;
    }
    resetTrail(t);
  }

  // Rebuild the graph from the branch list, putting every train back where it stood.
  function rebuild(keys = trains.map(positionKey)) {
    rebuildGraph(layout);
    trains.forEach((t, i) => { if (keys[i]) restorePosition(t, keys[i]); });
  }

  // The branches a train is standing on, front to tail.
  function branchesUnder(t) {
    const len = trainLen(t);
    const out = new Set();
    for (let x = 0; x <= len + 1e-6; x += 0.5) {
      const p = layout.pieces[backAlong(t, Math.min(x, len)).piece];
      if (p.branchId != null) out.add(p.branchId);
    }
    return out;
  }

  // ---------- building ----------
  function distanceToTrack(x, z) {
    let best = Infinity;
    for (const p of layout.pieces) {
      for (let d = 0; d <= p.len; d += 1) {
        const q = poseOn(p, d);
        best = Math.min(best, Math.hypot(q.x - x, q.z - z));
      }
    }
    return best;
  }

  function trackTargetAt(x, z) {
    let target = null;
    for (const base of layout.basePieces) {
      if (base.kind !== 'straight') continue;
      const dx = x - base.x, dz = z - base.z;
      const raw = dx * Math.cos(base.h) + dz * Math.sin(base.h);
      const across = Math.abs(-dx * Math.sin(base.h) + dz * Math.cos(base.h));
      const minD = Math.ceil(RADIUS / CELL) * CELL;
      const maxD = Math.floor((base.len - RADIUS) / CELL) * CELL;
      const span = maxD >= minD ? maxD - minD : 0;
      if (across > 3.0 || raw < -3.0 || raw > base.len + 3.0) continue;
      let d;
      if (span >= CELL) {
        d = Math.max(minD, Math.min(maxD, Math.round(raw / CELL) * CELL));
      } else {
        d = Math.min(base.len - RADIUS, Math.max(RADIUS, base.len / 2));
        d = Math.round(d / CELL) * CELL;
        if (d < RADIUS) d = RADIUS;
        if (d > base.len - RADIUS) d = base.len - RADIUS;
      }
      if (d < RADIUS || d > base.len - RADIUS) continue;
      if (layout.branches.some((b) => b.baseId === base.id && Math.abs(b.d - d) < CELL * 2)) continue;
      if (!target || across < target.across) target = { base, d, across: Math.abs(across) };
    }
    return target;
  }

  function addTrackAt(x, z, side = 1, length = null) {
    const requestedLength = Number.isFinite(length)
      ? Math.min(CELL * 25, Math.max(CELL, Math.round(length / CELL) * CELL))
      : BRANCH_LENGTH;
    for (const branch of layout.branches) {
      const endPiece = branchEndPiece(layout, branch.id);
      const end = poseOn(endPiece, endPiece.len);
      if (Math.hypot(end.x - x, end.z - z) < 3) {
        const extension = Math.min(Number.isFinite(length) ? requestedLength : CELL, CELL * 25 - branch.length);
        if (extension <= 0) return { ok: false, reason: 'maximum-length' };
        const keys = trains.map(positionKey);
        const freed = trains.map((t, i) => t.ended && keys[i].branchId === branch.id);
        branch.path = copyPath(branch.path);
        branch.path[branch.path.length - 1].length += extension;
        branch.length += extension;
        rebuild(keys);
        const stationId = reachStation(branchEndPiece(layout, branch.id));
        trains.forEach((t, i) => { if (freed[i]) t.ended = false; });
        return { ok: true, type: 'extended', id: branch.id, stationId };
      }
    }

    const target = trackTargetAt(x, z);
    if (!target) return { ok: false, reason: 'no-track' };
    if (layout.branches.length >= 20) return { ok: false, reason: 'too-many-branches' };

    const keys = trains.map(positionKey);
    const id = Math.max(0, ...layout.branches.map((b) => b.id)) + 1;
    layout.branches.push({
      id, baseId: target.base.id, d: target.d, side: side < 0 ? -1 : 1,
      length: requestedLength, path: [{ length: requestedLength, turn: 0 }], active: false,
    });
    rebuild(keys);
    const stationId = reachStation(branchEndPiece(layout, id));
    return { ok: true, type: 'branch', id, stationId };
  }

  function beginTrackDrag(x, z) {
    if (trackPreview) return { ok: false, reason: 'drag-in-progress' };
    const positions = trains.map(positionKey), ended = trains.map((t) => t.ended);
    for (const branch of layout.branches) {
      const endPiece = branchEndPiece(layout, branch.id);
      const end = poseOn(endPiece, endPiece.len);
      if (Math.hypot(end.x - x, end.z - z) < 3) {
        if (branch.length >= CELL * 25) return { ok: false, reason: 'maximum-length' };
        trackPreview = {
          type: 'extended', id: branch.id, start: { x, z }, originalLength: branch.length,
          originalPath: copyPath(branch.path), length: 0, side: branch.side,
          heading: endPiece.h, positions, ended,
        };
        return { ok: true, type: trackPreview.type, id: branch.id };
      }
    }

    const target = trackTargetAt(x, z);
    if (!target) return { ok: false, reason: 'no-track' };
    if (layout.branches.length >= 20) return { ok: false, reason: 'too-many-branches' };
    trackPreview = {
      type: 'branch', id: Math.max(0, ...layout.branches.map((b) => b.id)) + 1,
      baseId: target.base.id, d: target.d, start: { x, z }, length: 0, side: 1, positions, ended,
    };
    return { ok: true, type: trackPreview.type, id: trackPreview.id };
  }

  function updateTrackDrag(x, z, side = 1) {
    if (!trackPreview) return { ok: false, reason: 'no-track-drag' };
    const preview = trackPreview;
    const dx = x - preview.start.x, dz = z - preview.start.z;
    let length = 0, path = [], branchSide = preview.side, maximum = false;
    if (preview.type === 'branch') {
      const base = layout.basePieces[preview.baseId];
      const lateral = -dx * Math.sin(base.h) + dz * Math.cos(base.h);
      branchSide = (Math.abs(lateral) > 1 ? Math.sign(lateral) : 1) * (side < 0 ? -1 : 1);
      if (Math.abs(lateral) >= RADIUS + CELL / 2) {
        const requested = Math.max(CELL, Math.round((Math.abs(lateral) - RADIUS) / CELL) * CELL);
        const firstLength = Math.min(CELL * 25, requested);
        const heading = base.h + branchSide * Math.PI / 2;
        const across = -dx * Math.sin(heading) + dz * Math.cos(heading);
        path = [{ length: firstLength, turn: 0 }];
        maximum = requested > firstLength;
        if (Math.abs(across) >= CELL) {
          const requestedAfterTurn = Math.max(CELL, Math.round((Math.abs(across) - RADIUS) / CELL) * CELL);
          const afterTurn = Math.min(CELL * 25 - firstLength, requestedAfterTurn);
          if (afterTurn >= CELL) {
            path[0].turn = Math.sign(across);
            path.push({ length: afterTurn, turn: 0 });
            maximum = maximum || afterTurn < requestedAfterTurn;
          } else {
            maximum = true;
          }
        }
        length = pathLength(path);
      }
    } else {
      const branch = layout.branches.find((item) => item.id === preview.id);
      const endPiece = branchEndPiece(layout, preview.id);
      if (!branch || !endPiece) return { ok: false, reason: 'no-track' };
      const projected = dx * Math.cos(preview.heading) + dz * Math.sin(preview.heading);
      const across = -dx * Math.sin(preview.heading) + dz * Math.cos(preview.heading);
      const available = CELL * 25 - preview.originalLength;
      path = copyPath(preview.originalPath);
      const last = path[path.length - 1];
      if (Math.abs(across) >= CELL) {
        const beforeTurn = projected >= CELL / 2 ? Math.max(CELL, Math.round(projected / CELL) * CELL) : 0;
        const requestedAfterTurn = Math.max(CELL, Math.round((Math.abs(across) - RADIUS) / CELL) * CELL);
        const availableAfterTurn = Math.floor((available - beforeTurn) / CELL) * CELL;
        const afterTurn = Math.min(availableAfterTurn, requestedAfterTurn);
        if (afterTurn >= CELL) {
          last.length += beforeTurn;
          last.turn = Math.sign(across);
          path.push({ length: afterTurn, turn: 0 });
          length = beforeTurn + afterTurn;
          maximum = length < beforeTurn + requestedAfterTurn;
        } else {
          const extension = Math.min(available, beforeTurn);
          if (extension > 0) {
            last.length += extension;
            length = extension;
          }
          maximum = true;
        }
      } else if (projected >= CELL / 2) {
        const requested = Math.max(CELL, Math.round(projected / CELL) * CELL);
        length = Math.min(available, requested);
        last.length += length;
        maximum = requested > length;
      }
    }

    const current = layout.branches.find((item) => item.id === preview.id);
    let changed = false;
    if (preview.type === 'branch') {
      if (length === 0 && current) {
        layout.branches.splice(layout.branches.indexOf(current), 1);
        changed = true;
      } else if (length > 0 && !current) {
        layout.branches.push({
          id: preview.id, baseId: preview.baseId, d: preview.d, side: branchSide,
          length, path: copyPath(path), active: false,
        });
        changed = true;
      } else if (current && (current.length !== length || current.side !== branchSide || !samePath(current.path, path))) {
        current.length = length;
        current.side = branchSide;
        current.path = copyPath(path);
        changed = true;
      }
    } else if (current) {
      const nextLength = preview.originalLength + length;
      if (current.length !== nextLength || !samePath(current.path, path)) {
        current.length = nextLength;
        current.path = copyPath(path);
        changed = true;
      }
      // a train standing at this siding's buffer can go on once the siding is longer
      trains.forEach((t, i) => {
        if (preview.positions[i] && preview.positions[i].branchId === preview.id) t.ended = length > 0 ? false : preview.ended[i];
      });
    }

    if (changed) {
      rebuild();
      // Clear scenery, stations and businesses that would block the new track
      const branch = layout.branches.find((b) => b.id === preview.id);
      if (branch) {
        const pts = [];
        const endPiece = branchEndPiece(layout, preview.id);
        if (endPiece) {
          for (let d = 0; d <= endPiece.len; d += 1) pts.push(poseOn(endPiece, d));
        }
        for (const p of layout.pieces.filter((piece) => piece.branchId === branch.id)) {
          for (let d = 0; d <= p.len; d += 2) pts.push(poseOn(p, d));
        }
        const near = (x, z, r) => pts.some((q) => Math.hypot(q.x - x, q.z - z) < r);
        layout.scenery = layout.scenery.filter((item) => !near(item.x, item.z, 1.8));
        layout.stations = layout.stations.filter((st) => !near(st.x, st.z, 2.2));
        layout.businesses = layout.businesses.filter((b) => {
          const at = buildingAt(b);
          return !near(b.x, b.z, 2.2) && !near(at.x, at.z, 3);
        });
      }
    }
    preview.length = length;
    preview.side = branchSide;
    const endPiece2 = branchEndPiece(layout, preview.id);
    let stationId = null;
    if (endPiece2) {
      const at = poseOn(endPiece2, endPiece2.len);
      const near = layout.stations.find((station) => Math.hypot(station.x - at.x, station.z - at.z) < STATION_SNAP);
      stationId = near ? near.id : null;
    }
    return { ok: true, type: preview.type, id: preview.id, length, changed, maximum, stationId };
  }

  function finishTrackDrag(commit = true) {
    if (!trackPreview) return { ok: false, reason: 'no-track-drag' };
    const preview = trackPreview;
    trackPreview = null;
    if (!commit) {
      const current = layout.branches.find((item) => item.id === preview.id);
      let changed = false;
      if (preview.type === 'branch' && current) {
        layout.branches.splice(layout.branches.indexOf(current), 1);
        changed = true;
      } else if (preview.type === 'extended' && current
        && (current.length !== preview.originalLength || !samePath(current.path, preview.originalPath))) {
        current.length = preview.originalLength;
        current.path = copyPath(preview.originalPath);
        changed = true;
      }
      if (changed) rebuild(preview.positions);
      trains.forEach((t, i) => { if (i < preview.ended.length) t.ended = preview.ended[i]; });
      return { ok: false, reason: 'cancelled', changed };
    }
    if (preview.length === 0) return { ok: false, reason: 'drag-too-short' };
    const endpoint = branchEndPiece(layout, preview.id);
    const stationId = reachStation(endpoint);
    return {
      ok: true, type: preview.type, id: preview.id, length: preview.length, stationId,
      connected: !!endpoint && endpoint.next.length > 0,
    };
  }

  function addTrackFromDrag(x1, z1, x2, z2, side = 1) {
    const start = beginTrackDrag(x1, z1);
    if (!start.ok) return start;
    const preview = updateTrackDrag(x2, z2, side);
    if (!preview.ok) {
      finishTrackDrag(false);
      return preview;
    }
    return finishTrackDrag(true);
  }

  // Is there room for something `r` across at (x, z), clear of everything already placed
  // (except `ignore`, the thing being moved)?
  function roomAt(x, z, r, ignore = null) {
    return !layout.scenery.some((item) => item !== ignore && Math.hypot(item.x - x, item.z - z) < Math.max(2, (r + (item.room || 2)) / 2))
      && !layout.stations.some((st) => st !== ignore && Math.hypot(st.x - x, st.z - z) < 1.5 + r / 2 + 1.5)
      && !layout.businesses.some((b) => {
        if (b === ignore) return false;
        const at = buildingAt(b);
        return Math.hypot(b.x - x, b.z - z) < 1.5 + r / 2 + 1.5 || Math.hypot(at.x - x, at.z - z) < 2.2 + r / 2;
      });
  }

  // The quarter turn that faces (x, z) towards the nearest track.
  function faceTrack(x, z) {
    let best = null;
    for (const p of layout.pieces) for (let d = 0; d <= p.len; d += 1) {
      const q = poseOn(p, d), dist = Math.hypot(q.x - x, q.z - z);
      if (!best || dist < best.dist) best = { q, dist };
    }
    const turn = Math.round(-Math.atan2(best.q.z - z, best.q.x - x) / (Math.PI / 2)) * Math.PI / 2 + Math.PI / 2;
    return +(((turn % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)).toFixed(3);
  }

  /* Where a tree or building would go if put down at (x, z): snapped to the 2-unit grid, and
     whether it fits. A new building faces the nearest track; one being moved keeps its turn. */
  function sceneryPreviewAt(kind, x, z, ignore = null) {
    const def = BUILDINGS[kind];
    const room = def ? def.room : (ignore && ignore.room) || 2;
    const px = Math.round(x / 2) * 2, pz = Math.round(z / 2) * 2;
    const blocked = Math.abs(px) > 1400 || Math.abs(pz) > 1400 || distanceToTrack(px, pz) < room
      || !roomAt(px, pz, room, ignore);
    const rot = ignore ? ignore.rot : kind === 'tree' ? 0 : faceTrack(px, pz);
    return { kind, x: px, z: pz, rot, blocked, locked: !ignore && !!def && !isUnlocked(kind) };
  }

  // A tree or a building on clear grass.
  function addSceneryAt(kind, x, z) {
    if (!BUILDINGS[kind]) return { ok: false, reason: 'unknown' };
    if (!isUnlocked(kind)) return { ok: false, reason: 'locked' };
    const at = sceneryPreviewAt(kind, x, z);
    if (at.blocked) return { ok: false, reason: 'no-room' };
    if (layout.scenery.length >= 100) return { ok: false, reason: 'too-many' };
    const item = { kind, x: at.x, z: at.z, rot: at.rot, size: 1, room: BUILDINGS[kind].room, custom: true };
    layout.scenery.push(item);
    return { ok: true, kind, item };
  }
  const addTreeAt = (x, z) => addSceneryAt('tree', x, z).ok;

  /* A station or a business's platform stands beside the track, on whichever side of it was
     pointed at. Its heading points along the track with the platform on its left (+z in the
     model), so one on the right-hand side faces the other way. */
  function besideTrack(x, z) {
    let best = null;
    for (const p of layout.pieces) {
      for (let d = 0; d <= p.len; d += 1) {
        const q = poseOn(p, d);
        const dist = Math.hypot(q.x - x, q.z - z);
        if (!best || dist < best.dist) best = { q, dist };
      }
    }
    if (!best || best.dist > 15) return null;
    const { q } = best;
    const across = -(x - q.x) * Math.sin(q.h) + (z - q.z) * Math.cos(q.h);
    const side = across < 0 ? -1 : 1;
    const sx = q.x - Math.sin(q.h) * STATION_OFFSET * side;
    const sz = q.z + Math.cos(q.h) * STATION_OFFSET * side;
    const h = side > 0 ? q.h : q.h + Math.PI;
    return { x: sx, z: sz, h: ((h % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2), side };
  }

  function stationPose(station) {
    const h = Number.isFinite(station.h) ? station.h : 0;
    const S = driven();
    const lit = !!S && S.cars.some((c) => c.riders.includes(station.id));
    return { id: station.id, x: station.x, z: station.z, h, connected: true, wait: station.wait || 0, name: stationName(station.id), lit };
  }
  const stationName = (id) => STATION_NAMES[(id - 1) % STATION_NAMES.length] + (id > STATION_NAMES.length ? ' ' + Math.ceil(id / STATION_NAMES.length) : '');

  function reachStation(piece) {
    if (!piece) return null;
    const at = poseOn(piece, piece.len);
    let near = null;
    for (const station of layout.stations) {
      const d = Math.hypot(station.x - at.x, station.z - at.z);
      if (d < STATION_SNAP && (!near || d < near.d)) near = { station, d };
    }
    if (!near) return null;
    const px = Math.round(at.x / GRID) * GRID, pz = Math.round(at.z / GRID) * GRID;
    if (layout.scenery.some((item) => Math.hypot(item.x - px, item.z - pz) < 2.4)) return null;
    near.station.x = px; near.station.z = pz;
    updateTableBounds(layout);
    return near.station.id;
  }

  function stationPreviewAt(x, z, ignore = null) {
    const at = besideTrack(x, z);
    if (!at) return null;
    const blocked = layout.scenery.some((item) => Math.hypot(item.x - at.x, item.z - at.z) < 1.6)
      || layout.stations.some((station) => station !== ignore && Math.hypot(station.x - at.x, station.z - at.z) < (ignore ? 6.4 : 1.6))
      || layout.businesses.some((b) => Math.hypot(b.x - at.x, b.z - at.z) < 6);
    return { ...at, blocked };
  }

  function addStationAt(x, z) {
    const preview = stationPreviewAt(x, z);
    if (!preview) return { ok: false, reason: 'no-track' };
    if (preview.blocked) return { ok: false, reason: 'no-room' };
    if (layout.stations.length >= STATION_MAX) return { ok: false, reason: 'too-many' };
    const id = Math.max(0, ...layout.stations.map((station) => station.id)) + 1;
    const station = { id, x: preview.x, z: preview.z, h: preview.h, wait: 0 };
    layout.stations.push(station);
    updateTableBounds(layout);
    return { ok: true, id, x: preview.x, z: preview.z, station };
  }

  // ---------- businesses ----------
  // Where a business's building stands: behind its platform, away from the track.
  // Where a business's building stands: behind its own platform, or (a business standing on
  // its own, served by a cargo station) right where it is.
  function buildingAt(b) {
    if (b.free) return { x: b.x, z: b.z };
    return { x: b.x - Math.sin(b.h) * BUILDING_SETBACK, z: b.z + Math.cos(b.h) * BUILDING_SETBACK };
  }

  /* Pointed at right beside the track, a business comes with its own goods platform there;
     further out it stands on its own on clear grass, and a cargo station within reach of it
     handles its goods. Which it is shows in the ghost. */
  function businessPreviewAt(kind, x, z, ignore = null) {
    if (!BUSINESSES[kind]) return null;
    if (distanceToTrack(x, z) > ALONGSIDE) {
      const px = Math.round(x / 2) * 2, pz = Math.round(z / 2) * 2;
      const locked = !ignore && !isUnlocked(kind);
      const blocked = locked || Math.abs(px) > 1400 || Math.abs(pz) > 1400 || distanceToTrack(px, pz) < 4.5
        || !roomAt(px, pz, 4.6, ignore)
        || layout.cargo.some((c) => Math.hypot(c.x - px, c.z - pz) < 5);
      const h = (faceTrack(px, pz) + Math.PI) % (Math.PI * 2);
      const served = layout.cargo.filter((c) => Math.hypot(c.x - px, c.z - pz) <= CARGO_REACH).map((c) => c.id);
      return { x: px, z: pz, h: +h.toFixed(3), kind, free: true, blocked, locked, served };
    }
    const at = besideTrack(x, z);
    if (!at) return null;
    const building = buildingAt(at);
    const locked = !ignore && !isUnlocked(kind);
    const blocked = locked
      || distanceToTrack(building.x, building.z) < 3.2
      || layout.scenery.some((item) => Math.hypot(item.x - at.x, item.z - at.z) < 2.6
        || Math.hypot(item.x - building.x, item.z - building.z) < 2.6 + (item.room || 2) / 2 - 1)
      || layout.stations.some((st) => Math.hypot(st.x - at.x, st.z - at.z) < 6.4)
      || layout.businesses.some((b) => b !== ignore && (Math.hypot(b.x - at.x, b.z - at.z) < 6.4
        || Math.hypot(buildingAt(b).x - building.x, buildingAt(b).z - building.z) < 5));
    return { ...at, kind, blocked: blocked || layout.cargo.some((c) => Math.hypot(c.x - at.x, c.z - at.z) < 6.4), locked, free: false };
  }

  function addBusinessAt(kind, x, z) {
    if (!BUSINESSES[kind]) return { ok: false, reason: 'unknown' };
    if (!isUnlocked(kind)) return { ok: false, reason: 'locked' };
    const preview = businessPreviewAt(kind, x, z);
    if (!preview) return { ok: false, reason: 'no-track' };
    if (preview.blocked) return { ok: false, reason: 'no-room' };
    if (layout.businesses.length >= BUSINESS_MAX) return { ok: false, reason: 'too-many' };
    const id = Math.max(0, ...layout.businesses.map((b) => b.id)) + 1;
    const def = BUSINESSES[kind], stock = {};
    if (!def.takes) for (const good of def.makes) stock[good] = 4;     // a producer opens with a little to collect
    // the scenery under the building is cleared
    const at = buildingAt(preview);
    layout.scenery = layout.scenery.filter((item) => Math.hypot(item.x - at.x, item.z - at.z) > 3);
    const business = { id, kind, x: preview.x, z: preview.z, h: preview.h, stock, inbox: {}, ...(preview.free ? { free: true } : {}) };
    layout.businesses.push(business);
    updateTableBounds(layout);
    return { ok: true, id, kind, business };
  }

  function businessPose(b) {
    const at = buildingAt(b);
    return { id: b.id, kind: b.kind, x: b.x, z: b.z, h: b.h, bx: at.x, bz: at.z, free: !!b.free, stock: { ...b.stock }, inbox: { ...b.inbox }, label: BUSINESSES[b.kind].label };
  }

  // ---------- cargo stations ----------
  // The businesses a cargo station serves: every one whose building is within its reach.
  const servedBy = (c) => layout.businesses.filter((b) => { const at = buildingAt(b); return Math.hypot(at.x - c.x, at.z - c.z) <= CARGO_REACH; });

  function cargoPreviewAt(x, z, ignore = null) {
    const at = besideTrack(x, z);
    if (!at) return null;
    const blocked = layout.scenery.some((item) => Math.hypot(item.x - at.x, item.z - at.z) < 2.2)
      || layout.stations.some((st) => Math.hypot(st.x - at.x, st.z - at.z) < 6.4)
      || layout.cargo.some((c) => c !== ignore && Math.hypot(c.x - at.x, c.z - at.z) < 6.4)
      || layout.businesses.some((b) => Math.hypot(b.x - at.x, b.z - at.z) < (b.free ? 4 : 6.4));
    const served = servedBy(at).map((b) => b.id);
    return { ...at, blocked, served };
  }

  function addCargoAt(x, z) {
    const preview = cargoPreviewAt(x, z);
    if (!preview) return { ok: false, reason: 'no-track' };
    if (preview.blocked) return { ok: false, reason: 'no-room' };
    if (layout.cargo.length >= CARGO_MAX) return { ok: false, reason: 'too-many' };
    const id = Math.max(0, ...layout.cargo.map((c) => c.id)) + 1;
    const cargo = { id, x: preview.x, z: preview.z, h: preview.h };
    layout.cargo.push(cargo);
    updateTableBounds(layout);
    return { ok: true, id, cargo, served: preview.served };
  }
  const cargoPose = (c) => ({ id: c.id, x: c.x, z: c.z, h: c.h, served: servedBy(c).map((b) => b.id) });

  // Producers fill their platforms over time; processors work through what was delivered.
  const clocks = new Map();
  function work(dt) {
    for (const b of layout.businesses) {
      const def = BUSINESSES[b.kind];
      const clock = (clocks.get(b.id) || 0) + dt;
      if (!def.takes) {
        if (clock < def.every) { clocks.set(b.id, clock); continue; }
        clocks.set(b.id, 0);
        for (const good of def.makes) b.stock[good] = Math.min(STOCK_MAX, (b.stock[good] || 0) + 1);
      } else if (def.makes) {
        const input = def.takes.find((good) => (b.inbox[good] || 0) > 0);
        const out = def.makes[0];
        if (!input || (b.stock[out] || 0) >= STOCK_MAX) { clocks.set(b.id, 0); continue; }
        if (clock < WORK) { clocks.set(b.id, clock); continue; }
        clocks.set(b.id, 0);
        b.inbox[input] -= 1;
        if (!b.inbox[input]) delete b.inbox[input];
        b.stock[out] = (b.stock[out] || 0) + 1;
      }
    }
  }

  // ---------- wagons, coupling and uncoupling ----------
  function carsOf(t) {
    let back = 0;                                   // how far behind the front this one starts
    return t.cars.map((c) => {
      const mid = back + c.len / 2, wb = c.len * 0.6;
      const f = poseAt(backAlong(t, mid - wb / 2)), r = poseAt(backAlong(t, mid + wb / 2));
      back += c.len + COUPLING;
      const run = Math.hypot(f.x - r.x, f.z - r.z) || 1;
      return {
        kind: c.kind, len: c.len, train: t.id, vid: c.vid,
        x: (f.x + r.x) / 2, y: (f.y + r.y) / 2, z: (f.z + r.z) / 2,
        h: Math.atan2(f.z - r.z, f.x - r.x), pitch: Math.atan2(f.y - r.y, run),
        riders: c.riders.length, load: c.load ? { ...c.load } : null,
      };
    });
  }
  const poseAt = (pos) => poseOn(layout.pieces[pos.piece], pos.d);

  /* Where a run of vehicles would stand if put on the track at (x, z): its middle on the
     nearest bit of track, every vehicle's pose, and whether it is clear of every other train
     (but `ignore`, the one being moved). */
  function trainPreviewAt(cars, x, z, ignore = null) {
    let best = null;
    for (const p of layout.pieces) {
      for (let d = 0; d <= p.len; d += 0.25) {
        const q = poseOn(p, d), dist = Math.hypot(q.x - x, q.z - z);
        if (!best || dist < best.dist) best = { piece: p.id, d, dist };
      }
    }
    if (!best || best.dist > 2.5) return null;
    const len = cars.reduce((s, c) => s + c.len + COUPLING, -COUPLING);
    const front = along(layout, best, len / 2);
    const temp = newTrain(0, cars, { piece: front.piece, d: front.d });
    const poses = carsOf(temp);
    const blocked = trains.some((o) => o !== ignore && carsOf(o).some((c) =>
      poses.some((m) => Math.hypot(c.x - m.x, c.z - m.z) < (c.len + m.len) / 2 + COUPLING)));
    return { temp, poses, blocked };
  }

  function wagonPreviewAt(kind, x, z) {
    if (!WAGONS.includes(kind)) return null;
    const at = trainPreviewAt([{ vid: 0, kind, len: KINDS[kind].len, riders: [], load: null, wait: 0 }], x, z);
    return at && { kind, poses: at.poses, blocked: at.blocked };
  }

  // Put a wagon (or a coach) on the track, standing on its own, centred where it was put.
  function addWagonAt(kind, x, z) {
    if (!WAGONS.includes(kind)) return { ok: false, reason: 'unknown' };
    if (trains.length >= TRAIN_MAX) return { ok: false, reason: 'too-many' };
    const at = trainPreviewAt([vehicle(kind, 0)], x, z);
    if (!at) return { ok: false, reason: 'no-track' };
    if (at.blocked) return { ok: false, reason: 'no-room' };
    at.temp.id = nextTrainId();
    at.temp.cars[0].vid = nextVid++;
    trains.push(at.temp);
    return { ok: true, id: at.temp.id, kind, train: at.temp };
  }

  /* Buffers meeting: the train that ran into the other takes it on. The joined train keeps the
     mover's controls; its front is whichever train is further along the track. Its route is
     the pieces both stood on, so every vehicle stays where it was. */
  function couple(mover, other, ahead) {
    const front = ahead ? other : mover, rear = ahead ? mover : other;
    const chain = chainOf(front), behind = chainOf(rear);
    if (behind[0] === chain[chain.length - 1]) behind.shift();
    const before = mass(mover);
    mover.cars = front.cars.concat(rear.cars);
    mover.piece = front.piece; mover.d = front.d;
    mover.trail = trailFrom(chain.concat(behind)).slice(-TRAIL_MAX);
    mover.trailD = mover.d;
    mover.ended = front.ended;
    mover.speed *= before / mass(mover);
    trains.splice(trains.indexOf(other), 1);
    on('couple', { train: mover.id, vehicles: mover.cars.length, took: other.cars.length });
  }

  // Which coupling of train t is nearest (x, z): the index of the vehicle in front of it.
  function couplingNear(t, x, z) {
    let best = null, back = 0;
    for (let i = 0; i < t.cars.length - 1; i++) {
      back += t.cars[i].len;
      const q = poseAt(backAlong(t, back + COUPLING / 2));
      const dist = Math.hypot(q.x - x, q.z - z);
      if (!best || dist < best.dist) best = { i, dist };
      back += COUPLING;
    }
    return best ? best.i : null;
  }

  // Split train t behind its vehicle i, at a stand. The half without your engine stays put.
  function uncoupleTrain(t, i) {
    if (!trains.includes(t) || i == null || i < 0 || i >= t.cars.length - 1) return { ok: false, reason: 'no-coupling' };
    if (t.speed > 0.05) return { ok: false, reason: 'moving' };
    if (trains.length >= TRAIN_MAX) return { ok: false, reason: 'too-many' };
    let back = 0;
    for (let k = 0; k <= i; k++) back += t.cars[k].len + (k ? COUPLING : 0);
    const chain = chainOf(t);
    const at = backAlong(t, back + COUPLING);
    const rear = newTrain(nextTrainId(), t.cars.slice(i + 1), at);
    const k = chain.indexOf(at.piece);
    if (k >= 0) { rear.trail = trailFrom(chain.slice(k)); rear.trailD = rear.d; }
    t.cars = t.cars.slice(0, i + 1);
    // the engine you drive keeps its controls, whichever half it is in
    if (rear.cars.some((c) => c.vid === drivenVid)) {
      Object.assign(rear, { dir: t.dir, moving: t.dir, throttle: t.throttle, brake: t.brake, odo: t.odo, roll: t.roll, laps: t.laps });
      t.throttle = 0;
    }
    trains.push(rear);
    on('uncouple', { train: t.id, left: rear.cars.length });
    return { ok: true, front: t.cars.length, rear: rear.cars.length };
  }

  // The coupling nearest (x, z) on any train: split the train there.
  function uncoupleAt(x, z) {
    let best = null;
    for (const t of trains) {
      const i = couplingNear(t, x, z);
      if (i == null) continue;
      let back = 0;
      for (let k = 0; k <= i; k++) back += t.cars[k].len + (k ? COUPLING : 0);
      const q = poseAt(backAlong(t, back + COUPLING / 2));
      const dist = Math.hypot(q.x - x, q.z - z);
      if (dist < 1.6 && (!best || dist < best.dist)) best = { t, i, dist };
    }
    return best ? uncoupleTrain(best.t, best.i) : { ok: false, reason: 'no-coupling' };
  }

  /* Couple train t, at a stand, to the nearest train standing within COUPLE_REACH of either
     end: the one that is not yours slides up until the buffers meet, and they join. */
  function nearestToCouple(t) {
    let best = null;
    for (const o of trains) {
      if (o === t || o.speed > 0.05) continue;
      const ahead = gapAhead(frontOf(t), tailOf(o), COUPLE_REACH + 1);
      const behind = gapAhead(frontOf(o), tailOf(t), COUPLE_REACH + 1);
      if (ahead <= COUPLE_REACH && (!best || ahead < best.gap)) best = { o, gap: ahead, ahead: true };
      if (behind <= COUPLE_REACH && (!best || behind < best.gap)) best = { o, gap: behind, ahead: false };
    }
    return best;
  }
  function coupleNear(t) {
    if (!trains.includes(t)) return { ok: false, reason: 'gone' };
    if (t.speed > 0.05) return { ok: false, reason: 'moving' };
    const near = nearestToCouple(t);
    if (!near) return { ok: false, reason: 'nothing-near' };
    let mover = t, other = near.o, ahead = near.ahead;
    if (other.cars.some((c) => c.vid === drivenVid)) { mover = near.o; other = t; ahead = !ahead; }
    const slide = Math.max(0, near.gap - COUPLING);
    if (ahead) moveBack(other, slide);              // the other stands in front: it backs up to meet
    else {
      syncTrail(other);
      const to = along(layout, other, slide, (from, next) => noteCross(other, from, next));
      other.piece = to.piece; other.d = to.d; other.trailD = other.d;
    }
    couple(mover, other, ahead);
    return { ok: true, vehicles: mover.cars.length };
  }
  const canCouple = (t) => trains.includes(t) && t.speed <= 0.05 && !!nearestToCouple(t);

  /* The things that can be picked up: a loose wagon or rake (not a train with an engine), a
     station, a business, or a piece of scenery. A selection is { type, ref }, ref being the
     thing itself in the layout, so it stays good while the page holds it. */
  function pickAt(x, z) {
    for (const t of trains) {
      if (carsOf(t).some((c) => Math.hypot(c.x - x, c.z - z) < Math.max(1.2, c.len / 2))) {
        return { type: hasLoco(t) ? 'train' : 'wagons', ref: t, at: { x, z }, gap: couplingNear(t, x, z) };
      }
    }
    let best = null;
    const take = (type, ref, d, reach) => { if (d < reach && (!best || d < best.d)) best = { type, ref, d }; };
    for (const st of layout.stations) {
      const px = st.x - Math.sin(st.h) * 1.3, pz = st.z + Math.cos(st.h) * 1.3;
      take('station', st, Math.min(Math.hypot(st.x - x, st.z - z), Math.hypot(px - x, pz - z)), 2.4);
    }
    for (const b of layout.businesses) {
      const at = buildingAt(b);
      take('business', b, Math.min(Math.hypot(b.x - x, b.z - z), Math.max(0, Math.hypot(at.x - x, at.z - z) - 1)), 2.6);
    }
    for (const c of layout.cargo) take('cargo', c, Math.hypot(c.x - x, c.z - z), 2.6);
    for (const item of layout.scenery) take('scenery', item, Math.hypot(item.x - x, item.z - z), Math.max(1.6, (item.room || 2) / 2 + 0.4));
    return best && { type: best.type, ref: best.ref };
  }

  const exists = (sel) => !!sel && (sel.type === 'wagons' || sel.type === 'train' ? trains.includes(sel.ref)
    : sel.type === 'station' ? layout.stations.includes(sel.ref)
      : sel.type === 'business' ? layout.businesses.includes(sel.ref)
        : sel.type === 'cargo' ? layout.cargo.includes(sel.ref) : layout.scenery.includes(sel.ref));

  // Where a selection is, and roughly how big, for the page to ring it and hang its buttons by.
  function selectionPose(sel) {
    if (!exists(sel)) return null;
    const r = sel.ref;
    if (sel.type === 'wagons' || sel.type === 'train') {
      const poses = carsOf(r), n = poses.length;
      return { x: poses.reduce((s, c) => s + c.x, 0) / n, z: poses.reduce((s, c) => s + c.z, 0) / n, r: trainLen(r) / 2 + 0.6, label: r.cars.map((c) => KINDS[c.kind].label).join(', ') };
    }
    if (sel.type === 'station') return { x: r.x - Math.sin(r.h) * 0.35, z: r.z + Math.cos(r.h) * 0.35, r: 3.4, label: stationName(r.id) };
    if (sel.type === 'cargo') return { x: r.x - Math.sin(r.h) * 0.35, z: r.z + Math.cos(r.h) * 0.35, r: 3.4, label: 'Cargo station' };
    if (sel.type === 'business') {
      const at = buildingAt(r);
      return { x: (r.x + at.x) / 2, z: (r.z + at.z) / 2, r: r.free ? 3 : 4, label: BUSINESSES[r.kind].label };
    }
    return { x: r.x, z: r.z, r: Math.max(1.2, (r.room || 2) / 2 + 0.3), label: (BUILDINGS[r.kind] || { label: r.kind[0].toUpperCase() + r.kind.slice(1) }).label };
  }

  /* Where a selection would go if put down at (x, z), without moving it (commit false), or
     move it there (commit true). Returns the preview: { ok, blocked, ... } with what the page
     needs to draw a ghost of it there. */
  function moveTo(sel, x, z, commit = true) {
    if (!exists(sel)) return { ok: false, reason: 'gone' };
    if (sel.type === 'train') return { ok: false, reason: 'has-engine' };
    const r = sel.ref;
    let at = null;
    if (sel.type === 'scenery') at = sceneryPreviewAt(r.kind, x, z, r);
    else if (sel.type === 'station') at = stationPreviewAt(x, z, r);
    else if (sel.type === 'business') at = businessPreviewAt(r.kind, x, z, r);
    else if (sel.type === 'cargo') at = cargoPreviewAt(x, z, r);
    else {
      const t = trainPreviewAt(r.cars, x, z, r);
      at = t && { poses: t.poses, blocked: t.blocked, temp: t.temp };
    }
    if (!at) return { ok: false, reason: 'no-track' };
    if (at.blocked) return { ok: false, reason: 'no-room', ...at, temp: undefined };
    if (commit) {
      if (sel.type === 'wagons') {
        Object.assign(r, { piece: at.temp.piece, d: at.temp.d, trail: at.temp.trail, trailD: at.temp.trailD, ended: false, speed: 0 });
      } else {
        r.x = at.x; r.z = at.z;
        if (at.h != null) r.h = at.h;
        if (sel.type === 'business') { if (at.free) r.free = true; else delete r.free; }
        updateTableBounds(layout);
      }
    }
    return { ok: true, ...at, temp: undefined };
  }

  /* A quarter turn for a building or tree; a station or business turns round to stand on the
     other side of the track (they always face the rails). Loose wagons do not turn. */
  function rotate(sel) {
    if (!exists(sel)) return { ok: false, reason: 'gone' };
    const r = sel.ref;
    if (sel.type === 'scenery' || (sel.type === 'business' && r.free)) {
      const key = sel.type === 'scenery' ? 'rot' : 'h';
      r[key] = +((((r[key] || 0) + Math.PI / 2) % (Math.PI * 2))).toFixed(3);
      return { ok: true };
    }
    if (sel.type === 'wagons' || sel.type === 'train') return { ok: false, reason: 'cannot-turn' };
    // mirror the platform's middle across the nearest track
    let best = null;
    for (const p of layout.pieces) for (let d = 0; d <= p.len; d += 0.5) {
      const q = poseOn(p, d), dist = Math.hypot(q.x - r.x, q.z - r.z);
      if (!best || dist < best.dist) best = { q, dist };
    }
    const mx = 2 * best.q.x - r.x, mz = 2 * best.q.z - r.z;
    const res = moveTo(sel, mx, mz, true);
    return res.ok ? { ok: true } : { ok: false, reason: 'no-room' };
  }

  function remove(sel) {
    if (!exists(sel)) return { ok: false, reason: 'gone' };
    if (sel.type === 'train') return { ok: false, reason: 'has-engine' };
    const r = sel.ref;
    if (sel.type === 'wagons') trains.splice(trains.indexOf(r), 1);
    else if (sel.type === 'station') {
      layout.stations.splice(layout.stations.indexOf(r), 1);
      for (const t of trains) for (const c of t.cars) c.riders = c.riders.map((x) => (x === r.id ? null : x));
    } else if (sel.type === 'business') layout.businesses.splice(layout.businesses.indexOf(r), 1);
    else if (sel.type === 'cargo') layout.cargo.splice(layout.cargo.indexOf(r), 1);
    else layout.scenery.splice(layout.scenery.indexOf(r), 1);
    updateTableBounds(layout);
    return { ok: true, type: sel.type };
  }

  function switchAt(x, z) {
    let nearest = null, distance = Infinity;
    for (const branch of layout.branches) {
      const p = poseOn(layout.basePieces[branch.baseId], branch.d);
      const d = Math.hypot(p.x - x, p.z - z);
      if (d < distance) { nearest = branch; distance = d; }
    }
    if (!nearest || distance > 2.6) return null;
    nearest.active = !nearest.active;
    layout.switches[nearest.id] = nearest.active;
    return { id: nearest.id, active: nearest.active };
  }

  function deleteAt(x, z) {
    // loose wagons first: they stand on the track, over everything else
    for (const t of trains) {
      if (hasLoco(t)) continue;
      if (carsOf(t).some((c) => Math.hypot(c.x - x, c.z - z) < Math.max(1.2, c.len / 2))) {
        trains.splice(trains.indexOf(t), 1);
        return { ok: true, type: 'wagons', count: t.cars.length };
      }
    }
    const yard = layout.cargo.find((c) => Math.hypot(c.x - x, c.z - z) < 2.4);
    if (yard) {
      layout.cargo.splice(layout.cargo.indexOf(yard), 1);
      updateTableBounds(layout);
      return { ok: true, type: 'cargo', id: yard.id };
    }
    let nearestStation = -1, stationDistance = Infinity;
    layout.stations.forEach((station, i) => {
      const pose = stationPose(station);
      const px = station.x - Math.sin(pose.h) * 1.3, pz = station.z + Math.cos(pose.h) * 1.3;
      const d = Math.min(Math.hypot(station.x - x, station.z - z), Math.hypot(px - x, pz - z));
      if (d < stationDistance) { nearestStation = i; stationDistance = d; }
    });
    let nearestBusiness = -1, businessDistance = Infinity;
    layout.businesses.forEach((b, i) => {
      const at = buildingAt(b);
      const d = Math.min(Math.hypot(b.x - x, b.z - z), Math.hypot(at.x - x, at.z - z) - 1);
      if (d < businessDistance) { nearestBusiness = i; businessDistance = d; }
    });
    let nearestBranch = null, trackDistance = Infinity;
    for (const branch of layout.branches) {
      for (const p of layout.pieces.filter((piece) => piece.branchId === branch.id)) {
        for (let d = 0; d <= p.len; d += 0.5) {
          const q = poseOn(p, d), distance = Math.hypot(q.x - x, q.z - z);
          if (distance < trackDistance) { nearestBranch = branch; trackDistance = distance; }
        }
      }
    }
    let nearestScenery = -1, sceneryDistance = Infinity;
    layout.scenery.forEach((item, i) => {
      const d = Math.hypot(item.x - x, item.z - z);
      if (d < sceneryDistance) { nearestScenery = i; sceneryDistance = d; }
    });
    if (nearestStation >= 0 && stationDistance < 2.2 && stationDistance <= trackDistance
      && stationDistance <= sceneryDistance && stationDistance <= businessDistance) {
      const [station] = layout.stations.splice(nearestStation, 1);
      updateTableBounds(layout);
      // anyone riding to it gets off at the next stop instead
      for (const t of trains) for (const c of t.cars) c.riders = c.riders.map((r) => (r === station.id ? null : r));
      return { ok: true, type: 'station', id: station.id };
    }
    if (nearestBusiness >= 0 && businessDistance < 2.4 && businessDistance <= trackDistance
      && businessDistance <= sceneryDistance) {
      const [b] = layout.businesses.splice(nearestBusiness, 1);
      updateTableBounds(layout);
      return { ok: true, type: 'business', id: b.id, kind: b.kind };
    }
    if (nearestBranch && trackDistance < 2.4 && trackDistance <= sceneryDistance) {
      if (trains.some((t) => branchesUnder(t).has(nearestBranch.id))) return { ok: false, reason: 'train-on-branch' };
      const keys = trains.map(positionKey);
      layout.branches = layout.branches.filter((b) => b.id !== nearestBranch.id);
      rebuild(keys);
      return { ok: true, type: 'branch', id: nearestBranch.id };
    }
    if (nearestScenery >= 0 && sceneryDistance < 3) {
      const [item] = layout.scenery.splice(nearestScenery, 1);
      return { ok: true, type: item.kind };
    }
    return { ok: false, reason: 'nothing-here' };
  }

  // ---------- running ----------
  // The nearest other train in the way, and how far this one can go before buffers meet.
  function obstacle(t, limit) {
    let best = null;
    for (const o of trains) {
      if (o === t) continue;
      const gap = t.moving > 0 ? gapAhead(frontOf(t), tailOf(o), limit + 1) : gapAhead(frontOf(o), tailOf(t), limit + 1);
      if (gap === Infinity) continue;
      const room = gap - COUPLING;
      if (!best || room < best.room) best = { other: o, room };
    }
    return best;
  }

  function drive(t, dt) {
    syncTrail(t);
    if (!hasLoco(t)) { t.speed = 0; return; }
    const was = t.speed;
    if (t.speed === 0 && t.throttle > 0) t.moving = t.dir;
    const push = t.throttle * POWER * (t.dir === t.moving ? 1 : -1);   // against the motion it brakes
    const weight = Math.min(1.6, Math.max(0.35, REF_MASS / mass(t)));   // heavier trains get going slower
    const a = (push - DRAG * t.speed - ROLL) * weight - t.brake * BRAKE;
    t.speed = Math.max(0, t.speed + a * dt);
    if (t.ended && t.moving > 0) t.speed = 0;                          // up against the buffer
    let dist = t.speed * dt;
    let hit = null;
    if (dist > 0) {
      const block = obstacle(t, dist);
      if (block && block.room <= dist) { dist = Math.max(0, block.room); hit = block.other; }
    }
    if (dist > 0) {
      const beat = Math.floor(t.odo / CHUFF);
      if (t.moving > 0) {
        const to = along(layout, t, dist, (from, next) => noteCross(t, from, next));
        t.piece = to.piece; t.d = to.d; t.trailD = t.d;
        const ran = to.travelled == null ? dist : to.travelled;
        t.odo += ran; t.roll += ran;
        if (to.laps) { t.laps += to.laps; on('lap', { laps: t.laps, train: t.id }); }
        if (to.ended) {
          t.speed = 0; t.throttle = 0; t.ended = true;
          on('end', { train: t.id });
        }
      } else {
        const ran = moveBack(t, dist);
        t.odo += ran; t.roll -= ran;
        if (ran > 0) t.ended = false;
        if (ran < dist) t.speed = 0;
      }
      if (t.throttle > 0 && Math.floor(t.odo / CHUFF) !== beat) on('chuff', { speed: t.speed, train: t.id });
    }
    if (hit) couple(t, hit, t.moving > 0);
    if (was > 0 && t.speed === 0) on('stop', { train: t.id });
  }

  // People turn up at stations over time, one at a time, up to a platform's worth.
  function gather(dt) {
    if (!layout.stations.length) return;
    stationTimer += dt;
    if (stationTimer <= 6.67 + stationWaitRng() * 6.66) return;
    stationTimer = 0;
    const candidates = layout.stations.filter((st) => (st.wait || 0) < WAIT_MAX);
    if (!candidates.length) return;
    const st = candidates[Math.floor(stationWaitRng() * candidates.length)];
    st.wait = Math.min(WAIT_MAX, (st.wait || 0) + 1);
  }

  const nearestTo = (list, at) => {
    let best = null;
    for (const item of list) {
      const d = Math.hypot(item.x - at.x, item.z - at.z);
      if (d < REACH && (!best || d < best.d)) best = { item, d };
    }
    return best && best.item;
  };

  /* A coach at a passenger station sets down whoever is going there (or anyone whose station
     has gone), then takes on whoever is waiting, each with a station of their own to go to.
     With only one station there is nowhere to go, so nobody boards. */
  function serveCoach(c, st) {
    const off = c.riders.findIndex((r) => r === st.id || r === null || !hasStation(r));
    if (off >= 0) {
      c.riders.splice(off, 1);
      on('alight', { station: st.id });
      return true;
    }
    if ((st.wait || 0) > 0 && c.riders.length < KINDS[c.kind].seats && layout.stations.length > 1) {
      const others = layout.stations.filter((s) => s.id !== st.id);
      c.riders.push(others[Math.floor(stationWaitRng() * others.length)].id);
      st.wait -= 1;
      on('board', { station: st.id });
      return true;
    }
    return false;
  }

  // A wagon at a business sets down what it takes, then loads what it makes.
  // A wagon at a platform serving these businesses: set down to the first that takes its load
  // (and has room), else load from the first with something for it.
  function serveWagon(c, list) {
    for (const b of list) if (unloadTo(c, b)) return true;
    for (const b of list) if (loadFrom(c, b)) return true;
    return false;
  }
  function unloadTo(c, b) {
    const def = BUSINESSES[b.kind];
    if (c.load && def.takes && def.takes.includes(c.load.good)) {
      const good = c.load.good;
      if (def.makes && (b.inbox[good] || 0) >= STOCK_MAX) return false;
      if (def.makes) b.inbox[good] = (b.inbox[good] || 0) + 1;
      c.load.n -= 1;
      if (!c.load.n) c.load = null;
      delivered[good] = (delivered[good] || 0) + 1;
      on('deliver', { good, business: b.id });
      checkUnlocks();
      return true;
    }
    return false;
  }
  function loadFrom(c, b) {
    const def = BUSINESSES[b.kind], hold = KINDS[c.kind].hold;
    if (!def.makes) return false;
    const good = def.makes.find((g) => GOODS[g].wagon === c.kind && (b.stock[g] || 0) > 0
      && (!c.load || (c.load.good === g && c.load.n < hold)));
    if (!good) return false;
    b.stock[good] -= 1;
    if (!b.stock[good]) delete b.stock[good];
    if (c.load) c.load.n += 1; else c.load = { good, n: 1 };
    on('load', { good, business: b.id });
    return true;
  }

  // Every vehicle of a train at a stand is served at whatever platform it is beside.
  function callAt(t, dt) {
    if (t.speed >= STAND) { for (const c of t.cars) c.wait = 0; return; }
    const poses = carsOf(t);
    t.cars.forEach((c, i) => {
      c.wait = Math.min(TRANSFER, c.wait + dt);
      if (c.wait < TRANSFER) return;
      const k = KINDS[c.kind];
      let done = false;
      if (k.seats) { const st = nearestTo(layout.stations, poses[i]); if (st) done = serveCoach(c, st); }
      else if (k.hold) {
        const own = nearestTo(layout.businesses.filter((b) => !b.free), poses[i]);
        const yard = nearestTo(layout.cargo, poses[i]);
        const list = own ? [own] : yard ? servedBy(yard) : [];
        if (list.length) done = serveWagon(c, list);
      }
      if (done) c.wait = 0;
    });
  }

  function step(dt) {
    for (const t of trains.slice()) if (trains.includes(t)) drive(t, dt);
    gather(dt);
    work(dt);
    for (const t of trains) callAt(t, dt);
  }

  const api = {
    layout, trains, step, addTrackAt, addTrackFromDrag, beginTrackDrag, updateTrackDrag, finishTrackDrag,
    addTreeAt, addSceneryAt, addStationAt, stationPreviewAt, stationPose, stationName, switchAt, deleteAt,
    addBusinessAt, businessPreviewAt, businessPose, addWagonAt, wagonPreviewAt, sceneryPreviewAt, uncoupleAt,
    pickAt, moveTo, rotate, remove, selectionPose, exists, uncoupleTrain, coupleNear, canCouple,
    addCargoAt, cargoPreviewAt, cargoPose, servedBy,
    get S() { return driven(); },
    get active() { return trains.indexOf(driven()); },
    get delivered() { return { ...delivered }; },
    isUnlocked,
    // what is still to earn, and how far along each is: [{ kind, label, good, n, have }]
    locked: () => [...Object.entries(BUSINESSES), ...Object.entries(BUILDINGS)]
      .filter(([kind, def]) => def.unlock && !isUnlocked(kind))
      .map(([kind, def]) => ({ kind, label: def.label, ...def.unlock, have: delivered[def.unlock.good] || 0 })),
    cars: () => trains.flatMap(carsOf),
    capacity: (t = driven()) => seatsOf(t),
    passengers: (t = driven()) => ridersOf(t),
    // where the people on board are going, by station id, with how many to each
    destinations: (t = driven()) => {
      const out = new Map();
      for (const c of t.cars) for (const r of c.riders) out.set(r, (out.get(r) || 0) + 1);
      return out;
    },
    cargo: (t = driven()) => t.cars.reduce((s, c) => {
      const hold = KINDS[c.kind].hold || 0;
      return { n: s.n + (c.load ? c.load.n : 0), hold: s.hold + hold };
    }, { n: 0, hold: 0 }),
    setThrottle(v) { driven().throttle = clamp01(v); },
    setBrake(v) { driven().brake = clamp01(v); },
    setReverser(dir) { driven().dir = dir < 0 ? -1 : 1; },
    whistle() { on('whistle', { train: driven().id }); },
    save: () => ({
      v: SAVE_V, seed, driven: drivenVid,
      trains: trains.map((t) => ({
        id: t.id,
        vehicles: t.cars.map((c) => ({
          vid: c.vid, kind: c.kind,
          ...(KINDS[c.kind].seats ? { riders: c.riders.slice() } : {}),
          ...(KINDS[c.kind].hold ? { load: c.load ? { ...c.load } : null } : {}),
        })),
        piece: t.piece, d: +t.d.toFixed(3), odo: +t.odo.toFixed(3), laps: t.laps, ended: t.ended, dir: t.dir,
        route: t.trail.map((cross) => ({ ...cross })),
      })),
      branches: layout.branches.map((b) => ({ ...b, path: copyPath(b.path) })),
      scenery: layout.scenery.map((item) => ({ ...item })),
      stations: layout.stations.map((station) => ({ id: station.id, x: station.x, z: station.z, h: station.h || 0, wait: station.wait || 0 })),
      businesses: layout.businesses.map((b) => ({ id: b.id, kind: b.kind, x: b.x, z: b.z, h: b.h, stock: { ...b.stock }, inbox: { ...b.inbox }, ...(b.free ? { free: true } : {}) })),
      cargo: layout.cargo.map((c) => ({ id: c.id, x: c.x, z: c.z, h: c.h })),
      delivered: { ...delivered },
      earned: [...earned],
    }),
    text: () => {
      const S = driven();
      return JSON.stringify({
        seed, trains: trains.length, vehicles: S.cars.map((c) => c.kind).join(','), piece: S.piece, d: +S.d.toFixed(2),
        speed: +S.speed.toFixed(2), dir: S.dir, throttle: S.throttle, brake: S.brake, ended: S.ended,
        odo: +S.odo.toFixed(1), laps: S.laps, passengers: ridersOf(S), cargo: api.cargo(S).n,
        businesses: layout.businesses.length, loop: +layout.length.toFixed(1), pieces: layout.pieces.length,
      });
    },
  };
  return api;
}
