// The drag stick: a finger dragged past the rim pulls the stick's centre along, so easing
// back answers at once; a cancelled touch lets go. Pen and touch both drive it.
const W = window.__wax, stage = document.getElementById('stage');
const b = stage.getBoundingClientRect(), x0 = b.left + 60, y0 = b.top + b.height / 2, R = 56;
const fire = (type, x, type2 = 'touch') => stage.dispatchEvent(new PointerEvent(type, { pointerId: 11, pointerType: type2, bubbles: true, cancelable: true, clientX: x, clientY: y0, button: 0 }));
const r = (v) => Math.round(v * 100) / 100;
const seen = [];
fire('pointerdown', x0); seen.push(r(W.readInput().x));
fire('pointermove', x0 + 0.5 * R); seen.push(r(W.readInput().x));
fire('pointermove', x0 + 3 * R); seen.push(r(W.readInput().x));
fire('pointermove', x0 + 2.5 * R); seen.push(r(W.readInput().x));     // eased back half a rim
fire('pointercancel', x0 + 2.5 * R); seen.push(r(W.readInput().x));
fire('pointerdown', x0, 'pen'); fire('pointermove', x0 - R, 'pen'); seen.push(r(W.readInput().x));
fire('pointerup', x0 - R, 'pen'); seen.push(r(W.readInput().x));
const want = [0, 0.5, 1, 0.5, 0, -1, 0];
return JSON.stringify({ pass: seen.join() === want.join(), detail: 'stick x: ' + seen.join(' -> ') + ' (want ' + want.join(' -> ') + ')' });
