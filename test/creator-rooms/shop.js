/* The merchant stocks a shop from a storage room: a crate comes out of the store, the
   merchant carries it through the Arch, and a little stack of goods appears on the counter. */
const R = window.__rooms;
const problems = [];
R.sim.load([]);
R.setMode('build');
R.setTime('day');

R.pick('storage'); R.tapCell(5, 5, true);
R.pick('shop'); R.tapCell(7, 5, true);
R.pick('arch'); R.ui.r = 0; R.tapEdge('v', 7, 5, 0, true);
R.sim.placeNpc('merchant', 5, 5, 0, 0);
R.draw();

const shop = R.sim.pieces.find((p) => p.t === 'shop');
const storage = R.sim.pieces.find((p) => p.t === 'storage');
if (!shop || !storage) problems.push('the shop or the storage room did not go down');
if (!R.sim.npcs.some((n) => n.t === 'merchant')) problems.push('the merchant did not go into the store');
const started = R.npcJob(0);
if (!started) problems.push('the merchant could not start a shop job');

let peakDisplay = 0;
if (shop && storage) {
  const startCrates = R.storageState(storage).crates;
  let maxDisplay = 0, carried = false;
  for (let i = 0; i < 600; i++) {
    R.animateNpcs(0.05);
    maxDisplay = Math.max(maxDisplay, R.shopState(shop).display);
    const merchant = R.castle.group.getObjectByName('npc-merchant');
    if (merchant && merchant.userData.crate && merchant.userData.crate.visible) carried = true;
  }
  peakDisplay = maxDisplay;
  if (maxDisplay <= 0) problems.push('the merchant never put goods on the shop counter');
  if (!carried) problems.push('the merchant never carried a crate from the store');
  if (R.storageState(storage).crates >= startCrates && maxDisplay <= 0)
    problems.push('the store was never drawn from');
  // A customer may have bought the last item by now; put a few back just to check the drawing.
  R.shopState(shop).display = Math.max(3, R.shopState(shop).display);
  R.animateNpcs(0.02);
  if (!R.castle.group.getObjectByName(`shop-goods-${shop.x},${shop.z},0`))
    problems.push('the goods were not drawn on the counter');
  if (R.storageState(storage).crates > 0 &&
      !R.castle.group.getObjectByName(`storage-crates-${storage.x},${storage.z},0`))
    problems.push('the crates were not drawn in the store');
}

return JSON.stringify({
  pass: !problems.length,
  detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
    `${peakDisplay} goods seen on the counter, ` +
    `${storage ? R.storageState(storage).crates : 0} crates in the store`,
});
