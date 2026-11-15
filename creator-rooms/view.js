/* Creator Rooms: the screen.

   Two modes over one three.js scene. Build: an orbit camera over the baseplate, a ghost
   piece that follows the pointer, the strip of pieces, and walls cut to knee height so
   the rooms show. Walk: the figure in the gatehouse, a camera over its shoulder (or its
   own eyes), keys or the touch stick to walk, drag to look. The rules are sim.js; this
   file draws them, turns input into sim verbs, saves, and shares the castle as a link. */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { createCastle, decode, GRID, CELL } from './sim.js';
import { PIECES, PALETTE, footprint, DIRS } from './pieces.js';
import * as models from './models.js';
import { store } from '../lib/save.js';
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

const $ = (id) => document.getElementById(id);
const canvas = $('screen'), stage = $('stage');
const save = store('creator-rooms-save-v1', { was: ['creator-rooms-save-v1'] });
const audio = createAudio('creator-rooms-sound');

// A finger on the glass (or any touch screen) sets <html class="has-touch">, which shows
// the stick and switches building to tap-to-show, tap-again-to-place.
const root = document.documentElement;
if (window.matchMedia && matchMedia('(any-pointer: coarse)').matches) root.classList.add('has-touch');
addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') root.classList.add('has-touch'); }, true);
const touchy = () => root.classList.contains('has-touch');

// ---------- the castle: from a link, or the save ----------
function linkBuild() {
  const m = /(?:^|[#&])build=([0-9a-z]*)/.exec(location.hash);
  return m ? decode(m[1]) : null;
}
let shared = linkBuild();
const sim = createCastle({ saved: shared ? { pieces: shared } : save.load(), on: event });
$('lr-shared').hidden = !shared;

// ---------- the scene ----------
let renderer = null;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true }); } catch (e) { $('lr-oops').hidden = false; }
const scene = new THREE.Scene();
scene.background = new THREE.Color(models.PAL.sky);
scene.fog = new THREE.Fog(models.PAL.sky, 120, 260);
const camera = new THREE.PerspectiveCamera(FOV_BUILD, 1, 0.05, 1000);
scene.add(new THREE.HemisphereLight('#f4f8ff', '#8a9a70', 1.6));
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
controls.target.set(0, 0, 10);             // near the gatehouse, where building starts
camera.position.set(18, 30, 42);
controls.update();

// ---------- state ----------
const ui = {
  mode: 'build',                 // 'build' | 'walk'
  tool: 'place',                 // 'place' | 'delete'
  piece: 'corridor', r: 0,
  hover: null,                   // the cell under the pointer or last tapped: { x, z }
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
  ghost = models.ghost(ui.piece);
  ghost.visible = false;
  world.add(ghost);
}
makeGhost();

// ---------- events from the sim ----------
function event(name, data) {
  if (name === 'place') { sfx('clack'); adopt(); }
  else if (name === 'remove') { sfx('pop'); adopt(); }
  else if (name === 'undo') { sfx('pop'); adopt(); }
  else if (name === 'blocked') { sfx('nope'); toast(data.why === 'taken' ? 'Something is already there' : data.why === 'off the plate' ? 'That runs off the plate' : data.why); }
}

// Changing a castle opened from a link makes it yours: it is saved from then on.
function adopt() {
  if (shared) { shared = null; $('lr-shared').hidden = true; history.replaceState(null, '', location.pathname + location.search); }
  persist();
}
function persist() { if (!shared) save.save(sim.save()); }

// ---------- sound ----------
function sfx(name) {
  if (name === 'clack') { audio.noise({ dur: 0.05, vol: 0.12, filter: 'bandpass', freq: 2400, q: 2 }); audio.tone({ freq: 520, to: 380, dur: 0.07, type: 'triangle', vol: 0.05 }); }
  else if (name === 'pop') audio.tone({ freq: 300, to: 520, dur: 0.09, type: 'triangle', vol: 0.05 });
  else if (name === 'nope') audio.tone({ freq: 180, to: 140, dur: 0.14, type: 'square', vol: 0.025 });
  else if (name === 'step') audio.noise({ dur: 0.045, vol: 0.035, filter: 'lowpass', freq: 700, q: 0.7 });
  else if (name === 'mode') audio.tone({ freq: 440, to: 660, dur: 0.12, type: 'sine', vol: 0.05 });
}

let toastTimer = 0;
function toast(text) {
  const t = $('lr-toast');
  t.textContent = text; t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 1600);
}

