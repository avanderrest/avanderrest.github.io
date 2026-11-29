/* Creator Rooms: the screen.

   Two modes over one three.js scene. Build: an orbit camera over the baseplate, a ghost
   piece that follows the pointer, the strip of pieces, and walls cut to knee height so
   the rooms show. Walk: the figure in the first room, a camera over its shoulder (or its
   own eyes), keys or the touch stick to walk, drag to look. The rules are sim.js; this
   file draws them, turns input into sim verbs, saves, and shares the castle as a link. */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { createCastle, decodeAll, GRID, CELL } from './sim.js';
import { PIECES, PALETTE, NPCS, NPC_TYPES, ROYALS, footprint, DIRS, edgeInfo, seats, workspots } from './pieces.js';
import * as models from './models.js';
import { store, setting } from '../lib/save.js';
import { createAudio } from '../lib/audio.js';
import { fixedLoop } from '../lib/loop.js';
import { expose } from '../lib/debug.js';

// ---------- constants ----------
const FOV_BUILD = 40, FOV_WALK = 65;
const HALF = GRID * CELL / 2;                  // the plate is drawn centred on the origin
const TAP_PX = 8, TAP_MS = 450;                // a press that moves less than this is a tap
const LOOK = 0.005;                            // radians per pixel dragged
const BOOM = 3.4, BOOM_UP = 1.1;               // third-person camera: behind and above the head
const EYE = 1.55;                              // first-person eye height
const STICK_R = 50;                            // px the knob can travel
const STEP_EVERY = 1.15;                       // world units between footsteps
const SAVE_EVERY = 2;                          // seconds between saves while walking
const PHASE_SECONDS = { day: 5 * 60, night: 3 * 60 };  // the automatic day/night cycle

const $ = (id) => document.getElementById(id);
const canvas = $('screen'), stage = $('stage');
const save = store('creator-rooms-save-v1');   // never list this key in `was`: that deletes it on load
const clock = setting('creator-rooms-time', 'day');       // a preference, not part of the castle
const audio = createAudio('creator-rooms-sound');

// The old preference was just 'day' / 'night'. Now it keeps the phase and how much of it is
// left, so a reload carries on with the same clock instead of starting a fresh five minutes.
function clockState() {
  const v = clock.get();
  if (v && typeof v === 'object') {
    const t = v.t === 'night' ? 'night' : 'day';
    const left = Number(v.left);
    return { t, left: Number.isFinite(left) && left > 0 && left <= PHASE_SECONDS[t] ? left : PHASE_SECONDS[t] };
  }
  const t = v === 'night' ? 'night' : 'day';
  return { t, left: PHASE_SECONDS[t] };
}
const firstClock = clockState();

// A finger on the glass (or any touch screen) sets <html class="has-touch">, which shows
// the stick and switches building to tap-to-show, tap-again-to-place.
const root = document.documentElement;
if (window.matchMedia && matchMedia('(any-pointer: coarse)').matches) root.classList.add('has-touch');
addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') root.classList.add('has-touch'); }, true);
const touchy = () => root.classList.contains('has-touch');

// ---------- the castle: from a link, or the save ----------
function linkBuild() {
  const m = /(?:^|[#&])build=([0-9a-z]*)/.exec(location.hash);
  return m ? decodeAll(m[1]) : null;
}
let shared = linkBuild();
const sim = createCastle({ saved: shared || save.load() || {}, on: event });
$('lr-shared').hidden = !shared;

// ---------- the scene ----------
let renderer = null;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true }); } catch (e) { $('lr-oops').hidden = false; }
const scene = new THREE.Scene();
scene.background = new THREE.Color(models.PAL.sky);
scene.fog = new THREE.Fog(models.PAL.sky, 120, 260);
const camera = new THREE.PerspectiveCamera(FOV_BUILD, 1, 0.05, 1000);
const hemi = new THREE.HemisphereLight('#f4f8ff', '#8a9a70', 1.6);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff4e0', 2.4);
sun.position.set(30, 60, 20);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 140 });
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);
if (renderer) {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
}

const world = new THREE.Group();                // sim coordinates: 0..48 on x and z
world.position.set(-HALF, 0, -HALF);
scene.add(world);
world.add(models.baseplate());
let castle = null, builtVersion = -1;
const hero = models.figure();
world.add(hero);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.12;
controls.minDistance = 10; controls.maxDistance = 120;
controls.maxPolarAngle = 1.38;
controls.target.set(0, 0, 10);             // over the middle of the empty plate
camera.position.set(18, 30, 42);
// Left click places pieces. Hold the mouse wheel (middle button) and drag to orbit;
// right-drag still slides, and WASD slides without a button at all.
controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.ROTATE, RIGHT: THREE.MOUSE.PAN };
controls.update();

// Build mode: a camera-relative slide, so both the camera and what it looks at move.
const PAN_SPEED = 18;                      // world units a second at the starting zoom
function panBuild(dt) {
  const k = ui.keys;
  const fwd = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0);
  const side = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
  if (!fwd && !side) return;
  const forward = new THREE.Vector3().subVectors(controls.target, camera.position);
  forward.y = 0;
  if (forward.lengthSq() < 1e-6) return;
  forward.normalize();
  const move = forward.multiplyScalar(fwd).addScaledVector(new THREE.Vector3(-forward.z, 0, forward.x), side).normalize();
  const speed = PAN_SPEED * Math.max(0.5, camera.position.distanceTo(controls.target) / 48);
  const lim = HALF + 8;
  const dx = Math.max(-lim, Math.min(lim, controls.target.x + move.x * speed * dt)) - controls.target.x;
  const dz = Math.max(-lim, Math.min(lim, controls.target.z + move.z * speed * dt)) - controls.target.z;
  controls.target.x += dx; controls.target.z += dz;
  camera.position.x += dx; camera.position.z += dz;
}

// ---------- state ----------
const ui = {
  mode: 'build',                 // 'build' | 'walk'
  time: firstClock.t,            // 'day' | 'night', advanced by the loop
  timeLeft: firstClock.left,     // seconds left in this phase
  tool: 'place',                 // 'place' | 'delete' | 'npc'
  piece: 'corridor', npc: 'villager', r: 0,
  hover: null,                   // the cell under the pointer or last tapped: { x, z }
  edge: null,                    // the wall under the pointer: { axis, gx, gz, r }
  walls: 'cut',                  // build mode: 'cut' | 'full'
  view: 'third',                 // walk mode: 'third' | 'first'
  yaw: 0, pitch: -0.18,          // walk mode look
  keys: new Set(), stick: { x: 0, y: 0 },
  buildCam: null,
};
let ghost = null;
const marker = models.marker();
marker.visible = false;
world.add(marker);

function makeGhost() {
  if (ghost) world.remove(ghost);
  ghost = models.ghost(ui.piece, ui.r);
  ghost.visible = false;
  world.add(ghost);
}
makeGhost();

// ---------- the people ----------
// A person's place in the castle is sim data (n.x, n.z); how they are moving right now is
// only a view detail, so it lives here in a WeakMap keyed by the sim's npc object. It survives
// a wall cutaway rebuild, and disappears when the person is removed.
const npcAnims = new WeakMap();
const NPC_SPEED = 1.7;                  // world units a second, slower than the player

