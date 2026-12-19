# Hearthvale: plan

Hearthvale rebuilt 2026-12-19 from Amber's answers: **the map is the old Reedwater's and the
gameplay is Hearthvale's.** Two things retired to git history that day: the old Reedwater —
Isla, her needs, the honesty stall, the litter and its salvage, the young and the tangled birds
(last at commit 3387803) — and the old valley Hearthvale (the 36 x 36 village this folder used
to be, last before the rename). No saves carry across from either; the new save key carries the
old `reedwater-save-v2` shape once on load.

## The one loop

**Mark out rooms round a big lake; watch the village's people row the materials over and raise
them; place someone in every bed; keep them fed and cheerful.** No money and no renown: work
earns goods for the shared barn. The green is the store until a barn stands; every barn holds
more. Fields
and pens you paint; the fisher rows out and the catch feeds the meals.

Good feels like: a bedroom on the far shore and another on an island, a fisher's skiff crossing
the channel at dawn with the catch rattling in the bow, and every bed you laid out slept in.

## Amber's calls (2026-12-19)

- Replaces the old Reedwater; later the same day she chose the name **Hearthvale** for it, and
  the old valley Hearthvale was retired to git history in the rename.
- **The map from the old Reedwater**, the heart of the gameplay from the old Hearthvale:
  **mark out, they build**.
- **A builder's eye, no Isla** — a free camera over the whole lake; nobody is walked about.
- **Starts empty**: no people and no homes until one is placed. **Until someone sleeps under
  a roof**, what you place goes up at once (a kitchen-first village still gets its bedroom
  free; the founding rooms must not depend on stores nobody can refill yet); once a bedroom
  stands, rooms are built for its sleepers, Hearthvale's way. And the first settler may come
  **before any bed** — camping by the green, glum about it, but building — so the village can
  never be stuck, however oddly its founder orders the rooms.
- **People placed from beds**, Hearthvale's rule: every bed is room for one more person, whom
  you place yourself, with a trade if a workplace has a place free.
- **No money, a shared barn**; renown is dropped — rooms are all open, work earns goods.
- **No wagon**: the old valley's cart is gone. The green itself is the store — goods are
  fetched from and delivered to the clearing, and the barns take over as they stand. The
  green's cell stays clear, and **nothing may shut the store in**: the flood from it must keep
  everything it could reach, less a placement's own ground — the same monotone rule the
  doorways get, so no run of fine placements can wall the village's larder in bit by bit (a
  room laid over a doorway is a passage, as for the doorways).
- **Villagers row themselves**; the only lake life kept is **fishing, and fishing feeds the
  village**. No litter, no creatures, no needs of a one-person life.

## Rules that are deliberate

