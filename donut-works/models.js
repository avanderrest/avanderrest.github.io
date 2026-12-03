/* Donut Works: every mesh, built in code from boxes, cylinders and spheres (no model files),
   in the factory's own palette: cream enamel, sage, terracotta, copper, rose.

   One floor tile is one unit: tile (c, r) has its middle at x = c + 0.5, z = r + 0.5, and y
   is up. Machines are low (a third of a tile) so nothing standing on the floor ever hides
   a tile behind it, which is what sank the isometric version in October. Each machine shows
   its work from above, as the flat one did: dough in the bowl, oil in the fryer, the glaze
   bath in its flavour, toppings in the hopper.

   view.js asks for these and places them; it animates them with animateMachine() and
   tickBelts(), and keeps the sim's donuts in itemModel()s. */

import * as THREE from 'three';
import { GLAZES, FILLINGS, TOPS, DX, DY, T, bendGeom, BOUNDS, HATCH_SPAN, MACHINES, hatchSlots } from './sim.js';
import { drawTopping, onPictures } from './paint.js';

// ---------- constants ----------
export const PAL = {
  ink: '#5d4030',
  wood: '#e6c393', woodDark: '#b98a59', woodDeep: '#8a6448',
  rail: '#a7b8a3', railDark: '#7d917b',
  cream: '#fbf2e2', copper: '#c4854f', brass: '#c9a13a',
  rose: '#eba3bb', roseDark: '#c56d8c',
  steel: '#c5cacf', steelDark: '#8f969c',
  plaster: '#f7eddf', timber: '#8a6448', timberDark: '#6b4a35', sage: '#a9c5ae', sageDark: '#7d9f84',
  ground: '#efe2cf', boards: '#c9a77a', glass: '#d9eef0',
};
export const BODY = {
  mixer: { top: '#f3e6cb', face: '#d8c29c' },
  press: { top: '#d6dde4', face: '#a9b4be' },
  fryer: { top: '#d9d5cf', face: '#a8a29a' },
  glazer: { top: '#f7dfe7', face: '#d9aebd' },
  topper: { top: '#cfe2cf', face: '#9fbaa1' },
  filler: { top: '#f3e6c0', face: '#d0bb87' },
  counter: { top: '#d7a874', face: '#a8784b' },
  bin: { top: '#7f9a83', face: '#5c7562' },
};
const H = 0.3;                 // a machine's body height
export const TOP = H + 0.02;   // its lit top, where the work sits
export const BELT_Y = 0.07;    // a belt's surface
export const BRIDGE_Y = 0.42;  // a bridge's deck
export const ITEM_Y = 0.045;   // a donut's middle above whatever it sits on
const SLATS = 6;               // slats per tile along a belt

// ---------- materials ----------
const mats = new Map();
export function mat(col, o = {}) {
  const key = `${col}|${o.rough ?? ''}|${o.metal ?? ''}|${o.op ?? ''}|${o.em ?? ''}|${o.side ?? ''}`;
  if (!mats.has(key)) {
    const m = new THREE.MeshStandardMaterial({
      color: col, roughness: o.rough ?? 0.78, metalness: o.metal ?? 0,
      transparent: o.op != null, opacity: o.op ?? 1, depthWrite: o.op == null || o.op > 0.6,
      emissive: o.em || '#000000', emissiveIntensity: o.em ? 0.35 : 0,
      side: o.side ? THREE.DoubleSide : THREE.FrontSide,
    });
    mats.set(key, m);
  }
  return mats.get(key);
}
const STEEL = () => mat(PAL.steel, { rough: 0.35, metal: 0.55 });
const STEEL_DARK = () => mat(PAL.steelDark, { rough: 0.4, metal: 0.5 });

// ---------- primitives ----------
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 20);
const SPH = new THREE.SphereGeometry(0.5, 16, 12);
const CONE = new THREE.ConeGeometry(0.5, 1, 16);
function shade(m, cast = true) { m.castShadow = cast; m.receiveShadow = true; return m; }
export function box(w, h, d, col, x = 0, y = 0, z = 0, o) {
  const m = shade(new THREE.Mesh(BOX, typeof col === 'string' ? mat(col, o) : col));
  m.scale.set(w, h, d); m.position.set(x, y, z);
  return m;
}
export function cyl(rad, h, col, x = 0, y = 0, z = 0, o) {
  const m = shade(new THREE.Mesh(CYL, typeof col === 'string' ? mat(col, o) : col));
  m.scale.set(rad * 2, h, rad * 2); m.position.set(x, y, z);
  return m;
}
export function sph(rx, ry, rz, col, x = 0, y = 0, z = 0, o) {
  const m = shade(new THREE.Mesh(SPH, typeof col === 'string' ? mat(col, o) : col));
  m.scale.set(rx * 2, ry * 2, rz * 2); m.position.set(x, y, z);
  return m;
}
function cone(rad, h, col, x = 0, y = 0, z = 0, o) {
  const m = shade(new THREE.Mesh(CONE, typeof col === 'string' ? mat(col, o) : col));
  m.scale.set(rad * 2, h, rad * 2); m.position.set(x, y, z);
  return m;
}
const torusGeo = new Map();
function torus(R, r, col, o) {
  const key = `${R}|${r}`;
  if (!torusGeo.has(key)) { const g = new THREE.TorusGeometry(R, r, 10, 24); g.rotateX(Math.PI / 2); torusGeo.set(key, g); }
  return shade(new THREE.Mesh(torusGeo.get(key), typeof col === 'string' ? mat(col, o) : col));
}
// a rounded slab w x d, h high, standing on y = 0: the body every machine is built on
const slabGeo = new Map();
function slab(w, d, h, rad, top, face) {
  const key = `${w}|${d}|${h}|${rad}`;
  if (!slabGeo.has(key)) {
    const s = new THREE.Shape();
    const x0 = -w / 2 + 0.02, x1 = w / 2 - 0.02, y0 = -d / 2 + 0.02, y1 = d / 2 - 0.02, k = rad;
    s.moveTo(x0 + k, y0); s.lineTo(x1 - k, y0); s.quadraticCurveTo(x1, y0, x1, y0 + k);
    s.lineTo(x1, y1 - k); s.quadraticCurveTo(x1, y1, x1 - k, y1);
    s.lineTo(x0 + k, y1); s.quadraticCurveTo(x0, y1, x0, y1 - k);
    s.lineTo(x0, y0 + k); s.quadraticCurveTo(x0, y0, x0 + k, y0);
    const g = new THREE.ExtrudeGeometry(s, { depth: h - 0.04, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, curveSegments: 5 });
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0.02, 0);
    slabGeo.set(key, g);
  }
  return shade(new THREE.Mesh(slabGeo.get(key), [mat(top), mat(face)]));
}

// ---------- toppings ----------
// Each topping is painted once onto a small canvas, from her picture where there is one,
// and stands on the donuts as a sprite. The canvas is repainted when the picture arrives.
const topTex = new Map();
function paintTop(t, cv) {
  const c2 = cv.getContext('2d');
  c2.clearRect(0, 0, cv.width, cv.height);
  drawTopping(c2, t, cv.width / 2, cv.height / 2, cv.width * 0.92);
}
export function toppingTexture(t) {
  if (!topTex.has(t)) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 96;
    paintTop(t, cv);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    topTex.set(t, { cv, tex, mat: new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }) });
  }
  return topTex.get(t);
}
onPictures(() => { for (const [t, e] of topTex) { paintTop(t, e.cv); e.tex.needsUpdate = true; } });
function topSprite(t, size) {
  const s = new THREE.Sprite(toppingTexture(t).mat);
  s.scale.set(size, size, 1);
  s.renderOrder = 2;
  return s;
}

