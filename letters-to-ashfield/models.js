/* Letters to Ashfield: every mesh, built in code from three.js primitives (no image files).
   A soft English village in late spring: honey stone and white render, thatch and slate,
   coloured doors, a square church tower, a mill on the stream. Flat-shaded and a little
   chunky; people and animals have big heads, so they read as characters from the follow
   camera.

   The village is built once and baked into one vertex-coloured mesh. Anything the view moves
   or changes (people, animals, the clock's hands, the mill wheel, the bell, bunting, signs
   with painted words) is userData.live and kept out of the bake. */

import * as THREE from 'three';
import {
  PLACES, placeBy, doorStep, faceVec, ROADS, GREEN, POND, ISLAND, STONES, STREAM, BRIDGES, FIELD, POSTS, TREES,
  BENCH, PRINTS, W, H,
} from './content.js';

// ---------- constants ----------
export const PAL = {
  sky: '#cfe4ef', fog: '#e4ead9', grass: '#8ab85a', grass2: '#7dab50', green: '#9fcb66', field: '#a7c46a',
  road: '#a8a092', lane: '#cbb894', kerb: '#d9d1c0', mud: '#7a6a4a',
  stone: '#e3c991', stone2: '#d3b57c', render: '#f2ecdf', brick: '#b8664b', brick2: '#a75a41', beam: '#3b302a',
  church: '#c4bcab', church2: '#ada594', slate: '#5a6570', slate2: '#4a545e', tile: '#b0593e', tile2: '#9a4c35',
  thatch: '#cfa863', thatch2: '#b8914f', tin: '#8a979b', barn: '#8e3f2e', shed: '#7a5a3e',
  glass: '#3a556e', frame: '#f6f3ea', water: '#5c9fb5', water2: '#4b8aa0', wood: '#8a6240', woodDark: '#5a3e28',
  hedge: '#4c7a38', oak: '#5e9442', oak2: '#4f8538', birch: '#a3c45c', birchBark: '#ece8de', willow: '#8db552',
  yew: '#2f5a36', pine: '#33603f', trunk: '#6a4a32', red: '#c8352b', black: '#2a2a2e', brass: '#d6a843', bronze: '#a8743a',
  wren: '#2f4a7a', wren2: '#233a62', satchel: '#b8402f', cap: '#253c66',
};
const FLOWERS = ['#e86a8a', '#f2c84a', '#9a7ae0', '#f8f4ee', '#e8743a', '#d84a6a', '#7aa0e8'];
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
const CYL6 = new THREE.CylinderGeometry(0.5, 0.5, 1, 6);
const DISC = new THREE.CylinderGeometry(0.5, 0.5, 1, 48);
const SPH = new THREE.IcosahedronGeometry(0.5, 1);
const BLOB = new THREE.IcosahedronGeometry(0.5, 0);
const BALL = new THREE.SphereGeometry(0.5, 12, 9);
const CONE = new THREE.ConeGeometry(0.5, 1, 8);
const CONE4 = new THREE.ConeGeometry(0.5, 1, 4);
// a gable: a triangular prism, base 1 x 1 on y = 0, ridge along x at y = 1
const GABLE = (() => {
  const v = [-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 1, 0, -0.5, 1, 0, -0.5, 0, 0.5, 0.5, 0, 0.5];
  const P = (i) => [v[i * 3], v[i * 3 + 1], v[i * 3 + 2]];
  const tris = [[0, 3, 2], [0, 2, 1], [4, 5, 2], [4, 2, 3], [0, 4, 3], [1, 2, 5]];
  const pos = [];
  for (const t of tris) for (const i of t) pos.push(...P(i));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
})();

const mats = new Map();
export function mat(color, extra) {
  const key = color + (extra ? JSON.stringify(extra) : '');
  if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.88, metalness: 0, flatShading: true, ...(extra || {}) }));
  return mats.get(key);
}
const bakedMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0, flatShading: true });
const hash = (a, b = 0, c = 0) => { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 2147483647)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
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
const blob = (g, c, x, y, z, sx, sy, sz, e) => part(g, BLOB, c, x, y, z, sx, sy, sz, e);

// ---------- baking ----------
export function bake(g) {
  g.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(g.matrixWorld).invert();
  const parts = [];
  g.traverse((m) => {
    if (!m.isMesh || m.userData.live) return;
    let p = m.parent;
    while (p && p !== g) { if (p.userData.live) return; p = p.parent; }
    if (m.material.transparent || m.material.map || m.material.emissiveIntensity > 0 && m.material.emissive && m.material.emissive.getHex()) return;
    parts.push(m);
  });
  let n = 0;
  const geos = [];
  const mm = new THREE.Matrix4();
  for (const m of parts) {
    mm.multiplyMatrices(inv, m.matrixWorld);
    const geo = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(mm);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    geos.push([geo, m.material.color, m.castShadow]); n += geo.attributes.position.count;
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
  mesh.castShadow = true; mesh.receiveShadow = true;
  mesh.name = 'baked';
  g.add(mesh);
  return g;
}

// ---------- painted words ----------
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function wordsPlane(text, { w = 2, h = 0.5, bg = '#2f4a3a', fg = '#f6efd8', font = '600 54px Georgia, serif', px = 512 } = {}) {
  const ph = Math.round(px * h / w);
  const tex = canvasTex(px, ph, (ctx, cw, ch) => {
    ctx.fillStyle = bg; ctx.fillRect(0, 0, cw, ch);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 6; ctx.strokeRect(8, 8, cw - 16, ch - 16);
    ctx.fillStyle = fg; ctx.font = font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    let size = parseInt(/(\d+)px/.exec(font)[1], 10);
    while (ctx.measureText(text).width > cw - 40 && size > 14) { size -= 2; ctx.font = font.replace(/\d+px/, size + 'px'); }
    ctx.fillText(text, cw / 2, ch / 2 + 2);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }));
  m.userData.live = true;
  return m;
}
// a gate sign on a post, by the path to a door
function gateSign(g, p) {
  const [fx, fz] = faceVec(p.face);
  const s = doorStep(p, 1.9);
  const side = [fz, -fx];
  const x = s.x + side[0] * 1.6, z = s.z + side[1] * 1.6;
  const post = new THREE.Group(); post.position.set(x, 0, z); post.rotation.y = Math.atan2(fx, fz); g.add(post);
  box(post, PAL.woodDark, 0, 0.6, 0, 0.12, 1.2, 0.12);
  box(post, PAL.woodDark, 0, 1.2, 0, 1.5, 0.5, 0.08);
  const front = wordsPlane(p.name, { w: 1.4, h: 0.42, bg: '#f4ecd8', fg: '#3b2f26', font: 'italic 600 60px Georgia, serif' });
  front.position.set(0, 1.2, 0.045); post.add(front);
  const back = front.clone(); back.position.z = -0.045; back.rotation.y = Math.PI; post.add(back);
}

