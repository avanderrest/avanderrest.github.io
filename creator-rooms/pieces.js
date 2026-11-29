/* Creator Rooms: the piece catalogue, as plain data.

   A room piece is a footprint of cells; a side between two cells of the same piece is
   always open (one room). Openings between pieces are not baked into the rooms: use the
   Arch tool. A Hidden door is also an edge, with a switch on a wall beside it.

   TYPES is the order used in a shared link: append to it, never reorder it. */

// ---------- constants ----------
export const SIDES = ['n', 'e', 's', 'w'];
export const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];      // [dx, dz] for each side

export const PIECES = {
  // Kept so old saves and links still load. New castles start empty; the gatehouse is
  // not handed out, and any one that is loaded can be removed like any other room.
  gate: { name: 'Gatehouse', cells: [{ x: 0, z: 0, doors: [0] }], gate: 2 },
  // One plain cell. The old corridor/corner/junction/crossing pieces were identical once
  // rooms stopped carrying their own doorways, so the strip offers just this one button;
  // the other three names stay in TYPES for old saves and links.
  corridor: { name: 'Room', cells: [{ x: 0, z: 0, doors: [] }] },
  corner: { name: 'Corner', cells: [{ x: 0, z: 0, doors: [] }] },
  junction: { name: 'Junction', cells: [{ x: 0, z: 0, doors: [] }] },  // a T-shaped room
  crossing: { name: 'Crossing', cells: [{ x: 0, z: 0, doors: [] }] },
  hall: {
    name: 'Hall',
    cells: [
      { x: 0, z: 0, doors: [] }, { x: 1, z: 0, doors: [] },
      { x: 1, z: 1, doors: [] }, { x: 0, z: 1, doors: [] },
    ],
  },
  // The furnished rooms: same plain cells as the hall underneath, but each one carries
  // its own furniture in models.js and its own places to sit in seats() below. No room
  // comes with a doorway; connect them with an Arch or a Hidden door.
  dormitory: {
    name: 'Dormitory',
    cells: [{ x: 0, z: 0, doors: [] }, { x: 1, z: 0, doors: [] }],
  },
  barracks: {
    name: 'Barracks',
    cells: [
      { x: 0, z: 0, doors: [] }, { x: 1, z: 0, doors: [] },
      { x: 1, z: 1, doors: [] }, { x: 0, z: 1, doors: [] },
    ],
  },
  throne_room: {
    name: 'Throne room',
    cells: [
      { x: 0, z: 0, doors: [] }, { x: 1, z: 0, doors: [] },
      { x: 1, z: 1, doors: [] }, { x: 0, z: 1, doors: [] },
    ],
  },
  kitchen: {
    name: 'Kitchen',
    cells: [{ x: 0, z: 0, doors: [] }, { x: 1, z: 0, doors: [] }],
  },
  // One cell with a stair and a small railed landing one storey above. `r` turns which
  // way the stair climbs; the Up and Down buttons move the player between the two.
  stairs: { name: 'Stairs', cells: [{ x: 0, z: 0, doors: [] }], stairs: true },
  library: {
    name: 'Library',
    cells: [{ x: 0, z: 0, doors: [] }, { x: 1, z: 0, doors: [] }],
  },
  armoury: {
    name: 'Armoury',
    cells: [{ x: 0, z: 0, doors: [] }, { x: 1, z: 0, doors: [] }],
  },
  // An edge, not a room: pick a wall in the build view and this marks it as a secret.
  // r's bits: 0/1 wall line, +2 the side holding the switch, +4 the far end of the wall.
  // The switch itself sits on the wall that meets that end of the door.
  hidden_door: {
    name: 'Hidden door', edge: true, cells: [],
    secret: { seconds: 1.5, effect: 'slide', radius: 0.45, lever: true },
  },
  // An ordinary opening between two rooms. r is 0 for a vertical edge, 1 for a horizontal one.
  arch: { name: 'Arch', edge: true, cells: [] },
  // Glass in a plain wall: light comes through, but nobody can walk through it.
  window: { name: 'Window', edge: true, window: true, cells: [] },
  // A wall sconce. It hangs on the chosen side of a plain wall and lights the walk at night.
  torch: { name: 'Torch', edge: true, torch: true, cells: [] },
};

