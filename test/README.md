# Tests

Local only. Nothing here is deployed, and the site itself still has no build step and no
runtime dependencies — this drives the real pages in a headless browser and asks them
questions, and runs each split game's rules (`sim.js`) straight in Node. Test-time npm
dependencies belong in `package.json` as `devDependencies`.

```sh
node test/run.js hearthvale          # every case for hearthvale, then screenshots
node test/run.js hearthvale scene    # just test/hearthvale/scene.js
node test/run.js hearthvale bot      # just test/hearthvale/bot.node.js
node test/run.js hearthvale --no-shots
node test/run.js hearthvale --sound  # let audio play (tests are silent by default)
node test/run.js --shots          # screenshots only, every project
node test/run.js                   # everything, every project
```

Needs Node and Chrome or Edge installed, and nothing else. The runner serves the repo on
a free port, starts its own private browser profile (and deletes it again on the way out,
with anything a killed run left behind swept at startup), and exits non-zero if any case
fails or the page logs an error. On a failure it also prints the game's `__game.text()`, if it
has one: a line of state is often enough to see what went wrong.

## Layout

One folder per project, named after its folder in the repo. `test/hearthvale/` runs against
`/hearthvale/`. Add a project by making `test/<slug>/` and dropping a case in it. A folder
whose name starts with `_` is not a suite and is skipped.

Before writing a case from scratch, look in [`_salvage/`](_salvage/README.md) — it holds
the playtests that used to live in session scratchpads, for thirteen projects. None of it
has been run since, and most of it is standalone Chrome drivers rather than cases, but the
assertions in them are worth lifting.

A case is a plain script evaluated inside the page. It ends by returning a verdict:

```js
const H = window.__hearthvale;   // whatever debug handle that game exposes
// ...drive the game...
return JSON.stringify({ pass: true, detail: 'what it saw, pass or fail' });
```

`detail` is always printed, so make it say the numbers. A passing test that prints
`20/20 workable; tightest was reach=81` tells you how close to the edge you are; one that
prints `ok` tells you nothing.

A case named `*.node.js` runs in Node instead, as an ES module whose default export returns
`{ pass, detail }`. It imports the game's `sim.js` and drives it directly, with seeded dice
and no page, so a whole run takes a second or two. Every split project has two (Image
Studio, which is not split, has a `bot.node.js` that loads its scripts into a `vm`
sandbox instead):

- **`bot.node.js`** — a bot plays whole runs through the real verbs (the same ones the
  buttons call), on a few seeds, and the case checks the run ends somewhere sensible: the
  village grows, the shift makes money, the coast is walked six chapters. The bots are
  deterministic (seeded dice, no wall clock), so a failure repeats exactly. Their numbers
  are often findings in their own right, and go in the game's `PLAN.md`.
- **`save.node.js`** — save, restore into a fresh sim, save again: identical; both then
  run on alike under the same dice; and for generated worlds, one seed is one world and
  another seed is not.

After the cases, the runner opens the page fresh (storage cleared, a first visit) and saves
`test/_shots/<slug>/desktop.png` and `phone.png` (gitignored), and runs a built-in `phone`
case: no sideways scroll at 390px. Then it does the same with touch on at 820x1180 (an iPad
upright) and 1368x912 (a Surface Pro on its side), saving `tablet.png` and
`tablet-wide.png`, and runs built-in `tablet` and `tablet-wide` cases: every visible
control at least 40px. Last, a phone on its side (844x390, touch on) saves `landscape.png`
and runs a built-in `landscape` case: both checks at once, no sideways scroll and every
control at least 40px. A page that grows a target invisibly (a `::before` past its edges)
sets `--touch-hit: <px>` on it so the check counts that. Look at the shots after changing
anything visible.

While the cases and the tablet passes run, the runner also watches every `drawImage`, and
prints a `note` (not a case) for any picture shown more than 1.25x its own pixels or
squashed out of shape. Pixel art drawn with smoothing off is left out. Those go on the list
in `ideas/for later` to be repainted, not fixed in code.

A page case may `await` (it runs inside an async function).

The page cases share one load of the project's page. A `host.txt` in the suite's folder adds
a query to that load (`wizz-delivery` has `?2d`, so the 3D town does not slow the frames its
traffic cases count); the screenshots still take the plain page.

