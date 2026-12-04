/* Donut Works: the screen. The factory as a little three.js diorama, seen from about 55
   degrees up, that turns in quarter steps, zooms and pans, with one button that looks
   straight down for reading the line (models.js builds every mesh). Around it, the same
   side panel, bench and overlays as before, and the labels that float over the floor.
   The rules are in sim.js. */

import * as THREE from 'three';
import {
  COLS, ROWS, DX, DY, T, BELT_SPEED, START_CASH, CASH_FLOOR, SPECIAL_FROM_LEVEL, STUCK_AFTER, USE_WINDOW, SIM_STEP,
  GLAZES, FILLINGS, TOPS, MYSTERIES, RECIPES, VALUE, BATCHES, MACHINES, BELT_COST, RAMP_COST, BRIDGE_GAP, LEVELS, SHELVES, SHELF_CAP, SHELF_RESTOCK, SHELF_OF, ANIMALS, FLOOR_COST,
  MODULE_BOOST, MAX_BOOSTS, REP_PER_ORDER, HATCH_SPAN, BOUNDS,
  levelDef, recipeValue, procTime, refundOf, goalDone, HARD_BLOCK, blockText, bendGeom, createFactory, shelfDef, isModule, isShelf, hatchSlots,
} from './sim.js';
import * as MD from './models.js';
import { IMG, TOP_ART, spriteUrl, drawDonut, picturesReady, onPictures } from './paint.js';
import { store } from '../lib/save.js';
import { createAudio } from '../lib/audio.js';
import { frameLoop } from '../lib/loop.js';
import { expose } from '../lib/debug.js';

// ---------- constants ----------
const save = store('donut-works-save-v4', { was: ['donut-works-save-v3', 'donut-works-save-v2', 'donut-works-save-v1'] });
const audio = createAudio('donut-works-sound', false);
const PITCH = 55 * Math.PI / 180, PITCH_TOP = 89.5 * Math.PI / 180, PITCH_LOW = 25 * Math.PI / 180;
const TILT_PER_PX = 0.006;   // radians of tilt for each pixel of a right-drag
const FOV = 30;
const ZOOM_MIN = 0.3, ZOOM_MAX = 1.5;
const DIR_NAME = ['east', 'south', 'west', 'north'];
// a touch screen at all (a Surface with its keyboard on still counts): the words say tap, not keys
const TOUCH = matchMedia('(any-pointer: coarse)').matches;

// ---------- view state ----------
let speed = 1, tool = null, toolDir = 0, selected = null, hover = null, hoverAny = null, hoverHatch = false, painting = false, lastPaint = null, drag = null;
let floats = [], tab = 'build';
let hudCache = '';
let dirtyUI = true;
const dirty = () => { dirtyUI = true; };

const f = createFactory({ saved: save.load(), on: onEvent });
function onEvent(ev, d) {
  if (ev === 'changed') { dirtyUI = true; layoutCheck = true; }
  else if (ev === 'sfx') sfx(d);
  else if (ev === 'note') note(d.text, d.c, d.r, d.col, d.life);
  else if (ev === 'refund') floatAt(d.c, d.r, `${pence(d.amount)} back`, { col: '#8a6d2f', life: 1.3, dy: -20 });
  else if (ev === 'sale') {
    floatAt(d.c, d.r, `+${pence(d.total)}`, { col: d.good ? '#3f7a2a' : '#b8483a', life: 1.4, dy: -14 });
    floatAt(d.c, d.r, d.quip, { col: '#3b2a24', life: 1.9, dy: -40, bubble: true, delay: 0.25 });
    if (d.it) { caseLog.unshift(d.it); caseLog.length = Math.min(caseLog.length, 8); caseDirty = true; }
    if (!d.boxed) hop = 0.35;
    sfx(d.good ? 'sell' : 'meh');
  } else if (ev === 'level-up') { save.save(f.serialize()); showLevelUp(d); renderSide(); shopDirty = true; }
  else if (ev === 'shelf') { save.save(f.serialize()); showShelf(d); renderSide(); }
  else if (ev === 'floor') { save.save(f.serialize()); roomsDirty = true; }
}
function note(text, c, r, col, life) { floatAt(c, r, text, { col: col || '#3b2a24', life: life || 1.6, dy: -60 }); }

// ---------- money ----------
const money = (p) => `${p < 0 ? '-' : ''}£${(Math.abs(p) / 100).toFixed(2)}`;
const pence = (p) => (Math.abs(p) >= 100 ? money(p) : `${p}p`);
const $ = (id) => document.getElementById(id);

function unlockChips(u) {
  const chips = [];
  for (const m of u.machines || []) chips.push(`<span class="chip"><span class="em">${icoImg(m)}</span>${MACHINES[m].name}</span>`);
  for (const g of u.glazes || []) chips.push(`<span class="chip"><span class="sw" style="background:${GLAZES[g].col}"></span>${GLAZES[g].name}</span>`);
  for (const fl of u.fillings || []) chips.push(`<span class="chip"><span class="sw" style="background:${FILLINGS[fl].col}"></span>${FILLINGS[fl].name}</span>`);
  for (const t of u.tops || []) chips.push(`<span class="chip"><span class="em">${topIco(t)}</span>${TOPS[t].name}</span>`);
  return chips;
}
function pauseFor(fn) {
  const resume = speed || 1;
  speed = 0; syncSpeedButtons();
  return () => { speed = resume; syncSpeedButtons(); if (fn) fn(); };
}
function showLevelUp(L) {
  const chips = unlockChips(L.unlock || {});
  const next = levelDef(f.level);
  let html = `<p>${L.who} is delighted. Order filled, and the shop's reputation goes up by <b>${REP_PER_ORDER} stars</b>.</p><div class="big-money">+${money(L.bonus)}</div>`;
  if (chips.length) html += `<p>New in the build tab:</p><div class="unlocks">${chips.join('')}</div>`;
  if (next) html += `<p><b>Next order — ${next.name}.</b> ${next.who} says: <i>${next.blurb}</i></p>`;
  else html += `<p><b>That is every order filled.</b> The factory is yours now. The regulars keep coming, the recipe book still has gaps, and there is always a sillier donut.</p>`;
  overlay(`Order filled: ${L.name}`, html, [{ label: 'Back to work', primary: true, fn: pauseFor() }]);
}
function showShelf(sh) {
  const type = MACHINES[sh.type];
  const chips = unlockChips(sh.unlock || {}), helpers = unlockChips({ machines: sh.helpers });
  const html = `<p>Word has got round: the shop has <b>★${f.rep}</b>, and the suppliers will fit you a <b>${type.name}</b> (${money(type.cost)}). Stand one anywhere on the floor and these are yours to use; it restocks itself, and a busy line may want two.</p><div class="unlocks">${chips.join('')}</div>${helpers.length ? `<p>And new in the build tab:</p><div class="unlocks">${helpers.join('')}</div>` : ''}`;
  // an order filled at the same moment has its own card; this one waits behind it
  const show = () => overlay(`${sh.name} is ready to build`, html, [{ label: 'Back to work', primary: true, fn: pauseFor() }]);
  if ($('overlay').hidden) show(); else setTimeout(function wait() { if ($('overlay').hidden) show(); else setTimeout(wait, 400); }, 400);
}

// ---------- the scene ----------
const canvas = $('floor');
const wrap = $('canvas-wrap');
let renderer = null;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
} catch (e) {
  wrap.insertAdjacentHTML('beforeend', '<p class="no-gl">This browser could not start WebGL, which the factory needs to draw itself.</p>');
}
if (renderer) {
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
}
const scene = new THREE.Scene();
scene.background = new THREE.Color('#f3e8d8');
const camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 200);
scene.add(new THREE.HemisphereLight('#fff8ee', '#c9a27e', 1.25));
const sun = new THREE.DirectionalLight('#fff1dc', 2.1);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
// The sun stays put over the middle of the whole building, its shadow box covering every
// room and the shop. It used to follow the camera, and every pan slid the shadow map across
// the floor, so shadow edges (the bottoms of the walls most of all) crawled as you moved.
const SUN_AT = new THREE.Vector3((BOUNDS.c0 + BOUNDS.c1) / 2 + 1, 0, (BOUNDS.r0 + BOUNDS.r1) / 2 + 1);
Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 80 });
sun.position.set(SUN_AT.x - 7, 16, SUN_AT.z + 9);
sun.target.position.copy(SUN_AT);
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target);
sun.target.updateMatrixWorld();
const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ color: '#f1e6d4', roughness: 1 }));
ground.rotation.x = -Math.PI / 2; ground.position.y = -0.012; ground.receiveShadow = true;
scene.add(ground);
const roomLayer = new THREE.Group(), beltLayer = new THREE.Group(), machineLayer = new THREE.Group(), itemLayer = new THREE.Group();
const ghostLayer = new THREE.Group(), markLayer = new THREE.Group(), shopLayer = new THREE.Group();
scene.add(roomLayer, beltLayer, machineLayer, itemLayer, ghostLayer, markLayer, shopLayer);
const centre = (c, r) => new THREE.Vector3(c + 0.5, 0, r + 0.5);

// ---------- floor, walls, hatch and shop ----------
// Rebuilt when the floor grows or the hatch moves. The shop stands outside the hatch, on any
// outside edge: `hatchFrame` turns the hatch's own frame (x out through it, z along its
// slots) into the floor's.
let roomsDirty = true, shopDirty = true, caseDirty = true, refit = true, hop = 0;
const caseLog = [];
let hatchGroup = null, shopGroup = null, animals = [];
function hatchFrame(h) {
  const o = new THREE.Object3D();
  if (h.d === 0) { o.position.set(h.c + 1, 0, h.r); o.rotation.y = 0; }
  else if (h.d === 2) { o.position.set(h.c, 0, h.r + HATCH_SPAN); o.rotation.y = Math.PI; }
  else if (h.d === 1) { o.position.set(h.c + HATCH_SPAN, 0, h.r + 1); o.rotation.y = -Math.PI / 2; }
  else { o.position.set(h.c, 0, h.r); o.rotation.y = Math.PI / 2; }
  o.updateMatrixWorld();
  return o;
}
function buildRooms() {
  roomLayer.clear();
  roomLayer.add(MD.floorModel(f.cells));
  roomLayer.add(MD.wallsModel((c, r) => f.isOpen(c, r), f.cells, f.hatch));
  const fr = hatchFrame(f.hatch);
  hatchGroup = MD.hatchModel(false);
  hatchGroup.position.copy(fr.position); hatchGroup.rotation.copy(fr.rotation);
  hatchGroup.traverse((o) => { o.userData.hatch = true; });
  roomLayer.add(hatchGroup);
  roomsDirty = false; shopDirty = true; layoutCheck = true; caseDirty = true;
}
function buildShop() {
  shopLayer.clear();
  const fr = hatchFrame(f.hatch);
  shopGroup = MD.shopModel();
  shopGroup.position.copy(fr.position); shopGroup.rotation.copy(fr.rotation);
  shopLayer.add(shopGroup);
  // who is at the counter: whoever gave the order, holding its slip, and the regular
  animals = [];
  const L = levelDef(f.level);
  const spec = currentSpecial();
  const who = [];
  if (L) who.push({ id: L.animal, role: 'order' });
  if (spec && f.special.who && (!L || f.special.who !== L.animal)) who.push({ id: f.special.who, role: 'regular' });
  who.forEach((w, i) => {
    const a = MD.animalModel(w.id);
    a.userData.slip.visible = w.role === 'order';
    a.position.set(1.15 + i * 0.2, 0, HATCH_SPAN / 2 + (who.length > 1 ? (i ? 0.6 : -0.5) : 0));
    a.rotation.y = Math.PI;
    shopGroup.add(a);
    animals.push({ g: a, ...w });
  });
  shopDirty = false; caseDirty = true;
  labelsDirty = true;
}
function fillCase() {
  if (!shopGroup) return;
  const cs = shopGroup.userData.case;
  for (const ch of [...cs.children]) if (ch.userData.sold) cs.remove(ch);
  caseLog.forEach((it, i) => {
    const m = MD.itemModel(it, 0.62);
    m.position.set(-0.16 + (i % 2) * 0.3, i < 4 ? 0.36 : 0.56, -0.27 + Math.floor((i % 4) / 2) * 0.5 + (i % 2) * 0.05);
    m.userData.sold = true;
    cs.add(m);
  });
  caseDirty = false;
}

