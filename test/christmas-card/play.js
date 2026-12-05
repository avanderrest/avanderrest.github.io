/* Every scene's toys answer a tap in the real page: a bauble swings, the star switches the
   tree's lights, a present hops, the fire flares, a stocking swings, the cat wakes, the globe's
   snow lifts off the ground and settles again, its base plays, the moon sends the sleigh. Then
   the same in the guest's view, through a link. */
const C = window.__card, m = C.maker, problems = [], seen = [];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const fx = () => C.art.fx;
async function check(scene, what, tap, ok) {
  m.setScene(scene);
  await wait(120);
  const L = m.layout;
  tap(L);
  await wait(250);
  const v = ok(fx(), L);
  seen.push(`${scene}/${what} ${v ? 'ok' : 'NO'}`);
  if (!v) problems.push(`${scene}: ${what} did nothing`);
}
await check('tree', 'bauble', (L) => C.play(L.baubles[0].x, L.baubles[0].y), (f) => Math.abs(f.swing[0].a) > 0.02);
await check('tree', 'present', (L) => C.play(L.presents[1].x, L.presents[1].y - 0.03), (f) => f.hop[1].y < -0.01);
{
  const before = m.isLit(0);
  C.play(m.layout.tree.star.x, m.layout.tree.star.y);
  if (m.isLit(0) === before) problems.push('tree: the star did not switch the lights');
  else seen.push('tree/star ok');
}
await check('fireside', 'fire', (L) => C.play(L.fire.x, L.fire.y - 0.05), (f) => f.flare > 0.5 && f.sparks.length > 10);
await check('fireside', 'stocking', (L) => C.play(L.stockings[2].x, L.stockings[2].y + 0.07), (f) => Math.abs(f.stock[2].a) > 0.05);
await check('fireside', 'cat', (L) => C.play(L.cat.x, L.cat.y - 0.04), (f) => f.cat > 2);
await check('globe', 'shake', (L) => C.play(L.globe.x, L.globe.y - L.globe.r * 0.6), (f) => f.gflakes.filter((g) => !g.rest).length > 100);
await check('globe', 'music box', (L) => C.play(L.base.x, L.base.top + 0.06), (f) => f.music >= 0);
await check('village', 'moon', (L) => C.play(L.moon.x, L.moon.y), (f) => f.sleigh > 0);
// the globe's snow settles again
m.setScene('globe'); await wait(100); C.play(m.layout.globe.x, m.layout.globe.y - m.layout.globe.r * 0.6);
await wait(10500);
const resting = fx().gflakes.filter((g) => g.rest).length;
if (resting < 120) problems.push(`the globe's snow had not settled after 10 s: ${resting}/160 resting`);

// the guest plays too
m.setScene('fireside');
location.hash = 'card=' + m.encode();
await wait(200);
C.openEnvelope();
await wait(900);
const v = document.getElementById('vcard'), r = v.getBoundingClientRect();
const L = C.guest.layout;
v.dispatchEvent(new PointerEvent('pointerdown', { clientX: r.left + L.fire.x * r.height, clientY: r.top + (L.fire.y - 0.05) * r.height, pointerId: 7, bubbles: true }));
await wait(200);
if (!(C.guestArt.fx.flare > 0.5)) problems.push('the guest could not stoke the fire');
if (C.guestSide !== 0) problems.push('tapping the fire turned the card instead');
const hint = document.getElementById('vhint').textContent;
if (!/stoke/.test(hint)) problems.push('guest hint: ' + hint);
location.hash = '';
await wait(200);
return JSON.stringify({ pass: !problems.length, detail: (problems.join('; ') || 'every toy answered') + ` | ${seen.join(', ')}; globe settled ${resting}/160; guest hint "${hint}"` });
