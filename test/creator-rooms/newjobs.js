/* The two newest rooms are places to work, not just new wallpaper: a royal reads at the
   library desk and a guard inspects the armoury racks. Each walks to that room's own spot
   and gets on with the matching role gesture. */
const R = window.__rooms;
const problems = [];
R.sim.load([]);
R.setTime('day');       // an earlier case may have left the shared clock at night
R.setMode('build');
R.pick('library'); R.tapCell(1, 1, true);
R.pick('armoury'); R.tapCell(7, 1, true);
R.draw();

R.setTool('npc');
R.ui.npc = 'royal'; R.tapCell(1, 1, true);
R.ui.npc = 'guard'; R.tapCell(7, 1, true);
R.draw();
if (R.sim.npcs.length !== 2) problems.push(`placed ${R.sim.npcs.length} people, wanted 2`);

const jobs = [
  ['royal', 'library', 'sit'],
  ['guard', 'armoury', 'work'],
];
for (let i = 0; i < jobs.length; i++) {
  if (!R.npcJob(i)) problems.push(`the ${jobs[i][0]} could not find work in the ${jobs[i][1]}`);
}
let states = R.npcStates();
for (let i = 0; i < jobs.length; i++) {
  const [kind, room] = jobs[i], goal = states[i].workGoal;
  if (states[i].intent !== 'job') problems.push(`the ${kind} did not set off to work: ${states[i].intent}`);
  if (!goal || goal.kind !== kind || !goal.key.includes(room))
    problems.push(`the ${kind} is heading for ${goal ? goal.key : 'nothing'}, not the ${room}`);
}

const confirmed = jobs.map(() => false), last = [], seen = [];
const gestureOk = (kind, u) => !u || !u.arms ? false
  : kind === 'royal' ? u.arms[1].rotation.z < -1 : u.arms[0].rotation.x > 0.9;   // task arms reach forward
for (let f = 0; f < 200 && confirmed.some((v) => !v); f++) {
  R.animateNpcs(0.05);
  states = R.npcStates();
  states.forEach((p, i) => {
    const [kind, room, mode] = jobs[i];
    last[i] = `${p.mode}/${p.jobKind || '-'}`;
    if (confirmed[i] || p.job !== kind || p.jobKind !== kind || p.mode !== mode) return;
    const work = p.work;
    if (!work || !work.key.includes(room) || Math.hypot(p.x - work.x, p.z - work.z) > 0.25) return;
    const obj = R.castle.group.children.find((o) => o.name === 'npc-' + kind);
    if (!gestureOk(kind, obj && obj.userData)) problems.push(`the ${kind} has no ${kind} gesture`);
    confirmed[i] = true;
    seen[i] = `${kind}:${room}`;
  });
}
for (let i = 0; i < jobs.length; i++)
  if (!confirmed[i]) problems.push(`the ${jobs[i][0]} never settled in the ${jobs[i][1]}: ${last[i] || '?'}`);

return JSON.stringify({
  pass: !problems.length,
  detail: (problems.length ? problems.join(' | ') + ' -- ' : '') + seen.join(', '),
});
