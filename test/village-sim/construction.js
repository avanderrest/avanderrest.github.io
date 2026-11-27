// The real foundation, object picker and villagers' job menu remain connected to the sim.
const G = window.__village;
if (!G) return JSON.stringify({ pass: false, detail: 'no village debug handle' });
G.start(1234);
const w = G.w;
const problems = [];
if (w.KINDS.depot || w.P.some((p) => p && p.kind === 'depot')) problems.push('Lane End still exists in the starting village');
if ([...document.querySelectorAll('#villagers option')].some((option) => option.textContent.includes('Porter'))) problems.push('the roster still offers a Porter job');
const click = (selector) => {
  const b = document.querySelector(selector);
  if (!b) throw new Error('missing ' + selector);
  b.click();
};
function tapTile(c, pointerId) {
  const screen = document.querySelector('#screen');
  const rect = screen.getBoundingClientRect();
  const x = (w.cx(c) + 0.5) * 24, y = (w.cy(c) + 0.5) * 24;
  G.cam.x = x - rect.width / 2 / G.cam.z;
  G.cam.y = y - rect.height / 2 / G.cam.z;
  const setPointerCapture = screen.setPointerCapture;
  screen.setPointerCapture = () => {};
  const pointer = {
    bubbles: true, cancelable: true, pointerId, pointerType: 'mouse', button: 0,
    clientX: rect.left + (x - G.cam.x) * G.cam.z,
    clientY: rect.top + (y - G.cam.y) * G.cam.z,
  };
  screen.dispatchEvent(new PointerEvent('pointerdown', pointer));
  screen.dispatchEvent(new PointerEvent('pointerup', pointer));
  screen.setPointerCapture = setPointerCapture;
}

let foundation = null;
for (let y = 2; y < w.MH - 4 && !foundation; y++) for (let x = 1; x < w.MW - 4; x++) {
  if (w.whyNot('foundation', x, y, 4, 5)) continue;
  if (!w.build('foundation', x, y, 4, 5)) { foundation = w.P[w.P.length - 1]; break; }
}
if (!foundation) return JSON.stringify({ pass: false, detail: 'could not lay a foundation' });
const emptyFloor = w.inner(foundation)[0];
if (w.objectWhy('bed', w.cx(emptyFloor), w.cy(emptyFloor)) !== 'Assign this foundation a room type before adding objects') {
  problems.push('an unassigned foundation did not explain that it needs a room type before furnishing');
}
G.select({ p: foundation.id });
if (!document.querySelector('#card [data-act="assign"][data-kind="grocer"]')) problems.push('foundation has no room-use buttons');
click('#card [data-act="assign"][data-kind="grocer"]');
if (foundation.kind !== 'grocer' || !foundation.custom) problems.push('assigning the room did not change its use');

