/* Christmas Card: the page.

   Two modes on one page. With no card in the link it is the maker: the card on the desk,
   Front and Inside tabs, the tools beside it, and a Send panel (copy the link, share it,
   save a video or a GIF). With #card=... in the link it is the card arriving: an envelope
   to tap open, the card with its snow falling and its windows lit, a button to open it to
   the message, and at the bottom a link to make your own.

   The card's rules are in sim.js, its drawing in art.js, the GIF encoder in gif.js. */

import { createCard, decode, ASPECT, SCENES, SKIES, STICKERS, STICKER_GROUPS, MAX, FONTS, INKS } from './sim.js';
import { createRenderer, stickerIcon, SKY, INK, FONT } from './art.js';
import { encodeGif } from './gif.js';
import { store } from '../lib/save.js';
import { createAudio } from '../lib/audio.js';
import { frameLoop } from '../lib/loop.js';
import { expose } from '../lib/debug.js';

// ---------- constants ----------
const SAVE_KEY = 'christmas-card-draft-v1';
const SCENE_LABEL = { village: 'Village', woods: 'In the woods', cottage: 'Cottage', tree: 'Christmas tree', fireside: 'Fireside', globe: 'Snow globe' };
// what each scene invites you to play with, for the hint under the card
const PLAY = {
  village: 'tap a window to light it, the moon for a sleigh, the sky for a shooting star',
  woods: 'tap the cabin to light it, the moon for a sleigh, the sky for a shooting star',
  cottage: 'tap the cottage to light it, the moon for a sleigh, the sky for a shooting star',
  tree: 'tap the baubles to play a tune, the star for the lights, the presents to make them hop',
  fireside: 'tap the fire to stoke it, the stockings to swing them, the cat to wake it',
  globe: 'drag across the globe to shake it, tap its base for the music box, a house for its lights',
};
const FONT_LABEL = { hand: 'Handwritten', story: 'Storybook', plain: 'Plain' };
const INK_LABEL = { berry: 'Berry red', holly: 'Holly green', night: 'Midnight blue', gold: 'Gold' };
const SNOW_LABEL = ['No snow', 'Gentle', 'Flurry'];
// The film the video and the GIF show: the front with its lights coming on, the card
// turning, then the message held long enough to read.
const FILM = { front: 3.6, turn: 1.1, inside: 4.8 };
const FILM_LEN = FILM.front + FILM.turn + FILM.inside;
const VIDEO = { w: 960, h: 640, fps: 30 };
const GIF = { w: 450, h: 300, fps: 10 };
const SHARE_TEXT = 'I made you a Christmas card';

const $ = (id) => document.getElementById(id);
const save = store(SAVE_KEY);
const audio = createAudio('christmas-card-sound', true);

