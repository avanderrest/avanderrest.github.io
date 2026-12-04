/* Reedwater (from Driftwood Lake's models): every mesh, built in code from three.js primitives (no image files), in a
   soft low-poly look: flat-shaded, warm, a little chunky, like a cosy diorama at golden hour.

   The view builds whole layers from the sim (the ground, the trees, the plants, the builds)
   and bakes each into one vertex-coloured mesh, so four hundred trees cost one draw call. A
   part the view moves or lights (a flame, a window that glows, a hen) is marked
   userData.live and kept out of the bake. */

import * as THREE from 'three';
import { W, H, CROPS, HOUSE_SLOTS, item } from './content.js';

// ---------- constants ----------
export const PAL = {
  sky: '#f3d9b8', skyDay: '#bfdcec', skyNight: '#18203a', fog: '#e9d6bd',
  grass: '#86ad5a', grass2: '#7aa352', grass3: '#93b866', meadow: '#a3bf63', sand: '#dcc79a', sand2: '#cdb684',
  path: '#b99a6b', path2: '#a88a5e', mud: '#6d5a40', lakebed: '#5d6b4f',
  water: '#3f7f95', waterDeep: '#2c5f74',
  trunk: '#6e4a30', bark: '#5a3c27', pine: '#2f5e3c', pine2: '#3b6e45', oak: '#5f8f3e', oak2: '#4f7d36', oak3: '#6f9c45',
  birch: '#e9e4d6', birchMark: '#3a3530', birchLeaf: '#a5bf55', birchLeaf2: '#c2c95d', apple: '#c8372d',
  rock: '#9a9890', rock2: '#85837c', moss: '#6f8f45',
  wood: '#9a6a42', woodLight: '#c8955e', woodDark: '#5e3e26', log: '#8a5a36', logEnd: '#d8b07a', drift: '#c9bfae',
  canvas: '#d99a3e', canvas2: '#bf8233', tarp: '#3f6f78', rope: '#d8c9a0',
  stone: '#a29d93', ember: '#ff8a3a', flame: '#ffc35a', soil: '#5b4430', soilWet: '#3f3022',
  roof: '#4d5a5f', roof2: '#3e494d', glass: '#a7cfe0', glow: '#ffcc73', door: '#6b3f2a', red: '#b7412e', white: '#f2eee4',
  denim: '#3f5d86', flannel: '#a53d32', flannel2: '#5a2a26', beanie: '#d9a032', beard: '#5a3a22', boot: '#4a3020', tote: '#e3d6b6',
  // Isla: an oatmeal fisherman's jumper, a rust bobble hat, dark leggings, green wellies, long auburn hair
  jumper: '#e6dcc4', jumper2: '#cfc2a4', bobble: '#c4552f', bobble2: '#f1e6cf', leggings: '#33363f', welly: '#3f6a48', hair: '#8a4a2a',
};
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
const CYL5 = new THREE.CylinderGeometry(0.5, 0.5, 1, 5);
const SPH = new THREE.IcosahedronGeometry(0.5, 0);
const SPH1 = new THREE.IcosahedronGeometry(0.5, 1);
const BALL = new THREE.SphereGeometry(0.5, 8, 6);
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
// smooth value noise in [0, 1), for colour drifts across the ground
function smooth(x, z, s, k) {
  const fx = x / s, fz = z / s, ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz;
  const e = (t) => t * t * (3 - 2 * t);
  const a = hash(ix, iz, k), b = hash(ix + 1, iz, k), c = hash(ix, iz + 1, k), d = hash(ix + 1, iz + 1, k);
  const top = a + (b - a) * e(tx), bot = c + (d - c) * e(tx);
  return top + (bot - top) * e(tz);
}
const shade = (hex, k) => { const c = new THREE.Color(hex); c.offsetHSL(0, 0, k); return '#' + c.getHexString(); };

function part(g, geo, color, x, y, z, sx, sy, sz, extra) {
  const m = new THREE.Mesh(geo, mat(color, extra));
  m.position.set(x, y, z); m.scale.set(sx, sy, sz);
  m.castShadow = true; m.receiveShadow = true;
  g.add(m);
  return m;
}
const box = (g, c, x, y, z, sx, sy, sz, e) => part(g, BOX, c, x, y, z, sx, sy, sz, e);
const cyl = (g, c, x, y, z, sx, sy, sz, e) => part(g, CYL, c, x, y, z, sx, sy, sz, e);
const ball = (g, c, x, y, z, sx, sy, sz, e) => part(g, SPH, c, x, y, z, sx, sy, sz, e);
// a log lying along x, of length L
function log(g, c, x, y, z, L, r, rotY = 0) {
  const m = part(g, CYL, c, x, y, z, r * 2, L, r * 2);
  m.rotation.set(0, rotY, Math.PI / 2, 'YXZ');
  return m;
}

// ---------- baking ----------
// Merge every mesh under g (deep) that is not live into one vertex-coloured mesh.
export function bake(g, shadow = true) {
  g.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(g.matrixWorld).invert();
  const parts = [];
  g.traverse((m) => {
    if (!m.isMesh || m.userData.live) return;
    let p = m.parent, live = false;
    while (p && p !== g) { if (p.userData.live) live = true; p = p.parent; }
    if (live || m.material.transparent) return;
    parts.push(m);
  });
  if (!parts.length) return g;
  let n = 0;
  const geos = [];
  const mm = new THREE.Matrix4();
  for (const m of parts) {
    mm.multiplyMatrices(inv, m.matrixWorld);
    const geo = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(mm);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const c = m.material.color;
    geos.push([geo, c]); n += geo.attributes.position.count;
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
// empty groups left after a bake are harmless, but drop them so traversals stay quick
function prune(g) { for (const c of [...g.children]) { if (c.isGroup) { prune(c); if (!c.children.length && !c.userData.live) g.remove(c); } } return g; }

// ---------- the ground ----------
export function buildGround(w) {
  const g = new THREE.Group();
  const vx = W + 1, vz = H + 1;
  const pos = new Float32Array(vx * vz * 3), col = new Float32Array(vx * vz * 3);
  const c = new THREE.Color(), cB = new THREE.Color();
  const cell = (x, z) => w.idx(Math.max(0, Math.min(W - 1, x)), Math.max(0, Math.min(H - 1, z)));
  for (let z = 0; z < vz; z++) for (let x = 0; x < vx; x++) {
    const i = z * vx + x;
    pos[i * 3] = x; pos[i * 3 + 1] = w.vh[i]; pos[i * 3 + 2] = z;
    // colour from the four cells round the vertex
    let wet = 0, path = 0, sand = 0;
    for (const [dx, dz] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
      const ci = cell(x + dx, z + dz);
      if (w.ground[ci] === 1) wet++;
      if (w.pathMask[ci]) path++;
      if (w.ground[ci] !== 1 && w.landDist[ci] <= 1.5) sand++;
    }
    const k = hash(x, z, 3), n2 = smooth(x, z, 9, 9) * 0.7 + smooth(x, z, 3, 4) * 0.3;
    if (wet === 4) { const d = w.waterDist[cell(x, z)]; c.set(PAL.sand2).lerp(c.clone().set(PAL.lakebed), Math.min(1, d / 3)); }
    else if (wet > 0) c.set(PAL.sand);
    else if (path >= 2) c.set(k < 0.5 ? PAL.path : PAL.path2);
    else if (sand >= 2) c.set(PAL.sand).lerp(new THREE.Color(PAL.grass), 0.25);
    else {
      c.set(PAL.grass2).lerp(cB.set(PAL.grass), Math.min(1, n2 * 1.6)).lerp(cB.set(PAL.meadow), Math.max(0, n2 - 0.55) * 2);
      c.offsetHSL(0, 0, (k - 0.5) * 0.025);
    }
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  const index = [];
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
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
  // the land beyond the map, so the edge never shows, except where the lake runs on past
  // both ends: there the water carries on into the haze
  const ends = channelEnds(w);
  const outer = new THREE.MeshStandardMaterial({ color: PAL.grass2, roughness: 1 });
  const slab = (x0, z0, x1, z1) => {
    if (x1 <= x0 || z1 <= z0) return;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), outer);
    m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, 0.2, (z0 + z1) / 2); m.receiveShadow = true;
    g.add(m);
  };
  const FAR = 260;
  slab(-FAR, -FAR, W + FAR, 0.3); slab(-FAR, H - 0.3, W + FAR, H + FAR);
  slab(-FAR, 0, 0.3, ends.west[0]); slab(-FAR, ends.west[1], 0.3, H);
  slab(W - 0.3, 0, W + FAR, ends.east[0]); slab(W - 0.3, ends.east[1], W + FAR, H);
  const fill = new THREE.Mesh(new THREE.PlaneGeometry(W + 2 * FAR, H + 2 * FAR), new THREE.MeshStandardMaterial({ color: PAL.lakebed, roughness: 1 }));
  fill.rotation.x = -Math.PI / 2; fill.position.set(W / 2, -1.2, H / 2);
  g.add(fill);
  // a dark wood all round, outside the map, leaving the channel open
  const ring = new THREE.Group();
  for (let i = 0; i < 420; i++) {
    const a = hash(i, 1) * Math.PI * 2, r = 0.5 + hash(i, 2) * 0.35;
    const x = W / 2 + Math.cos(a) * (W / 2 + 4 + r * 40), z = H / 2 + Math.sin(a) * (H / 2 + 4 + r * 40);
    if (x > -1 && x < W + 1 && z > -1 && z < H + 1) continue;
    if ((x < 0 && z > ends.west[0] - 3 && z < ends.west[1] + 3) || (x > W && z > ends.east[0] - 3 && z < ends.east[1] + 3)) continue;
    const t = tree({ sp: hash(i, 3) < 0.6 ? 'pine' : 'oak', s: 1 + hash(i, 4) * 0.5, stump: 0, fruit: 0 }, i);
    t.position.set(x, 0.2, z);
    ring.add(t);
  }
  // the path runs on past the map at both ends
  for (const p of [w.S.pathPts[0], w.S.pathPts[w.S.pathPts.length - 1]]) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(30, 2.4), new THREE.MeshStandardMaterial({ color: PAL.path, roughness: 1 }));
    strip.rotation.x = -Math.PI / 2; strip.position.set(p.x < W / 2 ? -14 : W + 14, 0.22, p.z); strip.receiveShadow = true;
    g.add(strip);
  }
  g.add(bake(ring));
  return g;
}

