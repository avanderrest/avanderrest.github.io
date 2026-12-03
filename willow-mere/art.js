/* Willow Mere: the lay of the land. Where everything that grows goes (trees, bushes, flowers,
   rocks, reeds, lilies), how high the ground is at any point, and the textures painted in
   code for the water and the grass: all from the lake's seed, so a shared #seed= link gives
   the same shores. Also the small 2D painters for the parchment badges at the screen's edge.
   models.js builds the things themselves; view.js puts them in the scene. Nothing in here
   knows the rules. */

import { W, H, clamp, outline } from './sim.js';
import { streamFor } from '../lib/rng.js';

// ---------- constants ----------
export const MARGIN = 520;          // land drawn beyond the world's edge, so the camera never sees past it
const TAU = Math.PI * 2;

// ---------- helpers ----------
export function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
function path(g, pts, close = true) { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); if (close) g.closePath(); }
function smoothPath(g, pts, close = true) {
  // a path through the midpoints, so a polygon of a few hundred points reads as a curve
  g.beginPath();
  const n = pts.length, at = (i) => pts[(i + n) % n];
  const m0 = mid(at(0), at(1));
  g.moveTo(m0.x, m0.y);
  for (let i = 1; i < (close ? n + 1 : n - 1); i++) { const p = at(i), m = mid(p, at(i + 1)); g.quadraticCurveTo(p.x, p.y, m.x, m.y); }
  if (close) g.closePath();
}
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
function ell(g, x, y, rx, ry, rot = 0) { g.beginPath(); g.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, TAU); }
function circ(g, x, y, r) { g.beginPath(); g.arc(x, y, Math.max(0.1, r), 0, TAU); }
export const hexRgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const pick = (rnd, a) => a[Math.floor(rnd() * a.length)];
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// value noise, for the lie of the land
function hash(i, j, s) { let h = (i * 374761393 + j * 668265263 + s * 2246822519) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function noise(x, y, s) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(i, j, s), b = hash(i + 1, j, s), c = hash(i, j + 1, s), d = hash(i + 1, j + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// The stretches of each outline that really are shore (where one shape's edge runs out
// into another's water, it is not), as open polylines.
export function shoreRuns(lake) {
  const runs = [];
  for (const sh of lake.shapes) {
    const pts = outline(sh, sh.kind === 'lake' ? 520 : 260);
    let cur = [];
    for (let i = 0; i <= pts.length; i++) {
      const p = pts[i % pts.length];
      if (Math.abs(lake.sdAt(p.x, p.y)) < 9) cur.push(p);
      else { if (cur.length > 3) runs.push(cur); cur = []; }
    }
    if (cur.length > 3) runs.push(cur);
  }
  return runs;
}

// ---------- the ground ----------
// Signed distance to the bank anywhere, the world's margin included (it is all land out there).
export function sdAny(lake, x, y) {
  const cx = clamp(x, 1, W - 1), cy = clamp(y, 1, H - 1);
  return lake.sdAt(cx, cy) - Math.hypot(x - cx, y - cy);
}
// How high the ground is: the lake bed shelving away under the water, a bank that rises
// from the waterline to a grassy lip, then gentle hills further inland.
export function groundAt(lake, x, y) {
  const s = sdAny(lake, x, y);
  if (s > 0) return -1.5 - Math.min(s, 80) * 0.22;
  const u = -s, sd = lake.seed % 997;
  const hills = (noise(x / 300, y / 300, sd) * 0.7 + noise(x / 110, y / 110, sd + 1) * 0.3 - 0.35) * 46;
  return -0.8 + 10 * smooth(0, 30, u) + hills * smooth(50, 320, u);
}

// ---------- what grows, and where ----------
const LEAF = [
  ['#2f5a3a', '#4a7d45', '#6f9e4f', '#9cc06a'],
  ['#3b5a2c', '#5d7f3a', '#86a447', '#b5c766'],
  ['#28503f', '#3d6e55', '#5b8f68', '#86b083'],
  ['#3f5a30', '#62803c', '#8aa650', '#c2c978'],
];
const PINE = ['#1f4337', '#2c5a46', '#437657', '#679872'];
const BIRCH = ['#4d7a3f', '#6f9a4c', '#97ba5e', '#c3d77d'];
export const FLOWERS = ['#f4f1e6', '#f3e6a0', '#c9a9e0', '#f2b5c4', '#9fb8ec', '#f6d36b'];

// The path from the cottage door to the jetty, as points.
function lanePoints(lake, rnd) {
  const J = lake.jetty, C = lake.cottage;
  const door = { x: C.x - 4, y: C.y + 4 }, pa = { x: J.base.x + J.dx * 10, y: J.base.y + J.dy * 10 };
  const ctrl = { x: (door.x + pa.x) / 2 + (rnd() - 0.5) * 60, y: (door.y + pa.y) / 2 + (rnd() - 0.5) * 40 };
  const pts = [];
  for (let i = 0; i <= 28; i++) { const t = i / 28; pts.push({ x: (1 - t) * (1 - t) * door.x + 2 * (1 - t) * t * ctrl.x + t * t * pa.x, y: (1 - t) * (1 - t) * door.y + 2 * (1 - t) * t * ctrl.y + t * t * pa.y }); }
  pts.push({ x: J.base.x, y: J.base.y });
  return pts;
}

export function placeDecor(lake) {
  const rnd = streamFor(lake.seed, 'decor');
  const sd = (x, y) => sdAny(lake, x, y);
  const J = lake.jetty, C = lake.cottage;
  const lane = lanePoints(lake, rnd);
  const onLane = (x, y) => lane.some((p) => Math.hypot(p.x - x, p.y - y) < 30);
  const runs = shoreRuns(lake);
  const nests = Object.values(lake.nests), homes = Object.values(lake.homes);
  const clearOf = (x, y) => Math.hypot(x - C.x, y - (C.y - 30)) > 100 && !onLane(x, y)
    && homes.every((h) => Math.hypot(x - h.home.x, y - h.home.y) > 44) && nests.every((n) => Math.hypot(x - n.nest.x, y - n.nest.y) > 30)
    && Math.hypot(x - J.base.x, y - J.base.y) > 50;

  const trees = [], bushes = [], flowers = [], rocks = [], reeds = [];
  const tree = (x, y, type, r) => trees.push({ x, y, type, r, pal: type === 'oak' ? pick(rnd, LEAF) : type === 'pine' ? PINE : BIRCH, seed: Math.floor(rnd() * 1e9) });
  // a jittered grid, thicker the further from the water; sparser out past the world's edge
  for (let y = -MARGIN; y < H + MARGIN; y += 46) for (let x = -MARGIN; x < W + MARGIN; x += 46) {
    const out = x < 0 || y < 0 || x > W || y > H;
    const px = x + rnd() * 46, py = y + rnd() * 46, d = sd(px, py);
    if (d > -18 || !clearOf(px, py)) continue;
    const inland = -d;
    const pTree = out ? 0.42 : inland < 40 ? 0.16 : inland < 120 ? 0.4 : inland < 220 ? 0.58 : 0.8;
    const roll = rnd();
    if (roll < pTree) {
      const k = rnd(), type = k < 0.55 ? 'oak' : k < 0.84 ? 'pine' : 'birch';
      tree(px, py, type, type === 'pine' ? 20 + rnd() * 14 : type === 'birch' ? 18 + rnd() * 10 : 24 + rnd() * 18);
    } else if (out) continue;
    else if (roll < pTree + 0.2) bushes.push({ x: px, y: py, r: 9 + rnd() * 9, pal: pick(rnd, LEAF), berries: rnd() < 0.3 ? pick(rnd, ['#c43d4b', '#f2f0e6', '#6a3d8a']) : null, seed: Math.floor(rnd() * 1e9) });
    else if (roll < pTree + 0.36) flowers.push({ x: px, y: py, col: pick(rnd, FLOWERS), n: 5 + Math.floor(rnd() * 9), seed: Math.floor(rnd() * 1e9) });
  }
  // trees right down by the water here and there, leaning out over it a little
  for (let i = 0; i < 70; i++) {
    const r = pick(rnd, runs), p = r[Math.floor(rnd() * r.length)], g = gradAny(lake, p.x, p.y), back = 24 + rnd() * 26;
    const x = p.x - g.x * back, y = p.y - g.y * back;
    if (sd(x, y) > -16 || !clearOf(x, y)) continue;
    const type = rnd() < 0.7 ? 'oak' : 'birch';
    tree(x, y, type, type === 'birch' ? 18 + rnd() * 8 : 22 + rnd() * 14);
  }
  // the cottage garden
  for (let i = 0; i < 16; i++) flowers.push({ x: C.x + (rnd() - 0.5) * 150, y: C.y + 12 + rnd() * 36, col: pick(rnd, FLOWERS), n: 6 + Math.floor(rnd() * 6), seed: Math.floor(rnd() * 1e9) });
  // rocks along the shore, half in the water
  for (let i = 0; i < 130; i++) {
    const r = pick(rnd, runs), p = r[Math.floor(rnd() * r.length)];
    if (Math.hypot(p.x - J.shore.x, p.y - J.shore.y) < 60) continue;
    const n = 1 + Math.floor(rnd() * 3);
    for (let k = 0; k < n; k++) rocks.push({ x: p.x + (rnd() - 0.5) * 22, y: p.y + (rnd() - 0.5) * 14, r: 5 + rnd() * 9, mossy: rnd() < 0.5, a: rnd() * TAU });
  }
  // reeds in the shallows: everywhere a little, thick round the nests
  const clump = (x, y, n, w) => {
    for (let i = 0; i < n; i++) {
      const bx = x + (rnd() - 0.5) * w, by = y + (rnd() - 0.5) * w * 0.5;
      if (sd(bx, by) > 30) continue;
      reeds.push({ x: bx, y: by, h: 16 + rnd() * 20, lean: (rnd() - 0.5) * 0.35, la: rnd() * TAU, col: pick(rnd, ['#5f8a3a', '#7aa04a', '#93b55a', '#4d7533', '#a8b867']), head: rnd() < 0.28 });
    }
  };
  const clumps = [];
  for (let i = 0; i < 60; i++) {
    const r = pick(rnd, runs), p = r[Math.floor(rnd() * r.length)];
    if (Math.hypot(p.x - J.shore.x, p.y - J.shore.y) < 90) continue;
    clump(p.x, p.y, 8 + Math.floor(rnd() * 12), 18 + rnd() * 20); clumps.push(p);
  }
  for (const n of nests) for (let i = 0; i < 6; i++) clump(n.shore.x + (rnd() - 0.5) * 90, n.shore.y + (rnd() - 0.5) * 50, 14, 26);
  return { trees, bushes, flowers, rocks, reeds, clumps, runs, lane };
}
export function gradAny(lake, x, y) {
  const e = 5, gx = sdAny(lake, x + e, y) - sdAny(lake, x - e, y), gy = sdAny(lake, x, y + e) - sdAny(lake, x, y - e), l = Math.hypot(gx, gy) || 1;
  return { x: gx / l, y: gy / l };
}
// The canopy of a broadleaf tree as a few overlapping lumps: x, z offsets, a height, a size.
export function blobsFor(t) {
  const r = streamFor(t.seed, 'blobs'), out = [], birch = t.type === 'birch', n = birch ? 5 : 4;
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, d = r() * t.r * (birch ? 0.6 : 0.55);
    out.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, y: (r() - 0.3) * t.r * 0.5, s: t.r * (birch ? 0.36 + r() * 0.2 : 0.44 + r() * 0.22), tone: r() });
  }
  out.push({ x: 0, z: 0, y: t.r * 0.1, s: t.r * 0.62, tone: 0.5 });
  return out;
}

