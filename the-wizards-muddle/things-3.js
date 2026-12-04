/* The Wizard's Muddle: models, part 3 of 3. See kit.js for the helpers and models.js for how
   they are finished. Each recipe builds into g, foot at y = 0, centred on x and z, front
   facing +z, filling t.w x t.h x t.d (bodies.js, in room units). */

import * as K from './kit.js';

// ---------- constants ----------
const PI = Math.PI;
const NO = { ink: false };

// ---------- outline helpers (2D points for slabs) ----------
// a cubic bezier from p0 to p3, n points (p0 left out, so runs can be joined)
function bez(p0, p1, p2, p3, n = 8) {
  const out = [];
  for (let i = 1; i <= n; i++) {
    const s = i / n, u = 1 - s;
    out.push([u * u * u * p0[0] + 3 * u * u * s * p1[0] + 3 * u * s * s * p2[0] + s * s * s * p3[0],
      u * u * u * p0[1] + 3 * u * u * s * p1[1] + 3 * u * s * s * p2[1] + s * s * s * p3[1]]);
  }
  return out;
}
// an ellipse outline, turned by rot
function oval(cx, cy, rx, ry, rot = 0, n = 16) {
  const c = Math.cos(rot), s = Math.sin(rot);
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * PI * 2, x = Math.cos(a) * rx, y = Math.sin(a) * ry;
    return [cx + x * c - y * s, cy + x * s + y * c];
  });
}
// a rounded rectangle outline, w x h about (cx, cy)
function rrect(w, h, r, cx = 0, cy = 0) {
  const out = [], hw = w / 2 - r, hh = h / 2 - r;
  for (const [qx, qy, a0] of [[hw, hh, 0], [-hw, hh, PI / 2], [-hw, -hh, PI], [hw, -hh, PI * 1.5]]) {
    for (let i = 0; i <= 3; i++) { const a = a0 + (i / 3) * PI / 2; out.push([cx + qx + Math.cos(a) * r, cy + qy + Math.sin(a) * r]); }
  }
  return out;
}
// 2D drawing px (y down, foot at 0) to model units (y up)
const px = (pts, k = 0.01) => pts.map(([x, y]) => [x * k, -y * k]);
// a point on an ellipsoid's surface in direction (dx, dy, dz), pulled in by k
function onBall(c, r, d, k = 1) {
  const l = Math.hypot(d[0] / r[0], d[1] / r[1], d[2] / r[2]);
  return [c[0] + (d[0] / l) * k, c[1] + (d[1] / l) * k, c[2] + (d[2] / l) * k];
}

// ---------- shared shapes ----------
// a glass jar with a brass lid; returns the inside radius and the glass height
function jar(g, t, tint, op = 0.45) {
  const r = t.w / 2 - 0.006, hb = t.h - 0.07;
  K.lathe(g, '#dfe8f0', 0, 0, 0, [[0, 0], [r - 0.03, 0], [r, 0.03], [r, hb - 0.02], [r - 0.02, hb], [0, hb]], { glass: 0.28 });
  if (tint) K.lathe(g, tint, 0, 0, 0, [[0, 0.008], [r - 0.035, 0.008], [r - 0.008, 0.035], [r - 0.008, hb - 0.03], [0, hb - 0.03]], { glass: op });
  K.cyl(g, K.BRASS.mid, 0, hb + 0.03, 0, r - 0.015, r - 0.01, 0.07, { seg: 18 });
  K.torus(g, K.BRASS.light, 0, hb + 0.05, 0, r - 0.012, 0.008, NO);
  return { r: r - 0.012, hb };
}
// balls piled in a jar's bottom: n of radius br, in rings
function pile(g, cols, r, n, br, h0, o = {}) {
  let i = 0;
  for (let layer = 0; i < n; layer++) {
    const y = h0 + br + layer * br * 1.7, per = layer % 2 ? 5 : 6;
    for (let k = 0; k < per && i < n; k++, i++) {
      const a = (k / per) * PI * 2 + layer * 0.5, rr = r - br - 0.006;
      o.make(cols[i % cols.length], Math.cos(a) * rr, y, Math.sin(a) * rr, i);
    }
    if (i < n && layer % 2 === 0) { o.make(cols[(i + 2) % cols.length], 0, y, 0, i); i++; }
  }
}

export const BUILD = {};
export const BASES = {
  // the rubber ball (and its colour variants): a ball with a cream band round it
  ball(g, t, [col, deep]) {
    const r = t.w / 2;
    K.ball(g, col, 0, r, 0, r);
    K.torus(g, '#fff3e6', 0, r, 0, r * 0.93, r * 0.16, { rz: -0.4, rx: 0.25, ink: false, seg: 24 });
    K.ball(g, K.shade(col, 0.22), -r * 0.38, r * 1.5, r * 0.55, r * 0.2, r * 0.13, r * 0.1, { rz: 0.6, ink: false });
    K.ball(g, deep, r * 0.5, r * 0.55, -r * 0.55, r * 0.25, r * 0.2, r * 0.2, { ink: false });
  },
};

// ---------- toys ----------
BUILD.ball = (g, t) => BASES.ball(g, t, ['#e0404a', '#9c1b2a']);

BUILD.top = (g, t) => {
  const k = t.w / 0.3;
  K.lathe(g, '#ffd84a', 0, 0, 0, [[0, 0], [0.02 * k, 0.02 * k], [0.14 * k, 0.17 * k], [0.145 * k, 0.21 * k], [0.11 * k, 0.255 * k], [0, 0.27 * k]], { seg: 18 });
  K.cyl(g, '#e0545a', 0, 0.185 * k, 0, 0.146 * k, 0.137 * k, 0.04 * k, { ink: false, seg: 18 });
  K.cyl(g, '#3d7be0', 0, 0.1 * k, 0, 0.104 * k, 0.076 * k, 0.035 * k, { ink: false, seg: 18 });
  K.cyl(g, K.WOOD.mid, 0, 0.3 * k, 0, 0.022, 0.026, 0.08 * k, { seg: 10 });
  K.ball(g, K.WOOD.light, 0, t.h - 0.018, 0, 0.026, 0.018, 0.026);
  K.ball(g, '#fff6b8', -0.06 * k, 0.225 * k, 0.07 * k, 0.025, 0.014, 0.014, { rz: 0.5, ink: false });
};

