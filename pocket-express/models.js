/* Pocket Express: every model, built in code.

   Nothing here is loaded from a file. Each model is a THREE.Group of boxes and cylinders
   with flat shading and a colour from PAL, like painted wooden toys. Sizes are in the
   sim's units (the rails are 1 apart); a vehicle faces +x with y = 0 at the top of the
   rails and its middle at the origin.

     makeLoco(), makeCarriage(colour)   then roll(model, distance) turns the wheels
     makeTrack(layout, poseOn)          roadbed, sleepers and rails for every piece
     makeGround()                       the grass plane under the layout
     makeScenery(item)                  a tree, bush, rock, house or built building
     makeStation(pose)                  a passenger platform; its lamp lit if someone is going there
     makeWagon(kind)                    an open or flat wagon, a van or a tanker, with its loads
     makeBusiness(pose)                 a business: its platform (or yard), crates and building
     makeCargoStation(pose)             a goods platform serving the businesses near it
     makePuff()                         one puff of steam */

import * as THREE from 'three';

// ---------- constants ----------
export const PAL = {
  loco: '#3f8062', locoDark: '#2c2b33', wheel: '#c9503c', brass: '#e3b34d', cream: '#f3ead6',
  carriages: ['#d9694a', '#e8b94a'], glass: '#3b4b5e', under: '#4a4652',
  bed: '#d9cba9', sleeper: '#8b5d3f', rail: '#8d95a1',
  grass: '#94c47d', sky: '#c5dced',
  leaf: ['#4f9a5b', '#3f8752', '#69ab5e'], trunk: '#7b5437', rock: '#a9a5a1',
  wall: '#f4e6c9', roof: '#c9573f', door: '#7b5437',
  steam: '#ffffff', lamp: '#fff3c4', lampLit: '#ffd54a',
  wagons: { open: '#6f8f4e', flat: '#8b5d3f', van: '#5b7fa6', tanker: '#e9e2d2' },
  goods: { logs: '#8a5a34', stone: '#b4aea6', planks: '#e0b97e', planksDark: '#c99a5c', bricks: '#b5523b',
    grain: '#e8cf7a', flour: '#f4efe4', milk: '#ffffff', bread: '#c98a3c' },
  goodsEdge: '#c9b48a', farm: '#b84a3a', field: '#d7c063', stone: '#c9c2b4', bricks: '#b5523b', thatch: '#d8b45a',
};
export const RAIL_TOP = 0.24;     // where a vehicle's y = 0 goes
const BED_H = 0.06, SLEEPER_H = 0.08, RAIL_H = 0.1;
const SLEEPER_GAP = 0.8, CURVE_STEPS = 10;

// ---------- building blocks ----------
const mats = new Map();
function mat(colour, extra) {
  const key = colour + (extra ? JSON.stringify(extra) : '');
  if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial({ color: colour, flatShading: true, roughness: 0.85, metalness: 0, ...extra }));
  return mats.get(key);
}
function box(w, h, d, colour, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(colour));
  m.position.set(x, y, z);
  return m;
}
// upright by default; axis 'x' lays it along the vehicle, 'z' across it (an axle)
function cyl(rTop, rBottom, h, sides, colour, x = 0, y = 0, z = 0, axis = 'y') {
  const g = new THREE.CylinderGeometry(rTop, rBottom, h, sides);
  if (axis === 'x') g.rotateZ(-Math.PI / 2);
  if (axis === 'z') g.rotateX(Math.PI / 2);
  const m = new THREE.Mesh(g, mat(colour));
  m.position.set(x, y, z);
  return m;
}
function group(...parts) { const g = new THREE.Group(); g.add(...parts); return g; }

// A wheel is a group at its axle, so its crank pin goes round with it.
function wheel(r, colour, x, z, pin) {
  const side = Math.sign(z);
  const g = group(cyl(r, r, 0.14, 12, colour, 0, 0, 0, 'z'), cyl(r * 0.35, r * 0.35, 0.18, 8, PAL.locoDark, 0, 0, 0, 'z'));
  if (pin) g.add(box(0.12, 0.12, 0.08, PAL.brass, pin, 0, side * 0.1));
  g.position.set(x, r, z);
  g.userData.r = r;
  return g;
}

