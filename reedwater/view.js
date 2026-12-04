/* Reedwater: the screen. A three.js lake drawn from the sim, the follow camera, the tap menu
   and the queue, the needs and mood, the panels (pack, build, journal, cook, craft, the stall,
   the laptop), placing builds, day and night and rain, the boat and everything on the lake,
   rowing, sound, saving, and the debug handle.

   On land: tap anything to see what Isla can do with it; she walks there and does it,
   queueing what you pick next. WASD walks her directly. In the boat she rows herself, one oar
   at a time, as in Willow Mere: A/D (or the oars on a touch screen) pull one oar and turn
   her, W both, S backs water; holding a finger on the water rows toward it. Drag turns the
   view, the wheel or a pinch zooms. */

import * as THREE from 'three';
import { createReedwater, STROKE, PULL, TRUST_TIME } from './sim.js';
import {
  W, H, ITEMS, item, base, isFine, valueOf, hasTag, CROPS, RECIPES, CRAFTS, SHOP, SHOP_BY, BUILDS, BUILD_KEYS,
  HOUSE_PARTS, NEEDS, NEED_INFO, MOODLETS, GOALS, WILD, LITTER, YOUNG, FRIENDS, TANGLED, HOLD_CAP,
} from './content.js';
import * as MD from './models.js';
import { store, setting } from '../lib/save.js';
import { readSeed, writeSeed } from '../lib/seed.js';
import { newSeed } from '../lib/rng.js';
import { createAudio } from '../lib/audio.js';
import { expose } from '../lib/debug.js';
import { fixedLoop } from '../lib/loop.js';

// ---------- constants ----------
const SAVE = store('reedwater-save-v1');
const SPEEDS = [1, 2, 3];
const SPEED_PREF = setting('reedwater-speed', 0);
const HOLD_ROW = 0.22;                     // seconds a finger rests on the water before she rows toward it
const MOVE_KEYS = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const POSE = {
  fish: 'fish', fishDock: 'fish', sit: 'sit', relax: 'sit', nap: 'sleep', sleep: 'sleep', play: 'play', cook: 'cook',
  craft: 'hammer', build: 'hammer', sign: 'hammer', chop: 'chop', mine: 'chop', pick: 'crouch', gather: 'crouch',
  harvest: 'crouch', plant: 'crouch', water: 'crouch', eggs: 'crouch', feed: 'crouch', collect: 'crouch', mail: 'crouch',
  decorate: 'crouch', tarp: 'hammer', eat: 'eat', chat: 'chat', swim: 'swim', call: 'laptop', pet: 'crouch', remove: 'hammer',
  wade: 'swim', rummage: 'crouch',
};
const WEATHER = { sun: '☀️', cloud: '⛅', rain: '🌧️' };
const VERB_ICON = {
  go: '👣', pick: '🫐', gather: '🤲', chop: '🪓', mine: '⛏️', fish: '🎣', fishDock: '🎣', swim: '🏊', sleep: '😴', nap: '💤',
  sit: '🪑', play: '🎶', use: '👉', cookAt: '🍳', cook: '🍳', craft: '🪚', eat: '😋', plant: '🌱', water: '💧', harvest: '🧺',
  feed: '🌽', eggs: '🥚', pet: '🐔', collect: '💵', sign: '🪧', decorate: '💐', mail: '📦', call: '📞', chat: '💬', build: '🔨',
  tarp: '⛺', shower: '🚿', relax: '🛋️', row: '🚣', land: '🏝️', remove: '↩️', wade: '🏊', rummage: '🔦',
};
const hasTouch = typeof matchMedia !== 'undefined' && matchMedia('(any-pointer: coarse)').matches;

// ---------- the sim ----------
const $ = (id) => document.getElementById(id);
const audio = createAudio('reedwater-sound');
let wantSave = false, biting = false;
const dirty = { world: true, lake: true };
const w = createReedwater({
  on(e, d) {
    if (e === 'sfx') sfx(d);
    else if (e === 'stroke') strokeSound(d);
    else if (e === 'bump') sfx('bump');
    else if (e === 'lake') dirty.lake = true;
    else if (e === 'toast') toast(d);
    else if (e === 'panel') openPanel(d.k, d);
    else if (e === 'bite') { biting = true; }
    else if (e === 'world') dirty.world = true;
    else if (e === 'save') wantSave = true;
  },
});

function sfx(name) {
  const A = audio;
  const t = {
    place: () => A.tone({ freq: 520, to: 700, dur: 0.08, type: 'triangle', vol: 0.05 }),
    built: () => { [523, 659, 784, 1046].forEach((f, i) => A.tone({ freq: f, dur: 0.14, type: 'triangle', vol: 0.06, delay: i * 0.09 })); },
    remove: () => A.tone({ freq: 400, to: 240, dur: 0.12, type: 'square', vol: 0.03 }),
    pick: () => A.tone({ freq: 700 + Math.random() * 200, to: 900, dur: 0.06, type: 'sine', vol: 0.05 }),
    chop: () => A.noise({ dur: 0.1, vol: 0.09, filter: 'bandpass', freq: 800, q: 2 }),
    mine: () => A.noise({ dur: 0.07, vol: 0.08, filter: 'highpass', freq: 2200 }),
    splash: () => A.noise({ dur: 0.3, vol: 0.06, filter: 'lowpass', freq: 900 }),
    bite: () => { A.tone({ freq: 880, dur: 0.06, type: 'sine', vol: 0.07 }); A.tone({ freq: 1175, dur: 0.08, type: 'sine', vol: 0.07, delay: 0.07 }); },
    catch: () => { A.noise({ dur: 0.2, vol: 0.05, filter: 'lowpass', freq: 1200 }); [660, 880, 990].forEach((f, i) => A.tone({ freq: f, dur: 0.1, type: 'triangle', vol: 0.05, delay: 0.1 + i * 0.07 })); },
    sizzle: () => A.noise({ dur: 0.4, vol: 0.04, filter: 'highpass', freq: 3000 }),
    craft: () => { for (let i = 0; i < 3; i++) A.tone({ freq: 1200, to: 900, dur: 0.04, type: 'square', vol: 0.025, delay: i * 0.12 }); },
    eat: () => A.tone({ freq: 440, to: 520, dur: 0.1, type: 'sine', vol: 0.05 }),
    dig: () => A.noise({ dur: 0.12, vol: 0.05, filter: 'lowpass', freq: 600 }),
    water: () => A.noise({ dur: 0.35, vol: 0.04, filter: 'bandpass', freq: 2400, q: 1 }),
    cluck: () => { for (let i = 0; i < 3; i++) A.tone({ freq: 620 + i * 40, to: 480, dur: 0.07, type: 'square', vol: 0.02, delay: i * 0.13 }); },
    coins: () => { [1318, 1568, 2093].forEach((f, i) => A.tone({ freq: f, dur: 0.07, type: 'triangle', vol: 0.05, delay: i * 0.06 })); },
    'coins-far': () => A.tone({ freq: 1568, dur: 0.05, type: 'triangle', vol: 0.02 }),
    parcel: () => A.tone({ freq: 392, to: 523, dur: 0.15, type: 'triangle', vol: 0.05 }),
    talk: () => { for (let i = 0; i < 4; i++) A.tone({ freq: 260 + Math.random() * 220, dur: 0.06, type: 'triangle', vol: 0.035, delay: i * 0.08 }); },
    goal: () => { [784, 988, 1175, 1568].forEach((f, i) => A.tone({ freq: f, dur: 0.16, type: 'sine', vol: 0.05, delay: i * 0.1 })); },
    click: () => A.tone({ freq: 900, dur: 0.03, type: 'square', vol: 0.02 }),
    none: () => A.tone({ freq: 220, dur: 0.1, type: 'sine', vol: 0.03 }),
    pickup: () => { A.noise({ dur: 0.12, vol: 0.04, filter: 'lowpass', freq: 1400 }); A.tone({ freq: 520, to: 780, dur: 0.1, type: 'triangle', vol: 0.04, delay: 0.05 }); },
    quack: () => { for (let i = 0; i < 2; i++) A.tone({ freq: 380, to: 300, dur: 0.09, type: 'sawtooth', vol: 0.025, delay: i * 0.14 }); },
    peep: () => { for (let i = 0; i < 3; i++) A.tone({ freq: 1900 + i * 120, to: 2300, dur: 0.05, type: 'sine', vol: 0.03, delay: i * 0.09 }); },
    hop: () => A.tone({ freq: 500, to: 900, dur: 0.12, type: 'sine', vol: 0.04 }),
    home: () => { [587, 740, 880, 1175].forEach((f, i) => A.tone({ freq: f, dur: 0.3, type: 'sine', vol: 0.045, delay: i * 0.12 })); },
    bump: () => A.noise({ dur: 0.16, vol: 0.07, filter: 'lowpass', freq: 300 }),
  }[name];
  if (t) t();
}
// the pencil on the sketchbook: a soft scratch now and then while she draws
function strum() { audio.noise({ dur: 0.18 + Math.random() * 0.2, vol: 0.015, filter: 'bandpass', freq: 3200 + Math.random() * 1500, q: 3 }); }
// each oar's stroke: the blade going in, a creak of the rowlock, a drip as it comes out (a
// chime on a stroke in time, as in Willow Mere)
function strokeSound(d) {
  const A = audio;
  A.noise({ dur: 0.22, vol: 0.05, filter: 'lowpass', freq: 700 });
  A.tone({ freq: 210 + Math.random() * 30, to: 160, dur: 0.12, type: 'triangle', vol: 0.02, delay: 0.05 });
  A.tone({ freq: 1400 + Math.random() * 400, dur: 0.05, type: 'sine', vol: 0.015, delay: 0.5 });
  if (d.rhythm) A.tone({ freq: 1175, dur: 0.25, type: 'sine', vol: 0.03, delay: 0.08 });
}

