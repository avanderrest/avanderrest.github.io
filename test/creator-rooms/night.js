/* At night villagers and merchants leave through an Arch on an outside wall and are gone
   for a while; royals, guards and the chef bed down inside. Morning brings everyone back. */
const R = window.__rooms;
const problems = [];
R.sim.load([]);
R.setMode('build');

R.pick('corridor'); R.tapCell(5, 10, true);
R.pick('hall'); R.tapCell(3, 9, true);
R.pick('arch'); R.tapEdge('v', 5, 10, 0, true);     // hall into the corridor
R.tapEdge('h', 5, 10, 1, true);                    // corridor out through the north wall
const doors = R.sim.layout().edges.filter((e) => e.kind === 'door' && e.out !== 0);
if (doors.length !== 1) problems.push(`found ${doors.length} outside doors, wanted 1`);

R.setTool('npc');
const homes = [['villager', 3, 9], ['merchant', 4, 9], ['guard', 3, 10], ['royal', 4, 10], ['chef', 5, 10]];
for (const [t, x, z] of homes) {
  R.ui.npc = t; R.tapCell(x, z, true);
}
if (R.sim.npcs.length !== homes.length) problems.push(`placed ${R.sim.npcs.length} people`);
R.draw();                                            // bring the new figures into the scene

const advance = (n) => { for (let i = 0; i < n; i++) R.animateNpcs(0.05); };
const byType = () => Object.fromEntries(R.npcStates().map((s) => [s.t, s]));
const visible = (t) => {
  const obj = R.castle.group.getObjectByName('npc-' + t);
  return !!obj && obj.visible;
};

R.setTime('night');
if (!R.isNight() || R.ui.time !== 'night') problems.push('the time button did not set night');
if (document.getElementById('time-state').textContent !== 'Night') problems.push('the clock still says Day');
if (document.getElementById('btn-time').getAttribute('aria-pressed') !== 'true') problems.push('the clock button is not pressed');
if (R.three.scene.background.getHexString() === 'cfe3ef') problems.push('the sky stayed bright at night');
advance(220);
const nightStates = byType();
let s = nightStates;
for (const t of ['villager', 'merchant']) {
  if (s[t].mode !== 'away') problems.push(`the ${t} did not leave: ${s[t].mode} at ${s[t].x},${s[t].z}`);
  if (visible(t)) problems.push(`the ${t} is still on the plate at night`);
}
for (const t of ['guard', 'royal', 'chef']) {
  if (s[t].mode !== 'sleep' || s[t].sleep < 0.8) problems.push(`the ${t} did not settle down: ${s[t].mode} ${s[t].sleep}`);
  if (!visible(t)) problems.push(`the ${t} vanished instead of sleeping`);
}

R.setTime('day');
if (R.isNight() || R.ui.time !== 'day') problems.push('the time button did not bring back day');
advance(240);
s = byType();
for (const t of ['villager', 'merchant']) {
  if (s[t].mode === 'away' || !visible(t)) problems.push(`the ${t} did not come back: ${s[t].mode}`);
}
for (const t of ['guard', 'royal', 'chef']) {
  if (s[t].mode === 'sleep' || s[t].sleep > 0.2) problems.push(`the ${t} is still asleep: ${s[t].mode} ${s[t].sleep}`);
}

return JSON.stringify({
  pass: !problems.length,
  detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
    `${doors.length} outside door; night away ${nightStates.villager.mode}/${nightStates.merchant.mode}, sleeping ${nightStates.guard.mode}/${nightStates.royal.mode}/${nightStates.chef.mode}; morning ${s.villager.mode}/${s.guard.mode}`,
});
