/* Snowman Yard: the screen. A canvas of the yard seen from just above: fresh snow in
   drifts, the ground showing where a ball has been, the dressing lying out in the yard,
   the snowman standing where the little one builds it. The pointer walks the little one
   and orders pushes; the panel carries the postcard, the basket, the dressing tray and
   the buttons. Sound and the save live here too. Nothing in here changes the rules. */

import { createYard, W, H, MAT, BANDS, TIERS, TRAIT_LABELS, CELL, GW, GH, KID_R, LIFT_REACH, MIN_STACK } from './sim.js';
import { newSeed, streamFor, hash2 } from '../lib/rng.js';
import { store } from '../lib/save.js';
import { readSeed, writeSeed } from '../lib/seed.js';
import { createAudio } from '../lib/audio.js';
import { fixedLoop } from '../lib/loop.js';
import { expose } from '../lib/debug.js';

// ---------- constants ----------
const save = store('snowman-yard-save-v1');
const audio = createAudio('snowman-yard-sound');
const FONT = '"Patrick Hand", "Segoe Print", cursive';
const INK = '#33415e';
const PAPER = '#fff8ec';
const ACCENT = '#d96a4b';
const FLAKES = 64;
const DPR_CAP = 2;

const $ = (s) => document.querySelector(s);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const canvas = $('#yard'), ctx = canvas.getContext('2d');
let vw = 0, vh = 0, dpr = 1, sc = 1, ox = 0, oy = 0;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- the game ----------
const urlSeed = readSeed();
const stored = save.load();
let simSaved = stored && stored.sim;
if (simSaved && urlSeed != null && simSaved.seed !== urlSeed) simSaved = null;
const yard = createYard({ saved: simSaved, seed: urlSeed ?? newSeed(), on: onEvent });
const S = yard.S;
writeSeed(S.seed);

let dirty = false, held = false, heldPush = false, heldBallId = null;
const steer = new Set();
let flakes = [];

// ---------- sound ----------
const sfx = {
  roll(v) { audio.noise({ dur: 0.12, vol: 0.015 + 0.03 * v, filter: 'lowpass', freq: 500 + 500 * v, q: 0.6 }); },
  plop() {
    audio.tone({ freq: 180, to: 90, dur: 0.18, type: 'sine', vol: 0.09 });
    audio.noise({ dur: 0.12, vol: 0.04, filter: 'lowpass', freq: 900 });
  },
  pop() { audio.tone({ freq: 130, to: 260, dur: 0.12, type: 'sine', vol: 0.06 }); },
  tick() { audio.tone({ freq: 660, to: 880, dur: 0.07, type: 'triangle', vol: 0.04 }); },
  judge(stars) {
    const notes = [392, 494, 587, 784].slice(0, 2 + stars);
    notes.forEach((f, i) => audio.tone({ freq: f, dur: 0.3, type: 'triangle', vol: 0.06, delay: i * 0.13 }));
  },
  chime() { [523, 659, 784].forEach((f, i) => audio.tone({ freq: f, dur: 0.25, type: 'sine', vol: 0.05, delay: i * 0.09 })); },
};

// ---------- events out of the sim ----------
const toastEl = $('#toast');
let toastAt = 0;
function toast(txt) {
  toastEl.textContent = txt;
  toastEl.hidden = false;
  toastAt = performance.now() + 2800;
}
// the lift: the ball the kid just put on draws itself arcing up from where it lay
let liftAnim = null;
function onEvent(ev, d = {}) {
  switch (ev) {
    case 'roll': sfx.roll(d.v); break;
    case 'stack':
      sfx.plop();
      liftAnim = { id: d.id, x0: d.x, y0: d.y, t0: performance.now() };
      break;
    case 'unstack': sfx.pop(); break;
    case 'pick': sfx.chime(); toast(`+ ${ITEM_NAMES[d.kind]}`); break;
    case 'make': sfx.plop(); toast('A snowball, packed and ready.'); break;
    case 'dress': sfx.tick(); break;
    case 'toosmall': toast(d.txt); break;
    case 'fullmat': sfx.chime(); toast(d.txt); break;
    case 'judge': sfx.judge(d.stars); toast(`${d.points} of ${d.max} — ${d.stars} star${d.stars === 1 ? '' : 's'}`); break;
    case 'say': toast(d.txt); break;
    case 'newyard': paintBase(); makeFlakes(); writeSeed(S.seed); break;
    case 'save': dirty = true; break;
  }
  // the canvas HUD paints every frame — no separate panel to refresh here
}

