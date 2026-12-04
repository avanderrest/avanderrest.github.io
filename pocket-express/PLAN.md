# Pocket Express: plan

A cosy 3D toy train to drive round a layout on a green grass plane under a pale blue sky.
three.js, every model built in code. The seeded loop can be edited with sidings, switches,
trees, and stations; the train can be driven from the table or ridden from either seat.

## The one loop

**Open the throttle, watch it go round, bring it to a stand at a station where you meant to.**
Today that is a slider for the throttle, a brake to hold, and a whistle. The train takes about
three seconds to get up to speed and six to coast to rest, so stopping beside a platform to pick
up and drop off passengers takes a little judgement.

Good feels like: a toy you leave running in the corner of the screen, and can stop on a
sixpence when you want to.

## Rules that are deliberate

- **One home railway.** There is one railway that is yours and keeps everything built on it
  (`pocket-express-home-v1`, carrying `toy-train-home-v1` across). Its seed only says which loop it began as, and the address shows that
  seed. A link with any other seed opens a **visit**: a fresh copy of that layout with a banner,
  kept in its own slot (`pocket-express-visit-v1`), which never touches the home save unless *Make
  this my home* is chosen (it asks). New layout replaces the home railway, and asks first.
  The track has its own dice (`streamFor(seed, 'track')`) and the scenery its own, so one can
  change without reshuffling the other.
- **The track is a graph.** The seeded main track is a loop of straights and quarter
  curves; an edited siding adds a second outgoing route at a straight junction. A position
  is `{ piece, d }`, and clicking the switch lever chooses the main loop or the siding.
- **The cars follow the engine's route.** At a merge the graph has two ways back; the sim
  remembers which piece the nose came from and saves the last few crossings, so the carriages
  stay with the train instead of hopping onto the other track.
- **The loop is a rectangle of 8-unit cells, usually with a corner notched out** (an L),
  mirrored and run either way round: 99 different loops in the first 400 seeds, 70 to 121
  units round. Every corner is a curve of radius 4, so two can meet back to back.
- **Trains are a list, and so are loose wagons.** The sim holds `trains[]`: each a run of
  coupled vehicles with its own position, speed, controls and route. Wagons standing on their
  own are a train with no engine, which never moves by itself. `S` is the train with your
  engine in it. A train's position is the front of its first vehicle and "forward" is the way
  the track runs there, so every train on a line faces the same way and coupling is joining
  two lists end to end. Each vehicle rides on two bogies and points from the back one to the
  front one, which is what swings it through a curve, and tips it on a slope (track pieces
  carry a height, all 0 until climbing track). Heavier trains (more vehicles, loaded wagons)
  get going more slowly; the top speed is the same.
- **Coupling.** Buffers meeting always couple, at any speed, forwards or in reverse (her
  call); the train slows by the weight it takes on. Click a train or wagon (no tool chosen)
  and its buttons offer **Couple**, which joins it to a train or wagon standing within 4 of
  either end (the one that is not yours slides up), and **Uncouple**, which splits it at a
  stand at the coupling nearest the click (her call: these are on the train, not build
  buttons). The half without your engine stays where it is. The engine faces forward
  whichever end of the train it is at. Couplings are drawn as bars from one vehicle's end to
  the next one's, so they bend across the gap on curves.
- **The throttle, the brake and the reverser.** The throttle is 0 to 1. A held brake beats a
  wide-open throttle, and the train pulls away again when it is let go, so a finger never
  needs to be on both. The reverser (Forward / Reverse, `Q`; a brass lever on the boiler
  leans with it) says which way the throttle drives. Thrown while running, steam against the
  motion stops the train in about a second and a half and then takes it the other way.
  Backing up retraces the route the front came by, so the vehicles go back over a merge the
  way they came. There is no "off": a shut throttle is off.
- **The engine only chuffs under power.** Coasting is quiet and steamless, which is also
  how you can tell the throttle is shut.
