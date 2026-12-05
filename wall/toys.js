/* Scrapbook's two toys, on a 2D canvas: a sunny garden in cut paper, a dusk pond in
   watercolour.

       mountGarden(el)  a paper meadow under a paper sun; tap to plant a flower that grows
                        up out of it; paper butterflies follow the pointer or settle on flowers
       mountPond(el)    a pond at dusk, washed in lilac, blue and teal, with fireflies that
                        follow the pointer, gather where you point and scatter on a tap

   Everything expensive is painted once to offscreen canvases: the paper grain, the garden's
   sky, sun, clouds and hills, every flower head, each butterfly wing and the whole pond
   scene. A frame is then only drawImage calls. Each toy pauses off
   screen and in a hidden tab, measures its box with a ResizeObserver, and under
   prefers-reduced-motion keeps a still picture that only moves for a moment after a tap.

   window.__toys = { garden, pond } holds a handle on each for tests (count, add, bench …). */

// ---------- constants ----------
const DPR_CAP = 2;
const PAPER = '#fffaf2';
// Pigments for the paper: the scrapbook's pastels, a shade deeper so they read on the page.
const PIGMENTS = [
  ['#a98fe6', '#7a5cc4'],                       // lilac
  ['#f29abb', '#d3608c'],                       // pink
  ['#86bdf0', '#5288c8'],                       // sky
  ['#86d6ad', '#4aa77d'],                       // mint
  ['#f5d35e', '#d6a224'],                       // butter
  ['#f5a97c', '#d8784a'],                       // peach
];
const WAKE_MS = 2600;                           // reduced motion: how long a touch animates


const reduceQuery = matchMedia('(prefers-reduced-motion: reduce)');
let motion = !reduceQuery.matches;
const toys = [];
reduceQuery.addEventListener?.('change', () => { motion = !reduceQuery.matches; toys.forEach((t) => t.kick(true)); });
document.addEventListener('visibilitychange', () => toys.forEach((t) => t.kick()));

window.__toys = window.__toys || {};

// ---------- dice and noise ----------
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const gauss = (R) => (R() + R() + R() + R() + R() + R() - 3) / 0.707;

// Value noise on a lattice that wraps, so a tile repeats without a seam.
function wrapNoise(size, cells, R) {
  const g = new Float32Array(cells * cells).map(() => R());
  const s = cells / size;
  return (x, y) => {
    const fx = x * s, fy = y * s;
    const x0 = Math.floor(fx), y0 = Math.floor(fy);
    const tx = fx - x0, ty = fy - y0;
    const ux = tx * tx * (3 - 2 * tx), uy = ty * ty * (3 - 2 * ty);
    const i0 = x0 % cells, i1 = (x0 + 1) % cells, j0 = (y0 % cells) * cells, j1 = ((y0 + 1) % cells) * cells;
    const a = g[j0 + i0] + (g[j0 + i1] - g[j0 + i0]) * ux;
    const b = g[j1 + i0] + (g[j1 + i1] - g[j1 + i0]) * ux;
    return a + (b - a) * uy;
  };
}

function canvasOf(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

// Cold-press paper: soft blotches, a finer tooth, and a speck per pixel. Opaque, tiles.
let paperTile = null;
function getPaperTile() {
  if (paperTile) return paperTile;
  const N = 256, R = seeded(7);
  const big = wrapNoise(N, 8, R), mid = wrapNoise(N, 32, R), fine = wrapNoise(N, 128, R);
  const c = canvasOf(N, N), x = c.getContext('2d');
  const img = x.createImageData(N, N), d = img.data;
  for (let y = 0; y < N; y++) for (let i = 0; i < N; i++) {
    const v = 0.35 * big(i, y) + 0.35 * mid(i, y) + 0.2 * fine(i, y) + 0.1 * R();
    const k = 1 - 0.05 * v;
    const o = (y * N + i) * 4;
    d[o] = 255 * k; d[o + 1] = 250 * k; d[o + 2] = 242 * (k - 0.01); d[o + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  return (paperTile = c);
}

// Granulation: pigment settling in the paper's hollows, as plum specks on transparency.
const INK = [58, 46, 79];
let grainTile = null;
function getGrainTile() {
  if (grainTile) return grainTile;
  const N = 128, R = seeded(11);
  const clump = wrapNoise(N, 40, R), soft = wrapNoise(N, 10, R);
  const c = canvasOf(N, N), x = c.getContext('2d');
  const img = x.createImageData(N, N), d = img.data;
  for (let y = 0; y < N; y++) for (let i = 0; i < N; i++) {
    const v = 0.55 * clump(i, y) + 0.25 * soft(i, y) + 0.2 * R();
    const a = Math.max(0, v - 0.5) * 2.6;
    const o = (y * N + i) * 4;
    d[o] = INK[0]; d[o + 1] = INK[1]; d[o + 2] = INK[2]; d[o + 3] = Math.min(255, a * 255);
  }
  x.putImageData(img, 0, 0);
  return (grainTile = c);
}

// A sheet of paper the size of the box, in device pixels, with a faint uneven tint.
function makePaper(wpx, hpx, seed) {
  const c = canvasOf(wpx, hpx), x = c.getContext('2d');
  x.fillStyle = x.createPattern(getPaperTile(), 'repeat');
  x.fillRect(0, 0, c.width, c.height);
  const R = seeded(seed);
  x.globalCompositeOperation = 'multiply';
  for (let i = 0; i < 4; i++) {
    const cx = R() * c.width, cy = R() * c.height, r = (0.3 + R() * 0.4) * Math.max(c.width, c.height);
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, 'rgba(246, 232, 214, 0.22)');
    g.addColorStop(1, 'rgba(244, 226, 206, 0)');
    x.fillStyle = g;
    x.fillRect(0, 0, c.width, c.height);
  }
  return c;
}

// ---------- brush: deformed polygons, layered thin (after Tyler Hobbs' watercolour) ----------
function deform(pts, depth, R, amt = 1) {
  for (let d = 0; d < depth; d++) {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const v = (a.v + b.v) / 2;
      const k = len * v * 0.38 * amt;
      out.push(a, { x: (a.x + b.x) / 2 + gauss(R) * k, y: (a.y + b.y) / 2 + gauss(R) * k, v: v * 0.72 });
    }
    pts = out;
  }
  return pts;
}

function trace(x, pts) {
  x.beginPath();
  x.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) x.lineTo(pts[i].x, pts[i].y);
  x.closePath();
}

