/* The Wizard's Muddle: the screen. The study as a three.js dollhouse with every thing in
   it, the owl's riddle in the bar above, the detector's ripples and beeps, picking things
   up and letting them fall (a ring marks where the thing in hand will land), looking round
   by dragging the room, zoom by wheel, pinch or the buttons, and the owl's turn. Nothing
   in here changes the rules: the physics is the sim's, this only draws it. */

import * as THREE from 'three';
import { createStudy, HUNT, CHARGE, THING, THINGS, BODY, ROOM, clamp, reach } from './sim.js';
import { thingModel } from './models.js';
import { buildRoom, FRONT } from './room.js';
import { newSeed } from '../lib/rng.js';
import { seedForPage, writeSeed } from '../lib/seed.js';
import { store, setting } from '../lib/save.js';
import { createAudio } from '../lib/audio.js';
import { frameLoop } from '../lib/loop.js';
import { expose } from '../lib/debug.js';

// ---------- constants ----------
// v1 gave every thing a slot on a labelled shelf; v2 was the flat room; v3 is the 3D room,
// where a thing has a position and a turn. A v2 save keeps its score (sim.js) and gets a new mess.
// Renamed from The Cluttered Study on 2026-10-09: its save and preferences move across once.
const save = store('the-wizards-muddle-save-v3', { was: ['the-wizards-muddle-save-v2', 'the-cluttered-study-save-v2', { key: 'the-cluttered-study-save-v1', upgrade: () => null }] });
for (const k of ['seen-help', 'sound']) {
  try { const v = localStorage.getItem('the-cluttered-study-' + k); if (v != null) { if (localStorage.getItem('the-wizards-muddle-' + k) == null) localStorage.setItem('the-wizards-muddle-' + k, v); localStorage.removeItem('the-cluttered-study-' + k); } } catch (e) { /* private mode */ }
}
const seenHelp = setting('the-wizards-muddle-seen-help', false);
const audio = createAudio('the-wizards-muddle-sound');
const FOV = 36;
const DRAG_PX = 7;            // screen px a press must move before it is a drag, not a tap
const RIPPLE = 1.5;           // seconds a detector ripple lasts
const NEXT_AFTER = 1700;      // ms from a find to the next riddle
const OWL_GUESSES = 3;
const LOOK = { x: 0, y: 3.0, z: -0.9 };          // what the camera looks at, at rest
const YAW = 0.62, PITCH = [-0.04, 0.95];          // how far the dollhouse swings
const PITCH0 = 0.34;          // the resting view looks a little down into the room, so the floor ends above the footer
const HOVER = 0.1;            // a held thing floats this far off what it is over
const HEAT_COL = { cold: '#78aaff', cool: '#96d2e6', warm: '#ffd26e', hot: '#ff963c', here: '#ff5a46', owl: '#c8a0ff' };
const HEAT_WORD = { cold: 'Cold', cool: 'Cool', warm: 'Warm', hot: 'Hot!', here: 'Right here!' };
const HEAT_K = { cold: 0.2, cool: 0.4, warm: 0.6, hot: 0.85, here: 1, owl: 0.7 };
const BEEPS = { cold: [1, 300], cool: [2, 420], warm: [3, 560], hot: [4, 760], here: [6, 980] };

const $ = (s) => document.querySelector(s);
const canvas = $('#cs-room'), frame = $('#cs-frame');
const nameOf = (kind) => THING[kind].name;

// ---------- the game ----------
const loaded = save.load();
const seed = seedForPage(loaded && loaded.seed != null ? loaded.seed : newSeed());
const study = createStudy({ saved: loaded, seed, on: onEvent });
if (study.S.seed !== seed) study.newMess(seed);

let mode = 'hunt';            // 'hunt' | 'pick' (choosing a thing for the owl) | 'owl' (it is guessing)
let anim = 0, dirty = false, sinceSave = 0, toastTimer = 0, nextTimer = 0, owlPick = null, doneStars = null, lastKnock = 0;

function persist() { save.save(study.S); dirty = false; sinceSave = 0; }

// ---------- the scene ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#1e1830');
const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 80);

scene.add(new THREE.HemisphereLight('#b8b0ff', '#5a3a40', 1.15));
const moon = new THREE.DirectionalLight('#c8d4ff', 1.5);           // through the window, and the key light
moon.position.set(-3, 9, 9); moon.target.position.set(0, 1.5, -1);
moon.castShadow = true;
moon.shadow.mapSize.set(2048, 2048);
Object.assign(moon.shadow.camera, { left: -7.5, right: 7.5, top: 7, bottom: -3, near: 1, far: 30 });
moon.shadow.bias = -0.0008; moon.shadow.normalBias = 0.02;
scene.add(moon, moon.target);
const fire = new THREE.PointLight('#8aff6a', 6, 6, 1.6);           // the cauldron's brew
fire.position.set(1.55, 1.6, -1.2);
const warm = new THREE.PointLight('#ffb070', 5, 9, 1.4);            // a lamp's glow from the left
warm.position.set(-3.2, 4.2, 1.5);
scene.add(fire, warm);

const room = buildRoom();
scene.add(room);
const owlModel = room.userData.owl;