BUILD.flute = (g, t) => {
  const r = t.h / 2 - 0.006, L = t.w;
  K.cyl(g, '#c98a4c', 0, t.h / 2, 0, r, r, L - 0.02, { rz: PI / 2, seg: 14 });
  for (const s of [-1, 1]) K.cyl(g, '#a8683a', s * (L / 2 - 0.035), t.h / 2, 0, r + 0.006, r + 0.006, 0.025, { rz: PI / 2, seg: 14 });
  for (const x of [-0.2, -0.02, 0.06, 0.14, 0.22]) K.cyl(g, K.INK, x, t.h / 2 + r * 0.55, r * 0.62, 0.012, 0.012, 0.03, { rx: 0.85, seg: 8, ink: false });
  K.ball(g, '#e8b070', 0, t.h / 2 + r * 0.6, -r * 0.3, L * 0.42, 0.01, 0.012, { ink: false });
};

BUILD.drum = (g, t) => {
  const r = t.w / 2 - 0.012;
  K.cyl(g, '#d8434e', 0, 0.13, 0, r, r, 0.2, { seg: 18 });
  K.cyl(g, '#f6e8c8', 0, 0.02, 0, r + 0.01, r + 0.01, 0.04, { seg: 18 });
  K.cyl(g, '#f6e8c8', 0, 0.235, 0, r + 0.01, r + 0.01, 0.03, { seg: 18 });
  K.cyl(g, '#f6ecd2', 0, 0.25, 0, r - 0.004, r - 0.004, 0.012, { seg: 18, ink: false });
  const zig = [];
  for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2; zig.push([Math.cos(a) * (r + 0.004), i % 2 ? 0.05 : 0.21, Math.sin(a) * (r + 0.004)]); }
  K.tube(g, '#f6e8c8', zig, 0.007, { closed: true, ink: false, steps: 72, seg: 5 });
  for (const s of [-1, 1]) {
    const x0 = s * 0.03, top = [s * 0.12, t.h - 0.02, 0.05];
    K.tube(g, K.WOOD.light, [[x0, 0.255, 0.03], [(x0 + top[0]) / 2, (0.255 + top[1]) / 2, 0.04], top], 0.012, { seg: 8 });
    K.ball(g, K.WOOD.edge, ...top, 0.022);
  }
};

BUILD.cards = (g, t) => {
  const cw = 0.18, ch = 0.24;
  const back = K.slab(g, '#3d5fb4', -0.06, ch / 2 + 0.005, -0.05, rrect(cw, ch, 0.02), 0.012, { rz: 0.25 });
  K.slab(g, '#f6e27a', -0.06, ch / 2 + 0.005, -0.05, rrect(cw - 0.03, ch - 0.03, 0.01), 0.016, { rz: 0.25, ink: false, holes: [rrect(cw - 0.046, ch - 0.046, 0.008).reverse()] });
  void back;
  K.slab(g, '#fffaf0', 0.06, ch / 2 + 0.01, 0.04, rrect(cw, ch, 0.02), 0.012, { rz: -0.15 });
  const heart = [[0, -0.045], ...bez([0, -0.045], [-0.07, 0.005], [-0.04, 0.06], [0, 0.025], 6), ...bez([0, 0.025], [0.04, 0.06], [0.07, 0.005], [0, -0.045], 6)];
  heart.pop();
  K.slab(g, '#d8323f', 0.065, 0.1, 0.04, heart, 0.018, { rz: -0.15, ink: false });
  // the K in the corner, as three strokes
  K.box(g, '#d8323f', 0.0, 0.205, 0.04, 0.008, 0.04, 0.018, { rz: -0.15, ink: false });
  K.box(g, '#d8323f', 0.012, 0.212, 0.04, 0.007, 0.026, 0.018, { rz: -0.85, ink: false });
  K.box(g, '#d8323f', 0.012, 0.195, 0.04, 0.007, 0.024, 0.018, { rz: 0.5, ink: false });
  // a card lying under them, so the pile fills its depth
  K.box(g, '#3d5fb4', 0, 0.004, 0, 0.24, 0.008, 0.2, { ry: 0.3 });
};

BUILD.knight = (g, t) => {
  const c = '#3a2f3e';
  K.lathe(g, c, 0, 0, 0, [[0, 0], [0.11, 0], [0.11, 0.045], [0.09, 0.07], [0.07, 0.085], [0, 0.085]], { seg: 18 });
  const head = px([[-8, -6], [-6, -24], [-5.5, -31], [-3, -36], [2, -40], [4, -36], [8, -33.5], [10, -29], [11.5, -24], [7, -21], [2, -25], [3, -19], [5, -13], [8, -6]]);
  K.slab(g, c, 0, 0, 0, head, 0.13);
  for (const s of [-1, 1]) K.ball(g, '#f0d27a', 0.035, 0.31, s * 0.065, 0.013, 0.013, 0.006, NO);
  K.tube(g, '#6a5a70', [[-0.05, 0.3, 0], [-0.03, 0.25, 0], [-0.06, 0.17, 0], [-0.065, 0.11, 0]], 0.012, NO);
  K.ball(g, '#55485c', -0.065, 0.12, 0, 0.012, 0.012, 0.067, NO);
  K.ball(g, '#5a4e60', 0.1, 0.235, 0, 0.018, 0.012, 0.03, NO);
};

// ---------- jars ----------
BUILD['jar-eyes'] = (g, t) => {
  const { r } = jar(g, t, '#b8ecb0', 0.4);
  for (const [x, y, z, er, lx, ly] of [[-0.06, 0.07, 0.05, 0.055, 0.2, 0.1], [0.06, 0.075, 0.04, 0.058, -0.1, 0], [-0.02, 0.18, 0.06, 0.05, 0.3, 0.2], [0.07, 0.22, 0.0, 0.045, -0.3, -0.1], [-0.07, 0.27, 0.0, 0.042, 0.1, 0.3]]) {
    K.ball(g, '#fbf6ee', x, y, z, er, er, er, { seg: 12 });
    const d = [lx, ly, 1], l = Math.hypot(...d);
    K.ball(g, '#3d7be0', x + (d[0] / l) * er * 0.78, y + (d[1] / l) * er * 0.78, z + (d[2] / l) * er * 0.78, er * 0.48, er * 0.48, er * 0.3, { ry: Math.atan2(lx, 1), rx: -ly, ink: false, seg: 10 });
    K.ball(g, K.INK, x + (d[0] / l) * er * 0.98, y + (d[1] / l) * er * 0.98, z + (d[2] / l) * er * 0.98, er * 0.22, er * 0.22, er * 0.12, { ry: Math.atan2(lx, 1), rx: -ly, ink: false, seg: 8 });
  }
  void r;
};

