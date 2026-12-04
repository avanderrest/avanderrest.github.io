/* Letters to Ashfield: the screen. The village in three.js, Wren and the follow camera, the
   viewfinder (Wren's own camera, through Wren's eyes), the prompt for whatever is nearest, the
   speech bubbles, the bag, the notebook and the album, the two puzzles (the clock's gears, the
   mill's dials), the bell and the ending, sound, saving and the debug handle.

   Walk with WASD or the arrows (Shift runs), or tap the ground; tap a door or a person to
   walk there. E does the first thing on the prompt. C lifts the camera. Drag turns the
   view, the wheel or a pinch zooms. */

import * as THREE from 'three';
import { createAshfield, EYE, FOV, REACH } from './sim.js';
import {
  PLACES, placeBy, doorStep, PEOPLE, SUBJECTS, SIGHTS, CASES, EDITH, SYMBOLS, SYMBOL_ICON, CLOCK, BELL, ISLAND,
  HERON_SPOTS,
} from './content.js';
import * as MD from './models.js';
import { store } from '../lib/save.js';
import { createAudio } from '../lib/audio.js';
import { expose } from '../lib/debug.js';
import { fixedLoop } from '../lib/loop.js';

// ---------- constants ----------
const SAVE = store('letters-to-ashfield-save-v5');
const PICS = store('letters-to-ashfield-photos-v1');
const SEEN = store('letters-to-ashfield-seen-v1');
const MOVE_KEYS = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const ZOOM_MIN = 16;                      // the narrowest lens, in vertical degrees (about 3x)
const SHOT_W = 360, SHOT_H = 240;         // the size a photograph is kept at
const VOICE = { ottery: 1.0, crumb: 1.15, gale: 0.7, ada: 1.25, tom: 0.75, pell: 0.95, hobb: 1.2, lark: 1.3, quill: 0.85, patterson: 0.7, bill: 0.8, bramley: 1.1, dunn: 0.8 };
const hasTouch = typeof matchMedia !== 'undefined' && matchMedia('(any-pointer: coarse)').matches;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- the sim ----------
const audio = createAudio('letters-to-ashfield-sound');
let wantSave = false;
const w = createAshfield({
  on(e, d) {
    if (e === 'say') bubble(d.who, d.text, d.kind);
    else if (e === 'toast') toast(d);
    else if (e === 'sfx') sfx(d);
    else if (e === 'react') react(d.who, d.kind);
    else if (e === 'case') caseNews(d);
    else if (e === 'chime') { sfx('chime'); clockRunning = true; }
    else if (e === 'unlock') { sfx('unlock'); }
    else if (e === 'ring') ringBell(d.first);
    else if (e === 'finale') setTimeout(ending, 3800);
    else if (e === 'bag') hud();
    else if (e === 'save') wantSave = true;
  },
});

// ---------- sound ----------
function sfx(name) {
  const A = audio;
  const t = {
    letter: () => { A.noise({ dur: 0.08, vol: 0.06, filter: 'highpass', freq: 2500 }); A.tone({ freq: 300, to: 180, dur: 0.12, type: 'square', vol: 0.03, delay: 0.1 }); A.tone({ freq: 220, dur: 0.06, type: 'square', vol: 0.025, delay: 0.24 }); },
    parcel: () => { [523, 659, 784, 1046].forEach((f, i) => A.tone({ freq: f, dur: 0.16, type: 'triangle', vol: 0.05, delay: 0.1 + i * 0.08 })); },
    wrong: () => { A.tone({ freq: 330, to: 290, dur: 0.18, type: 'sine', vol: 0.04 }); A.tone({ freq: 262, dur: 0.2, type: 'sine', vol: 0.04, delay: 0.16 }); },
    shutter: () => { A.noise({ dur: 0.04, vol: 0.12, filter: 'highpass', freq: 3000 }); A.noise({ dur: 0.05, vol: 0.09, filter: 'bandpass', freq: 1800, delay: 0.07 }); },
    bag: () => { A.noise({ dur: 0.25, vol: 0.05, filter: 'bandpass', freq: 1200, q: 0.8 }); },
    pickup: () => { A.tone({ freq: 520, to: 880, dur: 0.14, type: 'triangle', vol: 0.05 }); },
    talk: () => {},
    edith: () => { [392, 494, 587, 740, 988].forEach((f, i) => A.tone({ freq: f, dur: 0.5, type: 'sine', vol: 0.035, delay: i * 0.11 })); },
    chime: () => { [659, 523, 587, 392, 392, 587, 659, 523].forEach((f, i) => A.tone({ freq: f, dur: 1.1, type: 'sine', vol: 0.05, delay: i * 0.55 + (i > 3 ? 0.5 : 0) })); },
    unlock: () => { A.noise({ dur: 0.06, vol: 0.1, filter: 'bandpass', freq: 2200, q: 3 }); A.noise({ dur: 0.12, vol: 0.08, filter: 'lowpass', freq: 500, delay: 0.25 }); [392, 523, 659].forEach((f, i) => A.tone({ freq: f, dur: 0.3, type: 'triangle', vol: 0.04, delay: 0.45 + i * 0.12 })); },
    dial: () => A.tone({ freq: 1500, dur: 0.03, type: 'square', vol: 0.025 }),
    gear: () => { A.noise({ dur: 0.05, vol: 0.06, filter: 'bandpass', freq: 900, q: 4 }); },
    open: () => A.tone({ freq: 700, to: 900, dur: 0.06, type: 'sine', vol: 0.03 }),
    knock: () => { for (let i = 0; i < 3; i++) A.noise({ dur: 0.07, vol: 0.12, filter: 'lowpass', freq: 380, delay: i * 0.16 }); },
    step: () => A.noise({ dur: 0.05, vol: 0.012, filter: 'lowpass', freq: 500 }),
    quack: () => { for (let i = 0; i < 2; i++) A.tone({ freq: 380, to: 300, dur: 0.09, type: 'sawtooth', vol: 0.02, delay: i * 0.14 }); },
    meow: () => A.tone({ freq: 700, to: 500, dur: 0.35, type: 'triangle', vol: 0.03 }),
    woof: () => { A.tone({ freq: 420, to: 260, dur: 0.1, type: 'sawtooth', vol: 0.03 }); A.tone({ freq: 440, to: 260, dur: 0.1, type: 'sawtooth', vol: 0.03, delay: 0.16 }); },
  }[name];
  if (t) t();
}
function babble(who, n = 5) {
  const k = VOICE[who] || 1;
  for (let i = 0; i < n; i++) audio.tone({ freq: (240 + Math.random() * 160) * k, dur: 0.06, type: 'triangle', vol: 0.03, delay: i * 0.085 });
}
function bellSound() {
  const A = audio;
  for (let r = 0; r < 3; r++) for (const [f, v] of [[196, 0.07], [392, 0.04], [466, 0.025], [587, 0.02], [784, 0.012]]) A.tone({ freq: f, dur: 3.2, type: 'sine', vol: v, delay: r * 1.3, attack: 0.005 });
}
function birdsong() {
  const base = 2200 + Math.random() * 1400;
  const n = 2 + Math.floor(Math.random() * 4);
  for (let i = 0; i < n; i++) audio.tone({ freq: base + Math.random() * 600, to: base * (0.8 + Math.random() * 0.5), dur: 0.07 + Math.random() * 0.06, type: 'sine', vol: 0.012, delay: i * 0.11 });
}

// ---------- three.js ----------
const canvas = $('screen');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
} catch (err) { $('oops').hidden = false; throw err; }
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.background = new THREE.Color(MD.PAL.sky);
scene.fog = new THREE.Fog(MD.PAL.fog, 70, 190);
const camera = new THREE.PerspectiveCamera(42, 1, 0.2, 600);
const hemi = new THREE.HemisphereLight('#fff4e0', '#7a8a5a', 1.15);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#ffe8c4', 2.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
const SH = 34;
Object.assign(sun.shadow.camera, { left: -SH, right: SH, top: SH, bottom: -SH, near: 1, far: 200 });
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04;
scene.add(sun); scene.add(sun.target);

const village = MD.buildVillage();
scene.add(village);
const millDoor = village.getObjectByName('millDoor');
const clockFace = MD.clockFace(); scene.add(clockFace);
const wheel = MD.millWheel(); scene.add(wheel);
const prints = MD.pawprints(); scene.add(prints);
const bellG = MD.bellFrame(); bellG.position.set(BELL.x, 0, BELL.z); scene.add(bellG);
const buntingG = MD.bunting(); scene.add(buntingG);
const clouds = Array.from({ length: 9 }, (_, i) => { const c = MD.cloud(i); c.position.set(-60 + i * 30, 38 + (i % 3) * 6, -30 + (i * 37) % 150); scene.add(c); return c; });
const ringMark = MD.marker(); scene.add(ringMark);