`test/wall/` runs against the front page: `layout.node.js` checks `wall/tiles.json` and that
`index.html` is current, `rows.js` loads the page from 390 to 3840 wide (fits two screen
heights, no sideways scroll, every card named, the forecast, planner and toys mounted, the
arrows move), and `activities.js` drives the planner.

## What is worth a case here

The interesting behaviour only exists once a world is generated and a few hundred
simulated days have run. So cases are about end-to-end properties that break silently:

- **toy-racers/circuit** — a track has to be raceable, and none of the ways it stops being
  raceable are visible on the desk. The track edges are offset from a spline by the
  half-width, so a corner whose radius drops below that half-width pinches the corridor
  shut and a car arriving there is clamped against both walls and stops dead at full
  throttle — `workbench` shipped like that and nobody finished a lap. The desk dressing is
  shared between the desk's tracks and each drops the props its route crosses, so a missed
  one is an invisible wall; the toolbox sat in the middle of `longrule`'s back straight.
  The case measures every corner against its own width, checks every solid prop against the
  corridor, then races every track (seven, one per theme, since 2026-10-02) and counts the
  finishers.
- **toy-racers/driving** — the AI writes `throttle` and `steer` straight onto a car and never
  touches the key handler, so the entire player input path could be dead with every other
  check still green. This one holds real keys down over the real listeners: the countdown
  holds the field, the throttle pulls and the brake bites, both steering directions turn
  the car, and a keyboard-driven lap completes. It also checks the GO! card actually goes
  away — `.countdown` is `display: grid`, which beats the UA's `[hidden] { display: none }`,
  so setting `hidden` on it did nothing and it sat over the desk for the whole race.
- **marble-run/levels** — every level's stored solution, released, lands every marble and
  rings every bell, par is its size, and the empty board does not win. The solutions came
  from the solver under the physics as it is, so any change to `sim.js` that moves a
  marble's path a little shows up here, by level name, before a player finds a level that
  can no longer be done.
- **marble-run/bot** — a player who only follows the hints, after hanging a wrong piece
  first, gets three stars on all twelve levels through the real verbs, and a failed run
  goes back to building on its own.
- **marble-run/solve** — the solver still finds the first levels and never under par; when
  it does, the physics changed and `levels.js` wants rebuilding.
- **marble-run/play** — taps the canvas with real pointer events worked out through the
  camera, so the picking is tested along with the box, the chosen-piece bar, Release and
  the result card.
- **marble-run/scene** — the 3D board matches the physics: every board fits the canvas,
  one mesh group per piece, marble meshes where the sim's marbles are, and the canvas is not
  blank (a thrown error in the render loop once left the old level's board on screen under
  the new level's panel; it was the spring's line unpacked one level too shallow).
- **marble-run/ghost** — the ghost of a slope hovered beside another slope sits exactly where
  the placed slope ends up, with a faint ghost for the slope it re-tilts. It used to be drawn
  as a lone slope, so the piece seemed to drop as you placed it.

- **blackout/map** — the compound is two floors of hand-typed strings, and they break
  silently: a stray character closes a doorway and strands a room, a stair top one tile off
  leads nowhere, a waypoint on a crate leaves a guard standing still all game. The case
  walks the graph from the start with the keycard door open and fails on any stranded
  node, on stairs without a top, on a beat a guard cannot walk, and on lamps or cameras
  mounted on the wrong kind of tile. It runs over all five missions, and also fails on an
  upstairs tile outside every region (it is simply never drawn), a terminal you can reach
  without the keycard, and a ladder whose top and foot are not neighbours.
- **blackout/sight** — the dark has to hide you and the red on the move grid has to tell
  the truth. Inside a torch's reach you are seen whatever the light, further out only on a
  lit tile, never through a crate. The red tint is computed apart from the check that fills
  the Seen bar, so the case walks into a red tile (the bar fills) and along an all-blue path
  (it does not), and checks takedowns and shots only work from behind.
- **blackout/investigate** — being seen is not the alarm: the guard should leave his beat,
  walk one tile a tick to where he saw you, look about, and walk back to his route. A guard
  who never leaves makes being seen free; one who never returns breaks the patrol for good. The
  tower sentry is checked the same way: he climbs down (ladder or stairs), looks, and goes back
  up to his floodlight.
- **blackout/mission** — the whole job with the real verbs and the fighting taken out: the
  cut in the wire, the card off a body, the door, a staircase (a graph edge between floors),
  the bypass, the alarm the download trips, and the win back outside.
