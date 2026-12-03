/* Wayside: the screen. Since 2026-12-03 you see the coast from up behind your shoulder (first
   person was tried that day and dropped): scene.js builds it in three.js from the sim's cards,
   and this file walks you about in it, turns keys, the
   mouse and fingers into sim.js verbs, and keeps the page around it (the hand, the errands,
   the dialogues, the minimap). Nothing in here changes the rules.

   You walk freely, but the land is still squares: crossing into a square is the sim's step
   (w.tryMove), so a wolf still wakes, a purse is still picked up, a river still turns you back.
   The square in front of you is where a card goes. Sprites live in sprites.js (window.WaysideArt). */

import {
  createWayside, CARDS, CHAPTERS, DECK, LAMP_CARDS, ITEMS, COMPANIONS, ROWS, TILE, START, DIRS, DIR_KEYS,
  LIGHTHOUSE_EVERY, clamp, inBounds, plural,
} from './sim.js';
import { createScene, paintRoad } from './scene.js';
import { HILL_H } from './models.js';
import { store } from '../lib/save.js';
import { readSeed, writeSeed } from '../lib/seed.js';
import { expose } from '../lib/debug.js';

const ART = window.WaysideArt;

// ---------- constants ----------
const save = store('wayside-save-v5', { was: ['wayside-save-v4'] });
const best = store('wayside-best-v1');
const HELP_SEEN = 'wayside-seen-help';
const SPEED = 2.3;               // tiles a second
// The camera is fixed (her call): always looking east, the way the road runs, from up behind
// you, tilted this far down (0.6 is about 34 degrees). Up on the screen is always east.
const TILT = 0.6, TILT_MIN = 0.35, TILT_MAX = 1.3;
const M = 0.24;                  // how close you can walk to anything you cannot walk into
const RES_H = 420;               // the land is drawn this many pixels tall, then blown up square
const MINI_COLS = 19, MINI_PX = 16;
const FACING = ['right', 'down', 'left', 'up'];   // angle 0 is east; a quarter turn on is south

const $ = (s) => document.querySelector(s);

let flashTimer = 0, bannerTimer = 0;
let modeSelect = false;  // the "which way to walk" screen is up; ordinary input is paused
let battleWatch = 0;     // timer id for walking the partner over to help in a fight
let pendingSeed = null;  // a seed from the URL, waiting for the next new walk

const canvas = $('#board'), overlay = $('#overlay'), bannerEl = $('#banner');
const handEl = $('#hand'), statsEl = $('#stats'), invEl = $('#inv'), logEl = $('#log'), hintEl = $('#hint');
const packEl = $('#pack'), talkEl = $('#talk');
const questEl = $('#quests'), turnEl = $('#turn'), trayEl = $('#tray');
const mini = $('#minimap'), mctx = mini.getContext('2d');
const stickEl = $('#stick'), knobEl = stickEl.querySelector('i');
const ouchEl = $('#ouch');
const root = document.documentElement;

// A finger on the glass (or any touch screen) shows the thumb stick.
if (window.matchMedia && matchMedia('(any-pointer: coarse)').matches) root.classList.add('has-touch');
addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') root.classList.add('has-touch'); }, true);

// ---------- the walk ----------
const urlSeed = readSeed();
const saved = save.load();
const w = createWayside({ saved, best: best.load(), seed: urlSeed, on: onEvent });
const S = () => w.S;
const hadSave = !!saved && w.S === saved;
if (urlSeed != null && (!hadSave || w.S.seed !== urlSeed)) pendingSeed = urlSeed;

const world = createScene(canvas, w, ART);
let dirty = true;

// you: where you stand, which way the camera looks (yaw), how far it tilts down, and which way
// you face (the way you last walked). The sim knows only your square.
const me = { x: START.c + 0.5, z: START.r + 0.5, yaw: 0, tilt: TILT, face: 0, walked: 0, moving: false };
const pat = { x: START.c + 0.5, z: START.r + 0.5, walked: 0 };
let known = { ...START };        // the square the sim had you on last frame
let crossing = false;            // we are stepping you over a line ourselves
let gliding = false;             // the sim moved you (a dialogue let you through): walk you there
let bump = null;                 // the last thing you walked into, so it is told once per push

function onEvent(ev, data) {
  switch (ev) {
    case 'changed': persist(); render(); dirty = true; break;
    case 'redraw': render(); dirty = true; break;
    case 'flash': flash(data); break;
    case 'hint': hint(data); break;
    case 'banner': showBanner(data); break;
    case 'best': best.save(w.BEST); break;
    case 'ouch': if (data !== 'pat') hurtFlash(); break;
    case 'snap': if (data === 'pat') snapPat(); else snapHero(); break;
    case 'dialog': showDialog(); break;
    case 'close': closeOverlay(); break;
    case 'lamp': lampModal(data); break;
    case 'battle':
      renderBattle();
      if (!battleWatch) battleWatch = setInterval(() => { if (!w.battle) stopWatch(); else w.battleWatchTick(); }, 900);
      break;
    case 'battle-wait': setTimeout(() => w.battleResolve(), data); break;
    case 'battle-over': stopWatch(); closeOverlay(); break;
    case 'new-game':
      snapHero(); snapPat(); me.yaw = 0; me.face = 0; me.tilt = TILT;
      writeSeed(w.S.seed);
      closeOverlay();
      dirty = true;
      break;
  }
}
function persist() { if (S()) save.save(w.S); }
function stopWatch() { if (battleWatch) { clearInterval(battleWatch); battleWatch = 0; } }
function hurtFlash() {
  ouchEl.classList.remove('show');
  void ouchEl.offsetWidth;
  ouchEl.classList.add('show');
}

