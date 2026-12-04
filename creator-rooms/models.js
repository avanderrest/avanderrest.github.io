/* Creator Rooms: every mesh, built in code from boxes and cylinders.

   The castle is drawn from the sim's wall map (layout()): each boundary becomes a flat-topped
   wall of staggered bricks, with a hole for a doorway, a window or the gate.
   All the bricks of the castle share a handful of InstancedMeshes (a Batch), split into
   the knee-high rows and the rows above, so the view can cut a wall down to knee height
   by hiding that wall's upper instances. World units: a cell is 4, a storey 3; the plate
   runs from 0 to 48 on x and z, and the view shifts it to the middle. */

import * as THREE from 'three';
import { GRID, CELL, STOREY, UPPER, WALL, DOOR, PILLAR, STAIR_STEPS, STAIR_RUN, STAIR_WIDTH, STAIR_FOOT, STAIR_TURN, STAIR_TOP, STAIR_RAIL, LANDING_RISE } from './sim.js';
import { PIECES, NPCS, ROYALS, HATS, footprint, DIRS, edgeInfo, secretInfo, seats, turn, townLayout } from './pieces.js';

// ---------- constants ----------
export const PAL = {
  sky: '#cfe3ef',
  plate: '#4f9a4a',
  plateTop: '#57a253',      // the buildable 12 x 12, a shade up from the lawn
  plateRim: '#3f7d3c',      // its kerb, so the edge of the build area is unmistakable
  wall: '#a7adb2',          // light bluish grey bricks
  trim: '#5d636a',          // dark grey posts, lintels, sills
  floor: '#d8bd84',         // tan tiles
  floor2: '#cdae70',
  mortar: '#7b8187',        // the core of a wall and the slab under a floor
  wood: '#7c3f2b',          // reddish brown: tables, benches, the portcullis
  iron: '#3a3d42',
  glass: '#7fb7d9',
  flame: '#ffc24a',
  // the decorations outside: leaf green, a sandy path, soil, and the flower colours
  leaf: '#5f9a45', leaf2: '#4a7a36', path: '#c9b28a', soil: '#6b4a32',
  flowers: ['#e2544a', '#f0c23a', '#f2f0e6', '#7fb7d9', '#e17fb0'],
  cloth: '#b4372f',
  linen: '#e8e1ce',         // bedding in the dormitory and barracks
  apron: '#fffaf0',         // the chef's apron
  leather: '#4a3324',       // the blacksmith's apron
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
const SHOP_WINDOW_ROWS = [1, 4];  // a shopfront pane starts low and runs up four rows
const SHOP_WINDOW_W = 2.6;        // wide enough to read as a shop, narrow of the corner posts
export const FLOOR_T = 0.12;      // floor tiles sit this high on the plate
export { LANDING_RISE };          // the landing deck clears the last stair tread by this much
// Tread tops, from the first step of the first leg to the last step of the second. They keep
// climbing across the corner instead of starting the second leg back at the bottom.
export const stairTreadHeights = () => Array.from({ length: STAIR_STEPS },
  (_, i) => (i + 1) * STOREY / STAIR_STEPS);
// The rendered treads, in climb order. The turn is its own square winder rather than two
// narrow treads crossing at once: the first flight ends before it, and the second flight
// starts past it. That square is where the figure changes direction, so there is no little
// gap or overlapping lip where the two flights meet.
export function stairTreads() {
  const half = STAIR_STEPS / 2, heights = stairTreadHeights();
  return heights.map((height, i) => i < half
    ? { a: STAIR_FOOT + i * STAIR_RUN, b: STAIR_FOOT, height, second: false, i }
    : i === half
      ? { a: STAIR_TURN, b: STAIR_FOOT, height, second: true, corner: true, i }
      : { a: STAIR_TURN, b: STAIR_FOOT + (i - half) * STAIR_RUN, height, second: true, i });
}

// ---------- the shop and the stock room ----------
// The counter, shelves and crate stack are placed from these little layouts, and the view
// uses the same numbers to put goods on the counter and crates in the store.
export function shopLayout(p) {
  const cells = footprint(p.t, p.x, p.z, p.r);
  const c = cells[1] || cells[0];
  const cx = (c.x + 0.5) * CELL, cz = (c.z + 0.5) * CELL;
  const n = turn(0, -1, p.r), s = [-n[0], -n[1]], along = [n[1], -n[0]];
  return {
    cx, cz, n, s, along,
    counter: { x: cx + s[0] * 1.1, z: cz + s[1] * 1.1 },
    shelf: { x: cx + n[0] * 1.55, z: cz + n[1] * 1.55 },
  };
}
export function storageLayout(p) {
  const cells = footprint(p.t, p.x, p.z, p.r);
  const c = cells[1] || cells[0];
  const cx = (c.x + 0.5) * CELL, cz = (c.z + 0.5) * CELL;
  const n = turn(0, -1, p.r), along = [n[1], -n[0]];
  return { cx, cz, n, along, back: { x: cx + n[0] * 1.5, z: cz + n[1] * 1.5 } };
}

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
// a stronger variation, so a plastered or painted wall is not one flat colour
function vary(hex, k) { const c = new THREE.Color(hex); c.multiplyScalar(k); return '#' + c.getHexString(); }

// How a room's walls read. Plaster is smooth lime with a timber skirting and a wall plate, a
// shop is painted boards; castle rooms keep the grey stone below. `look` on each wall (sim.js)
// picks one of these.
export const WALL_STYLE = {
  plaster: { body: '#e9e0ca', trim: PAL.wood, plate: true },
  paint: { body: '#b3c1a4', trim: PAL.wood, plate: false },
  timber: { body: '#a8794e', trim: '#4a3324', plate: true },   // the tavern's dark oak boards
};
const wallStyle = (e) => (e.look && e.look !== 'brick' ? WALL_STYLE[e.look] : null);

// ---------- the baseplate ----------
export function baseplate(land = GRID) {
  const g = new THREE.Group();
  const size = land * CELL;
  // The green ground runs on past the fog; only the castle is snapped to the grid.
  const plate = new THREE.Mesh(BOX, mat(PAL.plate));
  plate.scale.set(2000, 0.4, 2000);
  plate.position.set(size / 2, -0.2, size / 2);
  plate.receiveShadow = true;
  g.add(plate);
  // The 12 x 12 build area is drawn as a plate of its own. Without an edge the lawn runs on
  // for ever, so a click a cell too far away did nothing at all and could not be told from a
  // click that was refused.
  const top = new THREE.Mesh(BOX, mat(PAL.plateTop));
  top.scale.set(size, 0.09, size);
  top.position.set(size / 2, 0.045, size / 2);
  top.receiveShadow = true;
  g.add(top);
  for (const [x, z, sx, sz] of [
    [size / 2, 0, size + 0.5, 0.5], [size / 2, size, size + 0.5, 0.5],
    [0, size / 2, 0.5, size + 0.5], [size, size / 2, 0.5, size + 0.5],
  ]) {
    const rim = new THREE.Mesh(BOX, mat(PAL.plateRim));
    rim.scale.set(sx, 0.3, sz);
    rim.position.set(x, 0.15, z);
    rim.castShadow = rim.receiveShadow = true;
    g.add(rim);
  }
  return g;
}

// ---------- the castle ----------
// Returns { group, edgeParts: Map(edgeId -> ...), cut(edgeId, on), posts } for one storey.
// The upper storey is built in the same local coordinates and lifted by the caller; ids are
// prefixed so a wall above and a wall below can be cut independently.
export function buildCastle(L, pieces, npcs = [], floor = 0, idPrefix = '', above = null) {
  const group = new THREE.Group();
  const brickLow = new Batch(BOX, mat('#ffffff')), brickHigh = new Batch(BOX, mat('#ffffff'));
  const trimHigh = new Batch(BOX, mat('#ffffff'));
  const solid = new Batch(BOX, mat('#ffffff'));          // never cut: floors, furniture
  // A stair's landing and second flight are the storey above's floor, so they hide and
  // show with that storey rather than with the one the stair stands on.
  const stairTop = new Batch(BOX, mat('#ffffff'));
  const glass = new Batch(BOX, mat(PAL.glass, { transparent: true, opacity: 0.35, roughness: 0.1 }));

  const edgeId = (e) => idPrefix + e.axis + e.gx + ',' + e.gz;
  const postsOf = new Map();         // post key -> [edge ids]
  const postLook = new Map();        // post key -> the wall look of the first non-castle edge
  const secretParts = new Map();     // edge-tool index -> { panel, lever, glow }
  const extras = [];                 // secret slabs, levers and glows, added after the batches

  // A secret's door is its own slab, not part of the brick batches, so it can sink. It takes
  // the colour of the wall it hides in, so a bedroom's secret door is plaster, not castle stone.
  function secretPanel(e) {
    if (e.open) return;
    const style = wallStyle(e);
    const panel = new THREE.Group(), len = CELL - PILLAR - 0.04;
    panel.name = 'secret-panel';
    const slab = new THREE.Mesh(BOX, mat(shade(style ? style.body : PAL.wall, 0.44)));
    slab.castShadow = slab.receiveShadow = true;
    if (e.axis === 'v') { slab.scale.set(WALL * 1.5, STOREY, len); panel.position.set(e.gx * CELL, STOREY / 2, (e.gz + 0.5) * CELL); }
    else { slab.scale.set(len, STOREY, WALL * 1.5); panel.position.set((e.gx + 0.5) * CELL, STOREY / 2, e.gz * CELL); }
    panel.add(slab);
    const jointColour = style ? shade(style.body, 0.3) : PAL.mortar;
    for (let row = 1; row < ROWS; row++) {
      const line = new THREE.Mesh(BOX, mat(jointColour));
      if (e.axis === 'v') line.scale.set(WALL * 1.56, 0.03, len);
      else line.scale.set(len, 0.03, WALL * 1.56);
      line.position.y = -STOREY / 2 + row * BH;
      panel.add(line);
    }
    extras.push(panel);
    const si = pieces.indexOf(e.secretPiece);
    if (si < 0) return;
    const part = secretParts.get(si) || {};
    part.panel = panel;
    secretParts.set(si, part);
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
    if (e.virtual) continue;                 // railings already draw the landing's edges
    const id = edgeId(e);
    const style = wallStyle(e);              // null for castle stone
    const trimColour = style ? style.trim : PAL.trim;
    const claimPost = (k) => {
      if (!postsOf.has(k)) postsOf.set(k, []);
      postsOf.get(k).push(id);
      if (!postLook.has(k) || postLook.get(k) === 'brick') postLook.set(k, e.look || 'brick');
    };
    if (e.kind === 'secret') {
      secretPanel(e);
      const ends = e.axis === 'v' ? [[e.gx, e.gz], [e.gx, e.gz + 1]] : [[e.gx, e.gz], [e.gx + 1, e.gz]];
      for (const [vx, vz] of ends) claimPost(vx + ',' + vz);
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
    const mid = e.at == null ? CELL / 2 : e.at;   // stair Arches sit on the walkable strip
    const holes = [];
    if (e.kind === 'door' || e.kind === 'gate') holes.push({ a: mid - DOOR / 2, b: mid + DOOR / 2, r0: 0, r1: DOOR_ROWS - 1 });
    if (e.kind === 'window') {
      const w = e.shopWindow ? SHOP_WINDOW_W : WINDOW_W;
      const [r0, r1] = e.shopWindow ? SHOP_WINDOW_ROWS : WINDOW_ROWS;
      holes.push({ a: mid - w / 2, b: mid + w / 2, r0, r1 });
    }
    for (let row = 0; row < ROWS; row++) {
      let solidSegs = [[PILLAR / 2, CELL - PILLAR / 2]];
      for (const h of holes) if (row >= h.r0 && row <= h.r1) solidSegs = solidSegs.flatMap(([a, b]) => [[a, Math.min(b, h.a)], [Math.max(a, h.b), b]].filter(([u, v]) => v - u > 0.02));
      const batch = row < KNEE_ROWS ? brickLow : brickHigh;
      if (style) {
        // A styled wall is smooth: lime plaster or painted boards. No staggered bricks,
        // because that is what makes a wall read as castle.
        for (const [a, b] of solidSegs) {
          const colour = row === 0 || (style.plate && row === ROWS - 1) ? style.trim
            : vary(style.body, 0.95 + hash(row, 5, e.gx * 17 + e.gz * 3) * 0.1);
          piece(id, batch, a, b, row * BH, (row + 1) * BH, colour);
        }
        continue;
      }
      const off = (row % 2) * BRICK / 2 + hash(e.gx, e.gz, e.axis === 'v' ? 1 : 2) * 0.3;
      for (let s = -off; s < CELL; s += BRICK) for (const [a, b] of solidSegs) {
        const u = Math.max(a, s), v = Math.min(b, s + BRICK);
        if (v - u < 0.05) continue;
        piece(id, batch, u + GAP / 2, v - GAP / 2, row * BH + GAP / 2, (row + 1) * BH - GAP / 2, shade(PAL.wall, hash(row, Math.floor(s * 2) + 9, e.gx * 31 + e.gz)));
      }
      // a mortar core inside the bricks, so no daylight comes through the joints
      for (const [a, b] of solidSegs) piece(id, batch, a, b, row * BH, (row + 1) * BH, PAL.mortar, WALL * 0.7);
    }
    // trim: a lintel over a doorway, a sill and bars in a window, the portcullis
    if (e.kind === 'door' || e.kind === 'gate') piece(id, trimHigh, mid - DOOR / 2 - 0.15, mid + DOOR / 2 + 0.15, DOOR_ROWS * BH, DOOR_ROWS * BH + 0.22, trimColour, WALL + 0.06);
    if (e.kind === 'window') {
      const shop = !!e.shopWindow;
      const w = shop ? SHOP_WINDOW_W : WINDOW_W;
      const [r0, r1] = shop ? SHOP_WINDOW_ROWS : WINDOW_ROWS;
      const sill = r0 * BH, head = (r1 + 1) * BH;
      if (shop) {
        // A shopfront: a wooden stall riser under a wide, low pane, stout jambs, a lintel, a
        // cloth pelmet above and a pair of mullions. Glazed, so it closes the wall like Window.
        piece(id, trimHigh, mid - w / 2 - 0.18, mid + w / 2 + 0.18, sill - 0.34, sill, PAL.wood, WALL + 0.18);
        piece(id, trimHigh, mid - w / 2 - 0.14, mid - w / 2, sill, head, PAL.wood, WALL + 0.12);
        piece(id, trimHigh, mid + w / 2, mid + w / 2 + 0.14, sill, head, PAL.wood, WALL + 0.12);
        piece(id, trimHigh, mid - w / 2 - 0.18, mid + w / 2 + 0.18, head, head + 0.14, PAL.trim, WALL + 0.18);
        piece(id, trimHigh, mid - w / 2 - 0.14, mid + w / 2 + 0.14, head + 0.14, head + 0.44, PAL.cloth, WALL + 0.3);
        for (const s of [-1, 1]) piece(id, trimHigh, mid + s * w / 6 - 0.035, mid + s * w / 6 + 0.035, sill, head, PAL.trim, 0.1);
        piece(id, glass, mid - w / 2, mid + w / 2, sill, head, PAL.glass, 0.05);
      } else {
        piece(id, trimHigh, mid - w / 2 - 0.12, mid + w / 2 + 0.12, sill - 0.1, sill + 0.02, trimColour, WALL + 0.12);
        piece(id, trimHigh, mid - 0.03, mid + 0.03, sill, head, PAL.iron, 0.08);
        piece(id, glass, mid - w / 2, mid + w / 2, sill, head, PAL.glass, 0.04);
      }
    }
    if (e.kind === 'gate') {
      for (let k = 0; k < 5; k++) { const m = mid - DOOR / 2 + (k + 0.5) * DOOR / 5; piece(id, trimHigh, m - 0.04, m + 0.04, 0.05, DOOR_ROWS * BH, PAL.iron, 0.1); }
      for (let k = 1; k <= 4; k++) piece(id, trimHigh, mid - DOOR / 2, mid + DOOR / 2, k * 0.48 - 0.03, k * 0.48 + 0.03, PAL.iron, 0.1);
    }
    const ends = e.axis === 'v' ? [[e.gx, e.gz], [e.gx, e.gz + 1]] : [[e.gx, e.gz], [e.gx + 1, e.gz]];
    for (const [vx, vz] of ends) claimPost(vx + ',' + vz);
  }
  // flat-topped posts at the corners, a little proud of the walls; timber on a house or shop
  const P = PILLAR + 0.04;
  for (const [k] of postsOf) {
    const [vx, vz] = k.split(',').map(Number), x = vx * CELL, z = vz * CELL, owner = 'p' + k;
    const colour = postLook.get(k) && postLook.get(k) !== 'brick' ? PAL.wood : PAL.trim;
    brickLow.add(owner, boxAt(x, KNEE_ROWS * BH / 2, z, P, KNEE_ROWS * BH, P), colour);
    brickHigh.add(owner, boxAt(x, (KNEE_ROWS * BH + STOREY) / 2, z, P, STOREY - KNEE_ROWS * BH, P), colour);
  }

  // A torch belongs to a wall, not to the floor: hang the bracket and flame on its face,
  // keyed to that wall so the cutaway hides the torch with the bricks above the knee.
  const torchWalls = new Set(), torches = new Map();
  function hangTorch(e, c) {
    const sign = e.axis === 'v' ? (c.x === e.gx ? 1 : -1) : (c.z === e.gz ? 1 : -1);
    const off = WALL / 2 + 0.07, mid = CELL / 2;
    const x = e.axis === 'v' ? e.gx * CELL + sign * off : e.gx * CELL + mid;
    const z = e.axis === 'v' ? e.gz * CELL + mid : e.gz * CELL + sign * off;
    const id = edgeId(e), parts = [];
    if (e.axis === 'v') parts.push(trimHigh.add(id, boxAt(x + sign * 0.06, 1.62, z, 0.24, 0.06, 0.14), PAL.iron));
    else parts.push(trimHigh.add(id, boxAt(x, 1.62, z + sign * 0.06, 0.14, 0.06, 0.24), PAL.iron));
    parts.push(trimHigh.add(id, boxAt(x, 1.72, z, e.axis === 'v' ? 0.12 : 0.1, 0.42, e.axis === 'v' ? 0.1 : 0.12), PAL.wood));
    parts.push(trimHigh.add(id, boxAt(x, 2.0, z, 0.2, 0.18, 0.2), PAL.flame));
    torches.set(id, { id, axis: e.axis, x, z, y: floor * UPPER, sign, parts });
    torchWalls.add(id);
  }
  // Placed Torch tools come first; the old automatic sconces skip any wall that already
  // has one, so a chosen wall never gets two brackets.
  for (const p of pieces) {
    if (!PIECES[p.t].torch) continue;
    const info = edgeInfo(p);
    const e = L.edges.find((ed) => ed.axis === info.axis && ed.gx === info.gx && ed.gz === info.gz &&
      !ed.virtual && ed.kind !== 'secret');
    if (!e) continue;
    const sides = [info.a, info.b].map(([x, z]) => ({ x, z }));
    hangTorch(e, info.flip ? sides[1] : sides[0]);
  }
  for (const p of pieces) {
    if (!['corridor', 'corner', 'junction', 'crossing'].includes(p.t)) continue;
    const cells = footprint(p.t, p.x, p.z, p.r);
    const touches = (ed, c) => ed.axis === 'v'
      ? c.z === ed.gz && (c.x === ed.gx - 1 || c.x === ed.gx)
      : c.x === ed.gx && (c.z === ed.gz - 1 || c.z === ed.gz);
    const e = L.edges.find((ed) => ed.kind === 'wall' && !torchWalls.has(edgeId(ed)) && cells.some((c) => touches(ed, c)));
    if (e) hangTorch(e, cells.find((cell) => touches(e, cell)));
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
    furnish(p, solid, L, stairTop);
  });

  for (const b of [brickLow, brickHigh, trimHigh, solid]) group.add(b.build());
  const g = glass.build(); g.castShadow = false; group.add(g);
  for (const o of extras) group.add(o);

  // ---------- the roof ----------
  // A room with nothing above it gets a ceiling of its own material: stone for the castle,
  // with a low parapet where its roof meets open air (the rampart walk), plaster or paint for
  // a house or shop. The storey being built has its roofs off in build mode, so you can see in.
  const roof = new Batch(BOX, mat('#ffffff'));
  const cellRoom = new Map();
  for (const p of pieces) {
    if (PIECES[p.t].edge || PIECES[p.t].deco) continue;
    for (const c of footprint(p.t, p.x, p.z, p.r)) cellRoom.set(c.z * GRID + c.x, p);
  }
  const covered = (k) => !!above && above[k] >= 0;      // a room above already floors this cell
  const roofed = new Set([...cellRoom.keys()].filter((k) => !covered(k)));
  for (const k of roofed) {
    const x = k % GRID, z = (k - x) / GRID, style = WALL_STYLE[PIECES[cellRoom.get(k).t].wall];
    roof.add('c' + k, boxAt((x + 0.5) * CELL, STOREY - 0.06, (z + 0.5) * CELL, CELL, 0.12, CELL),
      style ? style.body : PAL.wall);
  }
  for (const k of roofed) {
    if (PIECES[cellRoom.get(k).t].wall) continue;      // only the castle wears a rampart
    const x = k % GRID, z = (k - x) / GRID;
    for (let d = 0; d < 4; d++) {
      const nx = x + DIRS[d][0], nz = z + DIRS[d][1];
      const inside = nx >= 0 && nz >= 0 && nx < GRID && nz < GRID;
      if (inside && (roofed.has(nz * GRID + nx) || covered(nz * GRID + nx))) continue;
      const along = d % 2 === 0;                      // north and south edges run along x
      const ex = along ? (x + 0.5) * CELL : (d === 1 ? (x + 1) * CELL : x * CELL);
      const ez = along ? (d === 0 ? z * CELL : (z + 1) * CELL) : (z + 0.5) * CELL;
      roof.add('p' + k + d, boxAt(ex, STOREY + 0.25, ez,
        along ? CELL : WALL, 0.5, along ? WALL : CELL), PAL.wall);
    }
  }
  const roofMesh = roof.items.length ? roof.build() : null;
  if (roofMesh) group.add(roofMesh);

  const stairTopMesh = stairTop.items.length ? stairTop.build() : null;
  if (stairTopMesh) group.add(stairTopMesh);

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
    if (n.hat != null) { setHatColour(person.userData.hat, n.hat); person.userData.hat.visible = true; }
    group.add(person);
  });
  for (const e of L.edges) if (!e.virtual) { cutState.set(edgeId(e), true); cut(edgeId(e), false); }
  settlePosts();
  pieces.forEach((p, i) => secret(i, p.secretProgress, p.found));
  return {
    group, edgeId, cut, settlePosts, secret, torches,
    stairTop: stairTopMesh,               // view toggles this with the storey above
    roof: roofMesh,                       // hidden while you build that storey
    dispose: () => group.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      if (o.material && !o.isInstancedMesh) {
        if (o.material.map) o.material.map.dispose();
        o.material.dispose();
      }
    }),
  };
}

