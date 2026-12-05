/* Christmas Card: everything drawn, in code, in cut paper (no image files).

   createRenderer(getCard) draws a card at any size: the front (its painted scene, the
   lamplit windows, chimney smoke, the stickers and the falling snow) and the inside (the
   message, in the card's font and ink). The page draws it live; the video and the GIF
   draw the same frames off screen, so what is sent is what was made.

   Everything is in card units (1 high, ASPECT wide) and scaled by the canvas height. */

import { ASPECT, STICKERS, INDOOR, hillY } from './sim.js';
import { paintRoom, createFx, stepFx, drawFx, poke, shake, showoff } from './rooms.js';
import { streamFor } from '../lib/rng.js';
import { MORE } from './stickers.js';

// ---------- constants ----------
const TAU = Math.PI * 2;
export const WALLS = ['#f5c8a8', '#f2b6c8', '#cdbbef', '#b9e0c6', '#f6dc96', '#bcd5f2'];
const GLASS_DARK = '#4b4774';
const GLASS_LIT = '#ffd98a';
const SNOW = '#f7f6fd';
export const SKY = {
  dusk:     { stops: ['#3d3f7a', '#7d69a8', '#d6a3c0'], far: '#cfd0ec', fir: '#5f7f93', roof: '#6f5f93', dim: 'rgba(61, 63, 122, 0.22)', moon: '#fff3d6', stars: 30, label: 'Dusk', swatch: '#7d69a8' },
  midnight: { stops: ['#10163a', '#212a63', '#3d4787'], far: '#a9b0d8', fir: '#3e5672', roof: '#4b4477', dim: 'rgba(16, 22, 58, 0.35)', moon: '#fff8e4', stars: 70, label: 'Midnight', swatch: '#212a63' },
  dawn:     { stops: ['#9cb6de', '#efd3cf', '#f9c79e'], far: '#e4e6f4', fir: '#7d9aa6', roof: '#8a7aa6', dim: 'rgba(120, 110, 160, 0.08)', moon: '#fffaf0', stars: 0, label: 'Dawn', swatch: '#efd3cf' },
  aurora:   { stops: ['#0b1a2e', '#163a4e', '#2b5b68'], far: '#b9d4d8', fir: '#355a64', roof: '#3f4f72', dim: 'rgba(11, 26, 46, 0.3)', moon: '#f0fff6', stars: 50, label: 'Northern lights', swatch: '#2b8f78' },
};
export const INK = { berry: '#a3213f', holly: '#2f6b4a', night: '#28336e', gold: '#a8741a' };
export const FONT = { hand: 'Caveat', story: 'Fraunces', plain: 'DM Sans' };
const FALLBACK = { hand: '"Segoe Print", "Bradley Hand", Georgia, serif', story: 'Georgia, serif', plain: 'system-ui, sans-serif' };
const FONT_SIZE = { hand: 0.085, story: 0.06, plain: 0.056 };
const FONT_WEIGHT = { hand: 600, story: 500, plain: 500 };

const canvasOf = (w, h) => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
};

// A cut-paper fill: the shape, with a soft shadow under it as if it stood off the page.
export function paper(x, path, fill, { blur = 0.006, dy = 0.002, alpha = 0.25 } = {}) {
  x.save();
  const k = x.getTransform().d || 1;
  x.shadowColor = `rgba(40, 30, 70, ${alpha})`;
  x.shadowBlur = blur * k;
  x.shadowOffsetY = dy * k;
  x.fillStyle = fill;
  x.fill(path);
  x.restore();
}

// The moon less a bite out of it: the moon's outer arc, back along the bite's inner arc.
function crescent(mx, my, r1, bx, by, r2) {
  const dx = bx - mx, dy = by - my, d = Math.hypot(dx, dy);
  const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, r1 * r1 - a * a));
  const px = mx + a * dx / d, py = my + a * dy / d;
  const p1 = [px + h * dy / d, py - h * dx / d], p2 = [px - h * dy / d, py + h * dx / d];
  const ang = (cx, cy, p) => Math.atan2(p[1] - cy, p[0] - cx);
  const p = new Path2D();
  // the moon's arc that stays outside the bite goes away from it, the bite's arc toward the moon
  const m1 = ang(mx, my, p1), m2 = ang(mx, my, p2), away = Math.atan2(-dy, -dx);
  const inArc = (from, to, ccw, t) => { const norm = (v) => ((v % TAU) + TAU) % TAU; return ccw ? norm(from - t) <= norm(from - to) : norm(t - from) <= norm(to - from); };
  const ccwM = !inArc(m1, m2, false, away);
  p.arc(mx, my, r1, m1, m2, ccwM);
  const b2 = ang(bx, by, p2), b1 = ang(bx, by, p1), toward = Math.atan2(-dy, -dx);
  p.arc(bx, by, r2, b2, b1, !inArc(b2, b1, false, toward));
  p.closePath();
  return p;
}

function hillPath(fn) {
  const p = new Path2D();
  p.moveTo(-0.02, 1.02);
  for (let px = -0.02; px <= ASPECT + 0.02; px += 0.01) p.lineTo(px, fn(px));
  p.lineTo(ASPECT + 0.02, 1.02);
  p.closePath();
  return p;
}

