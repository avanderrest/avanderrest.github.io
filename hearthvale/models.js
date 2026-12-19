/* Hearthvale: every mesh, built in code from boxes and cylinders (no image files). The map —
   the ground, the lake and its bed, the shore, the trees and rocks, the haze past the ends —
   is the old Reedwater's: chunky low-poly, flat-shaded, baked per layer into one
   vertex-coloured mesh. The buildings, furniture, plots, animals and people are Hearthvale's:
   walls in instanced batches with each wall's upper rows kept apart, gable and thatch roofs,
   peg people 1.75 tall. The skiff is the old Reedwater's boat, plain — no oars, no sitter.

   The view calls these with the sim (buildGround(w) reads w.world's fine grid) and rebuilds
   the map layers when the seed or the woods change, and the building layers on 'layout'. */

import * as THREE from 'three';
import {
  CELL, GW, GH, WALL_H, WALL_T, DOOR_W, ROOMS, PLOTS, LOOKS, HAIR, SKIN, sideAngle,
} from './pieces.js';
import { FW, FH } from './world.js';

// ---------- constants ----------
export const PAL = {
  sky: '#bfe0ef', skyNight: '#1c2440', fog: '#cfe2e8',
  grass: '#86ad5a', grass2: '#7aa352', grass3: '#93b866', meadow: '#a3bf63', sand: '#dcc79a', sand2: '#cdb684',
  path: '#b99a6b', soil: '#5b4430', soil2: '#6d5a40', lakebed: '#5d6b4f',
  water: '#3f7f95', water2: '#4a8ea4', waterDeep: '#2c5f74',
  trunk: '#6e4a30', bark: '#5a3c27', pine: '#2f5e3c', pine2: '#3b6e45', oak: '#5f8f3e', oak2: '#4f7d36', oak3: '#6f9c45',
  birch: '#e9e4d6', birchMark: '#3a3530', birchLeaf: '#a5bf55', birchLeaf2: '#c2c95d', stump: '#9a6b3e', logEnd: '#d8b07a',
  rock: '#9a9890', rock2: '#85837c', moss: '#6f8f45', mark: '#e2544a',
  wood: '#8a5233', woodLight: '#b98552', woodDark: '#5d3a22', iron: '#3a3d42', brass: '#c9a13a',
  linen: '#efe8d6', cloth: '#b4372f', glass: '#a7cfe0', glow: '#ffcf6e', flame: '#ffb347',
  wheat: '#e3c25a', crop: '#6fb84a', straw: '#e8cf7a', wool: '#f4f1ea', cowBlack: '#2b2b2e',
  legs: '#5b4636', shoe: '#2f2a26', belt: '#6b4a2e',
};
// how each kind of room reads: wall colour(s), floor, roof — Hearthvale's plaster and planks
export const LOOK = {
  home: { wall: ['#efe4c8', '#e8dcbc'], trim: '#7a4a2a', floor: '#c99a62', floor2: '#bf8f58', roof: '#b4533a', roof2: '#9e4530', brick: 4 },
  work: { wall: ['#c8a46e', '#b8925c'], trim: '#5d3a22', floor: '#a7a39a', floor2: '#9b978e', roof: '#e0c06a', roof2: '#cfae58', brick: 4 },
  castle: { wall: ['#a7adb2', '#9aa1a7'], trim: '#5d636a', floor: '#8e9399', floor2: '#858a90', roof: '#7d838a', roof2: '#6e747a', brick: 1 },
};
const BH = 0.375;                         // a row of bricks: 8 rows to a storey
export const ROWS = Math.round(WALL_H / BH);
export const KNEE = 2;                    // rows left standing when a wall is cut away
const GAP = 0.04;
const DOOR_ROWS = 6, WIN_ROWS = [3, 5], WIN_W = 1.2;
const WATER_Y = -0.04;                    // world.js's WATER_Y, where the surface sits

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
const CYL6 = new THREE.CylinderGeometry(0.5, 0.5, 1, 6);
const SPH = new THREE.SphereGeometry(0.5, 10, 8);
const CONE = new THREE.ConeGeometry(0.5, 1, 7);
const DODE = new THREE.DodecahedronGeometry(0.5, 0);
const mats = new Map();
export function mat(color, extra) {
  const key = color + (extra ? JSON.stringify(extra) : '');
  if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, flatShading: true, ...(extra || {}) }));
  return mats.get(key);
}
const bakedMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, flatShading: true });
const hash = (a, b, c = 0) => { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 2147483647)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const vary = (hex, k) => { const c = new THREE.Color(hex); c.offsetHSL(0, 0, (k - 0.5) * 0.06); return c; };
const shade = (hex, k) => { const c = new THREE.Color(hex); c.offsetHSL(0, 0, k); return '#' + c.getHexString(); };

function part(g, geo, color, x, y, z, sx, sy, sz, extra) {
  const m = new THREE.Mesh(geo, mat(color, extra));
  m.position.set(x, y, z); m.scale.set(sx, sy, sz);
  m.castShadow = true; m.receiveShadow = true;
  g.add(m);
  return m;
}
const box = (g, color, x, y, z, sx, sy, sz, extra) => part(g, BOX, color, x, y, z, sx, sy, sz, extra);
const cyl = (g, color, x, y, z, sx, sy, sz, extra) => part(g, CYL, color, x, y, z, sx, sy, sz, extra);
const ball = (g, color, x, y, z, sx, sy, sz) => part(g, SPH, color, x, y, z, sx, sy, sz);
// a log lying along x, of length L
function log(g, c, x, y, z, L, r, rotY = 0) {
  const m = part(g, CYL, c, x, y, z, r * 2, L, r * 2);
  m.rotation.set(0, rotY, Math.PI / 2, 'YXZ');
  return m;
}

// ---------- baking ----------
// Merge every mesh under g (deep) into one vertex-coloured mesh: four hundred trees cost one
// draw call.
export function bake(g, shadow = true) {
  g.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(g.matrixWorld).invert();
  const parts = [];
  g.traverse((m) => { if (m.isMesh && !m.material.transparent) parts.push(m); });
  if (!parts.length) return g;
  let n = 0;
  const geos = [];
  const mm = new THREE.Matrix4();
  for (const m of parts) {
    mm.multiplyMatrices(inv, m.matrixWorld);
    const geo = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(mm);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    geos.push([geo, m.material.color]); n += geo.attributes.position.count;
  }
  for (const m of parts) m.parent.remove(m);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const [geo, c] of geos) {
    const cnt = geo.attributes.position.count;
    pos.set(geo.attributes.position.array, o * 3); nor.set(geo.attributes.normal.array, o * 3);
    for (let k = 0; k < cnt; k++) { col[(o + k) * 3] = c.r; col[(o + k) * 3 + 1] = c.g; col[(o + k) * 3 + 2] = c.b; }
    o += cnt; geo.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(col, 3));
  merged.computeBoundingSphere();
  const mesh = new THREE.Mesh(merged, bakedMat);
  mesh.castShadow = shadow; mesh.receiveShadow = true;
  g.add(mesh);
  return g;
}
function prune(g) { for (const c of [...g.children]) { if (c.isGroup) { prune(c); if (!c.children.length) g.remove(c); } } return g; }

