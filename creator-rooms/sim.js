/* Creator Rooms: the rules.

   The baseplate is a grid of cells; pieces (pieces.js) snap onto it and turn in quarter
   turns. From the pieces the sim works out every boundary between cells: open (inside one
   piece), a doorway (two doorways facing), a wall, a window (a doorway facing nothing) or
   a gatehouse's portcullis if an old save has one. A new castle starts empty, so the first
   room the player places is where they start. The walls are boxes the figure walks against,
   so a bot in Node walks exactly the walls the page draws. No page access here at all.

     const castle = createCastle({ saved, on });
     castle.fits(t, x, z, r) / place(t, x, z, r) / removeAt(x, z) / undo()
     castle.layout()        { owner, edges, boxes } for this build (cached by version)
     castle.enter() / walk(dx, dz, dt) / player
     castle.save() / castle.link() and decode(str) */

import { PIECES, TYPES, NPCS, NPC_TYPES, ROYALS, ROYAL_VARIANTS, DIRS, footprint, edgeInfo, secretInfo } from './pieces.js';

// ---------- constants ----------
export const GRID = 12;            // cells across the plate, each way
export const CELL = 4;             // world units a cell
export const STOREY = 3;           // world units a storey (one storey for now)
export const WALL = 0.4;           // wall thickness
export const DOOR = 1.6;           // doorway width
export const PILLAR = 0.5;         // the post at every wall corner
export const RADIUS = 0.35;        // the figure, as a circle
export const SPEED = 4.5;          // world units a second at full stick
export const SECRET_TIME = 1.5;    // seconds a secret door takes to open
const SUBSTEP = 0.1;               // longest single move before walls are checked
export const SPAWN_AT = { x: 5, z: 10 };   // where the figure stands before a room is built

const inPlate = (x, z) => x >= 0 && z >= 0 && x < GRID && z < GRID;
const isInt = (v) => Number.isInteger(v);

