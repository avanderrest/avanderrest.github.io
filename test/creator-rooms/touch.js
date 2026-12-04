/* A finger and a pen. A finger's first tap only shows a room and the second puts it down;
   Move by finger lifts a building, shows where it would land, and only a second tap there
   drops it; the walk pill drops its "E ·" on a touch screen; a pen's tip turns the plate
   (OrbitControls reads it as a left mouse button) while a real mouse's left button still
   does nothing to the camera. */
const R = window.__rooms;
const problems = [];
const KEY = 'creator-rooms-save-v1';
const root = document.documentElement;
const hadTouch = root.classList.contains('has-touch');

return (() => {
  localStorage.removeItem(KEY);
  root.classList.add('has-touch');
  try {
    R.sim.load([]);
    R.setMode('build');
    R.draw();

    // a finger: tap once to see, again to place
    R.pick('corridor');
    R.tapCell(4, 4);
    const afterOne = R.sim.pieces.length;
    R.tapCell(4, 4);
    const afterTwo = R.sim.pieces.length;
    if (afterOne !== 0 || afterTwo !== 1) problems.push(`first tap placed ${afterOne}, second ${afterTwo}`);

    // Move by finger: lift, preview, confirm
    R.setTool('shift');
    R.tapCell(4, 4);
    const lifted = !!R.ui.shift;
    R.tapCell(8, 7);
    const stillAt = R.sim.pieces[0] && R.sim.pieces[0].x;
    R.tapCell(8, 7);
    const movedTo = R.sim.pieces[0] && R.sim.pieces[0].x;
    if (!lifted) problems.push('a tap did not lift the building');
    if (stillAt !== 4) problems.push(`one tap dropped the building at x ${stillAt}`);
    if (movedTo === 4) problems.push('a second tap did not drop the building');
    R.setTool('place');

    // the pill on a touch screen
    R.setTool('npc'); R.ui.npc = 'maid'; R.tapCell(8, 7, true);
    R.draw(); R.step(0.1); R.draw();
    let pill = '';
    if (R.playAs(0)) { R.step(0.1); pill = document.getElementById('lr-prompt').textContent; }
    if (/^E\b/.test(pill)) problems.push(`the pill still says "${pill}"`);
    R.setMode('build');

    // a pen's tip turns the plate; a mouse's left button does not
    const canvas = document.getElementById('screen');
    // synthetic pointers have no live pointer to capture: let OrbitControls try quietly
    canvas.setPointerCapture = () => {}; canvas.releasePointerCapture = () => {};
    const press = (pointerType) => {
      canvas.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 7, pointerType, button: 0, buttons: 1, clientX: 300, clientY: 300, bubbles: true }));
      const left = R.three.controls.mouseButtons.LEFT;
      canvas.dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, pointerType, button: 0, clientX: 300, clientY: 300, bubbles: true }));
      return left;
    };
    const pen = press('pen'), mouse = press('mouse');
    if (pen == null) problems.push('a pen tip does not turn the plate');
    if (mouse != null) problems.push('a mouse left button now turns the plate');
    delete canvas.setPointerCapture; delete canvas.releasePointerCapture;

    R.sim.load([]);
    return JSON.stringify({
      pass: !problems.length,
      detail: problems.length ? problems.join('; ')
        : `taps placed ${afterOne} then ${afterTwo}; moved x 4 -> ${stillAt} -> ${movedTo}; pill "${pill}"; pen LEFT=${pen}, mouse LEFT=${mouse}`,
    });
  } finally {
    if (!hadTouch) root.classList.remove('has-touch');
    localStorage.removeItem(KEY);
  }
})();
