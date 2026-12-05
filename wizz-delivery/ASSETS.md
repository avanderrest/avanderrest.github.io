# Assets used by Wizz Delivery

Everything here is free to use and vendored, so the page pulls nothing from a third
party at runtime and still works offline. The town is 3D (Kenney's kits, last section,
about 4.3 MB); the 2D art is about 0.8 MB.

**Who uses what, since the painted top-down town was deleted (2026-12-05).** The game
loads only `food/` and `markers/` (the pins over the 3D town), plus the fonts and
textures. `buildings/`, `shops/`, `trees/` and `ground/` are kept for the **level editor**
(`editor.js`), which still draws its map from her sprites. Art only the painted town used
went with it, and is in git history: `gardens/garden-00`…`27`, `vehicles/car`, and from
`buildings/` `flowerbed-a`…`c`, `tree-a`…`c`, `shop-awning`, `shop-manor` and `shop-market`.

## Buildings — `assets/buildings/`

**Amber's own art.** Sprites cut out of one background-removed sheet she
generated, `images/minigames/wizz-delivery/reference/delivery game - buildings.png`.
No licence question: it is hers, and the staging folder it came from is
gitignored, so the cut pieces are the only copy in the repo.

| Group | Files | Used for |
| --- | --- | --- |
| Shopfronts | `shop-curry`, `shop-diner` | Curry Corner and Bella's Diner, in the editor |
| Single houses | `house-a`…`house-h`, `garage` | houses, in the editor |
| Terraces, 2x2 | `block-a`…`block-d` | a square run of four building tiles, in the editor |
| Terraces, 1x2 | `row-a`, `row-c` | a run two tiles deep, in the editor |

`row-b` is cut but deliberately unused — it is the one piece with a flat teal
shopfront on it, and at one sprite in three it tiled the old English-villages map in
bright green panels. It stays on disk in case a later map wants a parade of
shops.

Two of the shopfronts have their name lettered on the sheet itself, so
`shop-diner` is always Bella's Diner and `shop-curry` is always Curry Corner.

### Rebuilding the cut

`notes/wizz-delivery-assets/` holds the scripts, and they are worth keeping —
the cutting is most of the work.

```sh
python notes/wizz-delivery-assets/slice.py    # boxes -> assets/buildings/*.png
python notes/wizz-delivery-assets/trees.py    # the three trees, by flood fill
python notes/wizz-delivery-assets/grain.py    # normalise the two grain tiles
```

Three things that each cost a re-run to discover:

- **The halo.** The background remover leaves a rim of near-transparent pixels
  that reads as grey fringe against parchment. `slice.py` forces alpha under 24
  to zero before trimming to content.
- **Trees cannot be box-cropped.** Every tree on the sheet overlaps the roof
  behind it, so a rectangle always drags a slice of slate along with it.
  `trees.py` flood-fills the green canopy instead, keeps one ring of dark
  outline, adds the bark directly beneath, and fills the interior holes the fill
  walked around.
- **Palette-quantising is nearly free.** 128 colours via `FASTOCTREE` takes the
  set from 795 KB to 165 KB with no visible difference at any zoom the game
  uses.

## The second batch — October 2026

**Amber's own art again**, eight more Gemini sheets she background-removed
herself (`images/minigames/wizz-delivery/reference/Gemini_Generated_Image_*.png`).
Cut by `notes/wizz-delivery-assets/cut2.py`, which picks each piece by its own
alpha island rather than a rectangle, so labels Gemini printed under a piece and
the faint grid it drew behind the vehicles fall away.
`notes/wizz-delivery-assets/islands.py` prints and boxes the islands on a sheet.