// ---------- the ground ----------
export function buildGround() {
  const g = new THREE.Group();
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(420, 420, 1, 1), mat(PAL.grass));
  grass.rotation.x = -Math.PI / 2; grass.position.set(W / 2, 0, H / 2); grass.receiveShadow = true; grass.userData.live = true;
  g.add(grass);
  // a patchwork of fields beyond the village, so the edge reads as countryside
  for (let i = 0; i < 60; i++) {
    const a = hash(i, 1) * Math.PI * 2, r = 80 + hash(i, 2) * 90;
    const x = W / 2 + Math.cos(a) * r, z = H / 2 + Math.sin(a) * r;
    const c = ['#9bc25e', '#b9c76a', '#7fae52', '#c9c27a', '#8fba5a'][i % 5];
    const f = box(g, c, x, 0.01, z, 20 + hash(i, 3) * 24, 0.02, 16 + hash(i, 4) * 20);
    f.rotation.y = hash(i, 5) * 0.6 - 0.3; f.castShadow = false;
    hedgeRow(g, x - 12, z - 10, x + 12, z - 10, 0.9);
  }
  const flat = (c, [x0, z0, x1, z1], y = 0.02) => { const m = box(g, c, (x0 + x1) / 2, y, (z0 + z1) / 2, x1 - x0, 0.04, z1 - z0); m.castShadow = false; return m; };
  flat(PAL.green, GREEN, 0.012);
  flat(PAL.field, FIELD, 0.012);
  ROADS.forEach((r, i) => flat(i === 0 ? PAL.road : PAL.lane, r, 0.025 + i * 0.001));
  // kerbs along the High Street
  flat(PAL.kerb, [2, 59.2, 110, 59.5], 0.06); flat(PAL.kerb, [2, 64.5, 110, 64.8], 0.06);
  // the pond: a muddy rim, the water, the island and its stones, lilies and reeds
  part(g, DISC, PAL.mud, POND.x, 0.02, POND.z, POND.r * 2 + 0.8, 0.04, POND.r * 2 + 0.8).castShadow = false;
  const pond = part(g, DISC, PAL.water, POND.x, 0.05, POND.z, POND.r * 2, 0.04, POND.r * 2, { roughness: 0.25, metalness: 0.1 });
  pond.castShadow = false; pond.userData.live = true;
  part(g, DISC, '#d8c79a', ISLAND.x, 0.07, ISLAND.z, ISLAND.r * 2 + 0.3, 0.1, ISLAND.r * 2 + 0.3);
  part(g, DISC, PAL.green, ISLAND.x, 0.1, ISLAND.z, ISLAND.r * 2, 0.1, ISLAND.r * 2);
  for (const [sx, sz] of STONES) cyl(g, '#b8b2a6', sx, 0.1, sz, 1.1, 0.16, 1.0);
  for (let i = 0; i < 9; i++) {
    const a = hash(i, 9) * Math.PI * 2, r = 3.2 + hash(i, 10) * 2.2;
    const x = POND.x + Math.cos(a) * r, z = POND.z + Math.sin(a) * r;
    if (Math.hypot(x - ISLAND.x, z - ISLAND.z) < 2.4 || STONES.some(([sx, sz]) => Math.hypot(x - sx, z - sz) < 1.2)) continue;
    cyl(g, '#5f9a48', x, 0.08, z, 0.8, 0.02, 0.8);
    if (i % 3 === 0) ball(g, '#f6d0e0', x + 0.15, 0.14, z, 0.2, 0.12, 0.2);
  }
  for (let i = 0; i < 34; i++) {
    const a = i / 34 * Math.PI * 2 + hash(i, 11) * 0.1;
    if (Math.abs(Math.sin(a) - 1) < 0.25 || (a > 1.3 && a < 1.9)) continue;   // keep the south bank and the stones clear
    const r = POND.r - 0.1 + hash(i, 12) * 0.5;
    const x = POND.x + Math.cos(a) * r, z = POND.z + Math.sin(a) * r;
    for (let k = 0; k < 3; k++) { const m = part(g, CONE, '#6f9a45', x + (k - 1) * 0.18, 0.5, z + hash(i, k) * 0.2, 0.09, 1 + hash(i, k + 5) * 0.5, 0.09); m.castShadow = false; }
    if (i % 4 === 0) cyl(g, '#6a4a2a', x, 1.1, z, 0.1, 0.35, 0.1);
  }
  // the stream: banks, water, and two stone bridges
  flat(PAL.mud, [STREAM.x0 - 0.6, -60, STREAM.x1 + 0.6, H + 60], 0.015);
  const st = box(g, PAL.water2, (STREAM.x0 + STREAM.x1) / 2, 0.04, H / 2, STREAM.x1 - STREAM.x0, 0.04, H + 120, { roughness: 0.25, metalness: 0.1 });
  st.castShadow = false; st.userData.live = true;
  for (const [x0, z0, x1, z1] of BRIDGES) {
    box(g, '#c9b48a', (x0 + x1) / 2, 0.18, (z0 + z1) / 2, x1 - x0, 0.3, z1 - z0);
    for (const z of [z0 + 0.15, z1 - 0.15]) { box(g, PAL.stone2, (x0 + x1) / 2, 0.75, z, x1 - x0, 0.9, 0.3); box(g, PAL.stone, (x0 + x1) / 2, 1.25, z, x1 - x0 + 0.1, 0.12, 0.42); }
  }
  for (let z = -40; z < H + 40; z += 3.3) {
    for (const x of [STREAM.x0 - 0.5, STREAM.x1 + 0.5]) {
      if (BRIDGES.some(([, z0, , z1]) => z > z0 - 1.5 && z < z1 + 1.5)) continue;
      if (hash(Math.round(z), Math.round(x)) < 0.55) part(g, CONE, '#6f9a45', x, 0.45, z, 0.1, 0.9, 0.1).castShadow = false;
    }
  }
  return g;
}
function hedgeRow(g, x0, z0, x1, z1, h = 1.2) {
  const L = Math.hypot(x1 - x0, z1 - z0);
  const m = box(g, PAL.hedge, (x0 + x1) / 2, h / 2, (z0 + z1) / 2, L, h, 0.9);
  m.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
  for (let i = 0; i < L; i += 2.2) {
    const t = i / L;
    blob(g, shade(PAL.hedge, hash(i, x0 | 0) * 0.06), x0 + (x1 - x0) * t, h - 0.05, z0 + (z1 - z0) * t, 1.2, 0.6, 1.1);
  }
}

