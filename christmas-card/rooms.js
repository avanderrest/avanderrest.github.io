/* Christmas Card: the festive scenes and the things in them to play with.

   Indoors: the tree (baubles that each play a note and swing, a star that switches the fairy
   lights, presents that hop), the fireside (a fire to stoke, stockings to swing, a cat asleep
   on the rug) and the snow globe (shake it and the snow swirls and settles; its base is a
   music box). Outdoors, the moon sends Santa's sleigh across the sky and the sky throws
   shooting stars.

   paintRoom() paints the still part once (cached by the renderer); createFx() keeps what
   moves, poke() starts a reaction, and drawFx() draws it all over the painted room. Layout
   comes from sim.js, so taps are tested there and played here. */

import { ASPECT } from './sim.js';
import { SKY, paper, fir, paintHouse, drawWindows, starPath } from './art.js';
import { streamFor } from '../lib/rng.js';

// ---------- constants ----------
const TAU = Math.PI * 2;
const BULB = ['#ffd36b', '#ff7a8a', '#8fd0ff', '#a8f0a0'];
const WALL = {
  tree: { top: '#f1dcc7', stripe: '#ead0b8', low: '#e6c7aa', rail: '#c9a988', floor: '#b98a64', board: '#a47652', curtain: '#b8344e' },
  fireside: { top: '#3d5f50', stripe: '#365645', low: '#2f4c3e', rail: '#7a5236', floor: '#8f6446', board: '#7d5539', curtain: '#d9a441' },
};
const SLEIGH_TIME = 3.4;
// Where the snow lies in the globe, in globe units (radius 1): the snowy ground, or the glass
// where the ground meets it. Deeper flakes (higher z) lie a little lower.
const globeFloor = (x, z) => Math.min(0.48 + 0.2 * x * x + (z - 0.4) * 0.12, Math.sqrt(Math.max(0, 0.9 - x * x)) - 0.02);

const P = (fn) => { const p = new Path2D(); fn(p); return p; };

// ---------- the still part ----------
function wallpaper(x, L, W) {
  x.fillStyle = W.top; x.fillRect(0, 0, ASPECT, 1);
  x.fillStyle = W.stripe;
  for (let px = 0.02; px < ASPECT; px += 0.07) x.fillRect(px, 0, 0.03, 0.6);
  x.fillStyle = W.low; x.fillRect(0, 0.6, ASPECT, L.floor - 0.6);
  x.fillStyle = W.rail; x.fillRect(0, 0.59, ASPECT, 0.018);
  // the floorboards
  x.fillStyle = W.floor; x.fillRect(0, L.floor, ASPECT, 1 - L.floor);
  x.strokeStyle = W.board; x.lineWidth = 0.003;
  for (let i = 1; i < 5; i++) { const y = L.floor + (1 - L.floor) * (i / 5) ** 1.3; x.beginPath(); x.moveTo(0, y); x.lineTo(ASPECT, y); x.stroke(); }
  x.fillStyle = '#fbf3e6'; x.fillRect(0, L.floor - 0.025, ASPECT, 0.025);
  x.fillStyle = 'rgba(40, 25, 20, 0.15)'; x.fillRect(0, L.floor, ASPECT, 0.01);
}

// The window: tonight's sky through it, curtains either side. The snow falls in it, live.
function windowPane(x, w, skyName, curtain) {
  const S = SKY[skyName];
  const g = x.createLinearGradient(0, w.y, 0, w.y + w.h);
  S.stops.forEach((c, i) => g.addColorStop(i / 2, c));
  x.fillStyle = g; x.fillRect(w.x, w.y, w.w, w.h);
  // a snowy roof line far off
  x.fillStyle = S.far;
  x.beginPath(); x.moveTo(w.x, w.y + w.h);
  for (let px = 0; px <= 1.001; px += 0.05) x.lineTo(w.x + px * w.w, w.y + w.h * (0.8 + 0.06 * Math.sin(px * 9)));
  x.lineTo(w.x + w.w, w.y + w.h); x.fill();
  x.fillStyle = S.moon; x.beginPath(); x.arc(w.x + w.w * 0.72, w.y + w.h * 0.25, 0.028, 0, TAU); x.fill();
  // the frame and its bars
  x.strokeStyle = '#fbf3e6'; x.lineWidth = 0.014; x.strokeRect(w.x, w.y, w.w, w.h);
  x.lineWidth = 0.007;
  x.beginPath(); x.moveTo(w.x + w.w / 2, w.y); x.lineTo(w.x + w.w / 2, w.y + w.h); x.moveTo(w.x, w.y + w.h / 2); x.lineTo(w.x + w.w, w.y + w.h / 2); x.stroke();
  paper(x, P((p) => p.rect(w.x - 0.025, w.y + w.h, w.w + 0.05, 0.02)), '#fbf3e6', { alpha: 0.25 });
  // curtains, gathered by a tie
  for (const side of [0, 1]) {
    const x0 = side ? w.x + w.w - 0.02 : w.x - 0.06, tie = w.y + w.h * 0.62;
    const c = P((p) => {
      const out = side ? x0 + 0.08 : x0, inn = side ? x0 : x0 + 0.08;
      p.moveTo(out, w.y - 0.04); p.lineTo(inn, w.y - 0.04);
      p.quadraticCurveTo(inn + (side ? 0.05 : -0.05) * 0, tie - 0.1, side ? x0 + 0.05 : x0 + 0.03, tie);
      p.quadraticCurveTo(inn, tie + 0.08, inn, w.y + w.h + 0.08);
      p.lineTo(out, w.y + w.h + 0.08); p.closePath();
    });
    paper(x, c, curtain, { blur: 0.012, alpha: 0.3 });
    x.fillStyle = 'rgba(0,0,0,0.12)';
    for (let k = 1; k < 3; k++) x.fillRect(x0 + k * 0.022, w.y - 0.04, 0.004, w.h + 0.12);
    x.fillStyle = '#f2c14e'; x.fillRect(side ? x0 + 0.02 : x0 + 0.01, tie - 0.008, 0.05, 0.014);
  }
  paper(x, P((p) => p.rect(w.x - 0.08, w.y - 0.05, w.w + 0.16, 0.014)), '#7a5236', { alpha: 0.3 });
}

