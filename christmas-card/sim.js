/* Christmas Card: the card itself, as data.

   A card is a snowy scene on the front (which scene, which sky, a seed that lays out its
   houses and trees, which windows are lit, the stickers placed on it) and a message inside
   (to, message, from, a font and an ink). The whole card fits in a link: encode() packs it
   into a short string for the URL's #card=, and decode() reads one back, clamping anything
   it does not trust, because a link can hold anything.

   No page access: this runs in Node. The view draws what layout() describes and turns
   taps into the verbs here. */

import { mulberry32, streamFor } from '../lib/rng.js';

// ---------- constants ----------
export const ASPECT = 1.5;          // the front is 1.5 wide by 1 high, in card units
// Outdoors (village, woods, cottage) and indoors (tree, fireside, globe). New ones go on the
// end: a link stores the index.
export const SCENES = ['village', 'woods', 'cottage', 'tree', 'fireside', 'globe'];
export const INDOOR = ['tree', 'fireside', 'globe'];
// the tree's baubles play these, low at the bottom of the tree to high at the top (pentatonic,
// so any tune you tap sounds kind)
const BAUBLE_NOTES = [60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84, 86];
const BAUBLE_COLS = ['#e0485f', '#f2c14e', '#7fb3e6', '#e8a0c8', '#8fd1a8', '#f08a3c'];
export const SKIES = ['dusk', 'midnight', 'dawn', 'aurora'];
export const FONTS = ['hand', 'story', 'plain'];
export const INKS = ['berry', 'holly', 'night', 'gold'];
export const SNOWS = [0, 1, 2];     // none, gentle, a flurry
export const MAX = { to: 40, from: 40, msg: 400, stickers: 30 };
export const SIZE = { min: 0.5, max: 2.2 };

