/* One person to a chair, and the throne is a royal's seat only. */
const R = window.__rooms;
const problems = [];
R.sim.load([]);
R.setMode('build');
R.setTool('place');

// a hall with a table and benches, and a throne room next door
R.pick('hall'); R.tapCell(2, 2, true);          // cells 2,2 3,2 3,3 2,3
R.pick('throne_room'); R.tapCell(6, 2, true);   // cells 6,2 7,2 7,3 6,3
R.sim.placeNpc('guard', 2, 2, 0, 0);
R.sim.placeNpc('maid', 3, 2, 0, 0);
R.sim.placeNpc('merchant', 2, 3, 0, 0);
R.sim.placeNpc('chef', 3, 3, 0, 0);
R.sim.placeNpc('guard', 6, 2, 0, 0);
R.sim.placeNpc('maid', 7, 2, 0, 0);
R.sim.placeNpc('merchant', 6, 3, 0, 0);
R.draw();

const same = (a, b) => Math.abs(a.x - b.x) < 0.2 && Math.abs(a.z - b.z) < 0.2;
const seated = (s) => s.seat || s.seatGoal || null;
let squeezed = 0, usurped = 0;
for (let i = 0; i < 400; i++) {
  R.animateNpcs(0.1);
  const states = R.npcStates();
  for (let a = 0; a < states.length; a++) {
    const s = states[a], seat = seated(s);
    if (!seat) continue;
    if (seat.kind === 'throne' && s.t !== 'royal') usurped++;
    for (let b = a + 1; b < states.length; b++) {
      const o = seated(states[b]);
      if (o && same(seat, o)) squeezed++;
    }
  }
}
if (squeezed) problems.push(`${squeezed} ticks with two people on one seat`);
if (usurped) problems.push(`${usurped} ticks with a townsperson on the throne`);

return JSON.stringify({
  pass: !problems.length,
  detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
    `${R.sim.npcs.length} people, 400 ticks: no shared seat, no one but a royal on the throne`,
});
