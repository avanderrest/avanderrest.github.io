/* Creator Rooms: the rules.

   The baseplate is a grid of cells; pieces (pieces.js) snap onto it and turn in quarter
   turns. From the pieces the sim works out every boundary between cells: open (inside one
   piece), a doorway (two doorways facing), a wall, a window (a doorway facing nothing) or
   the gate's portcullis. The walls are boxes the figure walks against, so a bot in Node
   walks exactly the walls the page draws. No page access here at all.

     const castle = createCastle({ saved, on });
     castle.fits(t, x, z, r) / place(t, x, z, r) / removeAt(x, z) / undo()
     castle.layout()        { owner, edges, boxes } for this build (cached by version)
     castle.enter() / walk(dx, dz, dt) / player
     castle.save() / castle.link() and decode(str) */

import { PIECES, TYPES, DIRS, footprint } from './pieces.js';

// ---------- constants ----------
export const GRID = 12;            // cells across the plate, each way
export const CELL = 4;             // world units a cell
export const STOREY = 3;           // world units a storey (one storey for now)
export const WALL = 0.4;           // wall thickness
export const DOOR = 1.6;           // doorway width
export const PILLAR = 0.5;         // the post at every wall corner
export const RADIUS = 0.35;        // the figure, as a circle
export const SPEED = 4.5;          // world units a second at full stick
const SUBSTEP = 0.1;               // longest single move before walls are checked
export const GATE_AT = { x: 5, z: 11, r: 0 };

const inPlate = (x, z) => x >= 0 && z >= 0 && x < GRID && z < GRID;
const isInt = (v) => Number.isInteger(v);

