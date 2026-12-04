# avanderrest.github.io — the front page and the projects

A hand-written static site: a scrapbook front page at the root plus a folder per small
browser project. Pushing to `main` publishes it to https://avanderrest.github.io/.

**The one hard rule is that it is hosted on GitHub Pages**: static files only,
no server code, no secrets in the page. Everything else serves that rule.

The deployed site has no build step and no runtime dependencies: pages are
served exactly as written, and libraries are vendored (three.js, opencv.js).
That is the simplest thing Pages can serve. If a project ever needs npm
packages, TypeScript, a bundler or deploy-time generated files, it can have
them, as long as the output still deploys to Pages. The route is a GitHub
Actions workflow that builds only the folders that need it and copies the rest
as-is; see the build-step entry in `ideas/for later`. A peer-to-peer library or
a free third-party service (e.g. a TURN relay for multiplayer) is fine too;
anything that needs a server of our own is not.

Development is different: `test/` drives the real pages in a headless browser,
and `tools/` holds the reusable workbench scripts (the front page builder, `shoot.js`
for screenshots of a driven page, the art-sheet cutters, and `tools/proto/` for
playable flow prototypes a local model builds from an interview; see
`tools/README.md`, which is public and explains the process). **Use npm
dependencies for dev work and tools when they are the appropriate choice** —
headless-browser plumbing, image processing, asset generation, test helpers —
instead of hand-rolling it or reaching for system installs. Keep them in
`package.json` as `devDependencies` (`node_modules/` is gitignored), pin what
matters, and commit the lockfile. Nothing the site serves may import from
`node_modules` or require a build; generated output (thumbnails, sprites, cut
sheets) is committed as ordinary static files. Put a reusable script in `tools/`,
not in `notes/`, once it is general enough to use twice.

## Layout

- `package.json` — dev-only scripts (`npm test`, `npm run wall`, `npm run shoot`, …) and
  any devDependencies; nothing the site serves loads them.
- `index.html` / `style.css` / `main.js` — the front page (see "The front page" below).
  `main.js` is an ES module that mounts the forecast, planner and toys and drives the
  rows' arrows; the markup itself is generated.
- `wall/tiles.json` — what is on the front page, one entry per line. `node tools/build-wall.js`
  writes it into `index.html` between the `wall:begin` / `wall:end` markers.
- `wall/forecast.js`, `wall/planner.js`, `wall/toys.js` (each with its `.css`) — the
  paper-doll forecast, the notebook planner ("Make plans") and the two toys (Paper Garden
  in cut paper, Pond Light in watercolour), mounted by `main.js`.
- `lib/` — small ES modules every game shares: dice and seeds, the URL seed,
  saving, audio, loops, the debug handle. See `lib/README.md`. Import, never copy.
- `<slug>/` — one project per folder (the two shapes are below).
- `images/thumbs/<slug>.jpg` — each folder's screenshot (760x475): the toys row's pictures,
  and a game's postcard when it has no poster.
- `images/posters/<slug>.jpg` — 3:4 portrait posters made by `tools/posters/`. A game's postcard
  on the front page is the top of its poster cropped to 3:2, so keep a poster's title (and some
  of the game) in its top 720x480.
- `images/journal/<post-slug>.jpg` — the photographs on the front page, hand-written
  links out to `ambervanderrest.wordpress.com` rather than a runtime feed, so they
  still work with JS off.
