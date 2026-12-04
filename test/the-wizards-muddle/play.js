/* The real pointer reaches the real study.

   The bot calls the sim's verbs, so the whole input path (telling a tap from a drag, the
   ray from the camera, carrying a thing, letting go, the ping, the zoom) could be dead with
   every Node case green. This dismisses the help card, lets the mess settle, taps bare
   wall (the detector must ping and use a charge), carries a thing off the floor onto a
   bookcase shelf with pointer events (it must come to rest on the shelf and the Put away
   count move), uncovers the riddle's answer and taps it (it must be found), drags the room
   to swing the view, and zooms with the + button and back. Turns alternate, so a find must
   hand over to the player's turn by itself, with the owl's eyes covered: a tap on a thing,
   a description typed into the dialog, the owl's guess, and then the owl's next riddle. */
return (async () => { try {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const G = window.__study, problems = [], notes = [];
  for (let i = 0; i < 40 && !G.ready(); i++) await sleep(100);
  const ok = document.querySelector('#cs-ok'); if (ok) ok.click();
  G.settle(12);
  await sleep(100);
  const { surfaceAt, BODY } = await import('/the-wizards-muddle/sim.js');
  const c = document.querySelector('#cs-room');
  // the events below go straight to the canvas, so first check a real pointer would reach it:
  // the middle of the room, and just above the footer, must be the canvas itself
  for (const [fx, fy] of [[0.5, 0.5], [0.3, 0.8]]) {
    const el = document.elementFromPoint(innerWidth * fx, innerHeight * fy);
    if (el !== c) problems.push(`a pointer at (${fx}, ${fy}) of the window lands on ${el ? el.tagName + '.' + el.className : 'nothing'}, not the room`);
  }
  const ev = (t, x, y, id = 1) => c.dispatchEvent(new PointerEvent(t, { clientX: x, clientY: y, pointerId: id, bubbles: true, pointerType: 'mouse', isPrimary: true, button: 0 }));
  const scr = (p) => G.toScreen(p.x ?? p[0], p.y ?? p[1], p.z ?? p[2]);
  const tapAt = async (p) => { ev('pointerdown', p.x, p.y); await sleep(20); ev('pointerup', p.x, p.y); await sleep(40); };
  const dragFrom = async (a, b) => {
    ev('pointerdown', a.x, a.y);
    for (let i = 1; i <= 16; i++) { ev('pointermove', a.x + (b.x - a.x) * i / 16, a.y + (b.y - a.y) * i / 16); await sleep(25); }
    await sleep(250);
    ev('pointerup', b.x, b.y);
  };
  const waitStill = async () => { for (let i = 0; i < 80 && !G.study.still(); i++) await sleep(100); };
  // a screen point that shows a thing on top: its middle, or round about it
  const showing = (kind) => {
    const m = G.study.centre(kind), r = Math.max(BODY[kind].w, BODY[kind].h) * 0.3;
    for (const [dx, dy] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) { const p = scr([m.x + dx, m.y + dy, m.z]); if (G.pickAt(p.x, p.y).kind === kind) return p; }
    return null;
  };
  const S = G.S;

  // a ping on bare wall, away from everything
  const before = S.charge;
  let spot = null;
  for (const at of [[-2.4, 5.2, -2.95], [2.5, 5.6, -2.95], [0, 6.4, -2.95], [-0.5, 2.6, -2.95]]) { const p = scr(at); const h = G.pickAt(p.x, p.y); if (h.point && !h.kind) { spot = p; break; } }
  await tapAt(spot);
  if (!(S.charge < before - 0.5)) problems.push(`a tap on the wall did not ping (charge ${before.toFixed(2)} -> ${S.charge.toFixed(2)})`);

  // carry a thing off the floor onto a shelf of the right bookcase
  const n0 = G.study.putAway();
  let carried = null;
  const cur0 = G.study.cur && G.study.cur.kind;
  for (const it of S.items) {
    if (surfaceAt(it.p) || it.kind === cur0 || BODY[it.kind].h > 0.5) continue;
    const a = showing(it.kind);
    if (!a) continue;
    // over a clear bit of a right-hand shelf, as a player would pick
    let goal = scr([4.3, 2.35, -2.55]);
    search: for (const y of [2.05, 3.15, 0.95]) for (let x = 3.6; x < 5.6; x += 0.15) {
      const p = scr([x, y + 0.25, -2.45]), h = G.pickAt(p.x, p.y);
      if (h.point && !h.kind && Math.abs(h.point.y - y) < 0.3) { goal = p; break search; }
    }
    await dragFrom(a, goal);
    carried = it.kind;
    break;
  }
  await sleep(200); await waitStill(); await sleep(300);
  const on = surfaceAt(G.study.byKind(carried).p);
  if (!on) problems.push(`carried the ${carried} to a shelf and it came to rest on the floor at ${G.study.byKind(carried).p.map((v) => v.toFixed(2))}`);
  const shown = document.querySelector('#cs-tidy').textContent;
  // (carrying it can knock something else off a shelf, so the count is checked against the room, not n0 + 1)
  if (!shown.startsWith(String(G.study.putAway()) + ' ')) problems.push(`Put away shows "${shown}" with ${G.study.putAway()} put away`);
  notes.push(`carried the ${carried} onto ${on ? on.id : 'the floor'}; put away ${n0} -> ${shown}`);

  // uncover the answer, then tap it
  const cur = G.study.cur.kind;
  let digs = 0;
  for (let g = 0; g < 12 && !showing(cur); g++) {
    const m = G.study.centre(cur), h = G.pickAt(...Object.values(scr(m)).slice(0, 2));
    const top = h.kind && h.kind !== cur ? h.kind : null;
    if (top && showing(top)) await dragFrom(showing(top), scr([-4 + g * 0.7, 0.3, 2.3]));
    else G.study.place(top || cur, top ? -4 + g * 0.7 : 0, 0.6, top ? 2.3 : 1.8);    // out of sight from the front: a player would swing round
    digs++;
    await sleep(200); await waitStill();
  }
  const pa = showing(cur);
  if (!pa) problems.push(`the ${cur} never came into view`);
  else await tapAt(pa);
  if (S.hunt.done.length !== 1) problems.push(`tapping the ${cur} did not find it`);
  notes.push(`found ${cur} after moving ${digs} things`);
  await sleep(1900);
  if (G.mode !== 'pick' || G.study.cur) problems.push(`a find did not hand over to your turn (mode ${G.mode}, riddle ${G.study.cur && G.study.cur.kind})`);
  if (!document.querySelector('#cs-owl').classList.contains('hide')) problems.push('the owl did not cover its eyes on your turn');

  // swing the room by dragging bare wall, zoom in and back out with the buttons
  const yaw0 = G.cam.yaw, w = scr([0, 6.5, -2.95]);
  await dragFrom(w, { x: w.x - 150, y: w.y + 40 });
  if (Math.abs(G.cam.yaw - yaw0) < 0.2) problems.push(`dragging the wall did not swing the view (yaw ${yaw0} -> ${G.cam.yaw.toFixed(2)})`);
  const d0 = G.cam.dist0;
  document.querySelector('#cs-zin').click();
  const zin = G.cam.dist;
  document.querySelector('#cs-zhome').click();
  if (!(zin < d0 * 0.8) || Math.abs(G.cam.dist - d0) > 0.01 || G.cam.yaw !== 0) problems.push(`zoom went ${d0.toFixed(1)} -> ${zin.toFixed(1)} -> ${G.cam.dist.toFixed(1)}, yaw ${G.cam.yaw}`);
  await sleep(100);

  // your turn: pick, describe, the owl guesses
  G.study.place('hourglass', 0.3, 0.6, 2.0); await sleep(100); await waitStill(); await sleep(100);
  const hp = showing('hourglass');
  if (!hp) problems.push('the hourglass, put at the front, cannot be seen');
  else await tapAt(hp);
  const input = document.querySelector('#cs-desc');
  if (!input) problems.push('no description box after picking a thing');
  else {
    input.value = 'it keeps time with sand in glass';
    document.querySelector('#cs-spyform').requestSubmit();
    for (let i = 0; i < 80 && G.mode !== 'hunt'; i++) await sleep(100);
    if (S.owl.owl + S.owl.you !== 1) problems.push(`the round was not scored (${JSON.stringify(S.owl)})`);
    else notes.push(S.owl.owl ? 'the owl guessed the hourglass' : 'the owl missed the hourglass');
    if (!S.owl.owl) problems.push('the owl could not guess "keeps time with sand in glass"');
    if (!G.study.cur) problems.push('the owl did not set its next riddle after your turn');
    else notes.push(`then the owl spied the ${G.study.cur.kind}`);
    if (document.querySelector('#cs-owl').classList.contains('hide')) problems.push('the owl kept its eyes covered after your turn');
  }
  return JSON.stringify({ pass: !problems.length, detail: (problems.length ? problems.join(' | ') + ' -- ' : '') + notes.join('; ') });
  } catch (e) { return JSON.stringify({ pass: false, detail: 'threw: ' + e.message + ' ' + (e.stack || '').split(String.fromCharCode(10))[1] }); }
})();