// Each sticker's height on the card at size 1, and its width as a share of that height.
// x, y is the middle of its foot, so things stand on the snow where they are dropped.
// g is the tab of the sticker sheet it sits under (STICKER_GROUPS).
export const STICKERS = {
  snowman:  { h: 0.26, w: 0.62, label: 'Snowman', g: 'classic' },
  tree:     { h: 0.32, w: 0.66, label: 'Christmas tree', g: 'classic' },
  robin:    { h: 0.1,  w: 1.1,  label: 'Robin', g: 'classic' },
  present:  { h: 0.1,  w: 1.1,  label: 'Present', g: 'classic' },
  star:     { h: 0.1,  w: 1.0,  label: 'Star', g: 'classic' },
  deer:     { h: 0.22, w: 1.0,  label: 'Reindeer', g: 'classic' },
  sledge:   { h: 0.08, w: 1.9,  label: 'Sledge', g: 'classic' },
  lamp:     { h: 0.3,  w: 0.34, label: 'Lamp post', g: 'classic' },
  holly:    { h: 0.1,  w: 1.4,  label: 'Holly', g: 'classic' },
  stocking: { h: 0.14, w: 0.72, label: 'Stocking', g: 'classic' },
  // added 2026-12-05; a link stores a sticker by its place in this list, so only ever append
  santa:       { h: 0.26, w: 0.8,  label: 'Father Christmas', g: 'folk' },
  elf:         { h: 0.22, w: 0.62, label: 'Elf', g: 'folk' },
  gingerbread: { h: 0.18, w: 0.85, label: 'Gingerbread man', g: 'folk' },
  penguin:     { h: 0.2,  w: 0.62, label: 'Penguin', g: 'folk' },
  polar:       { h: 0.18, w: 1.4,  label: 'Polar bear', g: 'folk' },
  fox:         { h: 0.18, w: 1.15, label: 'Fox', g: 'folk' },
  owl:         { h: 0.16, w: 0.95, label: 'Owl', g: 'folk' },
  angel:       { h: 0.22, w: 1.0,  label: 'Angel', g: 'folk' },
  nutcracker:  { h: 0.3,  w: 0.5,  label: 'Nutcracker', g: 'folk' },
  cat:         { h: 0.16, w: 0.95, label: 'Cat in a Santa hat', g: 'folk' },
  pup:         { h: 0.16, w: 1.1,  label: 'Puppy in antlers', g: 'folk' },
  candycane:   { h: 0.2,  w: 0.5,  label: 'Candy cane', g: 'treats' },
  gingerhouse: { h: 0.22, w: 1.0,  label: 'Gingerbread house', g: 'treats' },
  pudding:     { h: 0.14, w: 1.15, label: 'Christmas pudding', g: 'treats' },
  mincepie:    { h: 0.1,  w: 0.95, label: 'Mince pie', g: 'treats' },
  cocoa:       { h: 0.14, w: 0.9,  label: 'Hot chocolate', g: 'treats' },
  milkcookies: { h: 0.12, w: 1.3,  label: 'Milk and cookies', g: 'treats' },
  mulled:      { h: 0.18, w: 0.75, label: 'Mulled wine', g: 'treats' },
  fizz:        { h: 0.26, w: 0.4,  label: 'Bubbly', g: 'treats' },
  turkey:      { h: 0.14, w: 1.1,  label: 'Roast turkey', g: 'treats' },
  bauble:      { h: 0.12, w: 0.85, label: 'Bauble', g: 'deck' },
  bells:       { h: 0.14, w: 1.0,  label: 'Bells', g: 'deck' },
  wreath:      { h: 0.2,  w: 1.0,  label: 'Wreath', g: 'deck' },
  mistletoe:   { h: 0.14, w: 0.9,  label: 'Mistletoe', g: 'deck' },
  candle:      { h: 0.16, w: 0.7,  label: 'Candle', g: 'deck' },
  bow:         { h: 0.1,  w: 1.3,  label: 'Bow', g: 'deck' },
  lights:      { h: 0.08, w: 3.2,  label: 'Fairy lights', g: 'deck' },
  poinsettia:  { h: 0.14, w: 1.0,  label: 'Poinsettia', g: 'deck' },
  snowflake:   { h: 0.1,  w: 1.0,  label: 'Snowflake', g: 'deck' },
  cracker:     { h: 0.08, w: 1.9,  label: 'Cracker', g: 'deck' },
  teddy:       { h: 0.14, w: 0.7,  label: 'Teddy bear', g: 'toys' },
  train:       { h: 0.12, w: 1.4,  label: 'Toy train', g: 'toys' },
  rockinghorse:{ h: 0.18, w: 1.1,  label: 'Rocking horse', g: 'toys' },
  drum:        { h: 0.12, w: 1.0,  label: 'Drum', g: 'toys' },
  skates:      { h: 0.12, w: 1.0,  label: 'Ice skate', g: 'toys' },
  mitten:      { h: 0.1,  w: 0.85, label: 'Mitten', g: 'toys' },
  jumper:      { h: 0.14, w: 1.25, label: 'Christmas jumper', g: 'toys' },
  igloo:       { h: 0.12, w: 2.0,  label: 'Igloo', g: 'toys' },
  santahat:    { h: 0.08, w: 1.4,  label: 'Santa hat (pop it on anything)', g: 'toys' },
  antlers:     { h: 0.1,  w: 1.2,  label: 'Antlers (pop them on anything)', g: 'toys' },
  sparkle:     { h: 0.1,  w: 1.0,  label: 'Sparkle', g: 'toys' },
  merry:       { h: 0.1,  w: 4.0,  label: 'Merry Christmas', g: 'words' },
  hohoho:      { h: 0.12, w: 2.3,  label: 'Ho ho ho!', g: 'words' },
  joy:         { h: 0.14, w: 1.6,  label: 'Joy', g: 'words' },
  noel:        { h: 0.12, w: 2.0,  label: 'Noël', g: 'words' },
  letitsnow:   { h: 0.08, w: 3.3,  label: 'Let it snow', g: 'words' },
  newyear:     { h: 0.08, w: 4.0,  label: 'Happy New Year', g: 'words' },
};
const KINDS = Object.keys(STICKERS);
export const STICKER_GROUPS = { classic: 'Classics', folk: 'Characters', treats: 'Treats', deck: 'Decorations', toys: 'Toys & fun', words: 'Words' };