// Wren and the village people
const wrenM = MD.wren(); scene.add(wrenM);
const folk = {};
for (const [id, p] of Object.entries(PEOPLE)) { const m = MD.person(p.look); m.userData.pick = { type: 'person', id }; scene.add(m); folk[id] = m; }
const catM = MD.cat(); scene.add(catM);
const pupM = MD.puppy(); scene.add(pupM);
const heronM = MD.heron(); scene.add(heronM);
const duckMs = [0, 1, 2].map((i) => { const m = MD.duck(i); scene.add(m); return m; });
const sheepMs = Array.from({ length: 6 }, () => { const m = MD.sheep(); scene.add(m); return m; });
const gnomeM = MD.gnome(); gnomeM.userData.pick = { type: 'thing', id: 'gnome' }; scene.add(gnomeM);
bellG.userData.pick = { type: 'thing', id: 'bell' };
for (const [, m] of Object.entries(folk)) m.traverse((o) => { o.userData.pickRoot = m; });
gnomeM.traverse((o) => { o.userData.pickRoot = gnomeM; });
bellG.traverse((o) => { o.userData.pickRoot = bellG; });
const pickables = [...Object.values(folk), gnomeM, bellG];

// ---------- the follow camera, and the lens ----------
const cam = { yaw: Math.PI, pitch: 0.62, dist: 17, x: w.P.x, z: w.P.z, eff: 17 };
// the roofs, as boxes, so the camera can come in closer rather than look through a house
const ROOFS = PLACES.map((p) => { const [x0, z0, x1, z1] = p.rect; return { x0: x0 - 0.5, z0: z0 - 0.5, x1: x1 + 0.5, z1: z1 + 0.5, top: p.h + Math.min(x1 - x0, z1 - z0) * 0.6 }; });
function clearDist(tx, ty, tz, dx, dy, dz, want) {
  for (let s = 1.2; s < want; s += 0.4) {
    const x = tx + dx * s, y = ty + dy * s, z = tz + dz * s;
    for (const r of ROOFS) if (y < r.top && x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) return Math.max(3.5, s - 0.8);
  }
  return want;
}
const lens = { on: false, yaw: 0, pitch: 0, zoom: FOV, hold: 0 };
function frameRect() {
  // the photograph is the biggest 3:2 box in the middle of the screen
  const cw = canvas.clientWidth, ch = canvas.clientHeight;
  let fw = cw, fh = cw / 1.5;
  if (fh > ch) { fh = ch; fw = ch * 1.5; }
  return { x: (cw - fw) / 2, y: (ch - fh) / 2, w: fw, h: fh, cw, ch };
}
// point the scene's camera through Wren's lens: `fov` is the photograph's own height
function aimLens(x, z, yaw, pitch, fov) {
  const f = frameRect();
  camera.fov = 2 * Math.atan(Math.tan(fov * Math.PI / 360) * f.ch / f.h) * 180 / Math.PI;
  camera.updateProjectionMatrix();
  camera.position.set(x, EYE, z);
  camera.lookAt(x - Math.sin(yaw) * Math.cos(pitch), EYE + Math.sin(pitch), z - Math.cos(yaw) * Math.cos(pitch));
}
function placeCamera(snap = false) {
  if (lens.on) { aimLens(w.P.x, w.P.z, lens.yaw, lens.pitch, lens.zoom); return; }
  if (camera.fov !== 42) { camera.fov = 42; camera.updateProjectionMatrix(); }
  const k = snap ? 1 : 0.14;
  cam.x += (w.P.x - cam.x) * k; cam.z += (w.P.z - cam.z) * k;
  const dx = Math.sin(cam.yaw) * Math.cos(cam.pitch), dy = Math.sin(cam.pitch), dz = Math.cos(cam.yaw) * Math.cos(cam.pitch);
  const want = clearDist(cam.x, 1.2, cam.z, dx, dy, dz, cam.dist);
  cam.eff += (want - cam.eff) * (snap || want < cam.eff ? 0.35 : 0.06);
  if (snap) cam.eff = want;
  camera.position.set(cam.x + dx * cam.eff, 1.2 + dy * cam.eff, cam.z + dz * cam.eff);
  camera.lookAt(cam.x, 1.2, cam.z);
}
const lensPose = () => ({ x: w.P.x, z: w.P.z, yaw: lens.yaw, pitch: lens.pitch, fov: lens.zoom, aspect: 1.5 });
function resize() {
  const r = canvas.parentElement.getBoundingClientRect();
  renderer.setSize(r.width, r.height, false);
  camera.aspect = r.width / Math.max(1, r.height);
  camera.updateProjectionMatrix();
  layoutLens();
}
window.addEventListener('resize', resize);

// ---------- animating the people ----------
let clock = 0;
function animPerson(m, pose, t, speed = 1) {
  const u = m.userData;
  const sw = Math.sin(t * 9 * speed);
  u.body.position.y = 0; u.body.rotation.set(0, 0, 0);
  for (const k of Object.keys(u.props)) u.props[k].visible = false;
  const [lL, lR] = u.legs, [aL, aR] = u.arms;
  lL.rotation.set(0, 0, 0); lR.rotation.set(0, 0, 0); aL.rotation.set(0, 0, 0); aR.rotation.set(0, 0, 0);
  u.head.rotation.set(0, 0, 0);
  switch (pose) {
    case 'walk': case 'run': {
      const k = pose === 'run' ? 0.8 : 0.55;
      lL.rotation.x = sw * k; lR.rotation.x = -sw * k; aL.rotation.x = -sw * k * 0.8; aR.rotation.x = sw * k * 0.8;
      u.body.position.y = Math.abs(Math.cos(t * 9 * speed)) * (pose === 'run' ? 0.09 : 0.05);
      if (pose === 'run') u.body.rotation.x = 0.12;
      break;
    }
    case 'happy':
      u.props.parcel.visible = true; aL.rotation.x = aR.rotation.x = -2.9; aL.rotation.z = 0.25; aR.rotation.z = -0.25;
      u.body.position.y = Math.abs(Math.sin(t * 7)) * 0.16; u.head.rotation.x = -0.25;
      break;
    case 'letter': u.props.letter.visible = true; aR.rotation.x = -0.9; u.head.rotation.x = 0.35; break;
    case 'post': u.props.letter.visible = true; aR.rotation.x = -1.4 + Math.sin(t * 10) * 0.1; break;
    case 'wave': aR.rotation.x = -2.6; aR.rotation.z = -0.3 + Math.sin(t * 10) * 0.35; u.head.rotation.z = 0.12; break;
    case 'talk': aR.rotation.x = -0.6 + Math.sin(t * 4) * 0.3; aR.rotation.z = -0.25; u.head.rotation.x = Math.sin(t * 6) * 0.06; break;
    case 'sit':
      u.body.position.y = -0.36; lL.rotation.x = lR.rotation.x = -1.45; aL.rotation.x = aR.rotation.x = -0.5;
      u.head.rotation.y = Math.sin(t * 0.5) * 0.3;
      break;
    case 'sit-knit': case 'sit-read':
      animPerson(m, pose.slice(4), t);
      u.body.position.y = -0.36; lL.rotation.x = lR.rotation.x = -1.45;
      break;
    case 'sweep': u.props.broom.visible = true; aR.rotation.x = -0.5 + Math.sin(t * 4) * 0.35; aL.rotation.x = -0.6 + Math.sin(t * 4) * 0.35; u.body.rotation.y = Math.sin(t * 4) * 0.25; break;
    case 'garden': u.props.trowel.visible = true; u.body.position.y = -0.28; lL.rotation.x = -0.9; lR.rotation.x = -0.4; u.body.rotation.x = 0.4; aR.rotation.x = -1.0 + Math.sin(t * 5) * 0.35; aL.rotation.x = -0.7; break;
    case 'fish': u.props.rod.visible = true; aR.rotation.x = -0.9 + Math.sin(t * 1.1) * 0.06; aL.rotation.x = -0.7; u.head.rotation.x = 0.15; break;
    case 'read': u.props.book.visible = true; aL.rotation.x = aR.rotation.x = -0.9; aL.rotation.z = 0.3; aR.rotation.z = -0.3; u.head.rotation.x = 0.35 + Math.sin(t * 0.3) * 0.05; break;
    case 'knit': u.props.knit.visible = true; aL.rotation.x = aR.rotation.x = -0.85; aL.rotation.z = 0.35 + Math.sin(t * 8) * 0.08; aR.rotation.z = -0.35 - Math.sin(t * 8 + 1) * 0.08; u.head.rotation.x = 0.3; break;
    case 'feed': u.props.seed.visible = true; aR.rotation.x = -1.2 + Math.max(0, Math.sin(t * 3)) * 0.8; aL.rotation.x = -0.5; break;
    case 'hammer': u.props.hammer.visible = true; aR.rotation.x = -1.7 + Math.abs(Math.sin(t * 5)) * 1.2; aL.rotation.x = -0.6; u.head.rotation.x = 0.3; break;
    case 'bees': aR.rotation.x = -1.3 + Math.sin(t * 1.5) * 0.3; aL.rotation.x = -1.1 + Math.sin(t * 1.3) * 0.3; u.head.rotation.x = 0.25; break;
    case 'post': u.props.letter.visible = true; aR.rotation.x = -1.2 + Math.sin(t * 3) * 0.15; break;
    case 'look': aL.rotation.z = 0.1; aR.rotation.x = -2.6; aR.rotation.z = 0.5; u.head.rotation.y = Math.sin(t * 0.5) * 0.4; break;
    case 'cheer': aL.rotation.x = aR.rotation.x = -2.8 + Math.sin(t * 6) * 0.2; u.body.position.y = Math.abs(Math.sin(t * 5)) * 0.12; break;
    case 'carry': u.props.gnome.visible = true; aL.rotation.x = aR.rotation.x = -1.1; lL.rotation.x = sw * 0.4 * speed; lR.rotation.x = -sw * 0.4 * speed; break;
    default:
      aL.rotation.z = 0.06; aR.rotation.z = -0.06; u.head.rotation.y = Math.sin(t * 0.4 + m.id) * 0.3;
      u.body.position.y = Math.sin(t * 2 + m.id) * 0.01;
  }
}
const reacting = {};      // who -> { kind, until }
const talking = {};       // who -> until
function react(who, kind) { reacting[who] = { kind, until: clock + 3.2 }; hearts(who); }
let postAnim = 0, wrenStep = 0, lastBird = 0, lastSave = 0;