function firPath(tx, ty, th) {
  const tw = th * 0.45, p = new Path2D();
  for (let j = 0; j < 3; j++) {
    const y0 = ty - th * (j * 0.3), w = tw * (1 - j * 0.25);
    p.moveTo(tx - w, y0); p.lineTo(tx, y0 - th * 0.45); p.lineTo(tx + w, y0); p.closePath();
  }
  return p;
}
export function fir(x, t, col) {
  paper(x, firPath(t.x, t.base, t.h), col, { blur: 0.004, dy: 0.0015, alpha: 0.2 });
  x.fillStyle = SNOW;
  const tw = t.h * 0.45;
  for (let j = 0; j < 3; j++) {
    const y0 = t.base - t.h * (j * 0.3) - t.h * 0.45, w = tw * (1 - j * 0.25) * 0.3;
    x.beginPath(); x.moveTo(t.x - w, y0 + t.h * 0.14); x.lineTo(t.x, y0); x.lineTo(t.x + w, y0 + t.h * 0.14); x.closePath(); x.fill();
  }
}

// ---------- the painted scene (cached per card look and size) ----------
// One house: its chimney, walls, roof and snow cap, and its door (the windows are live).
export function paintHouse(x, h, S) {
  const { x: hx, w, top, roof } = h, ground = top + h.h;
  const chim = new Path2D(); chim.rect(h.chim.x, top - roof * 0.85, h.chim.w, roof * 0.6);
  paper(x, chim, '#9c7d9a', { blur: 0.006, alpha: 0.2 });
  const body = new Path2D(); body.rect(hx, top, w, h.h + 0.05);
  paper(x, body, WALLS[h.wall], { blur: 0.012, alpha: 0.3 });
  x.fillStyle = S.dim; x.fill(body);
  const rf = new Path2D();
  rf.moveTo(hx - w * 0.08, top + 0.002); rf.lineTo(hx + w / 2, top - roof); rf.lineTo(hx + w * 1.08, top + 0.002); rf.closePath();
  paper(x, rf, S.roof, { blur: 0.01, alpha: 0.3 });
  // snow on the roof, a soft cap that drips over the eaves
  const cap = new Path2D(), ct = roof * 0.22;
  cap.moveTo(hx - w * 0.1, top + 0.004);
  cap.lineTo(hx + w / 2, top - roof - ct * 0.3);
  cap.lineTo(hx + w * 1.1, top + 0.004);
  let k = 0;
  for (let px = hx + w * 1.1; px > hx - w * 0.1 + 1e-6; px -= w * 0.15) cap.quadraticCurveTo(px - w * 0.075, top + 0.004 + ct * h.caps[k++ % h.caps.length], px - w * 0.15, top + 0.004);
  cap.closePath();
  paper(x, cap, SNOW, { blur: 0.006, alpha: 0.2 });
  x.fillStyle = SNOW;
  x.fillRect(h.chim.x - 0.002, top - roof * 0.85 - ct * 0.4, h.chim.w + 0.004, ct * 0.5);
  x.fillStyle = '#7a5f7e';
  x.fillRect(h.door.x, ground - h.door.h + 0.02, h.door.w, h.door.h);
  x.fillStyle = '#e8c26a';
  x.beginPath(); x.arc(h.door.x + h.door.w * 0.78, ground - h.door.h * 0.45 + 0.02, 0.004, 0, TAU); x.fill();
}