// ---------- belts and machines ----------
// Rebuilt when the layout changes, which is less often than 'changed' fires (every sale
// fires it), so the layout is boiled down to a string and compared.
let layoutCheck = true, layoutKey = '';
const beltMeshes = new Map(), machineMeshes = new Map();
function layoutString() {
  const h = f.hatch;
  return `${h.c},${h.r},${h.d}|${f.floorSize}|` + f.tiles().map(({ c, r, t }) => (t.kind === 'belt'
    ? `${c},${r}b${t.dir}${t.lift || ''}`
    : `${c},${r}m${t.type}${t.dir}${t.cfg || ''}`)).join(';');
}
// how far a belt runs on under the machine (or through the hatch) at its front and back
function beltUnder(c, r, dir, bend) {
  const reach = (cc, rr) => {
    const t = f.at(cc, rr);
    if (!t || t.kind !== 'machine') return 0;
    return t.type === 'bin' ? 0.08 : MACHINES[t.type].module ? 0 : 0.17;
  };
  const back = bend == null ? dir : bend;
  const intoHatch = f.isHatch(c + DX[dir], r + DY[dir], dir);
  return { front: intoHatch ? 0.32 : reach(c + DX[dir], r + DY[dir]), back: reach(c - DX[back], r - DY[back]) };
}
function rampInfo(c, r, t) {
  if (!t.lift) return null;
  if (t.lift === 'down') return { lift: 'down' };
  const p = f.rampAt(c, r);
  return { lift: 'up', gap: p ? p.gap : null };
}
function shapeNow(c, r) {
  const bend = f.bendAt(c, r), fork = f.forkAt(c, r), merge = f.mergeAt(c, r);
  return fork ? { fork } : merge ? { merge } : bend != null ? { bend } : {};
}
function rebuildLayout() {
  const key = layoutString();
  layoutCheck = false;
  if (key === layoutKey) return;
  layoutKey = key;
  ghostKey = '';
  // belts: all of them, their shapes depend on their neighbours
  beltLayer.clear(); beltMeshes.clear();
  for (const { c, r, t } of f.tiles()) {
    if (t.kind !== 'belt') continue;
    const sh = shapeNow(c, r);
    const g = MD.beltModel(t.dir, sh, beltUnder(c, r, t.dir, sh.bend), false, rampInfo(c, r, t));
    g.position.copy(centre(c, r));
    g.userData.tile = { c, r };
    beltLayer.add(g); beltMeshes.set(`${c},${r}`, g);
  }
  // machines: only the ones that changed
  const seen = new Set();
  for (const { c, r, t } of f.tiles()) {
    if (t.kind !== 'machine') continue;
    const k = `${c},${r}`;
    seen.add(k);
    const links = isModule(t.type) ? moduleLinkDirs(c, r, t) : [];
    const sig = `${t.type}|${t.cfg || ''}|${links.join('')}`;
    let e = machineMeshes.get(k);
    if (!e || e.sig !== sig) {
      if (e) machineLayer.remove(e.g);
      const g = MD.machineModel(t.type, t.cfg);
      if (links.length) g.add(MD.moduleLinks(links));
      g.position.copy(centre(c, r));
      g.traverse((o) => { o.userData.tile = { c, r }; });
      machineLayer.add(g);
      e = { g, sig };
      machineMeshes.set(k, e);
    }
    e.g.userData.turn.rotation.y = -t.dir * Math.PI / 2;
  }
  for (const [k, e] of machineMeshes) if (!seen.has(k)) { machineLayer.remove(e.g); machineMeshes.delete(k); }
  labelsDirty = true;
}
function moduleLinkDirs(c, r, t) {
  const kind = MACHINES[t.type].module, out = [];
  for (let d = 0; d < 4; d++) {
    const n = f.at(c + DX[d], r + DY[d]);
    if (n && n.kind === 'machine' && n.type === kind) out.push(d);
  }
  return out;
}
function machineBusy(m) {
  const def = MACHINES[m.type];
  return !!m.cur || (!!def.source && f.cash > CASH_FLOOR && !m.outBuf);
}

// ---------- donuts ----------
// Each donut on the floor keeps one model while it exists (keyed by the sim's own item
// object), swapped for a new one when what is on it changes. A donut inside a machine is
// keyed by the machine, so a glazer can show the glaze going on halfway through.
const itemMeshes = new Map();
let itemsSeen = new Set();
function showItem(key, it, x, y, z) {
  const sig = MD.itemSig(it);
  let e = itemMeshes.get(key);
  if (!e || e.sig !== sig) {
    if (e) itemLayer.remove(e.g);
    const g = MD.itemModel(it);
    e = { g, sig };
    itemMeshes.set(key, e);
    itemLayer.add(g);
  }
  e.g.position.set(x, y, z);
  itemsSeen.add(key);
}
// where an item on a belt is, in tiles from the tile's middle, and how high
function beltPos(c, r, t, e) {
  const dir = t.dir, p = e.p;
  if (t.lift) {
    const s = p - 0.5;
    const h = MD.rampHeight(t.lift, s);
    return { x: DX[dir] * s, z: DY[dir] * s, y: h };
  }
  const arc = (g, k) => { const a = g.a0 + g.d * k; return { x: (g.ax + Math.cos(a) * g.rad) / T, z: (g.ay + Math.sin(a) * g.rad) / T, y: 0 }; };
  if (e.inn != null && e.inn !== dir) return arc(bendGeom(dir, e.inn), p);
  if (e.out != null && e.out !== dir) return arc(bendGeom(e.out, dir), p);
  const bend = f.bendAt(c, r);
  if (bend != null && p >= 0.5) return arc(bendGeom(dir, bend), (p - 0.5) * 2);
  return { x: DX[dir] * (p - 0.5), z: DY[dir] * (p - 0.5), y: 0 };
}
function placeItems() {
  itemsSeen = new Set();
  for (const { c, r, t } of f.tiles()) {
    if (t.kind === 'belt') {
      for (const e of t.items) {
        const q = beltPos(c, r, t, e);
        showItem(e.it, e.it, c + 0.5 + q.x, MD.BELT_Y + q.y + MD.ITEM_Y, r + 0.5 + q.z);
      }
      continue;
    }
    if (t.cur) {
      const g = machineMeshes.get(`${c},${r}`);
      const hold = g ? g.g.userData.hold : { x: 0, y: MD.TOP + MD.ITEM_Y, z: 0 };
      const prog = 1 - t.t / procTime(t);
      let it = t.cur;
      if (t.type === 'glazer' && prog > 0.5) it = { ...it, glaze: t.cfg };
      if (t.type === 'topper' && prog > 0.5 && TOPS[t.cfg] && !TOPS[t.cfg].random && !it.tops.includes(t.cfg)) it = { ...it, tops: [...it.tops, t.cfg].slice(0, 2) };
      if (t.type === 'filler' && prog > 0.6 && !it.filling) it = { ...it, filling: t.cfg };
      showItem(`m${c},${r}`, it, c + 0.5 + hold.x, hold.y, r + 0.5 + hold.z);
    }
    if (t.outBuf) showItem(t.outBuf, t.outBuf, c + 0.5 + DX[t.dir] * 0.42, MD.BELT_Y + MD.ITEM_Y + 0.02, r + 0.5 + DY[t.dir] * 0.42);
  }
  for (const [k, e] of itemMeshes) if (!itemsSeen.has(k)) { itemLayer.remove(e.g); itemMeshes.delete(k); }
}

// ---------- camera ----------
// Seen from PITCH up, from the south to begin with (so the kitchen's back wall is at the
// top, as on the flat one), turning in quarter steps. Zoom is a share of the distance that
// fits the open floor into what the floating panels leave of the canvas; pan moves the
// point looked at, kept over the building.
const cam = { yaw: 0, yawTo: 0, top: false, pitch: PITCH, pitchWant: PITCH, zoom: 1, fit: 20, pan: new THREE.Vector2(0, 0), w: 1, h: 1, box: null };
let fitTarget = new THREE.Vector3();
function openBounds() {
  let c0 = Infinity, c1 = -Infinity, r0 = Infinity, r1 = -Infinity;
  for (const [c, r] of f.cells) { c0 = Math.min(c0, c); c1 = Math.max(c1, c + 1); r0 = Math.min(r0, r); r1 = Math.max(r1, r + 1); }
  return { c0, c1, r0, r1 };
}
// how much of the canvas the floating HUD, the bench and the specials card cover
function covered(boxR) {
  const ins = { t: 0, b: 0, r: 0, l: 0 };
  const over = (el) => el && !el.hidden && getComputedStyle(el).position === 'absolute' ? el.getBoundingClientRect() : null;
  const top = over(document.querySelector('.topbar'));
  if (top) ins.t = Math.max(0, top.bottom - boxR.top + 6);
  const bench = over($('bench'));
  if (bench) ins.b = Math.max(0, boxR.bottom - bench.top + 6);
  const spec = over($('hud-special-wrap'));
  if (spec) ins.r = Math.max(0, boxR.right - spec.left + 6);
  const side = over(document.querySelector('.side'));
  if (side) ins.r = Math.max(ins.r, boxR.right - side.left + 6);
  const cb = over(document.querySelector('.cam'));
  if (cb) ins.l = Math.max(0, cb.right - boxR.left + 4);
  return ins;
}
function sizeCanvas() {
  const boxR = wrap.getBoundingClientRect();
  const w = Math.max(200, boxR.width), h = Math.max(160, boxR.height);
  if (renderer && (cam.w !== w || cam.h !== h)) renderer.setSize(w, h, false);
  cam.w = w; cam.h = h;
  const ins = covered(boxR);
  const pad = w < 500 ? 4 : 14;
  cam.box = { x0: ins.l + pad, x1: w - ins.r - pad, y0: ins.t + pad, y1: h - ins.b - pad };
  if (cam.box.x1 - cam.box.x0 < 120) { cam.box.x0 = pad; cam.box.x1 = w - pad; }
  if (cam.box.y1 - cam.box.y0 < 100) { cam.box.y0 = pad; cam.box.y1 = h - pad; }
  camera.aspect = w / h;
  // shift the picture's middle to the middle of what is left uncovered
  const cx = (cam.box.x0 + cam.box.x1) / 2, cy = (cam.box.y0 + cam.box.y1) / 2;
  camera.setViewOffset(w, h, w / 2 - cx, h / 2 - cy, w, h);
  camera.updateProjectionMatrix();
  refit = true;
}
if (window.ResizeObserver) new ResizeObserver(sizeCanvas).observe(wrap);
window.addEventListener('resize', sizeCanvas);
function aim(target, dist, yaw, pitch) {
  camera.position.set(
    target.x + Math.sin(yaw) * Math.cos(pitch) * dist,
    target.y + Math.sin(pitch) * dist,
    target.z + Math.cos(yaw) * Math.cos(pitch) * dist,
  );
  camera.lookAt(target);
  camera.updateMatrixWorld();
}
// the distance at which the open floor fits the uncovered part of the canvas, found by
// halving: corners of the floor (and a little height) projected, checked against the box
function fitFor(yaw, pitch) {
  // the ends of every row of floor, and the shop outside the hatch, a little above the
  // floor as well as on it
  const pts = [];
  const add = (x, z) => { for (const y of [0, 0.6]) pts.push(new THREE.Vector3(x, y, z)); };
  const rows = new Map();
  for (const [c, r] of f.cells) { const e = rows.get(r) || [Infinity, -Infinity]; rows.set(r, [Math.min(e[0], c), Math.max(e[1], c + 1)]); }
  for (const [r, [a, b2]] of rows) { add(a, r); add(b2, r); add(a, r + 1); add(b2, r + 1); }
  const fr = hatchFrame(f.hatch);
  for (const [x, z] of [[0, -0.8], [2.4, -0.8], [0, HATCH_SPAN + 1.6], [2.4, HATCH_SPAN + 1.6]]) {
    const v = new THREE.Vector3(x, 0, z).applyMatrix4(fr.matrixWorld);
    add(v.x, v.z);
  }
  const b = openBounds();
  let target = new THREE.Vector3((b.c0 + b.c1) / 2, 0, (b.r0 + b.r1) / 2);
  const v = new THREE.Vector3();
  const spread = (d, tg) => {
    aim(tg, d, yaw, pitch);
    const out = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, ok: true };
    for (const p of pts) {
      v.copy(p).project(camera);
      if (v.z > 1) out.ok = false;
      const sx = (v.x + 1) / 2 * cam.w, sy = (1 - v.y) / 2 * cam.h;
      out.x0 = Math.min(out.x0, sx); out.x1 = Math.max(out.x1, sx); out.y0 = Math.min(out.y0, sy); out.y1 = Math.max(out.y1, sy);
    }
    return out;
  };
  const fits = (d, tg) => { const s2 = spread(d, tg); return s2.ok && s2.x0 >= cam.box.x0 && s2.x1 <= cam.box.x1 && s2.y0 >= cam.box.y0 && s2.y1 <= cam.box.y1; };
  const search = (tg) => { let lo = 3, hi = 200; for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (fits(mid, tg)) hi = mid; else lo = mid; } return hi; };
  // fit, then slide the point looked at so the picture sits in the middle, and fit again
  let d = search(target);
  for (let round = 0; round < 3; round++) {
    const s2 = spread(d, target);
    const dx = (s2.x0 + s2.x1) / 2 - (cam.box.x0 + cam.box.x1) / 2, dy = (s2.y0 + s2.y1) / 2 - (cam.box.y0 + cam.box.y1) / 2;
    const k = 2 * d * Math.tan(FOV * Math.PI / 360) / Math.max(100, cam.h);
    const sn = Math.sin(yaw), cs = Math.cos(yaw);
    target = target.clone().add(new THREE.Vector3((dx * cs + dy * sn) * k, 0, (-dx * sn + dy * cs) * k / Math.sin(pitch)));
    d = search(target);
  }
  fitTarget = target;
  return d;
}
function updateCamera(dt) {
  if (refit && cam.box) { cam.fit = fitFor(cam.yawTo, cam.pitchWant); refit = false; }
  const k = Math.min(1, dt * 9);
  cam.yaw += (cam.yawTo - cam.yaw) * k;
  if (Math.abs(cam.yawTo - cam.yaw) < 1e-3) cam.yaw = cam.yawTo;
  const want = cam.pitchWant;
  cam.pitch += (want - cam.pitch) * k;
  if (Math.abs(want - cam.pitch) < 1e-4) cam.pitch = want;
  const t = fitTarget.clone().add(new THREE.Vector3(cam.pan.x, 0, cam.pan.y));
  aim(t, cam.fit * cam.zoom, cam.yaw, cam.pitch);
  document.body.classList.toggle('dw-top', cam.top);
}
function turn(by) { cam.yawTo += by * Math.PI / 2; refit = true; labelsDirty = true; }
function topDown(on) {
  cam.top = on == null ? !cam.top : !!on;
  cam.pitchWant = cam.top ? PITCH_TOP : PITCH;
  if (cam.top) { cam.yawTo = Math.round(cam.yawTo / (Math.PI * 2)) * Math.PI * 2; }
  refit = true;
  syncCamButtons();
}
function zoomBy(k) { cam.zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, cam.zoom * k)); clampPan(); }
function clampPan() {
  const b = openBounds();
  const hw = (b.c1 - b.c0) / 2 + 1, hd = (b.r1 - b.r0) / 2 + 1;
  cam.pan.x = Math.max(-hw, Math.min(hw, cam.pan.x));
  cam.pan.y = Math.max(-hd, Math.min(hd, cam.pan.y));
}
function syncCamButtons() {
  const b = document.querySelector('[data-cam="top"]');
  if (b) { b.classList.toggle('active', cam.top); b.setAttribute('aria-pressed', String(cam.top)); }
}

