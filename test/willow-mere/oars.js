/* The oars on screen row the real boat, and stay out of the way.

   A touch screen gets two oars in the bottom corners and a Back button (body.has-touch).
   This holds them down with real pointer events, as a finger would: both oars row her
   ahead, the left one alone brings her round to the left (anticlockwise on screen) and the
   right one to the right, Back backs her up. A finger on an oar must not also row toward
   that spot on the water, two fingers on the two oars must not count as a twist of the
   view, and a lifted finger must let go. It also checks the oars, the hint and the
   untangle button never overlap, and that holding that button with a finger frees a bird. */
return (async () => {
  const G = window.__mere;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let i = 0; i < 50 && !G.art; i++) await sleep(200);
  document.querySelector('#wm-dialog').hidden = true;
  document.body.classList.add('has-touch');
  window.dispatchEvent(new Event('resize'));
  const S = G.S, problems = [], notes = [];
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const btn = (k) => document.querySelector('.wm-oar.' + k);
  const fire = (el, type, id) => {
    const b = el.getBoundingClientRect();
    el.dispatchEvent(new PointerEvent(type, { clientX: b.left + b.width / 2, clientY: b.top + b.height / 2, pointerId: id, pointerType: 'touch', bubbles: true, isPrimary: id === 11 }));
  };
  const hold = async (which, ms) => {
    which.forEach((k, i) => fire(btn(k), 'pointerdown', 11 + i));
    await sleep(ms);
    which.forEach((k, i) => fire(btn(k), 'pointerup', 11 + i));
  };

  let best = null;
  for (let y = 200; y < G.lake.H - 200; y += 24) for (let x = 200; x < G.lake.W - 200; x += 24) {
    const d = G.sim.sdAt(x, y);
    if (G.lake.reachAt(x, y) && (!best || d > best.d)) best = { x, y, d };
  }
  const park = async () => { G.teleport(best.x, best.y, 0); await sleep(250); };

  const shown = ['left', 'right', 'back'].every((k) => getComputedStyle(btn(k)).display !== 'none');
  if (!shown) problems.push('the oars are not shown on a touch screen');

  const yaw0 = G.yaw;
  await park();
  await hold(['left', 'right'], 1600);
  const fwd = S.boat.x - best.x;
  if (fwd < 40) problems.push(`both oars moved her only ${fwd.toFixed(0)}px forward`);
  if (Math.abs(wrap(G.yaw - yaw0)) > 0.01) problems.push('two thumbs on the oars turned the view');
  notes.push(`both ${fwd.toFixed(0)}px`);

  await park();
  await hold(['left'], 1600);
  const left = wrap(S.boat.a);
  if (!(left < -0.15)) problems.push(`the left oar did not bring her round left (heading ${left.toFixed(2)})`);
  await park();
  await hold(['right'], 1600);
  const right = wrap(S.boat.a);
  if (!(right > 0.15)) problems.push(`the right oar did not bring her round right (heading ${right.toFixed(2)})`);
  notes.push(`left ${left.toFixed(2)} rad, right ${right.toFixed(2)} rad`);

  await park();
  await hold(['back'], 1600);
  const backed = S.boat.x - best.x;
  if (!(backed < -10)) problems.push(`Back did not back her up (${backed.toFixed(0)}px)`);
  notes.push(`back ${backed.toFixed(0)}px`);

  // let go means let go: nothing still held, she drifts to a stop
  await park();
  await sleep(1500);
  const drift = Math.hypot(S.boat.x - best.x, S.boat.y - best.y);
  if (drift > 12) problems.push(`with the oars let go she still moved ${drift.toFixed(0)}px`);
  if (document.querySelector('.wm-oar.held')) problems.push('an oar still looks held after the finger lifted');

  // the untangle button, held with a finger
  const help = document.querySelector('#wm-help');
  const bird = S.tangled.find((t) => t.state === 'tangled');
  G.teleport(bird.x + 40, bird.y, Math.PI);
  await sleep(300);
  if (help.hidden) problems.push('the help button did not show beside a tangled bird');
  const hint = document.querySelector('#wm-hint');
  hint.textContent = 'A long hint, as long as the longest the lake gives, so it wraps onto a second line at phone width.';
  hint.classList.add('show');
  await sleep(500);
  // a hint steps aside while the untangle button is up; otherwise it must not touch it
  const hintSeen = +getComputedStyle(hint).opacity > 0.05;
  const boxes = { help: help.getBoundingClientRect(), left: btn('left').getBoundingClientRect(), right: btn('right').getBoundingClientRect(), back: btn('back').getBoundingClientRect() };
  if (hintSeen) boxes.hint = hint.getBoundingClientRect();
  notes.push(`hint ${hintSeen ? 'shown' : 'stepped aside'} beside the untangle button`);
  const meet = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  const names = Object.keys(boxes);
  for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
    if (meet(boxes[names[i]], boxes[names[j]])) problems.push(`${names[i]} overlaps ${names[j]} at ${innerWidth}x${innerHeight}`);
  }
  fire(help, 'pointerdown', 22);
  await sleep(2900);
  fire(help, 'pointerup', 22);
  if (bird.state !== 'free') problems.push(`holding the button left the ${bird.kind} ${bird.state} at ${(bird.p * 100).toFixed(0)}%`);
  notes.push(`held its button: ${bird.state}`);

  // and with no bird about, the long hint against the oars alone
  await park();
  await sleep(300);
  hint.classList.add('show');
  await sleep(500);
  for (const k of ['left', 'right', 'back']) if (meet(hint.getBoundingClientRect(), btn(k).getBoundingClientRect())) problems.push(`hint overlaps ${k} at ${innerWidth}x${innerHeight}`);

  return JSON.stringify({ pass: !problems.length, detail: (problems.length ? problems.join(' | ') + ' -- ' : '') + notes.join('; ') });
})();
