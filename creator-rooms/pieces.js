/* Creator Rooms: the piece catalogue, as plain data.

   A piece is a footprint of cells, each relative to the piece's origin cell, and the
   doorways on the outer sides of those cells. Sides are numbered 0 north (-z), 1 east
   (+x), 2 south (+z), 3 west (-x). A side between two cells of the same piece is always
   open (one room), so only outer doorways are listed; every other outer side is a wall.

   TYPES is the order used in a shared link: append to it, never reorder it. */

// ---------- constants ----------
export const SIDES = ['n', 'e', 's', 'w'];
export const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];      // [dx, dz] for each side

export const PIECES = {
  // the way in: a doorway into the castle on the north, the portcullis on the south.
  // It is always on the plate, and cannot be removed or chosen from the strip.
  gate: { name: 'Gatehouse', fixed: true, cells: [{ x: 0, z: 0, doors: [0] }], gate: 2 },
  corridor: { name: 'Corridor', cells: [{ x: 0, z: 0, doors: [0, 2] }] },
  corner: { name: 'Corner', cells: [{ x: 0, z: 0, doors: [0, 1] }] },
  // 2 x 2: one doorway on each side of the square, turned like a pinwheel
  hall: {
    name: 'Hall',
    cells: [
      { x: 0, z: 0, doors: [0] }, { x: 1, z: 0, doors: [1] },
      { x: 1, z: 1, doors: [2] }, { x: 0, z: 1, doors: [3] },
    ],
  },
};

export const TYPES = ['gate', 'corridor', 'corner', 'hall'];
export const PALETTE = ['corridor', 'corner', 'hall'];        // what the strip offers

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
