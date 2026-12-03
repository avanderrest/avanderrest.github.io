/* What you pick up shows in the pack.

   She walked onto a damp hollow and did not see the mushrooms in the pack. This walks onto one
   (through the same walking code as the keys) and checks the rail's Pack and the strip of icons
   under the minimap both list them, then hands them to a hermit and checks they go. */
return (async () => {
  const W = window.__wayside, sim = W.sim, problems = [];
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  try { localStorage.setItem('wayside-seen-help', '1'); } catch (e) { /* fine */ }
  W.setMode('solo');
  await wait(50);
  while (sim.dlg) sim.chooseOption(sim.dlg.options.length - 1);
  const S = W.S;
  for (let r = 0; r < 5; r++) for (let c = 1; c < 5; c++) S.grid[r][c] = null;
  S.grid[2][1] = { id: 'hollow', up: true, used: false, mine: true, ch: 0 };
  S.grid[2][2] = { id: 'hermit', up: true, used: false, mine: true, ch: 0 };
  W.snapHero(); W.render();
  W.face('right');
  W.walk(1, 0, 0.7);
  await wait(50);
  const inv = document.querySelector('#inv').textContent;
  const strip = document.querySelectorAll('#pack canvas').length;
  if (!S.inv.mushrooms) problems.push('walking onto the hollow did not pick the mushrooms');
  if (!/Mushrooms/.test(inv)) problems.push(`the Pack says "${inv.slice(0, 60)}"`);
  if (strip !== 1 || document.querySelector('#pack').hidden) problems.push(`the strip under the map shows ${strip} things`);
  W.walk(1, 0, 0.8);
  while (sim.dlg) { const i = sim.dlg.options.findIndex((o) => /mushrooms/.test(o.label)); sim.chooseOption(i >= 0 ? i : sim.dlg.options.length - 1); }
  await wait(50);
  if (/Mushrooms/.test(document.querySelector('#inv').textContent)) problems.push('the mushrooms stayed in the pack after the hermit took them');
  if (!/Iron key/.test(document.querySelector('#inv').textContent)) problems.push('the key the hermit gave is not in the pack');
  return JSON.stringify({ pass: !problems.length, detail: (problems.length ? problems.join(' | ') + ' — ' : '') + `pack after the hermit: ${document.querySelector('#inv').textContent.trim().slice(0, 80)}` });
})();