- **What is saved** (v7): every train and loose wagon (each vehicle with its id, its
  passengers and their destinations, its load), where each stands, how far it has run, its
  route through the junctions and its reverser; branch IDs and track paths, switch settings,
  scenery, stations with their waiting people, businesses with their stock, the deliveries
  made and what they unlocked. v6 saves (one shared destination) give each passenger that
  destination; older saves become the home railway's first train. Trains come back at rest
  with the throttle shut. A save from another seed is ignored.
- **Build on the table.** Drag anywhere along a straight to add a siding or from a siding's
  end to extend it. Move left or right by at least 8 units to add a quarter-turn; track appears
  in 8-unit snapped pieces as you drag, and pulling back removes the latest pieces and turns
  until release commits the route. A siding that ends on an aligned main-track straight
  reconnects automatically instead of stopping there. The train pauses while placing track.
  Click a switch lever itself to toggle its route. The other right-side tools are Station,
  Business, Building (trees and the unlockable buildings), Wagon, Uncouple and Delete (a
  siding, station, business, loose wagon or scenery; not a siding anything is standing on).
  Business, Building and Wagon choose what to place from a tray of chips along the bottom.
  Stations and businesses go on whichever side of the track the pointer is. Press R to flip which side a new siding curves toward. The train stops at an
  unconnected siding end and stays there going forward; reverse to back out. You can orbit,
  zoom, and pan (`W`/`A`/`S`/`D` or arrow keys) while build tools are selected.
- **Stations & passengers.** **Station** shows a ghost platform beside the nearest track and
  places it on click (up to 20), each with a name (`STATION_NAMES`). People turn up on
  platforms over time (up to 12 each). Every vehicle of a train at a stand (`speed < 0.35`)
  is served at the platform it is beside (within 4.6 of its middle): a coach sets down whoever
  is going there, then boards whoever is waiting, each with another station of their own to
  go to. Stations someone on board is going to light their lamp and fly a flag, and the
  readout names them. If a destination is deleted those riders get off at the next stop.
  With only one station nobody boards. A train at a buffer still serves a station beside it.
