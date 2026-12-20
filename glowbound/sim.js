/* Glowbound: the rules.

   A blob of lava-lamp wax floats through a deep cave of warm water. There is no gravity and
   no floor to stand on: the blob drifts where it is pushed and slows in the water. Its size
   is everything. Squeezing through a slit leaves one size of wax behind; drips of wax on the
   walls and ceiling add to it; spikes, cold rock and lava each take one. A gap only lets
   through a blob that fits, a current only lets through a blob heavy enough to swim against
   it, a boulder only shifts for a blob big enough to shove it, a valve only turns for a blob
   big enough, and the glow at the end wants a blob of at least `need`.

   The cave is drawn on a grid of 24 px cells (levels.js), then made organic: the rock is
   blurred, roughened with noise where nothing depends on its exact shape, and turned into a
   signed distance field on a 4 px grid. Collision and drawing both read that field, so the
   blob bumps exactly the rock you see. Gaps that a puzzle depends on (anything three cells
   or narrower) keep their exact width.

   No page access: this runs in Node for the tests and the solver (solve.js). Time is
   whatever step(dt) is given; anything the page should react to goes out through on(). */
import { LEVELS } from './levels.js';

// ---------- constants ----------
export const T = 24;                    // px a cell
export const F = 4;                     // px a sample of the distance field
export const MAX_SIZE = 8;
export const radius = (s) => 5 + 4 * s; // 1 fits a 1-cell gap, 4 a 2-cell gap, 7 a 3-cell gap, 3 px to spare
export const THRUST = 400;              // px/s² at full push
export const DRAG = 1.6;                // per second: top speed is THRUST / DRAG = 250 px/s
export const MAX_SPEED = 320;
export const CURRENT = 1250;            // px/s², divided by size: 312 at size 4, 417 at size 3
export const CURRENT_MIN = 4;           // the smallest size that makes headway against one
export const REACH = 6;                 // px past the rim that a drip or the glow is touched at
export const SQUEEZE_HOLD = 0.25;       // s of pushing into a slit before it gives
export const SQUEEZE_TIME = 0.55;       // s the squish takes
export const HURT_GRACE = 1.2;          // s after a hurt before the next can bite
export const HURT_KICK = 160;           // px/s a hurt knocks you back
export const DROP_CLEAR = 8;            // px past touching you must drift from a drop you left before it can be taken back
const DROP_GAP = 16;                    // px a knocked-off drop lands clear of the rock that hurt
const DROP_MERGE = 72;                  // px within which lost wax gathers into the drop already there
export const BIRTH_TIME = 1.7;          // s the blob takes to pull itself out of the goo
export const ROCK_R = 28;               // px: a boulder fits a 3-cell gap, not a 2-cell one
export const ROCK_G = 260;              // px/s²: boulders sink
export const ROCK_DRAG = 1.4;
export const ROCK_NEED = 5;             // default size it takes to shove a boulder
export const STEP = 1 / 60;
const NOISE = 0.5;                      // how far the noise moves the open cave's rock, in blurred-occupancy units

export { LEVELS };
const CURRENTS = { '^': [0, -1], v: [0, 1], '<': [-1, 0], '>': [1, 0] };
const isValve = (ch) => ch === 'A' || ch === 'B' || ch === 'C';
const isDoor = (ch) => ch === 'a' || ch === 'b' || ch === 'c';
const SPIKES = { w: 'up', m: 'down', '[': 'right', ']': 'left' };
export const MAT = { water: 0, rock: 1, cold: 2, lava: 3, spike: 4, vent: 5 };
const ROCKY = { '#': MAT.rock, x: MAT.cold, L: MAT.lava, h: MAT.vent };
const HURTS = { [MAT.cold]: 'cold', [MAT.lava]: 'lava', [MAT.spike]: 'spike' };

// ---------- noise (seeded by the level, so a cave looks the same every time) ----------
function hash(x, y, s) {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function valueNoise(x, y, s) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy, s), b = hash(ix + 1, iy, s), c = hash(ix, iy + 1, s), d = hash(ix + 1, iy + 1, s);
  return (a + (b - a) * u) + ((c + (d - c) * u) - (a + (b - a) * u)) * v;   // 0..1
}

// ---------- squared Euclidean distance transform (Felzenszwalb & Huttenlocher) ----------
function edt1(f, n, d, v, z) {
  let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) { k--; s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
    k++; v[k] = q; z[k] = s; z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) * (q - v[k]) + f[v[k]]; }
}
// distance (in samples) from every sample to the nearest sample where `seed` is true
function edt(seed, W, H) {
  const BIG = 1e12, g = new Float64Array(W * H);
  for (let i = 0; i < W * H; i++) g[i] = seed[i] ? 0 : BIG;
  const n = Math.max(W, H), f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  for (let x = 0; x < W; x++) {
    for (let y = 0; y < H; y++) f[y] = g[y * W + x];
    edt1(f, H, d, v, z);
    for (let y = 0; y < H; y++) g[y * W + x] = d[y];
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) f[x] = g[y * W + x];
    edt1(f, W, d, v, z);
    for (let x = 0; x < W; x++) g[y * W + x] = Math.sqrt(d[x]);
  }
  return g;
}