// ---------- picking ----------
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function rayFrom(ev) {
  const rect = canvas.getBoundingClientRect();
  ndc.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  return ray;
}
// where the pointer meets the floor, in tiles
function floorPoint(ev) {
  const p = new THREE.Vector3();
  return rayFrom(ev).ray.intersectPlane(floorPlane, p) ? p : null;
}
// the floor tile under the pointer, for putting things down
function tileAt(ev) {
  const p = floorPoint(ev);
  if (!p) return null;
  const c = Math.floor(p.x), r = Math.floor(p.z);
  return f.isOpen(c, r) ? { c, r } : null;
}
// what the pointer is on: a machine's body first (it stands up off its tile), then the floor
function thingAt(ev) {
  const hits = rayFrom(ev).intersectObjects(machineLayer.children, true);
  for (const h of hits) { const t = h.object.userData.tile; if (t && f.at(t.c, t.r)) return t; }
  return tileAt(ev);
}
function hatchAt(ev) {
  if (!hatchGroup) return false;
  return rayFrom(ev).intersectObject(hatchGroup, true).length > 0;
}
// any tile on the grid under the pointer, floor or not, for drawing out new floor
function gridTileAt(ev) {
  const p = floorPoint(ev);
  return p ? { c: Math.floor(p.x), r: Math.floor(p.z) } : null;
}
const sameH = (a, b) => a && b && a.c === b.c && a.r === b.r && a.d === b.d;
function toScreen(x, y, z) {
  const v = new THREE.Vector3(x, y, z).project(camera);
  return { x: (v.x + 1) / 2 * cam.w, y: (1 - v.y) / 2 * cam.h, behind: v.z > 1 };
}

// ---------- marks and ghosts ----------
const markGeo = (() => {
  const s = new THREE.Shape(), a = 0.46, k = 0.12;
  s.moveTo(-a + k, -a); s.lineTo(a - k, -a); s.quadraticCurveTo(a, -a, a, -a + k); s.lineTo(a, a - k); s.quadraticCurveTo(a, a, a - k, a);
  s.lineTo(-a + k, a); s.quadraticCurveTo(-a, a, -a, a - k); s.lineTo(-a, -a + k); s.quadraticCurveTo(-a, -a, -a + k, -a);
  const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); return g;
})();
function mark(col, op) {
  const m = new THREE.Mesh(markGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false }));
  m.renderOrder = 1; m.visible = false; markLayer.add(m);
  return m;
}
const markSel = mark('#d97b98', 0.4), markHover = mark('#fff8e8', 0.35), markBad = mark('#c06a5a', 0.45), markDrop = mark('#d97b98', 0.3);
function putMark(m, c, r, y = 0.012) { m.visible = true; m.position.set(c + 0.5, y, r + 0.5); }
let ghostKey = '';
function setGhost(key, build) {
  if (key === ghostKey) return;
  ghostKey = key;
  ghostLayer.clear();
  for (const g of beltMeshes.values()) g.visible = true;
  if (build) build();
}
function updateMarks() {
  for (const m of [markSel, markHover, markBad, markDrop]) m.visible = false;
  if (selected && selected.c != null && f.at(selected.c, selected.r)) putMark(markSel, selected.c, selected.r);
  if (hover && !tool && !(drag && drag.moved)) putMark(markHover, hover.c, hover.r);
  // where the thing in your hand is going
  if (drag && drag.moved && drag.from) {
    const a = f.at(drag.from.c, drag.from.r);
    const { c, r } = drag.at;
    putMark(markDrop, c, r);
    setGhost(`drag|${c},${r}|${a ? (a.kind === 'belt' ? 'b' + a.dir : a.type + a.dir) : ''}`, () => {
      if (!a) return;
      const g = a.kind === 'belt' ? MD.beltModel(a.dir, {}, null, true, a.lift ? { lift: a.lift, gap: null } : null) : MD.ghostly(MD.machineModel(a.type, a.cfg));
      if (a.kind === 'machine') g.userData.turn.rotation.y = -a.dir * Math.PI / 2;
      g.position.copy(centre(c, r)).add(new THREE.Vector3(0, 0.02, 0));
      ghostLayer.add(g);
    });
    return;
  }
  if (drag && drag.floor) {
    const plan = f.floorPlan(drag.a.c, drag.a.r, drag.b.c, drag.b.r);
    setGhost(`floor|${drag.a.c},${drag.a.r}|${drag.b.c},${drag.b.r}|${plan.why}`, () => ghostLayer.add(MD.floorGhost(plan.tiles, !plan.why)));
    return;
  }
  if (drag && drag.hatch) {
    const moved = drag.to && !sameH(drag.to, f.hatch);
    setGhost(moved ? `hatch|${drag.to.c},${drag.to.r},${drag.to.d}` : '', moved ? () => {
      const fr = hatchFrame(drag.to);
      const g = MD.hatchModel(true);
      g.position.copy(fr.position); g.rotation.copy(fr.rotation);
      ghostLayer.add(g);
    } : null);
    return;
  }
  if (tool === 'floor' && hoverAny) {
    const plan = f.floorPlan(hoverAny.c, hoverAny.r, hoverAny.c, hoverAny.r);
    setGhost(`floor1|${hoverAny.c},${hoverAny.r}|${plan.why}`, plan.tiles.length ? () => ghostLayer.add(MD.floorGhost(plan.tiles, !plan.why)) : null);
    return;
  }
  if (!(hover && tool && !painting)) { setGhost('', null); return; }
  const { c, r } = hover;
  const here = f.at(c, r);
  if (tool === 'remove') { putMark(markBad, c, r); setGhost('', null); return; }
  if (tool === 'belt') {
    if (here && (here.kind !== 'belt' || here.lift)) { putMark(markBad, c, r); setGhost('', null); return; }
    const sh = f.shapeIf(c, r, toolDir);
    setGhost(`belt|${c},${r}|${toolDir}|${JSON.stringify(sh)}`, () => {
      ghostAround(c, r, { kind: 'belt', dir: toolDir, items: [] });
      const g = MD.beltModel(toolDir, sh, null, true, null);
      g.position.copy(centre(c, r)).add(new THREE.Vector3(0, 0.01, 0));
      ghostLayer.add(g);
      const hide = beltMeshes.get(`${c},${r}`); if (hide) hide.visible = false;
    });
    return;
  }
  if (tool === 'ramp') {
    const lift = f.rampLiftAt(c, r, toolDir);
    setGhost(`ramp|${c},${r}|${toolDir}|${lift}`, () => {
      const g = MD.beltModel(toolDir, {}, null, true, { lift, gap: null });
      g.position.copy(centre(c, r)).add(new THREE.Vector3(0, 0.01, 0));
      ghostLayer.add(g);
    });
    if (!f.canAfford(RAMP_COST)) putMark(markBad, c, r);
    return;
  }
  if (MACHINES[tool]) {
    if (!f.canAfford(MACHINES[tool].cost)) putMark(markBad, c, r);
    setGhost(`m|${tool}|${c},${r}|${toolDir}`, () => {
      const ghost = f.newMachine(tool, toolDir);
      ghostAround(c, r, ghost);
      const g = MD.ghostly(MD.machineModel(tool, ghost.cfg));
      g.userData.turn.rotation.y = -toolDir * Math.PI / 2;
      g.position.copy(centre(c, r)).add(new THREE.Vector3(0, 0.02, 0));
      ghostLayer.add(g);
    });
  }
}
// the belts next to the pointer that would change shape if what is in hand went down: the
// belt as it is now is hidden, and its new shape shown see-through in its place
function ghostAround(c, r, thing) {
  for (const n of f.shapesAround(c, r, thing)) {
    const real = beltMeshes.get(`${n.c},${n.r}`);
    if (real) real.visible = false;
    const g = MD.beltModel(n.dir, n.shape, null, true, null);
    g.position.copy(centre(n.c, n.r));
    ghostLayer.add(g);
  }
}