function paperChain(x, R) {
  const cols = ['#d2425b', '#f2c14e', '#3f7a5a', '#7fb3e6', '#e8a0c8'];
  for (const [x0, x1] of [[0, ASPECT * 0.5], [ASPECT * 0.5, ASPECT]]) {
    for (let u = 0, k = 0; u <= 1; u += 0.04, k++) {
      const px = x0 + (x1 - x0) * u, py = 0.03 + Math.sin(u * Math.PI) * 0.07;
      x.save(); x.translate(px, py); x.rotate((u - 0.5) * 0.8);
      x.strokeStyle = cols[k % cols.length]; x.lineWidth = 0.006;
      x.beginPath(); x.ellipse(0, 0, 0.014, 0.009, 0, 0, TAU); x.stroke();
      x.restore();
    }
  }
  void R;
}

function paintTreeRoom(x, L, skyName) {
  const R = streamFor(L.seed, 'room');
  wallpaper(x, L, WALL.tree);
  windowPane(x, L.window, skyName, WALL.tree.curtain);
  paperChain(x, R);
  // a picture on the wall: a little snowy hill
  const pic = { x: 0.6, y: 0.2, w: 0.14, h: 0.11 };
  paper(x, P((p) => p.rect(pic.x - 0.012, pic.y - 0.012, pic.w + 0.024, pic.h + 0.024)), '#c49a5e', { alpha: 0.3 });
  x.fillStyle = '#9fb8dc'; x.fillRect(pic.x, pic.y, pic.w, pic.h);
  x.fillStyle = '#f7f6fd'; x.beginPath(); x.ellipse(pic.x + pic.w * 0.4, pic.y + pic.h, pic.w * 0.7, pic.h * 0.45, 0, Math.PI, TAU); x.fill();
  // the rug
  paper(x, P((p) => p.ellipse(L.tree.x, 0.92, 0.42, 0.06, 0, 0, TAU)), '#a3213f', { alpha: 0.25 });
  x.strokeStyle = '#f2c14e'; x.lineWidth = 0.004; x.setLineDash([0.01, 0.008]);
  x.beginPath(); x.ellipse(L.tree.x, 0.92, 0.39, 0.048, 0, 0, TAU); x.stroke(); x.setLineDash([]);
  // the tree: a pot, a trunk, three tiers
  const T = L.tree;
  paper(x, P((p) => p.rect(T.x - 0.025, T.base - 0.1 * T.H, 0.05, 0.1 * T.H)), '#7a5236', { alpha: 0.3 });
  paper(x, P((p) => { p.moveTo(T.x - 0.07, T.base - 0.03); p.lineTo(T.x + 0.07, T.base - 0.03); p.lineTo(T.x + 0.055, T.base + 0.05); p.lineTo(T.x - 0.055, T.base + 0.05); p.closePath(); }), '#c8453e', { alpha: 0.3 });
  x.fillStyle = '#f2c14e'; x.fillRect(T.x - 0.068, T.base - 0.012, 0.136, 0.012);
  for (const t of T.tiers) {
    paper(x, P((p) => { p.moveTo(T.x - t.w, t.y0); p.lineTo(T.x, t.y0 - t.h); p.lineTo(T.x + t.w, t.y0); p.closePath(); }), '#3f7a5a', { blur: 0.02, dy: 0.006, alpha: 0.3 });
    x.fillStyle = 'rgba(255,255,255,0.1)';
    x.beginPath(); x.moveTo(T.x, t.y0); x.lineTo(T.x, t.y0 - t.h); x.lineTo(T.x + t.w, t.y0); x.closePath(); x.fill();
    // a few needles' edges along the hem
    x.fillStyle = '#356a4d';
    for (let k = 0; k < 7; k++) { const px = T.x - t.w + (k + 0.5) * t.w * 2 / 7; x.beginPath(); x.moveTo(px - 0.02, t.y0); x.lineTo(px, t.y0 + 0.014); x.lineTo(px + 0.02, t.y0); x.fill(); }
  }
}

