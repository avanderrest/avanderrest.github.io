# Creator Rooms: plan

A build-then-explore toy. Snap modular room pieces onto a grid to make a little castle, then walk round inside it. Some pieces hide a secret: a sliding wall, a bookcase door, a chamber nobody built a way into. Built in three.js, with every piece constructed in code from boxes and cylinders.

**Status (2026-11-28):** the first slice is built (Corridor, Corner and Hall on one storey, the fixed Gatehouse, build and walk modes, cutaway walls, save and share link). Secrets, the remaining pieces, multi-storey verticality, and light atmospheric touches are next.

## The core loop

**Build a castle, walk into it, find what the pieces were hiding.**
- **Build mode** is a tabletop: you look down on a baseplate, snap rooms together, rotate them, and shape the layout.
- **Walk mode** puts a little figure in the doorway so you can explore what you built at eye/shoulder level.
- **Discovery is spatial:** A secret only gives itself away to someone walking inside—a flagstone a shade off, a torch bracket that sits wrong, a bookcase or hearth that hides space behind it.

Good feels like: a box of bricks on the carpet, then lying down to look through the door.

## Rules that are deliberate

- **The grid.** A baseplate of 12 x 12 cells, up to 3 storeys. A cell is 4 x 4 units on the floor, a storey is 3 units high. A position is `{ x, z, y }` (`y` is the storey).
- **A piece** is a footprint of cells (relative to its origin cell) and, on each cell's four sides, either a **doorway** or a **wall**. Rotation is a quarter turn (`r` 0 to 3) about the origin cell: footprint and sides turn together. Stairs and the tower also have up/down openings into the storey above.
- **Snapping.** A piece fits if every cell is on the plate, every cell is empty, and on storeys 1 and 2 every cell has something under it. Doorways don't have to meet anything: you can build freely. The ghost piece shows green where it fits and connects to at least one doorway, amber where it fits but connects to nothing, and red where it does not fit.
- **Doorways join when two face each other.** A doorway facing a wall or the open plate is drawn bricked up with a window, except on the gatehouse, which is the way in. So a castle always looks closed and tidy, whatever you built.
- **Walking is on the grid in the sim.** The figure is a circle of radius 0.35 sliding against the cell walls; stairs lift it with distance along the stair cell. All of this lives in `sim.js`, so a bot in Node walks the exact same walls the page draws.
- **Secrets are part of a piece.** A secret piece carries its hidden cells in its footprint (they occupy real space on the plate) plus one **trigger** cell-spot and one **secret door** (a cell side that acts as a solid wall until opened). Step on or activate the trigger and the door opens over 1.5 s (`on('secret', …)` for sound/feedback) and stays open. Found secrets are counted on the HUD: `"2 of 4 secrets"`.
- **Build mode doesn't spoil them.** A hidden cell looks like solid masonry from outside and is not cut away until discovered. Once found, it opens up and shows a faint glow in build mode too.
- **Cutaway.** In build mode there are no roofs, and every wall drops to knee height except the outside walls at the back (outward face pointing away from the camera), which stand like the back of a dolls' house and follow the camera round. **Walls** (`C`) stands them all up. A storey slider will hide floors above the active storey. In third-person walk mode, walls between camera and figure drop to knee height; first person needs none of it.
- **The gatehouse is fixed** at `(5, 11)` facing north, with its portcullis on the plate's south edge. It can't be removed, and the figure always starts in it.
- **A mouse places at once; a finger shows first.** The ghost follows a mouse, so a click places immediately. A touch or pen tap shows the ghost on that cell first, and a second tap on the same cell places (or removes, with the Remove tool).
- **What is saved** (`creator-rooms-save-v1` via `lib/save.js`):
  `{ pieces: [{ t, x, z, y, r }], found: [pieceIndex…], player: { x, z, yaw } }`.
- **Sharing.** Share copies a link with the build in the hash, `#build=…`: five base-36 characters per piece (type, x, z, storey, rotation). Opening one loads that castle to explore; your own build stays safe until you edit or adopt it. Found secrets are omitted from the link so a friend still has to find them.

## The piece catalogue (12)

| Piece | Cells | Notes |
|---|---|---|
| Corridor | 1 | Doorways on two opposite sides |
| Corner | 1 | Doorways on two adjacent sides |
| Junction | 1 | Three doorways (T) |
| Crossing | 1 | Four doorways |
| Hall | 2 x 2 | One doorway on each side of the square, turned like a pinwheel; long table and benches |
| Gatehouse | 1 | Fixed entry: doorway out to the plate, portcullis; figure starts here |
| Stairs | 1, 2 storeys | Doorway at the foot, doorway at the top facing the same way |
| Tower | 1, 3 storeys | Spiral stair inside, a doorway on every storey, battlements |
| Library | 2 x 1 + 1 hidden | A bookcase swings out; trigger: a book-shaped tile by the desk |
| Sliding corridor | 1 + 1 hidden | The side wall sinks into the floor; trigger: a loose flagstone |
| Fireplace room | 1 + 1 hidden | The back of the hearth slides up; trigger: the rug |
| Dungeon cell | 1 + 1 hidden below | A trapdoor drops to a cellar on the storey beneath; trigger: the chains |

