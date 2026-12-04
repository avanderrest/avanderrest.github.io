/* Wax & Wane: the screen. A camera that follows the blob through the cave; the rock painted
   from the sim's distance field (basalt, lava with glowing cracks, ice, pale spikes, warm
   vents), deep water with drifting specks, currents and warm plumes, slits, doors, valves,
   boulders, drips and the glow; the goo the blob is born from; the blob with its wobble and
   its eyes; a minimap; the HUD pips; input (keys, or a drag anywhere as a stick); sound;
   the cards. The rules are in sim.js. */
import { createWax, LEVELS, T, F, radius, MAX_SIZE, cellAt, gateCells, sdfAt, valueNoise, MAT, SQUEEZE_TIME, BIRTH_TIME, ROCK_R } from './sim.js';
import { store } from '../lib/save.js';
import { createAudio } from '../lib/audio.js';
import { fixedLoop } from '../lib/loop.js';
import { expose } from '../lib/debug.js';

// ---------- constants ----------
const SAVE_KEY = 'wax-and-wane-save-v2';   // v1 was the eight lamps; the caves start afresh
const STICK_RANGE = 56;          // css px of drag for a full push
const HINT_FADE = 10;            // s before the hint line dims
const CARD_DELAY = 0.9;          // s after the glow before the card
const VIEW_CELLS = { w: 36, h: 20 };   // about how much cave fits on screen
const TEX_MAX = 9e6;             // most pixels the painted rock may take
const VALVE_COLOURS = { A: '#5fe0c8', B: '#9db7ff', C: '#ff8fd0' };
const PAL = {
  waterTop: '#0f1b33', waterBottom: '#160a24',
  waxCore: '#fff0a0', waxMid: '#ffb347', waxEdge: '#f2502e', cold: '#bfe9ff',
};

const $ = (id) => document.getElementById(id);
const stage = $('stage'), canvas = $('screen'), ctx = canvas.getContext('2d');
const mini = $('mini'), mctx = mini.getContext('2d');
const save = store(SAVE_KEY);
const audio = createAudio('wax-and-wane-sound', false);

// ---------- sound ----------
const sfx = {
  drip(amt) { audio.tone({ freq: 330, to: 660 + amt * 120, dur: 0.16, type: 'sine', vol: 0.07 }); audio.tone({ freq: 880, to: 1320, dur: 0.08, type: 'triangle', vol: 0.03, delay: 0.06 }); },
  squeeze() { audio.noise({ dur: 0.45, vol: 0.06, filter: 'lowpass', freq: 900, to: 180 }); audio.tone({ freq: 220, to: 110, dur: 0.4, type: 'sine', vol: 0.06 }); },
  hurt(kind) {
    if (kind === 'cold') { audio.noise({ dur: 0.25, vol: 0.05, filter: 'highpass', freq: 4000, to: 7000 }); audio.tone({ freq: 1800, to: 900, dur: 0.18, type: 'triangle', vol: 0.03 }); }
    else if (kind === 'lava') { audio.noise({ dur: 0.4, vol: 0.06, filter: 'bandpass', freq: 2500, to: 900, q: 0.7 }); }
    else { audio.tone({ freq: 900, to: 300, dur: 0.12, type: 'square', vol: 0.03 }); audio.noise({ dur: 0.1, vol: 0.04, filter: 'highpass', freq: 3000 }); }
  },
  valve() { audio.tone({ freq: 140, dur: 0.12, type: 'square', vol: 0.04 }); audio.tone({ freq: 210, dur: 0.3, type: 'triangle', vol: 0.05, delay: 0.1 }); },
  shove() { audio.tone({ freq: 90, to: 60, dur: 0.3, type: 'sine', vol: 0.08 }); audio.noise({ dur: 0.3, vol: 0.04, filter: 'lowpass', freq: 400 }); },
  born() { audio.tone({ freq: 200, to: 520, dur: 0.35, type: 'sine', vol: 0.07 }); audio.tone({ freq: 700, to: 1000, dur: 0.1, type: 'triangle', vol: 0.03, delay: 0.3 }); },
  win() { [523, 659, 784, 1047].forEach((f, i) => audio.tone({ freq: f, dur: 0.35, type: 'sine', vol: 0.06, delay: i * 0.09 })); },
  fizzle() { audio.tone({ freq: 440, to: 80, dur: 0.6, type: 'sine', vol: 0.06 }); audio.noise({ dur: 0.5, vol: 0.04, filter: 'lowpass', freq: 600, to: 100 }); },
  bump() { audio.tone({ freq: 160, to: 120, dur: 0.08, type: 'sine', vol: 0.03 }); },
};

// ---------- view state ----------
const fx = { parts: [], texts: [], doors: {}, valves: {}, vr: 10, blink: 0, nextBlink: 3, look: { x: 1, y: 0 }, cardAt: -1, hintT: 0, snow: [] };
const cam = { x: 0, y: 0, z: 1 };
let view = { w: 1, h: 1, dpr: 1 }, rockTex = null, rockFor = '', miniTex = null;

let ready = false;     // createWax loads its first cave before S exists
const sim = createWax({ saved: save.load(), on: onEvent });
const S = sim.S;
ready = true;