function paintFiresideRoom(x, L, skyName) {
  wallpaper(x, L, WALL.fireside);
  windowPane(x, L.window, skyName, WALL.fireside.curtain);
  const C = L.chimney, M = L.mantel, O = L.opening;
  // the chimney breast in brick
  paper(x, P((p) => p.rect(C.x, C.y - 0.34, C.w, C.h + 0.34)), '#b9785a', { blur: 0.02, alpha: 0.35 });
  x.strokeStyle = 'rgba(80, 40, 30, 0.25)'; x.lineWidth = 0.003;
  for (let r = 0, y = C.y - 0.34; y < C.y + C.h; r++, y += 0.035) {
    x.beginPath(); x.moveTo(C.x, y); x.lineTo(C.x + C.w, y); x.stroke();
    for (let bx = C.x + (r % 2 ? 0.035 : 0.07); bx < C.x + C.w; bx += 0.07) { x.beginPath(); x.moveTo(bx, y); x.lineTo(bx, y + 0.035); x.stroke(); }
  }
  // a wreath above the mantel
  const wx = C.x + C.w / 2, wy = M.y - 0.15;
  for (let i = 0; i < 22; i++) {
    const a = i / 22 * TAU;
    paper(x, P((p) => p.ellipse(wx + Math.cos(a) * 0.07, wy + Math.sin(a) * 0.07, 0.03, 0.016, a + 1, 0, TAU)), i % 2 ? '#3f7a5a' : '#356a4d', { blur: 0.006, alpha: 0.25 });
  }
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3; x.fillStyle = '#d23a4a'; x.beginPath(); x.arc(wx + Math.cos(a) * 0.07, wy + Math.sin(a) * 0.07, 0.01, 0, TAU); x.fill(); }
  paper(x, P((p) => { p.moveTo(wx, wy + 0.07); p.lineTo(wx - 0.04, wy + 0.1); p.lineTo(wx - 0.03, wy + 0.06); p.closePath(); p.moveTo(wx, wy + 0.07); p.lineTo(wx + 0.04, wy + 0.1); p.lineTo(wx + 0.03, wy + 0.06); p.closePath(); }), '#c2304a', { alpha: 0.25 });
  // the fire's opening, an arch, dark inside
  const arch = P((p) => { p.moveTo(O.x, O.y + O.h); p.lineTo(O.x, O.y + 0.06); p.quadraticCurveTo(O.x, O.y, O.x + 0.06, O.y); p.lineTo(O.x + O.w - 0.06, O.y); p.quadraticCurveTo(O.x + O.w, O.y, O.x + O.w, O.y + 0.06); p.lineTo(O.x + O.w, O.y + O.h); p.closePath(); });
  x.save(); x.lineWidth = 0.03; x.strokeStyle = '#8f8580'; x.stroke(arch); x.restore();
  x.fillStyle = '#2a1c1c'; x.fill(arch);
  const ig = x.createLinearGradient(0, O.y, 0, O.y + O.h);
  ig.addColorStop(0, 'rgba(0,0,0,0.4)'); ig.addColorStop(1, 'rgba(120, 50, 20, 0.5)');
  x.fillStyle = ig; x.fill(arch);
  // the hearth and the mantel shelf with its greenery
  paper(x, P((p) => p.rect(C.x - 0.03, C.y + C.h - 0.005, C.w + 0.06, 0.035)), '#a39a94', { alpha: 0.3 });
  paper(x, P((p) => p.rect(M.x, M.y, M.w, M.h)), '#7a5236', { blur: 0.015, dy: 0.008, alpha: 0.4 });
  for (let i = 0; i < 40; i++) {
    const px = M.x + 0.02 + i * (M.w - 0.04) / 39, py = M.y + 0.005 + Math.sin(i * 0.9) * 0.006;
    x.fillStyle = i % 3 ? '#3f7a5a' : '#356a4d'; x.beginPath(); x.ellipse(px, py, 0.016, 0.008, i, 0, TAU); x.fill();
    if (i % 5 === 2) { x.fillStyle = '#d23a4a'; x.beginPath(); x.arc(px, py + 0.004, 0.005, 0, TAU); x.fill(); }
  }
  // the logs
  const F = L.fire;
  for (const [dx, rot, len] of [[-0.05, 0.15, 0.15], [0.05, -0.12, 0.15], [0, 0, 0.18]]) {
    x.save(); x.translate(F.x + dx, F.y - 0.005); x.rotate(rot);
    paper(x, P((p) => p.roundRect(-len / 2, -0.016, len, 0.032, 0.016)), '#6b4630', { alpha: 0.3 });
    x.fillStyle = '#c99a6a'; x.beginPath(); x.ellipse(len / 2 - 0.006, 0, 0.007, 0.015, 0, 0, TAU); x.fill();
    x.restore();
  }
  // the rug
  paper(x, P((p) => p.ellipse(0.36, 0.93, 0.26, 0.055, 0, 0, TAU)), '#c7b07c', { alpha: 0.25 });
  x.strokeStyle = '#a3213f'; x.lineWidth = 0.005; x.setLineDash([0.012, 0.008]);
  x.beginPath(); x.ellipse(0.36, 0.93, 0.23, 0.042, 0, 0, TAU); x.stroke(); x.setLineDash([]);
}

