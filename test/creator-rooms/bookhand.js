/* A carried book is drawn in the hand, and only while it is carried. Reading keeps it in
   hand; it goes back only when put down, and a librarian shelves it from the table. */
const R = window.__rooms;
const problems = [];
const KEY = 'creator-rooms-save-v1';
const place = (t, x, z) => { R.pick(t); R.tapCell(x, z, true); };
const person = (t, x, z) => { R.setTool('npc'); R.ui.npc = t; R.tapCell(x, z, true); };
const at = (spot) => { R.sim.player.x = spot.x; R.sim.player.z = spot.z; };
const into = () => {
  const p = R.sim.pieces.find((q) => q.t === 'library');
  R.sim.player.x = (p.x + 0.5) * 4; R.sim.player.z = (p.z + 0.5) * 4; R.sim.player.level = 0;
};
const play = (kind) => R.playAs(R.sim.npcs.findIndex((n) => n.t === kind));
const held = (kind) => {
  const o = R.three.world.children.find((c) => c.name === 'npc-' + kind);
  return !!(o && o.userData.book && o.userData.book.visible);
};
const done = () => JSON.stringify({ pass: !problems.length, detail: problems.join(' | ') || 'a book shows only while carried' });

return (async () => {
  localStorage.removeItem(KEY);
  R.sim.load([]);
  R.setMode('build'); R.setTime('day');
  place('library', 5, 5);
  person('maid', 5, 5);
  person('librarian', 6, 5);
  R.draw();

  if (!play('maid')) return done();
  into();
  R.draw();
  if (held('maid')) problems.push('the maid started with a book');
  const shelf = R.taskSpot('reader', 'library', 'shelf');
  const desk = R.taskSpot('reader', 'library', 'desk');
  const tableSpot = R.taskSpot('reader', 'library', 'table');
  at(shelf); R.pressAction(); R.draw();
  if (!held('maid')) problems.push('taking a book did not put it in the hand');
  R.step(3.3);
  // reading on any chair / at the desk keeps the book in hand
  at(desk); R.pressAction(); R.step(3.3); R.draw();
  if (!held('maid')) problems.push('reading dropped the book from the hand');
  // a read book is put back on the library table by hand
  at(tableSpot); R.pressAction(); R.step(3.3); R.draw();
  if (held('maid')) problems.push('the book stayed in hand after being put on the table');

  R.setMode('build');
  if (!play('librarian')) return done();
  into(); R.draw();
  if (held('librarian')) problems.push('the librarian always has a book');
  const shelves = R.taskSpot('librarian', 'library');
  at(shelves); R.pressAction(); R.draw();
  if (!held('librarian')) problems.push('shelving showed no book in the hand');
  R.step(3.3); R.draw();
  if (held('librarian')) problems.push('the shelved book stayed in the hand');

  R.setMode('build');
  await new Promise((resolve) => setTimeout(resolve, 50));
  return done();
})();
