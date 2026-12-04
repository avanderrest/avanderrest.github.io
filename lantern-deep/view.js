/* Lantern Deep: the screen. The map shows the floor in pixel art with the hero walking the
   passages by lantern light, what happened floats up over it (damage, gold, what was found),
   the dice strip shows every roll, and the choices are buttons (or number keys). There is
   no story text (since 2026-12-04): only titles, labels and buttons. A choice goes to the
   sim. Saving, sound and the debug handle live here too. Nothing in here changes the rules.

   Turned round (the 'dm' role), the player fills the rooms ahead on the map (editor.js) and
   the adventurer in player.js plays the hero: its choices are shown but not pressable, and
   Continue makes its next move. */

import { createDelve, chooseQuest, questFor, startingHp } from './sim.js';
import { CLASSES, SKILLS, WEAPONS, ITEMS, MONSTERS, THEMES, STAT_NAME, STATS, FLOORS, DIR_NAME, XP_AT, BOSSES } from './content.js';
import { createPlayer } from './player.js';
import { createEditor } from './editor.js';
import { loadSheet, paintFloor, drawScene, iconCss, corridor, standAt, spotOf, T } from './art.js';
import { newSeed } from '../lib/rng.js';
import { store, setting } from '../lib/save.js';
import { readSeed, writeSeed } from '../lib/seed.js';
import { createAudio } from '../lib/audio.js';
import { frameLoop } from '../lib/loop.js';
import { expose } from '../lib/debug.js';

// ---------- constants ----------
// v2: rooms hold lists of creatures and things (sim.js upgrades a v1 save as it loads)
const save = store('lantern-deep-save-v2', { was: ['lantern-deep-save-v1'] });
const seenHelp = setting('lantern-deep-seen-help', false);
const audio = createAudio('lantern-deep-sound');
const WALK = 9, RUN = 14;            // tiles a second along a passage
const VIEW_TILES = 17;                // map tiles across the canvas's shorter side, roughly
const GROUP_NAME = { skill: (pool) => (pool === 'Mana' ? 'Cast a spell…' : pool === 'Faith' ? 'Call on your god…' : 'Use a skill…'), item: () => 'Use an item…' };
const GROUP_ICON = { skill: 129, item: 115 };
const BOSS_MENU = BOSSES.map((key) => ({ key, name: MONSTERS[key].name }));
// the Dungeon Master's mode
const PICK_SHOW = 380;                // ms the adventurer's pick glows before it happens
const TAP = 6;                        // css px a press may move and still be a tap on the map, not a drag

const $ = (s) => document.querySelector(s);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const icon = (idx, px) => `<i data-icon style="width:${px}px;height:${px}px;${iconCss(idx, px)}"></i>`;

// ---------- the game ----------
const urlSeed = readSeed();
let saved = save.load();
let record = null;
if (saved && urlSeed != null && saved.seed !== urlSeed) { record = saved.record; saved = null; }
const g = createDelve({ saved, seed: urlSeed ?? newSeed(), rnd: Math.random, on: onEvent });
if (record) g.S.record = record;
writeSeed(g.S.seed);
let lastRolls = [];
let openGroup = null, busy = false;
// the adventurer who plays the hero when the player is the Dungeon Master
let player = createPlayer(), aiPick = null;
let dmBoss = null;                    // the boss chosen on the new-game screen, or null for the dice's pick
let pickCls = 'fighter';              // the hero picked on the new-game screen, shown before they go down
const isDM = () => g.S.role === 'dm';
// The tabs (index.html): on a phone they switch the one panel under the map between the story,
// the hero and the map tools; on a tablet a Dungeon Master's story column and map tools. A wide
// screen shows everything and has none (style.css decides which tabs show where).
let tab = 'story';
const heroUp = () => isDM() && ['explore', 'fight', 'shop'].includes(g.S.mode);


// the map's picture of things
let sheet = null, floorCanvas = null, floorKey = '';
const hero = { x: 0, y: 0, path: [], speed: WALK, flip: false, bob: 0 };
const cam = { x: 0, y: 0 };
const fx = [];
let time = 0;

function onEvent(t, e) {
  switch (t) {
    case 'roll': case 'foeroll': sfx.dice(); break;
    case 'hit': sfx.hit(e.how === 'crit'); break;
    case 'hurt': sfx.hurt(); break;
    case 'gold': sfx.coin(); break;
    case 'item': case 'equip': sfx.pick(); break;
    case 'level': sfx.level(); break;
    case 'heal': if (e.n) sfx.heal(); break;
    case 'enter': sfx.step(); break;
    case 'dead': sfx.dead(); break;
    case 'won': sfx.won(); break;
    case 'trap': case 'mimic': case 'spotted': case 'wanderer': sfx.alarm(); break;
  }
}

// One choice, start to finish: the sim resolves it, the map shows what happened, and
// everything is saved.
async function choose(id) {
  if (busy) return false;
  // the quest is the one picked on the new-game screen, or the dice's
  const extra = id.startsWith('class:') ? { quest: dmBoss ? questFor(dmBoss) : chooseQuest(g.S.seed) } : null;
  const res = g.act(id, extra);
  if (!res.ok) return false;
  openGroup = null;
  if (res.events.some((e) => e.t === 'begin')) player = createPlayer();
  if (res.events.some((e) => e.t === 'new')) { writeSeed(g.S.seed); floorKey = ''; }
  if (res.events.some((e) => ['new', 'begin', 'descend'].includes(e.t))) { editor.reset(); camOff.x = camOff.y = 0; }
  lastRolls = res.events.filter((e) => e.t === 'roll' || e.t === 'foeroll');
  moveHero(res.events);
  effects(res.events);
  save.save(g.S);
  render();
  return true;
}