// ---------- batches (Hearthvale's) ----------
// Many copies of one shape in one draw call. Each copy has an owner and a flag for whether
// it is above knee height, so a whole wall's upper rows can be hidden at once.
class Batch {
  constructor(geometry, material) { this.geometry = geometry; this.material = material; this.items = []; this.upper = new Map(); }
  add(owner, m, color, upper = false) {
    const i = this.items.length;
    this.items.push({ m: m.clone(), color });
    if (upper && owner != null) { if (!this.upper.has(owner)) this.upper.set(owner, []); this.upper.get(owner).push(i); }
    return i;
  }
  build() {
    const mesh = new THREE.InstancedMesh(this.geometry, this.material, Math.max(1, this.items.length));
    mesh.castShadow = mesh.receiveShadow = true;
    const c = new THREE.Color();
    this.items.forEach((it, i) => { mesh.setMatrixAt(i, it.m); mesh.setColorAt(i, it.color instanceof THREE.Color ? it.color : c.set(it.color)); });
    mesh.count = this.items.length;
    mesh.frustumCulled = false;
    this.mesh = mesh;
    this.cut = new Set();
    return mesh;
  }
  cutAway(owner, on) {
    const list = this.upper.get(owner);
    if (!list || this.cut.has(owner) === on) return;
    if (on) this.cut.add(owner); else this.cut.delete(owner);
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const i of list) this.mesh.setMatrixAt(i, on ? zero : this.items[i].m);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V3 = new THREE.Vector3(), S3 = new THREE.Vector3();
const mtx = (x, y, z, sx, sy, sz, ry = 0) => { Q.setFromAxisAngle(V3.set(0, 1, 0), ry); return M.compose(new THREE.Vector3(x, y, z), Q, S3.set(sx, sy, sz)); };

// ---------- the map: ground, lake, haze ----------
// where the channel leaves the map at each end: the z range of water in the end columns
export function channelEnds(world) {
  const span = (x) => { let a = FH, b = 0; for (let z = 0; z < FH; z++) if (world.landFine[z * FW + x] !== 1) { a = Math.min(a, z); b = Math.max(b, z + 1); } return a < b ? [a, b] : [FH / 2, FH / 2]; };
  return { west: span(0), east: span(FW - 1) };
}

// The land itself: a fine mesh whose vertices sit on the ground (y 0) or on the lake bed,
// coloured sand at the shore and bed under the water; then the land beyond the map as four
// slabs that leave the channel open, a dark wood all round, and a lakebed floor under it all.
export function buildGround(w) {
  const world = w.world;
  const g = new THREE.Group();
  const vx = FW + 1, vz = FH + 1;
  const pos = new Float32Array(vx * vz * 3), col = new Float32Array(vx * vz * 3);
  const c = new THREE.Color(), cB = new THREE.Color();
  const cell = (x, z) => Math.max(0, Math.min(FW - 1, x)) + Math.max(0, Math.min(FH - 1, z)) * FW;
  for (let z = 0; z < vz; z++) for (let x = 0; x < vx; x++) {
    const i = z * vx + x;
    // height: land at 0, water down its bed, eased across the bank
    let y = 0, wet = 0;
    for (const [dx, dz] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
      const ci = cell(x + dx, z + dz);
      if (world.landFine[ci] !== 1) { wet++; y += world.bedY(x + dx + 0.5, z + dz + 0.5); }
    }
    pos[i * 3] = x; pos[i * 3 + 1] = wet ? y / 4 : 0; pos[i * 3 + 2] = z;
    // colour from the same four cells
    let sand = 0;
    for (const [dx, dz] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
      const ci = cell(x + dx, z + dz);
      if (world.landFine[ci] === 1 && world.landDist[ci] <= 1.5) sand++;
    }
    const k = hash(x, z, 3), n2 = hash(Math.floor(x / 9), Math.floor(z / 9), 9);
    if (wet === 4) {
      const ci = cell(x, z), d = Math.min(1, world.waterDist[ci] / 3);
      c.set(PAL.sand2).lerp(cB.set(PAL.lakebed), d);
    } else if (wet > 0) c.set(PAL.sand);
    else if (sand >= 2) c.set(PAL.sand).lerp(cB.set(PAL.grass), 0.25);
    else {
      c.set(PAL.grass2).lerp(cB.set(PAL.grass), Math.min(1, n2 * 1.6)).lerp(cB.set(PAL.meadow), Math.max(0, n2 - 0.55) * 2);
      c.offsetHSL(0, 0, (k - 0.5) * 0.025);
    }
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  const index = [];
  for (let z = 0; z < FH; z++) for (let x = 0; x < FW; x++) {
    const a = z * vx + x, b = a + 1, d = a + vx, e = d + 1;
    index.push(a, d, b, b, d, e);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }));
  ground.receiveShadow = true;
  ground.name = 'ground';
  g.add(ground);
  // the land beyond the map, except where the channel runs on past both ends into the haze
  const ends = channelEnds(world);
  const FAR = 260;
  const outer = new THREE.MeshStandardMaterial({ color: PAL.grass2, roughness: 1 });
  const slab = (x0, z0, x1, z1) => {
    if (x1 <= x0 || z1 <= z0) return;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), outer);
    m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, 0.02, (z0 + z1) / 2); m.receiveShadow = true;
    g.add(m);
  };
  slab(-FAR, -FAR, FW + FAR, 0.3); slab(-FAR, FH - 0.3, FW + FAR, FH + FAR);
  slab(-FAR, 0, 0.3, ends.west[0]); slab(-FAR, ends.west[1], 0.3, FH);
  slab(FW - 0.3, 0, FW + FAR, ends.east[0]); slab(FW - 0.3, ends.east[1], FW + FAR, FH);
  const fill = new THREE.Mesh(new THREE.PlaneGeometry(FW + 2 * FAR, FH + 2 * FAR), new THREE.MeshStandardMaterial({ color: PAL.lakebed, roughness: 1 }));
  fill.rotation.x = -Math.PI / 2; fill.position.set(FW / 2, -2.6, FH / 2);
  g.add(fill);
  // a dark wood all round, outside the map, leaving the channel open
  const ring = new THREE.Group();
  for (let i = 0; i < 420; i++) {
    const a = hash(i, 1) * Math.PI * 2, r = 0.5 + hash(i, 2) * 0.35;
    const x = FW / 2 + Math.cos(a) * (FW / 2 + 4 + r * 40), z = FH / 2 + Math.sin(a) * (FH / 2 + 4 + r * 40);
    if (x > -1 && x < FW + 1 && z > -1 && z < FH + 1) continue;
    if ((x < 0 && z > ends.west[0] - 3 && z < ends.west[1] + 3) || (x > FW && z > ends.east[0] - 3 && z < ends.east[1] + 3)) continue;
    const t = tree({ sp: hash(i, 3) < 0.6 ? 'pine' : 'oak', s: 1 + hash(i, 4) * 0.5 }, i);
    t.position.set(x, 0.02, z);
    ring.add(t);
  }
  g.add(bake(ring));
  return g;
}

// The lake's surface: a tinted plane over the water and on past the ends of the channel, with
// a scrolling shimmer drawn onto a canvas texture.
export function buildWater(w) {
  const world = w.world;
  const g = new THREE.Group();
  let x0 = FW, z0 = FH, x1 = 0, z1 = 0;
  for (let z = 0; z < FH; z++) for (let x = 0; x < FW; x++) if (world.landFine[z * FW + x] !== 1) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x + 1); z1 = Math.max(z1, z + 1); }
  if (x1 <= x0) return g;                     // no water at all (never, but be safe)
  x0 -= 3; z0 -= 3; x1 += 3; z1 += 3;
  if (x0 <= 0) x0 = -260;
  if (x1 >= FW) x1 = FW + 260;
  const LW = x1 - x0, LD = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const water = new THREE.Mesh(new THREE.PlaneGeometry(LW, LD, 1, 1),
    new THREE.MeshStandardMaterial({ color: PAL.water, transparent: true, opacity: 0.8, roughness: 0.55, metalness: 0 }));
  water.rotation.x = -Math.PI / 2; water.position.set(cx, WATER_Y, cz);
  water.name = 'water';
  g.add(water);
  const cv = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (cv) {
    cv.width = cv.height = 256;
    const x = cv.getContext('2d');
    x.clearRect(0, 0, 256, 256);
    for (let i = 0; i < 70; i++) {
      const px = hash(i, 5) * 256, py = hash(i, 6) * 256, L = 8 + hash(i, 7) * 26;
      x.strokeStyle = `rgba(255,255,255,${0.25 + hash(i, 8) * 0.4})`;
      x.lineWidth = 1.2; x.lineCap = 'round';
      x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + L / 2, py - 2, px + L, py); x.stroke();
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(LW / 10, LD / 10);
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(LW, LD), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.35, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2; sh.position.set(cx, WATER_Y + 0.02, cz);
    sh.name = 'shimmer';
    g.add(sh);
    g.userData.tex = tex;
  }
  g.userData.water = water;
  return g;
}