function animate(dt) {
  clock += dt;
  const P = w.P;
  // Wren
  wrenM.position.set(P.x, 0, P.z);
  wrenM.rotation.y = lerpAngle(wrenM.rotation.y, P.face, 0.3);
  wrenM.visible = !lens.on;
  if (postAnim > 0) { postAnim -= dt; animPerson(wrenM, 'post', clock); }
  else if (w.S.carry === 'gnome') animPerson(wrenM, 'carry', clock, P.moving ? 1 : 0);
  else animPerson(wrenM, P.moving ? (P.run ? 'run' : 'walk') : 'stand', clock, P.run ? 1.3 : 1);
  if (P.moving) { wrenStep += dt * (P.run ? 3.4 : 2.4); if (wrenStep > 1) { wrenStep = 0; sfx('step'); } }
  // the people, about their day
  for (const [id, m] of Object.entries(folk)) {
    const p = w.people[id];
    const what = w.doing(id);
    m.visible = what !== 'inside';
    if (!m.visible) continue;
    m.position.set(p.x, 0, p.z);
    const r = reacting[id];
    const nearWren = Math.hypot(p.x - P.x, p.z - P.z) < 4.5;
    const busy = !['stand', 'walk'].includes(what);
    let face = p.walking ? p.face : (nearWren && (!busy || talking[id] > clock || (r && r.until > clock))) ? Math.atan2(P.x - p.x, P.z - p.z) : p.face;
    // chatting: turn to whoever else is close
    if (what === 'chat' || (what === 'stand' && !nearWren)) {
      for (const [k, q] of Object.entries(w.people)) if (k !== id && !q.inside && Math.hypot(q.x - p.x, q.z - p.z) < 3) { face = Math.atan2(q.x - p.x, q.z - p.z); break; }
    }
    m.rotation.y = lerpAngle(m.rotation.y, face, 0.12);
    const sit = p.slot && p.slot.sit && what !== 'walk';
    if (r && r.until > clock) animPerson(m, r.kind === 'parcel' ? 'happy' : 'letter', clock);
    else if (talking[id] > clock && !sit) animPerson(m, 'talk', clock);
    else if (what === 'walk') animPerson(m, 'walk', clock, 0.7);
    else if (sit) animPerson(m, what === 'knit' || what === 'read' ? 'sit-' + what : 'sit', clock);
    else if (what === 'stand') animPerson(m, nearWren && Math.sin(clock * 0.7 + m.id) > 0.92 ? 'wave' : (Object.entries(w.people).some(([k, q]) => k !== id && !q.inside && !q.walking && Math.hypot(q.x - p.x, q.z - p.z) < 2.6) ? 'talk' : 'stand'), clock);
    else animPerson(m, what, clock);
  }
  // Marmalade
  const c = w.cat();
  catM.position.set(c.x, 0, c.z);
  if (!c.sit) catM.rotation.y = lerpAngle(catM.rotation.y, c.a, 0.2);
  const cu = catM.userData;
  cu.legs.forEach((l, i) => { l.rotation.x = c.sit ? 0 : Math.sin(clock * 12 + i * Math.PI) * 0.5; });
  cu.body.position.y = 0; cu.body.rotation.x = c.sit ? -0.35 : 0;
  cu.tail.rotation.z = Math.sin(clock * 2.5) * 0.4;
  cu.head.rotation.y = c.sit ? Math.sin(clock * 0.6) * 0.5 : 0;
  // Biscuit
  const b = w.biscuit();
  pupM.position.set(b.x, 0, b.z);
  pupM.userData.bun.visible = b.bun;
  pupM.userData.tail.rotation.z = Math.sin(clock * 16) * 0.6;
  pupM.userData.head.rotation.z = b.bun ? Math.sin(clock * 3) * 0.15 : Math.sin(clock * 1.3) * 0.1;
  pupM.rotation.y = lerpAngle(pupM.rotation.y, Math.atan2(P.x - b.x, P.z - b.z), 0.05);
  pupM.position.y = Math.abs(Math.sin(clock * 4)) * 0.05;
  // the pond's birds, the field's sheep
  const h = w.heron();
  heronM.position.x += (h.x - heronM.position.x) * Math.min(1, dt * 0.8);
  heronM.position.z += (h.z - heronM.position.z) * Math.min(1, dt * 0.8);
  heronM.rotation.y = Math.atan2(48 - h.x, 45 - h.z);
  heronM.userData.neck.rotation.x = Math.sin(clock * 0.5) > 0.85 ? 0.6 : 0;
  w.ducks().forEach((d, i) => { duckMs[i].position.set(d.x, Math.sin(clock * 2 + i) * 0.02, d.z); duckMs[i].rotation.y = d.a; });
  w.sheep().forEach((s, i) => { sheepMs[i].position.set(s.x, 0, s.z); sheepMs[i].rotation.y = s.a; sheepMs[i].children[6].position.y = 0.75 + (Math.sin(clock * 0.8 + i) > 0.6 ? -0.25 : 0); });
  // Gregory
  const g = w.gnome();
  gnomeM.visible = !g.carried;
  gnomeM.position.set(g.x, g.home ? 0 : 0.1, g.z);
  gnomeM.rotation.y = g.home ? 0.3 : -0.6;
  // the clock, the wheel, the bell, the trail, the bunting
  const hrs = clockRunning ? (4 + 10 / 60 + clock / 60) : 4 + 10 / 60;
  clockFace.userData.hour.rotation.z = -(hrs / 12) * Math.PI * 2;
  clockFace.userData.minute.rotation.z = -((hrs % 1)) * Math.PI * 2;
  wheel.userData.spin.rotation.x -= dt * 0.6;
  if (millDoor) { const open = w.flag('solved:lock'); millDoor.rotation.y += ((open ? -1.6 : 0) - millDoor.rotation.y) * 0.08; millDoor.position.x = open ? -0.5 : 0; }
  bellG.visible = w.flag('bell-up');
  bellG.userData.swing.rotation.z = bellSwing * Math.sin(clock * 3.2);
  bellSwing *= Math.pow(0.4, dt);
  buntingG.visible = w.flag('rang');
  prints.visible = !!w.S.cases.paws && !w.flag('paws:done');
  for (const cl of clouds) { cl.position.x += dt * 0.6; if (cl.position.x > 180) cl.position.x = -80; }
  // the ring under whatever Wren would use
  const it = w.nearest();
  ringMark.visible = !!it && !lens.on;
  if (it) { ringMark.position.x = it.x; ringMark.position.z = it.z; const s = 1 + Math.sin(clock * 4) * 0.06; ringMark.scale.set(s, s, s); }
  dayLight();
  // the sun follows Wren so the shadows stay crisp nearby
  sun.position.set(cam.x + 30, 50, cam.z + 18); sun.target.position.set(cam.x, 0, cam.z);
  // life
  if (clock - lastBird > 3 + Math.random() * 5) { lastBird = clock; if (!lens.on || Math.random() < 0.5) birdsong(); }
  if (Math.random() < dt * 0.05 && Math.hypot(P.x - 48, P.z - 45) < 14) sfx('quack');
  if (Math.random() < dt * 0.04 && Math.hypot(P.x - b.x, P.z - b.z) < 10) sfx('woof');
  if (Math.random() < dt * 0.03 && Math.hypot(P.x - c.x, P.z - c.z) < 7) sfx('meow');
}
function lerpAngle(a, b, k) { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * k; }
let clockRunning = false, bellSwing = 0;
// the village's day, in the light and a word in the topbar: no clock, just where the sun is
const DAY_KEYS = [  // [fraction, sky, hemi sky, sun colour, sun strength, lamp glow]
  [0.0, '#e9c9b0', '#ffe0c8', '#ffb98a', 1.4, 1.2], [0.12, '#cfe4ef', '#fff4e0', '#ffe8c4', 2.2, 0.2],
  [0.6, '#cfe4ef', '#fff4e0', '#ffe8c4', 2.2, 0.2], [0.78, '#f2d4ae', '#ffe6c4', '#ffc98a', 1.9, 0.4],
  [0.9, '#d8a8a0', '#e8c8d0', '#ff9a6a', 1.2, 1.4], [1.0, '#e9c9b0', '#ffe0c8', '#ffb98a', 1.4, 1.2],
];
const lamps = []; village.traverse((o) => { if (o.name === 'lampGlow') lamps.push(o); });
const cA = new THREE.Color(), cB = new THREE.Color();
let dayWord = '';
function dayLight() {
  const f = w.dayFrac();
  let i = 0; while (i < DAY_KEYS.length - 2 && DAY_KEYS[i + 1][0] <= f) i++;
  const a = DAY_KEYS[i], b = DAY_KEYS[i + 1], k = (f - a[0]) / (b[0] - a[0]);
  const mix = (j) => cA.set(a[j]).lerp(cB.set(b[j]), k);
  scene.background.copy(mix(1)); scene.fog.color.copy(scene.background);
  hemi.color.copy(mix(2)); sun.color.copy(mix(3));
  sun.intensity = a[4] + (b[4] - a[4]) * k;
  const glow = a[5] + (b[5] - a[5]) * k;
  for (const l of lamps) l.material.emissiveIntensity = glow;
  const word = f < 0.12 ? '🌅 Early morning' : f < 0.45 ? '☀️ Morning' : f < 0.6 ? '🍞 Dinner time' : f < 0.82 ? '🌤️ Afternoon' : '🌇 Evening';
  if (word !== dayWord) { dayWord = word; $('daytime').textContent = word; }
}
function ringBell(first) {
  bellSwing = 0.5; bellSound();
  if (first) { toast('🔔 The Ashfield bell rings out over the green, and doors open all round the village.'); }
}

