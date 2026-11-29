# Toy Train: plan

A cosy 3D toy train to drive round a layout on a green grass plane under a pale blue sky.
three.js, every model built in code. The seeded loop can be edited with sidings, switches
and trees; the train can be driven from the table or ridden from either seat.

## The one loop

**Open the throttle, watch it go round, bring it to a stand where you meant to.** Today
that is all: a slider for the throttle, a brake to hold, a whistle. The train takes about
three seconds to get up to speed and six to coast to rest, so stopping at a chosen spot
takes a little judgement, which is what stations will ask for.

Good feels like: a toy you leave running in the corner of the screen, and can stop on a
sixpence when you want to.

## Rules that are deliberate

- **The layout is the seed.** `#seed=123` in the address is the layout you are looking at;
  New layout picks another. The track has its own dice (`streamFor(seed, 'track')`) and the
  scenery its own, so one can change without reshuffling the other.
- **The track is a graph.** The seeded main track is a loop of straights and quarter
  curves; an edited siding adds a second outgoing route at a straight junction. A position
  is `{ piece, d }`, and clicking the switch lever chooses the main loop or the siding.
- **The cars follow the engine's route.** At a merge the graph has two ways back; the sim
  remembers which piece the nose came from and saves the last few crossings, so the carriages
  stay with the train instead of hopping onto the other track.
- **The loop is a rectangle of 8-unit cells, usually with a corner notched out** (an L),
  mirrored and run either way round: 99 different loops in the first 400 seeds, 70 to 121
  units round. Every corner is a curve of radius 4, so two can meet back to back.
- **The train starts on the longest straight** and is three vehicles: the locomotive and
  two carriages. Each rides on two bogies and points from the back one to the front one,
  which is what swings it through a curve.
- **Forward only.** The throttle is 0 to 1. A held brake beats a wide-open throttle, and
  the train pulls away again when it is let go, so a finger never needs to be on both.
- **The engine only chuffs under power.** Coasting is quiet and steamless, which is also
  how you can tell the throttle is shut.
- **What is saved** is where the train stands and how far it has run, for this seed only
  (`toy-train-save-v5`): branch IDs and track paths, switch settings, the route the engine
  last took through the junctions, scenery and stations are saved too. Old v1 to v4 train saves migrate
  to the new format. The train comes back at rest with the throttle shut. A save from another
  layout is ignored.
- **Build on the table.** Drag anywhere along a straight to add a siding or from a siding's
  end to extend it. Move left or right by at least 8 units to add a quarter-turn; track appears
  in 8-unit snapped pieces as you drag, and pulling back removes the latest pieces and turns
  until release commits the route. A siding that ends on an aligned main-track straight
  reconnects automatically instead of stopping there. The train pauses while placing track.
  Click a switch lever itself to toggle its route. The other right-side tools plant a tree on
  clear grass or delete a siding, station or scenery. Press R to flip which side a new siding curves
  toward. The train stops at an unconnected siding end. You can orbit and zoom (and slide with
  `A`/`D` or left/right arrows) while build tools are selected.
- **Stations start off the rails.** **Add station** drops a platform on a 4-unit invisible grid,
  clear of track, scenery and other stations. It shows a stop board at the grid point to aim for.
  When a siding's end comes within six units the station snaps onto that end and turns its platform
  to face the rails; the train stops there because that siding ends, not because it knows about the
  station. Delete takes a station away without disturbing the track.