// ---------- sound ----------
const NOTE = (n) => 440 * 2 ** ((n - 69) / 12);
function chime(freq, delay = 0, vol = 0.05, dur = 0.9) {
  audio.tone({ freq, dur, type: 'sine', vol, delay });
  audio.tone({ freq: freq * 2, dur: dur * 0.5, type: 'triangle', vol: vol * 0.25, delay });
}
const sfx = {
  pop: () => audio.tone({ freq: 520, to: 880, dur: 0.09, type: 'triangle', vol: 0.05 }),
  light: (on) => chime(on ? NOTE(84) : NOTE(77), 0, 0.03, 0.5),
  tick: () => audio.tone({ freq: 1200, dur: 0.03, type: 'square', vol: 0.015 }),
  // the opening of "We Wish You a Merry Christmas", on a music box
  open() {
    const tune = [[67, 0], [72, 1], [72, 1.5], [74, 2], [72, 2.5], [71, 3], [69, 4], [69, 5]];
    for (const [n, beat] of tune) chime(NOTE(n + 12), beat * 0.28, 0.045);
  },
  rustle: () => audio.noise({ dur: 0.35, vol: 0.04, filter: 'bandpass', freq: 2500, q: 0.7 }),
  note: (n) => chime(NOTE(n), 0, 0.05, 1.2),
  twinkle() { [79, 83, 86, 91, 95].forEach((n, i) => chime(NOTE(n), i * 0.07, 0.03, 0.6)); },
  hop() { audio.tone({ freq: 300, to: 620, dur: 0.12, type: 'triangle', vol: 0.05 }); audio.noise({ dur: 0.12, vol: 0.025, filter: 'bandpass', freq: 3000, delay: 0.05 }); },
  jingle(n = 6, gap = 0.06) {
    for (let i = 0; i < n; i++) { const f = [2093, 2637, 3136, 2349][i % 4]; audio.tone({ freq: f, dur: 0.18, type: 'triangle', vol: 0.02, delay: i * gap }); audio.tone({ freq: f * 1.5, dur: 0.1, type: 'sine', vol: 0.01, delay: i * gap }); }
  },
  crackle() {
    audio.noise({ dur: 0.6, vol: 0.05, filter: 'lowpass', freq: 900, to: 300 });
    for (let i = 0; i < 9; i++) audio.noise({ dur: 0.03, vol: 0.05, filter: 'highpass', freq: 2500, delay: Math.random() * 0.8 });
  },
  purr() { for (let i = 0; i < 30; i++) audio.noise({ dur: 0.035, vol: 0.05, filter: 'lowpass', freq: 220, delay: i * 0.045 + (i % 12 > 9 ? 0.15 : 0) }); },
  swish: () => audio.noise({ dur: 0.4, vol: 0.03, filter: 'bandpass', freq: 900, to: 2400, q: 0.6 }),
  // the music box: the whole first line of the tune
  musicbox() {
    const tune = [[67, 0], [72, 1], [72, 1.5], [74, 2], [72, 2.5], [71, 3], [69, 4], [69, 5], [69, 6], [74, 7], [74, 7.5], [76, 8], [74, 8.5], [72, 9], [71, 10], [67, 11]];
    for (const [n, beat] of tune) chime(NOTE(n + 12), beat * 0.24, 0.04, 0.8);
  },
  whoosh: () => audio.tone({ freq: 1400, to: 2800, dur: 0.35, type: 'sine', vol: 0.02 }),
};

// A tap on the scene: lights change the card; everything plays. Returns whether anything was hit.
function play(cardApi, art, x, y) {
  const hit = cardApi.hitAt(x, y);
  if (!hit) return false;
  if (hit.kind === 'house') cardApi.toggleHouse(hit.i);
  if (hit.kind === 'star') cardApi.toggleHouse(0);
  art.poke(hit, x, y);
  const k = hit.kind;
  if (k === 'house') sfx.light(cardApi.isLit(hit.i));
  else if (k === 'star') { if (cardApi.isLit(0)) sfx.twinkle(); else sfx.light(false); }
  else if (k === 'bauble') sfx.note(hit.note);
  else if (k === 'present') sfx.hop();
  else if (k === 'tree') sfx.rustle();
  else if (k === 'stocking') sfx.jingle(4, 0.05);
  else if (k === 'fire') sfx.crackle();
  else if (k === 'cat') sfx.purr();
  else if (k === 'globe') sfx.swish();
  else if (k === 'base') sfx.musicbox();
  else if (k === 'moon') sfx.jingle(14, 0.13);
  else if (k === 'sky') sfx.whoosh();
  return true;
}
// Dragging across the globe shakes it.
function shakeFrom(cardApi, art, from, p) {
  if (cardApi.layout.scene !== 'globe') return false;
  const dx = p.x - from.x, dy = p.y - from.y, g = cardApi.layout.globe;
  if (Math.hypot(from.x - g.x, from.y - g.y) > g.r * 1.1) return false;
  art.shake(dx * 6, dy * 6);
  const now = performance.now();
  if (!shakeFrom.last || now - shakeFrom.last > 300) { sfx.swish(); shakeFrom.last = now; }
  return true;
}