// ---------- buildings ----------
const SHOPS = ['post', 'bakery', 'school', 'library', 'forge'];
const WALL_COL = { stone: PAL.stone, render: PAL.render, brick: PAL.brick, timber: PAL.render, church: PAL.church, barn: PAL.barn, shed: PAL.shed };
const ROOF_COL = { slate: PAL.slate, tile: PAL.tile, thatch: PAL.thatch, tin: PAL.tin };
function windowAt(g, x, y, z, rotY, w = 0.85, h = 1.0, col = PAL.frame) {
  const o = new THREE.Group(); o.position.set(x, y, z); o.rotation.y = rotY; g.add(o);
  box(o, col, 0, 0, 0.02, w + 0.16, h + 0.16, 0.08);
  box(o, PAL.glass, 0, 0, 0.07, w, h, 0.04, { roughness: 0.3 });
  box(o, col, 0, 0, 0.1, 0.06, h, 0.03); box(o, col, 0, 0, 0.1, w, 0.06, 0.03);
  box(o, col, 0, -h / 2 - 0.1, 0.12, w + 0.3, 0.08, 0.2);   // the sill
  return o;
}
function flowerBox(g, x, y, z, rotY, w = 0.9, seed = 0) {
  const o = new THREE.Group(); o.position.set(x, y, z); o.rotation.y = rotY; g.add(o);
  box(o, PAL.woodDark, 0, 0, 0.22, w, 0.2, 0.25);
  for (let i = 0; i < 4; i++) ball(o, FLOWERS[(seed + i) % FLOWERS.length], -w / 2 + 0.15 + i * (w - 0.3) / 3, 0.17, 0.25, 0.2, 0.18, 0.2);
}
function clump(g, x, z, seed, n = 5, r = 0.6) {
  for (let i = 0; i < n; i++) {
    const a = hash(seed, i) * 6.28, d = hash(seed, i + 9) * r;
    const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
    blob(g, '#5f9a48', px, 0.2, pz, 0.45, 0.4, 0.45);
    ball(g, FLOWERS[(seed + i) % FLOWERS.length], px, 0.42, pz, 0.18, 0.16, 0.18);
  }
}
// walls, roof, chimney, windows on every face, a door with its step and letterbox
function building(g, p) {
  const [x0, z0, x1, z1] = p.rect, w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, h = p.h;
  const wall = WALL_COL[p.wall] || PAL.stone;
  const o = new THREE.Group(); o.position.set(cx, 0, cz); g.add(o);
  box(o, wall, 0, h / 2, 0, w, h, d);
  box(o, shade(wall, -0.12), 0, 0.2, 0, w + 0.08, 0.4, d + 0.08);       // a plinth
  if (p.wall === 'brick') for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let y = 0.5; y < h; y += 0.7) box(o, '#e6d6b8', sx * (w / 2 - 0.12), y, sz * (d / 2 - 0.12), 0.3, 0.32, 0.3);
  if (p.wall === 'timber') {
    for (let x = -w / 2; x <= w / 2 + 0.01; x += 1.5) for (const sz of [-1, 1]) box(o, PAL.beam, x, h / 2, sz * (d / 2 + 0.02), 0.18, h, 0.06);
    for (const y of [0.15, h * 0.52, h - 0.1]) for (const sz of [-1, 1]) box(o, PAL.beam, 0, y, sz * (d / 2 + 0.03), w, 0.18, 0.06);
    for (let z = -d / 2; z <= d / 2 + 0.01; z += 1.5) for (const sx of [-1, 1]) box(o, PAL.beam, sx * (w / 2 + 0.02), h / 2, z, 0.06, h, 0.18);
  }
  // the roof: its ridge along the longer side
  const along = w >= d, span = along ? d : w, len = along ? w : d;
  const thatch = p.roof === 'thatch';
  const rh = span * (thatch ? 0.62 : 0.5), over = thatch ? 0.55 : 0.35;
  if (p.roof !== 'none') {
    const roof = part(o, GABLE, ROOF_COL[p.roof] || PAL.slate, 0, h - (thatch ? 0.25 : 0.05), 0, len + over * 2, rh + (thatch ? 0.25 : 0), span + over * 2);
    if (!along) roof.rotation.y = Math.PI / 2;
    if (thatch) {
      const ridge = cyl(o, PAL.thatch2, 0, h + rh - 0.05, 0, 0.5, len + over * 2 - 0.2, 0.5);
      ridge.rotation.set(0, along ? 0 : Math.PI / 2, Math.PI / 2, 'YXZ');
    } else {
      const ridge = box(o, shade(ROOF_COL[p.roof] || PAL.slate, -0.08), 0, h + rh - 0.02, 0, along ? len + over * 2 : 0.24, 0.16, along ? 0.24 : len + over * 2);
      ridge.castShadow = false;
    }
    if (!p.barn && p.wall !== 'shed') {
      const ex = along ? len / 2 - 0.9 : 0, ez = along ? 0 : len / 2 - 0.9;
      const ch = box(o, p.wall === 'render' || p.wall === 'timber' ? PAL.brick : shade(wall, -0.05), ex, h + rh * 0.8, ez, 0.8, rh + 1.2, 0.8);
      box(o, PAL.tile2, ex, h + rh * 0.8 + (rh + 1.2) / 2 + 0.1, ez, 0.22, 0.3, 0.22);
      ch.userData.chimney = true;
    }
  }
  // the door
  if (p.door && !p.church) {
    const [fx, fz] = faceVec(p.face);
    const dx = p.door[0] - cx, dz = p.door[1] - cz, rot = Math.atan2(fx, fz);
    const dr = new THREE.Group(); dr.position.set(dx - fx * 0.05, 0, dz - fz * 0.05); dr.rotation.y = rot; o.add(dr);
    const big = p.barn || p.mill;
    box(dr, shade(wall, -0.15), 0, (big ? 2.4 : 2.05) / 2 + 0.05, 0.04, big ? 1.6 : 1.25, big ? 2.5 : 2.15, 0.1);
    const leaf = box(dr, p.doorColor || PAL.woodDark, 0, (big ? 2.3 : 1.9) / 2 + 0.05, 0.1, big ? 1.35 : 1.0, big ? 2.3 : 1.9, 0.08);
    if (p.mill) { leaf.userData.live = true; leaf.name = 'millDoor'; }
    box(dr, PAL.brass, 0, 1.05, 0.16, 0.32, 0.07, 0.04);                       // the letterbox
    ball(dr, PAL.brass, 0.32, 1.0, 0.17, 0.08, 0.08, 0.08);
    box(dr, '#c9c0ae', 0, 0.07, 0.45, 1.5, 0.14, 0.6);                          // the step
    const shop = SHOPS.includes(p.id);
    if (!p.mill && !p.barn && !shop) { box(dr, shade(wall, -0.2), 0, 2.32, 0.35, 1.6, 0.1, 0.7); }   // a little canopy
    // windows either side, upstairs too, and flower boxes under the downstairs ones
    const fw = (fx ? d : w);
    for (const off of [-1, 1]) {
      const k = off * Math.min(fw / 2 - 0.9, 2.1);
      if (Math.abs(k) < 1.2) continue;
      const wx = dx + (fz ? k : 0) + fx * 0.0, wz = dz + (fx ? k : 0);
      windowAt(o, wx, 1.45, wz, rot);
      if (!p.barn && !p.mill && p.wall !== 'shed') flowerBox(o, wx + fx * 0.05, 0.75, wz + fz * 0.05, rot, 0.95, (hash(p.id.length, off) * 7) | 0);
    }
    if (h > 3.5 && !p.barn) for (const off of shop ? [-1, 1] : [-1, 0, 1]) {
      const k = off * Math.min(fw / 2 - 0.9, 2.1);
      windowAt(o, dx + (fz ? k : 0), h - 1.0, dz + (fx ? k : 0), rot, 0.75, 0.8);
    }
    // the back and sides: a window or two each
    const faces = [['n', 0, -d / 2, Math.PI, w], ['s', 0, d / 2, 0, w], ['e', w / 2, 0, Math.PI / 2, d], ['w', -w / 2, 0, -Math.PI / 2, d]];
    for (const [f, fx2, fz2, r, L] of faces) {
      if (f === p.face || p.barn || p.wall === 'shed') continue;
      const n = Math.max(1, Math.floor(L / 3));
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n - 0.5;
        const ax = f === 'n' || f === 's' ? t * L : 0, az = f === 'e' || f === 'w' ? t * L : 0;
        windowAt(o, fx2 + ax, 1.5, fz2 + az, r, 0.75, 0.9);
        if (h > 3.5) windowAt(o, fx2 + ax, h - 1.0, fz2 + az, r, 0.7, 0.75);
      }
    }
    if (p.who || p.voice) gateSign(g, p);
  }
  return o;
}

