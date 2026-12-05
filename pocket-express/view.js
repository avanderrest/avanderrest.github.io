/* Pocket Express: the screen.

   A three.js scene of the layout on grass (models.js builds every mesh), an orbiting camera, the
   throttle, brake and whistle, steam and sound, and the save. The rules are sim.js; this
   file only asks it where the vehicles are and puts their models there. */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createTrain, poseOn, TOP_SPEED, KINDS, WAGONS, BUSINESSES, BUILDINGS, GOODS, CARGO_REACH } from './sim.js';
import * as models from './models.js';
import { newSeed } from '../lib/rng.js';
import { readSeed, writeSeed } from '../lib/seed.js';
import { store } from '../lib/save.js';
import { createAudio } from '../lib/audio.js';
import { fixedLoop } from '../lib/loop.js';
import { expose } from '../lib/debug.js';

// ---------- constants ----------
const FOV = 38;
const VIEW_AZIMUTH = 0.5, VIEW_POLAR = 0.92;    // where the camera starts: over one corner, looking down
const PUFFS = 28;
const PUFF_LIFE = 1.5;                          // seconds
const IDLE_PUFF = 1.3;                          // seconds between lazy puffs at a stand
const MPH = 6;                                  // the dial's toy miles an hour per unit a second
const KEY_STEP = 0.1;
const VIEWS = ['table', 'driver', 'passenger'];
const POV_FOV = 62;                             // wider than the table view: you are inside the toy
// where the eye is in its vehicle (x along it, y above the rails, z towards the inside of
// the loop) and which way it looks before you drag: yaw from dead ahead, towards the inside
const POV = {
  driver: { car: 0, x: -0.4, y: 2.5, z: 0.62, yaw: -0.07, pitch: -0.2 },      // up beside the cab roof, looking along the boiler
  passenger: { car: 1, x: 0.3, y: 1.5, z: 0.2, yaw: 1.25, pitch: -0.06 },     // a window seat
};
const LOOK = 0.005;                             // radians of looking round per pixel dragged

const SHIRTS = ['#e35a4a', '#4a7fe3', '#e3b34d', '#6ab04c', '#9b59b6', '#1abc9c'];
// FOR TESTING: every business and building can be built from the start. Open the page with
// ?earn (or set this false) to unlock them by deliveries, as the game is meant to be played.
const TESTING_UNLOCK_ALL = true;
const UNLOCK_ALL = TESTING_UNLOCK_ALL && !/[?&#]earn\b/.test(location.search + location.hash);
const NOTE_TIME = 4500;                         // ms a note stays up
const LEVER = 0.45;                             // how far the reverser lever leans, radians
const TAP_SLOP = 10;                            // css px a finger may wander and still be a tap
const TAP_TIME = 600;                           // ms a tap may last
const ARM_REACH = 40;                           // css px from the ghost that a second tap puts it down
const SHORT_STAGE = 420;                        // css px: a table this short is framed tighter (a phone on its side)

const $ = (id) => document.getElementById(id);
const canvas = $('screen'), stage = $('stage'), slider = $('throttle');
/* The builder's line of help is written for a mouse ("Click beside the track…"). On a touch
   screen, or after the last press was a finger, it reads "Tap" instead, and the few lines that
   name a key name the button. Every line goes through this one setter, so none is missed. */
const anyCoarse = matchMedia('(any-pointer: coarse)');
let lastPointer = '';                           // the pointerType of the last press anywhere
const touchWords = () => (lastPointer ? lastPointer === 'touch' : anyCoarse.matches);
window.addEventListener('pointerdown', (e) => { if (e.pointerType) lastPointer = e.pointerType; }, true);
function forFingers(text) {
  if (!touchWords()) return text;
  return String(text)
    .replace('Press R to flip sides.', 'Flip curve turns it the other way.')
    .replace('Move the pointer to where it should go, and click to put it down. Esc puts it back.',
      'Drag it with a finger to where it should go and let go to put it down, or Put it back.')
    .replace(/\bClick\b/g, 'Tap').replace(/\bclick\b/g, 'tap').replace(/\bclicked\b/g, 'tapped');
}
{
  const el = $('tt-builder-status'), text = Object.getOwnPropertyDescriptor(Node.prototype, 'textContent');
  Object.defineProperty(el, 'textContent', {
    get() { return text.get.call(this); },
    set(v) { text.set.call(this, forFingers(v)); },
  });
  el.textContent = el.textContent;              // the opening line, in the right words
}
/* One home railway that keeps growing, whatever seed it began from. A link with another
   seed in it opens a visit: a fresh copy of that layout, kept in its own slot, which never
   touches the home one unless it is made home. The old per-seed save becomes the home. */
const homeSave = store('pocket-express-home-v1', {
  was: ['toy-train-home-v1', 'toy-train-save-v5', 'toy-train-save-v4', 'toy-train-save-v3', 'toy-train-save-v2', 'toy-train-save-v1'],
});
const visitSave = store('pocket-express-visit-v1', { was: ['toy-train-visit-v1'] });
let mode = 'home', seedNow = null;
const audio = createAudio('toy-train-sound'); // its Toy Train key, kept so the sound setting survives the rename

// ---------- the scene ----------
let renderer = null;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); } catch (e) { $('tt-oops').hidden = false; }

const scene = new THREE.Scene();
scene.background = new THREE.Color(models.PAL.sky);
scene.fog = new THREE.Fog(models.PAL.sky, 90, 230);
const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 4000);
scene.add(new THREE.HemisphereLight('#fff6e6', '#d9b99a', 1.5));
const sun = new THREE.DirectionalLight('#fff1d6', 2.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);
if (renderer) {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
}

const controls = new OrbitControls(camera, canvas);
// Two fingers slide the table about as they pinch, and so does a right-button (or pen barrel
// button) drag: the only other way to move across it was W/A/S/D. It slides along the grass,
// never up into the sky, and never so far that the layout is lost (keepTableNear below).
controls.enablePan = true;
controls.screenSpacePanning = false;
controls.mouseButtons.MIDDLE = THREE.MOUSE.ROTATE;
controls.enableDamping = true;
controls.minPolarAngle = 0.15;
controls.maxPolarAngle = 1.36;                  // stay above the grass plane
controls.target.set(0, 0.6, 0);
let zoomed = false;                             // once she has zoomed, a resize leaves the distance alone
let view = 'table';
canvas.addEventListener('wheel', () => { if (view === 'table') zoomed = true; }, { passive: true });
canvas.addEventListener('touchstart', (e) => { if (view === 'table' && e.touches.length > 1) zoomed = true; }, { passive: true });
// a slide may wander off, but the point looked at stays within a short walk of what is built
function keepTableNear() {
  if (!sim || view !== 'table') return;
  const { x0, x1, z0, z1 } = sim.layout.box, m = 10, t = controls.target;
  const dx = Math.min(x1 + m, Math.max(x0 - m, t.x)) - t.x, dz = Math.min(z1 + m, Math.max(z0 - m, t.z)) - t.z;
  if (dx || dz) { t.x += dx; t.z += dz; camera.position.x += dx; camera.position.z += dz; }
}
controls.addEventListener('change', keepTableNear);

// ---------- one layout ----------
let sim = null, world = null, cars = [], fit = 60;
let locos = new Map();                          // each train's engine model, by train id
let activeFirst = 0;                            // where the driven train starts in `cars`
let pov = { driver: 0, passenger: 0 };          // which model in `cars` each riding view sits in
let trainSig = '';
let couplings = [];
const PATH_STRIP = new THREE.BoxGeometry(1, 0.03, 0.9);
PATH_STRIP.userData.shared = true;
const pathMat = new THREE.MeshStandardMaterial({ color: models.PAL.bed, flatShading: true, roughness: 1 });                             // { bar, i }: the bar from vehicle i to i + 1
const COUPLING_BAR = new THREE.BoxGeometry(1, 0.09, 0.16);
COUPLING_BAR.userData.shared = true;
const couplingMat = new THREE.MeshStandardMaterial({ color: models.PAL.locoDark, flatShading: true });                              // which vehicles are coupled to which, as painted
let inside = 1;                                 // which side of the train faces the middle of the loop
let tableCam = null;                            // where the layout camera was, to go back to after a ride
let buildTool = null, branchSide = 1, trackDrag = null, switchTargets = [];
const buildRay = new THREE.Raycaster(), buildNdc = new THREE.Vector2();
const grassPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), buildHit = new THREE.Vector3();
const trackPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -models.RAIL_TOP);
const puffs = [];
let puffAt = 0;

// Free what a removed model held on the GPU. Materials come from shared caches and stay.
function disposeTree(root) {
  root.traverse((o) => {
    if (o.isInstancedMesh) o.dispose();
    if (o.userData.puff) o.material.dispose();
    else if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
  });
}

// The model of a thing in the layout remembers which thing it is.
function tag(model, ref) { model.userData.ref = ref; return model; }

