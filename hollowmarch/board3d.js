/* Hollowmarch: the board as a three.js diorama. A slab of countryside on the table with the
   8x8 crossroads on top, the roads the horde walks painted into its grass, every building
   and monster a model built in code (models.js, monsters.js).

   view.js owns the game; this only draws what it is told and says which cell a pointer is
   on. Coordinates: cell (x, y) has its centre at world (x - 3.5, 0, y - 3.5), the same
   numbers the sim uses for a unit's position, so a goblin at (2.4, 5) is drawn there.

     const board = createBoard(host, { onTap(i, pointerType), onHover(i), onTool(key), onPoint(thing) })
     board.setBoard(state, flowNext, pathSet, bashSet)   buildings and roads
     board.setTray(keys, selected) / setLineup(rows) / setPurse(gold)
                                                         the pieces on the table round the slab:
                                                         the build tray at the side (or in front,
                                                         on a tall screen), the next wave lined up
                                                         beyond the board, the gold as coins
     board.thingRect(kind, key)                          where a piece is on screen, css px
     board.sync(sim, knights)                            enemies, knights, shots
     board.setHover(i) / setArmed(i) / setPreview(type, range)
     board.cellRect(i)                                   where a cell is on screen, css px
     board.frame(dt)                                     animate and draw */

import * as THREE from 'three';
import { makeBuilding, makeGate, ghostOf, makeTree, makeRock, makeMallet, makeCoin } from './models.js';
import { makeMonster, makeKnight, makeBones, animate } from './monsters.js';

// ---------- constants ----------
const N = 8;                        // the board is N x N cells
const MARGIN = 0.95;                // countryside round the board, in cells
const SLAB = N + MARGIN * 2;        // the slab's top, edge to edge
const DEPTH = 0.55;                 // how thick the slab is
const PITCH = 0.92;                 // the camera's angle down from level, radians
const FOV = 30;
const ZOOM_MIN = 0.3;               // the closest the wheel or a pinch goes, as a share of the fit
const TEX = 1024;                   // ground picture, px across the slab
const PX = TEX / SLAB;              // px per cell on that picture
const FLY = 0.5;                    // how high fliers go
// The horde and the knights are drawn larger than life: at true scale a goblin is a few
// pixels high on a phone. Their positions are the sim's, only the models grow.
const UNIT_SCALE = 1.5;
const COLORS = {
  grass: '#4f7a3a', grass2: '#46703a', grassLit: '#5d8a42', mown: 'rgba(255,255,255,0.035)',
  road: '#a5875c', road2: '#8f7350', roadEdge: 'rgba(60,42,22,0.35)', bash: 'rgba(255,90,70,0.55)',
  earth: '#5a3f27', earthDark: '#3e2b1a', grid: 'rgba(235,240,210,0.10)',
  hover: '#ffc85c', bad: '#ff6a55',
};
// The roads run off the slab from the three gates: [dx, dy] away from the board.
const GATE_OUT = { 0: [0, -1], 7: [0, -1], 56: [-1, 0] };

