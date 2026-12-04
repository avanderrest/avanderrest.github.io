/* Fingers on the floor (2026-12-04).

   Driven with touch PointerEvents on the canvas, the way a phone or a Surface sends them:
   1. Two fingers sliding down together tilt the room (as right-drag does), and leave the
      zoom alone.
   2. Two fingers spreading apart zoom in, and leave the tilt alone.
   3. A tap on a recipe in the book shows what it takes; a second tap puts it away.
   4. The phone layout stays inside the screen: no sideways scroll. */
return (async () => {
  const D = window.__donut;
  const problems = [], notes = [];
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelectorAll('.overlay').forEach((o) => { o.hidden = true; });
  const canvas = document.getElementById('floor');
  const r = canvas.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const ev = (type, id, x, y) => canvas.dispatchEvent(new PointerEvent(type, {
    pointerId: id, pointerType: 'touch', isPrimary: id === 11, clientX: x, clientY: y,
    button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1, bubbles: true, cancelable: true,
  }));
  // a two-finger gesture: start at a and b, move each by its own step, n times
  const gesture = async (a, b, da, db, n = 10) => {
    ev('pointerdown', 11, a.x, a.y); ev('pointerdown', 12, b.x, b.y);
    for (let i = 1; i <= n; i++) {
      ev('pointermove', 11, a.x + da.x * i, a.y + da.y * i);
      ev('pointermove', 12, b.x + db.x * i, b.y + db.y * i);
      await wait(10);
    }
    ev('pointerup', 11, a.x + da.x * n, a.y + da.y * n); ev('pointerup', 12, b.x + db.x * n, b.y + db.y * n);
    await wait(30);
  };

  // 1. tilt
  D.tilt(45); D.look(1, 0, 0);
  let c0 = D.camera;
  await gesture({ x: cx - 60, y: cy - 40 }, { x: cx + 60, y: cy - 40 }, { x: 0, y: 6 }, { x: 0, y: 6 });
  let c1 = D.camera;
  if (!(c1.pitch > c0.pitch + 10)) problems.push(`two fingers down did not tilt: ${c0.pitch.toFixed(0)}° to ${c1.pitch.toFixed(0)}°`);
  if (Math.abs(c1.zoom - c0.zoom) > 1e-6) problems.push(`tilting changed the zoom ${c0.zoom} to ${c1.zoom}`);
  notes.push(`two-finger slide tilted ${c0.pitch.toFixed(0)}° to ${c1.pitch.toFixed(0)}°`);

  // 2. pinch
  D.tilt(45); D.look(1, 0, 0);
  c0 = D.camera;
  await gesture({ x: cx - 30, y: cy }, { x: cx + 30, y: cy }, { x: -8, y: 0 }, { x: 8, y: 0 });
  c1 = D.camera;
  if (!(c1.zoom < c0.zoom - 0.1)) problems.push(`spreading two fingers did not zoom in: ${c0.zoom} to ${c1.zoom}`);
  if (Math.abs(c1.pitch - c0.pitch) > 0.5) problems.push(`pinching changed the tilt ${c0.pitch} to ${c1.pitch}`);
  notes.push(`pinch zoomed ${c0.zoom.toFixed(2)} to ${c1.zoom.toFixed(2)}`);

  // 3. a tap on a recipe shows it, a second puts it away
  document.querySelector('.tabs button[data-tab="recipes"]').click();
  await wait(50);
  const row = document.querySelector('#side-body [data-tip]');
  if (!row) problems.push('no recipe rows');
  else {
    row.scrollIntoView({ block: 'center' });
    const tap = () => {
      const b = row.getBoundingClientRect(), x = b.left + 20, y = b.top + 10;
      const o = { pointerId: 21, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true };
      row.dispatchEvent(new PointerEvent('pointerdown', o));
      row.dispatchEvent(new PointerEvent('pointerup', o));
      row.dispatchEvent(new MouseEvent('click', { clientX: x, clientY: y, bubbles: true }));
    };
    tap(); await wait(30);
    const tip = document.getElementById('tip');
    if (!tip || tip.hidden) problems.push('a tap on a recipe did not show it');
    tap(); await wait(30);
    if (tip && !tip.hidden) problems.push('a second tap did not put the recipe away');
    notes.push('tap shows a recipe, a second tap hides it');
  }

  // 4. no sideways scroll
  const over = document.documentElement.scrollWidth - innerWidth;
  if (over > 1) problems.push(`page ${over}px wider than the window`);
  D.tilt(55); D.look(1, 0, 0);
  return JSON.stringify({ pass: !problems.length, detail: (problems.length ? problems.join('; ') + ' | ' : '') + notes.join('; ') });
})();
