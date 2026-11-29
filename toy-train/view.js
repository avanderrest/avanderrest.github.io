/* Toy Train: the screen.

   A three.js scene of the layout on grass (models.js builds every mesh), an orbiting camera, the
   throttle, brake and whistle, steam and sound, and the save. The rules are sim.js; this
   file only asks it where the vehicles are and puts their models there. */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { createTrain, poseOn, TOP_SPEED } from './sim.js';
import * as models from './models.js';
import { newSeed } from '../lib/rng.js';
import { readSeed, writeSeed, seedForPage } from '../lib/seed.js';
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

const $ = (id) => document.getElementById(id);
const canvas = $('screen'), stage = $('stage'), slider = $('throttle');
const save = store('toy-train-save-v5', { was: [{ key: 'toy-train-save-v4' }, { key: 'toy-train-save-v3' }, { key: 'toy-train-save-v2' }, { key: 'toy-train-save-v1' }] });
const audio = createAudio('toy-train-sound');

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
controls.enablePan = false;
controls.mouseButtons.MIDDLE = THREE.MOUSE.ROTATE;
controls.enableDamping = true;
controls.minPolarAngle = 0.15;
controls.maxPolarAngle = 1.36;                  // stay above the grass plane
controls.target.set(0, 0.6, 0);
let zoomed = false;                             // once she has zoomed, a resize leaves the distance alone
let view = 'table';
canvas.addEventListener('wheel', () => { if (view === 'table') zoomed = true; }, { passive: true });
canvas.addEventListener('touchstart', (e) => { if (view === 'table' && e.touches.length > 1) zoomed = true; }, { passive: true });

// ---------- one layout ----------
let sim = null, world = null, cars = [], loco = null, fit = 60;
let inside = 1;                                 // which side of the train faces the middle of the loop
let tableCam = null;                            // where the layout camera was, to go back to after a ride
let buildTool = null, branchSide = 1, trackDrag = null, switchTargets = [];
let stationGhost = null;
const buildRay = new THREE.Raycaster(), buildNdc = new THREE.Vector2();
const grassPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), buildHit = new THREE.Vector3();
const trackPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -models.RAIL_TOP);
const puffs = [];
let puffAt = 0, idle = 0;