// ---------- the vehicles ----------
export function makeLoco() {
  const g = new THREE.Group();
  const wheels = [], rods = [];
  g.add(
    box(3.4, 0.22, 1.1, PAL.locoDark, 0, 0.62, 0),                    // frame
    cyl(0.5, 0.5, 1.9, 12, PAL.loco, 0.35, 1.2, 0, 'x'),              // boiler
    cyl(0.53, 0.53, 0.45, 12, PAL.locoDark, 1.5, 1.2, 0, 'x'),        // smokebox
    cyl(0.13, 0.13, 0.06, 8, PAL.lamp, 1.75, 1.2, 0, 'x'),            // lamp
    cyl(0.2, 0.15, 0.6, 8, PAL.locoDark, 1.45, 1.95, 0),              // chimney
    cyl(0.27, 0.22, 0.12, 8, PAL.brass, 1.45, 2.28, 0),               //   and its rim
    cyl(0.18, 0.24, 0.3, 8, PAL.brass, 0.45, 1.8, 0),                 // dome
    box(1.15, 1.35, 1.25, PAL.loco, -1.1, 1.38, 0),                   // cab
    box(1.45, 0.12, 1.45, PAL.cream, -1.1, 2.1, 0),                   //   roof
  // (cab side windows removed for visibility)

    box(0.16, 0.3, 1.25, PAL.wheel, 1.75, 0.62, 0),                   // buffer beam
    cyl(0.09, 0.09, 0.16, 6, PAL.locoDark, 1.88, 0.62, 0.4, 'x'),
    cyl(0.09, 0.09, 0.16, 6, PAL.locoDark, 1.88, 0.62, -0.4, 'x'),
    box(0.3, 0.1, 0.16, PAL.locoDark, -1.85, 0.55, 0),                // coupling
  );
  for (const z of [0.5, -0.5]) {
    for (const x of [-1.1, -0.1, 0.9]) { const w = wheel(0.42, PAL.wheel, x, z, 0.22); wheels.push(w); g.add(w); }
    const rod = box(2.15, 0.08, 0.05, PAL.brass, -0.1, 0.42, Math.sign(z) * 0.66);
    rods.push({ mesh: rod, x: -0.1, y: 0.42, r: 0.22 });
    g.add(rod);
  }
  // the reverser: a brass lever on the boiler between the dome and the chimney, pivoting at
  // its foot. It leans forward for forward and back for reverse (the page tips it and moves
  // it to the driver's side, where it is in sight from the Driver seat)
  const reverser = group(
    box(0.07, 0.5, 0.07, PAL.brass, 0, 0.25, 0),
    cyl(0.07, 0.07, 0.1, 8, PAL.wheel, 0, 0.52, 0, 'z'),
    box(0.22, 0.08, 0.16, PAL.locoDark, 0, 0.02, 0),
  );
  reverser.position.set(0.95, 1.6, 0.3);
  g.add(reverser);
  g.userData = { wheels, rods, chimney: new THREE.Vector3(1.45, 2.4, 0), reverser };
  return g;
}

export function makeCarriage(colour = PAL.carriages[0]) {
  const g = new THREE.Group();
  const wheels = [];
  g.add(
    box(3.0, 0.18, 1.1, PAL.under, 0, 0.55, 0),
    box(3.1, 0.12, 1.36, PAL.cream, 0, 1.75, 0),
    box(2.5, 0.1, 0.8, PAL.cream, 0, 1.85, 0),
  );
  // coupler (bends toward car behind)
  const couplerBack = box(0.7, 0.08, 0.18, PAL.locoDark, -1.65, 0.55, 0);
  couplerBack.userData.isCoupler = 'back';
  g.add(couplerBack);
  // walls with window gaps (passenger-style) in all views: each side is one thin skin —
  // bands above and below the windows, mullions between them — so the inside is hollow and
  // open along its length, and the seated people show from outside and from the Passenger seat
  const wallCol = colour || '#d9694a';
  const bodyBottom = 0.635, bodyTop = 1.685, bodyDepth = 1.2;
  const winY = 1.34, winH = 0.42;
  const bottomH = winY - winH / 2 - bodyBottom;
  const topH = bodyTop - (winY + winH / 2);
  const skinD = 0.08, skinZ = bodyDepth / 2 - skinD / 2;   // thin skins, faces flush with the body
  const uprights = [
    { x: -1.35, w: 0.2 },
    { x: -0.7, w: 0.18 },
    { x: 0, w: 0.18 },
    { x: 0.7, w: 0.18 },
    { x: 1.35, w: 0.2 },
  ];
  for (const z of [skinZ, -skinZ]) {
    if (bottomH > 0.01) g.add(box(2.9, bottomH, skinD, wallCol, 0, bodyBottom + bottomH / 2, z));
    if (topH > 0.01) g.add(box(2.9, topH, skinD, wallCol, 0, winY + winH / 2 + topH / 2, z));
    for (const u of uprights) g.add(box(u.w, winH, skinD, wallCol, u.x, winY, z));
  }
  // the ends are closed, so the hollow inside cannot be seen through the front or back
  for (const x of [1.37, -1.37]) g.add(box(0.16, bodyTop - bodyBottom, bodyDepth, wallCol, x, (bodyBottom + bodyTop) / 2, 0));
  for (const z of [0.5, -0.5]) for (const x of [-0.95, 0.95]) { const w = wheel(0.3, PAL.under, x, z, 0.14); wheels.push(w); g.add(w); }
  g.add(
    box(2.6, 0.18, 0.35, '#7b5437', 0, 0.64, 0.32),
    box(2.6, 0.18, 0.35, '#7b5437', 0, 0.64, -0.32),
  );
  const interior = [];
  const shirtColors = ['#e35a4a', '#4a7fe3', '#e3b34d', '#6ab04c', '#9b59b6', '#1abc9c', '#ff8c42', '#5dade2'];
  const seats = [
    { x: -1.0, z: 0.25 }, { x: -0.5, z: 0.25 }, { x: 0.0, z: 0.25 }, { x: 0.5, z: 0.25 },
    { x: -1.0, z: -0.25 }, { x: -0.5, z: -0.25 }, { x: 0.0, z: -0.25 }, { x: 0.5, z: -0.25 },
  ];
  for (let i = 0; i < seats.length; i++) {
    const pg = new THREE.Group();
    pg.add(
      cyl(0.14, 0.16, 0.4, 6, shirtColors[i % shirtColors.length], 0, 0.2, 0),
      cyl(0.16, 0.16, 0.12, 6, '#f0c9a0', 0, 0.48, 0),
    );
    pg.position.set(seats[i].x, 0.72, seats[i].z);
    pg.visible = false;
    g.add(pg);
    interior.push(pg);
  }
  g.userData = { wheels, rods: [], interiorPassengers: interior };
  return g;
}