// the walk begins by choosing how to walk it, and it is a choice you can make again
function showModeSelect() {
  modeSelect = true;
  w.setHold(true);
  S().selected = null;
  const shared = pendingSeed != null && hadSave && S().steps > 0;
  overlay.innerHTML = `
    <div class="modal mode" role="dialog" aria-labelledby="md-title">
      <div class="big pix-big"></div>
      <h2 id="md-title">Choose a companion</h2>
      <p class="say intro">${shared ? 'Somebody has sent you a coast of their own. Walk it from the start, or go back to your road.' : 'Pick a class below. They lay one card after you lay one, move while you wait, and bring a different way through the road.'}</p>
      <div class="mode-opts">
        <button class="mode-btn" data-mode="solo" type="button"><b>Walk alone</b><span>The road is yours, and so is every risk on it.</span></button>
        ${shared ? '<button class="mode-btn" data-mode="mine" type="button"><b>Back to my own road</b><span>Your walk is where you left it.</span></button>' : ''}
      </div>
      <div class="companion-opts">
        ${Object.entries(COMPANIONS).map(([id, c]) => `<button class="mode-btn companion-btn" data-companion="${id}" type="button"><b>${c.name}, the ${c.className}</b><span>${c.talk} Attack: ${c.attack.label}.</span></button>`).join('')}
      </div>
      <p class="muted">A competitive mode &mdash; race an NPC, block their path, trade blows with their deck &mdash; is on the way.</p>
    </div>`;
  overlay.querySelector('.pix-big').appendChild(portrait('hero', 'grass'));
  showOverlay();
}
function chooseMode(mode, companionId) {
  modeSelect = false;
  w.setHold(false);
  if (mode === 'mine') {
    pendingSeed = null;
    writeSeed(w.S.seed);
    closeOverlay();
    render();
    hint('Welcome back. Your road is where you left it.');
    return;
  }
  const sd = pendingSeed;
  pendingSeed = null;
  w.newGame(mode, companionId, sd);
  let seen = null;
  try { seen = localStorage.getItem(HELP_SEEN); } catch (e) { /* fine */ }
  if (!seen) {
    try { localStorage.setItem(HELP_SEEN, '1'); } catch (e) { /* fine */ }
    setTimeout(showHelp, 400);
  }
}

// ---------- hints ----------
function hint(text) {
  clearTimeout(flashTimer);
  hintEl.classList.remove('flash');
  hintEl.textContent = text;
}
function flash(text) {
  clearTimeout(flashTimer);
  hintEl.classList.add('flash');
  hintEl.textContent = text;
  flashTimer = setTimeout(() => { hintEl.classList.remove('flash'); hintEl.textContent = w.defaultHint(); }, 2800);
}
function showBanner(ch) {
  bannerEl.innerHTML = `<small>Chapter ${ch.i + 1}</small><b>${ch.name}</b>`;
  bannerEl.hidden = false;
  bannerEl.classList.remove('show');
  void bannerEl.offsetWidth;
  bannerEl.classList.add('show');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => { bannerEl.hidden = true; }, 3000);
}

