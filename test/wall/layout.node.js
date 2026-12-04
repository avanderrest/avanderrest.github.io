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
  const html = wall.render(data);
  const count = (re) => (html.match(re) || []).length;
  const photos = data.photos.reduce((n, r) => n + r.tiles.length, 0);
  const fail = problems.slice();
  if (!inSync) fail.push('index.html is out of date: run node tools/build-wall.js');
  if (count(/class="gm-postcard"/g) !== data.games.length) fail.push('a game is missing its postcard');
  if (count(/class="sb-photo /g) !== photos) fail.push('a photograph is missing its print');
  if (count(/class="sb-play"/g) !== data.toys.length + (data.side ? 1 : 0)) fail.push('a toy, tool or the clip is missing');
  if (count(/class="sb-shelf /g) !== 2 + data.photos.length) fail.push('a row is missing');
  return {
    pass: !fail.length,
    detail: `${data.games.length} games, ${data.toys.length} toys and tools, ${photos} photographs in ${data.photos.length} rows` +
      (fail.length ? ' -- ' + fail.join('; ') : ''),
  };
}
