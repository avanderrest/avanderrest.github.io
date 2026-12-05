// The keyboard reaches the car: the arrows and WASD hold the pedals and the wheel while
// down, E and Q move the speed level. (The driving itself is checked in Node by pace.node.js.)
const W = window.__wizz;
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true, cancelable: true }));
const seen = [];
const snap = () => ['left', 'right', 'gas', 'brake'].filter((k) => W.input[k]).join('+') || 'none';
key('ArrowUp', true); seen.push(snap());
key('KeyA', true); seen.push(snap());
key('ArrowUp', false); key('KeyA', false); seen.push(snap());
key('KeyS', true); key('ArrowRight', true); seen.push(snap());
key('KeyS', false); key('ArrowRight', false); seen.push(snap());
const want = ['gas', 'left+gas', 'none', 'right+brake', 'none'];
const level0 = W.car.level;
key('KeyE', true); key('KeyE', false);
const up = W.car.level;
key('KeyQ', true); key('KeyQ', false);
const back = W.car.level;
const levelsOk = up === level0 + 1 && back === level0;
return JSON.stringify({
  pass: seen.join(',') === want.join(',') && levelsOk,
  detail: 'held: ' + seen.join(' -> ') + ' (want ' + want.join(' -> ') + '); level ' + level0 + ' -E-> ' + up + ' -Q-> ' + back,
});