// ---------- the adventurer (the Dungeon Master's mode) ----------
// One move each time the Dungeon Master presses Continue. The pick glows on the list for
// a moment first, then the map shows what happened, and it waits again.
async function aiTurn() {
  if (!heroUp() || busy || aiPick) return false;
  const id = player.choose(g, g.choices());
  if (!id || !isDM()) { render(); return false; }
  aiPick = id; renderChoices(); renderRole();
  await new Promise((r) => setTimeout(r, PICK_SHOW));
  aiPick = null;
  return choose(id);
}

// ---------- the hero on the map ----------
function dirBetween(a, b) { for (const d of 'nesw') if (a.exits[d] === b.id) return d; return null; }
function placeHero() {
  const S = g.S; if (!S.map) return;
  const rm = S.map.rooms[S.at], from = S.from != null ? S.map.rooms[S.from] : null;
  const p = standAt(rm, from ? dirBetween(rm, from) : null);
  hero.x = p.x; hero.y = p.y; hero.path = [];
  cam.x = hero.x + T / 2; cam.y = hero.y + T / 2;
}
function moveHero(events) {
  const S = g.S;
  if (!S.map) return;
  if (events.some((e) => e.t === 'descend' || e.t === 'begin' || e.t === 'new')) { placeHero(); return; }
  for (const e of events) {
    if (e.t !== 'enter' || S.from == null) continue;
    const a = S.map.rooms[S.from], b = S.map.rooms[e.room], d = dirBetween(a, b);
    if (!d) continue;
    const path = [];
    for (const [x, y] of corridor(a, b, d)) path.push({ x: x * T, y: y * T });
    const end = standAt(b, dirBetween(b, a));
    path.push(end);
    hero.path = path;
    hero.speed = e.how === 'flee' || e.how === 'retreat' ? RUN : WALK;
  }
}
function effects(events) {
  const S = g.S; if (!S.map) return;
  const rm = S.map.rooms[S.at];
  // over the creature it happened to (events carry its place in the room)
  const foeXY = (e) => { const i = e.fi != null && e.fi >= 0 && rm.foes[e.fi] ? e.fi : 0; if (!rm.foes.length) return [(rm.x + rm.w / 2) * T, (rm.y + rm.h / 2) * T - T]; const p = spotOf(rm, rm.foes, i); return [p.x + T / 2, p.y]; };
  let k = 0;
  for (const e of events) {
    const delay = k * 0.18;
    const [foeX, foeY] = foeXY(e);
    if (e.t === 'hit' && e.by === 'hero') { fx.push({ kind: 'slash', x: foeX, y: foeY + 8, age: -delay, life: 0.35 }); fx.push({ kind: 'num', x: foeX, y: foeY, text: '-' + e.n, color: e.how === 'crit' ? '#ffd34d' : '#fff1d6', age: -delay, life: 1.1 }); k++; }
    if (e.t === 'hurt') { fx.push({ kind: 'num', x: hero.x + 8, y: hero.y, text: '-' + e.n, color: '#ff6a52', age: -delay, life: 1.1 }); k++; }
    if (e.t === 'heal' && e.n) { fx.push({ kind: 'num', x: hero.x + 8, y: hero.y, text: '+' + e.n, color: '#8fe07a', age: -delay, life: 1.2 }); k++; }
    if (e.t === 'gold') { fx.push({ kind: 'num', x: hero.x + 8, y: hero.y - 6, text: `+${e.n}g`, color: '#ffd34d', age: -delay, life: 1.3 }); k++; }
    if (e.t === 'kill') fx.push({ kind: 'spark', x: foeX, y: foeY + 8, color: '#ffe6a3', age: -delay, life: 0.6 });
    if (e.t === 'level') fx.push({ kind: 'spark', x: hero.x + 8, y: hero.y + 8, color: '#c9a2ff', age: -delay, life: 0.9 });
    if (e.t === 'miss' && e.by === 'hero') fx.push({ kind: 'num', x: foeX, y: foeY, text: 'miss', color: '#cfc4b0', age: -delay, life: 0.9 });
    if (e.t === 'miss' && e.by === 'foe') fx.push({ kind: 'num', x: hero.x + 8, y: hero.y, text: 'miss', color: '#cfc4b0', age: -delay, life: 0.9 });
    // what happened, as a word or two over the hero
    const word = WORDS[e.t] && WORDS[e.t](e);
    if (word) { fx.push({ kind: 'num', x: hero.x + 8, y: hero.y - 10, text: word, color: WORD_GOOD.has(e.t) ? '#9fe8ff' : '#ff9a7a', age: -delay, life: 1.6 }); k++; }
  }
}