// where the lake's channel leaves the map at each end: the z range of water in the end columns
export function channelEnds(w) {
  const span = (x) => { let a = H, b = 0; for (let z = 0; z < H; z++) if (w.ground[w.idx(x, z)] === 1) { a = Math.min(a, z); b = Math.max(b, z + 1); } return a < b ? [a, b] : [H / 2, H / 2]; };
  return { west: span(0), east: span(W - 1) };
}
// the lake's surface: a tinted plane and a scrolling shimmer over it
export function buildWater(w) {
  const g = new THREE.Group();
  // over the lake and on past the ends of the channel; the land round it sits above it
  let x0 = W, z0 = H, x1 = 0, z1 = 0;
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) if (w.ground[w.idx(x, z)] === 1) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x + 1); z1 = Math.max(z1, z + 1); }
  x0 -= 3; z0 -= 3; x1 += 3; z1 += 3;
  if (x0 <= 0) x0 = -260;
  if (x1 >= W) x1 = W + 260;
  const LW = x1 - x0, LD = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const water = new THREE.Mesh(new THREE.PlaneGeometry(LW, LD, 1, 1),
    new THREE.MeshStandardMaterial({ color: PAL.water, transparent: true, opacity: 0.8, roughness: 0.55, metalness: 0 }));
  water.rotation.x = -Math.PI / 2; water.position.set(cx, -0.04, cz);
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
    sh.rotation.x = -Math.PI / 2; sh.position.set(cx, -0.02, cz);
    sh.name = 'shimmer';
    g.add(sh);
    g.userData.tex = tex;
  }
  g.userData.water = water;
  return g;
}

// ---------- trees and rocks ----------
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
    // oak and apple: a stout trunk and a round, lumpy crown
    const apple = o.sp === 'apple';
    const sc = apple ? 0.75 * s : s;
    cyl(g, PAL.trunk, 0, 0.9 * sc, 0, 0.45 * sc, 1.8 * sc, 0.45 * sc);
    const br = cyl(g, PAL.trunk, 0.35 * sc, 1.7 * sc, 0, 0.2 * sc, 0.9 * sc, 0.2 * sc); br.rotation.z = -0.6;
    const cols = apple ? [PAL.oak3, PAL.oak] : [PAL.oak, PAL.oak2, PAL.oak3];
    const lumps = [[0, 2.8, 0, 2.6], [0.9, 2.4, 0.4, 1.8], [-0.8, 2.5, -0.3, 1.9], [0.2, 3.4, -0.5, 1.7], [-0.3, 2.3, 0.9, 1.6]];
    lumps.forEach(([x, y, z, r], i) => ball(g, cols[i % cols.length], x * sc, y * sc, z * sc, r * sc, r * 0.85 * sc, r * sc));
    if (apple && o.fruit) {
      for (let i = 0; i < 8; i++) {
        const a = i * 0.8 + k * 6, rr = 1.2 + hash(seed, 20 + i) * 0.3;
        ball(g, PAL.apple, Math.cos(a) * rr * sc, (2.2 + hash(seed, 30 + i) * 1.2) * sc, Math.sin(a) * rr * sc, 0.26, 0.26, 0.26);
      }
    }
  }
  g.rotation.y = k * Math.PI * 2;
  return g;
}
function rock(o, seed) {
  const g = new THREE.Group();
  const s = (o.s || 1) * (0.6 + 0.4 * (o.left / 9));
  const m = part(g, DODE, hash(seed, 1) < 0.5 ? PAL.rock : PAL.rock2, 0, 0.45 * s, 0, 1.7 * s, 1.1 * s, 1.5 * s);
  m.rotation.y = hash(seed, 2) * 3;
  part(g, DODE, PAL.rock2, 0.6 * s, 0.25 * s, 0.4 * s, 0.8 * s, 0.6 * s, 0.7 * s);
  part(g, SPH, PAL.moss, -0.1 * s, 0.95 * s, 0, 0.9 * s, 0.2 * s, 0.8 * s);
  return g;
}
export function buildTrees(w) {
  const g = new THREE.Group();
  for (const o of w.things) {
    if (o.k !== 'tree' && o.k !== 'rock') continue;
    const m = o.k === 'tree' ? tree(o, o.id) : rock(o, o.id);
    m.position.set(o.x, w.heightAt(o.x, o.z) - 0.05, o.z);
    g.add(m);
  }
  return prune(bake(g));
}

// ---------- wild plants and things on the ground ----------
const FLOWER_COLS = ['#f2d04b', '#f6f1e6', '#e48aa0', '#8f8be0', '#f08a3c'];
function plant(o, seed) {
  const g = new THREE.Group();
  const k = hash(seed, 1);
  switch (o.sp) {
    case 'blackberry': case 'raspberry': {
      const leaf = o.sp === 'blackberry' ? '#3f6b35' : '#5d8a3e';
      for (let i = 0; i < 5; i++) { const a = i * 1.3 + k * 6; ball(g, i % 2 ? leaf : shade(leaf, 0.05), Math.cos(a) * 0.35, 0.45 + (i % 3) * 0.15, Math.sin(a) * 0.35, 0.8, 0.65, 0.8); }
      if (o.sp === 'raspberry') for (let i = 0; i < 4; i++) { const c = cyl(g, '#7a5a3a', (i - 1.5) * 0.2, 0.7, 0, 0.05, 1.3, 0.05); c.rotation.z = (i - 1.5) * 0.2; }
      if (o.ready) for (let i = 0; i < 12; i++) {
        const a = i * 0.9 + k * 3, r = 0.45 + hash(seed, i) * 0.15;
        ball(g, o.sp === 'blackberry' ? '#2b1838' : '#c8304a', Math.cos(a) * r, 0.35 + hash(seed, 40 + i) * 0.6, Math.sin(a) * r, 0.13, 0.13, 0.13);
      }
      break;
    }
    case 'hazel':
      for (let i = 0; i < 6; i++) { const a = i * 1.1 + k * 6; ball(g, i % 2 ? '#78a345' : '#6a9840', Math.cos(a) * 0.45, 0.7 + (i % 3) * 0.3, Math.sin(a) * 0.45, 1, 0.9, 1); }
      if (o.ready) for (let i = 0; i < 8; i++) { const a = i * 0.8; ball(g, '#9a6a3a', Math.cos(a) * 0.75, 0.8 + hash(seed, i) * 0.5, Math.sin(a) * 0.75, 0.15, 0.17, 0.15); }
      break;
    case 'garlic':
      for (let i = 0; i < 5; i++) { const l = box(g, '#4f8a3c', 0, 0.12, 0, 0.12, 0.02, 0.45); l.rotation.y = i * 1.25 + k; l.position.set(Math.cos(i * 1.25) * 0.12, 0.1, Math.sin(i * 1.25) * 0.12); }
      if (o.ready) for (let i = 0; i < 4; i++) { cyl(g, '#4f8a3c', (i - 1.5) * 0.12, 0.25, 0, 0.03, 0.4, 0.03); ball(g, '#f6f3ea', (i - 1.5) * 0.12, 0.47, 0, 0.14, 0.1, 0.14); }
      break;
    case 'mint':
      for (let i = 0; i < 7; i++) ball(g, '#5aa35a', (hash(seed, i) - 0.5) * 0.6, 0.15 + hash(seed, i + 9) * 0.15, (hash(seed, i + 3) - 0.5) * 0.6, 0.22, 0.14, 0.22);
      if (o.ready) for (let i = 0; i < 3; i++) part(g, CONE, '#b49ad8', (i - 1) * 0.18, 0.42, 0, 0.1, 0.24, 0.1);
      break;
    case 'flower': case 'orchid': {
      const n = o.sp === 'orchid' ? 3 : 6;
      for (let i = 0; i < n; i++) {
        const x = (hash(seed, i) - 0.5) * 0.7, z = (hash(seed, i + 7) - 0.5) * 0.7, hgt = 0.3 + hash(seed, i + 4) * 0.25 + (o.sp === 'orchid' ? 0.25 : 0);
        cyl(g, '#4f8a3c', x, hgt / 2, z, 0.03, hgt, 0.03);
        if (o.ready) ball(g, o.sp === 'orchid' ? '#d76fb4' : FLOWER_COLS[Math.floor(hash(seed, i + 2) * FLOWER_COLS.length)], x, hgt, z, 0.16, 0.1, 0.16);
      }
      ball(g, '#5f9a45', 0, 0.06, 0, 0.6, 0.12, 0.6);
      break;
    }
    case 'reeds':
      for (let i = 0; i < 7; i++) {
        const x = (hash(seed, i) - 0.5) * 0.7, z = (hash(seed, i + 7) - 0.5) * 0.7, hgt = 1 + hash(seed, i + 3) * 0.6;
        const st = cyl(g, '#7f9a4a', x, hgt / 2, z, 0.04, hgt, 0.04); st.rotation.z = (hash(seed, i + 5) - 0.5) * 0.2;
        if (o.ready && i % 2 === 0) cyl(g, '#6b4a2e', x, hgt - 0.15, z, 0.1, 0.3, 0.1);
      }
      break;
    case 'lily':
      for (let i = 0; i < 3; i++) { const p = part(g, CYL, '#4f8f45', (i - 1) * 0.5, 0.05, (hash(seed, i) - 0.5) * 0.5, 0.6, 0.03, 0.6); p.rotation.y = i; }
      if (o.ready) { ball(g, '#f3a6c2', 0, 0.15, 0, 0.3, 0.18, 0.3); ball(g, '#f6e27a', 0, 0.22, 0, 0.1, 0.06, 0.1); }
      break;
    default: break;
  }
  return g;
}
function pickup(o, seed) {
  const g = new THREE.Group();
  if (o.sp === 'stick') { for (let i = 0; i < 3; i++) log(g, '#7a5333', (i - 1) * 0.1, 0.05, (i - 1) * 0.12, 0.7 + i * 0.1, 0.035, i * 0.7); }
  if (o.sp === 'pebble') { for (let i = 0; i < 3; i++) part(g, DODE, i % 2 ? PAL.stone : PAL.rock, (hash(seed, i) - 0.5) * 0.4, 0.07, (hash(seed, i + 4) - 0.5) * 0.4, 0.22, 0.14, 0.2); }
  if (o.sp === 'drift') { log(g, PAL.drift, 0, 0.12, 0, 1.4, 0.12, 0); const b = log(g, PAL.drift, 0.4, 0.12, 0.15, 0.5, 0.06, 0.9); b.position.y = 0.1; }
  if (o.sp === 'flotsam') {
    box(g, '#c98a4a', 0, 0.1, 0, 0.6, 0.2, 0.4);
    const b = cyl(g, '#4aa36a', 0.4, 0.07, 0.3, 0.12, 0.4, 0.12); b.rotation.z = Math.PI / 2;
    log(g, PAL.drift, -0.3, 0.06, -0.3, 0.9, 0.06, 0.6);
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.03, 4, 10), mat(PAL.rope)); r.rotation.x = Math.PI / 2; r.position.set(-0.2, 0.05, 0.35); g.add(r);
  }
  if (o.sp === 'mushroom') for (let i = 0; i < 3; i++) {
    const x = (hash(seed, i) - 0.5) * 0.4, z = (hash(seed, i + 3) - 0.5) * 0.4;
    cyl(g, '#f0c060', x, 0.08, z, 0.06, 0.16, 0.06);
    const cap = part(g, CONE, '#f0a43a', x, 0.2, z, 0.26, 0.12, 0.26); cap.rotation.x = Math.PI;
  }
  g.rotation.y = o.rot || hash(seed, 9) * 6;
  return g;
}
export function buildPlants(w) {
  const g = new THREE.Group();
  for (const o of w.things) {
    if (o.k !== 'wild' && o.k !== 'pickup') continue;
    const m = o.k === 'wild' ? plant(o, o.id) : pickup(o, o.id);
    const y = o.k === 'wild' && o.sp === 'lily' ? 0 : w.heightAt(o.x, o.z);
    m.position.set(o.x, y, o.z);
    g.add(m);
  }
  return prune(bake(g, false));
}