// every thing's model, moved each frame from its body
const models = new Map(), live = [];
for (const it of study.S.items) {
  const m = thingModel(it.kind);
  m.traverse((o) => { if (o.isMesh) o.userData.thing = it.kind; if (o.userData.live) live.push({ o, kind: it.kind, y: o.position.y, s: o.scale.clone(), k: Math.random() * 9 }); });
  models.set(it.kind, m);
  scene.add(m);
}
const thingMeshes = [...models.values()];
const roomMeshes = [];
room.traverse((o) => { if (o.isMesh && !o.userData.ink) roomMeshes.push(o); });
room.traverse((o) => { if (o.userData.live) live.push({ o, kind: null, y: o.position.y, s: o.scale.clone(), k: Math.random() * 9 }); });
function syncModels() {
  for (const [kind, m] of models) {
    const b = study.bodyOf(kind);
    m.position.set(b.position.x, b.position.y, b.position.z);
    m.quaternion.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
  }
}

// ---------- the camera ----------
const cam = { yaw: 0, pitch: PITCH0, dist: 14, x: LOOK.x, y: LOOK.y, z: LOOK.z, dist0: 14 };
let cssW = 1, cssH = 1;
const tanH = () => Math.tan((FOV / 2) * Math.PI / 180);
function fit() {
  const r = frame.getBoundingClientRect();
  cssW = r.width || 1; cssH = r.height || 1;
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.setSize(cssW, cssH, false);
  camera.aspect = cssW / cssH;
  // the room fills the window under the floating bars: centre it in the gap between them
  const top = Math.min(cssH * 0.45, $('.cs-cluebar').getBoundingClientRect().bottom + 6);
  const bot = Math.min(cssH * 0.2, cssH - $('.cs-foot').getBoundingClientRect().top);
  const free = Math.max(120, cssH - top - bot);
  camera.setViewOffset(cssW, cssH, 0, -(top - bot) / 2, cssW, cssH);
  camera.updateProjectionMatrix();
  // the whole room in view if it fits; on a tall phone, the room's height, and swing to see the sides
  const dH = (7.6 / (2 * tanH())) * (cssH / free), dW = 12.8 / (2 * tanH() * camera.aspect);
  const was = cam.dist0;
  cam.dist0 = Math.max(dH, Math.min(dW, dH * 1.35));
  if (cam.dist >= was - 0.01 || cam.dist > cam.dist0) cam.dist = cam.dist0;
  // then slide the picture up until the floor's front edge, seen from the resting view, ends
  // just above the footer, so nothing in the room hides under it
  // (if the room from floor edge to beam is taller than the gap between the bars, step back a
  // little, at most a quarter, so the owl and the window are not under the riddle)
  const keep = { ...cam }, full = cam.dist >= cam.dist0 - 0.01;
  camera.setViewOffset(cssW, cssH, 0, 0, cssW, cssH); camera.updateProjectionMatrix();
  const sy = (v) => ((1 - v.project(camera).y) / 2) * cssH;
  let y = 0;
  for (let k = 0, d0 = cam.dist0; k < 10; k++) {
    Object.assign(cam, { yaw: 0, pitch: PITCH0, x: LOOK.x, y: LOOK.y, z: LOOK.z, dist: cam.dist0 });
    clampCam(); placeCamera(); camera.updateMatrixWorld();
    y = sy(new THREE.Vector3(0, 0, ROOM.z1 + FRONT));
    const yTop = sy(new THREE.Vector3(0, ROOM.h - 0.4, ROOM.z0));
    if (y - yTop <= cssH - top - bot - 4 || cam.dist0 > d0 * 1.25) break;
    cam.dist0 *= 1.04;
  }
  if (full || keep.dist > cam.dist0) keep.dist = cam.dist0;
  Object.assign(cam, { yaw: 0, pitch: PITCH0, x: LOOK.x, y: LOOK.y, z: LOOK.z, dist: cam.dist0 });
  clampCam(); placeCamera(); camera.updateMatrixWorld();
  y = sy(new THREE.Vector3(0, 0, ROOM.z1 + FRONT));
  camera.setViewOffset(cssW, cssH, 0, y - (cssH - bot - 4), cssW, cssH); camera.updateProjectionMatrix();
  Object.assign(cam, keep, { dist0: cam.dist0 });
  clampCam();
}
function clampCam() {
  cam.dist = clamp(cam.dist, 2.4, cam.dist0);
  cam.yaw = clamp(cam.yaw, -YAW, YAW); cam.pitch = clamp(cam.pitch, PITCH[0], PITCH[1]);
  const hh = cam.dist * tanH(), hw = hh * camera.aspect;
  const mx = Math.max(0, 6.3 - hw), lo = hh * 0.8 - 0.4, hi = ROOM.h + 0.2 - hh * 0.9;
  cam.x = clamp(cam.x, -mx, mx);
  cam.y = lo < hi ? clamp(cam.y, lo, hi) : (lo + hi) / 2;
  cam.y = clamp(cam.y, 0.5, 6);
  cam.z = clamp(cam.z, -2, 1.5);
}
function placeCamera() {
  const c = Math.cos(cam.pitch);
  camera.position.set(cam.x + Math.sin(cam.yaw) * c * cam.dist, cam.y + Math.sin(cam.pitch) * cam.dist, cam.z + Math.cos(cam.yaw) * c * cam.dist);
  camera.lookAt(cam.x, cam.y, cam.z);
}
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function rayAt(cx, cy) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  return ray;
}
// What a screen point is over: the things along the ray, nearest first, up to the room,
// and the first point hit. `skip` leaves out the thing in hand.
function pickAt(cx, cy, skip) {
  rayAt(cx, cy);
  const hits = ray.intersectObjects([...thingMeshes, room], true);
  const kinds = [];
  let point = null, normal = null, kindHit = null;
  for (const h of hits) {
    if (h.object.userData.glow && !h.object.userData.thing) continue;
    const k = h.object.userData.thing || null;
    if (k && k === skip) continue;
    if (!point) {
      point = h.point.clone(); kindHit = k;
      normal = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : new THREE.Vector3(0, 1, 0);
      if (h.object.userData.ink) normal.negate();
    }
    if (!k) break;
    if (!kinds.includes(k)) kinds.push(k);
  }
  return { kinds, point, normal, kind: kindHit };
}
function toScreen(x, y, z) {
  const v = new THREE.Vector3(x, y, z).project(camera), r = canvas.getBoundingClientRect();
  return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height, behind: v.z > 1 };
}