function npcState(n) {
  let s = npcAnims.get(n);
  if (!s) {
    s = {
      x: (n.x + 0.5) * CELL, z: (n.z + 0.5) * CELL,
      cell: [n.x, n.z], yaw: -(n.r & 3) * Math.PI / 2,
      mode: 'idle', timer: 0.6 + Math.random() * 1.4, talkCool: 0,
      partner: null, meet: null, heldBy: null, intent: null,
      fromCell: null, path: null, leg: 0, from: null, to: null, travel: 0, duration: 0,
      sit: 0, seat: null, seatGoal: null, sitDir: null, time: Math.random() * 10,
      night: null, sleep: 0, awayTimer: 0, exit: null,
      job: null, jobKind: null, jobCool: Math.random() * 3, workGoal: null, work: null,
    };
    npcAnims.set(n, s);
  }
  return s;
}
function npcActors() {
  if (!castle) return [];
  return castle.group.children.filter((o) => o.userData && o.userData.npc)
    .map((obj) => ({ obj, npc: obj.userData.npc, s: npcState(obj.userData.npc) }));
}
const npcYaw = (dx, dz) => -Math.atan2(dx, -dz);        // the model faces -z
function faceNpc(s, dx, dz, dt) {
  if (Math.abs(dx) + Math.abs(dz) < 1e-4) return;
  const want = npcYaw(dx, dz);
  const turn = ((want - s.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  s.yaw += turn * Math.min(1, dt * 6);
}
function poseNpc(a) {
  const u = a.obj.userData, s = a.s;
  if (!u || !u.body) return;
  a.obj.position.set(s.x, models.FLOOR_T, s.z);
  a.obj.rotation.y = s.yaw;
  a.obj.visible = s.mode !== 'away';                 // gone home for the night
  const swing = s.mode === 'walk' ? Math.sin(s.time * 9) * 0.55 : 0;
  const bob = s.mode === 'walk' ? Math.abs(Math.sin(s.time * 9)) * 0.035
    : Math.sin(s.time * 2) * 0.012 + s.sleep * Math.sin(s.time * 1.3) * 0.008;
  const chatting = s.mode === 'talk';
  const job = s.mode === 'work' || (s.mode === 'sit' && s.job) ? s.job : null;
  u.body.position.set(0, -0.22 * s.sit + bob, 0.03 * s.sit);   // hips meet the chair seat
  u.body.rotation.set(0, 0, 0);
  if (u.head) u.head.rotation.set(0.45 * s.sleep, 0, chatting ? Math.sin(s.time * 6) * 0.1 : 0);
  u.legs.forEach((leg, i) => { leg.rotation.x = 0.85 * s.sit + (i ? -swing : swing); });
  u.arms.forEach((arm, i) => {
    arm.rotation.x = chatting ? Math.sin(s.time * 7 + i * 2) * 0.18 : (i ? -swing * 0.8 : swing * 0.8);
    arm.rotation.z = 0;
  });
  // Each role has its own gesture; a royal can wave while seated on the throne.
  if (job === 'chef') {
    u.arms[0].rotation.x = -1.15 + Math.sin(s.time * 7) * 0.25;
    u.arms[1].rotation.x = -0.7 + Math.cos(s.time * 7) * 0.25;
    u.body.rotation.z = Math.sin(s.time * 7) * 0.05;
  } else if (job === 'merchant') {
    u.arms[0].rotation.x = -0.75 + Math.sin(s.time * 4) * 0.3;
    u.arms[1].rotation.x = -0.75 - Math.sin(s.time * 4) * 0.3;
    u.body.rotation.y = Math.sin(s.time * 2) * 0.14;
  } else if (job === 'royal') {
    u.arms[1].rotation.x = -0.3;
    u.arms[1].rotation.z = -1.7 + Math.sin(s.time * 3) * 0.35;
  } else if (job === 'guard') {
    u.arms[0].rotation.x = -1.2;                    // a salute at the watch post
    if (u.head) u.head.rotation.y = Math.sin(s.time * 1.5) * 0.45;
  } else if (job === 'villager') {
    u.body.rotation.x = 0.3 + Math.sin(s.time * 3.5) * 0.12;   // bending to the bucket
    u.arms[1].rotation.x = -0.9 + Math.sin(s.time * 3.5) * 0.4;
  }
}
function syncNpcActors() { npcActors().forEach(poseNpc); }

// A cell-to-cell graph: only inside one room or through an Arch (or an open secret door).
function npcNeighbours(x, z) {
  const L = sim.layout(), out = [];
  for (const [dx, dz] of DIRS) {
    const nx = x + dx, nz = z + dz;
    if (!L || nx < 0 || nz < 0 || nx >= GRID || nz >= GRID || L.owner[nz * GRID + nx] < 0) continue;
    const k = sim.between(x, z, nx, nz);
    if (k === 'open' || k === 'door') out.push([nx, nz]);
  }
  return out;
}
// The cells a person can actually walk through to reach another cell: inside one room, or
// from cell to cell through an Arch (or an opened secret door). A route is found before anyone
// sets off to sit or to say hello, so neither a chair nor a chat needs a wall crossed.
function npcCells(from, to) {
  const [fx, fz] = from, [tx, tz] = to;
  const key = (x, z) => z * GRID + x;
  if (!sim.layout() || fx < 0 || fz < 0 || fx >= GRID || fz >= GRID ||
      tx < 0 || tz < 0 || tx >= GRID || tz >= GRID) return null;
  if (fx === tx && fz === tz) return [[fx, fz]];
  const prev = new Map([[key(fx, fz), -1]]), queue = [from];
  while (queue.length) {
    const [x, z] = queue.shift();
    for (const [nx, nz] of npcNeighbours(x, z)) {
      const k = key(nx, nz);
      if (prev.has(k)) continue;
      prev.set(k, key(x, z));
      if (nx === tx && nz === tz) {
        const path = [];
        for (let at = k; at !== -1; at = prev.get(at)) path.push([at % GRID, Math.floor(at / GRID)]);
        return path.reverse();
      }
      queue.push([nx, nz]);
    }
  }
  return null;
}
// Keep an approach point inside its cell, away from the wall (and away from a doorway).
function npcPointInCell(x, z, cx, cz) {
  const m = 0.4;
  return [Math.max(cx * CELL + m, Math.min((cx + 1) * CELL - m, x)),
    Math.max(cz * CELL + m, Math.min((cz + 1) * CELL - m, z))];
}
// A route is a list of cell centres, preceded by the current cell's centre if the person is
// sitting or standing off-centre, and followed by an approach point if one was given.
function npcWaypoints(s, cells, last) {
  const pts = [], centre = [(s.cell[0] + 0.5) * CELL, (s.cell[1] + 0.5) * CELL];
  if (Math.hypot(s.x - centre[0], s.z - centre[1]) > 0.05) pts.push(centre);
  for (const [x, z] of cells.slice(1)) pts.push([(x + 0.5) * CELL, (z + 0.5) * CELL]);
  if (last) {
    const goal = cells[cells.length - 1];
    pts.push(npcPointInCell(last[0], last[1], goal[0], goal[1]));
  }
  return pts;
}
function beginNpcRoute(a, cells, last, intent, extra = {}) {
  const path = npcWaypoints(a.s, cells, last);
  if (!path.length) return false;
  Object.assign(a.s, {
    mode: 'walk', fromCell: a.s.cell.slice(), cell: cells[cells.length - 1].slice(),
    path, leg: 0, intent, seat: null, seatGoal: null, meet: null, sitDir: null,
    work: null, workGoal: null, job: null, ...extra,
  });
  beginNpcLeg(a.s, path[0]);
  faceNpc(a.s, path[0][0] - a.s.x, path[0][1] - a.s.z, 1);
  return true;
}
// The chairs in the room the person is standing in. A bench or chair can only hold one
// person at a time, and every seat belongs to a single piece, so reaching one never needs a
// doorway.
function npcSeats(x, z, actors, a) {
  const L = sim.layout(), owner = L.owner[z * GRID + x];
  const p = owner >= 0 ? sim.pieces[owner] : null;
  if (!p || PIECES[p.t].edge) return [];
  return seats(p.t, p.x, p.z, p.r, CELL, L).filter((seat) => {
    const [sx, sz] = sim.cellOf(seat.x, seat.z);
    return L.owner[sz * GRID + sx] === owner &&
      !actors.some((o) => o !== a && (o.s.seat || o.s.seatGoal) &&
        (o.s.seat || o.s.seatGoal).key === seat.key);
  });
}
// A person leaving a chair must first step back to the middle of their own cell; a straight
// diagonal from a seat to a neighbouring room would cut the corner of a wall.
function beginNpcLeg(s, to) {
  s.from = [s.x, s.z]; s.to = to; s.travel = 0;
  s.duration = Math.max(0.15, Math.hypot(to[0] - s.x, to[1] - s.z) / NPC_SPEED);
}
function startNpcWalk(a, actors) {
  const [cx, cz] = sim.cellOf(a.s.x, a.s.z);
  const options = npcNeighbours(cx, cz).filter(([x, z]) =>
    !actors.some((o) => o !== a && o.s.cell[0] === x && o.s.cell[1] === z));
  if (!options.length) { a.s.timer = 1 + Math.random(); return false; }
  const [x, z] = options[Math.floor(Math.random() * options.length)];
  return beginNpcRoute(a, [[cx, cz], [x, z]], null, 'wander');
}
// Walk to the cell with the free chair, then to the spot beside it; only then sit down.
function startNpcSit(a, actors, job = null) {
  const [cx, cz] = sim.cellOf(a.s.x, a.s.z), options = npcSeats(cx, cz, actors, a);
  if (!options.length) return false;
  const seat = options[Math.floor(Math.random() * options.length)];
  const [sx, sz] = sim.cellOf(seat.x, seat.z), cells = npcCells([cx, cz], [sx, sz]);
  if (!cells) return false;
  const beside = [seat.x + seat.face[0] * 0.45, seat.z + seat.face[1] * 0.45];
  if (!beginNpcRoute(a, cells, beside, 'sit', { seatGoal: seat, job })) { beginNpcSeat(a, seat, job); return true; }
  return true;
}
function beginNpcSeat(a, seat, job = null) {
  Object.assign(a.s, { mode: 'sit', timer: 4 + Math.random() * 3, seat,
    cell: sim.cellOf(seat.x, seat.z), sitDir: seat.face, seatGoal: null, intent: null,
    job, jobKind: job });
  faceNpc(a.s, seat.face[0], seat.face[1], 1);
}
// Work spots anywhere on the plate this role can walk to. A chef needs a kitchen, a royal
// a throne and a merchant a hall; the guard and villager can make do with any room.
function findNpcWork(kind, actors, a) {
  const from = sim.cellOf(a.s.x, a.s.z), L = sim.layout(), out = [];
  sim.pieces.forEach((p) => {
    if (PIECES[p.t].edge) return;
    for (const spot of workspots(p.t, p.x, p.z, p.r, CELL, L)) {
      if (spot.kind !== kind) continue;
      if (actors.some((o) => o !== a && (o.s.workGoal || o.s.work) &&
          (o.s.workGoal || o.s.work).key === spot.key)) continue;
      const [sx, sz] = sim.cellOf(spot.x, spot.z), cells = npcCells(from, [sx, sz]);
      if (cells) out.push({ spot, cells });
    }
  });
  return out;
}
function startNpcJob(a, actors) {
  const kind = a.npc.t;
  if (!['villager', 'guard', 'royal', 'merchant', 'chef'].includes(kind)) return false;
  const options = findNpcWork(kind, actors, a);
  if (!options.length) return kind === 'royal' ? startNpcSit(a, actors, 'royal') : false;
  const { spot, cells } = options[Math.floor(Math.random() * options.length)];
  const beside = [spot.x + spot.face[0] * 0.45, spot.z + spot.face[1] * 0.45];
  return beginNpcRoute(a, cells, beside, 'job', { workGoal: spot });
}
function beginNpcJob(a, spot) {
  Object.assign(a.s, {
    mode: spot.sit ? 'sit' : 'work', job: spot.kind, jobKind: spot.kind,
    timer: 6 + Math.random() * 4, work: spot,
    seat: spot.sit ? spot : null, sitDir: spot.sit ? spot.face : null,
    cell: sim.cellOf(spot.x, spot.z), workGoal: null, seatGoal: null, intent: null,
    jobCool: 10 + Math.random() * 8,
  });
  faceNpc(a.s, spot.face[0], spot.face[1], 1);
}
// One person sets off to stand beside the other; the other stays put until the chat starts.
function startNpcApproach(a, b) {
  const [ax, az] = sim.cellOf(a.s.x, a.s.z), [bx, bz] = sim.cellOf(b.s.x, b.s.z);
  const cells = npcCells([ax, az], [bx, bz]);
  if (!cells) return false;
  let dx = a.s.x - b.s.x, dz = a.s.z - b.s.z;
  if (Math.abs(dx) + Math.abs(dz) < 1e-4) { dx = 1; dz = 0; }
  const len = Math.hypot(dx, dz), gap = 0.85;
  const beside = [b.s.x + dx / len * gap, b.s.z + dz / len * gap];
  if (!beginNpcRoute(a, cells, beside, 'talk', { meet: b.npc })) { startNpcTalk(a, b); return true; }
  b.s.timer = Math.max(b.s.timer, 8 + cells.length * 2);
  b.s.heldBy = a.npc;
  return true;
}
function startNpcTalk(a, b) {
  for (const one of [a, b]) Object.assign(one.s, {
    mode: 'talk', timer: 4 + Math.random() * 2,
    partner: one === a ? b.npc : a.npc,
    meet: null, heldBy: null, intent: null, seatGoal: null,
  });
}
function endNpcTalk(a) {
  Object.assign(a.s, { mode: 'idle', partner: null, meet: null, heldBy: null,
    timer: 0.8 + Math.random() * 1.5, talkCool: 6 + Math.random() * 4 });
}

// ---------- bedtime ----------
// Villagers and merchants have homes beyond the plate; kings, queens, dukes, barons,
// guards and chefs bed down inside. A person's night state is view detail like any other
// walk, so none of this changes the sim's npc { x, z, r } data.
const goesHome = (npc) => npc.t === 'villager' || npc.t === 'merchant';

// An Arch on an outside wall is a door to the world beyond the plate. `out` says which
// side is empty: that gives both the cell to walk to and which way is outwards.
function outsideDoors() {
  const L = sim.layout();
  if (!L) return [];
  return L.edges.filter((e) => e.kind === 'door' && e.out !== 0).map((e) => ({
    x: e.axis === 'v' ? (e.out > 0 ? e.gx - 1 : e.gx) : e.gx,
    z: e.axis === 'v' ? e.gz : (e.out > 0 ? e.gz - 1 : e.gz),
    dx: e.axis === 'v' ? e.out : 0,
    dz: e.axis === 'v' ? 0 : e.out,
  })).filter((d) => d.x >= 0 && d.z >= 0 && d.x < GRID && d.z < GRID &&
    L.owner[d.z * GRID + d.x] >= 0);
}
function outsidePoint(d) {
  return [(d.x + 0.5) * CELL + d.dx * 2.4, (d.z + 0.5) * CELL + d.dz * 2.4];
}
function startNpcLeave(a) {
  const from = sim.cellOf(a.s.x, a.s.z);
  const doors = outsideDoors().filter((d) => npcCells(from, [d.x, d.z]));
  if (!doors.length) return false;
  const exit = doors[Math.floor(Math.random() * doors.length)];
  return beginNpcRoute(a, npcCells(from, [exit.x, exit.z]), null, 'leave', { exit });
}
function beginNpcSleep(a, seat) {
  Object.assign(a.s, {
    mode: 'sleep', timer: 0, seat: seat || null, sitDir: seat ? seat.face : null,
    cell: seat ? sim.cellOf(seat.x, seat.z) : a.s.cell.slice(),
    seatGoal: null, intent: null, sleep: 0, work: null, workGoal: null, job: null, jobKind: null,
  });
  if (seat) faceNpc(a.s, seat.face[0], seat.face[1], 1);
}
function startNpcSleep(a, actors) {
  const [cx, cz] = sim.cellOf(a.s.x, a.s.z), options = npcSeats(cx, cz, actors, a);
  if (options.length) {
    const seat = options[Math.floor(Math.random() * options.length)];
    const [sx, sz] = sim.cellOf(seat.x, seat.z), cells = npcCells([cx, cz], [sx, sz]);
    const beside = [seat.x + seat.face[0] * 0.45, seat.z + seat.face[1] * 0.45];
    if (cells && beginNpcRoute(a, cells, beside, 'sleep', { seatGoal: seat })) return true;
  }
  beginNpcSleep(a, null);                    // no bed here: curl up where they stand
  return true;
}
function wakeNpc(a) {
  Object.assign(a.s, {
    mode: 'idle', timer: 0.6 + Math.random(), partner: null, meet: null, heldBy: null,
    intent: null, seat: null, seatGoal: null, sitDir: null, exit: null,
    sleep: 0, talkCool: 3 + Math.random() * 3, jobCool: Math.random() * 2,
    work: null, workGoal: null, job: null, jobKind: null,
  });
}
function startNpcReturn(a) {
  const exit = a.s.exit || outsideDoors()[0];
  a.obj.visible = true;
  if (!exit) { wakeNpc(a); return; }
  const out = outsidePoint(exit), inside = [(exit.x + 0.5) * CELL, (exit.z + 0.5) * CELL];
  a.s.x = out[0]; a.s.z = out[1]; a.s.cell = [exit.x, exit.z];
  faceNpc(a.s, inside[0] - out[0], inside[1] - out[1], 1);
  Object.assign(a.s, {
    mode: 'walk', path: [inside], leg: 0, intent: 'returnEntry', exit,
    fromCell: null, seat: null, seatGoal: null, sitDir: null, sleep: 0,
    work: null, workGoal: null, job: null, jobKind: null,
  });
  beginNpcLeg(a.s, inside);
}
function syncNpcNight(a, actors) {
  const s = a.s, night = isNight(), was = s.night;
  if (was === night) return;
  s.night = night;
  if (night) {
    if (goesHome(a.npc) && startNpcLeave(a)) return;
    // A villager with no outside Arch cannot leave, and a guard on duty beds down inside.
    startNpcSleep(a, actors);
  } else if (was === true) {
    // Only a real sunrise wakes anyone. The first sync in daytime just records the flag;
    // waking then would throw away a job someone was sent to do on the very first frame.
    if (s.mode === 'away' || s.mode === 'leaveExit' || s.intent === 'leave') startNpcReturn(a);
    else wakeNpc(a);
  }
}

function animateNpcs(dt) {
  if (!(dt > 0)) return;
  const actors = npcActors();
  if (!actors.length) return;
  actors.forEach((a) => {
    a.s.time += dt;
    a.s.talkCool = Math.max(0, a.s.talkCool - dt);
    a.s.jobCool = Math.max(0, a.s.jobCool - dt);
  });
  actors.forEach((a) => syncNpcNight(a, actors));
  for (const a of actors) {
    const s = a.s;
    // A stopped person is where they are; never plan from a stale destination cell.
    if (s.mode === 'idle' || s.mode === 'sit') s.cell = sim.cellOf(s.x, s.z);
    if (s.mode === 'talk') {
      const other = actors.find((o) => o.npc === s.partner);
      if (!other || other.s.mode !== 'talk') { endNpcTalk(a); continue; }
      faceNpc(s, other.s.x - s.x, other.s.z - s.z, dt);
      s.timer -= dt;
      if (s.timer <= 0) endNpcTalk(a);
    } else if (s.mode === 'walk') {
      s.travel = Math.min(s.duration, s.travel + dt);
      const k = s.travel / s.duration;
      s.x = s.from[0] + (s.to[0] - s.from[0]) * k;
      s.z = s.from[1] + (s.to[1] - s.from[1]) * k;
      faceNpc(s, s.to[0] - s.x, s.to[1] - s.z, dt);
      s.sit = Math.max(0, s.sit - dt * 2);
      if (k < 1) continue;
      s.leg++;
      if (s.leg < s.path.length) { beginNpcLeg(s, s.path[s.leg]); continue; }
      const intent = s.intent, seat = s.seatGoal, meet = s.meet, exit = s.exit,
        spot = s.workGoal, job = s.job;
      Object.assign(s, {
        mode: 'idle', timer: 0.8 + Math.random() * 2,
        fromCell: null, path: null, from: null, to: null, intent: null, seatGoal: null, meet: null,
        workGoal: null,
      });
      if (intent === 'leave' && exit) {
        const out = outsidePoint(exit);
        Object.assign(s, { mode: 'walk', path: [out], leg: 0, intent: 'leaveExit', exit });
        beginNpcLeg(s, out);
      } else if (intent === 'leaveExit') {
        s.mode = 'away'; s.awayTimer = 14 + Math.random() * 12; a.obj.visible = false;
      } else if (intent === 'returnEntry') {
        s.exit = null;
        const home = [a.npc.x, a.npc.z];
        const cells = npcCells([s.cell[0], s.cell[1]], home);
        if (cells && (home[0] !== s.cell[0] || home[1] !== s.cell[1]))
          beginNpcRoute(a, cells, null, 'wander');
      } else if (intent === 'sleep' && seat) beginNpcSleep(a, seat);
      else if (intent === 'job' && spot) beginNpcJob(a, spot);
      else if (intent === 'sit' && seat) beginNpcSeat(a, seat, job);
      else if (intent === 'talk' && meet) {
        const other = actors.find((o) => o.npc === meet);
        if (other && (other.s.mode === 'idle' || other.s.mode === 'sit') &&
            !other.s.partner && (!other.s.heldBy || other.s.heldBy === a.npc)) startNpcTalk(a, other);
        else {
          if (other && other.s.heldBy === a.npc) { other.s.heldBy = null; other.s.timer = 0.5 + Math.random(); }
          s.timer = 1 + Math.random();
        }
      }
    } else if (s.mode === 'sit') {
      const ease = Math.min(1, dt * 2);
      s.x += (s.seat.x - s.x) * ease; s.z += (s.seat.z - s.z) * ease;
      s.sit = Math.min(1, s.sit + dt * 1.8);
      faceNpc(s, s.sitDir[0], s.sitDir[1], dt);
      s.timer -= dt;
      if (s.timer <= 0) Object.assign(s, { mode: 'idle', timer: 0.5 + Math.random(),
        seat: null, seatGoal: null, sitDir: null, intent: null, heldBy: null,
        job: null, jobKind: null, work: null });
    } else if (s.mode === 'work') {
      const ease = Math.min(1, dt * 2);
      if (s.work) {
        s.x += (s.work.x - s.x) * ease; s.z += (s.work.z - s.z) * ease;
        faceNpc(s, s.work.face[0], s.work.face[1], dt);
      }
      s.sit = Math.max(0, s.sit - dt * 2);
      s.timer -= dt;
      if (s.timer <= 0) Object.assign(s, { mode: 'idle', timer: 0.5 + Math.random(),
        work: null, job: null, jobKind: null, intent: null });
    } else if (s.mode === 'sleep') {
      s.sleep = Math.min(1, s.sleep + dt * 1.8);
      if (s.seat) {
        const ease = Math.min(1, dt * 2);
        s.x += (s.seat.x - s.x) * ease; s.z += (s.seat.z - s.z) * ease;
        s.sit = Math.min(1, s.sit + dt * 1.8);
        faceNpc(s, s.sitDir[0], s.sitDir[1], dt);
      } else s.sit = Math.max(0, s.sit - dt * 2);
      if (!isNight()) wakeNpc(a);
    } else if (s.mode === 'away') {
      s.awayTimer -= dt;
      if (s.awayTimer <= 0 || !isNight()) startNpcReturn(a);
    } else {
      s.sit = Math.max(0, s.sit - dt * 2);
      s.sleep = Math.max(0, s.sleep - dt * 2);
      s.timer -= dt;
      if (s.timer > 0) continue;
      const from = sim.cellOf(s.x, s.z);
      const other = actors.find((o) => o !== a && !o.s.partner && !o.s.heldBy &&
        (o.s.mode === 'idle' || o.s.mode === 'sit') &&
        s.talkCool <= 0 && o.s.talkCool <= 0 &&
        npcCells(from, sim.cellOf(o.s.x, o.s.z)));
      if (other && startNpcApproach(a, other)) { /* walk over first, then talk */ }
      else if (s.jobCool <= 0 && Math.random() < 0.55 && startNpcJob(a, actors)) { /* each role has a job */ }
      else if (Math.random() < 0.45 && startNpcSit(a, actors)) { /* walk to the chair first */ }
      else startNpcWalk(a, actors);
    }
  }
  actors.forEach(poseNpc);
}

// ---------- events from the sim ----------
function event(name, data) {
  if (name === 'place') { sfx('clack'); adopt(); }
  else if (name === 'npc') {
    sfx('pop');
    const who = data.t === 'royal' && data.v ? ROYALS[data.v].name : NPCS[data.t].name;
    toast(`${who} moved in`); adopt();
  }
  else if (name === 'remove' || name === 'npcRemove' || name === 'undo') { sfx('pop'); adopt(); }
  else if (name === 'blocked') { sfx('nope'); toast(data.why === 'taken' ? 'Something is already there' : data.why === 'off the plate' ? 'That runs off the plate' : data.why); }
  else if (name === 'secret') { sfx('secret'); toast('A hidden door swung open'); persist(); syncSecrets(); }
}

// Changing a castle opened from a link makes it yours: it is saved from then on.
function adopt() {
  if (shared) { shared = null; $('lr-shared').hidden = true; history.replaceState(null, '', location.pathname + location.search); }
  persist();
}
function persist() {
  saveClock();                               // the clock carries on across a reload
  if (!shared) save.save(sim.save());
}

// ---------- sound ----------
function sfx(name) {
  if (name === 'clack') { audio.noise({ dur: 0.05, vol: 0.12, filter: 'bandpass', freq: 2400, q: 2 }); audio.tone({ freq: 520, to: 380, dur: 0.07, type: 'triangle', vol: 0.05 }); }
  else if (name === 'pop') audio.tone({ freq: 300, to: 520, dur: 0.09, type: 'triangle', vol: 0.05 });
  else if (name === 'nope') audio.tone({ freq: 180, to: 140, dur: 0.14, type: 'square', vol: 0.025 });
  else if (name === 'step') audio.noise({ dur: 0.045, vol: 0.035, filter: 'lowpass', freq: 700, q: 0.7 });
  else if (name === 'mode') audio.tone({ freq: 440, to: 660, dur: 0.12, type: 'sine', vol: 0.05 });
  else if (name === 'secret') { audio.tone({ freq: 330, to: 660, dur: 0.32, type: 'sine', vol: 0.05 }); audio.noise({ dur: 0.12, vol: 0.035, filter: 'lowpass', freq: 500, q: 0.7 }); }
}

let toastTimer = 0;
function toast(text) {
  const t = $('lr-toast');
  t.textContent = text; t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 1600);
}

// ---------- time of day ----------
// Five minutes of day, three of night, over and over. The button (or T) skips straight to
// the other phase and restarts its clock; the loop does the same thing on its own.
function isNight() { return ui.time === 'night'; }
function saveClock() { clock.set({ t: ui.time, left: Math.max(0, ui.timeLeft) }); }
function changeTime(t) {
  ui.time = t === 'night' ? 'night' : 'day';
  ui.timeLeft = PHASE_SECONDS[ui.time];
  saveClock();
  syncTime();
  toast(isNight() ? 'Night falls' : 'Morning comes');
}
function setTime(t) { changeTime(t); }
function advanceClock(dt) {
  if (!(dt > 0)) return;
  let rest = dt;
  while (rest >= ui.timeLeft) {
    rest -= ui.timeLeft;                     // this phase is over
    changeTime(isNight() ? 'day' : 'night');
  }
  ui.timeLeft -= rest;
}
function syncTime() {
  const night = isNight();
  scene.background.set(night ? '#1d2740' : models.PAL.sky);
  scene.fog.color.copy(scene.background);
  hemi.color.set(night ? '#8498c8' : '#f4f8ff');
  hemi.groundColor.set(night ? '#2c3a52' : '#8a9a70');
  hemi.intensity = night ? 0.65 : 1.6;
  sun.color.set(night ? '#aebfff' : '#fff4e0');
  sun.intensity = night ? 0.7 : 2.4;
  const btn = $('btn-time');
  btn.setAttribute('aria-pressed', String(night));
  btn.title = night ? 'Bring back the day (T)' : 'Let night fall (T)';
  $('time-state').textContent = night ? 'Night' : 'Day';
}

// ---------- the castle meshes ----------
function rebuild() {
  if (builtVersion === sim.S.version && castle) return;
  if (castle) { world.remove(castle.group); castle.dispose(); }
  castle = models.buildCastle(sim.layout(), sim.pieces, sim.npcs);
  world.add(castle.group);
  syncNpcActors();                       // keep walks and conversations through a rebuild
  builtVersion = sim.S.version;
  cutKey = '';
  $('btn-undo').disabled = !sim.canUndo();
}

// A quiet count, shown only when the plate holds at least one secret.
function syncSecrets() {
  const all = sim.pieces.filter((p) => PIECES[p.t].secret);
  const el = $('lr-secrets');
  if (!el) return;
  el.hidden = !all.length;
  if (!all.length) return;
  const text = `${all.filter((p) => p.found).length} of ${all.length} secrets`;
  if (el.textContent !== text) el.textContent = text;
}

// Which walls are down. Build mode: every wall is at knee height except the outside walls
// at the back, which stay up like the back of a dolls' house. Walk mode: walls between the
// camera and the figure come down, so it is never hidden. First person: none.
let cutKey = '';
const segHit = (ax, az, bx, bz, cx, cz, dx, dz) => {
  const d = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx);
  if (Math.abs(d) < 1e-9) return false;
  const t = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / d, u = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / d;
  return t >= 0 && t <= 1 && u >= -0.05 && u <= 1.05;
};
function cutaway() {
  const L = sim.layout(), down = [];
  const camX = camera.position.x + HALF, camZ = camera.position.z + HALF;
  if (ui.mode === 'build') {
    const look = new THREE.Vector3(); camera.getWorldDirection(look);
    const lx = look.x, lz = look.z, n = Math.hypot(lx, lz) || 1;
    for (const e of L.edges) {
      // walls around an undiscovered hidden cell stay full height, in any mode
      const sealed = e.hidden >= 0 && !sim.pieces[e.hidden].found;
      let up = ui.walls === 'full' || sealed;
      if (!up && e.out) {
        const ox = e.axis === 'v' ? e.out : 0, oz = e.axis === 'h' ? e.out : 0;
        up = (ox * lx + oz * lz) / n > 0.25;
      }
      down.push(!up);
    }
  } else {
    const P = sim.player;
    for (const e of L.edges) {
      if (ui.view === 'first' || (e.hidden >= 0 && !sim.pieces[e.hidden].found)) { down.push(false); continue; }
      const ax = e.gx * CELL, az = e.gz * CELL, bx = e.axis === 'v' ? ax : ax + CELL, bz = e.axis === 'v' ? az + CELL : az;
      // the line from the camera to the figure, and a little past the camera
      const sx = camX + (camX - P.x) * 0.15, sz = camZ + (camZ - P.z) * 0.15;
      down.push(segHit(ax, az, bx, bz, sx, sz, P.x, P.z));
    }
  }
  const key = down.map((d) => (d ? 1 : 0)).join('');
  if (key === cutKey) return;
  cutKey = key;
  L.edges.forEach((e, i) => castle.cut(castle.edgeId(e), down[i]));
  castle.settlePosts();
}

