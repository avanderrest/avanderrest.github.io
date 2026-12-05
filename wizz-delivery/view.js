/* Wizz Delivery: the screen. The town itself is 3D (view3d.js); this file bakes the flat
   street surface it is laid on, paints the pins, bubbles and labels over the WebGL canvas,
   draws the minimap, keeps the order board and the bag, and turns keys and the on-screen
   pad into the driver's input. See sim.js for the rules and ASSETS.md for the art. */
import { createWizz } from './sim.js';
import { expose } from '../lib/debug.js';
import { levelFromQuery, validateLevel } from './level.js';

  // A level picked in the editor arrives as ?level=draft (the saved draft) or a
  // base64 level in the link. Without one — or without the pieces a shift needs —
  // this is Wizzby as always.
  const fromLink = levelFromQuery(location.search);
  const customMap = fromLink && validateLevel(fromLink).ok ? fromLink : null;
  const wz = createWizz({ map: customMap || undefined, on: onEvent });
  const {
    nearestLane, lanePoint, shiftLevel, acceptOffer, nearestRestaurant, destinationOf, closestAccepted, searchRoute, routePath,
    W, H, TILE, activeMapKey, activeMap, geo, BULB_R, roadTiles, tarmacTiles, waterTiles, parkTiles, minorTiles, isRoad,
    START, clamp, lerp, dist, money, meters, fmt, hash2, kindAt, HOUSES, REST, car, input, G, ST, bag, traffic, stuckLog,
    crossings, SIG, junctions, armState, armGap, armOff, orderLeft, DIRS, canTurnRound,
  } = wz;

  function onEvent(ev, d) {
    if (ev === 'toast') toast(d.msg, d.cls);
    else if (ev === 'shift-over') onShiftOver(d);
  }

  // ---------- constants ----------
  const SAVE_KEY = 'dash-save-v1';
  const CAM_KEY = 'wizz-camera-v1';
  // ---------- touch screens ----------
  // `pointer: coarse` only describes the main pointer, so a Surface with its keyboard
  // attached would hide the on-screen controls. Any touch screen, or the first finger
  // or pen on the glass, sets <html class="has-touch"> instead, and a long press on a
  // button or the canvas no longer opens the browser's menu.
  (() => {
    const root = document.documentElement;
    let finger = false;
    if (window.matchMedia && matchMedia('(any-pointer: coarse)').matches) root.classList.add('has-touch');
    addEventListener('pointerdown', (e) => { finger = e.pointerType !== 'mouse'; if (finger) root.classList.add('has-touch'); }, true);
    addEventListener('contextmenu', (e) => { if (finger && e.target.closest && e.target.closest('button, canvas')) e.preventDefault(); }, true);
  })();


  // ---------- palette ----------
  // The street surface under the 3D town is painted rather than modelled: the road
  // network is generated, so it is drawn from its own shape into one baked picture.
  const PAL = {
    asphalt: ['#575b60', '#53575c', '#5b5f64', '#565a5f'],
    line: 'rgba(244,240,224,0.80)',
    centre: 'rgba(236,196,74,0.92)',       // yellow centre dashes, as in her mock-up (2026-10-14)
    edge: 'rgba(244,240,224,0.62)',
    lineWorn: 'rgba(244,240,224,0.42)',
    kerb: '#b6ae9c',
    kerbLip: 'rgba(70,62,48,0.35)',
    pave: ['#cfc7b5', '#c9c1af', '#d4ccba', '#c4bcaa'],
    grass: ['#74904f', '#6d8949', '#7b9756', '#678343'],
    hedge: 'rgba(54,78,40,0.42)',
    yard: ['#b6ae9b', '#aea695'],
    // the village green and its ponds
    park: ['#83a862', '#7ca05b', '#8bb069', '#779a56'],
    parkFill: 'rgba(146,183,106,0.55)',
    footpath: '#c8bb96',
    shore: '#9a9f72',
    water: '#5b93c4',
    waterRim: 'rgba(210,232,246,0.45)',
  };
  const SIGN_FONT = '"Sour Gummy", ui-sans-serif, system-ui, sans-serif';
  const UI_FONT = 'Nunito, ui-sans-serif, system-ui, sans-serif';
  const PAVE_BAND = 0.95;          // paving stroke, added to the carriageway width
  const PAVE_HALF = PAVE_BAND / 2; // ...so this far past the kerb on each side

  // ---------- painted art ----------
  // Only the markers are pictures now (see ASSETS.md): her map pins, the takeaway bag in
  // the offer bubble, and the dish in each pin. Each loads under its bare name.
  const ART = [
    'food/egg', 'food/takeaway', 'food/pizza', 'food/burger', 'food/taco', 'food/sushi', 'food/curry', 'food/ramen',
    'markers/pin-orange', 'markers/pin-green', 'markers/bag',
  ];
  const art = {};
  for (const p of ART) { const img = new Image(); img.src = 'assets/' + p + '.png'; art[p.slice(p.indexOf('/') + 1)] = img; }
  const ready = (name) => { const i = art[name]; return i && i.complete && i.naturalWidth > 0; };

  // A sprite centred on (cx, cy), fitted inside a size x size box. Returns
  // false while it is still loading, so the caller can paint its stand-in.
  function icon(name, cx, cy, size) {
    if (!ready(name)) return false;
    const img = art[name], s = size / Math.max(img.width, img.height);
    ctx.drawImage(img, cx - img.width * s / 2, cy - img.height * s / 2, img.width * s, img.height * s);
    return true;
  }


  const $ = (s) => document.querySelector(s);
  function poly(ctx, pts, fill, stroke, lw) {
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
  }


  // ---------- save ----------
  let save = { best: 0, shifts: 0, deliveries: 0 };
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) save = Object.assign(save, JSON.parse(raw));
  } catch (e) { /* fresh start */ }
  const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* ignore */ } };


  // ---------- the lot plan ----------
  // Loose building tiles (only an edited level has them) are grouped into footprints:
  // 2x2 blocks, runs two tiles deep, and single tiles, so view3d.js can stretch one
  // block model over each rather than tile a field of identical huts. Keyed by the
  // footprint's bottom-left tile.
  const key = (x, y) => x + ',' + y;
  const lots = new Map();        // bottom-left tile -> the footprint standing there
  const takenByLot = new Set();  // every tile a multi-tile lot has claimed
  const plainBuilding = (x, y) => kindAt(x, y) === 'B';
  const addLot = (fx, fy, fw, fh) => {
    for (let y = fy; y < fy + fh; y++) for (let x = fx; x < fx + fw; x++) takenByLot.add(key(x, y));
    lots.set(key(fx, fy + fh - 1), { fx, fy, fw, fh });
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!plainBuilding(x, y) || takenByLot.has(key(x, y))) continue;
    const free = (ax, ay) => plainBuilding(ax, ay) && !takenByLot.has(key(ax, ay));
    // Take the big piece only some of the time, so a dense map is not all one size.
    const appetite = hash2(x + 53, y + 91);
    if (appetite < 0.42 && free(x + 1, y) && free(x, y + 1) && free(x + 1, y + 1)) addLot(x, y, 2, 2);
    else if (appetite < 0.68 && free(x, y + 1)) addLot(x, y, 1, 2);
    else addLot(x, y, 1, 1);
  }
  // Trees and bushes on the open ground. The names are the old tree sheet's; view3d.js
  // only reads them to tell a pine or a sapling (kit models) from a round tree (built in code).
  const TREES_ROUND = ['round-a', 'round-b', 'round-c', 'round-d', 'round-e'];
  const TREES_PINE = 'abcdefgh'.split('').map((c) => 'pine-' + c);
  const TREES_YOUNG = ['young-a', 'young-b', 'young-c', 'young-d'];
  const BUSH_ART = [...'abcdefgh'.split('').map((c) => 'bush-' + c), 'shrubs'];
  // broadleaf most of the time, the odd pine, oak or sapling: weighted by listing a name twice
  const TREE_ART = [...TREES_ROUND, ...TREES_ROUND, 'oak', ...TREES_PINE, ...TREES_YOUNG];
  const props = new Map();
  // On an authored level, only the bushes and trees the editor placed grow —
  // the fixed town's hash would scatter its own over every empty tile.
  const placedProps = new Map(((geo && geo.props) || []).map((p) => [key(p.x, p.y), p]));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = kindAt(x, y);
    if (k === 'T') { props.set(key(x, y), { name: TREE_ART[Math.floor(hash2(x * 3, y * 5) * TREE_ART.length)], kind: 'tree' }); continue; }
    const placed = placedProps.get(key(x, y));
    if (placed) {
      const list = placed.kind === 'bush' ? BUSH_ART : TREE_ART;
      props.set(key(x, y), { name: list[Math.floor(hash2(x + 5, y * 3) * list.length)], kind: placed.kind });
      continue;
    }
    if (k !== '.') continue;
    if (geo && geo.authored) continue;
    const h = hash2(x + 61, y + 7) * (geo ? 2.2 : 1);   // sparse: outskirts.js fills the blocks too
    if (h < 0.22) props.set(key(x, y), { name: BUSH_ART[Math.floor(hash2(x + 5, y) * BUSH_ART.length)], kind: 'bush' });
    else if (h < 0.48) props.set(key(x, y), { name: TREE_ART[Math.floor(hash2(x, y * 7) * TREE_ART.length)], kind: 'tree' });
  }


  const cam = { x: START.x, y: START.y };
  let toastSeq = 0;

  // ---------- input ----------
  const KEYMAP = {
    ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake',
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  };
  function setKey(e, down) {
    const k = KEYMAP[e.code];
    if (!k) return;
    e.preventDefault();
    input[k] = down;
  }
  window.addEventListener('keydown', (e) => {
    if (!e.repeat && (e.code === 'KeyE' || e.code === 'KeyQ')) { e.preventDefault(); shiftLevel(e.code === 'KeyE' ? 1 : -1); return; }
    setKey(e, true);
  });
  window.addEventListener('keyup', (e) => setKey(e, false));
  // on-screen pad for fingers
  for (const b of document.querySelectorAll('#touch button[data-shift]')) {
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); shiftLevel(Number(b.dataset.shift)); });
  }
  // Each finger holds whichever pad it is over, so a thumb can roll from left to right (or
  // off the brake onto the gas) without lifting; a second finger on another pad works too.
  // Lifting, the browser cancelling the touch, or the page losing focus lets go.
  {
    const held = new Map();   // pointerId -> the key that finger holds
    const padAt = (x, y) => { const el = document.elementFromPoint(x, y); const b = el && el.closest && el.closest('#touch button[data-k]'); return b ? b.dataset.k : null; };
    let was = new Set();      // what the pad held last time, so a key on the keyboard is left alone
    const sync = () => {
      const now = new Set([...held.values()].filter(Boolean));
      for (const k of was) if (!now.has(k)) input[k] = false;
      for (const k of now) input[k] = true;
      was = now;
      for (const b of document.querySelectorAll('#touch button[data-k]')) b.classList.toggle('is-held', now.has(b.dataset.k));
    };
    for (const b of document.querySelectorAll('#touch button[data-k]')) {
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        try { b.releasePointerCapture(e.pointerId); } catch (err) { /* not captured */ }
        held.set(e.pointerId, b.dataset.k); sync();
      });
    }
    addEventListener('pointermove', (e) => {
      if (!held.has(e.pointerId)) return;
      const k = padAt(e.clientX, e.clientY);
      if (k !== held.get(e.pointerId)) { held.set(e.pointerId, k); sync(); }
    });
    const lift = (e) => { if (held.delete(e.pointerId)) sync(); };
    addEventListener('pointerup', lift);
    addEventListener('pointercancel', lift);
    const all = () => { if (held.size) { held.clear(); sync(); } };
    addEventListener('blur', all);
    document.addEventListener('visibilitychange', all);
  }


  // The ground alone, for the 3D town to lay flat under its models: tarmac, kerbs and
  // lines, the green and the ponds, the courts' floors, and a stop line per signal.
  function bakeGround(ppt) {
    const px = ppt || 64;
    const off = document.createElement('canvas');
    off.width = W * px; off.height = H * px;
    const live = ctx;
    ctx = off.getContext('2d');
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.setTransform(px, 0, 0, px, 0, 0);
    drawGround();
    if (geo) drawFeatureFloors();
    for (const j of junctions) for (const arm of j.arms) {
      ctx.save();
      ctx.translate(arm.x, arm.y);
      ctx.rotate(Math.atan2(arm.uy, arm.ux));
      ctx.fillStyle = 'rgba(244,240,224,0.75)';
      ctx.fillRect(-0.05, -arm.w * 0.26, 0.11, arm.w * 0.52);
      ctx.restore();
    }
    ctx = live;
    return off;
  }

  expose('__wizz', {
    car, bag, traffic, restaurants: REST, nearestRestaurant,
    houses: HOUSES, lots, props, minorTiles, stuckLog, crossings,
    map: activeMapKey, geo, roadTiles, waterTiles, parkTiles, tarmacTiles, kindAt, START,
    roundabouts: activeMap.roundabouts, lights: activeMap.lights,
    searchRoute, lanePoint, nearestLane,
    junctions: () => junctions, armState, armGap, armOff, SIG, stats: ST,
    canTurnRound: (x, y) => canTurnRound(x, y),
    dirs: () => DIRS,

    artNames: Object.keys(art),
    artLoaded: () => Object.keys(art).filter((n) => ready(n)),
    artMissing: () => Object.keys(art).filter((n) => !ready(n)),
    sim: wz, G, input,
    world3d: () => world3d,
  });

  // ---------- toasts ----------
  function toast(msg, cls) {
    const d = document.createElement('div');
    d.className = 'toast ' + (cls || '');
    d.textContent = msg;
    const id = ++toastSeq;
    d.dataset.id = id;
    $('#toasts').appendChild(d);
    setTimeout(() => { const el = document.querySelector('.toast[data-id="' + id + '"]'); if (el) { el.style.transition = 'opacity .4s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 400); } }, 3000);
  }

  // ---------- the overlay canvas ----------
  // The WebGL canvas goes under this one, which carries only the pins, bubbles and
  // labels, painted at the points the 3D camera says they are.
  const canvas = $('#game-canvas');
  let ctx = canvas.getContext('2d');   // swapped out by bakeGround() to paint the street surface
  const mm = $('#minimap');
  const mmCtx = mm.getContext('2d');
  const mmBase = document.createElement('canvas');
  mmBase.width = mm.width; mmBase.height = mm.height;
  const mW = mm.width / W, mH = mm.height / H;
  {
    const b = mmBase.getContext('2d');
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const k = kindAt(x, y);
      b.fillStyle = k === '#' ? '#5a5e63' : k === 's' ? '#cdc6b5' : k === 'B' ? '#8e8776'
        : k === 'W' ? '#5b93c4' : k === 'T' ? '#5f8a4c' : k === 'P' || k === 'I' ? '#8bb069' : '#7ba35c';
      b.fillRect(x * mW, y * mH, mW + 0.5, mH + 0.5);
    }
  }
  // The backing store follows the device pixel ratio, so the pins are sharp on a retina panel.
  const view = { w: 0, h: 0, dpr: 1 };
  function fitCanvas() {
    const r = canvas.parentElement.getBoundingClientRect();
    view.w = Math.max(240, Math.floor(r.width));
    view.h = Math.max(240, Math.floor(r.height));
    view.dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(view.w * view.dpr), h = Math.round(view.h * view.dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  }
  window.addEventListener('resize', fitCanvas);
  fitCanvas();

  // ---------- the town in 3D ----------
  // The town is models (view3d.js), the only view since 2026-12-03. Until they are in, the
  // shift waits and the canvas says so; if WebGL will not start, a toast says that instead.
  let world3d = null;
  let townSettled = false;   // the models are in, or never will be: the shift may run
  {
    let camera = 'high';
    try { camera = localStorage.getItem(CAM_KEY) || 'high'; } catch (e) { /* default */ }
    import('./view3d.js')
      .then((m) => m.createWorld3d({ sim: wz, host: canvas.parentElement, before: canvas, lots, props, kerbInfo, bakeGround, routeLine, camera }))
      .then((w) => { world3d = w; document.documentElement.classList.add('is-3d-ready'); nameCamera(); })
      .catch((e) => { console.error(e); toast('The 3D town would not load (is WebGL switched off?).', 'bad'); })
      .finally(() => { townSettled = true; });
  }
  function nameCamera() {
    const b = $('#btn-camera');
    if (b && world3d) b.textContent = world3d.camera === 'chase' ? 'Behind' : 'Above';
  }
  function nextCamera() {
    if (!world3d) return;
    const mode = world3d.nextCamera();
    try { localStorage.setItem(CAM_KEY, mode); } catch (e) { /* ignore */ }
    nameCamera();
  }
  // Paint one marker: (wx, wy) is where the painter thinks it is drawing, in tiles, and
  // that point is pinned to wherever the 3D camera puts (x, height, y).
  function at3d(x, height, y, wx, wy, paint) {
    const p = world3d.project(x, height, y);
    if (!p.ok) return;
    const s = clamp(p.px, TILE * 0.8, TILE * 1.5) * view.dpr;
    ctx.setTransform(s, 0, 0, s, p.x * view.dpr - wx * s, p.y * view.dpr - wy * s);
    paint();
  }
  function draw(dt) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!world3d) {
      if (!townSettled) {
        ctx.fillStyle = 'rgba(74,53,36,0.7)';
        ctx.font = '600 ' + Math.round(16 * view.dpr) + 'px ' + UI_FONT;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('Building the town…', canvas.width / 2, canvas.height / 2);
      }
      drawMinimap();
      return;
    }
    world3d.render(dt, cam, performance.now());
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    for (const r of REST) {
      const base = pinBase(r);
      at3d(r.x + 0.5, world3d.roofAt(r.x, r.y) + 0.1, r.y + 0.5, base.x, base.y, () => {
        drawSign(r);
        if (r.offers.length) drawBubble(r);
      });
    }
    for (const b of bag) {
      const d = destinationOf(b);
      at3d(d.x, 0, d.y, d.x, d.y, () => drawTarget(b));
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    drawMinimap();
  }

  // The line to the next drop, laid along the correct side of the road so it
  // reads as a route a car could actually take rather than a straight hint.
  // view3d.js lays it as a ribbon over the tarmac.
  function routeLine() {
    const routeTarget = closestAccepted();
    const route = routeTarget && routePath(routeTarget);
    if (!route) return null;
    // Each step already knows the heading it is driven in, so the lane side
    // comes straight off that instead of being guessed from the neighbours.
    const pts = [[car.x, car.y]];
    for (const p of route) {
      const [dx, dy] = DIRS[p.d];
      const g = isRoad(p.x, p.y) ? lanePoint(p.x, p.y, dx, dy) : { x: p.x + 0.5, y: p.y + 0.5 };
      pts.push([g.x, g.y]);
    }
    // Drop the points a straight run passes through, so a turn is one corner between
    // two long legs rather than a staircase of tile steps.
    const line = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) {
      const a = line[line.length - 1], b = pts[i], c = pts[i + 1];
      const t1 = Math.atan2(b[1] - a[1], b[0] - a[0]), t2 = Math.atan2(c[1] - b[1], c[0] - b[0]);
      if (Math.abs(Math.atan2(Math.sin(t2 - t1), Math.cos(t2 - t1))) > 0.12) line.push(b);
    }
    if (pts.length > 1) line.push(pts[pts.length - 1]);
    return line;
  }

  // ---------- the street surface ----------
  // One lawn, with soft patches wider than a tile so the grid never shows, and no
  // painted hedges (a flat hedge reads as a stripe under models).
  function lawn(x, y, n, pal = PAL.grass) {
    ctx.fillStyle = pal[1];
    ctx.fillRect(x, y, 1, 1);
    const m = hash2(y + 3, x + 11);
    ctx.fillStyle = pal[n < 0.5 ? 2 : 3];
    ctx.globalAlpha = 0.22;
    ctx.beginPath(); ctx.ellipse(x + n, y + m, 0.8, 0.6, n * 3, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
  // Tile by tile, the tarmac under the strokes and the grass round it; the paving, kerbs
  // and lines follow the lanes as curves (drawGeoStreets), so nothing is squared off.
  function drawGround() {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const k = kindAt(x, y), n = hash2(x, y);
      if (k === '#') { ctx.fillStyle = PAL.asphalt[Math.floor(n * 4)]; ctx.fillRect(x, y, 1, 1); }
      else if (k === 'W' || k === 'P' || k === 'I') lawn(x, y, n, PAL.park);   // the pond and green are shapes, below
      else if (k === 'B') { ctx.fillStyle = PAL.yard[n < 0.5 ? 0 : 1]; ctx.fillRect(x, y, 1, 1); }
      else lawn(x, y, n);
    }
    if (geo) drawGeoStreets();
  }

  // ---------- streets drawn as curves ----------
  // Stroked in bands, widest first: pavement, kerb, tarmac, paint. Round caps and joins
  // are what turn a list of points into a lane that bends, and they close every
  // junction for free where two strokes cross.
  function tracePath(line) {
    ctx.beginPath();
    ctx.moveTo(line[0][0], line[0][1]);
    for (let i = 1; i < line.length; i++) ctx.lineTo(line[i][0], line[i][1]);
  }
  function tracePathOffset(line, off) {
    // A second copy of the centre line, laid `off` tiles to one side, so a wide
    // main road gets a pair of them and a street still gets one.
    ctx.beginPath();
    for (let i = 0; i < line.length; i++) {
      const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)];
      const tx = b[0] - a[0], ty = b[1] - a[1];
      const m = Math.hypot(tx, ty) || 1;
      const x = line[i][0] - (ty / m) * off, y = line[i][1] + (tx / m) * off;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
  }
  function traceRing(ring) {
    ctx.beginPath();
    ctx.moveTo(ring[0][0], ring[0][1]);
    for (let i = 1; i < ring.length; i++) ctx.lineTo(ring[i][0], ring[i][1]);
    ctx.closePath();
  }
  function strokeRoads(width, style, extra) {
    ctx.strokeStyle = style; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const r of geo.curves) {
      ctx.lineWidth = r.w + width;
      tracePath(r.line);
      if (extra) extra(r);
      ctx.stroke();
    }
  }

  function drawGeoStreets() {
    ctx.save();

    // the green, then the ponds that sit in it
    if (geo.parkRing && geo.parkRing.length) {
      ctx.fillStyle = PAL.parkFill;
      traceRing(geo.parkRing); ctx.fill();
    }
    for (const p of geo.pathLines) {
      ctx.strokeStyle = PAL.footpath; ctx.lineWidth = p.w; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      tracePath(p.line); ctx.stroke();
    }
    for (const ring of geo.waterRings) {
      traceRing(ring);
      ctx.fillStyle = PAL.shore; ctx.fill();
      ctx.save(); ctx.clip();
      traceRing(ring);
      ctx.translate(0, 0.16); ctx.fillStyle = PAL.water; ctx.fill();
      ctx.restore();
      // a rim of light on the far shore, so the pond reads as water not paint
      traceRing(ring);
      ctx.strokeStyle = PAL.waterRim; ctx.lineWidth = 0.1; ctx.stroke();
    }

    // Each roundabout is laid in the same passes as the lanes, band for band.
    // Painted as a stack of discs on top of the finished streets, its pavement
    // and kerb rings cut across every road that met it, so the approaches ended
    // at a kerb instead of running onto the circle.
    const ringDiscs = (r, fill) => {
      ctx.fillStyle = fill;
      for (const [cx, cy] of activeMap.roundabouts) { ctx.beginPath(); ctx.arc(cx + 0.5, cy + 0.5, r, 0, Math.PI * 2); ctx.fill(); }
    };
    // and a cul-de-sac's turning circle the same way, a size smaller
    const bulbDiscs = (r, fill) => {
      ctx.fillStyle = fill;
      for (const [bx, by] of geo.bulbs || []) { ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill(); }
    };
    strokeRoads(PAVE_BAND, PAL.pave[0]); ringDiscs(2.68, PAL.pave[0]); bulbDiscs(BULB_R + 0.48, PAL.pave[0]);
    strokeRoads(0.26, PAL.kerb); ringDiscs(2.30, PAL.kerb); bulbDiscs(BULB_R + 0.1, PAL.kerb);
    strokeRoads(0.10, PAL.kerbLip); ringDiscs(2.25, PAL.kerbLip); bulbDiscs(BULB_R + 0.05, PAL.kerbLip);
    strokeRoads(0, PAL.asphalt[1]); ringDiscs(2.20, PAL.asphalt[1]); bulbDiscs(BULB_R, PAL.asphalt[1]);

    // Car parks go on after the strokes, not before: the verge band is wider
    // than the lane it edges, and laid second it mowed a green stripe straight
    // across the hub.
    for (const [px, py, pw, ph] of geo.carparks) {
      ctx.fillStyle = PAL.kerb;
      ctx.beginPath(); ctx.roundRect(px - 0.14, py - 0.14, pw + 0.28, ph + 0.28, 0.5); ctx.fill();
      ctx.fillStyle = PAL.asphalt[1];
      ctx.beginPath(); ctx.roundRect(px, py, pw, ph, 0.4); ctx.fill();
      ctx.strokeStyle = PAL.lineWorn; ctx.lineWidth = 0.06;
      for (let i = 1; i * 1.1 < ph - 0.4; i++) {
        ctx.beginPath();
        ctx.moveTo(px + 0.25, py + 0.4 + i * 1.1); ctx.lineTo(px + pw * 0.45, py + 0.4 + i * 1.1);
        ctx.moveTo(px + pw * 0.55, py + 0.4 + i * 1.1); ctx.lineTo(px + pw - 0.25, py + 0.4 + i * 1.1);
        ctx.stroke();
      }
    }

    // a white edge line just inside each kerb: the line, then the tarmac over all but its edges
    for (const r of geo.curves) if (r.w >= 1.9) { ctx.strokeStyle = PAL.edge; ctx.lineWidth = r.w - 0.22; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; tracePath(r.line); ctx.stroke(); }
    for (const r of geo.curves) if (r.w >= 1.9) { ctx.strokeStyle = PAL.asphalt[1]; ctx.lineWidth = r.w - 0.34; tracePath(r.line); ctx.stroke(); }
    ringDiscs(2.20, PAL.asphalt[1]); bulbDiscs(BULB_R, PAL.asphalt[1]);

    // yellow centre dashes where the lane is wide enough for them
    ctx.save();
    ctx.lineCap = 'butt';
    ctx.setLineDash([0.5, 0.58]);
    ctx.strokeStyle = PAL.centre; ctx.lineWidth = 0.07;
    for (const r of geo.curves) {
      if (r.w < 1.9) continue;
      if (r.w >= 2.6) {
        // a wide main road: two centre lines, so the width reads at a glance
        tracePathOffset(r.line, 0.09); ctx.stroke();
        tracePathOffset(r.line, -0.09); ctx.stroke();
      } else {
        tracePath(r.line); ctx.stroke();
      }
    }
    ctx.restore();

    // the roundabout: fresh tarmac over the centre lines that ran into it, the
    // lane line round it, then the planted middle (its tree is a model)
    for (const [cx, cy] of activeMap.roundabouts) {
      const mx = cx + 0.5, my = cy + 0.5;
      const disc = (r, fill) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(mx, my, r, 0, Math.PI * 2); ctx.fill(); };
      disc(2.20, PAL.asphalt[1]);
      ctx.strokeStyle = PAL.line; ctx.lineWidth = 0.08; ctx.setLineDash([0.32, 0.28]);
      ctx.beginPath(); ctx.arc(mx, my, 1.36, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      disc(0.78, PAL.kerb);
      disc(0.66, PAL.parkFill);
      disc(0.38, PAL.hedge);
    }
    ctx.restore();
  }

  // The grounds' floors: her painted grounds had swings, crops, a net and a memorial drawn
  // on, so here they are flat paint and view3d.js stands those things on them as models.
  function drawFeatureFloors() {
    for (const f of geo.features || []) {
      const kind = f.art.replace(/^ground\//, '');
      ctx.save();
      ctx.beginPath(); ctx.roundRect(f.x, f.y, f.w, f.h, 0.18);
      if (kind === 'allotment') {
        ctx.fillStyle = '#6e4a2e'; ctx.fill(); ctx.clip();
        // furrows run up and down, one per row of crops
        const rows = Math.max(3, Math.round(f.w / 0.62));
        ctx.fillStyle = '#5a3a22';
        for (let i = 0; i < rows; i++) ctx.fillRect(f.x + (i + 0.5) * f.w / rows - 0.07, f.y + 0.2, 0.14, f.h - 0.4);
      } else if (kind === 'playground') {
        ctx.fillStyle = '#c8a878'; ctx.fill();
        ctx.lineWidth = 0.1; ctx.strokeStyle = '#8f7a5a'; ctx.stroke();
      } else if (kind === 'tennis') {
        ctx.fillStyle = '#4f86b0'; ctx.fill();
        const m = Math.min(f.w, f.h) * 0.12, x0 = f.x + m * 1.4, y0 = f.y + m, w = f.w - m * 2.8, h = f.h - m * 2;
        ctx.fillStyle = '#3d6f99'; ctx.fillRect(x0, y0, w, h);
        ctx.strokeStyle = '#f4f2ea'; ctx.lineWidth = 0.06;
        ctx.strokeRect(x0, y0, w, h);
        ctx.beginPath();
        ctx.moveTo(x0, y0 + h * 0.12); ctx.lineTo(x0 + w, y0 + h * 0.12);
        ctx.moveTo(x0, y0 + h * 0.88); ctx.lineTo(x0 + w, y0 + h * 0.88);
        ctx.moveTo(x0 + w * 0.25, y0 + h * 0.12); ctx.lineTo(x0 + w * 0.25, y0 + h * 0.88);
        ctx.moveTo(x0 + w * 0.75, y0 + h * 0.12); ctx.lineTo(x0 + w * 0.75, y0 + h * 0.88);
        ctx.moveTo(x0 + w * 0.25, y0 + h / 2); ctx.lineTo(x0 + w * 0.75, y0 + h / 2);
        ctx.stroke();
      } else {
        // the green: grass, with a paved square for the memorial
        ctx.fillStyle = '#b9b2a2';
        ctx.fillRect(f.x + f.w / 2 - 0.42, f.y + f.h / 2 - 0.42, 0.84, 0.84);
      }
      ctx.restore();
    }
  }

  // How a kerbside building meets its street: how far back off the footway the plot
  // starts (ox, oy), and how far its street leans off the nearest cardinal (a). view3d.js
  // stands each house and restaurant there.
  const kerbCache = new Map();
  function kerbInfo(x, y) {
    const ck = x + ',' + y;
    if (kerbCache.has(ck)) return kerbCache.get(ck);
    let info = { ox: 0, oy: 0, a: 0 };
    const s = geo && nearestLane(x + 0.5, y + 0.5);
    if (s) {
      const vx = x + 0.5 - s.x, vy = y + 0.5 - s.y;
      const d = Math.hypot(vx, vy) || 1;
      // the paving reaches this far past the centreline; anything nearer than
      // that is footway, and the building has to start behind it
      const setback = clamp((s.w / 2 + PAVE_HALF) - (d - 0.5), 0, 0.55);
      let a = Math.atan2(s.ty, s.tx) % (Math.PI / 2);
      if (a > Math.PI / 4) a -= Math.PI / 2;
      if (a < -Math.PI / 4) a += Math.PI / 2;
      info = { ox: (vx / d) * setback, oy: (vy / d) * setback, a };
    }
    kerbCache.set(ck, info);
    return info;
  }

  // ---------- markers ----------
  // Every pin stands on its own roof in 3D, so a pair of restaurants needs no stagger.
  const pinBase = (r) => ({ x: r.x + 0.5, y: r.y + 0.12 });
  function pinAt(r) {
    const p = pinBase(r);
    p.y += Math.sin(performance.now() / 420 + r.x) * 0.03;
    return p;
  }
  // Her orange map pin over every restaurant (2026-10-14, after her mock-up): the dish in the
  // pin's hole, and the name in white over the top of it.
  function drawSign(r) {
    if (!ready('pin-orange')) return;
    const p = pinAt(r), img = art['pin-orange'], pw = 0.6, ph = pw * img.height / img.width;
    const hy = p.y - ph * 0.64;
    ctx.fillStyle = 'rgba(38,30,20,0.25)';
    ctx.beginPath(); ctx.ellipse(p.x + 0.03, p.y + 0.02, 0.15, 0.06, 0, 0, Math.PI * 2); ctx.fill();
    ctx.drawImage(img, p.x - pw / 2, p.y - ph, pw, ph);
    ctx.fillStyle = '#fdf8ec';
    ctx.beginPath(); ctx.arc(p.x, hy, pw * 0.31, 0, Math.PI * 2); ctx.fill();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (!icon(r.food, p.x, hy, pw * 0.5)) { ctx.font = (pw * 0.4).toFixed(3) + 'px ' + SIGN_FONT; ctx.fillText(r.icon, p.x, hy + 0.01); }
    ctx.font = '700 0.24px ' + SIGN_FONT;
    ctx.lineJoin = 'round'; ctx.lineWidth = 0.07; ctx.strokeStyle = 'rgba(30,24,16,0.85)';
    ctx.strokeText(r.name, p.x, p.y - ph - 0.16);
    ctx.fillStyle = '#fffaf0';
    ctx.fillText(r.name, p.x, p.y - ph - 0.16);
  }
  // A takeaway bag in a speech bubble over any restaurant with work on the board.
  function drawBubble(r) {
    const bob = Math.sin(performance.now() / 300 + r.x) * 0.05;
    const pin = pinAt(r);
    const cx = pin.x + 0.52, cy = pin.y - 0.55 + bob;
    const w = 0.5, h = 0.5;
    ctx.fillStyle = 'rgba(38,30,20,0.28)';
    ctx.beginPath(); ctx.roundRect(cx - w / 2 + 0.02, cy - h / 2 + 0.04, w, h, 0.12); ctx.fill();
    ctx.fillStyle = '#fdf8ec';
    ctx.beginPath(); ctx.roundRect(cx - w / 2, cy - h / 2, w, h, 0.12); ctx.fill();
    poly(ctx, [[cx - 0.09, cy + h / 2 - 0.01], [cx + 0.07, cy + h / 2 - 0.01], [cx - 0.02, cy + h / 2 + 0.15]], '#fdf8ec');
    // the bag: her painted one, or folded top, body and handle until it loads
    if (!icon('bag', cx, cy - 0.01, 0.42)) {
      ctx.fillStyle = '#c2884b';
      ctx.beginPath(); ctx.roundRect(cx - 0.15, cy - 0.12, 0.3, 0.3, 0.035); ctx.fill();
      ctx.fillStyle = '#d79f60';
      ctx.beginPath(); ctx.roundRect(cx - 0.15, cy - 0.19, 0.3, 0.1, 0.03); ctx.fill();
      ctx.strokeStyle = '#a06f3a'; ctx.lineWidth = 0.028;
      ctx.beginPath(); ctx.arc(cx, cy - 0.19, 0.075, Math.PI, 0); ctx.stroke();
      ctx.fillStyle = 'rgba(120,80,40,0.35)';
      ctx.fillRect(cx - 0.15, cy - 0.09, 0.3, 0.018);
    }
    // count badge
    ctx.fillStyle = '#c9772f';
    ctx.beginPath(); ctx.arc(cx + 0.24, cy - 0.23, 0.14, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fdf8ec'; ctx.lineWidth = 0.035; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = '700 0.19px ' + SIGN_FONT;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(r.offers.length, cx + 0.24, cy - 0.215);
  }
  // A map pin over every destination in the bag: the dish for a pickup still to
  // be made, the house number once the food is actually in the car.
  function drawTarget(b) {
    const destination = destinationOf(b);
    const cx = destination.x, cy = destination.y - 0.1;
    const isT = G.tracked === b.id;
    const bob = Math.sin(performance.now() / 260 + b.id) * 0.045;
    const d = dist(car.x, car.y, cx, destination.y);
    const R = isT ? 0.26 : 0.21;
    const top = cy - 0.66 + bob;
    const body = isT ? '#e3922f' : b.pickedUp ? '#4b8f5f' : 'rgba(150,120,86,0.85)';

    ctx.fillStyle = 'rgba(38,30,20,0.22)';
    ctx.beginPath(); ctx.ellipse(cx + 0.03, cy + 0.02, R * 0.7, R * 0.3, 0, 0, Math.PI * 2); ctx.fill();
    // the drop you are following: a red crosshair turning on the spot, as in her mock-up
    if (isT && b.pickedUp) {
      const spin = performance.now() / 900;
      ctx.save();
      ctx.strokeStyle = 'rgba(230,46,40,0.95)'; ctx.lineWidth = 0.06;
      ctx.shadowColor = 'rgba(255,60,40,0.8)'; ctx.shadowBlur = 0.32 * TILE * view.dpr;
      ctx.beginPath(); ctx.arc(cx, destination.y, 0.34, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, destination.y, 0.12, 0, Math.PI * 2); ctx.stroke();
      for (let k = 0; k < 4; k++) {
        const a = spin + k * Math.PI / 2;
        ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * 0.22, destination.y + Math.sin(a) * 0.22); ctx.lineTo(cx + Math.cos(a) * 0.48, destination.y + Math.sin(a) * 0.48); ctx.stroke();
      }
      ctx.restore();
    }
    // Her painted pin: orange for the one being tracked, green once the food is
    // aboard, and a faded orange for a pickup still waiting. The sprite's point
    // is its bottom edge and its hole sits 36% of the way down.
    const pin = b.pickedUp && !isT ? 'pin-green' : 'pin-orange';
    if (ready(pin)) {
      const img = art[pin], pw = R * 2.6, ph = pw * img.height / img.width;
      const tip = cy + bob * 0.5, hy = tip - ph * 0.64;
      ctx.globalAlpha = isT || b.pickedUp ? 1 : 0.8;
      ctx.drawImage(img, cx - pw / 2, tip - ph, pw, ph);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#fdf8ec';
      ctx.beginPath(); ctx.arc(cx, hy, pw * 0.31, 0, Math.PI * 2); ctx.fill();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      if (b.pickedUp) {
        ctx.fillStyle = '#4a3524'; ctx.font = '700 ' + (pw * 0.34).toFixed(3) + 'px ' + SIGN_FONT;
        ctx.fillText(b.hm.id, cx, hy + pw * 0.02);
      } else if (!icon(b.r.food, cx, hy, pw * 0.5)) {
        ctx.font = (pw * 0.4).toFixed(3) + 'px ' + SIGN_FONT;
        ctx.fillText(b.r.icon, cx, hy + pw * 0.02);
      }
    } else {
      // until the pin loads, a teardrop: a disc with a spike run down to the ground point
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.arc(cx, top, R, Math.PI * 0.82, Math.PI * 0.18);
      ctx.lineTo(cx, cy);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = isT ? 0.045 : 0.03; ctx.stroke();
      ctx.fillStyle = '#fdf8ec';
      ctx.beginPath(); ctx.arc(cx, top, R * 0.62, 0, Math.PI * 2); ctx.fill();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      if (b.pickedUp) {
        ctx.fillStyle = '#4a3524'; ctx.font = '700 ' + (R * 0.78).toFixed(3) + 'px ' + SIGN_FONT;
        ctx.fillText(b.hm.id, cx, top + R * 0.04);
      } else {
        ctx.font = (R * 0.92).toFixed(3) + 'px ' + SIGN_FONT;
        ctx.fillText(b.r.icon, cx, top + R * 0.04);
      }
    }
    if (!isT) return;
    ctx.font = '600 0.28px ' + UI_FONT;
    const lab = (b.pickedUp ? 'House #' + b.hm.id : b.r.name) + ' · ' + meters(d) + (b.pickedUp ? ' · ' + fmt(Math.max(0, orderLeft(b))) : '');
    const w = ctx.measureText(lab).width + 0.22;
    ctx.fillStyle = 'rgba(48,38,26,0.86)';
    ctx.beginPath(); ctx.roundRect(cx - w / 2, top - R - 0.36, w, 0.32, 0.09); ctx.fill();
    ctx.fillStyle = '#fdf8ec';
    ctx.fillText(lab, cx, top - R - 0.19);
  }

  function drawMinimap() {
    mmCtx.clearRect(0, 0, mm.width, mm.height);
    mmCtx.drawImage(mmBase, 0, 0);
    for (const r of REST) { mmCtx.fillStyle = r.roof; mmCtx.fillRect(r.x * mW - 1, r.y * mH - 1, 3, 3); }
    for (const r of REST) if (r.offers.length) {
      mmCtx.fillStyle = '#c9772f';
      mmCtx.beginPath(); mmCtx.arc(r.x * mW, r.y * mH, 2.3, 0, Math.PI * 2); mmCtx.fill();
    }
    for (const b of bag) {
      const active = G.tracked === b.id;
      const rx = b.r.x * mW, ry = b.r.y * mH;
      const hx = b.hm.x * mW, hy = b.hm.y * mH;
      mmCtx.strokeStyle = active ? '#f6d56b' : '#ffffff';
      mmCtx.lineWidth = active ? 2 : 1;
      mmCtx.strokeRect(rx - 2.5, ry - 2.5, 5, 5);
      mmCtx.fillStyle = active ? '#f6d56b' : '#66cc66';
      mmCtx.fillRect(hx - 1.5, hy - 1.5, 3, 3);
    }
    mmCtx.fillStyle = '#ffffff';
    mmCtx.beginPath(); mmCtx.arc(car.x * mW, car.y * mH, 2, 0, Math.PI * 2); mmCtx.fill();
    mmCtx.strokeStyle = '#c9772f'; mmCtx.lineWidth = 1;
    mmCtx.strokeRect(0.5, 0.5, mm.width - 1, mm.height - 1);
  }

  // ---------- DOM ----------
  const nearbyEl = $('#nearby'), nearbySub = $('#nearby-sub'), nearbyHint = $('#nearby-hint');
  const bagEl = $('#bag'), bagSub = $('#bag-sub'), enroutePanel = $('#enroute-panel');
  const flagNear = $('#flag-near'), flagNext = $('#flag-next');
  function render() {
    $('#sum-cash').textContent = money(G.money);
    $('#sum-earned').textContent = money(G.earned);
    $('#sum-time').textContent = fmt(Math.max(0, G.shiftLeft));
    $('#bestline').textContent = save.best ? 'best shift ' + money(save.best) : '';

    const near = [];
    for (const r of REST) for (const o of r.offers) near.push(o);
    near.sort((a, b) => {
      const pickupA = dist(car.x, car.y, a.r.x + 0.5, a.r.y + 0.5);
      const pickupB = dist(car.x, car.y, b.r.x + 0.5, b.r.y + 0.5);
      return pickupA - pickupB || a.id - b.id;
    });
    if (near.length) {
      nearbySub.textContent = near.length + ' available';
      nearbyHint.textContent = '';
      nearbyEl.innerHTML = '';
      for (const o of near) {
        const row = document.createElement('div');
        row.className = 'order';
        const restaurantDistance = dist(car.x, car.y, o.r.x + 0.5, o.r.y + 0.5);
        const houseDistance = dist(o.r.x + 0.5, o.r.y + 0.5, o.hm.x + 0.5, o.hm.y + 0.5);
        row.innerHTML = '<div><div class="who">House #' + o.hm.id + ' <small>\u00b7 ' + o.r.name + '</small></div>' +
          '<div class="dist">restaurant ' + meters(restaurantDistance) + ' \u00b7 house ' + meters(houseDistance) + ' \u00b7 +' + money(o.tip) + ' if fast</div></div>' +
          '<div class="pay">' + money(o.base) + '</div>' +
          '<div class="acts"><span class="dist">order ' + fmt(Math.max(0, (o.expiry - G.ms) / 1000)) + '</span><span class="spacer"></span><button class="act primary" data-accept="' + o.id + '">Accept</button></div>';
        nearbyEl.appendChild(row);
      }
    } else {
      nearbySub.textContent = '';
      nearbyHint.textContent = 'No open orders right now. Check back soon.';
      nearbyEl.innerHTML = '<div class="no-orders">No open orders</div>';
    }

    const sbag = bag.slice().sort((a, b) => orderLeft(a) - orderLeft(b));
    enroutePanel.hidden = !sbag.length;
    bagSub.textContent = sbag.length ? sbag.length + ' in the bag' : '';
    bagEl.innerHTML = '';
    if (!sbag.length) {
      bagEl.innerHTML = '<div class="no-orders">Bag is empty \u2014 go grab some work.</div>';
    }
    for (const b of sbag) {
      const sec = orderLeft(b);
      const row = document.createElement('div');
      row.className = 'order' + (G.tracked === b.id ? ' is-tracked' : '');
      const destination = destinationOf(b);
      const d = dist(car.x, car.y, destination.x, destination.y);
      const label = b.pickedUp ? 'House #' + b.hm.id : 'Pick up at ' + b.r.name;
      const status = b.pickedUp ? (sec < 0 ? 'LATE' : fmt(sec)) : 'PICKUP';
      row.innerHTML = '<div><div class="who">' + label + '</div>' +
        '<div class="dist">' + meters(d) + ' away</div></div>' +
        '<div class="timer' + (b.pickedUp ? (sec < 0 ? ' bad' : sec < 10 ? ' warn' : ' good') : ' warn') + '">' + status + '</div>' +
        '<div class="acts"><span class="dist">' + (b.pickedUp ? 'pays ' + money(b.base) + (sec > 0 && sec < 12 ? ' \u00b7 hurry, tip is on the line' : '') : 'drive to restaurant to start the timer') + '</span>' +
        '<span class="spacer"></span><button class="act" data-track="' + b.id + '">' + (G.tracked === b.id ? 'Following' : 'Follow') + '</button></div>';
      bagEl.appendChild(row);
    }

    // top corner flags
    const nr = nearestRestaurant();
    if (nr) { flagNear.hidden = false; flagNear.innerHTML = '<small>At</small> <b>' + nr.name + '</b>' + (nr.offers.length ? ' <small>\u00b7 ' + nr.offers.length + ' offer' + (nr.offers.length > 1 ? 's' : '') + '</small>' : ''); }
    else flagNear.hidden = true;
    const tb = sbag[0];
    if (tb) {
      const destination = destinationOf(tb);
      const d0 = dist(car.x, car.y, destination.x, destination.y);
      flagNext.hidden = false;
      const c = orderLeft(tb);
      flagNext.classList.toggle('is-hot', c < 0 || c < 10);
      flagNext.innerHTML = '<small>next</small> <b>' + (tb.pickedUp ? 'House #' + tb.hm.id : tb.r.name + ' pickup') + '</b> <small>\u00b7 ' + meters(d0) + ' \u00b7 ' + (tb.pickedUp ? (c < 0 ? 'LATE' : fmt(c)) : 'no timer yet') + '</small>';
    } else flagNext.hidden = true;
  }

  function acceptFromElement(element) {
    const id = +element.dataset.accept;
    for (const r of REST) for (const o of r.offers) if (o.id === id) acceptOffer(o);
  }
  document.addEventListener('pointerdown', (e) => {
    const acc = e.target.closest('[data-accept]');
    if (acc) {
      e.preventDefault();
      acceptFromElement(acc);
    }
  });
  document.addEventListener('click', (e) => {
    const acc = e.target.closest('[data-accept]');
    if (acc) {
      acceptFromElement(acc);
      return;
    }
    const trk = e.target.closest('[data-track]');
    if (trk) {
      G.tracked = +trk.dataset.track;
      return;
    }
  });

  // ---------- shift lifecycle ----------
  // the sim has stopped the shift; the page records it and shows the summary
  function onShiftOver(reason) {
    save.best = Math.max(save.best, G.earned);
    save.shifts++; save.deliveries += ST.done;
    persist();
    $('#summary-title').textContent = reason;
    $('#summary-record').hidden = true;
    $('#summary-table').innerHTML =
      '<tr><td>Deliveries</td><td class="t">' + ST.done + '</td></tr>' +
      '<tr><td>Bonus deliveries</td><td class="t">' + ST.bonus + '</td></tr>' +
      '<tr><td>Late deliveries</td><td class="t">' + ST.late + '</td></tr>' +
      (ST.redLights ? '<tr><td>Red lights run</td><td class="t">' + ST.redLights + '</td></tr>' : '') +
      '<tr><td>Offers missed</td><td class="t">' + ST.expired + '</td></tr>' +
      '<tr><td>Fares</td><td class="t">' + money(ST.fare) + '</td></tr>' +
      '<tr><td>Tips</td><td class="t">+' + money(ST.tip) + '</td></tr>' +
      (ST.stack ? '<tr><td>Stacking bonus</td><td class="t">+' + money(ST.stack) + '</td></tr>' : '') +
      '<tr><td>Fines</td><td class="t">\u2013' + money(ST.fine) + '</td></tr>' +
      '<tr><td></td><td class="t"></td></tr>' +
      '<tr><td>Earned this shift</td><td class="t" style="font-weight:700;color:' + (G.earned < 0 ? 'var(--bad)' : 'var(--green)') + '">' + money(G.earned) + '</td></tr>' +
      (ST.bestStreak > 1 ? '<tr><td>Longest bonus streak</td><td class="t">' + ST.bestStreak + '</td></tr>' : '') +
      ('<tr><td>Best shift ever</td><td class="t">' + money(save.best) + '</td></tr>');
    $('#summary').hidden = false;
  }
  function startShift() {
    wz.startShift();
    cam.x = START.x; cam.y = START.y;
    $('#summary').hidden = true;
    $('#toasts').innerHTML = '';
  }
  $('#btn-end').addEventListener('click', () => { if (!G.over) wz.endShift('Shift ended early'); });
  $('#btn-new-shift').addEventListener('click', startShift);
  // Paused, the shift's clock stops, and with it the traffic and every order deadline.
  const setPaused = (on) => wz.setPaused(on);
  const showPause = (on) => { $('#pause').hidden = !on; setPaused(on); };
  $('#btn-help').addEventListener('click', () => { $('#help').hidden = false; setPaused(true); });
  $('#btn-help-close').addEventListener('click', () => { $('#help').hidden = true; setPaused(!$('#pause').hidden); });
  $('#btn-pause').addEventListener('click', (e) => { e.currentTarget.blur(); if (!G.over) showPause(true); });
  $('#btn-resume').addEventListener('click', () => showPause(false));
  window.addEventListener('keydown', (e) => {
    if ((e.code === 'KeyP' || e.code === 'Escape') && !G.over && $('#help').hidden) { e.preventDefault(); showPause($('#pause').hidden); }
  });
  // as if the page had never been opened: the best shift and the tallies go, the map choice stays
  $('#btn-restart').addEventListener('click', () => {
    if (!confirm('Start over? Your best shift and every tally will be wiped.')) return;
    try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ }
    location.reload();
  });
  // the 3D town's camera: C or its button swaps between above and behind the car
  window.addEventListener('keydown', (e) => { if (e.code === 'KeyC' && !e.repeat && world3d) nextCamera(); });
  { const b = $('#btn-camera'); if (b) b.addEventListener('click', (e) => { e.currentTarget.blur(); nextCamera(); }); }
  // ---------- main loop ----------
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    // the shift's clock waits for the town to be built: nobody drives a town they cannot see
    if (townSettled) wz.step(dt);
    if (!G.over && !G.paused) {
      cam.x = lerp(cam.x, car.x, 1 - Math.exp(-6 * dt));
      cam.y = lerp(cam.y, car.y, 1 - Math.exp(-6 * dt));
    }
    draw(dt);
    render();
  }
  // A level of your own: say whose town this is, and send the editor back to it
  // rather than to whatever draft was saved last.
  if (customMap) {
    document.title = customMap.name + ' \u2014 Wizz Delivery';
    const title = document.querySelector('.topbar h1');
    if (title) title.textContent = customMap.name;
    document.body.classList.add('is-custom-level');
  }
  {
    // The editor opens the town you are actually driving, not a blank starter.
    const edit = $('#btn-editor');
    if (edit) edit.href = customMap ? 'editor.html' + location.search : 'editor.html?level=town';
  }
  startShift();
  requestAnimationFrame(frame);
