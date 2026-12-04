/* The build strip is grouped into building types. Only the active tab's rooms show, the
   People tab lists each townsperson, and the four wall tools stay on screen everywhere. */
const R = window.__rooms;
const problems = [];
R.sim.load([]);
R.setMode('build');
R.setTool('place'); R.pick('corridor');   // start from a known armed room, not another case's tool

const tabs = [...document.querySelectorAll('.lr-tab')].map((b) => b.dataset.tab);
if (tabs.join(',') !== 'castle,home,store,town,deco,people') problems.push(`tabs: ${tabs.join(',')}`);
const tab = (id) => document.querySelector(`.lr-tab[data-tab="${id}"]`);
const tools = ['arch', 'hidden_door', 'window', 'torch'];
const shownPieces = () => [...document.querySelectorAll('.lr-piece')]
  .filter((b) => !b.hidden).map((b) => b.dataset.piece);
const expect = (id, pieces, withTools = true) => {
  const shown = shownPieces();
  if (withTools) {
    for (const t of tools) if (!shown.includes(t)) problems.push(`${id} is missing the ${t} wall tool`);
  } else {
    for (const t of tools) if (shown.includes(t)) problems.push(`${id} shows the ${t} wall tool`);
  }
  for (const t of pieces) if (!shown.includes(t)) problems.push(`${id} is missing ${t}`);
  for (const t of shown) if (!tools.includes(t) && !pieces.includes(t))
    problems.push(`${id} shows ${t}`);
};

tab('castle').click();
expect('castle', ['corridor', 'hall', 'dormitory', 'barracks', 'throne_room', 'kitchen',
  'stairs', 'library', 'armoury']);
const castleCount = shownPieces().length;
tab('home').click();
expect('home', ['home_bedroom', 'home_kitchen', 'home_dining']);
// A room from another tab must not stay armed while its button is hidden.
if (R.ui.piece !== 'home_bedroom') problems.push(`the Home tab left ${R.ui.piece} armed`);
tab('store').click();
expect('store', ['shop', 'storage', 'shop_window']);
if (R.ui.piece !== 'shop') problems.push(`the Store tab left ${R.ui.piece} armed`);
// Deco is decoration only: no wall tools in its panel, and its pieces are paths and plants.
// The Town tab opens even while its workshops are locked, and shows them with their price.
tab('town').click();
if (R.ui.tab !== 'town') problems.push('the Town tab did not open');
const townShown = shownPieces();
for (const t of ['bakery', 'tavern', 'tailor_shop', 'field', 'toyshop', 'studio', 'stable'])
  if (!townShown.includes(t)) problems.push(`the Town tab is missing ${t}`);
if (R.sim.cheer < 3 && !document.querySelector('.lr-piece[data-piece="bakery"]').classList.contains('locked'))
  problems.push('the bakery is not shown locked with no cheer');
tab('deco').click();
expect('deco', ['path', 'tree', 'shrub', 'flowers'], false);
if (R.ui.piece !== 'path') problems.push(`the Deco tab left ${R.ui.piece} armed`);

tab('people').click();
expect('people', [], false);
if (!document.getElementById('lr-walltools').hidden)
  problems.push('the shared wall tools stayed on the People tab');
const people = [...document.querySelectorAll('.lr-person')];
if (people.length !== 18) problems.push(`${people.length} people buttons, wanted 18`);
if (document.getElementById('lr-people').hidden) problems.push('the People buttons stayed hidden');
if (people.some((b) => !b.offsetWidth)) problems.push('a person button has no size on screen');
const merchantBtn = document.querySelector('.lr-person[data-npc="merchant"]');
if (!merchantBtn) problems.push('the Merchant has no button');
else {
  merchantBtn.click();
  if (R.ui.tool !== 'npc' || R.ui.npc !== 'merchant')
    problems.push('the Merchant button did not arm placement');
  if (R.ui.tab !== 'people' || merchantBtn.getAttribute('aria-pressed') !== 'true')
    problems.push('the People tab did not stay selected');
}

// Picking a piece from code follows it to its tab, so the piece is never chosen invisibly.
R.pick('shop');
if (R.ui.tab !== 'store') problems.push(`picking the shop left the ${R.ui.tab} tab`);
if (tab('store').getAttribute('aria-selected') !== 'true') problems.push('the Store tab did not show selected');

// Place the store, the shop and a merchant through the real taps.
R.sim.load([]);
R.pick('shop'); R.tapCell(5, 5, true);
R.pick('storage'); R.tapCell(8, 5, true);
R.pick('corridor'); R.tapCell(5, 10, true);
R.setTool('npc'); R.ui.npc = 'merchant'; R.tapCell(5, 10, true);
if (!R.sim.pieces.some((p) => p.t === 'shop') || !R.sim.pieces.some((p) => p.t === 'storage'))
  problems.push('the shop or the storage room did not go down');
if (!R.sim.npcs.some((n) => n.t === 'merchant')) problems.push('the merchant did not go into the room');

// A refused placement has to say so, and the message has to be readable: the dock is tall
// enough to cover a toast pinned 120px up, which makes a refused click look like nothing.
R.sim.load([]);
R.pick('home_bedroom'); R.tapCell(6, 6, true); R.tapCell(6, 6, true);
const toast = document.getElementById('lr-toast'), dock = document.getElementById('lr-strip');
if (!toast.textContent) problems.push('a refused placement said nothing');
const tb = toast.getBoundingClientRect(), db = dock.getBoundingClientRect();
if (tb.bottom > db.top + 1) problems.push('the toast is drawn behind the room dock');

return JSON.stringify({
  pass: !problems.length,
  detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
    `${tabs.length} tabs; ${people.length} people; ${castleCount} buttons on the Castle tab`,
});
