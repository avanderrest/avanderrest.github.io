/* The Wizard's Muddle: every thing's model, built in code (kit.js) and finished in a
   picture-book look: the plain parts of a thing merged into one toon-shaded mesh with an
   ink outline, see-through glass and glowing bits kept apart. The recipes are in
   things-1.js, things-2.js and things-3.js (a third of the 126 drawn things each), with the
   colour variants built from their base's recipe.

   thingModel(kind) gives a fresh Group whose origin is the thing's middle (the physics
   body's centre), so the view only copies the body's position and turn onto it. */

import * as THREE from 'three';
import { THINGS, VARIANTS } from './content.js';
import { BODY } from './bodies.js';
import { INK } from './kit.js';
import { BUILD as B1, BASES as V1 } from './things-1.js';
import { BUILD as B2, BASES as V2 } from './things-2.js';
import { BUILD as B3, BASES as V3 } from './things-3.js';

// ---------- constants ----------
const BUILD = { ...B1, ...B2, ...B3 };
const BASES = { ...V1, ...V2, ...V3 };
export const COLS = {
  orange: ['#f08a24', '#b85a10'], teal: ['#2fa89a', '#1c6e66'], brown: ['#8a5a3a', '#5e3a24'], pink: ['#f08ab4', '#c0507e'],
  grey: ['#8f97a6', '#5d6270'], navy: ['#2c3c7a', '#1a2450'], maroon: ['#8e2a3a', '#5e1624'], olive: ['#7a8a3a', '#4e5a20'],
  black: ['#3a3346', '#1e1a26'], white: ['#f2ede0', '#cfc6b0'], yellow: ['#ffd23f', '#c89a10'], lavender: ['#b9a2e8', '#8a70c0'],
  lime: ['#a8f05b', '#5a9a20'], violet: ['#9a5ae0', '#5a2a9c'], cyan: ['#5fe0f0', '#1a8aa0'], rose: ['#ff8fa8', '#c04060'],
  amber: ['#ffb84a', '#c07010'], green: ['#5aa64a', '#2e6532'], indigo: ['#5a5ae0', '#2a2a8a'], coral: ['#ff8a6a', '#c04a30'],
  silver: ['#d4dae2', '#8f97a6'], purple: ['#9a62e0', '#5e3090'], blue: ['#4f87e0', '#24489e'], aqua: ['#5fe0d0', '#1a9a8a'],
  red: ['#e0404a', '#9c1b2a'], gold: ['#ffd84a', '#c8901a'], copper: ['#e0905a', '#9a5428'],
};
const INK_W = 0.011;          // the ink line, in room units

// three steps of light, for flat picture-book fills
const ramp = new Uint8Array([90, 90, 90, 255, 170, 170, 170, 255, 255, 255, 255, 255]);
export const GRADIENT = new THREE.DataTexture(ramp, 3, 1, THREE.RGBAFormat);
GRADIENT.minFilter = GRADIENT.magFilter = THREE.NearestFilter;
GRADIENT.needsUpdate = true;

export const toonMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: GRADIENT });
export function toon(color) { return new THREE.MeshToonMaterial({ color, gradientMap: GRADIENT }); }

// The outline: the back faces of the thing, pushed out along smoothed normals.
export const inkMat = new THREE.ShaderMaterial({
  uniforms: { col: { value: new THREE.Color(INK) }, w: { value: INK_W } },
  vertexShader: `attribute vec3 smoothN; uniform float w;
    void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normalize(smoothN) * w, 1.0); }`,
  fragmentShader: 'uniform vec3 col; void main() { gl_FragColor = vec4(col, 1.0); }',
  side: THREE.BackSide,
});
const glassMats = new Map(), glowMats = new Map();
function glassMat(col, a) {
  const k = col + a;
  if (!glassMats.has(k)) glassMats.set(k, new THREE.MeshStandardMaterial({ color: col, transparent: true, opacity: a, roughness: 0.15, metalness: 0.1, depthWrite: false }));
  return glassMats.get(k);
}
function glowMat(col) {
  if (!glowMats.has(col)) glowMats.set(col, new THREE.MeshBasicMaterial({ color: col, toneMapped: false }));
  return glowMats.get(col);
}

