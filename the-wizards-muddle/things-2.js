/* The Wizard's Muddle: models, part 2 of 3. See kit.js for the helpers and models.js for how
   they are finished. Each recipe builds into g, foot at y = 0, centred on x and z, front
   facing +z, filling t.w x t.h x t.d (bodies.js, in room units). */

import * as K from './kit.js';

export const BUILD = {};
export const BASES = {};

// ---------- constants ----------
const GLASS = '#dfe8f0';
const CORK = '#b98457';
const PI = Math.PI;

// ---------- small helpers ----------
// points along a quadratic curve p0 -> p1 bent towards c (n steps, p0 left out)
function quad(p0, c, p1, n = 6) {
  const out = [];
  for (let i = 1; i <= n; i++) {
    const s = i / n, a = (1 - s) * (1 - s), b = 2 * (1 - s) * s, d = s * s;
    out.push([a * p0[0] + b * c[0] + d * p1[0], a * p0[1] + b * c[1] + d * p1[1]]);
  }
  return out;
}
// a 2D outline drawn in the old canvas's pixels (y down, foot at 0) to units (y up)
const px = (pts, dx = 0) => pts.map(([x, y]) => [(x + dx) / 100, -y / 100]);
// flat facets on a mesh (a cut gem), instead of the smooth normals three.js gives round things
function facet(m) { m.geometry = m.geometry.toNonIndexed(); m.geometry.computeVertexNormals(); return m; }
// a rod with a round end (fingers, a thumb), standing on its foot, length L
function capsule(g, col, x, y, z, r, L, o = {}) {
  const pts = [[r * 0.9, 0], [r, r * 0.3]];
  for (let i = 0; i <= 5; i++) { const a = (i / 5) * PI / 2; pts.push([r * Math.cos(a), L - r + r * Math.sin(a)]); }
  return K.lathe(g, col, x, y, z, pts, { seg: 12, ...o });
}
// a glass bottle turned from its outline, with the liquid inside up to `level`
function bottle(g, prof, level, col) {
  K.lathe(g, GLASS, 0, 0, 0, prof, { glass: 0.3 });
  const liq = [[0, 0.012]];
  for (let i = 1; i < prof.length; i++) {
    const [r0, y0] = prof[i - 1], [r1, y1] = prof[i];
    if (y1 <= level) { liq.push([r1 * 0.9, Math.max(0.012, y1)]); continue; }
    if (y0 < level) { const s = (level - y0) / (y1 - y0); liq.push([(r0 + (r1 - r0) * s) * 0.9, level]); }
    break;
  }
  liq.push([0, level]);
  K.lathe(g, col, 0, 0, 0, liq);
}
// a spiral painted onto the front (side 1) or back (side -1) of an egg-shaped shell
function spiral(g, col, cx, cy, cz, rx, ry, rz, side, r = 0.008) {
  const pts = [];
  for (let a = 0; a < PI * 4.4; a += 0.3) {
    const k = 0.9 * (1 - a / (PI * 5)), x = Math.cos(a) * rx * k, y = Math.sin(a) * ry * k;
    const z = rz * Math.sqrt(Math.max(0, 1 - (x / rx) ** 2 - (y / ry) ** 2));
    pts.push([cx + x, cy + y, cz + side * (z + 0.004)]);
  }
  K.tube(g, col, pts, r, { ink: false, seg: 6 });
}
// a point on a turned outline (for spots on a teapot or a toadstool), at height y, turned a
function onLathe(prof, y, a, out = 0.004) {
  for (let i = 1; i < prof.length; i++) {
    const [r0, y0] = prof[i - 1], [r1, y1] = prof[i];
    if ((y - y0) * (y - y1) <= 0 && y1 !== y0) { const r = r0 + (r1 - r0) * (y - y0) / (y1 - y0) + out; return [Math.sin(a) * r, y, Math.cos(a) * r]; }
  }
  return [0, y, 0];
}

// ---------- the variant bases ----------
// an apple (and the green apple)
BASES.apple = (g, t, [col, deep]) => {
  const r = t.w / 2 * 0.98, h = t.h * 0.86;
  K.lathe(g, col, 0, 0, 0, [[0, h * 0.05], [r * 0.45, 0], [r * 0.85, h * 0.12], [r, h * 0.42], [r * 0.93, h * 0.68], [r * 0.62, h * 0.86], [r * 0.25, h * 0.84], [0, h * 0.76]]);
  K.ball(g, deep, 0, h * 0.03, 0, r * 0.3, 0.012, r * 0.3, { ink: false });
  K.cyl(g, '#5a3a24', 0.01, h * 0.86, 0, 0.008, 0.012, t.h * 0.26, { rz: -0.25 });
  K.slab(g, '#69b845', 0.06, h * 0.96, 0, [[0, 0], ...quad([0, 0], [0.04, 0.035], [0.09, 0.005]), ...quad([0.09, 0.005], [0.045, -0.025], [0, 0])], 0.012, { rx: 0.3, rz: 0.2 });
  K.ball(g, K.shade(col, 0.22), -r * 0.45, h * 0.58, r * 0.72, r * 0.12, r * 0.2, r * 0.06, { ink: false, ry: -0.6 });
};
BUILD.apple = (g, t) => BASES.apple(g, t, ['#f0504a', '#a8182a']);

// a feather standing on its edge (the physics lays it down)
BASES.feather = (g, t, [col, deep]) => {
  const w = t.w, h = t.h, y0 = h * 0.5, n = 10;
  const up = [], lo = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, x = -w / 2 + u * w * 0.96;
    up.push([x, y0 + h * 0.46 * Math.sin(PI * Math.pow(u, 0.75)) + u * h * 0.06]);
    lo.push([x, y0 - h * 0.36 * Math.sin(PI * u) + u * h * 0.06]);
  }
  K.slab(g, col, 0, 0, 0, [...up, ...lo.reverse()], t.d * 0.5);
  const inner = up.slice(2, n).map(([x, y]) => [x, y0 + (y - y0) * 0.55]).concat(lo.slice(1, n - 1).map(([x, y]) => [x, y0 + (y - y0) * 0.3]).reverse());
  for (const s of [1, -1]) K.slab(g, K.shade(col, 0.15), 0, 0, s * t.d * 0.27, inner, 0.004, { ink: false });
  K.tube(g, '#f3ead6', [[-w / 2 - 0.0, y0 - h * 0.05, 0], [0, y0 + h * 0.03, 0], [w * 0.46, y0 + h * 0.06, 0]], 0.009, { seg: 6 });
  for (const x of [-0.08, 0.03, 0.11]) for (const s of [1, -1]) K.tube(g, deep, [[x * w / 0.44, y0 + h * 0.08, s * t.d * 0.28], [(x + 0.03) * w / 0.44, y0 + h * 0.34, s * t.d * 0.28]], 0.004, { ink: false, seg: 4 });
};
BUILD.feather = (g, t) => BASES.feather(g, t, ['#5d8fe0', '#2f5fae']);

