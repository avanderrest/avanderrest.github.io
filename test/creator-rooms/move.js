/* The Move button carries a whole building: click a room to pick its building up, click
   again to put it down, Turn (R) spins it in hand, and one Undo puts it all back. */
const R = window.__rooms;
const problems = [];
R.sim.load([]);
R.setMode('build');
R.setTool('place');

R.pick('home_bedroom'); R.tapCell(2, 2, true);
R.pick('home_kitchen'); R.tapCell(2, 3, true);
R.pick('arch'); R.tapEdge('h', 2, 3, 1, true);

// the button arms the carry
const button = document.getElementById('btn-move');
if (!button) problems.push('there is no Move button');
button.click();
if (R.ui.tool !== 'shift') problems.push(`the Move button left the ${R.ui.tool} tool on`);
if (button.getAttribute('aria-pressed') !== 'true') problems.push('the Move button does not look pressed');

// pick the house up, put it down two cells over
R.tapCell(2, 2, true);
if (!R.ui.shift) problems.push('clicking a room did not pick its building up');
R.tapCell(6, 6, true);
if (R.ui.shift) problems.push('the building stayed in hand after the drop');
const has = (t, x, z) => R.sim.pieces.some((p) => p.t === t && p.x === x && p.z === z);
if (!has('home_bedroom', 6, 6)) problems.push('the bedroom did not land at 6,6');
if (!has('home_kitchen', 6, 7)) problems.push('the kitchen did not come along');
if (!has('arch', 6, 7)) problems.push('the arch did not come along');
if (!R.sim.canUndo()) problems.push('the move cannot be undone');

// a whole move is one undo
R.sim.undo();
if (!has('home_bedroom', 2, 2) || !has('home_kitchen', 2, 3)) problems.push('undo did not put the building back');

// Turn spins the building in hand
R.tapCell(2, 2, true);
document.getElementById('btn-rotate').click();
if (!R.ui.shift || R.ui.shift.turns !== 1) problems.push('Turn did not spin the held building');
R.tapCell(2, 2, true);
if (!has('home_bedroom', 2, 2) || !R.sim.pieces.some((p) => p.t === 'home_bedroom' && p.r === 1))
  problems.push('the turned bedroom is not at 2,2 facing the other way');
if (!has('home_kitchen', 1, 2)) problems.push('the kitchen did not turn with the bedroom');

// Escape puts the building down and leaves the tool
R.tapCell(2, 2, true);
dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
if (R.ui.shift) problems.push('Escape left the building in hand');
if (R.ui.tool !== 'place') problems.push(`Escape left the ${R.ui.tool} tool on`);

// Move finds the building from a storey that is not the building's own
R.pick('stairs'); R.tapCell(9, 9, true);
R.climb(1);
R.setTool('shift');
R.tapCell(2, 2, true);                       // the house is on the ground storey
if (!R.ui.shift) problems.push('Move did not find the building from the storey above');
R.setTool('place');
R.climb(-1);

return JSON.stringify({
  pass: !problems.length,
  detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
    `${R.sim.pieces.length} pieces; carried, turned, undone and cancelled by hand`,
});
