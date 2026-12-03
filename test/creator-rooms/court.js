/* With a royal holding court on the throne, other townsfolk can take a bow: walk to a
   spot before the throne, face it and lean forward through the bow task. */
const R = window.__rooms;
const problems = [];
R.sim.load([]);
R.setMode('build');
R.setTime('day');
R.pick('throne_room'); R.tapCell(5, 5, true);
R.draw();
R.setTool('npc');
R.ui.npc = 'royal'; R.tapCell(5, 5, true);
R.ui.npc = 'maid'; R.tapCell(5, 6, true);
R.draw();

let states = R.npcStates();
const ri = states.findIndex((s) => s.t === 'royal');
let vi = states.findIndex((s) => s.t === 'maid');
if (!R.npcJob(ri)) problems.push('the royal could not hold court');

let sawRoyalSit = false;
for (let i = 0; i < 200; i++) {
  R.animateNpcs(0.05);
  const royal = R.npcStates().find((s) => s.t === 'royal');
  if (royal && royal.mode === 'sit' && royal.job === 'royal') { sawRoyalSit = true; break; }
}
if (!sawRoyalSit) problems.push('the royal never sat on the throne');

states = R.npcStates();
vi = states.findIndex((s) => s.t === 'maid');
const origRandom = Math.random;
let calls = 0;
Math.random = () => { calls++; return calls === 1 ? 1 : calls === 2 ? 0 : 0.999999; };
let bowJob = false;
try { bowJob = R.npcJob(vi); } finally { Math.random = origRandom; }
if (!bowJob) problems.push('the maid could not find a bow task');

let sawBow = false, sawBowPose = false, sawFacing = false;
for (let i = 0; i < 200; i++) {
  R.animateNpcs(0.05);
  const v = R.npcStates().find((s) => s.t === 'maid');
  if (!v || v.job !== 'bow' || v.mode !== 'work') continue;
  sawBow = true;
  if (v.work && Math.hypot(-Math.sin(v.yaw) - v.work.face[0], -Math.cos(v.yaw) - v.work.face[1]) < 0.35)
    sawFacing = true;
  const obj = (R.floors[v.floor || 0] || { children: [] }).children.find((o) =>
    o.userData && o.userData.npc && o.userData.npc.t === 'maid');
  if (obj && obj.userData.body.rotation.x < -0.3) sawBowPose = true;
}
if (!sawBow) problems.push('the maid never started bowing');
if (!sawFacing) problems.push('the bowing maid did not face the throne');
if (!sawBowPose) problems.push('the bowing maid did not lean forward');

return JSON.stringify({
  pass: !problems.length,
  detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
    `royal on throne ${sawRoyalSit}; bow job ${sawBow}; facing throne ${sawFacing}; bow pose ${sawBowPose}`,
});
