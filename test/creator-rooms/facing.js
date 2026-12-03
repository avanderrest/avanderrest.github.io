/* When several on-screen text prompts could be shown, show the one for the object being
   looked at. In the library, with a read book in hand, standing between the table and the
   chair: face the table and the prompt is put-the-book-back, face the chair and it is sit. */
const R = window.__rooms;
const problems = [];
const KEY = 'creator-rooms-save-v1';
const place = (t, x, z) => { R.pick(t); R.tapCell(x, z, true); };
const person = (t, x, z) => { R.setTool('npc'); R.ui.npc = t; R.tapCell(x, z, true); };
const at = (spot) => { R.sim.player.x = spot.x; R.sim.player.z = spot.z; };
const prompt = () => document.getElementById('lr-prompt').textContent;

// Face `to` (a world x/z) from wherever the figure stands, in both camera and body.
const face = (to) => {
  const yaw = Math.atan2(to.x - R.sim.player.x, -(to.z - R.sim.player.z));
  R.ui.yaw = yaw; R.sim.player.yaw = yaw;
  R.step(0.01);
  return prompt();
};

return (async () => {
  try {
  localStorage.removeItem(KEY);
  R.sim.load([]);
  R.setMode('build'); R.setTime('day');
  place('library', 5, 5);
  person('maid', 5, 5);
  R.draw();
  const lib = R.sim.pieces.find((q) => q.t === 'library');
  if (!R.playAs(R.sim.npcs.findIndex((n) => n.t === 'maid'))) problems.push('could not play as the maid');
  R.sim.player.level = 0;

  // take a book from the shelves...
  const shelf = R.taskSpot('reader', 'library', 'shelf');
  at(shelf); R.pressAction(); R.step(3.3);
  // ...and read it (at the desk), keeping it in hand
  const desk = R.taskSpot('reader', 'library', 'desk');
  at(desk); R.pressAction(); R.step(3.3);

  const tableSpot = R.taskSpot('reader', 'library', 'table');
  if (!tableSpot) problems.push('no library table spot');
  // the library chair, fetched once it is in reach
  const libChair = () => R.seatSpot();
  // stand clearly between the table and the chair; both are in arm's reach
  at(tableSpot);
  const chair = libChair() ||
    { x: tableSpot.x, z: tableSpot.z + 3 };   // fallback: aim just past the table at the chair
  const mid = { x: (tableSpot.x + chair.x) / 2, z: (tableSpot.z + chair.z) / 2 };
  R.sim.player.x = mid.x; R.sim.player.z = mid.z;

  // find the chair from its own place in reach, then re-stand between table and chair
  let seatNow = null;
  // try a few spots until the chair is in reach
  for (const probe of [chair, { x: tableSpot.x + 1, z: tableSpot.z + 1.5 }, { x: tableSpot.x + 3, z: tableSpot.z + 1 }]) {
    R.sim.player.x = probe.x; R.sim.player.z = probe.z;
    seatNow = libChair();
    if (seatNow) break;
  }
  if (seatNow) {
    const m2 = { x: (tableSpot.x + seatNow.x) / 2, z: (tableSpot.z + seatNow.z) / 2 };
    R.sim.player.x = m2.x; R.sim.player.z = m2.z;
    seatNow = libChair();   // still in reach from the middle?
  }
  if (!seatNow) { R.sim.player.x = mid.x; R.sim.player.z = mid.z; }
  if (!seatNow) problems.push('the library chair is not in reach');

  const towardTable = face(tableSpot);
  const towardChair = seatNow ? face(seatNow) : '';
  const intentChair = seatNow ? R.intent() : null;

  if (!towardTable.includes('Put the book on the table'))
    problems.push(`facing the table showed "${towardTable}", not put-the-book-back`);
  if (seatNow && !towardChair.includes('Sit'))
    problems.push(`facing the chair showed "${towardChair}", not sit`);
  if (seatNow && (!intentChair || intentChair.type !== 'sit'))
    problems.push(`intent facing the chair was ${JSON.stringify(intentChair)}, not sit`);

  R.setMode('build');
  await new Promise((r) => setTimeout(r, 50));
  return JSON.stringify({
    pass: !problems.length,
    detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
      `table:"${towardTable}" chair:"${towardChair}" (lib ${lib.x},${lib.z})`,
  });
  } catch (e) {
    return JSON.stringify({ pass: false, detail: 'threw: ' + (e && e.stack || e), problems });
  }
})();
