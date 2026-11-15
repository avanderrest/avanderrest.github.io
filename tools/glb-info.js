/* What is inside a .glb model, without opening a 3D program.

       node tools/glb-info.js "images/minigames/cc0/car-kit/Models/GLB format/sedan.glb"
       node tools/glb-info.js "images/minigames/cc0/mini-characters/Models/GLB format/*.glb"
       node tools/glb-info.js some.glb --json            (one JSON object per model)

   For each model: its size (width x height x depth, in the model's own units, and where
   its floor is), the named parts (a car's `wheel-front-left` is what you spin; a person's
   `arm-left` is what an animation moves), the pictures it samples (Kenney kits share one
   small `Textures/colormap.png` that is the whole palette, which is what a recolour
   repaints), whether it is rigged, and its animations with their lengths.

   The size is what you fit to a game's tile: a Kenney house is about 1.3 across, so a
   one-tile house is scaled by 1/1.3. Reads the file's own JSON header only; nothing to
   install. Needs Node. */
'use strict';

const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const asJson = args.includes('--json');
const patterns = args.filter((a) => !a.startsWith('--'));
if (!patterns.length) { console.error('usage: node tools/glb-info.js <file.glb or "dir/*.glb"> [more ...] [--json]'); process.exit(2); }

// a "*" in the last part of a path, as the shell would on Linux (Windows shells do not)
function expand(p) {
  if (!p.includes('*')) return [p];
  const dir = path.dirname(p), re = new RegExp('^' + path.basename(p).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$', 'i');
  return fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => re.test(f)).sort().map((f) => path.join(dir, f)) : [];
}

function read(file) {
  const b = fs.readFileSync(file);
  if (b.toString('utf8', 0, 4) !== 'glTF') throw new Error('not a .glb');
  const len = b.readUInt32LE(12);
  const j = JSON.parse(b.toString('utf8', 20, 20 + len));
  const acc = j.accessors || [];
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  // the bounds of the raw meshes; good for Kenney's kits, which keep their nodes unscaled
  for (const m of j.meshes || []) for (const p of m.primitives) {
    const a = acc[p.attributes.POSITION];
    if (!a || !a.min) continue;
    for (let i = 0; i < 3; i++) { mn[i] = Math.min(mn[i], a.min[i]); mx[i] = Math.max(mx[i], a.max[i]); }
  }
  const r2 = (v) => Math.round(v * 100) / 100;
  const anims = (j.animations || []).map((a) => {
    let end = 0;
    for (const s of a.samplers) { const t = acc[s.input]; if (t && t.max) end = Math.max(end, t.max[0]); }
    return { name: a.name, secs: r2(end) };
  });
  return {
    file: path.basename(file),
    kb: Math.round(b.length / 1024),
    size: [0, 1, 2].map((i) => r2(mx[i] - mn[i])),
    floor: r2(mn[1]),
    parts: (j.nodes || []).map((n) => n.name).filter(Boolean),
    textures: (j.images || []).map((i) => i.uri || '(embedded)'),
    materials: (j.materials || []).map((m) => m.name),
    rigged: !!(j.skins && j.skins.length),
    animations: anims,
  };
}

let failed = 0;
for (const file of patterns.flatMap(expand)) {
  try {
    const m = read(file);
    if (asJson) { console.log(JSON.stringify(m)); continue; }
    console.log(m.file + '  (' + m.kb + ' KB)');
    console.log('  size   ' + m.size.join(' x ') + '  (w x h x d), floor at y ' + m.floor);
    console.log('  parts  ' + (m.parts.join(', ') || '-'));
    console.log('  look   ' + (m.textures.join(', ') || 'no textures') + (m.materials.length ? '; materials ' + m.materials.join(', ') : ''));
    if (m.rigged || m.animations.length) {
      console.log('  rig    ' + (m.rigged ? 'skinned' : 'not skinned') + ', ' + m.animations.length + ' animations');
      if (m.animations.length) console.log('         ' + m.animations.map((a) => a.name + ' ' + a.secs + 's').join(', '));
    }
  } catch (e) {
    failed++;
    console.error(file + ': ' + e.message);
  }
}
process.exit(failed ? 1 : 0);
