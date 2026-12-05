/* Creator Rooms: the screen.

   Three states over one three.js scene. Build: an orbit camera over the baseplate, a ghost
   piece that follows the pointer, the strip of pieces, and walls cut to knee height so
   the rooms show. Pick: the castle holds still and you click one of the townsfolk to play
   as, with Up and Down to reach people on other storeys. Walk: that person, a camera over
   their shoulder (or their own eyes), keys or the touch stick to walk, drag to look. The
   rules are sim.js; this file draws them, turns input into sim verbs, saves, and shares
   the castle as a link. */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createCastle, decodeAll, GRID, CELL, STOREY, FLOORS, UPPER, STAIR_FOOT, STAIR_TURN, STAIR_TOP } from './sim.js';
import { PIECES, PALETTE, BUILD_TABS, NPCS, NPC_TYPES, ROYALS, footprint, DIRS, edgeInfo, seats, workspots, turn, secretInfo,
  STREET, LAND, UNLOCKS, unlockFor } from './pieces.js';
import { createTrades, TRADE_ROLES } from './trades.js';
import * as models from './models.js';
import { store, setting } from '../lib/save.js';
import { createAudio } from '../lib/audio.js';
import { fixedLoop } from '../lib/loop.js';
import { expose } from '../lib/debug.js';

// ---------- constants ----------
const FOV_BUILD = 40, FOV_WALK = 65;
const HALF = LAND[0] * CELL / 2;               // the first 12 x 12 of land is centred on the origin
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
// Hints name the mouse and the keys on a desk, and the finger on a touch screen.
const say = (mouse, finger) => (touchy() ? finger : mouse);

// ---------- the castle: from a link, or the save ----------
function linkBuild() {
  const m = /(?:^|[#&])build=([0-9a-z._]*)/.exec(location.hash);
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
  renderer.shadowMap.type = THREE.PCFShadowMap;   // r186 dropped PCFSoftShadowMap; this is the soft default now
}
// A dropped 3D context used to leave a silent blank canvas: say what happened, and take
// the notice away if the browser brings the context back (three.js re-loads its state).
canvas.addEventListener('webglcontextlost', () => {
  const oops = $('lr-oops');
  oops.textContent = 'The browser dropped the 3D view. Give it a moment; if the castle does not come back, reload the page.';
  oops.hidden = false;
});
canvas.addEventListener('webglcontextrestored', () => { $('lr-oops').hidden = true; });

const world = new THREE.Group();                // sim coordinates: 0..48 on x and z
world.position.set(-HALF, 0, -HALF);
scene.add(world);
// The land grows east and south as the town is built; its plate is rebuilt to match
// whenever sim.land changes.
let plateMesh = null, plateLand = 0;
function syncLand() {
  if (plateLand === sim.land) return;
  if (plateMesh) { world.remove(plateMesh); disposeObject(plateMesh); }
  plateMesh = models.baseplate(sim.land); plateLand = sim.land; plateMesh.name = 'baseplate';
  world.add(plateMesh);
}
// The land can grow far past what one shadow map covers sharply, so the sun's shadow box
// follows what you look at (the walker in walk mode), sized to how far the camera is.
let sunAt = null;
function syncSun() {
  const P = sim.player;
  const fx = ui.mode === 'walk' ? P.x - HALF : controls.target.x, fz = ui.mode === 'walk' ? P.z - HALF : controls.target.z;
  const r = Math.round(Math.max(40, Math.min(100, camera.position.distanceTo(controls.target) * 0.9)) / 4) * 4;
  const key = `${Math.round(fx / 4)},${Math.round(fz / 4)},${r}`;
  if (key === sunAt) return;
  sunAt = key;
  sun.target.position.set(fx, 0, fz);
  sun.position.set(fx + 30, 60, fz + 20);
  Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, far: 160 });
  sun.shadow.camera.updateProjectionMatrix();
}
syncLand();
let castle = null, upperCastle = null, builtVersion = -1;
const hero = models.figure();                  // the plain peg, used when no one is chosen
let heroNpc = null, heroNpcObj = null;         // the townsperson being played, and their own mesh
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
// OrbitControls treats a pen as a mouse, and a pen has no wheel to hold: let its tip turn
// the plate as a finger does (a tap still places; a drag turns), and its barrel button slide.
// This runs before OrbitControls' own pointerdown, which reads mouseButtons as it starts.
addEventListener('pointerdown', (e) => {
  if (e.target === canvas) controls.mouseButtons.LEFT = e.pointerType === 'pen' ? THREE.MOUSE.ROTATE : null;
}, true);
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
  const right = new THREE.Vector3(-forward.z, 0, forward.x);   // capture before scaling forward
  const move = forward.multiplyScalar(fwd).addScaledVector(right, side).normalize();
  const speed = PAN_SPEED * Math.max(0.5, camera.position.distanceTo(controls.target) / 48);
  const lo = -HALF - 8, hi = sim.land * CELL - HALF + 8;
  const dx = Math.max(lo, Math.min(hi, controls.target.x + move.x * speed * dt)) - controls.target.x;
  const dz = Math.max(lo, Math.min(hi, controls.target.z + move.z * speed * dt)) - controls.target.z;
  controls.target.x += dx; controls.target.z += dz;
  camera.position.x += dx; camera.position.z += dz;
}

// ---------- state ----------
const ui = {
  mode: 'build',                 // 'build' | 'pick' | 'walk'
  time: firstClock.t,            // 'day' | 'night', advanced by the loop
  timeLeft: firstClock.left,     // seconds left in this phase
  tool: 'place',                 // 'place' | 'delete' | 'npc'
  piece: 'corridor', npc: 'maid', r: 0,
  tab: 'castle',                 // build strip: 'castle' | 'home' | 'store' | 'people'
  hover: null,                   // the cell under the pointer or last tapped: { x, z }
  edge: null,                    // the wall under the pointer: { axis, gx, gz, r }
  shift: null,                   // a whole building in hand: { sel, anchor, turns }
  pickHover: null,               // the person under the pointer while picking
  task: null,                    // the job the played person is doing by hand
  seat: null,                    // the seat the played person is resting on
  sit: 0,                        // how far down into that seat they are, 0 to 1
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

// ---------- a whole building in hand ----------
// The Move button picks up the building around a cell: its rooms are drawn as translucent
// slabs that follow the pointer, and the ghost turns with the building so the drop is honest
// about what will land where.
let shiftGhost = null, shiftTint = '';

function dropShift() {
  ui.shift = null;
  if (shiftGhost) { world.remove(shiftGhost); shiftGhost = null; }
  shiftTint = '';
}
function buildShiftGhost() {
  if (shiftGhost) { world.remove(shiftGhost); shiftGhost = null; }
  const { sel, anchor } = ui.shift;
  const cells = [], seen = new Set();
  for (const i of sel.rooms) {
    const p = sim.pieces[i];
    for (const c of footprint(p.t, p.x, p.z, sim.pieceTurn(p))) {
      const k = (p.y || 0) + ':' + c.x + ',' + c.z;
      if (seen.has(k)) continue;
      seen.add(k);
      cells.push({ x: c.x - anchor.x, z: c.z - anchor.z, y: (p.y || 0) * UPPER });
    }
  }
  shiftGhost = models.ghostCells(cells);
  world.add(shiftGhost);
  shiftTint = '';
}
// Pick up the building around a cell, or put the one in hand down there.
function pickShift(x, z) {
  const sel = sim.buildingNear(x, z, ui.floor);
  if (!sel) { toast(say('Click a room to pick its building up', 'Tap a room to pick its building up')); return; }
  ui.shift = { sel, anchor: { x, z }, turns: 0 };
  buildShiftGhost();
  placeGhost();
  toast(say('Move it and click to put it down; Turn or R spins it', 'Tap where it goes, then tap there again; Turn spins it'));
}
function putShift(x, z) {
  const held = ui.shift;
  const res = sim.shift(held.sel, { anchor: held.anchor, to: { x, z }, turns: held.turns });
  if (!res.ok) { toast(res.why); return; }
  dropShift();
  syncStrip();
  placeGhost();
  sfx('pop');
}

// ---------- the people ----------
// A person's place in the castle is sim data (n.x, n.z); how they are moving right now is
// only a view detail, so it lives here in a WeakMap keyed by the sim's npc object. It survives
// a wall cutaway rebuild, and disappears when the person is removed.
const npcAnims = new WeakMap();
const NPC_SPEED = 1.7;                  // world units a second, slower than the player

// Books in a library are view detail: readers take one from the shelf, read it, and leave it
// on the table; the librarian puts table books back one at a time.
const libraryBooks = new WeakMap();
const libraryBookMeshes = new WeakMap();
function libraryState(piece) {
  let s = libraryBooks.get(piece);
  if (!s) { s = { shelf: 15, table: 0 }; libraryBooks.set(piece, s); }
  return s;
}
function disposeObject(obj) {
  obj.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
}
function syncLibraryBooks(group, piece, floor) {
  const name = 'library-books-' + piece.x + ',' + piece.z + ',' + floor;
  const lib = libraryState(piece);
  const sig = `${piece.x},${piece.z},${piece.r},${floor}:${lib.shelf}:${lib.table}`;
  const prev = libraryBookMeshes.get(piece);
  if (prev && prev.sig === sig && prev.group.parent === group) return;
  const old = group.getObjectByName(name);
  if (old) { group.remove(old); disposeObject(old); }
  if (prev && prev.group !== old && prev.group.parent) { prev.group.parent.remove(prev.group); disposeObject(prev.group); }
  if (lib.table <= 0 && lib.shelf <= 0) { libraryBookMeshes.delete(piece); return; }
  const g = new THREE.Group(); g.name = name;
  // Face the desk and shelf the way the room does: its chair turns away from a cut wall, so
  // follow seats() rather than the piece's own rotation.
  const chair = seats(piece.t, piece.x, piece.z, piece.r, CELL, sim.layout(floor))[0];
  const n = chair ? chair.face : turn(0, -1, piece.r), t = [n[1], -n[0]];
  const dim = (along, deep) => [t[0] ? along : deep, t[1] ? along : deep];
  const centreOf = (c) => [(c.x + 0.5) * CELL, (c.z + 0.5) * CELL];
  const cells = footprint(piece.t, piece.x, piece.z, piece.r);
  const [dx, dz] = centreOf(cells[1] || cells[0]);
  const cx = dx + n[0] * 1.3, cz = dz + n[1] * 1.3;
  const [sx, sz] = centreOf(cells[0]);
  const bx = sx + n[0] * 1.55, bz = sz + n[1] * 1.55;
  const addBook = (x, y, z, w, h, d, color) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: 0.85 }));
    m.position.set(x, y, z);
    m.castShadow = true; m.receiveShadow = true;
    g.add(m);
  };
  for (let i = 0; i < Math.min(lib.table, 5); i++) {
    const k = [-0.45, 0, 0.45, -0.2, 0.25][i];
    const [bw, bd] = dim(0.34, 0.18);
    const col = [models.PAL.cloth, models.PAL.gem, models.PAL.flame, models.PAL.linen, models.PAL.belt][i % 5];
    addBook(cx + t[0] * k, 0.87, cz + t[1] * k - n[1] * (i % 2) * 0.05, bw, 0.12, bd, col);
  }
  for (let i = 0; i < Math.min(lib.shelf, 15); i++) {
    const row = Math.floor(i / 5), k = (i % 5) - 2;
    const [bw, bd] = dim(0.25, 0.12);
    const yRow = [0.42, 0.94, 1.46][row] + 0.2;
    const col = i % 3 === 0 ? models.PAL.cloth : i % 3 === 1 ? models.PAL.gem : models.PAL.linen;
    addBook(bx - n[0] * 0.32 + t[0] * k * 0.42, yRow, bz - n[1] * 0.32 + t[1] * k * 0.42, bw, 0.3, bd, col);
  }
  group.add(g);
  libraryBookMeshes.set(piece, { sig, group: g });
}
function syncLibraryBooksAll() {
  if (!castle) return;
  castle.groups.forEach((group, floor) => {
    sim.pieces.filter((p) => (p.y || 0) === floor && p.t === 'library').forEach((p) => syncLibraryBooks(group, p, floor));
  });
}

// A simple plate: a shallow linen disc, with a little food on top when it is still uneaten.
function addPlateMesh(g, x, y, z, withFood) {
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.13, 0.04, 12),
    new THREE.MeshStandardMaterial({ color: models.PAL.linen, roughness: 0.7 }));
  plate.position.set(x, y, z); plate.castShadow = true; plate.receiveShadow = true; g.add(plate);
  if (withFood) {
    const food = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.05, 0.15),
      new THREE.MeshStandardMaterial({ color: models.PAL.flame, roughness: 0.85 }));
    food.position.set(x, y + 0.045, z); food.castShadow = true; g.add(food);
  }
}
function swapMesh(group, name, prev, build, meshes, piece, sig) {
  if (prev && prev.sig === sig && prev.group.parent === group) return prev;
  const old = group.getObjectByName(name);
  if (old) { group.remove(old); disposeObject(old); }
  if (prev && prev.group !== old && prev.group.parent) { prev.group.parent.remove(prev.group); disposeObject(prev.group); }
  const made = build();
  if (!made) { meshes.delete(piece); return null; }
  group.add(made);
  meshes.set(piece, { sig, group: made });
  return meshes.get(piece);
}
// Plates on a hall or home dining table, rebuilt from the dining tally like library books.
function syncDiningPlates(group, piece, floor) {
  const d = diningState(piece), name = 'hall-plates-' + piece.x + ',' + piece.z + ',' + floor;
  const total = plateTotal(d), table = hallTable(piece);
  const sig = `${piece.x},${piece.z},${piece.r},${floor}:${d.clean}:${d.eating}:${d.dirty}`;
  swapMesh(group, name, diningMeshes.get(piece), () => {
    if (total <= 0) return null;
    const g = new THREE.Group(); g.name = name;
    const ready = d.clean + d.eating;     // still has food on it
    for (let i = 0; i < total; i++) {
      const at = plateSlot(table, i, total);
      addPlateMesh(g, at.x, table.y + 0.02, at.z, i < ready);
    }
    return g;
  }, diningMeshes, piece, sig);
}
// Plates a chef has carried back and set down on a kitchen table.
function syncKitchenPlates(group, piece, floor) {
  const k = kitchenPlateState(piece), name = 'kitchen-plates-' + piece.x + ',' + piece.z + ',' + floor;
  const count = k.plates, table = kitchenTable(piece);
  const sig = `${piece.x},${piece.z},${piece.r},${floor}:${count}`;
  swapMesh(group, name, kitchenMeshes.get(piece), () => {
    if (count <= 0) return null;
    const g = new THREE.Group(); g.name = name;
    const n = Math.min(count, PLATE_SPOTS), spread = 1.0;
    for (let i = 0; i < count; i++) {
      const kk = (Math.min(i, n - 1) + 0.5) / n - 0.5;
      addPlateMesh(g, table.x + kk * spread, table.y + 0.02, table.z, false);
    }
    return g;
  }, kitchenMeshes, piece, sig);
}
function syncPlatesAll() {
  if (!castle) return;
  castle.groups.forEach((group, floor) => {
    const pieces = sim.pieces.filter((p) => (p.y || 0) === floor);
    pieces.filter((p) => p.t === 'hall' || p.t === 'home_dining').forEach((p) => syncDiningPlates(group, p, floor));
    pieces.filter((p) => p.t === 'kitchen' || p.t === 'home_kitchen').forEach((p) => syncKitchenPlates(group, p, floor));
  });
}

// ---------- shop stock ----------
// The goods on a shop counter and the crates in a stock room are view detail, like plates and
// library books. A merchant carries one crate at a time from Storage to the Shop; now and
// then a customer buys something, so the round keeps going.
const SHOP_CAP = 8, STORAGE_CAP = 10;
const shopGoods = new WeakMap();
const shopMeshes = new WeakMap();
const storageStock = new WeakMap();
const storageMeshes = new WeakMap();
function shopState(piece) {
  let s = shopGoods.get(piece);
  if (!s) { s = { display: 0 }; shopGoods.set(piece, s); }
  return s;
}
function storageState(piece) {
  let s = storageStock.get(piece);
  if (!s) { s = { crates: 8 }; storageStock.set(piece, s); }
  return s;
}
const GOODS_COLOURS = () => [models.PAL.cloth, models.PAL.flame, models.PAL.gem,
  models.PAL.linen, models.PAL.belt];
function syncShopGoods(group, piece, floor) {
  const st = shopState(piece), name = 'shop-goods-' + piece.x + ',' + piece.z + ',' + floor;
  const sig = `${piece.x},${piece.z},${piece.r},${floor}:${st.display}`;
  swapMesh(group, name, shopMeshes.get(piece), () => {
    if (st.display <= 0) return null;
    const g = new THREE.Group(); g.name = name;
    const L = models.shopLayout(piece), n = Math.min(st.display, SHOP_CAP);
    const colours = GOODS_COLOURS();
    for (let i = 0; i < n; i++) {
      const k = (i - (n - 1) / 2) * 0.3;
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.22),
        new THREE.MeshStandardMaterial({ color: colours[i % colours.length], roughness: 0.8 }));
      m.position.set(L.counter.x + L.along[0] * k, models.FLOOR_T + 1.26,
        L.counter.z + L.along[1] * k);
      m.castShadow = true; g.add(m);
    }
    return g;
  }, shopMeshes, piece, sig);
}
function syncStorageCrates(group, piece, floor) {
  const st = storageState(piece), name = 'storage-crates-' + piece.x + ',' + piece.z + ',' + floor;
  const sig = `${piece.x},${piece.z},${piece.r},${floor}:${st.crates}`;
  swapMesh(group, name, storageMeshes.get(piece), () => {
    if (st.crates <= 0) return null;
    const g = new THREE.Group(); g.name = name;
    const L = models.storageLayout(piece), n = Math.min(st.crates, STORAGE_CAP);
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / 4), col = i % 4, k = (col - 1.5) * 0.58;
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.42, 0.5),
        new THREE.MeshStandardMaterial({ color: i % 2 ? models.PAL.wood : '#8a5a3b', roughness: 0.85 }));
      m.position.set(L.back.x + L.along[0] * k + L.n[0] * row * 0.04,
        models.FLOOR_T + 0.22 + row * 0.44,
        L.back.z + L.along[1] * k + L.n[1] * row * 0.04);
      m.castShadow = true; g.add(m);
    }
    return g;
  }, storageMeshes, piece, sig);
}
function syncMerchantGoodsAll() {
  if (!castle) return;
  castle.groups.forEach((group, floor) => {
    const pieces = sim.pieces.filter((p) => (p.y || 0) === floor);
    pieces.filter((p) => p.t === 'shop').forEach((p) => syncShopGoods(group, p, floor));
    pieces.filter((p) => p.t === 'storage').forEach((p) => syncStorageCrates(group, p, floor));
  });
}
let shopTimer = 25;
function tickShops(dt) {
  shopTimer -= dt;
  if (shopTimer > 0) return;
  shopTimer = 28 + Math.random() * 22;
  const stores = sim.pieces.filter((p) => p.t === 'storage');
  const shops = sim.pieces.filter((p) => p.t === 'shop');
  if (stores.length) {
    const st = storageState(stores[Math.floor(Math.random() * stores.length)]);
    if (st.crates < STORAGE_CAP) st.crates++;
  }
  // Townsfolk walk in and buy things themselves now (trades.js); a merchant alone on the
  // plate still sells to passers-by from beyond it, so the round keeps going.
  if (shops.length && !npcActors().some((a) => a.npc.t !== 'merchant')) {
    const sh = shopState(shops[Math.floor(Math.random() * shops.length)]);
    if (sh.display > 0) sh.display--;          // a customer bought something
  }
}
function libraryPieceAt(floor, x, z) {
  return sim.pieces.find((p) => (p.y || 0) === floor && p.t === 'library' &&
    footprint(p.t, p.x, p.z, p.r).some((c) => c.x === x && c.z === z)) || null;
}
function dropNpcBook(a) {
  const s = a.s;
  if (!s.hasBook) return;
  const piece = s.bookPiece && sim.pieces.includes(s.bookPiece) ? s.bookPiece : libraryPieceAt(s.floor, ...s.cell);
  if (piece) { const lib = libraryState(piece); lib.shelf = Math.min(15, lib.shelf + 1); }
  s.hasBook = false;
  s.bookPiece = null;
  s.read = false;
}
function dropNpcCrate(a) {
  const s = a.s;
  if (!s.hasCrate) return;
  // Put the crate back in a stock room if one still stands; otherwise it simply goes.
  const stores = sim.pieces.filter((p) => p.t === 'storage');
  if (stores.length) storageState(stores[0]).crates =
    Math.min(STORAGE_CAP, storageState(stores[0]).crates + 1);
  s.hasCrate = false;
}

