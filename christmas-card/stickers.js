/* The bigger sticker sheet: characters, treats, decorations, toys and words, in the same
   cut paper as the first ten (art.js). Each draws standing on (0, 0), one unit high and about
   `w` wide, where STICKERS in sim.js gives its height on the card and its width.
   Words are lettered in Caveat, set at 100x and scaled down, so small sizes stay crisp. */
import { paper, starPath } from './art.js';

// ---------- constants ----------
const TAU = Math.PI * 2;
const RED = '#d2425b', RED_2 = '#e2566e', DEEP = '#9b2741';
const GREEN = '#3f7a5a', GREEN_2 = '#5f9a6e', LEAF = '#2f6b4a';
const GOLD = '#f6cf55', GOLD_2 = '#e0b448';
const CREAM = '#f2e3d0', WHITE = '#fbfaff', SNOW = '#f7f6fd';
const INK = '#2d2a44', SKIN = '#f3c9a8', CHEEK = 'rgba(232, 110, 120, 0.45)';
const BROWN = '#8a5c40', TAN = '#b77f55', WOOD = '#7a5236';
const SH = { blur: 0.06, dy: 0.02, alpha: 0.3 };
const LO = { blur: 0.02, dy: 0.01, alpha: 0.22 };
const NO = { blur: 0, dy: 0, alpha: 0 };
const WORD_FONT = '"Caveat", "Segoe Print", "Bradley Hand", Georgia, serif';

// ---------- little path helpers ----------
const P = (fn) => { const p = new Path2D(); fn(p); return p; };
const circle = (cx, cy, r) => P((p) => p.arc(cx, cy, r, 0, TAU));
const ell = (cx, cy, rx, ry, rot = 0) => P((p) => p.ellipse(cx, cy, rx, ry, rot, 0, TAU));
const rect = (x0, y0, w, h) => P((p) => p.rect(x0, y0, w, h));
const rr = (x0, y0, w, h, r) => P((p) => p.roundRect(x0, y0, w, h, r));
const poly = (...pts) => P((p) => { pts.forEach(([px, py], i) => (i ? p.lineTo(px, py) : p.moveTo(px, py))); p.closePath(); });
const dot = (x, cx, cy, r, c) => { x.fillStyle = c; x.fill(circle(cx, cy, r)); };
function line(x, c, w, pts, cap = 'round') {
  x.strokeStyle = c; x.lineWidth = w; x.lineCap = cap; x.lineJoin = 'round';
  x.beginPath(); pts.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py))); x.stroke();
}
function glow(x, cx, cy, r, rgb, a = 0.45) {
  x.save();
  x.globalCompositeOperation = 'lighter';
  const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
  g.addColorStop(0, `rgba(${rgb}, ${a})`); g.addColorStop(1, `rgba(${rgb}, 0)`);
  x.fillStyle = g; x.fillRect(cx - r, cy - r, r * 2, r * 2);
  x.restore();
}
const eyes = (x, cx, cy, gap, r = 0.016) => { dot(x, cx - gap, cy, r, INK); dot(x, cx + gap, cy, r, INK); };
const cheeks = (x, cx, cy, gap, r = 0.03) => { x.fillStyle = CHEEK; x.fill(circle(cx - gap, cy, r)); x.fill(circle(cx + gap, cy, r)); };
function smile(x, cx, cy, r, w = 0.014) {
  x.strokeStyle = INK; x.lineWidth = w; x.lineCap = 'round';
  x.beginPath(); x.arc(cx, cy, r, 0.2 * Math.PI, 0.8 * Math.PI); x.stroke();
}
// a sprig of holly: two leaves and three berries, centred on cx, cy, size k
function sprig(x, cx, cy, k) {
  for (const s of [-1, 1]) paper(x, ell(cx + s * 0.09 * k, cy - 0.02 * k, 0.11 * k, 0.045 * k, s * 0.4), LEAF, LO);
  for (const [bx, by] of [[-0.025, -0.04], [0.025, -0.045], [0, -0.005]]) dot(x, cx + bx * k, cy + by * k, 0.028 * k, '#d23a4a');
}
// a santa hat with its tip flopping right, its brim from x0 to x1 at y
function hat(x, x0, x1, y, h) {
  const w = x1 - x0;
  paper(x, P((p) => { p.moveTo(x0 + w * 0.04, y); p.quadraticCurveTo(x0 + w * 0.35, y - h * 1.25, x1 + w * 0.32, y - h * 0.6); p.lineTo(x1 - w * 0.06, y); p.closePath(); }), RED, SH);
  paper(x, rr(x0 - w * 0.04, y - h * 0.2, w * 1.08, h * 0.32, h * 0.16), WHITE, LO);
  paper(x, circle(x1 + w * 0.32, y - h * 0.6, h * 0.2), WHITE, LO);
}
// words, lettered at 100x
function letter(x, text, cx, cy, size, fill, { stroke = null, sw = 0, weight = 700, rot = 0 } = {}) {
  x.save();
  x.translate(cx, cy); x.rotate(rot); x.scale(0.01, 0.01);
  x.font = `${weight} ${size * 100}px ${WORD_FONT}`;
  x.textAlign = 'center'; x.textBaseline = 'middle';
  if (stroke) { x.lineJoin = 'round'; x.lineWidth = sw * 100; x.strokeStyle = stroke; x.strokeText(text, 0, 0); }
  x.fillStyle = fill; x.fillText(text, 0, 0);
  x.restore();
}

