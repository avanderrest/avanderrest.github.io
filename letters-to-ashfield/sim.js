/* Letters to Ashfield: the rules. The village's solid parts and the paths through it, Wren
   walking, the round (bags, doors, the right and wrong address), the people and animals and
   where they are, the camera (what a photograph catches, Edith's spots), the cases and their
   steps, the two puzzles (the church clock's gears, the mill's picture dials), the bell, and
   saving. No page access: time is whatever step(dt) is given, dice come in as rnd, and
   anything the page should show goes out through on(event, data). */

import {
  W, H, ROADS, POND, ISLAND, STONES, STREAM, BRIDGES, FIELD, PLACES, placeBy, doorStep, POSTS, TREES,
  PEOPLE, ROUTINES, STORY_MOVES, SWEETHEARTS, KNOCK_LINES, DAY, DAY_START, GATHER, BELL, ROUNDS, EVERYDAY, WRONG, SUBJECTS, SIGHTS, HERON_SPOTS, CAT_HOME, CAT_SPOTS, CAT_SIT,
  CAT_SPEED, BISCUIT_SHED, BISCUIT_DOOR, GNOME_ISLAND, GNOME_HOME, BENCH, SHEEP_N, EDITH, EDITH_NEAR, EDITH_YAW,
  EDITH_PITCH, SYMBOLS, LOCK, CLOCK, CASES, TALK, VOICE_LINES, START,
} from './content.js';
import { createPather } from '../lib/path.js';
import { mulberry32 } from '../lib/rng.js';

// ---------- constants ----------
export const VERSION = 1;
export const CELL = 0.5;
export const GW = W / CELL, GH = H / CELL;
export const BODY = 0.32;          // Wren's radius
export const WALK = 4.4, RUN = 7.4;
export const REACH = 2.5;          // how close Wren must be to use a door or talk
export const EYE = 1.55;           // camera height when looking through it
export const FOV = 50;             // the camera's normal lens (vertical degrees); zooming narrows it
export const PHOTO_CAP = 60;
const PERSON_SPEED = 2.2;
const WALLS = [[40, 16.6, 48, 17.4], [52, 16.6, 66, 17.4], [39.6, 3.6, 40.4, 17.4], [65.6, 3.6, 66.4, 17.4], [39.6, 3.6, 66.4, 4.4]];
const HEDGE = 0.5;

const inRect = (x, z, r, [x0, z0, x1, z1]) => x > x0 - r && x < x1 + r && z > z0 - r && z < z1 + r;
const dist = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
const angDiff = (a, b) => { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return Math.abs(d); };

// ---------- the solid world ----------
const FIELD_HEDGES = (() => {
  const [x0, z0, x1, z1] = FIELD;
  return [[x0 - HEDGE, z0 - HEDGE, x1 + HEDGE, z0 + HEDGE], [x0 - HEDGE, z1 - HEDGE, x1 + HEDGE, z1 + HEDGE], [x0 - HEDGE, z0, x0 + HEDGE, z1], [x1 - HEDGE, z0, x1 + HEDGE, z1]];
})();
export function onWater(x, z) {
  if (x >= STREAM.x0 && x <= STREAM.x1 && !BRIDGES.some((b) => inRect(x, z, 0, b))) return true;
  if (dist(x, z, POND.x, POND.z) < POND.r) {
    if (dist(x, z, ISLAND.x, ISLAND.z) < ISLAND.r) return false;
    if (STONES.some(([sx, sz]) => dist(x, z, sx, sz) < 0.85)) return false;
    return true;
  }
  return false;
}
export function blocked(x, z, r = BODY) {
  if (x < 1 || z < 1 || x > W - 1 || z > H - 1) return true;
  if (x > STREAM.x0 - r && x < STREAM.x1 + r && !BRIDGES.some((b) => inRect(x, z, -0.05, b))) return true;
  if (onWater(x, z)) return true;
  for (const p of PLACES) if (inRect(x, z, r, p.rect)) return true;
  for (const w of WALLS) if (inRect(x, z, r, w)) return true;
  for (const w of FIELD_HEDGES) if (inRect(x, z, r, w)) return true;
  for (const [px, pz, pr] of POSTS) if (dist(x, z, px, pz) < pr + r) return true;
  for (const [tx, tz, , s] of TREES) if (dist(x, z, tx, tz) < 0.45 * s + r) return true;
  return false;
}
const onRoad = (x, z) => ROADS.some((r) => inRect(x, z, 0, r));
// does anything solid (a building) stand between two points on the ground?
export function lineClear(ax, az, bx, bz, skip = null) {
  for (const p of PLACES) {
    if (p.id === skip || (skip === 'tower' && p.id === 'church') || (skip === 'church' && p.id === 'tower')) continue;
    const [x0, z0, x1, z1] = p.rect;
    if (inRect(ax, az, 0, p.rect)) continue;
    // slab test
    let t0 = 0, t1 = 1;
    const dx = bx - ax, dz = bz - az;
    let ok = true;
    for (const [a, d, lo, hi] of [[ax, dx, x0, x1], [az, dz, z0, z1]]) {
      if (Math.abs(d) < 1e-9) { if (a < lo || a > hi) { ok = false; break; } continue; }
      let u = (lo - a) / d, v = (hi - a) / d;
      if (u > v) [u, v] = [v, u];
      t0 = Math.max(t0, u); t1 = Math.min(t1, v);
      if (t0 > t1) { ok = false; break; }
    }
    if (ok && t1 > 0.02 && t0 < 0.98) return false;
  }
  return true;
}

