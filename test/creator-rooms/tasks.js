/* Jobs by hand: playing as someone lets you press E by the fixture that role works at,
   while tidying and keeping watch need no fixture and get an on-screen button instead.
   Reading takes a library book and leaves it on the table for the librarian to shelve. */
const R = window.__rooms;
const problems = [];
const KEY = 'creator-rooms-save-v1';
const btn = document.getElementById('btn-task');

const place = (t, x, z) => { R.pick(t); R.tapCell(x, z, true); };
const person = (t, x, z) => { R.setTool('npc'); R.ui.npc = t; R.tapCell(x, z, true); };
const at = (spot) => { R.sim.player.x = spot.x; R.sim.player.z = spot.z; };
const into = (pieceType) => {
  const p = R.sim.pieces.find((q) => q.t === pieceType);
  if (!p) return;
  R.sim.player.x = (p.x + 0.5) * 4;
  R.sim.player.z = (p.z + 0.5) * 4;
  R.sim.player.level = p.y || 0;
};
const play = (kind) => {
  const i = R.sim.npcs.findIndex((n) => n.t === kind);
  if (i < 0) { problems.push(`there is no ${kind} to play as`); return false; }
  if (!R.playAs(i)) { problems.push(`could not play as the ${kind}`); return false; }
  return true;
};
const finish = () => R.step(3.3);
const task = () => R.taskState();
const done = () => JSON.stringify({
  pass: !problems.length,
  detail: (problems.length ? problems.join(' | ') + ' -- ' : '') + 'seven people, fixture and button jobs',
});

