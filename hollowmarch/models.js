/* Hollowmarch: every building on the board, built in code from boxes, cylinders and cones
   (no image files). One cell is 1 unit; a building stands on y = 0, centred on its cell, its
   front facing +z (towards the camera). The monsters and knights are in monsters.js.

     makeBuilding(type, { lvl, mask })   a THREE.Group; `mask` is which neighbours are walls
                                         (1 north, 2 east, 4 south, 8 west), for walls that join
     makeGate(dir)                       the road's way in, its arch across a road running
                                         'n' (north-south) or 'w' (east-west)
     ghostOf(group)                      a see-through copy, for the build preview

   A group may carry userData.anim(t) (a flag, an orb, a forge's glow) and userData.aim (a
   turret the view turns towards whatever it last shot at). */

import * as THREE from 'three';

// ---------- constants ----------
export const PAL = {
  stone: '#b9b2a4', stone2: '#a39b8c', stoneDark: '#7a7368', slate: '#4f5a6b', slate2: '#5d6a7d',
  timber: '#6d4a2c', timberLight: '#8a5f38', plaster: '#eadfc4', plaster2: '#ddd0b0',
  thatch: '#c9a25a', thatch2: '#b48d48', roofRed: '#b5453c', roofRed2: '#9c3a32',
  gold: '#ffc85c', blue: '#3c5fa0', iron: '#4a4d54', steel: '#98a1ad',
  soil: '#6b4a2e', soil2: '#5b3e26', crop: '#7cae43', wheat: '#e0c15a', hay: '#d9b95c',
  glow: '#ffb85a', forge: '#ff7a2a', magic: '#b69cff', glass: '#8fb6e8', cream: '#f2ead6',
};

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const CYL8 = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
const CONE = new THREE.ConeGeometry(0.5, 1, 12);
const CONE4 = new THREE.ConeGeometry(0.5, 1, 4);
const SPH = new THREE.SphereGeometry(0.5, 12, 10);
const BOWG = new THREE.TorusGeometry(0.06, 0.008, 4, 10, Math.PI);
const CONE7 = new THREE.ConeGeometry(0.5, 1, 7);
const ICO = new THREE.IcosahedronGeometry(0.5, 0);
const DODE = new THREE.DodecahedronGeometry(0.5, 0);
// a gable roof: a triangle (1 wide, 1 high, its ridge along z) pushed 1 deep
const PRISM = (() => {
  const g = new THREE.BufferGeometry();
  const a = [-0.5, 0, -0.5], b = [0.5, 0, -0.5], c = [0, 1, -0.5];
  const d = [-0.5, 0, 0.5], e = [0.5, 0, 0.5], f = [0, 1, 0.5];
  const tri = [a, c, b, d, e, f, a, d, f, a, f, c, b, c, f, b, f, e, a, b, e, a, e, d];
  g.setAttribute('position', new THREE.Float32BufferAttribute(tri.flat(), 3));
  g.computeVertexNormals();
  return g;
})();

const mats = new Map();
export function mat(color, extra) {
  const key = color + (extra ? JSON.stringify(extra) : '');
  if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, flatShading: true, ...(extra || {}) }));
  return mats.get(key);
}
const lit = (color, k = 1.4) => mat(color, { emissive: color, emissiveIntensity: k });

function part(g, geo, m, x, y, z, sx, sy, sz) {
  const mesh = new THREE.Mesh(geo, typeof m === 'string' ? mat(m) : m);
  mesh.position.set(x, y, z); mesh.scale.set(sx, sy, sz);
  mesh.castShadow = true; mesh.receiveShadow = true;
  g.add(mesh);
  return mesh;
}
// boxes and cylinders by their base, so y is where they stand
const box = (g, m, x, y, z, sx, sy, sz) => part(g, BOX, m, x, y + sy / 2, z, sx, sy, sz);
const cyl = (g, m, x, y, z, r, h, geo = CYL) => part(g, geo, m, x, y + h / 2, z, r * 2, h, r * 2);
const cone = (g, m, x, y, z, r, h, geo = CONE) => part(g, geo, m, x, y + h / 2, z, r * 2, h, r * 2);
const roof = (g, m, x, y, z, w, h, d) => part(g, PRISM, m, x, y, z, w, h, d);

