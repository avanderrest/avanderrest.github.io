/* Townsfolk are not statues: put two people in a hall and they walk over to each other before
   chatting face to face, walk to a bench before sitting facing the table, and wander
   through the open room. A person in a smaller room walks to its chair. Nothing crosses a wall.
   The movement is a view detail, so this case drives the animation directly. */
const R = window.__rooms;
const problems = [];
R.restart(true);                 // a clean slate: a puddle from an earlier case must not keep the maid mopping
R.sim.load([]);
R.setMode('build');
R.pick('hall'); R.tapCell(3, 9, true);
R.setTool('npc');
R.ui.npc = 'maid'; R.tapCell(3, 9, true);
R.ui.npc = 'guard'; R.tapCell(4, 9, true);
R.draw();

if (R.sim.npcs.length !== 2) problems.push(`placed ${R.sim.npcs.length} people, wanted 2`);
let talked = false, walked = false, sat = false, onBench = false, facingRoom = false;
let walkedToSeat = false, satAfterWalk = false, walkedToPerson = false, closeTalk = false, farTalk = false;
let crossedWall = false, cutCorner = false, badPath = false;
const seatGoals = new Set(), wasCell = new Map();
for (let i = 0; i < 240; i++) {          // long enough to ride out chained chats
  R.animateNpcs(0.5);
  const people = R.npcStates();
  const talkers = people.filter((p) => p.mode === 'talk' && p.partner);
  if (talkers.length) {
    talked = true;
    for (const p of talkers) {
      const partner = people.find((q) => q.t === p.partner);
      if (!partner) continue;
      const gap = Math.hypot(p.x - partner.x, p.z - partner.z);
      if (gap <= 1.25) closeTalk = true; else farTalk = true;
    }
  }
  if (people.some((p) => p.mode === 'walk')) walked = true;
  const sitting = people.find((p) => p.mode === 'sit' && p.sit > 0.7 && p.seat && p.sitDir);
  if (sitting) {
    sat = true;
    const s = sitting.seat;
    // The hall at 3,9,r0 has benches at x=16, z=38.95 and 41.05.
    if (s.bench && Math.abs(s.x - 16) < 0.1 &&
        (Math.abs(s.z - 38.95) < 0.1 || Math.abs(s.z - 41.05) < 0.1) &&
        Math.hypot(sitting.x - s.x, sitting.z - s.z) < 0.2) onBench = true;
    if (seatGoals.has(s.key)) satAfterWalk = true;
    // The model's front is (-sin(yaw), -cos(yaw)); sitDir is where the chair faces.
    if (Math.hypot(-Math.sin(sitting.yaw) - sitting.sitDir[0],
      -Math.cos(sitting.yaw) - sitting.sitDir[1]) < 0.35) facingRoom = true;
  }
  for (const p of people) {
    if (p.mode === 'walk' && p.intent === 'sit' && p.seatGoal && p.goal) {
      seatGoals.add(p.seatGoal.key);
      const gap = Math.hypot(p.goal[0] - p.seatGoal.x, p.goal[1] - p.seatGoal.z);
      if (gap > 0.15 && gap < 1.2) walkedToSeat = true;
    }
    if (p.mode === 'walk' && p.intent === 'talk' && p.meet && p.goal) {
      const partner = people.find((q) => q.t === p.meet);
      if (partner && Math.hypot(p.goal[0] - partner.x, p.goal[1] - partner.z) < 1.2) walkedToPerson = true;
    }
    const [ax, az] = R.sim.cellOf(p.x, p.z), now = `${ax},${az}`, before = wasCell.get(p.t);
    if (before && before !== now) {
      const [bx, bz] = before.split(',').map(Number), L = R.sim.layout();
      const own = L.owner[bz * 12 + bx];
      // A diagonal hop inside one four-cell room has no wall in it; otherwise a step must
      // be to a neighbour through an Arch or an opened secret door.
      const open = (own >= 0 && own === L.owner[az * 12 + ax]) ||
        (Math.abs(ax - bx) + Math.abs(az - bz) === 1 &&
          ['open', 'door'].includes(R.sim.between(bx, bz, ax, az)));
      if (!open) crossedWall = true;
    }
    wasCell.set(p.t, now);
    // If they start off-centre (on a chair), the first leg returns to their own cell centre;
    // from the centre they may step straight into the next open cell.
    if (p.mode === 'walk' && p.fromCell && p.path && p.path.length && p.leg === 0) {
      const [fx, fz] = p.fromCell;
      const centre = [(fx + 0.5) * 4, (fz + 0.5) * 4];
      const back = Math.hypot(p.path[0][0] - centre[0], p.path[0][1] - centre[1]) <= 0.1;
      if (back && (p.x < fx * 4 - 0.1 || p.x > (fx + 1) * 4 + 0.1 ||
          p.z < fz * 4 - 0.1 || p.z > (fz + 1) * 4 + 0.1)) cutCorner = true;
      if (!back) {
        const [px, pz] = R.sim.cellOf(p.path[0][0], p.path[0][1]);
        const own = R.sim.layout().owner[fz * 12 + fx];
        const reachable = (px === fx && pz === fz) ||
          (own >= 0 && own === R.sim.layout().owner[pz * 12 + px]) ||
          (Math.abs(px - fx) + Math.abs(pz - fz) === 1 &&
            ['open', 'door'].includes(R.sim.between(fx, fz, px, pz)));
        if (!reachable) badPath = true;
      }
    }
  }
}
if (!talked) problems.push('nobody ever talked face to face');
if (!walked) problems.push('nobody ever walked between cells');
if (!sat) problems.push('nobody ever sat down');
if (!onBench) problems.push('nobody sat on a hall bench');
if (!facingRoom) problems.push('the sitter did not look across the table');
if (!walkedToSeat) problems.push('nobody walked to the spot beside a bench');
if (!satAfterWalk) problems.push('someone sat without walking to that chair');
if (!walkedToPerson) problems.push('nobody walked over to the other person');
if (!closeTalk) problems.push('a chat did not start close up');
if (farTalk) problems.push('someone talked from across the room');
if (crossedWall) problems.push('a person crossed a wall');
if (cutCorner) problems.push('a person cut a corner on the way out of a seat');
if (badPath) problems.push('a walk did not start at the current cell centre');