// the floating word for an event (a label, not a sentence); good news in blue, bad in red
const WORDS = {
  item: (e) => `+${e.name}${e.n > 1 ? ` ×${e.n}` : ''}`, equip: (e) => `+${e.name}`, gift: (e) => `+${e.name}`,
  level: (e) => `Level ${e.lvl}`, boost: (e) => `${STAT_NAME[e.stat]} ${e.to}`, mapped: () => 'Floor mapped',
  blessed: () => 'Blessed', cured: () => 'Cured', disarmed: () => 'Disarmed', sneaked: () => 'Slipped past',
  calmed: () => 'Talked down', escape: () => 'Escaped', cache: () => 'Hidden cache', pool: (e) => `+${e.n}`,
  trap: () => 'Trapped!', mimic: () => 'Mimic!', snare: () => 'Snare!', poisoned: () => 'Poisoned',
  spotted: () => 'Spotted!', wanderer: () => 'Ambushed!', charge: () => 'Charge!', insulted: () => 'Refused',
  unmoved: () => 'Unmoved', cornered: () => 'Cornered',
};
const WORD_GOOD = new Set(['item', 'equip', 'gift', 'level', 'boost', 'mapped', 'blessed', 'cured', 'disarmed', 'sneaked', 'calmed', 'escape', 'cache', 'pool']);

// ---------- the map, every frame ----------
const canvas = $('#ld-map'), ctx = canvas.getContext('2d');
const editor = createEditor({ g, root: $('#ld-editor'), icon, esc, onChange: () => { save.save(g.S); } });
function frame(dt) {
  time += dt;
  const S = g.S;
  const w = Math.round(canvas.clientWidth * devicePixelRatio), h = Math.round(canvas.clientHeight * devicePixelRatio);
  if (!w || !h) return;
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  if (!sheet || !S.map) { title(ctx, w, h); return; }
  const seen = isDM() ? g.editable() : [];
  const key = S.seed + ':' + S.floor + ':' + S.map.rooms.map((r) => (r.visited ? 1 : 0)).join('') + (S.map.revealed ? 'R' : '') + ':' + seen.join(',');
  if (key !== floorKey) { floorCanvas = paintFloor(S.map, sheet, S.floor, new Set(seen)); floorKey = key; }
  // walk the path
  let moving = false;
  if (hero.path.length) {
    const p = hero.path[0], dx = p.x - hero.x, dy = p.y - hero.y, d = Math.hypot(dx, dy), step = hero.speed * T * dt;
    if (Math.abs(dx) > 0.5) hero.flip = dx < 0;
    if (d <= step) { hero.x = p.x; hero.y = p.y; hero.path.shift(); } else { hero.x += dx / d * step; hero.y += dy / d * step; }
    moving = true;
  }
  hero.bob = moving ? Math.abs(Math.sin(time * 14)) * 1.5 : 0;
  const s = Math.max(2, Math.round(Math.min(w, h * 1.4) / (VIEW_TILES * T)));
  const tx = hero.x + T / 2 + camOff.x, ty = hero.y + T / 2 + camOff.y, k = Math.min(1, dt * 6);
  cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k;
  mapView = { ox: Math.round(w / 2 - cam.x * s), oy: Math.round(h / 2 - cam.y * s), s };
  $('#ld-recentre').hidden = !(camOff.x || camOff.y);
  for (const f of fx) f.age += dt;
  while (fx.length && fx[0].age > fx[0].life) fx.shift();
  const fxNow = fx.filter((f) => f.age >= 0);
  const blessed = S.hero && S.hero.bless;
  drawScene(ctx, sheet, floorCanvas, { cam, scale: s, w, h, time }, {
    map: S.map, at: S.at, floor: S.floor, fight: S.mode === 'fight', target: S.fight ? S.fight.target : -1,
    hero: { x: hero.x, y: hero.y, sprite: CLASSES[S.hero.cls].sprite, flip: hero.flip, bob: hero.bob }, fx: fxNow,
    dm: isDM() ? editor.scene() : null,
  }, blessed ? 5.4 : 4.6);
}
// The Dungeon Master works on the map itself: a tap is handed to the editor as a tile, a drag
// looks around (Back to the hero undoes it). Both from pointer events, so a finger, a pen
// and a mouse all work; the canvas takes no touch scrolling while it is the editor.
let mapView = null, press = null;
const camOff = { x: 0, y: 0 };
function tileAt(ev) {
  if (!mapView) return null;
  const r = canvas.getBoundingClientRect();
  const px = (ev.clientX - r.left) * (canvas.width / r.width), py = (ev.clientY - r.top) * (canvas.height / r.height);
  return { x: Math.floor((px - mapView.ox) / mapView.s / T), y: Math.floor((py - mapView.oy) / mapView.s / T) };
}
canvas.addEventListener('pointerdown', (ev) => {
  if (!isDM() || !g.S.map) return;
  press = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, drag: false, ox: camOff.x, oy: camOff.y };
  try { canvas.setPointerCapture(ev.pointerId); } catch (e) { /* a pointer the browser no longer tracks */ }
});
canvas.addEventListener('pointermove', (ev) => {
  if (!isDM() || !g.S.map) return;
  if (press && press.id === ev.pointerId) {
    const dx = ev.clientX - press.x, dy = ev.clientY - press.y;
    if (!press.drag && Math.hypot(dx, dy) > TAP) press.drag = true;
    if (press.drag && mapView) { const k = (canvas.width / canvas.getBoundingClientRect().width) / mapView.s; camOff.x = press.ox - dx * k; camOff.y = press.oy - dy * k; }
    return;
  }
  if (ev.pointerType === 'mouse') {
    const t = tileAt(ev); editor.hoverAt(t && t.x, t && t.y);
    const h = editor.state.hover;
    canvas.style.cursor = h ? (h.ok ? 'copy' : 'not-allowed') : '';
  }
});
canvas.addEventListener('pointerup', (ev) => {
  if (!press || press.id !== ev.pointerId) return;
  const was = press; press = null;
  if (was.drag) return;
  const t = tileAt(ev);
  if (t) editor.tap(t.x, t.y);
});
canvas.addEventListener('pointercancel', () => { press = null; });
canvas.addEventListener('pointerleave', () => editor.hoverAt(null));
function title(c, w, h) {
  c.fillStyle = '#0a080b'; c.fillRect(0, 0, w, h);
  const gr = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.min(w, h) * 0.55);
  const k = 0.9 + 0.08 * Math.sin(time * 7) + 0.04 * Math.sin(time * 19);
  gr.addColorStop(0, `rgba(255,170,80,${0.28 * k})`); gr.addColorStop(1, 'rgba(255,170,80,0)');
  c.fillStyle = gr; c.fillRect(0, 0, w, h);
  if (sheet) {
    const ids = Object.values(CLASSES).map((x) => x.sprite);
    // as big as fits: the four heroes side by side must fit the frame's width too (a tall, narrow map)
    const s = Math.max(2, Math.floor(Math.min(Math.min(w, h) / 70, w / (ids.length * T * 1.6 + T))));
    c.imageSmoothingEnabled = false;
    const total = ids.length * T * s * 1.6;
    ids.forEach((id, i) => {
      const x = w / 2 - total / 2 + i * T * s * 1.6 + T * s * 0.3, y = h / 2 - T * s / 2 + Math.round(Math.sin(time * 2 + i) * s);
      c.fillStyle = 'rgba(0,0,0,0.4)'; c.beginPath(); c.ellipse(x + T * s / 2, h / 2 + T * s * 0.45, T * s * 0.35, T * s * 0.1, 0, 0, 7); c.fill();
      c.drawImage(sheet, (id % 12) * T, Math.floor(id / 12) * T, T, T, x, y, T * s, T * s);
    });
  }
}