// ---------- dining: plates on hall and home tables ----------
// Plates are view detail like library books. A hall's dining table carries plates a chef has
// set out (`clean`, food on top), plates a diner is currently eating (`eating`), and plates
// left after eating (`dirty`) that a chef can carry back to the kitchen one at a time.
const diningPlates = new WeakMap();
function diningState(piece) {
  let s = diningPlates.get(piece);
  if (!s) { s = { clean: 0, eating: 0, dirty: 0 }; diningPlates.set(piece, s); }
  return s;
}
const diningMeshes = new WeakMap();
// Plates a chef has carried back and put down on a kitchen table.
const kitchenPlates = new WeakMap();
function kitchenPlateState(piece) {
  let s = kitchenPlates.get(piece);
  if (!s) { s = { plates: 0 }; kitchenPlates.set(piece, s); }
  return s;
}
const kitchenMeshes = new WeakMap();
const hallKey = (p) => `${p.x},${p.z},${p.r & 3},${p.y || 0}`;
// A hall's or dining room's table: centre in world units, which way it runs, and its length
// along that run. (matches models.js)
function hallTable(piece) {
  const cells = footprint(piece.t, piece.x, piece.z, piece.r);
  const cx = cells.reduce((s, c) => s + c.x + 0.5, 0) / cells.length * CELL;
  const cz = cells.reduce((s, c) => s + c.z + 0.5, 0) / cells.length * CELL;
  const long = (piece.r & 1) === 0;
  const len = piece.t === 'home_dining' ? (long ? 2.8 : 1.1) : (long ? 3.2 : 1.1);
  return { x: cx, z: cz, long, len, y: models.FLOOR_T + 0.9 };
}
// A kitchen's own table (in the second cell); plates are put back on it. (matches models.js)
function kitchenTable(piece) {
  const cells = footprint(piece.t, piece.x, piece.z, piece.r);
  const c = cells[cells.length - 1] || cells[0];
  return { x: (c.x + 0.5) * CELL, z: (c.z + 0.5) * CELL, y: models.FLOOR_T + 0.72 };
}
// The hall or dining room whose table this seat belongs to, if it is a dining bench or chair.
function hallTableForSeat(seat) {
  if (!seat) return null;
  if (seat.piece && (seat.piece.t === 'hall' || seat.piece.t === 'home_dining')) return seat.piece;
  const key = seat.key || '';
  const m = /^hall:(-?\d+),(-?\d+),(\d+):/.exec(key);
  if (!m) return null;
  return sim.pieces.find((p) => p.t === 'hall' && p.x === +m[1] && p.z === +m[2] &&
    (p.r & 3) === (+m[3] & 3)) || null;
}
// Stop a diner mid-meal. On natural finish (`eaten`) the plate is left dirty for a chef to
// clear; if interrupted (stood up, called away, night) the plate goes back to `clean`.
function endNpcEating(s, eaten = false) {
  if (!s || s.eating == null) return;
  s.eating = null;
  const table = s.eatingTable;
  s.eatingTable = null;
  if (!table || !sim.pieces.includes(table)) return;
  const d = diningState(table);
  if (d.eating > 0) d.eating--;
  if (eaten) { d.dirty++; trades.heartAt(s.x, s.z, s.floor, 'a good meal'); } else d.clean++;
}

const PLATE_SPOTS = 6;   // how many plates fit spread along a table before sharing a slot
// Where plate number `i` (of `total`) rests on a dining table; spread along its long side.
function plateSlot(table, i, total) {
  const len = table.len || (table.long ? 3.2 : 1.1);
  const n = Math.max(1, Math.min(total, PLATE_SPOTS));
  const k = (Math.min(i, n - 1) + 0.5) / n - 0.5;
  const along = k * len * 0.72;
  return table.long ? { x: table.x + along, z: table.z } : { x: table.x, z: table.z + along };
}
const plateTotal = (d) => d.clean + d.eating + d.dirty;

// ---------- puddles on the floor ----------
// View detail like plates and library books. Little puddles form on room cells over time;
// a maid seeks one out and mops it up. Puddles are not saved.
const PUDDLE_MAX = 10;          // total puddles at once
const PUDDLE_INTERVAL = 40;     // seconds between new puddles: slow enough for a maid to keep up
const MOP_TIME = 2.5;           // seconds a maid spends mopping one
const PUDDLE_GEO = new THREE.CircleGeometry(0.5, 12);
const puddleMat = new THREE.MeshStandardMaterial({ color: '#5b8fb0', roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.82 });
let puddles = [];               // [{ floor, x, z }] cell coordinates, one per cell
let puddleTimer = PUDDLE_INTERVAL;
const puddleKey = (q) => `puddle:${q.floor}:${q.x},${q.z}`;
function cellIsRoom(floor, x, z) {
  return sim.pieces.some((p) => (p.y || 0) === floor && !PIECES[p.t].edge && !PIECES[p.t].stairs &&
    footprint(p.t, p.x, p.z, p.r).some((c) => c.x === x && c.z === z));
}
function puddleCells() {        // free room cells with no puddle on them yet
  const out = [];
  for (const p of sim.pieces) {
    if (PIECES[p.t].edge || PIECES[p.t].stairs) continue;
    const floor = p.y || 0;
    for (const c of footprint(p.t, p.x, p.z, p.r))
      if (!puddles.some((q) => q.floor === floor && q.x === c.x && q.z === c.z)) out.push({ floor, x: c.x, z: c.z });
  }
  return out;
}
function spawnPuddle() {
  if (puddles.length >= PUDDLE_MAX) return;
  const cells = puddleCells();
  if (!cells.length) return;
  puddles.push(cells[Math.floor(Math.random() * cells.length)]);
  syncPuddles();
}
let puddleSig = '';
function syncPuddles() {
  if (!castle || !castle.groups) return;
  puddles = puddles.filter((q) => cellIsRoom(q.floor, q.x, q.z));
  const sig = puddles.map((q) => puddleKey(q)).sort().join('|');
  // Rebuild only when the set changed, or puddle meshes are missing (e.g. after a rebuild).
  const present = castle.groups.reduce((n, g) =>
    n + g.children.filter((c) => c.name && c.name.startsWith('puddle-')).length, 0);
  if (sig === puddleSig && present === puddles.length) return;
  for (const g of castle.groups)
    for (const child of [...g.children]) if (child.name && child.name.startsWith('puddle-')) g.remove(child);
  puddles.forEach((q, i) => {
    const m = new THREE.Mesh(PUDDLE_GEO, puddleMat);
    m.name = 'puddle-' + i;
    m.rotation.x = -Math.PI / 2;
    m.position.set((q.x + 0.5) * CELL, models.FLOOR_T + 0.012, (q.z + 0.5) * CELL);
    m.receiveShadow = true;
    (castle.groups[q.floor] || castle.groups[0]).add(m);
  });
  puddleSig = sig;
}
function removePuddle(key) {
  const i = puddles.findIndex((q) => puddleKey(q) === key);
  if (i >= 0) { puddles.splice(i, 1); syncPuddles(); }
}
// Puddles a maid can walk to and mop; keyed so two maids do not chase the same one.
function findMaidPuddles(actors, a) {
  const from = [a.s.floor, ...sim.cellOf(a.s.x, a.s.z)], out = [];
  for (const q of puddles) {
    const key = puddleKey(q);
    if (actors.some((o) => o !== a && (o.s.workGoal || o.s.work) && (o.s.workGoal || o.s.work).key === key)) continue;
    const cells = npcCells(from, [q.floor, q.x, q.z]);
    if (!cells) continue;
    const spot = { x: (q.x + 0.5) * CELL, z: (q.z + 0.5) * CELL, y: 0, face: [0, -1],
      kind: 'maid', puddle: true, floor: q.floor, cell: [q.x, q.z], key };
    out.push({ spot, cells });
  }
  return out;
}

function npcState(n) {
  let s = npcAnims.get(n);
  if (!s) {
    s = {
      x: (n.x + 0.5) * CELL, z: (n.z + 0.5) * CELL,
      cell: [n.x, n.z], floor: n.y || 0,
      yaw: -(n.r & 3) * Math.PI / 2,
      mode: 'idle', timer: 0.6 + Math.random() * 1.4, talkCool: 0,
      partner: null, meet: null, heldBy: null, intent: null,
      fromCell: null, path: null, leg: 0, from: null, to: null, travel: 0, duration: 0,
      sit: 0, seat: null, seatGoal: null, sitDir: null, time: Math.random() * 10,
      night: null, sleep: 0, awayTimer: 0, exit: null,
      job: null, jobKind: null, jobCool: Math.random() * 3, workGoal: null, work: null,
      hasBook: false, bookPiece: null, read: false,
      hasPlate: false, plateTask: null, eating: null, eatingTable: null,
      hasCrate: false,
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
  // Height follows the treads underfoot, exactly as the played figure's does in draw(): the
  // storey the figure is on, plus whatever rise a flight under them gives.
  const onStair = sim.stairsAt(s.x, s.z, s.floor) >= 0 ? sim.stairRise(s.x, s.z, s.floor) : 0;
  a.obj.position.set(s.x, models.FLOOR_T + s.floor * UPPER + onStair - base, s.z);
  a.obj.rotation.y = s.yaw;
  a.obj.visible = s.mode !== 'away';                 // gone home for the night
  const swing = s.mode === 'walk' ? Math.sin(s.time * 9) * 0.55 : 0;
  const bob = s.mode === 'walk' ? Math.abs(Math.sin(s.time * 9)) * 0.035
    : Math.sin(s.time * 2) * 0.012 + s.sleep * Math.sin(s.time * 1.3) * 0.008;
  const chatting = s.mode === 'talk';
  const job = s.mode === 'work' || (s.mode === 'sit' && s.job) ? s.job : null;
  // A borrowed book rides in the hand from the shelf until it is read or put back; a
  // librarian only has one while actually shelving a table book.
  if (u.book) u.book.visible = (!!s.hasBook ||
    (s.mode === 'work' && s.jobKind === 'librarian' && !!s.work && s.work.task === 'shelve')) &&
    !(s.job === 'maid' && s.mode === 'work');   // the broom uses the same hand
  // A chef carrying a plate holds it in the other hand.
  if (u.plate) u.plate.visible = !!s.hasPlate;
  // A merchant carrying a crate from the stock room holds it in front.
  if (u.crate) u.crate.visible = !!s.hasCrate;
  if (s.hasCrate) u.arms[0].rotation.x = Math.max(u.arms[0].rotation.x, 0.5);
  const bowing = job === 'bow';
  // Sleepers lie back: positive x-rotation tips the torso backwards (a bow's negative tips
  // it forward), so the head settles onto the pillow instead of swinging out past the foot
  // end of the bed. In a bed the body lifts onto the mattress and the legs straighten along
  // it; on the floor the figure just settles flat where it stood.
  const lying = s.sleep, inBed = lying > 0 && !!s.seat && s.seat.kind === 'bed';
  u.body.position.set(0,
    -0.22 * s.sit * (1 - lying) + (inBed ? 0.38 : 0) * lying - 0.08 * bowing + bob,
    0.03 * s.sit - 0.06 * bowing);
  u.body.rotation.set(1.3 * lying, 0, 0);
  if (u.head) u.head.rotation.set(0.15 * lying, 0, chatting ? Math.sin(s.time * 6) * 0.1 : 0);
  u.legs.forEach((leg, i) => {
    leg.rotation.x = 0.85 * s.sit * (1 - lying) + 0.25 * lying + 0.18 * bowing + (i ? -swing : swing);
  });
  u.arms.forEach((arm, i) => {
    arm.rotation.x = chatting ? Math.sin(s.time * 7 + i * 2) * 0.18 : (i ? -swing * 0.8 : swing * 0.8);
    arm.rotation.z = 0;
  });
  // Each role has its own gesture; a royal can wave while seated on the throne. Librarians
  // shelve books; other roles reach up to a library shelf and read at the desk.
  // Task arms reach FORWARD towards the work: a shoulder at rotation.x = +a swings the
  // hand towards -z (the way the figure faces); negative pulls it backwards over the
  // shoulder, which read as arms sticking out the wrong way on the job.
  if (job === 'chef') {
    u.arms[0].rotation.x = 1.15 - Math.sin(s.time * 7) * 0.25;
    u.arms[1].rotation.x = 0.7 - Math.cos(s.time * 7) * 0.25;
    u.body.rotation.z = Math.sin(s.time * 7) * 0.05;
  } else if (job === 'merchant') {
    u.arms[0].rotation.x = 0.75 - Math.sin(s.time * 4) * 0.3;
    u.arms[1].rotation.x = 0.75 + Math.sin(s.time * 4) * 0.3;
    u.body.rotation.y = Math.sin(s.time * 2) * 0.14;
  } else if (job === 'royal') {
    u.arms[1].rotation.x = 0.3;
    u.arms[1].rotation.z = -1.7 + Math.sin(s.time * 3) * 0.35;
  } else if (job === 'bow') {
    u.body.rotation.x = -0.55 + Math.sin(s.time * 2.2) * 0.04;
    u.arms[0].rotation.x = 0.45; u.arms[1].rotation.x = 0.45;
    if (u.head) u.head.rotation.x = 0.35;
  } else if (job === 'guard') {
    u.arms[0].rotation.x = 1.2;                     // a salute at the watch post
    if (u.head) u.head.rotation.y = Math.sin(s.time * 1.5) * 0.45;
  } else if (job === 'maid') {
    u.body.rotation.x = -0.3 - Math.sin(s.time * 3.5) * 0.12;   // leaning in to sweep
    u.arms[1].rotation.x = 0.9 - Math.sin(s.time * 3.5) * 0.4;
    if (u.broom) u.broom.visible = true;                        // sweeping with a broom
  } else if (job === 'librarian') {
    u.arms[0].rotation.x = 0.85 - Math.sin(s.time * 2.4) * 0.12;
    u.arms[1].rotation.x = 0.55 - Math.cos(s.time * 2.4) * 0.08;
  } else if (job === 'blacksmith') {
    // The hammer rides in the left hand: it rises over the shoulder and falls on the
    // anvil; the right hand steadies the work on the anvil's face.
    u.arms[0].rotation.x = 1.15 - Math.sin(s.time * 8) * 0.7;
    u.arms[1].rotation.x = 0.8;
    if (u.head) u.head.rotation.x = 0.18;               // eyes on the iron
  } else if (job === 'reader') {
    if (s.work && (s.work.at === 'shelf' || s.work.at === 'table')) {   // reaching to take or put back a book
      u.arms[0].rotation.x = 1.5 - Math.sin(s.time * 5) * 0.2;
      u.arms[1].rotation.x = 0.5;
      if (u.head) u.head.rotation.x = -0.15;
    } else {
      u.arms[0].rotation.x = 0.9; u.arms[1].rotation.x = 0.9;
      if (u.head) u.head.rotation.x = 0.25 + Math.sin(s.time * 1.2) * 0.03;
    }
  }
  if (u.broom && job !== 'maid') u.broom.visible = false;   // the broom comes out only to tidy
  if (s.hasBook && job !== 'reader') {
    u.arms[1].rotation.x = Math.max(u.arms[1].rotation.x, 0.45);
  }
  // Seated and eating a served plate: hands together at the table, a small nod.
  if (s.eating != null && s.mode === 'sit') {
    u.arms[0].rotation.x = 1.1 + Math.sin(s.time * 5) * 0.08;
    u.arms[1].rotation.x = 1.1 + Math.cos(s.time * 5) * 0.08;
    if (u.head) u.head.rotation.x = -0.08 + Math.sin(s.time * 4) * 0.05;
  }
  // Carrying a plate keeps the other hand steady.
  if (s.hasPlate && job !== 'chef') u.arms[0].rotation.x = Math.max(u.arms[0].rotation.x, 0.5);
  trades.pose(a);                     // loaves, mugs, hats, the lute, dancing
}
// The played figure uses the same role gestures as the townsfolk, on the task's own clock.
function posePlayerTask(u, t) {
  if (!u || !u.arms) return;
  if (t.kind === 'trade') { if (u.legs) u.legs.forEach((leg) => { leg.rotation.x = 0; }); trades.posePlayer(u, t); return; }
  if (u.legs) u.legs.forEach((leg) => { leg.rotation.x = 0; });
  const time = t.time;
  // Task arms reach FORWARD towards the work, as with the townsfolk above.
  if (t.kind === 'chef') {
    u.arms[0].rotation.x = 1.15 - Math.sin(time * 7) * 0.25;
    u.arms[1].rotation.x = 0.7 - Math.cos(time * 7) * 0.25;
    if (u.body) u.body.rotation.z = Math.sin(time * 7) * 0.05;
  } else if (t.kind === 'eat') {
    // eating a served plate: hands together at the table, a small nod
    u.arms[0].rotation.x = 1.1 + Math.sin(time * 5) * 0.08;
    u.arms[1].rotation.x = 1.1 + Math.cos(time * 5) * 0.08;
    if (u.head) u.head.rotation.x = -0.08 + Math.sin(time * 4) * 0.05;
  } else if (t.kind === 'merchant') {
    u.arms[0].rotation.x = 0.75 - Math.sin(time * 4) * 0.3;
    u.arms[1].rotation.x = 0.75 + Math.sin(time * 4) * 0.3;
    if (u.body) u.body.rotation.y = Math.sin(time * 2) * 0.14;
  } else if (t.kind === 'royal') {
    u.arms[1].rotation.x = 0.3;
    u.arms[1].rotation.z = -1.7 + Math.sin(time * 3) * 0.35;
  } else if (t.kind === 'guard') {
    u.arms[0].rotation.x = 1.2;
    if (u.head) u.head.rotation.y = Math.sin(time * 1.5) * 0.45;
  } else if (t.kind === 'maid') {
    if (u.body) u.body.rotation.x = -0.3 - Math.sin(time * 3.5) * 0.12;
    u.arms[1].rotation.x = 0.9 - Math.sin(time * 3.5) * 0.4;
    if (u.broom) u.broom.visible = true;                        // sweeping with a broom
  } else if (t.kind === 'librarian') {
    u.arms[0].rotation.x = 0.85 - Math.sin(time * 2.4) * 0.12;
    u.arms[1].rotation.x = 0.55 - Math.cos(time * 2.4) * 0.08;
  } else if (t.kind === 'blacksmith') {
    u.arms[0].rotation.x = 1.15 - Math.sin(time * 8) * 0.7;
    u.arms[1].rotation.x = 0.8;
    if (u.head) u.head.rotation.x = 0.18;
  } else if (t.kind === 'reader') {
    if (t.spot && t.spot.at === 'shelf') {        // reaching up to the shelf, not reading
      u.arms[0].rotation.x = 1.5 - Math.sin(time * 5) * 0.2;
      u.arms[1].rotation.x = 0.5;
      if (u.head) u.head.rotation.x = -0.15;
    } else {
      u.arms[0].rotation.x = 0.9; u.arms[1].rotation.x = 0.9;
      if (u.head) u.head.rotation.x = 0.25 + Math.sin(time * 1.2) * 0.03;
    }
  }
  if (u.broom && t.kind !== 'maid') u.broom.visible = false;   // the broom comes out only to tidy
}
// The person you are playing has a mesh of their own on the figure; the copy left in the
// castle is kept out of sight so there is only ever one of them on the plate.
function syncNpcActors() {
  npcActors().forEach((a) => {
    if (a.npc === heroNpc) a.obj.visible = false;
    else poseNpc(a);
  });
}

// A cell-to-cell graph across every floor: inside one room, through an Arch (or an open
// secret door), and up or down a stair through the landing it lends to the floor above.
function npcNeighbours(floor, x, z) {
  const L = sim.layout(floor), out = [];
  if (!L || L.owner[z * GRID + x] < 0) return out;
  for (const [dx, dz] of DIRS) {
    const nx = x + dx, nz = z + dz;
    if (!inGrid(nx, nz) || L.owner[nz * GRID + nx] < 0) continue;
    const k = sim.between(x, z, nx, nz, floor);
    if (k === 'open' || k === 'door' || (floor === 0 && onStreet(L, x, z) && onStreet(L, nx, nz))) out.push([floor, nx, nz]);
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
// Paths and fields are the town's streets: side by side they join, so townsfolk can walk
// from one building's Arch to another's.
function onStreet(L, x, z) {
  const i = L.owner[z * GRID + x], p = i >= 0 ? sim.pieces[i] : null;
  return !!p && STREET.has(p.t);
}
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
    if (floor !== lastFloor) pts.push(...npcFlight(lastFloor, floor, x, z));
    else pts.push({ x: (x + 0.5) * CELL, z: (z + 0.5) * CELL, floor });
  }
  if (last) {
    const goal = cells[cells.length - 1], p = npcPointInCell(last[0], last[1], goal[1], goal[2]);
    pts.push({ x: p[0], z: p[1], floor: goal[0] });
  }
  return pts;
}
// A floor change walks the flight itself. The stair climbs one side of its cell, turns the
// corner and climbs along the next side (sim.stairPoint's a, b); these waypoints follow that
// L, entering along the foot side and leaving over the landing deck, so the figure is never
// carried across open air. Height is not written down here: poseNpc and the storey tracking
// read it from the treads underfoot (sim.stairRise), the rule the played figure walks by.
function npcFlight(fromFloor, toFloor, x, z) {
  const i = sim.stairsAt((x + 0.5) * CELL, (z + 0.5) * CELL, Math.min(fromFloor, toFloor));
  if (i < 0) return [{ x: (x + 0.5) * CELL, z: (z + 0.5) * CELL, floor: toFloor }];
  const at = (a, b, floor) => {
    const q = sim.stairPoint(sim.pieces[i], a, b);
    return { x: q.x, z: q.z, floor };
  };
  const deckA = STAIR_TURN + 0.3, deckB = STAIR_TOP + 0.35;
  if (toFloor > fromFloor) {
    // Up: into the lane, up the first leg to the corner, along the second to the top tread
    // (the storey tracking hands the figure up there), then out onto the landing deck.
    return [
      at(STAIR_FOOT, 0, fromFloor),
      at(STAIR_FOOT, STAIR_FOOT, fromFloor),
      at(STAIR_TURN, STAIR_FOOT, fromFloor),
      at(STAIR_TURN, STAIR_TOP, fromFloor),
      at(deckA, deckB, toFloor),
      at(0, deckB, toFloor),
    ];
  }
  // Down: out onto the deck, back to the top tread (the tracking hands the figure down just
  // past it), then down both legs and out of the lane.
  return [
    at(0, deckB, fromFloor),
    at(deckA, deckB, fromFloor),
    at(STAIR_TURN, STAIR_TOP, fromFloor),
    at(STAIR_TURN, STAIR_FOOT, toFloor),
    at(STAIR_FOOT, STAIR_FOOT, toFloor),
    at(STAIR_FOOT, 0, toFloor),
  ];
}
function beginNpcRoute(a, cells, last, intent, extra = {}) {
  const path = npcWaypoints(a.s, cells, last);
  if (!path.length) return false;
  endNpcEating(a.s, false);                 // standing to walk ends any meal
  const goal = cells[cells.length - 1], startFloor = cells[0][0];
  Object.assign(a.s, {
    mode: 'walk', fromCell: a.s.cell.slice(), cell: [goal[1], goal[2]],
    floor: startFloor, path, leg: 0, intent, seat: null, seatGoal: null, meet: null, sitDir: null,
    work: null, workGoal: null, job: null,
    ...extra,
  });
  beginNpcLeg(a.s, path[0]);
  faceNpc(a.s, path[0].x - a.s.x, path[0].z - a.s.z, 1);
  return true;
}
// The chairs in the room the person is standing in. A bench or chair can only hold one
// person at a time, and every seat belongs to a single piece, so reaching one never needs a
// doorway. The throne is a royal's chair: nobody else is offered it.
function npcSeats(a, actors) {
  const floor = a.s.floor, [x, z] = a.s.cell, L = sim.layout(floor);
  const owner = L.owner[z * GRID + x];
  const p = owner >= 0 ? sim.pieces[owner] : null;
  if (!p || (p.y || 0) !== floor || PIECES[p.t].edge) return [];
  return seats(p.t, p.x, p.z, p.r, CELL, L).map((seat) => ({ ...seat, floor, piece: p })).filter((seat) => {
    const [sx, sz] = sim.cellOf(seat.x, seat.z);
    if (seat.kind === 'throne' && a.npc.t !== 'royal') return false;
    return L.owner[sz * GRID + sx] === owner && !sameSeat(ui.seat, seat.x, seat.z) &&
      !actors.some((o) => o !== a && (o.s.seat || o.s.seatGoal) &&
        sameSeat(o.s.seat || o.s.seatGoal, seat.x, seat.z));
  });
}
// A person leaving a chair must first step back to the middle of their own cell; a straight
// diagonal from a seat to a neighbouring room would cut the corner of a wall.
function beginNpcLeg(s, to) {
  s.from = [s.x, s.z]; s.to = [to.x, to.z]; s.travel = 0;
  // Height is no leg work at all: poseNpc reads it from the treads underfoot, so a flight
  // is walked like any other distance, only a longer one.
  s.duration = Math.max(0.15, Math.hypot(to.x - s.x, to.z - s.z) / NPC_SPEED);
}
// The storey a walking figure is on follows the treads, by the sim's own walk() rules: past
// the top of a flight on this storey hands the figure up, and stepping back onto the flight
// below a landing more than halfway down hands it down. poseNpc lifts by the same measure,
// so the hand-over happens while the figure stands on the top tread.
function changeNpcStorey(s) {
  if (s.mode !== 'walk') return;
  if (s.floor + 1 < FLOORS && sim.stairsAt(s.x, s.z, s.floor) >= 0 &&
      sim.stairRise(s.x, s.z, s.floor) >= STOREY - 0.001) {
    s.floor++;
    return;
  }
  if (s.floor > 0 && sim.landingStair(s.x, s.z, s.floor) >= 0) {
    const rise = sim.stairRise(s.x, s.z, s.floor - 1);
    if (rise > STOREY / 2 && rise < STOREY - 0.001) s.floor--;
  }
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
    sitDir: seat.face, seatGoal: null, intent: null, job, jobKind: job });
  faceNpc(a.s, seat.face[0], seat.face[1], 1);
}
// Work spots anywhere on the plate this role can walk to. A chef needs a kitchen, a royal
// a throne, a merchant a hall and a blacksmith an armoury's anvil; the guard can make do
// with any room, and the maid tidies in any room.
function findNpcWork(kind, actors, a, extra = null) {
  const from = [a.s.floor, ...sim.cellOf(a.s.x, a.s.z)], out = [];
  sim.pieces.forEach((p) => {
    const floor = p.y || 0;
    if (PIECES[p.t].edge || !sim.layout(floor)) return;
    for (const raw of workspots(p.t, p.x, p.z, p.r, CELL, sim.layout(floor))) {
      if (raw.kind !== kind) continue;
      if (extra && !extra(p, raw, floor)) continue;
      if (raw.sit && sameSeat(ui.seat, raw.x, raw.z)) continue;   // the player is resting there
      const spot = { ...raw, floor, piece: p };
      if (actors.some((o) => o !== a && (o.s.workGoal || o.s.work) &&
          (o.s.workGoal || o.s.work).key === spot.key)) continue;
      const [sx, sz] = sim.cellOf(spot.x, spot.z), cells = npcCells(from, [floor, sx, sz]);
      if (cells) out.push({ spot, cells });
    }
  });
  return out;
}
function royalOnThrone(actors) {
  const onThrone = (seat) => !!seat && (seat.kind === 'throne' ||
    seat.kind === 'royal' && String(seat.key || '').startsWith('royal:') &&
    !String(seat.key || '').startsWith('royal:library'));
  return actors.some((o) => o.npc.t === 'royal' && o.s.mode === 'sit' && onThrone(o.s.seat)) ||
    !!(heroNpc && heroNpc.t === 'royal' && onThrone(ui.seat));
}