// ---------- trees and rocks (the old Reedwater's woods) ----------
export function tree(o, seed = 0) {
  const g = new THREE.Group();
  const s = o.s || 1, k = hash(seed, 11), k2 = hash(seed, 12);
  if (o.stump) {
    cyl(g, PAL.trunk, 0, 0.2, 0, 0.5, 0.4, 0.5);
    cyl(g, PAL.logEnd, 0, 0.41, 0, 0.42, 0.03, 0.42);
    return g;
  }
  if (o.sp === 'pine') {
    cyl(g, PAL.bark, 0, 0.7 * s, 0, 0.3 * s, 1.4 * s, 0.3 * s);
    const c1 = k < 0.5 ? PAL.pine : PAL.pine2;
    for (let i = 0; i < 3; i++) {
      const r = (1.9 - i * 0.5) * s, y = (1.5 + i * 1.15) * s;
      const m = part(g, CONE, i % 2 ? c1 : shade(c1, 0.03), 0, y, 0, r * 2, 1.8 * s, r * 2);
      m.rotation.y = k2 * 3 + i;
    }
  } else if (o.sp === 'birch') {
    const lean = (k - 0.5) * 0.15;
    const t = cyl(g, PAL.birch, 0, 1.3 * s, 0, 0.22 * s, 2.6 * s, 0.22 * s); t.rotation.z = lean;
    for (let i = 0; i < 4; i++) box(g, PAL.birchMark, Math.sin(lean) * -i * 0.5 * s, (0.5 + i * 0.55) * s, 0.1 * s, 0.12 * s, 0.05 * s, 0.05 * s);
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7 + k * 6;
      ball(g, i % 2 ? PAL.birchLeaf : PAL.birchLeaf2, Math.cos(a) * 0.6 * s - lean * 2, (2.7 + (i % 2) * 0.6) * s, Math.sin(a) * 0.6 * s, 1.5 * s, 1.3 * s, 1.5 * s);
    }
  } else {
    // oak: a stout trunk and a round, lumpy crown
    cyl(g, PAL.trunk, 0, 0.9 * s, 0, 0.45 * s, 1.8 * s, 0.45 * s);
    const br = cyl(g, PAL.trunk, 0.35 * s, 1.7 * s, 0, 0.2 * s, 0.9 * s, 0.2 * s); br.rotation.z = -0.6;
    const cols = [PAL.oak, PAL.oak2, PAL.oak3];
    const lumps = [[0, 2.8, 0, 2.6], [0.9, 2.4, 0.4, 1.8], [-0.8, 2.5, -0.3, 1.9], [0.2, 3.4, -0.5, 1.7], [-0.3, 2.3, 0.9, 1.6]];
    lumps.forEach(([x, y, z, r], i) => ball(g, cols[i % cols.length], x * s, y * s, z * s, r * s, r * 0.85 * s, r * s));
  }
  g.rotation.y = k * Math.PI * 2;
  return g;
}
function rock(o, seed) {
  const g = new THREE.Group();
  const s = (o.s || 1) * (0.6 + 0.4 * ((o.left || 8) / 8));
  const m = part(g, DODE, hash(seed, 1) < 0.5 ? PAL.rock : PAL.rock2, 0, 0.45 * s, 0, 1.7 * s, 1.1 * s, 1.5 * s);
  m.rotation.y = hash(seed, 2) * 3;
  part(g, DODE, PAL.rock2, 0.6 * s, 0.25 * s, 0.4 * s, 0.8 * s, 0.6 * s, 0.7 * s);
  part(g, SPH, PAL.moss, -0.1 * s, 0.95 * s, 0, 0.9 * s, 0.2 * s, 0.8 * s);
  return g;
}

// The woods and boulders from the sim's trees/rocks lists, saplings and stumps from its nature
// grid, and a red mark over anything marked for clearing.
export function buildNature(w) {
  const g = new THREE.Group();
  const N = { SAPLING: 2, STUMP: 3 };   // 1 and 4 stand for themselves in w.trees / w.rocks
  const woods = new THREE.Group();
  for (const t of w.trees) {
    const m = tree({ sp: t.kind, s: t.s }, Math.floor(t.x * 10) * 131 + Math.floor(t.z * 10));
    m.position.set(t.x, -0.05, t.z);
    woods.add(m);
  }
  for (const r of w.rocks) {
    const m = rock({ s: r.s, left: r.left }, Math.floor(r.x * 10) * 131 + Math.floor(r.z * 10));
    m.position.set(r.x, -0.05, r.z);
    woods.add(m);
  }
  for (let i = 0; i < w.nature.length; i++) {
    const n = w.nature[i];
    if (n !== N.SAPLING && n !== N.STUMP) continue;
    const x = i % FW, z = (i / FW) | 0, cx = x + 0.5, cz = z + 0.5, k = hash(x, z, 7);
    if (n === N.SAPLING) {
      const s = 0.35 + Math.min(1, (w.hp[i] || 0) / 48) * 0.5;
      cyl(woods, PAL.trunk, cx, 0.4 * s, cz, 0.16, 0.8 * s, 0.16);
      ball(woods, PAL.oak3, cx, 0.9 * s, cz, 1.0 * s, 0.8 * s, 1.0 * s);
    } else {
      cyl(woods, PAL.trunk, cx, 0.2, cz, 0.5, 0.4, 0.5);
      cyl(woods, PAL.logEnd, cx, 0.41, cz, 0.42, 0.03, 0.42);
    }
  }
  // marked for clearing
  const marks = new THREE.Group();
  for (const i of w.marks) {
    const x = i % FW, z = (i / FW) | 0;
    const n = w.nature[i];
    const hi = n === 1 ? 1.4 : n === 4 ? 1.6 : 0.8;
    box(marks, PAL.mark, x + 0.5, hi, z + 0.5, 0.5, 0.22, 0.5);
  }
  g.add(bake(woods), bake(marks, false));
  return prune(g);
}

// ---------- rooms (Hearthvale's) ----------
// Walls, floors, posts, lintels and glass for every room; returns the batches so the view can
// cut walls away by their edge key.
export function buildRooms(w, walls) {
  const g = new THREE.Group();
  const bricks = new Batch(BOX, mat('#ffffff'));
  const trims = new Batch(BOX, mat('#ffffff'));
  const glass = new Batch(BOX, mat(PAL.glass, { roughness: 0.05, transparent: true, opacity: 0.55 }));
  const floors = new Batch(BOX, mat('#ffffff'));
  const posts = new Map();
  const windows = [];
  for (const e of walls) {
    const L = LOOK[e.look];
    const rows = Math.round(ROWS * e.rise);
    if (rows <= 0) continue;
    const half = CELL / 2;
    const holes = [];
    if (e.open === 'arch') holes.push({ a: -DOOR_W / 2, b: DOOR_W / 2, r0: 0, r1: DOOR_ROWS - 1 });
    if (e.open === 'window') holes.push({ a: -WIN_W / 2, b: WIN_W / 2, r0: WIN_ROWS[0], r1: WIN_ROWS[1] });
    const bl = L.brick;
    for (let r = 0; r < rows; r++) {
      let segs = [[-half + WALL_T / 2, half - WALL_T / 2]];
      for (const h of holes) if (r >= h.r0 && r <= h.r1) segs = segs.flatMap(([a, b]) => [[a, Math.min(b, h.a)], [Math.max(a, h.b), b]].filter(([p, q]) => q - p > 0.02));
      const off = (r & 1) ? bl / 2 : 0;
      for (const [a, b] of segs) {
        for (let s = -half - off; s < b; s += bl) {
          const p = Math.max(a, s), q = Math.min(b, s + bl);
          if (q - p < 0.03) continue;
          const c = (p + q) / 2, len = q - p - GAP;
          const y = r * BH + BH / 2;
          const col = vary(L.wall[(r + Math.round(s)) & 1], hash(Math.round(c * 10), r, e.key.length + Math.round(e.mid.x + e.mid.z)));
          const m = e.vert ? mtx(e.mid.x, y, e.mid.z + c, WALL_T, BH - GAP, len) : mtx(e.mid.x + c, y, e.mid.z, len, BH - GAP, WALL_T);
          bricks.add(e.key, m, col, r >= KNEE);
        }
      }
    }
    for (const t of [-half, half]) {
      const px = e.vert ? e.mid.x : e.mid.x + t, pz = e.vert ? e.mid.z + t : e.mid.z;
      const k = px.toFixed(2) + ',' + pz.toFixed(2);
      const hgt = rows * BH + 0.05;
      if (!posts.has(k) || posts.get(k).h < hgt) posts.set(k, { x: px, z: pz, h: hgt, col: L.trim, key: e.key });
    }
    if (rows >= ROWS) {
      if (e.open === 'arch') {
        const y = DOOR_ROWS * BH + 0.04;
        trims.add(e.key, e.vert ? mtx(e.mid.x, y, e.mid.z, WALL_T + 0.12, 0.12, DOOR_W + 0.3) : mtx(e.mid.x, y, e.mid.z, DOOR_W + 0.3, 0.12, WALL_T + 0.12), L.trim, true);
      }
      if (e.open === 'window') {
        const y0 = WIN_ROWS[0] * BH, y1 = (WIN_ROWS[1] + 1) * BH, ym = (y0 + y1) / 2;
        glass.add(e.key, e.vert ? mtx(e.mid.x, ym, e.mid.z, 0.06, y1 - y0, WIN_W) : mtx(e.mid.x, ym, e.mid.z, WIN_W, y1 - y0, 0.06), PAL.glass, true);
        trims.add(e.key, e.vert ? mtx(e.mid.x, y0 - 0.03, e.mid.z, WALL_T + 0.2, 0.08, WIN_W + 0.2) : mtx(e.mid.x, y0 - 0.03, e.mid.z, WIN_W + 0.2, 0.08, WALL_T + 0.2), L.trim, true);
        trims.add(e.key, e.vert ? mtx(e.mid.x, ym, e.mid.z, WALL_T + 0.04, y1 - y0, 0.07) : mtx(e.mid.x, ym, e.mid.z, 0.07, y1 - y0, WALL_T + 0.04), L.trim, true);
        windows.push({ x: e.mid.x, y: ym, z: e.mid.z, vert: e.vert });
      }
    }
  }
  for (const p of posts.values()) {
    trims.add(p.key, mtx(p.x, Math.min(p.h, KNEE * BH) / 2, p.z, WALL_T + 0.08, Math.min(p.h, KNEE * BH), WALL_T + 0.08), p.col, false);
    if (p.h > KNEE * BH) trims.add(p.key, mtx(p.x, KNEE * BH + (p.h - KNEE * BH) / 2, p.z, WALL_T + 0.08, p.h - KNEE * BH, WALL_T + 0.08), p.col, true);
  }
  for (const p of w.P) {
    if (!ROOMS[p.t]) continue;
    const L = LOOK[ROOMS[p.t].kind];
    for (const c of w.cellsOf(p)) for (let k = 0; k < 4; k++) {
      const qx = (c.x + 0.25 + (k & 1) * 0.5) * CELL, qz = (c.z + 0.25 + (k >> 1) * 0.5) * CELL;
      floors.add(null, mtx(qx, 0.04, qz, CELL / 2 - 0.05, 0.1, CELL / 2 - 0.05), vary((k + c.x + c.z) & 1 ? L.floor : L.floor2, hash(c.x, c.z, k)));
    }
  }
  for (const b of [bricks, trims, glass, floors]) g.add(b.build());
  g.userData = { bricks, trims, glass, windows };
  return g;
}