// ---------- camp, builds and the house ----------
function tent(o) {
  const g = new THREE.Group();
  const shape = new THREE.Shape(); shape.moveTo(-1, 0); shape.lineTo(1, 0); shape.lineTo(0, 1.35); shape.lineTo(-1, 0);
  const prism = new THREE.ExtrudeGeometry(shape, { depth: 2, bevelEnabled: false });
  const t = new THREE.Mesh(prism, mat(PAL.canvas)); t.position.set(0, 0, -1); t.castShadow = t.receiveShadow = true; g.add(t);
  // the door flap, open
  const flap = new THREE.Shape(); flap.moveTo(-0.45, 0); flap.lineTo(0.45, 0); flap.lineTo(0, 0.95);
  const f = new THREE.Mesh(new THREE.ShapeGeometry(flap), mat('#3a2a1e', { side: THREE.DoubleSide })); f.position.set(0, 0.01, 1.01); g.add(f);
  cyl(g, PAL.woodDark, 0, 0.7, 1.05, 0.05, 1.45, 0.05);
  for (const s of [-1, 1]) { const r = cyl(g, PAL.rope, s * 1.2, 0.35, 1.25, 0.02, 1.2, 0.02); r.rotation.z = s * 0.9; }
  if (o.tarp) {
    const tp = box(g, PAL.tarp, 0, 1.75, 0, 2.8, 0.04, 2.8); tp.rotation.z = 0.08;
    for (const [x, z] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) cyl(g, PAL.woodDark, x, 0.88, z, 0.06, 1.76, 0.06);
  }
  // a rolled mat and a pack beside the door
  log(g, '#5f7a6a', 1.25, 0.12, 0.7, 0.7, 0.12, Math.PI / 2);
  box(g, '#6a7f4a', -1.3, 0.3, 0.8, 0.4, 0.6, 0.3);
  return g;
}
function campfire(o) {
  const g = new THREE.Group();
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; part(g, DODE, i % 2 ? PAL.stone : PAL.rock2, Math.cos(a) * 0.55, 0.1, Math.sin(a) * 0.55, 0.3, 0.22, 0.28); }
  for (let i = 0; i < 3; i++) { const l = log(g, PAL.log, 0, 0.15, 0, 0.8, 0.07, i * 1.05); l.rotation.x = 0.25; }
  const fire = new THREE.Group(); fire.userData.live = true; fire.name = 'flame';
  const f1 = part(fire, CONE, PAL.flame, 0, 0.45, 0, 0.35, 0.6, 0.35, { emissive: PAL.flame, emissiveIntensity: 1.2 });
  const f2 = part(fire, CONE, PAL.ember, 0.06, 0.35, 0.04, 0.42, 0.42, 0.42, { emissive: PAL.ember, emissiveIntensity: 1 });
  f1.castShadow = f2.castShadow = false;
  g.add(fire);
  // a kettle on a little stand
  box(g, '#444', 0.25, 0.3, -0.25, 0.04, 0.6, 0.04);
  ball(g, '#5a6a72', 0.25, 0.62, -0.1, 0.25, 0.2, 0.25);
  return g;
}
function seat(o) {
  const g = new THREE.Group();
  for (const s of [-0.7, 0.7]) cyl(g, PAL.trunk, s, 0.2, 0, 0.4, 0.4, 0.4);
  log(g, PAL.log, 0, 0.5, 0, 2, 0.22, 0);
  box(g, PAL.logEnd, 0, 0.66, 0, 1.6, 0.05, 0.32);
  return g;
}
function gardenBed(o) {
  const g = new THREE.Group();
  for (const [x, z, sx, sz] of [[0, -0.95, 2, 0.1], [0, 0.95, 2, 0.1], [-0.95, 0, 0.1, 2], [0.95, 0, 0.1, 2]]) box(g, PAL.woodLight, x, 0.15, z, sx, 0.3, sz);
  box(g, o.watered ? PAL.soilWet : PAL.soil, 0, 0.22, 0, 1.8, 0.1, 1.8);
  if (o.crop) {
    const c = CROPS[o.crop];
    const t = o.ready ? 1 : Math.min(0.85, 0.15 + 0.7 * o.grown / c.days);
    const fruit = { carrot: '#e8822e', lettuce: '#8fcf5a', potato: '#b08a55', tomato: '#d8402e', strawberry: '#e23a4a', pumpkin: '#e88a2a' }[o.crop];
    for (let i = 0; i < 4; i++) {
      const x = (i % 2 - 0.5) * 0.9, z = (Math.floor(i / 2) - 0.5) * 0.9;
      if (o.crop === 'pumpkin' && i % 2) continue;
      if (o.crop === 'lettuce') { ball(g, i % 2 ? '#8fcf5a' : '#7cbf4c', x, 0.3 + t * 0.15, z, 0.6 * t + 0.1, 0.4 * t + 0.1, 0.6 * t + 0.1); continue; }
      const leaf = o.crop === 'potato' ? '#5f9a40' : '#4f9a3a';
      if (o.crop === 'tomato') { cyl(g, '#8a6a3a', x, 0.27 + t * 0.5, z, 0.04, t * 1, 0.04); }
      ball(g, leaf, x, 0.3 + t * (o.crop === 'tomato' ? 0.6 : 0.2), z, 0.5 * t + 0.1, 0.4 * t + 0.08, 0.5 * t + 0.1);
      if (o.ready) {
        if (o.crop === 'pumpkin') ball(g, fruit, x + 0.3, 0.45, z, 0.65, 0.5, 0.65);
        else if (o.crop === 'carrot') part(g, CONE, fruit, x, 0.3, z, 0.14, 0.12, 0.14);
        else if (o.crop !== 'potato') for (let j = 0; j < 3; j++) ball(g, fruit, x + (j - 1) * 0.15, 0.4 + t * 0.5, z + 0.18, 0.14, 0.14, 0.14);
      }
    }
  }
  return g;
}
function workbench() {
  const g = new THREE.Group();
  box(g, PAL.woodLight, 0, 0.9, 0, 2, 0.12, 0.8);
  for (const [x, z] of [[-0.9, -0.3], [0.9, -0.3], [-0.9, 0.3], [0.9, 0.3]]) box(g, PAL.wood, x, 0.42, z, 0.1, 0.84, 0.1);
  box(g, PAL.wood, 0, 0.3, 0, 1.8, 0.06, 0.6);
  box(g, '#7a7a7a', -0.5, 1.02, 0.1, 0.4, 0.12, 0.2);
  box(g, PAL.woodDark, 0.4, 0.99, -0.1, 0.5, 0.05, 0.08);
  log(g, PAL.logEnd, 0.6, 1.05, 0.2, 0.4, 0.08, 0.4);
  return g;
}
function stall(o) {
  const g = new THREE.Group();
  box(g, PAL.woodLight, 0, 0.85, 0, 2, 0.1, 0.9);
  for (const [x, z] of [[-0.9, -0.38], [0.9, -0.38], [-0.9, 0.38], [0.9, 0.38]]) box(g, PAL.wood, x, 0.42, z, 0.1, 0.84, 0.1);
  for (const x of [-0.9, 0.9]) box(g, PAL.wood, x, 1.5, -0.38, 0.1, 1.3, 0.1);
  const roof = box(g, '#c86a4a', 0, 2.15, -0.05, 2.3, 0.07, 1.1); roof.rotation.x = 0.25;
  for (let i = 0; i < 5; i++) box(g, i % 2 ? PAL.white : '#c86a4a', -0.92 + i * 0.46, 2.0, 0.48, 0.46, 0.2, 0.03);
  // the honesty box: a tin with a slot
  box(g, '#5f7f8a', 0.7, 1.0, -0.2, 0.32, 0.22, 0.24);
  box(g, '#222', 0.7, 1.115, -0.2, 0.18, 0.01, 0.03);
  // what is on it, as small coloured lumps
  const keys = Object.keys(o.stock || {});
  keys.slice(0, 6).forEach((k, i) => {
    const n = Math.min(3, o.stock[k]);
    const col = stockColour(k);
    for (let j = 0; j < n; j++) ball(g, col, -0.75 + i * 0.27, 0.96 + j * 0.08, 0.15 - j * 0.1, 0.2, 0.15, 0.2);
  });
  if (o.sign) { box(g, PAL.woodLight, -1.25, 0.9, 0.3, 0.06, 1.8, 0.06); box(g, '#f3ead6', -1.25, 1.55, 0.36, 0.7, 0.45, 0.05); box(g, '#4a7a5a', -1.25, 1.6, 0.39, 0.5, 0.06, 0.01); box(g, '#c8553d', -1.25, 1.48, 0.39, 0.4, 0.05, 0.01); }
  if (o.flowers > 0) { cyl(g, '#a7cfe0', -0.5, 1.0, -0.3, 0.16, 0.22, 0.16); for (let i = 0; i < 4; i++) ball(g, FLOWER_COLS[i], -0.5 + (i - 1.5) * 0.06, 1.22 + (i % 2) * 0.06, -0.3, 0.12, 0.1, 0.12); }
  return g;
}
const stockColour = (k) => {
  const b = item(k);
  if (!b) return '#ccc';
  const m = { fish: '#9aa7ae', cooked: '#d89a4a', crafted: '#c8a06a', berry: '#5a2a4a', flower: '#e48aa0', egg: '#f3ead6', veg: '#7cbf4c' };
  for (const t of b.tags) if (m[t]) return m[t];
  return '#d8c89a';
};
function hammock() {
  const g = new THREE.Group();
  for (const x of [-1.4, 1.4]) { cyl(g, PAL.log, x, 0.9, 0, 0.18, 1.8, 0.18); }
  log(g, PAL.log, 0, 1.75, 0, 3, 0.07, 0);
  const cloth = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 2.3, 10, 1, true, Math.PI * 0.6, Math.PI * 0.8), mat('#d8705a', { side: THREE.DoubleSide }));
  cloth.rotation.z = Math.PI / 2; cloth.rotation.x = Math.PI; cloth.position.y = 1.0; cloth.castShadow = true;
  g.add(cloth);
  for (const s of [-1, 1]) { const r = cyl(g, PAL.rope, s * 1.27, 1.25, 0, 0.02, 0.6, 0.02); r.rotation.z = s * 0.9; }
  return g;
}
// a tyre swing from a little frame of poles; the seat swings (live)
function swing() {
  const g = new THREE.Group();
  for (const s of [-1, 1]) for (const d of [-1, 1]) { const p = cyl(g, PAL.log, s * 0.9, 1.3, d * 0.5, 0.14, 2.7, 0.14); p.rotation.x = -d * 0.18; }
  log(g, PAL.log, 0, 2.55, 0, 2.1, 0.09, 0);
  const seat = new THREE.Group(); seat.position.y = 2.55; seat.userData.live = true; seat.name = 'swing'; g.add(seat);
  cyl(seat, PAL.rope, 0, -0.75, 0, 0.03, 1.5, 0.03);
  const t = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.14, 6, 14), mat('#2e2e30')); t.position.y = -1.6; t.castShadow = true; seat.add(t);
  return g;
}
// the old boathouse on the far shore: a sagging roof on posts, half the planks gone
function ruin() {
  const g = new THREE.Group();
  const grey = '#8a8478', grey2 = '#6f695f';
  box(g, grey2, 0, 0.08, 0, 3.2, 0.16, 3.2);
  for (const [x, z] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) cyl(g, grey2, x, 1.1, z, 0.18, 2.2, 0.18);
  for (let i = 0; i < 7; i++) { if (i === 2 || i === 5) continue; box(g, i % 2 ? grey : grey2, -1.45, 0.3 + i * 0.27, 0, 0.08, 0.22, 2.9); box(g, i % 2 ? grey2 : grey, 0, 0.3 + i * 0.27, -1.45, 2.9, 0.22, 0.08); }
  const r1 = box(g, PAL.roof2, -0.7, 2.55, 0, 1.9, 0.08, 3.4); r1.rotation.z = 0.45;
  const r2 = box(g, PAL.roof, 0.85, 2.3, 0.3, 1.9, 0.08, 2.4); r2.rotation.z = -0.62; r2.rotation.x = 0.12;
  // an old upturned hull, some crates and a coil of rope inside
  const hull = boat(); hull.remove(hull.userData.oars); hull.rotation.set(Math.PI, 0.3, 0); hull.position.set(0.2, 0.55, 0.1); hull.scale.setScalar(0.8); g.add(hull);
  box(g, '#a86a35', 1.0, 0.35, 1.0, 0.5, 0.5, 0.5);
  const rp = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.07, 4, 10), mat(PAL.rope)); rp.rotation.x = Math.PI / 2; rp.position.set(-0.8, 0.22, 0.9); g.add(rp);
  for (let i = 0; i < 6; i++) ball(g, i % 2 ? '#6f8f45' : '#5d7d3a', (hash(i, 7) - 0.5) * 3.4, 0.25, (hash(i, 8) - 0.5) * 3.4, 0.7, 0.4, 0.7);
  return g;
}
function coop(o) {
  const g = new THREE.Group();
  for (const [x, z] of [[-0.8, -0.6], [0.8, -0.6], [-0.8, 0.6], [0.8, 0.6]]) box(g, PAL.wood, x, 0.35, z, 0.12, 0.7, 0.12);
  box(g, '#d8c7a2', 0, 1.2, 0, 1.8, 1, 1.4);
  for (let i = 0; i < 5; i++) box(g, '#c8b48c', -0.72 + i * 0.36, 1.2, 0.71, 0.04, 1, 0.02);
  const r1 = box(g, PAL.red, 0, 1.95, -0.38, 2.1, 0.08, 0.95); r1.rotation.x = 0.6;
  const r2 = box(g, PAL.red, 0, 1.95, 0.38, 2.1, 0.08, 0.95); r2.rotation.x = -0.6;
  box(g, '#3a2a1e', 0.4, 1.05, 0.72, 0.4, 0.45, 0.02);
  const ramp = box(g, PAL.woodLight, 0.4, 0.45, 1.25, 0.45, 0.04, 1.2); ramp.rotation.x = 0.7;
  // a little run of wire round the yard
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; box(g, PAL.woodDark, Math.cos(a) * 1.45, 0.3, Math.sin(a) * 1.45, 0.06, 0.6, 0.06); }
  box(g, '#e6d29a', -0.5, 0.1, 1.0, 0.35, 0.18, 0.25);                       // the feeder
  if (o.eggs) for (let i = 0; i < Math.min(4, o.eggs); i++) ball(g, PAL.white, -0.7 + i * 0.15, 0.78, 0.2, 0.12, 0.15, 0.12);
  return g;
}
function dock(o) {
  const g = new THREE.Group();
  const [dx, dz] = o.dir;
  const ang = Math.atan2(dx, dz);
  const L = o.deck.length + 0.6;
  const deck = new THREE.Group();
  deck.rotation.y = ang;
  for (let i = 0; i < L * 3; i++) box(deck, i % 2 ? PAL.woodLight : shade(PAL.woodLight, -0.05), 0, 0.3, 0.2 + i / 3, 1.7, 0.08, 0.3);
  for (let i = 1; i <= Math.ceil(L / 2); i++) for (const s of [-0.8, 0.8]) cyl(deck, PAL.woodDark, s, -0.4, i * 2 - 0.2, 0.18, 1.5, 0.18);
  for (const s of [-0.8, 0.8]) cyl(deck, PAL.woodDark, s, 0.55, L, 0.2, 0.6, 0.2);
  g.add(deck);
  return g;
}
export function boat(o = {}) {
  const g = new THREE.Group();
  const hull = new THREE.Group(); g.add(hull);
  const shape = new THREE.Shape();
  shape.moveTo(0, 1.6); shape.quadraticCurveTo(0.75, 0.9, 0.7, -0.9); shape.lineTo(0.55, -1.3); shape.lineTo(-0.55, -1.3); shape.lineTo(-0.7, -0.9); shape.quadraticCurveTo(-0.75, 0.9, 0, 1.6);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.5, bevelEnabled: false });
  const h = new THREE.Mesh(geo, mat('#5f8a9a')); h.rotation.x = Math.PI / 2; h.position.y = 0.35; h.castShadow = true; hull.add(h);
  const inner = new THREE.Mesh(geo, mat(PAL.woodLight)); inner.rotation.x = Math.PI / 2; inner.scale.set(0.85, 0.88, 0.6); inner.position.y = 0.38; hull.add(inner);
  box(hull, '#e8e0cc', 0, 0.36, 0.15, 1.42, 0.04, 0.02);
  for (const z of [-0.6, 0.5]) box(hull, PAL.wood, 0, 0.25, z, 1.3, 0.06, 0.32);
  const oars = new THREE.Group(); oars.userData.live = true; oars.name = 'oars'; g.add(oars);
  for (const s of [-1, 1]) { const oar = new THREE.Group(); oar.position.set(s * 0.7, 0.35, 0); oars.add(oar); const sh = log(oar, PAL.woodLight, s * 0.7, 0, 0, 1.6, 0.03, 0); sh.rotation.z = Math.PI / 2 + s * 0.25; box(oar, PAL.woodLight, s * 1.45, -0.18, 0, 0.4, 0.03, 0.16); }
  g.userData.oars = oars;
  return g;
}
function siteMarker(o, spec) {
  // a pile of planks, some stakes and string, and a frame that rises as the work goes on
  const g = new THREE.Group();
  const done = 1 - o.left / spec.hours;
  for (let i = 0; i < 4; i++) box(g, i % 2 ? PAL.woodLight : PAL.wood, -0.6, 0.06 + i * 0.1, 0.9, 1.6, 0.08, 0.25);
  box(g, '#7a7a7a', 0.7, 0.15, 0.9, 0.3, 0.3, 0.3);
  return { g, done };
}

