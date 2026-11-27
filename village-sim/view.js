/* Village Sim: the screen. Paints the village from straight above with the roofs off (walls,
   floors and furniture, all in code), and turns taps, drags, pinches, keys and pen strokes
   into sim.js verbs. The rules are in sim.js; see PLAN.md for the game. */
import { createVillage } from './sim.js';
import { readSeed, writeSeed } from '../lib/seed.js';
import { newSeed, hash2 } from '../lib/rng.js';
import { store } from '../lib/save.js';
import { createAudio } from '../lib/audio.js';
import { fixedLoop } from '../lib/loop.js';
import { expose } from '../lib/debug.js';

// ---------- constants ----------
const T = 24;                         // world pixels per tile
const SAVE = store('village-sim-save-v1');
const SAVE_EVERY = 20;                // real seconds between saves
const TOAST_SECS = 5;
const MAX_Z = 3;
const NEEDS = [['hunger', 'Hunger'], ['rest', 'Rest'], ['company', 'Company'], ['cheer', 'Cheer']];
const TOOLS = [
  { id: 'look', name: 'Look', ico: '👆' },
  { id: 'path', name: 'Path', ico: '▦', cost: '£1' },
  { id: 'foundation', name: 'Foundation', ico: '🧱', kind: true },
  { id: 'rooms', name: 'Rooms', ico: '🏷️' },
  { id: 'allotment', name: 'Allotment', ico: '🥕', kind: true },
  { id: 'flowers', name: 'Flowers', ico: '🌷', decor: true },
  { id: 'bench', name: 'Bench', ico: '🪑', decor: true },
  { id: 'objects', name: 'Objects', ico: '🪑' },
  { id: 'clear', name: 'Clear', ico: '🪓' },
];
// how each kind of place looks: walls, floor, and the furniture
const LOOK = {
  cottage:   { wall: '#efe4c9', edge: '#8c7c5c', floor: '#c69d72', floor2: '#bd9469' },
  grocer:    { wall: '#b5553e', edge: '#6e2e20', floor: '#ece6d4', floor2: '#d9d0b8', checker: true },
  bakery:    { wall: '#d0995a', edge: '#7a5328', floor: '#d8a47a', floor2: '#cc976c', checker: true },
  tearoom:   { wall: '#efd6d0', edge: '#9a6f68', floor: '#cdb79c', floor2: '#c3ad92' },
  pub:       { wall: '#73604f', edge: '#3b2e24', floor: '#7d5b3e', floor2: '#735337' },
  allotment: { fence: '#8a6a42', floor: '#7a5636', floor2: '#704d2f' },
  foundation:{ wall: '#aa9e86', edge: '#655b49', floor: '#b7aa8e', floor2: '#aa9d82' },
};
const GOOD_COL = { veg: '#e0822e', groceries: '#c9b27a', flour: '#f4efe3', bread: '#c98a3e', tea: '#6e9c5a', ale: '#a8662a' };

// ---------- the sim ----------
const $ = (id) => document.getElementById(id);
const w = createVillage({ on: onEvent });
const { S, P, V, MW, MH, G, O, KINDS, BUILDABLE, DECOR, OBJECTS, TAX, TAX_ORDER } = w;

// ---------- touch screens ----------
// Any touch screen (or the first finger or pen on the glass) sets <html class="has-touch">;
// `pointer: coarse` alone would miss a Surface with its keyboard attached.
(() => {
  const root = document.documentElement;
  if (window.matchMedia && matchMedia('(any-pointer: coarse)').matches) root.classList.add('has-touch');
  addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') root.classList.add('has-touch'); }, true);
  addEventListener('contextmenu', (e) => { if (e.target === canvas) e.preventDefault(); }, true);
})();

// ---------- sound ----------
const audio = createAudio('village-sim-sound');
const lastSfx = {};
function sfx(name) {
  const now = performance.now();
  if (now - (lastSfx[name] || 0) < (name === 'till' || name === 'dig' ? 300 : 80)) return;
  lastSfx[name] = now;
  const t = (o) => audio.tone(o), n = (o) => audio.noise(o);
  switch (name) {
    case 'build': t({ freq: 330, dur: 0.12, type: 'triangle', vol: 0.05 }); t({ freq: 440, dur: 0.16, type: 'triangle', vol: 0.05, delay: 0.1 }); n({ dur: 0.12, freq: 600, vol: 0.03 }); break;
    case 'place': t({ freq: 620, dur: 0.05, type: 'triangle', vol: 0.03 }); break;
    case 'clear': n({ dur: 0.18, freq: 900, to: 300, vol: 0.05 }); break;
    case 'hire': t({ freq: 523, dur: 0.1, vol: 0.05 }); t({ freq: 784, dur: 0.18, vol: 0.05, delay: 0.09 }); break;
    case 'till': t({ freq: 1568, dur: 0.07, type: 'triangle', vol: 0.018 }); t({ freq: 2093, dur: 0.1, type: 'triangle', vol: 0.014, delay: 0.05 }); break;
    case 'coin': t({ freq: 1318, dur: 0.12, type: 'triangle', vol: 0.04 }); break;
    case 'dig': n({ dur: 0.1, freq: 500, vol: 0.02 }); break;
    case 'bake': t({ freq: 392, dur: 0.15, vol: 0.02 }); break;
    case 'want': [523, 659, 784, 1046].forEach((f, i) => t({ freq: f, dur: 0.2, vol: 0.045, delay: i * 0.09, type: 'triangle' })); break;
    case 'judged': [392, 523, 659, 784, 659, 1046].forEach((f, i) => t({ freq: f, dur: 0.26, vol: 0.05, delay: i * 0.13, type: 'triangle' })); break;
    case 'nope': t({ freq: 180, dur: 0.12, type: 'square', vol: 0.025 }); break;
  }
}

// ---------- events from the sim ----------
function onEvent(ev, d) {
  switch (ev) {
    case 'sfx': sfx(d); break;
    case 'toast': toast(d.text, d.tone); break;
    case 'notice': showNotice(d); break;
    case 'judged': showJudged(d); break;
    case 'want': break;
    case 'new-game': staticDirty = true; break;
    case 'save': save(); break;
  }
}
function save() {
  if (!S.started || titleUp) return;
  SAVE.save(w.serialize());
}

// ---------- toasts, hints ----------
function toast(text, tone) {
  const box = $('toasts');
  const el = document.createElement('div');
  el.className = 'toast ' + (tone || '');
  el.textContent = text;
  box.appendChild(el);
  while (box.children.length > 4) box.firstChild.remove();
  setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 600); }, TOAST_SECS * 1000);
}
let hintTimer = 0;
function hint(text, bad, secs) {
  const el = $('hint');
  if (!text) { el.hidden = true; return; }
  el.textContent = text; el.className = 'hint' + (bad ? ' bad' : ''); el.hidden = false;
  clearTimeout(hintTimer);
  if (secs) hintTimer = setTimeout(() => { el.hidden = true; }, secs * 1000);
}

// ---------- canvas and camera ----------
const canvas = $('screen');
const ctx = canvas.getContext('2d');
const viewEl = $('view');
let vw = 960, vh = 600, dpr = 1;
const cam = { x: 0, y: 0, z: 1 };
function resize() {
  const r = viewEl.getBoundingClientRect();
  dpr = Math.min(2, window.devicePixelRatio || 1);
  vw = Math.max(1, r.width); vh = Math.max(1, r.height);
  canvas.width = Math.round(vw * dpr); canvas.height = Math.round(vh * dpr);
  clampCam();
}
const minZ = () => Math.min(vw / (MW * T), vh / (MH * T));
function clampCam() {
  cam.z = Math.max(minZ(), Math.min(MAX_Z, cam.z));
  const ww = MW * T * cam.z, wh = MH * T * cam.z;
  cam.x = ww <= vw ? -(vw - ww) / 2 / cam.z : Math.max(0, Math.min(MW * T - vw / cam.z, cam.x));
  cam.y = wh <= vh ? -(vh - wh) / 2 / cam.z : Math.max(0, Math.min(MH * T - vh / cam.z, cam.y));
}
function centreOn(tx, ty) { cam.x = tx * T - vw / 2 / cam.z; cam.y = ty * T - vh / 2 / cam.z; clampCam(); }
function zoomAt(sx, sy, k) {
  const wx = sx / cam.z + cam.x, wy = sy / cam.z + cam.y;
  cam.z = Math.max(minZ(), Math.min(MAX_Z, cam.z * k));
  cam.x = wx - sx / cam.z; cam.y = wy - sy / cam.z;
  clampCam();
}
const toWorld = (sx, sy) => ({ x: sx / cam.z + cam.x, y: sy / cam.z + cam.y });
const toTile = (sx, sy) => { const p = toWorld(sx, sy); return { x: Math.floor(p.x / T), y: Math.floor(p.y / T), fx: p.x / T, fy: p.y / T }; };
new ResizeObserver(resize).observe(viewEl);