// ---------- three.js ----------
const canvas = $('screen');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
} catch (err) { $('dl-oops').hidden = false; throw err; }
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.background = new THREE.Color(MD.PAL.sky);
scene.fog = new THREE.Fog(MD.PAL.fog, 60, 170);
const camera = new THREE.PerspectiveCamera(40, 1, 0.3, 600);
const hemi = new THREE.HemisphereLight('#fff1dc', '#6b7a4a', 1.0);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#ffe2b8', 2.3);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
const SH = 30;
Object.assign(sun.shadow.camera, { left: -SH, right: SH, top: SH, bottom: -SH, near: 1, far: 200 });
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04;
scene.add(sun); scene.add(sun.target);
const fireLight = new THREE.PointLight('#ff9a4a', 0, 16, 1.6); scene.add(fireLight);
const lampLight = new THREE.PointLight('#ffcf80', 0, 14, 1.6); scene.add(lampLight);

const layers = { ground: null, water: null, trees: null, plants: null, builds: null, house: null };
const sigs = { trees: '', plants: '', builds: '', house: '' };
function swap(name, obj) {
  const old = layers[name];
  if (old) {
    scene.remove(old);
    old.traverse((o) => { if (o.isMesh && o.geometry && o.geometry.attributes && o.geometry.attributes.color && o.material.vertexColors) o.geometry.dispose(); });
  }
  layers[name] = obj;
  if (obj) scene.add(obj);
}
// rebuild only the layers whose things changed
function rebuild(force = false) {
  dirty.world = false;
  const th = w.things;
  const s = { trees: '', plants: '', builds: '', house: '' };
  const parts = { trees: [], plants: [], builds: [], house: [] };
  for (const o of th) {
    if (o.k === 'tree') parts.trees.push(o.id + ':' + o.stump + ':' + o.fruit + ':' + (o.s || 1).toFixed(1));
    else if (o.k === 'rock') parts.trees.push(o.id + 'r' + o.left);
    else if (o.k === 'wild') parts.plants.push(o.id + (o.ready ? 'y' : 'n'));
    else if (o.k === 'pickup') parts.plants.push(o.id + 'p');
    else if (o.k === 'build' && HOUSE_PARTS.includes(o.b)) parts.house.push(o.b + o.done + Math.ceil(o.left * 2));
    else parts.builds.push(o.id + o.k + (o.b || '') + (o.done ? 1 : 0) + Math.ceil((o.left || 0) * 2) + (o.tarp ? 't' : '') + (o.crop || '') + (o.grown || '') + (o.ready ? 'r' : '') + (o.watered ? 'w' : '') + JSON.stringify(o.stock || '') + (o.sign ? 's' : '') + (o.flowers ? 'f' : '') + (o.eggs || '') + (o.hens || ''));
  }
  for (const k of Object.keys(s)) s[k] = parts[k].join('|');
  if (force || !layers.ground) { swap('ground', MD.buildGround(w)); swap('water', MD.buildWater(w)); }
  if (force || s.trees !== sigs.trees) swap('trees', MD.buildTrees(w));
  if (force || s.plants !== sigs.plants) swap('plants', MD.buildPlants(w));
  if (force || s.builds !== sigs.builds) { swap('builds', MD.buildBuilds(w)); syncHens(); }
  if (force || s.house !== sigs.house) swap('house', MD.buildHouse(w));
  Object.assign(sigs, s);
  hud(true);
}

// ---------- people and moving things ----------
const isla = MD.person({ isla: true });
scene.add(isla);
const boatMesh = MD.boat(); boatMesh.scale.setScalar(1.25); boatMesh.visible = false; scene.add(boatMesh);
const bob = MD.bobber(); bob.visible = false; scene.add(bob);
const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: '#f2eee4', transparent: true, opacity: 0.7 }));
line.visible = false; scene.add(line);
const hikerMeshes = new Map();
const henMeshes = [];
const henG = new THREE.Group(); scene.add(henG);
function syncHens() {
  for (const h of henMeshes) henG.remove(h.m);
  henMeshes.length = 0;
  for (const c of w.builds('coop')) {
    if (!c.done) continue;
    for (let i = 0; i < c.hens; i++) { const m = MD.hen(i + c.id); henG.add(m); henMeshes.push({ m, c, i, x: c.x + 1, z: c.z + 1.2, tx: c.x, tz: c.z, t: 0 }); }
  }
}
function syncHikers() {
  const seen = new Set();
  for (const h of w.hikers) {
    seen.add(h.id);
    let m = hikerMeshes.get(h.id);
    if (!m) {
      m = MD.person({ skin: h.look.skin, hair: h.look.hair, shirt: h.look.shirt, pack: h.look.pack, hat: h.look.hat, legs: '#4a4a52' });
      if (h.look.dog) { const d = MD.dog(); d.position.set(0.7, 0, 0.3); m.add(d); m.userData.dog = d; }
      scene.add(m); hikerMeshes.set(h.id, m);
    }
  }
  for (const [id, m] of hikerMeshes) if (!seen.has(id)) { scene.remove(m); hikerMeshes.delete(id); }
}


// ---------- the lake's life: litter, the young and their mothers, friends adrift, tangled birds ----------
const lakeG = new THREE.Group(); scene.add(lakeG);
const lakeMeshes = new Map();                 // id -> mesh, for everything that moves on the water
const rings = new Map();                      // id -> a progress ring (trust, untangling)
let nestG = null;
function lakeMesh(id, make) {
  let m = lakeMeshes.get(id);
  if (!m) { m = make(); m.userData.seen = 0; lakeG.add(m); lakeMeshes.set(id, m); }
  m.userData.seen = clock;
  return m;
}
function ringFor(id, f, x, y, z) {
  let r = rings.get(id);
  if (!r) { r = MD.progressRing(); lakeG.add(r); rings.set(id, r); }
  r.userData.seen = clock;
  MD.setRing(r, f);
  r.position.set(x, y, z);
  r.quaternion.copy(camera.quaternion);
}
const bobY = (ph, k = 1) => Math.sin(clock * 1.6 + ph) * 0.04 * k;
// a model facing +z, turned to a sim angle a (heading (cos a, sin a) in x, z)
const faceA = (a) => Math.PI / 2 - a;
function syncLake() {
  const S = w.S;
  if (!nestG || dirty.lake === 'nests') {
    if (nestG) lakeG.remove(nestG);
    nestG = new THREE.Group();
    for (const n of Object.values(S.nests)) { const m = MD.nest(); m.position.set(n.x, -0.1, n.z); nestG.add(m); }
    lakeG.add(nestG);
  }
  dirty.lake = false;
  for (const l of S.litter) {
    if (l.state !== 'water') continue;
    const m = lakeMesh(l.id, () => MD.litterMesh(l.kind, parseInt(l.id.slice(1), 10)));
    m.position.set(l.x, -0.06 + bobY(l.ph), l.z);
    m.rotation.z = Math.sin(clock * 1.1 + l.ph) * 0.08;
  }
  for (const y of S.young) {
    const m = lakeMesh(y.id, () => MD.waterbird(y.kind));
    m.position.set(y.x, -0.05 + bobY(y.ph, 0.6), y.z);
    m.rotation.y = faceA(y.a);
    if (y.state === 'lost' && y.trust > 0.05) ringFor(y.id, y.trust / TRUST_TIME, y.x, 1.1, y.z);
  }
  for (const [who, mo] of Object.entries(S.mothers)) {
    const m = lakeMesh('m-' + who, () => MD.waterbird(who));
    m.position.set(mo.x, -0.05 + bobY(who.length), mo.z);
    m.rotation.y = faceA(mo.a);
  }
  for (const f of S.friends) {
    if (f.state === 'home') continue;
    const r = lakeMesh(f.id + 'r', () => MD.raft(f.raft));
    r.position.set(f.rx, -0.08 + bobY(f.ph), f.rz); r.rotation.y = f.ra;
    const c = lakeMesh(f.id, () => MD.critter(f.kind));
    if (f.state === 'adrift') { c.position.set(f.rx, 0.22 + bobY(f.ph), f.rz); c.rotation.y = f.ra + Math.sin(clock * 0.7 + f.ph) * 0.4; }
    else if (f.state === 'aboard') {
      // sitting up in the bow
      const a = w.P.inBoat && w.P.b ? w.P.b.a : 0;
      c.position.set(f.x + Math.cos(a) * 1.05, 0.25, f.z + Math.sin(a) * 1.05); c.rotation.y = faceA(a);
      const h = S.homes[f.kind];
      const mk = lakeMesh('home-' + f.kind, () => MD.homeMarker());
      mk.position.set(h.x, w.heightAt(h.x, h.z), h.z);
      const star = mk.getObjectByName('star'); if (star) { star.rotation.y = clock * 2; star.position.y = 1.6 + Math.sin(clock * 3) * 0.12; }
    } else {
      // a hop in an arc up the bank
      const k = Math.min(1, f.t / 1.6);
      c.position.set(f.x, w.heightAt(f.x, f.z) + Math.sin(k * Math.PI) * 0.9 + 0.1, f.z);
    }
  }
  for (const t of S.tangled) {
    const m = lakeMesh(t.id, () => { const g = MD.waterbird(t.kind); const tg = MD.tangle(); tg.name = 'tangle'; g.add(tg); return g; });
    m.position.set(t.x, -0.05 + bobY(t.ph), t.z);
    m.rotation.y = faceA(t.a);
    const tg = m.getObjectByName('tangle'); if (tg) tg.visible = t.state === 'tangled';
    if (t.state === 'tangled') {
      if (t.p > 0) ringFor(t.id, t.p, t.x, 1.6, t.z);
      m.rotation.z = Math.sin(clock * 9 + t.ph) * 0.12;       // flapping, stuck
    } else m.rotation.z = 0;
  }
  // drop what has gone (picked up, home and grown, flown off)
  for (const [id, m] of lakeMeshes) if (m.userData.seen !== clock) { lakeG.remove(m); lakeMeshes.delete(id); }
  for (const [id, r] of rings) if (r.userData.seen !== clock) { lakeG.remove(r); r.geometry.dispose(); rings.delete(id); }
}