// ---------- dialogue and overlays ----------
function showOverlay() {
  overlay.hidden = false;
  keys.clear();
}
function portrait(sprite, base) {
  const c = ART.iconCanvas(sprite, 6, base);
  c.className = 'px portrait';
  return c;
}
// Meeting someone is never a wall across the screen. Whatever the land says to you (a traveller,
// a signpost, the smith, a pedlar, a well, a toll keeper, a lamp you have lit) comes up as a
// small panel at the top, and you can answer it or simply walk on: walking away closes it. Only
// a fight takes the whole screen, and what you open yourself (How to play, New journey).
const optional = (d) => !!d && (d.kind === 'lamp' || (d.kind === 'talk' && !!d.sprite));
let talkAt = null;               // where you stood when the panel came up
function showTalk(html, sprite, base) {
  talkEl.innerHTML = html;
  if (sprite) talkEl.querySelector('.t-pic').appendChild(ART.iconCanvas(sprite, 3, base));
  talkEl.hidden = false;
  document.body.classList.add('looked');          // the keys hint would sit behind it
  talkAt = { x: me.x, z: me.z, r: S().hero.r, c: S().hero.c };
}
function closeTalk() {
  talkEl.hidden = true;
  talkEl.innerHTML = '';
  talkAt = null;
}
// Walked off: the panel goes, as if you had said goodbye. Someone on your own square (a
// traveller, the smith, a well, the lighthouse) keeps talking until you leave the square;
// someone you walked into from next door (a toll keeper) until you step back from them.
function leaveTalk() {
  if (!talkAt || !optional(w.dlg)) return;
  const h = S().hero, d = w.dlg;
  const cell = w.cellAt(h.r, h.c);
  const here = d.kind === 'lamp' || (cell && CARDS[cell.id].sprite === d.sprite);
  if (h.r !== talkAt.r || h.c !== talkAt.c || (!here && Math.hypot(me.x - talkAt.x, me.z - talkAt.z) > 0.3)) {
    w.closeDialog();
    render();
  }
}
const optionButtons = (d) => d.options.map((o, i) => `<button class="${o.primary ? 'primary' : ''}" data-opt="${i}" type="button" ${o.disabled ? 'disabled' : ''}><span class="key">${i + 1}</span> ${o.label}</button>`).join('');
function showDialog() {
  const d = w.dlg;
  if (!d) return;
  if (d.kind === 'help') return renderHelp();
  if (optional(d)) {
    showTalk(`
      <div class="t-pic"></div>
      <div class="t-body">
        <h2>${d.title}</h2>
        <p class="say">${d.say}</p>
        <div class="actions">${optionButtons(d)}</div>
      </div>`, d.sprite, CARDS[d.sprite] ? CARDS[d.sprite].base : 'grass');
    return;
  }
  overlay.innerHTML = `
    <div class="modal" role="dialog" aria-labelledby="dlg-title">
      <div class="big"></div>
      <h2 id="dlg-title">${d.title}</h2>
      <p class="say">${d.say}</p>
      <div class="actions">
        ${d.options.map((o, i) => `<button class="${o.primary ? 'primary' : ''}" data-opt="${i}" ${o.disabled ? 'disabled' : ''}><span class="key">${i + 1}</span> ${o.label}</button>`).join('')}
      </div>
    </div>`;
  if (d.sprite) overlay.querySelector('.big').appendChild(portrait(d.sprite, CARDS[d.sprite] ? CARDS[d.sprite].base : 'grass'));
  showOverlay();
  const first = overlay.querySelector('button.primary:not(:disabled)') || overlay.querySelector('button:not(:disabled)');
  if (first) first.focus();
}
function closeOverlay() {
  overlay.hidden = true;
  overlay.innerHTML = '';
  closeTalk();
}
function lampModal(won) {
  const s = S(), B = w.BEST;
  const next = w.nextLampCard();
  showTalk(`
    <div class="t-pic"></div>
    <div class="t-body win">
      <h2>Lamp ${s.lamps} is lit</h2>
      <p>The light reaches back over everything you laid. You have walked <b>${plural(s.far, 'mile')}</b> east in <b>${plural(s.steps, 'step')}</b>, laying <b>${plural(s.placed, 'card')}</b>, and you stand here with <b>${plural(s.coins, 'coin')}</b>.</p>
      ${won ? `<p class="lamp-won">That is <b>${plural(w.lampsEver(), 'lamp')}</b> lit on this coast, all told, and the coast has noticed. <b>${won.what.replace(/^an? /, '')}</b> joins your deck &mdash; from now on, on every walk.</p>`
      : next ? `<p class="muted">${plural(w.lampsEver(), 'lamp')} lit on this coast, all told. ${plural(next.at - w.lampsEver(), 'more lamp')} and ${next.what} joins your deck for good.</p>` : ''}
      <p class="muted">Your best road so far: ${plural(B.far, 'mile')}, ${plural(B.lamps, 'lamp')}. You will wake here if you fall. The coast goes on.</p>
      <div class="actions">
        <button class="primary" data-opt="0" type="button"><span class="key">1</span> Walk on</button>
        <button data-opt="1" type="button"><span class="key">2</span> Start a new journey</button>
      </div>
    </div>`, 'lighthouse', 'sand');
}
function confirmNewGame() {
  if (S().steps === 0) return w.newGame(S().mode);
  w.dialog(null, 'New journey?', 'Every card you have laid will be gone, and the coast will lie differently next time.', [
    { label: 'Start again', primary: true, do: () => w.newGame(S().mode) },
    { label: 'Walk differently', do: () => showModeSelect() },
    { label: 'Keep walking' },
  ]);
}
function showHelp() { w.dialog(null, 'How to play', '', [{ label: 'Back to the road', primary: true }], 'help'); }
function renderHelp() {
  overlay.innerHTML = `
    <div class="modal help" role="dialog" aria-labelledby="dlg-title">
      <h2 id="dlg-title">How to play</h2>
      <p>The coast runs east, and every lighthouse on it is dark. There is no road, so you will have to lay one, a square at a time, and walk it with your own two feet.</p>
      <h3>Looking and walking</h3>
      <ul>
        <li><b>Look.</b> The view follows you from up behind your shoulder, always looking east, the way the road runs.</li>
        <li><b>Walk.</b> <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or the arrow keys: up the screen is east. On a touch screen, the stick in the corner. You face the way you walk.</li>
        <li>The land is squares, and the map in the corner shows them. Walking into a square does what it says: pick up the coins, meet the traveller, wake the wolf.</li>
      </ul>
      <h3>One card for every new square</h3>
      <p><b>You may lay one card, then you must set foot on a square you have never stood on before you lay another.</b> Walking over old ground is never rationed, but it earns nothing. A card you have just laid is new ground, so: lay, walk onto it, lay again.</p>
      <ul>
        <li><b>Lay.</b> The open square you are facing is outlined. Point at a card in your hand and a ghost of it shows there; click the card to lay it. Or pick one with <kbd>1</kbd>, <kbd>2</kbd> or <kbd>3</kbd> (or tap it) and click any open square beside you, or press <kbd>Space</kbd> or pick it again. <kbd>Esc</kbd> puts it back.</li>
        <li>If the only new ground left in reach is something you cannot walk into, your next card comes anyway.</li>
      </ul>
      <h3>Chapters</h3>
      <p>Every stretch of the land ends in something that bars the way: a river, a wall, a gorge, a briar, a mountain. Each has one way through, and what you need to open it is hidden somewhere in the stretch before it, face down. Read the signpost. Talk to people. Or find the pedlar and pay.</p>
      <p>Every third chapter begins at a dark lighthouse. Light it and it becomes a place to wake up, along with any campfire you have rested at. Run out of hearts and you come round at the last one, with everything you laid still on the ground.</p>
      <p><b>Every lamp you light stays lit, for good.</b> The coast keeps count across all your walks, not just this one, and pays you back for it: a signpost after the first, an old mine after the second, and on up through chests, hollows, wells, hives, shrines, pedlars and worse, each one joining your deck permanently.</p>
      <h3>Two ways to walk</h3>
      <p>You can walk the road alone, or with one of three companions. Your companion has a separate hand, lays one card after you lay one, and moves on revealed ground while you wait. Each class has its own attack and one way to solve a dangerous passage.</p>
      <h3>Action cards</h3>
      <p>Three cards work from the hand rather than the ground. <b>Rework</b> trades one of your cards for a fresh card from the deck. <b>Slipline</b> pulls a card already on the ground into your hand and leaves one of yours in its place: aim at the card and click. <b>Crossed deck</b> trades a card with your companion's hand, or with the deck when you walk alone. Esc puts an action card away unplayed.</p>
      <h3>Fights</h3>
      <p>Some of the land objects to company: a wolf, the bear, a toll keeper, a troll. When a fight starts you take turns: you, then (if they are alongside you) your companion, then the thing itself. Whatever you are holding is what you fight with. Every fight has a <b>Run</b>. Fall, and you come round at the last place you slept.</p>
      <h3>Face-down cards, and the mist</h3>
      <p>Everything you have not turned over lies under a low bank of mist. Some cards were on the ground before you arrived, and they give nothing away but a dark shape: something tall pokes up out of the mist before you can tell what it is. Come alongside one and it turns itself over. A lookout hill turns over everything within two spaces. Read the signposts and listen to travellers, because they know where things are and the mist does not tell you.</p>
      <h3>Sharing a coast</h3>
      <p>The address bar carries your coast's seed (<code>#seed=…</code>). Send the link and whoever opens it walks the same land, chapter for chapter, however differently they lay their road.</p>
      <p class="muted" style="margin-top:0.8rem">Your journey saves itself as you go. Press <kbd>H</kbd> for this page.</p>
      <div class="actions">
        <button class="primary" data-opt="0"><span class="key">1</span> Back to the road</button>
      </div>
    </div>`;
  showOverlay();
}

