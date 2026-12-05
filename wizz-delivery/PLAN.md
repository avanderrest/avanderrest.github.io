# Wizz Delivery: plan

A food-courier shift, after Crazy Taxi and the delivery apps. Drive a car round a small
keep-left town, take orders off the restaurants' boards, pick up, drop off, and chase tips
before the countdowns run you over. Five minutes a shift.

## The one loop

**Pick an order, drive it, get there before the clock.** An order's clock starts at the
pickup. Get it to the door in the first 60% of its limit for the fare and a tip, inside
the limit for the fare, after it for less and less of the fare (a fine past twice the limit),
and a fifth more for any drop made with another order still in the bag. The town has traffic that keeps left, gives
way, goes round the roundabouts and stops at the lights, and you share the road with it.

Good feels like: a fast drop-off, a tip, and the next order already on the board round
the corner.

## Rules that are deliberate

- **Stacking pays** (2026-10-14). It used to lose money: a late order paid nothing and was
  fined a third of its fare, so the bot ended a shift about +£106 carrying one, +£8 two and
  -£36 three. Now a drop made with another order still in the bag earns 20% of its fare on
  top, a late order pays a share of its fare falling to nothing at twice the limit (fined only
  after that), and limits are 3 s + 1.5 s a tile. Same bot, four shifts: £219 / £283 / £314
  carrying one / two / three, as long as the extra orders go the same way.
- **The car steers like a car** (2026-12-03, when the town went 3D and the old steering
  "felt weird"): the keys turn the wheels, which ease to full lock in about a sixth of a
  second, and the car turns in proportion to its speed. One turning circle at any speed
  (about half a tile), no turning on the spot, and the nose swings the other way in
  reverse. It used to spin at a rate of its own that grew the longer a key was held.
- **Only driving into a car slows you** (2026-12-03, her report: "if another car drives
  into you, you suddenly go really slow"). On contact, whoever is closing faster did the
  hitting; only if that is you is your speed cut, and fined once. A car that runs into your
  side or your back leaves you alone. Behind a car going your way you ease down to its pace
  (braking, not snapping); a car crossing your nose or coming at you no longer caps you,
  where any car close ahead used to drop you to a crawl.
- Everybody drives at one speed, you included; E takes you a level over the traffic until
  you slow back down, Q a level under.
- You are never held at a red, only fined for running one. Amber is a warning.
- Paused, the shift stands still: the shift has its own clock (`G.ms`), which drives the
  order deadlines and the signals, so nothing runs on while you are away.
- The board leans towards the restaurant nearest you, so it is rarely bare.
- One fixed town (`MAPS.town`); there is no seed to share. A level made in the editor is
  data rather than a seed, and travels in the URL.
- A house need not stand on the pavement. An off-pavement house keeps its address but
  its door becomes the nearest road tile: the pin, the route and the drop all move
  there, so a cottage in the middle of a field is still a delivery.
- An editor-drawn straight road is tarmac for its whole length. A two-point road used
  to be sampled only at its ends, so the middle was paint over grass; the curve
  sampler now walks the segment. Traffic uses any non-minor road, so a new main road
  or street brings cars with it; an estate lane is drawn but kept clear of them.
- Controls: WASD/arrows drive, Q/E a speed level down/up, C the camera, P/Esc pause. On
  any touch screen (`.has-touch`: `any-pointer: coarse`, or the first finger or pen on the
  glass, so a Surface with its keyboard on counts) an on-screen pad shows, split: steering
  and the speed buttons under the left thumb, brake and gas under the right (on a phone
  held upright the speed buttons go under the steering). Each finger holds whichever pad
  it is over, so a thumb can roll from left to right without lifting; lifting, a cancelled
  touch or the page losing focus lets go (`touch-slide.js`). Pads keep clear of a notch.
  On a phone held upright the minimap takes the top-right corner and the next-drop flag hangs
  under it, so a long street name can never run into the map.

## Art bible

- **The town is 3D, and only 3D** (built 2026-11-15 behind `?3d`; the only view since
  2026-12-03; the painted top-down town that `?2d` still opened for the tests was deleted
  2026-12-05, with the sprites only it used): Kenney's CC0
  city and car kits (see ASSETS.md) stood on a ground that `bakeGround()` lays
  flat as one picture. **2D art only where it is flat**: the bake is tarmac, kerbs, lines,
  paving, ponds and smooth lawn. Her back-garden plots are gone from it (her call,
  2026-12-03), and her painted grounds, which have swings, crops, a net and a memorial
  drawn on, become a plain floor painted in code (`drawFeatureFloors()`) with those
  things standing on it as models built from primitives. The painted roundabout picture is
  left out too, since its tree is a model. Pins, bubbles, the route and the minimap stay 2D:
  they are markers, not things in the town.
- **HUD:** warm brown wood and cream card; Sour Gummy for signs, Nunito for text.
- **After her mock-up** (`images/minigames/new/Gemini_Generated_Image_i5o4mfi5o4mfi5o4.jpg`,
  2026-10-14): yellow centre dashes and a white edge line inside each kerb; every restaurant
  has her orange pin with its dish and its name in white over it, the offer bubble beside the
  pin; the drop you are following gets a red crosshair. Not taken from the mock-up: lane arrows.
- **Between the roads** (`outskirts.js`, 3D only): a band of back gardens behind every
  house (mown stripes, a patio, a shed or greenhouse or flowers, a fence or hedge where
  they end, low fences between neighbours), and in the middle of each block lawn, meadow
  or copse as a smooth noise has it.
- **Past the map's edge** (same file): every road that leaves the map runs on as a country
  lane past a last few cottages, its paving narrowing into a verge, and joins a ring of
  lanes nine tiles out; about half carry on to an outer ring at thirty, with spokes
  between and lanes on out into the haze, so every road leads back to another. Fields in
  a patchwork (pasture with sheep, hay, wheat with bales, plough, rape, woods), hedgerows
  with trees, farms with barns. Scenery only: the sim, the player and the traffic keep to
  the map, so a car leaving by a road still vanishes at the edge. Houses keep their kit shapes but take one of seven roof-and-wall coats.
  The sun is warm and from the upper left, with real shadows; a pale sky fog hides the
  world's edge. Two cameras: **Above** (high, looking a little forward) and **Behind** the car (C or
  the button). Pins, bubbles and the drop crosshair are painted on a 2D canvas over the
  WebGL one, at the points the 3D camera projects to; the route is a ribbon in the scene.
  The shift's clock waits until the models are in ("Building the town…"); if WebGL will not
  start, a toast says so and there is no town to drive.

