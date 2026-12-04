/* Hollowmarch: the screen. Draws what sim.js decides and turns clicks and keys into its
   verbs. Nothing in here changes the rules of the game. */

import {
  W, H, CASTLE, KEEP_LEVELS, keepMax, GATES, GATE_NAMES, BUILD, ENEMIES, BUFFS, KNIGHT, UPGRADE_COST, MAX_LEVEL, SUBSTEP,
  idx, coords, info, isFixed, isBuilding, neighbours, toTokens, waveSummary, waveComposition, hpScale, createGame,
} from './sim.js';
import { store } from '../lib/save.js';
import { readSeed, writeSeed } from '../lib/seed.js';
import { newSeed } from '../lib/rng.js';
import { frameLoop } from '../lib/loop.js';
import { expose } from '../lib/debug.js';
import { createBoard } from './board3d.js';

// ---------- constants ----------
// The game lived in crossroads-inn/ until 2026-09-24; its save carries across once.
const save = store('hollowmarch-save-v1', { was: ['crossroads-keep-v1'] });
// The speed button steps through these: normal, fast, then slow for a close look.
const SPEEDS = [1, 2, 0.5];

// ---------------------------------------------------------------------------
// State that only the screen cares about
// ---------------------------------------------------------------------------
let tool = 'wall';
let speed = 1;
let paused = false;
let showBuffs = false;
let previewCell = -1;
// A finger has no hover, so on a touch screen the first tap on a cell shows what hovering
// would (the hint and the buff preview) and a second tap on the same cell does it.
let armed = -1;
let lastPointer = 'mouse';
let escapable = false;
let cellEls = [];

// The waves come from a seed kept in the address (#seed=123), so a run can be shared as a
// link and a bad night reported as one. A link to another seed while a keep of your own is
// under way waits for New keep; an untouched keep just takes it.
const saved = save.load();
let pendingSeed = readSeed();
const game = createGame({ saved, seed: pendingSeed != null ? pendingSeed : newSeed(), on: onEvent });
function takeSeed() { const s = pendingSeed; pendingSeed = null; return s != null ? s : newSeed(); }
const S = () => game.state;
const loop = frameLoop(frame, { maxDt: 0.1 });
// The board is a three.js scene; a tap or a hover on it comes back as a cell, a piece taken
// from the tray as its tool, and a piece pointed at (a monster on the plank, the purse) as
// a thing to say something about.
const board = createBoard(document.getElementById('board'), {
  onTap: (i, type) => cellTap(i, type),
  onTool: (key) => pickTool(key),
  onPoint: (thing) => pointAt(thing),
  onHover: (i) => {
    if (i === previewCell) return;
    previewCell = i;
    if (i >= 0) hoverCell(i); else $('cell-hint').innerHTML = '&nbsp;';
    paintBuffs();
    showPreview();
  },
});