function paintScene(L, skyName, Hpx) {
  const S = SKY[skyName];
  const c = canvasOf(Hpx * ASPECT, Hpx), x = c.getContext('2d');
  x.setTransform(Hpx, 0, 0, Hpx, 0, 0);
  if (INDOOR.includes(L.scene)) { paintRoom(x, L, skyName); return c; }
  const R = streamFor(L.seed, 'paint');
  const sky = x.createLinearGradient(0, 0, 0, 0.78);
  S.stops.forEach((col, i) => sky.addColorStop([0, 0.6, 1][i], col));
  x.fillStyle = sky;
  x.fillRect(0, 0, ASPECT, 1);
  // the northern lights: soft green and violet curtains, blurred so they have no edges
  if (skyName === 'aurora') {
    x.save();
    x.globalCompositeOperation = 'lighter';
    x.filter = `blur(${Math.max(1, 0.018 * Hpx)}px)`;
    for (let band = 0; band < 3; band++) {
      const y0 = 0.12 + band * 0.07, col = band === 1 ? '120, 90, 200' : '70, 220, 150';
      const wave = (px) => y0 + 0.05 * Math.sin(px * 3 + band * 2) + 0.02 * Math.sin(px * 9 + band);
      for (let px = -0.05; px < ASPECT + 0.05; px += 0.1) {
        const y = wave(px + 0.05), a = 0.08 + 0.1 * Math.sin(px * 5 + band * 3) ** 2;
        const g = x.createLinearGradient(0, y - 0.16, 0, y + 0.02);
        g.addColorStop(0, `rgba(${col}, 0)`); g.addColorStop(0.85, `rgba(${col}, ${a})`); g.addColorStop(1, `rgba(${col}, 0)`);
        x.fillStyle = g;
        x.beginPath();
        x.moveTo(px, wave(px) - 0.16); x.lineTo(px + 0.1, wave(px + 0.1) - 0.16);
        x.lineTo(px + 0.1, wave(px + 0.1) + 0.02); x.lineTo(px, wave(px) + 0.02); x.closePath();
        x.fill();
      }
    }
    x.restore();
  }
  // stars
  x.fillStyle = '#fff3d6';
  for (let i = 0; i < S.stars; i++) {
    x.globalAlpha = 0.35 + R() * 0.65;
    x.beginPath(); x.arc(R() * ASPECT, R() * 0.45, 0.001 + R() * 0.002, 0, TAU); x.fill();
  }
  x.globalAlpha = 1;
  // a paper moon: a full circle with a bite cut from it (the bite is the sky again)
  const { x: mx, y: my } = L.moon, mr = 0.08;
  // the crescent is one shape (the moon less the bite), so its glow follows the crescent
  const moon = crescent(mx, my, mr, mx + mr * 0.45, my - mr * 0.2, mr * 0.85);
  x.save(); x.shadowColor = 'rgba(255, 243, 214, 0.6)'; x.shadowBlur = 0.03 * Hpx;
  x.fillStyle = S.moon; x.fill(moon); x.restore();
  // the far hill and its firs
  paper(x, hillPath((px) => hillY(L.far, px)), S.far, { blur: 0.02, dy: -0.005, alpha: 0.25 });
  for (const t of L.farFirs) fir(x, t, S.fir);
  // the houses
  for (const h of L.houses) paintHouse(x, h, S);
  // the near firs stand in the snow in front
  for (const t of L.nearFirs) fir(x, t, S.fir);
  // the snow bank, with a blue shadow in its dips
  const bank = hillPath((px) => hillY(L.bank, px, true));
  paper(x, bank, SNOW, { blur: 0.02, dy: -0.005, alpha: 0.28 });
  const shade = x.createLinearGradient(0, L.ground, 0, 1);
  shade.addColorStop(0, 'rgba(125, 105, 168, 0)');
  shade.addColorStop(1, 'rgba(125, 105, 168, 0.25)');
  x.fillStyle = shade; x.fill(bank);
  // paper tooth: a faint speckle so the flats read as paper
  for (let i = 0; i < 900; i++) {
    x.fillStyle = R() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(40,30,70,0.05)';
    x.fillRect(R() * ASPECT, R(), 0.003, 0.003);
  }
  return c;
}

function paintGlow() {
  const r = 48, c = canvasOf(r * 2, r * 2), x = c.getContext('2d');
  const g = x.createRadialGradient(r, r, 0, r, r, r);
  g.addColorStop(0, 'rgba(255, 210, 130, 0.55)');
  g.addColorStop(0.4, 'rgba(255, 190, 120, 0.18)');
  g.addColorStop(1, 'rgba(255, 180, 120, 0)');
  x.fillStyle = g; x.fillRect(0, 0, r * 2, r * 2);
  return c;
}

// ---------- stickers ----------
// Each draws standing on (0, 0), one unit high, about `w` wide (see STICKERS in sim.js).
const P = (fn) => { const p = new Path2D(); fn(p); return p; };
const circle = (cx, cy, r) => P((p) => p.arc(cx, cy, r, 0, TAU));
const ell = (cx, cy, rx, ry, rot = 0) => P((p) => p.ellipse(cx, cy, rx, ry, rot, 0, TAU));
const rect = (x0, y0, w, h) => P((p) => p.rect(x0, y0, w, h));
const SH = { blur: 0.06, dy: 0.02, alpha: 0.3 };

export function starPath(cx, cy, r, inner = 0.45, n = 5) {
  return P((p) => {
    for (let i = 0; i < n * 2; i++) {
      const a = -Math.PI / 2 + i * Math.PI / n, rr = i % 2 ? r * inner : r;
      i ? p.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr) : p.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    p.closePath();
  });
}