// what the yard's dressing is called when it is found or in the basket
const ITEM_NAMES = { hat: 'a bobble hat', scarf: 'a red scarf', carrot: 'a carrot', twig: 'a twig', coal: 'a lump of coal' };

// ---------- the base layer ----------
let baseLayer = null;
function paintBase() {
  baseLayer = document.createElement('canvas');
  baseLayer.width = W; baseLayer.height = H;
  const x = baseLayer.getContext('2d');
  const R = streamFor(S.seed, 'paint');
  x.fillStyle = '#e4eaf3';
  x.fillRect(0, 0, W, H);
  // soft drifts of light and shade
  for (let k = 0; k < 26; k++) {
    const gx = R() * W, gy = R() * H, r = 120 + R() * 260;
    const g = x.createRadialGradient(gx, gy, 0, gx, gy, r);
    g.addColorStop(0, R() < 0.5 ? 'rgba(255,255,255,0.45)' : 'rgba(214,226,240,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.beginPath(); x.arc(gx, gy, r, 0, 7); x.fill();
  }
  // the yard's cells: drifts stand a little proud (that is where the snow is deep),
  // bare patches are flags and winter grass
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const v = S.base[j * GW + i], cx = (i + 0.5) * CELL, cy = (j + 0.5) * CELL;
    if (v === 2) {
      x.fillStyle = 'rgba(150, 170, 200, 0.2)';
      x.beginPath(); x.arc(cx + 2, cy + 4, CELL * 0.74, 0, 7); x.fill();
      x.fillStyle = 'rgba(255, 255, 255, 0.75)';
      x.beginPath(); x.arc(cx, cy, CELL * 0.7, 0, 7); x.fill();
    } else if (v === 0) {
      x.fillStyle = hash2(i, j) < 0.5 ? '#d0d5c3' : '#c8ceba';
      x.beginPath(); x.arc(cx, cy, CELL * 0.42, 0, 7); x.fill();
      if (hash2(i, j, 3) < 0.2) {
        x.fillStyle = 'rgba(105, 115, 92, 0.22)';
        x.beginPath(); x.arc(cx + (hash2(i, j, 5) - 0.5) * 10, cy + (hash2(i, j, 7) - 0.5) * 10, 1.6, 0, 7); x.fill();
      }
    }
  }
  // a grain of shadow in the snow
  x.fillStyle = 'rgba(120,140,170,0.06)';
  for (let k = 0; k < 2400; k++) x.fillRect(R() * W, R() * H, 2, 2);
  // and the fence round the yard
  x.strokeStyle = '#7b6146'; x.lineWidth = 10;
  x.strokeRect(5, 5, W - 10, H - 10);
  x.strokeStyle = 'rgba(255,255,255,0.5)'; x.lineWidth = 2;
  x.strokeRect(12, 12, W - 24, H - 24);
  // a vignette to sit the yard in
  const vg = x.createRadialGradient(W / 2, H / 2, H * 0.4, W / 2, H / 2, W * 0.72);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(35,50,80,0.12)');
  x.fillStyle = vg;
  x.fillRect(0, 0, W, H);
}

// ---------- snowfall ----------
function makeFlakes() {
  const R = streamFor(S.seed, 'flakes');
  flakes = Array.from({ length: FLAKES }, () => ({
    x: R() * W, y0: R() * H, s: 1.4 + R() * 2.6, ph: R() * 6.28, sp: 9 + R() * 20, sw: 14 + R() * 26,
  }));
}

// ---------- drawing ----------
function fit() {
  const r = canvas.getBoundingClientRect();
  vw = Math.max(1, r.width); vh = Math.max(1, r.height);
  dpr = Math.min(DPR_CAP, devicePixelRatio || 1);
  const w = Math.round(vw * dpr), h = Math.round(vh * dpr);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  sc = Math.min(vw / W, vh / H);
  ox = (vw - W * sc) / 2;
  oy = (vh - H * sc) / 2;
}
new ResizeObserver(fit).observe(canvas);
fit();