// The decorations: a cobbled path, a tree, a shrub and a bed of mixed flowers. They stand on
// the plate beside the rooms; only the tree is something to walk round.
function furnishDeco(p, batch) {
  const c = footprint(p.t, p.x, p.z, p.r)[0];
  const cx = (c.x + 0.5) * CELL, cz = (c.z + 0.5) * CELL;
  const seed = hash(p.x, p.z, 7);
  if (p.t === 'path') {
    batch.add('deco', boxAt(cx, 0.03, cz, CELL - 0.08, 0.06, CELL - 0.08), PAL.path);
    for (const [ox, oz] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]])
      batch.add('deco', boxAt(cx + ox, 0.07, cz + oz, 1.55, 0.05, 1.55),
        shade(PAL.path, 0.35 + hash(p.x + ox, p.z + oz, 3) * 0.3));
  } else if (p.t === 'tree') {
    batch.add('deco', boxAt(cx, 0.85, cz, 0.55, 1.7, 0.55), PAL.wood);
    batch.add('deco', boxAt(cx, 2.15, cz, 2.1, 1.25, 2.1), shade(PAL.leaf, 0.3 + seed * 0.4));
    batch.add('deco', boxAt(cx + 0.35, 2.85, cz - 0.25, 1.35, 0.95, 1.35), shade(PAL.leaf2, 0.4 + seed * 0.3));
  } else if (p.t === 'shrub') {
    batch.add('deco', boxAt(cx, 0.42, cz, 1.5, 0.8, 1.5), shade(PAL.leaf2, 0.35 + seed * 0.3));
    batch.add('deco', boxAt(cx - 0.15, 0.95, cz + 0.1, 0.95, 0.5, 0.95), shade(PAL.leaf, 0.5));
  } else if (p.t === 'flowers') {
    batch.add('deco', boxAt(cx, 0.08, cz, CELL - 0.6, 0.16, CELL - 0.6), PAL.soil);
    for (let i = 0; i < 7; i++) {
      const ox = (hash(i + 1, p.x, 3) - 0.5) * 2.6, oz = (hash(p.z, i + 2, 5) - 0.5) * 2.6;
      batch.add('deco', boxAt(cx + ox, 0.28, cz + oz, 0.16, 0.34, 0.16), PAL.leaf2);
      const bloom = PAL.flowers[Math.floor(hash(p.x * 5 + i, p.z * 3, 11) * PAL.flowers.length)];
      batch.add('deco', boxAt(cx + ox, 0.5, cz + oz, 0.3, 0.24, 0.3), bloom);
    }
  }
}

