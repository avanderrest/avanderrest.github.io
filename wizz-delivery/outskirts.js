/* Wizz Delivery: what grows between the roads, and the country round the town. 3D only.

   Two things, both built once when the 3D town loads (view3d.js calls them):

   - fillBlocks: the green inside each block. A band of back gardens behind the houses
     (mown stripes, a patio, a shed or greenhouse, flowers, and a fence or hedge where the
     gardens end), and beyond them whatever a smooth noise says: lawn, a meadow, or a copse.
   - buildCountry: the world past the map's edge. Every road that leaves the map carries on
     as a country lane past a last few cottages, and the lanes join a ring of lanes round
     the town and an outer ring beyond it, so every road leads back to another. Between
     them, fields in a patchwork with hedgerows, woods, farms, sheep and bales.

   Nothing here is in the sim: it is scenery. The player and the traffic stay on the map.
   World units are tiles; x is the sim's x, z the sim's y. */

import * as THREE from 'three';

// ---------- constants ----------
const EXT = 46;              // how far past the map the country is painted, in tiles
const COUNTRY_PPT = 12;      // pixels per tile of the country's ground picture
const RING = 9;              // the lane round the town, this far out from the map
const OUTER = 30;            // the outer ring
const LANE_W = 1.4;
const LANE = '#5a5e62';
const VERGE = '#7f9a58';
const HEDGE = ['#3f6233', '#4a6e3a', '#365a2e'];
const FIELDS = {
  pasture: ['#7b9c54', '#86a65c', '#71924c', '#8aa860'],
  hay: ['#a9b867', '#b3bf72'],
  wheat: ['#d6bf6c', '#cdb262', '#dcc777'],
  plough: ['#7d5a3c', '#71513a'],
  rape: ['#e3d24a'],
  wood: ['#4f7238'],
};
const FLOWERS = ['#f4f1e6', '#f2d04a', '#e48ab0', '#b38ad8', '#f07f5a'];
const LAWN = '#6d8949';

const smooth = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;