export const DEFAULT = Object.freeze({
  scene: 'village', sky: 'dusk', seed: 47, lit: 0b0100100, snow: 1,
  stickers: [{ k: 'snowman', x: 0.3, y: 0.93, s: 1, f: 0 }, { k: 'robin', x: 1.18, y: 0.9, s: 1, f: 1 }],
  to: '', msg: 'Wishing you a cosy Christmas\nand a happy New Year.', from: '',
  font: 'hand', ink: 'berry',
});

// ---------- small helpers ----------
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const oneOf = (v, list, d) => (list.includes(v) ? v : d);
// Text from a link: a string, no control characters (a newline only where allowed), cut to
// length by characters rather than UTF-16 halves, so an emoji is never split.
function cleanText(v, max, lines) {
  if (typeof v !== 'string') return '';
  let s = v.replace(/\r\n?/g, '\n');
  s = s.replace(lines ? /[\u0000-\u0009\u000b-\u001f\u007f]/g : /[\u0000-\u001f\u007f]/g, '');
  if (lines) s = s.replace(/\n{3,}/g, '\n\n');
  return Array.from(s).slice(0, max).join('');
}

// Any object in, a sound card out: every field present, in range and of the right kind.
export function clean(c) {
  c = c && typeof c === 'object' ? c : {};
  const stickers = (Array.isArray(c.stickers) ? c.stickers : [])
    .filter((s) => s && KINDS.includes(s.k))
    .slice(0, MAX.stickers)
    .map((s) => ({
      k: s.k,
      x: Math.round(clamp(num(s.x, 0.75), 0, ASPECT) * 1000) / 1000,
      y: Math.round(clamp(num(s.y, 0.9), 0, 1.1) * 1000) / 1000,
      s: Math.round(clamp(num(s.s, 1), SIZE.min, SIZE.max) * 100) / 100,
      f: s.f ? 1 : 0,
    }));
  return {
    scene: oneOf(c.scene, SCENES, DEFAULT.scene),
    sky: oneOf(c.sky, SKIES, DEFAULT.sky),
    seed: (num(c.seed, DEFAULT.seed) >>> 0) % 1e9,
    lit: (num(c.lit, 0) >>> 0) & 0xffff,
    snow: oneOf(c.snow, SNOWS, DEFAULT.snow),
    stickers,
    to: cleanText(c.to, MAX.to, false),
    msg: cleanText(c.msg, MAX.msg, true),
    from: cleanText(c.from, MAX.from, false),
    font: oneOf(c.font, FONTS, DEFAULT.font),
    ink: oneOf(c.ink, INKS, DEFAULT.ink),
  };
}

// ---------- the link ----------
// Packed as a short array (names become indexes) so the link stays short, then UTF-8 and
// base64url. The leading 1 is the format, so a later shape can still read old links.
function b64urlEncode(bytes) {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64urlDecode(str) {
  const b = str.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b + '==='.slice((b.length + 3) % 4));
  return Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
}

export function encode(card) {
  const c = clean(card);
  const packed = [1, SCENES.indexOf(c.scene), SKIES.indexOf(c.sky), c.seed, c.lit, c.snow,
    FONTS.indexOf(c.font), INKS.indexOf(c.ink), c.to, c.msg, c.from,
    c.stickers.map((s) => [KINDS.indexOf(s.k), Math.round(s.x * 1000), Math.round(s.y * 1000), Math.round(s.s * 100), s.f])];
  return b64urlEncode(new TextEncoder().encode(JSON.stringify(packed)));
}