// Turn a vehicle's wheels (and carry its coupling rods round) for `dist` of running.
export function roll(model, dist) {
  for (const w of model.userData.wheels) w.rotation.z = -dist / w.userData.r;
  for (const rod of model.userData.rods) {
    const a = -dist / 0.42;
    rod.mesh.position.x = rod.x + rod.r * Math.cos(a);
    rod.mesh.position.y = rod.y + rod.r * Math.sin(a);
  }
}

// ---------- the track ----------
export function makeTrack(layout, poseOn) {
  // every piece as short straight runs: one for a straight, CURVE_STEPS for a curve
  const runs = [], sleepers = [];
  for (const p of layout.pieces) {
    const steps = p.kind === 'curve' ? CURVE_STEPS : 1;
    for (let i = 0; i < steps; i++) runs.push([poseOn(p, p.len * i / steps), poseOn(p, p.len * (i + 1) / steps)]);
    const n = Math.max(1, Math.round(p.len / SLEEPER_GAP));
    for (let i = 0; i < n; i++) sleepers.push(poseOn(p, p.len * (i + 0.5) / n));
  }
  const g = new THREE.Group();
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3(), scale = new THREE.Vector3();
  // a unit-long box stretched between two points on the ground
  const span = (mesh, i, ax, az, bx, bz, y, extra = 0) => {
    const len = Math.hypot(bx - ax, bz - az);
    q.setFromAxisAngle(up, -Math.atan2(bz - az, bx - ax));
    m4.compose(pos.set((ax + bx) / 2, y, (az + bz) / 2), q, scale.set(len + extra, 1, 1));
    mesh.setMatrixAt(i, m4);
  };

  const bed = new THREE.InstancedMesh(new THREE.BoxGeometry(1, BED_H, 1.9), mat(PAL.bed), runs.length);
  const rails = new THREE.InstancedMesh(new THREE.BoxGeometry(1, RAIL_H, 0.1), mat(PAL.rail, { roughness: 0.5, metalness: 0.3 }), runs.length * 2);
  runs.forEach(([a, b], i) => {
    span(bed, i, a.x, a.z, b.x, b.z, BED_H / 2, 0.16);       // overlapped, so curves leave no wedges
    for (const [k, side] of [[0, 0.5], [1, -0.5]]) {
      span(rails, i * 2 + k, a.x - Math.sin(a.h) * side, a.z + Math.cos(a.h) * side,
        b.x - Math.sin(b.h) * side, b.z + Math.cos(b.h) * side, BED_H + SLEEPER_H + RAIL_H / 2, 0.02);
    }
  });
  const ties = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, SLEEPER_H, 1.5), mat(PAL.sleeper), sleepers.length);
  sleepers.forEach((s, i) => {
    q.setFromAxisAngle(up, -s.h);
    m4.compose(pos.set(s.x, BED_H + SLEEPER_H / 2, s.z), q, scale.set(1, 1, 1));
    ties.setMatrixAt(i, m4);
  });
  g.add(bed, ties, rails);
  for (const p of layout.pieces) {
    if (p.switchId != null) {
      const at = poseOn(p, p.len), branch = layout.branches.find((b) => b.id === p.switchId);
      const x = at.x - Math.sin(p.h) * 0.9, z = at.z + Math.cos(p.h) * 0.9;
      const active = !!layout.switches[p.switchId];
      const base = box(0.65, 0.12, 0.65, PAL.cream, x, 0.22, z);
      const pivot = box(0.24, 0.24, 0.24, PAL.wheel, x, 0.42, z);
      const lever = box(1, 0.14, 0.16, PAL.brass, x, 0.52, z);
      lever.rotation.y = -p.h + (active ? branch.side * Math.PI / 6 : 0);
      for (const part of [base, pivot, lever]) part.userData = { switchId: p.switchId, active };
      g.add(base, pivot, lever);
    }
    if (p.branchId != null && p.kind === 'straight' && p.next.length === 0) {
      const at = poseOn(p, p.len), stop = box(0.2, 0.5, 1.6, PAL.wheel, at.x, 0.3, at.z);
      stop.rotation.y = -p.h;
      g.add(stop);
    }
  }
  g.userData = { runs: runs.length, sleepers: sleepers.length };
  return g;
}

// ---------- the ground ----------
export function makeGround() {
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), mat(PAL.grass));
  ground.rotation.x = -Math.PI / 2;
  return ground;
}