// the pathfinder's grid, made once: the village never changes shape
const GRID = new Uint8Array(GW * GH), COST = new Float32Array(GW * GH);
for (let gz = 0; gz < GH; gz++) for (let gx = 0; gx < GW; gx++) {
  const x = (gx + 0.5) * CELL, z = (gz + 0.5) * CELL, c = gz * GW + gx;
  GRID[c] = blocked(x, z) ? 0 : 1;
  COST[c] = onRoad(x, z) ? 0.8 : 1;
}
const PATHER = createPather(GW, GH, { walkable: (c) => GRID[c] === 1, cost: (c) => COST[c] });
const cellOf = (x, z) => Math.floor(z / CELL) * GW + Math.floor(x / CELL);
export function walkableAt(x, z) { const gx = Math.floor(x / CELL), gz = Math.floor(z / CELL); return gx >= 0 && gz >= 0 && gx < GW && gz < GH && GRID[gz * GW + gx] === 1; }
function straight(ax, az, bx, bz, r = BODY) {
  const n = Math.ceil(dist(ax, az, bx, bz) / 0.2);
  for (let i = 1; i <= n; i++) { const t = i / n; if (blocked(ax + (bx - ax) * t, az + (bz - az) * t, r - 0.04)) return false; }
  return true;
}
// a walking route between two points, as a short list of corners (null if there is none)
export function route(ax, az, bx, bz, near = 0) {
  const goals = [];
  const gx = Math.floor(bx / CELL), gz = Math.floor(bz / CELL);
  const reach = Math.max(0, Math.ceil(near / CELL));
  for (let dz = -reach - 1; dz <= reach + 1; dz++) for (let dx = -reach - 1; dx <= reach + 1; dx++) {
    const x = gx + dx, z = gz + dz;
    if (x < 0 || z < 0 || x >= GW || z >= GH || !GRID[z * GW + x]) continue;
    const d = Math.hypot(dx, dz) * CELL;
    if (d <= Math.max(near, CELL * 1.5)) goals.push(z * GW + x);
  }
  if (!goals.length) return null;
  let sx = Math.floor(ax / CELL), sz = Math.floor(az / CELL);
  if (!GRID[sz * GW + sx]) {        // standing on an edge: start from the nearest open cell
    let best = null, bd = 1e9;
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) { const c = (sz + dz) * GW + sx + dx; if (GRID[c] && Math.hypot(dx, dz) < bd) { bd = Math.hypot(dx, dz); best = [sx + dx, sz + dz]; } }
    if (!best) return null;
    [sx, sz] = best;
  }
  const cells = PATHER.find(sx, sz, goals, { maxSteps: 60000, minCost: 0.8 });
  if (!cells) return null;
  const pts = cells.map((c) => ({ x: (c % GW + 0.5) * CELL, z: (Math.floor(c / GW) + 0.5) * CELL }));
  const last = pts[pts.length - 1];
  if (near === 0 && !blocked(bx, bz) && straight(last.x, last.z, bx, bz)) pts.push({ x: bx, z: bz });
  // pull the string: drop corners we can see past
  const out = [];
  let from = { x: ax, z: az }, i = 0;
  while (i < pts.length) {
    let j = pts.length - 1;
    while (j > i && !straight(from.x, from.z, pts[j].x, pts[j].z)) j--;
    out.push(pts[j]); from = pts[j]; i = j + 1;
  }
  return out;
}
const pathLength = (a, pts) => { let L = 0, p = a; for (const q of pts) { L += dist(p.x, p.z, q.x, q.z); p = q; } return L; };
function along(a, pts, s) {
  let p = a;
  for (const q of pts) { const d = dist(p.x, p.z, q.x, q.z); if (s <= d) { const t = d ? s / d : 0; return { x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t, a: Math.atan2(q.x - p.x, q.z - p.z) }; } s -= d; p = q; }
  return { x: p.x, z: p.z, a: 0 };
}

// Marmalade's round: sit at each spot, then walk on to the next, for ever
const CAT_LEGS = CAT_SPOTS.map(([, x, z], i) => {
  const [, nx, nz] = CAT_SPOTS[(i + 1) % CAT_SPOTS.length];
  const pts = route(x, z, nx, nz) || [{ x: nx, z: nz }];
  return { from: { x, z }, pts, len: pathLength({ x, z }, pts) };
});
const CAT_CYCLE = CAT_LEGS.reduce((s, l) => s + CAT_SIT + l.len / CAT_SPEED, 0);