// a ball of yarn with a loose end
BASES.yarn = (g, t, [col, deep]) => {
  const r = t.w / 2 * 0.94, cy = t.w / 2;
  K.ball(g, col, 0, cy, 0, r);
  for (let i = 0; i < 5; i++) K.torus(g, deep, 0, cy, 0, r * 1.005, 0.008, { rx: 0.9, rz: 0.5 + i * 0.36, ink: false, seg: 24 });
  for (let i = 0; i < 3; i++) K.torus(g, deep, 0, cy, 0, r * 1.005, 0.008, { rx: -0.5, ry: 0.4, rz: 2.2 + i * 0.4, ink: false, seg: 24 });
  K.tube(g, col, [[r * 0.6, 0.03, r * 0.6], [r * 0.85, 0.012, r * 0.35], [r * 0.95, 0.012, r * 0.05]], 0.011, { seg: 6 });
  K.ball(g, K.shade(col, 0.15), -r * 0.4, cy + r * 0.45, r * 0.72, r * 0.18, r * 0.11, r * 0.06, { ink: false, rz: 0.5 });
};
BUILD.yarn = (g, t) => BASES.yarn(g, t, ['#e66d8e', '#b8466a']);

// ---------- odds and ends ----------
BUILD.cheese = (g, t) => {
  const w = t.w, h = t.h, d = t.d;
  K.slab(g, '#f7c948', 0, 0, 0, [[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h * 0.42]], d);
  // the sloping top, a shade lighter
  const sl = Math.atan2(h * 0.58, w);
  K.box(g, '#fde07a', 0, h * 0.71, 0, Math.hypot(w, h * 0.58) * 0.99, 0.006, d * 1.01, { rz: sl, ink: false });
  for (const [x, y, r] of [[-0.12, 0.09, 0.03], [0.0, 0.15, 0.024], [0.11, 0.12, 0.034], [-0.04, 0.05, 0.018], [0.12, 0.24, 0.02]]) K.ball(g, '#d9a52a', x, y, d / 2, r, r * 0.8, 0.008, { ink: false });
  for (const [z, y, r] of [[0.05, 0.1, 0.03], [-0.06, 0.18, 0.024]]) K.ball(g, '#d9a52a', w / 2, y, z, 0.008, r * 0.8, r, { ink: false });
};

BUILD.mortar = (g, t) => {
  const r = t.w / 2, h = t.h;
  const bowl = [[0, 0], [r * 0.55, 0], [r * 0.58, 0.03], [r * 0.82, h * 0.12], [r * 0.97, h * 0.3], [r, h * 0.5], [r * 0.86, h * 0.52], [r * 0.8, h * 0.4], [0, h * 0.36]];
  K.lathe(g, '#8d8680', 0, 0, 0, bowl);
  K.torus(g, '#a59d96', 0, h * 0.51, 0, r * 0.93, r * 0.07);
  K.cyl(g, '#5f7f3e', 0, h * 0.45, 0, r * 0.82, r * 0.8, 0.02, { ink: false });
  for (const [x, z] of [[-0.08, 0.04], [-0.02, 0.1], [0.1, -0.02], [0.03, -0.1]]) K.ball(g, '#9fd36a', x, h * 0.465, z, 0.022, 0.008, 0.012, { ink: false, ry: x * 20 });
  const L = h * 0.62;
  K.cyl(g, '#b8b0aa', 0.05, h * 0.62, 0.02, 0.032, 0.045, L, { rz: -0.5 });
  K.ball(g, '#a8a09a', 0.05 - Math.sin(0.5) * L / 2, h * 0.62 - Math.cos(0.5) * L / 2, 0.02, 0.046);   // the pestle's head, down in the bowl
};

BUILD.dice = (g, t) => {
  const s = Math.min(t.w, t.h, t.d) * 0.98, c = s / 2, f = c + 0.002, q = s * 0.26, pr = s * 0.08;
  K.box(g, '#f6f6fb', 0, c, 0, s, s, s);
  const pip = (x, y, z, ax) => K.ball(g, K.INK, x, y, z, ax === 'x' ? 0.004 : pr, ax === 'y' ? 0.004 : pr, ax === 'z' ? 0.004 : pr, { ink: false, seg: 10 });
  for (const k of [-1, 0, 1]) pip(k * q, c - k * q, f, 'z');                     // three on the front
  pip(0, s + 0.002, 0, 'y');                                                        // one on top
  pip(f, c + q, -q, 'x'); pip(f, c - q, q, 'x');                                    // two on the right
  for (const [a, b] of [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]]) pip(-f, c + a * q, b * q, 'x');   // five on the left
};

BUILD.shell = (g, t) => {
  const rx = t.w * 0.44, ry = t.h * 0.46, rz = t.d * 0.48, cx = 0.02, cy = t.h * 0.47;
  K.ball(g, '#d9a066', cx, cy, 0, rx, ry, rz);
  for (const s of [1, -1]) spiral(g, '#7a4a26', cx, cy, 0, rx, ry, rz, s, 0.009);
  K.ball(g, '#5a3a24', -t.w * 0.3, t.h * 0.16, 0, 0.06, 0.04, rz * 0.7, { rz: -0.4 });
  K.ball(g, K.shade('#d9a066', 0.18), -0.04, cy + ry * 0.6, rz * 0.6, 0.035, 0.016, 0.01, { ink: false, rz: -0.3 });
};

BUILD.acorn = (g, t) => {
  const r = t.w / 2 * 0.82, h = t.h;
  K.lathe(g, '#c98a3c', 0, 0, 0, [[0, 0], [r * 0.25, 0.012], [r * 0.7, h * 0.18], [r * 0.85, h * 0.4], [r * 0.82, h * 0.6], [0, h * 0.6]]);
  K.lathe(g, '#7a5230', 0, 0, 0, [[r * 0.92, h * 0.52], [r * 0.98, h * 0.6], [r * 0.85, h * 0.72], [r * 0.45, h * 0.8], [0, h * 0.82]]);
  K.torus(g, '#5e3c22', 0, h * 0.56, 0, r * 0.93, 0.012, { ink: false });
  for (let i = 0; i < 6; i++) { const a = i * PI / 3; K.tube(g, '#5e3c22', [[Math.sin(a) * r * 0.97, h * 0.6, Math.cos(a) * r * 0.97], [Math.sin(a + 0.4) * r * 0.6, h * 0.77, Math.cos(a + 0.4) * r * 0.6]], 0.005, { ink: false, seg: 4 }); }
  K.cyl(g, '#5a3a24', 0.006, h * 0.88, 0, 0.012, 0.016, h * 0.14, { rz: -0.3 });
  K.ball(g, K.shade('#c98a3c', 0.18), -r * 0.4, h * 0.32, r * 0.66, 0.012, 0.028, 0.008, { ink: false, ry: -0.5 });
};