// A card from a link's code, or null if it is not one.
export function decode(code) {
  if (typeof code !== 'string' || !code || code.length > 8000 || !/^[A-Za-z0-9_-]+$/.test(code)) return null;
  let p;
  try { p = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(b64urlDecode(code))); } catch (e) { return null; }
  if (!Array.isArray(p) || p[0] !== 1) return null;
  const st = Array.isArray(p[11]) ? p[11] : [];
  return clean({
    scene: SCENES[p[1]], sky: SKIES[p[2]], seed: p[3], lit: p[4], snow: p[5],
    font: FONTS[p[6]], ink: INKS[p[7]], to: p[8], msg: p[9], from: p[10],
    stickers: st.filter(Array.isArray).map((s) => ({ k: KINDS[s[0]], x: num(s[1], NaN) / 1000, y: num(s[2], NaN) / 1000, s: num(s[3], NaN) / 100, f: s[4] })),
  });
}

// ---------- the scene's layout ----------
// Where the hills, trees and houses go, in card units (1 high, ASPECT wide). The same scene
// and seed is always the same picture; the view paints it at whatever size it has.
const WALL_COUNT = 6;

function makeHouse(R, hx, w, h, roof, ground, wall) {
  const top = ground - h;
  const chimX = hx + w * (R() < 0.5 ? 0.22 : 0.68), chimW = w * 0.12;
  const panes = [];
  const ww = w * 0.2, wh = h * 0.26, cols = w > 0.25 ? 3 : 2;
  const door = { x: hx + w * (cols === 3 ? 0.42 : 0.6), w: w * 0.18, h: h * 0.42 };
  for (let j = 0; j < cols; j++) {
    if (cols === 3 && j === 1) continue;
    const px = hx + w * (cols === 3 ? [0.12, 0.42, 0.7][j] : [0.14, 0.6][j]);
    panes.push({ x: px, y: top + h * 0.2, w: ww, h: wh });
    if (h > 0.22) panes.push({ x: px, y: top + h * 0.56, w: ww, h: wh * 0.9 });
  }
  // the door replaces a low window it would cover
  const kept = panes.filter((p) => !(p.y > top + h * 0.5 && p.x < door.x + door.w && p.x + p.w > door.x));
  const caps = [];
  for (let i = 0; i < 9; i++) caps.push(0.6 + R() * 0.7);
  return { x: hx, w, h, top, roof, wall, chim: { x: chimX, w: chimW }, door, panes: kept, caps };
}

function firsAlong(R, n, base, minH, varH, avoid = []) {
  const out = [];
  for (let i = 0; i < n * 4 && out.length < n; i++) {
    const x = R() * ASPECT, h = minH + R() * varH, hw = h * 0.45;
    // keep the whole tree, not just its trunk, clear of a house
    if (avoid.some(([a, b]) => x + hw > a && x - hw < b)) continue;
    out.push({ x, h, base: base(x) });
  }
  return out.sort((a, b) => a.h - b.h);
}

