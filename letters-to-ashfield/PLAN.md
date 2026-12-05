# Letters to Ashfield: plan

Rethought from scratch on 2026-12-04 (Amber: "a game where you are a postman. You can take
pictures, find clues around the village. You also deliver post. There's small and big puzzles
to solve."). It replaced the Oakhaven murder mystery outright, in the same folder; that game's
code is in git history (commit 874d515) and its painted art is kept, unused, in
`images/letters-to-ashfield/oakhaven/`. Its saves are not carried across (a different game).

You are **Wren**, Ashfield's new postie (navy jacket, red piping, peaked cap, red satchel).
Ashfield is a small English village in late spring: a green with a duck pond and a willow
island, St Michael's with a stopped clock, the bakery, the Plough, a forge, cottages, a school,
a farm, and the Old Mill over the stream. Wren's name, look and the village were my calls.

## The one loop

**Walk the round, and notice things.** Collect a bag from Mrs Ottery at the post office, find
each door, and watch people open their post. Deliveries open mysteries; the camera and the
people solve them.

Good feels like: handing Mr Pell a parcel, hearing that Gregory the gnome is missing, and
spotting a little red hat out on the pond island on the way to the next door.

## Amber's calls (2026-12-04)

- **3D, walk around with a follow camera** (like Reedwater and Hearthvale).
- **Cosy village mysteries**, no murder: small ones that build to one big one.
- **The camera is for clues and a photo album**: photos are evidence you show to people, and
  they fill the album.
- **The round is not timed, and you can wander the village as you like.** (She turned down both
  a day clock with a free afternoon and timed rounds.) There is no clock anywhere in the game.

## Rules that are deliberate

- **The round.** Six written rounds (5 or 6 items each), then the everyday post for ever (3 to
  5 letters to random houses, from the dice). A new bag only when the last is empty. Every
  house has its name on a gate sign; some addresses are **riddles** ("To the lady who keeps
  the bees") or **smudged** ("Mr R. Q_ill, P_nd V_ew"). At a door you choose which envelope to
  post: the wrong one is handed back kindly ("Not ours, I'm afraid"), with no penalty.
  Everything at a door is a person reacting: a parcel is held up overhead with hearts.
- **Someone standing at their own door** gets the door's options first (collect the bag, post),
  then Talk. (Mrs Ottery stands in hers, and hid the bag until this rule.)
- **The camera** is Wren's eyes: a 3:2 viewfinder, drag or arrows to look, wheel / pinch / slider
  to zoom up to about 3x (16 degrees). What a picture catches is decided in the sim
  (`framed()`): inside 92% of the frame, nearer than the subject's range times the zoom, and no
  building in the way. Chips at the top of the viewfinder say what is in frame, `✦ new` for a
  sight not yet in the album. Photos are kept as 360x240 JPEGs in their own store (60 at most).
- **Showing** a photo to someone sets a flag for every subject in it; a case step that wants it
  moves on, otherwise they say something about the main subject.
- **The cases** (`CASES` in content.js), each a list of steps with one goal each:
  - *The Gnome Who Went Walking* (small): find Gregory on the willow island (over the stepping
    stones), carry him home to Mr Pell.
  - *Who Is Eating the Buns?* (small): photograph the floury pawprints behind the bakery, follow
    the trail across the village, photograph Biscuit with a bun at the vicarage shed, show
    Mrs Crumb. She sends buns up to the vicarage in a later round.
  - *The Pressed Violets* (small): violets only grow by the Forge door; show Ada; deliver her
    reply to Tom. Afterwards they sit together on the pond bench (a sight for the album).
  - *The Stopped Clock* (big): a gear train in the tower. Three empty pegs between the drive
    gear (2) and the hands (3); two gears mesh when their radii add up to the gap exactly, so
    the only answer is 3, 1, 2. Tap a peg to try the next gear; "too tight" and "loose" show.
  - *Marmalade's Round* (small): the cat sits 30 s at each of four places (bakery, Forge, Plough,
    mill) and walks between them; photograph her at all four.
  - *Edith's Photographs* (big): four sepia prints, rendered from the scene itself at load, from
    Edith's spots. Stand within 2.4 of her spot, within 0.24 rad of her heading, and take the
    picture: a carving is found (bird, fish, key, wheel). Holding one of her prints up in the
    viewfinder overlays it at 42%, which is how you line it up. The carvings in order I to IV
    open the mill's picture lock; inside is the bell Edith hid in the war; it is hung on the
    green and Wren rings it. Everyone gathers round it, bunting goes up, and the ending card
    shows. The round carries on after.
- **Album sights**: 17 things worth a picture (the heron, the clock, Old Jack the scarecrow,
  Ada and Tom on the bench, the bell...), the collection for its own sake.
- **Routines** (her ask, 2026-12-04: "give the people routines... they should walk around the
  village doing things"). The village keeps a gentle day of 8 minutes of play (`DAY`), starting
  mid-morning, shown only as a word in the topbar and in the light (golden late afternoon, a pink
  dusk with the lamps lit). Nothing is timed against it: it only says where people are. Each
  person has 5 to 7 slots (`ROUTINES`): indoors somewhere, or at a spot doing something (sweep,
  garden, fish, knit, read, feed the ducks, hammer at the anvil, tend the bees, post letters,
  look about), and they walk between them on the paths. Neighbours who end up near each other
  turn and chat. `STORY_MOVES` win over the routine (Ada and Tom on the pond bench in the
  afternoon once the violets are solved), and after the bell everyone gathers for 150 s.
- **Knocking.** Someone indoors is not drawn; their door offers "Knock for ...", and they come
  out onto the step and wait while Wren is near. A parcel or letter for someone indoors brings
  them out by itself. If they are out, the door has their note pinned on it ("Feeding the ducks.
  H.P."), which is how you learn where to find them; post left while they are out is thanked
  for the next time you speak to them.

## What the bot found (test/letters-to-ashfield/bot.node.js)

Two seeds, eight bags, all on foot through the real verbs: every case closes and all 17 sights
are caught in about 16 minutes of game time and 3 km of walking, so a person reading the
riddles and hunting the spots should get an hour or more out of it. The cases close by round 4
if you chase them; nothing forces you to.

## Art bible

- **Look**: a low-poly diorama, flat-shaded, everything built in code from boxes, balls, cones
  and a gable prism (`models.js`). Honey Cotswold stone, white render, brick with stone quoins,
  black-and-white timber on the Plough; thatch, slate and clay tile roofs; coloured front doors
  with brass letterboxes, flower boxes, gate signs with each house's name painted on a canvas.
- **People** have big round heads, rosy cheeks and dot eyes; a few looks per person (bun, bob,
  glasses, beard, apron, cap, shawl). Animals the same: chunky and cute.
- **Palette**: grass `#8ab85a`, the green `#9fcb66`, sky `#cfe4ef`, Post Office red `#c8352b`,
  Wren's navy `#2f4a7a`. The page is writing paper (`#fbf6ea`) with a red rule under the topbar;
  envelopes are in Caveat handwriting, titles in Fraunces.
- **Camera**: perspective, 42 degrees, from above and behind; it pulls in when a roof would come
  between it and Wren.

- **Poster** (`tools/posters/`): writing paper with an airmail edge over the green, the title in
  Post Office red outlined in navy, a stamp of the church tower and a postmark.

## Open questions

- A bicycle for the round (Neon Roll's feel): the village is small enough on foot for now.
- More mysteries for the everyday post; the case format makes new ones cheap (a few steps and
  some lines in content.js).
- Weather and the seasons, for the album (snow on the willow).
- The day has no night: dusk turns back into morning. A real night (lit windows, the Plough full)
  could be lovely but would hide people indoors for a long stretch.

## Code layout

- `content.js`: the map (roads, the pond, the stream, every building with its door), people
  and where they stand, the rounds, the subjects for the camera, Edith's spots, the clock's
  gears, the cases and what everyone says. No page access.
- `sim.js`: `createAshfield({ rnd, on })`: the solid world and the pathfinder (lib/path.js on a
  half-unit grid), walking (`steer`, `goTo`), what is near and its options, the round
  (`collectBag`, `deliver`), people (`talk`, `show`, `take`, `give`), the camera (`framed`,
  `snap`, `edithMatch`), the puzzles (`setGear`, `turnDial`, `ring`), the cases (`advance`),
  save and restore. No page access.
- `models.js`: every mesh, the village baked into one, and the live things (people, animals,
  clock face, mill wheel, bell, bunting).
- `view.js`: the scene, the follow camera and the lens, picking and walking, the prompt, speech
  bubbles, panels (bag, notebook, album), the puzzles, the ending, sound, saving
  (`letters-to-ashfield-save-v5`, photos in `…-photos-v1`), and `window.__ashfield` (also
  `__game`).
- three.js comes from the shared `../vendor/three/` (one copy for the whole site).
- Tests (`test/letters-to-ashfield/`): `bot.node.js` (reachability, the camera's sense of
  direction and walls, two whole games), `save.node.js` (a round trip, same seed same everyday
  post), `play.js` (in the page: walking, the bag from the prompt, the right and wrong envelope,
  a photo kept as an image, Edith's prints, the gears and the dials through their buttons).
