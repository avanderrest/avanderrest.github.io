/* The front page's other three toys, in the same cut paper as the garden (wall/toys.js),
   on the same runner: each pauses off screen, measures its box, and under
   prefers-reduced-motion keeps a still picture that only moves for a moment after a touch.

       mountDandelions(el)  three dandelion clocks in an evening field: sweep across one to
                            blow its seeds off, tap to puff; the seeds drift on the breeze,
                            and a bare clock grows its seeds back
       mountBubbles(el)     a lawn by a picket fence: drag to blow soap bubbles (slow for big
                            ones, quick for a stream of small ones), tap one to pop it
       mountSnow(el)        a paper village on a snowy night: tap a house to light its
                            windows (its chimney smokes), sweep to blow the snow about, tap
                            the sky for a shooting star

   Each is tuned on the 236x147 desktop card and scales by the box's height.
   window.__toys = { dandelions, bubbles, snow } holds a handle on each for tests. */
import { makeToy, seeded, canvasOf, getPaperTile, paperFill, PIGMENTS, moving } from './toys.js';

// ---------- constants ----------
const TAU = Math.PI * 2;
const BASE_H = 147;                          // the desktop card's height, which the numbers were tuned on
const INK = 'rgba(58, 46, 79, ';

window.__toys = window.__toys || {};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (k) => 1 - Math.pow(1 - k, 3);

// The paper's tooth over a finished scene.
function tooth(x, W, H, a = 0.55) {
  x.globalCompositeOperation = 'multiply';
  x.globalAlpha = a;
  x.fillStyle = x.createPattern(getPaperTile(), 'repeat');
  x.fillRect(0, 0, W, H);
  x.globalAlpha = 1;
  x.globalCompositeOperation = 'source-over';
}

// A rolling paper hill: its top edge at x, and the shape to fill.
function hillPath(W, H, y) {
  const p = new Path2D();
  p.moveTo(-2, H + 2);
  for (let px = -2; px <= W + 2; px += 3) p.lineTo(px, y(px));
  p.lineTo(W + 2, H + 2);
  p.closePath();
  return p;
}

// Pointer speed, smoothed, so a sweep across a toy reads as wind.
function tracker() {
  const p = { x: 0, y: 0, vx: 0, vy: 0, on: false, at: 0 };
  p.move = (x, y) => {
    const now = performance.now();
    if (p.on && p.at) {
      const dt = Math.max(8, now - p.at) / 1000;
      p.vx = p.vx * 0.5 + ((x - p.x) / dt) * 0.5;
      p.vy = p.vy * 0.5 + ((y - p.y) / dt) * 0.5;
    }
    p.x = x; p.y = y; p.on = true; p.at = now;
  };
  p.off = () => { p.on = false; p.vx = 0; p.vy = 0; p.at = 0; };
  p.decay = (dt) => { const d = Math.pow(0.02, dt); p.vx *= d; p.vy *= d; };
  return p;
}

// ---------- Dandelion clocks ----------
const SEEDS = 64;                             // seeds on a clock
const DRIFT_MAX = 260;

// One seed in flight: a white tuft on a fine stalk, with the brown seed at its foot.
function paintSeed(dpr) {
  const s = 14, c = canvasOf(s * 2 * dpr, s * 2 * dpr), x = c.getContext('2d');
  x.setTransform(dpr, 0, 0, dpr, s * dpr, s * dpr);
  x.lineCap = 'round';
  x.strokeStyle = 'rgba(120, 104, 92, 0.75)';
  x.lineWidth = 0.6;
  x.beginPath(); x.moveTo(0, -4); x.lineTo(0, 7); x.stroke();
  x.fillStyle = '#8a6a4f';
  x.beginPath(); x.ellipse(0, 8.5, 0.9, 2, 0, 0, TAU); x.fill();
  x.strokeStyle = 'rgba(255, 253, 246, 0.95)';
  x.lineWidth = 0.55;
  for (let i = 0; i < 11; i++) {
    const a = -Math.PI / 2 + (i - 5) * 0.26;
    x.beginPath(); x.moveTo(0, -4); x.lineTo(Math.cos(a) * 7, -4 + Math.sin(a) * 6); x.stroke();
  }
  return { c, s };
}

// A tuft as it sits on the clock: a little starburst, white with a grey edge.
function paintTuft(dpr) {
  const s = 6, c = canvasOf(s * 2 * dpr, s * 2 * dpr), x = c.getContext('2d');
  x.setTransform(dpr, 0, 0, dpr, s * dpr, s * dpr);
  x.lineCap = 'round';
  for (const [col, w] of [['rgba(150, 140, 160, 0.35)', 1.1], ['rgba(255, 253, 246, 0.95)', 0.6]]) {
    x.strokeStyle = col; x.lineWidth = w;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU;
      x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(a) * 5, Math.sin(a) * 5); x.stroke();
    }
  }
  return { c, s };
}

function paintField(W, H, dpr) {
  const R = seeded(31);
  const c = canvasOf(W * dpr, H * dpr), x = c.getContext('2d');
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  const sky = x.createLinearGradient(0, 0, 0, H * 0.7);
  sky.addColorStop(0, '#f3c6cf');
  sky.addColorStop(1, '#fff0d4');
  x.fillStyle = sky;
  x.fillRect(0, 0, W, H);
  // a big low sun, half behind the far hill
  const sun = new Path2D();
  sun.arc(W * 0.3, H * 0.56, H * 0.2, 0, TAU);
  paperFill(x, sun, '#ffd79a', { blur: 6, dy: 1, alpha: 0.14 });
  const hill = (base, amp, f, ph) => (px) => H * (base + amp * Math.sin(px / W * f + ph) + amp * 0.4 * Math.sin(px / W * f * 2.6 + ph));
  for (const [y, fill] of [
    [hill(0.58, 0.04, 4, R() * 6), '#e6c7a6'],
    [hill(0.68, 0.04, 6, R() * 6), '#c9d99c'],
    [hill(0.8, 0.03, 5, R() * 6), '#a7cd92'],
  ]) paperFill(x, hillPath(W, H, y), fill, { blur: 8, dy: -2, alpha: 0.2 });
  // grass blades along the front
  x.fillStyle = '#8dbd7d';
  for (let i = 0; i < 26; i++) {
    const gx = R() * W, gy = H * (0.86 + R() * 0.16), s = H * (0.04 + R() * 0.04);
    x.beginPath();
    x.moveTo(gx - s * 0.12, gy);
    x.quadraticCurveTo(gx, gy - s * 0.5, gx + (R() - 0.5) * s * 0.8, gy - s);
    x.quadraticCurveTo(gx + s * 0.05, gy - s * 0.4, gx + s * 0.12, gy);
    x.fill();
  }
  tooth(x, W, H);
  return c;
}