// ---------- scenery ----------
export function makeScenery(item) {
  const g = new THREE.Group();
  const n = Math.round(item.rot * 100);          // the item's own small dice: its rotation
  if (item.kind === 'tree') {
    const leaf = PAL.leaf[n % PAL.leaf.length];
    g.add(cyl(0.14, 0.2, 0.7, 6, PAL.trunk, 0, 0.35, 0),
      cyl(0, 0.95, 1.1, 7, leaf, 0, 1.15, 0), cyl(0, 0.72, 1.0, 7, leaf, 0, 1.8, 0), cyl(0, 0.48, 0.85, 7, leaf, 0, 2.4, 0));
  } else if (item.kind === 'bush') {
    g.add(cyl(0.35, 0.6, 0.55, 6, PAL.leaf[n % PAL.leaf.length], 0, 0.27, 0), cyl(0.22, 0.4, 0.4, 6, PAL.leaf[(n + 1) % PAL.leaf.length], 0.45, 0.2, 0.2));
  } else if (item.kind === 'rock') {
    g.add(cyl(0.3, 0.55, 0.45, 5, PAL.rock, 0, 0.22, 0), cyl(0.15, 0.3, 0.28, 5, PAL.rock, 0.5, 0.14, -0.15));
  } else if (item.kind !== 'house') {
    g.add(makeBuilding(item.kind));
  } else {
    const roof = cyl(0, 1.55, 0.9, 4, PAL.roof, 0, 1.75, 0);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1, 1, 0.82);
    g.add(box(1.9, 1.3, 1.5, PAL.wall, 0, 0.65, 0), roof,
      box(0.4, 0.75, 0.06, PAL.door, 0, 0.38, 0.76), box(0.4, 0.4, 0.06, PAL.glass, -0.58, 0.8, 0.76), box(0.4, 0.4, 0.06, PAL.glass, 0.58, 0.8, 0.76),
      box(0.28, 0.6, 0.28, PAL.roof, 0.5, 1.85, -0.2));
  }
  g.position.set(item.x, 0, item.z);
  g.rotation.y = item.rot;
  g.scale.setScalar(['tree', 'bush', 'rock'].includes(item.kind) ? item.size : 1);
  return g;
}

// A station stands beside the rails: the platform runs along +x on the +z side, the same
// side as a switch lever. Before track reaches it a stop board marks the grid point to aim
// for; once connected, the track's own buffer takes its place.
export function makeStation(pose) {
  const g = new THREE.Group();
  const z = 0.35;
  g.add(
    box(6, 0.22, 1.4, PAL.bed, 0, 0.11, z),
    box(6.2, 0.08, 1.5, PAL.cream, 0, 0.26, z),
    box(1.4, 0.1, 1.2, PAL.bed, 0, 0.05, 0.1),
    box(1.8, 0.12, 0.42, PAL.sleeper, -0.9, 0.58, z + 0.12),
    box(1.8, 0.48, 0.12, PAL.sleeper, -0.9, 0.84, z + 0.4),
    box(5.8, 0.14, 2.0, PAL.roof, 0, 2.12, z),
    box(5.8, 0.08, 2.1, PAL.cream, 0, 2.23, z),
    box(0.14, 1.85, 0.14, PAL.trunk, 2.5, 1.0, z + 0.55),
    box(1.25, 0.5, 0.1, PAL.loco, 2.5, 1.72, z + 0.55),
    cyl(0.16, 0.16, 0.06, 8, PAL.brass, 2.02, 1.72, z + 0.62, 'x'),
    cyl(0.16, 0.16, 0.06, 8, PAL.brass, 2.98, 1.72, z + 0.62, 'x'),
  );
  for (const x of [-2.6, 2.6]) for (const zz of [z - 0.55, z + 0.55]) {
    g.add(box(0.14, 1.9, 0.14, PAL.trunk, x, 1.15, zz));
  }
  g.add(cyl(0.08, 0.11, 1.5, 8, PAL.trunk, -2.6, 0.75, 0.9),
    pose.lit ? box(0.36, 0.36, 0.36, PAL.lampLit, -2.6, 1.62, 0.9) : box(0.3, 0.3, 0.3, PAL.lamp, -2.6, 1.62, 0.9));
  // lit: someone on board is going here, and a little flag says so from across the table
  if (pose.lit) g.add(box(0.05, 0.8, 0.05, PAL.locoDark, -2.6, 2.2, 0.9), box(0.5, 0.32, 0.04, PAL.lampLit, -2.33, 2.45, 0.9));
  if (!pose.connected) {
    g.add(cyl(0.1, 0.15, 1.15, 8, PAL.cream, 0, 0.58, 0),
      cyl(0.32, 0.32, 0.1, 8, PAL.wheel, 0, 1.25, 0, 'x'));
  }
  // waiting people: fill along the platform in front of the bench
  const people = Number.isFinite(pose.wait) ? Math.max(0, Math.min(12, Math.floor(pose.wait))) : 0;
  const shirtColors = ['#e35a4a', '#4a7fe3', '#e3b34d', '#6ab04c', '#9b59b6', '#1abc9c'];
  const slots = [-2.2, -1.4, -0.6, 0.2, 1.0, 1.8, -2.0, -1.2, -0.4, 0.4, 1.2, 2.0];
  const rowZ = [z - 0.15, z - 0.15, z - 0.15, z - 0.15, z - 0.15, z - 0.15, z + 0.15, z + 0.15, z + 0.15, z + 0.15, z + 0.15, z + 0.15];
  for (let i = 0; i < people && i < slots.length; i++) {
    const px = slots[i];
    const pz = rowZ[i];
    const pg = new THREE.Group();
    pg.add(
      cyl(0.22, 0.26, 0.55, 8, shirtColors[i % shirtColors.length], 0, 0.28, 0),
      cyl(0.28, 0.28, 0.18, 8, '#3a3a3a', 0, 0.64, 0),
      cyl(0.18, 0.18, 0.2, 8, '#f0c9a0', 0, 0.83, 0),
    );
    pg.position.set(px, 0.34, pz);
    g.add(pg);
  }
  g.position.set(pose.x, 0, pose.z);
  g.rotation.y = -pose.h;
  g.userData = { stationId: pose.id, connected: !!pose.connected, wait: people };
  return g;
}

