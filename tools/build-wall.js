/* Builds the front page in index.html from wall/tiles.json.

       node tools/build-wall.js           check tiles.json, then rewrite the page
       node tools/build-wall.js --check   check only; exit 1 if out of date

   It also writes games.html and photos.html, every game and every photograph on a page of
   its own. On phones the front page's Games are only the toys and tools without
   "phone": false (the live ones), then a "More games" link; its Photos the first few, then
   "More photos". games.html carries the "phone": false ones too, as plain links.

   The page is a scrapbook: the ransom-note name and the links, then two headings, Games and
   Photos, over rows that scroll sideways with an arrow either side, and on the right the
   forecast and the planner (drawn by wall/forecast.js and wall/planner.js) with Sad
   Flower's clip under them. Everything here is plain HTML committed with the rest, so
   every game and photograph is a working link with JavaScript off; main.js only adds the
   arrows, the forecast, the planner and the two toys. Angles and tints come from a hash of
   each title, so the page is the same every build without anyone choosing them. Nothing is
   built at deploy time. */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DATA = path.join(ROOT, 'wall', 'tiles.json');
const PAGE = path.join(ROOT, 'index.html');
const SUBPAGES = { games: path.join(ROOT, 'games.html'), photos: path.join(ROOT, 'photos.html') };
const BEGIN = '<!-- wall:begin — generated from wall/tiles.json by tools/build-wall.js; edit those, not this -->';
const END = '<!-- wall:end -->';

// ---------- constants ----------
const NAME = 'Amber van der Rest';
const FOOTER = 'AI was used in the creation of this website. All photographs are my own.';
const JOURNAL = 'https://ambervanderrest.wordpress.com/';
const PHONE_FIRST = 6;            // games and photos a phone shows before "More games" / "More photos"
const PHONE_PHOTOS = 4;           // photographs a phone's front page shows (an even two lines)
const TINTS = ['pink', 'sky', 'mint', 'lilac', 'butter', 'peach'];
const LETTER_FONTS = ['fre', 'pix', 'cav', 'fra', 'pat', 'lil'];
const LINKS = [
  { href: 'https://github.com/avanderrest', label: 'GitHub', icon:
    '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>' },
  { href: 'https://www.linkedin.com/in/amber-van-der-rest/', label: 'LinkedIn', icon:
    '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="8" fill="currentColor"/><g class="ab-glyph"><rect x="4.2" y="6.7" width="1.8" height="5.1"/><circle cx="5.1" cy="4.7" r="1.05"/><path d="M7.3 6.7h1.7v.8c.35-.55.95-.95 1.85-.95 1.4 0 2.05.9 2.05 2.45v2.8h-1.8V9.3c0-.7-.25-1.15-.9-1.15-.7 0-1.1.5-1.1 1.2v2.45H7.3z"/></g></svg>' },
  { href: JOURNAL, label: 'Photo journal', icon:
    '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="8" fill="currentColor"/><g class="ab-glyph-line"><rect x="4" y="4" width="8" height="8" rx="2.4"/><circle cx="8" cy="8" r="1.9"/></g><circle class="ab-glyph" cx="10.4" cy="5.6" r="0.6"/></svg>' },
];

function load() {
  const data = JSON.parse(fs.readFileSync(DATA, 'utf8'));
  const tiles = [
    ...data.games,
    ...data.toys,
    ...(data.side ? [data.side] : []),
    ...data.photos.flatMap((r) => r.tiles),
  ];
  return { data, tiles };
}

// ---------- dice: FNV-1a and a small PRNG, so a title always gets the same tilt ----------
function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function dice(s) {
  let a = hash(s) || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const between = (r, lo, hi) => lo + r() * (hi - lo);
const deg = (n) => n.toFixed(2) + 'deg';

// Width and height of a JPEG or PNG, for the photographs' proportions.
function imageSize(file) {
  const b = fs.readFileSync(file);
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const marker = b[i + 1];
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5) };
      }
      i += 2 + b.readUInt16BE(i + 2);
    }
  }
  if (b.toString('ascii', 1, 4) === 'PNG' && b.length >= 24) {
    return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  }
  return null;
}