// ---------- speech ----------
const bubbles = $('bubbles');
const bubbleList = [];
function bubble(who, text, kind = 'say') {
  // one at a time per speaker; a story line waits for a tap
  for (const b of bubbleList.filter((q) => q.who === who)) dropBubble(b);
  const el = document.createElement('div');
  el.className = 'bubble' + (kind === 'story' || kind === 'thanks' ? ' story' : '') + (kind === 'wrong' ? ' wrong' : '');
  const nm = PEOPLE[who] ? PEOPLE[who].name : who;
  el.innerHTML = `<b>${esc(nm)}</b><span>${esc(text)}</span>`;
  el.addEventListener('pointerdown', (e) => { e.stopPropagation(); dropBubble(b); });
  bubbles.appendChild(el);
  const life = kind === 'story' ? 9 + text.length * 0.05 : 3.5 + text.length * 0.045;
  const b = { who, el, until: clock + life };
  bubbleList.push(b);
  talking[who] = clock + Math.min(3, 1 + text.length * 0.02);
  babble(who, Math.min(8, 3 + Math.floor(text.length / 30)));
  logLine(nm, text);
}
function dropBubble(b) { const i = bubbleList.indexOf(b); if (i >= 0) bubbleList.splice(i, 1); b.el.remove(); }
const v3 = new THREE.Vector3();
function screenOf(x, y, z) {
  v3.set(x, y, z).project(camera);
  const r = canvas.getBoundingClientRect();
  return { x: (v3.x + 1) / 2 * r.width, y: (1 - v3.y) / 2 * r.height, behind: v3.z > 1 };
}
function placeBubbles() {
  const r = canvas.getBoundingClientRect();
  for (const b of [...bubbleList]) {
    if (clock > b.until) { dropBubble(b); continue; }
    const m = folk[b.who];
    let s = m ? screenOf(m.position.x, 2.6, m.position.z) : { x: r.width / 2, y: r.height * 0.3 };
    if (lens.on || s.behind) s = { x: r.width / 2, y: 70 };
    const bw = b.el.offsetWidth, bh = b.el.offsetHeight;
    const x = Math.max(8, Math.min(r.width - bw - 8, s.x - bw / 2)), y = Math.max(8, Math.min(r.height - bh - 90, s.y - bh));
    b.el.style.transform = `translate(${x}px, ${y}px)`;
    b.el.classList.toggle('fading', b.until - clock < 0.6);
  }
}
function hearts(who) {
  const m = folk[who]; if (!m) return;
  for (let i = 0; i < 5; i++) {
    const el = document.createElement('div'); el.className = 'heart'; el.textContent = i % 2 ? '♥' : '✦';
    const s = screenOf(m.position.x, 2.4, m.position.z);
    el.style.left = (s.x + (i - 2) * 14) + 'px'; el.style.top = s.y + 'px'; el.style.animationDelay = (i * 0.12) + 's';
    $('stage').appendChild(el); setTimeout(() => el.remove(), 2200);
  }
}
const log = [];
function logLine(who, text) { log.push({ who, text }); if (log.length > 40) log.shift(); }

// ---------- toasts ----------
function toast(text, opts = {}) {
  const el = document.createElement('div');
  el.className = 'toast' + (opts.cls ? ' ' + opts.cls : '');
  if (opts.img) { const im = new Image(); im.src = opts.img; im.alt = ''; el.appendChild(im); }
  const t = document.createElement('span'); t.innerHTML = text; el.appendChild(t);
  $('toasts').appendChild(el);
  setTimeout(() => el.classList.add('out'), opts.ms || 4200);
  setTimeout(() => el.remove(), (opts.ms || 4200) + 500);
  while ($('toasts').children.length > 4) $('toasts').firstChild.remove();
}
function caseNews(d) {
  const c = CASES.find((q) => q.id === d.id);
  if (d.open) toast(`📓 <b>New in the notebook:</b> ${esc(c.title)}`, { cls: 'case', ms: 5200 });
  else if (d.done) toast(`✅ <b>${esc(c.title)}</b>: solved!`, { cls: 'case', ms: 5200 });
  else toast(`📓 ${esc(c.title)}: the notebook has a new lead.`, { cls: 'case' });
  hud(); if (panelK === 'notes') renderPanel();
}

