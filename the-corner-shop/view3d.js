/* The Corner Shop: the floor in 3D. Loaded only when the page is opened with ?3d.

   The same shop as art.js paints, built instead of drawn. Her painting is still most of
   what you see: the floorboards and the back wall with everything hanging on it are her
   painted plates (art.js hands them over as pictures), the goods on the shelves are her
   icons stood up one per thing in stock, and the pot plants are her pots. The shelves,
   counter, boxes and walls are boxes in her palette, and the people are Kenney's CC0 Mini
   Characters (the keeper is Mini Shop's shop assistant), who walk, stand and carry with
   the animations they come with. See ASSETS.md.

   Price tags, bubbles and the patience bar are not in the scene: view.js paints them on
   the 2D canvas over this one, at the points project() hands back.

     createFloor3d({ host, before, shop })  -> { render(sc), pick(nx, ny), floorPoint(nx, ny), project(x, h, y) }

   World units are floor tiles: x is the sim's x, z is the sim's y, y is up. */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js';
import { COLS, ROWS, FACINGS, STOCKROOM, ROOM_DOOR, PALLETS, DOOR, COUNTER, TILL_SPOT, PLANTS, prod } from './sim.js';
import { W, H, TW, TALL, PALETTE as C, floorPlate, wallPlate, goodImage, decorImage } from './art.js';

// ---------- constants ----------
const MODELS = 'assets/models/';
const KEEPER = 'mini-shop/character-employee';
const FOLK = ['female-a', 'female-b', 'female-c', 'female-d', 'female-e', 'male-a', 'male-b', 'male-c', 'male-d', 'male-e']
  .map((n) => 'mini-characters/character-' + n);
// which of them each sort of customer can be
const CAST = {
  kid: ['female-b', 'male-e', 'female-c'], parent: ['female-e', 'male-a'], builder: ['male-b'], pensioner: ['female-d', 'male-e'],
  student: ['female-c', 'female-a'], walker: ['male-a', 'female-e'], nurse: ['female-e', 'female-a'], driver: ['male-c'],
  tourist: ['female-b', 'male-a'], office: ['male-d', 'female-d'],
};
const TILL = 'mini-shop/cash-register';
const BASKET = 'mini-shop/shopping-basket';
const PERSON_SCALE = 2.05;        // the kit's people are about 0.7 tall; a grown-up here is about a tile and a half
const KID = 0.74;
const WALL_T = 16 / TW;           // how thick the cream walls are
const YAW = { down: 0, up: Math.PI, right: Math.PI / 2, left: -Math.PI / 2 };
const GLOW = '#7dd35a', HOVER = '#fff8e0', URGENT = '#ffcf4a';
const EYE = [10, 17.4, 21.4], LOOK = [10, 0.35, 5.3];