// ---------- the camera ----------
const cam = { yaw: 0.5, pitch: 0.72, dist: 26, x: 0, z: 0, tyaw: 0.5 };
function placeCamera(snap = false) {
  const tx = w.P.x, tz = w.P.z;
  const k = snap ? 1 : 0.12;
  cam.x += (tx - cam.x) * k; cam.z += (tz - cam.z) * k;
  const ty = w.heightAt(cam.x, cam.z) + 1.2;
  camera.position.set(cam.x + Math.sin(cam.yaw) * Math.cos(cam.pitch) * cam.dist, ty + Math.sin(cam.pitch) * cam.dist, cam.z + Math.cos(cam.yaw) * Math.cos(cam.pitch) * cam.dist);
  camera.lookAt(cam.x, ty, cam.z);
}
function resize() {
  const r = canvas.parentElement.getBoundingClientRect();
  renderer.setSize(r.width, r.height, false);
  camera.aspect = r.width / Math.max(1, r.height);
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);

// ---------- day, night and weather ----------
const KEYS = [
  [0, '#16203a', '#1b2440', '#7f95c8', 0.35, 0.25], [4.5, '#16203a', '#1b2440', '#7f95c8', 0.35, 0.25],
  [6, '#f2b8a0', '#e8b8a0', '#ffb089', 1.2, 0.6], [8, '#cfe3ec', '#e8dcc8', '#ffe8c8', 2.3, 1.0],
  [16, '#bfdcec', '#e2dccb', '#fff0d8', 2.4, 1.05], [18.5, '#f3c48e', '#ecc49a', '#ffb066', 2.0, 0.85],
  [20, '#c4788a', '#a07088', '#ff8a6a', 0.9, 0.55], [21.5, '#16203a', '#1b2440', '#7f95c8', 0.35, 0.25], [24, '#16203a', '#1b2440', '#7f95c8', 0.35, 0.25],
];
const cA = new THREE.Color(), cB = new THREE.Color();
function lerpKey(h, i) {
  let a = KEYS[0], b = KEYS[1];
  for (let k = 0; k < KEYS.length - 1; k++) if (h >= KEYS[k][0] && h <= KEYS[k + 1][0]) { a = KEYS[k]; b = KEYS[k + 1]; break; }
  const t = (h - a[0]) / Math.max(0.001, b[0] - a[0]);
  if (typeof a[i] === 'number') return a[i] + (b[i] - a[i]) * t;
  return cA.set(a[i]).lerp(cB.set(b[i]), t).clone();
}
function night() { const h = w.hour(); return h >= 20 || h < 6; }
function light() {
  const h = w.hour();
  const wet = w.S.weather === 'rain' ? 1 : w.S.weather === 'cloud' ? 0.5 : 0;
  const sky = lerpKey(h, 1), fog = lerpKey(h, 2), sc = lerpKey(h, 3);
  const grey = new THREE.Color('#9aa3a8');
  sky.lerp(grey, wet * 0.45); fog.lerp(grey, wet * 0.45);
  scene.background.copy(sky); scene.fog.color.copy(fog);
  scene.fog.near = 50 - wet * 15; scene.fog.far = 160 - wet * 50;
  sun.color.copy(sc);
  sun.intensity = lerpKey(h, 4) * (1 - wet * 0.45);
  hemi.intensity = lerpKey(h, 5) * (1 - wet * 0.2);
  // the sun climbs from the east and sets over the far side of the lake; the moon is low and blue
  const day = h >= 5.5 && h <= 20.5;
  const a = day ? (h - 5.5) / 15 * Math.PI : ((h + 3.5) % 24) / 10 * Math.PI;
  const el = Math.max(0.18, Math.sin(a)) * (day ? 1 : 0.6);
  const dir = new THREE.Vector3(Math.cos(a) * 0.9, el * 1.3 + 0.2, 0.45).normalize();
  sun.target.position.set(w.P.x, 0, w.P.z);
  sun.position.copy(sun.target.position).addScaledVector(dir, 80);
  // windows and the lantern glow after dark
  const glow = night() || (w.S.weather === 'rain' && h > 17);
  const lights = layers.house && layers.house.userData.lights;
  if (lights) for (const m of lights) { m.material.emissive.set(glow ? '#ffb85a' : '#000000'); m.material.emissiveIntensity = glow ? 1.2 : 0; }
  const doorOK = w.has('cabin');
  lampLight.intensity = glow && doorOK ? 2.2 : 0;
  if (doorOK) { const d = w.doorPt(); lampLight.position.set(d.x + 0.9, w.heightAt(d.x, d.z) + 2.4, d.z + 0.6); }
  // fire light from the nearest campfire, brighter at night
  const fire = w.builds('campfire').find((o) => o.done);
  if (fire) { fireLight.position.set(fire.x, w.heightAt(fire.x, fire.z) + 1, fire.z); fireLight.intensity = (night() ? 3.2 : h > 17 ? 1.4 : 0.3) * (0.85 + Math.random() * 0.3); }
  else fireLight.intensity = 0;
}
// rain, as falling streaks round the camera
const RAIN_N = 900;
const rainGeo = new THREE.BufferGeometry();
const rainPos = new Float32Array(RAIN_N * 6);
rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: '#cfdde6', transparent: true, opacity: 0.45 }));
rain.frustumCulled = false; scene.add(rain);
const drops = Array.from({ length: RAIN_N }, () => ({ x: (Math.random() - 0.5) * 50, y: Math.random() * 25, z: (Math.random() - 0.5) * 50 }));
function rainTick(dt) {
  rain.visible = w.S.weather === 'rain';
  if (!rain.visible) return;
  for (let i = 0; i < RAIN_N; i++) {
    const d = drops[i];
    d.y -= dt * 22;
    if (d.y < 0) { d.y = 25; d.x = (Math.random() - 0.5) * 50; d.z = (Math.random() - 0.5) * 50; }
    const x = cam.x + d.x, z = cam.z + d.z;
    rainPos.set([x, d.y, z, x + 0.05, d.y + 0.7, z], i * 6);
  }
  rainGeo.attributes.position.needsUpdate = true;
}
// fireflies over the meadow after dark
const FLY_N = 40;
const flyGeo = new THREE.BufferGeometry();
const flyPos = new Float32Array(FLY_N * 3);
flyGeo.setAttribute('position', new THREE.BufferAttribute(flyPos, 3));
const flies = new THREE.Points(flyGeo, new THREE.PointsMaterial({ color: '#fff3a0', size: 0.22, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
flies.frustumCulled = false; scene.add(flies);
const flyBase = Array.from({ length: FLY_N }, (_, i) => ({ a: Math.random() * 6.28, r: 4 + Math.random() * 18, p: Math.random() * 6.28 }));
function flyTick(t) {
  flies.visible = night() && w.S.weather !== 'rain';
  if (!flies.visible) return;
  for (let i = 0; i < FLY_N; i++) {
    const f = flyBase[i];
    const x = w.S.camp.x + Math.cos(f.a + t * 0.05) * f.r + Math.sin(t * 0.7 + f.p) * 0.8;
    const z = w.S.camp.z - 6 + Math.sin(f.a + t * 0.05) * f.r + Math.cos(t * 0.5 + f.p) * 0.8;
    flyPos.set([x, w.heightAt(x, z) + 0.8 + Math.sin(t * 1.3 + f.p) * 0.4, z], i * 3);
  }
  flyGeo.attributes.position.needsUpdate = true;
  flies.material.opacity = 0.6 + Math.sin(t * 3) * 0.3;
}

// ---------- animating people ----------
let clock = 0;
function poseOf() {
  const c = w.P.cur;
  if (w.P.inBoat) return c && c.phase === 'do' && (c.verb === 'fish') ? 'boatfish' : 'row';
  if (c && c.passOut) return 'lie';
  if (!c || c.phase !== 'do') return w.P.moving ? 'walk' : 'stand';
  const p = POSE[c.verb] || 'stand';
  if (c.verb === 'call' && !w.isHouse(w.get(c.id))) return 'laptop';
  return p;
}
function animPerson(m, pose, t, speed = 1) {
  const u = m.userData;
  const sw = Math.sin(t * 9 * speed);
  u.body.position.y = 0; u.body.rotation.set(0, 0, 0);
  for (const k of Object.keys(u.props || {})) u.props[k].visible = false;
  const [lL, lR] = u.legs, [aL, aR] = u.arms;
  lL.rotation.set(0, 0, 0); lR.rotation.set(0, 0, 0); aL.rotation.set(0, 0, 0); aR.rotation.set(0, 0, 0);
  u.head.rotation.set(0, 0, 0);
  switch (pose) {
    case 'walk':
      lL.rotation.x = sw * 0.55; lR.rotation.x = -sw * 0.55; aL.rotation.x = -sw * 0.45; aR.rotation.x = sw * 0.45;
      u.body.position.y = Math.abs(Math.cos(t * 9 * speed)) * 0.05;
      break;
    case 'stand': aL.rotation.z = 0.05; aR.rotation.z = -0.05; u.head.rotation.y = Math.sin(t * 0.4) * 0.25; break;
    case 'sit': case 'laptop':
      u.body.position.y = -0.42; lL.rotation.x = lR.rotation.x = -1.45;
      aL.rotation.x = aR.rotation.x = -0.4;
      if (pose === 'laptop') { u.props.laptop.visible = true; aL.rotation.x = aR.rotation.x = -0.9; u.head.rotation.x = 0.2; }
      break;
    case 'lie': u.body.rotation.x = -Math.PI / 2; u.body.position.y = 0.25; break;
    case 'sleep': u.body.rotation.x = -Math.PI / 2; u.body.position.y = 0.3; break;
    case 'fish': case 'boatfish':
      u.props.rod.visible = true; aR.rotation.x = -1.0 + Math.sin(t * 1.3) * 0.05; aL.rotation.x = -0.8;
      if (pose === 'boatfish') { u.body.position.y = -0.42; lL.rotation.x = lR.rotation.x = -1.45; }
      break;
    case 'play':
      // sitting with the sketchbook on her knees, pencil moving, looking up now and then
      u.body.position.y = -0.42; lL.rotation.x = lR.rotation.x = -1.45; u.props.sketch.visible = true;
      aL.rotation.x = -0.9; aR.rotation.x = -0.95 + Math.sin(t * 7) * 0.08; aR.rotation.z = Math.sin(t * 5) * 0.08;
      u.head.rotation.x = Math.sin(t * 0.5) > 0.6 ? -0.15 : 0.35;
      break;
    case 'cook': u.props.pan.visible = true; aR.rotation.x = -0.9 + Math.sin(t * 6) * 0.15; break;
    case 'hammer': u.props.hammer.visible = true; aR.rotation.x = -1.6 + Math.abs(Math.sin(t * 6)) * 1.2; break;
    case 'chop': u.props.hammer.visible = true; aR.rotation.x = -2.4 + Math.abs(Math.sin(t * 4)) * 2.2; aL.rotation.x = -1.4 + Math.abs(Math.sin(t * 4)) * 1.2; break;
    case 'crouch': u.body.position.y = -0.3; lL.rotation.x = -0.9; lR.rotation.x = -0.4; u.body.rotation.x = 0.35; aR.rotation.x = -1.0 + Math.sin(t * 5) * 0.3; aL.rotation.x = -0.6; break;
    case 'eat': aR.rotation.x = -2.2 + Math.abs(Math.sin(t * 5)) * 0.4; aR.rotation.z = 0.4; break;
    case 'chat': aR.rotation.x = -0.5 + Math.sin(t * 3) * 0.3; aR.rotation.z = -0.3; u.head.rotation.x = Math.sin(t * 5) * 0.06; break;
    case 'swim': u.body.position.y = -1.1; u.body.rotation.x = 0.9; aL.rotation.x = Math.sin(t * 4) * 2; aR.rotation.x = -Math.sin(t * 4) * 2; lL.rotation.x = sw * 0.4; lR.rotation.x = -sw * 0.4; break;
    case 'row': {
      // she sits facing the stern, as a rower does, and each arm follows its own oar
      u.body.position.y = -0.42; lL.rotation.x = lR.rotation.x = -1.45;
      const reach = (o) => (o.ph < 0 ? 0 : o.ph < PULL ? Math.sin(Math.PI / 2 * o.ph / PULL) : 1 - (o.ph - PULL) / (STROKE - PULL));
      const k = (o) => -1.5 + reach(o) * 0.9;
      aL.rotation.x = k(w.oars.R); aR.rotation.x = k(w.oars.L);
      u.body.rotation.x = -0.12 + Math.max(reach(w.oars.L), reach(w.oars.R)) * 0.25;
      break;
    }
    default: break;
  }
}
let strumT = 0;
function animate(dt) {
  clock += dt;
  const P = w.P;
  // Isla
  const pose = poseOf();
  isla.visible = !P.hidden;
  const gy = P.inBoat ? 0.1 : w.heightAt(P.x, P.z);
  isla.position.set(P.x, gy, P.z);
  // turn smoothly toward where he faces
  const faceTo = P.inBoat && pose === 'row' ? P.face + Math.PI : P.face;
  let d = faceTo - isla.rotation.y; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
  isla.rotation.y += d * Math.min(1, dt * 12);
  animPerson(isla, pose, clock);
  if (pose === 'play' && !document.hidden) { strumT -= dt; if (strumT <= 0) { strum(); strumT = 0.9 + Math.random() * 0.4; } }
  // the boat
  const boatO = w.builds('boat').find((o) => o.done);
  boatMesh.visible = !!boatO;
  if (boatO) {
    if (P.inBoat) { boatMesh.position.set(P.x, 0.0, P.z); boatMesh.rotation.y = P.face; }
    else { boatMesh.position.set(boatO.x, 0.0, boatO.z); boatMesh.rotation.y = boatO.rot || 0; }
    boatMesh.position.y = -0.18 + Math.sin(clock * 1.5) * 0.03;
    // she rolls a little as she turns
    boatMesh.rotation.z = P.inBoat && P.b ? Math.max(-0.08, Math.min(0.08, -P.b.w * 0.06)) : 0;
    // each oar sweeps with its own stroke: forward to the catch, back through the pull, then
    // feathered and carried forward again; shipped flat along the hull when she is ashore
    const oars = boatMesh.userData.oars;
    if (oars) oars.children.forEach((o, i) => {
      const side = i ? 1 : -1;                         // child 0 is on -x (starboard), 1 on +x (port)
      const st = side > 0 ? w.oars.L : w.oars.R;
      if (!P.inBoat) { o.rotation.set(0, side * 1.2, 0); return; }
      let sweep = 0.55, lift = 0;
      if (st.ph >= 0 && st.ph < PULL) sweep = 0.55 - 1.1 * (st.ph / PULL);
      else if (st.ph >= PULL) { sweep = -0.55 + 1.1 * ((st.ph - PULL) / (STROKE - PULL)); lift = 0.12; }
      if (st.ph >= 0 && st.dir < 0) sweep = -sweep;
      o.rotation.set(0, side * sweep, -side * lift);
    });
  }
  // the line and bobber while fishing
  const c = P.cur;
  const fishing = c && c.phase === 'do' && (c.verb === 'fish' || c.verb === 'fishDock');
  bob.visible = line.visible = !!fishing;
  if (fishing) {
    const fx = P.x + Math.sin(P.face) * 3.4, fz = P.z + Math.cos(P.face) * 3.4;
    const dip = c.bite ? -0.18 + Math.sin(clock * 30) * 0.08 : Math.sin(clock * 2) * 0.03;
    bob.position.set(fx, dip, fz);
    isla.updateMatrixWorld(true);
    const tip = isla.userData.props.rod.getObjectByName('tip').getWorldPosition(new THREE.Vector3());
    line.geometry.setFromPoints([tip, bob.position.clone().add(new THREE.Vector3(0, 0.1, 0))]);
  }
  syncLake();
  // hikers
  syncHikers();
  for (const h of w.hikers) {
    const m = hikerMeshes.get(h.id);
    m.position.set(h.x, w.heightAt(h.x, h.z), h.z);
    m.rotation.y = h.face;
    const still = h.hold || h.wait > 0;
    animPerson(m, still ? (h.hold ? 'chat' : 'crouch') : 'walk', clock + (parseInt(h.id.slice(1), 10) || 0), h.speed / 1.7);
    if (m.userData.dog) m.userData.dog.position.y = still ? 0 : Math.abs(Math.sin(clock * 12)) * 0.08;
  }
  // hens peck about their coop
  for (const hn of henMeshes) {
    hn.t -= dt;
    if (hn.t <= 0) { hn.t = 1 + Math.random() * 3; const a = Math.random() * 6.28, r = Math.random() * 1.3; hn.tx = hn.c.x + Math.cos(a) * r; hn.tz = hn.c.z + 0.4 + Math.sin(a) * r; }
    const dx = hn.tx - hn.x, dz = hn.tz - hn.z, dd = Math.hypot(dx, dz);
    if (dd > 0.05) { hn.x += dx / dd * Math.min(dd, dt * 0.8); hn.z += dz / dd * Math.min(dd, dt * 0.8); hn.m.rotation.y = Math.atan2(dx, dz); }
    hn.m.position.set(hn.x, w.heightAt(hn.x, hn.z) + (dd > 0.05 ? Math.abs(Math.sin(clock * 14 + hn.i)) * 0.05 : 0), hn.z);
    hn.m.rotation.x = dd <= 0.05 ? Math.max(0, Math.sin(clock * 3 + hn.i * 2)) * 0.5 : 0;
  }
  // flames flicker; the mail flag is up when there is a parcel
  const live = layers.builds && layers.builds.userData.live;
  if (live) for (const f of live.fires) { const fl = f.getObjectByName('flame'); if (fl) { fl.scale.set(1, 0.8 + Math.sin(clock * 13) * 0.15 + Math.random() * 0.1, 1); fl.visible = night() || w.hour() > 16 || (c && c.verb === 'cook'); } }
  const flag = layers.builds && layers.builds.userData.mailFlag;
  if (flag) flag.rotation.z = w.S.mail.length ? 0 : -Math.PI / 2;
  // the water shimmers
  const wt = layers.water && layers.water.userData.tex;
  if (wt) { wt.offset.x = (clock * 0.004) % 1; wt.offset.y = (clock * 0.0025) % 1; }
  rainTick(dt); flyTick(clock);
}

// ---------- picking ----------
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function screenOf(x, y, z) {
  const v = new THREE.Vector3(x, y, z).project(camera);
  const r = canvas.getBoundingClientRect();
  return { x: (v.x + 1) / 2 * r.width, y: (1 - v.y) / 2 * r.height, z: v.z };
}
// what is under the point on the screen (canvas pixels): a hiker, Isla, a thing, litter, or the ground or water
function pickAt(px, py) {
  const r = canvas.getBoundingClientRect();
  ndc.set(px / r.width * 2 - 1, -(py / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const pxPerUnit = (dist) => r.height / (2 * Math.tan(camera.fov * Math.PI / 360) * dist);
  let best = null;
  const consider = (obj, x, y, z, rad, kind) => {
    const s = screenOf(x, y, z);
    if (s.z > 1) return;
    const dist = camera.position.distanceTo(new THREE.Vector3(x, y, z));
    const rp = Math.max(16, rad * pxPerUnit(dist));
    const score = Math.hypot(s.x - px, s.y - py) / rp;
    if (score < 1 && (!best || score + dist * 0.002 < best.score)) best = { obj, kind, score: score + dist * 0.002 };
  };
  for (const h of w.hikers) consider(h, h.x, w.heightAt(h.x, h.z) + 1, h.z, 0.8, 'hiker');
  if (!w.P.hidden) consider(w.P, w.P.x, (w.P.inBoat ? 0 : w.heightAt(w.P.x, w.P.z)) + 1, w.P.z, 0.7, 'isla');
  // the creatures on the water (tapping one says how to help it)
  for (const y of w.S.young) if (y.state === 'lost' || y.state === 'startle') consider(y, y.x, 0.2, y.z, 0.7, 'creature');
  for (const f of w.S.friends) if (f.state === 'adrift') consider(f, f.rx, 0.4, f.rz, 1, 'creature');
  for (const t of w.S.tangled) if (t.state === 'tangled') consider(t, t.x, 0.4, t.z, 0.9, 'creature');
  const bestPerson = best;
  if (!bestPerson) {
    for (const o of w.things) {
      if (Math.abs(o.x - cam.x) > 45 || Math.abs(o.z - cam.z) > 45) continue;
      let rad = 0.6, hy = 0.4;
      if (o.k === 'tree') { rad = o.stump ? 0.6 : 1.2; hy = o.stump ? 0.3 : 2.2; }
      else if (o.k === 'rock') { rad = 1; hy = 0.6; }
      else if (o.k === 'wild') { rad = o.sp === 'hazel' || o.sp === 'blackberry' || o.sp === 'raspberry' ? 0.8 : 0.55; hy = o.sp === 'lily' ? 0.1 : 0.45; }
      else if (o.k === 'pickup') { rad = 0.55; hy = 0.15; }
      else if (o.k === 'tent') { rad = 1.3; hy = 0.7; }
      else if (o.k === 'mailbox') { rad = 0.6; hy = 1.0; }
      else if (o.k === 'signal') { rad = 1.6; hy = 1.0; }
      else if (o.k === 'build') {
        const cells = o.cells && o.cells.length ? o.cells.length : 1;
        rad = Math.max(0.8, Math.sqrt(cells) * 0.7); hy = 0.8;
        if (HOUSE_PARTS.includes(o.b)) { rad = Math.sqrt(cells) * 0.75; hy = 1.6; }
        if (o.b === 'boat') { rad = 1.2; hy = 0.3; }
        if (o.b === 'dock' && o.done) { const e = o.deck[o.deck.length - 1]; consider(o, e.x + 0.5, 0.4, e.z + 0.5, 1.2, 'thing'); const m = o.deck[2]; consider(o, m.x + 0.5, 0.4, m.z + 0.5, 1.2, 'thing'); continue; }
      }
      else if (o.k === 'ruin') { rad = 2; hy = 1.2; }
      const y = (o.k === 'wild' && o.sp === 'lily') || (o.k === 'build' && o.b === 'boat') ? 0 : w.heightAt(o.x, o.z);
      consider(o, o.x, y + hy, o.z, rad, 'thing');
    }
    for (const l of w.S.litter) if (l.state === 'water' && Math.abs(l.x - cam.x) < 45 && Math.abs(l.z - cam.z) < 45) consider(l, l.x, 0.1, l.z, 0.6, 'thing');
  }
  // the ground or the water under the pointer
  const targets = [layers.ground && layers.ground.getObjectByName('ground'), layers.water && layers.water.userData.water].filter(Boolean);
  const hits = ray.intersectObjects(targets, false);
  let point = null;
  if (hits.length) {
    const hp = hits[0].point;
    const cx = Math.floor(hp.x), cz = Math.floor(hp.z);
    const wet = w.inside(cx, cz) && w.ground[w.idx(cx, cz)] === 1;
    point = { x: hp.x, z: hp.z, wet, inside: w.inside(cx, cz) };
  }
  return { best, point };
}

// ---------- the tap menu ----------
const menu = $('dl-menu');
function nameOf(o) {
  if (!o) return '';
  if (o.hiker) return `${o.name}, out for a walk`;
  if (o === w.P) return 'Isla';
  if (o.litter) return LITTER[o.kind].n[0].toUpperCase() + LITTER[o.kind].n.slice(1) + ' in the water';
  if (o.k === 'ruin') return 'The old boathouse';
  if (o.k === 'tree') return o.stump ? 'A stump' : { pine: 'A pine', oak: 'An oak', birch: 'A silver birch', apple: 'An apple tree' }[o.sp];
  if (o.k === 'rock') return 'A boulder';
  if (o.k === 'wild') return WILD[o.sp].n + (o.ready ? '' : ' (picked)');
  if (o.k === 'pickup') return { stick: 'Fallen sticks', pebble: 'Stones', drift: 'Driftwood', mushroom: 'Chanterelles', flotsam: 'Washed up on the beach' }[o.sp];
  if (o.k === 'tent') return 'Your tent';
  if (o.k === 'mailbox') return 'The mailbox';
  if (o.k === 'signal') return 'The big rock (one bar of signal)';
  if (o.k === 'build') return (HOUSE_PARTS.includes(o.b) ? 'The house' : BUILDS[o.b].n) + (o.done ? '' : ' (being built)');
  return '';
}
function showMenu(px, py, title, opts) {
  menu.innerHTML = `<h3>${title}</h3>` + opts.map((q, i) => `<button role="menuitem" data-i="${i}" ${q.ok ? '' : 'aria-disabled="true"'}>${VERB_ICON[q.verb] || '•'} ${q.label}${q.ok ? '' : `<small>${q.why}</small>`}</button>`).join('');
  menu.hidden = false;
  const r = canvas.getBoundingClientRect(), mr = menu.getBoundingClientRect();
  menu.style.left = Math.max(6, Math.min(r.width - mr.width - 6, px + 8)) + 'px';
  menu.style.top = Math.max(6, Math.min(r.height - mr.height - 6, py - 10)) + 'px';
  menu.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const q = opts[+b.dataset.i];
    if (!q.ok) return;
    menu.hidden = true;
    q.run();
  };
  const first = menu.querySelector('button:not([aria-disabled])'); if (first && !hasTouch) first.focus({ preventScroll: true });
}
function closeMenu() { menu.hidden = true; }
function tap(px, py) {
  closePanelIfTransient();
  if (placing) { placeTap(px, py); return; }
  const { best, point } = pickAt(px, py);
  if (best && best.kind === 'isla') {
    const opts = [];
    if (w.P.inBoat) {
      const land = w.landing();
      opts.push({ verb: 'land', label: 'Step ashore', ok: !!land, why: 'Row right up to the bank first', run: () => ashore() });
      opts.push({ verb: 'fish', label: 'Cast a line', ok: w.boatSpeed() <= 1.2, why: 'Let her drift to a stop first', run: () => w.act('fish') });
    }
    opts.push({ verb: 'play', label: 'Sketch the view', ok: true, run: () => w.act('play') });
    opts.push({ verb: 'eat', label: 'Open the pack', ok: true, run: () => openPanel('pack') });
    if (w.P.queue.length || w.P.cur) opts.push({ verb: 'remove', label: 'Stop everything', ok: true, run: () => { w.clearQueue(); w.cancel(); } });
    return showMenu(px, py, 'Isla', opts);
  }
  if (best && best.kind === 'creature') {
    const o = best.obj;
    if (o.kind in YOUNG) toast(`${o.kind === 'duckling' ? '🐥' : '🦢'} A lost ${YOUNG[o.kind].n}. Row up gently and wait beside it: it will follow the boat home to its mother.`);
    else if (o.kind in FRIENDS) toast(`🪵 ${FRIENDS[o.kind].n[0].toUpperCase() + FRIENDS[o.kind].n.slice(1)}, adrift. Come alongside slowly and it will hop aboard.`);
    else toast(`🪢 ${TANGLED[o.kind][0].toUpperCase() + TANGLED[o.kind].slice(1)} caught in fishing line. Stop beside it and hold Untangle.`);
    return;
  }
  if (best) {
    const o = best.obj;
    const raw = w.options(o.hiker || o.litter ? o : o.id);
    const opts = raw.map((q) => ({ ...q, run: () => w.act(q.verb, q.id, q.arg) }));
    // a pickup or a ripe plant with one thing to do just gets done
    if (opts.length === 1 && opts[0].ok && (o.k === 'pickup' || o.k === 'wild')) { opts[0].run(); sfx('click'); hud(true); return; }
    if (!opts.length) return;
    return showMenu(px, py, nameOf(o), opts);
  }
  if (point && point.inside) {
    const { x, z, wet } = point;
    let opts;
    if (w.P.inBoat) {
      const land = w.landing();
      opts = [{ verb: 'fish', label: 'Cast a line', ok: w.boatSpeed() <= 1.2, why: 'Let her drift to a stop first', run: () => w.act('fish') }];
      if (land) opts.unshift({ verb: 'land', label: 'Step ashore', ok: true, run: () => ashore() });
      return showMenu(px, py, wet ? 'Out on the lake' : 'The bank', opts);
    }
    if (wet) opts = [{ verb: 'fish', label: 'Fish from the shore', ok: true, run: () => w.act('fish', null, null, { x, z }) }, { verb: 'swim', label: 'Go for a wild swim', ok: true, run: () => w.act('swim', null, null, { x, z }) }];
    else { w.act('go', null, null, { x, z }); sfx('click'); hud(true); return; }
    showMenu(px, py, 'The lake', opts);
  }
}
function ashore() {
  const r = w.ashore();
  if (!r.ok) { toast(r.why); sfx('none'); }
  hud(true);
  return r;
}

// ---------- pointer: tap, drag to turn, pinch to zoom ----------
const pointers = new Map();
let drag = null, pinch = null;
canvas.addEventListener('pointerdown', (e) => {
  canvas.focus({ preventScroll: true });
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* a synthetic pointer has nothing to capture */ }
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), dist: cam.dist, ang: Math.atan2(b.y - a.y, b.x - a.x), yaw: cam.yaw };
    drag = null;
  } else drag = { x: e.clientX, y: e.clientY, cx: e.clientX, cy: e.clientY, t0: performance.now(), yaw: cam.yaw, pitch: cam.pitch, moved: 0, button: e.button, rowing: false };
  if (e.pointerType !== 'mouse') markTouch();
});
canvas.addEventListener('pointermove', (e) => {
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    cam.dist = Math.max(8, Math.min(60, pinch.dist * pinch.d / Math.max(1, d)));
    cam.yaw = pinch.yaw - (Math.atan2(b.y - a.y, b.x - a.x) - pinch.ang);
    return;
  }
  if (drag) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.cx = e.clientX; drag.cy = e.clientY;
    if (drag.rowing) return;                   // a finger held on the water steers the boat, not the view
    drag.moved = Math.max(drag.moved, Math.hypot(dx, dy));
    if (drag.moved > 6) {
      cam.yaw = drag.yaw - dx * 0.008;
      cam.pitch = Math.max(0.28, Math.min(1.35, drag.pitch + dy * 0.005));
    }
  }
  if (placing && e.pointerType === 'mouse') moveGhost(e);
});
function endPointer(e) {
  const was = drag;
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinch = null;
  if (was && was.rowing) { w.row({}); }
  else if (was && was.moved <= 6 && pointers.size === 0 && e.type === 'pointerup') {
    const r = canvas.getBoundingClientRect();
    tap(e.clientX - r.left, e.clientY - r.top);
  }
  if (pointers.size === 0) drag = null;
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('wheel', (e) => { e.preventDefault(); cam.dist = Math.max(8, Math.min(60, cam.dist * (1 + Math.sign(e.deltaY) * 0.1))); }, { passive: false });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('pointerdown', (e) => { if (!menu.hidden && !menu.contains(e.target) && e.target !== canvas) closeMenu(); });

// ---------- keys ----------
const held = new Set();
window.addEventListener('keydown', (e) => {
  if (e.target.closest && e.target.closest('input, textarea, dialog[open]')) return;
  if (MOVE_KEYS[e.code]) { held.add(e.code); e.preventDefault(); closeMenu(); return; }
  if (e.code === 'Space' || e.code === 'KeyE') {
    e.preventDefault();
    if (w.P.cur && w.P.cur.bite) reel();
    else if (w.P.inBoat) { if (e.repeat) return; if (w.nearHelp()) helpKey = true; else if (w.landing()) ashore(); else w.act('fish'); }
    else nearest();
    return;
  }
  if (e.code === 'Escape') { if (!menu.hidden) closeMenu(); else if (placing) stopPlacing(); else if (!$('dl-panel').hidden) closePanel(); else { w.clearQueue(); w.cancel(); } return; }
  if (e.code === 'KeyB') togglePanel('build');
  if (e.code === 'KeyI' || e.code === 'Tab') { e.preventDefault(); togglePanel('pack'); }
  if (e.code === 'KeyJ') togglePanel('journal');
  if (e.code === 'KeyR' && placing) { placing.rot = (placing.rot + 1) % 2; refreshGhost(); }
  if (e.code === 'BracketLeft' || e.code === 'KeyQ') cam.yaw -= 0.3;
  if (e.code === 'BracketRight') cam.yaw += 0.3;
});
window.addEventListener('keyup', (e) => { held.delete(e.code); if (e.code === 'Space' || e.code === 'KeyE') helpKey = false; });
window.addEventListener('blur', () => { held.clear(); helpKey = false; });
// E: the first thing Isla can do with whatever is nearest her
function nearest() {
  let best = null, bd = 2.6;
  for (const o of w.things) {
    const d = Math.hypot(o.x - w.P.x, o.z - w.P.z) - (o.cells && o.cells.length > 2 ? 1.2 : 0);
    if (d < bd) { const opts = w.options(o.id).filter((q) => q.ok); if (opts.length) { bd = d; best = { o, q: opts[0] }; } }
  }
  if (best) { w.act(best.q.verb, best.q.id, best.q.arg); sfx('click'); }
  else toast('Nothing to do right here');
}
// ---------- rowing ----------
// A/← pulls the right-hand oar and brings her round to the left, D/→ the other way; W pulls
// both (with A or D held too the inside oar rests, so she turns while making way); S backs
// water. The on-screen oars hold PadLeft / PadRight / PadBack in the same set. A finger (or
// the mouse) held still on the water rows toward it, through the sim's pilot.
let helpKey = false, helpBtn = false, lastAfloat = false;
function rowTick() {
  const P = w.P;
  if (P.inBoat !== lastAfloat) {
    lastAfloat = P.inBoat; document.body.classList.toggle('afloat', P.inBoat);
    if (P.inBoat && !w.S.rowedOnce) { w.S.rowedOnce = 1; toast(hasTouchNow() ? '🚣 Hold an oar to turn that way, both to row ahead. Or hold a finger on the water.' : '🚣 A and D pull one oar and turn her, W pulls both, S backs water. Or hold the mouse on the water.'); }
  }
  if (!P.inBoat) { w.help(false); return; }
  w.help(helpKey || helpBtn);
  if (drag && !drag.rowing && pointers.size === 1 && drag.moved <= 6 && drag.button === 0 && (performance.now() - drag.t0) / 1000 > HOLD_ROW) { drag.rowing = true; closeMenu(); }
  if (drag && drag.rowing) {
    const r = canvas.getBoundingClientRect();
    const { point } = pickAt(drag.cx - r.left, drag.cy - r.top);
    if (point) { w.row(w.pilot(point.x, point.z)); return; }
  }
  const k = (c) => held.has(c);
  const fwd = k('KeyW') || k('ArrowUp'), left = k('KeyA') || k('ArrowLeft') || k('PadLeft'), right = k('KeyD') || k('ArrowRight') || k('PadRight');
  const back = k('KeyS') || k('ArrowDown') || k('PadBack');
  w.row({ L: right || (fwd && !left), R: left || (fwd && !right), back });
}
let steering = false;
function steerTick(dt) {
  if (w.P.inBoat) { steering = false; return; }
  let x = 0, y = 0;
  for (const k of held) if (MOVE_KEYS[k]) { x += MOVE_KEYS[k][0]; y += MOVE_KEYS[k][1]; }   // the oar pads are in held too
  if (!x && !y) { if (steering) { steering = false; w.steer(0, 0, dt); } return; }   // let go: she stops walking
  steering = true;
  // camera-relative: forward is away from the camera
  const fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw), rx = -fz, rz = fx;
  w.steer(fx * y + rx * x, fz * y + rz * x, dt);
}
function reel() {
  const r = w.reel();
  biting = false; $('dl-reel').hidden = true;
  return r;
}
$('dl-reel').addEventListener('click', reel);

