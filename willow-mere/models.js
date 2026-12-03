/* Willow Mere: the models. Everything in the scene is built here from three.js primitives,
   in the colours the 2D painters used: the rowing boat and her oars, the birds, the litter,
   the rafts and the animals on them, the cottage, the homes, the jetty and the crate, and
   the parts the trees, bushes, reeds and rocks are instanced from. No image files.

   One world px is one unit. The sim's (x, y) is three's (x, z), water at y = 0, up is +y.
   A model faces +x, and its local z is the sim's local y, so a point (lx, ly) from the old
   top-down drawings sits at (lx, height, ly). Nothing in here knows the rules. */

import * as THREE from 'three';
import { PULL, STROKE } from './sim.js';

// ---------- materials and shapes, shared ----------
const mats = new Map();
export function mat(color, o = {}) {
  // shadow, receive and bevel are for the mesh and the shape, not the material
  const { shadow, receive, bevel, ...look } = o;
  const key = color + JSON.stringify(look);
  if (!mats.has(key)) {
    const { basic, ...rest } = look;
    mats.set(key, basic ? new THREE.MeshBasicMaterial({ color, ...rest }) : new THREE.MeshLambertMaterial({ color, ...rest }));
  }
  return mats.get(key);
}
export const GEO = {
  ball: new THREE.SphereGeometry(1, 14, 10),
  lump: new THREE.DodecahedronGeometry(1, 0),
  bead: new THREE.IcosahedronGeometry(1, 0),
  box: new THREE.BoxGeometry(1, 1, 1),
  post: new THREE.CylinderGeometry(1, 1, 1, 10),
  stick: new THREE.CylinderGeometry(1, 1, 1, 6),
  cone: new THREE.ConeGeometry(1, 1, 7),
  blade: new THREE.ConeGeometry(1, 1, 4),
};
// a trunk that narrows a little, its base at y = 0
GEO.trunk = new THREE.CylinderGeometry(0.62, 1, 1, 7).translate(0, 0.5, 0);
// a reed blade, its base at y = 0
GEO.reed = new THREE.ConeGeometry(1, 1, 4).translate(0, 0.5, 0);
// a lily pad with its notch, lying flat
GEO.pad = new THREE.CircleGeometry(1, 18, 0.35, Math.PI * 2 - 0.4).rotateX(-Math.PI / 2);

function part(geo, color, sx, sy, sz, x = 0, y = 0, z = 0, o = {}) {
  const m = new THREE.Mesh(geo, typeof color === 'string' ? mat(color, o) : color);
  m.scale.set(sx, sy, sz); m.position.set(x, y, z);
  m.castShadow = o.shadow !== false;
  return m;
}
const ball = (c, sx, sy, sz, x, y, z, o) => part(GEO.ball, c, sx, sy, sz, x, y, z, o);
const box = (c, sx, sy, sz, x, y, z, o) => part(GEO.box, c, sx, sy, sz, x, y, z, o);
// a cylinder from a to b (both [x, y, z]) of radius r
function rod(c, r, a, b, geo = GEO.stick, o = {}) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), l = A.distanceTo(B);
  const m = part(geo, c, r, l, r, (A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2, o);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  return m;
}
export function placeRod(m, a, b, r) {
  const l = a.distanceTo(b);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.scale.set(r, l, r);
  m.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize());
}
const UP = new THREE.Vector3(0, 1, 0);
// a flat 2D shape (in the old drawing's x, y) made solid: `h` tall, its base at y0
function slab(shape, h, y0, color, o = {}) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: !!o.bevel, bevelSize: o.bevel || 0, bevelThickness: o.bevel || 0, bevelSegments: 2, curveSegments: 14 });
  g.rotateX(Math.PI / 2).translate(0, y0 + h, 0);
  const m = new THREE.Mesh(g, typeof color === 'string' ? mat(color, o) : color);
  m.castShadow = true; m.receiveShadow = !!o.receive;
  return m;
}

