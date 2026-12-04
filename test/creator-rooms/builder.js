/* The builder: given a street, they put up cottages along it by themselves. A scaffold
   rises while they work, then a Bedroom stands there with an Arch onto the path, and a
   newcomer moves in: the worker a workshop is missing (here a baker for the bakery). Every
   cottage obeys the usual rules: never leaning on another kind of building. */
const R = window.__rooms;
const problems = [];
let detail = '';
try {
  R.sim.load([]); R.setTime('day'); R.setMode('build');
  if (R.sim.cheer < 100) R.cheer(100 - R.sim.cheer);
  R.pick('corridor'); R.tapCell(1, 6, true);
  R.pick('bakery'); R.tapCell(8, 2, true);
  R.pick('path'); for (let x = 2; x <= 9; x++) R.tapCell(x, 6, true);
  R.pick('path'); for (let z = 3; z <= 5; z++) R.tapCell(8, z, true);
  R.pick('arch'); R.tapEdge('v', 2, 6, 0, true); R.tapEdge('h', 8, 3, 1, true);
  R.setTool('npc'); R.ui.npc = 'builder'; R.tapCell(1, 6, true);
  R.draw();
  if (R.sim.npcs.length !== 1) problems.push(`placed ${R.sim.npcs.length} people, wanted 1`);
  const rooms0 = R.sim.pieces.filter((p) => p.t === 'home_bedroom').length;
  let scaffold = false, built = 0, people = R.sim.npcs.length;
  for (let i = 0; i < 6000 && built < 2; i++) {
    R.animateNpcs(0.05);
    if (i % 20 === 0) {
      R.draw();
      if (R.floors[0].getObjectByName('town-sites') && R.floors[0].getObjectByName('town-sites').children.length) scaffold = true;
    }
    built = R.sim.pieces.filter((p) => p.t === 'home_bedroom').length - rooms0;
  }
  if (!scaffold) problems.push('no scaffold went up');
  if (built < 2) problems.push(`built ${built} cottages, wanted 2`);
  const newcomers = R.sim.npcs.slice(people).map((n) => n.t);
  if (!newcomers.includes('baker')) problems.push(`nobody came to work the bakery: ${newcomers.join(',')}`);
  // each cottage is reachable from the street through its own Arch
  for (const p of R.sim.pieces.filter((q) => q.t === 'home_bedroom')) {
    if (!R.npcRoute([0, 1, 6], [0, p.x, p.z])) problems.push(`the cottage at ${p.x},${p.z} cannot be walked into`);
  }
  detail = `built ${built} cottages; newcomers ${newcomers.join(', ')}; ${R.sim.pieces.length} pieces`;
} catch (e) { problems.push('threw: ' + (e.stack || e).toString().slice(0, 300)); }
return JSON.stringify({ pass: !problems.length, detail: (problems.length ? problems.join('; ') + ' -- ' : '') + detail });
