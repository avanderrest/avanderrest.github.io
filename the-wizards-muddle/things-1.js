/* The Wizard's Muddle: models, part 1 of 3. See kit.js for the helpers and models.js for how
   they are finished. Each recipe builds into g, foot at y = 0, centred on x and z, front
   facing +z, filling t.w x t.h x t.d (bodies.js, in room units).

   Most recipes are traced from their 2D drawing in art.js: a `u` per drawing pixel turns
   its numbers into units (2D y runs down, so a 2D height of -40 is y = 40 * u here). */

import * as K from './kit.js';

// ---------- constants ----------
const PI = Math.PI;
const GLASS = '#dfe8f0';
const CORK = '#b98457';
const PAPER = '#f3e8cc';
const GILT = '#f6e27a';
const WHITE = '#ffffff';

// ---------- little helpers (plain math over the kit) ----------
// sample a cubic bezier into n points (2D)
function bez(p0, p1, p2, p3, n = 8) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const s = i / n, a = (1 - s) ** 3, b = 3 * (1 - s) ** 2 * s, c = 3 * (1 - s) * s * s, d = s ** 3;
    out.push([a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]]);
  }
  return out;
}
// the part of a closed 2D outline below y = top
function clipBelow(pts, top) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], ina = a[1] <= top, inb = b[1] <= top;
    if (ina) out.push(a);
    if (ina !== inb) { const k = (top - a[1]) / (b[1] - a[1]); out.push([a[0] + (b[0] - a[0]) * k, top]); }
  }
  return out;
}
// a rod (cylinder or cone) standing on `base`, leaning by rz (to -x when positive) then rx (to +z)
function rod(g, col, [x, y, z], rz, rx, len, rBot, rTop, o = {}) {
  const dx = -Math.sin(rz), dy = Math.cos(rz) * Math.cos(rx), dz = Math.cos(rz) * Math.sin(rx);
  return K.cyl(g, col, x + dx * len / 2, y + dy * len / 2, z + dz * len / 2, rTop, rBot, len, { ...o, rx, rz });
}
// a ring standing upright, facing +z; `from` is the start angle of a partial arc (0 = +x, anticlockwise)
function hoop(g, col, x, y, z, R, r, o = {}) {
  return K.torus(g, col, x, y, z, R, r, { ...o, rx: -PI / 2, ry: -(o.from || 0) });
}
// a crescent moon outline opening to the right
function crescent(R, gap = 0.7, k = 0.45, n = 12) {
  const out = [], cx = R * k;
  for (let i = 0; i <= n; i++) { const a = gap + (i / n) * (PI * 2 - gap * 2); out.push([Math.cos(a) * R, Math.sin(a) * R]); }
  const ex = Math.cos(gap) * R, ey = Math.sin(gap) * R, r2 = Math.hypot(ex - cx, ey), b = Math.atan2(ey, ex - cx);
  for (let i = 1; i < n; i++) { const a = (PI * 2 - b) - (i / n) * (PI * 2 - b * 2); out.push([cx + Math.cos(a) * r2, Math.sin(a) * r2]); }
  return out;
}
// a pointed leaf outline along x, L long and W wide
function leafPts(L, W, n = 8) {
  const out = [];
  for (let i = 0; i <= n; i++) { const s = i / n; out.push([(s - 0.5) * L, Math.sin(PI * s) * W / 2]); }
  for (let i = n - 1; i > 0; i--) { const s = i / n; out.push([(s - 0.5) * L, -Math.sin(PI * s) * W / 2]); }
  return out;
}
// a white glint (no outline)
function glint(g, x, y, z, rx, ry, rz = 0.004, turn = 0.4) {
  return K.ball(g, WHITE, x, y, z, rx, ry, rz, { ink: false, rz: turn, seg: 10 });
}
const star = (g, col, x, y, z, R, depth, o = {}) => K.slab(g, col, x, y, z, K.starPts(5, R, R * 0.45), depth, { ink: false, ...o });
const sparkle = (g, col, x, y, z, R, depth, o = {}) => K.slab(g, col, x, y, z, K.starPts(4, R, R * 0.32), depth, { ink: false, ...o });