// ---------- the maker's card ----------
const maker = createCard({ saved: save.load(), on: onMakerEvent });
let saveTimer = 0;
function onMakerEvent(ev, d) {
  if (ev === 'change') {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => save.save(maker.save()), 250);
    syncTools();
    if (d.why !== 'move') clearSent();
  }
  if (ev === 'sticker') sfx.pop();
}
const makerArt = createRenderer(() => ({ card: maker.card, layout: maker.layout }));

// ---------- the arriving card ----------
let guest = null, guestArt = null, previewing = false;

// ---------- the link ----------
function linkFor(card) {
  const u = new URL(location.href);
  u.search = ''; u.hash = 'card=' + card.encode();
  return u.toString();
}
function makeOwnUrl() {
  const u = new URL(location.href);
  u.search = ''; u.hash = '';
  return u.toString();
}
const homeText = () => makeOwnUrl().replace(/^https?:\/\//, '').replace(/index\.html$/, '');
function codeInHash() {
  const m = /(?:^#|&)card=([A-Za-z0-9_-]+)/.exec(location.hash);
  return m ? m[1] : null;
}

// ---------- the maker's page ----------
let side = 'front';
const cv = $('card'), cx = cv.getContext('2d');
let cardPx = 0;

function fitCanvas(canvas, box) {
  const w = box.clientWidth, dpr = Math.min(2.5, window.devicePixelRatio || 1);
  const h = w / ASPECT;
  canvas.style.height = h + 'px';
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  return canvas.height;
}

function buildTools() {
  const row = (el, items, label, cls, onPick) => {
    el.replaceChildren(...items.map((v) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = cls; b.dataset.v = v;
      b.textContent = label(v);
      b.addEventListener('click', () => onPick(v));
      return b;
    }));
  };
  row($('scenes'), SCENES, (v) => SCENE_LABEL[v], 'chip', (v) => { maker.setScene(v); showSide('front'); });
  row($('skies'), SKIES, () => '', 'swatch', (v) => maker.setSky(v));
  for (const b of $('skies').children) { b.style.setProperty('--sw', SKY[b.dataset.v].swatch); b.title = SKY[b.dataset.v].label; b.setAttribute('aria-label', SKY[b.dataset.v].label); }
  row($('snows'), [0, 1, 2], (v) => SNOW_LABEL[v], 'chip', (v) => maker.setSnow(Number(v)));
  row($('fonts'), FONTS, (v) => FONT_LABEL[v], 'chip', (v) => maker.setFont(v));
  for (const b of $('fonts').children) b.style.fontFamily = `"${FONT[b.dataset.v]}"`;
  row($('inks'), INKS, () => '', 'swatch', (v) => maker.setInk(v));
  for (const b of $('inks').children) { b.style.setProperty('--sw', INK[b.dataset.v]); b.title = INK_LABEL[b.dataset.v]; b.setAttribute('aria-label', INK_LABEL[b.dataset.v]); }
  // the sticker sheet: a tab per group, the group's stickers under it
  row($('sticker-tabs'), Object.keys(STICKER_GROUPS), (g) => STICKER_GROUPS[g], 'chip', (g) => showStickers(g));
  showStickers('classic');
  for (const f of ['to', 'msg', 'from']) {
    const el = $('in-' + f);
    el.maxLength = MAX[f] * 2;
    el.addEventListener('input', () => { maker.setText(f, el.value); });
  }
}

function syncTools() {
  const c = maker.card;
  const mark = (el, v) => { for (const b of el.children) b.setAttribute('aria-pressed', String(b.dataset.v === String(v))); };
  mark($('scenes'), c.scene); mark($('skies'), c.sky); mark($('snows'), c.snow); mark($('fonts'), c.font); mark($('inks'), c.ink);
  for (const f of ['to', 'msg', 'from']) { const el = $('in-' + f); if (document.activeElement !== el && el.value !== c[f]) el.value = c[f]; }
  $('msg-count').textContent = `${Array.from(c.msg).length} / ${MAX.msg}`;
  $('selbar').hidden = side !== 'front' || maker.selected < 0;
}

// One folding section open at a time. details[name] does this in new browsers; this does it
// in the rest, and opening one never leaves the panel empty.
function openSection(d) { if (d) d.open = true; }
for (const d of document.querySelectorAll('#tools details')) {
  d.addEventListener('toggle', () => {
    if (!d.open) return;
    for (const o of document.querySelectorAll('#tools details[open]')) if (o !== d) o.open = false;
  });
}

function showSide(s) {
  side = s;
  for (const b of document.querySelectorAll('[data-side]')) b.setAttribute('aria-selected', String(b.dataset.side === s));
  $('tools-front').hidden = s !== 'front';
  $('tools-inside').hidden = s !== 'inside';
  if (s === 'inside') maker.select(-1);
  // the side's first section opens, unless Send it is open
  if (!$('send').open) { const first = $(s === 'front' ? 'tools-front' : 'tools-inside').querySelector('details[open]'); if (!first) openSection($(s === 'front' ? 'tools-front' : 'tools-inside').querySelector(s === 'front' ? 'details:last-of-type' : 'details')); }
  syncTools();
}

// pointer on the card: pick up a sticker, or light a house, in card units
let drag = null;
function cardPoint(e) {
  const r = cv.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.height, y: (e.clientY - r.top) / r.height };
}
cv.addEventListener('pointerdown', (e) => {
  if (side !== 'front') { showSide('front'); return; }
  const p = cardPoint(e);
  const i = maker.stickerAt(p.x, p.y);
  if (i >= 0) {
    const j = maker.raise(i), s = maker.card.stickers[j];
    drag = { i: j, dx: s.x - p.x, dy: s.y - p.y, moved: false, id: e.pointerId };
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* not a live pointer */ }
    syncTools();
    return;
  }
  play(maker, makerArt, p.x, p.y);
  stir = { x: p.x, y: p.y, id: e.pointerId };
  maker.select(-1);
  syncTools();
});
let stir = null;
cv.addEventListener('pointermove', (e) => {
  if (stir && e.pointerId === stir.id) { const p = cardPoint(e); if (shakeFrom(maker, makerArt, stir, p)) { stir.x = p.x; stir.y = p.y; } }
  if (!drag || e.pointerId !== drag.id) return;
  const p = cardPoint(e);
  drag.moved = true;
  maker.moveSticker(drag.i, p.x + drag.dx, p.y + drag.dy);
});
const endDrag = () => { if (drag && drag.moved) clearSent(); drag = null; stir = null; };
cv.addEventListener('pointerup', endDrag);
cv.addEventListener('pointercancel', endDrag);
document.addEventListener('keydown', (e) => {
  if (!$('make').hidden && side === 'front' && maker.selected >= 0 && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) {
    const i = maker.selected, s = maker.card.stickers[i], k = e.shiftKey ? 0.05 : 0.01;
    const moves = { ArrowLeft: [-k, 0], ArrowRight: [k, 0], ArrowUp: [0, -k], ArrowDown: [0, k] };
    if (moves[e.key]) { maker.moveSticker(i, s.x + moves[e.key][0], s.y + moves[e.key][1]); e.preventDefault(); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { maker.removeSticker(i); syncTools(); e.preventDefault(); }
    else if (e.key === '+' || e.key === '=') maker.resizeSticker(i, 1.15);
    else if (e.key === '-') maker.resizeSticker(i, 1 / 1.15);
    else if (e.key === 'f') maker.flipSticker(i);
    else if (e.key === 'Escape') { maker.select(-1); syncTools(); }
  }
});

$('sel-smaller').addEventListener('click', () => maker.resizeSticker(maker.selected, 1 / 1.15));
$('sel-bigger').addEventListener('click', () => maker.resizeSticker(maker.selected, 1.15));
$('sel-flip').addEventListener('click', () => maker.flipSticker(maker.selected));
$('sel-remove').addEventListener('click', () => { maker.removeSticker(maker.selected); syncTools(); });
$('btn-shuffle').addEventListener('click', () => maker.shuffle());
$('btn-start-over').addEventListener('click', () => {
  if (!confirm('Start a new card? This one will be cleared.')) return;
  maker.reset(); showSide('front');
});
for (const b of document.querySelectorAll('[data-side]')) b.addEventListener('click', () => showSide(b.dataset.side));

// ---------- sending ----------
let toastTimer = 0;
function toast(msg) {
  const el = $('toast');
  el.textContent = msg; el.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
}
function status(msg) { $('send-status').textContent = msg; }
const made = { video: null, gif: null };
// the saved films are of the card as it was; a change means making them again
function clearSent() {
  for (const k of ['video', 'gif']) { if (made[k]) URL.revokeObjectURL(made[k].url); made[k] = null; }
  $('made').hidden = true;
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* fall through */ }
  const el = $('link-out');
  el.hidden = false; el.value = text; el.focus(); el.select();
  try { return document.execCommand('copy'); } catch (e) { return false; }
}