function boxBlur(src, W, H, r) {
  const tmp = new Float32Array(W * H), out = new Float32Array(W * H), n = 2 * r + 1;
  for (let y = 0; y < H; y++) {
    let acc = 0;
    for (let x = -r; x <= r; x++) acc += src[y * W + Math.max(0, Math.min(W - 1, x))];
    for (let x = 0; x < W; x++) {
      tmp[y * W + x] = acc / n;
      acc += src[y * W + Math.min(W - 1, x + r + 1)] - src[y * W + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < W; x++) {
    let acc = 0;
    for (let y = -r; y <= r; y++) acc += tmp[Math.max(0, Math.min(H - 1, y)) * W + x];
    for (let y = 0; y < H; y++) {
      out[y * W + x] = acc / n;
      acc += tmp[Math.min(H - 1, y + r + 1) * W + x] - tmp[Math.max(0, y - r) * W + x];
    }
  }
  return out;
}

// is the fine point (px, py) inside the spike triangles of a spike cell?
function inSpike(dir, cx, cy, px, py) {
  // local coords: u across the cell, w out from the wall it grows from (0 at the wall)
  const lx = px - cx * T, ly = py - cy * T;
  let u, w;
  if (dir === 'up') { u = lx; w = T - ly; }
  else if (dir === 'down') { u = lx; w = ly; }
  else if (dir === 'right') { u = ly; w = lx; }
  else { u = ly; w = T - lx; }
  // two spikes a cell, each 12 wide and 22 tall
  const k = (u % 12) / 12, h = 24 * (1 - Math.abs(k - 0.5) * 2);
  return w < h;
}

// ---------- the map ----------
export function parseLevel(def, index = 0) {
  const h = def.map.length, w = Math.max(...def.map.map((r) => r.length));
  const grid = [], drips = [], valves = [], rocks = [];
  let start = null, exit = null;
  for (let cy = 0; cy < h; cy++) {
    const cells = def.map[cy].padEnd(w, '#').split('');
    for (let cx = 0; cx < w; cx++) {
      const c = cells[cx], x = cx * T + T / 2, y = cy * T + T / 2;
      if (c === 'P') { start = { x, y }; cells[cx] = '.'; }
      else if (c === 'E') { exit = { x, y, cx, cy }; cells[cx] = '.'; }
      else if (c === 'o' || c === 'O') { drips.push({ id: drips.length, x, y, cx, cy, amt: c === 'O' ? 2 : 1 }); cells[cx] = '.'; }
      else if (c === 'R') { rocks.push({ x, y }); cells[cx] = '.'; }
      else if (isValve(c)) valves.push({ ch: c, door: c.toLowerCase(), need: (def.valves || {})[c] || 1, x, y, cx, cy });
    }
    grid.push(cells);
  }
  const map = {
    name: def.name, hint: def.hint, w, h, W: w * T, H: h * T, grid, start, exit, drips, valves,
    rocks, rockNeed: def.rock || ROCK_NEED, need: def.need, startSize: def.start, index,
  };
  // currents: the ones drawn, plus a warm plume rising over every hot vent
  map.flow = new Array(w * h).fill(null);
  for (let cy = 0; cy < h; cy++) for (let cx = 0; cx < w; cx++) if (CURRENTS[grid[cy][cx]]) map.flow[cy * w + cx] = { d: CURRENTS[grid[cy][cx]], heat: false };
  for (let cy = 0; cy < h; cy++) for (let cx = 0; cx < w; cx++) {
    if (grid[cy][cx] !== 'h') continue;
    for (let y = cy - 1; y >= 0 && cy - y <= 14; y--) {
      const c = grid[y][cx];
      if (c === '#' || ROCKY[c] != null || SPIKES[c] || c === 'S' || isDoor(c) || isValve(c)) break;
      if (!map.flow[y * w + cx]) map.flow[y * w + cx] = { d: [0, -1], heat: true };
    }
  }
  buildField(map, index);
  // which way each drip hangs: from the nearest rock
  for (const d of drips) {
    const g = gradAt(map, d.x, d.y);
    const dist = sdfAt(map, d.x, d.y);
    d.ax = d.x - g[0] * dist; d.ay = d.y - g[1] * dist;   // where it is stuck on
    d.hang = dist < T * 1.2;
  }
  // the goo the blob is born from: the nearest rock to the start
  {
    const s = start, g = gradAt(map, s.x, s.y), dist = sdfAt(map, s.x, s.y);
    map.goo = { x: s.x - g[0] * dist, y: s.y - g[1] * dist, nx: g[0], ny: g[1] };
    // the blob comes free where it fits, out along the wall's normal from the goo
    const r = radius(map.startSize) + 3;
    for (let k = 0; k < 6 * T; k += 2) {
      const x = map.goo.x + g[0] * (r + k), y = map.goo.y + g[1] * (r + k);
      if (sdfAt(map, x, y) >= r) { map.start = { x, y }; break; }
    }
  }
  return map;
}

function buildField(map, index) {
  const FW = Math.ceil(map.W / F), FH = Math.ceil(map.H / F), N = FW * FH;
  const { w, h, grid } = map;
  const solidCell = (cx, cy) => { const c = cellAt(map, cx, cy); return ROCKY[c] != null || !!SPIKES[c]; };
  // a gap of three cells or less, across or along: its walls keep their exact shape
  const narrow = new Uint8Array(w * h);
  for (let cy = 0; cy < h; cy++) for (let cx = 0; cx < w; cx++) {
    if (solidCell(cx, cy)) continue;
    let l = cx, r = cx, u = cy, d = cy;
    while (!solidCell(l - 1, cy) && cx - l < 4) l--;
    while (!solidCell(r + 1, cy) && r - cx < 4) r++;
    while (!solidCell(cx, u - 1) && cy - u < 4) u--;
    while (!solidCell(cx, d + 1) && d - cy < 4) d++;
    // a passage, not a nook: narrow across, and open both ways along it
    const openAt = (x, y) => !solidCell(x, y);
    if ((r - l + 1 <= 3 && openAt(cx, cy - 1) && openAt(cx, cy + 1)) || (d - u + 1 <= 3 && openAt(cx - 1, cy) && openAt(cx + 1, cy))) narrow[cy * w + cx] = 1;
  }
  const calmCell = new Float32Array(w * h).fill(1);
  for (let cy = 0; cy < h; cy++) for (let cx = 0; cx < w; cx++) {
    // exact around the gaps a puzzle depends on, and around cold rock and lava, so a blob can
    // always reach their face to lose a size on purpose
    const c = grid[cy][cx], hot = c === 'x' || c === 'L';
    if (!narrow[cy * w + cx] && !hot) continue;
    const reach = hot ? 1 : 2;
    for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
      const x = cx + dx, y = cy + dy;
      if (x >= 0 && y >= 0 && x < w && y < h) calmCell[y * w + x] = 0;
    }
  }
  const occ = new Float32Array(N), amp = new Float32Array(N);
  for (let j = 0; j < FH; j++) for (let i = 0; i < FW; i++) {
    const cx = Math.floor(((i + 0.5) * F) / T), cy = Math.floor(((j + 0.5) * F) / T);
    occ[j * FW + i] = ROCKY[cellAt(map, cx, cy)] != null ? 1 : 0;
    amp[j * FW + i] = cx < 0 || cy < 0 || cx >= w || cy >= h ? 0 : calmCell[cy * w + cx];
  }
  // two blurs: a light one that keeps the puzzle gaps exact, and a heavy one that melts the
  // blocky open cave into smooth rock; the noise mask chooses between them
  const exact = boxBlur(boxBlur(occ, FW, FH, 2), FW, FH, 1);
  const melted = boxBlur(boxBlur(boxBlur(occ, FW, FH, 4), FW, FH, 4), FW, FH, 3);
  const ampSoft = boxBlur(amp, FW, FH, 3);
  const seed = 1013 + index * 7919;
  const solid = new Uint8Array(N), mat = new Uint8Array(N);
  const SPECIAL = [MAT.cold, MAT.lava, MAT.vent];
  const kindSoft = {};
  for (const kind of SPECIAL) {
    const ind = new Float32Array(N);
    for (let j = 0; j < FH; j++) for (let i = 0; i < FW; i++) {
      const c = cellAt(map, Math.floor(((i + 0.5) * F) / T), Math.floor(((j + 0.5) * F) / T));
      ind[j * FW + i] = ROCKY[c] === kind ? 1 : 0;
    }
    kindSoft[kind] = boxBlur(boxBlur(ind, FW, FH, 3), FW, FH, 2);
  }
  for (let j = 0; j < FH; j++) for (let i = 0; i < FW; i++) {
    const k = j * FW + i, x = (i + 0.5) * F, y = (j + 0.5) * F;
    const n = 0.55 * (valueNoise(x / 90, y / 90, seed) * 2 - 1) + 0.3 * (valueNoise(x / 34, y / 34, seed + 1) * 2 - 1) + 0.15 * (valueNoise(x / 12, y / 12, seed + 2) * 2 - 1);
    const a = ampSoft[k];
    const s = exact[k] * (1 - a) + melted[k] * a + n * NOISE * a;
    const cx = Math.floor(x / T), cy = Math.floor(y / T);
    const ch = cellAt(map, cx, cy);
    if (SPIKES[ch]) {
      if (inSpike(SPIKES[ch], cx, cy, x, y)) { solid[k] = 1; mat[k] = MAT.spike; }
      continue;
    }
    // the outside edge, slits, doors and valves are exact
    if (cx <= 0 || cy <= 0 || cx >= w - 1 || cy >= h - 1) { solid[k] = 1; mat[k] = MAT.rock; continue; }
    if (ch === 'S' || isDoor(ch) || isValve(ch)) continue;
    if (s > 0.5) {
      solid[k] = 1;
      // which kind of rock: the special kinds spread from their cells with ragged edges
      let m = MAT.rock, best = 0.38;   // a little past their cells, so their whole face hurts
      for (const kind of SPECIAL) {
        const v = kindSoft[kind][k] + n * 0.35;
        if (v > best) { best = v; m = kind; }
      }
      mat[k] = m;
    }
  }
  const toSolid = edt(solid, FW, FH);
  const open = new Uint8Array(N);
  for (let k = 0; k < N; k++) open[k] = solid[k] ? 0 : 1;
  const toOpen = edt(open, FW, FH);
  const sdf = new Float32Array(N);
  for (let k = 0; k < N; k++) sdf[k] = solid[k] ? -(toOpen[k] * F - F / 2) : toSolid[k] * F - F / 2;
  // the distance field follows the 4 px samples in steps; soften those in the open cave
  // (a blur leaves a flat wall's distances as they are), and leave the puzzle gaps exact
  const smooth = boxBlur(boxBlur(sdf, FW, FH, 1), FW, FH, 1);
  for (let k = 0; k < N; k++) { const a = Math.min(1, ampSoft[k] * 1.5); sdf[k] = sdf[k] * (1 - a) + smooth[k] * a; }
  const hurtSeed = new Uint8Array(N);
  for (let k = 0; k < N; k++) hurtSeed[k] = HURTS[mat[k]] ? 1 : 0;
  const toHurt = edt(hurtSeed, FW, FH);
  const hurt = new Float32Array(N);
  for (let k = 0; k < N; k++) hurt[k] = toHurt[k] * F - F / 2;
  map.field = { FW, FH, sdf, mat, hurt, solid };
}

function sample(map, arr, x, y, outside) {
  const { FW, FH } = map.field;
  const fx = x / F - 0.5, fy = y / F - 0.5;
  const i = Math.floor(fx), j = Math.floor(fy);
  if (i < 0 || j < 0 || i >= FW - 1 || j >= FH - 1) return outside;
  const u = fx - i, v = fy - j, k = j * FW + i;
  const a = arr[k], b = arr[k + 1], c = arr[k + FW], d = arr[k + FW + 1];
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
}
// signed distance from (x, y) to the rock: positive in water, negative inside rock
export const sdfAt = (map, x, y) => sample(map, map.field.sdf, x, y, -T);
// distance to the nearest rock that hurts (cold, lava, spikes)
export const hurtAt = (map, x, y) => sample(map, map.field.hurt, x, y, 1e6);
export function gradAt(map, x, y) {
  const e = 2;
  const gx = sdfAt(map, x + e, y) - sdfAt(map, x - e, y), gy = sdfAt(map, x, y + e) - sdfAt(map, x, y - e);
  const m = Math.hypot(gx, gy) || 1;
  return [gx / m, gy / m];
}
// what the nearest hurting rock is
export function hurtKind(map, x, y) {
  const { FW, FH, mat, hurt } = map.field;
  // walk down the hurt field to its source
  let px = x, py = y;
  for (let it = 0; it < 12; it++) {
    const d = hurtAt(map, px, py);
    if (d <= F) break;
    const e = 2;
    const gx = hurtAt(map, px + e, py) - hurtAt(map, px - e, py), gy = hurtAt(map, px, py + e) - hurtAt(map, px, py - e);
    const m = Math.hypot(gx, gy) || 1;
    px -= (gx / m) * d * 0.9; py -= (gy / m) * d * 0.9;
  }
  let best = null, bd = Infinity;
  const i0 = Math.floor(px / F), j0 = Math.floor(py / F);
  for (let j = j0 - 3; j <= j0 + 3; j++) for (let i = i0 - 3; i <= i0 + 3; i++) {
    if (i < 0 || j < 0 || i >= FW || j >= FH) continue;
    const m = mat[j * FW + i];
    if (!HURTS[m]) continue;
    const dd = (i - i0) ** 2 + (j - j0) ** 2;
    if (dd < bd) { bd = dd; best = HURTS[m]; }
  }
  void hurt;
  return best || 'spike';
}

export function cellAt(map, cx, cy) {
  if (cx < 0 || cy < 0 || cx >= map.w || cy >= map.h) return '#';
  return map.grid[cy][cx];
}
export function flowAt(map, x, y) {
  const cx = Math.floor(x / T), cy = Math.floor(y / T);
  if (cx < 0 || cy < 0 || cx >= map.w || cy >= map.h) return null;
  return map.flow[cy * map.w + cx];
}

// The cells that are solid as cells rather than as rock: slits, doors, valves.
export function isGateSolid(ch, size, open) {
  if (isValve(ch)) return true;
  if (ch === 'S') return size >= 2;
  if (isDoor(ch)) return !open.includes(ch);
  return false;
}

export function cellDist(x, y, cx, cy) {
  const px = Math.max(cx * T, Math.min(x, cx * T + T)), py = Math.max(cy * T, Math.min(y, cy * T + T));
  return Math.hypot(x - px, y - py);
}

// Would a blob of radius r sit at (x, y) without touching anything solid (with `margin` to
// spare)? Boulders count if given.
export function fits(map, x, y, r, size, open, margin = 0, rocks = null) {
  const R = r + margin;
  if (sdfAt(map, x, y) < R - 0.01) return false;
  const x0 = Math.floor((x - R) / T), x1 = Math.floor((x + R) / T);
  const y0 = Math.floor((y - R) / T), y1 = Math.floor((y + R) / T);
  for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
    if (!isGateSolid(cellAt(map, cx, cy), size, open)) continue;
    if (cellDist(x, y, cx, cy) < R - 0.01) return false;
  }
  if (rocks) for (const k of rocks) if (Math.hypot(x - k.x, y - k.y) < R + ROCK_R - 0.01) return false;
  return true;
}