function paintWorld(resetCamera = false, refitCamera = true) {
  if (world) {
    scene.remove(world);
    world.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      if (o.userData.puff) o.material.dispose(); else if (o.geometry) o.geometry.dispose();
    });
  }
  boardingWalkers.length = 0;
  _prevStationWaits.clear();
  _prevPassengers = sim && sim.S ? (sim.S.passengers || 0) : 0;
  world = new THREE.Group();
  const L = sim.layout;
  const track = models.makeTrack(L, poseOn);
  switchTargets = [];
  track.traverse((o) => { if (o.userData.switchId != null) switchTargets.push(o); });
  world.add(models.makeGround(), track);
  for (const item of L.scenery) world.add(models.makeScenery(item));
  for (const station of L.stations) world.add(models.makeStation(sim.stationPose(station)));
  cars = sim.cars().map((c, i) => (c.kind === 'loco' ? models.makeLoco() : models.makeCarriage(models.PAL.carriages[(i - 1) % models.PAL.carriages.length])));
  loco = cars[0];
  world.add(...cars);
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
  if (resetCamera) { zoomed = false; tableCam = null; }
  seatCars();
  frame(resetCamera, refitCamera);
  place();
  lastStationWaitSig = '';
}
let lastStationWaitSig = '';
const boardingWalkers = [];
function spawnBoardingWalkers(station, count) {
  if (!world || count <= 0) return;
  const pose = sim.stationPose(station);
  const z = 0.35;
  const shirtColors = ['#e35a4a', '#4a7fe3', '#e3b34d', '#6ab04c', '#9b59b6', '#1abc9c'];
  for (let i = 0; i < Math.min(count, 8); i++) {
    const px = -2.0 + (i % 6) * 0.9;
    const pz = z - 0.2 + (i >= 6 ? 0.3 : 0);
    const pg = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.5, 8), new THREE.MeshStandardMaterial({ color: shirtColors[i % shirtColors.length], flatShading: true }));
    body.position.y = 0.25;
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.18, 8), new THREE.MeshStandardMaterial({ color: '#f0c9a0', flatShading: true }));
    head.position.y = 0.59;
    pg.add(body, head);
    const localX = px, localZ = pz;
    const cos = Math.cos(-pose.h), sin = Math.sin(-pose.h);
    pg.position.set(pose.x + localX * cos - localZ * sin, 0.34, pose.z + localX * sin + localZ * cos);
    pg.userData = { isWalker: true, life: 2.8 + Math.random() * 0.6, toTrain: true };
    world.add(pg);
    boardingWalkers.push({ mesh: pg });
  }
}
function spawnAlightingWalkers(station, count) {
  if (!world || count <= 0) return;
  const pose = sim.stationPose(station);
  const z = 0.35;
  const shirtColors = ['#e35a4a', '#4a7fe3', '#e3b34d', '#6ab04c', '#9b59b6', '#1abc9c'];
  const car = cars[1] || cars[0];
  const startPos = car ? { x: car.position.x, z: car.position.z } : { x: pose.x, z: pose.z };
  for (let i = 0; i < Math.min(count, 6); i++) {
    const pg = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.5, 8), new THREE.MeshStandardMaterial({ color: shirtColors[i % shirtColors.length], flatShading: true }));
    body.position.y = 0.25;
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.18, 8), new THREE.MeshStandardMaterial({ color: '#f0c9a0', flatShading: true }));
    head.position.y = 0.59;
    pg.add(body, head);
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
  const sig = stations.map(s => `${s.id}:${s.wait || 0}`).join(',');
  const curPax = (sim.S && sim.S.passengers) ? sim.S.passengers : 0;
  try {
    if (curPax < _prevPassengers && sim.S && sim.S.speed < 0.35 && sim.layout.pieces && sim.layout.pieces[sim.S.piece]) {
      const head = poseOn(sim.layout.pieces[sim.S.piece], sim.S.d);
      let nearest = null, nd = Infinity;
      for (const st of stations) {
        const d = Math.hypot(st.x - head.x, st.z - head.z);
        if (d < nd) { nd = d; nearest = st; }
      }
      if (nearest && nd < 7) spawnAlightingWalkers(nearest, _prevPassengers - curPax);
    }
  } catch (e) { /* ignore visual-only errors */ }
  _prevPassengers = curPax;
  if (sig === lastStationWaitSig) return;
  for (const st of stations) {
    const prevWait = _prevStationWaits.get(st.id) ?? (st.wait || 0);
    const curWait = st.wait || 0;
    if (curWait < prevWait) spawnBoardingWalkers(st, prevWait - curWait);
    _prevStationWaits.set(st.id, curWait);
  }
  const toRemove = [];
  world.traverse((o) => { if (o.userData && o.userData.stationId != null) toRemove.push(o); });
  for (const o of toRemove) world.remove(o);
  for (const station of stations) world.add(models.makeStation(sim.stationPose(station)));
  lastStationWaitSig = sig;
}

function build(seed) {
  const saved = save.load();
  sim = createTrain({ seed, saved, on: onEvent });
  setBuildTool(null);
  paintWorld(true);
  setThrottle(0);
  hud(true);
}

// Stand the camera far enough back that the whole layout is in view at this window shape.
function frame(reset, refitCamera = true) {
  const w = stage.clientWidth || 1, h = stage.clientHeight || 1;
  if (renderer) renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  if (!sim || view !== 'table') return;       // riding the train, the camera is the train's business
  if (!refitCamera) return;                   // keep drag coordinates stable while preview pieces change
  const { hx, hz } = sim.layout.table;
  const off = camera.position.clone().sub(controls.target);
  // on an upright screen the layout is looked at along its length
  if (reset) off.setFromSphericalCoords(1, VIEW_POLAR, VIEW_AZIMUTH + (camera.aspect < 0.8 ? Math.PI / 2 : 0));
  // the nearest distance, looking from this side, at which all four corners of the layout
  // are on screen with room below for the controls
  const fits = (dist) => {
    camera.position.copy(controls.target).addScaledVector(off.normalize(), dist);
    camera.lookAt(controls.target);
    camera.updateMatrixWorld();
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      corner.set(sx * (hx + 1.5), 0, sz * (hz + 1.5)).project(camera);
      if (Math.abs(corner.x) > 0.95 || corner.y > 0.86 || corner.y < -0.7) return false;
    }
    return true;
  };
  const here = off.length();
  let lo = 5, hi = 500;
  for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (fits(mid)) hi = mid; else lo = mid; }
  fit = hi;
  controls.minDistance = 7;
  controls.maxDistance = fit * 1.35;
  scene.fog.near = fit * 1.8; scene.fog.far = fit * 4.5;     // blend the grass plane into the background
  camera.position.copy(controls.target).addScaledVector(off.normalize(), reset || !zoomed ? fit : Math.min(here, controls.maxDistance));
  controls.update();
}
const corner = new THREE.Vector3();
new ResizeObserver(() => frame(false)).observe(stage);

