/* The NPC button cycles through the townsfolk, arms a placement tool, and puts a little
   figure into the room under the pointer. A royal picks one of four looks but stays one
   button and one kind of person. Remove takes the person before the room, Undo restores
   them, and the green ground runs beyond the build grid. */
const R = window.__rooms;
const problems = [];
R.sim.load([]);
R.setMode('build');
R.pick('corridor'); R.tapCell(5, 10, true);
R.pick('hall'); R.tapCell(3, 9, true);

const btn = document.getElementById('btn-npc');
if (!btn) problems.push('there is no NPC button');
else {
  const first = btn.textContent, names = [];
  for (let i = 0; i < 12; i++) {
    btn.click();
    const label = btn.textContent;
    if (label === first) break;
    names.push(label);
  }
  if (!names.every((s) => /^NPC: /.test(s)) || names.length !== 4 || new Set(names).size !== 4)
    problems.push(`the button did not cycle: ${first}, ${names.join(', ')}`);
  if (!names.includes('NPC: Chef')) problems.push('Chef is missing from the cycle');
  for (const role of ['King', 'Queen', 'Duke', 'Baron'])
    if (names.includes(`NPC: ${role}`)) problems.push(`${role} got its own button`);
  if (R.ui.tool !== 'npc' || btn.getAttribute('aria-pressed') !== 'true') problems.push('the button did not arm placement');
  while (R.ui.npc !== 'villager') btn.click();

  R.ui.hover = { x: 5, z: 10 }; R.ui.edge = null; R.setTool('npc');
  if (R.sim.fitsNpc('villager', 12, 12).ok) problems.push('a person could stand on bare plate');
  R.tapCell(5, 10, true);
  if (R.sim.npcs.length !== 1 || R.sim.npcs[0].t !== 'villager') problems.push(`placed ${JSON.stringify(R.sim.npcs)}`);
  R.draw();
  if (!R.castle.group.getObjectByName('npc-villager')) problems.push('the villager is not on screen');

  R.setTool('delete'); R.tapCell(5, 10, true);
  if (R.sim.npcs.length || R.sim.pieceAt(5, 10) < 0) problems.push('Remove did not take the person first');
  R.sim.undo(); R.draw();
  if (R.sim.npcs.length !== 1 || !R.castle.group.getObjectByName('npc-villager')) problems.push('Undo lost the person');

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
}

const floor = R.three.world.children[0] && R.three.world.children[0].children[0];
if (!floor || !(floor.scale.x > 1000)) problems.push('the green floor still has an edge');

return JSON.stringify({
  pass: !problems.length,
  detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
    `${R.sim.npcs.length} people, tool ${R.ui.tool}, floor ${floor && floor.scale.x}`,
});