return (async () => {
  localStorage.removeItem(KEY);
  R.sim.load([]);
  R.setMode('build');
  R.setTime('day');
  place('kitchen', 1, 1);
  place('hall', 5, 1);
  place('throne_room', 1, 5);
  place('library', 5, 5);
  place('barracks', 9, 1);
  place('armoury', 9, 5);
  person('chef', 1, 1);
  person('merchant', 5, 1);
  person('royal', 1, 5);
  person('librarian', 5, 5);
  person('maid', 9, 1);
  person('guard', 10, 1);
  person('blacksmith', 9, 5);
  R.draw();
  if (R.sim.npcs.length !== 7) problems.push(`placed ${R.sim.npcs.length} people, wanted 7`);

  // A maid's tidy-up needs no fixture: a button does it anywhere.
  if (!play('maid')) return done();
  if (btn.hidden) problems.push('the maid has no task button');
  if (btn.textContent !== 'Tidy up') problems.push(`the maid button says ${btn.textContent}`);
  btn.click();
  if (!task() || task().kind !== 'maid') problems.push('the maid did not tidy up');
  if (!btn.disabled) problems.push('the task button stayed live while working');
  finish();
  if (task()) problems.push('tidying never finished');
  if (btn.disabled) problems.push('the task button stayed disabled after tidying');

  // A guard's watch also needs nothing: its button says so.
  R.setMode('build');
  if (!play('guard')) return done();
  if (btn.hidden || btn.textContent !== 'Keep watch')
    problems.push(`the guard's button is ${btn.hidden ? 'missing' : btn.textContent}`);
  btn.click();
  if (!task() || task().kind !== 'guard') problems.push('the guard did not keep watch');
  finish();

  // Each fixture job needs the fixture: E at a distance does nothing.
  R.setMode('build');
  if (!play('chef')) return done();
  R.sim.player.x = 22; R.sim.player.z = 6;         // over in the hall, not the kitchen
  R.pressAction();
  if (task()) problems.push('the chef cooked from another room');

  const jobs = [
    ['chef', 'chef', 'kitchen'],
    ['merchant', 'merchant', 'hall'],
    ['blacksmith', 'blacksmith', 'armoury'],
  ];
  // The royal is left out on purpose: their throne is a seat, so E there sits them down
  // to hold court rather than starting a standing job. sit.js covers that.
  for (const [who, kind, room] of jobs) {
    R.setMode('build');
    if (!play(who)) continue;
    into(room);
    const spot = R.taskSpot(kind, room);
    if (!spot) { problems.push(`the ${who} has no ${room} work spot`); continue; }
    at(spot);
    R.pressAction();
    const t = task();
    if (!t || t.kind !== kind) problems.push(`the ${who} could not work at the ${room} fixture`);
    finish();
    if (task()) problems.push(`the ${who} never finished at the ${room} fixture`);
  }

  // Walking away stops a job instead of finishing it somewhere else.
  R.setMode('build');
  if (!play('chef')) return done();
  into('kitchen');
  const stove = R.taskSpot('chef', 'kitchen');
  if (stove) {
    at(stove);
    R.pressAction();
    if (!task()) problems.push('the chef could not start cooking for the walk-away check');
    R.ui.keys.add('w');
    R.step(0.1);
    R.ui.keys.delete('w');
    if (task()) problems.push('walking away left the job running');
  }

  // Books live on the shelf, not at the desk: standing at an empty desk picks up nothing, a
  // book is taken from the shelves, read at the desk, and left on the table there. A fresh
  // castle keeps castle life from moving books about behind the checks.
  R.sim.load([]);
  R.setMode('build');
  place('library', 5, 5);
  person('maid', 5, 5);
  R.draw();
  const lib = R.sim.pieces.find((p) => p.t === 'library');
  const shelfBefore = R.libraryState(lib).shelf;
  const tableBefore = R.libraryState(lib).table;
  if (!play('maid')) return done();
  into('library');
  const desk = R.taskSpot('reader', 'library', 'desk');
  const shelf = R.taskSpot('reader', 'library', 'shelf');
  if (!desk) problems.push('the library has no reading desk');
  if (!shelf) problems.push('the library has no shelf to take a book from');
  if (desk && shelf) {
    at(desk);
    // With empty hands the desk offers only its chair, never a book from across the room.
    R.pressAction();
    if (R.ui.seat) R.pressAction();            // stand up again before the next press
    if (task()) problems.push('the maid read without taking a book first');
    if (R.libraryState(lib).shelf !== shelfBefore)
      problems.push('the desk took a book off the shelf from across the room');
    at(shelf);
    R.pressAction();
    const t = task();
    if (!t || t.kind !== 'reader') problems.push('the maid could not take a book from the shelf');
    if (R.libraryState(lib).shelf !== shelfBefore - 1)
      problems.push('taking a book did not empty the shelf');
    finish();
    at(desk);
    R.pressAction();
    const r = task();
    if (!r || r.kind !== 'reader') problems.push('the maid could not read at the desk');
    finish();
    // Reading no longer drops the book on the table automatically; it stays in hand.
    if (R.libraryState(lib).table !== tableBefore)
      problems.push('reading automatically left the book on the table');
    if (R.libraryState(lib).shelf !== shelfBefore - 1)
      problems.push('reading put the book back on the shelf as well');
    // The read book goes back on the library table by hand, for the librarian.
    const tableSpot = R.taskSpot('reader', 'library', 'table');
    if (!tableSpot) problems.push('the library has no table to put a read book back on');
    else { at(tableSpot); R.pressAction(); finish(); }
    if (R.libraryState(lib).table !== tableBefore + 1)
      problems.push('the read book did not reach the table when put back');
    if (R.libraryState(lib).shelf !== shelfBefore - 1)
      problems.push('putting the book back on the table also touched the shelf');

    // An unread book can be carried back to the shelf instead.
    const taken = R.libraryState(lib).shelf;
    at(shelf);
    R.pressAction();
    finish();
    if (R.libraryState(lib).shelf !== taken - 1)
      problems.push('the maid could not take a second book to put back');
    R.pressAction();
    const back = task();
    if (!back || back.label !== 'Return the book')
      problems.push('the shelf did not offer to take the book back');
    finish();
    if (R.libraryState(lib).shelf !== taken)
      problems.push(`returning left the shelf at ${R.libraryState(lib).shelf}, wanted ${taken}`);
  }

  // The librarian puts the waiting table book back.
  R.setMode('build');
  const maid = R.sim.npcs.find((n) => n.t === 'maid');
  if (maid) R.sim.removeNpc(maid.x, maid.z, maid.y || 0);
  person('librarian', 6, 5);
  R.draw();
  if (!play('librarian')) return done();
  into('library');
  const shelves = R.taskSpot('librarian', 'library');
  if (!shelves) problems.push('the library has no shelving spot');
  else {
    at(shelves);
    R.pressAction();
    const t = task();
    if (!t || t.kind !== 'librarian') problems.push('the librarian could not shelve');
    finish();
    if (R.libraryState(lib).table !== tableBefore)
      problems.push(`the table has ${R.libraryState(lib).table} books, wanted ${tableBefore}`);
    if (R.libraryState(lib).shelf !== shelfBefore)
      problems.push(`the shelf has ${R.libraryState(lib).shelf} books, wanted ${shelfBefore}`);
  }

  R.setMode('build');
  await new Promise((resolve) => setTimeout(resolve, 50));
  return done();
})();
