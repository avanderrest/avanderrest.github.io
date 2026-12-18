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
  (centres within r₁+r₂+32) or a loose ball lies against the standing pile (a generous
  r+tier+44, so the second of a pair still counts after the first went up), and the kid is
  within 320 px. When several pairs qualify it lifts the pair nearest the kid. The
  smaller of a pair goes on top, and the standing pile sorts itself biggest-at-bottom on
  every lift, so a small head is welcome and no ball is refused for being too big. **Take a
  ball back** lifts the top one off in place; a take-back and re-lift changes no sizes.
- **The dressing is found, not given.** Hat, scarf, carrot, twigs and coal lie out in the
  yard (same seed, same scatter), collected at 34 px — built larger than life and each
  wearing a slowly spinning gold glint that twinkles, so they can be spotted in all that
  white. Arms cost two twigs, each coal
  button one lump, and a pair of coal eyes one lump too — the eyes are dressed on with
  the tray, never automatic, and any of them comes off for a refund. Buttons at three
  brush off at once. Eyes are decoration; the postcard's eight points count the five
  wanted dressings only.
- **The postcard is the goal, in plain numbers**: bottom 43–59, middle 28–42, head 20–30
  radius, plus five dressings. A band or a match is one point; no partial credit.
- **Seeds and saves**: the yard, postcard, scatter and snowfall come from `#seed=`
  (`streamFor` per purpose). The `snowman-yard-save-v1` payload carries the grid string,
  balls, kid, items, basket, dressing, growing flag, judgement and best; broken payloads
  are refused. A shared link for a different yard starts fresh but keeps the best.

## Art bible

Three.js diorama: the yard sits on an endless snowfield — a huge plane that follows the
view's centre so the snow runs out past the fog in every direction — with a white Fog
(#e9eef7) ramping up past mid-yard and scaling to the camera's distance, so the edges
dissolve into mist and the world never shows an edge. The painted base (snow wash, drift
blotches, cells from the sim's `base`, grain) is the yard's texture on a ground
plane; the mowed tracks repaint onto it whenever the count changes. Balls are spheres with a baked top-lit gradient that read against
the snow whatever the lights do, rotating about the axis across their motion as they roll;
the kid is a small figure in her snowsuit and bobble hat that faces where she walks and
bobs as she moves; the snowman stands where it was built, tiers overlapped 0.78r, with
face, coal buttons, scarf band and tail, hat and twig arms as meshes; the ball just lifted
arcs up from where it lay. Dressing lies in the snow as little models. Contact shadows are
painted discs; snowfall is a screen-space Points cloud. Judge / New yard / Take a ball
back sit top-right on a 2D HUD canvas over the 3D view; the tray rides the foot and the
stack prompt is an HTML pill projected onto the pair — **there is no side panel, postcard
box or mat**. Palette: dusk `#22304e` in the HUD ink, snow `#e4eaf3`, paper `#fff8ec`,
ink `#33415e`, carrot `#d96a4b`. Patrick Hand
throughout. Snowfall is view-only, skipped under reduced motion; the game itself is
turn-free, so nothing else moves without the player.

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
- `view.js`: the Three.js diorama (renderer, ground texture from the painted base, fence,
  balls that roll, the kid, the snowman, dressing models, snowfall), the 2D HUD canvas
  over it (tray/actions hit-testing), the projected stack prompt, pointer input via a
  ground-plane ray and keyboard input (short re-aimed strides, stop on release), sound,
  the save timer and `window.__snow`. Middle mouse pans the camera and right mouse swings
  it round the yard; the fit always pulls back just enough to keep the whole yard framed.
  `window.__snow.three` exposes the renderer/scene/camera for tests and the console.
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