// a ring of merlons round a square top (w x d) or a round one (r)
function crenelSquare(g, m, y, w, d, n = 3, s = 0.07) {
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : -0.5 + i / (n - 1);
    box(g, m, t * (w - s), y, -d / 2 + s / 2, s, s, s);
    box(g, m, t * (w - s), y, d / 2 - s / 2, s, s, s);
    if (i > 0 && i < n - 1) {
      box(g, m, -w / 2 + s / 2, y, t * (d - s), s, s, s);
      box(g, m, w / 2 - s / 2, y, t * (d - s), s, s, s);
    }
  }
}
function crenelRound(g, m, x, y, z, r, n = 8, s = 0.06) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    box(g, m, x + Math.cos(a) * (r - s / 2), y, z + Math.sin(a) * (r - s / 2), s, s, s);
  }
}
// a pennant that waves: the cloth swings on its pole
function flag(g, x, y, z, color, h = 0.32, w = 0.16) {
  cyl(g, PAL.timber, x, y, z, 0.012, h, CYL8);
  const cloth = new THREE.Group();
  cloth.position.set(x, y + h - 0.06, z);
  box(cloth, color, w / 2, -0.04, 0, w, 0.09, 0.01);
  g.add(cloth);
  return cloth;
}
function windowLit(g, x, y, z, w = 0.07, h = 0.08, axis = 'z') {
  const m = lit(PAL.glow, 0.9);
  return axis === 'z' ? box(g, m, x, y, z, w, h, 0.012) : box(g, m, x, y, z, 0.012, h, w);
}
function addAnim(g, f) {
  const prev = g.userData.anim;
  g.userData.anim = prev ? (t) => { prev(t); f(t); } : f;
}
const waveFlag = (g, cloth, phase = 0) => addAnim(g, (t) => { cloth.rotation.y = Math.sin(t * 2.2 + phase) * 0.35; });

