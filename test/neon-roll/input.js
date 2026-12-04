/* The one button has to reach the ball, and every run has to end and restart.

   mechanic.js drives the ball through the debug handle's hold(), which skips the
   key and pointer listeners entirely — so a renamed element, a swallowed keydown
   or a modal that never lets go would leave the game unplayable with every other
   case green. This presses real keys and pointers:

   1. From the menu, Space starts a run and holds; releasing lets go.
   2. A pointer press and release on the stage does the same.
   3. Nothing gets through while How to play is open, and opening it pauses.
   4. Endless: a ball the blackout draws level with is caught, the results card
      comes up, the best is saved, and a press restarts only once the card has
      been up long enough not to eat the press that ended the run.
   5. Air Time: an open-ended run with live, persistent records and a Quit button.
   6. The gold rail rolls the same way on its top and underside.
   7. R restarts a run from anywhere, fresh.
   8. The ball always rolls on: dropped dead still at the foot of a climb, it
      climbs out by itself.
   9. Should a run ever stop covering ground anyway, a restart is offered,
      and taken away again once it moves on.
  10. P pauses and P resumes.
  11. The landing ring (where you land if you let go now) never jumps on a press
      or a release, and slides back towards the diamond while you hold. */
return (async () => {
  const N = window.__neonRoll;
  const S = () => N.state;
  const problems = [], notes = [];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code === 'Space' ? ' ' : code, bubbles: true, cancelable: true }));
  const stage = document.getElementById('stage');
  const panel = document.getElementById('panel');
  const ptr = (type) => (type === 'pointerdown' ? stage : window).dispatchEvent(new PointerEvent(type, { pointerId: 7, button: 0, bubbles: true, cancelable: true }));

  localStorage.removeItem('neon-roll-save-v1');
  N.setMode('endless');
  if (S().phase !== 'menu' || panel.hidden) problems.push(`page did not open on the menu (phase ${S().phase})`);

  // 1. keyboard
  key('Space', true);
  if (S().phase !== 'run') problems.push(`Space did not start a run (phase ${S().phase})`);
  if (!S().held) problems.push('Space down did not hold');
  if (!panel.hidden) problems.push('the card stayed up over the run');
  key('Space', false);
  if (S().held) problems.push('Space up did not let go');

  // 2. pointer
  ptr('pointerdown');
  if (!S().held) problems.push('a pointer press on the stage did not hold');
  ptr('pointerup');
  if (S().held) problems.push('pointer up did not let go');

  // 3. help pauses and swallows the button
  document.getElementById('btn-help').click();
  if (S().phase !== 'paused') problems.push(`opening How to play did not pause (phase ${S().phase})`);
  key('Space', true);
  if (S().held || S().phase !== 'paused') problems.push('Space got through the How to play dialog');
  key('Space', false);
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
  if (!document.getElementById('help').hidden) problems.push('Escape did not close How to play');
  key('Space', true); key('Space', false);
  if (S().phase !== 'run') problems.push(`a press did not resume after the dialog (phase ${S().phase})`);

  // 4. endless ends, saves, and restarts
  N.freeze(true);
  N.hold(false);
  // roll a little way so there is a score to save, then let the blackout draw level
  N.step(3);
  S().chaseX = S().ball.x + 50;
  let t = 3;
  while (S().phase === 'run' && t < 10) { N.step(0.1); t += 0.1; }
  if (S().phase !== 'over' || S().overReason !== 'caught') problems.push(`the blackout drew level and did not catch the ball (phase ${S().phase}, reason ${S().overReason})`);
  else notes.push(`caught at ${Math.floor(S().dist)} m`);
  if (panel.hidden) problems.push('no results card after the run');
  const saved = JSON.parse(localStorage.getItem('neon-roll-save-v1') || 'null');
  if (!saved || !(saved.best.endless.score > 0)) problems.push(`best score was not saved (${JSON.stringify(saved && saved.best)})`);
  N.freeze(false);
  key('Space', true); key('Space', false);
  if (S().phase !== 'over') problems.push('a press straight after the run ended restarted it');
  // the card settles on frame time (overT > 0.7), which runs slow on a busy machine: wait for it
  for (let w = 0; w < 50 && !(S().overT > 0.7); w++) await sleep(100);
  key('Space', true);
  if (S().phase !== 'run') problems.push(`a press after the card settled did not restart (phase ${S().phase})`);
  else if (S().dist > 5) problems.push(`the restart kept the old run (${Math.floor(S().dist)} m)`);
  key('Space', false);

  // 6. R restarts from anywhere, mid-run, with a fresh run
  N.freeze(true);
  N.start('endless', { seed: 99 });
  N.step(6);
  const far = S().dist;
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR', key: 'r', bubbles: true, cancelable: true }));
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyR', key: 'r', bubbles: true }));
  if (S().phase !== 'run' || S().dist > 1 || S().t > 0) problems.push(`R did not restart (phase ${S().phase}, ${Math.floor(S().dist)} m of ${Math.floor(far)})`);
  else notes.push(`R restarted a run at ${Math.floor(far)} m`);

  // 7. the ball always rolls on: dropped dead still at the foot of a climb, it climbs out
  const T = N.track, o = { y: 0, dy: 0, ddy: 0 };
  const y0 = (s) => { s.f(s.x0, o); return o.y; };
  T.extend(S().ball.x + 40000);
  const valley = T.segs.find((s) => (s.kind === 'roll' || s.kind === 'ramp') && s.x0 > 1500 && s.yEnd - y0(s) > 80);
  if (!valley) problems.push('no climb to test on');
  else {
    const b = S().ball;
    Object.assign(b, { on: true, x: valley.x0 + 1, s: 0, air: 0 });
    b.y = N.ground(b.x).y;
    S().chaseX = b.x - 1e5;
    for (let i = 0; i < 80 && b.x < valley.x1 + 50; i++) { S().chaseX = b.x - 1e5; N.step(0.5); }
    if (!(b.x > valley.x1)) problems.push(`a stopped ball did not roll on up a ${Math.round(valley.yEnd - y0(valley))}px climb`);
    else notes.push(`a stopped ball rolled up a ${Math.round(valley.yEnd - y0(valley))}px climb unaided`);

    // 8. and should a run ever stop covering ground, it is offered a restart, which goes away after
    const hold = b.x;
    for (let i = 0; i < 12; i++) { Object.assign(b, { x: hold, s: 0, on: true }); b.y = N.ground(hold).y; S().chaseX = hold - 1e5; N.step(0.5); }
    await sleep(60);
    if (document.getElementById('btn-stage-restart').hidden) problems.push(`no restart offered after ${S().noProgT.toFixed(1)}s without progress`);
    for (let i = 0; i < 8; i++) { S().chaseX = b.x - 1e5; N.step(0.5); }
    await sleep(60);
    if (!document.getElementById('btn-stage-restart').hidden) problems.push('the restart offer stayed up after the ball got going again');
  }
  N.freeze(false);

  // 5. air time: open-ended, with separate live distance, height and air-time records
  N.freeze(true);
  N.start('airtime');
  N.hold(false);
  let t5 = 0;
  while (S().phase === 'run' && t5 < 200) { N.step(0.25); t5 += 0.25; }
  if (S().phase !== 'run') problems.push(`air time ended unexpectedly (phase ${S().phase}, reason ${S().overReason})`);
  else if (typeof S().maxHeight !== 'number' || typeof S().dist !== 'number') problems.push('air time did not expose height and distance records');
  else notes.push(`air time open-ended: ${S().airSec.toFixed(1)}s air, ${S().maxHeight.toFixed(1)}m height, ${Math.floor(S().dist)}m distance`);
  document.getElementById('btn-quit').click();
  const runSave = JSON.parse(localStorage.getItem('neon-roll-save-v1') || 'null');
  if (S().phase !== 'over' || S().overReason !== 'quit') problems.push('Quit did not end the run on request');
  if (!runSave || !(runSave.best.airtime.dist > 0) || !(runSave.best.airtime.height > 0) || !(runSave.best.airtime.air > 0)) {
    problems.push('Quit did not preserve the live Air Time records');
  }
  if (document.getElementById('panel-title').textContent !== 'Run saved') problems.push('Quit did not show a saved-run result');
  N.freeze(false);

  // 6. Higher rails appear as the player reaches new heights and remain rideable.
  N.start('airtime', { seed: 792 });
  N.freeze(true);
  const highBall = S().ball, highX = 1200, highGround = N.ground(highX);
  highBall.on = false;
  highBall.x = highX;
  highBall.y = highGround.y + N.constants.UPPER_FIRST_UNLOCK + 100;
  highBall.vx = 900;
  highBall.vy = 0;
  highBall.air = 0.5;
  N.step(N.constants.STEP);
  if (S().upperLines < 2) problems.push('jumping above the gold rail did not add another line');
  else {
    const highRailY = N.track.upperAt(highBall.x, 1);
    if (highRailY == null) problems.push('the newly added line was missing at the player');
    else {
      highBall.y = highRailY + N.constants.R;
      highBall.vx = 900;
      highBall.vy = 0;
      S().upperCooldown = 0;
      N.step(N.constants.STEP);
      if (!S().upperOn || S().upperIndex !== 1) problems.push('the newly added line could not catch the player');
    }
  }
  N.freeze(false);

  // 7. The gold rail catches from underneath, not from its top.
  const checkRailContact = (side) => {
    N.start('airtime', { seed: 792 });
    N.freeze(true);
    const b = S().ball;
    let railY = null, x = 0, found = false;
    for (; x < 20000; x += 20) {
      railY = N.track.upperAt(x);
      if (railY == null) continue;
      const curvature = (N.track.upperY(x + 8) - 2 * railY + N.track.upperY(x - 8)) / 64;
      const slope = (N.track.upperY(x + 8) - N.track.upperY(x - 8)) / 16;
      // near level: from underneath only a glancing touch is caught (a steeper rise bounces off)
      if (side * curvature >= 0 && Math.abs(slope) < 0.2 && N.track.upperAt(x + 80) != null) { found = true; break; }
    }
    if (!found) {
      problems.push(`gold rail has no available point for side ${side} contact`);
      return;
    }
    b.on = false;
    b.x = x;
    b.y = railY + side * N.constants.R;
    b.vx = 1000;
    b.vy = 0;
    b.offx = 12;
    b.offy = 12;
    S().upperCooldown = 0;
    N.step(N.constants.STEP);
    if (!S().upperOn || S().upperSide !== side || b.offx !== 0 || b.offy !== 0) {
      problems.push(`gold rail side ${side} did not attach cleanly (side ${S().upperSide}, offset ${b.offx},${b.offy})`);
      return;
    }
    b.s = 2800;
    N.step(N.constants.STEP);
    if (!S().upperOn) problems.push(`gold rail side ${side} did not stay attached while rolling`);
    else if (Math.abs(b.s - 2800) < 1) problems.push(`gold rail side ${side} did not use rolling speed physics`);
    const gap = N.track.upperGaps.find((part) => part.x0 > b.x + 50);
    if (!gap) problems.push(`gold rail side ${side} had no upcoming gap to test`);
    else {
      b.x = gap.x0 - 0.02;
      b.y = N.track.upperY(b.x) + side * N.constants.R;
      b.s = 10;
      b.vx = 10;
      b.vy = 0;
      S().upperOn = true;
      S().upperSide = side;
      S().upperCooldown = 0;
      N.step(N.constants.STEP);
      if (S().upperOn) problems.push(`gold rail side ${side} failed to release at a gap`);
    }
  };
  checkRailContact(1);
  checkRailContact(-1);
  N.start('airtime', { seed: 792 });
  N.freeze(true);
  S().held = false;
  S().streak = 0;
  let stickyX = null, stickyShape = null, stickyC = 0, stickyCurvature = 0;
  for (let x = 0; x < 20000; x += 20) {
    if (N.track.upperAt(x) == null || N.track.upperAt(x + 80) == null) continue;
    const shape = N.track.upperShape(x, {});
    const c = 1 / Math.sqrt(1 + shape.dy * shape.dy);
    const undersideCurvature = -shape.ddy * c * c * c;
    if (undersideCurvature >= 0) continue;
    const gripNeededAt2800 = 2800 * 2800 / (N.constants.AIR_G * c / -undersideCurvature);
    if (gripNeededAt2800 < N.constants.CEILING_STICKINESS * 0.85
      || gripNeededAt2800 > N.constants.CEILING_STICKINESS * 0.95) continue;
    stickyX = x;
    stickyShape = shape;
    stickyC = c;
    stickyCurvature = undersideCurvature;
    break;
  }
  if (stickyX == null) problems.push('no curved gold-rail section for ceiling-stickiness test');
  else {
    const ceilingStays = (factor, distance) => {
      N.start('airtime', { seed: 792 });
      N.freeze(true);
      const b = S().ball;
      const speed = Math.sqrt(N.constants.AIR_G * stickyC / -stickyCurvature * factor);
      b.on = false;
      b.x = stickyX;
      b.y = stickyShape.y - N.constants.R;
      b.s = speed;
      b.vx = speed * stickyC;
      b.vy = speed * stickyShape.dy * stickyC;
      b.offx = 0;
      b.offy = 0;
      S().upperOn = true;
      S().upperSide = -1;
      S().upperCooldown = 0;
      S().ceilingGlideDistance = distance;
      S().landT = S().t - 1;
      N.step(N.constants.STEP);
      return S().upperOn;
    };
    const strongGrip = N.constants.CEILING_STICKINESS;
    if (!ceilingStays(strongGrip * 0.9, 0)) problems.push('ceiling glide released before its extra grip began');
    else if (S().ceilingGlideDistance <= 0) problems.push('ceiling glide distance did not accumulate');
    const fadeMidpoint = N.constants.CEILING_GLIDE_HOLD + N.constants.CEILING_GLIDE_FADE / 2;
    const fadeEnd = N.constants.CEILING_GLIDE_HOLD + N.constants.CEILING_GLIDE_FADE;
    if (!ceilingStays(strongGrip * 0.9, N.constants.CEILING_GLIDE_HOLD)) problems.push('ceiling glide lost its extra grip before the half-wave hold ended');
    if (ceilingStays(strongGrip * 0.9, fadeMidpoint)) problems.push('ceiling glide grip did not weaken halfway through its fade');
    if (!ceilingStays(strongGrip * 0.4, fadeMidpoint)) problems.push('ceiling glide did not retain some grip during its fade');
    if (ceilingStays(strongGrip * 0.4, fadeEnd)) problems.push('ceiling glide grip did not return to normal after its fade');
  }
  N.start('airtime', { seed: 792 });
  N.freeze(true);
  const bGuide = S().ball;
  let guideX = 0, guideY = null, guideFound = false;
  for (; guideX < 20000; guideX += 20) {
    guideY = N.track.upperAt(guideX);
    const slope = (N.track.upperY(guideX + 8) - N.track.upperY(guideX - 8)) / 16;
    const crossesGap = N.track.upperGaps.some((gap) => gap.x0 <= guideX + 200 && gap.x1 >= guideX);
    if (guideY != null && Math.abs(slope) < 0.12 && !crossesGap) { guideFound = true; break; }
  }
  if (!guideFound) problems.push('no clear gold-rail section for guide prediction');
  else {
    bGuide.on = false;
    bGuide.x = guideX;
    bGuide.y = guideY + N.constants.R + 20;
    bGuide.vx = 1000;
    bGuide.vy = -500;
    S().upperCooldown = 0;
    const target = N.predictLanding(false);
    if (!target || !target.upper) problems.push('landing guide did not target the gold rail from above');
    else if (Math.abs(target.y - N.track.upperAt(target.x)) > 0.1) problems.push('gold-rail guide circle was not on the top line');
  }
  N.freeze(false);

  // 10. P pauses and P resumes
  N.start('endless', { seed: 5 });
  const pk = () => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP', key: 'p', bubbles: true, cancelable: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyP', key: 'p', bubbles: true })); };
  pk();
  if (S().phase !== 'paused') problems.push(`P did not pause (phase ${S().phase})`);
  pk();
  if (S().phase !== 'run') problems.push(`P did not resume (phase ${S().phase})`);

  // 10. the ring (let go now) never jumps on a press or a release, and slides steadily back
  //     towards the diamond (hold on) while held — Amber saw one marker leap both ways
  N.freeze(true);
  N.start('endless', { seed: 11, noChase: true });
  for (let i = 0; i < 3000 && !(!S().ball.on && S().ball.air > 0.3); i++) N.step(1 / 60);
  const ringX = () => N.predictLanding(false).x;
  const r0 = ringX();
  key('Space', true);
  const r1 = ringX(), dive = N.predictLanding(true).x;
  let steps = 0, prev = r1, jumps = 0;
  while (!S().ball.on && steps < 30) { N.step(1 / 60); const r = ringX(); if (Math.abs(r - prev) > 150) jumps++; prev = r; steps++; }
  const before = ringX();
  key('Space', false);
  const after = ringX();
  if (Math.abs(r1 - r0) > 1) problems.push(`the ring jumped ${Math.round(r1 - r0)}px on a press`);
  if (Math.abs(after - before) > 1) problems.push(`the ring jumped ${Math.round(after - before)}px on a release`);
  if (jumps) problems.push(`the ring jumped ${jumps} times while held`);
  if (!(dive < r0)) problems.push(`the diamond (hold on) is not nearer than the ring (${Math.round(dive)} vs ${Math.round(r0)})`);
  else notes.push(`holding slid the ring ${Math.round(r0 - prev)}px back towards the diamond`);
  N.freeze(false);
  N.freeze(false);
  N.setMode('endless');

  return JSON.stringify({ pass: problems.length === 0, detail: `${problems.join('; ') || 'ok'} | ${notes.join('; ')}` });
})();