function startNpcJob(a, actors) {
  const kind = a.npc.t;
  // The town's trades have their own rounds (trades.js); anyone else with a loaf, a mug or
  // a hat in hand goes to enjoy it before anything else.
  if (TRADE_ROLES.has(kind)) return trades.startWork(a, actors);
  if (a.s.carry) return trades.startUse(a, actors, true) || trades.drop(a);
  if (kind === 'librarian') return startLibrarianJob(a, actors);
  if (a.s.hasBook) {
    if (!a.s.read && startReaderJob(a, actors)) return true;   // read it on any chair or the desk
    if (startReaderToTable(a, actors)) return true;            // a read book back on the table
    if (startReaderReturn(a, actors)) return true;             // an unread book back on the shelf
    a.s.hasBook = false; a.s.bookPiece = null; a.s.read = false;   // the library went away with the book
    return false;
  }
  if (kind === 'merchant') return startMerchantJob(a, actors);
  // A chef serves and clears before cooking more: one plate at a time to the nearest hall
  // table, then dirty plates back to the kitchen one at a time.
  if (kind === 'chef' && !a.s.hasBook) {
    if (a.s.hasPlate) return startChefCarry(a, actors);   // a plate in hand goes first
    if (startPlateRetrieve(a, actors)) return true;       // clear a used plate from a table
  }
  if (!['guard', 'royal', 'merchant', 'chef', 'blacksmith', 'maid'].includes(kind)) return false;
  // A maid first mops any puddles on the floor; fresh puddles come back over time. While a
  // puddle waits, mopping is the whole pool: the floor comes before tidying, washing, a
  // book or a bow.
  const mopOptions = kind === 'maid' ? findMaidPuddles(actors, a) : [];
  let options = mopOptions.length ? mopOptions : findNpcWork(kind, actors, a);
  // Dirty plates piled up on a kitchen table offer a wash spot; the chef and the maid can
  // both take one, one plate at a time.
  if (!mopOptions.length && (kind === 'chef' || kind === 'maid'))
    options = options.concat(kitchenWashOptions(a, actors, kind));
  // A royal already reads at the library desk; everyone else may take a book instead of their
  // usual work now and then, and may bow before a royal holding court on the throne.
  if (kind !== 'royal' && !mopOptions.length) {
    if (Math.random() < 0.3) {
      options = options.concat(findNpcWork('reader', actors, a,
        (p, raw) => raw.at === 'shelf' && libraryState(p).shelf > 0));
    }
    if (royalOnThrone(actors) && Math.random() < 0.35) {
      options = options.concat(findNpcWork('bow', actors, a));
    }
  }
  if (!options.length) return kind === 'royal' ? startNpcSit(a, actors, 'royal') : false;
  const { spot, cells } = options[Math.floor(Math.random() * options.length)];
  const beside = [spot.x + spot.face[0] * 0.45, spot.z + spot.face[1] * 0.45];
  return beginNpcRoute(a, cells, beside, 'job', { workGoal: spot });
}

// The merchant's rounds. A shop is stocked from a Storage room: fetch one crate, carry it to
// the shop and set it out; when the counter is full, tidy up. A castle with no shop keeps the
// old hall stall, so saves made before shops were added still have work for a merchant.
function routeNpcToSpot(a, { spot, cells }, task) {
  const beside = [spot.x + spot.face[0] * 0.45, spot.z + spot.face[1] * 0.45];
  return beginNpcRoute(a, cells, beside, 'job', { workGoal: { ...spot, task } });
}
function startMerchantJob(a, actors) {
  const shops = findNpcWork('merchant', actors, a, (p, raw) => raw.at === 'shop');
  if (a.s.hasCrate) {
    if (shops.length) return routeNpcToSpot(a, shops[Math.floor(Math.random() * shops.length)], 'deliver');
    a.s.hasCrate = false;                     // the shop went away with the crate
  }
  // Merchants still take the odd book or bow before a royal, as every other townsperson does.
  if (Math.random() < 0.2) {
    const shelves = findNpcWork('reader', actors, a,
      (p, raw) => raw.at === 'shelf' && libraryState(p).shelf > 0);
    if (shelves.length) return routeNpcToSpot(a, shelves[Math.floor(Math.random() * shelves.length)], null);
  }
  if (royalOnThrone(actors) && Math.random() < 0.2) {
    const bows = findNpcWork('bow', actors, a);
    if (bows.length) return routeNpcToSpot(a, bows[Math.floor(Math.random() * bows.length)], null);
  }
  if (shops.length) {
    const need = shops.filter(({ spot }) => shopState(spot.piece).display < SHOP_CAP);
    const stores = need.length
      ? findNpcWork('stock', actors, a, (p, raw) =>
        raw.at === 'stock' && storageState(p).crates > 0)
      : [];
    if (stores.length)
      return routeNpcToSpot(a, stores[Math.floor(Math.random() * stores.length)], 'fetch');
    if (need.length) return routeNpcToSpot(a, need[Math.floor(Math.random() * need.length)], 'display');
    return routeNpcToSpot(a, shops[Math.floor(Math.random() * shops.length)], 'tidy');
  }
  const halls = findNpcWork('merchant', actors, a, (p) => p.t === 'hall');
  const options = halls.length ? halls : findNpcWork('merchant', actors, a);
  if (!options.length) return false;
  return routeNpcToSpot(a, options[Math.floor(Math.random() * options.length)], null);
}

// ---------- chef plate service ----------
// After cooking, a chef carries one plate at a time to the closest reachable hall or home
// table; when not carrying, a used (dirty) plate is picked up from a table and carried back
// to the nearest kitchen table, one at a time.
function startChefCarry(a, actors) {
  return a.s.plateTask === 'return' ? startPlateReturn(a, actors) : startPlateServe(a, actors);
}
const keyTaken = (actors, a, key) =>
  actors.some((o) => o !== a && ((o.s.workGoal || o.s.work) || {}).key === key);
// Walkable rooms of type `t`, nearest first; `table` is the spot to face, `stand` inside.
function tableOptions(a, actors, t, table, keyPrefix, cellPick) {
  const from = [a.s.floor, ...sim.cellOf(a.s.x, a.s.z)], out = [];
  for (const p of sim.pieces) {
    if (p.t !== t || PIECES[p.t].edge) continue;
    const floor = p.y || 0, key = keyPrefix + `${p.x},${p.z},${p.r & 3},${floor}`;
    if (keyTaken(actors, a, key)) continue;
    const tb = table(p), cells0 = footprint(p.t, p.x, p.z, p.r);
    let best = null;
    for (const c of cellPick(cells0)) {
      const cells = npcCells(from, [floor, c.x, c.z]);
      if (!cells) continue;
      const ccx = (c.x + 0.5) * CELL, ccz = (c.z + 0.5) * CELL;
      const dx = tb.x - ccx, dz = tb.z - ccz, len = Math.hypot(dx, dz) || 1;
      const stand = { x: ccx + dx / len * 0.55, z: ccz + dz / len * 0.55 };
      if (!best || cells.length < best.cells.length) best = { cells, stand, face: [dx / len, dz / len] };
    }
    if (!best) continue;
    out.push({ piece: p, floor, key, table: tb, ...best });
  }
  out.sort((x, y) => x.cells.length - y.cells.length ||
    Math.hypot(x.table.x - a.s.x, x.table.z - a.s.z) - Math.hypot(y.table.x - a.s.x, y.table.z - a.s.z));
  return out;
}
const hallOptions = (a, actors, keyPrefix) => {
  const options = tableOptions(a, actors, 'hall', hallTable, keyPrefix, (cells) => cells)
    .concat(tableOptions(a, actors, 'home_dining', hallTable, keyPrefix, (cells) => cells));
  return options.sort((x, y) => x.cells.length - y.cells.length ||
    Math.hypot(x.table.x - a.s.x, x.table.z - a.s.z) -
    Math.hypot(y.table.x - a.s.x, y.table.z - a.s.z));
};
const kitchenOptions = (a, actors, keyPrefix) =>
  tableOptions(a, actors, 'kitchen', kitchenTable, keyPrefix, (cells) => [cells[0]])
    .concat(tableOptions(a, actors, 'home_kitchen', kitchenTable, keyPrefix, (cells) => [cells[0]]))
    .sort((x, y) => x.cells.length - y.cells.length ||
      Math.hypot(x.table.x - a.s.x, x.table.z - a.s.z) -
      Math.hypot(y.table.x - a.s.x, y.table.z - a.s.z));
function startPlateServe(a, actors) {
  const options = hallOptions(a, actors, 'chef-serve:');
  if (!options.length) return false;
  const o = options[0], d = diningState(o.piece), total = plateTotal(d);
  return beginNpcRoute(a, o.cells, [o.stand.x, o.stand.z], 'job', { workGoal: {
    kind: 'chef', task: 'serve', piece: o.piece, floor: o.floor,
    x: o.stand.x, z: o.stand.z, face: o.face, key: o.key,
    plate: plateSlot(o.table, total, total + 1),
  } });
}
function startPlateRetrieve(a, actors) {
  const options = hallOptions(a, actors, 'chef-clear:').filter((o) => diningState(o.piece).dirty > 0);
  if (!options.length) return false;
  const o = options[0], table = o.table;
  return beginNpcRoute(a, o.cells, [o.stand.x, o.stand.z], 'job', { workGoal: {
    kind: 'chef', task: 'retrieve', piece: o.piece, floor: o.floor,
    x: o.stand.x, z: o.stand.z, face: o.face, key: o.key,
    plate: { x: table.x, z: table.z },
  } });
}
function startPlateReturn(a, actors) {
  const options = kitchenOptions(a, actors, 'chef-kitchen:');
  if (!options.length) { a.s.hasPlate = false; a.s.plateTask = null; return false; }   // nowhere to put it back
  const o = options[0];
  return beginNpcRoute(a, o.cells, [o.stand.x, o.stand.z], 'job', { workGoal: {
    kind: 'chef', task: 'return', piece: o.piece, floor: o.floor,
    x: o.stand.x, z: o.stand.z, face: o.face, key: o.key,
    plate: { x: o.table.x, z: o.table.z },
  } });
}

