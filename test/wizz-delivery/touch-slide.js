// The driving pad follows each finger: a thumb pressed on ◀ and rolled onto ▶ steers right
// without lifting, a second finger on the gas works alongside, and lifting lets go of both.
const W = window.__wizz;
document.documentElement.classList.add('has-touch');
await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
const btn = (k) => document.querySelector('#touch button[data-k="' + k + '"]');
const at = (k) => { const b = btn(k).getBoundingClientRect(); return { clientX: b.left + b.width / 2, clientY: b.top + b.height / 2 }; };
const fire = (el, type, id, k) => el.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', bubbles: true, cancelable: true, ...at(k) }));
const snap = () => ['left', 'right', 'gas', 'brake'].filter((k) => W.input[k]).join('+') || 'none';
const seen = [];
fire(btn('left'), 'pointerdown', 7, 'left'); seen.push(snap());
fire(btn('left'), 'pointermove', 7, 'right'); seen.push(snap());
fire(btn('gas'), 'pointerdown', 8, 'gas'); seen.push(snap());
fire(btn('right'), 'pointerup', 7, 'right'); seen.push(snap());
fire(btn('gas'), 'pointercancel', 8, 'gas'); seen.push(snap());
const want = ['left', 'right', 'right+gas', 'gas', 'none'];
return JSON.stringify({ pass: seen.join(',') === want.join(','), detail: 'held: ' + seen.join(' -> ') + ' (want ' + want.join(' -> ') + ')' });