const DRAW = {
  snowman(x) {
    paper(x, circle(0, -0.2, 0.2), '#fbfaff', SH);
    paper(x, circle(0, -0.5, 0.15), '#fbfaff', SH);
    paper(x, circle(0, -0.73, 0.11), '#fbfaff', SH);
    // shade on the left of each ball
    x.fillStyle = 'rgba(150, 140, 200, 0.18)';
    x.fill(ell(-0.07, -0.2, 0.1, 0.17)); x.fill(ell(-0.05, -0.5, 0.07, 0.12));
    // scarf
    paper(x, P((p) => { p.roundRect(-0.13, -0.66, 0.26, 0.055, 0.02); p.rect(0.04, -0.64, 0.055, 0.17); }), '#d2425b', SH);
    x.fillStyle = '#f2e3c6';
    for (let i = 0; i < 3; i++) x.fillRect(0.04, -0.6 + i * 0.045, 0.055, 0.012);
    // hat
    paper(x, rect(-0.14, -0.84, 0.28, 0.035), '#2d2a44', SH);
    paper(x, rect(-0.09, -1, 0.18, 0.17), '#2d2a44', SH);
    x.fillStyle = '#3f8a62'; x.fillRect(-0.09, -0.88, 0.18, 0.03);
    // face and buttons
    x.fillStyle = '#2d2a44';
    for (const [cx, cy, r] of [[-0.035, -0.76, 0.014], [0.04, -0.76, 0.014], [0, -0.48, 0.018], [0, -0.4, 0.018], [0, -0.25, 0.02]]) x.fill(circle(cx, cy, r));
    paper(x, P((p) => { p.moveTo(0, -0.73); p.lineTo(0.14, -0.715); p.lineTo(0, -0.705); p.closePath(); }), '#f08a3c', { blur: 0.02, dy: 0.01, alpha: 0.2 });
    // stick arms
    x.strokeStyle = '#6b4a3a'; x.lineWidth = 0.02; x.lineCap = 'round';
    x.beginPath(); x.moveTo(-0.13, -0.52); x.lineTo(-0.3, -0.64); x.moveTo(-0.24, -0.6); x.lineTo(-0.27, -0.68);
    x.moveTo(0.13, -0.52); x.lineTo(0.3, -0.62); x.stroke();
  },
  tree(x) {
    paper(x, rect(-0.04, -0.12, 0.08, 0.12), '#7a5236', SH);
    const tiers = [[0.33, -0.1, 0.36], [0.27, -0.34, 0.32], [0.2, -0.56, 0.3]];
    for (const [w, y0, h] of tiers) paper(x, P((p) => { p.moveTo(-w, y0); p.lineTo(0, y0 - h); p.lineTo(w, y0); p.closePath(); }), '#3f7a5a', SH);
    x.fillStyle = 'rgba(255,255,255,0.12)';
    for (const [w, y0, h] of tiers) x.fill(P((p) => { p.moveTo(0, y0); p.lineTo(0, y0 - h); p.lineTo(w, y0); p.closePath(); }));
    const balls = [[-0.18, -0.16, '#e0485f'], [0.12, -0.2, '#f2c14e'], [-0.05, -0.29, '#7fb3e6'], [0.15, -0.4, '#e0485f'], [-0.12, -0.44, '#f2c14e'], [0.03, -0.6, '#e8a0c8'], [-0.07, -0.7, '#7fb3e6'], [0.08, -0.74, '#e0485f']];
    for (const [bx, by, col] of balls) { paper(x, circle(bx, by, 0.028), col, { blur: 0.02, dy: 0.01, alpha: 0.25 }); }
    paper(x, starPath(0, -0.88, 0.09), '#f6cf55', { blur: 0.05, dy: 0, alpha: 0.2 });
  },
  robin(x) {
    paper(x, P((p) => { p.moveTo(-0.3, -0.5); p.lineTo(-0.58, -0.62); p.lineTo(-0.52, -0.42); p.closePath(); }), '#6e4a35', SH);
    paper(x, ell(0, -0.48, 0.38, 0.33), '#8a5c40', SH);
    paper(x, circle(0.24, -0.72, 0.21), '#8a5c40', SH);
    x.fillStyle = '#e0603a';
    x.fill(ell(0.2, -0.48, 0.2, 0.24, 0.3));
    x.fillStyle = '#f2e3d0'; x.fill(ell(0.02, -0.24, 0.2, 0.09));
    x.fillStyle = '#6e4a35'; x.fill(ell(-0.12, -0.52, 0.18, 0.1, 0.4));
    x.fillStyle = '#1f1a2a'; x.fill(circle(0.3, -0.78, 0.035));
    x.fillStyle = '#fff'; x.fill(circle(0.31, -0.79, 0.012));
    paper(x, P((p) => { p.moveTo(0.42, -0.76); p.lineTo(0.56, -0.71); p.lineTo(0.42, -0.68); p.closePath(); }), '#3a2b22', { blur: 0, alpha: 0 });
    x.strokeStyle = '#5a3c2a'; x.lineWidth = 0.035; x.lineCap = 'round';
    x.beginPath(); x.moveTo(-0.05, -0.16); x.lineTo(-0.07, 0); x.moveTo(0.08, -0.16); x.lineTo(0.08, 0); x.stroke();
  },
  present(x) {
    paper(x, rect(-0.46, -0.75, 0.92, 0.75), '#d2425b', SH);
    paper(x, rect(-0.5, -0.85, 1, 0.18), '#e2566e', SH);
    x.fillStyle = '#f6d36b';
    x.fillRect(-0.07, -0.85, 0.14, 0.85);
    x.fillRect(-0.46, -0.45, 0.92, 0.12);
    paper(x, ell(-0.15, -0.95, 0.16, 0.09, -0.4), '#f6d36b', { blur: 0.03, dy: 0.01, alpha: 0.25 });
    paper(x, ell(0.15, -0.95, 0.16, 0.09, 0.4), '#f6d36b', { blur: 0.03, dy: 0.01, alpha: 0.25 });
    x.fillStyle = '#e0b448'; x.fill(circle(0, -0.9, 0.06));
    x.fillStyle = 'rgba(255,255,255,0.18)'; x.fillRect(-0.46, -0.67, 0.18, 0.67);
  },
  star(x) {
    x.save();
    x.globalCompositeOperation = 'lighter';
    const g = x.createRadialGradient(0, -0.5, 0, 0, -0.5, 0.9);
    g.addColorStop(0, 'rgba(255, 225, 140, 0.4)'); g.addColorStop(1, 'rgba(255, 225, 140, 0)');
    x.fillStyle = g; x.fillRect(-0.9, -1.4, 1.8, 1.8);
    x.restore();
    paper(x, starPath(0, -0.5, 0.5), '#f6cf55', { blur: 0.08, dy: 0.02, alpha: 0.25 });
    x.fillStyle = 'rgba(255,255,255,0.3)';
    x.fill(P((p) => { p.moveTo(0, -1); p.lineTo(0, -0.5); p.lineTo(-0.47, -0.65); p.closePath(); }));
  },
  deer(x) {
    const body = '#b77f55';
    x.strokeStyle = '#6b4a3a'; x.lineWidth = 0.035; x.lineCap = 'round';
    x.beginPath();
    x.moveTo(0.33, -0.88); x.lineTo(0.27, -1.02); x.moveTo(0.29, -0.97); x.lineTo(0.2, -1.01);
    x.moveTo(0.4, -0.88); x.lineTo(0.47, -1.02); x.moveTo(0.45, -0.97); x.lineTo(0.53, -0.99);
    x.stroke();
    for (const lx of [-0.24, -0.15, 0.14, 0.22]) paper(x, rect(lx - 0.025, -0.42, 0.05, 0.42), '#9a6744', SH);
    paper(x, ell(0, -0.5, 0.32, 0.15), body, SH);
    paper(x, P((p) => { p.moveTo(0.16, -0.58); p.lineTo(0.3, -0.84); p.lineTo(0.4, -0.8); p.lineTo(0.28, -0.5); p.closePath(); }), body, SH);
    paper(x, ell(0.4, -0.82, 0.12, 0.07, 0.35), body, SH);
    x.fillStyle = '#f2e3d0'; x.fill(ell(-0.3, -0.56, 0.05, 0.04)); x.fill(ell(0, -0.42, 0.2, 0.05));
    x.fillStyle = '#d23a4a'; x.fill(circle(0.51, -0.79, 0.03));
    x.fillStyle = '#1f1a2a'; x.fill(circle(0.39, -0.85, 0.018));
  },
  sledge(x) {
    x.strokeStyle = '#8a6a3a'; x.lineWidth = 0.08; x.lineCap = 'round'; x.lineJoin = 'round';
    x.beginPath(); x.moveTo(-0.82, -0.06); x.lineTo(0.7, -0.06); x.quadraticCurveTo(0.95, -0.06, 0.9, -0.35); x.stroke();
    for (const lx of [-0.55, 0.45]) { x.beginPath(); x.moveTo(lx, -0.06); x.lineTo(lx, -0.45); x.stroke(); }
    paper(x, P((p) => p.roundRect(-0.8, -0.62, 1.55, 0.2, 0.06)), '#c8453e', SH);
    x.fillStyle = 'rgba(0,0,0,0.12)';
    for (let i = 0; i < 4; i++) x.fillRect(-0.62 + i * 0.4, -0.62, 0.02, 0.2);
    paper(x, P((p) => p.roundRect(-0.75, -0.75, 1.4, 0.12, 0.06)), '#f7f6fd', { blur: 0.03, alpha: 0.15 });
  },
  lamp(x) {
    x.save();
    x.globalCompositeOperation = 'lighter';
    const g = x.createRadialGradient(0, -0.88, 0, 0, -0.88, 0.5);
    g.addColorStop(0, 'rgba(255, 210, 130, 0.5)'); g.addColorStop(1, 'rgba(255, 190, 120, 0)');
    x.fillStyle = g; x.fillRect(-0.5, -1.38, 1, 1);
    x.restore();
    paper(x, rect(-0.03, -0.8, 0.06, 0.8), '#2d2a44', SH);
    paper(x, rect(-0.08, -0.06, 0.16, 0.06), '#2d2a44', SH);
    paper(x, P((p) => { p.moveTo(-0.1, -0.8); p.lineTo(0.1, -0.8); p.lineTo(0.13, -0.95); p.lineTo(-0.13, -0.95); p.closePath(); }), '#ffd98a', SH);
    paper(x, P((p) => { p.moveTo(-0.17, -0.94); p.lineTo(0.17, -0.94); p.lineTo(0, -1); p.closePath(); }), '#2d2a44', SH);
    x.fillStyle = SNOW; x.fill(ell(0, -0.985, 0.13, 0.025));
    x.fillStyle = '#2f6b4a'; x.fill(ell(0, -0.66, 0.12, 0.04)); x.fillStyle = '#d23a4a'; x.fill(circle(0.06, -0.66, 0.025));
  },
  holly(x) {
    const leaf = (rot, cx, cy) => {
      x.save(); x.translate(cx, cy); x.rotate(rot);
      paper(x, P((p) => {
        p.moveTo(-0.38, 0);
        for (let i = 0; i <= 5; i++) { const px = -0.38 + i * 0.152; p.quadraticCurveTo(px - 0.076, -0.1, px, -0.16 * Math.sin(Math.PI * i / 5) - 0.02); }
        for (let i = 5; i >= 0; i--) { const px = -0.38 + i * 0.152; p.quadraticCurveTo(px + 0.076, 0.1, px, 0.16 * Math.sin(Math.PI * i / 5) + 0.02); }
        p.closePath();
      }), '#3f7a5a', SH);
      x.strokeStyle = 'rgba(255,255,255,0.3)'; x.lineWidth = 0.015;
      x.beginPath(); x.moveTo(-0.34, 0); x.lineTo(0.34, 0); x.stroke();
      x.restore();
    };
    leaf(-0.35, -0.3, -0.45); leaf(0.35, 0.3, -0.45);
    for (const [bx, by] of [[-0.06, -0.3], [0.08, -0.32], [0.01, -0.18]]) paper(x, circle(bx, by, 0.1), '#d23a4a', SH);
    x.fillStyle = 'rgba(255,255,255,0.5)';
    for (const [bx, by] of [[-0.09, -0.33], [0.05, -0.35], [-0.02, -0.21]]) x.fill(circle(bx, by, 0.025));
  },
  stocking(x) {
    paper(x, P((p) => { p.moveTo(-0.24, -0.8); p.lineTo(0.12, -0.8); p.lineTo(0.12, -0.32); p.quadraticCurveTo(0.36, -0.28, 0.36, -0.12); p.quadraticCurveTo(0.34, 0, 0.14, 0); p.lineTo(-0.06, 0); p.quadraticCurveTo(-0.24, 0, -0.24, -0.2); p.closePath(); }), '#d2425b', SH);
    x.fillStyle = '#3f7a5a';
    for (let i = 0; i < 3; i++) x.fillRect(-0.24, -0.65 + i * 0.13, 0.36, 0.04);
    x.fillStyle = '#f2e3d0';
    x.fill(P((p) => { p.moveTo(0.14, 0); p.quadraticCurveTo(0.34, 0, 0.36, -0.12); p.lineTo(0.18, -0.1); p.closePath(); }));
    paper(x, P((p) => p.roundRect(-0.28, -1, 0.44, 0.22, 0.06)), '#fbfaff', SH);
  },
};

