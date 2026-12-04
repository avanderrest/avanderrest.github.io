# Driftwood Lake: plan

A cosy one-person life sim in 3D, built 2026-12-04 from Amber's brief: the rags-to-home arc
she loves in The Sims (start broke, build a house room by room), without the grind she
dislikes (painting or freelancing on repeat, clubs playing the game for you). One person,
"cosy nomad vibes": Wes, a lanky, easy-going nomad with round glasses, a mustard beanie, a
scruffy beard, a flannel shirt, a ukulele and a laptop that only gets signal on the big
rock. The vibe she named is "American Arcadia's Trevor Hills meets hipster digital nomad".
Wes is an original character in that spirit, not a copy of anyone.

## The one loop

**Keep Wes's needs up, gather and make things, sell them at the honesty stall, and spend
the money and materials on the next piece of home.** Money comes in as a side effect of
living there: what he catches, forages, grows, cooks and makes goes on the stall by the
path, and the hikers who pass pay what they think fair.

Good feels like: a log cabin with a porch on day nine, a tomato bed and a pumpkin bed by
the tent where it all started, a campfire at golden hour, Wes strumming the ukulele while a
hiker leaves a note in the honesty box.

## Amber's calls (2026-12-04)

- **3D diorama**, three.js, everything modelled in code (no image files), like Hearthvale.
- **Stages, then rooms**: tent, then camp (fire, seat, stall, workbench, beds), then a cabin
  frame, then the cabin, then rooms one at a time (porch, kitchen, bathroom, bedroom, loft).
- **Needs Sims-like, gentle fail**: hunger, energy, hygiene, fun, social, comfort. Low needs
  make him slow and glum; empty energy means he nods off where he stands. Never death.
- **The stall's money comes from passing hikers**, pay-what-you-want: a nicer stall and
  better goods earn more; some leave notes, the odd one pays nothing.
- From the brief itself: fishing, planting, foraging from **actual plants** (bushes, trees,
  herbs, flowers you can see, not spots on the floor), cooking, chickens, a lake with an
  island, and a boat you build.

## Rules that are deliberate

- **The land** is 96 x 96 one-unit cells from the seed alone (`#seed=` links): a ragged lake
  with an island and open water round it, woods (pine, oak, birch) with clearings, a meadow,
  six apple trees, boulders, and a dirt path along the south that runs off both ends of the
  map. The camp and the house plot are kept clear and flattened.
- **Wes acts through a queue**, as a Sim does: tap a thing for its menu, pick, and he walks
  there and does it; up to five things queue up. WASD drops the queue and walks directly.
  Every target is checked for reachability with one flood fill before A* runs (the bot found
  the island's shore was "nearest" to a mid-lake click, unreachable, and A* then searched the
  whole map every frame).
- **Time**: 24 real seconds to an hour, a waking day about seven minutes; the night runs 14x
  while he sleeps. The weather is rolled at dawn: rain waters the beds, brings chanterelles
  and keeps hikers home.
- **Needs** fall by the hour (hunger 4.2, energy 4.8, hygiene 2.6, fun 3.4, social 2.4,
  comfort 2.8 awake). Mood is their weighted mean (food and energy count 1.3) plus moodlets
  (ate a proper meal, lovely view, slept in a real bed, stiff from the tent, soggy...). Mood
  sets his pace (0.75x to 1.25x on work and walking); at 72+ he is **Inspired** and what he
  cooks or makes is **fine**, worth 30% more (keys carry a trailing `*`).
- **Sleeping**: the tent restores 10 energy an hour (11 with a tarp, which also spares him
  the "stiff from the tent" moodlet), the cabin 13, the bedroom 14. Passing out restores 7 and
  costs comfort.
- **Foraging regrows**: brambles and raspberries 3 days, hazel 4, garlic, mint, flowers and
  reeds 2, apples 4. Sticks, pebbles and driftwood respawn each dawn up to a cap. Driftwood is
  the wood before there is an axe.
- **Fishing**: a bite comes after 2.4 to 9.6 real seconds; reel within 1.7 s. The shore gives
  perch and roach (trout at dawn and dusk), the dock adds pike, the boat more pike and trout,
  and the water round the island golden carp. Without the carbon rod a big one snaps the line
  more often than not.
- **The laptop** works only within reach of the big rock (or in the loft, once built). Orders
  come to the mailbox three hours later (next morning at 9 if that would be after 8pm).
- **The honesty stall** holds six kinds, five of each. A passing hiker stops with chance
  0.4 + appeal (sign, flowers, variety); takes one thing (35% two), cooked and crafted things
  first; pays value x their generosity (8% nothing, most 0.6 to 1.25, a fifth 1.3 to 2.0),
  plus a little for appeal. 18% leave a note (social and a moodlet when read), 5% a gift.
- **Builds**: camp things are placed anywhere (not on the path, the plot or the water); the
  stall must be by the path; the dock sticks straight out from the shore into open water;
  the boat is built beside the dock's end; house parts go on the plot in order. Anything
  with work hours is a site until Wes has put the hours in (energy and hygiene drain while
  he does).
- **Chickens**: a coop holds four hens (ordered on the laptop). A fed hen lays an egg each
  dawn; a little fuss once a day is good for fun and company.

## What the bot found (test/driftwood-lake/bot.node.js)

Three seeds, three weeks each: the frame on day 3 to 5, the cabin day 8 to 9, the island
day 12 to 13, every room by day 20 or 21; $560 to $790 earned at the stall; mood averages
67 to 72, never more than 5% of the time struggling, nobody passes out or gets stuck. Most
of the money is cooked fish: the bot cooks far more than it can sell, so the stall's limit
is hikers, not stock.

## Art bible

- **Projection**: a perspective follow camera from above and behind, 40 degree lens, drag to
  orbit, pinch or wheel to zoom.
- **Look**: chunky low-poly, flat-shaded, warm; vertex-coloured and baked per layer (trees,
  plants, builds, house), so 460 trees cost one draw call. Anything that moves or glows
  (flames, windows, the mail flag, oars) is `userData.live` and stays out of the bake.
- **Palette**: sun-dried meadow greens, a teal-grey lake, sand shores, log browns, a slate
  roof; Wes in red flannel, denim and a mustard beanie. The page is cream paper with a rust
  accent and Caveat for headings.
- **Light**: the day runs pink dawn, warm noon, golden hour at 18:30, a violet dusk, a blue
  night with fireflies; windows and the porch lantern glow after dark; rain greys it all.

## Open questions

- Seasons, and the lake freezing, are not in yet.
- Hikers do not remember Wes; regulars who come back would make the path friendlier.
- Indoors is not walkable: Wes goes in at the door and the action happens inside. A
  cut-away interior to furnish by hand would be the next big step for the house.
- Bought furniture (rug, lamp, armchair, record shelf, turntable) raises comfort and fun
  when relaxing but is not drawn yet.

## Code layout

- `content.js`: items and their worth, crops, wild plants, recipes, crafts, the shop, builds
  and the house slots, needs and moodlets, hikers' names, notes and chat, the journal goals.
- `sim.js`: `createDriftwood({ rnd, on })`: the land from the seed, things, the verb table
  (each verb's reach, can, duration, need rates, start/tick/done), the queue, fishing,
  hikers and the stall, the laptop and mailbox, dawn, save and restore. No page access.
- `models.js`: every mesh, and `bake()`.
- `view.js`: the scene, camera, picking and tap menu, panels, placing builds, light and
  weather, sound, saving (`driftwood-lake-save-v1`), and `window.__lake` (also `__game`).
- `vendor/three/`: the same three.js as Hearthvale's.
