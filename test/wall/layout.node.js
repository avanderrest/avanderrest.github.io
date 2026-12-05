// The front page's data: every tile in wall/tiles.json resolves to a real folder, picture
// or clip, and index.html is exactly what tools/build-wall.js would write now. How the
// page then lays out in a real browser is rows.js.
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const wall = require(path.join(ROOT, 'tools', 'build-wall.js'));

export default function () {
  const { data, tiles } = wall.load();
  const { problems } = wall.check(tiles);
  const page = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const inSync = wall.splice(page, wall.render(data)) === page;
  const subStale = Object.entries(wall.SUBPAGES).filter(([kind, file]) =>
    !fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== wall.renderSub(kind, data)).map(([kind]) => kind + '.html');
  const html = wall.render(data);
  const count = (re) => (html.match(re) || []).length;
  const photos = data.photos.reduce((n, r) => n + r.tiles.length, 0);
  const fail = problems.slice();
  if (!inSync) fail.push('index.html is out of date: run node tools/build-wall.js');
  if (subStale.length) fail.push(subStale.join(', ') + ' out of date: run node tools/build-wall.js');
  const games = wall.renderSub('games', data), photoPage = wall.renderSub('photos', data);
  if ((games.match(/class="gm-postcard"/g) || []).length !== data.games.length) fail.push('games.html is missing a game');
  if (count(/class="gm-postcard"/g) !== data.games.length) fail.push('a game is missing its postcard');
  const swapped = data.photos.flatMap((r) => r.tiles).filter((t) => t.front).length;   // "front" swaps one out
  if (count(/class="sb-photo /g) !== photos - swapped) fail.push('a photograph is missing its print');
  if ((photoPage.match(/class="sb-photo /g) || []).length !== photos) fail.push('photos.html is missing a photograph');
  if (count(/class="sb-play[ "]/g) !== data.toys.length + (data.side ? 1 : 0)) fail.push('a toy, tool or the clip is missing');
  if (count(/class="sb-shelf /g) !== 3) fail.push('a row is missing (games, toys, photographs)');
  return {
    pass: !fail.length,
    detail: `${data.games.length} games, ${data.toys.length} toys and tools, ${photos} photographs in ${data.photos.length} rows; games.html and photos.html current` +
      (fail.length ? ' -- ' + fail.join('; ') : ''),
  };
}