function paintGlobeRoom(x, L, skyName) {
  const S = SKY[skyName], R = streamFor(L.seed, 'room');
  const bg = x.createLinearGradient(0, 0, 0, 1);
  bg.addColorStop(0, '#2b2133'); bg.addColorStop(1, '#45303e');
  x.fillStyle = bg; x.fillRect(0, 0, ASPECT, 1);
  // fairy lights out of focus behind
  x.save(); x.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 26; i++) {
    const bx = R() * ASPECT, by = R() * 0.75, br = 0.02 + R() * 0.05;
    const g = x.createRadialGradient(bx, by, 0, bx, by, br);
    const c = ['255, 210, 130', '255, 150, 170', '170, 210, 255'][i % 3];
    g.addColorStop(0, `rgba(${c}, ${0.25 + R() * 0.2})`); g.addColorStop(0.7, `rgba(${c}, 0.1)`); g.addColorStop(1, `rgba(${c}, 0)`);
    x.fillStyle = g; x.beginPath(); x.arc(bx, by, br, 0, TAU); x.fill();
  }
  x.restore();
  // the table
  x.fillStyle = '#7a5236'; x.fillRect(0, L.table, ASPECT, 1 - L.table);
  x.fillStyle = '#93673f'; x.fillRect(0, L.table, ASPECT, 0.012);
  const G = L.globe, B = L.base;
  x.fillStyle = 'rgba(20, 10, 20, 0.35)'; x.beginPath(); x.ellipse(G.x, B.bottom + 0.01, B.wBot * 0.62, 0.03, 0, 0, TAU); x.fill();
  // the base: a turned wooden plinth with a brass band
  paper(x, P((p) => { p.moveTo(B.x - B.wTop / 2, B.top); p.lineTo(B.x + B.wTop / 2, B.top); p.lineTo(B.x + B.wBot / 2, B.bottom); p.lineTo(B.x - B.wBot / 2, B.bottom); p.closePath(); }), '#8a5a3a', { blur: 0.02, alpha: 0.4 });
  x.fillStyle = 'rgba(255,255,255,0.1)'; x.fillRect(B.x - B.wTop / 2 + 0.03, B.top, 0.04, B.bottom - B.top);
  x.fillStyle = '#d9b45a'; x.fillRect(B.x - (B.wTop + B.wBot) / 4, B.top + (B.bottom - B.top) * 0.3, (B.wTop + B.wBot) / 2, 0.016);
  paper(x, P((p) => p.roundRect(B.x - 0.07, B.top + (B.bottom - B.top) * 0.5, 0.14, 0.045, 0.01)), '#e6c77a', { alpha: 0.25 });
  x.fillStyle = '#8a5a3a'; x.font = '600 0.022px "DM Sans", sans-serif'; x.textAlign = 'center';
  x.fillText('♪', B.x, B.top + (B.bottom - B.top) * 0.5 + 0.032); x.textAlign = 'left';
  // inside the glass
  x.save();
  x.beginPath(); x.arc(G.x, G.y, G.r, 0, TAU); x.clip();
  const sky = x.createLinearGradient(0, G.y - G.r, 0, G.y + G.r);
  S.stops.forEach((c, i) => sky.addColorStop(i / 2 * 0.8, c));
  x.fillStyle = sky; x.fillRect(G.x - G.r, G.y - G.r, G.r * 2, G.r * 2);
  x.fillStyle = '#fff3d6';
  for (let i = 0; i < 20; i++) { x.globalAlpha = 0.4 + R() * 0.6; x.beginPath(); x.arc(G.x + (R() - 0.5) * G.r * 1.6, G.y - G.r * (0.2 + R() * 0.7), 0.002, 0, TAU); x.fill(); }
  x.globalAlpha = 1;
  x.fillStyle = S.moon; x.beginPath(); x.arc(G.x + G.r * 0.45, G.y - G.r * 0.5, 0.03, 0, TAU); x.fill();
  paper(x, P((p) => p.ellipse(G.x, L.mound + 0.06, G.r * 1.1, 0.1, 0, 0, TAU)), S.far, { alpha: 0.2 });
  for (const t of L.firs) fir(x, t, S.fir);
  for (const h of L.houses) paintHouse(x, h, S);
  paper(x, P((p) => p.ellipse(G.x, L.mound + 0.1, G.r * 1.2, 0.09, 0, 0, TAU)), '#f7f6fd', { alpha: 0.2 });
  x.restore();
}

export function paintRoom(x, L, skyName) {
  if (L.scene === 'tree') paintTreeRoom(x, L, skyName);
  else if (L.scene === 'fireside') paintFiresideRoom(x, L, skyName);
  else paintGlobeRoom(x, L, skyName);
}

// ---------- what moves ----------
export function createFx(L) {
  const R = streamFor(L.seed, 'fx');
  const fx = {
    L, R,
    swing: (L.baubles || []).map(() => ({ a: 0, v: 0, glow: 0 })),
    hop: (L.presents || []).map(() => ({ y: 0, v: 0 })),
    stock: (L.stockings || []).map(() => ({ a: 0, v: 0 })),
    twinkle: -1, flare: 0, sparks: [], cat: 0, zs: [], zClock: 1,
    gflakes: [], music: -1, notes: [], sleigh: -1, stars: [],
  };
  if (L.globe) {
    // the snow starts settled on the ground in the globe, waiting for a shake
    for (let i = 0; i < 160; i++) {
      const gx = (R() * 2 - 1) * 0.85, z = 0.4 + R() * 0.6;
      fx.gflakes.push({ x: gx, y: globeFloor(gx, z), vx: 0, vy: 0, z, rest: true });
    }
  }
  return fx;
}

export function shake(fx, dx, dy) {
  if (!fx.L.globe) return;
  for (const f of fx.gflakes) {
    f.vx += dx * (2 + fx.R() * 4) + (fx.R() - 0.5) * 0.8;
    f.vy += dy * (2 + fx.R() * 4) - fx.R() * 1.2;
    f.rest = false;
  }
}

// A tap on something in the scene (hit from sim's hitAt); x, y in card units.
export function poke(fx, hit, x, y) {
  const R = fx.R;
  switch (hit.kind) {
    case 'bauble': { const s = fx.swing[hit.i]; s.v += (x < fx.L.baubles[hit.i].x ? 1 : -1) * 3; s.glow = 1; break; }
    case 'star': fx.twinkle = 0; break;
    case 'tree': for (const s of fx.swing) s.v += (R() - 0.5) * 2; break;
    case 'present': fx.hop[hit.i].v = -0.55; break;
    case 'stocking': fx.stock[hit.i].v += (R() < 0.5 ? -1 : 1) * 2.4; break;
    case 'fire':
      fx.flare = 1;
      for (let i = 0; i < 30; i++) fx.sparks.push({ x: fx.L.fire.x + (R() - 0.5) * 0.2, y: fx.L.fire.y - 0.04, vx: (R() - 0.5) * 0.12, vy: -0.15 - R() * 0.25, life: 0.8 + R() * 0.9 });
      break;
    case 'cat': fx.cat = 3.2; fx.zs.length = 0; break;
    case 'globe': shake(fx, (R() - 0.5) * 0.6, -0.5); break;
    // a house in the globe is inside the glass: lighting it nudges the snow
    case 'house': if (fx.L.globe) shake(fx, (R() - 0.5) * 0.2, -0.15); break;
    case 'base': fx.music = 0; break;
    case 'moon': if (fx.sleigh < 0) fx.sleigh = 0; break;
    case 'sky': fx.stars.push({ x, y, vx: (x < ASPECT / 2 ? 1 : -1) * 0.35, vy: 0.12, life: 0.9 }); break;
    default: break;
  }
}

