/* A bot builds castles and walks every room in them.

   For each seed it grows a castle out from the gatehouse: it picks a doorway nobody has
   met yet, and tries pieces and turns until one fits there and meets it. Every placed
   piece must be reachable from the gate. Then the figure walks, through the real walk()
   verb and its walls, to the middle of every reachable cell in turn, along the doorways.
   It must get to each one, and must never cross from one cell to the next except through
   a doorway or inside one piece. Last, it walks straight into a wall and must stay put. */
import { createCastle, GRID, CELL, RADIUS } from '../../creator-rooms/sim.js';
import { PALETTE, DIRS, footprint } from '../../creator-rooms/pieces.js';
import { mulberry32 } from '../../lib/rng.js';

const DT = 1 / 60;

function build(seed, want) {
  const rnd = mulberry32(seed);
  const c = createCastle({});
  let tries = 0;
  while (c.pieces.length < want && tries++ < 4000) {
    // open doorways: a piece's doorway whose neighbour cell is empty plate
    const open = [];
    for (const p of c.pieces) for (const cell of footprint(p.t, p.x, p.z, p.r)) for (const d of cell.doors) {
      const nx = cell.x + DIRS[d][0], nz = cell.z + DIRS[d][1];
      if (nx >= 0 && nz >= 0 && nx < GRID && nz < GRID && c.pieceAt(nx, nz) < 0) open.push([nx, nz]);
    }
    if (!open.length) break;
    const [tx, tz] = open[Math.floor(rnd() * open.length)];
    const t = PALETTE[Math.floor(rnd() * PALETTE.length)];
    // any origin and turn whose footprint covers the target cell and meets a doorway
    const cand = [];
    for (let r = 0; r < 4; r++) for (let oz = tz - 1; oz <= tz + 1; oz++) for (let ox = tx - 1; ox <= tx + 1; ox++) {
      if (!footprint(t, ox, oz, r).some((q) => q.x === tx && q.z === tz)) continue;
      const f = c.fits(t, ox, oz, r);
      if (f.ok && f.joins > 0) cand.push([ox, oz, r]);
    }
    if (!cand.length) continue;
    const [ox, oz, r] = cand[Math.floor(rnd() * cand.length)];
    c.place(t, ox, oz, r);
  }
  return c;
}

function walkTo(c, x, z, problems, label) {
  const P = c.player;
  let t = 0;
  while (Math.hypot(x - P.x, z - P.z) > 0.08) {
    const dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz);
    const before = c.cellOf(P.x, P.z);
    c.walk(dx / d * Math.min(1, d * 3), dz / d * Math.min(1, d * 3), DT);
    const after = c.cellOf(P.x, P.z);
    if (before[0] !== after[0] || before[1] !== after[1]) {
      const kind = c.between(before[0], before[1], after[0], after[1]);
      if (kind !== 'open' && kind !== 'door') { problems.push(`${label}: crossed a ${kind} from ${before} to ${after}`); return false; }
    }
    if ((t += DT) > 6) { problems.push(`${label}: stuck at ${P.x.toFixed(2)},${P.z.toFixed(2)} heading for ${x},${z}`); return false; }
  }
  return true;
}

export default function () {
  const problems = [], lines = [];
  for (const seed of [1, 2, 3, 4, 5]) {
    const c = build(seed, 22);
    const reach = c.reachable();
    const cells = c.pieces.reduce((n, p) => n + footprint(p.t, p.x, p.z, p.r).length, 0);
    if (reach.size !== cells) problems.push(`seed ${seed}: ${reach.size} of ${cells} cells reachable`);
    const kinds = {};
    for (const e of c.layout().edges) kinds[e.kind] = (kinds[e.kind] || 0) + 1;
    if (kinds.gate !== 1) problems.push(`seed ${seed}: ${kinds.gate || 0} portcullises`);

    // walk to every reachable cell: back to the gate, then out along its path
    c.enter();
    let visited = 0, steps = 0;
    const centre = (k) => [((k % GRID) + 0.5) * CELL, (Math.floor(k / GRID) + 0.5) * CELL];
    const pathTo = (k) => { const p = []; while (k >= 0) { p.unshift(k); k = reach.get(k); } return p; };
    for (const k of reach.keys()) {
      const path = pathTo(k);
      let ok = true;
      // back down to the gate, then up the path, via the middle of each boundary
      const route = [...pathTo(c.cellOf(c.player.x, c.player.z)[1] * GRID + c.cellOf(c.player.x, c.player.z)[0])].reverse().concat(path.slice(1));
      for (let i = 1; i < route.length && ok; i++) {
        const [ax, az] = centre(route[i - 1]), [bx, bz] = centre(route[i]);
        ok = walkTo(c, (ax + bx) / 2, (az + bz) / 2, problems, `seed ${seed}`) && walkTo(c, bx, bz, problems, `seed ${seed}`);
        steps++;
      }
      if (!ok) break;
      visited++;
    }
    if (visited !== reach.size) problems.push(`seed ${seed}: walked to ${visited} of ${reach.size} cells`);

    // straight into the portcullis: the figure stops at the wall
    c.enter();
    const g = c.pieces[0];
    for (let i = 0; i < 120; i++) c.walk(0, 1, DT);
    const gateZ = (g.z + 1) * CELL;
    if (c.player.z > gateZ - RADIUS - 0.15) problems.push(`seed ${seed}: walked through the portcullis to z ${c.player.z.toFixed(2)}`);

    lines.push(`seed ${seed}: ${c.pieces.length} pieces, ${cells} cells, ${kinds.door || 0} doorways, ${kinds.wall || 0} walls, ${kinds.window || 0} windows; walked ${visited} cells in ${steps} legs, ${c.player.walked.toFixed(0)} units`);
  }
  return { pass: !problems.length, detail: (problems.length ? problems.slice(0, 6).join(' | ') + ' -- ' : '') + lines.join('; ') };
}