// ---------- donuts ----------
const STAGE_COL = { dough: '#f1dbb1', ring: '#ecd2a4', donut: '#cf9450', blob: '#c98a3f', charcoal: '#3a302b' };
export const itemSig = (it) => `${it.stage}|${it.glaze || ''}|${it.filling || ''}|${(it.tops || []).join(',')}`;
// A donut (or a lump of dough, or a ring, or worse), its middle at y = 0, about 0.4 across.
export function itemModel(it, scale = 1) {
  const g = new THREE.Group();
  const body = STAGE_COL[it.stage] || STAGE_COL.donut;
  const round = it.stage === 'dough' || it.stage === 'blob';
  if (round) g.add(sph(0.16, 0.085, 0.16, body, 0, 0, 0, { rough: 0.9 }));
  else g.add(torus(0.12, 0.068, body, { rough: 0.85 }));
  const fried = it.stage === 'donut' || it.stage === 'blob' || it.stage === 'charcoal';
  if (it.glaze && fried && GLAZES[it.glaze]) {
    const gm = mat(GLAZES[it.glaze].col, { rough: 0.35 });
    if (round) g.add(sph(0.15, 0.05, 0.15, gm, 0, 0.045, 0));
    else { const icing = torus(0.12, 0.07, gm); icing.scale.y = 0.5; icing.position.y = 0.028; g.add(icing); }
  }
  if (it.filling && FILLINGS[it.filling]) g.add(sph(0.05, 0.04, 0.05, FILLINGS[it.filling].col, -0.16, 0.0, 0.08, { rough: 0.4 }));
  const tops = it.tops || [];
  if (tops.length === 1) { const s = topSprite(tops[0], 0.2); s.position.set(0, 0.12, 0); g.add(s); }
  else if (tops.length >= 2) {
    const a = topSprite(tops[0], 0.17), b = topSprite(tops[1], 0.17);
    a.position.set(-0.07, 0.12, -0.04); b.position.set(0.07, 0.11, 0.05);
    g.add(a, b);
  }
  g.scale.setScalar(scale);
  g.userData.sig = itemSig(it);
  return g;
}

