# avanderrest.github.io — the front page and the projects

A hand-written static site: a scrapbook front page at the root, and one folder per small
browser project. Pushing to `main` publishes it to https://avanderrest.github.io/.

The site is served exactly as written — no build step and no runtime dependencies.
Libraries are vendored (three.js, opencv.js). The one hard rule is GitHub Pages: static
files only, no server code, no secrets in the page. Dev tooling (tests, asset generation,
screenshots) may use npm packages from `package.json`; none of it is deployed.

## Run it

```sh
python -m http.server 8010
```

Then http://localhost:8010/ for the front page, or http://localhost:8010/<slug>/ for one project.
ES modules need the server: opening `index.html` from disk will not load `view.js`.

## Layout

```
index.html          the front page, written in between the wall:begin / wall:end markers
style.css           the front page's styles
main.js             the front page's behaviour: the row arrows, and mounting the parts below
wall/tiles.json     what is on the front page, one entry per line
wall/forecast.*     the paper-doll forecast
wall/planner.*      the notebook planner ("Make plans")
wall/toys*.*        the toys drawn live on the page (Paper Garden, Pond Light, …)
<slug>/             one project per folder
images/thumbs/      each project's picture (760x475 JPEG), shown as a postcard
images/posters/     3:4 portrait posters of the games (tools/posters/); the postcards show their tops
images/journal/     the photographs on the front page
lib/                the modules every project shares
vendor/three/       three.js, one copy for every 3D game (each maps it with an import map)
test/               the local test runner
tools/              the workbench scripts
ideas/              notes and plans          (local only, not in the repo)
notes/              scratch files            (local only, not in the repo)
```

`test/` and `tools/` are in the repo, so they are deployed as files, but nothing the site
serves loads them.

## The projects

Every folder is named after its game's display name, so the folder and its name on the
front page agree. The game folders:

`backing-band`, `blackout`, `creator-rooms`, `donut-works`, `glowbound`, `hearthvale`,
`hollowmarch`, `lantern-deep`, `letters-to-ashfield`, `marble-run`, `neon-roll`,
`pocket-express`, `reedwater`, `the-garden-shed`, `the-wizards-muddle`, `toy-racers`,
`willow-mere`, `wizz-delivery`

Plus three tools: `photo-splats/` (photos you can turn round in 3D), `machine-imaginaire/`
(pictures drawn by rules) and `image-studio/` (restyle a photo).

The front page is a scrapbook: under **Games**, a row of game postcards and a row of toys
and tools (toys drawn live on the page, then Photo Splats, Machine Imaginaire, Image Studio); under
**Photos**, four rows of photographs grouped by what they show; on the right, the forecast,
the planner and Sad Flower's clip. It fits in two screen heights, on a desktop and a phone.

`image-studio` is the one project that isn't split in two: its styles are classic scripts
in `js/`.

## Photographs

`images/journal/*.jpg` are the front page's photographs. Each is a hand-written link out to
`ambervanderrest.wordpress.com` rather than a runtime feed, so they still work with
JavaScript off.

## How a project is built

Every project is split into two ES modules plus a plan:

- `sim.js` — the rules, with no page access at all (no `document`, `window`, `localStorage`,
  canvas or wall clock), so they run in Node
- `view.js` — the screen: it imports `./sim.js` and `../lib/*`, draws, turns input into sim
  verbs, saves, and exposes the debug handle
- `PLAN.md` — one page on the loop, the deliberate rules, the art bible and the open questions
- `index.html` — loads `view.js` as a module, and `../lib/touch.css` before its own `style.css`

Persisted state is `localStorage` under a versioned, folder-prefixed key (`lib/save.js`), and
a generated world takes its seed from the URL (`#seed=123`, `lib/seed.js`) so a world can be
shared as a link.

## Working in this repo

**[`CLAUDE.md`](CLAUDE.md) is the rulebook** — the layout, the project shape, the front page,
the touch-screen rules, the test runner, the shared files that must be appended to
rather than rewritten. Read it before changing anything.

Then, as needed:

- [`lib/README.md`](lib/README.md) — the shared modules: dice and seeds, the URL seed,
  saving, audio, loops, the debug handle, the tuning sliders. Import, never copy.
- [`test/README.md`](test/README.md) — `node test/run.js <slug>` drives the real page in
  headless Chrome and plays each split game's rules in Node.
- [`tools/README.md`](tools/README.md) — the workbench: the front page builder, screenshots, the
  art-sheet cutters, and how the art gets into a game.

## Commands

```sh
node tools/build-wall.js            # write the front page into index.html
node tools/build-wall.js --check    # check it without writing
node test/run.js hearthvale         # every case for hearthvale, then screenshots
node test/run.js wall               # the front page itself
python -m http.server 8010          # serve the repo
```

## How the site gets made

Amber plays, writes the testing notes and paints the art; an AI coding assistant writes the
code, then plays the games itself through bots and a headless browser to check its own work.
The reusable parts of that loop are the scripts in `tools/`, and the art pipeline — paint a
sheet, cut it into sprites, lay the sprites out on a contact sheet — is written up in
`tools/README.md`.

## License

GNU General Public License v3.0, unless otherwise noted. You may not use, copy, modify or
distribute this software except in the terms of the GPL-3.0.

Full text: https://www.gnu.org/licenses/gpl-3.0.html