// ---------- variant bases ----------
export const BUILD = {};
export const BASES = {
  // a round flask with a cork (potion-red, and the round potion variants)
  roundpotion(g, t, [col, deep]) {
    const r = t.w / 2, neck = t.h * 0.72;
    K.lathe(g, GLASS, 0, 0, 0, [[0, 0], [r * 0.55, 0.004], [r * 0.95, neck * 0.3], [r, neck * 0.55], [r * 0.7, neck * 0.88], [r * 0.3, neck], [r * 0.3, t.h * 0.86]], { glass: 0.3 });
    K.lathe(g, deep, 0, 0, 0, [[0, 0.01], [r * 0.5, 0.012], [r * 0.88, neck * 0.3], [r * 0.9, neck * 0.42], [0, neck * 0.42]], {});
    K.cyl(g, col, 0, neck * 0.47, 0, r * 0.84, r * 0.9, neck * 0.1, {});
    K.torus(g, '#cfdceb', 0, t.h * 0.85, 0, r * 0.31, r * 0.06, { seg: 14 });
    K.cyl(g, CORK, 0, t.h * 0.91, 0, r * 0.3, r * 0.26, t.h * 0.18);
    glint(g, -r * 0.45, neck * 0.62, r * 0.82, r * 0.1, r * 0.22);
  },

  // a slim tall bottle with a cork (potion-blue, and the tall potion variants)
  tallpotion(g, t, [col, deep], label) {
    const r = t.w / 2, h = t.h, nr = Math.max(r * 0.3, 0.035);
    K.lathe(g, GLASS, 0, 0, 0, [[0, 0], [r * 0.8, 0], [r, h * 0.05], [r, h * 0.6], [r * 0.7, h * 0.73], [nr, h * 0.8], [nr, h * 0.88]], { glass: 0.3 });
    K.lathe(g, deep, 0, 0, 0, [[0, 0.008], [r * 0.75, 0.008], [r * 0.9, h * 0.05], [r * 0.9, h * 0.5], [0, h * 0.5]], {});
    K.cyl(g, col, 0, h * 0.56, 0, r * 0.9, r * 0.9, h * 0.12, {});
    K.cyl(g, CORK, 0, h * 0.93, 0, nr * 1.15, nr * 1.05, h * 0.14);
    if (label) {
      K.cyl(g, '#f4ead2', 0, h * 0.3, 0, r * 1.03, r * 1.03, h * 0.19, { seg: 18 });
      star(g, label, 0, h * 0.3, r * 1.03, r * 0.4, 0.008);
    } else glint(g, -r * 0.55, h * 0.4, r * 0.78, r * 0.12, h * 0.12);
  },

  // a book standing up, front cover to +z, spine on the left (book-blue, and the book variants)
  book(g, t, [col, deep], emblem) {
    const { w, h, d } = t, c = Math.min(0.022, d * 0.16), s = w * 0.17;
    K.box(g, PAPER, (c - 0.012) / 2, h / 2, 0, w - c - 0.012, h - 0.024, d - c * 2);
    for (const z of [d / 2 - c / 2, -d / 2 + c / 2]) K.box(g, col, s / 2 - 0.001, h / 2, z, w - s + 0.002, h, c);
    K.box(g, deep, -w / 2 + s / 2, h / 2, 0, s, h, d);
    for (const y of [h * 0.12, h * 0.88]) K.box(g, '#f0d488', s / 2 + 0.005, y, d / 2 + 0.002, w - s - 0.05, 0.009, 0.004, { ink: false });
    for (const y of [h * 0.22, h * 0.78]) K.box(g, '#f0d488', -w / 2 - 0.002, y, 0, 0.005, 0.014, d * 0.8, { ink: false });
    const cx = s / 2, cy = h / 2, z = d / 2 + 0.003, R = w * 0.18;
    const which = emblem || ['star', 'boss', 'moon', 'label'][parseInt(col.slice(1, 3), 16) % 4];
    if (which === 'star') star(g, GILT, cx, cy, z, R, 0.008);
    else if (which === 'boss') K.cyl(g, K.BRASS.mid, cx, cy, z, R * 0.8, R * 0.8, 0.012, { rx: PI / 2, seg: 16 });
    else if (which === 'moon') K.slab(g, GILT, cx, cy, z, crescent(R), 0.008, { ink: false });
    else if (which === 'label') K.box(g, PAPER, cx, cy, z, w * 0.34, h * 0.2, 0.008);
    else if (which === 'leaf') {
      K.slab(g, '#bfe58a', cx, cy, z, leafPts(R * 2.3, R * 1.1), 0.008, { rz: 0.8, ink: false });
      K.box(g, '#2e6532', cx, cy, z + 0.005, R * 1.9, 0.006, 0.003, { rz: 0.8, ink: false });
    } else if (which === 'clasp') {
      K.cyl(g, K.BRASS.mid, cx - 0.01, cy, z, R * 0.95, R * 0.95, 0.014, { rx: PI / 2, seg: 18 });
      star(g, '#fff3c4', cx - 0.01, cy, z + 0.009, R * 0.62, 0.006);
      K.box(g, K.BRASS.mid, w / 2 - 0.03, cy, 0, 0.068, h * 0.16, d + 0.008);
      K.ball(g, K.BRASS.light, w / 2 - 0.03, cy, d / 2 + 0.004, 0.012, 0.012, 0.004, { ink: false, seg: 10 });
    }
  },

  // a rolled scroll lying along x, tied with a ribbon whose tails hang to the floor
  scroll(g, t, [col]) {
    const { w, h, d } = t, ry = Math.min(h * 0.28, d / 2), yc = h - ry - 0.012;
    const roll = K.cyl(g, '#f2e2bb', 0, yc, 0, ry, ry, w * 0.84, { rz: PI / 2, seg: 16 });
    roll.scale.z = (d / 2) / ry;
    for (const sx of [-1, 1]) {
      const end = K.cyl(g, '#e3cb98', sx * w * 0.44, yc, 0, ry * 1.05, ry * 1.05, w * 0.08, { rz: PI / 2, seg: 16 });
      end.scale.z = (d / 2) / ry;
    }
    K.cyl(g, '#c8a46a', -w * 0.485, yc, 0, ry * 0.4, ry * 0.4, 0.006, { rz: PI / 2, seg: 12, ink: false }).scale.z = (d / 2) / ry;
    const band = K.cyl(g, col, 0, yc, 0, ry * 1.06, ry * 1.06, w * 0.15, { rz: PI / 2, seg: 16 });
    band.scale.z = (d / 2) * 1.02 / ry;
    for (const sx of [-1, 1]) K.box(g, col, sx * w * 0.07, (yc - ry) / 2 + 0.01, d / 2 - 0.012, w * 0.06, (yc - ry) * 0.92 / Math.cos(0.45), 0.012, { rz: sx * 0.45 });
  },

  // a cut gem, point down, table up (gem, and the gem variants)
  gem(g, t, [col]) {
    const hw = t.w / 2, h = t.h, sz = Math.min(1, t.d / t.w);
    K.lathe(g, col, 0, 0, 0, [[0, 0], [hw, h * 0.62], [hw * 0.98, h * 0.7], [hw * 0.55, h], [0, h]], { seg: 8, ry: PI / 8 }).scale.z = sz;
    K.cyl(g, K.shade(col, 0.2), 0, h + 0.002, 0, hw * 0.5, hw * 0.5, 0.004, { seg: 8, ry: PI / 8, ink: false }).scale.z = sz;
    sparkle(g, WHITE, -hw * 0.45, h * 0.82, hw * sz * 0.8, hw * 0.35, 0.004);
  },

  // a toadstool: cream stalk, spotted dome cap (mushroom, and the toadstool variants)
  toadstool(g, t, [col]) {
    const ux = t.w / 40, uy = t.h / 44;
    K.lathe(g, '#f6ecd6', 0, 0, 0, [[0, 0], [7 * ux, 0], [8.6 * ux, 9 * uy], [7.5 * ux, 17 * uy], [6 * ux, 23 * uy], [0, 23 * uy]]);
    K.cyl(g, '#eadcbc', 0, 20.6 * uy, 0, 18.5 * ux, 18.5 * ux, 1.2 * uy, { seg: 18 });
    const cap = [];
    for (let i = 0; i <= 8; i++) { const a = (i / 8) * PI / 2; cap.push([Math.cos(a) * 20 * ux, 21 * uy + Math.sin(a) * 22 * uy]); }
    K.lathe(g, col, 0, 0, 0, cap, { seg: 18 });
    for (const [th, ph, r] of [[-0.6, 0.55, 3.5], [0.35, 0.9, 3], [0.9, 0.45, 2.6], [0.05, 0.35, 2.4], [-1.4, 0.9, 2.6], [2.2, 0.6, 3], [-2.6, 0.5, 2.8], [1.6, 1.1, 2.4]]) {
      const cr = Math.cos(ph) * 20 * ux, y = 21 * uy + Math.sin(ph) * 22 * uy;
      K.ball(g, '#fff6e8', Math.sin(th) * cr, y, Math.cos(th) * cr, r * ux, r * uy * 0.8, r * ux, { ink: false, seg: 10 });
    }
  },

  // a candle in a brass dish with a finger ring, and its flame (candle, and the candle variants)
  candle(g, t, [col, deep]) {
    const R = t.w / 2, top = t.h - 0.17, cr = R * 0.52;
    K.lathe(g, K.BRASS.mid, 0, 0, 0, [[0, 0], [R * 0.6, 0], [R * 0.78, 0.03], [R * 0.8, 0.045], [cr * 1.15, 0.05], [0, 0.05]]);
    hoop(g, K.BRASS.mid, R * 0.78, 0.035, 0, R * 0.16, R * 0.05, { seg: 12 });
    K.cyl(g, col, 0, (0.05 + top) / 2, 0, cr, cr, top - 0.05, { seg: 16 });
    K.ball(g, col, 0, top, 0, cr, cr * 0.25, cr, { seg: 16 });
    K.ball(g, col, -cr * 0.55, top - 0.05, cr * 0.82, cr * 0.28, 0.06, cr * 0.26, { seg: 10 });
    K.box(g, deep, cr * 0.55, (0.05 + top) / 2, cr * 0.75, cr * 0.28, (top - 0.05) * 0.8, 0.006, { ink: false, ry: 0.6 });
    K.cyl(g, K.INK, 0, top + 0.025, 0, 0.004, 0.005, 0.05, { seg: 6, ink: false });
    K.ball(g, '#ffb840', 0, top + 0.09, 0, 0.035, 0.065, 0.035, { glow: true, live: 'flame', seg: 12 });
    K.ball(g, '#fff6c0', 0, top + 0.075, 0, 0.018, 0.035, 0.018, { glow: true, live: 'flame', seg: 10 });
  },

  // one striped sock, toe to the left (sock, and the sock variants)
  sock(g, t, [col, deep]) {
    const ux = t.w / 34, uy = t.h / 50, zr = Math.min(7 * ux, t.d / 2) / (8 * ux), X = (x) => (x + 1.5) * ux;
    const leg = K.cyl(g, '#f6efe0', X(6), 28 * uy, 0, 8 * ux, 8 * ux, 34 * uy, { seg: 16 }); leg.scale.z = zr;
    K.ball(g, '#f6efe0', X(-2), 7 * uy, 0, 15 * ux, 7 * uy, 8 * ux * zr, { seg: 16 });
    K.ball(g, deep, X(-11), 7 * uy, 0, 6.5 * ux, 7 * uy, 8 * ux * zr * 1.05, { seg: 14 });
    K.ball(g, deep, X(7.5), 8.5 * uy, 0, 7.5 * ux, 8.5 * uy, 8 * ux * zr * 1.05, { seg: 14 });
    for (const y of [17, 27, 37]) K.cyl(g, col, X(6), y * uy, 0, 8.4 * ux, 8.4 * ux, 5 * uy, { seg: 16 }).scale.z = zr;
    K.cyl(g, '#f6efe0', X(6), 47 * uy, 0, 8.6 * ux, 8.6 * ux, 6 * uy, { seg: 16 }).scale.z = zr;
  },

  // a key lying on its side, bow to the left (key-silver, key-brass, and the key variants)
  key(g, t, [mid, dark]) {
    const ux = t.w / 36, uy = t.h / 16, X = (x) => (x + 0.75) * ux, Y = (py) => (-py - 1.5) * uy, th = Math.min(t.d * 0.8, 0.04);
    hoop(g, mid, X(-11), Y(-9), 0, 5.6 * ux, 1.95 * uy, { seg: 18 });
    K.cyl(g, mid, X(5.5), Y(-9), 0, 2 * uy, 2 * uy, 23 * ux, { rz: PI / 2, seg: 10 });
    K.cyl(g, dark, X(-4.5), Y(-9), 0, 2.8 * uy, 2.8 * uy, 2.4 * ux, { rz: PI / 2, seg: 10 });
    K.slab(g, mid, X(0), Y(0), 0, [[7, -9], [17, -9], [17, -3], [13, -3], [13, -7], [10, -7], [10, -4], [7, -4]].map(([x, y]) => [x * ux, -y * uy]), th);
    K.ball(g, K.shade(mid, 0.18), X(-14), Y(-12.5), th * 0.6, 1.4 * ux, 1 * uy, 0.004, { ink: false, rz: 0.7, seg: 8 });
  },

  // a cup on a saucer; the variants have a band of colour round the cup
  teacup(g, t, [col], dots) {
    const ux = t.w / 46, uy = t.h / 30;
    K.lathe(g, '#f3eef6', 0, 0, 0, [[0, 0], [15 * ux, 0], [21 * ux, 3 * uy], [22 * ux, 4.5 * uy], [14 * ux, 4.2 * uy], [0, 4.2 * uy]], { seg: 18 });
    K.lathe(g, '#f3eef6', 0, 0, 0, [[0, 4 * uy], [10 * ux, 4 * uy], [13 * ux, 8 * uy], [15 * ux, 12 * uy], [15.8 * ux, 18 * uy], [16 * ux, 27 * uy], [15 * ux, 27.5 * uy]], { seg: 18 });
    K.cyl(g, '#9b5a33', 0, 25.5 * uy, 0, 15.2 * ux, 15.2 * ux, 0.8 * uy, { seg: 18 });
    hoop(g, '#f3eef6', 15.5 * ux, 17 * uy, 0, 5 * uy, 1.5 * uy, { from: -0.45 * PI, arc: 0.9 * PI, seg: 14 });
    if (dots) for (const th of [-0.55, 0, 0.55]) K.ball(g, '#e57a9a', Math.sin(th) * 15.6 * ux, 17 * uy, Math.cos(th) * 15.6 * ux, 2.2 * ux, 2.2 * uy, 0.8 * ux, { ink: false, ry: th, seg: 10 });
    else K.torus(g, col, 0, 18 * uy, 0, 15.9 * ux, 1.1 * uy, { seg: 22 });
  },
};

