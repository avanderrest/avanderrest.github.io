/* Hearthvale: the seeded land, lake and nature, with no page access, so the tests can build
   whole worlds of it in Node. The map is the old Reedwater's: 160 x 146 fine cells of one
   unit, a wobbly lake (a radius wandering with harmonics 2-6) with bays round the north, a
   channel that runs off the map at both ends, and two islands — so the land is cut in two:
   the home shore round the cart's green, the far shore, and the islands, reached only by
   rowing.

     const world = createWorld({ rnd })
       rnd   a seeded stream: a function giving [0, 1). The same seed lays the same land,
             because every draw comes from rnd in a fixed order and nothing else is random.

   Building runs on a grid of 40 x 36 build cells of 4 units (a build cell covers fine rows
   bz*4..bz*4+3; fine rows 144-145 have no build cell). A build cell takes a room only when
   all sixteen of its fine cells are land. `landFine` is the fine bitmap the models build the
   ground mesh from; `landDist` and `waterDist` are the chamfer distances from the water's
   edge, both ways, as the old game's; `waterY` is where the old game drew the surface. */

import { hash2 } from '../lib/rng.js';

// ---------- constants ----------
export const FW = 160, FH = 146;      // the map, in fine cells of one unit
export const CELL = 4;                // world units to a build cell
export const BW = 40, BH = 36;        // the land, in build cells
export const WATER_Y = -0.04;         // where the old game drew the lake's surface
const BED_0 = 0.35, BED_K = 0.32, BED_MAX = 2.4;   // how the old lakebed dropped from the bank
const ROCK_STONE = 8;                 // what a rock still holds (the miner takes 2 a stint)