function church(g) {
  const n = placeBy.church, t = placeBy.tower;
  const [x0, z0, x1, z1] = n.rect, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
  box(g, PAL.church, cx, n.h / 2, cz, w, n.h, d);
  const roof = part(g, GABLE, PAL.slate, cx, n.h - 0.05, cz, w + 0.6, 4.2, d + 0.8);
  for (let x = x0 + 1.5; x < x1 - 1; x += 3.2) for (const sz of [-1, 1]) {
    box(g, PAL.church2, x, 1.6, cz + sz * (d / 2 + 0.3), 0.7, 3.2, 0.6);           // buttresses
    const wx = x + 1.6;
    if (wx < x1 - 1) { box(g, PAL.church2, wx, 3.3, cz + sz * (d / 2 + 0.01), 1.2, 3.0, 0.1); box(g, '#5a7aa0', wx, 3.3, cz + sz * (d / 2 + 0.06), 0.9, 2.7, 0.06, { roughness: 0.3 }); part(g, CONE4, PAL.church2, wx, 5.0, cz + sz * (d / 2 + 0.02), 0.9, 0.6, 0.12).rotation.y = Math.PI / 4; }
  }
  // the east window, big
  box(g, '#5a7aa0', x1 + 0.02, 3.6, cz, 0.08, 3.4, 2.2, { roughness: 0.3 });
  // the tower
  const [tx0, tz0, tx1, tz1] = t.rect, tcx = (tx0 + tx1) / 2, tcz = (tz0 + tz1) / 2, tw = tx1 - tx0;
  box(g, PAL.church, tcx, t.h / 2, tcz, tw, t.h, tw);
  for (const y of [4.5, 9]) box(g, PAL.church2, tcx, y, tcz, tw + 0.2, 0.25, tw + 0.2);
  for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) {
    const s = -tw / 2 + 0.45 + k * (tw - 0.9) / 2;
    const [ox, oz] = [[s, -tw / 2], [s, tw / 2], [-tw / 2, s], [tw / 2, s]][i];
    box(g, PAL.church, tcx + ox, t.h + 0.45, tcz + oz, 0.7, 0.9, 0.7);
  }
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) part(g, CONE4, PAL.church2, tcx + sx * (tw / 2 - 0.2), t.h + 1.4, tcz + sz * (tw / 2 - 0.2), 0.5, 1.2, 0.5).rotation.y = Math.PI / 4;
  // louvres on the belfry
  for (const r of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const o = new THREE.Group(); o.position.set(tcx, 0, tcz); o.rotation.y = r; g.add(o);
    box(o, '#4a4a48', 0, 7.2, tw / 2 + 0.01, 1.2, 1.8, 0.06);
  }
  // the door, arched, on the south face of the tower
  box(g, PAL.church2, n.door[0], 1.4, tz1 + 0.02, 1.7, 2.8, 0.12);
  box(g, n.doorColor, n.door[0], 1.25, tz1 + 0.08, 1.2, 2.4, 0.08);
  box(g, '#c9c0ae', n.door[0], 0.08, tz1 + 0.5, 1.8, 0.16, 0.8);
  // the weathercock, on a rod
  cyl(g, PAL.black, tcx, t.h + 1.8, tcz, 0.06, 2.4, 0.06);
  const cock = new THREE.Group(); cock.position.set(tcx, t.h + 2.9, tcz); g.add(cock);
  box(cock, PAL.brass, 0, 0, 0, 0.6, 0.3, 0.06); box(cock, PAL.brass, 0.3, 0.2, 0, 0.18, 0.3, 0.06); box(cock, PAL.brass, -0.32, 0.18, 0, 0.12, 0.5, 0.06);
  // the lychgate over the churchyard gap, the walls, the graves
  for (const x of [48.3, 51.7]) box(g, PAL.woodDark, x, 1.2, 17, 0.25, 2.4, 0.25);
  part(g, GABLE, PAL.tile, 50, 2.35, 17, 4.6, 1.2, 1.9);
  for (const [a, b, c, e] of [[40, 16.6, 48, 17.4], [52, 16.6, 66, 17.4], [39.6, 3.6, 40.4, 17.4], [65.6, 3.6, 66.4, 17.4], [39.6, 3.6, 66.4, 4.4]]) {
    box(g, PAL.stone2, (a + c) / 2, 0.55, (b + e) / 2, c - a, 1.1, e - b);
    box(g, PAL.stone, (a + c) / 2, 1.15, (b + e) / 2, c - a + 0.1, 0.12, e - b + 0.1);
  }
  for (let i = 0; i < 16; i++) {
    const x = 42 + (i % 8) * 3 + hash(i, 3) * 0.8, z = i < 8 ? 15.2 : 5.4;
    if (x > 47 && x < 53 && i < 8) continue;
    const st = box(g, hash(i, 4) < 0.5 ? '#9c9a94' : '#b8b2a4', x, 0.5, z, 0.7, 1.0 + hash(i, 5) * 0.4, 0.16);
    st.rotation.z = (hash(i, 6) - 0.5) * 0.12;
    blob(g, '#6f9a45', x, 0.05, z + (i < 8 ? -0.7 : 0.7), 0.6, 0.15, 1.0);
  }
}
// the clock face and hands, on the tower's south face (live: the hands turn once it is mended)
export function clockFace() {
  const t = placeBy.tower, [, , , tz1] = t.rect, tcx = (t.rect[0] + t.rect[2]) / 2;
  const g = new THREE.Group(); g.userData.live = true;
  g.position.set(tcx, 11.4, tz1 + 0.06);
  const tex = canvasTex(256, 256, (ctx) => {
    ctx.fillStyle = '#26303a'; ctx.beginPath(); ctx.arc(128, 128, 126, 0, 7); ctx.fill();
    ctx.strokeStyle = '#d6a843'; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(128, 128, 116, 0, 7); ctx.stroke();
    ctx.fillStyle = '#e9cf7a'; ctx.font = '600 30px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const R = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
    R.forEach((r, i) => { const a = i / 12 * Math.PI * 2; ctx.save(); ctx.translate(128 + Math.sin(a) * 90, 128 - Math.cos(a) * 90); ctx.font = `600 ${r.length > 3 ? 20 : 26}px Georgia, serif`; ctx.fillText(r, 0, 0); ctx.restore(); });
  });
  const face = new THREE.Mesh(new THREE.CircleGeometry(1.25, 32), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
  g.add(face);
  const hand = (len, wdt, z) => { const p = new THREE.Group(); p.position.z = z; g.add(p); const m = new THREE.Mesh(BOX, mat(PAL.brass, { metalness: 0.4, roughness: 0.4 })); m.scale.set(wdt, len, 0.04); m.position.y = len / 2 - 0.08; p.add(m); return p; };
  g.userData.hour = hand(0.65, 0.1, 0.04);
  g.userData.minute = hand(0.98, 0.07, 0.08);
  return g;
}

function mill(g) {
  const m = placeBy.mill;
  building(g, m);
  const [x0] = m.rect;
  // a sluice channel from the stream along the wall
  box(g, PAL.stone2, x0 - 0.9, 0.4, 31, 1.6, 0.8, 9);
  // the door's picture lock
  const lock = box(g, PAL.brass, m.door[0] + 0.55, 1.15, m.door[1] + 0.2, 0.4, 0.5, 0.12, { metalness: 0.5, roughness: 0.35 });
  lock.userData.live = true; lock.name = 'millLock';
  // a stack of sacks and a cart in the yard
  for (let i = 0; i < 3; i++) blob(g, '#d9caa2', 102.5 + i * 0.6, 0.35, 38.2 + (i % 2) * 0.4, 0.7, 0.7, 0.55);
}
export function millWheel() {
  const g = new THREE.Group(); g.userData.live = true;
  g.position.set(92.9, 2.6, 31);
  const spin = new THREE.Group(); g.add(spin); g.userData.spin = spin;
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    const p = new THREE.Group(); p.rotation.x = a; spin.add(p);
    box(p, PAL.wood, 0, 0, 2.2, 1.0, 0.12, 0.9);
    box(p, PAL.woodDark, 0, 0, 1.1, 0.16, 0.14, 2.2);
  }
  for (const sx of [-0.45, 0.45]) { const r = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.1, 6, 24), mat(PAL.woodDark)); r.rotation.y = Math.PI / 2; r.position.x = sx; r.castShadow = true; spin.add(r); }
  const axle = cyl(g, PAL.black, 0, 0, 0, 0.3, 1.6, 0.3); axle.rotation.z = Math.PI / 2;
  return g;
}