function paintWorld(resetCamera = false, refitCamera = true) {
  if (world) {
    scene.remove(world);
    disposeTree(world);
  }
  clearGhost();
  boardingWalkers.length = 0;
  _prevStationWaits.clear();
  _prevPassengers = sim ? sim.passengers() : 0;
  world = new THREE.Group();
  const L = sim.layout;
  const track = models.makeTrack(L, poseOn);
  switchTargets = [];
  track.traverse((o) => { if (o.userData.switchId != null) switchTargets.push(o); });
  world.add(models.makeGround(), track);
  for (const item of L.scenery) world.add(tag(models.makeScenery(item), item));
  for (const station of L.stations) world.add(tag(models.makeStation(sim.stationPose(station)), station));
  for (const b of L.businesses) world.add(tag(models.makeBusiness(sim.businessPose(b)), b));
  for (const c of L.cargo) {
    world.add(tag(models.makeCargoStation(sim.cargoPose(c)), c));
    // a dirt path from the cargo station to each business it serves
    for (const b of sim.servedBy(c)) {
      const at = sim.businessPose(b), x0 = c.x, z0 = c.z, x1 = at.free ? at.x : at.bx, z1 = at.free ? at.z : at.bz;
      const len = Math.hypot(x1 - x0, z1 - z0);
      const path = new THREE.Mesh(PATH_STRIP, pathMat);
      path.position.set((x0 + x1) / 2, 0.025, (z0 + z1) / 2);
      path.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
      path.scale.set(len, 1, 1);
      path.receiveShadow = true;
      world.add(path);
    }
  }
  // every train's vehicles in one list, in the order sim.cars() gives them
  const poses = sim.cars();
  locos = new Map();
  cars = poses.map((c) => {
    if (c.kind === 'loco') { const m = models.makeLoco(); if (!locos.has(c.train)) locos.set(c.train, m); return m; }
    if (c.kind === 'carriage') return models.makeCarriage(models.PAL.carriages[c.vid % models.PAL.carriages.length]);
    return models.makeWagon(c.kind);
  });
  activeFirst = Math.max(0, poses.findIndex((c) => c.train === sim.S.id));
  // Driver rides in the driven train's engine, Passenger in its first coach (or the engine)
  const mine = poses.map((c, i) => ({ c, i })).filter(({ c }) => c.train === sim.S.id);
  const engine = mine.find(({ c }) => c.kind === 'loco'), coach = mine.find(({ c }) => c.kind === 'carriage');
  pov = { driver: engine ? engine.i : activeFirst, passenger: coach ? coach.i : (engine ? engine.i : activeFirst) };
  trainSig = signature();
  world.add(...cars);
  // one coupling bar between each pair of coupled vehicles
  couplings = [];
  poses.forEach((c, i) => {
    if (i + 1 < poses.length && poses[i + 1].train === c.train) {
      const bar = new THREE.Mesh(COUPLING_BAR, couplingMat);
      couplings.push({ bar, i });
      world.add(bar);
    }
  });
  world.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  puffs.length = 0;
  for (let i = 0; i < PUFFS; i++) { const p = models.makePuff(); p.userData = { puff: true, life: 0 }; puffs.push(p); world.add(p); }
  scene.add(world);

  // the sun's shadow has to cover the layout, and the camera to frame it
  const r = Math.hypot(L.table.hx, L.table.hz) + 3;
  sun.position.set(L.table.hx * 0.7, 34, L.table.hz * 0.9 + 6);
  Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 120 });
  sun.shadow.camera.updateProjectionMatrix();
  inside = Math.sign(L.pieces.reduce((s, p) => s + (p.turn || 0), 0)) || 1;
  // the reverser lever stands on the driver's side of the boiler, where the Driver view sees it
  for (const m of locos.values()) if (m.userData.reverser) m.userData.reverser.position.z = 0.3 * inside;
  if (resetCamera) { zoomed = false; tableCam = null; }
  seatCars();
  frame(resetCamera, refitCamera);
  place();
  lastStationWaitSig = '';
  lastBusinessSig = businessSig();
}
let lastStationWaitSig = '', lastBusinessSig = '';
// which vehicles make up which train: when it changes (coupling, a new wagon) the trains are repainted
const signature = () => sim.trains.map((tr) => tr.cars.map((c) => c.vid).join('.')).join('|');
const businessSig = () => sim.layout.businesses.map((b) => `${b.id}:${JSON.stringify(b.stock)}${JSON.stringify(b.inbox)}`).join(',');
const boardingWalkers = [];
/* The little people walking between platform and train. They share their geometry and
   colours (built once, never disposed), and shrink away at the end of their walk instead of
   fading, so no walker needs a material of its own. */
const WALKER_BODY = new THREE.CylinderGeometry(0.18, 0.22, 0.5, 8);
const WALKER_HEAD = new THREE.CylinderGeometry(0.15, 0.15, 0.18, 8);
WALKER_BODY.userData.shared = WALKER_HEAD.userData.shared = true;
const WALKER_SHIRTS = SHIRTS.map((color) => new THREE.MeshStandardMaterial({ color, flatShading: true }));
const WALKER_SKIN = new THREE.MeshStandardMaterial({ color: '#f0c9a0', flatShading: true });
function makeWalker(i) {
  const pg = new THREE.Group();
  const body = new THREE.Mesh(WALKER_BODY, WALKER_SHIRTS[i % WALKER_SHIRTS.length]);
  body.position.y = 0.25;
  const head = new THREE.Mesh(WALKER_HEAD, WALKER_SKIN);
  head.position.y = 0.59;
  pg.add(body, head);
  return pg;
}
function spawnBoardingWalkers(station, count) {
  if (!world || count <= 0) return;
  const pose = sim.stationPose(station);
  const z = 0.35;
  for (let i = 0; i < Math.min(count, 8); i++) {
    const px = -2.0 + (i % 6) * 0.9;
    const pz = z - 0.2 + (i >= 6 ? 0.3 : 0);
    const pg = makeWalker(i);
    const cos = Math.cos(-pose.h), sin = Math.sin(-pose.h);
    pg.position.set(pose.x + px * cos - pz * sin, 0.34, pose.z + px * sin + pz * cos);
    pg.userData = { isWalker: true, life: 2.8 + Math.random() * 0.6, toTrain: true };
    world.add(pg);
    boardingWalkers.push({ mesh: pg });
  }
}
function spawnAlightingWalkers(station, count) {
  if (!world || count <= 0) return;
  const pose = sim.stationPose(station);
  const car = cars[pov.passenger];
  const startPos = car ? { x: car.position.x, z: car.position.z } : { x: pose.x, z: pose.z };
  for (let i = 0; i < Math.min(count, 6); i++) {
    const pg = makeWalker(i);
    pg.position.set(startPos.x + (Math.random() - 0.5) * 1.5, 0.34, startPos.z + (Math.random() - 0.5) * 1.5);
    pg.userData = { isWalker: true, life: 1.2 + Math.random() * 0.4, toTrain: false, stationPose: pose };
    world.add(pg);
    boardingWalkers.push({ mesh: pg });
  }
}
const _prevStationWaits = new Map();
let _prevPassengers = 0;
function refreshStationsIfChanged() {
  if (!sim || !world || !sim.layout) return;
  const stations = sim.layout.stations || [];
  const sig = stations.map((s) => `${s.id}:${s.wait || 0}:${sim.stationPose(s).lit ? 1 : 0}`).join(',');
  const curPax = sim.passengers();
  const coach = cars[pov.passenger];
  if (curPax < _prevPassengers && sim.S.speed < 0.35 && coach) {
    let nearest = null, nd = Infinity;
    for (const st of stations) {
      const d = Math.hypot(st.x - coach.position.x, st.z - coach.position.z);
      if (d < nd) { nd = d; nearest = st; }
    }
    if (nearest && nd < 7) spawnAlightingWalkers(nearest, _prevPassengers - curPax);
  }
  _prevPassengers = curPax;
  const bsig = businessSig();
  if (bsig !== lastBusinessSig) {
    const old = [];
    world.traverse((o) => { if (o.userData && o.userData.businessId != null) old.push(o); });
    for (const o of old) { world.remove(o); disposeTree(o); }
    for (const b of sim.layout.businesses) {
      const m = tag(models.makeBusiness(sim.businessPose(b)), b);
      m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      world.add(m);
    }
    lastBusinessSig = bsig;
  }
  if (sig === lastStationWaitSig) return;
  for (const st of stations) {
    const prevWait = _prevStationWaits.get(st.id) ?? (st.wait || 0);
    const curWait = st.wait || 0;
    if (curWait < prevWait) spawnBoardingWalkers(st, prevWait - curWait);
    _prevStationWaits.set(st.id, curWait);
  }
  const toRemove = [];
  world.traverse((o) => { if (o.userData && o.userData.stationId != null) toRemove.push(o); });
  for (const o of toRemove) { world.remove(o); disposeTree(o); }
  for (const station of stations) {
    const m = tag(models.makeStation(sim.stationPose(station)), station);
    m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    world.add(m);
  }
  lastStationWaitSig = sig;
}

// Lay out `seed` as the home railway or as a visit, from that slot's save unless `fresh`.
function build(seed, as = 'home', fresh = false) {
  mode = as; seedNow = seed;
  const saved = fresh ? null : (as === 'home' ? homeSave : visitSave).load();
  if (moving) cancelMove();
  selected = null;
  sim = createTrain({ seed, saved, on: onEvent, unlockAll: UNLOCK_ALL });
  setBuildTool(null);
  paintWorld(true);
  setThrottle(0);
  showReverser();
  showMode();
  hud(true);
}