// ---------- the strip ----------
// A few strokes in the middle of the footprint tell a dormitory from a barracks before
// you put it down; the outline below still shows which cells it covers.
function roomMark(t, x, y) {
  if (t === 'dormitory') return `<rect x="${x - 6}" y="${y - 3}" width="5" height="6" rx="1" fill="#365b8c"/>` +
    `<rect x="${x + 1}" y="${y - 3}" width="5" height="6" rx="1" fill="#365b8c"/>`;
  if (t === 'barracks') return [[-6, -3], [1, -3], [-6, 1], [1, 1]].map(([dx, dy]) =>
    `<rect x="${x + dx}" y="${y + dy}" width="5" height="3" rx="0.6" fill="#365b8c"/>`).join('');
  if (t === 'throne_room') return `<path d="M${x - 5} ${y + 3}L${x - 4} ${y - 3}L${x} ${y}L${x + 4} ${y - 3}L${x + 5} ${y + 3}Z" fill="#c9a227" stroke="#7c3f2b" stroke-width="0.8"/>`;
  if (t === 'kitchen') return `<circle cx="${x}" cy="${y}" r="3.1" fill="#5d636a"/>` +
    `<path d="M${x + 3} ${y - 1}h4" stroke="#5d636a" stroke-width="1.4" stroke-linecap="round"/>`;
  return '';
}
function icon(t) {
  if (PIECES[t].edge) {
    const s = 28, y = s / 2;
    let svg = `<svg viewBox="-4 -4 ${s + 8} ${s + 8}" aria-hidden="true">`;
    svg += `<rect x="1" y="1" width="${s - 2}" height="${s - 2}" fill="#d8bd84"/>`;
    svg += `<path d="M1 ${y}H${y - 5}M${y + 5} ${y}H${s - 1}" stroke="#5d636a" stroke-width="4"/>`;
    if (PIECES[t].secret) svg += `<circle cx="${y + 7}" cy="${y + 7}" r="3" fill="#7c3f2b"/>`;
    return svg + '</svg>';
  }
  const cells = footprint(t, 0, 0, 0);
  const w = Math.max(...cells.map((c) => c.x)) + 1, h = Math.max(...cells.map((c) => c.z)) + 1, s = 10, n = Math.max(w, h) * s;
  let svg = `<svg viewBox="-2 -2 ${n + 4} ${n + 4}" aria-hidden="true">`;
  const ox = (n - w * s) / 2, oy = (n - h * s) / 2;
  for (const c of cells) svg += `<rect x="${ox + c.x * s}" y="${oy + c.z * s}" width="${s}" height="${s}" fill="${c.hidden ? '#a7adb2' : '#d8bd84'}"/>`;
  for (const c of cells) for (let d = 0; d < 4; d++) {
    if (cells.some((o) => !o.hidden && o.x === c.x + DIRS[d][0] && o.z === c.z + DIRS[d][1])) continue;
    const x0 = ox + c.x * s, y0 = oy + c.z * s;
    const ends = [[x0, y0, x0 + s, y0], [x0 + s, y0, x0 + s, y0 + s], [x0, y0 + s, x0 + s, y0 + s], [x0, y0, x0, y0 + s]][d];
    if (c.doors.includes(d)) {   // a wall with a gap in the middle
      const [a, b, c2, e] = ends, mx = (a + c2) / 2, my = (b + e) / 2, gx = (c2 - a) * 0.22, gy = (e - b) * 0.22;
      svg += `<path d="M${a} ${b}L${mx - gx} ${my - gy}M${mx + gx} ${my + gy}L${c2} ${e}" stroke="#5d636a" stroke-width="2.4" stroke-linecap="square"/>`;
    } else svg += `<path d="M${ends[0]} ${ends[1]}L${ends[2]} ${ends[3]}" stroke="#5d636a" stroke-width="2.4" stroke-linecap="square"/>`;
  }
  svg += roomMark(t, ox + w * s / 2, oy + h * s / 2);
  return svg + '</svg>';
}
for (const t of PALETTE) {
  const b = document.createElement('button');
  b.className = 'lr-piece'; b.dataset.piece = t;
  b.innerHTML = icon(t) + `<span>${PIECES[t].name}</span>`;
  const key = PALETTE.indexOf(t) + 1;
  b.title = key <= 9 ? `${PIECES[t].name} (${key})` : PIECES[t].name;
  b.addEventListener('click', () => pick(t));
  $('lr-pieces').appendChild(b);
}
function pick(t) {
  ui.piece = t; ui.tool = 'place'; ui.r = PIECES[t].edge ? (ui.r & 1) : 0;
  ui.edge = null;
  if (PIECES[t].edge) ui.hover = null;   // an edge tool never previews on a cell
  makeGhost();
  syncStrip();
  placeGhost();
}
// Rooms turn in quarter turns; for an edge tool R swaps the wall line and which side
// holds the hidden door's switch, so the ghost has to be rebuilt rather than spun.
function rotate() {
  // A hidden door has three choices: the wall line, the side and the end its switch
  // meets; Arch only needs the line.
  const edgeTool = ui.tool === 'place' && !!PIECES[ui.piece].edge;
  ui.r = (ui.r + 1) & (edgeTool ? 7 : 3);
  if (edgeTool) makeGhost();
  placeGhost(); sfx('pop');
}
function setTool(tool) { ui.tool = tool; syncStrip(); placeGhost(); }
function syncStrip() {
  for (const b of document.querySelectorAll('.lr-piece')) b.setAttribute('aria-pressed', String(ui.tool === 'place' && b.dataset.piece === ui.piece));
  $('btn-delete').setAttribute('aria-pressed', String(ui.tool === 'delete'));
  const btn = $('btn-npc');
  btn.setAttribute('aria-pressed', String(ui.tool === 'npc'));
  btn.textContent = `NPC: ${NPCS[ui.npc].name}`;
  btn.title = ui.npc === 'royal'
    ? 'Add a royal (king, queen, duke or baron at random) to a room (N cycles)'
    : `Add a ${NPCS[ui.npc].name.toLowerCase()} to a room (N cycles)`;
  $('btn-undo').disabled = !sim.canUndo();
}
function cycleNpc() {
  ui.npc = NPC_TYPES[(NPC_TYPES.indexOf(ui.npc) + 1) % NPC_TYPES.length];
  ui.tool = 'npc';
  syncStrip(); placeGhost(); sfx('pop');
}
$('btn-rotate').addEventListener('click', rotate);
$('btn-delete').addEventListener('click', () => setTool(ui.tool === 'delete' ? 'place' : 'delete'));
$('btn-npc').addEventListener('click', cycleNpc);
$('btn-undo').addEventListener('click', () => { sim.undo(); syncStrip(); });
syncStrip();