function renderBattle() {
  const battle = w.battle;
  if (!battle) return;
  const spec = battle.spec, s = S();
  const moves = w.battleMoves();
  overlay.innerHTML = `
    <div class="modal battle" role="dialog" aria-labelledby="bt-title">
      <h2 id="bt-title">A scrap</h2>
      <div class="b-fight">
        <div class="b-side foe">
          <div class="b-port"></div>
          <b>${spec.name}</b>
          <div class="hp"><i style="width:${Math.round(100 * battle.hp / spec.hearts)}%"></i></div>
        </div>
        <div class="b-mid">VS</div>
        <div class="b-side">
          <div class="b-fighter"><span class="b-pl">You</span><div class="hp"><i style="width:${Math.round(100 * s.hearts / s.maxHearts)}%"></i></div></div>
          ${battle.pat
      ? `<div class="b-fighter"><span class="b-pl pat">${w.partnerName()}</span><div class="hp good"><i style="width:${Math.round(100 * battle.pat.hp / battle.pat.max)}%"></i></div></div>`
      : `<p class="muted b-alone">${s.mode === 'coop' && s.partner ? `${w.partnerName()} is hurrying over.` : 'On your own.'}</p>`}
        </div>
      </div>
      <p class="b-last">${battle.last}</p>
      <div class="actions">
        ${moves.map((mv, i) => `<button class="${i === 0 && !mv.run ? 'primary' : ''}" data-bm="${i}" type="button"><span class="key">${i + 1}</span> ${mv.label}</button>`).join('')}
      </div>
      <p class="muted">Keys 1&ndash;${moves.length} pick a move. Esc turns and runs.</p>
    </div>`;
  overlay.querySelector('.b-port').appendChild(portrait(spec.sprite, spec.base));
  showOverlay();
}

// ---------- walking ----------
// The sim says which square you are on; you may walk anywhere inside it, and up to M short of
// anything you cannot walk into. Walking over the line into an open square is the sim's step.
// what stops you walking: a fight, or something you opened yourself. A panel does not.
const busy = () => !!((w.dlg && !optional(w.dlg)) || w.battle || modeSelect || !overlay.hidden);
function isOpen(r, c) {
  if (!inBounds(r, c)) return false;
  const cell = w.cellAt(r, c);
  if (!w.enterable(cell)) return false;
  if ((cell.id === 'bridge' || cell.id === 'troll') && !cell.used) return false;   // a toll first
  return true;
}
function snapHero() {
  const h = S().hero;
  me.x = h.c + 0.5; me.z = h.r + 0.5;
  known = { ...h };
  gliding = false; bump = null;
}
function snapPat() { const p = S() && S().partner; if (p) { pat.x = p.c + 0.5; pat.z = p.r + 0.5; } }

// The sim moved you without our walking you there: a dialogue let you over the bridge, a gate
// opened as you leant on it. Walk you in. Anything further than next door is a jump (waking at
// the last fire), and you are simply there.
function syncHero() {
  const h = S().hero;
  if (h.r === known.r && h.c === known.c) return;
  const far = Math.abs(h.r - known.r) + Math.abs(h.c - known.c) > 1;
  known = { ...h };
  bump = null;
  if (far) snapHero(); else gliding = true;
  dirty = true;
}
function glide(dt) {
  const h = S().hero;
  const tx = clamp(me.x, h.c + M, h.c + 1 - M), tz = clamp(me.z, h.r + M, h.r + 1 - M);
  const dx = tx - me.x, dz = tz - me.z, d = Math.hypot(dx, dz);
  const step = SPEED * dt;
  if (d <= step) { me.x = tx; me.z = tz; gliding = false; return; }
  me.x += dx / d * step; me.z += dz / d * step;
  me.walked += step;
}

function bumpInto(r, c, axis, edge) {
  const key = `${r},${c}`;
  if (bump && bump.key === key) return;
  bump = { key, axis, edge };
  if (!inBounds(r, c)) { flash(c < 0 ? 'The sea is that way. The road runs east.' : 'Only woods and mist that way. The road is the five squares between.'); return; }
  if (!w.cellAt(r, c)) {
    flash(w.canPlace() ? 'Open ground. Face it and pick a card (1, 2, 3) to lay it here.' : 'Open ground, and your card is down. Set foot somewhere new first.');
    return;
  }
  w.tryMove(r, c);           // turns a face-down card over, opens a gate you have the key to, asks a toll
}

function moveAxis(axis, d) {
  if (!d) return;
  const h = S().hero;
  const lo = axis === 'x' ? h.c : h.r;
  const dir = d > 0 ? 1 : -1;
  const nr = h.r + (axis === 'z' ? dir : 0), nc = h.c + (axis === 'x' ? dir : 0);
  const edge = dir > 0 ? lo + 1 : lo;
  const limit = dir > 0 ? lo + 1 - M : lo + M;
  let p = me[axis] + d;
  if (dir > 0 ? p > limit : p < limit) {
    if (!isOpen(nr, nc)) { p = limit; bumpInto(nr, nc, axis, edge); }
    else if (dir > 0 ? p >= edge : p < edge) {
      crossing = true;
      w.tryMove(nr, nc);
      crossing = false;
      const H = S().hero;
      if (H.r === nr && H.c === nc) { known = { ...H }; bump = null; dirty = true; } else p = limit;
    }
  }
  me[axis] = p;
}
// a corner can leave you inside a margin on the other axis: nudge out of it
function keepClear() {
  const h = S().hero;
  if (!isOpen(h.r, h.c + 1)) me.x = Math.min(me.x, h.c + 1 - M);
  if (!isOpen(h.r, h.c - 1)) me.x = Math.max(me.x, h.c + M);
  if (!isOpen(h.r + 1, h.c)) me.z = Math.min(me.z, h.r + 1 - M);
  if (!isOpen(h.r - 1, h.c)) me.z = Math.max(me.z, h.r + M);
  if (bump && Math.abs(me[bump.axis] - bump.edge) > M + 0.1) bump = null;
}
function walk(fwd, strafe, dt) {
  if (!fwd && !strafe) return;
  let dx = Math.cos(me.yaw) * fwd - Math.sin(me.yaw) * strafe;
  let dz = Math.sin(me.yaw) * fwd + Math.cos(me.yaw) * strafe;
  const len = Math.hypot(dx, dz);
  if (len > 1) { dx /= len; dz /= len; }
  const step = SPEED * dt;
  me.face = Math.atan2(dz, dx);          // you turn the way you walk
  me.moving = true;
  moveAxis('x', dx * step);
  if (busy()) return;                    // the step woke something: stand still for it
  moveAxis('z', dz * step);
  if (!busy()) keepClear();
  me.walked += Math.hypot(dx, dz) * step;
}

