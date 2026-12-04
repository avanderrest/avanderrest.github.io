/* Hearthvale: the screen. A three.js scene drawn from the sim, the build strip and its tools,
   the cards, walking as a villager, day and night, saving, and the debug handle.

   Build mode is a tabletop: drag to slide over the valley, right-drag (or two fingers) to
   turn, wheel or pinch to zoom; a tool from the strip places, paints, opens walls, furnishes
   or removes. Walk mode follows the villager you are walking as from just behind. */

import * as THREE from 'three';
import { createHearthvale, SEC_PER_HOUR, WAKE, BED, N } from './sim.js';
import {
  CELL, GW, GH, DIRS, GOODS, GOOD_KEYS, ROOMS, PLOTS, SINGLES, FURN, FURN_KEYS, JOBS, JOB_KEYS, BUILD_TABS,
  EDGE_TOOLS, specOf, nameOf, costText, footprint, frontDoor, edgeCells, sideAngle,
} from './pieces.js';
import * as MD from './models.js';
import { store, setting } from '../lib/save.js';
import { readSeed, writeSeed } from '../lib/seed.js';
import { newSeed } from '../lib/rng.js';
import { createAudio } from '../lib/audio.js';
import { expose } from '../lib/debug.js';
import { frameLoop } from '../lib/loop.js';

// ---------- constants ----------
const SAVE = store('hearthvale-save-v1');
const SPEEDS = [1, 2, 4];
const SPEED_PREF = setting('hearthvale-speed', 0);
const ICONS = {
  bedroom: '🛏️', dining: '🍽️', parlour: '🛋️', kitchen: '🍲', well: '🪣', barn: '🏚️', woodcutter: '🪓', mason: '⛏️',
  forester: '🌱', bakery: '🍞', forge: '⚒️', laundry: '🧺', weaver: '🧶', field: '🌾', coop: '🐔', pen: '🐑', paddock: '🐄',
  tavern: '🍺', barber: '💈', shop: '🏪', library: '📚', barracks: '🛡️', throne: '👑', path: '🟫', flowers: '🌷',
  shrub: '🌳', bench: '🪑', lamp: '🏮', fence: '🚧', bridge: '🌉', arch: '🚪', window: '🪟',
  rug: '🟥', plant: '🪴', chest: '🧰', dresser: '🗄️', bookcase: '📖', armchair: '💺', picture: '🖼️', clock: '🕰️', vase: '💐',
};
const FURN_ICON = (k) => (k === 'lamp' ? '💡' : ICONS[k] || '•');
const PAN_KEYS = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const hasTouch = typeof matchMedia !== 'undefined' && matchMedia('(any-pointer: coarse)').matches;

// ---------- the sim ----------
const $ = (id) => document.getElementById(id);
const audio = createAudio('hearthvale-sound');
let toastQ = [];
const w = createHearthvale({
  on(e, d) {
    if (e === 'sfx') sfx(d);
    else if (e === 'toast') toast(d);
    else if (e === 'notice') showNotice(d);
    else if (e === 'layout') { dirty.layout = true; dirty.hud = true; }
    else if (e === 'nature') dirty.nature = true;
    else if (e === 'save') wantSave = true;
  },
});
let wantSave = false;
const dirty = { layout: true, nature: true, hud: true };

function sfx(name) {
  const t = {
    place: () => audio.tone({ freq: 520, to: 700, dur: 0.08, type: 'triangle', vol: 0.05 }),
    built: () => { audio.tone({ freq: 523, dur: 0.12, type: 'triangle', vol: 0.06 }); audio.tone({ freq: 659, dur: 0.12, type: 'triangle', vol: 0.06, delay: 0.1 }); audio.tone({ freq: 784, dur: 0.2, type: 'triangle', vol: 0.06, delay: 0.2 }); },
    remove: () => audio.tone({ freq: 400, to: 240, dur: 0.12, type: 'square', vol: 0.03 }),
    arrive: () => { audio.tone({ freq: 660, dur: 0.1, vol: 0.05 }); audio.tone({ freq: 880, dur: 0.14, vol: 0.05, delay: 0.09 }); },
    chop: () => audio.noise({ dur: 0.09, vol: 0.08, filter: 'bandpass', freq: 900, q: 2 }),
    mine: () => audio.noise({ dur: 0.07, vol: 0.08, filter: 'highpass', freq: 2200 }),
    hammer: () => audio.tone({ freq: 1200, to: 800, dur: 0.05, type: 'square', vol: 0.03 }),
    work: () => audio.noise({ dur: 0.08, vol: 0.04, filter: 'bandpass', freq: 600 }),
    talk: () => { for (let i = 0; i < 3; i++) audio.tone({ freq: 300 + Math.random() * 200, dur: 0.06, type: 'triangle', vol: 0.04, delay: i * 0.08 }); },
    eat: () => audio.tone({ freq: 440, to: 520, dur: 0.1, type: 'sine', vol: 0.05 }),
    drop: () => audio.noise({ dur: 0.05, vol: 0.04, filter: 'lowpass', freq: 500 }),
    none: () => audio.tone({ freq: 220, dur: 0.1, type: 'sine', vol: 0.03 }),
    bad: () => audio.tone({ freq: 180, dur: 0.12, type: 'square', vol: 0.025 }),
  }[name];
  if (t) t();
}

// ---------- three.js ----------
const canvas = $('screen');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
} catch (err) { $('hv-oops').hidden = false; throw err; }
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.background = new THREE.Color(MD.PAL.sky);
scene.fog = new THREE.Fog(MD.PAL.sky, 120, 260);
const camera = new THREE.PerspectiveCamera(42, 1, 0.3, 900);
const hemi = new THREE.HemisphereLight('#eaf6ff', '#5b7a3a', 1.1);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff3dc', 2.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -45; sun.shadow.camera.right = 45; sun.shadow.camera.top = 45; sun.shadow.camera.bottom = -45;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 220;
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
scene.add(sun); scene.add(sun.target);
// a few warm lights that follow the lamps nearest the camera after dark
const pool = Array.from({ length: 5 }, () => { const l = new THREE.PointLight('#ffc27a', 0, 14, 1.6); scene.add(l); return l; });

const layers = { ground: null, tufts: null, nature: null, rooms: null, roofs: null, furn: null, outdoors: null, sites: null };
const peopleG = new THREE.Group(); scene.add(peopleG);
const people = new Map();     // villager id -> mesh
const ghostG = MD.ghost(); scene.add(ghostG);
const edgeMark = MD.edgeMarker('#57c26a'); edgeMark.visible = false; scene.add(edgeMark);
const slotMark = new THREE.Group(); scene.add(slotMark);

function swap(name, obj) {
  if (layers[name]) { scene.remove(layers[name]); layers[name].traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); }
  layers[name] = obj;
  if (obj) scene.add(obj);
}
function rebuildLayout() {
  swap('ground', MD.buildGround(w));
  swap('tufts', MD.buildTufts(w));
  wallList = w.walls();
  swap('rooms', MD.buildRooms(w, wallList));
  swap('roofs', MD.buildRoofs(w));
  swap('furn', MD.buildFurniture(w));
  swap('outdoors', MD.buildOutdoors(w));
  swap('sites', MD.buildSites(w));
  cutState.clear();
  applyRoofs();
}
let siteSig = '';
let wallList = [];
function sitesSignature() { return w.P.filter((p) => !p.built).map((p) => p.id + ':' + JSON.stringify(p.got) + ':' + Math.ceil(p.left * 4)).join('|'); }