function onEvent(ev, d) {
  if (!ready) return;
  switch (ev) {
    case 'drip':
      sfx.drip(d.amt);
      for (let i = 0; i < 10 + d.amt * 6; i++) fx.parts.push({ kind: 'wax', x: d.x, y: d.y, vx: (Math.random() - 0.5) * 60, vy: (Math.random() - 0.5) * 60, life: 0.5 + Math.random() * 0.3, t: 0, r: 2 + Math.random() * 3, home: true });
      text(`+${d.amt}`, d.x, d.y - 10, PAL.waxMid);
      break;
    case 'squeeze':
      sfx.squeeze();
      for (let i = 0; i < 14; i++) fx.parts.push({ kind: 'wax', x: d.x, y: d.y, vx: (Math.random() - 0.5) * 140, vy: (Math.random() - 0.5) * 140, life: 0.6, t: 0, r: 2 + Math.random() * 2.5 });
      text('-1', d.x, d.y - 20, '#ff9b7a');
      break;
    case 'hurt': {
      sfx.hurt(d.kind);
      const kind = d.kind === 'cold' ? 'ice' : d.kind === 'lava' ? 'ember' : 'wax';
      for (let i = 0; i < 16; i++) fx.parts.push({ kind, x: d.x, y: d.y, vx: (Math.random() - 0.5) * 180, vy: (Math.random() - 0.5) * 180 - (kind === 'ember' ? 60 : 0), life: 0.7, t: 0, r: 1.5 + Math.random() * 2 });
      text((d.kind === 'cold' ? 'brr!' : d.kind === 'lava' ? 'sss!' : 'ouch!') + (d.lost ? ' -1' : ''), d.x, d.y - 14, d.kind === 'cold' ? PAL.cold : d.kind === 'lava' ? '#ff8a3a' : '#ffd0d8');
      break;
    }
    case 'valve': sfx.valve(); fx.valves[d.ch] = 0; fx.doors[d.door] = 0; text('click', d.x, d.y + 26, VALVE_COLOURS[d.ch]); break;
    case 'shove': sfx.shove(); break;
    case 'born':
      sfx.born();
      for (let i = 0; i < 12; i++) { const g = S.map.goo; fx.parts.push({ kind: 'wax', x: (g.x + d.x) / 2, y: (g.y + d.y) / 2, vx: (Math.random() - 0.5) * 80, vy: (Math.random() - 0.5) * 80, life: 0.6, t: 0, r: 1.5 + Math.random() * 2.5 }); }
      break;
    case 'say': text(d.text, d.x, d.y - 30, '#fbe9dc', 1.8); sfx.bump(); break;
    case 'win': sfx.win(); fx.cardAt = S.t + CARD_DELAY; burstGlow(); break;
    case 'fizzle': sfx.fizzle(); fx.cardAt = S.t + CARD_DELAY; for (let i = 0; i < 24; i++) fx.parts.push({ kind: 'ice', x: d.x, y: d.y, vx: (Math.random() - 0.5) * 120, vy: (Math.random() - 0.5) * 120, life: 1, t: 0, r: 2 + Math.random() * 3 }); break;
    case 'save': save.save(sim.snapshot()); break;
    case 'load': onLoad(); break;
  }
}

function text(txt, x, y, col, life = 1.1) { fx.texts.push({ txt, x, y, col, life, t: 0 }); }
function burstGlow() {
  const e = S.map.exit;
  for (let i = 0; i < 30; i++) { const a = (i / 30) * Math.PI * 2; fx.parts.push({ kind: 'glow', x: e.x, y: e.y, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120, life: 0.9, t: 0, r: 3 }); }
}

function onLoad() {
  fx.parts.length = 0; fx.texts.length = 0; fx.doors = {}; fx.valves = {}; fx.cardAt = -1;
  fx.vr = radius(S.size) * 0.4; fx.hintT = 0;
  $('card').hidden = true;
  // the first cave's hint names keys; on a touch screen the drag is the way to float
  $('hint').textContent = matchMedia('(any-pointer: coarse)').matches
    ? S.map.hint.replace('the arrows, WASD or a drag', 'a drag of your finger') : S.map.hint;
  $('hint').classList.remove('faded');
  rockFor = ''; miniTex = null;
  fx.snow = [];
  for (let i = 0; i < 90; i++) fx.snow.push({ x: Math.random() * S.map.W, y: Math.random() * S.map.H, r: 0.6 + Math.random() * 1.4, s: 4 + Math.random() * 10, ph: Math.random() * 6 });
  layout();
  cam.x = S.map.start.x; cam.y = S.map.start.y;
  hud();
}

// ---------- layout and camera ----------
function layout() {
  if (!S.map) return;
  const w = stage.clientWidth, h = stage.clientHeight;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.max(1, Math.round(w * dpr)); canvas.height = Math.max(1, Math.round(h * dpr));
  view = { w, h, dpr };
  // zoom: about VIEW_CELLS of cave on screen, never so far out that the cave doesn't fill it
  cam.z = Math.max(Math.min(w / (VIEW_CELLS.w * T), h / (VIEW_CELLS.h * T)) * 1.0, w / S.map.W, h / S.map.H, 0.4);
  cam.z = Math.max(cam.z, Math.max(w / (VIEW_CELLS.w * T), h / (VIEW_CELLS.h * T)) * 0.82);
  const ks = Math.min(cam.z * dpr, Math.sqrt(TEX_MAX / (S.map.W * S.map.H)));
  const key = S.level + '|' + ks.toFixed(2);
  if (key !== rockFor) { rockTex = paintRock(S.map, ks); rockTex.ks = ks; rockFor = key; }
  if (!miniTex) miniTex = paintMini(S.map);
  const mw = mini.clientWidth || 180;
  mini.width = Math.round(mw * dpr); mini.height = Math.round(mw * dpr * S.map.H / S.map.W);
  mini.style.height = Math.round(mw * S.map.H / S.map.W) + 'px';
}
new ResizeObserver(() => layout()).observe(stage);

function moveCamera(dt) {
  const b = S.blob, vw = view.w / cam.z, vh = view.h / cam.z;
  const tx = b.x + b.vx * 0.35, ty = b.y + b.vy * 0.35;
  const k = 1 - Math.exp(-4 * dt);
  cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k;
  const W = S.map.W, H = S.map.H;
  cam.x = vw >= W ? W / 2 : Math.max(vw / 2, Math.min(W - vw / 2, cam.x));
  cam.y = vh >= H ? H / 2 : Math.max(vh / 2, Math.min(H - vh / 2, cam.y));
}

// ---------- painting the rock, once per cave and zoom ----------
let noiseTile = null;
// value noise on a lattice that wraps every `period` cells, so the tile repeats without seams
function wrapNoise(x, y, period, seed) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const h = (a, b) => valueNoise(((a % period) + period) % period, ((b % period) + period) % period, seed);
  const p = h(ix, iy), q = h(ix + 1, iy), r = h(ix, iy + 1), w = h(ix + 1, iy + 1);
  return (p + (q - p) * u) + ((r + (w - r) * u) - (p + (q - p) * u)) * v;
}
function tile() {
  if (noiseTile) return noiseTile;
  const N = 256, t = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++)
    t[y * N + x] = 0.5 * wrapNoise(x / 16, y / 16, 16, 7) + 0.3 * wrapNoise(x / 8, y / 8, 32, 8) + 0.2 * wrapNoise(x / 4, y / 4, 64, 9);
  noiseTile = { N, t };
  return noiseTile;
}