// ---------- events from the sim ----------
function onEvent(e, d = {}) {
  switch (e) {
    case 'clue': showClue(); owlTalk(); break;
    case 'hint':
      showClue();
      if (d.level >= 2) toast(d.level === 2 ? 'The owl is looking somewhere around there…' : 'Very close to that glow.');
      sfx('hoot'); owlTalk(); persist(); break;
    case 'found': {
      const m = study.centre(d.kind);
      burst(m, 40, '#ffdc78');
      sfx('found');
      toast(`Yes! The ${nameOf(d.kind)}.  ${'★'.repeat(d.stars)}${'☆'.repeat(3 - d.stars)}`);
      showClue(); updateHud(); owlTalk(); persist();
      clearTimeout(nextTimer);
      // turns alternate: the owl spied, so now you spy (the owl's next riddle follows that)
      nextTimer = setTimeout(() => { startSpy(); toast('Your turn to spy!'); }, NEXT_AFTER);
      break;
    }
    case 'hunt-done': doneStars = d.stars; break;   // shown after your last turn
    case 'under': ripple(d.at, 'here'); sfx('here'); toast('Right here, but underneath something. Move things aside.'); break;
    case 'resting': sfx('rest'); toast('The detector is recharging. Look a little first.'); break;
    case 'ping': ripple(d.at, d.level); sfx('ping', d.level); updateHud(); break;
    case 'lift': sfx('pick'); break;
    case 'knock': {
      const now = performance.now();
      if (now - lastKnock > 70) { lastKnock = now; sfx('knock', d.v); }
      break;
    }
    case 'rest': if (d.away) sfx('tidy'); updateHud(); persist(); break;
    case 'put': burst(study.centre(d.kind), 12, '#beffa0'); break;
    case 'spotless': sfx('fanfare'); toast('Spotless! Every thing in its place.'); setTimeout(spotless, 900); break;
    case 'mess': ripples.length = 0; showClue(); updateHud(); persist(); break;
    case 'spy': updateHud(); persist(); break;
  }
}

// ---------- the clue bar ----------
function showClue() {
  const el = $('#cs-clue'), hint = $('#cs-hint'), c = study.cur, done = study.S.hunt.done.length;
  let html, h = '';
  if (mode === 'pick') { html = 'Your turn! Tap the thing you are thinking of.'; h = 'The owl has its eyes covered. No peeking!'; }
  else if (mode === 'owl') { html = el.innerHTML; h = hint.textContent; }
  else if (c) {
    html = `I spy <em>${THING[c.kind].clue}</em>.`;
    h = c.hints ? THING[c.kind].hint : '';
  } else if (done >= HUNT) { html = 'All eight found! Tidy up, or let the cat in.'; h = 'Put things away on any shelf, the sill, the desk or the bookcase tops.'; }
  else { html = 'Well spotted…'; }
  if (el.innerHTML !== html) { el.innerHTML = html; el.classList.remove('fresh'); void el.offsetWidth; el.classList.add('fresh'); }
  hint.textContent = h;
  $('#cs-hintbtn').hidden = mode !== 'hunt';
  $('#cs-hintbtn').disabled = !c || c.hints >= 3;
  $('#cs-cancel').hidden = mode !== 'pick';
  $('#cs-spy').hidden = !(mode === 'hunt' && !c && done >= HUNT);   // between turns the game hands you your turn itself
  $('#cs-owl').classList.toggle('hide', mode === 'pick');   // no peeking while you choose
  $('#cs-found').textContent = `${done} / ${HUNT}`;
}
let owlBob = 0;
function owlTalk(think = false) {
  const o = $('#cs-owl');
  o.classList.toggle('think', think);
  o.classList.remove('talk'); void o.offsetWidth; if (!think) { o.classList.add('talk'); owlBob = 0.6; }
}
let lastCharge = -1;
function updateHud() {
  const S = study.S, n = study.putAway();
  $('#cs-tidy').textContent = `${n} / ${THINGS.length}`;
  $('#cs-tidybar').style.width = `${(n / THINGS.length) * 100}%`;
  $('#cs-score').textContent = `Owl ${S.owl.owl} · You ${S.owl.you}`;
  $('#cs-found').textContent = `${S.hunt.done.length} / ${HUNT}`;
  updateCharge(true);
}
function updateCharge(force) {
  const q = Math.round(study.S.charge * 20);
  if (!force && q === lastCharge) return;
  lastCharge = q;
  const box = $('#cs-charge');
  if (box.children.length !== CHARGE) box.innerHTML = '<i></i>'.repeat(CHARGE);
  [...box.children].forEach((el, i) => el.style.setProperty('--f', `${clamp(study.S.charge - i, 0, 1) * 100}%`));
}
function toast(text, ms = 2600) {
  const t = $('#cs-toast');
  t.textContent = text; t.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), ms);
}

