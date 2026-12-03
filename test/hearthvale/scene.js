/* The page draws a village and lets you walk in it.

   Lays out a small village through the debug handle (the same verbs the strip calls), runs it
   on a day, and checks the scene has what it should: walls with bricks, a roof per finished
   room, a mesh per villager. Then walks as someone: steering moves them and walls stop them. */
const H = window.__hearthvale, w = H.w;
const problems = [];
w.newGame(4242);
const G = w.GREEN;
const put = (t, x, z, r = 0) => { const res = w.place(t, G.x + x, G.z + z, r); if (!res.ok) problems.push(`${t} at ${x},${z}: ${res.why}`); return res.piece; };
const bed = put('bedroom', -3, -3, 0);
w.addPerson(null); w.addPerson(null);
put('woodcutter', 3, -3, 0);
put('well', 0, 3);
let field = { ok: false, why: 'nowhere fits' };
for (let dz = 2; dz < 9 && !field.ok; dz++) for (let dx = -8; dx < 4 && !field.ok; dx++) if (w.plotFits('field', G.x + dx, G.z + dz, G.x + dx + 2, G.z + dz + 2).ok) field = w.paint('field', G.x + dx, G.z + dz, G.x + dx + 2, G.z + dz + 2);
if (!field.ok) problems.push('field: ' + field.why);
H.fast(30);
H.frame(); H.frame();
const built = w.P.filter((p) => p.built && p.t !== 'cart' && p.t !== 'bridge').length;
const roofs = H.layers.roofs.children.length;
const bricks = H.layers.rooms.userData.bricks.mesh.count;
if (built < 3) problems.push(`only ${built} things built after 30 hours`);
if (roofs < 2) problems.push(`${roofs} roofs`);
if (bricks < 80) problems.push(`${bricks} bricks`);
if (H.people.size !== w.V.length) problems.push(`${H.people.size} people drawn for ${w.V.length} villagers`);
// walk as the first villager, out of the bedroom door and back against a wall
const v = w.V[0];
H.startWalk(v.id);
if (H.mode !== 'walk') problems.push('did not start walking');
const b = w.piece(bed.id);
const fx = w.fixtures(b)[0];
v.x = fx.x; v.z = fx.z + 1.4;   // stand by the bed
const before = { x: v.x, z: v.z };
for (let i = 0; i < 120; i++) w.steer(0, -1, 1 / 60);   // walk north, into the back wall
const blocked = v.z > b.z * 4 + 0.2;
if (!blocked) problems.push(`walked through the back wall to z ${v.z.toFixed(2)} (wall at ${b.z * 4})`);
const prompts = w.prompts().map((p) => p.act);
H.stopWalk();
return JSON.stringify({ pass: !problems.length, detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
  `${built} built, ${roofs} roofs, ${bricks} bricks, ${H.people.size} people; walked ${before.z.toFixed(1)}->${v.z.toFixed(1)} against the wall; prompts by the bed: ${prompts.join(',')}` });
