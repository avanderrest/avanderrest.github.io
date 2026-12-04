/* The People tab lists each townsperson as a button, arms a placement tool, and puts a little
   figure into the room under the pointer. A royal picks one of four looks but stays one
   button and one kind of person. Remove takes the person before the room, Undo restores
   them, and the green ground runs beyond the build grid. */
const R = window.__rooms;
const problems = [];
R.sim.load([]);
R.setMode('build');
R.pick('corridor'); R.tapCell(5, 10, true);
R.pick('hall'); R.tapCell(3, 9, true);

const people = [...document.querySelectorAll('.lr-person')].map((b) => b.dataset.npc);
if (people.join(',') !== 'guard,royal,merchant,chef,librarian,blacksmith,maid,baker,farmer,innkeeper,tailor,bard,toymaker,child,gardener,painter,builder,stablehand')
  problems.push(`the People tab changed: ${people.join(',')}`);
for (const role of ['king', 'queen', 'duke', 'baron'])
  if (people.includes(role)) problems.push(`${role} got its own button`);
const maidBtn = document.querySelector('.lr-person[data-npc="maid"]');
if (!maidBtn) problems.push('Maid is missing from the People tab');
else {
  maidBtn.click();
  if (R.ui.tool !== 'npc' || R.ui.npc !== 'maid' || R.ui.tab !== 'people')
    problems.push('the Maid button did not arm placement');
  if (maidBtn.getAttribute('aria-pressed') !== 'true')
    problems.push('the Maid button did not show as pressed');
}

R.ui.hover = { x: 5, z: 10 }; R.ui.edge = null; R.setTool('npc');
if (R.sim.fitsNpc('maid', 12, 12).ok) problems.push('a person could stand on bare plate');
R.tapCell(5, 10, true);
if (R.sim.npcs.length !== 1 || R.sim.npcs[0].t !== 'maid') problems.push(`placed ${JSON.stringify(R.sim.npcs)}`);
R.draw();
if (!R.castle.group.getObjectByName('npc-maid')) problems.push('the maid is not on screen');

R.setTool('delete'); R.tapCell(5, 10, true);
if (R.sim.npcs.length || R.sim.pieceAt(5, 10) < 0) problems.push('Remove did not take the person first');
R.sim.undo(); R.draw();
if (R.sim.npcs.length !== 1 || !R.castle.group.getObjectByName('npc-maid')) problems.push('Undo lost the person');

R.setTool('npc');
for (const [t, x, z] of [['royal', 4, 9], ['chef', 3, 10]]) {
  R.ui.npc = t; R.tapCell(x, z, true);
  if (!R.sim.npcs.some((n) => n.t === t && n.x === x && n.z === z))
    problems.push(`${t} did not go into the hall`);
}
const royal = R.sim.npcs.find((n) => n.t === 'royal');
if (!royal || !['king', 'queen', 'duke', 'baron'].includes(royal.v))
  problems.push(`the royal picked an odd look: ${JSON.stringify(royal)}`);
R.draw();
for (const t of ['royal', 'chef'])
  if (!R.castle.group.getObjectByName('npc-' + t)) problems.push(`the ${t} is not on screen`);
for (const t of ['king', 'queen', 'duke', 'baron'])
  if (R.castle.group.getObjectByName('npc-' + t)) problems.push(`${t} became a separate person`);
const figure = R.castle.group.getObjectByName('npc-royal');
if (figure && figure.userData.variant !== royal.v) problems.push('the royal mesh wears a different crown');

const plate = R.three.world.getObjectByName('baseplate') || R.three.world.children[0];   // rebuilt when the land grows
const floor = plate && plate.children[0];
if (!floor || !(floor.scale.x > 1000)) problems.push('the green floor still has an edge');

return JSON.stringify({
  pass: !problems.length,
  detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
    `${R.sim.npcs.length} people, tool ${R.ui.tool}, floor ${floor && floor.scale.x}`,
});