// where the snowman's tiers sit: the pile stands where its base ball was laid
function tierY(slot) {
  const base = S.slots[0];
  const bx = base ? base.x : MAT.x, by = base ? base.y : MAT.y;
  let y = by + 14;
  const rOf = (k) => (S.slots[k] ? S.slots[k].r : (BANDS[TIERS[k]][0] + BANDS[TIERS[k]][1]) / 2);
  for (let k = 0; k <= slot; k++) y -= k === 0 ? rOf(k) : (rOf(k - 1) + rOf(k)) * 0.78;
  return y;
}

function draw() {
  fit();
  // the table the yard sits on
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#22304e';
  ctx.fillRect(0, 0, vw, vh);
  // the yard
  ctx.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * ox, dpr * oy);
  if (baseLayer) ctx.drawImage(baseLayer, 0, 0);
  drawTracks();
  for (const it of S.items) drawItem(it);
  drawBalls();
  drawSnowman();
  drawKid();
  drawPrompt();
  drawHUD();
  drawFlakes();
  if (performance.now() > toastAt && !toastEl.hidden) toastEl.hidden = true;
}

function drawTracks() {
  const p = new Path2D();
  let n = 0;
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const k = j * GW + i;
    if (S.cur[k] >= S.base[k]) continue;
    p.moveTo((i + 0.5) * CELL + CELL * 0.55, (j + 0.5) * CELL);
    p.arc((i + 0.5) * CELL, (j + 0.5) * CELL, CELL * 0.55, 0, 7);
    n++;
  }
  if (!n) return;
  ctx.fillStyle = 'rgba(146,164,196,0.4)';
  ctx.fill(p);
}

// ---------- the dressing, lying in the snow ----------
function drawItem(it) {
  if (it.taken) return;
  const { x, y } = it;
  ctx.fillStyle = 'rgba(50, 70, 100, 0.18)';
  ctx.beginPath(); ctx.ellipse(x, y + 5, 11, 3.6, 0, 0, 7); ctx.fill();
  if (it.kind === 'hat') {
    ctx.fillStyle = '#4f74b8';
    ctx.beginPath(); ctx.ellipse(x, y - 2, 10, 3.4, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(x, y - 5, 7, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(x, y - 12.5, 2.8, 0, 7); ctx.fill();
  } else if (it.kind === 'scarf') {
    ctx.strokeStyle = '#c94f4f'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - 10, y - 2);
    ctx.quadraticCurveTo(x, y - 7, x + 10, y - 2);
    ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 6, y - 3); ctx.lineTo(x + 9, y + 5); ctx.stroke();
  } else if (it.kind === 'carrot') {
    ctx.fillStyle = '#e08a3c';
    ctx.beginPath();
    ctx.moveTo(x - 8, y - 2); ctx.quadraticCurveTo(x, y - 6, x + 8, y - 2);
    ctx.lineTo(x - 1, y + 2); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#4f8f5c'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - 7, y - 3); ctx.lineTo(x - 10, y - 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 5, y - 4); ctx.lineTo(x - 7, y - 8); ctx.stroke();
  } else if (it.kind === 'twig') {
    ctx.strokeStyle = '#7b6146'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - 9, y + 1); ctx.lineTo(x + 9, y - 3); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 1, y - 1.4); ctx.lineTo(x + 5, y - 8); ctx.stroke();
  } else if (it.kind === 'coal') {
    ctx.fillStyle = '#33333c';
    ctx.beginPath();
    ctx.moveTo(x - 6, y); ctx.lineTo(x - 3, y - 5); ctx.lineTo(x + 4, y - 6);
    ctx.lineTo(x + 7, y - 1); ctx.lineTo(x + 2, y + 3); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath(); ctx.arc(x - 1, y - 3.5, 1.4, 0, 7); ctx.fill();
  }
}