// ---------- the panel ----------
function render() {
  const S = g.S;
  setTitle(heading());
  renderDice();
  renderRole();
  renderChoices();
  renderEditor();
  renderSheet();
  $('#ld-floor').textContent = S.map ? `Floor ${S.floor} of ${FLOORS} · ${THEMES[S.floor - 1].name}` : '';
  $('#ld-maplabel').textContent = S.map ? S.map.rooms[S.at].name.replace(/^the /, '') : '';
}
// the panel's heading: what the hero faces now, or how the delve ended
function heading() {
  const S = g.S;
  if (!S.map || S.mode === 'create') return '';
  if (S.mode === 'won') return 'Victory';
  if (S.mode === 'dead') return `Fallen on floor ${S.floor}`;
  if (S.mode === 'fight') { const f = g.foe(); return f ? `Fight: ${cap(f.name || MONSTERS[f.kind].name.replace(/^the /, ''))}` : 'Fight'; }
  if (S.mode === 'shop') return 'The pedlar';
  if (S.hero && S.hero.boosts > 0) return 'Level up';
  return cap(S.map.rooms[S.at].name.replace(/^the /, ''));
}
function setTitle(t) { const h = $('#ld-title'); h.textContent = t || ''; h.hidden = !t; }
function renderDice() {
  const box = $('#ld-dice'); box.innerHTML = '';
  const S = g.S;
  for (const r of lastRolls) {
    const foe = r.t === 'foeroll';
    const good = foe ? !r.ok : r.ok;
    const who = foe ? (r.fname || cap(MONSTERS[r.foe].name.replace(/^the /, ''))) : r.what === 'attack' ? 'Attack' : `${(r.stat || '').toUpperCase()} ${r.what}`;
    const total = r.die + r.mod;
    const verdict = foe ? (r.ok ? 'Hits you' : 'Misses') : r.what === 'attack' ? (r.ok ? (r.crit ? 'Critical!' : 'Hit') : 'Miss') : r.ok ? 'Success' : 'Failure';
    const vs = foe || r.what === 'attack' ? `AC ${r.dc}` : `DC ${r.dc}`;
    const pill = el('span', `ld-roll ${good ? 'ok' : 'no'}${foe ? ' foe' : ''}${r.die === 20 ? ' crit' : ''}`,
      `<span class="ld-d20">${r.die}</span><span>${esc(who)} ${r.mod >= 0 ? '+' : '−'}${Math.abs(r.mod)} = ${total} vs ${vs}${r.adv ? ' · adv.' : ''}</span><span class="ld-verdict">${verdict}</span>`);
    box.appendChild(pill);
  }
  void S;
}
function renderChoices() {
  const list = $('#ld-choices'); list.innerHTML = '';
  $('.ld-choices').classList.toggle('ld-wait', busy);
  const S = g.S, cs = g.choices();
  // turned round, the hero's choices are the AI's to make: shown, never pressed
  const watching = isDM() && (S.mode === 'explore' || S.mode === 'fight' || S.mode === 'shop');
  $('.ld-choices').classList.toggle('ld-watch', watching);
  const picked = aiPick && cs.find((c) => c.id === aiPick);
  if (S.mode === 'create') return;    // the new-game screen stands in for the list
  const groups = {};
  for (const c of cs) if (c.group === 'skill' || c.group === 'item') (groups[c.group] = groups[c.group] || []).push(c);
  const rows = [];
  const seen = new Set();
  for (const c of cs) {
    const gname = c.group && groups[c.group] && groups[c.group].length >= 2 ? c.group : null;
    if (watching && gname) {
      // groups stay folded, except that the AI's pick stands in for its own group's row
      if (picked && picked.group === gname) { if (c.id === aiPick) rows.push({ c }); continue; }
      if (!seen.has(gname)) { seen.add(gname); rows.push({ group: gname, n: groups[gname].length }); }
      continue;
    }
    if (watching) { rows.push({ c }); continue; }
    if (openGroup) { if (c.group === openGroup) rows.push({ c }); continue; }
    if (gname) { if (!seen.has(gname)) { seen.add(gname); rows.push({ group: gname, n: groups[gname].length }); } continue; }
    rows.push({ c });
  }
  if (openGroup) rows.push({ back: true });
  rows.forEach((row, i) => {
    const li = el('li', openGroup && !row.back ? 'ld-sub' : '');
    const b = el('button', 'ld-choice');
    b.type = 'button';
    b.dataset.key = String(i + 1);
    let label, tag = '', em = '', ic, sub = '';
    if (row.back) { label = 'Back'; ic = 45; b.onclick = () => { openGroup = null; renderChoices(); }; }
    else if (row.group) {
      label = GROUP_NAME[row.group](S.hero ? CLASSES[S.hero.cls].pool : ''); ic = GROUP_ICON[row.group];
      tag = row.group === 'skill' ? `${CLASSES[S.hero.cls].pool} ${S.hero.pool}/${g.poolMax()}` : `${row.n} to hand`;
      b.onclick = () => { openGroup = row.group; renderChoices(); };
    } else {
      const c = row.c;
      label = c.label;
      tag = c.tag || ''; ic = c.icon;
      if (c.check) { tag = `${c.check.stat.toUpperCase()} check${c.check.adv ? ' · adv.' : ''}`; em = `${Math.round(c.chance * 100)}% · ${c.verb === 'go' ? '' : ''}`.replace(/ · $/, ''); }
      else if (c.chance != null) em = `${Math.round(c.chance * 100)}% to hit`;
      if (c.verb === 'go' && !c.group) { em = c.tag && c.tag !== 'Unexplored' ? cap(DIR_NAME[c.id.slice(3)]) : ''; tag = c.tag === 'Unexplored' ? 'Unexplored' : cap(c.tag); }
      if (c.verb === 'class') tag = '';
      b.disabled = !!c.disabled || busy || watching;
      b.onclick = () => choose(c.id);
      if (c.id === aiPick) b.classList.add('ld-picked');
    }
    if (watching && row.group) b.disabled = true;
    b.innerHTML = `<span class="ld-num">${i + 1}</span><span class="ld-badge">${icon(ic, 28)}</span>` +
      `<span class="ld-label">${esc(label)}${sub ? `<small>${esc(sub)}</small>` : ''}</span>` +
      (tag ? `<span class="ld-tag">${esc(tag)}${em ? `<em>${esc(em)}</em>` : ''}</span>` : '<span></span>');
    b.style.animationDelay = `${i * 0.04}s`;
    li.appendChild(b); list.appendChild(li);
  });
}
// Above the choices: before a delve, the mode, the boss and the hero;
// during a Dungeon Master's delve, who plays the hero, and Continue.
function renderRole() {
  const box = $('#ld-role'), S = g.S;
  const seg = (attr, val, on, label) => `<button type="button" class="ld-seg${on ? ' on' : ''}" data-${attr}="${val}" aria-pressed="${on}">${label}</button>`;
  if (S.mode === 'create') {
    box.innerHTML = newGame(seg);
    box.hidden = false;
    box.querySelectorAll('[data-hero]').forEach((b) => b.onclick = () => { pickCls = b.dataset.hero; renderRole(); });
    box.querySelector('#ld-begin').onclick = () => choose('class:' + pickCls);
  } else if (isDM() && S.hero && S.mode !== 'dead' && S.mode !== 'won') {
    box.innerHTML = `<div class="ld-ctl"><p class="ld-role-q">Adventurer: ${esc(S.hero.name)}${aiPick ? ' · deciding…' : ''}</p>
      ${heroUp() ? `<button type="button" class="ld-continue" id="ld-continue"${aiPick || busy ? ' disabled' : ''}>Continue <span aria-hidden="true">▶</span></button>` : ''}</div>`;
    box.hidden = false;
  } else { box.innerHTML = ''; box.hidden = true; return; }
  box.querySelectorAll('[data-role]').forEach((b) => b.onclick = () => { g.setRole(b.dataset.role); save.save(g.S); render(); });
  box.querySelectorAll('[data-boss]').forEach((b) => b.onclick = () => { dmBoss = b.dataset.boss || null; renderRole(); });
  const cont = box.querySelector('#ld-continue');
  if (cont) cont.onclick = () => aiTurn();
}

