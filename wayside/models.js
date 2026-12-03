/* Wayside: the buildings, the people and the lookout hill, as solid low-poly shapes. Everything
   else on the land is a flat cut-out. A cottage, a shed, a mine, a tent, a well, a shrine and a
   lighthouse fill their square with walls and roofs; a lookout hill is a grassy mound you walk up
   (hillHeight says how high you are on it); and every person is a little figure of blocks built
   from their colours in sprites.js (PEOPLE), who turns to look at you and swings their arms and
   legs when they walk.

   They stay pixel art. Every face is a canvas painted in code at sixteen pixels to the square
   (the same density as the ground), in the PAL letters from sprites.js, with a one-pixel black
   outline the way the sprites have one, and drawn nearest-neighbour. The colours follow each
   building's own sprite: a red-tiled cottage with a sandy plaster front, a dark plank shed, a
   grey stone mine mouth, a red-and-white lighthouse.

   Faces are one-sided, so standing on a building's square (inside it) you see out through its
   walls instead of into the back of them. Doors face west, the way you usually come at them;
   the cottage's faces east, the way you leave home. One world unit is one square; a model
   stands on y = 0 centred on the origin, and scene.js puts it on its square. */

import * as THREE from 'three';

// ---------- constants ----------
const PX = 16;                   // texture pixels per world unit
const U = 0.046;                 // a person is built in sprite pixels: this many world units each
export const HILL_H = 0.36, HILL_TOP = 0.16;   // the lookout hill: its height, and its flat top's radius

// How far up the lookout hill you stand, dx and dz from the middle of its square: flat on top,
// a straight slope down to the ground half a square out, matching the eight-sided mound.
export function hillHeight(dx, dz) {
  const r = Math.hypot(dx, dz);
  if (r <= HILL_TOP) return HILL_H;
  return HILL_H * Math.max(0, (0.5 - r) / (0.5 - HILL_TOP));
}