// Stand the camera far enough back that the whole layout is in view at this window shape.
function frame(reset, refitCamera = true) {
  const w = stage.clientWidth || 1, h = stage.clientHeight || 1;
  if (renderer) renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  if (!sim || view !== 'table') { camera.clearViewOffset(); return; }   // riding, the camera is the train's business
  if (!refitCamera) { shiftPicture(w, h); return; }   // keep drag coordinates stable while preview pieces change
  const { x0, x1, z0, z1 } = sim.layout.box;
  if (reset) controls.target.set((x0 + x1) / 2, 0.6, (z0 + z1) / 2);   // aim at the middle of what is built
  const off = camera.position.clone().sub(controls.target);
  // on an upright screen the layout is looked at along its length
  if (reset) off.setFromSphericalCoords(1, VIEW_POLAR, VIEW_AZIMUTH + (camera.aspect < 0.8 ? Math.PI / 2 : 0));
  /* The clear band is below the readouts along the top and above the controls card, both
     measured, so a short, wide window that the card covers more of still shows the whole
     layout. Find the nearest distance at which the layout's four corners are no taller than
     that band, then slide the picture up or down so the layout sits in the middle of it. */
  const box = stage.getBoundingClientRect();
  const ndcY = (px) => 1 - 2 * (px - box.top) / (box.height || 1);
  const card = $('tt-controls').getBoundingClientRect(), readout = document.querySelector('.tt-hud').getBoundingClientRect();
  // on an upright phone the tools are a row across the top, so the band starts under them
  const tools = $('tt-builder').getBoundingClientRect();
  const under = tools.width > box.width * 0.6 ? Math.max(readout.bottom, tools.bottom) : readout.bottom;
  const top = readout.height ? Math.min(0.92, ndcY(under) - 0.03) : 0.86;
  /* A short window (a phone on its side) has too little height between the readout and the
     card to show the layout at any size, so there the near edge may run down behind the card
     (zooming in), and the band stops short of the tool column down the right. */
  const short = box.height < SHORT_STAGE;
  const bottom = short ? -0.9 : card.height ? Math.min(top - 0.6, ndcY(card.top) + 0.04) : -0.7;
  const ndcX = (px) => 2 * (px - box.left) / (box.width || 1) - 1;
  const right = short && tools.width && tools.height > box.height * 0.5 ? Math.max(0, ndcX(tools.left) - 0.03) : 0.95;
  const left = -0.95;
  camera.clearViewOffset();
  let span = null;
  const fits = (dist) => {
    camera.position.copy(controls.target).addScaledVector(off.normalize(), dist);
    camera.lookAt(controls.target);
    camera.updateMatrixWorld();
    let lowX = Infinity, highX = -Infinity, lowY = Infinity, highY = -Infinity;
    for (const x of [x0 - 1.5, x1 + 1.5]) for (const z of [z0 - 1.5, z1 + 1.5]) {
      corner.set(x, 0, z).project(camera);
      if (!short && Math.abs(corner.x) > 0.95) return false;
      lowX = Math.min(lowX, corner.x); highX = Math.max(highX, corner.x);
      lowY = Math.min(lowY, corner.y); highY = Math.max(highY, corner.y);
    }
    span = { lowX, highX, lowY, highY };
    return highX - lowX <= right - left && highY - lowY <= top - bottom;
  };
  const here = off.length();
  let lo = 5, hi = 500;
  for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (fits(mid)) hi = mid; else lo = mid; }
  fit = hi;
  fits(fit);
  pictureShift = ((top + bottom) - (span.lowY + span.highY)) / 2;   // in NDC, + moves the picture up
  pictureShiftX = short ? ((left + right) - (span.lowX + span.highX)) / 2 : 0;   // in NDC, + moves it right
  controls.minDistance = 7;
  controls.maxDistance = fit * 1.35;
  scene.fog.near = fit * 1.8; scene.fog.far = fit * 4.5;     // blend the grass plane into the background
  camera.position.copy(controls.target).addScaledVector(off.normalize(), reset || !zoomed ? fit : Math.min(here, controls.maxDistance));
  shiftPicture(w, h);
  controls.update();
}
let pictureShift = 0, pictureShiftX = 0;
function shiftPicture(w, h) {
  if (Math.abs(pictureShift) < 1e-4 && Math.abs(pictureShiftX) < 1e-4) camera.clearViewOffset();
  else camera.setViewOffset(w, h, -pictureShiftX * w / 2, pictureShift * h / 2, w, h);
}
const corner = new THREE.Vector3();
new ResizeObserver(() => frame(false)).observe(stage);

// ---------- drawing ----------
function place() {
  const poses = sim.cars();
  const byId = new Map(sim.trains.map((tr) => [tr.id, tr]));
  poses.forEach((p, i) => {
    const car = cars[i], tr = byId.get(p.train);
    car.position.set(p.x, models.RAIL_TOP + p.y, p.z);
    car.rotation.set(0, -p.h, p.pitch);
    models.roll(car, tr.roll);
    if (car.userData.reverser) car.userData.reverser.rotation.z = -LEVER * tr.dir;
    // what it carries: one mesh per load of the good aboard, one figure per passenger
    const loads = car.userData.loads;
    if (loads) for (const [good, meshes] of Object.entries(loads)) {
      meshes.forEach((m, k) => { m.visible = !!p.load && p.load.good === good && k < p.load.n; });
    }
    const seats = car.userData.interiorPassengers;
    if (seats) seats.forEach((seat, s) => { seat.visible = s < p.riders; });
    // the models' own couplers are hidden: the bars below join the vehicles instead
    car.traverse((o) => { if (o.userData && o.userData.isCoupler === 'back') o.visible = false; });
    car.visible = !(moving && moving.type === 'wagons' && moving.ref.id === p.train);
  });
  /* Each bar runs from the back of one vehicle to the front of the next, so on a curve, where
     the two point different ways, it bends across the gap instead of sticking out straight. */
  for (const { bar, i } of couplings) {
    const a = poses[i], b = poses[i + 1];
    const ax = a.x - Math.cos(a.h) * a.len / 2, az = a.z - Math.sin(a.h) * a.len / 2;
    const bx = b.x + Math.cos(b.h) * b.len / 2, bz = b.z + Math.sin(b.h) * b.len / 2;
    const len = Math.hypot(bx - ax, bz - az);
    bar.position.set((ax + bx) / 2, models.RAIL_TOP + 0.54 + (a.y + b.y) / 2, (az + bz) / 2);
    bar.rotation.set(0, -Math.atan2(bz - az, bx - ax), 0);
    bar.scale.set(len + 0.5, 1, 1);
    bar.visible = !(moving && moving.type === 'wagons' && moving.ref.id === a.train);
  }
}

const chimney = new THREE.Vector3();
function puff(size = 1, trainId = sim.S.id) {
  const loco = locos.get(trainId), tr = sim.trains.find((x) => x.id === trainId);
  if (!loco || !tr) return;
  const p = puffs[puffAt]; puffAt = (puffAt + 1) % puffs.length;
  loco.updateMatrixWorld();
  p.position.copy(loco.localToWorld(chimney.copy(loco.userData.chimney)));
  const h = -loco.rotation.y, v = tr.speed * tr.moving * 0.3;
  Object.assign(p.userData, {
    life: PUFF_LIFE, size,
    vx: Math.cos(h) * v + (Math.random() - 0.5) * 0.5, vy: 1.7 + Math.random() * 0.5, vz: Math.sin(h) * v + (Math.random() - 0.5) * 0.5,
    spin: (Math.random() - 0.5) * 3,
  });
  p.rotation.set(Math.random() * 3, Math.random() * 3, 0);
  p.visible = true;
}

const idle = new Map();                          // seconds each engine has stood without a puff
function steam(dt) {
  for (const tr of sim.trains) {
    if (tr.speed >= 0.05) continue;
    const t = (idle.get(tr.id) || 0) + dt;
    if (t > IDLE_PUFF) { idle.set(tr.id, 0); puff(0.7, tr.id); } else idle.set(tr.id, t);
  }
  for (const p of puffs) {
    const u = p.userData;
    if (u.life <= 0) continue;
    u.life -= dt;
    if (u.life <= 0) { p.visible = false; continue; }
    const age = 1 - u.life / PUFF_LIFE;
    p.position.x += u.vx * dt; p.position.y += u.vy * dt; p.position.z += u.vz * dt;
    u.vx *= 1 - dt; u.vz *= 1 - dt;
    p.rotation.y += u.spin * dt;
    p.scale.setScalar(u.size * (0.7 + age * 1.9));
    p.material.opacity = 0.9 * (1 - age) ** 1.5;
  }
}

let hudSpeed = -1, hudPax = '', hudCargo = '';
function hud(force) {
  const mph = Math.round(sim.S.speed * MPH);
  if (force || mph !== hudSpeed) { hudSpeed = mph; $('tt-speed').textContent = mph + ' mph'; }
  // passengers on board, and the stations they are going to
  const pax = `${sim.passengers()}/${sim.capacity()}`;
  const going = [...sim.destinations().keys()].filter((id) => id != null).map((id) => sim.stationName(id));
  const paxLine = pax + (going.length ? ' · for ' + going.join(', ') : '');
  if (force || paxLine !== hudPax) {
    hudPax = paxLine;
    $('tt-passengers').textContent = pax;
    $('tt-dest').textContent = going.length ? 'for ' + going.join(', ') : '';
    $('tt-dest').hidden = !going.length;
    $('tt-pax-wrap').hidden = sim.capacity() === 0;
  }
  const cargo = sim.cargo();
  const places = cargo.n ? cargoPlaces() : '';
  const cargoLine = cargo.hold ? `${cargo.n}/${cargo.hold}|${places}` : '';
  if (force || cargoLine !== hudCargo) {
    hudCargo = cargoLine;
    $('tt-cargo').textContent = `${cargo.n}/${cargo.hold}`;
    $('tt-cargo-to').textContent = places;
    $('tt-cargo-to').hidden = !places;
    $('tt-cargo-wrap').hidden = !cargo.hold;
  }
}

let last = 0;
function draw(now = performance.now()) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
  if (signature() !== trainSig) paintWorld(false, false);
  place();
  steam(dt);
  refreshStationsIfChanged();
  // animate boarding/alighting walkers
  for (let i = boardingWalkers.length - 1; i >= 0; i--) {
    const w = boardingWalkers[i];
    w.mesh.userData.life -= dt;
    if (w.mesh.userData.toTrain) {
      const car = cars[activeFirst + 1] || cars[activeFirst];
      if (car) {
        const tx = car.position.x, tz = car.position.z;
        const dx = tx - w.mesh.position.x, dz = tz - w.mesh.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.35) {
          w.mesh.position.x += (dx / Math.max(dist, 0.001)) * dt * 2.8;
          w.mesh.position.z += (dz / Math.max(dist, 0.001)) * dt * 2.8;
        } else {
          w.mesh.userData.life = Math.min(w.mesh.userData.life, 0.25);
        }
      } else {
        w.mesh.userData.life = Math.min(w.mesh.userData.life, 0.25);
      }
    } else {
      const sp = w.mesh.userData.stationPose;
      if (sp) {
        const tx = sp.x, tz = sp.z;
        const dx = tx - w.mesh.position.x, dz = tz - w.mesh.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.6) {
          w.mesh.position.x += (dx / Math.max(dist, 0.001)) * dt * 1.8;
          w.mesh.position.z += (dz / Math.max(dist, 0.001)) * dt * 1.8;
        }
      }
    }
    const life = w.mesh.userData.life;
    w.mesh.scale.setScalar(Math.max(0.001, Math.min(1, life / 0.3)));
    if (life <= 0) {
      world.remove(w.mesh);
      boardingWalkers.splice(i, 1);
    }
  }
  hud(false);
  if (view === 'table') { if (controls.enabled) controls.update(); } else ride();
  placeSelection();
  updateLabels();
  if (renderer) renderer.render(scene, camera);
}

// ---------- riding the train ----------
// Driver and Passenger put the camera in a vehicle. It goes where the vehicle goes; dragging
// looks round from the seat, and the look goes back to its start when the view is chosen again.
const look = { yaw: 0, pitch: 0 };
const eye = new THREE.Vector3(), aim = new THREE.Vector3();
function ride() {
  const v = POV[view], car = cars[pov[view]];
  const yaw = v.yaw * inside + look.yaw, pitch = v.pitch + look.pitch;
  const bob = Math.sin(sim.S.odo * 2.4) * 0.012 * sim.S.speed / TOP_SPEED;
  eye.set(v.x, v.y + bob, v.z * inside);
  aim.set(Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch), Math.cos(pitch) * Math.sin(yaw)).add(eye);
  car.updateMatrixWorld();
  camera.position.copy(car.localToWorld(eye));
  camera.lookAt(car.localToWorld(aim));
}

