/* Donut Works: Amber's donut and topping pictures, painted flat onto a 2D canvas.

   The factory itself is a three.js scene (view.js, models.js), but a donut seen from above
   is still the clearest picture of a recipe, so the recipe book, the regular's card and the
   unlock cards draw with these, and models.js paints each topping onto a little texture
   with drawTopping to stand on the 3D donuts. */

import { GLAZES, FILLINGS, TOPS } from './sim.js';

// ---------- the pictures ----------
export const IMG = {};
const FILES = ['d/dough.png', 'd/ring.png', 'd/fried.png'];
// toppings with a picture of their own; the rest are drawn
export const TOP_ART = ['bacon', 'pickle', 'worms', 'chips', 'eyes', 'fish', 'hat', 'popping', 'sprinkles', 'bee', 'cress', 'dice', 'candle', 'crown'];
for (const t of TOP_ART) FILES.push(`t/${t}.png`);
const listeners = [];
export function onPictures(fn) { listeners.push(fn); }
for (const file of FILES) {
  const im = new Image();
  im.onload = () => { variants.clear(); for (const fn of listeners) fn(file); };
  im.src = `images/${file}`;
  IMG[file.replace(/\.(png|jpg)$/, '')] = im;
}
export const spriteUrl = (key) => `images/${key}.png`;
export const ok = (im) => !!im && (im instanceof HTMLCanvasElement || (im.complete && im.naturalWidth > 0));

// Recoloured copies (charred donuts, glaze rings) are made once on a scratch canvas and kept.
const variants = new Map();
function variant(key, make) {
  if (!variants.has(key)) {
    const cv = make();
    if (!cv) return null;
    variants.set(key, cv);
  }
  return variants.get(key);
}
function tinted(src, col, amt) {
  const im = IMG[src];
  if (!ok(im)) return null;
  return variant(`${src}|${col}|${amt}`, () => {
    const cv = document.createElement('canvas');
    cv.width = im.naturalWidth; cv.height = im.naturalHeight;
    const c2 = cv.getContext('2d');
    c2.drawImage(im, 0, 0);
    c2.globalCompositeOperation = 'source-atop';
    c2.globalAlpha = amt; c2.fillStyle = col; c2.fillRect(0, 0, cv.width, cv.height);
    return cv;
  });
}
// A ring of icing for the top of a donut, in the donut picture's own 96px frame.
export function glazeLayer(id, solid) {
  const g = GLAZES[id];
  if (!g) return null;
  return variant(`glaze|${id}|${solid ? 1 : 0}`, () => {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 96;
    const c2 = cv.getContext('2d');
    c2.translate(48, 47);
    c2.beginPath();
    for (let i = 0; i <= 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      // a wavy rim, with a couple of fatter drips down the front
      const drip = Math.max(0, Math.sin(a * 3 + 0.6)) ** 6 * 5 * (Math.sin(a) > 0 ? 1 : 0.3);
      const rad = 37 + Math.sin(a * 7) * 1.6 + Math.sin(a * 11 + 1) * 1 + drip;
      if (i) c2.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); else c2.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    c2.closePath();
    if (!solid) c2.arc(0, 0, 17, 0, Math.PI * 2, true);
    c2.fillStyle = g.col; c2.fill('evenodd');
    c2.lineWidth = 2.4; c2.strokeStyle = g.edge; c2.stroke();
    c2.strokeStyle = 'rgba(255, 255, 255, 0.5)'; c2.lineWidth = 4; c2.lineCap = 'round';
    c2.beginPath(); c2.arc(0, 0, 27, Math.PI * 1.05, Math.PI * 1.45); c2.stroke();
    return cv;
  });
}