// the on-screen oars and the boat's buttons
function markTouch() { document.body.classList.add('has-touch'); }
const hasTouchNow = () => document.body.classList.contains('has-touch');
if (hasTouch) markTouch();
for (const b of document.querySelectorAll('[data-pad]')) {
  const pad = b.dataset.pad;
  const down = (e) => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (err) { /* synthetic */ } held.add(pad); b.classList.add('held'); markTouch(); };
  const up = () => { held.delete(pad); b.classList.remove('held'); };
  b.addEventListener('pointerdown', down);
  b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
  b.addEventListener('contextmenu', (e) => e.preventDefault());
}
$('btn-ashore').addEventListener('click', () => ashore());
$('btn-cast').addEventListener('click', () => { w.act('fish'); hud(true); });
{
  const ub = $('btn-untangle');
  const down = (e) => { e.preventDefault(); try { ub.setPointerCapture(e.pointerId); } catch (err) { /* synthetic */ } helpBtn = true; ub.classList.add('held'); };
  const up = () => { helpBtn = false; ub.classList.remove('held'); };
  ub.addEventListener('pointerdown', down);
  ub.addEventListener('pointerup', up); ub.addEventListener('pointercancel', up); ub.addEventListener('lostpointercapture', up);
}

// ---------- placing a build ----------
let placing = null;
const ghostG = MD.ghost(); scene.add(ghostG);
function startPlacing(b) {
  closePanel();
  const spec = BUILDS[b];
  if (spec.at === 'plot' || spec.at === 'dock') {
    const r = w.place(b, 0, 0, 0);
    if (!r.ok) { toast(r.why); sfx('none'); } else { toast(`${spec.i} Marked out: tap it to start work`); w.act('build', r.thing.id); }
    return;
  }
  placing = { b, rot: 0, x: w.P.x + Math.sin(w.P.face) * 3, z: w.P.z + Math.cos(w.P.face) * 3 };
  $('dl-buildbar').hidden = false;
  refreshGhost();
}
function stopPlacing() { placing = null; ghostG.visible = false; $('dl-buildbar').hidden = true; }
function moveGhost(e) {
  const r = canvas.getBoundingClientRect();
  const { point } = pickAt(e.clientX - r.left, e.clientY - r.top);
  if (point) { placing.x = point.x; placing.z = point.z; refreshGhost(); }
}
function refreshGhost() {
  if (!placing) return;
  const f = w.fits(placing.b, placing.x, placing.z, placing.rot);
  placing.fit = f;
  const cells = f.cells || [];
  ghostG.visible = cells.length > 0;
  if (cells.length) {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const c of cells) { x0 = Math.min(x0, c.x); z0 = Math.min(z0, c.z); x1 = Math.max(x1, c.x + 1); z1 = Math.max(z1, c.z + 1); }
    const m = ghostG.getObjectByName('ghostBox');
    m.scale.set(x1 - x0, 1.2, z1 - z0);
    ghostG.position.set((x0 + x1) / 2, w.heightAt((x0 + x1) / 2, (z0 + z1) / 2) + 0.6, (z0 + z1) / 2);
    const lack = w.canAfford(BUILDS[placing.b].cost);
    m.material.color.set(f.ok && !lack.length ? '#5fd07a' : f.ok ? '#e0b43a' : '#e2544a');
  }
  const spec = BUILDS[placing.b], lack = w.canAfford(spec.cost);
  $('dl-build-what').innerHTML = `${spec.i} ${spec.n}` + (!f.ok ? `<small>${f.why}</small>` : lack.length ? `<small>Still need ${lack.join(', ')}</small>` : '');
  $('btn-place').disabled = !f.ok || lack.length > 0;
}
function placeTap(px, py) {
  const { point } = pickAt(px, py);
  if (!point) return;
  // on a touch screen the first tap moves the outline; a second tap on it places
  const near = Math.hypot(point.x - placing.x, point.z - placing.z) < 1.2;
  placing.x = point.x; placing.z = point.z; refreshGhost();
  if (!hasTouch || near) commitPlace();
}
function commitPlace() {
  if (!placing) return;
  const r = w.place(placing.b, placing.x, placing.z, placing.rot);
  if (!r.ok) { toast(r.why); sfx('none'); return; }
  const o = r.thing;
  stopPlacing();
  if (!o.done) { toast(`${BUILDS[o.b].i} Marked out. Isla will get to work on it.`); w.act('build', o.id); }
  hud(true);
}
$('btn-rotate').addEventListener('click', () => { if (placing) { placing.rot = (placing.rot + 1) % 2; refreshGhost(); } });
$('btn-place').addEventListener('click', commitPlace);
$('btn-unbuild').addEventListener('click', stopPlacing);

