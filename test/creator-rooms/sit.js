/* Sitting down: anyone can rest on a free bench, chair or stool with E, and E or a step
   stands them up again. The throne is different: only a noble (a royal, whether king,
   queen, duke or baron) is offered a seat on it, and sitting there is how they hold court. */
const R = window.__rooms;
const problems = [];
const KEY = 'creator-rooms-save-v1';
const prompt = () => document.getElementById('lr-prompt');

const place = (t, x, z) => { R.pick(t); R.tapCell(x, z, true); };
const person = (t, x, z) => { R.setTool('npc'); R.ui.npc = t; R.tapCell(x, z, true); };
const play = (kind) => {
  const i = R.sim.npcs.findIndex((n) => n.t === kind);
  if (i < 0) { problems.push(`there is no ${kind} to play as`); return false; }
  if (!R.playAs(i)) { problems.push(`could not play as the ${kind}`); return false; }
  return true;
};
const stand = (x, z) => { R.sim.player.x = x; R.sim.player.z = z; R.step(0.05); };
const seated = () => R.sitState();
const done = () => JSON.stringify({
  pass: !problems.length,
  detail: (problems.length ? problems.join(' | ') + ' -- ' : '') + 'bench, stool and a noble-only throne',
});

return (async () => {
  localStorage.removeItem(KEY);
  R.sim.load([]);
  R.setMode('build');
  R.setTime('day');
  place('hall', 5, 1);
  place('throne_room', 1, 5);
  place('kitchen', 1, 1);
  person('royal', 1, 5);
  person('maid', 5, 1);
  person('chef', 1, 1);
  R.draw();
  if (R.sim.npcs.length !== 3) problems.push(`placed ${R.sim.npcs.length} people, wanted 3`);

  // A commoner gets a plain sit on a hall bench, and gets up with E again.
  if (!play('maid')) return done();
  stand(24, 8);                          // beside the hall table, within reach of a bench
  const bench = R.seatSpot();
  if (!bench || !bench.bench) problems.push(`no free bench by the hall table: ${JSON.stringify(bench)}`);
  if (!R.intent() || R.intent().type !== 'sit')
    problems.push(`the bench offer was ${JSON.stringify(R.intent())}, not a sit`);
  R.pressAction();
  if (!seated() || !seated().bench) problems.push('the maid did not sit on the bench');
  R.step(0.8);
  if (seated() && seated().sit < 0.9) problems.push(`the maid never settled: sit ${seated().sit}`);
  if (prompt().textContent !== 'E · Stand up')
    problems.push(`sitting should offer a way up, not ${prompt().textContent}`);
  R.pressAction();
  if (seated()) problems.push('E did not stand the maid up');

  // A step stands them up too, rather than walking them off still seated.
  R.pressAction();
  if (!seated()) problems.push('the maid could not sit down a second time');
  R.ui.keys.add('w');
  R.step(0.1);
  R.ui.keys.delete('w');
  if (seated()) problems.push('walking away left the maid seated');

  // A chef has a stool of their own in the kitchen.
  R.setMode('build');
  if (!play('chef')) return done();
  stand(10, 7.2);
  const stool = R.seatSpot();
  if (!stool || stool.kind !== 'stool') problems.push(`no kitchen stool to sit on: ${JSON.stringify(stool)}`);
  R.pressAction();
  if (!seated() || seated().kind !== 'stool') problems.push('the chef did not sit on the stool');

  // Only a noble is offered the throne. A commoner standing right by it gets no sit.
  R.setMode('build');
  if (!play('maid')) return done();
  stand(6, 22);                          // the throne itself, against the throne room's north wall
  if (R.seatSpot('throne')) problems.push('a maid was offered the throne');
  if (R.seatSpot()) problems.push(`a maid found a seat in the throne room: ${JSON.stringify(R.seatSpot())}`);
  if (R.intent() && R.intent().type === 'sit')
    problems.push(`a maid was offered a sit on the throne: ${JSON.stringify(R.intent())}`);
  if (/throne/i.test(prompt().textContent))
    problems.push(`the throne was named in a commoner's prompt: ${prompt().textContent}`);
  R.pressAction();
  if (seated()) problems.push('a maid sat on the throne');

  // The royal gets the prompt, and sits on the throne to hold court.
  R.setMode('build');
  if (!play('royal')) return done();
  stand(6, 22);
  const throne = R.seatSpot('throne');
  if (!throne || throne.kind !== 'throne') problems.push(`the royal found no throne: ${JSON.stringify(throne)}`);
  if (!R.intent() || R.intent().type !== 'sit' || R.intent().label !== 'Sit on the throne')
    problems.push(`the royal's throne offer was ${JSON.stringify(R.intent())}`);
  if (prompt().textContent !== 'E · Sit on the throne')
    problems.push(`the royal's prompt says ${prompt().textContent}`);
  R.pressAction();
  if (!seated() || seated().kind !== 'throne') problems.push('the royal did not sit on the throne');
  R.step(0.8);
  if (seated() && seated().sit < 0.9) problems.push(`the royal never settled on the throne: sit ${seated().sit}`);
  if (R.taskState()) problems.push('holding court from the throne became a standing job');
  R.pressAction();
  if (seated()) problems.push('the royal could not get up from the throne');

  R.setMode('build');
  await new Promise((resolve) => setTimeout(resolve, 50));
  return done();
})();
