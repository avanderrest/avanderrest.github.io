/* The Wizard's Muddle: the modelling kit. Small helpers every thing's model is built from,
   all three.js primitives, no image files. A model is a THREE.Group of parts; finish()
   (in models.js) merges the plain parts of a thing into one mesh with an ink outline, in a
   picture-book look: flat toon fills, dark ink lines.

   Every helper adds one part to a group and returns the mesh, so it can be turned after:
     box(g, '#c04040', x, y, z, sx, sy, sz)            a block, centred at (x, y, z)
     cyl(g, col, x, y, z, rTop, rBot, h, { seg })      an upright cylinder (or cone, rTop 0)
     ball(g, col, x, y, z, rx, ry = rx, rz = rx)        a sphere, squashed by its radii
     torus(g, col, x, y, z, R, r, { arc })              a ring lying flat in the x-z plane
     lathe(g, col, x, y, z, [[r, y], ...], { seg })     a turned shape (bottles, vases, cups)
     tube(g, col, [[x, y, z], ...], r, { closed })      a bent rod through points
     slab(g, col, x, y, z, [[x, y], ...], depth)        a flat 2D outline extruded in z (a key, a leaf)
   The last argument of each is optional options (a round ball may take them straight after r):
     { rx, ry, rz }         turn it (radians, applied X then Y then Z)
     { glass: 0.35 }        see-through, at that opacity; never merged, never outlined
     { glow: true }         lit from inside (flames, fireflies, moonlight): not shaded, no outline
     { live: 'flame' }      the view animates it (flame flicker, bubble rise, firefly drift, orb swirl)
     { ink: false }         no outline for this part (small details: spots, eyes, sprinkles)
     { seg }                segments for round things (default enough to look round)
   Colours are '#rrggbb'. Sizes are 3D units: a thing's w x h x d from bodies.js, already in
   units (a 58 px potion is 0.58 tall). */

import * as THREE from 'three';

export const INK = '#2a1b2e';
export const WOOD = { dark: '#4a2c22', mid: '#6e4231', light: '#93603f', edge: '#b07a4e' };
export const BRASS = { dark: '#9a6a1e', mid: '#d6a23d', light: '#f6d77a' };
export const SILVER = { dark: '#7c8796', mid: '#c4ccd6', light: '#f1f5fa' };

function place(m, x, y, z, o = {}) {
  m.position.set(x, y, z);
  if (o.rx || o.ry || o.rz) m.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0, 'XYZ');
  m.userData.col = o.col;
  if (o.glass != null) m.userData.glass = o.glass;
  if (o.glow) m.userData.glow = true;
  if (o.live) m.userData.live = o.live;
  if (o.ink === false) m.userData.noInk = true;
  return m;
}
function part(g, geo, col, x, y, z, o = {}) {
  const m = new THREE.Mesh(geo);
  place(m, x, y, z, { ...o, col });
  g.add(m);
  return m;
}

export function box(g, col, x, y, z, sx, sy, sz, o) {
  return part(g, new THREE.BoxGeometry(sx, sy, sz), col, x, y, z, o);
}
export function cyl(g, col, x, y, z, rTop, rBot, h, o = {}) {
  return part(g, new THREE.CylinderGeometry(rTop, rBot, h, o.seg || 16), col, x, y, z, o);
}
export function ball(g, col, x, y, z, rx, ry = rx, rz = rx, o = {}) {
  if (typeof ry === 'object') { o = ry; ry = rz = rx; }          // ball(g, col, x, y, z, r, { options })
  else if (typeof rz === 'object') { o = rz; rz = rx; }
  const m = part(g, new THREE.SphereGeometry(1, o.seg || 16, Math.max(6, Math.round((o.seg || 16) * 0.6))), col, x, y, z, o);
  m.scale.set(rx, ry, rz);
  return m;
}
export function torus(g, col, x, y, z, R, r, o = {}) {
  const geo = new THREE.TorusGeometry(R, r, Math.max(6, Math.round((o.seg || 16) / 2)), o.seg || 20, o.arc || Math.PI * 2);
  geo.rotateX(Math.PI / 2);   // lying flat, like a ring on a table
  return part(g, geo, col, x, y, z, o);
}
export function lathe(g, col, x, y, z, pts, o = {}) {
  const geo = new THREE.LatheGeometry(pts.map(([r, yy]) => new THREE.Vector2(Math.max(0.0005, r), yy)), o.seg || 18);
  return part(g, geo, col, x, y, z, o);
}
export function tube(g, col, pts, r, o = {}) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)), !!o.closed);
  const geo = new THREE.TubeGeometry(curve, o.steps || Math.max(8, pts.length * 6), r, o.seg || 8, !!o.closed);
  return part(g, geo, col, 0, 0, 0, o);
}
export function slab(g, col, x, y, z, pts, depth, o = {}) {
  const s = new THREE.Shape(pts.map(([px, py]) => new THREE.Vector2(px, py)));
  for (const hole of o.holes || []) s.holes.push(new THREE.Path(hole.map(([px, py]) => new THREE.Vector2(px, py))));
  const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: o.seg || 8 });
  geo.translate(0, 0, -depth / 2);
  return part(g, geo, col, x, y, z, o);
}
// points round a circle, for slab outlines: n points of radius r about (cx, cy)
export function ring(n, r, cx = 0, cy = 0, a0 = 0) {
  return Array.from({ length: n }, (_, i) => [cx + Math.cos(a0 + (i / n) * Math.PI * 2) * r, cy + Math.sin(a0 + (i / n) * Math.PI * 2) * r]);
}
// a star outline (for slab): n points, outer radius R, inner r
export function starPts(n, R, r, cx = 0, cy = 0) {
  return Array.from({ length: n * 2 }, (_, i) => {
    const a = Math.PI / 2 + (i / (n * 2)) * Math.PI * 2, k = i % 2 ? r : R;
    return [cx + Math.cos(a) * k, cy + Math.sin(a) * k];
  });
}
// lighter or darker by k (-1..1 of lightness)
export function shade(hex, k) { const c = new THREE.Color(hex); c.offsetHSL(0, 0, k); return '#' + c.getHexString(); }