export function layout(scene, seed) {
  const R = streamFor(seed, 'layout:' + scene);
  const far = { y: 0.5, a: 0.05, b: 0.02, p: R() * 6, q: R() * 6 };
  const bank = { y: 0.82, a: 0.025, b: 0.012, p: R() * 6, q: R() * 6 };
  const farY = (x) => far.y + far.a * Math.sin(x / ASPECT * 4 + far.p) + far.b * Math.sin(x / ASPECT * 11 + far.q);
  const houses = [];
  let farFirs = [], nearFirs = [], ground = 0.8;
  if (scene === 'village') {
    farFirs = firsAlong(R, 9, (x) => farY(x) + 0.02, 0.1, 0.08);
    let hx = ASPECT * 0.03, n = 0;
    while (hx < ASPECT * 0.95) {
      const w = 0.2 + R() * 0.09, h = 0.17 + R() * 0.1, roof = w * (0.45 + R() * 0.15);
      if (hx + w > ASPECT * 0.99) break;
      houses.push(makeHouse(R, hx, w, h, roof, ground, (n * 2 + (R() < 0.5 ? 0 : 1)) % WALL_COUNT));
      hx += w + 0.02 + R() * 0.05;
      n++;
    }
  } else if (scene === 'woods') {
    ground = 0.8;
    far.y = 0.46;
    farFirs = firsAlong(R, 16, (x) => farY(x) + 0.02, 0.12, 0.1);
    const cx = ASPECT * (0.38 + R() * 0.2), w = 0.27, h = 0.19;
    houses.push(makeHouse(R, cx, w, h, w * 0.55, ground, Math.floor(R() * WALL_COUNT)));
    nearFirs = firsAlong(R, 6, () => ground + 0.03, 0.26, 0.16, [[cx - 0.03, cx + w + 0.03]]);
  } else if (scene === 'tree') {
    return { ...roomTree(R), scene, seed, houses: [] };
  } else if (scene === 'fireside') {
    return { ...roomFireside(R), scene, seed, houses: [] };
  } else if (scene === 'globe') {
    return { ...roomGlobe(R), scene, seed };
  } else {
    ground = 0.78;
    far.y = 0.56; far.a = 0.03;
    farFirs = firsAlong(R, 6, (x) => farY(x) + 0.02, 0.09, 0.06);
    const w = 0.4, h = 0.27, cx = ASPECT / 2 - w / 2 + (R() - 0.5) * 0.3;
    houses.push(makeHouse(R, cx, w, h, w * 0.5, ground, Math.floor(R() * WALL_COUNT)));
    nearFirs = firsAlong(R, 4, () => ground + 0.04, 0.22, 0.14, [[cx - 0.04, cx + w + 0.04]]);
  }
  bank.y = ground + 0.02;
  return { scene, seed, far, bank, ground, farFirs, nearFirs, houses, lamps: houses.length, moon: { x: ASPECT * (0.12 + R() * 0.76), y: 0.17 } };
}

// ---------- the indoor scenes ----------
// A front room with a tall tree by a window: baubles to play, a star that switches the
// lights, presents that hop.
function roomTree(R) {
  const H = 0.76, tx = 0.98 + (R() - 0.5) * 0.08, base = 0.86;
  const tiers = [[0.33, -0.1, 0.36], [0.27, -0.34, 0.32], [0.2, -0.56, 0.3]].map(([w, y0, h]) => ({ w: w * H, y0: base + y0 * H, h: h * H }));
  const inside = (x, y) => tiers.some((t) => y <= t.y0 && y >= t.y0 - t.h && Math.abs(x - tx) <= t.w * (t.y0 - y > 0 ? 1 - (t.y0 - y) / t.h : 1));
  const baubles = [];
  for (let k = 0; baubles.length < 12 && k < 400; k++) {
    const t = tiers[k % 3], u = 0.15 + R() * 0.7, y = t.y0 - t.h * u * 0.75 - 0.01;
    const x = tx + (R() * 2 - 1) * t.w * (1 - u * 0.75) * 0.85;
    if (!inside(x, y) || baubles.some((b) => Math.hypot(b.x - x, b.y - y) < 0.06)) continue;
    baubles.push({ x, y, r: 0.018 + R() * 0.008, col: BAUBLE_COLS[baubles.length % BAUBLE_COLS.length] });
  }
  // the higher the bauble, the higher its note
  baubles.slice().sort((a, b) => b.y - a.y).forEach((b, i) => { b.note = BAUBLE_NOTES[i]; });
  // the fairy lights hang in a swag across each tier
  const bulbs = [];
  tiers.forEach((t, j) => {
    for (let i = 0; i <= 8; i++) {
      const u = i / 8, x = tx - t.w * 0.8 + u * t.w * 1.6, y = t.y0 - t.h * 0.32 + Math.sin(u * Math.PI) * 0.03 - (u - 0.5) * 0.04 * (j % 2 ? 1 : -1);
      bulbs.push({ x, y, c: i % 4 });
    }
  });
  const presents = [
    { x: tx - 0.3, w: 0.15, h: 0.11, col: '#d2425b', rib: '#f6d36b' },
    { x: tx + 0.16, w: 0.12, h: 0.15, col: '#3f7a5a', rib: '#f2e3c6' },
    { x: tx - 0.12, w: 0.18, h: 0.08, col: '#6f8fd8', rib: '#f2c14e' },
    { x: tx + 0.3, w: 0.1, h: 0.08, col: '#e8a0c8', rib: '#fbfaff' },
  ].map((p) => ({ ...p, y: base + 0.06 }));
  return {
    ground: 0.86, floor: 0.82, window: { x: 0.1, y: 0.13, w: 0.36, h: 0.42 }, wall: 'tree',
    tree: { x: tx, base, H, tiers, star: { x: tx, y: base - 0.88 * H, r: 0.055 } },
    baubles, bulbs, presents, lamps: 1,
  };
}