// ---------- labels over the floor ----------
// Words stay as words: the tags on the machines, the stuck badges, the room signs and the
// quips are DOM, put where the scene says each frame.
const labels = $('labels');
let labelsDirty = true;
const tagEls = new Map();
function label(key, cls, html) {
  let el = tagEls.get(key);
  if (!el) { el = document.createElement('div'); tagEls.set(key, el); labels.appendChild(el); }
  if (el.className !== cls) el.className = cls;
  if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
  return el;
}
function cfgLabel(m) {
  const k = MACHINES[m.type].cfgKind;
  if (!k || !m.cfg || k === 'batch') return null;
  const tbl = k === 'glaze' ? GLAZES : k === 'fill' ? FILLINGS : TOPS;
  const d = tbl[m.cfg];
  return d ? d.short || d.name : null;
}
let slowTile = null;
function place(el, x, y, z, dx = 0, dy = 0) {
  const p = toScreen(x, y, z);
  if (p.behind || p.x < -60 || p.y < -60 || p.x > cam.w + 60 || p.y > cam.h + 60) { el.style.display = 'none'; return p; }
  el.style.display = '';
  el.style.transform = `translate(${Math.round(p.x + dx)}px, ${Math.round(p.y + dy)}px) translate(-50%, -50%)`;
  return p;
}
function updateLabels() {
  const want = new Set();
  const use = (key, cls, html, x, y, z, dx, dy) => { want.add(key); const el = label(key, cls, html); place(el, x, y, z, dx, dy); return el; };
  for (const { c, r, t } of f.tiles()) {
    if (t.kind === 'machine') {
      const lab = cfgLabel(t);
      if (lab) use(`tag${c},${r}`, 'dw-tag', lab, c + 0.5, MD.TOP + 0.05, r + 0.92);
      if (slowTile && slowTile.c === c && slowTile.r === r) use(`slow${c},${r}`, 'dw-tag slow', 'slowest', c + 0.5, 0.02, r + 1.1);
      if (t.stuck > STUCK_AFTER && HARD_BLOCK[t.why]) use(`stuck${c},${r}`, 'dw-badge', '!', c + 0.85, MD.TOP + 0.2, r + 0.15);
      if (t.wants && t.cur) use(`wants${c},${r}`, 'dw-tag bad', `needs a ${MACHINES[shelfDef(t.wants).type].name}`, c + 0.5, MD.TOP + 0.3, r + 0.5);
      if (MACHINES[t.type].shelf) use(`stock${c},${r}`, `dw-tag${t.stock < 1 ? ' bad' : ''}`, `${t.stock}/${SHELF_CAP}`, c + 0.5, 0.45, r + 0.2);
      if (!MACHINES[t.type].source || f.cash > CASH_FLOOR) continue;
      use(`flour${c},${r}`, 'dw-tag bad', 'no flour £', c + 0.5, MD.TOP + 0.3, r + 0.5);
    } else {
      let i = 0;
      for (const e of t.items) {
        if (!(e.stuck > STUCK_AFTER && HARD_BLOCK[e.why])) continue;
        const q = beltPos(c, r, t, e);
        use(`stuck${c},${r},${i++}`, 'dw-badge', '!', c + 0.5 + q.x, MD.BELT_Y + q.y + 0.3, r + 0.5 + q.z, 12, -10);
      }
    }
  }
  // drawing out new floor: what it would cost, or why it cannot be
  const fp = drag && drag.floor ? f.floorPlan(drag.a.c, drag.a.r, drag.b.c, drag.b.r) : null;
  if (fp && fp.tiles.length) {
    const why = { reserved: 'the shop stands there', apart: 'it has to join the floor', cash: 'not enough cash' }[fp.why];
    use('floorcost', `dw-tag${fp.why ? ' bad' : ''}`, `${fp.tiles.length} tiles · ${money(fp.cost)}${why ? ` · ${why}` : ''}`, (drag.a.c + drag.b.c) / 2 + 0.5, 0.1, (drag.a.r + drag.b.r) / 2 + 0.5);
  }
  // who is at the counter
  for (const a of animals) {
    const p = new THREE.Vector3(0, a.g.userData.height / 1.45 + 0.25, 0);
    a.g.localToWorld(p);
    const L = levelDef(f.level), spec = currentSpecial();
    const html = a.role === 'order' && L
      ? `<b>${ANIMALS[a.id].name}</b><span>${L.name}</span>`
      : spec ? `<b>${ANIMALS[a.id].name}</b><span>wants a ${spec.name} · ×2</span>` : `<b>${ANIMALS[a.id].name}</b>`;
    const el = use(`animal${a.role}`, `dw-who is-${a.role}`, html, p.x, p.y, p.z, 0, -16);
    if (!el.dataset.click) { el.dataset.click = '1'; el.addEventListener('click', () => setTab('goals')); }
  }
  // hover a stuck tile and it tells you what is wrong
  if (hover && !tool) {
    const st = f.tileStuck(hover.c, hover.r);
    if (st) use('tip', 'dw-tip', blockText(st), hover.c + 0.5, 0.5, hover.r + 0.5, 0, -46);
  }
  for (const [k, el] of tagEls) if (!want.has(k)) { el.remove(); tagEls.delete(k); }
  // floating words
  for (const fl of floats) {
    if (fl.t < 0) { fl.el.style.display = 'none'; continue; }
    const k = fl.t / fl.life;
    place(fl.el, fl.x, fl.y, fl.z, 0, fl.dy - k * 38);
    fl.el.style.opacity = k > 0.7 ? String((1 - k) / 0.3) : '1';
  }
}
function floatAt(c, r, text, o) {
  const el = document.createElement('div');
  el.className = o.bubble ? 'dw-float bubble' : 'dw-float';
  el.textContent = text;
  if (!o.bubble) el.style.color = o.col;
  labels.appendChild(el);
  floats.push({ el, x: c + 0.5, y: 0.5, z: r + 0.5, t: -(o.delay || 0), life: o.life, dy: o.dy || 0 });
}
function tickFloats(dt) {
  for (const fl of floats) fl.t += dt;
  floats = floats.filter((fl) => { if (fl.t < fl.life) return true; fl.el.remove(); return false; });
}

// ---------- main loop ----------
let saveTimer = 0, benchJam = '', useTimer = 0, clock = 0;
function frame(dt) {
  const run = dt * speed;
  if (run > 0) f.step(run);
  tickFloats(run > 0 ? run : dt * 0.3);
  clock = f.simTime;
  // the bench only redraws when something marks it dirty, and a line jamming up is not
  // something the player did, so watch for it here
  if (selected && selected.c != null) {
    const j = f.tileStuck(selected.c, selected.r) || '';
    if (j !== benchJam) { benchJam = j; dirty(); }
  } else if (benchJam) benchJam = '';
  useTimer += dt;
  if (useTimer > 0.5) { useTimer = 0; slowTile = f.slowest(); paintUse(); }
  saveTimer += dt;
  if (saveTimer > 5) { saveTimer = 0; save.save(f.serialize()); }
  if (roomsDirty) buildRooms();
  if (layoutCheck) rebuildLayout();
  if (shopDirty) buildShop();
  if (caseDirty) fillCase();
  render(dt);
  if (dirtyUI) { dirtyUI = false; renderSide(); renderBench(); }
  renderHud();
}
function render(dt) {
  if (!cam.box) sizeCanvas();
  updateCamera(dt);
  MD.tickBelts(clock, BELT_SPEED);
  for (const { c, r, t } of f.tiles()) {
    if (t.kind !== 'machine') continue;
    const e = machineMeshes.get(`${c},${r}`);
    if (!e) continue;
    const prog = t.cur ? 1 - t.t / procTime(t) : MACHINES[t.type].source ? t.t / procTime(t) : 0;
    MD.animateMachine(e.g, t, machineBusy(t), prog, clock + c * 1.7 + r * 0.9, { cap: SHELF_CAP });
  }
  // the regulars shuffle about a little, and whoever is at the hatch hops when it sells
  hop = Math.max(0, hop - dt);
  animals.forEach((a, i) => {
    a.g.position.y = Math.abs(Math.sin((performance.now() / 1000) * 2 + i)) * 0.012 + (i === 0 && hop > 0 ? Math.sin((0.35 - hop) / 0.35 * Math.PI) * 0.12 : 0);
  });
  placeItems();
  updateMarks();
  if (renderer) renderer.render(scene, camera);
  updateLabels();
  $('paused').hidden = speed !== 0;
}
const loop = frameLoop(frame, { maxDt: 0.1 });