// ---------- the prompt: what Wren can do right here ----------
let promptKey = '';
function prompt() {
  const it = lens.on ? null : w.nearest();
  const opts = it ? w.options(it) : [];
  const key = it ? it.type + it.id + opts.map((o) => o.verb + o.label).join() + w.S.bag.length : '';
  if (key === promptKey) return;
  promptKey = key;
  const el = $('prompt');
  if (!it || !opts.length) { el.hidden = true; return; }
  el.hidden = false;
  const title = it.type === 'person' ? `${PEOPLE[it.id].name} <small>${esc(PEOPLE[it.id].role)}</small>` : esc(it.name);
  el.innerHTML = `<div class="pr-title">${title}</div><div class="pr-opts">${opts.map((o, i) => o.verb === 'info'
    ? `<p class="pr-info">${o.icon} ${esc(o.label)}</p>`
    : `<button class="btn${i === 0 ? ' first' : ''}" data-i="${i}">${o.icon} ${esc(o.label)}${i === 0 ? ' <kbd>E</kbd>' : ''}</button>`).join('')}</div>`;
  el.querySelectorAll('button[data-i]').forEach((b) => b.addEventListener('click', () => doOption(it, opts[+b.dataset.i])));
}
function doOption(it, o) {
  if (!o) return;
  sfx('open');
  switch (o.verb) {
    case 'bag': w.collectBag(); hud(); break;
    case 'post': openPanel('bag', { post: o.id }); break;
    case 'talk': w.talk(o.id); break;
    case 'show': openPanel('album', { show: o.id }); break;
    case 'give': w.give(o.id); break;
    case 'knock': w.knock(o.id, o.who); break;
    case 'take': w.take(o.id); break;
    case 'tower': openPuzzle('clock'); break;
    case 'lock': openPuzzle('lock'); break;
    case 'ring': w.ring(); break;
    default: break;
  }
  promptKey = ''; hud();
}
function actNearest() {
  const it = w.nearest(); if (!it) return;
  const o = w.options(it).find((q) => q.verb !== 'info');
  if (o) doOption(it, o);
}

// ---------- the HUD ----------
function hud() {
  const n = w.S.bag.length;
  $('bag-count').textContent = w.S.round === 0 ? 'Collect your bag at the post office' : n ? `✉️ ${n} to deliver` : '👜 Bag empty';
  const openCases = CASES.filter((c) => w.S.cases[c.id] && !w.S.cases[c.id].done).length;
  $('notes-n').textContent = openCases ? openCases : '';
  $('notes-n').hidden = !openCases;
  $('album-n').textContent = `${Object.keys(w.S.sights).length}/${SIGHTS.length}`;
  document.body.classList.toggle('carrying', !!w.S.carry);
}

// ---------- panels: the bag, the notebook, the album ----------
const panel = $('panel');
let panelK = null, panelD = null, albumTab = 'photos';
function openPanel(k, d = null) { panelK = k; panelD = d; panel.hidden = false; renderPanel(); for (const b of ['btn-bag', 'btn-notes', 'btn-album']) $(b).classList.toggle('on', b === 'btn-' + k || (k === 'notes' && b === 'btn-notes')); }
function closePanel() { panel.hidden = true; panelK = null; panelD = null; for (const b of ['btn-bag', 'btn-notes', 'btn-album']) $(b).classList.remove('on'); }
function togglePanel(k) { if (panelK === k && !panelD) closePanel(); else openPanel(k); }
function envelope(it, postAt) {
  const lines = it.addr.map((l) => esc(l).replace(/_/g, '<i class="smudge">~</i>')).join('<br>');
  const btn = postAt ? `<button class="btn post-btn" data-id="${esc(it.id)}">✉️ Post through ${esc(placeBy[postAt].name)}'s door</button>` : '';
  return `<li class="env ${it.kind}${it.look ? ' ' + it.look : ''}"><div class="stamp">${it.kind === 'parcel' ? '📦' : '👑'}</div><div class="addr">${lines}</div>${it.note ? `<p class="env-note">${esc(it.note)}</p>` : ''}${btn}</li>`;
}
function renderPanel() {
  if (!panelK) return;
  let html = '';
  if (panelK === 'bag') {
    const at = panelD && panelD.post;
    html = `<header><h2>👜 The bag</h2><button class="x" aria-label="Close">✕</button></header>`;
    if (at) html += `<p class="hint">At the door of <b>${esc(placeBy[at].name)}</b>. Which one is theirs?</p>`;
    html += w.S.bag.length ? `<ul class="envs">${w.S.bag.map((it) => envelope(it, at)).join('')}</ul>` : `<p class="hint">${w.S.round === 0 ? 'Empty. Mrs Ottery has your first round at the post office.' : 'All delivered! Mrs Ottery has the next bag at the post office whenever you want it.'}</p>`;
    if (w.S.carry === 'gnome') html += `<p class="hint">🧑‍🌾 You are also carrying <b>Gregory</b>, Mr Pell's gnome.</p>`;
  } else if (panelK === 'notes') {
    html = `<header><h2>📓 Notebook</h2><button class="x" aria-label="Close">✕</button></header>`;
    const list = CASES.filter((c) => w.S.cases[c.id]);
    if (!list.length) html += `<p class="hint">Nothing odd yet. Deliver the post and keep your eyes open: Ashfield is full of little mysteries.</p>`;
    // open cases first
    list.sort((a, b) => (w.S.cases[a.id].done ? 1 : 0) - (w.S.cases[b.id].done ? 1 : 0));
    for (const c of list) {
      const st = w.S.cases[c.id];
      html += `<article class="case${st.done ? ' done' : ''}"><h3>${st.done ? '✅' : c.size === 'big' ? '🔎' : '🔍'} ${esc(c.title)} <small>${c.size === 'big' ? 'a big one' : 'a small one'}</small></h3>`;
      const upto = st.done ? c.steps.length : st.step + 1;
      html += '<ol>' + c.steps.slice(0, upto).map((s, i) => `<li class="${i < st.step || st.done ? 'struck' : 'now'}">${esc(s.text)}</li>`).join('') + '</ol>';
      if (c.id === 'edith') html += edithStrip(false);
      if (c.id === 'cat' && !st.done) html += `<p class="sub">Found her at: ${['bakery', 'forge', 'plough', 'mill'].map((k) => (w.flag('p:cat@' + k) ? '✔ ' : '· ') + { bakery: 'the bakery', forge: 'the Forge', plough: 'the Plough', mill: 'the mill' }[k]).join(', ')}</p>`;
      html += '</article>';
    }
    html += `<p class="sub">Round ${w.S.round}${w.S.round ? `, ${w.S.bag.length} left in the bag` : ''}. ${Object.keys(w.S.sights).length} of ${SIGHTS.length} village sights in the album.</p>`;
  } else if (panelK === 'album') {
    const show = panelD && panelD.show, hold = panelD && panelD.hold;
    if (hold) {
      html = `<header><h2>📜 Edith's photographs</h2><button class="x" aria-label="Close">✕</button></header><p class="hint">Hold one up in the viewfinder, then walk until the village lines up with it.</p>${edithStrip(true)}`;
    } else {
      html = `<header><h2>🖼️ ${show ? `Show ${esc(PEOPLE[show].name)} a photo` : 'The album'}</h2><button class="x" aria-label="Close">✕</button></header>`;
      if (!show) html += `<div class="tabs"><button class="tab${albumTab === 'photos' ? ' on' : ''}" data-tab="photos">Photos (${w.S.photos.length})</button><button class="tab${albumTab === 'sights' ? ' on' : ''}" data-tab="sights">Village sights (${Object.keys(w.S.sights).length}/${SIGHTS.length})</button></div>`;
      if (show || albumTab === 'photos') {
        const ph = [...w.S.photos].reverse();
        html += ph.length ? `<ul class="photos">${ph.map((p) => `<li><button class="photo" data-n="${p.n}" ${show ? '' : 'tabindex="-1"'}><img src="${pics[p.n] || ''}" alt="${esc(p.cap)}"><span>${esc(p.cap)}${p.re ? ' 📜' : ''}</span></button>${show ? '' : `<button class="bin" data-bin="${p.n}" title="Throw this one away" aria-label="Throw this photo away">🗑</button>`}</li>`).join('')}</ul>` : `<p class="hint">No photographs yet. Press 📷 (or C) to look through the camera.</p>`;
      } else {
        html += `<ul class="photos sights">${SIGHTS.map((k) => { const n = w.S.sights[k]; return `<li class="${n ? '' : 'missing'}"><div class="photo">${n && pics[n] ? `<img src="${pics[n]}" alt="">` : '<div class="q">?</div>'}<span>${esc(SUBJECTS[k].name)}</span></div></li>`; }).join('')}</ul>`;
      }
    }
  }
  panel.innerHTML = html;
  panel.querySelector('.x')?.addEventListener('click', closePanel);
  panel.querySelectorAll('.post-btn').forEach((b) => b.addEventListener('click', () => {
    const r = w.deliver(b.dataset.id, panelD.post);
    if (r.ok) { postAnim = 0.7; closePanel(); } else renderPanel();
  }));
  panel.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => { albumTab = b.dataset.tab; renderPanel(); }));
  panel.querySelectorAll('.photo[data-n]').forEach((b) => b.addEventListener('click', () => {
    if (panelD && panelD.show) { const id = panelD.show; closePanel(); w.show(+b.dataset.n, id); }
    else viewPhoto(+b.dataset.n);
  }));
  panel.querySelectorAll('[data-bin]').forEach((b) => b.addEventListener('click', () => { const n = +b.dataset.bin; w.forget(n); delete pics[n]; savePics(); renderPanel(); }));
  panel.querySelectorAll('[data-hold]').forEach((b) => b.addEventListener('click', () => { lens.hold = +b.dataset.hold; closePanel(); layoutLens(); }));
}
function edithStrip(pickable) {
  return `<ul class="edith">${EDITH.map((e) => {
    const got = w.S.marks[e.n];
    return `<li><button class="edith-ph${got ? ' got' : ''}" ${pickable ? `data-hold="${e.n}"` : 'tabindex="-1"'}><img src="${edithPics[e.n - 1] || ''}" alt="${esc(e.title)}"><span>${esc(e.title)}</span>${got ? `<em>${SYMBOL_ICON[e.mark]} found</em>` : ''}</button></li>`;
  }).join('')}</ul>`;
}
function viewPhoto(n) {
  const p = w.S.photos.find((q) => q.n === n); if (!p) return;
  const d = $('photo-view');
  d.querySelector('img').src = pics[n] || '';
  d.querySelector('p').textContent = p.subs.length ? 'In it: ' + p.subs.map((s) => SUBJECTS[s].name).join(', ') : p.cap;
  d.querySelector('h2').textContent = p.cap;
  d.showModal();
}