// A fireplace: a fire to stoke, stockings to swing, a cat asleep on the rug.
function roomFireside(R) {
  const fx = 0.86;
  return {
    ground: 0.86, floor: 0.82, window: { x: 0.08, y: 0.15, w: 0.28, h: 0.38 }, wall: 'fireside',
    chimney: { x: fx - 0.36, y: 0.34, w: 0.72, h: 0.52 },
    mantel: { x: fx - 0.41, y: 0.31, w: 0.82, h: 0.045 },
    opening: { x: fx - 0.2, y: 0.55, w: 0.4, h: 0.31 },
    fire: { x: fx, y: 0.84, w: 0.28 },
    stockings: [-0.26, 0, 0.26].map((dx, i) => ({ x: fx + dx, y: 0.355, len: 0.15 + (i === 1 ? 0.02 : 0), col: ['#d2425b', '#3f7a5a', '#6f8fd8'][i], cuff: '#fbfaff' })),
    candles: [{ x: fx - 0.34, h: 0.07 }, { x: fx + 0.34, h: 0.05 }],
    cat: { x: 0.3 + R() * 0.04, y: 0.88, col: ['#e89a4f', '#5b5866', '#f3efe6'][Math.floor(R() * 3)] },
    lamps: 0,
  };
}

// A snow globe on a table: a little village inside, snow that swirls when shaken, a music box
// in its base.
function roomGlobe(R) {
  const g = { x: 0.75, y: 0.44, r: 0.33 };
  const mound = g.y + g.r * 0.42;
  const houses = [];
  let hx = g.x - 0.2;
  for (let n = 0; n < 3; n++) {
    const w = 0.1 + R() * 0.03, h = 0.08 + R() * 0.03;
    houses.push(makeHouse(R, hx, w, h, w * 0.5, mound - (n === 1 ? 0.02 : 0), (n * 2 + 1) % WALL_COUNT));
    hx += w + 0.02;
  }
  const firs = [g.x - 0.26, g.x + 0.23, g.x + 0.28].map((x, i) => ({ x, h: 0.09 + i * 0.02, base: mound + 0.01 }));
  return {
    ground: 0.9, globe: g, mound, firs, houses, wall: 'globe',
    base: { x: g.x, top: g.y + g.r * 0.86, bottom: 0.92, wTop: 0.5, wBot: 0.62 },
    table: 0.86, lamps: 3,
  };
}

// The height of a hill described by layout() at x.
// The far hill rolls slowly (k 4, 11), the snow bank in front more quickly (k 7, 17).
export const hillY = (hill, x, near = false) =>
  hill.y + hill.a * Math.sin(x / ASPECT * (near ? 7 : 4) + hill.p) + hill.b * Math.sin(x / ASPECT * (near ? 17 : 11) + hill.q);

