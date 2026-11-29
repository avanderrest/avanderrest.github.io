/* Every role has its own task: the chef cooks, the merchant sets out goods, the guard
   keeps watch, the royal holds court, and the villager tidies up. Each walks to its work
   spot before starting, then gets on with a gesture that is different from plain standing. */
const R = window.__rooms;
const problems = [];
R.sim.load([]);
R.setMode('build');
for (const [t, x, z] of [
  ['dormitory', 1, 1], ['barracks', 7, 1], ['throne_room', 1, 5],
  ['kitchen', 7, 5], ['hall', 3, 9],
]) { R.pick(t); R.tapCell(x, z, true); }
R.draw();

const jobs = [
  ['villager', 1, 1, 'villager'],
  ['guard', 7, 1, 'guard'],
  ['royal', 1, 5, 'royal'],
  ['chef', 7, 5, 'chef'],
  ['merchant', 3, 9, 'merchant'],
];
R.setTool('npc');
for (const [t, x, z] of jobs) { R.ui.npc = t; R.tapCell(x, z, true); }
R.draw();
if (R.sim.npcs.length !== jobs.length) problems.push(`placed ${R.sim.npcs.length} people, wanted ${jobs.length}`);

// Send each person to their own work spot rather than waiting for the random choice.
for (let i = 0; i < jobs.length; i++) {
  if (!R.npcJob(i)) problems.push(`the ${jobs[i][0]} could not find their work spot`);
}
let states = R.npcStates();
for (let i = 0; i < jobs.length; i++) {
  const kind = jobs[i][3], p = states[i];
  if (p.intent !== 'job') problems.push(`the ${kind} did not set off to work: ${p.intent}`);
  if (!p.workGoal || p.workGoal.kind !== kind)
    problems.push(`the ${kind} is heading for ${p.workGoal ? p.workGoal.kind : 'nothing'}`);
}

// The hall stall is further away than a chair, so wait until each person actually arrives.
const confirmed = jobs.map(() => false), seen = [], last = [];
const gestureOk = (kind, u) => {
  if (!u || !u.arms) return false;
  if (kind === 'chef') return u.arms[0].rotation.x < -0.5;
  if (kind === 'guard') return u.arms[0].rotation.x < -0.9;
  if (kind === 'royal') return u.arms[1].rotation.z < -1;
  if (kind === 'villager') return u.body.rotation.x > 0.1;
  return u.arms[0].rotation.x < -0.4;       // merchant
};
for (let i = 0; i < 200 && confirmed.some((v) => !v); i++) {
  R.animateNpcs(0.05);
  states = R.npcStates();
  states.forEach((p, j) => {
    last[j] = `${p.mode}/${p.jobKind || '-'}`;
    const kind = jobs[j][3];
    if (confirmed[j] || p.job !== kind || p.jobKind !== kind) return;
    const working = kind === 'royal' ? p.mode === 'sit' : p.mode === 'work';
    if (!working || !p.work || Math.hypot(p.x - p.work.x, p.z - p.work.z) > 0.25) return;
    const face = p.work.face;
    if (face && Math.hypot(-Math.sin(p.yaw) - face[0], -Math.cos(p.yaw) - face[1]) > 0.35) return;
    const obj = R.castle.group.children.find((o) => o.name === 'npc-' + jobs[j][0]);
    if (!gestureOk(kind, obj && obj.userData)) problems.push(`the ${kind} has no ${kind} gesture`);
    confirmed[j] = true;
    seen[j] = `${kind}:${p.mode}`;
  });
}
for (let j = 0; j < jobs.length; j++) {
  if (!confirmed[j]) problems.push(`the ${jobs[j][3]} never settled into work: ${last[j] || '?'}`);
}

return JSON.stringify({
  pass: !problems.length,
  detail: (problems.length ? problems.join(' | ') + ' -- ' : '') + seen.join(', '),
});
