# Creator Rooms: plan

A build-then-explore toy. Snap room pieces onto a grid to make a little castle, then walk
round inside it. Some pieces hide a secret: a sliding wall, a bookcase door, a chamber
nobody built a way into. three.js, every piece built in code from boxes and cylinders.

**Status (2026-11-15):** the first slice is built (see the end): Corridor, Corner and Hall
on one storey, the fixed Gatehouse, build and walk modes, save and share link. Storeys,
the other eight pieces and every secret are still plan.

## The one loop

**Build a castle, walk into it, find what the pieces were hiding.** Build mode is a
tabletop: you look down on a baseplate and click pieces together. Walk mode puts a little
figure in the doorway, and you explore what you made. A secret only gives itself away to
someone walking: a flagstone a shade off, a torch bracket that sits wrong.

Good feels like: a box of bricks on the carpet, then lying down to look through the door.

## Rules that are deliberate

- **The grid.** A baseplate of 12 x 12 cells, 3 storeys. A cell is 4 x 4 units on the
  floor, a storey is 3 units high. A position is `{ x, z, y }` (y is the storey).
- **A piece** is a footprint of cells (relative to its origin cell) and, on each cell's
  four sides, either a **doorway** or a **wall**. Rotation is a quarter turn (`r` 0 to 3)
  about the origin cell: footprint and sides turn together. Stairs and the tower also
  have up/down openings into the storey above.
- **Snapping.** A piece fits if every cell is on the plate, every cell is empty, and on
  storeys 1 and 2 every cell has something under it. Doorways don't have to meet anything:
  you can build freely. The ghost piece shows green where it fits and connects to at least
  one doorway, amber where it fits but connects to nothing, red where it does not fit.
- **Doorways join when two face each other.** A doorway facing a wall or the open plate
  is drawn bricked up with a window, except on the gatehouse, which is the way in. So a
  castle always looks closed and tidy, whatever you did.
- **Walking is on the grid in the sim.** The figure is a circle of radius 0.35 sliding
  against the cell walls; stairs lift it with distance along the stair cell. All of this
  is in `sim.js`, so a bot in Node walks the same walls you do.
- **Secrets are part of a piece.** A secret piece carries its hidden cells in its
  footprint (they take up room on the plate) plus one **trigger** cell-spot and one
  **door** (a cell side that is a wall until opened). Step on the trigger and the door
  opens over 1.5 s (`on('secret', …)` for the sound), and stays open. Found secrets are
  counted on the HUD: "2 of 4 secrets".
- **Build mode doesn't spoil them.** A hidden cell looks like solid masonry from outside.
  Once found, it is drawn open with a faint glow in build mode too.
- **Cutaway.** In build mode there are no roofs, and every wall drops to knee height
  except the outside walls at the back (outward face pointing away from the camera), which
  stand like the back of a dolls' house and follow the camera round. **Walls** (C) stands
  them all up. A storey slider will hide the floors above the one you're working on. In
  third person, a wall between camera and figure drops to knee height (the same machinery,
  rather than see-through). First person needs none of it.
- **The gatehouse is fixed** at (5, 11) facing north, its portcullis on the plate's south
  edge. It can't be removed, and the figure always starts in it.
- **A mouse places at once; a finger shows first.** The ghost follows a mouse, so a click
  places. A touch or pen tap shows the ghost on that cell, and a second tap on the same
  cell places it (or removes, with the Remove tool).
- **What is saved** (`creator-rooms-save-v1` via `lib/save.js`; it was Creator Rooms until
  2026-11-15, and a `creator-rooms-save-v1` save is carried across once):
  `{ pieces: [{ t, x, z, y, r }], found: [pieceIndex…], player: {…} }`.
- **Sharing.** Share copies a link with the build in the hash, `#build=…`: five base-36
  characters a piece (type, x, z, storey, rotation), so a 30-piece castle is a 150-char
  link. Opening one loads that castle to look at; your own is kept until you edit or
  press Keep. Found secrets are not in the link, so the friend has to find them.

## The piece catalogue (12)

