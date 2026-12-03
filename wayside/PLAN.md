# Wayside: plan

A road-laying walk, after Loop Hero and Carcassonne, seen from up behind your shoulder since
2026-12-03 (top-down before that; first person was built and dropped the same day: the top-down
felt like a journey, first person more involved, and this sits between). Pick one of three
cards, lay it on the square in front of you, walk onto it. The coast runs east chapter after chapter, each ending in a barrier with
one way through, and every third chapter has a dark lighthouse to light.

## The one loop

**Lay a card, walk onto it, find out what was under the mist.** Each chapter is a small
errand puzzle: a river wants a boat (oars → fisherman), a wall wants a key (mushrooms →
hermit), a gorge wants planks (axe → woodcutter), a briar wants honey, a mountain wants a
lantern (pick → miner). Every errand can also be bought from the pedlar or fought through.

Good feels like: reading a signpost, knowing what you are looking for, and laying the road
north for a while because something up there is worth it.

## Rules that are deliberate

- A square pays out coins once. The wishing well gives three back the once at most; after
  that a coin in is only ever a wish (`coins.node.js` walks every card twelve times).
- One card laid per new square stood on (`cell.trod`). Walking is free and never rationed,
  but old ground earns nothing (her call when it went 3D). If nothing untrodden
  that you could enter is in reach, laying comes back by itself (`newGroundInReach`;
  `trod.node.js`).
- What the land says is never in your way unless it is attacking you. A traveller, signpost,
  smith, pedlar, well, shrine, toll keeper or a lit lamp speaks in a panel at the top of the
  screen; you can answer it or walk on, which closes it (someone on your square: when you leave
  the square; someone you walked into: when you step back). Fights take the whole screen, and
  so does what you open yourself (How to play, New journey, choosing a companion). `talk.js`.
- A card goes on the square you face, never anywhere else. With a mouse, pointing at a card
  shows its ghost there and a click lays it; with keys or a finger, pick it once to see the
  ghost and again (or Space) to lay it.
- The land is still squares. You walk freely inside your square; crossing into the next is
  the sim's step (`tryMove`), so everything that happens on arrival still happens. You
  stop 0.24 short of anything you cannot walk into (open ground, a shut barrier, a toll,
  the woods off the road), and leaning on it once is the bump that turns a card over,
  opens a gate you hold the key to, or asks the toll.
- Falling is not losing: you wake at the last campfire or lighthouse, and every card you
  laid is still there.
- The only thing that carries between walks is lamps lit, all told: each milestone adds a
  card kind to the deck for good (`LAMP_CARDS`).
- The land is the seed's. Each chapter is laid out from `streamFor(seed, 'ch' + i)`, so a
  `#seed=` link is the same coast for whoever opens it, however they lay their road.
  Card draws, fights and finds come from separate dice.
- An action card picked when the rest of the hand is action cards too has nothing to swap,
  so it goes back in the deck for a fresh card (a hand of three Sliplines once stopped the
  walk for good; `dead-hand.node.js`).
- A companion (Maren, Brin, Ivo) lays one card after each of yours, walks only on ground
  that is face up, joins fights when alongside, and opens one kind of barrier for free.

## Art bible

- **Projection:** a fixed follow camera (three.js, `scene.js`) 5.6 squares from you, up behind
  your shoulder, tilted about 34° down and always looking east, so up the screen is always the
  way the road runs (her call: the camera does not turn), field of
  view 64° (wider on a tall screen). The point it looks at, just ahead of you, is pinned 38% of
  the way down the screen (`setViewOffset`), so you stand above the hand with the road ahead
  above you. You are a block figure like everyone else, facing the way you walk. Anything tall
  on a square between the camera and you is cut away (its floor stays), so you are never hidden.
  The land is drawn 420 px tall and blown up with nearest-neighbour, so it reads as chunky pixels.
