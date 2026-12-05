# Donut Works: plan

A small donut factory, a little 3D diorama you look down into. Lay machines and belts, dough
goes in one end and money comes out the other. Animal customers bring the orders, the orders
earn stars, the stars bring deliveries of new things to put on a donut, and the kitchen
grows wherever you pay to build more floor.

## The one loop

**Build a line, watch it run, see what it is short of, change one thing.** The fryer is
slow, so a cooling rack beside it or a second fryer helps; a recipe needs a glazer *and* a
topper; two toppings means two toppers in a row; two lines that have to cross get a bridge.
The satisfaction is a line that runs clean, and the comedy is what the customers say about a
donut with a whole pickle on it.

What good feels like: placing a machine shows exactly where it will push (a chute and an
arrow), a jam shows a red badge that says *why* on hover, and every sale floats its price and
a quip. Nothing should ever be stuck without the game saying so.

## Rules that are deliberate

- Placing anything over an occupied tile replaces it, with the same half refund as a
  take-back. Painting a belt run never swallows a machine or a ramp.
- Selling is the hatch, a two-slot opening on any outside edge of the floor (`hatch` is
  `{ c, r, d }`, d the way a belt leaves through it): a belt run off the floor through one of
  its slots sells. Drag it to another wall (`hatchNear`, `placeHatch`); the shop and its
  customers stand outside it and move with it. A Boxing Station sells the same from anywhere
  for its £1 placing price only (Amber: no charge per box).
