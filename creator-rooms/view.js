/* Creator Rooms: the screen.

   Two modes over one three.js scene. Build: an orbit camera over the baseplate, a ghost
   piece that follows the pointer, the strip of pieces, and walls cut to knee height so
   the rooms show. Walk: the figure in the first room, a camera over its shoulder (or its
   own eyes), keys or the touch stick to walk, drag to look. The rules are sim.js; this
   file draws them, turns input into sim verbs, saves, and shares the castle as a link. */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { createCastle, decodeAll, GRID, CELL, STOREY, FLOORS, UPPER, STAIR_FOOT, STAIR_TURN, STAIR_TOP } from './sim.js';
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
const LIGHT_FADE = 30;                        // seconds for the sky and lamps to cross between phases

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
let castle = null, upperCastle = null, builtVersion = -1;
const hero = models.figure();
world.add(hero);

// A small pool of warm lights follows the nearest standing torches at night in walk mode.
// Keeping the pool fixed avoids rebuilding shaders every time the castle changes; the
// cutaway decides which walls are still up, so a cut-down torch does not light the room.
const TORCH_LIGHTS = 4;
const torchLights = Array.from({ length: TORCH_LIGHTS }, () => {
  const light = new THREE.PointLight('#ffb55e', 0, 8.5, 2);
  light.castShadow = false;
  light.visible = false;
  world.add(light);
  return light;
});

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
  floor: 0,                      // build mode: 0 ground, 1 second storey, 2 third storey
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
      cell: [n.x, n.z], floor: n.y || 0, liftFrom: (n.y || 0) * UPPER, liftTo: (n.y || 0) * UPPER,
      yaw: -(n.r & 3) * Math.PI / 2,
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
  if (!castle || !castle.groups) return [];
  return castle.groups.flatMap((group) => group.children
    .filter((o) => o.userData && o.userData.npc)
    .map((obj) => ({ obj, npc: obj.userData.npc, s: npcState(obj.userData.npc) })));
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
  const floor = Math.max(0, Math.min(FLOORS - 1, s.floor || 0));
  const want = castle && castle.groups ? castle.groups[floor] : null;
  if (want && a.obj.parent !== want) want.add(a.obj);   // a climber changes storey with the flight
  const base = (a.obj.parent && a.obj.parent.position.y) || 0;
  let lift = floor * UPPER;
  if (s.mode === 'walk' && s.liftFrom != null)
    lift = s.liftFrom + (s.liftTo - s.liftFrom) * Math.max(0, Math.min(1, s.travel / (s.duration || 1)));
  a.obj.position.set(s.x, models.FLOOR_T + lift - base, s.z);
  a.obj.rotation.y = s.yaw;
  a.obj.visible = s.mode !== 'away';                 // gone home for the night
  const swing = s.mode === 'walk' ? Math.sin(s.time * 9) * 0.55 : 0;
  const bob = s.mode === 'walk' ? Math.abs(Math.sin(s.time * 9)) * 0.035
    : Math.sin(s.time * 2) * 0.012 + s.sleep * Math.sin(s.time * 1.3) * 0.008;
  const chatting = s.mode === 'talk';
  const job = s.mode === 'work' || (s.mode === 'sit' && s.job) ? s.job : null;
  u.body.position.set(0, -0.22 * s.sit - 0.14 * s.sleep + bob, 0.03 * s.sit);
  u.body.rotation.set(-1.15 * s.sleep, 0, 0);   // sleepers recline; a bed also lowers the hips
  if (u.head) u.head.rotation.set(0.15 * s.sleep, 0, chatting ? Math.sin(s.time * 6) * 0.1 : 0);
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

