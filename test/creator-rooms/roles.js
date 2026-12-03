/* Every role has its own task: the chef cooks, the merchant sets out goods, the guard
   keeps watch, the royal holds court, the maid tidies up, the librarian shelves books,
   and the blacksmith hammers the armoury's anvil.
   Other townsfolk can also take a book from the shelf, read it on any chair or the desk, and
   put it back on the table by hand for the librarian. */
const R = window.__rooms;
const problems = [];
R.sim.load([]);
R.setMode('build');
for (const [t, x, z] of [
  ['dormitory', 1, 1], ['barracks', 7, 1], ['throne_room', 1, 5],
  ['kitchen', 7, 5], ['hall', 3, 9], ['library', 7, 9], ['armoury', 9, 5],
]) { R.pick(t); R.tapCell(x, z, true); }
R.draw();

const jobs = [
  ['maid', 1, 1, 'maid'],
  ['guard', 7, 1, 'guard'],
  ['royal', 1, 5, 'royal'],
  ['chef', 7, 5, 'chef'],
  ['merchant', 3, 9, 'merchant'],
  ['librarian', 7, 9, 'librarian'],
  ['blacksmith', 9, 5, 'blacksmith'],
];
R.setTool('npc');
for (const [t, x, z] of jobs) { R.ui.npc = t; R.tapCell(x, z, true); }
R.draw();
if (R.sim.npcs.length !== jobs.length) problems.push(`placed ${R.sim.npcs.length} people, wanted ${jobs.length}`);

// Send each person to their own work spot rather than waiting for the random choice.
for (let i = 0; i < jobs.length; i++) {
  if (!R.npcJob(i)) problems.push(`the ${jobs[i][0]} could not find their work spot`);
}
let states = R.npcStates();
for (let i = 0; i < jobs.length; i++) {
  const kind = jobs[i][3], p = states[i];
  if (p.intent !== 'job') problems.push(`the ${kind} did not set off to work: ${p.intent}`);
  if (!p.workGoal || p.workGoal.kind !== kind)
    problems.push(`the ${kind} is heading for ${p.workGoal ? p.workGoal.kind : 'nothing'}`);
}

// The hall stall is further away than a chair, so wait until each person actually arrives.
const confirmed = jobs.map(() => false), seen = [], last = [];
const gestureOk = (kind, u) => {
  if (!u || !u.arms) return false;
  // task arms reach forward (rotation.x > 0 swings the hand towards the way the figure faces)
  if (kind === 'chef') return u.arms[0].rotation.x > 0.5;
  if (kind === 'guard') return u.arms[0].rotation.x > 0.9;
  if (kind === 'royal') return u.arms[1].rotation.z < -1;   // a waving arm, swung out sideways
  if (kind === 'maid') return u.body.rotation.x < -0.1;   // leaning in, not back
  if (kind === 'librarian') return u.arms[0].rotation.x > 0.5 || u.arms[1].rotation.x > 0.3;
  if (kind === 'blacksmith') return u.arms[0].rotation.x > 0.44 && u.arms[1].rotation.x > 0.5;
  return u.arms[0].rotation.x > 0.4;       // merchant
};
for (let i = 0; i < 200 && confirmed.some((v) => !v); i++) {
  R.animateNpcs(0.05);
  states = R.npcStates();
  states.forEach((p, j) => {
    last[j] = `${p.mode}/${p.jobKind || '-'}`;
    const kind = jobs[j][3];
    if (confirmed[j] || p.job !== kind || p.jobKind !== kind) return;
    const working = kind === 'royal' ? p.mode === 'sit' : p.mode === 'work';
    if (!working || !p.work || Math.hypot(p.x - p.work.x, p.z - p.work.z) > 0.25) return;
    const face = p.work.face;
    if (face && Math.hypot(-Math.sin(p.yaw) - face[0], -Math.cos(p.yaw) - face[1]) > 0.35) return;
    const obj = R.castle.group.children.find((o) => o.name === 'npc-' + jobs[j][0]);
    if (!gestureOk(kind, obj && obj.userData)) problems.push(`the ${kind} has no ${kind} gesture`);
    confirmed[j] = true;
    seen[j] = `${kind}:${p.mode}`;
  });
}
for (let j = 0; j < jobs.length; j++) {
  if (!confirmed[j]) problems.push(`the ${jobs[j][3]} never settled into work: ${last[j] || '?'}`);
}

