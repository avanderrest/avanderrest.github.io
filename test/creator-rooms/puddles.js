/* Maids mop the puddles: a puddle she can reach is urgent work, so an AI maid keeps the
   floor dry in build mode and while you play as someone else — puddles formed overnight
   (they keep forming while everyone sleeps) are cleared in the morning. */
const R = window.__rooms;
const problems = [];

const place = (t, x, z) => { R.pick(t); R.tapCell(x, z, true); };
const person = (t, x, z) => { R.setTool('npc'); R.ui.npc = t; R.tapCell(x, z, true); };
const archV = (gx, gz) => { R.pick('arch'); R.ui.r = 0; R.tapEdge('v', gx, gz, 0, true); };
const archH = (gx, gz) => { R.pick('arch'); R.ui.r = 1; R.tapEdge('h', gx, gz, 1, true); };

function setup() {
  R.restart(true);                        // a real reset, not the "Sure?" arm
  R.setMode('build');
  R.setTime('day');
  place('hall', 1, 1);          // 2x2: (1,1),(2,1),(1,2),(2,2)
  place('kitchen', 3, 1);       // (3,1),(4,1)
  place('library', 3, 2);       // (3,2),(4,2)
  place('dormitory', 1, 3);     // (1,3),(2,3)
  place('throne_room', 1, 4);   // 2x2: (1,4),(2,4),(1,5),(2,5)
  place('armoury', 3, 3);       // (3,3),(4,3)
  archV(3, 1); archV(3, 2); archH(3, 2);          // hall, kitchen, library joined
  archH(1, 3); archH(1, 4); archH(2, 4); archH(3, 3);   // dormitory, throne room, armoury joined
  person('maid', 1, 1);
  person('guard', 3, 1);
  person('chef', 4, 1);
  person('royal', 1, 5);
  person('librarian', 3, 2);
  person('merchant', 2, 3);
  person('blacksmith', 3, 3);
  R.draw();
  if (R.sim.npcs.length !== 7) problems.push(`placed ${R.sim.npcs.length} people, wanted 7`);
}

const maidIndex = () => R.sim.npcs.findIndex((n) => n.t === 'maid');
const isPuddleGoal = (st) => st && st.workGoal && String(st.workGoal.key).startsWith('puddle:');

// A night with nobody working fills the floor: puddles keep forming while everyone sleeps.
function fillOvernight(want) {
  R.setTime('night');
  R.step(2);                              // let the household settle to sleep
  for (let i = 0; i < 60 && R.puddles().length < want; i++) R.animateNpcs(25);
  if (R.puddles().length < want)
    problems.push(`only ${R.puddles().length} puddles formed overnight, wanted ${want}`);
  R.setTime('day');
}

// Run the morning and watch the maid work. Returns { goals, mopped, left } after `seconds`.
function runMorning(seconds) {
  let goals = 0, mopped = 0, before = R.puddles().length;
  const steps = Math.ceil(seconds / 0.1);
  for (let i = 0; i < steps; i++) {
    R.step(0.1);
    const now = R.puddles().length;
    if (now < before) mopped += before - now;
    before = now;
    const st = R.npcStates()[maidIndex()];
    if (st && isPuddleGoal(st)) goals++;
  }
  return { goals, mopped, left: R.puddles().length };
}

const done = () => JSON.stringify({
  pass: !problems.length,
  detail: (problems.length ? problems.join(' | ') + ' -- ' : '') + 'the AI maid keeps the floor dry',
});

return (async () => {
  // In build mode: a wet morning is mopped away.
  setup();
  fillOvernight(9);
  let m = runMorning(360);
  if (!m.goals) problems.push('the maid never set out to mop a puddle');
  if (m.mopped < 6) problems.push(`the maid mopped only ${m.mopped} puddles in build mode (${m.left} left)`);

  // While you play as someone else, the maid still does the mopping.
  setup();
  fillOvernight(9);
  if (!R.playAs(1)) problems.push('could not play as the guard');
  m = runMorning(360);
  if (!m.goals) problems.push('the maid never mopped while you played as someone else');
  if (m.mopped < 6) problems.push(`the maid mopped only ${m.mopped} puddles in walk mode (${m.left} left)`);

  // Leave the page as later cases expect to find it: building, in daylight.
  R.setMode('build');
  R.setTime('day');

  return done();
})();