// ---------------------------------------------------------------------------
// The buildings
// ---------------------------------------------------------------------------
const BUILDERS = {
  castle(g, { lvl = 1 } = {}) {
    // Each level the keep is raised adds a course of stone to the keep and its turrets, and
    // another banner on the curtain wall.
    const S = PAL.stone, D = PAL.stone2;
    const up = (lvl - 1) * 0.16;
    // the curtain wall and its yard
    box(g, D, 0, 0, 0, 0.9, 0.34 + up * 0.4, 0.9);
    crenelSquare(g, S, 0.34 + up * 0.4, 0.9, 0.9, 5, 0.08);
    // the keep itself, a darker string course at each level
    const kh = 0.62 + up;
    box(g, S, -0.06, 0.34, -0.06, 0.52, kh, 0.52);
    for (let k = 1; k < lvl; k++) box(g, D, -0.06, 0.34 + 0.62 + (k - 1) * 0.16, -0.06, 0.54, 0.03, 0.54);
    crenelSquare(g, D, 0.34 + kh, 0.52, 0.52, 4, 0.08);
    box(g, PAL.stoneDark, -0.06, 0.4, 0.205, 0.09, 0.14, 0.01);
    for (let k = 0; k < lvl; k++) {
      windowLit(g, -0.06, 0.66 + k * 0.16, 0.205, 0.07, 0.1);
      windowLit(g, 0.205, 0.66 + k * 0.16, -0.06, 0.07, 0.1, 'x');
    }
    // corner turrets with slate hats
    for (const [x, z] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) {
      cyl(g, S, x, 0, z, 0.11 + (lvl - 1) * 0.01, 0.56 + up * 0.6);
      cone(g, PAL.slate, x, 0.56 + up * 0.6, z, 0.14 + (lvl - 1) * 0.01, 0.24);
    }
    // the gate in the front wall
    box(g, PAL.timber, 0, 0, 0.452, 0.18, 0.22, 0.012);
    box(g, PAL.iron, 0, 0.2, 0.455, 0.2, 0.03, 0.012);
    const cloth = flag(g, -0.06, 0.34 + kh + 0.08, -0.06, PAL.gold, 0.36, 0.2);
    waveFlag(g, cloth);
    // a red banner on the curtain wall for each level above the first
    for (let k = 1; k < lvl; k++) {
      const c2 = flag(g, -0.42 + k * 0.2, 0.42 + up * 0.4, 0.42, '#b33a44', 0.26, 0.1);
      waveFlag(g, c2, k);
    }
  },

  wall(g, { mask = 0 } = {}) {
    const S = PAL.stone, D = PAL.stone2;
    const H = 0.36, T = 0.3;
    box(g, D, 0, 0, 0, T + 0.04, H + 0.06, T + 0.04);
    box(g, S, 0, H + 0.06, 0, 0.1, 0.07, 0.1);
    const arms = [[1, 0, -1], [2, 1, 0], [4, 0, 1], [8, -1, 0]].filter(([b]) => mask & b);
    // a wall on its own lies east-west, as a stretch of curtain wall would
    const go = arms.length ? arms : [[2, 1, 0], [8, -1, 0]];
    for (const [, dx, dz] of go) {
      const len = 0.5;
      const cx = dx * len / 2, cz = dz * len / 2;
      const sx = dx ? len : T, sz = dz ? len : T;
      box(g, S, cx, 0, cz, sx, H, sz);
      // the walk's merlons, along the outer edge
      for (let k = 0; k < 2; k++) {
        const t = 0.14 + k * 0.22;
        box(g, D, dx * t + (dz ? -T / 2 + 0.035 : 0), H, dz * t + (dx ? -T / 2 + 0.035 : 0), 0.07, 0.07, 0.07);
        box(g, D, dx * t + (dz ? T / 2 - 0.035 : 0), H, dz * t + (dx ? T / 2 - 0.035 : 0), 0.07, 0.07, 0.07);
      }
    }
  },

  tower(g) {
    const S = PAL.stone, D = PAL.stone2;
    cyl(g, D, 0, 0, 0, 0.3, 0.1);
    cyl(g, S, 0, 0.1, 0, 0.25, 0.68);
    cyl(g, D, 0, 0.78, 0, 0.3, 0.06);
    crenelRound(g, S, 0, 0.84, 0, 0.3, 8, 0.07);
    box(g, PAL.stoneDark, 0, 0.3, 0.245, 0.04, 0.12, 0.012);
    box(g, PAL.stoneDark, 0.245, 0.5, 0, 0.012, 0.12, 0.04);
    box(g, PAL.timber, 0, 0.1, 0.25, 0.12, 0.17, 0.012);
    // an archer on the walk, turned to whatever the tower shot at last
    const aim = new THREE.Group();
    aim.position.set(0, 0.84, 0);
    cyl(aim, PAL.blue, 0, 0, 0, 0.05, 0.12, CYL8);
    part(aim, SPH, '#e9c9a4', 0, 0.16, 0, 0.07, 0.07, 0.07);
    part(aim, SPH, PAL.steel, 0, 0.18, 0, 0.075, 0.04, 0.075);
    const bow = part(aim, BOWG, PAL.timber, 0.07, 0.1, 0, 1, 1, 1);
    bow.rotation.z = -Math.PI / 2;
    g.add(aim);
    g.userData.aim = aim;
    const cloth = flag(g, -0.2, 0.84, -0.2, PAL.blue, 0.26, 0.13);
    waveFlag(g, cloth, 1.3);
  },

  barracks(g, { lvl = 1 } = {}) {
    box(g, PAL.stone2, 0, 0, 0, 0.78, 0.08, 0.52);
    box(g, PAL.plaster, 0, 0.08, 0, 0.74, 0.26, 0.46);
    for (const x of [-0.37, -0.12, 0.12, 0.37]) box(g, PAL.timber, x, 0.08, 0.232, 0.035, 0.26, 0.012);
    box(g, PAL.timber, 0, 0.32, 0.232, 0.76, 0.035, 0.012);
    roof(g, PAL.roofRed, 0, 0.34, 0, 0.56, 0.24, 0.84).rotation.y = Math.PI / 2;
    box(g, PAL.timber, 0, 0.08, 0.234, 0.12, 0.17, 0.012);
    windowLit(g, -0.24, 0.2, 0.236);
    windowLit(g, 0.24, 0.2, 0.236);
    // a weapon rack by the door
    box(g, PAL.timber, 0.3, 0, 0.32, 0.18, 0.02, 0.04);
    for (const x of [0.24, 0.3, 0.36]) box(g, PAL.steel, x, 0.02, 0.32, 0.012, 0.16, 0.012);
    // one banner for each level
    for (let i = 0; i < lvl; i++) {
      const cloth = flag(g, -0.3 + i * 0.12, 0.34, 0.3, '#b33a44', 0.34, 0.11);
      waveFlag(g, cloth, i * 0.9);
    }
  },

  smithy(g) {
    box(g, PAL.stone2, 0, 0, -0.06, 0.6, 0.3, 0.42);
    roof(g, PAL.slate, 0, 0.3, -0.06, 0.66, 0.2, 0.48);
    // the chimney, and the forge's mouth glowing under the lean-to
    box(g, PAL.stoneDark, 0.2, 0.3, -0.12, 0.12, 0.34, 0.12);
    const ember = box(g, lit(PAL.forge, 1.6), -0.12, 0.04, 0.152, 0.16, 0.1, 0.012);
    box(g, PAL.timber, -0.12, 0, 0.22, 0.4, 0.02, 0.16);
    for (const x of [-0.3, 0.06]) box(g, PAL.timber, x, 0, 0.29, 0.025, 0.24, 0.025);
    box(g, PAL.timber, -0.12, 0.24, 0.2, 0.44, 0.02, 0.22).rotation.x = 0.25;
    // the anvil
    box(g, PAL.iron, 0.2, 0, 0.26, 0.08, 0.08, 0.06);
    box(g, PAL.iron, 0.2, 0.08, 0.26, 0.16, 0.04, 0.07);
    const em = ember.material;
    addAnim(g, (t) => { em.emissiveIntensity = 1.3 + Math.sin(t * 7) * 0.3 + Math.sin(t * 13) * 0.15; });
  },

  ballista(g) {
    // a timber platform, and a turret on it that turns to its target
    box(g, PAL.stone2, 0, 0, 0, 0.6, 0.12, 0.6);
    box(g, PAL.timber, 0, 0.12, 0, 0.5, 0.04, 0.5);
    const aim = new THREE.Group();
    aim.position.set(0, 0.16, 0);
    cyl(aim, PAL.timber, 0, 0, 0, 0.06, 0.12, CYL8);
    box(aim, PAL.timberLight, 0.04, 0.12, 0, 0.5, 0.05, 0.08);
    // the bow arms swept back, and their string
    for (const s of [-1, 1]) {
      const arm = box(aim, PAL.timber, 0.16, 0.15, s * 0.14, 0.04, 0.035, 0.28);
      arm.rotation.y = s * 0.45;
    }
    box(aim, '#e6dcc4', -0.02, 0.165, 0, 0.006, 0.006, 0.44);
    // the bolt, iron head forward
    box(aim, PAL.timberLight, 0.08, 0.17, 0, 0.36, 0.022, 0.022);
    const head = part(aim, CONE4, PAL.steel, 0.28, 0.18, 0, 0.05, 0.09, 0.05);
    head.rotation.z = -Math.PI / 2;
    g.add(aim);
    g.userData.aim = aim;
  },

  mage(g) {
    cyl(g, PAL.stone2, 0, 0, 0, 0.22, 0.08);
    cyl(g, '#a9a2b8', 0, 0.08, 0, 0.17, 0.66);
    cyl(g, '#8e86a3', 0, 0.74, 0, 0.21, 0.05);
    cone(g, '#5b4a9a', 0, 0.79, 0, 0.22, 0.42);
    windowLit(g, 0, 0.42, 0.172, 0.05, 0.1).material = lit(PAL.magic, 1.1);
    box(g, PAL.timber, 0, 0.08, 0.172, 0.09, 0.14, 0.012);
    // the orb that floats over the spire
    const orb = part(g, SPH, lit(PAL.magic, 1.8), 0, 1.32, 0, 0.12, 0.12, 0.12);
    orb.castShadow = false;
    addAnim(g, (t) => { orb.position.y = 1.32 + Math.sin(t * 2.1) * 0.04; orb.rotation.y = t; });
    g.userData.aim = null;
  },

  chapel(g) {
    box(g, PAL.stone2, 0, 0, 0.02, 0.44, 0.06, 0.66);
    box(g, PAL.cream, 0, 0.06, 0.04, 0.4, 0.26, 0.5);
    roof(g, PAL.roofRed, 0, 0.32, 0.04, 0.48, 0.22, 0.54);
    // the bell tower in front, with its cross
    box(g, PAL.cream, 0, 0.06, -0.26, 0.2, 0.52, 0.2);
    cone(g, PAL.roofRed2, 0, 0.58, -0.26, 0.16, 0.24, CONE4).rotation.y = Math.PI / 4;
    box(g, PAL.gold, 0, 0.82, -0.26, 0.016, 0.12, 0.016);
    box(g, PAL.gold, 0, 0.88, -0.26, 0.07, 0.016, 0.016);
    box(g, PAL.iron, 0, 0.36, -0.155, 0.06, 0.08, 0.012);
    box(g, PAL.timber, 0, 0.06, 0.292, 0.1, 0.16, 0.012);
    windowLit(g, 0, 0.26, 0.292, 0.08, 0.04).material = lit(PAL.glass, 1.0);
    windowLit(g, 0.202, 0.18, 0.06, 0.06, 0.1, 'x').material = lit(PAL.glass, 1.0);
    windowLit(g, -0.202, 0.18, 0.06, 0.06, 0.1, 'x').material = lit(PAL.glass, 1.0);
  },
};