export function createCastle({ saved = null, on = () => {} } = {}) {
  const S = {
    pieces: [],                    // rooms plus edge tools: [{ t, x, z, y, r, found, secretProgress }]
    npcs: [],                      // people standing in rooms: [{ t, x, z, r }]
    player: { x: 0, z: 0, yaw: 0, walked: 0 },
    version: 0,
    // Kept as an index array so a save can carry it; the flag lives on the piece so
    // placing or taking pieces away cannot leave a found index pointing at another room.
    get found() { return S.pieces.reduce((a, p, i) => (p.found ? (a.push(i), a) : a), []); },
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

  // Which edge tool, if any, already occupies a boundary?
  function edgePieceAt(axis, gx, gz) {
    return S.pieces.findIndex((p) => {
      if (!PIECES[p.t].edge) return false;
      const e = edgeInfo(p);
      return e.axis === axis && e.gx === gx && e.gz === gz;
    });
  }

  // Does piece t fit with its origin at (x, z) turned r? joins = doorways it would meet.
  // Rooms carry no doorways now: Arch and Hidden door are tools that edit a wall boundary.
  function fits(t, x, z, r, owner = layout().owner) {
    if (!PIECES[t] || !isInt(x) || !isInt(z) || !isInt(r)) return { ok: false, why: 'unknown', joins: 0 };
    if (PIECES[t].edge) return fitsEdge(t, x, z, r & 7);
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

  // An edge piece sits on a real wall between two cells (or a room and the plate). The
  // hidden door's switch needs both a cell to stand in and the plain wall beside the door
  // that it is fixed to; neither can be an opening or empty plate.
  function fitsEdge(t, x, z, r) {
    const e = edgeInfo({ t, x, z, r });
    const base = layout().edges.find((b) => b.axis === e.axis && b.gx === e.gx && b.gz === e.gz);
    if (!base || base.kind !== 'wall') return { ok: false, why: 'that is not a plain wall', joins: 0 };
    if (edgePieceAt(e.axis, e.gx, e.gz) >= 0) return { ok: false, why: 'there is already a door there', joins: 0 };
    if (PIECES[t].secret) {
      const s = secretInfo({ t, x, z, r }, CELL);
      const [sx, sz] = s.cellAt;
      if (!inPlate(sx, sz) || layout().owner[sz * GRID + sx] < 0)
        return { ok: false, why: 'the switch needs a room to stand in', joins: 0 };
      const sw = layout().edges.find((b) => b.axis === s.wall.axis && b.gx === s.wall.gx && b.gz === s.wall.gz);
      if (!sw || sw.kind !== 'wall' || edgePieceAt(s.wall.axis, s.wall.gx, s.wall.gz) >= 0)
        return { ok: false, why: 'the switch needs the wall beside the door', joins: 0 };
    }
    const both = inPlate(e.a[0], e.a[1]) && inPlate(e.b[0], e.b[1]) &&
      layout().owner[e.a[1] * GRID + e.a[0]] >= 0 && layout().owner[e.b[1] * GRID + e.b[0]] >= 0;
    return { ok: true, why: '', joins: both ? 2 : 1 };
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
    if (!PIECES[t]) { on('blocked', { why: 'not a piece you can place' }); return -1; }
    const f = fits(t, x, z, r & 7);
    if (!f.ok) { on('blocked', { why: f.why }); return -1; }
    const piece = { t, x, z, y: 0, r: r & 7, found: false, secretProgress: 0 };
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
    const cells = footprint(piece.t, piece.x, piece.z, piece.r);
    const lost = S.npcs.filter((n) => cells.some((c) => c.x === n.x && c.z === n.z));
    S.npcs = S.npcs.filter((n) => !lost.includes(n));
    S.pieces.splice(i, 1);
    changed();
    history.push({ do: 'remove', piece, index: i, npcs: lost });
    on('remove', { t: piece.t });
    return true;
  }

  // Remove an Arch or Hidden door by the wall it is on, not by a cell.
  function removeEdge(axis, gx, gz) {
    const i = edgePieceAt(axis, gx, gz);
    if (i < 0) return false;
    const piece = S.pieces[i];
    S.pieces.splice(i, 1);
    changed();
    history.push({ do: 'remove', piece, index: i });
    on('remove', { t: piece.t });
    return true;
  }

  // ---------- people ----------
  function npcAt(x, z) { return S.npcs.findIndex((n) => n.x === x && n.z === z); }

  // A person shares a room's cell; they do not own it and cannot stand on bare plate.
  function fitsNpc(t, x, z) {
    if (!NPCS[t]) return { ok: false, why: 'unknown person' };
    if (!inPlate(x, z) || pieceAt(x, z) < 0) return { ok: false, why: 'people need a room' };
    if (npcAt(x, z) >= 0) return { ok: false, why: 'someone is already there' };
    return { ok: true, why: '' };
  }

  // Royals are one kind of person in the strip, but each one looks different. The chosen
  // look lives on the person, so a save or a link keeps the same king/queen/duke/baron.
  // Old links carry no variant: those royals pick one when they arrive.
  function royalVariant(v) {
    return ROYALS[v] ? v : ROYAL_VARIANTS[Math.floor(Math.random() * ROYAL_VARIANTS.length)];
  }

  function placeNpc(t, x, z, r = 0) {
    const f = fitsNpc(t, x, z);
    if (!f.ok) { on('blocked', { why: f.why }); return -1; }
    const npc = { t, x, z, r: r & 3 };
    if (t === 'royal') npc.v = royalVariant();
    const i = S.npcs.push(npc) - 1;
    changed();
    history.push({ do: 'placeNpc', npc });
    on('npc', { i, t, v: npc.v });
    return i;
  }

  function removeNpc(x, z) {
    const i = npcAt(x, z);
    if (i < 0) return false;
    const npc = S.npcs[i];
    S.npcs.splice(i, 1);
    changed();
    history.push({ do: 'removeNpc', npc, index: i });
    on('npcRemove', { t: npc.t });
    return true;
  }

  function undo() {
    const h = history.pop();
    if (!h) return false;
    if (h.do === 'place') { const i = S.pieces.indexOf(h.piece); if (i >= 0) { S.pieces.splice(i, 1); changed(); } }
    else if (h.do === 'placeNpc') { const i = S.npcs.indexOf(h.npc); if (i >= 0) { S.npcs.splice(i, 1); changed(); } }
    else if (h.do === 'removeNpc') { S.npcs.splice(Math.min(h.index, S.npcs.length), 0, h.npc); changed(); }
    else {
      put(h.piece, Math.min(h.index, S.pieces.length));
      if (h.npcs) S.npcs.push(...h.npcs);
      changed();
    }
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
        cellInfo.set(c.z * GRID + c.x, { doors: c.doors, gate, i, hidden: !!c.hidden });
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
      // Rooms have no doorways of their own; an old gatehouse keeps its north entry, so
      // a wall it opens onto is already passable. Every other opening needs an Arch.
      if (a && b) kind = aDoor || bDoor ? 'door' : 'wall';
      else {
        const c = a || b, side = a ? sa : sb;
        out = a ? 1 : -1;
        kind = c.gate === side ? 'gate' : (a ? aDoor : bDoor) ? 'window' : 'wall';
      }
      const hidden = a && a.hidden ? a.i : b && b.hidden ? b.i : -1;
      edges.push({ axis, gx, gz, kind, out, hidden, a: a ? a.i : -1, b: b ? b.i : -1 });
    };
    for (let gz = 0; gz < GRID; gz++) for (let gx = 0; gx <= GRID; gx++) edge('v', gx, gz, gx - 1, gz, 1, gx, gz, 3);
    for (let gz = 0; gz <= GRID; gz++) for (let gx = 0; gx < GRID; gx++) edge('h', gx, gz, gx, gz - 1, 2, gx, gz, 0);

    // Arch and Hidden door edit a wall the room map already found. A hidden door stays a
    // solid wall (and keeps its collision box) until its switch has been pulled and the
    // slab has finished sinking; the view draws that slab separately.
    S.pieces.forEach((p, i) => {
      if (!PIECES[p.t].edge) return;
      const info = edgeInfo(p);
      const e = edges.find((b) => b.axis === info.axis && b.gx === info.gx && b.gz === info.gz);
      if (!e) return;
      if (PIECES[p.t].secret) {
        e.kind = 'secret';
        e.hidden = i;
        e.secret = i;
        e.open = !!p.found && (p.secretProgress || 0) >= 1;
      } else e.kind = 'door';
    });

    // the solid parts as boxes [x0, z0, x1, z1], bucketed by the cells they touch
    const boxes = [], posts = new Set();
    const along = (e, from, to) => {
      const t = WALL / 2;
      if (e.axis === 'v') { const x = e.gx * CELL; return [x - t, e.gz * CELL + from, x + t, e.gz * CELL + to]; }
      const z = e.gz * CELL; return [e.gx * CELL + from, z - t, e.gx * CELL + to, z + t];
    };
    for (const e of edges) {
      if (!(e.kind === 'secret' && e.open)) {
        if (e.kind === 'door') {
          boxes.push(along(e, 0, (CELL - DOOR) / 2), along(e, (CELL + DOOR) / 2, CELL));
        } else boxes.push(along(e, 0, CELL));
      }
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
    const axis = x0 !== x1 ? 'v' : 'h', gx = Math.max(x0, x1), gz = Math.max(z0, z1);
    const e = L.edges.find((e) => e.axis === axis && (axis === 'v' ? e.gx === gx && e.gz === z0 : e.gx === x0 && e.gz === gz));
    if (e && e.kind === 'secret') return e.open ? 'door' : 'secret';
    if (L.owner[z0 * GRID + x0] >= 0 && L.owner[z0 * GRID + x0] === L.owner[z1 * GRID + x1]) return 'open';
    return e ? e.kind : 'none';
  }

  // The room the figure starts in: the first thing the player put down. Old links may
  // still carry a gatehouse; it is just another room here.
  function startPiece() { return S.pieces.find((p) => footprint(p.t, p.x, p.z, p.r).length > 0); }

  // Every cell you can walk to from the starting room. Returns a Map of cell index ->
  // previous cell index (the start maps to -1), so a path can be read back from any of them.
  function reachable() {
    const L = layout();
    const first = startPiece();
    if (!first) return new Map();
    const c = footprint(first.t, first.x, first.z, first.r)[0];
    const start = c.z * GRID + c.x;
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

  // Stand in the first room the player built. On an empty plate there is nowhere to
  // stand yet, so put the figure near the middle and let the walk test wait for a room.
  function enter() {
    const first = startPiece();
    if (first) {
      const c = footprint(first.t, first.x, first.z, first.r)[0];
      P.x = (c.x + 0.5) * CELL; P.z = (c.z + 0.5) * CELL;
    } else {
      P.x = (SPAWN_AT.x + 0.5) * CELL; P.z = (SPAWN_AT.z + 0.5) * CELL;
    }
    P.yaw = 0;
    on('enter', {});
    return !!first;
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

  // Pull the nearest switch the figure can reach. Nothing happens by merely standing near
  // it: in walk mode the player clicks it or presses E. The door only starts moving here.
  function interact() {
    let best = -1, near = Infinity;
    for (let i = 0; i < S.pieces.length; i++) {
      const p = S.pieces[i];
      if (!PIECES[p.t].secret || p.found) continue;
      const s = secretInfo(p, CELL);
      if (!s) continue;
      const d = Math.hypot(P.x - s.x, P.z - s.z);
      if (d <= s.radius && d < near) { near = d; best = i; }
    }
    if (best < 0) return -1;
    const p = S.pieces[best];
    p.found = true;
    p.secretProgress = 0;
    on('secret', { i: best, t: p.t });
    return best;
  }

  // Once found, a hidden door sinks into the floor over its 1.5 s. Only when it is fully
  // down does the wall map drop its collision box.
  function step(dt) {
    if (!(dt > 0)) return;
    let opened = false;
    for (const p of S.pieces) {
      const spec = PIECES[p.t].secret;
      if (!spec || !p.found || (p.secretProgress || 0) >= 1) continue;
      p.secretProgress = Math.min(1, (p.secretProgress || 0) + dt / (spec.seconds || SECRET_TIME));
      if (p.secretProgress >= 1) opened = true;
    }
    if (opened) changed();           // rebuild the wall map without the secret's box
  }

  // ---------- saving and links ----------
  // Takes either a save object ({ pieces, npcs, found, player }) or just a pieces array.
  function load(pieces, found) {
    let npcs = [];
    if (pieces && !Array.isArray(pieces)) { found = pieces.found; npcs = pieces.npcs || []; pieces = pieces.pieces; }
    const list = Array.isArray(pieces) ? pieces : [];
    S.pieces = [];
    S.npcs = [];
    history.length = 0;
    cache = null;
    // Nothing is given to a new castle: every room, including an old gatehouse, comes
    // from the save or link. Rooms load first so the edge tools can refer to their walls;
    // the saved order is restored afterwards so found[] still names the same piece.
    const kept = [];
    const copy = (p) => ({ t: p.t, x: p.x, z: p.z, y: 0, r: p.r, found: false, secretProgress: 0 });
    const validTurn = (p) => isInt(p.r) && p.r >= 0 && p.r <= 7;
    for (const pass of [false, true]) list.forEach((p, old) => {
      if (!p || !PIECES[p.t] || !!PIECES[p.t].edge !== pass) return;
      if (!validTurn(p) || !fits(p.t, p.x, p.z, p.r).ok) return;
      const piece = copy(p);
      S.pieces.push(piece); kept.push({ old, piece }); cache = null;
    });
    S.pieces = kept.sort((a, b) => a.old - b.old).map((k) => k.piece);
    changed();
    if (Array.isArray(found)) for (const i of found) {
      const p = S.pieces[i];
      if (p && PIECES[p.t].secret) { p.found = true; p.secretProgress = 1; }
    }
    if (Array.isArray(npcs)) for (const n of npcs) {
      if (!n || !isInt(n.x) || !isInt(n.z) || !isInt(n.r) || n.r < 0 || n.r > 3) continue;
      if (!fitsNpc(n.t, n.x, n.z).ok) continue;
      const person = { t: n.t, x: n.x, z: n.z, r: n.r };
      if (n.t === 'royal') person.v = royalVariant(n.v);
      S.npcs.push(person);
    }
    changed();
  }

  function save() {
    return {
      pieces: S.pieces.map(({ t, x, z, y, r }) => ({ t, x, z, y, r })),
      npcs: S.npcs.map((n) => n.t === 'royal'
        ? { t: n.t, x: n.x, z: n.z, r: n.r, v: n.v }
        : { t: n.t, x: n.x, z: n.z, r: n.r }),
      found: S.found,
      player: { x: +P.x.toFixed(3), z: +P.z.toFixed(3), yaw: +P.yaw.toFixed(3) },
    };
  }

  load(saved || {});
  enter();
  const sp = saved && saved.player;
  if (sp && Number.isFinite(sp.x) && Number.isFinite(sp.z) && onPiece(sp.x, sp.z)) {
    P.x = sp.x; P.z = sp.z; P.yaw = Number.isFinite(sp.yaw) ? sp.yaw : 0;
    collide();
  }

  return {
    S, get player() { return P; }, get pieces() { return S.pieces; }, get npcs() { return S.npcs; },
    get found() { return S.found; },
    fits: (t, x, z, r) => fits(t, x, z, r & 7), place, removeAt, removeEdge, pieceAt, undo,
    fitsNpc, placeNpc, removeNpc, npcAt,
    edgeAt: (axis, gx, gz) => edgePieceAt(axis, gx, gz),
    canUndo: () => history.length > 0,
    layout, between, reachable, onPiece, cellOf,
    enter, walk, step, interact, load, save,
    link: () => encode(S.pieces, S.npcs),
    text: () => JSON.stringify({ pieces: S.pieces.length, npcs: S.npcs.length, version: S.version, player: save().player, reach: reachable().size }),
  };
}

// Five base-36 characters a piece: type, x, z, storey, turn. People follow after a dot,
// four characters each: type, x, z, turn. A royal's turn character also carries the look:
// 0-3 are old links with no variant, 4+ say which crown (and keep the turn in the low bits).
// Old links have no dot and still decode.
export function encode(pieces, npcs = []) {
  const rooms = pieces.map((p) => [TYPES.indexOf(p.t), p.x, p.z, p.y || 0, p.r].map((n) => n.toString(36)).join('')).join('');
  if (!npcs.length) return rooms;
  const people = npcs.map((n) => {
    const turn = (n.r & 3) + (n.t === 'royal' ? 4 * (ROYAL_VARIANTS.indexOf(n.v) + 1) : 0);
    return [NPC_TYPES.indexOf(n.t), n.x, n.z, turn].map((v) => v.toString(36)).join('');
  }).join('');
  return rooms + '.' + people;
}
export function decode(str) {
  if (typeof str !== 'string') return null;
  const [rooms, people] = str.split('.');
  if (!/^[0-9a-z]*$/.test(rooms) || rooms.length % 5 ||
      (people !== undefined && (!/^[0-9a-z]*$/.test(people) || people.length % 4))) return null;
  const out = [];
  for (let i = 0; i < rooms.length; i += 5) {
    const [t, x, z, y, r] = [...rooms.slice(i, i + 5)].map((c) => parseInt(c, 36));
    if (!TYPES[t]) return null;
    out.push({ t: TYPES[t], x, z, y, r });
  }
  return out;
}
export function decodeNpcs(str) {
  const people = typeof str === 'string' ? str.split('.')[1] : null;
  if (!people) return [];
  const out = [];
  for (let i = 0; i < people.length; i += 4) {
    const [t, x, z, code] = [...people.slice(i, i + 4)].map((c) => parseInt(c, 36));
    if (!NPC_TYPES[t]) return null;
    const person = { t: NPC_TYPES[t], x, z, r: code & 3 };
    if (person.t === 'royal' && code >= 4) {
      const v = ROYAL_VARIANTS[Math.floor(code / 4) - 1];
      if (v) person.v = v;
    }
    out.push(person);
  }
  return out;
}
export function decodeAll(str) {
  const pieces = decode(str), npcs = decodeNpcs(str);
  return pieces && npcs ? { pieces, npcs } : null;
}
