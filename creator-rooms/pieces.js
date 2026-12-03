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
  // The home set: cosier rooms for a house beside the castle. Separate types from the
  // castle's kitchen and dormitory so the Home tab can have its own bedroom, kitchen and
  // dining room without changing what an older castle already means. `wall` says how the
  // room's walls read: cream plaster with timber skirting and a wall plate, not castle stone.
  home_bedroom: {
    name: 'Bedroom', wall: 'plaster',
    cells: [{ x: 0, z: 0, doors: [] }, { x: 1, z: 0, doors: [] }],
  },
  home_kitchen: {
    name: 'Kitchen', wall: 'plaster',
    cells: [{ x: 0, z: 0, doors: [] }, { x: 1, z: 0, doors: [] }],
  },
  home_dining: {
    name: 'Dining room', wall: 'plaster',
    cells: [{ x: 0, z: 0, doors: [] }, { x: 1, z: 0, doors: [] }],
  },
  // The store set: a shop with a counter, and the stock room the merchant carries crates
  // from. Their goods and crates are view state, like plates and library books.
  shop: {
    name: 'Shop', wall: 'paint',
    cells: [{ x: 0, z: 0, doors: [] }, { x: 1, z: 0, doors: [] }],
  },
  storage: {
    name: 'Storage', wall: 'paint',
    cells: [{ x: 0, z: 0, doors: [] }, { x: 1, z: 0, doors: [] }],
  },
  // An edge, not a room: pick a wall in the build view and this marks it as a secret.
  // r's bits: 0/1 wall line, +2 the side holding the switch, +4 the far end of the wall.
  // The switch itself sits on the wall that meets that end of the door.
  hidden_door: {
    name: 'Hidden door', edge: true, cells: [],
    secret: { seconds: 1.5, effect: 'slide', radius: 0.45, lever: true },
  },
  // The decorative set: things to dress the plate around a castle. They are not rooms — they
  // own their cell so nothing else can go there, but they make no walls and nobody lives in
  // them. A path and a flowerbed are walked over; a tree is walked round.
  path: { name: 'Path', deco: true, cells: [{ x: 0, z: 0, doors: [] }] },
  tree: { name: 'Tree', deco: true, blocks: true, cells: [{ x: 0, z: 0, doors: [] }] },
  shrub: { name: 'Shrub', deco: true, cells: [{ x: 0, z: 0, doors: [] }] },
  flowers: { name: 'Flowers', deco: true, cells: [{ x: 0, z: 0, doors: [] }] },
  // An ordinary opening between two rooms. r is 0 for a vertical edge, 1 for a horizontal one.
  arch: { name: 'Arch', edge: true, cells: [] },
  // Glass in a plain wall: light comes through, but nobody can walk through it.
  window: { name: 'Window', edge: true, window: true, cells: [] },
  // A shopfront: a wide, low pane in a wall that has a Shop on one side, with a stall riser,
  // mullions and a cloth pelmet. It is glazed like a window, so it never opens the wall.
  shop_window: { name: 'Shop window', edge: true, window: true, shopWindow: true, cells: [] },
  // A wall sconce. It hangs on the chosen side of a plain wall and lights the walk at night.
  torch: { name: 'Torch', edge: true, torch: true, cells: [] },
};

// Append only: these indices are the first character of every shared-link piece.
export const TYPES = ['gate', 'corridor', 'corner', 'hall', 'junction', 'crossing', 'hidden_door', 'arch',
  'dormitory', 'barracks', 'throne_room', 'kitchen', 'stairs', 'library', 'armoury', 'window', 'torch',
  'home_bedroom', 'home_kitchen', 'home_dining', 'shop', 'storage', 'shop_window',
  'path', 'tree', 'shrub', 'flowers'];
// Rooms first, then the wall tools; the strip grew past nine pieces, so the last
// rooms and tools are clicked rather than reached with a number key. The four identical
// one-cell rooms share the Room button now; their link types are unchanged below.
export const PALETTE = ['corridor', 'hall',
  'dormitory', 'barracks', 'throne_room', 'kitchen', 'stairs', 'library', 'armoury',
  'home_bedroom', 'home_kitchen', 'home_dining', 'shop', 'storage',
  'path', 'tree', 'shrub', 'flowers',
  'arch', 'hidden_door', 'window', 'shop_window', 'torch'];