// ---------- baking ----------
// A model is built from many small meshes; drawn like that, a lake full of birds costs
// hundreds of draw calls. This merges a group's own opaque meshes (not those in its
// subgroups, nor any marked userData.live, which the page moves or lights) into one mesh
// coloured per vertex. `shadow` false makes small floating things cast none.
const baked = new THREE.MeshLambertMaterial({ vertexColors: true });
export function bake(g, shadow = true) {
  const parts = g.children.filter((m) => m.isMesh && !m.userData.live && !(Array.isArray(m.material) ? m.material : [m.material]).some((x) => x.transparent || x.emissive?.getHex()));
  if (parts.length < 2) return g;
  const geos = [];
  let n = 0;
  for (const m of parts) {
    m.updateMatrix();
    const geo = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrix);
    const cols = new Float32Array(geo.attributes.position.count * 3), list = Array.isArray(m.material) ? m.material : [m.material];
    const paint = (from, count, c) => { for (let k = from; k < from + count; k++) cols.set([c.r, c.g, c.b], k * 3); };
    if (Array.isArray(m.material) && geo.groups.length) for (const gr of geo.groups) paint(gr.start, Math.min(gr.count, geo.attributes.position.count - gr.start), list[gr.materialIndex].color);
    else paint(0, geo.attributes.position.count, list[0].color);
    geos.push([geo, cols]); n += geo.attributes.position.count;
    g.remove(m);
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
  mesh.castShadow = shadow; mesh.receiveShadow = shadow;
  g.add(mesh);
  return g;
}

// ---------- the boat ----------
function hullShape(k = 1, kx = 1) {
  const s = new THREE.Shape(), X = (v) => v * kx, Y = (v) => v * k;
  s.moveTo(X(34), 0);
  s.bezierCurveTo(X(26), Y(-13), X(6), Y(-16), X(-18), Y(-15));
  s.quadraticCurveTo(X(-30), Y(-14), X(-30), 0);
  s.quadraticCurveTo(X(-30), Y(14), X(-18), Y(15));
  s.bezierCurveTo(X(6), Y(16), X(26), Y(13), X(34), 0);
  return s;
}
// The boat sits low: her waterline is 3 up her side. Returns the group and the parts the
// page moves every frame (the oars, the rower's arms and lean, the cargo, the lamp).
export function makeBoat() {
  const g = new THREE.Group();
  const outer = hullShape(), inner = hullShape(0.8, 0.86);
  const ring = new THREE.Shape(outer.getPoints(40));
  ring.holes.push(new THREE.Path(inner.getPoints(40).reverse()));
  // the hull: a keel underneath, then the sides, then the floor boards inside
  g.add(slab(hullShape(0.7, 0.9), 4, -4, '#5e3b22'));
  g.add(slab(ring, 10, -2, '#7b4f2e', { bevel: 1 }));
  g.add(slab(inner, 1.5, 0.5, '#5e3b22'));
  // a pale strake under the gunwale, and the gunwale cap
  const strake = new THREE.Shape(hullShape(1.02, 1.01).getPoints(40)); strake.holes.push(new THREE.Path(hullShape(0.96, 0.98).getPoints(40).reverse()));
  g.add(slab(strake, 1.2, 4.5, '#c48a55'));
  // seats
  for (const [x, w, d] of [[-20, 8, 20], [17, 6, 22], [-0.5, 7, 24]]) g.add(box('#b5844f', w, 1.6, d, x, 5.5, 0));
  // the lantern on its post at the bow
  g.add(rod('#3b2a1c', 0.8, [28, 6, 0], [28, 15, 0]));
  const lamp = ball('#d8cfa8', 3, 3.4, 3, 28, 17, 0, { shadow: false }); lamp.userData.live = true;
  g.add(lamp, ball('#2a1d12', 3.3, 0.8, 3.3, 28, 20.6, 0));
  // the rower: sat on the middle seat facing the stern, as rowers do
  const rower = new THREE.Group(); rower.position.set(-1, 6, 0); g.add(rower);
  rower.add(part(GEO.post, '#5b4a3a', 6, 11, 7.5, 0, 6, 0));
  rower.add(ball('#f0c9a2', 4.2, 4.6, 4.2, 0, 15, 0));
  rower.add(part(GEO.post, '#5a3a22', 10, 1, 10, 0, 18, 0));
  rower.add(part(GEO.post, '#84593a', 5.6, 4.5, 5.6, 0, 20.5, 0));
  rower.add(part(GEO.post, '#3d6b5a', 5.8, 1.3, 5.8, 0, 19, 0));
  rower.add(ball('#d9584a', 1.6, 1, 1.2, -3, 18.6, 4.8));
  const arms = {}, hands = {};
  for (const side of ['L', 'R']) {
    arms[side] = part(GEO.stick, '#4b3c30', 1.5, 1, 1.5); arms[side].userData.live = true; g.add(arms[side]);
    hands[side] = ball('#f0c9a2', 1.8, 1.8, 1.8, 0, 0, 0); hands[side].userData.live = true; g.add(hands[side]);
  }
  // oars: each turns on its rowlock; `sweep` turns it, `tilt` lifts the blade, `feather` turns the blade flat
  const oars = {};
  for (const side of ['L', 'R']) {
    const s = side === 'L' ? -1 : 1;
    const sweep = new THREE.Group(); sweep.position.set(2, 8, s * 13); g.add(sweep);
    const tilt = new THREE.Group(); sweep.add(tilt);
    tilt.add(rod('#c49a68', 1.1, [0, 0, -14 * s], [0, 0, 50 * s]));
    tilt.add(rod('#6b4a2c', 1.3, [0, 0, -14 * s], [0, 0, -9 * s]));
    const feather = new THREE.Group(); feather.position.set(0, 0, 44 * s); tilt.add(feather);
    feather.add(box('#a87648', 1, 6.5, 14));
    g.add(ball('#4a4a4a', 1.8, 1.2, 1.8, 2, 8, s * 13));
    oars[side] = { sweep, tilt, feather, s };
  }
  const cargo = new THREE.Group(); g.add(cargo);
  bake(rower); bake(g);
  for (const side of ['L', 'R']) bake(oars[side].tilt);
  // she moves, so she casts no shadow into the map; the page lays a soft one under her
  g.traverse((m) => { if (m.isMesh) m.castShadow = false; });
  return { group: g, oars, rower, arms, hands, lamp, cargo, cargoKey: '' };
}