// ---------- painting helpers ----------
function rr(c, x, y, ww, hh, r) {
  c.beginPath();
  c.moveTo(x + r, y); c.arcTo(x + ww, y, x + ww, y + hh, r); c.arcTo(x + ww, y + hh, x, y + hh, r);
  c.arcTo(x, y + hh, x, y, r); c.arcTo(x, y, x + ww, y, r); c.closePath();
}
const jit = (x, y, k, amt) => (hash2(x, y, k) - 0.5) * amt;
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, ((n >> 16) & 255) * f)), g = Math.max(0, Math.min(255, ((n >> 8) & 255) * f)), b = Math.max(0, Math.min(255, (n & 255) * f));
  return 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')';
}

// ---------- the static layer: ground, places, furniture ----------
const layer = document.createElement('canvas');
layer.width = MW * T; layer.height = MH * T;
const lc = layer.getContext('2d');
let staticDirty = true;
let windows = [];                     // [x, y, w, h] in world px, lit at night

function paintGround() {
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const c = w.idx(x, y), g = w.ground[c], px = x * T, py = y * T;
    if (g === G.WATER) { lc.fillStyle = '#5b97ba'; lc.fillRect(px, py, T, T); continue; }
    if (g === G.PATH) {
      lc.fillStyle = shade('#d8c59c', 1 + jit(x, y, 4, 0.06)); lc.fillRect(px, py, T, T);
      lc.fillStyle = 'rgba(120,100,70,.25)';
      for (let k = 0; k < 4; k++) lc.fillRect(px + hash2(x, y, 10 + k) * (T - 2), py + hash2(x, y, 20 + k) * (T - 2), 2, 2);
      continue;
    }
    if (g === G.GREEN) {
      lc.fillStyle = (x % 2 ? '#8fbe62' : '#86b55a'); lc.fillRect(px, py, T, T);
      continue;
    }
    lc.fillStyle = shade('#78a454', 1 + jit(x, y, 1, 0.1)); lc.fillRect(px, py, T, T);
    if (hash2(x, y, 7) > 0.8) { lc.fillStyle = 'rgba(255,255,255,.35)'; lc.fillRect(px + hash2(x, y, 8) * 20, py + hash2(x, y, 9) * 20, 2, 2); }
    if (hash2(x, y, 5) > 0.9) { lc.fillStyle = 'rgba(240,210,80,.6)'; lc.fillRect(px + hash2(x, y, 6) * 20, py + hash2(x, y, 11) * 20, 2, 2); }
  }
  // the pond's bank
  lc.strokeStyle = '#a9cfe2'; lc.lineWidth = 2;
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    if (w.ground[w.idx(x, y)] !== G.WATER) continue;
    const edge = (dx, dy) => !w.inb(x + dx, y + dy) || w.ground[w.idx(x + dx, y + dy)] !== G.WATER;
    lc.beginPath();
    if (edge(0, -1)) { lc.moveTo(x * T, y * T + 1); lc.lineTo(x * T + T, y * T + 1); }
    if (edge(0, 1)) { lc.moveTo(x * T, y * T + T - 1); lc.lineTo(x * T + T, y * T + T - 1); }
    if (edge(-1, 0)) { lc.moveTo(x * T + 1, y * T); lc.lineTo(x * T + 1, y * T + T); }
    if (edge(1, 0)) { lc.moveTo(x * T + T - 1, y * T); lc.lineTo(x * T + T - 1, y * T + T); }
    lc.stroke();
    if (hash2(x, y, 31) > 0.85) { lc.fillStyle = '#5f9a4a'; lc.beginPath(); lc.ellipse(x * T + 12, y * T + 12, 5, 4, 0, 0, 7); lc.fill(); }
  }
}

function paintObstacles(trees) {
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const o = w.obst[w.idx(x, y)], px = x * T, py = y * T;
    if (trees && o === O.TREE) {
      const r = T * (0.55 + hash2(x, y, 41) * 0.2), ox = jit(x, y, 42, 6), oy = jit(x, y, 43, 6);
      lc.fillStyle = 'rgba(30,50,20,.3)'; lc.beginPath(); lc.ellipse(px + 15 + ox, py + 16 + oy, r, r * 0.8, 0, 0, 7); lc.fill();
      const base = hash2(x, y, 44) > 0.7 ? '#3f6f35' : '#4a7c3a';
      lc.fillStyle = base; lc.beginPath(); lc.arc(px + 12 + ox, py + 12 + oy, r, 0, 7); lc.fill();
      lc.fillStyle = shade(base, 1.18); lc.beginPath(); lc.arc(px + 9 + ox, py + 9 + oy, r * 0.55, 0, 7); lc.fill();
    }
    if (!trees && o === O.HEDGE) {
      lc.fillStyle = '#3c6a30';
      const n = (dx, dy) => w.inb(x + dx, y + dy) && w.obst[w.idx(x + dx, y + dy)] === O.HEDGE;
      rr(lc, px + (n(-1, 0) ? 0 : 3), py + (n(0, -1) ? 0 : 3), T - (n(-1, 0) ? 0 : 3) - (n(1, 0) ? 0 : 3), T - (n(0, -1) ? 0 : 3) - (n(0, 1) ? 0 : 3), 6);
      lc.fill();
      lc.fillStyle = 'rgba(255,255,255,.12)'; lc.fillRect(px + 6, py + 6, 4, 3); lc.fillRect(px + 14, py + 12, 3, 3);
    }
    if (!trees && o === O.FLOWERS) {
      lc.fillStyle = '#6b4a2e'; rr(lc, px + 2, py + 2, T - 4, T - 4, 6); lc.fill();
      const cols = ['#e8566a', '#f2c84b', '#f7f2f0', '#b07ad8', '#ff8c3a'];
      for (let k = 0; k < 9; k++) {
        lc.fillStyle = '#4f8a3a'; const fx = px + 5 + (k % 3) * 7, fy = py + 5 + ((k / 3) | 0) * 7;
        lc.fillRect(fx, fy + 1, 3, 3);
        lc.fillStyle = cols[(k + x * 3 + y) % cols.length]; lc.beginPath(); lc.arc(fx + 1.5, fy + 1, 2.4, 0, 7); lc.fill();
      }
    }
    if (!trees && o === O.BENCH) {
      lc.fillStyle = 'rgba(0,0,0,.2)'; lc.fillRect(px + 3, py + 9, T - 4, 9);
      lc.fillStyle = '#8a5a32'; lc.fillRect(px + 2, py + 7, T - 4, 8);
      lc.fillStyle = '#a8703e'; lc.fillRect(px + 2, py + 7, T - 4, 2); lc.fillRect(px + 2, py + 11, T - 4, 2);
      lc.fillStyle = '#5a3a20'; lc.fillRect(px + 2, py + 4, T - 4, 3);
    }
  }
}