const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
const thumbOf = (slug) => `images/thumbs/${slug}.jpg`;
// A game's poster (tools/posters/), when it has one, is its postcard: the top of it, cropped
// to the card's 3:2, where every poster carries its title. Without one, its screenshot.
const posterOf = (slug) => (exists(`images/posters/${slug}.jpg`) ? `images/posters/${slug}.jpg` : null);

function check(tiles) {
  const problems = [];
  const need = (rel, what) => { if (!exists(rel)) problems.push(`no ${what} ${rel}`); };
  for (const t of tiles) {
    if (t.toy && !['garden', 'pond', 'dandelions', 'bubbles', 'snow'].includes(t.toy)) problems.push(`no toy called ${t.toy} (wall/toys.js draws garden and pond, wall/toys-more.js dandelions, bubbles and snow)`);
    if (t.toy && t.app) {
      need(`${t.app}/index.html`, 'folder');
    } else if (t.game || t.app) {
      const slug = t.game || t.app;
      need(`${slug}/index.html`, 'folder');
      if (!t.live) {
        need(thumbOf(slug), 'thumbnail');
        if (exists(thumbOf(slug)) && !imageSize(path.join(ROOT, thumbOf(slug)))) problems.push(`cannot read the size of ${thumbOf(slug)}`);
      }
      if (t.moving) need(`images/thumbs/${slug}.webp`, 'moving thumbnail');
      if (t.app && t.img) need(t.img, 'picture');
      const poster = t.game && posterOf(slug);
      if (poster && !imageSize(path.join(ROOT, poster))) problems.push(`cannot read the size of ${poster}`);
    } else if (t.toy) {
      // checked above
    } else if (t.clip) {
      need(t.clip, 'clip'); need(t.img, 'still');
    } else if (t.photo) {
      need(t.img, 'image');
      if (exists(t.img) && !imageSize(path.join(ROOT, t.img))) problems.push(`cannot read the size of ${t.img}`);
      if (!t.alt) problems.push(`${t.title || t.img} has no alt text`);
    } else problems.push('a tile that is none of game, toy, app, clip or photo: ' + JSON.stringify(t));
    if (!t.title) problems.push('a tile with no title: ' + JSON.stringify(t));
  }
  return { problems };
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ---------- the parts ----------
function ransom(text) {
  const r = dice(text);
  return text.split(' ').map((word) => `<span class="sb-word">${[...word].map((ch, i) => {
    const font = LETTER_FONTS[(hash(word + i) + i) % LETTER_FONTS.length];
    const tint = TINTS[Math.floor(r() * TINTS.length)];
    return `<span class="sb-cut sb-f-${font} sb-t-${tint}" style="--r:${deg(between(r, -6, 6))};--y:${between(r, -4, 4).toFixed(1)}px">${esc(ch)}</span>`;
  }).join('')}</span>`).join(' ');
}

const FLOWER = `<svg class="sb-flower" viewBox="0 0 60 60" aria-hidden="true">${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="30" cy="15" rx="9" ry="13" transform="rotate(${a} 30 30)"/>`).join('')}<circle cx="30" cy="30" r="8"/></svg>`;

// A row: a strip with an arrow either side. The page's two headings name the sections;
// each row is named for screen readers only.
function shelf(id, title, items) {
  return [
    `<section class="sb-shelf sb-shelf-${id}" aria-label="${esc(title)}">`,
    `  <div class="sb-rail">`,
    `    <button type="button" class="sb-step sb-prev" aria-label="Back through ${esc(title)}" disabled>&lsaquo;</button>`,
    `    <div class="sb-track" tabindex="0" aria-label="${esc(title)}">`,
    ...items.map((h) => '      ' + h),
    `    </div>`,
    `    <button type="button" class="sb-step sb-next" aria-label="On through ${esc(title)}">&rsaquo;</button>`,
    `  </div>`,
    `</section>`,
  ].join('\n');
}

// A game: a postcard of the top of its poster (its title lettering and art), or of its
// screenshot when it has no poster. No words are added to the card.
function postcard(g) {
  const r = dice(g.game);
  const poster = posterOf(g.game);
  const pic = poster ? `<img class="gm-poster" src="${poster}" alt="" loading="lazy">` : `<img src="${thumbOf(g.game)}" alt="" loading="lazy">`;
  return `<a class="gm-postcard" href="${g.game}/index.html" aria-label="${esc(g.title)}" title="${esc(g.title)}" style="--r:${deg(between(r, -2.5, 2.5))}"><span class="gm-card">${pic}</span></a>`;
}

// A toy or a tool: a taped polaroid. A toy is played in place (a figure the page draws
// into); an app links to its folder.
function playCard(t, extra = '') {
  const r = dice(t.title);
  if (t.phone === false) extra += ' sb-nophone';   // left off a phone's front page (games.html has it)
  const label = esc(t.title) + (t.line ? ': ' + esc(t.line) : '');
  const style = `--r:${deg(between(r, -2.4, 2.4))};--tape:${deg(between(r, -8, 8))}`;
  // a toy may also open a folder: its heading, lettered over the top of the toy, is the link
  const heading = t.toy && t.app ? `<a class="sb-toytitle" href="${t.app}/index.html"><span>${esc(t.heading || t.title)}</span></a>` : '';
  // and a click anywhere on such a toy opens it too (main.js); the pointer still plays as it passes
  const opens = t.toy && t.app ? ` data-href="${t.app}/index.html"` : '';
  if (t.toy) return `<figure class="sb-play${extra}" role="group" aria-label="${label}" title="${label}" style="${style}"${opens}><div class="sb-toybox" data-toy="${t.toy}"></div>${heading}</figure>`;
  let inner;
  if (t.clip) inner = `<video src="${esc(t.clip)}" poster="${esc(t.img)}" autoplay muted loop playsinline preload="metadata" aria-hidden="true"></video>`;
  else if (t.live) inner = `<canvas class="mi-tile-canvas" id="mi-tile-canvas" width="760" height="475" aria-hidden="true"></canvas>`;
  else if (t.moving) inner = `<picture><source srcset="images/thumbs/${t.app}.webp" type="image/webp" media="(prefers-reduced-motion: no-preference)"><img src="${thumbOf(t.app)}" alt="" loading="lazy"></picture>`;
  // an app may name its own picture: a 3:4 poster shows from its top, where its title is
  else if (t.img) inner = `<img class="sb-poster" src="${esc(t.img)}" alt="" loading="lazy">`;
  else inner = `<img src="${thumbOf(t.app)}" alt="" loading="lazy">`;
  const href = t.clip ? t.photo : `${t.app}/index.html`;
  return `<a class="sb-play${extra}" href="${esc(href)}" aria-label="${label}" title="${label}" style="${style}"><span class="sb-toybox">${inner}</span></a>`;
}

// A photograph: a taped or clipped print, all one height; its own proportions set the width.
function photoCard(p, later = false) {
  const r = dice(p.title);
  const s = imageSize(path.join(ROOT, p.img));
  const ar = s ? s.w / s.h : 1.5;
  const holder = r() < 0.3 ? 'clip' : 'tape';
  const tint = TINTS[Math.floor(r() * TINTS.length)];
  const year = (p.photo.match(/\/(\d{4})\//) || [])[1];
  const title = esc(p.title) + (year ? ` (${year})` : '');
  return `<a class="sb-photo sb-${holder} sb-t-${tint}${later ? ' sb-later' : ''}" href="${esc(p.photo)}" title="${title}" style="--r:${deg(between(r, -3.5, 3.5))};--ar:${ar.toFixed(3)};--tape:${deg(between(r, -10, 10))}"><span class="sb-print"><img src="${esc(p.img)}" alt="${esc(p.alt)}" loading="lazy" width="${s ? s.w : ''}" height="${s ? s.h : ''}"></span></a>`;
}

function render(data) {
  const links = LINKS.map((l, i) =>
    `<a class="sb-stamp sb-t-${['pink', 'sky', 'mint'][i % 3]}" href="${l.href}">${l.icon}<span>${l.label}</span></a>`).join('\n          ');
  // one block of every photograph, in the themed rows' order (the themes head photos.html);
  // a wide screen shows the lines that fit, a phone the first PHONE_PHOTOS that are not
  // "phone": false. A photograph with "front": "<title>" takes that one's place here, and
  // that one is left to photos.html (Pink Fantasy in for the lizard, her call).
  const all = data.photos.flatMap((row) => row.tiles);
  const swaps = new Map(all.filter((t) => t.front && all.some((o) => o.title === t.front)).map((t) => [t.front, t]));
  const front = all.filter((t) => !swaps.has(t.front) || swaps.get(t.front) !== t).map((t) => swaps.get(t.title) || t);
  let shown = 0;
  const photoRows = shelf('photos', 'Photographs', front.map((t) => {
    const later = t.phone === false || shown >= PHONE_PHOTOS;
    if (!later) shown++;
    return photoCard(t, later);
  }));
  const more = (href, label) => `<p class="sb-more"><a href="${href}">${label}</a></p>`;
  const body = `<div class="sb-page">
  <section class="sb-one">
    <header class="sb-cover">
      <h1 class="sb-name" aria-label="${NAME}">${ransom(NAME)}</h1>
      <nav class="sb-links" aria-label="Elsewhere">
          ${links}
      </nav>
      ${FLOWER}
    </header>
    <div class="sb-shelves">
      <h2 class="sb-h">Games</h2>
