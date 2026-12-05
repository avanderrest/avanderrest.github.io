# Reedwater: plan

Driftwood Lake and Willow Mere in one game, built 2026-12-04 from Amber's answers: Driftwood's
life on the shore (needs, foraging, the honesty stall, a home built tent to cabin, room by room)
by a lake as big as Willow Mere's, rowed the Willow Mere way, one oar at a time, with its litter
and its lost and tangled creatures. Willow Mere stays as it is; Driftwood Lake was replaced by
Reedwater outright the same day (her call): its folder, tests, poster and front-page card are gone
(it is in git history, commit c202fdd), and its saves are not carried across (a different world).

The one person is **Isla**, a young wild swimmer who left the city: a big oatmeal jumper, a rust
bobble hat, long auburn hair, green wellies, a sketchbook. (Her name and the game's name were my
calls.)

## The one loop

**Live on the south shore and build a home; then build a boat, row out, and look after the
lake.** Money still comes from the honesty stall by the path. The lake gives back salvage (glass,
nails, rope, planks) for tidying it, and it gives feelings for helping its creatures, nothing
more: Amber chose "just cosy, no reward" for the kindnesses.

Good feels like: a pink dawn, rowing home slow with three ducklings in the wake and a hedgehog
sitting up in the bow, two tins and a bottle rattling in the hold for the workbench.

## Amber's calls (2026-12-04)

- **A life sim on a big lake**, not a houseboat game and not a rowing game with a camp on the side.
- **A new third game**: Driftwood Lake and Willow Mere left alone. Later the same day: **replace
  Driftwood Lake with Reedwater**.
- **A new character: a young wild swimmer.**
- **Litter becomes materials**; helping animals is **just cosy, no reward**.
- **The boat is built later** (shore first, as in Driftwood Lake).
- **Tap-to-act on land** (the tap menu and queue; WASD walks); **rowing is direct**.
- Keep **day/night and weather**, **several shore spots only the boat reaches**, and **fishing from
  the boat**. The needs stay.

## Rules that are deliberate

- **The land** is 160 x 146 one-unit cells from the seed alone. The lake is Willow Mere's kind of
  shape (a wobbly ellipse, its radius wandering on harmonics 2-6) with bays round the north and the
  ends, two islands, and a channel that runs off the map at both ends, so the land is cut in two.
  `region` says which bit of land a cell is on: 1 the home shore (flooded from the camp), 2 the far
  shore, 3 an island. The camp, the house plot, the signal rock and the path are all on the home
  shore, so everything before the boat is reachable on foot.
- **The far shore** has the old boathouse (rummage once a day for scrap, rope, bottles, sometimes
  nails or a pane), an orchard gone wild, and a cove where flotsam washes up. Landing anywhere on
  it, and at each of those for the first time, is a toast, a moodlet and a journal tick.
- **Rowing is Willow Mere's**, in units (Willow Mere's px / 20): a stroke is 1.05 s, 0.42 s of pull
  shaped like half a sine; held, an oar keeps stroking; pressed again in the last 0.3 s before the
  catch it pulls 1.2x. Light forward drag (the glide), heavy sideways drag (the keel). A/← pulls the
  right-hand oar and brings her round to the left; W both; with W and A held the inside oar rests;
  S backs water. Banks and the dock bump, never stop. Flat out she does about 6 units a second
  (Isla walks at 4.4); one oar turns her about a radian in a second and a half.
- **In the boat** only what can be done sitting in it works (fish, eat, sketch, tie a bouquet, pick
  a lily alongside); anything else says "Step ashore first". Stepping ashore needs a cell she can
  stand on within 2 of the bow; the boat stays moored where she left it, and boarding reaches as far
  (4 from her middle). The hull is checked at four points along the keel (radius 0.95), so the drawn boat
  (3.6 long) never noses into the bank.
- **Litter** drifts (Willow Mere's wind and eddies; an eddy at each end of the channel turns it
  back). The boat sweeps up what passes under her into a hold of 8 (a tyre or a crate counts 2);
  it comes out as salvage when she steps ashore or comes slowly past the end of the dock. Litter
  within about 4 of a bank she can **swim out for** before there is a boat. Each dawn 2-4 new
  pieces wash in, up to 20 afloat. Salvage at the workbench: 2 scrap make 8 nails, 4 bottles a
  pane of glass, 6 reeds 2 rope; a bottle and a tin make a bottle lantern to sell.