// ---------- goods wagons ----------
/* An open wagon (logs, stone), a flat wagon (planks, bricks), a van (sacks of grain and
   flour, out of sight) and a tanker (milk). Each faces +x like the coaches, rolls on four
   wheels, and keeps the meshes of each load it can carry in userData.loads[good], one per
   load, for the page to show as many as it holds. */
export function makeWagon(kind) {
  const g = new THREE.Group();
  const wheels = [], loads = {};
  const len = { open: 2.8, flat: 3.0, van: 2.8, tanker: 2.8 }[kind] || 2.8;
  const body = PAL.wagons[kind] || PAL.under;
  g.add(box(len - 0.2, 0.16, 1.05, PAL.under, 0, 0.52, 0));                        // underframe
  const couplerBack = box(0.5, 0.08, 0.18, PAL.locoDark, -len / 2 - 0.1, 0.52, 0);
  couplerBack.userData.isCoupler = 'back';
  g.add(couplerBack);
  for (const z of [0.5, -0.5]) for (const x of [-len * 0.3, len * 0.3]) {
    const w = wheel(0.3, PAL.under, x, z, 0); wheels.push(w); g.add(w);
  }
  const keep = (good, mesh) => { mesh.visible = false; (loads[good] = loads[good] || []).push(mesh); g.add(mesh); };
  if (kind === 'open') {
    g.add(box(len - 0.2, 0.12, 1.25, body, 0, 0.66, 0),
      box(len - 0.2, 0.5, 0.1, body, 0, 0.95, 0.6), box(len - 0.2, 0.5, 0.1, body, 0, 0.95, -0.6),
      box(0.1, 0.5, 1.25, body, len / 2 - 0.15, 0.95, 0), box(0.1, 0.5, 1.25, body, -len / 2 + 0.15, 0.95, 0));
    [[0.25, 1.06], [-0.25, 1.06], [0, 1.36], [-0.3, 1.36]].forEach(([z, y], i) =>
      keep('logs', cyl(0.17, 0.17, len - 0.5, 7, i % 2 ? PAL.goods.logs : PAL.trunk, 0, y, z, 'x')));
    [-0.85, -0.28, 0.28, 0.85].forEach((x) => keep('stone', cyl(0.26, 0.36, 0.42, 5, PAL.goods.stone, x * (len - 0.6) / 1.7, 0.92, 0)));
  } else if (kind === 'flat') {
    g.add(box(len - 0.1, 0.14, 1.3, body, 0, 0.66, 0));
    for (const x of [-len / 2 + 0.25, len / 2 - 0.25]) for (const z of [0.58, -0.58]) g.add(box(0.08, 0.5, 0.08, PAL.locoDark, x, 0.95, z));
    for (let k = 0; k < 4; k++) keep('planks', box(len - 0.7, 0.13, 1.0, k % 2 ? PAL.goods.planks : PAL.goods.planksDark, 0, 0.8 + k * 0.14, 0));
    [-0.9, -0.3, 0.3, 0.9].forEach((x) => keep('bricks', box(0.52, 0.42, 0.95, PAL.goods.bricks, x * (len - 0.6) / 1.8, 0.94, 0)));
  } else if (kind === 'van') {
    g.add(box(len - 0.3, 1.0, 1.25, body, 0, 1.12, 0),
      box(len - 0.1, 0.1, 1.42, PAL.cream, 0, 1.67, 0),
      box(0.7, 0.75, 0.04, PAL.cream, 0, 1.08, 0.64), box(0.7, 0.75, 0.04, PAL.cream, 0, 1.08, -0.64));
    // the sacks are out of sight, so a chalked tally on both sides says how many (one stroke a load)
    for (const good of ['grain', 'flour']) for (let k = 0; k < 4; k++) {
      const x = -len / 2 + 0.42 + k * 0.17;
      keep(good, group(box(0.07, 0.42, 0.03, PAL.goods[good], x, 1.12, 0.64), box(0.07, 0.42, 0.03, PAL.goods[good], x, 1.12, -0.64)));
    }
  } else {
    g.add(cyl(0.55, 0.55, len - 0.4, 12, body, 0, 1.18, 0, 'x'),
      cyl(0.2, 0.24, 0.24, 8, PAL.brass, 0, 1.8, 0),
      box(len - 0.3, 0.1, 1.15, PAL.under, 0, 0.66, 0));
    // a sight-glass on each side: a dark slot that fills with milk from the bottom, one step a load
    for (const z of [0.56, -0.56]) g.add(box(0.2, 0.74, 0.03, PAL.locoDark, len / 2 - 0.55, 1.18, z));
    for (let k = 0; k < 4; k++) {
      const y = 0.9 + k * 0.18;
      keep('milk', group(box(0.13, 0.15, 0.04, PAL.goods.milk, len / 2 - 0.55, y, 0.57), box(0.13, 0.15, 0.04, PAL.goods.milk, len / 2 - 0.55, y, -0.57)));
    }
  }
  g.userData = { wheels, rods: [], loads };
  return g;
}