export function makeBuilding(type, opts = {}) {
  const g = new THREE.Group();
  g.name = type;
  if (BUILDERS[type]) BUILDERS[type](g, opts);
  return g;
}

// The road's way in: two stone posts and a timber lintel with the road between them.
export function makeGate(dir = 'n') {
  const g = new THREE.Group();
  g.name = 'gate';
  const inner = new THREE.Group();
  for (const s of [-1, 1]) {
    box(inner, PAL.stone2, s * 0.36, 0, 0, 0.16, 0.52, 0.18);
    box(inner, PAL.stone, s * 0.36, 0.52, 0, 0.2, 0.06, 0.22);
    cone(inner, PAL.slate, s * 0.36, 0.58, 0, 0.13, 0.16, CONE4).rotation.y = Math.PI / 4;
  }
  box(inner, PAL.timber, 0, 0.42, 0, 0.6, 0.07, 0.08);
  const board = box(inner, PAL.timberLight, 0, 0.27, 0.05, 0.3, 0.1, 0.02);
  board.rotation.x = -0.05;
  box(inner, '#3b2a1a', 0, 0.3, 0.062, 0.2, 0.015, 0.004);
  for (const s of [-1, 1]) box(inner, PAL.iron, s * 0.1, 0.32, 0.045, 0.006, 0.1, 0.006);
  // a lantern on each post
  for (const s of [-1, 1]) part(inner, SPH, lit(PAL.glow, 1.6), s * 0.36, 0.46, 0.12, 0.05, 0.06, 0.05);
  if (dir === 'w') inner.rotation.y = Math.PI / 2;
  g.add(inner);
  return g;
}

