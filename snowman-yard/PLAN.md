# Snowman Yard

A small game of rolling and lifting: a seeded yard of snow, three snowballs and a little
kid. Someone sends a postcard asking for a snowman; roll balls that answer it, send the
kid round to gather the dressing, push balls together and have her lift one onto the
other, dress the snowman, and judge the result. Built 2026-12-15. No failure states — a
misshapen snowman just scores fewer points.

## The one loop

**Drag the snow and the little one walks there; walk into a ball and she shoves it** —
at a pace its size allows, big bases lumbering and small heads nipping — and a ball grows
while it is **pushed over fresh snow** (fastest in the pale deep drifts; spent tracks give
nothing, so swinging wide is the skill). **WASD or the arrow keys** walk her a short
stride while held; she stops the moment they stop, and nothing sends her anywhere on her
own. **Space switches that growing on and off** while a ball is at her feet — turn it off
when a ball is big enough, then roll it about without fattening it. With no ball near her,
**Space packs one** out of the snow under her feet without moving her. Walking past the
yard's dressing gathers it into her basket.

**Push two snowballs together** and the game prompts **Press Enter** (the prompt is
tappable too): the kid lifts the smaller onto the larger, and the snowman stands right
where the two balls met — there is no mat and no ghost outline. Dress it from the tray,
press **Judge** (8 points, three stars at 7), then **New yard** for another seed and
postcard. Everything saves as you go.

## Rules that are deliberate

- **The kid is the only pair of hands.** The pointer never touches a ball: a drag near a
  loose ball is a **push order** (kidPush), a drag on the snow is a **walk** (kidWalk).
  Keyboard strides are re-aimed every frame and short enough that releasing a key — or the
  pointer, or the tab — leaves no old target for her to walk off to. A loose ball at her
  feet counts as in the path whichever way she walks, and the nearest ball in the corridor
  is the one she shoves. The shove pace is KID_PACE · (0.3 + 0.7 · min(1, 28/r)); a ball
  merely bumped by another rolls but gathers nothing. Snow is banked against the fence
  (60 px in), so a ball can always be pushed back into play.
- **Space covers packing and growth.** With no loose ball at her feet it packs one (without
  moving her). With a ball at her feet it toggles `S.growing` on/off. There is no separate
  pack button.
- **Growth is slow and measured**: deep 1.6 px/s of radius, snow 0.8, bare 0, sampled a
  cell-width of time ahead of the ball. The pass mows a swath of 0.6r behind the motion,
  so crossing your own tracks gains nothing. **Space toggles `S.growing`** — off means a
  pushed ball keeps its size; the state rides in the save and shows in the tray.
- **Packing** (make) needs snow in the kid's cell or a neighbour's and room from other
  loose balls; the new ball lands just at her feet (26 px along her facing) so the very
  next stride can push it in any direction. Her position never changes.
- **Nothing stacks by itself.** Enter/L lifts only when two loose balls are touching
  (centres within r₁+r₂+24) or a loose ball lies against the standing pile, and the kid is
  within 320 px. When several pairs qualify it lifts the pair nearest the kid. The
  smaller of a pair goes on top, and the standing pile sorts itself biggest-at-bottom on
  every lift, so a small head is welcome and no ball is refused for being too big. **Take a
  ball back** lifts the top one off in place; a take-back and re-lift changes no sizes.
- **The dressing is found, not given.** Hat, scarf, carrot, twigs and coal lie out in the
  yard (same seed, same scatter), collected at 34 px. Arms cost two twigs, each coal
  button one lump; taking a dressing off pays it back; buttons at three brush off at once.
- **The postcard is the goal, in plain numbers**: bottom 43–59, middle 28–42, head 20–30
  radius, plus five dressings. A band or a match is one point; no partial credit.
- **Seeds and saves**: the yard, postcard, scatter and snowfall come from `#seed=`
  (`streamFor` per purpose). The `snowman-yard-save-v1` payload carries the grid string,
  balls, kid, items, basket, dressing, growing flag, judgement and best; broken payloads
  are refused. A shared link for a different yard starts fresh but keeps the best.

## Art bible

Canvas 2D: one static base layer per yard (snow wash, drift blotches, cells from the
sim's `base`, grain, fence, vignette), then per frame tracks, dressing lying in the snow,
shaded balls, the snowman standing where it was built in fake side view (overlap 0.78r
per tier; face, coal buttons, scarf band and tail, hat, twig arms), the ball just lifted
arcing up from where it lay, and the kid in her snowsuit and bobble hat, bobbing as she
walks. Judge / New yard / Take a ball back sit top-right on the canvas; the tray and the
stack prompt are canvas buttons too — **there is no side panel, postcard box or mat**.
Palette: dusk `#22304e`, snow `#e4eaf3`, paper `#fff8ec`, ink `#33415e`, carrot `#d96a4b`.
Patrick Hand throughout. Snowfall is view-only, skipped under reduced motion; the game
itself is turn-free, so nothing else moves without the player.

## Sound

Through `lib/audio.js`: a speed-proportional low crunch while a ball is pushed, a plop on
pack and stack, a chime on pick-up, a pop on take-back, a tick per dressing, and a rising
chime on judging that grows a note per star.

## Code layout

- `sim.js`: `buildYard`, `buildPostcard`, `buildItems`, and `createYard` with the verbs
  `kidWalk`, `kidPush`, `make`, `toggleGrow`, `lift`, `takeBack`, `dress`, `judge`,
  `newYard`, `step`, `buildSave`, plus `stackable`/`stackTop`/`ballAtFeet`. Exports W/H,
  CELL, GW/GH, BALL_MIN/BALL_MAX, MIN_STACK, KID_PACE, KID_R, LIFT_REACH, PICK_REACH,
  KID_HOME, TIERS, BANDS and the dressing tables.
- `view.js`: canvas (base layer, tracks, items, balls, snowman, kid, snowfall), canvas
  HUD/tray/prompt hit-testing, pointer and keyboard input (short re-aimed strides, stop on
  release), sound, the save timer and `window.__snow`.
- `index.html`, `style.css`: the page and the help card; no side panel.
- Tests: `test/snowman-yard/bot.node.js` (gathers the scatter and sizes all three balls
  through the real verbs over many seeds), `save.node.js` (same seed same yard, restore
  replays the judgement, link keeps best, broken refused), `keys.js` (real page listeners:
  walk, stop, pack, push, growing toggle, ball-mode switch, Enter stack), and the runner's
  phone/tablet
  checks.

## Open questions

- When a yard is mowed bare, balls stop growing with no way back; a slow thaw that drifts
  fresh snow onto spent tracks is the idea to try if it bites in play.
- The shove pace is tied to ball size; watch whether pushing a big base across the yard
  drags, and whether the pace factor wants raising.
- Collecting is by walking past; a "pick up" button might feel more deliberate. Watch play.
