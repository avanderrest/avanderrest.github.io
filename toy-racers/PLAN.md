# Toy Racers: plan

Five toy cars racing round circuits laid out in the clutter all over the house: the
workbench, the bathroom floor, the bedroom rug, the potting bench, the Christmas table,
the cutting mat and the kitchen counter. In 3D, with a chase camera behind your car.

## The one loop

**Drive a lap, then drive it better.** Three laps against four rivals, slipstream to pass,
a lap record per track to beat.

Good feels like: a slide round the mug that comes out pointing straight down the ruler.

## Rules that are deliberate (Amber's calls, see the Toy Racers notes)

- A follow camera, zoomed in so you only see part of the track; props are spread along
  the lap where you drive past them, not heaped in the infield.
- One theme per track, off her plates. Physics never varies by theme: tubing, steel rule,
  ramp and boost behave the same everywhere and are only drawn differently.
- Every car is the same toy; the drivers differ, and the AI's skill does the separating.
- A plain driver has to be able to finish in the pack without fighting the wheel
  (`fairness.js`: at most 15% of the lap at full lock, 8% off the track, 24 steering
  reversals a minute). Where a layout favours the AI's braking, the track's `pace` slows
  its rivals a touch (bedroom 0.95, bath 0.96, the rest but Tinsel Run 0.98, after the slopes
  and the two-circle cars went in) so the field is even from track to track. Rebalance by running
  the plain driver over 60 seeds in Node, not by rerolling the page case.
- **Height** (2026-12-04, her ask: "you can have elevation in the track with supports under
  it"; the jumps used to launch off flat floor). A node's fifth figure is its height; the
  track eases between them. A slope pulls along the track (`SLOPE_G`), a ramp throws a car off
  its lip (the samples just past its crest), raised track is walled all along and the walls
  stop a car coming down beside them, and a car below a raised stretch is under it, not on it.
  Every map but the start straight has some: ramps on Workbench, Rug and Long Rule (on the
  floppies, the book, the tape roll), the trays on Bake Day, the dip in the Bath, the
  guttering on the Bench, the climb and the slide down the foil on Tinsel Run.
- **Props never stand on the track** (my call, 2026-12-04, as she asked for one either way:
  "if they do they need collision"). Every prop with a model is solid if it is at least
  `PROP_SOLID` tall, as a row of circles down its long side (`PROP_KINDS` in sim.js: length,
  width, height, angle), and a car passes over anything lower than itself. The only things
  under the track are what a ramp rests on and the posts, solid only from the floor.
  `height.node.js` checks both.
- **Nothing passes through anything** (her report, 2026-12-04: a poker chip flickering through
  another). Props laid across another rest on it (`propPoses`: a long one leans with one end
  on the floor, a short one sits on top), and physics and models share that pose. A car is two
  circles down its length for hits (it was one 17-unit circle, so cars sank 12 into each other
  nose to tail), walls allow for the car's angle, they hold a car in the air over raised track
  too, and a barrier's ends taper. No two faces of a model share a plane. `clipping.node.js`.
- The handling lessons, each of which looked fine in a screenshot: no corner tighter than
  1.6x the track's half-width; a wall corrects only the normal component; grip scrubs the
  sideways component rather than turning a crash into speed; the AI looks ahead about
  braking distance (~120 units), not a quarter of a lap.

## Art bible

- **3D since 2026-12-04** (her "make toy racers 3D"): a three.js scene (`view3d.js`) with a
  chase camera behind and above your car that swoops down from a tilted view of the whole
  desk over the countdown. It is the only view: the flat top-down desk (`?2d`) was removed,
  with the cut PNGs of every prop that is now a model (see `ASSETS.md`).
- **What is flat and what stands up:** two bakes at 1.6 pixels per unit, both lit by the
  theme's lamp: the floor (ground and the flat things: spills, cards, suds, packets) laid flat,
  and the track (toy track, puddles, start line) on a ribbon at the track's own height, with a
  deck, skirts and posts where it is raised. Every prop in `PROP_KINDS` is a low-poly model in
  `models.js` (flat shading, few sides), built to its collision footprint so what you hit is
  what you see; cars, gantries and baubles too. The tubing gets clear walls; on a toy track,
  and wherever it is raised, steel barriers. Shadows are real, from a sun placed by `light`.
- **Pressing Go** shows a spinner while the theme's art arrives, the floor is baked and the
  scene compiles and draws once; only then does the countdown start (it used to freeze
  mid-count while that happened).
- **The floor:** a 2400x1500 desk, each theme's ground photo stretched over it.
- **Materials:** Amber's plates per theme (`images/minigames/toy-racers/reference/`), cut
  by `notes/toy-racers-assets/cut_themes.py`; the desk's sheet is background-removed, the
  themed ones are not (border-flood cutting). See `ASSETS.md`.
- **The toy track** (2026-10-16, off her neon mockups): the whole lap is a plastic toy
  track drawn in code, different per map (`THEMES[x].road`): its plastic, slots or lane
  paint, and neon strips, striped kerbs or fairy lights along the edges. Her call: every
  piece uses the map's road, with what the piece does shown on top (walls as crash
  barriers, the fast strip as a streaked glossy lane, ramp chevrons, and the boost effects
  such as the rainbow kept over it). Only drawn; the physics of each surface is unchanged. Each theme's `light` bakes
  a lamp pool and shade over the floor and the track. Steel gantries (models) stand over the
  start (its lights follow the countdown) and the head of the boost strip.
