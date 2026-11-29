/* Creator Rooms: every mesh, built in code from boxes and cylinders.

   The castle is drawn from the sim's wall map (layout()): each boundary becomes a flat-topped
   wall of staggered bricks, with a hole for a doorway, a window or the gate.
   All the bricks of the castle share a handful of InstancedMeshes (a Batch), split into
   the knee-high rows and the rows above, so the view can cut a wall down to knee height
   by hiding that wall's upper instances. World units: a cell is 4, a storey 3; the plate
   runs from 0 to 48 on x and z, and the view shifts it to the middle. */

import * as THREE from 'three';
import { GRID, CELL, STOREY, WALL, DOOR, PILLAR } from './sim.js';
import { PIECES, NPCS, ROYALS, footprint, DIRS, edgeInfo, secretInfo, seats, turn } from './pieces.js';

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
  linen: '#e8e1ce',         // bedding in the dormitory and barracks
  apron: '#fffaf0',         // the chef's apron
  gem: '#4fa8c7',           // a cool stone in the queen's crown
  secret: '#ffe6a3',        // the faint glow inside a room once its secret is found
  ghostOk: '#57c26a', ghostLoose: '#f0b53a', ghostBad: '#e2544a', ghostDel: '#e2544a',
  // the figure: our own little peg person
  skin: '#f1c8a0', tunic: '#5a4fa6', legs: '#6b4a32', belt: '#e1b440',
};
const BH = 0.375;                 // brick row height: 8 rows to a storey
const ROWS = Math.round(STOREY / BH);
export const KNEE_ROWS = 2;       // rows left standing when a wall is cut away
const BRICK = 1;                  // brick length
const GAP = 0.035;                // the joint between bricks
const DOOR_ROWS = 6;              // a doorway is 6 rows tall (2.25)
const WINDOW_ROWS = [3, 5];       // first and last row of a window hole
const WINDOW_W = 1.0;
export const FLOOR_T = 0.12;      // floor tiles sit this high on the plate

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0, flatShading: true, ...extra });
const BOX = new THREE.BoxGeometry(1, 1, 1);
const hash = (a, b, c = 0) => { let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// ---------- batches ----------
// Many copies of one shape in one draw call, each owned by a key so a group can be hidden.
class Batch {
  constructor(geometry, material) { this.geometry = geometry; this.material = material; this.items = []; this.ranges = new Map(); }
  add(owner, m, color) {
    let r = this.ranges.get(owner);
    if (!r) { r = []; this.ranges.set(owner, r); }
    const i = this.items.length;
    r.push(i);
    this.items.push({ m: m.clone(), color });
    return i;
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
  // The green ground runs on past the fog; only the castle is snapped to the grid.
  const plate = new THREE.Mesh(BOX, mat(PAL.plate));
  plate.scale.set(2000, 0.4, 2000);
  plate.position.set(size / 2, -0.2, size / 2);
  plate.receiveShadow = true;
  g.add(plate);
  return g;
}

// ---------- the castle ----------
// Returns { group, edgeParts: Map(edgeId -> ...), cut(edgeId, on), posts } for one layout.
export function buildCastle(L, pieces, npcs = []) {
  const group = new THREE.Group();
  const brickLow = new Batch(BOX, mat('#ffffff')), brickHigh = new Batch(BOX, mat('#ffffff'));
  const trimHigh = new Batch(BOX, mat('#ffffff'));
  const solid = new Batch(BOX, mat('#ffffff'));          // never cut: floors, furniture
  const glass = new Batch(BOX, mat(PAL.glass, { transparent: true, opacity: 0.35, roughness: 0.1 }));

  const edgeId = (e) => e.axis + e.gx + ',' + e.gz;
  const postsOf = new Map();         // post key -> [edge ids]
  const secretParts = new Map();     // edge-tool index -> { panel, lever, glow }
  const extras = [];                 // secret slabs, levers and glows, added after the batches

  // A secret's door is its own slab, not part of the brick batches, so it can sink.
  function secretPanel(e) {
    if (e.open) return;
    const panel = new THREE.Group(), len = CELL - PILLAR - 0.04;
    panel.name = 'secret-panel';
    const slab = new THREE.Mesh(BOX, mat(shade(PAL.wall, 0.44)));
    slab.castShadow = slab.receiveShadow = true;
    if (e.axis === 'v') { slab.scale.set(WALL * 1.5, STOREY, len); panel.position.set(e.gx * CELL, STOREY / 2, (e.gz + 0.5) * CELL); }
    else { slab.scale.set(len, STOREY, WALL * 1.5); panel.position.set((e.gx + 0.5) * CELL, STOREY / 2, e.gz * CELL); }
    panel.add(slab);
    for (let row = 1; row < ROWS; row++) {
      const line = new THREE.Mesh(BOX, mat(PAL.mortar));
      if (e.axis === 'v') line.scale.set(WALL * 1.56, 0.03, len);
      else line.scale.set(len, 0.03, WALL * 1.56);
      line.position.y = -STOREY / 2 + row * BH;
      panel.add(line);
    }
    extras.push(panel);
    const part = secretParts.get(e.secret) || {};
    part.panel = panel;
    secretParts.set(e.secret, part);
  }

  // The switch beside the hidden door: an iron bracket and a short wooden arm, small
  // enough to pass for plumbing until somebody comes along and pulls it. It falls towards
  // the door it opens.
  function secretLever(s) {
    const lever = new THREE.Group();
    lever.position.set(s.x, FLOOR_T + 0.02, s.z);
    const base = new THREE.Mesh(BOX, mat(PAL.iron));
    base.scale.set(0.48, 0.06, 0.48); base.position.y = 0.03;
    lever.add(base);
    const bracket = new THREE.Mesh(BOX, mat(PAL.trim));
    bracket.scale.set(0.12, 0.32, 0.12); bracket.position.y = 0.19;
    lever.add(bracket);
    const arm = new THREE.Group();
    arm.name = 'secret-lever';
    arm.position.y = 0.35;
    const shaft = new THREE.Mesh(BOX, mat(PAL.wood));
    shaft.scale.set(0.1, 0.74, 0.1); shaft.position.y = 0.37;
    arm.add(shaft);
    const knob = new THREE.Mesh(BOX, mat(PAL.wood));
    knob.scale.set(0.2, 0.18, 0.2); knob.position.y = 0.76;
    arm.add(knob);
    lever.add(arm);
    const dx = s.centre.x - s.x, dz = s.centre.z - s.z;
    const len = Math.hypot(dx, dz) || 1;
    arm.userData.dir = [dx / len, dz / len];
    extras.push(lever);
    return arm;
  }

  for (const e of L.edges) {
    const id = edgeId(e);
    if (e.kind === 'secret') {
      secretPanel(e);
      const ends = e.axis === 'v' ? [[e.gx, e.gz], [e.gx, e.gz + 1]] : [[e.gx, e.gz], [e.gx + 1, e.gz]];
      for (const [vx, vz] of ends) { const k = vx + ',' + vz; if (!postsOf.has(k)) postsOf.set(k, []); postsOf.get(k).push(id); }
      continue;
    }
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
  // flat-topped posts at the corners, a little proud of the walls
  const P = PILLAR + 0.04;
  for (const [k] of postsOf) {
    const [vx, vz] = k.split(',').map(Number), x = vx * CELL, z = vz * CELL, owner = 'p' + k;
    brickLow.add(owner, boxAt(x, KNEE_ROWS * BH / 2, z, P, KNEE_ROWS * BH, P), PAL.trim);
    brickHigh.add(owner, boxAt(x, (KNEE_ROWS * BH + STOREY) / 2, z, P, STOREY - KNEE_ROWS * BH, P), PAL.trim);
  }

  // A torch belongs to a wall, not to the floor: find one plain wall of each little
  // room and hang the bracket and flame on its face. Giving it the wall's owner means
  // the cutaway hides the torch with the bricks above the knee.
  const torchWalls = new Set(), torches = new Map();
  for (const p of pieces) {
    if (!['corridor', 'corner', 'junction', 'crossing'].includes(p.t)) continue;
    const cells = footprint(p.t, p.x, p.z, p.r);
    const touches = (ed, c) => ed.axis === 'v'
      ? c.z === ed.gz && (c.x === ed.gx - 1 || c.x === ed.gx)
      : c.x === ed.gx && (c.z === ed.gz - 1 || c.z === ed.gz);
    const e = L.edges.find((ed) => ed.kind === 'wall' && !torchWalls.has(edgeId(ed)) && cells.some((c) => touches(ed, c)));
    if (!e) continue;
    torchWalls.add(edgeId(e));
    const c = cells.find((cell) => touches(e, cell));
    const sign = e.axis === 'v' ? (c.x === e.gx ? 1 : -1) : (c.z === e.gz ? 1 : -1);
    const off = WALL / 2 + 0.07, mid = CELL / 2;
    const x = e.axis === 'v' ? e.gx * CELL + sign * off : e.gx * CELL + mid;
    const z = e.axis === 'v' ? e.gz * CELL + mid : e.gz * CELL + sign * off;
    const id = edgeId(e), parts = [];
    if (e.axis === 'v') parts.push(trimHigh.add(id, boxAt(x + sign * 0.06, 1.62, z, 0.24, 0.06, 0.14), PAL.iron));
    else parts.push(trimHigh.add(id, boxAt(x, 1.62, z + sign * 0.06, 0.14, 0.06, 0.24), PAL.iron));
    parts.push(trimHigh.add(id, boxAt(x, 1.72, z, e.axis === 'v' ? 0.12 : 0.1, 0.42, e.axis === 'v' ? 0.1 : 0.12), PAL.wood));
    parts.push(trimHigh.add(id, boxAt(x, 2.0, z, 0.2, 0.18, 0.2), PAL.flame));
    torches.set(id, { id, axis: e.axis, x, z, sign, parts });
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
    if (PIECES[p.t].secret) {
      const s = secretInfo(p, CELL);
      const glow = new THREE.Mesh(BOX, new THREE.MeshBasicMaterial({ color: PAL.secret, transparent: true, opacity: 0.2, depthWrite: false }));
      glow.scale.set(0.9, 0.02, 0.9);
      glow.position.set(s.x, FLOOR_T + 0.03, s.z);
      glow.visible = !!p.found;
      extras.push(glow);
      secretParts.set(i, { ...(secretParts.get(i) || {}), glow, lever: s.lever ? secretLever(s) : null });
    }
    furnish(p, solid, L);
  });

  for (const b of [brickLow, brickHigh, trimHigh, solid]) group.add(b.build());
  const g = glass.build(); g.castShadow = false; group.add(g);
  for (const o of extras) group.add(o);

  const cutState = new Map();
  function cut(id, on) {
    if ((cutState.get(id) || false) === on) return;
    cutState.set(id, on);
    brickHigh.show(id, !on); trimHigh.show(id, !on); glass.show(id, !on);
  }
  // a post stands full height while any wall it holds does
  function settlePosts() {
    for (const [k, ids] of postsOf) {
      const down = ids.every((id) => cutState.get(id));
      brickHigh.show('p' + k, !down);
    }
  }
  // Slide a found secret's door into the floor and let its switch fall with it.
  function secret(i, progress, found) {
    const part = secretParts.get(i);
    if (!part) return;
    const t = Math.max(0, Math.min(1, progress || 0));
    if (part.glow) part.glow.visible = !!found;
    if (part.panel) {
      part.panel.visible = t < 1;
      part.panel.position.y = STOREY / 2 - t * (STOREY + 0.3);
    }
    if (part.lever) {
      const [dx, dz] = part.lever.userData.dir;
      const angle = -0.5 + 1.5 * t;      // cocked back, then pulled over as the door sinks
      part.lever.rotation.set(angle * dz, 0, -angle * dx);
    }
  }
  // People stand in rooms, not on the wall batches, so the cutaway never hides them.
  npcs.forEach((n) => {
    const person = npc(n.t, n.v);
    person.position.set((n.x + 0.5) * CELL, FLOOR_T, (n.z + 0.5) * CELL);
    person.rotation.y = -(n.r & 3) * Math.PI / 2;
    person.userData.npc = n;              // the view keeps each person's behaviour by identity
    group.add(person);
  });
  for (const e of L.edges) { cutState.set(edgeId(e), true); cut(edgeId(e), false); }
  settlePosts();
  pieces.forEach((p, i) => secret(i, p.secretProgress, p.found));
  return {
    group, edgeId, cut, settlePosts, secret, torches,
    dispose: () => group.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      if (o.material && !o.isInstancedMesh) {
        if (o.material.map) o.material.map.dispose();
        o.material.dispose();
      }
    }),
  };
}