// ---------- drawing ----------
function place() {
  const poses = sim.cars();
  poses.forEach((p, i) => {
    cars[i].position.set(p.x, models.RAIL_TOP, p.z);
    cars[i].rotation.y = -p.h;
    models.roll(cars[i], sim.S.odo);
    // back coupler points along the back of this car (toward the car behind)
    cars[i].traverse((o) => {
      if (!o.userData || !o.userData.isCoupler || o.userData.isCoupler !== 'back') return;
      const j = i + 1;
      if (j >= 0 && j < poses.length) {
        o.rotation.y = Math.PI;
        o.visible = true;
      } else {
        o.visible = false;
      }
    });
  });
}

const chimney = new THREE.Vector3();
function puff(size = 1) {
  const p = puffs[puffAt]; puffAt = (puffAt + 1) % puffs.length;
  loco.updateMatrixWorld();
  p.position.copy(loco.localToWorld(chimney.copy(loco.userData.chimney)));
  const h = -loco.rotation.y, v = sim.S.speed * 0.3;
  Object.assign(p.userData, {
    life: PUFF_LIFE, size,
    vx: Math.cos(h) * v + (Math.random() - 0.5) * 0.5, vy: 1.7 + Math.random() * 0.5, vz: Math.sin(h) * v + (Math.random() - 0.5) * 0.5,
    spin: (Math.random() - 0.5) * 3,
  });
  p.rotation.set(Math.random() * 3, Math.random() * 3, 0);
  p.visible = true;
}