Object.assign(DRAW, MORE);

export function drawSticker(x, s) {
  const d = STICKERS[s.k], h = d.h * s.s;
  x.save();
  x.translate(s.x, s.y);
  // words read the right way round whichever way they face
  x.scale(s.f && d.g !== 'words' ? -h : h, h);
  DRAW[s.k](x);
  x.restore();
}

// A sticker drawn alone, for the palette buttons.
export function stickerIcon(k, px) {
  const c = canvasOf(px, px), x = c.getContext('2d');
  const d = STICKERS[k], u = Math.min(0.8 / 1.05, 0.86 / d.w) * px;
  x.setTransform(u, 0, 0, u, px / 2, px * 0.92);
  DRAW[k](x);
  return c;
}

// ---------- the inside ----------
function wrap(x, text, maxW) {
  const out = [];
  for (const para of text.split('\n')) {
    if (!para.trim()) { out.push(''); continue; }
    let line = '';
    for (const word of para.split(/\s+/)) {
      const tryLine = line ? line + ' ' + word : word;
      if (x.measureText(tryLine).width <= maxW || !line) line = tryLine;
      else { out.push(line); line = word; }
      // a single word longer than the line: break it by letters
      while (x.measureText(line).width > maxW && line.length > 1) {
        const chars = Array.from(line);
        let n = chars.length - 1;
        while (n > 1 && x.measureText(chars.slice(0, n).join('')).width > maxW) n--;
        out.push(chars.slice(0, n).join('')); line = chars.slice(n).join('');
      }
    }
    out.push(line);
  }
  return out;
}