function paintRock(map, ks) {
  const W = Math.ceil(map.W * ks), H = Math.ceil(map.H * ks);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const img = g.createImageData(W, H), px = img.data;
  const { FW, FH, sdf, mat } = map.field;
  const { N, t: nz } = tile();
  // warm and cold glow fields, blurred from the materials
  const heat = new Float32Array(FW * FH), chill = new Float32Array(FW * FH);
  for (let k = 0; k < FW * FH; k++) { heat[k] = mat[k] === MAT.lava || mat[k] === MAT.vent ? 1 : 0; chill[k] = mat[k] === MAT.cold ? 1 : 0; }
  const heatS = blur(heat, FW, FH, 6), chillS = blur(chill, FW, FH, 5);
  const inv = 1 / (ks * F);
  for (let y = 0; y < H; y++) {
    const fy = (y + 0.5) * inv - 0.5;
    const j = Math.max(0, Math.min(FH - 2, Math.floor(fy))), v = Math.max(0, Math.min(1, fy - j));
    for (let x = 0; x < W; x++) {
      const fx = (x + 0.5) * inv - 0.5;
      const i = Math.max(0, Math.min(FW - 2, Math.floor(fx))), u = Math.max(0, Math.min(1, fx - i));
      const k = j * FW + i;
      const d = (sdf[k] * (1 - u) + sdf[k + 1] * u) * (1 - v) + (sdf[k + FW] * (1 - u) + sdf[k + FW + 1] * u) * v;
      const o = (y * W + x) * 4;
      const wx = x / ks, wy = y / ks;
      const n = nz[((Math.floor(wy * 0.8) & (N - 1)) * N) + (Math.floor(wx * 0.8) & (N - 1))];
      if (d > 0) {
        // water: dark close to the rock, warm near lava, blue near ice
        const h = (heatS[k] * (1 - u) + heatS[k + 1] * u) * (1 - v) + (heatS[k + FW] * (1 - u) + heatS[k + FW + 1] * u) * v;
        const cl = (chillS[k] * (1 - u) + chillS[k + 1] * u) * (1 - v) + (chillS[k + FW] * (1 - u) + chillS[k + FW + 1] * u) * v;
        const shade = 0.55 * Math.exp(-d / 16);
        const warm = Math.min(1, h * 2.2), cold = Math.min(1, cl * 2);
        const a = Math.max(shade, warm * 0.45, cold * 0.35);
        if (a < 0.01) continue;
        const r = warm * 255 + cold * 120, gg = warm * 110 + cold * 200, b = cold * 255;
        const tot = warm + cold + 1e-6, mixr = (r / tot) * Math.min(1, warm + cold), mixg = (gg / tot) * Math.min(1, warm + cold), mixb = (b / tot) * Math.min(1, warm + cold);
        px[o] = mixr; px[o + 1] = mixg; px[o + 2] = mixb; px[o + 3] = a * 255;
        continue;
      }
      // rock: what kind, from the nearest sample
      const m = mat[Math.round(fy) * FW + Math.round(fx)] || MAT.rock;
      const depth = -d;
      const edge = Math.exp(-depth / 7);
      // light from above: compare with a little higher up
      const up = depth < 8 ? sdfAt(map, wx, wy - 4) : -99;
      const lit = depth < 8 ? Math.max(0, Math.min(1, (up - d) / 4)) * Math.exp(-depth / 4) : 0;
      const n2 = nz[((Math.floor(wy * 1.7 + 91) & (N - 1)) * N) + (Math.floor(wx * 1.7 + 37) & (N - 1))];
      let r, gg, b;
      if (m === MAT.cold) {
        r = 80 + 140 * edge + 50 * n; gg = 140 + 100 * edge + 50 * n; b = 190 + 65 * edge;
        const facet = Math.abs(n2 - 0.5) < 0.025;
        if (facet) { r += 60; gg += 50; b += 30; }
      } else if (m === MAT.lava || m === MAT.vent) {
        const crack = Math.abs(nz[((Math.floor(wy * 1.2 + 40) & (N - 1)) * N) + (Math.floor(wx * 1.2 + 40) & (N - 1))] - 0.5);
        const glow = Math.max(0, 1 - crack / 0.05) * (0.7 + 0.3 * n);
        const hot = m === MAT.vent ? 1.3 : 1;
        r = 34 + 30 * n + 221 * glow + 170 * edge * hot;
        gg = 12 + 10 * n + 130 * glow + 70 * edge * hot;
        b = 10 + 30 * glow;
      } else if (m === MAT.spike) {
        r = 60 + 40 * edge; gg = 46 + 30 * edge; b = 58 + 36 * edge;
      } else {
        // basalt: near-black plum-brown, pitted, faint strata, a cool sheen on the skin
        const strata = 0.5 + 0.5 * Math.sin((wy + n * 40) / 7);
        const pit = n2 > 0.72 ? 18 : n2 < 0.25 ? -8 : 0;
        r = 18 + 38 * edge + 34 * n + 8 * strata + pit; gg = 12 + 26 * edge + 22 * n + 5 * strata + pit * 0.8; b = 22 + 44 * edge + 26 * n + 7 * strata + pit;
      }
      r += lit * 90; gg += lit * 80; b += lit * 95;
      px[o] = Math.min(255, r); px[o + 1] = Math.min(255, gg); px[o + 2] = Math.min(255, b);
      px[o + 3] = Math.max(0, Math.min(1, 0.5 + depth * ks)) * 255;
    }
  }
  g.putImageData(img, 0, 0);
  // the slits: a dark seam with lit lips, along the way through
  g.setTransform(ks, 0, 0, ks, 0, 0);
  const done = new Set();
  for (let cy = 0; cy < map.h; cy++) for (let cx = 0; cx < map.w; cx++) {
    if (map.grid[cy][cx] !== 'S' || done.has(cx + ',' + cy)) continue;
    const cells = gateCells(map, cx, cy);
    cells.forEach((q) => done.add(q[0] + ',' + q[1]));
    const xs = cells.map((q) => q[0]), ys = cells.map((q) => q[1]);
    const x0 = Math.min(...xs) * T, x1 = (Math.max(...xs) + 1) * T, y0 = Math.min(...ys) * T, y1 = (Math.max(...ys) + 1) * T;
    const vertical = (y1 - y0) >= (x1 - x0);
    g.fillStyle = '#2a1626';
    g.beginPath(); g.ellipse((x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2 + 2, (y1 - y0) / 2 + 2, 0, 0, Math.PI * 2); g.fill();
    g.lineCap = 'round';
    if (vertical) {
      const mx = (x0 + x1) / 2;
      g.strokeStyle = 'rgba(255,140,90,0.55)'; g.lineWidth = 7; line(g, mx, y0 + 3, mx, y1 - 3);
      g.strokeStyle = '#05020a'; g.lineWidth = 2.5; line(g, mx, y0 + 2, mx, y1 - 2);
    } else {
      const my = (y0 + y1) / 2;
      g.strokeStyle = 'rgba(255,140,90,0.55)'; g.lineWidth = 7; line(g, x0 + 3, my, x1 - 3, my);
      g.strokeStyle = '#05020a'; g.lineWidth = 2.5; line(g, x0 + 2, my, x1 - 2, my);
    }
  }
  // the spikes, sharp, on top of the rock they belong to
  const SP = { w: 'up', m: 'down', '[': 'right', ']': 'left' };
  for (let cy = 0; cy < map.h; cy++) for (let cx = 0; cx < map.w; cx++) {
    const dir = SP[map.grid[cy][cx]];
    if (dir) drawSpikes(g, cx, cy, dir);
  }
  return c;
}

function drawSpikes(g, cx, cy, dir) {
  const x0 = cx * T, y0 = cy * T;
  for (let k = 0; k < 2; k++) {
    // base on the wall side, tip out into the water
    let b1, b2, tip;
    const a = k * 12, m = a + 6;
    if (dir === 'up') { b1 = [x0 + a, y0 + T]; b2 = [x0 + a + 12, y0 + T]; tip = [x0 + m, y0]; }
    else if (dir === 'down') { b1 = [x0 + a, y0]; b2 = [x0 + a + 12, y0]; tip = [x0 + m, y0 + T]; }
    else if (dir === 'right') { b1 = [x0, y0 + a]; b2 = [x0, y0 + a + 12]; tip = [x0 + T, y0 + m]; }
    else { b1 = [x0 + T, y0 + a]; b2 = [x0 + T, y0 + a + 12]; tip = [x0, y0 + m]; }
    const gr = g.createLinearGradient((b1[0] + b2[0]) / 2, (b1[1] + b2[1]) / 2, tip[0], tip[1]);
    gr.addColorStop(0, '#3a2a36'); gr.addColorStop(0.6, '#a8909c'); gr.addColorStop(1, '#f4e8ee');
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(b1[0], b1[1]); g.lineTo(tip[0], tip[1]); g.lineTo(b2[0], b2[1]); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(10,4,10,0.6)'; g.lineWidth = 0.8; g.stroke();
  }
}

function blur(src, W, H, r) {
  const tmp = new Float32Array(W * H), out = new Float32Array(W * H), n = 2 * r + 1;
  for (let y = 0; y < H; y++) { let a = 0; for (let x = -r; x <= r; x++) a += src[y * W + Math.max(0, Math.min(W - 1, x))]; for (let x = 0; x < W; x++) { tmp[y * W + x] = a / n; a += src[y * W + Math.min(W - 1, x + r + 1)] - src[y * W + Math.max(0, x - r)]; } }
  for (let x = 0; x < W; x++) { let a = 0; for (let y = -r; y <= r; y++) a += tmp[Math.max(0, Math.min(H - 1, y)) * W + x]; for (let y = 0; y < H; y++) { out[y * W + x] = a / n; a += tmp[Math.min(H - 1, y + r + 1) * W + x] - tmp[Math.max(0, y - r) * W + x]; } }
  return out;
}

function paintMini(map) {
  const s = 0.25, W = Math.ceil(map.W * s), H = Math.ceil(map.H * s);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), img = g.createImageData(W, H), px = img.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const d = sdfAt(map, (x + 0.5) / s, (y + 0.5) / s), o = (y * W + x) * 4;
    if (d > 0) { px[o] = 40; px[o + 1] = 60; px[o + 2] = 100; px[o + 3] = 200; }
    else { px[o] = 12; px[o + 1] = 10; px[o + 2] = 18; px[o + 3] = 120; }
  }
  g.putImageData(img, 0, 0);
  return c;
}