// What stands inside a piece. Kept low so the cutaway view still shows the room.
function furnish(p, batch, L, top) {
  const cells = footprint(p.t, p.x, p.z, p.r);
  if (PIECES[p.t].deco) { if (p.t === 'field') furnishTown(p, batch); else furnishDeco(p, batch); return; }
  if (p.t === 'stairs') {
    // Everything from the corner winder up belongs to the storey above: it only appears
    // once that storey is revealed, so the deck cannot loom over a downstairs figure.
    const high = top || batch;
    // An L of treads climbs one side of the cell, turns the corner, then climbs along the
    // next side. The landing is the other L, so there is a real gap for the figure to walk
    // up through instead of a solid deck over the stairs.
    const c = cells[0], cx = (c.x + 0.5) * CELL, cz = (c.z + 0.5) * CELL;
    const u = turn(0, -1, p.r), t = [u[1], -u[0]], w = [-t[0], -t[1]];
    const at = (a, b) => [cx + u[0] * a + w[0] * b, cz + u[1] * a + w[1] * b];
    const dim = (along, across, second = false) => {
      const axis = second ? w : u;
      return axis[0] ? [along, across] : [across, along];
    };
    const run = STAIR_RUN, width = STAIR_WIDTH;

    // Each leg has four treads. The second flight starts above half height, so its first
    // tread is the step up from the last tread of the first, with no quarter platform to
    // shimmer through it.
    for (const { a, b, height: h, second, corner, i } of stairTreads()) {
      const colour = i % 2 ? PAL.wood : shade(PAL.wood, 0.35);
      const along = corner ? width : run;
      const [x, z] = at(a, b), [sx, sz] = dim(along, width, second);
      const into = second ? high : batch;          // the second flight is upstairs
      into.add('h', boxAt(x, FLOOR_T + h / 2, z, sx, h, sz), colour);
      if (corner) {
        // A thin cap on the winder makes the change of direction read as one solid tread.
        into.add('h', boxAt(x, FLOOR_T + h + 0.012, z,
          second ? width - 0.12 : run - 0.12, 0.024, second ? width - 0.12 : run - 0.12), PAL.trim);
        continue;
      }
      const lead = second ? at(a, b + run * 0.45) : at(a + run * 0.45, b);
      const [lx, lz] = dim(0.08, width, second);
      into.add('h', boxAt(lead[0], FLOOR_T + h + 0.015, lead[1], lx, 0.03, lz), PAL.trim);
      for (const s of [-1, 1]) {
        const side = second ? at(a + s * width / 2, b) : at(a, b + s * width / 2);
        const [ex, ez] = dim(run, 0.06, second);
        into.add('h', boxAt(side[0], FLOOR_T + h / 2, side[1], ex, h, ez), PAL.trim);
      }
    }

    // The landing is an L in the remaining corner: a wide south strip and a narrow east
    // strip. Brick walls around the cell come from the sim's upper wall map, like any other
    // upstairs room; these rails only guard the open stairwell inside it.
    const deck = STOREY + FLOOR_T + LANDING_RISE;
    const innerA = STAIR_TURN - run / 2, innerB = STAIR_FOOT + width / 2 + STAIR_RAIL;
    const deckRect = (a0, a1, b0, b1) => {
      const lenA = a1 - a0, lenB = b1 - b0, [mx, mz] = at((a0 + a1) / 2, (b0 + b1) / 2);
      const [sx, sz] = dim(lenA, lenB);
      high.add('h', boxAt(mx, STOREY + FLOOR_T / 2, mz, sx, FLOOR_T, sz), PAL.mortar);
      for (let k = 0; k < 4; k++) {
        const [px, pz] = at(a0 + (k % 2 + 0.5) * lenA / 2, b0 + ((k >> 1) + 0.5) * lenB / 2);
        const [tsx, tsz] = dim(lenA / 2 - 0.06, lenB / 2 - 0.06);
        high.add('h', boxAt(px, deck - FLOOR_T / 2, pz, tsx, FLOOR_T, tsz),
          (k === 0 || k === 3) ? PAL.floor : PAL.floor2);
      }
    };
    deckRect(-2, innerA, innerB, 2);
    deckRect(innerA, 2, STAIR_TOP, 2);

    const rail = (a, b, alongA, len) => {
      const [x, z] = at(a, b), [sx, sz] = dim(alongA ? len : 0.1, alongA ? 0.1 : len);
      high.add('h', boxAt(x, deck + 0.83, z, sx, 0.1, sz), PAL.wood);
    };
    const post = (a, b) => {
      const [x, z] = at(a, b);
      high.add('h', boxAt(x, deck + 0.43, z, 0.1, 0.9, 0.1), PAL.wood);
    };
    rail((-2 + innerA) / 2, innerB, true, innerA + 2);
    rail(innerA, (innerB + STAIR_TOP) / 2, false, STAIR_TOP - innerB);
    for (const [a, b] of [[-2, innerB], [innerA, innerB], [innerA, STAIR_TOP]])
      post(a, b);
    return;
  }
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
        const bedAlongX = face[0] !== 0;
        const sx = bedAlongX ? 2.2 : 0.95, sz = bedAlongX ? 0.95 : 2.2;
        batch.add('h', boxAt(seat.x, 0.34, seat.z, sx, 0.22, sz), PAL.wood);
        batch.add('h', boxAt(seat.x, 0.48, seat.z, sx - 0.16, 0.12, sz - 0.16), PAL.linen);
        const hx = seat.x - face[0] * 0.48, hz = seat.z - face[1] * 0.48;
        batch.add('h', boxAt(hx, 0.74, hz, bedAlongX ? 0.12 : 0.95, 0.66, bedAlongX ? 0.95 : 0.12), PAL.wood);
        batch.add('h', boxAt(hx - face[0] * 0.08, 0.86, hz - face[1] * 0.08,
          bedAlongX ? 0.52 : 0.2, 0.1, bedAlongX ? 0.2 : 0.52), PAL.linen);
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
    if (p.t === 'library') {
      const n = (roomSeats[0] && roomSeats[0].face) || turn(0, -1, p.r), t = [n[1], -n[0]];
      const dim = (along, deep) => [t[0] ? along : deep, t[1] ? along : deep];
      // The reading desk sits against the wall the chair faces.
      const [dx, dz] = centreOf(cells[1] || cells[0]);
      const cx = dx + n[0] * 1.3, cz = dz + n[1] * 1.3;
      const [dw, dd] = dim(2.2, 0.75);
      batch.add('h', boxAt(cx, 0.76, cz, dw, 0.1, dd), PAL.wood);
      for (const s of [-1, 1]) batch.add('h', boxAt(cx + t[0] * s * 0.9, 0.36, cz + t[1] * s * 0.9, 0.1, 0.7, 0.1), PAL.wood);
      // Books on the table are drawn dynamically by the view so waiting returns are obvious.
      // A tall shelf in the other cell: frame/lips are static; book spines are dynamic in view.
      const [sx, sz] = centreOf(cells[0]);
      const bx = sx + n[0] * 1.55, bz = sz + n[1] * 1.55;
      const [sw, sd] = dim(2.5, 0.5);
      batch.add('h', boxAt(bx, 1.0, bz, sw, 1.8, sd), PAL.wood);
      for (const row of [0.42, 0.94, 1.46]) {
        const [lw, ld] = dim(2.5, 0.08);
        batch.add('h', boxAt(bx - n[0] * 0.28, row, bz - n[1] * 0.28, lw, 0.06, ld), PAL.trim);
      }
    }
    if (p.t === 'armoury') {
      const n = (roomSeats[0] && roomSeats[0].face) || turn(0, -1, p.r), t = [n[1], -n[0]];
      const dim = (along, deep) => [t[0] ? along : deep, t[1] ? along : deep];
      const [rx, rz] = centreOf(cells[0]);
      const wx = rx + n[0] * 1.55, wz = rz + n[1] * 1.55;
      const [rw, rd] = dim(2.7, 0.36);
      batch.add('h', boxAt(wx, 1.42, wz, rw, 0.12, rd), PAL.wood);
      batch.add('h', boxAt(wx, 0.62, wz, rw, 0.1, rd), PAL.wood);
      for (const s of [-1, 1]) batch.add('h', boxAt(wx + t[0] * s * 1.2, 1.0, wz + t[1] * s * 1.2, 0.12, 1.5, 0.12), PAL.wood);
      for (let k = -2; k <= 2; k++) {
        const px = wx + t[0] * k * 0.52 - n[0] * 0.14, pz = wz + t[1] * k * 0.52 - n[1] * 0.14;
        batch.add('h', boxAt(px, 1.12, pz, 0.06, 1.2, 0.06), PAL.iron);
        batch.add('h', boxAt(px, 1.72, pz, 0.16, 0.2, 0.1), PAL.trim);
      }
      const [shw, shd] = dim(0.5, 0.12);
      for (const s of [-1, 1]) {
        const sx = wx + t[0] * s * 1.15 - n[0] * 0.2, sz = wz + t[1] * s * 1.15 - n[1] * 0.2;
        batch.add('h', boxAt(sx, 0.95, sz, shw, 0.62, shd), s < 0 ? PAL.iron : PAL.trim);
      }
      const [ax, az] = centreOf(cells[1] || cells[0]);
      batch.add('h', boxAt(ax - t[0] * 0.65, 0.42, az - t[1] * 0.65, 0.55, 0.48, 0.55), PAL.wood);
      batch.add('h', boxAt(ax - t[0] * 0.65, 0.72, az - t[1] * 0.65, 0.9, 0.16, 0.42), PAL.iron);
      batch.add('h', boxAt(ax + t[0] * 0.75, 0.52, az + t[1] * 0.75, t[0] ? 0.16 : 0.72, 0.72, t[1] ? 0.16 : 0.72), PAL.mortar);
    }
    if (p.t === 'home_kitchen') {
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
    if (p.t === 'home_dining') {
      const cx = cells.reduce((s, c) => s + c.x + 0.5, 0) / cells.length * CELL;
      const cz = cells.reduce((s, c) => s + c.z + 0.5, 0) / cells.length * CELL;
      const long = p.r % 2 === 0;
      const [lx, lz] = long ? [2.8, 1.1] : [1.1, 2.8];
      batch.add('h', boxAt(cx, 0.82, cz, lx, 0.12, lz), PAL.wood);
      for (const sx of [-1, 1]) for (const sz of [-1, 1])
        batch.add('h', boxAt(cx + sx * (lx / 2 - 0.2), 0.4, cz + sz * (lz / 2 - 0.2), 0.12, 0.8, 0.12), PAL.wood);
      batch.add('h', boxAt(cx, 0.89, cz, long ? 2.2 : 0.42, 0.02, long ? 0.42 : 2.2), PAL.linen);
    }
    if (p.t === 'home_bedroom') {
      const [rx, rz] = centreOf(cells[0]), s = turn(0, 1, p.r);
      batch.add('h', boxAt(rx + s[0] * 0.8, FLOOR_T + 0.012, rz + s[1] * 0.8, 2.4, 0.02, 2.0), PAL.cloth);
      // A chest at the foot of the bed's cell, clear of the chair in the other cell.
      const [dx, dz] = centreOf(cells[1]), low = turn(0, 1, p.r);
      batch.add('h', boxAt(dx + low[0] * 1.45, 0.45, dz + low[1] * 1.45, low[0] ? 0.5 : 1.1, 0.9, low[1] ? 0.5 : 1.1), PAL.wood);
    }
    if (p.t === 'shop') {
      const L = shopLayout(p);
      const dim = (along, deep) => [L.along[0] ? along : deep, L.along[1] ? along : deep];
      const [cw, cd] = dim(2.7, 0.66);
      batch.add('h', boxAt(L.counter.x, 0.55, L.counter.z, cw, 1.1, cd), PAL.wood);
      batch.add('h', boxAt(L.counter.x, 1.13, L.counter.z, cw, 0.08, cd + 0.12), PAL.trim);
      const [sw, sd] = dim(2.55, 0.42);
      batch.add('h', boxAt(L.shelf.x, 1.25, L.shelf.z, sw, 2.1, sd), PAL.wood);
      for (const y of [0.62, 1.18, 1.74]) {
        const [bw, bd] = dim(2.55, 0.52);
        batch.add('h', boxAt(L.shelf.x - L.n[0] * 0.05, y, L.shelf.z - L.n[1] * 0.05, bw, 0.05, bd), PAL.trim);
      }
      // A striped awning over the counter.
      const [aw, ad] = dim(3.0, 1.15);
      batch.add('h', boxAt(L.counter.x + L.n[0] * 0.15, 2.4, L.counter.z + L.n[1] * 0.15, aw, 0.06, ad), PAL.cloth);
      const [fw, fd] = dim(3.0, 0.14);
      batch.add('h', boxAt(L.counter.x + L.n[0] * 0.15 + L.s[0] * 0.55,
        2.38, L.counter.z + L.n[1] * 0.15 + L.s[1] * 0.55, fw, 0.07, fd), PAL.linen);
    }
    if (p.t === 'storage') {
      const L = storageLayout(p);
      // A barrel at each end of the back wall; the crates in between are drawn by the view.
      for (const side of [-1.5, 1.5]) {
        const x = L.back.x + L.along[0] * side, z = L.back.z + L.along[1] * side;
        batch.add('h', boxAt(x, 0.52, z, 0.62, 1.04, 0.62), PAL.wood);
        batch.add('h', boxAt(x, 1.05, z, 0.68, 0.06, 0.68), PAL.trim);
      }
    }
  }
  if (townLayout(p.t, p.x, p.z, p.r, CELL)) furnishTown(p, batch);
  if (p.t === 'gate') {
    const c = cells[0], x = (c.x + 0.5) * CELL, z = (c.z + 0.5) * CELL;
    batch.add('g', boxAt(x, FLOOR_T + 0.01, z, 1.6, 0.02, 2.6), PAL.cloth);     // a red carpet in
  }
}