- Exceptions: `letters-to-ashfield/` (since 2026-12-04 a 3D postie game: walk the round, take photographs,
  solve the village's cosy mysteries; it replaced the Oakhaven murder mystery outright, whose painted
  art is kept, unused, in `images/letters-to-ashfield/oakhaven/`) adds `content.js` (the map, people,
  rounds, cases and words) and `models.js` (every mesh in code, no image files), and vendors its own
  three.js in `vendor/three/`, the same files as Reedwater's;
  `image-studio/` has `js/` + a vendored `opencv.js`; `machine-imaginaire/` vendors three.js
  in `vendor/three/` (fetched with npm outside the repo and bundled — see its README);
  `willow-mere/` adds `art.js` (the lay of the land and its textures, painted in code) and `models.js`
  (every model from three.js primitives, no image files), and vendors its own three.js in `vendor/three/`:
  since 2026-12-03 the lake is a three.js scene;
  `lantern-deep/` adds `content.js`, `player.js` (the adventurer who plays the hero in its Dungeon
  Master's mode, and the tests' bot), `editor.js` (that mode's map editor) and `art.js`, with
  Kenney's CC0 Tiny Dungeon sheet in `assets/`. Since 2026-12-04 it has no story text at all (only
  titles, labels and buttons) and no language model; the storyteller and WebLLM are in git history.
  `the-wizards-muddle/` (The Cluttered Study until 2026-10-09; a 3D dollhouse since 2026-12-04) adds `content.js` (the things and
  their riddles), `bodies.js` (each thing's solid), `kit.js` + `models.js` + `things-1/2/3.js` (every thing modelled in code, toon
  fills and ink outlines, no image files) and `room.js`; it vendors three.js in `vendor/three/` and the cannon-es physics in
  `vendor/cannon/`, which `sim.js` runs (in Node too), so dropped things tumble.
  `pocket-pal/` adds `art.js` (all canvas, no image files) and `voice.js` + `voice-worker.js` (the mic
  through Web Audio, and Whisper tiny run in the browser through Transformers.js from jsDelivr).
  `physics-playground/` is four toys in one page: one `sim.js` holds every toy's rules, and the view
  is split per toy (`view.js` the shell, then `view-gummy.js`, `view-lava.js`, `view-sand.js`,
  `view-pendulum.js`); it vendors its own copy of three.js in `vendor/three/`, loaded only by the
  sand tray. Its old synth became Backing Band's Mega Jam.
  `neon-dark/` adds `art.js`: a noodle stall in a rainy neon city, every pixel painted in code
  (no image files), on a 480x270 stage the page stretches with nearest-neighbour. Its look
  comes from three SDXL renders made with `tools/pixel-art.py`.
  `hearthvale/` (Furrow's 3D successor, which replaced Furrow outright on 2026-12-03, joining it
  with Creator Rooms' room-snapping) adds `pieces.js` (the catalogue as data) and `models.js`
  (every mesh built in code, no image files), and vendors its own three.js in `vendor/three/`,
  the same files as Machine Imaginaire's.
  `creator-rooms/` (removed 2026-12-03, restored from git 2026-12-04, as it stood then) adds `pieces.js`
  (the piece catalogue as data) and `models.js` (every brick built in code, no image files), and
  vendors its own three.js in `vendor/three/`. Since 2026-12-04 it is the growing medieval town
  (Hearthvale came out too serious): `trades.js` runs the town's trades (baker, farmer, innkeeper,
  tailor, bard, toymaker, gardener, painter, stablehand, builder); all open from the start, on land that grows as you build.
  `marble-run/` (which replaced Marble Tray outright on 2026-10-16) adds `levels.js` and
  `solve.js` (the beam-search solver that proves every level; Node only, the page never loads
  it), and vendors its own three.js in `vendor/three/`: the whole board is a three.js scene.
  `donut-works/` (a 3D diorama since 2026-12-03; the floor grows past the kitchen into negative rows and columns) adds
  `models.js` (every mesh, and the animal customers, built in code) and `paint.js` (Amber's donut and
  topping pictures on 2D canvases), and vendors its own three.js in `vendor/three/`.
  `glowbound/` (the lava-lamp blob in deep caves, 2026-12-03; Wax & Wane until 2026-12-04, when it took a
  warm storybook look and its save key `wax-and-wane-save-v2` was carried to `glowbound-save-v2`) adds `levels.js` (the six caves as
  strings; the sim melts their blocky rock into organic shapes) and `solve.js` (the solver and
  plan-follower that prove every cave, three stars included; Node only, the page never loads it).
  `the-garden-shed/` is 3D since 2026-12-04 (the garden, shed and stall one three.js scene along a lane):
  it adds `models.js` (every model in code; her painted stems are only on the packets and in the sheets)
  and vendors its own three.js in `vendor/three/`, the same files as Hearthvale's.
  `hollowmarch/` (a three.js diorama since 2026-12-04) adds `board3d.js` (the scene, camera and
  picking), `models.js` (the buildings) and `monsters.js` (the horde and knights), all built in
  code, and vendors its own three.js in `vendor/three/`. Since 2026-12-04 it has no hotbar or
  rails: the build pieces, the next wave and the gold stand on the table round the board.
  `reedwater/` (a one-person cosy life sim, tent to cabin, on a Willow Mere-sized lake rowed one oar
  at a time, with its litter, lost young and tangled birds, 2026-12-04; it replaced Driftwood Lake
  outright the same day, folder deleted, its saves not carried) adds `content.js` (items, recipes,
  builds, needs, the lake's creatures as data) and `models.js` (every mesh in code, no image files),
  and vendors its own three.js in `vendor/three/`, the same files as Hearthvale's. Willow Mere stays.
  `toy-racers/` (3D since 2026-12-04, a chase camera; tracks have height on posts; `?2d` is the flat
  desk the page tests run under) adds `view3d.js` (the scene, the track lifted on a ribbon) and
  `models.js` (cars, gantries and every prop, low poly, in code), and vendors its own three.js in
  `vendor/three/`, the same files as Hearthvale's.

On 2026-12-04 eight deleted games were restored from git and put back on the front page: Letters to
Ashfield, The Garden Shed, The Wizard's Muddle, Blackout, Hollowmarch, Marble Run, Toy Racers and
Lantern Deep (folders from `48d0ec6^` / `c516be4^`, tests and thumbnails from `5292e2c^`). The Games
row is ordered by a design rating, best on the left, worst on the right (her call).

## A project folder

Every project is split into a `sim.js` and a `view.js` (since 2026-10-07/08), except
`image-studio`, a photo tool whose styles are classic scripts in `js/` (its `PLAN.md`
says why; what moving it would take is in `ideas/for later`). Make a new project in the split shape, and match
the existing folders rather than inventing a new shape.

**The split shape:**

- `sim.js` — the rules, as an ES module: `export function createX({ saved, rnd, on })`
  returning the state and its verbs. **No page access at all** (no `document`, `window`,
  `localStorage`, canvas or wall clock), so it runs in Node. Dice come in as `rnd`;
  anything the page should react to (a sound, a toast, a dialogue, save now) goes out
  through `on(event, data)`; time is whatever `step(dt)` is given.
- `view.js` — the screen, as an ES module: imports `./sim.js` and `../lib/*`, draws,
  turns input into sim verbs, saves, and exposes the debug handle with `expose()`.
- `PLAN.md` — one page: the one loop, the rules that are deliberate, an art bible
  (projection, palette, light, how to brief a new sheet), open questions, and the code
  layout. Keep it current; findings from the bots go under open questions. It describes
  what is built: plans for changes not made yet go in `ideas/for later` (the only file in
  `ideas/`), and come out of there once done.
- `index.html` loads `<script type="module" src="view.js"></script>` (after any classic
  scripts it needs first).

**The old shape** (only `image-studio` now): classic scripts, each a block comment saying
what it is, then `(() => { 'use strict'; ... })()`, sharing what they need on `window`.

Either way:

- `index.html`: `<meta name="description">` in the form `Name — one sentence`,
  a `<title>`, a favicon (`../images/duck.png` or an inline emoji SVG data URI),
  `../lib/touch.css` and then its own `style.css`.
- **Touch screens** (tablets, and Amber's Surface with touch and pen): `lib/touch.css`
  makes every control at least 44px whenever the device has a touch screen at all. Test for
  touch with `any-pointer: coarse` or the event's `pointerType`, never `pointer: coarse`
  alone (a Surface with its keyboard attached reports a fine pointer). Every key needs a
  button or gesture; nothing may live only on hover (first tap shows, second tap does, as in
  Blackout and Hollowmarch); a wheel zoom needs a pinch. Size full-height things with
  `dvh` after a `vh` fallback. Games that move with keys show an on-screen pad under
  `.has-touch` (Tithe, Toy Racers, Wizz) or `any-pointer: coarse` (Hearthvale's walking stick).
- A `.topbar` header with `<a class="home" href="../index.html">&larr;</a>`, an
  `<h1>`, any tabs/modes, a `.spacer`, then `.tiny` buttons (sound, How to play).
- `style.css` defines its **own** `:root` palette — projects don't share the
  root site's plum tokens, each picks colours to suit.
- Constants up top under a `// ---------- constants ----------` banner. Plain
  DOM/canvas — no frameworks.
- Persistence is `localStorage` with a versioned, folder-prefixed key:
  `store('donut-works-save-v1')` from `lib/save.js`. Bump the version when the shape
  of the saved state changes, and list the old key in `was` to carry saves across.
- A generated world takes its seed from the URL (`lib/seed.js`: `#seed=123`), so a
  world can be shared as a link. Lay each part out from its own stream
  (`streamFor(seed, 'ch' + i)`) when it is generated lazily, so the world depends on
  the seed alone and not on how the player got there. Hearthvale, Route Builder
  and Neon Roll do this; Hollowmarch's board is fixed, so its seed picks the waves.

## The front page

Since 2026-12-04 the front page is a scrapbook (it replaced the framed tile wall), printed
riso-style on a heather page: cream letters with a berry misprint, peach and pink offset
shadows, no tape or clips. That look is the last section of `style.css`, all variables,
over the original pastel scrapbook. The name and the links, then two headings, **Games** and **Photos**,
over rows that scroll sideways with an arrow either side; on the right, the paper-doll
forecast with "Make plans" (the notebook planner) and Sad Flower's clip under them. The
cards carry no words beyond a poster's own title: a game is a postcard of the top of its
poster (its screenshot if it has none), a toy or tool a taped
polaroid, a photograph a taped or clipped print; the name is each card's accessible label
and tooltip. The whole page must fit in **two screen heights**, desktop and phone.

To add something, add a line to `wall/tiles.json` and run `node tools/build-wall.js`
(`--check` checks without writing):

```json
{ "game": "<slug>", "title": "Display Name" },
```

- `games` — `{ game, title }`: a postcard of the top of `images/posters/<slug>.jpg`, or of
  `images/thumbs/<slug>.jpg` when there is no poster yet.
- `toys` — the second row under Games: a toy drawn live on the page
  `{ toy: "garden" | "pond", title, line }`, or a tool that links to its folder
  `{ app, title, line, moving?, live? }` (`moving` uses `images/thumbs/<slug>.webp` too;
  `live` is Machine Imaginaire's canvas, drawn by `machine-imaginaire/tile.js`).
- `side` — the clip under the forecast (Sad Flower); on phones it joins the toys row.
- `photos` — rows under Photos, each `{ row, tiles: [{ photo, img, alt, title }] }`; the
  rows are grouped by what the pictures show (Furry & feathered, Little creatures, Flowers
  & blossom, Moments & places). Prints are all one height; width follows the picture.

Angles, tape and clips come from a hash of each title, so there is nothing to choose per
card. A row that only just overflows shrinks a little to fit instead of growing arrows.

`tools/build-wall.js` validates every file and writes the markup, so every game and
photograph is a plain link with JavaScript off. `test/wall/layout.node.js` checks the data
and that `index.html` is current; `test/wall/rows.js` loads the page at 390 to 3840 wide
and checks it fits two screen heights, never scrolls sideways, names every card, and that
the forecast, planner and toys mount and the arrows move; `test/wall/activities.js` drives
the planner.

Every folder is named after its game's display name, so the slug and the tile's `title`
agree: `backing-band`, `blackout`, `creator-rooms`, `donut-works`, `hearthvale`, `hollowmarch`, `image-studio`, `lantern-deep`, `letters-to-ashfield`, `machine-imaginaire`, `marble-run`, `my-little-kitchen`, `neon-roll`, `physics-playground`, `pocket-express`, `pocket-pal`, `route-builder`,
`the-garden-shed`, `the-wizards-muddle`, `tithe`, `toy-racers`, `glowbound`, `willow-mere`, `wizz-delivery`, `reedwater`. Name a new folder the same way.

If a game is renamed, rename its folder, thumbnail and `test/` folder with it, and carry its
`localStorage` keys across once on load (`store(newKey, { was: [oldKey] })`). The eight
renamed on 2026-09-24 do this; their old slugs were `spy-assassin` (since replaced outright:
the side-on Blackout was scrapped for the isometric one on 2026-10-01, which starts fresh on
`blackout-save-v3`), `cafe-rush`, `crossroads-inn`, `image-filters`, `ashfield`,
`cottage-diary` and `paddock`. Toy Train became Pocket Express (`pocket-express`) on 2026-12-04, carrying `toy-train-home-v1` and `toy-train-visit-v1` across. Old URLs are not redirected.

Thumbnails are **760x475 JPEG**; the postcards crop them to 3:2.

## Shared files — append, never rewrite

`wall/tiles.json`, `style.css` and `main.js` are shared by every editor, and more than one
is often adding a game or photograph at the same time. `index.html` is written by
`build-wall.js` between its markers; leave the rest of it alone.

- Append or edit those in place. Never rewrite one of them wholesale.
- Re-read them at the end of a change to confirm nothing was lost.
- A PreToolUse hook (`.claude/settings.json` → `.claude/hooks/guard-shared-files.js`) refuses a
  whole-file Write to the root `index.html`, `style.css` and `main.js`; Edit is unaffected.

## Running it locally

There's nothing to build — serve the repo root and open the page:

```sh
python -m http.server 8010
```

Then http://localhost:8010/ for the front page, or http://localhost:8010/<slug>/ for
one project. The port is arbitrary; anything free will do. (ES modules need the
server: opening `index.html` from disk will not load `view.js`.)

`test/` drives headless Chrome over CDP from Node against its own server, with its
own `--remote-debugging-port` and a throwaway `--user-data-dir` that it deletes
afterwards, so it can't attach to a stale browser, leaves no profiles behind, and can
be shut down without touching anyone else's. One folder per
project, named after its folder in the repo, and you normally want one at a time:

```sh
node test/run.js hearthvale          # every case for hearthvale, then screenshots
node test/run.js hearthvale scene    # one case
node test/run.js hearthvale --no-shots
node test/run.js wall             # the front page itself
```

Two kinds of case: `name.js` runs inside the real page and returns
`JSON.stringify({ pass, detail })`; `name.node.js` is an ES module run in Node whose
default export returns `{ pass, detail }`, and drives `sim.js` directly. Every split
game has a `bot.node.js` (a bot plays a whole run through the real verbs) and a
`save.node.js` (save, restore, same seed same world). `detail` is always printed, so
it should carry the numbers. After the cases the runner saves `test/_shots/<slug>/`
`desktop.png` and `phone.png` (a first visit, storage cleared) and checks the page
has no sideways scroll at 390px; then, with touch on, `tablet.png` (820x1180),
`tablet-wide.png` (1368x912, a Surface) and `landscape.png` (844x390, a phone on its side),
where every control must be at least 40px. See `test/README.md`.

Each game exposes a debug handle on `window` (`window.__hearthvale`, `window.__mere`,
`window.__shop`, …), also as `window.__game`, holding the live state and its verbs.
Use it rather than synthetic clicks on a canvas, and keep exposing one from new
projects (`expose()` from `lib/debug.js`).

To tune a game's numbers or place art on a plate by eye, put them through `tune()` from
`lib/tune.js` and open the page with `?tune`: sliders and drag handles, and Copy for the
numbers to paste back. Faster than nudging positions by description.