// ---------- HUD ----------
function currentSpecial() { return f.special && f.level >= SPECIAL_FROM_LEVEL ? RECIPES.find((r) => r.id === f.special.id) : null; }
let shopKey = '';
function renderHud() {
  const spec = currentSpecial();
  const sk = `${f.level}|${spec ? spec.id + f.special.who : ''}|${f.hatch.c},${f.hatch.r},${f.hatch.d}`;
  if (sk !== shopKey) { shopKey = sk; shopDirty = true; }
  const key = `${f.cash}|${f.level}|${f.sold}|${f.perMinute}|${f.rep}|${f.goals.map((g) => `${g.count}.${g.kinds.size}`).join(',')}|${spec ? spec.id : ''}|${spec ? Math.ceil(f.special.until - f.simTime) : ''}`;
  if (key === hudCache) return;
  hudCache = key;
  $('hud-cash').textContent = money(f.cash);
  $('hud-cash').style.color = f.cash < 0 ? '#b8483a' : '';
  const L = levelDef(f.level);
  $('hud-level').textContent = L ? `${f.level + 1} · ${L.name}` : 'All done';
  renderOrderTip();
  $('hud-sold').textContent = f.sold;
  $('hud-rate').textContent = f.perMinute;
  $('hud-rep').textContent = `★ ${f.rep}`;
  if ($('hud-special-wrap').hidden !== !spec) { $('hud-special-wrap').hidden = !spec; sizeCanvas(); }
  if (spec) {
    $('hud-special-who').textContent = `${ANIMALS[f.special.who] ? ANIMALS[f.special.who].name : 'A regular'} wants`;
    $('hud-special').textContent = spec.name;
    $('hud-special-time').textContent = fmtTime(f.special.until - f.simTime);
    const th = $('special-thumb');
    if (th.dataset.recipe !== spec.id || !th.dataset.drawn) {
      th.dataset.recipe = spec.id;
      th.dataset.drawn = picturesReady(spec.glaze || 'sugar') ? '1' : '';
      drawRecipeThumb(th);
    }
    $('hud-special-tip').innerHTML = `<b>${spec.name}</b> — ${recipeParts(spec)}.<br>` +
      `${ANIMALS[f.special.who] ? ANIMALS[f.special.who].name : 'A regular'} is at the counter. Sell one before they give up and it pays <b>${pence(recipeValue(spec) * 2)}</b> instead of ${pence(recipeValue(spec))}, and the first one tips the shop a star. ` +
      `Any other donut pays as usual.`;
  }
  if (tab === 'goals') updateGoalBars();
}
function fmtTime(s) { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
// The level box doubles as the order board: what is left to do, at a glance.
function renderOrderTip() {
  const L = levelDef(f.level);
  const goals = f.goals;
  const badge = $('tab-goal-badge');
  if (!L) {
    $('hud-level-tip').innerHTML = '<b>Every order filled.</b> The regulars still come in for their favourites.';
    $('hud-level-bar').style.width = '100%';
    badge.hidden = true;
    return;
  }
  const parts = [`<b>Order ${f.level + 1} of ${LEVELS.length} — ${L.name}</b><div class="tip-foot">${L.who} at the counter</div>`];
  for (const g of goals) {
    parts.push(`<div class="tip-goal${goalDone(g) ? ' done' : ''}"><span class="n">${goalCount(g)}</span><span>${g.label}</span></div>`);
    const needs = goalNeeds(g);
    if (needs && !goalDone(g)) parts.push(`<div style="opacity:.75;margin:-2px 0 4px 0">${needs.replace(/<\/?b>/g, '')}</div>`);
  }
  parts.push(`<div class="tip-foot">Pays ${money(L.bonus)} and ${REP_PER_ORDER} stars. Click for the full order board.</div>`);
  $('hud-level-tip').innerHTML = parts.join('');
  const total = goals.reduce((a, g) => a + Math.min(g.count, g.n), 0);
  const need = goals.reduce((a, g) => a + g.n, 0);
  $('hud-level-bar').style.width = `${need ? Math.min(100, total / need * 100) : 0}%`;
  badge.hidden = false;
  badge.textContent = `${total}/${need}`;
  badge.classList.toggle('done', goals.every(goalDone));
}

// ---------- side panel ----------
function renderSide() {
  const body = $('side-body');
  if (tab === 'build') body.innerHTML = buildTab();
  else if (tab === 'goals') body.innerHTML = goalsTab();
  else body.innerHTML = recipesTab();
  if (tab === 'recipes') body.querySelectorAll('canvas[data-recipe]').forEach(drawRecipeThumb);
  if (tab === 'recipes') reanchorTip(); else hideTip();
}
function whereUnlocked(type) {
  const lvl = LEVELS.findIndex((L) => (L.unlock.machines || []).includes(type));
  if (lvl >= 0) return `Fill order ${lvl + 1}, ${levelDef(lvl).name}.`;
  const sh = SHELVES.find((m) => m.type === type || m.helpers.includes(type));
  return sh ? `Ready at ★${sh.rep}${sh.type === type ? '' : `, with ${sh.name.replace(/^The /, 'the ')}`}.` : 'Not yet.';
}
function buildTab() {
  const rows = [];
  rows.push(TOUCH
    ? `<p class="hint">Pick a tool, tap the floor to place; <b>Turn</b> and <b>Put down</b> are on the card under the floor. Drag with the belt tool to paint a run. Tap a machine to turn it or take it back for a partial refund. Drag the empty floor to look about, pinch to zoom, slide two fingers up or down to tilt; the arrows turn the room, <b>Top</b> looks straight down.</p>`
    : `<p class="hint">Pick a tool, click the floor to place. <kbd>R</kbd> turns it, <kbd>right-click</kbd> takes things back for a partial refund, <kbd>Esc</kbd> puts the tool down. Drag with the belt tool to paint a run. Drag the empty floor to look about, <kbd>right-drag</kbd> to tilt; <kbd>Q</kbd> <kbd>E</kbd> turn the room, <kbd>T</kbd> looks straight down.</p>`);
  rows.push(toolBtn('belt', icoImg('belt'), 'Belt', 'Carries things along. Runs into the side of another belt to merge, off its side to fork.', BELT_COST));
  rows.push(toolBtn('ramp', icoImg('ramp'), 'Bridge ramp', `Two of these facing the same way lift a belt over whatever is between them: put the up ramp down, then the down ramp up to ${BRIDGE_GAP} tiles further on.`, RAMP_COST));
  const machines = Object.keys(MACHINES).filter((t) => !isModule(t) && !isShelf(t));
  const modules = Object.keys(MACHINES).filter(isModule);
  for (const type of machines) if (f.unlocked.machines.includes(type)) rows.push(toolBtn(type, icoImg(type), MACHINES[type].name, MACHINES[type].desc, MACHINES[type].cost));
  const haveMods = modules.filter((t) => f.unlocked.machines.includes(t));
  if (haveMods.length) {
    rows.push('<h3>Helpers</h3>');
    for (const type of haveMods) rows.push(toolBtn(type, icoImg(type), MACHINES[type].name, MACHINES[type].desc, MACHINES[type].cost));
  }
  rows.push(toolBtn('remove', icoImg('remove'), 'Take back', 'Remove a belt or machine. Partial refund, the same for both.', null));
  rows.push('<h3>Building</h3>');
  rows.push(toolBtn('floor', icoImg('floor'), 'Build floor', `Drag out a rectangle next to the floor to make the kitchen bigger. ${money(FLOOR_COST)} a tile, so think before you dig. Not over the shop in front of the hatch.`, FLOOR_COST));
  const haveShelves = SHELVES.filter((sh) => f.unlocked.machines.includes(sh.type));
  if (haveShelves.length) {
    rows.push(`<h3>Shelves · ★ ${f.rep}</h3>`);
    for (const sh of haveShelves) {
      const st = f.stockOf(sh.id);
      const what = [...(sh.unlock.glazes || []).map((x) => GLAZES[x].short), ...(sh.unlock.fillings || []).map((x) => FILLINGS[x].short), ...(sh.unlock.tops || []).map((x) => TOPS[x].short)].join(', ');
      rows.push(toolBtn(sh.type, icoImg(sh.type), MACHINES[sh.type].name, `${what}. ${st.cap ? `${st.n}/${st.cap} on the shelves now.` : 'None built yet.'} Restocks itself.`, MACHINES[sh.type].cost));
    }
  }
  const locked = Object.keys(MACHINES).filter((t) => !f.unlocked.machines.includes(t));
  if (locked.length) {
    rows.push('<h3>Still to unlock</h3>');
    for (const type of locked) rows.push(`<div class="tool locked"><span class="ico">${icoImg(type)}</span><span class="grow"><span class="name">${MACHINES[type].name}</span><span class="desc">${whereUnlocked(type)}</span></span></div>`);
  }
  return rows.join('');
}
function toolBtn(id, ico, name, desc, cost) {
  const active = tool === id ? ' active' : '';
  const poor = cost != null && !f.canAfford(cost) ? ' poor' : '';
  return `<button type="button" class="tool${active}${poor}" data-tool="${id}"><span class="ico">${ico}</span><span class="grow"><span class="name">${name}</span><span class="desc">${desc}</span></span>${cost != null ? `<span class="cost">${money(cost)}</span>` : ''}</button>`;
}
function goalsTab() {
  const parts = [];
  const L = levelDef(f.level);
  if (L) {
    parts.push(`<div class="order"><div class="who">Order ${f.level + 1} of ${LEVELS.length} · ${L.who}</div><div class="what">${L.name}</div><div class="blurb">&ldquo;${L.blurb}&rdquo;</div>`);
    if (L.shelf && !f.countMachines(shelfDef(L.shelf).type)) parts.push(`<p class="warn-line">This one needs a <b>${MACHINES[shelfDef(L.shelf).type].name}</b> on the floor${f.unlocked.machines.includes(shelfDef(L.shelf).type) ? '' : `, ready at ★${shelfDef(L.shelf).rep}`}.</p>`);
    for (const g of f.goals) parts.push(goalHtml(g));
    parts.push(`<div class="reward">Pays <b>${money(L.bonus)}</b> and <b>★${REP_PER_ORDER}</b>${unlockSummary(L.unlock)}</div>`);
    if (L.hint) parts.push(`<p class="hint" style="margin-top:8px">${L.hint}</p>`);
    parts.push('</div>');
  } else {
    parts.push(`<div class="order"><div class="what">Every order filled</div><div class="blurb">The whole wood has been fed. The regulars still come in for their favourites, and pay double for them.</div></div>`);
  }
  const spec = currentSpecial();
  if (spec) {
    const who = ANIMALS[f.special.who] ? ANIMALS[f.special.who].name : 'A regular';
    parts.push(`<div class="special"><span class="timer" id="special-timer">${fmtTime(f.special.until - f.simTime)}</span><b>${who}</b> wants a <b>${spec.name}</b>: double, and a star for the first.<br><span class="hint">${recipeParts(spec)}</span></div>`);
  } else if (f.level < SPECIAL_FROM_LEVEL) {
    parts.push(`<p class="hint">Regulars start coming in once the shop trusts you with a glazer or two.</p>`);
  }
  parts.push(`<h3>Tally</h3><p class="hint">${f.sold} sold, ${f.discovered.size} of ${RECIPES.length} recipes found, ★${f.rep} reputation${f.binned ? `, ${f.binned} binned` : ''}.</p>`);
  return parts.join('');
}
function unlockSummary(u) {
  const names = [];
  for (const m of u.machines || []) names.push(MACHINES[m].name.toLowerCase());
  for (const g of u.glazes || []) names.push(GLAZES[g].name.toLowerCase());
  for (const fl of u.fillings || []) names.push(FILLINGS[fl].name.toLowerCase());
  for (const t of u.tops || []) names.push(TOPS[t].name.toLowerCase());
  return names.length ? `, and unlocks ${names.join(', ')}.` : '.';
}
function goalHtml(g) {
  const done = goalDone(g);
  const needs = goalNeeds(g);
  return `<div class="goal${done ? ' done' : ''}" data-goal="${g.label}"><span class="count">${goalCount(g)}</span>${g.label}${needs ? `<div class="needs">${needs}</div>` : ''}<div class="bar"><i style="width:${Math.min(100, g.count / g.n * 100)}%"></i></div></div>`;
}
function goalCount(g) {
  return g.distinct ? `${Math.min(g.count, g.n)}/${g.n} · ${g.kinds.size}/${g.distinct} kinds` : `${Math.min(g.count, g.n)}/${g.n}`;
}
function recipeLine(r) {
  const bits = [r.glaze ? GLAZES[r.glaze].name : 'no glaze'];
  bits.push(r.filling ? `${FILLINGS[r.filling].name} filling` : 'no filling');
  bits.push(r.tops.length ? r.tops.map((t) => TOPS[t].name).join(' + ') : 'nothing on top');
  return bits.join(', ');
}
function goalNeeds(g) {
  const fl = g.filter;
  if (fl.recipe) {
    const r = RECIPES.find((x) => x.id === fl.recipe);
    return r ? `<b>${r.name}</b> = ${recipeLine(r)}.` : '';
  }
  if (fl.glazed) return 'Any fried donut that has been through a glazer, whatever flavour.';
  if (fl.named) return 'Any exact combination from the recipe book — hover one there to see what it takes.';
  if (fl.silly) return `Anything with ${Object.keys(TOPS).filter((t) => TOPS[t].silly).map((t) => TOPS[t].short.toLowerCase()).join(', ')} on top.`;
  if (fl.stage === 'donut') return 'Dough, then a ring press, then a fryer, then the hatch to the shop.';
  return '';
}
function updateGoalBars() {
  const els = document.querySelectorAll('.goal');
  f.goals.forEach((g, i) => {
    const el = els[i]; if (!el) return;
    el.querySelector('i').style.width = `${Math.min(100, g.count / g.n * 100)}%`;
    el.querySelector('.count').textContent = goalCount(g);
    el.classList.toggle('done', goalDone(g));
  });
  const t = $('special-timer');
  if (t && f.special) t.textContent = fmtTime(f.special.until - f.simTime);
}
function recipeParts(r) {
  const bits = [r.glaze ? GLAZES[r.glaze].name : 'No glaze'];
  if (r.filling) bits.push(`${FILLINGS[r.filling].name} filling`);
  for (const t of r.tops) bits.push(TOPS[t].name);
  return bits.join(' · ');
}
// Which machine has to be set to what, in the order a donut meets them.
function recipeSteps(r) {
  const u = f.unlocked;
  const rows = [
    { k: 'Fryer', v: 'A fried donut to start with (mixer, press, fryer).', ok: true },
    { k: 'Glazer', v: r.glaze ? GLAZES[r.glaze].name : 'None — leave the glaze off entirely.', ok: !r.glaze || u.glazes.includes(r.glaze) },
    { k: 'Filler', v: r.filling ? FILLINGS[r.filling].name : 'None — nothing in the middle.', ok: !r.filling || u.fillings.includes(r.filling) },
  ];
  if (r.tops.length) for (const t of r.tops) rows.push({ k: rows.some((x) => x.k === 'Topper') ? 'and' : 'Topper', v: TOPS[t].name, ok: u.tops.includes(t) });
  else rows.push({ k: 'Topper', v: 'None — nothing on top.', ok: true });
  return rows;
}
function lockedWhere(r) {
  const need = [r.glaze && ['glazes', r.glaze], r.filling && ['fillings', r.filling], ...r.tops.map((t) => ['tops', t])].filter(Boolean);
  for (const [k, x] of need) {
    if (f.unlocked[k].includes(x)) continue;
    const sh = SHELVES.find((m) => (m.unlock[k] || []).includes(x));
    if (sh) return `Something in this comes off a ${MACHINES[sh.type].name}${f.unlocked.machines.includes(sh.type) ? ': build one' : `, ready at ★${sh.rep}`}.`;
  }
  return 'Something in this is still locked — fill more orders.';
}
function recipeTip(r, known) {
  const parts = [`<div class="t-name">${known ? r.name : 'An undiscovered recipe'}</div>`];
  for (const row of recipeSteps(r)) parts.push(`<div class="t-row"><span class="k">${row.k}</span><span class="v"${row.ok ? '' : ' style="opacity:.6"'}>${row.v}${row.ok ? '' : ' (locked)'}</span></div>`);
  parts.push(`<div class="t-row"><span class="k">Pays</span><span class="v">${pence(recipeValue(r))}, against ${pence(VALUE.donut + (r.glaze ? VALUE.glaze : 0) + (r.filling ? VALUE.filling : 0) + r.tops.length * VALUE.top)} for the same donut unnamed.</span></div>`);
  const fans = Object.keys(ANIMALS).filter((a) => ANIMALS[a].likes.includes(r.id)).map((a) => ANIMALS[a].name);
  if (fans.length) parts.push(`<div class="t-row"><span class="k">Loved by</span><span class="v">${fans.join(', ')}</span></div>`);
  if (!f.recipeCraftable(r)) parts.push(`<div class="t-locked">${lockedWhere(r)}</div>`);
  else if (!known) parts.push(`<div class="t-foot">Everything for it is in the cupboard. Sell one to add it to the book.</div>`);
  if (known && r.quip) parts.push(`<div class="t-foot">${r.quip}</div>`);
  return parts.join('');
}

// ---------- floating tooltip ----------
const TIPS = new Map();
let tipEl = null, tipKey = null;
function tipNode() {
  if (!tipEl) { tipEl = document.createElement('div'); tipEl.id = 'tip'; tipEl.hidden = true; document.body.appendChild(tipEl); }
  return tipEl;
}
function showTip(el, html, key) {
  const n = tipNode();
  tipKey = key || null;
  n.innerHTML = html;
  n.hidden = false;
  const r = el.getBoundingClientRect(), box = n.getBoundingClientRect();
  let left = r.left - box.width - 10;
  if (left < 8) left = Math.min(r.right + 10, window.innerWidth - box.width - 8);
  n.style.left = `${Math.max(8, left)}px`;
  n.style.top = `${Math.max(8, Math.min(r.top, window.innerHeight - box.height - 8))}px`;
}
function hideTip() { tipKey = null; if (tipEl) tipEl.hidden = true; }
function reanchorTip() {
  if (!tipKey) return;
  const row = document.querySelector(`[data-tip="${tipKey}"]`);
  const html = TIPS.get(tipKey);
  if (row && html) showTip(row, html, tipKey); else hideTip();
}
function recipesTab() {
  const u = f.unlocked;
  const parts = [];
  parts.push(`<p class="hint">A plain donut is ${pence(VALUE.donut)}. Glaze adds ${pence(VALUE.glaze)}, a filling ${pence(VALUE.filling)}, each topping ${pence(VALUE.top)}. Exact named recipes pay half again. A second trip through a station changes a donut: a double-fried donut is charred, a second squirt of filling is worth a couple of pence at most, and topper runs past the two-topping cap tip the price a little. Blobs, charcoal and raw dough pay very little and get comments.</p>`);
  parts.push('<h3>In the cupboard</h3><div class="legend">');
  for (const g of Object.keys(GLAZES)) parts.push(`<span class="chip${u.glazes.includes(g) ? '' : ' off'}"><span class="sw" style="background:${GLAZES[g].col}"></span>${GLAZES[g].name}</span>`);
  for (const fl of Object.keys(FILLINGS)) parts.push(`<span class="chip${u.fillings.includes(fl) ? '' : ' off'}"><span class="sw" style="background:${FILLINGS[fl].col}"></span>${FILLINGS[fl].name}</span>`);
  for (const t of Object.keys(TOPS)) parts.push(`<span class="chip${u.tops.includes(t) ? '' : ' off'}"><span class="em">${topIco(t)}</span>${TOPS[t].name}</span>`);
  parts.push('</div>');
  parts.push(`<h3>Named recipes · ${f.discovered.size}/${RECIPES.length}</h3>`);
  const sorted = RECIPES.slice().sort((a, b) => {
    const ka = f.discovered.has(a.id) ? 0 : f.recipeCraftable(a) ? 1 : 2;
    const kb = f.discovered.has(b.id) ? 0 : f.recipeCraftable(b) ? 1 : 2;
    return ka - kb || recipeValue(a) - recipeValue(b);
  });
  TIPS.clear();
  for (const r of sorted) {
    const known = f.discovered.has(r.id);
    const can = f.recipeCraftable(r);
    const isSpec = f.special && f.special.id === r.id && f.level >= SPECIAL_FROM_LEVEL;
    TIPS.set(r.id, recipeTip(r, known || isSpec));
    if (known) {
      parts.push(`<div class="recipe${isSpec ? ' special-now' : ''}" data-tip="${r.id}"><canvas width="68" height="68" data-recipe="${r.id}"></canvas><div class="grow"><div class="name">${r.name}<span class="val">${pence(recipeValue(r))}${isSpec ? ' ×2' : ''}</span></div><div class="parts">${recipeParts(r)}</div><div class="quip">${r.quip}</div></div></div>`);
    } else {
      const n = 1 + (r.filling ? 1 : 0) + r.tops.length;
      const hint = can ? `${n} thing${n > 1 ? 's' : ''} on a donut. Hover for the recipe.` : `Needs something you have not got yet.`;
      parts.push(`<div class="recipe unknown${isSpec ? ' special-now' : ''}" data-tip="${r.id}"><canvas width="68" height="68" data-recipe="${isSpec ? r.id : ''}"></canvas><div class="grow"><div class="name">${isSpec ? r.name : '? ? ?'}<span class="val">${pence(recipeValue(r))}${isSpec ? ' ×2' : ''}</span></div><div class="parts">${isSpec ? recipeParts(r) : hint}</div>${isSpec ? '<div class="quip">A regular wants it. The order board says how.</div>' : ''}</div></div>`);
    }
  }
  return parts.join('');
}
function drawRecipeThumb(cv) {
  const r = RECIPES.find((x) => x.id === cv.dataset.recipe);
  const c2 = cv.getContext('2d');
  c2.clearRect(0, 0, 68, 68);
  if (!r) { c2.font = '30px sans-serif'; c2.textAlign = 'center'; c2.textBaseline = 'middle'; c2.fillStyle = '#c9b8a8'; c2.fillText('?', 34, 36); return; }
  drawDonut(c2, 34, 33, { stage: 'donut', glaze: r.glaze, filling: r.filling, tops: r.tops.slice(), fillVal: 0 }, 56);
}
onPictures(() => { if (tab === 'recipes') dirty(); const th = $('special-thumb'); th.dataset.drawn = ''; hudCache = ''; });

// ---------- icons ----------
// The build list, the bench and the unlock cards want a picture of each thing: the same
// models as the floor, rendered once each by a small renderer of their own.
const iconCache = {};
let iconRenderer = null, iconScene = null, iconCam = null;
function iconSetup() {
  if (iconRenderer !== null) return !!iconRenderer;
  try {
    iconRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    iconRenderer.setSize(96, 96);
    iconRenderer.outputColorSpace = THREE.SRGBColorSpace;
    iconScene = new THREE.Scene();
    iconScene.add(new THREE.HemisphereLight('#fff8ee', '#c9a27e', 1.4));
    const l = new THREE.DirectionalLight('#fff1dc', 1.8); l.position.set(-2, 5, 3); iconScene.add(l);
    iconCam = new THREE.OrthographicCamera(-0.62, 0.62, 0.62, -0.62, 0.1, 20);
    iconCam.position.set(0, 3.2, 2.2); iconCam.lookAt(0, 0.12, 0);
  } catch (e) { iconRenderer = false; }
  return !!iconRenderer;
}
function toolIcon(id) {
  if (iconCache[id]) return iconCache[id];
  if (id === 'remove' || !iconSetup()) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const c2 = cv.getContext('2d');
    c2.translate(32, 32);
    c2.fillStyle = '#fdf3e6'; c2.beginPath(); c2.roundRect ? c2.roundRect(-19, -19, 38, 38, 9) : c2.rect(-19, -19, 38, 38); c2.fill();
    c2.strokeStyle = '#5d4030'; c2.lineWidth = 2; c2.stroke();
    c2.strokeStyle = '#c06a5a'; c2.lineWidth = 4; c2.lineCap = 'round';
    c2.beginPath(); c2.moveTo(-8, -8); c2.lineTo(8, 8); c2.moveTo(8, -8); c2.lineTo(-8, 8); c2.stroke();
    return (iconCache[id] = cv.toDataURL('image/png'));
  }
  let g;
  if (id === 'belt') g = MD.beltModel(0, {}, null, false, null);
  else if (id === 'floor') { g = new THREE.Group(); g.add(MD.floorModel([[-1, -1], [0, -1], [-1, 0], [0, 0]])); g.scale.setScalar(0.55); }
  else if (id === 'ramp') { g = MD.beltModel(0, {}, null, false, { lift: 'up', gap: null }); g.position.x = -0.1; }
  else g = MD.machineModel(id, f.newMachine(id, 0).cfg);
  iconScene.add(g);
  iconRenderer.render(iconScene, iconCam);
  iconScene.remove(g);
  return (iconCache[id] = iconRenderer.domElement.toDataURL('image/png'));
}
function icoImg(id) { return `<img src="${toolIcon(id)}" alt="" />`; }
function topIco(t) { return TOP_ART.includes(t) ? `<img src="${spriteUrl(`t/${t}`)}" alt="" />` : (TOPS[t].ico || (TOPS[t].draw === 'coin' ? '🪙' : '•')); }