// A maid can take a library book from the shelf, read it, then put it back on the table
// by hand; the librarian then puts one book away at a time.
R.sim.load([]);
R.setMode('build');
R.pick('library'); R.tapCell(3, 9, true);
R.setTool('npc');
R.ui.npc = 'maid'; R.tapCell(3, 9, true);
R.ui.npc = 'librarian'; R.tapCell(4, 9, true);
R.draw();
const lib = R.sim.pieces.find((p) => p.t === 'library');
const libState = R.libraryState(lib);
if (!libState || libState.shelf !== 15 || libState.table !== 0)
  problems.push(`library should start with books on shelf: ${JSON.stringify(libState)}`);
const bookGroup = () => R.castle.group.getObjectByName(`library-books-${lib.x},${lib.z},0`);
const shownBooks = () => bookGroup() ? bookGroup().children.length : 0;
const shownTable = () => bookGroup() ? bookGroup().children
  .filter((m) => Math.abs(m.position.y - 0.87) < 0.01).length : 0;
if (shownBooks() !== 15) problems.push(`the shelf shows ${shownBooks()} books, wanted 15`);
if (shownTable() !== 0) problems.push(`the table shows ${shownTable()} waiting books before anyone read`);
if (!R.npcRead(0)) problems.push('the maid could not take a reading job');
let sawBook = false, sawShelfDrop = false, sawShelfShrink = false, sawTableBooks = false;
let sawReturn = false, sawShelve = false;
for (let i = 0; i < 1800; i++) {          // chats between two people in one room eat time
  R.animateNpcs(0.05);
  const st = R.npcStates();
  const maid = st.find((s) => s.t === 'maid');
  const librarian = st.find((s) => s.t === 'librarian');
  if (maid && maid.hasBook) sawBook = true;
  if (libState.shelf < 15) sawShelfDrop = true;
  if (shownBooks() < 15) sawShelfShrink = true;
  if (shownTable() > 0) sawTableBooks = true;
  if (libState.table > 0) sawReturn = true;
  if (librarian && librarian.jobKind === 'librarian' && librarian.work && librarian.work.task === 'shelve') sawShelve = true;
  if (sawBook && sawShelfDrop && sawReturn && sawShelve && libState.table === 0) break;
}
if (!sawBook) problems.push('no maid picked up a library book');
if (!sawShelfDrop) problems.push('the library shelf did not empty when a book was taken');
if (!sawShelfShrink) problems.push('the shelf meshes did not empty when a book was taken');
if (!sawTableBooks) problems.push('no waiting book appeared on the library table');
if (!sawReturn) problems.push('no read book was left on the library table');
if (!sawShelve) problems.push('the librarian never shelved a table book');
const carried = R.npcStates().filter((s) => s.hasBook).length;
if (libState.shelf + libState.table + carried !== 15)
  problems.push(`library lost or duplicated a book: ${JSON.stringify(libState)} carried ${carried}`);
const lastLib = R.npcStates().find((s) => s.t === 'librarian');

return JSON.stringify({
  pass: !problems.length,
  detail: (problems.length ? problems.join(' | ') + ' -- ' : '') + seen.join(', ') +
    ` -- lib ${JSON.stringify(libState)} librarian ${JSON.stringify(lastLib && {
      mode: lastLib.mode, jobKind: lastLib.jobKind, work: lastLib.work, jobCool: lastLib.jobCool,
    })}`,
});