// ---------- the little one ----------
function drawKid() {
  const k = S.kid;
  const moving = Math.hypot(k.tx - k.x, k.ty - k.y) > 6;
  const t = performance.now() / 1000;
  const bob = moving && !reduce.matches ? Math.abs(Math.sin(t * 9)) * 2.6 : 0;
  ctx.fillStyle = 'rgba(50, 70, 100, 0.2)';
  ctx.beginPath(); ctx.ellipse(k.x, k.y + 3, 13, 4.6, 0, 0, 7); ctx.fill();
  ctx.save();
  ctx.translate(k.x, k.y - bob);
  ctx.scale(k.face || 1, 1);
  // the snowsuit
  ctx.fillStyle = '#d96a4b';
  ctx.beginPath(); ctx.ellipse(0, -8, 9.5, 11.5, 0, 0, 7); ctx.fill();
  // the mittens
  ctx.fillStyle = '#8f5a3c';
  ctx.beginPath(); ctx.arc(-8.5, -9, 3.2, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(8.5, -9, 3.2, 0, 7); ctx.fill();
  // the head and the bobble hat
  ctx.fillStyle = '#f3ddc0';
  ctx.beginPath(); ctx.arc(0, -21, 7.4, 0, 7); ctx.fill();
  ctx.fillStyle = '#4f74b8';
  ctx.beginPath(); ctx.arc(0, -23, 7.6, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(0, -31, 3, 0, 7); ctx.fill();
  // the face
  ctx.fillStyle = '#33415e';
  ctx.beginPath(); ctx.arc(2.6, -20, 1.3, 0, 7); ctx.fill();
  ctx.restore();
  // the reach, lit when a ball close enough to lift is standing by
  const near = S.balls.some((b) => b.stacked == null && b.r >= MIN_STACK && Math.hypot(b.x - k.x, b.y - k.y) <= LIFT_REACH);
  if (near && S.slots.some((s) => s == null)) {
    ctx.setLineDash([4, 7]);
    ctx.strokeStyle = 'rgba(217, 106, 75, 0.55)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(k.x, k.y - 6, LIFT_REACH, 0, 7); ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawBall(x, y, r, id) {
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.7, '#eef3f9');
  g.addColorStop(1, '#d3dfeb');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.strokeStyle = '#b9c8d8'; ctx.lineWidth = 2;
  ctx.stroke();
  // a fleck of shadow under it
  ctx.fillStyle = 'rgba(50, 70, 100, 0.16)';
  ctx.beginPath(); ctx.ellipse(x + r * 0.15, y + r * 0.85, r * 0.8, r * 0.3, 0, 0, 7); ctx.fill();
  void id;
}

function drawBalls() {
  // the ball the little one is pushing shows the band the postcard wants next
  const nextSlot = S.slots.indexOf(null);
  const touch = S.balls.find((b) => b.stacked == null
    && Math.hypot(b.x - S.kid.x, b.y - S.kid.y) < b.r + KID_R + 10);
  for (const b of S.balls) {
    if (b.stacked != null) continue;
    drawBall(b.x, b.y, b.r, b.id);
    if (touch === b && nextSlot >= 0) {
      const [lo, hi] = BANDS[TIERS[nextSlot]];
      ctx.setLineDash([5, 7]);
      ctx.strokeStyle = 'rgba(80, 110, 160, 0.4)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(b.x, b.y, lo, 0, 7); ctx.stroke();
      ctx.strokeStyle = 'rgba(80, 110, 160, 0.22)';
      ctx.beginPath(); ctx.arc(b.x, b.y, hi, 0, 7); ctx.stroke();
      ctx.setLineDash([]);
    }
  }
}

function drawSnowman() {
  if (S.slots.every((s) => s == null)) return;
  const base = S.slots[0];
  const [rb, rm, rh] = TIERS.map((t, k) => (S.slots[k] ? S.slots[k].r : 0));
  const yb = tierY(0), ym = tierY(1), yh = tierY(2);
  const bx = base.x;
  // arms first, so they sit behind the body's edge
  if (S.dress.arms && S.slots[1]) {
    ctx.strokeStyle = '#6d5233'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      const ax = bx + side * rm * 0.9, ay = ym - rm * 0.1;
      ctx.beginPath(); ctx.moveTo(ax, ay);
      ctx.lineTo(ax + side * rm * 0.95, ay - rm * 0.55); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(ax + side * rm * 0.5, ay - rm * 0.3);
      ctx.lineTo(ax + side * rm * 0.75, ay - rm * 0.75); ctx.stroke();
    }
  }
  // the three balls — the one just lifted draws itself arcing up from the snow
  const anim = liftAnim && performance.now() - liftAnim.t0 < 420 ? liftAnim : null;
  const parts = [[yb, rb, 0], [ym, rm, 1], [yh, rh, 2]];
  for (const [y, r, k] of parts) {
    if (!r) continue;
    const b = S.slots[k];
    if (anim && b && b.id === anim.id) {
      const p = Math.min(1, (performance.now() - anim.t0) / 420);
      const e = 1 - Math.pow(1 - p, 3);
      drawBall(anim.x0 + (bx - anim.x0) * e, anim.y0 + (y - anim.y0) * e - Math.sin(p * Math.PI) * 46, r * (1 - 0.14 * Math.sin(p * Math.PI)), 9);
    } else {
      drawBall(bx, y, r, 9);
    }
  }
  // the face
  if (S.slots[2]) {
    ctx.fillStyle = '#2c2c34';
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.arc(bx + side * rh * 0.32, yh - rh * 0.18, Math.max(2.4, rh * 0.11), 0, 7); ctx.fill();
    }
    if (S.dress.carrot) {
      ctx.fillStyle = '#e08a3c';
      ctx.beginPath();
      ctx.moveTo(bx - rh * 0.1, yh + rh * 0.12);
      ctx.lineTo(bx + rh * 0.85, yh + rh * 0.3);
      ctx.lineTo(bx - rh * 0.05, yh + rh * 0.38);
      ctx.closePath(); ctx.fill();
    }
  }
  // buttons
  if (S.dress.buttons && S.slots[1]) {
    ctx.fillStyle = '#2c2c34';
    for (let k = 0; k < S.dress.buttons; k++) {
      const t = S.dress.buttons === 1 ? 0.5 : k / (S.dress.buttons - 1);
      ctx.beginPath();
      ctx.arc(bx, ym - rm * 0.45 + t * rm * 0.9, Math.max(2.6, rm * 0.12), 0, 7); ctx.fill();
    }
  }
  // the scarf: a band round the neck and a tail
  if (S.dress.scarf && S.slots[1]) {
    const y = ym - rm * (S.slots[2] ? 0.92 : 0.78);
    ctx.fillStyle = '#c94f4f';
    ctx.beginPath();
    ctx.ellipse(bx, y, rm * 0.94, rm * 0.26, 0, 0, 7); ctx.fill();
    ctx.beginPath();
    ctx.roundRect(bx + rm * 0.3, y, rm * 0.3, rm * 0.85, rm * 0.1);
    ctx.fill();
  }
  // the hat
  if (S.dress.hat && S.slots[2]) {
    const top = yh - rh;
    // one hat in the yard: a blue bobble hat, like the little one's own
    ctx.fillStyle = '#4f74b8';
    ctx.beginPath(); ctx.arc(bx, top + rh * 0.1, rh * 0.62, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(bx, top - rh * 0.52, Math.max(2.6, rh * 0.14), 0, 7); ctx.fill();
  }
}

// the hint over a pair of balls the little one could stack: Enter puts one on top
function drawPrompt() {
  promptRect = null;
  const s = yard.stackable();
  if (!s) return;
  const t = performance.now() / 1000;
  const bob = reduce.matches ? 0 : Math.sin(t * 4) * 4;
  promptRect = { x: s.x - 96, y: s.y - 74 + bob, w: 192, h: 30 };
  ctx.fillStyle = 'rgba(255, 248, 236, 0.94)';
  ctx.strokeStyle = 'rgba(51, 65, 94, 0.35)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(s.x - 96, s.y - 74 + bob, 192, 30, 15); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#33415e';
  ctx.font = '17px "Patrick Hand", "Segoe Print", cursive';
  ctx.textAlign = 'center';
  ctx.fillText('press Enter to stack', s.x, s.y - 53 + bob);
  ctx.textAlign = 'left';
}

function drawFlakes() {
  if (reduce.matches || !flakes.length) return;
  const t = performance.now() / 1000;
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (const f of flakes) {
    const y = (((f.y0 + f.sp * t) % (H + 40)) + H + 40) % (H + 40) - 20;
    const x = f.x + Math.sin(t * 0.7 + f.ph) * f.sw;
    ctx.beginPath(); ctx.arc(x, y, f.s, 0, 7); ctx.fill();
  }
}

// ---------- the canvas HUD ----------
// The actions (top right), the dressing tray and the score all live on the canvas now:
// drawn each frame, with their tap rectangles kept for the pointer. Everything the
// panel used to do, drawn in screen space.
let hudButtons = [];      // the screen-space tappables drawn this frame
let promptRect = null;    // the stack prompt's rectangle, in yard coordinates
const HUD_FONT = '16px "Patrick Hand", "Segoe Print", cursive';

// one pill button on the canvas; keeps its rectangle for the pointer
function hudButton(label, x, y, w, h, disabled, action, active = false) {
  ctx.fillStyle = disabled ? 'rgba(255, 248, 236, 0.55)' : active ? '#dbe6f6' : PAPER;
  ctx.strokeStyle = disabled ? 'rgba(51, 65, 94, 0.22)' : active ? INK : 'rgba(51, 65, 94, 0.45)';
  ctx.lineWidth = active ? 2.5 : 1.5;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = disabled ? 'rgba(51, 65, 94, 0.45)' : INK;
  ctx.font = HUD_FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  hudButtons.push({ x, y, w, h, disabled, action });
}

function drawHUD() {
  hudButtons = [];
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);   // screen space
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // the actions, top right
  const bw = 158, bh = 36, bx = vw - bw - 14;
  const py0 = 14;
  const built = S.slots.every((s) => s != null);
  hudButton('Judge the snowman', bx, py0, bw, bh, !built, () => yard.judge());
  hudButton('New yard', bx, py0 + 44, bw, bh, false, () => yard.newYard(newSeed()));
  hudButton('Take a ball back', bx, py0 + 88, bw, bh, !built, () => yard.takeBack());
  ctx.fillStyle = 'rgba(255, 248, 236, 0.85)';
  ctx.font = '15px "Patrick Hand", "Segoe Print", cursive';
  ctx.fillText(S.judged
    ? `${S.judged.points} of ${S.judged.max} — ${S.judged.stars} star${S.judged.stars === 1 ? '' : 's'}`
    : `Best: ${S.best.stars} star${S.best.stars === 1 ? '' : 's'} over ${S.best.rounds}`, bx + 4, py0 + 142);

  // the dressing tray, along the foot: the basket's counts ride on the labels
  const tray = [
    [`Growing: ${S.growing ? 'on' : 'off'}`, () => yard.toggleGrow()],
    [`Hat ×${S.basket.hat}${S.dress.hat ? ' ✓' : ''}`, () => yard.dress('hat')],
    [`Scarf ×${S.basket.scarf}${S.dress.scarf ? ' ✓' : ''}`, () => yard.dress('scarf')],
    [`Coal ×${S.basket.coal}${S.dress.buttons ? ' ✓' : ''}`, () => yard.dress('buttons')],
    [`Carrot ×${S.basket.carrot}${S.dress.carrot ? ' ✓' : ''}`, () => yard.dress('carrot')],
    [`Twigs ×${S.basket.twig}${S.dress.arms ? ' ✓' : ''}`, () => yard.dress('arms')],
  ];
  const tw = 132, th = 36, gap = 10;
  const perRow = Math.max(1, Math.floor((vw - 28 + gap) / (tw + gap)));
  tray.forEach(([label, action, active], i) => {
    const row = Math.floor(i / perRow), col = i % perRow;
    const rowN = Math.min(perRow, tray.length - row * perRow);
    const x = (vw - (rowN * tw + (rowN - 1) * gap)) / 2 + col * (tw + gap);
    hudButton(label, x, vh - 14 - th - row * (th + 10), tw, th, false, action, active);
  });
}