function drawInside(x, card, opts = {}) {
  // cream card, a faint fold shadow down the left, holly in the corner
  const g = x.createLinearGradient(0, 0, ASPECT, 0);
  g.addColorStop(0, '#efe5d3'); g.addColorStop(0.06, '#fbf6ec'); g.addColorStop(1, '#f8f1e4');
  x.fillStyle = g; x.fillRect(0, 0, ASPECT, 1);
  x.strokeStyle = INK[card.ink]; x.globalAlpha = 0.35; x.lineWidth = 0.004;
  x.strokeRect(0.045, 0.045, ASPECT - 0.09, 0.91);
  x.globalAlpha = 1;
  drawSticker(x, { k: 'holly', x: ASPECT - 0.16, y: 0.19, s: 1.1, f: 0 });
  drawSticker(x, { k: 'holly', x: 0.16, y: 0.97, s: 0.8, f: 1 });
  const fam = FONT[card.font], base = FONT_SIZE[card.font], wt = FONT_WEIGHT[card.font];
  x.fillStyle = INK[card.ink];
  x.textBaseline = 'alphabetic';
  const left = 0.16, maxW = ASPECT - 0.36;
  // fit the message: shrink until it fits the page
  let size = base, lines;
  for (;;) {
    x.font = `${wt} ${size}px "${fam}", ${FALLBACK[card.font]}`;
    lines = wrap(x, card.msg || '', maxW);
    const total = lines.length * size * 1.3 + (card.to ? size * 1.6 : 0) + (card.from ? size * 1.8 : 0);
    if (total <= 0.68 || size < 0.03) break;
    size *= 0.92;
  }
  const lh = size * 1.3;
  const total = lines.length * lh + (card.to ? size * 1.6 : 0) + (card.from ? size * 1.8 : 0);
  let y = Math.max(0.2, 0.5 - total / 2) + size;
  if (card.to) {
    x.font = `${wt} ${size * 1.05}px "${fam}", ${FALLBACK[card.font]}`;
    x.fillText(`Dear ${card.to},`, left, y);
    y += size * 1.6;
  }
  x.font = `${wt} ${size}px "${fam}", ${FALLBACK[card.font]}`;
  for (const ln of lines) { x.fillText(ln, left, y); y += lh; }
  if (card.from) {
    y += size * 0.5;
    x.textAlign = 'right';
    x.font = `${wt} ${size * 1.05}px "${fam}", ${FALLBACK[card.font]}`;
    x.fillText(`with love, ${card.from}`, ASPECT - 0.2, y);
    x.textAlign = 'left';
  }
  // in a video or a GIF there is no page around the card, so it says where to make one
  if (opts.footer) {
    x.font = `500 0.032px "DM Sans", sans-serif`;
    x.textAlign = 'center';
    x.fillStyle = 'rgba(70, 60, 90, 0.75)';
    x.fillText(opts.footer, ASPECT / 2, 0.93);
    x.textAlign = 'left';
  }
}