- No splitter or joiner (Amber, 2026-10-08: "it can be handled through the placement of the
  conveyers"). Belt shapes come from neighbours (`shapeOf`): a belt with belts leading away
  off its side forks, one fed from a side as well as from behind merges, one fed only from
  its side bends.
- **Bridges** (2026-12-03, Amber: crossings only, no floors or lifts): two ramps facing the
  same way, the second within `BRIDGE_GAP` (4) tiles of the first. The first goes up, the
  second down (`rampLiftAt` decides when it is put down); the up ramp's items ride over the
  tiles between, whatever is on them. Ramps only take things from behind. A lone up ramp is a
  hard stop that says so.
- **Floor** (Amber, 2026-12-03, replacing the rooms she had first: "a tool to click and drag
  to build... expensive... it just expands the same room"): the Build floor tool drags out a
  rectangle; the new tiles must touch the floor, cost `FLOOR_COST` (£3) each, and may not
  cover the `SHOP_DEPTH` tiles kept clear in front of the hatch. It is the same kitchen, the
  same terracotta, and the walls move out. The kitchen stays columns 0-11, rows 0-7, and the
  floor grows into negative rows and columns as readily, so old saves and the tests'
  coordinates never move. A save from the rooms' day gets its open rooms as floor.
- **Shelves** (Amber: "ingredients and appliances still unlock over time", then "make them
  unlockable types of shelves that unlocks the ingredients and then auto restocks"): orders
  unlock things as before, and the stars make shelves buildable (`SHELVES`): the Larder Shelf
  at ★9, the Chocolate Cabinet at ★21, the Cold Cabinet at ★33, each with its helper. Building
  the first of a kind puts its ingredients in the cupboard. A shelf holds `SHELF_CAP` (12)
  portions and every glaze, filling or topping off it takes one (any shelf of that kind
  anywhere on the floor); it restocks itself one every `SHELF_RESTOCK` (1.5s). A machine that
  finds every shelf of its kind bare holds its donut and says what it needs, so a busy line
  wants a second shelf. The kitchen's own ingredients never run out.
- **Stars**: three for every filled order (`REP_PER_ORDER`), one for the first sale to each
  regular. Never spent.
- **Customers** (Amber: animals allowed, still no bakers): every order is an animal at the
  counter with a slip (`LEVELS[].animal`). Between orders a regular comes in for a favourite
  (`ANIMALS[].likes`): it pays double for 90 seconds, the specials board of old. The endless
  standing orders went; past the thirteenth, each order wants something off a shelf, and the last is The
  Grand Opening. After that the regulars keep coming.
- **Helpers** (Amber: add-on modules, not tune-ups): a helper stands on a tile beside its
  machine and takes a third off its time (`MODULE_BOOST`), two at most; one standing between
  two machines helps both. They take nothing in; a belt into one is a hard stop. Tune-ups were
  removed on 2026-12-03 and old saves get what they cost back in full.
- A second fry chars a donut; a second filling or topping pass only nudges the price
  (`DOUBLE_PASS`). Below `CASH_FLOOR` (-£3) the mixer stops.

## Art bible

- **Projection:** a three.js perspective camera (30° lens, for the miniature look) about 55°
  up, from the south to start, turning in quarter steps (Q/E). **Top** (T) looks straight
  down for reading a busy line; a right-drag tilts anywhere from 25° to straight down (Amber,
  2026-12-03), and a right-click that does not move is still a take-back. On touch
  (2026-12-04): two fingers sliding up or down together tilt (as in a maps app), anything
  else two fingers do pinches and pans; a tap on a recipe shows it; turning and taking back
  are the bench's buttons, and the hints say tap instead of keys whenever the device has a
  touch screen at all. A phone on its side (under 520px tall) keeps the whole screen for the
  room: one HUD row, the build panel under it, no zoom buttons when there is pinch. A phone
  upright puts the regular's card in a one-line strip under the floor, not over the shop. The sun stays fixed
  over the building: following the camera made shadow edges crawl as you panned. Zoom is a share of the distance that fits the floor and
  the shop into what the floating panels leave of the canvas (`fitFor`).
- **Keep it low:** what killed the isometric version (2026-10-02..08) was tall sprites hiding
  the tiles behind them. Machine bodies are a third of a tile high, outside walls a quarter,
  Nothing stands higher than a bridge deck.
- **Show the work:** each machine shows what it is doing on its top: dough rising in the
  mixer bowl, the cutter coming down, bubbles in the oil, the glaze bath in its flavour, the
  topping in the glass hopper, the piping bag in the filling's colour. The body never turns,
  so the light stays put; the sage chute and its arrow turn.
- **Palette:** `PAL` and `BODY` in `models.js`, cream enamel, sage rails, timber, rose; each
  terracotta floor, one quarry tile a game tile. `style.css`
  `:root` for the chrome. Two blurred CSS bands top and bottom give the tilt-shift feel.
- **Type:** Nunito for the interface, Patrick Hand for tags, cards and quips. Every word on
  the floor is DOM in `#labels`, not a texture, so it stays crisp.
- **Pictures:** only Amber's donut and topping pictures (`images/d`, `images/t`). Toppings
  stand on the 3D donuts as sprites painted from them (`paint.js`); the recipe book draws the
  flat donuts. Everything else is built from boxes, cylinders and spheres in `models.js`.
- **Animals:** storybook, standing on their back legs, about two-thirds of a tile tall,
  built from spheres and cones (`LOOKS` in `models.js`). The one with the order holds a slip.

## Open questions

- Each machine keeps a 30s moving share of working / waiting / backed up (`usage()`), shown on
  its bench, and `slowest()` tags the machine holding the line up. Playtest whether that tag
  gets noticed, and whether it makes the hints about the fryer redundant.
- The default view looks at the bridge's length when it runs towards the camera; turned, it
  reads. Watch whether players find the turn buttons.
- Shelves: 12 portions, one back every 1.5s, so one shelf keeps about one topper or glazer
  going. Playtest whether running out is a fun nudge to build a second or just a nuisance.
- Floor is £3 a tile. Playtest whether that is expensive enough to make it a decision but
  not so dear that nobody builds before the late orders.

## Code

- `sim.js`: the factory (`createFactory({ saved, rnd, on })`), floor, ramps, helpers,
  customers; no page access.
- `models.js`: every mesh. `paint.js`: Amber's pictures on 2D canvases.
- `view.js`: the scene, camera, picking, labels, panels, bench and input.
- three.js r186 comes from the shared `../vendor/three/` (one copy for the whole site).
- Save key `donut-works-save-v4` (carries v3, v2, v1); the save's own `v: 3` carries the built floor.
- Debug handle `window.__donut` (also `window.__game`): `place`, `belt`, `ramp`, `knock`,
  `floor(c0, r0, c1, r1)`, `turn`, `topDown`, `tilt(deg)`, `look(zoom, x, z)`, `draw`, `scene()`, `worldToClient`, `pickAt`.
- Tests: `bot.node.js`, `save.node.js`, `shop.node.js`, `slowest.node.js` and `rooms.node.js`
  (floor, bridges, helpers, regulars, shelves and restocking, old saves) in Node; `levels.js`, `line.js` and `look.js`
  (pictures, picking from three views, scene against grid, pixels, new floor, hatch, tilt) in the page.