BUILD['jar-honey'] = (g, t) => {
  const { r, hb } = jar(g, t, null);
  K.lathe(g, '#f2a92a', 0, 0, 0, [[0, 0.006], [r - 0.03, 0.006], [r - 0.004, 0.035], [r - 0.004, hb - 0.035], [0, hb - 0.035]]);
  K.box(g, '#ffd98a', -r * 0.55, hb * 0.5, r * 0.75, 0.025, hb * 0.6, 0.02, { ry: -0.6, ink: false });
  K.cyl(g, '#fff3d6', 0, hb * 0.46, 0, r + 0.014, r + 0.014, 0.11, { seg: 18 });
  K.box(g, '#8a5a1e', 0, hb * 0.48, r + 0.016, 0.12, 0.016, 0.01, NO);
  K.box(g, '#8a5a1e', 0, hb * 0.43, r + 0.016, 0.08, 0.01, 0.01, NO);
  K.ball(g, '#f2a92a', -0.07, hb + 0.02, r * 0.78 + 0.01, 0.022, 0.05, 0.02, { rx: 0.15 });
  K.ball(g, '#f2a92a', -0.07, hb - 0.035, r + 0.018, 0.015, 0.025, 0.012, NO);
};

BUILD['jar-fireflies'] = (g, t) => {
  const { hb } = jar(g, t, '#1e2850', 0.3);
  for (const [x, y, z] of [[-0.06, 0.1, 0.05], [0.06, 0.16, 0.06], [-0.03, 0.27, 0.04], [0.07, 0.29, -0.02], [0, 0.07, -0.05], [-0.08, 0.2, -0.02], [0.02, hb - 0.08, 0.07]]) {
    K.ball(g, '#f2ffa0', x, y, z, 0.026, 0.026, 0.026, { glow: true, live: 'firefly', seg: 8 });
  }
};

BUILD['jar-buttons'] = (g, t) => {
  const { r } = jar(g, t, null);
  const cols = ['#e0545a', '#3d7be0', '#ffd84a', '#5aa64a', '#c27cf0', '#f08a24'];
  pile(g, cols, r, 15, 0.034, 0, { make(c, x, y, z, i) {
    K.cyl(g, c, x, y, z, 0.034, 0.034, 0.014, { rx: 1.1 + (i % 3) * 0.3, rz: (i * 0.9) % 1.2 - 0.6, seg: 12, ink: i % 2 === 0 });
  } });
  for (const [x, y] of [[-0.01, 0.13], [0.07, 0.04]]) K.ball(g, K.INK, x, y, r - 0.004, 0.006, 0.006, 0.004, NO);
};

BUILD['jar-marbles'] = (g, t) => {
  const { r } = jar(g, t, null);
  const cols = ['#4fb8f0', '#ef4b5c', '#8ef05b', '#ffd84f', '#c27cf0'];
  pile(g, cols, r, 16, 0.034, 0, { make(c, x, y, z) {
    K.ball(g, c, x, y, z, 0.034, 0.034, 0.034, { seg: 10, ink: false });
  } });
  for (const [x, y] of [[0.03, 0.06], [-0.05, 0.12]]) K.ball(g, '#ffffff', x, y, r - 0.004, 0.009, 0.007, 0.005, NO);
};

// ---------- about the house ----------
BUILD.broom = (g, t) => {
  K.cyl(g, K.WOOD.light, 0, 0.58, 0, 0.022, 0.024, 0.64, { seg: 10 });
  const b = K.cyl(g, '#d9b46a', 0, 0.13, 0, 0.05, t.w / 2 - 0.01, 0.26, { seg: 14 });
  b.scale.z = (t.d / t.w) * 0.95;
  for (let i = -2; i <= 2; i++) K.tube(g, '#a8803e', [[i * 0.018, 0.24, 0.045], [i * 0.04, 0.12, 0.075], [i * 0.055, 0.01, 0.095]], 0.004, { ink: false, seg: 4 });
  K.cyl(g, '#c4413c', 0, 0.27, 0, 0.058, 0.058, 0.06, { seg: 14 });
  K.torus(g, '#e0a83a', 0, 0.27, 0, 0.06, 0.008, NO);
  K.ball(g, K.WOOD.edge, 0, t.h - 0.015, 0, 0.026, 0.018, 0.026);
};

BUILD.umbrella = (g, t) => {
  K.lathe(g, '#7d4bb0', 0, 0, 0, [[0.02, 0.1], [0.075, 0.1], [0.088, 0.22], [0.08, 0.38], [0.05, 0.55], [0.012, 0.66], [0, 0.665]], { seg: 8 });
  for (let i = 0; i < 8; i += 2) {
    const a = (i / 8) * PI * 2, c = Math.cos(a), s = Math.sin(a);
    K.tube(g, '#4e2a78', [[c * 0.077, 0.105, s * 0.077], [c * 0.09, 0.22, s * 0.09], [c * 0.083, 0.38, s * 0.083], [c * 0.052, 0.55, s * 0.052], [c * 0.014, 0.655, s * 0.014]], 0.005, { ink: false, seg: 4 });
  }
  K.torus(g, '#e8d0ff', 0, 0.38, 0, 0.08, 0.008, NO);
  K.cyl(g, K.WOOD.mid, 0, 0.07, 0, 0.018, 0.018, 0.08, { seg: 10 });
  K.tube(g, K.WOOD.mid, [[0, 0.05, 0], [0, 0.025, 0], [-0.025, 0.012, 0], [-0.055, 0.016, 0], [-0.07, 0.04, 0]], 0.015, { seg: 8 });
  K.cyl(g, K.BRASS.mid, 0, 0.68, 0, 0.006, 0.012, 0.04, { seg: 8 });
};