## Build mode and walk mode

- **Build.** Orbit camera: drag turns, pinch or wheel zooms, two fingers pan. Pieces sit on a strip at the bottom. Click/tap to place; Rotate (`R`), Remove (`X`), Undo (`Ctrl+Z`), Walls cutaway toggle (`C`), and Storey up/down controls.
- **Walk.** Third person by default, camera over the figure's shoulder; `V` switches to first person. Keys: `WASD` or arrows, drag to look. Touch: on-screen stick bottom-left under `.has-touch`, drag anywhere else to look. `Enter` / Build button returns to the tabletop view where you left it.

## Optional light atmosphere (kept strictly secondary)

Only after secrets and multi-storey building are solid, light living touches may be added—kept minimal so they never turn the game into a chore/needs life-sim:
- **Lighting / time-of-day toggle:** Switch between crisp daylight and warm evening/torchlight so clues and rooms read differently.
- **Ambient figures:** 1–2 wandering caretakers/residents using `reachable()` who wave or show a brief icon/greeting when you pass close by.

## Art bible

- **Projection:** Real 3D perspective scene (40° FOV in build mode, 65° in walk mode).
- **Look:** A toy-brick castle. Walls are stacked bricks with visible joints (rows of boxes a hair apart), studs on wall tops, smooth tile floors. Flat shaded, no textures, no external model files. Everything built procedurally in `models.js`.
- **Palette** (`PAL`): light bluish-grey walls (`#a7adb2`), dark grey trim and battlements (`#5d636a`), tan floors (`#d8bd84` / `#cdae70`), reddish-brown wood/furniture (`#7c3f2b`), dark green baseplate/roofs, warm yellow torch light (`#ffc24a`). A secret's trigger is always a subtle shade off its neighbours, never a loud contrasting colour.
- **The figure:** A little peg person made from boxes and cylinders—original, not a copy of any existing toy brand.
- **Light:** Soft sun and hemisphere fill in build mode; in walk mode, dimmer sun with warm point lights from torches.
- **Briefing a new piece:** Define its cells, doorways, secret (if any), furniture, and `PAL` colours.

## Roadmap & next milestones

1. **First slice (Done):** Corridor, Corner, and Hall snapping/rotating on storey 0; fixed Gatehouse; build and walk modes (1st/3rd person + touch stick); wall cutaway; save and URL share; headless bot test.
2. **Milestone 2 — Junction, Crossing & Secrets (Next):**
   - Add `Junction` and `Crossing` pieces to round out single-storey layouts.
   - Implement secret piece schema in `pieces.js` and `sim.js` (hidden cells, trigger bounds, animated secret door transition, `on('secret', …)` event, `found` save array, and HUD counter).
   - Build `Library`, `Sliding corridor`, and `Fireplace room`, keeping hidden cells opaque in build mode until discovered.
   - Update `bot.node.js` to walk rooms and trigger every secret.
3. **Milestone 3 — Storeys & Verticality:**
   - Add `y` storey support (0–2) with support checks (`fits()`), storey filter slider in build mode, and `Stairs`, `Tower`, and `Dungeon cell` (with downward trapdoor secret).
4. **Milestone 4 — Polish & Atmosphere:**
   - Walk-mode torch point lights, optional daylight/evening lighting toggle, and optional ambient castle residents.

## Code layout

- `pieces.js` — Piece catalogue as plain data (footprint, doorways, stairs, secret triggers/doors).
- `sim.js` — `createCastle({ saved, on })`: grid state, `fits` / `place` / `removeAt` / `undo`, doorway joining, walkable wall map, `walk(dx, dz, dt)`, secret triggers and animations, `encode()` / `decode()` for links. Zero DOM access.
- `models.js` — Three.js instanced batches, piece furniture, secret door animations, ghost/marker, and figure mesh.
- `view.js` — Scene, cameras, build/walk input, cutaway logic, HUD, save persistence, and `expose()` (`window.__rooms`).
- `vendor/three/` — Bundled Three.js plus `OrbitControls`.
- `test/creator-rooms/` — `bot.node.js` (builds castles, walks rooms, triggers secrets), `save.node.js` (round-trips save and URL encoding), and `scene.js`.
```[cite: 3, 4, 5, 6, 7]