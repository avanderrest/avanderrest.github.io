/* Toy Train: the rules.

     const tt = createTrain({ seed, saved, on });
     tt.setThrottle(0..1); tt.setBrake(0..1); tt.whistle(); tt.step(dt);
     tt.cars()      where each vehicle is now: [{ kind, x, z, h }]
     tt.save()      what to keep; hand it back as `saved` with the same seed

   No page access: the layout comes from the seed, time is whatever step(dt) is given, and
   anything the page should react to goes out through on(event, data):

     chuff { speed }   one beat of the engine, while the throttle is open
     whistle
     lap { laps }      the nose passed the place it started from
     stop              the train came to rest (the page saves here)
     end               the train reached a siding's dead end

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
export const CARS = [             // nose first
  { kind: 'loco', len: 3.6 },
  { kind: 'carriage', len: 3.2 },
  { kind: 'carriage', len: 3.2 },
];
const TABLE_MARGIN = 6;           // table past the outermost track
const SCENERY_MAX = 22;
const BRANCH_LENGTH = CELL * 2;
export const GRID = CELL / 2;     // the invisible grid a station snaps to
const STATION_MAX = 20;
const STATION_SNAP = CELL * 0.75; // how close a track end must come to reach a station
const STATION_REACH = 2.4;        // once reached, the station sits at the track end

// ---------- the track ----------
// Where a point d along a piece is, and which way the track runs there.
export function poseOn(p, d) {
  if (p.kind === 'straight') return { x: p.x + Math.cos(p.h) * d, z: p.z + Math.sin(p.h) * d, h: p.h };
  const h = p.h + p.turn * d / p.r;
  return { x: p.cx + p.r * p.turn * Math.sin(h), z: p.cz - p.r * p.turn * Math.cos(h), h };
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
    table, baseTable: { ...table },
    scenery: [], stations: [],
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

// The camera frames the track and anything built beside it, including stations.
function updateTableBounds(layout) {
  const bounds = { ...layout.baseTable };
  const take = (x, z, margin) => {
    bounds.hx = Math.max(bounds.hx, Math.abs(x) + margin);
    bounds.hz = Math.max(bounds.hz, Math.abs(z) + margin);
  };
  for (const p of layout.pieces) {
    for (let d = 0; d <= p.len; d += 1) {
      const q = poseOn(p, d);
      take(q.x, q.z, TABLE_MARGIN);
    }
  }
  for (const s of layout.stations) take(s.x, s.z, TABLE_MARGIN + CELL / 2);
  layout.table = bounds;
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
  const allowed = ['tree', 'bush', 'rock', 'house'];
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

// ---------- the train ----------
export function createTrain({ seed = 1, saved = null, on = () => {} } = {}) {
  const layout = buildLayout(seed);
  let restored = false, tookPosition = false;
  if (saved && (saved.v === 2 || saved.v === 3 || saved.v === 4 || saved.v === 5) && saved.seed === seed) {
    const branches = validBranches(layout, saved.branches), scenery = validScenery(saved.scenery);
    const stations = saved.stations === undefined ? [] : validStations(saved.stations);
    if (branches && scenery && stations) {
      layout.branches = branches;
      layout.scenery = scenery;
      layout.stations = stations;
      rebuildGraph(layout);
      restored = true;
    }
  }
  let stationTimer = 0;
  const CAPACITY = 32;
  const S = {
    seed,
    piece: layout.start.piece, d: layout.start.d,   // the locomotive's nose
    speed: 0, throttle: 0, brake: 0,
    odo: 0,                                         // distance run since it was first put down
    laps: 0,
    ended: false,
    passengers: 0,
    passengerDest: null,
  };
  const stationWaitRng = streamFor(seed, 'station-wait');
  if (saved && (saved.v === 1 || restored) && saved.seed === seed && Number.isInteger(saved.piece)
    && layout.pieces[saved.piece] && Number.isFinite(saved.d) && saved.d >= 0
    && saved.d <= layout.pieces[saved.piece].len && Number.isFinite(saved.odo) && saved.odo >= 0) {
    S.piece = saved.piece; S.d = saved.d; S.odo = saved.odo;
    S.laps = restored && Number.isInteger(saved.laps) && saved.laps >= 0 ? saved.laps : Math.floor(S.odo / layout.length);
    S.ended = !!saved.ended && layout.pieces[S.piece].next.length === 0;
    tookPosition = true;
  }

  let trackPreview = null;
  const clamp01 = (v) => Math.min(1, Math.max(0, +v || 0));

  /* At a merge a piece has two predecessors, and `prev[0]` is not necessarily the one the
     train came by. Keep the nose's last crossings so the vehicles behind it follow the same
     route instead of hopping onto the other track. Only a few pieces back are ever needed. */
  const TRAIL_MAX = 32;
  let trail = [{ piece: S.piece, from: null }];
  let trailD = S.d;
  if (saved && (saved.v === 4 || saved.v === 5) && tookPosition && Array.isArray(saved.route) && saved.route.length
    && saved.route.every((cross) => cross && Number.isInteger(cross.piece) && layout.pieces[cross.piece]
      && (cross.from == null || (Number.isInteger(cross.from) && layout.pieces[cross.from])))
    && saved.route[saved.route.length - 1].piece === S.piece) {
    trail = saved.route.slice(-TRAIL_MAX).map((cross) => ({ piece: cross.piece, from: cross.from ?? null }));
    trailD = S.d;
  }

  function resetTrail() {
    trail = [{ piece: S.piece, from: null }];
    trailD = S.d;
  }

  // Track edits and the tests can move the nose without going through step().
  function syncTrail() {
    const last = trail[trail.length - 1];
    if (last.piece !== S.piece || Math.abs(S.d - trailD) > 1e-6) resetTrail();
  }

  function noteCross(from, to) {
    trail.push({ piece: to, from });
    if (trail.length > TRAIL_MAX) trail.shift();
  }

  function previousPiece(id) {
    for (let i = trail.length - 1; i >= 0; i--) {
      if (trail[i].piece !== id) continue;
      return trail[i].from != null ? trail[i].from : layout.pieces[id].prev[0];
    }
    return layout.pieces[id].prev[0];
  }

  // How far back along the route actually travelled, not just along the first prev.
  function backAlong(dist) {
    syncTrail();
    let p = layout.pieces[S.piece], d = S.d - dist;
    for (let guard = 0; d < 0 && guard < TRAIL_MAX * 2; guard++) {
      const prev = previousPiece(p.id);
      if (prev == null) return { piece: p.id, d: 0, ended: true };
      p = layout.pieces[prev]; d += p.len;
    }
    return { piece: p.id, d: Math.max(0, d), ended: false };
  }

  function positionKey() {
    const p = layout.pieces[S.piece];
    return p.branchId != null
      ? { branchId: p.branchId, branchPart: p.branchPart, d: S.d }
      : { baseId: p.baseId, d: p.baseStart + S.d };
  }

  function restorePosition(key) {
    let p = key.branchId != null
      ? layout.pieces.find((piece) => piece.branchId === key.branchId && piece.branchPart === key.branchPart)
      : layout.pieces.find((piece) => piece.baseId === key.baseId
        && key.d >= piece.baseStart - 1e-7 && key.d <= piece.baseEnd + 1e-7);
    if (!p && key.branchId != null) {
      p = branchEndPiece(layout, key.branchId);
      if (p) {
        S.piece = p.id; S.d = p.len;
        resetTrail();
        return;
      }
    }
    if (p) {
      S.piece = p.id;
      S.d = key.branchId != null ? Math.min(key.d, p.len) : Math.max(0, Math.min(p.len, key.d - p.baseStart));
    } else {
      S.piece = layout.start.piece; S.d = layout.start.d;
    }
    resetTrail();
  }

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
        const key = positionKey(), wasEnded = S.ended && key.branchId === branch.id;
        branch.path = copyPath(branch.path);
        branch.path[branch.path.length - 1].length += extension;
        branch.length += extension;
        rebuildGraph(layout); restorePosition(key);
        const stationId = reachStation(branchEndPiece(layout, branch.id));
        if (wasEnded) S.ended = false;
        return { ok: true, type: 'extended', id: branch.id, stationId };
      }
    }

    const target = trackTargetAt(x, z);
    if (!target) return { ok: false, reason: 'no-track' };
    if (layout.branches.length >= 20) return { ok: false, reason: 'too-many-branches' };

    const key = positionKey();
    const id = Math.max(0, ...layout.branches.map((b) => b.id)) + 1;
    layout.branches.push({
      id, baseId: target.base.id, d: target.d, side: side < 0 ? -1 : 1,
      length: requestedLength, path: [{ length: requestedLength, turn: 0 }], active: false,
    });
    rebuildGraph(layout); restorePosition(key);
    const stationId = reachStation(branchEndPiece(layout, id));
    return { ok: true, type: 'branch', id, stationId };
  }

  function beginTrackDrag(x, z) {
    if (trackPreview) return { ok: false, reason: 'drag-in-progress' };
    for (const branch of layout.branches) {
      const endPiece = branchEndPiece(layout, branch.id);
      const end = poseOn(endPiece, endPiece.len);
      if (Math.hypot(end.x - x, end.z - z) < 3) {
        if (branch.length >= CELL * 25) return { ok: false, reason: 'maximum-length' };
        trackPreview = {
          type: 'extended', id: branch.id, start: { x, z }, originalLength: branch.length,
          originalPath: copyPath(branch.path), length: 0, side: branch.side,
          heading: endPiece.h,
          position: positionKey(), ended: S.ended,
        };
        return { ok: true, type: trackPreview.type, id: branch.id };
      }
    }

    const target = trackTargetAt(x, z);
    if (!target) return { ok: false, reason: 'no-track' };
    if (layout.branches.length >= 20) return { ok: false, reason: 'too-many-branches' };
    trackPreview = {
      type: 'branch', id: Math.max(0, ...layout.branches.map((b) => b.id)) + 1,
      baseId: target.base.id, d: target.d, start: { x, z }, length: 0, side: 1,
      position: positionKey(), ended: S.ended,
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
      S.ended = length > 0 ? false : preview.ended;
    }

    if (changed) {
      const key = positionKey();
      rebuildGraph(layout);
      restorePosition(key);
      // Clear scenery/stations that would block the new track
      const branch = layout.branches.find((b) => b.id === preview.id);
      if (branch) {
        const pts = [];
        const endPiece = branchEndPiece(layout, preview.id);
        if (endPiece) {
          for (let d = 0; d <= endPiece.len; d += 1) pts.push(poseOn(endPiece, d));
        }
        // also check other branch pieces roughly
        for (const p of layout.pieces.filter((piece) => piece.branchId === branch.id)) {
          for (let d = 0; d <= p.len; d += 2) pts.push(poseOn(p, d));
        }
        layout.scenery = layout.scenery.filter((item) => !pts.some((q) => Math.hypot(q.x - item.x, q.z - item.z) < 1.8));
        layout.stations = layout.stations.filter((st) => !pts.some((q) => Math.hypot(q.x - st.x, q.z - st.z) < 2.2));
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
      if (changed) {
        rebuildGraph(layout);
        restorePosition(preview.position);
      }
      S.ended = preview.ended;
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

  function addTreeAt(x, z) {
    const px = Math.round(x / 2) * 2, pz = Math.round(z / 2) * 2;
    if (Math.abs(px) > 1400 || Math.abs(pz) > 1400 || distanceToTrack(px, pz) < 2.4
      || layout.scenery.some((item) => Math.hypot(item.x - px, item.z - pz) < 2)
      || layout.stations.some((station) => Math.hypot(station.x - px, station.z - pz) < 3)) return false;
    if (layout.scenery.length >= 100) return false;
    layout.scenery.push({ kind: 'tree', x: px, z: pz, rot: 0, size: 1, room: 2.4, custom: true });
    return true;
  }

  /* A station is a grid point, not a piece of track: the player draws a siding to it. Once a
     track end comes near, the station snaps onto that end (itself on the grid) and turns its
     platform to face the rails. Until then the platform stands beside the nearest straight. */
  function stationPose(station) {
    const h = Number.isFinite(station.h) ? station.h : 0;
    return { id: station.id, x: station.x, z: station.z, h, connected: true, wait: station.wait || 0 };
  }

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

  function stationPreviewAt(x, z) {
    let best = null;
    for (const p of layout.pieces) {
      for (let d = 0; d <= p.len; d += 1) {
        const q = poseOn(p, d);
        const dist = Math.hypot(q.x - x, q.z - z);
        if (!best || dist < best.dist) best = { p, d, q, dist };
      }
    }
    if (!best || best.dist > 15) return null;
    const side = 1;
    const offset = 2.2;
    const sx = best.q.x - Math.sin(best.q.h) * offset * side;
    const sz = best.q.z + Math.cos(best.q.h) * offset * side;
    const blocked = layout.scenery.some((item) => Math.hypot(item.x - sx, item.z - sz) < 1.6)
      || layout.stations.some((station) => Math.hypot(station.x - sx, station.z - sz) < 1.6);
    return { x: sx, z: sz, h: best.q.h, blocked };
  }

  function addStationAt(x, z) {
    const preview = stationPreviewAt(x, z);
    if (!preview) return { ok: false, reason: 'no-track' };
    if (preview.blocked) return { ok: false, reason: 'no-room' };
    if (layout.stations.length >= STATION_MAX) return { ok: false, reason: 'too-many' };
    const id = Math.max(0, ...layout.stations.map((station) => station.id)) + 1;
    layout.stations.push({ id, x: preview.x, z: preview.z, h: preview.h, wait: 0 });
    updateTableBounds(layout);
    return { ok: true, id, x: preview.x, z: preview.z };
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
    let nearestStation = -1, stationDistance = Infinity;
    layout.stations.forEach((station, i) => {
      const pose = stationPose(station);
      const px = station.x - Math.sin(pose.h) * 1.3, pz = station.z + Math.cos(pose.h) * 1.3;
      const d = Math.min(Math.hypot(station.x - x, station.z - z), Math.hypot(px - x, pz - z));
      if (d < stationDistance) { nearestStation = i; stationDistance = d; }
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
      && stationDistance <= sceneryDistance) {
      const [station] = layout.stations.splice(nearestStation, 1);
      updateTableBounds(layout);
      return { ok: true, type: 'station', id: station.id };
    }
    if (nearestBranch && trackDistance < 2.4 && trackDistance <= sceneryDistance) {
      if (layout.pieces[S.piece].branchId === nearestBranch.id) return { ok: false, reason: 'train-on-branch' };
      const key = positionKey();
      layout.branches = layout.branches.filter((b) => b.id !== nearestBranch.id);
      rebuildGraph(layout); restorePosition(key);
      return { ok: true, type: 'branch', id: nearestBranch.id };
    }
    if (nearestScenery >= 0 && sceneryDistance < 3) {
      const [item] = layout.scenery.splice(nearestScenery, 1);
      return { ok: true, type: item.kind };
    }
    return { ok: false, reason: 'nothing-here' };
  }

  function step(dt) {
    if (S.ended) return;
    syncTrail();
    const was = S.speed;
    const a = S.throttle * POWER - DRAG * S.speed - ROLL - S.brake * BRAKE;
    S.speed = Math.max(0, S.speed + a * dt);
    const dist = S.speed * dt;
    if (dist > 0) {
      const to = along(layout, S, dist, noteCross);
      S.piece = to.piece; S.d = to.d;
      trailD = S.d;
      const beat = Math.floor(S.odo / CHUFF);
      S.odo += to.travelled == null ? dist : to.travelled;
      if (S.throttle > 0 && Math.floor(S.odo / CHUFF) !== beat) on('chuff', { speed: S.speed });
      if (to.laps) { S.laps += to.laps; on('lap', { laps: S.laps }); }
      if (to.ended) {
        S.speed = 0; S.throttle = 0; S.ended = true;
        on('end', {});
      }
    }
    if (was > 0 && S.speed === 0) on('stop', {});

    // spawn waiting people at stations over time (slower)
    const MAX_WAIT = 12;
    if (layout.stations.length > 0) {
      stationTimer += dt;
      if (stationTimer > 6.67 + stationWaitRng() * 6.66) {
        stationTimer = 0;
        const candidates = layout.stations.filter((st) => (st.wait || 0) < MAX_WAIT);
        if (candidates.length > 0) {
          const st = candidates[Math.floor(stationWaitRng() * candidates.length)];
          st.wait = Math.min(MAX_WAIT, (st.wait || 0) + 1);
        }
      }
    }
    // boarding/alighting at stations
    if (layout.stations.length > 0) {
      const head = poseOn(layout.pieces[S.piece], S.d);
      for (const st of layout.stations) {
        const dx = st.x - head.x, dz = st.z - head.z;
        const distTo = Math.hypot(dx, dz);
        if (distTo >= 7.0) continue;
        if (S.speed >= 0.35) continue;
        // debug off

        // alight if this is destination (one per ~0.5s when stopped)
        if ((S.passengers || 0) > 0 && S.passengerDest === st.id) {
          if (!st._alightTimer) st._alightTimer = 0;
          st._alightTimer += dt;
          if (st._alightTimer >= 0.5) {
            st._alightTimer = 0;
            S.passengers -= 1;
            
            if (S.passengers <= 0) { S.passengers = 0; S.passengerDest = null; }
          }
        } else if ((S.passengers || 0) < CAPACITY && (st.wait || 0) > 0) {
          if (!st._boardTimer) st._boardTimer = 0;
          st._boardTimer += dt;
          if (st._boardTimer >= 0.6) {
            st._boardTimer = 0;
            S.passengers = (S.passengers || 0) + 1;
            st.wait = Math.max(0, (st.wait || 0) - 1);
            
            if (S.passengerDest == null && layout.stations.length > 1) {
              const others = layout.stations.filter(s => s.id !== st.id);
              S.passengerDest = others[Math.floor(stationWaitRng() * others.length)].id;
            } else if (S.passengerDest == null && layout.stations.length === 1) {
              S.passengerDest = st.id;
            }
          }
        } else if ((S.passengers || 0) > 0 && S.passengerDest != null && S.passengerDest !== st.id && (st.wait || 0) > 0 && (S.passengers || 0) < CAPACITY) {
          // allow boarding even if have a dest (different station) — this was the likely issue
          if (!st._boardTimer) st._boardTimer = 0;
          st._boardTimer += dt;
          if (st._boardTimer >= 0.6) {
            st._boardTimer = 0;
            S.passengers = (S.passengers || 0) + 1;
            st.wait = Math.max(0, (st.wait || 0) - 1);
            console.log('[tt] board 1 (while enroute) at st', st.id, 'wait->', st.wait, 'pax->', S.passengers, 'dest->', S.passengerDest);
          }
        }
      }
    }
  }

  // Each vehicle rides on two bogies; it sits midway between them and points from the
  // back one to the front one, which is what swings it through a curve. Both bogies walk
  // back along the route the nose actually took, so a merge cannot strand a carriage.
  function cars() {
    let back = 0;                                   // how far behind the nose this one starts
    return CARS.map((c) => {
      const mid = back + c.len / 2, wb = c.len * 0.6;
      const f = poseOn2(backAlong(mid - wb / 2)), r = poseOn2(backAlong(mid + wb / 2));
      back += c.len + COUPLING;
      return { kind: c.kind, len: c.len, x: (f.x + r.x) / 2, z: (f.z + r.z) / 2, h: Math.atan2(f.z - r.z, f.x - r.x) };
    });
  }
  const poseOn2 = (pos) => poseOn(layout.pieces[pos.piece], pos.d);

  return {
    S, layout, step, cars, addTrackAt, addTrackFromDrag, beginTrackDrag, updateTrackDrag, finishTrackDrag,
    addTreeAt, addStationAt, stationPreviewAt, stationPose, switchAt, deleteAt,
    setThrottle(v) { S.throttle = S.ended ? 0 : clamp01(v); },
    setBrake(v) { S.brake = clamp01(v); },
    whistle() { on('whistle', {}); },
    save: () => ({
      v: 5, seed, piece: S.piece, d: +S.d.toFixed(3), odo: +S.odo.toFixed(3), laps: S.laps, ended: S.ended,
      route: trail.map((cross) => ({ ...cross })),
      branches: layout.branches.map((b) => ({ ...b, path: copyPath(b.path) })),
      scenery: layout.scenery.map((item) => ({ ...item })),
      stations: layout.stations.map((station) => ({ id: station.id, x: station.x, z: station.z, h: station.h || 0, wait: station.wait || 0 })),
    }),
    text: () => JSON.stringify({
      seed, piece: S.piece, d: +S.d.toFixed(2), speed: +S.speed.toFixed(2), throttle: S.throttle, brake: S.brake, ended: S.ended,
      odo: +S.odo.toFixed(1), laps: S.laps, loop: +layout.length.toFixed(1), pieces: layout.pieces.length,
    }),
  };
}
