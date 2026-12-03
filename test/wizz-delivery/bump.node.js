/* Only driving into a car slows you; a car driving into you does not.

   Amber, 2026-12-03: "if another car drives into you, you suddenly go really slow". Contact
   used to quarter your speed every frame you touched a car a little ahead of you, whoever
   hit whom, and a car crossing your nose capped you at a crawl as if you were following it.
   Now whoever is closing faster did the hitting: a car cutting into your front corner or
   shunting your back leaves your speed alone and fines nobody; a car stopped in front of
   you still stops you, and fines you once.

   In Node: the car brought to cruise up the London Road, then for a second the other car
   is held at a fixed place beside it, moving at its own speed (its last position is set
   so the sim sees it moving), and only drive() runs, so the traffic AI cannot steer it. */
import { createWizz } from '../../wizz-delivery/sim.js';
import { mulberry32 } from '../../lib/rng.js';

export default function () {
  const problems = [], notes = [];
  const DT = 1 / 30;
  const run = (label, ox, oy, vx, vy) => {
    const wz = createWizz({ rnd: mulberry32(9), on: () => {} });
    const { car, input, traffic, G } = wz;
    wz.startShift();
    const npc = traffic[0];
    traffic.length = 0;
    input.gas = true;
    for (let i = 0; i < 60; i++) wz.drive(DT);
    const cruise = car.v, money = G.money;
    let slowest = car.v;
    traffic.push(npc);
    for (let i = 0; i < 30; i++) {
      npc.x = car.x + ox; npc.y = car.y + oy;
      npc.lastX = npc.x - vx * DT; npc.lastY = npc.y - vy * DT;
      npc.heading = Math.atan2(vx, -vy);
      wz.drive(DT);
      slowest = Math.min(slowest, car.v);
    }
    notes.push(`${label}: ${cruise.toFixed(2)} -> slowest ${slowest.toFixed(2)}, fined ${(money - G.money).toFixed(2)}`);
    return { cruise, slowest, fined: money - G.money };
  };
  // the car heads north (forward is -y) at about 1.1 tiles a second
  const cut = run('cut into from the front corner', 0.32, -0.1, -1.1, 0);
  if (cut.slowest < cut.cruise * 0.85) problems.push(`a car cutting into your corner cut you from ${cut.cruise.toFixed(2)} to ${cut.slowest.toFixed(2)}`);
  if (cut.fined > 0) problems.push('fined for a car driving into you');
  const rear = run('shunted from behind', 0, 0.3, 0, -1.6);
  if (rear.slowest < rear.cruise * 0.85) problems.push(`a car shunting you from behind cut you from ${rear.cruise.toFixed(2)} to ${rear.slowest.toFixed(2)}`);
  if (rear.fined > 0) problems.push('fined for being shunted');
  const front = run('into a stopped car ahead', 0, -0.32, 0, 0);
  if (front.slowest > front.cruise * 0.4) problems.push(`driving into a stopped car only slowed you to ${front.slowest.toFixed(2)}`);
  if (!(front.fined > 0)) problems.push('no fine for driving into a stopped car');
  return { pass: !problems.length, detail: [...problems, ...notes].join(' | ') };
}