// Append only: these indices are the first character of every shared-link piece.
export const TYPES = ['gate', 'corridor', 'corner', 'hall', 'junction', 'crossing', 'hidden_door', 'arch',
  'dormitory', 'barracks', 'throne_room', 'kitchen', 'stairs', 'library', 'armoury', 'window', 'torch'];
// Rooms first, then the wall tools; the strip grew past nine pieces, so the last
// rooms and tools are clicked rather than reached with a number key. The four identical
// one-cell rooms share the Room button now; their link types are unchanged below.
export const PALETTE = ['corridor', 'hall',
  'dormitory', 'barracks', 'throne_room', 'kitchen', 'stairs', 'library', 'armoury',
  'arch', 'hidden_door', 'window', 'torch'];

// Turn a cell offset a quarter turn clockwise (seen from above) r times: north becomes east.
export function turn(x, z, r) {
  for (let i = 0; i < (r & 3); i++) [x, z] = [-z, x];
  return [x, z];
}

// The cells a piece covers when its origin is at (x, z) turned r: [{ x, z, doors: [sides] }]
export function footprint(t, x, z, r) {
  const p = PIECES[t];
  return p.cells.map((c) => {
    const [dx, dz] = turn(c.x, c.z, r);
    return { x: x + dx, z: z + dz, doors: c.doors.map((d) => (d + r) & 3) };
  });
}

// The two cells sharing an edge piece, and whether that edge runs north-south ('v')
// or east-west ('h'). r = 0/1 picks the line, +2 the side, +4 the end at which the
// hidden door's switch meets the wall.
export function edgeInfo(p) {
  const axis = (p.r & 1) ? 'h' : 'v';
  const a = axis === 'v' ? [p.x - 1, p.z] : [p.x, p.z - 1];
  const b = [p.x, p.z];
  return { axis, gx: p.x, gz: p.z, a, b, flip: !!(p.r & 2), end: !!(p.r & 4) };
}

// Where a hidden door's switch stands, in world units, and which wall it is fixed to.
// The switch is on the perpendicular wall that meets one end of the door, inside the
// chosen cell, so it can be reached without standing in the doorway. `cell` keeps this
// file free of sim.js.
export function secretInfo(p, cell = 4) {
  const spec = PIECES[p.t] && PIECES[p.t].secret;
  if (!spec) return null;
  const e = edgeInfo(p);
  const back = 0.18 * cell;             // a little way off the switch wall, inside the cell
  let x, z, wall;
  if (e.axis === 'v') {
    const gx = e.flip ? e.gx : e.gx - 1;
    const gz = e.end ? e.gz + 1 : e.gz;
    wall = { axis: 'h', gx, gz };
    x = (gx + 0.5) * cell;
    z = gz * cell + (e.end ? -back : back);
  } else {
    const gx = e.end ? e.gx + 1 : e.gx;
    const gz = e.flip ? e.gz : e.gz - 1;
    wall = { axis: 'v', gx, gz };
    x = gx * cell + (e.end ? -back : back);
    z = (gz + 0.5) * cell;
  }
  const cx = e.axis === 'v' ? e.gx * cell : (e.gx + 0.5) * cell;
  const cz = e.axis === 'v' ? (e.gz + 0.5) * cell : e.gz * cell;
  return {
    x, z, radius: (spec.radius || 0.3) * cell,
    edge: { axis: e.axis, gx: e.gx, gz: e.gz },
    wall, cellAt: e.flip ? e.b : e.a,
    centre: { x: cx, z: cz }, dir: [cx - x, cz - z],
    seconds: spec.seconds || 1.5,
    effect: spec.effect || 'slide',
    lever: !!spec.lever,
  };
}

// People are not pieces: they stand in a room's cell without owning it. NPC_TYPES is the
// order used in a link, so append to it and never reorder it. A Royal is one entry in the
// strip; placing one picks a look from ROYALS below. The chef is a separate role.
export const ROYALS = {
  king: { name: 'King', tunic: '#732b70', hat: '#f4c430', mark: 'king' },
  queen: { name: 'Queen', tunic: '#a43277', hat: '#f4c430', mark: 'queen' },
  duke: { name: 'Duke', tunic: '#4b3f8f', hat: '#d9b84a', mark: 'duke' },
  baron: { name: 'Baron', tunic: '#6b3c52', hat: '#d9b84a', mark: 'baron' },
};
export const ROYAL_VARIANTS = Object.keys(ROYALS);
export const NPCS = {
  villager: { name: 'Villager', tunic: '#5f8b52', hat: '#c9a227', mark: 'hood' },
  guard: { name: 'Guard', tunic: '#365b8c', hat: '#b9c2cc', mark: 'shield' },
  royal: { name: 'Royal', tunic: '#8e3f96', hat: '#f4c430', mark: 'crown' },
  merchant: { name: 'Merchant', tunic: '#b5651d', hat: '#7c3f2b', mark: 'pack' },
  chef: { name: 'Chef', tunic: '#f2ecdf', hat: '#ffffff', mark: 'chef' },  // appended
};
export const NPC_TYPES = Object.keys(NPCS);