// From a seat inside it a carriage is only its roof and window panes seen from behind, so
// the passenger's own carriage is not drawn; the window frame on the page stands in for it.
function seatCars() {
  cars.forEach((c) => { c.visible = true; });
  cars.forEach((c) => {
    c.traverse((o) => {
      if (o.userData && o.userData.isCarriageWindow) o.visible = false;
    });
  });
}

function setView(v) {
  if (!VIEWS.includes(v) || v === view) return;
  if (view === 'table') tableCam = camera.position.clone();
  view = v;
  if (v !== 'table') { cancelTrackDrag(); setBuildTool(null); cancelMove(); }
  look.yaw = look.pitch = 0;
  controls.enabled = v === 'table' && !buildTool;
  camera.fov = v === 'table' ? FOV : POV_FOV;
  if (v !== 'table') camera.clearViewOffset();   // the table's picture shift is the table's alone
  camera.updateProjectionMatrix();

  $('tt-builder').hidden = v !== 'table';
  seatCars();
  for (const b of document.querySelectorAll('.tt-view')) {
    b.classList.toggle('on', b.dataset.view === v);
    b.setAttribute('aria-pressed', String(b.dataset.view === v));
  }
  // back on the table the camera is exactly where it was left, not refitted
  if (v === 'table') { if (tableCam) { camera.position.copy(tableCam); frame(false, false); controls.update(); } else frame(true); }
}
for (const b of document.querySelectorAll('.tt-view')) b.addEventListener('click', () => setView(b.dataset.view));

/* A ghost is a see-through copy of what is about to be put down, following the pointer:
   its own copies of the materials, so it can be faded and turned red where it will not fit. */
let ghost = null;                                // { key, obj, mats }
let armed = null;                                // { x, z }: where a finger's first tap showed the ghost
const BLOCKED = new THREE.Color('#e0412f');
function makeGhost(key, make) {
  if (ghost && ghost.key === key) return ghost.obj;
  clearGhost();
  const obj = make(), mats = [];
  obj.traverse((o) => {
    if (!o.isMesh) return;
    o.material = o.material.clone();
    Object.assign(o.material, { transparent: true, opacity: 0.55, depthWrite: false });
    o.userData.base = o.material.color.clone();
    o.castShadow = false;
    mats.push(o.material);
  });
  obj.userData = { ghost: key };
  world.add(obj);
  ghost = { key, obj, mats };
  return obj;
}
function tintGhost(blocked) {
  ghost.obj.traverse((o) => {
    if (o.isMesh && o.userData.base) o.material.color.copy(o.userData.base).lerp(BLOCKED, blocked ? 0.65 : 0);
  });
}
// a station, business or piece of scenery at pose { x, z, h | rot, blocked }
function showGhost(key, make, pose) {
  const obj = makeGhost(key, make);
  obj.position.set(pose.x, 0, pose.z);
  obj.rotation.set(0, pose.rot != null ? pose.rot : -pose.h, 0);
  tintGhost(!!pose.blocked);
}
// a run of vehicles along the track, one model per pose
function showTrainGhost(key, kinds, preview) {
  const obj = makeGhost(key, () => {
    const g = new THREE.Group();
    for (const kind of kinds) g.add(kind === 'carriage' ? models.makeCarriage() : kind === 'loco' ? models.makeLoco() : models.makeWagon(kind));
    return g;
  });
  preview.poses.forEach((p, i) => {
    const m = obj.children[i];
    if (!m) return;
    m.position.set(p.x, models.RAIL_TOP + p.y, p.z);
    m.rotation.set(0, -p.h, p.pitch);
    m.traverse((o) => { if (o.userData && o.userData.isCoupler) o.visible = false; });
  });
  tintGhost(!!preview.blocked);
}
function clearGhost() {
  armed = null;
  if (!ghost) return;
  world.remove(ghost.obj);
  disposeTree(ghost.obj);
  for (const m of ghost.mats) m.dispose();
  ghost = null;
}

/* Selecting: click a thing with no tool chosen (or put one down) and a ring marks it, with
   its buttons beside it: Move, Rotate and Delete for a station, business, building or tree;
   Move, Couple, Uncouple and Delete for loose wagons; Couple and Uncouple for your train. */
let selected = null, moving = null;
// how far a cargo station reaches, shown round one being placed, moved or selected
const reach = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.03, 48),
  new THREE.MeshBasicMaterial({ color: '#e3b34d', transparent: true, opacity: 0.16, depthWrite: false }));
reach.visible = false;
scene.add(reach);
function showReach(x, z) {
  reach.visible = true;
  reach.position.set(x, 0.02, z);
  reach.scale.set(CARGO_REACH, 1, CARGO_REACH);
}
const ringMat = new THREE.MeshBasicMaterial({ color: '#3f8062', transparent: true, opacity: 0.28, depthWrite: false });
const ring = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.04, 32), ringMat);
ring.visible = false;
scene.add(ring);
const selBar = $('tt-select');
function select(sel) {
  if (moving) cancelMove();
  selected = sel && sim.exists(sel) ? sel : null;
  ring.visible = !!selected;
  reach.visible = false;
  selBar.hidden = !selected;
  if (!selected) return;
  const pose = sim.selectionPose(selected);
  $('tt-select-name').textContent = pose.label;
  const kind = selected.type;
  const show = (act, on) => { selBar.querySelector(`[data-act="${act}"]`).hidden = !on; };
  show('move', kind !== 'train');
  show('rotate', kind === 'scenery' || kind === 'station' || kind === 'business' || kind === 'cargo');
  show('couple', kind === 'train' || kind === 'wagons');
  show('uncouple', (kind === 'train' || kind === 'wagons') && selected.ref.cars.length > 1);
  show('delete', kind !== 'train');
  placeSelection();
}
const anchor = new THREE.Vector3();

/* Name labels over every business and station, so it is plain where things go. While your
   train carries goods, each business that takes one of them says so ("↓ logs here") and the
   others fade back; a station someone on board is going to says so too. */
