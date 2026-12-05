/* You drive at the traffic's pace, and a car behind you never pins you.

   1. Everybody on the road goes the one speed. Holding up on clear tarmac
      settles at the traffic's speed; a level faster (E) goes faster, and letting
      off until you are back at the traffic's pace drops the level again.
   2. Stopped at a door with a car come right up to you, you can still back
      away. Every frame touching another car used to cut your speed, whichever
      way you were going, and the other car sat waiting for you: both stuck.
   3. And the other car does not wait for ever: after a while it squeezes past.

   Driven in Node on the town, from the start, with the town's traffic cleared away so
   nothing else gets in the way, at 60 steps a second as the page's frames would. The keys
   themselves are checked in the page by keys.js. */
import { createWizz } from '../../wizz-delivery/sim.js';
import { mulberry32 } from '../../lib/rng.js';

export default function () {
  const wz = createWizz({ rnd: mulberry32(5) });
  wz.startShift();
  const { car, input, traffic, START } = wz;
  const problems = [], notes = [];
  const frames = (n) => { for (let i = 0; i < n; i++) wz.step(1 / 60); };
  const place = () => { car.x = START.x; car.y = START.y; car.h = 0; car.v = 0; };

  const npc = traffic[0];
  const speeds = traffic.map((t) => t.speed);
  const pace = Math.max(...speeds);
  if (Math.min(...speeds) !== pace) problems.push(`traffic speeds differ: ${Math.min(...speeds)}..${pace}`);
  traffic.length = 0;

  // ---- 1. cruising with the traffic, then a level up, then back ----
  place();
  input.gas = true;
  frames(150);
  const cruise = car.v;
  if (Math.abs(cruise - pace) > 0.05) problems.push(`holding up on clear tarmac settles at ${cruise.toFixed(2)}, the traffic does ${pace}`);
  place(); car.v = cruise;
  wz.shiftLevel(1);
  frames(90);
  const fast = car.v;
  if (!(fast > cruise * 1.3)) problems.push(`a level faster only reached ${fast.toFixed(2)}`);
  input.gas = false;
  input.brake = true;
  frames(30);
  input.brake = false;
  place();
  input.gas = true;
  frames(150);
  const after = car.v;
  if (Math.abs(after - pace) > 0.05) problems.push(`after braking back down the car still runs at ${after.toFixed(2)}, so the faster level stuck`);
  input.gas = false;
  notes.push(`traffic ${pace}, cruise ${cruise.toFixed(2)}, a level up ${fast.toFixed(2)}, after braking ${after.toFixed(2)}`);

  // ---- 2. a car nose to nose with you, then back away from it ----
  place();
  frames(2);
  npc.curve = null; npc.wait = 0; npc.exiting = false;
  npc.x = car.x; npc.y = car.y - 0.42; npc.heading = Math.PI;
  npc.target = { x: car.x, y: car.y + 4 };
  traffic.push(npc);
  const y0 = car.y;
  input.brake = true;
  frames(90);
  input.brake = false;
  const back = car.y - y0;
  if (back < 0.5) problems.push(`nose to nose with a car, reversing for 1.5s moved the player only ${back.toFixed(2)} tiles`);
  notes.push(`backed ${back.toFixed(2)} tiles off a car 0.42 ahead`);

  // ---- 3. stopped in a car's way, it does not wait for ever ----
  place();
  frames(2);
  npc.curve = null; npc.wait = 0; npc.exiting = false; npc.squeezeUntil = 0; npc.playerWait = 0;
  npc.x = car.x; npc.y = car.y + 0.9; npc.heading = 0;
  npc.target = { x: car.x, y: car.y - 4 };
  const ny0 = npc.y;
  frames(270);
  const passed = ny0 - npc.y;
  if (passed < 1) problems.push(`a car behind the stopped player moved ${passed.toFixed(2)} tiles in 4.5s: it waits for ever`);
  notes.push(`a car held up behind you got ${passed.toFixed(2)} tiles on in 4.5s`);

  return { pass: !problems.length, detail: (problems.length ? problems.join('; ') + ' | ' : '') + notes.join(' | ') };
}