// ---------- camera ----------
const cam = { tx: w.GREEN.x * CELL, tz: w.GREEN.z * CELL, yaw: 0.6, pitch: 0.95, dist: 58 };
const walkCam = { yaw: 0, pitch: 0.42, dist: 7.5 };
function placeCamera() {
  let tx, ty, tz, yaw, pitch, dist;
  if (mode === 'walk' && w.walker()) {
    const v = w.walker(), m = people.get(v.id);
    tx = m ? m.position.x : v.x; tz = m ? m.position.z : v.z; ty = 1.4;
    yaw = walkCam.yaw; pitch = walkCam.pitch; dist = walkCam.dist;
  } else {
    tx = cam.tx; tz = cam.tz; ty = 0; yaw = cam.yaw; pitch = cam.pitch; dist = cam.dist;
  }
  camera.position.set(tx + Math.sin(yaw) * Math.cos(pitch) * dist, ty + Math.sin(pitch) * dist, tz + Math.cos(yaw) * Math.cos(pitch) * dist);
  camera.lookAt(tx, ty, tz);
  sun.target.position.set(tx, 0, tz);
}
function resize() {
  // the hint, notice and card sit just above whichever bar is along the bottom
  const bar = mode === 'walk' ? $('hv-walk') : $('hv-build');
  $('stage').style.setProperty('--strip', (bar.offsetHeight || 120) + 'px');
  const r = canvas.getBoundingClientRect();
  renderer.setSize(r.width, r.height, false);
  camera.aspect = r.width / Math.max(1, r.height);
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
function resizeStrip() { const bar = mode === 'walk' ? $('hv-walk') : $('hv-build'); $('stage').style.setProperty('--strip', (bar.offsetHeight || 120) + 'px'); }

// ---------- state of the screen ----------
let mode = 'build';            // 'build' | 'walk'
let tab = 'homes';
let tool = null;               // { kind: 'piece'|'plot'|'edge'|'furn'|'remove', t }
let turn = 0;
let sel = null;                // { type: 'piece'|'person', id }
let roofsOn = true;
let speedI = SPEED_PREF.get() || 0;
let hover = null;              // what the pointer is over: { wx, wz, cell }
let dragPlot = null;           // { x0, z0, x1, z1 } while a plot is being dragged out
let pendingTap = null;         // touch: the first tap of a place-twice
const cutState = new Map();

// ---------- the build strip ----------
function renderTabs() {
  const t = $('hv-tabs');
  t.innerHTML = '';
  for (const b of BUILD_TABS) {
    const el = document.createElement('button');
    el.textContent = b.name; el.setAttribute('role', 'tab'); el.setAttribute('aria-selected', String(tab === b.id));
    el.onclick = () => { tab = b.id; if (tool && tool.kind !== 'remove') setTool(null); renderTabs(); renderItems(); };
    t.appendChild(el);
  }
  const rm = document.createElement('button');
  rm.className = 'tool'; rm.textContent = '🧹 Remove'; rm.setAttribute('aria-pressed', String(!!(tool && tool.kind === 'remove')));
  rm.onclick = () => { setTool(tool && tool.kind === 'remove' ? null : { kind: 'remove' }); };
  t.appendChild(rm);
}
function kindOf(t) {
  if (ROOMS[t]) return 'piece';
  if (PLOTS[t]) return 'plot';
  if (SINGLES[t]) return 'piece';
  if (EDGE_TOOLS[t]) return 'edge';
  if (FURN[t]) return 'furn';
  return null;
}
function renderItems() {
  requestAnimationFrame(resizeStrip);
  const box = $('hv-items');
  box.innerHTML = '';
  const def = BUILD_TABS.find((b) => b.id === tab);
  if (tab === 'people') return renderPeopleStrip(box);
  for (const t of def.items) {
    const s = specOf(t) || EDGE_TOOLS[t] || FURN[t];
    const el = document.createElement('button');
    el.className = 'hv-item';
    const locked = specOf(t) && !w.unlocked(t);
    const cost = (specOf(t) || FURN[t] || {}).cost;
    const short = cost && Object.entries(cost).some(([g, n]) => (w.S.stock[g] || 0) < n);
    if (locked) el.classList.add('locked');
    if (short && !locked) el.classList.add('short');
    el.setAttribute('aria-pressed', String(!!(tool && tool.t === t)));
    const firstBed = t === 'bedroom' && !w.P.some((p) => p.t === 'bedroom');
    const ct = locked ? `★ ${specOf(t).star} renown` : firstBed ? 'free, stands at once' : EDGE_TOOLS[t] ? 'free' : costText(cost);
    el.innerHTML = `<span class="ic">${FURN[t] ? FURN_ICON(t) : ICONS[t] || '•'}</span><span class="nm">${s.name}</span><span class="ct">${ct}</span>`;
    el.title = (s.blurb || '') + (locked ? ` (needs ${specOf(t).star} renown)` : '');
    el.onclick = () => {
      if (locked) { toast(`${s.name} needs ${specOf(t).star} renown. Renown comes from work done and rooms finished.`); sfx('bad'); return; }
      setTool(tool && tool.t === t ? null : { kind: kindOf(t), t });
    };
    box.appendChild(el);
  }
  // the Turn button floats above the strip, so it is in reach on a phone too
  $('btn-turn').hidden = !(mode === 'build' && tool && tool.kind === 'piece' && ROOMS[tool.t]);
}
function renderPeopleStrip(box) {
  $('btn-turn').hidden = true;
  const open = w.openings();
  const free = w.room();
  const add = (job) => {
    const el = document.createElement('button');
    el.className = 'hv-item';
    const n = job ? open[job] : free;
    const can = free > 0 && n > 0;
    if (!can) el.classList.add('locked');
    el.innerHTML = `<span class="ic">${job ? '🧑‍🌾' : '🧑'}</span><span class="nm">${job ? JOBS[job].name : 'Villager'}</span><span class="ct">${free <= 0 ? 'no free bed' : job ? `${n} place${n === 1 ? '' : 's'} free` : 'helps build'}</span>`;
    if (job) el.querySelector('.ic').textContent = jobIcon(job);
    el.title = job ? `${JOBS[job].task}. Needs a free bed and a place at a ${specOf(JOBS[job].at).name.toLowerCase()}.` : 'No trade: builds, carries and pottered about.';
    el.onclick = () => {
      const r = w.addPerson(job);
      if (!r.ok) { toast(r.why); sfx('bad'); return; }
      select({ type: 'person', id: r.v.id });
      renderItems();
    };
    box.appendChild(el);
  };
  add(null);
  for (const j of JOB_KEYS) if (open[j] > 0 || w.V.some((v) => v.job === j)) add(j);
  const note = document.createElement('div');
  note.className = 'ct'; note.style.cssText = 'align-self:center;font-size:.8rem;color:var(--ink-soft);padding:0 8px;max-width:220px';
  note.textContent = free > 0 ? `${free} bed${free === 1 ? '' : 's'} free. Build workplaces to open up trades.` : 'Every bed is taken: build a bedroom to make room for more.';
  box.appendChild(note);
}
const jobIcon = (j) => ({ farmer: '🧑‍🌾', woodcutter: '🪓', forester: '🌱', miner: '⛏️', henwife: '🐔', shepherd: '🐑', dairy: '🐄', baker: '🍞', smith: '⚒️', weaver: '🧶', innkeeper: '🍺', chef: '🧑‍🍳', maid: '🧹', barber: '💈', merchant: '🏪', librarian: '📚', guard: '🛡️', royal: '👑' }[j] || '🧑');

function setTool(t) {
  tool = t; pendingTap = null; dragPlot = null;
  if (t) sel = null, renderCard();
  renderTabs(); renderItems(); refreshGhost(); applyRoofs();
  hint(t ? toolHint() : '');
}
function toolHint() {
  if (!tool) return '';
  const touch = hasTouch ? 'Tap to see it, tap again to place' : 'Click to place';
  const pick = hasTouch ? 'Tap' : 'Click';
  switch (tool.kind) {
    case 'piece': return hasTouch ? `${touch}${ROOMS[tool.t] ? ' · Turn swings the doorway round' : ''}` : ROOMS[tool.t] ? `${touch} · R to turn · Esc to stop` : `${touch} · Esc to stop`;
    case 'plot': return `Drag out a ${PLOTS[tool.t].name.toLowerCase()} (${2}×${2} to ${PLOTS[tool.t].max}×${PLOTS[tool.t].max})`;
    case 'edge': return `Pick a wall of a room for the ${EDGE_TOOLS[tool.t].name.toLowerCase()}`;
    case 'furn': return `${pick} inside a finished room to put the ${FURN[tool.t].name.toLowerCase()} there`;
    case 'remove': return `${pick} a thing to take it away (half its cost back), or a tree or rock to mark it for clearing`;
  }
  return '';
}
function hint(text, bad = false) {
  const h = $('hv-hint');
  h.hidden = !text || mode !== 'build';
  h.textContent = text || '';
  h.classList.toggle('bad', !!bad);
}

// ---------- the HUD ----------
function renderHud() {
  const st = w.stats();
  const chips = $('hv-chips');
  const cap = st.cap;
  chips.innerHTML = GOOD_KEYS.filter((g) => (st.stock[g] || 0) > 0 || g === 'logs' || g === 'stone' || g === 'grain')
    .map((g) => `<span class="hv-chip${st.stock[g] >= cap - 2 ? ' full' : ''}" title="${GOODS[g].name}: ${st.stock[g]} of ${cap}">${GOODS[g].icon}<span class="nm"> ${GOODS[g].name}</span> ${st.stock[g]}</span>`).join('');
  $('hv-folk').innerHTML = `<span class="hv-chip" title="People and beds">🧑<span class="nm"> People</span> ${st.people} / 🛏️<span class="nm"> Beds</span> ${st.beds}</span>` +
    `<span class="hv-chip star" title="Renown: earned by work, opens finer rooms">★<span class="nm"> Renown</span> ${st.renown}</span>` +
    (st.sites ? `<span class="hv-chip" title="Being built">🔨<span class="nm"> Being built</span> ${st.sites}</span>` : '');
  const h = Math.floor(w.S.hour), m = Math.floor((w.S.hour - h) * 60);
  $('hv-clock').textContent = `Day ${w.S.day} · ${String(h).padStart(2, '0')}:${String(Math.floor(m / 10) * 10).padStart(2, '0')}${w.S.warp > 1 ? ' 💤' : ''}`;
}

// A tooltip never shows under a finger, so a tap on any chip writes every chip's name out
// for a few seconds (a second tap puts them away). A mouse still has the titles.
let namedTimer = 0;
$('hv-hud').addEventListener('click', (e) => {
  if (!e.target.closest('.hv-chip')) return;
  const hud = $('hv-hud');
  clearTimeout(namedTimer);
  if (hud.classList.toggle('hv-named')) namedTimer = setTimeout(() => hud.classList.remove('hv-named'), 5000);
});

// ---------- toasts and the notice ----------
function toast(text) {
  if (!text) return;
  const el = document.createElement('div');
  el.className = 'hv-toast'; el.textContent = text;
  const box = $('hv-toasts');
  box.appendChild(el);
  while (box.children.length > 3) box.removeChild(box.firstChild);
  setTimeout(() => el.remove(), 3800);
}
function showNotice(list) {
  const n = $('hv-notice');
  if (!list || !list.length) { n.hidden = true; return; }
  n.innerHTML = `<button class="x" aria-label="Close">×</button><b>This evening in the valley</b><ul>${list.map((l) => `<li>${l}</li>`).join('')}</ul>`;
  n.querySelector('.x').onclick = () => { n.hidden = true; };
  n.hidden = false;
}

// ---------- cards ----------
function select(s) {
  sel = s;
  if (s && tool) { tool = null; renderTabs(); renderItems(); refreshGhost(); hint(''); }
  renderCard();
}
function renderCard() {
  const c = $('hv-card');
  if (!sel || mode !== 'build') { c.hidden = true; return; }
  if (sel.type === 'person') return personCard(c);
  if (sel.type === 'piece') return pieceCard(c);
  c.hidden = true;
}
function whyList(why) {
  return `<ul class="hv-why">${why.map(([l, n]) => `<li><span>${l}</span><span class="${n > 0 ? 'up' : 'down'}">${n > 0 ? '+' : ''}${n}</span></li>`).join('')}</ul>`;
}
function personCard(c) {
  const v = w.V.find((q) => q.id === sel.id);
  if (!v) { sel = null; c.hidden = true; return; }
  const { mood, why } = w.moodOf(v);
  const open = w.openings();
  const job = v.job ? JOBS[v.job] : null;
  const wp = v.work ? w.piece(v.work) : null;
  const home = v.bed ? w.piece(v.bed.id) : null;
  const doing = v.task ? ({ sleep: 'Asleep', eat: 'Having a meal', leisure: 'Taking it easy', build: 'Building', fetch: 'Fetching materials', deliver: 'Carrying materials to a site', store: 'Carrying to the barn', work: job ? job.task : 'Working', fell: job ? job.task : 'Working', plant: 'Planting a sapling', tidy: 'Tidying a home', watch: 'Keeping watch', potter: 'Pottering about', idle: 'Waiting for something to do', fetchin: 'Fetching from the barn', bringin: 'Bringing things to work' }[v.task.k] || 'Busy') : 'Standing about';
  const friends = Object.entries(v.rel).filter(([, n]) => n >= 30).map(([id, n]) => { const q = w.V.find((x) => x.id === +id); return q ? `${q.name}${n >= 60 ? ' ♥' : ''}` : null; }).filter(Boolean);
  const options = ['<option value="">No trade (builds and helps)</option>'].concat(JOB_KEYS.filter((j) => open[j] > 0 || v.job === j).map((j) => `<option value="${j}" ${v.job === j ? 'selected' : ''}>${JOBS[j].name}</option>`));
  c.innerHTML = `<h2>${jobIcon(v.job)} ${v.name}<button class="x" aria-label="Close">×</button></h2>
    <p>${job ? job.name + (wp ? '' : ' (no workplace yet)') : 'No trade'} · ${doing}${v.carry ? ' (carrying ' + Object.entries(v.carry.goods).map(([g, n]) => n + ' ' + GOODS[g].name.toLowerCase()).join(', ') + ')' : ''}</p>
    <p>Mood ${Math.round(mood)}</p><div class="hv-bar"><i style="width:${mood}%;background:${mood >= 60 ? 'var(--green)' : mood >= 40 ? 'var(--gold)' : 'var(--accent)'}"></i></div>
    ${whyList(why)}
    <p>${home ? 'Sleeps in a ' + specOf(home.t).name.toLowerCase() : 'No bed: sleeps by the cart'}${friends.length ? ' · Friends: ' + friends.join(', ') : ''}</p>
    <h3>Trade</h3><select id="hv-job">${options.join('')}</select>
    <div class="row"><button class="hv-btn" id="hv-walkas">Walk as ${v.name}</button><button class="hv-btn quiet" id="hv-dismiss">Move out</button></div>`;
  c.hidden = false;
  c.querySelector('.x').onclick = () => select(null);
  c.querySelector('#hv-job').onchange = (e) => { const r = w.setJob(v.id, e.target.value || null); if (!r.ok) toast(r.why); renderCard(); renderItems(); };
  c.querySelector('#hv-walkas').onclick = () => startWalk(v.id);
  c.querySelector('#hv-dismiss').onclick = (e) => {
    if (e.target.dataset.sure) { w.dismiss(v.id); select(null); renderItems(); return; }
    e.target.dataset.sure = '1'; e.target.textContent = 'Tap again: really?';
  };
}
function pieceCard(c) {
  const p = w.piece(sel.id);
  if (!p) { sel = null; c.hidden = true; return; }
  const s = specOf(p.t) || { name: p.t === 'cart' ? 'The cart' : p.t };
  let body = '';
  if (p.t === 'cart') {
    body = `<p>Where the valley's stores start out: room for 50 of each good until there is a barn. Everything made is carried here or to the nearest barn.</p>`;
  } else if (!p.built) {
    const need = w.siteNeeds(p), done = w.delivered(p);
    const cost = s.cost || {};
    const pct = done ? Math.round((1 - p.left / s.work) * 100) : Math.round(100 * Object.entries(cost).reduce((n, [g, k]) => n + Math.min(k, p.got[g] || 0), 0) / Math.max(1, Object.values(cost).reduce((a, b) => a + b, 0)));
    body = `<p>${done ? 'Being built' : 'Waiting for materials'}: ${pct}%</p><div class="hv-bar"><i style="width:${pct}%"></i></div>
      <p>${done ? `About ${Math.ceil(p.left * 10) / 10} builder-hours left.` : 'Carried so far: ' + (Object.entries(cost).map(([g, k]) => `${Math.min(k, p.got[g] || 0)} of ${k} ${GOODS[g].name.toLowerCase()}`).join(', ') || 'nothing needed')}</p>
      ${!done && Object.keys(need).some((g) => (w.S.stock[g] || 0) < need[g]) ? `<p>The barn is short of ${Object.keys(need).filter((g) => (w.S.stock[g] || 0) < need[g]).map((g) => GOODS[g].name.toLowerCase()).join(' and ')}.</p>` : ''}
      <p><small>Builders are anyone without a trade, and everyone for an hour after lunch.</small></p>`;
  } else {
    body = `<p>${s.blurb || ''}</p>`;
    const jobs = w.jobsAt(p);
    if (jobs) {
      const staff = w.V.filter((v) => v.work === p.id);
      body += `<h3>${JOBS[s.job].name}s (${staff.length} of ${jobs})</h3><div class="hv-list">${staff.map((v) => `<button data-person="${v.id}"><span>${v.name}</span><small>mood ${Math.round(v.mood)}</small></button>`).join('')}</div>`;
      if (staff.length < jobs) body += `<div class="row"><button class="hv-btn" id="hv-hire">Add a ${JOBS[s.job].name.toLowerCase()}</button></div>`;
      const out = Object.entries(p.out || {}).filter(([, n]) => n > 0);
      if (out.length) body += `<p><small>Waiting to go to the barn: ${out.map(([g, n]) => n + ' ' + GOODS[g].name.toLowerCase()).join(', ')}</small></p>`;
    }
    if (ROOMS[p.t] && ROOMS[p.t].kind === 'home') {
      const hid = w.household(p), rooms = w.homeRooms(hid);
      const folk = w.V.filter((v) => v.bed && rooms.some((r) => r.id === v.bed.id));
      const kinds = w.comfort(hid);
      body += `<h3>The home (${rooms.length} room${rooms.length === 1 ? '' : 's'})</h3>
        <p>${folk.length ? folk.map((v) => `<a href="#" data-person="${v.id}">${v.name}</a>`).join(', ') + ' live here.' : 'Nobody lives here yet.'}</p>
        <p>Comfort: ${kinds} of ${FURN_KEYS.length} kinds of furniture (+${Math.round(kinds * 1.5 * 10) / 10} mood each).${kinds < FURN_KEYS.length ? ' Missing: ' + FURN_KEYS.filter((k) => !rooms.some((r) => r.decor.some((d) => d.k === k))).map((k) => FURN[k].name.toLowerCase()).join(', ') + '.' : ''}</p>`;
    }
    if (ROOMS[p.t]) {
      body += `<h3>Furniture</h3>${p.decor.length ? `<div class="hv-list">${p.decor.map((d, i) => `<button data-unfurn="${i}"><span>${FURN_ICON(d.k)} ${FURN[d.k].name}</span><small>take back</small></button>`).join('')}</div>` : '<p><small>None yet: pick something from the Furnish tab.</small></p>'}`;
    }
    if (PLOTS[p.t]) body += `<p><small>${p.w} by ${p.h}.</small></p>`;
  }
  c.innerHTML = `<h2>${ICONS[p.t] || '🛒'} ${s.name}<button class="x" aria-label="Close">×</button></h2>${body}
    ${p.t !== 'cart' ? '<div class="row"><button class="hv-btn quiet" id="hv-remove">Remove</button></div>' : ''}`;
  c.hidden = false;
  c.querySelector('.x').onclick = () => select(null);
  c.querySelectorAll('[data-person]').forEach((el) => { el.onclick = (e) => { e.preventDefault(); select({ type: 'person', id: +el.dataset.person }); }; });
  c.querySelectorAll('[data-unfurn]').forEach((el) => { el.onclick = () => { w.unfurnish(p.id, +el.dataset.unfurn); renderCard(); }; });
  const hire = c.querySelector('#hv-hire');
  if (hire) hire.onclick = () => {
    const idle = w.V.find((v) => !v.job || !v.work);
    if (idle) { const r = w.setJob(idle.id, s.job); if (r.ok) { toast(`${idle.name} becomes the ${JOBS[s.job].name.toLowerCase()}.`); renderCard(); return; } }
    const r = w.addPerson(s.job);
    if (!r.ok) { toast(r.why); sfx('bad'); return; }
    renderCard();
  };
  const rm = c.querySelector('#hv-remove');
  if (rm) rm.onclick = (e) => {
    if (!e.target.dataset.sure) { e.target.dataset.sure = '1'; e.target.textContent = 'Tap again to remove'; return; }
    w.remove(p.id); select(null);
  };
}

// ---------- the pointer ----------
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function groundAt(clientX, clientY) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = new THREE.Vector3();
  if (!ray.ray.intersectPlane(plane, hit)) return null;
  return { wx: hit.x, wz: hit.z, cell: { x: Math.floor(hit.x / CELL), z: Math.floor(hit.z / CELL) } };
}
// the villager drawn nearest the pointer, if close enough on screen
function personAt(clientX, clientY, type = 'mouse') {
  const r = canvas.getBoundingClientRect();
  let best = null, bd = type === 'touch' ? 46 : 34;
  const v3 = new THREE.Vector3();
  for (const [id, m] of people) {
    for (const y of [0.6, 1.2, 1.7]) {
      v3.set(m.position.x, m.position.y + y, m.position.z).project(camera);
      if (v3.z > 1) continue;
      const sx = (v3.x + 1) / 2 * r.width + r.left, sy = (1 - v3.y) / 2 * r.height + r.top;
      const d = Math.hypot(sx - clientX, sy - clientY);
      if (d < bd) { bd = d; best = id; }
    }
  }
  return best;
}
function nearestEdge(h) {
  const fx = h.wx / CELL - h.cell.x, fz = h.wz / CELL - h.cell.z;
  const d = [fz, 1 - fx, 1 - fz, fx];
  let side = 0; for (let s = 1; s < 4; s++) if (d[s] < d[side]) side = s;
  return { x: h.cell.x, z: h.cell.z, side, dist: d[side] * CELL };
}
const ghostColor = { ok: '#57c26a', loose: '#f0b53a', bad: '#e2544a', del: '#e2544a' };
function refreshGhost() {
  ghostG.visible = false; edgeMark.visible = false; slotMark.visible = false;
  if (mode !== 'build' || !hover) return;
  const h = hover;
  if (!tool) return;
  if (tool.kind === 'piece') {
    const f = w.fits(tool.t, h.cell.x, h.cell.z, ROOMS[tool.t] ? turn : 0);
    const cells = f.cells && f.cells.length ? f.cells : footprint(tool.t, h.cell.x, h.cell.z, turn);
    MD.ghostCells(ghostG, cells, f.ok ? (f.loose ? ghostColor.loose : ghostColor.ok) : ghostColor.bad, ROOMS[tool.t] ? frontDoor(tool.t, h.cell.x, h.cell.z, turn) : null, ROOMS[tool.t] ? 2.2 : 0.8);
    ghostG.visible = true;
    hint(f.ok ? (f.loose ? f.why : `${specOf(tool.t).name}: ${costText(specOf(tool.t).cost)}`) : f.why, !f.ok);
  } else if (tool.kind === 'plot') {
    const a = dragPlot || { x0: h.cell.x, z0: h.cell.z, x1: h.cell.x + 2, z1: h.cell.z + 2 };
    const f = w.plotFits(tool.t, a.x0, a.z0, a.x1, a.z1);
    MD.ghostCells(ghostG, f.cells || [], f.ok ? (f.loose ? ghostColor.loose : ghostColor.ok) : ghostColor.bad, null, 0.4);
    ghostG.visible = true;
    hint(dragPlot ? (f.ok ? `${f.w}×${f.h} ${PLOTS[tool.t].name.toLowerCase()}${f.loose ? ': ' + f.why : ''}` : f.why) : toolHint(), dragPlot && !f.ok);
  } else if (tool.kind === 'edge') {
    const e = nearestEdge(h);
    const f = w.edgeFits(tool.t, e.x, e.z, e.side);
    const { mid, vert } = edgeCells(f.key || keyOf(e));
    edgeMark.position.set(mid.x, 1.5, mid.z);
    edgeMark.scale.set(vert ? 0.5 : CELL * 0.8, 3.1, vert ? CELL * 0.8 : 0.5);
    edgeMark.material.color.set(f.ok ? ghostColor.ok : ghostColor.bad);
    edgeMark.visible = true;
    hint(f.ok ? `${EDGE_TOOLS[tool.t].name} here` : f.why, !f.ok);
  } else if (tool.kind === 'furn') {
    const p = w.pieceAt(h.cell.x, h.cell.z);
    if (p && ROOMS[p.t] && p.built) {
      const free = w.freeSlots(p, tool.t);
      if (free.length) {
        const at = free.reduce((b, s) => (Math.hypot(s.x - h.wx, s.z - h.wz) < Math.hypot(b.x - h.wx, b.z - h.wz) ? s : b));
        while (slotMark.children.length) slotMark.remove(slotMark.children[0]);
        const m = MD.furniture(tool.t);
        m.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.6; } });
        m.position.set(at.x, 0.09, at.z); m.rotation.y = sideAngle(at.face);
        slotMark.add(m); slotMark.visible = true;
        hint(`${FURN[tool.t].name}: ${costText(FURN[tool.t].cost)}`);
      } else hint('No room left for that in here', true);
    } else hint('Point inside a finished room', true);
  } else if (tool.kind === 'remove') {
    const r = removeTarget(h);
    if (r && r.piece) {
      MD.ghostCells(ghostG, w.cellsOf(r.piece), ghostColor.del, null, ROOMS[r.piece.t] ? 3.3 : 0.9);
      ghostG.visible = true;
      hint(`Remove the ${specOf(r.piece.t).name.toLowerCase()}`, false);
    } else if (r && r.edge) {
      const { mid, vert } = edgeCells(r.edge.key);
      edgeMark.position.set(mid.x, 1.5, mid.z); edgeMark.scale.set(vert ? 0.5 : CELL * 0.8, 3.1, vert ? CELL * 0.8 : 0.5);
      edgeMark.material.color.set(ghostColor.del); edgeMark.visible = true;
      hint('Wall it up again');
    } else if (r && r.decor) hint(`Take back the ${FURN[r.decor.k].name.toLowerCase()}`);
    else if (r && r.nature) hint(r.marked ? 'Unmark it' : `Mark the ${r.nature === N.TREE ? 'tree' : 'rock'} for clearing`);
    else hint('Nothing to remove here');
  }
}
const keyOf = (e) => ({ 0: `h${e.x},${e.z}`, 2: `h${e.x},${e.z + 1}`, 3: `v${e.x},${e.z}`, 1: `v${e.x + 1},${e.z}` })[e.side];
function removeTarget(h) {
  const p = w.pieceAt(h.cell.x, h.cell.z);
  if (p && ROOMS[p.t] && p.built) {
    // furniture first, then an opening in a wall, then the room
    let best = null, bd = 0.9;
    p.decor.forEach((d, i) => { const dd = Math.hypot(d.x - h.wx, d.z - h.wz); if (dd < bd) { bd = dd; best = { decor: d, id: p.id, i }; } });
    if (best) return best;
    const e = nearestEdge(h);
    const key = keyOf(e);
    if (e.dist < 0.7 && w.edges.has(key)) return { edge: { ...e, key } };
  }
  if (p && p.t !== 'cart') return { piece: p };
  const i = h.cell.z * GW + h.cell.x;
  if (h.cell.x >= 0 && h.cell.z >= 0 && h.cell.x < GW && h.cell.z < GH && (w.nature[i] === N.TREE || w.nature[i] === N.ROCK)) return { nature: w.nature[i], marked: w.marks.has(i) };
  return null;
}