// ---------- the square in front of you ----------
// the square in front of you is the one the way you face, which is the way you last walked
function facingDir() {
  const q = Math.round(me.face / (Math.PI / 2));
  return FACING[((q % 4) + 4) % 4];
}
function faced() {
  const [dr, dc] = DIRS[facingDir()];
  const h = S().hero;
  return { r: h.r + dr, c: h.c + dc };
}
function layHere() {
  const s = S(), t = faced();
  if (s.selected === null) { flash('Pick a card from your hand first (1, 2, 3).'); return; }
  if (CARDS[s.hand[s.selected]].kind === 'action') { flash('Action cards are played, not laid.'); return; }
  if (!inBounds(t.r, t.c)) { flash('Nowhere to lay it that way. Face open ground on the road.'); return; }
  if (w.cellAt(t.r, t.c)) { flash('Something is already there. Turn to face open ground.'); return; }
  if (!w.canPlace()) { flash('Your card is down. Set foot somewhere new first.'); return; }
  w.placeAt(t.r, t.c);
}
// pick a card: once to hold it up (a ghost shows where it would go), again to lay it
function pickCard(i) {
  const s = S();
  if (!w.action && s.selected === i && CARDS[s.hand[i]].kind !== 'action') {
    const t = faced();
    if (inBounds(t.r, t.c) && !w.cellAt(t.r, t.c) && w.canPlace()) { layHere(); return; }
  }
  w.handPick(i);
}
// a click on the land, a tap, or Space: lay the card you hold, or take the slipline's card.
// Clicking an open square beside you turns you to face it, and lays the card you hold there.
function primary(nx, ny) {
  const a = w.action;
  const at = nx == null ? faced() : world.pick(nx, ny);
  if (a && a.type === 'slip' && a.phase === 'board') {
    if (at && inBounds(at.r, at.c)) w.pickSlipBoard(at.r, at.c);
    return;
  }
  if (a) { flash(`${w.actionHint()} (Esc cancels.)`); return; }
  if (nx != null && at && w.isAdjacent(at.r, at.c) && inBounds(at.r, at.c) && !w.cellAt(at.r, at.c)) {
    const h = S().hero;
    me.face = Math.atan2(at.r - h.r, at.c - h.c);
    if (S().selected === null) { flash('Open ground. Click a card in your hand (or press 1, 2, 3) to lay it here.'); return; }
  }
  if (S().selected !== null) layHere();
}

// ---------- input ----------
const keys = new Set();
const MOVE_KEYS = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright']);
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  const dlg = w.dlg, battle = w.battle, action = w.action;
  if (k === 'escape' && (action || (battle && !dlg))) { e.preventDefault(); if (battle && !action) w.battleMove(-1); else w.cancelAction(); return; }
  if (dlg) {
    if (k === 'escape') { e.preventDefault(); w.chooseOption(dlg.escape != null ? dlg.escape : dlg.options.length - 1); return; }
    if (/^[1-9]$/.test(k)) { e.preventDefault(); w.chooseOption(+k - 1); return; }
    if (!(optional(dlg) && MOVE_KEYS.has(k))) return;     // a panel: walk on, and it closes
  }
  if (modeSelect) {
    if (k === '1') chooseMode('solo');
    return;
  }
  if (battle) {
    if (/^[1-9]$/.test(k)) { e.preventDefault(); w.battleMove(+k - 1); }
    else if (MOVE_KEYS.has(k)) e.preventDefault();
    return;
  }
  if (MOVE_KEYS.has(k)) { e.preventDefault(); keys.add(k); }
  else if (k === '1' || k === '2' || k === '3') { e.preventDefault(); pickCard(+k - 1); }
  else if (k === ' ' || k === 'enter') { if (e.target.closest && e.target.closest('button')) return; e.preventDefault(); primary(); }
  else if (k === 'escape') w.deselect();
  else if (k === '?' || k === 'h') showHelp();
});
document.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => keys.clear());

// The view does not move: a click or tap on the land is a click on the land (a drag is not).
let drag = null;
canvas.addEventListener('pointerdown', (e) => {
  if (busy()) return;
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, type: e.pointerType };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (!drag || drag.id !== e.pointerId) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  drag.x = e.clientX; drag.y = e.clientY;
  drag.moved += Math.abs(dx) + Math.abs(dy);
});
canvas.addEventListener('pointerup', (e) => {
  if (!drag || drag.id !== e.pointerId) return;
  const d = drag;
  drag = null;
  if (d.moved > 8 || busy()) return;
  primary(...ndc(e));
});
canvas.addEventListener('pointercancel', () => { drag = null; });
function ndc(e) {
  const b = canvas.getBoundingClientRect();
  return [((e.clientX - b.left) / b.width) * 2 - 1, -(((e.clientY - b.top) / b.height) * 2 - 1)];
}

// the thumb stick, for touch screens
const stick = { id: null, x: 0, y: 0 };
stickEl.addEventListener('pointerdown', (e) => {
  stick.id = e.pointerId;
  stickEl.setPointerCapture(e.pointerId);
  moveStick(e);
});
stickEl.addEventListener('pointermove', (e) => { if (e.pointerId === stick.id) moveStick(e); });
const endStick = (e) => {
  if (e.pointerId !== stick.id) return;
  stick.id = null; stick.x = stick.y = 0;
  knobEl.style.transform = '';
};
stickEl.addEventListener('pointerup', endStick);
stickEl.addEventListener('pointercancel', endStick);
function moveStick(e) {
  const b = stickEl.getBoundingClientRect();
  const rad = b.width / 2;
  let x = (e.clientX - b.left - rad) / rad, y = (e.clientY - b.top - rad) / rad;
  const len = Math.hypot(x, y);
  if (len > 1) { x /= len; y /= len; }
  stick.x = x; stick.y = y;
  knobEl.style.transform = `translate(${x * rad * 0.55}px, ${y * rad * 0.55}px)`;
}