// ---------- sound ----------
function sfx(name, arg) {
  const a = audio;
  switch (name) {
    case 'ping': {
      const [n, f] = BEEPS[arg] || BEEPS.cold, gap = arg === 'here' ? 0.07 : 0.11;
      for (let i = 0; i < n; i++) a.tone({ freq: f, to: f * 1.04, dur: 0.07, type: 'square', vol: 0.022, delay: i * gap });
      a.tone({ freq: f / 2, dur: 0.25, type: 'sine', vol: 0.03 });
      break;
    }
    case 'here': for (let i = 0; i < 6; i++) a.tone({ freq: 980, dur: 0.06, type: 'square', vol: 0.022, delay: i * 0.07 }); break;
    case 'found': [523, 659, 784, 1047, 1319].forEach((f, i) => a.tone({ freq: f, dur: 0.35, type: 'triangle', vol: 0.05, delay: i * 0.07 })); a.noise({ dur: 0.5, vol: 0.02, filter: 'highpass', freq: 6000, delay: 0.2 }); break;
    case 'rest': a.tone({ freq: 150, to: 120, dur: 0.12, type: 'sine', vol: 0.05 }); break;
    case 'pick': a.tone({ freq: 520, to: 740, dur: 0.07, type: 'sine', vol: 0.035 }); break;
    case 'knock': {
      const v = clamp((arg - 1.2) / 5, 0, 1);
      a.noise({ dur: 0.05 + v * 0.06, vol: 0.02 + v * 0.05, filter: 'bandpass', freq: 500 + Math.random() * 900, q: 2 });
      a.tone({ freq: 140 + Math.random() * 120, to: 80, dur: 0.07, type: 'sine', vol: 0.015 + v * 0.04 });
      break;
    }
    case 'tidy': a.noise({ dur: 0.04, vol: 0.05, filter: 'bandpass', freq: 1800, q: 3 }); a.tone({ freq: 880, dur: 0.18, type: 'triangle', vol: 0.04, delay: 0.03 }); a.tone({ freq: 1320, dur: 0.25, type: 'triangle', vol: 0.03, delay: 0.09 }); break;
    case 'hoot': a.tone({ freq: 392, to: 370, dur: 0.22, type: 'sine', vol: 0.06 }); a.tone({ freq: 349, to: 330, dur: 0.32, type: 'sine', vol: 0.06, delay: 0.26 }); break;
    case 'owlping': a.tone({ freq: 660, dur: 0.3, type: 'sine', vol: 0.04 }); a.tone({ freq: 990, dur: 0.3, type: 'sine', vol: 0.03, delay: 0.08 }); break;
    case 'fanfare': [392, 523, 659, 784, 659, 784, 1047].forEach((f, i) => a.tone({ freq: f, dur: 0.3, type: 'triangle', vol: 0.05, delay: i * 0.11 })); break;
    case 'wrong': a.tone({ freq: 330, to: 262, dur: 0.3, type: 'triangle', vol: 0.04 }); break;
    case 'cat': a.tone({ freq: 700, to: 500, dur: 0.35, type: 'sawtooth', vol: 0.015 }); a.tone({ freq: 520, to: 760, dur: 0.3, type: 'triangle', vol: 0.03, delay: 0.32 }); a.noise({ dur: 0.6, vol: 0.05, filter: 'bandpass', freq: 900, delay: 0.5 }); break;
  }
}