// What lives on the water: lily pads in clusters (a few with flowers and frogs), the glints
// of light, fireflies along the banks and dragonflies over the reeds.
export function placeLife(lake, decor) {
  const life = streamFor(lake.seed, 'life'), sd = (x, y) => lake.sdAt(x, y);
  const nests = Object.values(lake.nests).map((n) => n.anchor);
  const lilies = [];
  for (let c = 0; c < 16; c++) {
    let cx = 0, cy = 0;
    for (let t = 0; t < 200; t++) {
      cx = 150 + life() * (W - 300); cy = 150 + life() * (H - 300);
      const d = sd(cx, cy);
      if (d > 36 && d < 150 && nests.every((n) => Math.hypot(n.x - cx, n.y - cy) > 90) && Math.hypot(cx - lake.jetty.end.x, cy - lake.jetty.end.y) > 160) break;
    }
    const n = 4 + Math.floor(life() * 8);
    for (let i = 0; i < n; i++) {
      const a = life() * TAU, r = life() * 42;
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.8;
      if (sd(x, y) < 20) continue;
      lilies.push({ x, y, r: 7 + life() * 8, a: life() * TAU, ph: life() * 10, dark: life() < 0.4, flower: life() < 0.22 ? (life() < 0.5 ? '#f3a8c2' : '#fbf3ea') : null, frog: life() < 0.12 ? { gone: 0 } : null });
    }
  }
  const glints = [];
  for (let i = 0; glints.length < 1400 && i < 30000; i++) {
    const x = life() * W, y = life() * H;
    if (sd(x, y) > 26) glints.push({ x, y, ph: life() * 100, sp: 0.8 + life() * 1.4, big: life() < 0.3 });
  }
  const flies = [];
  for (let i = 0; flies.length < 90 && i < 8000; i++) {
    const x = life() * W, y = life() * H, d = sd(x, y);
    if (d > -90 && d < 30) flies.push({ x, y, ph: life() * 100, r: 10 + life() * 30 });
  }
  const darts = decor.clumps.slice(0, 8).map((p, i) => ({ x: p.x, y: p.y, hx: p.x, hy: p.y, t: 0, ph: i * 1.7, col: ['#3c8fd8', '#4bb39a', '#c0503a'][i % 3] }));
  return { lilies, glints, flies, darts };
}

