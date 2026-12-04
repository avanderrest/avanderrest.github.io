/* The town: a street of path with a bakery, a tavern, a tailor and two fields along it, each
   joined to the path by an Arch. Left to themselves the townsfolk must run every trade end
   to end: the farmer harvests and fills the flour sacks, the baker bakes and sets loaves out
   and someone eats one; the innkeeper pours, someone drinks at a table and the empty comes
   back; the tailor sews a hat and someone keeps it; the bard plays and someone dances. Each
   enjoyment raises the town's cheer. Locked pieces refuse to be placed until earned. */
const R = window.__rooms;
const problems = [];
const seen = {};
let cheer0 = 0, maxFlour = 0;
const want = ['sheaf', 'harvested', 'baked', 'loaves', 'eating', 'poured', 'mugs', 'drinking', 'collected',
  'sewn', 'hats', 'worn', 'playing', 'dancing', 'carved', 'playing with a toy', 'painted', 'admiring', 'picked', 'given a posy', 'shopping', 'a guard with a new sword', 'forked hay', 'grooming', 'petting the horse', 'horse eating'];
try {
R.sim.load([]); R.setTime('day'); R.setMode('build');

// Nothing is locked: the whole town and the whole land are open from a fresh start.
if (R.sim.land !== 20) problems.push(`land is ${R.sim.land} on a fresh start, wanted 20`);
if (document.querySelector('.lr-piece.locked, .lr-person.locked')) problems.push('a button shows a lock');

R.pick('bakery'); R.tapCell(2, 2, true);
R.pick('tavern'); R.tapCell(6, 1, true);
R.pick('tailor_shop'); R.tapCell(8, 4, true);
R.pick('path'); for (let x = 2; x <= 9; x++) R.tapCell(x, 3, true);
R.pick('field'); R.tapCell(4, 4, true); R.tapCell(5, 4, true);
R.pick('toyshop'); R.tapCell(2, 5, true);
R.pick('studio'); R.tapCell(6, 5, true);
R.pick('path'); for (const [x, z] of [[2, 4], [3, 4], [6, 4], [7, 4]]) R.tapCell(x, z, true);
R.pick('flowers'); R.tapCell(10, 3, true);
R.pick('shop'); R.tapCell(10, 4, true);
R.pick('armoury'); R.tapCell(10, 1, true);
R.pick('path'); R.tapCell(10, 2, true); R.tapCell(11, 3, true); R.tapCell(12, 3, true);
R.pick('stable'); R.tapCell(12, 2, true);
R.pick('arch');
R.tapEdge('h', 2, 3, 1, true);                     // bakery onto the path
R.tapEdge('h', 6, 3, 1, true);                     // tavern
R.tapEdge('h', 8, 4, 1, true);                     // tailor
R.tapEdge('h', 2, 5, 1, true);                     // toymaker, from the path above it
R.tapEdge('h', 6, 5, 1, true);                     // studio
R.tapEdge('h', 10, 4, 1, true);                    // shop, from the flowerbed
R.tapEdge('h', 10, 2, 1, true);                    // armoury, onto a path below it
R.tapEdge('h', 12, 3, 1, true);                    // stable
R.draw();
const kinds = R.sim.pieces.map((p) => p.t);
for (const t of ['bakery', 'tavern', 'tailor_shop', 'field', 'path', 'arch'])
  if (!kinds.includes(t)) problems.push(`no ${t} was placed`);
if (kinds.filter((t) => t === 'arch').length !== 8) problems.push(`placed ${kinds.filter((t) => t === 'arch').length} arches, wanted 8`);
for (const t of ['toyshop', 'studio', 'flowers']) if (!kinds.includes(t)) problems.push(`no ${t} was placed`);

R.setTool('npc');
for (const [t, x, z] of [['baker', 2, 2], ['farmer', 3, 2], ['innkeeper', 6, 1], ['bard', 7, 1],
  ['tailor', 8, 4], ['guard', 7, 2], ['maid', 6, 2], ['merchant', 10, 4],
  ['toymaker', 2, 5], ['child', 3, 5], ['painter', 6, 5], ['gardener', 7, 5], ['blacksmith', 11, 1], ['stablehand', 13, 2]]) { R.ui.npc = t; R.tapCell(x, z, true); }
R.draw();
if (R.sim.npcs.length !== 14) problems.push(`placed ${R.sim.npcs.length} people, wanted 14`);

// The street joins the bakery to the tailor through the path.
if (!R.npcRoute([0, 2, 2], [0, 9, 4])) problems.push('no route from the bakery to the tailor along the path');

const bakery = R.sim.pieces.find((p) => p.t === 'bakery'), tavern = R.sim.pieces.find((p) => p.t === 'tavern');
const tailor = R.sim.pieces.find((p) => p.t === 'tailor_shop'), fields = R.sim.pieces.filter((p) => p.t === 'field');
R.trades.state(fields[0]).grow = 0.98;             // one field nearly ripe, so the farmer's round shows
const mark = (k) => { seen[k] = (seen[k] || 0) + 1; };
cheer0 = R.sim.cheer;
maxFlour = R.trades.state(bakery).flour;
for (let i = 0; i < 12000; i++) {
  R.animateNpcs(0.05);
  if (i % 10) continue;
  for (const s of R.npcStates()) {
    if (s.carry === 'sheaf') mark('sheaf');
    if (s.t === 'baker' && s.carry === 'loaf') mark('baked');
    if (s.t !== 'baker' && s.carry === 'loaf' && s.using != null) mark('eating');
    if (s.t === 'innkeeper' && s.carry === 'mug') mark('poured');
    if (s.t !== 'innkeeper' && s.carry === 'mug' && s.using != null) mark('drinking');
    if (s.t === 'innkeeper' && s.carry === 'empty') mark('collected');
    if (s.t === 'tailor' && s.carry === 'hat') mark('sewn');
    if (s.t !== 'tailor' && s.hat != null) mark('worn');
    if (s.job === 'play') mark('playing');
    if (s.job === 'dance') mark('dancing');
    if (s.t === 'toymaker' && (s.carry === 'ball' || s.carry === 'horse')) mark('carved');
    if (s.t === 'child' && s.job === 'play-toy') mark('playing with a toy');
    if (s.t === 'painter' && s.carry === 'painting') mark('painted');
    if (s.job === 'admire') mark('admiring');
    if (s.t === 'gardener' && s.carry === 'posy') mark('picked');
    if (s.posy > 0) mark('given a posy');
    if (s.job === 'buy-goods') mark('shopping');
    if (s.t === 'guard' && s.blade > 0) mark('a guard with a new sword');
    if (s.t === 'stablehand' && s.carry === 'hay') mark('forked hay');
    if (s.job === 'groom') mark('grooming');
    if (s.job === 'pet-horse') mark('petting the horse');
  }
  maxFlour = Math.max(maxFlour, R.trades.state(bakery).flour);
  if (R.trades.state(bakery).loaves > 0) mark('loaves');
  if (R.trades.state(tavern).mugs > 0) mark('mugs');
  if (R.trades.state(tailor).hats.length) mark('hats');
  if (R.trades.state(fields[0]).grow < 0.5) mark('harvested');
  const stable = R.sim.pieces.find((p) => p.t === 'stable');
  if (stable && R.trades.state(stable).eat > 0) mark('horse eating');
}
for (const k of want) if (!seen[k]) problems.push(`never saw: ${k}`);
if (!(R.sim.cheer > cheer0)) problems.push('the town earned no cheer');
// conservation-ish: counts stay in range
const g = R.trades.state(tavern);
if (g.mugs < 0 || g.empties.some((n) => n < 0)) problems.push(`tavern counts went negative: ${JSON.stringify(g)}`);
const saved = R.sim.save();
if (saved.cheer !== R.sim.cheer) problems.push('cheer is not in the save');
if (seen.worn && !saved.npcs.some((n) => n.hat != null)) problems.push('a worn hat is not in the save');

} catch (e) { problems.push('threw: ' + (e.stack || e).toString().slice(0, 400)); }
return JSON.stringify({
  pass: problems.length === 0,
  detail: problems.length ? problems.join('; ')
    : `cheer ${cheer0} -> ${R.sim.cheer}; ${want.map((k) => `${k} ${seen[k]}`).join(', ')}; flour peaked at ${maxFlour}`,
});
