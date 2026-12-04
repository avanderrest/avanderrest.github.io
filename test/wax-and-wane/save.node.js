/* What Wax & Wane keeps, it keeps right; and the same pushes make the same run.

   The save is progress only (caves unlocked, best stars, the cave you were on); a cave
   always starts fresh. Win cave 1 with a plan, check the save, restore it into a new sim:
   same progress, same lamp. A worse result does not lower the stars. A broken or foreign
   save is clamped, not trusted. Then two sims given the same pushes end in the same place
   to the bit, which is what lets the bot's plans mean anything. */
import { createWax, STEP, LEVELS } from '../../wax-and-wane/sim.js';
import { solve, play } from '../../wax-and-wane/solve.js';

function trace(seed) {
  const sim = createWax({});
  sim.load(1);
  let x = seed;
  while (sim.S.phase === 'birth') sim.step(STEP);
  for (let i = 0; i < 1200; i++) {
    if (i % 30 === 0) { x = (x * 1103515245 + 12345) >>> 0; }
    sim.setInput(((x >> 8) % 3) - 1, ((x >> 16) % 3) - 1);
    sim.step(STEP);
  }
  const S = sim.S;
  return [S.blob.x, S.blob.y, S.size, S.squeezes, S.collected.join('.')].join('|');
}

export default function () {
  const problems = [];
  let saved = null;
  const sim = createWax({ on: (ev, d) => { if (ev === 'save') saved = JSON.parse(JSON.stringify(d)); } });
  const plan = solve(0).plan;
  // play() runs its own sim, so drive this one along the same plan by hand
  const res = play(0, plan);
  if (!res.ok) problems.push('cave 1 plan failed: ' + res.why);
  // fake the same win on our sim through the real verb path: place it on the glow
  const e = sim.S.map.exit;
  sim.place({ x: e.x, y: e.y, size: sim.S.map.need + 2 });
  sim.step(STEP);
  if (sim.S.phase !== 'won' || sim.S.stars !== 3) problems.push(`placing a big blob on the glow did not win with 3 stars (${sim.S.phase}, ${sim.S.stars})`);
  if (!saved || saved.unlocked !== 1 || saved.stars[0] !== 3) problems.push('the win was not saved: ' + JSON.stringify(saved));

  sim.load(0);
  sim.place({ x: e.x, y: e.y, size: sim.S.map.need });
  sim.step(STEP);
  if (sim.progress.stars[0] !== 3) problems.push('a one-star win lowered the best to ' + sim.progress.stars[0]);

  sim.load(1);
  const back = createWax({ saved: JSON.parse(JSON.stringify(sim.snapshot())) });
  if (JSON.stringify(back.snapshot()) !== JSON.stringify(sim.snapshot())) problems.push('restore changed the save');
  if (back.S.level !== 1) problems.push('restore did not reopen cave 2');

  const odd = createWax({ saved: { v: 2, unlocked: 99, stars: [9, -3, 'x'], level: 50 } });
  const o = odd.snapshot();
  if (o.unlocked !== LEVELS.length - 1 || o.stars[0] !== 3 || o.stars[1] !== 0 || o.level !== LEVELS.length - 1) problems.push('a broken save was trusted: ' + JSON.stringify(o));
  if (createWax({ saved: { v: 1, unlocked: 5 } }).progress.unlocked !== 0) problems.push('a save of another version (the old lamps) was read');

  const a = trace(7), b = trace(7), c = trace(8);
  if (a !== b) problems.push('the same pushes gave two different runs');
  if (a === c) problems.push('different pushes gave the same run (the trace is not looking at anything)');

  return { pass: !problems.length, detail: (problems.length ? problems.join(' | ') + ' -- ' : '') + `saved ${JSON.stringify(saved)}; trace ${a}` };
}