function paintPlace(p) {
  const L = LOOK[p.kind], x0 = p.x * T, y0 = p.y * T, pw = p.w * T, ph = p.h * T;
  const fenced = KINDS[p.kind].fence;
  // floor
  for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) {
    lc.fillStyle = L.checker ? ((i + j) % 2 ? L.floor : L.floor2) : (j % 2 ? L.floor : L.floor2);
    lc.fillRect(x0 + i * T, y0 + j * T, T, T);
    if (!L.checker && !fenced) { lc.fillStyle = 'rgba(0,0,0,.08)'; lc.fillRect(x0 + i * T, y0 + j * T + T - 1, T, 1); lc.fillRect(x0 + i * T + ((i * 7 + j * 3) % 3) * 8, y0 + j * T, 1, T); }
  }
  const inner = w.inner(p), staff = w.staffSpots(p), cust = w.custSpots(p);
  const cell = (c) => ({ x: w.cx(c) * T, y: w.cy(c) * T });
  // things along the walls (in the outer ring of squares, inside the wall band)
  const ring = [];
  for (let i = 1; i < p.w - 1; i++) { ring.push([i, 0, 'n']); ring.push([i, p.h - 1, 's']); }
  for (let j = 1; j < p.h - 1; j++) { ring.push([0, j, 'w']); ring.push([p.w - 1, j, 'e']); }
  const d = w.door(p);
  const shelfCol = { grocer: '#8a6a42', bakery: '#9a6a3a', cottage: '#7a5a3a', tearoom: '#b88a6a', pub: '#4e3a2a' }[p.kind];
  p._shelves = [];
  if (!p.custom && !fenced) for (const [i, j, side] of ring) {
    if (p.x + i === d.x && p.y + j === d.y) continue;
    const bx = x0 + i * T, by = y0 + j * T;
    const r = side === 'n' ? [bx + 1, by + 10, T - 2, 10] : side === 's' ? [bx + 1, by + 4, T - 2, 10] : side === 'w' ? [bx + 10, by + 1, 10, T - 2] : [bx + 4, by + 1, 10, T - 2];
    if (p.kind === 'grocer' || p.kind === 'bakery') { lc.fillStyle = shelfCol; lc.fillRect(...r); p._shelves.push(r); }
    else if (p.kind === 'pub' || p.kind === 'tearoom') { if ((i + j) % 2) { lc.fillStyle = shelfCol; lc.fillRect(...r); } }
    else if (p.kind === 'cottage' && (i + j) % 3 === 0) { lc.fillStyle = shelfCol; lc.fillRect(...r); lc.fillStyle = '#d8c8a8'; lc.fillRect(r[0] + 2, r[1] + 2, 4, 4); }
  }
  // furniture on the floor
  if (!p.custom && p.kind === 'cottage') {
    const beds = Math.floor(w.area(p) / 2);
    const bedCells = new Set();
    for (let i = 0; i < beds; i++) bedCells.add(inner[(i * 2) % inner.length]);
    for (const c of bedCells) {
      const { x, y } = cell(c);
      lc.fillStyle = '#6a4a30'; lc.fillRect(x + 3, y + 1, T - 6, T - 2);
      lc.fillStyle = ['#7a9cc6', '#c67a8a', '#8ab07a', '#d0b06a'][(c + p.id) % 4]; lc.fillRect(x + 4, y + 8, T - 8, T - 10);
      lc.fillStyle = '#f4efe6'; lc.fillRect(x + 5, y + 2, T - 10, 5);
    }
    const rest = inner.filter((c) => !bedCells.has(c) && c !== w.idx(w.inside(p).x, w.inside(p).y));
    if (rest.length) { const { x, y } = cell(rest[0]); lc.fillStyle = '#a8784a'; lc.beginPath(); lc.arc(x + 12, y + 12, 7, 0, 7); lc.fill(); lc.fillStyle = '#c99a6a'; lc.fillRect(x + 3, y + 10, 3, 4); lc.fillRect(x + 18, y + 10, 3, 4); }
    if (rest.length > 1) { const { x, y } = cell(rest[1]); lc.fillStyle = '#b84a3a'; rr(lc, x + 2, y + 4, T - 4, T - 8, 4); lc.fill(); }
  } else if (!p.custom && (p.kind === 'grocer' || p.kind === 'bakery')) {
    for (const c of staff) {
      const { x, y } = cell(c);
      if (p.kind === 'bakery') { lc.fillStyle = '#3a3330'; rr(lc, x + 2, y + 2, T - 4, T - 6, 4); lc.fill(); lc.fillStyle = '#e8702a'; lc.fillRect(x + 6, y + 10, T - 12, 5); }
      else { lc.fillStyle = '#9a7048'; lc.fillRect(x + 1, y + 14, T - 2, 8); lc.fillStyle = '#c9a26a'; lc.fillRect(x + 1, y + 14, T - 2, 2); lc.fillStyle = '#d8d0c0'; lc.fillRect(x + 4, y + 16, 6, 4); }
    }
    for (const c of cust.slice(0, 2)) { const { x, y } = cell(c); lc.fillStyle = '#a07a4a'; lc.fillRect(x + 4, y + 6, T - 8, T - 12); }
  } else if (!p.custom && p.kind === 'tearoom') {
    for (const c of cust) {
      const { x, y } = cell(c);
      lc.fillStyle = '#f6dde2'; lc.beginPath(); lc.arc(x + 12, y + 12, 7, 0, 7); lc.fill();
      lc.strokeStyle = '#d6a6b0'; lc.lineWidth = 1; lc.stroke();
      lc.fillStyle = '#fff'; lc.beginPath(); lc.arc(x + 10, y + 11, 2, 0, 7); lc.fill();
    }
    for (const c of staff) { const { x, y } = cell(c); lc.fillStyle = '#b88a6a'; lc.fillRect(x + 1, y + 14, T - 2, 8); lc.fillStyle = '#e6e0d6'; lc.beginPath(); lc.arc(x + 8, y + 17, 3, 0, 7); lc.fill(); }
  } else if (!p.custom && p.kind === 'pub') {
    for (const c of cust) { const { x, y } = cell(c); if ((w.cx(c) + w.cy(c)) % 2) continue; lc.fillStyle = '#5a3e28'; rr(lc, x + 4, y + 4, T - 8, T - 8, 3); lc.fill(); lc.fillStyle = '#e8c070'; lc.fillRect(x + 9, y + 9, 3, 4); }
    for (const c of staff) { const { x, y } = cell(c); lc.fillStyle = '#3a2a1e'; lc.fillRect(x, y + 13, T, 9); lc.fillStyle = '#9a6a3a'; lc.fillRect(x, y + 13, T, 2); lc.fillStyle = '#c8b090'; lc.fillRect(x + 6, y + 6, 3, 6); lc.fillRect(x + 13, y + 6, 3, 6); }
  } else if (p.kind === 'allotment') {
    for (const c of inner) { const { x, y } = cell(c); lc.fillStyle = '#5e4028'; lc.fillRect(x + 2, y + 2, T - 4, T - 4); }
  }
  for (const o of p.objects || []) {
    const x = o.x * T, y = o.y * T;
    if (o.kind === 'bed') {
      lc.fillStyle = '#6a4a30'; lc.fillRect(x + 3, y + 1, T - 6, T - 2);
      lc.fillStyle = ['#7a9cc6', '#c67a8a', '#8ab07a', '#d0b06a'][(o.x + o.y + p.id) % 4]; lc.fillRect(x + 4, y + 8, T - 8, T - 10);
      lc.fillStyle = '#f4efe6'; lc.fillRect(x + 5, y + 2, T - 10, 5);
    } else if (o.kind === 'shelf') {
      lc.fillStyle = shelfCol || '#8a6a42'; lc.fillRect(x + 2, y + 3, T - 4, 6);
      lc.fillStyle = '#d8c8a8'; lc.fillRect(x + 4, y + 5, 5, 2); lc.fillRect(x + 14, y + 5, 5, 2);
      p._shelves.push([x + 2, y + 3, T - 4, 6]);
    } else if (o.kind === 'counter') {
      lc.fillStyle = '#5f4028'; lc.fillRect(x + 2, y + 7, T - 4, 13);
      lc.fillStyle = '#bd9469'; lc.fillRect(x + 2, y + 7, T - 4, 3);
    } else if (o.kind === 'oven') {
      lc.fillStyle = '#3a3330'; rr(lc, x + 2, y + 2, T - 4, T - 4, 4); lc.fill();
      lc.fillStyle = '#e8702a'; lc.fillRect(x + 7, y + 11, T - 14, 6);
    } else if (o.kind === 'table') {
      lc.fillStyle = '#754b2d'; lc.fillRect(x + 3, y + 3, T - 6, T - 6);
      lc.fillStyle = '#b8844c'; lc.fillRect(x + 5, y + 5, T - 10, T - 10);
    } else if (o.kind === 'chair') {
      lc.fillStyle = '#8a5a32'; lc.fillRect(x + 6, y + 7, T - 12, T - 10);
      lc.fillStyle = '#a8703e'; lc.fillRect(x + 6, y + 5, T - 12, 3);
    }
  }
  // walls (or a fence), with the door left open
  windows = windows.filter((r) => r.pid !== p.id);
  const band = T;
  const isDoor = (i, j) => p.x + i === d.x && p.y + j === d.y;
  for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) {
    if (i > 0 && j > 0 && i < p.w - 1 && j < p.h - 1) continue;
    const bx = x0 + i * T, by = y0 + j * T;
    const segs = [];
    if (j === 0) segs.push([bx, by, T, band, 'h']);
    if (j === p.h - 1) segs.push([bx, by + T - band, T, band, 'h']);
    if (i === 0) segs.push([bx, by, band, T, 'v']);
    if (i === p.w - 1) segs.push([bx + T - band, by, band, T, 'v']);
    for (const s of segs) {
      if (isDoor(i, j)) {
        // the doorway: a mat and the open door
        const side = p.side;
        if ((side === 0 || side === 2) && s[4] === 'h') { lc.fillStyle = fenced ? '#9a8a6a' : '#7a5a3a'; lc.fillRect(s[0] + 2, s[1] + (side === 0 ? -1 : 1), T - 4, band - 2); continue; }
        if ((side === 1 || side === 3) && s[4] === 'v') { lc.fillStyle = fenced ? '#9a8a6a' : '#7a5a3a'; lc.fillRect(s[0] + (side === 3 ? -1 : 1), s[1] + 2, band - 2, T - 4); continue; }
      }
      if (fenced) {
        lc.fillStyle = L.fence;
        if (s[4] === 'h') { lc.fillRect(s[0], s[1] + 3, s[2], 2); lc.fillRect(s[0] + 1, s[1] + 1, 3, 6); lc.fillRect(s[0] + 13, s[1] + 1, 3, 6); }
        else { lc.fillRect(s[0] + 3, s[1], 2, s[3]); lc.fillRect(s[0] + 1, s[1] + 1, 6, 3); lc.fillRect(s[0] + 1, s[1] + 13, 6, 3); }
        continue;
      }
      lc.fillStyle = L.wall; lc.fillRect(s[0], s[1], s[2], s[3]);
      lc.fillStyle = L.edge;
      if (s[4] === 'h') { lc.fillRect(s[0], s[1], s[2], 1); lc.fillRect(s[0], s[1] + s[3] - 1, s[2], 1); }
      else { lc.fillRect(s[0], s[1], 1, s[3]); lc.fillRect(s[0] + s[2] - 1, s[1], 1, s[3]); }
      // a window in every other wall square, not at the corners
      const corner = (i === 0 || i === p.w - 1) && (j === 0 || j === p.h - 1);
      if (!corner && (i + j) % 2 === 1) {
        const r = s[4] === 'h' ? [s[0] + 6, s[1] + 2, T - 12, band - 4] : [s[0] + 2, s[1] + 6, band - 4, T - 12];
        lc.fillStyle = '#a9d0e2'; lc.fillRect(...r);
        windows.push({ pid: p.id, r });
      }
    }
  }
  // the sign over the door
  if (!fenced) {
    const o = w.outside(p);
    lc.font = '600 10px ' + getComputedStyle(document.body).fontFamily;
    const label = KINDS[p.kind].name;
    const tw = lc.measureText(label).width + 8;
    const sx = Math.max(2, Math.min(MW * T - tw - 2, o.x * T + T / 2 - tw / 2));
    const sy = p.side === 2 ? y0 - 14 : p.side === 0 ? y0 + ph + 2 : y0 - 14;
    lc.fillStyle = 'rgba(246,240,225,.92)'; rr(lc, sx, Math.max(1, sy), tw, 12, 3); lc.fill();
    lc.fillStyle = '#2c2a22'; lc.fillText(label, sx + 4, Math.max(1, sy) + 9.5);
  }
}