- **The land** is 160 x 146 fine cells of one unit, from the seed alone (the old Reedwater's
  generation: a wobbly ellipse on harmonics 2-6, a channel running off the map at both ends,
  bays round the north and the ends, two islands; `region` 1 home shore, 2 far shore, 3 and 4
  the islands). Building runs on a grid of **4 x 4 fine cells** (40 x 36 build cells of 4
  units, matching Hearthvale's cell); a build cell takes a room only when all sixteen of its
  fine cells are land.
- **Rooms** snap to build cells (1x1, 2x1 or 2x2, R to turn) with one doorway in the front of
  the first cell. Walls stand on cell edges between a room and anything that is not the same
  room; **Arch** opens one, **Window** glazes one. Rooms of the *home* kind joined by arches
  are one **household**; a wall between two kinds takes the sturdier look. Fixtures stand
  clear of the walking lines and of the middle of each end wall.
- **Nothing may cut a doorway off**, and the reach test now rows: the reach flood runs over
  walkable *and* rowable cells, so a doorway is reachable when a route may cross the lake.
  Pathing itself runs on the **fine grid** (160 x 146, one-unit cells) — the woods stand trunk
  by trunk and would wall whole build cells off — with a build cell's edge walls checked only
  where a step crosses cell boundaries. Foresters never plant where a grown tree would cut
  anywhere off (same flood).
- **Crossing**: anyone can row, at about 6 units a second against a 4.4 walk — the lake is a
  road, not a wall. A route that runs over water is walked to the bank, rowed across and walked
  on; a skiff is drawn under whoever is afloat. Banks and the channel's eddies are scenery, not
  rules. A tree or rock stands in the way of a build cell until it is marked and cleared (the
  woodcutter rows out to fell one on an island).
- **Storage is per good**: the green holds 50 of each, every barn 100 more. The village starts
  empty — the green and the stores, and nothing else.
- **Building**: a placed room is a site. Anyone without a trade builds all day; everyone else
  builds for the hour after lunch. Builders fetch up to 6 of what the site still needs, then
  work off its builder-hours, walking and rowing the whole route. A site that is removed gives
  back what was carried to it; a finished one half its cost.
- **People**: one to a bed, placed from the People tab at the green. A trade needs a free place
  at a finished workplace; a person can change trade or move out from their card.
- **The day**: up at 6, work 7:30 to 12, lunch, (build hour to 14), work to 18, supper, the
  evening at the tavern, library, parlour, a bench or the green, bed at 22. The small hours
  run 8x once everyone is abed. 30 real seconds to an hour.
- **Work** comes in stints (1 to 2 hours): plots and crafts fill the workplace's out-tray and
  the worker carries it to the nearest store at 6; crafts fetch their inputs first; the
  woodcutter fells the nearest reachable tree and carries 3 logs; the miner takes 2 stone a
  stint from a rock of 8; **the fisher** rows out from the boathouse and fishes the open water —
  deep water over 7 from any bank is the best catch — then carries the catch to the nearest
  store.
- **Food**: two meals a day (lunch, supper), the best food first: stew, bread, eggs and milk,
  **fish**, grain. Fish as well as bread or stew is "ate well"; a meal at a home's dining table
  cheers. Hungry after 20 hours without.
- **Mood** is Hearthvale's: 50 plus its reasons — hunger -15, no bed -10, no water -6, comfort
  +1.5 a kind of furniture, a maid-tidy home +4, a parlour +3, friends +2 each to 6, the tavern
  +4, a book +3, guards +2 each to 6, a trade +3 — and mood sets work speed (0.75x to 1.25x).
  **Friends** stay as numbers per pair: a chat +8 once a day, housemates +3 a morning,
  workmates +2; 30 is a friend.
- **Touch and pen** as Hearthvale's pass: one finger pans, two fingers pinch to zoom, twist to
  turn and slide to tilt; first tap shows where a thing would go, second tap places; **Turn**
  floats above the strip. No walking stick — nobody is walked.

## Art bible

- **The map** is Reedwater's: chunky low-poly, flat-shaded, baked per layer except what moves
  or glows; warm greens and teal water; the lake runs on past both ends into the haze, the land
  beyond it four slabs that leave the channel open.
- **Buildings and people** are Hearthvale's: 8 rows to a 3-unit storey, cream plaster homes
  with dark timber posts, honey-brown planks on workplaces, castle grey; gable roofs red on
  homes, thatch on workplaces; the peg people, 1.75 tall, a tunic colour and a mark per trade.
- **Palette**: Reedwater's warm greens and teal water under the old Hearthvale's plaster `#efe4c8`,
  planks `#c8a46e`, roof `#b4533a`, thatch `#e0c06a`; sky `#bfe0ef` (night `#1c2440`), lamp
  light `#ffcf6e`. The skiff is Reedwater's boat, plain, without Isla's oars-andsitter dress.
- **Light**: Reedwater's sun and day/night over the old Hearthvale's lamps — warm at dusk, windows and
  lamps glow after dark, five point lights follow the lamps nearest the camera.
- **Poster**: the old Reedwater's pink dawn between the bulrushes stays.

## Open questions / findings

- From the old Hearthvale, carried over as watch-points: the first week is slow and the second fast;
  the bot lays rows of identical bedrooms; grain piles up without a granary cap; fixed room
  furniture cannot move yet. With renown gone, growth is uncapped — the bot's answer (a field
  per four people, a bedroom only when every bed is taken) is a reasonable player instinct too.
- The bot did reach across the water: a bedroom on the far shore and a 1x1 kitchen on an island
  on all three seeds (the island's old tree had to be marked and felled first). A hand-laid
  village there is still the real test.
- **Storage caps growth**: grain stops at the green's 50 until a barn stands, and the bot had
  to hoist the barn up its build order. A player will feel this as "build a barn first" — fine,
  but watch.
- **Stone runs out silently** — *it did, and the playthrough caught it*: a marked rock is now
  worked wherever it stands (marking is the player asking for that one by name, and the crew
  rows out); unmarked ones stay within the mason's reach. The play case marks its way through
  the famine, as a player would.
- **Logs evaporate at full stores** — the woodcutter keeps felling; no work-stop when storage
  is full.
- The woods are dense: any plot wants deliberate clearing (the bot cleared ~90 build cells
  round the green over three weeks). Watch the feel in play.
- The fisher sits afloat the whole stint while fishing — most of the village's rowing is theirs.
  A second skiff moored at an idle boathouse might be lovely.
- A boathouse with no fisher stands idle; fine.

## Code layout

- `world.js`: the seeded land and lake from the seed alone — fine cells, build cells, regions,
  the green, the nature (initial trees and rocks). No page access.
- `pieces.js`: the catalogue (rooms, plots, singles, jobs, goods, furniture, looks), footprints
  and turning, room-local to world, edge keys — the old Hearthvale's, plus the **boathouse**,
  the **fisher** trade and the **fish** good. No page access.
- `sim.js`: `createHearthvale({ saved, rnd, on })`: pieces and edges on the build grid, reach
  and pathing on the fine grid (walking and rowing), building, people and their day, mood, food
  and fishing, `newGame(seed)`, `serialize()` / `restore()`. No page access.
- `models.js`: every mesh from boxes and cylinders — the map, water and skiffs from the old
  Reedwater, walls in instanced batches, buildings and peg people from the old Hearthvale.
- `view.js`: the free builder camera, the build strip, cards, day and night, saving
  (`hearthvale-save-v2`, carried once from `reedwater-save-v2`), the debug handle
  `window.__hearthvale` (also `window.__game`).
- three.js comes from the shared `../vendor/three/`.
- Tests (`test/hearthvale/`): `bot.node.js` (three weeks on three seeds, building across the
  water), `rules.node.js` (rooms, arches, doorways, the reach test rowing, the empty start),
  `save.node.js` (a round trip, a seed is a place), `play.js` (the whole catalogue played on
  the page: every room built, every trade staffed, every good made, as a player would), and
  `scene.js` in the page.