- Top speed is 7 units a second; the dial calls that 42 mph.
- **Three views** (2026-11-15, Amber's ask): Table, Driver and Passenger, on the buttons
  top right or V. Driver is you driving the train: the eye is up beside the cab roof on
  the side facing the middle of the loop, looking along the boiler past the chimney at
  the line ahead. Passenger is a window seat in the first carriage, looking out towards
  the middle of the loop. In both, a drag looks round from the seat and the driving
  controls work as ever. Table comes back to where the camera was left.

## Art bible

- **Projection:** a real 3D scene, perspective camera at 38 degrees, orbiting the middle
  of the layout. Drag turns it, pinch or wheel zooms; it cannot go under the layout.
  The two riding views are 62 degrees, from a point fixed in the vehicle (`POV` in
  `view.js`), with a slight bob at speed.
- **The passenger's window** is drawn by the page, not the scene: a terracotta wall
  with a cream-rimmed rounded opening over the canvas. The passenger's own carriage is
  not drawn while you sit in it, since from inside it is only roof and panes seen from
  behind.
- **Models:** painted wooden toys. Only `BoxGeometry` and `CylinderGeometry` (a cone is a
  cylinder with no top), flat shaded, low sides (5 to 12), no textures, no model files.
  Everything is in `models.js`; a vehicle faces +x with y = 0 at the rail top.
- **Scale:** the rails are 1 apart. Locomotive 3.6 long and about 2.3 tall, carriage 3.2,
  a tree 2 to 3.5 tall, a house 1.9 wide, a station platform 6 long under a cream-edged roof.
- **Palette** (`PAL` in `models.js`): bottle-green engine with red wheels, brass trim and
  a cream roof; terracotta and mustard carriages; pale ballast, brown sleepers, grey
  rails; a wide, soft green grass plane under a pale blue sky.
- **Light:** one warm sun with soft-edged shadows and a hemisphere fill; the grass fades
  into pale blue fog without a hard horizon.
- **Motion:** wheels turn with distance run, the coupling rods go round with the driving
  wheels, steam is boxes that tumble, swell and fade.
- **Briefing a new model:** say what toy it is, its size in rail gauges, and which PAL
  colours it wears. If it needs a new colour, add one to PAL rather than a literal.
- Blender scripts and AI mesh generators are a later experiment. Not started.

## Open questions

- **Reversing.** Stations and cargo may want the train to back up. The sim's walk along
  the track already goes both ways; the throttle would need a direction. Today a station is a
  terminus, so the train stops at the buffer there.
- The driver's eye is above the cab, not in it: the cab is a solid block with no inside.
  A modelled cab interior (and a carriage interior for the passenger) would be the next
  step if the views want to feel more enclosed.
- The controls card can cover the near edge of the layout on a short, wide window.
- From the bot: two laps at full throttle take 24 to 37 s depending on the loop; braking
  from top speed takes 0.8 s (about 3 units), coasting 6.3 s. Vehicles sit at 0.933 of
  their straight-line spacing on a curve, which is the corner being cut, not a fault.

## Code

- `sim.js`: `buildLayout(seed)` (track pieces, layout bounds, scenery), `poseOn`, `along`,
  and `createTrain({ seed, saved, on })`: `addTrackAt`, `addTrackFromDrag`, `switchAt`, `addTreeAt`,
  `addStationAt`, `stationPose`, `deleteAt`, `setThrottle`, `setBrake`, `whistle`, `step(dt)`, `cars()`, `save()`.
  No page access. Events: `chuff`, `whistle`, `lap`, `stop`, `end`.
- `models.js`: every mesh. Imports three.js, so the page only.
- `view.js`: the scene, lights and camera, steam, sound, the controls and keys, the save.
- `vendor/three/`: Toy Train's own copy of three.js r186 and `OrbitControls`.
- Debug handle `window.__train` (also `window.__game`): `sim`, `S`, `layout`, `cars`,
  `three`, `view`, `setView(name)`, `setThrottle`, `brake`, `build(seed)`, `draw()`.
- Tests in `test/toy-train/`: `layout.node.js` (400 seeds all close into a loop),
  `bot.node.js` (two laps and a stop on five seeds), `builder.node.js` (editing, switches,
  end-of-track stopping and save round-trips), `route.node.js` (cars through a rejoined track),
  `stations.node.js` / `stations.js` (stations on a grid, reached by track and saved/deleted),
  `builder.js` (real drag and switch input), `save.node.js`, `scene.js` (the
  picture matches the sim, and the real slider and brake drive it) and `views.js` (the
  riding views sit in the right vehicle, face the right way and follow it).
