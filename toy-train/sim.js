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

   The layout is a track graph: `pieces` are straights and quarter curves, each with the
   ids of what follows (`next`) and what came before (`prev`). A position on it is
   { piece, d }: d units along that piece. Today every piece has one way on, so the graph
   is a single loop; points will be a piece with two entries in `next`.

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

// ---------- the track ----------
// Where a point d along a piece is, and which way the track runs there.
export function poseOn(p, d) {
  if (p.kind === 'straight') return { x: p.x + Math.cos(p.h) * d, z: p.z + Math.sin(p.h) * d, h: p.h };
  const h = p.h + p.turn * d / p.r;
  return { x: p.cx + p.r * p.turn * Math.sin(h), z: p.cz - p.r * p.turn * Math.cos(h), h };
}

// The position `dist` further along the track from pos (or back along it, if negative).
// It follows the first way on at every joint; with points it will follow how they are set.
export function along(layout, pos, dist) {
  let p = layout.pieces[pos.piece], d = pos.d + dist;
  while (d > p.len) { d -= p.len; p = layout.pieces[p.next[0]]; }
  while (d < 0) { p = layout.pieces[p.prev[0]]; d += p.len; }
  return { piece: p.id, d };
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
    p.id = i; p.at = at; at += p.len;
    p.next = [(i + 1) % pieces.length];
    p.prev = [(i + pieces.length - 1) % pieces.length];
  });

  const layout = {
    seed, pieces, length: at,
    table: { hx: w * CELL / 2 + TABLE_MARGIN, hz: d * CELL / 2 + TABLE_MARGIN },   // half sizes
    scenery: [],
  };
  const trainLen = CARS.reduce((s, c) => s + c.len + COUPLING, -COUPLING);
  layout.start = { piece: 0, d: Math.min(pieces[0].len, pieces[0].len / 2 + trainLen / 2) };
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

// ---------- the train ----------
export function createTrain({ seed = 1, saved = null, on = () => {} } = {}) {
  const layout = buildLayout(seed);
  const S = {
    seed,
    piece: layout.start.piece, d: layout.start.d,   // the locomotive's nose
    speed: 0, throttle: 0, brake: 0,
    odo: 0,                                         // distance run since it was first put down
    laps: 0,
  };
  // a save is only good for the layout it was made on
  if (saved && saved.v === 1 && saved.seed === seed && layout.pieces[saved.piece]
    && saved.d >= 0 && saved.d <= layout.pieces[saved.piece].len && saved.odo >= 0) {
    S.piece = saved.piece; S.d = saved.d; S.odo = saved.odo;
    S.laps = Math.floor(S.odo / layout.length);
  }

  const clamp01 = (v) => Math.min(1, Math.max(0, +v || 0));

  function step(dt) {
    const was = S.speed;
    const a = S.throttle * POWER - DRAG * S.speed - ROLL - S.brake * BRAKE;
    S.speed = Math.max(0, S.speed + a * dt);
    const dist = S.speed * dt;
    if (dist > 0) {
      const to = along(layout, S, dist);
      S.piece = to.piece; S.d = to.d;
      const beat = Math.floor(S.odo / CHUFF);
      S.odo += dist;
      if (S.throttle > 0 && Math.floor(S.odo / CHUFF) !== beat) on('chuff', { speed: S.speed });
      const laps = Math.floor(S.odo / layout.length);
      if (laps > S.laps) { S.laps = laps; on('lap', { laps }); }
    }
    if (was > 0 && S.speed === 0) on('stop', {});
  }

  // Each vehicle rides on two bogies; it sits midway between them and points from the
  // back one to the front one, which is what swings it through a curve.
  function cars() {
    let back = 0;                                   // how far behind the nose this one starts
    return CARS.map((c) => {
      const mid = back + c.len / 2, wb = c.len * 0.6;
      const f = poseOn2(along(layout, S, -(mid - wb / 2))), r = poseOn2(along(layout, S, -(mid + wb / 2)));
      back += c.len + COUPLING;
      return { kind: c.kind, len: c.len, x: (f.x + r.x) / 2, z: (f.z + r.z) / 2, h: Math.atan2(f.z - r.z, f.x - r.x) };
    });
  }
  const poseOn2 = (pos) => poseOn(layout.pieces[pos.piece], pos.d);

  return {
    S, layout, step, cars,
    setThrottle(v) { S.throttle = clamp01(v); },
    setBrake(v) { S.brake = clamp01(v); },
    whistle() { on('whistle', {}); },
    save: () => ({ v: 1, seed, piece: S.piece, d: +S.d.toFixed(3), odo: +S.odo.toFixed(3) }),
    text: () => JSON.stringify({
      seed, piece: S.piece, d: +S.d.toFixed(2), speed: +S.speed.toFixed(2), throttle: S.throttle, brake: S.brake,
      odo: +S.odo.toFixed(1), laps: S.laps, loop: +layout.length.toFixed(1), pieces: layout.pieces.length,
    }),
  };
}
