/* People live on whichever storey you place them on, and they can walk up to work in a room
   above: the route climbs the stair instead of cutting through the wall beneath it. Their
   figures belong to that floor's group and keep its height after a rebuild. A person cannot
   be put on a bare landing, and Remove/Undo work up there like they do downstairs. */
const R = window.__rooms;
const problems = [];
const CELL = 4, HALF = 6 * CELL, U = R.stair.upper;
const $ = (id) => document.getElementById(id);

R.sim.load([]);
R.setTime('day');
R.setMode('build');
R.draw();                                    // also drops any upper view left by an earlier case

R.pick('corridor'); R.tapCell(5, 10, true);
R.pick('stairs'); R.tapCell(6, 10, true);
R.pick('corridor'); R.tapCell(5, 9, true);
R.pick('corridor'); R.tapCell(6, 9, true);
R.pick('arch'); R.ui.r = 0; R.tapEdge('v', 6, 10, 0, true);
R.draw();
$('btn-up').click(); R.draw();
if (R.ui.floor !== 1) problems.push('could not select the second storey');
R.pick('corridor'); R.tapCell(5, 10, true);
R.pick('library'); R.tapCell(5, 9, true);
R.pick('arch'); R.ui.r = 0; R.tapEdge('v', 6, 10, 0, true);
R.ui.r = 1; R.tapEdge('h', 5, 10, 1, true);
R.draw();

if (R.sim.fitsNpc('guard', 6, 10, 1).ok) problems.push('a person could stand on the bare landing');
R.setTool('npc'); R.ui.npc = 'guard'; R.tapCell(5, 10, true);
const guard = R.sim.npcs.find((n) => n.t === 'guard');
if (!guard || guard.y !== 1) problems.push(`the guard did not move upstairs: ${JSON.stringify(guard)}`);
R.draw();
const findActor = (who) => R.floors && R.floors.flatMap((g) => g.children)
  .find((o) => o.userData && o.userData.npc === who);
const worldY = (obj) => obj.getWorldPosition(R.three.hero.position.clone()).y;
if (!findActor(guard) || findActor(guard).parent !== R.floors[1])
  problems.push('the upstairs guard is not in the second-storey group');
else if (Math.abs(worldY(findActor(guard)) - (U + R.models.FLOOR_T)) > 0.02)
  problems.push(`the upstairs guard stands at the wrong height: ${worldY(findActor(guard))}`);
if (R.floors[0].children.some((o) => o.userData && o.userData.npc === guard))
  problems.push('the upstairs guard was also drawn downstairs');

R.setTool('delete'); R.tapCell(5, 10, true);
if (R.sim.npcs.includes(guard)) problems.push('Remove left the upstairs guard behind');
R.sim.undo(); R.draw();
if (!R.sim.npcs.includes(guard) || !findActor(guard)) problems.push('Undo lost the upstairs guard');
R.setTool('delete'); R.tapCell(5, 10, true);

// A royal downstairs is sent to the library upstairs. The route must include the stair and
// the figure must visibly rise through it before sitting at the desk.
$('btn-down').click(); R.draw();
R.setTool('npc'); R.ui.npc = 'royal'; R.tapCell(5, 10, true);
R.draw();
const royal = R.sim.npcs.find((n) => n.t === 'royal');
if (!royal || royal.y !== 0) problems.push(`the royal was placed downstairs: ${JSON.stringify(royal)}`);
if (!R.npcJob(0)) problems.push('the royal could not find the library upstairs');
let states = R.npcStates();
const goal = states[0] && states[0].workGoal;
if (!goal || goal.floor !== 1 || !goal.key.includes('library'))
  problems.push(`the royal is heading for ${JSON.stringify(goal)}, not the upstairs library`);
if (!states[0] || !states[0].path.some((p) => p[2] === 1))
  problems.push(`the route never changes storey: ${JSON.stringify(states[0] && states[0].path)}`);

let settled = false, sawClimb = false, peak = 0, last = '';
// The route through the winder alone takes about seven seconds, so the whole trip can run
// past fifteen; the budget rides it out the way npc.behave rides out chained chats.
for (let i = 0; i < 480 && !settled; i++) {
  R.animateNpcs(0.05);
  states = R.npcStates();
  const s = states[0], actor = findActor(royal);
  if (actor) {
    const y = worldY(actor);
    peak = Math.max(peak, y);
    if (s.mode === 'walk' && s.floor === 1 && y > 0.8 && y < U + 0.15) sawClimb = true;
  }
  last = `${s.mode}/${s.job || '-'}@${s.x},${s.z}f${s.floor}`;
  if (s.mode === 'sit' && s.floor === 1 && s.job === 'royal' &&
      s.work && s.work.floor === 1 && s.work.key.includes('library')) settled = true;
}
if (!settled) problems.push(`the royal never sat down in the upstairs library: ${last}`);
if (!sawClimb) problems.push(`the royal skipped the stair climb: peak y ${peak.toFixed(2)}`);

return JSON.stringify({
  pass: !problems.length,
  detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
    `guard on floor ${guard && guard.y}, royal reached floor ${states[0] && states[0].floor}, peak y ${peak.toFixed(2)}`,
});