// ---------- painters ----------
// a topping, `size` across, centred on (x, y)
export function drawTopping(ctx, t, x, y, size) {
  const def = TOPS[t];
  if (!def) return;
  const im = IMG[`t/${t}`];
  if (ok(im)) {
    const s = size / Math.max(im.naturalWidth, im.naturalHeight);
    ctx.drawImage(im, x - im.naturalWidth * s / 2, y - im.naturalHeight * s / 2, im.naturalWidth * s, im.naturalHeight * s);
    return;
  }
  ctx.save(); ctx.translate(x, y); ctx.scale(size / 22, size / 22);
  if (t === 'chocchips') {
    ctx.fillStyle = '#3e2712';
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.5, rad = 4.5 + (i % 2) * 3; ctx.beginPath(); ctx.arc(Math.cos(a) * rad, Math.sin(a) * rad, 1.9, 0, Math.PI * 2); ctx.fill(); }
  } else if (t === 'cereal') {
    const cols = ['#f2c94c', '#f28c4c', '#c86bd9', '#6cbf5a'];
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) { const a = i * 1.6 + 0.8; ctx.strokeStyle = cols[i]; ctx.beginPath(); ctx.arc(Math.cos(a) * 6.5, Math.sin(a) * 6.5, 2.4, 0, Math.PI * 2); ctx.stroke(); }
  } else if (t === 'glitter') {
    const pts = [[-6, -3, 3.4, '#f2c94c'], [5, -5, 2.6, '#f7a8c4'], [2, 5, 3, '#f2c94c'], [-4, 6, 2, '#fff3c4'], [8, 3, 2, '#f7a8c4']];
    for (const [px, py, s, col] of pts) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(px, py - s); ctx.quadraticCurveTo(px, py, px + s, py); ctx.quadraticCurveTo(px, py, px, py + s);
      ctx.quadraticCurveTo(px, py, px - s, py); ctx.quadraticCurveTo(px, py, px, py - s);
      ctx.fill();
    }
  } else if (t === 'cheese') {
    ctx.strokeStyle = '#f2c94c'; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      const a = i * 0.7, rad = 2 + (i % 4) * 2.2;
      const x0 = Math.cos(a) * rad, y0 = Math.sin(a) * rad;
      ctx.beginPath(); ctx.moveTo(x0 - 2.5, y0 - 1); ctx.lineTo(x0 + 2.5, y0 + 1); ctx.stroke();
    }
  } else if (t === 'coin') {
    // a gold-foil chocolate coin, a little embossed
    ctx.fillStyle = '#d9a52e'; ctx.beginPath(); ctx.arc(0, 0, 8.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#9c6f14'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#f6dc7a'; ctx.beginPath(); ctx.arc(-2.5, -2.5, 2, 0, Math.PI * 2); ctx.fill();
  } else if (t === 'marshmallow') {
    const pts = [[-5, -2, '#fbf3f5'], [4, -4, '#f7c9d6'], [1, 4, '#fbf3f5'], [-3, 6, '#f7c9d6']];
    for (const [px, py, col] of pts) {
      ctx.fillStyle = col; ctx.strokeStyle = 'rgba(150, 110, 110, 0.6)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(px - 3.5, py - 3, 7, 6, 2.5) : ctx.rect(px - 3.5, py - 3, 7, 6); ctx.fill(); ctx.stroke();
    }
  } else {
    ctx.font = '13px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(def.ico || '•', 0, 0);
  }
  ctx.restore();
}
function dot(ctx, x, y, rad, fill) { ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); }
// a whole donut seen from above, `size` across, centred on (x, y)
export function drawDonut(ctx, x, y, it, size) {
  const key = it.stage === 'dough' ? 'd/dough' : it.stage === 'ring' ? 'd/ring' : 'd/fried';
  let body = IMG[key];
  if (it.stage === 'blob') body = tinted('d/dough', '#c98a3f', 0.62);
  else if (it.stage === 'charcoal') body = tinted('d/fried', '#2e2826', 0.8);
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(60, 36, 24, 0.22)';
  ctx.beginPath(); ctx.ellipse(size * 0.06, size * 0.08, size * 0.48, size * 0.48, 0, 0, Math.PI * 2); ctx.fill();
  if (ok(body)) ctx.drawImage(body, -size / 2, -size / 2, size, size);
  else dot(ctx, 0, 0, size / 2, '#d9a35f');
  if (it.glaze && (it.stage === 'donut' || it.stage === 'blob' || it.stage === 'charcoal')) {
    const gl = glazeLayer(it.glaze, it.stage !== 'donut' && it.stage !== 'charcoal');
    if (gl) ctx.drawImage(gl, -size / 2, -size / 2, size, size);
  }
  if (it.filling) {
    ctx.fillStyle = FILLINGS[it.filling].col; ctx.strokeStyle = 'rgba(60, 36, 24, 0.45)'; ctx.lineWidth = size * 0.04;
    ctx.beginPath(); ctx.ellipse(-size * 0.36, size * 0.3, size * 0.12, size * 0.09, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  const tops = it.tops || [];
  const ty = -size * 0.12;
  if (tops.length === 1) drawTopping(ctx, tops[0], 0, ty, size * 0.56);
  else if (tops.length >= 2) {
    drawTopping(ctx, tops[0], -size * 0.2, ty - size * 0.1, size * 0.48);
    drawTopping(ctx, tops[1], size * 0.2, ty + size * 0.08, size * 0.48);
  }
  ctx.restore();
}
// whether the pictures a recipe thumbnail needs have arrived
export function picturesReady(glaze) { return ok(IMG['d/fried']) && (!glaze || !!glazeLayer(glaze)); }