const cx = (i) => i % N, cy = (i) => Math.floor(i / N);
const wx = (x) => x - (N - 1) / 2;
const hash = (a, b) => { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

export function createBoard(host, { onTap = () => {}, onHover = () => {}, onTool = () => {}, onPoint = () => {} } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x000000, 0);
  const canvas = renderer.domElement;
  canvas.className = 'board3d';
  host.appendChild(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);

  // ---------- light: dusk, a low warm sun and a cool sky ----------
  scene.add(new THREE.HemisphereLight('#a9bde0', '#3b3222', 1.1));
  const sun = new THREE.DirectionalLight('#ffd6a8', 2.1);
  sun.position.set(-5, 9, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -SLAB * 0.95; sc.right = sc.top = SLAB * 0.95; sc.near = 1; sc.far = 30;
  sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.02;
  scene.add(sun);
  const fill = new THREE.DirectionalLight('#7f93c8', 0.5);
  fill.position.set(6, 4, -5);
  scene.add(fill);
  // the keep's torches, and the red flash when the horde reaches its door
  const keepLight = new THREE.PointLight('#ffb062', 1.4, 3.2, 1.6);
  keepLight.position.set(wx(N - 1), 0.9, wx(N - 1) + 0.3);
  scene.add(keepLight);
  let keepFlash = 0;

  // ---------- the slab ----------
  const groundCanvas = document.createElement('canvas');
  groundCanvas.width = groundCanvas.height = TEX;
  const groundTex = new THREE.CanvasTexture(groundCanvas);
  groundTex.colorSpace = THREE.SRGBColorSpace;
  groundTex.anisotropy = 4;
  const top = new THREE.Mesh(new THREE.PlaneGeometry(SLAB, SLAB), new THREE.MeshStandardMaterial({ map: groundTex, roughness: 1 }));
  top.rotation.x = -Math.PI / 2;
  top.receiveShadow = true;
  scene.add(top);
  const sides = new THREE.Mesh(new THREE.BoxGeometry(SLAB, DEPTH, SLAB), [
    ...Array(2).fill(new THREE.MeshStandardMaterial({ color: COLORS.earth, roughness: 1, flatShading: true })),
    new THREE.MeshStandardMaterial({ color: COLORS.grass2 }),
    new THREE.MeshStandardMaterial({ color: COLORS.earthDark }),
    ...Array(2).fill(new THREE.MeshStandardMaterial({ color: COLORS.earth, roughness: 1, flatShading: true })),
  ]);
  sides.position.y = -DEPTH / 2 - 0.002;
  sides.receiveShadow = true;
  scene.add(sides);
  // a turf lip along the top of the slab's sides
  const lipMat = new THREE.MeshStandardMaterial({ color: COLORS.grass2, roughness: 1 });
  for (const [x, z, w, d] of [[0, -SLAB / 2, SLAB + 0.04, 0.06], [0, SLAB / 2, SLAB + 0.04, 0.06], [-SLAB / 2, 0, 0.06, SLAB], [SLAB / 2, 0, 0.06, SLAB]]) {
    const lip = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, d), lipMat);
    lip.position.set(x, -0.04, z);
    scene.add(lip);
  }
  // the slab's shadow on the table
  const table = new THREE.Mesh(new THREE.PlaneGeometry(SLAB * 3, SLAB * 3), new THREE.ShadowMaterial({ opacity: 0.4 }));
  table.rotation.x = -Math.PI / 2;
  table.position.y = -DEPTH - 0.01;
  table.receiveShadow = true;
  scene.add(table);

  // trees and rocks on the margin, kept off the roads that run out from the gates
  const scenery = new THREE.Group();
  scene.add(scenery);
  {
    const onRoad = (x, z) => Object.entries(GATE_OUT).some(([g, [dx, dy]]) => {
      const gx = wx(cx(+g)), gz = wx(cy(+g));
      return dx ? Math.abs(z - gz) < 0.55 && Math.sign(x - gx) === dx : Math.abs(x - gx) < 0.55 && Math.sign(z - gz) === dy;
    });
    const half = N / 2;
    let n = 0;
    for (let k = 0; k < 260 && n < 70; k++) {
      const x = (hash(k, 1) - 0.5) * (SLAB - 0.35), z = (hash(k, 2) - 0.5) * (SLAB - 0.35);
      if (Math.abs(x) < half + 0.12 && Math.abs(z) < half + 0.12) continue;
      if (onRoad(x, z)) continue;
      // fewer trees along the front edge, so they never stand between the camera and the board
      if (z > half && hash(k, 4) < 0.7) continue;
      const r = hash(k, 3);
      const m = r < 0.62 ? makeTree(r, 'pine') : r < 0.85 ? makeTree(r, 'oak') : makeRock(r);
      const s = 0.8 + hash(k, 5) * 0.6;
      m.scale.setScalar(z > half ? s * 0.7 : s);
      m.position.set(x, 0, z);
      m.rotation.y = hash(k, 6) * 6.28;
      scenery.add(m);
      n++;
    }
  }

  function paintGround(next, pathSet, bashSet) {
    const c = groundCanvas.getContext('2d');
    c.fillStyle = COLORS.grass;
    c.fillRect(0, 0, TEX, TEX);
    // soft blotches of light and dark grass
    for (let k = 0; k < 220; k++) {
      const x = hash(k, 11) * TEX, y = hash(k, 12) * TEX, r = 10 + hash(k, 13) * 46;
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, hash(k, 14) < 0.5 ? 'rgba(110,150,70,0.22)' : 'rgba(30,60,25,0.2)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    const P = (v) => (v + MARGIN + 0.5) * PX;          // cell coordinate -> px
    // the board: mown squares and a faint surveyor's grid
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if ((x + y) % 2) { c.fillStyle = COLORS.mown; c.fillRect(P(x - 0.5), P(y - 0.5), PX, PX); }
    }
    c.strokeStyle = COLORS.grid; c.lineWidth = 1.5;
    for (let k = 0; k <= N; k++) {
      c.beginPath(); c.moveTo(P(k - 0.5), P(-0.5)); c.lineTo(P(k - 0.5), P(N - 0.5)); c.stroke();
      c.beginPath(); c.moveTo(P(-0.5), P(k - 0.5)); c.lineTo(P(N - 0.5), P(k - 0.5)); c.stroke();
    }
    // the roads: from each gate off the slab, then cell to cell along the flow to the keep
    const segs = [];
    for (const [g, [dx, dy]] of Object.entries(GATE_OUT)) {
      const x = cx(+g), y = cy(+g);
      segs.push([x + dx * (MARGIN + 1), y + dy * (MARGIN + 1), x, y]);
    }
    for (const i of pathSet) {
      const j = next[i];
      if (j >= 0) segs.push([cx(i), cy(i), cx(j), cy(j)]);
    }
    const stroke = (w, col) => {
      c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round';
      for (const [x0, y0, x1, y1] of segs) { c.beginPath(); c.moveTo(P(x0), P(y0)); c.lineTo(P(x1), P(y1)); c.stroke(); }
    };
    stroke(PX * 0.6, COLORS.roadEdge);
    stroke(PX * 0.52, COLORS.road2);
    stroke(PX * 0.4, COLORS.road);
    // wheel ruts and pebbles, so the dirt is not one flat colour
    for (const [x0, y0, x1, y1] of segs) {
      const len = Math.hypot(x1 - x0, y1 - y0);
      for (let k = 0; k < len * 9; k++) {
        const t = hash(k, x0 * 31 + y0 * 7 + x1 * 3 + y1), o = (hash(k, 99) - 0.5) * 0.36;
        const px = x0 + (x1 - x0) * t + (y1 - y0) / (len || 1) * o, py = y0 + (y1 - y0) * t - (x1 - x0) / (len || 1) * o;
        c.fillStyle = hash(k, 5) < 0.5 ? 'rgba(80,60,35,0.35)' : 'rgba(200,175,130,0.35)';
        c.beginPath(); c.arc(P(px), P(py), 1.5 + hash(k, 6) * 2.5, 0, 7); c.fill();
      }
    }
    // the tile they will batter through when every way round is longer
    for (const i of bashSet) {
      c.strokeStyle = COLORS.bash; c.lineWidth = 6;
      c.strokeRect(P(cx(i) - 0.45), P(cy(i) - 0.45), PX * 0.9, PX * 0.9);
    }
    groundTex.needsUpdate = true;
  }

  // ---------- buildings ----------
  const buildings = new Group();
  const built = new Map();   // cell -> { key, g }
  let clock = 0;
  let firstBoard = true;
  function Group() { const g = new THREE.Group(); scene.add(g); return g; }

  function setBoard(s, next, pathSet, bashSet) {
    const pathKey = [...pathSet].sort((a, b) => a - b).join(',') + '|' + [...bashSet].join(',');
    if (pathKey !== setBoard.pathKey) { setBoard.pathKey = pathKey; paintGround(next, pathSet, bashSet); }
    for (let i = 0; i < N * N; i++) {
      const t = s.grid[i];
      let key = '';
      let mask = 0;
      if (t === 'wall') {
        const x = cx(i), y = cy(i);
        const isW = (j) => s.grid[j] === 'wall' || s.grid[j] === 'castle';
        if (y > 0 && isW(i - N)) mask |= 1;
        if (x < N - 1 && isW(i + 1)) mask |= 2;
        if (y < N - 1 && isW(i + N)) mask |= 4;
        if (x > 0 && isW(i - 1)) mask |= 8;
      }
      const lvl = t === 'barracks' ? s.lvl[i] || 1 : t === 'castle' ? s.keepLvl || 1 : 0;
      if (t) key = `${t}:${lvl}:${mask}`;
      const had = built.get(i);
      if (had && had.key === key) continue;
      if (had) { buildings.remove(had.g); built.delete(i); }
      if (!t) continue;
      let g;
      if (t === 'gate') g = makeGate(GATE_OUT[i] && GATE_OUT[i][0] ? 'w' : 'n');
      else g = makeBuilding(t, { lvl: lvl || 1, mask });
      g.position.set(wx(cx(i)), 0, wx(cy(i)));
      // a little turn per cell so a row of houses is not a row of clones
      if (t !== 'wall' && t !== 'gate' && t !== 'castle' && !g.userData.aim) g.rotation.y = (hash(i, 7) - 0.5) * 0.3;
      g.userData.cell = i;
      g.userData.born = firstBoard ? -10 : clock;
      g.userData.aimYaw = g.userData.aim ? (hash(i, 8) - 0.5) * 2 : 0;
      if (g.userData.aim) g.userData.aim.rotation.y = g.userData.aimYaw;
      buildings.add(g);
      built.set(i, { key, g });
    }
    firstBoard = false;
  }

  // ---------- markers: the hovered and the armed cell, a range ring, the build ghost ----------
  const markTex = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const c = cv.getContext('2d');
    c.strokeStyle = '#fff'; c.lineWidth = 9; c.lineJoin = 'round';
    c.beginPath(); c.roundRect(8, 8, 112, 112, 16); c.stroke();
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const markMat = (op) => new THREE.MeshBasicMaterial({ map: markTex, color: COLORS.hover, transparent: true, opacity: op, depthWrite: false });
  const hoverMark = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.98), markMat(0.55));
  const armMark = new THREE.Mesh(new THREE.PlaneGeometry(1.02, 1.02), markMat(0.95));
  for (const m of [hoverMark, armMark]) { m.rotation.x = -Math.PI / 2; m.position.y = 0.012; m.visible = false; m.renderOrder = 2; scene.add(m); }
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 72), new THREE.MeshBasicMaterial({ color: COLORS.hover, transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide }));
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 72), new THREE.MeshBasicMaterial({ color: COLORS.hover, transparent: true, opacity: 0.09, depthWrite: false }));
  for (const m of [ring, disc]) { m.rotation.x = -Math.PI / 2; m.position.y = 0.015; m.visible = false; m.renderOrder = 3; scene.add(m); }
  let hover = -1, armedCell = -1, preview = null, previewRange = 0, ghost = null, ghostType = '';
  const ghosts = new Map();

  function place(m, i) { m.visible = i >= 0; if (i >= 0) m.position.set(wx(cx(i)), m.position.y, wx(cy(i))); }
  function refreshMarks() {
    place(hoverMark, hover !== armedCell ? hover : -1);
    place(armMark, armedCell);
    const at = armedCell >= 0 ? armedCell : hover;
    place(ring, at >= 0 && previewRange > 0 ? at : -1);
    place(disc, at >= 0 && previewRange > 0 ? at : -1);
    ring.scale.setScalar(Math.max(0.01, previewRange)); disc.scale.setScalar(Math.max(0.01, previewRange));
    const want = at >= 0 && preview ? preview : '';
    if (ghost && ghostType !== want) { scene.remove(ghost); ghost = null; ghostType = ''; }
    if (want) {
      if (!ghost) {
        if (!ghosts.has(want)) ghosts.set(want, ghostOf(makeBuilding(want, { lvl: 1, mask: 0 })));
        ghost = ghosts.get(want); ghostType = want; scene.add(ghost);
      }
      ghost.position.set(wx(cx(at)), 0, wx(cy(at)));
    }
  }

  // ---------- units ----------
  const unitLayer = Group();
  const barLayer = Group();
  const units = new Map();   // 'e'+id / 'k'+id -> { g, bones, x, z, yaw, bar }
  const shots = new Map();
  const BAR_BG = new THREE.SpriteMaterial({ color: '#150d08', depthTest: false, transparent: true, opacity: 0.8 });
  const BAR_RED = new THREE.SpriteMaterial({ color: '#ff5a46', depthTest: false });
  const BAR_GREEN = new THREE.SpriteMaterial({ color: '#7fd66b', depthTest: false });
  function makeBar(m, w) {
    const bg = new THREE.Sprite(BAR_BG), fg = new THREE.Sprite(m);
    bg.center.set(0, 0.5); fg.center.set(0, 0.5);
    bg.scale.set(w, 0.045, 1); fg.scale.set(w, 0.03, 1);
    bg.renderOrder = 10; fg.renderOrder = 11;
    const g = new THREE.Group(); g.add(bg, fg);
    g.userData.w = w; g.userData.fg = fg;
    barLayer.add(g);
    return g;
  }
  function setBar(b, x, y, z, frac, show) {
    b.visible = show;
    if (!show) return;
    b.position.set(x - b.userData.w / 2, y, z);
    b.userData.fg.scale.x = Math.max(0.001, b.userData.w * frac);
    b.userData.fg.position.z = 0.001;
  }
  const HEIGHT = { goblin: 0.34, wolf: 0.3, orc: 0.5, skeleton: 0.44, troll: 0.66, wraith: 0.5, ogre: 0.86, dragon: 0.62, sapper: 0.44, shaman: 0.46, siege: 0.56 };

  function unit(key, make) {
    let u = units.get(key);
    if (!u) { u = make(); units.set(key, u); unitLayer.add(u.g); }
    u.seen = true;
    return u;
  }
  function steer(u, x, z, dt, faceX) {
    const dx = x - u.x, dz = z - u.z;
    const moving = Math.hypot(dx, dz) > 0.0005;
    if (moving) u.want = Math.atan2(-dz, dx);
    else if (faceX) u.want = faceX < 0 ? Math.PI : 0;
    let d = u.want - u.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    u.yaw += d * Math.min(1, dt * 10);
    u.g.rotation.y = u.yaw;
    u.x = x; u.z = z;
    u.g.position.x = x; u.g.position.z = z;
    u.moving = moving ? 0.25 : Math.max(0, (u.moving || 0) - dt);
    return u.moving > 0;
  }

  let lastDt = 0.016;
  function sync(sim, knights) {
    const dt = lastDt;
    for (const u of units.values()) u.seen = false;
    if (sim) for (const e of sim.enemies) {
      if (e.dead) continue;
      const u = unit('e' + e.id, () => {
        const g = new THREE.Group();
        const body = makeMonster(e.type);
        g.add(body);
        const x = wx(e.x), z = wx(e.y);
        g.position.set(x, 0, z);
        return { g, body, bones: null, x, z, yaw: 0, want: 0, bar: makeBar(BAR_RED, e.boss ? 0.5 : 0.3), type: e.type, born: clock };
      });
      const moving = steer(u, wx(e.x), wx(e.y), dt);
      const pile = e.pile > 0;
      if (pile && !u.bones) { u.bones = makeBones(); u.g.add(u.bones); }
      if (u.bones) u.bones.visible = pile;
      u.body.visible = !pile;
      const lift = e.flying ? FLY + Math.sin(clock * 2 + e.id) * 0.05 : 0;
      u.g.position.y = lift;
      // a wave's monsters come out of the gate's shadow rather than popping in
      u.g.scale.setScalar(UNIT_SCALE * Math.min(1, (clock - u.born) * 4));
      const fighting = (e.attacking || e.blocked) && !pile;
      animate(u.body, clock + e.id * 0.37, { moving: moving && !fighting, attack: fighting ? Math.max(0, Math.sin(clock * 8 + e.id)) : 0, hurt: 0, dead: false });
      setBar(u.bar, u.x, lift + (HEIGHT[e.type] || 0.45) * UNIT_SCALE + 0.06, u.z, Math.max(0, e.hp / e.maxHp), !pile && e.hp < e.maxHp);
    }
    for (const k of knights) {
      const u = unit('k' + k.id, () => {
        const g = new THREE.Group();
        const body = makeKnight();
        g.add(body);
        g.scale.setScalar(UNIT_SCALE * 0.9);
        return { g, body, x: wx(k.x), z: wx(k.y), yaw: 0, want: 0, bar: makeBar(BAR_GREEN, 0.24), born: -10 };
      });
      const dead = k.state === 'dead';
      const moving = steer(u, wx(k.x), wx(k.y), dt, k.state === 'fight' ? k.facing : 0);
      animate(u.body, clock + k.id * 0.53, { moving: moving && !dead, attack: k.swing > 0 ? k.swing / 0.25 : 0, hurt: 0, dead });
      u.body.visible = true;
      setBar(u.bar, u.x, 0.6, u.z, Math.max(0, k.hp / k.maxHp), !dead && k.hp < k.maxHp);
    }
    for (const [key, u] of units) if (!u.seen) { unitLayer.remove(u.g); barLayer.remove(u.bar); units.delete(key); }

    // shots: an arrow arcs, a bolt flies flat, a hex is a ball of light, a stone lobs
    const alive = new Set();
    if (sim) for (const p of sim.shots) {
      alive.add(p.id);
      let s = shots.get(p.id);
      if (!s) {
        s = makeShot(p.kind);
        shots.set(p.id, s);
        unitLayer.add(s);
        turnTurret(p);
      }
      const k = Math.min(1, p.t / p.dur);
      const x0 = wx(p.x0), z0 = wx(p.y0), x1 = wx(p.x1), z1 = wx(p.y1);
      const h0 = p.kind === 'stone' ? 0.3 : 0.75, h1 = 0.25;
      const arc = p.kind === 'bolt' ? 0.05 : p.kind === 'stone' ? 0.5 : 0.3;
      const y = h0 + (h1 - h0) * k + Math.sin(Math.PI * k) * arc;
      s.position.set(x0 + (x1 - x0) * k, y, z0 + (z1 - z0) * k);
      // nose along the flight: yaw towards the target, pitched by the arc's slope
      const climb = h1 - h0 + Math.cos(Math.PI * k) * Math.PI * arc;
      s.rotation.set(0, Math.atan2(-(z1 - z0), x1 - x0), Math.atan2(climb, Math.hypot(x1 - x0, z1 - z0) || 1));
    }
    for (const [id, s] of shots) if (!alive.has(id)) { unitLayer.remove(s); shots.delete(id); }
  }

  const SHOT_GEO = { arrow: new THREE.BoxGeometry(0.2, 0.012, 0.012), bolt: new THREE.BoxGeometry(0.34, 0.03, 0.03), hex: new THREE.SphereGeometry(0.06, 10, 8), stone: new THREE.DodecahedronGeometry(0.055, 0) };
  const SHOT_MAT = {
    arrow: new THREE.MeshBasicMaterial({ color: '#f3e6c4' }),
    bolt: new THREE.MeshStandardMaterial({ color: '#cfd6df', metalness: 0.4, roughness: 0.4 }),
    hex: new THREE.MeshBasicMaterial({ color: '#d7c8ff' }),
    stone: new THREE.MeshStandardMaterial({ color: '#8f877b', flatShading: true }),
  };
  function makeShot(kind) {
    const m = new THREE.Mesh(SHOT_GEO[kind] || SHOT_GEO.arrow, SHOT_MAT[kind] || SHOT_MAT.arrow);
    if (kind === 'hex') {
      const halo = new THREE.Mesh(SHOT_GEO.hex, new THREE.MeshBasicMaterial({ color: '#9c86e8', transparent: true, opacity: 0.35, depthWrite: false }));
      halo.scale.setScalar(2);
      m.add(halo);
    }
    return m;
  }
  // a tower's archer and a ballista turn to face whatever they loosed at
  function turnTurret(p) {
    const b = built.get(Math.round(p.y0) * N + Math.round(p.x0));
    if (!b || !b.g.userData.aim) return;
    b.g.userData.aimYaw = Math.atan2(-(p.y1 - p.y0), p.x1 - p.x0) - b.g.rotation.y;
  }

  // ---------- the table: the build tray, the next wave, the purse ----------
  // These stand on the table itself (y = -DEPTH), round the slab. On a wide screen the tray is
  // at the board's left; on a tall one it moves in front, so the board stays as big as it can.
  const onTable = new THREE.Group();
  onTable.position.y = -DEPTH;
  scene.add(onTable);
  const WOOD = new THREE.MeshStandardMaterial({ color: '#6b4527', roughness: 0.8, flatShading: true });
  const WOOD2 = new THREE.MeshStandardMaterial({ color: '#82552f', roughness: 0.8, flatShading: true });
  const FELT = new THREE.MeshStandardMaterial({ color: '#2f4a3a', roughness: 1 });
  const GLOW = new THREE.MeshBasicMaterial({ color: COLORS.hover, transparent: true, opacity: 0.9 });
  const BASE = new THREE.CylinderGeometry(0.36, 0.4, 0.08, 20);
  const HALO = new THREE.RingGeometry(0.4, 0.47, 32);
  const trayBoard = new THREE.Mesh(new THREE.BoxGeometry(1, 0.1, 1), [WOOD, WOOD, FELT, WOOD, WOOD, WOOD]);
  trayBoard.receiveShadow = trayBoard.castShadow = true;
  onTable.add(trayBoard);
  const plank = new THREE.Mesh(new THREE.BoxGeometry(1, 0.1, 1), [WOOD, WOOD, WOOD2, WOOD, WOOD, WOOD]);
  plank.receiveShadow = plank.castShadow = true;
  onTable.add(plank);
  const shelfLegs = [0, 1, 2, 3].map(() => { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), WOOD); m.castShadow = true; onTable.add(m); return m; });
  const trayGroup = new THREE.Group(), lineGroup = new THREE.Group(), purseGroup = new THREE.Group();
  onTable.add(trayGroup, lineGroup, purseGroup);
  const pieces = new Map();   // tool key -> { g, x, z }
  const foes = new Map();     // monster type -> { g, body, x, z }
  let trayKeys = [], selectedTool = '', lineTypes = '', coins = -1;
  let layout = 'side';
  const LINE_SLOTS = 10, LINE_STEP = 0.95;
  const SPACING = 1.3;
  // the next wave stands on a shelf higher than the board, so it shows over the far edge
  const LINE_Y = DEPTH + 0.28;
  let trayRect = { x: 0, z: 0, w: 1, d: 1 }, lineZ = 0, purseAt = { x: 0, z: 0 };

  function layoutTable() {
    const n = Math.max(1, trayKeys.length);
    const edge = SLAB / 2 + 0.45;
    if (layout === 'side') {
      const cols = 2, rows = Math.ceil(n / cols);
      trayRect = { x: -edge - cols * SPACING / 2, z: -0.4, w: cols * SPACING + 0.2, d: rows * SPACING + 0.2 };
      purseAt = { x: trayRect.x, z: trayRect.z + trayRect.d / 2 + 0.75 };
      trayKeys.forEach((k, i) => place(k, trayRect.x + ((i % cols) - (cols - 1) / 2) * SPACING, trayRect.z + (Math.floor(i / cols) - (rows - 1) / 2) * SPACING));
    } else {
      const cols = Math.ceil(n / 2), rows = 2;
      trayRect = { x: -0.7, z: edge + rows * SPACING / 2, w: cols * SPACING + 0.2, d: rows * SPACING + 0.2 };
      purseAt = { x: trayRect.x + trayRect.w / 2 + 0.75, z: trayRect.z };
      trayKeys.forEach((k, i) => place(k, trayRect.x + ((i % cols) - (cols - 1) / 2) * SPACING, trayRect.z + (Math.floor(i / cols) - (rows - 1) / 2) * SPACING));
    }
    trayBoard.position.set(trayRect.x, 0.05, trayRect.z);
    trayBoard.scale.set(trayRect.w, 1, trayRect.d);
    lineZ = -SLAB / 2 - 0.75;
    plank.position.set(0, LINE_Y - 0.05, lineZ);
    plank.scale.set(LINE_SLOTS * LINE_STEP + 0.2, 1, 1.0);
    for (const [k, leg] of shelfLegs.entries()) {
      leg.position.set((k % 2 ? 1 : -1) * (LINE_SLOTS * LINE_STEP / 2 - 0.1), (LINE_Y - 0.1) / 2, lineZ + (k < 2 ? -0.35 : 0.35));
      leg.scale.set(0.12, LINE_Y - 0.1, 0.12);
    }
    placeFoes();
    purseGroup.position.set(purseAt.x, 0.1, purseAt.z);
    // what the camera has to fit: the slab, the tray, the plank and the tall things on them
    corners.length = 0;
    const box = (x0, x1, z0, z1, y0, y1) => { for (const x of [x0, x1]) for (const z of [z0, z1]) for (const y of [y0, y1]) corners.push(new THREE.Vector3(x, y, z)); };
    box(-SLAB / 2, SLAB / 2, -SLAB / 2, SLAB / 2, -DEPTH, 0.2);
    box(trayRect.x - trayRect.w / 2, trayRect.x + trayRect.w / 2, trayRect.z - trayRect.d / 2, trayRect.z + trayRect.d / 2, -DEPTH, -DEPTH + 0.8);
    box(-LINE_SLOTS * LINE_STEP / 2, LINE_SLOTS * LINE_STEP / 2, lineZ - 0.5, lineZ + 0.5, -DEPTH, -DEPTH + LINE_Y + 0.9);
    box(purseAt.x - 0.4, purseAt.x + 0.4, purseAt.z - 0.4, purseAt.z + 0.4, -DEPTH, -DEPTH + 0.6);
    corners.push(new THREE.Vector3(wx(N - 1), 1.3, wx(N - 1)), new THREE.Vector3(wx(0), 1.1, wx(0)));
  }
  function place(k, x, z) { const p = pieces.get(k); if (p) { p.x = x; p.z = z; p.g.position.set(x, 0.1, z); } }

  function makePiece(key) {
    const g = new THREE.Group();
    const base = new THREE.Mesh(BASE, WOOD2);
    base.position.y = 0.04; base.castShadow = base.receiveShadow = true;
    g.add(base);
    const halo = new THREE.Mesh(HALO, GLOW);
    halo.rotation.x = -Math.PI / 2; halo.position.y = 0.005; halo.visible = false;
    g.add(halo);
    const model = key === 'demolish' ? makeMallet() : key === 'keep' ? makeBuilding('castle', { lvl: 1 }) : makeBuilding(key, { lvl: 1, mask: 0 });
    model.scale.setScalar(key === 'keep' ? 0.75 : 0.9);
    model.position.y = 0.08;
    g.add(model);
    g.userData.tool = key;
    g.userData.halo = halo;
    g.userData.model = model;
    return g;
  }
  function setTray(keys, selected) {
    if (keys.join() !== trayKeys.join()) {
      for (const p of pieces.values()) trayGroup.remove(p.g);
      pieces.clear();
      trayKeys = keys.slice();
      for (const k of keys) { const g = makePiece(k); trayGroup.add(g); pieces.set(k, { g, x: 0, z: 0 }); }
      layoutTable();
      fitCamera();
    }
    selectedTool = selected;
    for (const [k, p] of pieces) p.g.userData.halo.visible = k === selected;
  }

  function placeFoes() {
    const list = [...foes.values()];
    list.forEach((f, i) => {
      f.x = (i - (list.length - 1) / 2) * LINE_STEP;
      f.z = lineZ;
      f.g.position.set(f.x, LINE_Y, f.z);
    });
  }
  // The next wave, one figure for each kind of monster in it, the boss last. During a wave the
  // figures that have all marched leave the plank.
  function setLineup(rows) {
    const key = rows.map((r) => r.type).join();
    if (key === lineTypes) return;
    lineTypes = key;
    for (const f of foes.values()) lineGroup.remove(f.g);
    foes.clear();
    for (const r of rows.slice(0, LINE_SLOTS)) {
      const g = new THREE.Group();
      const base = new THREE.Mesh(BASE, WOOD);
      base.position.y = 0.04; base.scale.setScalar(0.85); base.castShadow = base.receiveShadow = true;
      g.add(base);
      const body = makeMonster(r.type);
      const big = r.type === 'dragon' || r.type === 'ogre' || r.type === 'siege' ? 1.4 : r.type === 'troll' ? 1.7 : 2.1;
      body.scale.setScalar(big);
      body.position.y = 0.08 + (r.type === 'wraith' ? 0.1 : 0);
      // a model faces +x; a quarter turn clockwise (seen from above) turns it to +z, towards
      // the player
      body.rotation.y = -Math.PI / 2;
      g.add(body);
      g.userData.foe = r.type;
      lineGroup.add(g);
      foes.set(r.type, { g, body, x: 0, z: 0 });
    }
    placeFoes();
  }
  function setPurse(gold) {
    const n = Math.max(0, Math.min(36, Math.ceil(gold / 20)));
    if (n === coins) return;
    coins = n;
    purseGroup.clear();
    // three stacks, the first tallest, and a coin or two lying loose
    for (let i = 0; i < n; i++) {
      const c = makeCoin();
      const stack = i % 3, h = Math.floor(i / 3);
      c.position.set((stack - 1) * 0.26 + Math.sin(i * 7) * 0.01, 0.02 + h * 0.037, (stack === 1 ? -0.12 : 0.08) + Math.cos(i * 5) * 0.01);
      c.rotation.y = i;
      purseGroup.add(c);
    }
    purseGroup.userData.top = 0.05 + Math.ceil(n / 3) * 0.037;
  }

  // ---------- camera: fit the whole slab into whatever box the page gives ----------
  let width = 1, height = 1;
  const corners = [];
  const look = new THREE.Vector3(0, -0.15, 0.25);
  const dir = new THREE.Vector3(0, Math.sin(PITCH), Math.cos(PITCH));
  // The player's view on top of the fit: zoom 1 is the whole slab, smaller is closer, and the
  // pan slides the point looked at across the board. Fully zoomed out, the pan has no room
  // left and the board is centred again, so scrolling out is always the way home.
  let fitD = 10, zoom = 1, viewMoved = false;
  const pan = new THREE.Vector3();
  function placeCamera() {
    const room = (N / 2 + 0.5) * (1 - zoom) / (1 - ZOOM_MIN);
    pan.x = Math.max(-room, Math.min(room, pan.x));
    pan.z = Math.max(-room, Math.min(room, pan.z));
    const at = tmpAt.copy(look).add(pan);
    camera.position.copy(at).addScaledVector(dir, fitD * zoom);
    camera.lookAt(at);
    camera.updateMatrixWorld();
    viewMoved = true;
  }
  const tmpAt = new THREE.Vector3();
  function fitCamera() {
    if (!corners.length) layoutTable();
    camera.aspect = width / height;
    // aim at the middle of everything on the table, a little nearer the board
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const c of corners) { x0 = Math.min(x0, c.x); x1 = Math.max(x1, c.x); z0 = Math.min(z0, c.z); z1 = Math.max(z1, c.z); }
    look.set((x0 + x1) / 2, -0.15, (z0 + z1) / 2 + 0.25);
    const v = new THREE.Vector3();
    let lo = 4, hi = 80;
    for (let k = 0; k < 30; k++) {
      const d = (lo + hi) / 2;
      camera.position.copy(look).addScaledVector(dir, d);
      camera.lookAt(look);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      const fits = corners.every((c) => { v.copy(c).project(camera); return Math.abs(v.x) < 0.97 && Math.abs(v.y) < 0.96; });
      if (fits) hi = d; else lo = d;
    }
    fitD = hi;
    camera.updateProjectionMatrix();
    placeCamera();
  }
  function resize() {
    const r = host.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    if (w === width && h === height) return false;
    width = w; height = h;
    renderer.setSize(w, h, false);
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    layout = w / h < 1.15 ? 'front' : 'side';
    layoutTable();
    fitCamera();
    return true;
  }

  const tmp = new THREE.Vector3();
  function projectWorld(x, y, z) {
    tmp.set(x, y, z).project(camera);
    return [(tmp.x + 1) / 2 * width, (1 - tmp.y) / 2 * height];
  }
  // a piece on the table on screen: the point just under its base (for its label) and how
  // wide its base looks
  function thingRect(kind, key) {
    let x, z, top = 0.1;
    if (kind === 'tool') { const p = pieces.get(key); if (!p) return null; x = p.x; z = p.z; }
    let y = -DEPTH + 0.1;
    if (kind === 'foe') { const f = foes.get(key); if (!f) return null; x = f.x; z = f.z; y = -DEPTH + LINE_Y; }
    else if (kind !== 'tool') { x = purseAt.x; z = purseAt.z; top = purseGroup.userData.top || 0.1; }
    const [px, py] = projectWorld(x, y, z + 0.42);
    const [lx] = projectWorld(x - 0.4, y, z), [rx] = projectWorld(x + 0.4, y, z);
    const [, ty] = projectWorld(x, -DEPTH + top + 0.1, z);
    return { x: px, y: py, w: rx - lx, top: ty };
  }
  function project(x, y, h = 0) {
    tmp.set(wx(x), h, wx(y)).project(camera);
    return [(tmp.x + 1) / 2 * width, (1 - tmp.y) / 2 * height];
  }
  // a cell's box on screen: its centre and the width of its near edge
  function cellRect(i) {
    const x = cx(i), y = cy(i);
    const [px, py] = project(x, y);
    const [lx, ly] = project(x - 0.5, y + 0.5), [rx] = project(x + 0.5, y + 0.5);
    const [, ty] = project(x, y - 0.5);
    return { x: px, y: py, w: rx - lx, h: ly - ty };
  }

  // ---------- picking ----------
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  function aim(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
  }
  // a piece on the table under the pointer: { tool } or { foe }, or null
  function pickThing(ev) {
    aim(ev.clientX, ev.clientY);
    const hit = ray.intersectObjects([trayGroup, lineGroup, purseGroup], true)[0];
    if (!hit) return null;
    for (let o = hit.object; o; o = o.parent) {
      if (o.userData.tool) return { tool: o.userData.tool };
      if (o.userData.foe) return { foe: o.userData.foe };
      if (o === purseGroup) return { purse: true };
    }
    return null;
  }
  function pick(ev) {
    aim(ev.clientX, ev.clientY);
    // a building is picked by any part of it, so a finger on a tower's top picks the tower
    const hit = ray.intersectObject(buildings, true)[0];
    if (hit) {
      for (let o = hit.object; o; o = o.parent) if (o.userData.cell != null) return o.userData.cell;
    }
    const p = ray.ray.intersectPlane(ground, tmp);
    if (!p) return -1;
    const x = Math.round(p.x + (N - 1) / 2), y = Math.round(p.z + (N - 1) / 2);
    return x >= 0 && x < N && y >= 0 && y < N ? y * N + x : -1;
  }
  // where a screen point meets the ground, or null past the horizon
  function groundAt(x, y, out) {
    aim(x, y);
    return ray.ray.intersectPlane(ground, out);
  }
  // Drag the ground: the spot under the pointer stays under it as the pointer moves.
  const g0 = new THREE.Vector3(), g1 = new THREE.Vector3();
  function panBy(x0, y0, x1, y1) {
    if (!groundAt(x0, y0, g0) || !groundAt(x1, y1, g1)) return;
    pan.x += g0.x - g1.x; pan.z += g0.z - g1.z;
    placeCamera();
  }
  // Zoom towards a screen point: the spot under it stays put.
  function zoomAt(x, y, factor) {
    const had = groundAt(x, y, g0);
    zoom = Math.max(ZOOM_MIN, Math.min(1, zoom * factor));
    placeCamera();
    if (had && groundAt(x, y, g1)) { pan.x += g0.x - g1.x; pan.z += g0.z - g1.z; placeCamera(); }
  }

  // Pointers. A press that moves under 12px is a tap on a cell. Further than that, or with the
  // wheel held down, it drags the view; two fingers pinch to zoom and slide together to pan.
  const pts = new Map();     // pointerId -> { x, y }
  let carry = null;          // the tool key of a piece being dragged onto the board
  let lastPointed = '';
  function pointed(thing, force) {
    const k = thing ? JSON.stringify(thing) : '';
    if (k === lastPointed && !force) return;
    lastPointed = k;
    onPoint(thing);
  }
  // the carried piece follows the pointer, lifted off the table, until it is let go
  const carryAt = new THREE.Vector3();
  const lifted = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.25);
  function carryPiece(ev) {
    const p = pieces.get(carry);
    if (!p) return;
    aim(ev.clientX, ev.clientY);
    if (!ray.ray.intersectPlane(lifted, carryAt)) return;
    p.g.position.set(carryAt.x, carryAt.y + DEPTH, carryAt.z);
  }
  function putBack() { for (const p of pieces.values()) p.g.position.set(p.x, 0.1, p.z); }
  let down = null;           // the one press that may still become a tap
  let pinch = null;          // { d, x, y } of the last two-finger frame
  const two = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  canvas.addEventListener('pointerdown', (ev) => {
    if (ev.button === 1) ev.preventDefault();          // no autoscroll on a wheel press
    try { canvas.setPointerCapture(ev.pointerId); } catch (e) { /* a synthetic event has no capture */ }
    pts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (pts.size === 1) {
      const thing = ev.button === 1 ? null : pickThing(ev);
      down = { x: ev.clientX, y: ev.clientY, type: ev.pointerType, drag: ev.button === 1, tool: thing && thing.tool, thing };
    } else { down = null; carry = null; pinch = two(); }
  });
  canvas.addEventListener('pointermove', (ev) => {
    const p = pts.get(ev.pointerId);
    if (!p) {
      if (ev.pointerType === 'mouse') {
        const thing = pickThing(ev);
        pointed(thing);
        const i = thing ? -1 : pick(ev);
        if (i !== hover) onHover(i);
        canvas.style.cursor = thing && !thing.purse ? 'pointer' : '';
      }
      return;
    }
    const px = p.x, py = p.y;
    p.x = ev.clientX; p.y = ev.clientY;
    if (pts.size >= 2) {
      const now = two();
      if (pinch && now.d > 0) { zoomAt(now.x, now.y, pinch.d / now.d); panBy(pinch.x, pinch.y, now.x, now.y); }
      pinch = now;
      return;
    }
    if (!down) return;
    // a piece dragged off the tray is carried: the tile under it is the one it will land on
    if (down.tool && down.tool !== 'demolish' && down.tool !== 'keep' || carry) {
      if (!carry && Math.hypot(ev.clientX - down.x, ev.clientY - down.y) > 12) { carry = down.tool; onTool(carry); }
      if (carry) { const i = pick(ev); if (i !== hover) onHover(i); carryPiece(ev); }
      return;
    }
    if (down.tool) return;
    if (!down.drag && Math.hypot(ev.clientX - down.x, ev.clientY - down.y) > 12) {
      down.drag = true;
      panBy(down.x, down.y, ev.clientX, ev.clientY);
      return;
    }
    if (down.drag) panBy(px, py, ev.clientX, ev.clientY);
  });
  const lift = (ev) => {
    if (!pts.delete(ev.pointerId)) return;
    if (pts.size < 2) pinch = null;
    const d = down;
    down = null;
    if (carry) {
      carry = null;
      putBack();
      const i = pick(ev);
      if (ev.type !== 'pointercancel' && i >= 0) onTap(i, 'drop');
      return;
    }
    if (!d || d.drag || ev.type === 'pointercancel' || pts.size) return;
    if (d.thing) { if (d.tool) onTool(d.tool); else pointed(d.thing, true); return; }
    const i = pick(ev);
    if (i >= 0) onTap(i, d.type);
  };
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener('pointerleave', (ev) => { if (ev.pointerType === 'mouse' && !pts.size) onHover(-1); });
  canvas.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    const px = ev.deltaMode === 1 ? ev.deltaY * 40 : ev.deltaMode === 2 ? ev.deltaY * 400 : ev.deltaY;
    zoomAt(ev.clientX, ev.clientY, Math.exp(Math.max(-200, Math.min(200, px)) * 0.0015));
  }, { passive: false });
  canvas.addEventListener('auxclick', (ev) => { if (ev.button === 1) ev.preventDefault(); });

  // ---------- the frame ----------
  function frame(dt) {
    lastDt = dt;
    clock += dt;
    for (const { g } of built.values()) {
      if (g.userData.anim) g.userData.anim(clock);
      const a = g.userData.aim;
      if (a) {
        let d = g.userData.aimYaw - a.rotation.y;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        a.rotation.y += d * Math.min(1, dt * 8);
      }
      // a new building springs up out of the ground
      const age = clock - g.userData.born;
      if (age < 0.5) { const k = Math.max(0, age / 0.5); g.scale.set(1, 0.3 + 0.7 * (1 - Math.pow(1 - k, 3)) + Math.sin(k * Math.PI) * 0.12, 1); }
      else if (g.scale.y !== 1) g.scale.set(1, 1, 1);
    }
    if (ghost) ghost.position.y = 0.02 + Math.sin(clock * 4) * 0.015;
    for (const [k, p] of pieces) {
      if (carry === k) continue;
      const lift = k === selectedTool ? 0.14 + Math.sin(clock * 3) * 0.03 : 0;
      p.g.position.y += (0.1 + lift - p.g.position.y) * Math.min(1, dt * 10);
      p.g.userData.model.rotation.y = k === selectedTool ? Math.sin(clock * 1.5) * 0.4 : 0;
    }
    for (const f of foes.values()) animate(f.body, clock * 0.5 + f.x, { moving: false, attack: 0, hurt: 0, dead: false });
    keepFlash = Math.max(0, keepFlash - dt * 2.5);
    keepLight.color.set(keepFlash > 0 ? '#ff4a3a' : '#ffb062');
    keepLight.intensity = 1.2 + Math.sin(clock * 9) * 0.12 + Math.sin(clock * 23) * 0.08 + keepFlash * 6;
    const keep = built.get(N * N - 1);
    if (keep) keep.g.position.x = wx(N - 1) + (keepFlash > 0 ? Math.sin(clock * 70) * 0.02 * keepFlash : 0);
    renderer.render(scene, camera);
  }

  return {
    canvas,
    setBoard,
    sync,
    resize,
    // true once after the view has been panned or zoomed, so the cell buttons follow it
    moved() { const m = viewMoved; viewMoved = false; return m; },
    view: () => ({ zoom, x: pan.x, z: pan.z }),
    zoomAt, panBy,
    cellRect,
    project,
    frame,
    keepHit() { keepFlash = 1; },
    setHover(i) { hover = i; refreshMarks(); },
    setArmed(i) { armedCell = i; refreshMarks(); },
    setPreview(type, range) { preview = type || null; previewRange = range || 0; refreshMarks(); },
    setTray, setLineup, setPurse, thingRect,
    layout: () => layout,
    // for tests: how much is in the scene
    count: () => ({ buildings: built.size, units: units.size, shots: shots.size, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }),
  };
}
