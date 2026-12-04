/* Walk in picks a townsperson: the button waits for someone to exist, choosing freezes
   castle life while Up/Down still work, the person under the pointer lights up, and a click
   walks you in as that person instead of a plain peg. */
const R = window.__rooms;
const problems = [];
const KEY = 'creator-rooms-save-v1';
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const modeBtn = document.getElementById('btn-mode');
const strip = document.getElementById('lr-strip');

return (async () => {
  localStorage.removeItem(KEY);
  R.sim.load([]);
  R.setMode('build');
  R.setTime('day');
  R.draw();

  // No people yet: Walk in waits.
  if (!modeBtn.disabled) problems.push('Walk in was enabled on an empty castle');

  R.pick('corridor'); R.tapCell(5, 10, true);
  R.pick('hall'); R.tapCell(3, 9, true);
  R.setTool('npc'); R.ui.npc = 'maid'; R.tapCell(5, 10, true);
  R.draw();
  if (modeBtn.disabled) problems.push('Walk in stayed disabled after a person moved in');

  // Walk in opens the picker rather than walking in.
  modeBtn.click();
  if (R.ui.mode !== 'pick') problems.push(`Walk in opened ${R.ui.mode}, not the picker`);
  if (!strip.hidden) problems.push('the build strip stayed out while picking');

  // The picker pauses the clock and the people.
  const person = R.castle.groups[0].children.find((o) => o.userData && o.userData.npc);
  if (!person) problems.push('the person has no mesh on the plate');
  const state = R.npcStates()[0];
  const left = R.ui.timeLeft, px = state.x, pz = state.z;
  R.step(2);
  if (R.ui.timeLeft !== left) problems.push('the clock kept running while picking');
  const after = R.npcStates()[0];
  if (after.x !== px || after.z !== pz) problems.push('a person moved while picking');

  // Point at their chest: the person under the pointer glows.
  R.draw();
  const screen = document.getElementById('screen');
  const rect = screen.getBoundingClientRect();
  const v = person.position.clone(); person.getWorldPosition(v); v.y += 1.0; v.project(R.three.camera);
  const cx = rect.left + ((v.x + 1) / 2) * rect.width;
  const cy = rect.top + ((1 - v.y) / 2) * rect.height;
  const at = { clientX: cx, clientY: cy, pointerId: 7, pointerType: 'mouse', button: 0, bubbles: true };
  R.three.controls.enabled = false;      // a synthetic pointer has no capture to give OrbitControls
  screen.dispatchEvent(new PointerEvent('pointermove', at));
  if (!R.ui.pickHover) problems.push(`the person under the pointer did not highlight (at ${cx.toFixed(0)},${cy.toFixed(0)} of ${rect.width.toFixed(0)}x${rect.height.toFixed(0)}, ndc ${v.x.toFixed(2)},${v.y.toFixed(2)})`);
  if (R.ui.pickHover !== person.userData.npc) problems.push('the wrong person highlighted');

  // Click: you walk in as them, and their castle copy steps out of the way.
  screen.dispatchEvent(new PointerEvent('pointerdown', at));
  screen.dispatchEvent(new PointerEvent('pointerup', at));
  if (R.ui.mode !== 'walk') problems.push(`clicking a person went to ${R.ui.mode}, not walk mode`);
  if (person.visible) problems.push('the played person still stood in the castle as well');
  const dx = Math.abs(R.sim.player.x - state.x), dz = Math.abs(R.sim.player.z - state.z);
  if (dx > 0.5 || dz > 0.5) problems.push(`the figure started at ${R.sim.player.x},${R.sim.player.z} instead of the person's ${state.x},${state.z}`);

  // Build puts them back into castle life.
  modeBtn.click();
  if (R.ui.mode !== 'build') problems.push(`Build left the game in ${R.ui.mode}`);
  R.draw();
  if (!person.visible) problems.push('the person did not come back after leaving walk mode');
  if (R.sim.npcs.length !== 1) problems.push('leaving walk mode changed the people');

  await wait(50);
  return JSON.stringify({
    pass: !problems.length,
    detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
      `picker ${person.visible ? 'returned' : 'lost'} the person; figure at ` +
      `${R.sim.player.x.toFixed(1)},${R.sim.player.z.toFixed(1)}`,
  });
})();