// ---------- the card and its verbs ----------
export function createCard({ saved = null, rnd = Math.random, on = () => {} } = {}) {
  let card = clean(saved || DEFAULT);
  let scene = layout(card.scene, card.seed);
  let selected = -1;

  const changed = (why) => on('change', { why });
  const relayout = () => { scene = layout(card.scene, card.seed); };
  const sticker = (i) => card.stickers[i] || null;

  // The box a sticker covers, for picking it up.
  function box(s) {
    const d = STICKERS[s.k], h = d.h * s.s, w = h * d.w;
    return { x: s.x - w / 2, y: s.y - h, w, h };
  }

  const api = {
    get card() { return card; },
    get layout() { return scene; },
    get selected() { return selected; },
    box,

    // the front
    setScene(name) {
      if (!SCENES.includes(name) || name === card.scene) return false;
      card.scene = name; relayout();
      // a lone cottage, the globe's houses and the tree start lit; a village keeps a few dark
      card.lit = scene.lamps <= 3 ? (1 << scene.lamps) - 1 : DEFAULT.lit;
      changed('scene'); return true;
    },
    setSky(name) { if (!SKIES.includes(name)) return false; card.sky = name; changed('sky'); return true; },
    setSnow(n) { if (!SNOWS.includes(n)) return false; card.snow = n; changed('snow'); return true; },
    // a new arrangement of the same scene
    shuffle() {
      card.seed = Math.floor(rnd() * 1e9);
      relayout();
      // a few windows lit, so it never comes out all dark
      card.lit = 0;
      if (scene.lamps <= 3) card.lit = (1 << scene.lamps) - 1;
      else for (let i = 0; i < scene.lamps; i++) if (rnd() < 0.45) card.lit |= 1 << i;
      if (!card.lit && scene.lamps) card.lit = 1 << Math.floor(rnd() * scene.lamps);
      changed('shuffle');
    },
    isLit: (i) => !!(card.lit & (1 << i)),
    // a house's windows; in the tree scene, light 0 is the fairy lights
    toggleHouse(i) {
      if (i < 0 || i >= scene.lamps) return false;
      card.lit ^= 1 << i; on('light', { i, on: api.isLit(i) }); changed('light'); return true;
    },
    houseAt(x, y) {
      return scene.houses.findIndex((h) => x >= h.x - h.w * 0.08 && x <= h.x + h.w * 1.08 && y >= h.top - h.roof && y <= h.top + h.h + 0.03);
    },
    // What a tap at x, y touches in the scene (stickers aside): { kind, i? } or null. The
    // renderer plays the thing; lights also change the card.
    hitAt(x, y) {
      const L = scene, inR = (r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
      const h = api.houseAt(x, y);
      if (h >= 0) return { kind: 'house', i: h };
      if (L.scene === 'tree') {
        const st = L.tree.star;
        if (Math.hypot(x - st.x, y - st.y) < st.r + 0.02) return { kind: 'star' };
        const b = L.baubles.findIndex((b) => Math.hypot(x - b.x, y - b.y) < b.r + 0.022);
        if (b >= 0) return { kind: 'bauble', i: b, note: L.baubles[b].note };
        const p = L.presents.findIndex((p) => x >= p.x - p.w / 2 && x <= p.x + p.w / 2 && y >= p.y - p.h - 0.03 && y <= p.y);
        if (p >= 0) return { kind: 'present', i: p };
        if (L.tree.tiers.some((t) => y <= t.y0 && y >= t.y0 - t.h && Math.abs(x - L.tree.x) <= t.w)) return { kind: 'tree' };
      } else if (L.scene === 'fireside') {
        const s = L.stockings.findIndex((s) => Math.abs(x - s.x - 0.02) < 0.06 && y >= s.y && y <= s.y + s.len + 0.03);
        if (s >= 0) return { kind: 'stocking', i: s };
        if (inR(L.opening)) return { kind: 'fire' };
        const c = L.cat;
        if (Math.abs(x - c.x) < 0.13 && y > c.y - 0.12 && y < c.y + 0.03) return { kind: 'cat' };
      } else if (L.scene === 'globe') {
        const g = L.globe, b = L.base;
        if (Math.hypot(x - g.x, y - g.y) < g.r) return { kind: 'globe' };
        if (y >= b.top && y <= b.bottom && Math.abs(x - b.x) < b.wBot / 2) return { kind: 'base' };
      } else {
        if (Math.hypot(x - L.moon.x, y - L.moon.y) < 0.1) return { kind: 'moon' };
        if (y < 0.45) return { kind: 'sky' };
      }
      return null;
    },
    get indoor() { return INDOOR.includes(card.scene); },

    // stickers
    addSticker(k, x, y) {
      if (!STICKERS[k] || card.stickers.length >= MAX.stickers) return -1;
      // dropped where asked, or on the snow, stepping along so a row of them does not pile up
      if (x == null) {
        const n = card.stickers.length;
        x = ASPECT * (0.2 + ((n * 0.37) % 0.6) + rnd() * 0.06);
        y = k === 'star' ? 0.12 + rnd() * 0.18 : Math.min(1.05, scene.ground + 0.08 + rnd() * 0.06);
      }
      card.stickers.push(clean({ stickers: [{ k, x, y, s: 1, f: rnd() < 0.5 ? 1 : 0 }] }).stickers[0]);
      selected = card.stickers.length - 1;
      on('sticker', { k });
      changed('add');
      return selected;
    },
    // the top-most sticker under a point
    stickerAt(x, y) {
      for (let i = card.stickers.length - 1; i >= 0; i--) {
        const b = box(card.stickers[i]);
        const pad = Math.max(0, 0.05 - Math.min(b.w, b.h) / 2);
        if (x >= b.x - pad && x <= b.x + b.w + pad && y >= b.y - pad && y <= b.y + b.h + pad) return i;
      }
      return -1;
    },
    select(i) { selected = sticker(i) ? i : -1; on('select', { i: selected }); return selected; },
    // picking one up brings it to the front
    raise(i) {
      const s = sticker(i); if (!s) return -1;
      card.stickers.splice(i, 1); card.stickers.push(s);
      selected = card.stickers.length - 1;
      changed('raise');
      return selected;
    },
    moveSticker(i, x, y) {
      const s = sticker(i); if (!s) return false;
      s.x = Math.round(clamp(x, 0, ASPECT) * 1000) / 1000;
      s.y = Math.round(clamp(y, 0, 1.1) * 1000) / 1000;
      changed('move'); return true;
    },
    resizeSticker(i, factor) {
      const s = sticker(i); if (!s) return false;
      s.s = Math.round(clamp(s.s * factor, SIZE.min, SIZE.max) * 100) / 100;
      changed('size'); return true;
    },
    flipSticker(i) { const s = sticker(i); if (!s) return false; s.f = s.f ? 0 : 1; changed('flip'); return true; },
    removeSticker(i) {
      if (!sticker(i)) return false;
      card.stickers.splice(i, 1); selected = -1; changed('remove'); return true;
    },

    // the inside
    setText(field, value) {
      if (!['to', 'msg', 'from'].includes(field)) return false;
      card[field] = cleanText(value, MAX[field], field === 'msg');
      changed('text'); return true;
    },
    setFont(f) { if (!FONTS.includes(f)) return false; card.font = f; changed('font'); return true; },
    setInk(k) { if (!INKS.includes(k)) return false; card.ink = k; changed('ink'); return true; },

    // the whole thing
    load(c) { card = clean(c); relayout(); selected = -1; changed('load'); },
    reset() { api.load(JSON.parse(JSON.stringify(DEFAULT))); },
    encode: () => encode(card),
    save: () => JSON.parse(JSON.stringify(card)),
  };
  return api;
}

// A dice for tests and bots that want the same card twice.
export const dice = (seed) => mulberry32(seed);