export function surroundings({ sim, scene, models, have, place, stand, houseModels, coats, leaf }) {
  const { W, H, geo, hash2 } = sim;
  const h = (x, y) => hash2(Math.floor(x) | 0, Math.floor(y) | 0);
  const lambert = (c, extra) => new THREE.MeshLambertMaterial(Object.assign({ color: c }, extra));

  // smooth value noise, two octaves; 0..1
  function vnoise(x, y, cell, salt) {
    const gx = x / cell, gy = y / cell, ix = Math.floor(gx), iy = Math.floor(gy);
    const fx = smooth(gx - ix), fy = smooth(gy - iy);
    const v = (a, b) => hash2(a * 7 + salt, b * 13 - salt);
    return lerp(lerp(v(ix, iy), v(ix + 1, iy), fx), lerp(v(ix, iy + 1), v(ix + 1, iy + 1), fx), fy);
  }
  const wild = (x, y) => vnoise(x, y, 5, 11) * 0.7 + vnoise(x, y, 2, 29) * 0.3;

  // ---------- one instanced batch per kind of small thing ----------
  const batches = [];
  function batch(geometry, material, opts = {}) {
    const b = { geometry, material, items: [], ...opts };
    batches.push(b);
    return b;
  }
  const add = (b, mat, colour) => b.items.push([mat, colour]);
  function flush() {
    const c = new THREE.Color();
    for (const b of batches) {
      if (!b.items.length) continue;
      const m = new THREE.InstancedMesh(b.geometry, b.material, b.items.length);
      b.items.forEach(([mat, colour], i) => { m.setMatrixAt(i, mat); if (colour) m.setColorAt(i, c.set(colour)); });
      m.castShadow = b.shadow !== false; m.receiveShadow = true;
      m.frustumCulled = false;
      scene.add(m);
    }
  }
  const box = new THREE.BoxGeometry(1, 1, 1);
  const ball = new THREE.IcosahedronGeometry(1, 1);
  const flat = (c) => new THREE.MeshLambertMaterial({ color: c || '#ffffff', flatShading: true });
  const trunks = batch(new THREE.CylinderGeometry(0.045, 0.065, 0.5, 6), flat('#7a5636'));
  const crowns = batch(ball, flat());
  const cones = batch(new THREE.ConeGeometry(1, 1, 7), flat());
  const hedges = batch(box, flat());
  const fences = batch(box, lambert('#8a6a48'));
  const walls = batch(box, lambert('#ffffff'));
  const roofs = batch(new THREE.CylinderGeometry(1, 1, 1, 3), flat());
  const glass = batch(box, lambert('#dff1ec', { transparent: true, opacity: 0.6 }), { shadow: false });
  const blooms = batch(ball, flat(), { shadow: false });
  const wool = batch(box, lambert('#f2efe6'));
  const heads = batch(box, lambert('#2d2a28'));
  const bales = batch(new THREE.CylinderGeometry(1, 1, 1, 12), lambert('#d9b45a'));
  const boxAt = (b, x, y, z, rot, sx, sy, sz, colour) => add(b, place(x, y, z, rot, sx, sy, sz), colour);
  // a pitched roof: a three-sided prism lying along the building's length (its local z),
  // ridge up, eaves `half` either side, `rise` tall, sitting on walls `base` high
  const LIE = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
  const prism = (x, base, z, rot, half, rise, len, colour) =>
    add(roofs, place(x, base + rise / 3, z, rot, half / 0.866, rise / 1.5, len).multiply(LIE), colour);

  function tree(x, z, s, n, pine) {
    if (pine) {
      add(trunks, place(x, 0.12 * s, z, 0, s * 0.8, s * 0.5, s * 0.8));
      add(cones, place(x, 0.62 * s, z, n * 6, 0.32 * s, 0.95 * s, 0.32 * s), ['#3e6b3c', '#355f36', '#46733f'][Math.floor(n * 3)]);
      return;
    }
    add(trunks, place(x, 0.25 * s, z, 0, s));
    add(crowns, place(x, 0.68 * s, z, n * 9, 0.36 * s, 0.33 * s, 0.36 * s), leaf[Math.floor(n * 97) % leaf.length]);
    add(crowns, place(x + 0.08 * s, 0.98 * s, z - 0.05 * s, n * 5, 0.24 * s), leaf[Math.floor(n * 53 + 2) % leaf.length]);
  }

  // ======================================================================
  // The blocks
  // ======================================================================
  const builtAt = (x, y) => !!(sim.houseAt(x, y) || sim.restaurantAt(x, y));
  const inMap = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const openAt = (x, y) => {
    if (!inMap(x, y) || builtAt(x, y)) return false;
    const k = sim.kindAt(x, y);
    return k === '.' || k === 'T';
  };
  const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  // a back garden: open ground with a house beside it; `to` is the way to the house
  const garden = new Map();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!openAt(x, y)) continue;
    const d = N4.find(([dx, dy]) => inMap(x + dx, y + dy) && builtAt(x + dx, y + dy));
    if (d) garden.set(x + ',' + y, d);
  }
  const isGarden = (x, y) => garden.has(x + ',' + y);

  function fillBlocks(props) {
    const hasProp = (x, y) => props && props.has(x + ',' + y);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!openAt(x, y)) continue;
      const n = h(x * 3 + 1, y * 5 + 2), m = h(y * 7 + 3, x * 11 + 4);
      const to = garden.get(x + ',' + y);
      if (to) {
        const [tx, ty] = to;
        // where a garden meets open ground that is not a garden, its end: fence or hedge
        const hedged = h(Math.floor(x / 3) + 40, Math.floor(y / 3) + 9) < 0.4;
        for (const [dx, dy] of N4) {
          if (!openAt(x + dx, y + dy) || isGarden(x + dx, y + dy)) continue;
          const ex = x + 0.5 + dx * 0.5, ez = y + 0.5 + dy * 0.5, rot = dx ? Math.PI / 2 : 0;
          if (hedged) boxAt(hedges, ex, 0.13, ez, rot, 1.0, 0.26, 0.2, HEDGE[Math.floor(n * 3)]);
          else boxAt(fences, ex, 0.09, ez, rot, 1.0, 0.18, 0.035);
        }
        // between next-door gardens, a low fence along the garden's sides
        for (const [dx, dy] of N4) {
          if (dx === tx && dy === ty) continue;
          if (dx === -tx && dy === -ty) continue;
          if (!isGarden(x + dx, y + dy) || (dx < 0 || dy < 0)) continue;
          const ex = x + 0.5 + dx * 0.5, ez = y + 0.5 + dy * 0.5, rot = dx ? Math.PI / 2 : 0;
          if (h(x * 13 + dx, y * 17 + dy) < 0.55) boxAt(fences, ex, 0.06, ez, rot, 0.94, 0.12, 0.025);
        }
        // something in it, at the far end from the house
        const bx = x + 0.5 - tx * 0.22 + ty * (n - 0.5) * 0.4, bz = y + 0.5 - ty * 0.22 + tx * (n - 0.5) * 0.4;
        const face = Math.atan2(tx, ty);
        if (hasProp(x, y)) continue;
        if (m < 0.16) {
          boxAt(walls, bx, 0.13, bz, face, 0.3, 0.26, 0.24, ['#7d5b3c', '#5f7d6a', '#8a6a48'][Math.floor(n * 3)]);
          prism(bx, 0.26, bz, face, 0.17, 0.1, 0.28, '#4b4f55');
        } else if (m < 0.24) {
          add(glass, place(bx, 0.12, bz, face, 0.26, 0.24, 0.36));
        } else if (m < 0.5) {
          for (let i = 0; i < 4; i++) {
            const t = (i - 1.5) * 0.18;
            add(blooms, place(x + 0.5 - tx * 0.36 + ty * t, 0.05, y + 0.5 - ty * 0.36 + tx * t, 0, 0.06),
              FLOWERS[Math.floor(h(x * 5 + i, y * 3) * FLOWERS.length)]);
          }
        } else if (m < 0.62) {
          tree(bx, bz, 0.7 + n * 0.25, n, false);
        }
        continue;
      }
      // the middle of a block: lawn, meadow or copse, as the noise has it
      if (hasProp(x, y)) continue;
      const w = wild(x + 0.5, y + 0.5);
      if (w > 0.6) {
        const count = w > 0.7 ? 3 : 2;
        for (let i = 0; i < count; i++) {
          const a = h(x * 9 + i, y * 7 - i), b = h(y * 5 + i * 3, x * 3 + i);
          tree(x + 0.2 + a * 0.6, y + 0.2 + b * 0.6, 0.8 + a * 0.5, b, b < 0.25);
        }
      } else if (w > 0.46 && n < 0.3) {
        add(crowns, place(x + 0.3 + m * 0.4, 0.12, y + 0.3 + n * 0.4, n * 7, 0.2, 0.15, 0.2), leaf[Math.floor(m * 5)]);
      }
    }
  }

  // Painted onto the town's baked ground: mown stripes and a patio in the gardens,
  // flowers through the meadows, a darker floor under the copses.
  function paintBlocks(g, ppt) {
    g.save();
    g.setTransform(ppt, 0, 0, ppt, 0, 0);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!openAt(x, y)) continue;
      const to = garden.get(x + ',' + y);
      if (to) {
        const [tx, ty] = to;
        g.fillStyle = '#7a9a55'; g.fillRect(x, y, 1, 1);
        g.fillStyle = 'rgba(255,255,230,0.09)';
        for (let i = 0; i < 4; i += 2) {
          if (tx) g.fillRect(x, y + i * 0.25, 1, 0.25); else g.fillRect(x + i * 0.25, y, 0.25, 1);
        }
        // a strip of patio along the back of the house
        g.fillStyle = '#c9bea4';
        const p = 0.22;
        if (tx > 0) g.fillRect(x + 1 - p, y, p, 1); else if (tx < 0) g.fillRect(x, y, p, 1);
        else if (ty > 0) g.fillRect(x, y + 1 - p, 1, p); else g.fillRect(x, y, 1, p);
        continue;
      }
      const w = wild(x + 0.5, y + 0.5);
      if (w > 0.6) {
        g.fillStyle = 'rgba(52,80,40,0.35)';
        g.beginPath(); g.ellipse(x + 0.5, y + 0.5, 0.75, 0.7, 0, 0, Math.PI * 2); g.fill();
      } else if (w > 0.46) {
        g.fillStyle = 'rgba(150,170,90,0.35)'; g.fillRect(x, y, 1, 1);
        for (let i = 0; i < 7; i++) {
          g.fillStyle = FLOWERS[Math.floor(h(x * 3 + i, y * 9 + i) * FLOWERS.length)];
          g.fillRect(x + h(x + i * 17, y) , y + h(y + i * 13, x), 0.05, 0.05);
        }
      }
    }
    g.restore();
  }

  // ======================================================================
  // The country
  // ======================================================================
  function buildCountry() {
    if (!geo) return;
    const cx = W / 2, cy = H / 2;
    const ringAt = (t, margin, wob, salt) => {
      const a = W / 2 + margin, b = H / 2 + margin, c = Math.cos(t), s = Math.sin(t);
      const r = Math.pow(Math.pow(Math.abs(c) / a, 4) + Math.pow(Math.abs(s) / b, 4), -0.25);
      const k = 1 + wob * (0.6 * Math.sin(3 * t + salt) + 0.4 * Math.sin(5 * t + salt * 2.3));
      return [cx + c * r * k, cy + s * r * k];
    };
    const ringLine = (margin, wob, salt) => {
      const pts = [];
      for (let i = 0; i <= 240; i++) pts.push(ringAt((i / 240) * Math.PI * 2, margin, wob, salt));
      return pts;
    };
    const lanes = [];   // { line, w0, w1, taper, town }
    const inner = ringLine(RING, 0.04, 1.3), outer = ringLine(OUTER, 0.05, 0.4);
    lanes.push({ line: inner, w0: LANE_W, w1: LANE_W }, { line: outer, w0: LANE_W * 0.9, w1: LANE_W * 0.9 });
    // where a ray from (x,y) along (ux,uy) crosses a ring
    const meet = (x, y, ux, uy, margin, wob, salt) => {
      for (let t = 0; t < 200; t += 0.25) {
        const px = x + ux * t, py = y + uy * t, q = ringAt(Math.atan2(py - cy, px - cx), margin, wob, salt);
        if (Math.hypot(px - cx, py - cy) >= Math.hypot(q[0] - cx, q[1] - cy)) return q;
      }
      return [x + ux * margin, y + uy * margin];
    };

    // every road that leaves the map
    const exits = [];
    const inside = (p) => p[0] >= 0 && p[1] >= 0 && p[0] <= W && p[1] <= H;
    for (const r of geo.curves) {
      if (r.minor) continue;
      for (const line of [r.line, r.line.slice().reverse()]) {
        if (inside(line[0])) continue;
        let i = 0;
        while (i < line.length && !inside(line[i])) i++;
        if (i === 0 || i >= line.length) continue;
        const a = line[i - 1], b = line[i], m = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
        const ux = (a[0] - b[0]) / m, uy = (a[1] - b[1]) / m;
        const ts = [];
        if (ux < 0) ts.push(-b[0] / ux); if (ux > 0) ts.push((W - b[0]) / ux);
        if (uy < 0) ts.push(-b[1] / uy); if (uy > 0) ts.push((H - b[1]) / uy);
        const t = Math.min(...ts.filter((v) => v >= 0));
        exits.push({ x: b[0] + ux * t, y: b[1] + uy * t, ux, uy, w: r.w });
      }
    }
    exits.forEach((e, i) => {
      const px = -e.uy, py = e.ux, j = (h(i * 7 + 3, 5) - 0.5) * 3;
      const q = meet(e.x, e.y, e.ux, e.uy, RING, 0.04, 1.3);
      const d = Math.hypot(q[0] - e.x, q[1] - e.y);
      const s1 = [e.x + e.ux * 3, e.y + e.uy * 3];
      const mid = [lerp(s1[0], q[0], 0.5) + px * j, lerp(s1[1], q[1], 0.5) + py * j];
      const pts = [[e.x - e.ux, e.y - e.uy], [e.x, e.y], s1];
      if (d > 6) pts.push(mid);
      pts.push(q);
      lanes.push({ line: sim.smoothPath(pts), w0: e.w, w1: LANE_W, taper: 5, town: true });
      e.lane = pts;
      // about half carry on out past the ring to the outer one, wandering as they go
      if (h(i * 13 + 1, 77) < 0.5) {
        const q2 = meet(q[0], q[1], e.ux, e.uy, OUTER, 0.05, 0.4);
        const j2 = (h(i, 91) - 0.5) * 6;
        const m2 = [lerp(q[0], q2[0], 0.5) + px * j2, lerp(q[1], q2[1], 0.5) + py * j2];
        lanes.push({ line: sim.smoothPath([q, [q[0] + e.ux * 2, q[1] + e.uy * 2], m2, q2]), w0: LANE_W, w1: LANE_W });
      }
    });
    // spokes on the diagonals, and roads on out of the outer ring into the haze
    for (let k = 0; k < 4; k++) {
      const t = Math.PI / 4 + k * Math.PI / 2 + (h(k, 3) - 0.5) * 0.3;
      const a = ringAt(t, RING, 0.04, 1.3), b = ringAt(t + 0.15, OUTER, 0.05, 0.4);
      const m = ringAt(t + 0.05, (RING + OUTER) / 2, 0.08, 2.2);
      lanes.push({ line: sim.smoothPath([a, m, b]), w0: LANE_W, w1: LANE_W });
    }
    for (let k = 0; k < 6; k++) {
      const t = k * Math.PI / 3 + 0.4, a = ringAt(t, OUTER, 0.05, 0.4), far = ringAt(t + 0.1, EXT + 8, 0.06, 3.1);
      const m = ringAt(t - 0.06, (OUTER + EXT) / 2, 0.1, 5.2);
      lanes.push({ line: sim.smoothPath([a, m, far]), w0: LANE_W * 0.9, w1: LANE_W * 0.9 });
    }

    // lane points in buckets, for "is this on a lane?"
    const buckets = new Map();
    const bk = (x, y) => Math.floor(x / 2) + ',' + Math.floor(y / 2);
    const widthAt = (L, i) => {
      if (!L.taper) return L.w0;
      let run = 0;
      for (let k = 1; k <= i; k++) run += Math.hypot(L.line[k][0] - L.line[k - 1][0], L.line[k][1] - L.line[k - 1][1]);
      return lerp(L.w0, L.w1, Math.min(1, Math.max(0, (run - 1) / L.taper)));
    };
    for (const L of lanes) {
      L.widths = L.line.map((_, i) => widthAt(L, i));
      L.line.forEach((p, i) => {
        const k = bk(p[0], p[1]);
        if (!buckets.has(k)) buckets.set(k, []);
        buckets.get(k).push([p[0], p[1], L.widths[i] / 2]);
      });
    }
    const clearOfLanes = (x, y, pad) => {
      const gx = Math.floor(x / 2), gy = Math.floor(y / 2);
      for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
        for (const [px, py, hw] of buckets.get((gx + a) + ',' + (gy + b)) || []) {
          if (Math.hypot(px - x, py - y) < hw + pad) return false;
        }
      }
      return true;
    };
    const inTown = (x, y, pad) => x > -pad && y > -pad && x < W + pad && y < H + pad;

    // ---------- buildings past the edge: the town thinning out, then farms ----------
    const solid = [];   // [x, y, r] kept clear of hedges and trees
    const houseNames = have(houseModels);
    const putHouse = (x, z, face, s, coat) => {
      if (!houseNames.length) return;
      const name = houseNames[Math.floor(h(x * 31, z * 19) * houseNames.length) % houseNames.length];
      const md = models[name], k = s / Math.max(md.size.x, md.size.z);
      stand(name, place(x, 0, z, face, k), coat);
      solid.push([x, z, s * 0.75]);
    };
    exits.forEach((e, i) => {
      const px = -e.uy, py = e.ux;
      for (const s of [1.3, 2.7, 4.3, 6.4]) for (const side of [-1, 1]) {
        if (h(i * 17 + s * 10, side + 5) > 0.95 - s * 0.12) continue;
        const off = e.w / 2 + 0.95;
        const x = e.x + e.ux * s + px * side * off, z = e.y + e.uy * s + py * side * off;
        if (inTown(x, z, 0.5) || !clearOfLanes(x, z, 0.55)) continue;
        putHouse(x, z, Math.atan2(-px * side, -py * side), 0.98, Math.floor(h(i, s * 10) * coats) % coats);
      }
    });
    // farms along the lanes outside the town
    let farmRun = 0;
    for (const L of lanes) {
      if (L.town) continue;
      for (let i = 5; i < L.line.length - 5; i += 5) {
        farmRun += 1;
        const p = L.line[i], q = L.line[i + 1];
        if (farmRun % 9 || h(p[0] * 3, p[1] * 3) > 0.45) continue;
        const tx = q[0] - p[0], ty = q[1] - p[1], m = Math.hypot(tx, ty) || 1;
        const side = h(p[1], p[0]) < 0.5 ? -1 : 1, nx = -ty / m * side, ny = tx / m * side;
        const x = p[0] + nx * 1.7, z = p[1] + ny * 1.7;
        if (inTown(x, z, 3) || !clearOfLanes(x, z, 0.8)) continue;
        putHouse(x, z, Math.atan2(-nx, -ny), 1.15, Math.floor(h(x, z) * coats) % coats);
        // a barn behind, side on
        const bx = x + nx * 1.5 + tx / m * 0.9, bz = z + ny * 1.5 + ty / m * 0.9, a = Math.atan2(tx, ty);
        if (!clearOfLanes(bx, bz, 1)) continue;
        boxAt(walls, bx, 0.36, bz, a, 0.9, 0.72, 1.5, ['#9b3b2f', '#7d6a55', '#8a4a34'][Math.floor(h(bx, bz) * 3)]);
        prism(bx, 0.72, bz, a, 0.5, 0.36, 1.56, '#55575b');
        solid.push([bx, bz, 1.0]);
      }
    }
    const clearOfSolid = (x, y, pad) => solid.every(([sx, sy, r]) => Math.hypot(sx - x, sy - y) > r + pad);

    // ---------- fields ----------
    const SX = 6.5, SY = 5.2;
    const X0 = -EXT, Y0 = -EXT;
    const NI = Math.ceil((W + EXT * 2) / SX) + 1, NJ = Math.ceil((H + EXT * 2) / SY) + 1;
    const vert = (i, j) => [X0 + i * SX + (hash2(i * 3 + 1, j * 5 + 2) - 0.5) * 2.8, Y0 + j * SY + (hash2(j * 7 + 3, i * 11 + 4) - 0.5) * 2.2];
    const cells = [];
    for (let j = 0; j < NJ - 1; j++) for (let i = 0; i < NI - 1; i++) {
      const poly = [vert(i, j), vert(i + 1, j), vert(i + 1, j + 1), vert(i, j + 1)];
      const ccx = poly.reduce((s, p) => s + p[0], 0) / 4, ccy = poly.reduce((s, p) => s + p[1], 0) / 4;
      if (inTown(ccx, ccy, -1)) continue;
      const r = hash2(i * 19 + 7, j * 23 + 1);
      const near = !inTown(ccx, ccy, 8) ? 0 : 1;
      const type = near ? (r < 0.75 ? 'pasture' : 'hay')
        : r < 0.4 ? 'pasture' : r < 0.55 ? 'wheat' : r < 0.67 ? 'plough' : r < 0.71 ? 'rape' : r < 0.84 ? 'hay' : 'wood';
      cells.push({ i, j, poly, cx: ccx, cy: ccy, type, r, ang: hash2(i, j * 3) < 0.5 ? 0 : Math.PI / 2 });
    }
    const inPoly = (x, y, poly) => {
      let c = false;
      for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) {
        const [xa, ya] = poly[a], [xb, yb] = poly[b];
        if ((ya > y) !== (yb > y) && x < ((xb - xa) * (y - ya)) / (yb - ya) + xa) c = !c;
      }
      return c;
    };

    // ---------- the picture under it all ----------
    const cw = Math.round((W + EXT * 2) * COUNTRY_PPT), ch = Math.round((H + EXT * 2) * COUNTRY_PPT);
    const cv = document.createElement('canvas');
    cv.width = cw; cv.height = ch;
    const g = cv.getContext('2d');
    g.setTransform(COUNTRY_PPT, 0, 0, COUNTRY_PPT, EXT * COUNTRY_PPT, EXT * COUNTRY_PPT);
    g.fillStyle = FIELDS.pasture[0]; g.fillRect(-EXT, -EXT, W + EXT * 2, H + EXT * 2);
    for (const c of cells) {
      const pal = FIELDS[c.type];
      g.save();
      g.beginPath(); c.poly.forEach((p, k) => (k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath();
      g.fillStyle = pal[Math.floor(c.r * 97) % pal.length]; g.fill();
      g.clip();
      if (c.type === 'plough' || c.type === 'wheat' || c.type === 'hay') {
        g.strokeStyle = c.type === 'plough' ? 'rgba(40,25,15,0.35)' : 'rgba(255,250,210,0.18)';
        g.lineWidth = c.type === 'plough' ? 0.16 : 0.3;
        const step = c.type === 'plough' ? 0.42 : 0.9;
        g.beginPath();
        for (let t = -6; t <= 6; t += step) {
          if (c.ang) { g.moveTo(c.cx + t, c.cy - 6); g.lineTo(c.cx + t, c.cy + 6); }
          else { g.moveTo(c.cx - 6, c.cy + t); g.lineTo(c.cx + 6, c.cy + t); }
        }
        g.stroke();
      } else if (c.type === 'pasture') {
        for (let k = 0; k < 10; k++) {
          g.fillStyle = 'rgba(60,90,40,0.12)';
          g.beginPath(); g.ellipse(c.cx + (hash2(c.i * 9 + k, c.j) - 0.5) * 6, c.cy + (hash2(c.j * 5 + k, c.i) - 0.5) * 5, 0.9, 0.6, k, 0, Math.PI * 2); g.fill();
        }
      }
      g.restore();
    }
    // hedgerow floors
    g.strokeStyle = 'rgba(50,75,35,0.6)'; g.lineWidth = 0.5; g.lineCap = 'round';
    for (const c of cells) {
      g.beginPath(); c.poly.forEach((p, k) => (k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.stroke();
    }
    // the town's own edge: lawn, so its gardens do not stop at a seam
    g.fillStyle = LAWN; g.fillRect(-1.2, -1.2, W + 2.4, H + 2.4);
    // the lanes themselves are strips of their own (below), sharper than this picture
    for (const L of lanes) {
      g.strokeStyle = VERGE; g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = L.w0 + 0.9;
      g.beginPath(); L.line.forEach((p, k) => (k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke();
    }

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(W + EXT * 2, H + EXT * 2), new THREE.MeshLambertMaterial({ map: tex }));
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(W / 2, -0.015, H / 2);
    plane.receiveShadow = true;
    scene.add(plane);

    // ---------- the lanes: verge, the town's paving running out, tarmac ----------
    // Each is a strip laid just under the town's ground, so inside the map the town's own
    // painted road shows and past the edge these take over without a seam.
    const strips = { verge: [], pave: [], tar: [] };
    function strip(out, line, width, y, colour) {
      const base = out.length ? out.reduce((n, s) => n + s.pos.length / 3, 0) : 0;
      const pos = [], col = [], idx = [];
      const c = new THREE.Color();
      for (let i = 0; i < line.length; i++) {
        const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)];
        const tx = b[0] - a[0], ty = b[1] - a[1], m = Math.hypot(tx, ty) || 1;
        const nx = -ty / m, ny = tx / m, hw = width(i) / 2;
        pos.push(line[i][0] + nx * hw, y, line[i][1] + ny * hw, line[i][0] - nx * hw, y, line[i][1] - ny * hw);
        c.set(colour(i)); col.push(c.r, c.g, c.b, c.r, c.g, c.b);
        if (i) { const k = (i - 1) * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      }
      out.push({ pos, col, idx });
      return base;
    }
    const runs = (line) => { let r = 0; return line.map((p, i) => (i ? (r += Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1])) : 0)); };
    const pave = new THREE.Color('#cfc7b5'), verge = new THREE.Color(VERGE), mix = new THREE.Color();
    for (const L of lanes) {
      const run = runs(L.line);
      strip(strips.verge, L.line, (i) => L.widths[i] + 0.7, -0.011, () => VERGE);
      if (L.town) {
        // paving as wide as the town's, narrowing and greening over the first few tiles
        const n = L.line.findIndex((_, i) => run[i] > 5.5);
        const line = L.line.slice(0, n < 0 ? L.line.length : n);
        strip(strips.pave, line, (i) => L.widths[i] + 0.95 * Math.max(0, 1 - Math.max(0, run[i] - 1) / 4.5), -0.008,
          (i) => mix.copy(pave).lerp(verge, Math.min(1, Math.max(0, run[i] - 1) / 4)).getHex());
      }
      strip(strips.tar, L.line, (i) => L.widths[i], -0.005, () => LANE);
    }
    for (const parts of Object.values(strips)) {
      const pos = [], col = [], idx = [];
      for (const s of parts) {
        const o = pos.length / 3;
        pos.push(...s.pos); col.push(...s.col); idx.push(...s.idx.map((k) => k + o));
      }
      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geom.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      geom.setIndex(idx);
      geom.computeVertexNormals();
      const mesh = new THREE.Mesh(geom, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
      mesh.receiveShadow = true;
      scene.add(mesh);
    }

    // ---------- hedgerows, with a tree now and then ----------
    const edgeDone = new Set();
    for (const c of cells) {
      for (let k = 0; k < 4; k++) {
        const a = c.poly[k], b = c.poly[(k + 1) % 4];
        const id = [a, b].map((p) => p[0].toFixed(2) + ':' + p[1].toFixed(2)).sort().join('|');
        if (edgeDone.has(id)) continue;
        edgeDone.add(id);
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(len / 0.9));
        const rot = Math.atan2(b[0] - a[0], b[1] - a[1]) + Math.PI / 2;
        for (let s = 0; s < n; s++) {
          const t = (s + 0.5) / n, x = lerp(a[0], b[0], t), z = lerp(a[1], b[1], t);
          if (inTown(x, z, 1.4) || !clearOfLanes(x, z, 0.45) || !clearOfSolid(x, z, 0.3)) continue;
          const r = hash2(Math.round(x * 10), Math.round(z * 10));
          // a gap for a gate now and then
          if (r > 0.96) continue;
          boxAt(hedges, x, 0.17, z, rot, len / n + 0.08, 0.34 + r * 0.1, 0.3, HEDGE[Math.floor(r * 3)]);
          if (r < 0.1) tree(x, z, 1.0 + r * 4, r * 9 % 1, false);
        }
      }
    }
    // ---------- what is in the fields ----------
    for (const c of cells) {
      if (c.type === 'wood') {
        for (let a = -3.5; a <= 3.5; a += 0.9) for (let b = -3; b <= 3; b += 0.9) {
          const r = hash2(c.i * 50 + Math.round(a * 10), c.j * 50 + Math.round(b * 10));
          const x = c.cx + a + (r - 0.5) * 0.6, z = c.cy + b + (hash2(c.j * 31 + Math.round(b * 7), c.i) - 0.5) * 0.6;
          if (!inPoly(x, z, c.poly) || inTown(x, z, 1.4) || !clearOfLanes(x, z, 0.5) || !clearOfSolid(x, z, 0.4)) continue;
          tree(x, z, 1.0 + r * 0.6, r, r < 0.35);
        }
      } else if (c.type === 'pasture' && c.r < 0.25) {
        const flock = 4 + Math.floor(c.r * 16);
        for (let k = 0; k < flock; k++) {
          const x = c.cx + (hash2(c.i * 7 + k, c.j) - 0.5) * 3.5, z = c.cy + (hash2(c.j * 3 + k, c.i * 5) - 0.5) * 2.5;
          if (!inPoly(x, z, c.poly) || !clearOfLanes(x, z, 0.4) || inTown(x, z, 1.4)) continue;
          const a = hash2(k, c.i + c.j) * 6.3;
          add(wool, place(x, 0.08, z, a, 0.11, 0.09, 0.17));
          add(heads, place(x + Math.sin(a) * 0.1, 0.1, z + Math.cos(a) * 0.1, a, 0.05, 0.06, 0.07));
        }
      } else if (c.type === 'wheat' && c.r < 0.5) {
        for (let k = 0; k < 5; k++) {
          const x = c.cx + (hash2(c.i * 11 + k, c.j) - 0.5) * 4, z = c.cy + (hash2(c.j * 13 + k, c.i) - 0.5) * 3;
          if (!inPoly(x, z, c.poly) || !clearOfLanes(x, z, 0.4) || inTown(x, z, 1.4)) continue;
          add(bales, place(x, 0.12, z, hash2(k, c.i) * 3, 0.12, 0.12, 0.2).multiply(LIE));
        }
      }
    }
    return { lanes, exits };
  }

  return { fillBlocks, paintBlocks, buildCountry, flush };
}