// ---------- the renderer ----------
// The houses' windows, dark glass warming to lamplight, and the light they throw.
export function drawWindows(x, houses, lit, Hpx, glow) {
  const bar = 1.2 / Hpx;
  houses.forEach((h, i) => {
    for (const p of h.panes) {
      x.fillStyle = GLASS_DARK; x.fillRect(p.x, p.y, p.w, p.h);
      if (lit[i] > 0) { x.globalAlpha = lit[i]; x.fillStyle = GLASS_LIT; x.fillRect(p.x, p.y, p.w, p.h); x.globalAlpha = 1; }
      x.fillStyle = '#fbf3e6';
      x.fillRect(p.x + p.w / 2 - bar / 2, p.y, bar, p.h);
      x.fillRect(p.x, p.y + p.h / 2 - bar / 2, p.w, bar);
      x.strokeStyle = '#fbf3e6'; x.lineWidth = bar; x.strokeRect(p.x, p.y, p.w, p.h);
    }
  });
  if (!glow) return;
  x.globalCompositeOperation = 'lighter';
  houses.forEach((h, i) => {
    if (!(lit[i] > 0)) return;
    for (const p of h.panes) {
      const s = Math.max(p.w, p.h) * 1.8;
      x.globalAlpha = lit[i] * 0.5;
      x.drawImage(glow, p.x + p.w / 2 - s, p.y + p.h / 2 - s, s * 2, s * 2);
    }
    x.globalAlpha = lit[i] * 0.5;
    const sw = h.w * 0.9;
    x.drawImage(glow, h.x + h.w / 2 - sw, h.top + h.h - sw * 0.15, sw * 2, sw * 0.5);
  });
  x.globalCompositeOperation = 'source-over';
  x.globalAlpha = 1;
}

