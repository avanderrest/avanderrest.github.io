/* Passengers board, ride, are saved, and get off where they were going.

   Two stations beside the main loop, people waiting at one. Stopping with the coaches beside
   it boards them all, each with the other station to go to (the only other one); a save and
   restore keeps them on board; stopping there sets them all down, and that station's lamp is
   lit while they ride. If their station is pulled down while they ride, they get off at the
   next stop instead of riding for ever. With a single station nobody gets on. A v6 save, which
   kept one shared destination, carries its passengers across into the coaches. */
import { createTrain, poseOn, along, COUPLING } from '../../pocket-express/sim.js';

const DT = 1 / 60;

// Stand the train with its first coach beside (x, z), at a stand.
function stopBeside(tt, x, z) {
  let best = null;
  for (const p of tt.layout.pieces) {
    for (let d = 0; d <= p.len; d += 0.25) {
      const q = poseOn(p, d), dist = Math.hypot(q.x - x, q.z - z);
      if (!best || dist < best.dist) best = { piece: p.id, d, dist };
    }
  }
  const [loco, coach] = tt.S.cars;
  const front = along(tt.layout, best, loco.len + COUPLING + coach.len / 2);
  tt.S.piece = front.piece; tt.S.d = front.d; tt.S.speed = 0;
}
const wait = (tt, secs) => { for (let i = 0; i < secs * 60; i++) tt.step(DT); };

function withStations(tt, count) {
  const straights = tt.layout.basePieces.filter((p) => p.kind === 'straight' && p.len >= 8);
  for (const p of straights) {
    if (tt.layout.stations.length >= count) break;
    const q = poseOn(p, p.len / 2);
    for (const off of [5, -5]) {
      if (tt.addStationAt(q.x - Math.sin(q.h) * off, q.z + Math.cos(q.h) * off).ok) break;
    }
  }
  return tt.layout.stations;
}

export default function () {
  const problems = [], check = (ok, message) => { if (!ok) problems.push(message); };
  const tt = createTrain({ seed: 77 });
  const [a, b] = withStations(tt, 2);
  if (!a || !b) return { pass: false, detail: 'could not place two stations' };
  a.wait = 5;

  stopBeside(tt, a.x, a.z);
  wait(tt, 5);
  check(tt.passengers() === 5 && a.wait === 0, `boarded ${tt.passengers()}, ${a.wait} left waiting`);
  check([...tt.destinations().keys()].join() === String(b.id), `they are going to ${[...tt.destinations().keys()]}, not station ${b.id}`);
  check(tt.stationPose(b).lit && !tt.stationPose(a).lit, 'the destination station is not the one lit');

  const restored = createTrain({ seed: 77, saved: JSON.parse(JSON.stringify(tt.save())) });
  check(restored.passengers() === 5 && restored.destinations().get(b.id) === 5,
    `after a reload ${restored.passengers()} on board`);

  stopBeside(restored, b.x, b.z);
  restored.layout.stations.find((s) => s.id === b.id).wait = 0;
  wait(restored, 4);
  check(restored.passengers() === 0, `${restored.passengers()} still on board at their station`);

  // their station is pulled down while they ride
  const lost = createTrain({ seed: 77, saved: JSON.parse(JSON.stringify(tt.save())) });
  lost.deleteAt(b.x, b.z);
  const again = withStations(lost, 2).find((s) => s.id !== a.id);
  check(lost.save().trains[0].vehicles[1].riders.every((r) => r === null), 'a destination that no longer exists was kept');
  stopBeside(lost, again.x, again.z);
  again.wait = 0;
  wait(lost, 4);
  check(lost.passengers() === 0, `with their station gone, ${lost.passengers()} never got off`);

  // one station: nowhere to go
  const lone = createTrain({ seed: 77 });
  const [only] = withStations(lone, 1);
  only.wait = 4;
  stopBeside(lone, only.x, only.z);
  wait(lone, 4);
  check(lone.passengers() === 0 && only.wait === 4, `with one station ${lone.passengers()} boarded`);

  // a v6 save's shared destination becomes each passenger's own
  const now = tt.save();
  const v6 = {
    v: 6, seed: 77, active: 0, branches: now.branches, scenery: now.scenery, stations: now.stations,
    trains: [{ id: 1, cars: ['loco', 'carriage', 'carriage'], piece: now.trains[0].piece, d: now.trains[0].d,
      odo: 0, laps: 0, ended: false, dir: 1, route: now.trains[0].route, passengers: 11, dest: b.id }],
  };
  const old = createTrain({ seed: 77, saved: v6 });
  check(old.passengers() === 11 && old.destinations().get(b.id) === 11, `a v6 save came across with ${old.passengers()} on board`);

  return {
    pass: !problems.length,
    detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
      `5 boarded at ${tt.stationName(a.id)} for ${tt.stationName(b.id)} (lit), kept through a reload, set down there; a lost destination empties at the next stop; one station boards nobody; v6 riders carried across`,
  };
}