// A cell-to-cell graph across every floor: inside one room, through an Arch (or an open
// secret door), and up or down a stair through the landing it lends to the floor above.
function npcNeighbours(floor, x, z) {
  const L = sim.layout(floor), out = [];
  if (!L || L.owner[z * GRID + x] < 0) return out;
  for (const [dx, dz] of DIRS) {
    const nx = x + dx, nz = z + dz;
    if (!inGrid(nx, nz) || L.owner[nz * GRID + nx] < 0) continue;
    const k = sim.between(x, z, nx, nz, floor);
    if (k === 'open' || k === 'door') out.push([floor, nx, nz]);
  }
  const wx = (x + 0.5) * CELL, wz = (z + 0.5) * CELL;
  if (floor + 1 < FLOORS && sim.stairsAt(wx, wz, floor) >= 0) out.push([floor + 1, x, z]);
  // A cell holding both a new stair and the landing below it offers both flights. One
  // leads up to the next storey, the other down to the floor the landing was lent from.
  if (floor > 0 && (sim.landingStair(wx, wz, floor) >= 0 ||
      (L.landings.has(z * GRID + x) && sim.stairsAt(wx, wz, floor - 1) >= 0)))
    out.push([floor - 1, x, z]);
  return out;
}
const inGrid = (x, z) => x >= 0 && z >= 0 && x < GRID && z < GRID;
// The nodes a person can actually walk through to reach another cell. A route is found
// before anyone sets off, so a chair, a chat or a bed on another floor is still reachable.
function npcCells(from, to) {
  const [ff, fx, fz] = from, [tf, tx, tz] = to;
  const key = ([f, x, z]) => `${f}:${x},${z}`;
  if (ff < 0 || ff >= FLOORS || tf < 0 || tf >= FLOORS ||
      !inGrid(fx, fz) || !inGrid(tx, tz) || !sim.layout(ff) || !sim.layout(tf)) return null;
  if (ff === tf && fx === tx && fz === tz) return [[ff, fx, fz]];
  const prev = new Map([[key(from), -1]]), queue = [from];
  while (queue.length) {
    const node = queue.shift();
    for (const next of npcNeighbours(...node)) {
      const k = key(next);
      if (prev.has(k)) continue;
      prev.set(k, key(node));
      if (k === key(to)) {
        const path = [];
        for (let at = k; at !== -1; at = prev.get(at)) {
          const [f, x, z] = at.split(/[:,]/).map(Number);
          path.push([f, x, z]);
        }
        return path.reverse();
      }
      queue.push(next);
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
// A route is a list of floor-tagged cell centres, preceded by the current cell's centre if
// the person is sitting or standing off-centre, and followed by an approach point if given.
function npcWaypoints(s, cells, last) {
  const pts = [], start = cells[0], centre = [(start[1] + 0.5) * CELL, (start[2] + 0.5) * CELL];
  if (Math.hypot(s.x - centre[0], s.z - centre[1]) > 0.05)
    pts.push({ x: centre[0], z: centre[1], floor: start[0] });
  for (let i = 1; i < cells.length; i++) {
    const [floor, x, z] = cells[i], [lastFloor, lx, lz] = cells[i - 1];
    // Through a doorway, aim at the opening itself: a stair Arch is not in the wall's middle.
    if (floor === lastFloor && Math.abs(x - lx) + Math.abs(z - lz) === 1) {
      const [cx, cz] = sim.crossingAt(lx, lz, x, z, floor);
      pts.push({ x: cx, z: cz, floor });
    }
    pts.push({ x: (x + 0.5) * CELL, z: (z + 0.5) * CELL, floor, climb: floor !== lastFloor });
  }
  if (last) {
    const goal = cells[cells.length - 1], p = npcPointInCell(last[0], last[1], goal[1], goal[2]);
    pts.push({ x: p[0], z: p[1], floor: goal[0] });
  }
  return pts;
}
function beginNpcRoute(a, cells, last, intent, extra = {}) {
  const path = npcWaypoints(a.s, cells, last);
  if (!path.length) return false;
  const goal = cells[cells.length - 1], startFloor = cells[0][0];
  Object.assign(a.s, {
    mode: 'walk', fromCell: a.s.cell.slice(), cell: [goal[1], goal[2]],
    floor: startFloor, path, leg: 0, intent, seat: null, seatGoal: null, meet: null, sitDir: null,
    work: null, workGoal: null, job: null, liftFrom: startFloor * UPPER, liftTo: startFloor * UPPER,
    ...extra,
  });
  beginNpcLeg(a.s, path[0]);
  faceNpc(a.s, path[0].x - a.s.x, path[0].z - a.s.z, 1);
  return true;
}
// The chairs in the room the person is standing in. A bench or chair can only hold one
// person at a time, and every seat belongs to a single piece, so reaching one never needs a
// doorway.
function npcSeats(a, actors) {
  const floor = a.s.floor, [x, z] = a.s.cell, L = sim.layout(floor);
  const owner = L.owner[z * GRID + x];
  const p = owner >= 0 ? sim.pieces[owner] : null;
  if (!p || (p.y || 0) !== floor || PIECES[p.t].edge) return [];
  return seats(p.t, p.x, p.z, p.r, CELL, L).map((seat) => ({ ...seat, floor })).filter((seat) => {
    const [sx, sz] = sim.cellOf(seat.x, seat.z);
    return L.owner[sz * GRID + sx] === owner &&
      !actors.some((o) => o !== a && (o.s.seat || o.s.seatGoal) &&
        (o.s.seat || o.s.seatGoal).key === seat.key);
  });
}
// A person leaving a chair must first step back to the middle of their own cell; a straight
// diagonal from a seat to a neighbouring room would cut the corner of a wall.
function beginNpcLeg(s, to) {
  const fromFloor = s.floor, toFloor = to.floor == null ? fromFloor : to.floor;
  s.from = [s.x, s.z]; s.to = [to.x, to.z]; s.travel = 0;
  s.liftFrom = fromFloor * UPPER; s.liftTo = toFloor * UPPER;
  s.floor = toFloor;
  // A floor change is the stair flight, so it takes longer than the short hop across a cell.
  s.duration = fromFloor === toFloor
    ? Math.max(0.15, Math.hypot(to.x - s.x, to.z - s.z) / NPC_SPEED)
    : 2.6 + Math.abs(toFloor - fromFloor) * 0.6;
}
function startNpcWalk(a, actors) {
  const [cx, cz] = sim.cellOf(a.s.x, a.s.z), floor = a.s.floor;
  const options = npcNeighbours(floor, cx, cz).filter(([f, x, z]) => f === floor &&
    !actors.some((o) => o !== a && o.s.floor === f && o.s.cell[0] === x && o.s.cell[1] === z));
  if (!options.length) { a.s.timer = 1 + Math.random(); return false; }
  const [, x, z] = options[Math.floor(Math.random() * options.length)];
  return beginNpcRoute(a, [[floor, cx, cz], [floor, x, z]], null, 'wander');
}
// Walk to the cell with the free chair, then to the spot beside it; only then sit down.
function startNpcSit(a, actors, job = null) {
  const [cx, cz] = sim.cellOf(a.s.x, a.s.z), options = npcSeats(a, actors);
  if (!options.length) return false;
  const seat = options[Math.floor(Math.random() * options.length)];
  const [sx, sz] = sim.cellOf(seat.x, seat.z);
  const cells = npcCells([a.s.floor, cx, cz], [seat.floor, sx, sz]);
  if (!cells) return false;
  const beside = [seat.x + seat.face[0] * 0.45, seat.z + seat.face[1] * 0.45];
  if (!beginNpcRoute(a, cells, beside, 'sit', { seatGoal: seat, job })) { beginNpcSeat(a, seat, job); return true; }
  return true;
}
function beginNpcSeat(a, seat, job = null) {
  Object.assign(a.s, { mode: 'sit', timer: 4 + Math.random() * 3, seat,
    cell: sim.cellOf(seat.x, seat.z), floor: seat.floor,
    liftFrom: seat.floor * UPPER, liftTo: seat.floor * UPPER,
    sitDir: seat.face, seatGoal: null, intent: null, job, jobKind: job });
  faceNpc(a.s, seat.face[0], seat.face[1], 1);
}
// Work spots anywhere on the plate this role can walk to. A chef needs a kitchen, a royal
// a throne and a merchant a hall; the guard and villager can make do with any room.
function findNpcWork(kind, actors, a) {
  const from = [a.s.floor, ...sim.cellOf(a.s.x, a.s.z)], out = [];
  sim.pieces.forEach((p) => {
    const floor = p.y || 0;
    if (PIECES[p.t].edge || !sim.layout(floor)) return;
    for (const raw of workspots(p.t, p.x, p.z, p.r, CELL, sim.layout(floor))) {
      if (raw.kind !== kind) continue;
      const spot = { ...raw, floor };
      if (actors.some((o) => o !== a && (o.s.workGoal || o.s.work) &&
          (o.s.workGoal || o.s.work).key === spot.key)) continue;
      const [sx, sz] = sim.cellOf(spot.x, spot.z), cells = npcCells(from, [floor, sx, sz]);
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
  const floor = spot.floor == null ? a.s.floor : spot.floor;
  Object.assign(a.s, {
    mode: spot.sit ? 'sit' : 'work', job: spot.kind, jobKind: spot.kind,
    timer: 6 + Math.random() * 4, work: spot,
    seat: spot.sit ? spot : null, sitDir: spot.sit ? spot.face : null,
    cell: sim.cellOf(spot.x, spot.z), floor,
    liftFrom: floor * UPPER, liftTo: floor * UPPER,
    workGoal: null, seatGoal: null, intent: null,
    jobCool: 10 + Math.random() * 8,
  });
  faceNpc(a.s, spot.face[0], spot.face[1], 1);
}
// One person sets off to stand beside the other; the other stays put until the chat starts.
function startNpcApproach(a, b) {
  const [ax, az] = sim.cellOf(a.s.x, a.s.z), [bx, bz] = sim.cellOf(b.s.x, b.s.z);
  const cells = npcCells([a.s.floor, ax, az], [b.s.floor, bx, bz]);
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
  const from = [a.s.floor, ...sim.cellOf(a.s.x, a.s.z)];
  const doors = outsideDoors().filter((d) => npcCells(from, [0, d.x, d.z]));
  if (!doors.length) return false;
  const exit = doors[Math.floor(Math.random() * doors.length)];
  return beginNpcRoute(a, npcCells(from, [0, exit.x, exit.z]), null, 'leave', { exit });
}
function beginNpcSleep(a, seat) {
  const floor = seat && seat.floor != null ? seat.floor : a.s.floor;
  Object.assign(a.s, {
    mode: 'sleep', timer: 0, seat: seat || null, sitDir: seat ? seat.face : null,
    cell: seat ? sim.cellOf(seat.x, seat.z) : a.s.cell.slice(), floor,
    liftFrom: floor * UPPER, liftTo: floor * UPPER,
    seatGoal: null, intent: null, sleep: 0, work: null, workGoal: null, job: null, jobKind: null,
  });
  if (seat) faceNpc(a.s, seat.face[0], seat.face[1], 1);
}
// The nearest free bed the person can actually reach, even through Arches into another
// room. Sitting down for the night must not need a bed in the very cell they happen to be in.
function findNpcBed(a, actors, from) {
  const options = [];
  sim.pieces.forEach((p) => {
    const floor = p.y || 0;
    if (PIECES[p.t].edge || !sim.layout(floor)) return;
    seats(p.t, p.x, p.z, p.r, CELL, sim.layout(floor)).forEach((raw) => {
      if (raw.kind !== 'bed') return;
      const seat = { ...raw, floor };
      if (actors.some((o) => o !== a && (o.s.seat || o.s.seatGoal) &&
          (o.s.seat || o.s.seatGoal).key === seat.key)) return;
      const [sx, sz] = sim.cellOf(seat.x, seat.z), cells = npcCells(from, [floor, sx, sz]);
      if (cells) options.push({ seat, cells });
    });
  });
  options.sort((x, y) => x.cells.length - y.cells.length);
  return options[0] || null;
}
function startNpcSleep(a, actors) {
  const from = [a.s.floor, ...sim.cellOf(a.s.x, a.s.z)], bed = findNpcBed(a, actors, from);
  if (bed) {
    const { seat, cells } = bed;
    const beside = [seat.x + seat.face[0] * 0.45, seat.z + seat.face[1] * 0.45];
    if (beginNpcRoute(a, cells, beside, 'sleep', { seatGoal: seat })) return true;
  }
  beginNpcSleep(a, null);                    // no free bed within reach: curl up where they stand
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
  a.s.floor = a.s.liftFrom = a.s.liftTo = 0;    // they come back in through a ground-floor Arch
  faceNpc(a.s, inside[0] - out[0], inside[1] - out[1], 1);
  Object.assign(a.s, {
    mode: 'walk', path: [{ x: inside[0], z: inside[1], floor: 0 }], leg: 0, intent: 'returnEntry', exit,
    fromCell: null, seat: null, seatGoal: null, sitDir: null, sleep: 0,
    work: null, workGoal: null, job: null, jobKind: null,
  });
  beginNpcLeg(a.s, inside);
}
function syncNpcNight(a, actors) {
  const s = a.s, night = isNight(), was = s.night;
  if (was !== night) {
    s.night = night;
    if (night) {
      if (s.intent === 'returnEntry') return;   // let them get back in first; they then sleep
      if (goesHome(a.npc) && startNpcLeave(a)) return;
      // A villager with no outside Arch cannot leave, and a guard on duty beds down inside.
      startNpcSleep(a, actors);
    } else if (was === true) {
      // Only a real sunrise wakes anyone. The first sync in daytime just records the flag;
      // waking then would throw away a job someone was sent to do on the very first frame.
      if (s.mode === 'away' || s.intent === 'leave' || s.intent === 'leaveExit') startNpcReturn(a);
      else wakeNpc(a);
    }
    return;
  }
  // Once night has fallen nobody wanders, chats or works while waiting for morning. Leave
  // only the trips already under way alone: going out, coming back, or walking to a bed.
  const travelling = s.intent === 'leave' || s.intent === 'leaveExit' ||
    s.intent === 'returnEntry' || s.intent === 'sleep';
  if (night && !travelling && s.mode !== 'sleep' && s.mode !== 'away') startNpcSleep(a, actors);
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
        const [ox, oz] = outsidePoint(exit), out = { x: ox, z: oz, floor: 0 };
        Object.assign(s, { mode: 'walk', path: [out], leg: 0, intent: 'leaveExit', exit });
        beginNpcLeg(s, out);
      } else if (intent === 'leaveExit') {
        s.mode = 'away'; s.awayTimer = 14 + Math.random() * 12; a.obj.visible = false;
      } else if (intent === 'returnEntry') {
        s.exit = null;
        if (isNight()) startNpcSleep(a, actors);  // came back before morning: stay for the night
        else {
          const home = [a.npc.y || 0, a.npc.x, a.npc.z];
          const cells = npcCells([s.floor, s.cell[0], s.cell[1]], home);
          if (cells && (home[2] !== s.cell[1] || home[1] !== s.cell[0] || home[0] !== s.floor))
            beginNpcRoute(a, cells, null, 'wander');
        }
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
      const from = [s.floor, ...sim.cellOf(s.x, s.z)];
      const other = actors.find((o) => o !== a && !o.s.partner && !o.s.heldBy &&
        (o.s.mode === 'idle' || o.s.mode === 'sit') &&
        s.talkCool <= 0 && o.s.talkCool <= 0 &&
        npcCells(from, [o.s.floor, ...sim.cellOf(o.s.x, o.s.z)]));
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
  else if (name === 'stairs') { sfx('step'); toast(data.up ? 'You climb up' : 'You climb down'); persist(); syncStairs(); }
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

// Stairs are the way up. The floor buttons are part of the build toolbar: they tilt the
// tabletop view to the upper storey and back, and new rooms are placed on whichever storey
// is in view. A room only fits upstairs when there is a room below it. In walk mode the
// figure simply walks up the treads and on through the upstairs doorways.
// A floor exists if it has a room of its own, or if a stair below lends it a landing.
function hasFloor(floor) {
  if (!Number.isInteger(floor) || floor < 0 || floor >= FLOORS) return false;
  return sim.pieces.some((p) => (p.y || 0) === floor ||
    (floor > 0 && !!PIECES[p.t].stairs && (p.y || 0) === floor - 1));
}
function highestFloor() {
  for (let f = FLOORS - 1; f >= 0; f--) if (hasFloor(f)) return f;
  return 0;
}
function dropFloorView() {
  if (!ui.floor) return;
  camera.position.y -= ui.floor * UPPER;
  controls.target.y -= ui.floor * UPPER;
  ui.floor = 0;
}
function syncStairs() {
  const up = $('btn-up'), down = $('btn-down');
  const build = ui.mode === 'build';
  if (build && ui.floor > highestFloor()) dropFloorView();   // nothing left up there
  up.hidden = down.hidden = !build;
  up.disabled = !hasFloor(ui.floor + 1);
  down.disabled = ui.floor === 0;
  up.title = up.disabled ? 'Place a stair, then build above it (PageUp)'
    : `Build on storey ${ui.floor + 2} (PageUp)`;
  down.title = down.disabled ? 'Building on the ground floor'
    : `Build on storey ${ui.floor} (PageDown)`;
}
function climb(dir) {
  if (ui.mode !== 'build') return;
  const to = ui.floor + dir;
  if (to < 0 || to >= FLOORS || !hasFloor(to)) {
    toast(dir > 0 ? 'Place a stair first' : 'Already on the ground floor');
    return;
  }
  camera.position.y += (to - ui.floor) * UPPER;
  controls.target.y += (to - ui.floor) * UPPER;
  ui.floor = to;
  sfx('step');
  syncStairs();
}

// ---------- time of day ----------
// Five minutes of day, three of night, over and over. The button (or T) skips straight to
// the other phase and restarts its clock; the loop does the same thing on its own. The clock
// flips at once, but the sky, lamps and torches cross over over LIGHT_FADE seconds.
const DAY_LIGHT = {
  sky: new THREE.Color(models.PAL.sky), hemi: new THREE.Color('#f4f8ff'),
  ground: new THREE.Color('#8a9a70'), sun: new THREE.Color('#fff4e0'),
  hemiPower: 1.6, sunPower: 2.4,
};
const NIGHT_LIGHT = {
  sky: new THREE.Color('#1d2740'), hemi: new THREE.Color('#8498c8'),
  ground: new THREE.Color('#2c3a52'), sun: new THREE.Color('#aebfff'),
  hemiPower: 0.65, sunPower: 0.7,
};
let shade = firstClock.t === 'night' ? 1 : 0;   // visual nightness, 0 day through 1 night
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
function applyLight() {
  const k = shade * shade * (3 - 2 * shade);  // ease in and out, rather than a linear ramp
  scene.background.copy(DAY_LIGHT.sky).lerp(NIGHT_LIGHT.sky, k);
  scene.fog.color.copy(scene.background);
  hemi.color.copy(DAY_LIGHT.hemi).lerp(NIGHT_LIGHT.hemi, k);
  hemi.groundColor.copy(DAY_LIGHT.ground).lerp(NIGHT_LIGHT.ground, k);
  hemi.intensity = DAY_LIGHT.hemiPower + (NIGHT_LIGHT.hemiPower - DAY_LIGHT.hemiPower) * k;
  sun.color.copy(DAY_LIGHT.sun).lerp(NIGHT_LIGHT.sun, k);
  sun.intensity = DAY_LIGHT.sunPower + (NIGHT_LIGHT.sunPower - DAY_LIGHT.sunPower) * k;
}
function advanceLight(dt) {
  if (!(dt > 0)) return;
  const target = isNight() ? 1 : 0, gap = target - shade, step = dt / LIGHT_FADE;
  // Snap to the phase we are actually in, not to the sign of the gap: at a settled night
  // the gap is zero, and using the sign there blinked straight back to day every frame.
  shade = Math.abs(gap) <= step ? target : shade + Math.sign(gap) * step;
  applyLight();
}
function syncTime() {
  const night = isNight();
  applyLight();
  const btn = $('btn-time');
  btn.setAttribute('aria-pressed', String(night));
  btn.title = night ? 'Bring back the day (T)' : 'Let night fall (T)';
  $('time-state').textContent = night ? 'Night' : 'Day';
  syncLights();
}

// Warm pool around the closest torches that are still attached to standing walls. Daylight
// and build mode leave it dark; as dusk deepens the pool fades in with the rest of the light,
// and a gentle two-frequency flicker reads as flame.
function syncLights(now = performance.now()) {
  for (const light of torchLights) {
    light.intensity = 0;
    light.visible = false;
    light.userData.edge = null;
  }
  if (!castle || shade <= 0 || ui.mode !== 'walk') return;
  const P = sim.player;
  const nearest = [...castle.torches.values()]
    .filter((t) => !cutEdges.has(t.id) && Math.abs(t.y - P.level * UPPER) < 0.01)
    .map((t) => ({ t, d: Math.hypot(t.x - P.x, t.z - P.z) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, torchLights.length);
  nearest.forEach(({ t }, i) => {
    const light = torchLights[i], phase = now * 0.004 + i * 1.7;
    light.position.set(t.x + (t.axis === 'v' ? t.sign * 0.6 : 0), t.y + 2.05,
      t.z + (t.axis === 'h' ? t.sign * 0.6 : 0));
    light.intensity = 1.5 * shade * (0.88 + 0.12 * Math.sin(phase) + 0.04 * Math.sin(phase * 2.3));
    light.visible = true;
    light.userData.edge = t.id;
    light.userData.torch = t;
  });
}

// ---------- the castle meshes ----------
const PREFIX = Array.from({ length: FLOORS }, (_, f) => f === 0 ? '' : f === 1 ? 'u' : 'f' + f);
function rebuild() {
  if (builtVersion === sim.S.version && castle) return;
  if (castle) {
    castle.groups.forEach((g) => world.remove(g));
    castle.dispose();
  }
  upperCastle = null;
  const groups = [], parts = [], byFloor = [], torches = new Map();
  for (let f = 0; f < FLOORS; f++) {
    // The sim turns a stair away from any Arch on its walls; draw that same turn. Cloning
    // only stairs keeps the save's authored turn intact while the meshes follow the walls.
    const local = sim.pieces.filter((p) => (p.y || 0) === f)
      .map((p) => PIECES[p.t].stairs ? { ...p, r: sim.pieceTurn(p) } : p);
    const people = sim.npcs.filter((n) => (n.y || 0) === f);
    const part = models.buildCastle(sim.layout(f), local, people, f, PREFIX[f]);
    part.group.position.y = f * UPPER;
    world.add(part.group);
    groups.push(part.group);
    parts.push(part);
    byFloor.push(local);
    part.torches.forEach((t, id) => torches.set(id, t));
  }
  upperCastle = parts[1] || null;        // the debug handle for the old two-storey tests
  // One handle for every storey: cutaway ids carry the floor's prefix, and secrets are
  // addressed by their index in the save, not by their index within a floor.
  const findPart = (id) => {
    const pre = PREFIX.filter(Boolean).sort((a, b) => b.length - a.length)
      .find((p) => id.startsWith(p)) || '';
    return parts[PREFIX.indexOf(pre)] || parts[0];
  };
  castle = {
    group: groups[0], groups, parts,
    edgeId: (e, floor = 0) => PREFIX[floor] + e.axis + e.gx + ',' + e.gz,
    cut: (id, on) => findPart(id).cut(id, on),
    settlePosts: () => parts.forEach((p) => p.settlePosts()),
    secret: (i, progress, found) => {
      const p = sim.pieces[i], f = p ? (p.y || 0) : 0;
      if (parts[f]) parts[f].secret(byFloor[f].indexOf(p), progress, found);
    },
    torches,
    dispose: () => parts.forEach((p) => p.dispose()),
  };
  syncNpcActors();                       // keep walks and conversations through a rebuild
  builtVersion = sim.S.version;
  cutKey = '';
  $('btn-undo').disabled = !sim.canUndo();
}

// In build mode the storey being worked on is in view with the solid storeys beneath it as
// context; storeys above stay out of sight. In walk mode every storey up to the one the
// figure is on is shown, and the next one appears halfway up its stair.
function stairReveal() {
  const P = sim.player, p = { x: P.x, z: P.z };
  for (let f = 0; f < FLOORS - 1; f++) {
    if (sim.stairsAt(p.x, p.z, f) >= 0 && sim.stairRise(p.x, p.z, f) >= STOREY / 2 - 0.001)
      return f + 1;
  }
  return 0;
}
function syncUpperVisibility() {
  if (!castle) return;
  const top = sim.player.level + (stairReveal() ? 1 : 0);
  castle.groups.forEach((g, f) => {
    g.visible = ui.mode === 'build' ? f <= ui.floor : f === 0 || f <= top;
  });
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

// Which walls are down. Build mode: the working storey is cut like a dolls' house except
// for outside walls at the back; storeys below it stay in place with full walls. Walk mode:
// walls between the camera and the figure come down on its storey, while lower storeys stay
// whole, so it is never hidden. First person: none.
let cutKey = '', cutEdges = new Set();
const segHit = (ax, az, bx, bz, cx, cz, dx, dz) => {
  const d = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx);
  if (Math.abs(d) < 1e-9) return false;
  const t = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / d, u = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / d;
  return t >= 0 && t <= 1 && u >= -0.05 && u <= 1.05;
};
function cutaway() {
  const layers = Array.from({ length: FLOORS }, (_, floor) => [sim.layout(floor), floor]);
  const camX = camera.position.x + HALF, camZ = camera.position.z + HALF;
  const look = new THREE.Vector3();
  if (ui.mode === 'build') { camera.getWorldDirection(look); look.y = 0; look.normalize(); }
  const cut = [];
  let key = '';
  cutEdges = new Set();
  for (const [L, floor] of layers) {
    const down = [];
    for (const e of L.edges) {
      if (e.virtual) { down.push(false); continue; }
      if (ui.mode === 'build') {
        // walls around an undiscovered hidden cell stay full height, in any mode
        const sealed = e.hidden >= 0 && !sim.pieces[e.hidden].found;
        let up = ui.walls === 'full' || sealed || floor < ui.floor;
        if (!up && e.out) {
          const ox = e.axis === 'v' ? e.out : 0, oz = e.axis === 'h' ? e.out : 0;
          up = (ox * look.x + oz * look.z) > 0.25;
        }
        down.push(!up);
      } else {
        const P = sim.player;
        if (ui.view === 'first' || floor < sim.player.level ||
            (e.hidden >= 0 && !sim.pieces[e.hidden].found)) { down.push(false); continue; }
        const ax = e.gx * CELL, az = e.gz * CELL, bx = e.axis === 'v' ? ax : ax + CELL, bz = e.axis === 'v' ? az + CELL : az;
        // the line from the camera to the figure, and a little past the camera
        const sx = camX + (camX - P.x) * 0.15, sz = camZ + (camZ - P.z) * 0.15;
        down.push(segHit(ax, az, bx, bz, sx, sz, P.x, P.z));
      }
    }
    L.edges.forEach((e, i) => { if (down[i]) cutEdges.add(castle.edgeId(e, floor)); });
    cut.push(down);
    key += down.map((d) => (d ? 1 : 0)).join('') + '|';
  }
  if (key === cutKey) { syncLights(); return; }
  cutKey = key;
  layers.forEach(([L, floor], li) => L.edges.forEach((e, i) => {
    if (!e.virtual) castle.cut(castle.edgeId(e, floor), cut[li][i]);
  }));
  castle.settlePosts();
  syncLights();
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
  if (t === 'library') return `<rect x="${x - 6}" y="${y - 4}" width="12" height="8" fill="#7c3f2b"/>` +
    [-4, -1, 2].map((dy) => `<path d="M${x - 5} ${y + dy}h10" stroke="#e8e1ce" stroke-width="0.8"/>`).join('') +
    `<rect x="${x - 4}" y="${y - 3}" width="1.5" height="2" fill="#b4372f"/>` +
    `<rect x="${x + 1}" y="${y + 1}" width="1.5" height="2" fill="#4fa8c7"/>`;
  if (t === 'armoury') return `<path d="M${x} ${y - 5}L${x + 4} ${y - 3}v4l-4 4-4-4v-4Z" fill="#3a3d42"/>` +
    `<path d="M${x - 6} ${y + 4}l4-8M${x + 6} ${y + 4}l-4-8" stroke="#7c3f2b" stroke-width="1.4" stroke-linecap="round"/>`;
  if (t === 'stairs') return `<path d="M${x - 5} ${y + 5}h3v-3h3v-3h3v-3h3" fill="none" stroke="#7c3f2b" stroke-width="1.8"/>`;
  return '';
}
function icon(t) {
  if (PIECES[t].edge) {
    const s = 28, y = s / 2;
    let svg = `<svg viewBox="-4 -4 ${s + 8} ${s + 8}" aria-hidden="true">`;
    svg += `<rect x="1" y="1" width="${s - 2}" height="${s - 2}" fill="#d8bd84"/>`;
    svg += `<path d="M1 ${y}H${y - 5}M${y + 5} ${y}H${s - 1}" stroke="#5d636a" stroke-width="4"/>`;
    if (PIECES[t].secret) svg += `<circle cx="${y + 7}" cy="${y + 7}" r="3" fill="#7c3f2b"/>`;
    if (PIECES[t].window) svg += `<rect x="${y - 4}" y="${y - 4}" width="8" height="8" rx="1" fill="#7fb7d9" stroke="#5d636a" stroke-width="1.2"/>` +
      `<path d="M${y} ${y - 4}v8M${y - 4} ${y}h8" stroke="#e8e1ce" stroke-width="0.9"/>`;
    if (PIECES[t].torch) svg += `<rect x="${y - 1.4}" y="${y - 1}" width="2.8" height="6" rx="1" fill="#7c3f2b"/>` +
      `<path d="M${y} ${y - 8}Q${y + 4} ${y - 4} ${y} ${y - 1}Q${y - 4} ${y - 4} ${y} ${y - 8}Z" fill="#ffc24a"/>`;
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
  const edge = ui.edge && (placingEdge || (ui.tool === 'delete' && sim.edgeAt(ui.edge.axis, ui.edge.gx, ui.edge.gz, ui.floor) >= 0)) ? ui.edge : null;
  const h = ui.hover;
  // Arch and Hidden door show only on the nearest wall under the pointer; a cell hover
  // must never leave their ghost floating in the middle of a room.
  ghost.visible = ui.tool === 'place' && (placingEdge ? !!edge : !!h);
  marker.visible = false;
  marker.material.color.set(models.PAL.ghostDel);
  if (ui.tool === 'npc') {
    if (!h) return;
    marker.scale.set(CELL * 0.72, 2.1, CELL * 0.72);
    marker.position.set((h.x + 0.5) * CELL, ui.floor * UPPER + 1.05, (h.z + 0.5) * CELL);
    marker.material.color.set(sim.fitsNpc(ui.npc, h.x, h.z, ui.floor).ok ? NPCS[ui.npc].tunic : models.PAL.ghostBad);
    marker.visible = true;
    return;
  }
  if (ui.tool === 'place') {
    if (!ghost.visible) return;
    if (edge) {
      ghost.position.set(edge.gx * CELL, ui.floor * UPPER, edge.gz * CELL);
      ghost.rotation.y = 0;
      const f = sim.fits(ui.piece, edge.gx, edge.gz, edge.r, ui.floor);
      models.tintGhost(ghost, !f.ok ? models.PAL.ghostBad : models.PAL.ghostOk);
    } else {
      ghost.position.set((h.x + 0.5) * CELL, ui.floor * UPPER, (h.z + 0.5) * CELL);
      ghost.rotation.y = -ui.r * Math.PI / 2;
      const f = sim.fits(ui.piece, h.x, h.z, ui.r, ui.floor);
      models.tintGhost(ghost, !f.ok ? models.PAL.ghostBad : f.joins ? models.PAL.ghostOk : models.PAL.ghostLoose);
    }
    return;
  }
  if (edge) {
    marker.scale.set(edge.axis === 'v' ? 1 : CELL + 0.3, 3.4, edge.axis === 'v' ? CELL + 0.3 : 1);
    marker.position.set(edge.gx * CELL + (edge.axis === 'h' ? CELL / 2 : 0), ui.floor * UPPER + 1.7,
      edge.gz * CELL + (edge.axis === 'v' ? CELL / 2 : 0));
    marker.visible = true;
    return;
  }
  if (!h) return;
  const i = sim.pieceAt(h.x, h.z, ui.floor);
  if (i < 0 || (sim.pieces[i].y || 0) !== ui.floor) return;  // a landing is not a room to take
  const cells = footprint(sim.pieces[i].t, sim.pieces[i].x, sim.pieces[i].z, sim.pieceTurn(sim.pieces[i]));
  const xs = cells.map((c) => c.x), zs = cells.map((c) => c.z);
  const x0 = Math.min(...xs), x1 = Math.max(...xs) + 1, z0 = Math.min(...zs), z1 = Math.max(...zs) + 1;
  marker.scale.set((x1 - x0) * CELL + 0.3, 3.4, (z1 - z0) * CELL + 0.3);
  marker.position.set((x0 + x1) / 2 * CELL, ui.floor * UPPER + 1.7, (z0 + z1) / 2 * CELL);
  marker.visible = true;
}

// What a tap on a cell does. A mouse places (or removes) at once, since the ghost has been
// following it; a finger or pen first shows the ghost there, and a second tap places it.
function tapCell(x, z, direct = !touchy()) {
  const same = ui.hover && ui.hover.x === x && ui.hover.z === z;
  ui.hover = { x, z };
  if (direct || same) {
    if (ui.tool === 'npc') sim.placeNpc(ui.npc, x, z, ui.r, ui.floor);
    else if (ui.tool === 'place') sim.place(ui.piece, x, z, ui.r, ui.floor);
    else if (sim.npcAt(x, z, ui.floor) >= 0) sim.removeNpc(x, z, ui.floor);
    else sim.removeAt(x, z, ui.floor);
    syncStrip();
  }
  placeGhost();
}

// An edge tap works the same way: a mouse places at once, a finger confirms a second tap.
function tapEdge(axis, gx, gz, r, direct = !touchy()) {
  const same = ui.edge && ui.edge.axis === axis && ui.edge.gx === gx && ui.edge.gz === gz && ui.edge.r === r;
  ui.edge = { axis, gx, gz, r };
  if (direct || same) {
    if (ui.tool === 'place') sim.place(ui.piece, gx, gz, r, ui.floor);
    else sim.removeEdge(axis, gx, gz, ui.floor);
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
  ground.constant = -ui.floor * UPPER;   // aim at the storey being built on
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
  for (const ed of sim.layout(ui.floor).edges) {
    if (ed.virtual) continue;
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
    if (sim.fits(ui.piece, gx, gz, r, ui.floor).ok) return { axis, gx, gz, r };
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
  if (ed && (placingEdge || (ui.tool === 'delete' && sim.edgeAt(ed.axis, ed.gx, ed.gz, ui.floor) >= 0))) {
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
  if (k === 'pageup' || k === 'pagedown') {
    if (ui.mode === 'build') climb(k === 'pageup' ? 1 : -1);
    else if (k === 'pageup') sim.goUp(); else sim.goDown();
    e.preventDefault(); return;
  }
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
  syncStairs();
  syncLights();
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
$('btn-up').addEventListener('click', () => climb(1));
$('btn-down').addEventListener('click', () => climb(-1));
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
  dropFloorView();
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
  advanceLight(dt);                    // cross-fade the sky, lamps and torchlight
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
  const onStair = sim.stairsAt(P.x, P.z, P.level) >= 0 ? sim.stairRise(P.x, P.z, P.level) : 0;
  const lift = P.level * UPPER + onStair;
  hero.position.set(P.x, models.FLOOR_T + lift, P.z);
  hero.rotation.y = -P.yaw;
  const swing = Math.sin(P.walked * 2.4) * 0.6 * gait;
  hero.userData.legs[0].rotation.x = swing; hero.userData.legs[1].rotation.x = -swing;
  hero.userData.arms[0].rotation.x = -swing * 0.8; hero.userData.arms[1].rotation.x = swing * 0.8;
  if (ui.mode === 'walk') {
    const head = new THREE.Vector3(P.x - HALF, EYE + lift, P.z - HALF);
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
  syncUpperVisibility();
  cutaway();
  sim.pieces.forEach((p, i) => castle.secret(i, p.secretProgress, p.found));
  syncSecrets();
  syncStairs();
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
  stair: { foot: STAIR_FOOT, turn: STAIR_TURN, top: STAIR_TOP, upper: UPPER, floors: FLOORS },
  light: { seconds: LIGHT_FADE, get shade() { return shade; }, advance: advanceLight },
  get ghost() { return ghost; },
  three: { renderer, scene, camera, controls, world, hero, torchLights },
  get castle() { return castle; },
  get upper() { return upperCastle; },
  get floors() { return castle && castle.groups; },
  draw, step, pick, rotate, setTool, setMode, tapCell, tapEdge, cellUnder, edgeUnder,
  interact: () => sim.interact(), climb, toggleView, toggleWalls,
  animateNpcs, setTime, isNight, advanceClock, clockLengths: PHASE_SECONDS, saveNow, restart: restartCastle,
  npcRoute: (from, to) => npcCells(from, to),
  npcJob: (i = 0) => { const actors = npcActors(); return actors[i] ? startNpcJob(actors[i], actors) : false; },
  npcStates: () => npcActors().map(({ npc, s }) => ({
    t: npc.t, cell: s.cell.slice(), floor: s.floor, liftFrom: s.liftFrom, liftTo: s.liftTo,
    fromCell: s.fromCell && s.fromCell.slice(), mode: s.mode,
    partner: s.partner && s.partner.t, meet: s.meet && s.meet.t, heldBy: s.heldBy && s.heldBy.t,
    intent: s.intent, leg: s.leg,
    path: s.path && s.path.map((p) => [+p.x.toFixed(3), +p.z.toFixed(3), p.floor == null ? s.floor : p.floor]),
    goal: s.path && s.path.length && [+s.path[s.path.length - 1].x.toFixed(3),
      +s.path[s.path.length - 1].z.toFixed(3), s.path[s.path.length - 1].floor == null ? s.floor : s.path[s.path.length - 1].floor],
    x: +s.x.toFixed(2), z: +s.z.toFixed(2), yaw: +s.yaw.toFixed(2), sit: +s.sit.toFixed(2),
    sleep: +s.sleep.toFixed(2), awayTimer: +s.awayTimer.toFixed(2), night: s.night,
    job: s.job, jobKind: s.jobKind, jobCool: +s.jobCool.toFixed(2),
    workGoal: s.workGoal && { x: +s.workGoal.x.toFixed(2), z: +s.workGoal.z.toFixed(2), floor: s.workGoal.floor, key: s.workGoal.key, kind: s.workGoal.kind },
    work: s.work && { x: +s.work.x.toFixed(2), z: +s.work.z.toFixed(2), floor: s.work.floor, key: s.work.key, kind: s.work.kind, face: s.work.face.slice() },
    sitDir: s.sitDir && s.sitDir.slice(),
    seat: s.seat && { x: +s.seat.x.toFixed(2), z: +s.seat.z.toFixed(2), floor: s.seat.floor, key: s.seat.key, bench: s.seat.bench, kind: s.seat.kind },
    seatGoal: s.seatGoal && { x: +s.seatGoal.x.toFixed(2), z: +s.seatGoal.z.toFixed(2), floor: s.seatGoal.floor, key: s.seatGoal.key },
  })),
  secrets: () => sim.pieces.map((p, i) => ({ i, t: p.t, found: !!p.found, progress: p.secretProgress || 0 })).filter((s) => PIECES[s.t].secret),
  torchlight: () => torchLights.map((l, i) => ({
    i, edge: l.userData.edge || null, visible: l.visible,
    cut: l.userData.edge ? cutEdges.has(l.userData.edge) : null,
    x: +l.position.x.toFixed(2), y: +l.position.y.toFixed(2), z: +l.position.z.toFixed(2),
    intensity: +l.intensity.toFixed(3),
  })),
  text: () => JSON.stringify({ mode: ui.mode, tool: ui.tool, piece: ui.piece, r: ui.r, ...JSON.parse(sim.text()) }),
});