// Do the tool at a point (a click, or a confirmed tap).
function useTool(h) {
  if (!tool || !h) return;
  let r = { ok: false };
  if (tool.kind === 'piece') r = w.place(tool.t, h.cell.x, h.cell.z, ROOMS[tool.t] ? turn : 0);
  else if (tool.kind === 'edge') { const e = nearestEdge(h); r = w.setEdge(tool.t, e.x, e.z, e.side); }
  else if (tool.kind === 'furn') { const p = w.pieceAt(h.cell.x, h.cell.z); r = p ? w.furnish(tool.t, p.id, h.wx, h.wz) : { ok: false, why: 'Point inside a finished room' }; }
  else if (tool.kind === 'remove') {
    const t = removeTarget(h);
    if (!t) r = { ok: false, why: 'Nothing to remove there' };
    else if (t.decor) r = w.unfurnish(t.id, t.i);
    else if (t.edge) r = w.clearEdge(t.edge.x, t.edge.z, t.edge.side);
    else if (t.piece) r = w.remove(t.piece.id);
    else if (t.nature) r = w.mark(h.cell.x, h.cell.z);
  }
  if (!r.ok && r.why) { toast(r.why); sfx('bad'); }
  if (r.ok && tool && tool.kind === 'piece' && ROOMS[tool.t] && tool.t === 'bedroom' && w.V.length === 0) {
    tab = 'people'; setTool(null); renderTabs(); renderItems();
  }
  renderItems(); refreshGhost();
}

