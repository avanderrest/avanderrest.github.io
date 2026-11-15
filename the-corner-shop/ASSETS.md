# Assets used by The Corner Shop

**Since the shop-floor sequel (2026-10-15) only `goods/`, `weather/`, `season/` and `decor/`
are loaded.** `decor/` is her floor-decor sheets of 2026-10-15 (prompts in
`notes/gemini-prompts/The corner shop floor decor prompts.txt`, sheets in
`images/minigames/the-corner-shop/reference/decor/`, cut by
`notes/the-corner-shop-assets/decor.py`): the wall pictures, clock and window, the pot
plants, the produce stand the tables are drawn with, and the stockroom's racking. The same
script cuts `walkers/`, her twelve people in three facings each. The folder also holds sheets
not used yet: the props with their goods in, a fridge and freezer, a newspaper rack, card
spinner, basket stand, trolley and chalkboard, box stacks, and twelve dogs in three facings. The shop, the people and the counter are painted in code (`art.js`). Everything
else below (the room plate, counter, clock, windows, people sheet, HUD) belonged to the till
game and is kept, unused, in case it is wanted again.

All of it is Amber's own art, generated as three big sheets and cut up here.
Nothing is pulled from a third party at runtime, and no CC0 pack is involved —
the asset library's notes said no free pack existed in this style and
projection (a painted cosy interior in front elevation), and that turned out
not to matter, because the room was already drawn.

The sheets live in `images/minigames/the-corner-shop/reference/` (gitignored), and
the scripts that cut them are in `notes/the-corner-shop-assets/`. Re-run any of
them from the repo root.

## Where each thing came from

| Sheet | What it gave | Cut by |
| --- | --- | --- |
| `corner shop - background.jpg` | `room.jpg`, `counter.png`, `hud/*.png` | `plate.py`, `hud.py` |
| `corner shop goods_inspyrenet.png` | `goods/*.png` — eight products | `slice.py` |
| `corner shop people_inspyrenet.png` | `people/*.png` — five characters, four poses each, plus the bag and the speech bubbles | `slice.py` |
| — | `people/mia-*.png`, `people/leo-*.png` recolours | `recolour.py` |

## `room.jpg` — the room

The painted plate with the top bar cropped off, so what is left is the room
from the bunting down: 1020×647. **The scene's logical pixels are this
image's own pixels**, which is why every position in `style.css` is a
coordinate that can be read straight off the plate with a ruler overlay rather
than a number arrived at by nudging.

Two things had to come off it, because the game draws them itself:

- **The shelf unit.** The painted one is a fixed four-by-two and the shop can
  fit up to twelve, so the wall behind it is rebuilt. The wall's stripes repeat
  every 43px (measured, not guessed), so the repair copies a clean stretch of
  the same wall indexed modulo nine whole stripe periods — that keeps the
  stripes in phase and the vertical shading exact, and leaves no seam.
- **The clock hands**, cleared with a disc of the face cream small enough to
  leave the minute ticks. The hands are CSS and go round with the day.

The bunting hangs *over* the top of the shelf unit, and its pennant colours do
not repeat, so that strip can't be copied the same way. The repair therefore
starts below the bunting and the CSS shelf unit is sized to cover what is left
behind the pennants.

## `counter.png` — the counter, in front

Customers stand on the shop floor the far side of the counter, so the counter
has to be drawn over them. This is the same room crop from y=320 down, with
alpha: everything below the counter lip is opaque, and in the band above it
only the till is kept. "Dark pixels" alone was not enough there — the window
frame is dark too — so it keeps only the dark region that runs down into the
counter.

Anything that belongs *on* the counter (the till screen, the belt, the bag,
the money) comes after this layer in the markup.

## `hud/` — the top bar

The bar is the painted one, in pieces, because the chips have to stretch to
whatever the game writes in them:

| File | Used as |
| --- | --- |
| `bar.png` | the wood, repeated across. Cut one grain period wide, so it tiles without a seam |
| `bar-left.png`, `bar-right.png` | the carved ends |
| `sign.png` | the shop name board |
| `brass.png` | Cash and Regulars |
| `paper.png` | Day, Weather, Clock, Served |
| `scroll.png` | How to play |

Each of the four plates is a CSS `border-image`, so the corners stay crisp and
only the flat middle stretches. Two things had to happen first: the bar's wood
is flood-filled away from the edges to give each plate its own alpha, and the
lettering painted on ("CASH", "DAY") is rubbed out by interpolating across the
whole band — masking only the pixels that *look* like ink leaves a ghost
wherever a letter faded into the plate.

`repeat` is the wrong `border-image` mode here: it slices the tile wherever
the edge falls and tears the frame. The flat middles use `stretch`; the ragged
paper edges use `round`.

## `goods/` — eight products