export function createRenderer(getCard) {
  let cache = null, cacheKey = '';
  const glow = typeof document !== 'undefined' ? paintGlow() : null;
  const flakes = [], smoke = [];
  const lit = [];             // each lamp's light (a house, or the tree's lights), eased
  let time = 0, wind = 0, fx = null;
  const R = streamFor(7, 'flakes');

  function sceneFor(card, L, Hpx) {
    const key = `${card.scene}|${card.seed}|${card.sky}|${Math.round(Hpx)}`;
    if (key !== cacheKey) { cache = paintScene(L, card.sky, Hpx); cacheKey = key; }
    return cache;
  }
  // the moving things belong to one layout; a new scene starts them afresh
  const fxFor = (L) => { if (!fx || fx.L !== L) fx = createFx(L); return fx; };

  function step(dt, card, L) {
    time += dt;
    wind += (Math.sin(time * 0.2) * 0.012 - wind) * dt * 0.5;
    const want = [0, 70, 160][card.snow];
    while (flakes.length < want) flakes.push({ x: R() * ASPECT, y: R(), z: 0.35 + R() * 0.65, ph: R() * TAU });
    flakes.length = want;
    for (const f of flakes) {
      f.y += (0.016 + 0.035 * f.z) * dt;
      f.x += (wind + Math.sin(time * 1.3 + f.ph) * 0.012 * f.z) * dt;
      if (f.y > 1.01) { f.y = -0.01; f.x = R() * ASPECT; }
      if (f.x < -0.01) f.x += ASPECT + 0.02;
      if (f.x > ASPECT + 0.01) f.x -= ASPECT + 0.02;
    }
    for (let i = 0; i < L.lamps; i++) {
      const on = !!(card.lit & (1 << i));
      lit[i] = Math.max(0, Math.min(1, (lit[i] ?? (on ? 1 : 0)) + (on ? dt / 0.35 : -dt / 0.6)));
      const h = L.houses[i];
      if (h && !INDOOR.includes(L.scene) && lit[i] > 0.5 && R() < dt * 3) smoke.push({ x: h.chim.x + h.chim.w / 2, y: h.top - h.roof * 0.9, r: 0.004, life: 0, max: 2.2 + R() });
    }
    lit.length = L.lamps;
    for (let i = smoke.length - 1; i >= 0; i--) {
      const s = smoke[i];
      s.life += dt; s.x += (wind + 0.008 + Math.sin(s.life * 2 + i) * 0.006) * dt; s.y -= 0.024 * dt; s.r += 0.006 * dt;
      if (s.life > s.max) smoke.splice(i, 1);
    }
    stepFx(fxFor(L), dt);
  }

  // Lights come on as they would for real: a moment after the card is opened, one by one.
  function preset(card, L, on) { for (let i = 0; i < L.lamps; i++) lit[i] = on && (card.lit & (1 << i)) ? 1 : 0; }

  function drawFront(x, card, L, Hpx, opts = {}) {
    x.drawImage(sceneFor(card, L, Hpx), 0, 0, ASPECT, 1);
    const indoor = INDOOR.includes(L.scene);
    if (!indoor) {
      for (const s of smoke) {
        x.globalAlpha = 0.25 * Math.sin(Math.PI * s.life / s.max);
        x.fillStyle = '#f1ebf7';
        x.beginPath(); x.arc(s.x, s.y, s.r, 0, TAU); x.fill();
      }
      x.globalAlpha = 1;
      drawWindows(x, L.houses, lit, Hpx, glow);
    }
    drawFx(x, fxFor(L), { lit, flakes, time, Hpx, glow });
    card.stickers.forEach((s) => drawSticker(x, s));
    if (opts.selected != null && card.stickers[opts.selected]) {
      const s = card.stickers[opts.selected], d = STICKERS[s.k], h = d.h * s.s, w = h * d.w, pad = 0.015;
      x.save();
      x.strokeStyle = '#fff'; x.lineWidth = 2.5 / Hpx; x.setLineDash([6 / Hpx, 5 / Hpx]); x.lineDashOffset = -time * 20 / Hpx;
      x.shadowColor = 'rgba(0,0,0,0.5)'; x.shadowBlur = 3;
      x.strokeRect(s.x - w / 2 - pad, s.y - h - pad, w + pad * 2, h + pad * 2);
      x.restore();
    }
    // outdoors the snow falls over everything; indoors it falls through the window
    if (!indoor) {
      x.fillStyle = '#ffffff';
      for (const f of flakes) {
        x.globalAlpha = 0.35 + 0.6 * f.z;
        x.beginPath(); x.arc(f.x, f.y, (1 + 2.6 * f.z) / 1000 * Math.max(1, 600 / Hpx) ** 0.3, 0, TAU); x.fill();
      }
      x.globalAlpha = 1;
    }
  }

  /* Draw a card into ctx at Wpx x Hpx (the 3:2 card fills it).
     opts.side: 'front' | 'inside' | a number 0..1 for the turn between them (0 front, 1 inside)
     opts.selected: the sticker to ring; opts.footer: a line along the inside's foot. */
  function draw(x, Hpx, card, L, opts = {}) {
    x.save();
    x.setTransform(Hpx, 0, 0, Hpx, 0, 0);
    const t = opts.side === 'inside' ? 1 : opts.side === 'front' || opts.side == null ? 0 : opts.side;
    if (t === 0) drawFront(x, card, L, Hpx, opts);
    else if (t === 1) drawInside(x, card, opts);
    else {
      // the turn: the front squeezes to its spine on the left, then the inside opens out
      x.fillStyle = opts.backdrop || '#2a2440'; x.fillRect(0, 0, ASPECT, 1);
      const open = t < 0.5 ? 1 - t * 2 : (t - 0.5) * 2, ease = 0.5 - 0.5 * Math.cos(Math.PI * open);
      x.save();
      x.scale(Math.max(0.002, ease), 1);
      if (t < 0.5) drawFront(x, card, L, Hpx, opts); else drawInside(x, card, opts);
      x.fillStyle = `rgba(30, 20, 50, ${0.4 * (1 - ease)})`; x.fillRect(0, 0, ASPECT, 1);
      x.restore();
    }
    x.restore();
  }

  return {
    step(dt) { const { card, layout } = getCard(); step(dt, card, layout); },
    preset(on) { const { card, layout } = getCard(); preset(card, layout, on); },
    draw(x, Hpx, opts) { const { card, layout } = getCard(); draw(x, Hpx, card, layout, opts); },
    // play with the scene: a tap on something (sim's hitAt), a shake of the globe, the show
    poke(hit, px, py) { poke(fxFor(getCard().layout), hit, px, py); },
    shake(dx, dy) { shake(fxFor(getCard().layout), dx, dy); },
    showoff() { showoff(fxFor(getCard().layout)); },
    get fx() { return fx; },
    get time() { return time; },
    get lights() { return lit.slice(); },
  };
}
