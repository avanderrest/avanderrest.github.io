/* The new Window and Torch tools are real strip buttons: clicking one arms a wall tool, a
   tap puts it on the picked wall, and the sconce is rendered on that very wall. */
const R = window.__rooms;
const problems = [];
R.sim.load([]);
R.setMode('build');
R.setTime('day');

for (const t of ['window', 'torch']) {
  const button = document.querySelector(`.lr-piece[data-piece="${t}"]`);
  if (!button) problems.push(`${t} has no button on the strip`);
  else if (!button.textContent.trim()) problems.push(`${t}'s button has no label`);
}

R.pick('corridor'); R.tapCell(5, 10, true);
R.pick('corner'); R.rotate(); R.rotate(); R.tapCell(5, 9, false);
R.pick('window'); R.tapEdge('v', 5, 10, 0, true);
const glass = R.sim.layout().edges.find((e) => e.axis === 'v' && e.gx === 5 && e.gz === 10);
if (!glass || glass.kind !== 'window' || R.sim.edgeAt('v', 5, 10) < 0)
  problems.push('the Window button did not put glass in the wall');

R.pick('torch'); R.tapEdge('h', 5, 10, 1, true);
const sconce = R.sim.layout().edges.find((e) => e.axis === 'h' && e.gx === 5 && e.gz === 10);
if (!sconce || sconce.kind !== 'wall' || !(sconce.torch >= 0) || R.sim.edgeAt('h', 5, 10) < 0)
  problems.push('the Torch button did not hang on a plain wall');
R.draw();
const id = R.castle.edgeId({ axis: 'h', gx: 5, gz: 10 }, 0);
if (!R.castle.torches.has(id)) problems.push('the placed torch was not drawn on its wall');

return JSON.stringify({
  pass: !problems.length,
  detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
    `window wall ${glass && glass.kind}, torch wall ${sconce && sconce.torch}, ${R.castle.torches.size} sconces drawn`,
});