$('btn-copy').addEventListener('click', async () => {
  const link = linkFor(maker);
  $('link-out').value = link;
  const ok = await copyText(link);
  status(ok ? 'Link copied. Paste it into a message, a post or an email.' : 'Copy the link from the box below.');
  if (!ok) $('link-out').hidden = false;
});

const canShare = typeof navigator.share === 'function';
$('btn-share').hidden = !canShare;
$('btn-share').addEventListener('click', async () => {
  try { await navigator.share({ title: 'A Christmas card', text: SHARE_TEXT, url: linkFor(maker) }); } catch (e) { /* cancelled */ }
});
$('btn-preview').addEventListener('click', () => { previewing = true; showGuest(createCard({ saved: maker.save() })); });
$('btn-back').addEventListener('click', () => { previewing = false; showMaker(); });

// The film, frame by frame: what the renderer should show at time t (seconds).
function filmAt(card, t) {
  const lights = [];
  for (let i = 0; i < card.layout.lamps; i++) if (card.isLit(i)) lights.push(i);
  // the lit windows come on one at a time
  let lit = 0;
  lights.forEach((i, n) => { if (t > 0.5 + n * 0.35) lit |= 1 << i; });
  const s = t < FILM.front ? 'front' : t < FILM.front + FILM.turn ? (t - FILM.front) / FILM.turn : 'inside';
  return { lit, side: s };
}
function filmRenderer(card) {
  let lit = 0;
  const art = createRenderer(() => ({ card: { ...card.card, lit }, layout: card.layout }));
  art.preset(false);
  let shown = false;
  return {
    frame(x, Hpx, t, dt) {
      const f = filmAt(card, t);
      lit = f.lit;
      // each scene does its trick near the start: the sleigh, the tree's twinkle, the fire, a shake
      if (!shown && t >= 0.3) { shown = true; art.showoff(); }
      art.step(dt);
      art.draw(x, Hpx, { side: f.side, footer: 'Make your own card at ' + homeText() });
    },
  };
}
// The sticker sheet shows one group at a time; its icons are drawn when the group is opened
// (and again once the lettering's font has loaded, for the words).
function showStickers(g) {
  $('stickers').dataset.g = g;
  for (const b of $('sticker-tabs').children) b.setAttribute('aria-pressed', String(b.dataset.v === g));
  $('stickers').replaceChildren(...Object.keys(STICKERS).filter((k) => STICKERS[k].g === g).map((k) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'sticker'; b.title = STICKERS[k].label; b.dataset.k = k;
    b.setAttribute('aria-label', 'Add: ' + STICKERS[k].label);
    b.append(stickerIcon(k, 96));
    b.addEventListener('click', () => {
      if (maker.addSticker(k) < 0) toast(`That's the most a card can hold (${MAX.stickers})`);
      showSide('front');
    });
    return b;
  }));
}