function onEvent(ev, data) {
  if (ev === 'keep-hit') board.keepHit();
  else if (ev === 'tile-lost') renderGrid();
  else if (ev === 'wave-end') waveEnded(data);
  else if (ev === 'game-over') fell(data);
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------
const $ = (id) => document.getElementById(id);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function renderTop() {
  const s = S();
  $('stat-wave').textContent = game.sim ? `${s.wave}` : `${s.wave}${s.best ? ` · best ${s.best}` : ''}`;
  $('stat-gold').textContent = `${s.gold}g`;
  const hp = s.castleHp;
  board.setPurse(s.gold);
  const v = $('stat-castle');
  const max = keepMax(s);
  v.innerHTML = `${hp} / ${max}<span class="hp-bar"><i style="width:${(hp / max) * 100}%"></i></span>`;
  v.className = `value${hp <= max / 4 ? ' low' : ''}`;
}

// Shortcuts. The buildings take the number row in the order they are declared; demolish
// takes X and raising the keep K.
const HOTKEYS = (() => {
  const row = '1234567890qwe';
  const map = {};
  let n = 0;
  for (const key of Object.keys(BUILD)) map[key] = key === 'demolish' ? 'x' : key === 'keep' ? 'k' : row[n++];
  return map;
})();

// what a tool costs now: the keep's next level, or a building's price
const toolCost = (key) => (key === 'keep' ? ((S().keepLvl || 1) < KEEP_LEVELS.length ? KEEP_LEVELS[S().keepLvl || 1].cost : null) : BUILD[key].cost);
const toolLine = (key) => {
  const b = BUILD[key], c = toolCost(key);
  return `<b>${b.name}</b>${key === 'demolish' ? '' : c == null ? ' · as tall as it goes' : ` · ${c}g`} (${HOTKEYS[key].toUpperCase()}) · ${b.desc}`;
};

// The pieces to build stand on a tray beside the board (board3d.js). Each has a button laid
// over it for the keyboard, carrying its price.
function renderPalette() {
  const keys = Object.keys(BUILD);
  board.setTray(keys, tool);
  const host = $('palette');
  host.innerHTML = '';
  for (const key of keys) {
    const b = BUILD[key];
    const c = toolCost(key);
    const btn = el('button', `piece tool t-${key}${tool === key ? ' active' : ''}`);
    btn.setAttribute('aria-label', `${b.name}${key === 'demolish' ? '' : c == null ? ', at its tallest' : `, ${c} gold`}`);
    btn.innerHTML = `<span class="cost${key !== 'demolish' && c != null && S().gold < c ? ' short' : ''}">${key === 'demolish' ? '' : c == null ? 'max' : `${c}g`}</span>`;
    btn.addEventListener('click', () => pickTool(key));
    btn.addEventListener('focus', () => { $('cell-hint').innerHTML = toolLine(key); });
    host.appendChild(btn);
  }
  layoutPieces();
  paintBuffs();
}

function pickTool(key) {
  if (!BUILD[key]) return;
  tool = key;
  renderPalette();
  $('cell-hint').innerHTML = toolLine(key);
  if (armed >= 0) armCell(armed);
  showPreview();
}

// What a piece on the table says when it is pointed at.
function pointAt(thing) {
  if (!thing) { $('cell-hint').innerHTML = '&nbsp;'; return; }
  if (thing.tool) { $('cell-hint').innerHTML = toolLine(thing.tool); return; }
  if (thing.purse) { $('cell-hint').innerHTML = `<b>${S().gold}g</b> in the purse · the keep pays ${game.income().total}g after this wave, and every monster killed is loot`; return; }
  const e = ENEMIES[thing.foe];
  const row = lineupRows().find((r) => r.type === thing.foe);
  $('cell-hint').innerHTML = `<b>${e.name}</b>${row ? ` ×${row.count}` : ''} · ${Math.round(e.hp * hpScale(S().wave))} hp · ${e.note} · ${e.dmg} damage to the keep`;
}

// The labels on the table: a price under each piece, a count under each monster, the gold on
// the purse. Put where the scene says those pieces are.
function layoutPieces() {
  const put = (node, r) => {
    if (!node) return;
    if (!r) { node.style.display = 'none'; return; }
    node.style.display = '';
    node.style.left = `${r.x}px`;
    node.style.top = `${r.y}px`;
    node.style.width = `${Math.max(24, r.w)}px`;
  };
  for (const n of $('palette').children) put(n, board.thingRect('tool', [...n.classList].find((c) => c.startsWith('t-')).slice(2)));
  for (const n of $('lineup').children) put(n, board.thingRect('foe', n.dataset.type));
  const pr = board.thingRect('purse');
  const p = $('purse-lbl');
  p.textContent = `${S().gold}g`;
  if (pr) { p.style.left = `${pr.x}px`; p.style.top = `${pr.y}px`; }
}

// Each cell's button sits over its tile in the scene, the size of the tile's near edge; it
// carries the tile's label, buff badges and hp bar. The scene takes the pointer; the buttons
// are there for the keyboard (and a screen reader).
function layoutCells() {
  board.resize();
  layoutPieces();
  for (let i = 0; i < cellEls.length; i++) {
    const r = board.cellRect(i);
    const c = cellEls[i];
    c.style.left = `${r.x - r.w / 2}px`;
    c.style.top = `${r.y - r.h / 2}px`;
    c.style.width = `${r.w}px`;
    c.style.height = `${r.h}px`;
  }
}

// What the scene shows under the pointer (or the armed cell): a see-through copy of the
// chosen building on an empty tile, and the ring of whatever there would shoot.
function showPreview() {
  const at = armed >= 0 ? armed : previewCell;
  if (at < 0) { board.setHover(-1); board.setPreview(null, 0); return; }
  board.setHover(previewCell);
  const t = S().grid[at];
  if (!t) {
    const b = BUILD[tool];
    const ok = b && b.cat !== 'tool' && b.cat !== 'keep';
    board.setPreview(ok ? tool : null, ok && b.range ? game.tileStats(at, tool).range : 0);
  } else if (t === 'castle' && tool === 'keep' && (S().keepLvl || 1) < KEEP_LEVELS.length) {
    // the wall-walk the next level would give
    board.setPreview(null, KEEP_LEVELS[S().keepLvl || 1].range);
  } else {
    const st = game.tileStats(at);
    board.setPreview(null, st && info(t).range ? st.range : t === 'barracks' ? KNIGHT.rally : 0);
  }
}

function renderGrid() {
  const s = S();
  const host = $('grid');
  host.innerHTML = '';
  cellEls = [];
  for (let i = 0; i < W * H; i++) {
    const t = s.grid[i];
    const c = el('button', 'cell');
    if (t) {
      const b = info(t);
      c.classList.add('built', `t-${t}`);
      if (isFixed(t)) c.classList.add('fixed');
      const st = game.tileStats(i);
      if (st.power) c.classList.add('flag-sharp');
      if (st.haste) c.classList.add('flag-haste');
      // the model says what it is; the label only says what the model cannot
      let lbl = '';
      if (t === 'barracks') lbl = 'I'.repeat(st.lvl);
      else if (t === 'castle') lbl = 'I'.repeat(S().keepLvl || 1);
      else if (t === 'gate') lbl = GATE_NAMES[i].replace('the ', '');
      if (lbl) c.appendChild(el('span', 'lbl', lbl));
      if (isBuilding(t)) {
        const bar = el('span', 'tile-hp');
        bar.appendChild(el('i'));
        c.appendChild(bar);
      }
    }
    if (i === armed) c.classList.add('armed');
    const [x, y] = coords(i);
    c.setAttribute('aria-label', `${t ? info(t).name : 'Open ground'}, column ${x + 1}, row ${y + 1}`);
    c.addEventListener('pointerdown', (e) => { lastPointer = e.pointerType; });
    c.addEventListener('click', () => { cellTap(i, lastPointer); lastPointer = 'mouse'; });
    c.addEventListener('focus', () => { previewCell = i; hoverCell(i); paintBuffs(); showPreview(); });
    host.appendChild(c);
    cellEls.push(c);
  }
  layoutCells();
  renderPath();
  renderTileHp();
  paintBuffs();
  showPreview();
  renderUnits();
  const built = s.grid.filter(isBuilding).length;
  const k = game.knights.length;
  $('capacity').textContent = `${built} defence${built === 1 ? '' : 's'} · the keep pays ${game.income().total}g a wave · ${k} knight${k === 1 ? '' : 's'}`;
}

// The roads are painted into the scene's grass along the flow; a building on one is the tile
// the horde will batter through, and gets a red edge.
function renderPath() {
  const on = game.pathCells();
  const bash = new Set();
  for (let i = 0; i < W * H; i++) {
    const t = S().grid[i];
    if (on.has(i) && isBuilding(t)) bash.add(i);
    cellEls[i].classList.toggle('path', on.has(i) && !isBuilding(t));
    cellEls[i].classList.toggle('path-bash', on.has(i) && isBuilding(t));
  }
  board.setBoard(S(), game.flow.next, on, bash);
}

function renderTileHp() {
  const s = S();
  for (let i = 0; i < W * H; i++) {
    const t = s.grid[i];
    if (!isBuilding(t)) continue;
    const bar = cellEls[i].querySelector('.tile-hp');
    if (!bar) continue;
    const frac = Math.max(0, s.hp[i]) / BUILD[t].hp;
    bar.classList.toggle('show', frac < 0.999);
    bar.firstChild.style.width = `${frac * 100}%`;
  }
}

// Buff badges on the board. Either every built tile shows what it is already getting
// (`showBuffs`), or the tile under a build tool previews what placing there would hand to
// its neighbours.
function paintBuffs() {
  if (!cellEls.length) return;
  const s = S();
  for (let i = 0; i < W * H; i++) {
    let b = cellEls[i].querySelector('.buffs');
    if (!b) { b = el('div', 'buffs'); cellEls[i].appendChild(b); }
    b.innerHTML = '';
    b.classList.remove('preview');
  }
  if (showBuffs) {
    for (let i = 0; i < W * H; i++) {
      const st = game.tileStats(i);
      if (!st || !st.buffs.length) continue;
      const b = cellEls[i].querySelector('.buffs');
      for (const t of st.buffs) b.appendChild(el('i', 'buff ' + t.cls, t.label));
    }
    return;
  }
  if (tool === 'demolish' || !BUILD[tool] || previewCell < 0 || s.grid[previewCell]) return;
  const T = tool;
  for (const j of neighbours(previewCell)) {
    const g = s.grid[j];
    if (!g) continue;
    const tokens = [];
    for (const bf of BUFFS) {
      if (bf.from !== T || !bf.to.includes(g)) continue;
      tokens.push(...toTokens(bf));
    }
    if (!tokens.length) continue;
    const b = cellEls[j].querySelector('.buffs');
    b.classList.add('preview');
    for (const t of tokens) b.appendChild(el('i', 'buff ' + t.cls, t.label));
  }
  const own = game.tileStats(previewCell, T);
  if (own && own.buffs.length) {
    const b = cellEls[previewCell].querySelector('.buffs');
    b.classList.add('preview');
    for (const t of own.buffs) b.appendChild(el('i', 'buff ' + t.cls, t.label));
  }
}

function hoverCell(i) {
  const s = S();
  const t = s.grid[i];
  let msg;
  if (t) {
    const b = info(t);
    const st = game.tileStats(i);
    const bits = [];
    if (b.kind === 'defence') bits.push(`${st.dmg.toFixed(0)} damage every ${st.rate.toFixed(1)}s, range ${+st.range.toFixed(1)}`);
    if (t === 'barracks') {
      bits.push(`level ${st.lvl} · ${st.squad} knights with ${st.hp} hp, ${st.dmg.toFixed(0)} damage every ${st.rate.toFixed(1)}s, rally ${KNIGHT.rally} tiles`);
      if (st.lvl < MAX_LEVEL) bits.push(`click with the Barracks tool to upgrade for ${UPGRADE_COST[st.lvl]}g`);
    }
    if (isBuilding(t)) bits.push(`${Math.ceil(s.hp[i])} / ${b.hp} hp`);
    bits.push(...st.got);
    const gives = game.givesTo(i, t);
    if (gives.length) bits.push(`boosting ${gives.join(', ')}`);
    if (t === 'gate') bits.push(`the horde arrives by ${GATE_NAMES[i]}`);
    if (t === 'castle') {
      const kl = S().keepLvl || 1;
      bits.push(`level ${kl} of ${KEEP_LEVELS.length}`);
      if (kl < KEEP_LEVELS.length) bits.push(`raise it with the Raise the Keep tool (K) for ${KEEP_LEVELS[kl].cost}g: ${KEEP_LEVELS[kl].hp} walls, ${KEEP_LEVELS[kl].dmg} damage`);
      bits.push('hold it or the game ends');
    }
    msg = `<b>${b.name}</b>${bits.length ? ' · ' + bits.join(' · ') : ''}`;
  } else if (tool === 'demolish') {
    msg = 'Nothing to demolish here.';
  } else if (tool === 'keep') {
    msg = 'Click <b>the keep</b> to raise it a level.';
  } else {
    const b = BUILD[tool];
    const st = game.tileStats(i, tool);
    const bits = [];
    if (st.got.length) bits.push(...st.got);
    const gives = game.givesTo(i, tool);
    if (gives.length) bits.push(`would boost ${gives.join(', ')}`);
    if (game.pathCells().has(i)) bits.push('on the horde’s path');
    msg = `Build a <b>${b.name}</b> here for ${b.cost}g${bits.length ? ' · ' + bits.join(' · ') : ''}`;
  }
  $('cell-hint').innerHTML = msg;
}

function armCell(i) {
  if (armed >= 0 && cellEls[armed]) cellEls[armed].classList.remove('armed');
  armed = i;
  board.setArmed(i);
  if (i < 0) { showPreview(); return; }
  cellEls[i].classList.add('armed');
  previewCell = i;
  hoverCell(i);
  paintBuffs();
  showPreview();
  const t = S().grid[i];
  const verb = !t ? (tool === 'demolish' || tool === 'keep' ? '' : 'build') : tool === 'demolish' ? 'demolish'
    : (t === 'barracks' && tool === 'barracks') ? 'upgrade' : (t === 'castle' && tool === 'keep') ? 'raise the keep' : '';
  if (verb) $('cell-hint').innerHTML += ` · <b>tap again to ${verb}</b>`;
}

// A finger has no hover: on a touch screen the first tap on a cell arms it (the hint and the
// preview), and a second tap on the same cell builds. A mouse builds on one click.
function cellTap(i, pointerType) {
  // a piece carried off the tray and let go over a tile is built there, finger or not
  if (pointerType === 'touch' && armed !== i) { armCell(i); return; }
  armCell(-1);
  onCell(i);
}

function onCell(i) {
  const r = game.place(i, tool);
  if (!r.ok) { if (r.msg) flash('cell-hint', r.msg); return; }
  save.save(game.serialize());
  previewCell = -1;
  renderAll();
  hoverCell(i);
}

function flash(id, msg) { $(id).innerHTML = msg; }

// The next wave as rows of { type, count }: between waves the whole wave to come, during one
// what is still to march out of the gates.
function lineupRows() {
  const sm = game.sim;
  if (!sm) return waveSummary(S().wave);
  const counts = {};
  for (const q of sm.queue) counts[q.type] = (counts[q.type] || 0) + 1;
  return sm.preview.filter((r) => counts[r.type]).map((r) => ({ type: r.type, count: counts[r.type], hp: r.hp }));
}
let lineupKey = '';
function renderLineup() {
  const rows = lineupRows();
  board.setLineup(rows);
  const key = rows.map((r) => r.type + r.count).join();
  if (key === lineupKey) return;
  lineupKey = key;
  const host = $('lineup');
  host.innerHTML = '';
  for (const r of rows) {
    const n = el('span', `foe-count e-${r.type}`, `&times;${r.count}`);
    n.dataset.type = r.type;
    n.title = ENEMIES[r.type].name;
    host.appendChild(n);
  }
  layoutPieces();
}

function tallyText() {
  const sm = game.sim;
  return `${sm.slain} slain · ${sm.leaked} reached the keep${sm.knightsFallen ? ` · ${sm.knightsFallen} knights down` : ''}${sm.lost.length ? ` · lost ${sm.lost.length}` : ''}`;
}

function renderWave() {
  const s = S();
  const sm = game.sim;
  const n = s.wave;
  renderLineup();
  const btn = $('btn-night');
  btn.disabled = !!sm || s.fallen;
  // the wave number is the part a phone drops (style.css); the top bar has it anyway
  btn.innerHTML = sm ? `Wave ${n}<span class="wave-no"> in progress…</span>` : `Sound the alarm<span class="wave-no">: wave ${n}</span>`;
  $('btn-speed').textContent = `Speed ×${speed === 0.5 ? '½' : speed}`;
  $('btn-speed').classList.toggle('active', speed !== 1);
  const hint = $('night-hint');
  if (sm) hint.textContent = 'You can still build while they come. Knights hold monsters in place; that is when your archers earn their keep.';
  else if (!s.grid.some(isBuilding) && n === 1) hint.textContent = 'The keep stands alone. Raise an archer tower by the road, then sound the alarm. Everything you earn comes from what you kill and the keep’s wage, so spend it on holding the road.';
  else if (game.sealedRoad()) hint.textContent = 'The horde will batter through the red-edged tile: every way round it is longer. Leave a road open or they will make one.';
  else hint.textContent = `Wave ${n}: ${lineupRows().reduce((a, r) => a + r.count, 0)} monsters stand beyond the board. They follow the road from the ${GATES.length} gates to the keep. Walls bend it; knights stall it; towers finish it.`;
  if (sm) hint.textContent = tallyText() + ' · ' + hint.textContent;
}

// The chronicle: what the garrison wrote after each wave, behind the Chronicle button.
function showLog() {
  const log = S().log;
  const rows = log.map((r) => {
    const cls = r.castleAtStart - r.castleHp >= 5 ? 'low' : (r.leaked === 0 ? 'high' : '');
    return `<div class="review"><span class="stars ${cls}">Wave ${r.wave}</span>` +
      `<span><span class="who">${esc(r.who)}<small>${esc(r.trade)} · ${r.slain} slain${r.leaked ? `, ${r.leaked} through` : ''}${r.knightsFallen ? ` · ${r.knightsFallen} knights down` : ''}${r.lost.length ? ` · lost ${esc(r.lost.join(', '))}` : ''}</small></span> ` +
      `<span class="text">&ldquo;${esc(r.text)}&rdquo;</span></span>` +
      `<span class="pay plus">+${r.bounty + r.income}g</span></div>`;
  }).join('');
  showOverlay(`<h2>Chronicle of the siege</h2>` +
    `<div class="reviews">${rows || '<p class="empty">Nothing written yet. The first goblins are on the road.</p>'}</div>` +
    `<button class="btn btn-primary" id="btn-log-close">Back to the walls</button>`, 'log', true);
  $('btn-log-close').addEventListener('click', hideOverlay);
}

function renderAll() {
  renderTop();
  renderPalette();
  renderGrid();
  renderWave();
}

// Enemies, knights and shots are models in the scene; it keeps one for each live thing in the
// sim and lets go of any the sim no longer has.
function renderUnits() {
  board.sync(game.sim, game.knights);
}

function renderSim() {
  const sm = game.sim;
  renderTileHp();
  const s = S();
  $('stat-gold').textContent = `${s.gold}g`;
  $('stat-castle').innerHTML = `${s.castleHp} / ${keepMax(s)}<span class="hp-bar"><i style="width:${(s.castleHp / keepMax(s)) * 100}%"></i></span>`;
  board.setPurse(s.gold);
  $('purse-lbl').textContent = `${s.gold}g`;
  renderLineup();
  const hint = $('night-hint');
  const t = tallyText() + ` · ${sm.enemies.length} on the field, ${sm.queue.length} to come`;
  if (hint.textContent !== t) hint.textContent = t;
}

// ---------------------------------------------------------------------------
// The wave on screen
// ---------------------------------------------------------------------------
function startWave() {
  const r = game.startWave();
  if (!r.ok) { if (r.msg) flash('cell-hint', r.msg); return; }
  renderAll();
}

// Paused, a wave holds still where it is; the frame loop keeps drawing it.
function togglePause() {
  paused = !paused;
  const b = $('btn-pause');
  b.textContent = paused ? 'Carry on' : 'Pause';
  b.classList.toggle('on', paused);
}
function cycleSpeed() {
  speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
  renderWave();
}

// The scene draws every frame, wave or no wave (flags, torches, the knights at ease); the
// wave itself only moves while it is running and not paused.
function frame(dt) {
  if (game.sim && !paused && speed) game.step(dt * speed);
  if (game.sim) renderSim();
  if (board.resize() | board.moved()) layoutCells();
  renderUnits();
  board.frame(dt);
}

function waveEnded(entry) {
  save.save(game.serialize());
  renderAll();
  const wage = entry.from.castle || 0;
  showOverlay(
    `<h2>Wave ${entry.wave} ${entry.leaked ? 'weathered' : 'held'}</h2>` +
    `<div class="big">${entry.slain} slain${entry.leaked ? ` · ${entry.leaked} reached the keep` : ''}</div>` +
    `<p>+${entry.bounty}g in loot · +${wage}g the keep's wage${entry.mended ? `<br>The masons patch the keep: +${entry.mended}` : ''}` +
    `${entry.knightsFallen ? `<br>${entry.knightsFallen} knight${entry.knightsFallen === 1 ? '' : 's'} fell and will be back on their feet by the next wave` : ''}` +
    `${entry.lost.length ? `<br>Lost: ${entry.lost.join(', ')}` : ''}</p>` +
    `<p class="quote">&ldquo;${esc(entry.text)}&rdquo;<br><span class="muted">&mdash; ${esc(entry.who)}, ${entry.trade}</span></p>` +
    `<button class="btn btn-primary" id="btn-morning">Back to work</button>`,
    null, true
  );
  $('btn-morning').addEventListener('click', hideOverlay);
}

function fell({ slain }) {
  save.save(game.serialize());
  renderAll();
  const s = S();
  showOverlay(
    `<h2>The keep has fallen</h2>` +
    `<div class="big">Wave ${s.wave}</div>` +
    `<p>${slain} monsters slain this wave before the door gave way.<br>Best stand: wave ${s.best}.</p>` +
    `<button class="btn btn-primary" id="btn-restart">Rebuild the keep</button>`
  );
  $('btn-restart').addEventListener('click', () => { hideOverlay(); newGame(); });
}

// ---------------------------------------------------------------------------
// Overlays & boot
// ---------------------------------------------------------------------------
// `escapable` marks an overlay the player may dismiss with Escape or a click on the
// backdrop. The fallen-keep card is not one: there is nothing behind it to go back to.
function showOverlay(html, cls, canEscape) {
  const card = $('overlay-card');
  card.className = `overlay-card${cls ? ' ' + cls : ''}`;
  card.innerHTML = html;
  escapable = !!canEscape;
  $('overlay').hidden = false;
}
function hideOverlay() { $('overlay').hidden = true; escapable = false; }

function showHelp() {
  showOverlay(
    `<h2>How to hold the marches</h2>` +
    `<p>The horde walks the road from the three gates to <b>the keep</b> in the near corner. Lose the keep and the game is over. Every monster killed is loot, every wave you hold the keep pays a wage, and its masons patch two points of its walls.</p>` +
    `<p>Everything is on the table. The <b>pieces to build</b> stand on the tray beside the board: click one to pick it up, then click a tile to put it there, or drag it straight onto the tile. The <b>next wave</b> stands on the plank beyond the board, one figure for each kind of monster with how many are coming; point at one to read what it does. Your <b>gold</b> is the stack of coins.</p>` +
    `<p><b>Raise the keep</b> (the keep piece on the tray, or K, then click the keep) to give it taller walls, more archers and a higher wall-walk: three levels above the first, each dearer than the last.</p>` +
    `<p><b>Walls</b> bend the road the long way round. <b>Towers</b>, <b>ballistae</b> and <b>mage towers</b> shoot what walks past. A <b>barracks</b> sends knights out to hold monsters still, which is when your archers earn their keep &mdash; click a barracks with the barracks tool again to upgrade it.</p>` +
    `<p>Seal every road and the horde will simply batter through the red-edged tile instead. Leave them a way in and make it a long one.</p>` +
    `<p>The <b>smithy</b> sharpens the blades of the towers, barracks and keep beside it, and the <b>chapel</b> puts heart into the knights and the keep. Towers beside towers see further. Turn on <b>Buffs</b> in the top bar to see what each tile already gets from its neighbours, and hover a bare tile with a building chosen to preview what it would hand to the tiles beside it. A building the horde batters down can be built again; losing the keep is the only defeat.</p>` +
    `<p><b>The view:</b> scroll the mouse wheel to zoom in and out, and drag with the wheel held down (or the left button) to look around. On a touch screen, drag one finger to look around and pinch to zoom. Scroll all the way out to see the whole board again.</p>` +
    `<p><b>Keys:</b> ${Object.entries(HOTKEYS).map(([k, ch]) => `${ch.toUpperCase()} ${BUILD[k].name}`).join(' &middot; ')} &middot; Space sounds the alarm &middot; S cycles speed (×1, ×2, ×½).</p>` +
    `<button class="btn btn-primary" id="btn-help-close">Back to the walls</button>`,
    'help', true);
  $('btn-help-close').addEventListener('click', hideOverlay);
}

function newGame() {
  game.newGame(takeSeed());
  writeSeed(game.state.seed);
  tool = 'wall';
  previewCell = -1;
  save.save(game.serialize());
  renderAll();
}

$('btn-night').addEventListener('click', startWave);
$('btn-speed').addEventListener('click', () => { cycleSpeed(); });
$('btn-help').addEventListener('click', showHelp);
$('btn-log').addEventListener('click', showLog);
$('btn-buffs').addEventListener('click', () => {
  showBuffs = !showBuffs;
  $('btn-buffs').classList.toggle('active', showBuffs);
  $('btn-buffs').textContent = showBuffs ? 'Buffs on' : 'Buffs';
  paintBuffs();
});
$('overlay').addEventListener('click', (ev) => { if (escapable && ev.target === $('overlay')) hideOverlay(); });

// Hotbar keys, so a hand never has to leave the board for the build list.
window.addEventListener('keydown', (ev) => {
  if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
  if (!$('overlay').hidden) { if (ev.key === 'Escape' && escapable) hideOverlay(); return; }
  const k = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
  const pick = Object.keys(HOTKEYS).find((t) => HOTKEYS[t] === k);
  if (pick) { pickTool(pick); ev.preventDefault(); return; }
  // Space would also re-trigger whichever button still has focus.
  if (k === ' ') { ev.preventDefault(); if (document.activeElement !== $('btn-night')) startWave(); return; }
  if (k === 's') { cycleSpeed(); }
  if (k === 'p') { togglePause(); }
});
$('btn-pause').addEventListener('click', (e) => { e.currentTarget.blur(); togglePause(); });
$('btn-new').addEventListener('click', () => {
  if (S().wave > 1 && !S().fallen && !confirm('Abandon this keep and start again?')) return;
  hideOverlay();
  newGame();
});
window.addEventListener('resize', () => { layoutCells(); });

{
  const untouched = S().wave === 1 && !S().grid.some(isBuilding);
  if (pendingSeed != null && (pendingSeed === S().seed || untouched)) {
    if (pendingSeed !== S().seed) game.newGame(pendingSeed);
    pendingSeed = null;
  }
  if (pendingSeed == null) writeSeed(S().seed);
}
save.save(game.serialize());
renderAll();
loop.start();
if (pendingSeed != null) flash('cell-hint', 'That link is somebody else&rsquo;s waves. <b>New keep</b> plays it; yours carries on until then.');
if (S().fallen) {
  showOverlay(`<h2>The keep has fallen</h2><div class="big">Wave ${S().wave}</div><p>Best stand: wave ${S().best}.</p>` +
    `<button class="btn btn-primary" id="btn-restart">Rebuild the keep</button>`);
  $('btn-restart').addEventListener('click', () => { hideOverlay(); newGame(); });
}

// The debug handle, for tests and the console.
expose('__hollowmarch', {
  game,
  state: () => game.state, sim: () => game.sim, flow: () => game.flow, knights: () => game.knights,
  place: (x, y, t) => { tool = t; onCell(idx(x, y)); },
  startWave, newGame, running: () => !!game.sim,
  setSpeed: (v) => { speed = v; }, W, H,
  // setSpeed(0) stops the frame loop moving a wave, so a test can step it by hand
  step: (sec) => { for (let t = 0; t < sec && game.sim; t += SUBSTEP) game.stepSim(SUBSTEP); },
  income: () => game.income(), waveComposition, BUILD, ENEMIES, CASTLE, GATES,
  scene: () => board.count(), cellRect: (i) => board.cellRect(i), view: () => board.view(),
  thingRect: (kind, key) => board.thingRect(kind, key), layout: () => board.layout(), tool: () => tool,
  text: () => JSON.stringify({ wave: S().wave, gold: S().gold, keep: S().castleHp, fallen: S().fallen, live: game.sim ? game.sim.enemies.length : null }),
});