Milk, bread, eggs, apples, chocolate, fizzy pop, newspaper, biscuits — which
happen to be exactly the eight the shop opens with. The other 26 products keep
their emoji; `icoHtml()` in `view.js` picks whichever exists, so a product with
no art still draws everywhere one is asked for.

## `people/` — the cast

Five characters came off the sheet with four poses each. The poses are not the
same four for everybody — some got a side view where others got a second front
— so each file is named for what it actually is, read off a contact sheet
rather than assumed.

The shop has ten sorts of customer, so the other five are Mia and Leo in other
clothes. Their garments are each a single clean hue well away from skin, hair
and denim, so `recolour.py` selects the garment by hue, swaps the hue and
keeps every pixel's own value — the shading and the ink outline survive
untouched.

| Customer | Character |
| --- | --- |
| pensioner | Edna |
| office | Arthur |
| student | Leo |
| walker | Silas |
| driver | Mia |
| builder | Mia in hi-vis orange |
| nurse | Mia in teal |
| parent | Mia in rust |
| kid | Leo in red, stood a little smaller |
| tourist | Leo in gold |

`faceSvg()` still builds a
face for anyone the art does not cover and stays as the fallback, so adding a
persona without art will not leave a hole.

Both sheets came out of a background remover, so every crop has the halo
killed — alpha under 24 forced to zero — before it is trimmed to its own ink.
Without that the near-transparent rim reads as grey fringe on a light panel.

## Rebuilding

```sh
python notes/the-corner-shop-assets/plate.py       # room.jpg, counter.png
python notes/the-corner-shop-assets/hud.py         # hud/*.png
python notes/the-corner-shop-assets/slice.py       # goods/*, people/*  (add `contact` for a contact sheet)
python notes/the-corner-shop-assets/recolour.py    # the re-dyed variants; run after slice.py
```

`label.py` is the finder that turned the sheets into boxes in the first place:
it flood-fills the alpha channel and prints a box per island.

## The wall is the page (2026-09-24)

The painted wall no longer shows: `.scene` has no background, so the page's
CSS wallpaper runs behind the shop. The clock face (`clock.png`, at 479,50)
was cut off `room.jpg` by flood-filling the wall colour in from the crop's
edge; the bunting was dropped, since the header's awning does that job now.
`room.jpg` stays as the source plate and is no longer loaded.

## Weather windows

`assets/window/<weather>.webp`, one per weather id plus `sunny-winter` (a
sunny day in winter), cut from the eight `Gemini_Generated_Image_*.jpg`
paintings in `images/minigames/the-corner-shop/reference/`:

| weather | source |
| --- | --- |
| hot | `4t6n7h` |
| cloudy | `f129ja` |
| sunny | `fv4vv8` |
| cold | `jvpff3` |
| snow | `qqly7b` |
| rain | `ungadg` |
| storm | `upwf5z` |
| sunny-winter | `v1sucv` |

The grey studio backdrop is grown in from the image edge while each step is a
small colour change (the frame's ink line stops it), then cropped to the rows
and columns the frame mostly fills. The frost on `cold` runs smoothly into the
backdrop, so it borrows the `cloudy` outline, which sits in the same place.
Saved 876x575 (2x the 438x288 shown at 572,69) as WebP, ~65 KB each against
~780 KB as PNG. The glass is 396x244 at 593,90, which is where `.pane` clips
the falling rain and snow. The frame is drawn slightly bowed, so the corners
really are transparent by a few pixels.

## The 3D shop (`?3d`) — `assets/models/`, `vendor/three/`

**Kenney, CC0** (licence checked in each kit's `License.txt`, 2026-11-15; the full kits are
staged, gitignored, in `images/minigames/cc0/`). Only `view3d.js` loads these, and only
when the page is opened with `?3d`. About 2.8 MB.

| Kit | Files | Used for |
| --- | --- | --- |
| Mini Characters 2.0 | `character-female-a`…`e`, `character-male-a`…`e` | the customers (`CAST` in `view3d.js` says who plays which sort), walking and standing with the kit's own animations |
| Mini Shop 2.1 | `character-employee` | the keeper; carrying a box is the kit's walk with the arms of its `holding-both` pose |
| | `cash-register` | the till on the counter |
| | `shopping-basket` | a customer's basket, with the last three things they picked showing |
| | `hand-truck` | copied in, not used yet |

Most of what you see in 3D is still hers: the floorboards and the whole back wall (posters,
clock, noticeboard, calendar, window, racking) are her painting from `art.js`, handed over
as pictures by `floorPlate()` and `wallPlate()`; the goods on the shelves and boxes are her
icons stood up as cards; the pot plants are her pots. Shelves, stands, counter, boxes and
walls are boxes in `art.js`'s palette.

`vendor/three/` is the same r186 copy as `wizz-delivery/vendor/three/` (see its ASSETS.md).