// ---------- bench (selected machine) ----------
function useHTML(c, r) {
  const u = f.usage(c, r);
  if (!u) return '<span class="muted">Run it a few seconds to see how busy it is.</span>';
  const p = (x) => Math.round(x * 100);
  const bar = `<span class="use-bar"><i class="w" style="width:${p(u.work)}%"></i><i class="b" style="width:${p(u.full)}%"></i></span>`;
  const t = f.at(c, r);
  const waiting = MACHINES[t.type].source ? 'out of money' : 'waiting';
  let s = `${bar}<span>working ${p(u.work)}%, ${waiting} ${p(u.wait)}%, backed up ${p(u.full)}%</span>`;
  const helper = Object.keys(MACHINES).find((k) => MACHINES[k].module === t.type);
  if (slowTile && slowTile.c === c && slowTile.r === r) s += `<b class="slow">The slowest on the floor. ${helper ? `Stand a ${MACHINES[helper].name} beside it, or fork` : 'Fork'} the belt before it and add a second.</b>`;
  return s;
}
function paintUse() {
  const el = $('bench-use');
  if (el && selected && selected.c != null) el.innerHTML = useHTML(selected.c, selected.r);
}
function renderBench() {
  const b = $('bench');
  if (selected && selected.hatch) {
    const h = f.hatch;
    const edge = ['east', 'south', 'west', 'north'][h.d];
    const [prev, next] = h.d % 2 ? ['West', 'East'] : ['North', 'South'];
    b.innerHTML = `<div class="title">Hatch to the shop</div><span class="muted">Sells whatever a belt runs off the floor's ${edge} edge into it. Drag it to any outside wall to move it; the shop and its customers come with it, and new floor cannot be built over them.</span><span class="spacer"></span><button type="button" class="tiny" data-act="hatch-prev">${prev}</button><button type="button" class="tiny" data-act="hatch-next">${next}</button>`;
    return;
  }
  const t = selected && selected.c != null && f.at(selected.c, selected.r);
  if (!t) {
    if (tool) {
      const name = tool === 'belt' ? 'Belt' : tool === 'ramp' ? 'Bridge ramp' : tool === 'floor' ? 'Build floor' : tool === 'remove' ? 'Take back' : MACHINES[tool].name;
      const extra = tool === 'ramp' && hover ? ` This one would go <b>${f.rampLiftAt(hover.c, hover.r, toolDir)}</b>.` : '';
      b.innerHTML = `<div class="title"><span class="ico">${icoImg(tool)}</span>${name}</div><span class="muted">${tool === 'floor' ? '' : `Facing ${DIR_NAME[toolDir]}.`}${extra} ${tool === 'floor' ? `Drag out a rectangle touching the floor; ${money(FLOOR_COST)} a tile.` : (TOUCH ? 'Tap the floor to place.' : 'Press <b>R</b> to turn, click the floor to place,')}${TOUCH ? '' : ' <b>Esc</b> to put it down.'}</span><span class="spacer"></span>${tool === 'floor' || tool === 'remove' ? '' : '<button type="button" class="tiny" data-act="rotate-tool">Turn</button>'}<button type="button" class="tiny" data-act="drop-tool">Put down</button>`;
    } else {
      b.innerHTML = `<span class="muted">Click a machine or the hatch to open it here. Pick something from the Build tab to place it. Drag the empty floor to look about.</span>`;
    }
    return;
  }
  if (t.kind === 'belt') {
    const jam = f.tileStuck(selected.c, selected.r);
    const what = t.lift ? `Bridge ramp, going ${t.lift}` : 'Belt';
    const pair = t.lift === 'up' ? f.rampAt(selected.c, selected.r) : null;
    const note = t.lift === 'up' ? (pair ? ` Comes down ${pair.gap + 1} tile${pair.gap ? 's' : ''} on.` : ' Nothing to come down onto yet.') : '';
    b.innerHTML = `<div class="title"><span class="ico">${icoImg(t.lift ? 'ramp' : 'belt')}</span>${what}</div><span class="muted">Facing ${DIR_NAME[t.dir]}.${note} ${t.items.length ? `${t.items.length} on it.` : 'Empty.'}</span>${jam ? `<span class="warn">Stuck: ${blockText(jam)}</span>` : ''}<span class="spacer"></span><button type="button" class="tiny" data-act="rotate">Turn</button><button type="button" class="tiny" data-act="remove">Take back (${pence(refundOf(t))})</button>`;
    return;
  }
  const u = f.unlocked;
  const def = MACHINES[t.type];
  const parts = [`<div class="title"><span class="ico">${icoImg(t.type)}</span>${def.name}</div>`];
  if (def.cfgKind === 'glaze') parts.push(`<div class="group"><span>Glaze</span>${u.glazes.map((g) => `<button type="button" class="chip${t.cfg === g ? ' active' : ''}" data-cfg="${g}"><span class="sw" style="background:${GLAZES[g].col}"></span>${GLAZES[g].name} <small>${GLAZES[g].cost}p</small></button>`).join('')}</div>`);
  if (def.cfgKind === 'fill') parts.push(`<div class="group"><span>Filling</span>${u.fillings.map((fl) => `<button type="button" class="chip${t.cfg === fl ? ' active' : ''}" data-cfg="${fl}"><span class="sw" style="background:${FILLINGS[fl].col}"></span>${FILLINGS[fl].name} <small>${FILLINGS[fl].cost}p</small></button>`).join('')}</div>`);
  if (def.cfgKind === 'batch') parts.push(`<div class="group"><span>Recipe</span>${u.batches.map((x) => `<button type="button" class="chip${t.cfg === x ? ' active' : ''}" data-cfg="${x}" title="${BATCHES[x].mix}">${BATCHES[x].name}</button>`).join('')}<span class="muted">${BATCHES[t.cfg] ? BATCHES[t.cfg].mix : ''}</span></div>`);
  if (def.cfgKind === 'top') parts.push(`<div class="group"><span>Topping</span>${u.tops.map((x) => `<button type="button" class="chip${t.cfg === x ? ' active' : ''}" data-cfg="${x}"><span class="em">${topIco(x)}</span>${TOPS[x].name} <small>${TOPS[x].cost}p</small></button>`).join('')}</div>`);
  if (def.shelf) {
    const sh = shelfDef(def.shelf);
    const pct = Math.round(t.stock / SHELF_CAP * 100);
    parts.push(`<div class="group"><span>Stock</span><span class="use-bar"><i class="w" style="width:${pct}%"></i></span><span class="muted">${t.stock} of ${SHELF_CAP}, a portion back every ${SHELF_RESTOCK}s. Every machine on the floor helps itself.</span></div>`);
    parts.push(`<span class="room-chips">${unlockChips(sh.unlock).join('')}</span>`);
  } else if (def.module) {
    const n = moduleLinkDirs(selected.c, selected.r, t).length;
    parts.push(`<span class="muted">${def.desc} ${n ? `Helping ${n} ${MACHINES[def.module].name.toLowerCase()}${n > 1 ? 's' : ''} now.` : `Nothing to help yet: stand it beside a ${MACHINES[def.module].name.toLowerCase()}.`}</span>`);
  } else if (!def.sink) {
    const helper = Object.keys(MACHINES).find((k) => MACHINES[k].module === t.type);
    const boosts = Math.min(MAX_BOOSTS, t.boosts || 0);
    const pips = Array.from({ length: MAX_BOOSTS }, (_, i) => `<span class="pip${i < boosts ? ' on' : ''}"></span>`).join('');
    const rate = def.source ? `one every ${procTime(t).toFixed(1)}s` : `${procTime(t).toFixed(1)}s each`;
    const how = helper ? (f.unlocked.machines.includes(helper) ? `Stand a ${MACHINES[helper].name} beside it for a third off each (two at most).` : `A ${MACHINES[helper].name} would help: ${whereUnlocked(helper).toLowerCase()}`) : '';
    parts.push(`<div class="group"><span>Speed</span><span class="pip-row">${pips}</span><span class="muted">${rate}. ${how}</span></div>`);
    parts.push(`<div class="group"><span>Last ${USE_WINDOW}s</span><span id="bench-use" class="use">${useHTML(selected.c, selected.r)}</span></div>`);
  }
  if (t.stuck > STUCK_AFTER && HARD_BLOCK[t.why]) parts.push(`<span class="warn">Stuck: ${blockText(t.why)}</span>`);
  parts.push(`<span class="muted">Drag it on the floor to move it.</span>`);
  if (t.type === 'bin') parts.push(`<span class="muted">${f.binned} thing${f.binned === 1 ? '' : 's'} binned so far.</span>`);
  parts.push(`<span class="spacer"></span>`);
  if (!def.sink && !def.module && !def.shelf) parts.push(`<button type="button" class="tiny" data-act="rotate">Turn</button>`);
  parts.push(`<button type="button" class="tiny" data-act="remove">Take back (${pence(refundOf(t))})</button>`);
  b.innerHTML = parts.join('');
}