- **blackout/pace** — nothing moves until you do: the guards take one step per two of your
  moves (steps, shots, doors), every move in the alarm, a running step counts half.
- **blackout/terminal** — the terminal has to be reachable past its camera without shooting
  it, but only just. The first camera, in the room's corner, shut the only lane at every point
  of its sweep, and a nudge to its angle swings it to trivial. The case plays every timing
  against the real camSees and requires a way in from a few entry timings only, by the
  shortest path. Each mission names its terminal room, ways in and hacking tiles in
  `termRoom`; the four later cameras were found by sweeping mount, angle and speed against
  this same check.
- **blackout/playable** — every mission has to be winnable with all its guards in it, which
  none of the other cases try. A bot plays each one from six start delays through the real
  verbs, trying each step on a copy of the state a few moves ahead and taking only those
  nobody would see; after the download it runs for the wire and shoots back. Rules of thumb
  (keep two tiles from a guard) lost every run, the first mission included, so the
  look-ahead is what makes it a judge of the maps rather than of itself. It found a camera
  whose own tile sat on the only way to a door, and two stalemates where hunters shuffle
  along beside you for ever. It sees everyone, so it says a mission can be won, not how
  hard it is. About a minute; run it after moving anything in a mission.
- **blackout/alarm** — a dead man in a guard's light raises the alarm (a knocked-out one is
  woken instead: investigate covers that), hunters take aim before
  they fire and lower it if you break their line, the gate sends reinforcements, and the
  terminal checkpoint puts you back with the data.
- **neon-roll/mechanic** — the one button has to matter and a good player has to survive.
  It plays five seeds twice: a ball that never presses (the gaps are sized for exactly that
  ball, so it must never fall in one), and a player who holds on descents, lets go on rises
  and, in the air, flies both arcs forward and dives only when that meets the slope better.
  The first tuning had the pumped ball at 2300 px/s overflying whole valleys and slamming
  onto upslopes fifteen times a run — onto kicker ramps too, which left it too slow for the
  gap — and every screenshot of it looked great.
- **neon-roll/sprint** — Sprint is one fixed seed, so one bad kicker would be in every run
  forever. A good player has to finish with no falls and the time has to be saved as best.
- **neon-roll/input** — real keys and pointers through the real listeners, the dialog that
  must swallow them, the blackout catching a stalled ball, and a restart that waits long
  enough not to eat the press that ended the run.
- **neon-roll/track** — 20 seeds out to 5 km: every join matches in height and slope (a kink
  launches the ball for no reason), and every gap is flown *with drag* by the ball that never
  pressed anything, since the generator sizes gaps by a formula that ignores it. The long,
  late gaps only exist past where the play-throughs reach.
- **neon-roll/rules** — single hand-placed landings: along the slope is a Perfect and faster,
  60° off is a slam, three Perfects light the fever and shards count double, a skip is not
  judged. In aggregate runs a broken rule only nudges the distances.
- **neon-roll/shop** — shards buy balls through the real dialog, the price comes off, locked
  balls stay locked, and the purchase reaches localStorage. Puts the real save back after.
- **neon-roll/draw** — reads pixels back after a real run: the tube lit where the track is,
  the ball lit where it is, the sky dark above. A wrong camera throws nothing.
- **neon-roll/track** now builds in the Gaps mode (the only one with gaps) and also checks
  the track does not drift: a run once felt like one long slide down because every piece
  ended a little lower than it began. And no flats: a straight level stretch (a curved
  valley bottom is fine) breaks the flow.
- **neon-roll/track** checks every hill is symmetric about its crest and curved tightly enough
  there to throw a ball at cruising speed. After a long run of lopsided jump designs (ramp,
  lip, fitted landing curve) the plain symmetric cosine hill Amber asked for beat all of
  them: 17-24 Perfects a run, 0-2 slams, full flow on every seed.
- **neon-roll/track** (older note) also checked that every jump's lip drops away sharply enough to throw
  the ball, and that the landing curve after a lip only ever goes down. That curve is built
  around the flight path; the first two versions of it dipped and climbed back up, which
  put a small wall right after the lip. A slow ball slammed into it and rolled back into the
  gap, and the only sign was one never-press run in mechanic.js falling in.
- **neon-roll/input** also covers R to restart, the roll-out key (it climbs a stopped ball out
  of a valley but does nothing to a moving one), and the restart offer that appears after a
  few seconds without progress and goes away once the ball gets going.

