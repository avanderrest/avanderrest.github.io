# The Wizard's Muddle: plan

(Called The Cluttered Study until 2026-10-09. A flat painted room until 2026-12-04, when it became
a 3D dollhouse with real physics: Amber's calls were real 3D models, a dollhouse view, and things that
tumble when let go.)

A calm I-spy in a wizard's messy study, after *Librarian: Tidy Up the Arcane Library!* and
picture-book hidden-object games. Amber's idea (2026-10-08, `ideas/scavenger hunt.jpg`):
an AI sets riddles, a click beeps like a metal detector, the things can be moved about, and
the AI can take a turn guessing.

## The one loop

**The owl spies something; you read the riddle, look, ping, dig, and tap it.** Between
riddles, and after them, put things away wherever you like, balancing them on the shelves. Good feels like the "aha" when
"keeps time but has no hands" turns out to be the hourglass and not the pocket watch you
looked at first, and like arranging a shelf the way you want it.

## Rules that are deliberate

- **The riddle is the puzzle, not the pixels.** Every riddle points at one property, and two
  or three other things nearly answer it (watch/hourglass/candle, ring/bell/coins,
  silver/brass key, feather/quill, scallop/snail shell, toy mouse/cheese). Nothing is hidden
  by being tiny or low-contrast; things hide by being under other things.
- **The detector costs a little.** Five pings, one back every 1.8 s. Without a cost a player
  grids the screen and the riddle stops mattering; with a hard limit it stops being calm.
- **A tap on the answer always counts**, charge or not. A tap where the answer is but
  something lies on top says "right here, underneath": move things aside.
- **No timer, no failing.** Stars per find (three; two after the plain clue; one after the
  glow) are the only score.