- **Pixels as material:** every ground is its 16x16 base from `sprites.js` on a square of
  floor, with the road painted in as the top-down game drew it. Whatever stands on a card is
  a flat cut-out of its sprite that turns about its upright to face you (`SIZE` in
  `scene.js` says how tall; pines 1.15), except the things you would walk round, which are
  low-poly models in `models.js`: the buildings (cottage, shed, mine, tent, well, shrine,
  lighthouse) fill their square with walls and roofs, painted face by face in code at 16 px a
  square in PAL letters with a black outline, after their sprites' colours; every person is a
  figure of blocks built from `PEOPLE` in `sprites.js` (hat, cloth, trousers, what they carry),
  who turns to look at you, steps aside if you stand where they stand, and swings arms and legs
  when walking; the lookout hill is a grassy eight-sided mound you walk up (`hillHeight`), and
  from the top the haze stands 2.4 times further off. Ground cover
  (flowers, tracks) is painted into the floor instead. Wall, gate, briar and mountain are
  boxes clad in their own ground, with the gate or cave mouth on the east and west faces;
  opened, they become a floor under a lintel. The river sits a little low and flows, a
  texture pixel at a time; the gorge drops away.
- **Palette:** the `ART.PAL` letters in `sprites.js`. Night-blue (`#080a16`) is the sky,
  the haze and the mist. Stars overhead; a lit lighthouse glows.
- **The mist** is a low fog bank: five thin veils (0.1 to 0.82 up) over every square not yet
  face up, drawn from one soft-edged map (`paintBank`). Looking down through all of them hides
  the ground; a face-down card shows only as a dark silhouette (`SILHOUETTE`), so whatever is
  tall (a mountain, a roof, a pine, a bear) pokes up out of the mist before you can tell what it
  is. That is the "anything could be round the corner" of the top-down game.
- **Companions:** Maren (blue hat, pink coat), Brin the Forager (green hood, moss coat,
  basket), Ivo the Tinkerer (dark cap, blue coat, wrench); `COMPANIONS[id].sprite`.
- **Marks:** the square you face is outlined in yellow when you may lay there (dotted when
  not), and the card you hold stands on it as a ghost. Slipline targets are outlined purple.
- **A new card** needs a sprite, a spent sprite if it can be used up, and a base ground. The
  `art` test fails on any name that draws nothing.

## Code

- `sim.js`: `createWayside({ saved, best, seed, rnd, on })`, no page access. Dialogues are
  data (`w.dlg`: title, say, options) and `w.chooseOption(i)` picks one. A fight's pause
  between turns is the view's: the sim emits `battle-wait` and the view calls
  `battleResolve()` after it.
- `scene.js`: the land in three.js, built from the sim around wherever you stand (nine
  columns behind, twelve ahead, two rows of woods either side), rebuilt per square only
  when that square changes. Also the companion's cut-out, the marks, and `pick()` (the
  square under a point on the screen).
- `view.js`: walking (where you stand, which way you face, the camera's turn and tilt, the
  sim's square under you), input (keys, clicking an open square beside you, pointing at and
  clicking cards, the thumb stick), the talk panel, the tray, the
  minimap (the old top-down painter, small) with the pack's icons under it, the overlays, and the two timers (the
  companion's idle turns, and walking them over to a fight).
- `models.js`: the buildings, the people and the lookout hill as low-poly models with faces
  painted in code; `hillHeight()` for how high you stand on a hill.
- `vendor/three/`: three.js r186, Wayside's own copy (same file as Hearthvale's).
- Debug handle `window.__wayside` (also `window.__game`); `__wayside.sim` is the sim.
  `walk(fwd, strafe, seconds)`, `face(dir)`, `pickCard(i)` and `faced()` drive the same code
  the keys do.
- Tests: `bot.node.js` (five seeds walk six chapters and light a lamp), `save.node.js`
  (round trip, same seed same coast, old saves), `trod.node.js` (the new-square rule and its
  valve) in Node; `art.js`, `chapters.js`, `three-d.js` (the land draws; lay, walk, stop
  short; the hill rises), `pack.js` (what you pick up shows in the pack), `talk.js` (meeting someone does not stop you;
  a fight does) in the page.
## Open questions

- Frame rate on a real GPU (her Surface) is untested; headless software GL draws it fine.
  If it stutters, lower `RES_H` in `view.js` or `AHEAD` in `scene.js` first.
- The wall poster (`images/posters/wayside.jpg`) is her own art of the top-down board; the
  thumbnail is the follow view now. Whether the poster wants redoing is her call.
- The camera's distance, tilt and aim (`CAM_R`, `AIM_AT` in `scene.js`, `TILT` in `view.js`)
  were set by eye from screenshots; tune them after she has walked it.