// The new-game screen, all that shows before a delve: the mode, the boss, and who goes down (the four heroes, the picked one's numbers beside them), then go.
function newGame(seg) {
  const K = CLASSES[pickCls], hp = startingHp(pickCls);
  const sign = (v) => { const m = Math.floor((v - 10) / 2); return `${m >= 0 ? '+' : '−'}${Math.abs(m)}`; };
  const heroes = Object.keys(CLASSES).map((c) => { const H = CLASSES[c], on = c === pickCls;
    return `<button type="button" class="ld-hero${on ? ' on' : ''}" data-hero="${c}" aria-pressed="${on}">${icon(H.sprite, 48)}<b>${esc(g.S.names[c])}</b><small>${esc(H.race)} ${esc(H.name)}</small></button>`; }).join('');
  const skills = K.skills.map((k) => `<li>${icon(SKILLS[k].icon, 20)}${esc(SKILLS[k].name)} <small>${SKILLS[k].cost ? `${SKILLS[k].cost} ${esc(K.pool.toLowerCase())}` : 'free'}</small></li>`).join('');
  const kit = K.kit.map(([id, n]) => `<li>${icon(ITEMS[id].sprite, 20)}${esc(ITEMS[id].name)}${n > 1 ? ` ×${n}` : ''}</li>`).join('');
  return `<section class="ld-new-part"><h2>Mode</h2>
      <div class="ld-segs">${seg('role', 'hero', !isDM(), 'Play the hero')}${seg('role', 'dm', isDM(), 'Dungeon Master')}</div></section>
    <section class="ld-new-part"><h2>Boss</h2>
      <div class="ld-segs ld-bosses">${seg('boss', '', !dmBoss, 'Random')}${BOSS_MENU.map((b) => seg('boss', b.key, dmBoss === b.key, esc(b.name.replace(/^the /, '')))).join('')}</div></section>
    <section class="ld-new-part"><h2>Hero</h2>
      <div class="ld-heroes">${heroes}</div>
      <div class="ld-hero-sheet">
        <ul class="ld-hero-nums"><li><b>${hp}</b> HP</li><li><b>${K.ac}</b> AC</li><li><b>${K.poolBase}</b> ${esc(K.pool)}</li><li>${icon(WEAPONS[K.weapon].sprite, 20)}<b>${esc(WEAPONS[K.weapon].name)}</b> ${WEAPONS[K.weapon].dice}</li></ul>
        <dl class="ld-hero-stats">${STATS.map((st) => `<div><dt>${esc(STAT_NAME[st])}</dt><dd>${K.stats[st]}<small>${sign(K.stats[st])}</small></dd></div>`).join('')}</dl>
        <div class="ld-hero-lists"><div><h3>Skills</h3><ul>${skills}</ul></div><div><h3>Carries</h3><ul>${kit}</ul></div></div>
      </div></section>
    <div class="ld-new-go"><button type="button" class="ld-continue" id="ld-begin">Go down as ${esc(g.S.names[pickCls])} <span aria-hidden="true">▶</span></button></div>`;
}