const ptrs = new Map();
let drag = null;   // { x, y, moved, button, startCam }
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* a pointer that is already gone */ }
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ptrs.size === 2) { drag = { two: true, ...twoInfo() }; if (dragPlot) { dragPlot = null; refreshGhost(); } return; }
  drag = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, moved: false, button: e.button, type: e.pointerType };
  if (mode === 'build' && tool && tool.kind === 'plot' && e.button === 0) {
    const h = groundAt(e.clientX, e.clientY);
    if (h) { dragPlot = { x0: h.cell.x, z0: h.cell.z, x1: h.cell.x, z1: h.cell.z }; drag.plot = true; refreshGhost(); }
  }
});
function twoInfo() {
  const [a, b] = [...ptrs.values()];
  return { mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y), ang: Math.atan2(b.y - a.y, b.x - a.x) };
}
canvas.addEventListener('pointermove', (e) => {
  if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (drag && drag.two && ptrs.size === 2) {
    const t = twoInfo();
    const zoom = drag.d / Math.max(1, t.d);
    if (mode === 'walk') { walkCam.dist = clamp(walkCam.dist * zoom, 3, 16); walkCam.yaw -= (t.ang - drag.ang); }
    else {
      cam.dist = clamp(cam.dist * zoom, 12, 150); cam.yaw -= (t.ang - drag.ang);
      // both fingers sliding up or down together tilt the view (as in a maps app); sideways pans
      panBy(t.mx - drag.mx, 0);
      cam.pitch = clamp(cam.pitch + (t.my - drag.my) * 0.004, 0.35, 1.45);
    }
    Object.assign(drag, t);
    return;
  }
  if (!drag || !ptrs.has(e.pointerId)) {
    if (e.pointerType === 'mouse' || e.pointerType === 'pen') { hover = groundAt(e.clientX, e.clientY); refreshGhost(); }
    if (e.pointerType === 'pen') penHoverAt = performance.now();
    return;
  }
  const dx = e.clientX - drag.lx, dy = e.clientY - drag.ly;
  if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) drag.moved = true;
  drag.lx = e.clientX; drag.ly = e.clientY;
  if (drag.plot) {
    const h = groundAt(e.clientX, e.clientY);
    if (h) { dragPlot.x1 = h.cell.x; dragPlot.z1 = h.cell.z; hover = h; refreshGhost(); }
    return;
  }
  if (!drag.moved) return;
  if (mode === 'walk') { walkCam.yaw -= dx * 0.006; walkCam.pitch = clamp(walkCam.pitch + dy * 0.004, 0.05, 1.2); return; }
  if (drag.button === 2 || drag.button === 1 || e.shiftKey) { cam.yaw -= dx * 0.006; cam.pitch = clamp(cam.pitch + dy * 0.004, 0.35, 1.45); }
  else panBy(dx, dy);
  if (e.pointerType === 'mouse') { hover = groundAt(e.clientX, e.clientY); refreshGhost(); }
});
function endPointer(e) {
  ptrs.delete(e.pointerId);
  const d = drag;
  if (ptrs.size === 0) drag = null;
  else if (d && d.two) { drag = null; return; }
  if (!d || d.two) return;
  if (d.plot) {
    if (dragPlot) {
      const r = w.paint(tool.t, dragPlot.x0, dragPlot.z0, dragPlot.x1, dragPlot.z1);
      if (!r.ok) { toast(r.why); sfx('bad'); }
      dragPlot = null; renderItems(); refreshGhost();
    }
    return;
  }
  if (d.moved || d.button !== 0) return;
  click(e.clientX, e.clientY, d.type);
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', (e) => { ptrs.delete(e.pointerId); drag = null; dragPlot = null; });
canvas.addEventListener('pointerleave', (e) => { if ((e.pointerType === 'mouse' || e.pointerType === 'pen') && !drag) { hover = null; refreshGhost(); } });
let penHoverAt = -1e9;
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const k = Math.exp(e.deltaY * 0.0012);
  if (mode === 'walk') walkCam.dist = clamp(walkCam.dist * k, 3, 16);
  else cam.dist = clamp(cam.dist * k, 12, 150);
}, { passive: false });
function click(x, y, type) {
  if (mode === 'walk') return;
  const h = groundAt(x, y);
  hover = h;
  if (tool) {
    // a pen that hovered here has already shown the ghost, like a mouse
    const shown = type === 'mouse' || (type === 'pen' && performance.now() - penHoverAt < 1500);
    if (!shown) {
      // a touch shows first, then places on a second tap on the same spot
      const key = h ? `${h.cell.x},${h.cell.z}` + (tool.kind === 'edge' ? ':' + nearestEdge(h).side : '') : '';
      if (!pendingTap || pendingTap !== key) { pendingTap = key; refreshGhost(); return; }
      pendingTap = null;
    }
    useTool(h);
    return;
  }
  const pid = personAt(x, y, type);
  if (pid) { select({ type: 'person', id: pid }); return; }
  if (h) { const p = w.pieceAt(h.cell.x, h.cell.z); if (p && !SINGLES[p.t]?.deco) { select({ type: 'piece', id: p.id }); return; } }
  select(null);
}
function panBy(dx, dy) {
  const k = cam.dist * 0.0016;
  const s = Math.sin(cam.yaw), c = Math.cos(cam.yaw);
  cam.tx += (-dx * c - dy * s) * k;
  cam.tz += (dx * s - dy * c) * k;
  cam.tx = clamp(cam.tx, -10, GW * CELL + 10); cam.tz = clamp(cam.tz, -10, GH * CELL + 10);
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- keys ----------
const keys = new Set();
window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA')) return;
  if ($('hv-help').open) return;
  keys.add(e.code);
  if (mode === 'walk') {
    if (e.code === 'KeyE' || e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); doAct(); }
    if (e.code === 'Escape') stopWalk();
    return;
  }
  if (e.code === 'KeyR' && tool && tool.kind === 'piece') { turn = (turn + 1) & 3; refreshGhost(); }
  if (e.code === 'Escape') { if (tool) setTool(null); else select(null); }
  if (e.code === 'KeyQ') cam.yaw += 0.2;
  if (e.code === 'KeyE') cam.yaw -= 0.2;
  if (PAN_KEYS[e.code]) e.preventDefault();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());