// ---------- potions ----------
BUILD['potion-red'] = (g, t) => BASES.roundpotion(g, t, ['#ef4b5c', '#9c1b36']);
BUILD['potion-blue'] = (g, t) => BASES.tallpotion(g, t, ['#4fb8f0', '#1d4f9e'], '#1d4f9e');
BUILD['potion-green'] = (g, t) => {   // a conical flask, fizzing over the top
  const r = t.w / 2, h = t.h, nr = r * 0.27;
  K.lathe(g, GLASS, 0, 0, 0, [[0, 0], [r * 0.9, 0], [r * 0.97, h * 0.05], [nr, h * 0.58], [nr, h * 0.84]], { glass: 0.3 });
  K.lathe(g, '#2f8f3a', 0, 0, 0, [[0, 0.008], [r * 0.86, 0.008], [r * 0.9, h * 0.05], [r * 0.6, h * 0.3], [0, h * 0.3]]);
  K.cyl(g, '#8ef05b', 0, h * 0.35, 0, r * 0.48, r * 0.6, h * 0.1, {});
  K.cyl(g, '#8ef05b', 0, h * 0.62, 0, nr * 0.86, nr * 0.86, h * 0.4, {});
  K.ball(g, '#b5f58f', 0, h * 0.85, 0, nr * 1.5, h * 0.05, nr * 1.5, { seg: 14 });
  K.tube(g, '#8ef05b', [[nr * 0.9, h * 0.84, nr * 0.4], [nr * 1.05, h * 0.75, nr * 0.5], [nr * 1.0, h * 0.66, nr * 0.55]], 0.012, {});
  for (const [x, y, rr] of [[-0.03, 0.91, 0.04], [0.03, 0.94, 0.032], [0, 0.975, 0.024]]) K.ball(g, '#c9fba8', x, h * y, 0, rr, rr, rr, { glow: true, live: 'bubble', seg: 12 });
  glint(g, -r * 0.5, h * 0.18, r * 0.62, r * 0.08, h * 0.08, 0.004, 0.5);
};
BUILD['potion-purple'] = (g, t) => {   // a heart-shaped bottle
  const u = t.h / 54, P = (pts) => pts.map(([x, y]) => [x * u, -y * u]);
  const heart = [...bez([-5, -38], [-30, -48], [-26, -10], [0, 0], 10), ...bez([0, 0], [26, -10], [30, -48], [5, -38], 10).slice(1)];
  const dz = Math.min(t.d, 0.26);
  K.slab(g, GLASS, 0, 0, 0, P(heart), dz, { glass: 0.3, seg: 4 });
  const inner = heart.map(([x, y]) => [x * 0.85, (y + 20) * 0.85 - 20]);
  K.slab(g, '#6a2a9c', 0, 0, 0, clipBelow(P(inner), 12 * u), dz * 0.72);
  const flip = (pts) => pts.map(([x, y]) => [x, -y]);
  K.slab(g, '#c27cf0', 0, 0, 0, flip(clipBelow(flip(clipBelow(P(inner), 24 * u)), -12 * u)), dz * 0.7);
  K.cyl(g, GLASS, 0, 41 * u, 0, 5 * u, 5.5 * u, 8 * u, { glass: 0.3 });
  K.cyl(g, CORK, 0, 48 * u, 0, 6 * u, 5.5 * u, 10 * u);
  glint(g, -10 * u, 28 * u, dz / 2 + 0.004, 3.5 * u, 6 * u, 0.004, -0.6);
};
BUILD['potion-gold'] = (g, t) => {    // a small round-bellied tonic bottle
  const r = t.w / 2, h = t.h, nr = r * 0.3;
  K.lathe(g, GLASS, 0, 0, 0, [[0, 0], [r * 0.6, 0.004], [r * 0.95, h * 0.2], [r, h * 0.33], [r * 0.8, h * 0.5], [nr, h * 0.6], [nr, h * 0.82]], { glass: 0.3 });
  K.lathe(g, '#d18a16', 0, 0, 0, [[0, 0.008], [r * 0.55, 0.01], [r * 0.88, h * 0.2], [r * 0.9, h * 0.3], [0, h * 0.3]]);
  K.cyl(g, '#ffd84f', 0, h * 0.33, 0, r * 0.88, r * 0.9, h * 0.06, {});
  K.cyl(g, CORK, 0, h * 0.9, 0, nr * 1.25, nr * 1.1, h * 0.19);
  glint(g, -r * 0.45, h * 0.28, r * 0.85, r * 0.12, h * 0.08, 0.004, 0);
};