// The build strip is grouped by what is being built. `pieces` is the order inside a tab;
// the wall tools are not listed in a tab: they sit in a shared section on every building tab.
export const BUILD_TABS = [
  { id: 'castle', name: 'Castle', pieces: ['corridor', 'hall', 'dormitory', 'barracks',
    'throne_room', 'kitchen', 'stairs', 'library', 'armoury'] },
  { id: 'home', name: 'Home', pieces: ['home_bedroom', 'home_kitchen', 'home_dining'] },
  { id: 'store', name: 'Store', pieces: ['shop', 'storage'] },
  { id: 'deco', name: 'Deco', pieces: ['path', 'tree', 'shrub', 'flowers'] },
  { id: 'people', name: 'People', pieces: [] },
];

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
// kinds you can add; a Royal is one entry in the strip, placing one picks a look from
// ROYALS below. NPC_LINK_TYPES is the order used in a link: append to it and never
// reorder it. 'villager' keeps its slot 0 in NPC_LINK_TYPES so old links still decode,
// but there is no villager to add anymore; one in an old save or link is dropped.
export const ROYALS = {
  king: { name: 'King', tunic: '#732b70', hat: '#f4c430', mark: 'king' },
  queen: { name: 'Queen', tunic: '#a43277', hat: '#f4c430', mark: 'queen' },
  duke: { name: 'Duke', tunic: '#4b3f8f', hat: '#d9b84a', mark: 'duke' },
  baron: { name: 'Baron', tunic: '#6b3c52', hat: '#d9b84a', mark: 'baron' },
};
export const ROYAL_VARIANTS = Object.keys(ROYALS);
export const NPCS = {
  guard: { name: 'Guard', tunic: '#365b8c', hat: '#b9c2cc', mark: 'shield' },
  royal: { name: 'Royal', tunic: '#8e3f96', hat: '#f4c430', mark: 'crown' },
  merchant: { name: 'Merchant', tunic: '#b5651d', hat: '#7c3f2b', mark: 'pack' },
  chef: { name: 'Chef', tunic: '#f2ecdf', hat: '#ffffff', mark: 'chef' },  // appended
  librarian: { name: 'Librarian', tunic: '#6b4f2a', hat: '#3b2a1a', mark: 'librarian' },
  blacksmith: { name: 'Blacksmith', tunic: '#4b4f57', hat: '#2f2b28', mark: 'smith' },
  maid: { name: 'Maid', tunic: '#3c4a5a', hat: '#f4f1ea', mark: 'maid' },  // appended
};
export const NPC_TYPES = Object.keys(NPCS);
export const NPC_LINK_TYPES = ['villager', ...NPC_TYPES];   // slot 0 kept for old links; not placeable