- **Goods and businesses.** **Business** puts one down (`BUSINESSES`). Pointed within 7 of
  the track it gets a goods platform of its own by the rails, its building behind; further out
  it stands on its own (`free`) on clear grass, its loads waiting in a yard in front, and a
  **Cargo station** by the track serves it: a goods platform that serves every business whose
  building is within 14 (`CARGO_REACH`), with a dirt path drawn to each (her call: "a cargo
  station button that supplies nearby buildings"). Forest (logs) and farm (grain, milk) make
  goods from nothing; the sawmill turns logs into planks and the flour mill grain into flour,
  four seconds a load; the bakery (flour, milk) and builders' yard (planks, bricks) take goods
  in. Quarry (stone) and brickworks (stone to bricks) are unlocked. Each good rides in one
  kind of wagon (`GOODS`): open (logs, stone), flat (planks, bricks), van (grain, flour),
  tanker (milk), four loads each. A wagon at a stand beside a platform sets down what a
  business there takes, then loads what one makes, a load each half second. Stock waits and
  never spoils (12 of each at most). **Wagon** puts any wagon or a coach on the track.
- **Where things go is shown** (her call: "more clear where I'm delivering the wood to"):
  labels over every business, cargo station and station name it and what it takes and makes;
  while your train carries goods, the places that take them say "↓ logs here" and the rest
  fade, and the readout says "logs → Sawmill" (or which business to build). A business no
  cargo station reaches says so in red. Goods boards on the platforms show the goods'
  colours.
- **Putting things down, picking them up.** Every placing tool shows a see-through ghost under
  the pointer, red where it will not fit, until a click puts it down; what was put down is
  selected. Click anything with no tool to select it: a ring marks it, and its buttons are
  Move (`M`: a ghost follows the pointer, a click puts it down), Rotate (`R`: a quarter turn
  for a building, tree or free-standing business; a station, cargo station or business with
  its own platform goes round to the other side of the track) and Delete. Loose wagons get
  Move, Couple, Uncouple and Delete; your train only Couple and Uncouple. `Esc` lets go.
- **Unlocks.** Every load set down at a business that takes it is a delivery. Enough of one
  good unlock something to build, announced with a note on screen (her call: no catalogue):
  cottage 8 planks, barn 8 grain, windmill 8 flour, water tower 10 milk, church 10 bricks,
  quarry 15 planks, brickworks 8 stone. Locked chips in the tray show how far along they are.
  **For testing everything is unlocked**: `TESTING_UNLOCK_ALL` at the top of `view.js`; add
  `?earn` to the address to play it the earned way.
- Top speed is 7 units a second; the dial calls that 42 mph.
- **Three views** (Table, Driver and Passenger, on the buttons top right or V). Driver is you
  driving the train: the eye is up beside the cab roof on the side facing the middle of the
  loop, looking along the boiler past the chimney at the line ahead. Passenger is a window
  seat in the first carriage, looking out towards the middle of the loop. In both, a drag
  looks round from the seat and the driving controls work as ever. Table comes back to where
  the camera was left.

- **Fingers act on a tap** (2026-12-04). A mouse or pen presses at once, but a finger's press
  may start a drag that turns the table or a two-finger pinch, so it only acts when lifted where
  it landed, quickly, with no second finger down (`fingerDown` / `fingerTap` in `view.js`). With
  a placing tool the first tap shows the ghost there and a tap on the ghost puts it down (a pen
  hovers, so it needs one). Laying track starts as the finger lands on the track; anywhere else
  the drag turns the view, and a second finger cancels the track. A moved thing follows the
  finger and lands where it lifts. Every key has a button: *Flip curve* (R) shows with Track
  and *Put it back* (Esc) while moving; the help line reads "Tap" after a finger. On an
  upright phone the tools are one sliding row under the readout; on a phone on its side they
  are two to a row down the right (Delete in reach, "Cargo station" shortened to "Cargo"),
  with everything else beside them, and the table is framed tighter there (`SHORT_STAGE`):
  fitted to the band left of the tools, its near edge allowed to run behind the driving card. `test/pocket-express/touch.js`.

## Art bible

- **Projection:** a real 3D scene, perspective camera at 38 degrees, orbiting the middle
  of what is built (`layout.box`). The table view is fitted into the clear band between the
  readouts and the controls card, both measured, and the picture is shifted to sit in the
  middle of that band (`setViewOffset`), so a short, wide window still shows everything. Drag turns it, pinch or wheel zooms; two fingers, a right-button drag (the pen's barrel
  button) or `W`/`A`/`S`/`D` and the arrow keys slide it along the grass, never more than 10
  past what is built (`keepTableNear`); it cannot go under the layout. The two riding views are 62 degrees, from a point fixed in the
  vehicle (`POV` in `view.js`), with a slight bob at speed.
- **Carriage interiors & windows:** Carriages are built with open window cutouts along the
  sides and wooden bench seats inside so passengers are visible from outside and from the
  Passenger seat; the passenger's carriage remains visible in 3D.
- **Models:** painted wooden toys. Only `BoxGeometry` and `CylinderGeometry` (a cone is a
  cylinder with no top), flat shaded, low sides (5 to 12), no textures, no model files.
  Everything is in `models.js`; a vehicle faces +x with y = 0 at the rail top. A wagon keeps
  one mesh per load it can carry (`userData.loads[good]`) and the page shows as many as it
  holds; the van and tanker keep theirs out of sight. A business is its platform along +x on
  the +z side (like a station), crates in the colour of each good on it (made ones at the
  front, delivered ones at the back), and its building 4 behind. Goods colours are in `PAL.goods`.
- **Scale:** the rails are 1 apart. Locomotive 3.6 long and about 2.3 tall, carriage 3.2,
  a tree 2 to 3.5 tall, a house 1.9 wide, a station platform 6 long under a cream-edged roof.
- **Palette** (`PAL` in `models.js`): bottle-green engine with red wheels, brass trim and
  a cream roof; terracotta and mustard carriages; pale ballast, brown sleepers, grey
  rails; a wide, soft green grass plane under a pale blue sky.
- **Light:** one warm sun with soft-edged shadows and a hemisphere fill; the grass fades
  into pale blue fog without a hard horizon.
- **Motion:** wheels turn with distance run, the coupling rods go round with the driving
  wheels, steam is boxes that tumble, swell and fade, and station passengers walk to and
  from the carriages during stops.
- **Briefing a new model:** say what toy it is, its size in rail gauges, and which PAL
  colours it wears. If it needs a new colour, add one to PAL rather than a literal.

## Open questions

- From the bot: two laps at full throttle take 24 to 37 s depending on the loop; braking
  from top speed takes 0.8 s (about 3 units), coasting 6.3 s. Vehicles sit at 0.933 of
  their straight-line spacing on a curve, which is the corner being cut, not a fault.

## Code

- `sim.js`: `buildLayout(seed)` (track pieces, layout bounds, scenery), `poseOn` (with a
  height), `along`, the data (`KINDS`, `WAGONS`, `GOODS`, `BUSINESSES`, `BUILDINGS`,
  `STATION_NAMES`), and `createTrain({ seed, saved, on, unlockAll })`: `trains`, `S` (the
  driven train), the track verbs (`addTrackAt`, `beginTrackDrag`, `updateTrackDrag`,
  `finishTrackDrag`, `switchAt`), the placing verbs (`addSceneryAt`, `addStationAt`,
  `stationPreviewAt`, `addBusinessAt`, `businessPreviewAt`, `addWagonAt`, `uncoupleAt`,
  `deleteAt`), `stationPose`, `businessPose`, `isUnlocked`, `locked()`, `delivered`,
  `passengers()`, `capacity()`, `destinations()`, `cargo()`, the controls (`setThrottle`,
  `setBrake`, `setReverser`, `whistle`), `step(dt)`, `cars()` (every vehicle of every train),
  `save()`. No page access. Events, each naming its train where there is one: `chuff`,
  `whistle`, `lap`, `stop`, `end`, `couple`, `uncouple`, `bump`, `board`, `alight`, `load`,
  `deliver`, `unlock`.
- `models.js`: every mesh (`makeLoco`, `makeCarriage`, `makeWagon`, `makeBusiness`, `makeTrack`, `makeGround`,
  `makeScenery`, `makeStation`, `makePuff`, `roll`). Imports three.js, so the page only.
- `view.js`: the scene, lights and camera, steam, boarding/alighting walkers, sound, the
  controls and keys, the save.
- `vendor/three/`: Pocket Express's own copy of three.js r186 and `OrbitControls`.
- Debug handle `window.__train`: `sim`, `S`, `trains`, `layout`, `cars`, `three`, `view`,
  `mode` (home or visit), `stations`, `setView(name)`, `setThrottle`, `brake`, `setReverser`,
  `build(seed)` (a fresh home railway, without asking), `goHome()`, `setBuildTool(name)`,
  `chosen` (each tray's choice), `note(text)`, `unlockAll`, `draw()`, `text()`.
- Tests in `test/pocket-express/`: `layout.node.js` (400 seeds all close into a loop),
  `bot.node.js` (two laps and a stop on five seeds), `builder.node.js` (editing, switches,
  end-of-track stopping and save round-trips), `route.node.js` (cars through a rejoined track),
  `reverse.node.js` (reversing at speed, backing over a merge, backing off a buffer),
  `passengers.node.js` (board, save, set down, a lost destination, v6 riders),
  `goods.node.js` (couple, bump, load, deliver, saw, uncouple, reverse onto a van, save,
  unlock), `home.js` (the reverser button and lever, a visit from a link, New layout asking),
  `goods.js` (the Business and Wagon tools and trays through the page),
  `cargo.node.js` (cargo stations serving free-standing businesses), `select.node.js` (pick, move,
  turn, remove; Couple and Uncouple), `select.js` (ghosts, the selection bar, couplings on curves),
  `stations.node.js` / `stations.js` (stations on a grid, reached by track and saved/deleted),
  `builder.js` (real drag and switch input), `save.node.js`, `scene.js` (the
  picture matches the sim, and the real slider and brake drive it) and `views.js` (the
  riding views sit in the right vehicle, face the right way and follow it).