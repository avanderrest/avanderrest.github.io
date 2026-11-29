# Creator Rooms: plan

A build-then-explore toy. Snap modular room pieces onto a grid to make a little castle, connect them with arches or hidden doors, populate rooms with townsfolk, walk round inside what you built, and step into a role to do its tasks. Built in Three.js, with every mesh constructed procedurally from boxes and cylinders.

**Status (2026-11-29):** Building is in place with `Room` (the merged one-cell piece; old `Corridor`, `Corner`, `Junction` and `Crossing` saves/links still load), `Hall`, `Dormitory`, `Barracks`, `Throne room`, `Kitchen`, `Stairs` (a one-cell L-shaped climb with a square corner winder, two-way handoff and a walled upstairs landing), `Library` and `Armoury`, plus `Arch`, `Hidden door`, `Window` and `Torch` wall tools, buildable upper rooms with support checks of their own walls/arches/sconces and cutaway, NPCs (`Villager`, `Guard`, `Royal` variants, `Merchant`, `Chef`) with role jobs and night routines, a 5m day / 3m night cycle with warm walk-mode torchlight, save/restart/undo, last-save restore on reload, three buildable storeys with stairs on the lower two, and URL share links. NPCs can be placed on any storey, climb to work or a bed, and keep their floor through saves and links. Lower storeys stay in view as solid context while building above or walking upstairs, and a stair turns away from an Arch in its wall like furniture moves off a cut wall.

## The core loop

**Build a castle, bring it to life, walk inside, take on a role, and uncover hidden doors.**

* **Build mode** is a tabletop: orbit or slide over a baseplate, place and rotate rooms, cut openings between walls, add people, and shape the layout.

* **Manage & play roles** through room choice, role routines, hands-on tasks in walk mode, day/night cycles, and lightweight keep supplies without bogging down the toy-brick feel.

* **Walk mode** puts your figure in the first room you built so you can explore at third- or first-person eye level, choose a role or roam freely, do role tasks, pull hidden switches, and watch castle life unfold.

* **Discovery is spatial:** Hidden doors sit on walls with a lever switch on a meeting wall; walking inside and activating the switch sinks the slab and reveals the route beyond.

## Rules that are deliberate

* **The grid.** A baseplate of `12 x 12` cells (`CELL = 4`, `STOREY = 3`). New castles start empty; the first room placed becomes the starting room for walking.

* **Rooms and edge tools.** Room pieces occupy footprint cells with solid boundaries by default; placing a room next to another never opens the wall between them, even on the stair landing. **Arch** opens a doorway between two cells; **Hidden door** places a secret slab and lever switch on a qualifying wall/corner; **Window** glazes a plain wall without opening it; **Torch** hangs a sconce on a wall for night lighting. All four are stored on walls and carry their storey through saves and links.

