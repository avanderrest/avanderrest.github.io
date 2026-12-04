/* The town's jobs by hand. Playing as the farmer: harvest a ripe field, carry the sheaf to
   the bakery and fill its flour sacks. As the baker: bake a loaf at the oven and set it out
   on the counter. As a guard: buy that loaf and eat it, and the town's cheer goes up. E
   (pressAction) does each, offered by name in the pill when the figure stands at the spot. */
const R = window.__rooms;
const problems = [], log = [];
try {
  R.sim.load([]); R.setTime('day'); R.setMode('build');
  if (R.sim.cheer < 50) R.cheer(50 - R.sim.cheer);
  R.pick('bakery'); R.tapCell(2, 2, true);
  R.pick('path'); for (let x = 2; x <= 5; x++) R.tapCell(x, 3, true);
  R.pick('field'); R.tapCell(4, 4, true);
  R.pick('corridor'); R.tapCell(6, 3, true);
  R.pick('arch'); R.tapEdge('h', 2, 3, 1, true);
  R.setTool('npc');
  for (const [t, x, z] of [['baker', 2, 2], ['farmer', 3, 2], ['guard', 6, 3]]) { R.ui.npc = t; R.tapCell(x, z, true); }
  if (R.sim.npcs.length !== 3) problems.push(`placed ${R.sim.npcs.length} people, wanted 3`);
  R.draw();
  const bakery = R.sim.pieces.find((p) => p.t === 'bakery'), field = R.sim.pieces.find((p) => p.t === 'field');
  const spot = (piece, act) => R.trades.spotsOf(piece).find((s) => s.act === act);
  const who = (t) => R.npcStates().findIndex((s) => s.t === t);
  const standAt = (sp) => {
    const P = R.sim.player;
    P.x = sp.x - sp.face[0] * 0.3; P.z = sp.z - sp.face[1] * 0.3; P.level = sp.floor;
    P.yaw = Math.atan2(sp.face[0], -sp.face[1]); R.ui.yaw = P.yaw;
  };
  const doIt = (label) => {
    const got = R.intent();
    if (!got || got.label !== label) { problems.push(`wanted "${label}", the pill offered ${got ? `"${got.label}"` : 'nothing'}`); return false; }
    R.pressAction();
    if (!R.taskState()) { problems.push(`"${label}" did not start`); return false; }
    for (let i = 0; i < 200 && R.taskState(); i++) R.step(0.05);
    if (R.taskState()) { problems.push(`"${label}" never finished`); return false; }
    log.push(label);
    return true;
  };
  const play = (t) => { R.setMode('build'); R.draw(); if (!R.playAs(who(t))) problems.push(`could not play as the ${t}`); R.draw(); };

  // The farmer: harvest, then fill the sacks.
  R.trades.state(field).grow = 1;
  R.trades.state(bakery).flour = 0;
  play('farmer');
  standAt(spot(field, 'tend'));
  if (doIt('Harvest the wheat')) {
    if (R.trades.state(field).grow > 0.1) problems.push('the field was not cut');
    standAt(spot(bakery, 'drop-sheaf'));
    doIt('Fill the flour sacks');
    if (R.trades.state(bakery).flour < 2) problems.push(`flour is ${R.trades.state(bakery).flour} after the sheaf`);
  }
  // The baker: bake, then set out.
  play('baker');
  standAt(spot(bakery, 'bake'));
  if (doIt('Bake bread')) {
    standAt(spot(bakery, 'set-loaf'));
    doIt('Set out the loaf');
  }
  const loaves = R.trades.state(bakery).loaves;
  if (loaves < 1) problems.push('no loaf on the counter');
  // A guard buys it and eats it: a heart.
  const cheer = R.sim.cheer;
  R.trades.state(bakery).loaves = Math.max(1, R.trades.state(bakery).loaves);
  play('guard');
  standAt(spot(bakery, 'buy-loaf'));
  doIt('Buy a loaf and eat it');
  if (!(R.sim.cheer > cheer)) problems.push('eating a loaf earned no cheer');
  R.setMode('build');
} catch (e) { problems.push('threw: ' + (e.stack || e).toString().slice(0, 300)); }
return JSON.stringify({ pass: !problems.length, detail: (problems.length ? problems.join('; ') + ' -- ' : '') + log.join(' > ') });