- **Nothing has a slot** (Amber, 2026-10-08: "the player chooses if they want to put
  something on the table or a shelf"). Pick a thing up and it follows the pointer, floating
  just off whatever it is over (shoving aside what it passes through); let go and it falls
  and tumbles (cannon-es rigid bodies, her call 2026-12-04: "tumble with physics"). A ring
  shows where it will drop. Anything resting over a bookcase shelf or top, the sill, a wall
  shelf or the desk counts as put away; all 180 is "spotless". Shelves have a low front rail
  so round things do not roll straight off. A naive tidy fits about 125 of 180, so
  "spotless" means stacking.
- **No heaps: never more than three deep** (also hers). The mess is from the seed alone
  (`#seed=` in the URL): each of the 180 things lands at random, about three quarters on the
  floor and the rest on the shelves and desk, but never where it would make any spot more
  than three things deep (counted per surface on a 0.08 grid), and then the physics settles
  it, which is deterministic, so one seed is one room. Riddles are picked lazily from their
  own stream per riddle.
- **Turns alternate** (Amber, 2026-10-08): the owl spies, you find it, then it is your turn
  to spy and the owl guesses, with its wings over its eyes while you choose; then the owl's
  next riddle. "Skip my turn" passes. After the owl's eighth riddle and your last turn, the
  card. The "You spy" button only shows once the eight are done.
- **180 things** (doubled twice on her asks): 126 with their own model and 54 colour
  variants of the books, potions, toadstools, gems, candles, balls, yarn, socks, feathers,
  scrolls, teacups, apple and key (`VARIANTS` in `content.js`, built in `things-*.js` from
  their base's recipe in their own colour). Variants are never asked for; they are clutter and near-misses.
- **The owl's turn** (you spy, it guesses) is word matching, not a model: each thing's name,
  tags and everyday synonyms (`content.js`). It reads its own riddles back 95/120 first time,
  111/120 in three.
- **What it looks like counts too** (Amber, 2026-10-08: she thought of the rubber duck as a
  duck). `LOOKS` gives a thing its lookalike's name and words, a little weaker than its
  own (the rubber duck also answers to "quack", the chess knight to "gallop"), and what it
  *wants*: a word after "loves", "likes", "wants" or "eats" is matched only against wants,
  so "something that loves food" is the duck, frog or mouse, never the apple ("you'd like
  to eat" and "looks like" are not wants). A "no" or "not" counts the rest of its clause
  against a thing ("has no hands" rules out the watch and the glove). It is meant to be beatable with a sideways clue.

## Art bible

- **Projection:** a 3D room open at the front like a dollhouse (three.js, perspective). One
  unit is 100 of the old flat room's pixels: the room is 12 wide, 6 deep, 7.2 high. Drag to
  swing it (about 35 degrees each way), pinch or wheel to lean in toward the pointer.
  The room fills the whole window (Amber, 2026-12-04: no framed window), with the top bar,
  the riddle and the footer floating over it; the camera's view offset centres the room in
  the gap between them, with the floor's front edge just above the footer (her ask): the
  resting view looks a little down (pitch 0.34), and steps back up to a quarter if the room
  from floor edge to beam would not otherwise fit between the bars.
- **Style:** picture book: toon shading in three flat steps, ink outlines (`#2a1b2e`, back
  faces pushed out 0.011 along smoothed normals), see-through glass, glowing flames and
  brew. Each thing is merged into one mesh plus its outline (`models.js` `finish()`).
- **Palette:** night: plum-blue stone, moonlit window (painted sky with crescent and tower),
  warm brass, green cauldron glow. The books at the back of the shelves are dark and
  desaturated so they are never mistaken for a thing.
- **Light:** a cool moon key from the front-left (the only shadow caster), a plum
  hemisphere, a warm lamp glow, the cauldron's flickering green.
- **A new thing:** add it to `content.js` (size, tags, riddle with near-misses, hint), its
  solid to `bodies.js`, and a recipe in one of `things-*.js` built from `kit.js`, foot at
  y = 0, front facing +z, filling its solid. Check it in `test/the-wizards-muddle/models.html`
  (`?only=kind&box`).

## Open questions

- The bot needs ~30 pings a riddle, but it searches blind on a grid; a player who reads the
  riddle should need a handful.
- Physics runs on the main thread at 120 steps a second; with everything asleep it is
  cheap, but a new mess settling (all 180 awake) costs about a third of a second of CPU
  per second for a second or two. Watch it on the Surface.
- The kit helpers the modellers wished for: partial lathes and cylinders (labels on one
  side), upright torus arcs, flat-shaded facets for gems. Each things file has local helpers.

## Code

- `content.js`: the things, riddles, synonyms (words only).
- `bodies.js`: each thing's solid for the physics: box, cylinder or ball, and its depth.
- `sim.js`: `createStudy({ saved, seed, on })`: the room's measurements and solid boxes, the
  surfaces, the mess (`scatter`, `deepest`), the physics world (cannon-es, `step`, `settle`),
  riddles, `ping(point, kinds)`, `lift` / `hold` / `drop` / `place`, `rayHits` and
  `landing` (rays through the physics, for the tests and the drop ring), the owl's `guess()`.
  No page access; runs in Node.
- `kit.js`: the modelling helpers. `models.js`: finishing (merge, toon, outline) and
  `thingModel(kind)`. `things-1.js`, `things-2.js`, `things-3.js`: the recipes, a third each,
  with the colour variants' bases.
- `room.js`: the walls, floor, rug, window, bookcases, desk, cauldron, shelves, herbs and
  the owl on its perch, matching `sim.js`'s solid room.
- `view.js`: renderer, camera, lights, picking by ray, carrying, the drop ring, ripples,
  sparkles, the owl's turn, sound (knocks as things land), saving
  (`the-wizards-muddle-save-v3`; a v2 flat-room save keeps its score and gets a new mess).
  Debug handle `window.__study` (`settle()`, `pickAt`, `toScreen`, `cam`).
- `vendor/cannon/`: the cannon-es physics, vendored; three.js comes from the shared `../vendor/three/`.
- Tests: `bot.node.js` (depth over 40 messes; five messes cleared by rays from a player's
  eye, digging when buried; a shelf drop; a whole tidy), `save.node.js` (restore is exact,
  physics replays alike), `play.js` (real pointer events: ping, carry to a shelf, find, swing,
  zoom, the owl's turn), `models.html` (every model in a grid, by eye).