// ---------- effects ----------
// detector ripples: rings out from the tap, facing the camera, and the heat in words
const ripples = [];
const ringGeo = new THREE.RingGeometry(0.86, 1, 40);
function ripple(at, level) {
  const p = Array.isArray(at) ? new THREE.Vector3(...at) : new THREE.Vector3(at.x, at.y, at.z);
  const rings = [0, 1, 2].map(() => {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: HEAT_COL[level], transparent: true, depthTest: false, side: THREE.DoubleSide, toneMapped: false }));
    m.position.copy(p); m.renderOrder = 10; scene.add(m);
    return m;
  });
  let word = null;
  if (HEAT_WORD[level]) {
    word = document.createElement('div');
    word.className = 'cs-heat'; word.textContent = HEAT_WORD[level];
    word.style.color = HEAT_COL[level]; word.style.fontSize = `${16 + HEAT_K[level] * 8}px`;
    frame.appendChild(word);
  }
  ripples.push({ p, rings, word, t: 0, level });
  while (ripples.length > 8) killRipple(ripples.shift());
}
function killRipple(r) { for (const m of r.rings) { scene.remove(m); m.material.dispose(); } if (r.word) r.word.remove(); }
function updateRipples(dt) {
  const fr = frame.getBoundingClientRect();
  for (let i = ripples.length - 1; i >= 0; i--) {
    const r = ripples[i];
    r.t += dt;
    if (r.t > RIPPLE) { killRipple(r); ripples.splice(i, 1); continue; }
    const p = r.t / RIPPLE, hot = HEAT_K[r.level], s = camera.position.distanceTo(r.p) / 14;
    r.rings.forEach((m, k) => {
      const q = p * 1.4 - k * 0.18;
      m.visible = q > 0 && q < 1;
      m.quaternion.copy(camera.quaternion);
      m.scale.setScalar(Math.max(0.01, (0.08 + q * (0.4 + hot * 0.7)) * s * 1.6));
      m.material.opacity = (1 - q) * 0.9;
    });
    if (r.word) {
      const sp = toScreen(r.p.x, r.p.y, r.p.z);
      r.word.style.left = `${sp.x - fr.left}px`; r.word.style.top = `${sp.y - fr.top - 30 - p * 20}px`;
      r.word.style.opacity = Math.max(0, 1 - p * 1.1);
    }
  }
}
// sparkles: a pool of points
const SPARKS = 320;
const sparkPos = new Float32Array(SPARKS * 3), sparkCol = new Float32Array(SPARKS * 3), sparks = [];
const sparkGeo = new THREE.BufferGeometry();
sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
sparkGeo.setAttribute('color', new THREE.BufferAttribute(sparkCol, 3));
const sparkPts = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ size: 0.09, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
sparkPts.frustumCulled = false; sparkPts.renderOrder = 11;
scene.add(sparkPts);
function burst(at, n, col) {
  const c = new THREE.Color(col);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1, v = 1.2 + Math.random() * 2.4, s = Math.sqrt(1 - u * u);
    sparks.push({ p: [at.x, at.y, at.z], v: [Math.cos(a) * s * v, u * v + 1.5, Math.sin(a) * s * v], t: 0, life: 0.6 + Math.random() * 0.6, c });
  }
  while (sparks.length > SPARKS) sparks.shift();
}
function updateSparks(dt) {
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i];
    s.t += dt; s.v[1] -= 5 * dt;
    for (let k = 0; k < 3; k++) s.p[k] += s.v[k] * dt;
    if (s.t > s.life) sparks.splice(i, 1);
  }
  for (let i = 0; i < SPARKS; i++) {
    const s = sparks[i];
    if (!s) { sparkPos[i * 3 + 1] = -99; continue; }
    sparkPos.set(s.p, i * 3);
    const a = 1 - s.t / s.life;
    sparkCol[i * 3] = s.c.r * a; sparkCol[i * 3 + 1] = s.c.g * a; sparkCol[i * 3 + 2] = s.c.b * a;
  }
  sparkGeo.attributes.position.needsUpdate = true; sparkGeo.attributes.color.needsUpdate = true;
}
// the hint's glow: a soft light where the owl is looking
function glowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 8, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,220,130,0.55)'); g.addColorStop(0.7, 'rgba(255,200,100,0.22)'); g.addColorStop(1, 'rgba(255,200,100,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), transparent: true, depthTest: false, blending: THREE.AdditiveBlending }));
glow.renderOrder = 9; glow.visible = false;
scene.add(glow);
// where the thing in hand will land
const landRing = new THREE.Mesh(new THREE.RingGeometry(0.7, 1, 32), new THREE.MeshBasicMaterial({ color: '#ffe08a', transparent: true, opacity: 0.7, depthTest: false, side: THREE.DoubleSide }));
landRing.rotation.x = -Math.PI / 2; landRing.renderOrder = 8; landRing.visible = false;
const dropLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineDashedMaterial({ color: '#ffe08a', dashSize: 0.08, gapSize: 0.06, transparent: true, opacity: 0.7, depthTest: false }));
dropLine.renderOrder = 8; dropLine.visible = false;
scene.add(landRing, dropLine);
// the owl's pick, outlined while you describe it
const pickBox = new THREE.BoxHelper(undefined, '#c8a0ff');
pickBox.material.depthTest = false; pickBox.renderOrder = 12; pickBox.visible = false;
scene.add(pickBox);

function updateLive(dt) {
  for (const L of live) {
    const t = anim + L.k, o = L.o;
    switch (o.userData.live) {
      case 'flame': o.scale.set(L.s.x * (1 + Math.sin(t * 17) * 0.08), L.s.y * (1 + Math.sin(t * 11) * 0.16 + Math.sin(t * 23) * 0.06), L.s.z); break;
      case 'bubble': case 'brew': o.position.y = L.y + ((t * 0.35) % 1) * 0.05; o.scale.setScalar(L.s.x * (0.6 + ((t * 0.35) % 1) * 0.6)); break;
      case 'firefly': o.position.y = L.y + Math.sin(t * 2.3) * 0.02; o.visible = Math.sin(t * 3.1) > -0.6; break;
      case 'twinkle': case 'moon': case 'swirl': o.scale.copy(L.s).multiplyScalar(1 + Math.sin(t * 3) * 0.08); break;
    }
  }
  fire.intensity = 5.5 + Math.sin(anim * 7) * 0.6 + Math.sin(anim * 13) * 0.3;
  owlBob = Math.max(0, owlBob - dt);
  const ob = owlModel.userData.body;
  ob.position.y = Math.abs(Math.sin(owlBob * 10)) * 0.06;
  ob.rotation.y = Math.sin(anim * 0.5) * 0.25;
  ob.scale.y = mode === 'pick' ? 0.92 : 1;
}