// ---------- the stickers ----------
export const MORE = {
  // ----- characters -----
  santa(x) {
    for (const bx of [-0.19, 0.03]) paper(x, rr(bx, -0.1, 0.17, 0.1, 0.04), INK, SH);
    paper(x, ell(-0.31, -0.42, 0.08, 0.16, 0.45), RED_2, SH);
    paper(x, ell(0.31, -0.42, 0.08, 0.16, -0.45), RED_2, SH);
    dot(x, -0.37, -0.3, 0.055, GREEN); dot(x, 0.37, -0.3, 0.055, GREEN);
    paper(x, ell(0, -0.36, 0.3, 0.28), RED, SH);
    paper(x, rr(-0.3, -0.16, 0.6, 0.07, 0.035), WHITE, LO);
    paper(x, rect(-0.04, -0.6, 0.08, 0.44), WHITE, NO);
    x.fillStyle = INK; x.fillRect(-0.3, -0.39, 0.6, 0.06);
    x.strokeStyle = GOLD; x.lineWidth = 0.02; x.strokeRect(-0.055, -0.4, 0.11, 0.08);
    paper(x, circle(0, -0.68, 0.14), SKIN, SH);
    paper(x, P((p) => { p.moveTo(-0.16, -0.68); p.quadraticCurveTo(-0.17, -0.47, 0, -0.42); p.quadraticCurveTo(0.17, -0.47, 0.16, -0.68); p.quadraticCurveTo(0, -0.6, -0.16, -0.68); p.closePath(); }), WHITE, LO);
    paper(x, ell(-0.055, -0.635, 0.065, 0.03, 0.2), WHITE, LO);
    paper(x, ell(0.055, -0.635, 0.065, 0.03, -0.2), WHITE, LO);
    dot(x, 0, -0.665, 0.026, '#e88a80');
    eyes(x, 0, -0.71, 0.05); cheeks(x, 0, -0.67, 0.09);
    hat(x, -0.16, 0.16, -0.76, 0.2);
  },
  elf(x) {
    for (const lx of [-0.1, 0.03]) {
      paper(x, rect(lx, -0.28, 0.07, 0.24), WHITE, LO);
      x.fillStyle = RED; for (let i = 0; i < 3; i++) x.fillRect(lx, -0.27 + i * 0.08, 0.07, 0.04);
    }
    paper(x, P((p) => { p.moveTo(-0.17, -0.06); p.quadraticCurveTo(-0.24, 0, -0.04, 0); p.lineTo(-0.04, -0.06); p.closePath(); p.moveTo(0.04, -0.06); p.lineTo(0.04, 0); p.quadraticCurveTo(0.26, 0, 0.24, -0.1); p.closePath(); }), RED, LO);
    paper(x, P((p) => {
      p.moveTo(-0.08, -0.6); p.lineTo(0.08, -0.6); p.lineTo(0.22, -0.27);
      for (let i = 0; i < 5; i++) { const ax = 0.22 - (i + 0.5) * 0.088, bx = 0.22 - (i + 1) * 0.088; p.lineTo(ax, -0.21); p.lineTo(bx, -0.27); }
      p.closePath();
    }), GREEN, SH);
    x.fillStyle = INK; x.fillRect(-0.14, -0.44, 0.28, 0.045);
    x.strokeStyle = GOLD; x.lineWidth = 0.015; x.strokeRect(-0.03, -0.45, 0.06, 0.065);
    paper(x, poly([-0.1, -0.6], [0, -0.53], [0.1, -0.6], [0, -0.64]), RED, LO);
    for (const s of [-1, 1]) paper(x, poly([s * 0.1, -0.74], [s * 0.2, -0.79], [s * 0.1, -0.68]), SKIN, LO);
    paper(x, circle(0, -0.72, 0.12), SKIN, SH);
    eyes(x, 0, -0.73, 0.045); cheeks(x, 0, -0.69, 0.075, 0.025); smile(x, 0, -0.71, 0.04);
    paper(x, P((p) => { p.moveTo(-0.13, -0.77); p.quadraticCurveTo(-0.02, -1.02, 0.27, -0.97); p.quadraticCurveTo(0.08, -0.92, 0.13, -0.77); p.closePath(); }), GREEN_2, SH);
    paper(x, rr(-0.14, -0.81, 0.28, 0.05, 0.025), RED, LO);
    paper(x, circle(0.28, -0.96, 0.04), GOLD, LO);
  },
  gingerbread(x) {
    const body = P((p) => {
      p.arc(0, -0.8, 0.17, 0, TAU);
      p.roundRect(-0.18, -0.66, 0.36, 0.4, 0.12);
      p.roundRect(-0.4, -0.6, 0.8, 0.14, 0.07);
      p.ellipse(-0.14, -0.16, 0.08, 0.18, 0.35, 0, TAU);
      p.ellipse(0.14, -0.16, 0.08, 0.18, -0.35, 0, TAU);
    });
    paper(x, body, '#c07a3e', SH);
    x.strokeStyle = WHITE; x.lineWidth = 0.022; x.lineCap = 'round'; x.lineJoin = 'round';
    for (const s of [-1, 1]) {
      x.beginPath(); x.moveTo(s * 0.32, -0.6); x.lineTo(s * 0.35, -0.56); x.lineTo(s * 0.32, -0.52); x.lineTo(s * 0.35, -0.48); x.stroke();
      x.beginPath(); x.moveTo(s * 0.14, -0.06); x.lineTo(s * 0.2, -0.04); x.lineTo(s * 0.26, -0.07); x.stroke();
    }
    eyes(x, 0, -0.84, 0.055, 0.022);
    x.strokeStyle = WHITE; x.beginPath(); x.arc(0, -0.8, 0.07, 0.2 * Math.PI, 0.8 * Math.PI); x.stroke();
    for (const [by, c] of [[-0.58, RED], [-0.48, GREEN], [-0.38, RED]]) paper(x, circle(0, by, 0.03), c, LO);
  },
  penguin(x) {
    for (const s of [-1, 1]) paper(x, ell(s * 0.1, -0.03, 0.1, 0.035), '#f08a3c', LO);
    for (const s of [-1, 1]) paper(x, ell(s * 0.27, -0.42, 0.06, 0.2, -s * 0.35), '#232842', SH);
    paper(x, ell(0, -0.46, 0.26, 0.44), '#2a2f4a', SH);
    paper(x, ell(0, -0.36, 0.18, 0.3), WHITE, NO);
    paper(x, P((p) => { p.ellipse(-0.07, -0.72, 0.09, 0.1, 0, 0, TAU); p.ellipse(0.07, -0.72, 0.09, 0.1, 0, 0, TAU); }), WHITE, NO);
    eyes(x, 0, -0.73, 0.06, 0.02);
    paper(x, poly([-0.05, -0.66], [0.05, -0.66], [0, -0.6]), '#f08a3c', LO);
    cheeks(x, 0, -0.65, 0.12, 0.025);
    paper(x, rr(-0.22, -0.58, 0.44, 0.07, 0.035), RED, LO);
    paper(x, rr(0.08, -0.56, 0.07, 0.2, 0.03), RED, LO);
    x.fillStyle = WHITE; x.fillRect(0.08, -0.4, 0.07, 0.02);
    // a bobble hat
    paper(x, P((p) => { p.moveTo(-0.17, -0.82); p.quadraticCurveTo(0, -1.06, 0.17, -0.82); p.closePath(); }), '#4f86c6', SH);
    paper(x, rr(-0.19, -0.85, 0.38, 0.06, 0.03), WHITE, LO);
    paper(x, circle(0, -0.97, 0.05), WHITE, LO);
  },
  polar(x) {
    const fur = '#f6f4ec', shade = '#dcd8e8';
    for (const lx of [-0.34, -0.16, 0.12, 0.28]) paper(x, rr(lx - 0.07, -0.3, 0.14, 0.3, 0.06), lx < 0 ? shade : fur, SH);
    paper(x, ell(-0.02, -0.42, 0.42, 0.25), fur, SH);
    paper(x, circle(-0.42, -0.45, 0.05), fur, LO);
    paper(x, circle(0.4, -0.6, 0.19), fur, SH);
    paper(x, ell(0.56, -0.55, 0.1, 0.075), fur, LO);
    paper(x, circle(0.3, -0.77, 0.05), fur, LO);
    dot(x, 0.3, -0.77, 0.025, shade);
    dot(x, 0.65, -0.57, 0.03, INK); dot(x, 0.45, -0.64, 0.018, INK);
    cheeks(x, 0.43, -0.55, 0, 0.03);
    paper(x, rr(0.17, -0.48, 0.3, 0.07, 0.035), GREEN, LO);
    paper(x, rr(0.2, -0.46, 0.07, 0.2, 0.03), GREEN, LO);
    x.fillStyle = WHITE; x.fillRect(0.2, -0.3, 0.07, 0.02);
  },
  fox(x) {
    const orange = '#e0793a', white = '#fbf1e4';
    paper(x, P((p) => { p.moveTo(-0.15, -0.08); p.quadraticCurveTo(-0.62, -0.05, -0.52, -0.45); p.quadraticCurveTo(-0.38, -0.2, -0.05, -0.1); p.closePath(); }), orange, SH);
    paper(x, ell(-0.52, -0.42, 0.06, 0.07, 0.3), white, NO);
    paper(x, ell(0, -0.36, 0.22, 0.34), orange, SH);
    paper(x, ell(0.07, -0.42, 0.1, 0.2), white, NO);
    for (const s of [-1, 1]) paper(x, ell(s * 0.1, -0.03, 0.09, 0.04), '#5a3426', LO);
    paper(x, poly([-0.12, -0.84], [-0.05, -1.0], [0.04, -0.86]), orange, LO);
    paper(x, poly([0.04, -0.86], [0.14, -1.0], [0.18, -0.82]), orange, LO);
    paper(x, ell(0.04, -0.74, 0.17, 0.13), orange, SH);
    paper(x, poly([0.1, -0.8], [0.4, -0.7], [0.1, -0.63]), white, LO);
    dot(x, 0.4, -0.7, 0.028, INK);
    dot(x, 0.08, -0.77, 0.018, INK);
    // a little scarf
    paper(x, rr(-0.14, -0.6, 0.3, 0.06, 0.03), '#4f86c6', LO);
    paper(x, rr(-0.1, -0.58, 0.06, 0.18, 0.03), '#4f86c6', LO);
  },
  owl(x) {
    paper(x, rr(-0.45, -0.07, 0.9, 0.07, 0.035), WOOD, SH);
    x.fillStyle = SNOW; x.fill(ell(-0.2, -0.07, 0.22, 0.025)); x.fill(ell(0.3, -0.07, 0.13, 0.02));
    for (const s of [-1, 1]) paper(x, poly([s * 0.12, -0.84], [s * 0.26, -0.98], [s * 0.26, -0.78]), '#6e5238', LO);
    for (const s of [-1, 1]) paper(x, ell(s * 0.26, -0.42, 0.09, 0.24, -s * 0.2), '#6e5238', SH);
    paper(x, ell(0, -0.48, 0.3, 0.42), '#8a6a4a', SH);
    paper(x, ell(0, -0.36, 0.2, 0.26), '#e2cba8', NO);
    x.strokeStyle = '#b8987a'; x.lineWidth = 0.015; x.lineCap = 'round';
    for (const [vx, vy] of [[-0.08, -0.42], [0.06, -0.4], [-0.02, -0.3], [0.1, -0.26], [-0.11, -0.24]]) { x.beginPath(); x.moveTo(vx - 0.025, vy - 0.02); x.lineTo(vx, vy); x.lineTo(vx + 0.025, vy - 0.02); x.stroke(); }
    for (const s of [-1, 1]) { paper(x, circle(s * 0.11, -0.68, 0.1), WHITE, LO); dot(x, s * 0.1, -0.67, 0.045, INK); dot(x, s * 0.1 + 0.015, -0.685, 0.014, WHITE); }
    paper(x, poly([-0.035, -0.6], [0.035, -0.6], [0, -0.52]), '#f0a03c', LO);
    for (const s of [-1, 1]) paper(x, ell(s * 0.08, -0.07, 0.06, 0.025), '#f0a03c', NO);
  },
  angel(x) {
    for (const s of [-1, 1]) paper(x, P((p) => { p.moveTo(s * 0.05, -0.62); p.quadraticCurveTo(s * 0.5, -0.95, s * 0.42, -0.4); p.quadraticCurveTo(s * 0.3, -0.48, s * 0.05, -0.45); p.closePath(); }), '#e6eefb', SH);
    paper(x, poly([-0.08, -0.66], [0.08, -0.66], [0.3, -0.02], [-0.3, -0.02]), WHITE, SH);
    paper(x, rr(-0.31, -0.06, 0.62, 0.05, 0.02), GOLD, LO);
    for (const s of [-1, 1]) paper(x, poly([s * 0.08, -0.62], [s * 0.2, -0.4], [s * 0.04, -0.44]), '#f0f2fa', LO);
    paper(x, circle(0, -0.42, 0.04), SKIN, LO);
    paper(x, P((p) => { p.arc(0, -0.75, 0.14, Math.PI * 0.95, Math.PI * 2.05); p.lineTo(0.15, -0.6); p.quadraticCurveTo(0, -0.66, -0.15, -0.6); p.closePath(); }), GOLD, SH);
    paper(x, circle(0, -0.73, 0.11), SKIN, LO);
    x.strokeStyle = INK; x.lineWidth = 0.013; x.lineCap = 'round';
    for (const s of [-1, 1]) { x.beginPath(); x.arc(s * 0.04, -0.74, 0.018, 0.1 * Math.PI, 0.9 * Math.PI); x.stroke(); }
    cheeks(x, 0, -0.7, 0.065, 0.022); smile(x, 0, -0.71, 0.03, 0.011);
    glow(x, 0, -0.93, 0.2, '255, 225, 140', 0.45);
    x.strokeStyle = GOLD; x.lineWidth = 0.03; x.beginPath(); x.ellipse(0, -0.93, 0.12, 0.035, 0, 0, TAU); x.stroke();
  },
  nutcracker(x) {
    for (const s of [-1, 1]) paper(x, rr(s * 0.08 - 0.07, -0.1, 0.14, 0.1, 0.03), INK, SH);
    for (const s of [-1, 1]) paper(x, rect(s * 0.08 - 0.05, -0.32, 0.1, 0.23), WHITE, LO);
    for (const s of [-1, 1]) paper(x, rr(s * 0.2 - 0.05, -0.6, 0.1, 0.26, 0.04), RED_2, SH);
    paper(x, rr(-0.17, -0.62, 0.34, 0.32, 0.04), RED, SH);
    x.fillStyle = INK; x.fillRect(-0.17, -0.4, 0.34, 0.04);
    x.fillStyle = GOLD; for (let i = 0; i < 3; i++) x.fill(circle(0, -0.57 + i * 0.07, 0.016));
    for (const s of [-1, 1]) paper(x, rr(s * 0.17 - 0.07, -0.64, 0.14, 0.04, 0.02), GOLD, LO);
    paper(x, rect(-0.11, -0.78, 0.22, 0.16), SKIN, LO);
    paper(x, rect(-0.11, -0.69, 0.22, 0.07), WHITE, NO);
    paper(x, P((p) => { p.moveTo(-0.11, -0.71); p.quadraticCurveTo(0, -0.66, 0.11, -0.71); p.lineTo(0.11, -0.68); p.quadraticCurveTo(0, -0.62, -0.11, -0.68); p.closePath(); }), INK, NO);
    eyes(x, 0, -0.75, 0.04, 0.016);
    dot(x, -0.07, -0.72, 0.016, CHEEK); dot(x, 0.07, -0.72, 0.016, CHEEK);
    paper(x, rect(-0.12, -0.98, 0.24, 0.2), INK, SH);
    paper(x, rect(-0.12, -0.84, 0.24, 0.03), GOLD, NO);
    paper(x, ell(0.07, -0.99, 0.04, 0.05, 0.3), WHITE, LO);
  },
  cat(x) {
    const fur = '#e09a5c', dark = '#c37a3e';
    x.strokeStyle = fur; x.lineWidth = 0.08; x.lineCap = 'round';
    x.beginPath(); x.moveTo(-0.18, -0.06); x.quadraticCurveTo(-0.52, -0.02, -0.44, -0.32); x.quadraticCurveTo(-0.41, -0.43, -0.33, -0.4); x.stroke();
    paper(x, ell(0, -0.3, 0.26, 0.3), fur, SH);
    x.fillStyle = dark; for (const sy of [-0.42, -0.32, -0.22]) x.fillRect(-0.24, sy, 0.1, 0.03);
    paper(x, ell(0.05, -0.28, 0.1, 0.18), '#fbe8d4', NO);
    for (const s of [-1, 1]) paper(x, ell(s * 0.08 + 0.02, -0.03, 0.07, 0.035), fur, LO);
    for (const s of [-1, 1]) paper(x, poly([s * 0.04, -0.82], [s * 0.18, -0.92], [s * 0.18, -0.72]), fur, LO);
    paper(x, ell(0, -0.68, 0.21, 0.17), fur, SH);
    x.strokeStyle = INK; x.lineWidth = 0.014; x.lineCap = 'round';
    for (const s of [-1, 1]) { x.beginPath(); x.arc(s * 0.08, -0.7, 0.025, 0.1 * Math.PI, 0.9 * Math.PI); x.stroke(); }
    dot(x, 0, -0.65, 0.018, '#e88a80');
    x.strokeStyle = 'rgba(60, 40, 40, 0.5)'; x.lineWidth = 0.008;
    for (const s of [-1, 1]) for (const dy of [-0.01, 0.02]) { x.beginPath(); x.moveTo(s * 0.06, -0.64); x.lineTo(s * 0.26, -0.64 + dy * 2); x.stroke(); }
    cheeks(x, 0, -0.63, 0.12, 0.025);
    hat(x, -0.17, 0.15, -0.8, 0.2);
  },
  pup(x) {
    const fur = '#c9955f', dark = '#8a5c3a';
    line(x, fur, 0.07, [[-0.22, -0.35], [-0.38, -0.5]]);
    for (const lx of [-0.18, 0.16]) paper(x, rr(lx - 0.06, -0.25, 0.12, 0.25, 0.05), fur, SH);
    paper(x, ell(0, -0.34, 0.26, 0.2), fur, SH);
    paper(x, circle(0.22, -0.6, 0.17), fur, SH);
    paper(x, ell(0.36, -0.55, 0.09, 0.07), '#e8c9a0', LO);
    paper(x, ell(0.1, -0.56, 0.06, 0.13, 0.3), dark, LO);
    dot(x, 0.45, -0.57, 0.04, '#e0303e');
    glow(x, 0.45, -0.57, 0.12, '255, 80, 80', 0.35);
    dot(x, 0.27, -0.65, 0.02, INK);
    // antlers on a headband
    x.strokeStyle = '#7a4f30'; x.lineWidth = 0.035; x.lineCap = 'round';
    x.beginPath(); x.arc(0.22, -0.6, 0.18, 1.15 * Math.PI, 1.85 * Math.PI); x.stroke();
    for (const [ax, sgn] of [[0.12, -1], [0.32, 1]]) {
      x.beginPath(); x.moveTo(ax, -0.75); x.lineTo(ax + sgn * 0.05, -0.95); x.moveTo(ax + sgn * 0.03, -0.86); x.lineTo(ax + sgn * 0.12, -0.9); x.moveTo(ax + sgn * 0.045, -0.93); x.lineTo(ax - sgn * 0.02, -1.0); x.stroke();
    }
    paper(x, rr(0.04, -0.46, 0.24, 0.05, 0.025), RED, LO);
    paper(x, circle(0.16, -0.39, 0.035), GOLD, LO);
  },

  // ----- treats -----
  candycane(x) {
    const cane = P((p) => { p.moveTo(0.12, -0.03); p.lineTo(0.12, -0.7); p.arc(-0.04, -0.7, 0.16, 0, Math.PI, true); p.lineTo(-0.2, -0.58); });
    x.save();
    x.shadowColor = 'rgba(40, 30, 70, 0.3)'; x.shadowBlur = 0.06 * (x.getTransform().d || 1); x.shadowOffsetY = 0.02 * (x.getTransform().d || 1);
    x.strokeStyle = WHITE; x.lineWidth = 0.13; x.lineCap = 'round'; x.stroke(cane);
    x.restore();
    x.save();
    x.strokeStyle = '#d8304a'; x.lineWidth = 0.13; x.lineCap = 'butt'; x.setLineDash([0.06, 0.07]); x.stroke(cane);
    x.restore();
    x.strokeStyle = 'rgba(255,255,255,0.35)'; x.lineWidth = 0.025; x.lineCap = 'round';
    x.beginPath(); x.moveTo(0.1, -0.08); x.lineTo(0.1, -0.68); x.stroke();
    for (const s of [-1, 1]) paper(x, ell(0.12 + s * 0.08, -0.36, 0.08, 0.045, s * 0.5), GREEN, LO);
    paper(x, circle(0.12, -0.36, 0.035), GREEN_2, LO);
  },
  gingerhouse(x) {
    const ginger = '#c07a3e';
    paper(x, rect(-0.36, -0.55, 0.72, 0.55), ginger, SH);
    paper(x, P((p) => { p.moveTo(-0.48, -0.5); p.lineTo(0, -0.98); p.lineTo(0.48, -0.5); p.closePath(); }), '#a8652e', SH);
    // icing on the roof edge, in scallops
    paper(x, P((p) => {
      p.moveTo(-0.5, -0.5); p.lineTo(0, -1); p.lineTo(0.5, -0.5);
      for (let i = 0; i < 6; i++) { const ax = 0.5 - i * 0.1667; p.quadraticCurveTo(ax - 0.083, -0.4, ax - 0.1667, -0.5); }
      p.lineTo(0, -0.88); p.closePath();
    }), WHITE, LO);
    for (const [cx, cy, c] of [[-0.18, -0.66, RED], [0, -0.78, GREEN], [0.18, -0.66, '#7fb3e6'], [-0.06, -0.62, GOLD], [0.1, -0.86, RED]]) paper(x, circle(cx, cy, 0.035), c, LO);
    paper(x, P((p) => { p.moveTo(-0.09, 0); p.lineTo(-0.09, -0.2); p.arc(0, -0.2, 0.09, Math.PI, 0); p.lineTo(0.09, 0); p.closePath(); }), '#6e3e22', LO);
    dot(x, 0.05, -0.12, 0.015, GOLD);
    for (const wx of [-0.27, 0.15]) { paper(x, rect(wx, -0.42, 0.12, 0.12), '#ffd98a', LO); x.strokeStyle = WHITE; x.lineWidth = 0.02; x.strokeRect(wx, -0.42, 0.12, 0.12); x.beginPath(); x.moveTo(wx + 0.06, -0.42); x.lineTo(wx + 0.06, -0.3); x.moveTo(wx, -0.36); x.lineTo(wx + 0.12, -0.36); x.stroke(); }
    x.strokeStyle = WHITE; x.lineWidth = 0.02; x.lineJoin = 'round';
    x.beginPath(); for (let i = 0; i <= 8; i++) x.lineTo(-0.36 + i * 0.09, i % 2 ? -0.03 : -0.08); x.stroke();
    // candy cane posts
    for (const s of [-1, 1]) { line(x, WHITE, 0.035, [[s * 0.44, 0], [s * 0.44, -0.2]]); x.save(); x.setLineDash([0.025, 0.025]); line(x, '#d8304a', 0.035, [[s * 0.44, 0], [s * 0.44, -0.2]], 'butt'); x.restore(); }
  },
  pudding(x) {
    paper(x, ell(0, -0.07, 0.56, 0.07), WHITE, SH);
    paper(x, P((p) => { p.moveTo(-0.44, -0.12); p.bezierCurveTo(-0.5, -0.9, 0.5, -0.9, 0.44, -0.12); p.quadraticCurveTo(0, -0.04, -0.44, -0.12); p.closePath(); }), '#5a3426', SH);
    x.fillStyle = '#3a2018';
    for (const [cx, cy] of [[-0.2, -0.3], [0.1, -0.22], [0.25, -0.38], [-0.05, -0.4], [-0.3, -0.18], [0.3, -0.18]]) x.fill(circle(cx, cy, 0.025));
    paper(x, P((p) => {
      p.moveTo(-0.33, -0.55); p.bezierCurveTo(-0.25, -0.78, 0.25, -0.78, 0.33, -0.55);
      p.quadraticCurveTo(0.3, -0.42, 0.26, -0.5); p.quadraticCurveTo(0.2, -0.56, 0.14, -0.48);
      p.quadraticCurveTo(0.1, -0.38, 0.05, -0.48); p.quadraticCurveTo(-0.02, -0.56, -0.08, -0.5);
      p.quadraticCurveTo(-0.14, -0.42, -0.18, -0.52); p.quadraticCurveTo(-0.26, -0.58, -0.33, -0.55); p.closePath();
    }), '#f6ecd0', LO);
    sprig(x, 0, -0.75, 1.3);
  },
  mincepie(x) {
    paper(x, poly([-0.42, -0.42], [0.42, -0.42], [0.34, 0], [-0.34, 0]), '#cfc9cf', SH);
    x.strokeStyle = 'rgba(255,255,255,0.6)'; x.lineWidth = 0.02;
    for (let i = 0; i < 9; i++) { const t = -0.36 + i * 0.09; x.beginPath(); x.moveTo(t * 1.12, -0.4); x.lineTo(t * 0.92, -0.02); x.stroke(); }
    paper(x, ell(0, -0.46, 0.46, 0.2), '#e3ab5f', SH);
    x.fillStyle = 'rgba(255, 240, 210, 0.35)'; x.fill(ell(-0.1, -0.52, 0.25, 0.08));
    paper(x, starPath(0, -0.47, 0.16, 0.45), '#6a2e2a', NO);
    x.fillStyle = WHITE;
    for (const [cx, cy] of [[-0.3, -0.5], [0.28, -0.44], [0.2, -0.56], [-0.18, -0.38], [0.05, -0.62], [-0.05, -0.33]]) x.fill(circle(cx, cy, 0.012));
  },
  cocoa(x) {
    x.strokeStyle = 'rgba(255,255,255,0.55)'; x.lineWidth = 0.025; x.lineCap = 'round';
    for (const sx of [-0.1, 0.08]) { x.beginPath(); x.moveTo(sx, -0.78); x.bezierCurveTo(sx - 0.08, -0.86, sx + 0.08, -0.92, sx, -1.0); x.stroke(); }
    x.lineWidth = 0.07; x.strokeStyle = '#c23a55'; x.beginPath(); x.arc(0.3, -0.38, 0.12, -0.5 * Math.PI, 0.5 * Math.PI); x.stroke();
    paper(x, rr(-0.3, -0.62, 0.6, 0.62, 0.08), RED, SH);
    x.fillStyle = WHITE; for (let i = 0; i < 4; i++) x.fill(starPath(-0.16 + i * 0.11, -0.3, 0.035, 0.45));
    paper(x, P((p) => { for (const [cx, cy, r] of [[-0.2, -0.64, 0.1], [-0.06, -0.7, 0.12], [0.1, -0.68, 0.11], [0.22, -0.63, 0.09]]) p.arc(cx, cy, r, 0, TAU); }), WHITE, LO);
    for (const [cx, cy, c] of [[-0.1, -0.76, '#f6c6d4'], [0.06, -0.79, WHITE], [0.17, -0.72, '#f6c6d4']]) paper(x, rr(cx - 0.04, cy - 0.04, 0.08, 0.08, 0.015), c, LO);
    // a candy cane stirrer
    line(x, WHITE, 0.04, [[-0.22, -0.66], [-0.3, -0.9]]);
    x.save(); x.setLineDash([0.03, 0.03]); line(x, '#d8304a', 0.04, [[-0.22, -0.66], [-0.3, -0.9]], 'butt'); x.restore();
  },
  milkcookies(x) {
    paper(x, ell(0.1, -0.04, 0.52, 0.05), WHITE, SH);
    paper(x, poly([-0.48, -0.62], [-0.2, -0.62], [-0.23, 0], [-0.45, 0]), 'rgba(230, 240, 255, 0.55)', SH);
    paper(x, poly([-0.465, -0.46], [-0.215, -0.46], [-0.23, 0], [-0.45, 0]), WHITE, NO);
    x.strokeStyle = 'rgba(255,255,255,0.8)'; x.lineWidth = 0.02; x.beginPath(); x.moveTo(-0.44, -0.58); x.lineTo(-0.42, -0.08); x.stroke();
    for (const [cx, cy] of [[0.16, -0.1], [0.24, -0.2], [0.12, -0.3]]) {
      paper(x, ell(cx, cy, 0.24, 0.08), '#d9a05e', SH);
      x.fillStyle = '#5a3426';
      for (const [dx, dy] of [[-0.12, -0.01], [-0.02, 0.02], [0.08, -0.02], [0.14, 0.02], [0.02, -0.04]]) x.fill(circle(cx + dx, cy + dy, 0.017));
    }
  },
  mulled(x) {
    const glass = 'rgba(225, 235, 255, 0.5)';
    paper(x, ell(0, -0.03, 0.22, 0.035), glass, LO);
    line(x, 'rgba(225, 235, 255, 0.8)', 0.035, [[0, -0.04], [0, -0.42]]);
    paper(x, P((p) => { p.moveTo(-0.26, -0.92); p.lineTo(0.26, -0.92); p.quadraticCurveTo(0.28, -0.4, 0, -0.4); p.quadraticCurveTo(-0.28, -0.4, -0.26, -0.92); p.closePath(); }), glass, SH);
    paper(x, P((p) => { p.moveTo(-0.25, -0.72); p.lineTo(0.25, -0.72); p.quadraticCurveTo(0.26, -0.42, 0, -0.42); p.quadraticCurveTo(-0.26, -0.42, -0.25, -0.72); p.closePath(); }), '#8e1f36', NO);
    x.fillStyle = 'rgba(255,255,255,0.4)'; x.fill(ell(-0.15, -0.66, 0.03, 0.15, 0.1));
    // an orange slice on the rim, a cinnamon stick, a star anise
    paper(x, circle(0.24, -0.9, 0.12), '#f39a3a', LO);
    paper(x, circle(0.24, -0.9, 0.09), '#fbc56a', NO);
    x.strokeStyle = '#f39a3a'; x.lineWidth = 0.01;
    for (let i = 0; i < 6; i++) { const a = i * TAU / 6; x.beginPath(); x.moveTo(0.24, -0.9); x.lineTo(0.24 + Math.cos(a) * 0.085, -0.9 + Math.sin(a) * 0.085); x.stroke(); }
    line(x, '#8a4a2a', 0.05, [[-0.12, -0.74], [-0.2, -1.0]]);
    paper(x, starPath(-0.08, -0.8, 0.07, 0.4, 8), '#6a3a22', LO);
  },
  fizz(x) {
    for (const [bx, by, r] of [[0.08, -1.05, 0.02], [-0.06, -1.12, 0.015], [0.03, -1.2, 0.025], [0.12, -1.16, 0.012]]) dot(x, bx, by, r, 'rgba(255, 240, 190, 0.85)');
    paper(x, P((p) => { p.moveTo(-0.15, 0); p.lineTo(-0.15, -0.48); p.quadraticCurveTo(-0.15, -0.62, -0.06, -0.7); p.lineTo(-0.06, -0.9); p.lineTo(0.06, -0.9); p.lineTo(0.06, -0.7); p.quadraticCurveTo(0.15, -0.62, 0.15, -0.48); p.lineTo(0.15, 0); p.closePath(); }), '#24503c', SH);
    paper(x, P((p) => { p.moveTo(-0.07, -0.72); p.lineTo(-0.07, -0.98); p.lineTo(0.07, -0.98); p.lineTo(0.07, -0.72); p.closePath(); }), GOLD, LO);
    paper(x, rr(-0.13, -0.42, 0.26, 0.2, 0.02), CREAM, NO);
    paper(x, starPath(0, -0.32, 0.06), GOLD_2, NO);
    x.fillStyle = 'rgba(255,255,255,0.22)'; x.fillRect(-0.12, -0.5, 0.035, 0.46);
    paper(x, ell(-0.07, -0.7, 0.07, 0.035, -0.5), RED, LO);
    paper(x, ell(0.07, -0.7, 0.07, 0.035, 0.5), RED, LO);
  },
  turkey(x) {
    paper(x, ell(0, -0.08, 0.5, 0.08), WHITE, SH);
    for (const [cx, c] of [[-0.42, GREEN_2], [0.42, GREEN_2]]) paper(x, ell(cx, -0.14, 0.1, 0.05), c, LO);
    for (const [cx, cy] of [[-0.44, -0.18], [0.44, -0.18], [0.36, -0.16]]) dot(x, cx, cy, 0.025, '#d23a4a');
    for (const s of [-1, 1]) {
      paper(x, ell(s * 0.26, -0.3, 0.13, 0.08, -s * 0.6), '#b0652e', SH);
      line(x, CREAM, 0.04, [[s * 0.34, -0.38], [s * 0.42, -0.46]]);
      for (const a of [-0.6, 0, 0.6]) paper(x, ell(s * 0.44 + Math.cos(a) * 0.02, -0.48 + Math.sin(a) * 0.02, 0.03, 0.02, a), WHITE, NO);
    }
    paper(x, P((p) => { p.moveTo(-0.34, -0.14); p.bezierCurveTo(-0.38, -0.62, 0.38, -0.62, 0.34, -0.14); p.closePath(); }), '#c27434', SH);
    x.fillStyle = 'rgba(255, 220, 160, 0.35)'; x.fill(ell(-0.08, -0.38, 0.14, 0.05, -0.2));
  },

  // ----- decorations -----
  bauble(x) {
    paper(x, circle(0, -0.42, 0.42), '#c8324e', SH);
    x.save(); x.clip(circle(0, -0.42, 0.42));
    x.fillStyle = GOLD; x.fill(P((p) => { p.moveTo(-0.45, -0.5); for (let i = 0; i <= 9; i++) p.lineTo(-0.45 + i * 0.1, i % 2 ? -0.42 : -0.52); p.lineTo(0.45, -0.38); for (let i = 9; i >= 0; i--) p.lineTo(-0.45 + i * 0.1, i % 2 ? -0.3 : -0.4); p.closePath(); }));
    x.fillStyle = WHITE; for (const [cx, cy] of [[-0.2, -0.65], [0.15, -0.7], [0, -0.2], [-0.22, -0.18], [0.24, -0.2]]) x.fill(starPath(cx, cy, 0.04, 0.45));
    x.restore();
    x.fillStyle = 'rgba(255,255,255,0.35)'; x.fill(ell(-0.18, -0.6, 0.07, 0.13, 0.6));
    paper(x, rr(-0.1, -0.9, 0.2, 0.08, 0.02), GOLD_2, LO);
    x.strokeStyle = GOLD_2; x.lineWidth = 0.025; x.beginPath(); x.arc(0, -0.94, 0.05, Math.PI, 0); x.stroke();
  },
  bells(x) {
    const bell = (cx, rot) => {
      x.save(); x.translate(cx, -0.12); x.rotate(rot);
      paper(x, circle(0, 0.02, 0.05), GOLD_2, LO);
      paper(x, P((p) => { p.moveTo(-0.22, 0); p.quadraticCurveTo(-0.17, -0.1, -0.16, -0.36); p.quadraticCurveTo(0, -0.58, 0.16, -0.36); p.quadraticCurveTo(0.17, -0.1, 0.22, 0); p.closePath(); }), GOLD, SH);
      paper(x, rr(-0.23, -0.04, 0.46, 0.05, 0.025), GOLD_2, NO);
      x.fillStyle = 'rgba(255,255,255,0.4)'; x.fill(ell(-0.08, -0.3, 0.03, 0.12, 0.2));
      x.restore();
    };
    bell(-0.2, 0.3); bell(0.2, -0.3);
    for (const s of [-1, 1]) paper(x, ell(s * 0.12, -0.72, 0.13, 0.07, s * 0.5), RED, SH);
    for (const s of [-1, 1]) paper(x, poly([s * 0.02, -0.68], [s * 0.1, -0.5], [s * 0.16, -0.52], [s * 0.05, -0.68]), RED_2, LO);
    paper(x, circle(0, -0.7, 0.05), DEEP, LO);
    sprig(x, 0, -0.84, 0.9);
  },
  wreath(x) {
    const ring = P((p) => { p.arc(0, -0.5, 0.48, 0, TAU); p.moveTo(0.24, -0.5); p.arc(0, -0.5, 0.24, 0, TAU, true); });
    paper(x, ring, '#2f6b4a', SH);
    for (let i = 0; i < 22; i++) {
      const a = i * TAU / 22, r = i % 2 ? 0.42 : 0.31;
      paper(x, ell(Math.cos(a) * r, -0.5 + Math.sin(a) * r, 0.1, 0.045, a + 1.2), i % 3 ? GREEN : GREEN_2, NO);
    }
    for (let i = 0; i < 9; i++) { const a = i * TAU / 9 + 0.3; dot(x, Math.cos(a) * 0.37, -0.5 + Math.sin(a) * 0.37, 0.035, '#d23a4a'); }
    for (const s of [-1, 1]) paper(x, poly([s * 0.03, -0.12], [s * 0.1, 0.0], [s * 0.16, -0.02], [s * 0.06, -0.12]), RED_2, LO);
    for (const s of [-1, 1]) paper(x, ell(s * 0.12, -0.16, 0.12, 0.07, s * 0.4), RED, SH);
    paper(x, circle(0, -0.14, 0.05), DEEP, LO);
  },
  mistletoe(x) {
    paper(x, rr(-0.06, -1.0, 0.12, 0.08, 0.02), RED, LO);
    line(x, '#6f8a4a', 0.025, [[0, -0.93], [0, -0.55]]);
    line(x, '#6f8a4a', 0.02, [[0, -0.75], [-0.25, -0.45]]);
    line(x, '#6f8a4a', 0.02, [[0, -0.7], [0.27, -0.42]]);
    const leaf = (cx, cy, rot) => paper(x, ell(cx, cy, 0.17, 0.06, rot), '#8fb06a', LO);
    leaf(-0.25, -0.38, 1.0); leaf(-0.36, -0.5, 2.6); leaf(0.27, -0.35, 2.1); leaf(0.38, -0.5, 0.5); leaf(-0.1, -0.5, 1.4); leaf(0.12, -0.52, 1.8); leaf(0, -0.2, 1.57);
    for (const [cx, cy] of [[0, -0.55], [-0.04, -0.5], [0.04, -0.52], [-0.24, -0.45], [0.27, -0.42], [0.31, -0.46]]) { paper(x, circle(cx, cy, 0.035), WHITE, LO); dot(x, cx + 0.01, cy - 0.01, 0.01, '#d0d8e0'); }
  },
  candle(x) {
    glow(x, 0, -0.88, 0.45, '255, 200, 110', 0.55);
    paper(x, ell(0, -0.05, 0.3, 0.06), GOLD_2, SH);
    paper(x, rr(-0.1, -0.12, 0.2, 0.06, 0.02), GOLD_2, LO);
    paper(x, rect(-0.12, -0.72, 0.24, 0.62), RED, SH);
    paper(x, P((p) => { p.moveTo(-0.12, -0.72); p.lineTo(0.12, -0.72); p.lineTo(0.12, -0.6); p.quadraticCurveTo(0.08, -0.5, 0.06, -0.6); p.quadraticCurveTo(0.02, -0.66, -0.02, -0.58); p.quadraticCurveTo(-0.05, -0.44, -0.08, -0.6); p.lineTo(-0.12, -0.62); p.closePath(); }), '#f6ecd8', NO);
    line(x, INK, 0.015, [[0, -0.72], [0, -0.77]]);
    paper(x, P((p) => { p.moveTo(0, -1.0); p.quadraticCurveTo(0.08, -0.84, 0, -0.76); p.quadraticCurveTo(-0.08, -0.84, 0, -1.0); }), '#ffc34d', NO);
    paper(x, P((p) => { p.moveTo(0, -0.92); p.quadraticCurveTo(0.04, -0.82, 0, -0.78); p.quadraticCurveTo(-0.04, -0.82, 0, -0.92); }), '#fff3c4', NO);
    sprig(x, -0.18, -0.1, 0.9);
  },
  bow(x) {
    for (const s of [-1, 1]) paper(x, poly([s * 0.04, -0.4], [s * 0.18, 0], [s * 0.26, -0.04], [s * 0.3, 0.0], [s * 0.14, -0.4]), RED_2, SH);
    for (const s of [-1, 1]) paper(x, P((p) => { p.moveTo(0, -0.5); p.bezierCurveTo(s * 0.2, -1.05, s * 0.75, -0.85, s * 0.6, -0.5); p.bezierCurveTo(s * 0.5, -0.3, s * 0.2, -0.38, 0, -0.5); p.closePath(); }), RED, SH);
    for (const s of [-1, 1]) { x.fillStyle = DEEP; x.fill(ell(s * 0.22, -0.55, 0.1, 0.05, s * 0.5)); }
    paper(x, rr(-0.09, -0.6, 0.18, 0.2, 0.06), DEEP, LO);
    x.fillStyle = 'rgba(255,255,255,0.25)'; x.fill(ell(-0.36, -0.72, 0.1, 0.03, 0.4)); x.fill(ell(0.36, -0.72, 0.1, 0.03, -0.4));
  },
  lights(x) {
    const W = 1.55, sag = 0.35, top = -0.85;
    const at = (t) => [-W + t * 2 * W, top + 4 * sag * t * (1 - t)];
    x.strokeStyle = '#2f4a3a'; x.lineWidth = 0.04; x.lineCap = 'round';
    x.beginPath(); for (let i = 0; i <= 40; i++) { const [px, py] = at(i / 40); i ? x.lineTo(px, py) : x.moveTo(px, py); } x.stroke();
    const cols = [['#ff6b6b', '255, 107, 107'], ['#ffd65a', '255, 214, 90'], ['#6bd0ff', '107, 208, 255'], ['#7ee08a', '126, 224, 138'], ['#ff9ad5', '255, 154, 213']];
    for (let i = 0; i < 9; i++) {
      const t = (i + 0.5) / 9, [px, py] = at(t), [c, rgb] = cols[i % cols.length];
      glow(x, px, py + 0.2, 0.28, rgb, 0.4);
      paper(x, rect(px - 0.04, py, 0.08, 0.07), '#3a4a42', NO);
      paper(x, ell(px, py + 0.17, 0.075, 0.12), c, LO);
      x.fillStyle = 'rgba(255,255,255,0.5)'; x.fill(ell(px - 0.025, py + 0.14, 0.02, 0.045));
    }
  },
  poinsettia(x) {
    for (let i = 0; i < 5; i++) { const a = i * TAU / 5 + 0.3; paper(x, ell(Math.cos(a) * 0.28, -0.5 + Math.sin(a) * 0.28, 0.24, 0.08, a), GREEN, SH); }
    for (let i = 0; i < 6; i++) { const a = i * TAU / 6 - Math.PI / 2; paper(x, P((p) => { p.moveTo(0, -0.5); p.quadraticCurveTo(Math.cos(a - 0.4) * 0.3, -0.5 + Math.sin(a - 0.4) * 0.3, Math.cos(a) * 0.46, -0.5 + Math.sin(a) * 0.46); p.quadraticCurveTo(Math.cos(a + 0.4) * 0.3, -0.5 + Math.sin(a + 0.4) * 0.3, 0, -0.5); }), RED, SH); }
    for (let i = 0; i < 6; i++) { const a = i * TAU / 6; paper(x, ell(Math.cos(a) * 0.17, -0.5 + Math.sin(a) * 0.17, 0.14, 0.055, a), RED_2, LO); }
    x.strokeStyle = 'rgba(120, 20, 40, 0.35)'; x.lineWidth = 0.012;
    for (let i = 0; i < 6; i++) { const a = i * TAU / 6 - Math.PI / 2; x.beginPath(); x.moveTo(0, -0.5); x.lineTo(Math.cos(a) * 0.4, -0.5 + Math.sin(a) * 0.4); x.stroke(); }
    for (const [cx, cy] of [[0, -0.5], [-0.04, -0.53], [0.04, -0.52], [0.01, -0.46], [-0.03, -0.47]]) paper(x, circle(cx, cy, 0.026), GOLD, LO);
  },
  snowflake(x) {
    x.save();
    x.translate(0, -0.5);
    x.shadowColor = 'rgba(60, 70, 140, 0.35)'; x.shadowBlur = 0.04 * (x.getTransform().d || 1); x.shadowOffsetY = 0.015 * (x.getTransform().d || 1);
    x.strokeStyle = WHITE; x.lineWidth = 0.05; x.lineCap = 'round';
    x.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = i * TAU / 6, c = Math.cos(a), s = Math.sin(a);
      const pt = (u, v) => [c * u - s * v, s * u + c * v];
      const seg = (a1, a2) => { x.moveTo(...pt(...a1)); x.lineTo(...pt(...a2)); };
      seg([0, 0], [0.46, 0]);
      seg([0.2, 0], [0.3, 0.1]); seg([0.2, 0], [0.3, -0.1]);
      seg([0.32, 0], [0.4, 0.07]); seg([0.32, 0], [0.4, -0.07]);
    }
    x.stroke();
    x.restore();
    dot(x, 0, -0.5, 0.06, WHITE);
  },
  cracker(x) {
    const body = (x0, w, c) => paper(x, rr(x0, -0.72, w, 0.44, 0.06), c, SH);
    for (const s of [-1, 1]) {
      paper(x, P((p) => { p.moveTo(s * 0.92, -0.85); p.lineTo(s * 0.92, -0.15); for (let i = 0; i < 6; i++) p.lineTo(s * (i % 2 ? 0.92 : 0.86), -0.15 - (i + 1) * 0.1167); p.closePath(); }), GOLD, NO);
      body(s > 0 ? 0.56 : -0.88, 0.32, RED_2);
      paper(x, poly([s * 0.42, -0.62], [s * 0.58, -0.7], [s * 0.58, -0.3], [s * 0.42, -0.38]), RED, LO);
    }
    body(-0.44, 0.88, RED);
    for (const bx of [-0.36, 0.3]) paper(x, rect(bx, -0.72, 0.06, 0.44), GOLD, NO);
    paper(x, starPath(0, -0.5, 0.13), GOLD, LO);
    x.fillStyle = 'rgba(255,255,255,0.22)'; x.fillRect(-0.44, -0.68, 0.88, 0.06);
  },

  // ----- toys and fun -----
  teddy(x) {
    const fur = '#a86f45', pale = '#e2bd94';
    for (const s of [-1, 1]) paper(x, ell(s * 0.2, -0.1, 0.13, 0.1), fur, SH);
    for (const s of [-1, 1]) paper(x, ell(s * 0.2, -0.1, 0.07, 0.06), pale, NO);
    for (const s of [-1, 1]) paper(x, ell(s * 0.27, -0.38, 0.08, 0.15, s * 0.6), fur, SH);
    paper(x, ell(0, -0.32, 0.24, 0.27), fur, SH);
    paper(x, ell(0, -0.28, 0.14, 0.16), pale, NO);
    for (const s of [-1, 1]) { paper(x, circle(s * 0.16, -0.86, 0.08), fur, LO); dot(x, s * 0.16, -0.86, 0.045, pale); }
    paper(x, circle(0, -0.7, 0.2), fur, SH);
    paper(x, ell(0, -0.63, 0.09, 0.07), pale, NO);
    dot(x, 0, -0.66, 0.025, INK); eyes(x, 0, -0.74, 0.07, 0.02); smile(x, 0, -0.63, 0.03, 0.012);
    for (const s of [-1, 1]) paper(x, poly([0, -0.52], [s * 0.12, -0.58], [s * 0.12, -0.46]), RED, LO);
    paper(x, circle(0, -0.52, 0.03), DEEP, LO);
  },
  train(x) {
    for (const wx of [-0.5, -0.18, 0.18, 0.5]) { paper(x, circle(wx, -0.14, 0.13), GOLD, SH); dot(x, wx, -0.14, 0.04, INK); }
    paper(x, rr(-0.66, -0.34, 1.3, 0.14, 0.03), INK, LO);
    paper(x, rr(-0.1, -0.62, 0.64, 0.3, 0.12), GREEN, SH);
    for (const bx of [0.08, 0.3]) paper(x, rect(bx, -0.62, 0.04, 0.3), GOLD, NO);
    paper(x, rect(-0.64, -0.82, 0.5, 0.5), RED, SH);
    paper(x, rr(-0.7, -0.88, 0.62, 0.08, 0.03), INK, LO);
    paper(x, rr(-0.56, -0.74, 0.18, 0.16, 0.03), '#ffe3a0', LO);
    paper(x, poly([0.32, -0.62], [0.46, -0.62], [0.5, -0.9], [0.28, -0.9]), INK, SH);
    paper(x, poly([0.54, -0.2], [0.54, -0.42], [0.66, -0.2]), RED, LO);
    for (const [px, py, r] of [[0.42, -0.98, 0.06], [0.33, -1.05, 0.045], [0.24, -1.1, 0.035]]) paper(x, circle(px, py, r), 'rgba(255,255,255,0.85)', LO);
  },
  rockinghorse(x) {
    x.strokeStyle = WOOD; x.lineWidth = 0.06; x.lineCap = 'round';
    x.beginPath(); x.arc(0, -1.2, 1.18, 0.3 * Math.PI, 0.7 * Math.PI); x.stroke();
    line(x, '#a8754e', 0.05, [[-0.32, -0.12], [-0.22, -0.42]]);
    line(x, '#a8754e', 0.05, [[0.3, -0.12], [0.22, -0.42]]);
    line(x, '#a8754e', 0.05, [[-0.18, -0.06], [-0.12, -0.42]]);
    line(x, '#a8754e', 0.05, [[0.16, -0.06], [0.12, -0.42]]);
    paper(x, ell(0, -0.5, 0.3, 0.13), WHITE, SH);
    x.fillStyle = 'rgba(150, 140, 200, 0.25)'; for (const [cx, cy] of [[-0.15, -0.52], [0.05, -0.47], [0.18, -0.55]]) x.fill(circle(cx, cy, 0.03));
    paper(x, poly([0.18, -0.55], [0.28, -0.86], [0.46, -0.78], [0.5, -0.7], [0.34, -0.66], [0.3, -0.5]), WHITE, SH);
    paper(x, P((p) => { p.moveTo(0.26, -0.88); p.quadraticCurveTo(0.1, -0.8, 0.12, -0.56); p.quadraticCurveTo(0.2, -0.7, 0.28, -0.82); p.closePath(); }), '#c8453e', LO);
    line(x, '#c8453e', 0.05, [[-0.28, -0.52], [-0.42, -0.4]]);
    paper(x, rr(-0.12, -0.64, 0.24, 0.08, 0.03), '#c8453e', LO);
    line(x, GOLD, 0.015, [[0.46, -0.72], [0.2, -0.62]]);
    dot(x, 0.38, -0.8, 0.018, INK);
  },
  drum(x) {
    for (const s of [-1, 1]) { line(x, '#d9b27a', 0.04, [[s * 0.05, -0.75], [s * 0.42, -1.0]]); dot(x, s * 0.43, -1.0, 0.04, WHITE); }
    paper(x, P((p) => { p.moveTo(-0.42, -0.65); p.lineTo(-0.42, -0.12); p.ellipse(0, -0.12, 0.42, 0.11, 0, Math.PI, 0, true); p.lineTo(0.42, -0.65); p.closePath(); }), RED, SH);
    x.strokeStyle = GOLD; x.lineWidth = 0.025; x.lineJoin = 'round';
    x.beginPath(); for (let i = 0; i <= 8; i++) { const px = -0.4 + i * 0.1; x.lineTo(px, i % 2 ? -0.18 : -0.6); } x.stroke();
    for (const yy of [-0.62, -0.12]) paper(x, P((p) => p.ellipse(0, yy, 0.43, 0.11, 0, 0, Math.PI)), '#2f6b8a', NO);
    paper(x, ell(0, -0.65, 0.42, 0.11), '#f6ecd8', LO);
  },
  skates(x) {
    x.strokeStyle = '#b8c0d0'; x.lineWidth = 0.04; x.lineCap = 'round';
    x.beginPath(); x.moveTo(-0.46, -0.04); x.lineTo(0.38, -0.04); x.quadraticCurveTo(0.54, -0.04, 0.5, -0.18); x.stroke();
    for (const lx of [-0.3, 0.22]) line(x, '#b8c0d0', 0.035, [[lx, -0.04], [lx, -0.14]]);
    paper(x, P((p) => { p.moveTo(-0.42, -0.14); p.lineTo(-0.36, -0.98); p.lineTo(-0.04, -0.98); p.lineTo(-0.02, -0.5); p.quadraticCurveTo(0.42, -0.42, 0.42, -0.24); p.lineTo(0.42, -0.14); p.closePath(); }), WHITE, SH);
    paper(x, rr(-0.46, -0.2, 0.92, 0.07, 0.02), '#c9b9a8', LO);
    x.strokeStyle = '#c8453e'; x.lineWidth = 0.02;
    for (let i = 0; i < 5; i++) { const yy = -0.86 + i * 0.1; x.beginPath(); x.moveTo(-0.08, yy); x.lineTo(0.02, yy - 0.05); x.stroke(); }
    paper(x, rr(-0.38, -1.0, 0.36, 0.1, 0.04), RED, LO);
    for (const [px, py] of [[-0.3, -1.04], [-0.18, -1.06]]) paper(x, circle(px, py, 0.05), WHITE, LO);
  },
  mitten(x) {
    paper(x, P((p) => { p.moveTo(-0.3, -0.24); p.lineTo(-0.34, -0.7); p.quadraticCurveTo(-0.32, -1.0, 0, -1.0); p.quadraticCurveTo(0.3, -1.0, 0.3, -0.7); p.lineTo(0.28, -0.6); p.quadraticCurveTo(0.48, -0.66, 0.46, -0.5); p.lineTo(0.28, -0.36); p.lineTo(0.3, -0.24); p.closePath(); }), RED, SH);
    x.fillStyle = WHITE; x.fill(starPath(-0.02, -0.66, 0.12, 0.42, 6));
    for (const [cx, cy] of [[-0.18, -0.44], [0.12, -0.42], [-0.18, -0.84], [0.16, -0.86]]) x.fill(circle(cx, cy, 0.025));
    paper(x, rr(-0.36, -0.26, 0.7, 0.26, 0.08), WHITE, LO);
    x.fillStyle = 'rgba(150, 140, 200, 0.2)'; for (let i = 0; i < 6; i++) x.fillRect(-0.3 + i * 0.11, -0.24, 0.04, 0.22);
  },
  jumper(x) {
    paper(x, P((p) => { p.moveTo(-0.32, -0.88); p.lineTo(-0.6, -0.68); p.lineTo(-0.56, -0.2); p.lineTo(-0.38, -0.2); p.lineTo(-0.38, -0.02); p.lineTo(0.38, -0.02); p.lineTo(0.38, -0.2); p.lineTo(0.56, -0.2); p.lineTo(0.6, -0.68); p.lineTo(0.32, -0.88); p.quadraticCurveTo(0, -0.74, -0.32, -0.88); p.closePath(); }), GREEN, SH);
    x.save();
    x.clip(rect(-0.62, -0.9, 1.24, 0.9));
    x.fillStyle = WHITE; x.strokeStyle = WHITE; x.lineWidth = 0.025;
    x.beginPath(); for (let i = 0; i <= 12; i++) x.lineTo(-0.38 + i * 0.0633, i % 2 ? -0.62 : -0.68); x.stroke();
    x.beginPath(); for (let i = 0; i <= 12; i++) x.lineTo(-0.38 + i * 0.0633, i % 2 ? -0.12 : -0.18); x.stroke();
    x.restore();
    paper(x, poly([0, -0.58], [0.14, -0.3], [-0.14, -0.3]), WHITE, NO);
    paper(x, poly([0, -0.5], [0.09, -0.36], [-0.09, -0.36]), RED, NO);
    paper(x, starPath(0, -0.58, 0.04), GOLD, NO);
    for (const [cx, cy] of [[-0.24, -0.46], [0.24, -0.46], [-0.26, -0.28], [0.26, -0.28]]) dot(x, cx, cy, 0.02, RED);
    paper(x, rr(-0.38, -0.08, 0.76, 0.07, 0.02), RED, NO);
    for (const s of [-1, 1]) paper(x, rr(s > 0 ? 0.38 : -0.56, -0.26, 0.18, 0.06, 0.02), RED, NO);
    paper(x, P((p) => { p.moveTo(-0.32, -0.88); p.quadraticCurveTo(0, -0.74, 0.32, -0.88); p.quadraticCurveTo(0, -0.66, -0.32, -0.88); }), RED, NO);
  },
  igloo(x) {
    // drawn half size, then doubled: a dome one unit high is two wide
    x.save(); x.scale(2, 2);
    paper(x, P((p) => { p.moveTo(-0.5, 0); p.arc(0, 0, 0.5, Math.PI, 0); p.closePath(); }), WHITE, SH);
    x.save(); x.clip(P((p) => { p.moveTo(-0.5, 0); p.arc(0, 0, 0.5, Math.PI, 0); p.closePath(); }));
    x.strokeStyle = 'rgba(140, 150, 200, 0.45)'; x.lineWidth = 0.015;
    for (const yy of [-0.12, -0.24, -0.35, -0.44]) { x.beginPath(); x.moveTo(-0.5, yy); x.lineTo(0.5, yy); x.stroke(); }
    for (let row = 0; row < 4; row++) for (let i = -4; i <= 4; i++) { const bx = i * 0.14 + (row % 2) * 0.07, y0 = -row * 0.12; x.beginPath(); x.moveTo(bx, y0); x.lineTo(bx, y0 - 0.12); x.stroke(); }
    x.fillStyle = 'rgba(150, 140, 200, 0.18)'; x.fillRect(-0.5, -0.5, 0.25, 0.5);
    x.restore();
    paper(x, P((p) => { p.moveTo(0.12, 0); p.lineTo(0.12, -0.12); p.arc(0.27, -0.12, 0.15, Math.PI, 0); p.lineTo(0.42, 0); p.closePath(); }), WHITE, SH);
    paper(x, P((p) => { p.moveTo(0.17, 0); p.lineTo(0.17, -0.1); p.arc(0.27, -0.1, 0.1, Math.PI, 0); p.lineTo(0.37, 0); p.closePath(); }), '#3a3560', NO);
    glow(x, 0.27, -0.06, 0.16, '255, 200, 120', 0.4);
    x.restore();
  },
  santahat(x) {
    paper(x, P((p) => { p.moveTo(-0.5, -0.22); p.quadraticCurveTo(-0.3, -1.0, 0.25, -0.95); p.quadraticCurveTo(0.55, -0.9, 0.58, -0.6); p.quadraticCurveTo(0.42, -0.7, 0.3, -0.62); p.quadraticCurveTo(0.42, -0.4, 0.46, -0.22); p.closePath(); }), RED, SH);
    x.fillStyle = 'rgba(0,0,0,0.1)'; x.fill(P((p) => { p.moveTo(0.25, -0.95); p.quadraticCurveTo(0.55, -0.9, 0.58, -0.6); p.quadraticCurveTo(0.42, -0.7, 0.3, -0.62); p.closePath(); }));
    paper(x, rr(-0.56, -0.28, 1.08, 0.28, 0.14), WHITE, SH);
    paper(x, circle(0.6, -0.56, 0.12), WHITE, SH);
    x.fillStyle = 'rgba(150, 140, 200, 0.2)'; for (let i = 0; i < 7; i++) x.fill(circle(-0.44 + i * 0.15, -0.12, 0.035));
  },
  antlers(x) {
    x.strokeStyle = '#7a4f30'; x.lineWidth = 0.07; x.lineCap = 'round'; x.lineJoin = 'round';
    for (const s of [-1, 1]) {
      x.beginPath(); x.moveTo(s * 0.22, -0.2); x.quadraticCurveTo(s * 0.32, -0.6, s * 0.2, -0.96);
      x.moveTo(s * 0.27, -0.5); x.lineTo(s * 0.5, -0.72); x.moveTo(s * 0.4, -0.62); x.lineTo(s * 0.44, -0.92);
      x.moveTo(s * 0.27, -0.72); x.lineTo(s * 0.06, -0.86); x.stroke();
    }
    x.strokeStyle = INK; x.lineWidth = 0.05; x.beginPath(); x.arc(0, 0.35, 0.6, 1.2 * Math.PI, 1.8 * Math.PI); x.stroke();
    for (const s of [-1, 1]) { paper(x, ell(s * 0.36, -0.22, 0.1, 0.05, -s * 0.6), '#b77f55', LO); }
    for (const s of [-1, 1]) paper(x, circle(s * 0.2, -0.2, 0.055), GOLD, LO);
    sprig(x, 0, -0.24, 0.8);
  },
  sparkle(x) {
    const twinkle = (cx, cy, r) => {
      glow(x, cx, cy, r * 2.2, '255, 230, 150', 0.5);
      paper(x, P((p) => { p.moveTo(cx, cy - r); p.quadraticCurveTo(cx, cy, cx + r * 0.7, cy); p.quadraticCurveTo(cx, cy, cx, cy + r); p.quadraticCurveTo(cx, cy, cx - r * 0.7, cy); p.quadraticCurveTo(cx, cy, cx, cy - r); }), '#fff1b8', NO);
    };
    twinkle(-0.15, -0.55, 0.42); twinkle(0.3, -0.78, 0.2); twinkle(0.32, -0.25, 0.14); twinkle(-0.4, -0.14, 0.1);
  },

  // ----- words -----
  merry(x) {
    for (const s of [-1, 1]) paper(x, poly([s * 1.55, -0.78], [s * 2.0, -0.78], [s * 1.85, -0.5], [s * 2.0, -0.22], [s * 1.55, -0.22]), DEEP, SH);
    paper(x, P((p) => { p.moveTo(-1.7, -0.9); p.quadraticCurveTo(0, -1.08, 1.7, -0.9); p.lineTo(1.7, -0.3); p.quadraticCurveTo(0, -0.48, -1.7, -0.3); p.closePath(); }), RED, SH);
    letter(x, 'Merry Christmas', 0, -0.62, 0.56, CREAM);
  },
  hohoho(x) {
    paper(x, P((p) => { p.roundRect(-1.15, -1.0, 2.3, 0.78, 0.36); p.moveTo(-0.5, -0.3); p.lineTo(-0.7, 0); p.lineTo(-0.2, -0.3); p.closePath(); }), WHITE, SH);
    letter(x, 'Ho ho ho!', 0, -0.62, 0.42, RED, { rot: -0.04 });
  },
  joy(x) {
    glow(x, 0, -0.5, 0.9, '255, 220, 130', 0.3);
    letter(x, 'Joy', 0, -0.5, 1.0, GOLD, { stroke: DEEP, sw: 0.09, rot: -0.06 });
    paper(x, starPath(0.62, -0.88, 0.1), GOLD, LO);
    paper(x, starPath(-0.66, -0.22, 0.07), GOLD, LO);
  },
  noel(x) {
    letter(x, 'Noël', 0, -0.48, 0.95, GREEN, { stroke: WHITE, sw: 0.1, rot: -0.04 });
    for (const [cx, cy] of [[-0.55, -0.85], [-0.12, -0.92], [0.4, -0.86]]) paper(x, ell(cx, cy, 0.16, 0.05, -0.04), SNOW, LO);
  },
  letitsnow(x) {
    paper(x, P((p) => { p.moveTo(-1.6, -0.95); p.lineTo(1.45, -0.95); p.lineTo(1.65, -0.55); p.lineTo(1.45, -0.15); p.lineTo(-1.6, -0.15); p.closePath(); }), '#4f86c6', SH);
    dot(x, 1.38, -0.55, 0.06, '#2f5f96');
    letter(x, 'Let it snow', -0.1, -0.56, 0.52, WHITE);
  },
  newyear(x) {
    letter(x, 'Happy New Year', 0, -0.5, 0.62, GOLD, { stroke: INK, sw: 0.07 });
    for (const [cx, cy, r] of [[-1.65, -0.9, 0.08], [1.7, -0.25, 0.07], [1.55, -0.92, 0.05]]) paper(x, starPath(cx, cy, r), GOLD, LO);
  },
};
