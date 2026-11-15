/* Creator Rooms: every mesh, built in code from boxes and cylinders.

   The castle is drawn from the sim's wall map (layout()): each boundary becomes a wall of
   staggered bricks with studs on top, with a hole for a doorway, a window or the gate.
   All the bricks of the castle share a handful of InstancedMeshes (a Batch), split into
   the knee-high rows and the rows above, so the view can cut a wall down to knee height
   by hiding that wall's upper instances. World units: a cell is 4, a storey 3; the plate
   runs from 0 to 48 on x and z, and the view shifts it to the middle. */

import * as THREE from 'three';
import { GRID, CELL, STOREY, WALL, DOOR, PILLAR } from './sim.js';
import { PIECES, footprint, DIRS } from './pieces.js';

// ---------- constants ----------
export const PAL = {
  sky: '#cfe3ef',
  plate: '#4f9a4a',
  wall: '#a7adb2',          // light bluish grey bricks
  trim: '#5d636a',          // dark grey posts, lintels, sills
  floor: '#d8bd84',         // tan tiles
  floor2: '#cdae70',
  mortar: '#7b8187',        // the core of a wall and the slab under a floor
  wood: '#7c3f2b',          // reddish brown: tables, benches, the portcullis
  iron: '#3a3d42',
  glass: '#7fb7d9',
  flame: '#ffc24a',
  cloth: '#b4372f',
  ghostOk: '#57c26a', ghostLoose: '#f0b53a', ghostBad: '#e2544a', ghostDel: '#e2544a',
  // the figure: our own little peg person
  skin: '#f1c8a0', tunic: '#5a4fa6', legs: '#6b4a32', belt: '#e1b440',
};
const BH = 0.375;                 // brick row height: 8 rows to a storey
const ROWS = Math.round(STOREY / BH);
export const KNEE_ROWS = 2;       // rows left standing when a wall is cut away
const BRICK = 1;                  // brick length
const GAP = 0.035;                // the joint between bricks
const STUD_R = 0.11, STUD_H = 0.1, STUD_STEP = 0.5;
const DOOR_ROWS = 6;              // a doorway is 6 rows tall (2.25)
const WINDOW_ROWS = [3, 5];       // first and last row of a window hole
const WINDOW_W = 1.0;
const FLOOR_T = 0.12;             // floor tiles sit this high on the plate

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0, flatShading: true, ...extra });
const BOX = new THREE.BoxGeometry(1, 1, 1);
const STUD = new THREE.CylinderGeometry(STUD_R, STUD_R, STUD_H, 10);
const hash = (a, b, c = 0) => { let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// ---------- batches ----------
// Many copies of one shape in one draw call, each owned by a key so a group can be hidden.
class Batch {
  constructor(geometry, material) { this.geometry = geometry; this.material = material; this.items = []; this.ranges = new Map(); }
  add(owner, m, color) {
    let r = this.ranges.get(owner);
    if (!r) { r = []; this.ranges.set(owner, r); }
    r.push(this.items.length);
    this.items.push({ m: m.clone(), color });
  }
  build() {
    const n = Math.max(1, this.items.length);
    const mesh = new THREE.InstancedMesh(this.geometry, this.material, n);
    mesh.castShadow = mesh.receiveShadow = true;
    const c = new THREE.Color();
    this.items.forEach((it, i) => { mesh.setMatrixAt(i, it.m); mesh.setColorAt(i, c.set(it.color)); });
    if (!this.items.length) mesh.count = 0;
    mesh.frustumCulled = false;
    this.mesh = mesh;
    return mesh;
  }
  show(owner, on) {
    const r = this.ranges.get(owner);
    if (!r) return;
    for (const i of r) this.mesh.setMatrixAt(i, on ? this.items[i].m : ZERO);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), SC = new THREE.Vector3();
const boxAt = (x, y, z, sx, sy, sz) => M.compose(V.set(x, y, z), Q.identity(), SC.set(sx, sy, sz));

// a shade either side of a colour, so a wall reads as bricks and not one slab
function shade(hex, k) { const c = new THREE.Color(hex); c.offsetHSL(0, 0, (k - 0.5) * 0.06); return '#' + c.getHexString(); }

// ---------- the baseplate ----------
export function baseplate() {
  const g = new THREE.Group();
  const size = GRID * CELL;
  const plate = new THREE.Mesh(BOX, mat(PAL.plate));
  plate.scale.set(size + 2, 0.4, size + 2);
  plate.position.set(size / 2, -0.2, size / 2);
  plate.receiveShadow = true;
  g.add(plate);
  const studs = new THREE.InstancedMesh(STUD, mat(PAL.plate), (size + 1) * (size + 1) / 4);
  let i = 0;
  for (let z = 1; z < size; z += 2) for (let x = 1; x < size; x += 2) studs.setMatrixAt(i++, boxAt(x, STUD_H / 2, z, 2.2, 1, 2.2));
  studs.count = i;
  studs.receiveShadow = true;
  g.add(studs);
  return g;
}

// ---------- the castle ----------
// Returns { group, edgeParts: Map(edgeId -> ...), cut(edgeId, on), posts } for one layout.
export function buildCastle(L, pieces) {
  const group = new THREE.Group();
  const brickLow = new Batch(BOX, mat('#ffffff')), brickHigh = new Batch(BOX, mat('#ffffff'));
  const studLow = new Batch(STUD, mat('#ffffff')), studHigh = new Batch(STUD, mat('#ffffff'));
  const trimHigh = new Batch(BOX, mat('#ffffff'));
  const solid = new Batch(BOX, mat('#ffffff'));          // never cut: floors, furniture
  const glass = new Batch(BOX, mat(PAL.glass, { transparent: true, opacity: 0.35, roughness: 0.1 }));

  const edgeId = (e) => e.axis + e.gx + ',' + e.gz;
  const postsOf = new Map();         // post key -> [edge ids]
  for (const e of L.edges) {
    const id = edgeId(e);
    const p0 = [e.gx * CELL, e.gz * CELL];
    const along = e.axis === 'v' ? [0, 1] : [1, 0];
    // a point m along the edge, at height y, nudged n across it
    const at = (m) => [p0[0] + along[0] * m, p0[1] + along[1] * m];
    const piece = (owner, batch, m0, m1, y0, y1, color, thick = WALL) => {
      const [x, z] = at((m0 + m1) / 2), len = m1 - m0;
      batch.add(owner, e.axis === 'v' ? boxAt(x, (y0 + y1) / 2, z, thick, y1 - y0, len) : boxAt(x, (y0 + y1) / 2, z, len, y1 - y0, thick), color);
    };
    const mid = CELL / 2;
    const holes = [];
    if (e.kind === 'door' || e.kind === 'gate') holes.push({ a: mid - DOOR / 2, b: mid + DOOR / 2, r0: 0, r1: DOOR_ROWS - 1 });
    if (e.kind === 'window') holes.push({ a: mid - WINDOW_W / 2, b: mid + WINDOW_W / 2, r0: WINDOW_ROWS[0], r1: WINDOW_ROWS[1] });
    for (let row = 0; row < ROWS; row++) {
      let solidSegs = [[PILLAR / 2, CELL - PILLAR / 2]];
      for (const h of holes) if (row >= h.r0 && row <= h.r1) solidSegs = solidSegs.flatMap(([a, b]) => [[a, Math.min(b, h.a)], [Math.max(a, h.b), b]].filter(([u, v]) => v - u > 0.02));
      const off = (row % 2) * BRICK / 2 + hash(e.gx, e.gz, e.axis === 'v' ? 1 : 2) * 0.3;
      const batch = row < KNEE_ROWS ? brickLow : brickHigh;
      for (let s = -off; s < CELL; s += BRICK) for (const [a, b] of solidSegs) {
        const u = Math.max(a, s), v = Math.min(b, s + BRICK);
        if (v - u < 0.05) continue;
        piece(id, batch, u + GAP / 2, v - GAP / 2, row * BH + GAP / 2, (row + 1) * BH - GAP / 2, shade(PAL.wall, hash(row, Math.floor(s * 2) + 9, e.gx * 31 + e.gz)));
      }
      // a mortar core inside the bricks, so no daylight comes through the joints
      for (const [a, b] of solidSegs) piece(id, batch, a, b, row * BH, (row + 1) * BH, PAL.mortar, WALL * 0.7);
    }
    // studs along the top, and along the knee for when the wall is cut down
    for (let m = PILLAR / 2 + STUD_STEP / 2; m < CELL - PILLAR / 2; m += STUD_STEP) {
      const [x, z] = at(m);
      const overDoor = holes.some((h) => h.r1 === ROWS - 1 && m > h.a && m < h.b);
      if (!overDoor) studHigh.add(id, boxAt(x, STOREY + STUD_H / 2, z, 1, 1, 1), PAL.wall);
      const inHole = holes.some((h) => h.r0 < KNEE_ROWS && m > h.a - 0.1 && m < h.b + 0.1);
      if (!inHole) studLow.add(id, boxAt(x, KNEE_ROWS * BH + STUD_H / 2, z, 1, 1, 1), PAL.wall);
    }
    // trim: a lintel over a doorway, a sill and bars in a window, the portcullis
    if (e.kind === 'door' || e.kind === 'gate') piece(id, trimHigh, mid - DOOR / 2 - 0.15, mid + DOOR / 2 + 0.15, DOOR_ROWS * BH, DOOR_ROWS * BH + 0.22, PAL.trim, WALL + 0.06);
    if (e.kind === 'window') {
      piece(id, trimHigh, mid - WINDOW_W / 2 - 0.12, mid + WINDOW_W / 2 + 0.12, WINDOW_ROWS[0] * BH - 0.1, WINDOW_ROWS[0] * BH + 0.02, PAL.trim, WALL + 0.12);
      piece(id, trimHigh, mid - 0.03, mid + 0.03, WINDOW_ROWS[0] * BH, (WINDOW_ROWS[1] + 1) * BH, PAL.iron, 0.08);
      piece(id, glass, mid - WINDOW_W / 2, mid + WINDOW_W / 2, WINDOW_ROWS[0] * BH, (WINDOW_ROWS[1] + 1) * BH, PAL.glass, 0.04);
    }
    if (e.kind === 'gate') {
      for (let k = 0; k < 5; k++) { const m = mid - DOOR / 2 + (k + 0.5) * DOOR / 5; piece(id, trimHigh, m - 0.04, m + 0.04, 0.05, DOOR_ROWS * BH, PAL.iron, 0.1); }
      for (let k = 1; k <= 4; k++) piece(id, trimHigh, mid - DOOR / 2, mid + DOOR / 2, k * 0.48 - 0.03, k * 0.48 + 0.03, PAL.iron, 0.1);
    }
    const ends = e.axis === 'v' ? [[e.gx, e.gz], [e.gx, e.gz + 1]] : [[e.gx, e.gz], [e.gx + 1, e.gz]];
    for (const [vx, vz] of ends) { const k = vx + ',' + vz; if (!postsOf.has(k)) postsOf.set(k, []); postsOf.get(k).push(id); }
  }
  // the posts at the corners: a little proud of the walls, studded on top
  const P = PILLAR + 0.04;
  for (const [k] of postsOf) {
    const [vx, vz] = k.split(',').map(Number), x = vx * CELL, z = vz * CELL, owner = 'p' + k;
    brickLow.add(owner, boxAt(x, KNEE_ROWS * BH / 2, z, P, KNEE_ROWS * BH, P), PAL.trim);
    brickHigh.add(owner, boxAt(x, (KNEE_ROWS * BH + STOREY + 0.1) / 2, z, P, STOREY + 0.1 - KNEE_ROWS * BH, P), PAL.trim);
    studHigh.add(owner, boxAt(x, STOREY + 0.1 + STUD_H / 2, z, 1, 1, 1), PAL.trim);
    studLow.add(owner, boxAt(x, KNEE_ROWS * BH + STUD_H / 2, z, 1, 1, 1), PAL.trim);
  }

  // floors: four tiles a cell, two tones, and what furnishes each piece
  pieces.forEach((p, i) => {
    for (const c of footprint(p.t, p.x, p.z, p.r)) {
      // a slab under the tiles, so the plate never shows through their joints
      solid.add('f', boxAt((c.x + 0.5) * CELL, FLOOR_T / 2 - 0.01, (c.z + 0.5) * CELL, CELL, FLOOR_T - 0.02, CELL), PAL.mortar);
      for (let k = 0; k < 4; k++) {
        const tx = c.x * CELL + (k % 2 + 0.5) * CELL / 2, tz = c.z * CELL + ((k >> 1) + 0.5) * CELL / 2;
        solid.add('f', boxAt(tx, FLOOR_T / 2, tz, CELL / 2 - 0.05, FLOOR_T, CELL / 2 - 0.05), (k === 0 || k === 3) ? PAL.floor : PAL.floor2);
      }
    }
    furnish(p, solid);
  });

  for (const b of [brickLow, brickHigh, studLow, studHigh, trimHigh, solid]) group.add(b.build());
  const g = glass.build(); g.castShadow = false; group.add(g);

  const cutState = new Map();
  function cut(id, on) {
    if ((cutState.get(id) || false) === on) return;
    cutState.set(id, on);
    brickHigh.show(id, !on); studHigh.show(id, !on); trimHigh.show(id, !on); glass.show(id, !on);
    studLow.show(id, on);
  }
  // a post stands full height while any wall it holds does
  function settlePosts() {
    for (const [k, ids] of postsOf) {
      const down = ids.every((id) => cutState.get(id));
      brickHigh.show('p' + k, !down); studHigh.show('p' + k, !down); studLow.show('p' + k, down);
    }
  }
  for (const e of L.edges) { cutState.set(edgeId(e), true); cut(edgeId(e), false); }
  settlePosts();
  return { group, edgeId, cut, settlePosts, dispose: () => group.traverse((o) => o.isInstancedMesh && o.dispose()) };
}

// What stands inside a piece. Kept low so the cutaway view still shows the room.
function furnish(p, batch) {
  const cells = footprint(p.t, p.x, p.z, p.r);
  if (p.t === 'hall') {
    const cx = cells.reduce((s, c) => s + c.x + 0.5, 0) / 4 * CELL, cz = cells.reduce((s, c) => s + c.z + 0.5, 0) / 4 * CELL;
    const long = p.r % 2 === 0;           // the table runs along x at r 0 and 2
    const [lx, lz] = long ? [3.2, 1.1] : [1.1, 3.2];
    batch.add('h', boxAt(cx, 0.82, cz, lx, 0.12, lz), PAL.wood);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) batch.add('h', boxAt(cx + sx * (lx / 2 - 0.2), 0.45, cz + sz * (lz / 2 - 0.2), 0.14, 0.7, 0.14), PAL.wood);
    for (const s of [-1, 1]) {        // benches
      const bx = long ? cx : cx + s * 1.05, bz = long ? cz + s * 1.05 : cz;
      batch.add('h', boxAt(bx, 0.45, bz, long ? 2.8 : 0.4, 0.1, long ? 0.4 : 2.8), PAL.wood);
      batch.add('h', boxAt(bx, 0.27, bz, long ? 2.4 : 0.12, 0.3, long ? 0.12 : 2.4), PAL.wood);
    }
    // a red runner on the table
    batch.add('h', boxAt(cx, 0.9, cz, long ? 2.6 : 0.4, 0.02, long ? 0.4 : 2.6), PAL.cloth);
  }
  if (p.t === 'gate') {
    const c = cells[0], x = (c.x + 0.5) * CELL, z = (c.z + 0.5) * CELL;
    batch.add('g', boxAt(x, FLOOR_T + 0.01, z, 1.6, 0.02, 2.6), PAL.cloth);     // a red carpet in
  }
  // a torch on one wall of every corridor and corner cell, on a side with no doorway
  if (p.t === 'corridor' || p.t === 'corner') {
    const c = cells[0], side = [0, 1, 2, 3].find((d) => !c.doors.includes(d));
    const [dx, dz] = DIRS[side], x = (c.x + 0.5 + dx * 0.43) * CELL, z = (c.z + 0.5 + dz * 0.43) * CELL;
    batch.add('t', boxAt(x, 1.7, z, 0.16, 0.5, 0.16), PAL.wood);
    batch.add('t', boxAt(x, 2.02, z, 0.24, 0.16, 0.24), PAL.flame);
  }
}

// ---------- the ghost piece ----------
// Translucent floor and a frame at each doorway; the view tints it by fit.
export function ghost(t) {
  const g = new THREE.Group();
  const m = new THREE.MeshBasicMaterial({ color: PAL.ghostOk, transparent: true, opacity: 0.45, depthWrite: false });
  const edge = new THREE.MeshBasicMaterial({ color: PAL.ghostOk, transparent: true, opacity: 0.85, depthWrite: false });
  for (const c of footprint(t, 0, 0, 0)) {
    const f = new THREE.Mesh(BOX, m);
    f.scale.set(CELL - 0.15, 0.2, CELL - 0.15);
    f.position.set(c.x * CELL, 0.12, c.z * CELL);
    g.add(f);
    for (let d = 0; d < 4; d++) {
      const nb = footprint(t, 0, 0, 0).some((o) => o.x === c.x + DIRS[d][0] && o.z === c.z + DIRS[d][1]);
      if (nb) continue;
      const door = c.doors.includes(d);
      const along = d % 2 === 0, cx = (c.x + DIRS[d][0] * 0.5) * CELL, cz = (c.z + DIRS[d][1] * 0.5) * CELL;
      const add = (len, h, off) => {
        const w = new THREE.Mesh(BOX, door ? edge : m);
        w.scale.set(along ? len : 0.3, h, along ? 0.3 : len);
        w.position.set(cx + (along ? off : 0), h / 2, cz + (along ? 0 : off));
        g.add(w);
      };
      if (door) { add(0.25, 1.6, -DOOR / 2); add(0.25, 1.6, DOOR / 2); add(DOOR + 0.25, 0.2, 0); g.children[g.children.length - 1].position.y = 1.6; }
      else add(CELL, 0.5, 0);
    }
  }
  g.userData.mats = [m, edge];
  g.renderOrder = 2;
  return g;
}
export function tintGhost(g, color) { for (const m of g.userData.mats) m.color.set(color); }

// a red box over a piece about to be removed
export function marker() {
  const m = new THREE.Mesh(BOX, new THREE.MeshBasicMaterial({ color: PAL.ghostDel, transparent: true, opacity: 0.35, depthWrite: false }));
  m.renderOrder = 2;
  return m;
}

// ---------- the figure ----------
// A little peg person, 1.75 tall, facing -z. userData.legs / arms swing with walking.
export function figure() {
  const g = new THREE.Group();
  const add = (geo, color, x, y, z, parent = g) => { const m = new THREE.Mesh(geo, mat(color)); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
  const legs = [], arms = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(s * 0.15, 0.62, 0); g.add(hip);
    const leg = add(BOX, PAL.legs, 0, -0.3, 0, hip); leg.scale.set(0.26, 0.6, 0.3);
    const foot = add(BOX, PAL.iron, 0, -0.58, -0.05, hip); foot.scale.set(0.27, 0.08, 0.38);
    legs.push(hip);
  }
  const hips = add(BOX, PAL.legs, 0, 0.66, 0); hips.scale.set(0.58, 0.12, 0.32);
  const belt = add(BOX, PAL.belt, 0, 0.74, 0); belt.scale.set(0.6, 0.06, 0.34);
  const torso = add(new THREE.CylinderGeometry(0.24, 0.32, 0.6, 4), PAL.tunic, 0, 1.06, 0);
  torso.rotation.y = Math.PI / 4; torso.scale.set(1.15, 1, 0.7);
  for (const s of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(s * 0.36, 1.28, 0); g.add(sh);
    const arm = add(new THREE.CylinderGeometry(0.08, 0.09, 0.5, 8), PAL.tunic, 0, -0.22, 0, sh);
    add(new THREE.SphereGeometry(0.09, 8, 6), PAL.skin, 0, -0.5, 0, sh);
    arm.rotation.z = s * 0.12;
    arms.push(sh);
  }
  add(new THREE.CylinderGeometry(0.08, 0.08, 0.08, 8), PAL.skin, 0, 1.4, 0);
  const head = add(new THREE.CylinderGeometry(0.19, 0.19, 0.34, 14), PAL.skin, 0, 1.58, 0);
  for (const s of [-1, 1]) add(BOX, PAL.iron, s * 0.07, 1.62, -0.185).scale.set(0.05, 0.07, 0.02);
  g.userData = { legs, arms, head };
  return g;
}