// The town's workshops. Only what never changes is drawn here; the loaves, mugs, hats,
// flour sacks and crops come and go, so the view draws those (trades.js).
function furnishTown(p, batch) {
  const L = townLayout(p.t, p.x, p.z, p.r, CELL), n = L.n, a = L.along;
  // a box `w` along the room's width, `d` deep towards the back wall
  const box = (at, y, w, h, d, colour, owner = 'h') => {
    const sx = Math.abs(a[0]) * w + Math.abs(n[0]) * d, sz = Math.abs(a[1]) * w + Math.abs(n[1]) * d;
    batch.add(owner, boxAt(at.x, y, at.z, sx, h, sz), colour);
  };
  const off = (at, dn, da = 0) => ({ x: at.x + n[0] * dn + a[0] * da, z: at.z + n[1] * dn + a[1] * da });
  if (p.t === 'bakery') {
    // A domed brick oven with a glowing mouth, its chimney up the back wall.
    box(L.oven, 0.55, 1.7, 1.1, 1.0, '#b5654a');
    box(L.oven, 1.2, 1.3, 0.3, 0.8, '#a4553c');
    box(off(L.oven, -0.51), 0.55, 0.7, 0.45, 0.04, '#2a1a12');
    box(off(L.oven, -0.5), 0.45, 0.5, 0.18, 0.05, PAL.flame);
    box(off(L.oven, 0.3), 2.0, 0.5, 1.6, 0.4, '#8f4a35');
    // The counter with its striped cloth front, and a bread board on top.
    box(L.counter, 0.5, 2.7, 1.0, 0.7, PAL.wood);
    box(L.counter, 1.04, 2.8, 0.08, 0.82, '#c9a46a');
    box(off(L.counter, -0.37), 0.6, 2.6, 0.5, 0.03, PAL.linen);
    // A kneading table under the window side.
    const t = off(L.oven, -1.75, 1.25);
    box(t, 0.78, 0.9, 0.08, 0.9, '#c9a46a');
    for (const [dn, da] of [[-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35]])
      box(off(t, dn, da), 0.37, 0.08, 0.74, 0.08, PAL.wood);
  } else if (p.t === 'tavern') {
    for (const b of L.barrels) {
      box(b, 0.55, 0.75, 1.1, 0.75, '#8a5a3b');
      box(b, 0.75, 0.8, 0.07, 0.8, PAL.iron);
      box(b, 0.3, 0.8, 0.07, 0.8, PAL.iron);
      box(off(b, -0.4), 0.4, 0.08, 0.12, 0.08, '#c9a46a');            // the tap
    }
    box(L.bar, 0.55, 3.0, 1.1, 0.7, '#6b3a26');
    box(L.bar, 1.13, 3.1, 0.08, 0.85, '#c9a46a');
    // a little stage for the bard: a raised board and a hanging banner
    box(L.stage, 0.08, 2.2, 0.16, 1.6, '#8a5a3b');
    box(off(L.stage, 0.75), 2.0, 1.4, 1.0, 0.04, PAL.cloth);
    for (const tb of L.tables) {
      batch.add('h', boxAt(tb.x, 0.74, tb.z, 1.1, 0.1, 1.1), '#8a5a3b');
      batch.add('h', boxAt(tb.x, 0.37, tb.z, 0.16, 0.7, 0.16), PAL.wood);
      batch.add('h', boxAt(tb.x, 0.06, tb.z, 0.6, 0.06, 0.6), PAL.wood);
    }
    // a hearth rug between the tables
    const mid = { x: (L.tables[0].x + L.tables[1].x) / 2, z: (L.tables[0].z + L.tables[1].z) / 2 };
    batch.add('h', boxAt(mid.x, FLOOR_T + 0.012, mid.z, 2.2, 0.02, 2.2), '#9b4a3a');
  } else if (p.t === 'tailor_shop') {
    box(L.table, 0.76, 2.2, 0.1, 0.9, '#c9a46a');
    for (const da of [-0.95, 0.95]) box(off(L.table, 0, da), 0.36, 0.1, 0.72, 0.7, PAL.wood);
    // bolts of cloth on the table, a pincushion and a pair of shears
    ['#2e86c1', '#c0392b', '#f1c40f'].forEach((c, i) => box(off(L.table, 0.15, -0.6 + i * 0.4), 0.9, 0.3, 0.18, 0.5, c));
    box(off(L.table, -0.15, 0.7), 0.86, 0.16, 0.1, 0.16, '#e17fb0');
    // the dressmaker's dummy, wearing a half-made coat
    batch.add('h', boxAt(L.dummy.x, 0.5, L.dummy.z, 0.08, 1.0, 0.08), PAL.wood);
    batch.add('h', boxAt(L.dummy.x, 1.25, L.dummy.z, 0.5, 0.6, 0.34), '#2e86c1');
    batch.add('h', boxAt(L.dummy.x, 1.62, L.dummy.z, 0.14, 0.16, 0.14), PAL.wood);
    batch.add('h', boxAt(L.dummy.x, 0.04, L.dummy.z, 0.5, 0.08, 0.5), PAL.wood);
    // the hat stand: a pole with a crossbar; the hats on its pegs are the view's
    batch.add('h', boxAt(L.rack.x, 0.85, L.rack.z, 0.1, 1.7, 0.1), PAL.wood);
    box(off(L.rack, 0, 0), 1.45, 2.4, 0.08, 0.08, PAL.wood);
    batch.add('h', boxAt(L.rack.x, 0.04, L.rack.z, 0.6, 0.08, 0.6), PAL.wood);
    // a long mirror on the side wall, where a new hat is admired
    box(L.mirror, 1.15, 0.06, 1.8, 0.9, PAL.wood);
    const glassAt = { x: L.mirror.x - a[0] * 0.04, z: L.mirror.z - a[1] * 0.04 };
    box(glassAt, 1.15, 0.03, 1.6, 0.75, '#bfe0ee');
  } else if (p.t === 'toyshop') {
    // A workbench with a vice and shavings; a rocking horse by the door; the shelf frame.
    box(L.bench, 0.78, 2.4, 0.1, 0.85, '#c9a46a');
    for (const da of [-1.05, 1.05]) box(off(L.bench, 0, da), 0.37, 0.1, 0.74, 0.75, PAL.wood);
    box(off(L.bench, 0.1, 0.8), 0.9, 0.2, 0.16, 0.24, PAL.iron);
    box(off(L.bench, -0.1, -0.5), 0.85, 0.5, 0.03, 0.3, '#e8cf98');
    const h = L.horse;
    box(h, 0.12, 1.1, 0.08, 0.16, PAL.wood);
    box(h, 0.55, 0.8, 0.32, 0.26, '#d9a066');
    box(off(h, 0, 0.45), 0.82, 0.22, 0.4, 0.22, '#d9a066');
    for (const da of [-0.25, 0.25]) box(off(h, 0, da), 0.3, 0.08, 0.36, 0.2, '#d9a066');
    box(off(h, 0, 0.55), 1.0, 0.08, 0.1, 0.24, PAL.cloth);
    box(L.shelf, 0.95, 2.6, 1.8, 0.45, PAL.wood);
    for (const y of [0.55, 1.15]) box(off(L.shelf, -0.25, 0), y, 2.6, 0.06, 0.5, '#c9a46a');
  } else if (p.t === 'studio') {
    // An easel facing the painter, a table of paint pots, and the hanging rail on the back
    // wall of the other cell; the paintings themselves are the view's.
    const e = L.easel;
    for (const da of [-0.35, 0.35]) box(off(e, 0.1, da), 0.85, 0.06, 1.7, 0.06, PAL.wood);
    box(off(e, -0.25), 0.8, 0.06, 1.6, 0.06, PAL.wood);
    box(off(e, 0.05), 1.3, 0.95, 0.75, 0.05, '#fbf7ec');
    box(off(e, 0.08), 0.93, 0.9, 0.05, 0.12, PAL.wood);
    box(L.pots, 0.7, 1.0, 0.08, 0.6, PAL.wood);
    for (const da of [-0.35, 0.35]) box(off(L.pots, 0, da), 0.33, 0.08, 0.66, 0.5, PAL.wood);
    ['#c0392b', '#2e86c1', '#f1c40f', '#27ae60'].forEach((c, i) =>
      box(off(L.pots, (i % 2 - 0.5) * 0.25, (i < 2 ? -0.2 : 0.2)), 0.83, 0.16, 0.18, 0.16, c));
    box(off(L.wall, 0.05), 2.45, 3.2, 0.06, 0.08, PAL.wood);
    batch.add('h', boxAt((L.cells[1].x + 0.5) * CELL, FLOOR_T + 0.012, (L.cells[1].z + 0.5) * CELL, 2.4, 0.02, 1.6), '#5a7a9a');
  } else if (p.t === 'stable') {
    // A stall rail round the horse, the trough before it, a saddle on its rack, and straw
    // on the floor; the horse and the hay pile are the view's (they move and change).
    const c0 = { x: (L.cells[0].x + 0.5) * CELL, z: (L.cells[0].z + 0.5) * CELL };
    batch.add('h', boxAt(c0.x, FLOOR_T + 0.012, c0.z, 3.4, 0.02, 3.4), '#d9c27a');
    for (const da of [-0.75, 0.75]) box(off(L.horse, -0.2, da), 0.8, 0.08, 0.08, 2.2, PAL.wood);
    for (const da of [-0.75, 0.75]) for (const dn of [-1.2, 0.9]) box(off(L.horse, dn, da), 0.45, 0.1, 0.9, 0.1, PAL.wood);
    box(L.trough, 0.35, 1.3, 0.4, 0.5, PAL.wood);
    box(L.trough, 0.56, 1.1, 0.04, 0.32, '#3f5d6a');
    box(L.saddle, 0.6, 0.6, 0.08, 0.5, PAL.wood);
    box(L.saddle, 0.32, 0.08, 0.56, 0.08, PAL.wood);
    box(L.saddle, 0.74, 0.5, 0.2, 0.42, PAL.cloth);
  } else if (p.t === 'field') {
    // Tilled soil in furrows; the crops on it are drawn by the view as they grow.
    const c = L.cells[0], cx = (c.x + 0.5) * CELL, cz = (c.z + 0.5) * CELL;
    batch.add('deco', boxAt(cx, 0.05, cz, CELL - 0.1, 0.1, CELL - 0.1), PAL.soil);
    for (const k of [-1.2, -0.4, 0.4, 1.2]) {
      const sx = Math.abs(a[0]) * (CELL - 0.5) + Math.abs(n[0]) * 0.32;
      const sz = Math.abs(a[1]) * (CELL - 0.5) + Math.abs(n[1]) * 0.32;
      batch.add('deco', boxAt(cx + n[0] * k, 0.13, cz + n[1] * k, sx, 0.08, sz), '#7a573b');
    }
    // a little fence post at each corner
    for (const [ox, oz] of [[-1.85, -1.85], [1.85, -1.85], [-1.85, 1.85], [1.85, 1.85]])
      batch.add('deco', boxAt(cx + ox, 0.35, cz + oz, 0.14, 0.7, 0.14), PAL.wood);
  }
}