// ---------- belts ----------
// A belt is drawn along a path in tile-local units (x across, z down the tile, y up): a
// slatted wooden top whose slats move with the factory's clock, sage rails each side, and
// a timber skirt down to the floor. Bends, forks and merges are the same thing round a
// quarter circle (sim.js's bendGeom), so one ribbon builder makes every shape.
function slatTexture() {
  const cv = document.createElement('canvas');
  cv.width = 64; cv.height = 16;
  const c2 = cv.getContext('2d');
  c2.fillStyle = PAL.wood; c2.fillRect(0, 0, 64, 16);
  c2.fillStyle = 'rgba(150, 104, 66, 0.75)'; c2.fillRect(0, 0, 9, 16);
  c2.fillStyle = 'rgba(255, 244, 224, 0.55)'; c2.fillRect(10, 0, 5, 16);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
const SLAT_TEX = slatTexture();
const beltTop = new THREE.MeshStandardMaterial({ map: SLAT_TEX, roughness: 0.8, side: THREE.DoubleSide });
const beltTopGhost = new THREE.MeshStandardMaterial({ map: SLAT_TEX, roughness: 0.8, side: THREE.DoubleSide, transparent: true, opacity: 0.5, depthWrite: false });
const ghostMats = new Map();
function ghostOf(m) {
  if (!ghostMats.has(m)) { const g = m.clone(); g.transparent = true; g.opacity = 0.45; g.depthWrite = false; ghostMats.set(m, g); }
  return ghostMats.get(m);
}
export function tickBelts(clock, speed) { SLAT_TEX.offset.x = -((clock * speed * SLATS) % 1); }

// a strip between lateral offsets o0..o1 along `pts` ({ x, z, y }), at height y + dy
function ribbon(pts, o0, o1, dy, uv) {
  const pos = [], uvs = [], idx = [];
  let len = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let tx = b.x - a.x, tz = b.z - a.z;
    const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    const nx = -tz, nz = tx;
    if (i) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    const y = (pts[i].y || 0) + dy;
    pos.push(pts[i].x + nx * o0, y, pts[i].z + nz * o0, pts[i].x + nx * o1, y, pts[i].z + nz * o1);
    uvs.push(len * uv, 0, len * uv, 1);
    if (i) { const k = (i - 1) * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
// a vertical strip at lateral offset o, from y0 up to the path's height + y1
function skirt(pts, o, y0, y1) {
  const pos = [], idx = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let tx = b.x - a.x, tz = b.z - a.z;
    const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    const x = pts[i].x - tz * o, z = pts[i].z + tx * o;
    pos.push(x, y0 + (pts[i].y || 0) * 0, z, x, (pts[i].y || 0) + y1, z);
    if (i) { const k = (i - 1) * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const RAIL = () => mat(PAL.rail, { rough: 0.6, side: true });
const SKIRT = () => mat(PAL.woodDark, { side: true });
function addPath(grp, pts, ghost, raised) {
  const m = (x) => (ghost ? ghostOf(x) : x);
  const top = new THREE.Mesh(ribbon(pts, -0.25, 0.25, BELT_Y, SLATS), ghost ? beltTopGhost : beltTop);
  const railL = new THREE.Mesh(ribbon(pts, -0.31, -0.24, BELT_Y + 0.025, 1), m(RAIL()));
  const railR = new THREE.Mesh(ribbon(pts, 0.24, 0.31, BELT_Y + 0.025, 1), m(RAIL()));
  // a raised deck's skirt is a timber beam under its edge, not a wall down to the floor
  const skCol = raised ? m(mat(PAL.timber, { side: true })) : m(SKIRT());
  const skL = new THREE.Mesh(skirt(pts, -0.31, 0, BELT_Y + 0.025), skCol);
  const skR = new THREE.Mesh(skirt(pts, 0.31, 0, BELT_Y + 0.025), skCol);
  const parts = [top, railL, railR, skL, skR];
  if (raised) {
    for (const s of [skL, skR]) { const p = s.geometry.attributes.position; for (let i = 0; i < p.count; i += 2) p.setY(i, Math.max(0, p.getY(i + 1) - 0.16)); p.needsUpdate = true; }
    const under = new THREE.Mesh(ribbon(pts, -0.31, 0.31, BELT_Y - 0.135, 1), skCol);
    parts.push(under);
  }
  for (const x of parts) { x.castShadow = !ghost; x.receiveShadow = true; grp.add(x); }
}
const straightPts = (dir, s0, s1, n = 1, h = null) => {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const s = s0 + (s1 - s0) * (i / n);
    pts.push({ x: DX[dir] * s, z: DY[dir] * s, y: h ? h(s) : 0 });
  }
  return pts;
};
const arcPts = (g) => {
  const pts = [];
  for (let i = 0; i <= 10; i++) {
    const a = g.a0 + g.d * (i / 10);
    pts.push({ x: (g.ax + Math.cos(a) * g.rad) / T, z: (g.ay + Math.sin(a) * g.rad) / T, y: 0 });
  }
  return pts;
};
// How high a ramp is at s tiles along its line from its own middle: an up ramp climbs over
// its tile to the deck and stays there across the gap; a down ramp comes down off it.
export function rampHeight(lift, s) {
  if (lift === 'up') return BRIDGE_Y * smooth(Math.max(0, Math.min(1, (s + 0.35) / 0.85)));
  return BRIDGE_Y * (1 - smooth(Math.max(0, Math.min(1, (s + 0.5) / 0.85))));
}
const smooth = (k) => k * k * (3 - 2 * k);
// One belt tile. `shape` is what sim.js says it is ({ bend } / { fork } / { merge } or
// nothing); `under` how far it runs on under the machine (or hatch) at its front and back;
// `ramp` { lift, gap } for a ramp, gap null for an up ramp with nothing to come down onto.
export function beltModel(dir, shape, under, ghost, ramp) {
  const g = new THREE.Group();
  const uf = under ? under.front : 0, ub = under ? under.back : 0;
  if (ramp) {
    if (ramp.lift === 'up') {
      const end = ramp.gap != null ? 0.5 + ramp.gap + 0.5 : 0.5;
      addPath(g, straightPts(dir, -0.5 - ub, end, Math.ceil((end + 0.5) * 10), (s) => rampHeight('up', s)), ghost, true);
      // stilts under the deck, one pair each tile it crosses
      const stilts = ramp.gap != null ? ramp.gap + 1 : 1;
      const wood = ghost ? ghostOf(mat(PAL.timberDark)) : mat(PAL.timberDark);
      for (let k = 0; k < stilts; k++) {
        const s = 0.5 + k;
        for (const side of [-0.34, 0.34]) {
          const x = DX[dir] * s - DY[dir] * side, z = DY[dir] * s + DX[dir] * side;
          g.add(box(0.07, BRIDGE_Y, 0.07, wood, x, BRIDGE_Y / 2, z));
          g.add(box(0.12, 0.03, 0.12, wood, x, 0.015, z));
        }
        // a cross brace between each pair, high enough to pass a belt underneath
        const bx = DX[dir] * s, bz = DY[dir] * s;
        g.add(box(DX[dir] ? 0.05 : 0.74, 0.05, DY[dir] ? 0.05 : 0.74, wood, bx, BRIDGE_Y - 0.08, bz));
      }
      if (ramp.gap == null) {
        // nothing to come down onto: a little stop board at the top, painted red
        const sx = DX[dir] * 0.48, sz = DY[dir] * 0.48;
        const b = box(DX[dir] ? 0.04 : 0.6, 0.12, DY[dir] ? 0.04 : 0.6, '#c06a5a', sx, BRIDGE_Y + 0.12, sz);
        g.add(b);
      }
    } else {
      addPath(g, straightPts(dir, -0.5, 0.5 + uf, 12, (s) => rampHeight('down', s)), ghost, true);
    }
    g.userData.ramp = ramp;
    return g;
  }
  if (shape && shape.fork) {
    if (ub > 0) addPath(g, straightPts(dir, -0.5 - ub, -0.5), ghost);
    if (shape.fork.ahead) addPath(g, straightPts(dir, -0.5, 0.5 + uf), ghost);
    for (const o of shape.fork.outs) { const p = arcPts(bendGeom(o, dir)); for (const q of p) q.y = 0.003; addPath(g, p, ghost); }
  } else if (shape && shape.merge) {
    if (shape.merge.behind) addPath(g, straightPts(dir, -0.5 - ub, 0.5 + uf), ghost);
    else if (uf > 0) addPath(g, straightPts(dir, 0.5, 0.5 + uf), ghost);
    for (const s of shape.merge.ins) { const p = arcPts(bendGeom(dir, s)); for (const q of p) q.y = 0.003; addPath(g, p, ghost); }
  } else if (shape && shape.bend != null) {
    if (uf > 0) addPath(g, straightPts(dir, 0.5, 0.5 + uf), ghost);
    if (ub > 0) addPath(g, straightPts(shape.bend, -0.5 - ub, -0.5), ghost);
    addPath(g, arcPts(bendGeom(dir, shape.bend)), ghost);
  } else {
    addPath(g, straightPts(dir, -0.5 - ub, 0.5 + uf), ghost);
    // a faint arrow down the middle, so the way it runs is never in doubt
    const a = arrow('#96684299', 0.16, ghost);
    a.position.set(0, BELT_Y + 0.004, 0); a.rotation.y = -dir * Math.PI / 2;
    g.add(a);
  }
  return g;
}
// A flat arrowhead pointing along +x, for the floor and the belts.
const arrowGeo = (() => {
  const s = new THREE.Shape();
  s.moveTo(0.5, 0); s.lineTo(-0.5, 0.55); s.lineTo(-0.25, 0); s.lineTo(-0.5, -0.55); s.closePath();
  const g = new THREE.ShapeGeometry(s);
  g.rotateX(-Math.PI / 2);
  return g;
})();
export function arrow(col, size, ghost) {
  const transparentCol = col.length > 7;
  const base = transparentCol
    ? new THREE.MeshBasicMaterial({ color: col.slice(0, 7), transparent: true, opacity: parseInt(col.slice(7), 16) / 255, depthWrite: false })
    : new THREE.MeshBasicMaterial({ color: col });
  if (ghost) { base.transparent = true; base.opacity *= 0.6; }
  const m = new THREE.Mesh(arrowGeo, base);
  m.scale.setScalar(size);
  return m;
}

// ---------- machines ----------
// a machine's model, facing +x; view.js turns its `turn` group to face m.dir. The body
// never turns, so the light on it stays put; the chute and the arrow do.
export function machineModel(type, cfg) {
  const g = new THREE.Group();
  const turn = new THREE.Group();
  const parts = {};
  g.add(turn);
  const def = MACHINES[type];
  g.userData = { type, cfg, turn, parts, hold: { x: 0, y: TOP + ITEM_Y, z: 0 } };
  if (def.module) { buildModule(g, type, parts); return g; }
  if (def.shelf) { buildShelf(g, type, parts); return g; }
  if (type === 'counter') {
    g.add(slab(0.84, 0.84, H, 0.09, BODY.counter.top, BODY.counter.face));
    // a pink box open on the packing table, its lid folded back
    const bx = new THREE.Group();
    bx.position.set(-0.04, TOP, 0.02);
    bx.add(box(0.42, 0.02, 0.36, '#f7c9d6', 0, 0.01, 0));
    bx.add(box(0.42, 0.15, 0.02, '#f2b7c8', 0, 0.075, 0.17), box(0.42, 0.15, 0.02, '#f2b7c8', 0, 0.075, -0.17));
    bx.add(box(0.02, 0.15, 0.36, '#f2b7c8', 0.2, 0.075, 0), box(0.02, 0.15, 0.36, '#f2b7c8', -0.2, 0.075, 0));
    const lid = new THREE.Group();
    lid.position.set(0, 0.15, -0.18);
    lid.add(box(0.44, 0.02, 0.38, '#eeb3c4', 0, 0, 0.19));
    lid.rotation.x = -1.9;
    bx.add(lid);
    parts.lid = lid;
    g.add(bx);
    const tape = torus(0.06, 0.025, '#c9a46a'); tape.position.set(0.3, TOP + 0.03, 0.3); g.add(tape);
    g.userData.hold = { x: -0.04, y: TOP + 0.06, z: 0.02 };
    return g;
  }
  if (type === 'bin') {
    g.add(cyl(0.3, 0.36, BODY.bin.face, 0, 0.18, 0));
    const lid = new THREE.Group();
    lid.add(cyl(0.32, 0.05, BODY.bin.top, 0, 0, 0), box(0.16, 0.05, 0.07, '#4c6350', 0, 0.045, 0));
    lid.position.y = 0.385;
    g.add(lid);
    parts.lid = lid;
    return g;
  }
  g.add(slab(0.84, 0.84, H, 0.09, BODY[type].top, BODY[type].face));
  // the sage chute it pushes out of, with an arrow on top
  turn.add(box(0.14, 0.12, 0.28, PAL.rail, 0.44, 0.14, 0, { rough: 0.6 }));
  turn.add(box(0.02, 0.07, 0.18, '#5f6f5d', 0.512, 0.14, 0));
  const ar = arrow('#fff8ec', 0.13); ar.position.set(0.44, 0.201, 0); turn.add(ar);
  const fl = arrow('#6b4c3ccc', 0.17); fl.position.set(0.56, 0.006, 0); turn.add(fl);
  if (type === 'mixer') {
    const bowl = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.17, 0.17, 24, 1, true), mat(PAL.steel, { rough: 0.3, metal: 0.5, side: true })));
    bowl.position.set(0.05, TOP + 0.085, 0.05);
    g.add(bowl);
    g.add(cyl(0.17, 0.01, PAL.steelDark, 0.05, TOP + 0.005, 0.05));
    const dough = cyl(0.21, 0.04, '#f1dbb1', 0.05, TOP + 0.06, 0.05, { rough: 0.95 });
    g.add(dough); parts.dough = dough;
    // the column at the back and the arm out over the bowl, the beater hanging from it
    g.add(box(0.1, 0.52, 0.12, BODY.mixer.face, -0.32, TOP + 0.26, 0.05));
    g.add(box(0.42, 0.09, 0.12, BODY.mixer.top, -0.12, TOP + 0.48, 0.05));
    g.add(cyl(0.015, 0.3, PAL.steelDark, 0.05, TOP + 0.3, 0.05));
    const beater = new THREE.Group();
    beater.position.set(0.05, TOP + 0.12, 0.05);
    const loop = shade(new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.012, 6, 16), STEEL_DARK()));
    beater.add(loop);
    g.add(beater); parts.beater = beater;
    parts.light = sph(0.035, 0.035, 0.035, '#c9b8a8', -0.32, TOP + 0.02, 0.32);
    g.add(parts.light);
  } else if (type === 'press') {
    g.add(box(0.5, 0.03, 0.5, STEEL(), 0, TOP + 0.015, 0));
    g.add(cyl(0.035, 0.46, PAL.steelDark, -0.3, TOP + 0.23, -0.3), cyl(0.035, 0.46, PAL.steelDark, -0.3, TOP + 0.23, 0.3));
    g.add(box(0.1, 0.06, 0.66, '#7d8790', -0.3, TOP + 0.46, 0));
    const head = new THREE.Group();
    head.add(box(0.36, 0.04, 0.06, '#7d8790', -0.12, 0.13, 0));
    head.add(cyl(0.02, 0.13, PAL.steelDark, 0.04, 0.065, 0));
    const ring = torus(0.13, 0.022, STEEL()); head.add(ring);
    head.position.set(0, TOP + 0.24, 0);
    g.add(head); parts.head = head;
    g.userData.hold = { x: 0, y: TOP + 0.03 + ITEM_Y, z: 0 };
  } else if (type === 'fryer') {
    g.add(box(0.66, 0.1, 0.6, STEEL_DARK(), 0.0, TOP + 0.05, 0));
    const oil = box(0.58, 0.012, 0.52, '#e7a43b', 0.0, TOP + 0.1, 0, { rough: 0.2, em: '#b0601a' });
    oil.castShadow = false;
    g.add(oil);
    // the basket's handle out the back, and bubbles in the oil
    g.add(box(0.04, 0.03, 0.26, '#6f757a', 0, TOP + 0.13, -0.3));
    const bubbles = new THREE.Group();
    for (let i = 0; i < 7; i++) bubbles.add(sph(0.02, 0.012, 0.02, '#fff4c8', 0, 0, 0, { rough: 0.2 }));
    bubbles.position.y = TOP + 0.11;
    g.add(bubbles); parts.bubbles = bubbles;
    parts.light = sph(0.035, 0.035, 0.035, '#c9b8a8', 0.32, TOP + 0.02, 0.36);
    g.add(parts.light);
    g.userData.hold = { x: 0, y: TOP + 0.1 + ITEM_Y * 0.4, z: 0 };
  } else if (type === 'glazer') {
    const gz = GLAZES[cfg] || GLAZES.sugar;
    g.add(box(0.66, 0.09, 0.56, STEEL(), 0, TOP + 0.045, 0));
    g.add(box(0.58, 0.012, 0.48, gz.col, 0, TOP + 0.092, 0, { rough: 0.3 }));
    const ripples = new THREE.Group();
    for (let i = 0; i < 2; i++) { const rp = torus(0.12, 0.006, mat(gz.edge, { op: 0.7 })); rp.castShadow = false; ripples.add(rp); }
    ripples.position.y = TOP + 0.1;
    g.add(ripples); parts.ripples = ripples;
    g.userData.hold = { x: 0, y: TOP + 0.1 + ITEM_Y * 0.5, z: 0 };
  } else if (type === 'topper') {
    // a glass hopper on a stand at the back corner, full of the topping, over the donut
    g.add(box(0.42, 0.02, 0.42, '#b3cdb5', -0.08, TOP + 0.01, 0.1));
    g.add(cyl(0.025, 0.42, PAL.steelDark, 0.24, TOP + 0.21, -0.24));
    g.add(box(0.34, 0.03, 0.04, PAL.steelDark, 0.1, TOP + 0.42, -0.1));
    const dome = sph(0.16, 0.15, 0.16, mat(PAL.glass, { op: 0.35, rough: 0.1 }), -0.02, TOP + 0.46, 0.02);
    dome.castShadow = false;
    g.add(dome);
    g.add(cone(0.06, 0.08, mat(PAL.glass, { op: 0.5, rough: 0.1 }), -0.02, TOP + 0.3, 0.02));
    if (cfg && TOPS[cfg]) {
      for (const [x, y, z] of [[-0.07, 0.42, 0], [0.03, 0.44, 0.06], [-0.01, 0.5, -0.04]]) {
        const s = topSprite(cfg, 0.13); s.position.set(x - 0.02, TOP + y, z + 0.02); g.add(s);
      }
    }
    g.userData.hold = { x: -0.06, y: TOP + 0.02 + ITEM_Y, z: 0.06 };
  } else if (type === 'filler') {
    const fc = (FILLINGS[cfg] || FILLINGS.jam).col;
    g.add(box(0.42, 0.02, 0.42, '#e2d2a5', 0, TOP + 0.01, 0));
    g.add(cyl(0.025, 0.56, PAL.steelDark, -0.3, TOP + 0.28, -0.3));
    g.add(box(0.36, 0.03, 0.04, PAL.steelDark, -0.14, TOP + 0.55, -0.16));
    const bag = new THREE.Group();
    const outer = cone(0.11, 0.3, mat('#fbf6ec', { op: 0.85 }), 0, 0, 0);
    outer.rotation.x = Math.PI;
    const inner = cone(0.085, 0.24, fc, 0, 0.02, 0);
    inner.rotation.x = Math.PI;
    bag.add(outer, inner, cyl(0.02, 0.05, '#b7bdc2', 0, -0.17, 0));
    bag.position.set(0, TOP + 0.38, 0);
    g.add(bag); parts.bag = bag;
    g.userData.hold = { x: 0, y: TOP + 0.02 + ITEM_Y, z: 0 };
  }
  return g;
}
function buildModule(g, type, parts) {
  const def = MACHINES[type];
  const col = BODY[def.module] || { top: PAL.cream, face: PAL.wood };
  if (type === 'rack') {
    // a wire rack on four legs, two donuts cooling on it
    for (const [x, z] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) g.add(cyl(0.02, 0.24, PAL.steelDark, x, 0.12, z));
    for (let i = -3; i <= 3; i++) {
      g.add(box(0.66, 0.012, 0.012, STEEL(), 0, 0.24, i * 0.1));
      g.add(box(0.012, 0.012, 0.66, STEEL(), i * 0.1, 0.245, 0));
    }
    const a = itemModel({ stage: 'donut', glaze: null, tops: [] }); a.position.set(-0.14, 0.29, 0.1); g.add(a);
    const b = itemModel({ stage: 'donut', glaze: 'sugar', tops: [] }); b.position.set(0.14, 0.29, -0.12); g.add(b);
  } else if (type === 'bowl') {
    g.add(slab(0.6, 0.6, 0.14, 0.08, col.top, col.face));
    const bowl = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.13, 0.13, 20, 1, true), mat(PAL.steel, { rough: 0.3, metal: 0.5, side: true })));
    bowl.position.set(0, 0.22, 0); g.add(bowl);
    g.add(cyl(0.17, 0.03, '#f1dbb1', 0, 0.22, 0, { rough: 0.95 }));
    const whisk = cyl(0.012, 0.3, PAL.steelDark, 0.06, 0.32, 0); whisk.rotation.z = -0.6; g.add(whisk);
  } else if (type === 'drip') {
    g.add(slab(0.66, 0.5, 0.1, 0.06, col.top, col.face));
    g.add(box(0.56, 0.02, 0.4, STEEL(), 0, 0.11, 0));
    const pud = sph(0.16, 0.012, 0.11, '#f48fb1', -0.05, 0.125, 0.02, { rough: 0.25 }); pud.castShadow = false; g.add(pud);
    const pud2 = sph(0.07, 0.01, 0.06, '#5b3a1e', 0.15, 0.125, -0.08, { rough: 0.25 }); pud2.castShadow = false; g.add(pud2);
  } else if (type === 'hopper2') {
    g.add(slab(0.5, 0.5, 0.12, 0.06, col.top, col.face));
    const jar = cyl(0.16, 0.34, mat(PAL.glass, { op: 0.4, rough: 0.1 }), 0, 0.3, 0); jar.castShadow = false; g.add(jar);
    g.add(cyl(0.14, 0.18, '#f4a6c0', 0, 0.22, 0, { rough: 0.9 }));
    g.add(cyl(0.17, 0.04, PAL.copper, 0, 0.49, 0, { rough: 0.4, metal: 0.4 }));
  } else if (type === 'piping') {
    g.add(slab(0.6, 0.4, 0.12, 0.06, col.top, col.face));
    for (const [x, c] of [[-0.16, '#c8323c'], [0, '#f2c94c'], [0.16, '#f7efd8']]) {
      const b = cone(0.06, 0.22, mat('#fbf6ec', { op: 0.9 }), x, 0.24, 0); b.rotation.x = Math.PI; g.add(b);
      const f = cone(0.045, 0.16, c, x, 0.25, 0); f.rotation.x = Math.PI; g.add(f);
    }
  }
  parts.module = true;
}
// A shelf: a low dresser (larder), a dark cabinet (chocolate) or a frosted chest (cold), with
// its goods on show. animateMachine hides goods as the stock runs down and puts them back as
// it restocks, so a bare shelf looks bare.
const SHELF_LOOK = {
  larder: { body: '#c9a46a', face: '#a8784b', goods: [['jar', '#e8b23a'], ['egg', '#fbf6ea'], ['egg', '#f3e6cb'], ['loaf', '#c8843a'], ['jug', '#7a4a24'], ['jar', '#e8b23a'], ['egg', '#fbf6ea'], ['loaf', '#d9a35f']] },
  cabinet: { body: '#7a5236', face: '#5b3a1e', goods: [['bar', '#b8733a'], ['bar', '#f3ead6'], ['coin', '#d9a52e'], ['mallow', '#fbf3f5'], ['bar', '#b8733a'], ['coin', '#d9a52e'], ['mallow', '#f7c9d6'], ['bar', '#f3ead6']] },
  freezer: { body: '#eef4f6', face: '#c5d3d8', goods: [['tub', '#f6f1e3'], ['tub', '#d9466f'], ['cherry', '#c81e3c'], ['tub', '#f6f1e3'], ['snow', '#ffffff'], ['cherry', '#c81e3c'], ['tub', '#d9466f'], ['snow', '#ffffff']] },
};
function buildShelf(g, type, parts) {
  const L = SHELF_LOOK[type];
  g.add(slab(0.84, 0.6, 0.18, 0.06, L.body, L.face).translateZ(0.08));
  // a back board with a second tier on it, along the north edge, so it never hides a tile
  g.add(box(0.8, 0.42, 0.08, L.face, 0, 0.21, -0.32));
  g.add(box(0.8, 0.03, 0.2, L.body, 0, 0.34, -0.22));
  if (type === 'freezer') { const lid = box(0.78, 0.02, 0.54, mat(PAL.glass, { op: 0.35, rough: 0.05 }), 0, 0.33, 0.08); lid.castShadow = false; g.add(lid); }
  const goods = [];
  L.goods.forEach(([kind, col], i) => {
    const top = i >= 5, x = top ? -0.26 + (i - 5) * 0.26 : -0.3 + i * 0.15, y = top ? 0.355 : 0.2, z = top ? -0.22 : 0.12 + (i % 2) * 0.12;
    let m;
    if (kind === 'jar') { m = new THREE.Group(); m.add(cyl(0.05, 0.1, mat(col, { rough: 0.3 }), 0, 0.05, 0), cyl(0.052, 0.02, PAL.copper, 0, 0.11, 0)); }
    else if (kind === 'egg') m = sph(0.035, 0.045, 0.035, col, 0, 0.045, 0);
    else if (kind === 'loaf') m = box(0.12, 0.07, 0.07, col, 0, 0.035, 0);
    else if (kind === 'jug') { m = new THREE.Group(); m.add(cyl(0.045, 0.1, '#fbf6ec', 0, 0.05, 0), cyl(0.038, 0.01, col, 0, 0.1, 0)); }
    else if (kind === 'bar') m = box(0.12, 0.03, 0.06, col, 0, 0.015, 0);
    else if (kind === 'coin') m = cyl(0.04, 0.015, mat(col, { rough: 0.3, metal: 0.5 }), 0, 0.008, 0);
    else if (kind === 'mallow') m = cyl(0.03, 0.04, col, 0, 0.02, 0);
    else if (kind === 'tub') m = cyl(0.055, 0.08, col, 0, 0.04, 0);
    else if (kind === 'cherry') m = sph(0.03, 0.03, 0.03, mat(col, { rough: 0.3 }), 0, 0.03, 0);
    else m = sph(0.04, 0.02, 0.04, col, 0, 0.01, 0);
    m.position.x += x; m.position.y += y; m.position.z += z;
    g.add(m); goods.push(m);
  });
  parts.goods = goods;
}
// brass brackets reaching from a module towards each machine it helps
export function moduleLinks(dirs) {
  const g = new THREE.Group();
  for (const d of dirs) {
    const b = box(DX[d] ? 0.26 : 0.05, 0.035, DY[d] ? 0.26 : 0.05, PAL.brass, DX[d] * 0.38, 0.1, DY[d] * 0.38, { rough: 0.35, metal: 0.6 });
    g.add(b);
  }
  return g;
}
// Move a machine's working parts for this frame: busy is whether it is working now, prog
// how far through (0..1), clock the factory's own seconds.
export function animateMachine(g, m, busy, prog, clock, opts) {
  const p = g.userData.parts;
  const bump = m.anim > 0 ? 1 + m.anim * 0.12 : 1;
  g.scale.set(bump, 1, bump);
  if (p.beater) p.beater.rotation.y = busy ? clock * 9 : 0.4;
  if (p.dough) { const fill = busy ? 0.4 + 0.6 * prog : 0.6; p.dough.position.y = TOP + 0.03 + fill * 0.08; p.dough.scale.x = p.dough.scale.z = 0.3 + fill * 0.12; }
  if (p.head) p.head.position.y = TOP + 0.08 + 0.17 * (1 - (m.cur ? Math.max(0, Math.sin(prog * Math.PI)) : 0));
  if (p.bubbles) {
    p.bubbles.visible = busy;
    p.bubbles.children.forEach((b, i) => {
      const k = (clock * 1.3 + i * 0.37) % 1;
      const a = i * 2.1 + Math.floor(clock * 1.3 + i * 0.37) * 1.7;
      b.position.set(Math.cos(a) * 0.2, 0, Math.sin(a) * 0.17);
      b.scale.setScalar(0.02 + k * 0.035);
    });
  }
  if (p.ripples) p.ripples.children.forEach((rp, i) => { const k = (clock * 0.6 + i * 0.5) % 1; rp.scale.set(0.4 + k * 1.3, 1, 0.4 + k * 1.1); rp.material.opacity = (1 - k) * 0.7; });
  if (p.bag) { const sq = m.cur ? Math.sin(prog * Math.PI) : 0; p.bag.scale.set(1 - sq * 0.15, 1, 1 - sq * 0.15); p.bag.position.y = TOP + 0.38 - sq * 0.05; }
  if (p.lid && m.type === 'counter') p.lid.rotation.x = m.anim > 0 ? -1.9 + Math.min(1, m.anim * 3) * 1.9 : -1.9;
  if (p.lid && m.type === 'bin') p.lid.position.y = 0.385 + (m.anim > 0 ? m.anim * 0.3 : 0);
  if (p.goods) { const n = Math.ceil(p.goods.length * Math.max(0, m.stock) / (opts && opts.cap || 12)); p.goods.forEach((x, i) => { x.visible = i < n; }); }
  if (p.light) p.light.material = mat(busy ? (m.type === 'fryer' ? '#e0784f' : '#7fae95') : '#c9b8a8', { em: busy ? '#553322' : undefined });
}
// a see-through copy of a model, for the thing in your hand
export function ghostly(obj) {
  obj.traverse((o) => {
    if (o.isMesh) { o.material = Array.isArray(o.material) ? o.material.map(ghostOf) : ghostOf(o.material); o.castShadow = false; }
  });
  return obj;
}