// How an oar sits through a stroke: `phi` its sweep (positive toward the bow), `lift` how far
// the blade is out of the water on the recovery.
export function oarAngle(ph, prev) {
  if (ph < 0) return { phi: prev + (0.08 - prev) * 0.08, lift: 0 };
  if (ph < PULL) { const k = ph / PULL, e = 0.5 - Math.cos(Math.PI * k) / 2; return { phi: 0.68 - e * 1.25, lift: 0 }; }
  const k = (ph - PULL) / (STROKE - PULL), e = 0.5 - Math.cos(Math.PI * k) / 2;
  return { phi: -0.57 + e * 1.25, lift: Math.sin(Math.PI * k) };
}
// where the blade of an oar is, in the world
export function oarTip(b, side, phi) {
  const s = side === 'L' ? -1 : 1, hx = Math.cos(b.a), hy = Math.sin(b.a);
  const lx = 2 + Math.sin(phi) * 50, ly = s * (13 + Math.cos(phi) * 50);
  return { x: b.x + hx * lx - hy * ly, y: b.y + hy * lx + hx * ly };
}
const shoulder = new THREE.Vector3(), handAt = new THREE.Vector3();
export function poseBoat(B, o) {
  const lean = Math.sin(((o.L.phi + o.R.phi) / 2) * 1.2) * 2.5;
  B.rower.position.x = -1 - lean;
  B.rower.rotation.z = -lean * 0.05;
  for (const side of ['L', 'R']) {
    const O = B.oars[side], { phi, lift } = o[side], s = O.s;
    // the oar's shaft runs along local ±z; turning by phi about y sweeps it toward the bow
    O.sweep.rotation.y = s * phi;
    O.tilt.rotation.x = s * (0.2 - lift * 0.28);
    O.feather.rotation.z = lift * 1.4;
    // the hand on the handle, 12 back along the oar inboard of the rowlock
    handAt.set(2 - Math.sin(phi) * 12, 9 + lift * 1.5, s * 13 - s * Math.cos(phi) * 12);
    shoulder.set(B.rower.position.x, 20, s * 5.5);
    placeRod(B.arms[side], shoulder, handAt, 1.5);
    B.hands[side].position.copy(handAt);
  }
}
// what is in the boat: litter in the stern, friends on the bow seat
export function setCargo(B, litter, friends) {
  const key = litter.join() + '|' + friends.join();
  if (key === B.cargoKey) return;
  B.cargoKey = key;
  B.cargo.clear();
  litter.forEach((kind, i) => {
    const m = makeLitter(kind, i); m.scale.setScalar(0.55);
    m.position.set(-20 + (i % 3) * 4.5 - Math.floor(i / 3) * 1.5, 3 + Math.floor(i / 3) * 1.6, -7 + ((i * 5) % 14));
    m.rotation.y = i * 1.3;
    B.cargo.add(m);
  });
  friends.forEach((kind, i) => {
    const m = makeFriend(kind); m.scale.setScalar(0.75);
    m.position.set(18 + i * 3, 6.5, -5 + i * 9); m.rotation.y = Math.PI;
    m.userData.kind = kind;
    B.cargo.add(m);
  });
}

