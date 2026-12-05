# Willow Mere

A cosy rowing game on a storybook lake. Built 2026-10-08 from the lake idea in `ideas/`
(Wind in the Willows, A Short Hike). No failure states, no timers, no combat.

## The one loop

Row about. Fish litter out as you pass over it; when the boat is full (8, an old tyre
counts 2) row back and she empties into the crate on the jetty. Glide gently up to lost
ducklings and cygnets and they fall in behind your wake; lead them to their mothers by
the reeds. Come alongside an animal adrift on a log, crate or branch and it hops aboard;
take it home. Stop beside a bird caught in fishing line and hold E to free it. When all
of that is done the mere is tidy and you can row on to a new lake (a new seed). The
light goes round meanwhile: misty dawn, day, golden hour, dusk, a starlit night with a
lantern on the bow, every ten minutes.

## Rules that are deliberate

- **Each oar is its own stroke.** A stroke is 1.05 s: 0.42 s of pull (thrust shaped like
  half a sine) then the recovery. Holding a key keeps an oar stroking; holding both keeps
  them together (an oar joins the other if it is early in its pull, otherwise waits for
  the next catch). Pressing again in the last 0.3 s before the catch pulls 1.2x: the
  rhythm is rewarded, never required. Forward drag is light (the glide); sideways drag is
  heavy (the keel), so she goes where she points.
- **A/← turns left by pulling the right-hand oar**, and the other way round. With W held
  too, the inside oar rests, so you turn while making way.
- **Oars on screen** (touch screens: `body.has-touch`, from `any-pointer: coarse` or the
  first touch or pen): round buttons in the bottom corners that behave exactly as A and D
  (they hold `PadLeft` / `PadRight` in the key set), so the left one brings her round to
  the left and both together row ahead; a Back pill between them is S. Holding a finger on
  the water still rows toward it. The hint and the untangle button rise above the oars,
  the edge arrows keep clear of them and of the folded journal, and on a phone on its side
  the journal folds into its one line of counts as it does on a narrow phone.
- **The young startle only if you row straight at them** faster than 58 px/s within
  105 px. One stroke from rest already peaks near 60, so a player who stops rowing and
  glides in is fine, and passing alongside is fine. The first rule (any speed over 50
  within 120 px) gave the bot 114-140 startles a lake.
- **The young are collected, not handed over** (Amber, 2026-10-08: "the ducks shouldn't
  always follow the boat"; "you collect the ducklings then take them to mum"). None starts
  within about 440 px of the boat. One only follows a boat that waits beside it (within
  80 px, under 30 px/s) for 1.2 s, turning to look at her while it decides, with a ring
  filling over its head. Following, it paddles at most 82 px/s, so racing off flat out
  leaves the tail behind: over 120 px back for 2.5 s and it is lost again where it stopped.
- **Followers keep 40 px off the boat** and 13 px off each other: they chase points along
  the boat's trail, and a boat bouncing back off a bank reverses over her own trail,
  which once parked all three under the hull.
- **Banks bump, never stop.** The boat checks three points along her keel against the
  distance field and is pushed out with a little spin.
- **Nothing is lost.** Untangling progress stays when you let go; a full boat just leaves
  the litter in the water; a shared `#seed=` link starts that lake fresh but keeps your
  count of lakes tidied.
- **Litter washes in overnight** (2026-12-05, so the lake is never finished for good): at
  each first light, if no more than 3 pieces are still afloat, 4-6 more turn up by the reeds
  (stream `wash<dawn>`, so a seed brings the same litter on the same day). A tidy lake opens
  again for that small round; `S.cleared` keeps it counted as tidied, and finishing it again
  only gives a hint, not the dialog. `S.dawns` stops a restored save washing in twice.

## The lake

Every body of water and island is a wobbly ellipse (a radius with harmonics 2-6). The
lake is the main one plus two or three bays, less one or two islands. One 8 px grid holds
a signed distance to the bank (positive on the water), from which come collisions, depth
colour, placement and which water the boat can reach from the jetty. Everything placed
(litter, the young, rafts, tangled birds, nest anchors, homes) is checked against that
reachable set. Streams: `lake`, `litter`, `young`, `friends` in the sim; `decor`, `water`,
`life`, `bank` for the paint, and `fx` for the water's small life as it plays (wake rings,
dragonfly darts, fish rises), so the look is part of the seed too. Only the sounds still use
`Math.random`.

## Art bible

3D since 2026-12-03 (three.js, from the shared `../vendor/three/`); the flat canvas painter it
replaced is in git history. The sim did not change.

- **Projection:** a perspective camera (38° FOV) looking down at 54° from the south, so
  north stays up the screen as it was in 2D, and a pointer below the boat on screen is south
  of her in the world. It follows the boat with a lead of 0.9 s of her velocity. The camera
  shows about 560 world px across the window's shorter side (clamped as before).
- **Units:** one world px is one unit; the sim's (x, y) is three's (x, z), water at y = 0.
  A model faces +x and its local z is the sim's local y, so the old top-down drawings'
  coordinates carried straight over.
- **The ground:** one mesh over the world plus a 520 px margin (all land), 12 px spacing.
  Height from the signed distance to the bank: the bed shelves away under the water, the
  bank rises 10 over the first 30 px to a grassy lip, then value-noise hills further in.
  Coloured per vertex (mud, earth on the bank, the pale lip, grass in patches, the lane)
  and multiplied by a tiling grass-dab texture.