// The nearest cell matching `pred` within `range` px of (x, y): { d, cx, cy } or null.
export function nearestCell(map, x, y, range, pred) {
  let best = null;
  const x0 = Math.floor((x - range) / T), x1 = Math.floor((x + range) / T);
  const y0 = Math.floor((y - range) / T), y1 = Math.floor((y + range) / T);
  for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
    if (!pred(cellAt(map, cx, cy))) continue;
    const d = cellDist(x, y, cx, cy);
    if (d <= range && (!best || d < best.d)) best = { d, cx, cy };
  }
  return best;
}

// The run of slit cells a squeeze goes through, from the one the blob is pushing on.
export function gateCells(map, cx, cy) {
  const seen = new Set(), out = [], todo = [[cx, cy]];
  while (todo.length) {
    const [x, y] = todo.pop(), k = x + ',' + y;
    if (seen.has(k) || cellAt(map, x, y) !== 'S') continue;
    seen.add(k); out.push([x, y]);
    todo.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  return out;
}

// Where a squeeze through the gate at (cx, cy) along `axis` in direction `sign` lands a
// blob that comes out `size` big: the first spot past the gate it fits, in line with the
// gate's middle. Null if there is no room on the other side.
export function squeezeTarget(map, cx, cy, axis, sign, size, open, rocks = null) {
  const cells = gateCells(map, cx, cy);
  if (!cells.length) return null;
  const xs = cells.map((c) => c[0]), ys = cells.map((c) => c[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const r = radius(size);
  const mid = { x: (minX + maxX + 1) * T / 2, y: (minY + maxY + 1) * T / 2 };
  for (let k = 0; k <= 4 * T; k += 2) for (const side of [0, 3, -3, 6, -6, 10, -10]) {
    let x, y;
    if (axis === 'x') { y = mid.y + side; x = sign > 0 ? (maxX + 1) * T + r + 1 + k : minX * T - r - 1 - k; }
    else { x = mid.x + side; y = sign > 0 ? (maxY + 1) * T + r + 1 + k : minY * T - r - 1 - k; }
    if (fits(map, x, y, r, size, open, 0, rocks)) return { x, y, cells, mid };
  }
  return null;
}

// ---------- the game ----------
export function createWax({ saved = null, on = () => {}, levels = LEVELS } = {}) {
  const progress = { v: 2, unlocked: 0, stars: [], level: 0 };
  if (saved && saved.v === 2) {
    progress.unlocked = Math.max(0, Math.min(levels.length - 1, saved.unlocked | 0));
    progress.stars = Array.isArray(saved.stars) ? saved.stars.slice(0, levels.length).map((n) => Math.max(0, Math.min(3, n | 0))) : [];
    progress.level = Math.max(0, Math.min(progress.unlocked, saved.level | 0));
  }
  const maps = new Map();
  const mapFor = (i) => { if (!maps.has(i)) maps.set(i, parseLevel(levels[i], i)); return maps.get(i); };

  const S = {
    level: 0, map: null, phase: 'birth', t: 0, after: 0,
    blob: { x: 0, y: 0, vx: 0, vy: 0 }, size: 1,
    input: { x: 0, y: 0 },
    collected: [], open: [], drops: [], rocks: [],
    squeeze: null, pushT: 0, hurtT: 0, sayT: 0, stars: 0, birth: 0,
    squeezes: 0, hurts: 0,
  };

  function say(text, x, y) {
    if (S.sayT > 0) return;
    S.sayT = 1.6;
    on('say', { text, x: x ?? S.blob.x, y: y ?? S.blob.y });
  }

  function load(i) {
    i = Math.max(0, Math.min(levels.length - 1, i | 0));
    S.level = i;
    S.map = mapFor(i);
    S.phase = 'birth'; S.t = 0; S.after = 0; S.birth = 0;
    const g = S.map.goo;
    S.blob = { x: g.x, y: g.y, vx: 0, vy: 0 };
    S.size = S.map.startSize;
    S.collected = []; S.open = []; S.drops = []; S.dropN = 0;
    S.rocks = S.map.rocks.map((r) => ({ x: r.x, y: r.y, vx: 0, vy: 0, spin: 0 }));
    S.squeeze = null; S.pushT = 0; S.hurtT = 0; S.sayT = 0; S.stars = 0;
    S.squeezes = 0; S.hurts = 0;
    S.input = { x: 0, y: 0 };
    if (progress.level !== i) { progress.level = i; on('save', progress); }
    on('load', { level: i });
    return S;
  }

  function setInput(x, y) {
    const m = Math.hypot(x, y);
    S.input = m > 1 ? { x: x / m, y: y / m } : { x: x || 0, y: y || 0 };
  }

  // push a circle out of the rock and the gate cells; returns the gate cells it touched
  function resolveCircle(body, r, size, touch) {
    const map = S.map;
    for (let it = 0; it < 4; it++) {
      let moved = false;
      const d = sdfAt(map, body.x, body.y);
      if (d < r) {
        const g = gradAt(map, body.x, body.y);
        const push = r - d;
        body.x += g[0] * push; body.y += g[1] * push;
        const vn = body.vx * g[0] + body.vy * g[1];
        if (vn < 0) { body.vx -= vn * g[0] * 1.1; body.vy -= vn * g[1] * 1.1; }
        moved = true;
      }
      const x0 = Math.floor((body.x - r) / T), x1 = Math.floor((body.x + r) / T);
      const y0 = Math.floor((body.y - r) / T), y1 = Math.floor((body.y + r) / T);
      for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
        const ch = cellAt(map, cx, cy);
        if (!isGateSolid(ch, size, S.open)) continue;
        const px = Math.max(cx * T, Math.min(body.x, cx * T + T)), py = Math.max(cy * T, Math.min(body.y, cy * T + T));
        let dx = body.x - px, dy = body.y - py, dd = Math.hypot(dx, dy);
        if (dd >= r + 1) continue;
        if (touch) touch.push({ ch, cx, cy, nx: dd > 1e-6 ? dx / dd : 0, ny: dd > 1e-6 ? dy / dd : 0 });
        if (dd >= r) continue;
        let push;
        if (dd < 1e-6) {
          const faces = [[body.x - cx * T, -1, 0], [cx * T + T - body.x, 1, 0], [body.y - cy * T, 0, -1], [cy * T + T - body.y, 0, 1]];
          faces.sort((p, q) => p[0] - q[0]);
          dx = faces[0][1]; dy = faces[0][2]; push = r + faces[0][0];
        } else { dx /= dd; dy /= dd; push = r - dd; }
        body.x += dx * push; body.y += dy * push;
        const vn = body.vx * dx + body.vy * dy;
        if (vn < 0) { body.vx -= vn * dx * 1.1; body.vy -= vn * dy * 1.1; }
        moved = true;
      }
      if (!moved) break;
    }
  }

  function startSqueeze(c, axis, sign) {
    const tgt = squeezeTarget(S.map, c.cx, c.cy, axis, sign, S.size - 1, S.open, S.rocks);
    if (!tgt) { say('No room on the other side'); S.pushT = 0; return; }
    const b = S.blob;
    S.squeeze = { fx: b.x, fy: b.y, tx: tgt.x, ty: tgt.y, mx: tgt.mid.x, my: tgt.mid.y, t: 0, axis, sign };
    S.size -= 1; S.squeezes++;
    S.pushT = 0;
    // the wax left behind is a drop at the mouth of the slit, on the side you came from
    const ux = axis === 'x' ? -sign : 0, uy = axis === 'y' ? -sign : 0;
    const half = (axis === 'x' ? (Math.max(...tgt.cells.map((q) => q[0])) - Math.min(...tgt.cells.map((q) => q[0])) + 1) : (Math.max(...tgt.cells.map((q) => q[1])) - Math.min(...tgt.cells.map((q) => q[1])) + 1)) * T / 2;
    leaveDrop(tgt.mid.x + ux * (half + 10), tgt.mid.y + uy * (half + 10), ux, uy);
    on('squeeze', { x: tgt.mid.x, y: tgt.mid.y, size: S.size });
  }

  // Wax that a slit or a hazard takes off you is not lost: it floats where it came off, and
  // once you have drifted clear of it you can take it back. So a blob is never stuck small:
  // whatever it gave up is still in the cave (Amber: it shouldn't be possible to get stuck).
  function leaveDrop(x, y, ux, uy) {
    for (let k = 0; k < 6 * T && (sdfAt(S.map, x, y) < 9 || !fits(S.map, x, y, 6, 1, S.open)); k += 3) { x += ux * 3; y += uy * 3; }
    // wax lost in the same place gathers into one drop
    // (only across open water: never through rock or a slit to the other side)
    const clear = (q) => {
      for (let k = 1; k < 8; k++) {
        const px = q.x + ((x - q.x) * k) / 8, py = q.y + ((y - q.y) * k) / 8;
        if (sdfAt(S.map, px, py) < 2 || isGateSolid(cellAt(S.map, Math.floor(px / T), Math.floor(py / T)), 2, S.open)) return false;
      }
      return true;
    };
    const near = S.drops.find((q) => Math.hypot(q.x - x, q.y - y) < DROP_MERGE && clear(q));
    if (near) { near.amt += 1; near.armed = false; on('drop', near); return; }
    const d = { id: 'w' + S.dropN++, x, y, amt: 1, armed: false };
    S.drops.push(d);
    on('drop', d);
  }

  function win() {
    S.phase = 'won'; S.after = 0;
    S.stars = 1 + Math.max(0, Math.min(2, S.size - S.map.need));
    const i = S.level;
    progress.stars[i] = Math.max(progress.stars[i] || 0, S.stars);
    for (let k = 0; k < progress.stars.length; k++) if (progress.stars[k] == null) progress.stars[k] = 0;
    progress.unlocked = Math.max(progress.unlocked, Math.min(levels.length - 1, i + 1));
    on('win', { level: i, stars: S.stars, size: S.size, last: i === levels.length - 1 });
    on('save', progress);
  }

  // Spikes, cold and lava take a size, but never the last one: a blob of 1 is only knocked
  // back, so nothing in a cave can end the run (Amber: it shouldn't be possible to get stuck)
  function hurt(kind) {
    const b = S.blob, map = S.map;
    const lose = S.size > 1 ? 1 : 0;
    S.size -= lose; S.hurts += lose; S.hurtT = HURT_GRACE;
    // knocked away from the thing that hurt
    const e = 2;
    let gx = hurtAt(map, b.x + e, b.y) - hurtAt(map, b.x - e, b.y), gy = hurtAt(map, b.x, b.y + e) - hurtAt(map, b.x, b.y - e);
    const m = Math.hypot(gx, gy) || 1; gx /= m; gy /= m;
    b.vx = gx * HURT_KICK; b.vy = gy * HURT_KICK;
    const r = radius(S.size + lose);
    on('hurt', { kind, x: b.x - gx * r, y: b.y - gy * r, size: S.size, lost: lose });
    // the size knocked off lands just clear of the rock that took it
    if (lose) leaveDrop(b.x - gx * (r - DROP_GAP - 6), b.y - gy * (r - DROP_GAP - 6), gx, gy);
  }

  function stepRocks(dt) {
    const map = S.map;
    for (const k of S.rocks) {
      k.vy += ROCK_G * dt;
      const f = flowAt(map, k.x, k.y);
      if (f) { k.vx += f.d[0] * CURRENT * 0.15 * dt; k.vy += f.d[1] * CURRENT * 0.15 * dt; }
      const kd = Math.exp(-ROCK_DRAG * dt);
      k.vx *= kd; k.vy *= kd;
      k.x += k.vx * dt; k.y += k.vy * dt;
      resolveCircle(k, ROCK_R, 99, null);
      // resting on rock: rolling friction
      if (sdfAt(map, k.x, k.y + 3) < ROCK_R) k.vx *= Math.exp(-4.5 * dt);
      k.spin += (k.vx / ROCK_R) * dt;
    }
    // boulders don't overlap each other
    for (let i = 0; i < S.rocks.length; i++) for (let j = i + 1; j < S.rocks.length; j++) {
      const a = S.rocks[i], c = S.rocks[j], dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy);
      if (d >= 2 * ROCK_R || d < 1e-6) continue;
      const p = (2 * ROCK_R - d) / 2, nx = dx / d, ny = dy / d;
      a.x -= nx * p; a.y -= ny * p; c.x += nx * p; c.y += ny * p;
    }
  }

  function bumpRocks(r) {
    const b = S.blob;
    for (const k of S.rocks) {
      const dx = b.x - k.x, dy = b.y - k.y, d = Math.hypot(dx, dy), min = r + ROCK_R;
      if (d >= min || d < 1e-6) continue;
      const nx = dx / d, ny = dy / d, over = min - d;
      const vin = -(b.vx * nx + b.vy * ny);   // blob speed into the boulder
      if (S.size >= S.map.rockNeed) {
        // a shove: the boulder takes most of it
        k.x -= nx * over * 0.7; k.y -= ny * over * 0.7;
        b.x += nx * over * 0.3; b.y += ny * over * 0.3;
        if (vin > 0) { k.vx -= nx * vin * 0.9; k.vy -= ny * vin * 0.9; b.vx += nx * vin * 0.5; b.vy += ny * vin * 0.5; }
        if (!k.moved) { k.moved = true; on('shove', { x: k.x, y: k.y }); }
      } else {
        b.x += nx * over; b.y += ny * over;
        if (vin > 0) { b.vx += nx * vin * 1.1; b.vy += ny * vin * 1.1; }
        const m = Math.hypot(S.input.x, S.input.y);
        if (m > 0.5 && -(nx * S.input.x + ny * S.input.y) / m > 0.6) say(`Too heavy: it takes a blob of ${S.map.rockNeed} to shove`, k.x, k.y - ROCK_R);
      }
    }
  }

  function step(dt) {
    S.t += dt;
    if (S.sayT > 0) S.sayT -= dt;
    if (S.phase === 'won' || S.phase === 'fizzled') { S.after += dt; stepRocks(dt); return; }
    const b = S.blob, map = S.map;

    if (S.phase === 'birth') {
      // pulling free of the goo on the wall: out along the wall's normal to the start
      S.birth += dt;
      const u = Math.min(1, S.birth / BIRTH_TIME);
      const e = u < 0.7 ? (u / 0.7) * 0.55 : 0.55 + 0.45 * (1 - Math.pow(1 - (u - 0.7) / 0.3, 3));
      const g = map.goo;
      b.x = g.x + (map.start.x - g.x) * e; b.y = g.y + (map.start.y - g.y) * e;
      if (u >= 1) {
        S.phase = 'play';
        b.x = map.start.x; b.y = map.start.y;
        b.vx = g.nx * 50; b.vy = g.ny * 50;
        on('born', { x: b.x, y: b.y });
      }
      stepRocks(dt);
      return;
    }

    if (S.squeeze) {
      const q = S.squeeze;
      q.t += dt;
      const u = Math.min(1, q.t / SQUEEZE_TIME);
      if (u < 0.5) { const k = u / 0.5, e = k * k * (3 - 2 * k); b.x = q.fx + (q.mx - q.fx) * e; b.y = q.fy + (q.my - q.fy) * e; }
      else { const k = (u - 0.5) / 0.5, e = k * k * (3 - 2 * k); b.x = q.mx + (q.tx - q.mx) * e; b.y = q.my + (q.ty - q.my) * e; }
      if (u >= 1) {
        b.x = q.tx; b.y = q.ty;
        b.vx = q.axis === 'x' ? q.sign * 60 : 0; b.vy = q.axis === 'y' ? q.sign * 60 : 0;
        S.squeeze = null;
      }
      stepRocks(dt);
      return;
    }
    if (S.hurtT > 0) S.hurtT -= dt;

    let ax = S.input.x * THRUST, ay = S.input.y * THRUST;
    const f = flowAt(map, b.x, b.y);
    if (f) { ax += f.d[0] * CURRENT / S.size; ay += f.d[1] * CURRENT / S.size; }
    b.vx += ax * dt; b.vy += ay * dt;
    const k = Math.exp(-DRAG * dt);
    b.vx *= k; b.vy *= k;
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > MAX_SPEED) { b.vx *= MAX_SPEED / sp; b.vy *= MAX_SPEED / sp; }
    b.x += b.vx * dt; b.y += b.vy * dt;

    stepRocks(dt);
    let r = radius(S.size);
    bumpRocks(r);
    const touch = [];
    resolveCircle(b, r, S.size, touch);
    // a boulder pushed back into place must not leave the blob inside it
    for (const q of S.rocks) {
      const dx = b.x - q.x, dy = b.y - q.y, d = Math.hypot(dx, dy);
      if (d < r + ROCK_R && d > 1e-6) { b.x = q.x + (dx / d) * (r + ROCK_R); b.y = q.y + (dy / d) * (r + ROCK_R); }
    }

    if (S.hurtT <= 0 && hurtAt(map, b.x, b.y) < r + 1.5) {
      hurt(hurtKind(map, b.x, b.y));
      if (S.phase !== 'play') return;
      r = radius(S.size);
    }

    let gate = null;
    for (const c of touch) {
      if (isValve(c.ch)) {
        const v = map.valves.find((q) => q.cx === c.cx && q.cy === c.cy);
        if (v && !S.open.includes(v.door)) {
          if (S.size >= v.need) { S.open.push(v.door); on('valve', { ch: v.ch, door: v.door, x: v.x, y: v.y }); }
          else say(`This valve needs a blob of ${v.need}`, v.x, v.y);
        }
      } else if (c.ch === 'S') {
        const m = Math.hypot(S.input.x, S.input.y);
        if (m > 0.5 && -(c.nx * S.input.x + c.ny * S.input.y) / m > 0.6) gate = c;
      }
    }
    if (gate) {
      // the slit draws the blob in line with its middle, so a push a little off-centre squeezes
      const cells = gateCells(map, gate.cx, gate.cy);
      const axis = Math.abs(S.input.x) >= Math.abs(S.input.y) ? 'x' : 'y';
      if (axis === 'x') {
        const mid = (Math.min(...cells.map((c) => c[1])) + Math.max(...cells.map((c) => c[1])) + 1) * T / 2;
        b.vy += Math.max(-300, Math.min(300, (mid - b.y) * 12)) * dt;
      } else {
        const mid = (Math.min(...cells.map((c) => c[0])) + Math.max(...cells.map((c) => c[0])) + 1) * T / 2;
        b.vx += Math.max(-300, Math.min(300, (mid - b.x) * 12)) * dt;
      }
      S.pushT += dt;
      if (S.pushT >= SQUEEZE_HOLD) {
        startSqueeze(gate, axis, Math.sign(axis === 'x' ? S.input.x : S.input.y) || 1);
        return;
      }
    } else S.pushT = 0;

    for (const d of map.drips) {
      if (S.collected.includes(d.id)) continue;
      if (Math.hypot(b.x - d.x, b.y - d.y) >= r + REACH) continue;
      if (S.size >= MAX_SIZE) { say('You are as big as a blob gets'); continue; }
      S.collected.push(d.id);
      S.size = Math.min(MAX_SIZE, S.size + d.amt);
      r = radius(S.size);
      on('drip', { id: d.id, x: d.x, y: d.y, amt: d.amt, size: S.size });
    }
    // drops you left behind: once you have drifted clear of one, touching it takes it back
    for (let i = S.drops.length - 1; i >= 0; i--) {
      const d = S.drops[i], dist = Math.hypot(b.x - d.x, b.y - d.y);
      if (!d.armed) { if (dist >= r + REACH + DROP_CLEAR) d.armed = true; continue; }
      if (dist >= r + REACH || S.size >= MAX_SIZE) continue;
      S.drops.splice(i, 1);
      S.size += d.amt;
      r = radius(S.size);
      on('drip', { id: d.id, x: d.x, y: d.y, amt: d.amt, size: S.size, back: true });
    }

    const e = map.exit;
    if (Math.hypot(b.x - e.x, b.y - e.y) < r + REACH) {
      if (S.size >= map.need) win();
      else say(`The glow needs a blob of ${map.need}`, e.x, e.y);
    }
  }

  // for tests and the solver: put the blob somewhere, at some size, with some things done
  function place({ x, y, size, collected, open, rocks, drops } = {}) {
    if (x != null) { S.blob.x = x; S.blob.y = y; }
    S.blob.vx = 0; S.blob.vy = 0;
    if (size != null) S.size = size;
    if (collected) S.collected = collected.slice();
    if (open) S.open = open.slice();
    if (rocks) S.rocks = rocks.map((r) => ({ x: r.x, y: r.y, vx: 0, vy: 0, spin: 0, moved: true }));
    if (drops) S.drops = drops.map((d) => ({ ...d }));
    S.squeeze = null; S.pushT = 0; S.hurtT = 0; S.phase = 'play';
  }

  function restart() { return load(S.level); }
  function next() { return load(Math.min(levels.length - 1, S.level + 1)); }
  function snapshot() { return JSON.parse(JSON.stringify(progress)); }

  load(progress.level);
  return { S, progress, load, restart, next, setInput, step, place, snapshot, count: levels.length, mapFor };
}