// ---------- birds ----------
// Each faces +x; its waterline is y = 0. Returns a group; `tangled` adds the fishing line,
// the float and wings that flap now and then (group.userData.wings).
export function makeBird(kind, opt = {}) {
  const g = new THREE.Group(), eyes = (x, y, z, r = 0.7) => { g.add(ball('#222', r, r, r, x, y, z, { shadow: false }), ball('#222', r, r, r, x, y, -z, { shadow: false })); };
  const beak = (c, x, y, l, r) => { const m = part(GEO.cone, c, r, l, r * 0.7, x, y, 0); m.rotation.z = -Math.PI / 2; g.add(m); };
  if (kind === 'duckling') {
    g.add(ball('#f3d35b', 6.5, 4.6, 5, 0, 2, 0), ball('#8a6a33', 4, 2.6, 3, -1.5, 4.6, 0));
    g.add(ball('#f6dc6a', 3.6, 3.6, 3.6, 5.5, 7, 0), ball('#7d5f30', 2.2, 1, 1.1, 5, 10.2, 0, { shadow: false }));
    beak('#e08a2e', 9.6, 6.6, 3, 1.4); eyes(6.6, 8, 2.3);
  } else if (kind === 'cygnet') {
    g.add(ball('#9d988f', 8, 5, 6, 0, 2, 0), ball('#b8b3aa', 5.5, 3, 4, -0.5, 4.8, 0));
    g.add(ball('#a7a39b', 3.8, 3.8, 3.8, 7, 7.5, 0));
    beak('#4c4a48', 11.2, 7, 3, 1.4); eyes(8, 8.8, 2.3);
  } else if (kind === 'duck') {
    g.add(ball('#9a7652', 14, 7, 8.5, 0, 3, 0), ball('#86643f', 9, 4, 6.5, -3, 6.5, 0));
    const tail = part(GEO.cone, '#6e5236', 3, 8, 2, -15, 6, 0); tail.rotation.z = Math.PI / 2 + 0.5; g.add(tail);
    g.add(box('#3f62a8', 6, 1.4, 0.6, -3, 6, 8.2), box('#3f62a8', 6, 1.4, 0.6, -3, 6, -8.2));
    g.add(rod('#8a6a49', 3.2, [10, 6, 0], [13, 11, 0]), ball('#8a6a49', 5.5, 5, 5, 13, 14, 0));
    g.add(box('#5c4430', 7, 0.8, 5.2, 12, 14.5, 0, { shadow: false }));
    beak('#d98b3a', 19.5, 13, 5, 2.2); eyes(15, 15.5, 3.7, 0.9);
  } else if (kind === 'swan') {
    g.add(ball('#f7f5ee', 21, 9, 12, -2, 3, 0), ball('#e4e1d8', 10, 4, 5, -8, 8, 5), ball('#e4e1d8', 10, 4, 5, -8, 8, -5));
    const curve = new THREE.CatmullRomCurve3([[13, 5, 0], [19, 13, 0], [16, 22, 0], [19, 29, 0], [22, 31, 0]].map((p) => new THREE.Vector3(...p)));
    const neck = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 2.4, 7), mat('#f7f5ee')); neck.castShadow = true; g.add(neck);
    g.add(ball('#f7f5ee', 4.2, 3.8, 3.6, 23, 31, 0));
    beak('#e8742e', 28.5, 30, 5, 1.8); g.add(ball('#222', 1.4, 1.4, 1.4, 25.5, 30.8, 0));
    eyes(24.5, 32, 2.6, 0.8);
  } else if (kind === 'coot') {
    g.add(ball('#2b2b2e', 11, 6, 7.5, 0, 2.5, 0), ball('#3c3c42', 7, 3, 4.5, -2, 5.5, 0));
    g.add(ball('#2b2b2e', 5, 5, 4.6, 10, 9, 0), ball('#f2efe6', 1.8, 2.6, 1.4, 13.6, 10.5, 0));
    beak('#f2efe6', 16.2, 8.5, 4, 1.8); eyes(11.5, 10.5, 2.8, 0.8);
  } else if (kind === 'goose') {
    g.add(ball('#9d8f7d', 16, 7.5, 9.5, 0, 3, 0), ball('#8a7c6a', 10, 4, 7, -2, 7, 0));
    const tail = part(GEO.cone, '#efe9dc', 3, 7, 2.4, -16, 6, 0); tail.rotation.z = Math.PI / 2 + 0.4; g.add(tail);
    g.add(rod('#8a7c6a', 2.4, [12, 6, 0], [19, 17, 0]), ball('#8a7c6a', 4, 3.8, 3.6, 20, 18, 0));
    beak('#e88a3a', 25.5, 17.4, 4.5, 1.7); eyes(21, 19.2, 2.6, 0.8);
  }
  if (opt.tangled) {
    const ex = new THREE.Group(); g.add(ex); g.userData.extra = ex;
    const line = mat('#f0f0e8', { transparent: true, opacity: 0.85 });
    for (const [rx, rz] of [[0.4, 0.3], [-0.6, -0.4]]) {
      const t = new THREE.Mesh(new THREE.TorusGeometry(12, 0.45, 5, 32), line);
      t.rotation.set(Math.PI / 2 + rx, rz, 0); t.position.y = 4; ex.add(t);
    }
    ex.add(rod(line, 0.4, [-8, 3, 4], [-24, 0.5, 12]));
    ex.add(ball('#e04a3a', 2.4, 2.4, 2.4, -25, 0.8, 12), ball('#ffffff', 2.4, 1.2, 2.4, -25, 2.6, 12));
    const wings = [];
    for (const s of [-1, 1]) {
      const shape = new THREE.Shape(); shape.moveTo(-2, 0); shape.lineTo(4, 0); shape.lineTo(-6, 11);
      const w = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat(kind === 'coot' ? '#3c3c42' : '#8a7c6a', { side: THREE.DoubleSide }));
      const pivot = new THREE.Group(); pivot.position.set(0, 6, s * 6); pivot.add(w);
      w.rotation.x = s * -Math.PI / 2; pivot.visible = false; ex.add(pivot); wings.push({ pivot, s });
    }
    g.userData.wings = wings;
  }
  return bake(g, false);
}

