/* The Wizard's Muddle: the rules. A wizard's study after the cat has been through it: 180
   things strewn over the floor, the desk and the shelves of a little 3D room, never more
   than three deep anywhere. The owl sets a riddle ("I spy something that keeps time, but
   has no hands"); a tap on a thing that is not it pings the detector, which beeps hotter
   the nearer the tap is. A thing can lie under or behind others, so moving things aside is
   part of searching. Anything can be picked up and let go anywhere: it falls, tumbles and
   comes to rest wherever it lands (real rigid-body physics, cannon-es), so putting things
   away is balancing them on a shelf, the sill, the desk or the bookcase tops. Nothing has
   a slot. Nothing is timed and nothing is lost.

   The other way round, you pick a thing and describe it, and the owl guesses from the
   words (guess()).

   No page access in here: dice come from the seed, time as step(dt), and what the page
   should react to goes out through on(event, data). The physics library is plain
   JavaScript, so all of it runs in Node for the tests. */

import * as CANNON from './vendor/cannon/cannon-es.js';
import { THINGS, SYNONYMS, LOOKS } from './content.js';
import { BODY } from './bodies.js';
import { streamFor, shuffle, pick, hashString } from '../lib/rng.js';

// ---------- constants ----------
// The room, in units (100 of the old flat room's pixels). Floor at y = 0, the back wall at
// z = -3, open at the front (z = 3) like a dollhouse.
export const ROOM = { x0: -6, x1: 6, z0: -3, z1: 3, h: 7.2 };
export const CASES = [{ x0: -5.9, x1: -3.3 }, { x0: 3.3, x1: 5.9 }];   // the two bookcases, against the back wall
export const CASE = { d: 0.78, h: 5.3, side: 0.1, plinth: 0.95 };      // depth, height, side boards, closed cupboard below
export const PLANKS = [0.95, 2.05, 3.15, 4.25];                         // shelf tops, bottom to top
export const BOARD = 0.1;                                               // shelf thickness
export const RAIL = { h: 0.06, d: 0.04 };                               // the moulding along a shelf's front edge, so round things stay put
export const BOOKS = { d: 0.16, h: 0.5 };                               // the painted books along the back of each shelf
export const SILL = { x0: -1.6, x1: 1.6, y: 3.3, d: 0.5 };              // the window sill
export const WINDOW = { x0: -1.5, x1: 1.5, y0: 3.3, y1: 5.6 };
export const DESK = { x0: -3.05, x1: -0.25, z0: -2.75, z1: -1.35, y: 1.55, leg: 0.14 };
export const CAULDRON = { x: 1.55, z: -1.45, r: 0.82, h: 1.05 };
export const WALL_SHELF = { x0: 1.85, x1: 3.15, d: 0.42, ys: [2.95, 4.15] };
export const FLOOR = { x0: -5.75, x1: 5.75, z0: -2.1, z1: 2.55 };       // where the mess may land on the floor
export const HUNT = 8;              // riddles per mess
export const CHARGE = 5;            // detector pings held
export const RECHARGE = 1.8;        // seconds per ping refilled
export const DEPTH = 3;             // the most things the mess ever has on top of each other
export const GRAVITY = 20;          // toy-sized things fall briskly
const STEP = 1 / 120;               // physics step (thin things on thin shelves need small ones)
const CELL = 0.08;                  // the grid the mess counts depth on
const ZONES = [['floor', 0.74], ['shelf', 0.17], ['desk', 0.09]];
const HEAT = [[0.55, 'here'], [1.2, 'hot'], [2.2, 'warm'], [3.6, 'cool'], [Infinity, 'cold']];
const KNOCK = 1.4;                  // impact speed that makes a sound
const HOLD_PULL = 14, HOLD_MAX = 9; // how hard a held thing follows the pointer, and its top speed
const THROW_MAX = 2.5;              // a let-go thing keeps at most this much of its swing