// ---------- the photographs ----------
let pics = PICS.load() || {};
function savePics() {
  // keep only pictures the album still has; if storage is full, drop the oldest
  const keep = new Set(w.S.photos.map((p) => p.n));
  for (const k of Object.keys(pics)) if (!keep.has(+k)) delete pics[k];
  while (!PICS.save(pics)) { const ks = Object.keys(pics).map(Number).sort((a, b) => a - b); if (!ks.length) break; delete pics[ks[0]]; }
}
const shotCanvas = document.createElement('canvas'); shotCanvas.width = SHOT_W; shotCanvas.height = SHOT_H;
function grab({ sepia = false } = {}) {
  const f = frameRect(), dpr = renderer.getPixelRatio();
  const ctx = shotCanvas.getContext('2d');
  ctx.filter = sepia ? 'sepia(0.95) contrast(1.08) brightness(1.04) saturate(0.8)' : 'none';
  ctx.drawImage(canvas, f.x * dpr, f.y * dpr, f.w * dpr, f.h * dpr, 0, 0, SHOT_W, SHOT_H);
  ctx.filter = 'none';
  if (sepia) {
    // an old print: a vignette, grain, a few scratches, a deckled cream border
    const g = ctx.createRadialGradient(SHOT_W / 2, SHOT_H / 2, SHOT_H * 0.35, SHOT_W / 2, SHOT_H / 2, SHOT_W * 0.62);
    g.addColorStop(0, 'rgba(60,40,20,0)'); g.addColorStop(1, 'rgba(60,40,20,0.55)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, SHOT_W, SHOT_H);
    for (let i = 0; i < 1400; i++) { ctx.fillStyle = `rgba(${Math.random() < 0.5 ? '255,245,220' : '40,25,10'},${Math.random() * 0.12})`; ctx.fillRect(Math.random() * SHOT_W, Math.random() * SHOT_H, 1.5, 1.5); }
    ctx.strokeStyle = 'rgba(255,248,230,0.35)'; ctx.lineWidth = 1;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); const x = Math.random() * SHOT_W; ctx.moveTo(x, 0); ctx.lineTo(x + (Math.random() - 0.5) * 40, SHOT_H); ctx.stroke(); }
    ctx.strokeStyle = '#efe4c8'; ctx.lineWidth = 14; ctx.strokeRect(0, 0, SHOT_W, SHOT_H);
  }
  return shotCanvas.toDataURL('image/jpeg', 0.72);
}
let snapping = false;
function snap() {
  if (!lens.on || snapping) return;
  snapping = true;
  sfx('shutter');
  render();
  const img = grab();
  const r = w.snap(lensPose());
  pics[r.photo.n] = img; savePics();
  $('lens').classList.add('flash'); setTimeout(() => $('lens').classList.remove('flash'), 180);
  const subs = r.photo.subs.map((s) => SUBJECTS[s].name);
  toast(`<b>${esc(r.photo.cap)}</b>${subs.length > 1 ? `<br><small>also: ${esc(subs.slice(1, 4).join(', '))}</small>` : ''}`, { img, cls: 'polaroid' });
  for (const n of r.news) toast(n, { cls: 'case', ms: 5200 });
  hud();
  setTimeout(() => { snapping = false; }, 250);
}
// Edith's photographs: rendered from her spots, as old prints, once the scene is up
const edithPics = [];
function makeEdithPics() {
  const was = { lens: lens.on };
  const hide = [wrenM, ...Object.values(folk), bellG, buntingG, ringMark, catM, pupM, gnomeM];
  const vis = hide.map((m) => m.visible);
  hide.forEach((m) => { m.visible = false; });
  for (const e of EDITH) {
    aimLens(e.x, e.z, e.yaw, e.pitch, FOV);
    sun.position.set(e.x + 30, 50, e.z + 18); sun.target.position.set(e.x, 0, e.z);
    renderer.render(scene, camera);
    edithPics[e.n - 1] = grab({ sepia: true });
  }
  hide.forEach((m, i) => { m.visible = vis[i]; });
  lens.on = was.lens;
  placeCamera(true);
}

// ---------- the lens ----------
function lensOn() {
  if (lens.on) return;
  closePanel(); w.stop();
  lens.on = true; lens.yaw = w.P.face + Math.PI; lens.pitch = 0.05; lens.zoom = FOV;
  $('lens').hidden = false; document.body.classList.add('lensing');
  sfx('open'); layoutLens(); lensChips(true);
  if (!SEEN.load()?.lens) { const s = SEEN.load() || {}; s.lens = 1; SEEN.save(s); toast(hasTouchNow() ? '📷 Drag to look round, pinch or slide to zoom, then press the shutter.' : '📷 Drag or use the arrow keys to look round, the wheel to zoom, Space to take the picture.', { ms: 6000 }); }
}
function lensOff() {
  if (!lens.on) return;
  lens.on = false; $('lens').hidden = true; document.body.classList.remove('lensing');
  w.P.face = lens.yaw - Math.PI;
  placeCamera(true);
}
function layoutLens() {
  const f = frameRect();
  const fr = $('lens-frame');
  Object.assign(fr.style, { left: f.x + 'px', top: f.y + 'px', width: f.w + 'px', height: f.h + 'px' });
  const ghost = $('lens-ghost');
  ghost.hidden = !lens.hold;
  if (lens.hold) ghost.src = edithPics[lens.hold - 1] || '';
  $('btn-edith').hidden = !w.flag('edith');
  $('btn-edith').textContent = lens.hold ? `📜 ${['I', 'II', 'III', 'IV'][lens.hold - 1]}` : "📜 Edith's";
  $('zoom').value = String(Math.round((FOV - lens.zoom) / (FOV - ZOOM_MIN) * 100));
}
let chipT = 0;
function lensChips(force = false) {
  if (!lens.on) return;
  if (!force && clock - chipT < 0.2) return;
  chipT = clock;
  const pose = lensPose();
  const subs = w.framed(pose);
  const e = w.flag('edith') ? w.edithMatch(pose) : null;
  const chips = subs.slice(0, 4).map((s) => `<span class="chip${SUBJECTS[s].sight ? (w.S.sights[s] ? '' : ' new') : ' clue'}">${esc(SUBJECTS[s].name)}</span>`);
  if (e) chips.unshift(`<span class="chip edith">📜 Edith stood here</span>`);
  $('lens-chips').innerHTML = chips.join('') || '<span class="chip dim">Nothing in particular</span>';
  $('lens-frame').classList.toggle('hot', !!e || subs.some((s) => !SUBJECTS[s].sight || !w.S.sights[s]));
  $('zoom-x').textContent = (FOV / lens.zoom).toFixed(1) + '×';
}
function zoomBy(k) { lens.zoom = Math.max(ZOOM_MIN, Math.min(FOV, lens.zoom * k)); layoutLens(); lensChips(true); }
$('zoom').addEventListener('input', (e) => { lens.zoom = FOV - (+e.target.value / 100) * (FOV - ZOOM_MIN); lensChips(true); });
$('btn-shutter').addEventListener('click', snap);
$('btn-lens-off').addEventListener('click', lensOff);
$('btn-edith').addEventListener('click', () => { if (lens.hold) { lens.hold = 0; layoutLens(); } else openPanel('album', { hold: true }); });