// ---------- overlays ----------
function overlay(title, html, actions) {
  $('overlay-title').textContent = title;
  $('overlay-body').innerHTML = html;
  const box = $('overlay-actions');
  box.innerHTML = '';
  for (const a of actions) {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.textContent = a.label;
    if (a.primary) btn.className = 'primary';
    btn.addEventListener('click', () => { $('overlay').hidden = true; if (a.fn) a.fn(); });
    box.appendChild(btn);
  }
  $('overlay').hidden = false;
}

// ---------- input ----------
function removeAt(c, r) {
  f.removeTile(c, r);
  if (selected && selected.c === c && selected.r === r) selected = null;
}
const pointers = new Map();
let pinch = null;
// how far across the floor one pixel is, at the point looked at
const worldPerPx = () => 2 * cam.fit * cam.zoom * Math.tan(FOV * Math.PI / 360) / Math.max(100, cam.h);
function startPan(ev) {
  const p = floorPoint(ev);
  drag = { pan: true, start: p, pan0: cam.pan.clone(), moved: false, x: ev.clientX, y: ev.clientY };
}
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* a pointer the browser no longer has */ }
  if (pointers.size === 2) {
    // two fingers: pinch to zoom, move together to pan; whatever one finger began stops
    painting = false; lastPaint = null; drag = null;
    const [a, b] = [...pointers.values()];
    // mode stays open until the fingers have moved: both sliding up or down together, the
    // same distance apart, is a tilt (as in a maps app); anything else pinches and pans
    pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom: cam.zoom, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      pan0: cam.pan.clone(), pitch0: cam.pitchWant, start: new Map([...pointers].map(([id, p]) => [id, { ...p }])), mode: null };
    return;
  }
  if (e.button === 1) { startPan(e); return; }
  if (e.button === 0 && !tool && hatchAt(e)) {   // pick the hatch up to slide it round the walls
    selected = { hatch: true }; drag = { hatch: true, to: null, moved: false };
    dirty(); return;
  }
  if (e.button === 2) { drag = { tilt: true, y: e.clientY, pitch0: cam.pitchWant, moved: false, take: thingAt(e) }; return; }
  if (tool === 'floor') {
    // draw out a rectangle of new floor from here
    const a = gridTileAt(e);
    if (a) drag = { floor: true, a, b: a };
    return;
  }
  const t = tool && tool !== 'remove' ? tileAt(e) : thingAt(e);
  if (!t) { if (!tool) { startPan(e); if (selected) { selected = null; dirty(); } } return; }
  if (tool === 'belt') { painting = true; lastPaint = t; f.placeBelt(t.c, t.r, toolDir); return; }
  if (tool === 'ramp') { f.placeRamp(t.c, t.r, toolDir); return; }
  if (tool === 'remove') { removeAt(t.c, t.r); return; }
  if (tool) { f.placeMachine(t.c, t.r, tool, toolDir); return; }
  const g = f.at(t.c, t.r);
  if (g) { selected = { c: t.c, r: t.r }; drag = { from: t, at: t, moved: false }; }
  else { selected = null; startPan(e); }
  dirty();
});
canvas.addEventListener('pointermove', (e) => {
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (!pinch.mode) {
      const moves = [...pointers].map(([id, p]) => { const s0 = pinch.start.get(id) || p; return { dx: p.x - s0.x, dy: p.y - s0.y }; });
      const far = Math.max(...moves.map((m) => Math.hypot(m.dx, m.dy)));
      if (far > 12) {
        const [m1, m2] = moves;
        const together = Math.sign(m1.dy) === Math.sign(m2.dy) && Math.abs(m1.dy) > 2 * Math.abs(m1.dx) && Math.abs(m2.dy) > 2 * Math.abs(m2.dx);
        pinch.mode = together && Math.abs(d - pinch.d) < Math.max(24, pinch.d * 0.15) ? 'tilt' : 'pinch';
      }
    }
    if (pinch.mode === 'tilt') {
      const s0 = [...pinch.start.values()];
      const dy = (a.y + b.y - s0[0].y - s0[1].y) / 2;
      cam.zoom = pinch.zoom; cam.pan.copy(pinch.pan0);
      cam.pitchWant = cam.pitch = Math.max(PITCH_LOW, Math.min(PITCH_TOP, pinch.pitch0 + dy * TILT_PER_PX));
      const top = cam.pitchWant > PITCH_TOP - 0.08;
      if (top !== cam.top) { cam.top = top; syncCamButtons(); }
      return;
    }
    cam.zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, pinch.zoom * pinch.d / Math.max(20, d)));
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const k = worldPerPx();
    const dx = mid.x - pinch.mid.x, dy = mid.y - pinch.mid.y;
    const s = Math.sin(cam.yaw), c = Math.cos(cam.yaw);
    cam.pan.set(pinch.pan0.x - (dx * c + dy * s) * k, pinch.pan0.y - (-dx * s + dy * c) * k / Math.sin(cam.pitch));
    clampPan();
    return;
  }
  if (drag && drag.tilt) {
    // right-drag tilts: down looks more from above, up more from the side
    const dy = e.clientY - drag.y;
    if (Math.abs(dy) > 3) drag.moved = true;
    if (!drag.moved) return;
    cam.pitchWant = cam.pitch = Math.max(PITCH_LOW, Math.min(PITCH_TOP, drag.pitch0 + dy * TILT_PER_PX));
    const top = cam.pitchWant > PITCH_TOP - 0.08;
    if (top !== cam.top) { cam.top = top; syncCamButtons(); }
    canvas.style.cursor = 'ns-resize';
    return;
  }
  if (drag && drag.pan) {
    // the floor point that was under the pointer stays under it
    const k = worldPerPx();
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
    const s = Math.sin(cam.yaw), c = Math.cos(cam.yaw);
    cam.pan.set(drag.pan0.x - (dx * c + dy * s) * k, drag.pan0.y - (-dx * s + dy * c) * k / Math.sin(cam.pitch));
    clampPan();
    canvas.style.cursor = 'grabbing';
    return;
  }
  if (drag && drag.hatch) {
    const p = floorPoint(e);
    if (!p) return;
    const to = f.hatchNear(p.x, p.z);
    if (to && !sameH(to, drag.to)) { drag.to = to; drag.moved = !sameH(to, f.hatch); }
    hover = null; hoverHatch = false; canvas.style.cursor = 'grabbing';
    return;
  }
  if (drag && drag.floor) {
    const b = gridTileAt(e);
    if (b) drag.b = b;
    return;
  }
  hoverAny = tool === 'floor' ? gridTileAt(e) : null;
  const t = tileAt(e);
  const was = hover;
  hover = tool || drag ? t : thingAt(e);
  if (tool === 'ramp' && (!was !== !hover || (was && hover && (was.c !== hover.c || was.r !== hover.r)))) dirty();
  hoverHatch = !tool && !drag && hatchAt(e);
  canvas.style.cursor = hoverHatch && !drag ? 'grab' : '';
  if (drag) {
    // dragging off the floor puts it back where it came from
    const to = t || drag.from;
    if (to.c !== drag.at.c || to.r !== drag.at.r) {
      drag.at = to;
      drag.moved = !(to.c === drag.from.c && to.r === drag.from.r);
    }
    return;
  }
  if (!painting || !t || !lastPaint) return;
  if (t.c === lastPaint.c && t.r === lastPaint.r) return;
  const dc = t.c - lastPaint.c, dr = t.r - lastPaint.r;
  if (Math.abs(dc) + Math.abs(dr) !== 1) { lastPaint = t; return; }   // jumped; just carry on from here
  const d = dc === 1 ? 0 : dr === 1 ? 1 : dc === -1 ? 2 : 3;
  const prev = f.at(lastPaint.c, lastPaint.r);
  if (prev && prev.kind === 'belt' && !prev.lift) f.placeBelt(lastPaint.c, lastPaint.r, d);   // re-aims it; a belt over a belt costs nothing
  toolDir = d;
  f.placeBelt(t.c, t.r, d, true);
  lastPaint = t;
});
const stopPointer = (e) => {
  pointers.delete(e.pointerId);
  if (pinch) { if (pointers.size < 2) pinch = null; return; }
  painting = false; lastPaint = null;
  if (drag) {
    if (drag.tilt) {
      // a right-click that never moved is still a take-back
      if (!drag.moved && drag.take) removeAt(drag.take.c, drag.take.r);
    } else if (drag.hatch) {
      if (drag.to && f.placeHatch(drag.to)) roomsDirty = true;
      selected = { hatch: true };
    } else if (drag.floor) {
      f.buildFloor(drag.a.c, drag.a.r, drag.b.c, drag.b.r);
    } else if (!drag.pan && drag.moved && f.moveTile(drag.from, drag.at)) selected = { c: drag.at.c, r: drag.at.r };
    drag = null;
    canvas.style.cursor = '';
    dirty();
  }
};
canvas.addEventListener('pointerup', stopPointer);
canvas.addEventListener('pointercancel', stopPointer);
canvas.addEventListener('pointerleave', () => { hover = null; hoverHatch = false; if (!drag) canvas.style.cursor = ''; });
canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoomBy(e.deltaY > 0 ? 1.1 : 1 / 1.1); }, { passive: false });