// ---------- panels ----------
const panel = $('dl-panel');
let panelK = null, panelD = null, panelTab = null;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nm = (k) => (item(k) ? item(k).n + (isFine(k) ? ' ✨' : '') : k);
const ic = (k) => (item(k) ? item(k).i : '•');
function costHtml(cost) {
  return Object.entries(cost).map(([k, n]) => {
    if (k === '$') return `<span class="${w.S.money >= n ? 'yes' : 'no'}">$${n}</span>`;
    const have = (w.S.inv[k] || 0);
    return `<span class="${have >= n ? 'yes' : 'no'}">${ITEMS[k].i}${n}</span>`;
  }).join(' ');
}
function inCost(inp) {
  return Object.entries(inp).map(([k, n]) => (k.startsWith('#') ? `${n} ${k.slice(1)}` : `${n} ${ITEMS[k].n.toLowerCase()}`)).join(', ');
}
function openPanel(k, d = null) {
  closeMenu();
  panelK = k; panelD = d;
  if (k === 'laptop' && !panelTab) panelTab = 'seeds';
  renderPanel();
  panel.hidden = false;
  for (const [b, p] of [['btn-pack', 'pack'], ['btn-build', 'build'], ['btn-journal', 'journal']]) $(b).classList.toggle('on', panelK === p);
}
function closePanel() { panel.hidden = true; panelK = null; for (const b of ['btn-pack', 'btn-build', 'btn-journal']) $(b).classList.remove('on'); }
function togglePanel(k) { if (panelK === k) closePanel(); else openPanel(k); }
// the stall, laptop, cook and craft panels belong to a place: walking away closes them
function closePanelIfTransient() { if (panelK && ['pack', 'build', 'journal'].includes(panelK)) return; if (panelK) closePanel(); }
function renderPanel() {
  if (panel.hidden && !panelK) return;
  const S = w.S;
  let h = '';
  const head = (t) => `<header><h2>${t}</h2><button class="dl-btn close" data-act="close" aria-label="Close">✕</button></header>`;
  if (panelK === 'pack') {
    const ks = Object.keys(S.inv).sort((a, b) => (item(a)?.tags[0] || '').localeCompare(item(b)?.tags[0] || '') || a.localeCompare(b));
    h += head('The pack');
    h += `<p>$${S.money} · ${Object.keys(S.tools).length ? 'Tools: ' + Object.keys(S.tools).map((t) => SHOP_BY[t].i + ' ' + SHOP_BY[t].n).join(', ') : 'A rod, a trowel, a hammer, a watering can, a swimming towel and a sketchbook'}</p>`;
    h += `<div class="dl-row"><button class="dl-btn" data-act="play">✏️ Sketch the view</button>${w.needsFor(CRAFTS.bouquet.in) ? '<button class="dl-btn" data-act="bouquet">💐 Tie a bouquet</button>' : ''}</div>`;
    h += '<h4>In the pack</h4><div class="dl-grid">' + (ks.length ? ks.map((k) => {
      const it = item(k);
      const eat = it && it.food;
      return `<button class="dl-card${isFine(k) ? ' fine' : ''}" data-act="${eat ? 'eat' : 'info'}" data-k="${esc(k)}"><span class="ic">${ic(k)}</span><span><b>${nm(k)}</b><small>${eat ? `Eat: +${it.food.hunger} food` : `worth about $${Math.round(valueOf(k))}`}</small></span><span class="n">${S.inv[k]}</span></button>`;
    }).join('') : '<p>Empty. Pick something up!</p>') + '</div>';
  } else if (panelK === 'build') {
    h += head('Build');
    h += '<p>Camp things go where you tap. The house goes on its plot, in order: frame, cabin, then rooms. The dock and the boat open up the lake.</p><div class="dl-grid">';
    for (const b of BUILD_KEYS) {
      const spec = BUILDS[b];
      const st = w.started(b) && spec.one;
      const f = w.fits(b, w.P.x, w.P.z, 0);
      const locked = spec.needs && !w.has(spec.needs);
      const why = st ? (w.has(b) ? 'Built' : 'Under way') : locked ? `After the ${BUILDS[spec.needs].n.toLowerCase()}` : '';
      h += `<button class="dl-card" data-act="build" data-k="${b}" ${why ? 'aria-disabled="true"' : ''}><span class="ic">${spec.i}</span><span><b>${spec.n}</b><small>${why || costHtml(spec.cost)}${!why && spec.hours ? ` · ${spec.hours}h work` : ''}</small></span></button>`;
    }
    h += '</div>';
  } else if (panelK === 'journal') {
    h += head('Journal');
    h += '<h4>Things to do</h4>' + GOALS.map((g) => `<div class="dl-goal ${S.goals.includes(g.k) ? 'done' : ''}">${S.goals.includes(g.k) ? '✔️' : '◻️'} ${g.n}</div>`).join('');
    h += `<h4>The lake</h4><p>${S.stats.tidied} bits of litter out of the water · ${S.stats.young} young home to their mothers · ${S.stats.friends} little animals ferried home · ${S.stats.freed} birds freed from fishing line${S.found.length ? ' · found: ' + S.found.map((k) => ({ far: 'the far shore', boathouse: 'the old boathouse', orchard: 'the wild orchard', cove: 'the cove' }[k])).join(', ') : ''}</p>`;
    h += `<h4>So far</h4><p>${S.stats.fish} fish caught · ${S.stats.cooked} things cooked · ${S.stats.crafted} made · ${S.stats.sold} sold at the stall for $${S.stats.earned} · ${S.stats.chats} chats on the path</p>`;
  } else if (panelK === 'cook') {
    const o = w.get(panelD.id);
    h += head(panelD.oven ? 'The kitchen' : 'The campfire');
    h += '<div class="dl-grid">';
    for (const [r, spec] of Object.entries(RECIPES)) {
      const why = w.VERBS.cook.can(o, r);
      if (spec.at === 'oven' && !panelD.oven && why) { h += `<button class="dl-card" aria-disabled="true"><span class="ic">${ITEMS[r].i}</span><span><b>${ITEMS[r].n}</b><small>Needs the kitchen oven</small></span></button>`; continue; }
      h += `<button class="dl-card" data-act="cook" data-k="${r}" ${why ? 'aria-disabled="true"' : ''}><span class="ic">${ITEMS[r].i}</span><span><b>${ITEMS[r].n}</b><small>${inCost(spec.in)}${ITEMS[r].food ? ` · +${ITEMS[r].food.hunger} food` : ''} · ~$${ITEMS[r].v}</small></span></button>`;
    }
    h += '</div>';
    if (w.inspired()) h += '<p>✨ Isla is Inspired: what she cooks now is fine, and sells for more.</p>';
  } else if (panelK === 'craft') {
    const o = w.get(panelD.id);
    h += head('The workbench') + '<div class="dl-grid">';
    for (const [r, spec] of Object.entries(CRAFTS)) {
      const why = w.VERBS.craft.can(o, r);
      h += `<button class="dl-card" data-act="craft" data-k="${r}" ${why ? 'aria-disabled="true"' : ''}><span class="ic">${ITEMS[r].i}</span><span><b>${ITEMS[r].n}</b><small>${inCost(spec.in)} · ~$${ITEMS[r].v}</small></span></button>`;
    }
    h += '</div>';
    if (w.inspired()) h += '<p>✨ Isla is Inspired: what she makes now is fine work.</p>';
  } else if (panelK === 'stall') {
    const st = w.stallOf();
    if (!st) { closePanel(); return; }
    h += head('The honesty stall');
    h += `<div class="dl-row"><button class="dl-btn" data-act="collect" ${st.cash || st.notes.length ? '' : 'disabled'}>💵 Empty the box ($${st.cash}${st.notes.length ? `, ${st.notes.length} ✉️` : ''})</button>` +
      `<span>Appeal ${Math.round(w.appeal(st) * 100)}%${st.sign ? ' · 🪧 sign' : ''}${st.flowers > 0 ? ' · 💐 flowers' : ''}</span></div>`;
    h += '<h4>On the stall</h4><div class="dl-grid">' + (Object.keys(st.stock).length ? Object.entries(st.stock).map(([k, n]) => `<button class="dl-card${isFine(k) ? ' fine' : ''}" data-act="unstock" data-k="${esc(k)}"><span class="ic">${ic(k)}</span><span><b>${nm(k)}</b><small>Take back</small></span><span class="n">${n}</span></button>`).join('') : '<p>Nothing yet. Hikers walk straight past an empty stall.</p>') + '</div>';
    const sellable = Object.keys(S.inv).filter((k) => !hasTag(k, 'supply') && !hasTag(k, 'seed') && k !== 'granola');
    h += '<h4>From the pack</h4><div class="dl-grid">' + (sellable.length ? sellable.map((k) => `<button class="dl-card${isFine(k) ? ' fine' : ''}" data-act="stock" data-k="${esc(k)}"><span class="ic">${ic(k)}</span><span><b>${nm(k)}</b><small>Put out (worth ~$${Math.round(valueOf(k))})</small></span><span class="n">${S.inv[k]}</span></button>`).join('') : '<p>Nothing to sell. Cooked and crafted things sell best.</p>') + '</div>';
  } else if (panelK === 'laptop') {
    h += head('The laptop');
    const tabs = [['seeds', 'Seeds'], ['supplies', 'Supplies'], ['tools', 'Tools & hens'], ['home', 'For the home']];
    h += '<div class="dl-tabs">' + tabs.map(([k, n]) => `<button class="dl-btn ${panelTab === k ? 'on' : ''}" data-act="tab" data-k="${k}">${n}</button>`).join('') +
      `<button class="dl-btn" data-act="call" ${w.VERBS.call.can(w.get(panelD.id), null) ? 'disabled' : ''}>📞 Call home</button></div>`;
    h += '<div class="dl-grid">' + SHOP.filter((s) => s.tab === panelTab).map((s) => {
      const owned = (s.tool && S.tools[s.k]) || (s.decor && S.decor[s.k]);
      const lock = s.needs && !w.has(s.needs) ? `Needs a ${BUILDS[s.needs].n.toLowerCase()}` : s.decor && !w.has('cabin') ? 'Once the cabin is up' : '';
      return `<button class="dl-card" data-act="buy" data-k="${s.k}" ${owned || lock || S.money < s.price ? 'aria-disabled="true"' : ''}><span class="ic">${s.i}</span><span><b>${s.n}</b><small>${owned ? 'Got it' : lock || `$${s.price}`}</small></span>${s.tool || s.decor || s.k === 'hen' ? '' : `<span class="n">${S.inv[s.k] || ''}</span>`}</button>`;
    }).join('') + '</div>';
    const coming = S.orders.concat(S.mail);
    h += `<p>${coming.length ? '📦 On the way: ' + coming.map((o) => SHOP_BY[o.k].i).join(' ') + (S.mail.length ? ' (some at the mailbox already)' : '') : 'Orders come to the mailbox by the path in about three hours.'}</p>`;
  }
  panel.innerHTML = h;
}
panel.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b || b.getAttribute('aria-disabled') === 'true' || b.disabled) return;
  const a = b.dataset.act, k = b.dataset.k;
  const id = panelD && panelD.id;
  if (a === 'close') return closePanel();
  if (a === 'play') { w.act('play'); closePanel(); }
  if (a === 'bouquet') { w.act('craft', null, 'bouquet'); }
  if (a === 'eat') { w.act('eat', null, k); }
  if (a === 'info') toast(`${ic(k)} ${nm(k)}: worth about $${Math.round(valueOf(k))} at the stall`);
  if (a === 'build') startPlacing(k);
  if (a === 'cook') { w.act('cook', id, k); }
  if (a === 'craft') { w.act('craft', id, k); }
  if (a === 'collect') { const st = w.stallOf(); w.collectBox(st); }
  if (a === 'stock') { const r = w.stock(k, 5); if (!r.ok) toast(r.why); }
  if (a === 'unstock') w.unstock(k);
  if (a === 'tab') panelTab = k;
  if (a === 'buy') { const r = w.buy(k); if (!r.ok) { toast(r.why); sfx('none'); } else toast(`${SHOP_BY[k].i} Ordered. It will be at the mailbox in a few hours.`); }
  if (a === 'call') { w.act('call', id); closePanel(); }
  sfx('click');
  renderPanel(); hud(true);
});
$('btn-pack').addEventListener('click', () => togglePanel('pack'));
$('btn-build').addEventListener('click', () => togglePanel('build'));
$('btn-journal').addEventListener('click', () => togglePanel('journal'));