export function mountDandelions(el) {
  if (!el) return;
  const clocks = [];
  const drift = [];
  const ptr = tracker();
  let bg = null, seedArt = null, tuftArt = null;
  const k = () => t.H / BASE_H;

  // Seeds spread evenly over a sphere (a Fibonacci lattice), seen from the front.
  const LATTICE = Array.from({ length: SEEDS }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / SEEDS, r = Math.sqrt(1 - y * y), a = i * 2.39996;
    return { x: Math.cos(a) * r, y, z: Math.sin(a) * r };
  }).sort((a, b) => a.z - b.z);

  function makeClocks() {
    clocks.length = 0;
    for (const [u, top, rk, ph] of [[0.2, 0.36, 0.9, 0], [0.52, 0.22, 1.1, 2], [0.82, 0.42, 0.85, 4]]) {
      clocks.push({ u, top, rk, ph, seeds: LATTICE.map(() => ({ on: 1, gone: 0 })) });
    }
  }

  // Where a clock's head is now: the stem sways, more when the wind is up.
  function headOf(c) {
    const r = t.H * 0.13 * c.rk;
    const sway = (moving() ? Math.sin(t.time * 0.9 + c.ph) * 0.03 : 0) + clamp(ptr.vx / 4000, -0.06, 0.06);
    const baseX = t.W * c.u, len = t.H * (1.02 - c.top);
    return { x: baseX + Math.sin(sway) * len, y: t.H + 2 - Math.cos(sway) * len, r, baseX, sway };
  }

  // Let n seeds go from a clock, flying with (vx, vy), nearest `from` first.
  function release(c, n, vx, vy, from) {
    const h = headOf(c), kk = k();
    const ready = c.seeds.map((s, i) => [s, i]).filter(([s]) => s.on >= 1);
    // the ones nearest the wind go first
    const far = (i) => Math.hypot(h.x + LATTICE[i].x * h.r - from.x, h.y - LATTICE[i].y * h.r - from.y);
    if (from) ready.sort(([, a], [, b]) => far(a) - far(b));
    let freed = 0;
    for (const [s, i] of ready.slice(0, n)) {
      const L = LATTICE[i];
      s.on = 0; s.gone = 0;
      freed++;
      if (drift.length >= DRIFT_MAX) drift.shift();
      drift.push({
        x: h.x + L.x * h.r, y: h.y - L.y * h.r,
        vx: vx * (0.5 + Math.random() * 0.5) + L.x * 30 * kk, vy: vy * (0.5 + Math.random() * 0.5) - L.y * 30 * kk - 10 * kk,
        a: Math.atan2(L.x, L.y) * 0.4, spin: (Math.random() - 0.5) * 2, ph: Math.random() * TAU, life: 0,
      });
    }
    if (freed) t.wake();
    return freed;
  }

  function puff(x, y) {
    const kk = k();
    for (const c of clocks) {
      const h = headOf(c), dx = h.x - x, dy = h.y - y, d = Math.hypot(dx, dy) || 1;
      if (d > h.r * 2.6) continue;
      const n = Math.round(SEEDS * (0.25 + 0.35 * (1 - d / (h.r * 2.6))));
      release(c, n, (dx / d) * 90 * kk, (dy / d) * 60 * kk - 20 * kk, { x, y });
    }
    for (const s of drift) {
      const dx = s.x - x, dy = s.y - y, d = Math.hypot(dx, dy) || 1;
      if (d < t.H * 0.4) { s.vx += (dx / d) * 80 * kk; s.vy += (dy / d) * 80 * kk; }
    }
    t.wake();
  }

  const { t } = makeToy(el, 'dandelions', 'Dandelion clocks: sweep across one to blow its seeds away, or tap to puff', {
    resize(oldW, oldH) {
      bg = paintField(t.W, t.H, t.dpr);
      seedArt = paintSeed(t.dpr);
      tuftArt = paintTuft(t.dpr);
      if (!clocks.length) makeClocks();
      if (oldW && oldH) for (const s of drift) { s.x *= t.W / oldW; s.y *= t.H / oldH; }
    },
    step(dt) {
      const kk = k();
      ptr.decay(dt);
      // sweeping over a clock strips it, faster the harder you sweep
      const speed = Math.hypot(ptr.vx, ptr.vy);
      if (ptr.on && speed > 90 * kk) {
        for (const c of clocks) {
          const h = headOf(c);
          if (Math.hypot(h.x - ptr.x, h.y - ptr.y) > h.r * 1.5) continue;
          c.carry = (c.carry || 0) + speed * dt * 0.12 / kk;
          const n = Math.floor(c.carry);
          if (n) { c.carry -= n; release(c, n, ptr.vx * 0.35, ptr.vy * 0.35, ptr); }
        }
      }
      // a bare clock grows back after a moment; a half-blown one more slowly
      for (const c of clocks) {
        const left = c.seeds.filter((s) => s.on > 0).length;
        for (const [i, s] of c.seeds.entries()) {
          if (s.on >= 1) continue;
          if (s.on > 0) { s.on = Math.min(1, s.on + dt / 0.8); continue; }
          s.gone += dt;
          if (s.gone > (left ? 9 : 2.5) + (i / SEEDS) * 1.8) s.on = 0.001;
        }
      }
      // seeds in flight: the breeze, the pointer's wind, a slow fall, a sway
      const breeze = (10 + Math.sin(t.time * 0.35) * 8) * kk;
      for (let i = drift.length - 1; i >= 0; i--) {
        const s = drift[i];
        s.life += dt;
        let ax = (breeze - s.vx) * 0.6, ay = (6 * kk - s.vy) * 0.8 + Math.sin(t.time * 2 + s.ph) * 14 * kk;
        if (ptr.on) {
          const dx = s.x - ptr.x, dy = s.y - ptr.y, d = Math.hypot(dx, dy);
          const reach = t.H * 0.35;
          if (d < reach) { const f = (1 - d / reach) * 2.5; ax += ptr.vx * f; ay += ptr.vy * f; }
        }
        s.vx += ax * dt; s.vy += ay * dt;
        s.x += s.vx * dt; s.y += s.vy * dt;
        s.a += (s.spin * 0.3 - s.a * 0.8 + s.vx * 0.002) * dt;
        const m = 20 * kk;
        if (s.x < -m || s.x > t.W + m || s.y < -m || s.y > t.H + m || s.life > 30) drift.splice(i, 1);
      }
    },
    draw() {
      const { ctx, dpr } = t, kk = k();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.drawImage(bg, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineCap = 'round';
      for (const c of clocks) {
        const h = headOf(c);
        // the stem
        ctx.strokeStyle = '#7da36a';
        ctx.lineWidth = Math.max(1, 1.6 * kk);
        ctx.beginPath();
        ctx.moveTo(h.baseX, t.H + 2);
        ctx.quadraticCurveTo(h.baseX + Math.sin(h.sway) * t.H * 0.2, (t.H + h.y) / 2, h.x, h.y);
        ctx.stroke();
        // a faint white haze where the clock is still full
        const full = c.seeds.reduce((n, s) => n + s.on, 0) / SEEDS;
        if (full > 0.05) {
          ctx.globalAlpha = 0.35 * full;
          ctx.fillStyle = '#fffdf6';
          ctx.beginPath(); ctx.arc(h.x, h.y, h.r * 0.92, 0, TAU); ctx.fill();
          ctx.globalAlpha = 1;
        }
        // each seed: a fine stalk from the middle and its tuft, the far ones paler
        const tw = tuftArt.s * kk * 0.75;
        for (const [i, s] of c.seeds.entries()) {
          if (s.on <= 0) continue;
          const L = LATTICE[i], g = ease(s.on);
          const px = h.x + L.x * h.r * g, py = h.y - L.y * h.r * g;
          ctx.globalAlpha = (0.45 + 0.55 * (L.z + 1) / 2) * g;
          ctx.strokeStyle = 'rgba(255, 253, 246, 0.8)';
          ctx.lineWidth = 0.5;
          ctx.beginPath(); ctx.moveTo(h.x, h.y); ctx.lineTo(px, py); ctx.stroke();
          ctx.drawImage(tuftArt.c, px - tw * g, py - tw * g, tw * 2 * g, tw * 2 * g);
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#b39a72';
        ctx.beginPath(); ctx.arc(h.x, h.y, Math.max(1.5, h.r * 0.12), 0, TAU); ctx.fill();
      }
      // seeds on the wind
      const sw = seedArt.s * kk * 0.7;
      for (const s of drift) {
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.a);
        ctx.globalAlpha = Math.min(1, s.life * 4);
        ctx.drawImage(seedArt.c, -sw, -sw, sw * 2, sw * 2);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    },
  });

  const cv = t.canvas;
  let down = null;
  cv.addEventListener('pointerdown', (e) => { const p = t.local(e); down = p; ptr.move(p.x, p.y); ptr.vx = ptr.vy = 0; });
  cv.addEventListener('pointermove', (e) => {
    const p = t.local(e);
    ptr.move(p.x, p.y);
    if (down && Math.hypot(p.x - down.x, p.y - down.y) > 6) down = null;
    t.wake();
  });
  cv.addEventListener('pointerup', (e) => {
    const p = t.local(e);
    if (down) puff(p.x, p.y);
    down = null;
    if (e.pointerType === 'touch') ptr.off();
  });
  cv.addEventListener('pointerleave', () => { ptr.off(); down = null; });
  cv.addEventListener('pointercancel', () => { ptr.off(); down = null; });

  window.__toys.dandelions = {
    get size() { return { w: t.W, h: t.H, dpr: t.dpr }; },
    // seeds still on the clocks, and seeds in the air
    get onClocks() { return clocks.reduce((n, c) => n + c.seeds.filter((s) => s.on >= 1).length, 0); },
    get flying() { return drift.length; },
    heads: () => clocks.map((c) => { const h = headOf(c); return { x: h.x, y: h.y, r: h.r }; }),
    puff,
    // a sweep from (x0, y0) to (x1, y1) over `ms`, as the pointer would make it
    sweep(x0, y0, x1, y1, ms = 200) {
      ptr.off();
      const n = 12;
      for (let i = 0; i <= n; i++) setTimeout(() => { ptr.move(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n); t.wake(); }, (ms * i) / n);
      setTimeout(() => ptr.off(), ms + 200);
    },
    bench: t.bench,
    get resizeMs() { return t.resizeMs; },
    canvas: cv,
  };
}

// ---------- Soap bubbles ----------
const BUBBLE_MAX = 36;
const SPRITE_R = 40;                          // the bubble is painted at this radius and scaled

// The film: nearly clear in the middle, a rainbow at the rim. Turned as it floats, so the
// colours slide round; the shine is a separate sprite that stays put, top left.
function paintFilm(dpr) {
  const r = SPRITE_R, n = (r + 3) * 2;
  const c = canvasOf(n * dpr, n * dpr), x = c.getContext('2d');
  x.setTransform(dpr, 0, 0, dpr, (r + 3) * dpr, (r + 3) * dpr);
  const body = x.createRadialGradient(0, 0, r * 0.55, 0, 0, r);
  body.addColorStop(0, 'rgba(255, 255, 255, 0.05)');
  body.addColorStop(0.85, 'rgba(255, 255, 255, 0.14)');
  body.addColorStop(1, 'rgba(255, 255, 255, 0.32)');
  x.fillStyle = body;
  x.beginPath(); x.arc(0, 0, r, 0, TAU); x.fill();
  const hues = ['#f29abb', '#a98fe6', '#86bdf0', '#86d6ad', '#f5d35e', '#f5a97c', '#f29abb'];
  let rim;
  if (x.createConicGradient) {
    rim = x.createConicGradient(0, 0, 0);
    hues.forEach((h, i) => rim.addColorStop(i / (hues.length - 1), h));
  } else {
    rim = x.createLinearGradient(-r, -r, r, r);
    hues.forEach((h, i) => rim.addColorStop(i / (hues.length - 1), h));
  }
  x.strokeStyle = rim;
  x.globalAlpha = 0.55;
  x.lineWidth = r * 0.1;
  x.beginPath(); x.arc(0, 0, r * 0.95, 0, TAU); x.stroke();
  x.globalAlpha = 0.25;
  x.lineWidth = r * 0.22;
  x.beginPath(); x.arc(0, 0, r * 0.82, 0, TAU); x.stroke();
  x.globalAlpha = 0.5;
  x.strokeStyle = INK + '0.35)';
  x.lineWidth = 0.8;
  x.beginPath(); x.arc(0, 0, r, 0, TAU); x.stroke();
  return { c, r: r + 3 };
}

function paintShine(dpr) {
  const r = SPRITE_R, n = (r + 3) * 2;
  const c = canvasOf(n * dpr, n * dpr), x = c.getContext('2d');
  x.setTransform(dpr, 0, 0, dpr, (r + 3) * dpr, (r + 3) * dpr);
  x.lineCap = 'round';
  x.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  x.lineWidth = r * 0.1;
  x.beginPath(); x.arc(0, 0, r * 0.72, Math.PI * 1.08, Math.PI * 1.42); x.stroke();
  x.fillStyle = 'rgba(255, 255, 255, 0.85)';
  x.beginPath(); x.arc(-r * 0.32, -r * 0.62, r * 0.07, 0, TAU); x.fill();
  x.fillStyle = 'rgba(255, 255, 255, 0.5)';
  x.beginPath(); x.arc(r * 0.5, r * 0.5, r * 0.09, 0, TAU); x.fill();
  return { c, r: r + 3 };
}

function paintLawn(W, H, dpr) {
  const R = seeded(19);
  const c = canvasOf(W * dpr, H * dpr), x = c.getContext('2d');
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  const sky = x.createLinearGradient(0, 0, 0, H * 0.6);
  sky.addColorStop(0, '#c9e2fb');
  sky.addColorStop(1, '#fdeef2');
  x.fillStyle = sky;
  x.fillRect(0, 0, W, H);
  // a cloud
  const cl = new Path2D(), X = W * 0.3, Y = H * 0.18, r = H * 0.06;
  for (const [dx, dy, kk] of [[-1.2, 0.3, 0.8], [-0.3, -0.2, 1.05], [0.7, 0.1, 0.85]]) {
    cl.moveTo(X + dx * r + kk * r, Y + dy * r);
    cl.arc(X + dx * r, Y + dy * r, kk * r, 0, TAU);
  }
  cl.rect(X - 1.2 * r, Y + 0.3 * r, 2.4 * r, 0.7 * r);
  paperFill(x, cl, '#fffdf8', { blur: 5, dy: 2, alpha: 0.14 });
  // round bushes behind the fence, lilac and mint
  const hedge = new Path2D();
  for (let i = 0; i < 9; i++) {
    const bx = (i / 8) * W + (R() - 0.5) * W * 0.06, br = H * (0.12 + R() * 0.07), by = H * 0.56;
    hedge.moveTo(bx + br, by); hedge.arc(bx, by, br, 0, TAU);
  }
  hedge.rect(-2, H * 0.56, W + 4, H);
  paperFill(x, hedge, '#a8dcc0', { blur: 7, dy: -1, alpha: 0.18 });
  // the picket fence
  const fence = new Path2D(), fy = H * 0.5, fw = Math.max(5, H * 0.05), gap = fw * 2.1;
  for (let px = -fw + R() * gap; px < W + fw; px += gap) {
    fence.moveTo(px, H);
    fence.lineTo(px, fy + fw * 0.6);
    fence.lineTo(px + fw / 2, fy);
    fence.lineTo(px + fw, fy + fw * 0.6);
    fence.lineTo(px + fw, H);
    fence.closePath();
  }
  fence.rect(-2, fy + H * 0.06, W + 4, H * 0.035);
  fence.rect(-2, fy + H * 0.17, W + 4, H * 0.035);
  paperFill(x, fence, '#fffaf2', { blur: 4, dy: 1, alpha: 0.22 });
  // the lawn, and daisies on it
  const lawn = hillPath(W, H, (px) => H * (0.74 + 0.025 * Math.sin(px / W * 5 + 1)));
  paperFill(x, lawn, '#b7dea0', { blur: 8, dy: -2, alpha: 0.2 });
  for (let i = 0; i < 12; i++) {
    const dx = R() * W, dy = H * (0.8 + R() * 0.17), dr = H * (0.012 + R() * 0.008);
    x.fillStyle = '#fffdf8';
    for (let j = 0; j < 6; j++) { x.beginPath(); x.arc(dx + Math.cos(j) * dr, dy + Math.sin(j) * dr * 0.7, dr * 0.7, 0, TAU); x.fill(); }
    x.fillStyle = '#f5d35e';
    x.beginPath(); x.arc(dx, dy, dr * 0.6, 0, TAU); x.fill();
  }
  tooth(x, W, H);
  return c;
}

export function mountBubbles(el) {
  if (!el) return;
  const bubbles = [];
  const bits = [];
  const ptr = tracker();
  let bg = null, film = null, shine = null, idle = 1, blown = 0, down = null, travel = 0;
  const k = () => t.H / BASE_H;

  function blow(x, y, r, vx, vy) {
    if (bubbles.length >= BUBBLE_MAX) pop(bubbles[0], true);
    const b = { x, y, r, vx, vy, spin: Math.random() * TAU, vs: (Math.random() - 0.5) * 0.8, wob: Math.random() * TAU, age: 0, life: 7 + Math.random() * 9, grow: 0 };
    bubbles.push(b);
    blown++;
    t.wake();
    return b;
  }

  function pop(b, quiet) {
    const i = bubbles.indexOf(b);
    if (i < 0) return;
    bubbles.splice(i, 1);
    if (quiet) return;
    const n = 8 + Math.round(b.r / 4);
    for (let j = 0; j < n; j++) {
      const a = (j / n) * TAU + Math.random() * 0.3, sp = (40 + Math.random() * 60) * k();
      bits.push({ x: b.x + Math.cos(a) * b.r, y: b.y + Math.sin(a) * b.r, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.45, hue: PIGMENTS[j % PIGMENTS.length][0] });
    }
    bits.push({ ring: true, x: b.x, y: b.y, r: b.r, life: 0.3 });
    t.wake();
  }

  const at = (x, y) => {
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i];
      if (Math.hypot(b.x - x, b.y - y) <= b.r * 1.15 + 4) return b;
    }
    return null;
  };

  // A tap on nothing: a little puff of small ones, up and away.
  function puff(x, y) {
    const kk = k();
    for (let i = 0; i < 4; i++) blow(x, y, (5 + Math.random() * 7) * kk, (Math.random() - 0.5) * 70 * kk, -(30 + Math.random() * 50) * kk);
  }

  const { t } = makeToy(el, 'bubbles', 'Soap bubbles on a lawn: drag to blow bubbles, tap one to pop it', {
    resize(oldW, oldH) {
      bg = paintLawn(t.W, t.H, t.dpr);
      film = paintFilm(t.dpr);
      shine = paintShine(t.dpr);
      if (oldW && oldH) for (const b of bubbles) { b.x *= t.W / oldW; b.y *= t.H / oldH; }
      if (!blown) {
        const kk = k();
        for (const [u, v, r] of [[0.18, 0.35, 14], [0.33, 0.6, 9], [0.62, 0.28, 18], [0.78, 0.55, 11], [0.48, 0.45, 6], [0.88, 0.22, 7]]) {
          const b = blow(t.W * u, t.H * v, r * kk, 0, 0);
          b.grow = 1; b.age = Math.random() * 3;
        }
      }
    },
    step(dt) {
      const kk = k();
      ptr.decay(dt);
      // someone off the card blows a few now and then
      idle -= dt;
      if (idle <= 0 && moving()) {
        idle = 2.5 + Math.random() * 3;
        if (bubbles.length < 10) {
          const x = t.W * (0.1 + Math.random() * 0.8);
          for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++) blow(x + (Math.random() - 0.5) * 20 * kk, t.H + 14 * kk, (6 + Math.random() * 12) * kk, (Math.random() - 0.5) * 30 * kk, -(25 + Math.random() * 25) * kk);
        }
      }
      for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i];
        b.age += dt;
        b.grow = Math.min(1, b.grow + dt / 0.35);
        b.spin += b.vs * dt;
        b.wob += dt * (3 + 30 / Math.max(4, b.r));
        // a little lift, the air's drag, a wandering breeze
        b.vy += (-5 * kk - b.vy * 0.5) * dt;
        b.vx += (Math.sin(t.time * 0.5 + b.spin) * 10 * kk - b.vx * 0.5) * dt;
        // the pointer's wind
        if (ptr.on) {
          const dx = b.x - ptr.x, dy = b.y - ptr.y, d = Math.hypot(dx, dy), reach = t.H * 0.3;
          if (d < reach && d > b.r) { const f = (1 - d / reach) * 1.5; b.vx += ptr.vx * f * dt; b.vy += ptr.vy * f * dt; }
        }
        b.x += b.vx * dt; b.y += b.vy * dt;
        if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * 0.5; }
        if (b.x > t.W - b.r) { b.x = t.W - b.r; b.vx = -Math.abs(b.vx) * 0.5; }
        if (b.y > t.H - b.r * 0.6 && b.vy > 0) b.vy *= -0.4;
        if (b.age > b.life || b.y < -b.r * 0.4) pop(b, b.y < -b.r * 0.4);
      }
      // bubbles nudge each other apart rather than overlap
      for (let i = 0; i < bubbles.length; i++) for (let j = i + 1; j < bubbles.length; j++) {
        const a = bubbles[i], b = bubbles[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, min = (a.r + b.r) * 0.95;
        if (d >= min) continue;
        const push = (min - d) * 0.5 / d, ma = b.r / (a.r + b.r), mb = 1 - ma;
        a.x -= dx * push * ma; a.y -= dy * push * ma;
        b.x += dx * push * mb; b.y += dy * push * mb;
      }
      for (let i = bits.length - 1; i >= 0; i--) {
        const p = bits[i];
        p.life -= dt;
        if (p.ring) p.r += 60 * kk * dt;
        else { p.vy += 120 * kk * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
        if (p.life <= 0) bits.splice(i, 1);
      }
    },
    draw() {
      const { ctx, dpr } = t;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.drawImage(bg, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      for (const b of bubbles) {
        const g = ease(b.grow), r = b.r * g, w = Math.sin(b.wob) * 0.04 * Math.min(1, 12 / Math.max(4, b.r) + 0.3);
        // fading out just before it would burst on its own
        ctx.globalAlpha = Math.min(1, (b.life - b.age) * 2 + 0.3);
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.scale(1 + w, 1 - w);
        ctx.save();
        ctx.rotate(b.spin);
        const s = r / SPRITE_R;
        ctx.drawImage(film.c, -film.r * s, -film.r * s, film.r * 2 * s, film.r * 2 * s);
        ctx.restore();
        ctx.drawImage(shine.c, -shine.r * s, -shine.r * s, shine.r * 2 * s, shine.r * 2 * s);
        ctx.restore();
      }
      for (const p of bits) {
        if (p.ring) {
          ctx.globalAlpha = p.life / 0.3 * 0.6;
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.stroke();
        } else {
          ctx.globalAlpha = p.life / 0.45;
          ctx.fillStyle = p.hue;
          ctx.beginPath(); ctx.arc(p.x, p.y, 1.3 * k(), 0, TAU); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    },
  });

  const cv = t.canvas;
  cv.addEventListener('pointerdown', (e) => {
    const p = t.local(e);
    ptr.move(p.x, p.y); ptr.vx = ptr.vy = 0;
    down = p; travel = 0;
  });
  cv.addEventListener('pointermove', (e) => {
    const p = t.local(e), lx = ptr.x, ly = ptr.y;
    ptr.move(p.x, p.y);
    t.wake();
    if (!down) return;
    // while dragging, a bubble every so far: slow drags make big ones, quick drags a stream of small
    travel += Math.hypot(p.x - lx, p.y - ly);
    const kk = k(), speed = Math.hypot(ptr.vx, ptr.vy);
    const r = clamp(26 * kk - speed * 0.02, 5 * kk, 26 * kk);
    if (travel > r * 1.4) {
      travel = 0;
      blow(p.x, p.y, r * (0.8 + Math.random() * 0.4), ptr.vx * 0.3, ptr.vy * 0.3 - 15 * kk);
    }
  });
  const up = (e) => {
    if (down && e && e.type === 'pointerup') {
      const p = t.local(e);
      if (Math.hypot(p.x - down.x, p.y - down.y) < 6) {
        const b = at(p.x, p.y);
        if (b) pop(b); else puff(p.x, p.y);
      }
    }
    down = null;
    if (!e || e.pointerType !== 'mouse') ptr.off();
  };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
  cv.addEventListener('pointerleave', () => { down = null; ptr.off(); });

  window.__toys.bubbles = {
    get size() { return { w: t.W, h: t.H, dpr: t.dpr }; },
    get count() { return bubbles.length; },
    bubbles,
    blow: (x, y, r = 14) => { blow(x, y, r * k(), 0, 0).grow = 1; return bubbles.length; },
    pop: (x, y) => { const b = at(x, y); if (b) pop(b); return !!b; },
    puff,
    bench: t.bench,
    get resizeMs() { return t.resizeMs; },
    canvas: cv,
  };
}

// ---------- First snow ----------
const WALLS = ['#f5c8a8', '#f2b6c8', '#cdbbef', '#b9e0c6', '#f6dc96', '#bcd5f2'];
const GLASS_DARK = '#4b4774';
const GLASS_LIT = '#ffd98a';

// The night scene, and where each house and its windows are.
function paintVillage(W, H, dpr) {
  const R = seeded(47);
  const c = canvasOf(W * dpr, H * dpr), x = c.getContext('2d');
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  const sky = x.createLinearGradient(0, 0, 0, H * 0.75);
  sky.addColorStop(0, '#3d3f7a');
  sky.addColorStop(0.6, '#7d69a8');
  sky.addColorStop(1, '#d6a3c0');
  x.fillStyle = sky;
  x.fillRect(0, 0, W, H);
  // stars, then a paper moon: a full circle with a bite cut out of it
  x.fillStyle = '#fff3d6';
  for (let i = 0; i < 30; i++) {
    x.globalAlpha = 0.4 + R() * 0.6;
    x.beginPath(); x.arc(R() * W, R() * H * 0.45, 0.4 + R() * 0.8, 0, TAU); x.fill();
  }
  x.globalAlpha = 1;
  const mx = W * 0.84, my = H * 0.17, mr = H * 0.08;
  const moon = new Path2D();
  moon.arc(mx, my, mr, 0, TAU);
  x.save(); x.shadowColor = 'rgba(255, 243, 214, 0.6)'; x.shadowBlur = 12; x.fillStyle = '#fff3d6'; x.fill(moon); x.restore();
  // the bite is the sky again (the same gradient, so it matches)
  x.fillStyle = sky;
  x.beginPath(); x.arc(mx + mr * 0.45, my - mr * 0.2, mr * 0.85, 0, TAU); x.fill();
  // the far snowy hill and its fir trees
  const far = (px) => H * (0.5 + 0.05 * Math.sin(px / W * 4 + 1) + 0.02 * Math.sin(px / W * 11));
  paperFill(x, hillPath(W, H, far), '#cfd0ec', { blur: 8, dy: -2, alpha: 0.25 });
  for (let i = 0; i < 9; i++) {
    const tx = R() * W, ty = far(tx) + H * 0.02, th = H * (0.1 + R() * 0.08), tw = th * 0.45;
    const fir = new Path2D();
    for (let j = 0; j < 3; j++) {
      const y0 = ty - th * (j * 0.3), w = tw * (1 - j * 0.25);
      fir.moveTo(tx - w, y0); fir.lineTo(tx, y0 - th * 0.45); fir.lineTo(tx + w, y0); fir.closePath();
    }
    paperFill(x, fir, '#5f7f93', { blur: 3, dy: 1, alpha: 0.2 });
    x.fillStyle = '#f4f2fb';
    x.beginPath(); x.moveTo(tx - tw * 0.25, ty - th * 0.75); x.lineTo(tx, ty - th * 1.05); x.lineTo(tx + tw * 0.25, ty - th * 0.75); x.closePath(); x.fill();
  }
  // the houses, shoulder to shoulder
  const houses = [];
  const ground = H * 0.8;
  let hx = W * 0.03;
  let n = 0;
  while (hx < W * 0.95) {
    const w = H * (0.2 + R() * 0.09), h = H * (0.17 + R() * 0.1), roof = w * (0.45 + R() * 0.15);
    if (hx + w > W * 0.99) break;
    const top = ground - h;
    const wall = WALLS[(n * 2 + (R() < 0.5 ? 0 : 1)) % WALLS.length];
    const body = new Path2D();
    body.rect(hx, top, w, h + H * 0.05);
    const chimX = hx + w * (R() < 0.5 ? 0.22 : 0.68), chimW = w * 0.12;
    const chim = new Path2D();
    chim.rect(chimX, top - roof * 0.85, chimW, roof * 0.6);
    paperFill(x, chim, '#9c7d9a', { blur: 3, dy: 1, alpha: 0.2 });
    paperFill(x, body, wall, { blur: 5, dy: 1, alpha: 0.3 });
    // the room in the dusk: walls darken toward the night
    x.fillStyle = 'rgba(61, 63, 122, 0.22)';
    x.fill(body);
    const roofP = new Path2D();
    roofP.moveTo(hx - w * 0.08, top + 1); roofP.lineTo(hx + w / 2, top - roof); roofP.lineTo(hx + w * 1.08, top + 1); roofP.closePath();
    paperFill(x, roofP, '#6f5f93', { blur: 4, dy: 1, alpha: 0.3 });
    // snow on the roof, a soft cap that drips over the eaves
    const cap = new Path2D(), ct = roof * 0.22;
    cap.moveTo(hx - w * 0.1, top + 2);
    cap.lineTo(hx + w / 2, top - roof - ct * 0.3);
    cap.lineTo(hx + w * 1.1, top + 2);
    for (let px = hx + w * 1.1; px > hx - w * 0.1; px -= w * 0.15) cap.quadraticCurveTo(px - w * 0.075, top + 2 + ct * (0.6 + R() * 0.7), px - w * 0.15, top + 2);
    cap.closePath();
    paperFill(x, cap, '#f7f6fd', { blur: 3, dy: 1, alpha: 0.2 });
    x.fillStyle = '#f7f6fd';
    x.fillRect(chimX - 1, top - roof * 0.85 - ct * 0.4, chimW + 2, ct * 0.5);
    // windows (two or three) and a door
    const panes = [];
    const ww = w * 0.2, wh = h * 0.26, cols = w > H * 0.25 ? 3 : 2;
    const door = { x: hx + w * (cols === 3 ? 0.42 : 0.6), w: w * 0.18, h: h * 0.42 };
    for (let j = 0; j < cols; j++) {
      const px = hx + w * (cols === 3 ? [0.12, 0.42, 0.7][j] : [0.14, 0.6][j]);
      if (cols === 3 && j === 1) continue;
      panes.push({ x: px, y: top + h * 0.2, w: ww, h: wh });
      if (h > H * 0.22) panes.push({ x: px, y: top + h * 0.56, w: ww, h: wh * 0.9 });
    }
    // the door replaces a low window that it would cover
    const kept = panes.filter((p) => !(p.y > top + h * 0.5 && p.x < door.x + door.w && p.x + p.w > door.x));
    x.fillStyle = '#7a5f7e';
    x.fillRect(door.x, ground - door.h + H * 0.02, door.w, door.h);
    houses.push({ x: hx, y: top - roof, w, h: h + roof, top, chim: { x: chimX + chimW / 2, y: top - roof * 0.9 }, panes: kept, lit: 0, on: false });
    hx += w + H * (0.02 + R() * 0.05);
    n++;
  }
  // the snow in front, over the houses' feet, with a blue shadow in its dips
  const bank = (px) => ground + H * (0.02 + 0.025 * Math.sin(px / W * 7 + 2) + 0.012 * Math.sin(px / W * 17));
  paperFill(x, hillPath(W, H, bank), '#f4f2fb', { blur: 8, dy: -2, alpha: 0.28 });
  const shade = x.createLinearGradient(0, ground, 0, H);
  shade.addColorStop(0, 'rgba(125, 105, 168, 0)');
  shade.addColorStop(1, 'rgba(125, 105, 168, 0.25)');
  x.fillStyle = shade;
  x.fill(hillPath(W, H, bank));
  tooth(x, W, H, 0.4);
  return { c, houses, ground };
}

// A soft warm glow, for a lit window and the light it throws on the snow.
function paintGlowDot(dpr) {
  const r = 24, c = canvasOf(r * 2 * dpr, r * 2 * dpr), x = c.getContext('2d');
  x.setTransform(dpr, 0, 0, dpr, r * dpr, r * dpr);
  const g = x.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, 'rgba(255, 210, 130, 0.55)');
  g.addColorStop(0.4, 'rgba(255, 190, 120, 0.18)');
  g.addColorStop(1, 'rgba(255, 180, 120, 0)');
  x.fillStyle = g;
  x.fillRect(-r, -r, r * 2, r * 2);
  return { c, r };
}

