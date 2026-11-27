# Village Sim: plan

A cosy English village seen from straight above with the roofs off, after Prison
Architect: you draw foundations as rectangles, choose what each room will be, and place
the objects that make it work. You can watch everyone inside going about their day.
Villagers have needs, and they walk to wherever meets them. Shops sell to them, but only
while they have stock; staffed allotments supply local goods directly. The village thrives
when you give it what it asks for.

## The one loop

**Draw a foundation → choose its use → furnish it → someone takes a job there → an
allotment supplies the shops → villagers walk over to meet a need → the
till rings → the parish purse grows → you draw the next room.** On top of that, the
**wants board** always shows three things
the village is asking for ("somewhere for a cuppa near the green", "nobody hungry for a
whole day", "six flower beds"). Each one you meet pays a grant and a star of
**standing**. Standing unlocks the next buildings and services.

Good feels like: you see a red bar on the needs panel, you work out that the tea room
is too far from the cottages, you draw a second one by the green, and the next
afternoon the bar is green and the village is busy.

## Rules that are deliberate

1. **A need is met only by a place, and distance is what it costs.** Each villager
   scores their needs by how urgent each is against how long the walk is, then goes to
   the best place (utility AI, not a timetable). If a need has no place within reach,
   it goes unmet and the needs panel shows it. Paths make walking faster, so the layout
   is the game.
2. **No stock, no sale.** Every business holds stock of its own goods. When stock runs
   low it orders from a staffed allotment, paying the grower from its till; local stock
   moves directly to the shop. Allotments grow groceries, flour, tea, ale and veg, while
   bakeries turn flour into bread. An empty shop turns customers away, and that shows on
   its card.
3. **The parish purse is funded from taxes** (Amber, 2026-11-15). Each business keeps a
   till: its sales go in and its supply orders come out. Every evening the parish takes
   **rates**, a share of that day's takings, and **council tax** on every occupied
   cottage. You set the rate: Low, Fair or High. A higher rate fills the purse faster,
   and every villager's mood pays for it. Buildings, decor and grants come out of the
   purse. A shop whose till runs dry can't order supplies. Villagers carry no money of
   their own.
4. **The starting population is fixed.** Three villagers begin the game; nobody new
   arrives. They can still leave if they are unhappy. Standing and grants unlock
   buildings, not population growth. The evening notice says what is short. Wants on the
   board that stay unmet for too long lower everyone's mood a little, so you can ignore
   them for a while but not for ever.
5. **Rooms need the right objects.** A bed houses one villager, a counter creates a
   staff position, a shelf adds stock capacity, and a bakery needs an oven to bake.
   Tea rooms and pubs need tables and chairs to meet company needs. Objects occupy
   floor squares and must leave a route through the room.

## First playable (one sitting)

- **Map:** 44x32 tiles, seeded from `#seed=`. There's a green, a pond, hedgerows and trees,
  surrounded by open countryside with no road. Three villagers and 1 star of standing to start,
  plus a purse.
- **Tools, tap only:** Foundation (draw a rectangle), Rooms (choose a type, then tap a
  foundation to assign it), Allotment (also drawable directly), Objects (place beds,
  counters, shelves, ovens, tables and chairs), Path (drag, or tap one end and then the
  other), Decor, Clear and Look. Allotment drawing starts at one tile and
  grows as you drag. The Villagers & jobs menu assigns or changes work. Pinch or +/- to
  zoom, two fingers or the Look tool to pan. Speed: pause, 1x, 3x.
- **Places:** a room's size sets its maximum capacity; furnishings set its actual
  capacity and services.
  Objects can be added to both custom rooms and compatible ready-made rooms; in a
  ready-made room, beds, counters and shelves add capacity to its preset furnishings.
  - Cottage: each bed houses one villager.
  - Allotment: a counter lets a gardener grow local goods for the shops.
  - Grocer: a counter staffs it; shelves hold allotment-grown veg and groceries. Meets hunger.
  - Bakery: a counter staffs it, an oven bakes bread from allotment-grown flour, and shelves
    hold stock. Meets hunger and supplies the tea room.
  - Tea room: a counter staffs it, shelves hold tea, and tables with chairs meet company
    needs; it also sells food.
  - Pub: a counter staffs it, shelves hold ale, and tables with chairs meet company needs.
  - A villager roster lists everyone and provides a job selector for each.
  - Decor: flower beds and benches, which add cheer to the tiles around them.
- **Needs (4):** hunger, rest (a bed at home), company (the pub, the tea room, a bench
  near someone else) and cheer (pretty surroundings, a stroll on the green).
- **Day:** sleep 22:00–07:00, work 09:00–17:00 for anyone with a job, and needs the
  rest of the time. If a need gets urgent, they break off work to meet it.
- **Season:** 20 days of spring. On the last afternoon the Best Kept Village judges
  come round and mark you on standing, mood and cheer. You get a rosette, and you can
  carry on playing.
- **Panels:** the needs bars (village-wide, red when short), the wants board, the purse,
  a Villagers & jobs roster, a card for whatever you tap (a person's needs and what
  they're off to do now; a place's furnishings, staff, stock and orders), and the
  evening notice.

Not in the first playable: going indoors as a person, crime, seasons after
spring, wages.

## Art bible

- **Projection:** straight top-down, 24 px tiles, and the roofs are off, as in Prison
  Architect. Walls occupy a one-tile border around each room, leaving the floors and
  furniture inside. Each kind of place has its own floor (flagstones, boards, lino).
  Furnishings are individually placed and drawn in code; the ready-made room shortcuts
  keep their preset furniture.
- **Painted in code**, no image files. `images/minigames/cc0/` only has Kenney's 3D kits
  now (city, car, mini-shop and mini-characters), which are the wrong projection, and
  Furrow's Tiny Town sheets would make it look like Furrow.
- **Palette:** spring greens, warm red brick, cream render, slate grey, and bunting
  colours for the accents. People are seen from above: a round head (hair colour), the
  shoulders in a coat colour, and a small bobbing walk.
- **Light:** a warm tint at dawn and dusk, and blue at night with the windows glowing.

## Open questions

- The display name is "Village Sim", to match the folder. If the village gets a proper
  name, rename the folder with it.

## Code

- `lib/path.js` (new, shared): grid A* (typed arrays, a binary heap, diagonals that
  don't cut corners, a cost per cell) and the flood fill that blocks a placement if it
  would cut a door off. Lifted from Furrow, but Furrow isn't touched.
- `sim.js`: `createVillage({ rnd, on })`. It holds the map, the places, the villagers
  and their utility AI, local stock and orders, the wants board, the clock,
  the judging, and `serialize()` / `restore()`. No page access.
- `view.js`: the canvas cutaway, the tools, touch and pen input, the panels, sound, and
  `expose('village', …)`.
- `construction.node.js` and `construction.js`: functional furnishing rules and the
  live foundation, Objects picker, and villager job menu.
- Tests in `test/village-sim/`:
  - `bot.node.js`: plays a seeded season by building for what the wants and needs ask
    for. It checks that no new people arrive, nobody is left starving, local supply reaches
    the shops, and the judges come.
  - `save.node.js`: a save round-trips, and the same seed gives the same village.