export const KINDS = THINGS.map((t) => t.kind);
export const THING = Object.fromEntries(THINGS.map((t) => [t.kind, t]));
export { THINGS, BODY };
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ---------- the room ----------
// Everything a thing can be put away on (the floor is not one), as boxes of air above a top.
export const SURFACES = [
  ...CASES.flatMap((c, i) => [
    { id: `case${i}-top`, x0: c.x0, x1: c.x1, z0: ROOM.z0, z1: ROOM.z0 + CASE.d, y: CASE.h, top: true },
    ...PLANKS.map((y, j) => ({ id: `case${i}-${j}`, x0: c.x0 + CASE.side, x1: c.x1 - CASE.side, z0: ROOM.z0 + 0.06 + BOOKS.d, z1: ROOM.z0 + CASE.d - RAIL.d, y, shelf: true })),
  ]),
  { id: 'sill', x0: SILL.x0, x1: SILL.x1, z0: ROOM.z0, z1: ROOM.z0 + SILL.d - RAIL.d, y: SILL.y, shelf: true },
  ...WALL_SHELF.ys.map((y, j) => ({ id: `wall-${j}`, x0: WALL_SHELF.x0, x1: WALL_SHELF.x1, z0: ROOM.z0, z1: ROOM.z0 + WALL_SHELF.d - RAIL.d, y, shelf: true })),
  { id: 'desk', x0: DESK.x0, x1: DESK.x1, z0: DESK.z0, z1: DESK.z1, y: DESK.y, desk: true },
];
const FLOOR_SURF = { id: 'floor', x0: FLOOR.x0, x1: FLOOR.x1, z0: FLOOR.z0, z1: FLOOR.z1, y: 0 };

// The surface a thing at p rests on, or null for the floor (and anything heaped on it).
export function surfaceAt(p) {
  for (const s of SURFACES) {
    if (p[0] < s.x0 - 0.03 || p[0] > s.x1 + 0.03 || p[2] < s.z0 - 0.08 || p[2] > s.z1 + 0.08) continue;
    if (p[1] > s.y && p[1] < s.y + (s.top ? 1.6 : 1.08)) return s;
  }
  return null;
}
export const onFloor = (it) => !surfaceAt(it.p);

// The solid room, as static boxes: [cx, cy, cz, hx, hy, hz] (centre and half sizes).
export function roomBoxes() {
  const B = [];
  const add = (x0, x1, y0, y1, z0, z1) => B.push([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2]);
  add(ROOM.x0 - 1, ROOM.x1 + 1, -1, 0, ROOM.z0 - 1, ROOM.z1 + 1);              // floor
  add(ROOM.x0 - 1, ROOM.x1 + 1, 0, ROOM.h, ROOM.z0 - 0.5, ROOM.z0);            // back wall
  add(ROOM.x0 - 0.5, ROOM.x0, 0, ROOM.h, ROOM.z0, ROOM.z1 + 1);                // side walls
  add(ROOM.x1, ROOM.x1 + 0.5, 0, ROOM.h, ROOM.z0, ROOM.z1 + 1);
  for (const c of CASES) {
    const z0 = ROOM.z0, z1 = ROOM.z0 + CASE.d;
    add(c.x0, c.x0 + CASE.side, 0, CASE.h, z0, z1);
    add(c.x1 - CASE.side, c.x1, 0, CASE.h, z0, z1);
    add(c.x0, c.x1, CASE.h - BOARD, CASE.h, z0, z1);                            // top
    add(c.x0 + CASE.side, c.x1 - CASE.side, 0, CASE.plinth, z0, z1);             // the cupboard below the first shelf
    for (const y of PLANKS.slice(1)) add(c.x0 + CASE.side, c.x1 - CASE.side, y - BOARD, y, z0, z1);
    for (const y of PLANKS) add(c.x0 + CASE.side, c.x1 - CASE.side, y, y + BOOKS.h, z0, z0 + 0.06 + BOOKS.d);
    for (const y of PLANKS) add(c.x0 + CASE.side, c.x1 - CASE.side, y, y + RAIL.h, z1 - RAIL.d, z1);
  }
  add(SILL.x0, SILL.x1, SILL.y - 0.14, SILL.y, ROOM.z0, ROOM.z0 + SILL.d);
  add(SILL.x0, SILL.x1, SILL.y, SILL.y + RAIL.h, ROOM.z0 + SILL.d - RAIL.d, ROOM.z0 + SILL.d);
  for (const y of WALL_SHELF.ys) {
    add(WALL_SHELF.x0, WALL_SHELF.x1, y - 0.08, y, ROOM.z0, ROOM.z0 + WALL_SHELF.d);
    add(WALL_SHELF.x0, WALL_SHELF.x1, y, y + RAIL.h, ROOM.z0 + WALL_SHELF.d - RAIL.d, ROOM.z0 + WALL_SHELF.d);
  }
  add(DESK.x0, DESK.x1, DESK.y - 0.1, DESK.y, DESK.z0, DESK.z1);
  for (const x of [DESK.x0 + DESK.leg / 2 + 0.04, DESK.x1 - DESK.leg / 2 - 0.04])
    for (const z of [DESK.z0 + DESK.leg / 2 + 0.04, DESK.z1 - DESK.leg / 2 - 0.04])
      add(x - DESK.leg / 2, x + DESK.leg / 2, 0, DESK.y - 0.1, z - DESK.leg / 2, z + DESK.leg / 2);
  return B;
}