function paintStatic() {
  lc.clearRect(0, 0, layer.width, layer.height);
  windows = [];
  paintGround();
  paintObstacles(false);
  for (const p of P) if (p) paintPlace(p);
  paintObstacles(true);
  staticDirty = false;
  S.dirty = false;
}

// ---------- each frame ----------
function darkness(t) {
  if (t >= 21 || t < 5) return 0.5;
  if (t >= 19) return (t - 19) / 2 * 0.5;
  if (t < 7) return (7 - t) / 2 * 0.5;
  return 0;
}
function drawPerson(c, v, sel) {
  const x = v.x * T, y = v.y * T, L = v.look;
  const skin = w.SKINS[L.skin], hair = w.HAIRS[L.hair], coat = w.COATS[L.coat];
  if (v.asleep) {
    if (v.home >= 0) {
      c.fillStyle = skin; c.beginPath(); c.arc(x, y - 6, 4, 0, 7); c.fill();
      c.fillStyle = hair; c.beginPath(); c.arc(x, y - 7.5, 4, Math.PI, 0); c.fill();
    } else {
      c.fillStyle = '#8a6a5a'; rr(c, x - 6, y - 9, 12, 18, 4); c.fill();
      c.fillStyle = skin; c.beginPath(); c.arc(x, y - 6, 3.6, 0, 7); c.fill();
    }
    return;
  }
  const bob = v.moving ? Math.sin(v.anim) * 0.8 : 0;
  c.fillStyle = 'rgba(0,0,0,.22)'; c.beginPath(); c.ellipse(x + 1.5, y + 2.5, 7, 5, 0, 0, 7); c.fill();
  if (sel) { c.strokeStyle = '#fff6c0'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 10, 0, 7); c.stroke(); }
  c.save();
  c.translate(x, y + bob);
  c.rotate(v.ang + Math.PI / 2);
  // shoulders, then arms swinging when walking
  c.fillStyle = coat; c.beginPath(); c.ellipse(0, 1, 7, 4.6, 0, 0, 7); c.fill();
  c.fillStyle = shade(coat, 0.8);
  const sw = v.moving ? Math.sin(v.anim) * 2 : 0;
  c.beginPath(); c.arc(-6.5, 1 + sw, 2, 0, 7); c.arc(6.5, 1 - sw, 2, 0, 7); c.fill();
  // head and hair (the hair is at the back of the head, away from where they face)
  c.fillStyle = skin; c.beginPath(); c.arc(0, -0.5, 4.2, 0, 7); c.fill();
  if (L.style !== 3) {
    c.fillStyle = hair; c.beginPath(); c.arc(0, 0.6, 4.4, -0.2, Math.PI + 0.2); c.fill();
    if (L.style === 1) { c.beginPath(); c.arc(0, 4.6, 2.2, 0, 7); c.fill(); }
    if (L.style === 2) { c.beginPath(); c.ellipse(0, 4, 4.2, 2.6, 0, 0, 7); c.fill(); }
  }
  c.restore();
}
function drawWorld(dt) {
  if (staticDirty || S.dirty) paintStatic();
  const c = ctx;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.fillStyle = '#4f7a3a'; c.fillRect(0, 0, vw, vh);
  c.setTransform(dpr * cam.z, 0, 0, dpr * cam.z, -cam.x * cam.z * dpr, -cam.y * cam.z * dpr);
  c.imageSmoothingEnabled = cam.z < 1;
  c.drawImage(layer, 0, 0);
  // what changes: crops and stock on the shelves
  for (const p of P) {
    if (!p) continue;
    if (p.plots) {
      const inner = w.inner(p);
      p.plots.forEach((pl, i) => {
        if (pl.st < 0) return;
        const x = w.cx(inner[i]) * T, y = w.cy(inner[i]) * T;
        const r = 2 + pl.st * 1.6;
        for (let k = 0; k < 4; k++) {
          const fx = x + 7 + (k % 2) * 10, fy = y + 7 + ((k / 2) | 0) * 10;
          c.fillStyle = pl.st === 3 ? '#e0822e' : '#5f9a3a'; c.beginPath(); c.arc(fx, fy, r, 0, 7); c.fill();
          if (pl.st === 3) { c.fillStyle = '#4f8a3a'; c.fillRect(fx - 1, fy - r - 2, 2, 3); }
        }
      });
    }
    if (p._shelves && p._shelves.length) {
      const sells = (KINDS[p.kind].sells || []).concat(KINDS[p.kind].orders || []);
      const goods = [...new Set(sells)];
      const total = goods.reduce((n, g) => n + (p.stock[g] || 0), 0);
      const cap = goods.reduce((n, g) => n + w.stockCap(p, g), 0);
      const fill = Math.round(p._shelves.length * Math.min(1, total / Math.max(1, cap)) * 1.6);
      p._shelves.slice(0, fill).forEach((r, i) => {
        c.fillStyle = GOOD_COL[goods[i % goods.length]] || '#c9b27a';
        const n = 3;
        for (let k = 0; k < n; k++) {
          if (r[2] > r[3]) c.fillRect(r[0] + 2 + k * (r[2] - 4) / n, r[1] + 2, (r[2] - 4) / n - 1, r[3] - 4);
          else c.fillRect(r[0] + 2, r[1] + 2 + k * (r[3] - 4) / n, r[2] - 4, (r[3] - 4) / n - 1);
        }
      });
    }
    if (p.kind === 'cottage' && (p.stock.larder || 0) > 0) {
      const ic = w.inside(p);
      c.fillStyle = '#c9a26a'; c.fillRect(ic.x * T + 2, ic.y * T + 2, 5, 5);
    }
  }
  // people, top to bottom
  const sel = selected();
  const people = V.filter((v) => !v.gone).sort((a, b) => a.y - b.y);
  for (const v of people) drawPerson(c, v, sel && sel.v === v);
  // night, with the windows lit
  const dk = darkness(S.t);
  if (dk > 0) {
    c.fillStyle = 'rgba(16,22,48,' + dk + ')'; c.fillRect(cam.x - 2, cam.y - 2, vw / cam.z + 4, vh / cam.z + 4);
    c.fillStyle = 'rgba(255,214,120,' + Math.min(0.9, dk * 1.8) + ')';
    for (const { r, pid } of windows) { const p = P[pid]; if (p && (p.kind !== 'cottage' || V.some((v) => v.home === p.id && !v.gone))) c.fillRect(...r); }
  }
  // selection, speech, and the tool's ghost
  if (sel && sel.p) {
    const p = sel.p;
    c.strokeStyle = '#fff6c0'; c.lineWidth = 2 / cam.z + 1; c.setLineDash([6, 4]);
    c.strokeRect(p.x * T - 2, p.y * T - 2, p.w * T + 4, p.h * T + 4); c.setLineDash([]);
  }
  if (cam.z >= 0.9) {
    c.font = '600 9px sans-serif';
    for (const v of people) {
      if (!v.bubble) continue;
      const tw = c.measureText(v.bubble.text).width + 8, bx = v.x * T - tw / 2, by = v.y * T - 26;
      c.fillStyle = 'rgba(255,255,255,.95)'; rr(c, bx, by, tw, 13, 5); c.fill();
      c.fillStyle = '#2c2a22'; c.fillText(v.bubble.text, bx + 4, by + 9.5);
    }
  }
  drawGhost(c);
}