// What stands inside a piece. Kept low so the cutaway view still shows the room.
function furnish(p, batch, L) {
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
  } else {
    // Plain rooms get a little chair; the furnished rooms draw whatever their seats
    // describe, so where a person sits is exactly where the furniture is.
    const roomSeats = seats(p.t, p.x, p.z, p.r, CELL, L);
    for (const seat of roomSeats) {
      const face = seat.face || [0, -1], alongX = face[0] === 0;
      if (seat.kind === 'bed') {
        const sx = alongX ? 2.2 : 0.95, sz = alongX ? 0.95 : 2.2;
        batch.add('h', boxAt(seat.x, 0.34, seat.z, sx, 0.22, sz), PAL.wood);
        batch.add('h', boxAt(seat.x, 0.48, seat.z, sx - 0.16, 0.12, sz - 0.16), PAL.linen);
        const hx = seat.x - face[0] * 0.48, hz = seat.z - face[1] * 0.48;
        batch.add('h', boxAt(hx, 0.74, hz, alongX ? 0.12 : 0.95, 0.66, alongX ? 0.95 : 0.12), PAL.wood);
        batch.add('h', boxAt(hx - face[0] * 0.08, 0.86, hz - face[1] * 0.08,
          alongX ? 0.52 : 0.2, 0.1, alongX ? 0.2 : 0.52), PAL.linen);
      } else if (seat.kind === 'throne') {
        batch.add('h', boxAt(seat.x, 0.5, seat.z, 0.85, 0.2, 0.85), PAL.wood);
        const bx = seat.x - face[0] * 0.34, bz = seat.z - face[1] * 0.34;
        batch.add('h', boxAt(bx, 1.02, bz, face[0] ? 0.16 : 0.85, 1.24, face[1] ? 0.16 : 0.85), PAL.cloth);
        for (const s of [-1, 1]) {
          const ox = face[0] ? 0 : s * 0.46, oz = face[1] ? 0 : s * 0.46;
          batch.add('h', boxAt(seat.x + ox, 0.73, seat.z + oz, 0.14, 0.48, 0.14), PAL.belt);
        }
      } else if (seat.kind === 'stool') {
        batch.add('h', boxAt(seat.x, 0.54, seat.z, 0.52, 0.1, 0.52), PAL.wood);
        for (const ox of [-0.18, 0.18]) for (const oz of [-0.18, 0.18])
          batch.add('h', boxAt(seat.x + ox, 0.3, seat.z + oz, 0.07, 0.48, 0.07), PAL.wood);
      } else {
        batch.add('h', boxAt(seat.x, 0.45, seat.z, 0.55, 0.1, 0.55), PAL.wood);
        for (const ox of [-0.2, 0.2]) for (const oz of [-0.2, 0.2])
          batch.add('h', boxAt(seat.x + ox, 0.22, seat.z + oz, 0.08, 0.44, 0.08), PAL.wood);
        const bx = seat.x - face[0] * 0.24, bz = seat.z - face[1] * 0.24;
        batch.add('h', boxAt(bx, 0.78, bz, face[0] ? 0.1 : 0.55, 0.6, face[1] ? 0.1 : 0.55), PAL.wood);
      }
    }
    // The quiet clutter that makes each of these rooms read as itself in the cutaway.
    const centreOf = (c) => [(c.x + 0.5) * CELL, (c.z + 0.5) * CELL];
    if (p.t === 'dormitory') {
      const [x, z] = centreOf(cells[0]), s = turn(0, 1, p.r);
      batch.add('h', boxAt(x + s[0] * 1.3, 0.35, z + s[1] * 1.3, 0.5, 0.46, 0.5), PAL.wood);
      batch.add('h', boxAt(x + s[0] * 1.3, 0.61, z + s[1] * 1.3, 0.16, 0.1, 0.16), PAL.flame);
    }
    if (p.t === 'barracks') {
      const [x, z] = centreOf(cells[0]), w = turn(-1, 0, p.r), t = [w[1], -w[0]];
      const rx = x + w[0] * 1.4, rz = z + w[1] * 1.4;
      for (const s of [-1, 1])
        batch.add('h', boxAt(rx + t[0] * s * 0.48, 0.6, rz + t[1] * s * 0.48, 0.1, 1.0, 0.1), PAL.wood);
      batch.add('h', boxAt(rx, 1.06, rz, t[0] ? 1.1 : 0.1, 0.09, t[1] ? 1.1 : 0.1), PAL.wood);
      batch.add('h', boxAt(x, 0.34, z, 1.0, 0.44, 0.62), PAL.wood);
    }
    if (p.t === 'throne_room') {
      const mx = cells.reduce((s, c) => s + c.x + 0.5, 0) / cells.length * CELL;
      const mz = cells.reduce((s, c) => s + c.z + 0.5, 0) / cells.length * CELL;
      const n = turn(0, -1, p.r);
      batch.add('h', boxAt(mx, FLOOR_T + 0.02, mz, n[0] ? 6.4 : 1.3, 0.03, n[1] ? 6.4 : 1.3), PAL.cloth);
    }
    if (p.t === 'kitchen') {
      const n = (roomSeats[0] && roomSeats[0].face) || turn(0, -1, p.r), t = [n[1], -n[0]], [x, z] = centreOf(cells[0]);
      const cx = x + n[0] * 1.45, cz = z + n[1] * 1.45;
      batch.add('h', boxAt(cx, 0.62, cz, n[0] ? 0.75 : 2.8, 0.55, n[1] ? 0.75 : 2.8), PAL.wood);
      batch.add('h', boxAt(cx, 0.93, cz, n[0] ? 0.8 : 2.9, 0.08, n[1] ? 0.8 : 2.9), PAL.mortar);
      const sx = cx + t[0] * 0.9, sz = cz + t[1] * 0.9;
      batch.add('h', boxAt(sx, 1.0, sz, 0.72, 0.05, 0.72), PAL.iron);
      batch.add('h', boxAt(sx, 1.16, sz, 0.44, 0.26, 0.44), PAL.wall);
      const [tx, tz] = centreOf(cells[1] || cells[0]);
      batch.add('h', boxAt(tx, 0.64, tz, 1.5, 0.1, 1.5), PAL.wood);
      for (const ox of [-0.58, 0.58]) for (const oz of [-0.58, 0.58])
        batch.add('h', boxAt(tx + ox, 0.34, tz + oz, 0.1, 0.58, 0.1), PAL.wood);
    }
  }
  if (p.t === 'gate') {
    const c = cells[0], x = (c.x + 0.5) * CELL, z = (c.z + 0.5) * CELL;
    batch.add('g', boxAt(x, FLOOR_T + 0.01, z, 1.6, 0.02, 2.6), PAL.cloth);     // a red carpet in
  }
}

