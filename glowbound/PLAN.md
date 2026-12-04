# Glowbound: plan

(Wax & Wane until 2026-12-04: renamed with its storybook reskin, Amber's call.)

A floating puzzle platformer (Amber's idea, 2026-12-03): you are a blob of lava-lamp wax
that pulls itself out of the goo on a cave wall and drifts through deep, hot and cold caves.
Squeezing through a gap loses size; drips of wax on the ceilings and walls add it back.
Six caves, each a winding maze that goes up and down, about three screens of cave.

Her brief, after the first version (eight one-screen lamps with blocky walls): *much more
organic, inspired by deep sea caves, rocky lava, pointy spikes, hot, cold; small gaps between
rocks; interesting shaped walls and ceilings; levels three times the size and a bit of a
maze, going up and down; sometimes wind pushing you back; sometimes a rock to push, a hole
that's too small, something where you need to get bigger or smaller first; you start each
level dragging yourself out of the goo on the wall like a lava lamp bubble leaving the rest
of the goo.*

## The one loop

**Plan your size.** Every cave is a budget: grow from drips, shrink in slits and on spikes,
cold rock and lava, and be the right size at the right moment: small enough to fit a gap, big
enough to swim against wind, shove a boulder or turn a valve, and at least the glow's number
at the end.

## Rules that are deliberate

- **No gravity, no floor.** The blob floats and drifts on when you let go (thrust 400,
  drag 1.6, top speed 250 px/s). Boulders do sink.
- **Size is radius 5 + 4 x size.** A one-cell gap takes size 1, two cells size 4 at most,
  three cells size 7, each with 3 px to spare. Max size 8.
- **Organic rock, exact gaps.** Caves are written as 24 px cells, then the sim blurs the rock
  heavily and roughens it with noise into a 4 px signed distance field. Any passage three
  cells or narrower that is open at both ends (a real gap, not a nook) keeps its exact width,
  with two cells of calm rock around it. Collision and drawing read the same field. Lava, ice
  and vent rock spread from their cells with ragged edges, the same way.
- **A squeeze costs exactly one size**; size 1 slips through slits free.
- **You can't get stuck** (Amber, 2026-12-03/04: "it shouldn't be possible to get stuck";
  spikes, not a Shed button). Three rules and a test hold this up:
  - **Spikes, cold rock and lava each take one size per touch** (her call: "one each time is
    fine"), knock you back, then give 1.2 s of grace. **Never the last size:** a blob of 1 is
    only knocked back, so nothing ends a run.
  - **Lost wax is not lost.** What a slit or a hazard takes off you is left as a drop: at the
    slit's mouth on the side you came from, or 16 px clear of the rock that hurt. Once you
    have drifted clear of it, touching it takes it back. Wax lost in one spot gathers into
    one drop (within 72 px, and only across open water: never through rock or a slit).
  - **Every cave has somewhere to lose a size wherever a blob can arrive too big**: spikes
    in a nook or on the wall of a wide room, never on the only way through (the knocked-off
    wax would land in the passage and be picked straight back up). Cold rock and lava keep
    their exact shape (the smoothing leaves them alone) so their face is always reachable.
  - `test/glowbound/stuck.node.js` explores every reachable state of every cave and fails
    on any state that can't still reach the glow.
- **Wind/currents push by 1250 / size** against 400 of thrust, so 4 is the smallest blob that
  swims against them (net 88 px/s², about 55 px/s). A hot vent (`h`) makes the water above
  it rise for up to 14 cells: it only matters going *down*, since nothing falls.
- **Boulders** (radius 28: fits a 3-cell gap, not a 2-cell one) sink, roll and settle; they
  move only for a blob of `rock` or more (5 by default), with the number painted on them.
- **The glow ends the cave the moment you touch it at its size or bigger**, so the glow must
  not sit between the player and drips they still want.
- **Stars are spare size**: 1 at the glow's number, 2 at one more, 3 at two more.
- **The birth**: 1.7 s pulling free of the goo on the nearest wall to `P`, out along the wall's
  normal to where the starting size fits. The goo stays on the wall.
- Caves are fixed, so there is no seed. The save is progress only (`glowbound-save-v2`, carried over from `wax-and-wane-save-v2`, the name until 2026-12-04;
  v1 was the old lamps and is not carried over).
- **Controls**: arrows/WASD, or a drag anywhere on the cave (finger, pen or mouse) as a
  floating stick: 56 px of drag is a full push, and past that rim the stick's centre trails
  the finger, so easing back answers at once (`test/glowbound/drag.js`). R, Enter/Space
  and Esc all have buttons (Restart, the card's buttons, Close). A phone on its side keeps
  the topbar to one line (How to play becomes "?", the pips give way first), and the
  topbar, minimap and hint keep clear of a notch.

## The caves (bot numbers: best size / need, other endings)

1. First Bubble: drips, and a two-cell gap between rocks that only a 4 fits; spikes on the
   gallery ceiling and the lower cavern floor for a blob that took too many. 7/3.
2. Pinch: slits down a falling cave, spikes, a pinhole that takes a 1, with spikes in the
   pinhole's room to get down to 1. 6/4.
3. Updraft: a two-cell wind tunnel (exactly 4), cold rock to undo one drip too many, a vent
   shaft that takes a 4 to sink down, spikes in the dead-end side passage up top. 8/5.
4. Boulder: grow to 5, shove the boulder down the hole in the tunnel floor, shrink on the
   cold rock in a nook beside the two-cell gap; spikes in the first tunnel for an 8. 7/3.
5. Thorns: spikes, lava and cold; shrink to 1 on the cold rock for the pinhole. 6/4.
6. The Deep: grow to 7 for the valve (8 is too big for the door; spikes in the drip hall),
   shove the boulder (6) into the pit, one slit, then a room with a nook of spikes and a drip
   to come out exactly 4 for the two-wide warm shaft, then swim the wind. 6/4.
   (It had three slits in a row until 2026-12-04; wax could strand between them.)

## Art bible

Since 2026-12-04 the look follows Amber's painted reference (a Gemini picture: a glossy orange
blob with big eyes in a warm earthen cave): storybook-cosy rather than deep-sea dark.

- Water: dusky violet, darker with depth. Behind it a far cave, a tiling silhouette of dim
  purple rock that drifts at a third of the camera's speed; slanting shafts of pale lilac
  light from above; motes, some of them warm and twinkling.
- Rock is painted per pixel from the distance field: a warm brown band along the skin (about
  30 px deep) grained in lines that follow the surface like wood, with gold flecks, sinking
  into dark plum further in; a lavender rim right on the surface, mixed in (not added) so it
  stays lilac. Lava as dark crust with glowing orange cracks; ice pale blue with facets; vents
  glowing hotter. Water darkens near rock and tints warm near lava, blue near ice.
- Since her third reference (2026-12-04, a mossy, glowing storybook cave): the brown band is
  deeper (about 46 px) and knotted into soft lumps like bark (Worley cells, each lit on top,
  a dark seam between); moss grows on whatever faces up, thick lumpy clumps that stand a few
  px proud of the rock (dark green in shadow, yellow-green where lit), a thin fringe on steep
  walls, and less lilac rim under it. The moss is only paint: collision is the distance field.
- Dressing, painted once into the rock texture: glowing teal moss strands beaded with light and
  a few roots hanging from ceilings; mushrooms with cream, pink, violet or cyan glowing caps,
  ferns, violet crystals and pebbles on floors. Only on plain rock in roomy places (nothing
  but rock, water or drips within two cells, 44 px of open water off the surface), so they
  never sit in a gap or on a puzzle piece, and 40 px clear of drips.
- The blob leaves a trail of sparks as it moves, more the faster it goes.
- Machinery glows warm: valves are a dark plate with a glowing ring, crank arm and knob in a
  halo (A orange, B gold, C pink); doors are glowing capsule bars of the same colour.
- Spikes (her references, 2026-12-04: pale glassy fangs and thin dark thorns hanging from a
  rough ledge) are clusters of five or six needles a cell, uneven in length and lean, most
  bone-white and glassy with a glint, a few long dark thorns behind, rooted in a row of rock
  lumps with a lilac rim. They stay inside the sim's triangles, so what looks sharp hurts.
  Slits are a dark seam with lit lips.
- A drip stuck to rock is molten wax seeping over the rock face (her third reference): a
  glowing splotch that lights the rock, glossy bubbles clustered in it, up to three thin
  streams that lengthen, grow a bulb and drop it (painted once per drip from the
  distance field, lumpy, dark red against the rock to glossy orange at the skin), with the
  pickup bulging out of it on a fat neck, lobes along its underside that sag and swell, and
  beads that ooze off its lowest lobe, stretch, let go and sink slowly away, lava-lamp style
  (off a floor they rise instead). Decor keeps 40 px clear of drips.
- The wax is golden to orange-red, glossy (a sheen up top, a sharp highlight, a darker rim
  below), with a wobble of three sines, a stretch along the velocity, a pinch in a squeeze;
  big round eyes close together with catchlights that look where you push, and a small smile
  once it's big enough to carry one. The goo it is born from is a mound of the same wax.
- The minimap is slate blue with a cyan frame and view box.
- Everything is painted in code; there are no image files.

## Open questions

- The puzzle passages (the wind tunnel, the boulder corridor, the slit rooms) keep their
  exact straight walls so the size rules hold; they read a little man-made next to the
  melted cave. Bumps that only ever widen a passage beyond its critical span would fix that.
- The bot takes 90 to 165 s of game time a cave. The Deep is long; nobody has played it yet.
- Phones see about 12 cells across; the minimap helps.
- Ideas: a split (leave half of yourself on a valve), rocks that crumble, a current loop.

## Code layout

- `levels.js`: the caves as strings with the legend at the top. They were carved by a script
  (tunnels and chambers dug from solid rock); edit the strings directly.
- `sim.js`: `createWax({ saved, on })`: parsing, the distance field, the physics, squeezes,
  hurts, drips, valves, boulders, the birth, the glow, progress. No page access.
- `solve.js` (Node only): searches each cave for the biggest blob that reaches the glow
  (squeezes and shoves are tried by running the sim), then `play()` steers a real sim along
  the plan. Used by `test/glowbound/bot.node.js`; re-run it after any change to a cave or
  to the physics constants.
- `view.js`: camera, painted rock, minimap, HUD pips, keys and drag-stick input, sound, cards,
  `window.__wax`.