// ---------- litter ----------
export function makeLitter(kind, id = 0) {
  const g = new THREE.Group(), alt = id % 2;
  const along = (m) => { m.rotation.z = Math.PI / 2; return m; };
  switch (kind) {
    case 'bottle': {
      const green = alt === 0;
      const glass = mat(green ? '#50965f' : '#cde8ee', { transparent: true, opacity: green ? 0.9 : 0.8 });
      g.add(along(part(GEO.post, glass, 3.4, 10, 3.4, -2, 2, 0)), along(part(GEO.post, glass, 1.8, 4, 1.8, 5, 2, 0)));
      g.add(along(part(GEO.post, green ? '#d0d0c4' : '#3c6fd1', 2, 2.2, 2, 7.6, 2, 0)));
      if (!green) g.add(along(part(GEO.post, '#e25a4a', 3.5, 4, 3.5, -2, 2, 0)));
      break;
    }
    case 'can':
      g.add(along(part(GEO.post, alt ? '#d23c3c' : '#3b7dd8', 3.4, 12, 3.4, 0, 2, 0)), along(part(GEO.post, '#f3f0e8', 3.5, 3, 3.5, 0, 2, 0)));
      g.add(along(part(GEO.post, '#cfd3d6', 3.2, 0.6, 3.2, 6.1, 2, 0)), along(part(GEO.post, '#cfd3d6', 3.2, 0.6, 3.2, -6.1, 2, 0)));
      break;
    case 'crisps':
      g.add(box(alt ? '#f2c230' : '#3f8fd8', 12, 1.8, 10, 0, 0.8, 0), box('#d6402f', 12.2, 1.9, 2.4, 0, 0.8, 0), box('#d8d8d0', 1.5, 0.6, 10, -6.7, 0.6, 0), box('#d8d8d0', 1.5, 0.6, 10, 6.7, 0.6, 0));
      break;
    case 'bag':
      g.add(ball(mat('#f4f4ec', { transparent: true, opacity: 0.9 }), 9, 3, 6.5, 0, 1, 0), ball(mat('#f4f4ec', { transparent: true, opacity: 0.9 }), 4, 3.5, 3, -6, 2, 0));
      g.add(part(new THREE.TorusGeometry(3, 0.6, 5, 12, Math.PI), '#ecece4', 1, 1, 1, -9, 2, 0));
      break;
    case 'boot':
      g.add(box('#2f5d3a', 11, 6.5, 7, -2.5, 2, 0), box('#2f5d3a', 6, 4.5, 7, 5.5, 1, 0), ball('#2f5d3a', 3, 2.25, 3.5, 8.5, 1, 0), box('#1e3a25', 17, 1.2, 7.4, 0, -0.6, 0));
      break;
    case 'ball': {
      g.add(ball('#f6f4ee', 6.5, 6.5, 6.5, 0, 2, 0));
      for (const [x, y, z] of [[0, 1, 0], [0.6, 0.5, 0.6], [-0.6, 0.5, 0.6], [0.6, 0.5, -0.6], [-0.6, 0.5, -0.6], [1, -0.1, 0], [-1, -0.1, 0]]) {
        const v = new THREE.Vector3(x, y, z).normalize().multiplyScalar(6.1);
        const p = ball('#2a2a2a', 1.8, 0.9, 1.8, v.x, v.y + 2, v.z, { shadow: false });
        p.quaternion.setFromUnitVectors(UP, v.clone().normalize()); g.add(p);
      }
      break;
    }
    case 'tyre': {
      const t = part(new THREE.TorusGeometry(9, 3.2, 8, 22), '#2a2a2a', 1, 1, 1, 0, 1, 0); t.rotation.x = Math.PI / 2; g.add(t);
      break;
    }
  }
  return bake(g, false);
}

