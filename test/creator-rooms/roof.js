/* A room with nothing above it wears a roof: off on the storey you are building, on for the
   storeys below, and gone from the top when you look in. */
const R = window.__rooms;
const problems = [];
R.sim.load([]);
R.setMode('build');
R.setTool('place');
R.ui.floor = 0;
R.pick('hall'); R.tapCell(2, 2, true);
R.pick('corridor'); R.tapCell(6, 2, true);
R.draw();

const roofOf = (f) => R.castle.parts[f] && R.castle.parts[f].roof;
if (!roofOf(0)) problems.push('the ground rooms have no roof');
else if (roofOf(0).visible) problems.push('the roof hides the storey being built');

R.pick('stairs'); R.tapCell(9, 9, true);
R.draw();
R.climb(1);
R.draw();
if (roofOf(0) && !roofOf(0).visible) problems.push('the ground roofs did not show from the storey above');

// walk mode, third person: the figure's own storey hides its roof so the camera can see in
R.setMode('walk');
R.draw();
if (roofOf(0) && roofOf(0).visible) problems.push('the walked storey kept its roof in third person');
R.toggleView(); R.draw();
if (roofOf(0) && !roofOf(0).visible) problems.push('first person lost the roof overhead');
R.toggleView();
R.setMode('build');
R.climb(-1);                       // leave the build storey where the next case expects it
R.draw();

return JSON.stringify({
  pass: !problems.length,
  detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
    'roofs off where you build, on below, kept overhead in first person',
});