- **Still wanted from her:** a plan-view car sheet, driver portraits, toy grandstands
  (prompts in `notes/gemini-prompts/Toy racers art prompts.txt`).
- **Baking:** the floor and the track pictures are baked once a race loads (and again when
  the theme's art lands); skid marks go into a layer of their own that the scene lays over
  the floor and the track.
- **Cars:** one low-poly toy shape in five colours (`models.js`), a marker over each rival.

## Open questions

- None from the bot: the plain driver finishes every track (P1 to P3 on seed 5) and
  every race is counted.

## Code

- `sim.js`: `createRacers({ save, rnd, on })`: constants, surfaces, the seven tracks and
  their themes as data, `buildTrack`, `layOut` and `setupRace`, the physics (`stepCar`,
  props, other cars, slipstream), laps and standings, the AI, the key map (`keys`) the
  page writes into, particles, skid-mark timing, `endRace` and `tick(dt)`. `readSave()`
  for the save. No page access.
- `view3d.js`: the 3D scene over the bake: the floor, walls, stood-up props, car models,
  particles, the start lights and the chase camera; `world3d` on the debug handle.
- `models.js`: the toy car, the gantry, the bauble and every prop, low poly, from three.js
  primitives.
  three.js r186 is vendored in `vendor/three/`.
- `view.js`: loading a theme's art, baking the floor and track pictures for the scene, the
  swoop (`cam.k`, 0 the whole desk to 1 the chase), skid marks, the vignette and corner map
  on the `#desk` canvas over the WebGL one, the HUD and minimap, the countdown, results,
  menu, touch pads, audio, and the save (`toy-racers-save-v2`). It makes the scene at boot;
  without WebGL the page says so.
- Debug handle `window.__toyRacers` (also `window.__game`), with the sim as
  `__toyRacers.sim`; `__toyRacers.seedDice(n)` pins the dice.
- Tests: in Node on `sim.js`, `bot.node.js` (every track, a race to the flag), `save.node.js`,
  `circuit.node.js` (corners, props, room to pass, the field finishes), `fairness.node.js`
  (the plain driver), `height.node.js` and `clipping.node.js`; in the page, `driving.js`
  (real keys reach the car), `camera.js` (the chase keeps your car on screen over a stretch
  of driving), `three-d.js` (models, lights, pixels) and `touch-controls.js`.