// ---------- rafts and the animals on them ----------
export const RAFT_TOP = { log: 6, crate: 9, branch: 3 };
export function makeRaft(kind) {
  const g = new THREE.Group();
  if (kind === 'log') {
    const log = part(new THREE.CylinderGeometry(7, 7, 48, 12), [mat('#7a5534'), mat('#c49a6c'), mat('#c49a6c')], 1, 1, 1, 0, 0, 0); log.rotation.z = Math.PI / 2; g.add(log);
    g.add(ball('#6aa04a', 4, 1.6, 2.4, -10, 6.4, -2));
  } else if (kind === 'crate') {
    g.add(box('#b48a56', 28, 14, 28, 0, 2, 0), box('#9a7244', 28.6, 1.6, 28.6, 0, 6, 0), box('#c8402e', 12, 0.6, 6, 0, 9.3, 0), box('#f3e7c9', 8, 0.7, 2, 0, 9.4, 0));
  } else {
    const c = new THREE.CatmullRomCurve3([[-26, 1, 2], [0, 2, -3], [26, 1, 1]].map((p) => new THREE.Vector3(...p)));
    const b = new THREE.Mesh(new THREE.TubeGeometry(c, 10, 2.6, 6), mat('#6b4a30')); b.castShadow = true; g.add(b);
    g.add(rod('#6b4a30', 1.2, [-8, 2, 0], [-16, 3, -10]), rod('#6b4a30', 1.2, [8, 2, -1], [16, 3, 9]), rod('#6b4a30', 1.2, [14, 2, 0], [22, 4, -8]));
    for (const [x, z] of [[-17, -11], [17, 10], [23, -9], [-22, 6]]) g.add(ball('#7aa64e', 4, 1.4, 2.4, x, 3.5, z));
  }
  return bake(g, false);
}
export function makeFriend(kind) {
  const g = new THREE.Group();
  if (kind === 'hedgehog') {
    g.add(ball('#4a3524', 10, 7, 8, -1, 1, 0), ball('#7a5a3c', 6, 4, 6, 1, 0.5, 0));
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 * 3.1, u = 0.25 + (i % 7) / 9, v = new THREE.Vector3(-Math.cos(u * 1.4) * 0.9 - 0.15, Math.sin(u * 1.4) * 0.8 + 0.2, Math.sin(a) * 0.9).normalize();
      const sp = part(GEO.blade, '#3a2818', 1, 5, 1, -1 + v.x * 8.5, 1 + v.y * 6.5, v.z * 7.5); sp.quaternion.setFromUnitVectors(UP, v); g.add(sp);
    }
    const snout = part(GEO.cone, '#d9c09a', 4, 8, 4, 9, 1.5, 0); snout.rotation.z = -Math.PI / 2; g.add(snout);
    g.add(ball('#222', 1.3, 1.3, 1.3, 13, 1.5, 0), ball('#222', 0.8, 0.8, 0.8, 8.5, 4, 2.2), ball('#222', 0.8, 0.8, 0.8, 8.5, 4, -2.2));
  } else if (kind === 'mouse') {
    g.add(ball('#a07a55', 7, 4.5, 4.5, 0, 3, 0), ball('#a07a55', 3.2, 3.2, 3, 6, 5, 0));
    g.add(ball('#f0b8b8', 0.6, 2, 2, 5, 8, 3), ball('#f0b8b8', 0.6, 2, 2, 5, 8, -3), ball('#222', 0.8, 0.8, 0.8, 9.2, 5, 0));
    g.add(rod('#d9a3a0', 0.5, [-6, 2, 0], [-14, 1, 4]));
  } else {
    g.add(ball('#e0a35a', 9, 5.5, 6, 0, 4, 0), ball('#e8ad62', 5, 4.6, 4.6, 8, 9, 0));
    for (const s of [-1, 1]) { const e = part(GEO.cone, '#d58f45', 1.8, 4, 1.4, 7.5, 13.5, s * 2.8); e.rotation.x = s * 0.25; g.add(e); }
    g.add(ball('#3a5a2a', 0.8, 0.8, 0.8, 12.4, 10, 1.8), ball('#3a5a2a', 0.8, 0.8, 0.8, 12.4, 10, -1.8), ball('#e88a8a', 0.8, 0.8, 0.8, 13, 8.6, 0));
    g.add(rod('#d58f45', 1.3, [-8, 4, 0], [-12, 13, 3]));
    for (const x of [-4, -1, 2, 5]) g.add(box('#b8743a', 1.2, 0.4, 11.5, x, 9.2, 0, { shadow: false }));
  }
  return bake(g, false);
}