const labelBox = $('tt-labels');
const labels = new Map();                       // the thing in the layout -> { el, sig }
function label(ref, sig, html, cls, x, y, z) {
  let l = labels.get(ref);
  if (!l) { l = { el: document.createElement('div'), sig: '' }; labelBox.append(l.el); labels.set(ref, l); }
  if (l.sig !== sig) { l.el.innerHTML = html; l.el.className = 'tt-label ' + cls; l.sig = sig; }
  anchor.set(x, y, z).project(camera);
  const box = stage.getBoundingClientRect();
  const sx = (anchor.x + 1) / 2 * box.width, sy = (1 - anchor.y) / 2 * box.height;
  const off = anchor.z > 1 || sx < -40 || sx > box.width + 40 || sy < 40 || sy > box.height;
  l.el.hidden = off;
  if (!off) l.el.style.transform = `translate(${sx.toFixed(0)}px, ${sy.toFixed(0)}px) translate(-50%, -100%)`;
  return ref;
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// what the driven train is carrying, by good
const carrying = () => new Set(sim.S.cars.filter((c) => c.load).map((c) => c.load.good));
function updateLabels() {
  if (!sim || view !== 'table') { labelBox.hidden = true; return; }
  labelBox.hidden = false;
  const loads = carrying(), going = sim.destinations(), live = new Set();
  for (const b of sim.layout.businesses) {
    const def = BUSINESSES[b.kind], pose = sim.businessPose(b);
    const lonely = b.free && !sim.layout.cargo.some((c) => sim.servedBy(c).includes(b));
    // a business served by a cargo station is delivered to there, not at its own door
    const wants = b.free ? [] : (def.takes || []).filter((g) => loads.has(g));
    const ready = (def.makes || []).filter((g) => b.stock[g]).map((g) => `${b.stock[g]} ${GOODS[g].label}`);
    const trade = def.takes && def.makes ? `${def.takes.join(', ')} → ${def.makes.join(', ')}`
      : def.makes ? `makes ${def.makes.join(', ')}` : `takes ${def.takes.join(', ')}`;
    const html = `<b>${esc(def.label)}</b><small>${esc(trade)}</small>`
      + (ready.length ? `<small>ready: ${esc(ready.join(', '))}</small>` : '')
      + (wants.length ? `<em>↓ ${esc(wants.join(', '))} here</em>` : '')
      + (lonely ? '<small class="warn">no cargo station in reach</small>' : '');
    const cls = wants.length ? 'wants' : loads.size ? 'faded' : '';
    live.add(label(b, html + cls, html, cls, pose.bx, 4.2, pose.bz));
  }
  for (const c of sim.layout.cargo) {
    const served = sim.servedBy(c);
    const wants = [...new Set(served.flatMap((b) => (BUSINESSES[b.kind].takes || []).filter((g) => loads.has(g))))];
    const html = `<b>Cargo station</b><small>${served.length ? 'for ' + esc([...new Set(served.map((b) => BUSINESSES[b.kind].label))].join(', ')) : 'nothing in reach'}</small>`
      + (wants.length ? `<em>↓ ${esc(wants.join(', '))} here</em>` : '');
    const cls = 'cargo' + (wants.length ? ' wants' : loads.size ? ' faded' : '');
    live.add(label(c, html + cls, html, cls, c.x, 3.4, c.z));
  }
  for (const st of sim.layout.stations) {
    const pose = sim.stationPose(st), here = going.get(st.id) || 0;
    const html = `<b>${esc(pose.name)}</b>` + (pose.wait ? `<small>${pose.wait} waiting</small>` : '')
      + (here ? `<em>${here} getting off here</em>` : '');
    const cls = 'station' + (here ? ' wants' : '');
    live.add(label(st, html + cls, html, cls, pose.x, 3.2, pose.z));
  }
  for (const [ref, l] of labels) if (!live.has(ref)) { l.el.remove(); labels.delete(ref); }
}

// Where the goods on board can go: "logs → Sawmill".
function cargoPlaces() {
  const out = [];
  for (const good of carrying()) {
    const takers = [...new Set(sim.layout.businesses.filter((b) => (BUSINESSES[b.kind].takes || []).includes(good)
      && (!b.free || sim.layout.cargo.some((c) => sim.servedBy(c).includes(b)))).map((b) => BUSINESSES[b.kind].label))];
    const wanted = Object.entries(BUSINESSES).filter(([, d]) => (d.takes || []).includes(good)).map(([, d]) => d.label);
    out.push(`${GOODS[good].label} → ${takers.length ? takers.join(' or ') : 'build ' + anA(wanted[0].toLowerCase())}`);
  }
  return out.join(' · ');
}
// keep the ring under it and the buttons beside it as the camera and the trains move
function placeSelection() {
  if (!selected) return;
  if (!sim.exists(selected) || view !== 'table') { if (!sim.exists(selected)) select(null); else { selBar.hidden = true; ring.visible = false; } return; }
  const pose = sim.selectionPose(selected);
  ring.visible = true;
  ring.position.set(pose.x, 0.03, pose.z);
  ring.scale.set(pose.r, 1, pose.r);
  if (selected.type === 'cargo' && !moving) showReach(selected.ref.x, selected.ref.z);
  anchor.set(pose.x, 0, pose.z).project(camera);
  const box = stage.getBoundingClientRect();
  const sx = (anchor.x + 1) / 2 * box.width, sy = (1 - anchor.y) / 2 * box.height;
  selBar.hidden = anchor.z > 1 || sx < 0 || sx > box.width || sy < 0 || sy > box.height;
  selBar.style.left = Math.max(8, Math.min(box.width - selBar.offsetWidth - 8, sx - selBar.offsetWidth / 2)) + 'px';
  selBar.style.top = Math.max(52, Math.min(box.height - selBar.offsetHeight - 100, sy + 28)) + 'px';
  if (selected.type === 'train' || selected.type === 'wagons') {
    selBar.querySelector('[data-act="couple"]').disabled = !sim.canCouple(selected.ref);
    selBar.querySelector('[data-act="uncouple"]').disabled = selected.ref.speed > 0.05;
  }
}

// Move: the thing is lifted (hidden) and a ghost of it follows the pointer until a click.
function startMove() {
  if (!selected || selected.type === 'train') return;
  moving = selected;
  selBar.hidden = true;
  ring.visible = false;
  stage.classList.add('is-moving');
  hideMoving(true);
  $('tt-move-back').hidden = false;
  $('tt-builder-status').textContent = 'Move the pointer to where it should go, and click to put it down. Esc puts it back.';
}
function hideMoving(hide) {
  if (!moving || !world) return;
  world.traverse((o) => { if (o.userData && o.userData.ref === moving.ref) o.visible = !hide; });
}
function ghostFor(sel) {
  const r = sel.ref;
  if (sel.type === 'scenery') return () => models.makeScenery({ ...r, x: 0, z: 0, rot: 0 });
  if (sel.type === 'station') return () => models.makeStation({ ...sim.stationPose(r), x: 0, z: 0, h: 0 });
  if (sel.type === 'cargo') return () => models.makeCargoStation({ x: 0, z: 0, h: 0 });
  return () => models.makeBusiness({ ...sim.businessPose(r), x: 0, z: 0, h: 0 });
}
function followPointer(e) {
  const p = moving.type === 'wagons' ? trackFromPointer(e) : groundFromPointer(e);
  if (!p) return;
  const preview = sim.moveTo(moving, p.x, p.z, false);
  if (preview.reason === 'no-track') { clearGhost(); return; }
  if (moving.type === 'wagons') showTrainGhost('move', moving.ref.cars.map((c) => c.kind), preview);
  else {
    const key = moving.type === 'business' ? `move:${preview.free ? 'free' : 'own'}` : 'move';
    const make = moving.type === 'business'
      ? () => models.makeBusiness({ ...sim.businessPose(moving.ref), x: 0, z: 0, h: 0, free: preview.free })
      : ghostFor(moving);
    showGhost(key, make, { x: preview.x, z: preview.z, h: preview.h, rot: moving.type === 'scenery' ? moving.ref.rot : null, blocked: !preview.ok });
  }
  if (moving.type === 'cargo') showReach(preview.x, preview.z); else reach.visible = false;
}
function putDown(e) {
  const p = moving.type === 'wagons' ? trackFromPointer(e) : groundFromPointer(e);
  const result = p ? sim.moveTo(moving, p.x, p.z, true) : { ok: false, reason: 'no-track' };
  if (!result.ok) {
    $('tt-builder-status').textContent = result.reason === 'no-track'
      ? (moving.type === 'wagons' ? 'Put it on the track.' : 'Put it beside the track.') : 'No room there. Try somewhere clearer.';
    return;
  }
  const sel = moving;
  moving = null;
  $('tt-move-back').hidden = true;
  reach.visible = false;
  stage.classList.remove('is-moving');
  clearGhost();
  paintWorld(false, false);
  keep();
  select(sel);
  $('tt-builder-status').textContent = 'Moved.';
}
function cancelMove() {
  reach.visible = false;
  if (!moving) return;
  hideMoving(false);
  moving = null;
  $('tt-move-back').hidden = true;
  stage.classList.remove('is-moving');
  clearGhost();
}

function act(what) {
  if (!selected) return;
  const status = (text) => { $('tt-builder-status').textContent = text; };
  if (what === 'close') { select(null); return; }
  if (what === 'move') { startMove(); return; }
  if (what === 'rotate') {
    const r = sim.rotate(selected);
    if (!r.ok) { status('No room to turn it round on the other side of the track.'); return; }
    paintWorld(false, false); keep(); select(selected);
    status(selected.type === 'scenery' ? 'Turned.' : 'Turned round to the other side of the track.');
    return;
  }
  if (what === 'delete') {
    const r = sim.remove(selected);
    if (r.ok) { select(null); paintWorld(false, false); keep(); status('Removed.'); }
    return;
  }
  if (what === 'couple') {
    const r = sim.coupleNear(selected.ref);
    if (!r.ok) {
      status(r.reason === 'moving' ? 'Stop the train first.' : 'Nothing near enough to couple to. Bring it within a few units, or drive gently into it.');
      return;
    }
    paintWorld(false, false); keep();
    select(selected);
    return;
  }
  if (what === 'uncouple') {
    const t = selected.ref;
    const i = selected.gap != null && selected.gap < t.cars.length - 1 ? selected.gap : t.cars.length - 2;
    const r = sim.uncoupleTrain(t, i);
    if (!r.ok) { status(r.reason === 'moving' ? 'Stop the train before uncoupling.' : 'There is nothing to uncouple here.'); return; }
    paintWorld(false, false); keep();
    select({ ...selected, gap: null });
    status(`Uncoupled: ${r.rear} left standing behind.`);
  }
}
for (const b of selBar.querySelectorAll('[data-act]')) b.addEventListener('click', () => act(b.dataset.act));

// A click (not a drag) on the table with no tool picks whatever is under it.
let pressAt = null;
canvas.addEventListener('pointerdown', (e) => { pressAt = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId }; });
canvas.addEventListener('pointerup', (e) => {
  const press = pressAt;
  pressAt = null;
  if (!press || press.id !== e.pointerId || view !== 'table' || buildTool || moving || trackDrag) return;
  if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > 6 || performance.now() - press.t > 600) return;
  rayFromPointer(e);
  const hit = buildRay.intersectObjects(world.children, true).find((h) => !h.object.userData.puff);
  const at = hit ? hit.point : groundFromPointer(e);
  if (!at) return;
  const sel = sim.pickAt(at.x, at.z);
  if (sel) {
    select(sel);
    $('tt-builder-status').textContent = sel.type === 'train' ? 'Your train: couple on what stands near it, or uncouple at the coupling you clicked.'
      : sel.type === 'wagons' ? 'Move it along the track, couple it to what stands near, or take it off.' : 'Move it, turn it or delete it.';
  } else select(null);
});

/* The Business, Building and Wagon tools each choose what to place from a tray of chips along
   the bottom. A locked chip says what delivering will unlock it. */
const chosen = { business: 'forest', building: 'tree', wagon: 'open' };
const WAGON_CARRIES = { carriage: 'passengers', open: 'logs, stone', flat: 'planks, bricks', van: 'grain, flour', tanker: 'milk' };
function choices(tool) {
  if (tool === 'business') {
    return Object.entries(BUSINESSES).map(([kind, def]) => ({
      kind, label: def.label,
      note: def.takes && def.makes ? `${def.takes.join(', ')} → ${def.makes.join(', ')}`
        : def.makes ? `makes ${def.makes.join(', ')}` : `takes ${def.takes.join(', ')}`,
      unlock: def.unlock,
    }));
  }
  if (tool === 'building') return Object.entries(BUILDINGS).map(([kind, def]) => ({ kind, label: def.label, note: '', unlock: def.unlock }));
  if (tool === 'wagon') return WAGONS.map((kind) => ({ kind, label: KINDS[kind].label, note: WAGON_CARRIES[kind] }));
  return null;
}
function showTray() {
  const tray = $('tt-tray'), list = choices(buildTool);
  tray.hidden = !list;
  tray.textContent = '';
  if (!list) return;
  const have = sim.delivered;
  for (const c of list) {
    const open = sim.isUnlocked(c.kind);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tt-chip' + (chosen[buildTool] === c.kind ? ' on' : '');
    b.dataset.kind = c.kind;
    b.disabled = !open;
    b.setAttribute('aria-pressed', String(chosen[buildTool] === c.kind));
    const name = document.createElement('b');
    name.textContent = c.label;
    const small = document.createElement('small');
    small.textContent = open ? c.note : `🔒 ${Math.min(have[c.unlock.good] || 0, c.unlock.n)}/${c.unlock.n} ${GOODS[c.unlock.good].label} delivered`;
    b.append(name, small);
    if (!open) b.title = `Deliver ${c.unlock.n} loads of ${GOODS[c.unlock.good].label} to unlock`;
    b.addEventListener('click', () => { chosen[buildTool] = c.kind; clearGhost(); showTray(); showToolHelp(); });
    tray.append(b);
  }
}

let noteTimer = 0;
function note(text) {
  const el = $('tt-note');
  el.textContent = text;
  el.hidden = false;
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => { el.hidden = true; }, NOTE_TIME);
}