// Where a room's chairs are, in world units. The hall has two benches beside its table;
// other rooms get one small chair against a plain wall. This is plain data so the meshes and
// the townsfolk's behaviour agree on exactly where to sit. `L` (a sim layout) lets us skip
// walls that have since become Archways or secret doors.
export function seats(t, x, z, r, cell = 4, L = null) {
  const p = PIECES[t];
  if (!p || p.edge || p.stairs || p.deco) return [];   // a stair is climbed, not sat on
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
  if (t === 'home_kitchen') {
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
  if (t === 'home_bedroom') {
    const bedCell = cells[0], bedSide = plainSide(bedCell) || { d: north };
    const outSeats = [{
      x: (bedCell.x + 0.5) * cell + bedSide.d[0] * 1.15,
      z: (bedCell.z + 0.5) * cell + bedSide.d[1] * 1.15,
      y: 0.5,
      face: [-bedSide.d[0], -bedSide.d[1]],
      kind: 'bed',
      bench: false,
      key: `${t}:${x},${z},${r}:bed`,
    }];
    const chairCell = cells[1];
    if (chairCell) {
      const chairSide = plainSide(chairCell) || { d: north };
      outSeats.push({
        x: (chairCell.x + 0.5) * cell + chairSide.d[0] * 1.15,
        z: (chairCell.z + 0.5) * cell + chairSide.d[1] * 1.15,
        y: 0.5,
        face: [-chairSide.d[0], -chairSide.d[1]],
        kind: 'chair',
        bench: false,
        key: `${t}:${x},${z},${r}:chair`,
      });
    }
    return outSeats;
  }
  if (t === 'home_dining') {
    const cx = cells.reduce((s, c) => s + c.x + 0.5, 0) / cells.length * cell;
    const cz = cells.reduce((s, c) => s + c.z + 0.5, 0) / cells.length * cell;
    const along = r % 2 === 0 ? [1, 0] : [0, 1];
    const across = [along[1], -along[0]];
    const outSeats = [];
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      outSeats.push({
        x: cx + along[0] * a * 1.0 + across[0] * b * 1.25,
        z: cz + along[1] * a * 1.0 + across[1] * b * 1.25,
        y: 0.5,
        face: [-across[0] * b, -across[1] * b],
        kind: 'chair',
        bench: false,
        key: `${t}:${x},${z},${r}:${a}${b}`,
      });
    }
    return outSeats;
  }
  if (t === 'shop' || t === 'storage') return [];   // workplaces: the counter and crates need the floor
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
// uses the kitchen, the guard uses the barracks and the blacksmith the armoury's anvil;
// the other gestures need no extra props.
export function workspots(t, x, z, r, cell = 4, L = null) {
  const p = PIECES[t];
  if (!p || p.edge || p.stairs || p.deco) return [];   // nobody does a job in a stairwell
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
    if (throne) {
      out.push({ ...throne, kind: 'royal', sit: true, key: `royal:${x},${z},${r}` });
      // A subject comes before the throne and bows while a royal holds court there.
      out.push({
        x: throne.x + throne.face[0] * 1.1, z: throne.z + throne.face[1] * 1.1, y: 0,
        face: [-throne.face[0], -throne.face[1]], kind: 'bow',
        key: `bow:${x},${z},${r}`,
      });
    }
  }
  if (t === 'kitchen') {
    const stool = seats(t, x, z, r, cell, L)[0];
    const n = stool ? stool.face : side, across = [n[1], -n[0]];
    out.push(spot('chef', n[0] * 0.6 + across[0] * 0.9, n[1] * 0.6 + across[1] * 0.9, n));
  }
  if (t === 'home_kitchen') {
    const stool = seats(t, x, z, r, cell, L)[0];
    const n = stool ? stool.face : side, across = [n[1], -n[0]];
    out.push(spot('chef', n[0] * 0.6 + across[0] * 0.9, n[1] * 0.6 + across[1] * 0.9, n));
  }
  if (t === 'shop') {
    // The merchant stands behind the counter, looking out across it.
    const c = cells[1] || cells[0];
    const [cx, cz] = centre(c);
    const n = turn(0, -1, r), s = [-n[0], -n[1]];
    out.push({
      kind: 'merchant', at: 'shop', x: cx + s[0] * 0.5, z: cz + s[1] * 0.5, y: 0,
      face: s, key: `merchant:shop:${x},${z},${r}`,
    });
  }
  if (t === 'storage') {
    // A stock room is not a place to set out goods: the merchant comes here to pick a crate
    // up, so it gets its own kind of work spot rather than the shop's merchant spot.
    const c = cells[1] || cells[0];
    const [cx, cz] = centre(c);
    const n = turn(0, -1, r);
    out.push({
      kind: 'stock', at: 'stock', x: cx - n[0] * 0.2, z: cz - n[1] * 0.2, y: 0,
      face: n, key: `stock:${x},${z},${r}`,
    });
  }
  if (t === 'library') {
    const chair = seats(t, x, z, r, cell, L)[0];
    if (chair) out.push({ ...chair, kind: 'royal', sit: true, key: `royal:library:${x},${z},${r}` });
    // The shelves and the desk are two places: a book is taken from the shelf (and put back
    // there), and read at the desk. `at` keeps them apart for the player and the townsfolk.
    const n = chair ? chair.face : turn(0, -1, r);
    const [sx, sz] = centre(cells[0]);
    out.push(spot('librarian', n[0] * 1.15 + (sx - cx), n[1] * 1.15 + (sz - cz), n,
      { key: `librarian:shelves:${x},${z},${r}`, at: 'shelf' }));
    out.push(spot('reader', n[0] * 1.15 + (sx - cx), n[1] * 1.15 + (sz - cz), n,
      { key: `reader:shelf:${x},${z},${r}`, at: 'shelf' }));
    // The table is where a read book is put back for the librarian; it is not filled
    // automatically, a reader comes here and puts the book down.
    out.push(spot('reader', n[0] * 0.45 + (sx - cx), n[1] * 0.45 + (sz - cz), n,
      { key: `reader:table:${x},${z},${r}`, at: 'table' }));
    // The desk is where a book can be read; reading is allowed on any chair too.
    const [dx, dz] = centre(cells[1] || cells[0]);
    out.push({
      kind: 'reader', x: dx - n[0] * 0.2, z: dz - n[1] * 0.2, y: 0, at: 'desk',
      face: n.slice(), key: `reader:desk:${x},${z},${r}`,
    });
  }
  if (t === 'armoury') {
    const n = (seats(t, x, z, r, cell, L)[0] || {}).face || side;
    out.push(spot('guard', n[0] * 0.8 + w[0] * 0.4, n[1] * 0.8 + w[1] * 0.4, n,
      { key: `guard:armoury:${x},${z},${r}` }));
    // The anvil stands in the other cell, off to one side of its centre with the forge
    // block opposite it (models.js). The smith works it from the far side, looking along
    // that line, so the hammer comes down on the anvil rather than on the stool.
    const across = [n[1], -n[0]];
    const [ax, az] = centre(cells[1] || cells[0]);
    out.push({
      kind: 'blacksmith', x: ax - across[0] * 1.4, z: az - across[1] * 1.4, y: 0,
      face: across, key: `blacksmith:armoury:${x},${z},${r}`,
    });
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
  // The maid tidies rooms; in a library she also keeps the shelf side clear.
  out.push(spot('maid', along[0] * 1.2, along[1] * 1.2, [-along[0], -along[1]],
    t === 'library' ? { key: `maid:library:${x},${z},${r}` } : {}));
  // The armoury already has a guard at the racks, so do not add a second watch spot here.
  if (t !== 'armoury' && t !== 'library') out.push(spot('guard', -along[0] * 1.2, -along[1] * 1.2, along));
  return out;
}