async function fontsReady(card) {
  try {
    await Promise.all([document.fonts.load(`600 40px "${FONT[card.font]}"`), document.fonts.load('500 20px "DM Sans"'), document.fonts.load('700 40px "Caveat"')]);
    await document.fonts.ready;
  } catch (e) { /* draw with what there is */ }
}

function videoType() {
  if (typeof MediaRecorder === 'undefined') return null;
  for (const t of ['video/mp4;codecs=avc1.42E01E', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']) {
    if (MediaRecorder.isTypeSupported(t)) return t;
  }
  return null;
}

let busy = false;
async function makeVideo(card = maker) {
  const type = videoType();
  if (!type) throw new Error('This browser cannot record video; try the GIF instead.');
  await fontsReady(card.card);
  const c = document.createElement('canvas');
  c.width = VIDEO.w; c.height = VIDEO.h;
  const x = c.getContext('2d');
  const film = filmRenderer(card);
  film.frame(x, VIDEO.h, 0, 0);
  const stream = c.captureStream(VIDEO.fps);
  const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 4_000_000 });
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  const done = new Promise((res) => { rec.onstop = res; });
  rec.start(250);
  // recorded as it plays, so it takes as long as the film; a timer keeps it going in a
  // background tab, where animation frames stop
  const t0 = performance.now();
  let last = 0;
  await new Promise((resolve) => {
    const tick = () => {
      const t = (performance.now() - t0) / 1000;
      film.frame(x, VIDEO.h, Math.min(t, FILM_LEN), Math.min(0.1, t - last));
      last = t;
      status(`Recording the video… ${Math.min(100, Math.round(t / FILM_LEN * 100))}%`);
      if (t >= FILM_LEN + 0.2) { clearInterval(timer); resolve(); }
    };
    const timer = setInterval(tick, 1000 / VIDEO.fps);
  });
  rec.stop();
  await done;
  stream.getTracks().forEach((tr) => tr.stop());
  const mime = type.split(';')[0];
  const blob = new Blob(chunks, { type: mime });
  return { blob, name: 'christmas-card.' + (mime === 'video/mp4' ? 'mp4' : 'webm') };
}