const anA = (word) => (/^[aeiou]/.test(word) ? 'an ' : 'a ') + word;
function showToolHelp() {
  const pick = (tool) => {
    const list = choices(tool);
    return list ? (list.find((c) => c.kind === chosen[tool]) || list[0]).label : '';
  };
  const help = {
    track: 'Track appears as you drag from a straight or siding end. Pull back to remove pieces; release to keep. Press R to flip sides.',
    station: 'Click beside the track to put a passenger station on that side of it.',
    cargo: 'Click beside the track for a cargo station. It serves every business within its ring.',
    business: `Click right beside the track to put ${anA(pick('business').toLowerCase())} there with its own platform, or further out for one a cargo station serves.`,
    building: `Click clear grass to build: ${pick('building')}.`,
    wagon: `Click the track to put down ${anA(pick('wagon').toLowerCase())}. Drive gently into it to couple it on.`,
    delete: 'Click a siding, station, business, loose wagon or scenery to remove it.',
  };
  $('tt-builder-status').textContent = help[buildTool] || '';
}

function setBuildTool(tool) {
  buildTool = tool;
  controls.enabled = view === 'table';
  stage.classList.toggle('is-building', !!buildTool);
  stage.classList.remove('is-switch-hover');
  clearGhost();
  for (const b of document.querySelectorAll('.tt-tool')) {
    const active = b.dataset.tool === buildTool;
    b.classList.toggle('on', active);
    b.setAttribute('aria-pressed', String(active));
  }
  $('tt-flip').hidden = buildTool !== 'track';
  showTray();
  showToolHelp();
}

function flipCurve() {
  branchSide *= -1;
  $('tt-builder-status').textContent = `New siding curves ${branchSide > 0 ? 'left' : 'right'} from the track.`;
}
$('tt-flip').addEventListener('click', flipCurve);
$('tt-move-back').addEventListener('click', () => { if (!moving) return; const was = moving; cancelMove(); select(was); });

for (const b of document.querySelectorAll('.tt-tool')) {
  b.addEventListener('click', () => setBuildTool(buildTool === b.dataset.tool ? null : b.dataset.tool));
}

function rayFromPointer(e) {
  const rect = canvas.getBoundingClientRect();
  buildNdc.set((e.clientX - rect.left) / rect.width * 2 - 1, -((e.clientY - rect.top) / rect.height * 2 - 1));
  buildRay.setFromCamera(buildNdc, camera);
  return rect;
}

function pointOnPlane(e, plane) {
  rayFromPointer(e);
  if (!buildRay.ray.intersectPlane(plane, buildHit)) return null;
  return { x: buildHit.x, z: buildHit.z };
}

function groundFromPointer(e) { return pointOnPlane(e, grassPlane); }
function trackFromPointer(e) { return pointOnPlane(e, trackPlane); }

function toggleSwitch(id) {
  const branch = sim.layout.branches.find((item) => item.id === id);
  if (!branch) return false;
  const point = poseOn(sim.layout.basePieces[branch.baseId], branch.d);
  const result = sim.switchAt(point.x, point.z);
  if (!result) return false;
  paintWorld();
  keep();
  $('tt-builder-status').textContent = result.active ? 'Switch set to the siding.' : 'Switch set to the main loop.';
  return true;
}

function placeTrackDrag(e) {
  if (!trackDrag || trackDrag.pointerId !== e.pointerId) return false;
  const point = trackFromPointer(e);
  if (point) {
    const preview = sim.updateTrackDrag(point.x, point.z, branchSide);
    if (preview.changed) paintWorld(false, false);
    $('tt-builder-status').textContent = !preview.ok
      ? 'Track preview could not be updated.'
      : preview.stationId != null
        ? 'Track reaches the station. Release to connect it.'
      : preview.maximum
        ? 'Maximum siding length reached. Release to keep it, or pull back.'
        : preview.length
          ? `Track preview: ${preview.length} units. Move left or right to turn; pull back to remove pieces.`
          : preview.type === 'extended'
            ? 'Drag outward from the siding end to extend it.'
            : 'Drag away from the straight to place track.';
  }
  return true;
}

function cancelTrackDrag() {
  if (!trackDrag) return;
  const result = sim.finishTrackDrag(false);
  trackDrag = null;
  stage.classList.remove('is-dragging-track');
  if (result.changed) paintWorld(false, false);
}

function finishTrackDrag(e, canceled = false) {
  if (!trackDrag || trackDrag.pointerId !== e.pointerId) return;
  if (canceled) {
    cancelTrackDrag();
    $('tt-builder-status').textContent = 'Track placement canceled.';
    return;
  }
  const end = trackFromPointer(e);
  if (!end) {
    cancelTrackDrag();
    $('tt-builder-status').textContent = 'Drag from a straight or siding end to lay track.';
    return;
  }
  const preview = sim.updateTrackDrag(end.x, end.z, branchSide);
  if (!preview.ok) {
    cancelTrackDrag();
    $('tt-builder-status').textContent = 'Track preview could not be updated.';
    return;
  }
  if (preview.changed) paintWorld(false, false);
  const result = sim.finishTrackDrag(true);
  trackDrag = null;
  stage.classList.remove('is-dragging-track');
  if (!result.ok) {
    $('tt-builder-status').textContent = result.reason === 'maximum-length'
      ? 'This siding is as long as it can be.'
      : result.reason === 'drag-too-short'
        ? 'No track placed. Drag farther from the track.'
        : 'Track placement failed.';
    return;
  }
  if (result.stationId != null) paintWorld(false, false);
  frame(false);
  keep();
  $('tt-builder-status').textContent = result.stationId != null
    ? 'Station connected: its platform now faces the rails.'
    : result.type === 'extended'
      ? 'Track extended from the siding end.'
      : result.connected
        ? 'Siding reconnected to the track; the train can continue through it.'
        : 'Siding added. Click its switch lever to change the route.';
}

// A press on the table: put down what is being moved, throw a switch, or use the build tool.
// A mouse or pen presses at once; a finger goes through fingerDown and fingerTap below.
function pressTable(e) {
  if (view !== 'table' || e.button !== 0) return;
  if (moving) { e.preventDefault(); e.stopImmediatePropagation(); putDown(e); return; }
  rayFromPointer(e);
  const switchHit = buildRay.intersectObjects(switchTargets, false)[0];
  if (buildTool !== 'delete' && switchHit && toggleSwitch(switchHit.object.userData.switchId)) {
    e.preventDefault();
    e.stopImmediatePropagation();
    return;
  }
  if (!buildTool) return;
  if (buildTool === 'track') {
    // a drag that does not start on the track turns the view instead
    const point = trackFromPointer(e);
    if (!point) return;
    const result = sim.beginTrackDrag(point.x, point.z);
    if (!result.ok) {
      $('tt-builder-status').textContent = result.reason === 'maximum-length'
        ? 'This siding is as long as it can be.'
        : 'Start the drag on a straight or at the end of a siding.';
      return;
    }
    e.preventDefault();
    e.stopImmediatePropagation();
    trackDrag = { pointerId: e.pointerId, start: point };
    if (e.isTrusted) canvas.setPointerCapture(e.pointerId);
    stage.classList.add('is-dragging-track');
    $('tt-builder-status').textContent = 'Drag to lay track. Pull back to remove pieces; release to keep it.';
    return;
  }
  e.preventDefault();
  e.stopImmediatePropagation();
  const point = groundFromPointer(e);
  if (!point) return;

  const fail = (text) => { $('tt-builder-status').textContent = text; };
  // put down: repaint, save, say so, and select it so it can be turned or moved at once
  const done = (text, sel = null) => { clearGhost(); paintWorld(); keep(); select(sel); $('tt-builder-status').textContent = text; };
  if (buildTool === 'station') {
    const result = sim.addStationAt(point.x, point.z);
    if (!result.ok) {
      fail(result.reason === 'no-room' ? 'There is no room here for a station.'
        : result.reason === 'too-many' ? 'That is as many stations as the layout holds.' : 'Click closer to the track.');
      return;
    }
    done('Station placed beside the track.', { type: 'station', ref: result.station });
  } else if (buildTool === 'cargo') {
    const result = sim.addCargoAt(point.x, point.z);
    if (!result.ok) {
      fail(result.reason === 'no-room' ? 'There is no room here for a cargo station.'
        : result.reason === 'too-many' ? 'That is as many cargo stations as the layout holds.' : 'Click closer to the track.');
      return;
    }
    const n = result.served.length;
    done(n ? `Cargo station built. It serves ${n} business${n > 1 ? 'es' : ''} nearby.`
      : 'Cargo station built. Put businesses within reach of it (the ring) and it will serve them.', { type: 'cargo', ref: result.cargo });
  } else if (buildTool === 'business') {
    const kind = chosen.business, result = sim.addBusinessAt(kind, point.x, point.z);
    if (!result.ok) {
      fail(result.reason === 'locked' ? `The ${BUSINESSES[kind].label.toLowerCase()} is not unlocked yet.`
        : result.reason === 'no-track' ? 'Click closer to the track.'
          : result.reason === 'too-many' ? 'That is as many businesses as the layout holds.'
            : `No room here for the ${BUSINESSES[kind].label.toLowerCase()}.`);
      return;
    }
    done(result.business.free
      ? `${BUSINESSES[kind].label} built. ${sim.layout.cargo.some((c) => sim.servedBy(c).includes(result.business)) ? 'A cargo station nearby serves it.' : 'Put a cargo station by the track within reach to serve it.'}`
      : `${BUSINESSES[kind].label} built with its own platform. Stop a wagon beside it to load or set down goods.`, { type: 'business', ref: result.business });
  } else if (buildTool === 'building') {
    const kind = chosen.building, result = sim.addSceneryAt(kind, point.x, point.z);
    if (!result.ok) {
      fail(result.reason === 'locked' ? `The ${BUILDINGS[kind].label.toLowerCase()} is not unlocked yet.`
        : 'Choose clear grass away from the track and everything else.');
      return;
    }
    done(kind === 'tree' ? 'Tree planted.' : `${BUILDINGS[kind].label} built.`, { type: 'scenery', ref: result.item });
  } else if (buildTool === 'wagon') {
    const track = trackFromPointer(e) || point;
    const result = sim.addWagonAt(chosen.wagon, track.x, track.z);
    if (!result.ok) {
      fail(result.reason === 'no-track' ? 'Click on the track to put a wagon there.'
        : result.reason === 'too-many' ? 'That is as many wagons as the layout holds.'
          : 'No room there: something is already standing on that bit of track.');
      return;
    }
    done(`${KINDS[chosen.wagon].label} put down. Drive gently into it to couple it on.`, { type: 'wagons', ref: result.train });
  } else if (buildTool === 'delete') {
    const result = sim.deleteAt(point.x, point.z);
    if (!result.ok) {
      fail(result.reason === 'train-on-branch'
        ? 'Something is standing on that siding. Move it off before deleting the siding.' : 'Click a siding, station, business, wagon or scenery to delete it.');
      return;
    }
    done(result.type === 'station' ? 'Station removed.' : result.type === 'branch' ? 'Siding deleted.'
      : result.type === 'business' ? `${BUSINESSES[result.kind].label} removed.`
        : result.type === 'wagons' ? 'Wagon taken off the track.' : 'Scenery removed.');
  }
}