- **Low-poly storybook:** canopies are flat-shaded dodecahedron lumps in the four tones of
  each palette (lower lumps darker), pines stacked 7-sided cones, everything else spheres,
  boxes and cylinders. Nothing outlined. Litter stays the only bright, saturated colour.
- **Palette:** as in 2D: grass `#7ea459` with `#a7c574` lip; earth `#8b6343`; water from
  `#a1c6ae` in the shallows to `#467f8f` deep (painted once per lake into the water's map);
  wood `#7b4f2e`; paper HUD `#f6edd9` with ink `#4a3a2a`. Fonts: Fraunces for titles,
  Patrick Hand for everything else.
- **Water:** a standard-material plane with that map, a scrolling wave normal map, and the
  sky in it (a small gradient remade through PMREM as the day turns). A strip of dashes
  laps along the shore; the wake is two vertex-alpha ribbons; rings are a pool of 160 flat
  ring meshes.
- **Light:** keyframes in `SKY` in `view.js`: sky and haze colour, sun colour and strength,
  sky-light strength, mist, night. The sun crosses from east at dawn to west at golden hour
  and casts shadows (a 2048 map that follows the camera); at night a cool moon, the bow
  lantern and the two cottage windows are point lights (always in the scene, at 0 by day,
  so the shaders never recompile). Glints by day, stars in the water and fireflies by night
  are one twinkling-points shader. Morning mist is fog plus soft patches drifting low.
- **The flat layer:** a 2D canvas over the WebGL one carries the vignette, the arrows and
  parchment badges at the screen's edge, the words that rise, the rings of trust over the
  young and the pointer ring.
- **Cost:** decor (trees, bushes, flowers, rocks, reeds, lily pads) is instanced and cut into
  760 px squares so each square culls alone; every model is baked (`bake()` in
  `models.js`) into one vertex-coloured mesh except the parts the page moves. Only what
  stands still casts into the shadow map, which is redrawn when the camera has moved 90 px
  or the day has turned a little (`SHADOW_MOVE`, `SHADOW_TURN`), not every frame; the boat
  has a soft blob shadow instead, and birds, litter and rafts cast none. The 3D view's
  resolution steps down by 0.25 (to 0.6) while frames average over 21 ms, and back up after
  10 s under 17.5 ms (`adapt()`; frames over 500 ms count as stalls and are skipped), capped at the screen's own (1.5 on touch screens). The
  vignette is CSS. `window.__mere.perf` reports scale, frame time, shadow redraws, calls and
  triangles. About 150 draw calls and 330k triangles on a frame with no shadow redraw.
- **The boat floats:** her floor is above the waterline (the water plane would otherwise
  show inside her), and she rolls at most 0.08 rad so its edge stays dry.
- **Turning the view:** drag with the mouse wheel or right button held (or a pen's barrel
  button, for the Surface), or twist two fingers, to turn the
  camera round the boat (`cam.yaw`, kept in `willow-mere-camera-yaw`). 0 is the default,
  north up. Rowing toward a held pointer, the edge arrows and the shadow box all go through
  the camera, so they follow it; the turn redraws the shadow map past 0.12 rad.
- **Lily pads** each sit at their own height (0.25 to 0.85, in seven steps), so overlapping
  pads never fight over depth; the camera's near plane is 40 for the same reason.
- **Scale:** the boat is 64 long; a duckling 13, a swan 44; trees 20-42 in radius.

## Sound

All synthesised through `lib/audio.js`: a splash, a creak and a drip per stroke (and a
chime on a stroke in time), brown-noise water that swells with speed, quacks, peeps,
plops from frogs, chimes for every homecoming. The music is a slow D-major pentatonic
wander over D-Bm-G-A whose tempo (62-92) and density follow how fast you are rowing,
an octave lower and sparser at night; birdsong by day, crickets and an owl by night.

## Code layout

- `sim.js`: the lake (`buildLake`), what lives on it (`populate`), and `createMere`
  with the verbs `row({ L, R, back })`, `help(on)`, `newLake(seed)`, `step(dt)`.
- `art.js`: the lay of the land from the seed: `groundAt` (height), `placeDecor` (trees,
  bushes, flowers, rocks, reeds, the lane), `placeLife` (lilies, frogs, glints, fireflies,
  dragonflies), the textures painted in code (water colour, wave normals, grass dabs, the
  lapping dash), and the small 2D painters for the edge badges.
- `models.js`: every model, from three.js primitives: the boat (`makeBoat`, posed each
  frame by `poseBoat` from `oarAngle`), birds, litter, rafts, friends, the cottage, homes,
  nests, jetty, crate, markers, frogs, dragonflies; `bake()` merges a model's parts.
- `view.js`: the scene, the camera, the light, the water effects, the flat layer, input,
  sound, HUD and dialogs. Debug handle `window.__mere` (`teleport`, `setClock`, `freeze`,
  `toScreen`, `toWorld`, `scene`, `camera`, `renderer`, `text()`).
- Tests: `test/willow-mere/` has the bot (three lakes finished through `row()`), the
  save case, `rules.node.js` (the young are collected: trust, keeping up, a far start),
  `controls.js` (real keys and a held pointer in the page, through the 3D camera) and
  `turn.js` (a middle-button drag turns the view and is kept; a held pointer still steers
  her once the view is turned) and `oars.js` (the on-screen oars row, turn and back her
  through real pointer events, let go cleanly, never count as a twist, and the oars, hint
  and untangle button never overlap).