// ---------- trees and small things ----------
export function tree(g, x, z, kind, s = 1, seed = 0) {
  const o = new THREE.Group(); o.position.set(x, 0, z); o.scale.setScalar(s); o.rotation.y = hash(seed, 7) * 6.28; g.add(o);
  if (kind === 'oak') {
    cyl(o, PAL.trunk, 0, 1.3, 0, 0.55, 2.6, 0.55);
    for (let i = 0; i < 5; i++) { const a = i / 5 * 6.28; blob(o, i % 2 ? PAL.oak : PAL.oak2, Math.cos(a) * 1.0, 3.3 + hash(seed, i) * 0.6, Math.sin(a) * 1.0, 2.4, 2.0, 2.4); }
    blob(o, PAL.oak, 0, 4.3, 0, 2.6, 2.2, 2.6);
  } else if (kind === 'birch') {
    cyl(o, PAL.birchBark, 0, 1.8, 0, 0.3, 3.6, 0.3);
    for (let i = 0; i < 4; i++) box(o, '#3a3530', 0, 0.6 + i * 0.8, 0.14, 0.12, 0.06, 0.04);
    for (let i = 0; i < 4; i++) blob(o, i % 2 ? PAL.birch : shade(PAL.birch, -0.06), (hash(seed, i) - 0.5) * 1.2, 3.4 + i * 0.4, (hash(seed, i + 4) - 0.5) * 1.2, 1.5, 1.6, 1.5);
  } else if (kind === 'willow') {
    // a weeping willow: a leaning trunk, a soft crown, and long thin fronds falling round it
    const tr = cyl(o, PAL.trunk, 0.2, 1.3, 0, 0.55, 2.8, 0.55); tr.rotation.z = -0.12;
    blob(o, PAL.willow, 0, 3.3, 0, 3.0, 1.4, 3.0);
    blob(o, shade(PAL.willow, 0.05), 0.4, 3.9, -0.2, 2.0, 1.1, 2.0);
    for (let i = 0; i < 64; i++) {
      const a = i / 64 * 6.28 + hash(seed, i) * 0.2, r = 1.2 + hash(seed, i + 50) * 1.0;
      const L = 1.4 + hash(seed, i + 30) * 1.8;
      const fr = box(o, i % 3 ? PAL.willow : shade(PAL.willow, -0.08), Math.cos(a) * r, 3.2 - L / 2, Math.sin(a) * r, 0.08, L, 0.08);
      fr.rotation.set(Math.sin(a) * 0.18, 0, -Math.cos(a) * 0.18);
    }
  } else if (kind === 'yew') {
    cyl(o, PAL.trunk, 0, 0.6, 0, 0.5, 1.2, 0.5);
    blob(o, PAL.yew, 0, 2.2, 0, 2.4, 3.2, 2.4);
    blob(o, shade(PAL.yew, 0.04), 0, 3.6, 0, 1.4, 1.6, 1.4);
  } else {
    cyl(o, PAL.trunk, 0, 1, 0, 0.4, 2, 0.4);
    for (let i = 0; i < 3; i++) part(o, CONE, i % 2 ? PAL.pine : shade(PAL.pine, 0.05), 0, 2.2 + i * 1.3, 0, 3 - i * 0.7, 2.2, 3 - i * 0.7);
  }
  return o;
}
function lamp(g, x, z) {
  cyl(g, PAL.black, x, 1.6, z, 0.14, 3.2, 0.14);
  box(g, PAL.black, x, 3.3, z, 0.42, 0.5, 0.42);
  const glow = box(g, '#ffe2a0', x, 3.3, z, 0.32, 0.36, 0.32, { emissive: '#ffcf70', emissiveIntensity: 0.25 });
  glow.userData.live = true; glow.name = 'lampGlow';
  part(g, CONE4, PAL.black, x, 3.7, z, 0.6, 0.3, 0.6).rotation.y = Math.PI / 4;
}
function postbox(g, x, z) {
  cyl(g, PAL.red, x, 0.62, z, 0.56, 1.1, 0.56, { roughness: 0.5 });
  ball(g, PAL.red, x, 1.17, z, 0.58, 0.32, 0.58, { roughness: 0.5 });
  box(g, PAL.black, x, 0.95, z + 0.27, 0.3, 0.05, 0.04);
  box(g, PAL.black, x, 0.06, z, 0.64, 0.12, 0.64);
  box(g, '#e9d98a', x, 0.7, z + 0.28, 0.16, 0.2, 0.02);
}
function phonebox(g, x, z) {
  const o = new THREE.Group(); o.position.set(x, 0, z); g.add(o);
  box(o, PAL.red, 0, 1.25, 0, 1.0, 2.5, 1.0, { roughness: 0.5 });
  for (const r of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const f = new THREE.Group(); f.rotation.y = r; o.add(f);
    for (let i = 0; i < 3; i++) for (let k = 0; k < 2; k++) box(f, '#bfe0e8', -0.17 + k * 0.34, 0.9 + i * 0.42, 0.505, 0.26, 0.34, 0.02, { roughness: 0.2 });
    box(f, '#f6f3ea', 0, 2.32, 0.51, 0.7, 0.14, 0.02);
  }
  ball(o, PAL.red, 0, 2.55, 0, 1.05, 0.3, 1.05, { roughness: 0.5 });
}
function memorial(g, x, z) {
  for (let i = 0; i < 3; i++) box(g, i % 2 ? '#c9c2b2' : '#b8b0a0', x, 0.15 + i * 0.3, z, 2.2 - i * 0.5, 0.3, 2.2 - i * 0.5);
  box(g, '#c9c2b2', x, 1.9, z, 0.5, 2.2, 0.5);
  box(g, '#c9c2b2', x, 2.6, z, 1.3, 0.4, 0.5);
  for (let i = 0; i < 6; i++) ball(g, i % 2 ? '#d8423a' : '#e85a4a', x - 0.6 + i * 0.24, 0.72, z + 0.75, 0.2, 0.14, 0.2);
}
function bench(g, x, z, rot) {
  const o = new THREE.Group(); o.position.set(x, 0, z); o.rotation.y = rot; g.add(o);
  for (const s of [-0.8, 0.8]) { box(o, PAL.black, s, 0.25, 0, 0.1, 0.5, 0.5); box(o, PAL.black, s, 0.6, -0.22, 0.1, 0.7, 0.08); }
  box(o, PAL.wood, 0, 0.48, 0, 1.9, 0.08, 0.5);
  box(o, PAL.wood, 0, 0.82, -0.24, 1.9, 0.32, 0.06);
}
function beehive(g, x, z) {
  box(g, '#f4f0e4', x, 0.35, z, 0.6, 0.7, 0.6);
  box(g, '#ece6d6', x, 0.8, z, 0.62, 0.25, 0.62);
  part(g, GABLE, '#9a9a90', x, 0.95, z, 0.8, 0.3, 0.8);
  box(g, '#3a3530', x, 0.1, z + 0.31, 0.3, 0.05, 0.02);
}
function scarecrow(g, x, z) {
  cyl(g, PAL.woodDark, x, 1.1, z, 0.12, 2.2, 0.12);
  box(g, PAL.woodDark, x, 1.6, z, 1.6, 0.1, 0.1);
  box(g, '#6a7a9a', x, 1.4, z, 0.7, 0.7, 0.35);
  for (const s of [-1, 1]) box(g, '#6a7a9a', x + s * 0.6, 1.6, z, 0.5, 0.2, 0.22);
  ball(g, '#e3c77a', x, 2.05, z, 0.45, 0.45, 0.45);
  cyl(g, '#4a3a2a', x, 2.3, z, 0.7, 0.05, 0.7); cyl(g, '#4a3a2a', x, 2.42, z, 0.36, 0.25, 0.36);
}
function anvil(g, x, z) {
  cyl(g, PAL.woodDark, x, 0.3, z, 0.55, 0.6, 0.55);
  box(g, '#3a3a3e', x, 0.7, z, 0.8, 0.22, 0.32, { metalness: 0.5, roughness: 0.4 });
  part(g, CONE, '#3a3a3e', x + 0.55, 0.72, z, 0.2, 0.4, 0.2, { metalness: 0.5, roughness: 0.4 }).rotation.z = Math.PI / 2;
}
function gnomeFig(g, x, z, rot, coat = '#3a6ab0', seed = 0) {
  const o = new THREE.Group(); o.position.set(x, 0, z); o.rotation.y = rot; g.add(o);
  cyl(o, coat, 0, 0.18, 0, 0.3, 0.32, 0.3);
  ball(o, '#f1c9a5', 0, 0.42, 0, 0.22, 0.2, 0.22);
  part(o, CONE, '#f6f3ea', 0, 0.32, 0.08, 0.2, 0.22, 0.12);
  part(o, CONE, '#c8352b', 0, 0.66, 0, 0.26, 0.38, 0.26);
  return o;
}