let secondFoundation = null;
for (let y = 2; y < w.MH - 4 && !secondFoundation; y++) for (let x = 1; x < w.MW - 4; x++) {
  if (w.whyNot('foundation', x, y, 4, 4)) continue;
  if (!w.build('foundation', x, y, 4, 4)) { secondFoundation = w.P[w.P.length - 1]; break; }
}
if (!secondFoundation) problems.push('could not build a second foundation for toolbar assignment');
else {
  const screen = document.querySelector('#screen');
  const rect = screen.getBoundingClientRect();
  const c = w.inner(secondFoundation)[0];
  G.cam.x = w.cx(c) * 24 - rect.width / 2 / G.cam.z;
  G.cam.y = w.cy(c) * 24 - rect.height / 2 / G.cam.z;
  const setPointerCapture = screen.setPointerCapture;
  screen.setPointerCapture = () => {};
  for (const kind of ['cottage', 'grocer', 'bakery', 'tearoom', 'pub']) {
    if (document.querySelector('.tool[data-tool="' + kind + '"]')) problems.push(kind + ' still appears as a room shortcut');
  }
  click('.tool[data-tool="rooms"]');
  if (document.querySelector('#room-picker').hidden) problems.push('Rooms button did not open its picker');
  if (!document.querySelector('#room-picker [data-room-kind="grocer"]')) problems.push('Grocer is missing from the room-type picker');
  for (const kind of ['bakery', 'tearoom', 'pub']) {
    if (!document.querySelector('#room-picker [data-room-kind="' + kind + '"]')) problems.push(kind + ' is missing from the room-type picker');
  }
  click('#room-picker [data-room-kind="cottage"]');
  if (G.tool !== 'assign') problems.push('choosing a room type did not activate assignment mode');
  const clientX = rect.left + (w.cx(c) * 24 + 12 - G.cam.x) * G.cam.z;
  const clientY = rect.top + (w.cy(c) * 24 + 12 - G.cam.y) * G.cam.z;
  const pointer = { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'mouse', button: 0, clientX, clientY };
  screen.dispatchEvent(new PointerEvent('pointerdown', pointer));
  screen.dispatchEvent(new PointerEvent('pointerup', pointer));
  if (secondFoundation.kind !== 'cottage' || !secondFoundation.custom) problems.push('choosing a room type and tapping a foundation did not assign it');

  let allotmentStart = null;
  for (let y = 2; y < w.MH - 5 && !allotmentStart; y++) for (let x = 1; x < w.MW - 5; x++) {
    if (!w.whyNot('allotment', x, y, 5, 5)) { allotmentStart = { x, y }; break; }
  }
  if (!allotmentStart) problems.push('could not find space for the allotment drag');
  else {
    G.cam.x = (allotmentStart.x + 2.5) * 24 - rect.width / 2 / G.cam.z;
    G.cam.y = (allotmentStart.y + 2.5) * 24 - rect.height / 2 / G.cam.z;
    click('.tool[data-tool="allotment"]');
    const pointerAt = (x, y, buttons) => ({
      bubbles: true, cancelable: true, pointerId: 8, pointerType: 'mouse', button: 0, buttons,
      clientX: rect.left + (x * 24 + 12 - G.cam.x) * G.cam.z,
      clientY: rect.top + (y * 24 + 12 - G.cam.y) * G.cam.z,
    });
    screen.dispatchEvent(new PointerEvent('pointerdown', pointerAt(allotmentStart.x, allotmentStart.y, 1)));
    screen.dispatchEvent(new PointerEvent('pointermove', pointerAt(allotmentStart.x + 4, allotmentStart.y + 4, 1)));
    screen.dispatchEvent(new PointerEvent('pointerup', pointerAt(allotmentStart.x + 4, allotmentStart.y + 4, 0)));
    const allotment = w.P[w.P.length - 1];
    if (allotment.kind !== 'allotment' || allotment.w !== 5 || allotment.h !== 5) problems.push('dragging out an allotment did not preserve its drawn size');
  }
  screen.setPointerCapture = setPointerCapture;
}

click('.tool[data-tool="objects"]');
if (document.querySelector('#object-picker').hidden) problems.push('Objects button did not open its picker');
click('#object-picker [data-object="counter"]');
if (G.tool !== 'object') problems.push('choosing a counter did not activate placement mode');
const screen = document.querySelector('#screen');
const rect = screen.getBoundingClientRect();
const cell = w.inner(foundation).find((c) => !w.objectWhy('counter', w.cx(c), w.cy(c)));
if (cell == null) problems.push('the grocer has no valid square for a counter');
else tapTile(cell, 9);
if (!foundation.objects.some((o) => o.kind === 'counter') || w.jobsOf(foundation) !== 1) {
  problems.push('tapping an open grocer square did not place a counter: ' + document.querySelector('#hint').textContent);
}
click('#object-picker [data-object="bed"]');
const bedCell = w.inner(secondFoundation)
  .slice()
  .sort((a, b) => {
    const cx = secondFoundation.x + secondFoundation.w / 2;
    const cy = secondFoundation.y + secondFoundation.h / 2;
    return Math.hypot(w.cx(a) + 0.5 - cx, w.cy(a) + 0.5 - cy) -
      Math.hypot(w.cx(b) + 0.5 - cx, w.cy(b) + 0.5 - cy);
  })
  .find((c) => !w.objectWhy('bed', w.cx(c), w.cy(c)));
if (bedCell == null) problems.push('the cottage has no valid square for a bed');
else tapTile(bedCell, 10);
if (!secondFoundation.objects.some((o) => o.kind === 'bed')) {
  problems.push('tapping the cottage middle floor did not place a bed: ' + document.querySelector('#hint').textContent);
}
G.select({ p: foundation.id });

const villager = w.V.find((v) => !v.gone);
const jobSelect = document.querySelector('#villagers select[data-job="' + villager.id + '"]');
if (!jobSelect || !document.querySelector('#panel').textContent.includes('Villagers & jobs')) problems.push('villager job menu is missing');
else {
  jobSelect.value = String(foundation.id);
  jobSelect.dispatchEvent(new Event('change', { bubbles: true }));
  if (villager.job !== foundation.id) problems.push('villager menu did not assign the selected job');
}

return JSON.stringify({
  pass: !problems.length,
  detail: (problems.length ? problems.join('; ') + ' | ' : '') +
  'foundation assigned from its panel and Rooms picker, allotment dragged to size, Objects picker opened, counter and bed placed by canvas tap, villager menu hired ' + villager.name,
});