// With a mouse, a card shows its ghost on the square you face while the pointer is over it,
// and a click lays it there. A finger has no hover, so on a touch screen a tap holds the card
// up (the ghost shows) and a second tap lays it, as the keys do.
let hoverCard = null, lastHandPointer = 'mouse';
handEl.addEventListener('pointerdown', (e) => { lastHandPointer = e.pointerType || 'mouse'; });
handEl.addEventListener('pointerover', (e) => {
  if (e.pointerType !== 'mouse') return;
  const b = e.target.closest('.hcard');
  hoverCard = b && !b.disabled ? +b.dataset.i : null;
});
handEl.addEventListener('pointerleave', () => { hoverCard = null; });
handEl.addEventListener('click', (e) => {
  const b = e.target.closest('.hcard');
  if (!b || b.disabled) return;
  if (lastHandPointer === 'mouse') clickCard(+b.dataset.i); else pickCard(+b.dataset.i);
  lastHandPointer = 'mouse';
});
// a click on a card: action cards are played; any other card goes down on the square you face
function clickCard(i) {
  const s = S();
  if (w.action || CARDS[s.hand[i]].kind === 'action') { w.handPick(i); return; }
  if (s.selected !== i) w.handPick(i);
  if (s.selected === i) layHere();
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action]');
  if (!b) return;
  const a = b.dataset.action;
  if (a === 'help') showHelp();
  else if (a === 'close') { w.closeDialog(); render(); }
  else if (a === 'new-game') confirmNewGame();
  else if (a === 'rail') document.body.classList.toggle('rail-open');
});

talkEl.addEventListener('click', (e) => {
  const b = e.target.closest('[data-opt]');
  if (b && !b.disabled) w.chooseOption(+b.dataset.opt);
});
overlay.addEventListener('click', (e) => {
  const bm = e.target.closest('[data-bm]');
  if (bm) { w.battleMove(+bm.dataset.bm); return; }
  const mb = e.target.closest('[data-mode]');
  if (mb) { chooseMode(mb.dataset.mode); return; }
  const cb = e.target.closest('[data-companion]');
  if (cb) { chooseMode('coop', cb.dataset.companion); return; }
  const b = e.target.closest('[data-opt]');
  if (b) { w.chooseOption(+b.dataset.opt); return; }
  if (e.target === overlay && w.dlg && w.dlg.kind === 'help') { w.closeDialog(); render(); }
});

// ---------- the page around the land ----------
function render() {
  renderHand();
  renderStats();
  renderQuests();
  renderInv();
  renderLog();
  if (!hintEl.classList.contains('flash')) hintEl.textContent = w.defaultHint();
}

let artScale = 0;
function sizeCards() {
  const h = window.innerHeight, wd = window.innerWidth;
  const s = wd < 440 ? 3 : h < 660 || wd < 620 ? 4 : h < 860 || wd < 800 ? 5 : h < 1000 || wd < 1180 ? 6 : 8;
  if (s === artScale) return;
  artScale = s;
  document.documentElement.style.setProperty('--art', `${s * 16}px`);
  if (S()) renderHand();
}

function renderHand() {
  const s = S(), action = w.action;
  const laying = w.canPlace() && w.hasEmptyNeighbour();
  handEl.innerHTML = '';
  s.hand.forEach((id, i) => {
    const d = CARDS[id];
    const isAction = d.kind === 'action';
    let disabled = !laying;
    if (isAction) disabled = !!(action && action.type !== 'cross' && action.type !== 'rework');
    else if (action) disabled = !w.actionPickable(i);
    const b = document.createElement('button');
    b.className = 'hcard' + (s.selected === i ? ' sel' : '') + (isAction ? ' action' : '');
    b.type = 'button';
    b.dataset.kind = d.kind; b.dataset.i = i;
    b.title = d.text;
    b.setAttribute('aria-label', `${d.name}: ${d.text}`);
    b.setAttribute('aria-pressed', s.selected === i);
    b.disabled = disabled;
    b.innerHTML = `<span class="key">${i + 1}</span><span class="pic"></span><span class="name">${d.name}</span><span class="text">${d.text}</span>`;
    b.querySelector('.pic').appendChild(ART.iconCanvas(d.sprite, artScale || 8, d.base, true));
    handEl.appendChild(b);
  });
  turnEl.textContent = w.turnLabel();
  document.body.dataset.phase = w.phaseName();
}

function renderStats() {
  const s = S(), B = w.BEST;
  statsEl.innerHTML = '';
  const hearts = document.createElement('span');
  hearts.className = 'stat hearts' + (s.hearts <= 1 ? ' low' : '');
  hearts.title = `${s.hearts} of ${s.maxHearts} hearts`;
  for (let i = 0; i < s.maxHearts; i++) hearts.appendChild(ART.iconCanvas(i < s.hearts ? 'heart' : 'heartoff', 2));
  statsEl.appendChild(hearts);
  if (s.mode === 'coop' && s.partner) {
    const p = document.createElement('span');
    p.className = 'stat pat';
    p.title = `${w.partnerName()}'s ${s.partner.hearts} of ${s.partner.maxHearts} hearts`;
    for (let i = 0; i < s.partner.maxHearts; i++) p.appendChild(ART.iconCanvas(i < s.partner.hearts ? 'patheart' : 'patheartoff', 2));
    statsEl.appendChild(p);
  }
  const stat = (icon, value, title) => {
    const el = document.createElement('span');
    el.className = 'stat'; el.title = title;
    el.appendChild(ART.iconCanvas(icon, 2));
    const b = document.createElement('b'); b.textContent = value;
    el.appendChild(b);
    statsEl.appendChild(el);
  };
  stat('coin', s.coins, 'Coins');
  stat('flag', s.far, `Miles east. Best: ${B.far}`);
  const next = w.nextLampCard();
  stat(s.lamps ? 'lamp' : 'lampdark', s.lamps,
    `Lamps lit on this walk. Best: ${B.lamps}. ${plural(w.lampsEver(), 'lamp')} lit on this coast all told`
    + (next ? `, ${plural(next.at - w.lampsEver(), 'more')} for ${next.what}.` : ', and the whole deck is yours.'));
}

function renderQuests() {
  questEl.innerHTML = '';
  w.quests().forEach((q) => {
    const li = document.createElement('li');
    li.className = q.goal ? 'goal' : '';
    const ic = document.createElement('span'); ic.className = 'q-icon';
    ic.appendChild(ART.iconCanvas(q.icon, 1));
    const tx = document.createElement('span'); tx.textContent = q.text;
    li.appendChild(ic); li.appendChild(tx);
    questEl.appendChild(li);
  });
}