// ---------- businesses ----------
/* A business stands beside the rails like a station: its goods platform along +x on the +z
   side, and its building BUILDING_SETBACK behind that, further from the track. The loads
   waiting on the platform are little crates in the colour of their goods: what it has made
   along the front, what has been delivered and not yet worked along the back. */
const BUILDING_SETBACK = 4;
// what each business takes and makes, for its goods board (the rules are sim.js's BUSINESSES)
const BUSINESS_TRADES = {
  forest: { takes: [], makes: ['logs'] }, farm: { takes: [], makes: ['grain', 'milk'] },
  sawmill: { takes: ['logs'], makes: ['planks'] }, mill: { takes: ['grain'], makes: ['flour'] },
  bakery: { takes: ['flour', 'milk'], makes: [] }, yard: { takes: ['planks', 'bricks'], makes: [] },
  quarry: { takes: [], makes: ['stone'] }, brickworks: { takes: ['stone'], makes: ['bricks'] },
};
const tree = (x, z, s = 1, leaf = PAL.leaf[0]) => group(
  cyl(0.14 * s, 0.2 * s, 0.7 * s, 6, PAL.trunk, x, 0.35 * s, z),
  cyl(0, 0.95 * s, 1.1 * s, 7, leaf, x, 1.15 * s, z), cyl(0, 0.72 * s, 1.0 * s, 7, leaf, x, 1.8 * s, z));
function gable(w, d, h, colour, y) {
  const roof = cyl(0, Math.hypot(w, d) / 2, h, 4, colour, 0, y + h / 2, 0);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(w / Math.hypot(w, d) * Math.SQRT2, 1, d / Math.hypot(w, d) * Math.SQRT2);
  return roof;
}
function businessBuilding(kind) {
  const g = new THREE.Group();
  if (kind === 'forest') {
    [[-1.6, -0.6, 1.1], [0, 0.4, 1.3], [1.5, -0.4, 1], [-0.6, 1.4, 0.9], [1.2, 1.5, 1.2]]
      .forEach(([x, z, s], i) => g.add(tree(x, z, s, PAL.leaf[i % PAL.leaf.length])));
    for (let i = 0; i < 3; i++) g.add(cyl(0.2, 0.2, 1.8, 7, PAL.goods.logs, 0.2, 0.2 + i * 0.3, -1.7 + i * 0.05, 'x'));
  } else if (kind === 'farm') {
    g.add(box(2.6, 1.5, 2, PAL.farm, -0.8, 0.75, 0.4), gable(2.8, 2.2, 1, PAL.roof, 1.5),
      box(0.8, 1.0, 0.05, PAL.cream, -0.8, 0.5, -0.62),
      cyl(0.55, 0.55, 2.4, 10, PAL.cream, 1.6, 1.2, 0.6), cyl(0, 0.6, 0.5, 10, PAL.roof, 1.6, 2.65, 0.6),
      box(2.4, 0.1, 1.2, PAL.field, 0.4, 0.05, -1.7));
    g.children[1].position.x = -0.8;
  } else if (kind === 'sawmill') {
    g.add(box(3.2, 1.4, 1.8, PAL.trunk, 0, 0.7, 0.3), gable(3.4, 2, 0.8, PAL.cream, 1.4),
      cyl(0.6, 0.6, 0.06, 14, PAL.rail, 1.9, 0.75, -0.6, 'z'),
      cyl(0.22, 0.22, 2.2, 7, PAL.goods.logs, -0.4, 0.22, -1.2, 'x'), cyl(0.22, 0.22, 2.2, 7, PAL.goods.logs, -0.4, 0.22, -1.65, 'x'));
  } else if (kind === 'mill') {
    g.add(box(2, 2.4, 1.8, PAL.stone, 0, 1.2, 0.3), gable(2.2, 2, 0.9, PAL.roof, 2.4),
      cyl(0.9, 0.9, 0.3, 12, PAL.trunk, 1.15, 0.95, 0.3, 'x'), cyl(0.3, 0.3, 0.34, 8, PAL.locoDark, 1.15, 0.95, 0.3, 'x'),
      box(0.5, 0.7, 0.05, PAL.door, 0, 0.35, -0.61));
  } else if (kind === 'bakery') {
    g.add(box(2.4, 1.5, 1.8, PAL.wall, 0, 0.75, 0.3), gable(2.6, 2, 0.9, PAL.roof, 1.5),
      box(0.3, 0.8, 0.3, PAL.bricks, 0.7, 2.2, 0.6),
      box(0.5, 0.8, 0.05, PAL.door, -0.5, 0.4, -0.61), box(0.7, 0.45, 0.05, PAL.glass, 0.45, 0.8, -0.61),
      box(1.2, 0.35, 0.08, PAL.goods.flour, 0, 1.25, -0.64), box(0.5, 0.18, 0.1, PAL.goods.bread, 0, 1.25, -0.69));
  } else if (kind === 'yard') {
    for (const [x, z, w, d] of [[0, 1.4, 3.4, 0.08], [-1.7, 0, 0.08, 2.8], [1.7, 0, 0.08, 2.8]]) g.add(box(w, 0.6, d, PAL.cream, x, 0.3, z));
    for (let i = 0; i < 4; i++) g.add(box(2, 0.14, 0.8, i % 2 ? PAL.goods.planks : PAL.goods.planksDark, -0.6, 0.07 + i * 0.15, 0.5));
    g.add(box(0.7, 0.5, 0.7, PAL.goods.bricks, 0.9, 0.25, 0.6), box(0.7, 0.5, 0.7, PAL.goods.bricks, 0.9, 0.75, 0.6),
      box(0.18, 3, 0.18, PAL.wheel, 1.2, 1.5, -0.7), box(2.4, 0.14, 0.14, PAL.wheel, 0.3, 2.95, -0.7),
      box(0.04, 0.9, 0.04, PAL.locoDark, -0.7, 2.45, -0.7));
  } else if (kind === 'quarry') {
    g.add(cyl(1.2, 1.9, 1.4, 6, PAL.goods.stone, -0.6, 0.7, 0.4), cyl(0.7, 1.2, 1.0, 5, PAL.rock, 1.2, 0.5, 0.7),
      cyl(0.4, 0.6, 0.5, 5, PAL.rock, 0.8, 0.25, -1.1), box(1, 0.5, 0.7, PAL.wagons.open, -0.8, 0.45, -1.3));
  } else {
    g.add(box(2.6, 1.4, 1.8, PAL.bricks, -0.3, 0.7, 0.3), gable(2.8, 2, 0.7, PAL.locoDark, 1.4),
      cyl(0.32, 0.42, 3.6, 8, PAL.bricks, 1.3, 1.8, 0.8), cyl(0.36, 0.36, 0.2, 8, PAL.locoDark, 1.3, 3.65, 0.8),
      box(0.6, 0.6, 0.05, PAL.lamp, -0.6, 0.45, -0.61));
  }
  return g;
}