// The whole village, baked (and a list of what stayed live, for the view to animate)
export function buildVillage() {
  const g = new THREE.Group();
  g.add(buildGround());
  for (const p of PLACES) {
    if (p.id === 'church' || p.id === 'tower') continue;
    if (p.id === 'mill') mill(g); else building(g, p);
  }
  church(g);
  // fascias over the shops
  const fascia = (p, text, bg, fg = '#f6efd8') => {
    const [fx, fz] = faceVec(p.face), m = wordsPlane(text, { w: 3.6, h: 0.6, bg, fg, font: '700 64px Georgia, serif' });
    m.position.set(p.door[0] + fx * 0.06, 2.62, p.door[1] + fz * 0.06); m.rotation.y = Math.atan2(fx, fz); g.add(m);
  };
  fascia(placeBy.post, 'POST OFFICE', '#b8322a');
  fascia(placeBy.bakery, "Crumb's Bakery", '#7a4f3a');
  fascia(placeBy.school, 'ASHFIELD SCHOOL', '#3f6a8a');
  fascia(placeBy.library, 'LIBRARY', '#2f5a4a');
  fascia(placeBy.forge, 'T. ASHBY · SMITH', '#3a3a3a');
  // the bakery's striped awning
  { const b = placeBy.bakery; for (let i = 0; i < 9; i++) { const s = box(g, i % 2 ? '#f6efe2' : b.awning, b.rect[0] + 0.45 + i * 0.9, 2.4, b.rect[1] - 0.55, 0.9, 0.08, 1.2); s.rotation.x = 0.35; } }
  // the school's bell-cote
  { const s = placeBy.school; box(g, PAL.brick, 14, s.h + 3.2, 70, 0.9, 1.4, 0.9); part(g, GABLE, PAL.slate, 14, s.h + 3.9, 70, 1.2, 0.6, 1.2); }
  // the Plough's sign on its post
  {
    const [x, z] = [55, 64.6];
    cyl(g, PAL.woodDark, x, 1.7, z, 0.18, 3.4, 0.18);
    box(g, PAL.woodDark, x + 0.6, 3.25, z, 1.4, 0.12, 0.12);
    const tex = canvasTex(256, 256, (ctx) => {
      ctx.fillStyle = '#2f4a3a'; ctx.fillRect(0, 0, 256, 256); ctx.strokeStyle = '#d6a843'; ctx.lineWidth = 10; ctx.strokeRect(6, 6, 244, 244);
      ctx.fillStyle = '#d6a843'; ctx.font = '700 40px Georgia, serif'; ctx.textAlign = 'center'; ctx.fillText('The', 128, 54); ctx.fillText('Plough', 128, 222);
      ctx.strokeStyle = '#f0e6cc'; ctx.lineWidth = 9; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(60, 150); ctx.lineTo(190, 110); ctx.moveTo(150, 122); ctx.lineTo(170, 170); ctx.lineTo(205, 168); ctx.moveTo(90, 141); ctx.lineTo(70, 100); ctx.stroke();
    });
    const sign = new THREE.Mesh(new THREE.BoxGeometry(1, 1.1, 0.08), [mat(PAL.woodDark), mat(PAL.woodDark), mat(PAL.woodDark), mat(PAL.woodDark), new THREE.MeshStandardMaterial({ map: tex }), new THREE.MeshStandardMaterial({ map: tex })]);
    sign.position.set(x + 0.8, 2.55, z); sign.userData.live = true; sign.castShadow = true; g.add(sign);
  }
  // the forge's anvil and its violets
  anvil(g, 79.5, 45.4);
  for (let i = 0; i < 9; i++) { const x = 71.6 + (i % 5) * 0.45, z = 45.0 + Math.floor(i / 5) * 0.5; blob(g, '#4f8a3a', x, 0.12, z, 0.45, 0.25, 0.45); ball(g, i % 3 ? '#6a4ab8' : '#8a6ad8', x + 0.05, 0.3, z, 0.14, 0.1, 0.14); }
  // Mr Pell's gnomes, all but Gregory
  [[80.6, 38.6, '#3a6ab0'], [81.4, 38.9, '#4a9a5a'], [85.4, 38.6, '#a85ab0'], [86.0, 38.9, '#d8a03a']].forEach(([x, z, c], i) => gnomeFig(g, x, z, 0.2 * i, c, i));
  // Nan Hobb's hives and roses
  for (const [x, z] of POSTS.slice(4, 7)) beehive(g, x, z);
  for (let i = 0; i < 6; i++) clump(g, 29 + (i % 2) * 0.9, 39 + i * 1.1, 40 + i, 2, 0.3);
  // gardens: a couple of clumps either side of every cottage door
  for (const p of PLACES) if (p.door && p.who && !['post', 'bakery', 'plough', 'library', 'forge'].includes(p.id)) {
    const [fx, fz] = faceVec(p.face), s = doorStep(p, 1.0);
    for (const side of [-1, 1]) clump(g, s.x + fz * side * 2.4, s.z - fx * side * 2.4, p.id.length * 7 + side, 4, 0.7);
  }
  memorial(g, 50, 35);
  postbox(g, 40, 58.4);
  phonebox(g, 61, 58);
  bench(g, BENCH[0], BENCH[1], -Math.PI / 2);
  bench(g, 56, 33.2, 0);
  scarecrow(g, 9.5, 44);
  for (const x of [8, 26, 42, 58, 74, 100]) lamp(g, x, 59.1);
  lamp(g, 33.6, 40); lamp(g, 66.4, 40); lamp(g, 85, 44.4);
  // hedges round the sheep field and along the lanes' edges
  const [fx0, fz0, fx1, fz1] = FIELD;
  hedgeRow(g, fx0, fz0, fx1, fz0); hedgeRow(g, fx0, fz1, fx1, fz1); hedgeRow(g, fx0, fz0, fx0, fz1); hedgeRow(g, fx1, fz0, fx1, fz1);
  hedgeRow(g, 1.5, 4, 1.5, 32, 1.4); hedgeRow(g, 110.5, 4, 110.5, 88, 1.4); hedgeRow(g, 2, 89.5, 110, 89.5, 1.4);
  TREES.forEach(([x, z, k, s], i) => tree(g, x, z, k, s, i));
  // wheat on the hill behind the farm, and a cart
  for (let i = 0; i < 40; i++) part(g, CONE, '#e0c46a', 4 + (i % 10) * 2.3 + hash(i, 1), 0.5, 18 + Math.floor(i / 10) * 2.6 + hash(i, 2), 0.7, 1.0, 0.7).castShadow = false;
  bake(g);
  return g;
}