/* Fingers. A finger's press may be the start of a drag to turn the table or of a two-finger
   pinch and slide, so it only acts on a tap: lifted where it landed, quickly, with no second
   finger down meanwhile. Where something is put down, the first tap shows its ghost there
   and a second tap on the ghost puts it down (a tap anywhere else moves the ghost). Laying
   track and moving a thing are drags already, so they start as the finger lands; a second
   finger arriving cancels the track. A pen hovers like a mouse and presses at once. */
const fingers = new Set();
let tap = null;                                  // { id, x, y, t, multi }: the finger that may be a tap
let movingFinger = null;                         // the finger dragging a moved thing about
const isFinger = (e) => e.pointerType === 'touch';
function fingerDown(e) {
  if (e.isPrimary) fingers.clear();              // a first finger: forget any lift that was missed
  fingers.add(e.pointerId);
  if (fingers.size > 1) {
    if (tap) tap.multi = true;
    movingFinger = null;                         // the ghost waits where it is while the view moves
    if (trackDrag) { cancelTrackDrag(); $('tt-builder-status').textContent = 'Track placement canceled.'; }
    return;
  }
  if (view !== 'table') return;
  if (moving) {
    e.preventDefault();
    e.stopImmediatePropagation();
    movingFinger = e.pointerId;
    followPointer(e);
    return;
  }
  if (buildTool === 'track') { pressTable(e); if (trackDrag) return; }
  tap = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), multi: false };
}
function fingerUp(e, cancelled) {
  if (!fingers.delete(e.pointerId)) return;
  if (movingFinger === e.pointerId) {
    movingFinger = null;
    if (!cancelled && moving) putDown(e);
    return;
  }
  const t = tap;
  if (!t || t.id !== e.pointerId) return;
  tap = null;
  if (cancelled || t.multi || view !== 'table' || performance.now() - t.t > TAP_TIME ||
    Math.hypot(e.clientX - t.x, e.clientY - t.y) > TAP_SLOP) return;
  fingerTap(e);
}
function fingerTap(e) {
  rayFromPointer(e);
  const lever = buildTool !== 'delete' && buildRay.intersectObjects(switchTargets, false)[0];
  if (lever) { pressAt = null; toggleSwitch(lever.object.userData.switchId); return; }
  if (!buildTool || buildTool === 'track') return;   // with no tool, the tap selects (below)
  pressAt = null;
  if (buildTool === 'delete') { pressTable(e); return; }
  if (armed && ghost) {
    const p = new THREE.Vector3(armed.x, 0, armed.z).project(camera), r = canvas.getBoundingClientRect();
    const sx = r.left + (p.x + 1) / 2 * r.width, sy = r.top + (1 - p.y) / 2 * r.height;
    if (Math.hypot(e.clientX - sx, e.clientY - sy) < ARM_REACH) { armed = null; pressTable(e); return; }
  }
  hoverTable(e);
  const at = ghost && groundFromPointer(e);
  armed = at ? { x: at.x, z: at.z } : null;
}
canvas.addEventListener('pointerdown', (e) => { if (isFinger(e)) fingerDown(e); else pressTable(e); }, true);
window.addEventListener('pointerup', (e) => { if (isFinger(e)) fingerUp(e, false); }, true);
window.addEventListener('pointercancel', (e) => { if (isFinger(e)) fingerUp(e, true); }, true);

window.addEventListener('pointermove', (e) => {
  if (placeTrackDrag(e)) return;
  // a finger shows a ghost by tapping, not by passing over (its drags turn the view)
  if (isFinger(e) && !(moving && e.pointerId === movingFinger)) return;
  hoverTable(e);
});
// What the pointer is over: the ghost of what the tool would put down, or a switch lever.
function hoverTable(e) {
  if (view !== 'table') { stage.classList.remove('is-switch-hover'); clearGhost(); return; }
  if (moving) { stage.classList.remove('is-switch-hover'); followPointer(e); return; }
  if (buildTool === 'station' || buildTool === 'cargo' || buildTool === 'business' || buildTool === 'building' || buildTool === 'wagon') {
    stage.classList.remove('is-switch-hover');
    const p = buildTool === 'wagon' ? trackFromPointer(e) : groundFromPointer(e);
    if (!p || !sim) { clearGhost(); return; }
    let preview = null, what = '';
    reach.visible = false;
    if (buildTool === 'station') {
      preview = sim.stationPreviewAt(p.x, p.z);
      what = 'station';
      if (preview) showGhost('station', () => models.makeStation({ x: 0, z: 0, h: 0, connected: true }), preview);
    } else if (buildTool === 'cargo') {
      preview = sim.cargoPreviewAt(p.x, p.z);
      what = 'cargo station';
      if (preview) {
        showGhost('cargo', () => models.makeCargoStation({ x: 0, z: 0, h: 0 }), preview);
        showReach(preview.x, preview.z);
        if (!preview.blocked) {
          const n = preview.served.length;
          $('tt-builder-status').textContent = `Click to put the cargo station here. ${n ? `It will serve ${n} business${n > 1 ? 'es' : ''} in the ring.` : 'Nothing is in its reach yet (the ring).'}`;
          return;
        }
      }
    } else if (buildTool === 'business') {
      const kind = chosen.business;
      preview = sim.businessPreviewAt(kind, p.x, p.z);
      what = BUSINESSES[kind].label.toLowerCase();
      if (preview) {
        showGhost(`business:${kind}:${preview.free ? 'free' : 'own'}`, () => models.makeBusiness({ kind, x: 0, z: 0, h: 0, stock: {}, inbox: {}, free: preview.free }), preview);
        if (!preview.blocked && !preview.locked) {
          $('tt-builder-status').textContent = !preview.free
            ? `Click to put the ${what} here, with its own platform by the rails.`
            : preview.served.length ? `Click to put the ${what} here. A cargo station nearby will serve it.`
              : `Click to put the ${what} here, then a cargo station by the track within reach to serve it. (Point right beside the track to give it a platform of its own.)`;
          return;
        }
      }
    } else if (buildTool === 'building') {
      const kind = chosen.building;
      preview = sim.sceneryPreviewAt(kind, p.x, p.z);
      what = BUILDINGS[kind].label.toLowerCase();
      showGhost('scenery:' + kind, () => models.makeScenery({ kind, x: 0, z: 0, rot: 0, size: 1 }), { x: preview.x, z: preview.z, rot: preview.rot, blocked: preview.blocked || preview.locked });
    } else {
      const kind = chosen.wagon;
      preview = sim.wagonPreviewAt(kind, p.x, p.z);
      what = KINDS[kind].label.toLowerCase();
      if (preview) showTrainGhost('wagon:' + kind, [kind], preview);
    }
    if (!preview) { clearGhost(); showToolHelp(); return; }
    $('tt-builder-status').textContent = preview.locked ? `The ${what} is not unlocked yet.`
      : preview.blocked ? `No room here for the ${what}.` : `Click to put the ${what} here.`;
    return;
  }
  clearGhost();
  reach.visible = false;
  if (buildTool !== 'delete' && switchTargets.length) {
    rayFromPointer(e);
    stage.classList.toggle('is-switch-hover', buildRay.intersectObjects(switchTargets, false).length > 0);
  } else {
    stage.classList.remove('is-switch-hover');
  }
}
window.addEventListener('pointerup', (e) => finishTrackDrag(e));
window.addEventListener('pointercancel', (e) => finishTrackDrag(e, true));
canvas.addEventListener('pointerleave', () => {
  if (!trackDrag) stage.classList.remove('is-switch-hover');
});

let lookId = null, lookX = 0, lookY = 0;
canvas.addEventListener('pointerdown', (e) => {
  if (view === 'table') return;
  lookId = e.pointerId; lookX = e.clientX; lookY = e.clientY;
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* a pointer that is already gone */ }
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerId !== lookId) return;
  look.yaw -= (e.clientX - lookX) * LOOK;
  look.pitch = Math.min(1, Math.max(-1, look.pitch + (e.clientY - lookY) * LOOK));
  lookX = e.clientX; lookY = e.clientY;
});
for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, (e) => { if (e.pointerId === lookId) lookId = null; });

// ---------- sound, and what the sim tells us ----------
const sfx = {
  chuff: (speed) => audio.noise({ dur: 0.1, vol: 0.035 + 0.02 * speed / TOP_SPEED, filter: 'bandpass', freq: 700 + 500 * speed / TOP_SPEED, q: 0.8 }),
  whistle: () => {
    audio.tone({ freq: 830, to: 815, dur: 0.55, type: 'triangle', vol: 0.05, attack: 0.03 });
    audio.tone({ freq: 1108, to: 1090, dur: 0.55, type: 'triangle', vol: 0.035, attack: 0.03 });
    audio.noise({ dur: 0.5, vol: 0.012, filter: 'highpass', freq: 3000 });
  },
  lap: () => { audio.tone({ freq: 784, dur: 0.14, type: 'sine', vol: 0.04 }); audio.tone({ freq: 1046, dur: 0.2, type: 'sine', vol: 0.04, delay: 0.12 }); },
  clunk: () => { audio.noise({ dur: 0.12, vol: 0.06, filter: 'lowpass', freq: 500 }); audio.tone({ freq: 140, dur: 0.12, type: 'square', vol: 0.025 }); },
  bump: () => { audio.noise({ dur: 0.25, vol: 0.09, filter: 'lowpass', freq: 300 }); },
  // a station bell, once when a stop starts doing something, then quiet while it carries on
  bell: () => { audio.tone({ freq: 1318, dur: 0.5, type: 'sine', vol: 0.03 }); audio.tone({ freq: 1976, dur: 0.35, type: 'sine', vol: 0.012 }); },
  unlock: () => [523, 659, 784, 1046].forEach((f, i) => audio.tone({ freq: f, dur: 0.22, type: 'triangle', vol: 0.04, delay: i * 0.11 })),
};
let bellAt = -1e9;
function bell() { const now = performance.now(); if (now - bellAt > 4000) sfx.bell(); bellAt = now; }