// ---------- input ----------
function toYard(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left - ox) / sc, y: (e.clientY - r.top - oy) / sc };
}
canvas.addEventListener('pointerdown', (e) => {
  const r = canvas.getBoundingClientRect();
  const cx = e.clientX - r.left, cy = e.clientY - r.top;
  // the canvas's own buttons first
  for (const b of hudButtons) {
    if (cx >= b.x && cx <= b.x + b.w && cy >= b.y && cy <= b.y + b.h) {
      if (!b.disabled) b.action();
      return;
    }
  }
  const p = toYard(e);
  // the stack prompt is a tap target too
  if (promptRect && cx >= promptRect.x && cx <= promptRect.x + promptRect.w
    && cy >= promptRect.y && cy <= promptRect.y + promptRect.h) {
    yard.lift();
    return;
  }
  // a drag that starts near a loose ball pushes that ball (she walks up to it, then
  // shoves from touching distance — never from far off, or it rolls away from her). A
  // drag on the snow walks her there, stepping round the balls.
  const pick = S.balls.find((b) => b.stacked == null && Math.hypot(b.x - p.x, b.y - p.y) < b.r + 40);
  heldPush = !!pick; heldBallId = pick ? pick.id : null;
  if (pick) pushBallToward(pick, p.x, p.y);
  else yard.kidWalk(p.x, p.y);
  held = true;
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* nothing to keep */ }
  e.preventDefault();
});
canvas.addEventListener('pointermove', (e) => {
  if (!held) return;
  const p = toYard(e);
  if (heldPush) {
    const b = S.balls.find((x) => x.id === heldBallId && x.stacked == null);
    if (b) pushBallToward(b, p.x, p.y);
  } else yard.kidWalk(p.x, p.y);
});
const stopPointer = () => { held = false; heldBallId = null; yard.kidWalk(S.kid.x, S.kid.y); };
canvas.addEventListener('pointerup', stopPointer);
canvas.addEventListener('pointercancel', stopPointer);

