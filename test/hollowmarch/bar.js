/* The bar along the bottom keeps its height whatever it has to say (Amber, 2026-12-04: "the
   bottom UI shouldn't get taller if the text doesn't fit"). A hint far too long for it is
   cut short with an ellipsis, not wrapped onto more lines. */
const bar = document.querySelector('.dock');
const hint = document.getElementById('cell-hint');
const night = document.getElementById('night-hint');
const before = bar.getBoundingClientRect().height;
const was = [hint.innerHTML, night.textContent];
hint.innerHTML = 'Build a <b>Ballista</b> here for 70g · ' + 'sees half the board and hits like a falling tree · '.repeat(12);
night.textContent = 'The horde follows the road from the three gates to the keep. '.repeat(8);
await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
const after = bar.getBoundingClientRect().height;
const oneLine = hint.getBoundingClientRect().height < parseFloat(getComputedStyle(hint).fontSize) * 2;
hint.innerHTML = was[0]; night.textContent = was[1];
const pass = Math.abs(after - before) < 1 && oneLine;
return JSON.stringify({ pass, detail: `bar ${before.toFixed(0)}px with the usual text, ${after.toFixed(0)}px with a long one; the hint ${oneLine ? 'stays one line' : 'wrapped'}` });