// ---------- the floor ----------
// One terracotta quarry tile per game tile, painted once for the whole of BOUNDS (each tile a
// touch different, the grout on the grid), and laid as one mesh of the tiles that are floor.
const FLOOR_PX = 48;
function hash(a, b) { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
let floorTex = null;
function paintFloor() {
  const W = BOUNDS.c1 - BOUNDS.c0, Hh = BOUNDS.r1 - BOUNDS.r0, P = FLOOR_PX;
  const cv = document.createElement('canvas');
  cv.width = W * P; cv.height = Hh * P;
  const c2 = cv.getContext('2d');
  for (let r = 0; r < Hh; r++) for (let c = 0; c < W; c++) {
    const gc = c + BOUNDS.c0, gr = r + BOUNDS.r0;
    const n = hash(gc + 50, gr + 50) - 0.5, w2 = hash(gr + 90, gc + 50) - 0.5;
    const x = c * P, y = r * P;
    c2.fillStyle = `rgb(${201 + n * 16 + w2 * 6}, ${132 + n * 12}, ${100 + n * 10 - w2 * 6})`;
    c2.fillRect(x, y, P, P);
    const gr2 = c2.createRadialGradient(x + P * 0.4, y + P * 0.4, 3, x + P / 2, y + P / 2, P * 0.75);
    gr2.addColorStop(0, 'rgba(255, 236, 210, 0.13)'); gr2.addColorStop(1, 'rgba(90, 60, 40, 0.1)');
    c2.fillStyle = gr2; c2.fillRect(x, y, P, P);
    for (let i = 0; i < 6; i++) {
      c2.fillStyle = i % 2 ? 'rgba(90, 60, 44, 0.14)' : 'rgba(255, 240, 220, 0.14)';
      c2.fillRect(x + 3 + hash(gc * 7 + i + 99, gr + 50) * (P - 6), y + 3 + hash(gr * 5 + i + 99, gc + 59) * (P - 6), 2, 2);
    }
  }
  c2.strokeStyle = '#a8664c'; c2.lineWidth = 2.5;
  c2.beginPath();
  for (let c = 0; c <= W; c++) { c2.moveTo(c * P, 0); c2.lineTo(c * P, Hh * P); }
  for (let r = 0; r <= Hh; r++) { c2.moveTo(0, r * P); c2.lineTo(W * P, r * P); }
  c2.stroke();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
// the floor's tiles ([c, r] pairs) as one mesh
export function floorModel(cells) {
  if (!floorTex) floorTex = paintFloor();
  const W = BOUNDS.c1 - BOUNDS.c0, Hh = BOUNDS.r1 - BOUNDS.r0;
  const pos = [], uv = [], idx = [];
  cells.forEach(([c, r], i) => {
    for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      pos.push(c + dx, 0, r + dz);
      uv.push((c + dx - BOUNDS.c0) / W, 1 - (r + dz - BOUNDS.r0) / Hh);
    }
    const k = i * 4;
    idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.92 }));
  m.receiveShadow = true;
  m.userData.floor = true;
  return m;
}
// Translucent squares over the tiles a floor drag would build, pink if it can be built and
// red if not.
export function floorGhost(tiles, ok) {
  const g = new THREE.Group();
  const m = new THREE.MeshBasicMaterial({ color: ok ? '#e6a3b9' : '#c06a5a', transparent: true, opacity: 0.5, depthWrite: false });
  const geo = new THREE.PlaneGeometry(0.94, 0.94); geo.rotateX(-Math.PI / 2);
  for (const t of tiles) { const q = new THREE.Mesh(geo, m); q.position.set(t.c + 0.5, 0.01, t.r + 0.5); g.add(q); }
  return g;
}
// The walls round the floor: a low timber wall with a plaster cap (the brown wall base of the
// flat version, stood up) on every edge of floor that has none beyond it, but the hatch's.
export function wallsModel(isOpen, cells, hatch) {
  const g = new THREE.Group();
  const slots = new Set(hatchSlots(hatch).map((t) => `${t.c},${t.r}`));
  const segs = [];
  for (const [c, r] of cells) for (let d = 0; d < 4; d++) {
    if (isOpen(c + DX[d], r + DY[d])) continue;
    if (d === hatch.d && slots.has(`${c},${r}`)) continue;
    segs.push({ c, r, d });
  }
  const lay = (h, col, thick, y0 = 0) => {
    if (!segs.length) return;
    const im = new THREE.InstancedMesh(BOX, mat(col), segs.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3();
    segs.forEach((w, i) => {
      const cx = w.c + 0.5 + DX[w.d] * 0.5, cz = w.r + 0.5 + DY[w.d] * 0.5;
      sc.set(...(DX[w.d] ? [thick, h, 1 + thick] : [1 + thick, h, thick]));
      p.set(cx + DX[w.d] * thick / 2, y0 + h / 2, cz + DY[w.d] * thick / 2);
      m4.compose(p, q, sc);
      im.setMatrixAt(i, m4);
    });
    im.castShadow = true; im.receiveShadow = true;
    g.add(im);
  };
  lay(0.26, PAL.timber, 0.14);
  lay(0.04, PAL.plaster, 0.16, 0.26);
  return g;
}
// The hatch through to the shop, in the wall's own frame: x out of the kitchen, z along the
// wall across its slots (z = 0 at the first slot's near edge). Two timber posts and a
// lintel, the shutter rolled up under it, a bell, and the counter outside the belts run into.
export function hatchModel(ghost) {
  const g = new THREE.Group();
  const L = HATCH_SPAN;
  g.add(box(0.16, 0.62, 0.14, PAL.timber, 0, 0.31, 0.02), box(0.16, 0.62, 0.14, PAL.timber, 0, 0.31, L - 0.02));
  g.add(box(0.2, 0.12, L + 0.2, PAL.timber, 0, 0.66, L / 2));
  g.add(cyl(0.06, L - 0.1, PAL.sage, 0.02, 0.56, L / 2).rotateX(Math.PI / 2));
  g.add(sph(0.06, 0.05, 0.06, '#e8b54f', 0.12, 0.42, 0.16, { rough: 0.3, metal: 0.5 }));
  // the counter in the shop, along the wall outside, with a scrubbed top
  g.add(box(0.36, 0.3, L + 0.5, '#c9a46a', 0.42, 0.15, L / 2));
  g.add(box(0.42, 0.04, L + 0.6, '#e8cfa6', 0.42, 0.32, L / 2));
  if (ghost) ghostly(g);
  return g;
}
// The shop out front: a patch of boards outside the hatch, and a glass case on legs
// that fills up with whatever has sold lately. In the hatch's frame, as above.
export function shopModel() {
  const g = new THREE.Group();
  const L = HATCH_SPAN;
  const floor = box(2.6, 0.03, L + 3, PAL.boards, 1.35, 0.015, L / 2);
  floor.castShadow = false;
  g.add(floor);
  for (let i = 0; i < 7; i++) g.add(box(2.6, 0.005, 0.015, '#a8865a', 1.35, 0.032, L / 2 - (L + 3) / 2 + 0.3 + i * 0.6));
  // the display case, at the far end of the counter
  const caseG = new THREE.Group();
  caseG.position.set(0.55, 0, L + 1.0);
  caseG.add(box(0.7, 0.3, 0.8, '#b98a59', 0, 0.15, 0));
  for (const y of [0.32, 0.52]) caseG.add(box(0.66, 0.02, 0.76, '#f3e6cb', 0, y, 0));
  const glass = box(0.7, 0.42, 0.8, mat(PAL.glass, { op: 0.25, rough: 0.05 }), 0, 0.52, 0);
  glass.castShadow = false;
  caseG.add(glass);
  g.add(caseG);
  g.userData.case = caseG;
  // a chalkboard on the wall beside the hatch
  g.add(box(0.05, 0.4, 0.55, '#3b3a36', 0.1, 0.55, -0.6), box(0.06, 0.44, 0.6, PAL.timber, 0.09, 0.55, -0.6));
  return g;
}

// ---------- animals ----------
// The shop's customers, standing up on their back legs like storybook animals, about half a
// tile tall, facing +x. Built from the same spheres and cones as everything else.
const LOOKS = {
  badger: { fur: '#6b6762', belly: '#e9e4da', head: '#f3efe6', stripe: '#2b2828', ears: 'round', snout: 'long', nose: '#2b2828', apron: '#c86b8a' },
  hedgehog: { fur: '#7a5a3c', belly: '#e8cfa6', head: '#e8cfa6', ears: 'tiny', snout: 'point', nose: '#2b2828', spikes: '#5e432b' },
  fox: { fur: '#d9773a', belly: '#fbf2e2', head: '#d9773a', ears: 'point', snout: 'long', nose: '#2b2828', tail: '#d9773a', tip: '#fbf2e2' },
  rabbit: { fur: '#c9b6a2', belly: '#f3ece2', head: '#c9b6a2', ears: 'long', snout: 'short', nose: '#e58ea8', tail: '#f3ece2' },
  mole: { fur: '#3b3540', belly: '#4b4550', head: '#3b3540', ears: 'none', snout: 'long', nose: '#e58ea8', specs: true },
  otter: { fur: '#7a5236', belly: '#d9c2a0', head: '#7a5236', ears: 'tiny', snout: 'short', nose: '#2b2828', tail: '#7a5236' },
  mouse: { fur: '#a89a8c', belly: '#efe6da', head: '#a89a8c', ears: 'big', snout: 'point', nose: '#e58ea8' },
  squirrel: { fur: '#b4602e', belly: '#f1dfc4', head: '#b4602e', ears: 'point', snout: 'short', nose: '#2b2828', tail: '#b4602e', tailUp: true },
  heron: { bird: true, fur: '#a7b0b8', belly: '#eef0f1', head: '#f4f5f6', beak: '#e0a43a', beakLen: 0.24, legs: '#c9a24a', tall: true, crest: '#2b2d31' },
  duck: { bird: true, fur: '#f1ead8', belly: '#fbf6ea', head: '#3f7a52', beak: '#e8a33a', beakLen: 0.1, flat: true, legs: '#e8a33a' },
  owl: { bird: true, fur: '#8a6a48', belly: '#e3cfa9', head: '#8a6a48', beak: '#d9a640', beakLen: 0.05, bigEyes: true, tufts: true, specs: true },
  magpie: { bird: true, fur: '#1f2227', belly: '#f4f4f2', head: '#1f2227', beak: '#2b2d31', beakLen: 0.09, tail: '#2a3b5a' },
};
export function animalModel(id) {
  const L = LOOKS[id] || LOOKS.badger;
  const g = new THREE.Group();
  const lift = L.tall ? 0.16 : 0;
  // legs
  if (L.bird) {
    for (const z of [-0.06, 0.06]) g.add(cyl(0.015, 0.12 + lift, L.legs, 0, (0.12 + lift) / 2, z));
  } else {
    for (const z of [-0.08, 0.08]) g.add(sph(0.06, 0.05, 0.05, L.fur, 0.02, 0.04, z));
  }
  // body and belly
  const by = 0.24 + lift;
  g.add(sph(0.15, 0.17, 0.14, L.fur, 0, by, 0));
  g.add(sph(0.1, 0.13, 0.1, L.belly, 0.07, by - 0.01, 0));
  if (L.apron) g.add(box(0.02, 0.16, 0.18, L.apron, 0.15, by - 0.02, 0));
  if (L.spikes) for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 1.2 + Math.PI * 0.4, y = by + 0.03 + (i % 3) * 0.06;
    const sp = cone(0.025, 0.09, L.spikes, Math.cos(a) * 0.14 - 0.02, y, Math.sin(a) * 0.14);
    sp.rotation.z = Math.PI / 2 + Math.cos(a) * 0.4; sp.rotation.x = Math.sin(a) * 0.8;
    g.add(sp);
  }
  // head
  const hy = by + (L.tall ? 0.28 : 0.2);
  if (L.tall) { const neck = cyl(0.03, 0.2, L.belly, 0.04, by + 0.16, 0); neck.rotation.z = -0.25; g.add(neck); }
  const hr = L.bird ? 0.1 : 0.12;
  g.add(sph(hr, hr * 0.95, hr, L.head, 0.03, hy, 0));
  if (L.stripe) g.add(sph(0.05, 0.1, 0.125, L.stripe, 0.03, hy + 0.02, 0.06), sph(0.05, 0.1, 0.125, L.stripe, 0.03, hy + 0.02, -0.06));
  // eyes
  const er = L.bigEyes ? 0.035 : 0.018;
  for (const z of [-0.045, 0.045]) {
    if (L.bigEyes) g.add(sph(0.04, 0.04, 0.04, '#f6e6b8', 0.11, hy + 0.02, z * 1.2));
    g.add(sph(er * 0.6, er * 0.6, er * 0.6, '#1d1a18', 0.12 + (L.bigEyes ? 0.025 : 0), hy + 0.025, z * (L.bigEyes ? 1.2 : 1)));
  }
  if (L.specs) for (const z of [-0.05, 0.05]) { const s = torus(0.035, 0.006, '#c9a13a'); s.rotation.z = Math.PI / 2; s.position.set(0.14, hy + 0.025, z); g.add(s); }
  // snout or beak
  if (L.bird && L.flat) {
    // a duck's bill: flat and rounded, a little wider than it is tall, poking forward
    g.add(sph(0.055, 0.016, 0.04, L.beak, 0.135, hy - 0.025, 0, { rough: 0.5 }));
    g.add(sph(0.05, 0.012, 0.035, L.beak, 0.13, hy - 0.045, 0, { rough: 0.5 }));
  } else if (L.bird) {
    const b = cone(0.025, L.beakLen, L.beak, 0.11 + L.beakLen / 2, hy - 0.01, 0);
    b.rotation.z = -Math.PI / 2;
    g.add(b);
  } else if (L.snout === 'long' || L.snout === 'point') {
    const s = cone(0.05, 0.12, L.head, 0.16, hy - 0.025, 0); s.rotation.z = -Math.PI / 2; g.add(s);
    g.add(sph(0.022, 0.02, 0.022, L.nose, 0.22, hy - 0.025, 0));
  } else {
    g.add(sph(0.05, 0.04, 0.06, L.belly, 0.11, hy - 0.035, 0));
    g.add(sph(0.018, 0.016, 0.02, L.nose, 0.16, hy - 0.02, 0));
  }
  // ears
  const ear = (x, y, z, w, h, col) => g.add(sph(w, h, w * 0.6, col, x, y, z));
  if (L.ears === 'round') { ear(-0.02, hy + 0.1, -0.08, 0.035, 0.03, L.fur); ear(-0.02, hy + 0.1, 0.08, 0.035, 0.03, L.fur); }
  if (L.ears === 'tiny') { ear(-0.01, hy + 0.09, -0.07, 0.022, 0.02, L.fur); ear(-0.01, hy + 0.09, 0.07, 0.022, 0.02, L.fur); }
  if (L.ears === 'big') { ear(-0.01, hy + 0.11, -0.09, 0.06, 0.06, '#e0b9b0'); ear(-0.01, hy + 0.11, 0.09, 0.06, 0.06, '#e0b9b0'); }
  if (L.ears === 'point') for (const z of [-0.06, 0.06]) { const e = cone(0.04, 0.1, L.fur, -0.01, hy + 0.13, z); g.add(e); }
  if (L.ears === 'long') for (const z of [-0.045, 0.045]) { const e = sph(0.03, 0.12, 0.02, L.fur, -0.03, hy + 0.2, z); e.rotation.x = z * 3; g.add(e); }
  if (L.tufts) for (const z of [-0.07, 0.07]) { const e = cone(0.025, 0.07, L.fur, 0, hy + 0.11, z); e.rotation.x = z * 4; g.add(e); }
  if (L.crest) { const c = cone(0.012, 0.16, L.crest, -0.12, hy + 0.04, 0); c.rotation.z = Math.PI / 2 + 0.4; g.add(c); }
  // tails
  if (L.tail && !L.bird) {
    const t = sph(0.07, 0.15, 0.07, L.tail, -0.17, by + (L.tailUp ? 0.12 : -0.08), 0);
    t.rotation.z = L.tailUp ? 0.3 : 0.9;
    g.add(t);
    if (L.tip) g.add(sph(0.04, 0.05, 0.04, L.tip, -0.25, by - 0.17, 0));
  } else if (L.tail) {
    const t = box(0.24, 0.02, 0.07, L.tail, -0.2, by - 0.06, 0); t.rotation.z = 0.5; g.add(t);
  }
  // paws (or wings) out in front, holding the order slip
  const slip = new THREE.Group();
  slip.add(box(0.01, 0.13, 0.1, '#fffaf0', 0.2, by + 0.04, 0));
  slip.add(box(0.012, 0.01, 0.07, '#c56d8c', 0.205, by + 0.07, 0), box(0.012, 0.01, 0.06, '#8f7766', 0.205, by + 0.04, 0), box(0.012, 0.01, 0.065, '#8f7766', 0.205, by + 0.015, 0));
  g.add(slip);
  for (const z of [-0.08, 0.08]) g.add(sph(0.04, 0.035, 0.035, L.bird ? L.fur : L.head === L.fur ? L.fur : L.belly, 0.16, by + 0.02, z));
  g.scale.setScalar(1.45);
  g.userData = { slip, height: (hy + 0.12) * 1.45 };
  return g;
}
export const ANIMAL_LOOKS = Object.keys(LOOKS);
