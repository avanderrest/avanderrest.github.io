# Neon Roll: plan

A one-button roller, after Ski on Neon and Tiny Wings, with a glowing ball for the skier.
Holding presses the ball into the track; letting go lets it fly off the next crest. Land
along the slope for a Perfect; three in a row set it on fire.

## The one loop

**Press into the dip, let go on the way up, land on the downslope.** Every Perfect adds
a level of flow (more cruising speed, more lift); a slam halves it. The ring on
screen is where you land if you let go now, the diamond where you land if you dive.

Good feels like: a chain of Perfects where the ball barely touches down between hills.

The one button is a hold anywhere on the stage (mouse, finger or pen), Space or the down
arrow; in a race each half of the screen is one player's button. On a touch screen the
hints say "hold", not keys (2026-12-04), and on a short or narrow screen the mode buttons
shorten to Solo / vs 1 / vs 2 / vs 3; a phone on its side gets a one-row bar, and a phone
upright two rows (name, pause, restart, help; then opponents, Balls, Scene and a speaker for
Sound), about 110px instead of 170. Mid-run the name gives its place to Quit.

## Rules that are deliberate

- Neon Roll is now open-ended Air Time: there is no finish clock or required endpoint.
  It keeps separate records for maximum height, maximum distance, and most time in the air. The player can choose
  single player or one, two, or three opponents. Records save continuously; the player
  chooses when to quit a run.
- A smooth gold glide rail follows the track's slow height drift, 17–35 m above it, in
  repeating waves. It uses the same rolling, curve-launch, and gap-release physics as the
  normal line; if the ball reaches either side, it can ride along that line. The underside
  holds for half a wave, then its extra grip fades back to normal over the next wave.
  Gaps are at least two waves apart, and sit on wave crests or descending slopes, away
  from likely landing targets on the lower line. The rail shares
  the lower track's course-wide color progression. In Air Time, reaching new height
  thresholds reveals more rideable copies above it, using the same waves and gaps.
