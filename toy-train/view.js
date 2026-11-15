/* Toy Train: the screen.

   A three.js scene of the table (models.js builds every mesh), an orbiting camera, the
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
const save = store('toy-train-save-v1');
const audio = createAudio('toy-train-sound');

// ---------- the scene ----------
let renderer = null;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); } catch (e) { $('tt-oops').hidden = false; }

const scene = new THREE.Scene();
scene.background = new THREE.Color(models.PAL.floor);
scene.fog = new THREE.Fog(models.PAL.floor, 90, 230);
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
controls.enableDamping = true;
controls.minPolarAngle = 0.15;
controls.maxPolarAngle = 1.36;                  // never under the table
controls.target.set(0, 0.6, 0);
let zoomed = false;                             // once she has zoomed, a resize leaves the distance alone
let view = 'table';
canvas.addEventListener('wheel', () => { if (view === 'table') zoomed = true; }, { passive: true });
canvas.addEventListener('touchstart', (e) => { if (view === 'table' && e.touches.length > 1) zoomed = true; }, { passive: true });

// ---------- one layout ----------
let sim = null, world = null, cars = [], loco = null, fit = 60;
let inside = 1;                                 // which side of the train faces the middle of the loop
let tableCam = null;                            // where the table camera was, to go back to after a ride
const puffs = [];
let puffAt = 0, idle = 0;

function build(seed) {
  const saved = save.load();
  sim = createTrain({ seed, saved, on: onEvent });
  if (world) {
    scene.remove(world);
    // geometry is per mesh and materials are shared, except for a puff, which is the other way round
    world.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      if (o.userData.puff) o.material.dispose(); else if (o.geometry) o.geometry.dispose();
    });
  }
  world = new THREE.Group();
  const L = sim.layout;
  world.add(models.makeTable(L), models.makeTrack(L, poseOn));
  for (const item of L.scenery) world.add(models.makeScenery(item));
  cars = sim.cars().map((c, i) => (c.kind === 'loco' ? models.makeLoco() : models.makeCarriage(models.PAL.carriages[(i - 1) % models.PAL.carriages.length])));
  loco = cars[0];
  world.add(...cars);
  world.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  puffs.length = 0;
  for (let i = 0; i < PUFFS; i++) { const p = models.makePuff(); p.userData = { puff: true, life: 0 }; puffs.push(p); world.add(p); }
  scene.add(world);

  // the sun's shadow has to cover this table, and the camera to frame it
  const r = Math.hypot(L.table.hx, L.table.hz) + 3;
  sun.position.set(L.table.hx * 0.7, 34, L.table.hz * 0.9 + 6);
  Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 120 });
  sun.shadow.camera.updateProjectionMatrix();
  inside = Math.sign(L.pieces.reduce((s, p) => s + (p.turn || 0), 0)) || 1;
  zoomed = false;
  tableCam = null;
  seatCars();
  frame(true);
  setThrottle(0);
  place();
  hud(true);
}

// Stand the camera far enough back that the whole table is in view at this window shape.
function frame(reset) {
  const w = stage.clientWidth || 1, h = stage.clientHeight || 1;
  if (renderer) renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  if (!sim || view !== 'table') return;       // riding the train, the camera is the train's business
  const { hx, hz } = sim.layout.table;
  const off = camera.position.clone().sub(controls.target);
  // on an upright screen the table is looked at along its length
  if (reset) off.setFromSphericalCoords(1, VIEW_POLAR, VIEW_AZIMUTH + (camera.aspect < 0.8 ? Math.PI / 2 : 0));
  // the nearest distance, looking from this side, at which all four corners of the table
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
  scene.fog.near = fit * 1.8; scene.fog.far = fit * 4.5;     // the fog is for the floor, never the table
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

let hudSpeed = -1, hudLap = -1;
function hud(force) {
  const mph = Math.round(sim.S.speed * MPH), lap = sim.S.laps + 1;
  if (force || mph !== hudSpeed) { hudSpeed = mph; $('tt-speed').textContent = mph + ' mph'; }
  if (force || lap !== hudLap) { hudLap = lap; $('tt-laps').textContent = 'Lap ' + lap; }
}

let last = 0;
function draw(now = performance.now()) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
  place();
  steam(dt);
  hud(false);
  if (view === 'table') controls.update(); else ride();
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
function seatCars() { cars.forEach((c, i) => { c.visible = !(view === 'passenger' && i === POV.passenger.car); }); }

function setView(v) {
  if (!VIEWS.includes(v) || v === view) return;
  if (view === 'table') tableCam = camera.position.clone();
  view = v;
  look.yaw = look.pitch = 0;
  controls.enabled = v === 'table';
  camera.fov = v === 'table' ? FOV : POV_FOV;
  camera.updateProjectionMatrix();
  $('tt-window').hidden = v !== 'passenger';
  seatCars();
  for (const b of document.querySelectorAll('.tt-view')) {
    b.classList.toggle('on', b.dataset.view === v);
    b.setAttribute('aria-pressed', String(b.dataset.view === v));
  }
  if (v === 'table') { if (tableCam) camera.position.copy(tableCam); frame(!tableCam); }
}
for (const b of document.querySelectorAll('.tt-view')) b.addEventListener('click', () => setView(b.dataset.view));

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
slider.addEventListener('input', () => sim.setThrottle(slider.value / 100));

const brakeBtn = $('btn-brake');
function brake(on) { sim.setBrake(on ? 1 : 0); brakeBtn.classList.toggle('down', on); }
brakeBtn.addEventListener('pointerdown', (e) => { brakeBtn.setPointerCapture(e.pointerId); brake(true); });
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) brakeBtn.addEventListener(ev, () => brake(false));
brakeBtn.addEventListener('contextmenu', (e) => e.preventDefault());
$('btn-whistle').addEventListener('click', () => sim.whistle());

window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || !$('help').hidden) { if (e.key === 'Escape') $('help').hidden = true; return; }
  const k = e.key.toLowerCase();
  if (k === 'w' || k === 'arrowup') setThrottle(sim.S.throttle + KEY_STEP);
  else if (k === 's' || k === 'arrowdown') setThrottle(sim.S.throttle - KEY_STEP);
  else if (k === ' ') brake(true);
  else if (k === 'h' && !e.repeat) sim.whistle();
  else if (k === 'v' && !e.repeat) setView(VIEWS[(VIEWS.indexOf(view) + 1) % VIEWS.length]);
  else return;
  e.preventDefault();
});
window.addEventListener('keyup', (e) => { if (e.key === ' ') { brake(false); e.preventDefault(); } });   // or Space would also click a focused button
window.addEventListener('blur', () => brake(false));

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
const loop = fixedLoop({ step: (dt) => sim.step(dt), render: () => draw() }).start();

expose('__train', {
  get sim() { return sim; },
  get S() { return sim.S; },
  get layout() { return sim.layout; },
  get cars() { return cars; },
  three: { THREE, scene, camera, renderer, controls },
  get view() { return view; },
  loop, draw, build: newLayout, setThrottle, brake, setView,
  text: () => sim.text(),
});
