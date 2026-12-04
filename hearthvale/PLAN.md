# Hearthvale: plan

A cosy village life sim in 3D, built 2026-12-03 from two games: Furrow's living village (a
seeded valley, a shared barn and no money, villagers who keep their own day and raise what you
lay out, and taking anyone's place for a day) and Creator Rooms' toy-brick rooms (snapped
together on a grid, joined with arches, furnished, and walked round inside). It replaced Furrow
on the wall; Creator Rooms was removed the same day, so this is where its ideas live now (its
code is in git history, last at commit 8beefba).

## The one loop

**Lay a room out, watch the villagers raise it, move someone in, make it lovely.** From above
you snap rooms and drag out plots; the villagers carry logs and stone over from the cart or
barn and build them. Every bed is room for one more person, whom you place yourself, with a
trade if a workplace has a place free. Work earns renown, and renown opens the finer rooms.
Then click anyone and walk in their boots.

Good feels like: a home of three rooms joined by arches, a rug and a lamp in each, its two
villagers cheerful at their own dining table, and you having laid every brick of it out.

## Amber's calls (2026-12-03)

- Replaces **Furrow**; Creator Rooms was then removed too (her call, later the same day).
- **Mark out, they build** when the materials are in the barn.
- **Seeded valley, 3D**: Furrow's valley (river, woods, rocks), `#seed=` links.
- **Toy bricks, in code**, Creator Rooms' look. No image files.
- **No money, a shared barn.**
- **Every job from both games**: Furrow's trades and Creator Rooms' roles.
- **Grow the village and decorate homes.** Unlike Furrow, *you* place new people, and the most
  you can have is set by the beds (jobs are optional).
- **Snapped from rooms**, arches and windows between them.
- **Gentle hardship**: short food or water makes people glum and slow, never gone.
- **An empty valley and materials** to start; the first bedroom stands at once (so there is
  somebody to build the rest).
- **Plots you paint** for fields and pens; **Furrow's daily schedule**; **no seasons** yet.

## Rules that are deliberate

- **The valley** is 36 x 36 cells of 4 world units, generated from the seed alone: a river two
  cells wide east of the green with one bridge, woods and rocks in clumps, and enough of both
  within reach of the green. The cart stands on the green and holds the first stores.
- **Storage is per good**: the cart holds 50 of each, every barn 100 more. It used to be one
  shared total, and a busy miner filled the cart with stone so the grain had nowhere to go.
- **Rooms** snap onto cells (1x1, 2x1 or 2x2, turned with R) and are built with one doorway in
  the front of their first cell. Walls stand on cell edges between a room and anything that is
  not the same room; **Arch** opens one, **Window** glazes one. Rooms of the *home* kind joined
  by arches are one **household**. A wall between two kinds takes the sturdier look (castle
  stone over work boards over home plaster).
- **Fixtures** come with each room (beds, a stove, a loom...) and stand clear of the lines
  people walk between cell centres and of the middle of each end wall, so an arch can join
  rooms end to end. An arch is refused where a fixture would stand in the doorway.
- **Nothing may cut a doorway off.** A room or blocker that would leave any doorway unreachable
  from the cart is refused (a room *on* a doorstep is fine: the doorway then opens into it).
  A room whose own doorway nobody can reach shows yellow and builders skip it. Foresters never
  plant where a grown tree would cut anywhere off, and count saplings as the trees they will
  be (two bot runs found bedrooms walled in by rings of trees).
- **Building**: a placed room is a site. Anyone without a trade builds all day; everyone else
  builds for the hour after lunch. Builders fetch up to 6 of what the site still needs, then
  work off its builder-hours. A finished room is worth 2 renown. A site that is removed gives
  back what was carried to it; a finished one half its cost.
- **People**: one to a bed, placed from the People tab at the cart. A trade needs a free place
  at a finished workplace; a person can change trade or move out from their card.
- **The day**: up at 6, work 7:30 to 12, lunch, (build hour to 14), work to 18, supper, the
  evening at the tavern, library, parlour, a bench or the green, bed at 22. The small hours
  run 8x once everyone is abed. 30 real seconds to an hour: about nine minutes a day.
- **Work** comes in stints (1 to 2 hours): plots and crafts fill the workplace's out-tray and
  the worker carries it to the nearest store at 6; crafts fetch their inputs first; the
  woodcutter fells the nearest reachable tree (marked ones first) and carries 3 logs; the
  miner takes 2 stone a stint from a rock of 8. Each stint is worth 0.25 renown; the
  librarian and royal earn more.