// ---------- the HUD ----------
const needsEl = $('dl-needs');
needsEl.innerHTML = NEEDS.map((n) => `<div class="dl-need" id="need-${n}" title="${NEED_INFO[n].n}"><span class="ic">${NEED_INFO[n].i}</span><span><span class="lab"><span>${NEED_INFO[n].n}</span></span><span class="meter"><i></i></span></span></div>`).join('');
let hudT = 0, lastQueue = '';
function hud(force = false) {
  const S = w.S, P = w.P;
  const h = w.hour();
  $('dl-clock').textContent = `Day ${w.day()} · ${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}${S.sleeping ? ' 💤' : ''}`;
  $('dl-money').textContent = `$${S.money}`;
  for (const n of NEEDS) {
    const v = S.needs[n], el = $('need-' + n);
    el.querySelector('i').style.width = v.toFixed(0) + '%';
    el.classList.toggle('low', v < 20); el.classList.toggle('mid', v >= 20 && v < 45);
  }
  const m = w.mood(), word = w.moodWord();
  const face = m >= 72 ? '😄' : m >= 50 ? '🙂' : m >= 30 ? '😐' : '😣';
  const ml = S.ml.slice().sort((a, b) => Math.abs(MOODLETS[b.k].v) - Math.abs(MOODLETS[a.k].v)).slice(0, 5);
  $('dl-mood').innerHTML = `<span class="wx" title="${S.weather}">${WEATHER[S.weather]}</span><span class="face">${face}</span> <b>${word}</b>` +
    (ml.length ? '<ul>' + ml.map((q) => `<li><span>${MOODLETS[q.k].n}</span><span class="${MOODLETS[q.k].v > 0 ? 'pos' : 'neg'}">${MOODLETS[q.k].v > 0 ? '+' : ''}${MOODLETS[q.k].v}</span></li>`).join('') + '</ul>' : '');
  // the queue
  const items = [];
  if (P.cur) items.push({ cur: true, verb: P.cur.verb, label: labelOf(P.cur), t: P.cur.phase === 'do' && Number.isFinite(P.cur.dur) && P.cur.dur > 0 ? P.cur.t / P.cur.dur : null });
  for (const j of P.queue) items.push({ verb: j.verb, label: labelOf(j) });
  const qs = JSON.stringify(items.map((i) => [i.verb, i.label, i.t != null ? Math.round(i.t * 20) : -1]));
  if (qs !== lastQueue || force) {
    lastQueue = qs;
    $('dl-queue').innerHTML = items.map((i, k) => `<li class="${i.cur ? 'now' : ''}" data-q="${i.cur ? -1 : k - (P.cur ? 1 : 0)}" title="Tap to drop this">${VERB_ICON[i.verb] || '•'} ${esc(i.label)}${i.t != null ? `<span class="bar"><i style="width:${Math.round(i.t * 100)}%"></i></span>` : ''}<span class="x">✕</span></li>`).join('');
  }
  $('dl-reel').hidden = !(P.cur && P.cur.bite);
  // the boat's bar: what is in the hold and following, and what she can do from here
  $('rw-boatbar').hidden = !P.inBoat;
  if (P.inBoat) {
    const aboard = S.friends.filter((f) => f.state === 'aboard').map((f) => ({ hedgehog: '🦔', mouse: '🐭', rabbit: '🐇' }[f.kind]));
    const following = S.chain.length;
    $('rw-hold').textContent = `🗑️ ${w.holdWeight()}/${HOLD_CAP}` + (following ? ` · ${following} following` : '') + (aboard.length ? ` · ${aboard.join('')} aboard` : '');
    $('btn-ashore').disabled = !w.landing();
    const fishing = P.cur && (P.cur.verb === 'fish');
    $('btn-cast').disabled = fishing || w.boatSpeed() > 1.2;
    const bird = w.nearHelp();
    $('btn-untangle').hidden = !bird;
    if (bird) $('btn-untangle').innerHTML = `🪢 Hold${hasTouchNow() ? '' : ' E'} to untangle the ${bird.kind}`;
  }
  if (panelK && ['pack', 'stall', 'journal'].includes(panelK) && force) renderPanel();
}
function labelOf(j) {
  const V = w.VERBS[j.verb];
  if (!V) return j.verb;
  const o = j.id == null ? null : j.hiker ? w.hikers.find((h) => h.id === j.id) : w.get(j.id);
  if (j.passOut) return 'Fast asleep';
  try { return typeof V.label === 'function' ? V.label(o, j.arg) : V.label; } catch (e) { return j.verb; }
}
$('dl-queue').addEventListener('click', (e) => {
  const li = e.target.closest('li'); if (!li) return;
  const q = +li.dataset.q;
  if (q < 0) w.cancel(); else w.cancel(q);
  sfx('remove'); hud(true);
});
$('dl-mood').addEventListener('click', () => $('dl-mood').classList.toggle('open'));