// Where a room's chairs are, in world units. The hall has two benches beside its table;
// other rooms get one small chair against a plain wall. This is plain data so the meshes and
// the townsfolk's behaviour agree on exactly where to sit. `L` (a sim layout) lets us skip
// walls that have since become Archways or secret doors.
export function seats(t, x, z, r, cell = 4, L = null) {
  const p = PIECES[t];
  if (!p || p.edge || p.stairs) return [];   // a stair is climbed, not sat on
  const cells = footprint(t, x, z, r);
  // A wall is plain only if no Arch or opened secret has cut through it since the room
  // was placed. Furniture that needs a wall uses the first one it can find.
  const plainSide = (c) => DIRS.map((d, i) => ({
    d, i,
    edge: i === 0 ? { axis: 'h', gx: c.x, gz: c.z }
      : i === 1 ? { axis: 'v', gx: c.x + 1, gz: c.z }
        : i === 2 ? { axis: 'h', gx: c.x, gz: c.z + 1 }
          : { axis: 'v', gx: c.x, gz: c.z },
  })).find(({ d, i, edge }) => {
    if (c.doors.includes(i)) return false;
    if (cells.some((o) => o.x === c.x + d[0] && o.z === c.z + d[1])) return false;
    const e = L && L.edges.find((b) => b.axis === edge.axis && b.gx === edge.gx && b.gz === edge.gz);
    return !e || e.kind === 'wall';
  });
  if (t === 'hall') {
    const cx = cells.reduce((s, c) => s + c.x + 0.5, 0) / 4 * cell;
    const cz = cells.reduce((s, c) => s + c.z + 0.5, 0) / 4 * cell;
    const long = r % 2 === 0;             // the table runs along x at r 0 and 2
    return [-1, 1].map((s) => ({
      x: long ? cx : cx + s * 1.05,
      z: long ? cz + s * 1.05 : cz,
      y: 0.5,                             // the top of the bench
      face: long ? [0, -s] : [-s, 0],     // look across the table
      bench: true,
      key: `hall:${x},${z},${r}:${s}`,
    }));
  }
  // Beds and the throne sit against a plain wall and look into the room. With no cut
  // walls about, that is the north side; if an Arch is put there, they move to another.
  const north = turn(0, -1, r);
  if (t === 'dormitory' || t === 'barracks') {
    return cells.map((c, i) => {
      const side = plainSide(c) || { d: north };
      return {
        x: (c.x + 0.5) * cell + side.d[0] * 1.15,
        z: (c.z + 0.5) * cell + side.d[1] * 1.15,
        y: 0.5,
        face: [-side.d[0], -side.d[1]],
        kind: 'bed',
        bench: false,
        key: `${t}:${x},${z},${r}:${i}`,
      };
    });
  }
  if (t === 'throne_room') {
    const c = cells[0], side = plainSide(c) || { d: north };
    return [{
      x: (c.x + 0.5) * cell + side.d[0] * 1.1,
      z: (c.z + 0.5) * cell + side.d[1] * 1.1,
      y: 0.62,
      face: [-side.d[0], -side.d[1]],
      kind: 'throne',
      bench: false,
      key: `${t}:${x},${z},${r}`,
    }];
  }
  if (t === 'library') {
    const c = cells[1] || cells[0], side = plainSide(c) || { d: north };
    return [{
      x: (c.x + 0.5) * cell - side.d[0] * 1.15,
      z: (c.z + 0.5) * cell - side.d[1] * 1.15,
      y: 0.5,
      face: side.d.slice(),              // look from the chair towards the desk and shelves
      bench: false,
      key: `${t}:${x},${z},${r}`,
    }];
  }
  if (t === 'armoury') {
    const c = cells[1] || cells[0], side = plainSide(c) || { d: north };
    return [{
      x: (c.x + 0.5) * cell - side.d[0] * 1.15,
      z: (c.z + 0.5) * cell - side.d[1] * 1.15,
      y: 0.5,
      face: side.d.slice(),              // the stool looks towards the racks and the anvil
      kind: 'stool',
      bench: false,
      key: `${t}:${x},${z},${r}`,
    }];
  }
  if (t === 'kitchen') {
    const side = plainSide(cells[0]) || { d: north };
    const c = cells[1] || cells[0];
    return [{
      x: (c.x + 0.5) * cell - side.d[0] * 1.2,
      z: (c.z + 0.5) * cell - side.d[1] * 1.2,
      y: 0.55,
      face: side.d.slice(),              // look across the table towards the stove
      kind: 'stool',
      bench: false,
      key: `${t}:${x},${z},${r}`,
    }];
  }
  const c = cells[0], side = plainSide(c);
  if (!side) return [];
  return [{
    x: (c.x + 0.5) * cell + side.d[0] * 1.05,
    z: (c.z + 0.5) * cell + side.d[1] * 1.05,
    y: 0.5,
    face: [-side.d[0], -side.d[1]],
    bench: false,
    key: `${t}:${x},${z},${r}`,
  }];
}

