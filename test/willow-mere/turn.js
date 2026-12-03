/* Turning the view: a middle-button drag turns the camera round the boat, the turn is
   remembered, and once turned, a held pointer still rows her toward where it is on screen
   (the pointer goes through the camera, so "below the boat" is now a different way). */
return (async () => {
  const G = window.__mere;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let i = 0; i < 50 && !G.art; i++) await sleep(200);
  document.querySelector('#wm-dialog').hidden = true;
  const S = G.S, problems = [], notes = [];
  const c = document.querySelector('#wm-lake');
  const ev = (type, x, y, o = {}) => c.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 9, bubbles: true, isPrimary: true, pointerType: 'mouse', ...o }));
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  let best = null;
  for (let y = 200; y < G.lake.H - 200; y += 24) for (let x = 200; x < G.lake.W - 200; x += 24) {
    const d = G.sim.sdAt(x, y);
    if (G.lake.reachAt(x, y) && (!best || d > best.d)) best = { x, y, d };
  }
  G.setYaw(0);
  G.teleport(best.x, best.y, 0);
  await sleep(300);

  // a middle-button drag 260px to the right
  const x0 = innerWidth / 2, y0 = innerHeight / 2;
  ev('pointerdown', x0, y0, { button: 1, buttons: 4 });
  for (let i = 1; i <= 13; i++) { ev('pointermove', x0 + i * 20, y0, { buttons: 4 }); await sleep(16); }
  ev('pointerup', x0 + 260, y0, { button: 1 });
  const yaw = G.yaw, moved = Math.hypot(S.boat.vx, S.boat.vy);
  if (Math.abs(yaw) < 1) problems.push(`the drag turned the view only ${yaw.toFixed(2)} rad`);
  if (moved > 5) problems.push(`the middle button rowed the boat (${moved.toFixed(0)} px/s)`);
  const kept = JSON.parse(localStorage.getItem('willow-mere-camera-yaw'));
  if (Math.abs(kept - yaw) > 0.01) problems.push(`the turn was not remembered (${kept})`);
  notes.push(`drag turned the view ${yaw.toFixed(2)} rad, kept ${kept}`);

  // turned a quarter round, a pointer held below the boat on screen is no longer south of her
  G.setYaw(Math.PI / 2);
  G.teleport(best.x, best.y, Math.PI / 2);   // facing south, so she has to come round to it
  await sleep(500);
  const at = G.toScreen(S.boat.x, S.boat.y), r = c.getBoundingClientRect();
  const target = { x: r.left + at.x, y: r.top + at.y + 160 };
  const aim = G.toWorld(target.x - r.left, target.y - r.top), want = Math.atan2(aim.y - best.y, aim.x - best.x);
  ev('pointerdown', target.x, target.y, { button: 0, buttons: 1, pointerId: 7 });
  for (let i = 0; i < 14; i++) { await sleep(200); ev('pointermove', target.x, target.y, { buttons: 1, pointerId: 7 }); }
  ev('pointerup', target.x, target.y, { button: 0, pointerId: 7 });
  const off = Math.abs(wrap(S.boat.a - want)), went = Math.hypot(S.boat.x - best.x, S.boat.y - best.y);
  if (off > 0.6 || went < 10) problems.push(`turned view: she heads ${S.boat.a.toFixed(2)} for a pointer at ${want.toFixed(2)}, moved ${went.toFixed(0)}px`);
  notes.push(`turned view: pointer at ${want.toFixed(2)} rad, she heads ${wrap(S.boat.a).toFixed(2)}, ${went.toFixed(0)}px`);
  G.setYaw(0); localStorage.removeItem('willow-mere-camera-yaw');

  return JSON.stringify({ pass: !problems.length, detail: (problems.length ? problems.join(' | ') + ' -- ' : '') + notes.join('; ') });
})();