// ---------- the house ----------
// a log wall along x from x0 to x1 at z, height h, with gaps for openings [{at, w, y0, y1}]
function logWall(g, len, h, openings = [], colA = PAL.log, colB = shade(PAL.log, -0.06)) {
  const r = 0.17, rows = Math.round(h / (r * 2));
  for (let i = 0; i < rows; i++) {
    const y = r + i * r * 2;
    // split the log round any openings at this height
    let segs = [[-len / 2, len / 2]];
    for (const op of openings) if (y > op.y0 && y < op.y1) segs = segs.flatMap(([a, b]) => (op.at - op.w / 2 > b || op.at + op.w / 2 < a ? [[a, b]] : [[a, op.at - op.w / 2], [op.at + op.w / 2, b]]).filter(([p, q]) => q - p > 0.05));
    for (const [a, b] of segs) log(g, i % 2 ? colA : colB, (a + b) / 2, y, 0, b - a + (a === -len / 2 || b === len / 2 ? 0.3 : 0), r, 0);
  }
}
// a box room of log walls, w along x and d along z, with a door on one side and windows
function room(w, d, h, { door = null, windows = [], col } = {}) {
  const g = new THREE.Group();
  const sides = [
    { len: w, pos: [0, 0, d / 2], rot: 0, k: 'S' }, { len: w, pos: [0, 0, -d / 2], rot: 0, k: 'N' },
    { len: d, pos: [w / 2, 0, 0], rot: Math.PI / 2, k: 'E' }, { len: d, pos: [-w / 2, 0, 0], rot: Math.PI / 2, k: 'W' },
  ];
  const lights = [];
  for (const s of sides) {
    const wall = new THREE.Group(); wall.position.set(...s.pos); wall.rotation.y = s.rot; g.add(wall);
    const ops = [];
    if (door && door.side === s.k) ops.push({ at: door.at, w: 1.1, y0: -1, y1: 2.1 });
    for (const win of windows.filter((q) => q.side === s.k)) ops.push({ at: win.at, w: 1, y0: 0.9, y1: 1.9 });
    logWall(wall, s.len, h, ops, col, col && shade(col, -0.06));
    for (const op of ops) {
      if (op.y0 < 0) { box(wall, PAL.door, op.at, 1.0, 0, 1.0, 2.0, 0.12); box(wall, PAL.brass || '#c9a13a', op.at + 0.35, 1.0, 0.08, 0.08, 0.08, 0.06); }
      else {
        const gl = box(wall, PAL.glass, op.at, 1.4, 0, 0.9, 0.9, 0.06, { emissive: '#000000' });
        gl.userData.live = true; gl.castShadow = false; lights.push(gl);
        box(wall, PAL.white, op.at, 1.4, 0.04, 0.95, 0.06, 0.06); box(wall, PAL.white, op.at, 1.4, 0.04, 0.06, 0.95, 0.06);
        box(wall, PAL.woodDark, op.at, 0.92, 0.12, 1.1, 0.06, 0.2);
      }
    }
  }
  box(g, PAL.woodLight, 0, 0.05, 0, w - 0.2, 0.1, d - 0.2);
  g.userData.lights = lights;
  return g;
}
function gable(g, w, d, y, col = PAL.roof, ridgeAlongX = true) {
  const L = ridgeAlongX ? w : d, span = ridgeAlongX ? d : w;
  const pitch = 0.6, half = span / 2 + 0.35, slope = half / Math.cos(pitch);
  for (const s of [-1, 1]) {
    const r = box(g, s > 0 ? col : shade(col, -0.05), 0, y + Math.sin(pitch) * slope / 2, s * Math.cos(pitch) * slope / 2, L + 0.6, 0.14, slope);
    r.rotation.x = s * pitch;
    if (!ridgeAlongX) { r.position.set(s * Math.cos(pitch) * slope / 2, y + Math.sin(pitch) * slope / 2, 0); r.rotation.set(0, 0, -s * pitch); r.scale.set(slope, 0.14, L + 0.6); }
  }
  // the gable ends
  const tri = new THREE.Shape(); tri.moveTo(-span / 2, 0); tri.lineTo(span / 2, 0); tri.lineTo(0, Math.tan(pitch) * span / 2); tri.lineTo(-span / 2, 0);
  const tg = new THREE.ExtrudeGeometry(tri, { depth: 0.2, bevelEnabled: false });
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(tg, mat(shade(PAL.log, 0.04)));
    if (ridgeAlongX) { m.rotation.y = Math.PI / 2; m.position.set(s * L / 2 - 0.1, y, 0); }
    else m.position.set(0, y, s * L / 2 - 0.1);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  }
}
export function buildHouse(w) {
  const g = new THREE.Group();
  const p = w.S.plot, y0 = w.heightAt(p.x + 3, p.z + 2.5);
  g.position.set(0, y0, 0);
  const lights = [];
  const at = (b) => { const [sx, sz, ww, dd] = HOUSE_SLOTS[b]; return { cx: p.x + sx + ww / 2, cz: p.z + sz + dd / 2, w: ww, d: dd }; };
  const bOf = (b) => w.builds(b)[0];
  const done = (b) => { const o = bOf(b); return o && o.done; };
  // a stone footing under the whole plot once anything stands
  const any = ['frame', 'cabin', 'porch', 'kitchen', 'bathroom', 'bedroom'].some((b) => bOf(b));
  if (!any) {
    // pegs and string mark out the plot
    const a = at('cabin');
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(g, PAL.woodLight, a.cx + x * a.w / 2, 0.3, a.cz + z * a.d / 2, 0.08, 0.6, 0.08);
    for (const [x, z, sx, sz] of [[0, -1, 1, 0], [0, 1, 1, 0], [-1, 0, 0, 1], [1, 0, 0, 1]]) box(g, '#e8e0cc', a.cx + x * a.w / 2, 0.5, a.cz + z * a.d / 2, sx * a.w + 0.02, 0.02, sz * a.d + 0.02);
    return bake(g);
  }
  // the frame: posts and beams (shown until the cabin's walls go up)
  const a = at('cabin');
  const frameO = bOf('frame'), cabinO = bOf('cabin');
  const frameUp = frameO ? (frameO.done ? 1 : 1 - frameO.left / 4) : 0;
  if (frameO) box(g, PAL.stone, a.cx, 0.12, a.cz, a.w + 0.3, 0.24, a.d + 0.3);
  if (frameO && !done('cabin')) {
    const hgt = 2.6 * Math.max(0.15, frameUp);
    for (let i = 0; i <= 3; i++) for (const z of [-1, 1]) box(g, PAL.woodLight, a.cx - a.w / 2 + i * a.w / 3, hgt / 2 + 0.2, a.cz + z * a.d / 2, 0.22, hgt, 0.22);
    for (const z of [-1, 1]) box(g, PAL.woodLight, a.cx - a.w / 2 + 1.5, 1.2, a.cz, 0.2, 2.2 * frameUp, 0.2);
    if (frameUp >= 1) {
      for (const z of [-1, 1]) box(g, PAL.wood, a.cx, 2.75, a.cz + z * a.d / 2, a.w + 0.2, 0.22, 0.22);
      for (const x of [-1, 1]) box(g, PAL.wood, a.cx + x * a.w / 2, 2.75, a.cz, 0.22, 0.22, a.d + 0.2);
      // rafters
      for (let i = 0; i <= 4; i++) for (const s of [-1, 1]) { const r = box(g, PAL.woodLight, a.cx - a.w / 2 + i * a.w / 4, 3.4, a.cz + s * a.d / 4, 0.14, 0.14, a.d / 2 * 1.25); r.rotation.x = s * 0.6; }
    }
    if (cabinO && !cabinO.done) {
      // the walls rising log by log
      const t = 1 - cabinO.left / 5;
      const rm = room(a.w, a.d, 2.7 * Math.max(0.12, t), { door: { side: 'S', at: 0 }, windows: [], col: PAL.log });
      rm.position.set(a.cx, 0.24, a.cz); g.add(rm);
    }
  }
  if (done('cabin')) {
    const rm = room(a.w, a.d, 2.7, { door: { side: 'S', at: 0 }, windows: [{ side: 'S', at: -1.8 }, { side: 'S', at: 1.8 }, { side: 'E', at: 0 }, { side: 'W', at: 0 }, { side: 'N', at: 1.2 }] });
    rm.position.set(a.cx, 0.24, a.cz); g.add(rm); lights.push(...rm.userData.lights);
    const roofG = new THREE.Group(); roofG.position.set(a.cx, 0, a.cz); g.add(roofG);
    gable(roofG, a.w, a.d, 2.95, PAL.roof, true);
    // the chimney and a stovepipe
    box(g, PAL.stone, a.cx + a.w / 2 - 0.8, 3.6, a.cz - 0.9, 0.6, 2, 0.6);
    // a doormat and a lantern by the door
    box(g, '#8a4a3a', a.cx, 0.26, a.cz + a.d / 2 + 0.5, 1.2, 0.03, 0.6);
    const lant = box(g, PAL.glow, a.cx + 0.85, 2.1, a.cz + a.d / 2 + 0.15, 0.18, 0.26, 0.18, { emissive: '#000000' });
    lant.userData.live = true; lights.push(lant);
    if (done('loft')) {
      // a dormer on the south slope, and the dish that brings the internet home
      const dm = room(2, 1.4, 1.2, { windows: [{ side: 'S', at: 0 }], col: PAL.log });
      dm.position.set(a.cx - 1, 3.3, a.cz + 0.6); g.add(dm); lights.push(...dm.userData.lights);
      const dr = new THREE.Group(); dr.position.set(a.cx - 1, 0, a.cz + 0.6); g.add(dr);
      gable(dr, 1.4, 2, 4.5, PAL.roof2, false);
      const dish = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 6, 0, Math.PI * 2, 0, Math.PI / 3), mat('#e8e8e8', { side: THREE.DoubleSide }));
      dish.position.set(a.cx + 1.6, 4.4, a.cz + 0.3); dish.rotation.x = -1.1; dish.castShadow = true; g.add(dish);
      box(g, '#999', a.cx + 1.6, 4.1, a.cz + 0.3, 0.06, 0.6, 0.06);
    }
  }
  // the rooms round it
  const ext = (b, opts) => {
    const o = bOf(b);
    if (!o) return;
    const s = at(b);
    const t = o.done ? 1 : 1 - o.left / 4;
    if (b === 'porch') {
      box(g, PAL.woodLight, s.cx, 0.22, s.cz, s.w, 0.12, s.d);
      if (o.done) {
        for (const x of [-1, 1]) for (const z of [1]) box(g, PAL.wood, s.cx + x * (s.w / 2 - 0.1), 1.35, s.cz + z * (s.d / 2 - 0.1), 0.16, 2.3, 0.16);
        box(g, PAL.wood, s.cx, 0.75, s.cz + s.d / 2 - 0.1, s.w, 0.08, 0.08);
        for (let i = 0; i < 12; i++) if (Math.abs(i - 5.5) > 1.2) box(g, PAL.woodLight, s.cx - s.w / 2 + 0.25 + i * (s.w - 0.5) / 11, 0.5, s.cz + s.d / 2 - 0.1, 0.06, 0.5, 0.06);
        const pr = box(g, PAL.roof2, s.cx, 2.65, s.cz - 0.1, s.w + 0.4, 0.1, s.d + 0.5); pr.rotation.x = 0.18;
        // a rocking chair and a plant
        box(g, PAL.woodDark, s.cx - 2, 0.65, s.cz - 0.2, 0.6, 0.08, 0.6); box(g, PAL.woodDark, s.cx - 2, 1.0, s.cz - 0.5, 0.6, 0.7, 0.08);
        log(g, PAL.woodDark, s.cx - 2, 0.32, s.cz - 0.2, 0.6, 0.04, Math.PI / 2).rotation.z = 0.4;
        cyl(g, '#b5653e', s.cx + 2.2, 0.45, s.cz - 0.3, 0.4, 0.4, 0.4); ball(g, '#5f9a45', s.cx + 2.2, 0.85, s.cz - 0.3, 0.7, 0.6, 0.7);
      } else for (let i = 0; i < 3; i++) box(g, PAL.woodLight, s.cx - 1 + i, 0.4, s.cz, 0.15, 0.5 * t + 0.1, 0.15);
      return;
    }
    const h = 2.4;
    const rm = room(s.w, s.d, h * (o.done ? 1 : Math.max(0.12, t)), { ...opts, col: opts.col });
    rm.position.set(s.cx, 0.24, s.cz); g.add(rm);
    if (o.done) {
      lights.push(...rm.userData.lights);
      const rg = new THREE.Group(); rg.position.set(s.cx, 0, s.cz); g.add(rg);
      gable(rg, s.w, s.d, h + 0.25, opts.roof || PAL.roof2, s.w >= s.d);
      if (b === 'kitchen') { cyl(g, '#333', s.cx + 0.8, h + 1.6, s.cz - 0.6, 0.18, 1.6, 0.18); cyl(g, '#333', s.cx + 0.8, h + 2.45, s.cz - 0.6, 0.3, 0.12, 0.3); }
      if (b === 'bathroom') cyl(g, '#8aa', s.cx - 0.6, h + 0.9, s.cz, 0.12, 0.8, 0.12);
    }
  };
  ext('porch');
  ext('kitchen', { windows: [{ side: 'S', at: 0 }, { side: 'E', at: 0 }], col: shade(PAL.log, 0.05) });
  ext('bathroom', { windows: [{ side: 'W', at: 0 }], col: '#b9a487', roof: PAL.roof });
  ext('bedroom', { windows: [{ side: 'N', at: -1.5 }, { side: 'N', at: 1.5 }, { side: 'W', at: 0 }], col: shade(PAL.log, -0.03) });
  // sites for parts not started visually yet: a pile of materials on the plot
  for (const b of ['frame', 'cabin', 'kitchen', 'bathroom', 'bedroom', 'loft']) {
    const o = bOf(b);
    if (o && !o.done) { const sm = siteMarker(o, { hours: 5 }); const s = at(b); sm.g.position.set(s.cx + s.w / 2 + 0.4, 0, s.cz + s.d / 2 + 1.4); g.add(sm.g); }
  }
  bake(g);
  g.userData.lights = lights;
  return g;
}