BUILD.clock = (g, t) => {
  const d = t.d - 0.04;
  const arch = [[-0.2, 0.03]];
  for (let i = 0; i <= 14; i++) { const a = PI - (i / 14) * PI; arch.push([Math.cos(a) * 0.2, 0.3 + Math.sin(a) * 0.22]); }
  arch.push([0.2, 0.03]);
  K.slab(g, K.WOOD.mid, 0, 0, 0, arch, d);
  K.box(g, K.WOOD.dark, 0, 0.02, 0, t.w, 0.04, t.d);
  K.box(g, K.WOOD.dark, 0, 0.105, d / 2 + 0.005, 0.16, 0.07, 0.012);
  K.ball(g, K.BRASS.light, 0, 0.105, d / 2 + 0.014, 0.012, 0.012, 0.008, NO);
  const fz = d / 2;
  K.cyl(g, K.BRASS.mid, 0, 0.3, fz + 0.01, 0.13, 0.13, 0.025, { rx: PI / 2, seg: 20 });
  K.cyl(g, '#fbf4e2', 0, 0.3, fz + 0.02, 0.105, 0.105, 0.012, { rx: PI / 2, seg: 20 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * PI * 2, big = i % 3 === 0;
    K.box(g, K.INK, Math.sin(a) * 0.088, 0.3 + Math.cos(a) * 0.088, fz + 0.027, big ? 0.012 : 0.007, big ? 0.026 : 0.014, 0.006, { rz: -a, ink: false });
  }
  K.box(g, K.INK, 0.022, 0.288, fz + 0.032, 0.05, 0.012, 0.006, { rz: -0.55, ink: false });   // hour hand
  K.box(g, K.INK, -0.005, 0.338, fz + 0.034, 0.01, 0.08, 0.006, { rz: 0.12, ink: false });     // minute hand
  K.ball(g, K.BRASS.dark, 0, 0.3, fz + 0.036, 0.01, 0.01, 0.006, NO);
};

BUILD.mirror = (g, t) => {
  const d = t.d - 0.02;
  K.box(g, K.SILVER.mid, 0, 0.13, 0, 0.06, 0.26, d * 0.8);
  K.ball(g, K.SILVER.light, 0, 0.02, 0, 0.04, 0.02, d * 0.45);
  const rim = K.cyl(g, K.SILVER.mid, 0, 0.4, 0, 0.13, 0.13, d, { rx: PI / 2, seg: 22 });
  rim.scale.z = 1.15;   // the cylinder's own z is the face's height once turned
  const face = K.cyl(g, '#bcd6ee', 0, 0.4, 0.004, 0.1, 0.1, d, { rx: PI / 2, seg: 22, ink: false });
  face.scale.z = 1.2;
  K.box(g, '#ffffff', -0.03, 0.45, d / 2 + 0.006, 0.08, 0.014, 0.004, { rz: 0.55, ink: false });
  K.box(g, '#ffffff', -0.005, 0.49, d / 2 + 0.006, 0.05, 0.012, 0.004, { rz: 0.55, ink: false });
  K.ball(g, K.SILVER.light, 0, 0.27, 0, 0.035, 0.025, d * 0.55);
};

BUILD.comb = (g, t) => {
  const w = t.w, h = t.h, n = 15, tw = (w - 0.02) / n;
  const pts = [[-w / 2, h], [w / 2, h], [w / 2, h * 0.5]];
  for (let i = 0; i < n; i++) {
    const x = w / 2 - 0.01 - i * tw;
    pts.push([x, 0.005], [x - tw * 0.55, 0.005], [x - tw * 0.55, h * 0.5]);
  }
  pts.push([-w / 2, h * 0.5]);
  K.slab(g, '#d07a4a', 0, 0, 0, pts, t.d * 0.6);
  K.box(g, '#e8a070', 0, h * 0.82, t.d * 0.3, w * 0.85, 0.012, 0.004, NO);
};

BUILD.scales = (g, t) => {
  K.cyl(g, K.BRASS.dark, 0, 0.02, 0, 0.1, 0.12, 0.04, { seg: 18 });
  K.cyl(g, K.BRASS.mid, 0, 0.22, 0, 0.018, 0.024, 0.38, { seg: 10 });
  K.box(g, K.BRASS.mid, 0, 0.405, 0, 0.42, 0.022, 0.03, { rz: -0.06 });
  K.ball(g, K.BRASS.light, 0, 0.43, 0, 0.035);
  for (const [x, y] of [[-0.19, 0.42], [0.19, 0.39]]) {
    const py = y - 0.2;
    K.lathe(g, K.BRASS.mid, x, py, 0, [[0, 0], [0.04, 0.002], [0.08, 0.025], [0.09, 0.04], [0.085, 0.042], [0, 0.03]], { seg: 16 });
    K.tube(g, K.BRASS.dark, [[x - 0.07, py + 0.04, 0], [x, y, 0], [x + 0.07, py + 0.04, 0]], 0.004, { seg: 4, steps: 16 });
    K.tube(g, K.BRASS.dark, [[x, py + 0.04, -0.07], [x, y, 0], [x, py + 0.04, 0.07]], 0.004, { seg: 4, steps: 16, ink: false });
  }
};

BUILD.gift = (g, t) => {
  const s = t.w - 0.04;
  K.box(g, '#4fb8a0', 0, 0.15, 0, s, 0.3, s);
  K.box(g, '#5fc8b0', 0, 0.32, 0, t.w, 0.06, t.w);
  K.box(g, '#ffd84a', 0, 0.175, 0, 0.07, 0.35, t.w + 0.008, NO);
  K.box(g, '#ffd84a', 0, 0.175, 0, t.w + 0.008, 0.35, 0.07, NO);
  for (const sx of [-1, 1]) K.torus(g, '#ffd84a', sx * 0.045, 0.37, 0, 0.042, 0.016, { rx: PI / 2, ry: sx * 0.35, rz: sx * -0.3 });
  K.ball(g, '#f0b23a', 0, 0.36, 0, 0.026);
};

// ---------- to eat and drink ----------
BUILD.lollipop = (g, t) => {
  K.cyl(g, '#fbf6ee', 0, 0.17, 0, 0.012, 0.012, 0.34, { seg: 8 });
  const r = t.w / 2 - 0.01, cy = t.h - r - 0.005;
  K.cyl(g, '#ff7aa8', 0, cy, 0, r, r, t.d * 0.7, { rx: PI / 2, seg: 22 });
  for (const s of [1, -1]) {
    const sp = [];
    for (let a = 0.4; a < PI * 6; a += 0.35) { const rr = r * 0.92 * (a / (PI * 6)); sp.push([Math.cos(a) * rr * s, cy + Math.sin(a) * rr, s * t.d * 0.35]); }
    K.tube(g, '#fff3f8', sp, 0.008, { ink: false, seg: 4 });
  }
};

BUILD.lemon = (g, t) => {
  const ry = t.h / 2, rz = t.d / 2;
  K.ball(g, '#ffe14a', 0, ry, 0, t.w / 2 - 0.03, ry, rz);
  for (const s of [-1, 1]) K.ball(g, '#e8c020', s * (t.w / 2 - 0.03), ry, 0, 0.03, 0.026, 0.026, { seg: 10 });
  K.ball(g, '#fff6a8', -0.04, ry * 1.55, rz * 0.5, 0.045, 0.02, 0.02, { rz: 0.15, ink: false });
};

BUILD.banana = (g, t) => {
  const r = 0.045, c = '#ffd84a';
  const path = [[-0.19, 0.17, 0], [-0.11, 0.085, 0], [0, 0.05, 0], [0.11, 0.08, 0], [0.2, 0.15, 0]];
  K.tube(g, c, path, r, { seg: 5, steps: 30 });
  K.ball(g, c, 0.2, 0.15, 0, r, r, r, { seg: 10 });
  K.ball(g, c, -0.19, 0.17, 0, r, r, r, { seg: 10 });
  K.tube(g, '#d8a820', path.slice(1, 4).map(([x, y]) => [x, y - 0.03, 0.033]), 0.006, { ink: false, seg: 4 });
  K.cyl(g, '#7a5a2a', -0.215, 0.195, 0, 0.012, 0.018, 0.05, { rz: 0.85, seg: 6 });
  K.ball(g, '#4a3420', 0.235, 0.16, 0, 0.012, 0.016, 0.016, NO);
};

BUILD.donut = (g, t) => {
  const R = t.w / 2 - 0.07, r = 0.068;
  const d = K.torus(g, '#d99a52', 0, 0.09, 0, R, r, { seg: 22 });
  d.scale.y = 1.25;
  const ice = K.torus(g, '#ff8fc0', 0, 0.145, 0, R, r * 0.97, { seg: 22 });
  ice.scale.y = 0.72;
  const cols = ['#ffffff', '#4fb8f0', '#ffd84a', '#8ef05b'];
  for (let i = 0; i < 12; i++) {
    const a = i * 0.53 + 0.2, rr = R + ((i % 3) - 1) * 0.03;
    K.box(g, cols[i % 4], Math.cos(a) * rr, 0.197 - Math.abs((i % 3) - 1) * 0.012, Math.sin(a) * rr, 0.028, 0.01, 0.01, { ry: a * 2.3, ink: false });
  }
};

BUILD.pie = (g, t) => {
  const R = t.w / 2;
  K.cyl(g, '#c0c6d0', 0, 0.075, 0, R - 0.005, R - 0.05, 0.15, { seg: 22 });
  const f = K.ball(g, '#b8323e', 0, 0.15, 0, R - 0.035, 0.05, R - 0.035, { seg: 20 });
  void f;
  K.torus(g, '#e8b066', 0, 0.16, 0, R - 0.03, 0.03, { seg: 24 });
  const fr = R - 0.035;
  for (const dir of [0, 1]) for (const o of [-0.12, 0, 0.12]) {
    const L = Math.sqrt(fr * fr - o * o), pts = [];
    for (let i = 0; i <= 6; i++) {
      const u = -L + (i / 6) * L * 2, yy = 0.15 + 0.05 * Math.sqrt(Math.max(0, 1 - (u * u + o * o) / (fr * fr))) + 0.008 + dir * 0.006;
      pts.push(dir ? [o, yy, u] : [u, yy, o]);
    }
    K.tube(g, '#e8b066', pts, 0.016, { seg: 6 });
  }
};

BUILD.milk = (g, t) => {
  const prof = [[0, 0], [0.085, 0], [0.1, 0.025], [0.1, 0.24], [0.075, 0.32], [0.05, 0.38], [0.05, 0.44], [0, 0.44]];
  K.lathe(g, '#e8f0f6', 0, 0, 0, prof, { glass: 0.3 });
  K.lathe(g, '#fbfbf6', 0, 0, 0, [[0, 0.004], [0.08, 0.004], [0.094, 0.025], [0.094, 0.24], [0.072, 0.31], [0.065, 0.335], [0, 0.335]]);
  K.cyl(g, '#5aa0e0', 0, 0.47, 0, 0.058, 0.058, 0.06, { seg: 14 });
  K.cyl(g, '#5aa0e0', 0, 0.155, 0, 0.104, 0.104, 0.09, { seg: 18 });
  K.box(g, '#ffffff', 0, 0.155, 0.106, 0.09, 0.025, 0.006, NO);
};

BUILD['apple-gold'] = (g, t) => {
  const k = t.w / 0.35;
  K.lathe(g, '#f2c23a', 0, 0, 0, [[0, 0.025 * k], [0.07 * k, 0], [0.14 * k, 0.04 * k], [0.17 * k, 0.13 * k], [0.16 * k, 0.22 * k], [0.11 * k, 0.29 * k], [0.04 * k, 0.29 * k], [0, 0.26 * k]], { seg: 18 });
  K.tube(g, '#6a4a20', [[0, 0.26 * k, 0], [0.006, 0.3 * k, 0], [0.025, 0.335 * k, 0]], 0.011, { seg: 6 });
  K.slab(g, K.BRASS.mid, 0.03, 0.31 * k, 0, oval(0.05, 0, 0.05, 0.02, 0.35, 10), 0.012, { ry: 0.4 });
  K.ball(g, '#fff3a0', -0.07 * k, 0.19 * k, 0.11 * k, 0.03, 0.05, 0.02, { ry: -0.5, rz: -0.3, ink: false });
  K.slab(g, '#ffffff', 0.07 * k, 0.16 * k, 0.15 * k, K.starPts(4, 0.035, 0.01), 0.008, { ry: 0.4, ink: false });
  K.ball(g, '#b8801a', 0, 0.01, 0, 0.03, 0.01, 0.03, NO);
};

// ---------- creatures and toys ----------
BUILD.bone = (g, t) => {
  const c = '#f6efe0', y = t.h / 2;
  K.cyl(g, c, 0, y, 0, 0.042, 0.042, t.w - 0.12, { rz: PI / 2, seg: 12 });
  for (const sx of [-1, 1]) for (const dy of [-1, 1]) K.ball(g, c, sx * (t.w / 2 - 0.05), y + dy * 0.04, 0, 0.05, 0.05, 0.06, { seg: 12 });
  K.ball(g, '#fffaf0', -0.05, y + 0.03, 0.03, 0.08, 0.008, 0.008, NO);
};

BUILD.fishbowl = (g, t) => {
  const c = t.w / 2, R = c - 0.01;
  const shell = [];
  for (let i = 0; i <= 12; i++) { const a = 0.42 + (i / 12) * (2.62 - 0.42); shell.push([R * Math.sin(a), c - R * Math.cos(a)]); }
  K.lathe(g, '#d2ebff', 0, 0, 0, [[0, shell[0][1]], ...shell], { glass: 0.22, seg: 22 });
  const top = shell[shell.length - 1];
  K.torus(g, '#d2ebff', 0, top[1], 0, top[0], 0.012, { glass: 0.5, seg: 22 });
  const wr = R - 0.012, water = [];
  for (let i = 0; i <= 10; i++) { const a = 0.45 + (i / 10) * (1.95 - 0.45); water.push([wr * Math.sin(a), c - wr * Math.cos(a)]); }
  const wy = water[water.length - 1][1];
  K.lathe(g, '#50aae6', 0, 0, 0, [[0, water[0][1]], ...water, [0, wy]], { glass: 0.28, seg: 22 });
  K.cyl(g, '#c9a46a', 0, 0.06, 0, 0.14, 0.09, 0.045, { seg: 16 });
  K.tube(g, '#5aa64a', [[-0.08, 0.07, -0.02], [-0.1, 0.14, -0.03], [-0.07, 0.2, -0.02], [-0.09, 0.26, -0.03]], 0.012, { seg: 6 });
  const fy = 0.22;
  K.ball(g, '#f08a24', 0.03, fy, 0.03, 0.075, 0.048, 0.036, { seg: 14 });
  const tail = K.cyl(g, '#f08a24', -0.06, fy, 0.03, 0, 0.045, 0.06, { rz: -PI / 2, seg: 10 });
  tail.scale.z = 0.35;
  K.cyl(g, '#ffb060', 0.025, fy + 0.05, 0.03, 0, 0.025, 0.03, { rz: -0.4, seg: 8, ink: false });
  K.ball(g, K.INK, 0.075, fy + 0.012, 0.058, 0.01, 0.01, 0.006, NO);
};

BUILD.bat = (g, t) => {
  const half = [[4, 16], [9, 21.5], [14, 23.5], [19.5, 23], [25, 21], [22.5, 17], [22, 10], [18, 11.5], [14, 7], [11, 9.5], [8, 9.5], [4, 8]];
  const k = (t.w / 2) / 25 * 0.99;
  const pts = [...half.map(([x, y]) => [x * k, y * k]), ...half.slice().reverse().map(([x, y]) => [-x * k, y * k])];
  const yo = -0.04;
  for (const s of [-1, 1]) K.slab(g, '#3a3346', 0, yo, 0, pts.filter(([x]) => x * s > 0), 0.018, { ry: s * 0.25 });
  K.ball(g, '#4a4256', 0, 0.12, 0, 0.06, 0.08, 0.055, { seg: 14 });
  for (const s of [-1, 1]) K.cyl(g, '#4a4256', s * 0.035, 0.215, 0, 0, 0.02, 0.06, { rz: -s * 0.25, seg: 8 });
  for (const s of [-1, 1]) K.ball(g, '#ffd84a', s * 0.022, 0.15, 0.047, 0.012, 0.012, 0.008, NO);
  K.box(g, '#f6f2ec', 0, 0.115, 0.054, 0.02, 0.008, 0.004, NO);
};

BUILD.bunny = (g, t) => {
  const c = '#f6f2ec';
  K.ball(g, c, 0, 0.115, -0.01, 0.13, 0.11, 0.11);
  K.ball(g, c, 0, 0.265, 0.02, 0.1, 0.09, 0.09);
  for (const s of [-1, 1]) {
    K.ball(g, c, s * 0.05, 0.38, 0.0, 0.04, 0.1, 0.03, { rz: -s * 0.15 });
    K.ball(g, '#f6b0c0', s * 0.05, 0.375, 0.022, 0.02, 0.07, 0.012, { rz: -s * 0.15, ink: false });
    K.ball(g, K.INK, s * 0.036, 0.275, 0.098, 0.014, 0.017, 0.008, NO);
    K.ball(g, c, s * 0.08, 0.025, 0.07, 0.05, 0.03, 0.055);
  }
  K.ball(g, '#e57a9a', 0, 0.245, 0.11, 0.016, 0.012, 0.01, NO);
  K.torus(g, '#7fb8e0', 0, 0.19, 0.015, 0.075, 0.016, { rx: 0.15 });
  K.ball(g, '#ffffff', 0, 0.12, -0.12, 0.035);
};

BUILD.ladybird = (g, t) => {
  const C = [0, 0.1, -0.015], Rr = [0.13, 0.1, 0.1];
  K.cyl(g, '#2c2a3a', 0, 0.02, -0.015, 0.1, 0.08, 0.04, { seg: 16 }).scale.x = 1.15;
  K.ball(g, '#e0303e', ...C, ...Rr, { seg: 18 });
  K.ball(g, '#2c2a3a', 0, 0.085, 0.085, 0.06, 0.05, 0.035, { seg: 12 });
  for (const s of [-1, 1]) K.ball(g, '#ffffff', s * 0.024, 0.1, 0.116, 0.011, 0.011, 0.006, NO);
  K.tube(g, K.INK, [onBall(C, Rr, [0, 0.4, 1], 1.0), onBall(C, Rr, [0, 1, 0.2], 1.0), onBall(C, Rr, [0, 1, -0.8], 1.0), onBall(C, Rr, [0, 0.3, -1], 1.0)], 0.006, { ink: false, seg: 4 });
  for (const [dx, dy, dz, sr] of [[0.6, 0.7, 0.3, 0.03], [-0.6, 0.7, 0.3, 0.03], [0.65, 0.5, -0.55, 0.026], [-0.65, 0.5, -0.55, 0.026], [0.35, 0.95, 0.1, 0.02], [-0.35, 0.95, 0.1, 0.02], [0.4, 0.8, -0.55, 0.02], [-0.4, 0.8, -0.55, 0.02]]) {
    K.ball(g, K.INK, ...onBall(C, Rr, [dx, dy, dz], 0.97), sr, sr, sr, { seg: 8, ink: false });
  }
  K.ball(g, '#ff8a90', -0.05, 0.18, 0.04, 0.03, 0.012, 0.018, { rz: 0.5, ink: false });
};

BUILD.butterfly = (g, t) => {
  for (const s of [-1, 1]) {
    const ry = s * 0.35;
    K.slab(g, '#ff9a3a', 0, 0, 0, oval(s * 0.1, 0.2, 0.095, 0.08, s * 0.45, 16), 0.014, { ry });
    K.slab(g, '#ffc24a', 0, 0, 0, oval(s * 0.085, 0.085, 0.07, 0.058, s * -0.35, 14), 0.014, { ry: ry * 0.9 });
    K.slab(g, '#7a2a90', 0, 0, 0, oval(s * 0.125, 0.21, 0.032, 0.025, 0, 10), 0.024, { ry, ink: false });
    K.slab(g, '#fff3c4', 0, 0, 0, oval(s * 0.09, 0.08, 0.022, 0.017, 0, 10), 0.024, { ry: ry * 0.9, ink: false });
    K.tube(g, K.INK, [[s * 0.006, 0.26, 0.01], [s * 0.03, 0.29, 0.02], [s * 0.06, t.h - 0.01, 0.025]], 0.004, { seg: 4, ink: false });
  }
  K.cyl(g, '#3a2f3e', 0, 0.145, 0, 0.018, 0.014, 0.22, { seg: 8 });
  K.ball(g, '#3a2f3e', 0, 0.26, 0.005, 0.022);
};

BUILD.robot = (g, t) => {
  for (const s of [-1, 1]) K.box(g, '#8f97a6', s * 0.06, 0.05, 0, 0.065, 0.1, 0.09);
  K.box(g, '#b8c0cc', 0, 0.2, 0, 0.24, 0.21, 0.18);
  K.box(g, '#3d4250', 0, 0.22, 0.092, 0.14, 0.08, 0.01);
  [['#e0404a', -0.035], ['#ffd84a', 0], ['#5aa64a', 0.035]].forEach(([c, x]) => K.ball(g, c, x, 0.22, 0.098, 0.014, 0.014, 0.006, NO));
  for (const s of [-1, 1]) K.box(g, '#8f97a6', s * 0.138, 0.22, 0, 0.044, 0.14, 0.07);
  K.box(g, '#c8d0da', 0, 0.37, 0, 0.18, 0.14, 0.16);
  for (const s of [-1, 1]) K.cyl(g, '#9fe0ff', s * 0.04, 0.38, 0.081, 0.026, 0.026, 0.012, { rx: PI / 2, seg: 12 });
  K.cyl(g, K.INK, 0, 0.465, 0, 0.006, 0.006, 0.05, { seg: 6 });
  K.ball(g, '#e0404a', 0, t.h - 0.018, 0, 0.018);
};

BUILD.rocket = (g, t) => {
  K.lathe(g, '#e0404a', 0, 0, 0, [[0, 0.08], [0.07, 0.08], [0.08, 0.15], [0.08, 0.28], [0.06, 0.42], [0.03, 0.5], [0, t.h]], { seg: 18 });
  K.cyl(g, '#8f97a6', 0, 0.05, 0, 0.055, 0.065, 0.06, { seg: 14 });
  const fin = [[0.04, 0.22], [0.125, 0.08], [0.125, 0.0], [0.05, 0.06]];
  for (let i = 0; i < 4; i++) K.slab(g, '#3d7be0', 0, 0, 0, fin, 0.02, { ry: PI / 4 + (i * PI) / 2 });
  K.cyl(g, '#8f97a6', 0, 0.32, 0.068, 0.045, 0.045, 0.03, { rx: PI / 2, seg: 16 });
  K.cyl(g, '#9fe0ff', 0, 0.32, 0.076, 0.034, 0.034, 0.03, { rx: PI / 2, seg: 16, ink: false });
  K.ball(g, '#ff8a90', -0.045, 0.38, 0.045, 0.01, 0.05, 0.01, { ry: -0.8, ink: false });
};

BUILD.plane = (g, t) => {
  const L = t.w / 2, y0 = t.h - 0.035, dh = 0.3, wing = [[L, 0], [-L, 0], [-L, t.d / 2 - 0.01], [-L * 0.55, t.d / 2 - 0.02]];
  K.slab(g, '#fbfbf6', 0, y0, 0, wing, 0.008, { rx: PI / 2 - dh });
  K.slab(g, '#fbfbf6', 0, y0, 0, wing, 0.008, { rx: -(PI / 2 - dh) });
  K.slab(g, '#e4e4ea', 0, 0, 0, [[L, y0], [-L, y0], [-L * 0.75, 0.005]], 0.012);
  K.tube(g, '#c8c8d4', [[L * 0.9, y0 - 0.006, 0], [-L * 0.65, 0.05, 0]], 0.003, { ink: false, seg: 4 });
};

BUILD.snowglobe = (g, t) => {
  K.cyl(g, K.WOOD.mid, 0, 0.055, 0, 0.13, 0.17, 0.11, { seg: 18 });
  K.torus(g, K.BRASS.mid, 0, 0.09, 0, 0.142, 0.01, NO);
  const R = 0.165, cy = t.h - R - 0.005;
  K.ball(g, '#dbeeff', 0, cy, 0, R, R, R, { glass: 0.22, seg: 20 });
  K.ball(g, '#bed8ff', 0, cy, 0, R - 0.006, R - 0.006, R - 0.006, { glass: 0.18, seg: 18 });
  K.ball(g, '#ffffff', 0, 0.13, 0, 0.14, 0.04, 0.14, { seg: 16 });
  K.cyl(g, '#3f8f4a', 0, 0.21, 0, 0, 0.065, 0.12, { seg: 10 });
  K.cyl(g, '#4aa058', 0, 0.28, 0, 0, 0.048, 0.1, { seg: 10 });
  K.cyl(g, K.WOOD.dark, 0, 0.15, 0, 0.012, 0.012, 0.04, { seg: 6 });
  for (const [x, y, z] of [[-0.09, 0.34, 0.06], [0.08, 0.31, 0.08], [-0.04, 0.24, 0.1], [0.1, 0.22, 0.02], [-0.11, 0.21, -0.03], [0.03, 0.38, 0.04], [-0.06, 0.4, -0.03]]) {
    K.ball(g, '#ffffff', x, y, z, 0.012, 0.012, 0.012, { seg: 6, ink: false });
  }
};

// ---------- growing ----------
BUILD.leaf = (g, t) => {
  const a = [-17, 4], b = [17, 12];
  const out = [a, ...bez(a, [-12, 26], [12, 26], b, 10), ...bez(b, [8, 0], [-8, -2], a, 8)];
  out.pop();
  const k = t.w / 36, ky = t.h / 26, yo = 0.02;
  const pts = out.map(([x, y]) => [x * k, y * ky + yo]);
  K.slab(g, '#e8762a', 0, 0, 0, pts, t.d * 0.4);
  const z = t.d * 0.2 + 0.002, vc = '#a84a1a';
  K.tube(g, vc, [[-17 * k, 4 * ky + yo, z], [0, 11 * ky + yo, z], [15 * k, 12 * ky + yo, z]], 0.006, { ink: false, seg: 4 });
  for (const x of [-8, 0, 7]) {
    const y = 9 + x * 0.12;
    K.tube(g, vc, [[(x + 4) * k, 17 * ky + yo, z], [x * k, y * ky + yo, z], [(x + 3) * k, 3.5 * ky + yo, z]], 0.004, { ink: false, seg: 4 });
  }
  K.tube(g, '#7a3a14', [[-17 * k, 4 * ky + yo, 0], [-18.5 * k, 1.5 * ky, 0], [-17.5 * k, 0.008, 0]], 0.008, { seg: 5 });
};

BUILD.rose = (g, t) => {
  const st = '#3f8f4a';
  K.tube(g, st, [[0, 0, 0], [-0.015, 0.15, 0], [-0.01, 0.3, 0], [0, 0.44, 0]], 0.012, { seg: 6 });
  for (const [y, s] of [[0.12, 1], [0.24, -1], [0.34, 1]]) K.cyl(g, '#2e6a36', s * 0.015 - 0.008, y, 0, 0, 0.007, 0.025, { rz: -s * 1.2, seg: 5 });
  K.ball(g, '#5aa64a', 0.04, 0.27, 0.01, 0.05, 0.022, 0.012, { rz: 0.55 });
  K.cyl(g, '#5aa64a', 0, 0.43, 0, 0.04, 0.008, 0.035, { seg: 6 });
  const r = t.d / 2 - 0.004;
  K.lathe(g, '#d8283e', 0, 0, 0, [[0, 0.43], [0.04, 0.44], [r * 0.85, 0.48], [r, 0.53], [r * 0.95, 0.575], [r * 0.85, 0.59]], { seg: 10 });
  K.ball(g, '#b81e34', 0, 0.56, 0, r * 0.7, 0.04, r * 0.7, { seg: 12 });
  K.torus(g, '#8e1424', 0, 0.592, 0, r * 0.4, 0.008, { ink: false });
  K.ball(g, '#d8283e', 0.01, 0.595, 0.005, r * 0.3, 0.012, r * 0.25, NO);
};

// ---------- writing and art ----------
BUILD.pencil = (g, t) => {
  const r = t.w / 2 - 0.008;
  K.cyl(g, '#ffd23f', 0, 0.3, 0, r, r, 0.4, { seg: 6 });
  K.cyl(g, '#f2d2a2', 0, 0.06, 0, r, 0.0, 0.08, { seg: 6 });
  K.cyl(g, K.INK, 0, 0.016, 0, 0.012, 0, 0.032, { seg: 6 });
  K.cyl(g, K.SILVER.mid, 0, 0.52, 0, r + 0.004, r + 0.004, 0.045, { seg: 12 });
  K.cyl(g, '#f6a0b0', 0, 0.565, 0, r, r, 0.045, { seg: 12 });
  K.ball(g, '#f6a0b0', 0, t.h - 0.012, 0, r, 0.012, r, { seg: 12 });
  K.box(g, '#e0a820', 0, 0.3, r * 0.866 + 0.001, 0.006, 0.4, 0.002, NO);
};

BUILD.palette = (g, t) => {
  const a = [-24, 10];
  const out = [a, ...bez(a, [-24, 26], [22, 26], [24, 12], 8), ...bez([24, 12], [25, 2], [14, 0], [6, 4], 4), ...bez([6, 4], [0, 6], [0, 0], [-8, 0], 3), ...bez([-8, 0], [-18, 0], [-24, 4], a, 4)];
  out.pop();
  const k = t.w / 49, ky = t.h / 24;
  const pts = out.map(([x, y]) => [x * k, y * ky]);
  const hole = oval(10 * k, 8 * ky, 0.03, 0.025, 0, 10).reverse();
  K.slab(g, '#d8a874', 0, 0, 0, pts, 0.03, { holes: [hole] });
  for (const [x, y, c] of [[-15, 12, '#e0404a'], [-8, 18, '#ffd84a'], [1, 19, '#5aa64a'], [10, 17, '#3d7be0'], [-16, 5, '#ffffff']]) {
    K.ball(g, c, x * k, y * ky, 0.018, 0.034, 0.028, 0.014, { seg: 10 });
  }
  // a brush resting across it, for depth
  K.cyl(g, K.WOOD.light, 0.02, 0.02, 0.06, 0.008, 0.008, 0.3, { rz: PI / 2, ry: 0.5, seg: 6 });
};

BUILD.horn = (g, t) => {
  const yc = t.h / 2 - 0.005;
  const prof = [[0.012, 0], [0.028, 0.0], [0.028, 0.03], [0.02, 0.05], [0.022, 0.32], [0.04, 0.4], [0.08, 0.47], [0.13, 0.52], [0.14, 0.53]];
  K.lathe(g, K.BRASS.mid, -t.w / 2 + 0.005, yc, 0, prof, { rz: -PI / 2, seg: 18 });
  K.cyl(g, K.BRASS.dark, t.w / 2 - 0.045, yc, 0, 0.11, 0.11, 0.01, { rz: PI / 2, seg: 18, ink: false });
  K.torus(g, K.BRASS.light, t.w / 2 - 0.025, yc, 0, 0.135, 0.01, { rz: PI / 2, seg: 22 });
  for (const x of [-0.13, -0.07, -0.01]) {
    K.cyl(g, K.BRASS.light, x, yc + 0.045, 0, 0.016, 0.016, 0.09, { seg: 10 });
    K.cyl(g, K.BRASS.mid, x, yc + 0.095, 0, 0.022, 0.022, 0.014, { seg: 10 });
  }
  K.box(g, K.BRASS.dark, -0.07, yc - 0.03, 0, 0.16, 0.04, 0.03);
};

// ---------- prizes ----------
BUILD.trophy = (g, t) => {
  K.cyl(g, K.WOOD.dark, 0, 0.04, 0, 0.12, 0.13, 0.08, { seg: 6 });
  K.cyl(g, K.BRASS.mid, 0, 0.14, 0, 0.025, 0.04, 0.12, { seg: 12 });
  K.ball(g, K.BRASS.light, 0, 0.2, 0, 0.035, 0.022, 0.035);
  K.lathe(g, K.BRASS.mid, 0, 0, 0, [[0, 0.2], [0.05, 0.21], [0.1, 0.25], [0.125, 0.32], [0.13, 0.42], [0.135, 0.48], [0.118, 0.48], [0.112, 0.42], [0, 0.42]], { seg: 18 });
  for (const s of [-1, 1]) K.torus(g, K.BRASS.mid, s * 0.13, 0.37, 0, 0.042, 0.013, { rx: PI / 2, seg: 16 });
  K.slab(g, '#fff3c4', 0, 0.355, 0.12, K.starPts(5, 0.045, 0.019), 0.02, { rx: -0.08, ink: false });
  K.ball(g, K.BRASS.light, -0.07, 0.38, 0.1, 0.016, 0.05, 0.01, { ry: -0.6, ink: false });
  K.box(g, K.BRASS.light, 0, 0.04, 0.12, 0.08, 0.035, 0.006, NO);
};

BUILD.medal = (g, t) => {
  const d = t.d * 0.4;
  K.slab(g, '#3d7be0', 0, 0, -0.008, px([[-9, -42], [-2, -16], [4, -18], [-1, -42]]), d * 0.7);
  K.slab(g, '#e0404a', 0, 0, 0.004, px([[9, -42], [1, -42], [-4, -18], [2, -16]]), d * 0.7);
  const cy = 0.11;
  K.cyl(g, K.BRASS.mid, 0, cy, 0, 0.108, 0.108, d, { rx: PI / 2, seg: 22 });
  K.torus(g, K.BRASS.dark, 0, cy, d / 2, 0.07, 0.006, { rx: PI / 2, ink: false, seg: 22 });
  K.slab(g, '#fff3c4', 0, cy, 0, K.starPts(5, 0.045, 0.019), d + 0.01, NO);
  K.ball(g, K.BRASS.light, -0.05, cy + 0.04, d / 2, 0.02, 0.012, 0.004, { rz: 0.6, ink: false });
};