// A gable roof (red on homes, thatch on workplaces) or a castle's flat roof over each finished room.
export function buildRoofs(w) {
  const g = new THREE.Group();
  for (const p of w.P) {
    if (!ROOMS[p.t] || !p.built) continue;
    const kind = ROOMS[p.t].kind, L = LOOK[kind];
    const cells = w.cellsOf(p);
    const x0 = Math.min(...cells.map((c) => c.x)) * CELL, z0 = Math.min(...cells.map((c) => c.z)) * CELL;
    const x1 = (Math.max(...cells.map((c) => c.x)) + 1) * CELL, z1 = (Math.max(...cells.map((c) => c.z)) + 1) * CELL;
    const roof = new THREE.Group();
    roof.name = 'roof-' + p.id;
    roof.userData.id = p.id;
    const W = x1 - x0, D = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    if (kind === 'castle') {
      box(roof, L.roof, cx, WALL_H + 0.1, cz, W + 0.2, 0.2, D + 0.2);
      for (let t = 0; t < 2; t++) {
        for (let s = x0 + 0.5; s < x1; s += 1.4) for (const zz of [z0, z1]) box(roof, L.wall[0], s, WALL_H + 0.5, zz, 0.7, 0.6, WALL_T + 0.1);
        for (let s = z0 + 0.5; s < z1; s += 1.4) for (const xx of [x0, x1]) box(roof, L.wall[0], xx, WALL_H + 0.5, s, WALL_T + 0.1, 0.6, 0.7);
      }
    } else {
      const alongX = W >= D, span = alongX ? D : W, len = (alongX ? W : D) + 0.5;
      const rise = span * 0.42, o = 0.35;
      const slope = Math.hypot(span / 2 + o, rise);
      const ang = Math.atan2(rise, span / 2 + o);
      for (const s of [-1, 1]) {
        const m = box(roof, s < 0 ? L.roof : L.roof2, 0, 0, 0, alongX ? len : 0.16, 0.16, alongX ? 0.16 : len);
        if (alongX) { m.scale.z = slope; m.position.set(cx, WALL_H + rise / 2, cz + s * (span / 4 + o / 2)); m.rotation.x = s * ang; }
        else { m.scale.x = slope; m.position.set(cx + s * (span / 4 + o / 2), WALL_H + rise / 2, cz); m.rotation.z = -s * ang; }
        for (let k = 1; k < 4; k++) {
          const t = k / 4;
          const rr = box(roof, L.roof2, 0, 0, 0, alongX ? len : 0.05, 0.06, alongX ? 0.05 : len);
          if (alongX) rr.position.set(cx, WALL_H + rise * (1 - t) + 0.09, cz + s * ((span / 2 + o) * t)); else rr.position.set(cx + s * ((span / 2 + o) * t), WALL_H + rise * (1 - t) + 0.09, cz);
        }
      }
      const steps = 6;
      for (const e of [-1, 1]) for (let k = 0; k < steps; k++) {
        const hgt = rise / steps, wdt = span * (1 - (k + 0.5) / steps);
        if (alongX) box(roof, L.wall[k & 1], cx + e * (W / 2 - 0.05), WALL_H + hgt * (k + 0.5), cz, WALL_T, hgt, wdt);
        else box(roof, L.wall[k & 1], cx, WALL_H + hgt * (k + 0.5), cz + e * (D / 2 - 0.05), wdt, hgt, WALL_T);
      }
      box(roof, L.trim, cx, WALL_H + rise + 0.05, cz, alongX ? len + 0.1 : 0.22, 0.18, alongX ? 0.22 : len + 0.1);
      if (kind === 'home') box(roof, '#9a5a42', cx + (alongX ? W / 4 : span / 5), WALL_H + rise * 0.8, cz + (alongX ? span / 5 : D / 4), 0.6, 1.4, 0.6);
    }
    g.add(roof);
  }
  return g;
}

// Scaffolding and piles of what has been carried to every site.
export function buildSites(w) {
  const g = new THREE.Group();
  for (const p of w.P) {
    if (p.built || p.t === 'cart' || (!ROOMS[p.t] && p.t !== 'well' && !PLOTS[p.t])) continue;
    const cells = w.cellsOf(p);
    const x0 = Math.min(...cells.map((c) => c.x)) * CELL, z0 = Math.min(...cells.map((c) => c.z)) * CELL;
    const x1 = (Math.max(...cells.map((c) => c.x)) + 1) * CELL, z1 = (Math.max(...cells.map((c) => c.z)) + 1) * CELL;
    for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) box(g, PAL.woodLight, x, 0.5, z, 0.14, 1, 0.14);
    for (const [ax, az, bx, bz] of [[x0, z0, x1, z0], [x0, z1, x1, z1], [x0, z0, x0, z1], [x1, z0, x1, z1]]) {
      const l = Math.hypot(bx - ax, bz - az);
      box(g, '#f2f0e6', (ax + bx) / 2, 0.8, (az + bz) / 2, ax === bx ? 0.03 : l, 0.03, ax === bx ? l : 0.03);
    }
    if (ROOMS[p.t] && w.delivered(p)) {
      for (const [x, z] of [[x0 - 0.3, z0 - 0.3], [x1 + 0.3, z0 - 0.3], [x0 - 0.3, z1 + 0.3], [x1 + 0.3, z1 + 0.3]]) box(g, PAL.woodLight, x, 1.7, z, 0.12, 3.4, 0.12);
    }
    const logs = p.got.logs || 0, stone = p.got.stone || 0;
    const px = x0 + 1.0, pz = z1 - 1.0;
    for (let k = 0; k < Math.min(logs, 12); k++) {
      const m = part(g, CYL, PAL.trunk, px + (k % 3) * 0.35, 0.18 + Math.floor(k / 3) * 0.3, pz, 0.3, 1.2, 0.3);
      m.rotation.x = Math.PI / 2;
    }
    for (let k = 0; k < Math.min(stone, 12); k++) box(g, PAL.rock, px + 1.6 + (k % 3) * 0.42, 0.18 + Math.floor(k / 3) * 0.34, pz + (k % 2) * 0.1, 0.38, 0.32, 0.38);
    for (const gk of ['tools', 'cloth']) for (let k = 0; k < (p.got[gk] || 0); k++) box(g, gk === 'tools' ? PAL.iron : PAL.cloth, px + 3.0, 0.15 + k * 0.25, pz, 0.4, 0.2, 0.3);
  }
  return g;
}