export function createCastle({ saved = null, on = () => {} } = {}) {
  const S = {
    pieces: [],                    // [{ t, x, z, y, r }]
    player: { x: 0, z: 0, yaw: 0, walked: 0 },
    version: 0,
  };
  const history = [];              // [{ do: 'place' | 'remove', piece, index }]
  let cache = null;

  // ---------- the grid ----------
  function ownerGrid() {
    const owner = new Int16Array(GRID * GRID).fill(-1);
    S.pieces.forEach((p, i) => { for (const c of footprint(p.t, p.x, p.z, p.r)) owner[c.z * GRID + c.x] = i; });
    return owner;
  }
  const changed = () => { S.version++; cache = null; };

  // Does piece t fit with its origin at (x, z) turned r? joins = doorways it would meet.
  function fits(t, x, z, r, owner = layout().owner) {
    if (!PIECES[t] || !isInt(x) || !isInt(z) || !isInt(r)) return { ok: false, why: 'unknown', joins: 0 };
    const cells = footprint(t, x, z, r & 3);
    let joins = 0;
    for (const c of cells) {
      if (!inPlate(c.x, c.z)) return { ok: false, why: 'off the plate', joins: 0 };
      if (owner[c.z * GRID + c.x] >= 0) return { ok: false, why: 'taken', joins: 0 };
    }
    for (const c of cells) for (const d of c.doors) {
      const nx = c.x + DIRS[d][0], nz = c.z + DIRS[d][1];
      if (!inPlate(nx, nz)) continue;
      const o = owner[nz * GRID + nx];
      if (o >= 0 && doorsAt(o, nx, nz).includes((d + 2) & 3)) joins++;
    }
    return { ok: true, why: '', joins };
  }
  function doorsAt(i, x, z) {
    const p = S.pieces[i];
    const c = footprint(p.t, p.x, p.z, p.r).find((c) => c.x === x && c.z === z);
    return c ? c.doors : [];
  }

  function put(piece, index = S.pieces.length) {
    S.pieces.splice(index, 0, piece);
    changed();
    return index;
  }

  function place(t, x, z, r = 0) {
    if (!PIECES[t] || PIECES[t].fixed) { on('blocked', { why: 'not a piece you can place' }); return -1; }
    const f = fits(t, x, z, r & 3);
    if (!f.ok) { on('blocked', { why: f.why }); return -1; }
    const piece = { t, x, z, y: 0, r: r & 3 };
    const i = put(piece);
    history.push({ do: 'place', piece });
    on('place', { t, i, joins: f.joins });
    return i;
  }

  function pieceAt(x, z) { return inPlate(x, z) ? layout().owner[z * GRID + x] : -1; }

  function removeAt(x, z) {
    const i = pieceAt(x, z);
    if (i < 0) return false;
    const piece = S.pieces[i];
    if (PIECES[piece.t].fixed) { on('blocked', { why: 'the gatehouse stays' }); return false; }
    S.pieces.splice(i, 1);
    changed();
    history.push({ do: 'remove', piece, index: i });
    on('remove', { t: piece.t });
    return true;
  }

  function undo() {
    const h = history.pop();
    if (!h) return false;
    if (h.do === 'place') { const i = S.pieces.indexOf(h.piece); if (i >= 0) { S.pieces.splice(i, 1); changed(); } }
    else put(h.piece, Math.min(h.index, S.pieces.length));
    on('undo', { did: h.do });
    return true;
  }

  // ---------- the wall map ----------
  // Every boundary between two cells with a piece on at least one side. axis 'v' is the
  // line x = gx * CELL between cells (gx-1, gz) and (gx, gz); axis 'h' is z = gz * CELL
  // between (gx, gz-1) and (gx, gz). out is +1 / -1 when the far / near side is empty
  // plate (an outside wall), 0 inside.
  function layout() {
    if (cache) return cache;
    const owner = ownerGrid();
    const own = (x, z) => (inPlate(x, z) ? owner[z * GRID + x] : -1);
    const cellInfo = new Map();
    S.pieces.forEach((p, i) => {
      for (const c of footprint(p.t, p.x, p.z, p.r)) {
        const gate = PIECES[p.t].gate != null ? (PIECES[p.t].gate + p.r) & 3 : -1;
        cellInfo.set(c.z * GRID + c.x, { doors: c.doors, gate, i });
      }
    });
    const info = (x, z) => (own(x, z) >= 0 ? cellInfo.get(z * GRID + x) : null);
    const edges = [];
    const edge = (axis, gx, gz, ax, az, sa, bx, bz, sb) => {
      const a = info(ax, az), b = info(bx, bz);
      if (!a && !b) return;
      if (a && b && a.i === b.i) return;
      const aDoor = a && a.doors.includes(sa), bDoor = b && b.doors.includes(sb);
      let kind, out = 0;
      if (a && b) kind = aDoor && bDoor ? 'door' : 'wall';
      else {
        const c = a || b, side = a ? sa : sb;
        out = a ? 1 : -1;
        kind = c.gate === side ? 'gate' : (a ? aDoor : bDoor) ? 'window' : 'wall';
      }
      edges.push({ axis, gx, gz, kind, out, a: a ? a.i : -1, b: b ? b.i : -1 });
    };
    for (let gz = 0; gz < GRID; gz++) for (let gx = 0; gx <= GRID; gx++) edge('v', gx, gz, gx - 1, gz, 1, gx, gz, 3);
    for (let gz = 0; gz <= GRID; gz++) for (let gx = 0; gx < GRID; gx++) edge('h', gx, gz, gx, gz - 1, 2, gx, gz, 0);

    // the solid parts as boxes [x0, z0, x1, z1], bucketed by the cells they touch
    const boxes = [], posts = new Set();
    const along = (e, from, to) => {
      const t = WALL / 2;
      if (e.axis === 'v') { const x = e.gx * CELL; return [x - t, e.gz * CELL + from, x + t, e.gz * CELL + to]; }
      const z = e.gz * CELL; return [e.gx * CELL + from, z - t, e.gx * CELL + to, z + t];
    };
    for (const e of edges) {
      if (e.kind === 'door') {
        boxes.push(along(e, 0, (CELL - DOOR) / 2), along(e, (CELL + DOOR) / 2, CELL));
      } else boxes.push(along(e, 0, CELL));
      const [x0, z0] = [e.gx, e.gz], [x1, z1] = e.axis === 'v' ? [e.gx, e.gz + 1] : [e.gx + 1, e.gz];
      posts.add(x0 + ',' + z0); posts.add(x1 + ',' + z1);
    }
    const postList = [...posts].map((k) => k.split(',').map(Number));
    for (const [vx, vz] of postList) {
      const h = PILLAR / 2;
      boxes.push([vx * CELL - h, vz * CELL - h, vx * CELL + h, vz * CELL + h]);
    }
    const buckets = Array.from({ length: GRID * GRID }, () => []);
    for (const b of boxes) {
      const cx0 = Math.max(0, Math.floor(b[0] / CELL - 0.001)), cx1 = Math.min(GRID - 1, Math.floor(b[2] / CELL));
      const cz0 = Math.max(0, Math.floor(b[1] / CELL - 0.001)), cz1 = Math.min(GRID - 1, Math.floor(b[3] / CELL));
      for (let z = cz0; z <= cz1; z++) for (let x = cx0; x <= cx1; x++) buckets[z * GRID + x].push(b);
    }
    cache = { owner, edges, boxes, buckets, posts: postList, version: S.version };
    return cache;
  }

  // Which edge lies between two side-by-side cells, and what is it?
  function between(x0, z0, x1, z1) {
    const L = layout();
    if (L.owner[z0 * GRID + x0] >= 0 && L.owner[z0 * GRID + x0] === L.owner[z1 * GRID + x1]) return 'open';
    const axis = x0 !== x1 ? 'v' : 'h', gx = Math.max(x0, x1), gz = Math.max(z0, z1);
    const e = L.edges.find((e) => e.axis === axis && (axis === 'v' ? e.gx === gx && e.gz === z0 : e.gx === x0 && e.gz === gz));
    return e ? e.kind : 'none';
  }

  // Every cell you can walk to from the gate. Returns a Map of cell index -> previous cell
  // index (the gate's cell maps to -1), so a path can be read back from any of them.
  function reachable() {
    const L = layout();
    const g = S.pieces.findIndex((p) => p.t === 'gate');
    if (g < 0) return new Map();
    const start = S.pieces[g].z * GRID + S.pieces[g].x;
    const seen = new Map([[start, -1]]), queue = [start];
    while (queue.length) {
      const k = queue.shift(), x = k % GRID, z = (k / GRID) | 0;
      for (const [dx, dz] of DIRS) {
        const nx = x + dx, nz = z + dz;
        if (!inPlate(nx, nz) || L.owner[nz * GRID + nx] < 0 || seen.has(nz * GRID + nx)) continue;
        const kind = between(x, z, nx, nz);
        if (kind === 'open' || kind === 'door') { seen.set(nz * GRID + nx, k); queue.push(nz * GRID + nx); }
      }
    }
    return seen;
  }

  // ---------- walking ----------
  const P = S.player;
  function cellOf(x, z) { return [Math.floor(x / CELL), Math.floor(z / CELL)]; }
  function onPiece(x = P.x, z = P.z) { const [cx, cz] = cellOf(x, z); return pieceAt(cx, cz) >= 0; }

  // Stand in the gatehouse, facing in through its doorway.
  function enter() {
    const g = S.pieces.find((p) => p.t === 'gate');
    P.x = (g.x + 0.5) * CELL; P.z = (g.z + 0.5) * CELL;
    const d = footprint(g.t, g.x, g.z, g.r)[0].doors[0];
    P.yaw = Math.atan2(DIRS[d][0], -DIRS[d][1]);
    on('enter', {});
  }

  function collide() {
    const L = layout(), r2 = RADIUS * RADIUS;
    for (let it = 0; it < 4; it++) {
      let pushed = false;
      const [cx, cz] = cellOf(P.x, P.z);
      for (let z = cz - 1; z <= cz + 1; z++) for (let x = cx - 1; x <= cx + 1; x++) {
        if (!inPlate(x, z)) continue;
        for (const b of L.buckets[z * GRID + x]) {
          const qx = Math.min(Math.max(P.x, b[0]), b[2]), qz = Math.min(Math.max(P.z, b[1]), b[3]);
          const dx = P.x - qx, dz = P.z - qz, d2 = dx * dx + dz * dz;
          if (d2 >= r2) continue;
          pushed = true;
          if (d2 > 1e-12) { const d = Math.sqrt(d2), k = (RADIUS - d) / d; P.x += dx * k; P.z += dz * k; }
          else {        // the centre got inside the box: out by the shortest way
            const opts = [[b[0] - RADIUS - P.x, 0], [b[2] + RADIUS - P.x, 0], [0, b[1] - RADIUS - P.z], [0, b[3] + RADIUS - P.z]];
            opts.sort((u, v) => Math.abs(u[0] + u[1]) - Math.abs(v[0] + v[1]));
            P.x += opts[0][0]; P.z += opts[0][1];
          }
        }
      }
      if (!pushed) break;
    }
  }

  // Walk in world direction (dx, dz), length up to 1 (a full stick), for dt seconds.
  function walk(dx, dz, dt) {
    let len = Math.hypot(dx, dz);
    if (len < 1e-4 || !(dt > 0)) return 0;
    if (len > 1) { dx /= len; dz /= len; len = 1; }
    P.yaw = Math.atan2(dx, -dz);
    const dist = SPEED * dt * len, n = Math.max(1, Math.ceil(dist / SUBSTEP));
    const ux = dx / len, uz = dz / len, x0 = P.x, z0 = P.z;
    for (let i = 0; i < n; i++) {
      const px = P.x, pz = P.z;
      P.x += ux * dist / n; P.z += uz * dist / n;
      collide();
      if (!onPiece()) { P.x = px; P.z = pz; }     // never step off the castle (a safety net: walls should stop it first)
    }
    const moved = Math.hypot(P.x - x0, P.z - z0);
    P.walked += moved;
    return moved;
  }

  function step() { /* nothing moves on its own yet: secrets will open here */ }

  // ---------- saving and links ----------
  function load(pieces) {
    S.pieces = [];
    history.length = 0;
    const gate = pieces.find((p) => p && p.t === 'gate');
    const g = gate && fits('gate', gate.x, gate.z, gate.r).ok ? gate : GATE_AT;
    S.pieces.push({ t: 'gate', x: g.x, z: g.z, y: 0, r: g.r & 3 });
    cache = null;
    for (const p of pieces) {
      if (!p || p.t === 'gate' || !PIECES[p.t] || PIECES[p.t].fixed) continue;
      if (!fits(p.t, p.x, p.z, p.r).ok || !isInt(p.r) || p.r < 0 || p.r > 3) continue;
      S.pieces.push({ t: p.t, x: p.x, z: p.z, y: 0, r: p.r });
      cache = null;
    }
    changed();
  }

  function save() {
    return {
      pieces: S.pieces.map(({ t, x, z, y, r }) => ({ t, x, z, y, r })),
      player: { x: +P.x.toFixed(3), z: +P.z.toFixed(3), yaw: +P.yaw.toFixed(3) },
    };
  }

  load(saved && Array.isArray(saved.pieces) ? saved.pieces : []);
  enter();
  const sp = saved && saved.player;
  if (sp && Number.isFinite(sp.x) && Number.isFinite(sp.z) && onPiece(sp.x, sp.z)) {
    P.x = sp.x; P.z = sp.z; P.yaw = Number.isFinite(sp.yaw) ? sp.yaw : 0;
    collide();
  }

  return {
    S, get player() { return P; }, get pieces() { return S.pieces; },
    fits: (t, x, z, r) => fits(t, x, z, r & 3), place, removeAt, pieceAt, undo,
    canUndo: () => history.length > 0,
    layout, between, reachable, onPiece, cellOf,
    enter, walk, step, load, save,
    link: () => encode(S.pieces),
    text: () => JSON.stringify({ pieces: S.pieces.length, version: S.version, player: save().player, reach: reachable().size }),
  };
}

// Five base-36 characters a piece: type, x, z, storey, turn.
export function encode(pieces) {
  return pieces.map((p) => [TYPES.indexOf(p.t), p.x, p.z, p.y || 0, p.r].map((n) => n.toString(36)).join('')).join('');
}
export function decode(str) {
  if (typeof str !== 'string' || !/^[0-9a-z]*$/.test(str) || str.length % 5) return null;
  const out = [];
  for (let i = 0; i < str.length; i += 5) {
    const [t, x, z, y, r] = [...str.slice(i, i + 5)].map((c) => parseInt(c, 36));
    if (!TYPES[t]) return null;
    out.push({ t: TYPES[t], x, z, y, r });
  }
  return out;
}