BUILD.pinecone = (g, t) => {
  const r = t.w / 2, h = t.h, rows = 8;
  K.ball(g, '#6a4226', 0, h * 0.48, 0, r * 0.4, h * 0.44, r * 0.4);
  for (let i = 0; i < rows; i++) {     // tiers of scales, each a six-sided skirt turned half a scale from the last
    const u = i / (rows - 1), y = h * (0.07 + 0.8 * u), rr = r * (0.22 + 0.78 * Math.sin(PI * (0.12 + 0.83 * u)));
    K.cyl(g, i % 2 ? '#a8703f' : '#93603a', 0, y, 0, rr * 0.35, rr, h * 0.14, { seg: 6, ry: i * PI / 6 });
  }
  K.cyl(g, '#5a3a24', 0, h * 0.95, 0, 0.012, 0.016, h * 0.1);
};

BUILD.scallop = (g, t) => {
  const w = t.w, h = t.h, d = t.d, hy = h * 0.1, R = h * 0.9 - 0.0;
  const out = [[0, hy]];
  for (let i = 0; i <= 28; i++) {
    const a = PI * 0.24 + (i / 28) * PI * 0.52, bump = 1 + 0.035 * Math.abs(Math.sin(i / 28 * PI * 7));
    out.push([Math.cos(a) * R * 0.7 * bump * (w / 2 / (R * 0.7 * Math.cos(PI * 0.24))) * 0.98, hy + Math.sin(a) * (h - hy) * bump * 0.965]);
  }
  K.slab(g, '#f6a5a8', 0, 0, 0, out, d * 0.45);
  for (let i = -3; i <= 3; i++) {
    const a = PI / 2 - i * 0.2;
    for (const s of [1, -1]) K.tube(g, '#d06b78', [[0, hy + 0.02, s * d * 0.23], [Math.cos(a) * w * 0.25, hy + Math.sin(a) * (h - hy) * 0.55, s * d * 0.26], [Math.cos(a) * w * 0.44, hy + Math.sin(a) * (h - hy) * 0.88, s * d * 0.23]], 0.006, { ink: false, seg: 4 });
  }
  K.slab(g, '#f6a5a8', 0, 0, 0, [[-0.06, 0], [0.06, 0], [0.04, 0.06], [-0.04, 0.06]], d * 0.6);
};

// ---------- the cat's toys ----------
BUILD.mouse = (g, t) => {
  const col = '#a9a3b4', r = t.h * 0.43, L = t.w * 0.75, x0 = -t.w / 2 + 0.07;
  K.lathe(g, col, x0, r, 0, [[0, 0], [r * 0.75, L * 0.08], [r, L * 0.32], [r * 0.75, L * 0.65], [r * 0.3, L * 0.92], [0, L]], { rz: -PI / 2 });
  for (const s of [1, -1]) {
    K.ball(g, col, x0 + L * 0.62, r * 1.75, s * 0.04, 0.045, 0.045, 0.014, { ry: s * -0.4 });
    K.ball(g, '#f0a0b0', x0 + L * 0.62 + 0.004, r * 1.75, s * 0.046, 0.026, 0.026, 0.006, { ry: s * -0.4, ink: false });
    K.ball(g, K.INK, x0 + L * 0.8, r * 1.3, s * 0.035, 0.011, 0.011, 0.011, { ink: false });
  }
  K.ball(g, '#e57a9a', x0 + L + 0.002, r * 0.98, 0, 0.016, { ink: false });
  K.tube(g, '#f0a0b0', [[x0 + 0.01, r * 0.8, 0], [x0 - 0.05, r * 0.5, 0.02], [x0 - 0.065, 0.02, 0.05], [x0 - 0.03, 0.012, 0.075]], 0.009, { seg: 6 });
};

BUILD.duck = (g, t) => {
  const Y = '#ffd23f';
  K.ball(g, Y, -0.015, 0.085, 0, 0.14, 0.085, 0.11);
  K.ball(g, Y, -0.12, 0.12, 0, 0.04, 0.035, 0.05, { rz: 0.6 });
  K.ball(g, Y, 0.045, 0.2, 0, 0.075);
  K.ball(g, '#f08a24', 0.125, 0.19, 0, 0.042, 0.017, 0.034);
  for (const s of [1, -1]) {
    K.ball(g, K.INK, 0.085, 0.215, s * 0.058, 0.011, 0.013, 0.011, { ink: false });
    K.ball(g, K.shade(Y, -0.06), -0.03, 0.1, s * 0.1, 0.07, 0.04, 0.02, { rz: -0.25 });
  }
  K.ball(g, '#fff3b0', 0.02, 0.245, 0.045, 0.02, 0.012, 0.012, { ink: false, rz: 0.4 });
};

// ---------- potions and books ----------
BUILD['potion-black'] = (g, t) => {
  const r = t.w / 2 * 0.88, h = t.h;
  bottle(g, [[0, 0], [r * 0.8, 0], [r, 0.03], [r, h * 0.6], [r * 0.8, h * 0.72], [r * 0.36, h * 0.79], [r * 0.34, h * 0.88]], h * 0.64, '#3a2e4c');
  K.cyl(g, CORK, 0, h * 0.92, 0, r * 0.4, r * 0.36, h * 0.16);
  K.cyl(g, '#efe4c6', 0, h * 0.36, 0, r + 0.004, r + 0.004, h * 0.32, { seg: 20 });
  const z = r + 0.006;
  K.ball(g, K.INK, 0, h * 0.4, z, 0.05, 0.045, 0.006, { ink: false });
  K.box(g, K.INK, 0, h * 0.33, z, 0.06, 0.04, 0.008, { ink: false });
  for (const s of [-1, 1]) K.ball(g, '#efe4c6', s * 0.02, h * 0.395, z + 0.004, 0.013, 0.013, 0.004, { ink: false });
};

BUILD['potion-pink'] = (g, t) => {
  const r = t.w / 2 * 0.95, h = t.h;
  bottle(g, [[0, 0], [r * 0.6, 0], [r, 0.05], [r, h * 0.5], [r * 0.75, h * 0.64], [r * 0.34, h * 0.73], [r * 0.34, h * 0.84]], h * 0.62, '#ff8fc8');
  K.cyl(g, CORK, 0, h * 0.91, 0, r * 0.45, r * 0.4, h * 0.18);
};