document.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if (!$('overlay').hidden || !$('help').hidden) return;
  const k = e.key.toLowerCase();
  if (k === 'r') {
    if (tool) toolDir = (toolDir + 1) % 4;
    else if (selected && selected.c != null) f.rotate(selected.c, selected.r);
    ghostKey = '';
    dirty();
  } else if (k === 'escape') { tool = null; selected = null; dirty(); }
  else if (k === 'delete' || k === 'backspace') { if (selected && selected.c != null) removeAt(selected.c, selected.r); }
  else if (k === ' ') { e.preventDefault(); speed = speed === 0 ? 1 : 0; syncSpeedButtons(); }
  else if (k === 'b') { tool = 'belt'; selected = null; dirty(); }
  else if (k === 'x') { tool = 'remove'; selected = null; dirty(); }
  else if (k === 'q') turn(-1);
  else if (k === 'e') turn(1);
  else if (k === 't') topDown();
  else if (k === '+' || k === '=') zoomBy(1 / 1.15);
  else if (k === '-' || k === '_') zoomBy(1.15);
  else if (k.startsWith('arrow')) {
    e.preventDefault();
    const v = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k];
    const s = Math.sin(cam.yaw), c = Math.cos(cam.yaw);
    cam.pan.x += (v[0] * c + v[1] * s) * 0.8; cam.pan.y += (-v[0] * s + v[1] * c) * 0.8;
    clampPan();
  }
});
document.querySelectorAll('[data-cam]').forEach((b) => b.addEventListener('click', () => {
  const a = b.dataset.cam;
  if (a === 'left') turn(-1); else if (a === 'right') turn(1); else if (a === 'top') topDown();
  else if (a === 'in') zoomBy(1 / 1.2); else if (a === 'out') zoomBy(1.2);
  else if (a === 'home') { cam.zoom = 1; cam.pan.set(0, 0); }
}));

$('side-body').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-tool]');
  if (!btn) return;
  const id = btn.dataset.tool;
  tool = tool === id ? null : id;
  selected = null;
  dirty();
});
$('bench').addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  const t = selected && selected.c != null && f.at(selected.c, selected.r);
  if (btn.dataset.cfg && t) { f.setCfg(selected.c, selected.r, btn.dataset.cfg); return; }
  switch (btn.dataset.act) {
    case 'hatch-prev': f.moveHatch(f.hatch.wall, f.hatch.at - 1); roomsDirty = true; break;
    case 'hatch-next': f.moveHatch(f.hatch.wall, f.hatch.at + HATCH_SPAN); roomsDirty = true; break;
    case 'rotate': if (t) f.rotate(selected.c, selected.r); break;
    case 'remove': if (t) removeAt(selected.c, selected.r); break;
    case 'rotate-tool': toolDir = (toolDir + 1) % 4; ghostKey = ''; break;
    case 'drop-tool': tool = null; break;
  }
  dirty();
});
document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));
function setTab(name) {
  tab = name;
  document.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('active', x.dataset.tab === name));
  $('plaque').textContent = { build: 'Build', goals: 'Orders', recipes: 'Recipe Book' }[name] || 'Build';
  hideTip();
  renderSide();
}
const levelBox = $('hud-level-wrap');
levelBox.addEventListener('click', () => setTab('goals'));
levelBox.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setTab('goals'); } });

// Hovering a recipe in the book spells out what goes into it. A finger cannot hover, so on
// touch a tap shows it, a second tap or a tap anywhere else puts it away.
const sideBody = $('side-body');
let lastPointer = 'mouse', tipAtDown = null;
document.addEventListener('pointerdown', (e) => {
  lastPointer = e.pointerType || 'mouse';
  tipAtDown = tipKey;
  if (lastPointer === 'touch' && tipKey && !e.target.closest('[data-tip], #tip')) hideTip();
}, true);
sideBody.addEventListener('click', (e) => {
  if (lastPointer !== 'touch') return;
  const row = e.target.closest('[data-tip]');
  if (!row) return;
  if (tipAtDown === row.dataset.tip) { hideTip(); return; }
  const html = TIPS.get(row.dataset.tip);
  if (html) showTip(row, html, row.dataset.tip);
});
sideBody.addEventListener('mouseover', (e) => {
  if (lastPointer === 'touch') return;
  const row = e.target.closest('[data-tip]');
  if (!row) return;
  const html = TIPS.get(row.dataset.tip);
  if (html) showTip(row, html, row.dataset.tip);
});
sideBody.addEventListener('mouseout', (e) => {
  if (lastPointer === 'touch') return;
  if (!e.relatedTarget || !e.relatedTarget.closest || !e.relatedTarget.closest('[data-tip]')) hideTip();
});
sideBody.addEventListener('scroll', reanchorTip);
sideBody.addEventListener('mouseleave', () => { if (lastPointer !== 'touch') hideTip(); });
document.querySelectorAll('.speed button').forEach((b) => b.addEventListener('click', () => { speed = Number(b.dataset.speed); syncSpeedButtons(); }));
function syncSpeedButtons() {
  document.querySelectorAll('.speed button').forEach((b) => b.classList.toggle('active', Number(b.dataset.speed) === speed));
}
$('btn-help').addEventListener('click', () => { $('help').hidden = false; });
$('btn-help-close').addEventListener('click', () => { $('help').hidden = true; });
function freshFactory() {
  f.fresh(); selected = null; tool = null; drag = null;
  caseLog.length = 0; roomsDirty = true; refit = true; cam.pan.set(0, 0); cam.zoom = 1;
  dirty();
}
$('btn-reset').addEventListener('click', () => {
  overlay('Start a new factory?', '<p>This clears the floor, the cash, the rooms and every order you have filled. The recipe book is wiped too.</p>', [
    { label: 'Keep going' },
    { label: 'Start over', primary: true, fn: () => { save.clear(); freshFactory(); save.save(f.serialize()); welcome(); } },
  ]);
});
function syncSoundButton() {
  $('btn-sound').textContent = `Sound: ${audio.on ? 'on' : 'off'}`;
  $('btn-sound').setAttribute('aria-pressed', String(audio.on));
}
$('btn-sound').addEventListener('click', () => { audio.toggle(); syncSoundButton(); sfx('tick'); });

// ---------- sound ----------
function sfx(kind) {
  const tone = (freq, delay, dur, type, vol) => audio.tone({ freq, delay, dur, type: type || 'sine', vol: vol || 0.08, attack: 0.01 });
  if (kind === 'sell') { tone(880, 0, 0.12, 'triangle'); tone(1320, 0.08, 0.16, 'triangle'); }
  else if (kind === 'meh') { tone(220, 0, 0.18, 'sawtooth', 0.04); }
  else if (kind === 'place') { tone(330, 0, 0.06, 'square', 0.05); tone(440, 0.05, 0.08, 'square', 0.05); }
  else if (kind === 'tick') { tone(600, 0, 0.04, 'square', 0.03); }
  else if (kind === 'bad') { tone(160, 0, 0.2, 'sawtooth', 0.05); }
  else if (kind === 'level') { [523, 659, 784, 1046].forEach((fr, i) => tone(fr, i * 0.09, 0.22, 'triangle', 0.07)); }
}

window.addEventListener('beforeunload', () => save.save(f.serialize()));

function welcome() {
  overlay('Welcome to Donut Works', `
    <p>You have a bare kitchen, <b>${money(START_CASH)}</b>, and Mrs Badger at the counter wanting ten donuts.</p>
    <p>A <b>Mixer</b> plops out dough. A <b>Ring Press</b> punches the hole. A <b>Fryer</b> cooks it. Run the last belt into the <b>hatch to the shop</b> on the right and it sells. Join them with <b>belts</b>, watch the arrows, and the money looks after itself.</p>
    <p>Belts merge when one runs into the side of another, and fork when one leads away off the side; when two lines have to cross, a <b>bridge</b> lifts one over. Filled orders earn <b>stars</b>, and stars unlock shelves of new things to put on a donut. When the kitchen gets crowded, the <b>Build floor</b> tool makes it bigger, at a price. Then find out what happens when you put a whole pickle on one.</p>
    ${TOUCH ? '<p>Drag the empty floor to look about, pinch to zoom, slide two fingers up or down to tilt, and the arrows by the floor turn the room.</p>' : '<p>Drag the empty floor to look about, <b>Q</b> and <b>E</b> turn the room, and <b>T</b> looks straight down.</p>'}`,
  [{ label: 'How to play', fn: () => { $('help').hidden = false; } }, { label: 'Open the factory', primary: true }]);
}

// ---------- boot ----------
syncSoundButton();
syncCamButtons();
if (!f.loaded) welcome();
renderSide(); renderBench();
loop.start();

// The debug handle, for tests and the console.
expose('__donut', {
  factory: f,
  state: () => f.state(),
  levelDef, LEVELS, RECIPES, GLAZES, FILLINGS, TOPS, MYSTERIES, SHELVES, ANIMALS,
  setLevel: (i) => { f.setLevel(i); renderSide(); },
  grant: (n) => { f.cash += n; renderSide(); },
  stars: (n) => { f.rep += n; dirty(); },
  sellFake: (it) => f.sell(it, 0, 0),
  valueOf: (it) => f.valueOf(it),
  // building and running a line by hand: setSpeed(0) stops the factory, step() drives it
  get grid() { return f.grid; }, MACHINES,
  fresh: freshFactory,
  place: (c, r, type, dir) => f.placeMachine(c, r, type, dir),
  belt: (c, r, dir, paint) => f.placeBelt(c, r, dir, paint),
  ramp: (c, r, dir) => f.placeRamp(c, r, dir),
  floor: (c0, r0, c1, r1) => f.buildFloor(c0, r0, c1, r1),
  setSpeed: (v) => { speed = v; syncSpeedButtons(); },
  // the hatch slides along the kitchen's right, left or bottom wall, and opens on the bench
  get hatch() { return f.hatch; }, moveHatch: (wall, at) => { f.moveHatch(wall, at); roomsDirty = true; dirty(); },
  selectHatch: () => { selected = { hatch: true }; dirty(); },
  select: (c, r) => { selected = { c, r }; dirty(); }, get slowTile() { return slowTile; },
  step: (sec) => { for (let t = 0; t < sec; t += SIM_STEP) f.simulate(SIM_STEP); },
  // draw a frame now, whatever the loop is doing, so a test can look at it straight away
  draw: () => { if (roomsDirty) buildRooms(); if (layoutCheck) rebuildLayout(); if (shopDirty) buildShop(); if (caseDirty) fillCase(); render(1); },
  // the camera: turn(±1) a quarter, topDown(true/false), zoom 1 = fitted
  turn: (by) => { turn(by); cam.yaw = cam.yawTo; },
  topDown: (on) => { topDown(on); cam.pitch = cam.pitchWant; },
  tilt: (deg) => { cam.pitchWant = cam.pitch = deg * Math.PI / 180; cam.top = cam.pitchWant > PITCH_TOP - 0.08; syncCamButtons(); },
  look: (zoom, x = 0, z = 0) => { cam.zoom = zoom; cam.pan.set(x, z); },
  get camera() { return { yaw: cam.yawTo, top: cam.top, pitch: cam.pitchWant * 180 / Math.PI, zoom: cam.zoom, pan: [cam.pan.x, cam.pan.y] }; },
  // where a tile's centre is on the page, for driving real pointer events at it
  tileToClient: (c, r, y = 0) => {
    const p = toScreen(c + 0.5, y, r + 0.5), rect = canvas.getBoundingClientRect();
    return { x: rect.left + p.x, y: rect.top + p.y };
  },
  worldToClient: (x, y, z) => { const p = toScreen(x, y, z), rect = canvas.getBoundingClientRect(); return { x: rect.left + p.x, y: rect.top + p.y }; },
  // what a pointer at this page position would hit: the floor tile, and the thing it would pick
  pickAt: (x, y) => { const e = { clientX: x, clientY: y }; return { floor: tileAt(e), thing: thingAt(e), hatch: hatchAt(e) }; },
  // what the scene holds, to check it against the grid
  scene: () => ({
    belts: beltMeshes.size, machines: machineMeshes.size, items: itemMeshes.size, animals: animals.map((a) => a.id),
    floorTiles: f.floorSize, floorMeshes: roomLayer.children.filter((o) => o.userData.floor).length, labels: tagEls.size,
  }),
  sprites: IMG,
  text: () => JSON.stringify({ cash: f.cash, level: f.level, sold: f.sold, rep: f.rep, floor: f.floorSize, goals: f.goals.map((g) => `${g.count}/${g.n}`) }),
});
