/* A bot builds castles and walks every room in them.

   Rooms are plain cells now, so for each seed it puts a room next to something already
   built and opens the wall between them with Arch (or, sometimes, a Hidden door with its
   switch on the side it can already reach). Then the figure walks, through the real walk()
   verb and its walls, to the middle of every reachable cell from the first room. It must
   get to each one, and must never cross from one cell to the next except through an opening
   or inside one piece. Last, it walks straight into a wall and must stay put. */
import { createCastle, GRID, CELL } from '../../creator-rooms/sim.js';
import { PALETTE, PIECES, DIRS, footprint, secretInfo, BUILD_TABS } from '../../creator-rooms/pieces.js';
import { mulberry32 } from '../../lib/rng.js';

const DT = 1 / 60;
// Not the town's workshops nor a tree: their ovens, tables and trunks stand on cell middles,
// where this bot aims (it passed with trees only by luck while the land was 12 across).
const TOWN = BUILD_TABS.find((b) => b.id === 'town').pieces;
const ROOMS = PALETTE.filter((t) => !PIECES[t].edge && !TOWN.includes(t) && t !== 'tree');

function build(seed, want) {
  const rnd = mulberry32(seed);
  const c = createCastle({});
  let tries = 0;
  while (c.pieces.length < want && tries++ < 4000) {
    if (!c.pieces.length) { c.place('corridor', 5, 10, 0); continue; }   // no gatehouse: start somewhere
    const t = ROOMS[Math.floor(rnd() * ROOMS.length)];
    const cand = [];
    for (let r = 0; r < 4; r++) for (let z = 0; z < GRID; z++) for (let x = 0; x < GRID; x++) {
      if (!c.fits(t, x, z, r).ok) continue;
      const cells = footprint(t, x, z, r), joins = [];
      for (const cell of cells) for (let d = 0; d < 4; d++) {
        const nx = cell.x + DIRS[d][0], nz = cell.z + DIRS[d][1];
        if (nx < 0 || nz < 0 || nx >= GRID || nz >= GRID || c.pieceAt(nx, nz) < 0) continue;
        const axis = d % 2 ? 'v' : 'h';
        const gx = axis === 'v' ? Math.max(cell.x, nx) : cell.x;
        const gz = axis === 'h' ? Math.max(cell.z, nz) : cell.z;
        const e = c.layout().edges.find((e) => e.axis === axis && e.gx === gx && e.gz === gz);
        if (e && e.kind === 'wall') joins.push({ axis, gx, gz, nx, nz });
      }
      if (joins.length) cand.push({ x, z, r, joins });
    }
    if (!cand.length) continue;
    const pick = cand[Math.floor(rnd() * cand.length)];
    c.place(t, pick.x, pick.z, pick.r);
    const doors = [];
    for (const j of pick.joins) {
      const hidden = rnd() < 0.28;
      const a = j.axis === 'v' ? [j.gx - 1, j.gz] : [j.gx, j.gz - 1];
      const b = [j.gx, j.gz];                     // b is the new cell, a the old one
      const flip = (j.axis === 'v' ? j.nx : j.nz) === (j.axis === 'v' ? a[0] : a[1]) ? 0 : 2;
      const base = j.axis === 'h' ? 1 : 0;
      const type = hidden ? 'hidden_door' : 'arch';
      // The switch needs the wall meeting this end of the door, and it must be on the
      // side the bot can already reach; otherwise use a plain arch and stay connected.
      const r = hidden
        ? [flip, flip + 4].map((extra) => base + extra).find((tryR) => c.fits(type, j.gx, j.gz, tryR).ok)
        : base;
      if (r != null && c.fits(type, j.gx, j.gz, r).ok) doors.push({ j, type, r });
      else if (c.fits('arch', j.gx, j.gz, base).ok) doors.push({ j, type: 'arch', r: base });
    }
    // A stair only accepts a doorway on its tread or landing wall, so try every wall the
    // new room touches rather than assuming the first one is usable.
    if (!doors.length) { c.undo(); continue; }
    const door = doors[Math.floor(rnd() * doors.length)];
    c.place(door.type, door.j.gx, door.j.gz, door.r);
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

const centre = (k) => [((k % GRID) + 0.5) * CELL, (Math.floor(k / GRID) + 0.5) * CELL];
function pathTo(reach, k) {
  const p = [];
  while (k >= 0) { p.unshift(k); k = reach.get(k); }
  return p;
}
// Walk from wherever the figure stands to a cell, through the middle of each boundary.
function goTo(c, reach, k, problems, label, count) {
  const [cx, cz] = c.cellOf(c.player.x, c.player.z), from = cz * GRID + cx;
  if (!reach.has(from) || !reach.has(k)) return false;
  const route = [...pathTo(reach, from)].reverse().concat(pathTo(reach, k).slice(1));
  for (let i = 1; i < route.length; i++) {
    const [ax, az] = centre(route[i - 1]), [bx, bz] = centre(route[i]);
    const from = route[i - 1], to = route[i];
    const [mx, mz] = c.crossingAt(from % GRID, (from / GRID) | 0, to % GRID, (to / GRID) | 0);
    if (!walkTo(c, mx, mz, problems, label) || !walkTo(c, bx, bz, problems, label)) return false;
    count.steps++;
  }
  return true;
}

// Pull every switch the figure can reach; each door must finish sinking before the room
// behind it joins the reachable map and the whole castle can be walked.
function openSecrets(c, problems, label, count) {
  for (let pass = 0; pass < 8; pass++) {
    const reach = c.reachable();
    let found = 0;
    for (let i = 0; i < c.pieces.length; i++) {
      const p = c.pieces[i];
      if (!PIECES[p.t].secret || p.found) continue;
      const s = secretInfo(p, CELL), [tx, tz] = c.cellOf(s.x, s.z), k = tz * GRID + tx;
      if (!reach.has(k)) continue;
      if (!goTo(c, reach, k, problems, label, count)) return;
      c.interact();
      found++;
      count.secrets++;
    }
    c.step(1.6);                 // finish doors found on the way, even by accident
    if (!found) break;
  }
}

export default function () {
  const problems = [], lines = [];
  for (const seed of [1, 2, 3, 4, 5]) {
    const c = build(seed, 22);
    const count = { steps: 0, secrets: 0 };
    const secrets = c.pieces.filter((p) => PIECES[p.t].secret).length;
    c.enter();
    openSecrets(c, problems, `seed ${seed}`, count);
    const reach = c.reachable();
    const cells = c.pieces.reduce((n, p) => n + footprint(p.t, p.x, p.z, p.r).length, 0);
    if (reach.size !== cells) problems.push(`seed ${seed}: ${reach.size} of ${cells} cells reachable`);
    const kinds = {};
    for (const e of c.layout().edges) kinds[e.kind] = (kinds[e.kind] || 0) + 1;
    if (kinds.gate) problems.push(`seed ${seed}: a new castle grew ${kinds.gate} gatehouses`);

    // walk to every reachable cell from the first room, out along its path
    c.enter();
    let visited = 0;
    for (const k of reach.keys()) {
      if (!goTo(c, reach, k, problems, `seed ${seed}`, count)) break;
      visited++;
    }
    if (visited !== reach.size) problems.push(`seed ${seed}: walked to ${visited} of ${reach.size} cells`);

    // pick a side of the starting room with no way through, and walk into it
    c.enter();
    const [cx, cz] = c.cellOf(c.player.x, c.player.z);
    const shut = DIRS.findIndex(([dx, dz]) => {
      const nx = cx + dx, nz = cz + dz;
      return nx < 0 || nz < 0 || nx >= GRID || nz >= GRID || !reach.has(nz * GRID + nx);
    });
    if (shut >= 0) {
      for (let i = 0; i < 120; i++) c.walk(DIRS[shut][0], DIRS[shut][1], DT);
      const [ex, ez] = c.cellOf(c.player.x, c.player.z);
      if (ex !== cx || ez !== cz) problems.push(`seed ${seed}: walked through a wall to ${ex},${ez}`);
    }

    lines.push(`seed ${seed}: ${c.pieces.length} pieces, ${cells} cells, ${kinds.door || 0} openings, ${kinds.wall || 0} walls, ${kinds.window || 0} windows; pulled ${secrets} switches, walked ${visited} cells in ${count.steps} legs`);
  }
  return { pass: !problems.length, detail: (problems.length ? problems.slice(0, 6).join(' | ') + ' -- ' : '') + lines.join('; ') };
}