// ---------- textures ----------
// The water's colour, painted once per lake at half size: deep in the middle, pale in the
// shallows, brushed with soft strokes along the wind.
export function paintWater(lake, runs) {
  const S = 0.5, c = makeCanvas(W * S, H * S), g = c.getContext('2d');
  const rnd = streamFor(lake.seed, 'water');
  const small = makeCanvas(lake.gw, lake.gh), sg = small.getContext('2d'), id = sg.createImageData(lake.gw, lake.gh);
  const stops = [[0, '#a1c6ae'], [0.1, '#86b8a8'], [0.35, '#66a0a0'], [0.7, '#4f8b97'], [1, '#467f8f']].map(([t, h]) => [t, hexRgb(h)]);
  for (let k = 0; k < lake.sd.length; k++) {
    const t = clamp(lake.sd[k] / 240, 0, 1);
    let i = 1; while (i < stops.length - 1 && stops[i][0] < t) i++;
    const [t0, a] = stops[i - 1], [t1, b] = stops[i], f = clamp((t - t0) / (t1 - t0), 0, 1);
    id.data[k * 4] = a[0] + (b[0] - a[0]) * f; id.data[k * 4 + 1] = a[1] + (b[1] - a[1]) * f; id.data[k * 4 + 2] = a[2] + (b[2] - a[2]) * f; id.data[k * 4 + 3] = 255;
  }
  sg.putImageData(id, 0, 0);
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(small, 0, 0, W * S, H * S);
  for (let i = 0; i < 3200; i++) {
    const x = rnd() * W, y = rnd() * H;
    if (lake.sdAt(x, y) < 4) continue;
    g.fillStyle = rnd() < 0.55 ? 'rgba(190,225,214,0.09)' : 'rgba(40,96,110,0.08)';
    ell(g, x * S, y * S, 5 + rnd() * 16, 0.8 + rnd() * 1.6, (rnd() - 0.5) * 0.25); g.fill();
  }
  g.save(); g.scale(S, S); g.lineJoin = 'round';
  g.strokeStyle = 'rgba(205,228,210,0.35)'; g.lineWidth = 16;
  for (const r of runs) { smoothPath(g, r, false); g.stroke(); }
  g.restore();
  return c;
}
// Little waves for the water's normal map: a tiling height field of soft ripples, turned
// into normals. Tiles seamlessly, so it can scroll.
export function waveNormals(n = 256) {
  const c = makeCanvas(n, n), g = c.getContext('2d'), id = g.createImageData(n, n), h = new Float32Array(n * n);
  const waves = [];
  let s = 11; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 14; k++) waves.push([1 + Math.floor(r() * 6), Math.floor(r() * 5) - 2, r() * TAU, 1 / (1 + k * 0.4)]);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    let v = 0;
    for (const [a, b, p, amp] of waves) v += Math.sin(TAU * (a * i + b * j) / n + p) * amp;
    h[j * n + i] = v;
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const at = (x, y) => h[((y + n) % n) * n + ((x + n) % n)];
    const dx = (at(i + 1, j) - at(i - 1, j)) * 0.35, dy = (at(i, j + 1) - at(i, j - 1)) * 0.35, l = Math.hypot(dx, dy, 1);
    const k = (j * n + i) * 4;
    id.data[k] = (-dx / l * 0.5 + 0.5) * 255; id.data[k + 1] = (-dy / l * 0.5 + 0.5) * 255; id.data[k + 2] = (1 / l * 0.5 + 0.5) * 255; id.data[k + 3] = 255;
  }
  g.putImageData(id, 0, 0);
  return c;
}
// Grass close up: soft dabs and little tufts around white, so it shades the ground's own
// colour rather than replacing it. Tiles.
export function grassDetail(n = 256) {
  const c = makeCanvas(n, n), g = c.getContext('2d');
  let s = 5; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.fillStyle = '#e8ebe4'; g.fillRect(0, 0, n, n);
  const wrap = (fn) => { for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) fn(ox, oy); };
  for (let i = 0; i < 1100; i++) {
    const x = r() * n, y = r() * n, rx = 1.5 + r() * 3.5, ry = 1 + r() * 1.6, a = -0.3 + r() * 0.6;
    g.fillStyle = pick(r, ['#cfd8c4', '#ffffff', '#f4f8ea', '#c4ccb8', '#dde6cf', '#ffffff']); g.globalAlpha = 0.35 + r() * 0.4;
    wrap((ox, oy) => { ell(g, x + ox, y + oy, rx, ry, a); g.fill(); });
  }
  g.globalAlpha = 0.7; g.lineCap = 'round'; g.lineWidth = 1.1;
  for (let i = 0; i < 200; i++) {
    const x = r() * n, y = r() * n;
    g.strokeStyle = pick(r, ['#b9c4ac', '#ffffff', '#c8d2bc']);
    for (let k = 0; k < 4; k++) { const dx = (k - 1.5) * 1.8; g.beginPath(); g.moveTo(x + dx, y); g.quadraticCurveTo(x + dx * 1.6, y - 4, x + dx * 2.4, y - 7); g.stroke(); }
  }
  g.globalAlpha = 1;
  return c;
}
// A soft round blob, for mist, glows and the lamp.
export function softDot(n = 128, rgb = '255,255,255') {
  const c = makeCanvas(n, n), g = c.getContext('2d'), gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(0.45, `rgba(${rgb},0.5)`); gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr; g.fillRect(0, 0, n, n);
  return c;
}
// The water lapping at the bank: pale dashes with a soft band, to scroll along the shore.
export function lapping() {
  const c = makeCanvas(64, 32), g = c.getContext('2d');
  const band = g.createLinearGradient(0, 0, 0, 32);
  band.addColorStop(0, 'rgba(226,244,234,0)'); band.addColorStop(0.5, 'rgba(226,244,234,0.5)'); band.addColorStop(1, 'rgba(226,244,234,0)');
  g.fillStyle = band; g.fillRect(0, 0, 64, 32);
  g.fillStyle = 'rgba(248,253,250,0.95)'; g.beginPath(); g.roundRect(4, 13, 22, 5, 2.5); g.fill();
  return c;
}