// A see-through copy for the build preview. Its materials are its own, so the real ones keep
// their colour.
export function ghostOf(src) {
  const g = src.clone(true);
  const memo = new Map();
  g.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = false;
    if (!memo.has(o.material)) {
      const m = o.material.clone();
      m.transparent = true; m.opacity = 0.5; m.depthWrite = false;
      m.emissive = new THREE.Color(PAL.gold); m.emissiveIntensity = 0.25;
      memo.set(o.material, m);
    }
    o.material = memo.get(o.material);
  });
  return g;
}

// A pine for the slab's edge: two or three stacked cones on a stub of trunk.
export function makeTree(k = 0.5, kind = 'pine') {
  const g = new THREE.Group();
  if (kind === 'pine') {
    cyl(g, PAL.timber, 0, 0, 0, 0.035, 0.12, CYL8);
    const greens = ['#2f5a36', '#376a3c', '#2b5232'];
    const n = 3;
    for (let i = 0; i < n; i++) cone(g, greens[(i + Math.floor(k * 3)) % 3], 0, 0.1 + i * 0.13, 0, 0.2 - i * 0.045, 0.26, CONE7);
  } else {
    cyl(g, PAL.timber, 0, 0, 0, 0.04, 0.18, CYL8);
    part(g, ICO, k > 0.5 ? '#4f7a3a' : '#5d8a40', 0, 0.3, 0, 0.32, 0.28, 0.32);
  }
  return g;
}
export function makeRock(k = 0.5) {
  const g = new THREE.Group();
  const r = part(g, DODE, k > 0.5 ? '#8b877e' : '#7b776e', 0, 0.04, 0, 0.16 + k * 0.08, 0.1 + k * 0.05, 0.14 + k * 0.06);
  r.rotation.y = k * 6;
  return g;
}

// The demolish piece: a mason's mallet lying across a few broken stones.
export function makeMallet() {
  const g = new THREE.Group();
  for (const [x, z, s] of [[-0.12, 0.08, 0.1], [0.1, 0.12, 0.08], [0.02, -0.12, 0.09]]) {
    const r = part(g, DODE, PAL.stone2, x, s / 2, z, s, s * 0.8, s);
    r.rotation.y = x * 9;
  }
  const m = new THREE.Group();
  box(m, PAL.timberLight, 0, -0.02, 0, 0.05, 0.5, 0.05);
  box(m, PAL.steel, 0, 0.36, 0, 0.24, 0.11, 0.11);
  m.position.set(0, 0.16, 0);
  m.rotation.z = -0.9;
  g.add(m);
  return g;
}

// A gold coin, for the purse on the table.
const COIN = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
export function makeCoin() {
  const c = new THREE.Mesh(COIN, mat(PAL.gold, { metalness: 0.6, roughness: 0.35, emissive: '#5a3c00', emissiveIntensity: 0.4 }));
  c.scale.set(0.26, 0.035, 0.26);
  c.castShadow = c.receiveShadow = true;
  return c;
}
