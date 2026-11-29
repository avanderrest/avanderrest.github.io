/* Save writes the castle on demand and its button says "Saved" for five seconds; Restart
   asks twice before clearing it and the save. */
const R = window.__rooms;
const problems = [];
const KEY = 'creator-rooms-save-v1';

return (async () => {
localStorage.removeItem(KEY);
R.sim.load([]);
R.setMode('build');

R.pick('corridor'); R.tapCell(5, 10, true);
R.pick('hall'); R.tapCell(3, 9, true);
R.setTool('npc'); R.ui.npc = 'villager'; R.tapCell(5, 10, true);

const save = document.getElementById('btn-save');
save.click();
let saved = null;
try { saved = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* report below */ }
if (!saved || !saved.pieces || saved.pieces.length !== 2)
  problems.push(`Save did not keep the rooms: ${JSON.stringify(saved && saved.pieces)}`);
if (!saved || !saved.npcs || saved.npcs.length !== 1)
  problems.push(`Save did not keep the person: ${JSON.stringify(saved && saved.npcs)}`);
if (document.getElementById('lr-toast').textContent !== 'Castle saved') problems.push('Save gave no feedback');
if (save.textContent !== 'Saved') problems.push(`the Save button still says ${save.textContent}`);

const restart = document.getElementById('btn-restart');
restart.click();
if (R.sim.pieces.length !== 2) problems.push('one click cleared the castle without asking');
if (restart.textContent !== 'Sure?') problems.push('Restart did not ask for a second click');
restart.click();
if (R.sim.pieces.length || R.sim.npcs.length) problems.push('Restart left rooms or people behind');
if (restart.textContent !== 'Restart') problems.push('Restart did not reset its label');
if (localStorage.getItem(KEY) !== null) problems.push('Restart left the old save behind');
if (!R.castle || R.castle.group.children.some((o) => o.userData && o.userData.npc))
  problems.push('Restart left the old meshes on the plate');

await new Promise((resolve) => setTimeout(resolve, 5100));
if (save.textContent !== 'Save') problems.push(`the Save button stayed ${save.textContent} after five seconds`);

return JSON.stringify({
  pass: !problems.length,
  detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
    `saved ${saved && saved.pieces ? saved.pieces.length : 0} rooms, ${saved && saved.npcs ? saved.npcs.length : 0} people; restart left ${R.sim.pieces.length} rooms`,
});
})();