function steam(dt) {
  if (sim.S.speed < 0.05) { idle += dt; if (idle > IDLE_PUFF) { idle = 0; puff(0.7); } }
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

let hudSpeed = -1, hudPassengers = -1;
function hud(force) {
  const mph = Math.round(sim.S.speed * MPH);
  const pax = sim && sim.S ? (sim.S.passengers || 0) : 0;
  if (force || mph !== hudSpeed) { hudSpeed = mph; $('tt-speed').textContent = mph + ' mph'; }
  if (force || pax !== hudPassengers) { hudPassengers = pax; const el = $('tt-passengers'); if (el) el.textContent = `Passengers ${pax}/16`; }
  // show interior passengers in carriages (split across 2 carriages)
  if (cars && cars.length > 1) {
    const perCar = Math.ceil(pax / 2);
    const inCar1 = Math.min(perCar, pax);
    const inCar2 = Math.max(0, pax - inCar1);
    const counts = [inCar1, inCar2];
    for (let ci = 1; ci < cars.length && ci <= 2; ci++) {
      const car = cars[ci];
      const interior = car.userData && car.userData.interiorPassengers;
      if (!interior) continue;
      const show = counts[ci - 1] || 0;
      for (let k = 0; k < interior.length; k++) interior[k].visible = k < show;
    }
  }
}

let last = 0;
function draw(now = performance.now()) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
  place();
  steam(dt);
  refreshStationsIfChanged();
  // animate boarding/alighting walkers
  for (let i = boardingWalkers.length - 1; i >= 0; i--) {
    const w = boardingWalkers[i];
    w.mesh.userData.life -= dt;
    if (w.mesh.userData.toTrain) {
      const car = cars[1] || cars[0];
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
    const alpha = Math.max(0, Math.min(1, life));
    w.mesh.traverse((o) => { if (o.isMesh && o.material) { o.material.transparent = true; o.material.opacity = alpha; } });
    if (life <= 0) {
      world.remove(w.mesh);
      boardingWalkers.splice(i, 1);
    }
  }
  hud(false);
  if (view === 'table') { if (controls.enabled) controls.update(); } else ride();
  if (renderer) renderer.render(scene, camera);
}

// ---------- riding the train ----------
// Driver and Passenger put the camera in a vehicle. It goes where the vehicle goes; dragging
// looks round from the seat, and the look goes back to its start when the view is chosen again.
const look = { yaw: 0, pitch: 0 };
const eye = new THREE.Vector3(), aim = new THREE.Vector3();
function ride() {
  const v = POV[view], car = cars[v.car];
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
  if (v !== 'table') { cancelTrackDrag(); setBuildTool(null); }
  look.yaw = look.pitch = 0;
  controls.enabled = v === 'table' && !buildTool;
  camera.fov = v === 'table' ? FOV : POV_FOV;
  camera.updateProjectionMatrix();

  $('tt-builder').hidden = v !== 'table';
  seatCars();
  for (const b of document.querySelectorAll('.tt-view')) {
    b.classList.toggle('on', b.dataset.view === v);
    b.setAttribute('aria-pressed', String(b.dataset.view === v));
  }
  if (v === 'table') { if (tableCam) camera.position.copy(tableCam); frame(!tableCam); }
}
for (const b of document.querySelectorAll('.tt-view')) b.addEventListener('click', () => setView(b.dataset.view));

function clearStationGhost() {
  if (stationGhost) { world.remove(stationGhost); stationGhost = null; }
}

function setBuildTool(tool) {
  buildTool = tool;
  controls.enabled = view === 'table';
  stage.classList.toggle('is-building', !!buildTool);
  stage.classList.remove('is-switch-hover');
  clearStationGhost();
  for (const b of document.querySelectorAll('.tt-tool')) {
    const active = b.dataset.tool === buildTool;
    b.classList.toggle('on', active);
    b.setAttribute('aria-pressed', String(active));
  }
  const help = {
    track: 'Track appears as you drag from a straight or siding end. Pull back to remove pieces; release to keep. Press R to flip sides.',
    tree: 'Click clear grass to plant a tree.',
    station: 'Click near an existing track to preview and place a station beside it.',
    delete: 'Click a branch, station or scenery to remove it.',
  };
  $('tt-builder-status').textContent = help[buildTool] || '';
}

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

canvas.addEventListener('pointerdown', (e) => {
  if (view !== 'table' || e.button !== 0) return;
  rayFromPointer(e);
  const switchHit = buildRay.intersectObjects(switchTargets, false)[0];
  if (buildTool !== 'delete' && switchHit && toggleSwitch(switchHit.object.userData.switchId)) {
    e.preventDefault();
    e.stopImmediatePropagation();
    return;
  }
  if (!buildTool) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  if (buildTool === 'track') {
    const point = trackFromPointer(e);
    if (!point) return;
    const result = sim.beginTrackDrag(point.x, point.z);
    if (!result.ok) {
      $('tt-builder-status').textContent = result.reason === 'maximum-length'
        ? 'This siding is as long as it can be.'
        : 'Start the drag on a straight or at the end of a siding.';
      return;
    }
    trackDrag = { pointerId: e.pointerId, start: point };
    if (e.isTrusted) canvas.setPointerCapture(e.pointerId);
    stage.classList.add('is-dragging-track');
    $('tt-builder-status').textContent = 'Drag to lay track. Pull back to remove pieces; release to keep it.';
    return;
  }
  const point = groundFromPointer(e);
  if (!point) return;

  if (buildTool === 'station') {
    const result = sim.addStationAt(point.x, point.z);
    if (!result.ok) {
      $('tt-builder-status').textContent = result.reason === 'no-track'
        ? 'Click closer to an existing track.'
        : result.reason === 'no-room'
          ? 'There is no room here for a station.'
          : result.reason === 'too-many'
            ? 'That is as many stations as the layout holds.'
            : 'Click closer to an existing track.';
      return;
    }
    clearStationGhost();
    paintWorld();
    keep();
    $('tt-builder-status').textContent = 'Station placed beside the track.';
    return;
  }
  if (buildTool === 'tree') {
    if (!sim.addTreeAt(point.x, point.z)) {
      $('tt-builder-status').textContent = 'Choose clear grass away from the track and other scenery.';
      return;
    }
    paintWorld();
    keep();
    $('tt-builder-status').textContent = 'Tree planted.';
  } else if (buildTool === 'delete') {
    const result = sim.deleteAt(point.x, point.z);
    if (!result.ok) {
      $('tt-builder-status').textContent = result.reason === 'train-on-branch'
        ? 'Stop the train on the main loop before deleting its siding.' : 'Click a branch or scenery to delete it.';
      return;
    }
    paintWorld();
    keep();
    $('tt-builder-status').textContent = result.type === 'station' ? 'Station removed.'
      : result.type === 'branch' ? 'Siding deleted.' : 'Scenery deleted.';
  }
}, true);

window.addEventListener('pointermove', (e) => {
  if (placeTrackDrag(e)) return;
  if (view !== 'table') { stage.classList.remove('is-switch-hover'); clearStationGhost(); return; }
  if (buildTool === 'station') {
    stage.classList.remove('is-switch-hover');
    const p = groundFromPointer(e);
    const preview = p && sim ? sim.stationPreviewAt(p.x, p.z) : null;
    if (!preview) { clearStationGhost(); $('tt-builder-status').textContent = 'Click near an existing track to preview and place a station beside it.'; return; }
    if (!stationGhost) {
      stationGhost = models.makeStation({ x: preview.x, z: preview.z, h: preview.h, connected: true });
      world.add(stationGhost);
    }
    stationGhost.position.set(preview.x, 0, preview.z);
    stationGhost.rotation.y = -preview.h;
    $('tt-builder-status').textContent = preview.blocked ? 'No room here for a station.' : 'Click to place the station here.';
    return;
  }
  clearStationGhost();
  if (buildTool !== 'delete' && switchTargets.length) {
    rayFromPointer(e);
    stage.classList.toggle('is-switch-hover', buildRay.intersectObjects(switchTargets, false).length > 0);
  } else {
    stage.classList.remove('is-switch-hover');
  }
});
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
};