// ---------- books and paper ----------
BUILD['book-red'] = (g, t) => BASES.book(g, t, ['#c8323f', '#8e1d2a'], 'clasp');
BUILD['book-green'] = (g, t) => BASES.book(g, t, ['#4f9a4c', '#2e6532'], 'leaf');
BUILD['book-blue'] = (g, t) => BASES.book(g, t, ['#3d5fb4', '#243a7a'], 'moon');
BUILD.scroll = (g, t) => BASES.scroll(g, t, ['#d93a4a']);
BUILD.map = (g, t) => {   // folded in three, standing in a zigzag; a dotted path to a red X
  const { w, h, d } = t, a = d / 2 - 0.008, xs = [-w / 2, -w / 6, w / 6, w / 2], zs = [-a, a, -a, a];
  const zAt = (x) => { const i = Math.min(2, Math.max(0, Math.floor((x + w / 2) / (w / 3)))); const k = (x - xs[i]) / (xs[i + 1] - xs[i]); return zs[i] + (zs[i + 1] - zs[i]) * k; };
  const turnAt = (x) => { const i = Math.min(2, Math.max(0, Math.floor((x + w / 2) / (w / 3)))); return Math.atan2(-(zs[i + 1] - zs[i]), xs[i + 1] - xs[i]); };
  for (let i = 0; i < 3; i++) {
    const dx = xs[i + 1] - xs[i], dz = zs[i + 1] - zs[i];
    K.box(g, i % 2 ? '#e8d3a2' : '#f4e4bd', (xs[i] + xs[i + 1]) / 2, h / 2, (zs[i] + zs[i + 1]) / 2, Math.hypot(dx, dz), h, 0.008, { ry: Math.atan2(-dz, dx) });
  }
  const X = (px) => px * w / 46, Y = (py) => (-py - 2) / 34 * h;
  const on = (px, py, fn) => { const x = X(px); fn(x, Y(py), zAt(x) + 0.006, turnAt(x)); };
  const path = bez([-17, -10], [-8, -32], [2, -6], [12, -24], 9);
  for (let i = 0; i < path.length - 1; i += 1) {
    const [p, q] = [path[i], path[i + 1]];
    on((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (x, y, z, ry) => K.box(g, '#b5383e', x, y, z, 0.016, 0.007, 0.004, { ry, rz: Math.atan2(-(q[1] - p[1]), q[0] - p[0]), ink: false }));
  }
  on(13.5, -25, (x, y, z, ry) => { for (const k of [-1, 1]) K.box(g, '#b5383e', x, y, z, 0.075, 0.016, 0.005, { ry, rz: k * PI / 4, ink: false }); });
  on(-15, -27, (x, y, z, ry) => K.ball(g, '#6aa86a', x, y, z, 6 * w / 46, 4 * h / 34, 0.003, { ry, ink: false, seg: 12 }));
};

// ---------- shiny things ----------
BUILD.crystal = (g, t) => {   // a cluster of pointed hexagonal crystals on a grey rock
  const u = t.h / 58, ux = t.w / 48, zs = t.d / 0.4;
  K.ball(g, '#7d7488', 0, 5 * u, 0, 22 * ux, 6 * u, 17 * ux * zs, { seg: 14 });
  const prism = (col, x, z, r, len, tip, rz, rx) => {
    rod(g, col, [x * ux, 6 * u, z * ux], rz, rx, len * u, r * ux, r * ux, { seg: 6 });
    const dx = -Math.sin(rz), dy = Math.cos(rz) * Math.cos(rx), dz = Math.cos(rz) * Math.sin(rx);
    rod(g, K.shade(col, 0.1), [x * ux + dx * len * u, 6 * u + dy * len * u, z * ux + dz * len * u], rz, rx, tip * u, r * ux, 0, { seg: 6 });
  };
  prism('#8a52c9', 2, -6, 5.5, 18, 9, 0.15, -0.4);
  prism('#8a52c9', -10, 2, 6.5, 22, 11, 0.45, 0.1);
  prism('#8a52c9', 11, 3, 6, 18, 10, -0.5, 0.15);
  prism('#9d62e0', 0, 0, 8.5, 34, 14, 0.02, 0);
  sparkle(g, WHITE, -4 * ux, 40 * u, 9 * ux, 5 * u, 0.004);
};
BUILD.gem = (g, t) => BASES.gem(g, t, ['#2fb36b']);
BUILD.ring = (g, t) => {   // a gold band standing up, a red jewel on top
  const { w, h, d } = t, r = Math.min(d * 0.32, 0.024), R = (h - 0.05) / 2 - r;
  const band = hoop(g, K.BRASS.mid, 0, R + r, 0, R, r, { seg: 22 }); band.scale.x = Math.min(1.25, (w / 2) / (R + r));
  K.cyl(g, K.BRASS.dark, 0, 2 * R + r * 1.4, 0, 0.028, 0.018, 0.022, { seg: 10 });
  K.lathe(g, '#e8445a', 0, 2 * R + r * 1.4 + 0.006, 0, [[0, 0], [0.032, 0.018], [0.02, 0.038], [0, 0.038]], { seg: 6 });
  glint(g, -R * 0.75, R * 1.5, r * 0.9, 0.01, 0.006);
  sparkle(g, '#fffbe0', R * 0.85, 2 * R, r + 0.004, 0.022, 0.003);
};
BUILD.coins = (g, t) => {   // a little heap of gold coins
  const u = t.w / 44, r = 9.5 * u, th = 0.03, zs = t.d / 0.36;
  const coin = (x, y, z, o = {}) => {
    K.cyl(g, K.BRASS.mid, x, y + th / 2, z, r, r, th, { seg: 16, ...o });
    if (!o.rz && !o.rx) K.cyl(g, K.BRASS.light, x, y + th + 0.001, z, r * 0.55, r * 0.55, 0.002, { seg: 14, ink: false });
  };
  coin(-12 * u, 0, 6 * u * zs); coin(11 * u, 0, 7 * u * zs); coin(-2 * u, 0, -8 * u * zs);
  for (let i = 0; i < 5; i++) K.cyl(g, i % 2 ? K.BRASS.mid : '#e3ad48', 2 * u + (i % 2) * 0.006, th * (1.5 + i), 1 * u, r, r, th, { seg: 16 });
  K.cyl(g, K.BRASS.light, 2 * u + 0.006, th * 6 + 0.001, 1 * u, r * 0.55, r * 0.55, 0.002, { seg: 14, ink: false });
  K.cyl(g, K.BRASS.mid, -11 * u, r * 0.9, -2 * u, r, r, th, { seg: 16, rx: PI / 2 - 0.35, rz: 0.25 });
  sparkle(g, '#fffbe0', 9 * u, t.h * 0.82, 4 * u, 4.5 * u, 0.003);
};
BUILD.bell = (g, t) => {   // a golden hand bell, clapper peeping out below
  const u = t.h / 42, ux = t.w / 38;
  K.lathe(g, K.BRASS.mid, 0, 0, 0, [[18 * ux, 5 * u], [17.5 * ux, 7 * u], [15 * ux, 11 * u], [13.5 * ux, 18 * u], [12 * ux, 27 * u], [8 * ux, 33 * u], [4 * ux, 34.3 * u], [0, 34.6 * u]], { seg: 18 });
  K.cyl(g, K.BRASS.dark, 0, 5.5 * u, 0, 17.2 * ux, 17.2 * ux, 0.006, { seg: 18 });
  K.torus(g, K.BRASS.dark, 0, 5 * u, 0, 17.5 * ux, 1.3 * u, { seg: 20 });
  K.ball(g, K.BRASS.dark, 0, 4 * u, 0, 4 * ux, 4 * u, 4 * ux, { seg: 12 });
  K.ball(g, K.BRASS.mid, 0, 38 * u, 0, 4 * ux, 4 * u, 4 * ux, { seg: 12 });
  glint(g, -6 * ux, 23 * u, 12.2 * ux, 2.2 * ux, 7 * u, 0.006, 0.15);
};
BUILD['key-silver'] = (g, t) => BASES.key(g, t, [K.SILVER.mid, K.SILVER.dark]);
BUILD['key-brass'] = (g, t) => BASES.key(g, t, [K.BRASS.mid, K.BRASS.dark]);

// ---------- growing things ----------
BUILD.mushroom = (g, t) => BASES.toadstool(g, t, ['#e3413e']);
BUILD.mandrake = (g, t) => {   // a grumpy root-face in a clay pot, leaves on its head
  const u = t.h / 70, ux = t.w / 50;
  K.lathe(g, '#d07a4a', 0, 0, 0, [[0, 0], [15 * ux, 0], [20 * ux, 30 * u], [0, 30 * u]], { seg: 16 });
  K.cyl(g, '#e08e5c', 0, 32 * u, 0, 22 * ux, 21 * ux, 8 * u, { seg: 16 });
  K.cyl(g, '#5e3a24', 0, 36.2 * u, 0, 19.5 * ux, 19.5 * ux, 0.006, { seg: 16, ink: false });
  K.ball(g, '#e6c59a', 0, 40 * u, 0, 13 * ux, 11 * u, 12 * ux, { seg: 16 });
  for (const s of [-1, 1]) {
    K.ball(g, K.INK, s * 5 * ux, 40 * u, 11.2 * ux, 1.7 * ux, 1.9 * u, 1 * ux, { ink: false, seg: 8 });
    K.box(g, K.INK, s * 5.5 * ux, 44.5 * u, 10.6 * ux, 6 * ux, 1.3 * u, 0.006, { rz: s * 0.4, ink: false });
  }
  hoop(g, K.INK, 0, 35.2 * u, 10.9 * ux, 3.6 * ux, 0.7 * u, { from: 0.2 * PI, arc: 0.6 * PI, ink: false, seg: 10 });
  for (const [a, l, rx] of [[-0.9, 22, 0.2], [-0.35, 28, -0.25], [0.25, 27, 0.3], [0.8, 21, -0.15]]) {
    const rz = -a, dx = -Math.sin(rz), dy = Math.cos(rz) * Math.cos(rx), dz = Math.cos(rz) * Math.sin(rx), L = l * u * 0.4;
    K.ball(g, '#5aa64a', dx * L, 47 * u + dy * L, dz * L, 4.5 * ux, L, 1.6 * ux, { rx, rz, seg: 10 });
  }
};
BUILD.frog = (g, t) => {   // a round green frog, big eyes, a smile
  const u = t.w / 44, uy = t.h / 32, zs = Math.min(1, t.d / 0.34);
  K.ball(g, '#62b84a', 0, 12 * uy, 0, 18 * u, 12 * uy, 14 * u * zs, { seg: 16 });
  K.ball(g, '#c9ec8f', 0, 9 * uy, 10 * u * zs, 10 * u, 7 * uy, 5 * u * zs, { seg: 14 });
  for (const s of [-1, 1]) {
    K.ball(g, '#62b84a', s * 9 * u, 24 * uy, 4 * u * zs, 6.5 * u, 6.5 * uy, 6 * u * zs, { seg: 12 });
    K.ball(g, WHITE, s * 9 * u, 24.5 * uy, 8.6 * u * zs, 3.8 * u, 3.8 * uy, 2.2 * u, { seg: 10 });
    K.ball(g, K.INK, s * 9.6 * u, 24.5 * uy, 10.6 * u * zs, 1.8 * u, 2.2 * uy, 0.8 * u, { ink: false, seg: 8 });
    K.ball(g, '#55a540', s * 15 * u, 2.5 * uy, 6 * u * zs, 6.5 * u, 2.5 * uy, 5 * u * zs, { seg: 12 });
    K.ball(g, '#ff8fa0', s * 11 * u, 14 * uy, 12.6 * u * zs, 2.4 * u, 1.4 * uy, 0.6 * u, { ink: false, ry: s * 0.6, seg: 8 });
  }
  hoop(g, K.INK, 0, 17.5 * uy, 12.4 * u * zs, 8 * u, 0.7 * uy, { from: 1.25 * PI, arc: 0.5 * PI, ink: false, seg: 10 });
};
BUILD.egg = (g, t) => {   // a speckled dragon egg
  const h = t.h, R = t.w * 0.42, prof = [];
  const at = (s) => [R * Math.sin(PI * s) * (1 + 0.12 * Math.cos(PI * s)), h * (1 - Math.cos(PI * s)) / 2];
  for (let i = 0; i <= 14; i++) prof.push(at(i / 14));
  K.lathe(g, '#6ac4b4', 0, 0, 0, prof, { seg: 18 });
  for (const [s, th, r] of [[0.3, -0.5, 0.026], [0.24, 0.45, 0.02], [0.52, 0.35, 0.03], [0.62, -0.45, 0.022], [0.78, 0.1, 0.024], [0.46, -0.05, 0.018], [0.74, 0.7, 0.016], [0.4, 1.2, 0.022], [0.55, -1.3, 0.02]]) {
    const [rr, y] = at(s);
    K.ball(g, '#2f6f66', Math.sin(th) * rr, y, Math.cos(th) * rr, r, r, r * 0.4, { ry: th, ink: false, seg: 8 });
  }
  glint(g, -R * 0.4, h * 0.7, R * 0.78, R * 0.12, h * 0.1, 0.006, 0.25);
};
BUILD.pumpkin = (g, t) => {   // a little ribbed pumpkin with a stalk and a curly vine
  const s = t.w / 0.44, yc = 0.158 * s;
  K.ball(g, '#e07a22', 0, yc, 0, 0.14 * s, 0.15 * s, 0.14 * s, { seg: 14 });
  for (let i = 0; i < 6; i++) {
    const th = i * PI / 3;
    K.ball(g, i === 0 ? '#f29233' : i % 2 ? '#e07a22' : '#ea8529', Math.sin(th) * 0.085 * s, yc, Math.cos(th) * 0.085 * s, 0.13 * s, 0.155 * s, 0.1 * s, { ry: th, seg: 14 });
  }
  rod(g, '#7b6a2a', [0, 0.28 * s, 0], -0.35, 0, 0.1 * s, 0.022 * s, 0.016 * s, { seg: 8 });
  K.tube(g, '#4f8a35', [[0.02 * s, 0.33 * s, 0], [0.07 * s, 0.37 * s, 0.03 * s], [0.1 * s, 0.33 * s, 0.05 * s], [0.07 * s, 0.31 * s, 0.07 * s]], 0.008 * s, {});
  K.slab(g, '#5aa64a', -0.06 * s, 0.31 * s, 0.03 * s, leafPts(0.09 * s, 0.05 * s), 0.01 * s, { rx: -1.1, rz: 0.4 });
  glint(g, -0.03 * s, 0.22 * s, 0.183 * s, 0.022 * s, 0.05 * s, 0.006, 0);
};

// ---------- time and stars ----------
BUILD.hourglass = (g, t) => {   // sand in a glass between two wooden ends, three posts; no hands
  const u = t.h / 62, ux = t.w / 36;
  for (const y of [3.5, 58.5]) K.cyl(g, K.WOOD.light, 0, y * u, 0, 17.5 * ux, 17.5 * ux, 7 * u, { seg: 18 });
  for (let i = 0; i < 3; i++) { const a = i * PI * 2 / 3 + PI / 6; K.cyl(g, K.WOOD.mid, Math.cos(a) * 15 * ux, 31 * u, Math.sin(a) * 15 * ux, 2 * ux, 2 * ux, 48 * u, { seg: 8 }); }
  K.lathe(g, '#d2ebff', 0, 0, 0, [[12 * ux, 7 * u], [12 * ux, 12 * u], [10 * ux, 20 * u], [5 * ux, 27 * u], [2 * ux, 31 * u], [5 * ux, 35 * u], [10 * ux, 42 * u], [12 * ux, 50 * u], [12 * ux, 55 * u]], { glass: 0.3 });
  K.lathe(g, '#e6b45a', 0, 0, 0, [[11 * ux, 7.2 * u], [9 * ux, 11 * u], [4 * ux, 15.5 * u], [0, 17.5 * u]]);
  K.lathe(g, '#e6b45a', 0, 0, 0, [[0, 32.5 * u], [2.5 * ux, 33.5 * u], [7 * ux, 38 * u], [9.6 * ux, 43 * u], [0, 44 * u]]);
  K.cyl(g, '#e6b45a', 0, 25 * u, 0, 0.6 * ux, 0.6 * ux, 15 * u, { seg: 6, ink: false });
};
BUILD.watch = (g, t) => {   // a gold pocket watch: face, two hands, a bow and its chain
  const u = t.h / 44, ux = t.w / 36, zf = t.d / 2, cy = 17 * u;
  K.cyl(g, K.BRASS.mid, 0, cy, -0.005, 17 * ux, 17 * ux, t.d * 0.55, { rx: PI / 2, seg: 22 });
  hoop(g, K.BRASS.light, 0, cy, zf * 0.45, 14.6 * ux, 1.8 * ux, { seg: 22 });
  K.cyl(g, '#fbf4e2', 0, cy, zf * 0.45, 13 * ux, 13 * ux, 0.008, { rx: PI / 2, seg: 22 });
  const zd = zf * 0.45 + 0.006;
  for (let i = 0; i < 12; i++) { const a = i * PI / 6, big = i % 3 === 0; K.box(g, K.INK, Math.cos(a) * 10.8 * ux, cy + Math.sin(a) * 10.8 * u, zd, (big ? 2.6 : 1.4) * ux, (big ? 1.1 : 0.7) * u, 0.003, { rz: a, ink: false }); }
  K.box(g, K.INK, 0, cy + 4.5 * u, zd + 0.002, 1.3 * ux, 9 * u, 0.004, { ink: false });
  K.box(g, K.INK, 2.4 * ux, cy + 2 * u, zd + 0.004, 1.5 * ux, 6.5 * u, 0.004, { rz: -0.9, ink: false });
  K.ball(g, K.INK, 0, cy, zd + 0.006, 1.4 * ux, 1.4 * u, 0.004, { ink: false, seg: 8 });
  K.cyl(g, K.BRASS.mid, 0, 36 * u, 0, 3 * ux, 3 * ux, 5 * u, { seg: 10 });
  hoop(g, K.BRASS.mid, 0, 40.3 * u, 0, 2.6 * ux, 1 * u, { seg: 12 });
  K.tube(g, K.BRASS.dark, [[-1.5 * ux, 41.5 * u, 0], [-8.5 * ux, 41 * u, 0.01], [-13.8 * ux, 36 * u, 0.02], [-15.6 * ux, 28 * u, 0.025], [-16 * ux, 20 * u, 0.03]], 0.75 * ux, { seg: 6 });
  for (const [x, y] of [[-5.6, 41.6], [-11.6, 39], [-15, 32.5], [-15.9, 24]]) hoop(g, K.BRASS.mid, x * ux, y * u, 0.02, 1.6 * ux, 0.55 * ux, { seg: 8 });
  glint(g, -8 * ux, cy + 8 * u, zd + 0.004, 2.6 * ux, 1.3 * u, 0.003, -0.7);
};
BUILD.candle = (g, t) => BASES.candle(g, t, ['#fbf1d9', '#e0c89a']);
BUILD.moonjar = (g, t) => {   // a jar of night sky with a glowing crescent and stars, cloth lid tied with red string
  const u = t.h / 52, ux = t.w / 40;
  K.lathe(g, '#cfe0ff', 0, 0, 0, [[0, 0], [14 * ux, 0], [17 * ux, 4 * u], [17 * ux, 38 * u], [14 * ux, 42 * u], [12 * ux, 42.5 * u]], { glass: 0.28 });
  K.lathe(g, '#2e4290', 0, 0, 0, [[0, 0.004], [13 * ux, 0.004], [15.5 * ux, 4 * u], [15.5 * ux, 37.5 * u], [13 * ux, 41 * u], [0, 41 * u]], { ink: false });
  K.slab(g, '#fff3c0', -1 * ux, 21 * u, 15.6 * ux, crescent(9 * ux, 0.7, 0.5), 0.012, { glow: true, live: 'moon', rz: 0.5 });
  for (const [a, y] of [[0.55, 33], [-0.6, 9], [0.65, 12], [-0.7, 31], [2.2, 20], [-2.4, 28], [3.1, 10], [1.5, 36], [-1.5, 15]]) sparkle(g, '#fff7d6', Math.sin(a) * 15.6 * ux, y * u, Math.cos(a) * 15.6 * ux, 2.8 * ux, 0.006, { glow: true, ry: a });
  K.cyl(g, '#c9a98a', 0, 45.5 * u, 0, 14.5 * ux, 13.5 * ux, 9 * u, { seg: 16 });
  K.ball(g, '#c9a98a', 0, 50 * u, 0, 13.8 * ux, 2 * u, 13.8 * ux, { seg: 16 });
  K.torus(g, '#c4413c', 0, 44.5 * u, 0, 14.6 * ux, 1.1 * u, { seg: 20 });
};

// ---------- seeing and finding ----------
BUILD.orb = (g, t) => {   // a crystal ball on a brass stand, mist swirling inside
  const u = t.h / 52;
  K.lathe(g, K.BRASS.dark, 0, 0, 0, [[0, 0], [15 * u, 0], [15 * u, 2 * u], [10 * u, 12 * u], [0, 12 * u]], { seg: 16 });
  K.torus(g, K.BRASS.mid, 0, 12 * u, 0, 10 * u, 1.8 * u, { seg: 18 });
  K.ball(g, '#d8deff', 0, 31 * u, 0, 20 * u, 20 * u, 20 * u, { glass: 0.3, seg: 20 });
  K.ball(g, '#7d6ad0', 0, 30 * u, 0, 12 * u, 11 * u, 12 * u, { glow: true, live: 'swirl', seg: 14 });
  K.torus(g, '#efeaff', 0, 31 * u, 0, 9 * u, 1.5 * u, { glow: true, live: 'swirl', arc: PI * 1.3, rx: 0.5, rz: 0.3, seg: 14 });
  glint(g, -8 * u, 40 * u, 13 * u, 5 * u, 2.6 * u, 0.006, -0.6);
};
BUILD.magnifier = (g, t) => {   // a wooden handle, brass collar, round lens
  const u = t.h / 58, ux = t.w / 32, zr = Math.min(1, t.d / 0.08);
  K.cyl(g, K.WOOD.mid, 0, 14 * u, 0, 3.6 * ux, 4.2 * ux, 26 * u, { seg: 10 });
  K.ball(g, K.WOOD.mid, 0, 1.5 * u, 0, 4.2 * ux, 2.4 * u, 4.2 * ux, { seg: 10 });
  K.cyl(g, K.BRASS.mid, 0, 28.5 * u, 0, 4.8 * ux, 4.8 * ux, 5 * u, { seg: 10 });
  const rim = hoop(g, K.BRASS.mid, 0, 43 * u, 0, 13 * ux, 2.2 * ux, { seg: 22 }); rim.scale.z = zr;
  K.cyl(g, '#bee1ff', 0, 43 * u, 0, 11.5 * ux, 11.5 * ux, 0.012, { glass: 0.5, rx: PI / 2, seg: 20 });
  glint(g, -4 * ux, 47 * u, 0.012, 4 * ux, 2.2 * u, 0.003, -0.7);
};
BUILD.specs = (g, t) => {   // two round brass-rimmed lenses, a bridge, arms folding back
  const u = t.w / 46, zf = t.d / 2 - 0.015, cy = 9.8 * t.h / 20;
  for (const s of [-1, 1]) {
    hoop(g, K.BRASS.mid, s * 11.5 * u, cy, zf, 7.8 * u, 1.3 * u, { seg: 20 });
    K.cyl(g, '#bee1ff', s * 11.5 * u, cy, zf, 7 * u, 7 * u, 0.006, { glass: 0.45, rx: PI / 2, seg: 18 });
    K.tube(g, K.BRASS.dark, [[s * 19 * u, cy + 3 * u, zf], [s * 21.5 * u, cy + 3 * u, zf - 0.03], [s * 21.5 * u, cy + 3 * u, -t.d / 2 + 0.03], [s * 21.5 * u, cy - 2 * u, -t.d / 2 + 0.01]], 0.9 * u, { seg: 6 });
    glint(g, s * 11.5 * u - 3 * u, cy + 3 * u, zf + 0.005, 2.4 * u, 1.4 * u, 0.003, -0.6);
  }
  K.tube(g, K.BRASS.mid, [[-4 * u, cy + 2 * u, zf], [-1.5 * u, cy + 4.5 * u, zf + 0.004], [1.5 * u, cy + 4.5 * u, zf + 0.004], [4 * u, cy + 2 * u, zf]], 1.1 * u, { seg: 6 });
};
BUILD.telescope = (g, t) => {   // a long brass tube, wider at the front, three wooden bands
  const u = t.w / 70, cy = t.h / 2, R = Math.min(11 * u, t.h / 2 - 0.015, t.d / 2 - 0.015);
  const rAt = (x) => 4 * u + (R - 4 * u) * (x + 33) / 66;
  K.cyl(g, K.BRASS.mid, 0, cy, 0, R, 4 * u, 66 * u, { rz: -PI / 2, seg: 16 });
  for (const x of [-18, 2, 20]) K.cyl(g, K.WOOD.mid, x * u, cy, 0, rAt(x + 3) + 0.012, rAt(x - 3) + 0.012, 6 * u, { rz: -PI / 2, seg: 16 });
  K.cyl(g, K.BRASS.light, 32 * u, cy, 0, R + 0.01, R + 0.01, 3 * u, { rz: -PI / 2, seg: 16 });
  K.cyl(g, '#9fd4ff', 33.7 * u, cy, 0, R * 0.8, R * 0.8, 0.006, { rz: -PI / 2, seg: 16, ink: false });
  K.cyl(g, '#2c2a3a', -34 * u, cy, 0, 3 * u, 3.4 * u, 4 * u, { rz: -PI / 2, seg: 10 });
  glint(g, 8 * u, cy + rAt(8) * 0.55, rAt(8) * 0.82, 10 * u, 1.2 * u, 0.004, 0.08);
};
BUILD.compass = (g, t) => {   // a brass case, cream face, red-and-white needle pointing N
  const u = t.h / 36, ux = t.w / 36, cy = 16.5 * u, zf = t.d * 0.28;
  K.cyl(g, K.BRASS.mid, 0, cy, -0.005, 16 * ux, 16 * ux, t.d * 0.6, { rx: PI / 2, seg: 22 });
  hoop(g, K.BRASS.light, 0, cy, zf, 13.6 * ux, 1.5 * ux, { seg: 22 });
  K.cyl(g, '#fbf4e2', 0, cy, zf, 12.2 * ux, 12.2 * ux, 0.006, { rx: PI / 2, seg: 22 });
  const zd = zf + 0.005;
  K.slab(g, WHITE, 0, cy, zd, [[0, 0], [3 * ux, 0], [0, -9 * u], [-3 * ux, 0]], 0.006, { ink: false });
  K.slab(g, '#d8323f', 0, cy, zd, [[0, 0], [3 * ux, 0], [0, 9 * u], [-3 * ux, 0]], 0.006, { ink: false });
  K.ball(g, K.INK, 0, cy, zd + 0.004, 1.2 * ux, 1.2 * u, 0.003, { ink: false, seg: 8 });
  const ny = cy + 10.2 * u, nh = 2.6 * u, nw = 1.1 * ux;   // the N
  for (const s of [-1, 1]) K.box(g, K.INK, s * nw, ny, zd, 0.5 * ux, nh, 0.003, { ink: false });
  K.box(g, K.INK, 0, ny, zd, 0.5 * ux, nh * 1.15, 0.003, { rz: 0.4, ink: false });
  K.cyl(g, K.BRASS.mid, 0, 32.4 * u, 0, 1.8 * ux, 1.8 * ux, 1.6 * u, { seg: 8 });
  hoop(g, K.BRASS.mid, 0, 33.2 * u, 0, 2.4 * ux, 0.9 * u, { seg: 12 });
  K.cyl(g, '#e8f4ff', 0, cy, zf + 0.008, 13 * ux, 13 * ux, 0.004, { glass: 0.25, rx: PI / 2, seg: 22 });
};
BUILD.lantern = (g, t) => {   // a little metal house with a glass middle and a flame inside, handle on top
  const u = t.h / 64, ux = t.w / 40, zs = Math.min(1, t.d / 0.4), half = 13 * ux, hz = 13 * ux * zs * 1.0, dark = '#3b3a46';
  K.box(g, dark, 0, 4.5 * u, 0, 32 * ux, 9 * u, 30 * ux * zs);
  K.box(g, '#ffe08a', 0, 27 * u, 0, 26 * ux, 38 * u, 26 * ux * zs, { glass: 0.5 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) K.box(g, dark, sx * half, 27 * u, sz * hz, 2.4 * ux, 38 * u, 2.4 * ux);
  for (const x of [-4.5, 4.5]) K.box(g, dark, x * ux, 27 * u, hz, 1.6 * ux, 38 * u, 1.2 * ux);
  K.cyl(g, dark, 0, 51 * u, 0, 0, 18.5 * ux, 10 * u, { seg: 4, ry: PI / 4 }).scale.z = zs;
  K.ball(g, dark, 0, 56.5 * u, 0, 2.2 * ux, 2.2 * u, 2.2 * ux, { seg: 8 });
  hoop(g, dark, 0, 56 * u, 0, 6 * ux, 1.2 * u, { from: 0, arc: PI, seg: 14 });
  K.cyl(g, '#fbf1d9', 0, 13 * u, 0, 3 * ux, 3 * ux, 8 * u, { seg: 10 });
  K.ball(g, '#ffb840', 0, 22 * u, 0, 3.8 * ux, 6.5 * u, 3.8 * ux, { glow: true, live: 'flame', seg: 12 });
  K.ball(g, '#fff6c0', 0, 20.5 * u, 0, 1.8 * ux, 3.4 * u, 1.8 * ux, { glow: true, live: 'flame', seg: 10 });
};

// ---------- writing and tools ----------
BUILD.quill = (g, t) => {   // a long white feather with a dark nib
  const u = t.h / 72, ux = t.w / 22, P = (pts) => pts.map(([x, y]) => [x * ux, -y * u]);
  const vane = [[1, -10], ...bez([1, -10], [-11, -26], [-9, -60], [4, -72], 10).slice(1), ...bez([4, -72], [10, -58], [11, -26], [1, -10], 10).slice(1, -1)];
  K.slab(g, '#f7f3ea', 0, 0, 0, P(vane), Math.min(0.025, t.d * 0.4));
  K.tube(g, '#d8cfbf', [[0.5 * ux, 2 * u, 0.012], [1.5 * ux, 30 * u, 0.013], [2.5 * ux, 55 * u, 0.013], [4 * ux, 70 * u, 0.012]], 0.007, { seg: 6 });
  for (let i = 0; i < 6; i++) { const y = 20 + i * 8; K.box(g, '#a8a8c0', -1.5 * ux, (y + 2) * u, 0.0135, 6.5 * ux, 0.005, 0.002, { rz: -0.6 + (i % 2) * 0.1, ink: false }); }
  rod(g, K.INK, [0.2 * ux, 0, 0], -0.08, 0, 11 * u, 0.001, 0.012, { seg: 8 });
};
BUILD.inkpot = (g, t) => {   // a squat dark jar of ink with a label
  const u = t.w / 34, uy = t.h / 32;
  K.lathe(g, '#2c2a4a', 0, 0, 0, [[0, 0], [13 * u, 0], [16 * u, 2 * uy], [16 * u, 16 * uy], [13 * u, 21 * uy], [8 * u, 22 * uy], [7 * u, 26 * uy], [0, 26 * uy]], { seg: 18 });
  K.cyl(g, '#3c3a5e', 0, 27.5 * uy, 0, 8 * u, 8.4 * u, 5 * uy, { seg: 14 });
  K.cyl(g, '#16142a', 0, 30.1 * uy, 0, 6 * u, 6 * u, 0.004, { seg: 14, ink: false });
  K.cyl(g, '#efe2c2', 0, 10.5 * uy, 0, 16.3 * u, 16.3 * u, 9 * uy, { seg: 18 });
  const z = 16.4 * u, ly = 10.5 * uy, lh = 5 * uy, sw = 0.8 * u, B = (x, y, w, h, rz = 0) => K.box(g, K.INK, x * u, y, z, w, h, 0.003, { rz, ink: false });
  B(-6, ly, sw, lh);
  B(-2.5, ly, sw, lh); B(0.5, ly, sw, lh); B(-1, ly, sw, lh * 1.15, 0.5);
  B(3.5, ly, sw, lh); B(5.3, ly + lh * 0.25, sw, lh * 0.6, -0.75); B(5.3, ly - lh * 0.25, sw, lh * 0.6, 0.75);
  K.tube(g, '#16142a', [[6 * u, 26 * uy, 5 * u], [8 * u, 23 * uy, 7.5 * u], [8.6 * u, 20 * uy, 11 * u]], 1.2 * u, { seg: 6 });
  glint(g, -11 * u, 15 * uy, 11.6 * u, 1.8 * u, 3.5 * uy, 0.004, 0);
};
BUILD.scissors = (g, t) => {   // two crossed silver blades, two red loops
  const u = t.h / 52, ux = t.w / 28, P = (pts) => pts.map(([x, y]) => [x * ux, -y * u]);
  K.slab(g, K.SILVER.mid, 0, 0, -0.01, P([[-3.5, -20], [5, -52], [2.5, -20], [3, -17]]), 0.012);
  K.slab(g, K.SILVER.light, 0, 0, 0.01, P([[3.5, -20], [-5, -52], [-2.5, -20], [-3, -17]]), 0.012);
  for (const s of [-1, 1]) {
    K.tube(g, K.SILVER.mid, [[s * 2 * ux, 21 * u, s * 0.01], [s * 4.5 * ux, 18 * u, s * 0.006], [s * 7 * ux, 15 * u, 0]], 1.5 * ux, { seg: 6 });
    hoop(g, '#d8434e', s * 7.5 * ux, 8.6 * u, 0, 5.3 * ux, 1.6 * ux, { seg: 16 }).scale.y = 1.2 * u / ux;
  }
  K.cyl(g, K.SILVER.dark, 0, 22 * u, 0, 2 * ux, 2 * ux, 0.034, { rx: PI / 2, seg: 10 });
};
BUILD.wand = (g, t) => {   // a dark wooden stick, brass rings at the grip, a sparkle at the tip
  const u = t.h / 66, ux = t.w / 14;
  K.cyl(g, '#3a2430', 0, 27 * u, 0, 1.8 * ux, 3.4 * ux, 54 * u, { seg: 10 });
  K.ball(g, '#3a2430', 0, 0.8 * u, 0, 3.4 * ux, 1.6 * u, 3.4 * ux, { seg: 10 });
  for (let i = 0; i < 3; i++) K.torus(g, K.BRASS.mid, 0, (7 + i * 4.5) * u, 0, (3.4 - i * 0.12) * ux, 0.7 * ux, { seg: 12 });
  sparkle(g, '#ffe58a', 0, 58.5 * u, 0, 7 * ux, 0.03, { glow: true });
  sparkle(g, WHITE, 0, 58.5 * u, 0.017, 3 * ux, 0.006, { glow: true });
};
BUILD.spoon = (g, t) => {   // a wooden spoon, bowl at the top
  const u = t.h / 66, ux = t.w / 18, zs = Math.min(1, t.d / 0.1);
  K.cyl(g, K.WOOD.light, 0, 23 * u, 0, 2.4 * ux, 2.8 * ux, 44 * u, { seg: 10 });
  K.ball(g, K.WOOD.light, 0, 1.4 * u, 0, 2.8 * ux, 1.4 * u, 2.8 * ux, { seg: 10 });
  K.ball(g, K.WOOD.edge, 0, 54 * u, 0, 8 * ux, 12 * u, 4.5 * ux * zs, { seg: 14 });
  K.ball(g, '#8a5634', 0, 54.5 * u, 3.6 * ux * zs, 5.2 * ux, 8.6 * u, 1.2 * ux, { ink: false, seg: 12 });
};

// ---------- odds and ends ----------
BUILD.hat = (g, t) => {   // a tall pointed wizard's hat, brim, gold band, stars and a moon, floppy tip
  const u = t.h / 66, ux = t.w / 62, blue = '#4048a8', rAt = (y) => (19 - (y - 6) * 12 / 40) * ux;
  K.cyl(g, '#3a3f96', 0, 2 * u, 0, 30 * ux, 30.5 * ux, 4 * u, { seg: 22 });
  K.lathe(g, blue, 0, 0, 0, [[19 * ux, 4 * u], [rAt(20), 20 * u], [rAt(34), 34 * u], [rAt(46), 46 * u], [0, 46 * u]], { seg: 18 });
  K.cyl(g, K.BRASS.mid, 0, 9 * u, 0, rAt(12) + 0.006, 19 * ux + 0.006, 6 * u, { seg: 18 });
  K.ball(g, blue, 0, 46 * u, 0, rAt(46), rAt(46), rAt(46), { seg: 12 });
  rod(g, blue, [0, 46 * u, 0], -0.55, 0, 10 * u, rAt(46), 4.4 * ux, { seg: 12 });
  const j = [Math.sin(0.55) * 10 * u, 46 * u + Math.cos(0.55) * 10 * u];
  K.ball(g, blue, j[0], j[1], 0, 4.4 * ux, 4.4 * ux, 4.4 * ux, { seg: 10 });
  rod(g, blue, [j[0], j[1], 0], -1.9, 0, 13 * u, 4.4 * ux, 0.6 * ux, { seg: 10 });
  const lean = Math.atan2(12 * ux, 40 * u);
  const onCone = (x, y, fn) => { const r = rAt(y), xx = x * ux, z = Math.sqrt(Math.max(0, r * r - xx * xx)); fn(xx, y * u, z + 0.004, Math.asin(Math.min(1, xx / r))); };
  for (const [x, y, R] of [[-3, 32, 4.5], [7, 26, 3.6], [-9, 22, 2.8], [5, 40, 2.6]]) onCone(x, y, (xx, yy, z, ry) => star(g, '#ffe58a', xx, yy, z, R * ux, 0.006, { ry, rx: -lean }));
  onCone(1, 15.5, (xx, yy, z, ry) => K.slab(g, '#ffe58a', xx, yy, z, crescent(3.8 * ux), 0.006, { ry, rx: -lean, ink: false }));
};
BUILD.sock = (g, t) => BASES.sock(g, t, ['#e0545a', '#6a7fc9']);
BUILD.horseshoe = (g, t) => {   // an iron U, open side down, nail holes
  const u = t.w / 38, R = 13.5 * u, r = Math.min(4.5 * u, t.d * 0.45), cy = 16.2 * u, from = -0.32 * PI, arc = 1.64 * PI;
  hoop(g, '#a3a8b2', 0, cy, 0, R, r, { from, arc, seg: 26 });
  for (const s of [-1, 1]) K.ball(g, '#8b909b', s * Math.cos(from) * R, cy + Math.sin(from) * R, 0, r * 1.05, r * 0.7, r, { seg: 10 });
  for (const k of [1.1, 1.5, 1.9, 2.3]) for (const s of [-1, 1]) {
    const a = PI / 2 + s * k;
    K.ball(g, K.INK, Math.cos(a) * R, cy + Math.sin(a) * R, r * 0.85, 1.3 * u, 1.3 * u, 0.6 * u, { ink: false, seg: 8 });
  }
};
BUILD.skull = (g, t) => {   // a little grinning skull
  const u = t.w / 40, uy = t.h / 40, zs = Math.min(1, t.d / 0.4), bone = '#f2ead6';
  K.ball(g, bone, 0, 23 * uy, -1 * u, 17 * u, 16 * uy, 17 * u * zs, { seg: 18 });
  K.ball(g, bone, 0, 9 * uy, 3 * u * zs, 11 * u, 9 * uy, 11 * u * zs, { seg: 14 });
  for (const s of [-1, 1]) {
    K.ball(g, K.INK, s * 7 * u, 20 * uy, 13.6 * u * zs, 5 * u, 5.5 * uy, 2.4 * u, { ink: false, ry: s * 0.4, seg: 12 });
    K.ball(g, WHITE, s * 7 * u - 1.2 * u, 21.5 * uy, 15.4 * u * zs, 1.3 * u, 1.3 * uy, 0.6 * u, { ink: false, seg: 8 });
  }
  K.slab(g, K.INK, 0, 0, 15.6 * u * zs, [[0, 15 * uy], [-2.5 * u, 11 * uy], [2.5 * u, 11 * uy]], 0.006, { ink: false });
  for (const x of [-5, 0, 5]) K.box(g, K.INK, x * u, 4.5 * uy, (3 + Math.sqrt(Math.max(0, 121 - x * x)) * 0.86) * u * zs, 0.9 * u, 5 * uy, 0.006, { ry: Math.asin(x / 11), ink: false });
  K.box(g, K.INK, 0, 7 * uy, 13.4 * u * zs, 14 * u, 0.8 * uy, 0.006, { ink: false });
  glint(g, -8 * u, 33 * uy, 11 * u * zs, 4 * u, 2.4 * uy, 0.006, -0.5);
};

// ---------- tea things ----------
BUILD.teacup = (g, t) => BASES.teacup(g, t, ['#e57a9a'], true);