// ---------- tools and input ----------
let tool = 'look';
let objectKind = null;
let roomKind = null;
let anchor = null;                    // first corner or path start, from a tap
let drag = null;                      // the stroke in progress
let ghost = null;                     // { x, y, w, h, ok, why, cost, side } or { cells }
let confirmPull = null;               // { pid, until }
const pointers = new Map();
let pinch = null;

function setTool(id) {
  tool = id; anchor = null; ghost = null; drag = null;
  $('object-picker').hidden = id !== 'objects' && id !== 'object';
  $('room-picker').hidden = id !== 'rooms' && id !== 'assign';
  document.body.className = document.body.className.replace(/\btool-\S+/g, '').trim() + ' tool-' + id;
  for (const b of document.querySelectorAll('.tool[data-tool]')) b.classList.toggle('on',
    b.dataset.tool === id || (b.dataset.tool === 'objects' && id === 'object') || (b.dataset.tool === 'rooms' && id === 'assign'));
  const t = TOOLS.find((x) => x.id === (id === 'object' ? 'objects' : id)) || {};
  if (id === 'look') hint(null);
  else if (id === 'rooms') hint('Choose a room type, then tap an unassigned foundation', false, 4);
  else if (id === 'assign') hint('Tap an unassigned foundation to make it a ' + KINDS[roomKind].name.toLowerCase(), false, 4);
  else if (t.kind) hint(id === 'foundation'
    ? 'Drag out the foundation’s walls, or tap one corner and then the other'
    : 'Drag out a ' + KINDS[id].name.toLowerCase() + ', or tap a foundation to assign this room type', false, 4);
  else if (id === 'path') hint('Drag to lay a path, or tap a square and then another', false, 4);
  else if (t.decor) hint('Tap where it goes (' + w.money(DECOR[id].cost) + ')', false, 3);
  else if (id === 'objects') hint('Choose an object, then tap a compatible room square', false, 4);
  else if (id === 'object') hint('Tap a compatible room square to place a ' + OBJECTS[objectKind].name.toLowerCase() + ' (' + w.money(OBJECTS[objectKind].cost) + ')', false, 4);
  else if (id === 'clear') hint('Tap a tree, hedge, path or flowers to clear it; tap a building twice to pull it down', false, 4);
}
function rectFrom(a, b, kind) {
  const d = KINDS[kind];
  const min = kind === 'foundation' || kind === 'allotment' ? 1 : d.min;
  const span = (p, q) => { if (q >= p) { const n = Math.min(d.max, Math.max(min, q - p + 1)); return [p, n]; } const n = Math.min(d.max, Math.max(min, p - q + 1)); return [p - n + 1, n]; };
  const [x, ww] = span(a.x, b.x), [y, hh] = span(a.y, b.y);
  return { x, y, w: ww, h: hh };
}
function updateGhost(a, b) {
  if (tool === 'object') {
    const why = w.objectWhy(objectKind, b.x, b.y);
    ghost = { x: b.x, y: b.y, w: 1, h: 1, ok: !why, why };
    hint(why || ('Place ' + OBJECTS[objectKind].name.toLowerCase() + ' · ' + w.money(OBJECTS[objectKind].cost)), !!why);
    return;
  }
  if (KINDS[tool] && !KINDS[tool].fixed) {
    const r = rectFrom(a, b, tool);
    const why = w.whyNot(tool, r.x, r.y, r.w, r.h);
    ghost = { ...r, ok: !why, why, cost: w.costOf(tool, r.w, r.h), side: why ? -1 : w.chooseSide(r.x, r.y, r.w, r.h) };
    hint((why ? why + ' · ' : '') + KINDS[tool].name + ' ' + r.w + '×' + r.h + ', ' + w.money(ghost.cost) + infoFor(tool, r), !!why);
  }
}
function infoFor(kind, r) {
  const a = (r.w - 2) * (r.h - 2), d = KINDS[kind];
  if (kind === 'cottage') return ' · ' + Math.floor(a / 2) + ' beds';
  if (d.jobs) return ' · ' + d.jobs(a) + (d.jobs(a) > 1 ? ' staff' : ' staff') + (d.sells ? ', ' + (10 + 3 * a) + ' on the shelves' : '');
  return '';
}
function drawGhost(c) {
  if (ghost && ghost.w) {
    c.fillStyle = ghost.ok ? 'rgba(120,220,120,.28)' : 'rgba(230,90,70,.3)';
    c.fillRect(ghost.x * T, ghost.y * T, ghost.w * T, ghost.h * T);
    c.strokeStyle = ghost.ok ? '#bff0b0' : '#ffb0a0'; c.lineWidth = 2;
    c.strokeRect(ghost.x * T + 1, ghost.y * T + 1, ghost.w * T - 2, ghost.h * T - 2);
    if (ghost.side >= 0) {
      const mx = ghost.x + ((ghost.w - 1) >> 1), my = ghost.y + ((ghost.h - 1) >> 1);
      const dc = [[mx, ghost.y + ghost.h - 1], [ghost.x, my], [mx, ghost.y], [ghost.x + ghost.w - 1, my]][ghost.side];
      c.fillStyle = '#fff6c0'; c.fillRect(dc[0] * T + 6, dc[1] * T + 6, T - 12, T - 12);
    }
  }
  if (anchor && !drag) {
    c.strokeStyle = '#fff6c0'; c.lineWidth = 2; c.setLineDash([4, 3]);
    c.strokeRect(anchor.x * T + 1, anchor.y * T + 1, T - 2, T - 2); c.setLineDash([]);
  }
}
// a straight-ish run of squares from a to b, four ways
function lineCells(a, b) {
  const out = [];
  let x = a.x, y = a.y;
  out.push({ x, y });
  while (x !== b.x || y !== b.y) {
    const dx = b.x - x, dy = b.y - y;
    if (Math.abs(dx) >= Math.abs(dy)) x += Math.sign(dx); else y += Math.sign(dy);
    out.push({ x, y });
  }
  return out;
}
let paved = 0;
function paveCells(cells) {
  for (const k of cells) {
    const why = w.pave(k.x, k.y);
    if (!why) paved++;
    else if (why === 'The purse is empty') { hint(why, true, 2); break; }
  }
  if (paved) { sfx('place'); updatePanel(true); }
}
function selectAt(t) {
  // the person nearest the finger, then whatever building is under it
  let best = null, bd = 0.8;
  for (const v of V) {
    if (v.gone) continue;
    const d = Math.hypot(v.x - t.fx, v.y - t.fy);
    if (d < bd) { bd = d; best = v; }
  }
  if (best) return select({ v: best.id });
  if (w.inb(t.x, t.y) && w.pid[w.idx(t.x, t.y)] >= 0) return select({ p: w.pid[w.idx(t.x, t.y)] });
  select(null);
}
function tap(t) {
  if (tool === 'look') { selectAt(t); return; }
  if (!w.inb(t.x, t.y)) return;
  if (tool === 'assign') {
    const p = P[w.pid[w.idx(t.x, t.y)]];
    if (!p || p.kind !== 'foundation') { hint('Tap an unassigned foundation', true, 2.5); return; }
    const why = w.assignUse(p, roomKind);
    if (why) { hint(why, true, 3); sfx('nope'); }
    else { select({ p: p.id }); updatePanel(true); }
    return;
  }
  if (tool === 'object') {
    const why = w.placeObject(objectKind, t.x, t.y);
    if (why) { hint(why, true, 2.5); sfx('nope'); }
    else { updatePanel(true); save(); }
    return;
  }
  if (tool === 'path') {
    paved = 0;
    paveCells(anchor ? lineCells(anchor, t) : [t]);
    anchor = { x: t.x, y: t.y };
    hint(paved ? 'Laid ' + paved + ' (£' + paved + '). Tap another square to carry on' : 'Tap another square to lay a path to it', false, 3);
    return;
  }
  if (KINDS[tool]) {
    if (BUILDABLE.includes(tool)) {
      const p = P[w.pid[w.idx(t.x, t.y)]];
      if (p && p.kind === 'foundation') {
        const why = w.assignUse(p, tool);
        if (why) { hint(why, true, 3); sfx('nope'); }
        else { select({ p: p.id }); updatePanel(true); }
        return;
      }
    }
    if (!anchor) { anchor = { x: t.x, y: t.y }; updateGhost(anchor, anchor); hint(tool === 'foundation' || tool === 'allotment' ? 'Now tap the opposite corner (at least 4×4)' : 'Now tap the opposite corner (or this square again for the smallest)', false); return; }
    const r = rectFrom(anchor, t, tool);
    tryBuild(r);
    return;
  }
  if (DECOR[tool]) {
    const why = w.placeDecor(tool, t.x, t.y);
    if (why) { hint(why, true, 2.5); sfx('nope'); } else updatePanel(true);
    return;
  }
  if (tool === 'clear') {
    const what = w.clearWhat(t.x, t.y);
    if (!what) { hint('Nothing to clear there', true, 2); return; }
    if (what.why) { hint(what.why, true, 2); return; }
    if (what.p) {
      if (!confirmPull || confirmPull.pid !== what.p.id || performance.now() > confirmPull.until) {
        confirmPull = { pid: what.p.id, until: performance.now() + 3000 };
        hint('Tap again to ' + what.label.toLowerCase(), true, 3);
        return;
      }
      confirmPull = null;
    }
    const why = w.clearAt(t.x, t.y);
    if (why) { hint(why, true, 2.5); sfx('nope'); } else { hint(what.label + (what.cost ? ' (' + w.money(what.cost) + ')' : ''), false, 2); updatePanel(true); }
  }
}
function tryBuild(r) {
  const why = w.build(tool, r.x, r.y, r.w, r.h);
  anchor = null; ghost = null;
  if (why) { hint(why, true, 3); sfx('nope'); return; }
  hint(null);
  const p = P[P.length - 1];
  select({ p: p.id });
  updatePanel(true);
}

canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
  if (pointers.size === 2) {
    // two fingers: pinch and pan, whatever the tool
    const [a, b] = [...pointers.values()];
    pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, z: cam.z, cx: cam.x, cy: cam.y };
    drag = null; ghost = null;
    return;
  }
  const pan = e.button === 1 || e.button === 2 || tool === 'look' || tool === 'clear' || DECOR[tool];
  drag = { id: e.pointerId, sx: e.offsetX, sy: e.offsetY, moved: false, pan, cam: { ...cam }, start: toTile(e.offsetX, e.offsetY), last: null, pen: e.pointerType === 'pen' };
  if (tool === 'path' && !pan) { paved = 0; drag.last = drag.start; }
  if ((tool === 'foundation' || tool === 'allotment') && !pan) updateGhost(drag.start, drag.start);
});
canvas.addEventListener('pointermove', (e) => {
  if (!pointers.has(e.pointerId)) {
    // a mouse or pen hovering: show the ghost under it
    if ((KINDS[tool] || tool === 'object') && !drag) { const t = toTile(e.offsetX, e.offsetY); updateGhost(anchor || t, t); }
    return;
  }
  pointers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
  if (pinch && pointers.size >= 2) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const wx = pinch.mx / pinch.z + pinch.cx, wy = pinch.my / pinch.z + pinch.cy;
    cam.z = Math.max(minZ(), Math.min(MAX_Z, pinch.z * d / Math.max(10, pinch.d)));
    cam.x = wx - mx / cam.z; cam.y = wy - my / cam.z;
    clampCam();
    return;
  }
  if (!drag || drag.id !== e.pointerId) return;
  const dx = e.offsetX - drag.sx, dy = e.offsetY - drag.sy;
  if (!drag.moved && Math.hypot(dx, dy) > (drag.pen ? 4 : 8)) drag.moved = true;
  if (!drag.moved) return;
  if (drag.pan) { cam.x = drag.cam.x - dx / cam.z; cam.y = drag.cam.y - dy / cam.z; clampCam(); return; }
  const t = toTile(e.offsetX, e.offsetY);
  if (tool === 'path') {
    if (t.x !== drag.last.x || t.y !== drag.last.y) { paveCells(lineCells(drag.last, t).slice(drag.last === drag.start && !paved ? 0 : 1)); drag.last = t; }
    if (!paved) paveCells([drag.start]);
    return;
  }
  if (KINDS[tool]) updateGhost(drag.start, t);
});
function endPointer(e) {
  pointers.delete(e.pointerId);
  if (pinch) { if (pointers.size < 2) pinch = null; return; }
  if (!drag || drag.id !== e.pointerId) return;
  const d = drag; drag = null;
  if (!d.moved) { tap(toTile(e.offsetX, e.offsetY)); return; }
  if (d.pan) return;
  if (tool === 'path') { if (paved) hint('Laid ' + paved + ' (£' + paved + ')', false, 2); anchor = null; return; }
  if (KINDS[tool]) tryBuild(rectFrom(d.start, toTile(e.offsetX, e.offsetY), tool));
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', (e) => { pointers.delete(e.pointerId); drag = null; pinch = null; });
canvas.addEventListener('pointerleave', () => { if (!drag && !anchor) ghost = null; });
canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(e.offsetX, e.offsetY, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
$('zoom-in').onclick = () => zoomAt(vw / 2, vh / 2, 1.25);
$('zoom-out').onclick = () => zoomAt(vw / 2, vh / 2, 0.8);

addEventListener('keydown', (e) => {
  if (e.target.closest && e.target.closest('input, textarea')) return;
  const k = e.key;
  if (k === 'Escape') { if (!$('help').hidden) $('help').hidden = true; else setTool('look'); }
  else if (k === ' ') { e.preventDefault(); setSpeed(S.paused ? lastSpeed : 0); }
  else if (k === '1') setSpeed(1);
  else if (k === '2') setSpeed(3);
  else if (k === '3') setSpeed(8);
  else if (k === '+' || k === '=') zoomAt(vw / 2, vh / 2, 1.25);
  else if (k === '-') zoomAt(vw / 2, vh / 2, 0.8);
  else if (k === 'ArrowLeft' || k === 'a') { cam.x -= 60 / cam.z; clampCam(); }
  else if (k === 'ArrowRight' || k === 'd') { cam.x += 60 / cam.z; clampCam(); }
  else if (k === 'ArrowUp' || k === 'w') { cam.y -= 60 / cam.z; clampCam(); }
  else if (k === 'ArrowDown' || k === 's') { cam.y += 60 / cam.z; clampCam(); }
});

// ---------- the dock ----------
function buildDock() {
  const box = $('tools');
  box.innerHTML = '';
  for (const t of TOOLS) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'tool'; b.dataset.tool = t.id;
    b.innerHTML = '<span class="ico" aria-hidden="true">' + t.ico + '</span><span>' + t.name + '</span><span class="cost"></span>';
    b.onclick = () => setTool((tool === t.id || (t.id === 'objects' && tool === 'object')) && t.id !== 'look' ? 'look' : t.id);
    box.appendChild(b);
  }
  const picker = $('object-picker');
  picker.innerHTML = '<strong>Add objects</strong>' + Object.entries(OBJECTS).map(([id, o]) =>
    '<button type="button" class="tiny" data-object="' + id + '">' + o.name + '<span>' + w.money(o.cost) + '</span></button>').join('');
  picker.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-object]');
    if (!b) return;
    objectKind = b.dataset.object;
    for (const item of picker.querySelectorAll('[data-object]')) item.classList.toggle('primary', item === b);
    setTool('object');
  });
  const roomPicker = $('room-picker');
  roomPicker.innerHTML = '<strong>Assign a room type</strong>' + BUILDABLE.map((id) =>
    '<button type="button" class="tiny" data-room-kind="' + id + '">' + KINDS[id].name + '</button>').join('');
  roomPicker.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-room-kind]');
    if (!b || b.disabled) return;
    roomKind = b.dataset.roomKind;
    for (const item of roomPicker.querySelectorAll('[data-room-kind]')) item.classList.toggle('primary', item === b);
    setTool('assign');
  });
  setTool('look');
}
function updateDock() {
  for (const b of document.querySelectorAll('.tool[data-tool]')) {
    const id = b.dataset.tool, k = KINDS[id], cost = b.querySelector('.cost');
    if (k) {
      const locked = S.standing < k.star;
      b.classList.toggle('locked', locked);
      const txt = locked ? 'needs ★' + k.star : 'from ' + w.money(w.costOf(id, k.min, k.min));
      if (cost.textContent !== txt) cost.textContent = txt;
    } else if (DECOR[id]) { const txt = w.money(DECOR[id].cost); if (cost.textContent !== txt) cost.textContent = txt; }
    else if (id === 'path') { if (cost.textContent !== '£1') cost.textContent = '£1'; }
  }
  for (const b of document.querySelectorAll('#room-picker [data-room-kind]')) {
    const locked = S.standing < KINDS[b.dataset.roomKind].star;
    b.disabled = locked;
    if (locked) b.title = 'Needs ' + KINDS[b.dataset.roomKind].star + ' standing';
    else b.removeAttribute('title');
  }
}

