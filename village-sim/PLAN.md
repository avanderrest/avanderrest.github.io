# Village Sim: plan

A cosy English village seen from straight above with the roofs off, after Prison
Architect: you draw the buildings as rectangles and lay the paths, and you can watch
everyone inside going about their day. Villagers have needs, and they walk to wherever
meets them. Shops sell to them, but only while they have stock, and stock has to be
carried in. The village grows when you give it what it asks for.

## The one loop

**Draw a place → someone takes a job there → it orders supplies → a porter carries them
in → villagers walk over to meet a need → the till rings → the parish purse grows → you
draw the next place.** On top of that, the **wants board** always shows three things
the village is asking for ("somewhere for a cuppa near the green", "nobody hungry for a
whole day", "six flower beds"). Each one you meet pays a grant and a star of
**standing**. Standing unlocks the next buildings and brings newcomers down the lane.

Good feels like: you see a red bar on the needs panel, you work out that the tea room
is too far from the cottages, you draw a second one by the green, and the next
afternoon the bar is green and the lane is busy.

## Rules that are deliberate

1. **A need is met only by a place, and distance is what it costs.** Each villager
   scores their needs by how urgent each is against how long the walk is, then goes to
   the best place (utility AI, not a timetable). If a need has no place within reach,
   it goes unmet and the needs panel shows it. Paths make walking faster, so the layout
   is the game.
2. **No stock, no sale.** Every business holds stock of its own goods. When stock runs
   low it orders more, and the order is paid out of the purse. The van drops the crates
   at **Lane End**, or a local producer (an allotment) makes them. Nothing moves until
   a porter carries it in. An empty shop turns customers away, and that shows on its
   card.
3. **The parish purse is funded from taxes** (Amber, 2026-11-15). Each business keeps a
   till: its sales go in and its supply orders come out. Every evening the parish takes
   **rates**, a share of that day's takings, and **council tax** on every occupied
   cottage. You set the rate: Low, Fair or High. A higher rate fills the purse faster,
   and every villager's mood pays for it. Buildings, decor and grants come out of the
   purse. A shop whose till runs dry can't order supplies. Villagers carry no money of
   their own.
4. **Growth is earned.** A newcomer arrives only when there is a spare bed and the
   village's average mood is above the line. The evening notice says what is short.
   Wants on the board that stay unmet for too long lower everyone's mood a little, so
   you can ignore them for a while but not for ever.

## First playable (one sitting)

- **Map:** 44x32 tiles, seeded from `#seed=`. The lane comes in from the east to Lane
  End (where the van stops and newcomers arrive). There's a green, a pond, hedgerows and
  trees. Three villagers and 1 star of standing to start, plus a purse.
- **Tools, tap only:** Path (drag, or tap one end and then the other), Build (pick a
  kind, then drag a rectangle or tap two corners), Decor (tap to place), Clear, Hire
  (tap a person, then tap a place), and Look (tap anything for its card). Pinch or
  +/- to zoom, two fingers or the Look tool to pan. Speed: pause, 1x, 3x.
- **Places:** a place's size sets how much it holds (beds, seats, staff).
  - Cottage: beds.
  - Allotment: a gardener grows veg for the grocer.
  - Grocer: veg, plus groceries off the van. Meets hunger.
  - Bakery: flour off the van, bakes bread. Meets hunger, and supplies the tea room.
  - Tea room: tea off the van, bread and cake from the bakery. Meets company and
    hunger.
  - Pub: ale off the van. Meets company in the evenings.
  - Lane End: always there, and the porters work out of it.
  - Decor: flower beds and benches, which add cheer to the tiles around them.
- **Needs (4):** hunger, rest (a bed at home), company (the pub, the tea room, a bench
  near someone else) and cheer (pretty surroundings, a stroll on the green).
- **Day:** sleep 22:00–07:00, work 09:00–17:00 for anyone with a job, and needs the
  rest of the time. If a need gets urgent, they break off work to meet it.
- **Season:** 20 days of spring. On the last afternoon the Best Kept Village judges
  come round and mark you on standing, mood and cheer. You get a rosette, and you can
  carry on playing.
- **Panels:** the needs bars (village-wide, red when short), the wants board, the purse
  and stock, a card for whatever you tap (a person's needs and what they're off to do
  now; a place's staff, stock and orders), and the evening notice.

Not in the first playable: going indoors as a person, furniture, crime, seasons after
spring, roads for the van, wages.

## Art bible

- **Projection:** straight top-down, 24 px tiles, and the roofs are off, as in Prison
  Architect. Walls are drawn as thick outlines, so you can see the floors and furniture
  inside. Each kind of place has its own floor (flagstones, boards, lino) and a few
  fixed things drawn in code, such as the ovens, the bar and the shelves.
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
  and their utility AI, stock and orders, the porters, the wants board, the clock,
  the judging, and `serialize()` / `restore()`. No page access.
- `view.js`: the canvas cutaway, the tools, touch and pen input, the panels, sound, and
  `expose('village', …)`.
- Tests in `test/village-sim/`:
  - `bot.node.js`: plays a seeded season by building for what the wants and needs ask
    for. It must end with more people than it started with, nobody starving, every
    shop restocked at least once, and a judging score.
  - `save.node.js`: a save round-trips, and the same seed gives the same village.