// ---------- walking ----------
function startWalk(id) {
  const v = w.V.find((q) => q.id === id);
  if (!v) return;
  w.possess(id);
  mode = 'walk';
  walkCam.yaw = v.face + Math.PI;
  setTool(null); sel = null; renderCard();
  $('hv-build').hidden = true; $('hv-walk').hidden = false; $('hv-pad').hidden = !hasTouch;
  $('hv-who').textContent = `Walking as ${v.name}${v.job ? ', the ' + JOBS[v.job].name.toLowerCase() : ''}`;
  $('hv-hint').hidden = true;
  say('');
  applyRoofs(); resizeStrip();
}
function stopWalk() {
  const v = w.walker();
  w.release();
  mode = 'build';
  if (v) { cam.tx = v.x; cam.tz = v.z; }
  $('hv-build').hidden = false; $('hv-walk').hidden = true; $('hv-pad').hidden = true;
  for (const k of [...cutState.keys()]) cutWall(k, false);
  applyRoofs(); renderItems();
}
let sayT = 0;
function say(text) {
  const s = $('hv-say');
  s.hidden = !text; s.textContent = text || '';
  sayT = text ? 4 : 0;
}
function doAct() {
  const r = w.act();
  if (r.ok) { if (r.said) say(r.said); }
  else if (r.why) { say(r.why); sfx('bad'); }
}
$('btn-act').onclick = doAct;
$('btn-turn').onclick = () => { turn = (turn + 1) & 3; refreshGhost(); };
$('btn-back').onclick = stopWalk;
// the stick on a touch screen
const stick = { x: 0, z: 0, id: null };
$('hv-pad').addEventListener('pointerdown', (e) => { stick.id = e.pointerId; try { $('hv-pad').setPointerCapture(e.pointerId); } catch (err) { /* gone */ } moveStick(e); });
$('hv-pad').addEventListener('pointermove', (e) => { if (e.pointerId === stick.id) moveStick(e); });
const endStick = (e) => { if (e.pointerId !== stick.id) return; stick.id = null; stick.x = stick.z = 0; $('hv-knob').style.transform = ''; };
$('hv-pad').addEventListener('pointerup', endStick);
$('hv-pad').addEventListener('pointercancel', endStick);
function moveStick(e) {
  const r = $('hv-pad').getBoundingClientRect();
  let dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2), dz = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
  const l = Math.hypot(dx, dz); if (l > 1) { dx /= l; dz /= l; }
  stick.x = dx; stick.z = dz;
  $('hv-knob').style.transform = `translate(${dx * 34}px, ${dz * 34}px)`;
}
function walkInput(dt) {
  let ix = stick.x, iz = stick.z;
  for (const [k, [dx, dz]] of Object.entries(PAN_KEYS)) if (keys.has(k)) { ix += dx; iz += dz; }
  const l = Math.hypot(ix, iz);
  if (l > 1) { ix /= l; iz /= l; }
  // relative to where the camera looks
  const s = Math.sin(walkCam.yaw), c = Math.cos(walkCam.yaw);
  const wx = ix * c + iz * s, wz = -ix * s + iz * c;
  w.steer(wx, wz, dt, keys.has('ShiftLeft') || keys.has('ShiftRight'));
  // the camera drifts round behind a walker on the move
  if (l > 0.1 && !drag) {
    const v = w.walker();
    if (v) { let d = (v.face + Math.PI) - walkCam.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); walkCam.yaw += d * Math.min(1, dt * 1.2) * (Math.abs(iz) > 0.3 ? 1 : 0); }
  }
}
let promptT = 0;
function updatePrompt() {
  const list = w.prompts();
  const b = $('btn-act');
  if (list.length) { b.disabled = false; b.textContent = `${hasTouch ? '' : 'E · '}${list[0].label}`; }
  else { b.disabled = true; b.textContent = `${hasTouch ? '' : 'E · '}Nothing here`; }
}

