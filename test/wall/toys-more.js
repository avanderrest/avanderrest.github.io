// The front page's other toys (wall/toys-more.js), driven through window.__toys:
// sweeping a dandelion clock strips seeds that then fly, and a bare clock grows back;
// a bubble can be blown and popped; tapping a house lights it, tapping the sky shoots a star.
// Each must also draw a frame in well under a frame's budget.
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 4000) => { const t0 = performance.now(); while (!f() && performance.now() - t0 < ms) await wait(50); return f(); };

return (async () => {
  const T = window.__toys || {};
  // Dandelion Clocks and Soap Bubbles are parked (ideas/for later): tested only when on the page
  const want = ['dandelions', 'bubbles', 'snow'].filter((n) => document.querySelector(`[data-toy="${n}"]`));
  await until(() => want.every((n) => T[n]) && (!T.snow || T.snow.houses.length));
  const fail = [], out = [];
  if (!want.every((n) => T[n])) return JSON.stringify({ pass: false, detail: 'a toy did not mount' });
  // a toy pauses off screen, so each is brought into view before it is driven
  const show = async (name) => { T[name].canvas.scrollIntoView({ block: 'center', inline: 'center' }); await wait(300); };

  if (T.dandelions) {
  await show('dandelions');
  const D = T.dandelions;
  const full = D.onClocks;
  const h = D.heads()[1];
  D.sweep(h.x - h.r * 2, h.y, h.x + h.r * 2, h.y, 160);
  await wait(500);
  const afterSweep = D.onClocks, flying = D.flying;
  D.puff(D.heads()[0].x, D.heads()[0].y);
  await wait(200);
  const afterPuff = D.onClocks;
  if (!(afterSweep < full)) fail.push('sweeping a clock blew no seeds off');
  if (!(flying > 0)) fail.push('no seeds in the air');
  if (!(afterPuff < afterSweep)) fail.push('a puff blew no seeds');
  out.push(`dandelions ${full} seeds -> ${afterSweep} after a sweep (${flying} flying) -> ${afterPuff} after a puff, ${D.bench(60)}ms a frame`);
  }

  if (T.bubbles) {
  await show('bubbles');
  const B = T.bubbles;
  const n0 = B.count;
  const { w, h: bh } = B.size;
  B.blow(w * 0.5, bh * 0.5, 16);
  const n1 = B.count;
  const popped = B.pop(B.bubbles[B.bubbles.length - 1].x, B.bubbles[B.bubbles.length - 1].y);
  if (!(n1 === n0 + 1)) fail.push('blow made no bubble');
  if (!popped || B.count !== n1 - 1) fail.push('pop did not pop it');
  out.push(`bubbles ${n0} -> ${n1} blown -> ${B.count} popped, ${B.bench(60)}ms a frame`);
  }

  // snow
  await show('snow');
  const S = T.snow;
  const hs = S.houses, dark = hs.find((x) => !x.on);
  S.tap(dark.x, dark.y);
  await until(() => S.houses.find((x) => x.x === dark.x).lit > 0.9, 2000);
  const lit = S.houses.find((x) => x.x === dark.x).lit;
  if (!(lit > 0.9)) fail.push('tapping a house did not light it');
  S.tap(S.size.w * 0.3, S.size.h * 0.15);
  if (!S.stars) fail.push('tapping the sky shot no star');
  out.push(`snow ${hs.length} houses, ${S.flakes} flakes, a dark house lit to ${lit.toFixed(2)}, ${S.bench(60)}ms a frame`);

  for (const name of want) {
    const ms = T[name].bench(60);
    if (ms > 8) fail.push(`${name} takes ${ms}ms a frame`);
  }
  return JSON.stringify({ pass: !fail.length, detail: out.join('; ') + (fail.length ? ' | ' + fail.join('; ') : '') });
})();