BUILD['potion-teal'] = (g, t) => {
  const R = t.w / 2 * 0.92, h = t.h, cy = R, prof = [[0, 0]];
  for (let i = -8; i <= 6; i++) { const a = (i / 8) * PI / 2; prof.push([R * Math.cos(a), cy + R * Math.sin(a)]); }
  prof.push([R * 0.28, cy + R * 1.0], [R * 0.28, h * 0.84]);
  bottle(g, prof, h * 0.48, '#4fe0c8');
  K.cyl(g, CORK, 0, h * 0.9, 0, R * 0.36, R * 0.32, h * 0.2);
};

BUILD['book-purple'] = (g, t) => {
  const w = t.w, h = t.h, d = t.d, col = '#7d4bb0', deep = '#55307f', cv = 0.016;
  K.box(g, '#f3e8cc', 0.01, h / 2, 0, w - 0.03, h - 0.03, d - 0.02);
  for (const s of [1, -1]) K.box(g, col, 0.004, h / 2, s * (d / 2 - cv / 2), w - 0.008, h, cv);
  K.box(g, deep, -w / 2 + 0.02, h / 2, 0, 0.04, h, d + 0.004);
  for (const y of [0.07, h - 0.07]) {
    K.box(g, '#f0d27a', -w / 2 + 0.02, y, 0, 0.042, 0.012, d + 0.008, { ink: false });
    K.box(g, '#f0d27a', 0.02, y, d / 2 + 0.001, w - 0.07, 0.01, 0.002, { ink: false });
  }
  K.slab(g, '#f6e27a', 0.02, h / 2, d / 2 + 0.006, K.starPts(5, 0.085, 0.036), 0.01);
};

BUILD['book-open'] = (g, t) => {
  const w = t.w, h = t.h, d = t.d, pw = w / 2 - 0.02;
  K.box(g, '#7a3a2e', 0, 0.015, 0, w, 0.03, d);
  const top = (u) => 0.15 + 0.06 * Math.sin(PI / 2 * u) - 0.025 * u * u;   // u: 0 at the spine, 1 at the edge
  for (const s of [-1, 1]) {
    const pts = [[0, 0.03], [s * pw, 0.03]];
    for (let i = 10; i >= 0; i--) pts.push([s * pw * i / 10, top(i / 10)]);
    if (s < 0) pts.reverse();
    K.slab(g, '#f6ecd2', 0, 0, 0, pts, d - 0.04);
    for (let k = 0; k < 4; k++) {
      const z = -d * 0.3 + k * d * 0.16, line = [];
      for (let i = 2; i <= 8; i++) line.push([s * pw * i / 10, top(i / 10) + 0.004, z]);
      K.tube(g, '#8a6a74', line, 0.004, { ink: false, seg: 4 });
    }
  }
  K.slab(g, '#ffd86a', w * 0.25, top(0.5) + 0.006, d * 0.3, K.starPts(4, 0.04, 0.014), 0.008, { rx: -PI / 2 + 0.2, ink: false });
};

BUILD.ship = (g, t) => {
  const cx = -0.05, cy = t.h * 0.47, rx = t.w * 0.38, ry = t.h * 0.45;
  K.ball(g, GLASS, cx, cy, 0, rx, ry, ry, { glass: 0.28 });
  K.cyl(g, GLASS, cx + rx + 0.03, cy, 0, 0.045, 0.045, 0.1, { rz: PI / 2, glass: 0.28 });
  K.cyl(g, CORK, cx + rx + 0.1, cy, 0, 0.04, 0.04, 0.06, { rz: PI / 2 });
  K.ball(g, '#468cc8', cx, cy - ry * 0.55, 0, rx * 0.85, ry * 0.25, ry * 0.6);
  K.slab(g, '#8a5230', cx, cy - ry * 0.4, 0, [[-0.1, 0.04], [0.1, 0.04], [0.06, 0], [-0.07, 0]], 0.05);
  K.cyl(g, '#4a2c22', cx, cy, 0, 0.006, 0.006, ry * 1.4, { ink: false });
  K.slab(g, '#ffffff', cx + 0.008, cy - ry * 0.25, 0, [[0, 0], [0.08, 0], [0, ry * 1.05]], 0.006);
  K.slab(g, '#ffffff', cx - 0.008, cy - ry * 0.25, 0, [[0, 0], [-0.06, 0], [0, ry * 0.9]], 0.006);
  K.slab(g, '#e0404a', cx, cy + ry * 0.66, 0, [[0, 0], [0.04, -0.012], [0, -0.024]], 0.004, { ink: false });
};

// ---------- light and sparkle ----------
BUILD.candelabra = (g, t) => {
  const B = K.BRASS, h = t.h, rb = t.d / 2 * 0.95;
  K.lathe(g, B.mid, 0, 0, 0, [[0, 0], [rb, 0], [rb, 0.015], [rb * 0.6, 0.04], [0.03, 0.06]]);
  K.cyl(g, B.mid, 0, h * 0.33, 0, 0.022, 0.026, h * 0.56);
  K.ball(g, B.light, 0, h * 0.24, 0, 0.034, 0.026, 0.034);
  K.tube(g, B.mid, [[-0.2, h * 0.6, 0], [-0.19, h * 0.47, 0], [-0.1, h * 0.4, 0], [0, h * 0.39, 0], [0.1, h * 0.4, 0], [0.19, h * 0.47, 0], [0.2, h * 0.6, 0]], 0.014);
  for (const [x, y] of [[-0.2, h * 0.6], [0, h * 0.66], [0.2, h * 0.6]]) {
    K.cyl(g, B.mid, x, y, 0, 0.05, 0.025, 0.025);
    K.cyl(g, '#fbf1d9', x, y + 0.075, 0, 0.03, 0.03, 0.13);
    K.cyl(g, K.INK, x, y + 0.148, 0, 0.004, 0.004, 0.02, { ink: false });
    K.ball(g, '#ffcf5a', x, y + 0.18, 0, 0.022, 0.038, 0.022, { glow: true, live: 'flame' });
  }
};

BUILD.star = (g, t) => {
  const R = Math.min(t.w, t.h) / 2 * 0.98, cy = t.h / 2, d = t.d;
  K.slab(g, '#ffd84a', 0, cy, 0, K.starPts(5, R, R * 0.45), d * 0.7);
  K.slab(g, '#fff3a0', 0, cy, d * 0.36, K.starPts(5, R * 0.72, R * 0.32), 0.008, { glow: true, live: 'twinkle' });
  const z = d * 0.36 + 0.008;
  for (const s of [-1, 1]) {
    K.ball(g, K.INK, s * 0.035, cy + 0.005, z, 0.012, 0.016, 0.004, { ink: false });
    K.ball(g, '#ff8a8a', s * 0.065, cy - 0.03, z, 0.018, 0.011, 0.003, { ink: false });
  }
  K.torus(g, K.INK, 0, cy - 0.022, z, 0.022, 0.004, { arc: PI * 0.8, rx: -PI / 2, ry: -PI * 0.1 - PI, ink: false, seg: 12 });
};