// every build that is not part of the house
export function buildBuilds(w) {
  const g = new THREE.Group();
  const live = { fires: [], coops: [], swings: [] };
  const place = (m, o, y) => { m.position.set(o.x, y != null ? y : w.heightAt(o.x, o.z), o.z); g.add(m); return m; };
  for (const o of w.things) {
    if (o.k === 'tent') { const t = tent(o); t.rotation.y = 0; place(t, o); continue; }
    if (o.k === 'mailbox') {
      const m = new THREE.Group();
      box(m, PAL.woodDark, 0, 0.55, 0, 0.12, 1.1, 0.12);
      const bx = box(m, '#4a6a8a', 0, 1.2, 0, 0.35, 0.32, 0.6);
      const roofm = cyl(m, '#4a6a8a', 0, 1.36, 0, 0.35, 0.6, 0.35); roofm.rotation.x = Math.PI / 2;
      const flag = box(m, PAL.red, 0.2, 1.4, 0.1, 0.03, 0.3, 0.05); flag.userData.live = true; flag.name = 'flag';
      m.userData.flag = flag;
      place(m, o);
      g.userData.mailFlag = flag;
      continue;
    }
    if (o.k === 'signal') {
      const m = new THREE.Group();
      part(m, DODE, PAL.rock, 0, 0.8, 0, 2.6, 1.7, 2.3).rotation.y = 0.4;
      part(m, SPH, PAL.moss, -0.3, 1.55, 0.2, 1.4, 0.25, 1.2);
      // a little sign: one bar of signal, painted
      box(m, PAL.woodDark, 1.4, 0.6, 0.8, 0.08, 1.2, 0.08);
      box(m, '#f3ead6', 1.4, 1.2, 0.85, 0.6, 0.4, 0.05);
      for (let i = 0; i < 4; i++) box(m, i === 0 ? '#3a8a4a' : '#bbb', 1.25 + i * 0.1, 1.08 + i * 0.05, 0.89, 0.06, 0.1 + i * 0.1, 0.02);
      place(m, o);
      continue;
    }
    if (o.k === 'ruin') { place(ruin(o), o); continue; }
    if (o.k !== 'build' || ['frame', 'cabin', 'porch', 'kitchen', 'bathroom', 'bedroom', 'loft'].includes(o.b)) continue;
    let m = null;
    const spec = { hours: { stall: 1, hammock: 1, coop: 2, dock: 3, boat: 5 }[o.b] || 1 };
    if (!o.done) {
      // a site: the outline, a pile of planks, and the thing itself rising if it has a shape
      const sm = siteMarker(o, spec);
      m = sm.g;
      if (o.b === 'boat') { const b = boat(); b.scale.setScalar(0.5 + 0.5 * sm.done); b.position.y = -0.1; m.add(b); place(m, o, 0); continue; }
      if (o.b === 'dock') { const d = dock(o); d.scale.set(1, 1, Math.max(0.15, sm.done)); m.add(d); m.children.slice(0, 5).forEach((c) => { c.position.x -= 1.5; }); place(m, o); continue; }
      place(m, o);
      continue;
    }
    switch (o.b) {
      case 'campfire': m = campfire(o); live.fires.push(m); break;
      case 'seat': m = seat(o); break;
      case 'bed': m = gardenBed(o); break;
      case 'workbench': m = workbench(o); break;
      case 'stall': m = stall(o); break;
      case 'hammock': m = hammock(o); break;
      case 'swing': m = swing(o); live.swings.push(m); break;
      case 'coop': m = coop(o); live.coops.push({ m, o }); break;
      case 'dock': m = dock(o); place(m, { x: o.land.x + 0.5, z: o.land.z + 0.5 }, w.heightAt(o.land.x + 0.5, o.land.z + 0.5) * 0.5); continue;
      case 'boat': continue;           // the view draws the boat itself (it moves)
      default: m = new THREE.Group(); break;
    }
    // face the path or the lake: turn builds with a rot of 1 a quarter
    if (o.rot === 1) m.rotation.y = Math.PI / 2;
    if (o.b === 'stall') { const p = w.pathAt(o.s); m.rotation.y = Math.atan2(p.x - o.x, p.z - o.z); }
    place(m, o);
  }
  bake(g);
  g.userData.live = live;
  return g;
}