The neon-roll cases share one page and run alphabetically, so each ends with `setMode`,
which also clears a test's `noChase` — `draw` leaving it on once let `input`'s blackout
never arrive.

- **donut-works/levels** — every order has to be fillable with what the levels before it
  unlocked. Its first run found The Wedding asking for Coronations while the paper crown
  they need was The Wedding's own reward, so nobody could ever finish level 12. The crown
  now comes a level earlier, and loading a save hands out anything a passed level unlocks.
- **donut-works/line** — mixer, press, fryer, counter on the starting cash has to sell ten
  donuts at a profit, and the same line with a glazer dropped over a belt has to finish the
  glazed order. `setSpeed(0)` stops the frame loop so `step()` is the only clock.
- **donut-works/look** — the isometric factory has to mean what it shows: every sprite
  loads, every tile picks back to itself through the iso transform and the camera fit, a
  tall machine can be clicked high on its picture, and the room's re-laid grout crosses exactly at the grid's tile corners. That last one is the
  real catch: the floor in `room.jpg` was re-laid on `OX`/`OY`, and moving either in
  `view.js` alone leaves belts and machines sitting across the tiles while every other
  check stays green. With the origin nudged 26px it reports 0/8 corners.
- **hollowmarch/opening** — the tower and farm the game insists on before wave 1 have to
  hold it, and the wave has to pay out and be saved. The farm goes on the cell furthest
  from any road: raiders burn village buildings near their path, which is the rule working.
- **hollowmarch/walled** — a keep walled in on every side must not stall a wave forever;
  wave 7 is the first with a troll and a sapper.
- **hollowmarch/teeth** — building only what wave 1 requires has to last two waves and
  fall by wave 12, so the horde neither flattens a sensible start nor has no teeth.
- **hearthvale/bot** — three weeks on three seeds through the real verbs: the free bedroom
  and two people, then a woodcutter, a field, a mason's yard, wells and barns, more bedrooms as
  the beds fill, whatever renown opens next, and furniture once the barn can spare it. The
  village must reach ten, build ten things, stay above 50 mood, eat, and hardly ever send
  anyone somewhere they cannot get to. Its first runs found a forester's saplings growing into
  a ring that walled a bedroom door in, a forge laid where it shut a household's doorway off,
  and the cart filling with stone so the grain had nowhere to go (storage is per good now).
- **hearthvale/rules** — the first bedroom stands at once and no other does; beds cap the
  people and a trade needs a place; every room gets a doorway; a well on a doorstep is
  refused but a room there is fine; an Arch joins two rooms into one household and a Window
  does not; furniture raises comfort by kinds and comes back to the barn; a removed site gives
  back what was carried to it; a field opens a farmer's place only once it is built.
- **hearthvale/scene** — the page draws what the sim holds (bricks, a roof per finished room,
  a mesh per villager), and walking as someone into a wall stops at the wall.
- **hearthvale/save** — saved, restored and saved again identical; both copies then run on
  alike; one seed is one valley.
- **willow-mere/controls** — the bot rows through `row()`, so the keys and the held pointer
  are checked here on open water: W rows forward, A and D turn the right way round (A pulls
  the right-hand oar), S backs her up, a held pointer below brings her round toward it, and
  the help button shows only beside a tangled bird, where holding E frees it.
- **lantern-deep/dm** — the language-model storyteller can reword a page but never change
  the game. No model runs in the test: real answers recorded from Phi-3 mini and SmolLM2 are
  fed to the parser, and an invented gemstone, a story that forgets the rat in front of you,
  and choices relabelled as other choices ("Take the north passage" on the healing potion)
  must all fall back to the book's own words.

The pattern worth copying: assert the property, not the implementation, and set the

## What is not worth a case

A scripted "play the whole game" bot was tried in the page and deliberately not kept. It
failed often for its own reasons — bad opening spends on some map rolls — and those false
alarms cost more time than the real bugs it found. A noisy oracle is worse than none.

The `bot.node.js` cases are the second attempt, and differ in the two ways that mattered:
they run on seeded dice with no wall clock, so a failure is the same failure every time and
can be traced; and their bar is "a sensible player gets somewhere", set from what the bot
actually does on a few seeds, not "plays well". When one fails, find out whether the bot or
the game is wrong before changing either. Both have happened: the Wizz Delivery bot found
the route arrow leading into houses (the game), and the Furrow bot (Furrow was replaced by
Hearthvale on 2026-12-03) starved its village by building no second field (the bot).