BUILD.ruby = (g, t) => {
  const r = t.w / 2, h = t.h;
  const m = K.lathe(g, '#e0304a', 0, 0, 0, [[0, 0], [r, h * 0.62], [r * 0.6, h], [0, h]], { seg: 8 });
  m.scale.z = Math.min(1, t.d / t.w);
  facet(m);
  const top = K.cyl(g, '#ff9fb0', 0, h + 0.001, 0, r * 0.58, r * 0.58, 0.003, { seg: 8, ink: false });
  top.scale.z = m.scale.z;
  K.ball(g, '#ffffff', -r * 0.35, h * 0.8, r * 0.62 * m.scale.z, 0.012, 0.012, 0.004, { ink: false });
};

BUILD.crown = (g, t) => {
  const B = K.BRASS, r = t.w / 2 * 0.92, h = t.h, n = 7;
  K.lathe(g, B.mid, 0, 0, 0, [[r * 0.9, 0], [r, 0.005], [r, h * 0.36], [r * 0.9, h * 0.36], [r * 0.9, 0]], { seg: 24 });
  K.torus(g, B.light, 0, 0.012, 0, r, 0.012, { seg: 24 });
  K.cyl(g, '#8e2a3a', 0, h * 0.3, 0, r * 0.88, r * 0.88, h * 0.1, { ink: false });
  for (let i = 0; i < n; i++) {
    const a = (i / n) * PI * 2;
    K.slab(g, i % 2 ? B.mid : '#f2bf45', Math.sin(a) * r * 0.97, h * 0.3, Math.cos(a) * r * 0.97, [[-0.055, 0], [0.055, 0], [0, h * 0.58]], 0.014, { ry: a });
    K.ball(g, '#fff3c4', Math.sin(a) * r * 0.97, h * 0.92, Math.cos(a) * r * 0.97, 0.022, 0.022, 0.022, { ink: false });
  }
  for (const [a, col] of [[-0.45, '#e0304a'], [0, '#3d7be0'], [0.45, '#2fb36b']]) K.ball(g, col, Math.sin(a) * (r + 0.006), h * 0.19, Math.cos(a) * (r + 0.006), 0.026, 0.024, 0.012, { ry: a });
};

// ---------- growing things ----------
BUILD['mushroom-blue'] = (g, t) => {
  const R = t.w / 2 * 0.98, h = t.h, cap0 = h * 0.5, col = '#4f7fe0';
  K.lathe(g, '#f6ecd6', 0, 0, 0, [[0, 0], [R * 0.36, 0], [R * 0.4, h * 0.2], [R * 0.32, h * 0.56], [0, h * 0.56]]);
  const cap = [[0, cap0 + 0.02], [R * 0.9, cap0 - 0.005]];
  for (let i = 0; i <= 8; i++) { const a = (i / 8) * PI / 2; cap.push([R * Math.cos(a), cap0 + (h - cap0) * Math.sin(a)]); }
  K.lathe(g, col, 0, 0, 0, cap);
  for (const [e, a, s] of [[0.5, -0.5, 0.032], [0.9, 0.5, 0.026], [0.35, 0.55, 0.024], [0.3, -1.4, 0.022], [0.55, 1.6, 0.026], [0.45, 2.6, 0.024]]) {
    K.ball(g, '#fff6e8', Math.sin(a) * R * Math.cos(e), cap0 + (h - cap0) * Math.sin(e), Math.cos(a) * R * Math.cos(e), s, s * 0.8, s, { ink: false });
  }
};

BUILD.cactus = (g, t) => {
  const r = t.w / 2, h = t.h, G = '#5aa64a';
  K.lathe(g, '#d07a4a', 0, 0, 0, [[0, 0], [r * 0.62, 0], [r * 0.78, h * 0.3], [0, h * 0.3]]);
  K.lathe(g, '#e08e5c', 0, 0, 0, [[r * 0.6, h * 0.27], [r * 0.84, h * 0.27], [r * 0.84, h * 0.37], [r * 0.6, h * 0.37], [0, h * 0.34]]);
  const top = h * 0.9, cr = r * 0.36, col = [[cr, h * 0.3]];
  for (let i = 0; i <= 5; i++) { const a = (i / 5) * PI / 2; col.push([cr * Math.cos(a), top - cr + cr * Math.sin(a)]); }
  K.lathe(g, G, 0, 0, 0, col, { seg: 10 });
  const ar = 0.03;
  K.tube(g, G, [[-cr * 0.5, h * 0.5, 0], [-r * 0.65, h * 0.5, 0], [-r * 0.8, h * 0.56, 0], [-r * 0.8, h * 0.66, 0]], ar, { seg: 8 });
  K.ball(g, G, -r * 0.8, h * 0.66, 0, ar);
  K.tube(g, G, [[cr * 0.5, h * 0.56, 0], [r * 0.6, h * 0.56, 0], [r * 0.74, h * 0.62, 0], [r * 0.74, h * 0.74, 0]], ar, { seg: 8 });
  K.ball(g, G, r * 0.74, h * 0.74, 0, ar);
  for (const [x, y] of [[-0.02, 0.78], [0.02, 0.66], [-0.025, 0.55], [0.02, 0.46], [-0.13, 0.6], [0.12, 0.68]]) K.box(g, '#e8f0c8', x, h * y, cr * 0.98, 0.026, 0.006, 0.006, { ink: false });
  K.ball(g, '#ff7aa8', 0, top + 0.012, 0, 0.032, 0.022, 0.032);
};