export async function createFloor3d(o) {
  const { host, before, shop } = o;

  // ---------- renderer, camera, light ----------
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const gl = renderer.domElement;
  gl.className = 'floor gl';
  host.insertBefore(gl, before);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(C.cobble2);
  const camera = new THREE.PerspectiveCamera(30, W / H, 1, 80);
  camera.position.set(...EYE);
  camera.lookAt(...LOOK);
  camera.updateMatrixWorld();

  scene.add(new THREE.HemisphereLight('#fff3dc', '#b08a5c', 2.25));
  // the light comes from the back left, so every shadow falls forward and to the right
  const sun = new THREE.DirectionalLight('#ffe9c4', 1.7);
  sun.position.set(4, 16, -3);
  sun.target.position.set(10.5, 0, 6.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 12, bottom: -12, near: 1, far: 40 });
  sun.shadow.radius = 5;
  scene.add(sun, sun.target);
  const bulb = new THREE.PointLight('#ffe2a0', 6, 6, 1.6);     // the stockroom's bare bulb
  bulb.position.set(2, 1.9, 2.4);
  scene.add(bulb);

  // ---------- building blocks ----------
  const mats = new Map();
  const lambert = (colour, extra) => {
    const key = colour + (extra ? JSON.stringify(extra) : '');
    if (!mats.has(key)) mats.set(key, new THREE.MeshLambertMaterial({ color: colour, ...extra }));
    return mats.get(key);
  };
  const unit = new THREE.BoxGeometry(1, 1, 1);
  // a box by its corner ranges: x0..x1, y0..y1, z0..z1
  function box(parent, colour, x0, x1, y0, y1, z0, z1, opts) {
    const m = new THREE.Mesh(unit, typeof colour === 'string' ? lambert(colour) : colour);
    m.scale.set(x1 - x0, y1 - y0, z1 - z0);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    m.castShadow = !(opts && opts.noShadow);
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  const canvasTexture = (cv) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

  // ---------- the room ----------
  const room = new THREE.Group();
  scene.add(room);
  {
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(COLS, ROWS), new THREE.MeshLambertMaterial({ map: canvasTexture(floorPlate(2)) }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(COLS / 2, 0, ROWS / 2);
    floor.receiveShadow = true;
    const street = new THREE.Mesh(new THREE.PlaneGeometry(80, 60), lambert(C.cobble));
    street.rotation.x = -Math.PI / 2;
    street.position.set(COLS / 2, -0.03, ROWS / 2);
    room.add(floor, street);
    // thick cream walls: the back one full height with her wall on its face, the sides
    // full height too, the front one low with the doorway in it
    box(room, C.wallTop, -WALL_T, COLS + WALL_T, 0, TALL.back, -WALL_T, 0, { noShadow: true });
    box(room, C.wallTop, -WALL_T, 0, 0, TALL.back, 0, ROWS + WALL_T, { noShadow: true });
    box(room, C.wallTop, COLS, COLS + WALL_T, 0, TALL.back, 0, ROWS + WALL_T, { noShadow: true });
    for (const [a, b] of [[-WALL_T, DOOR.x], [DOOR.x + DOOR.w, COLS + WALL_T]]) box(room, C.wallTop, a, b, 0, 0.3, ROWS, ROWS + WALL_T);
    box(room, '#9b7a52', DOOR.x, DOOR.x + DOOR.w, 0, 0.04, ROWS, ROWS + WALL_T, { noShadow: true });
    // the stockroom: a side wall cut low enough to see over, and a front wall either side of its door
    const R = STOCKROOM;
    box(room, C.wallTop, R.w - WALL_T / 2, R.w + WALL_T / 2, 0, 1.15, 0, R.h - 0.45);
    for (const [a, b] of [[R.x, ROOM_DOOR.x], [ROOM_DOOR.x + ROOM_DOOR.w, R.w + WALL_T / 2]]) box(room, C.wallFace, a, b, 0, 0.7, R.h - 0.45, R.h);
    box(room, '#8a5a30', ROOM_DOOR.x + ROOM_DOOR.w, ROOM_DOOR.x + ROOM_DOOR.w + 0.09, 0, 0.95, R.h - 1.1, R.h - 0.45);
    {
      const cv = Object.assign(document.createElement('canvas'), { width: 240, height: 56 });
      const g = cv.getContext('2d');
      g.fillStyle = '#fffaf0'; g.fillRect(0, 0, 240, 56);
      g.strokeStyle = '#3b2a1b'; g.lineWidth = 6; g.strokeRect(3, 3, 234, 50);
      g.fillStyle = '#3b2a1b'; g.font = '800 30px "Baloo 2", system-ui, sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('STOCKROOM', 120, 30);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.21), new THREE.MeshBasicMaterial({ map: canvasTexture(cv) }));
      sign.position.set((R.x + ROOM_DOOR.x) / 2, 0.42, R.h + 0.005);
      room.add(sign);
    }
  }
  // her back wall, repainted now and then: the pictures arrive late, and the clock goes round
  const wallCanvas = wallPlate({ state: shop.state, day: shop.day }, 2);
  const wallTex = canvasTexture(wallCanvas);
  {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(COLS + 2 * WALL_T, TALL.back), new THREE.MeshLambertMaterial({ map: wallTex }));
    wall.position.set(COLS / 2, TALL.back / 2, 0.004);
    wall.receiveShadow = true;
    room.add(wall);
  }
  let wallAt = 0;

  // ---------- her pictures as standing cards ----------
  const card = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);      // stands on its bottom edge
  const goodMats = new Map();
  function goodMat(pid, ghost) {
    const im = goodImage(pid);
    if (!im) return null;
    const key = pid + (ghost ? ':ghost' : '');
    if (!goodMats.has(key)) {
      const t = new THREE.Texture(im); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
      goodMats.set(key, new THREE.MeshBasicMaterial(ghost
        ? { map: t, transparent: true, opacity: 0.22, depthWrite: false }
        : { map: t, alphaTest: 0.45 }));
      goodMats.get(key).userData.aspect = im.naturalWidth / im.naturalHeight;
    }
    return goodMats.get(key);
  }
  // one of a product, standing on (x, y, z), fitted into a square `size` across and leaning back a little
  function stand(parent, pid, x, y, z, size, ghost, lean) {
    const m = goodMat(pid, ghost);
    if (!m) return false;
    const a = m.userData.aspect, w = a >= 1 ? size : size * a, h = a >= 1 ? size / a : size;
    const mesh = new THREE.Mesh(card, m);
    mesh.scale.set(w, h, 1);
    mesh.position.set(x, y, z);
    mesh.rotation.x = lean === undefined ? -0.3 : lean;
    parent.add(mesh);
    return true;
  }

  // ---------- shelves ----------
  // Each facing is a frame that never changes and a `goods` group rebuilt whenever what
  // stands on it does. Goods face the front of the shop, where the camera is.
  const fixtures = FACINGS.map((f, i) => {
    const g = new THREE.Group();
    scene.add(g);
    return { f, i, g, frame: null, goods: new THREE.Group(), key: '', fitted: null };
  });
  function buildFrame(fx, fitted) {
    const { f } = fx;
    if (fx.frame) fx.g.remove(fx.frame);
    const fr = fx.frame = new THREE.Group();
    fx.g.add(fr);
    const x0 = f.x, x1 = f.x + f.w, z = f.y;
    fx.boards = [];
    if (!fitted) {
      // nothing fitted: a bare pine plinth, and the shelf's outline chalked round it
      box(fr, '#e2c08c', x0 + 0.13, x1 - 0.13, 0, 0.17, z + 0.17, z + 0.83);
      const chalk = new THREE.MeshBasicMaterial({ color: '#fff8e6', transparent: true, opacity: 0.6 });
      for (let k = 0; k < 9; k++) {
        const a = x0 + 0.08 + k * (f.w - 0.16) / 9;
        box(fr, chalk, a, a + 0.12, 0.004, 0.012, z + 0.05, z + 0.08, { noShadow: true });
        box(fr, chalk, a, a + 0.12, 0.004, 0.012, z + 0.92, z + 0.95, { noShadow: true });
      }
      for (let k = 0; k < 4; k++) {
        const b = z + 0.1 + k * 0.21;
        box(fr, chalk, x0 + 0.05, x0 + 0.08, 0.004, 0.012, b, b + 0.12, { noShadow: true });
        box(fr, chalk, x1 - 0.08, x1 - 0.05, 0.004, 0.012, b, b + 0.12, { noShadow: true });
      }
      const cx = (x0 + x1) / 2;
      box(fr, chalk, cx - 0.17, cx + 0.17, 0.171, 0.178, z + 0.47, z + 0.53, { noShadow: true });
      box(fr, chalk, cx - 0.03, cx + 0.03, 0.171, 0.178, z + 0.33, z + 0.67, { noShadow: true });
      return;
    }
    if (f.kind === 'wall') {
      const h = TALL.wall, d0 = z + 0.04, d1 = z + 0.66;
      box(fr, C.woodBack, x0 + 0.05, x1 - 0.05, 0, h, d0, d0 + 0.06);
      box(fr, C.woodDark, x0, x0 + 0.1, 0, h, d0, d1);
      box(fr, C.woodDark, x1 - 0.1, x1, 0, h, d0, d1);
      box(fr, C.woodDark, x0, x1, h - 0.1, h, d0, d1);
      for (const y of [0.08, 0.63, 1.25]) { box(fr, C.wood, x0 + 0.08, x1 - 0.08, y - 0.08, y, d0, d1); fx.boards.push({ y, z: d1 - 0.2 }); }
      fx.boards.reverse();
      fx.size = 0.5; fx.ghostAt = { y: 0.63, z: d1 - 0.2 };
    } else if (f.kind === 'gondola') {
      const h = TALL.gondola, d0 = z + 0.12, d1 = z + 0.88;
      box(fr, C.woodBack, x0 + 0.05, x1 - 0.05, 0, h, z + 0.36, z + 0.44);
      box(fr, C.woodDark, x0, x0 + 0.1, 0, h, d0, d1);
      box(fr, C.woodDark, x1 - 0.1, x1, 0, h, d0, d1);
      box(fr, C.woodLight, x0, x1, h - 0.09, h, d0, d1);
      for (const y of [0.08, 0.68]) { box(fr, C.wood, x0 + 0.08, x1 - 0.08, y - 0.08, y, d0, d1); fx.boards.push({ y, z: d1 - 0.18 }); }
      fx.boards.reverse();
      fx.size = 0.5; fx.ghostAt = { y: 0.68, z: d1 - 0.18 };
    } else {
      // a produce stand: two tiers of straw-lined crate, the back one a step up
      const lo = 0.42, hi = 0.8;
      box(fr, C.crateDark, x0 + 0.04, x1 - 0.04, 0, lo, z + 0.5, z + 0.96);
      box(fr, C.crateDark, x0 + 0.04, x1 - 0.04, 0, hi, z + 0.06, z + 0.5);
      for (const [y, a, b] of [[lo, z + 0.5, z + 0.96], [hi, z + 0.06, z + 0.5]]) {
        box(fr, '#e2c79a', x0 + 0.09, x1 - 0.09, y, y + 0.02, a + 0.04, b - 0.04, { noShadow: true });
        box(fr, C.crate, x0 + 0.04, x1 - 0.04, y - 0.02, y + 0.1, b - 0.05, b);
        box(fr, C.crate, x0 + 0.04, x0 + 0.09, y - 0.02, y + 0.1, a, b);
        box(fr, C.crate, x1 - 0.09, x1 - 0.04, y - 0.02, y + 0.1, a, b);
        box(fr, C.crate, (x0 + x1) / 2 - 0.03, (x0 + x1) / 2 + 0.03, y - 0.02, y + 0.1, a, b);
      }
      fx.boards = [{ y: hi + 0.02, z: z + 0.3 }, { y: lo + 0.02, z: z + 0.72 }];
      fx.size = 0.42; fx.ghostAt = fx.boards[0];
    }
    fr.add(fx.goods);
  }
  function stockFixture(fx, st) {
    const pid = st.slots[fx.i], fitted = pid !== false;
    if (fx.fitted !== fitted) { fx.fitted = fitted; fx.key = ''; buildFrame(fx, fitted); }
    if (!fitted) return;
    const n = pid ? st.stock[fx.i] : 0, loaded = pid ? !!goodImage(pid) : true;
    const key = pid + '|' + n + '|' + loaded;
    if (key === fx.key) return;
    fx.key = key;
    fx.goods.clear();
    if (!pid || !loaded) return;
    const { f } = fx, cap = prod(pid).cap;
    if (!n) { stand(fx.goods, pid, f.x + f.w / 2, fx.ghostAt.y, fx.ghostAt.z, fx.size, true); return; }
    const per = Math.ceil(cap / fx.boards.length), step = (f.w - 0.36) / per, size = Math.min(fx.size, step * 1.3);
    let k = 0;
    for (const b of fx.boards) for (let j = 0; j < per && k < n; j++, k++) stand(fx.goods, pid, f.x + 0.18 + step * (j + 0.5), b.y, b.z, size);
  }

  // ---------- the stockroom's boxes ----------
  const slotAt = (k) => { const [c, r] = PALLETS[k >> 1].at; return { x: c + 0.27 + (k & 1) * 0.47, z: r + 0.56 }; };
  const stacks = PALLETS.flatMap((p, i) => [0, 1].map((side) => {
    const g = new THREE.Group();
    scene.add(g);
    return { k: i * 2 + side, g, key: '' };
  }));
  function stockStack(s, cr) {
    const boxes = cr ? Math.min(3, Math.ceil(cr.q / prod(cr.pid).box)) : 0;
    const key = cr ? cr.pid + '|' + boxes + '|' + !!goodImage(cr.pid) : '';
    if (key === s.key) return;
    s.key = key; s.boxes = boxes;
    s.g.clear();
    if (!cr) return;      // an empty pallet is not drawn: it read as a box
    const { x, z } = slotAt(s.k);
    box(s.g, '#a77b47', x - 0.23, x + 0.23, 0, 0.07, z - 0.24, z + 0.24);
    for (let b = 0; b < boxes; b++) {
      const y = 0.07 + b * 0.3;
      box(s.g, C.crateDark, x - 0.2, x + 0.2, y, y + 0.29, z - 0.2, z + 0.2);
      box(s.g, C.crate, x - 0.205, x + 0.205, y + 0.22, y + 0.3, z - 0.205, z + 0.205);
    }
    const top = 0.07 + boxes * 0.3;
    stand(s.g, cr.pid, x, top - 0.27, z + 0.208, 0.26, false, 0);
    stand(s.g, cr.pid, x, top + 0.005, z + 0.12, 0.3, false, -Math.PI / 2);
  }

  // ---------- the counter ----------
  const scanLine = new THREE.MeshBasicMaterial({ color: '#e0453a' });
  {
    const c = COUNTER, x0 = c.x, x1 = c.x + c.w, z0 = c.y + 0.06, z1 = c.y + 0.94, h = TALL.counter;
    const g = new THREE.Group();
    scene.add(g);
    box(g, C.counterFace, x0, x1, 0, h - 0.06, z0, z1);
    for (let x = x0 + 0.17; x < x1 - 0.5; x += 0.83) box(g, C.counterDark, x, x + 0.66, 0.12, h - 0.2, z1, z1 + 0.012, { noShadow: true });
    box(g, C.counterTop, x0 - 0.08, x1 + 0.08, h - 0.06, h, z0 - 0.06, z1 + 0.06);
    const ty = h, zc = (z0 + z1) / 2;
    // a jar of sweets, the belt, the scanner glass with its red line, a stack of paper bags
    const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.46, 14),
      new THREE.MeshLambertMaterial({ color: '#dcefff', transparent: true, opacity: 0.45 }));
    jar.position.set(x0 + 0.42, ty + 0.23, zc);
    g.add(jar);
    ['#e0574f', '#f0b429', '#6cbf6a', '#4f9de0', '#e0574f', '#f0b429', '#6cbf6a'].forEach((col, k) => {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), lambert(col));
      s.position.set(x0 + 0.42 + Math.cos(k * 2.4) * 0.09, ty + 0.07 + (k % 3) * 0.085, zc + Math.sin(k * 2.4) * 0.09);
      g.add(s);
    });
    box(g, '#3c3a3a', x0 + 0.83, x0 + 2.5, ty, ty + 0.025, zc - 0.17, zc + 0.17, { noShadow: true });
    for (let x = x0 + 0.92; x < x0 + 2.45; x += 0.17) box(g, '#555555', x, x + 0.04, ty + 0.025, ty + 0.03, zc - 0.15, zc + 0.15, { noShadow: true });
    box(g, '#25303a', x0 + 2.58, x0 + 3.12, ty, ty + 0.03, zc - 0.18, zc + 0.18, { noShadow: true });
    box(g, scanLine, x0 + 2.62, x0 + 3.08, ty + 0.03, ty + 0.036, zc - 0.02, zc + 0.02, { noShadow: true });
    box(g, '#c9a26a', x1 - 0.62, x1 - 0.2, ty, ty + 0.34, zc - 0.13, zc + 0.13);
    g.userData.tillAt = [TILL_SPOT[0], ty, zc];
    scene.userData.counter = g;
  }

  // ---------- her pot plants ----------
  const plants = PLANTS.map(([x, y], k) => ({ id: k === 1 ? 'fern' : 'fig', x: x + 0.5, z: y + 0.85, mesh: null }));
  function growPlants() {
    for (const p of plants) {
      if (p.mesh) continue;
      const im = decorImage(p.id);
      if (!im) continue;
      const t = new THREE.Texture(im); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
      const h = p.id === 'fig' ? 66 / TW : 48 / TW;
      p.mesh = new THREE.Mesh(card, new THREE.MeshBasicMaterial({ map: t, alphaTest: 0.4 }));
      p.mesh.scale.set(h * im.naturalWidth / im.naturalHeight, h, 1);
      p.mesh.position.set(p.x, 0, p.z);
      p.mesh.rotation.x = -0.35;
      scene.add(p.mesh);
    }
  }

  // ---------- highlights ----------
  // A see-through shell round whatever a tap would work: green and pulsing where a box can
  // go, yellow on the till when someone is waiting, pale under the pointer.
  const shells = [];
  function shell(x0, x1, y0, y1, z0, z1) {
    const m = new THREE.Mesh(unit, new THREE.MeshBasicMaterial({ color: GLOW, transparent: true, opacity: 0.3, depthWrite: false }));
    m.scale.set(x1 - x0, y1 - y0, z1 - z0);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    m.visible = false; m.renderOrder = 3;
    scene.add(m);
    shells.push(m);
    return m;
  }
  const light = (m, colour, t) => {
    m.visible = !!colour;
    if (!colour) return;
    m.material.color.set(colour);
    m.material.opacity = colour === HOVER ? 0.26 : 0.2 + 0.16 * (0.5 + 0.5 * Math.sin(t * 6));
  };
  const reach = (f) => (f.kind === 'wall' ? [f.y, f.y + 0.7, TALL.wall] : f.kind === 'gondola' ? [f.y + 0.08, f.y + 0.92, TALL.gondola] : [f.y + 0.02, f.y + 0.98, TALL.table]);
  const facingShells = FACINGS.map((f) => { const [a, b, h] = reach(f); return shell(f.x - 0.04, f.x + f.w + 0.04, 0, h + 0.05, a - 0.04, b + 0.04); });
  const slotShells = stacks.map((s) => { const { x, z } = slotAt(s.k); return shell(x - 0.24, x + 0.24, 0, 1, z - 0.25, z + 0.25); });
  const tillShell = shell(COUNTER.x - 0.1, COUNTER.x + COUNTER.w + 0.1, 0, TALL.counter + 0.08, COUNTER.y, COUNTER.y + 1);
  const target = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.25, 28),
    new THREE.MeshBasicMaterial({ color: '#fffaeb', transparent: true, opacity: 0.85, depthWrite: false }));
  target.rotation.x = -Math.PI / 2;
  target.visible = false;
  scene.add(target);

  // ---------- what a tap lands on ----------
  // Invisible boxes, never added to the scene: one per facing, per pallet side, the counter
  // and the stockroom's floor. The nearest one the ray meets is what was tapped.
  const pickables = [];
  function pickBox(hit, x0, x1, y0, y1, z0, z1) {
    const m = new THREE.Mesh(unit);
    m.scale.set(x1 - x0, y1 - y0, z1 - z0);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    m.updateMatrixWorld();
    m.userData.hit = hit;
    pickables.push(m);
  }
  FACINGS.forEach((f, i) => { const [a, b, h] = reach(f); pickBox({ facing: i }, f.x, f.x + f.w, 0, h, a, b); });
  stacks.forEach((s) => { const { x, z } = slotAt(s.k); pickBox({ slot: s.k }, x - 0.235, x + 0.235, 0, 1.05, z - 0.26, z + 0.26); });
  pickBox({ till: true }, COUNTER.x, COUNTER.x + COUNTER.w, 0, TALL.counter + 0.3, COUNTER.y, COUNTER.y + 1);
  pickBox({ room: true }, STOCKROOM.x, STOCKROOM.x + STOCKROOM.w, -0.02, 0.01, STOCKROOM.y, STOCKROOM.y + STOCKROOM.h);
  const ray = new THREE.Raycaster();
  const aimRay = (nx, ny) => ray.setFromCamera(new THREE.Vector2(nx * 2 - 1, 1 - ny * 2), camera);
  function pick(nx, ny) {
    aimRay(nx, ny);
    const hits = ray.intersectObjects(pickables, false);
    return hits.length ? hits[0].object.userData.hit : null;
  }
  const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), spot = new THREE.Vector3();
  function floorPoint(nx, ny) {
    aimRay(nx, ny);
    return ray.ray.intersectPlane(floorPlane, spot) ? { x: spot.x, y: spot.z } : null;
  }
  const v = new THREE.Vector3();
  function project(x, height, y) {
    v.set(x, height, y).project(camera);
    return { x: v.x * 0.5 + 0.5, y: 0.5 - v.y * 0.5 };
  }

  // ---------- models ----------
  const loader = new GLTFLoader();
  const models = {};
  await Promise.all([KEEPER, ...FOLK, TILL, BASKET].map(async (name) => {
    try {
      const g = await loader.loadAsync(MODELS + name + '.glb');
      g.scene.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; } });
      models[name] = g;
    } catch (e) { /* a missing model leaves a stand-in, never a crash */ }
  }));
  if (models[TILL]) {
    const till = models[TILL].scene.clone();
    const [x, y, z] = scene.userData.counter.userData.tillAt;
    till.scale.setScalar(0.72);
    till.position.set(x, y, z);
    scene.userData.counter.add(till);
  }

  // Carrying while walking: the walk's legs under the arms of the kit's "holding" pose.
  function carryWalk(clips) {
    const walk = THREE.AnimationClip.findByName(clips, 'walk'), hold = THREE.AnimationClip.findByName(clips, 'holding-both');
    if (!walk || !hold) return null;
    const arms = (t) => /^(arm|torso|head)/.test(t.name);
    return new THREE.AnimationClip('carry-walk', walk.duration, [...walk.tracks.filter((t) => !arms(t)), ...hold.tracks.filter(arms)]);
  }
  function makePerson(name, small) {
    const src = models[name];
    const g = new THREE.Group();
    scene.add(g);
    const p = { g, mixer: null, acts: {}, now: '', yaw: 0, carry: new THREE.Group(), basket: new THREE.Group(), carryKey: '', basketKey: '' };
    const s = PERSON_SCALE * (small ? KID : 1);
    if (src) {
      const body = cloneRig(src.scene);
      body.scale.setScalar(s);
      g.add(body);
      p.mixer = new THREE.AnimationMixer(body);
      const clips = src.animations.slice();
      const cw = carryWalk(clips);
      if (cw) clips.push(cw);
      for (const want of ['idle', 'walk', 'holding-both', 'carry-walk']) {
        const clip = THREE.AnimationClip.findByName(clips, want);
        if (clip) p.acts[want] = p.mixer.clipAction(clip);
      }
    } else {
      // no model: a peg in an apron, so the game still plays
      box(g, '#f3ead6', -0.2, 0.2, 0, 1.0 * s / 2, -0.14, 0.14);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), lambert('#f2c193'));
      head.position.y = 1.0 * s / 2 + 0.2;
      g.add(head);
    }
    p.height = 0.7 * s;
    p.carry.position.set(0, p.height * 0.5, 0.2 * s);
    p.basket.position.set(0.21 * s, p.height * 0.3, 0.06 * s);
    g.add(p.carry, p.basket);
    return p;
  }
  function pose(p, name, dt) {
    if (!p.mixer) return;
    if (!p.acts[name]) name = p.acts.idle ? 'idle' : Object.keys(p.acts)[0];
    if (name && p.now !== name) {
      const next = p.acts[name], prev = p.acts[p.now];
      next.reset().setEffectiveWeight(1).fadeIn(0.14).play();
      if (prev) prev.fadeOut(0.14);
      p.now = name;
    }
    p.mixer.update(dt);
  }
  function turn(p, dir, dt) {
    const want = YAW[dir] === undefined ? 0 : YAW[dir];
    let d = want - p.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    p.yaw += d * Math.min(1, dt * 14);
    p.g.rotation.y = p.yaw;
  }
  // the box in the keeper's arms, with what is in it painted on the front and the lid
  function holdBox(p, pid) {
    const key = pid ? pid + '|' + !!goodImage(pid) : '';
    if (key === p.carryKey) return;
    p.carryKey = key;
    p.carry.clear();
    if (!pid) return;
    box(p.carry, C.crateDark, -0.25, 0.25, 0, 0.36, 0, 0.42);
    box(p.carry, C.crate, -0.26, 0.26, 0.27, 0.37, -0.01, 0.43);
    stand(p.carry, pid, 0, 0.03, 0.435, 0.3, false, 0);
    stand(p.carry, pid, 0, 0.375, 0.36, 0.32, false, -Math.PI / 2);
  }
  // a customer's basket, with the last thing they picked up showing over its rim
  function holdBasket(p, ids) {
    const key = ids.length ? ids.length + '|' + ids[ids.length - 1] + '|' + !!goodImage(ids[ids.length - 1]) : '';
    if (key === p.basketKey) return;
    p.basketKey = key;
    p.basket.clear();
    if (!ids.length) return;
    if (models[BASKET]) { const b = models[BASKET].scene.clone(); b.scale.setScalar(1.25); p.basket.add(b); }
    else box(p.basket, '#c9a26a', -0.18, 0.18, 0, 0.22, -0.14, 0.14);
    ids.slice(-3).forEach((pid, k) => stand(p.basket, pid, (k - (Math.min(3, ids.length) - 1) / 2) * 0.13, 0.12, 0.02 + k * 0.02, 0.24, false, -0.15));
  }
  function makeDog() {
    const g = new THREE.Group();
    const coat = '#9a6a3c';
    box(g, coat, -0.19, 0.19, 0.12, 0.3, -0.09, 0.09);
    box(g, coat, 0.14, 0.36, 0.22, 0.42, -0.1, 0.1);
    box(g, '#6e4826', 0.14, 0.2, 0.36, 0.5, -0.1, -0.04);
    box(g, '#6e4826', 0.14, 0.2, 0.36, 0.5, 0.04, 0.1);
    for (const [x, z] of [[-0.15, -0.07], [-0.15, 0.07], [0.12, -0.07], [0.12, 0.07]]) box(g, '#6e4826', x - 0.03, x + 0.03, 0, 0.13, z - 0.03, z + 0.03);
    box(g, coat, -0.26, -0.19, 0.24, 0.38, -0.025, 0.025);
    scene.add(g);
    return g;
  }

  const keeper = makePerson(KEEPER, false);
  keeper.yaw = Math.PI;
  const crowd = new Map();         // 'day:id' -> a customer's model
  const folkFor = (c) => {
    const list = (CAST[c.persona && c.persona.id] || []).map((n) => 'mini-characters/character-' + n).filter((n) => models[n]);
    const from = list.length ? list : FOLK.filter((n) => models[n]);
    return from.length ? from[(c.id || 0) % from.length] : '';
  };

  // ---------- the frame ----------
  let last = performance.now();
  function fitTo() {
    if (gl.width !== before.width || gl.height !== before.height) renderer.setSize(before.width, before.height, false);
  }
  function render(sc) {
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    fitTo();
    const st = sc.state;

    if (now - wallAt > 1500) { wallAt = now; wallPlate(sc, 2, wallCanvas); wallTex.needsUpdate = true; growPlants(); }
    for (const fx of fixtures) stockFixture(fx, st);
    const bySlot = new Map(sc.crates.map((cr) => [cr.slot, cr]));
    for (const s of stacks) stockStack(s, bySlot.get(s.k));
    scanLine.color.set(sc.flash > 0 ? '#ffb39a' : '#e0453a');

    // highlights
    const glow = sc.glow || {}, hover = sc.hover || {};
    facingShells.forEach((m, i) => light(m, glow.facings && glow.facings.includes(i) ? GLOW : hover.facing === i ? HOVER : null, sc.t));
    stacks.forEach((s, n) => {
      const cr = bySlot.get(s.k), m = slotShells[n];
      const free = sc.freeSlots && sc.freeSlots.includes(s.k);
      const colour = cr && glow.crates && glow.crates.includes(cr.pid) ? GLOW
        : hover.slot === s.k && (free || (cr && (!st.carry || st.carry.pid === cr.pid))) ? HOVER
          : free ? GLOW : null;
      light(m, colour, sc.t);
      if (colour) { const top = cr ? 0.12 + s.boxes * 0.3 : 0.5; m.scale.y = top; m.position.y = top / 2; }
    });
    light(tillShell, glow.till ? URGENT : hover.till ? HOVER : null, sc.t);
    target.visible = !!sc.target;
    if (sc.target) target.position.set(sc.target[0], 0.02, sc.target[1]);

    // the keeper
    const k = sc.keeper, carrying = st.carry ? st.carry.pid : null;
    keeper.g.position.set(k.x, 0, k.y);
    turn(keeper, k.dir, dt);
    holdBox(keeper, carrying);
    pose(keeper, k.moving ? (carrying ? 'carry-walk' : 'walk') : carrying ? 'holding-both' : 'idle', dt);

    // the customers
    const seen = new Set();
    for (const c of sc.day ? sc.day.people : []) {
      const key = st.day + ':' + c.id;
      seen.add(key);
      let p = crowd.get(key);
      if (!p) {
        p = makePerson(folkFor(c), !!c.look.small);
        p.yaw = YAW[c.dir] || 0;
        if (c.look.dog) p.dog = makeDog();
        crowd.set(key, p);
      }
      p.g.position.set(c.x, 0, c.y);
      turn(p, c.dir, dt);
      holdBasket(p, c.basket.map((b) => b.p.id));
      pose(p, c.moving ? 'walk' : 'idle', dt);
      if (p.dog) {
        p.dog.position.set(c.x - Math.cos(p.yaw) * 0.45 - Math.sin(p.yaw) * 0.25, c.moving ? Math.abs(Math.sin(c.stride * 6)) * 0.04 : 0, c.y + Math.sin(p.yaw) * 0.45 - Math.cos(p.yaw) * 0.25);
        p.dog.rotation.y = p.yaw - Math.PI / 2;
      }
    }
    for (const [key, p] of crowd) {
      if (seen.has(key)) continue;
      scene.remove(p.g);
      if (p.dog) scene.remove(p.dog);
      crowd.delete(key);
    }

    renderer.render(scene, camera);
  }

  growPlants();
  return { render, pick, floorPoint, project, three: { scene, camera, renderer, models } };
}