// A kitchen table with dirty plates piled on it offers a wash spot. The chef and the maid
// share the key prefix, so only one of them claims a kitchen's pile at a time; washing
// clears one plate off the pile each time.
function kitchenWashOptions(a, actors, kind) {
  return kitchenOptions(a, actors, 'wash:')
    .filter((o) => kitchenPlateState(o.piece).plates > 0)
    .map((o) => ({ spot: {
      kind, task: 'wash', piece: o.piece, floor: o.floor,
      x: o.stand.x, z: o.stand.z, face: o.face, key: o.key,
    }, cells: o.cells }));
}

function startReaderJob(a, actors) {
  const hasBook = !!a.s.hasBook;
  if (!hasBook) {
    // Without a book, go to a shelf and take one.
    const options = findNpcWork('reader', actors, a, (p, raw) =>
      raw.at === 'shelf' && libraryState(p).shelf > 0);
    if (!options.length) return false;
    const { spot, cells } = options[Math.floor(Math.random() * options.length)];
    const beside = [spot.x + spot.face[0] * 0.45, spot.z + spot.face[1] * 0.45];
    return beginNpcRoute(a, cells, beside, 'job', { workGoal: spot });
  }
  // With a book in hand, read on the library desk first, then any free chair anywhere.
  const options = findNpcWork('reader', actors, a, (p, raw) => raw.at === 'desk')
    .concat(findReadingChairs(actors, a));
  if (!options.length) return false;
  const { spot, cells } = options[Math.floor(Math.random() * options.length)];
  const beside = [spot.x + spot.face[0] * 0.45, spot.z + spot.face[1] * 0.45];
  return beginNpcRoute(a, cells, beside, 'job', { workGoal: spot });
}

// Any free chair or stool anywhere in the castle is a reading chair once you hold a book.
function findReadingChairs(actors, a) {
  const from = [a.s.floor, ...sim.cellOf(a.s.x, a.s.z)], out = [];
  sim.pieces.forEach((p) => {
    const floor = p.y || 0;
    if (PIECES[p.t].edge || !sim.layout(floor)) return;
    for (const raw of seats(p.t, p.x, p.z, p.r, CELL, sim.layout(floor))) {
      if (raw.kind === 'bed' || raw.kind === 'throne') continue;     // not a reading chair
      if (seatTaken(raw)) continue;                                  // someone is on it already
      const spot = { ...raw, floor, piece: p, kind: 'reader', at: 'chair', sit: true,
        key: 'reader-chair:' + raw.key };
      if (actors.some((o) => o !== a && (o.s.workGoal || o.s.work) &&
          (o.s.workGoal || o.s.work).key === spot.key)) continue;
      const [sx, sz] = sim.cellOf(raw.x, raw.z);
      const cells = npcCells(from, [floor, sx, sz]);
      if (cells) out.push({ spot, cells });
    }
  });
  return out;
}

function startLibrarianJob(a, actors) {
  const shelve = findNpcWork('librarian', actors, a, (p) => libraryState(p).table > 0);
  const options = shelve.length ? shelve : findNpcWork('librarian', actors, a);
  if (!options.length) return false;
  const { spot, cells } = options[Math.floor(Math.random() * options.length)];
  const beside = [spot.x + spot.face[0] * 0.45, spot.z + spot.face[1] * 0.45];
  const task = libraryState(spot.piece).table > 0 ? 'shelve' : null;
  return beginNpcRoute(a, cells, beside, 'job', { workGoal: { ...spot, task } });
}

function startReaderReturn(a, actors) {
  const piece = a.s.bookPiece && sim.pieces.includes(a.s.bookPiece) ? a.s.bookPiece : null;
  const options = findNpcWork('reader', actors, a,
    (p, raw) => raw.at === 'shelf' && (!piece || p === piece));
  if (!options.length) return false;
  const { spot, cells } = options[Math.floor(Math.random() * options.length)];
  const beside = [spot.x + spot.face[0] * 0.45, spot.z + spot.face[1] * 0.45];
  return beginNpcRoute(a, cells, beside, 'job', { workGoal: { ...spot, task: 'return', piece: spot.piece } });
}

// A read book is carried back to the library table, where the librarian picks it up.
function startReaderToTable(a, actors) {
  const options = findNpcWork('reader', actors, a, (p, raw) => raw.at === 'table');
  if (!options.length) return false;
  const { spot, cells } = options[Math.floor(Math.random() * options.length)];
  const beside = [spot.x + spot.face[0] * 0.45, spot.z + spot.face[1] * 0.45];
  return beginNpcRoute(a, cells, beside, 'job', { workGoal: { ...spot, task: 'return-to-table', piece: spot.piece } });
}
function beginNpcJob(a, spot) {
  if (spot.trade) return trades.begin(a, spot);
  const floor = spot.floor == null ? a.s.floor : spot.floor;
  if (spot.kind === 'librarian' && spot.piece && libraryState(spot.piece).table > 0) {
    spot = { ...spot, task: 'shelve' };          // a book arrived while the librarian walked over
  }
  const isReader = spot.kind === 'reader' && a.npc.t !== 'librarian';
  const isTake = isReader && spot.at === 'shelf' && !a.s.hasBook;
  const isShelve = spot.kind === 'librarian' && spot.task === 'shelve';
  // Chef plate service: placing, clearing or returning a plate is a short, one-off task and
  // chains straight into the next; cooking itself keeps its full work time.
  const chefPlate = spot.kind === 'chef' && !!spot.task && a.npc.t === 'chef';
  // Washing one plate at the kitchen table is a short, fixed chore for either cleaner.
  const washing = spot.task === 'wash' && (a.npc.t === 'chef' || a.npc.t === 'maid') &&
    (spot.kind === 'chef' || spot.kind === 'maid');
  // A maid mopping a puddle spends a fixed time on it.
  const mopping = spot.kind === 'maid' && !!spot.puddle && a.npc.t === 'maid';
  // Merchant stock: fetching a crate, carrying it to the shop and setting it out are short
  // steps; tidying the counter is ordinary work.
  const merchantFetch = spot.kind === 'stock' && spot.task === 'fetch' && a.npc.t === 'merchant';
  const merchantStep = (spot.kind === 'merchant' && !!spot.task && a.npc.t === 'merchant') ||
    merchantFetch;
  Object.assign(a.s, {
    mode: spot.sit ? 'sit' : 'work', job: merchantStep ? 'merchant' : spot.kind, jobKind: spot.kind,
    timer: isTake ? 1.4 + Math.random() * 0.6 :
      isReader ? 4.5 + Math.random() * 2 : isShelve ? 2.5 + Math.random() * 1.5 :
        washing ? 3 + Math.random() * 1.5 :
          chefPlate ? 1.4 + Math.random() * 0.4 :
            merchantStep ? 1.2 + Math.random() * 0.5 : mopping ? MOP_TIME : 6 + Math.random() * 4,
    work: spot,
    seat: spot.sit ? spot : null, sitDir: spot.sit ? spot.face : null,
    cell: sim.cellOf(spot.x, spot.z), floor,
    workGoal: null, seatGoal: null, intent: null,
    jobCool: washing ? 2 + Math.random() * 3 :
      isReader || isShelve ? 2 + Math.random() * 2 :
        chefPlate ? 0 : merchantStep ? 2 + Math.random() * 3 : 10 + Math.random() * 8,
  });
  if (isTake) {
    const lib = libraryState(spot.piece);
    if (lib.shelf > 0) { lib.shelf--; a.s.hasBook = true; a.s.bookPiece = spot.piece; a.s.read = false; }
    else { Object.assign(a.s, { mode: 'idle', timer: 0.5 + Math.random(), work: null, job: null, jobKind: null }); return; }
  }
  if (merchantFetch) {
    const st = spot.piece && sim.pieces.includes(spot.piece) ? storageState(spot.piece) : null;
    if (st && st.crates > 0) { st.crates--; a.s.hasCrate = true; }
    else { Object.assign(a.s, { mode: 'idle', timer: 0.5 + Math.random(), work: null, job: null, jobKind: null }); return; }
  }
  faceNpc(a.s, spot.face[0], spot.face[1], 1);
}

function finishNpcWork(a) {
  const s = a.s, spot = s.work;
  if (spot && spot.trade) return trades.finish(a);
  if (spot && spot.kind === 'reader' && a.npc.t !== 'librarian') {
    if (s.hasBook && spot.task === 'return') {
      // an unread book carried back to the shelf it came from
      const piece = spot.piece || s.bookPiece;
      if (piece && sim.pieces.includes(piece))
        libraryState(piece).shelf = Math.min(15, libraryState(piece).shelf + 1);
      s.hasBook = false; s.bookPiece = null; s.read = false;
    } else if (s.hasBook && spot.task === 'return-to-table') {
      // a read book is put on the library table by hand for the librarian
      const piece = spot.piece || s.bookPiece;
      if (piece && sim.pieces.includes(piece))
        libraryState(piece).table = Math.min(15, libraryState(piece).table + 1);
      s.hasBook = false; s.bookPiece = null; s.read = false;
    } else if (s.hasBook && !(spot.at === 'shelf' && !spot.task)) {
      // reading done on any chair or the desk; keep the book in hand to put back yourself
      s.read = true;
      trades.heartAt(s.x, s.z, s.floor, 'a good book');
    }
    // a book just taken from the shelf stays in hand, unread
  } else if (spot && spot.kind === 'librarian' && spot.task === 'shelve') {
    const lib = libraryState(spot.piece);
    if (lib.table > 0) { lib.table--; lib.shelf = Math.min(15, lib.shelf + 1); }
  } else if (spot && spot.kind === 'maid' && spot.task === 'wash' && a.npc.t === 'maid') {
    const k = spot.piece && sim.pieces.includes(spot.piece) ? kitchenPlateState(spot.piece) : null;
    if (k && k.plates > 0) k.plates--;                 // one plate scrubbed clean and put away
  } else if (spot && spot.kind === 'blacksmith' && a.npc.t === 'blacksmith') {
    trades.forged(spot.piece);                         // a new sword for the rack
  } else if (spot && spot.kind === 'maid' && spot.puddle && a.npc.t === 'maid') {
    removePuddle(spot.key);                            // mopped up
  } else if (spot && spot.kind === 'chef' && a.npc.t === 'chef') {
    // Chef plate service. Cooking produces a plate in hand; serving it onto a table,
    // clearing a used one off, putting it back in the kitchen, or washing one off the
    // kitchen pile each resolve one plate.
    if (spot.task === 'wash') {
      const k = spot.piece && sim.pieces.includes(spot.piece) ? kitchenPlateState(spot.piece) : null;
      if (k && k.plates > 0) k.plates--;   // one plate scrubbed clean and put away
    } else if (!spot.task) { s.hasPlate = true; s.plateTask = 'serve'; }
    else if (spot.task === 'serve' && s.hasPlate) {
      if (spot.piece && sim.pieces.includes(spot.piece)) diningState(spot.piece).clean++;
      s.hasPlate = false; s.plateTask = null;
    } else if (spot.task === 'retrieve') {
      const d = spot.piece && sim.pieces.includes(spot.piece) ? diningState(spot.piece) : null;
      if (d && d.dirty > 0) { d.dirty--; s.hasPlate = true; s.plateTask = 'return'; }
    } else if (spot.task === 'return' && s.hasPlate) {
      if (spot.piece && sim.pieces.includes(spot.piece)) kitchenPlateState(spot.piece).plates++;
      s.hasPlate = false; s.plateTask = null;
    }
  } else if (spot && (spot.kind === 'merchant' || spot.kind === 'stock') && a.npc.t === 'merchant') {
    // A crate carried in from the stock room goes onto the counter; without a crate (a shop
    // with no store room) the merchant still sets goods out from the back.
    if (spot.task === 'deliver' && s.hasCrate) {
      if (spot.piece && sim.pieces.includes(spot.piece) && spot.piece.t === 'shop')
        shopState(spot.piece).display = Math.min(SHOP_CAP, shopState(spot.piece).display + 1);
      s.hasCrate = false;
    } else if (spot.task === 'display' && spot.piece && sim.pieces.includes(spot.piece) &&
        spot.piece.t === 'shop') {
      shopState(spot.piece).display = Math.min(SHOP_CAP, shopState(spot.piece).display + 1);
    }
  }
  Object.assign(s, { mode: 'idle', timer: 0.5 + Math.random(), work: null, job: null, jobKind: null, intent: null });
}

// ---------- doing the job by hand ----------
// Castle life walks each role to a work spot on its own. When you play as one of them you
// walk there yourself and press E by the fixture: the stove, the shop counter, the throne,
// the library shelves or its desk, or the armoury's anvil. Tidying and keeping watch need
// no fixture, so those two jobs get a button instead.
const PLAYER_TASKS = {
  maid: { label: 'Tidy up', kind: 'maid', self: true },
  guard: { label: 'Keep watch', kind: 'guard', self: true },
  chef: { label: 'Stir the pot', kind: 'chef', room: ['kitchen', 'home_kitchen'], place: 'stove', away: 'The stove is in a kitchen', where: 'A chef needs a kitchen with a stove' },
  merchant: { label: 'Set out goods', kind: 'merchant', room: ['shop', 'hall'], place: 'counter', away: 'The counter is in a shop', where: 'A merchant needs a shop or a hall stall' },
  royal: { label: 'Hold court', kind: 'royal', room: 'throne_room', place: 'throne', away: 'The throne is in a throne room', where: 'A royal holds court on a throne' },
  librarian: { label: 'Shelve books', kind: 'librarian', room: 'library', place: 'shelves', away: 'The shelves are in a library', where: 'A librarian needs a library' },
  blacksmith: { label: 'Work the anvil', kind: 'blacksmith', room: 'armoury', place: 'anvil', away: 'The anvil is in an armoury', where: 'A blacksmith needs an armoury with an anvil' },
};
const TASK_REACH = 2.2;        // how close the figure must stand to touch the fixture
const GREETINGS = {            // what someone says when you walk up and press E
  maid: 'At your service.',
  guard: 'All quiet on this floor.',
  royal: 'You may approach.',
  merchant: 'Have a look at my goods.',
  chef: 'Something good is cooking.',
  librarian: 'Do return books to the shelf.',
  blacksmith: 'Mind the sparks.',
  baker: 'Fresh bread, still warm!',
  farmer: 'The wheat is coming on nicely.',
  innkeeper: 'Pull up a stool, friend.',
  tailor: 'That hat would suit you.',
  bard: 'Shall I play you a tune?',
  toymaker: 'Mind the shavings, little one.',
  child: 'Will you play with me?',
  gardener: 'The roses are coming up lovely.',
  painter: 'Hold still, I am painting you.',
  builder: 'Another cottage going up!',
};
const TASK_TIME = 3;           // seconds of stirring, bowing, shelving or hammering
const TAKE_TIME = 1.4;         // taking or returning a library book is quicker than reading one
const EAT_TIME = 4;            // seconds a seated diner spends eating a served plate
const SEAT_DROP = 0.22;        // how far the hips sink into a chair, as on the townsfolk
// The royal role is the only noble here: one king, queen, duke or baron may sit on a throne.
const isNoble = (npc) => !!npc && npc.t === 'royal';

// The player's cell is the room they are in; a spot behind the wall does not count even if
// it is close by. A person can work anywhere in the room they can see the fixture in.
function inPlayerRoom(p) {
  if ((p.y || 0) !== sim.player.level) return false;
  const [cx, cz] = sim.cellOf(sim.player.x, sim.player.z);
  return footprint(p.t, p.x, p.z, p.r).some((c) => c.x === cx && c.z === cz);
}
function nearestTaskSpot(kind, room, only = null) {
  const P = sim.player;
  const inRoom = (t) => !room || (Array.isArray(room) ? room.includes(t) : t === room);
  let best = null;
  for (const p of sim.pieces) {
    if (!inRoom(p.t)) continue;
    if (!inPlayerRoom(p)) continue;
    for (const raw of workspots(p.t, p.x, p.z, p.r, CELL, sim.layout(p.y || 0))) {
      if (raw.kind !== kind || (only && !only(raw))) continue;
      const d = Math.hypot(P.x - raw.x, P.z - raw.z);
      if (!best || d < best.d) best = { ...raw, floor: p.y || 0, piece: p, d };
    }
  }
  return best;
}
// The nearest puddle on the player's own storey, for a maid to mop; distance like tasks.
function nearestPuddle() {
  if (!heroNpc || heroNpc.t !== 'maid') return null;
  const P = sim.player;
  let best = null;
  for (const q of puddles) {
    if (q.floor !== P.level) continue;
    const x = (q.x + 0.5) * CELL, z = (q.z + 0.5) * CELL;
    const d = Math.hypot(P.x - x, P.z - z);
    if (!best || d < best.d)
      best = { x, z, y: 0, face: [0, -1], kind: 'maid', puddle: true, floor: q.floor, cell: [q.x, q.z], key: puddleKey(q), d };
  }
  return best;
}
// A free seat in the room the figure stands in, within arm's reach. Beds are for sleeping
// and the throne is a noble's chair; `only` narrows the offer to one kind of seat.
function playerSeatTarget(only = null) {
  if (!heroNpc || ui.task) return null;
  const P = sim.player;
  let best = null;
  for (const p of sim.pieces) {
    if (!inPlayerRoom(p)) continue;
    for (const raw of seats(p.t, p.x, p.z, p.r, CELL, sim.layout(p.y || 0))) {
      if (raw.kind === 'bed' || (only && raw.kind !== only)) continue;
      if (raw.kind === 'throne' && !isNoble(heroNpc)) continue;
      if (seatTaken(raw)) continue;
      const d = Math.hypot(P.x - raw.x, P.z - raw.z);
      if (d <= TASK_REACH && (!best || d < best.d))
        best = { ...raw, floor: p.y || 0, piece: p, d };
    }
  }
  return best;
}
// A townsperson close enough to greet on the player's own storey. The copy you are wearing
// is frozen while you play as them, so it is never offered as someone to talk to.
function talkTarget() {
  if (!heroNpc || ui.task || ui.seat) return null;
  const P = sim.player;
  let best = null;
  for (const a of npcActors()) {
    if (a.npc === heroNpc) continue;
    const s = a.s;
    if (s.floor !== P.level || (s.mode !== 'idle' && s.mode !== 'sit')) continue;
    if (s.partner || s.heldBy || s.jobKind === 'trade' || s.carry) continue;   // busy at a trade, or with a loaf in hand
    const d = Math.hypot(P.x - s.x, P.z - s.z);
    if (d <= TASK_REACH && (!best || d < best.d)) best = { npc: a.npc, s };
  }
  return best;
}
const seatLabel = (seat) => seat.kind === 'throne' ? 'Sit on the throne' : 'Sit';
const sameSeat = (seat, x, z) => !!seat && Math.abs(seat.x - x) < 0.2 && Math.abs(seat.z - z) < 0.2;
// Someone already sitting or walking to a seat, or the player resting on it, keeps it.
function seatTaken(seat) {
  return sameSeat(ui.seat, seat.x, seat.z) ||
    npcActors().some(({ s }) => sameSeat(s.seat || s.seatGoal, seat.x, seat.z) ||
      (!!s.workGoal && !!s.workGoal.sit && sameSeat(s.workGoal, seat.x, seat.z)));   // a tailor on the way to the stool
}