// ---------- the puzzles ----------
let puzzleK = null;
function openPuzzle(k) {
  puzzleK = k; $('puzzle').hidden = false; renderPuzzle(); w.stop();
}
function closePuzzle() { puzzleK = null; $('puzzle').hidden = true; }
function gearSVG(cx, cy, r, unit, cls, spin) {
  const teeth = Math.max(8, Math.round(r * 9));
  const R = r * unit, ri = R - unit * 0.22;
  let d = '';
  for (let i = 0; i < teeth; i++) {
    const a0 = (i / teeth) * Math.PI * 2, a1 = ((i + 0.35) / teeth) * Math.PI * 2, a2 = ((i + 0.5) / teeth) * Math.PI * 2, a3 = ((i + 0.85) / teeth) * Math.PI * 2;
    const p = (a, rr) => `${(Math.cos(a) * rr).toFixed(1)},${(Math.sin(a) * rr).toFixed(1)}`;
    d += `${i ? 'L' : 'M'}${p(a0, ri)}L${p(a1, R)}L${p(a2, R)}L${p(a3, ri)}`;
  }
  return `<g class="gear ${cls}" transform="translate(${cx},${cy})"><g class="${spin}"><path d="${d}Z"/><circle r="${(R * 0.32).toFixed(1)}" class="hub"/><path class="spoke" d="M${-R * 0.6},0 L${R * 0.6},0 M0,${-R * 0.6} L0,${R * 0.6}"/></g></g>`;
}
function renderPuzzle() {
  const el = $('puzzle');
  if (puzzleK === 'clock') {
    const st = w.clockState(), solved = w.flag('solved:clock');
    const unit = 15, x0 = 60;
    let x = x0;
    const xs = [x0];
    for (const g of CLOCK.gaps) { x += g * unit; xs.push(x); }
    const W2 = x + 60;
    let svg = `<svg viewBox="0 0 ${W2} 200" class="clock-svg" role="img" aria-label="The clock's gear train">`;
    svg += `<rect x="10" y="20" width="${W2 - 20}" height="160" rx="10" class="plate"/>`;
    st.chain.forEach((r, i) => {
      const cy = 100, cls = i === 0 ? 'drive' : i === st.chain.length - 1 ? 'hands' : 'peg';
      if (!r) { svg += `<g class="peg-empty" data-peg="${i - 1}"><circle cx="${xs[i]}" cy="${cy}" r="9"/><text x="${xs[i]}" y="${cy + 38}">empty</text></g>`; return; }
      const ok = (i === 0 || st.gaps[i - 1] === 'mesh') && (i === st.chain.length - 1 || st.gaps[i] === 'mesh');
      const spin = solved ? (i % 2 ? 'spin-r' : 'spin-l') : '';
      svg += `<g ${cls === 'peg' ? `data-peg="${i - 1}"` : ''} class="${ok ? 'ok' : ''}">${gearSVG(xs[i], cy, r, unit, cls, spin)}</g>`;
    });
    st.gaps.forEach((g, k) => { const mx = (xs[k] + xs[k + 1]) / 2; if (g === 'jam' || g === 'loose') svg += `<text class="gap ${g}" x="${mx}" y="38">${g === 'jam' ? 'too tight' : 'loose'}</text>`; });
    svg += `<text x="${xs[0]}" y="176" class="lbl">from the weights</text><text x="${xs[xs.length - 1]}" y="176" class="lbl">to the hands</text></svg>`;
    el.innerHTML = `<div class="pz"><header><h2>🕰️ Inside the clock</h2><button class="x" aria-label="Close">✕</button></header>
      <p class="hint">${solved ? 'Tick, tock. The hands jerk round to the right time, and far below, St Michael\'s strikes.' : 'Three gears have fallen off their pegs and lie in the dust: small, middle and big. Every gear must just touch its neighbours. Tap a peg to try the next gear on it.'}</p>
      ${svg}<p class="sub">${st.gaps.map((g, i) => `${i + 1}: ${g === 'mesh' ? '✔' : g === 'empty' ? '·' : g === 'jam' ? 'too tight' : 'loose'}`).join(' &nbsp; ')}</p></div>`;
    el.querySelectorAll('[data-peg]').forEach((g) => g.addEventListener('click', () => {
      if (w.flag('solved:clock')) return;
      const i = +g.dataset.peg, cur = w.S.gears[i];
      w.setGear(i, cur >= 3 ? 0 : cur + 1); sfx('gear'); renderPuzzle();
    }));
  } else if (puzzleK === 'lock') {
    const solved = w.flag('solved:lock');
    el.innerHTML = `<div class="pz"><header><h2>🔒 The mill door</h2><button class="x" aria-label="Close">✕</button></header>
      <p class="hint">${solved ? 'Click, click, click, CLUNK. The old door swings in. Under a heap of sacking something bronze catches the light...' : 'A brass lock with four dials of little pictures, numbered I to IV. Somebody oiled it, not so long ago.'}</p>
      <div class="dials">${w.S.dials.map((d, i) => `<div class="dial"><button class="btn up" data-dial="${i}" data-by="-1" aria-label="Dial ${i + 1} up">▲</button><div class="face"><small>${['I', 'II', 'III', 'IV'][i]}</small><span>${SYMBOL_ICON[SYMBOLS[d]]}</span></div><button class="btn down" data-dial="${i}" data-by="1" aria-label="Dial ${i + 1} down">▼</button></div>`).join('')}</div>
      ${w.flag('edith') ? `<p class="sub">Edith's carvings: ${EDITH.map((e) => `${['I', 'II', 'III', 'IV'][e.n - 1]} ${w.S.marks[e.n] ? SYMBOL_ICON[e.mark] : '?'}`).join(' · ')}</p>` : ''}</div>`;
    el.querySelectorAll('[data-dial]').forEach((b) => b.addEventListener('click', () => { w.turnDial(+b.dataset.dial, +b.dataset.by); sfx('dial'); renderPuzzle(); }));
  }
  el.querySelector('.x').addEventListener('click', closePuzzle);
}

// ---------- the ending ----------
function ending() {
  const d = $('ending');
  d.querySelector('.stats').textContent = `${w.S.round} rounds walked, ${Object.values(w.S.done).length} letters and parcels delivered, ${w.S.photoN} photographs taken, ${Object.keys(w.S.sights).length} of ${SIGHTS.length} sights in the album.`;
  d.showModal();
}