// ---------- the castle meshes ----------
function rebuild() {
  if (builtVersion === sim.S.version && castle) return;
  if (castle) { world.remove(castle.group); castle.dispose(); }
  castle = models.buildCastle(sim.layout(), sim.pieces);
  world.add(castle.group);
  builtVersion = sim.S.version;
  cutKey = '';
  $('btn-undo').disabled = !sim.canUndo();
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
      let up = ui.walls === 'full';
      if (!up && e.out) {
        const ox = e.axis === 'v' ? e.out : 0, oz = e.axis === 'h' ? e.out : 0;
        up = (ox * lx + oz * lz) / n > 0.25;
      }
      down.push(!up);
    }
  } else {
    const P = sim.player;
    for (const e of L.edges) {
      if (ui.view === 'first') { down.push(false); continue; }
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
function icon(t) {
  const cells = footprint(t, 0, 0, 0);
  const w = Math.max(...cells.map((c) => c.x)) + 1, h = Math.max(...cells.map((c) => c.z)) + 1, s = 10, n = Math.max(w, h) * s;
  let svg = `<svg viewBox="-2 -2 ${n + 4} ${n + 4}" aria-hidden="true">`;
  const ox = (n - w * s) / 2, oy = (n - h * s) / 2;
  for (const c of cells) svg += `<rect x="${ox + c.x * s}" y="${oy + c.z * s}" width="${s}" height="${s}" fill="#d8bd84"/>`;
  for (const c of cells) for (let d = 0; d < 4; d++) {
    if (cells.some((o) => o.x === c.x + DIRS[d][0] && o.z === c.z + DIRS[d][1])) continue;
    const x0 = ox + c.x * s, y0 = oy + c.z * s;
    const ends = [[x0, y0, x0 + s, y0], [x0 + s, y0, x0 + s, y0 + s], [x0, y0 + s, x0 + s, y0 + s], [x0, y0, x0, y0 + s]][d];
    if (c.doors.includes(d)) {   // a wall with a gap in the middle
      const [a, b, c2, e] = ends, mx = (a + c2) / 2, my = (b + e) / 2, gx = (c2 - a) * 0.22, gy = (e - b) * 0.22;
      svg += `<path d="M${a} ${b}L${mx - gx} ${my - gy}M${mx + gx} ${my + gy}L${c2} ${e}" stroke="#5d636a" stroke-width="2.4" stroke-linecap="square"/>`;
    } else svg += `<path d="M${ends[0]} ${ends[1]}L${ends[2]} ${ends[3]}" stroke="#5d636a" stroke-width="2.4" stroke-linecap="square"/>`;
  }
  return svg + '</svg>';
}
for (const t of PALETTE) {
  const b = document.createElement('button');
  b.className = 'lr-piece'; b.dataset.piece = t;
  b.innerHTML = icon(t) + `<span>${PIECES[t].name}</span>`;
  b.title = `${PIECES[t].name} (${PALETTE.indexOf(t) + 1})`;
  b.addEventListener('click', () => pick(t));
  $('lr-pieces').appendChild(b);
}
function pick(t) {
  ui.piece = t; ui.tool = 'place';
  makeGhost();
  syncStrip();
  placeGhost();
}
function rotate() { ui.r = (ui.r + 1) & 3; placeGhost(); sfx('pop'); }
function setTool(tool) { ui.tool = tool; syncStrip(); placeGhost(); }
function syncStrip() {
  for (const b of document.querySelectorAll('.lr-piece')) b.setAttribute('aria-pressed', String(ui.tool === 'place' && b.dataset.piece === ui.piece));
  $('btn-delete').setAttribute('aria-pressed', String(ui.tool === 'delete'));
  $('btn-undo').disabled = !sim.canUndo();
}
$('btn-rotate').addEventListener('click', rotate);
$('btn-delete').addEventListener('click', () => setTool(ui.tool === 'delete' ? 'place' : 'delete'));
$('btn-undo').addEventListener('click', () => { sim.undo(); syncStrip(); });
syncStrip();

// Put the ghost (or the remove marker) on ui.hover, tinted by whether it fits.
function placeGhost() {
  const h = ui.hover, show = ui.mode === 'build' && h;
  ghost.visible = !!show && ui.tool === 'place';
  marker.visible = false;
  if (!show) return;
  if (ui.tool === 'place') {
    ghost.position.set((h.x + 0.5) * CELL, 0, (h.z + 0.5) * CELL);
    ghost.rotation.y = -ui.r * Math.PI / 2;
    const f = sim.fits(ui.piece, h.x, h.z, ui.r);
    models.tintGhost(ghost, !f.ok ? models.PAL.ghostBad : f.joins ? models.PAL.ghostOk : models.PAL.ghostLoose);
  } else {
    const i = sim.pieceAt(h.x, h.z);
    if (i < 0 || PIECES[sim.pieces[i].t].fixed) return;
    const cells = footprint(sim.pieces[i].t, sim.pieces[i].x, sim.pieces[i].z, sim.pieces[i].r);
    const xs = cells.map((c) => c.x), zs = cells.map((c) => c.z);
    const x0 = Math.min(...xs), x1 = Math.max(...xs) + 1, z0 = Math.min(...zs), z1 = Math.max(...zs) + 1;
    marker.scale.set((x1 - x0) * CELL + 0.3, 3.4, (z1 - z0) * CELL + 0.3);
    marker.position.set((x0 + x1) / 2 * CELL, 1.7, (z0 + z1) / 2 * CELL);
    marker.visible = true;
  }
}

// What a tap on a cell does. A mouse places (or removes) at once, since the ghost has been
// following it; a finger or pen first shows the ghost there, and a second tap places it.
function tapCell(x, z, direct = !touchy()) {
  const same = ui.hover && ui.hover.x === x && ui.hover.z === z;
  ui.hover = { x, z };
  if (direct || same) {
    if (ui.tool === 'place') sim.place(ui.piece, x, z, ui.r);
    else sim.removeAt(x, z);
    syncStrip();
  }
  placeGhost();
}

// ---------- pointer input ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
function cellUnder(e) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  if (!ray.ray.intersectPlane(ground, hit)) return null;
  const x = Math.floor((hit.x + HALF) / CELL), z = Math.floor((hit.z + HALF) / CELL);
  return x >= 0 && z >= 0 && x < GRID && z < GRID ? { x, z } : null;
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
  if (e.pointerType === 'mouse' && !p) { ui.hover = cellUnder(e); placeGhost(); }
});
canvas.addEventListener('pointerup', (e) => {
  const p = presses.get(e.pointerId);
  presses.delete(e.pointerId);
  if (!p || ui.mode !== 'build' || presses.size) return;
  if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > TAP_PX || p.moved > TAP_PX || performance.now() - p.t > TAP_MS) return;
  if (e.button > 0) return;
  const c = cellUnder(e);
  if (c) tapCell(c.x, c.z, e.pointerType === 'mouse');
});
canvas.addEventListener('pointercancel', (e) => presses.delete(e.pointerId));
canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && ui.mode === 'build') { ui.hover = null; placeGhost(); } });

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
  if (ui.mode === 'walk' && ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { ui.keys.add(k); e.preventDefault(); return; }
  if (k === 'enter' || (k === 'escape' && ui.mode === 'walk')) { setMode(ui.mode === 'build' ? 'walk' : 'build'); e.preventDefault(); return; }
  if (k === 'v' && ui.mode === 'walk') { toggleView(); return; }
  if (ui.mode !== 'build') return;
  if ((e.ctrlKey || e.metaKey) && k === 'z') { sim.undo(); syncStrip(); e.preventDefault(); return; }
  if (k === 'r') rotate();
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
  presses.clear(); ui.keys.clear();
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
  sim.load(own && Array.isArray(own.pieces) ? own.pieces : []);
  sim.enter();
  $('lr-shared').hidden = true;
  syncStrip();
});
function syncSound() { $('sound-state').textContent = audio.on ? 'on' : 'off'; $('btn-sound').setAttribute('aria-pressed', String(audio.on)); }
$('btn-sound').addEventListener('click', () => { audio.toggle(); syncSound(); });
syncSound();
$('btn-help').addEventListener('click', () => { $('help').hidden = false; });
$('help').addEventListener('click', (e) => { if (e.target === $('help') || e.target.closest('.close')) $('help').hidden = true; });

// ---------- the loop ----------
let stepAcc = 0, saveAcc = 0, lastWalked = sim.player.walked, gait = 0;
function step(dt) {
  if (ui.mode !== 'walk') return;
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
  three: { renderer, scene, camera, controls, world, hero },
  get castle() { return castle; },
  draw, step, pick, rotate, setTool, setMode, tapCell, toggleView, toggleWalls,
  text: () => JSON.stringify({ mode: ui.mode, tool: ui.tool, piece: ui.piece, r: ui.r, ...JSON.parse(sim.text()) }),
});