function ring(cx, cy, rx, ry, n, R, v = 0.6) {
  const pts = [];
  const r0 = R() * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    const a = r0 + (i / n) * Math.PI * 2;
    const k = 1 + gauss(R) * 0.07;
    pts.push({ x: cx + Math.cos(a) * rx * k, y: cy + Math.sin(a) * ry * k, v: v * (0.6 + R() * 0.8) });
  }
  return pts;
}

// A rectangle walked in steps, so its edges deform like a brushed wash.
function slab(x0, y0, x1, y1, step, v) {
  const pts = [];
  const side = (ax, ay, bx, by) => {
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / step));
    for (let i = 0; i < n; i++) pts.push({ x: ax + (bx - ax) * i / n, y: ay + (by - ay) * i / n, v });
  };
  side(x0, y0, x1, y0); side(x1, y0, x1, y1); side(x1, y1, x0, y1); side(x0, y1, x0, y0);
  return pts;
}

// Layers of a wash: each a fresh deformation of the same base, very thin, so the middle
// builds up and the edge stays soft; a thin darker stroke on each gathers into a wet edge.
function wash(x, base, { fill, edge, layers = 30, alpha = 0.05, depth = 3, amt = 1, edgeAlpha = 0.05, edgeWidth = 1.2 }, R) {
  x.lineJoin = 'round';
  for (let l = 0; l < layers; l++) {
    const p = deform(base, depth, R, amt);
    trace(x, p);
    x.globalAlpha = alpha;
    x.fillStyle = fill;
    x.fill();
    if (edge) {
      x.globalAlpha = edgeAlpha;
      x.strokeStyle = edge;
      x.lineWidth = edgeWidth;
      x.stroke();
    }
  }
  x.globalAlpha = 1;
}

// ---------- the runner both toys share ----------
function makeToy(el, kind, label, impl) {
  el.classList.add('wc-box', 'wc-' + kind);
  const canvas = document.createElement('canvas');
  canvas.className = 'wc-canvas';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', label);
  el.replaceChildren(canvas);
  const ctx = canvas.getContext('2d');
  const t = { el, canvas, ctx, W: 0, H: 0, dpr: 1, time: 0, wakeUntil: 0 };
  let raf = 0, last = 0, seen = true, dirty = true;

  function measure() {
    // clientWidth ignores the polaroid's tilt; getBoundingClientRect would not.
    const w = el.clientWidth, h = el.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP);
    if (w === t.W && h === t.H && dpr === t.dpr) return;
    const oldW = t.W, oldH = t.H;
    t.W = w; t.H = h; t.dpr = dpr;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const t0 = performance.now();
    impl.resize(oldW, oldH);
    t.resizeMs = Math.round(performance.now() - t0);
    dirty = true;
    kick();
  }

  const live = () => motion || performance.now() < t.wakeUntil;
  function frame(now) {
    raf = 0;
    if (!seen || document.hidden || !t.W) return;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    const on = live();
    if (on) { t.time += dt; impl.step(dt); }
    if (on || dirty) { impl.draw(); dirty = false; }
    if (on) raf = requestAnimationFrame(frame);
  }
  function kick(redraw) {
    if (redraw) dirty = true;
    if (raf || !seen || document.hidden) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }
  t.kick = kick;
  t.wake = () => { t.wakeUntil = performance.now() + WAKE_MS; kick(true); };
  t.local = (e) => ({ x: e.offsetX, y: e.offsetY });

  new ResizeObserver(measure).observe(el);
  new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; kick(); }).observe(el);
  toys.push(t);
  // Timing for tests: step and draw n frames back to back, then wait for the pixels.
  t.bench = (n = 120) => {
    const t0 = performance.now();
    for (let i = 0; i < n; i++) { t.time += 1 / 60; impl.step(1 / 60); impl.draw(); }
    ctx.getImageData(0, 0, 1, 1);
    return +((performance.now() - t0) / n).toFixed(3);
  };
  return { t, measure };
}

// ---------- Paper garden: a sunny cut-paper meadow ----------
// Layered paper hills under a paper sun and clouds. Tap the ground to plant a flower that
// grows up out of the paper; paper butterflies follow the pointer, and when it leaves they
// wander off and settle on the flowers.
const FLOWER_MAX = 22;
const FLOWER_START = 5;
const BUTTERFLIES = 3;
const STEM = '#5c9f73';
const LEAF = '#7cc08f';

// A paper shape: flat colour, a soft shadow where it stands off the layer behind.
function paperFill(x, path, fill, { blur = 6, dy = 2, alpha = 0.2 } = {}) {
  x.save();
  x.shadowColor = `rgba(58, 46, 79, ${alpha})`;
  x.shadowBlur = blur;
  x.shadowOffsetY = dy;
  x.fillStyle = fill;
  x.fill(path);
  x.restore();
}