function line(c, a, b, x, y) { c.beginPath(); c.moveTo(a, b); c.lineTo(x, y); c.stroke(); }

// ---------- drawing ----------
function draw(dt) {
  const map = S.map, dpr = view.dpr, z = cam.z;
  const vw = view.w / z, vh = view.h / z;
  const left = cam.x - vw / 2, top = cam.y - vh / 2;
  const t = S.t;
  // the deep water
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const bg = ctx.createLinearGradient(0, 0, 0, view.h);
  const depth = Math.min(1, cam.y / map.H);
  bg.addColorStop(0, mixHex(PAL.waterTop, '#0b1026', depth)); bg.addColorStop(1, PAL.waterBottom);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, view.w, view.h);
  // faint light from far above, swaying
  ctx.globalAlpha = 0.05;
  ctx.fillStyle = '#9fc6ff';
  for (let i = 0; i < 4; i++) {
    const x = ((i * 0.31 + 0.1) * view.w - left * 0.15 * z) % (view.w * 1.2);
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 60 + Math.sin(t * 0.3 + i) * 20, 0); ctx.lineTo(x - 80, view.h); ctx.lineTo(x - 180, view.h); ctx.closePath(); ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.setTransform(z * dpr, 0, 0, z * dpr, -left * z * dpr, -top * z * dpr);
  // drifting specks in the water, behind the rock
  ctx.fillStyle = 'rgba(200,220,255,0.18)';
  for (const p of fx.snow) {
    const y = ((p.y + t * p.s) % map.H), x = p.x + Math.sin(t * 0.5 + p.ph) * 10;
    if (x < left - 5 || x > left + vw + 5 || y < top - 5 || y > top + vh + 5) continue;
    ctx.beginPath(); ctx.arc(x, y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  const cx0 = Math.max(0, Math.floor(left / T)), cx1 = Math.min(map.w - 1, Math.ceil((left + vw) / T));
  const cy0 = Math.max(0, Math.floor(top / T)), cy1 = Math.min(map.h - 1, Math.ceil((top + vh) / T));
  for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
    const f = map.flow[cy * map.w + cx];
    if (f) drawFlow(cx * T, cy * T, f, t, cx, cy);
  }
  // the goo the blob is born from sits half inside the rock: draw it first
  drawGoo(t);
  // the rock
  ctx.drawImage(rockTex, 0, 0, rockTex.width, rockTex.height, 0, 0, map.W, map.H);
  for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
    const c = map.grid[cy][cx];
    if (c === 'a' || c === 'b' || c === 'c') drawDoor(cx * T, cy * T, c, cx, cy);
    else if (c === 'h') drawVent(cx * T, cy * T, t, cx);
  }
  for (const v of map.valves) drawValve(v, t);
  for (const d of S.drops) drawDrip(d, t);
  for (const d of map.drips) if (!S.collected.includes(d.id)) drawDrip(d, t);
  for (const k of S.rocks) drawBoulder(k);
  drawGlow(t);
  if (S.phase !== 'fizzled') drawBlob(dt, t);
  drawParts(dt);
  drawTexts(dt);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawStick();
  drawMini();
}