const hash = (a, b, k) => {
  let h = (a * 374761393 + b * 668265263 + k * 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

// ---------- what a face is made of ----------
// Each returns a PAL letter for the pixel at (x, y), y counted down from the top of the face.
const PATTERN = {
  plaster: (x, y) => (hash(x, y, 1) < 0.06 ? 'T' : 't'),
  planks: (x, y) => (x % 4 === 3 ? 'B' : hash(x >> 2, y, 2) < 0.04 ? 'B' : 'b'),
  darkplanks: (x, y) => (x % 4 === 3 ? 'K' : hash(x >> 2, y, 3) < 0.05 ? 'b' : 'B'),
  roof: (x, y) => { const row = Math.floor(y / 3); return y % 3 === 2 || (x + (row % 2) * 2) % 4 === 0 ? 'R' : 'r'; },
  stone: (x, y) => {
    const row = Math.floor(y / 4);
    if (y % 4 === 3 || (x + (row % 2) * 3) % 6 === 5) return 'z';
    return hash(x, y, 4) < 0.12 ? 's' : 'S';
  },
  palestone: (x, y) => {
    const row = Math.floor(y / 4);
    if (y % 4 === 3 || (x + (row % 2) * 3) % 6 === 5) return 'S';
    return hash(x, y, 5) < 0.1 ? 'l' : 's';
  },
  sand: (x, y) => (hash(x, y, 6) < 0.15 ? 'T' : 't'),
  canvas: (x) => (x % 4 === 0 ? 'R' : 'r'),
  oldcanvas: (x) => (x % 4 === 0 ? 'S' : 'a'),
  bands: (x, y) => (Math.floor(y / 4) % 2 ? 'r' : 'W'),
  water: (x, y) => (hash(x, y, 7) < 0.15 ? 'u' : 'w'),
  grass: (x, y) => { const h = hash(x, y, 8); return h < 0.08 ? 'G' : h < 0.2 ? 'd' : 'g'; },
  black: () => 'K',
};

export function createModels(PAL, PEOPLE) {
  const mats = new Map();
  // A face: W x H world units of `pattern`, with whatever `marks` paints over it (doors,
  // windows), and an outline unless asked not to.
  function face(key, w, h, pattern, marks, outline = true) {
    const k = `${key}|${w}|${h}`;
    if (mats.has(k)) return mats.get(k);
    const W = Math.max(2, Math.round(w * PX)), H = Math.max(2, Math.round(h * PX));
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const at = (x, y, ch) => { ctx.fillStyle = PAL[ch]; ctx.fillRect(x, y, 1, 1); };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) at(x, y, PATTERN[pattern](x, y, W, H));
    const rect = (x, y, rw, rh, ch) => { ctx.fillStyle = PAL[ch]; ctx.fillRect(Math.round(x), Math.round(y), rw, rh); };
    if (marks) marks(rect, W, H);
    if (outline) { ctx.fillStyle = PAL.K; ctx.fillRect(0, 0, W, 1); ctx.fillRect(0, H - 1, W, 1); ctx.fillRect(0, 0, 1, H); ctx.fillRect(W - 1, 0, 1, H); }
    const t = new THREE.CanvasTexture(c);
    t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.MeshBasicMaterial({ map: t });
    mats.set(k, m);
    return m;
  }

  // ---------- marks painted onto faces ----------
  // a door, centred, standing on the bottom edge
  const door = (fill, frame = 'K', knob = 'y') => (rect, W, H) => {
    const dw = 5, dh = Math.min(H - 2, 8), x = Math.floor((W - dw) / 2), y = H - dh;
    rect(x - 1, y - 1, dw + 2, dh + 1, frame);
    rect(x, y, dw, dh, fill);
    if (knob) rect(x + dw - 2, y + Math.floor(dh / 2), 1, 1, knob);
  };
  const windows = (n, glass = 'u') => (rect, W, H) => {
    for (let i = 0; i < n; i++) {
      const x = Math.round((W * (i + 1)) / (n + 1)) - 2, y = Math.max(1, Math.round(H * 0.25));
      rect(x - 1, y - 1, 5, 5, 'K'); rect(x, y, 3, 3, glass); rect(x + 1, y, 1, 3, 'K'); rect(x, y + 1, 3, 1, 'K');
    }
  };
  const both = (...fns) => (rect, W, H) => fns.forEach((f) => f(rect, W, H));

  // ---------- shapes ----------
  // A solid from triangles and quads, each face turned to face out from `centre`. Points are
  // [x, y, z]; uv per point; group picks the material.
  function solid(faces, centre) {
    const pos = [], uv = [], groups = [];
    const c = new THREE.Vector3(...centre);
    const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), n = new THREE.Vector3(), m = new THREE.Vector3();
    let start = 0;
    for (const f of faces) {
      const tris = f.pts.length === 4 ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 2]];
      for (let [i, j, k] of tris) {
        A.set(...f.pts[i]); B.set(...f.pts[j]); C.set(...f.pts[k]);
        n.subVectors(B, A).cross(m.subVectors(C, A));
        const mid = new THREE.Vector3().add(A).add(B).add(C).divideScalar(3).sub(c);
        if (n.dot(mid) < 0) [j, k] = [k, j];
        for (const q of [i, j, k]) { pos.push(...f.pts[q]); uv.push(...f.uv[q]); }
      }
      const count = tris.length * 3;
      groups.push([start, count, f.group]);
      start += count;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    for (const [s, cnt, gi] of groups) g.addGroup(s, cnt, gi);
    return g;
  }
  // A pitched roof: the ridge runs east-west (along x) at height h, the eaves `span` apart
  // north to south. Materials: [slopes, west gable, east gable].
  function gable(len, span, h) {
    const x0 = -len / 2, x1 = len / 2, z0 = -span / 2, z1 = span / 2;
    return solid([
      { pts: [[x0, 0, z0], [x1, 0, z0], [x1, h, 0], [x0, h, 0]], uv: [[0, 0], [1, 0], [1, 1], [0, 1]], group: 0 },
      { pts: [[x0, 0, z1], [x1, 0, z1], [x1, h, 0], [x0, h, 0]], uv: [[0, 0], [1, 0], [1, 1], [0, 1]], group: 0 },
      { pts: [[x0, 0, z1], [x0, 0, z0], [x0, h, 0]], uv: [[0, 0], [1, 0], [0.5, 1]], group: 1 },
      { pts: [[x1, 0, z0], [x1, 0, z1], [x1, h, 0]], uv: [[0, 0], [1, 0], [0.5, 1]], group: 2 },
    ], [0, h / 3, 0]);
  }
  // a square-based pyramid, side `s`, height h
  function pyramid(s, h) {
    const a = s / 2, top = [0, h, 0];
    const corners = [[-a, 0, -a], [a, 0, -a], [a, 0, a], [-a, 0, a]];
    return solid(corners.map((p, i) => ({ pts: [p, corners[(i + 1) % 4], top], uv: [[0, 0], [1, 0], [0.5, 1]], group: 0 })), [0, h / 4, 0]);
  }
  const slope = (span, h) => Math.hypot(span / 2, h);

  function mesh(geo, mat, x = 0, y = 0, z = 0) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    return m;
  }
  // a box standing on y = 0; faces given as { e, w, n, s, top } materials
  function box(sx, sy, sz, f) {
    const g = new THREE.BoxGeometry(sx, sy, sz).translate(0, sy / 2, 0);
    return new THREE.Mesh(g, [f.e, f.w, f.top, f.top, f.s, f.n]);
  }
  // a round thing: radius at the top and bottom, height, sides; its wall is `pattern` wrapped round
  function round(rt, rb, h, sides, key, pattern, outline = false) {
    const around = Math.PI * (rt + rb);
    return new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, sides).translate(0, h / 2, 0),
      [face(key, around, h, pattern, null, outline), face(key + '-top', rt * 2, rt * 2, pattern, null, false), face(key + '-top', rt * 2, rt * 2, pattern, null, false)]);
  }

  // ---------- the buildings ----------
  const BUILD = {
    home() {
      const g = new THREE.Group(), W = 0.9, H = 0.55;
      const wall = face('home-wall', W, H, 'plaster', windows(2));
      const front = face('home-front', W, H, 'plaster', both(door('b'), (rect, w) => { rect(2, 3, 3, 3, 'K'); rect(3, 4, 1, 1, 'u'); rect(w - 5, 3, 3, 3, 'K'); rect(w - 4, 4, 1, 1, 'u'); }));
      const back = face('home-back', W, H, 'plaster', windows(1));
      g.add(box(W, H, W, { e: front, w: back, n: wall, s: wall, top: wall }));
      const roofH = 0.42, span = 1.02;
      const roofMat = face('home-roof', 1.02, slope(span, roofH), 'roof');
      const end = face('home-gable', span, roofH, 'plaster', (rect, w, h) => { rect(w / 2 - 2, h * 0.45, 4, 3, 'K'); rect(w / 2 - 1, h * 0.45 + 1, 2, 1, 'u'); }, false);
      g.add(mesh(gable(1.02, span, roofH), [roofMat, end, end], 0, H, 0));
      const stone = face('chimney', 0.14, 0.3, 'stone');
      g.add(mesh(new THREE.BoxGeometry(0.14, 0.3, 0.14).translate(0, 0.15, 0), stone, -0.22, H + 0.15, -0.18));
      return g;
    },
    shed(empty) {
      const g = new THREE.Group(), W = 0.86, H = 0.5;
      const wall = face('shed-wall', W, H, 'planks');
      const front = face(`shed-front${empty ? '-open' : ''}`, W, H, 'planks', empty ? door('x', 'K', null) : door('B', 'K', 's'));
      g.add(box(W, H, W, { e: wall, w: front, n: wall, s: wall, top: wall }));
      const roofH = 0.3, span = 0.98;
      const roofMat = face('shed-roof', 0.98, slope(span, roofH), 'darkplanks');
      const end = face('shed-gable', span, roofH, 'planks', null, false);
      g.add(mesh(gable(0.98, span, roofH), [roofMat, end, end], 0, H, 0));
      return g;
    },
    mine(empty) {
      const g = new THREE.Group(), W = 0.94, H = 0.42;
      const rock = face('mine-rock', W, H, 'stone');
      const mouth = face(`mine-mouth${empty ? '-empty' : ''}`, W, H, 'stone', (rect, w, h) => {
        const x = Math.floor(w / 2) - 4;
        rect(x - 1, 0, 10, h, 'K'); rect(x, 1, 8, h - 1, 'b'); rect(x + 1, 2, 6, h - 2, 'x');
        if (!empty) rect(x + 3, h - 4, 1, 1, 'y');
      });
      g.add(box(W, H, W, { e: rock, w: mouth, n: rock, s: rock, top: rock }));
      const cap = pyramid(W, 0.36);
      cap.rotateY(0);
      g.add(mesh(cap, face('mine-cap', W, slope(W, 0.36), 'stone'), 0, H, 0));
      return g;
    },
    tent(empty) {
      const g = new THREE.Group();
      const h = 0.62, span = 0.92;
      const cloth = face(`tent-${empty ? 'old' : 'new'}`, 0.92, slope(span, h), empty ? 'oldcanvas' : 'canvas');
      const mouth = face(`tent-mouth-${empty ? 'old' : 'new'}`, span, h, empty ? 'oldcanvas' : 'canvas', (rect, w, hh) => {
        for (let y = 2; y < hh; y++) { const half = Math.floor((y - 2) * 0.4); rect(w / 2 - half, y, half * 2 + 1, 1, empty ? 'z' : 'x'); }
      }, false);
      const back = face(`tent-back-${empty ? 'old' : 'new'}`, span, h, empty ? 'oldcanvas' : 'canvas', null, false);
      g.add(mesh(gable(0.92, span, h), [cloth, mouth, back]));
      return g;
    },
    well() {
      const g = new THREE.Group();
      g.add(round(0.36, 0.38, 0.3, 8, 'well-wall', 'stone'));
      const water = new THREE.Mesh(new THREE.CircleGeometry(0.3, 8).rotateX(-Math.PI / 2), face('well-water', 0.6, 0.6, 'water', null, false));
      water.position.y = 0.28;
      g.add(water);
      const post = face('well-post', 0.05, 0.62, 'planks', null, false);
      for (const z of [-0.33, 0.33]) g.add(mesh(new THREE.BoxGeometry(0.05, 0.62, 0.05).translate(0, 0.31, 0), post, 0, 0.0, z));
      const roofMat = face('well-roof', 0.42, slope(0.86, 0.22), 'darkplanks');
      const end = face('well-gable', 0.86, 0.22, 'planks', null, false);
      const roof = gable(0.42, 0.86, 0.22);
      roof.rotateY(Math.PI / 2);                     // the posts stand north and south, so the ridge does too
      g.add(mesh(roof, [roofMat, end, end], 0, 0.62, 0));
      return g;
    },
    shrine() {
      const g = new THREE.Group();
      const plinth = face('shrine-plinth', 0.94, 0.1, 'stone');
      g.add(box(0.94, 0.1, 0.94, { e: plinth, w: plinth, n: plinth, s: plinth, top: face('shrine-plinth-top', 0.94, 0.94, 'stone', null, true) }));
      const side = face('shrine-side', 0.46, 0.5, 'palestone', (rect, w, h) => { rect(w / 2 - 2, 2, 4, 5, 'K'); rect(w / 2 - 1, 3, 2, 4, 'p'); rect(w / 2 - 1, 3, 1, 1, 'P'); });
      const b = box(0.46, 0.5, 0.46, { e: side, w: side, n: side, s: side, top: side });
      b.position.y = 0.1;
      g.add(b);
      g.add(mesh(pyramid(0.56, 0.22), face('shrine-cap', 0.56, slope(0.56, 0.22), 'stone'), 0, 0.6, 0));
      const flame = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.06).translate(0, 0.05, 0), new THREE.MeshBasicMaterial({ color: PAL.y, fog: false }));
      flame.position.y = 0.82;
      g.add(flame);
      return g;
    },
    lighthouse(dark) {
      const g = new THREE.Group();
      const base = face('lh-base', 0.96, 0.12, 'palestone');
      g.add(box(0.96, 0.12, 0.96, { e: base, w: base, n: base, s: base, top: face('lh-base-top', 0.96, 0.96, 'sand', null, true) }));
      const tower = round(0.25, 0.38, 1.9, 8, 'lh-tower', 'bands');
      tower.position.y = 0.12;
      g.add(tower);
      const door = face('lh-door', 0.16, 0.26, 'black', (rect) => rect(1, 1, 1, 3, 'x'), false);
      g.add(mesh(new THREE.PlaneGeometry(0.16, 0.26).rotateY(-Math.PI / 2).translate(0, 0.13, 0), door, -0.385, 0.12, 0));
      const gallery = round(0.34, 0.34, 0.05, 8, 'lh-gallery', 'black');
      gallery.position.y = 2.02;
      g.add(gallery);
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.26, 8).translate(0, 0.13, 0),
        new THREE.MeshBasicMaterial({ color: dark ? PAL.z : PAL.y, fog: dark }));
      lamp.position.y = 2.07;
      g.add(lamp);
      g.add(mesh(new THREE.ConeGeometry(0.3, 0.26, 8).translate(0, 0.13, 0), face('lh-cap', 0.9, 0.3, 'roof', null, false), 0, 2.33, 0));
      return g;
    },
  };
  // ---------- the lookout hill ----------
  function hill() {
    const g = new THREE.Group();
    const side = (0.5 + HILL_TOP) * Math.PI;
    const mound = new THREE.Mesh(new THREE.CylinderGeometry(HILL_TOP, 0.5, HILL_H, 8).translate(0, HILL_H / 2, 0),
      [face('hill-side', side, Math.hypot(HILL_H, 0.5 - HILL_TOP), 'grass', null, false), face('hill-top', HILL_TOP * 2, HILL_TOP * 2, 'grass', null, false), face('hill-top', 0.3, 0.3, 'grass', null, false)]);
    mound.rotation.y = Math.PI / 8;              // a flat side, not a corner, toward each neighbour
    g.add(mound);
    const pole = new THREE.MeshBasicMaterial({ color: PAL.b });
    g.add(mesh(new THREE.BoxGeometry(0.025, 0.34, 0.025).translate(0, 0.17, 0), pole, 0.04, HILL_H, -0.04));
    const flag = new THREE.MeshBasicMaterial({ color: PAL.r });      // too small to paint: two pixels by three
    // a flag with a little thickness, so it shows from every side, flying across the road
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.1, 0.16).translate(0, 0, 0.08), flag);
    f.position.set(0.04, HILL_H + 0.28, -0.04);
    g.add(f);
    return g;
  }

  // ---------- people ----------
  // A face of a person, painted pixel by pixel: `at(x, y)` gives the PAL letter.
  function pix(key, W, H, at, outline) {
    if (mats.has(key)) return mats.get(key);
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const edge = outline && (x === 0 || y === 0 || x === W - 1 || y === H - 1);
      ctx.fillStyle = PAL[edge ? 'K' : at(x, y)];
      ctx.fillRect(x, y, 1, 1);
    }
    const t = new THREE.CanvasTexture(c);
    t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.MeshBasicMaterial({ map: t });
    mats.set(key, m);
    return m;
  }
  // a block w x h x d sprite pixels, hanging from (or standing on) its pivot
  function part(name, w, h, d, faces, hang) {
    const g = new THREE.BoxGeometry(w * U, h * U, d * U).translate(0, (hang ? -h / 2 : h / 2) * U, 0);
    const m = new THREE.Mesh(g, faces);
    m.name = name;
    return m;
  }
  const stick = (len, colour, w = 0.7) => new THREE.Mesh(new THREE.BoxGeometry(w * U, len * U, w * U).translate(0, len * U / 2, 0), new THREE.MeshBasicMaterial({ color: PAL[colour] }));
  const lump = (w, h, d, colour) => new THREE.Mesh(new THREE.BoxGeometry(w * U, h * U, d * U), new THREE.MeshBasicMaterial({ color: PAL[colour] }));
  // what they carry, in the hand it is carried in
  function held(kind) {
    const g = new THREE.Group();
    if (kind === 'rod') { const r = stick(12, 'b'); r.rotation.x = 0.5; g.add(r); }
    else if (kind === 'hammer') { g.add(stick(5, 'b')); const h = lump(3, 1.5, 1.5, 'z'); h.position.y = 5 * U; g.add(h); }
    else if (kind === 'axe') { g.add(stick(6, 'b')); const b = lump(0.6, 2.2, 1.8, 's'); b.position.set(0, 5 * U, 1 * U); g.add(b); }
    else if (kind === 'pick') { g.add(stick(6, 'b')); const h = lump(0.8, 0.8, 5, 's'); h.position.y = 6 * U; g.add(h); }
    else if (kind === 'staff') { const s2 = stick(13, 'b'); s2.position.y = -3 * U; g.add(s2); }
    else if (kind === 'wrench') { const w = lump(0.7, 3, 0.7, 's'); w.position.y = 1 * U; g.add(w); }
    else if (kind === 'basket') { const b = lump(3, 2, 2, 'T'); b.position.y = -1 * U; g.add(b); }
    return g;
  }
  function person(name) {
    const p = PEOPLE[name];
    const H = p.hat, C = p.cloth, L = p.legs, k = 'k';
    const g = new THREE.Group();
    // legs, pivoting at the hip
    const legMat = pix(`leg-${L}`, 2, 3, (x, y) => (y < 2 ? L : 'B'));
    for (const [nm, x] of [['legL', -1.5], ['legR', 1.5]]) {
      const leg = part(nm, 2, 3, 2, legMat, true);
      leg.position.set(x * U, 3 * U, 0);
      g.add(leg);
    }
    // body
    const body = pix(`body-${C}`, 6, 4, () => C, true);
    const side = pix(`bodyside-${C}`, 3, 4, () => C, true);
    const top = pix(`bodytop-${C}`, 6, 3, () => C, false);
    const b = part('body', 6, 4, 3, [side, side, top, top, body, body]);
    b.position.y = 3 * U;
    g.add(b);
    if (p.hold === 'pack') { const pk = lump(4, 4, 2, 'b'); pk.position.set(0, 5.5 * U, -2.5 * U); g.add(pk); }
    // arms, from the shoulder
    const armMat = pix(`arm-${C}`, 1, 4, (x, y) => (y < 3 ? C : k));
    for (const [nm, x] of [['armL', -3.5], ['armR', 3.5]]) {
      const arm = part(nm, 1, 4, 2, armMat, true);
      arm.position.set(x * U, 7 * U, 0);
      if (p.hold && p.hold !== 'pack' && (nm === 'armR') !== (p.hold === 'staff' || p.hold === 'basket')) {
        const h = held(p.hold);
        h.position.set(0, -4 * U, 0.6 * U);
        arm.add(h);
      }
      g.add(arm);
    }
    // the head: a hat on top, a face in front with two black eyes
    const front = pix(`face-${H}`, 6, 6, (x, y) => (y < 2 ? H : y === 3 && (x === 1 || x === 4) ? 'K' : k), false);
    const back = pix(`back-${H}`, 6, 6, (x, y) => (y < 4 ? H : k), false);
    const hside = pix(`hside-${H}`, 5, 6, (x, y) => (y < 2 || (y < 4 && x < 2) ? H : k), false);
    const htop = pix(`htop-${H}`, 6, 5, () => H, false);
    const head = part('head', 6, 6, 5, [hside, hside, htop, htop, front, back]);
    head.position.y = 7 * U;
    g.add(head);
    g.userData.person = true;
    return g;
  }

  // the sprite each card shows, to the building that stands for it
  const FOR = {
    home: () => BUILD.home(), shed: () => BUILD.shed(false), shedempty: () => BUILD.shed(true),
    mine: () => BUILD.mine(false), mineempty: () => BUILD.mine(true),
    tent: () => BUILD.tent(false), tentempty: () => BUILD.tent(true),
    well: () => BUILD.well(), shrine: () => BUILD.shrine(),
    lighthouse: () => BUILD.lighthouse(false), lighthousedark: () => BUILD.lighthouse(true),
    hill: () => hill(),
  };
  for (const name of Object.keys(PEOPLE)) FOR[name] = () => person(name);
  const made = new Map();
  return {
    has: (sprite) => !!FOR[sprite],
    // a fresh copy of the building (meshes are new, geometry and paint are shared)
    build(sprite) {
      if (!made.has(sprite)) made.set(sprite, FOR[sprite]());
      return made.get(sprite).clone();
    },
    isPerson: (sprite) => !!PEOPLE[sprite],
    // swing a person's arms and legs: `phase` runs on as they walk, `amount` 0 stands still
    pose(g, phase, amount) {
      const sw = Math.sin(phase) * 0.7 * amount;
      const legL = g.getObjectByName('legL'), legR = g.getObjectByName('legR');
      const armL = g.getObjectByName('armL'), armR = g.getObjectByName('armR');
      if (legL) legL.rotation.x = sw;
      if (legR) legR.rotation.x = -sw;
      if (armL) armL.rotation.x = -sw * 0.8;
      if (armR) armR.rotation.x = sw * 0.8;
    },
  };
}