// The still part of the picture, painted once per size. Also returns where the front
// hill's top edge is at every x, so a flower can be planted on it.
function paintGarden(W, H, dpr, seed) {
  const R = seeded(seed);
  const c = canvasOf(W * dpr, H * dpr), x = c.getContext('2d');
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  // sky
  const sky = x.createLinearGradient(0, 0, 0, H * 0.75);
  sky.addColorStop(0, '#bcdcfb');
  sky.addColorStop(1, '#fff1dd');
  x.fillStyle = sky;
  x.fillRect(0, 0, W, H);
  // the sun, cut with pinking shears
  const sx = W * 0.82, sy = H * 0.2, sr = H * 0.1;
  const sun = new Path2D();
  for (let i = 0; i <= 32; i++) {
    const a = (i / 32) * Math.PI * 2, r = sr * (i % 2 ? 1 : 1.16);
    const px = sx + Math.cos(a) * r, py = sy + Math.sin(a) * r;
    if (i) sun.lineTo(px, py); else sun.moveTo(px, py);
  }
  paperFill(x, sun, '#ffd98a', { blur: 5, dy: 2 });
  const core = new Path2D();
  core.arc(sx, sy, sr * 0.72, 0, Math.PI * 2);
  paperFill(x, core, '#ffe9a8', { blur: 3, dy: 1, alpha: 0.12 });
  // clouds: a few circles cut as one piece
  for (const [cx, cy, s] of [[0.2, 0.2, 1], [0.55, 0.12, 0.75]]) {
    const cl = new Path2D(), X = W * cx, Y = H * cy, r = H * 0.07 * s;
    for (const [dx, dy, k] of [[-1.3, 0.3, 0.8], [-0.4, -0.2, 1.05], [0.6, 0, 0.9], [1.4, 0.35, 0.7]]) {
      cl.moveTo(X + dx * r + k * r, Y + dy * r);
      cl.arc(X + dx * r, Y + dy * r, k * r, 0, Math.PI * 2);
    }
    cl.rect(X - 1.3 * r, Y + 0.3 * r, 2.7 * r, 0.75 * r);
    paperFill(x, cl, '#fffdf8', { blur: 5, dy: 2, alpha: 0.16 });
  }
  // three hills, back to front, each a paper layer casting a shadow up onto the one behind
  const hill = (base, amp, f, ph) => (px) => H * (base + amp * Math.sin(px / W * f + ph) + amp * 0.45 * Math.sin(px / W * f * 2.3 + ph * 1.7));
  const layers = [
    [hill(0.5, 0.05, 5, R() * 6), '#cdc2ef'],
    [hill(0.6, 0.045, 7, R() * 6), '#a8dcc0'],
    [hill(0.72, 0.035, 6, R() * 6), '#8ccd9d'],
  ];
  let front = null;
  for (const [y, fill] of layers) {
    const p = new Path2D();
    p.moveTo(-2, H + 2);
    for (let px = -2; px <= W + 2; px += 3) p.lineTo(px, y(px));
    p.lineTo(W + 2, H + 2);
    p.closePath();
    paperFill(x, p, fill, { blur: 8, dy: -2, alpha: 0.22 });
    front = y;
  }
  // tufts of paper grass along the front hill
  x.fillStyle = '#6fb985';
  for (let i = 0; i < 14; i++) {
    const gx = R() * W, gy = front(gx) + H * (0.02 + R() * 0.2), s = H * (0.025 + R() * 0.02);
    x.beginPath();
    x.moveTo(gx - s * 0.6, gy);
    x.lineTo(gx - s * 0.3, gy - s);
    x.lineTo(gx, gy - s * 0.3);
    x.lineTo(gx + s * 0.3, gy - s * 1.2);
    x.lineTo(gx + s * 0.6, gy);
    x.closePath();
    x.fill();
  }
  // the paper's own tooth over everything
  x.globalCompositeOperation = 'multiply';
  x.globalAlpha = 0.55;
  x.fillStyle = x.createPattern(getPaperTile(), 'repeat');
  x.fillRect(0, 0, W, H);
  const ground = new Float32Array(Math.ceil(W) + 1);
  for (let i = 0; i < ground.length; i++) ground[i] = front(i);
  return { c, ground };
}

// A flower head: paper petals round a centre, painted once per flower.
function paintHead(r, pig, petals, dpr) {
  const half = r * 1.5;
  const c = canvasOf(half * 2 * dpr, half * 2 * dpr), x = c.getContext('2d');
  x.setTransform(dpr, 0, 0, dpr, half * dpr, half * dpr);
  x.shadowColor = 'rgba(58, 46, 79, 0.25)';
  x.shadowBlur = 3;
  x.shadowOffsetY = 1.5;
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * Math.PI * 2;
    x.save();
    x.rotate(a);
    x.beginPath();
    x.ellipse(r * 0.55, 0, r * 0.55, r * 0.3, 0, 0, Math.PI * 2);
    x.fillStyle = pig[0];
    x.fill();
    x.shadowColor = 'transparent';
    x.lineWidth = 0.8;
    x.strokeStyle = pig[1];
    x.globalAlpha = 0.6;
    x.stroke();
    x.restore();
  }
  x.beginPath();
  x.arc(0, 0, r * 0.32, 0, Math.PI * 2);
  x.fillStyle = '#ffd36b';
  x.fill();
  x.shadowColor = 'transparent';
  x.fillStyle = 'rgba(214, 120, 74, 0.6)';
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05;
    x.beginPath();
    x.arc(Math.cos(a) * r * 0.15, Math.sin(a) * r * 0.15, r * 0.04, 0, Math.PI * 2);
    x.fill();
  }
  return { c, half };
}

// One wing of a butterfly (top and bottom lobes), painted once per colour; drawn mirrored.
const wingCache = new Map();
function paintWing(pig, dpr) {
  const key = pig[0] + dpr;
  if (wingCache.has(key)) return wingCache.get(key);
  const s = 12, c = canvasOf(s * 2 * dpr, s * 2 * dpr), x = c.getContext('2d');
  x.setTransform(dpr, 0, 0, dpr, 0, s * dpr);
  x.shadowColor = 'rgba(58, 46, 79, 0.25)';
  x.shadowBlur = 2;
  x.shadowOffsetY = 1;
  x.fillStyle = pig[0];
  x.beginPath();
  x.ellipse(s * 0.55, -s * 0.35, s * 0.55, s * 0.45, -0.5, 0, Math.PI * 2);
  x.fill();
  x.beginPath();
  x.ellipse(s * 0.42, s * 0.35, s * 0.38, s * 0.32, 0.6, 0, Math.PI * 2);
  x.fill();
  x.shadowColor = 'transparent';
  x.fillStyle = 'rgba(255, 255, 255, 0.55)';
  x.beginPath();
  x.arc(s * 0.62, -s * 0.38, s * 0.13, 0, Math.PI * 2);
  x.fill();
  const out = { c, s };
  wingCache.set(key, out);
  return out;
}