// ---------- each frame ----------
function update(dt) {
  anim += dt;
  study.step(dt);
  if (drag) aimHeld();
  syncModels();
  updateCharge(false);
  updateRipples(dt);
  updateSparks(dt);
  updateLive(dt);
  // the hint's glow
  const c = study.cur;
  glow.visible = !!(c && c.glow && mode === 'hunt');
  if (glow.visible) {
    const m = study.centre(c.kind), r = c.glow.r * (1 + Math.sin(anim * 2.4) * 0.05);
    glow.position.set(m.x + c.glow.dx, m.y + c.glow.dy, m.z + c.glow.dz);
    glow.scale.set(r * 2, r * 2, 1);
  }
  // the landing mark
  landRing.visible = dropLine.visible = false;
  if (drag) {
    const b = study.bodyOf(drag.kind), L = study.landing(b.position.x, b.position.y, b.position.z);
    if (L) {
      const s = Math.max(BODY[drag.kind].w, BODY[drag.kind].d) * 0.6;
      landRing.position.set(L.at[0], L.at[1] + 0.01, L.at[2]); landRing.scale.setScalar(s * (1 + Math.sin(anim * 6) * 0.06));
      landRing.material.color.set(L.on === 'floor' ? '#e8e0ff' : '#ffe08a');
      landRing.visible = true;
      const g = dropLine.geometry.attributes.position;
      g.setXYZ(0, b.position.x, b.position.y, b.position.z); g.setXYZ(1, ...L.at); g.needsUpdate = true;
      dropLine.computeLineDistances(); dropLine.visible = true;
    }
  }
  pickBox.visible = !!owlPick;
  if (owlPick) { pickBox.setFromObject(models.get(owlPick)); pickBox.material.opacity = 0.6 + Math.sin(anim * 6) * 0.3; pickBox.material.transparent = true; }
  if (!study.still()) dirty = true;
  if (dirty && (sinceSave += dt) > 5) persist();
  placeCamera();
  renderer.render(scene, camera);
}

// ---------- input ----------
const pointers = new Map();
let press = null, pinch = null, drag = null;
function pinchState() {
  const [a, b] = [...pointers.values()];
  return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
}
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) {
    if (drag) letGo();
    press = null;
    pinch = { ...pinchState(), dist: cam.dist, x: cam.x, y: cam.y };
    return;
  }
  if (pointers.size > 2) return;
  const hit = pickAt(e.clientX, e.clientY);
  const pan = e.button === 2 || e.button === 1 || e.shiftKey;
  press = { id: e.pointerId, sx: e.clientX, sy: e.clientY, hit, moved: false, pan, cam: { ...cam } };
});
canvas.addEventListener('pointermove', (e) => {
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && pointers.size === 2) {
    const p = pinchState(), k = (cam.dist * tanH() * 2) / cssH;
    cam.dist = pinch.dist * pinch.d / p.d;
    cam.x = pinch.x - (p.mx - pinch.mx) * k; cam.y = pinch.y + (p.my - pinch.my) * k;
    clampCam();
    return;
  }
  if (!press || press.id !== e.pointerId) {
    if (e.pointerType === 'mouse' && !drag) canvas.className = mode !== 'owl' && pickAt(e.clientX, e.clientY).kind ? 'grab' : '';
    return;
  }
  if (!press.moved && Math.hypot(e.clientX - press.sx, e.clientY - press.sy) > DRAG_PX) {
    press.moved = true;
    if (press.hit.kind && !press.pan && mode !== 'owl' && study.lift(press.hit.kind)) {
      drag = { kind: press.hit.kind, cx: e.clientX, cy: e.clientY };
      canvas.className = 'grabbing';
    }
  }
  if (!press.moved) return;
  if (drag) { drag.cx = e.clientX; drag.cy = e.clientY; dirty = true; return; }
  const dx = e.clientX - press.sx, dy = e.clientY - press.sy;
  if (press.pan) {
    const k = (cam.dist * tanH() * 2) / cssH;
    cam.x = press.cam.x - dx * k; cam.y = press.cam.y + dy * k;
  } else {
    cam.yaw = press.cam.yaw - dx * 0.005; cam.pitch = press.cam.pitch + dy * 0.004;
  }
  clampCam();
});
// the held thing follows the pointer: over whatever is under it, a little off its face
function aimHeld() {
  const h = pickAt(drag.cx, drag.cy, drag.kind);
  if (!h.point) return;
  const n = h.normal.clone().normalize(), e = reach(drag.kind);
  const up = n.y > 0.5;
  const p = h.point.clone().addScaledVector(n, up ? BODY[drag.kind].h / 2 + HOVER : e + 0.06);
  if (!up) p.y = Math.max(p.y, h.point.y);
  study.hold(p.x, p.y, p.z);
}
function letGo() { if (!drag) return; study.drop(); drag = null; canvas.className = ''; dirty = true; }
function release(e) {
  pointers.delete(e.pointerId);
  if (pinch) { if (pointers.size < 2) pinch = null; press = null; return; }
  if (!press || press.id !== e.pointerId) return;
  const p = press; press = null;
  if (drag) { letGo(); return; }
  if (e.type === 'pointercancel') return;
  if (!p.moved) tap(p.hit);
}
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(cam.dist * Math.exp(e.deltaY * 0.0015), e.clientX, e.clientY); }, { passive: false });
// zoom toward a screen point: the look-at point slides toward what is under it
function zoomAt(dist, cx, cy) {
  const before = cam.dist;
  cam.dist = clamp(dist, 2.4, cam.dist0);
  if (cx != null) {
    const h = pickAt(cx, cy), f = 1 - cam.dist / before;
    if (h.point && f > 0) { cam.x += (h.point.x - cam.x) * f; cam.y += (h.point.y - cam.y) * f; cam.z += (h.point.z - cam.z) * f * 0.5; }
  }
  if (cam.dist >= cam.dist0 - 0.01) { cam.z = LOOK.z; }
  clampCam();
}
function zoomStep(f) { const r = canvas.getBoundingClientRect(); zoomAt(cam.dist / f, r.left + r.width / 2, r.top + r.height / 2); }
function wholeRoom() { Object.assign(cam, { yaw: 0, pitch: PITCH0, x: LOOK.x, y: LOOK.y, z: LOOK.z, dist: cam.dist0 }); clampCam(); }

