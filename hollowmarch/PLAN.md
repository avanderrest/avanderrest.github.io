# Hollowmarch: plan

A keep at the end of three roads, in 3D since 2026-12-04. Build between waves, then
hold the keep while the horde comes down the roads.

## The one loop

**Bend the road, then make it hurt, and keep the keep standing.** Walls make the horde walk
the long way; towers, knights and the keep shoot what walks past. Between waves the loot
and the keep's wage pay for the next wall, tower or a higher keep, and the defences boost
their neighbours (the smithy sharpens, the chapel steadies, towers spot for each other), so
*where* things go matters as much as what they are. Lose the keep and the run is over;
everything else can be rebuilt.

A good wave feels like watching a plan work: the horde snaking along a road you drew,
knights holding a troll still while arrows finish it. A bad wave should say why on the
board: the red-edged tile they battered through, the keep shaking at the door.

## Rules that are deliberate

- **No village** (Amber, 2026-12-04: "remove the city builder vibes and focus it on defending
  a keep"). The farm, house, tavern, market and well are gone with their gold and the
  monsters' pillaging. Gold is loot plus the keep's wage (`keepWage(n)` = 14 + 2n). An older
  save loads with those buildings taken off and their full price paid back.
- **Raise the Keep** (K, click the keep): three levels above the first (80, 140, 200g), each
  adding walls at once (20 -> 28 -> 36 -> 45), archers (4 -> 5 -> 7 -> 9 damage, faster) and
  range (2.5 -> 3.1). The model grows a course and a banner per level.
- Wave 1 will not start without an archer tower. `opening.js` checks that one tower holds it.
- Sealing every road does not stop the horde: it batters through the cheapest tile.
  Sappers ignore the detour and take walls apart; fliers ignore walls entirely.
- **Difficulty** (Amber, 2026-10-14: falling on wave 3-4 is not intended). Loot is most of
  the purse, so the wage barely moves the bot; the lever is how fast monsters toughen,
  `hpScale(n)` = 1 + 0.16(n - 1) since the village went (0.10 before, when pillaged towns and
  farms the bot paid for held it back). Bot: falls on waves 15-19 over three seeds;
  teeth.js (one tower, nothing else): falls on wave 5. Also: 100 starting gold, the keep
  mended `KEEP_MEND` 2 after each wave, wolves from wave 5, archers hitting 7.

## Art bible

- **Projection (3D since 2026-12-04):** a three.js diorama: the 8x8 board on a slab of
  countryside (pines, oaks, rocks on a margin round it) sitting on the wooden table, seen
  from the south at about 53° down with a fixed perspective camera fitted to whatever box the
  page gives. The keep is nearest the camera. One cell is one unit; the sim's coordinates
  are the scene's (cell x, y at world x - 3.5, z = y - 3.5).
- **Light:** dusk. A low warm sun from the west with soft shadows, a cool sky fill, the keep's
  torchlight (it flashes red when the horde reaches the door). Lit windows, the smithy's
  forge and the mage's orb glow.
- **Models:** every building in `models.js`, every monster and knight in `monsters.js`, all
  built in code from boxes, cylinders and cones, flat-shaded, no image files. Walls join their
  wall neighbours. Monsters and knights are drawn 1.5x life size so a goblin reads on a phone.
- **Roads:** painted into the grass picture along the sim's flow, repainted when the path
  changes; a building the horde will batter through gets a red edge on the ground.
- **Chrome:** dark wood panels and parchment rails; cold stone and banner gold
  (`--accent #ffc85c`) for anything the player owns. Palette in `style.css` `:root`; every
  building's `--tint` / `--edge` colours its hotbar slot.
- **Type:** Cinzel for titles, Alegreya for text.
- **The table** (Amber, 2026-12-04: "make more things tangible on the table"): no hotbar and
  no rails. The pieces to build stand on a felt tray beside the board (in front of it when the
  screen is taller than wide), the next wave stands on a shelf above the board's far edge
  (one figure per kind, a count under each, figures leaving as their kind has all marched),
  and the gold is a purse of coin stacks. The page keeps a top bar of stats and a bottom bar
  of hints and the wave buttons; the chronicle is an overlay behind its button.
- **2D art:** Amber's painted sheets (ASSETS.md) are no longer shown anywhere since the table
  replaced the hotbar and rails; they stay in `assets/` in case a piece wants them back.

## Open questions

- None.

## Code

- `sim.js`: all the rules, no page access. `createGame({ saved, rnd, seed, on })`.
- The board is fixed; the seed (`#seed=` in the address, kept in the save) decides the
  waves: each rolls its dice from `streamFor(seed, 'wave' + n)`, so a link replays the same
  nights. A link opened over a keep under way waits for New keep.
- `view.js`: the top and bottom bars, overlays and the frame loop; saves through
  `lib/save.js`. It lays buttons and labels over the scene: one per cell (keyboard, badges,
  hp bars), one per tray piece (`#palette`, its price), a count per monster (`#lineup`).
- `board3d.js`: the scene. Draws the buildings, roads, units and shots it is handed, fits the
  camera, and turns a pointer into a cell by ray (a building is picked by any part of it).
  A touch arms a cell first, as before; a drag of more than 12px is not a tap. A piece on
  the tray is taken with a click, or dragged and let go over a tile to build there at once
  (a finger too: the drag is the deliberate act a second tap would be).
- **The view** (Amber, 2026-12-04): the wheel zooms towards the pointer (down to 0.3 of the
  fit); a drag with the wheel held, or any drag past 12px, slides the board under the pointer;
  on touch, one finger pans and two pinch. Fully zoomed out the pan is spent and the board is
  centred again. The canvas takes every gesture (`touch-action: none`), so on a phone the page
  scrolls from outside the board.
- `models.js` (buildings, gate, trees) and `monsters.js` (the horde, knights, bones, and
  `animate()` for walking, striking, flapping, a knight laid down). three.js r186 comes from the
  shared `../vendor/three/`.
- Debug handle `window.__hollowmarch` (also `window.__game`).
- Tests: `bot.node.js`, `save.node.js`, `seed.node.js` (Node, seeded); `opening.js`, `teeth.js`,
  `walled.js`, `link.js`, `touch.js`, `scene.js` (in the page; `scene.js` clicks the canvas);
  `keep.node.js` (raising the keep, and old village saves).