// ---------- shapes ----------
const half = (kind) => { const b = BODY[kind]; return [b.w / 2, b.h / 2, b.d / 2]; };
// how far a thing reaches from its middle, roughly
export const reach = (kind) => { const b = BODY[kind]; return Math.max(b.w, b.h, b.d) / 2; };
function shapeFor(kind) {
  const b = BODY[kind];
  if (b.s === 'ball') return new CANNON.Sphere(b.w / 2);
  if (b.s === 'cyl') return new CANNON.Cylinder(b.w / 2, b.w / 2, b.h, 10);
  return new CANNON.Box(new CANNON.Vec3(b.w / 2, b.h / 2, b.d / 2));
}
// The world-axis half sizes of a thing turned by quaternion q.
function extents(kind, q) {
  const [hx, hy, hz] = half(kind), Q = new CANNON.Quaternion(...q);
  const ax = Q.vmult(new CANNON.Vec3(hx, 0, 0)), ay = Q.vmult(new CANNON.Vec3(0, hy, 0)), az = Q.vmult(new CANNON.Vec3(0, 0, hz));
  return [Math.abs(ax.x) + Math.abs(ay.x) + Math.abs(az.x), Math.abs(ax.y) + Math.abs(ay.y) + Math.abs(az.y), Math.abs(ax.z) + Math.abs(ay.z) + Math.abs(az.z)];
}
const quat = (x, y, z) => { const q = new CANNON.Quaternion(); q.setFromEuler(x, y, z, 'YZX'); return [q.x, q.y, q.z, q.w]; };

// ---------- the mess ----------
/* The cat's work, from the seed alone. Every thing lands somewhere at random (most on the
   floor, some on the shelves, some on the desk): tall things lie down on the floor, the
   rest stand at any angle, and on a shelf they face out. Never where it would make a spot
   more than three things deep: a thing can be on another, or on two, and no higher. Each
   starts just above whatever is under it; the physics settles them in the first moment. */
