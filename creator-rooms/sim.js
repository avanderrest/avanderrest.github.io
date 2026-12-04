/* Creator Rooms: the rules.

   The baseplate is a grid of cells; pieces (pieces.js) snap onto it and turn in quarter
   turns. From the pieces the sim works out every boundary between cells: open (inside one
   piece), a doorway (two doorways facing), a wall, a window (a doorway facing nothing) or
   a gatehouse's portcullis if an old save has one. A new castle starts empty, so the first
   room the player places is where they start. The walls are boxes the figure walks against,
   so a bot in Node walks exactly the walls the page draws. No page access here at all.

     const castle = createCastle({ saved, on });
     castle.fits(t, x, z, r, floor) / place(t, x, z, r, floor) / removeAt(x, z, floor) / undo()
     castle.layout(floor)   { owner, edges, boxes } for this storey (cached by version)
     castle.enter() / walk(dx, dz, dt) / player
     castle.save() / castle.link() and decode(str) */

import { PIECES, TYPES, NPCS, NPC_LINK_TYPES, ROYALS, ROYAL_VARIANTS, DIRS, footprint, edgeInfo, secretInfo, turn,
  UNLOCKS, LAND, HATS, unlockFor, landFor } from './pieces.js';

// ---------- constants ----------
export const GRID = 64;            // cells across the plate at its largest; the land grows towards it as you build
export const MARGIN = 6;           // the land always runs this many cells past the furthest piece
export const CELL = 4;             // world units a cell
export const STOREY = 3;           // world units from one floor to the next
export const FLOORS = 3;           // ground plus two buildable storeys
export const WALL = 0.4;           // wall thickness
export const DOOR = 1.6;           // doorway width
export const PILLAR = 0.5;         // the post at every wall corner
export const RADIUS = 0.35;        // the figure, as a circle
export const SPEED = 4.5;          // world units a second at full stick
export const SECRET_TIME = 1.5;    // seconds a secret door takes to open
export const STAIR_STEPS = 8;      // four treads up each leg of the L
export const STAIR_RUN = 0.73;     // world units between tread centres
export const STAIR_WIDTH = 1.35;   // narrow enough to walk between the treads and a doorway
export const STAIR_FOOT = -1.3;    // local coordinate where each leg starts
export const STAIR_TURN = 1.3;     // local coordinate of the corner between the legs
export const STAIR_TOP = STAIR_FOOT + (STAIR_STEPS / 2 - 1) * STAIR_RUN + STAIR_RUN / 2;
export const STAIR_RAIL = 0.18;    // clearance between the last tread and the landing deck
export const LANDING_RISE = 0.06;  // landing tiles stand clear of the last tread
export const UPPER = STOREY + LANDING_RISE;  // height from one floor to the next
const SUBSTEP = 0.1;               // longest single move before walls are checked
export const SPAWN_AT = { x: 5, z: 10 };   // where the figure stands before a room is built

const isInt = (v) => Number.isInteger(v);
const clearCache = () => Array.from({ length: FLOORS }, () => null);
const validFloor = (f) => isInt(f) && f >= 0 && f < FLOORS;