// ---------- furniture (Hearthvale's, plus the boathouse's net rack) ----------
// Each thing is built facing +z (its front), w wide (x) and d deep (z), standing on y = 0.
export function furniture(k, w = 1, d = 1) {
  const g = new THREE.Group();
  const B = (c, x, y, z, sx, sy, sz, e) => box(g, c, x, y, z, sx, sy, sz, e);
  const leg = (x, z, h, c = PAL.woodDark) => B(c, x, h / 2, z, 0.08, h, 0.08);
  switch (k) {
    case 'bed':
      B(PAL.wood, 0, 0.25, 0, w, 0.3, d);
      B(PAL.linen, 0, 0.45, 0.1, w - 0.1, 0.12, d - 0.3);
      B('#5a7fb4', 0, 0.5, 0.25, w - 0.08, 0.1, d * 0.6);
      B(PAL.linen, 0, 0.55, -d / 2 + 0.3, w - 0.3, 0.14, 0.35);
      B(PAL.woodDark, 0, 0.6, -d / 2 + 0.05, w, 0.9, 0.1);
      break;
    case 'table': B(PAL.woodLight, 0, 0.72, 0, w, 0.08, d); for (const sx of [-1, 1]) for (const sz of [-1, 1]) leg(sx * (w / 2 - 0.1), sz * (d / 2 - 0.1), 0.7); B(PAL.linen, 0, 0.77, 0, w * 0.5, 0.02, d * 0.7); break;
    case 'chair': B(PAL.wood, 0, 0.42, 0, 0.5, 0.06, 0.5); B(PAL.wood, 0, 0.75, -0.22, 0.5, 0.6, 0.06); for (const sx of [-1, 1]) for (const sz of [-1, 1]) leg(sx * 0.2, sz * 0.2, 0.42); break;
    case 'bench': B(PAL.wood, 0, 0.42, 0, w, 0.07, d); leg(-w / 2 + 0.1, 0, 0.42); leg(w / 2 - 0.1, 0, 0.42); break;
    case 'settle': B(PAL.wood, 0, 0.42, 0.05, w, 0.08, d - 0.1); B(PAL.wood, 0, 0.8, -d / 2 + 0.05, w, 0.8, 0.08); B(PAL.cloth, 0, 0.5, 0.05, w - 0.2, 0.08, d - 0.2); break;
    case 'hearth':
      B('#a3a3a3', 0, 0.6, 0, w, 1.2, d); B('#2b2420', 0, 0.45, d / 2 - 0.05, w * 0.55, 0.6, 0.1);
      B(PAL.flame, 0, 0.32, d / 2 - 0.08, w * 0.3, 0.25, 0.12, { emissive: PAL.flame, emissiveIntensity: 0.9 });
      B('#8d8d8d', 0, 1.25, 0, w + 0.15, 0.1, d + 0.1); B('#a3a3a3', 0, 2.1, -0.1, w * 0.45, 1.7, d * 0.6);
      break;
    case 'stove': B(PAL.iron, 0, 0.45, 0, w, 0.9, d); B('#1f2124', 0, 0.92, 0, w - 0.1, 0.06, d - 0.1); B(PAL.flame, 0, 0.3, d / 2, w * 0.4, 0.2, 0.04, { emissive: PAL.flame, emissiveIntensity: 0.8 }); B(PAL.iron, 0.25, 1.6, -0.2, 0.18, 1.3, 0.18); B('#b7b7b7', -0.15, 1.02, 0.05, 0.3, 0.16, 0.3); break;
    case 'worktop': case 'counter': case 'bar':
      B(PAL.wood, 0, 0.45, 0, w, 0.9, d); B(PAL.woodLight, 0, 0.93, 0, w + 0.06, 0.06, d + 0.06);
      if (k === 'bar') for (let i = 0; i < 3; i++) B('#7a3a1a', -w / 2 + 0.5 + i * 0.4, 1.12, 0, 0.18, 0.3, 0.18);
      if (k === 'counter') { B(PAL.wheat, -w / 4, 1.05, 0, 0.4, 0.18, 0.3); B('#d08a4a', w / 5, 1.05, 0.05, 0.3, 0.2, 0.3); }
      break;
    case 'crates': for (let i = 0; i < 4; i++) B(i & 1 ? PAL.woodLight : PAL.wood, (i % 2 - 0.5) * 0.75, 0.32 + Math.floor(i / 2) * 0.62, (i % 2 ? 0.1 : -0.1), 0.66, 0.6, 0.66); break;
    case 'hay': B(PAL.straw, 0, 0.45, 0, w, 0.9, d); B('#d9bb64', 0.2, 1.1, 0, w * 0.6, 0.4, d * 0.7); break;
    case 'barrel': part(g, CYL, PAL.wood, 0, 0.45, 0, 0.6, 0.9, 0.6); part(g, CYL, PAL.iron, 0, 0.25, 0, 0.63, 0.05, 0.63); part(g, CYL, PAL.iron, 0, 0.7, 0, 0.63, 0.05, 0.63); break;
    case 'logpile': for (let i = 0; i < 6; i++) { const m = part(g, CYL, PAL.trunk, -w / 2 + 0.3 + (i % 3) * 0.6, 0.2 + Math.floor(i / 3) * 0.36, 0, 0.36, d, 0.36); m.rotation.x = Math.PI / 2; } B(PAL.iron, 0.6, 0.9, 0.2, 0.1, 0.1, 0.5); break;
    case 'stones': for (let i = 0; i < 5; i++) B(i & 1 ? PAL.rock : PAL.rock2, -w / 2 + 0.3 + i * 0.3, 0.2 + (i % 2) * 0.15, (i % 3 - 1) * 0.15, 0.4, 0.35, 0.4); break;
    case 'seedlings': B(PAL.wood, 0, 0.3, 0, w, 0.6, d); for (let i = 0; i < 4; i++) { B(PAL.soil, -w / 2 + 0.3 + i * 0.42, 0.62, 0, 0.3, 0.06, 0.3); B(PAL.oak3, -w / 2 + 0.3 + i * 0.42, 0.8, 0, 0.2, 0.3, 0.2); } break;
    case 'netrack':
      for (const sx of [-1, 1]) B(PAL.woodDark, sx * (w / 2 - 0.1), 0.7, 0, 0.1, 1.4, 0.1);
      B(PAL.wood, 0, 1.35, 0, w, 0.1, 0.12);
      for (let i = 0; i < Math.floor(w / 0.3); i++) B('#dfe8ea', -w / 2 + 0.2 + i * 0.3, 0.85, 0, 0.04, 0.9, 0.04);
      for (const yy of [0.55, 0.85, 1.15]) B('#dfe8ea', 0, yy, 0, w - 0.2, 0.03, 0.03);
      break;
    case 'oven': B('#b6a08a', 0, 0.6, 0, w, 1.2, d); B('#2b2420', 0, 0.5, d / 2, w * 0.4, 0.4, 0.05); B(PAL.flame, 0, 0.4, d / 2 + 0.01, w * 0.25, 0.15, 0.04, { emissive: PAL.flame, emissiveIntensity: 0.9 }); B('#a08a74', 0, 1.35, -0.1, w * 0.7, 0.3, d * 0.7); break;
    case 'furnace': B('#6a6a6a', 0, 0.7, 0, w, 1.4, d); B(PAL.flame, 0, 0.7, d / 2, w * 0.4, 0.4, 0.05, { emissive: '#ff7a2a', emissiveIntensity: 1 }); B('#5a5a5a', 0, 2.0, -0.1, 0.5, 1.4, 0.5); break;
    case 'anvil': B(PAL.woodDark, 0, 0.25, 0, 0.4, 0.5, 0.35); B(PAL.iron, 0, 0.6, 0, w, 0.2, 0.3); B(PAL.iron, w / 2, 0.62, 0, 0.2, 0.12, 0.18); break;
    case 'tub': part(g, CYL, PAL.woodLight, 0, 0.35, 0, w, 0.7, d); part(g, CYL, PAL.glass, 0, 0.68, 0, w * 0.85, 0.04, d * 0.85); B(PAL.linen, 0.6, 1.2, -0.3, 1.0, 0.03, 0.4); break;
    case 'loom': for (const sx of [-1, 1]) B(PAL.wood, sx * w / 2.2, 0.75, 0, 0.1, 1.5, d * 0.8); B(PAL.wood, 0, 1.45, 0, w, 0.1, 0.1); B('#9a5a9a', 0, 0.9, 0, w * 0.8, 0.9, 0.04); B(PAL.wood, 0, 0.7, d / 2 - 0.1, w, 0.1, 0.2); break;
    case 'mirror': B(PAL.woodDark, 0, 1.4, 0, w, 1.0, d); B('#cfe6f0', 0, 1.4, d / 2, w - 0.15, 0.85, 0.02, { roughness: 0.05, metalness: 0.4 }); break;
    case 'shelves': case 'bookcase':
      B(PAL.woodDark, 0, 1.0, 0, w, 2.0, d);
      for (let r = 0; r < 4; r++) for (let i = 0; i < Math.floor(w / 0.18); i++) {
        const c = ['#8c3a3a', '#3a5a8c', '#5a8c3a', '#c9a13a', '#7a4a8c'][(i * 7 + r * 3) % 5];
        B(c, -w / 2 + 0.12 + i * 0.18, 0.3 + r * 0.45, 0.04, 0.14, 0.32, d - 0.12);
      }
      break;
    case 'desk': B(PAL.wood, 0, 0.72, 0, w, 0.08, d); B(PAL.wood, -w / 2 + 0.25, 0.36, 0, 0.45, 0.72, d - 0.05); leg(w / 2 - 0.08, d / 2 - 0.08, 0.7); leg(w / 2 - 0.08, -d / 2 + 0.08, 0.7); B('#8c3a3a', 0.2, 0.8, 0, 0.35, 0.06, 0.25); B(PAL.brass, -0.3, 0.9, -0.2, 0.08, 0.25, 0.08); break;
    case 'rack': B(PAL.wood, 0, 1.0, 0, w, 0.08, d); for (let i = 0; i < 4; i++) { B(PAL.iron, -w / 2 + 0.4 + i * 0.55, 0.9, 0.1, 0.05, 1.6, 0.05); B('#3a5a9c', -w / 2 + 0.4 + i * 0.55, 0.7, 0.18, 0.4, 0.5, 0.06); } break;
    case 'throne': B('#c9a13a', 0, 0.3, 0, w, 0.6, d); B('#7a2a5a', 0, 0.68, 0.05, w - 0.15, 0.12, d - 0.2); B('#c9a13a', 0, 1.3, -d / 2 + 0.1, w, 1.6, 0.18); B('#7a2a5a', 0, 1.2, -d / 2 + 0.2, w - 0.3, 1.1, 0.04); break;
    case 'carpet': B('#8c2a3a', 0, 0.03, 0, w, 0.04, d); B(PAL.brass, 0, 0.035, 0, w - 0.2, 0.04, d - 0.2); B('#8c2a3a', 0, 0.04, 0, w - 0.35, 0.04, d - 0.35); break;
    // the furniture you put in
    case 'rug': B('#b4552f', 0, 0.03, 0, 2.0, 0.04, 1.4); B('#e8c06a', 0, 0.035, 0, 1.6, 0.04, 1.0); B('#5a7fb4', 0, 0.04, 0, 1.0, 0.04, 0.5); break;
    case 'plant': part(g, CYL, '#b5653a', 0, 0.25, 0, 0.45, 0.5, 0.45); part(g, SPH, PAL.oak, 0, 0.75, 0, 0.7, 0.6, 0.7); part(g, SPH, PAL.oak3, 0.12, 0.95, 0.05, 0.4, 0.4, 0.4); break;
    case 'lamp': part(g, CYL, PAL.iron, 0, 0.7, 0, 0.08, 1.4, 0.08); part(g, CYL, PAL.iron, 0, 0.04, 0, 0.35, 0.08, 0.35); part(g, CONE, '#efe0b8', 0, 1.45, 0, 0.5, 0.4, 0.5, { emissive: PAL.glow, emissiveIntensity: 0.35 }); break;
    case 'chest': B(PAL.wood, 0, 0.25, 0, 0.9, 0.5, 0.55); B(PAL.woodLight, 0, 0.55, 0, 0.92, 0.12, 0.57); B(PAL.brass, 0, 0.45, 0.28, 0.12, 0.14, 0.03); break;
    case 'dresser': B(PAL.woodLight, 0, 0.5, 0, 1.0, 1.0, 0.5); for (let r = 0; r < 3; r++) B(PAL.wood, 0, 0.2 + r * 0.3, 0.26, 0.85, 0.22, 0.02); B('#f2f0e6', -0.25, 1.1, 0, 0.18, 0.2, 0.18); break;
    case 'armchair': B('#4f7a9c', 0, 0.3, 0, 0.85, 0.4, 0.75); B('#4f7a9c', 0, 0.75, -0.3, 0.85, 0.7, 0.18); for (const sx of [-1, 1]) B('#45708f', sx * 0.38, 0.55, 0, 0.12, 0.35, 0.7); B('#e8dcbc', 0, 0.52, 0.05, 0.6, 0.06, 0.55); break;
    case 'picture': B(PAL.brass, 0, 1.7, -0.2, 0.9, 0.7, 0.06); B('#7fb7d9', 0, 1.75, -0.17, 0.75, 0.32, 0.02); B('#6cae4f', 0, 1.53, -0.17, 0.75, 0.2, 0.02); B('#f0c23a', 0.2, 1.82, -0.16, 0.12, 0.12, 0.02); break;
    case 'clock': B(PAL.woodDark, 0, 0.9, 0, 0.5, 1.8, 0.35); part(g, CYL, '#f2f0e6', 0, 1.45, 0.18, 0.36, 0.03, 0.36).rotation.x = Math.PI / 2; B(PAL.brass, 0, 0.8, 0.18, 0.06, 0.5, 0.02); break;
    case 'vase': part(g, CYL, '#5a7fb4', 0, 0.22, 0, 0.28, 0.44, 0.28); for (let i = 0; i < 5; i++) part(g, SPH, ['#e2544a', '#f0c23a', '#f2f0e6', '#e17fb0', '#c9a1f0'][i], Math.cos(i * 1.3) * 0.12, 0.55 + (i % 2) * 0.08, Math.sin(i * 1.3) * 0.12, 0.16, 0.16, 0.16); break;
    default: B('#cccccc', 0, 0.4, 0, w, 0.8, d);
  }
  return g;
}