// Put the ghost (or the remove marker) on the wall or cell under the pointer, tinted by
// whether it fits. Edge tools aim at a wall; rooms aim at a cell.
function placeGhost() {
  if (ui.mode !== 'build') { ghost.visible = marker.visible = false; return; }
  // Remove works from what is under the pointer, not from the chosen piece: if an Arch
  // happens to be selected, clicking a room must still remove the room.
  const placingEdge = ui.tool === 'place' && !!PIECES[ui.piece].edge;
  const edge = ui.edge && (placingEdge || (ui.tool === 'delete' && sim.edgeAt(ui.edge.axis, ui.edge.gx, ui.edge.gz) >= 0)) ? ui.edge : null;
  const h = ui.hover;
  // Arch and Hidden door show only on the nearest wall under the pointer; a cell hover
  // must never leave their ghost floating in the middle of a room.
  ghost.visible = ui.tool === 'place' && (placingEdge ? !!edge : !!h);
  marker.visible = false;
  marker.material.color.set(models.PAL.ghostDel);
  if (ui.tool === 'npc') {
    if (!h) return;
    marker.scale.set(CELL * 0.72, 2.1, CELL * 0.72);
    marker.position.set((h.x + 0.5) * CELL, 1.05, (h.z + 0.5) * CELL);
    marker.material.color.set(sim.fitsNpc(ui.npc, h.x, h.z).ok ? NPCS[ui.npc].tunic : models.PAL.ghostBad);
    marker.visible = true;
    return;
  }
  if (ui.tool === 'place') {
    if (!ghost.visible) return;
    if (edge) {
      ghost.position.set(edge.gx * CELL, 0, edge.gz * CELL);
      ghost.rotation.y = 0;
      const f = sim.fits(ui.piece, edge.gx, edge.gz, edge.r);
      models.tintGhost(ghost, !f.ok ? models.PAL.ghostBad : models.PAL.ghostOk);
    } else {
      ghost.position.set((h.x + 0.5) * CELL, 0, (h.z + 0.5) * CELL);
      ghost.rotation.y = -ui.r * Math.PI / 2;
      const f = sim.fits(ui.piece, h.x, h.z, ui.r);
      models.tintGhost(ghost, !f.ok ? models.PAL.ghostBad : f.joins ? models.PAL.ghostOk : models.PAL.ghostLoose);
    }
    return;
  }
  if (edge) {
    marker.scale.set(edge.axis === 'v' ? 1 : CELL + 0.3, 3.4, edge.axis === 'v' ? CELL + 0.3 : 1);
    marker.position.set(edge.gx * CELL + (edge.axis === 'h' ? CELL / 2 : 0), 1.7,
      edge.gz * CELL + (edge.axis === 'v' ? CELL / 2 : 0));
    marker.visible = true;
    return;
  }
  if (!h) return;
  const i = sim.pieceAt(h.x, h.z);
  if (i < 0) return;
  const cells = footprint(sim.pieces[i].t, sim.pieces[i].x, sim.pieces[i].z, sim.pieces[i].r);
  const xs = cells.map((c) => c.x), zs = cells.map((c) => c.z);
  const x0 = Math.min(...xs), x1 = Math.max(...xs) + 1, z0 = Math.min(...zs), z1 = Math.max(...zs) + 1;
  marker.scale.set((x1 - x0) * CELL + 0.3, 3.4, (z1 - z0) * CELL + 0.3);
  marker.position.set((x0 + x1) / 2 * CELL, 1.7, (z0 + z1) / 2 * CELL);
  marker.visible = true;
}