// ---------- toasts ----------
function toast(text) {
  const box = $('dl-toasts');
  const el = document.createElement('div');
  el.className = 'dl-toast'; el.textContent = text;
  box.appendChild(el);
  while (box.children.length > 4) box.firstChild.remove();
  setTimeout(() => el.classList.add('out'), 3400);
  setTimeout(() => el.remove(), 4100);
}

// ---------- topbar ----------
let speedI = Math.min(SPEEDS.length - 1, SPEED_PREF.get() | 0);
function setSpeed(i) { speedI = i; w.S.speed = SPEEDS[i]; $('btn-speed').innerHTML = `${SPEEDS[i]}&times;`; SPEED_PREF.set(i); }
$('btn-speed').addEventListener('click', () => setSpeed((speedI + 1) % SPEEDS.length));
function soundUi() { $('btn-sound').setAttribute('aria-pressed', String(audio.on)); $('sound-state').textContent = audio.on ? 'on' : 'off'; }
$('btn-sound').addEventListener('click', () => { audio.toggle(); soundUi(); });
$('btn-help').addEventListener('click', () => $('dl-help').showModal());
$('btn-new').addEventListener('click', () => {
  if (!confirm('Leave this lake and start again somewhere new? Isla keeps nothing.')) return;
  const s = newSeed(); writeSeed(s);
  start(s, true);
});

