# Toy Train: plan

A cosy 3D toy train to drive round a layout on a table. three.js, every model built in
code. This page describes the first slice, which is all that is built: one loop of track
and one train that drives. Points, stations and cargo are the plan (see `ideas/for later`)
and are not started.

## The one loop

**Open the throttle, watch it go round, bring it to a stand where you meant to.** Today
that is all: a slider for the throttle, a brake to hold, a whistle. The train takes about
three seconds to get up to speed and six to coast to rest, so stopping at a chosen spot
takes a little judgement, which is what stations will ask for.

Good feels like: a toy you leave running in the corner of the screen, and can stop on a
sixpence when you want to.

## Rules that are deliberate

- **The layout is the seed.** `#seed=123` in the address is the table you are looking at;
  New layout picks another. The track has its own dice (`streamFor(seed, 'track')`) and the
  scenery its own, so one can change without reshuffling the other.
- **The track is a graph**, though today it is one loop: pieces are straights and quarter
  curves of one radius, each naming what follows and what came before. A position is
  `{ piece, d }`. Points will be a piece with two ways on; nothing else in the sim should
  need to change shape for them.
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
  (`toy-train-save-v1`). It always comes back at rest with the throttle shut. A save from
  another layout is ignored.
- Top speed is 7 units a second; the dial calls that 42 mph.
- **Three views** (2026-11-15, Amber's ask): Table, Driver and Passenger, on the buttons
  top right or V. Driver is you driving the train: the eye is up beside the cab roof on
  the side facing the middle of the loop, looking along the boiler past the chimney at
  the line ahead. Passenger is a window seat in the first carriage, looking out towards
  the middle of the loop. In both, a drag looks round from the seat and the driving
  controls work as ever. Table comes back to where the camera was left.

## Art bible

- **Projection:** a real 3D scene, perspective camera at 38 degrees, orbiting the middle
  of the table. Drag turns it, pinch or wheel zooms; it cannot go under the table.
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
  a tree 2 to 3.5 tall, a house 1.9 wide.
- **Palette** (`PAL` in `models.js`): bottle-green engine with red wheels, brass trim and
  a cream roof; terracotta and mustard carriages; pale ballast, brown sleepers, grey
  rails; a soft green mat on a honey-wood table in a peach room.
- **Light:** one warm sun with soft-edged shadows and a hemisphere fill; the floor fades
  into the background with fog, so there is no horizon.
- **Motion:** wheels turn with distance run, the coupling rods go round with the driving
  wheels, steam is boxes that tumble, swell and fade.
- **Briefing a new model:** say what toy it is, its size in rail gauges, and which PAL
  colours it wears. If it needs a new colour, add one to PAL rather than a literal.
- Blender scripts and AI mesh generators are a later experiment. Not started.

## Open questions

- **Reversing.** Stations and cargo may want the train to back up. The sim's walk along
  the track already goes both ways; the throttle would need a direction.
- **Carriages through points.** The carriages find their place by walking back from the
  nose along the first way at every joint. Once a joint has two ways they must follow the
  way the nose actually came, so the train will need to remember its path.
- The driver's eye is above the cab, not in it: the cab is a solid block with no inside.
  A modelled cab interior (and a carriage interior for the passenger) would be the next
  step if the views want to feel more enclosed.
- The controls card covers the near edge of the table on a short, wide window.
- From the bot: two laps at full throttle take 24 to 37 s depending on the loop; braking
  from top speed takes 0.8 s (about 3 units), coasting 6.3 s. Vehicles sit at 0.933 of
  their straight-line spacing on a curve, which is the corner being cut, not a fault.

## Code

- `sim.js`: `buildLayout(seed)` (track pieces, table size, scenery), `poseOn`, `along`,
  and `createTrain({ seed, saved, on })`: `setThrottle`, `setBrake`, `whistle`,
  `step(dt)`, `cars()`, `save()`. No page access. Events: `chuff`, `whistle`, `lap`, `stop`.
- `models.js`: every mesh. Imports three.js, so the page only.
- `view.js`: the scene, lights and camera, steam, sound, the controls and keys, the save.
- `vendor/three/`: Toy Train's own copy of three.js r186 and `OrbitControls`.
- Debug handle `window.__train` (also `window.__game`): `sim`, `S`, `layout`, `cars`,
  `three`, `view`, `setView(name)`, `setThrottle`, `brake`, `build(seed)`, `draw()`.
- Tests in `test/toy-train/`: `layout.node.js` (400 seeds all close into a loop),
  `bot.node.js` (two laps and a stop on five seeds), `save.node.js`, `scene.js` (the
  picture matches the sim, and the real slider and brake drive it) and `views.js` (the
  riding views sit in the right vehicle, face the right way and follow it).