// ---------- keys ----------
$('#btn-sound').addEventListener('click', (e) => {
  const on = audio.toggle();
  e.currentTarget.textContent = `Sound: ${on ? 'on' : 'off'}`;
  e.currentTarget.setAttribute('aria-pressed', String(on));
});
$('#btn-sound').textContent = `Sound: ${audio.on ? 'on' : 'off'}`;
$('#btn-sound').setAttribute('aria-pressed', String(audio.on));
const help = $('#help');
$('#btn-help').addEventListener('click', () => { help.hidden = false; });
$('#btn-help-close').addEventListener('click', () => { help.hidden = true; });
help.addEventListener('click', (e) => { if (e.target === help) help.hidden = true; });
// a button keeps the focus after a click, and Space and Enter would then press the
// button again instead of packing and lifting — every button gives the focus back
for (const b of document.querySelectorAll('button')) {
  b.addEventListener('click', () => b.blur());
}
// Space switches snowball growing when there is a ball at her feet; with none there,
// it packs one — and she stays put either way
function spaceAction() {
  if (yard.ballAtFeet()) yard.toggleGrow();
  else yard.make();
}


addEventListener('keydown', (e) => {
  if (e.repeat || e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  if (e.key === 'Escape') help.hidden = true;
  else if (e.key === 'Enter') { e.preventDefault(); yard.lift(); }
  else if (e.code === 'Space') { e.preventDefault(); spaceAction(); }
  else if (e.key === 'j' || e.key === 'J') yard.judge();
  else if (e.key === 'l' || e.key === 'L') yard.lift();
  else if (e.key === 'n' || e.key === 'N') yard.newYard(newSeed());
  else if (e.key === 't' || e.key === 'T') yard.takeBack();
  else if (e.code.startsWith('Arrow') || ['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) {
    steer.add(e.code);
    e.preventDefault();
  }
});
addEventListener('keyup', (e) => {
  steer.delete(e.code);
  if (!steer.size) yard.kidWalk(S.kid.x, S.kid.y);   // the moment the keys stop, she stops
});

// ---------- keeping the game ----------
setInterval(() => {
  if (!dirty) return;
  dirty = false;
  save.save({ v: 1, sim: yard.buildSave() });
}, 1500);
addEventListener('beforeunload', () => { if (dirty) save.save({ v: 1, sim: yard.buildSave() }); });

// drag-push: keep her behind the ball on the side away from the pointer, so she
// actually stands at the ball and shoves it rather than aiming at it from across it
function pushBallToward(ball, tx, ty) {
  const dx = tx - ball.x, dy = ty - ball.y, d = Math.hypot(dx, dy) || 1;
  const ux = dx / d, uy = dy / d;
  const closeEnough = Math.hypot(ball.x - S.kid.x, ball.y - S.kid.y) <= ball.r + KID_R + 14;
  if (closeEnough) {
    yard.kidPush(
      clamp(ball.x + ux * (ball.r + KID_R + 30), 24, W - 24),
      clamp(ball.y + uy * (ball.r + KID_R + 30), 24, H - 24));
  } else {
    const stand = ball.r + KID_R + 2;
    const gx = ball.x - ux * stand, gy = ball.y - uy * stand;
    const sx = gx - S.kid.x, sy = gy - S.kid.y, sd = Math.hypot(sx, sy) || 1;
    yard.kidWalk(clamp(S.kid.x + (sx / sd) * 34, 24, W - 24), clamp(S.kid.y + (sy / sd) * 34, 24, H - 24));
  }
}

// ---------- the loop and the handle ----------
// The keyboard is her legs: WASD or the arrows walk her a short stride while held (she
// stops the moment they stop), and when a ball stands dead ahead of the stride the walk
// becomes a push, so the keys roll a ball along. The pointer outranks them while a drag
// is down, and nothing here ever sends her off on her own.
function steerKid() {
  if (held) return;
  let dx = 0, dy = 0;
  if (steer.has('ArrowLeft') || steer.has('KeyA')) dx -= 1;
  if (steer.has('ArrowRight') || steer.has('KeyD')) dx += 1;
  if (steer.has('ArrowUp') || steer.has('KeyW')) dy -= 1;
  if (steer.has('ArrowDown') || steer.has('KeyS')) dy += 1;
  if (!(dx || dy)) return;
  const n = Math.hypot(dx, dy);
  const ux = dx / n, uy = dy / n;

  // a push sent from far off rolls the ball away while she trails behind. So before any
  // shove she walks a short stride up to the ball, then pushes from touching distance —
  // the same in both modes, and the keyup still stops her dead.
  const upTo = (ball) => {
    const tx = ball.x - S.kid.x, ty = ball.y - S.kid.y, td = Math.hypot(tx, ty) || 1;
    yard.kidWalk(
      clamp(S.kid.x + (tx / td) * 34, 24, W - 24),
      clamp(S.kid.y + (ty / td) * 34, 24, H - 24));
  };
  const closeEnough = (ball) => Math.hypot(ball.x - S.kid.x, ball.y - S.kid.y) <= ball.r + KID_R + 14;



  // a ball dead ahead of the stride turns the walk into a push — aimed just past the
  // ball and re-aimed every frame, so the shove carries as it rolls
  // the ball she walks into is the nearest one in the stride's path — a fresh ball at
  // her feet wins over an older ball farther off, whichever way she decides to walk
  let pushBall = null, nearest = 1e9;
  for (const b of S.balls) {
    if (b.stacked != null) continue;
    const bx = b.x - S.kid.x, by = b.y - S.kid.y;
    const along = bx * ux + by * uy;
    if (along <= -(b.r + KID_R + 4) || along > b.r + KID_R + 60) continue;
    if (Math.abs(bx * uy - by * ux) > b.r + KID_R + 6) continue;
    if (Math.max(0, along) <= nearest) { nearest = Math.max(0, along); pushBall = b; }
  }
  if (pushBall) {
    if (closeEnough(pushBall)) {
      // a short stride in the key's direction, re-aimed every frame while it is held;
      // let go and there is no far-off target left for her to walk to on her own
      yard.kidPush(
        clamp(S.kid.x + ux * 34, 24, W - 24),
        clamp(S.kid.y + uy * 34, 24, H - 24));
    } else upTo(pushBall);   // close the gap first, so the ball cannot roll away from her
  } else {
    yard.kidWalk(S.kid.x + (dx / n) * 34, S.kid.y + (dy / n) * 34);
  }
}

paintBase();
makeFlakes();
const loop = fixedLoop({
  step: (dt) => {
    steerKid();
    yard.step(dt);
  },
  render: () => draw(),
});
loop.start();
// a key held through a tab switch never sees its keyup: let go of everything
addEventListener('blur', () => { steer.clear(); held = false; heldBallId = null; yard.kidWalk(S.kid.x, S.kid.y); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { steer.clear(); held = false; heldBallId = null; yard.kidWalk(S.kid.x, S.kid.y); }
});

expose('__snow', {
  get S() { return S; },
  kidWalk: yard.kidWalk, kidPush: yard.kidPush, lift: yard.lift,
  dress: yard.dress, judge: yard.judge, takeBack: yard.takeBack,
  newYard: yard.newYard, buildSave: yard.buildSave, step: yard.step,
  toggleGrow: yard.toggleGrow, ballAtFeet: yard.ballAtFeet,
  text: yard.text,
});