function onEvent(event, data) {
  if (event === 'chuff') { idle.set(data.train, 0); puff(1, data.train); sfx.chuff(data.speed); }
  else if (event === 'whistle') { puff(1.5); sfx.whistle(); }
  else if (event === 'lap') { sfx.lap(); keep(); }
  else if (event === 'end') {
    if (data.train === sim.S.id) { slider.value = '0'; $('tt-builder-status').textContent = 'The train stopped at the end of the siding. Throw the reverser to back out.'; }
    keep();
  }
  else if (event === 'stop') keep();
  else if (event === 'couple') { sfx.clunk(); note(`Coupled: the train is ${data.vehicles} vehicles long.`); keep(); }
  else if (event === 'uncouple') { sfx.clunk(); keep(); }
  else if (event === 'board' || event === 'alight' || event === 'load' || event === 'deliver') bell();
  else if (event === 'unlock') {
    sfx.unlock();
    note(`New to build: ${data.label}. ${data.n} loads of ${GOODS[data.good].label} delivered.`);
    if (buildTool) showTray();
    keep();
  }
}

const keep = () => { if (sim) (mode === 'home' ? homeSave : visitSave).save(sim.save()); };
window.addEventListener('pagehide', keep);
document.addEventListener('visibilitychange', () => { if (document.hidden) keep(); });

// ---------- driving ----------
function setThrottle(v) {
  sim.setThrottle(v);
  slider.value = String(Math.round(sim.S.throttle * 100));
}
slider.addEventListener('input', () => { sim.setThrottle(slider.value / 100); slider.value = String(Math.round(sim.S.throttle * 100)); });

const brakeBtn = $('btn-brake');
function brake(on) { sim.setBrake(on ? 1 : 0); brakeBtn.classList.toggle('down', on); }
brakeBtn.addEventListener('pointerdown', (e) => { brakeBtn.setPointerCapture(e.pointerId); brake(true); });
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) brakeBtn.addEventListener(ev, () => brake(false));
brakeBtn.addEventListener('contextmenu', (e) => e.preventDefault());
$('btn-whistle').addEventListener('click', () => sim.whistle());

// The reverser: which way the throttle drives. Thrown while running, it slows the train to a
// stand and then takes it away the other way.
const revBtn = $('btn-reverser');
function showReverser() {
  const back = sim.S.dir < 0;
  revBtn.classList.toggle('back', back);
  revBtn.setAttribute('aria-pressed', String(back));
  revBtn.setAttribute('aria-label', 'Reverser: ' + (back ? 'reverse' : 'forward'));
  $('tt-rev-label').textContent = back ? 'Reverse' : 'Forward';
}
function setReverser(dir) {
  sim.setReverser(dir);
  showReverser();
  if (sim.S.ended && sim.S.dir < 0) $('tt-builder-status').textContent = 'Reverser back: open the throttle to back away from the buffer.';
}
revBtn.addEventListener('click', () => setReverser(-sim.S.dir));

window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || !$('help').hidden || !$('tt-ask').hidden) { if (e.key === 'Escape') $('help').hidden = true; return; }
  const k = e.key.toLowerCase();
  if (k === 'escape' && (moving || selected)) {
    if (moving) { const was = moving; cancelMove(); select(was); } else select(null);
    e.preventDefault();
    return;
  }
  if (selected && !moving && view === 'table') {
    if (k === 'm' && !e.repeat) { act('move'); e.preventDefault(); return; }
    if ((k === 'delete' || k === 'backspace') && !e.repeat) { act('delete'); e.preventDefault(); return; }
    if (k === 'r' && buildTool !== 'track' && !e.repeat) { act('rotate'); e.preventDefault(); return; }
  }
  if (k === 'r' && view === 'table' && buildTool === 'track') {
    flipCurve();
    e.preventDefault();
    return;
  }
  // Table: WASD/arrows pan camera.
  if (view === 'table') {
    const panStep = Math.max(1.5, fit * 0.02);
    const angle = controls.getAzimuthalAngle();
    const forwardX = Math.sin(angle);
    const forwardZ = Math.cos(angle);
    const rightX = Math.cos(angle);
    const rightZ = -Math.sin(angle);
    if (k === 'w' || k === 'arrowup') {
      controls.target.x += forwardX * panStep;
      controls.target.z += forwardZ * panStep;
      controls.update();
      e.preventDefault();
      return;
    }
    if (k === 's' || k === 'arrowdown') {
      controls.target.x -= forwardX * panStep;
      controls.target.z -= forwardZ * panStep;
      controls.update();
      e.preventDefault();
      return;
    }
    if (k === 'a' || k === 'arrowleft') {
      controls.target.x -= rightX * panStep;
      controls.target.z -= rightZ * panStep;
      controls.update();
      e.preventDefault();
      return;
    }
    if (k === 'd' || k === 'arrowright') {
      controls.target.x += rightX * panStep;
      controls.target.z += rightZ * panStep;
      controls.update();
      e.preventDefault();
      return;
    }
  }
  if (k === 'w' || k === 'arrowup') setThrottle(sim.S.throttle + KEY_STEP);
  else if (k === 's' || k === 'arrowdown') setThrottle(sim.S.throttle - KEY_STEP);
  else if (k === ' ') brake(true);
  else if (k === 'h' && !e.repeat) sim.whistle();
  else if (k === 'q' && !e.repeat) setReverser(-sim.S.dir);
  else if (k === 'v' && !e.repeat) setView(VIEWS[(VIEWS.indexOf(view) + 1) % VIEWS.length]);
  else return;
  e.preventDefault();
});
window.addEventListener('keyup', (e) => { if (e.key === ' ') { brake(false); e.preventDefault(); } });
window.addEventListener('blur', () => { brake(false); cancelTrackDrag(); });

// ---------- the topbar ----------
/* Ask before anything that throws a railway away. A small card of our own rather than
   confirm(), which would block the page (and the tests) until answered. */
function ask(title, text, yes) {
  const box = $('tt-ask');
  $('tt-ask-title').textContent = title;
  $('tt-ask-text').textContent = text;
  $('tt-ask-yes').textContent = yes;
  box.hidden = false;
  $('tt-ask-no').focus();
  return new Promise((resolve) => {
    const done = (answer) => {
      box.hidden = true;
      box.removeEventListener('click', onClick);
      box.removeEventListener('keydown', onKey);
      resolve(answer);
    };
    const onClick = (e) => {
      if (e.target === $('tt-ask-yes')) done(true);
      else if (e.target === $('tt-ask-no') || e.target === box) done(false);
    };
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); done(false); } };
    box.addEventListener('click', onClick);
    box.addEventListener('keydown', onKey);
  });
}

// A new home railway from `seed`, with nothing built on it yet.
function startHome(seed = newSeed()) {
  writeSeed(seed);
  build(seed, 'home', true);
  visitSave.clear();
  keep();
}

async function newLayout() {
  const sure = !homeSave.load() || await ask('Start a new railway?',
    'Your home railway, with all its track, stations and trees, will be replaced by a new loop.', 'Start afresh');
  if (sure) startHome();
}

function goHome() {
  keep();
  const home = homeSave.load();
  if (!home || home.seed == null) { startHome(); return; }
  writeSeed(home.seed);
  build(home.seed, 'home');
}

async function makeHome() {
  if (mode !== 'visit') return;
  if (!await ask('Make this your home railway?',
    'Your own railway will be replaced by this one, with whatever you have built on it here.', 'Make it home')) return;
  mode = 'home';
  keep();
  visitSave.clear();
  showMode();
}

function showMode() {
  $('tt-visit').hidden = mode !== 'visit';
  $('tt-visit-seed').textContent = String(seedNow);
}

// What the address asks for: no seed, or the home's own seed, is home; any other seed is a visit.
function openFromAddress() {
  const home = homeSave.load();
  const asked = readSeed();
  if (home && home.seed != null) {
    if (asked != null && asked !== home.seed) { build(asked, 'visit'); return; }
    writeSeed(home.seed);
    build(home.seed, 'home');
    return;
  }
  startHome(asked != null ? asked : newSeed());
}

$('btn-new').addEventListener('click', () => newLayout());
$('tt-visit-home').addEventListener('click', () => goHome());
$('tt-visit-keep').addEventListener('click', () => makeHome());
window.addEventListener('hashchange', () => {
  const s = readSeed();
  if (s == null || s === seedNow) return;
  keep();
  openFromAddress();
});

const soundBtn = $('btn-sound');
function showSound() {
  $('sound-state').textContent = audio.on ? 'on' : 'off';
  soundBtn.setAttribute('aria-pressed', String(audio.on));
  soundBtn.setAttribute('aria-label', 'Sound: ' + (audio.on ? 'on' : 'off'));
}
soundBtn.addEventListener('click', () => { audio.toggle(); showSound(); });
showSound();

$('btn-help').addEventListener('click', () => { $('help').hidden = false; });
$('help').addEventListener('click', (e) => { if (e.target === $('help') || e.target.classList.contains('close')) $('help').hidden = true; });

// ---------- go ----------
openFromAddress();
const loop = fixedLoop({ step: (dt) => { if (!trackDrag) sim.step(dt); }, render: () => draw() }).start();

expose('__train', {
  get sim() { return sim; },
  get S() { return sim.S; },
  get trains() { return sim.trains; },
  get layout() { return sim.layout; },
  get cars() { return cars; },
  three: { THREE, scene, camera, renderer, controls },
  get view() { return view; },
  get mode() { return mode; },
  get stations() { return sim.layout.stations.map((station) => sim.stationPose(station)); },
  get unlockAll() { return UNLOCK_ALL; },
  // build(seed) starts a fresh home railway on that seed, without asking
  loop, draw, build: startHome, goHome, setThrottle, brake, setReverser, setView, setBuildTool, chosen, note,
  select, act, get selected() { return selected; }, get moving() { return moving; }, get ghost() { return ghost && ghost.obj; },
  text: () => sim.text(),
});