// ---------- held things ----------
// What a worker or a customer carries: built once per person, shown by the view while it is
// in hand. Each is small and sits in the palm of `arms[0]`.
export function heldThing(kind) {
  const g = new THREE.Group();
  const add = (geo, color, x, y, z) => { const m = new THREE.Mesh(geo, mat(color)); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
  if (kind === 'loaf') {
    add(BOX, '#c98a4b', 0, 0, 0).scale.set(0.3, 0.14, 0.18);
    add(BOX, '#e0b07a', 0, 0.07, 0).scale.set(0.24, 0.04, 0.12);
  } else if (kind === 'flour' || kind === 'sheaf') {
    if (kind === 'sheaf') {
      add(BOX, '#e0c060', 0, 0.1, 0).scale.set(0.16, 0.5, 0.16);
      add(BOX, '#c9a046', 0, 0.38, 0).scale.set(0.26, 0.14, 0.26);
      add(BOX, PAL.leather, 0, 0.08, 0).scale.set(0.18, 0.05, 0.18);
    } else add(BOX, '#efe6cf', 0, 0, 0).scale.set(0.34, 0.4, 0.26);
  } else if (kind === 'mug' || kind === 'empty') {
    add(new THREE.CylinderGeometry(0.08, 0.08, 0.18, 10), '#b9a27a', 0, 0, 0);
    if (kind === 'mug') add(new THREE.CylinderGeometry(0.075, 0.075, 0.04, 10), '#fff6dc', 0, 0.09, 0);
    add(BOX, '#8a7350', 0.1, 0, 0).scale.set(0.04, 0.12, 0.04);
  } else if (kind === 'hat') {
    add(new THREE.CylinderGeometry(0.2, 0.22, 0.05, 12), '#ffffff', 0, 0, 0).name = 'tint';
    add(new THREE.CylinderGeometry(0.12, 0.15, 0.14, 12), '#ffffff', 0, 0.09, 0).name = 'tint';
  } else if (kind === 'can') {
    add(new THREE.CylinderGeometry(0.11, 0.12, 0.22, 10), '#7fa0b0', 0, 0, 0);
    add(BOX, '#7fa0b0', 0, 0.04, -0.17).scale.set(0.04, 0.04, 0.2);
  } else if (kind === 'ball') {
    add(new THREE.SphereGeometry(0.13, 12, 8), '#e2544a', 0, 0, 0);
    add(BOX, '#fffaf0', 0, 0, 0).scale.set(0.27, 0.05, 0.27);
  } else if (kind === 'horse') {
    add(BOX, '#d9a066', 0, 0, 0).scale.set(0.12, 0.14, 0.3);
    add(BOX, '#d9a066', 0, 0.12, -0.15).scale.set(0.1, 0.16, 0.1);
    add(BOX, '#7c3f2b', 0, -0.1, 0).scale.set(0.3, 0.04, 0.4);
  } else if (kind === 'posy') {
    add(BOX, '#4a7a36', 0, -0.05, 0).scale.set(0.05, 0.22, 0.05);
    ['#e2544a', '#f0c23a', '#e17fb0', '#f2f0e6'].forEach((c, i) =>
      add(new THREE.SphereGeometry(0.06, 8, 6), c, Math.cos(i * 1.6) * 0.06, 0.08, Math.sin(i * 1.6) * 0.06));
  } else if (kind === 'painting') {
    add(BOX, PAL.wood, 0, 0, 0).scale.set(0.5, 0.4, 0.04);
    add(BOX, '#7fb7d9', 0, 0.05, -0.025).scale.set(0.42, 0.18, 0.01);
    add(BOX, '#57a253', 0, -0.09, -0.025).scale.set(0.42, 0.12, 0.01);
  } else if (kind === 'blade') {
    add(BOX, '#d8dde3', 0, -0.32, 0).scale.set(0.06, 0.55, 0.02);
    add(BOX, '#e1b440', 0, -0.04, 0).scale.set(0.2, 0.04, 0.05);
    add(BOX, PAL.leather, 0, 0.06, 0).scale.set(0.05, 0.14, 0.05);
  } else if (kind === 'fork') {
    add(BOX, PAL.wood, 0, -0.1, 0).scale.set(0.05, 0.9, 0.05);
    add(BOX, PAL.iron, 0, -0.58, 0).scale.set(0.22, 0.05, 0.04);
    add(BOX, '#e0c060', 0, -0.68, -0.02).scale.set(0.26, 0.14, 0.18);    // a forkful of hay
  } else if (kind === 'currycomb') {
    add(BOX, PAL.wood, 0, 0, 0).scale.set(0.2, 0.08, 0.12);
    add(BOX, '#3a3d42', 0, -0.05, 0).scale.set(0.18, 0.03, 0.1);
  } else if (kind === 'parcel') {
    add(BOX, '#c9a46a', 0, 0, 0).scale.set(0.3, 0.2, 0.24);
    add(BOX, PAL.cloth, 0, 0, 0).scale.set(0.32, 0.22, 0.05);
    add(BOX, PAL.cloth, 0, 0, 0).scale.set(0.05, 0.22, 0.26);
  } else if (kind === 'brush') {
    add(BOX, PAL.wood, 0, 0, 0).scale.set(0.04, 0.3, 0.04);
    add(BOX, '#c0392b', 0, -0.17, 0).scale.set(0.05, 0.07, 0.05);
  } else if (kind === 'lute') {
    add(new THREE.SphereGeometry(0.17, 10, 8), '#b0773a', 0, 0, 0).scale.set(1, 1.2, 0.5);
    add(BOX, '#6b3a26', 0, 0.3, 0).scale.set(0.06, 0.36, 0.04);
  }
  g.visible = false;
  return g;
}
// The stable's horse, facing -z like the people: body, legs, a neck and head on a pivot so the
// view can bow it to the trough, and a tail to swish.
export function horse() {
  const g = new THREE.Group();
  const add = (color, x, y, z, sx, sy, sz, parent = g) => {
    const m = new THREE.Mesh(BOX, mat(color)); m.position.set(x, y, z); m.scale.set(sx, sy, sz);
    m.castShadow = true; parent.add(m); return m;
  };
  const coat = '#8a5a3b', dark = '#4a3324';
  add(coat, 0, 1.0, 0, 0.62, 0.62, 1.5);
  for (const [x, z] of [[-0.2, -0.55], [0.2, -0.55], [-0.2, 0.55], [0.2, 0.55]]) {
    add(coat, x, 0.38, z, 0.16, 0.76, 0.16);
    add(dark, x, 0.04, z, 0.18, 0.08, 0.18);
  }
  const neck = new THREE.Group(); neck.position.set(0, 1.25, -0.65); g.add(neck);
  add(coat, 0, 0.3, -0.1, 0.32, 0.7, 0.34, neck).rotation.x = -0.45;
  add(coat, 0, 0.62, -0.42, 0.3, 0.3, 0.62, neck);
  add(dark, 0, 0.62, -0.74, 0.26, 0.24, 0.06, neck);                    // the nose
  add(dark, 0, 0.5, 0.0, 0.08, 0.5, 0.3, neck).rotation.x = -0.45;      // the mane
  for (const x of [-0.1, 0.1]) add(coat, x, 0.82, -0.25, 0.07, 0.14, 0.07, neck);   // ears
  for (const x of [-0.155, 0.155]) add('#1d1d1d', x, 0.68, -0.5, 0.02, 0.06, 0.06, neck);
  const tail = new THREE.Group(); tail.position.set(0, 1.2, 0.76); g.add(tail);
  add(dark, 0, -0.3, 0.06, 0.12, 0.6, 0.1, tail);
  g.userData = { neck, tail };
  return g;
}

// The hat a tailor made, worn on the head over (or instead of) a person's own cap.
export function wornHat() {
  const g = new THREE.Group();
  g.name = 'npc-worn-hat';
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.33, 0.05, 14), mat('#ffffff'));
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.22, 0.24, 14), mat('#ffffff'));
  const feather = new THREE.Mesh(BOX, mat('#fffaf0'));
  brim.position.y = 0; crown.position.y = 0.14; feather.position.set(0.18, 0.24, 0.05);
  feather.scale.set(0.05, 0.3, 0.08); feather.rotation.z = -0.5;
  for (const m of [brim, crown, feather]) { m.castShadow = true; g.add(m); }
  g.userData.tint = [brim, crown];
  g.position.y = 1.97;
  g.visible = false;
  return g;
}
export function setHatColour(g, hat) {
  if (!g) return;
  const c = HATS[hat] || HATS[0];
  for (const m of g.userData.tint || g.children.filter((o) => o.name === 'tint')) m.material.color.set(c);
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
  const deco = !!PIECES[t].deco;         // a decoration has no walls to preview
  for (const c of cells) {
    if (c.hidden) continue;              // a preview must not give the secret away
    const f = new THREE.Mesh(BOX, m);
    f.scale.set(CELL - 0.15, 0.2, CELL - 0.15);
    f.position.set(c.x * CELL, 0.12, c.z * CELL);
    g.add(f);
    if (deco) continue;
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

// A translucent slab per cell with a bright rim, for a whole building in hand. The cells are
// relative to the corner of the cell it was picked up by, and carry their own storey, so the
// view can move and turn the group as one.
export function ghostCells(cells) {
  const g = new THREE.Group();
  const fill = new THREE.MeshBasicMaterial({ color: PAL.ghostOk, transparent: true, opacity: 0.3, depthWrite: false });
  const rim = new THREE.MeshBasicMaterial({ color: PAL.ghostOk, transparent: true, opacity: 0.95, depthWrite: false });
  const T = 0.09, H = 0.3;
  for (const c of cells) {
    const x = (c.x + 0.5) * CELL, y = (c.y || 0) + 0.1, z = (c.z + 0.5) * CELL;
    const slab = new THREE.Mesh(BOX, fill);
    slab.scale.set(CELL - 0.12, 0.14, CELL - 0.12);
    slab.position.set(x, y, z);
    g.add(slab);
    for (const [ox, oz, sx, sz] of [
      [0, -CELL / 2, CELL, T], [0, CELL / 2, CELL, T],
      [-CELL / 2, 0, T, CELL], [CELL / 2, 0, T, CELL],
    ]) {
      const bar = new THREE.Mesh(BOX, rim);
      bar.scale.set(sx, H, sz);
      bar.position.set(x + ox, y, z + oz);
      g.add(bar);
    }
  }
  g.userData.mats = [fill, rim];
  g.renderOrder = 2;
  return g;
}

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

// A townsperson: the same little peg shape, with a colour and one badge so a
// guard, royal, merchant, chef, librarian, blacksmith or maid reads apart even in the cutaway view. A royal takes one
// of four looks (king, queen, duke, baron) but stays the same kind of person. The body,
// limbs and head are separate so the view can make them walk, talk, sit and stand. A chat
// is shown by the two turning towards each other and gesturing, not by a bubble.
export function npc(kind, variant) {
  const spec = kind === 'royal' && ROYALS[variant]
    ? { ...NPCS.royal, ...ROYALS[variant] }
    : (NPCS[kind] || NPCS.maid);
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
  } else if (spec.mark === 'librarian') {
    add(new THREE.CylinderGeometry(0.24, 0.24, 0.08, 12), spec.hat, 0, 1.8, 0);
    add(new THREE.CylinderGeometry(0.16, 0.18, 0.16, 12), spec.hat, 0, 1.9, 0);
  } else if (spec.mark === 'smith') {
    add(new THREE.CylinderGeometry(0.21, 0.22, 0.1, 12), spec.hat, 0, 1.78, 0);   // a dark cap
    add(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 12), spec.hat, 0, 1.66, 0);    // its band
    add(BOX, PAL.leather, 0, 0.94, -0.18).scale.set(0.5, 0.72, 0.04);           // a leather apron
    add(BOX, PAL.leather, 0, 1.3, -0.15).scale.set(0.22, 0.16, 0.04);           // its bib
    // The hammer rides in the left hand, so the view's hammering gesture swings it and a
    // borrowed library book in the other hand never gets in its way.
    const hammer = new THREE.Group();
    hammer.position.set(-0.03, -0.48, -0.06);
    add(BOX, PAL.wood, 0, -0.05, 0, hammer).scale.set(0.05, 0.36, 0.05);        // the shaft
    add(BOX, PAL.iron, 0, -0.25, 0, hammer).scale.set(0.24, 0.11, 0.13);        // the iron head
    arms[0].add(hammer);
  } else if (spec.mark === 'maid') {
    // A maid's white cap over a band, and a crisp apron with a bib.
    add(BOX, spec.hat, 0, 1.78, 0).scale.set(0.44, 0.05, 0.44);                 // cap band
    add(new THREE.CylinderGeometry(0.15, 0.21, 0.13, 12), spec.hat, 0, 1.88, 0); // cap top
    add(BOX, PAL.apron, 0, 0.96, -0.18).scale.set(0.48, 0.62, 0.04);            // apron
    add(BOX, PAL.apron, 0, 1.28, -0.15).scale.set(0.22, 0.12, 0.04);            // its bib
  } else if (spec.mark === 'baker') {
    // a floppy white cap and a flour-dusted apron
    add(new THREE.CylinderGeometry(0.22, 0.2, 0.12, 12), spec.hat, 0, 1.78, 0);
    add(new THREE.SphereGeometry(0.2, 10, 6), spec.hat, 0.05, 1.88, 0).scale.set(1.1, 0.6, 1);
    add(BOX, PAL.apron, 0, 0.96, -0.18).scale.set(0.5, 0.66, 0.04);
  } else if (spec.mark === 'farmer') {
    // a wide straw hat and a pitchfork
    add(new THREE.CylinderGeometry(0.4, 0.42, 0.04, 14), spec.hat, 0, 1.76, 0);
    add(new THREE.CylinderGeometry(0.16, 0.2, 0.16, 12), spec.hat, 0, 1.85, 0);
    add(BOX, PAL.wood, 0.5, 1.05, 0).scale.set(0.05, 1.5, 0.05);
    add(BOX, PAL.iron, 0.5, 1.82, 0).scale.set(0.22, 0.05, 0.05);
  } else if (spec.mark === 'innkeeper') {
    add(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 12), spec.hat, 0, 1.76, 0);
    add(BOX, PAL.linen, 0, 0.9, -0.18).scale.set(0.52, 0.5, 0.04);      // a bar apron
    add(BOX, PAL.linen, 0.4, 0.9, -0.05).scale.set(0.06, 0.3, 0.2);     // a cloth at the belt
  } else if (spec.mark === 'tailor') {
    add(new THREE.CylinderGeometry(0.26, 0.26, 0.06, 12), spec.hat, 0, 1.76, 0);
    add(new THREE.CylinderGeometry(0.17, 0.2, 0.16, 12), spec.hat, 0, 1.85, 0);
    add(BOX, '#f1c40f', 0, 1.2, -0.17).scale.set(0.5, 0.05, 0.04);      // a tape measure
    add(BOX, '#f1c40f', 0.14, 1.0, -0.17).scale.set(0.05, 0.4, 0.04);
  } else if (spec.mark === 'toymaker') {
    add(new THREE.CylinderGeometry(0.23, 0.23, 0.12, 12), spec.hat, 0, 1.78, 0);
    add(BOX, PAL.leather, 0, 0.94, -0.18).scale.set(0.48, 0.66, 0.04);
    add(BOX, '#e8cf98', -0.12, 1.05, -0.2).scale.set(0.12, 0.08, 0.02);   // a pocket of shavings
  } else if (spec.mark === 'child') {
    add(new THREE.CylinderGeometry(0.2, 0.21, 0.08, 12), spec.hat, 0, 1.76, 0);   // a little cap
    add(BOX, spec.hat, 0, 1.76, -0.22).scale.set(0.26, 0.03, 0.16);              // its peak
  } else if (spec.mark === 'gardener') {
    add(new THREE.CylinderGeometry(0.34, 0.36, 0.04, 14), spec.hat, 0, 1.76, 0);
    add(new THREE.CylinderGeometry(0.17, 0.2, 0.14, 12), spec.hat, 0, 1.84, 0);
    add(BOX, '#6b8f4a', 0, 0.94, -0.18).scale.set(0.48, 0.64, 0.04);
    add(BOX, PAL.iron, -0.46, 0.9, -0.05).scale.set(0.06, 0.3, 0.12);   // a trowel at the belt
  } else if (spec.mark === 'painter') {
    // a floppy beret and a paint-spotted smock
    add(new THREE.SphereGeometry(0.24, 12, 6), spec.hat, 0.04, 1.8, 0).scale.set(1.1, 0.4, 1.1);
    ['#c0392b', '#2e86c1', '#f1c40f'].forEach((c, i) => add(BOX, c, -0.12 + i * 0.12, 1.0 - i * 0.1, -0.19).scale.set(0.07, 0.07, 0.02));
  } else if (spec.mark === 'builder') {
    add(new THREE.CylinderGeometry(0.23, 0.24, 0.12, 12), spec.hat, 0, 1.78, 0);
    add(BOX, PAL.leather, 0, 0.78, -0.02).scale.set(0.62, 0.1, 0.38);       // a tool belt
    add(BOX, PAL.wood, 0.36, 0.7, -0.1).scale.set(0.05, 0.3, 0.05);         // a mallet in it
    add(BOX, PAL.wood, 0.36, 0.86, -0.1).scale.set(0.16, 0.1, 0.1);
    add(BOX, '#c9a46a', 0, 1.15, 0.28).scale.set(0.2, 0.7, 0.12);          // planks on the back
  } else if (spec.mark === 'stablehand') {
    add(new THREE.CylinderGeometry(0.25, 0.26, 0.1, 12), spec.hat, 0, 1.78, 0);
    add(BOX, PAL.leather, 0, 0.94, -0.18).scale.set(0.48, 0.66, 0.04);
    add(BOX, '#e0c060', 0.12, 1.25, -0.18).scale.set(0.05, 0.14, 0.02);   // a straw in the pocket
  } else if (spec.mark === 'bard') {
    // a feathered cap and the lute slung on the back
    add(new THREE.CylinderGeometry(0.22, 0.24, 0.12, 12), spec.hat, 0, 1.78, 0);
    add(BOX, PAL.cloth, 0.16, 1.92, 0.05).scale.set(0.05, 0.3, 0.08);      // a feather
    add(new THREE.SphereGeometry(0.2, 10, 8), '#b0773a', 0, 0.95, 0.28).scale.set(1, 1.2, 0.45);
    add(BOX, '#6b3a26', 0.12, 1.35, 0.28).scale.set(0.06, 0.6, 0.05);
  } else {
    add(new THREE.CylinderGeometry(0.25, 0.25, 0.08, 10), spec.hat, 0, 1.79, 0);
    add(BOX, PAL.wood, 0, 1.1, 0.3).scale.set(0.46, 0.56, 0.3);         // a pack on the back
    add(BOX, PAL.cloth, 0.45, 0.86, 0).scale.set(0.3, 0.34, 0.24);      // a satchel
  }
  // A book only shows in the hand while someone is actually carrying one, so the view
  // toggles this group rather than every person being built with a book.
  const book = new THREE.Group();
  book.name = 'npc-book';
  book.position.set(0, -0.5, -0.08);
  book.visible = false;
  add(BOX, PAL.gem, 0, 0, 0, book).scale.set(0.3, 0.07, 0.24);         // the cover
  add(BOX, PAL.linen, 0, 0.045, 0, book).scale.set(0.25, 0.03, 0.19);   // the pages
  arms[1].add(book);
  // A tidying maid sweeps with a broom in the sweeping hand; hidden until job === 'maid'.
  let broom = null;
  if (kind === 'maid') {
    broom = new THREE.Group();
    broom.name = 'npc-broom';
    broom.position.set(0.02, -0.46, -0.02);
    add(BOX, PAL.wood, 0, -0.25, 0, broom).scale.set(0.05, 0.5, 0.05);     // the handle
    add(BOX, PAL.cloth, 0, -0.52, 0, broom).scale.set(0.24, 0.08, 0.14);   // the bristles
    broom.visible = false;
    arms[1].add(broom);
  }
  // A plate only shows in the hand while a chef is carrying one to or from a table.
  const plate = new THREE.Group();
  plate.name = 'npc-plate';
  plate.position.set(0, -0.46, -0.1);
  plate.visible = false;
  add(new THREE.CylinderGeometry(0.14, 0.11, 0.035, 12), PAL.linen, 0, 0, 0, plate);
  add(BOX, PAL.flame, 0, 0.03, 0, plate).scale.set(0.12, 0.03, 0.12);   // a little food on top
  arms[0].add(plate);
  // A merchant carries one crate from the stock room to the shop.
  const crate = new THREE.Group();
  crate.name = 'npc-crate';
  crate.position.set(0, -0.5, -0.12);
  crate.visible = false;
  add(BOX, PAL.wood, 0, 0, 0, crate).scale.set(0.48, 0.4, 0.48);
  add(BOX, PAL.trim, 0, 0.14, 0, crate).scale.set(0.5, 0.05, 0.5);
  arms[0].add(crate);
  // The town's goods, one of which may be in hand at a time (the view picks by name).
  const held = {};
  for (const k of ['loaf', 'flour', 'sheaf', 'mug', 'empty', 'hat', 'can', 'lute', 'ball', 'horse', 'posy', 'painting', 'brush', 'parcel', 'blade', 'fork', 'currycomb']) {
    held[k] = heldThing(k);
    held[k].position.set(0, -0.5, -0.12);
    arms[0].add(held[k]);
  }
  // A hat from the tailor sits on top of the person's own, a little larger.
  const hat = wornHat();
  body.add(hat);
  // A posy someone was given rides in the other hand, whatever the first one holds.
  const posy = heldThing('posy');
  posy.position.set(0, -0.48, -0.1);
  arms[1].add(posy);
  // A child is the same peg person, smaller.
  if (kind === 'child') g.scale.setScalar(0.72);
  g.userData = { body, legs, arms, head, book, broom, plate, crate, held, hat, posy, variant: kind === 'royal' ? variant : null };
  return g;
}
