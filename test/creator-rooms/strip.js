/* Four one-cell rooms shared a button because they were the same piece once doors moved
   onto walls. No room button opens the wall beside another room; that is what Arch is for. */
const R = window.__rooms;
const problems = [];
R.sim.load([]);
R.setMode('build');

const buttons = [...document.querySelectorAll('.lr-piece')].map((b) => b.dataset.piece);
// The Stairs is a room, but it sits at the end of the wall-tools panel rather than in the
// Castle row, so it comes last here too.
const expected = ['corridor', 'hall', 'dormitory', 'barracks', 'throne_room', 'kitchen',
  'library', 'armoury', 'home_bedroom', 'home_kitchen', 'home_dining', 'shop',
  'storage', 'path', 'tree', 'shrub', 'flowers', 'bakery', 'tavern', 'tailor_shop', 'field', 'toyshop', 'studio', 'stable', 'arch', 'hidden_door', 'window', 'shop_window', 'torch', 'stairs'];
if (buttons.join(',') !== expected.join(','))
  problems.push(`the strip changed: ${buttons.join(',')}`);
for (const t of ['corner', 'junction', 'crossing'])
  if (buttons.includes(t)) problems.push(`${t} still has its own button`);
const room = document.querySelector('.lr-piece[data-piece="corridor"]');
if (!room || !room.textContent.includes('Room')) problems.push('the merged Room button has no label');

R.pick('corridor'); R.tapCell(5, 10, true); R.tapCell(5, 9, true);
const wall = () => R.sim.layout().edges.find((e) => e.axis === 'h' && e.gx === 5 && e.gz === 10);
if (!wall() || wall().kind !== 'wall')
  problems.push(`placing two rooms opened the wall between them: ${wall() && wall().kind}`);
R.pick('arch'); R.ui.r = 1; R.tapEdge('h', 5, 10, 1, true);
if (!wall() || wall().kind !== 'door') problems.push('the Arch did not open the wall');

return JSON.stringify({
  pass: !problems.length,
  detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
    `${buttons.length} strip buttons; adjacent rooms sealed until the Arch opened their wall`,
});