// Every room's fixtures and bought furniture.
export function buildFurniture(w) {
  const g = new THREE.Group();
  for (const p of w.P) {
    if (!ROOMS[p.t]) continue;
    const grp = new THREE.Group();
    grp.name = 'furn-' + p.id;
    if (p.built || w.delivered(p)) for (const f of w.fixtures(p)) {
      const wdt = f.face & 1 ? f.sz : f.sx, dep = f.face & 1 ? f.sx : f.sz;
      const m = furniture(f.k, wdt, dep);
      m.position.set(f.x, 0.09, f.z); m.rotation.y = sideAngle(f.face);
      if (!p.built) m.scale.y = 0.01;   // not yet in place
      grp.add(m);
    }
    p.decor.forEach((d, i) => {
      const m = furniture(d.k);
      m.position.set(d.x, 0.09, d.z); m.rotation.y = sideAngle(d.face);
      m.userData.decor = { id: p.id, i };
      grp.add(m);
    });
    g.add(grp);
  }
  return g;
}

// ---------- outdoors: plots, the well, the cart, deco, the bridge ----------
export function buildOutdoors(w) {
  const g = new THREE.Group();
  const animals = [];
  const fence = (x0, z0, x1, z1, gate) => {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 1.3));
    for (let k = 0; k <= n; k++) {
      const t = k / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
      if (gate && Math.abs(t - 0.5) < 0.12) continue;
      box(g, PAL.woodLight, x, 0.45, z, 0.14, 0.9, 0.14);
    }
    for (const y of [0.35, 0.7]) {
      if (gate) {
        const a = 0.5 - 0.12, b = 0.5 + 0.12;
        for (const [p, q] of [[0, a], [b, 1]]) box(g, PAL.wood, x0 + (x1 - x0) * (p + q) / 2, y, z0 + (z1 - z0) * (p + q) / 2, x0 === x1 ? 0.06 : len * (q - p), 0.08, x0 === x1 ? len * (q - p) : 0.06);
      } else box(g, PAL.wood, (x0 + x1) / 2, y, (z0 + z1) / 2, x0 === x1 ? 0.06 : len, 0.08, x0 === x1 ? len : 0.06);
    }
  };
  for (const p of w.P) {
    const cx = (p.x + 0.5) * CELL, cz = (p.z + 0.5) * CELL;
    if (PLOTS[p.t]) {
      const x0 = p.x * CELL + 0.2, z0 = p.z * CELL + 0.2, x1 = (p.x + p.w) * CELL - 0.2, z1 = (p.z + p.h) * CELL - 0.2;
      if (!p.built) continue;
      // trodden earth under a plot, so it reads against the grass
      for (const c of w.cellsOf(p)) box(g, PAL.soil2, (c.x + 0.5) * CELL, 0.03, (c.z + 0.5) * CELL, CELL - 0.3, 0.06, CELL - 0.3);
      if (p.t === 'field') {
        const crops = [];
        for (let z = z0 + 0.7; z < z1 - 0.3; z += 1.0) for (let x = x0 + 0.5; x < x1 - 0.3; x += 0.55) {
          crops.push(box(g, PAL.crop, x, 0.3, z, 0.3, 0.6, 0.3));
        }
        g.userData.crops = (g.userData.crops || []).concat([{ id: p.id, crops }]);
        fence(x0, z1, x1, z1, true);
      } else {
        fence(x0, z0, x1, z0); fence(x0, z1, x1, z1, true); fence(x0, z0, x0, z1); fence(x1, z0, x1, z1);
        if (p.t === 'coop') { box(g, '#c98a3a', x0 + 1.2, 0.6, z0 + 1.0, 1.6, 1.2, 1.2); box(g, '#9e4530', x0 + 1.2, 1.35, z0 + 1.0, 1.9, 0.3, 1.5); }
        else box(g, PAL.straw, x0 + 1.1, 0.4, z0 + 0.9, 1.4, 0.8, 1.0);
        const kind = { coop: 'hen', pen: 'sheep', paddock: 'cow' }[p.t], n = { coop: 4, pen: 3, paddock: 2 }[p.t];
        for (let i = 0; i < n; i++) {
          const a = animal(kind);
          a.position.set(x0 + 1 + hash(p.id, i) * (x1 - x0 - 2), 0, z0 + 1 + hash(i, p.id, 3) * (z1 - z0 - 2));
          a.userData.box = { x0: x0 + 0.6, z0: z0 + 0.6, x1: x1 - 0.6, z1: z1 - 0.6 };
          a.userData.seed = hash(p.id, i, 9) * 100;
          g.add(a); animals.push(a);
        }
      }
    } else if (p.t === 'well') {
      const s = p.built ? 1 : 0.3;
      part(g, CYL, '#9aa0a6', cx, 0.45 * s, cz, 1.8, 0.9 * s, 1.8);
      part(g, CYL, '#3f6f9a', cx, 0.86 * s, cz, 1.4, 0.04, 1.4);
      if (p.built) {
        for (const sx of [-1, 1]) box(g, PAL.wood, cx + sx * 0.8, 1.4, cz, 0.12, 1.8, 0.12);
        box(g, '#9e4530', cx, 2.35, cz, 2.2, 0.2, 1.4); box(g, PAL.wood, cx, 1.8, cz, 1.6, 0.1, 0.1);
        part(g, CYL, PAL.woodLight, cx, 1.35, cz, 0.35, 0.35, 0.35);
      }
    } else if (p.t === 'cart') {
      box(g, PAL.wood, cx, 0.9, cz, 2.4, 0.2, 1.6);
      for (const sx of [-1, 1]) box(g, PAL.woodLight, cx, 1.2, cz + sx * 0.75, 2.4, 0.5, 0.1);
      for (const sx of [-1, 1]) box(g, PAL.woodLight, cx + sx * 1.15, 1.2, cz, 0.1, 0.5, 1.6);
      for (const sz of [-1, 1]) { const wh = part(g, CYL, PAL.woodDark, cx - 0.2, 0.6, cz + sz * 0.95, 1.2, 0.12, 1.2); wh.rotation.x = Math.PI / 2; }
      for (const sx of [-1, 1]) box(g, PAL.wood, cx + 2.0, 0.85, cz + sx * 0.5, 1.8, 0.1, 0.1);
      g.userData.cart = { x: cx, z: cz };
    } else if (p.t === 'bridge') {
      // a deck just above the water, on posts down to the bed
      for (let k = 0; k < 7; k++) box(g, k & 1 ? PAL.woodLight : PAL.wood, cx - CELL / 2 + 0.3 + k * 0.57, 0.08, cz, 0.52, 0.12, CELL - 0.6);
      for (const sz of [-1, 1]) {
        box(g, PAL.woodDark, cx, 0.75, cz + sz * (CELL / 2 - 0.35), CELL, 0.1, 0.1);
        for (const sx of [-1, 0, 1]) box(g, PAL.woodDark, cx + sx * 1.8, 0.4, cz + sz * (CELL / 2 - 0.35), 0.12, 0.8, 0.12);
      }
    } else if (p.t === 'path') {
      for (let k = 0; k < 5; k++) {
        const ox = (hash(p.x, p.z, 10 + k) - 0.5) * 2.8, oz = (hash(p.z, p.x, 20 + k) - 0.5) * 2.8;
        box(g, PAL.path, cx + ox, 0.02, cz + oz, 1.2, 0.05, 0.95, { roughness: 1 });
      }
    } else if (p.t === 'flowers') {
      box(g, PAL.soil, cx, 0.1, cz, 2.8, 0.2, 2.8);
      for (let k = 0; k < 14; k++) {
        const x = cx + (hash(p.x, p.z, k) - 0.5) * 2.4, z = cz + (hash(p.z, p.x, k) - 0.5) * 2.4;
        box(g, PAL.oak, x, 0.35, z, 0.08, 0.35, 0.08);
        part(g, SPH, ['#e2544a', '#f0c23a', '#f2f0e6', '#7fb7d9', '#e17fb0'][k % 5], x, 0.55, z, 0.28, 0.22, 0.28);
      }
    } else if (p.t === 'shrub') {
      part(g, SPH, PAL.oak, cx, 0.8, cz, 2.2, 1.6, 2.2); part(g, SPH, PAL.oak3, cx + 0.4, 1.2, cz - 0.3, 1.2, 1.0, 1.2);
    } else if (p.t === 'bench') {
      const m = furniture('bench', 1.8, 0.45); m.position.set(cx, 0, cz); g.add(m);
      box(g, PAL.wood, cx, 0.75, cz - 0.22, 1.8, 0.45, 0.06);
    } else if (p.t === 'lamp') {
      part(g, CYL, PAL.iron, cx, 1.4, cz, 0.16, 2.8, 0.16); part(g, CYL, PAL.iron, cx, 0.1, cz, 0.5, 0.2, 0.5);
      const glow = box(g, PAL.glow, cx, 2.95, cz, 0.45, 0.45, 0.45, { emissive: PAL.glow, emissiveIntensity: 0.2 });
      box(g, PAL.iron, cx, 3.25, cz, 0.6, 0.12, 0.6);
      (g.userData.lamps = g.userData.lamps || []).push({ x: cx, z: cz, glow });
    } else if (p.t === 'fence') {
      fence(cx - CELL / 2, cz, cx + CELL / 2, cz);
    }
  }
  g.userData.animals = animals;
  return g;
}