// The pack, twice: listed with what each thing is for in the rail, and as a strip of icons
// under the minimap, which is always on screen even when the rail is folded away.
function renderInv() {
  const s = S();
  invEl.innerHTML = '';
  packEl.innerHTML = '';
  const have = Object.keys(ITEMS).filter((k) => s.inv[k]);
  packEl.hidden = !have.length;
  if (!have.length) { invEl.innerHTML = '<span class="none">Nothing but the clothes you stand in.</span>'; return; }
  have.forEach((k) => {
    const it = ITEMS[k];
    const el = document.createElement('span');
    el.className = 'item';
    el.title = it.use;
    el.appendChild(ART.iconCanvas(it.sprite, 1));
    const words = document.createElement('span');
    words.innerHTML = `<b>${it.name}</b> <span class="use">${it.use}</span>`;
    el.appendChild(words);
    invEl.appendChild(el);
    const ic = ART.iconCanvas(it.sprite, 2);
    ic.title = `${it.name}: ${it.use}`;
    ic.setAttribute('role', 'img');
    ic.setAttribute('aria-label', `${it.name}: ${it.use}`);
    packEl.appendChild(ic);
  });
}

function renderLog() {
  logEl.innerHTML = S().log.map((t) => `<li>${t}</li>`).join('');
}

// ---------- the minimap ----------
// The old top-down board, small, in the corner: the road, the mist, and you as an arrow.
mini.width = MINI_COLS * MINI_PX;
mini.height = (ROWS + 2) * MINI_PX;
function drawMinimap(t) {
  const P = MINI_PX, s = S();
  const c0 = Math.floor(me.x - MINI_COLS / 2);
  const ox = -(me.x - MINI_COLS / 2 - c0) * P;          // the map slides with you, a pixel at a time
  mctx.imageSmoothingEnabled = false;
  mctx.fillStyle = '#080a16';
  mctx.fillRect(0, 0, mini.width, mini.height);
  for (let c = c0; c <= c0 + MINI_COLS + 1; c++) for (let r = -1; r <= ROWS; r++) {
    const x = Math.round(ox + (c - c0) * P), y = (r + 1) * P;
    if (c < 0) { mctx.drawImage(ART.base(c === -1 ? 'sand' : 'water'), x, y); continue; }
    const cell = w.cellAt(r, c);
    mctx.save();
    mctx.translate(x, y);
    if (!cell || !cell.up) {
      const water = cell && (CARDS[cell.id].base === 'water' || CARDS[cell.id].base === 'bridge');
      mctx.drawImage(ART.base(water ? 'water' : 'grass'), 0, 0);
      mctx.fillStyle = 'rgba(8, 10, 22, 0.62)';
      mctx.fillRect(0, 0, P, P);
    } else {
      const def = CARDS[cell.id], look = cell.used && def.spent ? def.spent : def;
      const base = look.base || def.base;
      mctx.drawImage(ART.base(base), 0, 0);
      if (base !== 'bridge' && base !== 'plankbridge' && w.carriesRoad(cell)) paintRoad(mctx, ART.PAL, w.roadMask(r, c));
      if (look.sprite) mctx.drawImage(ART.sprite(look.sprite), 0, 0);
    }
    if (r < 0 || r >= ROWS) { mctx.fillStyle = 'rgba(8, 10, 22, 0.7)'; mctx.fillRect(0, 0, P, P); }
    mctx.restore();
  }
  // the square in front of you
  const f = faced();
  if (inBounds(f.r, f.c) && !w.cellAt(f.r, f.c)) {
    mctx.strokeStyle = w.canPlace() ? ART.PAL.y : ART.PAL.W;
    mctx.globalAlpha = w.canPlace() ? 0.6 + 0.3 * Math.sin(t / 220) : 0.4;
    mctx.lineWidth = 2;
    mctx.strokeRect(Math.round(ox + (f.c - c0) * P) + 1, (f.r + 1) * P + 1, P - 2, P - 2);
    mctx.globalAlpha = 1;
  }
  // your companion
  if (s.mode === 'coop' && s.partner) {
    mctx.drawImage(ART.sprite((COMPANIONS[s.partner.type] || COMPANIONS.maren).sprite),
      Math.round(ox + (pat.x - c0) * P - P / 2), Math.round((pat.z + 1) * P - P / 2));
  }
  // you, as an arrow pointing the way you face
  const hx = ox + (me.x - c0) * P, hy = (me.z + 1) * P;
  mctx.save();
  mctx.translate(hx, hy);
  mctx.rotate(me.face);
  mctx.fillStyle = ART.PAL.y;
  mctx.strokeStyle = ART.PAL.K;
  mctx.lineWidth = 2;
  mctx.beginPath();
  mctx.moveTo(8, 0); mctx.lineTo(-6, -6); mctx.lineTo(-3, 0); mctx.lineTo(-6, 6); mctx.closePath();
  mctx.stroke(); mctx.fill();
  mctx.restore();
}

// ---------- each frame ----------
function resize() {
  const wd = Math.max(320, window.innerWidth), ht = Math.max(320, window.innerHeight);
  world.resize(wd, ht, clamp(RES_H / ht, 0.2, 1));
  sizeCards();
  dirty = true;
}

function marks() {
  const s = S(), list = [], a = w.action;
  if (a && a.type === 'slip' && a.phase === 'board') {
    for (let c = s.hero.c - 6; c <= s.hero.c + 8; c++) for (let r = 0; r < ROWS; r++) {
      const cell = w.cellAt(r, c);
      if (!cell || !cell.up || cell.used || cell.id === 'home' || cell.id === 'lighthouse') continue;
      const k = CARDS[cell.id].kind;
      if (k === 'action' || k === 'enemy' || k === 'block') continue;
      list.push({ r, c, colour: 0x9c62d4 });
    }
    if (a.br != null) list.push({ r: a.br, c: a.bc, colour: 0xf8d84c });
    return list;
  }
  const f = faced(), can = w.canPlace();
  for (const dir of DIR_KEYS) {
    const [dr, dc] = DIRS[dir];
    const r = s.hero.r + dr, c = s.hero.c + dc;
    if (!inBounds(r, c) || w.cellAt(r, c)) continue;
    const front = r === f.r && c === f.c;
    if (front && can) {
      const at = hoverCard != null ? hoverCard : s.selected;
      const held = at !== null && s.hand[at] && CARDS[s.hand[at]].kind !== 'action' ? s.hand[at] : null;
      list.push({ r, c, colour: 0xf8d84c, fill: !held, ghost: held });
    } else list.push({ r, c, colour: front ? 0xf4ecd6 : 0x9aa3c8, dotted: true });
  }
  return list;
}