- **The young** are collected, not handed over (Willow Mere's rule): one follows only a boat that
  waits beside it (within 4, under 1.5 u/s) for 1.2 s; rowing straight at them faster than 2.9
  startles them; a follower paddles at most 4.1, and left more than 6 behind for 2.5 s it is lost
  again where it stopped. Within 8 of its mother it swims the rest of the way. A brood home stays
  two days, then grows up; a new lost brood turns up some mornings.
- **Friends adrift** (a hedgehog on a log, a field mouse on a crate, a rabbit on a branch) hop
  aboard a boat that comes alongside gently, sit in the bow, and hop off near their home on the
  bank, which shows a little glowing ✦ while they are aboard. **Tangled birds** (coot, goose,
  heron) by the reeds: stop beside one and hold E (or the button) for 2.4 s. Progress stays when
  you let go.
- **Fishing from the boat**: the open lake (perch, roach, trout, pike), deep water over 7 from any
  bank (more pike, some golden carp), round the islands (the best carp). The shore and the dock are
  as in Driftwood Lake.
- **Sketching** is Isla's fun (Driftwood's ukulele): sitting with the sketchbook, a moodlet, no
  sellable picture, on purpose: Amber disliked Sims money loops like painting on repeat.
- Everything else (needs, mood and Inspired, sleep, the stall and its hikers, the laptop on the big
  rock, the mailbox, crops, hens, the house parts) is Driftwood Lake's, unchanged except the
  hammock (rope, not a tarp) and a tyre swing (a tyre, rope and wood).

## What the bot found (test/reedwater/bot.node.js)

Three seeds, three weeks each, rowing only through `row()` (steered by the sim's `pilot` along
`boatRoute`): the frame on day 3, the cabin day 7-8, the island day 11-12, the far shore and the
boathouse found; 41-45 bits of litter, 6-9 young home, 4-6 animals ferried, 3-4 birds freed in
11-13 outings (18-22 minutes of rowing); $370-400 at the stall; mood averages 75, nobody struggles,
passes out or gets stuck. The rooms do not all get finished in three weeks (Driftwood's bot did):
outings take game time (a real minute is two and a half game hours) and the stall earns about half
what Driftwood's does. That is probably right for a game with a second thing to do, but a player
who lives on the water will be poorer; worth watching.

## Art bible

- Driftwood Lake's: a perspective follow camera from above and behind (40 degree lens, drag to
  orbit, pinch or wheel to zoom), chunky low-poly, flat-shaded, everything baked per layer except
  what moves or glows (`userData.live`). The lake runs on past both ends of the map into the haze;
  the land beyond the map is four slabs that leave the channel open, with a ring of dark wood.
- **The lake's life** is drawn per frame from the sim (`syncLake` in `view.js`, models in
  `models.js`): litter is the only bright, saturated colour on the water (Willow Mere's rule);
  waterbirds face +z and are turned from the sim's angle; trust and untangling show as a ring that
  fills, turned to the camera.
- **The boat** is Driftwood's, at 1.25x. Each oar follows its own stroke (forward to the catch,
  back through the pull, feathered on the recovery), and Isla sits facing the stern with each arm
  on its oar.
- **Palette**: Driftwood's warm greens and teal water; the page paper a little greener; Isla in
  oatmeal, rust and bottle green.
- **Poster**: a pink dawn, the title in lake blue between bulrushes (`tools/posters/`).

## Open questions

- Swimming is only for washing, fun and litter by the bank; a real swim across to an island
  (cold, tiring, no pack) would suit her.
- The far shore cannot be built on (no rule against it, but the build menu places near Isla and
  everything wants the camp). A second camp there might be lovely.
- Fish from the boat is a menu or a button, not a cast you aim.
- Seasons, the lake freezing, hikers who come back: as in Driftwood Lake.

## Code layout

- `content.js`: Driftwood's data plus salvage items and crafts, the rope and the tyre swing, the
  litter, the young, friends and tangled birds, the far-shore spots, and the journal goals.
- `sim.js`: `createReedwater({ rnd, on })`: the land and the lake from the seed (`genTerrain`,
  `lakeGeo`), nature (`genNature`), the verb table and queue, rowing (`row`, `stepBoat`, `pilot`,
  `boatRoute`, `landing`, `ashore`), the lake's life (`genLake`, `lakeDawn`, `lakeStep`), the
  stall and hikers, the laptop, dawn, save and restore. No page access.
- `models.js`: every mesh, and `bake()`; Isla is `person({ isla: true })`.
- `view.js`: the scene, camera, picking and tap menu, panels, placing builds, light and weather,
  rowing input (keys, the on-screen oars, a held pointer), the boat bar, sound, saving
  (`reedwater-save-v1`), and `window.__reed` (also `__game`).
- three.js comes from the shared `../vendor/three/` (one copy for the whole site).
- Tests (`test/reedwater/`): `bot.node.js` (three weeks on three seeds, land and lake),
  `save.node.js` (a round trip, a seed is a place, a save made afloat comes back afloat and rows
  as the original), `scene.js` (the layers, the house, hikers, the windows at night), `rowing.js`
  (W, A and a held mouse row her through the page, the creatures are drawn, E lands her and the
  hold comes out as salvage), `oars.js` (the touch oars row, turn and back her and nothing sits
  under them).