| Piece | Cells | Notes |
|---|---|---|
| Corridor | 1 | doorways on two opposite sides |
| Corner | 1 | doorways on two adjacent sides |
| Junction | 1 | three doorways (T) |
| Crossing | 1 | four doorways |
| Hall | 2 x 2 | one doorway on each side of the square, turned like a pinwheel; a long table and benches |
| Gatehouse | 1 | the way in: doorway out to the plate, portcullis; the figure starts here |
| Stairs | 1, 2 storeys | doorway at the foot, doorway at the top facing the same way |
| Tower | 1, 3 storeys | spiral stair inside, a doorway on every storey, battlements |
| Library | 2 x 1 + 1 hidden | a bookcase swings out; trigger: a book-shaped tile by the desk |
| Sliding corridor | 1 + 1 hidden | the side wall sinks into the floor; trigger: a loose flagstone |
| Fireplace room | 1 + 1 hidden | the back of the hearth slides up; trigger: the rug |
| Dungeon cell | 1 + 1 hidden below | a trapdoor drops to a cellar on the storey beneath; trigger: the chains |

## Build mode and walk mode

- **Build.** Orbit camera: drag turns, pinch or wheel zooms, two fingers pan. Pieces on a
  strip at the bottom. Tap a cell: the ghost appears there; tap the same cell again to
  place (first tap shows, second does, so touch never needs hover). Rotate is a button
  and R; Delete is a tool that removes what you tap; Storey up/down buttons. Undo.
- **Walk.** Third person by default, the camera over the figure's shoulder; V switches to
  first person. Keys: WASD or arrows, drag to look. Touch (the Surface): an on-screen
  stick bottom left under `any-pointer: coarse` / `.has-touch`, drag anywhere else to
  look. Build button top right drops you back to the plate where you left it.

## Art bible

- **Projection:** a real 3D scene, perspective 40 degrees in build, 65 in walk.
- **Look:** a toy-brick castle. Walls are stacked bricks with visible joints (rows of
  boxes a hair apart), studs on every wall top, smooth tile floors. Flat shaded, no
  textures, no model files. Everything in `models.js`; one function per piece.
- **Palette** (`PAL`): light bluish grey walls, dark grey trim and battlements, tan
  floors, reddish-brown doors and furniture, dark-green roofs, warm yellow torch light.
  A secret's trigger is a shade off its neighbours, never a different colour.
- **The figure:** a little peg person from boxes and cylinders, our own, not a copy of any
  real toy's figure.
- **Light:** a soft sun and hemisphere fill in build mode; in walk mode the sun dims and
  each room has a warm point light from its torches.
- **Briefing a new piece:** its cells, its doorways, its secret (if any), its furniture,
  which PAL colours.

## Open questions

- **Bot numbers (first slice).** Growing 22 pieces out from the gate on seeds 1 to 5 gives
  31 to 52 cells, every one reachable, with 5 to 15 doorways left facing the plate (drawn
  as windows). The figure walks to every cell through the real walls and never crosses
  one. Growth stalls only when the open doorways run off the plate.
- **Third-person camera height.** It rides at about 3.3, just over the wall tops, so you
  see along the corridors and over into the next room. Lower feels more inside, but a
  4-unit corridor leaves no room for the boom. Worth Amber's eye.

- Should a piece be allowed to overhang (no support under one cell)? Not for now.
- Roofs in walk mode for the top storey: a plain ceiling, or open to the sky?

## Code layout

- `pieces.js` — the catalogue as plain data (footprint, sides, stairs, secrets).
- `sim.js` — `createCastle({ saved, rnd, on })`: the grid, `fits` / `place` / `rotate` /
  `remove`, doorway joining, the walkable wall map, `walk(dx, dz, dt)`, triggers and
  secrets, `encode()` / `decode()` for links. No page access.
- `models.js` — three.js meshes for each piece and the figure.
- `view.js` — scene, cameras, build and walk input, cutaway, HUD, save, `expose()`
  (`window.__rooms`).
- `vendor/three/` — its own copy of r186 plus OrbitControls, as Toy Train has.
- `test/creator-rooms/` — `bot.node.js` builds castles and walks every room (it will also
  step on each trigger until every secret is found, once there are secrets);
  `save.node.js` round-trips the save and the link; `scene.js` drives the real page.

## First slice (then stop and show Amber)

Corridor, Corner and Hall snapping and rotating on storey 0, with the gatehouse doorway
hard-wired as the start; build mode with place/rotate/delete; walk mode in third and
first person with the touch stick; save. Bot builds a ring and walks it. Tile and
thumbnail on the wall.