// the map editor's panel, the tabs, and the table laid out for them
function renderEditor() {
  const on = isDM() && !!g.S.map && g.S.mode !== 'dead' && g.S.mode !== 'won';
  $('#ld-editor').hidden = !on;
  $('.ld-table').classList.toggle('ld-dmplay', on);
  canvas.classList.toggle('ld-editing', on);
  if (on) editor.render();
  renderTabs();
}
function renderTabs() {
  const table = $('.ld-table');
  table.classList.toggle('ld-new', g.S.mode === 'create');
  if (!table.classList.contains('ld-dmplay') && tab === 'tools') tab = 'story';
  // a tablet has no Hero tab: the hero is always under the map there
  if (tab === 'hero' && innerWidth >= 720) tab = 'story';
  table.dataset.tab = tab;
  document.querySelectorAll('.ld-tab').forEach((b) => { const cur = b.dataset.tab === tab; b.classList.toggle('on', cur); b.setAttribute('aria-pressed', cur); });
}
function showTab(k) { tab = k; renderTabs(); }
document.querySelectorAll('.ld-tab').forEach((b) => b.onclick = () => showTab(b.dataset.tab));

function renderSheet() {
  const S = g.S, H = S.hero;
  const portrait = $('#ld-portrait');
  $('.ld-sheet').classList.toggle('ld-empty', !H);
  if (!H) {
    $('#ld-name').textContent = 'Who goes down?';
    portrait.innerHTML = `<i style="position:absolute;left:calc(50% - 32px);top:calc(50% - 30px);width:64px;height:64px;${iconCss(29, 64)}"></i>`;
    for (const id of ['hp', 'pool', 'xp']) { $(`#ld-${id}`).textContent = ''; $(`#ld-${id}-fill`).style.width = '0'; }
    $('#ld-chips').innerHTML = `<span>Delves ${S.record.runs}</span><span>Won ${S.record.wins}</span><span>Deepest ${S.record.deepest || '—'}</span>`;
    $('#ld-stats').innerHTML = ''; $('#ld-bag').innerHTML = '';
    return;
  }
  const K = CLASSES[H.cls];
  $('#ld-name').textContent = `${H.name} · ${K.race} ${K.name} · Lv ${H.lvl}`;
  portrait.innerHTML = `<i style="position:absolute;left:calc(50% - 32px);top:calc(50% - 30px);width:64px;height:64px;${iconCss(K.sprite, 64)}"></i>`;
  const bar = (id, v, max, text) => { $(`#ld-${id}-fill`).style.width = `${Math.max(0, Math.min(1, v / max)) * 100}%`; $(`#ld-${id}`).textContent = text; };
  bar('hp', H.hp, H.maxHp, `HP ${H.hp} / ${H.maxHp}`);
  bar('pool', H.pool, g.poolMax(), `${K.pool} ${H.pool} / ${g.poolMax()}`);
  const next = XP_AT[H.lvl + 1], here = XP_AT[H.lvl];
  bar('xp', next ? H.xp - here : 1, next ? next - here : 1, next ? `XP ${H.xp} / ${next}` : `XP ${H.xp} · max level`);
  const chips = [`<span class="gold">${H.gold} gold</span>`, `<span>AC ${g.ac()}</span>`];
  if (H.poison) chips.push('<span class="warn">Poisoned</span>');
  if (H.bless) chips.push('<span class="bless">Blessed</span>');
  if (H.boosts) chips.push('<span class="bless">Level up!</span>');
  $('#ld-chips').innerHTML = chips.join('');
  $('#ld-stats').innerHTML = STATS.map((s) => { const v = H.stats[s], m = Math.floor((v - 10) / 2); return `<dt>${STAT_NAME[s]}</dt><dd>${v}<small>${m >= 0 ? '+' : '−'}${Math.abs(m)}</small></dd>`; }).join('');
  const W = WEAPONS[H.weapon];
  const slots = [`<div class="ld-slot eq" title="${esc(W.name)} (${W.dice})">${icon(W.sprite, 32)}</div>`];
  if (H.shield) slots.push(`<div class="ld-slot eq" title="${esc(ITEMS[H.shield].name)} (+${ITEMS[H.shield].ac} AC)">${icon(ITEMS[H.shield].sprite, 32)}</div>`);
  for (const k of K.skills) slots.push(`<div class="ld-slot" title="${esc(SKILLS[k].name)} (${K.pool} ${SKILLS[k].cost})">${icon(SKILLS[k].icon, 32)}</div>`);
  for (const b of H.bag) slots.push(`<div class="ld-slot" title="${esc(ITEMS[b.id].name)}">${icon(ITEMS[b.id].sprite, 32)}<b>${b.n}</b></div>`);
  fitBag(slots);
}
// The bag fills the room beside the hero, exactly as tall as the hero's box: as many rows and
// columns of square slots as makes them biggest, never fewer slots than the hero carries (and
// at least 16, so it reads as a bag). On a phone it is two rows of eight under the hero.
const BAG_GAP = 5, BAG_PAD = 8;
let bagSlots = [];
function fitBag(slots = bagSlots) {
  bagSlots = slots;
  const bag = $('#ld-bag'), filled = slots.filter((x) => !/^<div class="ld-slot"><\/div>$/.test(x));
  const need = Math.max(16, filled.length);
  let cols = 8, rows = 2, size = null;
  if (innerWidth >= 720 && bag.clientHeight && bag.clientWidth) {
    const W = bag.clientWidth - BAG_PAD * 2, Hh = bag.clientHeight - BAG_PAD * 2;
    let best = 0;
    for (let r = 1; r <= 6; r++) {
      const c = Math.ceil(need / r), sz = Math.floor(Math.min((W - (c - 1) * BAG_GAP) / c, (Hh - (r - 1) * BAG_GAP) / r));
      if (sz > best) { best = sz; cols = c; rows = r; }
    }
    size = best;
  }
  const out = filled.slice();
  while (out.length < cols * rows) out.push('<div class="ld-slot"></div>');
  bag.style.gridTemplateColumns = size ? `repeat(${cols}, ${size}px)` : `repeat(${cols}, minmax(0, 1fr))`;
  bag.style.gridAutoRows = size ? `${size}px` : '';
  bag.innerHTML = out.join('');
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

function closeDialog() { $('#ld-dialog').hidden = true; $('#ld-dialog').dataset.kind = ''; }

// Abandon this delve for a fresh dungeon. A living hero is asked about first; the record
// (runs, wins, deepest) carries over, and an abandoned delve does not count as a run.
function startOver() {
  if (busy) return;
  if (g.S.mode === 'create' || g.S.mode === 'dead' || g.S.mode === 'won') { restart(); return; }
  const body = $('#ld-dialog-body');
  const who = g.S.hero ? esc(g.S.hero.name || 'your hero') : 'your hero';
  body.innerHTML = `<h2>Start over?</h2>
    <p>Leave ${who} on floor ${g.S.floor} and begin a new delve in a new dungeon. This one cannot be picked up again.</p>
    <div class="ld-row"><button class="big quiet" type="button" id="ld-keep">Keep going</button><button class="big" type="button" id="ld-over">Start over</button></div>`;
  $('#ld-dialog').dataset.kind = 'restart';
  $('#ld-dialog').hidden = false;
  $('#ld-keep').onclick = closeDialog;
  $('#ld-over').onclick = () => { closeDialog(); restart(); };
}
function restart() {
  if (busy) return;
  g.newRun(newSeed());
  writeSeed(g.S.seed);
  floorKey = ''; lastRolls = []; openGroup = null; fx.length = 0;
  editor.reset(); camOff.x = camOff.y = 0;
  save.save(g.S);
  placeHero();
  render();
}

function howTo() {
  const body = $('#ld-dialog-body');
  body.innerHTML = `<h2>How to play</h2>
    <ul>
      <li><b>Goal:</b> reach the boss on floor 5 and kill it.</li>
      <li><b>Choose</b> from the list, or press its number. A risky choice shows the stat it tests and your chance; every roll shows under the map.</li>
      <li><b>Passages</b> show a clue when you notice one (better Wisdom, more clues).</li>
      <li><b>Fights</b> go round by round: attack, skills, potions, dodge or flee. <b>Sneak</b> (DEX) or <b>talk</b> (CHA) to get past instead.</li>
      <li><b>Chests:</b> check for traps before opening. <b>Rest</b> at a campfire, or once a floor anywhere quiet.</li>
      <li><b>Stairs</b> are in the room furthest from where you came in. Death ends the delve. The seed is in the address bar.</li>
      <li><b>Dungeon Master mode:</b> the adventurer plays the hero. Pick a creature or thing under the map and tap a tile in a glowing room to place it; tap it again to set its options. <b>Continue</b> (or space) for each move.</li>
    </ul>
    <p class="ld-note">Map and sprites: Kenney’s Tiny Dungeon (CC0).</p>
    <div class="ld-row"><button class="big" type="button" id="ld-go">Play</button></div>`;
  $('#ld-dialog').dataset.kind = 'help';
  $('#ld-dialog').hidden = false;
  $('#ld-go').onclick = () => { seenHelp.set(true); closeDialog(); };
}

// ---------- sound ----------
const sfx = {
  dice() { for (let i = 0; i < 4; i++) audio.noise({ dur: 0.04, vol: 0.05, filter: 'bandpass', freq: 2400 + i * 300, q: 3, delay: i * 0.05 }); },
  hit(crit) { audio.noise({ dur: 0.12, vol: 0.09, filter: 'lowpass', freq: 900, delay: 0.2 }); audio.tone({ freq: crit ? 220 : 140, to: 60, dur: 0.14, type: 'triangle', vol: 0.08, delay: 0.2 }); },
  hurt() { audio.tone({ freq: 110, to: 55, dur: 0.22, type: 'sawtooth', vol: 0.05, delay: 0.3 }); },
  coin() { audio.tone({ freq: 1320, dur: 0.08, type: 'square', vol: 0.025, delay: 0.1 }); audio.tone({ freq: 1760, dur: 0.12, type: 'square', vol: 0.025, delay: 0.17 }); },
  pick() { audio.tone({ freq: 660, to: 880, dur: 0.1, type: 'triangle', vol: 0.05 }); },
  heal() { audio.tone({ freq: 440, to: 880, dur: 0.35, type: 'sine', vol: 0.05 }); },
  level() { [523, 659, 784, 1046].forEach((f, i) => audio.tone({ freq: f, dur: 0.22, type: 'triangle', vol: 0.06, delay: i * 0.1 })); },
  step() { audio.noise({ dur: 0.06, vol: 0.03, filter: 'lowpass', freq: 500 }); audio.noise({ dur: 0.06, vol: 0.03, filter: 'lowpass', freq: 450, delay: 0.16 }); },
  alarm() { audio.tone({ freq: 330, to: 220, dur: 0.25, type: 'sawtooth', vol: 0.05 }); },
  dead() { [392, 330, 262, 196].forEach((f, i) => audio.tone({ freq: f, dur: 0.5, type: 'triangle', vol: 0.06, delay: i * 0.3 })); },
  won() { [523, 659, 784, 659, 784, 1046].forEach((f, i) => audio.tone({ freq: f, dur: 0.3, type: 'triangle', vol: 0.06, delay: i * 0.14 })); },
};
function soundLabel() { $('#ld-sound').innerHTML = `<span class="lg">♪ Sound ${audio.on ? 'on' : 'off'}</span><span class="sm">${audio.on ? '♪' : '<s>♪</s>'}</span>`; }

// ---------- input ----------
$('#ld-sound').onclick = () => { audio.toggle(); soundLabel(); };
$('#ld-howto').onclick = howTo;
$('#ld-restart').onclick = startOver;
$('#ld-dialog').addEventListener('click', (e) => { if (e.target.id === 'ld-dialog') closeDialog(); });
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if (!$('#ld-dialog').hidden) closeDialog(); else if (editor.state.brush || editor.state.sel) { editor.reset(); renderEditor(); } else if (openGroup) { openGroup = null; renderChoices(); } return; }
  if (!$('#ld-dialog').hidden || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target.closest && e.target.closest('textarea, input')) return;   // typing on the scroll
  // the Dungeon Master moves the story on with the space bar or Enter
  if ((e.key === ' ' || e.key === 'Enter') && heroUp() && !(e.target.closest && e.target.closest('button'))) { e.preventDefault(); aiTurn(); return; }
  if (/^[1-9]$/.test(e.key)) {
    const b = document.querySelector(`.ld-choice[data-key="${e.key}"]`);
    if (b && !b.disabled) { e.preventDefault(); b.click(); }
  }
});
addEventListener('resize', () => { renderSheet(); renderTabs(); });
// the bag's room changes whenever the hero's box or the table does
if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => fitBag()).observe($('#ld-bag'));