// A smaller room has one chair against a plain wall, not a bench.
R.sim.load([]);
R.setMode('build');
R.pick('corridor'); R.tapCell(6, 6, true);
R.setTool('npc');
R.ui.npc = 'merchant'; R.tapCell(6, 6, true);
R.draw();
let onChair = false, chairFacing = false, walkedToChair = false, chairSatAfterWalk = false;
const chairGoals = new Set();
for (let i = 0; i < 100; i++) {
  R.animateNpcs(0.5);
  const p = R.npcStates().find((q) => q.mode === 'sit' && q.sit > 0.7 && q.seat && q.sitDir);
  if (p && p.seat) {
    const s = p.seat;
    // The corridor at 6,6 has its chair against the north wall, at (26, 24.95).
    if (!s.bench && Math.abs(s.x - 26) < 0.1 && Math.abs(s.z - 24.95) < 0.1 &&
        Math.hypot(p.x - s.x, p.z - s.z) < 0.2) onChair = true;
    if (chairGoals.has(s.key)) chairSatAfterWalk = true;
    if (Math.hypot(-Math.sin(p.yaw) - p.sitDir[0],
      -Math.cos(p.yaw) - p.sitDir[1]) < 0.35) chairFacing = true;
  }
  for (const q of R.npcStates()) {
    if (q.mode !== 'walk' || q.intent !== 'sit' || !q.seatGoal || !q.goal) continue;
    chairGoals.add(q.seatGoal.key);
    const gap = Math.hypot(q.goal[0] - q.seatGoal.x, q.goal[1] - q.seatGoal.z);
    if (gap > 0.15 && gap < 1.2) walkedToChair = true;
  }
  if (onChair && chairFacing && walkedToChair && chairSatAfterWalk) break;
}
if (!onChair) problems.push('nobody sat on the room chair');
if (!chairFacing) problems.push('the chair was not turned into the room');
if (!walkedToChair) problems.push('nobody walked to the spot beside the chair');
if (!chairSatAfterWalk) problems.push('someone sat without walking to that chair');

return JSON.stringify({
  pass: !problems.length,
  detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
    `talked ${talked}, walked ${walked}, sat ${sat}, bench ${onBench}, chair ${onChair}, ` +
    `to person ${walkedToPerson}, close chat ${closeTalk}, to seat ${walkedToSeat && walkedToChair}, ` +
    `sat after walk ${satAfterWalk && chairSatAfterWalk}, facing room ${facingRoom && chairFacing}, ` +
    `no wall crossing ${!crossedWall && !cutCorner && !badPath}`,
});