function layMess(seed) {
  const r = streamFor(seed, 'mess');
  const grids = new Map();     // surface id -> { depth: Map(cell -> n), top: Map(cell -> y) }
  const shelves = SURFACES.filter((s) => s.shelf), desk = SURFACES.find((s) => s.desk);
  const cellsIn = (x0, x1, z0, z1) => {
    const out = [];
    for (let gx = Math.floor(x0 / CELL); gx <= Math.floor(x1 / CELL); gx++)
      for (let gz = Math.floor(z0 / CELL); gz <= Math.floor(z1 / CELL); gz++) out.push(gx * 4096 + gz);
    return out;
  };
  const gridOf = (s) => { if (!grids.has(s.id)) grids.set(s.id, { depth: new Map(), top: new Map() }); return grids.get(s.id); };
  const clearOfCauldron = (x, z, e) => Math.hypot(x - CAULDRON.x, z - CAULDRON.z) > CAULDRON.r + Math.max(e[0], e[2]) + 0.05;
  const legClear = (x, z, e) => {
    for (const lx of [DESK.x0 + 0.11, DESK.x1 - 0.11]) for (const lz of [DESK.z0 + 0.11, DESK.z1 - 0.11])
      if (Math.abs(x - lx) < e[0] + 0.1 && Math.abs(z - lz) < e[2] + 0.1) return false;
    return true;
  };
  const spot = (t, zone) => {
    const b = BODY[t.kind];
    let s, q;
    if (zone === 'floor') {
      s = FLOOR_SURF;
      const tall = b.h > 1.5 * Math.max(b.w, b.d), yaw = r() * Math.PI * 2;
      q = tall ? quat(0, yaw, Math.PI / 2) : quat(0, yaw, 0);
    } else {
      s = zone === 'desk' ? desk : pick(r, shelves);
      q = quat(0, (r() - 0.5) * (zone === 'desk' ? 1.2 : 0.5), 0);
    }
    const e = extents(t.kind, q);
    const x = s.x0 + e[0] + 0.02 + r() * Math.max(0, s.x1 - s.x0 - 2 * e[0] - 0.04);
    const z = s.z0 + e[2] + 0.02 + r() * Math.max(0, s.z1 - s.z0 - 2 * e[2] - 0.04);
    if (s === FLOOR_SURF && (!clearOfCauldron(x, z, e) || !legClear(x, z, e))) return null;
    // too tall for the gap above a shelf: stand it on the desk or the floor instead
    if (s.shelf && e[1] * 2 > 1.0) return null;
    return { s, e, x, z, q, cells: cellsIn(x - e[0] * 0.9, x + e[0] * 0.9, z - e[2] * 0.9, z + e[2] * 0.9) };
  };
  const out = [];
  for (const idx of shuffle(r, THINGS.map((_, i) => i))) {
    const t = THINGS[idx];
    let best = null, bestDepth = Infinity;
    for (let tries = 0; tries < 80 && bestDepth >= DEPTH; tries++) {
      const u = r();
      let zone = ZONES[ZONES.length - 1][0];
      for (let a = 0, i = 0; i < ZONES.length; i++) { a += ZONES[i][1]; if (u < a) { zone = ZONES[i][0]; break; } }
      const c = spot(t, zone);
      if (!c) continue;
      const G = gridOf(c.s);
      let d = 0;
      for (const k of c.cells) d = Math.max(d, G.depth.get(k) || 0);
      if (d < bestDepth) { best = c; bestDepth = d; }
    }
    if (!best) best = spot(t, 'floor') || { s: FLOOR_SURF, e: extents(t.kind, quat(0, 0, 0)), x: 0, z: 1.5, q: quat(0, 0, 0), cells: [] };
    const G = gridOf(best.s);
    let base = best.s.y;
    for (const k of best.cells) base = Math.max(base, G.top.get(k) || 0);
    const y = base + best.e[1] + 0.01;
    for (const k of best.cells) { G.depth.set(k, (G.depth.get(k) || 0) + 1); G.top.set(k, y + best.e[1]); }
    out.push({ kind: t.kind, p: [best.x, y, best.z], q: best.q, depth: bestDepth + 1 });
  }
  return out;
}
export const scatter = (seed) => layMess(seed).map(({ depth, ...it }) => it);
// How many things lie at the deepest point of a fresh mess (before it settles).
export const deepest = (seed) => Math.max(...layMess(seed).map((it) => it.depth));
// ---------- the owl's ears ----------
const STOP = new Set('i spy something thing a an the it its it’s is that this with and of to in on for you your can be has have very little bit kind sort one which who what when where are was like look looks looking at as or but not no by from into thats'.split(' '));
const stem = (w) => {
  w = w.replace(/['’]s$/, '');
  if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
};
export function words(text) {
  return String(text || '').toLowerCase().replace(/[^a-z’' -]/g, ' ').split(/[\s-]+/).filter((w) => w && !STOP.has(w)).map(stem);
}
// Words that say what a thing wants rather than what it is ("loves food", "eats flies"),
// unless it is the speaker who wants ("you'd like to eat") or it is a likeness ("looks
// like a duck"). The want lasts to the end of the clause. So does a "no": in "keeps time
// but has no hands", hands count against a thing.
const WANTS = new Set('love loves like likes want wants enjoy enjoys adore adores eats chases chase hunts craves needs'.split(' '));
const NOT_WANT = new Set('you i we d would could look looks looked sound sounds feel feels smell smells shaped'.split(' '));
const CLAUSE = new Set(['and', 'but', 'or', ',']);
const NO = new Set(['no', 'not', 'without', 'never', 'isn', 'doesn', 'nothing', 'nor']);
export function parse(text) {
  const raw = String(text || '').toLowerCase().replace(/[,.;!?]/g, ' , ').replace(/[^a-z, -]/g, ' ').split(/[\s-]+/).filter(Boolean);
  const out = [];
  let want = false, not = false;
  raw.forEach((w, i) => {
    if (CLAUSE.has(w)) { want = false; not = false; return; }
    if (NO.has(w)) { not = true; return; }
    if (WANTS.has(w) && !NOT_WANT.has(raw[i - 1]) && !NOT_WANT.has(raw[i - 2])) { want = true; return; }
    if (not && (w === 'stop' || w === 'stops')) { not = false; return; }   // "will not stop bubbling"
    if (STOP.has(w) || WANTS.has(w)) return;
    out.push({ w: stem(w), want, not });
  });
  return out;
}
/* Each thing's vocabulary. What it is: its name (worth most), its tags, the tags' everyday
   words, and a little less for what it looks like (the rubber duck's "duck", "quack").
   What it wants: its lookalike's likes, or a creature's own. */
const IS = {}, WANTED = {};
for (const t of THINGS) {
  const v = new Map(), l = new Map(), look = LOOKS[t.kind] || {};
  const add = (m, w, n) => { const s = stem(w); m.set(s, Math.max(m.get(s) || 0, n)); };
  for (const w of words(t.name)) add(v, w, 3);
  for (const tag of t.tags) { add(v, tag, 2); for (const s of SYNONYMS[tag] || []) add(v, s, 1); }
  if (look.as) for (const w of words(look.as)) add(v, w, 2);
  for (const tag of look.tags || []) { add(v, tag, 1.5); for (const s of SYNONYMS[tag] || []) add(v, s, 1); }
  for (const like of look.likes || []) { add(l, like, 2.5); for (const s of SYNONYMS[like] || []) add(l, s, 1.5); }
  IS[t.kind] = v; WANTED[t.kind] = l;
}
// The owl's guesses for a description, best first: [{ kind, score }]. Every word in the
// description that a thing answers to adds to its score; a word after "loves" counts only
// against what the thing wants. Ties fall in an order the description picks, so a vague
// clue does not always get the same three guesses.
export function guess(text, among = KINDS) {
  const seen = new Set();
  const ws = parse(text).filter((p) => { const k = p.w + p.want + p.not; if (seen.has(k)) return false; seen.add(k); return true; });
  const tie = (kind) => hashString(text + '|' + kind);
  return among.map((kind) => {
    let score = 0;
    for (const { w, want, not } of ws) score += ((want ? WANTED[kind] : IS[kind]).get(w) || 0) * (not ? -1 : 1);
    return { kind, score };
  }).filter((g) => g.score > 0).sort((a, b) => b.score - a.score || tie(a.kind) - tie(b.kind));
}


// ---------- the study ----------
export function createStudy({ saved, seed = 1, on = () => {} } = {}) {
  const fresh = (sd) => ({
    v: 3, seed: sd >>> 0, mess: 1, items: scatter(sd),
    hunt: { done: [], cur: null }, charge: CHARGE, stars: 0, found: 0, owl: { owl: 0, you: 0 },
  });
  const ok = saved && saved.v === 3 && Array.isArray(saved.items) && saved.items.length === THINGS.length &&
    saved.items.every((it) => THING[it.kind] && it.p && it.q) && new Set(saved.items.map((it) => it.kind)).size === THINGS.length;
  let S;
  if (ok) S = saved;
  else {
    S = fresh(seed);
    // a flat (v2) save keeps its score; the things start a new mess
    if (saved && saved.v === 2) Object.assign(S, { stars: saved.stars || 0, found: saved.found || 0, owl: saved.owl || S.owl, mess: saved.mess || 1 });
  }

  // ---- the physics world ----
  let world, bodies, kindOf;
  const held = { kind: null, target: null };
  const falling = new Map();    // kind -> was it put away when lifted
  let knocks = 0, settleTime = 0;

  function build(sleeping) {
    world = new CANNON.World({ gravity: new CANNON.Vec3(0, -GRAVITY, 0), allowSleep: true });
    world.broadphase = new CANNON.SAPBroadphase(world);
    world.solver.iterations = 12;
    world.defaultContactMaterial.friction = 0.55;
    world.defaultContactMaterial.restitution = 0.08;
    const room = new CANNON.Body({ mass: 0, type: CANNON.Body.STATIC });
    for (const [x, y, z, hx, hy, hz] of roomBoxes()) room.addShape(new CANNON.Box(new CANNON.Vec3(hx, hy, hz)), new CANNON.Vec3(x, y, z));
    world.addBody(room);
    // the open front: an invisible lip that keeps things in, but that taps and looks pass through
    const lip = new CANNON.Body({ mass: 0, type: CANNON.Body.STATIC, position: new CANNON.Vec3(0, 0.7, ROOM.z1 + 0.25), collisionFilterGroup: 4 });
    lip.addShape(new CANNON.Box(new CANNON.Vec3((ROOM.x1 - ROOM.x0) / 2, 0.7, 0.25)));
    world.addBody(lip);
    // the cauldron: a fat drum on the floor
    const pot = new CANNON.Body({ mass: 0, type: CANNON.Body.STATIC, position: new CANNON.Vec3(CAULDRON.x, CAULDRON.h / 2, CAULDRON.z) });
    pot.addShape(new CANNON.Cylinder(CAULDRON.r * 0.9, CAULDRON.r * 0.8, CAULDRON.h, 14));
    pot.addShape(new CANNON.Sphere(CAULDRON.r * 0.98), new CANNON.Vec3(0, -0.02, 0));
    world.addBody(pot);
    bodies = new Map(); kindOf = new Map();
    for (const it of S.items) {
      const b = BODY[it.kind], thin = Math.min(b.w, b.h, b.d) < 0.12;   // thin things rock on their edges: calm them
      const body = new CANNON.Body({
        mass: 0.25 + b.w * b.h * b.d * 16, shape: shapeFor(it.kind),
        position: new CANNON.Vec3(...it.p), quaternion: new CANNON.Quaternion(...it.q),
        linearDamping: 0.15, angularDamping: thin ? 0.8 : 0.5, sleepSpeedLimit: thin ? 0.8 : 0.45, sleepTimeLimit: 0.3,
      });
      body.addEventListener('collide', (e) => {
        if (knocks > 2) return;
        const v = Math.abs(e.contact.getImpactVelocityAlongNormal());
        if (v > KNOCK) { knocks++; on('knock', { kind: it.kind, v }); }
      });
      world.addBody(body);
      if (sleeping) body.sleep();
      bodies.set(it.kind, body); kindOf.set(body, it.kind);
    }
    settleTime = sleeping ? 0 : 1.5;
  }
  build(ok);

  const byKind = (kind) => S.items.find((it) => it.kind === kind);
  const bodyOf = (kind) => bodies.get(kind);
  const putAway = () => S.items.filter((it) => !onFloor(it)).length;
  // where a thing's middle is now
  const centre = (kind) => { const p = bodies.get(kind).position; return { x: p.x, y: p.y, z: p.z }; };

  // copy the bodies back into the saved state (the ones that moved, and once more as they stop)
  function sync() {
    for (const it of S.items) {
      const b = bodies.get(it.kind);
      if (b.sleepState === CANNON.Body.SLEEPING && !b.fresh) continue;
      b.fresh = b.sleepState !== CANNON.Body.SLEEPING;   // one more copy after it falls asleep
      it.p = [+b.position.x.toFixed(4), +b.position.y.toFixed(4), +b.position.z.toFixed(4)];
      it.q = [+b.quaternion.x.toFixed(5), +b.quaternion.y.toFixed(5), +b.quaternion.z.toFixed(5), +b.quaternion.w.toFixed(5)];
    }
  }

  let acc = 0;
  function step(dt) {
    if (S.charge < CHARGE) S.charge = Math.min(CHARGE, S.charge + dt / RECHARGE);
    dt = Math.min(dt, 0.1);
    acc += dt;
    let moved = false;
    while (acc >= STEP) {
      acc -= STEP;
      knocks = settleTime > 0 ? 99 : 0;        // the first settle of a mess makes no sound
      if (held.kind) pull(STEP);
      world.step(STEP);
      moved = true;
    }
    if (settleTime > 0) settleTime -= dt;
    // a thing that only rocks or creeps for a second and a half is resting (a bottle on its
    // side can roll by a hair for ever otherwise)
    if (moved) for (const b of bodies.values()) {
      if (b.sleepState === CANNON.Body.SLEEPING || b.type !== CANNON.Body.DYNAMIC) continue;
      if (b.velocity.lengthSquared() < 0.09 && b.angularVelocity.lengthSquared() < 1) { if ((b.calm = (b.calm || 0) + dt) > 1.5) { b.sleep(); b.calm = 0; } }
      else b.calm = 0;
    }
    if (moved) sync();
    // a thing let go has come to rest
    for (const [kind, wasAway] of falling) {
      const b = bodies.get(kind);
      if (b.sleepState !== CANNON.Body.SLEEPING) continue;
      falling.delete(kind);
      const it = byKind(kind), s = surfaceAt(it.p);
      on('rest', { kind, on: s ? s.id : 'floor', away: !!s });
      if (s && !wasAway) {
        const n = putAway();
        on('put', { kind, n, of: THINGS.length, desk: !!s.desk });
        if (n === THINGS.length) on('spotless', {});
      }
    }
  }
  // Is everything still? (After a new mess, and in the tests.)
  const still = () => [...bodies.values()].every((b) => b.sleepState === CANNON.Body.SLEEPING || b.type === CANNON.Body.KINEMATIC);
  function settle(maxSeconds = 8) {
    for (let t = 0; t < maxSeconds && !still(); t += 0.1) step(0.1);
    return still();
  }

  // ---- looking ----
  // The things along a ray, nearest first, stopping at the room (a wall, a shelf): [{ kind, at }].
  // `at` is where it meets each. The view uses the drawn meshes instead; the tests use this.
  function rayHits(from, dir, len = 40) {
    const a = new CANNON.Vec3(...from), d = new CANNON.Vec3(...dir);
    d.normalize();
    const b = a.vadd(d.scale(len));
    const hits = [];
    world.raycastAll(a, b, { skipBackfaces: true, collisionFilterMask: 3 }, (r) => hits.push({ kind: kindOf.get(r.body) || null, dist: r.distance, at: [r.hitPointWorld.x, r.hitPointWorld.y, r.hitPointWorld.z] }));
    hits.sort((p, q) => p.dist - q.dist);
    const out = [], seen = new Set();
    for (const h of hits) {
      if (!h.kind) { out.push({ kind: null, at: h.at }); break; }
      if (!seen.has(h.kind)) { seen.add(h.kind); out.push(h); }
    }
    return out;
  }
  // Straight down from a point, past the held thing: where it would land.
  function landing(x, y, z) {
    const r = new CANNON.RaycastResult();
    world.raycastClosest(new CANNON.Vec3(x, y, z), new CANNON.Vec3(x, -1, z), { collisionFilterMask: 1, skipBackfaces: true }, r);
    if (!r.hasHit) return null;
    const p = [r.hitPointWorld.x, r.hitPointWorld.y, r.hitPointWorld.z];
    return { at: p, kind: kindOf.get(r.body) || null, on: (surfaceAt([x, p[1] + 0.05, z]) || {}).id || 'floor' };
  }

  // ---- the hunt ----
  function next() {
    const H = S.hunt;
    if (H.cur || H.done.length >= HUNT) return H.cur;
    const asked = new Set(H.done.map((d) => d.kind));
    const all = THINGS.filter((t) => t.clue && !asked.has(t.kind));
    const r = streamFor(S.seed, `clue${S.mess}-${H.done.length}`);
    const t = pick(r, all);
    H.cur = { kind: t.kind, hints: 0, pings: 0, glow: null };
    on('clue', { kind: t.kind, clue: t.clue, n: H.done.length + 1 });
    return H.cur;
  }

  function hint() {
    const c = S.hunt.cur;
    if (!c || c.hints >= 3) return c;
    c.hints++;
    if (c.hints >= 2) {
      const r = streamFor(S.seed, `glow${S.mess}-${S.hunt.done.length}-${c.hints}`);
      const rad = c.hints === 2 ? 1.7 : 0.75, a = r() * Math.PI * 2, m = r() * rad * 0.55;
      c.glow = { dx: Math.cos(a) * m, dy: (r() - 0.5) * rad * 0.5, dz: Math.sin(a) * m * 0.4, r: rad };
    }
    on('hint', { level: c.hints, text: THING[c.kind].hint });
    return c;
  }

  /* A tap on the room. `point` is where the tap met the room or a thing, `kinds` the things
     the tap's ray passed through, nearest first. On the riddle's answer it is found; on
     something lying over the answer it says "underneath"; anywhere else it pings. */
  function ping(point, kinds = []) {
    const c = S.hunt.cur;
    if (!c) return { result: 'none' };
    const m = centre(c.kind), d = Math.hypot(point[0] - m.x, point[1] - m.y, point[2] - m.z);
    if (kinds[0] === c.kind || (!kinds.length && d < reach(c.kind) + 0.08)) {
      const stars = c.hints === 0 ? 3 : c.hints === 1 ? 2 : 1;
      S.hunt.done.push({ kind: c.kind, stars, pings: c.pings });
      S.hunt.cur = null; S.stars += stars; S.found++;
      on('found', { kind: c.kind, stars, n: S.hunt.done.length, last: S.hunt.done.length >= HUNT });
      if (S.hunt.done.length >= HUNT) on('hunt-done', { stars: S.hunt.done.reduce((a, x) => a + x.stars, 0) });
      return { result: 'found', kind: c.kind, stars };
    }
    if (kinds.includes(c.kind) || d < reach(c.kind) * 0.8) { on('under', { at: point }); return { result: 'under' }; }
    if (S.charge < 1) { on('resting', { at: point }); return { result: 'resting' }; }
    S.charge -= 1; c.pings++;
    const level = HEAT.find(([r]) => d < r)[1];
    const heat = clamp(1 - d / 5.2, 0, 1);
    on('ping', { at: point, d, level, heat });
    return { result: 'heat', level, heat, d };
  }

  // ---- moving things ----
  // Pick a thing up: it stops being pushed about and follows hold() instead, shoving
  // whatever it moves through.
  function lift(kind) {
    const b = bodies.get(kind);
    if (!b || held.kind) return null;
    held.kind = kind; held.target = [b.position.x, b.position.y, b.position.z];
    if (!falling.has(kind)) falling.set(kind, !onFloor(byKind(kind)));
    b.type = CANNON.Body.KINEMATIC; b.collisionFilterGroup = 2;
    b.wakeUp(); b.velocity.setZero(); b.angularVelocity.setZero();
    on('lift', { kind });
    return byKind(kind);
  }
  // Where the held thing should be: [x, y, z], kept inside the room.
  function hold(x, y, z) {
    if (!held.kind) return;
    const e = reach(held.kind);
    held.target = [clamp(x, ROOM.x0 + e, ROOM.x1 - e), clamp(y, e + 0.05, ROOM.h - e), clamp(z, ROOM.z0 + e, ROOM.z1 - e)];
  }
  // each physics step: chase the target, and turn upright, facing out
  function pull(dt) {
    const b = bodies.get(held.kind), t = held.target;
    const v = new CANNON.Vec3((t[0] - b.position.x) * HOLD_PULL, (t[1] - b.position.y) * HOLD_PULL, (t[2] - b.position.z) * HOLD_PULL);
    const sp = v.length();
    if (sp > HOLD_MAX) v.scale(HOLD_MAX / sp, v);
    b.velocity.copy(v);
    const up = new CANNON.Quaternion(0, 0, 0, 1), q = new CANNON.Quaternion();
    b.quaternion.slerp(up, Math.min(1, dt * 8), q);
    b.quaternion.copy(q); b.angularVelocity.setZero();
  }
  // Let go: it falls from where it is, keeping a little of its swing, and tumbles to rest.
  function drop() {
    if (!held.kind) return null;
    const kind = held.kind, b = bodies.get(kind);
    held.kind = null; held.target = null;
    b.type = CANNON.Body.DYNAMIC; b.collisionFilterGroup = 1;
    b.updateMassProperties();
    const sp = b.velocity.length();
    if (sp > THROW_MAX) b.velocity.scale(THROW_MAX / sp, b.velocity);
    b.wakeUp();
    on('drop', { kind });
    return byKind(kind);
  }
  // Put a thing straight somewhere (the tests, and the owl tidying): it is dropped there.
  // Like a player, it is let go just above whatever is already there.
  function place(kind, x, y, z) {
    if (held.kind && held.kind !== kind) drop();
    lift(kind);
    const e = reach(kind), b0 = BODY[kind];
    let top = -Infinity;
    for (const [dx, dz] of [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const L = landing(x + dx * b0.w * 0.5, y, z + dz * b0.d * 0.5);
      if (L) top = Math.max(top, L.at[1]);
    }
    hold(x, Math.max(y, top + e + 0.04), z);
    const b = bodies.get(kind);
    b.position.set(...held.target); b.quaternion.set(0, 0, 0, 1);
    b.velocity.setZero();
    return drop();
  }

  function newMess(sd) {
    const owl = S.owl, stars = S.stars, found = S.found, mess = S.mess;
    Object.assign(S, fresh(sd), { owl, stars, found, mess: mess + 1 });
    held.kind = null; falling.clear();
    build(false);
    on('mess', { seed: S.seed });
    return S;
  }

  // The owl's turn: the result of one round of "you spy".
  function spyRound(owlGotIt) { if (owlGotIt) S.owl.owl++; else S.owl.you++; on('spy', { owlGotIt }); }

  return {
    get S() { return S; }, step, settle, still, next, hint, ping, lift, hold, drop, place, newMess, byKind, bodyOf, centre, putAway, spyRound,
    rayHits, landing,
    guess: (text, among) => guess(text, among),
    get held() { return held.kind; },
    get cur() { return S.hunt.cur; },
    get target() { return S.hunt.cur ? byKind(S.hunt.cur.kind) : null; },
  };
}
