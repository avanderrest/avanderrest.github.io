/* The Garden Shed: the models. The garden, the shed and the stall stand side by side along
   one lane, left to right, and everything in them is built here from three.js primitives:
   every flower (a head per kind, in its colour), the four vases, the pots and what grows in
   them, the can, the packets, the reels, the people at the counter, and the places
   themselves. The only pictures are her painted stems, on the fronts of the seed packets.

   One unit is about a centimetre. Up is +y, the lane runs along x, and every place is seen
   from +z looking towards -z. Nothing in here knows the rules. */

import * as THREE from 'three';
import { FLOWERS, COLOURS, VASES, flowerOf, colourOf } from './sim.js';

const TAU = Math.PI * 2;

// ---------- where everything is ----------
// The camera's box for each place: the centre it looks at, and the width and height that
// must stay in view. Then the spots the page puts things on.
export const PLACE_BOX = [
  { x: -705, y: 92, z: -30, w: 590, h: 250, pitch: 0.24 },   // the garden
  { x: 0, y: 146, z: -50, w: 490, h: 236, pitch: 0.24 },      // the shed
  { x: 720, y: 128, z: -30, w: 520, h: 236, pitch: 0.1 },     // the stall
];
export const AT = {
  // the garden: two tiers of staging, four pots to a tier; the seed tray; the can's spot
  pot: (i) => new THREE.Vector3(-787 + (i % 4) * 58, i < 4 ? 112 : 52, i < 4 ? -78 : -20),
  packet: (i) => new THREE.Vector3(-882 + (i % 6) * 15, 31, 24 + Math.floor(i / 6) * 15),
  can: new THREE.Vector3(-555, 0, 26),
  rainbutt: new THREE.Vector3(-275, 0, -70),
  // the shed: the vase shelf and the reels over it, the bench, the flower shelves
  vase: (i) => new THREE.Vector3(-156 + i * 28, 118, -112),
  reel: (i) => new THREE.Vector3(-161 + i * 15.5, 178, -112),
  bucket: (i) => new THREE.Vector3(123 + (i % 5) * 27, i < 5 ? 172 : 108, -110),
  bench: new THREE.Vector3(0, 88.5, -28),
  book: new THREE.Vector3(84, 88, -12),
  door: new THREE.Vector3(-210, 96, -128),
  // the stall: the customer's spot, the counter top, the sign, the boards
  customer: new THREE.Vector3(700, 0, -26),
  made: (i) => new THREE.Vector3(781 + i * 32, 99, 42),
  sign: new THREE.Vector3(606, 178, 62),
  board: new THREE.Vector3(604, 99, 46),
  laneSign: new THREE.Vector3(985, 0, -62),
};

// ---------- materials and shapes, shared ----------
const mats = new Map();
export function mat(color, o = {}) {
  const key = color + JSON.stringify(o);
  if (!mats.has(key)) mats.set(key, new THREE.MeshLambertMaterial({ color, ...o }));
  return mats.get(key);
}
// a material for something the page lights or recolours: never shared, never baked
export const ownMat = (color, o = {}) => new THREE.MeshLambertMaterial({ color, ...o });
export const GEO = {
  ball: new THREE.SphereGeometry(1, 14, 10),
  bead: new THREE.SphereGeometry(1, 8, 6),
  lump: new THREE.DodecahedronGeometry(1, 0),
  box: new THREE.BoxGeometry(1, 1, 1),
  post: new THREE.CylinderGeometry(1, 1, 1, 12),
  stick: new THREE.CylinderGeometry(1, 1, 1, 6),
  cone: new THREE.ConeGeometry(1, 1, 10),
  blade: new THREE.ConeGeometry(1, 1, 4),
  disc: new THREE.CylinderGeometry(1, 1, 1, 20),
  ring: new THREE.TorusGeometry(1, 0.12, 6, 24).rotateX(Math.PI / 2),
  // a half disc facing +z, its flat edge up: a scallop
  scallop: new THREE.CylinderGeometry(1, 1, 1, 14, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2),
};
const hidden = new THREE.MeshBasicMaterial({ visible: false });