## Open questions

- From the bot: carrying two orders going the same way out-earns one at a time, but one
  shift swings by +-£80 with the dice. Over thirty seeds on 2026-12-03, after the steering
  and bump changes: £265 a shift carrying two against £210 carrying one (before them, £284
  against £222). `bot.node.js` compares four seeds; its margin there is thin (£206 against
  £197), so a later change may flip it on noise alone: survey more seeds before reading it
  as a real regression.
- The route cache was keyed on the order but not its destination, so picking up without
  leaving the tile kept the path to the restaurant: the arrow, and the bot, aimed into the
  building (fixed 2026-12-03).
- 3D: about 400 draw calls and 340k triangles in view; headless (software GL) gives 12-24
  fps, a real GPU should be well over 60, but it is untested on her Surface.

## Code

- `sim.js`: `createWizz({ rnd, on, map })`: the town, lanes, junctions and signals, traffic,
  the car, orders and the shift clock. No page access. `wz.step(dt)` runs it; `wz.input`
  is what the driver is pressing; `wz.G` is the shift. Without `map` it builds Wizzby;
  with one it builds that level (see `level.js`).
- `view.js`: the baked street surface (`bakeGround()`: tarmac, kerbs and lines as curves,
  lawn, the ponds and green, the courts' floors, stop lines), the lot plan, props and kerb
  offsets view3d.js stands things on, the pins and bubbles over the 3D canvas, the minimap,
  the order board and bag, keys and the touch pad, toasts, the summary, and the save (`dash-save-v1`: best shift and
  tallies only). `?level=draft` or `?level=<base64>` plays a level of your own, and falls
  back to Wizzby if the level is not complete.
- `level.js`: a level as data — roads, grounds, buildings, trees, delivery houses,
  restaurants and the start — plus validation, the URL-safe base64 link, the
  localStorage draft (`wizz-level-draft-v1`) and the shelf of named maps
  (`wizz-levels-v1`).
- `town-level.js`: Wizzby as an editable level. Built from the real sim once, so the
  map the editor opens on is the map the game plays, tile for tile.
- `editor.html` / `editor.js` / `editor.css`: the level editor. It opens on the town
  you are driving (the game's link says `?level=town`), with a picker for the maps on
  the shelf, and the sprite you are about to place follows the pointer. Drag roads,
  parks, ponds, car parks and painted grounds; click houses, buildings, trees, bushes,
  restaurants, lights, roundabouts and the start. Road is its own tool with width, a
  traffic-free estate-lane option, and ends that snap to corners already drawn; the
  wide main road paints a double centre line, so it reads apart from a street. Path
  lays the footpaths (like the one down to the duck pond), and the green, tennis
  court, allotments and playground are each their own tool rather than a dropdown.
  It rebuilds the real sim on every edit, so an invalid house or restaurant is caught
  before Play. The camera is bounded by the roads' own extent, not the 50x34 grid, and
  the map has no drawn border. The top bar's Share menu holds Share link (the Web Share
  API where it exists, a copied link where it does not), Copy link, Download, Open and
  Delete; the tool palette keeps to tools.
- `outskirts.js`: the gardens and copses in the blocks, and the country round the town,
  built once by `view3d.js` (`surroundings()` -> `fillBlocks`, `paintBlocks`, `buildCountry`).
- `view3d.js`: the 3D town, always loaded by `view.js`. `createWorld3d()` builds the
  scene from the sim and view.js's own lot plan, props and kerb offsets, and returns
  `render(dt, focus, now)`, `project(x, height, y)` and the camera switch. The camera choice is
  saved under `wizz-camera-v1`.
- Debug handle `window.__wizz` (also `window.__game`); `__wizz.world3d()` is the 3D town.
- Tests: in Node on `sim.js`, `bot.node.js` (full shifts driven through the real car),
  `save.node.js` (the shift's lifecycle and the pause), `custom.node.js` (a level
  round-trips through the share link and drives), `bump.node.js`, and the town and traffic
  cases that used to run in the painted page under `?2d` (moved 2026-12-05, since they read
  the rules and not the screen): `maps` (one road network, roundabout laps, signal phasing,
  keeping left), `route`, `pace`, `signals`, `swerve`, `junctions`, `giveway`, the traffic
  ones over three sets of dice at 60 steps a second. In the page: `three-d.js` (the models,
  pixels, pins, the camera), `city.js` (marker art, trees, estate roads, the hash),
  `keys.js`, `touch-controls.js` and `touch-slide.js`.