BUILD.vase = (g, t) => {
  const r = t.w / 2 * 0.95, h = t.h, B = '#4f87c9';
  K.lathe(g, B, 0, 0, 0, [[0, 0], [r * 0.5, 0], [r * 0.85, h * 0.07], [r, h * 0.2], [r * 0.75, h * 0.34], [r * 0.36, h * 0.42], [r * 0.4, h * 0.46], [r * 0.25, h * 0.46], [0, h * 0.4]]);
  K.torus(g, '#d4e6ff', 0, h * 0.2, 0, r * 1.0, 0.008, { ink: false });
  K.cyl(g, '#3d6fae', 0, h * 0.455, 0, r * 0.3, r * 0.3, 0.004, { ink: false });
  const petals = (k) => Array.from({ length: 30 }, (_, i) => { const a = (i / 30) * PI * 2, rr = k * (0.65 + 0.35 * Math.abs(Math.cos(2.5 * a))); return [Math.cos(a) * rr, Math.sin(a) * rr]; });
  for (const [x, y, z, col] of [[-0.1, 0.81, 0.02, '#ff7aa8'], [0.01, 0.91, -0.02, '#ffd84a'], [0.105, 0.78, 0.01, '#a77fe0']]) {
    K.tube(g, '#4f8a35', [[x * 0.15, h * 0.44, 0], [x * 0.4, h * 0.6, z * 0.5], [x, h * y, z]], 0.008, { seg: 5 });
    K.slab(g, col, x, h * y, z + 0.008, petals(0.05), 0.014);
    K.ball(g, '#fff3c4', x, h * y, z + 0.018, 0.016, 0.016, 0.008, { ink: false });
  }
  K.ball(g, '#69b845', -0.045, h * 0.6, 0.01, 0.035, 0.014, 0.008, { rz: 0.6 });
};

// ---------- creatures ----------
BUILD.snail = (g, t) => {
  const body = '#e8cfa0';
  K.ball(g, body, 0.0, 0.04, 0, t.w * 0.44, 0.04, t.d * 0.32);
  K.ball(g, body, t.w * 0.35, 0.085, 0, 0.042, 0.068, 0.044, { rz: -0.35 });
  for (const s of [1, -1]) {
    K.tube(g, body, [[t.w * 0.37, 0.14, s * 0.015], [t.w * 0.4, 0.19, s * 0.03], [t.w * 0.43, 0.225, s * 0.035]], 0.007, { seg: 5 });
    K.ball(g, K.INK, t.w * 0.43, 0.228, s * 0.035, 0.014, { ink: false });
  }
  const sx = -t.w * 0.06, sy = t.h * 0.56, rx = t.h * 0.42, ry = t.h * 0.42, rz = t.d * 0.42;
  K.ball(g, '#c97a4a', sx, sy, 0, rx, ry, rz);
  for (const s of [1, -1]) spiral(g, '#7a3a1e', sx, sy, 0, rx, ry, rz, s, 0.008);
};

BUILD.spider = (g, t) => {
  const C = '#2c2a3a';
  K.ball(g, C, 0, 0.095, -0.04, 0.064, 0.06, 0.072);
  K.ball(g, C, 0, 0.085, 0.06, 0.045, 0.04, 0.042);
  for (const s of [1, -1]) {
    [0.75, 0.25, -0.2, -0.65].forEach((a, i) => {
      const at = (k) => [s * Math.cos(a) * k, Math.sin(a) * k];
      const [x1, z1] = at(0.03), [x2, z2] = at(0.085), [x3, z3] = at(0.125), [x4, z4] = at(0.142);
      K.tube(g, C, [[x1, 0.095, z1], [x2, 0.18 - i * 0.006, z2], [x3, 0.1, z3], [x4, 0.006, z4]], 0.0065, { seg: 5 });
    });
    K.ball(g, '#ffffff', s * 0.016, 0.098, 0.096, 0.013, { ink: false });
    K.ball(g, K.INK, s * 0.016, 0.098, 0.106, 0.006, { ink: false });
  }
  K.ball(g, '#6a6680', -0.025, 0.135, 0.0, 0.022, 0.012, 0.02, { ink: false, rz: 0.4 });
};

// ---------- to eat ----------
BUILD.cupcake = (g, t) => {
  const r = t.w / 2, h = t.h;
  K.cyl(g, '#ff9ec4', 0, h * 0.22, 0, r * 0.9, r * 0.66, h * 0.44, { seg: 12 });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2 + 0.26; K.box(g, '#d0608e', Math.sin(a) * r * 0.79, h * 0.22, Math.cos(a) * r * 0.79, 0.008, h * 0.4, 0.008, { ry: a, rx: Math.cos(a) * 0.25, rz: -Math.sin(a) * 0.25, ink: false }); }
  K.lathe(g, '#fff3e6', 0, 0, 0, [[0, h * 0.42], [r * 0.96, h * 0.42], [r, h * 0.5], [r * 0.82, h * 0.58], [r * 0.86, h * 0.64], [r * 0.6, h * 0.72], [r * 0.6, h * 0.76], [r * 0.3, h * 0.82], [0, h * 0.84]]);
  K.ball(g, '#e0304a', 0, h * 0.88, 0, 0.034);
  K.tube(g, '#4a2c22', [[0, h * 0.95, 0], [0.01, h * 0.99, 0], [0.025, h * 1.0, 0]], 0.004, { seg: 4 });
  for (const [a, y, col] of [[-0.5, 0.56, '#5fc0f0'], [0.6, 0.62, '#ffd84a'], [0.1, 0.5, '#7fd36a'], [1.4, 0.55, '#5fc0f0'], [-1.5, 0.6, '#ffd84a']]) K.box(g, col, Math.sin(a) * r * 0.86, h * y, Math.cos(a) * r * 0.86, 0.026, 0.008, 0.008, { ry: a, rz: a * 2, ink: false });
};

BUILD.bread = (g, t) => {
  const d = t.d, w = t.w;
  const pts = px([[-24, -2], ...quad([-24, -2], [-26, -20], [-12, -24]), ...quad([-12, -24], [0, -28], [12, -24]), ...quad([12, -24], [26, -20], [24, -2]), ...quad([24, -2], [0, 2], [-24, -2])].map(([x, y]) => [x * w / 0.5 / 1.0, y]));
  K.slab(g, '#d89a4a', 0, 0, 0, pts.slice(0, -1), d * 0.92);
  K.box(g, '#b87430', 0, 0.012, 0, w * 0.9, 0.024, d * 0.9, { ink: false });
  for (const x of [-0.12, 0, 0.12]) {
    const y = 0.255 - Math.abs(x) * 0.25;
    K.tube(g, '#f6d39a', [[x - 0.03, y - 0.012, d * 0.34], [x, y + 0.004, 0], [x + 0.03, y - 0.012, -d * 0.34]], 0.011, { ink: false, seg: 5 });
  }
};

BUILD.carrot = (g, t) => {
  const r = t.h * 0.42, x0 = -t.w / 2 + 0.07, L = t.w - 0.075;
  K.lathe(g, '#f08a24', x0, r + 0.004, 0, [[0, 0], [r * 0.85, 0.01], [r, 0.05], [r * 0.7, L * 0.45], [r * 0.3, L * 0.85], [0, L]], { rz: -PI / 2, seg: 14 });
  for (const [u, k] of [[0.22, 0.88], [0.45, 0.68], [0.65, 0.5]]) K.torus(g, '#c86a14', x0 + L * u, r + 0.004, 0, r * k, 0.005, { rz: PI / 2, ink: false, arc: PI, seg: 14 });
  for (const [a, z] of [[-0.6, 0.02], [-0.2, -0.025], [0.2, 0.025], [0.6, -0.02]]) K.ball(g, '#5aa64a', x0 - Math.cos(a) * 0.035, r + 0.004 + Math.sin(a) * 0.04, z, 0.05, 0.016, 0.014, { rz: -a });
};