function mixHex(a, b, k) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16)), pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `rgb(${pa.map((v, i) => Math.round(v + (pb[i] - v) * k)).join(',')})`;
}

function drawFlow(x, y, f, t, cx, cy) {
  const dir = f.d;
  if (f.heat) {
    // warm water rising: a shimmer and little bubbles
    ctx.fillStyle = 'rgba(255,140,60,0.07)';
    ctx.fillRect(x, y, T, T);
    ctx.fillStyle = 'rgba(255,200,150,0.35)';
    for (let i = 0; i < 2; i++) {
      const u = ((t * 50 + i * 13 + cx * 7) % T);
      const bx = x + 6 + i * 12 + Math.sin(t * 3 + cy + i) * 3;
      ctx.beginPath(); ctx.arc(bx, y + T - u, 1.6, 0, Math.PI * 2); ctx.fill();
    }
    return;
  }
  ctx.fillStyle = 'rgba(140, 220, 255, 0.05)';
  ctx.fillRect(x, y, T, T);
  ctx.strokeStyle = 'rgba(190, 240, 255, 0.3)';
  ctx.lineWidth = 1.2; ctx.lineCap = 'round';
  for (let i = 0; i < 2; i++) {
    const u = ((t * 70 + i * T / 2 + (cx * 7 + cy * 13) % 11) % T);
    const along = dir[0] ? x + (dir[0] > 0 ? u : T - u) : y + (dir[1] > 0 ? u : T - u);
    const across = (dir[0] ? y : x) + 6 + i * 12 + Math.sin(t * 2 + cx + cy) * 2;
    if (dir[0]) line(ctx, along, across, along - dir[0] * 9, across);
    else line(ctx, across, along, across, along - dir[1] * 9);
  }
}

function drawVent(x, y, t, cx) {
  const p = 0.5 + 0.5 * Math.sin(t * 4 + cx);
  const g = ctx.createRadialGradient(x + T / 2, y, 1, x + T / 2, y, T);
  g.addColorStop(0, `rgba(255,210,120,${0.5 + 0.3 * p})`); g.addColorStop(1, 'rgba(255,120,40,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x + T / 2, y, T, 0, Math.PI * 2); ctx.fill();
}

function drawDoor(x, y, ch, cx, cy) {
  const open = S.open.includes(ch);
  let u = 1;
  if (open) { fx.doors[ch] = Math.min(1, (fx.doors[ch] ?? 1) + 1 / 40); u = 1 - fx.doors[ch]; if (u <= 0) return; }
  const col = VALVE_COLOURS[ch.toUpperCase()];
  ctx.globalAlpha = u;
  ctx.fillStyle = 'rgba(10,8,20,0.85)';
  ctx.fillRect(x + 2, y, T - 4, T);
  ctx.strokeStyle = col; ctx.lineWidth = 3;
  const vertical = cellAt(S.map, cx, cy - 1) === ch || cellAt(S.map, cx, cy + 1) === ch;
  for (let i = 1; i <= 3; i++) {
    if (vertical) line(ctx, x + (i * T) / 4, y, x + (i * T) / 4, y + T * u);
    else line(ctx, x, y + (i * T) / 4, x + T * u, y + (i * T) / 4);
  }
  ctx.globalAlpha = 1;
}

function drawValve(v, t) {
  const open = S.open.includes(v.door);
  if (open) fx.valves[v.ch] = Math.min(1, (fx.valves[v.ch] ?? 1) + 1 / 50);
  const col = VALVE_COLOURS[v.ch];
  const spin = open ? (fx.valves[v.ch] ?? 1) * Math.PI * 1.5 : Math.sin(t * 1.5) * 0.05;
  ctx.save();
  ctx.translate(v.x, v.y);
  ctx.fillStyle = '#1c1426'; ctx.beginPath(); ctx.arc(0, 0, T * 0.55, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(spin);
  ctx.strokeStyle = col; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, 0, T * 0.42, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2; line(ctx, Math.cos(a) * 4, Math.sin(a) * 4, Math.cos(a) * T * 0.42, Math.sin(a) * T * 0.42); }
  ctx.rotate(-spin);
  ctx.beginPath(); ctx.arc(0, 0, T * 0.25, 0, Math.PI * 2); ctx.fillStyle = '#1c1426'; ctx.fill();
  ctx.fillStyle = open ? col : '#fbe9dc';
  ctx.font = `700 ${T * 0.5}px Fredoka, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(open ? '✓' : String(v.need), 0, 1);
  ctx.restore();
}

function waxFill(x, y, r) {
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, Math.max(0.5, r * 0.1), x, y, r * 1.2);
  g.addColorStop(0, PAL.waxCore); g.addColorStop(0.5, PAL.waxMid); g.addColorStop(1, PAL.waxEdge);
  return g;
}

function drawDrip(d, t) {
  const r = 6 + 2.5 * Math.min(3, d.amt - 1);
  const seed = typeof d.id === 'number' ? d.id : 50 + parseInt(String(d.id).slice(1), 10);
  const wob = Math.sin(t * 2.2 + seed * 1.7);
  let dx = d.x, dy = d.y;
  if (d.hang) {
    // a smear on the rock, and a thread that stretches to the drop, which sags a little
    const nx = d.x - d.ax, ny = d.y - d.ay, m = Math.hypot(nx, ny) || 1;
    dx = d.x + (nx / m) * wob * 1.5; dy = d.y + (ny / m) * wob * 1.5 + 1.5;
    ctx.fillStyle = PAL.waxEdge;
    ctx.beginPath(); ctx.ellipse(d.ax, d.ay, r * 1.1, r * 1.1, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = PAL.waxMid; ctx.lineCap = 'round'; ctx.lineWidth = 2.2 + 0.4 * wob;
    line(ctx, d.ax, d.ay, dx, dy);
  }
  ctx.fillStyle = waxFill(dx, dy, r);
  ctx.shadowColor = 'rgba(255,140,60,0.8)'; ctx.shadowBlur = 10;
  ctx.beginPath(); ctx.arc(dx, dy, r, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.beginPath(); ctx.arc(dx - r * 0.35, dy - r * 0.35, r * 0.22, 0, Math.PI * 2); ctx.fill();
  if (d.amt > 1) { ctx.fillStyle = '#3a0f10'; ctx.font = `700 ${r}px Fredoka, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(d.amt), dx, dy + 1); }
}