// ---------- the shore: the cottage, the homes, the nests, the jetty and the crate ----------
export function makeCottage() {
  // faces +z (south). Its front wall is at z = 0, so put it where the door should be.
  const g = new THREE.Group();
  g.add(box('#9b8a72', 96, 4, 64, 0, 2, -30));
  const walls = box('#efe3c6', 92, 32, 60, 0, 18, -30); walls.receiveShadow = true; g.add(walls);
  // the roof: a long prism along x
  const tri = new THREE.Shape(); tri.moveTo(-36, 0); tri.lineTo(36, 0); tri.lineTo(0, 32); tri.closePath();
  const rg = new THREE.ExtrudeGeometry(tri, { depth: 106, bevelEnabled: false }); rg.rotateY(Math.PI / 2).translate(-53, 34, -30);
  const roof = new THREE.Mesh(rg, [mat('#8f4a37'), mat('#b4624a')]); roof.castShadow = true; roof.receiveShadow = true; g.add(roof);
  g.add(box('#6f3828', 108, 2, 2, 0, 34, 6), box('#6f3828', 108, 2, 2, 0, 34, -66));
  g.add(box('#8a7b6c', 13, 26, 13, 26, 58, -42), box('#6c5f53', 15, 3, 15, 26, 71, -42));
  // the door and its knob
  g.add(box('#5a7552', 14, 22, 1.4, -4, 13, 0.4), part(GEO.post, '#5a7552', 7, 1.4, 7, -4, 24, 0.4), ball('#e8c35a', 1.2, 1.2, 1.2, 0.5, 13, 1.6));
  g.children.at(-2).rotation.x = Math.PI / 2;
  // windows that light at night: g.userData.glass
  const glass = [];
  for (const wx of [-28, 28]) {
    g.add(box('#f7f3ea', 20, 16, 1, wx, 20, 0.3));
    const pane = box(new THREE.MeshLambertMaterial({ color: '#5d7684', emissive: '#ffc070', emissiveIntensity: 0 }), 15, 11, 1, wx, 20, 0.6); pane.userData.live = true; g.add(pane); glass.push(pane);
    g.add(box('#f7f3ea', 2, 11, 1.2, wx, 20, 0.9), box('#f7f3ea', 15, 2, 1.2, wx, 20, 0.9));
    g.add(box('#7a5534', 22, 3, 5, wx, 11, 2.5));
    for (let k = 0; k < 5; k++) g.add(ball(['#f4f1e6', '#f3e6a0', '#c9a9e0', '#f2b5c4', '#9fb8ec', '#f6d36b'][(k + (wx > 0 ? 2 : 0)) % 6], 2.2, 2.2, 2.2, wx - 8 + k * 4, 14, 3));
  }
  g.userData.glass = glass;
  g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  return bake(g);
}
export function makeBramble() {
  const g = new THREE.Group();
  let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 14; i++) g.add(ball(['#2f5a33', '#3f6d3a', '#527f43'][i % 3], 7 + r() * 5, 6 + r() * 4, 7 + r() * 5, (r() - 0.5) * 36, 6 + r() * 8, (r() - 0.5) * 22 - 6));
  for (let i = 0; i < 12; i++) g.add(ball(r() < 0.5 ? '#3a1f3f' : '#b93a48', 1.8, 1.8, 1.8, (r() - 0.5) * 34, 9 + r() * 10, (r() - 0.2) * 16, { shadow: false }));
  g.add(ball('#2a1d14', 7, 5, 2, 0, 3, 7, { shadow: false }));
  g.add(rod('#c9a36a', 1, [14, 0, 6], [14, 10, 6]), box('#e6d3a8', 12, 5, 1, 14, 10, 6));
  return bake(g, true);
}
export function makeStump() {
  const g = new THREE.Group();
  g.add(part(new THREE.CylinderGeometry(15, 17, 22, 14), [mat('#6d4a30'), mat('#c49a6c'), mat('#6d4a30')], 1, 1, 1, 0, 11, 0));
  for (const r of [11, 7, 3]) { const ring = part(new THREE.TorusGeometry(r, 0.4, 4, 24), '#9b7148', 1, 1, 1, 0, 22.1, 0, { shadow: false }); ring.rotation.x = Math.PI / 2; g.add(ring); }
  g.add(box('#4f7a4a', 12, 7, 2, 0, 3.5, 15.6), part(GEO.post, '#4f7a4a', 6, 2, 6, 0, 7, 15.6), ball('#e8c35a', 1, 1, 1, 3.5, 4, 17));
  g.children.at(-2).rotation.x = Math.PI / 2;
  g.add(ball('#7fae5a', 5, 1.5, 2.5, -10, 22.5, -4));
  return bake(g, true);
}
export function makeNest() {
  const g = new THREE.Group();
  const t = part(new THREE.TorusGeometry(10, 4, 6, 18), '#8a6a44', 1, 1, 0.8, 0, 2, 0); t.rotation.x = Math.PI / 2; g.add(t);
  g.add(ball('#5a4430', 9, 2, 9, 0, 1, 0), ball('#f2ead8', 3, 2, 2, 3, 3, -1));
  return bake(g, true);
}
export function makeJetty(J) {
  const g = new THREE.Group();
  const L = Math.hypot(J.end.x - J.base.x, J.end.y - J.base.y) + 8;
  g.position.set(J.base.x, 0, J.base.y);
  g.rotation.y = -Math.atan2(J.end.y - J.base.y, J.end.x - J.base.x);
  const cols = ['#9d7550', '#86603f', '#957049'];
  for (let s = 0, i = 0; s < L; s += 6, i++) { const p = box(cols[i % 3], 5.4, 2, 22, s + 2.7, 5, 0); p.receiveShadow = true; g.add(p); }
  g.add(box('#6e4c30', L, 2.5, 2, L / 2, 3, -10), box('#6e4c30', L, 2.5, 2, L / 2, 3, 10));
  for (let s = 24; s < L + 6; s += 30) for (const z of [-12, 12]) g.add(part(GEO.post, '#4d3524', 3.2, 24, 3.2, Math.min(s, L - 3), -6, z));
  return bake(g, true);
}
export function makeCrate() {
  const g = new THREE.Group();
  g.add(box('#5e8a4e', 22, 16, 16, 0, 8, 0), box('#4a7040', 22.4, 1.4, 16.4, 0, 6, 0), box('#4a7040', 22.4, 1.4, 16.4, 0, 11, 0), box('#76a362', 22.6, 1.6, 16.6, 0, 16, 0));
  const tri = new THREE.Shape(); tri.moveTo(0, 4); tri.lineTo(4, -3); tri.lineTo(-4, -3); tri.closePath();
  tri.holes.push(new THREE.Path([new THREE.Vector2(0, 2), new THREE.Vector2(-2.4, -2), new THREE.Vector2(2.4, -2)]));
  const sym = new THREE.Mesh(new THREE.ShapeGeometry(tri), mat('#f4f0e0')); sym.position.set(0, 9, 8.3); g.add(sym);
  // what is in it: shown one more as it fills
  const fill = [];
  const cols = ['#5d9b6a', '#d23c3c', '#f2c230', '#f4f4ee', '#3b7dd8', '#2f5d3a', '#cfe6ec'];
  for (let i = 0; i < 7; i++) { const m = box(cols[i], 4, 6, 4, -8 + (i * 5) % 16, 17 + (i % 2) * 1.5, -4 + (i % 3) * 4); m.rotation.y = i; m.visible = false; m.userData.live = true; g.add(m); fill.push(m); }
  g.userData.fill = fill;
  return bake(g);
}
export function makeMarker() {
  const g = new THREE.Group();
  const c = part(new THREE.ConeGeometry(8, 13, 3), '#ffe7a8', 1, 1, 1, 0, 0, 0, { emissive: '#6a5020', shadow: false }); c.rotation.x = Math.PI; g.add(c);
  return g;
}
export function makeFrog() {
  const g = new THREE.Group();
  g.add(ball('#4f8f3a', 5, 2.6, 4, 0, 1.5, 0), ball('#7cbf5a', 3.4, 1.8, 2.4, 0.5, 3, 0));
  for (const s of [-1, 1]) g.add(ball('#f1f0d0', 1.4, 1.4, 1.4, 3.4, 3.8, s * 2.2), ball('#1a1a1a', 0.7, 0.7, 0.7, 4.4, 4, s * 2.2), ball('#4f8f3a', 3, 1, 1.2, -3, 0.8, s * 4));
  return bake(g, false);
}
export function makeDragonfly(col) {
  const g = new THREE.Group();
  g.add(box(col, 8, 1.2, 1.2, 0, 0, 0, { shadow: false }));
  const wing = mat('#e6f5ff', { transparent: true, opacity: 0.55, side: THREE.DoubleSide, basic: true });
  const wings = [];
  for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(3, 7), wing); w.rotation.x = -Math.PI / 2; w.position.set(1, 0.5, s * 3.5); g.add(w); wings.push(w); }
  g.userData.wings = wings;
  return g;
}