// ---------- roofs and walls ----------
function applyRoofs() {
  if (!layers.roofs) return;
  const lift = !roofsOn || (mode === 'build' && tool && (tool.kind === 'furn' || tool.kind === 'edge' || (tool.kind === 'remove')));
  const v = mode === 'walk' ? w.walker() : null;
  for (const r of layers.roofs.children) {
    let show = !lift;
    if (v) {
      const p = w.piece(r.userData.id);
      if (p) {
        const cells = w.cellsOf(p);
        const near = cells.some((c) => Math.hypot((c.x + 0.5) * CELL - v.x, (c.z + 0.5) * CELL - v.z) < 9);
        if (near) show = false;
      }
    }
    r.visible = show;
  }
}
function cutWall(key, on) {
  const rooms = layers.rooms && layers.rooms.userData;
  if (!rooms) return;
  for (const b of [rooms.bricks, rooms.trims, rooms.glass]) b.cutAway(key, on);
  if (on) cutState.set(key, true); else cutState.delete(key);
}
// In walk mode, walls between the camera and the walker come down to knee height; in build
// mode with the roofs lifted, the walls facing the camera do.
function updateCutaway() {
  if (!layers.rooms) return;
  const want = new Set();
  const v = mode === 'walk' ? w.walker() : null;
  const roofsLifted = mode === 'build' && layers.roofs && layers.roofs.children.length && !layers.roofs.children.some((r) => r.visible);
  if (v || roofsLifted) {
    const cx = camera.position.x, cz = camera.position.z;
    for (const e of wallList) {
      if (v) {
        const d = Math.hypot(e.mid.x - v.x, e.mid.z - v.z);
        if (d > 14) continue;
        // does the wall cross the line from the camera to the walker (or stand just in front)?
        const t = segDist(e.mid.x, e.mid.z, cx, cz, v.x, v.z);
        if (t < 2.4 && Math.hypot(e.mid.x - cx, e.mid.z - cz) < Math.hypot(v.x - cx, v.z - cz) + 1) want.add(e.key);
      } else {
        // a wall whose room lies beyond it, seen from the camera, comes down
        const toCam = { x: cx - e.mid.x, z: cz - e.mid.z };
        const owner = e.rooms.map((id) => w.piece(id)).filter(Boolean);
        for (const p of owner) {
          const cells = w.cellsOf(p);
          const mx = cells.reduce((n, c) => n + (c.x + 0.5) * CELL, 0) / cells.length, mz = cells.reduce((n, c) => n + (c.z + 0.5) * CELL, 0) / cells.length;
          if ((e.mid.x - mx) * toCam.x + (e.mid.z - mz) * toCam.z > 0) want.add(e.key);
        }
      }
    }
  }
  for (const k of [...cutState.keys()]) if (!want.has(k)) cutWall(k, false);
  for (const k of want) if (!cutState.has(k)) cutWall(k, true);
}
function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  const t = l2 ? clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1) : 0;
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