function drawBoulder(k) {
  ctx.save();
  ctx.translate(k.x, k.y);
  ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 10;
  const g = ctx.createRadialGradient(-ROCK_R * 0.35, -ROCK_R * 0.4, 2, 0, 0, ROCK_R);
  g.addColorStop(0, '#8a7480'); g.addColorStop(0.6, '#4e3a48'); g.addColorStop(1, '#2a1c28');
  ctx.fillStyle = g;
  ctx.beginPath();
  for (let i = 0; i <= 14; i++) {
    const a = (i / 14) * Math.PI * 2 + k.spin, rr = ROCK_R * (0.94 + 0.06 * Math.sin(i * 2.7));
    const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.closePath(); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.rotate(k.spin);
  ctx.strokeStyle = 'rgba(20,10,20,0.5)'; ctx.lineWidth = 1.5;
  line(ctx, -ROCK_R * 0.5, -ROCK_R * 0.2, ROCK_R * 0.1, ROCK_R * 0.1);
  line(ctx, ROCK_R * 0.1, ROCK_R * 0.1, ROCK_R * 0.35, -ROCK_R * 0.4);
  ctx.rotate(-k.spin);
  ctx.fillStyle = S.size >= S.map.rockNeed ? '#ffe2a8' : 'rgba(255,240,230,0.75)';
  ctx.font = `700 ${T * 0.6}px Fredoka, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(S.map.rockNeed), 0, 1);
  ctx.restore();
}

function drawGlow(t) {
  const e = S.map.exit, ok = S.size >= S.map.need;
  const p = 0.5 + 0.5 * Math.sin(t * 2.4);
  const R = T * 0.9;
  const g = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, R * 2.2);
  g.addColorStop(0, ok ? 'rgba(255,245,200,0.95)' : 'rgba(255,230,190,0.45)');
  g.addColorStop(0.35, ok ? 'rgba(255,190,90,0.55)' : 'rgba(255,170,120,0.18)');
  g.addColorStop(1, 'rgba(255,160,80,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(e.x, e.y, R * (2 + p * 0.25), 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = ok ? `rgba(255,241,184,${0.6 + 0.4 * p})` : 'rgba(255,241,184,0.4)';
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 4]); ctx.lineDashOffset = -t * 10;
  ctx.beginPath(); ctx.arc(e.x, e.y, R, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = ok ? '#4a1a08' : '#fff1b8';
  ctx.font = `700 ${T * 0.62}px Fredoka, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(S.map.need), e.x, e.y + 1);
}