// ---------- the sim ----------
export function createAshfield({ rnd = Math.random, on = () => {} } = {}) {
  let S = null;
  const P = { x: START.x, z: START.z, face: START.face, path: null, moving: false, run: false };
  const people = {};          // id -> { x, z, face, tx, tz, path }

  function fresh() {
    return {
      v: VERSION, t: 0, P: { x: START.x, z: START.z, face: START.face },
      round: 0, bag: [], done: {}, f: {}, cases: {}, photos: [], photoN: 0, sights: {}, marks: {},
      carry: null, gears: [0, 0, 0], dials: [0, 0, 0, 0], catT0: 0, walked: 0, wrong: 0, pend: {}, rangT: null,
    };
  }
  const emit = (e, d) => { try { on(e, d); } catch (err) { /* the page's problem */ } };
  const say = (who, text, kind = 'say') => emit('say', { who, text, kind });
  const flag = (k) => !!S.f[k];
  const setFlag = (k) => { S.f[k] = 1; };

  // "a b !c r>=3 gnome@1": every token must hold
  function cond(str) {
    if (!str) return true;
    return str.split(/\s+/).every((tok) => {
      if (!tok) return true;
      if (tok[0] === '!') return !cond(tok.slice(1));
      let m = /^r>=(\d+)$/.exec(tok);
      if (m) return S.round >= +m[1];
      m = /^([a-z]+)@(\d+)$/.exec(tok);
      if (m) { const c = S.cases[m[1]]; return !!c && (c.done || c.step >= +m[2]); }
      return flag(tok);
    });
  }
  const caseAt = (id, i) => { const c = S.cases[id]; return !!c && !c.done && c.step === i; };

  // ---------- where things are ----------
  // the village's day: 0 to 1, starting mid-morning; nothing is timed against it
  const dayFrac = () => (((S.t / DAY + DAY_START) % 1) + 1) % 1;
  function slotFor(id) {
    if (S.rangT != null && S.t - S.rangT < GATHER) {
      const ids = Object.keys(PEOPLE), i = ids.indexOf(id), a = (i / ids.length) * Math.PI * 2;
      return { at: [BELL.x + Math.sin(a) * 4.2, BELL.z + Math.cos(a) * 4.2], do: 'cheer', face: a + Math.PI };
    }
    const f = dayFrac(), list = ROUTINES[id];
    let slot = list[0];
    for (const q of list) if (q.t <= f) slot = q;
    for (const m of STORY_MOVES) if (m.who === id && f >= m.from && f < m.to && cond(m.if)) slot = m.slot;
    return slot;
  }
  const home = (id) => PLACES.find((q) => q.who === id);
  const stepOf = (placeId) => doorStep(placeBy[placeId]);
  function setPath(p, tx, tz) {
    if (p.tx === tx && p.tz === tz) return;
    p.tx = tx; p.tz = tz; p.arrived = false;
    p.path = dist(p.x, p.z, tx, tz) < 0.05 ? [] : route(p.x, p.z, tx, tz) || [{ x: tx, z: tz }];
  }
  function placePeople() {
    for (const id of Object.keys(PEOPLE)) {
      const s = slotFor(id);
      const at = s.in ? stepOf(s.in) : { x: s.at[0], z: s.at[1] };
      people[id] = { id, x: at.x, z: at.z, face: s.face ?? 0, tx: at.x, tz: at.z, path: [], inside: s.in || null, arrived: true, slot: s, outUntil: 0 };
    }
  }
  // someone indoors comes out onto their step (knocked, or a parcel for them)
  function comeOut(id) {
    const p = people[id];
    if (!p.inside) return false;
    const st = stepOf(p.inside);
    p.outOf = p.inside; p.inside = null;
    p.x = st.x; p.z = st.z; p.tx = st.x; p.tz = st.z; p.path = []; p.arrived = true;
    p.face = Math.atan2(P.x - p.x, P.z - p.z);
    p.outUntil = S.t + 25;
    return true;
  }
  function stepPeople(dt) {
    for (const [id, p] of Object.entries(people)) {
      const s = slotFor(id);
      p.slot = s;
      if (p.outUntil > S.t) {
        // out on the step for Wren: they wait while Wren is near
        if (dist(P.x, P.z, p.x, p.z) < 5) p.outUntil = Math.max(p.outUntil, S.t + 6);
        p.walking = false;
        continue;
      }
      if (s.in) {
        if (p.inside === s.in) continue;
        if (p.inside) { const st = stepOf(p.inside); p.inside = null; p.x = st.x; p.z = st.z; p.tx = p.tz = null; }
        const st = stepOf(s.in); setPath(p, st.x, st.z);
      } else {
        if (p.inside) { const st = stepOf(p.inside); p.inside = null; p.x = st.x; p.z = st.z; p.tx = p.tz = null; }
        setPath(p, s.at[0], s.at[1]);
      }
      if (p.path && p.path.length) {
        const q = p.path[0], d = dist(p.x, p.z, q.x, q.z), sp = PERSON_SPEED * dt;
        p.face = Math.atan2(q.x - p.x, q.z - p.z); p.walking = true;
        if (d <= sp) { p.x = q.x; p.z = q.z; p.path.shift(); } else { p.x += (q.x - p.x) / d * sp; p.z += (q.z - p.z) / d * sp; }
      } else {
        p.walking = false;
        if (!p.arrived) {
          p.arrived = true;
          if (s.face != null) p.face = s.face;
          else {
            // at a door: face out, at the street
            const d = PLACES.find((q) => q.door && dist(q.door[0], q.door[1], p.x, p.z) < 3);
            if (d) p.face = Math.atan2(p.x - d.door[0], p.z - d.door[1]);
          }
        }
        if (s.in && dist(p.x, p.z, p.tx, p.tz) < 0.1) p.inside = s.in;
      }
    }
  }
  // what a person is up to right now (for the page): walking, indoors, or the slot's `do`
  function doing(id) {
    const p = people[id];
    if (p.inside) return 'inside';
    if (p.walking) return 'walk';
    if (p.outUntil > S.t) return 'stand';
    return p.slot && p.arrived && !p.slot.in ? (p.slot.do || 'stand') : 'stand';
  }
  function knock(placeId, id) {
    const p = people[id];
    if (!p || p.inside !== placeId) return { ok: false };
    emit('sfx', 'knock');
    comeOut(id);
    say(id, KNOCK_LINES[Math.floor(S.t * 7) % KNOCK_LINES.length]);
    return { ok: true };
  }
  const heron = () => { const i = Math.floor(S.t / 40) % HERON_SPOTS.length; return { x: HERON_SPOTS[i][0], z: HERON_SPOTS[i][1], i }; };
  const ducks = () => [0, 1, 2].map((i) => { const a = S.t * 0.11 - i * 0.42; return { x: ISLAND.x + Math.sin(a) * 3.7, z: ISLAND.z + Math.cos(a) * 3.7, a: a + Math.PI / 2 }; });
  function cat() {
    if (!S.cases.cat) return { x: CAT_HOME[0], z: CAT_HOME[1], a: 0, sit: true, spot: null };
    let t = ((S.t - S.catT0) % CAT_CYCLE + CAT_CYCLE) % CAT_CYCLE;
    for (let i = 0; i < CAT_LEGS.length; i++) {
      const L = CAT_LEGS[i];
      if (t < CAT_SIT) return { x: L.from.x, z: L.from.z, a: 0, sit: true, spot: CAT_SPOTS[i][0] };
      t -= CAT_SIT;
      const walk = L.len / CAT_SPEED;
      if (t < walk) { const q = along(L.from, L.pts, t * CAT_SPEED); return { x: q.x, z: q.z, a: q.a, sit: false, spot: null }; }
      t -= walk;
    }
    return { x: CAT_HOME[0], z: CAT_HOME[1], a: 0, sit: true, spot: null };
  }
  function biscuit() {
    if (flag('paws:done')) return { x: BISCUIT_DOOR[0], z: BISCUIT_DOOR[1], bun: false };
    return { x: BISCUIT_SHED[0], z: BISCUIT_SHED[1], bun: caseAt('paws', 1) };
  }
  function sheep() {
    const [x0, z0, x1, z1] = FIELD, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    return Array.from({ length: SHEEP_N }, (_, i) => {
      const a = S.t * (0.018 + i * 0.004) + i * 1.7;
      return { x: cx + Math.sin(a) * (x1 - x0) * 0.36 + Math.sin(i * 3.1) * 1.2, z: cz + Math.cos(a * 0.7 + i) * (z1 - z0) * 0.38, a: a };
    });
  }
  function gnome() {
    if (S.carry === 'gnome') return { x: P.x, z: P.z, carried: true };
    if (flag('g:gnome:pell')) return { x: GNOME_HOME[0], z: GNOME_HOME[1], home: true };
    return { x: GNOME_ISLAND[0], z: GNOME_ISLAND[1] };
  }
  // the points a subject is at right now (empty when it is not there to be seen)
  function subjectPoints(id) {
    const s = SUBJECTS[id];
    switch (id) {
      case 'heron': return [heron()];
      case 'ducks': return ducks();
      case 'cat': return [cat()];
      case 'cat@bakery': case 'cat@forge': case 'cat@plough': case 'cat@mill': { const c = cat(); return c.spot === id ? [c] : []; }
      case 'biscuit': return [biscuit()];
      case 'biscuit-bun': { const b = biscuit(); return b.bun ? [b] : []; }
      case 'sheep': return sheep();
      case 'gnome': { const g = gnome(); return g.carried || g.home ? [] : [g]; }
      case 'sweethearts': { const a = people.ada, t = people.tom; if (!flag('violets:done') || !a || !t) return []; const ok = ['ada', 'tom'].every((k) => !people[k].inside && dist(people[k].x, people[k].z, SWEETHEARTS[k][0], SWEETHEARTS[k][1]) < 0.6); return ok ? [{ x: (a.x + t.x) / 2, z: (a.z + t.z) / 2 }] : []; }
      case 'pawprints': return S.cases.paws ? [{ x: s.x, z: s.z }] : [];
      case 'bell': return flag('bell-up') ? [{ x: s.x, z: s.z }] : [];
      default: return s.x != null ? [{ x: s.x, z: s.z }] : [];
    }
  }

  // ---------- walking ----------
  function tryMove(nx, nz) {
    if (!blocked(nx, nz)) { P.x = nx; P.z = nz; return true; }
    return false;
  }
  function steer(dx, dz, dt, run = false) {
    P.path = null;
    const L = Math.hypot(dx, dz);
    if (L < 1e-6) { P.moving = false; return; }
    const sp = (run ? RUN : WALK) * dt;
    const ux = dx / L, uz = dz / L;
    P.face = Math.atan2(ux, uz);
    const ox = P.x, oz = P.z;
    if (!tryMove(P.x + ux * sp, P.z + uz * sp)) {
      // slide along whatever is in the way, then try edging round it
      if (!tryMove(P.x + ux * sp, P.z) && !tryMove(P.x, P.z + uz * sp)) {
        for (const k of [0.6, -0.6, 1.1, -1.1]) {
          const a = P.face + k;
          if (tryMove(P.x + Math.sin(a) * sp * 0.7, P.z + Math.cos(a) * sp * 0.7)) break;
        }
      }
    }
    S.walked += dist(ox, oz, P.x, P.z);
    P.moving = true; P.run = run;
  }
  function goTo(x, z, near = 0) {
    const r = route(P.x, P.z, x, z, near);
    P.path = r && r.length ? r : null;
    P.moving = !!P.path;
    return !!P.path;
  }
  function stop() { P.path = null; P.moving = false; }
  function followPath(dt) {
    if (!P.path) return;
    let s = (P.run ? RUN : WALK) * dt;
    while (s > 0 && P.path.length) {
      const q = P.path[0], d = dist(P.x, P.z, q.x, q.z);
      if (d > 1e-4) P.face = Math.atan2(q.x - P.x, q.z - P.z);
      if (d <= s) { S.walked += d; P.x = q.x; P.z = q.z; P.path.shift(); s -= d; }
      else { P.x += (q.x - P.x) / d * s; P.z += (q.z - P.z) / d * s; S.walked += s; s = 0; }
    }
    if (!P.path.length) { P.path = null; P.moving = false; emit('arrived'); }
  }

  // ---------- what is near, and what can be done with it ----------
  function interactables() {
    const out = [];
    for (const p of PLACES) if (p.door) { const s = doorStep(p); out.push({ type: 'door', id: p.id, x: s.x, z: s.z, name: p.name }); }
    for (const [id, p] of Object.entries(people)) if (!p.inside) out.push({ type: 'person', id, x: p.x, z: p.z, name: PEOPLE[id].name });
    const g = gnome();
    if (!g.carried && !g.home) out.push({ type: 'thing', id: 'gnome', x: g.x, z: g.z, name: 'A garden gnome' });
    if (flag('bell-up')) out.push({ type: 'thing', id: 'bell', x: BELL.x, z: BELL.z + 1.2, name: 'The Ashfield bell' });
    return out;
  }
  function nearest(x = P.x, z = P.z, reach = REACH) {
    let best = null, bd = reach;
    for (const it of interactables()) {
      const d = dist(x, z, it.x, it.z) - (it.type === 'person' ? 0.4 : 0);
      if (d < bd) { bd = d; best = it; }
    }
    return best;
  }
  function options(it) {
    if (!it) return [];
    const o = [];
    if (it.type === 'person') {
      // standing at their own door: the door's business comes first
      const home = PLACES.find((q) => q.who === it.id && q.door);
      if (home) { const s = doorStep(home); if (dist(it.x, it.z, s.x, s.z) < 2.5) o.push(...options({ type: 'door', id: home.id }).filter((q) => q.verb !== 'info')); }
    }
    if (it.type === 'door') {
      const p = placeBy[it.id];
      if (p.id === 'post') {
        if (!S.bag.length) o.push({ verb: 'bag', label: S.round === 0 ? 'Collect your first round' : 'Collect the next round', icon: '👜' });
      }
      if (S.bag.length && p.addr) o.push({ verb: 'post', id: p.id, label: S.bag.length === 1 ? `Post the letter at ${p.name}` : `Post something at ${p.name}`, icon: '✉️' });
      if (p.church) {
        if (flag('solved:clock')) o.push({ verb: 'info', label: 'The tower door. The clock ticks away above.', icon: '🕰️' });
        else if (flag('d:r3-gale')) o.push({ verb: 'tower', label: 'Climb the tower', icon: '🗝️' });
        else o.push({ verb: 'info', label: 'The tower door is locked. The clock says ten past four.', icon: '🔒' });
      }
      if (p.mill) {
        if (flag('solved:lock')) o.push({ verb: 'info', label: 'The mill door stands open. The bell has gone to the green.', icon: '🚪' });
        else o.push({ verb: 'lock', label: 'Try the picture dials', icon: '🔒' });
      }
      for (const [id, q] of Object.entries(people)) if (q.inside === p.id) o.push({ verb: 'knock', id: p.id, who: id, label: `Knock for ${PEOPLE[id].name}`, icon: '🚪' });
      if (p.who && !people[p.who].inside) {
        const q = people[p.who], st = doorStep(p);
        if (dist(q.x, q.z, st.x, st.z) > 6) o.push({ verb: 'info', label: q.slot && q.slot.note ? `Nobody's in. A note on the door: "${q.slot.note}"` : "Nobody's in.", icon: '📝' });
      }
      if (!o.length) o.push({ verb: 'info', label: p.name, icon: '🏠' });
    } else if (it.type === 'person') {
      o.push({ verb: 'talk', id: it.id, label: `Talk to ${PEOPLE[it.id].name}`, icon: '💬' });
      if (S.photos.length) o.push({ verb: 'show', id: it.id, label: 'Show a photo', icon: '🖼️' });
      if (S.carry) o.push({ verb: 'give', id: it.id, label: `Give ${S.carry === 'gnome' ? 'Gregory' : S.carry}`, icon: '🎁' });
    } else if (it.id === 'gnome') {
      if (S.cases.gnome) o.push({ verb: 'take', id: 'gnome', label: 'Pick up the gnome', icon: '🧑‍🌾' });
      else o.push({ verb: 'info', label: "A garden gnome in a red hat, all alone on the island. Somebody's missing him.", icon: '❓' });
    } else if (it.id === 'bell') {
      o.push({ verb: 'ring', label: 'Ring the bell', icon: '🔔' });
    }
    return o;
  }

  // ---------- the round ----------
  function collectBag() {
    if (S.bag.length) return { ok: false, why: 'Finish this bag first' };
    S.round++;
    const r = ROUNDS[S.round - 1];
    if (r) {
      S.bag = r.post.filter((it) => cond(it.if)).map((it) => ({ ...it }));
      say('ottery', r.say);
      if (r.give) setFlag(r.give);
    } else {
      const n = 3 + Math.floor(rnd() * 3);
      const places = EVERYDAY.places.slice();
      S.bag = [];
      for (let i = 0; i < n; i++) {
        const p = placeBy[places.splice(Math.floor(rnd() * places.length), 1)[0]];
        const who = p.who ? PEOPLE[p.who].name : null;
        S.bag.push({ id: `e${S.round}-${i}`, kind: rnd() < 0.3 ? 'parcel' : 'letter', to: p.id, addr: [...(who ? [who] : []), ...p.addr.split(', ')], thanks: EVERYDAY.thanks[Math.floor(rnd() * EVERYDAY.thanks.length)] });
      }
      say('ottery', EVERYDAY.says[S.round % EVERYDAY.says.length]);
    }
    emit('sfx', 'bag'); emit('bag');
    advance();
    emit('save');
    return { ok: true };
  }
  function deliver(itemId, placeId) {
    const i = S.bag.findIndex((b) => b.id === itemId);
    const p = placeBy[placeId];
    if (i < 0 || !p) return { ok: false, why: 'Nothing like that in the bag' };
    const it = S.bag[i];
    if (it.to !== placeId) {
      S.wrong++;
      const line = WRONG[S.wrong % WRONG.length];
      if (p.who) say(p.who, line, 'wrong'); else emit('toast', 'Nobody here is expecting that one. Read the address again?');
      emit('sfx', 'wrong');
      return { ok: false, wrong: true };
    }
    S.bag.splice(i, 1);
    S.done[it.id] = 1; setFlag('d:' + it.id);
    emit('sfx', it.kind === 'parcel' ? 'parcel' : 'letter');
    if (p.who) {
      const q = people[p.who];
      if (q.inside === p.id) comeOut(p.who);
      if (!q.inside && dist(q.x, q.z, doorStep(p).x, doorStep(p).z) < 7) { say(p.who, it.thanks, 'thanks'); emit('react', { who: p.who, kind: it.kind }); }
      else {
        (S.pend[p.who] = S.pend[p.who] || []).push(it.thanks);
        emit('toast', it.kind === 'parcel' ? `Nobody's in at ${p.name}. You leave the parcel in the porch.` : `Through the letterbox at ${p.name}. Nobody's home.`);
      }
    }
    else emit('toast', VOICE_LINES[p.voice] || it.thanks);
    advance();
    if (!S.bag.length) emit('toast', '👜 The bag is empty. Mrs Ottery has the next one at the post office, whenever you like.');
    emit('bag'); emit('save');
    return { ok: true };
  }

  // ---------- people ----------
  function talk(id) {
    if (!PEOPLE[id]) return { ok: false };
    let hit = false;
    for (const c of CASES) {
      const st = S.cases[c.id];
      if (st && !st.done && c.steps[st.step].goal.talk === id) { setFlag(`t:${c.id}:${st.step}`); hit = true; }
    }
    if (hit && advance()) return { ok: true };
    if (S.pend[id] && S.pend[id].length) {
      const t = S.pend[id].join(' ');
      S.pend[id] = [];
      say(id, "Wren! I found your post. " + t, 'thanks'); emit('react', { who: id, kind: 'parcel' }); emit('save');
      return { ok: true };
    }
    const lines = TALK[id] || [];
    let line = null;
    for (const l of lines) if (cond(l.if)) line = l.say;
    say(id, line || 'Lovely day for it, Wren.');
    emit('sfx', 'talk');
    return { ok: true };
  }
  function show(photoN, id) {
    const ph = S.photos.find((p) => p.n === photoN);
    if (!ph || !PEOPLE[id]) return { ok: false };
    for (const s of ph.subs) setFlag(`s:${s}:${id}`);
    if (advance()) return { ok: true };
    const s = ph.subs.find((k) => SUBJECTS[k].line);
    say(id, s ? SUBJECTS[s].line : ph.re ? "One of Edith's places! She'd have liked that." : 'What a lovely picture. You have an eye, Wren.');
    return { ok: true };
  }
  function take(what) {
    if (what === 'gnome' && S.cases.gnome && !S.carry && !flag('g:gnome:pell')) { S.carry = 'gnome'; setFlag('took:gnome'); emit('sfx', 'pickup'); advance(); emit('save'); return { ok: true }; }
    return { ok: false };
  }
  function give(id) {
    if (!S.carry) return { ok: false };
    const want = CASES.some((c) => { const st = S.cases[c.id]; return st && !st.done && c.steps[st.step].goal.give === S.carry && c.steps[st.step].goal.to === id; });
    if (!want) { say(id, "That's not mine, love. Somebody will be missing it, though."); return { ok: false }; }
    setFlag(`g:${S.carry}:${id}`); S.carry = null;
    emit('react', { who: id, kind: 'parcel' });
    advance(); emit('save');
    return { ok: true };
  }

  // ---------- the camera ----------
  function basis(pose) {
    const { yaw, pitch } = pose;
    const d = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
    const r = [Math.cos(yaw), 0, -Math.sin(yaw)];
    const u = [r[1] * d[2] - r[2] * d[1], r[2] * d[0] - r[0] * d[2], r[0] * d[1] - r[1] * d[0]];
    return { d, r, u };
  }
  // What is in the picture: subjects inside the frame, near enough for the lens, with no
  // building in the way. Sorted nearest the middle first.
  function framed(pose) {
    const fov = pose.fov || FOV, aspect = pose.aspect || 1.5, ey = pose.y ?? EYE;
    const { d, r, u } = basis(pose);
    const tv = Math.tan((fov * Math.PI / 180) / 2), th = tv * aspect;
    const zoom = FOV / fov;
    const hits = [];
    for (const id of Object.keys(SUBJECTS)) {
      const s = SUBJECTS[id];
      let best = null;
      for (const p of subjectPoints(id)) {
        const rel = [p.x - pose.x, (s.y ?? 0.5) - ey, p.z - pose.z];
        const depth = rel[0] * d[0] + rel[1] * d[1] + rel[2] * d[2];
        if (depth < 0.8 || depth > s.range * zoom) continue;
        const sx = (rel[0] * r[0] + rel[1] * r[1] + rel[2] * r[2]) / depth, sy = (rel[0] * u[0] + rel[1] * u[1] + rel[2] * u[2]) / depth;
        if (Math.abs(sx) > th * 0.92 || Math.abs(sy) > tv * 0.92) continue;
        if (!lineClear(pose.x, pose.z, p.x, p.z, s.on || null)) continue;
        const score = Math.hypot(sx / th, sy / tv) + depth / (s.range * zoom) * 0.5;
        if (!best || score < best) best = score;
      }
      if (best != null) hits.push([id, best]);
    }
    return hits.sort((a, b) => a[1] - b[1]).map((h) => h[0]);
  }
  // Is this pose one of Edith's? (returns her spot or null)
  function edithMatch(pose) {
    for (const e of EDITH) {
      if (dist(pose.x, pose.z, e.x, e.z) <= EDITH_NEAR && angDiff(pose.yaw, e.yaw) <= EDITH_YAW && Math.abs(pose.pitch - e.pitch) <= EDITH_PITCH) return e;
    }
    return null;
  }
  function snap(pose) {
    const subs = framed(pose);
    const news = [];
    const ph = { n: ++S.photoN, subs, t: Math.round(S.t), pose: { x: +pose.x.toFixed(2), z: +pose.z.toFixed(2), yaw: +pose.yaw.toFixed(3), pitch: +pose.pitch.toFixed(3), fov: Math.round(pose.fov || FOV) }, re: 0 };
    const e = flag('edith') ? edithMatch(pose) : null;
    if (e) {
      ph.re = e.n;
      if (!S.marks[e.n]) { S.marks[e.n] = 1; news.push(`📜 Exactly where Edith stood! Through the viewfinder you spot ${e.where}. (${e.title.split('.')[0]})`); emit('sfx', 'edith'); }
    }
    ph.cap = e ? e.title.replace(/^[IV]+\. /, '') : subs.length ? SUBJECTS[subs[0]].name : 'A corner of Ashfield';
    for (const s of subs) {
      if (!flag('p:' + s)) setFlag('p:' + s);
      if (SUBJECTS[s].sight && !S.sights[s]) { S.sights[s] = ph.n; news.push(`📷 New for the album: ${SUBJECTS[s].name} (${Object.keys(S.sights).length}/${SIGHTS.length})`); }
    }
    S.photos.push(ph);
    while (S.photos.length > PHOTO_CAP) S.photos.shift();
    emit('photo', ph);
    advance();
    emit('save');
    return { photo: ph, news };
  }
  function forget(photoN) { const i = S.photos.findIndex((p) => p.n === photoN); if (i >= 0) { S.photos.splice(i, 1); emit('save'); return true; } return false; }

  // ---------- the puzzles ----------
  function clockState() {
    const chain = [CLOCK.drive, ...S.gears, CLOCK.hands];
    const gaps = CLOCK.gaps.map((g, k) => {
      const a = chain[k], b = chain[k + 1];
      if (!a || !b) return 'empty';
      return a + b === g ? 'mesh' : a + b > g ? 'jam' : 'loose';
    });
    return { chain, gaps, solved: gaps.every((g) => g === 'mesh') };
  }
  function setGear(i, r) {
    if (flag('solved:clock') || i < 0 || i >= S.gears.length) return clockState();
    S.gears[i] = CLOCK.sizes.includes(r) ? r : 0;
    const st = clockState();
    if (st.solved) { setFlag('solved:clock'); emit('chime'); advance(); emit('save'); }
    return st;
  }
  function turnDial(i, by = 1) {
    if (flag('solved:lock') || i < 0 || i > 3) return S.dials.slice();
    S.dials[i] = (S.dials[i] + by + SYMBOLS.length) % SYMBOLS.length;
    if (S.dials.every((d, k) => SYMBOLS[d] === LOCK[k])) { setFlag('solved:lock'); emit('unlock'); advance(); emit('save'); }
    return S.dials.slice();
  }
  function ring() {
    if (!flag('bell-up')) return { ok: false };
    const first = !flag('rang');
    setFlag('rang');
    emit('ring', { first });
    if (first) { S.rangT = S.t; advance(); emit('finale'); emit('save'); }
    return { ok: true, first };
  }

  // ---------- the cases ----------
  function met(c, i, g) {
    if (g.photo) return flag('p:' + g.photo);
    if (g.photos) return g.photos.every((s) => flag('p:' + s));
    if (g.show) return flag(`s:${g.show}:${g.to}`);
    if (g.take) return flag('took:' + g.take);
    if (g.give) return flag(`g:${g.give}:${g.to}`);
    if (g.deliver) return !!S.done[g.deliver];
    if (g.solve) return flag('solved:' + g.solve);
    if (g.rephoto) return EDITH.every((e) => S.marks[e.n]);
    if (g.talk) return flag(`t:${c.id}:${i}`);
    if (g.ring) return flag('rang');
    return false;
  }
  // Open what can open and move on every step that is done. True if anything moved.
  function advance() {
    let any = false, moved = true;
    while (moved) {
      moved = false;
      for (const c of CASES) {
        let st = S.cases[c.id];
        if (!st) {
          if (cond(c.opens)) {
            st = S.cases[c.id] = { step: 0 };
            if (c.id === 'cat') S.catT0 = S.t;
            emit('case', { id: c.id, open: true }); moved = any = true;
          }
          continue;
        }
        if (st.done) continue;
        const step = c.steps[st.step];
        if (!met(c, st.step, step.goal)) continue;
        const th = step.then || {};
        if (th.say) say(th.say[0], th.say[1], 'story');
        if (th.addPost) { S.bag.push({ ...th.addPost }); emit('bag'); }
        if (th.flag) setFlag(th.flag);
        st.step++;
        if (st.step >= c.steps.length) { st.done = 1; setFlag(c.id + ':done'); emit('case', { id: c.id, done: true }); }
        else emit('case', { id: c.id, step: st.step });
        moved = any = true;
      }
    }
    return any;
  }

  // ---------- time ----------
  function step(dt) {
    S.t += dt;
    followPath(dt);
    stepPeople(dt);
    S.P.x = P.x; S.P.z = P.z; S.P.face = P.face;
  }

  // ---------- saving ----------
  function serialize() {
    S.P = { x: +P.x.toFixed(3), z: +P.z.toFixed(3), face: +P.face.toFixed(3) };
    return JSON.parse(JSON.stringify(S));
  }
  function restore(d) {
    if (!d || d.v !== VERSION) return false;
    S = { ...fresh(), ...JSON.parse(JSON.stringify(d)) };
    Object.assign(P, { x: S.P.x, z: S.P.z, face: S.P.face, path: null, moving: false });
    if (blocked(P.x, P.z)) Object.assign(P, { x: START.x, z: START.z });
    placePeople();
    return true;
  }
  function newGame() {
    S = fresh();
    Object.assign(P, { x: START.x, z: START.z, face: START.face, path: null, moving: false });
    placePeople();
    advance();
  }
  newGame();

  function text() {
    const cs = CASES.map((c) => { const s = S.cases[c.id]; return `${c.id}:${!s ? '-' : s.done ? 'done' : s.step}`; }).join(' ');
    return `round ${S.round}, bag ${S.bag.map((b) => b.id).join(',') || 'empty'}; ${cs}; photos ${S.photos.length}, sights ${Object.keys(S.sights).length}/${SIGHTS.length}; at ${P.x.toFixed(1)},${P.z.toFixed(1)}`;
  }

  return {
    get S() { return S; }, P, people, W, H,
    seedDice(n) { rnd = mulberry32(n); },
    newGame, serialize, restore, step, text, cond, flag,
    steer, goTo, stop, nearest, options, interactables,
    collectBag, deliver, talk, show, take, give, knock, doing, slotFor, dayFrac, comeOut,
    framed, snap, forget, edithMatch, subjectPoints,
    clockState, setGear, turnDial, ring,
    heron, ducks, cat, biscuit, sheep, gnome,
    blocked, walkableAt, route,
  };
}