export function animal(kind) {
  const g = new THREE.Group();
  const body = new THREE.Group(); g.add(body);
  const B = (c, x, y, z, sx, sy, sz) => box(body, c, x, y, z, sx, sy, sz);
  if (kind === 'hen') {
    B('#f4f1ea', 0, 0.3, 0, 0.35, 0.3, 0.45); B('#f4f1ea', 0, 0.55, 0.2, 0.2, 0.22, 0.2); B('#e2544a', 0, 0.7, 0.2, 0.06, 0.1, 0.12); B(PAL.brass, 0, 0.55, 0.33, 0.08, 0.06, 0.1);
    B(PAL.brass, -0.08, 0.08, 0, 0.04, 0.16, 0.04); B(PAL.brass, 0.08, 0.08, 0, 0.04, 0.16, 0.04);
  } else if (kind === 'sheep') {
    B(PAL.wool, 0, 0.75, 0, 0.9, 0.7, 1.3); B('#3a3a3a', 0, 0.85, 0.75, 0.4, 0.4, 0.4);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B('#3a3a3a', sx * 0.3, 0.2, sz * 0.45, 0.14, 0.4, 0.14);
  } else {
    B('#f4f1ea', 0, 1.0, 0, 1.0, 0.85, 1.9); B(PAL.cowBlack, 0.2, 1.2, 0.2, 0.6, 0.5, 0.7); B(PAL.cowBlack, -0.3, 1.0, -0.5, 0.45, 0.5, 0.5);
    B('#f4f1ea', 0, 1.2, 1.1, 0.55, 0.55, 0.55); B('#e7a6a6', 0, 1.05, 1.4, 0.4, 0.25, 0.1);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B('#f4f1ea', sx * 0.35, 0.3, sz * 0.7, 0.18, 0.6, 0.18);
  }
  g.userData.kind = kind; g.userData.body = body;
  return g;
}