async function makeGif(card = maker, onProgress = () => {}) {
  await fontsReady(card.card);
  const c = document.createElement('canvas');
  c.width = GIF.w; c.height = GIF.h;
  const x = c.getContext('2d', { willReadFrequently: true });
  const film = filmRenderer(card);
  const frames = [], n = Math.round(FILM_LEN * GIF.fps), dt = 1 / GIF.fps;
  // settle the snow and smoke a little before the first frame
  for (let i = 0; i < 20; i++) film.frame(x, GIF.h, 0, 0.05);
  for (let i = 0; i < n; i++) {
    film.frame(x, GIF.h, i * dt, dt);
    frames.push(x.getImageData(0, 0, GIF.w, GIF.h).data);
    if (i % 10 === 0) { onProgress(i / n * 0.5); await new Promise((r) => setTimeout(r)); }
  }
  onProgress(0.5);
  await new Promise((r) => setTimeout(r));
  const bytes = encodeGif(frames, GIF.w, GIF.h, { delay: Math.round(100 / GIF.fps) });
  return { blob: new Blob([bytes], { type: 'image/gif' }), name: 'christmas-card.gif' };
}

function offerFile(kind, file) {
  if (made[kind]) URL.revokeObjectURL(made[kind].url);
  made[kind] = { ...file, url: URL.createObjectURL(file.blob) };
  const a = $('dl-' + kind);
  a.href = made[kind].url; a.download = file.name; a.hidden = false;
  a.textContent = `Download the ${kind === 'gif' ? 'GIF' : 'video'} (${(file.blob.size / 1e6).toFixed(1)} MB)`;
  const f = new File([file.blob], file.name, { type: file.blob.type });
  const sendable = canShare && navigator.canShare && navigator.canShare({ files: [f] });
  $('send-' + kind).hidden = !sendable;
  $('made').hidden = false;
  const pv = $('made-preview');
  pv.replaceChildren();
  const el = kind === 'gif' ? Object.assign(document.createElement('img'), { alt: 'Your card as a GIF' }) : Object.assign(document.createElement('video'), { muted: true, loop: true, autoplay: true, playsInline: true, controls: true });
  el.src = made[kind].url;
  pv.append(el);
}
async function sendFile(kind) {
  const m = made[kind]; if (!m) return;
  const f = new File([m.blob], m.name, { type: m.blob.type });
  try { await navigator.share({ files: [f], text: SHARE_TEXT + ' — open it here: ' + linkFor(maker) }); } catch (e) { /* cancelled */ }
}
$('send-video').addEventListener('click', () => sendFile('video'));
$('send-gif').addEventListener('click', () => sendFile('gif'));

