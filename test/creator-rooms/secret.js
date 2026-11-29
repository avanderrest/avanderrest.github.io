/* A Hidden door is a wall picked in build mode, with a switch on the wall beside it.
   It stays shut in build mode and until somebody standing by the switch presses E; walking
   past it is not enough. Then the lever falls, the counter changes, and the slab sinks. */
const R = window.__rooms;
const problems = [];
R.sim.load([]);
R.setMode('build');
R.pick('corridor'); R.tapCell(5, 10, true);
R.pick('corridor'); R.tapCell(4, 10, true);
R.pick('hidden_door'); R.tapEdge('v', 5, 10, 2, true);
R.draw();

const count = document.getElementById('lr-secrets');
if (!count || count.hidden || count.textContent !== '0 of 1 secrets') problems.push(`counter: ${count && count.textContent}`);
if (R.secrets().length !== 1) problems.push(`debug handle saw ${R.secrets().length} secrets`);
if (R.sim.between(4, 10, 5, 10) !== 'secret') problems.push('the wall is not a hidden door');

const panel = R.castle.group.getObjectByName('secret-panel');
const lever = R.castle.group.getObjectByName('secret-lever');
if (!panel) problems.push('the hidden door has no slab');
if (!lever) problems.push('the switch has no lever');
const cocked = lever ? lever.rotation.z : 0;

// standing by the switch does not find it: E (or a click) is needed
R.sim.player.x = 22; R.sim.player.z = 41.2;
R.step(0.1); R.draw();
if (R.secrets()[0].found) problems.push('the switch fired just by standing near it');
if (count.textContent !== '0 of 1 secrets') problems.push(`counter before discovery: ${count.textContent}`);

R.setMode('walk');
dispatchEvent(new KeyboardEvent('keydown', { key: 'e' }));
R.step(0.1);
if (!R.secrets()[0].found) problems.push('E did not pull the switch');
if (count.textContent !== '1 of 1 secrets') problems.push(`counter after discovery: ${count.textContent}`);
if (R.sim.between(4, 10, 5, 10) !== 'secret') problems.push('the slab vanished before it sank');

R.step(1.5); R.draw();
if (R.sim.between(4, 10, 5, 10) !== 'door') problems.push('the wall did not finish sinking');
const fallen = R.castle.group.getObjectByName('secret-lever');
if (!fallen) problems.push('the lever vanished when the door finished');
else if (!(fallen.rotation.z - cocked > 0.5)) problems.push(`the lever did not fall: ${cocked.toFixed(2)} -> ${fallen.rotation.z.toFixed(2)}`);
const sunk = R.castle.group.getObjectByName('secret-panel');
if (sunk && sunk.visible) problems.push('the slab stayed up after opening');

R.sim.load([]);
R.draw();
if (!count.hidden) problems.push('the counter stayed up with no secrets');

return JSON.stringify({
  pass: !problems.length,
  detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
    `counter "${count.textContent}", lever ${cocked.toFixed(2)} -> ${fallen ? fallen.rotation.z.toFixed(2) : '-'}, door ${R.sim.between(4, 10, 5, 10)}`,
});