export function mountSnow(el) {
  if (!el) return;
  const flakes = [];
  const smoke = [];
  const stars = [];
  const ptr = tracker();
  let scene = null, glow = null, wind = 0, flicker = 6, down = null;
  const k = () => t.H / BASE_H;

  function spawn() {
    const want = Math.round(clamp((t.W * t.H) / 450, 50, 160));
    while (flakes.length < want) flakes.push({ x: Math.random() * t.W, y: Math.random() * t.H, z: 0.35 + Math.random() * 0.65, ph: Math.random() * TAU, vx: 0, vy: 0 });
    flakes.length = want;
  }

  function toggle(h, on = !h.on) {
    h.on = on;
    t.wake();
  }

  const houseAt = (x, y) => scene && scene.houses.find((h) => x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h + t.H * 0.04);

  function shoot(x, y) {
    const kk = k(), dir = x < t.W / 2 ? 1 : -1;
    stars.push({ x, y, vx: dir * 170 * kk, vy: 60 * kk, life: 0.9 });
    t.wake();
  }

  // A tap on the snow kicks a little up.
  function kick(x, y) {
    const kk = k();
    for (const f of flakes) {
      const dx = f.x - x, dy = f.y - y, d = Math.hypot(dx, dy) || 1;
      if (d < t.H * 0.3) { f.vx += (dx / d) * 70 * kk * (1 - d / (t.H * 0.3)); f.vy -= 90 * kk * (1 - d / (t.H * 0.3)); }
    }
    t.wake();
  }

  const { t } = makeToy(el, 'snow', 'A village on a snowy night: tap a house to light its windows, sweep to blow the snow', {
    resize(oldW, oldH) {
      const was = scene ? scene.houses.map((h) => h.on) : null;
      scene = paintVillage(t.W, t.H, t.dpr);
      glow = paintGlowDot(t.dpr);
      // the same houses come back at any size, so their lights carry over
      scene.houses.forEach((h, i) => {
        h.on = was ? !!was[i] : i % 3 === 1;
        h.lit = h.on ? 1 : 0;
      });
      if (oldW && oldH) for (const f of flakes) { f.x *= t.W / oldW; f.y *= t.H / oldH; }
      smoke.length = 0;
      spawn();
    },
    step(dt) {
      const kk = k();
      ptr.decay(dt);
      wind += (Math.sin(t.time * 0.2) * 6 * kk - wind) * dt * 0.5;
      // now and then someone goes to bed, or gets up
      flicker -= dt;
      if (flicker <= 0 && moving()) {
        flicker = 7 + Math.random() * 9;
        const hs = scene.houses;
        if (hs.length) toggle(hs[Math.floor(Math.random() * hs.length)]);
      }
      for (const h of scene.houses) {
        h.lit = clamp(h.lit + (h.on ? dt / 0.35 : -dt / 0.6), 0, 1);
        if (h.lit > 0.5 && Math.random() < dt * 3) smoke.push({ x: h.chim.x, y: h.chim.y, r: 2 * kk, life: 0, max: 2.2 + Math.random() });
      }
      for (let i = smoke.length - 1; i >= 0; i--) {
        const s = smoke[i];
        s.life += dt;
        s.x += (wind + 4 * kk + Math.sin(s.life * 2 + i) * 3 * kk) * dt;
        s.y -= 12 * kk * dt;
        s.r += 3 * kk * dt;
        if (s.life > s.max) smoke.splice(i, 1);
      }
      const reach = t.H * 0.35;
      for (const f of flakes) {
        const fall = (8 + 18 * f.z) * kk;
        let ax = (wind - f.vx) * 1.2, ay = (fall - f.vy) * 1.2;
        if (ptr.on) {
          const dx = f.x - ptr.x, dy = f.y - ptr.y, d = Math.hypot(dx, dy);
          if (d < reach) { const g = (1 - d / reach) * 3; ax += ptr.vx * g; ay += ptr.vy * g; }
        }
        f.vx += ax * dt; f.vy += ay * dt;
        f.x += (f.vx + Math.sin(t.time * 1.3 + f.ph) * 6 * kk * f.z) * dt;
        f.y += f.vy * dt;
        if (f.y > t.H + 3) { f.y = -3; f.x = Math.random() * t.W; f.vy = fall; }
        if (f.y < -6) f.y = t.H + 2;
        if (f.x < -4) f.x += t.W + 8;
        if (f.x > t.W + 4) f.x -= t.W + 8;
      }
      for (let i = stars.length - 1; i >= 0; i--) {
        const s = stars[i];
        s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt;
        if (s.life <= 0) stars.splice(i, 1);
      }
    },
    draw() {
      const { ctx, dpr } = t, kk = k();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(scene.c, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // shooting stars: a fading streak behind a bright head
      ctx.lineCap = 'round';
      for (const s of stars) {
        const a = Math.min(1, s.life / 0.5);
        const g = ctx.createLinearGradient(s.x, s.y, s.x - s.vx * 0.18, s.y - s.vy * 0.18);
        g.addColorStop(0, `rgba(255, 243, 214, ${a})`);
        g.addColorStop(1, 'rgba(255, 243, 214, 0)');
        ctx.strokeStyle = g;
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * 0.18, s.y - s.vy * 0.18); ctx.stroke();
      }
      // chimney smoke, soft lilac puffs
      for (const s of smoke) {
        ctx.globalAlpha = 0.2 * Math.sin(Math.PI * s.life / s.max);
        ctx.fillStyle = '#f1ebf7';
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
      // windows: dark glass, warming to lamplight
      for (const h of scene.houses) {
        for (const p of h.panes) {
          ctx.fillStyle = GLASS_DARK;
          ctx.fillRect(p.x, p.y, p.w, p.h);
          if (h.lit > 0) {
            ctx.globalAlpha = h.lit;
            ctx.fillStyle = GLASS_LIT;
            ctx.fillRect(p.x, p.y, p.w, p.h);
            ctx.globalAlpha = 1;
          }
          // the cross bars
          ctx.fillStyle = '#fbf3e6';
          ctx.fillRect(p.x + p.w / 2 - 0.5, p.y, 1, p.h);
          ctx.fillRect(p.x, p.y + p.h / 2 - 0.5, p.w, 1);
          ctx.strokeStyle = '#fbf3e6';
          ctx.lineWidth = 1;
          ctx.strokeRect(p.x, p.y, p.w, p.h);
        }
      }
      // the lamplight spills out onto the dusk and the snow
      ctx.globalCompositeOperation = 'lighter';
      for (const h of scene.houses) {
        if (h.lit <= 0) continue;
        for (const p of h.panes) {
          const s = Math.max(p.w, p.h) * 1.8;
          ctx.globalAlpha = h.lit * 0.8;
          ctx.drawImage(glow.c, p.x + p.w / 2 - s, p.y + p.h / 2 - s, s * 2, s * 2);
        }
        ctx.globalAlpha = h.lit * 0.5;
        const sw = h.w * 0.9;
        ctx.drawImage(glow.c, h.x + h.w / 2 - sw, scene.ground - sw * 0.15, sw * 2, sw * 0.5);
      }
      ctx.globalCompositeOperation = 'source-over';
      // the snow, near flakes bigger and brighter
      ctx.fillStyle = '#ffffff';
      for (const f of flakes) {
        ctx.globalAlpha = 0.35 + 0.6 * f.z;
        ctx.beginPath(); ctx.arc(f.x, f.y, (0.5 + 1.3 * f.z) * Math.sqrt(kk), 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    },
  });

  const cv = t.canvas;
  cv.addEventListener('pointerdown', (e) => { const p = t.local(e); down = p; ptr.move(p.x, p.y); ptr.vx = ptr.vy = 0; });
  cv.addEventListener('pointermove', (e) => {
    const p = t.local(e);
    ptr.move(p.x, p.y);
    if (down && Math.hypot(p.x - down.x, p.y - down.y) > 6) down = null;
    t.wake();
  });
  cv.addEventListener('pointerup', (e) => {
    const p = t.local(e);
    if (down) tap(p.x, p.y);
    down = null;
    if (e.pointerType !== 'mouse') ptr.off();
  });
  cv.addEventListener('pointerleave', () => { ptr.off(); down = null; });
  cv.addEventListener('pointercancel', () => { ptr.off(); down = null; });

  function tap(x, y) {
    const h = houseAt(x, y);
    if (h) toggle(h);
    else if (y < t.H * 0.5) shoot(x, y);
    else kick(x, y);
  }

  window.__toys.snow = {
    get size() { return { w: t.W, h: t.H, dpr: t.dpr }; },
    get houses() { return scene ? scene.houses.map((h) => ({ x: h.x + h.w / 2, y: h.top + (h.h - (h.top - h.y)) / 2, on: h.on, lit: h.lit })) : []; },
    get flakes() { return flakes.length; },
    get stars() { return stars.length; },
    flakeList: flakes,
    tap,
    bench: t.bench,
    get resizeMs() { return t.resizeMs; },
    canvas: cv,
  };
}
