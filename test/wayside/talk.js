/* Meeting someone does not stop you; being attacked does.

   Her call (2026-12-03): the dialogues are optional unless something is attacking you. A
   traveller, a signpost, a pedlar or a toll keeper speaks in a panel at the top of the screen and
   you can walk straight on, which closes it; a fight still takes the whole screen. This walks onto
   a traveller, checks the panel is up, the full-screen overlay is not, and you can still walk;
   walks on and checks it closed; then walks into a wolf and checks the fight is full-screen. */
return (async () => {
  const W = window.__wayside, sim = W.sim, problems = [];
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  try { localStorage.setItem('wayside-seen-help', '1'); } catch (e) { /* fine */ }
  W.setMode('solo');
  await wait(50);
  while (sim.dlg) sim.chooseOption(sim.dlg.options.length - 1);
  const S = W.S;
  const talk = document.querySelector('#talk'), overlay = document.querySelector('#overlay');
  for (let r = 0; r < 5; r++) for (let c = 1; c < 6; c++) S.grid[r][c] = null;
  S.grid[2][1] = { id: 'traveller', up: true, used: false, mine: true, ch: 0 };
  S.grid[2][2] = { id: 'meadow', up: true, used: false, mine: true, ch: 0 };
  S.grid[2][3] = { id: 'wolf', up: true, used: false, mine: true, ch: 0 };
  W.snapHero(); W.render();

  W.face('right');
  W.walk(1, 0, 0.6);
  await wait(30);
  if (!sim.dlg) problems.push('the traveller said nothing');
  if (talk.hidden) problems.push('no panel came up for the traveller');
  if (!overlay.hidden) problems.push('the traveller took the whole screen');
  const before = W.eye.x;
  W.walk(1, 0, 0.45);
  await wait(30);
  if (!(W.eye.x > before + 0.3)) problems.push(`could not walk on with the panel up (x ${before.toFixed(2)} to ${W.eye.x.toFixed(2)})`);
  if (sim.dlg || !talk.hidden) problems.push('walking on did not close the panel');

  W.walk(1, 0, 1.2);
  await wait(30);
  if (!sim.battle) problems.push(`walking into the wolf started no fight (on ${W.S.hero.c})`);
  else if (overlay.hidden) problems.push('the wolf fight did not take the whole screen');
  const fx = W.eye.x;
  W.walk(-1, 0, 0.5);
  if (sim.battle && W.eye.x !== fx) problems.push('could walk away in the middle of a fight');
  while (sim.battle) { if (sim.battle.pending) sim.battleResolve(); else sim.battleMove(sim.battleMoves().length - 1); }

  return JSON.stringify({ pass: !problems.length, detail: (problems.length ? problems.join(' | ') + ' — ' : '') + 'traveller in a panel, walked on, wolf full-screen' });
})();