export function createWorld({ rnd }) {
  const R = rnd;
  const fi = (x, z) => z * FW + x;
  const fin = (x, z) => x >= 0 && z >= 0 && x < FW && z < FH;
  const d = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);

  const landFine = new Uint8Array(FW * FH);    // 1 land, 0 water
  const landDist = new Float32Array(FW * FH);  // how far each land cell is from water
  const waterDist = new Float32Array(FW * FH); // how far each water cell is from land
  const buildLand = new Uint8Array(BW * BH);   // 1 when all sixteen fine cells under it are land
  const regionB = new Uint8Array(BW * BH);     // 0 water, 1 home shore, 2 far shore, 3+ the islands
  const trees = [], rocks = [];

  // ---------- noise ----------
  function vnoise(x, z, scale, k) {
    const fx = x / scale, fz = z / scale, ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz;
    const s = (t) => t * t * (3 - 2 * t);
    const a = hash2(ix, iz, k), b = hash2(ix + 1, iz, k), c = hash2(ix, iz + 1, k), d2 = hash2(ix + 1, iz + 1, k);
    const top = a + (b - a) * s(tx), bot = c + (d2 - c) * s(tx);
    return top + (bot - top) * s(tz);
  }

  // ---------- the lake ----------
  // The old Reedwater's shapes: wobbly ellipses, rotated a little, so a point is inside when
  // its squashed radius beats the wobble at that angle.
  function harmonics(r, amp) { const h = []; for (let k = 2; k <= 6; k++) h.push([k, (r() * 2 - 1) * amp / Math.sqrt(k), r() * Math.PI * 2]); return h; }
  const shRad = (sh, th) => { let q = 1; for (const [k, a, p] of sh.h) q += a * Math.sin(k * th + p); return q; };
  function inShape(sh, x, z) {
    const dx = x - sh.x, dz = z - sh.z, c = Math.cos(sh.rot), s = Math.sin(sh.rot);
    const u = (dx * c + dz * s) / sh.sx, v = (-dx * s + dz * c) / sh.sz;
    return Math.hypot(u, v) < shRad(sh, Math.atan2(v, u));
  }
  function rim(sh, th, f = 1) {
    const q = shRad(sh, th) * f, c = Math.cos(sh.rot), s = Math.sin(sh.rot);
    const u = Math.cos(th) * sh.sx * q, v = Math.sin(th) * sh.sz * q;
    return { x: sh.x + u * c - v * s, z: sh.z + u * s + v * c };
  }

  // everything from the stream, in a fixed order: the lake, its bays, the channel, the
  // islands, then the green's anchor and the woods' noise key
  const lakeZ = 55 + R() * 4;
  const main = { x: FW / 2 + (R() - 0.5) * 12, z: lakeZ, sx: 46 + R() * 6, sz: 19 + R() * 3, rot: (R() - 0.5) * 0.12, h: harmonics(R, 0.07) };
  // bays: round the north and the two ends, never toward the green
  const bays = [];
  const bayTh = [-2.6, -1.9, -1.2, -0.5].filter(() => R() < 0.75).slice(0, 3);
  if (bayTh.length < 2) bayTh.push(-1.55);
  for (const th0 of bayTh) {
    const th = th0 + (R() - 0.5) * 0.25, c = rim(main, th, 0.96);
    bays.push({ x: c.x, z: c.z, sx: 8 + R() * 4, sz: 5 + R() * 3, rot: Math.atan2(c.z - main.z, c.x - main.x), h: harmonics(R, 0.08), th });
  }
  const chP = R() * 6.28, chA = 3 + R() * 3;
  const channelZ = (x) => lakeZ + Math.sin(x * 0.045 + chP) * chA + (x < FW / 2 ? -2 : 2);
  const islands = [];
  for (let tries = 0; islands.length < 2 && tries < 300; tries++) {
    const p = rim(main, R() * Math.PI * 2, 0.2 + R() * 0.42);
    const isl = { x: p.x, z: p.z, sx: 3.6 + R() * 2.2, sz: 3 + R() * 1.8, rot: R() * Math.PI, h: harmonics(R, 0.1) };
    if (islands.some((o) => d(o.x, o.z, p.x, p.z) < 26)) continue;
    if (Math.abs(p.z - lakeZ) > main.sz * 0.6) continue;
    isl.r = Math.max(isl.sx, isl.sz);
    islands.push(isl);
  }
  // where the green wants to be: the old game's camp ground, a little way south of the lake
  const anchor = { x: FW / 2 - 6 + R() * 12, z: lakeZ + 40 + R() * 3 };
  const kl = Math.floor(R() * 0x10000);            // the shore wobble's noise key
  const kt = Math.floor(R() * 0x10000);            // the woods' noise key

  // ---------- the land ----------
  // water where the lake, a bay or the channel covers it, less the islands; the top and
  // bottom edges stay land, as the old game's
  for (let z = 0; z < FH; z++) for (let x = 0; x < FW; x++) {
    const cx = x + 0.5, cz = z + 0.5;
    const hw = 4.2 + 2.2 * vnoise(cx, cz, 7, kl);
    let wet = inShape(main, cx, cz) || bays.some((b) => inShape(b, cx, cz)) || Math.abs(cz - channelZ(cx)) < hw;
    if (wet && islands.some((s) => inShape(s, cx, cz))) wet = false;
    if (z < 3 || z > FH - 4) wet = false;
    if (!wet) landFine[fi(x, z)] = 1;
  }
  // chamfer distance from the water's edge, both ways
  const pass = (out, isSrc) => {
    for (let i = 0; i < FW * FH; i++) out[i] = isSrc(i) ? 0 : 1e9;
    const rel = (x, z, i, dx, dz, c) => { if (fin(x + dx, z + dz)) { const v = out[fi(x + dx, z + dz)] + c; if (v < out[i]) out[i] = v; } };
    for (let z = 0; z < FH; z++) for (let x = 0; x < FW; x++) { const i = fi(x, z); rel(x, z, i, -1, 0, 1); rel(x, z, i, 0, -1, 1); rel(x, z, i, -1, -1, 1.414); rel(x, z, i, 1, -1, 1.414); }
    for (let z = FH - 1; z >= 0; z--) for (let x = FW - 1; x >= 0; x--) { const i = fi(x, z); rel(x, z, i, 1, 0, 1); rel(x, z, i, 0, 1, 1); rel(x, z, i, 1, 1, 1.414); rel(x, z, i, -1, 1, 1.414); }
  };
  pass(landDist, (i) => landFine[i] !== 1);
  pass(waterDist, (i) => landFine[i] === 1);

  // ---------- build cells and their regions ----------
  for (let bz = 0; bz < BH; bz++) for (let bx = 0; bx < BW; bx++) {
    let land = 1;
    for (let dz = 0; dz < 4 && land; dz++) for (let dx = 0; dx < 4; dx++) if (landFine[fi(bx * 4 + dx, bz * 4 + dz)] !== 1) { land = 0; break; }
    buildLand[bz * BW + bx] = land;
  }
  // the home shore is whatever the seed build cell (the old camp ground) reaches on foot;
  // the rest is an island when it lies by one, the far shore otherwise
  const abx = anchor.x / 4, abz = anchor.z / 4;
  let seedB = 0, bd = Infinity;
  for (let i = 0; i < BW * BH; i++) if (buildLand[i]) {
    const x = i % BW, z = (i - x) / BW, dd = d(x + 0.5, z + 0.5, abx, abz);
    if (dd < bd) { bd = dd; seedB = i; }
  }
  const q = [seedB]; regionB[seedB] = 1;
  for (let k = 0; k < q.length; k++) {
    const i = q[k], x = i % BW, z = (i - x) / BW;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= BW || nz >= BH) continue;
      const n = nz * BW + nx;
      if (regionB[n] || !buildLand[n]) continue;
      regionB[n] = 1; q.push(n);
    }
  }
  for (let i = 0; i < BW * BH; i++) if (buildLand[i] && !regionB[i]) {
    const x = i % BW, z = (i - x) / BW, cx = x * 4 + 2, cz = z * 4 + 2;
    let isl = -1, idd = Infinity;
    islands.forEach((s, n) => { const dd = d(cx, cz, s.x, s.z); if (dd < s.r + 2 && dd < idd) { idd = dd; isl = n; } });
    regionB[i] = isl < 0 ? 2 : 3 + isl;
  }

  // ---------- the green ----------
  // a home-shore build cell off the map edge, scored by how many of its eight neighbours are
  // land (a roomy green for the cart and the first bedroom), then by how near the old camp
  // ground it stands; the best candidate wins, ties to the first in the scan
  let green = null, best = -Infinity;
  for (let bz = 1; bz < BH - 1; bz++) for (let bx = 1; bx < BW - 1; bx++) {
    if (regionB[bz * BW + bx] !== 1) continue;
    let n = 0;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nx = bx + dx, nz = bz + dz;
      if (nx >= 0 && nz >= 0 && nx < BW && nz < BH && buildLand[nz * BW + nx]) n++;
    }
    const score = n * 100 - d(bx + 0.5, bz + 0.5, abx, abz);
    if (score > best) { best = score; green = { x: bx, z: bz }; }
  }
  if (!green) green = { x: seedB % BW, z: Math.floor(seedB / BW) };

  // ---------- nature ----------
  // the old game's woods and boulders, a fine cell at a time: trees in clumps (a forest
  // noise), more pine away west and on the far shore, an old tree or two on each island,
  // boulders scattered back from the bank. Everything stands on land, one thing to a cell.
  const used = new Uint8Array(FW * FH);
  const ok = (x, z) => x > 2 && z > 2 && x < FW - 3 && z < FH - 3 && landFine[fi(x, z)] === 1 && !used[fi(x, z)];
  const spaced = (x, z, r) => { for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (fin(x + dx, z + dz) && used[fi(x + dx, z + dz)]) return false; return true; };
  const forest = (x, z) => vnoise(x, z, 11, kt) * 0.8 + vnoise(x, z, 4, kt + 5) * 0.2;
  const fineRegion = (x, z) => { const bx = x >> 2, bz = z >> 2; return bx >= 0 && bz >= 0 && bx < BW && bz < BH ? regionB[bz * BW + bx] : 0; };
  for (let z = 3; z < FH - 3; z++) for (let x = 3; x < FW - 3; x++) {
    if (!ok(x, z) || landDist[fi(x, z)] < 1.5) continue;
    const f = forest(x, z);
    if (!((f > 0.55 && R() < 0.42) || R() < 0.012)) continue;
    if (!spaced(x, z, 1)) continue;
    const ld = landDist[fi(x, z)];
    // the far shore is darker, older wood: more pine
    const sp = ld < 5 && R() < 0.6 ? 'birch' : ((f > 0.66 || x < 30 || fineRegion(x, z) === 2) && R() < 0.75) ? 'pine' : 'oak';
    used[fi(x, z)] = 1;
    trees.push({ x: x + 0.5, z: z + 0.5, kind: sp, s: 0.85 + R() * 0.4 });
  }
  // the islands: old trees, bigger than the woods'
  islands.forEach((isl, n) => {
    const onIsland = (x, z) => d(x + 0.5, z + 0.5, isl.x, isl.z) < isl.r + 0.5;
    const cells = [];
    for (let z = Math.floor(isl.z - 8); z <= isl.z + 8; z++) for (let x = Math.floor(isl.x - 8); x <= isl.x + 8; x++)
      if (fin(x, z) && landFine[fi(x, z)] === 1 && onIsland(x, z)) cells.push({ x, z });
    cells.sort((a, b) => landDist[fi(b.x, b.z)] - landDist[fi(a.x, a.z)] || R() - 0.5);
    const want = n === 0 ? ['tree', 'tree'] : ['tree'];
    for (const c of cells) {
      if (!want.length) break;
      if (!ok(c.x, c.z) || !spaced(c.x, c.z, 1)) continue;
      used[fi(c.x, c.z)] = 1;
      trees.push({ x: c.x + 0.5, z: c.z + 0.5, kind: n === 0 ? 'oak' : 'birch', s: 1.3 });
      want.shift();
    }
  });
  // boulders
  for (let i = 0, made = 0; i < 3000 && made < 18; i++) {
    const x = 3 + Math.floor(R() * (FW - 6)), z = 3 + Math.floor(R() * (FH - 6));
    if (!ok(x, z) || landDist[fi(x, z)] <= 2 || !spaced(x, z, 1)) continue;
    used[fi(x, z)] = 1;
    rocks.push({ x: x + 0.5, z: z + 0.5, kind: 'rock', left: ROCK_STONE, s: 0.8 + R() * 0.5 });
    made++;
  }

  // ---------- the world ----------
  const isLand = (fx, fz) => {
    const x = Math.floor(fx), z = Math.floor(fz);
    return fin(x, z) ? landFine[fi(x, z)] === 1 : false;
  };
  const cellLand = (bx, bz) => bx >= 0 && bz >= 0 && bx < BW && bz < BH ? buildLand[bz * BW + bx] === 1 : false;
  const region = (bx, bz) => bx >= 0 && bz >= 0 && bx < BW && bz < BH ? regionB[bz * BW + bx] : 0;
  const bedY = (fx, fz) => {
    const x = Math.max(0, Math.min(FW - 1, Math.floor(fx))), z = Math.max(0, Math.min(FH - 1, Math.floor(fz)));
    return -(BED_0 + Math.min(BED_MAX, waterDist[fi(x, z)] * BED_K));
  };

  return {
    fine: { w: FW, h: FH, cell: 1 },
    build: { w: BW, h: BH, cell: CELL },
    landFine, landDist, waterDist,
    isLand, cellLand, region,
    green, trees, rocks,
    lake: { lakeZ, main, bays, islands, channelZ },
    waterY: WATER_Y,
    bedY,
  };
}
