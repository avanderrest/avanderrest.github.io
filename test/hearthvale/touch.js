/* Fingers and a pen, not the handle: a finger's first tap on the ground only shows the
   bedroom and the second places it; the floating Turn button turns it in between; two
   fingers sliding up together tilt the view, and a twist turns it; a pen that hovered over a
   spot places with one tap; the stick walks a villager. */
const H = window.__hearthvale, w = H.w;
const problems = [];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const canvas = document.getElementById('screen');
w.newGame(4321);
H.setTool(null);
H.setTab('homes');
H.look(w.GREEN.x, w.GREEN.z, 40, 0.6, 0.95);
await wait(80);
function screenOf(x, y, z) {
  const r = canvas.getBoundingClientRect();
  const v = H.camera.position.clone();
  H.frame();
  v.set(x, y, z).project(H.camera);
  return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height };
}
const fire = (el, type, p, id, kind, extra = {}) => el.dispatchEvent(new PointerEvent(type, { clientX: p.x, clientY: p.y, pointerId: id, pointerType: kind, button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' || extra.hover ? 0 : 1, bubbles: true, ...extra }));
const tap = (p, kind = 'touch', id = 5) => { fire(canvas, 'pointerdown', p, id, kind); fire(canvas, 'pointerup', p, id, kind); };
const spotFor = (t, turn = 0) => {
  for (let dz = -6; dz <= 6; dz++) for (let dx = -6; dx <= 6; dx++) {
    const f = w.fits(t, w.GREEN.x + dx, w.GREEN.z + dz, turn);
    if (f.ok && !f.loose) return { x: w.GREEN.x + dx, z: w.GREEN.z + dz };
  }
  return null;
};

// a finger: tap shows, Turn turns, tap again places (turned)
[...document.querySelectorAll('#hv-items .hv-item')].find((b) => b.textContent.includes('Bedroom')).click();
const turnBtn = document.getElementById('btn-turn');
if (turnBtn.hidden) problems.push('no Turn button with a room picked');
const tb = turnBtn.getBoundingClientRect();
if (tb.width < 40 || tb.height < 40) problems.push(`Turn is ${Math.round(tb.width)}x${Math.round(tb.height)}`);
const s1 = spotFor('bedroom', 1);
const p1 = screenOf((s1.x + 0.5) * 4, 0, (s1.z + 0.5) * 4);
tap(p1);
if (w.P.some((p) => p.t === 'bedroom')) problems.push('the first tap placed the bedroom');
turnBtn.click();
tap(p1);
const bed = w.P.find((p) => p.t === 'bedroom');
if (!bed) problems.push('the second tap on the same spot placed nothing');
else if (bed.r !== 1) problems.push(`the bedroom was turned ${bed.r} times, not once`);

// two fingers: slide both up to tilt, twist to turn
const pitch0 = H.cam.pitch, yaw0 = H.cam.yaw;
const c = { x: innerWidth / 2, y: innerHeight / 2 };
fire(canvas, 'pointerdown', { x: c.x - 60, y: c.y }, 11, 'touch');
fire(canvas, 'pointerdown', { x: c.x + 60, y: c.y }, 12, 'touch');
fire(canvas, 'pointermove', { x: c.x - 60, y: c.y + 80 }, 11, 'touch', { buttons: 1 });
fire(canvas, 'pointermove', { x: c.x + 60, y: c.y + 80 }, 12, 'touch', { buttons: 1 });
const pitch1 = H.cam.pitch;
fire(canvas, 'pointermove', { x: c.x - 60, y: c.y + 120 }, 11, 'touch', { buttons: 1 });
const yaw1 = H.cam.yaw;
fire(canvas, 'pointerup', { x: c.x - 60, y: c.y + 120 }, 11, 'touch');
fire(canvas, 'pointerup', { x: c.x + 60, y: c.y + 80 }, 12, 'touch');
if (Math.abs(pitch1 - pitch0) < 0.05) problems.push(`two fingers sliding down did not tilt (${pitch0.toFixed(2)} -> ${pitch1.toFixed(2)})`);
if (Math.abs(yaw1 - yaw0) < 0.05) problems.push('a two-finger twist did not turn');
H.look(w.GREEN.x, w.GREEN.z, 40, 0.6, 0.95);

// a pen hovers, then one tap places
H.setTool({ kind: 'piece', t: 'well' });
const s2 = spotFor('well');
const p2 = screenOf((s2.x + 0.5) * 4, 0, (s2.z + 0.5) * 4);
fire(canvas, 'pointermove', p2, 21, 'pen', { hover: true });
tap(p2, 'pen', 21);
if (!w.P.some((p) => p.t === 'well')) problems.push('a hovering pen needed two taps to place the well');

// the stick walks
H.setTool(null);
const r = w.addPerson(null);
if (!r.ok) problems.push('could not add a villager: ' + r.why);
else {
  H.startWalk(r.v.id);
  const pad = document.getElementById('hv-pad');
  // page cases run with a mouse; a touch screen gets the stick (any-pointer: coarse)
  if (pad.hidden !== !matchMedia('(any-pointer: coarse)').matches) problems.push('the stick is shown or hidden for the wrong pointer');
  pad.hidden = false;
  const b = pad.getBoundingClientRect(), v = r.v, x0 = v.x, z0 = v.z;
  const mid = { x: b.left + b.width / 2, y: b.top + b.height / 2 };
  fire(pad, 'pointerdown', mid, 31, 'touch');
  fire(pad, 'pointermove', { x: mid.x, y: b.top + 2 }, 31, 'touch', { buttons: 1 });
  await wait(500);
  fire(pad, 'pointerup', { x: mid.x, y: b.top + 2 }, 31, 'touch');
  const moved = Math.hypot(v.x - x0, v.z - z0);
  if (moved < 0.4) problems.push(`the stick moved ${v.name} only ${moved.toFixed(2)}`);
  const act = document.getElementById('btn-act').getBoundingClientRect();
  if (b.bottom > act.top && b.right > act.left && b.left < act.right) problems.push('the stick covers the action pill');
  document.getElementById('btn-back').click();
  if (H.mode !== 'build') problems.push('Back did not stop walking');
}
return JSON.stringify({ pass: !problems.length, detail: (problems.length ? problems.join(' | ') + ' -- ' : '') + `tilt ${pitch0.toFixed(2)}->${pitch1.toFixed(2)}, twist ${yaw0.toFixed(2)}->${yaw1.toFixed(2)}, ${w.P.length} pieces` });
