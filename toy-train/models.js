/* Toy Train: every model, built in code.

   Nothing here is loaded from a file. Each model is a THREE.Group of boxes and cylinders
   with flat shading and a colour from PAL, like painted wooden toys. Sizes are in the
   sim's units (the rails are 1 apart); a vehicle faces +x with y = 0 at the top of the
   rails and its middle at the origin.

     makeLoco(), makeCarriage(colour)   then roll(model, distance) turns the wheels
     makeTrack(layout, poseOn)          roadbed, sleepers and rails for every piece
     makeGround()                       the grass plane under the layout
     makeScenery(item)                  a tree, bush, rock or house from the layout's list
     makeStation(pose)                  a platform and stop board at a grid-snapped station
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
  steam: '#ffffff', lamp: '#fff3c4',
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
  g.userData = { wheels, rods, chimney: new THREE.Vector3(1.45, 2.4, 0) };
  return g;
}

export function makeCarriage(colour = PAL.carriages[0]) {
  const g = new THREE.Group();
  const wheels = [];
  g.add(
    box(3.0, 0.18, 1.1, PAL.under, 0, 0.55, 0),
    box(2.9, 1.05, 1.2, colour, 0, 1.16, 0),
    box(3.1, 0.12, 1.36, PAL.cream, 0, 1.75, 0),
    box(2.5, 0.1, 0.8, PAL.cream, 0, 1.85, 0),
    box(0.3, 0.1, 0.16, PAL.under, -1.65, 0.55, 0),
    box(0.3, 0.1, 0.16, PAL.under, 1.65, 0.55, 0),
  );
  // side interior walls (red) - match glass window band y=1.34 h=0.42
  const wpD = 0.08, wpZ1 = 0.56, wpZ2 = -0.56;
  const wallTop = 1.7, wallBot = 0.6;
  const winY = 1.34, winH = 0.42;
  const bottomPanelH = winY - winH / 2 - wallBot;
  const topPanelH = wallTop - (winY + winH / 2);
  g.add(box(3.0, bottomPanelH, wpD, colour, 0, wallBot + bottomPanelH / 2, wpZ1));
  g.add(box(3.0, bottomPanelH, wpD, colour, 0, wallBot + bottomPanelH / 2, wpZ2));
  g.add(box(3.0, topPanelH, wpD, colour, 0, wallTop - topPanelH / 2, wpZ1));
  g.add(box(3.0, topPanelH, wpD, colour, 0, wallTop - topPanelH / 2, wpZ2));
  // uprights in window band (align gaps with glass panes at x=-1.05,-0.35,0.35,1.05 w=0.44)
  const uprights = [
    { x: -1.45, w: 0.22 },
    { x: -0.7, w: 0.18 },
    { x: 0, w: 0.18 },
    { x: 0.7, w: 0.18 },
    { x: 1.45, w: 0.22 },
  ];
  for (const u of uprights) {
    g.add(box(u.w, winH, wpD, colour, u.x, winY, wpZ1));
    g.add(box(u.w, winH, wpD, colour, u.x, winY, wpZ2));
  }
  // end interior walls (red) - match side top/base width
  g.add(box(0.16, wallTop - wallBot, 1.12, colour, -1.47, (wallBot + wallTop) / 2, 0));
  g.add(box(0.16, wallTop - wallBot, 1.12, colour, 1.47, (wallBot + wallTop) / 2, 0));
  // window panes: visible outside passenger view
  for (const x of [-1.05, -0.35, 0.35, 1.05]) {
    const w = box(0.44, 0.42, 1.22, PAL.glass, x, 1.34, 0);
    w.userData.isCarriageWindow = true;
    g.add(w);
  }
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
  g.scale.setScalar(item.kind === 'house' ? 1 : item.size);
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
    box(0.3, 0.3, 0.3, PAL.lamp, -2.6, 1.62, 0.9));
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

// ---------- steam ----------
// Each puff has its own material, because each fades on its own.
const puffBox = new THREE.BoxGeometry(0.34, 0.34, 0.34);
export function makePuff() {
  const m = new THREE.Mesh(puffBox, new THREE.MeshStandardMaterial({ color: PAL.steam, flatShading: true, roughness: 1, transparent: true, opacity: 0, depthWrite: false }));
  m.visible = false;
  return m;
}
