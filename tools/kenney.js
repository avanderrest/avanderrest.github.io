/* Fetch a Kenney asset pack by name into the staging library, and keep it only if it is CC0.

       node tools/kenney.js car-kit
       node tools/kenney.js city-kit-suburban mini-characters mini-shop
       node tools/kenney.js mini-shop --force          (fetch again over a copy already there)

   The name is the last part of the pack's page, kenney.nl/assets/<name>. Each pack lands
   unzipped in images/minigames/cc0/<name>/ (gitignored: the packs are big, and only the
   files a game uses get copied into its folder). Then its License.txt is read: a pack that
   does not say Creative Commons Zero is deleted again, and the run fails.

   How the download works, since the page hides it: the Download button asks
   https://kenney.nl/download-link/<id> for a fresh signed link, where <id> is the text
   "assets/<name>" written as hex, and the answer is JSON { url } (or { error }). The zip
   links are signed per request and expire, so never save one; ask again.

   After fetching, look before choosing:
       python tools/contact-sheet.py out.jpg "images/minigames/cc0/<name>/Previews/*.png"
       node tools/glb-info.js "images/minigames/cc0/<name>/Models/GLB format/*.glb"

   Needs Node 20+ (fetch) and `tar`, which Windows 10+ ships and which unpacks zips. */
'use strict';

const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const LIB = path.join(ROOT, 'images', 'minigames', 'cc0');
const args = process.argv.slice(2);
const force = args.includes('--force');
const names = args.filter((a) => !a.startsWith('--'));
if (!names.length) { console.error('usage: node tools/kenney.js <pack-name> [more ...] [--force]'); process.exit(2); }

const UA = { 'User-Agent': 'Mozilla/5.0 (asset fetch)' };
// Windows' own tar (bsdtar) unpacks zips. Git Bash puts GNU tar first on the PATH, which
// reads the "C:" of a path as a remote host, so ask for Windows' one by its full path.
const WIN_TAR = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
const TAR = process.platform === 'win32' && fs.existsSync(WIN_TAR) ? WIN_TAR : 'tar';

async function fetchPack(name) {
  if (!/^[a-z0-9-]+$/.test(name)) throw new Error('not a pack name: ' + name);
  const dir = path.join(LIB, name);
  if (fs.existsSync(dir) && !force) return { name, dir, note: 'already here (--force to fetch again)' };

  const id = Buffer.from('assets/' + name).toString('hex');
  const res = await fetch('https://kenney.nl/download-link/' + id, { headers: { ...UA, Referer: 'https://kenney.nl/assets/' + name } });
  const link = await res.json().catch(() => ({}));
  if (!link.url) throw new Error(name + ': no download (' + (link.error || res.status) + ') — check the name at kenney.nl/assets');

  const zip = await fetch(link.url, { headers: UA });
  if (!zip.ok) throw new Error(name + ': zip download failed, ' + zip.status);
  fs.mkdirSync(LIB, { recursive: true });
  const file = path.join(LIB, name + '.zip');
  fs.writeFileSync(file, Buffer.from(await zip.arrayBuffer()));
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir);
  try { execFileSync(TAR, ['-xf', file, '-C', dir]); }
  catch (e) { fs.rmSync(dir, { recursive: true, force: true }); throw new Error(name + ': could not unpack the zip (' + e.message.split('\n')[0] + ')'); }
  finally { fs.rmSync(file, { force: true }); }

  // the licence decides whether it stays
  const lic = ['License.txt', 'license.txt', 'LICENSE.txt'].map((f) => path.join(dir, f)).find((f) => fs.existsSync(f));
  const text = lic ? fs.readFileSync(lic, 'utf8') : '';
  if (!/Creative Commons Zero|CC0|publicdomain\/zero/i.test(text)) {
    fs.rmSync(dir, { recursive: true, force: true });
    throw new Error(name + ': licence is not CC0' + (lic ? '' : ' (no License.txt)') + ', so it was not kept');
  }
  const version = (text.match(/^\s*(.+\(\d[\d.]*\))\s*$/m) || [])[1];
  return { name, dir, note: (version ? version.trim() + ', ' : '') + 'CC0' };
}

function summary(dir) {
  const glb = path.join(dir, 'Models', 'GLB format');
  const models = fs.existsSync(glb) ? fs.readdirSync(glb).filter((f) => f.endsWith('.glb')).length : 0;
  const previews = fs.existsSync(path.join(dir, 'Previews')) ? fs.readdirSync(path.join(dir, 'Previews')).length : 0;
  return models ? models + ' .glb models, ' + previews + ' previews' : fs.readdirSync(dir).join(', ');
}

(async () => {
  let failed = 0;
  for (const name of names) {
    try {
      const r = await fetchPack(name);
      console.log(name + ': ' + r.note + ' — ' + summary(r.dir));
      console.log('  ' + path.relative(ROOT, r.dir));
    } catch (e) {
      failed++;
      console.error(e.message);
    }
  }
  process.exit(failed ? 1 : 0);
})();