// ---------- the ghost piece ----------
// Translucent floor and a frame at each doorway; the view tints it by fit.
export function ghost(t, r = 0) {
  const g = new THREE.Group();
  const m = new THREE.MeshBasicMaterial({ color: PAL.ghostOk, transparent: true, opacity: 0.45, depthWrite: false });
  const edge = new THREE.MeshBasicMaterial({ color: PAL.ghostOk, transparent: true, opacity: 0.85, depthWrite: false });
  if (PIECES[t].edge) {
    const e = edgeInfo({ t, x: 0, z: 0, r });
    const slab = new THREE.Mesh(BOX, m);
    if (e.axis === 'v') {
      slab.scale.set(WALL * 2.2, STOREY, CELL - PILLAR);
      slab.position.set(0, STOREY / 2, CELL / 2);
    } else {
      slab.scale.set(CELL - PILLAR, STOREY, WALL * 2.2);
      slab.position.set(CELL / 2, STOREY / 2, 0);
    }
    g.add(slab);
    if (PIECES[t].secret) {
      const s = secretInfo({ t, x: 0, z: 0, r }, CELL);
      const knob = new THREE.Mesh(BOX, edge);
      knob.scale.set(0.18, 0.66, 0.18);
      knob.position.set(s.x, 0.85, s.z);
      g.add(knob);
      const base = new THREE.Mesh(BOX, edge);
      base.scale.set(0.42, 0.08, 0.42);
      base.position.set(s.x, 0.5, s.z);
      g.add(base);
    }
    g.userData.mats = [m, edge];
    g.renderOrder = 2;
    return g;
  }
  const cells = footprint(t, 0, 0, 0);
  for (const c of cells) {
    if (c.hidden) continue;              // a preview must not give the secret away
    const f = new THREE.Mesh(BOX, m);
    f.scale.set(CELL - 0.15, 0.2, CELL - 0.15);
    f.position.set(c.x * CELL, 0.12, c.z * CELL);
    g.add(f);
    for (let d = 0; d < 4; d++) {
      const nb = cells.some((o) => !o.hidden && o.x === c.x + DIRS[d][0] && o.z === c.z + DIRS[d][1]);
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

// A townsperson: the same little peg shape, with a colour and one badge so a villager,
// guard, royal, merchant or chef reads apart even in the cutaway view. A royal takes one
// of four looks (king, queen, duke, baron) but stays the same kind of person. The body,
// limbs and head are separate so the view can make them walk, talk, sit and stand. A chat
// is shown by the two turning towards each other and gesturing, not by a bubble.
export function npc(kind, variant) {
  const spec = kind === 'royal' && ROYALS[variant]
    ? { ...NPCS.royal, ...ROYALS[variant] }
    : (NPCS[kind] || NPCS.villager);
  const g = new THREE.Group();
  g.name = 'npc-' + kind;
  const body = new THREE.Group(); g.add(body);
  const add = (geo, color, x, y, z, parent = body) => {
    const m = new THREE.Mesh(geo, mat(color));
    m.position.set(x, y, z); m.castShadow = true; parent.add(m);
    return m;
  };
  const legs = [], arms = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(s * 0.14, 0.6, 0); body.add(hip);
    add(BOX, PAL.legs, 0, -0.3, 0, hip).scale.set(0.24, 0.6, 0.28);
    add(BOX, PAL.iron, 0, -0.56, -0.05, hip).scale.set(0.25, 0.08, 0.36);
    legs.push(hip);
    const shoulder = new THREE.Group(); shoulder.position.set(s * 0.31, 1.3, 0); body.add(shoulder);
    add(new THREE.CylinderGeometry(0.075, 0.085, 0.46, 8), spec.tunic, s * 0.03, -0.25, 0, shoulder).rotation.z = s * 0.12;
    arms.push(shoulder);
  }
  add(new THREE.CylinderGeometry(0.23, 0.3, 0.62, 4), spec.tunic, 0, 1.02, 0).rotation.y = Math.PI / 4;
  add(BOX, PAL.belt, 0, 0.76, 0).scale.set(0.56, 0.06, 0.32);
  const head = add(new THREE.CylinderGeometry(0.19, 0.19, 0.34, 12), PAL.skin, 0, 1.55, 0);
  for (const s of [-1, 1]) add(BOX, PAL.iron, s * 0.07, 1.59, -0.18).scale.set(0.045, 0.06, 0.02);

  if (spec.mark === 'hood') {
    add(new THREE.ConeGeometry(0.28, 0.3, 8), spec.hat, 0, 1.86, 0);
    add(BOX, PAL.wood, -0.44, 0.9, -0.06).scale.set(0.08, 0.7, 0.08);   // a walking stick
  } else if (spec.mark === 'shield') {
    add(BOX, spec.hat, 0, 1.82, 0).scale.set(0.44, 0.1, 0.44);          // a round-ish helm
    add(BOX, PAL.iron, -0.52, 1.0, -0.16).scale.set(0.36, 0.54, 0.1);
    add(BOX, spec.tunic, -0.52, 1.0, -0.23).scale.set(0.22, 0.34, 0.04);
    add(BOX, PAL.wood, 0.5, 1.2, 0).scale.set(0.07, 1.5, 0.07);        // a spear
  } else if (spec.mark === 'crown') {
    add(BOX, spec.hat, 0, 1.82, 0).scale.set(0.4, 0.13, 0.4);
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 2 / 5;
      add(BOX, spec.hat, Math.cos(a) * 0.16, 1.96, Math.sin(a) * 0.16).scale.set(0.08, 0.2, 0.08);
    }
    add(BOX, PAL.cloth, 0, 0.98, -0.18).scale.set(0.5, 0.65, 0.04);     // a royal sash
  } else if (spec.mark === 'king') {
    add(BOX, spec.hat, 0, 1.83, 0).scale.set(0.46, 0.15, 0.46);
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 2 / 5;
      add(BOX, spec.hat, Math.cos(a) * 0.18, 2.02, Math.sin(a) * 0.18).scale.set(0.09, 0.3, 0.09);
    }
    add(BOX, PAL.cloth, 0, 0.98, 0.2).scale.set(0.58, 0.7, 0.06);      // a cape behind
    add(BOX, PAL.belt, 0, 0.92, -0.18).scale.set(0.42, 0.1, 0.04);      // a chain of office
  } else if (spec.mark === 'queen') {
    add(BOX, spec.hat, 0, 1.82, 0).scale.set(0.44, 0.12, 0.44);
    for (let i = 0; i < 7; i++) {
      const a = i * Math.PI * 2 / 7;
      add(BOX, spec.hat, Math.cos(a) * 0.17, 1.97, Math.sin(a) * 0.17).scale.set(0.06, 0.18, 0.06);
    }
    add(BOX, PAL.gem, 0, 1.95, -0.19).scale.set(0.1, 0.12, 0.04);
    add(BOX, PAL.cloth, 0, 0.96, 0.22).scale.set(0.62, 0.74, 0.06);    // a long cape
    add(BOX, PAL.gem, 0, 0.86, -0.19).scale.set(0.12, 0.12, 0.04);
  } else if (spec.mark === 'duke') {
    add(new THREE.CylinderGeometry(0.27, 0.27, 0.1, 10), spec.hat, 0, 1.8, 0);
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2;
      add(BOX, spec.hat, Math.cos(a) * 0.18, 1.92, Math.sin(a) * 0.18).scale.set(0.06, 0.12, 0.06);
    }
    add(BOX, PAL.cloth, 0, 0.98, 0.2).scale.set(0.52, 0.66, 0.05);     // a shorter cloak
    add(BOX, PAL.belt, 0, 0.9, -0.18).scale.set(0.34, 0.08, 0.04);
  } else if (spec.mark === 'baron') {
    add(new THREE.CylinderGeometry(0.25, 0.25, 0.08, 8), spec.hat, 0, 1.78, 0);
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      add(BOX, spec.hat, Math.cos(a) * 0.17, 1.87, Math.sin(a) * 0.17).scale.set(0.05, 0.11, 0.05);
    }
    add(BOX, PAL.linen, 0, 0.97, 0.2).scale.set(0.5, 0.6, 0.05);      // a fur-edged mantle
    add(BOX, PAL.belt, 0, 0.88, -0.19).scale.set(0.3, 0.07, 0.04);
  } else if (spec.mark === 'chef') {
    add(new THREE.CylinderGeometry(0.24, 0.24, 0.22, 12), spec.hat, 0, 1.86, 0);
    add(new THREE.CylinderGeometry(0.3, 0.26, 0.18, 12), spec.hat, 0, 2.04, 0);
    add(BOX, PAL.apron, 0, 0.98, -0.18).scale.set(0.48, 0.64, 0.04);
    add(BOX, PAL.iron, 0.5, 1.15, -0.05).scale.set(0.05, 0.5, 0.05);   // a ladle
    add(BOX, PAL.iron, 0.5, 0.92, -0.05).scale.set(0.16, 0.08, 0.12);
  } else {
    add(new THREE.CylinderGeometry(0.25, 0.25, 0.08, 10), spec.hat, 0, 1.79, 0);
    add(BOX, PAL.wood, 0, 1.1, 0.3).scale.set(0.46, 0.56, 0.3);         // a pack on the back
    add(BOX, PAL.cloth, 0.45, 0.86, 0).scale.set(0.3, 0.34, 0.24);      // a satchel
  }
  g.userData = { body, legs, arms, head, variant: kind === 'royal' ? variant : null };
  return g;
}
