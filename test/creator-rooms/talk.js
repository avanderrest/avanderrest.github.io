/* Walking up to another townsperson offers E · Talk in the hint pill, and pressing it
   gives a greeting from that person instead of starting the player's own job. */
const R = window.__rooms;
const problems = [];
const KEY = 'creator-rooms-save-v1';

return (() => {
  localStorage.removeItem(KEY);
  R.sim.load([]);
  R.setMode('build');
  R.setTime('day');
  R.draw();

  R.pick('corridor'); R.tapCell(4, 4, true);
  R.pick('corridor'); R.tapCell(6, 4, true);
  R.setTool('npc'); R.ui.npc = 'maid'; R.tapCell(4, 4, true);
  R.setTool('npc'); R.ui.npc = 'guard'; R.tapCell(6, 4, true);
  R.draw();
  if (R.sim.npcs.length !== 2) problems.push(`placed ${R.sim.npcs.length} people, not two`);

  if (!R.playAs(0)) problems.push('could not walk in as the maid');
  const guard = R.npcStates().find((n) => n.t === 'guard');
  if (!guard) problems.push('the guard had no castle copy');

  // Stand just beside the guard: close enough to talk, and this person is not the one being
  // played, so they must be offered even though the maid has a tidy-up job.
  if (guard) { R.sim.player.x = guard.x - 1.5; R.sim.player.z = guard.z; }
  R.step(0);
  const pill = document.getElementById('lr-prompt');
  if (pill.hidden || pill.textContent !== 'E · Talk')
    problems.push(`pill showed "${pill.textContent}" (hidden ${pill.hidden})`);
  const intent = R.intent();
  if (!intent || intent.type !== 'talk' || intent.label !== 'Talk')
    problems.push(`intent was ${JSON.stringify(intent)}`);

  R.pressAction();
  const said = document.getElementById('lr-toast').textContent;
  if (!said.startsWith('Guard: "')) problems.push(`pressing E said "${said}"`);
  if (!R.taskState()) { /* no job should have started */ }
  else problems.push(`talking started the ${R.taskState().kind} job`);

  // Like townsfolk meeting one another: they stop in place, turn to face you, then resume.
  const before = R.npcStates().find((n) => n.t === 'guard');
  if (!before || before.mode !== 'talk') problems.push(`the guard is ${before && before.mode}, not talking`);
  const bx = before.x, bz = before.z, player = R.sim.player;
  const wantYaw = -Math.atan2(player.x - bx, -(player.z - bz));   // the model faces -z
  R.animateNpcs(0.1);
  const after = R.npcStates().find((n) => n.t === 'guard');
  if (after.mode !== 'talk') problems.push(`the guard left the chat: ${after.mode}`);
  if (Math.hypot(after.x - bx, after.z - bz) > 0.01) problems.push('the other person did not stand still');
  const yaw = Math.abs((after.yaw - wantYaw + Math.PI * 3) % (Math.PI * 2) - Math.PI);
  if (yaw > 0.05) problems.push(`the guard faced ${after.yaw.toFixed(2)}, not the player (${wantYaw.toFixed(2)})`);
  R.animateNpcs(7);             // the greeting runs 4-6s; ride out the longest one
  const done = R.npcStates().find((n) => n.t === 'guard');
  if (done.mode !== 'idle' || done.partner != null) problems.push(`the chat did not end: ${done.mode}`);

  // Walk back to your own empty cell and the offer is gone (that cell's bench is offered
  // instead; the person you are playing is never someone you can talk to).
  R.sim.player.x = (4.5) * 4; R.sim.player.z = (4.5) * 4;
  R.step(0);
  if (pill.textContent === 'E · Talk') problems.push('the talk offer stayed up after walking away');
  if (R.intent() && R.intent().type === 'talk') problems.push('walking away still offered a talk');

  return JSON.stringify({
    pass: !problems.length,
    detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
      `pill "${pill.textContent}", greeting "${said}"`,
  });
})();