// ---------- people on screen ----------
function syncPeople() {
  const live = new Set();
  for (const v of w.V) {
    live.add(v.id);
    let m = people.get(v.id);
    if (m && (m.userData.job !== v.job || m.userData.hairdo !== v.look.hairdo)) { peopleG.remove(m); m = null; }
    if (!m) {
      m = MD.person(v);
      m.position.set(v.x, 0, v.z);
      m.rotation.y = v.face;
      peopleG.add(m); people.set(v.id, m);
    }
  }
  for (const [id, m] of people) if (!live.has(id)) { peopleG.remove(m); people.delete(id); }
}
let clock = 0;
function animatePeople(dt) {
  clock += dt;
  for (const v of w.V) {
    const m = people.get(v.id);
    if (!m) continue;
    const u = m.userData;
    // ease towards the sim's position (it moves in steps)
    const k = Math.min(1, dt * 14);
    const jump = Math.hypot(v.x - m.position.x, v.z - m.position.z) > 6;
    m.position.x = jump ? v.x : m.position.x + (v.x - m.position.x) * k;
    m.position.z = jump ? v.z : m.position.z + (v.z - m.position.z) * k;
    let dr = v.face - m.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
    m.rotation.y += dr * Math.min(1, dt * 10);
    const act = v.act;
    const t = clock * 8 + v.id;
    const walking = act === 'walk' || act === 'carry';
    const swing = walking ? Math.sin(t) * 0.6 : 0;
    u.legs[0].rotation.x = swing; u.legs[1].rotation.x = -swing;
    u.arms[0].rotation.x = -swing * 0.8; u.arms[1].rotation.x = swing * 0.8;
    u.arms[0].rotation.z = 0; u.arms[1].rotation.z = 0;
    u.body.rotation.set(0, 0, 0); u.body.position.set(0, walking ? Math.abs(Math.sin(t)) * 0.05 : 0, 0);
    u.head.rotation.set(0, 0, 0);
    u.tool.visible = false;
    u.crate.visible = act === 'carry';
    if (act === 'carry') { u.arms[0].rotation.x = u.arms[1].rotation.x = -1.2; u.legs[0].rotation.x = swing; u.legs[1].rotation.x = -swing; }
    if (act === 'sleep') { u.body.rotation.x = -Math.PI / 2; u.body.position.set(0, 0.62, 0.7); }
    if (act === 'doze') { u.body.rotation.x = -Math.PI / 2; u.body.position.set(0, 0.22, 0.7); }
    if (act === 'sit' || act === 'eat') {
      u.legs[0].rotation.x = u.legs[1].rotation.x = -Math.PI / 2;
      u.body.position.y = -0.18;
      if (act === 'eat') u.arms[1].rotation.x = -1.2 + Math.sin(t * 0.7) * 0.4;
    }
    if (['work', 'chop', 'mine', 'build', 'sweep', 'watch'].includes(act)) {
      u.tool.visible = act !== 'watch';
      const s = Math.sin(t * (act === 'sweep' ? 1.2 : 1.6));
      if (act === 'sweep') { u.arms[1].rotation.x = -0.4 + s * 0.4; u.arms[0].rotation.x = -0.5 + s * 0.3; }
      else if (act === 'watch') { u.head.rotation.y = Math.sin(clock * 0.8 + v.id) * 0.6; }
      else { u.arms[1].rotation.x = -1.6 + s * 0.9; if (act !== 'work') u.arms[0].rotation.x = -1.2 + s * 0.6; }
    }
    if (act === 'talk') { u.arms[1].rotation.x = -0.5 + Math.sin(clock * 6 + v.id) * 0.3; u.head.rotation.y = Math.sin(clock * 3) * 0.15; }
    if (act === 'stand') u.head.rotation.y = Math.sin(clock * 0.5 + v.id * 3) * 0.3;
    if (v.carry) {
      const g = Object.keys(v.carry.goods)[0];
      const col = { logs: MD.PAL.trunk, stone: MD.PAL.rock, grain: MD.PAL.wheat, wool: MD.PAL.wool, bread: '#d08a4a', eggs: '#f4f1ea', milk: '#f4f1ea', stew: '#9a5a2a', cloth: MD.PAL.cloth, tools: MD.PAL.iron }[g];
      if (col) u.cargo.material = MD.mat(col);
    }
    u.ring.visible = (sel && sel.type === 'person' && sel.id === v.id) || (mode === 'walk' && w.S.walker === v.id);
  }
}
function animateAnimals(dt) {
  const list = layers.outdoors && layers.outdoors.userData.animals;
  if (!list) return;
  for (const a of list) {
    const u = a.userData;
    u.t = (u.t || 0) - dt;
    if (u.t <= 0) { u.t = 2 + Math.random() * 4; u.tx = u.box.x0 + Math.random() * (u.box.x1 - u.box.x0); u.tz = u.box.z0 + Math.random() * (u.box.z1 - u.box.z0); }
    const dx = u.tx - a.position.x, dz = u.tz - a.position.z, d = Math.hypot(dx, dz);
    const sp = u.kind === 'hen' ? 1.2 : 0.6;
    if (d > 0.1) { a.position.x += dx / d * Math.min(d, sp * dt); a.position.z += dz / d * Math.min(d, sp * dt); a.rotation.y = Math.atan2(dx, dz); u.body.position.y = Math.abs(Math.sin(clock * 10 + u.seed)) * 0.05; }
    else if (u.kind === 'hen') u.body.rotation.x = Math.max(0, Math.sin(clock * 3 + u.seed)) * 0.5;
  }
}
function animateCrops() {
  const list = layers.outdoors && layers.outdoors.userData.crops;
  if (!list) return;
  for (const { id, crops } of list) {
    const p = w.piece(id);
    const grown = p ? Math.min(1, ((p.out.grain || 0) + 1) / 6) : 0.3;
    const day = (w.S.day + id) % 4 / 4;
    const g = 0.35 + 0.65 * Math.max(grown, day);
    for (const c of crops) { c.scale.y = 0.6 * g; c.position.y = 0.3 * g + 0.02; c.material = MD.mat(g > 0.8 ? MD.PAL.wheat : MD.PAL.crop); }
  }
}