// ---------- the badges at the screen's edge ----------
// Small top-down pictures of whoever an arrow points at, on parchment.
export function drawLitter(g, l, t, s = 1) {
  g.save(); g.translate(l.x, l.y); g.rotate(l.a); g.scale(s, s);
  switch (l.kind) {
    case 'bottle': {
      const green = (l.id % 2) === 0;
      g.fillStyle = green ? 'rgba(80,150,95,0.9)' : 'rgba(205,232,238,0.85)';
      g.beginPath(); g.roundRect(-8, -3.4, 12, 6.8, 2.8); g.fill(); g.fillRect(3, -1.8, 4, 3.6);
      g.fillStyle = green ? '#d0d0c4' : '#3c6fd1'; g.fillRect(6.5, -2, 2.2, 4);
      if (!green) { g.fillStyle = '#e25a4a'; g.fillRect(-4, -3.4, 4, 6.8); }
      break;
    }
    case 'can':
      g.fillStyle = l.id % 2 ? '#d23c3c' : '#3b7dd8'; g.fillRect(-6, -3.4, 12, 6.8);
      g.fillStyle = '#cfd3d6'; ell(g, 6, 0, 1.6, 3.4); g.fill(); ell(g, -6, 0, 1.6, 3.4); g.fill();
      g.fillStyle = '#f3f0e8'; g.fillRect(-2, -3.4, 3, 6.8);
      break;
    case 'crisps':
      g.fillStyle = l.id % 2 ? '#f2c230' : '#3f8fd8'; g.fillRect(-6, -5, 12, 10);
      g.fillStyle = '#d6402f'; g.fillRect(-6, -1.2, 12, 2.4);
      break;
    case 'bag':
      g.fillStyle = 'rgba(244,244,236,0.95)'; g.strokeStyle = 'rgba(160,170,170,0.9)'; g.lineWidth = 0.8;
      g.beginPath(); g.moveTo(-8, -5); g.quadraticCurveTo(0, -8, 7, -4); g.quadraticCurveTo(10, 2, 5, 6); g.quadraticCurveTo(-3, 8, -8, 4); g.quadraticCurveTo(-11, 0, -8, -5); g.fill(); g.stroke();
      break;
    case 'boot':
      g.fillStyle = '#2f5d3a'; g.beginPath(); g.moveTo(-8, -3.5); g.lineTo(3, -3.5); g.lineTo(3, -6); g.quadraticCurveTo(9, -6, 9, 0); g.lineTo(9, 3.5); g.lineTo(-8, 3.5); g.closePath(); g.fill();
      break;
    case 'ball':
      g.fillStyle = '#f6f4ee'; g.strokeStyle = '#999'; g.lineWidth = 0.6; circ(g, 0, 0, 6.5); g.fill(); g.stroke();
      g.fillStyle = '#2a2a2a'; for (const [x, y] of [[0, 0], [4, -3.5], [-4, -3.5], [4.5, 3.4], [-4.5, 3.4]]) { circ(g, x, y, x === 0 ? 2 : 1.2); g.fill(); }
      break;
    case 'tyre':
      g.strokeStyle = '#2a2a2a'; g.lineWidth = 6; circ(g, 0, 0, 9); g.stroke();
      break;
  }
  g.restore();
}
export function drawBird(g, kind, x, y, a, t, ph = 0) {
  g.save(); g.translate(x, y); g.rotate(a);
  if (kind === 'duckling') {
    g.fillStyle = '#f3d35b'; ell(g, 0, 0, 6.5, 5); g.fill();
    g.fillStyle = '#8a6a33'; ell(g, -1.5, 0, 4, 3); g.fill();
    g.fillStyle = '#f6dc6a'; circ(g, 5.5, 0, 3.6); g.fill();
    g.fillStyle = '#e08a2e'; ell(g, 9.2, 0, 1.8, 1.2); g.fill();
  } else if (kind === 'cygnet') {
    g.fillStyle = '#9d988f'; ell(g, 0, 0, 8, 6); g.fill();
    g.fillStyle = '#a7a39b'; circ(g, 7, 0, 3.8); g.fill();
    g.fillStyle = '#4c4a48'; ell(g, 10.5, 0, 2, 1.2); g.fill();
  } else if (kind === 'duck') {
    g.fillStyle = '#9a7652'; ell(g, 0, 0, 14, 8.5); g.fill();
    g.fillStyle = '#3f62a8'; g.fillRect(-6, -8, 6, 1.6); g.fillRect(-6, 6.4, 6, 1.6);
    g.fillStyle = '#8a6a49'; circ(g, 12, 0, 5.5); g.fill();
    g.fillStyle = '#d98b3a'; ell(g, 18, 0, 3.4, 2.3); g.fill();
  } else if (kind === 'swan') {
    g.fillStyle = '#f7f5ee'; g.strokeStyle = '#cfcabd'; g.lineWidth = 1; ell(g, -2, 0, 19, 10.5); g.fill(); g.stroke();
    g.strokeStyle = '#f7f5ee'; g.lineWidth = 5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(12, 0); g.quadraticCurveTo(20, -6, 24, 0); g.stroke();
    g.fillStyle = '#e8742e'; ell(g, 30, 0, 3.6, 1.8); g.fill();
  } else if (kind === 'coot') {
    g.fillStyle = '#2b2b2e'; ell(g, 0, 0, 11, 7.5); g.fill(); circ(g, 10, 0, 5); g.fill();
    g.fillStyle = '#f2efe6'; ell(g, 15, 0, 3.5, 2); g.fill();
  } else if (kind === 'goose') {
    g.fillStyle = '#9d8f7d'; ell(g, 0, 0, 16, 9.5); g.fill();
    g.strokeStyle = '#8a7c6a'; g.lineWidth = 4.5; g.lineCap = 'round'; g.beginPath(); g.moveTo(12, 0); g.lineTo(19, 0); g.stroke();
    g.fillStyle = '#8a7c6a'; circ(g, 20, 0, 4); g.fill();
    g.fillStyle = '#e88a3a'; ell(g, 25, 0, 3.4, 1.8); g.fill();
  }
  g.restore();
  void t; void ph;
}
export function drawFriend(g, kind, x, y, a, t, s = 1) {
  g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s);
  if (kind === 'hedgehog') {
    g.fillStyle = '#4a3524'; ell(g, -1, 0, 10, 8); g.fill();
    g.fillStyle = '#7a5a3c'; ell(g, -2, 0, 7, 6); g.fill();
    g.fillStyle = '#d9c09a'; ell(g, 8, 0, 4.5, 4); g.fill();
    g.fillStyle = '#222'; circ(g, 12, 0, 1.3); g.fill();
  } else if (kind === 'mouse') {
    g.fillStyle = '#a07a55'; ell(g, 0, 0, 7, 4.5); g.fill(); circ(g, 6, 0, 3.2); g.fill();
    g.fillStyle = '#f0b8b8'; circ(g, 5, -3.4, 2); g.fill(); circ(g, 5, 3.4, 2); g.fill();
  } else {
    g.fillStyle = '#e0a35a'; ell(g, 0, 0, 9, 6); g.fill();
    g.fillStyle = '#e8ad62'; circ(g, 8, 0, 5); g.fill();
    g.fillStyle = '#d58f45'; path(g, [{ x: 7, y: -3 }, { x: 5, y: -8 }, { x: 10, y: -4 }]); g.fill(); path(g, [{ x: 7, y: 3 }, { x: 5, y: 8 }, { x: 10, y: 4 }]); g.fill();
  }
  g.restore();
  void t;
}
export function drawBadge(g, x, y, r, what, t) {
  g.fillStyle = 'rgba(60,45,30,0.35)'; circ(g, x + 1.5, y + 2, r); g.fill();
  g.fillStyle = '#f6edd9'; circ(g, x, y, r); g.fill();
  g.strokeStyle = '#8a6d4a'; g.lineWidth = 1.5; g.stroke();
  g.save(); g.beginPath(); g.arc(x, y, r - 2, 0, TAU); g.clip();
  const k = { duck: 0.62, swan: 0.42, goose: 0.5, coot: 0.7 }[what.bird] || 1;
  if (what.bird) { g.translate(x, y); g.scale(k, k); drawBird(g, what.bird, what.bird === 'swan' ? -8 : -3, 0, 0, t, 0); }
  else if (what.friend) drawFriend(g, what.friend, x - 1, y, 0, t, 1.1);
  else if (what.litter) drawLitter(g, { kind: what.litter, x, y, a: -0.4, ph: 0, id: 1 }, 0, 1);
  else if (what.crate) {
    g.fillStyle = '#5e8a4e'; g.fillRect(x - 8, y - 7, 16, 14); g.fillStyle = '#4a7040'; g.fillRect(x - 8, y - 2, 16, 1.5); g.fillRect(x - 8, y + 3, 16, 1.5);
    g.strokeStyle = '#f4f0e0'; g.lineWidth = 1.2; path(g, [{ x, y: y - 5 }, { x: x + 4, y: y + 2 }, { x: x - 4, y: y + 2 }]); g.stroke();
  }
  g.restore();
}