// What a tap on a cell does. A mouse places (or removes) at once, since the ghost has been
// following it; a finger or pen first shows the ghost there, and a second tap places it.
function tapCell(x, z, direct = !touchy()) {
  const same = ui.hover && ui.hover.x === x && ui.hover.z === z;
  ui.hover = { x, z };
  if (direct || same) {
    if (ui.tool === 'npc') sim.placeNpc(ui.npc, x, z, ui.r);
    else if (ui.tool === 'place') sim.place(ui.piece, x, z, ui.r);
    else if (sim.npcAt(x, z) >= 0) sim.removeNpc(x, z);
    else sim.removeAt(x, z);
    syncStrip();
  }
  placeGhost();
}

// An edge tap works the same way: a mouse places at once, a finger confirms a second tap.
function tapEdge(axis, gx, gz, r, direct = !touchy()) {
  const same = ui.edge && ui.edge.axis === axis && ui.edge.gx === gx && ui.edge.gz === gz && ui.edge.r === r;
  ui.edge = { axis, gx, gz, r };
  if (direct || same) {
    if (ui.tool === 'place') sim.place(ui.piece, gx, gz, r);
    else sim.removeEdge(axis, gx, gz);
    syncStrip();
  }
  placeGhost();
}

// ---------- pointer input ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
function groundPoint(e) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  return ray.ray.intersectPlane(ground, hit) ? { x: hit.x + HALF, z: hit.z + HALF } : null;
}
function cellUnder(e) {
  const p = groundPoint(e);
  if (!p) return null;
  const x = Math.floor(p.x / CELL), z = Math.floor(p.z / CELL);
  return x >= 0 && z >= 0 && x < GRID && z < GRID ? { x, z } : null;
}