// ---------- the panel ----------
let sel = null;                       // { v: id } | { p: id }
function select(s) {
  sel = s;
  if (s) document.body.classList.add('panel-open');
  $('btn-panel').setAttribute('aria-expanded', document.body.classList.contains('panel-open'));
  updatePanel(true);
}
function selected() {
  if (!sel) return null;
  if (sel.v != null) { const v = w.vById(sel.v); return v && !v.gone ? { v } : null; }
  const p = P[sel.p];
  return p ? { p } : null;
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function bar(label, val) {
  const cls = val < 30 ? 'low' : val < 55 ? 'mid' : '';
  return '<span>' + label + '</span><div class="bar ' + cls + '"><i style="width:' + Math.round(val) + '%"></i></div><span class="n">' + Math.round(val) + '</span>';
}
function personCard(v) {
  const job = w.jobP(v), home = v.home >= 0 ? P[v.home] : null;
  let h = '<h3>' + esc(v.name) + '</h3><p class="sub">' + (job ? KINDS[job.kind].job + ' at the ' + KINDS[job.kind].name.toLowerCase() : 'Out of work') +
    ' · ' + (home ? 'lives in a cottage' : 'no home: sleeps on the green') + (v.leaving ? ' · leaving' : '') + '</p>';
  h += '<p class="thought">' + esc(v.asleep ? 'Asleep' : v.thought || 'Thinking') + '</p>';
  h += '<div class="bars">' + NEEDS.map(([k, n]) => bar(n, v.needs[k])).join('') + bar('Mood', v.mood) + '</div>';
  const open = P.filter((p) => p && w.openings(p) > 0 && (!job || job.id !== p.id));
  h += '<div class="row">';
  if (job) h += '<button type="button" class="tiny" data-act="sel-p" data-p="' + job.id + '">Go to work</button><button type="button" class="tiny warn" data-act="letgo">Let go</button>';
  if (home) h += '<button type="button" class="tiny" data-act="sel-p" data-p="' + home.id + '">Home</button>';
  h += '</div>';
  if (open.length) h += '<p class="sub">Hire at:</p><div class="who">' + open.map((p) => '<button type="button" class="tiny primary" data-act="hire" data-p="' + p.id + '">' + KINDS[p.kind].name + '</button>').join('') + '</div>';
  else if (!job) h += '<p class="sub">No jobs going: build a shop or an allotment.</p>';
  return h;
}
function placeCard(p) {
  const d = KINDS[p.kind], a = w.area(p);
  let h = '<h3>' + d.name + '</h3><p class="sub">' + p.w + '×' + p.h + ' · ' + d.blurb + '</p><div class="kv">';
  if (p.kind === 'foundation') {
    h += '</div><p class="sub">Choose a use for this foundation:</p><div class="who">' +
      BUILDABLE.map((kind) => '<button type="button" class="tiny primary" data-act="assign" data-kind="' + kind + '"' +
        (S.standing < KINDS[kind].star ? ' disabled title="Needs ' + KINDS[kind].star + ' standing"' : '') + '>' + KINDS[kind].name + '</button>').join('') + '</div>';
  } else if (p.kind === 'cottage') {
    const res = w.residents(p);
    h += '<span>Beds</span><span>' + res.length + ' of ' + w.bedsOf(p) + ' taken</span><span>Larder</span><span>' + (p.stock.larder || 0) + ' of ' + w.larderCap(p) + ' meals</span>';
    h += '</div>';
    if (res.length) h += '<div class="who">' + res.map((v) => '<button type="button" class="tiny" data-act="sel-v" data-v="' + v.id + '">' + esc(v.name) + '</button>').join('') + '</div>';
  } else {
    if (d.hours) h += '<span>Hours</span><span>' + d.hours[0] + ':00–' + d.hours[1] + ':00' + (d.sells ? (w.openNow(p) ? ' · open' : ' · shut') : '') + '</span>';
    const goods = [...new Set((d.sells || []).concat(d.orders || []).concat(d.makes ? [d.makes] : []))];
    for (const g of goods) h += '<span>' + w.GOODS[g].name + '</span><span>' + (p.stock[g] || 0) + ' / ' + w.stockCap(p, g) + '</span>';
    if (d.sells || d.makes) h += '<span>Till</span><span>' + w.money(p.till) + (p.broke ? ' · empty, can’t order' : '') + '</span><span>Today</span><span>' + w.money(p.takings) + ' taken, ' + p.sold + ' sold in all</span>';
    if (p.plots) h += '<span>Beds</span><span>' + p.plots.filter((x) => x.st === 3).length + ' ready, ' + p.plots.filter((x) => x.st >= 0 && x.st < 3).length + ' growing, ' + p.plots.filter((x) => x.st < 0).length + ' bare</span>';
    h += '</div>';
    if (d.jobs) {
      const staff = p.staff.map((id) => w.vById(id)).filter(Boolean);
      h += '<p class="sub">' + d.job + (w.jobsOf(p) > 1 ? 's' : '') + ': ' + staff.length + ' of ' + w.jobsOf(p) + '</p><div class="who">' +
        staff.map((v) => '<button type="button" class="tiny" data-act="sel-v" data-v="' + v.id + '">' + esc(v.name) + '</button><button type="button" class="tiny warn" data-act="letgo-v" data-v="' + v.id + '" aria-label="Let ' + esc(v.name) + ' go">✕</button>').join('') + '</div>';
      if (w.openings(p) > 0) {
        const cands = V.filter((v) => !v.gone && !v.leaving && v.job !== p.id).sort((x, y) => (x.job >= 0) - (y.job >= 0)).slice(0, 8);
        h += cands.length ? '<p class="sub">Hire:</p><div class="who">' + cands.map((v) => '<button type="button" class="tiny ' + (v.job < 0 ? 'primary' : '') + '" data-act="hire-v" data-v="' + v.id + '">' + esc(v.name) + (v.job >= 0 ? ' (moves)' : '') + '</button>').join('') + '</div>' : '<p class="sub">Nobody to hire yet.</p>';
      }
    }
  }
  if (p.custom || (p.objects || []).length) {
    if (p.custom) {
      const seats = Math.min(w.countObject(p, 'chair'), w.countObject(p, 'table') * 4);
      h += '<h3>Objects</h3><p class="sub">';
      if (p.kind === 'cottage') h += w.bedsOf(p) + ' beds · one bed houses one villager.';
      else if (d.sells) h += w.countObject(p, 'shelf') + ' shelves · stock capacity ' + w.stockCap(p) + '.';
      else h += w.jobsOf(p) + ' counters · ' + w.jobsOf(p) + ' job' + (w.jobsOf(p) === 1 ? '' : 's') + '.';
      if (p.kind === 'tearoom' || p.kind === 'pub') h += ' ' + seats + ' seats; tables and chairs make company.';
      if (p.kind === 'bakery') h += w.countObject(p, 'oven') ? ' Oven ready.' : ' Add an oven to bake.';
      h += '</p><div class="placed-objects">' + (p.objects || []).map((o, i) =>
        '<div><span>' + OBJECTS[o.kind].name + '</span><button type="button" class="tiny warn" data-act="remove-object" data-i="' + i + '">Remove · +' +
        w.money(Math.floor(OBJECTS[o.kind].cost / 2)) + '</button></div>').join('') + '</div>';
    } else {
      h += '<h3>Added objects</h3><div class="placed-objects">' + p.objects.map((o, i) =>
        '<div><span>' + OBJECTS[o.kind].name + '</span><button type="button" class="tiny warn" data-act="remove-object" data-i="' + i + '">Remove · +' +
        w.money(Math.floor(OBJECTS[o.kind].cost / 2)) + '</button></div>').join('') + '</div>';
    }
  }
  h += '<div class="row">';
  if (d.sells || d.makes) h += '<button type="button" class="tiny" data-act="topup">Top up till £20</button>';
  if (w.unpathed().includes(p)) h += '<button type="button" class="tiny primary" data-act="path">Path to the door</button>';
  h += '<button type="button" class="tiny" data-act="door">Turn the door</button>';
  h += '<button type="button" class="tiny warn" data-act="pull">' + (confirmPull && confirmPull.pid === p.id && performance.now() < confirmPull.until ? 'Tap again to pull down' : 'Pull down') + '</button>';
  h += '</div>';
  return h;
}
function villagerList() {
  return V.filter((v) => !v.gone).map((v) => {
    const job = w.jobP(v);
    const choices = P.filter((p) => p && KINDS[p.kind].jobs && (p.id === v.job || w.openings(p) > 0));
    const label = job ? KINDS[job.kind].job + ' · ' + KINDS[job.kind].name : 'No job';
    const options = '<option value="-1"' + (v.job < 0 ? ' selected' : '') + '>No job</option>' +
      choices.map((p) => '<option value="' + p.id + '"' + (v.job === p.id ? ' selected' : '') + '>' +
        KINDS[p.kind].job + ' · ' + KINDS[p.kind].name + '</option>').join('');
    return '<div class="villager-row' + (sel && sel.v === v.id ? ' selected' : '') + '">' +
      '<button type="button" class="villager-name" data-person="' + v.id + '">' + esc(v.name) + '<small>' + esc(label) + (v.leaving ? ' · leaving' : '') + '</small></button>' +
      '<select aria-label="Job for ' + esc(v.name) + '" data-job="' + v.id + '"' + (v.leaving ? ' disabled' : '') + '>' + options + '</select></div>';
  }).join('') || '<p class="sub">No villagers.</p>';
}
let lastCard = '', lastNeeds = '', lastWants = '', lastVillagers = '', panelT = 0;
function updatePanel(force) {
  $('purse').textContent = w.money(S.purse);
  $('standing').textContent = '★' + S.standing;
  $('people').textContent = w.pop() + (w.bedsFree() > 0 ? ' (' + w.bedsFree() + ' beds spare)' : '');
  $('btn-tax').textContent = 'Tax: ' + TAX[S.tax].name;
  $('clock').textContent = 'Day ' + S.day + (S.day <= w.SEASON_DAYS ? ' of ' + w.SEASON_DAYS : '') + ' · ' + w.hhmm(S.t);
  const needs = NEEDS.map(([k, n]) => bar(n, w.avgNeed(k))).join('') + bar('Mood', w.avgMood());
  if (needs !== lastNeeds) { $('needs').innerHTML = needs; lastNeeds = needs; }
  const wants = S.board.map((b) => {
    const d = w.wantDef(b.id), late = S.day - b.since >= w.OVERDUE_DAYS;
    return '<li>' + esc(d.text) + '<span class="meta">' + (d.n ? esc(d.n()) + ' · ' : '') + 'grant ' + w.money(d.grant) + ' and ★ · <span class="' + (late ? 'late' : '') + '">' + (S.day - b.since) + ' days' + (late ? ': they are grumbling' : '') + '</span></span></li>';
  }).join('') || '<li>Nothing for now: the village is content.</li>';
  if (wants !== lastWants) { $('wants').innerHTML = wants; lastWants = wants; }
  const villagers = villagerList();
  if (villagers !== lastVillagers) { $('villagers').innerHTML = villagers; lastVillagers = villagers; }
  const s = selected();
  const card = s ? (s.v ? personCard(s.v) : placeCard(s.p)) : '';
  if (card !== lastCard || force) {
    const el = $('card');
    el.hidden = !card;
    if (card !== lastCard) el.innerHTML = card;
    lastCard = card;
  }
  updateDock();
}
$('card').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-act]');
  if (!b) return;
  const s = selected();
  const act = b.dataset.act;
  let why = null;
  if (act === 'sel-p') return select({ p: +b.dataset.p });
  if (act === 'sel-v') return select({ v: +b.dataset.v });
  if (s && s.v) {
    if (act === 'hire') why = w.hire(s.v, P[+b.dataset.p]);
    if (act === 'letgo') why = w.letGo(s.v);
  } else if (s && s.p) {
    const p = s.p;
    if (act === 'assign') { why = w.assignUse(p, b.dataset.kind); if (!why) staticDirty = true; }
    if (act === 'remove-object') { why = w.removeObject(p, +b.dataset.i); if (!why) staticDirty = true; }
    if (act === 'hire-v') why = w.hire(w.vById(+b.dataset.v), p);
    if (act === 'letgo-v') why = w.letGo(w.vById(+b.dataset.v));
    if (act === 'topup') why = w.topUp(p, 20);
    if (act === 'door') { why = w.turnDoor(p); staticDirty = true; }
    if (act === 'path') why = w.pathToDoor(p);
    if (act === 'pull') {
      if (!confirmPull || confirmPull.pid !== p.id || performance.now() > confirmPull.until) { confirmPull = { pid: p.id, until: performance.now() + 3000 }; }
      else { confirmPull = null; const at = { x: p.x, y: p.y }; why = w.clearAt(at.x, at.y); if (!why) select(null); }
    }
  }
  if (why) { hint(why, true, 2.5); sfx('nope'); }
  updatePanel(true);
  save();
});
$('villagers').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-person]');
  if (b) select({ v: +b.dataset.person });
});
$('villagers').addEventListener('change', (e) => {
  const selectBox = e.target.closest('select[data-job]');
  if (!selectBox) return;
  const v = w.vById(+selectBox.dataset.job), target = +selectBox.value;
  const why = target < 0 ? w.letGo(v) : w.hire(v, P[target]);
  if (why) hint(why, true, 2.5);
  else save();
  updatePanel(true);
});
$('btn-tax').onclick = () => {
  const next = TAX_ORDER[(TAX_ORDER.indexOf(S.tax) + 1) % TAX_ORDER.length];
  w.setTax(next);
  const t = TAX[next];
  toast('Tax set to ' + t.name + ': rates ' + Math.round(t.rates * 100) + '% of takings, ' + w.money(t.ct) + ' a household a night' + (t.mood ? (t.mood > 0 ? ', and folk are a little happier' : ', and folk grumble about it') : ''), '');
  updatePanel(true);
};
$('btn-panel').onclick = () => { document.body.classList.toggle('panel-open'); $('btn-panel').setAttribute('aria-expanded', document.body.classList.contains('panel-open')); };