// ---------- start ----------
soundLabel();
placeHero();
render();
loadSheet().then((im) => { sheet = im; }).catch(() => console.warn('Lantern Deep: the tile sheet did not load'));
frameLoop(frame).start();
if (!seenHelp.get()) howTo();
$('#ld-recentre').onclick = () => { camOff.x = camOff.y = 0; };

expose('__lantern', {
  get S() { return g.S; }, sim: g, choose,
  get busy() { return busy; }, get hero() { return hero; }, get fx() { return fx; },
  // the Dungeon Master's mode: aiTurn() is Continue; setPlan() fills a room ahead; editor is
  // the map editor
  aiTurn, editor,
  // where a map tile is on screen (client px), so a test can tap the real canvas
  screenOf: (tx, ty) => { if (!mapView) return null; const r = canvas.getBoundingClientRect(), k = r.width / canvas.width; return { x: r.left + (mapView.ox + (tx + 0.5) * T * mapView.s) * k, y: r.top + (mapView.oy + (ty + 0.5) * T * mapView.s) * k }; },
  setPlan: (id, plan) => { const p = g.setPlan(id, plan); save.save(g.S); renderEditor(); return p; },
  setBoss(k) { dmBoss = k; renderRole(); },
  choices: () => g.choices(), facts: () => g.facts(), render,
  text: () => JSON.stringify({ role: g.S.role, mode: g.S.mode, floor: g.S.floor, at: g.S.at, hp: g.S.hero && g.S.hero.hp, quest: g.S.quest && g.S.quest.boss, choices: g.choices().map((c) => c.id), title: heading() }),
});