// Click close to a wall to pick it. For a hidden door the pointer also says which end of
// the wall gets the switch, and which of the two rooms it is reached from; the chosen
// corner must have a plain wall meeting the door there.
function edgeUnder(e) {
  const p = groundPoint(e);
  if (!p) return null;
  let best = null, nearest = CELL * 0.42;
  for (const ed of sim.layout().edges) {
    const x0 = ed.gx * CELL, z0 = ed.gz * CELL;
    const vx = ed.axis === 'v' ? 0 : CELL, vz = ed.axis === 'v' ? CELL : 0;
    const wx = p.x - x0, wz = p.z - z0;
    const t = Math.max(0, Math.min(1, (wx * vx + wz * vz) / (vx * vx + vz * vz)));
    const d = Math.hypot(wx - vx * t, wz - vz * t);
    if (d < nearest) { nearest = d; best = ed; }
  }
  if (!best) return null;
  const { axis, gx, gz } = best;
  const base = axis === 'h' ? 1 : 0;
  if (!PIECES[ui.piece].secret || ui.tool !== 'place') return { axis, gx, gz, r: base };
  const flip = axis === 'v' ? (p.x >= gx * CELL ? 2 : 0) : (p.z >= gz * CELL ? 2 : 0);
  const end = axis === 'v' ? (p.z >= (gz + 0.5) * CELL ? 4 : 0) : (p.x >= (gx + 0.5) * CELL ? 4 : 0);
  // Prefer what the pointer picked, then the other end, then the other side of the door.
  for (const extra of [flip + end, flip + (end ? 0 : 4), (flip ? 0 : 2) + end, (flip ? 0 : 2) + (end ? 0 : 4)]) {
    const r = base + extra;
    if (sim.fits(ui.piece, gx, gz, r).ok) return { axis, gx, gz, r };
  }
  return null;
}