function showNotice(list) {
  const el = $('notice');
  if (!list) { el.hidden = true; return; }
  el.innerHTML = '<h2>This evening</h2><ul>' + list.map((n) => '<li>' + esc(n.text) + '</li>').join('') + '</ul><button type="button" class="tiny" id="notice-ok">Right you are</button>';
  el.hidden = false;
  $('notice-ok').onclick = () => { el.hidden = true; };
  toast('The evening notice is in: ' + list[0].text, 'bad');
}
function showJudged(j) {
  $('rosette').textContent = j.rosette === 'First prize' ? '🥇' : j.rosette === 'Second prize' ? '🥈' : j.rosette === 'Third prize' ? '🥉' : '🏵️';
  const names = { standing: 'Standing', mood: 'Good spirits', cheer: 'Cheer', people: 'Villagers', blooms: 'Flowers and benches' };
  $('judged-body').innerHTML = '<p style="text-align:center"><b>' + j.rosette + '</b>, ' + j.score + ' points</p><div class="bars" style="grid-template-columns:1fr auto">' +
    Object.keys(j.parts).map((k) => '<span>' + names[k] + '</span><span class="n">' + j.parts[k] + '</span>').join('') + '</div><p class="small">The judges will be back next spring. The village carries on.</p>';
  $('judged').hidden = false;
}

// ---------- speed ----------
let lastSpeed = 1;
function setSpeed(n) {
  if (n > 0) lastSpeed = n;
  w.setSpeed(n);
  for (const b of document.querySelectorAll('[data-speed]')) b.classList.toggle('on', +b.dataset.speed === (S.paused ? 0 : S.speed));
}
for (const b of document.querySelectorAll('[data-speed]')) b.onclick = () => setSpeed(+b.dataset.speed);
$('btn-sound').onclick = () => { const on = audio.toggle(); $('btn-sound').textContent = 'Sound: ' + (on ? 'on' : 'off'); $('btn-sound').setAttribute('aria-pressed', on); };
$('btn-sound').textContent = 'Sound: ' + (audio.on ? 'on' : 'off');
$('btn-help').onclick = () => { $('help').hidden = false; };
for (const b of document.querySelectorAll('[data-close]')) b.onclick = () => { $(b.dataset.close).hidden = true; };

// ---------- title, new game, carrying on ----------
let titleUp = true;
const saved = SAVE.load();
const urlSeed = readSeed();
function showTitle() {
  titleUp = true;
  w.setSpeed(0);
  $('btn-continue').hidden = !(S.started || (saved && (urlSeed == null || urlSeed === saved.S.seed)));
  $('title').hidden = false;
}
function closeTitle() { titleUp = false; $('title').hidden = true; setSpeed(lastSpeed); }
function startNew(seed) {
  w.newGame(seed);
  writeSeed(S.seed);
  staticDirty = true;
  cam.z = Math.max(minZ(), Math.min(1.4, vw / (26 * T)));
  centreOn(w.GREEN.x, w.GREEN.y);
  select(null);
  $('notice').hidden = true;
  closeTitle();
  save();
  toast('Three villagers and a purse of ' + w.money(S.purse) + '. Draw a foundation, assign its use, furnish it, then manage jobs in Villagers & jobs.', 'good');
}
$('btn-start').onclick = () => {
  // a shared link's seed, the first time; otherwise a fresh village
  const seed = urlSeed != null && (!saved || urlSeed !== saved.S.seed) && !S.started ? urlSeed : newSeed();
  startNew(seed);
};
$('btn-continue').onclick = () => {
  if (!S.started && saved) { w.restore(saved); writeSeed(S.seed); staticDirty = true; cam.z = Math.max(minZ(), Math.min(1.4, vw / (26 * T))); centreOn(w.GREEN.x, w.GREEN.y); }
  closeTitle();
};
$('btn-new').onclick = () => { save(); showTitle(); };
addEventListener('pagehide', save);
setInterval(save, SAVE_EVERY * 1000);

// ---------- the loop ----------
resize();
buildDock();
if (saved && (urlSeed == null || urlSeed === saved.S.seed)) {
  w.restore(saved);
  w.setSpeed(0);
  cam.z = Math.max(minZ(), Math.min(1.4, vw / (26 * T)));
  centreOn(w.GREEN.x, w.GREEN.y);
} else {
  // a first visit, or a shared link: show the village it would be, waiting
  w.newGame(urlSeed != null ? urlSeed : newSeed());
  S.started = false;
  cam.z = Math.max(minZ(), Math.min(1.4, vw / (26 * T)));
  centreOn(w.GREEN.x, w.GREEN.y);
}
showTitle();
fixedLoop({
  step: (dt) => w.step(dt),
  render: () => {
    drawWorld();
    const now = performance.now();
    if (now - panelT > 250) { panelT = now; updatePanel(false); }
  },
  hz: 30,
}).start();

expose('__village', {
  w, S, P, V,
  get tool() { return tool; }, setTool, select, cam,
  text: () => w.text(),
  start: (seed) => startNew(seed),
});