BUILD.teapot = (g, t) => {
  const W = '#f3eef6', h = t.h;
  const prof = [[0, 0.03], [0.12, 0.03], [0.165, h * 0.2], [0.178, h * 0.42], [0.15, h * 0.65], [0.1, h * 0.78], [0, h * 0.8]];
  K.lathe(g, W, 0, 0, 0, prof);
  K.cyl(g, '#e3dceb', 0, 0.016, 0, 0.11, 0.11, 0.032);
  K.lathe(g, '#e3dceb', 0, 0, 0, [[0.112, h * 0.77], [0.112, h * 0.8], [0.06, h * 0.87], [0, h * 0.885]]);
  K.ball(g, '#e57a9a', 0, h * 0.915, 0, 0.026);
  K.tube(g, W, [[0.13, h * 0.3, 0], [0.2, h * 0.38, 0], [0.235, h * 0.55, 0], [0.265, h * 0.72, 0]], 0.022, { seg: 8 });
  K.torus(g, W, -0.18, h * 0.47, 0, 0.075, 0.018, { rx: PI / 2 });
  for (const [y, a] of [[0.4, -0.35], [0.3, 0.05], [0.42, 0.4], [0.56, -0.05], [0.58, 0.55], [0.25, -0.8]]) {
    const [x, yy, z] = onLathe(prof, h * y, a, 0.0);
    K.ball(g, '#6aa3e0', x, yy, z, 0.019, 0.019, 0.019, { ink: false });
  }
};

// ---------- tools ----------
BUILD.hammer = (g, t) => {
  const h = t.h;
  K.cyl(g, K.WOOD.light, -0.07, h * 0.42, 0, 0.026, 0.03, 0.44, { rz: PI / 2 });
  K.box(g, '#a3a8b2', 0.17, h * 0.5, 0, 0.1, h * 0.86, t.d * 0.8);
  K.box(g, '#c3c6cc', 0.17, h * 0.92, 0, 0.11, 0.03, t.d * 0.85);
  K.tube(g, '#8c929c', [[0.21, h * 0.25, 0], [0.26, h * 0.22, 0], [0.285, h * 0.38, 0]], 0.02, { seg: 6 });
  K.ball(g, K.WOOD.mid, -0.29, h * 0.42, 0, 0.012, 0.03, 0.03);
};

BUILD.paintbrush = (g, t) => {
  const h = t.h;
  K.cyl(g, '#c4413c', 0, h * 0.29, 0, 0.022, 0.03, h * 0.56);
  K.ball(g, '#c4413c', 0, 0.02, 0, 0.03, 0.02, 0.03);
  K.cyl(g, K.SILVER.mid, 0, h * 0.63, 0, 0.034, 0.03, h * 0.15);
  K.lathe(g, '#d8b07a', 0, 0, 0, [[0.03, h * 0.7], [0.04, h * 0.78], [0.032, h * 0.88], [0, h * 0.99]]);
  K.lathe(g, '#3d7be0', 0, 0, 0, [[0.036, h * 0.84], [0.034, h * 0.88], [0.016, h * 0.95], [0, h]], { ink: false });
  K.torus(g, K.SILVER.dark, 0, h * 0.6, 0, 0.032, 0.004, { ink: false });
};

BUILD.duster = (g, t) => {
  const h = t.h;
  K.cyl(g, K.WOOD.mid, 0, h * 0.28, 0, 0.022, 0.026, h * 0.56);
  K.cyl(g, K.BRASS.mid, 0, h * 0.57, 0, 0.038, 0.032, h * 0.07);
  const L = h * 0.21, y0 = h * 0.58;
  for (const [a, col, z] of [[-0.6, '#e0545a', -0.02], [-0.3, '#ffd84a', 0.01], [0, '#6aa3e0', -0.01], [0.3, '#7fd36a', 0.01], [0.6, '#c27cf0', -0.02]]) {
    K.ball(g, col, -Math.sin(a) * L * 0.95, y0 + Math.cos(a) * L, z, 0.058, L, 0.032, { rz: a });
  }
  for (const [a, col] of [[0.45, '#f08a24'], [-0.45, '#5fe0d0']]) K.ball(g, col, 0, y0 + Math.cos(a) * L * 0.9, Math.sin(a) * L * 0.6, 0.05, L * 0.9, 0.03, { ry: PI / 2, rz: a });
};