const presses = new Map();
canvas.addEventListener('pointerdown', (e) => {
  presses.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now(), lx: e.clientX, ly: e.clientY, moved: 0 });
  if (ui.mode === 'walk') canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  const p = presses.get(e.pointerId);
  if (ui.mode === 'walk') {
    if (!p) return;
    ui.yaw += (e.clientX - p.lx) * LOOK;
    ui.pitch = Math.max(-1.1, Math.min(0.6, ui.pitch - (e.clientY - p.ly) * LOOK));
    p.lx = e.clientX; p.ly = e.clientY;
    return;
  }
  if (p) p.moved = Math.max(p.moved, Math.hypot(e.clientX - p.x, e.clientY - p.y));
  if (e.pointerType === 'mouse' && !p) { ui.hover = cellUnder(e); ui.edge = edgeUnder(e); placeGhost(); }
});
canvas.addEventListener('pointerup', (e) => {
  const p = presses.get(e.pointerId);
  presses.delete(e.pointerId);
  if (!p || presses.size) return;
  const isTap = Math.hypot(e.clientX - p.x, e.clientY - p.y) <= TAP_PX && p.moved <= TAP_PX && performance.now() - p.t <= TAP_MS && e.button === 0;
  if (ui.mode === 'walk') {
    if (isTap && sim.interact() < 0) toast('No switch within reach');
    return;
  }
  if (!isTap) return;
  const ed = edgeUnder(e);
  const placingEdge = ui.tool === 'place' && !!PIECES[ui.piece].edge;
  if (ed && (placingEdge || (ui.tool === 'delete' && sim.edgeAt(ed.axis, ed.gx, ed.gz) >= 0))) {
    tapEdge(ed.axis, ed.gx, ed.gz, ed.r, e.pointerType === 'mouse');
    return;
  }
  const c = cellUnder(e);
  if (c) tapCell(c.x, c.z, e.pointerType === 'mouse');
});
canvas.addEventListener('pointercancel', (e) => presses.delete(e.pointerId));
canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && ui.mode === 'build') { ui.hover = null; ui.edge = null; placeGhost(); } });

// the stick: drag the knob; its offset is the walk direction relative to the view
const stick = $('lr-stick'), knob = $('lr-knob');
let stickId = null, stickC = null;
stick.addEventListener('pointerdown', (e) => {
  stickId = e.pointerId; stick.setPointerCapture(e.pointerId);
  const r = stick.getBoundingClientRect(); stickC = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  moveStick(e);
});
stick.addEventListener('pointermove', (e) => { if (e.pointerId === stickId) moveStick(e); });
const endStick = (e) => { if (e.pointerId !== stickId) return; stickId = null; ui.stick = { x: 0, y: 0 }; knob.style.transform = ''; };
stick.addEventListener('pointerup', endStick);
stick.addEventListener('pointercancel', endStick);
function moveStick(e) {
  let dx = e.clientX - stickC.x, dy = e.clientY - stickC.y;
  const d = Math.hypot(dx, dy);
  if (d > STICK_R) { dx *= STICK_R / d; dy *= STICK_R / d; }
  knob.style.transform = `translate(${dx}px, ${dy}px)`;
  ui.stick = { x: dx / STICK_R, y: dy / STICK_R };
}

// ---------- keys ----------
addEventListener('keydown', (e) => {
  if (!$('help').hidden) { if (e.key === 'Escape') $('help').hidden = true; return; }
  if (e.target.closest && e.target.closest('input, textarea')) return;
  const k = e.key.toLowerCase();
  // Walk mode uses these for the figure; build mode uses them to slide the camera.
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { ui.keys.add(k); e.preventDefault(); return; }
  if (k === 'enter' || (k === 'escape' && ui.mode === 'walk')) { setMode(ui.mode === 'build' ? 'walk' : 'build'); e.preventDefault(); return; }
  if (k === 'v' && ui.mode === 'walk') { toggleView(); return; }
  if (k === 'e' && ui.mode === 'walk') { if (sim.interact() < 0) toast('No switch within reach'); return; }
  if (k === 't') { setTime(isNight() ? 'day' : 'night'); return; }
  if (ui.mode !== 'build') return;
  if ((e.ctrlKey || e.metaKey) && k === 'z') { sim.undo(); syncStrip(); e.preventDefault(); return; }
  if (k === 'r') rotate();
  else if (k === 'n') cycleNpc();
  else if (k === 'x' || k === 'delete') setTool(ui.tool === 'delete' ? 'place' : 'delete');
  else if (k === 'c') toggleWalls();
  else if (/^[1-9]$/.test(k) && PALETTE[+k - 1]) pick(PALETTE[+k - 1]);
});
addEventListener('keyup', (e) => ui.keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => ui.keys.clear());

// ---------- modes ----------
function setMode(mode) {
  if (mode === ui.mode) return;
  ui.mode = mode;
  sfx('mode');
  const walk = mode === 'walk';
  if (walk) {
    ui.buildCam = { pos: camera.position.clone(), target: controls.target.clone() };
    if (!sim.onPiece()) sim.enter();
    ui.yaw = sim.player.yaw; ui.pitch = -0.18;
    controls.enabled = false;
    camera.fov = FOV_WALK;
  } else {
    controls.enabled = true;
    if (ui.buildCam) { camera.position.copy(ui.buildCam.pos); controls.target.copy(ui.buildCam.target); }
    camera.fov = FOV_BUILD;
    persist();
  }
  camera.updateProjectionMatrix();
  presses.clear(); ui.keys.clear(); ui.edge = null;
  $('btn-mode').textContent = walk ? 'Build' : 'Walk in';
  $('btn-mode').title = walk ? 'Back to building (Enter)' : 'Walk inside (Enter)';
  $('btn-view').hidden = !walk;
  $('btn-walls').hidden = walk;
  $('lr-strip').hidden = walk;
  stick.hidden = !(walk && touchy());
  cutKey = '';
  placeGhost();
}
function toggleView() {
  ui.view = ui.view === 'third' ? 'first' : 'third';
  $('btn-view').textContent = ui.view === 'third' ? '1st person' : '3rd person';
  cutKey = '';
}
function toggleWalls() {
  ui.walls = ui.walls === 'cut' ? 'full' : 'cut';
  $('btn-walls').textContent = ui.walls === 'cut' ? 'Walls: cut' : 'Walls: up';
  cutKey = '';
}
$('btn-mode').addEventListener('click', () => setMode(ui.mode === 'build' ? 'walk' : 'build'));
$('btn-view').addEventListener('click', toggleView);
$('btn-walls').addEventListener('click', toggleWalls);