export function mountGarden(el) {
  if (!el) return;
  const flowers = [];
  const flies = [];
  const pointer = { x: 0, y: 0, on: false };
  let scene = null, pigIx = Math.floor(Math.random() * PIGMENTS.length);

  const groundAt = (px) => scene ? scene.ground[Math.max(0, Math.min(scene.ground.length - 1, Math.round(px)))] : t.H * 0.72;

  function nextPig() {
    pigIx = (pigIx + 1 + Math.floor(Math.random() * 2)) % PIGMENTS.length;
    return PIGMENTS[pigIx];
  }

  // Plant where the tap lands on the meadow, or on the hill's edge below a tap in the sky.
  function plant(px, py, grown) {
    if (!t.W) return null;
    const top = groundAt(px);
    const y = Math.min(t.H * 0.97, py == null || py < top ? top + t.H * 0.02 : py);
    const depth = (y - top) / Math.max(1, t.H - top);          // 0 at the hill's edge, 1 at the front
    const H = t.H;
    const r = H * (0.045 + Math.random() * 0.02) * (0.8 + depth * 0.4);
    const pig = nextPig();
    const f = {
      x: px, y, r, base: H, pig,
      h: H * (0.16 + Math.random() * 0.12) * (0.85 + depth * 0.3),
      head: paintHead(r, pig, 5 + Math.floor(Math.random() * 3), t.dpr),
      grow: grown ? 1 : 0, phase: Math.random() * 6, lean: (Math.random() - 0.5) * 0.25,
      leaf: Math.random() < 0.5 ? 1 : -1, wilt: 0,
    };
    flowers.push(f);
    flowers.sort((a, b) => a.y - b.y);
    const live = flowers.filter((o) => !o.wilt);
    if (live.length > FLOWER_MAX) live.reduce((a, b) => (a.born < b.born ? a : b)).wilt = 0.001;
    f.born = performance.now();
    t.wake();
    return f;
  }

  const ease = (k) => 1 - Math.pow(1 - k, 3);
  const back = (k) => 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2);
  // where a flower's head is right now (it sways)
  function headOf(f) {
    const g = ease(Math.min(1, f.grow / 0.7));
    const sway = motion ? Math.sin(t.time * 1.3 + f.phase) * 0.06 : 0;
    const a = f.lean + sway;
    return { x: f.x + Math.sin(a) * f.h * g, y: f.y - Math.cos(a) * f.h * g, a, g };
  }

  function addFly() {
    flies.push({
      x: Math.random() * t.W, y: t.H * (0.2 + Math.random() * 0.4), vx: 0, vy: 0,
      pig: PIGMENTS[(flies.length * 2 + 1) % PIGMENTS.length], flap: Math.random() * 6,
      perch: null, next: 1 + Math.random() * 3, seed: Math.random() * 6, rest: 0,
    });
  }

  const { t } = makeToy(el, 'garden', 'A paper garden: tap to plant a flower; butterflies follow you', {
    resize(oldW, oldH) {
      scene = paintGarden(t.W, t.H, t.dpr, 5);
      if (oldW && oldH) {
        for (const f of flowers) { f.x *= t.W / oldW; f.y *= t.H / oldH; }
        for (const b of flies) { b.x *= t.W / oldW; b.y *= t.H / oldH; }
      }
      if (!flowers.length) for (let i = 0; i < FLOWER_START; i++) plant(t.W * (0.08 + (i + Math.random() * 0.6) / FLOWER_START * 0.84), groundAt(0) + t.H * Math.random() * 0.2, true);
      while (flies.length < BUTTERFLIES) addFly();
    },
    step(dt) {
      for (let i = flowers.length - 1; i >= 0; i--) {
        const f = flowers[i];
        if (f.grow < 1) f.grow = Math.min(1, f.grow + dt / 1.5);
        if (f.wilt) { f.wilt += dt; if (f.wilt > 1) flowers.splice(i, 1); }
      }
      const live = flowers.filter((f) => !f.wilt && f.grow >= 1);
      for (const [i, b] of flies.entries()) {
        let tx, ty;
        if (pointer.on) {
          // a loose loop round the pointer, each at its own place on it
          const a = t.time * 1.4 + i * 2.1;
          tx = pointer.x + Math.cos(a) * t.H * 0.1; ty = pointer.y + Math.sin(a * 1.3) * t.H * 0.07;
          b.perch = null;
        } else {
          b.next -= dt;
          if (b.next <= 0) {
            b.perch = live.length && Math.random() < 0.7 ? live[Math.floor(Math.random() * live.length)] : null;
            b.wander = [t.W * (0.1 + Math.random() * 0.8), t.H * (0.15 + Math.random() * 0.45)];
            b.next = 4 + Math.random() * 5;
          }
          if (b.perch && flowers.includes(b.perch)) { const h = headOf(b.perch); tx = h.x; ty = h.y - b.perch.r * 0.3; }
          else { [tx, ty] = b.wander || [t.W / 2, t.H * 0.3]; }
        }
        const dx = tx - b.x, dy = ty - b.y, d = Math.hypot(dx, dy);
        const k = pointer.on ? 4 : 1.6;
        b.vx += (dx * k - b.vx * 2.2) * dt + Math.sin(t.time * 7 + b.seed) * 30 * dt;
        b.vy += (dy * k - b.vy * 2.2) * dt + Math.cos(t.time * 6 + b.seed) * 30 * dt;
        b.x += b.vx * dt; b.y += b.vy * dt;
        b.x = Math.max(4, Math.min(t.W - 4, b.x)); b.y = Math.max(4, Math.min(t.H - 4, b.y));
        b.rest = !pointer.on && b.perch && d < 4 ? Math.min(1, b.rest + dt) : Math.max(0, b.rest - dt * 3);
        b.flap += dt * (b.rest > 0.5 ? 2.5 : 16);
      }
    },
    draw() {
      const { ctx, dpr } = t;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.drawImage(scene.c, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const s = t.H / 1;
      for (const f of flowers) {
        const h = headOf(f), k = s / f.base;
        ctx.globalAlpha = f.wilt ? Math.max(0, 1 - f.wilt) : 1;
        // stem
        ctx.strokeStyle = STEM;
        ctx.lineWidth = Math.max(1.2, t.H * 0.011);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(f.x, f.y);
        ctx.quadraticCurveTo(f.x, f.y - f.h * h.g * 0.5, h.x, h.y);
        ctx.stroke();
        // a leaf, once the stem is up
        if (f.grow > 0.4) {
          const lg = ease(Math.min(1, (f.grow - 0.4) / 0.3));
          const lx = f.x + (h.x - f.x) * 0.3, ly = f.y - f.h * h.g * 0.35;
          ctx.fillStyle = LEAF;
          ctx.beginPath();
          ctx.ellipse(lx + f.leaf * f.r * 0.5 * lg, ly, f.r * 0.55 * lg, f.r * 0.22 * lg, f.leaf * -0.6, 0, Math.PI * 2);
          ctx.fill();
        }
        // the head opens last, with a little bounce
        if (f.grow > 0.6) {
          const hk = back(Math.min(1, (f.grow - 0.6) / 0.4)) * k * (f.wilt ? 1 - f.wilt * 0.5 : 1);
          ctx.save();
          ctx.translate(h.x, h.y);
          ctx.rotate(h.a * 0.6);
          ctx.scale(hk, hk);
          const hh = f.head.half;
          ctx.drawImage(f.head.c, -hh, -hh, hh * 2, hh * 2);
          ctx.restore();
        }
      }
      ctx.globalAlpha = 1;
      // butterflies: wings open and close by squashing them sideways
      const span = Math.max(0.55, t.H / 160);
      for (const b of flies) {
        const w = paintWing(b.pig, dpr), open = 0.2 + 0.8 * Math.abs(Math.sin(b.flap));
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(Math.max(-0.5, Math.min(0.5, b.vx * 0.01)));
        ctx.scale(span, span);
        for (const side of [1, -1]) {
          ctx.save();
          ctx.scale(side * open, 1);
          ctx.drawImage(w.c, 0, -w.s, w.s * 2, w.s * 2);
          ctx.restore();
        }
        ctx.fillStyle = '#3a2e4f';
        ctx.beginPath();
        ctx.ellipse(0, 0, 1.4, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    },
  });

  const cv = t.canvas;
  cv.addEventListener('pointerdown', (e) => {
    const p = t.local(e);
    plant(p.x, p.y);
    // butterflies startle, then come back
    for (const b of flies) { b.vx += (b.x - p.x) * 3; b.vy += (b.y - p.y) * 3 - 40; }
  });
  cv.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' && !e.buttons) return;
    const p = t.local(e);
    pointer.x = p.x; pointer.y = p.y; pointer.on = true;
    t.wake();
  });
  const leave = () => { pointer.on = false; };
  cv.addEventListener('pointerleave', leave);
  cv.addEventListener('pointercancel', leave);
  cv.addEventListener('pointerup', (e) => { if (e.pointerType === 'touch') leave(); });

  window.__toys.garden = {
    get count() { return flowers.filter((f) => !f.wilt).length; },
    get size() { return { w: t.W, h: t.H, dpr: t.dpr }; },
    flowers, flies,
    plant: (x, y) => { plant(x, y); return flowers.length; },
    point: (x, y) => { pointer.x = x; pointer.y = y; pointer.on = true; t.wake(); },
    leave,
    bench: t.bench,
    get resizeMs() { return t.resizeMs; },
    canvas: cv,
  };
}