function tap(hit) {
  if (!hit.point) return;
  if (mode === 'hunt') { study.ping([hit.point.x, hit.point.y, hit.point.z], hit.kinds); return; }
  if (mode === 'pick' && hit.kind) { owlPick = hit.kind; askDescription(hit.kind); }
}

// ---------- the owl's turn ----------
function startSpy() {
  if (mode !== 'hunt') return;
  mode = 'pick'; owlPick = null; showClue(); owlTalk();
}
// Your turn is over (guessed, or skipped): the owl spies next, or the mess is done.
function endSpy() {
  mode = 'hunt'; owlPick = null; owlTalk();
  if (!study.cur && study.S.hunt.done.length < HUNT) { study.next(); persist(); }
  showClue();
  if (doneStars != null) { const st = doneStars; doneStars = null; setTimeout(() => huntDone(st), 400); }
}
function askDescription(kind) {
  dialog(`
    <h2>I spy…</h2>
    <p>Describe the <b>${nameOf(kind)}</b> for the owl, without saying what it is.</p>
    <form id="cs-spyform">
      <input type="text" id="cs-desc" autocomplete="off" placeholder="something shiny that…" maxlength="120" />
      <p class="muted">Colours, what it is made of, what it does, what shape it is: the owl knows a lot of words.</p>
      <div class="row"><button type="button" class="cs-btn" id="cs-spyback" style="background:var(--parch)">Pick another</button><button type="submit" class="cs-btn">Ask the owl</button></div>
    </form>`);
  const input = $('#cs-desc');
  setTimeout(() => input.focus(), 30);
  $('#cs-spyback').onclick = () => { closeDialog(); owlPick = null; };
  $('#cs-spyform').onsubmit = (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) { input.focus(); return; }
    closeDialog();
    owlGuess(kind, text);
  };
}
async function owlGuess(kind, text) {
  mode = 'owl'; showClue();
  const el = $('#cs-clue'), hint = $('#cs-hint');
  const say = (h, small = '') => { el.innerHTML = h; hint.textContent = small; el.classList.remove('fresh'); void el.offsetWidth; el.classList.add('fresh'); };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  say(`“I spy ${escapeHtml(text.replace(/^i spy\s*/i, ''))}”`, 'The owl is thinking…');
  owlTalk(true);
  await wait(1300);
  let ranked = study.guess(text).map((g) => g.kind);
  if (!ranked.length) ranked = study.S.items.map((x) => x.kind).sort(() => Math.random() - 0.5);
  let got = false;
  for (let i = 0; i < Math.min(OWL_GUESSES, ranked.length); i++) {
    const g = ranked[i];
    ripple(study.centre(g), 'owl'); sfx('owlping'); owlTalk();
    say(i === 0 ? `Hoo… is it the <em>${nameOf(g)}</em>?` : `Then is it the <em>${nameOf(g)}</em>?`, `Guess ${i + 1} of ${OWL_GUESSES}`);
    await wait(1500);
    if (g === kind) { got = true; break; }
    sfx('wrong');
    await wait(500);
  }
  if (got) { burst(study.centre(kind), 30, '#c8a0ff'); sfx('found'); say('Hoo-hoo! I got it!', `It was the ${nameOf(kind)}. Try a trickier clue next time.`); }
  else { sfx('fanfare'); say('You got me!', `It was the ${nameOf(kind)}. I would never have guessed.`); }
  study.spyRound(got);
  await wait(2800);
  endSpy();
}
const escapeHtml = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// ---------- dialogs ----------
function dialog(html) { $('#cs-card').innerHTML = html; $('#cs-dialog').hidden = false; }
function closeDialog() { $('#cs-dialog').hidden = true; }
$('#cs-dialog').addEventListener('click', (e) => { if (e.target.id === 'cs-dialog' && mode !== 'pick') closeDialog(); });
function howTo() {
  dialog(`
    <h2>The Wizard's Muddle</h2>
    <p>The cat has been in the wizard's study again. The owl on its perch has spotted something in the mess and will give you a riddle for it.</p>
    <ul>
      <li><b>Tap the thing</b> you think it means.</li>
      <li>Tap anywhere else and the <b>detector beeps</b>: faster, higher and warmer in colour the nearer you are. It holds five pings and refills by itself.</li>
      <li>Things <b>hide under and behind other things</b>. Pick them up and move them aside to look.</li>
      <li><b>Put things away</b> wherever you like: carry a thing over a shelf, the window sill, the desk or a bookcase top and let go. It falls and tumbles where it lands, so balance it well. A ring shows where it will drop.</li>
      <li><b>Hint</b> gives a plainer clue, then shows roughly where to look.</li>
      <li><b>Turns go back and forth.</b> Once you find the owl's thing, it is your turn: pick a thing, describe it, and see if the owl can guess (it covers its eyes while you choose). Then the owl spies again.</li>
      <li><b>Drag the room</b> to look round it, and zoom with the wheel, a pinch, or the + and − buttons. Two fingers, or the right mouse button, slide the view.</li>
    </ul>
    <p class="muted">There is no timer. Take as long as you like.</p>
    <div class="row"><button type="button" class="cs-btn" id="cs-ok">Let's look</button></div>`);
  $('#cs-ok').onclick = () => { seenHelp.set(true); closeDialog(); };
}
function huntDone(stars) {
  if (!$('#cs-dialog').hidden) return;
  const n = study.putAway();
  dialog(`
    <h2>All eight found!</h2>
    <p class="stars">${'★'.repeat(Math.round(stars / HUNT))}${'☆'.repeat(3 - Math.round(stars / HUNT))}</p>
    <p>${stars} of ${HUNT * 3} stars. ${n === THINGS.length ? 'And the study is spotless.' : `${THINGS.length - n} things are still on the floor.`}</p>
    <div class="row"><button type="button" class="cs-btn" id="cs-keep" style="background:var(--parch)">Keep tidying</button><button type="button" class="cs-btn" id="cs-again">Let the cat in</button></div>`);
  $('#cs-keep').onclick = closeDialog;
  $('#cs-again').onclick = () => { closeDialog(); newMess(); };
}
function spotless() {
  if (!$('#cs-dialog').hidden) return;
  dialog(`
    <h2>Spotless!</h2>
    <p>All ${THINGS.length} things are off the floor and put away. The owl is very impressed.</p>
    <div class="row"><button type="button" class="cs-btn" id="cs-keep" style="background:var(--parch)">Admire it</button><button type="button" class="cs-btn" id="cs-again">Let the cat in</button></div>`);
  $('#cs-keep').onclick = closeDialog;
  $('#cs-again').onclick = () => { closeDialog(); newMess(); };
}
function newMess() {
  if (drag) { study.drop(); drag = null; }
  mode = 'hunt'; owlPick = null; doneStars = null;
  clearTimeout(nextTimer);
  const s = newSeed();
  writeSeed(s);
  sfx('cat');
  study.newMess(s);
  study.next();
  toast('The cat has been in again…');
  persist();
}