// The scene's own show, for the start of the video: each scene does its best trick.
export function showoff(fx) {
  const L = fx.L;
  if (L.scene === 'tree') { fx.twinkle = 0; fx.swing.forEach((s, i) => { s.v += (i % 2 ? 1.5 : -1.5); }); }
  else if (L.scene === 'fireside') poke(fx, { kind: 'fire' }, 0, 0);
  else if (L.scene === 'globe') shake(fx, 0.4, -0.9);
  else fx.sleigh = 0;
}

export function stepFx(fx, dt) {
  const L = fx.L, R = fx.R;
  for (const s of fx.swing) { s.v += (-30 * s.a - 1.6 * s.v) * dt; s.a += s.v * dt; s.glow = Math.max(0, s.glow - dt * 0.8); }
  for (const h of fx.hop) { if (h.y < 0 || h.v) { h.v += 3.2 * dt; h.y += h.v * dt; if (h.y >= 0) { h.y = 0; h.v = Math.abs(h.v) > 0.1 ? -Math.abs(h.v) * 0.35 : 0; } } }
  for (const s of fx.stock) { s.v += (-14 * s.a - 1.2 * s.v) * dt; s.a += s.v * dt; }
  if (fx.twinkle >= 0) { fx.twinkle += dt; if (fx.twinkle > 1.6) fx.twinkle = -1; }
  fx.flare = Math.max(0, fx.flare - dt * 0.45);
  if (L.fire && R() < dt * (2 + fx.flare * 20)) fx.sparks.push({ x: L.fire.x + (R() - 0.5) * 0.15, y: L.fire.y - 0.05, vx: (R() - 0.5) * 0.06, vy: -0.1 - R() * 0.12, life: 0.6 + R() * 0.6 });
  for (let i = fx.sparks.length - 1; i >= 0; i--) {
    const s = fx.sparks[i];
    s.life -= dt; s.x += (s.vx + Math.sin(s.life * 9 + i) * 0.03) * dt; s.y += s.vy * dt; s.vy *= 1 - dt * 0.3;
    if (s.life <= 0) fx.sparks.splice(i, 1);
  }
  if (L.cat) {
    fx.cat = Math.max(0, fx.cat - dt);
    fx.zClock -= dt;
    if (fx.cat <= 0 && fx.zClock <= 0) { fx.zClock = 1.6; fx.zs.push({ x: L.cat.x + 0.08, y: L.cat.y - 0.1, life: 0 }); }
    for (let i = fx.zs.length - 1; i >= 0; i--) { const z = fx.zs[i]; z.life += dt; z.x += 0.02 * dt; z.y -= 0.04 * dt; if (z.life > 2.4) fx.zs.splice(i, 1); }
  }
  if (L.globe) {
    // in globe units (the radius is 1): drag in the water, a slow fall, a round wall
    for (const f of fx.gflakes) {
      if (f.rest) continue;
      f.vx *= 1 - dt * 1.4; f.vy *= 1 - dt * 1.4;
      f.vy += 0.3 * (0.5 + f.z) * dt;
      f.x += f.vx * dt; f.y += f.vy * dt;
      const d = Math.hypot(f.x, f.y);
      if (d > 0.94) { f.x *= 0.94 / d; f.y *= 0.94 / d; const n = (f.vx * f.x + f.vy * f.y) / 0.94; f.vx -= 1.6 * n * f.x / 0.94; f.vy -= 1.6 * n * f.y / 0.94; }
      // settling on the snowy ground inside
      const floor = globeFloor(f.x, f.z);
      if (f.y > floor - 0.04 && Math.abs(f.vx) + Math.abs(f.vy) < 0.4) { f.y = floor; f.rest = true; f.vx = f.vy = 0; }
      if (f.y > floor + 0.1) f.y = floor + 0.1;
    }
  }
  if (fx.music >= 0) {
    fx.music += dt;
    if (R() < dt * 4 && fx.music < 2.6) fx.notes.push({ x: L.base.x + (R() - 0.5) * 0.2, y: L.base.top + 0.02, life: 0, ch: R() < 0.5 ? '♪' : '♫' });
    if (fx.music > 3) fx.music = -1;
  }
  for (let i = fx.notes.length - 1; i >= 0; i--) { const n = fx.notes[i]; n.life += dt; n.y -= 0.08 * dt; n.x += Math.sin(n.life * 3 + i) * 0.03 * dt; if (n.life > 2) fx.notes.splice(i, 1); }
  if (fx.sleigh >= 0) { fx.sleigh += dt; if (fx.sleigh > SLEIGH_TIME) fx.sleigh = -1; }
  for (let i = fx.stars.length - 1; i >= 0; i--) { const s = fx.stars[i]; s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt; if (s.life <= 0) fx.stars.splice(i, 1); }
}

// ---------- drawing what moves ----------
function flame(x, cx, base, w, h, col) {
  x.fillStyle = col;
  x.beginPath();
  x.moveTo(cx - w / 2, base);
  x.bezierCurveTo(cx - w / 2, base - h * 0.5, cx - w * 0.1, base - h * 0.7, cx, base - h);
  x.bezierCurveTo(cx + w * 0.1, base - h * 0.7, cx + w / 2, base - h * 0.5, cx + w / 2, base);
  x.closePath(); x.fill();
}