/* A business beside the track has its own goods platform along +x on the +z side (like a
   station) and its building BUILDING_SETBACK behind. One standing on its own (pose.free) is
   its building with a yard in front, where its loads wait for a cargo station to send them. */
export function makeBusiness(pose) {
  const g = new THREE.Group();
  const free = !!pose.free;
  const z = free ? -2.7 : 0.35;                  // the middle of its platform or yard
  if (free) g.add(box(5, 0.08, 1.5, PAL.bed, 0, 0.04, z));
  else g.add(box(6, 0.22, 1.4, PAL.bed, 0, 0.11, z), box(6.2, 0.08, 1.5, PAL.goodsEdge, 0, 0.26, z));
  const floor = free ? 0.08 : 0.3;
  // the loads waiting: made ones at the front, delivered ones at the back
  const crates = (goods, row) => {
    let i = 0;
    for (const [good, n] of Object.entries(goods)) {
      for (let k = 0; k < n && i < 12; k++, i++) {
        const x = -2.2 + (i % 6) * 0.5 + (i >= 6 ? 0.25 : 0);
        g.add(box(0.4, 0.34, 0.4, PAL.goods[good] || PAL.cream, x, floor + 0.17 + (i >= 6 ? 0.34 : 0), z + row));
      }
    }
  };
  crates(pose.stock || {}, -0.3);
  crates(pose.inbox || {}, 0.25);
  // a goods board at the end: what it takes on the left, an arrow, what it makes on the
  // right, in the colours of the goods
  const def = BUSINESS_TRADES[pose.kind] || { takes: [], makes: [] };
  const bx = free ? 2.2 : 2.75, bz = z + 0.55;
  g.add(box(0.12, 1.7, 0.12, PAL.trunk, bx, 0.95, bz), box(1.6, 0.62, 0.1, PAL.cream, bx, 1.85, bz));
  def.takes.forEach((good, i) => g.add(box(0.28, 0.28, 0.06, PAL.goods[good], bx - 0.55 + i * 0.32, 1.85, bz - 0.05)));
  if (def.takes.length && def.makes.length) g.add(box(0.2, 0.08, 0.06, PAL.locoDark, bx + 0.05, 1.85, bz - 0.05));
  def.makes.forEach((good, i) => g.add(box(0.28, 0.28, 0.06, PAL.goods[good], bx + (def.takes.length ? 0.35 : -0.25) + i * 0.32, 1.85, bz - 0.05)));
  const building = businessBuilding(pose.kind);
  building.position.z = free ? 0 : BUILDING_SETBACK;
  g.add(building);
  g.position.set(pose.x, 0, pose.z);
  g.rotation.y = -pose.h;
  g.userData = { businessId: pose.id, kind: pose.kind };
  return g;
}