${indent(shelf('games', 'Games', data.games.map(postcard)), 6)}
${indent(shelf('play', 'Toys and tools', data.toys.map((t) => playCard(t))), 6)}
      ${more('games.html', 'More games')}
      <h2 class="sb-h sb-h-photos">Photos</h2>
${indent(photoRows, 6)}
      ${more('photos.html', 'More photos')}
    </div>
    <div class="sb-side">
      <aside class="sb-today" aria-label="Today's forecast and plans">
        <div class="sb-forecast"></div>
        <div class="sb-planner"></div>
      </aside>
      <div class="sb-side-sad">${data.side ? playCard(data.side) : ''}</div>
    </div>
  </section>
  <footer class="sb-foot"><p>${FOOTER} <a href="${JOURNAL}">The photo journal &rarr;</a></p></footer>
</div>
<script type="module" src="machine-imaginaire/tile.js"></script>`;
  return [BEGIN, indent(body, 0), END].join('\n');
}

/* games.html / photos.html: every game, or every photograph in its themed groups, as one
   grid on a page of its own, with a way back. Written whole each build (nobody edits them).
   games.html starts with the front page's toys and tools (the live ones playable, mounted by
   wall/games-page.js) and then every game's postcard, all in the postcards' look.
   Every photograph is a link to its journal post, which has the gallery for it. */
function renderSub(kind, data) {
  const title = kind === 'games' ? 'Games' : 'Photos';
  const body = kind === 'games'
    // the front page's toys and tools (less any that are games, which have a postcard), then every game
    ? `<div class="sb-grid" aria-label="Games">\n${data.toys.filter((t) => !data.games.some((g) => g.game === t.app))
      .map((t) => '  ' + playCard({ ...t, phone: true })).concat(data.games.map((g) => '  ' + postcard(g))).join('\n')}\n</div>`
    : data.photos.map((row) => `<section class="sb-group" aria-label="${esc(row.row)}">\n  <h2 class="sb-group-h">${esc(row.row)}</h2>\n` +
      `  <div class="sb-grid">\n${row.tiles.map((t) => '    ' + photoCard(t)).join('\n')}\n  </div>\n</section>`).join('\n') +
      // Sad Flower's clip ends the photographs (on phones it is not on the front page)
      (data.side ? `\n<div class="sb-sub-sad">${playCard(data.side)}</div>` : '');
  const script = kind === 'photos' ? ''
    : `\n  <script type="module" src="wall/games-page.js"></script>` +
      (data.toys.some((t) => t.live) ? `\n  <script type="module" src="machine-imaginaire/tile.js"></script>` : '');
  const css = kind === 'games' ? `\n  <link rel="stylesheet" href="wall/toys.css" />` : '';
  return `<!DOCTYPE html>