// ---------- merging ----------
function flat(mesh, root) {
  const m = new THREE.Matrix4();
  mesh.updateWorldMatrix(true, false);
  m.copy(root.matrixWorld).invert().multiply(mesh.matrixWorld);
  let geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
  geo.deleteAttribute('uv');
  geo.applyMatrix4(m);
  return geo;
}
function merge(geos, cols) {
  let n = 0;
  for (const g of geos) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  geos.forEach((g, i) => {
    const c = new THREE.Color(cols[i]);
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    for (let k = 0; k < g.attributes.position.count; k++) { col[(o + k) * 3] = c.r; col[(o + k) * 3 + 1] = c.g; col[(o + k) * 3 + 2] = c.b; }
    o += g.attributes.position.count;
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return out;
}
// Normals averaged over every face that meets at a point, so the pushed-out hull stays shut.
function smoothNormals(geo) {
  const p = geo.attributes.position.array, nm = geo.attributes.normal.array, sum = new Map(), key = [];
  for (let i = 0; i < p.length; i += 3) {
    const k = `${Math.round(p[i] * 2000)},${Math.round(p[i + 1] * 2000)},${Math.round(p[i + 2] * 2000)}`;
    key.push(k);
    const s = sum.get(k) || [0, 0, 0];
    s[0] += nm[i]; s[1] += nm[i + 1]; s[2] += nm[i + 2];
    sum.set(k, s);
  }
  const out = new Float32Array(p.length);
  key.forEach((k, j) => { const s = sum.get(k), l = Math.hypot(...s) || 1; out[j * 3] = s[0] / l; out[j * 3 + 1] = s[1] / l; out[j * 3 + 2] = s[2] / l; });
  geo.setAttribute('smoothN', new THREE.BufferAttribute(out, 3));
  return geo;
}

// Merge a raw group of kit parts into a finished one: one toon mesh, one outline, and the
// glass, glowing and live parts as they are.
export function finish(raw) {
  raw.updateMatrixWorld(true);
  const solid = [], solidCol = [], inked = [], inkedCol = [], keep = [];
  raw.traverse((m) => {
    if (!m.isMesh) return;
    const u = m.userData;
    if (u.glass != null || u.glow || u.live) { keep.push(m); return; }
    const geo = flat(m, raw);
    solid.push(geo); solidCol.push(u.col || '#ff00ff');
    if (!u.noInk) { inked.push(geo); inkedCol.push(u.col); }
  });
  const g = new THREE.Group();
  if (solid.length) {
    const body = new THREE.Mesh(merge(solid, solidCol), toonMat);
    body.castShadow = true; body.receiveShadow = true;
    g.add(body);
  }
  if (inked.length) {
    const hull = new THREE.Mesh(smoothNormals(merge(inked, inkedCol)), inkMat);
    hull.userData.ink = true;
    g.add(hull);
  }
  for (const m of keep) {
    const u = m.userData, geo = flat(m, raw);
    geo.computeBoundingSphere();
    const mm = new THREE.Mesh(geo, u.glass != null ? glassMat(u.col, u.glass) : u.glow ? glowMat(u.col) : toon(u.col));
    mm.userData = { ...u };
    if (u.glass != null) mm.renderOrder = 2;
    if (u.glow) mm.renderOrder = 3;      // glowing things show through the glass they sit in
    if (!u.glow && u.glass == null) mm.castShadow = true;
    g.add(mm);
  }
  return g;
}

// ---------- the things ----------
const proto = new Map();
export function hasRecipe(kind) {
  const v = VARIANTS[kind];
  return !!(BUILD[kind] || (v && BASES[v.base]));
}
function build(kind) {
  const t = BODY[kind], raw = new THREE.Group(), v = VARIANTS[kind];
  try {
    if (BUILD[kind]) BUILD[kind](raw, t);
    else if (v && BASES[v.base]) BASES[v.base](raw, t, COLS[v.col]);
  } catch (e) { console.warn('model', kind, e); raw.clear(); }
  if (!raw.children.length) {   // not modelled yet: a plain block of its size
    const m = new THREE.Mesh(new THREE.BoxGeometry(t.w, t.h, t.d));
    m.position.y = t.h / 2; m.userData.col = '#b08cd8'; raw.add(m);
  }
  const g = finish(raw);
  g.position.y = -t.h / 2;      // the recipe stands on y = 0; the body's centre is half way up
  const outer = new THREE.Group();
  outer.add(g);
  return outer;
}
// A fresh copy of a thing's model (geometry and materials shared with the first).
export function thingModel(kind) {
  if (!proto.has(kind)) proto.set(kind, build(kind));
  const m = proto.get(kind).clone(true);
  m.userData.kind = kind;
  return m;
}
export const ALL = THINGS.map((t) => t.kind);
