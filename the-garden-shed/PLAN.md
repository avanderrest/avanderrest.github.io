# The Garden Shed: plan

A flower shop in a potting shed, after Potion Craft and Good Pizza, Great Pizza. Grow
flowers in the garden, make them up in the shed, and sell them at the stall to people who
want to say something with them.

## The one loop

**Somebody asks, you work out what they mean, you say it in a vase.** Every flower means
something (the Language of Flowers on the table) and every colour says something quieter;
a customer says what it is for, and sometimes a good deal more ("no roses, long story").
Making it up is hands-on: drag a vase onto the table, drag stems into it, watch the
"It says" bars move. Between customers the garden wants watering and cutting.

Good feels like: reading a story at the counter and knowing which flowers answer it, and
a customer's reply that shows the bunch said the right thing.

## Rules that are deliberate

- Time is customers, not a clock: a growing spell every two customers, a day every six.
  With the stall closed the garden still gets the time.
- A flower counts twice what its colour does; a ribbon counts like a colour. Close
  feelings count half, opposite ones count against.
- Stars: up to two for saying the right thing, one for a proper bunch; a hard
  requirement missed caps it at one; tired stems cost one.
- No popups for arranging or talking: everything happens on the three screens.
- No order is needed to make something; set-aside bunches sit on the stall for browsers.
- The back of the catalogue sells things for the shed, once each (`KIT`, 2026-10-14; money
  stopped mattering before): a rain butt (every pot watered each morning, 120), a cold frame
  (half as fast again, 250), a cool shelf (stems keep twice as long, 300), a painted sign
  (more people up the lane and +5 satisfaction, 350), deep pots (+1 stem a cut, 400).

## Art bible

- **Since 2026-12-04 it is 3D** (three.js, from the shared `../vendor/three/`; Willow Mere's techniques:
  models from primitives, `bake()` into one vertex-coloured mesh, a shadow map redrawn only
  when something changes, resolution stepped down while frames run slow). The garden, the
  shed and the stall stand left to right along one lane and the camera glides between them.
  One unit is about a centimetre; every place is seen from +z, looking a little down.
- **Projection:** perspective, FOV 36. Each place has a box that must stay in view
  (`PLACE_BOX` in `models.js`); on a screen narrower than about 1.7px a unit the camera comes
  in closer and you drag the scenery sideways.
- **Light:** warm afternoon sun that crosses the sky with the day's customers, a warm lamp
  in the shed, fairy lights along the beam; the weather tints the sky, rain and sleet fall,
  frost whitens the lawn, the lawn and hedge take the season's colour.
- **Flowers:** a head per kind built in code, in the colours in `COLOURS` (`m`, `l`, `d`),
  a little larger than life so they read across the shed; one stem template per variety,
  cloned. **Vases** are lathed. Her painted stems (`assets/flowers/`) are still the pictures
  in the sheets and on the seed packets' fronts; her painted people are the portraits in the
  speech bubble, while the customer at the counter is built in code from who they are.
- **Picking:** everything clickable carries an invisible pick box (a ball for each flower in
  the bench vase). Keep the boxes tight (`arrangementProxy`, `boxProxy`): an arrangement's
  fanned stems must not steal the clicks of whatever is beside or behind it.
- **The page over it:** the card by the vase (left of it, under the vase shelf), the price
  board, the speech bubble by the customer's head, tags pinned to pots, buckets and prices.
  On a narrow screen the card and the bubble dock along the bottom.
- The old painted plates (`assets/room.jpg`, `garden.jpg`, `stall.jpg`) and most of
  `assets/art/` are no longer shown; `ASSETS.md` says where they came from.

## Open questions

- None.

## Code

- `sim.js`: the shop (`createShed({ saved, rnd, on })`), no page access. The lane's timing
  is wall-clock and lives in the view; the sim says when it wants a customer soon.
- `models.js`: every model, the world (`buildWorld`), where things stand (`AT`), pick boxes.
- `view.js`: the scene kept in step with the shop, picking and dragging on the canvas, the
  sheets, the speech bubble and the card.
- Debug handle `window.__gardenShed` (also `window.__game`): `where(kind, key)` and
  `clickables()` say where things are on screen, `settle()` lands the camera at once.
- Tests: `bot.node.js` (a fortnight of careful floristry), `save.node.js` in Node;
  `scene.js` (every clickable thing clear and picking itself, full), `shop.js` (an order
  played with real drags on the scene) in the page.