// ---------- people ----------
// Isla: a young wild swimmer who left the city: a big oatmeal jumper with the sleeves pushed
// up, a rust bobble hat, long auburn hair down her back, dark leggings and green wellies, a
// sketchbook. Hikers are built from the same parts.
export function person(look = {}) {
  const g = new THREE.Group();
  const body = new THREE.Group(); g.add(body);
  const isla = !!look.isla;
  const L = isla ? 0.98 : 1;
  const skin = look.skin || (isla ? '#f3cfb0' : '#f0c6a0');
  const shirt = look.shirt || (isla ? PAL.jumper : PAL.flannel), legsC = look.legs || (isla ? PAL.leggings : PAL.denim);
  const add = (geo, c, x, y, z, sx, sy, sz, parent = body, e) => part(parent, geo, c, x, y, z, sx, sy, sz, e);
  const legs = [], arms = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(s * 0.13, 0.86 * L, 0); body.add(hip);
    add(CYL, legsC, 0, -0.4 * L, 0, isla ? 0.17 : 0.2, 0.8 * L, isla ? 0.17 : 0.2, hip);
    if (isla) { add(CYL, PAL.welly, 0, -0.62 * L, 0, 0.24, 0.42 * L, 0.24, hip); add(CYL, shade(PAL.welly, 0.08), 0, -0.42 * L, 0, 0.26, 0.04, 0.26, hip); }
    add(BOX, isla ? PAL.welly : '#3a3530', 0, -0.82 * L, 0.05, 0.22, 0.14, 0.34, hip);
    legs.push(hip);
    const sh = new THREE.Group(); sh.position.set(s * 0.3, 1.42 * L, 0); body.add(sh);
    add(CYL, shirt, 0, -0.26 * L, 0, isla ? 0.19 : 0.15, 0.55 * L, isla ? 0.19 : 0.15, sh);
    if (isla) add(CYL, PAL.jumper2, 0, -0.46 * L, 0, 0.21, 0.08, 0.21, sh);                      // a pushed-up sleeve
    add(SPH, skin, 0, -0.58 * L, 0, 0.14, 0.15, 0.14, sh);
    arms.push(sh);
  }
  const torso = add(new THREE.CylinderGeometry(isla ? 0.27 : 0.24, isla ? 0.31 : 0.27, (isla ? 0.7 : 0.62) * L, 6), shirt, 0, (isla ? 1.12 : 1.15) * L, 0, 1.1, 1, isla ? 0.8 : 0.72);
  if (isla) {
    // the big jumper: a rolled neck, cable stripes, a ribbed hem below the hips
    add(CYL, PAL.jumper2, 0, 1.46 * L, 0, 0.36, 0.1, 0.32);
    for (const x of [-0.12, 0, 0.12]) add(BOX, PAL.jumper2, x, 1.12 * L, 0.24, 0.05, 0.6 * L, 0.03);
    add(CYL, PAL.jumper2, 0, 0.79 * L, 0, 0.66, 0.08, 0.56);
  }
  if (look.pack) add(BOX, look.pack, 0, 1.15 * L, -0.27, 0.42, 0.55, 0.26);
  const head = new THREE.Group(); head.position.set(0, 1.66 * L, 0); body.add(head);
  add(CYL, skin, 0, 0.04, 0, 0.34, 0.38, 0.34, head);
  add(BOX, skin, 0, 0.0, 0.18, 0.06, 0.08, 0.06, head);                                         // nose
  for (const s of [-1, 1]) add(BOX, '#2a2a2a', s * 0.075, 0.07, 0.17, 0.04, 0.05, 0.02, head);  // eyes
  if (isla) {
    // long auburn hair down her back, a fringe under the hat, a little colour in the cheeks
    add(BOX, PAL.hair, 0, -0.12, -0.17, 0.36, 0.62, 0.1, head);
    for (const s of [-1, 1]) add(BOX, PAL.hair, s * 0.17, -0.04, -0.02, 0.06, 0.42, 0.26, head);
    add(BOX, PAL.hair, 0, 0.13, 0.16, 0.3, 0.06, 0.04, head);
    for (const s of [-1, 1]) add(BOX, '#eaa38a', s * 0.12, -0.01, 0.165, 0.06, 0.03, 0.01, head);
    // the bobble hat: a ribbed turn-up, the crown, and the bobble
    add(CYL, PAL.bobble, 0, 0.2, 0, 0.38, 0.12, 0.38, head);
    add(SPH, PAL.bobble, 0, 0.29, 0, 0.36, 0.24, 0.36, head);
    for (let i = 0; i < 3; i++) add(CYL, PAL.bobble2, 0, 0.24 + i * 0.05, 0, 0.385 - i * 0.03, 0.015, 0.385 - i * 0.03, head);
    add(SPH1, PAL.bobble2, 0, 0.45, 0, 0.17, 0.17, 0.17, head);
  } else {
    add(CYL, look.hair || '#5a3a25', 0, 0.2, -0.02, 0.36, 0.1, 0.36, head);
    add(BOX, look.hair || '#5a3a25', 0, 0.06, -0.16, 0.32, 0.22, 0.05, head);
    if (look.hat) { add(CYL, '#d8c48a', 0, 0.26, 0, 0.6, 0.03, 0.6, head); add(CYL, '#d8c48a', 0, 0.32, 0, 0.32, 0.12, 0.32, head); }
  }
  // what she might hold: a rod, the sketchbook, a hammer, the laptop, a pan
  const hand = arms[1];
  const props = {};
  const prop = (k) => { const p = new THREE.Group(); p.visible = false; props[k] = p; return p; };
  const rod = prop('rod'); rod.position.set(0, -0.6 * L, 0.1); hand.add(rod);
  const rs = cyl(rod, PAL.woodDark, 0, 0, 0.9, 0.03, 1.9, 0.03); rs.rotation.x = Math.PI / 2;
  const tip = new THREE.Object3D(); tip.position.set(0, 0, 1.85); tip.name = 'tip'; rod.add(tip);
  cyl(rod, '#888', 0, -0.05, 0.15, 0.08, 0.06, 0.08).rotation.x = Math.PI / 2;
  const sketch = prop('sketch'); sketch.position.set(0, 1.02 * L, 0.36); body.add(sketch);
  const pad = box(sketch, '#3f5a4a', 0, 0, 0, 0.46, 0.04, 0.34); pad.rotation.x = -0.6;
  const page = box(sketch, '#f6f0e2', 0, 0.025, 0.01, 0.42, 0.01, 0.3); page.rotation.x = -0.6;
  const pencil = cyl(sketch, '#e8b83a', 0.12, 0.06, 0.05, 0.02, 0.2, 0.02); pencil.rotation.set(0.6, 0, 1.0);
  const hammer = prop('hammer'); hammer.position.set(0, -0.6 * L, 0.05); hand.add(hammer);
  box(hammer, PAL.woodLight, 0, 0, 0.15, 0.05, 0.05, 0.4); box(hammer, '#555', 0, 0, 0.36, 0.1, 0.2, 0.08);
  const laptop = prop('laptop'); laptop.position.set(0, 1.0 * L, 0.38); body.add(laptop);
  box(laptop, '#9a9ea4', 0, 0, 0, 0.5, 0.03, 0.34);
  const scr = box(laptop, '#2a2d33', 0, 0.16, -0.17, 0.5, 0.32, 0.03); scr.rotation.x = -0.3;
  box(laptop, '#8fd0ff', 0, 0.16, -0.155, 0.42, 0.24, 0.01, { emissive: '#4a8ab8', emissiveIntensity: 0.6 }).rotation.x = -0.3;
  const pan = prop('pan'); pan.position.set(0, -0.6 * L, 0.2); hand.add(pan);
  cyl(pan, '#333', 0, 0, 0.3, 0.4, 0.06, 0.4); box(pan, '#333', 0, 0, 0.0, 0.05, 0.04, 0.35);
  const basket = prop('basket'); basket.position.set(0.0, -0.62 * L, 0.05); arms[0].add(basket);
  cyl(basket, '#c8a06a', 0, -0.05, 0, 0.32, 0.22, 0.32);
  g.userData = { body, legs, arms, head, torso, props, L };
  return g;
}
export function hen(i = 0) {
  const g = new THREE.Group();
  const brown = i % 3 === 1;
  const c = brown ? '#b06a3a' : i % 3 === 2 ? '#2e2a28' : '#f2eee4';
  ball(g, c, 0, 0.25, 0, 0.38, 0.32, 0.46);
  ball(g, c, 0, 0.45, 0.17, 0.2, 0.22, 0.2);
  ball(g, PAL.red, 0, 0.58, 0.18, 0.06, 0.1, 0.1);
  part(g, CONE, '#e8b43a', 0, 0.45, 0.3, 0.06, 0.1, 0.06).rotation.x = Math.PI / 2;
  ball(g, c, 0, 0.35, -0.24, 0.16, 0.22, 0.08);
  for (const s of [-1, 1]) box(g, '#e8b43a', s * 0.07, 0.05, 0, 0.03, 0.12, 0.03);
  return g;
}
export function bobber() {
  const g = new THREE.Group();
  ball(g, '#e23a2a', 0, 0.05, 0, 0.14, 0.14, 0.14);
  ball(g, '#f2eee4', 0, 0.14, 0, 0.1, 0.08, 0.1);
  return g;
}
export function dog() {
  const g = new THREE.Group();
  ball(g, '#b07a4a', 0, 0.35, 0, 0.3, 0.3, 0.6);
  ball(g, '#b07a4a', 0, 0.55, 0.32, 0.26, 0.26, 0.28);
  for (const [x, z] of [[-0.1, 0.2], [0.1, 0.2], [-0.1, -0.2], [0.1, -0.2]]) box(g, '#8a5a36', x, 0.12, z, 0.07, 0.25, 0.07);
  return g;
}
// a translucent box for placing a build, green when it fits and red when it does not
export function ghost() {
  const g = new THREE.Group();
  const m = new THREE.Mesh(BOX, new THREE.MeshBasicMaterial({ color: '#5fd07a', transparent: true, opacity: 0.38, depthWrite: false }));
  m.name = 'ghostBox';
  g.add(m);
  g.visible = false;
  return g;
}