// ---------- day and night ----------
const skyDay = new THREE.Color(MD.PAL.sky), skyNight = new THREE.Color(MD.PAL.skyNight), skyDusk = new THREE.Color('#f2b98a');
function light() {
  const h = w.S.hour;
  // daylight from 0 (night) to 1 (noon), with a soft dawn and dusk
  const dayK = clamp(Math.sin(((h - 5.5) / 15.5) * Math.PI), 0, 1);
  const dusk = clamp(1 - Math.abs(h - 19.5) / 1.6, 0, 1) + clamp(1 - Math.abs(h - 6.2) / 1.2, 0, 1) * 0.6;
  const sky = skyNight.clone().lerp(skyDay, Math.pow(dayK, 0.6)).lerp(skyDusk, dusk * 0.45);
  scene.background.copy(sky); scene.fog.color.copy(sky);
  // the haze sits beyond what the camera is looking at, whatever the zoom
  const far = mode === 'walk' ? 40 : cam.dist;
  scene.fog.near = far * 2.2; scene.fog.far = far * 5 + 60;
  hemi.intensity = 0.35 + 0.85 * dayK;
  hemi.color.set(dayK > 0.2 ? '#eaf6ff' : '#9fb0e0');
  sun.intensity = 0.15 + 2.1 * dayK;
  sun.color.set(dusk > 0.3 ? '#ffc890' : '#fff3dc');
  const ang = ((h - 6) / 15) * Math.PI;
  const t = sun.target.position;
  sun.position.set(t.x + Math.cos(ang) * 60, 25 + Math.sin(Math.max(0.15, Math.sin(ang))) * 55, t.z + 30);
  const night = 1 - dayK;
  // windows and lamps glow after dark
  const rooms = layers.rooms && layers.rooms.userData;
  if (rooms) { const m = rooms.glass.material; m.emissive = m.emissive || new THREE.Color(); m.emissive.set(MD.PAL.glow); m.emissiveIntensity = night * 0.9; }
  const lamps = (layers.outdoors && layers.outdoors.userData.lamps) || [];
  for (const l of lamps) l.glow.material.emissiveIntensity = 0.2 + night * 1.6;
  // the pool of warm lights goes to the lamps and hearths nearest the camera's target
  const ct = mode === 'walk' && w.walker() ? w.walker() : { x: cam.tx, z: cam.tz };
  const spots = lamps.map((l) => ({ x: l.x, y: 3, z: l.z }));
  for (const p of w.P) if (p.built && (p.t === 'parlour' || p.t === 'tavern' || p.t === 'forge' || p.t === 'bakery')) { const f = w.fixtures(p)[0]; spots.push({ x: f.x, y: 1.6, z: f.z }); }
  spots.sort((a, b) => Math.hypot(a.x - ct.x, a.z - ct.z) - Math.hypot(b.x - ct.x, b.z - ct.z));
  pool.forEach((pl, i) => { const s = spots[i]; if (s && night > 0.3) { pl.position.set(s.x, s.y, s.z); pl.intensity = (night - 0.3) * 30; } else pl.intensity = 0; });
}

// ---------- saving ----------
function save() { SAVE.save(w.serialize()); wantSave = false; }
setInterval(() => { if (wantSave) save(); }, 4000);
setInterval(() => save(), 30000);
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
window.addEventListener('pagehide', save);

function newValley(seed) {
  w.newGame(seed);
  writeSeed(seed);
  cam.tx = w.GREEN.x * CELL; cam.tz = w.GREEN.z * CELL; cam.dist = 58; cam.yaw = 0.6; cam.pitch = 0.95;
  select(null); tab = 'homes'; setTool({ kind: 'piece', t: 'bedroom' });
  toast('An empty valley and a cart of logs and stone. Start with a bedroom: the first one stands at once.');
  save();
}

// ---------- buttons ----------
$('btn-speed').onclick = () => { speedI = (speedI + 1) % SPEEDS.length; SPEED_PREF.set(speedI); $('btn-speed').textContent = SPEEDS[speedI] + '×'; };
$('btn-speed').textContent = SPEEDS[speedI] + '×';
$('btn-roofs').onclick = () => { roofsOn = !roofsOn; $('btn-roofs').setAttribute('aria-pressed', String(roofsOn)); applyRoofs(); };
$('btn-new').onclick = (e) => {
  if (!e.target.dataset.sure) { e.target.dataset.sure = '1'; e.target.textContent = 'Sure? Click again'; setTimeout(() => { delete e.target.dataset.sure; e.target.textContent = 'New valley'; }, 3000); return; }
  delete e.target.dataset.sure; e.target.textContent = 'New valley';
  if (mode === 'walk') stopWalk();
  newValley(newSeed());
};
const soundBtn = $('btn-sound');
const syncSound = () => { soundBtn.setAttribute('aria-pressed', String(audio.on)); $('sound-state').textContent = audio.on ? 'on' : 'off'; };
soundBtn.onclick = () => { audio.toggle(); syncSound(); };
syncSound();
$('btn-help').onclick = () => $('hv-help').showModal();

// ---------- the loop ----------
let hudT = 0;
function frame(dt) {
  const sp = mode === 'walk' ? 1 : SPEEDS[speedI];
  let left = dt * sp;
  while (left > 0) { const s = Math.min(0.1, left); w.step(s); left -= s; }
  if (mode === 'walk') {
    if (!w.walker()) stopWalk();
    else walkInput(dt);
    promptT -= dt; if (promptT <= 0) { promptT = 0.15; updatePrompt(); }
    if (sayT > 0) { sayT -= dt; if (sayT <= 0) say(''); }
  } else {
    // keys slide the view
    let kx = 0, kz = 0;
    for (const [k, [dx, dz]] of Object.entries(PAN_KEYS)) if (keys.has(k)) { kx += dx; kz += dz; }
    if (kx || kz) panBy(-kx * 500 * dt, -kz * 500 * dt);
  }
  if (dirty.layout) { dirty.layout = false; dirty.nature = true; rebuildLayout(); siteSig = sitesSignature(); refreshGhost(); renderItems(); if (sel) renderCard(); }
  if (dirty.nature) { dirty.nature = false; swap('nature', MD.buildNature(w)); }
  const sig = sitesSignature();
  if (sig !== siteSig) { siteSig = sig; swap('sites', MD.buildSites(w)); wallList = w.walls(); swap('rooms', MD.buildRooms(w, wallList)); cutState.clear(); }
  syncPeople();
  animatePeople(dt);
  animateAnimals(dt);
  hudT -= dt;
  if (hudT <= 0) {
    hudT = 0.25;
    renderHud(); animateCrops();
    if (mode === 'walk') applyRoofs();
    if (sel && Math.random() < 0.25) renderCard();
  }
  light();
  placeCamera();
  updateCutaway();
  renderer.render(scene, camera);
}

// ---------- start ----------
resize();
renderTabs(); renderItems();
const saved = SAVE.load();
const urlSeed = readSeed();
if (saved && saved.v === 1 && (urlSeed == null || urlSeed === saved.seed) && w.restore(saved)) {
  writeSeed(saved.seed);
  const first = w.V[0];
  if (first) { cam.tx = first.x; cam.tz = first.z; }
} else {
  newValley(urlSeed != null ? urlSeed : newSeed());
  if (!localStorage.getItem('hearthvale-seen')) { try { localStorage.setItem('hearthvale-seen', '1'); } catch (e) { /* private mode */ } }
}
renderItems();
const loop = frameLoop(frame);
loop.start();

// ---------- the debug handle ----------
expose('__hearthvale', {
  w, camera, scene, cam, walkCam, people, layers,
  get mode() { return mode; },
  get tool() { return tool; },
  setTool: (t) => setTool(t), select, startWalk, stopWalk, doAct,
  setTab: (id) => { tab = id; renderTabs(); renderItems(); },
  // run the village on for `hours` village hours at once (for tests and screenshots)
  fast(hours) { const n = Math.ceil(hours * SEC_PER_HOUR / 0.25); for (let i = 0; i < n; i++) w.step(0.25); },
  look(x, z, dist, yaw, pitch) { cam.tx = x * CELL; cam.tz = z * CELL; if (dist) cam.dist = dist; if (yaw != null) cam.yaw = yaw; if (pitch != null) cam.pitch = pitch; },
  roofs(on) { roofsOn = on; $('btn-roofs').setAttribute('aria-pressed', String(on)); applyRoofs(); },
  frame: () => frame(0),
  save, loop, WAKE, BED,
  text: () => w.text(),
});