// ---------- buttons ----------
$('#cs-hintbtn').onclick = () => study.hint();
$('#cs-cancel').onclick = endSpy;
$('#cs-spy').onclick = startSpy;
$('#cs-mess').onclick = newMess;
$('#cs-howto').onclick = howTo;
$('#cs-zin').onclick = () => zoomStep(1.4);
$('#cs-zout').onclick = () => zoomStep(1 / 1.4);
$('#cs-zhome').onclick = wholeRoom;
const soundBtn = $('#cs-sound');
const showSound = () => { soundBtn.innerHTML = `♪ <span class="lg">Sound ${audio.on ? 'on' : 'off'}</span>`; soundBtn.style.opacity = audio.on ? 1 : 0.6; };
soundBtn.onclick = () => { audio.toggle(); showSound(); };
showSound();
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if (e.key === 'Escape') { if (!$('#cs-dialog').hidden && mode !== 'pick') closeDialog(); else if (mode === 'pick') endSpy(); }
  if (e.key === '+' || e.key === '=') zoomStep(1.4);
  if (e.key === '-') zoomStep(1 / 1.4);
  if (e.key === '0') wholeRoom();
  const k = (cam.dist * tanH() * 2) / 12;
  if (e.key === 'ArrowLeft') { cam.x -= k; clampCam(); }
  if (e.key === 'ArrowRight') { cam.x += k; clampCam(); }
  if (e.key === 'ArrowUp') { cam.y += k; clampCam(); }
  if (e.key === 'ArrowDown') { cam.y -= k; clampCam(); }
});
window.addEventListener('resize', fit);
window.addEventListener('pagehide', persist);
document.addEventListener('visibilitychange', () => { if (document.hidden) persist(); });

// ---------- start ----------
fit();
syncModels();
if (!study.cur && study.S.hunt.done.length < HUNT) study.next();
showClue(); updateHud();
persist();
frameLoop(update).start();
// fit again once the page has laid out and its fonts have come (the bars' heights set the framing)
requestAnimationFrame(() => requestAnimationFrame(fit));
if (document.fonts) document.fonts.ready.then(fit);
if (!seenHelp.get()) howTo();

expose('__study', {
  get S() { return study.S; },
  get study() { return study; },
  get mode() { return mode; },
  get cam() { return cam; },
  camera, scene, models, toScreen, pickAt, startSpy, newMess, owlGuess, wholeRoom,
  ready: () => true,
  // settle the physics at once (tests and screenshots)
  settle: (s = 8) => { const ok = study.settle(s); syncModels(); return ok; },
  text: () => JSON.stringify({ seed: study.S.seed, mode, cur: study.cur, done: study.S.hunt.done.length, putAway: study.putAway(), charge: +study.S.charge.toFixed(2), still: study.still(), cam }),
});