// ---------- topbar ----------
$('btn-share').addEventListener('click', async () => {
  const url = location.origin + location.pathname + '#build=' + sim.link();
  try { await navigator.clipboard.writeText(url); toast('Link copied'); }
  catch (e) { history.replaceState(null, '', url); toast('The link is in the address bar'); }
});
$('btn-mine').addEventListener('click', () => {
  shared = null;
  history.replaceState(null, '', location.pathname + location.search);
  const own = save.load();
  sim.load(own || {});
  sim.enter();
  $('lr-shared').hidden = true;
  syncStrip();
  syncSecrets();
});
let saveLabelTimer = 0;
function saveNow() {
  adopt();                                  // a shared castle becomes yours when you save it
  persist();
  sfx('pop');
  toast('Castle saved');
  const btn = $('btn-save');
  btn.textContent = 'Saved';
  clearTimeout(saveLabelTimer);
  saveLabelTimer = setTimeout(() => { btn.textContent = 'Save'; }, 5000);
}
let restartArmed = false, restartTimer = 0;
function restartCastle(force = false) {
  const btn = $('btn-restart');
  if (!force && !restartArmed) {
    restartArmed = true;
    btn.textContent = 'Sure?';
    toast('Click Restart again to clear the castle');
    clearTimeout(restartTimer);
    restartTimer = setTimeout(() => { restartArmed = false; btn.textContent = 'Restart'; }, 4000);
    return false;
  }
  clearTimeout(restartTimer);
  restartArmed = false;
  btn.textContent = 'Restart';
  if (ui.mode === 'walk') setMode('build');   // leaving walk mode saves; clear after that
  save.clear();
  shared = null;
  history.replaceState(null, '', location.pathname + location.search);
  sim.load({});
  sim.enter();
  $('lr-shared').hidden = true;
  syncStrip();
  syncSecrets();
  rebuild();
  toast('A fresh plate');
  return true;
}
$('btn-save').addEventListener('click', saveNow);
$('btn-restart').addEventListener('click', () => restartCastle());
function syncSound() { $('sound-state').textContent = audio.on ? 'on' : 'off'; $('btn-sound').setAttribute('aria-pressed', String(audio.on)); }
$('btn-sound').addEventListener('click', () => { audio.toggle(); syncSound(); });
syncSound();
$('btn-time').addEventListener('click', () => setTime(isNight() ? 'day' : 'night'));
syncTime();
$('btn-help').addEventListener('click', () => { $('help').hidden = false; });
$('help').addEventListener('click', (e) => { if (e.target === $('help') || e.target.closest('.close')) $('help').hidden = true; });

// ---------- the loop ----------
let stepAcc = 0, saveAcc = 0, lastWalked = sim.player.walked, gait = 0;
function step(dt) {
  advanceClock(dt);                    // day runs 5 minutes, night 3, then repeats
  sim.step(dt);                        // triggers and doors keep moving in either mode
  animateNpcs(dt);                     // townsfolk carry on in build and walk mode
  if (ui.mode !== 'walk') { panBuild(dt); return; }
  const k = ui.keys;
  let fwd = -ui.stick.y, side = ui.stick.x;
  if (k.has('w') || k.has('arrowup')) fwd += 1;
  if (k.has('s') || k.has('arrowdown')) fwd -= 1;
  if (k.has('d')) side += 1;
  if (k.has('a')) side -= 1;
  if (k.has('arrowleft')) ui.yaw -= 2.2 * dt;
  if (k.has('arrowright')) ui.yaw += 2.2 * dt;
  const fx = Math.sin(ui.yaw), fz = -Math.cos(ui.yaw), rx = Math.cos(ui.yaw), rz = Math.sin(ui.yaw);
  const moved = sim.walk(fx * fwd + rx * side, fz * fwd + rz * side, dt);
  gait = moved > 0 ? Math.min(1, gait + dt * 6) : Math.max(0, gait - dt * 6);
  stepAcc += moved;
  if (stepAcc > STEP_EVERY) { stepAcc = 0; sfx('step'); }
  saveAcc += dt;
  if (saveAcc > SAVE_EVERY && sim.player.walked !== lastWalked) { saveAcc = 0; lastWalked = sim.player.walked; persist(); }
}

function draw() {
  if (!renderer) return;
  rebuild();
  const P = sim.player;
  hero.position.set(P.x, 0.12, P.z);
  hero.rotation.y = -P.yaw;
  const swing = Math.sin(P.walked * 2.4) * 0.6 * gait;
  hero.userData.legs[0].rotation.x = swing; hero.userData.legs[1].rotation.x = -swing;
  hero.userData.arms[0].rotation.x = -swing * 0.8; hero.userData.arms[1].rotation.x = swing * 0.8;
  if (ui.mode === 'walk') {
    const head = new THREE.Vector3(P.x - HALF, EYE, P.z - HALF);
    const fx = Math.sin(ui.yaw), fz = -Math.cos(ui.yaw), cp = Math.cos(ui.pitch), sp = Math.sin(ui.pitch);
    if (ui.view === 'first') {
      hero.visible = false;
      camera.position.copy(head);
      camera.lookAt(head.x + fx * cp, head.y + sp, head.z + fz * cp);
    } else {
      hero.visible = true;
      camera.position.set(head.x - fx * BOOM * cp, head.y + BOOM_UP - sp * BOOM, head.z - fz * BOOM * cp);
      camera.lookAt(head.x + fx * 0.6, head.y + 0.1, head.z + fz * 0.6);
    }
  } else {
    hero.visible = true;
    controls.update();
  }
  cutaway();
  sim.pieces.forEach((p, i) => castle.secret(i, p.secretProgress, p.found));
  syncSecrets();
  renderer.render(scene, camera);
}

function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  if (!renderer || !w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(stage);
resize();
addEventListener('pagehide', persist);

const loop = fixedLoop({ step, render: draw });
loop.start();

// ---------- debug handle ----------
expose('__rooms', {
  sim, ui, models,
  get ghost() { return ghost; },
  three: { renderer, scene, camera, controls, world, hero },
  get castle() { return castle; },
  draw, step, pick, rotate, setTool, setMode, tapCell, tapEdge, interact: () => sim.interact(), toggleView, toggleWalls,
  animateNpcs, setTime, isNight, advanceClock, clockLengths: PHASE_SECONDS, saveNow, restart: restartCastle,
  npcJob: (i = 0) => { const actors = npcActors(); return actors[i] ? startNpcJob(actors[i], actors) : false; },
  npcStates: () => npcActors().map(({ npc, s }) => ({
    t: npc.t, cell: s.cell.slice(), fromCell: s.fromCell && s.fromCell.slice(), mode: s.mode,
    partner: s.partner && s.partner.t, meet: s.meet && s.meet.t, heldBy: s.heldBy && s.heldBy.t,
    intent: s.intent, leg: s.leg, path: s.path && s.path.map((p) => p.slice()),
    goal: s.path && s.path.length && s.path[s.path.length - 1].slice(),
    x: +s.x.toFixed(2), z: +s.z.toFixed(2), yaw: +s.yaw.toFixed(2), sit: +s.sit.toFixed(2),
    sleep: +s.sleep.toFixed(2), awayTimer: +s.awayTimer.toFixed(2), night: s.night,
    job: s.job, jobKind: s.jobKind, jobCool: +s.jobCool.toFixed(2),
    workGoal: s.workGoal && { x: +s.workGoal.x.toFixed(2), z: +s.workGoal.z.toFixed(2), key: s.workGoal.key, kind: s.workGoal.kind },
    work: s.work && { x: +s.work.x.toFixed(2), z: +s.work.z.toFixed(2), key: s.work.key, kind: s.work.kind, face: s.work.face.slice() },
    sitDir: s.sitDir && s.sitDir.slice(),
    seat: s.seat && { x: +s.seat.x.toFixed(2), z: +s.seat.z.toFixed(2), key: s.seat.key, bench: s.seat.bench },
    seatGoal: s.seatGoal && { x: +s.seatGoal.x.toFixed(2), z: +s.seatGoal.z.toFixed(2), key: s.seatGoal.key },
  })),
  secrets: () => sim.pieces.map((p, i) => ({ i, t: p.t, found: !!p.found, progress: p.secretProgress || 0 })).filter((s) => PIECES[s.t].secret),
  text: () => JSON.stringify({ mode: ui.mode, tool: ui.tool, piece: ui.piece, r: ui.r, ...JSON.parse(sim.text()) }),
});