<!-- generated from wall/tiles.json by tools/build-wall.js; edit those, not this -->
<html lang="en">

<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="description" content="${NAME} — ${kind === 'games' ? 'every game, small and playable in the browser' : 'photographs from the journal'}." />
  <title>${title} — ${NAME}</title>
  <link rel="icon" type="image/png" href="images/duck.png" />
  <link rel="stylesheet" href="lib/touch.css" />
  <link rel="stylesheet" href="style.css" />${css}
</head>

<body>
  <div class="sb-page sb-sub">
    <header class="sb-sub-top">
      <a class="sb-sub-home" href="index.html" aria-label="Back to the front page">&larr;</a>
      <h1 class="sb-h">${title}</h1>
    </header>
${indent(body, 4)}
    <footer class="sb-foot"><p>${FOOTER} <a href="${JOURNAL}">The photo journal &rarr;</a></p></footer>
  </div>${script}
</body>

</html>
`;
}

function indent(text, n) {
  const pad = ' '.repeat(n);
  return text.split('\n').map((l) => (l ? pad + l : l)).join('\n');
}

function splice(page, wall) {
  const a = page.indexOf(BEGIN), b = page.indexOf(END);
  if (a < 0 || b < 0) throw new Error('index.html has no wall:begin / wall:end markers');
  const lineStart = page.lastIndexOf('\n', a) + 1;
  return page.slice(0, lineStart) + wall.split('\n').map((l) => (l ? '  ' + l : l)).join('\n') + page.slice(b + END.length);
}

module.exports = { load, check, render, renderSub, splice, BEGIN, END, SUBPAGES };

if (require.main === module) {
  const { data, tiles } = load();
  const { problems } = check(tiles);
  console.log(`${data.games.length} games, ${data.toys.length} toys and tools, ${data.photos.reduce((n, r) => n + r.tiles.length, 0)} photographs in ${data.photos.length} rows.`);
  if (problems.length) {
    console.log('\nNot writing the page:');
    for (const p of problems) console.log('  ' + p);
    process.exit(1);
  }
  const page = fs.readFileSync(PAGE, 'utf8');
  const files = [[PAGE, page, splice(page, render(data))]];
  for (const [kind, file] of Object.entries(SUBPAGES)) {
    const was = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    files.push([file, was, renderSub(kind, data)]);
  }
  const stale = files.filter(([, was, next]) => was !== next);
  const name = (f) => path.basename(f);
  if (process.argv.includes('--check')) {
    if (stale.length) { console.log(`\n${stale.map(([f]) => name(f)).join(', ')} out of date: run node tools/build-wall.js`); process.exit(1); }
    console.log('index.html, games.html and photos.html match wall/tiles.json.');
  } else if (!stale.length) {
    console.log('index.html, games.html and photos.html already up to date.');
  } else {
    for (const [f, , next] of stale) fs.writeFileSync(f, next);
    console.log(`${stale.map(([f]) => name(f)).join(', ')} rewritten.`);
  }
}