/* A cargo station: a goods platform beside the rails, with a little goods shed and a crane,
   that serves every business within reach. Its board shows a crate. */
export function makeCargoStation(pose) {
  const g = new THREE.Group();
  const z = 0.35;
  g.add(box(6, 0.22, 1.4, PAL.bed, 0, 0.11, z), box(6.2, 0.08, 1.5, PAL.goodsEdge, 0, 0.26, z),
    box(2.6, 1.3, 1.1, PAL.wagons.flat, -1.3, 0.95, z + 0.2), box(3, 0.14, 1.5, PAL.roof, -1.3, 1.67, z + 0.2),
    box(0.9, 0.9, 0.05, PAL.cream, -1.3, 0.75, z - 0.37),
    box(0.16, 2.6, 0.16, PAL.wheel, 1.4, 1.5, z + 0.45), box(1.6, 0.12, 0.12, PAL.wheel, 0.75, 2.75, z + 0.45),
    box(0.03, 0.8, 0.03, PAL.locoDark, 0.1, 2.3, z + 0.45), box(0.4, 0.3, 0.4, PAL.goods.logs, 0.1, 1.75, z + 0.45),
    box(0.12, 1.7, 0.12, PAL.trunk, 2.75, 0.95, z + 0.55), box(1.0, 0.62, 0.1, PAL.cream, 2.75, 1.85, z + 0.55),
    box(0.36, 0.3, 0.06, PAL.goods.planks, 2.75, 1.85, z + 0.5));
  g.position.set(pose.x, 0, pose.z);
  g.rotation.y = -pose.h;
  g.userData = { cargoId: pose.id };
  return g;
}

// The buildings that deliveries unlock, placed like trees on clear grass.
function makeBuilding(kind) {
  const g = new THREE.Group();
  if (kind === 'cottage') {
    g.add(box(2, 1.2, 1.5, PAL.wall, 0, 0.6, 0), gable(2.3, 1.8, 1.1, PAL.thatch, 1.2),
      box(0.4, 0.7, 0.05, PAL.door, 0, 0.35, 0.76), box(0.35, 0.35, 0.05, PAL.glass, -0.6, 0.75, 0.76),
      box(0.35, 0.35, 0.05, PAL.glass, 0.6, 0.75, 0.76), box(0.25, 0.6, 0.25, PAL.stone, 0.7, 2.1, -0.3));
  } else if (kind === 'barn') {
    g.add(box(2.8, 1.8, 2.2, PAL.farm, 0, 0.9, 0), gable(3, 2.4, 1.2, PAL.roof, 1.8),
      box(1.2, 1.3, 0.05, PAL.cream, 0, 0.65, 1.11), box(1.1, 0.08, 0.06, PAL.cream, 0, 0.65, 1.14));
  } else if (kind === 'windmill') {
    const sails = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const arm = box(0.16, 2.2, 0.06, PAL.cream, 0, 1.1, 0);
      const s = group(arm); s.rotation.z = i * Math.PI / 2; sails.add(s);
    }
    sails.position.set(0, 3.1, 0.9);
    g.add(cyl(0.7, 1.05, 3.2, 8, PAL.wall, 0, 1.6, 0), cyl(0, 0.85, 0.9, 8, PAL.roof, 0, 3.65, 0),
      cyl(0.12, 0.12, 0.4, 6, PAL.locoDark, 0, 3.1, 0.75, 'z'), sails, box(0.4, 0.7, 0.05, PAL.door, 0, 0.35, 0.98));
    g.userData.sails = sails;
  } else if (kind === 'watertower') {
    for (const [x, z] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) g.add(box(0.14, 2.2, 0.14, PAL.trunk, x, 1.1, z));
    g.add(cyl(1, 1, 1.2, 12, PAL.wagons.tanker, 0, 2.8, 0), cyl(0, 1.05, 0.45, 12, PAL.locoDark, 0, 3.62, 0),
      box(0.1, 0.1, 1.6, PAL.locoDark, 0, 2.2, 0));
  } else {
    g.add(box(1.8, 1.6, 3.2, PAL.stone, 0, 0.8, -0.3), gable(2, 3.4, 1.1, PAL.locoDark, 1.6),
      box(1.2, 3, 1.2, PAL.stone, 0, 1.5, 1.6), cyl(0, 0.85, 1.6, 4, PAL.locoDark, 0, 3.8, 1.6),
      box(0.5, 0.9, 0.05, PAL.door, 0, 0.45, 2.21), box(0.35, 0.5, 0.05, PAL.glass, 0, 2.4, 2.21));
    g.children[g.children.length - 3].rotation.y = Math.PI / 4;
  }
  return g;
}

// ---------- steam ----------
// Each puff has its own material, because each fades on its own.
const puffBox = new THREE.BoxGeometry(0.34, 0.34, 0.34);
export function makePuff() {
  const m = new THREE.Mesh(puffBox, new THREE.MeshStandardMaterial({ color: PAL.steam, flatShading: true, roughness: 1, transparent: true, opacity: 0, depthWrite: false }));
  m.visible = false;
  return m;
}