// ---------- people (Hearthvale's peg people) ----------
// A peg person 1.75 tall facing +z: legs and arms swing, the body tilts to lie or sit, and a
// mark says what they do (a straw hat, an axe, a crown...). A carried crate shows in the arms.
export function person(v) {
  const look = LOOKS[v.job || 'none'] || LOOKS.none;
  const g = new THREE.Group();
  const body = new THREE.Group(); g.add(body);
  const add = (geo, color, x, y, z, sx, sy, sz, parent = body) => part(parent, geo, color, x, y, z, sx, sy, sz);
  const skin = SKIN[v.look.skin % SKIN.length], hair = HAIR[v.look.hair % HAIR.length];
  const legs = [], arms = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(s * 0.14, 0.6, 0); body.add(hip);
    add(BOX, v.look.skirt ? skin : PAL.legs, 0, -0.3, 0, 0.22, 0.6, 0.26, hip);
    add(BOX, PAL.shoe, 0, -0.56, 0.04, 0.24, 0.08, 0.34, hip);
    legs.push(hip);
    const sh = new THREE.Group(); sh.position.set(s * 0.32, 1.3, 0); body.add(sh);
    add(CYL, look.tunic, s * 0.02, -0.24, 0, 0.16, 0.46, 0.16, sh).rotation.z = s * 0.12;
    add(SPH, skin, s * 0.04, -0.5, 0, 0.17, 0.17, 0.17, sh);
    arms.push(sh);
  }
  const torso = add(new THREE.CylinderGeometry(0.23, 0.3, 0.62, 4), look.tunic, 0, 1.02, 0, 1.15, 1, 0.75);
  torso.rotation.y = Math.PI / 4;
  if (v.look.skirt) { const sk = add(new THREE.CylinderGeometry(0.28, 0.4, 0.5, 8), look.tunic, 0, 0.6, 0, 1, 1, 0.85); sk.castShadow = true; }
  add(BOX, PAL.belt, 0, 0.76, 0, 0.56, 0.06, 0.34);
  const head = new THREE.Group(); head.position.set(0, 1.55, 0); body.add(head);
  add(CYL, skin, 0, 0, 0, 0.38, 0.34, 0.38, head);
  for (const s of [-1, 1]) add(BOX, PAL.iron, s * 0.07, 0.04, 0.185, 0.045, 0.06, 0.02, head);
  // hair, by hairdo (the barber changes it)
  const hd = v.look.hairdo % 5;
  if (look.mark !== 'crown' && look.mark !== 'helm') {
    if (hd === 0) add(CYL, hair, 0, 0.17, -0.02, 0.41, 0.1, 0.41, head);
    if (hd === 1) { add(CYL, hair, 0, 0.17, -0.02, 0.41, 0.12, 0.41, head); add(BOX, hair, 0, -0.05, -0.17, 0.38, 0.4, 0.08, head); }
    if (hd === 2) { add(CYL, hair, 0, 0.17, 0, 0.41, 0.1, 0.41, head); add(SPH, hair, 0, 0.3, -0.12, 0.22, 0.22, 0.22, head); }
    if (hd === 3) { add(CYL, hair, 0, 0.17, 0, 0.41, 0.1, 0.41, head); for (const s of [-1, 1]) add(SPH, hair, s * 0.24, 0.0, -0.05, 0.13, 0.2, 0.13, head); }
    if (hd === 4) add(BOX, hair, 0, 0.2, 0.0, 0.42, 0.06, 0.42, head);
  }
  const H = (geo, c, x, y, z, sx, sy, sz) => add(geo, c, x, y, z, sx, sy, sz, head);
  switch (look.mark) {
    case 'straw': H(CYL, PAL.straw, 0, 0.22, 0, 0.75, 0.04, 0.75); H(CYL, PAL.straw, 0, 0.3, 0, 0.38, 0.16, 0.38); break;
    case 'hood': H(CONE, look.tunic, 0, 0.3, -0.02, 0.5, 0.36, 0.5); break;
    case 'cap': H(CYL, look.tunic, 0, 0.2, 0.02, 0.42, 0.1, 0.42); H(BOX, look.tunic, 0, 0.17, 0.22, 0.3, 0.03, 0.14); break;
    case 'bonnet': H(SPH, PAL.linen, 0, 0.14, -0.03, 0.46, 0.34, 0.46); break;
    case 'chef': H(CYL, PAL.linen, 0, 0.3, 0, 0.42, 0.26, 0.42); H(CYL, PAL.linen, 0, 0.48, 0, 0.56, 0.18, 0.56); add(BOX, PAL.linen, 0, 0.98, 0.18, 0.46, 0.62, 0.04); break;
    case 'apron': add(BOX, PAL.linen, 0, 0.94, 0.18, 0.46, 0.66, 0.04); break;
    case 'smith': H(CYL, '#2e2a2e', 0, 0.2, 0, 0.42, 0.1, 0.42); add(BOX, '#4a3324', 0, 0.94, 0.18, 0.5, 0.72, 0.04); break;
    case 'maid': H(CYL, PAL.linen, 0, 0.22, 0, 0.36, 0.12, 0.36); add(BOX, PAL.linen, 0, 0.96, 0.18, 0.46, 0.62, 0.04); break;
    case 'pack': H(CYL, '#4a6a4a', 0, 0.22, 0, 0.5, 0.08, 0.5); add(BOX, PAL.wood, 0, 1.1, -0.3, 0.44, 0.54, 0.28); break;
    case 'hat': H(CYL, '#3f6f78', 0, 0.24, 0, 0.55, 0.06, 0.55); H(CYL, '#3f6f78', 0, 0.32, 0, 0.34, 0.16, 0.34); break;
    case 'helm': H(CYL, '#9aa1a7', 0, 0.17, 0, 0.46, 0.24, 0.46); H(BOX, '#9aa1a7', 0, 0.06, 0.2, 0.06, 0.2, 0.05); add(BOX, PAL.woodDark, 0.5, 1.2, 0.1, 0.07, 1.6, 0.07); break;
    case 'crown': H(CYL, PAL.brass, 0, 0.22, 0, 0.42, 0.12, 0.42); for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5; H(BOX, PAL.brass, Math.cos(a) * 0.17, 0.34, Math.sin(a) * 0.17, 0.07, 0.16, 0.07); } add(BOX, PAL.cloth, 0, 0.98, -0.2, 0.58, 0.7, 0.06); break;
    case 'crook': add(BOX, PAL.woodLight, -0.5, 1.0, 0.1, 0.06, 1.6, 0.06); break;
    case 'axe': break;
    default: break;
  }
  // a tool in the right hand: an axe for the woodcutter, a pick for the miner, a broom...
  const tool = new THREE.Group(); tool.position.set(0, -0.5, 0.05); arms[1].add(tool);
  const tk = { woodcutter: 'axe', miner: 'pick', maid: 'broom', farmer: 'hoe', fisher: 'rod' }[v.job] || 'hammer';
  if (tk === 'axe') { box(tool, PAL.woodLight, 0, -0.15, 0.1, 0.06, 0.06, 0.6); box(tool, PAL.iron, 0, -0.15, 0.4, 0.06, 0.26, 0.14); }
  else if (tk === 'pick') { box(tool, PAL.woodLight, 0, -0.15, 0.1, 0.06, 0.06, 0.6); box(tool, PAL.iron, 0, -0.15, 0.42, 0.06, 0.06, 0.5).rotation.x = Math.PI / 2; }
  else if (tk === 'broom') { box(tool, PAL.woodLight, 0, -0.2, 0, 0.05, 0.9, 0.05); box(tool, PAL.straw, 0, -0.68, 0, 0.24, 0.16, 0.14); }
  else if (tk === 'hoe') { box(tool, PAL.woodLight, 0, -0.15, 0.1, 0.05, 0.05, 0.8); box(tool, PAL.iron, 0, -0.25, 0.5, 0.2, 0.2, 0.04); }
  else if (tk === 'rod') { box(tool, PAL.woodDark, 0, -0.1, 0.4, 0.03, 0.03, 1.4).rotation.x = 0.5; }
  else { box(tool, PAL.woodDark, 0, -0.1, 0.1, 0.05, 0.05, 0.35); box(tool, PAL.iron, 0, -0.1, 0.28, 0.16, 0.1, 0.1); }
  tool.visible = false;
  // a crate carried in both arms
  const crate = new THREE.Group(); crate.position.set(0, 1.0, 0.42); body.add(crate);
  box(crate, PAL.woodLight, 0, 0, 0, 0.55, 0.42, 0.45); box(crate, PAL.wood, 0, 0.22, 0, 0.58, 0.05, 0.48);
  const cargo = box(crate, PAL.wheat, 0, 0.27, 0, 0.4, 0.1, 0.32);
  crate.visible = false;
  g.userData = { body, legs, arms, head, tool, crate, cargo, job: v.job, hairdo: v.look.hairdo, id: v.id };
  return g;
}

// ---------- the skiff (the old Reedwater's boat, plain) ----------
// Facing +z, about 3.2 long. No oars, no sitter: a gentle bob and, when she moves, a wake.
export function skiff() {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(0, 1.6); shape.quadraticCurveTo(0.75, 0.9, 0.7, -0.9); shape.lineTo(0.55, -1.3); shape.lineTo(-0.55, -1.3); shape.lineTo(-0.7, -0.9); shape.quadraticCurveTo(-0.75, 0.9, 0, 1.6);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.5, bevelEnabled: false });
  const h = new THREE.Mesh(geo, mat('#5f8a9a')); h.rotation.x = Math.PI / 2; h.position.y = 0.35; h.castShadow = true; g.add(h);
  const inner = new THREE.Mesh(geo, mat(PAL.woodLight)); inner.rotation.x = Math.PI / 2; inner.scale.set(0.85, 0.88, 0.6); inner.position.y = 0.38; g.add(inner);
  box(g, '#e8e0cc', 0, 0.36, 0.15, 1.42, 0.04, 0.02);
  for (const z of [-0.6, 0.5]) box(g, PAL.wood, 0, 0.25, z, 1.3, 0.06, 0.32);
  // the wake: two white streaks slanting out behind the stern
  const wakeMat = new THREE.MeshBasicMaterial({ color: '#eef6f2', transparent: true, opacity: 0, depthWrite: false });
  const wake = new THREE.Group(); wake.position.set(0, 0.02, -1.5);
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 2.4), wakeMat);
    m.rotation.x = -Math.PI / 2; m.rotation.z = s * 0.22;
    m.position.set(s * 0.45, 0, -1.1);
    wake.add(m);
  }
  wake.userData.mat = wakeMat;
  g.add(wake);
  g.userData.wake = wake;
  return g;
}

// Ghost of a piece being placed: a translucent box per cell, plus a doorway marker.
export function ghost() {
  const g = new THREE.Group();
  g.userData.mats = [];
  return g;
}
export function ghostCells(g, cells, color, door, h = 1.2) {
  while (g.children.length) g.remove(g.children[0]);
  const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.38, depthWrite: false });
  for (const c of cells) {
    const b = new THREE.Mesh(BOX, m);
    b.scale.set(CELL - 0.15, h, CELL - 0.15);
    b.position.set((c.x + 0.5) * CELL, h / 2, (c.z + 0.5) * CELL);
    g.add(b);
  }
  if (door) {
    const d = new THREE.Mesh(BOX, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8 }));
    const dx = [0, 1, 0, -1][door.side], dz = [-1, 0, 1, 0][door.side];
    d.position.set((door.x + 0.5) * CELL + dx * CELL / 2, 1.1, (door.z + 0.5) * CELL + dz * CELL / 2);
    d.scale.set(dx ? 0.2 : DOOR_W, 2.2, dz ? 0.2 : DOOR_W);
    g.add(d);
  }
}
export function edgeMarker(color) {
  const m = new THREE.Mesh(BOX, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6, depthWrite: false }));
  return m;
}