// ---------- Pond: dusk, washed in, with fireflies ----------
export function mountPond(el) {
  if (!el) return;
  const flies = [];
  const ripples = [];
  const mouse = { x: 0, y: 0, active: false };
  let bg = null, repaint = 0, glow = null, rippleTimer = 0.6, scatterUntil = 0, leaveTimer = 0;

  const k = () => t.W / 340;                          // forces were tuned on a 340px box

  // The scene, painted once per size. Every number is a share of the box, from one seed,
  // so the same pond comes back at any size.
  function paintScene() {
    const { W, H, dpr } = t;
    const R = seeded(2412);
    const c = canvasOf(W * dpr, H * dpr), x = c.getContext('2d');
    x.drawImage(makePaper(c.width, c.height, 5), 0, 0);
    const s = canvasOf(c.width, c.height), sx = s.getContext('2d');
    const layer = (paint, mode = 'multiply', a = 1) => {
      sx.setTransform(1, 0, 0, 1, 0, 0);
      sx.clearRect(0, 0, s.width, s.height);
      sx.setTransform(dpr, 0, 0, dpr, 0, 0);
      paint(sx);
      x.globalCompositeOperation = mode;
      x.globalAlpha = a;
      x.drawImage(s, 0, 0);
      x.globalAlpha = 1;
      x.globalCompositeOperation = 'source-over';
    };
    const st = Math.max(14, W / 14);
    const hz = H * 0.37;                               // the far bank's foot, the horizon

    // Sky: deep lilac above, through pink, to a warm peach low down.
    layer((g) => {
      const gr = g.createLinearGradient(0, 0, 0, hz);
      gr.addColorStop(0, '#7466b4');
      gr.addColorStop(0.55, '#c595c6');
      gr.addColorStop(1, '#f2bd96');
      wash(g, slab(3, 3, W - 3, hz + 6, st, 0.35), { fill: gr, layers: 22, alpha: 0.1, amt: 0.6 }, R);
      for (let i = 0; i < 3; i++) {
        const cx = W * (0.15 + R() * 0.7), cy = hz * (0.2 + R() * 0.45), rx = W * (0.14 + R() * 0.12);
        wash(g, deform(ring(cx, cy, rx, rx * 0.14, 12, R, 0.7), 2, R), { fill: '#8c78bd', layers: 22, alpha: 0.03, amt: 1.4 }, R);
      }
    });
    // A pale moon: paper left bare, then a breath of butter.
    const mx = W * 0.78, my = hz * 0.32, mr = Math.max(5, W * 0.03);
    layer((g) => {
      g.globalCompositeOperation = 'source-over';
      const gr = g.createRadialGradient(mx, my, mr * 0.6, mx, my, mr * 3.2);
      gr.addColorStop(0, 'rgba(255, 248, 230, 0.5)');
      gr.addColorStop(1, 'rgba(255, 248, 230, 0)');
      g.fillStyle = gr;
      g.fillRect(mx - mr * 4, my - mr * 4, mr * 8, mr * 8);
      wash(g, deform(ring(mx, my, mr, mr, 9, R, 0.3), 2, R), { fill: '#fffaf0', layers: 10, alpha: 0.2 }, R);
    }, 'source-over');

    // Far bank: a dark band of trees, higher at the sides.
    const bank = [];
    const n = 26;
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const side = Math.pow(Math.abs(u - 0.5) * 2, 1.6);
      const top = hz - H * (0.035 + 0.15 * side + R() * 0.05 * (0.4 + side));
      bank.push({ x: -6 + (W + 12) * u, y: top, v: 0.55 });
    }
    const bankPoly = [...bank, { x: W + 6, y: hz + H * 0.035, v: 0.2 }, { x: -6, y: hz + H * 0.035, v: 0.2 }];
    layer((g) => {
      wash(g, bankPoly, { fill: '#4a4680', edge: '#2e2a5c', layers: 24, alpha: 0.075, edgeAlpha: 0.05, amt: 0.8 }, R);
    });

    // Water: the sky's colours reflected, deepening to teal in front.
    layer((g) => {
      const gr = g.createLinearGradient(0, hz, 0, H);
      gr.addColorStop(0, '#c7a2c6');
      gr.addColorStop(0.35, '#8a8cc6');
      gr.addColorStop(1, '#386a82');
      wash(g, slab(3, hz + H * 0.012, W - 3, H - 3, st, 0.3), { fill: gr, layers: 22, alpha: 0.1, amt: 0.6 }, R);
      // wet-in-wet blotches of teal and lilac
      for (let i = 0; i < 6; i++) {
        const cx = W * R(), cy = hz + (H - hz) * (0.3 + R() * 0.7), rx = W * (0.12 + R() * 0.16);
        wash(g, deform(ring(cx, cy, rx, rx * 0.3, 10, R, 0.6), 2, R), { fill: R() < 0.5 ? '#3f7d8c' : '#6c62a8', layers: 12, alpha: 0.035 }, R);
      }
    });
    // The bank's reflection, broken into horizontal strokes.
    layer((g) => {
      for (let i = 0; i < 14; i++) {
        const y = hz + H * 0.02 + i * H * 0.012 + R() * 2;
        const x0 = -5 + R() * W * 0.1, x1 = W + 5 - R() * W * 0.1;
        const depth = H * (0.09 + 0.08 * (i % 3 === 0 ? 1 : 0)) * (1 - i / 16);
        const p = slab(x0, y, x1, y + Math.max(1.5, depth * 0.25), st, 0.25);
        wash(g, p, { fill: '#4c4a84', layers: 3, alpha: 0.12 * (1 - i / 16), amt: 0.8 }, R);
      }
    });
    // Shimmer: dry-brush streaks of bare paper, thickest under the moon.
    layer((g) => {
      g.strokeStyle = '#fff6e8';
      g.lineCap = 'round';
      for (let i = 0; i < 26; i++) {
        const y = hz + H * 0.07 + Math.pow(R(), 1.3) * (H - hz) * 0.6;
        const nearMoon = i < 12;
        const cx = nearMoon ? mx + gauss(R) * W * 0.035 : W * R();
        const len = W * (nearMoon ? 0.03 + R() * 0.07 : 0.02 + R() * 0.08);
        let px = cx - len / 2;
        while (px < cx + len / 2) {
          const dl = 2 + R() * 8, yy = y + gauss(R) * 0.5;
          g.globalAlpha = 0.18 + R() * 0.4;
          g.lineWidth = 0.6 + R() * 0.8;
          g.beginPath();
          g.moveTo(px, yy);
          g.quadraticCurveTo(px + dl / 2, yy + gauss(R) * 0.6, px + dl, yy + gauss(R) * 0.4);
          g.stroke();
          px += dl + 1 + R() * 5;
        }
      }
      g.globalAlpha = 1;
    }, 'source-over');

    // Lily pads, foreshortened, each with its notch; one in flower.
    const pads = [[0.32, 0.72, 0.07], [0.44, 0.84, 0.09], [0.6, 0.66, 0.05], [0.24, 0.9, 0.06], [0.7, 0.88, 0.075]];
    layer((g) => {
      for (const [u, v, w] of pads) {
        const cx = W * u, cy = H * v, rx = W * w, ry = rx * 0.36;
        const a0 = R() * Math.PI * 2, notch = 0.35;
        const pts = [{ x: cx, y: cy, v: 0.1 }];
        for (let i = 0; i <= 14; i++) {
          const a = a0 + notch + (i / 14) * (Math.PI * 2 - notch * 2);
          pts.push({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry, v: 0.35 });
        }
        wash(g, pts, { fill: '#5d9c86', edge: '#2d6656', layers: 18, alpha: 0.075, edgeAlpha: 0.09, amt: 0.7, depth: 2 }, R);
      }
    });
    layer((g) => {
      const [u, v, w] = pads[1];
      const cx = W * u + W * w * 0.2, cy = H * v - W * w * 0.12, pr = W * w * 0.4;
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i - 2) * 0.55;
        wash(g, deform(ring(cx + Math.cos(a) * pr * 0.6, cy + Math.sin(a) * pr * 0.45, pr * 0.42, pr * 0.22, 7, R, 0.4), 1, R),
          { fill: '#f29abb', edge: '#c9557f', layers: 8, alpha: 0.12, edgeAlpha: 0.1, edgeWidth: 0.7, depth: 2 }, R);
      }
      wash(g, ring(cx, cy - pr * 0.1, pr * 0.2, pr * 0.15, 6, R, 0.3), { fill: '#f5d35e', layers: 6, alpha: 0.2, depth: 1 }, R);
    }, 'source-over', 0.9);

    // Reeds at both sides: tapered strokes leaning out of the water, and a few bulrushes.
    layer((g) => {
      const clump = (x0, x1, lean, count) => {
        for (let i = 0; i < count; i++) {
          const bx = x0 + (x1 - x0) * R(), hgt = H * (0.35 + R() * 0.45);
          const tipx = bx + lean * W * (0.02 + R() * 0.08), tipy = H - hgt;
          const cxp = bx + lean * W * 0.01, cyp = H - hgt * 0.5;
          const wid = Math.max(1.2, W * (0.006 + R() * 0.006));
          const left = [], right = [];
          for (let j = 0; j <= 12; j++) {
            const u = j / 12, iu = 1 - u;
            const px = iu * iu * bx + 2 * iu * u * cxp + u * u * tipx;
            const py = iu * iu * (H + 4) + 2 * iu * u * cyp + u * u * tipy;
            const ww = wid * (1 - u * 0.9);
            left.push({ x: px - ww, y: py, v: 0.05 });
            right.unshift({ x: px + ww, y: py, v: 0.05 });
          }
          const col = ['#2c3552', '#34505a', '#3f5f62', '#4a4470'][Math.floor(R() * 4)];
          wash(g, [...left, ...right], { fill: col, layers: 4, alpha: 0.16 + R() * 0.12, depth: 1, amt: 0.5 }, R);
          if (R() < 0.35) {
            const hx = iuPoint(bx, cxp, tipx, 0.78), hy = iuPoint(H + 4, cyp, tipy, 0.78);
            wash(g, deform(ring(hx, hy, wid * 1.6, wid * 5, 8, R, 0.3), 1, R), { fill: '#4b3442', layers: 6, alpha: 0.25, depth: 1 }, R);
          }
        }
      };
      clump(-4, W * 0.13, 1, Math.round(9 + W / 60));
      clump(W * 0.88, W + 4, -1, Math.round(7 + W / 70));
    });
    // Granulation over the whole wash, then nothing else changes until the next resize.
    x.globalCompositeOperation = 'multiply';
    const p = x.createPattern(getGrainTile(), 'repeat');
    x.globalAlpha = 0.14;
    x.fillStyle = p;
    x.fillRect(0, 0, c.width, c.height);
    x.globalAlpha = 1;
    x.globalCompositeOperation = 'source-over';
    return c;
  }
  const iuPoint = (a, b, c, u) => (1 - u) * (1 - u) * a + 2 * (1 - u) * u * b + u * u * c;

  // A firefly: a warm halo and a small loose dab of light, drawn once.
  function paintGlow() {
    const { dpr } = t;
    const r = Math.max(10, 18 * Math.sqrt(k()));
    const out = [];
    for (const [halo, core] of [['255, 204, 96', '#fff0b0'], ['255, 168, 110', '#ffe2c4']]) {
      const c = canvasOf(r * 2 * dpr, r * 2 * dpr), x = c.getContext('2d');
      x.setTransform(dpr, 0, 0, dpr, r * dpr, r * dpr);
      const g = x.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, `rgba(${halo}, 0.6)`);
      g.addColorStop(0.15, `rgba(${halo}, 0.32)`);
      g.addColorStop(0.45, `rgba(${halo}, 0.1)`);
      g.addColorStop(1, `rgba(${halo}, 0)`);
      x.fillStyle = g;
      x.fillRect(-r, -r, r * 2, r * 2);
      const R = seeded(r * 13 | 0);
      wash(x, deform(ring(0, 0, r * 0.14, r * 0.11, 7, R, 0.6), 1, R), { fill: core, layers: 6, alpha: 0.28, depth: 2 }, R);
      out.push({ c, r });
    }
    return out;
  }

  function spawn() {
    const want = Math.round(Math.max(12, Math.min(28, (t.W * t.H) / 3000)));
    while (flies.length < want) {
      flies.push({ x: t.W * (0.1 + Math.random() * 0.8), y: t.H * (0.2 + Math.random() * 0.7), vx: 0, vy: 0, phase: Math.random() * 6.3, rate: 1.4 + Math.random() * 1.4, tone: Math.random() < 0.7 ? 0 : 1 });
    }
    flies.length = want;
  }

  function point(x, y) {
    clearTimeout(leaveTimer);
    mouse.x = x; mouse.y = y; mouse.active = true;
    if (!motion) t.wake();
  }
  function leave(soon) {
    clearTimeout(leaveTimer);
    if (soon) mouse.active = false;
    else leaveTimer = setTimeout(() => { mouse.active = false; }, 1600);
  }
  // A tap scares them off in a ring, and a rising fish's rings spread from the spot.
  function tap(x, y) {
    point(x, y);
    const R = 150 * k();
    for (const f of flies) {
      const dx = f.x - x, dy = f.y - y, d = Math.hypot(dx, dy) || 1;
      if (d > R) continue;
      const push = (1 - d / R) * 260 * k() + 40 * k();
      f.vx += (dx / d) * push + (Math.random() - 0.5) * 40 * k();
      f.vy += (dy / d) * push + (Math.random() - 0.5) * 40 * k();
    }
    scatterUntil = t.time + 0.9;
    ripples.push({ x, y, r: 2, a: 0.55 }, { x, y, r: -8, a: 0.45 });
    t.wake();
  }

  const { t } = makeToy(el, 'pond', 'A pond at dusk with fireflies: they follow the pointer and scatter when you tap', {
    resize(oldW, oldH) {
      if (oldW && oldH) for (const f of flies) { f.x *= t.W / oldW; f.y *= t.H / oldH; }
      // The scene takes ~100ms to paint, so while a window is being dragged the old one
      // is stretched to fit and the new one is painted once the size settles.
      clearTimeout(repaint);
      if (bg) repaint = setTimeout(() => { bg = paintScene(); t.kick(true); }, 220);
      else bg = paintScene();
      glow = paintGlow();
      spawn();
    },
    step(dt) {
      const kk = k();
      rippleTimer -= dt;
      if (rippleTimer <= 0 && motion) {
        rippleTimer = 1.6 + Math.random() * 1.8;
        ripples.push({ x: t.W * (0.15 + Math.random() * 0.7), y: t.H * (0.45 + Math.random() * 0.5), r: 1, a: 0.4 });
      }
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.r += 22 * kk * dt;
        if (rp.r > 0) rp.a -= 0.16 * dt;
        if (rp.a <= 0) ripples.splice(i, 1);
      }
      const scattering = t.time < scatterUntil;
      const cap = (scattering ? 170 : 70) * kk;
      const reach = Math.max(t.W, t.H) * 0.7;
      for (const f of flies) {
        f.phase += dt * f.rate;
        let ax = (Math.random() - 0.5) * 260 * kk;
        let ay = (Math.random() - 0.5) * 260 * kk;
        if (mouse.active && !scattering) {
          const dx = mouse.x - f.x, dy = mouse.y - f.y, d = Math.hypot(dx, dy) || 1;
          // drawn in from anywhere, but each keeps its own distance, so they hang in a loose cloud
          const keep = (14 + 22 * ((f.phase * 0.05 + f.rate) % 1)) * kk;
          if (d > keep) {
            const pull = (0.25 + 0.75 * Math.max(0, 1 - d / reach)) * 380 * kk;
            ax += (dx / d) * pull; ay += (dy / d) * pull;
          } else {
            ax -= (dx / d) * 520 * kk; ay -= (dy / d) * 520 * kk;
          }
        }
        ax += (t.W / 2 - f.x) * 0.1;
        ay += (t.H * 0.55 - f.y) * 0.1;
        const damp = Math.pow(scattering ? 0.8 : 0.55, dt);
        f.vx = (f.vx + ax * dt) * damp;
        f.vy = (f.vy + ay * dt) * damp;
        const sp = Math.hypot(f.vx, f.vy);
        if (sp > cap) { f.vx *= cap / sp; f.vy *= cap / sp; }
        f.x += f.vx * dt; f.y += f.vy * dt;
        const m = 6;
        if (f.x < m) { f.x = m; f.vx = Math.abs(f.vx) * 0.6; }
        if (f.x > t.W - m) { f.x = t.W - m; f.vx = -Math.abs(f.vx) * 0.6; }
        if (f.y < m) { f.y = m; f.vy = Math.abs(f.vy) * 0.6; }
        if (f.y > t.H - m) { f.y = t.H - m; f.vy = -Math.abs(f.vy) * 0.6; }
      }
    },
    draw() {
      const { ctx, dpr, W, H } = t;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.drawImage(bg, 0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // Rings on the water: pale, flattened, a little broken.
      ctx.lineWidth = 0.9;
      for (const rp of ripples) {
        if (rp.r <= 0) continue;
        ctx.strokeStyle = `rgba(255, 246, 232, ${rp.a})`;
        ctx.beginPath();
        ctx.ellipse(rp.x, rp.y, rp.r, rp.r * 0.32, 0, 0.15, Math.PI * 2 - 0.3);
        ctx.stroke();
      }
      ctx.globalCompositeOperation = 'lighter';
      if (mouse.active) {
        const g = glow[1], s = 2.6;
        ctx.globalAlpha = 0.35;
        ctx.drawImage(g.c, mouse.x - g.r * s, mouse.y - g.r * s, g.r * 2 * s, g.r * 2 * s);
      }
      // Light adds up: where they crowd, each one dims so a swarm stays warm, not white.
      const near = (glow[0].r * 0.8) ** 2;
      for (const f of flies) {
        let n = 0;
        for (const o of flies) { const dx = o.x - f.x, dy = o.y - f.y; if (dx * dx + dy * dy < near) n++; }
        f.crowd = 1 / Math.sqrt(n);
      }
      for (const f of flies) {
        const pulse = 0.5 + 0.5 * Math.sin(f.phase);
        const g = glow[f.tone], s = 0.7 + 0.5 * pulse;
        ctx.globalAlpha = (0.3 + 0.7 * pulse) * Math.max(0.3, f.crowd);
        ctx.drawImage(g.c, f.x - g.r * s, f.y - g.r * s, g.r * 2 * s, g.r * 2 * s);
        // its smear of light on the water below
        if (f.y > H * 0.4 && f.y < H - 10) {
          ctx.globalAlpha = 0.12 * pulse;
          ctx.drawImage(g.c, f.x - g.r * 0.5, f.y + 4, g.r, g.r * 1.6);
        }
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    },
  });

  const cv = t.canvas;
  cv.addEventListener('pointermove', (e) => { const p = t.local(e); point(p.x, p.y); });
  cv.addEventListener('pointerdown', (e) => { const p = t.local(e); tap(p.x, p.y); });
  cv.addEventListener('pointerleave', (e) => leave(e.pointerType === 'mouse'));
  cv.addEventListener('pointercancel', () => leave(false));

  window.__toys.pond = {
    get count() { return flies.length; },
    get size() { return { w: t.W, h: t.H, dpr: t.dpr }; },
    flies,
    point, tap,
    leave: () => leave(true),
    // How tightly they have gathered on (x, y): the mean distance, in CSS pixels.
    spread: (x, y) => flies.reduce((s, f) => s + Math.hypot(f.x - x, f.y - y), 0) / flies.length,
    bench: t.bench,
    get resizeMs() { return t.resizeMs; },
    canvas: cv,
  };
}

// ---------- shared with wall/toys-more.js, the other toys ----------
export { makeToy, seeded, gauss, canvasOf, getPaperTile, paperFill, PIGMENTS };
export const moving = () => motion;