// The goo on the wall the blob comes from: a mound of wax stuck to the rock, which bulges
// and stretches a neck while the blob pulls free, and sags back after.
function drawGoo(t) {
  const g = S.map.goo, R = radius(S.map.startSize) * 1.7;
  const ang = Math.atan2(g.ny, g.nx);
  const born = S.phase === 'birth' ? Math.min(1, S.birth / BIRTH_TIME) : 1;
  const bulge = S.phase === 'birth' ? Math.sin(born * Math.PI) * 0.5 : 0;
  ctx.save();
  ctx.translate(g.x, g.y);
  ctx.rotate(ang);
  ctx.fillStyle = waxFill(0, 0, R);
  ctx.shadowColor = 'rgba(255,120,40,0.6)'; ctx.shadowBlur = 16;
  ctx.beginPath();
  // a half-ellipse sitting on the wall, with a wobble
  const N = 20;
  for (let i = 0; i <= N; i++) {
    const a = -Math.PI / 2 + (i / N) * Math.PI;
    const rr = R * (1 + 0.05 * Math.sin(a * 3 + t * 1.6));
    const x = Math.cos(a) * rr * (0.62 + bulge), y = Math.sin(a) * rr * 1.1;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.lineTo(-R * 0.5, R * 1.1); ctx.lineTo(-R * 0.5, -R * 1.1); ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.restore();
  if (S.phase === 'birth') {
    // the neck between the goo and the blob, thinning as it pulls away
    const b = S.blob, w = radius(S.size) * 1.2 * (1 - born * 0.85);
    const dx = b.x - g.x, dy = b.y - g.y, m = Math.hypot(dx, dy) || 1, nx = -dy / m, ny = dx / m;
    ctx.fillStyle = waxFill((g.x + b.x) / 2, (g.y + b.y) / 2, w * 2);
    ctx.beginPath();
    ctx.moveTo(g.x + nx * w * 1.3, g.y + ny * w * 1.3);
    ctx.quadraticCurveTo((g.x + b.x) / 2 + nx * w * 0.4, (g.y + b.y) / 2 + ny * w * 0.4, b.x + nx * w, b.y + ny * w);
    ctx.lineTo(b.x - nx * w, b.y - ny * w);
    ctx.quadraticCurveTo((g.x + b.x) / 2 - nx * w * 0.4, (g.y + b.y) / 2 - ny * w * 0.4, g.x - nx * w * 1.3, g.y - ny * w * 1.3);
    ctx.closePath(); ctx.fill();
  }
}

function drawBlob(dt, t) {
  const b = S.blob;
  const target = radius(S.size) * (S.phase === 'birth' ? 0.35 + 0.65 * Math.min(1, S.birth / BIRTH_TIME) : 1);
  fx.vr += (target - fx.vr) * Math.min(1, dt * 7);
  const R = fx.vr;
  let sx = 1, sy = 1, ang = 0;
  const sp = Math.hypot(b.vx, b.vy);
  if (S.squeeze) {
    const u = Math.min(1, S.squeeze.t / SQUEEZE_TIME), pinch = Math.sin(u * Math.PI);
    ang = S.squeeze.axis === 'x' ? 0 : Math.PI / 2;
    sx = 1 + pinch * 0.9; sy = 1 - pinch * 0.55;
  } else if (S.phase === 'birth') {
    const g = S.map.goo; ang = Math.atan2(g.ny, g.nx);
    const u = Math.min(1, S.birth / BIRTH_TIME); sx = 1 + 0.3 * Math.sin(u * Math.PI); sy = 1 - 0.15 * Math.sin(u * Math.PI);
  } else if (sp > 4) {
    ang = Math.atan2(b.vy, b.vx);
    const s = Math.min(0.25, sp / 900);
    sx = 1 + s; sy = 1 - s * 0.7;
  }
  if (S.hurtT > 0.9) { const j = (S.hurtT - 0.9) * 10; sx *= 1 - j * 0.04; sy *= 1 + j * 0.04; }
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(ang);
  ctx.scale(sx, sy);
  const N = 28;
  ctx.beginPath();
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    const rr = R * (1 + 0.045 * Math.sin(3 * a + t * 2.1) + 0.03 * Math.sin(5 * a - t * 2.9) + 0.02 * Math.sin(2 * a + t * 1.3));
    const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.closePath();
  const g = ctx.createRadialGradient(-R * 0.25, -R * 0.3, R * 0.1, 0, 0, R * 1.05);
  g.addColorStop(0, PAL.waxCore); g.addColorStop(0.45, PAL.waxMid); g.addColorStop(1, PAL.waxEdge);
  ctx.fillStyle = g;
  ctx.shadowColor = 'rgba(255,120,40,0.85)'; ctx.shadowBlur = R * 0.9;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255,240,170,0.35)';
  ctx.beginPath(); ctx.arc(Math.sin(t * 0.9) * R * 0.3, Math.cos(t * 0.7) * R * 0.25, R * 0.28, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath(); ctx.ellipse(-R * 0.38, -R * 0.42, R * 0.16, R * 0.1, -0.6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // eyes, looking where you push (or drift); shut tight while being born
  const want = Math.hypot(S.input.x, S.input.y) > 0.1 ? S.input : sp > 10 ? { x: b.vx / sp, y: b.vy / sp } : { x: fx.look.x * 0.98, y: fx.look.y * 0.98 };
  fx.look.x += (want.x - fx.look.x) * Math.min(1, dt * 6); fx.look.y += (want.y - fx.look.y) * Math.min(1, dt * 6);
  fx.nextBlink -= dt;
  if (fx.nextBlink <= 0) { fx.blink = 0.14; fx.nextBlink = 2.5 + Math.random() * 3; }
  if (fx.blink > 0) fx.blink -= dt;
  const er = Math.max(2.2, R * 0.17), gap = R * 0.32;
  const ex = b.x + fx.look.x * R * 0.28, ey = b.y + fx.look.y * R * 0.22 - R * 0.08;
  const squint = S.phase === 'birth' && S.birth < BIRTH_TIME * 0.8 ? 0.1 : S.squeeze || S.hurtT > 0.6 ? 0.25 : fx.blink > 0 ? 0.12 : 1;
  for (const side of [-1, 1]) {
    const x = ex + side * gap;
    ctx.fillStyle = '#fff8ec';
    ctx.beginPath(); ctx.ellipse(x, ey, er, er * 1.2 * squint, 0, 0, Math.PI * 2); ctx.fill();
    if (squint > 0.5) {
      ctx.fillStyle = '#2a0b10';
      ctx.beginPath(); ctx.arc(x + fx.look.x * er * 0.4, ey + fx.look.y * er * 0.45, er * 0.55, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawParts(dt) {
  const b = S.blob;
  for (let i = fx.parts.length - 1; i >= 0; i--) {
    const p = fx.parts[i];
    p.t += dt;
    if (p.t >= p.life) { fx.parts.splice(i, 1); continue; }
    if (p.home) { p.vx += (b.x - p.x) * 14 * dt; p.vy += (b.y - p.y) * 14 * dt; }
    p.vx *= 0.96; p.vy *= 0.96;
    p.x += p.vx * dt; p.y += p.vy * dt;
    const a = 1 - p.t / p.life;
    ctx.fillStyle = p.kind === 'ice' ? `rgba(200,240,255,${a})` : p.kind === 'glow' ? `rgba(255,241,184,${a})` : p.kind === 'ember' ? `rgba(255,${120 + 100 * a | 0},40,${a})` : `rgba(255,150,60,${a})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (0.5 + a * 0.5), 0, Math.PI * 2); ctx.fill();
  }
}

function drawTexts(dt) {
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `600 ${T * 0.58}px Fredoka, sans-serif`;
  for (let i = fx.texts.length - 1; i >= 0; i--) {
    const m = fx.texts[i];
    m.t += dt;
    if (m.t >= m.life) { fx.texts.splice(i, 1); continue; }
    const a = Math.min(1, (m.life - m.t) * 3);
    const x = m.x, y = m.y - m.t * 14;
    ctx.globalAlpha = a;
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(8,8,18,0.85)'; ctx.strokeText(m.txt, x, y);
    ctx.fillStyle = m.col; ctx.fillText(m.txt, x, y);
    ctx.globalAlpha = 1;
  }
}

function drawStick() {
  if (!stick.on) return;
  const r = canvas.getBoundingClientRect();
  const ox = stick.ox - r.left, oy = stick.oy - r.top;
  ctx.strokeStyle = 'rgba(255,241,184,0.35)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(ox, oy, STICK_RANGE, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = 'rgba(255,195,92,0.35)';
  ctx.beginPath(); ctx.arc(ox + stick.x * STICK_RANGE, oy + stick.y * STICK_RANGE, 18, 0, Math.PI * 2); ctx.fill();
}

function drawMini() {
  if (!miniTex) return;
  const W = mini.width, H = mini.height, s = W / S.map.W;
  mctx.clearRect(0, 0, W, H);
  mctx.drawImage(miniTex, 0, 0, W, H);
  // where the screen is
  const vw = view.w / cam.z, vh = view.h / cam.z;
  mctx.strokeStyle = 'rgba(255,241,184,0.5)'; mctx.lineWidth = 1;
  mctx.strokeRect((cam.x - vw / 2) * s, (cam.y - vh / 2) * s, vw * s, vh * s);
  const dot = (x, y, r, col) => { mctx.fillStyle = col; mctx.beginPath(); mctx.arc(x * s, y * s, r, 0, Math.PI * 2); mctx.fill(); };
  for (const d of S.map.drips) if (!S.collected.includes(d.id)) dot(d.x, d.y, 1.6 * view.dpr, '#ffb347');
  for (const d of S.drops) dot(d.x, d.y, 1.6 * view.dpr, '#ff8a5a');
  dot(S.map.exit.x, S.map.exit.y, 3 * view.dpr, '#fff1b8');
  dot(S.blob.x, S.blob.y, 3 * view.dpr, '#ff7a2e');
}

// ---------- HUD and cards ----------
let hudKey = '';
function hud() {
  const key = S.level + '|' + S.size + '|' + S.map.need;
  if (key === hudKey) return;
  hudKey = key;
  $('hud-level').textContent = `Cave ${S.level + 1}: ${S.map.name}`;
  const el = $('hud-size');
  el.innerHTML = '';
  for (let i = 1; i <= MAX_SIZE; i++) {
    const p = document.createElement('span');
    p.className = 'ww-pip' + (i <= S.size ? ' on' : '') + (i === S.map.need ? ' need' : '');
    el.appendChild(p);
  }
  const n = document.createElement('span');
  n.className = 'ww-size-num';
  n.textContent = `${S.size} / needs ${S.map.need}`;
  el.appendChild(n);
}

const starsHTML = (n) => [0, 1, 2].map((i) => (i < n ? '★' : '<span class="off">★</span>')).join('');

function showCard() {
  const won = S.phase === 'won', last = S.level === LEVELS.length - 1;
  $('card-kicker').textContent = won ? (last ? 'Every cave done' : 'Glow reached') : 'Fizzled out';
  $('card-title').textContent = S.map.name;
  $('card-stars').innerHTML = won ? starsHTML(S.stars) : '';
  $('card-stars').setAttribute('aria-label', won ? `${S.stars} of 3 stars` : '');
  $('card-blurb').textContent = won
    ? `You reached the glow ${S.size} big; it needed ${S.map.need}.` + (S.stars < 3 ? ` Arrive ${S.map.need + 2} big for three stars.` : '')
    : 'There is nothing left of you. Try that cave again.';
  $('card-next').hidden = !won;
  $('card-next').textContent = last ? 'Choose a cave' : 'Next cave';
  $('card').hidden = false;
  $(won ? 'card-next' : 'card-again').focus();
}
$('card-again').onclick = () => sim.restart();
$('card-next').onclick = () => { if (S.level === LEVELS.length - 1) openLevels(); else sim.next(); };

function openLevels() {
  const grid = $('level-grid');
  grid.innerHTML = '';
  LEVELS.forEach((L, i) => {
    const b = document.createElement('button');
    b.className = 'ww-lamp' + (i === S.level ? ' here' : '');
    b.disabled = i > sim.progress.unlocked;
    b.innerHTML = `<span class="n">Cave ${i + 1}</span><span class="name">${L.name}</span><span class="st">${starsHTML(sim.progress.stars[i] || 0)}</span>`;
    b.onclick = () => { closeModals(); sim.load(i); };
    grid.appendChild(b);
  });
  $('levels').hidden = false;
}
function closeModals() { $('levels').hidden = true; $('help').hidden = true; }
document.querySelectorAll('.modal').forEach((m) => {
  m.addEventListener('click', (e) => { if (e.target === m || e.target.closest('.close')) closeModals(); });
});
$('btn-levels').onclick = openLevels;
$('btn-help').onclick = () => { $('help').hidden = false; };
$('btn-restart').onclick = () => sim.restart();
function soundLabel() { $('btn-sound').textContent = 'Sound: ' + (audio.on ? 'on' : 'off'); $('btn-sound').setAttribute('aria-pressed', String(audio.on)); }
$('btn-sound').onclick = () => { audio.toggle(); soundLabel(); };
soundLabel();

// ---------- input ----------
const keys = new Set();
const KEYMAP = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd' };
window.addEventListener('keydown', (e) => {
  if (e.target.closest && e.target.closest('input, textarea')) return;
  if (!$('levels').hidden || !$('help').hidden) { if (e.code === 'Escape') closeModals(); return; }
  if (KEYMAP[e.code]) { keys.add(KEYMAP[e.code]); e.preventDefault(); }
  else if (e.code === 'KeyR') sim.restart();
  else if ((e.code === 'Enter' || e.code === 'Space') && !$('card').hidden) { e.preventDefault(); (S.phase === 'won' ? $('card-next') : $('card-again')).click(); }
});
window.addEventListener('keyup', (e) => { if (KEYMAP[e.code]) keys.delete(KEYMAP[e.code]); });
window.addEventListener('blur', () => { keys.clear(); stick.on = false; });

const stick = { on: false, id: null, ox: 0, oy: 0, x: 0, y: 0 };
stage.addEventListener('pointerdown', (e) => {
  if (e.target.closest('.ww-card') || e.button > 0) return;
  stick.on = true; stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; stick.x = 0; stick.y = 0;
  try { stage.setPointerCapture(e.pointerId); } catch (err) { /* a pointer the browser no longer knows */ }
});
stage.addEventListener('pointermove', (e) => {
  if (!stick.on || e.pointerId !== stick.id) return;
  let x = (e.clientX - stick.ox) / STICK_RANGE, y = (e.clientY - stick.oy) / STICK_RANGE;
  const m = Math.hypot(x, y);
  // past the rim the stick's centre trails the finger, so turning back after a long drag
  // answers at once instead of first having to cross all the way back to where it began
  if (m > 1) {
    x /= m; y /= m;
    stick.ox = e.clientX - x * STICK_RANGE; stick.oy = e.clientY - y * STICK_RANGE;
  }
  stick.x = x; stick.y = y;
});
const endStick = (e) => { if (e.pointerId === stick.id) { stick.on = false; stick.x = 0; stick.y = 0; } };
stage.addEventListener('pointerup', endStick);
stage.addEventListener('pointercancel', endStick);

function readInput() {
  if (stick.on) { const m = Math.hypot(stick.x, stick.y); return m < 0.12 ? { x: 0, y: 0 } : { x: stick.x, y: stick.y }; }
  const x = (keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0), y = (keys.has('d') ? 1 : 0) - (keys.has('u') ? 1 : 0);
  return { x, y };
}

// ---------- the loop ----------
let auto = false;     // the debug handle can drive the input instead
let lastFrame = performance.now();
const loop = fixedLoop({
  step: (dt) => {
    if (!auto) { const i = readInput(); sim.setInput(i.x, i.y); }
    sim.step(dt);
  },
  render: () => {
    const now = performance.now(), dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;
    fx.hintT += dt;
    if (fx.hintT > HINT_FADE) $('hint').classList.add('faded');
    if (fx.cardAt >= 0 && S.t >= fx.cardAt && $('card').hidden) showCard();
    hud();
    moveCamera(dt);
    draw(dt);
  },
});
onLoad();
loop.start();

expose('__wax', {
  sim, S, LEVELS, cam, stick, readInput: () => readInput(),
  get state() { return S; },
  load: (i) => sim.load(i),
  // drive it by hand: input held for n frames
  push(x, y, frames = 60) { auto = true; for (let i = 0; i < frames; i++) { sim.setInput(x, y); sim.step(1 / 60); } sim.setInput(0, 0); auto = false; },
  // skip the birth
  born() { auto = true; while (S.phase === 'birth') sim.step(1 / 60); auto = false; },
  snapCamera() { cam.x = S.blob.x; cam.y = S.blob.y; moveCamera(1); },
  draw: () => draw(0),
  text: () => JSON.stringify({ level: S.level, phase: S.phase, size: S.size, need: S.map.need, x: Math.round(S.blob.x), y: Math.round(S.blob.y), drips: S.collected.length, open: S.open, rocks: S.rocks.map((k) => [Math.round(k.x), Math.round(k.y)]) }),
});