function syncTaskButton() {
  const btn = $('btn-task');
  const task = ui.mode === 'walk' && heroNpc ? PLAYER_TASKS[heroNpc.t] : null;
  const show = !!(task && task.self);
  btn.hidden = !show;
  if (!show) return;
  btn.disabled = !!ui.task;
  btn.textContent = ui.task && ui.task.kind === task.kind ? task.label + '…' : task.label;
  btn.title = `${task.label} (E)`;
}
function beginPlayerTask(kind, spot, label, intent = null) {
  const s = heroNpc ? npcState(heroNpc) : null;
  if (kind === 'trade') {
    const t = s && trades.beginPlayer(intent || { spot, label }, s);
    if (!t) { toast('Nothing left here'); return false; }
    ui.task = t;
    const dx = spot.x - sim.player.x, dz = spot.z - sim.player.z;
    if (Math.abs(dx) + Math.abs(dz) > 1e-4) sim.player.yaw = Math.atan2(dx, -dz);
    sfx('pop'); syncTaskButton(); syncPrompt();
    return true;
  }
  const task = { kind, spot, label, timer: TASK_TIME, time: 0 };
  if (kind === 'librarian' && spot && spot.piece) {
    task.shelve = sim.pieces.includes(spot.piece) && libraryState(spot.piece).table > 0;
  } else if (kind === 'eat') {
    // Seated at a hall or home dining table with a served plate: eat it, then leave it dirty for a chef.
    const piece = spot && spot.piece;
    if (!piece || !sim.pieces.includes(piece)) return false;
    const d = diningState(piece);
    if (d.clean <= 0) { toast('Nothing served yet'); return false; }
    d.clean--; d.eating++; task.plate = piece; task.timer = EAT_TIME;
  } else if (kind === 'reader') {
    // A book is taken from a shelf; reading can happen on any chair or at the library
    // desk; a read book is put back by hand on the library table (or an unread one on
    // the shelf), never automatically. `at` keeps taking, reading and putting back apart.
    const at = spot && spot.at;
    if (at === 'shelf') {
      if (s.hasBook) { task.returning = 'shelf'; }                 // carried back to the shelf
      else if (libraryState(spot.piece).shelf > 0) { libraryState(spot.piece).shelf--; s.hasBook = true; s.bookPiece = spot.piece; s.read = false; task.taking = true; }
      else { toast('No books left on the shelf'); return false; }
      task.timer = TAKE_TIME;
    } else if (at === 'table') {
      if (!s.hasBook) { toast('Take a book from the shelf first'); return false; }
      task.returning = 'table';                                     // put a read book down for the librarian
      task.timer = TAKE_TIME;
    } else {
      if (!s.hasBook) { toast('Take a book from the shelf first'); return false; }   // read on any chair or at the desk
      task.reading = true;
      task.timer = TASK_TIME;
    }
  }
  ui.task = task;
  if (spot && spot.x != null && spot.z != null) {
    const dx = spot.x - sim.player.x, dz = spot.z - sim.player.z;
    if (Math.abs(dx) + Math.abs(dz) > 1e-4) sim.player.yaw = Math.atan2(dx, -dz);
  }
  sfx('pop');
  syncTaskButton();
  syncPrompt();
  return true;
}
function cancelPlayerTask() {
  if (!ui.task) return;
  if (ui.task.kind === 'trade' && heroNpc) trades.cancelPlayer(ui.task, npcState(heroNpc));
  // A cancelled meal returns the plate to the table.
  if (ui.task.kind === 'eat' && ui.task.plate && sim.pieces.includes(ui.task.plate)) {
    const d = diningState(ui.task.plate);
    if (d.eating > 0) d.eating--;
    d.clean++;
  }
  ui.task = null;
  syncTaskButton();
  syncPrompt();
}
// Sitting down is a rest, not a job: it lasts until E or a step stands the figure up.
function sitPlayerDown(seat) {
  if (ui.task) return false;
  ui.seat = seat;
  const P = sim.player;
  P.x = seat.x; P.z = seat.z;
  const yaw = Math.atan2(seat.face[0], -seat.face[1]);
  P.yaw = yaw; ui.yaw = yaw;
  sfx('pop');
  syncPrompt();
  return true;
}
function standPlayerUp() {
  if (!ui.seat) return false;
  ui.seat = null;
  syncPrompt();
  return true;
}
function finishPlayerTask() {
  const task = ui.task;
  if (!task) return;
  const s = heroNpc ? npcState(heroNpc) : null;
  const piece = task.spot && task.spot.piece;
  if (s && task.kind === 'trade') trades.finishPlayer(task, s, heroNpc, sim.player);
  else if (s && task.kind === 'reader' && s.hasBook) {
    const lib = piece && sim.pieces.includes(piece) ? libraryState(piece) : null;
    if (task.returning === 'shelf') {
      if (lib) { lib.shelf = Math.min(15, lib.shelf + 1); toast('Book back on the shelf'); }
      s.hasBook = false; s.bookPiece = null; s.read = false;
    } else if (task.returning === 'table') {
      if (lib) { lib.table = Math.min(15, lib.table + 1); toast('Book left on the table'); }
      s.hasBook = false; s.bookPiece = null; s.read = false;
    } else if (task.reading) {
      // reading done on any chair or at the desk; keep the book in hand to put back yourself
      s.read = true; toast('Read the book'); trades.heartAt(sim.player.x, sim.player.z, sim.player.level, 'a good book');
    }
    // a book just taken from the shelf stays in hand, unread
  } else if (task.kind === 'librarian' && task.shelve && piece && sim.pieces.includes(piece)) {
    const lib = libraryState(piece);
    if (lib.table > 0) { lib.table--; lib.shelf = Math.min(15, lib.shelf + 1); toast('Book back on the shelf'); }
  } else if (task.kind === 'eat' && task.plate && sim.pieces.includes(task.plate)) {
    // finished eating: the plate is left dirty on the table for a chef to clear
    const d = diningState(task.plate);
    if (d.eating > 0) d.eating--;
    d.dirty++; toast('Ate'); trades.heartAt(sim.player.x, sim.player.z, sim.player.level, 'a good meal');
  } else if (task.kind === 'maid' && task.spot && task.spot.puddle) {
    removePuddle(task.spot.key); toast('Mopped up');
  } else if (task.kind === 'blacksmith' && piece) {
    trades.forged(piece); toast('A new sword for the rack');
  }
  if (task.kind === 'reader' || task.kind === 'librarian') syncLibraryBooksAll();
  if (task.kind === 'eat') syncPlatesAll();
  ui.task = null;
  syncTaskButton();
  syncPrompt();
}
function advancePlayerTask(dt) {
  const task = ui.task;
  if (!task) return;
  task.time += dt;
  task.timer -= dt;
  if (task.timer <= 0) finishPlayerTask();
}
// The switch the figure could pull, without pulling it, so the prompt can point it out.
function nearestSecret() {
  const P = sim.player;
  let best = null;
  for (const p of sim.pieces) {
    if (!PIECES[p.t].secret || p.found || (p.y || 0) !== P.level) continue;
    const s = secretInfo(p, CELL);
    if (!s) continue;
    const d = Math.hypot(P.x - s.x, P.z - s.z);
    if (d <= s.radius && (!best || d < best.d)) best = { x: s.x, z: s.z, d };
  }
  return best;
}
// Which way the figure is facing right now: where the camera is looking and which way the
// body is turned. Used to pick among several prompts in reach.
function facingYaws() {
  const ys = [ui.yaw];
  if (Number.isFinite(sim.player.yaw)) ys.push(sim.player.yaw);
  return ys;
}
// How squarely `at` (a world x/z) lies ahead; smaller is more directly faced.
function facingScore(at) {
  const P = sim.player;
  const dx = at[0] - P.x, dz = at[1] - P.z;
  const len = Math.hypot(dx, dz);
  if (len < 1e-4) return -2;                    // standing right on it
  let best = -Infinity;
  for (const yaw of facingYaws()) {
    const cos = (Math.sin(yaw) * dx - Math.cos(yaw) * dz) / len;
    if (cos > best) best = cos;
  }
  return -best;
}
// When several on-screen prompts could be shown, pick the one for the object being looked
// at. Everything else keeps its existing order, which breaks ties. `at` is the world x/z of
// the object in question; a prompt with no object in the world keeps its order and never
// wins over one that is faced.
function pickPrompt(cands) {
  if (!cands.length) return null;
  return cands
    .map((c, i) => ({ c, i, s: c.at ? facingScore(c.at) : Infinity }))
    .sort((a, b) => (a.s - b.s) || (a.i - b.i))
    .map((x) => x.c)[0];
}
// What pressing E by hand would do right now, if anything: stand up, sit down, the role's
// fixture or a library desk. Objectless jobs are not offered here; their button is always on
// screen. `at` names the object a prompt belongs to so pickPrompt can prefer the one faced.
function playerIntents() {
  const out = [];
  if (ui.mode !== 'walk' || !heroNpc || ui.task) return out;
  if (ui.seat) {
    // Reading on any chair: with an unread book in hand, sit down then press E to read.
    if (heroNpc.t !== 'librarian') {
      const s = npcState(heroNpc);
      if (s.hasBook && !s.read)
        out.push({ type: 'task', kind: 'reader', spot: null, label: 'Read a book', at: [ui.seat.x, ui.seat.z] });
    }
    // Seated at a hall or home dining table with a served plate: eat it.
    const table = hallTableForSeat(ui.seat);
    if (table && diningState(table).clean > 0) {
      const t = hallTable(table);
      out.push({ type: 'task', kind: 'eat', spot: { piece: table }, label: 'Eat', at: [t.x, t.z] });
    }
    out.push({ type: 'stand', label: 'Stand up' });
    return out;
  }
  // A royal holds court from the throne, so their seat is offered ahead of the standing job.
  if (isNoble(heroNpc)) {
    const throne = playerSeatTarget('throne');
    if (throne) out.push({ type: 'sit', seat: throne, label: seatLabel(throne), at: [throne.x, throne.z] });
  }
  const role = PLAYER_TASKS[heroNpc.t];
  if (role && !role.self) {
    const found = nearestTaskSpot(role.kind, role.room);
    if (found && found.d <= TASK_REACH)
      out.push({ type: 'task', kind: role.kind, spot: found, label: role.label, at: [found.x, found.z] });
  }
  // The town's workshops: bake, pour, sew, tend, play; and buy a loaf, have a mug, try a hat.
  out.push(...trades.playerIntents(heroNpc, npcState(heroNpc), (sp) => {
    const P = sim.player;
    if (sp.floor !== P.level || Math.hypot(P.x - sp.x, P.z - sp.z) > TASK_REACH) return false;
    return PIECES[sp.piece.t].deco || inPlayerRoom(sp.piece);
  }));
  // Anyone but the librarian can take a book from the shelves, read it on any chair or the
  // library desk, then carry it back to the library table (or an unread book to the shelf).
  if (heroNpc.t !== 'librarian') {
    const s = npcState(heroNpc);
    const shelf = nearestTaskSpot('reader', 'library', (spot) => spot.at === 'shelf');
    const desk = nearestTaskSpot('reader', 'library', (spot) => spot.at === 'desk');
    const table = nearestTaskSpot('reader', 'library', (spot) => spot.at === 'table');
    const nearShelf = shelf && shelf.d <= TASK_REACH ? shelf : null;
    const nearDesk = desk && desk.d <= TASK_REACH ? desk : null;
    const nearTable = table && table.d <= TASK_REACH ? table : null;
    if (s.hasBook) {
      // an unread book can be carried back to the shelf it came from
      if (!s.read && nearShelf && (!nearDesk || nearShelf.d <= nearDesk.d))
        out.push({ type: 'task', kind: 'reader', spot: nearShelf, label: 'Return the book', at: [nearShelf.x, nearShelf.z] });
      // the library desk is always a reading spot; reading on any chair is handled while seated
      if (!s.read && nearDesk)
        out.push({ type: 'task', kind: 'reader', spot: nearDesk, label: 'Read a book', at: [nearDesk.x, nearDesk.z] });
      // a read book goes back on the library table by hand, for the librarian
      if (s.read && nearTable)
        out.push({ type: 'task', kind: 'reader', spot: nearTable, label: 'Put the book on the table', at: [nearTable.x, nearTable.z] });
    } else if (nearShelf && libraryState(nearShelf.piece).shelf > 0) {
      out.push({ type: 'task', kind: 'reader', spot: nearShelf, label: 'Take a book', at: [nearShelf.x, nearShelf.z] });
    }
  }
  // A neighbour in arm's reach is greeted before an optional chair — the chair is still
  // there after the chat — but the fixture or a book already in hand still wins, so a cook
  // or a reader is never interrupted by company.
  const talk = talkTarget();
  if (talk) {
    out.push({ type: 'talk', npc: talk.npc, label: 'Talk', at: [talk.s.x, talk.s.z] });
  } else {
    const seat = playerSeatTarget();
    if (seat) out.push({ type: 'sit', seat, label: seatLabel(seat), at: [seat.x, seat.z] });
  }
  // A maid mops a puddle on the floor within arm's reach; book work and a neighbour win.
  const puddle = nearestPuddle();
  if (puddle && puddle.d <= TASK_REACH)
    out.push({ type: 'task', kind: 'maid', spot: puddle, label: 'Mop up', at: [puddle.x, puddle.z] });
  if (role && role.self) out.push({ type: 'task', kind: role.kind, spot: null, label: role.label });
  return out;
}
function playerIntent() {
  return pickPrompt(playerIntents());
}
// A small pill by the bottom of the screen names whatever E would use. It is a button too,
// so a tap on it works on a touch screen, and it only changes the page when the text does.
let promptText = '';
function syncPrompt() {
  const found = ui.mode === 'walk' && !ui.task && !ui.seat ? nearestSecret() : null;
  const target = found ? { label: 'Pull the switch' } : playerIntent();
  const text = target ? (touchy() ? target.label : `E \u00b7 ${target.label}`) : '';
  if (text === promptText) return;
  promptText = text;
  const el = $('lr-prompt');
  el.hidden = !text;
  el.textContent = text;
  el.title = text ? `${target.label} (E)` : '';
}
// A greeting is a small pause, not a job. The other person stops in place and turns to face
// you, exactly like one townsperson meeting another (mode 'talk'), speaks in their own voice,
// then stands back and keeps their place in castle life. Here the partner is the player.
function playerTalk(npc) {
  const actor = npcActors().find((a) => a.npc === npc);
  if (!actor) return false;
  const s = actor.s;
  Object.assign(s, {
    mode: 'talk', timer: 4 + Math.random() * 2,
    partner: heroNpc, partnerPlayer: true,
    meet: null, heldBy: null, intent: null, seatGoal: null,
  });
  faceNpc(s, sim.player.x - s.x, sim.player.z - s.z, 1);
  toast(`${npcLabel(npc)}: "${GREETINGS[npc.t] || GREETINGS.maid}"`);
  return true;
}
// E (and a tap in walk mode) first stands the figure up or works a hidden switch, then
// greets a neighbour, works the played person's job or takes a free seat. A fixture job says
// where to find the fixture when the figure is not near it.
function tryPlayerTask() {
  if (ui.mode !== 'walk' || !heroNpc || ui.task) return false;
  const intent = playerIntent();
  if (intent) {
    if (intent.type === 'stand') return standPlayerUp();
    if (intent.type === 'sit') return sitPlayerDown(intent.seat);
    if (intent.type === 'talk') return playerTalk(intent.npc);
    return beginPlayerTask(intent.kind, intent.spot, intent.label, intent);
  }
  const role = PLAYER_TASKS[heroNpc.t];
  if (!role) {
    const where = trades.where(heroNpc.t);
    if (where) { toast(where); return true; }
    return false;
  }
  if (!role.self) {
    const found = nearestTaskSpot(role.kind, role.room);
    if (found) { toast(`Stand closer to the ${role.place}`); return true; }
  }
  if (heroNpc.t !== 'librarian') {
    const s = npcState(heroNpc);
    const shelf = nearestTaskSpot('reader', 'library', (spot) => spot.at === 'shelf');
    const desk = nearestTaskSpot('reader', 'library', (spot) => spot.at === 'desk');
    if (shelf && shelf.d <= TASK_REACH) { toast('No books left on the shelf'); return true; }
    if (desk && desk.d <= TASK_REACH) { toast('Take a book from the shelf first'); return true; }
    if (shelf || desk) {
      toast(s.hasBook ? 'Stand closer to the shelves or the desk' : 'Stand closer to the shelves');
      return true;
    }
  }
  if (role.self) return beginPlayerTask(role.kind, null, role.label);
  // The fixture exists on this storey but in another room: say which room it is in.
  const there = sim.pieces.some((p) => (Array.isArray(role.room) ? role.room.includes(p.t) : p.t === role.room) &&
    (p.y || 0) === sim.player.level);
  toast(there ? role.away : role.where);
  return true;
}
function pressAction() {
  if (ui.mode !== 'walk') return false;
  if (ui.task) return true;                    // already busy with the job
  if (ui.seat) {
    // Reading on any chair is offered before standing up; otherwise E gets you up.
    const intent = playerIntent();
    if (intent && intent.type === 'task') return tryPlayerTask();
    return standPlayerUp();
  }
  if (sim.interact() >= 0) return true;
  if (tryPlayerTask()) return true;
  toast(heroNpc ? 'Nothing to do here' : 'No switch within reach');
  return false;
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
  for (const one of [a, b]) { endNpcEating(one.s, false); Object.assign(one.s, {
    mode: 'talk', timer: 4 + Math.random() * 2,
    partner: one === a ? b.npc : a.npc, partnerPlayer: false,
    meet: null, heldBy: null, intent: null, seatGoal: null,
  }); }
}
function endNpcTalk(a) {
  // A chat that cut into a trade ends it: nobody is left owning a stool or a work spot.
  if (a.s.jobKind === 'trade') Object.assign(a.s, { seat: null, sitDir: null, work: null, job: null, jobKind: null });
  Object.assign(a.s, { mode: 'idle', partner: null, partnerPlayer: false, meet: null, heldBy: null,
    timer: 0.8 + Math.random() * 1.5, talkCool: 6 + Math.random() * 4 });
}