async function run(kind) {
  if (busy) return;
  busy = true;
  document.body.classList.add('busy');
  try {
    if (kind === 'video') offerFile('video', await makeVideo());
    else offerFile('gif', await makeGif(maker, (p) => status(`Making the GIF… ${Math.round(p * 100)}%`)));
    status(kind === 'gif' ? 'Your GIF is ready.' : 'Your video is ready.');
  } catch (e) {
    status(e.message || 'That did not work, sorry.');
  } finally {
    busy = false;
    document.body.classList.remove('busy');
  }
}
$('btn-video').addEventListener('click', () => run('video'));
$('btn-gif').addEventListener('click', () => run('gif'));
$('btn-video').hidden = !videoType();

// ---------- the arriving card ----------
const vcv = $('vcard'), vx = vcv.getContext('2d');
let vPx = 0, vSide = 0, vTarget = 0, opened = false, lightClock = 0;

function showGuest(card) {
  guest = card;
  let lit = 0;
  guestArt = createRenderer(() => ({ card: { ...guest.card, lit }, layout: guest.layout }));
  guestArt.lit = (m) => { lit = m; };
  guestArt.preset(false);
  opened = false; vSide = 0; vTarget = 0; lightClock = 0;
  $('make').hidden = true;
  $('view').hidden = false;
  document.body.classList.add('viewing');
  $('btn-back').hidden = !previewing;
  $('envelope').hidden = false;
  $('opened').hidden = true;
  const to = guest.card.to;
  $('env-to').textContent = to ? 'To ' + to : 'For you';
  $('own').href = makeOwnUrl();
  $('vhint').textContent = 'Play with it: ' + PLAY[guest.card.scene] + '.';
  $('own-reply').textContent = guest.card.from ? `Send ${guest.card.from} one back, or make one for someone else.` : 'Make one for someone else.';
  window.scrollTo(0, 0);
  fontsReady(guest.card);
}
function showMaker() {
  guest = null;
  document.body.classList.remove('viewing');
  $('view').hidden = true;
  $('make').hidden = false;
  resize();
}

function openEnvelope() {
  $('envelope').classList.add('opening');
  sfx.rustle();
  setTimeout(() => {
    $('envelope').hidden = true;
    $('envelope').classList.remove('opening');
    $('opened').hidden = false;
    opened = true; lightClock = 0;
    resize();
  }, 650);
}
$('envelope').addEventListener('click', openEnvelope);
$('btn-turn').addEventListener('click', () => {
  vTarget = vTarget ? 0 : 1;
  $('btn-turn').textContent = vTarget ? 'Close the card' : 'Open the card';
  if (vTarget) sfx.open(); else sfx.rustle();
});
// the guest can light the windows too, and tap the front to open it
let vStir = null;
const vPoint = (e) => { const r = vcv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.height, y: (e.clientY - r.top) / r.height }; };
vcv.addEventListener('pointerdown', (e) => {
  if (!guest) return;
  const p = vPoint(e);
  if (vSide < 0.5) {
    if (play(guest, guestArt, p.x, p.y)) { lightClock = 99; vStir = { ...p, id: e.pointerId }; try { vcv.setPointerCapture(e.pointerId); } catch (err) { /* not a live pointer */ } return; }
  }
  $('btn-turn').click();
});
vcv.addEventListener('pointermove', (e) => {
  if (!vStir || e.pointerId !== vStir.id) return;
  const p = vPoint(e);
  if (shakeFrom(guest, guestArt, vStir, p)) { vStir.x = p.x; vStir.y = p.y; }
});
vcv.addEventListener('pointerup', () => { vStir = null; });
vcv.addEventListener('pointercancel', () => { vStir = null; });