BUILD.cog = (g, t) => {
  const ro = Math.min(t.w, t.h) / 2 * 0.99, ri = ro * 0.76, n = 9, pts = [];
  for (let i = 0; i < n * 4; i++) { const a = (i / (n * 4)) * PI * 2 + 0.1, r = (i % 4 < 2) ? ro : ri; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
  K.slab(g, '#a9aeb8', 0, t.h / 2, 0, pts, t.d * 0.75, { holes: [K.ring(16, ro * 0.3).reverse()] });
  K.torus(g, '#d8dce4', 0, t.h / 2, t.d * 0.38, ri * 0.72, 0.008, { rx: PI / 2, ink: false });
  K.torus(g, '#5d6270', 0, t.h / 2, 0, ro * 0.3, 0.012, { rx: PI / 2, ink: false });
};

BUILD.magnet = (g, t) => {
  const R = Math.min(t.w, t.h) / 2 * 0.95, r = R * 0.46, cy = t.h - R, foot = 0.06, d = t.d * 0.8, pts = [[-R, foot], [-R, cy]];
  for (let i = 1; i < 16; i++) { const a = PI - (i / 16) * PI; pts.push([Math.cos(a) * R, cy + Math.sin(a) * R]); }
  pts.push([R, cy], [R, foot], [r, foot], [r, cy]);
  for (let i = 1; i < 16; i++) { const a = (i / 16) * PI; pts.push([Math.cos(a) * r, cy + Math.sin(a) * r]); }
  pts.push([-r, cy], [-r, foot]);
  K.slab(g, '#e0404a', 0, 0, 0, pts, d);
  for (const s of [-1, 1]) K.box(g, K.SILVER.light, s * (R + r) / 2, foot / 2, 0, R - r, foot, d);
  K.ball(g, '#ff8a8a', -R * 0.55, cy + R * 0.62, d / 2 + 0.002, 0.03, 0.014, 0.004, { rz: 0.7, ink: false });
};

BUILD.padlock = (g, t) => {
  const h = t.h, bw = t.w * 0.92, bh = h * 0.55, R = bw * 0.33;
  K.box(g, K.BRASS.mid, 0, bh / 2, 0, bw, bh, t.d * 0.85);
  K.box(g, K.BRASS.light, 0, bh - 0.012, 0, bw * 1.02, 0.024, t.d * 0.88);
  K.torus(g, K.SILVER.mid, 0, bh + 0.035, 0, R, 0.02, { rx: -PI / 2, arc: PI });
  for (const s of [-1, 1]) K.cyl(g, K.SILVER.mid, s * R, bh + 0.0, 0, 0.02, 0.02, 0.07);
  K.ball(g, K.INK, 0, bh * 0.56, t.d * 0.43, 0.024, 0.024, 0.004, { ink: false });
  K.box(g, K.INK, 0, bh * 0.4, t.d * 0.43, 0.018, 0.05, 0.006, { ink: false });
};

BUILD.globe = (g, t) => {
  const h = t.h, R = 0.16, cy = h - R - 0.03;
  K.lathe(g, K.WOOD.mid, 0, 0, 0, [[0, 0], [0.14, 0], [0.14, 0.02], [0.08, 0.045], [0, 0.05]]);
  K.cyl(g, K.WOOD.mid, 0, 0.11, 0, 0.018, 0.024, 0.13);
  K.ball(g, '#4f9ae0', 0, cy, 0, R);
  for (const [e, a, s] of [[0.4, -0.4, 0.075], [-0.25, 0.4, 0.065], [0.1, 1.9, 0.08], [0.3, -2.4, 0.07], [-0.5, -1.3, 0.06], [0.7, 1.0, 0.05]]) {
    const k = R - s * 0.8;      // land: a ball sunk into the globe, so only a patch shows
    K.ball(g, '#6cc25a', Math.sin(a) * Math.cos(e) * k, cy + Math.sin(e) * k, Math.cos(a) * Math.cos(e) * k, s, s, s, { ink: false, seg: 12 });
  }
  K.torus(g, K.BRASS.mid, 0, cy, 0, R + 0.022, 0.012, { rx: -PI / 2, ry: -0.35 * PI, arc: PI * 1.25 });
  K.ball(g, '#ffffff', -0.06, cy + 0.08, 0.12, 0.03, 0.016, 0.006, { ink: false, rz: 0.6 });
};

BUILD.envelope = (g, t) => {
  const w = t.w * 0.96, h = t.h * 0.94, cy = h / 2, P = '#f6ecd2';
  K.box(g, P, 0, cy, -0.004, w, h, 0.016);
  K.slab(g, '#efe0bc', 0, 0, 0.006, [[-w / 2, h], [0, h * 0.42], [w / 2, h]], 0.004);
  for (const s of [-1, 1]) K.tube(g, '#c8b48a', [[s * w / 2, 0.004, 0.006], [s * w * 0.16, h * 0.4, 0.006]], 0.003, { ink: false, seg: 4 });
  K.cyl(g, '#c4313c', 0, h * 0.45, 0.011, 0.045, 0.045, 0.01, { rx: PI / 2 });
  K.slab(g, '#8e1d2a', 0, h * 0.45, 0.017, K.starPts(5, 0.026, 0.011), 0.003, { ink: false });
};

// ---------- to wear ----------
BUILD.boot = (g, t) => {
  const d = t.d, dx = -3;
  const pts = px([[-12, -48], [4, -48], [5, -20], ...quad([5, -20], [20, -18], [20, -6]), [20, -4], [-14, -4], [-13, -30]], dx);
  K.slab(g, '#8a5a3a', 0, 0, 0, pts, d * 0.78);
  K.box(g, '#3b2a24', 0.03 / 1 - 0.0, 0.025, 0, 0.36, 0.05, d * 0.88);
  K.box(g, '#6e4231', -0.07, 0.47, 0, 0.19, 0.06, d * 0.86);
  for (let i = 0; i < 4; i++) {
    const y = 0.37 - i * 0.06;
    for (const s of [-1, 1]) K.box(g, '#f0d27a', -0.04, y, d * 0.39 + 0.002, 0.07, 0.01, 0.004, { rz: s * 0.45, ink: false });
  }
};

BUILD.glove = (g, t) => {
  const G = '#5aa64a', d = t.d;
  K.box(g, G, 0, 0.14, 0, 0.26, 0.15, d * 0.75);
  for (const [x, top] of [[-0.095, 0.3], [-0.035, 0.38], [0.035, 0.38], [0.095, 0.32]]) capsule(g, G, x, 0.12, 0, 0.029, top - 0.12);
  capsule(g, G, -0.13, 0.11, 0, 0.03, 0.12, { rz: 0.85 });
  K.box(g, '#f6efe0', 0, 0.045, 0, 0.28, 0.09, d * 0.9);
  K.box(g, '#e0545a', 0, 0.045, 0, 0.284, 0.022, d * 0.92, { ink: false });
};

// ---------- to play with ----------
BUILD.teddy = (g, t) => {
  const B = '#b07a4e', L = '#e6c59a';
  K.ball(g, B, 0, 0.15, -0.02, 0.13, 0.13, 0.11);
  K.ball(g, '#d9a774', 0, 0.15, 0.065, 0.075, 0.08, 0.04, { ink: false });
  for (const s of [-1, 1]) {
    K.ball(g, B, s * 0.09, 0.05, 0.05, 0.065, 0.05, 0.09);
    K.ball(g, L, s * 0.09, 0.05, 0.135, 0.035, 0.028, 0.008, { ink: false });
    K.ball(g, B, s * 0.13, 0.17, 0.03, 0.045, 0.075, 0.045, { rz: s * 0.5 });
    K.ball(g, B, s * 0.085, 0.405, -0.01, 0.045, 0.045, 0.03);
    K.ball(g, L, s * 0.085, 0.405, 0.012, 0.024, 0.024, 0.01, { ink: false });
    K.ball(g, K.INK, s * 0.045, 0.35, 0.095, 0.012, 0.012, 0.008, { ink: false });
  }
  K.ball(g, B, 0, 0.33, 0, 0.11);
  K.ball(g, L, 0, 0.305, 0.085, 0.05, 0.038, 0.035);
  K.ball(g, K.INK, 0, 0.32, 0.118, 0.016, 0.011, 0.008, { ink: false });
  for (const s of [-1, 1]) K.cyl(g, '#e0545a', s * 0.03, 0.225, 0.09, 0.01, 0.028, 0.05, { rz: s * PI / 2 });
  K.ball(g, '#c43a44', 0, 0.225, 0.1, 0.014);
};