// up on the lookout hill you stand higher, and the haze stands further off
let viewYaw = 0;                 // the camera's way: east, except when setView says otherwise (the thumbnail)
function drawLand(t) {
  const up = world.groundAt(me.x, me.z);
  const cell = w.cellAt(S().hero.r, S().hero.c);
  world.draw({
    x: me.x, y: up, z: me.z, yaw: viewYaw, tilt: me.tilt, fog: 1 + (up / HILL_H) * 1.4,
    hero: { heading: Math.PI / 2 - me.face, phase: me.walked * 9, moving: me.moving, onBoat: !!(cell && cell.id === 'river') },
  }, t);
}
let lastT = 0;
function frame(t) {
  const dt = Math.min(0.05, (t - lastT) / 1000 || 0.016);
  lastT = t;
  const s = S();
  if (s) {
    syncHero();
    if (!busy()) {
      // up the screen is east: W and up walk east, S and down west, A and left north, D and right south
      let fwd = 0, strafe = 0;
      if (keys.has('w') || keys.has('arrowup')) fwd += 1;
      if (keys.has('s') || keys.has('arrowdown')) fwd -= 1;
      if (keys.has('d') || keys.has('arrowright')) strafe += 1;
      if (keys.has('a') || keys.has('arrowleft')) strafe -= 1;
      fwd -= stick.y; strafe += stick.x;
      me.moving = false;
      if (gliding) { glide(dt); me.moving = true; }
      else walk(fwd, strafe, dt);
      if (fwd || strafe) document.body.classList.add('looked');
    } else me.moving = false;
    leaveTalk();
    // your companion walks between squares as the sim moves them
    if (s.mode === 'coop' && s.partner) {
      const p = s.partner;
      const same = p.r === s.hero.r && p.c === s.hero.c;
      const tx = p.c + 0.5 + (same ? 0.3 : 0), tz = p.r + 0.5 + (same ? 0.3 : 0);
      const dx = tx - pat.x, dz = tz - pat.z, d = Math.hypot(dx, dz), step = SPEED * 0.8 * dt;
      if (d > 3) { pat.x = tx; pat.z = tz; } else if (d > step) { pat.x += dx / d * step; pat.z += dz / d * step; pat.walked += step; } else { pat.x = tx; pat.z = tz; }
      const moving = d > step;
      const onCell = w.cellAt(p.r, p.c);
      world.setPartner({
        look: (COMPANIONS[p.type] || COMPANIONS.maren).sprite, x: pat.x, z: pat.z,
        moving, heading: Math.atan2(dx, dz), phase: pat.walked * 9, onBoat: onCell && onCell.id === 'river',
      });
    } else world.setPartner(null);

    if (dirty) { world.refresh(); dirty = false; }
    world.setMarks(marks(), t);
    drawLand(t);
    drawMinimap(t);
  }
  requestAnimationFrame(frame);
}

window.addEventListener('resize', resize);
window.addEventListener('orientationchange', resize);
// the stick sits just above the hand, however tall the hand is drawn
const placeStick = () => { stickEl.style.bottom = `${trayEl.offsetHeight + 8}px`; };
if (window.ResizeObserver) new ResizeObserver(placeStick).observe(trayEl);
placeStick();

// ---------- go ----------
persist();                       // keep the land that was just generated, so it lies the same next time
if (S().partner) snapPat();
snapHero();
resize();
render();
if (hadSave && pendingSeed == null) {
  writeSeed(S().seed);
  hint('Welcome back. Your road is where you left it.');
} else showModeSelect();
requestAnimationFrame(frame);
// the partner's turns while you stand still
setInterval(() => { if (S() && !modeSelect) w.partnerTurn(); }, 1400);

// Small hook for smoke tests. walk() and face() drive the same code the keys do, a frame at a time.
expose('__wayside', {
  get S() { return w.S; }, get BEST() { return w.BEST; }, CARDS, CHAPTERS, DECK, LAMP_CARDS,
  deck: w.deck, draw: w.draw, lampsEver: w.lampsEver, lampCardsWon: w.lampCardsWon, nextLampCard: w.nextLampCard,
  countLampEver: w.countLampEver, render,
  get battle() { return w.battle; }, get action() { return w.action; },
  setMode: (m) => { if (!w.dlg && !w.battle) chooseMode(m); },
  partnerTurn: w.partnerTurn, tryMove: w.tryMove, placeAt: w.placeAt, moveTo: w.moveTo, act: w.act,
  handPick: w.handPick, actionPick: w.actionPick, pickSlipBoard: w.pickSlipBoard,
  battleMove: w.battleMove, startBattle: w.startBattle, showModeSelect,
  get eye() { return { x: me.x, z: me.z, yaw: me.yaw, tilt: me.tilt, face: me.face, gliding }; },
  drawNow() { world.refresh(); world.setMarks(marks(), 0); drawLand(0); },
  faced, pickCard, lay: layHere, primary,
  clickCard, hoverCard(i) { hoverCard = i; },
  // walk() moves relative to the camera, so a test that faces you another way turns the camera
  // with you; anything that draws afterwards puts it back to east
  face(dir) { me.yaw = me.face = FACING.indexOf(dir) * Math.PI / 2; },
  setView({ yaw, tilt }) { if (yaw != null) viewYaw = yaw; if (tilt != null) me.tilt = clamp(tilt, TILT_MIN, TILT_MAX); },
  walk(fwd, strafe, seconds) {
    for (let i = 0; i < Math.round(seconds * 60) && !busy(); i++) {
      syncHero();
      if (gliding) glide(1 / 60); else walk(fwd, strafe, 1 / 60);
    }
    syncHero();
    return { x: me.x, z: me.z, hero: { ...S().hero } };
  },
  snapHero, ROWS, TILE, LIGHTHOUSE_EVERY, ITEMS,
  ensureGenerated: w.ensureGenerated, cellAt: w.cellAt,
  setLampsEver: (n) => { w.setLampsEver(n); render(); },
  sim: w, world,
  text: () => JSON.stringify({ seed: w.S.seed, hero: w.S.hero, eye: { x: +me.x.toFixed(2), z: +me.z.toFixed(2), yaw: +me.yaw.toFixed(2), face: +me.face.toFixed(2) }, faced: faced(), chapter: w.here().i, hearts: w.S.hearts, coins: w.S.coins, inv: w.S.inv, dlg: w.dlg && w.dlg.title, battle: w.battle && w.battle.id }),
});