// ---------- the loop ----------
function resize() {
  if (!$('make').hidden) cardPx = fitCanvas(cv, $('cardbox'));
  if (!$('view').hidden && !$('opened').hidden) vPx = fitCanvas(vcv, $('vbox'));
}
window.addEventListener('resize', resize);

frameLoop((dt) => {
  dt = Math.min(dt, 0.1);
  if (!$('make').hidden && cardPx) {
    makerArt.step(dt);
    cx.setTransform(1, 0, 0, 1, 0, 0);
    makerArt.draw(cx, cardPx, { side, selected: maker.selected >= 0 && side === 'front' ? maker.selected : null });
  }
  if (guest && opened && vPx) {
    // lights come on one by one once the card is out of its envelope
    lightClock += dt;
    let lit = 0, n = 0;
    for (let i = 0; i < guest.layout.lamps; i++) if (guest.isLit(i) && lightClock > 0.4 + (n++) * 0.35) lit |= 1 << i;
    guestArt.lit(lit);
    vSide += Math.sign(vTarget - vSide) * Math.min(Math.abs(vTarget - vSide), dt / 1.0);
    guestArt.step(dt);
    vx.setTransform(1, 0, 0, 1, 0, 0);
    guestArt.draw(vx, vPx, { side: vSide <= 0 ? 'front' : vSide >= 1 ? 'inside' : vSide, backdrop: '#231d3b' });
  }
}).start();

// ---------- the sound button ----------
function syncSound() { $('btn-sound').textContent = audio.on ? 'Sound: on' : 'Sound: off'; $('btn-sound').setAttribute('aria-pressed', String(audio.on)); }
$('btn-sound').addEventListener('click', () => { audio.toggle(); syncSound(); });
$('btn-help').addEventListener('click', () => { $('help').hidden = !$('help').hidden; });
$('help-close').addEventListener('click', () => { $('help').hidden = true; });

// ---------- start ----------
function route() {
  const code = codeInHash();
  const card = code ? decode(code) : null;
  if (card) { previewing = false; showGuest(createCard({ saved: card })); }
  else {
    if (code) toast("That card's link looks broken, so here is a fresh one to make");
    showMaker();
  }
}
window.addEventListener('hashchange', route);
buildTools();
showSide('front');
syncSound();
route();
fontsReady(maker.card).then(() => showStickers($('stickers').dataset.g || 'classic'));

expose('__card', {
  maker,
  get guest() { return guest; },
  get mode() { return $('view').hidden ? 'make' : 'view'; },
  get side() { return side; },
  get guestSide() { return vSide; },
  get opened() { return opened; },
  get art() { return makerArt; },
  get guestArt() { return guestArt; },
  play: (x, y) => play(maker, makerArt, x, y),
  showSide,
  link: () => linkFor(maker),
  openEnvelope,
  turn: () => $('btn-turn').click(),
  makeGif: (onP) => makeGif(maker, onP),
  makeVideo: () => makeVideo(maker),
  filmAt: (t) => filmAt(maker, t),
  text: () => JSON.stringify({ mode: $('view').hidden ? 'make' : 'view', side, card: maker.card, guest: guest && guest.card }),
});
