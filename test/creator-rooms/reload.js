/* The castle the Save button wrote is the one a fresh page load brings back. A second copy
   of the game in an iframe is a real reload: same storage, new scripts, new sim. */
const R = window.__rooms;
const problems = [];
const KEY = 'creator-rooms-save-v1';
localStorage.removeItem(KEY);
R.sim.load([]);
R.setMode('build');
R.pick('corridor'); R.tapCell(5, 10, true);
R.pick('hall'); R.tapCell(3, 9, true);
R.setTool('npc'); R.ui.npc = 'chef'; R.tapCell(3, 9, true);
document.getElementById('btn-save').click();

return (async () => {
const before = localStorage.getItem(KEY);
if (!before) problems.push('Save left nothing in localStorage');

const frame = document.createElement('iframe');
frame.style.cssText = 'position:fixed;left:-9999px;width:800px;height:600px';
frame.src = location.pathname + location.search;
document.body.appendChild(frame);
try {
  await new Promise((resolve, reject) => {
    frame.addEventListener('load', resolve, { once: true });
    setTimeout(() => reject(new Error('reload timed out')), 10000);
  });
  await new Promise((resolve) => setTimeout(resolve, 150));
  const inner = frame.contentWindow && frame.contentWindow.__rooms;
  if (!inner) problems.push('the reloaded page did not expose its castle');
  else {
    const rooms = inner.sim.pieces.map((p) => `${p.t}@${p.x},${p.z}`).join(' ');
    if (inner.sim.pieces.length !== 2) problems.push(`refresh brought back ${inner.sim.pieces.length} rooms: ${rooms}`);
    if (!inner.sim.pieces.some((p) => p.t === 'corridor' && p.x === 5 && p.z === 10))
      problems.push('the corridor did not come back');
    if (!inner.sim.pieces.some((p) => p.t === 'hall' && p.x === 3 && p.z === 9))
      problems.push('the hall did not come back');
    if (inner.sim.npcs.length !== 1 || inner.sim.npcs[0].t !== 'chef')
      problems.push(`refresh brought back ${JSON.stringify(inner.sim.npcs)}`);
  }
  const after = localStorage.getItem(KEY);
  if (!after) problems.push('the fresh page deleted the save while reading it');
  else if (after !== before) problems.push('the fresh page changed the saved castle');
} catch (e) {
  problems.push('reload did not finish: ' + e.message);
} finally {
  frame.remove();
}

return JSON.stringify({
  pass: !problems.length,
  detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
    `reloaded ${before ? JSON.parse(before).pieces.length : 0} rooms and ${before ? JSON.parse(before).npcs.length : 0} people`,
});
})();