export function createCastle({ saved = null, on = () => {} } = {}) {
  const S = {
    pieces: [],                    // rooms plus edge tools: [{ t, x, z, y, r, found, secretProgress }]
    npcs: [],                      // people standing in rooms: [{ t, x, z, r }]
    player: { x: 0, z: 0, yaw: 0, walked: 0, level: 0 },   // level counts floors above the plate
    version: 0,
    cheer: 0,                      // hearts the town has earned (a count; nothing is locked)
    land: landFor(),               // cells of buildable land each way: the whole plate
    // Kept as an index array so a save can carry it; the flag lives on the piece so
    // placing or taking pieces away cannot leave a found index pointing at another room.
    get found() { return S.pieces.reduce((a, p, i) => (p.found ? (a.push(i), a) : a), []); },
  };
  const history = [];              // [{ do: 'place' | 'remove', piece, index }]
  const inPlate = (x, z) => x >= 0 && z >= 0 && x < S.land && z < S.land;

  // ---------- cheer ----------
  // A heart each time someone enjoys what another person made. UNLOCKS is empty now, so
  // everything is open and no 'unlock' is ever sent.
  const isOpen = (kind, id) => { const u = unlockFor(kind, id); return !u || S.cheer >= u.at; };
  function addCheer(n = 1, why = '') {
    const was = S.cheer;
    S.cheer = Math.max(0, was + n);
    on('cheer', { cheer: S.cheer, why });
    for (const u of UNLOCKS) if (was < u.at && S.cheer >= u.at) {
      const land = landFor(S.cheer);
      if (land > S.land) { S.land = land; changed(); }
      on('unlock', { ...u, cheer: S.cheer });
    }
  }
  const nextUnlock = () => UNLOCKS.find((u) => S.cheer < u.at) || null;
  // A person keeps a hat a tailor made: its index in HATS, saved with them.
  function wearHat(npc, hat) {
    if (!S.npcs.includes(npc) || !Number.isInteger(hat) || hat < 0 || hat >= HATS.length) return false;
    npc.hat = hat;
    return true;
  }
  let cache = clearCache();        // one wall map per storey

  // ---------- the grid ----------
  // Each storey owns its own grid. Rooms above the ground need a room beneath them (checked
  // in fits); a stair on any floor also lends its cell to the floor above as a landing.
  function ownerGrid(floor = 0) {
    const owner = new Int16Array(GRID * GRID).fill(-1);
    // A stair below lends its cell to this floor as a landing. A stair built on that cell
    // on this floor is allowed to claim it; the landing is overwritten by the real room.
    if (floor > 0) for (let i = 0; i < S.pieces.length; i++) {
      const p = S.pieces[i];
      if (!PIECES[p.t].stairs || (p.y || 0) !== floor - 1) continue;
      for (const c of footprint(p.t, p.x, p.z, pieceTurn(p))) owner[c.z * GRID + c.x] = i;
    }
    S.pieces.forEach((p, i) => {
      if ((p.y || 0) !== floor) return;
      for (const c of footprint(p.t, p.x, p.z, pieceTurn(p))) owner[c.z * GRID + c.x] = i;
    });
    return owner;
  }
  const changed = () => { S.version++; cache = clearCache(); };

  // Which side of a one-cell piece an edge lies on: 0 north, 1 east, 2 south, 3 west.
  function wallSide(e, p) {
    if (e.axis === 'h' && e.gx === p.x) {
      if (e.gz === p.z) return 0;
      if (e.gz === p.z + 1) return 2;
    } else if (e.axis === 'v' && e.gz === p.z) {
      if (e.gx === p.x + 1) return 1;
      if (e.gx === p.x) return 3;
    }
    return -1;
  }

  // Score the four turns for a stair, optionally as if one more wall were cut. The turn in
  // the save stays as the player's choice; this is the turn the flight actually takes. An
  // Arch on the landing counts too, unless a second flight has taken that cell over.
  function stairTurn(p, extraSide = -1) {
    const r = (p.r & 3) || 0, floor = p.y || 0, open = new Set();
    if (extraSide >= 0) open.add(extraSide);
    const landingTaken = floor + 1 >= FLOORS || S.pieces.some((q) =>
      !!PIECES[q.t].stairs && q.x === p.x && q.z === p.z && (q.y || 0) === floor + 1);
    for (const q of S.pieces) {
      const spec = PIECES[q.t];
      if (!spec || !spec.edge || spec.torch) continue;
      const qFloor = q.y || 0;
      if (qFloor !== floor && (qFloor !== floor + 1 || landingTaken)) continue;
      const side = wallSide(edgeInfo(q), p);
      if (side >= 0) open.add(side);
    }
    if (!open.size) return r;
    // Local east is the landing, local south the foot; turning the flight puts those two
    // sides against the cut walls. Prefer the landing and, on a tie, the nearest old turn.
    let best = r, bestScore = -Infinity;
    for (let t = 0; t < 4; t++) {
      const landing = (1 + t) & 3, foot = (2 + t) & 3;
      let score = 0;
      for (const s of open) score += s === landing ? 3 : s === foot ? 2 : 0;
      score -= Math.min(Math.abs(t - r), 4 - Math.abs(t - r)) * 0.1;
      if (score > bestScore) { bestScore = score; best = t; }
    }
    return best;
  }
  function pieceTurn(p) {
    if (!PIECES[p.t] || !PIECES[p.t].stairs) return (p.r & 3) || 0;
    return stairTurn(p);
  }

  // A stair room has only two walls that lead anywhere: the landing deck and the clear
  // ground at the foot of the flight. The other two sides are just gaps around the treads,
  // so a doorway cannot be cut there. Check the turn this doorway would produce, since the
  // first Arch is what makes its own wall the landing. Windows and sconces are not doorways.
  function stairGapWall(e) {
    for (const i of [e.a, e.b]) {
      const p = S.pieces[i];
      if (!p || !PIECES[p.t] || !PIECES[p.t].stairs) continue;
      const side = wallSide(e, p);
      if (side < 0) continue;
      const turn = stairTurn(p, side), landing = (1 + turn) & 3, foot = (2 + turn) & 3;
      if (side !== landing && side !== foot) return true;
    }
    return false;
  }

  // An Arch in a stair wall belongs in the middle of the walkable strip that meets that
  // wall: the clear ground beside the treads at the foot, or the deck at the landing. Return
  // its distance along the edge from the wall's start, so the sim's gaps and the bricks agree.
  function stairDoorAt(e) {
    const stair = [e.a, e.b].map((i) => S.pieces[i])
      .find((p) => p && PIECES[p.t] && PIECES[p.t].stairs && wallSide(e, p) >= 0);
    if (!stair) return CELL / 2;
    const side = wallSide(e, stair), r = pieceTurn(stair);
    const foot = (2 + r) & 3, landing = (1 + r) & 3;
    // Both strips run along `a` in the stair's own axes: the landing deck at the top, and
    // the clear ground beside the first flight at the foot, not the treads themselves.
    // `b` is only used to cross from one wall to the other.
    const deckA = (-CELL / 2 + STAIR_TURN - STAIR_RUN / 2) / 2;
    const footB = (STAIR_FOOT + STAIR_WIDTH / 2 + CELL / 2) / 2;
    const q = side === foot ? stairPoint(stair, 0, footB)
      : side === landing ? stairPoint(stair, deckA, 0) : null;
    if (!q) return CELL / 2;
    const m = e.axis === 'v' ? q.z - e.gz * CELL : q.x - e.gx * CELL;
    return Math.max(DOOR / 2 + 0.12, Math.min(CELL - DOOR / 2 - 0.12, m));
  }

  // Which edge tool, if any, already occupies a boundary?
  function edgePieceAt(axis, gx, gz, floor = 0) {
    return S.pieces.findIndex((p) => {
      if (!PIECES[p.t].edge || (p.y || 0) !== floor) return false;
      const e = edgeInfo(p);
      return e.axis === axis && e.gx === gx && e.gz === gz;
    });
  }

  // Does piece t fit with its origin at (x, z) turned r? joins = doorways it would meet.
  // Rooms carry no doorways now: Arch and Hidden door are tools that edit a wall boundary.
  // Any room off the ground needs a room under every cell of its footprint.
  function fits(t, x, z, r, floor = 0, owner = layout(floor).owner, strict = true) {
    if (!PIECES[t] || !isInt(x) || !isInt(z) || !isInt(r) || !validFloor(floor))
      return { ok: false, why: 'unknown', joins: 0 };
    if (PIECES[t].stairs && floor >= FLOORS - 1)
      return { ok: false, why: 'the stairs already reach the top', joins: 0 };
    if (PIECES[t].edge) return fitsEdge(t, x, z, r & 7, floor);
    // A decoration sits on bare plate on the ground: no walls, no storeys above, one to a cell.
    if (PIECES[t].deco) {
      if (floor !== 0) return { ok: false, why: 'decorations go on the ground', joins: 0 };
      for (const c of footprint(t, x, z, r & 3)) {
        if (!inPlate(c.x, c.z)) return { ok: false, why: 'off the plate', joins: 0 };
        if (owner[c.z * GRID + c.x] >= 0) return { ok: false, why: 'taken', joins: 0 };
      }
      return { ok: true, why: '', joins: 0 };
    }
    const cells = footprint(t, x, z, r & 3);
    const L = layout(floor);
    let joins = 0;
    for (const c of cells) {
      if (!inPlate(c.x, c.z)) return { ok: false, why: 'off the plate', joins: 0 };
      const k = c.z * GRID + c.x, o = owner[k];
      // A stair may take over the landing a lower flight lends it: that is how a second
      // flight is built. Ordinary rooms still cannot sit on a landing.
      const landing = o >= 0 && L.landings.has(k) && !!PIECES[t].stairs &&
        !!PIECES[S.pieces[o].t].stairs && (S.pieces[o].y || 0) === floor - 1;
      if (o >= 0 && !landing) return { ok: false, why: 'taken', joins: 0 };
      if (floor > 0 && layout(floor - 1).owner[c.z * GRID + c.x] < 0)
        return { ok: false, why: 'there is no room below', joins: 0 };
    }
    if (PIECES[t].stairs) {
      const landing = layout(floor + 1).owner;
      if (cells.some((c) => landing[c.z * GRID + c.x] >= 0))
        return { ok: false, why: 'the landing is taken', joins: 0 };
    }
    // A building stays its own kind: no leaning a house on the castle, nor a shop on either —
    // leave a path between them. Stairs are welcome beside anything, since they take the look
    // of the building they climb in. (Older saves are loaded without this rule.)
    if (strict && !PIECES[t].stairs) {
      const mine = PIECES[t].wall || 'brick';
      for (const c of cells) for (const [dx, dz] of DIRS) {
        const nx = c.x + dx, nz = c.z + dz;
        if (!inPlate(nx, nz)) continue;
        const j = owner[nz * GRID + nx];
        if (j < 0) continue;
        const spec = PIECES[S.pieces[j].t];
        if (spec.edge || spec.deco || spec.stairs) continue;
        if ((spec.wall || 'brick') !== mine)
          return { ok: false, why: 'that touches a different building', joins: 0 };
      }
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
  function fitsEdge(t, x, z, r, floor = 0) {
    const e = edgeInfo({ t, x, z, r });
    const L = layout(floor);
    const base = L.edges.find((b) => b.axis === e.axis && b.gx === e.gx && b.gz === e.gz);
    if (!base || base.kind !== 'wall' || base.virtual)
      return { ok: false, why: 'that is not a plain wall', joins: 0 };
    if (edgePieceAt(e.axis, e.gx, e.gz, floor) >= 0) return { ok: false, why: 'there is already a door there', joins: 0 };
    if (!PIECES[t].torch && !PIECES[t].window && stairGapWall(base))
      return { ok: false, why: 'a stair only opens on its tread or landing side', joins: 0 };
    // A shopfront is glazed into a wall that has the shop itself behind it, so it always
    // shows a shop's wares rather than a pane onto a corridor.
    if (PIECES[t].shopWindow) {
      const shop = [e.a, e.b].some(([ux, uz]) => {
        if (!inPlate(ux, uz)) return false;
        const j = L.owner[uz * GRID + ux];
        return j >= 0 && S.pieces[j].t === 'shop';
      });
      if (!shop) return { ok: false, why: 'a shop window needs a shop', joins: 0 };
    }
    if (PIECES[t].secret) {
      const s = secretInfo({ t, x, z, r }, CELL);
      const [sx, sz] = s.cellAt;
      if (!inPlate(sx, sz) || L.owner[sz * GRID + sx] < 0)
        return { ok: false, why: 'the switch needs a room to stand in', joins: 0 };
      const sw = L.edges.find((b) => b.axis === s.wall.axis && b.gx === s.wall.gx && b.gz === s.wall.gz);
      if (!sw || sw.kind !== 'wall' || sw.virtual || edgePieceAt(s.wall.axis, s.wall.gx, s.wall.gz, floor) >= 0)
        return { ok: false, why: 'the switch needs the wall beside the door', joins: 0 };
    }
    const both = inPlate(e.a[0], e.a[1]) && inPlate(e.b[0], e.b[1]) &&
      L.owner[e.a[1] * GRID + e.a[0]] >= 0 && L.owner[e.b[1] * GRID + e.b[0]] >= 0;
    return { ok: true, why: '', joins: both ? 2 : 1 };
  }

  function doorsAt(i, x, z) {
    const p = S.pieces[i];
    const c = footprint(p.t, p.x, p.z, pieceTurn(p)).find((c) => c.x === x && c.z === z);
    return c ? c.doors : [];
  }

  // The land grows as the town does: always MARGIN cells past the furthest piece, east and south.
  const reachOf = (p) => footprint(p.t, p.x, p.z, pieceTurn(p)).reduce((k, c) => Math.max(k, c.x + 1, c.z + 1), p.x + 1);
  const grow = (reach) => {
    const land = Math.min(GRID, Math.max(S.land, reach + MARGIN));
    if (land !== S.land) S.land = land;
  };
  function put(piece, index = S.pieces.length) {
    S.pieces.splice(index, 0, piece);
    grow(reachOf(piece));
    changed();
    return index;
  }

  function place(t, x, z, r = 0, floor = 0) {
    if (!PIECES[t]) { on('blocked', { why: 'not a piece you can place' }); return -1; }
    if (!isOpen('piece', t)) { on('blocked', { why: `the town needs ${unlockFor('piece', t).at} cheer for that` }); return -1; }
    const f = fits(t, x, z, r & 7, floor);
    if (!f.ok) { on('blocked', { why: f.why }); return -1; }
    const piece = { t, x, z, y: floor, r: r & 7, found: false, secretProgress: 0 };
    // An edge tool placed between two occupied cells (including a lent landing) needs both
    // sides to stay. Outer-wall tools have just one side and may outlive their neighbour.
    if (PIECES[t].edge) piece.both = f.joins === 2;
    const i = put(piece);
    history.push({ do: 'place', piece });
    on('place', { t, i, joins: f.joins, floor: piece.y });
    return i;
  }

  function pieceAt(x, z, floor = 0) { return inPlate(x, z) ? layout(floor).owner[z * GRID + x] : -1; }

  function removeAt(x, z, floor = 0) {
    const i = pieceAt(x, z, floor);
    if (i < 0 || (S.pieces[i].y || 0) !== floor) return false;  // a landing is not a room to take
    const gone = [];
    const drop = (j) => {
      gone.push({ piece: S.pieces[j], index: j });
      S.pieces.splice(j, 1);
      changed();
    };
    drop(i);

    // Taking away a room takes whatever was balanced on it, floor by floor: rooms and
    // wall tools lose their support when the cell below (or the cell itself) is gone.
    const occupied = (ux, uz, f) => inPlate(ux, uz) && layout(f).owner[uz * GRID + ux] >= 0;
    const unsupported = (q) => {
      const f = q.y || 0;
      // A shopfront belongs to its shop: taking the shop away takes the window with it, even
      // on the ground floor, where other wall tools are allowed to outlive their neighbour.
      if (PIECES[q.t].shopWindow) {
        const e = edgeInfo(q);
        const shop = [e.a, e.b].some(([ux, uz]) => {
          if (!occupied(ux, uz, f)) return false;
          const j = pieceAt(ux, uz, f);
          return j >= 0 && S.pieces[j].t === 'shop';
        });
        if (!shop) return true;
      }
      if (f <= 0) return false;
      if (PIECES[q.t].edge) {
        const e = edgeInfo(q);
        const sides = [e.a, e.b].filter(([ux, uz]) => occupied(ux, uz, f));
        if (!sides.length || sides.some(([ux, uz]) => !occupied(ux, uz, f - 1))) return true;
        return !!q.both && sides.length < 2;   // an Arch into a landing must keep both sides
      }
      return footprint(q.t, q.x, q.z, pieceTurn(q)).some((c) => !occupied(c.x, c.z, f - 1));
    };
    for (let again = true; again;) {
      again = false;
      for (let j = S.pieces.length - 1; j >= 0; j--) {
        if (!unsupported(S.pieces[j])) continue;
        drop(j);
        again = true;
      }
    }

    const cells = new Set();
    gone.forEach(({ piece }) => {
      const f = piece.y || 0;
      footprint(piece.t, piece.x, piece.z, pieceTurn(piece)).forEach((c) => {
        cells.add(`${f}:${c.x},${c.z}`);
        // A stair also owns the landing it lends to the floor above.
        if (PIECES[piece.t].stairs) cells.add(`${f + 1}:${c.x},${c.z}`);
      });
    });
    const lost = S.npcs.filter((n) => cells.has(`${n.y || 0}:${n.x},${n.z}`));
    S.npcs = S.npcs.filter((n) => !lost.includes(n));
    while (P.level > 0 && !onPiece(P.x, P.z, P.level)) P.level--;   // the floor underfoot went away
    if (!onPiece()) enter();

    // Undo pops the last entry first: put the base room back last so the upper pieces
    // return to their original indices.
    history.push({ do: 'remove', piece: gone[0].piece, index: gone[0].index, npcs: lost });
    for (const { piece, index } of gone.slice(1).sort((a, b) => b.index - a.index))
      history.push({ do: 'remove', piece, index });
    on('remove', { t: gone[0].piece.t });
    return true;
  }

  // Remove an Arch or Hidden door by the wall it is on, not by a cell.
  function removeEdge(axis, gx, gz, floor = 0) {
    const i = edgePieceAt(axis, gx, gz, floor);
    if (i < 0) return false;
    const piece = S.pieces[i];
    S.pieces.splice(i, 1);
    changed();
    history.push({ do: 'remove', piece, index: i });
    on('remove', { t: piece.t });
    return true;
  }

  // ---------- moving a whole building ----------
  // A building is what you can walk through, plus what holds it up: rooms joined by an Arch,
  // a gate or an open secret door, and the rooms directly above or below a moved cell. Its
  // wall tools travel with it when both sides come along, or when the far side is open plate;
  // a tool that joins it to another building stays where it is. A whole move is one undo.

  // The piece indices that would travel if the building around (x, z, floor) were moved.
  function buildingAt(x, z, floor = 0) {
    const start = pieceAt(x, z, floor);
    if (start < 0) return null;
    const first = S.pieces[start];
    // a landing is owned by the stair below it: picking the landing up would carry the stair
    if (PIECES[first.t].edge || PIECES[first.t].deco || (first.y || 0) !== floor) return null;
    const doors = new Map();
    const doorsOn = (f) => {
      if (!doors.has(f)) doors.set(f, layout(f).edges.filter((e) => e.a >= 0 && e.b >= 0 &&
        (e.kind === 'door' || e.kind === 'gate' || (e.kind === 'secret' && e.open))));
      return doors.get(f);
    };
    const rooms = new Set([start]);
    const queue = [start];
    while (queue.length) {
      const j = queue.pop(), p = S.pieces[j], f = p.y || 0;
      for (const e of doorsOn(f)) {
        const other = e.a === j ? e.b : e.b === j ? e.a : -1;
        if (other >= 0 && !rooms.has(other)) { rooms.add(other); queue.push(other); }
      }
      // a room brings the room it stands on and any room standing on it
      for (const c of footprint(p.t, p.x, p.z, pieceTurn(p))) for (const g of [f - 1, f + 1]) {
        if (g < 0 || g >= FLOORS) continue;
        const n = pieceAt(c.x, c.z, g);
        if (n >= 0 && n !== j && !rooms.has(n)) { rooms.add(n); queue.push(n); }
      }
    }
    const cells = new Set();
    for (const j of rooms) {
      const p = S.pieces[j], f = p.y || 0;
      for (const c of footprint(p.t, p.x, p.z, pieceTurn(p))) cells.add(f + ':' + c.x + ',' + c.z);
    }
    const within = (ux, uz, f) => cells.has(f + ':' + ux + ',' + uz);
    const tools = [];
    S.pieces.forEach((p, i) => {
      if (!PIECES[p.t].edge) return;
      const f = p.y || 0, e = edgeInfo(p);
      const aIn = within(e.a[0], e.a[1], f), bIn = within(e.b[0], e.b[1], f);
      const aRoom = inPlate(e.a[0], e.a[1]) && pieceAt(e.a[0], e.a[1], f) >= 0;
      const bRoom = inPlate(e.b[0], e.b[1]) && pieceAt(e.b[0], e.b[1], f) >= 0;
      if (aIn && (bIn || !bRoom)) tools.push(i);
      else if (bIn && !aRoom) tools.push(i);
    });
    return { rooms: [...rooms], tools };
  }

  // The building under a cell, preferring the storey being built and then looking below and
  // above it: Move works whichever storey is selected.
  function buildingNear(x, z, floor = 0) {
    const order = [floor];
    for (let f = floor - 1; f >= 0; f--) order.push(f);
    for (let f = floor + 1; f < FLOORS; f++) order.push(f);
    for (const f of order) {
      const sel = buildingAt(x, z, f);
      if (sel) return sel;
    }
    return null;
  }

  // A cell (or a wall corner turned the same way) turned about the anchor cell, and dropped
  // at `to`. Cells turn about the centre of the cell they sit on; a wall corner is half a
  // cell off that centre.
  function shifted(x, z, anchor, to, turns) {
    let dx = x - anchor.x, dz = z - anchor.z;
    for (let i = 0; i < (turns & 3); i++) [dx, dz] = [-dz, dx];
    return [to.x + dx, to.z + dz];
  }
  function shiftedCorner(x, z, anchor, to, turns) {
    let u = x - anchor.x - 0.5, v = z - anchor.z - 0.5;
    for (let i = 0; i < (turns & 3); i++) [u, v] = [-v, u];
    return [to.x + 0.5 + u, to.z + 0.5 + v];
  }
  function shiftedLine(axis, gx, gz, anchor, to, turns) {
    const ends = axis === 'v' ? [[gx, gz], [gx, gz + 1]] : [[gx, gz], [gx + 1, gz]];
    const [a, b] = ends.map(([x, z]) => shiftedCorner(x, z, anchor, to, turns));
    return a[0] === b[0]
      ? { axis: 'v', gx: a[0], gz: Math.min(a[1], b[1]) }
      : { axis: 'h', gx: Math.min(a[0], b[0]), gz: a[1] };
  }

  // What the building would become, or why it cannot be turned that way at all.
  function shiftPlan(sel, anchor, to, turns) {
    const plan = [];
    for (const i of sel.rooms) {
      const p = S.pieces[i];
      const [x, z] = shifted(p.x, p.z, anchor, to, turns);
      plan.push({ ...p, x, z, r: ((p.r & 3) + turns) & 3 });
    }
    for (const i of sel.tools) {
      const p = S.pieces[i];
      const e = edgeInfo(p);
      const line = shiftedLine(e.axis, e.gx, e.gz, anchor, to, turns);
      let r;
      if (PIECES[p.t].secret) {
        // The switch must land in the same room, on the turned meeting wall: pick the turn
        // that puts it there, since the switch's bits do not rotate like the wall does.
        const si = secretInfo(p, CELL);
        const cell = shifted(si.cellAt[0], si.cellAt[1], anchor, to, turns);
        const wall = shiftedLine(si.wall.axis, si.wall.gx, si.wall.gz, anchor, to, turns);
        r = -1;
        for (let k = 0; k < 8; k++) {
          const s = secretInfo({ t: p.t, x: line.gx, z: line.gz, r: k }, CELL);
          if (s && s.cellAt[0] === cell[0] && s.cellAt[1] === cell[1] &&
            s.wall.axis === wall.axis && s.wall.gx === wall.gx && s.wall.gz === wall.gz) { r = k; break; }
        }
        if (r < 0) return { ok: false, why: 'the secret switch has nowhere to go that way' };
      } else r = line.axis === 'h' ? 1 : 0;
      plan.push({ ...p, x: line.gx, z: line.gz, r });
    }
    return { ok: true, plan };
  }

  // Put the building down at `to`, turned `turns` quarter turns about the cell it was picked
  // up by. `dry` checks without changing anything, for the ghost's colour.
  function shift(sel, { anchor, to, turns = 0 } = {}, dry = false) {
    if (!sel || (!sel.rooms.length && !sel.tools.length)) return { ok: false, why: 'nothing to move' };
    const made = shiftPlan(sel, anchor, to, turns);
    if (!made.ok) return made;
    const order = [...sel.rooms, ...sel.tools];     // plan[k] belongs to S.pieces[order[k]]
    const moved = new Set(order);
    const cells = new Set();                        // the cells the rooms leave, for their people
    for (const i of sel.rooms) {
      const p = S.pieces[i], f = p.y || 0;
      for (const c of footprint(p.t, p.x, p.z, pieceTurn(p))) cells.add(f + ':' + c.x + ',' + c.z);
    }
    const keep = S.pieces;
    const beforeVersion = S.version;
    const restore = () => { S.pieces = keep; S.version = beforeVersion; cache = clearCache(); };

    // Check the drop the way building by hand would take it: lift the building, then put a
    // copy of the plan down storey by storey, rooms before the tools that hang on the walls.
    S.pieces = keep.filter((_, i) => !moved.has(i));
    changed();
    const rooms = made.plan.filter((p) => !PIECES[p.t].edge).sort((a, b) => (a.y || 0) - (b.y || 0));
    const tools = made.plan.filter((p) => PIECES[p.t].edge);
    for (const p of rooms.concat(tools)) {
      const f = fits(p.t, p.x, p.z, p.r, p.y || 0);
      if (!f.ok) { restore(); return { ok: false, why: f.why }; }
      if (PIECES[p.t].edge) p.both = f.joins === 2;
      S.pieces.push({ ...p });
      changed();
    }
    if (dry) { restore(); return { ok: true, why: '' }; }

    // It fits: move the pieces themselves, so what the page hangs on them (books, plates,
    // shop goods) stays with them. One history entry, and one Undo puts the lot back.
    S.pieces = keep;
    const from = [];
    order.forEach((i, k) => {
      const p = S.pieces[i], q = made.plan[k];
      from.push({ piece: p, x: p.x, z: p.z, r: p.r, both: p.both });
      p.x = q.x; p.z = q.z; p.r = q.r;
      if (PIECES[p.t].edge) p.both = q.both;
    });
    const npcs = [];
    for (const n of S.npcs) {
      const f = n.y || 0;
      if (!cells.has(f + ':' + n.x + ',' + n.z)) continue;
      npcs.push({ npc: n, x: n.x, z: n.z, r: n.r });
      const [x, z] = shifted(n.x, n.z, anchor, to, turns);
      n.x = x; n.z = z; n.r = ((n.r & 3) + turns) & 3;
    }
    changed();
    history.push({ do: 'shift', from, npcs });
    on('shift', { npcs: npcs.map((q) => q.npc) });
    return { ok: true, why: '' };
  }

  // ---------- people ----------
  function npcAt(x, z, floor = 0) {
    return S.npcs.findIndex((n) => n.x === x && n.z === z && (n.y || 0) === floor);
  }

  // A person shares a room's cell on their own storey; they cannot stand on bare plate or
  // on a stair landing (the landing is a place to cross, not a room to live in).
  function fitsNpc(t, x, z, floor = 0) {
    if (!NPCS[t] || !validFloor(floor)) return { ok: false, why: 'unknown person' };
    const i = pieceAt(x, z, floor);
    if (!inPlate(x, z) || i < 0 || (S.pieces[i].y || 0) !== floor || !!PIECES[S.pieces[i].t].stairs ||
        !!PIECES[S.pieces[i].t].deco)
      return { ok: false, why: 'people need a room' };
    if (npcAt(x, z, floor) >= 0) return { ok: false, why: 'someone is already there' };
    return { ok: true, why: '' };
  }

  // Royals are one kind of person in the strip, but each one looks different. The chosen
  // look lives on the person, so a save or a link keeps the same king/queen/duke/baron.
  // Old links carry no variant: those royals pick one when they arrive.
  function royalVariant(v) {
    return ROYALS[v] ? v : ROYAL_VARIANTS[Math.floor(Math.random() * ROYAL_VARIANTS.length)];
  }

  function placeNpc(t, x, z, r = 0, floor = 0) {
    if (!isOpen('npc', t)) { on('blocked', { why: `the town needs ${unlockFor('npc', t).at} cheer for them` }); return -1; }
    const f = fitsNpc(t, x, z, floor);
    if (!f.ok) { on('blocked', { why: f.why }); return -1; }
    const npc = { t, x, z, y: floor, r: r & 3 };
    if (t === 'royal') npc.v = royalVariant();
    const i = S.npcs.push(npc) - 1;
    changed();
    history.push({ do: 'placeNpc', npc });
    on('npc', { i, t, v: npc.v });
    return i;
  }

  function removeNpc(x, z, floor = 0) {
    const i = npcAt(x, z, floor);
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
    else if (h.do === 'shift') {
      for (const q of h.from) { q.piece.x = q.x; q.piece.z = q.z; q.piece.r = q.r; q.piece.both = q.both; }
      for (const q of h.npcs) { q.npc.x = q.x; q.npc.z = q.z; q.npc.r = q.r; }
      changed();
    }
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
  function layout(floor = 0) {
    if (!validFloor(floor)) floor = 0;
    if (cache[floor]) return cache[floor];
    const owner = ownerGrid(floor);
    const own = (x, z) => (inPlate(x, z) ? owner[z * GRID + x] : -1);
    const cellInfo = new Map(), landings = new Set();
    S.pieces.forEach((p, i) => {
      if ((p.y || 0) !== floor) return;
      if (PIECES[p.t].deco) return;              // decoration makes no walls
      for (const c of footprint(p.t, p.x, p.z, pieceTurn(p))) {
        const gate = PIECES[p.t].gate != null ? (PIECES[p.t].gate + p.r) & 3 : -1;
        cellInfo.set(c.z * GRID + c.x, { doors: c.doors, gate, i, hidden: !!c.hidden });
      }
    });
    if (floor > 0) S.pieces.forEach((p, i) => {
      if (!PIECES[p.t].stairs || (p.y || 0) !== floor - 1) return;
      for (const c of footprint(p.t, p.x, p.z, pieceTurn(p))) {
        const k = c.z * GRID + c.x;
        landings.add(k);
        // The landing is a walled upstairs room with no openings of its own. Like every
        // other room it only opens where the player puts an Arch, on the chosen wall.
        if (!cellInfo.has(k)) cellInfo.set(k, { doors: [], gate: -1, i, hidden: false, landing: true });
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
      // The landing is built like any other room: its edges are real walls with brick
      // and cutaway ids. Rails inside the stair cell only guard the open flight below.
      edges.push({ axis, gx, gz, kind, out, hidden, a: a ? a.i : -1, b: b ? b.i : -1,
        virtual: false });
    };
    for (let gz = 0; gz < GRID; gz++) for (let gx = 0; gx <= GRID; gx++) edge('v', gx, gz, gx - 1, gz, 1, gx, gz, 3);
    for (let gz = 0; gz <= GRID; gz++) for (let gx = 0; gx < GRID; gx++) edge('h', gx, gz, gx, gz - 1, 2, gx, gz, 0);

    // Arch and Hidden door edit a wall the room map already found. A hidden door stays a
    // solid wall (and keeps its collision box) until its switch has been pulled and the
    // slab has finished sinking; the view draws that slab separately.
    S.pieces.forEach((p, i) => {
      if (!PIECES[p.t].edge || (p.y || 0) !== floor) return;
      const info = edgeInfo(p);
      const e = edges.find((b) => b.axis === info.axis && b.gx === info.gx && b.gz === info.gz);
      if (!e) return;
      if (PIECES[p.t].secret) {
        e.kind = 'secret';
        e.hidden = i;
        e.secret = i;
        e.secretPiece = p;      // so a builder can find its local index on this floor
        e.open = !!p.found && (p.secretProgress || 0) >= 1;
      } else if (PIECES[p.t].window) {
        e.kind = 'window';
        // A shop window remembers which side the shop stands on, so the view can dress the
        // pane (its shelf and pelmet) towards the shop rather than into the wall.
        if (PIECES[p.t].shopWindow) {
          e.shopWindow = true;
          const isShop = (j) => j >= 0 && S.pieces[j].t === 'shop';
          e.shopSide = isShop(e.a) ? -1 : 1;
        }
      } else if (PIECES[p.t].torch) e.torch = i;   // a sconce does not change the wall
      else {
        e.kind = 'door';
        e.at = stairDoorAt(e);                  // stair walls: middle of the walkable strip
      }
    });

    // How each wall should read: castle stone, a house's plaster or a shop's paint. A wall
    // between two kinds takes the sturdier one, so a shop built against the castle keeps the
    // castle's stone and only its own walls are painted or plastered. A stair has no material
    // of its own: it borrows the look of the rooms it stands among, on its own floor, so the
    // flight and the landing above it match the building they climb in.
    const LOOK_RANK = { plaster: 0, paint: 1, timber: 1.5, brick: 2 };
    const roomOn = (nx, nz, f) => S.pieces.find((q) => {
      const spec = PIECES[q.t];
      return (q.y || 0) === f && !spec.edge && !spec.deco && !spec.stairs &&
        footprint(q.t, q.x, q.z, pieceTurn(q)).some((c) => c.x === nx && c.z === nz);
    });
    const stairLook = new Map();
    const stairKind = (i) => {
      if (stairLook.has(i)) return stairLook.get(i);
      const p = S.pieces[i], f = p.y || 0;
      let best = null;
      for (const c of footprint(p.t, p.x, p.z, pieceTurn(p))) for (const [dx, dz] of DIRS) {
        const r = roomOn(c.x + dx, c.z + dz, f);
        if (!r) continue;
        const l = PIECES[r.t].wall || 'brick';
        if (!best || LOOK_RANK[l] > LOOK_RANK[best]) best = l;
      }
      stairLook.set(i, best);
      return best;
    };
    const kindOf = (i) => {
      if (i < 0) return null;
      const spec = PIECES[S.pieces[i].t];
      if (spec.edge || spec.deco) return null;
      if (spec.stairs) return stairKind(i);
      return spec.wall && LOOK_RANK[spec.wall] !== undefined ? spec.wall : 'brick';
    };
    for (const e of edges) {
      let look = null;
      for (const i of [e.a, e.b]) {
        const l = kindOf(i);
        if (l && (!look || LOOK_RANK[l] > LOOK_RANK[look])) look = l;
      }
      e.look = look || 'brick';
    }

    // the solid parts as boxes [x0, z0, x1, z1], bucketed by the cells they touch
    const boxes = [], posts = new Set();
    const along = (e, from, to) => {
      const t = WALL / 2;
      if (e.axis === 'v') { const x = e.gx * CELL; return [x - t, e.gz * CELL + from, x + t, e.gz * CELL + to]; }
      const z = e.gz * CELL; return [e.gx * CELL + from, z - t, e.gx * CELL + to, z + t];
    };
    for (const e of edges) {
      if (!(e.kind === 'secret' && e.open)) {
        if (e.kind === 'door' || e.virtual) {
          const mid = e.at == null ? CELL / 2 : e.at;
          boxes.push(along(e, 0, mid - DOOR / 2), along(e, mid + DOOR / 2, CELL));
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
    // A tree is something to walk round; a path, a shrub and a flowerbed are not.
    S.pieces.forEach((p) => {
      if ((p.y || 0) !== floor || !PIECES[p.t].blocks) return;
      for (const c of footprint(p.t, p.x, p.z, pieceTurn(p)))
        boxes.push([c.x * CELL + 0.55, c.z * CELL + 0.55, (c.x + 1) * CELL - 0.55, (c.z + 1) * CELL - 0.55]);
    });
    const buckets = Array.from({ length: GRID * GRID }, () => []);
    for (const b of boxes) {
      const cx0 = Math.max(0, Math.floor(b[0] / CELL - 0.001)), cx1 = Math.min(GRID - 1, Math.floor(b[2] / CELL));
      const cz0 = Math.max(0, Math.floor(b[1] / CELL - 0.001)), cz1 = Math.min(GRID - 1, Math.floor(b[3] / CELL));
      for (let z = cz0; z <= cz1; z++) for (let x = cx0; x <= cx1; x++) buckets[z * GRID + x].push(b);
    }
    cache[floor] = { owner, edges, boxes, buckets, posts: postList, landings, version: S.version };
    return cache[floor];
  }

  // Which edge lies between two side-by-side cells, and what is it?
  function between(x0, z0, x1, z1, floor = 0) {
    const L = layout(floor);
    const axis = x0 !== x1 ? 'v' : 'h', gx = Math.max(x0, x1), gz = Math.max(z0, z1);
    const e = L.edges.find((e) => e.axis === axis && (axis === 'v' ? e.gx === gx && e.gz === z0 : e.gx === x0 && e.gz === gz));
    if (e && e.kind === 'secret') return e.open ? 'door' : 'secret';
    if (L.owner[z0 * GRID + x0] >= 0 && L.owner[z0 * GRID + x0] === L.owner[z1 * GRID + x1]) return 'open';
    return e ? e.kind : 'none';
  }

  // The point to aim at when stepping between two cells: the middle of the opening, which
  // on a stair wall is the middle of the tread lane or landing deck rather than the wall.
  function crossingAt(x0, z0, x1, z1, floor = 0) {
    const axis = x0 !== x1 ? 'v' : 'h', gx = Math.max(x0, x1), gz = Math.max(z0, z1);
    const e = layout(floor).edges.find((e) => e.axis === axis &&
      (axis === 'v' ? e.gx === gx && e.gz === z0 : e.gx === x0 && e.gz === gz));
    const m = e && e.at != null ? e.at : CELL / 2;
    return axis === 'v' ? [gx * CELL, gz * CELL + m] : [gx * CELL + m, gz * CELL];
  }

  // The room the figure starts in: the first thing the player put down. Old links may
  // still carry a gatehouse; it is just another room here.
  function startPiece() {
    return S.pieces.find((p) => !PIECES[p.t].deco && footprint(p.t, p.x, p.z, pieceTurn(p)).length > 0);
  }

  // Every cell you can walk to from the starting room. Returns a Map of cell index ->
  // previous cell index (the start maps to -1), so a path can be read back from any of them.
  function reachable() {
    const L = layout();
    const first = startPiece();
    if (!first) return new Map();
    const c = footprint(first.t, first.x, first.z, pieceTurn(first))[0];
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
  function onPiece(x = P.x, z = P.z, floor = 0) { const [cx, cz] = cellOf(x, z); return pieceAt(cx, cz, floor) >= 0; }

  // A stair climbs one side of its cell, turns the corner, then climbs along the next side.
  // `a` runs up the first leg, `b` along the second; a figure is lifted only while it is in
  // one of those two narrow lanes, so walking past the stair stays on the ground. The view
  // uses the result to raise the figure and camera smoothly.
  function stairDirs(p) {
    const u = turn(0, -1, pieceTurn(p));
    return { u, w: [-u[1], u[0]] };
  }
  function stairPoint(p, a = 0, b = 0) {
    const c = footprint(p.t, p.x, p.z, pieceTurn(p))[0], { u, w } = stairDirs(p);
    return { x: (c.x + 0.5) * CELL + u[0] * a + w[0] * b,
      z: (c.z + 0.5) * CELL + u[1] * a + w[1] * b };
  }
  function stairFrame(x = P.x, z = P.z, floor = 0) {
    const i = stairsAt(x, z, floor);
    if (i < 0) return null;
    const p = S.pieces[i], c = footprint(p.t, p.x, p.z, pieceTurn(p))[0], { u, w } = stairDirs(p);
    const dx = x - (c.x + 0.5) * CELL, dz = z - (c.z + 0.5) * CELL;
    return { a: dx * u[0] + dz * u[1], b: dx * w[0] + dz * w[1] };
  }
  function stairRise(x = P.x, z = P.z, floor = 0) {
    const f = stairFrame(x, z, floor);
    if (!f) return 0;
    const clamp = (v) => Math.max(0, Math.min(1, v));
    const lane = STAIR_WIDTH / 2 + RADIUS * 0.4, low = STAIR_FOOT - STAIR_RUN / 2;
    let k = null;
    if (Math.abs(f.b - STAIR_FOOT) <= lane && f.a >= low)
      k = 0.5 * clamp((f.a - low) / (STAIR_TURN - low));
    if (Math.abs(f.a - STAIR_TURN) <= lane && f.b >= low) {
      // The square corner tread is the first step of the second flight: at the turn the
      // figure is already 5/8 up, then three more treads carry it to the landing.
      const leg = 0.625 + 0.375 * clamp((f.b - STAIR_FOOT) / (STAIR_RUN * (STAIR_STEPS / 2 - 1)));
      if (k === null || leg > k) k = leg;
    }
    return k === null ? 0 : k * STOREY;
  }

  // The stair under a point, if any. Its landing also counts as an upstairs cell, so rooms
  // built above a neighbouring room can open straight onto it.
  function stairsAt(x = P.x, z = P.z, floor = 0) {
    const [cx, cz] = cellOf(x, z);
    const i = pieceAt(cx, cz, floor);
    return i >= 0 && (S.pieces[i].y || 0) === floor && !!PIECES[S.pieces[i].t].stairs ? i : -1;
  }
  // A stair lends its cell to the floor above as a landing. From that cell the figure can
  // walk back onto the flight and descend, even though the stair itself lives below.
  function landingStair(x = P.x, z = P.z, floor = P.level) {
    if (!validFloor(floor) || floor <= 0) return -1;
    const [cx, cz] = cellOf(x, z);
    if (!inPlate(cx, cz)) return -1;
    const L = layout(floor), i = L.owner[cz * GRID + cx];
    // A flight built on the landing takes it over: that cell is now a stair on this
    // storey, not a place to step back onto the flight below.
    return L.landings.has(cz * GRID + cx) && i >= 0 && (S.pieces[i].y || 0) === floor - 1 &&
      !!PIECES[S.pieces[i].t].stairs ? i : -1;
  }
  function goUp() {
    if (P.level >= FLOORS - 1 || stairsAt(P.x, P.z, P.level) < 0) {
      on('blocked', { why: P.level >= FLOORS - 1 ? 'you are at the top' : 'stand on the stairs first' });
      return false;
    }
    P.level++;
    on('stairs', { up: true });
    return true;
  }
  function goDown() {
    const below = P.level - 1;
    if (below < 0 || !onPiece(P.x, P.z, below)) {
      on('blocked', { why: below < 0 ? 'you are already downstairs' : 'there is no floor below here' });
      return false;
    }
    P.level = below;
    on('stairs', { up: false });
    return true;
  }

  // Stand in the first room the player built. On an empty plate there is nowhere to
  // stand yet, so put the figure near the middle and let the walk test wait for a room.
  function enter() {
    const first = startPiece();
    if (first) {
      const c = footprint(first.t, first.x, first.z, pieceTurn(first))[0];
      if (PIECES[first.t].stairs) {          // start at the foot of the first leg
        const r = pieceTurn(first), u = turn(0, -1, r), t = [u[1], -u[0]], w = [-t[0], -t[1]];
        P.x = (c.x + 0.5) * CELL + u[0] * STAIR_FOOT + w[0] * STAIR_FOOT;
        P.z = (c.z + 0.5) * CELL + u[1] * STAIR_FOOT + w[1] * STAIR_FOOT;
      } else {
        P.x = (c.x + 0.5) * CELL; P.z = (c.z + 0.5) * CELL;
      }
    } else {
      P.x = (SPAWN_AT.x + 0.5) * CELL; P.z = (SPAWN_AT.z + 0.5) * CELL;
    }
    P.yaw = 0;
    P.level = 0;
    on('enter', {});
    return !!first;
  }

  function collide(floor = 0) {
    const L = layout(floor), r2 = RADIUS * RADIUS;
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
    if (P.level > 0) {
      // Every floor walks its own walls and doorways. The floor grid stops anyone
      // stepping from a landing into empty air. A stair on this floor can only hand the
      // figure up after it has actually stepped onto the flight below the top tread.
      const stairsHere = P.level + 1 < FLOORS && stairsAt(P.x, P.z, P.level) >= 0;
      const riseBefore = stairsHere ? stairRise(P.x, P.z, P.level) : STOREY;
      for (let i = 0; i < n; i++) {
        const px = P.x, pz = P.z;
        P.x += ux * dist / n; P.z += uz * dist / n;
        collide(P.level);
        if (!onPiece(P.x, P.z, P.level)) { P.x = px; P.z = pz; }
      }
      // Walking back onto the flight below the landing hands the figure down a floor.
      if (landingStair(P.x, P.z, P.level) >= 0) {
        const rise = stairRise(P.x, P.z, P.level - 1);
        if (rise > STOREY / 2 && rise < STOREY - 0.001) {
          P.level--;
          on('stairs', { up: false });
        }
      }
      // A stair built on this floor climbs to the next one in exactly the same way.
      if (stairsHere && riseBefore < STOREY - 0.001 &&
          stairRise(P.x, P.z, P.level) >= STOREY - 0.001) {
        P.level++;
        on('stairs', { up: true });
      }
      const moved = Math.hypot(P.x - x0, P.z - z0);
      P.walked += moved;
      return moved;
    }
    for (let i = 0; i < n; i++) {
      const px = P.x, pz = P.z;
      P.x += ux * dist / n; P.z += uz * dist / n;
      collide();
      if (!onPiece()) { P.x = px; P.z = pz; }     // never step off the castle (a safety net: walls should stop it first)
    }
    // Reaching the last tread hands over to the landing, so the figure never drops back
    // to the plate when it steps off the top of the second flight.
    if (FLOORS > 1 && stairsAt() >= 0 && stairRise() >= STOREY - 0.001) {
      P.level = 1;
      on('stairs', { up: true });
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
      if (!PIECES[p.t].secret || p.found || (p.y || 0) !== P.level) continue;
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
    let town = null;
    if (pieces && !Array.isArray(pieces)) { found = pieces.found; npcs = pieces.npcs || []; town = pieces; pieces = pieces.pieces; }
    const list = Array.isArray(pieces) ? pieces : [];
    // The town's cheer comes with a save; a link or a bare list keeps the cheer already
    // earned. Land is what the cheer has opened, and never less than the pieces need.
    if (town && Number.isFinite(town.cheer)) S.cheer = Math.max(0, Math.floor(town.cheer));
    const reach = list.reduce((m, p) => {
      if (!p || !PIECES[p.t] || !isInt(p.x) || !isInt(p.z) || !isInt(p.r)) return m;
      return footprint(p.t, p.x, p.z, p.r & 3).reduce((k, c) => Math.max(k, c.x + 1, c.z + 1), m);
    }, 0);
    S.land = Math.min(GRID, Math.max(landFor(), reach + MARGIN));
    S.pieces = [];
    S.npcs = [];
    history.length = 0;
    cache = clearCache();
    // Nothing is given to a new castle: every room, including an old gatehouse, comes
    // from the save or link. Rooms load first so the edge tools can refer to their walls;
    // the saved order is restored afterwards so found[] still names the same piece.
    const kept = [];
    const copy = (p) => ({ t: p.t, x: p.x, z: p.z, y: validFloor(p.y) ? p.y : 0, r: p.r, found: false, secretProgress: 0 });
    const validTurn = (p) => isInt(p.r) && p.r >= 0 && p.r <= 7;
    // Each layer needs the one below it in place before fits can check its support.
    for (const floor of Array.from({ length: FLOORS }, (_, i) => i)) for (const pass of [false, true]) list.forEach((p, old) => {
      if (!p || !PIECES[p.t] || !!PIECES[p.t].edge !== pass || (!validFloor(p.y) ? 0 : p.y) !== floor) return;
      // Saved castles keep whatever they were built as: the no-leaning rule is for new work,
      // so a page loaded from a save or an older link cannot lose rooms to it.
      const fit = validTurn(p) ? fits(p.t, p.x, p.z, p.r, floor, undefined, false) : null;
      if (!fit || !fit.ok) return;
      const piece = copy(p);
      if (PIECES[p.t].edge) piece.both = fit.joins === 2;
      S.pieces.push(piece); kept.push({ old, piece }); cache = clearCache();
    });
    S.pieces = kept.sort((a, b) => a.old - b.old).map((k) => k.piece);
    changed();
    if (Array.isArray(found)) for (const i of found) {
      const p = S.pieces[i];
      if (p && PIECES[p.t].secret) { p.found = true; p.secretProgress = 1; }
    }
    if (Array.isArray(npcs)) for (const n of npcs) {
      if (!n || !isInt(n.x) || !isInt(n.z) || !isInt(n.r) || n.r < 0 || n.r > 3) continue;
      const floor = validFloor(n.y) ? n.y : 0;
      if (!fitsNpc(n.t, n.x, n.z, floor).ok) continue;
      const person = { t: n.t, x: n.x, z: n.z, y: floor, r: n.r };
      if (n.t === 'royal') person.v = royalVariant(n.v);
      if (isInt(n.hat) && n.hat >= 0 && n.hat < HATS.length) person.hat = n.hat;
      S.npcs.push(person);
    }
    changed();
  }

  function save() {
    return {
      pieces: S.pieces.map(({ t, x, z, y, r }) => ({ t, x, z, y, r })),
      npcs: S.npcs.map((n) => {
        const out = n.t === 'royal'
          ? { t: n.t, x: n.x, z: n.z, y: n.y, r: n.r, v: n.v }
          : { t: n.t, x: n.x, z: n.z, y: n.y, r: n.r };
        if (n.hat != null) out.hat = n.hat;
        return out;
      }),
      cheer: S.cheer,
      found: S.found,
      player: { x: +P.x.toFixed(3), z: +P.z.toFixed(3), yaw: +P.yaw.toFixed(3), level: P.level },
    };
  }

  load(saved || {});
  enter();
  const sp = saved && saved.player;
  const level = sp && validFloor(sp.level) ? sp.level : 0;
  if (sp && Number.isFinite(sp.x) && Number.isFinite(sp.z) && onPiece(sp.x, sp.z, level)) {
    P.x = sp.x; P.z = sp.z; P.yaw = Number.isFinite(sp.yaw) ? sp.yaw : 0;
    P.level = level;
    if (!P.level) collide();
  }

  return {
    S, get player() { return P; }, get pieces() { return S.pieces; }, get npcs() { return S.npcs; },
    get found() { return S.found; },
    get cheer() { return S.cheer; }, get land() { return S.land; },
    addCheer, isOpen, nextUnlock, wearHat, inPlate,
    fits: (t, x, z, r, floor = 0) => fits(t, x, z, r & 7, floor), place, removeAt, removeEdge, pieceAt, undo,
    buildingAt, buildingNear, shift,
    fitsNpc, placeNpc, removeNpc, npcAt,
    edgeAt: (axis, gx, gz, floor = 0) => edgePieceAt(axis, gx, gz, floor),
    canUndo: () => history.length > 0,
    layout, between, crossingAt, reachable, onPiece, cellOf, stairsAt, landingStair, stairFrame, stairRise,
    stairPoint, stairDirs, pieceTurn,
    enter, walk, step, interact, goUp, goDown, load, save,
    link: () => encode(S.pieces, S.npcs),
    text: () => JSON.stringify({ pieces: S.pieces.length, npcs: S.npcs.length, version: S.version, player: save().player, reach: reachable().size }),
  };
}

// Five base-36 characters a piece: type, x, z, storey, turn. People follow after a dot,
// four characters each: type, x, z, turn. A royal's turn character also carries the look:
// 0-3 are old links with no variant, 4+ say which crown (and keep the turn in the low bits).
// A third dot-separated part gives each person's storey, but only when somebody is upstairs;
// old links have no dot (or no third part) and still decode.
// Once the land grew past 36 cells a coordinate no longer fits one character: such a link
// starts with an underscore and gives every x and z two characters (pieces 7, people 6).
const c36 = (n, w) => n.toString(36).padStart(w, '0');
export function encode(pieces, npcs = []) {
  const wide = [...pieces, ...npcs].some((p) => p.x > 35 || p.z > 35), w = wide ? 2 : 1;
  const rooms = pieces.map((p) => c36(TYPES.indexOf(p.t), 1) + c36(p.x, w) + c36(p.z, w) + c36(p.y || 0, 1) + c36(p.r, 1)).join('');
  const head = wide ? '_' : '';
  if (!npcs.length) return head + rooms;
  const people = npcs.map((n) => {
    const turn = (n.r & 3) + (n.t === 'royal' ? 4 * (ROYAL_VARIANTS.indexOf(n.v) + 1) : 0);
    return c36(NPC_LINK_TYPES.indexOf(n.t), 1) + c36(n.x, w) + c36(n.z, w) + c36(turn, 1);
  }).join('');
  const floors = npcs.some((n) => n.y) ? '.' + npcs.map((n) => (n.y || 0).toString(36)).join('') : '';
  return head + rooms + '.' + people + floors;
}
// Splits one record into numbers: one character each, but two for x and z in a wide link.
const fields = (rec, wide) => (wide
  ? [rec[0], rec.slice(1, 3), rec.slice(3, 5), ...rec.slice(5)]
  : [...rec]).map((c) => parseInt(c, 36));
export function decode(str) {
  if (typeof str !== 'string') return null;
  const wide = str[0] === '_', R = wide ? 7 : 5, P = wide ? 6 : 4;
  const [rooms, people] = (wide ? str.slice(1) : str).split('.');
  if (!/^[0-9a-z]*$/.test(rooms) || rooms.length % R ||
      (people !== undefined && (!/^[0-9a-z]*$/.test(people) || people.length % P))) return null;
  const out = [];
  for (let i = 0; i < rooms.length; i += R) {
    const [t, x, z, y, r] = fields(rooms.slice(i, i + R), wide);
    if (!TYPES[t]) return null;
    out.push({ t: TYPES[t], x, z, y, r });
  }
  return out;
}
export function decodeNpcs(str) {
  const wide = typeof str === 'string' && str[0] === '_', P = wide ? 6 : 4;
  const parts = typeof str === 'string' ? (wide ? str.slice(1) : str).split('.') : [];
  const people = parts[1], floors = parts[2];
  if (!people) return [];
  if (floors !== undefined && (!/^[0-9a-z]*$/.test(floors) || floors.length * P !== people.length)) return null;
  const out = [];
  for (let i = 0; i < people.length; i += P) {
    const [t, x, z, code] = fields(people.slice(i, i + P), wide);
    if (!NPC_LINK_TYPES[t]) return null;
    const y = floors ? parseInt(floors[i / P], 36) : 0;
    if (!validFloor(y)) return null;
    const person = { t: NPC_LINK_TYPES[t], x, z, y, r: code & 3 };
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