function part(geo, color, sx, sy, sz, x = 0, y = 0, z = 0, o = {}) {
  const m = new THREE.Mesh(geo, typeof color === 'string' ? mat(color, o.look) : color);
  m.scale.set(sx, sy, sz); m.position.set(x, y, z);
  m.castShadow = o.shadow !== false; m.receiveShadow = o.receive !== false;
  return m;
}
const ball = (c, sx, sy, sz, x, y, z, o) => part(GEO.ball, c, sx, sy, sz, x, y, z, o);
const bead = (c, sx, sy, sz, x, y, z, o) => part(GEO.bead, c, sx, sy, sz, x, y, z, o);
const box = (c, sx, sy, sz, x, y, z, o) => part(GEO.box, c, sx, sy, sz, x, y, z, o);
const lump = (c, sx, sy, sz, x, y, z, o) => part(GEO.lump, c, sx, sy, sz, x, y, z, o);
// a cylinder from a to b (both [x, y, z]) of radius r
function rod(c, r, a, b, geo = GEO.stick, o = {}) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), l = A.distanceTo(B);
  const m = part(geo, c, r, l, r, (A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2, o);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  return m;
}
// n copies round the y axis at radius r: each one turned to face out, then leant by `lean`
// (positive tips its top, or its far end, outwards and down)
function ring(g, n, geo, color, [sx, sy, sz], r, y, lean, off = 0) {
  for (let k = 0; k < n; k++) {
    const a = off + (k / n) * TAU;
    const m = part(geo, color, sx, sy, sz, Math.sin(a) * r, y, Math.cos(a) * r);
    m.rotation.set(lean, a, 0, 'YXZ');
    g.add(m);
  }
}
function lathe(points, color, segs = 28, o = {}) {
  const g = new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segs);
  const m = new THREE.Mesh(g, typeof color === 'string' ? mat(color, o.look) : color);
  m.castShadow = o.shadow !== false; m.receiveShadow = true;
  return m;
}
const mix = (a, b, t) => `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;
export function hashStr(s) { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; }
const pick = (arr, h) => arr[(h >>> 0) % arr.length];

// ---------- baking ----------
// A model is built from many small meshes; this merges every opaque one under a group (to
// any depth, but not those marked userData.live, which the page moves or lights) into one
// mesh coloured per vertex. Clones of a baked model share its geometry.
const baked = new THREE.MeshLambertMaterial({ vertexColors: true });
export function bake(g, shadow = true) {
  g.updateMatrixWorld(true);
  const inv = g.matrixWorld.clone().invert();
  const parts = [];
  g.traverse((m) => {
    if (!m.isMesh || m.userData.live || m.userData.hit || m.userData.drop) return;
    const list = Array.isArray(m.material) ? m.material : [m.material];
    if (list.some((x) => x.transparent || x.map || !x.visible || x.emissive?.getHex())) return;
    parts.push(m);
  });
  if (parts.length < 2) return g;
  const geos = [];
  let n = 0;
  for (const m of parts) {
    const geo = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(inv.clone().multiply(m.matrixWorld));
    const mt = Array.isArray(m.material) ? m.material[0] : m.material, c = mt.color;
    let cols;
    // an already baked model keeps its own colours (times its material's, which is white)
    if (mt.vertexColors && geo.attributes.color) cols = Float32Array.from(geo.attributes.color.array);
    else { cols = new Float32Array(geo.attributes.position.count * 3); for (let k = 0; k < geo.attributes.position.count; k++) cols.set([c.r, c.g, c.b], k * 3); }
    geos.push([geo, cols]); n += geo.attributes.position.count;
    m.parent.remove(m);
  }
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const [geo, cols] of geos) {
    pos.set(geo.attributes.position.array, o * 3); nor.set(geo.attributes.normal.array, o * 3); col.set(cols, o * 3);
    o += geo.attributes.position.count; geo.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mesh = new THREE.Mesh(merged, baked);
  mesh.castShadow = shadow; mesh.receiveShadow = true;
  g.add(mesh);
  // drop the groups the bake emptied
  const empty = [];
  g.traverse((x) => { if (x !== g && !x.isMesh && !x.children.length && !x.isLight) empty.push(x); });
  for (const x of empty) x.parent.remove(x);
  return g;
}

// ---------- picking ----------
// Everything you click or drop onto gets an invisible box round it (or a ball, for a
// flower's head), carrying what it is in userData. The page raycasts those, never the art.
export function proxy(group, hit, o = {}) {
  group.updateMatrixWorld(true);
  const inv = group.matrixWorld.clone().invert();
  const b = new THREE.Box3();
  group.traverse((m) => { if (m.isMesh && m.material !== hidden) { m.geometry.computeBoundingBox(); b.union(m.geometry.boundingBox.clone().applyMatrix4(inv.clone().multiply(m.matrixWorld))); } });
  const pad = o.pad ?? 1.5;
  b.expandByScalar(pad);
  const size = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
  const m = new THREE.Mesh(GEO.box, hidden);
  m.scale.copy(size); m.position.copy(c);
  m.userData.hit = hit; if (o.drop) m.userData.drop = o.drop; m.userData.owner = group; m.userData.pri = o.pri || 0;
  group.add(m);
  return m;
}
export function boxProxy(group, hit, size, centre, o = {}) {
  const m = new THREE.Mesh(GEO.box, hidden);
  m.scale.set(...size); m.position.set(...centre);
  m.userData.hit = hit; if (o.drop) m.userData.drop = o.drop; m.userData.owner = group; m.userData.pri = o.pri || 0;
  group.add(m);
  return m;
}
// the pick box of an arrangement: its vase, and a column above it as wide as the vase
export function arrangementProxy(group, vid, hit, o = {}) {
  const v = VASE3[vid], w = Math.max(v.w, 18) + 4, h = o.vaseOnly ? v.h + 4 : v.h + v.reach * 0.9;
  return boxProxy(group, hit, [w, h, w], [0, h / 2, 0], o);
}
export function ballProxy(group, hit, at, r, o = {}) {
  const m = new THREE.Mesh(GEO.ball, hidden);
  m.scale.setScalar(r); m.position.copy(at);
  m.userData.hit = hit; if (o.drop) m.userData.drop = o.drop; m.userData.owner = o.owner || group; m.userData.pri = o.pri || 0;
  group.add(m);
  return m;
}

// ---------- the flowers ----------
// A head is built round the origin, facing up; the flat-faced kinds are then tipped towards
// the camera. Each is a little larger than life, so it reads from across the shed.
const HEADS = {
  daisy(c, g) {
    g.add(bead('#f2c53a', 1.6, 0.8, 1.6, 0, 0.5, 0));
    ring(g, 14, GEO.bead, '#fbf8ef', [0.7, 0.25, 2.3], 2.7, 0.2, -0.15);
    g.rotation.x = 0.85;
  },
  forgetmenot(c, g) {
    const spots = [[-2, 0, 0.6], [1.7, 0.9, 0.2], [0, 2.1, -0.4], [2.4, -1.2, 0.8], [-1.3, -1.8, 1]];
    for (const [x, y, z] of spots) {
      const f = new THREE.Group();
      ring(f, 5, GEO.bead, c.m, [0.62, 0.22, 0.62], 0.62, 0, 0);
      f.add(bead('#f2d069', 0.32, 0.3, 0.32, 0, 0.2, 0));
      f.position.set(x, y, z); f.rotation.x = 1.1;
      g.add(f, rod('#57843b', 0.18, [0, -3, 0], [x, y, z]));
    }
  },
  sweetpea(c, g) {
    for (const [x, y, z, s] of [[0, 0, 0, 1], [1.9, -3.2, 0.4, 0.85]]) {
      const f = new THREE.Group();
      f.add(bead(c.m, 2.6, 2.3, 0.6, 0, 1.2, -0.4), bead(c.l, 1.3, 1.4, 0.9, -1.1, 0, 0.5), bead(c.l, 1.3, 1.4, 0.9, 1.1, 0, 0.5), bead(c.d, 0.8, 0.7, 0.8, 0, -0.5, 0.9));
      f.position.set(x, y, z); f.scale.setScalar(s); f.rotation.z = x ? -0.4 : 0.1;
      g.add(f);
    }
  },
  tulip(c, g) {
    ring(g, 3, GEO.bead, mix(c.m, c.d, 0.15), [1.75, 3.7, 0.9], 1.25, 3, 0.14);
    ring(g, 3, GEO.bead, c.m, [1.6, 3.5, 0.9], 1.3, 3.2, 0.1, Math.PI / 3);
    g.add(bead('#3f6b2c', 1.1, 0.6, 1.1, 0, 0, 0));
  },
  sunflower(c, g) {
    g.add(bead('#6b3f1e', 3.2, 1.1, 3.2, 0, 0.5, 0), bead('#8a5a30', 2.2, 0.6, 2.2, 0, 1.2, 0));
    ring(g, 16, GEO.bead, '#f2b632', [1.2, 0.3, 3.1], 5.3, 0.3, -0.08);
    ring(g, 16, GEO.bead, '#e09a28', [1, 0.3, 2.6], 4.6, 0.1, 0.05, TAU / 32);
    g.add(bead('#4f7a33', 3, 0.8, 3, 0, -0.6, 0));
    g.rotation.x = 0.95;
  },
  rose(c, g) {
    g.add(bead('#4f7a33', 1.5, 0.8, 1.5, 0, -1.6, 0));
    ring(g, 5, GEO.blade, '#4f7a33', [0.7, 2.2, 0.3], 1.6, -1.6, 1.6);
    g.add(bead(mix(c.m, c.d, 0.2), 1.6, 2.1, 1.6, 0, 1.1, 0));
    ring(g, 5, GEO.bead, c.m, [1.8, 2.2, 0.8], 1.6, 0.6, 0.18);
    ring(g, 6, GEO.bead, mix(c.m, c.l, 0.3), [2.1, 2.1, 0.8], 2.6, 0.1, 0.55, 0.5);
    g.rotation.x = 0.45;
  },
  dahlia(c, g) {
    const petal = (n, len, r, y, lean, col, off = 0) => {
      for (let k = 0; k < n; k++) {
        const a = off + (k / n) * TAU;
        const m = part(GEO.blade, col, 0.95, len, 0.42, Math.sin(a) * (r + len / 2), y, Math.cos(a) * (r + len / 2));
        m.rotation.set(Math.PI / 2 + lean, a, 0, 'YXZ');
        g.add(m);
      }
    };
    petal(16, 3.3, 1.5, 0, -0.1, c.m);
    petal(12, 2.4, 1.1, 0.7, -0.5, c.l, 0.26);
    petal(8, 1.5, 0.6, 1.3, -0.9, c.l, 0.1);
    g.add(bead(c.d, 1, 0.8, 1, 0, 1.4, 0), bead('#4f7a33', 2.2, 0.8, 2.2, 0, -0.6, 0));
    g.rotation.x = 0.8;
  },
  lavender(c, g) {
    for (let i = 0; i < 9; i++) {
      const r = 0.85 - i * 0.05;
      g.add(bead(i % 2 ? c.l : c.m, r, r * 1.2, r, i % 2 ? 0.45 : -0.45, i * 1.45, i % 3 ? 0.3 : -0.3));
      g.add(bead(i % 2 ? c.m : c.l, r * 0.8, r, r * 0.8, i % 2 ? -0.4 : 0.4, i * 1.45 + 0.7, 0));
    }
  },
  hyacinth(c, g) {
    for (let i = 0; i < 7; i++) {
      const r = 2 - i * 0.2;
      ring(g, 5, GEO.bead, (i % 2 ? c.l : c.m), [0.95, 0.95, 0.95], r, i * 1.7, 0, i * 0.6);
    }
    g.add(bead(c.l, 0.9, 1, 0.9, 0, 12, 0));
  },
  iris(c, g) {
    ring(g, 3, GEO.bead, c.l, [1.1, 3.2, 0.45], 0.75, 2.6, -0.18);
    ring(g, 3, GEO.bead, c.m, [1.35, 0.42, 3.1], 2.3, 0.4, 0.5, Math.PI / 3);
    ring(g, 3, GEO.bead, '#f2c53a', [0.35, 0.32, 1.1], 1.5, 1.1, 0.25, Math.PI / 3);
    g.add(bead('#4f7a33', 0.8, 1.2, 0.8, 0, -0.6, 0));
  },
};
const SPIKE = { lavender: true, hyacinth: true };
const headCache = new Map(), stemCache = new Map();
function rawHead(k) {
  const g = new THREE.Group(), inner = new THREE.Group();
  HEADS[flowerOf(k)](COLOURS[colourOf(k)], inner);
  inner.scale.setScalar(flowerOf(k) === 'sunflower' ? 1.25 : 1.3);
  g.add(inner);
  return g;
}
// a flower's head alone (for the plants in the pots), baked and cloned
export function makeHead(k) {
  if (!headCache.has(k)) headCache.set(k, bake(rawHead(k), false));
  return headCache.get(k).clone();
}
// One cut stem: the cut end at the origin, the head STEM_LEN up, a leaf on the way.
export const STEM_LEN = 44;
export function makeStem(k) {
  if (!stemCache.has(k)) {
    const g = new THREE.Group(), L = SPIKE[flowerOf(k)] ? STEM_LEN - 8 : STEM_LEN;
    g.add(rod('#57843b', 0.5, [0, 0, 0], [0.7, L * 0.5, 0]), rod('#57843b', 0.45, [0.7, L * 0.5, 0], [0, L, 0]));
    const leaf = bead('#6f9e49', 0.35, 4.2, 1.3, 2.4, L * 0.34, 0.3); leaf.rotation.z = -0.7;
    const leaf2 = bead('#5f8f3e', 0.35, 3.4, 1.1, -2, L * 0.55, -0.3); leaf2.rotation.z = 0.75;
    g.add(leaf, leaf2);
    const h = rawHead(k); h.position.y = L; g.add(h);
    stemCache.set(k, bake(g, true));
  }
  return stemCache.get(k).clone();
}
export const headTop = (k) => (SPIKE[flowerOf(k)] ? STEM_LEN + 6 : STEM_LEN);

// ---------- the vases ----------
// Each is turned on a lathe, its foot at y = 0. `mouth` is where the stems come out,
// `neck` where a ribbon is tied, `reach` how far the tallest stem stands above the mouth.
export const VASE3 = {
  bottle: { mouth: [34, 1.9], neck: [27.5, 2.6], reach: 40, lip: 1.2, h: 34, w: 16 },
  jar: { mouth: [20, 5.8], neck: [18.4, 6.4], reach: 33, lip: 3.6, h: 21, w: 15, glass: true },
  jug: { mouth: [28, 5.2], neck: [23.6, 6.2], reach: 40, lip: 3.4, h: 28, w: 20 },
  urn: { mouth: [30, 8.6], neck: [26, 8.4], reach: 43, lip: 5.4, h: 30, w: 21 },
};
const vaseCache = new Map();
function rawVase(vid) {
  const g = new THREE.Group();
  if (vid === 'bottle') {
    g.add(lathe([[0, 0], [6, 0], [7, 1.5], [7.6, 12], [7.1, 18], [4.2, 24], [2.4, 28], [2.3, 32], [2.9, 33], [2.9, 34.2], [1.9, 34.2], [1.6, 30]], '#b88452'));
    g.add(lathe([[7.15, 17.6], [4.3, 24.1], [2.45, 28.2], [2.4, 32.1], [3, 33.1], [3, 34.3]], '#6a4528'));
    g.add(part(GEO.ring, '#e9d6b0', 7.65, 6, 7.65, 0, 9, 0));
  } else if (vid === 'jar') {
    const glass = mat('#d6efe9', { transparent: true, opacity: 0.38, depthWrite: false });
    const jar = lathe([[0, 0.3], [6.3, 0.3], [6.9, 1.2], [7, 15.5], [6.2, 17], [6.2, 18.6], [6.9, 19.1], [6.9, 20.6], [5.9, 20.6], [5.8, 1]], glass, 28, { shadow: false });
    jar.renderOrder = 2; g.add(jar);
    const water = part(GEO.disc, mat('#bfe3ec', { transparent: true, opacity: 0.35, depthWrite: false }), 6.1, 11, 6.1, 0, 6.3, 0, { shadow: false });
    water.renderOrder = 1; g.add(water);
    g.add(part(GEO.ring, '#9cb7b0', 6.95, 4, 6.95, 0, 19.9, 0));
  } else if (vid === 'jug') {
    g.add(lathe([[0, 0], [6, 0], [7, 1], [8.6, 8], [8.7, 14], [7.3, 20], [5.7, 24.5], [6.4, 28], [5.6, 28.2], [4.9, 25]], '#f3efe4'));
    for (const [y, r] of [[3.5, 7.75], [12, 8.75], [14.2, 8.65]]) g.add(part(GEO.ring, '#3e64a8', r, 9, r, 0, y, 0));
    for (let k = 0; k < 7; k++) { const a = (k / 7) * TAU; const d = bead('#4f75b8', 1.3, 1.3, 0.4, Math.sin(a) * 8.45, 9, Math.cos(a) * 8.45); d.rotation.y = a; g.add(d); }
    const handle = new THREE.Mesh(new THREE.TorusGeometry(5.2, 1, 6, 14, Math.PI * 1.1), mat('#f3efe4'));
    handle.rotation.z = Math.PI / 2 - 0.15; handle.position.set(-8, 15, 0); handle.castShadow = true;
    const spout = part(GEO.cone, '#f3efe4', 2.4, 5, 1.6, 6.6, 27, 0); spout.rotation.z = -1.1;
    g.add(handle, spout);
  } else {
    g.add(lathe([[0, 0], [5.2, 0], [5.6, 2], [4.6, 4], [7.2, 10], [9.6, 17], [9.5, 22], [8, 25.5], [9.6, 28], [10.2, 30.2], [8.8, 30.4], [8.1, 27.5]], '#c0673f'));
    g.add(part(GEO.ring, '#9a4a2a', 9.75, 8, 9.75, 0, 19.5, 0), part(GEO.ring, '#e2a06e', 7.3, 6, 7.3, 0, 10.5, 0));
    for (const s of [-1, 1]) { const h = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.7, 5, 10), mat('#b45e38')); h.position.set(s * 9.8, 22, 0); h.rotation.y = Math.PI / 2; h.castShadow = true; g.add(h); }
  }
  return bake(g);
}
export function makeVase(vid) {
  if (!vaseCache.has(vid)) vaseCache.set(vid, rawVase(vid));
  return vaseCache.get(vid).clone();
}

// A bow round the neck, the loops and tails at the front.
function makeBow(vid, c) {
  const col = COLOURS[c], [y, r] = VASE3[vid].neck, g = new THREE.Group();
  g.add(part(GEO.ring, col.m, r + 0.5, 6, r + 0.5, 0, y, 0));
  for (const s of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.55, 5, 12), mat(col.m));
    loop.position.set(s * 2.2, y + 0.6, r + 1); loop.rotation.set(0, s * 0.35, s * 0.5); loop.scale.set(1.2, 0.8, 1); loop.castShadow = true;
    const tail = box(col.d, 1.2, 5, 0.3, s * 1.2, y - 2.6, r + 1); tail.rotation.z = s * 0.3;
    g.add(loop, tail);
  }
  g.add(bead(col.d, 1, 0.9, 0.8, 0, y, r + 1.2));
  return g;
}

// Where the stems of a vase go, in the order they are filled: the middle first, then out to
// either side alternately, as the drawn shop did, so one stem stands straight and a full urn
// fans. Each place leans out sideways (`ang`) and a little front or back (`tip`).
function stemPlaces(vid) {
  const v = VASES[vid], n = v.holds, out = [];
  for (let k = 0; k < n; k++) {
    const t = n === 1 ? 0 : (k / (n - 1)) * 2 - 1;
    out.push({ t, ang: t * v.spread * 0.85, len: VASE3[vid].reach * (1 - 0.16 * Math.abs(t)) - (k % 2 && n > 4 ? 7 : 0), tip: n > 3 ? (k % 2 ? 0.22 : -0.16) : 0 });
  }
  return out.sort((a, b) => Math.abs(a.t) - Math.abs(b.t) || a.t - b.t);
}
// A vase with whatever is in it. `pick` puts a ball round each flower's head, for the vase
// on the bench; `droop` lets tired stems hang.
export function makeArrangement(vid, stems, ribbon, o = {}) {
  const g = new THREE.Group(), v3 = VASE3[vid], [my] = v3.mouth;
  g.add(makeVase(vid));
  const places = stemPlaces(vid);
  const tilted = new THREE.Euler(), dir = new THREE.Vector3();
  stems.forEach((k, i) => {
    const p = places[i];
    if (!p) return;
    const s = makeStem(k);
    const droop = o.droop ? 1.35 : 1;
    tilted.set(p.tip * droop, 0, (-p.ang * droop * Math.PI) / 180, 'XYZ');
    dir.set(0, 1, 0).applyEuler(tilted);
    const mouth = new THREE.Vector3(p.t * v3.lip, my - 0.5, p.tip * v3.lip * 0.8);
    const base = mouth.clone().addScaledVector(dir, -(STEM_LEN - p.len));
    s.position.copy(base); s.rotation.copy(tilted);
    g.add(s);
    if (o.pick) ballProxy(g, { t: 'stem', i, k }, mouth.clone().addScaledVector(dir, p.len), 5.5, { pri: 2, owner: s, drop: 'vase' });
  });
  if (ribbon) g.add(makeBow(vid, ribbon));
  return g;
}

// ---------- the garden's pieces ----------
export function makePot(deep) {
  const g = new THREE.Group(), h = deep ? 17 : 14;
  g.add(lathe([[0, 0], [5.6, 0], [6, 0.6], [7.4, h - 2.5], [8.6, h - 2.2], [8.7, h], [7.6, h], [7.1, h - 2]], '#c46a3e'));
  g.userData.top = h - 1.2;
  return bake(g);
}
// what grows in a pot, by how far on it is: a sprout, a leafy clump, a bush, then the bush in
// flower. Wilted plants slump and go olive.
export function makePlant(k, stage, wilted, seed = 0) {
  const g = new THREE.Group(), leaf = wilted ? '#8d8a46' : '#5d9442', leaf2 = wilted ? '#7a7438' : '#4b7d36';
  const rot = (seed * 1.7) % TAU;
  if (stage === 0) {
    g.add(rod('#6f9e49', 0.4, [0, 0, 0], [0, 4, 0]), bead('#77b256', 1.8, 0.4, 1, -1.5, 4.4, 0), bead('#77b256', 1.8, 0.4, 1, 1.5, 4.6, 0));
  } else {
    const n = stage === 1 ? 4 : 7, size = stage === 1 ? 3.2 : 4.4, tall = stage === 1 ? 6 : 13;
    for (let j = 0; j < n; j++) {
      const a = rot + (j / n) * TAU, r = j === n - 1 ? 0 : size * 0.8;
      g.add(lump(j % 2 ? leaf : leaf2, size, size * (j === n - 1 ? 1.3 : 1), size, Math.sin(a) * r, tall * (j === n - 1 ? 0.75 : 0.45), Math.cos(a) * r));
    }
    if (stage === 3) {
      for (let j = 0; j < 3; j++) {
        const a = rot + (j / 3) * TAU + 0.4, x = Math.sin(a) * 4.5, z = Math.cos(a) * 4.5 + 1.5, y = tall + 6 + (j === 0 ? 4 : 0);
        g.add(rod('#57843b', 0.4, [x * 0.4, tall * 0.5, z * 0.4], [x, y, z]));
        const h = makeHead(k); h.position.set(x, y, z); h.scale.setScalar(0.85); g.add(h);
      }
    }
  }
  if (wilted) { g.scale.set(1, 0.62, 1); g.rotation.z = 0.25; }
  return bake(g);
}
export function makeCan() {
  const g = new THREE.Group(), zinc = '#6f9488';
  g.add(part(GEO.post, zinc, 7.5, 15, 7.5, 0, 7.5, 0), part(GEO.ring, '#58786e', 7.6, 8, 7.6, 0, 14.6, 0), part(GEO.ring, '#58786e', 7.6, 8, 7.6, 0, 1, 0));
  g.add(rod(zinc, 1.1, [6, 4, 0], [19, 17, 0]), rod('#58786e', 1.4, [-7.3, 13, 0], [-8, 3, 0]));
  const rose = part(GEO.cone, '#58786e', 2.6, 3.2, 2.6, 20, 18, 0); rose.rotation.z = Math.PI / 2 + 0.75; g.add(rose);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(6.2, 0.9, 6, 16, Math.PI), mat('#58786e'));
  handle.position.set(-1, 15, 0); handle.castShadow = true; g.add(handle);
  return bake(g);
}
// a seed packet: brown paper with her painted stem on the front
const loader = new THREE.TextureLoader();
const texCache = new Map();
export function flowerTex(k) {
  if (!texCache.has(k)) {
    const t = loader.load(`assets/flowers/${k}.png`);
    t.colorSpace = THREE.SRGBColorSpace;
    texCache.set(k, t);
  }
  return texCache.get(k);
}
export function makePacket(k) {
  const g = new THREE.Group();
  g.add(box('#c9a46c', 11, 15, 0.8, 0, 7.5, 0), box('#a8844e', 11.2, 2.4, 0.9, 0, 14.2, 0));
  const front = new THREE.Mesh(new THREE.PlaneGeometry(6, 12), new THREE.MeshLambertMaterial({ map: flowerTex(k), transparent: true, alphaTest: 0.4 }));
  front.position.set(0, 7, 0.45); g.add(front);
  g.rotation.x = -0.35;
  return g;
}
// ribbon on a reel, the end hanging down
export function makeReel(c) {
  const col = COLOURS[c], g = new THREE.Group();
  g.add(part(GEO.disc, '#c49a64', 3.6, 0.7, 3.6, 0, 0.35, 0), part(GEO.disc, col.m, 2.9, 3.2, 2.9, 0, 2.3, 0), part(GEO.disc, '#c49a64', 3.6, 0.7, 3.6, 0, 4.25, 0));
  g.add(box(col.m, 2, 9, 0.25, 1.6, -1, 3.1), part(GEO.ring, col.d, 2.95, 4, 2.95, 0, 3, 0));
  return bake(g);
}
// a zinc bucket of cut stems, two or three showing
export function makeBucket(k, n, tired) {
  const g = new THREE.Group();
  g.add(lathe([[0, 0], [5, 0], [6.2, 10], [6.6, 10.4], [5.9, 10.4], [5, 1]], '#a3adad'));
  g.add(part(GEO.ring, '#7f8a8a', 6.4, 6, 6.4, 0, 10.2, 0));
  const show = Math.max(1, Math.min(3, n));
  for (let j = 0; j < show; j++) {
    const t = show === 1 ? 0 : (j / (show - 1)) * 2 - 1, s = makeStem(k);
    s.position.set(t * 2, 1 - (j === 1 ? 0 : 4), (j % 2 ? -1 : 1) * 0.8);
    s.rotation.set(j === 1 ? -0.08 : 0.05, 0, -t * (tired ? 0.4 : 0.24));
    g.add(s);
  }
  return g;
}

// ---------- the people ----------
// From the waist up mostly, since the counter hides the rest. Built from who they are, so
// the same person always looks the same.
const SKIN = ['#f1c9a5', '#e0ac85', '#c98e64', '#a46a45', '#7d4d30', '#f5d5b8'];
const HAIR = ['#3b2a1c', '#6b4423', '#a5652e', '#d8b26a', '#9a9a9a', '#e8e4dc', '#2a1a12', '#b2472b'];
const COATS = ['#6f8fb0', '#b0654f', '#6c8b58', '#8a6aa6', '#b08a4a', '#5f7f86', '#a4566e'];
export function makePerson(who) {
  const h = hashStr(who), g = new THREE.Group();
  const w = who.toLowerCase();
  const old = /old|grandad|harold|ada|good hat/.test(w), child = /poppy/.test(w);
  const skin = pick(SKIN, h >>> 3), hair = old ? pick(['#9a9a9a', '#e8e4dc', '#c9c4ba'], h) : pick(HAIR, h >>> 5), coat = pick(COATS, h >>> 7);
  const body = new THREE.Group();
  // legs, a coat, arms resting forward, a neck, a head
  body.add(part(GEO.post, '#4a4a5a', 5, 70, 5, -6, 35, 0), part(GEO.post, '#4a4a5a', 5, 70, 5, 6, 35, 0));
  body.add(ball(coat, 17, 12, 12, 0, 128, 0));
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(14, 17, 62, 16), mat(coat)); torso.position.y = 100; torso.castShadow = true; body.add(torso);
  body.add(box(mix(coat, '#000000', 0.25), 1.2, 50, 1, 0, 100, 15.6));
  for (let j = 0; j < 3; j++) body.add(bead('#e8d9b0', 1.2, 1.2, 0.6, 2.4, 116 - j * 12, 15.8));
  for (const s of [-1, 1]) {
    body.add(rod(coat, 4.2, [s * 17, 128, 0], [s * 19, 106, 14]), rod(coat, 3.8, [s * 19, 106, 14], [s * 12, 100, 40]));
    body.add(ball(skin, 3.6, 3, 4, s * 11, 100, 44));
  }
  body.add(part(GEO.post, skin, 5, 9, 5, 0, 138, 0));
  const head = new THREE.Group(); head.position.set(0, 152, 1);
  head.add(ball(skin, 11, 12, 11, 0, 0, 0));
  for (const s of [-1, 1]) {
    head.add(bead('#2a1d14', 1.2, 1.5, 0.8, s * 4, 1.2, 10.3));
    head.add(bead('#e88f8f', 2, 1.2, 0.6, s * 6, -3, 9.4, { shadow: false }));
    head.add(bead(skin, 1.6, 2.2, 1.6, s * 11, 0, 0));
  }
  head.add(bead(mix(skin, '#a0522d', 0.25), 1.4, 1.6, 1.4, 0, -1, 11.2));
  head.add(box('#8a4a3a', 3.6, 0.7, 0.6, 0, -5.2, 10.4));
  // hair, then whatever they have on their head
  if (/headscarf/.test(w)) head.add(ball('#4f8b3b', 12, 12, 12, 0, 1.5, -1.5), part(GEO.cone, '#4f8b3b', 5, 9, 3, 0, -9, -9));
  else if (!/good hat|cook|farm|harold|van/.test(w) || /cook/.test(w)) {
    head.add(ball(hair, 11.6, 9, 11.8, 0, 3.4, -1.6));
    if ((h >>> 9) % 3 === 0 && !old) head.add(ball(hair, 6, 13, 6, 0, -6, -9));
    if (child) head.add(ball(hair, 3.4, 3.4, 3.4, -11, 1, -2), ball(hair, 3.4, 3.4, 3.4, 11, 1, -2));
  } else head.add(ball(hair, 11.4, 6, 11.6, 0, 1, -2));
  if (/good hat/.test(w)) head.add(part(GEO.disc, '#6a3550', 17, 1.2, 17, 0, 8, 0), part(GEO.post, '#6a3550', 9.6, 8, 9.6, 0, 12, 0), part(GEO.post, '#d8a33c', 9.8, 2, 9.8, 0, 9.5, 0), ball('#e05a7a', 2.4, 2.4, 2.4, 8, 12, 3));
  if (/cook/.test(w)) head.add(part(GEO.post, '#fbfaf5', 9, 11, 9, 0, 13, -1), ball('#fbfaf5', 11, 6, 11, 0, 19, -1));
  if (/farm|harold|van/.test(w)) head.add(ball(/farm/.test(w) ? '#5e6b3a' : /van/.test(w) ? '#2f4a6b' : '#5a5148', 11.8, 6, 12, 0, 5.5, -1), box(/farm/.test(w) ? '#4d5830' : /van/.test(w) ? '#24394f' : '#4a423a', 14, 1.2, 8, 0, 4.5, 10));
  if (/tomas|grandad/.test(w)) head.add(ball(hair, 8, 7, 6, 0, -7, 6));
  if (/old man|grandad|schoolteacher/.test(w)) for (const s of [-1, 1]) head.add(part(GEO.ring, '#3a2a1c', 2.6, 6, 2.6, s * 4, 1.2, 11), rod('#3a2a1c', 0.25, [s * 1.4, 1.2, 11.2], [s * -1.4, 1.2, 11.2]));
  body.add(head);
  if (/ines/.test(w)) { // and Marjorie the goat, by her knee
    const goat = new THREE.Group();
    goat.add(ball('#e8e2d4', 16, 10, 9, 0, 30, 0), ball('#e8e2d4', 6, 7, 5, 16, 42, 0), part(GEO.cone, '#a89c84', 1.2, 6, 1.2, 15, 50, 2), part(GEO.cone, '#a89c84', 1.2, 6, 1.2, 15, 50, -2));
    for (const [x, z] of [[-10, 5], [-10, -5], [10, 5], [10, -5]]) goat.add(part(GEO.post, '#cfc6b2', 1.8, 24, 1.8, x, 12, z));
    goat.position.set(-34, 0, 14); goat.rotation.y = 0.7;
    g.add(bake(goat));
  }
  g.add(body);
  if (child) g.scale.setScalar(0.72);
  // the head nods, so it stays out of the bake
  body.remove(head);
  bake(body);
  body.add(head);
  bake(head);
  g.userData.head = head;
  g.userData.headY = child ? 152 * 0.72 : 152;
  return g;
}

// ---------- words on a board ----------
export function textBoard(lines, { w = 256, h = 128, bg = '#33392f', fg = '#f4f1e6', font = 'Caveat, cursive', size = 64, border = null } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, w, h);
  if (border) { x.strokeStyle = border; x.lineWidth = 10; x.strokeRect(5, 5, w - 10, h - 10); }
  x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
  lines.forEach((t, i) => { x.font = `700 ${i === 0 ? size : size * 0.8}px ${font}`; x.fillText(t, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 0.95); });
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}

// ---------- the places ----------
// The lawn and the hedge take the season's colour, so the page keeps their materials.
export const SEASON_GRASS = { Spring: '#82b65a', Summer: '#97b84a', Autumn: '#a8a24c', Winter: '#9fb09c' };
export const SEASON_HEDGE = { Spring: '#4c8a3a', Summer: '#4f8236', Autumn: '#8a7a34', Winter: '#5e7560' };

function planks(g, x0, x1, y0, y1, z, depth, holes, cols, w = 16, vertical = true) {
  // a wall of upright boards from x0 to x1, with rectangular holes ([xa, xb, ya, yb])
  for (let x = x0, k = 0; x < x1 - 0.1; x += w, k++) {
    const xa = x, xb = Math.min(x1, x + w), cx = (xa + xb) / 2;
    let spans = [[y0, y1]];
    for (const [ha, hb, ya, yb] of holes) {
      if (cx <= ha || cx >= hb) continue;
      spans = spans.flatMap(([a, b]) => [[a, Math.min(b, ya)], [Math.max(a, yb), b]]).filter(([a, b]) => b - a > 0.5);
    }
    for (const [a, b] of spans) g.add(box(cols[k % cols.length], xb - xa - 0.8, b - a, depth, cx, (a + b) / 2, z));
  }
}
function sideWall(g, x, z0, z1, y1, cols, outside) {
  for (let z = z0, k = 0; z < z1 - 0.1; z += 16, k++) g.add(box(cols[k % cols.length], 8, y1, Math.min(16, z1 - z) - 0.8, x, y1 / 2, z + Math.min(16, z1 - z) / 2));
  g.add(box(outside, 1, y1, z1 - z0, x + (x < 0 ? -4.5 : 4.5), y1 / 2, (z0 + z1) / 2));
}
function tree(x, z, s = 1, crown = '#4f8236') {
  const g = new THREE.Group();
  g.add(rod('#6b4a2e', 9 * s, [0, 0, 0], [0, 150 * s, 0], GEO.post));
  for (const [dx, dy, dz, r] of [[0, 190, 0, 62], [-42, 160, 10, 44], [44, 166, -8, 46], [10, 232, 6, 40]]) g.add(lump(crown, r * s, r * s * 0.9, r * s, dx * s, dy * s, dz * s));
  g.position.set(x, 0, z);
  return g;
}
const PRISM = new THREE.CylinderGeometry(1, 1, 1, 3).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2);
function cottage(x, z, wall, roof, s = 1) {
  const g = new THREE.Group();
  g.add(box(wall, 150, 100, 90, 0, 50, 0));
  // the roof: a three-sided prism lying along x, its ridge up
  const r = new THREE.Mesh(PRISM, mat(roof));
  r.scale.set(166, 62, 62); r.position.set(0, 131, 0); r.castShadow = true;
  g.add(r);
  g.add(box('#7a5a40', 24, 50, 2, -20, 25, 46), box('#f6e3a8', 26, 22, 2, 35, 62, 46), box('#f6e3a8', 26, 22, 2, -45, 70, 46), box('#8a7a6a', 16, 40, 16, 50, 170, -10));
  g.position.set(x, 0, z); g.scale.setScalar(s);
  return g;
}
// the hedge: a row of lumps, in the season's own material
function hedge(g, x0, x1, z, hedgeMat, h = 70) {
  for (let x = x0; x < x1; x += 34) {
    const j = hashStr(`${x}${z}`) % 7;
    const m = new THREE.Mesh(GEO.lump, hedgeMat);
    m.scale.set(30 + j, h * (0.85 + j * 0.03), 30); m.position.set(x, h * 0.6, z + (j % 3) * 4); m.castShadow = true; m.receiveShadow = true;
    g.add(m);
  }
}

// The whole world, still: ground, sky-side hills, the garden, the shed, the stall and the
// lane. Returns the root and the pieces the page needs to reach.
export function buildWorld() {
  const root = new THREE.Group();
  const grass = ownMat(SEASON_GRASS.Spring), hedgeMat = ownMat(SEASON_HEDGE.Spring);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(9000, 5000), grass);
  ground.rotation.x = -Math.PI / 2; ground.position.z = -1200; ground.receiveShadow = true;
  ground.userData.hit = { t: 'ground' };
  root.add(ground);

  // far off: the hills, a few trees, and the cottages up the lane
  const far = new THREE.Group();
  for (let k = 0; k < 9; k++) far.add(lump(pick(['#7fa860', '#6f9a54', '#8fb06a'], k), 520 + (k % 3) * 160, 150 + (k % 4) * 40, 260, -2200 + k * 560, -20, -1700 - (k % 2) * 260, { shadow: false }));
  for (const [x, z, s] of [[-1060, -360, 1.1], [-430, -420, 0.9], [-1300, -700, 1.3], [300, -520, 1], [1180, -330, 1.15], [-80, -700, 1.2], [1500, -600, 1]]) far.add(tree(x, z, s));
  far.add(cottage(540, -520, '#f2e6cc', '#9a5a3a'), cottage(840, -560, '#e9dcc2', '#7a6a5a', 0.9), cottage(1120, -470, '#f3e2c4', '#a8643c', 1.05), cottage(-1150, -900, '#efe0c6', '#8a5a3a', 1.2));
  root.add(bake(far, true));
  const hedges = new THREE.Group();
  hedge(hedges, -1300, -260, -300, hedgeMat, 80);
  hedge(hedges, -240, 300, -330, hedgeMat, 90);
  hedge(hedges, 300, 1500, -210, hedgeMat, 64);
  root.add(hedges);

  // ---- the garden ----
  const gd = new THREE.Group();
  // a picket fence in front of the hedge, beds along it, a path of stones to the shed
  for (let x = -1180; x < -300; x += 14) gd.add(box('#f1e9d6', 8, 58, 2.5, x, 29, -262), part(GEO.blade, '#f1e9d6', 5.6, 6, 2, x, 61, -262));
  gd.add(box('#e5dcc6', 900, 5, 2, -740, 18, -260), box('#e5dcc6', 900, 5, 2, -740, 44, -260));
  gd.add(box('#5a3f2a', 820, 3, 60, -740, 1.4, -205));
  const bedCols = ['rose-pink', 'tulip-yellow', 'daisy-white', 'tulip-red', 'forgetmenot-blue', 'sweetpea-purple', 'dahlia-orange', 'rose-white'];
  for (let k = 0; k < 34; k++) {
    const x = -1130 + k * 24 + (k % 3) * 5, z = -218 + (k % 4) * 9, kk = bedCols[k % bedCols.length];
    gd.add(lump('#4f8b3b', 9, 8, 9, x, 6, z));
    const h = makeHead(kk); h.position.set(x + 2, 16 + (k % 3) * 3, z + 4); h.scale.setScalar(1.2); gd.add(h);
  }
  for (let k = 0; k < 9; k++) gd.add(part(GEO.disc, '#bdb3a0', 16, 2, 13, -470 + k * 26, 0.8, 70 - k * 4));
  // the staging: two slatted tiers on legs, the top one further back and higher
  const wood = '#9a6a42', wood2 = '#85593a';
  for (const [y, z] of [[112, -78], [52, -20]]) {
    for (let s = 0; s < 4; s++) gd.add(box(s % 2 ? wood : wood2, 250, 2.6, 8.4, -700, y - 1.3, z - 14 + s * 9.2));
    gd.add(box(wood2, 250, 4, 3, -700, y - 4, z + 18));
  }
  for (const x of [-822, -700, -578]) {
    gd.add(box(wood2, 5, 112, 5, x, 56, -94), box(wood2, 5, 112, 5, x, 56, -62));
    gd.add(box(wood2, 5, 52, 5, x, 26, -2), box(wood, 4, 4, 92, x, 50, -48));
  }
  // the seed tray on a crate, front left
  gd.add(box('#a87a4a', 104, 24, 46, -845, 12, 32), box('#8a6038', 106, 3, 48, -845, 25.5, 32), box('#b08752', 100, 4, 40, -845, 29, 32));
  for (const x of [-894, -796]) gd.add(box('#7a5232', 3, 26, 47, x, 13, 32));
  // a spade in the ground, a trug of weeds
  gd.add(rod('#8a6038', 1.4, [-950, 0, -80], [-962, 82, -94]), box('#8a8f8f', 13, 18, 1.4, -948, 6, -78));
  gd.add(box('#b5844f', 34, 10, 18, -505, 5, -90), lump('#5d9442', 8, 6, 8, -511, 12, -90), lump('#6f9e49', 8, 6, 8, -497, 12, -88));
  root.add(bake(gd));

  // ---- the shed ----
  const sh = new THREE.Group();
  const boards = ['#a77a52', '#9c7049', '#b3855a', '#a0744d'], out = '#7d5a3e';
  sh.add(box('#8a6243', 480, 2, 210, 0, 0.5, -25));
  for (let z = -128; z < 80; z += 14) sh.add(box(((z / 14) | 0) % 2 ? '#93694a' : '#86603f', 478, 0.6, 12.8, 0, 1.8, z + 7));
  planks(sh, -240, 240, 0, 250, -132, 7, [[-236, -184, 0, 192], [-12, 102, 132, 214]], boards);
  sideWall(sh, -244, -136, 72, 250, boards, out);
  sideWall(sh, 244, -136, 72, 250, boards, out);
  for (const x of [-244, 244]) sh.add(box('#6b4a32', 12, 254, 12, x, 127, 72));
  sh.add(box('#6b4a32', 500, 12, 12, 0, 250, 72), box('#6b4a32', 500, 10, 10, 0, 248, -70), box('#6b4a32', 500, 10, 10, 0, 248, 0));
  // the roof: two slopes over the cutaway, and a ridge
  for (const [z, a] of [[16, 0.55], [-82, -0.55]]) {
    const r = box('#6e4b34', 520, 4, 120, 0, 286, z); r.rotation.x = a; sh.add(r);
  }
  sh.add(box('#5a3c28', 524, 8, 8, 0, 319, -33));
  // the door, stood open on the garden; a frame round it
  sh.add(box('#6b4a32', 5, 196, 9, -236, 98, -131), box('#6b4a32', 5, 196, 9, -183, 98, -131), box('#6b4a32', 58, 6, 9, -209.5, 195, -131));
  const leaf = new THREE.Group();
  for (let k = 0; k < 4; k++) leaf.add(box(k % 2 ? '#7f9a6a' : '#86a370', 12.6, 188, 3, -6.5 - k * 13, 95, 0));
  leaf.add(box('#6d8a5a', 52, 10, 3.4, -26, 40, 1), box('#6d8a5a', 52, 10, 3.4, -26, 152, 1), ball('#c9a23a', 2, 2, 2, -46, 96, 4));
  leaf.position.set(-236, 0, -136); leaf.rotation.y = -1.25;
  sh.add(leaf);
  // the window: a frame, a sill, a cross of glazing bars
  sh.add(box('#e7dcc4', 118, 6, 14, 45, 129, -124), box('#e7dcc4', 118, 6, 8, 45, 215, -130), box('#e7dcc4', 6, 88, 8, -14, 172, -130), box('#e7dcc4', 6, 88, 8, 104, 172, -130));
  sh.add(box('#e7dcc4', 112, 3, 3, 45, 172, -131), box('#e7dcc4', 3, 82, 3, 45, 172, -131));
  sh.add(lathe([[0, 0], [5, 0], [6, 9], [6.4, 9.5]], '#c46a3e').translateX(10).translateY(132).translateZ(-122));
  sh.add(lump('#5d9442', 7, 8, 7, 10, 147, -122), lump('#77b256', 5, 6, 5, 14, 152, -120));
  for (const [x, c] of [[70, '#d9c88f'], [84, '#c97a4a'], [95, '#a9c27c']]) sh.add(part(GEO.post, c, 4, 11, 4, x, 137.5, -122), part(GEO.post, '#7a5a40', 4.3, 2, 4.3, x, 144, -122));
  // the vase shelf and the reel shelf over it, on brackets
  for (const y of [118, 178]) {
    sh.add(box('#8a5e3a', 122, 3.5, 28, -112, y - 1.75, -114));
    for (const x of [-166, -58]) { const b = box('#6b4a32', 3, 14, 3, x, y - 9, -122); b.rotation.x = 0.6; sh.add(b); }
  }
  // the flower shelves, right of the window
  for (const y of [108, 172]) {
    sh.add(box('#8a5e3a', 140, 3.5, 32, 176, y - 1.75, -112));
    for (const x of [112, 238]) { const b = box('#6b4a32', 3, 14, 3, x, y - 9, -122); b.rotation.x = 0.6; sh.add(b); }
  }
  // the table: a scrubbed top on four legs, a shelf under it, a green mat on it
  sh.add(box('#c49a6a', 250, 5, 80, 0, 85.5, -25));
  for (let k = 0; k < 6; k++) sh.add(box(k % 2 ? '#b98f60' : '#c8a070', 250, 0.4, 12.8, 0, 88.2, -58 + k * 13.3));
  for (const [x, z] of [[-115, -58], [115, -58], [-115, 8], [115, 8]]) sh.add(box('#8a5e3a', 7, 84, 7, x, 42, z));
  sh.add(box('#9a6e45', 236, 3, 70, 0, 22, -25));
  sh.add(box('#5f8c58', 78, 0.8, 50, 0, 88.6, -28), box('#7aa872', 74, 0.3, 46, 0, 89.1, -28));
  // the book of the language of flowers lies open to the left; petals; a pot of pencils
  sh.add(part(GEO.post, '#5b7a8a', 3, 9, 3, -96, 92.5, -48), rod('#e2b23a', 0.5, [-97, 92, -48], [-98, 103, -49]), rod('#c9374f', 0.5, [-95, 92, -48], [-93, 102, -47]));
  for (const [x, z, a] of [[48, 2, 0.4], [55, -6, 1.3], [-46, -50, 2.2], [62, 6, 2.9], [-52, 4, 0.9]]) { const p = bead('#c9374f', 1.8, 0.3, 1.2, x, 88.6, z); p.rotation.y = a; sh.add(p); }
  // sacks, a stool, tools on the wall, bunches drying from the beam
  sh.add(box('#8a5e3a', 40, 3, 34, -180, 52, -40));
  for (const [x, z] of [[-196, -54], [-164, -54], [-196, -26], [-164, -26]]) sh.add(box('#6b4a32', 3, 52, 3, x, 26, z));
  for (const [z, kind] of [[-80, 0], [-50, 1], [-20, 2]]) {
    const x = 238;
    if (kind === 0) sh.add(rod('#8a6038', 1, [x, 150, z], [x, 182, z]), box('#8a8f8f', 1, 12, 7, x, 144, z));
    if (kind === 1) sh.add(rod('#8a6038', 1, [x, 150, z], [x, 180, z]), ...[-2, 0, 2].map((d) => rod('#8a8f8f', 0.4, [x, 150, z + d], [x, 138, z + d])));
    if (kind === 2) sh.add(rod('#c9374f', 1, [x, 158, z - 3], [x, 170, z - 6]), rod('#c9374f', 1, [x, 158, z + 3], [x, 170, z + 6]), box('#8a8f8f', 1, 16, 2, x, 150, z - 2), box('#8a8f8f', 1, 16, 2, x, 150, z + 2));
  }
  for (const [x, c] of [[-60, '#a993dc'], [-20, '#f8dc7a'], [140, '#ec9cc0'], [180, '#a993dc']]) {
    sh.add(rod('#b8a070', 0.3, [x, 243, -70], [x, 230, -70]));
    for (let j = 0; j < 5; j++) sh.add(rod('#6f8a4a', 0.4, [x, 230, -70], [x - 4 + j * 2, 210, -70 + (j % 2) * 2]), bead(c, 1.4, 2.6, 1.4, x - 4 + j * 2, 208, -70 + (j % 2) * 2));
  }
  // the cat, asleep on a folded sack by the stool
  const cat = new THREE.Group();
  cat.add(box('#c8b088', 46, 6, 30, 0, 3, 0), ball('#d9893f', 17, 9, 12, 0, 13, 0), ball('#d9893f', 8, 7, 7.5, 15, 14, 6));
  cat.add(part(GEO.cone, '#c4762e', 2.6, 5, 2, 12, 21, 8), part(GEO.cone, '#c4762e', 2.6, 5, 2, 19, 20.5, 6));
  const tail = new THREE.Mesh(new THREE.TorusGeometry(13, 2.4, 6, 14, Math.PI * 0.9), mat('#c4762e'));
  tail.rotation.x = -Math.PI / 2; tail.position.set(-2, 8, 2); tail.castShadow = true; cat.add(tail);
  for (let j = 0; j < 4; j++) cat.add(box('#b96a2a', 1.4, 0.4, 10, -9 + j * 6, 21.8, 0));
  cat.position.set(-182, 53.5, -40); cat.rotation.y = 0.35; cat.scale.setScalar(0.8);
  sh.add(cat);
  // outside, against the shed: a water butt's stand, and the path round
  root.add(bake(sh));
  // a string of fairy lights along the beam: bright, so never baked
  const lights = new THREE.Group();
  const bulb = ['#ffd98a', '#ffb3a0', '#c8f0a0', '#a8d8ff', '#ffe9b0'];
  for (let k = 0; k <= 30; k++) {
    const x = -234 + k * 15.6, y = 238 - Math.sin((k % 10) / 10 * Math.PI) * 12;
    const b = new THREE.Mesh(GEO.bead, mat(bulb[k % 5], { emissive: bulb[k % 5], emissiveIntensity: 0.9 }));
    b.scale.setScalar(1.7); b.position.set(x, y, -124); lights.add(b);
  }
  root.add(lights);
  // the window glass
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(112, 82), mat('#d8eef0', { transparent: true, opacity: 0.18, depthWrite: false }));
  glass.position.set(45, 172, -132); root.add(glass);

  // ---- between the shed and the stall: the path, and a gate ----
  const mid = new THREE.Group();
  mid.add(box('#cdb88f', 1300, 0.6, 90, 860, 0.3, -100), box('#cdb88f', 260, 0.6, 70, 380, 0.3, -40));
  for (const [x, z] of [[290, 30], [330, -10], [470, 60], [300, -180]]) mid.add(lump('#4f8236', 30, 26, 28, x, 18, z), lump('#5d9442', 22, 20, 20, x + 20, 14, z + 10));
  for (const [x, c] of [[284, '#f2c53a'], [300, '#ec9cc0'], [470, '#a993dc'], [486, '#f7f2e6']]) for (let j = 0; j < 3; j++) mid.add(bead(c, 3, 2, 3, x + j * 6, 36 + (j % 2) * 4, 46));

  // ---- the stall ----
  // A counter between you and the lane; you stand behind it. Posts, a striped awning, bunting.
  const st = new THREE.Group();
  st.add(box('#b98a58', 370, 4, 46, 700, 97, 42), box('#9a6e45', 370, 2, 42, 700, 94, 42));
  for (let k = 0; k < 23; k++) st.add(box(k % 2 ? '#a77a52' : '#9c7049', 15.2, 92, 3, 523 + k * 16, 46, 20));
  st.add(box('#8a5e3a', 360, 3, 38, 700, 40, 42), box('#7a5232', 4, 92, 44, 518, 46, 42), box('#7a5232', 4, 92, 44, 882, 46, 42));
  // what is kept under the counter, your side: a roll of paper, a tin, string, baskets
  st.add(rod('#efe3c8', 4, [560, 46, 50], [610, 46, 50], GEO.post), part(GEO.post, '#5b7a8a', 6, 10, 6, 650, 46, 46), part(GEO.post, '#c9a23a', 3, 4, 3, 664, 43.5, 48));
  st.add(box('#b5844f', 40, 10, 26, 760, 46.5, 40));
  for (const [x, z] of [[516, 18], [884, 18], [516, 66], [884, 66]]) st.add(box('#7a5232', 8, 232, 8, x, 116, z));
  // the awning: stripes sloping out over the lane, a scalloped valance along its edge
  const awning = new THREE.Group();
  for (let k = 0; k < 13; k++) {
    const s = box(k % 2 ? '#fdf0d4' : '#c0563f', 29.5, 2, 96, 528 + k * 29.4, 222, 24);
    s.rotation.x = 0.28; awning.add(s);
    awning.add(part(GEO.scallop, k % 2 ? '#fdf0d4' : '#c0563f', 14.6, 9, 1.4, 528 + k * 29.4, 209, -20));
  }
  root.add(bake(awning, false));
  // bunting from post to post, your side
  const flags = ['#c9374f', '#f2c53a', '#6f95d8', '#ec9cc0', '#77b256', '#ec8a3c'];
  for (let k = 0; k < 16; k++) {
    const x = 530 + k * 22.5, y = 212 - Math.sin((k / 15) * Math.PI) * 12;
    const f = part(GEO.blade, flags[k % 6], 5.5, 11, 1.2, x, y - 6, 68); f.rotation.z = Math.PI; f.rotation.y = Math.PI / 4; st.add(f);
  }
  st.add(rod('#efe3c8', 0.3, [516, 214, 68], [700, 200, 68]), rod('#efe3c8', 0.3, [700, 200, 68], [884, 214, 68]));
  // the chalk price board on its little easel, counter left
  const bx = AT.board.x, bz = AT.board.z;
  st.add(box('#8a5a30', 64, 40, 3, bx, 120, bz - 1), box('#33392f', 58, 34, 3.4, bx, 120, bz - 0.8));
  st.add(rod('#6b4a32', 1.2, [bx - 22, 99, bz - 12], [bx - 22, 128, bz - 2]), rod('#6b4a32', 1.2, [bx + 22, 99, bz - 12], [bx + 22, 128, bz - 2]));
  // a lamp post up the lane, and a bench
  st.add(rod('#2f3a3a', 2.2, [600, 0, -175], [600, 210, -175], GEO.post), box('#2f3a3a', 14, 2, 14, 600, 212, -175));
  st.add(box('#8a5e3a', 90, 4, 22, 900, 40, -180), box('#8a5e3a', 90, 22, 4, 900, 62, -190));
  for (const x of [862, 938]) st.add(box('#4a3a2a', 4, 40, 18, x, 20, -180));
  root.add(bake(mid), bake(st));
  const lamp = new THREE.Mesh(GEO.bead, mat('#fff1c4', { emissive: '#ffd98a', emissiveIntensity: 0.6 }));
  lamp.scale.set(5, 7, 5); lamp.position.set(600, 204, -175); root.add(lamp);

  return { root, grass, hedgeMat, ground };
}

// ---------- the things the page puts in and takes out ----------
export function makeRainButt() {
  const g = new THREE.Group();
  g.add(lathe([[0, 0], [20, 0], [24, 30], [20, 62], [21, 63], [0, 63]], '#6b4a32'));
  for (const y of [10, 32, 54]) g.add(part(GEO.ring, '#3a3a3a', y === 32 ? 24.2 : 21.8, 10, y === 32 ? 24.2 : 21.8, 0, y, 0));
  g.add(box('#7a5232', 52, 12, 52, 0, -6, 0), part(GEO.disc, '#4a6b7a', 19.5, 1, 19.5, 0, 63.2, 0));
  g.position.y = 12;
  return bake(new THREE.Group().add(g));
}
export function makeColdFrame() {
  const g = new THREE.Group(), glass = mat('#dff3f0', { transparent: true, opacity: 0.22, depthWrite: false });
  for (const x of [-824, -700, -576]) g.add(box('#efe9da', 3, 40, 3, x, 132, -94), box('#efe9da', 3, 30, 3, x, 127, -60));
  g.add(box('#efe9da', 252, 3, 3, -700, 152, -94), box('#efe9da', 252, 3, 3, -700, 142, -60));
  const lid = new THREE.Mesh(new THREE.PlaneGeometry(250, 36), glass);
  lid.position.set(-700, 147, -77); lid.rotation.x = -Math.PI / 2 + 0.28; g.add(lid);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(250, 40), glass);
  back.position.set(-700, 132, -95); g.add(back);
  return g;
}
export function makeCoolShelf() {
  const g = new THREE.Group();
  for (const x of [-66, -22, 22, 66]) g.add(box('#8f9a9a', 38, 7, 34, x, 27, -36), box('#cfe8f0', 34, 1.5, 30, x, 30.5, -36), lump('#e8f6fa', 5, 3, 5, x - 6, 32, -34), lump('#e8f6fa', 4, 3, 4, x + 7, 32, -40));
  return bake(g);
}
export function makeLaneSign(tex) {
  const g = new THREE.Group();
  g.add(rod('#6b4a32', 3, [0, 0, 0], [0, 150, 0], GEO.post), box('#6b4a32', 96, 4, 4, 30, 148, 0));
  const board = new THREE.Mesh(new THREE.BoxGeometry(84, 40, 3), [mat('#7a5232'), mat('#7a5232'), mat('#7a5232'), mat('#7a5232'), new THREE.MeshLambertMaterial({ map: tex }), mat('#7a5232')]);
  board.position.set(32, 120, 0); board.castShadow = true;
  g.add(board);
  return g;
}
// a board hung on chains, word side to you
export function makeHangingSign(tex) {
  const g = new THREE.Group();
  g.add(rod('#3a3a3a', 0.4, [-20, 22, 0], [-14, 46, 0]), rod('#3a3a3a', 0.4, [20, 22, 0], [14, 46, 0]));
  const board = new THREE.Mesh(new THREE.BoxGeometry(56, 30, 3), [mat('#7a5232'), mat('#7a5232'), mat('#7a5232'), mat('#7a5232'), new THREE.MeshLambertMaterial({ map: tex }), mat('#7a5232')]);
  board.position.y = 8; board.castShadow = true;
  g.add(board);
  return g;
}