// ---------- bedtime ----------
// Villagers and merchants have homes beyond the plate; kings, queens, dukes, barons,
// guards, chefs, librarians and blacksmiths bed down inside. A person's night state is view detail like any other
// walk, so none of this changes the sim's npc { x, z, r } data.
const goesHome = (npc) => npc.t === 'merchant';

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
  dropNpcBook(a);
  const from = [a.s.floor, ...sim.cellOf(a.s.x, a.s.z)];
  const doors = outsideDoors().filter((d) => npcCells(from, [0, d.x, d.z]));
  if (!doors.length) return false;
  const exit = doors[Math.floor(Math.random() * doors.length)];
  return beginNpcRoute(a, npcCells(from, [0, exit.x, exit.z]), null, 'leave', { exit });
}
function beginNpcSleep(a, seat) {
  const floor = seat && seat.floor != null ? seat.floor : a.s.floor;
  endNpcEating(a.s, false);
  Object.assign(a.s, {
    mode: 'sleep', timer: 0, seat: seat || null, sitDir: seat ? seat.face : null,
    cell: seat ? sim.cellOf(seat.x, seat.z) : a.s.cell.slice(), floor,
    seatGoal: null, intent: null, sleep: 0, work: null, workGoal: null, job: null, jobKind: null,
  });
  if (seat) faceNpc(a.s, seat.face[0], seat.face[1], 1);
  dropNpcBook(a);
  dropNpcCrate(a);
  trades.drop(a);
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
      if (seatTaken(seat)) return;                   // one sleeper to a bed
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
    mode: 'idle', timer: 0.6 + Math.random(), partner: null, partnerPlayer: false, meet: null, heldBy: null,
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
  a.s.floor = 0;                                // they come back in through a ground-floor Arch
  faceNpc(a.s, inside[0] - out[0], inside[1] - out[1], 1);
  Object.assign(a.s, {
    mode: 'walk', path: [{ x: inside[0], z: inside[1], floor: 0 }], leg: 0, intent: 'returnEntry', exit,
    fromCell: null, seat: null, seatGoal: null, sitDir: null, sleep: 0,
    work: null, workGoal: null, job: null, jobKind: null,
  });
  beginNpcLeg(a.s, { x: inside[0], z: inside[1] });   // a leg goes to an {x, z}, not an [x, z]
}
function syncNpcNight(a, actors) {
  const s = a.s, night = isNight(), was = s.night;
  if (was !== night) {
    s.night = night;
    if (night) {
      if (s.intent === 'returnEntry') return;   // let them get back in first; they then sleep
      if (s.mode === 'talk') return;          // don't interrupt a chat to go to bed
      if (goesHome(a.npc) && startNpcLeave(a)) return;
      // Only a merchant heads out at night; everyone else beds down inside.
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
  if (night && !travelling && s.mode !== 'sleep' && s.mode !== 'away' && s.mode !== 'talk') startNpcSleep(a, actors);
}

// A day/night change syncs everyone's night state at once, not only on the next animation frame.
function syncNpcNights(actors = npcActors().filter((a) => a.npc !== heroNpc)) {
  actors.forEach((a) => syncNpcNight(a, actors));
}
function animateNpcs(dt) {
  if (!(dt > 0)) return;
  // Puddles form on the floor over time; a maid mops them. Tick regardless of who is about.
  puddleTimer -= dt;
  if (puddleTimer <= 0) { puddleTimer = PUDDLE_INTERVAL + Math.random() * 5; spawnPuddle(); }
  // Shops sell an item and stores receive a delivery now and then, even while nobody works.
  tickShops(dt);
  const actors = npcActors().filter((a) => a.npc !== heroNpc);   // the one you play stands still
  trades.tick(dt, actors);
  if (!actors.length) { syncLibraryBooksAll(); syncPlatesAll(); syncMerchantGoodsAll(); syncPuddles(); trades.syncGoods(castle && castle.groups); return; }
  actors.forEach((a) => {
    a.s.time += dt;
    a.s.talkCool = Math.max(0, a.s.talkCool - dt);
    a.s.jobCool = Math.max(0, a.s.jobCool - dt);
  });
  syncNpcNights(actors);
  for (const a of actors) {
    const s = a.s;
    // A stopped person is where they are; never plan from a stale destination cell.
    if (s.mode === 'idle' || s.mode === 'sit') s.cell = sim.cellOf(s.x, s.z);
    if (s.mode === 'talk') {
      s.timer -= dt;
      if (s.partnerPlayer) {
        // The player you are playing stands still but moves freely; face wherever they stand.
        faceNpc(s, sim.player.x - s.x, sim.player.z - s.z, dt);
        if (s.timer <= 0) endNpcTalk(a);
      } else {
        const other = actors.find((o) => o.npc === s.partner);
        if (!other || other.s.mode !== 'talk') { endNpcTalk(a); continue; }
        faceNpc(s, other.s.x - s.x, other.s.z - s.z, dt);
        if (s.timer <= 0) endNpcTalk(a);
      }
    } else if (s.mode === 'walk') {
      s.travel = Math.min(s.duration, s.travel + dt);
      const k = s.travel / s.duration;
      s.x = s.from[0] + (s.to[0] - s.from[0]) * k;
      s.z = s.from[1] + (s.to[1] - s.from[1]) * k;
      changeNpcStorey(s);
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
      // A librarian gets up as soon as a book is waiting on a table.
      if (a.npc.t === 'librarian' &&
          sim.pieces.some((p) => p.t === 'library' && libraryState(p).table > 0)) {
        endNpcEating(s, false);
        Object.assign(s, { mode: 'idle', timer: 0, seat: null, seatGoal: null, sitDir: null,
          intent: null, heldBy: null, job: null, jobKind: null, work: null, jobCool: 0 });
        continue;
      }
      const ease = Math.min(1, dt * 2);
      s.x += (s.seat.x - s.x) * ease; s.z += (s.seat.z - s.z) * ease;
      s.sit = Math.min(1, s.sit + dt * 1.8);
      faceNpc(s, s.sitDir[0], s.sitDir[1], dt);
      if (trades.sitTick(a, dt)) continue;   // eating a loaf, drinking a mug, sewing a hat
      // Seated at a hall or home dining table with a served plate: eat it, then leave it dirty.
      const table = hallTableForSeat(s.seat);
      const dining = table ? diningState(table) : null;
      if (s.eating != null) {
        s.eating -= dt;
        if (s.eating <= 0) endNpcEating(s, true);
      } else if (table && dining && dining.clean > 0 && !s.partner) {
        dining.clean--; dining.eating++; s.eating = EAT_TIME; s.eatingTable = table;
      }
      if (s.eating == null) {           // a meal pauses getting up
        s.timer -= dt;
        if (s.timer <= 0) { endNpcEating(s, false); Object.assign(s, { mode: 'idle', timer: 0.5 + Math.random(),
          seat: null, seatGoal: null, sitDir: null, intent: null, heldBy: null,
          job: null, jobKind: null, work: null }); }
      }
    } else if (s.mode === 'work') {
      const ease = Math.min(1, dt * 2);
      if (s.work) {
        s.x += (s.work.x - s.x) * ease; s.z += (s.work.z - s.z) * ease;
        faceNpc(s, s.work.face[0], s.work.face[1], dt);
      }
      // A librarian already at the shelves turns to a waiting book as soon as one appears.
      if (s.jobKind === 'librarian' && s.work && !s.work.task &&
          s.work.piece && libraryState(s.work.piece).table > 0) {
        s.work = { ...s.work, task: 'shelve' };
        s.timer = 2.5 + Math.random() * 1.5;
      }
      s.sit = Math.max(0, s.sit - dt * 2);
      s.timer -= dt;
      if (s.timer <= 0) finishNpcWork(a);
    } else if (s.mode === 'sleep') {
      s.sleep = Math.min(1, s.sleep + dt * 1.8);
      if (s.seat) {
        // settle towards the foot end of the bed, so the reclined figure lies between
        // pillow and foot board instead of pivoting over the mattress centre
        const ease = Math.min(1, dt * 2);
        s.x += (s.seat.x + s.seat.face[0] * 0.95 - s.x) * ease;
        s.z += (s.seat.z + s.seat.face[1] * 0.95 - s.z) * ease;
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
      // Someone sewing at a trade, or busy with a loaf or a mug, is not called over to chat.
      const other = !s.carry && actors.find((o) => o !== a && !o.s.partner && !o.s.heldBy &&
        (o.s.mode === 'idle' || o.s.mode === 'sit') && o.s.jobKind !== 'trade' && !o.s.carry &&
        s.talkCool <= 0 && o.s.talkCool <= 0 &&
        npcCells(from, [o.s.floor, ...sim.cellOf(o.s.x, o.s.z)]));
      // A waiting book is urgent work for the librarian, even between ordinary jobs; a
      // carried plate is urgent work for a chef, and so is a used plate left on a table.
      const urgent = s.hasBook || s.hasPlate || trades.urgent(a) || (a.npc.t === 'librarian' &&
        sim.pieces.some((p) => p.t === 'library' && libraryState(p).table > 0)) ||
        (a.npc.t === 'chef' && !s.hasBook &&
          sim.pieces.some((p) => (p.t === 'hall' || p.t === 'home_dining') && diningState(p).dirty > 0));
      if (other && startNpcApproach(a, other)) { /* walk over first, then talk */ }
      else if ((urgent || s.jobCool <= 0) && (urgent || Math.random() < 0.55) && startNpcJob(a, actors)) { /* each role has a job */ }
      else if (trades.startUse(a, actors)) { /* off to buy a loaf, have a mug or try a hat */ }
      else if (Math.random() < 0.45 && startNpcSit(a, actors)) { /* walk to the chair first */ }
      else startNpcWalk(a, actors);
    }
  }
  actors.forEach(poseNpc);
  syncLibraryBooksAll();
  syncPlatesAll();
  syncMerchantGoodsAll();
  syncPuddles();
  trades.syncGoods(castle && castle.groups);
}

// ---------- the town's trades ----------
// The baker, farmer, innkeeper, tailor and bard, and everyone who enjoys what they make,
// live in trades.js; it walks people with this file's routes.
const trades = createTrades({
  sim, models, CELL, UPPER, world, ui,
  route: (from, to) => npcCells(from, to),
  keyTaken: (actors, a, key) => keyTaken(actors, a, key),
  walkTo: (a, cells, spot) => {
    const beside = [spot.x + spot.face[0] * 0.45, spot.z + spot.face[1] * 0.45];
    if (beginNpcRoute(a, cells, beside, 'job', { workGoal: spot })) return true;
    beginNpcJob(a, spot); return true;
  },
  sitAt: (a, cells, seat) => {
    const beside = [seat.x + seat.face[0] * 0.45, seat.z + seat.face[1] * 0.45];
    if (!beginNpcRoute(a, cells, beside, 'sit', { seatGoal: seat, job: null })) beginNpcSeat(a, seat, null);
    return true;
  },
  seatTaken: (seat) => seatTaken(seat),
  actors: () => npcActors().filter((a) => a.npc !== heroNpc),
  hero: () => (heroNpc ? npcState(heroNpc) : null), GRID,
  // A shared link is someone else's town: a builder there must not change it (and so adopt
  // it over the visitor's own save) until the visitor edits it themselves.
  canBuild: () => !shared,
  shopState: (p) => shopState(p),
  isNight: () => isNight(),
  anyPlaying: () => trades.playing(npcActors()),
  toast: (t) => toast(t), sfx: (n) => sfx(n), persist: () => persist(),
});

// ---------- events from the sim ----------
function event(name, data) {
  if (name === 'cheer') { syncCheer(); return; }
  if (name === 'unlock') {
    sfx('secret'); toast(data.news); syncLocks(); syncCheer(true); persist();
    return;
  }
  if (name === 'place') { sfx('clack'); adopt(); }
  else if (name === 'npc') {
    sfx('pop');
    const who = data.t === 'royal' && data.v ? ROYALS[data.v].name : NPCS[data.t].name;
    toast(`${who} moved in`); adopt();
  }
  else if (name === 'remove' || name === 'npcRemove' || name === 'undo') { sfx('pop'); adopt(); }
  // People standing in a moved room keep their place in the building: drop the walkers'
  // memory of where they were so they start again from their new cells.
  else if (name === 'shift') {
    sfx('step');
    for (const n of data.npcs) { for (const o of npcActors()) if (o.s.heldBy === n) o.s.heldBy = null; npcAnims.delete(n); }
    adopt();
  }
  else if (name === 'blocked') { sfx('nope'); toast(data.why === 'taken' ? 'Something is already there' : data.why === 'off the plate' ? 'That runs off the plate' : data.why); }
  else if (name === 'secret') { sfx('secret'); toast('A hidden door swung open'); persist(); syncSecrets(); }
  else if (name === 'stairs') { standPlayerUp(); cancelPlayerTask(); sfx('step'); toast(data.up ? 'You climb up' : 'You climb down'); persist(); syncStairs(); }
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
  const build = ui.mode !== 'walk';       // picking keeps the storey buttons too
  if (build && ui.floor > highestFloor()) dropFloorView();   // nothing left up there
  up.hidden = down.hidden = !build;
  up.disabled = !hasFloor(ui.floor + 1);
  down.disabled = ui.floor === 0;
  const picking = ui.mode === 'pick';
  up.title = up.disabled ? 'Place a stair, then build above it (PageUp)'
    : picking ? `Choose someone on storey ${ui.floor + 2} (PageUp)`
    : `Build on storey ${ui.floor + 2} (PageUp)`;
  down.title = down.disabled ? 'Building on the ground floor'
    : picking ? `Choose someone on storey ${ui.floor} (PageDown)`
    : `Build on storey ${ui.floor} (PageDown)`;
}
function climb(dir) {
  if (ui.mode === 'walk') return;
  const to = ui.floor + dir;
  if (to < 0 || to >= FLOORS || !hasFloor(to)) {
    toast(dir > 0 ? 'Place a stair first' : 'Already on the ground floor');
    return;
  }
  camera.position.y += (to - ui.floor) * UPPER;
  controls.target.y += (to - ui.floor) * UPPER;
  ui.floor = to;
  setPickHover(null);                    // a person overhead is no longer under the pointer
  sfx('step');
  syncStairs();
}

// ---------- picking someone to play ----------
// Walk in holds the castle still and asks you to click one of the townsfolk, then you walk
// as them. The build view's storeys stay in place while you choose, so Up and Down bring
// people on other floors within reach; the person under the pointer glows.
let pickHoverObj = null;
const npcLabel = (n) => (n.t === 'royal' && ROYALS[n.v] ? ROYALS[n.v].name : NPCS[n.t].name);
const pickable = () => npcActors().filter(({ npc, s }) =>
  s.mode !== 'away' && (s.floor || 0) === ui.floor && npc !== heroNpc);
function npcUnder(e) {
  const people = pickable();
  if (!people.length) return null;
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  for (const h of ray.intersectObjects(people.map((a) => a.obj), true)) {
    for (let o = h.object; o; o = o.parent) {
      const found = people.find((a) => a.obj === o);
      if (found) return found;
    }
  }
  return null;
}
// What a missed click in the picker should say: point the way when the people are on
// another storey, or say plainly that there is nobody here to be.
function pickMissHint() {
  if (pickable().length) return say('Click a person on this storey', 'Tap a person on this storey');
  const elsewhere = npcActors().some(({ npc, s }) =>
    s.mode !== 'away' && npc !== heroNpc && (s.floor || 0) !== ui.floor);
  return elsewhere ? 'Nobody on this storey — press Up or Down to reach them' : 'Everyone is away right now';
}
// A warm glow over the whole person, so it is obvious who a click would pick.
function glowNpc(obj, on) {
  obj.traverse((o) => {
    if (!o.isMesh || !o.material || !o.material.emissive) return;
    if (on) {
      if (o.userData.glow == null) o.userData.glow = o.material.emissive.getHex();
      o.material.emissive.set('#ffdf8a');
      o.material.emissiveIntensity = 0.85;
    } else if (o.userData.glow != null) {
      o.material.emissive.setHex(o.userData.glow);
      o.material.emissiveIntensity = 1;
      delete o.userData.glow;
    }
  });
}
function setPickHover(found) {
  const obj = found ? found.obj : null;
  if (obj === pickHoverObj) return;
  if (pickHoverObj) glowNpc(pickHoverObj, false);
  pickHoverObj = obj;
  ui.pickHover = found ? found.npc : null;
  if (obj) glowNpc(obj, true);
  canvas.classList.toggle('over-npc', !!obj);
}
// The button only lights up once the plate holds someone to play. While picking it turns
// into Cancel, and while walking it is the way back to the tabletop.
function syncModeButton() {
  const btn = $('btn-mode'), has = sim.npcs.length > 0;
  if (ui.mode === 'pick' && !has) { cancelPick(); return; }
  if (ui.mode === 'walk') {
    btn.disabled = false;
    btn.textContent = 'Build';
    btn.title = 'Back to building (Enter)';
  } else if (ui.mode === 'pick') {
    btn.disabled = false;
    btn.textContent = 'Cancel';
    btn.title = 'Stop choosing and go back to building (Esc)';
  } else {
    btn.disabled = !has;
    btn.textContent = 'Walk in';
    btn.title = has ? 'Pick someone to play as (Enter)' : 'Add a person first (N), then play as one';
  }
}
function startPick() {
  if (ui.mode === 'walk') return;
  if (ui.mode === 'pick') return;
  if (!sim.npcs.length) { toast(say('Add a person first (N)', 'Add a person from the People tab first')); return; }
  ui.mode = 'pick';
  sfx('mode');
  ui.keys.clear(); presses.clear(); ui.stick = { x: 0, y: 0 };
  ui.hover = null; ui.edge = null;
  controls.enabled = true;
  pickPointer = null;
  setPickHover(null);
  // Bring a storey that holds someone into view, so there is always a person to click.
  const floors = [...new Set(sim.npcs.map((n) => n.y || 0))].sort((a, b) => a - b);
  if (floors.length && !floors.includes(ui.floor)) {
    const dir = floors[0] > ui.floor ? 1 : -1;
    while (ui.floor !== floors[0]) {
      const was = ui.floor;
      climb(dir);
      if (ui.floor === was) break;       // no such storey: stay where the view can reach
    }
  }
  syncModeButton();
  syncTaskButton();
  syncPrompt();
  syncStairs();
  placeGhost();
  cutKey = '';
  $('lr-strip').hidden = true;           // no building while you choose
  toast(say('Click someone to play as', 'Tap someone to play as'));
}
function cancelPick() {
  if (ui.mode !== 'pick') return;
  pickPointer = null;
  setPickHover(null);
  ui.mode = 'build';
  ui.pickHover = null;
  syncModeButton();
  syncStairs();
  placeGhost();
  cutKey = '';
  $('lr-strip').hidden = false;
}
function playNpc(found) {
  if (!found || ui.mode !== 'pick') return false;
  const { npc: n, obj, s } = found;
  setPickHover(null);
  cancelPlayerTask();
  standPlayerUp();
  ui.sit = 0;
  heroNpc = n;
  // A fresh copy of their own look walks for you; the copy in the castle is hidden.
  heroNpcObj = models.npc(n.t, n.v);
  world.add(heroNpcObj);
  obj.visible = false;
  // Drop whatever castle life had them walking to, so their own chair, stool or throne is
  // free for you to take and they do not keep a stale work spot while you wear their look.
  endNpcEating(s, false);
  dropNpcCrate(found);
  trades.drop(found);                       // an errand in hand goes back where it came from
  for (const o of npcActors()) if (o.s.heldBy === n) { o.s.heldBy = null; o.s.timer = Math.min(o.s.timer, 1); }
  Object.assign(s, { mode: 'idle', timer: 1, sit: 0, sleep: 0, path: null, from: null, to: null,
    seat: null, seatGoal: null, sitDir: null, work: null, workGoal: null, job: null, jobKind: null });
  const P = sim.player;
  P.x = s.x; P.z = s.z;
  P.level = Math.max(0, Math.min(FLOORS - 1, s.floor || 0));
  P.yaw = -s.yaw;
  ui.yaw = P.yaw; ui.pitch = -0.18;
  setMode('walk');
  sfx('pop');
  toast(`You are the ${npcLabel(n)}`);
  return true;
}
// Put the person back into castle life: where you left them, unless that spot is a stair,
// a landing or someone else's cell, in which case they go back where they came from.
function stopPlaying() {
  if (!heroNpc) return;
  cancelPlayerTask();
  // anyone stopped for you goes back to their routine
  npcActors().forEach((a) => { if (a.s.partnerPlayer) endNpcTalk(a); });
  standPlayerUp();
  ui.sit = 0;
  const n = heroNpc, s = npcAnims.get(n), P = sim.player;
  const home = { x: n.x, z: n.z, y: n.y || 0 };
  const floor = Math.max(0, Math.min(FLOORS - 1, P.level));
  const [cx, cz] = sim.cellOf(P.x, P.z);
  const here = sim.fitsNpc(n.t, cx, cz, floor).ok
    ? { x: cx, z: cz, y: floor, px: P.x, pz: P.z }
    : { ...home, px: (home.x + 0.5) * CELL, pz: (home.z + 0.5) * CELL };
  n.x = here.x; n.z = here.z; n.y = here.y;
  if (s) Object.assign(s, {
    x: here.px, z: here.pz, cell: [here.x, here.z], floor: here.y,
    mode: 'idle', timer: 0.6 + Math.random(), from: null, to: null, path: null, leg: 0,
    partner: null, partnerPlayer: false, meet: null, heldBy: null, intent: null, seat: null, seatGoal: null,
    sitDir: null, work: null, workGoal: null, job: null, jobKind: null, exit: null,
    awayTimer: 0, sleep: 0, sit: 0, night: isNight(),
    talkCool: 2 + Math.random() * 2, jobCool: 2 + Math.random() * 2,
  });
  if (heroNpcObj) world.remove(heroNpcObj);
  heroNpc = null; heroNpcObj = null;
  syncNpcActors();                       // the copy in the castle comes back into view
  syncTaskButton();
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
  syncNpcNights();                          // sleep or wake people now, not only next frame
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
    castle.groups.forEach((g) => {
      // Dynamic library books live outside the castle batches, so clear them here too.
      for (const child of [...g.children]) {
        if (child.name && child.name.startsWith('library-books-')) {
          g.remove(child); disposeObject(child);
        }
      }
      world.remove(g);
    });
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
    const part = models.buildCastle(sim.layout(f), local, people, f, PREFIX[f],
      f + 1 < FLOORS ? sim.layout(f + 1).owner : null);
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
  syncLibraryBooksAll();
  syncMerchantGoodsAll();
  builtVersion = sim.S.version;
  cutKey = '';
  $('btn-undo').disabled = !sim.canUndo();
  syncModeButton();
}

// In build mode the storey being worked on is in view with the solid storeys beneath it as
// context; storeys above stay out of sight. In walk mode every storey up to the one the
// figure is on is shown, and the next one appears halfway up its stair — for the played
// figure and for any townsperson climbing or standing above. Only a flight on someone's own
// storey can reveal the next: standing on the landing below a flight is not halfway up it,
// and must not open the storey above that.
function stairReveal() {
  const P = sim.player, f = P.level;
  if (f >= FLOORS - 1) return 0;
  return sim.stairsAt(P.x, P.z, f) >= 0 && sim.stairRise(P.x, P.z, f) >= STOREY / 2 - 0.001 ? 1 : 0;
}
function syncUpperVisibility() {
  if (!castle) return;
  let top = sim.player.level + stairReveal();
  // Townsfolk reveal storeys too: anyone halfway up a flight brings the storey above it into
  // view (so their climb is on show instead of vanishing at the treads), and anyone upstairs
  // keeps the storey they stand on while the player is below.
  if (ui.mode === 'walk') for (const a of npcActors()) {
    if (a.npc === heroNpc || a.s.mode === 'away') continue;
    const f = a.s.floor, onFlight = sim.stairsAt(a.s.x, a.s.z, f) >= 0 &&
      sim.stairRise(a.s.x, a.s.z, f) >= STOREY / 2 - 0.001;
    top = Math.max(top, f + (onFlight ? 1 : 0));
  }
  castle.groups.forEach((g, f) => {
    const on = ui.mode === 'walk' ? (f === 0 || f <= top) : f <= ui.floor;
    g.visible = on;
    // A stair's landing and second flight belong to the storey it lands on, so they follow
    // that storey's visibility. Otherwise the deck sits at the walk camera's height while
    // the figure is still downstairs and fills the whole view.
    const above = ui.mode === 'walk' ? f + 1 <= top : f + 1 <= ui.floor;
    const tops = castle.parts[f] && castle.parts[f].stairTop;
    if (tops) tops.visible = above;
    // Roofs hide only on the storey you are building on, so the storeys below read as solid
    // buildings. Walking, they hide on the figure's own storey in third person, where the
    // camera sits just above the ceiling; first person keeps the roof overhead.
    const roofs = castle.parts[f] && castle.parts[f].roof;
    if (roofs) roofs.visible = ui.mode === 'build' ? f < ui.floor
      : f < sim.player.level || (f === sim.player.level && ui.view === 'first');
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
  if (ui.mode !== 'walk') { camera.getWorldDirection(look); look.y = 0; look.normalize(); }
  const cut = [];
  let key = '';
  cutEdges = new Set();
  for (const [L, floor] of layers) {
    const down = [];
    for (const e of L.edges) {
      if (e.virtual) { down.push(false); continue; }
      if (ui.mode !== 'walk') {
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
  if (t === 'home_kitchen') return `<circle cx="${x}" cy="${y}" r="3.1" fill="#5d636a"/>` +
    `<path d="M${x + 3} ${y - 1}h4" stroke="#5d636a" stroke-width="1.4" stroke-linecap="round"/>`;
  if (t === 'home_bedroom') return `<rect x="${x - 6}" y="${y - 4}" width="12" height="8" rx="1" fill="#365b8c"/>` +
    `<rect x="${x - 6}" y="${y - 4}" width="4" height="8" fill="#e8e1ce"/>`;
  if (t === 'home_dining') return `<rect x="${x - 6}" y="${y - 2}" width="12" height="4" rx="1" fill="#7c3f2b"/>` +
    `<rect x="${x - 5}" y="${y - 5}" width="3" height="3" fill="#5d636a"/>` +
    `<rect x="${x + 2}" y="${y - 5}" width="3" height="3" fill="#5d636a"/>` +
    `<rect x="${x - 5}" y="${y + 2}" width="3" height="3" fill="#5d636a"/>` +
    `<rect x="${x + 2}" y="${y + 2}" width="3" height="3" fill="#5d636a"/>`;
  if (t === 'shop') return `<rect x="${x - 6}" y="${y - 4}" width="12" height="4" fill="#b4372f"/>` +
    `<path d="M${x - 4} ${y - 4}v4M${x} ${y - 4}v4M${x + 4} ${y - 4}v4" stroke="#e8e1ce" stroke-width="1.2"/>` +
    `<rect x="${x - 5}" y="${y + 1}" width="10" height="4" fill="#7c3f2b"/>`;
  if (t === 'storage') return `<rect x="${x - 5}" y="${y - 5}" width="10" height="10" rx="1" fill="#7c3f2b"/>` +
    `<path d="M${x - 5} ${y}h10M${x} ${y - 5}v10" stroke="#e8e1ce" stroke-width="1.2"/>`;
  if (t === 'library') return `<rect x="${x - 6}" y="${y - 4}" width="12" height="8" fill="#7c3f2b"/>` +
    [-4, -1, 2].map((dy) => `<path d="M${x - 5} ${y + dy}h10" stroke="#e8e1ce" stroke-width="0.8"/>`).join('') +
    `<rect x="${x - 4}" y="${y - 3}" width="1.5" height="2" fill="#b4372f"/>` +
    `<rect x="${x + 1}" y="${y + 1}" width="1.5" height="2" fill="#4fa8c7"/>`;
  if (t === 'armoury') return `<path d="M${x} ${y - 5}L${x + 4} ${y - 3}v4l-4 4-4-4v-4Z" fill="#3a3d42"/>` +
    `<path d="M${x - 6} ${y + 4}l4-8M${x + 6} ${y + 4}l-4-8" stroke="#7c3f2b" stroke-width="1.4" stroke-linecap="round"/>`;
  if (t === 'stairs') return `<path d="M${x - 5} ${y + 5}h3v-3h3v-3h3v-3h3" fill="none" stroke="#7c3f2b" stroke-width="1.8"/>`;
  if (t === 'path') return `<rect x="${x - 6}" y="${y - 6}" width="12" height="12" fill="#c9b28a"/>` +
    `<path d="M${x - 6} ${y}h12M${x} ${y - 6}v12" stroke="#b09a72" stroke-width="1"/>`;
  if (t === 'tree') return `<rect x="${x - 1.4}" y="${y}" width="2.8" height="7" fill="#7c3f2b"/>` +
    `<path d="M${x} ${y - 7}l5.6 7.4h-11.2Z" fill="#4f8a3c"/><path d="M${x} ${y - 2}l4.4 5.4h-8.8Z" fill="#5f9a45"/>`;
  if (t === 'shrub') return `<circle cx="${x - 2}" cy="${y + 2}" r="4" fill="#4a7a36"/>` +
    `<circle cx="${x + 3}" cy="${y + 3}" r="3.2" fill="#5f9a45"/>`;
  if (t === 'flowers') return `<rect x="${x - 5}" y="${y + 2}" width="10" height="4" fill="#6b4a32"/>` +
    [-4, 0, 4].map((dx, i) =>
      `<circle cx="${x + dx}" cy="${y - 1}" r="2.1" fill="${['#e2544a', '#f0c23a', '#e17fb0'][i]}"/>`).join('');
  if (t === 'bakery') return `<path d="M${x - 7} ${y + 3}Q${x - 7} ${y - 5} ${x - 1} ${y - 5}Q${x + 5} ${y - 5} ${x + 5} ${y + 3}Z" fill="#b5654a"/>` +
    `<ellipse cx="${x + 3}" cy="${y + 3}" rx="4" ry="2.2" fill="#c98a4b"/>`;
  if (t === 'tavern') return `<rect x="${x - 6}" y="${y - 3}" width="6" height="8" rx="1.2" fill="#b9a27a"/>` +
    `<rect x="${x - 6}" y="${y - 5}" width="6" height="2.6" rx="1" fill="#fff6dc"/>` +
    `<path d="M${x} ${y - 1}h2.5v4h-2.5" fill="none" stroke="#8a7350" stroke-width="1.3"/>` +
    `<circle cx="${x + 6}" cy="${y + 2}" r="3" fill="#8a5a3b"/>`;
  if (t === 'tailor_shop') return `<rect x="${x - 7}" y="${y + 1}" width="14" height="2.2" rx="1" fill="#c0392b"/>` +
    `<path d="M${x - 4} ${y + 1.2}Q${x - 4} ${y - 6} ${x} ${y - 6}Q${x + 4} ${y - 6} ${x + 4} ${y + 1.2}Z" fill="#c0392b"/>` +
    `<path d="M${x + 3} ${y - 5}l4 -3" stroke="#f1c40f" stroke-width="1.4"/>`;
  if (t === 'toyshop') return `<circle cx="${x - 3}" cy="${y + 1}" r="3.4" fill="#e2544a"/>` +
    `<path d="M${x - 6.4} ${y + 1}h6.8" stroke="#fffaf0" stroke-width="1"/>` +
    `<rect x="${x + 1}" y="${y - 2}" width="6" height="3.4" fill="#d9a066"/><rect x="${x + 5}" y="${y - 5}" width="2" height="4" fill="#d9a066"/>` +
    `<path d="M${x} ${y + 5}q4 -2 8 0" stroke="#7c3f2b" stroke-width="1.2" fill="none"/>`;
  if (t === 'studio') return `<path d="M${x - 5} ${y + 6}l3 -11M${x + 1} ${y + 6}l-3 -11" stroke="#7c3f2b" stroke-width="1.2"/>` +
    `<rect x="${x - 6}" y="${y - 5}" width="8" height="6" fill="#fbf7ec" stroke="#7c3f2b" stroke-width="0.8"/>` +
    `<circle cx="${x - 3}" cy="${y - 2}" r="1.4" fill="#f0c23a"/>` +
    `<ellipse cx="${x + 4}" cy="${y + 2}" rx="3.4" ry="2.4" fill="#d9a066"/><circle cx="${x + 3}" cy="${y + 1.5}" r="0.8" fill="#2e86c1"/>`;
  if (t === 'field') return `<rect x="${x - 6}" y="${y - 6}" width="12" height="12" fill="#6b4a32"/>` +
    [-4, 0, 4].map((dx) => `<path d="M${x + dx} ${y + 5}v-8" stroke="#e3c25a" stroke-width="1.8"/>` +
      `<ellipse cx="${x + dx}" cy="${y - 3.5}" rx="1.4" ry="2.4" fill="#f0d57a"/>`).join('');
  return '';
}
function icon(t) {
  if (PIECES[t].edge) {
    const s = 28, y = s / 2;
    let svg = `<svg viewBox="-4 -4 ${s + 8} ${s + 8}" aria-hidden="true">`;
    svg += `<rect x="1" y="1" width="${s - 2}" height="${s - 2}" fill="#d8bd84"/>`;
    svg += `<path d="M1 ${y}H${y - 5}M${y + 5} ${y}H${s - 1}" stroke="#5d636a" stroke-width="4"/>`;
    if (PIECES[t].secret) svg += `<circle cx="${y + 7}" cy="${y + 7}" r="3" fill="#7c3f2b"/>`;
    if (PIECES[t].shopWindow) svg +=
      `<rect x="${y - 9}" y="${y - 2}" width="18" height="9" rx="1" fill="#7fb7d9" stroke="#5d636a" stroke-width="1.2"/>` +
      `<path d="M${y - 3} ${y - 2}v9M${y + 3} ${y - 2}v9" stroke="#e8e1ce" stroke-width="0.9"/>` +
      `<rect x="${y - 10}" y="${y - 6}" width="20" height="3.5" fill="#b4372f"/>`;
    else if (PIECES[t].window) svg += `<rect x="${y - 4}" y="${y - 4}" width="8" height="8" rx="1" fill="#7fb7d9" stroke="#5d636a" stroke-width="1.2"/>` +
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
// ---------- the strip ----------
// The wall tools are shared by Castle, Home and Store: they sit in their own section and
// disappear only when the People tab is showing, so every room can be joined.
const pieceTab = (t) => {
  // A shop window is a wall tool, but only the Store tab shows it: it is no use elsewhere.
  if (t === 'shop_window') return 'store';
  if (PIECES[t] && PIECES[t].edge) return 'tools';
  const tab = BUILD_TABS.find((tab) => tab.pieces.includes(t));
  return tab ? tab.id : 'castle';        // legacy rooms (corner, junction, crossing, gate)
};
// A tiny bust in the person's own colours, so the People tab reads at a glance.
function personIcon(t) {
  const spec = NPCS[t] || NPCS.maid;
  return `<svg viewBox="0 0 36 36" aria-hidden="true">` +
    `<circle cx="18" cy="10.5" r="4.6" fill="${spec.hat}"/>` +
    `<circle cx="18" cy="11" r="3.2" fill="#f1c8a0"/>` +
    `<path d="M9.5 30c0-5.2 3.8-8.6 8.5-8.6s8.5 3.4 8.5 8.6Z" fill="${spec.tunic}"/>` +
    `<rect x="16.8" y="19.2" width="2.4" height="4.2" fill="#f1c8a0"/>` +
    `</svg>`;
}
for (const tab of BUILD_TABS) {
  const b = document.createElement('button');
  b.className = 'lr-tab'; b.dataset.tab = tab.id;
  b.setAttribute('role', 'tab');
  b.textContent = tab.name;
  // Switching tab must not leave a room armed whose button is now hidden: a click on the
  // plate would put down a piece the strip does not show. Arm the tab's first room instead.
  // The wall tools are on screen on every building tab, so they stay as they are.
  b.addEventListener('click', () => {
    ui.tab = tab.id;
    // Arm the tab's first piece the town has earned; a tab still all locked just shows.
    const open = tab.pieces.find((t) => sim.isOpen('piece', t));
    if (ui.tool === 'place' && open && !tab.pieces.includes(ui.piece) && !PIECES[ui.piece].edge)
      return pick(open);
    syncTabs(); syncStrip(); placeGhost();
  });
  $('lr-tabs').appendChild(b);
}
let stairsButton = null;
for (const t of PALETTE) {
  const b = document.createElement('button');
  b.className = 'lr-piece'; b.dataset.piece = t; b.dataset.tab = pieceTab(t);
  b.innerHTML = icon(t) + `<span>${PIECES[t].name}</span>`;
  const key = PALETTE.indexOf(t) + 1;
  b.title = key <= 9 ? `${PIECES[t].name} (${key})` : PIECES[t].name;
  b.addEventListener('click', () => pick(t));
  if (t === 'stairs') { stairsButton = b; continue; }     // it goes last in the tools panel
  (PIECES[t].edge ? $('lr-wallrow') : $('lr-pieces')).appendChild(b);
}
// The Stairs is a room, not a wall tool, but its button lives in that panel: the Castle row
// keeps to the rooms laid out across cells, and a stair is slotted into a single one.
$('lr-wallrow').appendChild(stairsButton);
for (const t of NPC_TYPES) {
  const b = document.createElement('button');
  b.className = 'lr-person'; b.dataset.npc = t;
  b.innerHTML = personIcon(t) + `<span>${NPCS[t].name}</span>`;
  b.title = t === 'royal'
    ? 'Add a royal (king, queen, duke or baron at random) to a room'
    : `Add a ${NPCS[t].name.toLowerCase()} to a room`;
  b.addEventListener('click', () => pickPerson(t));
  $('lr-people').appendChild(b);
}
// Pieces and people the town has not earned yet show a lock and the cheer they need.
// A button that has just been opened pulses (and so does its tab) until it is first used.
const wasLocked = new Set();
function syncLocks() {
  for (const b of document.querySelectorAll('.lr-piece[data-piece], .lr-person[data-npc]')) {
    const kind = b.dataset.piece ? 'piece' : 'npc', id = b.dataset.piece || b.dataset.npc;
    const u = unlockFor(kind, id), locked = !!u && !sim.isOpen(kind, id);
    if (locked) wasLocked.add(kind + ':' + id);
    else if (wasLocked.delete(kind + ':' + id)) b.classList.add('fresh');
    b.classList.toggle('locked', locked);
    b.dataset.need = locked ? u.at : '';
    b.setAttribute('aria-disabled', String(locked));
  }
  syncFresh();
}
function syncFresh() {
  for (const t of document.querySelectorAll('.lr-tab')) {
    const sel = t.dataset.tab === 'people' ? '.lr-person.fresh' : `.lr-piece.fresh[data-tab="${t.dataset.tab}"]`;
    t.classList.toggle('fresh', !!document.querySelector(sel));
  }
}
const unfresh = (b) => { if (b && b.classList.contains('fresh')) { b.classList.remove('fresh'); syncFresh(); } };
const lockedToast = (kind, id) => {
  const u = unlockFor(kind, id);
  toast(`The town needs ${u.at} cheer for that: you have ${sim.cheer}. Hearts come when someone enjoys what another made`);
  sfx('nope');
};
// The town's cheer, and what it opens next, in the top bar.
function syncCheer(flash = false) {
  const el = $('lr-cheer');
  if (!el) return;
  const next = sim.nextUnlock();
  const names = next ? [...next.pieces.map((t) => PIECES[t].name), ...next.npcs.map((t) => NPCS[t].name)] : [];
  const nextName = next ? (next.pieces[0] ? PIECES[next.pieces[0]].name : NPCS[next.npcs[0]].name) : '';
  $('cheer-n').textContent = sim.cheer;
  $('cheer-next').textContent = next ? ` · ${nextName} at ${next.at}` : '';
  el.title = next ? `The town's cheer: ${sim.cheer}. At ${next.at}: ${names.join(' and ')}`
    : `The town's cheer: ${sim.cheer}, a heart each time someone enjoys what another made`;
  if (flash) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
}
function pickPerson(t) {
  if (!sim.isOpen('npc', t)) return lockedToast('npc', t);
  unfresh(document.querySelector(`.lr-person[data-npc="${t}"]`));
  dropShift();
  ui.npc = t; ui.tool = 'npc'; ui.tab = 'people';
  syncTabs(); syncStrip(); placeGhost(); sfx('pop');
}
function pick(t) {
  if (!sim.isOpen('piece', t)) return lockedToast('piece', t);
  unfresh(document.querySelector(`.lr-piece[data-piece="${t}"]`));
  dropShift();
  ui.piece = t; ui.tool = 'place'; ui.r = PIECES[t].edge ? (ui.r & 1) : 0;
  ui.edge = null;
  if (PIECES[t].edge) ui.hover = null;   // an edge tool never previews on a cell
  else ui.tab = pieceTab(t);             // the strip follows the piece you picked
  makeGhost();
  syncTabs();
  syncStrip();
  placeGhost();
}
// Rooms turn in quarter turns; for an edge tool R swaps the wall line and which side
// holds the hidden door's switch, so the ghost has to be rebuilt rather than spun.
function rotate() {
  // A building in hand turns as a whole, about the cell it was picked up by.
  if (ui.tool === 'shift') {
    if (!ui.shift) { toast('Pick a building up first'); return; }
    ui.shift.turns = (ui.shift.turns + 1) & 3;
    placeGhost(); sfx('pop');
    return;
  }
  // A hidden door has three choices: the wall line, the side and the end its switch
  // meets; Arch only needs the line.
  const edgeTool = ui.tool === 'place' && !!PIECES[ui.piece].edge;
  ui.r = (ui.r + 1) & (edgeTool ? 7 : 3);
  if (edgeTool) makeGhost();
  placeGhost(); sfx('pop');
}
function setTool(tool) {
  if (tool !== 'shift') dropShift();
  ui.tool = tool;
  if (tool === 'npc') ui.tab = 'people';
  syncTabs(); syncStrip(); placeGhost();
}
function syncTabs() {
  for (const b of document.querySelectorAll('.lr-tab'))
    b.setAttribute('aria-selected', String(b.dataset.tab === ui.tab));
  for (const b of document.querySelectorAll('.lr-piece'))
    b.hidden = b.dataset.tab === 'tools' ? (ui.tab === 'people' || ui.tab === 'deco') : b.dataset.tab !== ui.tab;
  $('lr-walltools').hidden = ui.tab === 'people' || ui.tab === 'deco';
  $('lr-people').hidden = ui.tab !== 'people';
}
// The dock's height changes with the window (and it disappears while walking), and the
// toast is pinned above it: a refused placement must never be explained underneath the
// very buttons that were just clicked.
const stripEl = $('lr-strip');
const syncStripHeight = () => document.documentElement.style.setProperty('--strip-h',
  stripEl.hidden || !stripEl.offsetHeight ? '0px' : `${stripEl.offsetHeight}px`);
new ResizeObserver(syncStripHeight).observe(stripEl);
syncStripHeight();
// ---------- ?debug ----------
// A page can be running files that are no longer on disk, and a click can be swallowed by
// something drawn over the dock. `?debug` names the live build state and counts clicks that
// reach the page, so "the buttons do nothing" can be told from "this tab is not the build".
if (location.search.includes('debug')) {
  const badge = document.createElement('p');
  badge.className = 'lr-debug';
  $('stage').appendChild(badge);
  let heard = 0;
  const paint = () => { badge.textContent = `tab ${ui.tab} · piece ${ui.piece} · ${ui.tool} · storey ${ui.floor + 1} · clicks ${heard}`; };
  // bubble phase: the button's own handler has run by the time this hears the click
  addEventListener('click', () => { heard++; paint(); });
  setInterval(paint, 400);
  paint();
}

function syncStrip() {
  for (const b of document.querySelectorAll('.lr-piece'))
    b.setAttribute('aria-pressed', String(ui.tool === 'place' && b.dataset.piece === ui.piece));
  for (const b of document.querySelectorAll('.lr-person'))
    b.setAttribute('aria-pressed', String(ui.tool === 'npc' && b.dataset.npc === ui.npc));
  $('btn-delete').setAttribute('aria-pressed', String(ui.tool === 'delete'));
  $('btn-move').setAttribute('aria-pressed', String(ui.tool === 'shift'));
  $('btn-undo').disabled = !sim.canUndo();
}
function cycleNpc() {
  ui.npc = NPC_TYPES[(NPC_TYPES.indexOf(ui.npc) + 1) % NPC_TYPES.length];
  ui.tool = 'npc'; ui.tab = 'people';
  syncTabs(); syncStrip(); placeGhost(); sfx('pop');
}
$('btn-rotate').addEventListener('click', rotate);
$('btn-move').addEventListener('click', () => setTool(ui.tool === 'shift' ? 'place' : 'shift'));
$('btn-delete').addEventListener('click', () => setTool(ui.tool === 'delete' ? 'place' : 'delete'));
$('btn-undo').addEventListener('click', () => { sim.undo(); syncStrip(); });
syncTabs();
syncStrip();
syncLocks();
syncCheer();

// Put the ghost (or the remove marker) on the wall or cell under the pointer, tinted by
// whether it fits. Edge tools aim at a wall; rooms aim at a cell.
function placeGhost() {
  if (ui.mode !== 'build') { ghost.visible = marker.visible = false; if (shiftGhost) shiftGhost.visible = false; return; }
  if (ui.tool === 'shift') {
    ghost.visible = marker.visible = false;
    const held = ui.shift;
    if (!shiftGhost || !held) return;
    const to = ui.hover || held.anchor;
    shiftGhost.visible = true;
    shiftGhost.position.set(to.x * CELL, 0, to.z * CELL);
    shiftGhost.rotation.y = -held.turns * Math.PI / 2;
    const dry = sim.shift(held.sel, { anchor: held.anchor, to, turns: held.turns }, true);
    const tint = dry.ok ? models.PAL.ghostOk : models.PAL.ghostBad;
    if (tint !== shiftTint) { shiftTint = tint; models.tintGhost(shiftGhost, tint); }
    return;
  }
  if (shiftGhost) shiftGhost.visible = false;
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
  if (ui.tool === 'shift') {
    if (!ui.shift) { pickShift(x, z); if (ui.shift) { ui.hover = { x, z }; placeGhost(); } return; }
    // A mouse has been carrying it here already; a finger or pen first shows where it would
    // land, and a second tap on the same square puts it down.
    const there = ui.hover && ui.hover.x === x && ui.hover.z === z;
    if (direct || there) putShift(x, z);
    else { ui.hover = { x, z }; placeGhost(); }
    return;
  }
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
let pickPointer = null;     // the mouse's last spot while picking, so the glow can follow
canvas.addEventListener('pointerdown', (e) => {
  presses.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now(), lx: e.clientX, ly: e.clientY, moved: 0 });
  if (ui.mode === 'walk') canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  const p = presses.get(e.pointerId);
  if (p) p.moved = Math.max(p.moved, Math.hypot(e.clientX - p.x, e.clientY - p.y));
  if (ui.mode === 'walk') {
    if (!p) return;
    ui.yaw += (e.clientX - p.lx) * LOOK;
    ui.pitch = Math.max(-1.1, Math.min(0.6, ui.pitch - (e.clientY - p.ly) * LOOK));
    p.lx = e.clientX; p.ly = e.clientY;
    return;
  }
  if (ui.mode === 'pick') {
    pickPointer = { x: e.clientX, y: e.clientY };
    if (e.pointerType !== 'touch') setPickHover(npcUnder(e));
    return;
  }
  // A mouse, or a pen hovering over the glass, shows the ghost before it presses, so its
  // first tap places at once (tapCell sees the same square under it).
  if (e.pointerType !== 'touch' && !p) { ui.hover = cellUnder(e); ui.edge = edgeUnder(e); placeGhost(); }
});
canvas.addEventListener('pointerup', (e) => {
  const p = presses.get(e.pointerId);
  presses.delete(e.pointerId);
  if (!p || presses.size) return;
  const isTap = Math.hypot(e.clientX - p.x, e.clientY - p.y) <= TAP_PX && p.moved <= TAP_PX && performance.now() - p.t <= TAP_MS && e.button === 0;
  if (ui.mode === 'walk') {
    if (isTap) pressAction();
    return;
  }
  if (ui.mode === 'pick') {
    // Choosing has no drag of its own, so a lazy or slow press still counts as a click;
    // only a real drag (looking round with middle or right button) stays silent.
    if (e.button !== 0 || p.moved > TAP_PX) return;
    const found = npcUnder(e);
    if (found) playNpc(found);
    else toast(pickMissHint());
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
  // The green runs on past the 12 x 12 build area with nothing marking its edge, so a click
  // just outside it would otherwise do nothing at all, with no ghost and no reason given.
  else if (ui.tool !== 'delete' && !placingEdge && groundPoint(e)) toast('That runs off the plate');
});
canvas.addEventListener('pointercancel', (e) => presses.delete(e.pointerId));
canvas.addEventListener('pointerleave', (e) => {
  if (e.pointerType !== 'mouse') return;
  if (ui.mode === 'pick') { pickPointer = null; setPickHover(null); }
  else if (ui.mode === 'build') { ui.hover = null; ui.edge = null; placeGhost(); }
});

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
  if (k === 'enter') {
    if (ui.mode === 'build') startPick();
    else if (ui.mode === 'pick') cancelPick();
    else setMode('build');
    e.preventDefault(); return;
  }
  if (k === 'escape') {
    if (ui.mode === 'pick') { cancelPick(); return; }
    if (ui.mode === 'walk') { setMode('build'); return; }
    if (ui.tool === 'shift') { setTool('place'); return; }
  }
  if (k === 'v' && ui.mode === 'walk') { toggleView(); return; }
  if (k === 'e' && ui.mode === 'walk') { pressAction(); return; }
  if (k === 'pageup' || k === 'pagedown') {
    if (ui.mode === 'walk') { if (k === 'pageup') sim.goUp(); else sim.goDown(); }
    else climb(k === 'pageup' ? 1 : -1);
    e.preventDefault(); return;
  }
  if (k === 't') { if (ui.mode !== 'pick') setTime(isNight() ? 'day' : 'night'); return; }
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
  if (mode !== 'build') dropShift();
  const was = ui.mode;
  ui.mode = mode;
  sfx('mode');
  setPickHover(null);                    // leaving the picker clears its glow
  const walk = mode === 'walk';
  if (walk) {
    ui.buildCam = { pos: camera.position.clone(), target: controls.target.clone() };
    if (!heroNpc && !sim.onPiece()) sim.enter();
    ui.yaw = sim.player.yaw; ui.pitch = -0.18;
    controls.enabled = false;
    camera.fov = FOV_WALK;
  } else {
    if (was === 'walk') stopPlaying();   // the person goes back to castle life
    controls.enabled = true;
    if (ui.buildCam) { camera.position.copy(ui.buildCam.pos); controls.target.copy(ui.buildCam.target); }
    camera.fov = FOV_BUILD;
    persist();
  }
  camera.updateProjectionMatrix();
  presses.clear(); ui.keys.clear(); ui.edge = null;
  syncModeButton();
  syncTaskButton();
  syncPrompt();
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
$('btn-mode').addEventListener('click', () => {
  if (ui.mode === 'walk') setMode('build');
  else if (ui.mode === 'pick') cancelPick();
  else startPick();
});
$('btn-up').addEventListener('click', () => climb(1));
$('btn-down').addEventListener('click', () => climb(-1));
$('btn-view').addEventListener('click', toggleView);
$('btn-task').addEventListener('click', () => pressAction());
$('lr-prompt').addEventListener('click', () => pressAction());
$('btn-walls').addEventListener('click', toggleWalls);

// ---------- topbar ----------
$('btn-share').addEventListener('click', async () => {
  const url = location.origin + location.pathname + '#build=' + sim.link();
  try { await navigator.clipboard.writeText(url); toast('Link copied'); }
  catch (e) { history.replaceState(null, '', url); toast('The link is in the address bar'); }
});
$('btn-mine').addEventListener('click', () => {
  if (ui.mode !== 'build') setMode('build');   // leave walk or the picker before the swap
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
    toast(say('Click Restart again to clear the castle', 'Tap Restart again to clear the castle'));
    clearTimeout(restartTimer);
    restartTimer = setTimeout(() => { restartArmed = false; btn.textContent = 'Restart'; }, 4000);
    return false;
  }
  clearTimeout(restartTimer);
  restartArmed = false;
  btn.textContent = 'Restart';
  if (ui.mode !== 'build') setMode('build');   // leaving walk mode saves; clear after that
  save.clear();
  shared = null;
  history.replaceState(null, '', location.pathname + location.search);
  sim.load({});
  sim.enter();
  puddles = []; puddleTimer = PUDDLE_INTERVAL; puddleSig = '';   // a fresh plate, no puddles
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
  if (ui.mode === 'pick') {
    advanceLight(dt); panBuild(dt);   // the castle holds still while you choose
    // The glow follows the view even when the mouse rests: the camera keeps easing after
    // a spin, and a person that slides under a still pointer should light up all the same.
    if (pickPointer) setPickHover(npcUnder(pickPointer));
    return;
  }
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
  const moving = Math.abs(fwd) + Math.abs(side) > 0.01;
  if (ui.seat && moving) standPlayerUp();      // a step gets up before it walks
  if (ui.task) {
    if (moving) cancelPlayerTask();            // walking away stops the job
    else advancePlayerTask(dt);
  }
  ui.sit = Math.max(0, Math.min(1, ui.sit + (ui.seat ? dt : -dt) * 1.8));
  const fx = Math.sin(ui.yaw), fz = -Math.cos(ui.yaw), rx = Math.cos(ui.yaw), rz = Math.sin(ui.yaw);
  const moved = sim.walk(fx * fwd + rx * side, fz * fwd + rz * side, dt);
  gait = moved > 0 ? Math.min(1, gait + dt * 6) : Math.max(0, gait - dt * 6);
  stepAcc += moved;
  if (stepAcc > STEP_EVERY) { stepAcc = 0; sfx('step'); }
  saveAcc += dt;
  if (saveAcc > SAVE_EVERY && sim.player.walked !== lastWalked) { saveAcc = 0; lastWalked = sim.player.walked; persist(); }
  syncPrompt();                        // name whatever E would use from where you now stand
}

function draw() {
  if (!renderer) return;
  syncLand(); syncSun();
  rebuild();
  syncPuddles();
  const P = sim.player;
  const onStair = sim.stairsAt(P.x, P.z, P.level) >= 0 ? sim.stairRise(P.x, P.z, P.level) : 0;
  const lift = P.level * UPPER + onStair;
  // The figure is the townsperson you chose, or the plain peg when nobody was picked.
  const body = heroNpcObj || hero;
  hero.visible = !heroNpcObj;
  body.position.set(P.x, models.FLOOR_T + lift, P.z);
  body.rotation.y = -(ui.seat ? ui.yaw : P.yaw);
  const swing = Math.sin(P.walked * 2.4) * 0.6 * gait * (1 - ui.sit);
  const u = body.userData;
  // A seated figure bends its knees and sinks onto the seat, just like the townsfolk.
  if (u.legs) { u.legs[0].rotation.x = swing + 0.85 * ui.sit; u.legs[1].rotation.x = -swing + 0.85 * ui.sit; }
  if (u.arms) {
    u.arms.forEach((arm) => { arm.rotation.x = 0; arm.rotation.z = 0; });
    u.arms[0].rotation.x = -swing * 0.8; u.arms[1].rotation.x = swing * 0.8;
  }
  if (u.broom) u.broom.visible = false;   // re-shown while a maid tidies
  if (u.body) { u.body.rotation.set(0, 0, 0); u.body.position.set(0, -SEAT_DROP * ui.sit, 0.03 * ui.sit); }
  if (u.head) u.head.rotation.set(0, 0, 0);
  if (ui.task && heroNpcObj) posePlayerTask(u, ui.task);
  if (heroNpcObj) {
    const hs = npcState(heroNpc);
    trades.showHat(u, heroNpc);
    trades.showHeld(u, hs, ui.task && ui.task.kind === 'trade' ? ui.task.job : null);
  }
  // The played figure shows a book whenever they carry one, or while shelving at the
  // library shelves. Everyone else's copy is hidden, so only this mesh needs the toggle.
  if (heroNpcObj && u.book) {
    const carried = heroNpc ? !!npcState(heroNpc).hasBook : false;
    u.book.visible = (carried || !!(ui.task && ui.task.kind === 'librarian' && ui.task.shelve)) &&
      !(ui.task && ui.task.kind === 'maid');   // the broom uses the same hand
  }
  if (ui.mode === 'walk') {
    const head = new THREE.Vector3(P.x - HALF, EYE + lift - SEAT_DROP * ui.sit, P.z - HALF);
    const fx = Math.sin(ui.yaw), fz = -Math.cos(ui.yaw), cp = Math.cos(ui.pitch), sp = Math.sin(ui.pitch);
    if (ui.view === 'first') {
      body.visible = false;
      camera.position.copy(head);
      camera.lookAt(head.x + fx * cp, head.y + sp, head.z + fz * cp);
    } else {
      body.visible = true;
      camera.position.set(head.x - fx * BOOM * cp, head.y + BOOM_UP - sp * BOOM, head.z - fz * BOOM * cp);
      camera.lookAt(head.x + fx * 0.6, head.y + 0.1, head.z + fz * 0.6);
    }
  } else {
    // The plain peg only exists for walk mode started without a townsperson; the tabletop
    // (build or picking) shows the castle alone.
    body.visible = false;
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
  interact: () => sim.interact(), pressAction, climb, toggleView, toggleWalls,
  playAs: (i = 0) => {
    const found = npcActors()[i];
    if (!found || ui.mode === 'walk') return false;
    ui.mode = 'pick';                    // playNpc's usual doorway, without the clicking
    return playNpc(found);
  },
  taskState: () => ui.task && { kind: ui.task.kind, timer: +ui.task.timer.toFixed(2), label: ui.task.label },
  taskSpot: (kind, room, at) => nearestTaskSpot(kind, room, at ? (spot) => spot.at === at : null),
  seatSpot: (kind = null) => playerSeatTarget(kind),
  sitState: () => ui.seat ? {
    x: +ui.seat.x.toFixed(2), z: +ui.seat.z.toFixed(2), floor: ui.seat.floor,
    kind: ui.seat.kind || null, bench: !!ui.seat.bench, label: seatLabel(ui.seat),
    sit: +ui.sit.toFixed(2),
  } : null,
  intent: () => playerIntent() && { type: playerIntent().type, label: playerIntent().label },
  animateNpcs, setTime, isNight, advanceClock, clockLengths: PHASE_SECONDS, saveNow, restart: restartCastle,
  shopState, storageState,
  trades, cheer: (n = 1) => sim.addCheer(n, 'debug'), syncLocks,
  npcRoute: (from, to) => npcCells(from, to),
  puddles: () => puddles.map((q) => puddleKey(q)),
  maidPuddles: (i = 0) => {
    const actors = npcActors(), a = actors[i];
    return a && a.npc.t === 'maid' ? findMaidPuddles(actors, a).map((o) => o.spot.key) : null;
  },
  npcJob: (i = 0) => { const actors = npcActors(); return actors[i] ? startNpcJob(actors[i], actors) : false; },
  npcRead: (i = 0) => { const actors = npcActors(); return actors[i] ? startReaderJob(actors[i], actors) : false; },
  libraryState: (piece) => libraryState(piece),
  diningState: (piece) => diningState(piece),
  kitchenPlateState: (piece) => kitchenPlateState(piece),
  npcStates: () => npcActors().map(({ npc, s }) => ({
    t: npc.t, cell: s.cell.slice(), floor: s.floor,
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
    work: s.work && { x: +s.work.x.toFixed(2), z: +s.work.z.toFixed(2), floor: s.work.floor, key: s.work.key, kind: s.work.kind, face: s.work.face.slice(), task: s.work.task || null },
    hasBook: !!s.hasBook, read: !!s.read,
    hasPlate: !!s.hasPlate, plateTask: s.plateTask || null,
    carry: s.carry || null, blade: +(s.blade || 0).toFixed(1), using: s.using != null ? +s.using.toFixed(2) : null, hat: npc.hat != null ? npc.hat : null, posy: +(s.posy || 0).toFixed(1), parcel: +(s.parcel || 0).toFixed(1),
    eating: s.eating != null ? +s.eating.toFixed(2) : null,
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