- **Food**: two meals a day (lunch, supper), the best food first (stew, bread, eggs and milk,
  grain). Bread or stew is "ate well"; a meal at a home's dining table cheers. Hungry after
  20 hours without (supper to lunch is 18).
- **Mood** is 50 plus its reasons, shown on the card: hunger -15, no bed -10, no water -6,
  comfort +1.5 a kind of furniture (10 kinds), a maid-tidy home +4, a parlour +3, friends
  +2 each to 6, the tavern +4, a book +3, a haircut +6 for three days, guards on watch +2
  each to 6, a trade +3. Mood sets work speed (0.75x to 1.25x).
- **Friends**, kept simple as in Furrow: a number per pair; a chat (once a day a pair) +8,
  housemates +3 a morning, workmates +2. 30 is a friend.
- **Walking**: click a villager, Walk as. Their AI stops; WASD (or the stick) walks, relative
  to the camera; E does what the pill says: fell a tree or break a rock (anyone can), work at
  your own fixture, build at a site, sit, eat at a table, lie down (sleep till morning at
  night), talk (+8 once a day). Walls in front of the camera drop to knee height; nearby
  roofs lift.
- **Touch and pen** (touch pass 2026-12-04): one finger pans, two fingers pinch to zoom, twist
  to turn and slide up or down together to tilt. A finger's first tap shows where a thing would
  go and a second tap on the same spot places it; a Surface pen that hovered there places with
  one tap, as a mouse does. **Turn** floats above the strip on the right (R on a keyboard), so a
  phone never has to scroll the strip for it. Walking has the stick bottom left (any-pointer:
  coarse) and the action pill bottom right. On a phone the clock tucks under the name so the
  topbar is one row; in a short window (a phone on its side) the strip's buttons lie flat.
  Remove is sticky at the right end of the tabs, so the tabs scroll under it rather than
  pushing it off a phone. The stock chips' names are tooltips for a mouse; a tap on any chip
  writes every name out for five seconds.
  `test/hearthvale/touch.js` drives all of it with touch and pen pointer events.

## Art bible

- **Projection**: a free three.js camera. Build mode is a tabletop (drag, turn, zoom); walk
  mode follows from behind. The ground is a tile per cell with a slight check.
- **Bricks**: 8 rows to a 3-unit storey, 0.04 joints, staggered. Home walls are long cream
  plaster blocks with dark timber posts, workplaces honey-brown planks, the castle grey bricks.
  Gable roofs (red tiles on homes, thatch on workplaces), flat battlements on castle rooms.
- **People**: Creator Rooms' peg figure, 1.75 tall, a tunic colour and a mark per trade
  (straw hat, helm, crown, chef's hat...), five hairdos the barber changes, skin and hair from
  small palettes.
- **Palette**: grass `#6aad4e`, water `#4f9fd1`, plaster `#efe4c8`, planks `#c8a46e`, roof
  `#b4533a`, thatch `#e0c06a`, sky `#bfe0ef` (night `#1c2440`). Warm lamp light `#ffcf6e`.
- **Light**: sun across the day, warm at dusk, windows and lamps glow after dark, and five
  point lights follow the lamps nearest the camera.

## Open questions / findings

- The bot village reaches 30 people and every trade by about day 20, renown 320 to 390,
  mood in the mid 60s. The first week is slow (6 people) and the second fast; that may want
  smoothing once Amber has played it.
- The bot builds rows of identical bedrooms, which says nothing about how a person will lay a
  village out. The thumbnail is from a bot village; a hand-laid one would make a better poster.
- Grain piles up (400+ by day 21) because the bot staffs a field per four people; a player
  will feel no pressure from food after the first week. Maybe a granary cap, or meals that
  want variety.
- Fixed room furniture cannot be moved yet (Furrow could); only bought furniture comes and
  goes.

## Code

- `pieces.js`: the catalogue (rooms, plots, singles, jobs, goods, furniture, looks), footprints
  and turning, room-local to world, edge keys. No page access.
- `sim.js`: `createHearthvale({ rnd, on })`: the valley, pieces and edges, reachability,
  building, people and their day, mood, walking, `serialize()` / `restore()`. Its own A*,
  because walls stand on cell edges (lib/path.js only knows walkable cells).
- `models.js`: every mesh from boxes and cylinders; walls in instanced batches whose upper
  rows can be cut away per wall.
- `view.js`: the scene, camera, build strip, cards, walking, day and night, saving
  (`hearthvale-save-v1`), the debug handle `window.__hearthvale` (also `window.__game`).
- Tests (`test/hearthvale/`): `bot.node.js` (three weeks on three seeds), `rules.node.js`,
  `save.node.js`, and `scene.js` in the page.