// ---------- the live things ----------
// Wren and the villagers: chunky, with big heads; userData has the limbs to animate
export function person(look = {}) {
  const g = new THREE.Group();
  const body = new THREE.Group(); g.add(body);
  const L = look.tall ? 1.08 : look.short ? 0.9 : 1;
  const wide = look.round ? 1.22 : look.broad ? 1.15 : 1;
  const skin = look.skin || '#f1c9a5';
  const top = look.top || '#6a7a8a', legsC = look.legs || '#3a3a44';
  const add = (geo, c, x, y, z, sx, sy, sz, parent = body, e) => part(parent, geo, c, x, y, z, sx, sy, sz, e);
  const legs = [], arms = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(s * 0.12 * wide, 0.62 * L, 0); body.add(hip);
    add(CYL, look.skirt ? skin : legsC, 0, -0.3 * L, 0, 0.17, 0.6 * L, 0.17, hip);
    add(BOX, look.wellies ? '#3f6a48' : '#3a2f28', 0, -0.6 * L, 0.05, 0.2, 0.13, 0.3, hip);
    if (look.wellies) add(CYL, '#3f6a48', 0, -0.42 * L, 0, 0.21, 0.34, 0.21, hip);
    legs.push(hip);
    const sh = new THREE.Group(); sh.position.set(s * 0.29 * wide, 1.1 * L, 0); body.add(sh);
    add(CYL, look.cardigan ? shade(top, -0.08) : top, 0, -0.22 * L, 0, 0.15, 0.48 * L, 0.15, sh);
    add(SPH, skin, 0, -0.48 * L, 0, 0.13, 0.13, 0.13, sh);
    arms.push(sh);
  }
  add(new THREE.CylinderGeometry(0.23, 0.29, 0.6 * L, 8), top, 0, 0.9 * L, 0, wide, 1, 0.75 * wide);
  if (look.skirt) add(CONE, look.skirt, 0, 0.55 * L, 0, 0.75 * wide, 0.62 * L, 0.6 * wide);
  if (look.apron) add(BOX, look.apron, 0, 0.75 * L, 0.2 * wide, 0.42 * wide, 0.7 * L, 0.04);
  if (look.collar) add(BOX, '#f6f3ea', 0, 1.18 * L, 0.17, 0.1, 0.07, 0.03);
  if (look.shawl) add(CYL, look.shawl, 0, 1.1 * L, 0, 0.62 * wide, 0.16, 0.5 * wide);
  if (look.cardigan) for (const s of [-1, 1]) add(BOX, shade(top, -0.08), s * 0.14 * wide, 0.9 * L, 0.21 * wide, 0.12, 0.58 * L, 0.03);
  if (look.satchel) {
    add(BOX, look.satchel, 0.3 * wide, 0.68 * L, 0.04, 0.16, 0.36, 0.42);
    add(BOX, shade(look.satchel, -0.1), 0.32 * wide, 0.8 * L, 0.04, 0.17, 0.12, 0.43);
    const strap = add(BOX, '#6a2a20', 0, 0.98 * L, 0, 0.06, 0.75, 0.62 * wide); strap.rotation.z = 0.75;
    add(BOX, '#e85a3a', -0.1, 1.0 * L, 0.21, 0.02, 0.42, 0.03);         // the red piping on the jacket
  }
  const head = new THREE.Group(); head.position.set(0, 1.42 * L, 0); body.add(head);
  add(BALL, skin, 0, 0.12, 0, 0.6, 0.58, 0.56, head);
  for (const s of [-1, 1]) {
    add(BALL, '#2a2420', s * 0.11, 0.14, 0.255, 0.07, 0.09, 0.04, head);          // eyes
    add(BALL, '#f0a08a', s * 0.18, 0.04, 0.23, 0.08, 0.05, 0.03, head);           // cheeks
  }
  add(BALL, shade(skin, -0.06), 0, 0.08, 0.28, 0.07, 0.07, 0.06, head);          // nose
  const hair = look.hair || '#5a3a25';
  if (look.bald) { for (const s of [-1, 1]) add(BALL, hair, s * 0.26, 0.12, -0.06, 0.14, 0.24, 0.32, head); }
  else {
    add(BALL, hair, 0, 0.22, -0.04, 0.63, 0.46, 0.58, head);
    add(BOX, hair, 0, 0.33, 0.18, 0.42, 0.1, 0.16, head);
  }
  if (look.bun) add(BALL, hair, 0, 0.44, -0.18, 0.26, 0.24, 0.26, head);
  if (look.bob) for (const s of [-1, 1]) add(BOX, hair, s * 0.27, 0.0, -0.02, 0.1, 0.36, 0.42, head);
  if (look.long) add(BOX, hair, 0, -0.18, -0.2, 0.5, 0.75, 0.14, head);
  if (look.beard) add(BALL, hair, 0, -0.08, 0.16, 0.42, 0.34, 0.32, head);
  if (look.moustache) add(BOX, hair, 0, 0.0, 0.29, 0.22, 0.06, 0.05, head);
  if (look.glasses) { for (const s of [-1, 1]) add(new THREE.TorusGeometry(0.07, 0.015, 4, 12), '#3a3030', s * 0.11, 0.14, 0.285, 1, 1, 1, head); }
  if (look.cap) { add(CYL, look.cap, 0, 0.42, -0.02, 0.56, 0.16, 0.56, head); add(BOX, look.cap, 0, 0.36, 0.26, 0.42, 0.04, 0.22, head); }
  if (look.postcap) {
    add(CYL, PAL.cap, 0, 0.44, 0, 0.6, 0.2, 0.6, head);
    add(CYL, '#c8352b', 0, 0.38, 0, 0.61, 0.06, 0.61, head);
    add(BOX, '#1a2238', 0, 0.36, 0.3, 0.4, 0.04, 0.2, head);
    add(BOX, PAL.brass, 0, 0.45, 0.3, 0.1, 0.08, 0.02, head);
  }
  // what they might hold: a parcel (overhead, delighted) or a letter
  const props = {};
  const parcel = new THREE.Group(); parcel.visible = false; parcel.position.set(0, 2.1 * L, 0.1); body.add(parcel); props.parcel = parcel;
  box(parcel, '#c9a46a', 0, 0, 0, 0.5, 0.36, 0.4); box(parcel, '#f6f3ea', 0, 0.01, 0, 0.52, 0.06, 0.42); box(parcel, '#f6f3ea', 0, 0.01, 0, 0.06, 0.38, 0.42);
  const letter = new THREE.Group(); letter.visible = false; letter.position.set(0.05, -0.5 * L, 0.12); arms[1].add(letter); props.letter = letter;
  box(letter, '#f6f3ea', 0, 0, 0, 0.32, 0.22, 0.02);
  const camera = new THREE.Group(); camera.visible = false; camera.position.set(0, 1.38 * L, 0.32); body.add(camera); props.camera = camera;
  box(camera, '#2a2a2e', 0, 0, 0, 0.36, 0.22, 0.16); cyl(camera, '#4a4a50', 0, 0, 0.12, 0.14, 0.14, 0.14).rotation.x = Math.PI / 2;
  const gnome = new THREE.Group(); gnome.visible = false; gnome.position.set(0, 0.9 * L, 0.36); body.add(gnome); props.gnome = gnome;
  gnomeFig(gnome, 0, 0, 0);
  // what they do about the village: a broom, a rod, a book, knitting, a trowel, a hammer, a seed bag
  const hand = (k, arm = 1) => { const q = new THREE.Group(); q.visible = false; q.position.set(0, -0.5 * L, 0.05); arms[arm].add(q); props[k] = q; return q; };
  const broom = hand('broom');
  box(broom, PAL.wood, 0, -0.1, 0.05, 0.05, 1.5, 0.05); box(broom, '#c9a04a', 0, -0.9, 0.05, 0.32, 0.3, 0.14);
  const rod = hand('rod');
  const rs = box(rod, PAL.woodDark, 0, 0, 0.9, 0.04, 0.04, 1.9); rs.rotation.x = -0.5;
  const line = box(rod, '#f0f0f0', 0, -0.4, 1.75, 0.01, 1.0, 0.01); line.castShadow = false;
  const book = new THREE.Group(); book.visible = false; book.position.set(0, 0.95 * L, 0.34); body.add(book); props.book = book;
  const bk = box(book, '#8a3a3a', 0, 0, 0, 0.36, 0.04, 0.26); bk.rotation.x = -0.7;
  const pg = box(book, '#f6f3ea', 0, 0.025, 0.0, 0.32, 0.02, 0.23); pg.rotation.x = -0.7;
  const knit = new THREE.Group(); knit.visible = false; knit.position.set(0, 0.85 * L, 0.32); body.add(knit); props.knit = knit;
  ball(knit, '#d8a03a', 0, 0, 0, 0.22, 0.12, 0.16); for (const sx of [-1, 1]) { const n = box(knit, '#ddd', sx * 0.08, 0.06, 0, 0.02, 0.02, 0.4); n.rotation.y = sx * 0.5; }
  const trowel = hand('trowel');
  box(trowel, '#9a9a9a', 0, -0.15, 0.08, 0.1, 0.18, 0.03); box(trowel, PAL.wood, 0, 0.0, 0.05, 0.04, 0.14, 0.04);
  const hammer = hand('hammer');
  box(hammer, PAL.wood, 0, 0, 0.15, 0.05, 0.05, 0.4); box(hammer, '#555', 0, 0, 0.36, 0.1, 0.2, 0.1);
  const seed = hand('seed', 0);
  ball(seed, '#e3d6b6', 0, -0.05, 0.05, 0.2, 0.24, 0.18);
  g.userData = { body, legs, arms, head, props, L };
  return g;
}
export function wren() {
  return person({ top: PAL.wren, legs: '#45495a', hair: '#8a4a2a', postcap: true, satchel: PAL.satchel, skin: '#f3cfb0' });
}
export function cat() {
  const g = new THREE.Group(); g.userData.live = true;
  const b = new THREE.Group(); g.add(b);
  const c = '#e08a3a', c2 = '#f6e2c4';
  const torso = ball(b, c, 0, 0.3, 0, 0.42, 0.36, 0.7);
  ball(b, c2, 0, 0.25, 0.18, 0.3, 0.26, 0.3);
  const head = new THREE.Group(); head.position.set(0, 0.55, 0.36); b.add(head);
  ball(head, c, 0, 0, 0, 0.42, 0.36, 0.36);
  for (const s of [-1, 1]) { part(head, CONE4, c, s * 0.13, 0.2, 0, 0.14, 0.18, 0.1).rotation.z = -s * 0.2; ball(head, '#2a3a2a', s * 0.09, 0.03, 0.16, 0.06, 0.07, 0.04); }
  ball(head, '#e88a8a', 0, -0.04, 0.19, 0.05, 0.04, 0.03);
  const tail = new THREE.Group(); tail.position.set(0, 0.35, -0.3); b.add(tail);
  cyl(tail, c, 0, 0.25, -0.05, 0.09, 0.55, 0.09).rotation.x = -0.4;
  const legs = [];
  for (const [x, z] of [[-0.12, 0.2], [0.12, 0.2], [-0.12, -0.2], [0.12, -0.2]]) { const l = new THREE.Group(); l.position.set(x, 0.22, z); b.add(l); cyl(l, c, 0, -0.11, 0, 0.09, 0.24, 0.09); legs.push(l); }
  g.userData = { live: true, body: b, head, tail, legs, torso };
  return g;
}
export function puppy() {
  const g = new THREE.Group(); g.userData.live = true;
  const b = new THREE.Group(); g.add(b);
  const c = '#d9b27a', c2 = '#8a5a32';
  ball(b, c, 0, 0.32, 0, 0.42, 0.38, 0.62);
  const head = new THREE.Group(); head.position.set(0, 0.6, 0.32); b.add(head);
  ball(head, c, 0, 0, 0, 0.44, 0.4, 0.4);
  ball(head, '#efd8b0', 0, -0.06, 0.18, 0.24, 0.18, 0.2);
  ball(head, '#2a2420', 0, -0.02, 0.28, 0.08, 0.06, 0.05);
  for (const s of [-1, 1]) { ball(head, c2, s * 0.21, -0.02, -0.02, 0.12, 0.32, 0.2); ball(head, '#2a2420', s * 0.1, 0.07, 0.19, 0.06, 0.07, 0.04); }
  const tail = new THREE.Group(); tail.position.set(0, 0.45, -0.3); b.add(tail);
  cyl(tail, c, 0, 0.12, -0.04, 0.08, 0.3, 0.08).rotation.x = -0.6;
  const legs = [];
  for (const [x, z] of [[-0.13, 0.18], [0.13, 0.18], [-0.13, -0.18], [0.13, -0.18]]) { const l = new THREE.Group(); l.position.set(x, 0.2, z); b.add(l); cyl(l, c, 0, -0.1, 0, 0.1, 0.22, 0.1); legs.push(l); }
  const bun = new THREE.Group(); bun.position.set(0, -0.14, 0.32); head.add(bun);
  ball(bun, '#c8853a', 0, 0, 0, 0.3, 0.2, 0.26); ball(bun, '#f6f3ea', 0, 0.07, 0, 0.18, 0.06, 0.15);
  g.userData = { live: true, body: b, head, tail, legs, bun };
  return g;
}
export function heron() {
  const g = new THREE.Group(); g.userData.live = true;
  const b = new THREE.Group(); g.add(b);
  ball(b, '#9aa4ab', 0, 1.0, 0, 0.4, 0.4, 0.7);
  ball(b, '#6f7a82', 0, 1.05, -0.12, 0.42, 0.3, 0.62);
  const neck = new THREE.Group(); neck.position.set(0, 1.15, 0.25); b.add(neck);
  cyl(neck, '#e4e6e6', 0, 0.3, 0.05, 0.1, 0.6, 0.1).rotation.x = 0.25;
  ball(neck, '#e4e6e6', 0, 0.62, 0.12, 0.2, 0.18, 0.24);
  box(neck, '#2a2a2e', 0, 0.68, 0.0, 0.04, 0.05, 0.3);
  part(neck, CONE, '#e0b040', 0, 0.6, 0.38, 0.06, 0.36, 0.06).rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) cyl(b, '#c09a4a', s * 0.08, 0.4, 0, 0.04, 0.8, 0.04);
  g.userData = { live: true, body: b, neck };
  return g;
}
export function duck(i = 0) {
  const g = new THREE.Group(); g.userData.live = true;
  const drake = i === 0;
  ball(g, drake ? '#d8d2c4' : '#9a7a5a', 0, 0.15, 0, 0.38, 0.26, 0.55);
  ball(g, drake ? '#2f6a4a' : '#8a6a4a', 0, 0.38, 0.2, 0.22, 0.22, 0.22);
  box(g, '#e8a03a', 0, 0.35, 0.34, 0.1, 0.05, 0.14);
  return g;
}
export function sheep() {
  const g = new THREE.Group(); g.userData.live = true;
  for (let i = 0; i < 6; i++) blob(g, i % 2 ? '#f6f3ea' : '#e9e4d8', (i % 3 - 1) * 0.25, 0.65 + (i > 2 ? 0.15 : 0), (i % 2 - 0.5) * 0.4, 0.6, 0.55, 0.6);
  ball(g, '#2f2a28', 0, 0.75, 0.55, 0.28, 0.32, 0.32);
  for (const [x, z] of [[-0.2, 0.3], [0.2, 0.3], [-0.2, -0.3], [0.2, -0.3]]) cyl(g, '#2f2a28', x, 0.22, z, 0.09, 0.44, 0.09);
  return g;
}
export function gnome() { const g = new THREE.Group(); g.userData.live = true; gnomeFig(g, 0, 0, 0); return g; }
// Biscuit's trail: floury pawprints from the bakery to the shed
export function pawprints() {
  const pts = [];
  for (let i = 0; i < PRINTS.length - 1; i++) {
    const [ax, az] = PRINTS[i], [bx, bz] = PRINTS[i + 1], L = Math.hypot(bx - ax, bz - az);
    const nx = -(bz - az) / L, nz = (bx - ax) / L;
    for (let s = 0; s < L; s += 0.9) { const side = (pts.length % 2 ? 1 : -1) * 0.14; pts.push([ax + (bx - ax) * s / L + nx * side, az + (bz - az) * s / L + nz * side, Math.atan2(bx - ax, bz - az)]); }
  }
  const geo = new THREE.CylinderGeometry(0.09, 0.09, 0.02, 8);
  const m = new THREE.InstancedMesh(geo, mat('#f8f4ea', { roughness: 1 }), pts.length * 3);
  const o = new THREE.Object3D();
  let k = 0;
  for (const [x, z, a] of pts) for (const [dx, dz, s] of [[0, 0.06, 1.2], [-0.08, -0.07, 0.6], [0.08, -0.07, 0.6]]) {
    o.position.set(x + Math.cos(a) * dx + Math.sin(a) * dz, 0.06, z - Math.sin(a) * dx + Math.cos(a) * dz); o.scale.set(s, 1, s); o.updateMatrix(); m.setMatrixAt(k++, o.matrix);
  }
  m.userData.live = true;
  return m;
}
export function bellFrame() {
  const g = new THREE.Group(); g.userData.live = true;
  for (const s of [-1, 1]) { box(g, PAL.woodDark, s * 1.2, 1.6, 0, 0.25, 3.2, 0.25); const brace = box(g, PAL.woodDark, s * 1.2, 0.6, 0, 0.18, 1.4, 0.18); brace.rotation.x = 0.5; const b2 = box(g, PAL.woodDark, s * 1.2, 0.6, 0, 0.18, 1.4, 0.18); b2.rotation.x = -0.5; }
  box(g, PAL.woodDark, 0, 3.15, 0, 2.8, 0.25, 0.3);
  const swing = new THREE.Group(); swing.position.y = 3.0; g.add(swing);
  const prof = [];
  for (let i = 0; i <= 10; i++) { const t = i / 10; prof.push(new THREE.Vector2(0.18 + Math.pow(t, 2.2) * 0.62 + (t > 0.9 ? (t - 0.9) * 1.2 : 0), -t * 1.1)); }
  const bell = new THREE.Mesh(new THREE.LatheGeometry(prof, 16), mat(PAL.bronze, { metalness: 0.6, roughness: 0.35, side: THREE.DoubleSide }));
  bell.castShadow = true; swing.add(bell);
  ball(swing, PAL.bronze, 0, -1.0, 0, 0.18, 0.18, 0.18, { metalness: 0.6, roughness: 0.35 });
  cyl(swing, PAL.woodDark, 0, 0.05, 0, 0.35, 0.2, 0.35);
  g.userData.swing = swing;
  return g;
}
export function bunting() {
  const g = new THREE.Group(); g.userData.live = true;
  const lines = [[[50, 35], [37.5, 34]], [[50, 35], [61, 36]], [[50, 35], [62, 52]], [[50, 35], [38, 54.5]], [[37.5, 34], [33.6, 40]], [[61, 36], [66.4, 40]]];
  const cols = ['#e85a5a', '#f2c84a', '#5a9ae8', '#7ac85a', '#f6f3ea', '#d86ab0'];
  const tri = new THREE.ConeGeometry(0.2, 0.36, 3);
  for (const [[ax, az], [bx, bz]] of lines) {
    const L = Math.hypot(bx - ax, bz - az), n = Math.floor(L / 0.6);
    for (let i = 1; i < n; i++) {
      const t = i / n, sag = Math.sin(t * Math.PI) * 0.9;
      const m = new THREE.Mesh(tri, mat(cols[i % cols.length], { side: THREE.DoubleSide }));
      m.position.set(ax + (bx - ax) * t, 3.4 - sag, az + (bz - az) * t); m.rotation.set(Math.PI, Math.atan2(bx - ax, bz - az), 0); m.scale.z = 0.2;
      g.add(m);
    }
  }
  return g;
}
export function cloud(seed) {
  const g = new THREE.Group(); g.userData.live = true;
  const m = new THREE.MeshBasicMaterial({ color: '#fbfbf6' });
  for (let i = 0; i < 5; i++) { const b = new THREE.Mesh(BLOB, m); b.position.set((i - 2) * 2.2 + hash(seed, i) * 1.2, hash(seed, i + 5) * 1.2, hash(seed, i + 9) * 2); b.scale.set(4 + hash(seed, i + 2) * 2, 2.4, 3.5); g.add(b); }
  return g;
}
export function marker() {
  // a soft ring on the ground under whatever Wren is about to use
  const m = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.95, 32), new THREE.MeshBasicMaterial({ color: '#fff6d8', transparent: true, opacity: 0.8, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.08; m.userData.live = true;
  return m;
}