function drawStocking(x, s, a) {
  x.save(); x.translate(s.x, s.y); x.rotate(a);
  x.fillStyle = '#7a5236'; x.fillRect(-0.004, -0.01, 0.008, 0.015);
  const L = s.len;
  paper(x, P((p) => { p.moveTo(-0.03, 0.02); p.lineTo(0.03, 0.02); p.lineTo(0.03, L * 0.72); p.quadraticCurveTo(0.075, L * 0.74, 0.075, L * 0.88); p.quadraticCurveTo(0.07, L, 0.035, L); p.lineTo(-0.005, L); p.quadraticCurveTo(-0.03, L, -0.03, L * 0.86); p.closePath(); }), s.col, { alpha: 0.3 });
  x.fillStyle = 'rgba(255,255,255,0.25)';
  for (let k = 0; k < 3; k++) x.fillRect(-0.03, L * (0.3 + k * 0.14), 0.06, 0.008);
  paper(x, P((p) => p.roundRect(-0.038, 0, 0.076, 0.035, 0.01)), s.cuff, { alpha: 0.25 });
  x.restore();
}

function drawCat(x, c, wake, t) {
  const up = Math.min(1, wake * 2, (3.2 - wake) * 2) * (wake > 0 ? 1 : 0);
  const breath = 1 + Math.sin(t * 1.6) * 0.04 * (1 - up);
  const shadow = { blur: 0.012, alpha: 0.3 };
  x.save(); x.translate(c.x, c.y);
  // tail round the front
  x.strokeStyle = c.col; x.lineWidth = 0.022; x.lineCap = 'round';
  x.beginPath(); x.moveTo(-0.09, -0.02); x.quadraticCurveTo(-0.11, 0.015, -0.02, 0.012); x.quadraticCurveTo(0.05, 0.01, 0.06 + Math.sin(t * 1.3) * 0.01 * up, -0.005); x.stroke();
  paper(x, P((p) => p.ellipse(0, -0.045, 0.1, 0.05 * breath, 0, 0, TAU)), c.col, shadow);
  x.fillStyle = 'rgba(255,255,255,0.18)'; x.beginPath(); x.ellipse(-0.01, -0.07, 0.06, 0.018, 0, 0, TAU); x.fill();
  // the head: down on its paws asleep, up and looking when woken
  const hx = 0.085, hy = -0.045 - up * 0.045;
  for (const ex of [-0.022, 0.02]) {
    const tw = up && ex > 0 ? Math.sin(t * 20) * 0.004 : 0;
    paper(x, P((p) => { p.moveTo(hx + ex - 0.014, hy - 0.02); p.lineTo(hx + ex + tw, hy - 0.058); p.lineTo(hx + ex + 0.016, hy - 0.022); p.closePath(); }), c.col, shadow);
  }
  paper(x, P((p) => p.ellipse(hx, hy, 0.042, 0.035, 0, 0, TAU)), c.col, shadow);
  x.fillStyle = '#f2a0b0'; x.beginPath(); x.moveTo(hx - 0.006, hy + 0.006); x.lineTo(hx + 0.006, hy + 0.006); x.lineTo(hx, hy + 0.013); x.fill();
  x.strokeStyle = '#2d2a44'; x.lineWidth = 0.004;
  if (up > 0.5) {
    x.fillStyle = '#2d2a44';
    for (const ex of [-0.016, 0.016]) { x.beginPath(); x.ellipse(hx + ex, hy - 0.006, 0.006, 0.009, 0, 0, TAU); x.fill(); }
  } else {
    for (const ex of [-0.016, 0.016]) { x.beginPath(); x.arc(hx + ex, hy - 0.008, 0.007, 0.2, Math.PI - 0.2); x.stroke(); }
  }
  // whiskers
  x.lineWidth = 0.0018; x.strokeStyle = 'rgba(45, 42, 68, 0.6)';
  for (const s of [-1, 1]) for (const k of [-0.004, 0.004]) { x.beginPath(); x.moveTo(hx + s * 0.012, hy + 0.01); x.lineTo(hx + s * 0.05, hy + 0.006 + k * 2); x.stroke(); }
  x.restore();
}

function drawSleigh(x, t) {
  const u = t / SLEIGH_TIME, sx = -0.3 + u * (ASPECT + 0.6), sy = 0.26 - Math.sin(u * Math.PI) * 0.14;
  const ink = 'rgba(30, 24, 50, 0.92)';
  x.save(); x.translate(sx, sy); x.rotate(-0.12 + u * 0.2); x.scale(1.4, 1.4);
  // a moonlit edge, so the silhouette reads on the darkest sky too
  x.shadowColor = 'rgba(255, 240, 200, 0.85)'; x.shadowBlur = 0.008 * (x.getTransform().d || 1);
  x.fillStyle = ink; x.strokeStyle = ink; x.lineWidth = 0.004;
  // three reindeer ahead, legs galloping
  for (let k = 0; k < 3; k++) {
    const dx = 0.08 + k * 0.07, gal = Math.sin(t * 14 + k) * 0.01;
    x.beginPath(); x.ellipse(dx, 0, 0.022, 0.009, 0, 0, TAU); x.fill();
    x.beginPath(); x.moveTo(dx + 0.016, -0.004); x.lineTo(dx + 0.028, -0.02); x.stroke();
    x.beginPath(); x.ellipse(dx + 0.032, -0.022, 0.008, 0.005, 0.3, 0, TAU); x.fill();
    x.beginPath(); x.moveTo(dx + 0.028, -0.026); x.lineTo(dx + 0.024, -0.038); x.moveTo(dx + 0.033, -0.026); x.lineTo(dx + 0.036, -0.038); x.stroke();
    x.beginPath(); x.moveTo(dx - 0.014, 0.006); x.lineTo(dx - 0.02 - gal, 0.02); x.moveTo(dx + 0.014, 0.006); x.lineTo(dx + 0.02 + gal, 0.02); x.stroke();
    if (k === 2) { x.fillStyle = '#ff5a5a'; x.beginPath(); x.arc(dx + 0.04, -0.021, 0.004, 0, TAU); x.fill(); x.fillStyle = ink; }
  }
  x.beginPath(); x.moveTo(0.02, -0.004); x.lineTo(0.08, -0.002); x.stroke();
  // the sleigh with Santa in it
  x.beginPath(); x.moveTo(-0.06, 0); x.lineTo(0.03, 0); x.quadraticCurveTo(0.04, -0.03, 0.02, -0.03); x.lineTo(-0.05, -0.03); x.closePath(); x.fill();
  x.beginPath(); x.moveTo(-0.07, 0.012); x.lineTo(0.04, 0.012); x.quadraticCurveTo(0.055, 0.012, 0.05, 0.0); x.stroke();
  x.beginPath(); x.arc(-0.02, -0.042, 0.016, 0, TAU); x.fill();
  x.beginPath(); x.moveTo(-0.03, -0.055); x.lineTo(-0.012, -0.07); x.lineTo(-0.008, -0.054); x.fill();
  x.beginPath(); x.ellipse(-0.045, -0.042, 0.016, 0.013, 0, 0, TAU); x.fill();
  x.restore();
  // a trail of sparkle behind
  x.fillStyle = '#fff3d6';
  for (let k = 1; k < 12; k++) {
    const uu = Math.max(0, u - k * 0.015), px = -0.3 + uu * (ASPECT + 0.6) - 0.06, py = 0.26 - Math.sin(uu * Math.PI) * 0.14 + 0.01;
    x.globalAlpha = (1 - k / 12) * 0.8;
    x.beginPath(); x.arc(px + Math.sin(k * 7) * 0.006, py + Math.cos(k * 5) * 0.006, 0.0025, 0, TAU); x.fill();
  }
  x.globalAlpha = 1;
}

