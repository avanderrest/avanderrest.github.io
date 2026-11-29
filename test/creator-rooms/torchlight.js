/* Wall torches become a small pool of warm lights at night, but only while walking and
   only on walls the cutaway has left standing. Daylight and the tabletop build view stay
   dark; switching time or mode puts the lights away without a rebuild. */
const R = window.__rooms;
const problems = [];
R.sim.load([]);
R.setMode('build');

R.pick('corridor'); R.tapCell(5, 10, true);
R.pick('corner'); R.rotate(); R.rotate(); R.tapCell(5, 9, false); R.tapCell(5, 9, false);
R.pick('arch'); R.ui.r = 1; R.tapEdge('h', 5, 10, 1, true);
R.pick('hall'); R.tapCell(3, 9, true);
R.pick('corridor'); R.tapCell(3, 8, true);
R.pick('arch'); R.ui.r = 0; R.tapEdge('v', 5, 9, 0, true);
R.pick('arch'); R.ui.r = 1; R.tapEdge('h', 3, 9, 1, true);
R.draw();

const torches = [...R.castle.torches.values()];
if (torches.length < 2) problems.push(`only ${torches.length} wall torches to light`);
const lit = () => R.torchlight().filter((l) => l.visible && l.intensity > 0);

const settle = () => { R.light.advance(R.light.seconds); R.draw(); };
R.setTime('day'); settle();
if (lit().length) problems.push(`torches were lit in daylight: ${JSON.stringify(lit())}`);
R.setTime('night'); settle();
if (lit().length) problems.push('torches lit the tabletop build view');

R.setMode('walk'); R.sim.enter(); R.draw();   // an earlier case may have left the figure upstairs
const night = lit();
if (night.length < 1 || night.length > 4) problems.push(`night walk lit ${night.length} torches, wanted 1-4`);
for (const l of night) {
  const t = torches.find((s) => s.id === l.edge);
  if (!t) problems.push(`light ${l.i} is not attached to a torch wall`);
  else if (Math.hypot(l.x - t.x, l.z - t.z) > 1.2) problems.push(`light ${l.i} floated away from its torch`);
  if (l.cut) problems.push(`light ${l.i} shone through a cut-down wall`);
  if (l.y < 1.8 || l.y > 2.3) problems.push(`light ${l.i} sat at y=${l.y}`);
  if (l.intensity < 0.5 || l.intensity > 2.5) problems.push(`light ${l.i} had intensity ${l.intensity}`);
}

R.setTime('day'); settle();
if (lit().length) problems.push('torches stayed lit after sunrise');
R.setTime('night'); R.light.advance(R.light.seconds / 2); R.draw();
const half = lit();
if (!half.length || !(half[0].intensity > 0 && half[0].intensity < night[0].intensity))
  problems.push(`torchlight did not fade in: ${half[0] && half[0].intensity}`);
settle();
if (!lit().length) problems.push('torches did not come back at night');
for (let i = 0; i < 5; i++) { R.light.advance(1); R.draw(); }
if (!lit().length) problems.push('torches blinked out again after night had settled');
R.setMode('build'); R.draw();
if (lit().length) problems.push('torches stayed lit after leaving walk mode');

return JSON.stringify({
  pass: !problems.length,
  detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
    `${torches.length} torches, ${night.length} lit at night; ${R.three.torchLights.length} light slots`,
});