- **Snakes & Ladders** (the Gaps mode until 2026-10-14, Amber's idea): 2000 m to a finish
  line over kickers and breaks. Pads glow on landing hills and some big hills' far sides:
  a Perfect on a lime pad (a ladder) leaps 150 m ahead; landing on a red pad (a snake), or
  falling in a gap, slides 80 m back. Each pad works once. Pads have their own dice, so the
  hills are the old Gaps mode's. Saves on `gaps` move to `ladders`.
- **Race** (two players, 2026-10-14): two sims on one seed, WASD (or the left half of the
  screen) for cyan, the arrows (or the right half) for orange, first to 1500 m. Rubber band
  (`rubberBand`): at 60 m apart the leader cruises 6% slower and the chaser 16% faster, less
  when closer; a perfect bot against one that never presses stays within ~120 m and still
  wins every time (`race.node.js`). One shared camera framing both until that would zoom out
  past 0.55 of the usual view, then a half each, joining again once they are closer.
- **Endless can't be lost by a good player**, and that is fine (Amber, 2026-10-14): the
  blackout tops out at 1000 px/s against a 1300 px/s cruise; a player who never presses is
  caught after about 4.4 km.
- Speed comes from flow, not from pumping: a ball that never presses goes about 0.85x as
  far as one that does (the in-page mechanic case keeps that ratio honest).
- A near miss (Good) keeps speed but gains no flow; only a slam loses it (half, rounded down).
- **Balance pass, 2026-12-03** (Amber: "satisfying jumps if you time it right ... speed up
  and try to go up a level", not "bonking into things"). A bot playtest found a pumping
  player slamming ~12 times a minute, mostly onto the rising face of the next hill, and
  doing well was punished: more flow, more speed, a flight past the next downslope. Now:
  - big hills are placed by flying the launch (drag and all), and leftover room widens the
    big hill's flank instead of being dropped (it put the hill up to 900 px early);
  - **timed jump**: held through the dip and let go on the way up, the take-off gets up to
    `JUMP_POP` lift and `JUMP_KICK` speed ("jump" / "GREAT JUMP");
  - **landing aim**: with the button up, air gravity is scaled within `AIM` (wider,
    `AIM_DROP`, after a timed jump or off a ceiling glide) so the flight comes down on a
    downslope if one is in reach. The ring shows the aimed landing;
  - extra speed fades at `CRUISE_EASE` 0.3/s in Air Time and Endless, so it is felt; the
    course modes keep the old 1/s (faster flights overflew Snakes & Ladders' pads);
  - **gold rail**: the top holds the ball over its crests (`RAIL_GRIP`) unless a jump is
    timed; a landing on top is graded, and what would be a slam snaps on at cruise as a Good
    costing a level of flow (free after a timed jump: that is going up a level). From below
    only a timed jump passes through; a glancing touch starts a ceiling glide (keeping its
    speed), anything steeper bumps its head and carries on. A fading ceiling glide lets go
    when the drop would land a Perfect.
  Result over 5 seeds x 2 min of Air Time: slams 12.4/min -> 0 for a pumping player, ~1 for
  one who never presses; a good player 3000 m -> 3900 m and ~580 m high (was ~90).
- Track pieces know their own height, slope and curvature exactly, so lift-off happens
  where the physics says, not at a polyline kink.
- Every track but Sprint's comes from a seed; the address carries the current one, so
  a link is the track in front of you. Sprint is always `SPRINT_SEED`.
- Shards buy ball skins; nothing else carries between runs.
- **Where shards are** (2026-12-03, Amber: "only at the bottom and there's quite a lot of
  them"). After the balance pass a run spends most of its time 200-350 m up the gold-rail
  stack, and the hill shards were never reached (0-4 picked up in two minutes). In Air Time
  they are now placed as the run goes, `SHARD_AHEAD` in front of the ball at its own level:
  a leaning column of 4-6 from just over the rail line under it (or the ground) every
  `SHARD_EVERY` px, and sometimes (`SHARD_LURE`) a row on the line above worth line + 2. A
  `MAGNET` draws in any within reach. About 50 a km, 30-50 picked up in two minutes. The
  other modes keep fewer hill shards (still from their own dice, so no seed's hills move).

## Art bible

- **Look:** synthwave. Black-violet sky, a striped sun, a magenta perspective grid, one
  glowing tube per zone colour (`ZONES`), changing every 400 m.
- **Scenes** (2026-12-03, Amber asked for background options): the backdrop is picked on
  the Scene card and saved as `scene`. Aurora Peaks (the default, free), Neon City, Autumn
  Woods, Deep Sea, Vapor Plaza and Disco Floor, all painted in code in `SCENES`
  (view.js), each `draw(g, w, h, z, now, camX)` so the card's previews reuse it. They need
  not be neon (Amber, 2026-12-03, when Sunset Grid, Deep Space, Ocean Drive and then Winter
  Village went), only dark: a dusk or night scene. The others are bought with shards like
  balls (`SCENE_COSTS`, 80 to 600, owned ones in `scenesOwned`), locked until you have the
  shards. `SCENES_FREE_FOR_TESTING` (false) opens them all free, with "free to test" on the
  card; Amber tried them that way. `scenes.js` checks the buying with it off. Keep a new
  one dark behind the track (`scenes.js` wants the backdrop's median luminance under 70)
  and keep bright things (moons, suns) out of the top-left where the ball flies; add its
  id and price to `SCENE_COSTS` too.
- **Light:** everything is additive glow; the ball leaves a trail, Perfects burst lime,
  slams red, fever orange.
- **Type:** wide display face for the title and grades, mono for numbers.

## Code

- `sim.js`: `createRoll({ save, on, pickSeed })`: the track builder, the ball's physics,
  the run rules, `predictLanding`. No page access; effects and sound are events.
- `view.js`: the backdrop, tube, ball, effects, HUD, synth sound, input, the panel and the
  ball shop, and the save (`neon-roll-save-v1`).
- Debug handle `window.__neonRoll` (also `window.__game`).
- Tests: `bot.node.js` (every mode, played well), `race.node.js` (the rubber band) and
  `save.node.js` (bests, same seed same track) in Node; eight in-page cases.
- The page's race: `P1`/`P2` hold each player's sim, camera, trail and skin, and `as(p, fn)`
  swaps them in, so the one-player drawing serves both.