/* Everything that moves, over the painted scene. `lit` is the eased light of each lamp;
   `flakes` the falling snow (card units), shown through a window when indoors. */
export function drawFx(x, fx, { lit, flakes, time, Hpx, glow }) {
  const L = fx.L;
  if (L.window) {
    const w = L.window;
    x.save(); x.beginPath(); x.rect(w.x + 0.004, w.y + 0.004, w.w - 0.008, w.h - 0.008); x.clip();
    x.fillStyle = '#fff';
    for (const f of flakes) { x.globalAlpha = 0.4 + 0.6 * f.z; x.beginPath(); x.arc(w.x + (f.x / ASPECT) * w.w, w.y + f.y * w.h, 0.0015 + 0.002 * f.z, 0, TAU); x.fill(); }
    x.restore(); x.globalAlpha = 1;
  }
  if (L.scene === 'tree') {
    const T = L.tree, on = lit[0] || 0;
    // fairy lights, twinkling; a wave runs down them when the star is tapped
    L.bulbs.forEach((b, i) => {
      const wave = fx.twinkle >= 0 ? Math.max(0, 1 - Math.abs(fx.twinkle * 1.2 - (1 - b.y + 0.1)) * 6) : 0;
      const a = on * (0.55 + 0.45 * Math.sin(time * 2.2 + i * 1.7)) + wave;
      x.fillStyle = '#2d4a3a'; x.beginPath(); x.arc(b.x, b.y, 0.007, 0, TAU); x.fill();
      x.globalAlpha = Math.min(1, 0.25 + a); x.fillStyle = BULB[b.c]; x.beginPath(); x.arc(b.x, b.y, 0.0065, 0, TAU); x.fill();
      if (a > 0.05 && glow) { x.globalCompositeOperation = 'lighter'; x.globalAlpha = Math.min(1, a) * 0.6; x.drawImage(glow, b.x - 0.03, b.y - 0.03, 0.06, 0.06); x.globalCompositeOperation = 'source-over'; }
      x.globalAlpha = 1;
    });
    // the baubles, each on its thread
    L.baubles.forEach((b, i) => {
      const s = fx.swing[i], hx = b.x, hy = b.y - b.r - 0.014;
      const bx = hx + Math.sin(s.a) * (b.r + 0.014), by = hy + Math.cos(s.a) * (b.r + 0.014);
      x.strokeStyle = 'rgba(240, 220, 160, 0.8)'; x.lineWidth = 0.0025;
      x.beginPath(); x.moveTo(hx, hy); x.lineTo(bx - Math.sin(s.a) * b.r, by - Math.cos(s.a) * b.r); x.stroke();
      paper(x, P((p) => p.arc(bx, by, b.r, 0, TAU)), b.col, { blur: 0.008, dy: 0.003, alpha: 0.3 });
      x.fillStyle = 'rgba(255,255,255,0.55)'; x.beginPath(); x.arc(bx - b.r * 0.35, by - b.r * 0.35, b.r * 0.28, 0, TAU); x.fill();
      x.fillStyle = '#d9b45a'; x.fillRect(bx - b.r * 0.3 - Math.sin(s.a) * b.r, by - b.r - 0.004 - (Math.cos(s.a) - 1) * b.r, b.r * 0.6, 0.007);
      if (s.glow > 0 && glow) { x.globalCompositeOperation = 'lighter'; x.globalAlpha = s.glow * 0.8; x.drawImage(glow, bx - 0.06, by - 0.06, 0.12, 0.12); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; }
    });
    // the star on top: lit, it shines
    const st = T.star;
    if (on > 0 && glow) { x.globalCompositeOperation = 'lighter'; x.globalAlpha = on * (0.7 + 0.2 * Math.sin(time * 3)); x.drawImage(glow, st.x - 0.14, st.y - 0.14, 0.28, 0.28); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; }
    paper(x, starPath(st.x, st.y, st.r), on > 0.5 ? '#ffd95e' : '#c9a74a', { blur: 0.02, alpha: 0.3 });
    // presents under the tree, hopping when tapped
    for (const [i, p] of L.presents.entries()) {
      const hop = fx.hop[i].y, sq = 1 + Math.min(0, -hop) * 0;
      x.save(); x.translate(p.x, p.y + hop); x.scale(sq, 1);
      paper(x, P((q) => q.rect(-p.w / 2, -p.h, p.w, p.h)), p.col, { blur: 0.01, alpha: 0.3 });
      x.fillStyle = 'rgba(255,255,255,0.15)'; x.fillRect(-p.w / 2, -p.h, p.w * 0.25, p.h);
      x.fillStyle = p.rib; x.fillRect(-p.w * 0.08, -p.h, p.w * 0.16, p.h); x.fillRect(-p.w / 2, -p.h * 0.6, p.w, p.h * 0.14);
      paper(x, P((q) => { q.ellipse(-0.014, -p.h - 0.008, 0.016, 0.008, -0.4, 0, TAU); q.ellipse(0.014, -p.h - 0.008, 0.016, 0.008, 0.4, 0, TAU); }), p.rib, { alpha: 0.25 });
      x.restore();
    }
  } else if (L.scene === 'fireside') {
    const F = L.fire, O = L.opening, big = 1 + fx.flare * 0.9;
    // the fire, tongues of flame in three colours, kept inside its arch
    x.save(); x.beginPath(); x.rect(O.x, O.y, O.w, O.h); x.clip();
    const n = 7;
    for (const [col, sc] of [['#e2552f', 1], ['#f6a23c', 0.75], ['#ffe08a', 0.48]]) {
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1) - 0.5, cx = F.x + u * F.w * 0.8 * sc;
        const h = (0.08 + 0.035 * Math.sin(time * 7 + i * 1.7) + 0.02 * Math.sin(time * 13 + i * 2.3)) * (1 - Math.abs(u) * 0.9) * sc * big + 0.02;
        flame(x, cx, F.y, 0.06 * sc, h, col);
      }
    }
    x.restore();
    // its warmth over the room, breathing with the flames
    if (glow) {
      x.globalCompositeOperation = 'lighter';
      x.globalAlpha = 0.35 + 0.06 * Math.sin(time * 9) + fx.flare * 0.3;
      x.drawImage(glow, F.x - 0.6, F.y - 0.45, 1.2, 0.7);
      x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
    }
    for (const s of fx.sparks) { x.globalAlpha = Math.min(1, s.life * 1.5); x.fillStyle = s.life > 0.5 ? '#ffe08a' : '#f08a3c'; x.beginPath(); x.arc(s.x, s.y, 0.0035, 0, TAU); x.fill(); }
    x.globalAlpha = 1;
    // candles on the mantel
    for (const c of L.candles) {
      const top = L.mantel.y - c.h;
      paper(x, P((p) => p.rect(c.x - 0.012, top, 0.024, c.h)), '#fbf3e6', { alpha: 0.3 });
      flame(x, c.x + Math.sin(time * 5 + c.x * 9) * 0.002, top - 0.002, 0.014, 0.028 + Math.sin(time * 11 + c.x) * 0.004, '#ffcf6a');
      if (glow) { x.globalCompositeOperation = 'lighter'; x.globalAlpha = 0.5; x.drawImage(glow, c.x - 0.06, top - 0.075, 0.12, 0.12); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; }
    }
    L.stockings.forEach((s, i) => drawStocking(x, s, fx.stock[i].a));
    drawCat(x, L.cat, fx.cat, time);
    x.fillStyle = '#fbf3e6'; x.font = '600 0.035px "DM Sans", sans-serif';
    for (const z of fx.zs) { x.globalAlpha = Math.sin(Math.PI * z.life / 2.4) * 0.8; x.fillText('z', z.x, z.y); }
    x.globalAlpha = 1;
  } else if (L.scene === 'globe') {
    const G = L.globe;
    x.save(); x.beginPath(); x.arc(G.x, G.y, G.r, 0, TAU); x.clip();
    drawWindows(x, L.houses, lit, Hpx, glow);
    x.fillStyle = '#fff';
    for (const f of fx.gflakes) { x.globalAlpha = 0.5 + 0.5 * f.z; x.beginPath(); x.arc(G.x + f.x * G.r, G.y + f.y * G.r, 0.0022 + 0.0025 * f.z, 0, TAU); x.fill(); }
    x.globalAlpha = 1;
    x.restore();
    // the glass: a rim and two highlights
    x.strokeStyle = 'rgba(255,255,255,0.35)'; x.lineWidth = 0.006; x.beginPath(); x.arc(G.x, G.y, G.r, 0, TAU); x.stroke();
    x.strokeStyle = 'rgba(255,255,255,0.45)'; x.lineWidth = 0.016; x.lineCap = 'round';
    x.beginPath(); x.arc(G.x, G.y, G.r * 0.86, Math.PI * 1.1, Math.PI * 1.35); x.stroke();
    x.lineWidth = 0.008; x.beginPath(); x.arc(G.x, G.y, G.r * 0.86, Math.PI * 1.42, Math.PI * 1.48); x.stroke();
    x.fillStyle = '#fff3d6'; x.font = '600 0.04px "DM Sans", sans-serif';
    for (const n of fx.notes) { x.globalAlpha = Math.sin(Math.PI * n.life / 2); x.fillText(n.ch, n.x, n.y); }
    x.globalAlpha = 1;
  }
  // outdoors: shooting stars and the sleigh
  x.lineCap = 'round';
  for (const s of fx.stars) {
    const a = Math.min(1, s.life / 0.5), g = x.createLinearGradient(s.x, s.y, s.x - s.vx * 0.18, s.y - s.vy * 0.18);
    g.addColorStop(0, `rgba(255, 243, 214, ${a})`); g.addColorStop(1, 'rgba(255, 243, 214, 0)');
    x.strokeStyle = g; x.lineWidth = 0.003;
    x.beginPath(); x.moveTo(s.x, s.y); x.lineTo(s.x - s.vx * 0.18, s.y - s.vy * 0.18); x.stroke();
  }
  if (fx.sleigh >= 0) drawSleigh(x, fx.sleigh);
}