function onEvent(event, data) {
  if (event === 'chuff') { idle = 0; puff(1); sfx.chuff(data.speed); }
  else if (event === 'whistle') { puff(1.5); sfx.whistle(); }
  else if (event === 'lap') { sfx.lap(); keep(); }
  else if (event === 'end') { slider.value = '0'; $('tt-builder-status').textContent = 'The train stopped at the end of the siding.'; keep(); }
  else if (event === 'stop') keep();
}

const keep = () => { if (sim) save.save(sim.save()); };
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

window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || !$('help').hidden) { if (e.key === 'Escape') $('help').hidden = true; return; }
  const k = e.key.toLowerCase();
  if (k === 'r' && view === 'table' && buildTool === 'track') {
    branchSide *= -1;
    $('tt-builder-status').textContent = `New siding curves ${branchSide > 0 ? 'left' : 'right'} from the track.`;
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
  else if (k === 'v' && !e.repeat) setView(VIEWS[(VIEWS.indexOf(view) + 1) % VIEWS.length]);
  else return;
  e.preventDefault();
});
window.addEventListener('keyup', (e) => { if (e.key === ' ') { brake(false); e.preventDefault(); } });
window.addEventListener('blur', () => { brake(false); cancelTrackDrag(); });

// ---------- the topbar ----------
function newLayout(seed = newSeed()) {
  keep();
  writeSeed(seed);
  build(seed);
}
$('btn-new').addEventListener('click', () => newLayout());
window.addEventListener('hashchange', () => { const s = readSeed(); if (s != null && s !== sim.S.seed) build(s); });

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
const first = save.load();
build(seedForPage(first && first.seed != null ? first.seed : newSeed()));
const loop = fixedLoop({ step: (dt) => { if (!trackDrag) sim.step(dt); }, render: () => draw() }).start();

expose('__train', {
  get sim() { return sim; },
  get S() { return sim.S; },
  get layout() { return sim.layout; },
  get cars() { return cars; },
  three: { THREE, scene, camera, renderer, controls },
  get view() { return view; },
  get stations() { return sim.layout.stations.map((station) => sim.stationPose(station)); },
  loop, draw, build: newLayout, setThrottle, brake, setView,
  text: () => sim.text(),
});