// ---------- out on the lake ----------
// Litter: the only bright, saturated things on the water (Willow Mere's rule), so it reads.
export function litterMesh(kind, seed = 0) {
  const g = new THREE.Group();
  switch (kind) {
    case 'bottle': { const b = cyl(g, '#4aa36a', 0, 0.08, 0, 0.18, 0.5, 0.18, { transparent: false }); b.rotation.z = Math.PI / 2; const n = cyl(g, '#4aa36a', 0.32, 0.08, 0, 0.08, 0.18, 0.08); n.rotation.z = Math.PI / 2; break; }
    case 'can': { const c = cyl(g, '#e0412e', 0, 0.08, 0, 0.18, 0.32, 0.18); c.rotation.z = Math.PI / 2; cyl(g, '#d8d8d8', 0.17, 0.08, 0, 0.17, 0.02, 0.17).rotation.z = Math.PI / 2; break; }
    case 'crisps': box(g, '#f2c230', 0, 0.04, 0, 0.42, 0.06, 0.3); box(g, '#3a6ad0', 0, 0.075, 0, 0.2, 0.01, 0.16); break;
    case 'net': for (let i = 0; i < 4; i++) { const r = cyl(g, '#3f9a8a', (i - 1.5) * 0.14, 0.04, 0, 0.04, 0.7, 0.04); r.rotation.x = Math.PI / 2; r.rotation.y = i * 0.5; } ball(g, '#e86a2a', 0.3, 0.08, 0.2, 0.16, 0.16, 0.16); break;
    case 'crate': box(g, '#c98a4a', 0, 0.12, 0, 0.7, 0.3, 0.5); box(g, '#a86a35', 0, 0.28, 0, 0.72, 0.04, 0.08); break;
    case 'boot': box(g, '#e8c22e', 0, 0.12, 0, 0.22, 0.25, 0.5); box(g, '#e8c22e', 0, 0.35, -0.14, 0.22, 0.45, 0.22); break;
    case 'tyre': { const t = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.16, 6, 14), mat('#2e2e30')); t.rotation.x = Math.PI / 2; t.position.y = 0.06; t.castShadow = true; g.add(t); break; }
    default: ball(g, '#e0412e', 0, 0.08, 0, 0.3, 0.2, 0.3);
  }
  g.rotation.y = hash(seed, 3) * 6.28;
  return g;
}
// waterbirds, facing +z: a duck and her ducklings, a swan and her cygnets, the coot, the goose, the heron
export function waterbird(kind) {
  const g = new THREE.Group();
  const C = {
    duck: ['#8a6a4a', '#2f6a4a', '#e8a02e', 0.75], duckling: ['#e8cf5a', '#e8cf5a', '#e8902e', 0.5],
    swan: ['#f4f2ea', '#f4f2ea', '#e2742e', 1.15], cygnet: ['#a8a29a', '#a8a29a', '#5a5550', 0.66],
    coot: ['#2a2a2e', '#2a2a2e', '#f2f2ee', 0.6], goose: ['#9a8a78', '#2a2a2a', '#2a2a2a', 0.9], heron: ['#9aa4ac', '#e8ecef', '#d8b23a', 0.95],
  }[kind] || ['#888', '#888', '#e8a02e', 0.6];
  const [body, head, beak, s] = C;
  ball(g, body, 0, 0.16 * s, 0, 0.55 * s, 0.4 * s, 0.85 * s);
  ball(g, body, 0, 0.26 * s, -0.42 * s, 0.3 * s, 0.25 * s, 0.3 * s);                        // the tail
  const longNeck = kind === 'swan' || kind === 'goose' || kind === 'heron';
  if (longNeck) { const n = cyl(g, kind === 'goose' ? '#2a2a2a' : head, 0, 0.55 * s, 0.33 * s, 0.13 * s, 0.7 * s, 0.13 * s); n.rotation.x = kind === 'swan' ? -0.25 : 0.15; }
  const hy = longNeck ? 0.92 * s : 0.45 * s, hz = longNeck ? 0.45 * s : 0.38 * s;
  ball(g, head, 0, hy, hz, 0.3 * s, 0.28 * s, 0.32 * s);
  part(g, CONE, beak, 0, hy - 0.02 * s, hz + 0.24 * s, 0.1 * s, kind === 'heron' ? 0.5 * s : 0.2 * s, 0.1 * s).rotation.x = Math.PI / 2;
  if (kind === 'duck') box(g, '#3a5aa0', 0.22 * s, 0.2 * s, -0.05 * s, 0.04, 0.12 * s, 0.25 * s);
  for (const x of [-0.08, 0.08]) box(g, '#111', x * s * 1.6, hy + 0.05 * s, hz + 0.12 * s, 0.04 * s, 0.05 * s, 0.03);
  return g;
}
// a raft (a log, a crate, a branch) with a small animal on it, both facing +z
export function raft(kind) {
  const g = new THREE.Group();
  if (kind === 'log') { log(g, PAL.log, 0, 0.12, 0, 2, 0.22, Math.PI / 2); cyl(g, PAL.logEnd, 0, 0.12, 1.0, 0.4, 0.02, 0.4).rotation.x = Math.PI / 2; }
  else if (kind === 'crate') { box(g, '#c98a4a', 0, 0.15, 0, 1, 0.34, 0.8); box(g, '#a86a35', 0, 0.33, 0, 1.02, 0.05, 0.1); }
  else { log(g, '#8a6a46', 0, 0.1, 0, 2.2, 0.1, Math.PI / 2); for (let i = 0; i < 3; i++) { const b = log(g, '#8a6a46', 0.25 * (i - 1), 0.12, 0.3 * i - 0.4, 0.8, 0.05, Math.PI / 2 + (i - 1) * 0.9); b.position.y = 0.12; } ball(g, '#5f8f3e', 0.4, 0.2, 0.8, 0.4, 0.2, 0.4); }
  return g;
}
export function critter(kind) {
  const g = new THREE.Group();
  if (kind === 'hedgehog') {
    ball(g, '#6a5040', 0, 0.2, 0, 0.55, 0.42, 0.7);
    for (let i = 0; i < 14; i++) { const a = hash(i, 4) * 6.28, b = hash(i, 5) * 1.2; part(g, CONE, '#4a3428', Math.cos(a) * 0.2 * Math.sin(b), 0.3 + Math.cos(b) * 0.12, Math.sin(a) * 0.25 - 0.05, 0.08, 0.2, 0.08).rotation.set(Math.sin(a) * 0.8, 0, -Math.cos(a) * 0.8); }
    ball(g, '#c8a080', 0, 0.16, 0.3, 0.22, 0.2, 0.3); ball(g, '#222', 0, 0.16, 0.46, 0.07, 0.07, 0.07);
  } else if (kind === 'mouse') {
    ball(g, '#b08a66', 0, 0.16, 0, 0.35, 0.3, 0.48); ball(g, '#b08a66', 0, 0.22, 0.24, 0.24, 0.22, 0.26);
    for (const s of [-1, 1]) ball(g, '#e8b0a8', s * 0.1, 0.36, 0.2, 0.14, 0.14, 0.05);
    const t = cyl(g, '#d8a090', 0, 0.1, -0.4, 0.03, 0.5, 0.03); t.rotation.x = 1.2;
  } else {
    ball(g, '#a08a70', 0, 0.25, 0, 0.5, 0.45, 0.65); ball(g, '#a08a70', 0, 0.45, 0.3, 0.32, 0.32, 0.32);
    for (const s of [-1, 1]) { const e = ball(g, '#a08a70', s * 0.08, 0.75, 0.26, 0.1, 0.4, 0.07); e.rotation.z = s * 0.15; }
    ball(g, '#f4f0e8', 0, 0.28, -0.34, 0.2, 0.2, 0.2);
  }
  return g;
}
// a nest of reeds at the water's edge, and the little marker over a home on the bank
export function nest() {
  const g = new THREE.Group();
  const t = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.25, 5, 12), mat('#9a8450')); t.rotation.x = Math.PI / 2; t.position.y = 0.05; g.add(t);
  for (let i = 0; i < 9; i++) { const a = i * 0.7; const r = cyl(g, '#7f9a4a', Math.cos(a) * 1.1, 0.5, Math.sin(a) * 1.1, 0.04, 1.2, 0.04); r.rotation.z = Math.cos(a) * 0.2; }
  return g;
}
export function homeMarker() {
  const g = new THREE.Group();
  const s = part(g, new THREE.OctahedronGeometry(0.3, 0), '#ffe08a', 0, 1.6, 0, 1, 1.4, 1, { emissive: '#ffcc55', emissiveIntensity: 0.9 });
  s.castShadow = false; s.name = 'star';
  cyl(g, PAL.woodDark, 0, 0.5, 0, 0.06, 1, 0.06);
  return g;
}
// a ring of progress (trust, untangling) that fills as it goes: rebuilt only when it changes
const ringMat = new THREE.MeshBasicMaterial({ color: '#fff6d8', transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide });
export function progressRing() {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.46, 24, 1, 0, 0.01), ringMat);
  m.userData.f = 0;
  m.renderOrder = 5;
  return m;
}
export function setRing(m, f) {
  const q = Math.round(f * 24) / 24;
  if (q === m.userData.f) return;
  m.userData.f = q;
  m.geometry.dispose();
  m.geometry = new THREE.RingGeometry(0.34, 0.46, 24, 1, Math.PI / 2, Math.max(0.01, q * Math.PI * 2));
}
// a tangle of fishing line round a bird
export function tangle() {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.35 + i * 0.05, 0.012, 3, 16), mat('#dfe8ea')); t.rotation.set(i * 0.9, i * 0.5, 0.3); t.position.y = 0.35; g.add(t); }
  return g;
}