// Where each role works, in the same world units as seats(). `kind` is the role that uses
// the spot; the view reserves it while someone is busy. Royals sit on the throne, the chef
// uses the kitchen and the guard uses the barracks; the other gestures need no extra props.
export function workspots(t, x, z, r, cell = 4, L = null) {
  const p = PIECES[t];
  if (!p || p.edge || p.stairs) return [];   // nobody does a job in a stairwell
  const cells = footprint(t, x, z, r);
  const centre = (c) => [(c.x + 0.5) * cell, (c.z + 0.5) * cell];
  const [cx, cz] = centre(cells[0]);
  const side = turn(0, -1, r), along = [side[1], -side[0]], w = turn(-1, 0, r);
  const spot = (kind, ox, oz, face, extra = {}) => ({
    x: cx + ox, z: cz + oz, y: 0, face, kind, key: `${kind}:${x},${z},${r}`, ...extra,
  });
  const out = [];
  if (t === 'throne_room') {
    const throne = seats(t, x, z, r, cell, L)[0];
    if (throne) out.push({ ...throne, kind: 'royal', sit: true, key: `royal:${x},${z},${r}` });
  }
  if (t === 'kitchen') {
    const stool = seats(t, x, z, r, cell, L)[0];
    const n = stool ? stool.face : side, across = [n[1], -n[0]];
    out.push(spot('chef', n[0] * 0.6 + across[0] * 0.9, n[1] * 0.6 + across[1] * 0.9, n));
  }
  if (t === 'library') {
    const chair = seats(t, x, z, r, cell, L)[0];
    if (chair) out.push({ ...chair, kind: 'royal', sit: true, key: `royal:library:${x},${z},${r}` });
  }
  if (t === 'armoury') {
    const n = (seats(t, x, z, r, cell, L)[0] || {}).face || side;
    out.push(spot('guard', n[0] * 0.8 + w[0] * 0.4, n[1] * 0.8 + w[1] * 0.4, n,
      { key: `guard:armoury:${x},${z},${r}` }));
  }
  if (t === 'hall') {
    const all = footprint(t, x, z, r);
    const mx = all.reduce((s, c) => s + c.x + 0.5, 0) / all.length * cell;
    const mz = all.reduce((s, c) => s + c.z + 0.5, 0) / all.length * cell;
    const u = r % 2 === 0 ? [1, 0] : [0, 1];
    for (const s of [-1, 1]) out.push({
      kind: 'merchant', x: mx + u[0] * s * 1.85, z: mz + u[1] * s * 1.85, y: 0,
      face: [-u[0] * s, -u[1] * s], key: `merchant:${x},${z},${r}:${s}`,
    });
  }
  if (t === 'barracks') out.push(spot('guard', w[0] * 0.6, w[1] * 0.6, w));
  out.push(spot('villager', along[0] * 1.2, along[1] * 1.2, [-along[0], -along[1]],
    t === 'library' ? { key: `villager:library:${x},${z},${r}` } : {}));
  // The armoury already has a guard at the racks, so do not add a second watch spot here.
  if (t !== 'armoury' && t !== 'library') out.push(spot('guard', -along[0] * 1.2, -along[1] * 1.2, along));
  return out;
}