* **Snapping & feedback.** Pieces must stay on the plate without overlapping existing pieces; edge tools require a valid wall (and a room + adjacent plain wall for a hidden door's switch). Ghost/marker colours show valid, unjoined, blocked, or removal states.

* **Walking, roles & collision.** Movement and box/post collision live in `sim.js` so headless tests walk the same walls rendered in the scene. In walk mode, the player can pick a role (or stay free-roaming) and interact (`E` or click) near matching workspots to perform role tasks—such as stirring/prepping in a kitchen, arranging goods at a hall table, inspecting racks/keeping watch in an armoury or barracks, reading/holding court in a library or throne room, or tidying rooms—alongside pulling hidden-door switches and updating the `"X of Y secrets"` counter.

* **Verticality.** `Stairs` is a single cell: four narrow treads climb one side, a dedicated square corner winder turns them, then three more carry on to the landing. Walking off the last tread hands the figure to a walled upstairs room; walking back onto the flight hands it down again. The landing has solid brick on every side until an Arch is placed on the wall beside an upstairs room. A stair can be placed on the second storey and reach a third; a fourth flight is refused. The build-toolbar **Up**/**Down** buttons (or `PageUp`/`PageDown`) choose the storey being built, raising the pointer plane with the camera; upper storeys are hidden while building below and until the figure is halfway up the relevant flight in walk mode, while lower storeys stay in view with solid walls. An Arch on a stair wall turns the flight so its treads and landing clear the doorway, and taking that Arch away restores the player's chosen turn without changing saves or links. Only the two walls that lead onto the landing deck or the clear ground at the foot can take a doorway; the other two sides are gaps around the flight and refuse Arches and Hidden doors. A doorway is centred on its walkable strip rather than the middle of the brick. An upper room only fits when there is a room under every cell it covers, and taking a supporting room away takes the rooms and wall tools balanced on it with it. Each storey has its own owner grid, walls, arches, windows, sconces and cutaway; `PageUp`/`PageDown` in walk mode still change the figure's floor, which is saved. Links carry the storey as the fourth base-36 character on each piece and as an optional third dot-section for people, and the stair is appended type `c`.

* **Cutaway & camera.** Build mode uses a dolls'-house cutaway on the storey being worked on (keeping back-facing outside walls and unfound secret walls tall unless toggled with `Walls`); storeys below it stay visible with full walls. Third-person walk mode lowers walls between the camera and the player on the player's storey, leaving lower storeys whole; first-person (`V`) looks straight from eye height.

* **Pointer ergonomics.** Mouse clicks place/remove immediately on hover; touch/pen taps preview on first tap and confirm on a second tap on the same target.

* **Day & night.** A repeating cycle (`5 min` day, `3 min` night, toggleable with `T` or **Time**) shifts lighting and drives NPC behavior (villagers and merchants head out through outside arches at night when available; others walk to a reachable free bed or curl up where they stand, recline visibly and stay asleep). Anyone who returns before morning settles down for the rest of the night. The clock flips at once, but sky, lamp and torch colours ease across over `30 s` of dusk or dawn.

* **Torchlight.** After dark, a fixed pool of four point lights follows the nearest standing wall torches while walking and fades in with the rest of the dusk; the tabletop view stays dark, and a wall cut down by the cutaway takes its light with it.

* **Saving & sharing.** Local saves (`creator-rooms-save-v1`) store `pieces` (including each piece's storey), `npcs`, `found`, and `player`. Share links (`#build=...`) encode all three storeys and their people in base-36 without carrying found secret state, and editing/saving a shared link adopts it as your own castle.

## Current pieces & roles

* **Rooms:** `Room` (one cell; the old `Corridor`, `Corner`, `Junction` and `Crossing` types are kept in links for older castles), `Hall`, `Dormitory`, `Barracks`, `Throne room`, `Kitchen`, `Stairs`, `Library` (reading desk, shelf and chair), `Armoury` (racks, shields, anvil and stool) — plus legacy `Gatehouse` support for older saves/links.

* **Wall tools:** `Arch`, `Hidden door`, `Window`, `Torch`.

* **NPCs & player roles:** `Villager`, `Guard`, `Royal` (`King`, `Queen`, `Duke`, `Baron`), `Merchant`, `Chef`. Royals read in libraries and hold court on thrones; guards inspect armoury racks and keep watch in barracks; chefs work in kitchens; merchants set out goods in halls; villagers tidy rooms.

## Next milestones

1. **Stabilize & test current build:** Verify hidden-door lever placement/interaction, NPC pathing/night routines across edits and undo, and keep `test/creator-rooms/` (`bot.node.js`, `edge.js`, `edge.node.js`, `save.node.js`, `scene.js`, `stairs.node.js`, `stairs.js`, `upper.node.js`, `upper.js`, `newjobs.js`, `torchlight.js`) in step with the features.

2. **Keep verticality honest:** Hold the support, cutaway, save/link, two-way stair and visibility regressions in `upper.node.js`, `upper.js`, `stairs.node.js` and `stairs.js`; then verify cross-storey NPC routines and landing clarity.

3. **Player role selection & walk-mode tasks:** Let the player pick a role (`None` / `Villager` / `Guard` / `Royal` / `Merchant` / `Chef`) and perform matching tasks at `workspots()` in walk mode with figure poses, sound/toast feedback, and gentle NPC spot-yielding.

4. **Landing & room richness, atmosphere & supplies:** Let NPCs use landings smoothly, add subtle courtyard/keep perimeter dressing (crates, barrels, banners, battlements) in `models.js` while keeping collision clean, refine walk-mode prop/secret interactions and touch ergonomics, and explore lightweight keep supplies (`Timber`, `Stone`, `Provisions`).

## Backlog & ideas

### 1. New Rooms (with built-in seats & NPC jobs)

* **Library / Study (`2x1`) — done:** `Library` has a tall shelf, reading desk and chair; a royal sits at the desk to read. The shelf wall is still a plain wall where a **Hidden door** lever can go.

* **Armoury / Guardhouse (`2x1`) — done:** `Armoury` has weapon racks, shields, an anvil and a stool. Guards inspect the racks here as well as keeping watch in the barracks.

* **Tower (`1x1`, tall):** A spiral stair with two small landings and arrow slits. A grander sibling to `Stairs` that could reuse the Up/Down verbs and the new per-storey support rules.

* **Cellar / Trapdoor (`1x1` + hidden below):** A downward secret room found by pulling chains or lifting a rug. Needs below-plate storeys and a second hidden-door effect, but would pair neatly with the hidden-door system.

### 2. Edge Tools & Wall Details

* **Window / Arrow Slit (edge tool) — in place (`Window`):** `Window` glazes plain walls; arrow-slit variants or exterior placement polish can build on this.

* **Portcullis / Heavy Gate (edge tool):** A toggleable iron gate (like the legacy `gate` mesh in `models.js`) that players can place on an exterior wall or inner choke point and raise/lower with a switch.

* **Wall Hangings / Banners:** Procedural tapestries, shields, or paintings added to plain walls in `models.js` (similar to how torches are placed on corridor walls), giving long hallways visual landmarks in first-person walk mode.

### 3. Light Atmospheric, Management & Toy-Brick Touches

* **Walk-mode Torchlight — done:** A pool of four warm point lights follows the nearest standing torches at night in walk mode, with a gentle flicker. Build mode and cut-down walls stay dark.

* **Playable Role Tasks:** Let the player adopt a role in walk mode and trigger quick, tactile tasks (`E` or click) at matching `workspots()`—sharing poses and room spots with NPCs.

* **Lightweight Keep Supplies (`Timber`, `Stone`, `Provisions`):** Optional cozy management feedback tied to rooms, roles, tasks, and night/day cycles without getting in the way of freeform building.

* **Castle Pets (Cats / Dogs):** One or two simple blocky animals that wander through open arches, nap near kitchen stoves or beds, and don't need beds or outside exits.

* **Roof / Battlement Preview Toggle:** A third option alongside `Walls: cut` and `Walls: up` (e.g. `Roofs: on` in build mode) that caps rooms with crenellated battlements and pitched roofs so players can admire the exterior of their toy-brick castle before walking inside.

* **Stair Lantern:** A small warm light on the landing that makes the upstairs feel like a destination at night, using the same torch lighting pass as wall torches.