// ---------- picking and the pointer ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function pickAt(px, py) {
  const r = canvas.getBoundingClientRect();
  ndc.set((px / r.width) * 2 - 1, -(py / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(pickables.filter((m) => m.visible), true)[0];
  if (hit) { const root = hit.object.userData.pickRoot; if (root) return { pick: root.userData.pick }; }
  const vh = ray.intersectObject(village, true)[0];
  const pt = new THREE.Vector3();
  const point = vh ? vh.point : ray.ray.intersectPlane(ground, pt);
  return { point };
}
function tap(px, py) {
  if (lens.on) return;
  const { pick, point } = pickAt(px, py);
  let target = null;
  if (pick) target = w.interactables().find((it) => it.type === pick.type && it.id === pick.id);
  else if (point) {
    // a tap on (or near) a house means its door
    let best = null, bd = 5;
    for (const it of w.interactables()) if (it.type === 'door') { const d = Math.hypot(it.x - point.x, it.z - point.z); if (d < bd) { bd = d; best = it; } }
    const p = best && placeBy[best.id];
    if (best && (p.rect && point.x > p.rect[0] - 1 && point.x < p.rect[2] + 1 && point.z > p.rect[1] - 1 && point.z < p.rect[3] + 1 || bd < 1.8)) target = best;
  }
  if (target) {
    if (Math.hypot(target.x - w.P.x, target.z - w.P.z) < REACH - 0.4) { promptKey = ''; return; }
    w.goTo(target.x, target.z, target.type === 'door' ? 0.4 : 1.4);
  } else if (point) w.goTo(point.x, point.z, 0);
}
const pointers = new Map();
let drag = null, pinch = null;
canvas.addEventListener('pointerdown', (e) => {
  canvas.focus({ preventScroll: true });
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* synthetic */ }
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), dist: cam.dist, zoom: lens.zoom };
    drag = null;
  } else drag = { x: e.clientX, y: e.clientY, yaw: cam.yaw, pitch: cam.pitch, lyaw: lens.yaw, lpitch: lens.pitch, moved: 0 };
  if (e.pointerType !== 'mouse') markTouch();
});
canvas.addEventListener('pointermove', (e) => {
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const k = pinch.d / Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
    if (lens.on) { lens.zoom = Math.max(ZOOM_MIN, Math.min(FOV, pinch.zoom * k)); layoutLens(); }
    else cam.dist = Math.max(7, Math.min(36, pinch.dist * k));
    return;
  }
  if (drag) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.moved = Math.max(drag.moved, Math.hypot(dx, dy));
    if (drag.moved > 6) {
      if (lens.on) {
        const k = lens.zoom / FOV;
        lens.yaw = drag.lyaw + dx * 0.005 * k; lens.pitch = Math.max(-0.6, Math.min(1.0, drag.lpitch + dy * 0.004 * k));
      } else {
        cam.yaw = drag.yaw - dx * 0.008;
        cam.pitch = Math.max(0.2, Math.min(1.3, drag.pitch + dy * 0.005));
      }
    }
  }
});
function endPointer(e) {
  const was = drag;
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinch = null;
  if (was && was.moved <= 6 && pointers.size === 0 && e.type === 'pointerup') {
    const r = canvas.getBoundingClientRect();
    tap(e.clientX - r.left, e.clientY - r.top);
  }
  if (pointers.size === 0) drag = null;
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (lens.on) zoomBy(1 + Math.sign(e.deltaY) * 0.08);
  else cam.dist = Math.max(7, Math.min(36, cam.dist * (1 + Math.sign(e.deltaY) * 0.1)));
}, { passive: false });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// ---------- keys ----------
const held = new Set();
const modalOpen = () => !!document.querySelector('dialog[open]');
window.addEventListener('keydown', (e) => {
  if (e.target.closest && e.target.closest('input[type=text], textarea')) return;
  if (modalOpen()) return;
  if (MOVE_KEYS[e.code] || e.code === 'ShiftLeft' || e.code === 'ShiftRight') { held.add(e.code); if (MOVE_KEYS[e.code]) e.preventDefault(); return; }
  if (e.code === 'Escape') { if (puzzleK) closePuzzle(); else if (panelK) closePanel(); else if (lens.on) lensOff(); else w.stop(); return; }
  if (puzzleK) return;
  if (e.code === 'KeyC') { e.preventDefault(); if (lens.on) lensOff(); else lensOn(); return; }
  if (lens.on) {
    if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); snap(); }
    if (e.code === 'Equal' || e.code === 'NumpadAdd') zoomBy(0.85);
    if (e.code === 'Minus' || e.code === 'NumpadSubtract') zoomBy(1 / 0.85);
    return;
  }
  if (e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); if (!e.repeat) actNearest(); return; }
  if (e.code === 'KeyB') togglePanel('bag');
  if (e.code === 'KeyJ' || e.code === 'KeyN') togglePanel('notes');
  if (e.code === 'KeyP') togglePanel('album');
  if (e.code === 'KeyQ') cam.yaw -= 0.35;
  if (e.code === 'KeyR') cam.yaw += 0.35;
});
window.addEventListener('keyup', (e) => held.delete(e.code));
window.addEventListener('blur', () => held.clear());

// the stick, on a touch screen
const stick = { x: 0, y: 0, id: null };
const pad = $('pad'), knob = $('knob');
pad.addEventListener('pointerdown', (e) => { e.preventDefault(); stick.id = e.pointerId; try { pad.setPointerCapture(e.pointerId); } catch (err) { /* synthetic */ } moveStick(e); markTouch(); });
pad.addEventListener('pointermove', (e) => { if (e.pointerId === stick.id) moveStick(e); });
const endStick = (e) => { if (e.pointerId !== stick.id) return; stick.id = null; stick.x = stick.y = 0; knob.style.transform = ''; };
pad.addEventListener('pointerup', endStick); pad.addEventListener('pointercancel', endStick); pad.addEventListener('lostpointercapture', endStick);
function moveStick(e) {
  const r = pad.getBoundingClientRect(), R = r.width / 2;
  let dx = (e.clientX - r.left - R) / R, dy = (e.clientY - r.top - R) / R;
  const L = Math.hypot(dx, dy); if (L > 1) { dx /= L; dy /= L; }
  stick.x = dx; stick.y = -dy;
  knob.style.transform = `translate(${dx * R * 0.55}px, ${dy * R * 0.55}px)`;
}
function markTouch() { document.body.classList.add('has-touch'); }
const hasTouchNow = () => document.body.classList.contains('has-touch');
if (hasTouch) markTouch();

let steering = false;
function steerTick(dt) {
  if (lens.on) {
    // in the lens the keys and the stick look round instead
    let yx = 0, py = 0;
    for (const k of held) if (MOVE_KEYS[k]) { yx += MOVE_KEYS[k][0]; py += MOVE_KEYS[k][1]; }
    yx += stick.x; py += stick.y;
    const k = lens.zoom / FOV;
    lens.yaw -= yx * dt * 1.4 * k; lens.pitch = Math.max(-0.6, Math.min(1.0, lens.pitch + py * dt * 1.0 * k));
    return;
  }
  let x = stick.x, y = stick.y;
  for (const k of held) if (MOVE_KEYS[k]) { x += MOVE_KEYS[k][0]; y += MOVE_KEYS[k][1]; }
  const run = held.has('ShiftLeft') || held.has('ShiftRight') || Math.hypot(stick.x, stick.y) > 0.92;
  if (Math.hypot(x, y) < 0.15) { if (steering) { steering = false; w.steer(0, 0, dt); } return; }
  steering = true;
  if (panelK && panelK !== 'notes') closePanel();
  const fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw), rx = -fz, rz = fx;
  w.steer(fx * y + rx * x, fz * y + rz * x, dt, run);
}

// ---------- the dock and the topbar ----------
$('btn-bag').addEventListener('click', () => togglePanel('bag'));
$('btn-notes').addEventListener('click', () => togglePanel('notes'));
$('btn-album').addEventListener('click', () => togglePanel('album'));
$('btn-camera').addEventListener('click', () => (lens.on ? lensOff() : lensOn()));
$('btn-sound').addEventListener('click', () => { const on = audio.toggle(); $('sound-state').textContent = on ? 'on' : 'off'; $('btn-sound').setAttribute('aria-pressed', String(on)); });
$('sound-state').textContent = audio.on ? 'on' : 'off';
$('btn-sound').setAttribute('aria-pressed', String(audio.on));
$('btn-help').addEventListener('click', () => $('help').showModal());
$('btn-new').addEventListener('click', () => {
  if (!confirm('Start Ashfield again from your first day? Your photographs go too.')) return;
  SAVE.clear(); PICS.clear(); pics = {}; w.newGame(); closePanel(); closePuzzle(); lensOff(); placeCamera(true); hud(); promptKey = '';
});

// ---------- saving ----------
function save() { wantSave = false; lastSave = clock; SAVE.save(w.serialize()); }
const saved = SAVE.load();
if (saved && w.restore(saved)) { clockRunning = w.flag('solved:clock'); }
else { w.newGame(); }
window.addEventListener('pagehide', save);
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

// ---------- the loop ----------
function render() { placeCamera(); renderer.render(scene, camera); }
let promptT = 0;
const loop = fixedLoop({
  step(dt) {
    if (!puzzleK && !modalOpen()) steerTick(dt);
    w.step(dt);
  },
  render() {
    const dt = 1 / 60;
    animate(dt);
    placeCamera();
    renderer.render(scene, camera);
    placeBubbles();
    lensChips();
    if (clock - promptT > 0.12) { promptT = clock; prompt(); }
    if (wantSave || clock - lastSave > 6) save();
  },
});
resize();
placeCamera(true);
makeEdithPics();
hud();
loop.start();
if (!SEEN.load()?.help) { const s = SEEN.load() || {}; s.help = 1; SEEN.save(s); $('help').showModal(); }
else if (w.S.round === 0) toast('👜 Mrs Ottery is waiting at the post office with your first round.');

// ---------- the debug handle ----------
expose('__ashfield', {
  w, scene, camera, cam, lens, folk, renderer,
  lensOn, lensOff, layoutLens, snap, openPanel, closePanel, openPuzzle, closePuzzle, actNearest, doOption, tap, pickAt,
  frame(dt = 1 / 60) { animate(dt); render(); placeBubbles(); prompt(); },
  step(sec) { const n = Math.round(sec * 60); for (let i = 0; i < n; i++) w.step(1 / 60); },
  pics: () => pics, edithPics, log, save,
  text: () => w.text(),
});