// ---------- saving ----------
function save() { wantSave = false; SAVE.save(w.serialize()); }
setInterval(() => save(), 20000);
window.addEventListener('pagehide', save);
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

function start(seed, fresh = false) {
  const old = fresh ? null : SAVE.load();
  if (old && (!readSeed() || old.S.seed === seed) && w.restore(old)) { /* carried on */ }
  else { w.newGame(seed); writeSeed(seed); if (!fresh && !old) setTimeout(() => $('dl-help').showModal(), 400); }
  w.S.speed = SPEEDS[speedI];
  closePanel(); stopPlacing(); closeMenu();
  for (const [id, m] of hikerMeshes) { scene.remove(m); hikerMeshes.delete(id); }
  rebuild(true);
  placeCamera(true);
  save();
}

// ---------- the loop ----------
let last = performance.now();
const loop = fixedLoop({
  hz: 30,
  step(dt) {
    steerTick(dt);
    rowTick();
    w.step(dt);
  },
  render() {
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
    frame(dt);
  },
});
function frame(dt = 1 / 60) {
  if (dirty.world) rebuild();
  if (wantSave) save();
  animate(dt);
  placeCamera();
  light();
  hudT -= dt;
  if (hudT <= 0) { hudT = 0.2; hud(); }
  renderer.render(scene, camera);
}

// ---------- go ----------
resize();
setSpeed(speedI);
soundUi();
const urlSeed = readSeed();
const saved = SAVE.load();
start(urlSeed != null ? urlSeed : saved ? saved.S.seed : newSeed());
loop.start();

expose('__reed', {
  w, scene, camera, layers, cam, loop, lakeMeshes,
  get drag() { return drag; },
  get hikers() { return hikerMeshes; },
  get placing() { return placing; },
  frame: (dt) => frame(dt),
  // run the world on n game hours, in big steps, then draw
  fast(hours) { const steps = Math.ceil(hours * 24 / 0.25); for (let i = 0; i < steps; i++) { if (w.P.cur && w.P.cur.bite) w.reel(); w.step(0.25); } frame(); },
  pickAt, tap, openPanel, closePanel, startPlacing, commitPlace, rebuild, ashore, screenOf,
  text: () => w.text(),
});