| Folder | Files | Used for |
| --- | --- | --- |
| `shops/` | `shop-wok`, `-pizza`, `-barn`, `-taco`, `-sushi`, `-noodle` | the other six restaurants, in the editor |
| `food/` | `egg`, `takeaway`, `pizza`, `burger`, `taco`, `sushi`, `curry`, `ramen` | the dish in each restaurant's pin and pickup pin (game and editor), and the poster |
| `markers/` | `pin-orange`, `pin-green`, `bag` | the game's pins over the 3D town and the offer bubble; the editor's restaurant pins |
| `buildings/` | `cottage-a`…`l`, `garage-b`…`e` | more single houses, in the editor |
| `ground/` | `green`, `allotment`, `playground`, `tennis`, `roundabout` | the painted grounds and roundabout islands, in the editor (the 3D town paints plain floors and stands models on them) |
| `trees/` | `round-*`, `oak`, `pine-*`, `young-*`, `bush-*`, `shrubs` | trees and bushes, in the editor (the 3D town's are models; `view.js` still names its props after these, to tell pines and saplings apart) |

Also cut but unused: `bungalow-*` and `longhouse-*` are two tiles wide, and the
town has no 2x1 lot yet. The **traffic** sheet Gemini drew in side view, so
it cannot be rotated to a heading; the traffic stays drawn in code until there
is a top-down sheet.

## Fonts — `assets/fonts/`

| File | Family | Axes | Licence | Source |
| --- | --- | --- | --- | --- |
| `SourGummy.woff2` | Sour Gummy | variable | SIL Open Font License 1.1 (`OFL.txt`) | [Google Fonts](https://fonts.google.com/specimen/Sour+Gummy) |
| `Nunito.woff2` | Nunito | `wght` 200–1000 | SIL Open Font License 1.1 (`OFL.txt`) | [Google Fonts](https://fonts.google.com/specimen/Nunito) |

Sour Gummy does the lettering — headings, the cash strip and the map pins (it
replaced Baloo 2, whose copyright line is still at the top of `OFL.txt`). Nunito does the running text. Both are the latin subset as variable
files, so one download each covers the whole weight range. Copied across from
another project's fonts, which had already fetched them, rather than
downloaded again.

The OFL requires the licence to travel with the font, which is what `OFL.txt`
is for. Neither font is renamed, so there is nothing else to do.

## Textures — `assets/textures/`

| File | What it is |
| --- | --- |
| `paper-grain.png` | 256x256 tile, multiplied over the parchment panels |
| `wood-grain.png` | 320x320 tile, multiplied over the desk and the cash strip |

Both derive from CC0 ambientCG photo scans, and both were **re-normalised** before use by
`notes/wizz-delivery-assets/grain.py`. That step is not optional: a tile for
`background-blend-mode: multiply` has to sit just under white, and the
original paper tile averages 125, so multiplying it halved every panel and the
parchment came out as grey noise. `grain.py` high-passes each tile against its
own blur and rescales it — paper to mean 249 / sd 2.6, wood to mean 246 / sd 4.

## The street surface is drawn in code

The network is generated from the map's curves, so the tarmac, pavement, kerbs, lane
dashes and stop lines are painted from the road shape, once, by `bakeGround()` in
`view.js` into the picture the 3D town lies on — there is no tile set for them and there
could not be. A pin whose picture has not loaded yet is drawn as a plain teardrop.

## The 3D town — `assets/models/`, `../vendor/three/`

**Kenney, CC0** (licence checked in each kit's `License.txt`, 2026-11-15; the full kits are
staged, gitignored, in `images/minigames/cc0/`). `view3d.js` loads these; about 4.3 MB.

| Kit | Files | Used for |
| --- | --- | --- |
| City Kit Suburban 2.0 | `building-type-a`…`l` | every delivery house, roof and walls repainted per house from seven coats (`HOUSE_COATS`) by recolouring the kit's palette picture |
| | `tree-large`, `tree-small`, `planter` | the pines and saplings (the round trees and bushes are built in code) |
| City Kit Commercial 2.1 | `building-a`…`h` | the eight restaurants, with a band in each one's own colour over the door |
| | `low-detail-building-a`…`d` | loose blocks on an edited level |
| | `detail-awning`, `detail-parasol-a`, `-b` | copied in, not used yet |
| City Kit Roads 2.2 | `light-curved` | street lamps along the main roads |
| Car Kit 3.1 | `sedan-sports` | your car (with a topbox built in code) |
| | `sedan`, `suv`, `taxi`, `van`, `hatchback-sports`, `suv-luxury`, `truck`, `police` | traffic |
| | `delivery` | the hub van |

Each kit's `Textures/colormap.png` is its whole palette (one small picture every model
samples), so it travels with the models. The ground is not a model: `bakeGround()` in
`view.js` paints the town's streets and courts' floors in code into one picture that is
laid flat, and `outskirts.js` paints the back gardens onto it. Signal heads, benches,
round trees and bushes are boxes and balls.

three.js (MIT) comes from the site's shared `vendor/three/`, through the import map in
`index.html`.
