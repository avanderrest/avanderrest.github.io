/* The cars follow where the engine actually went.

   A siding that rejoins the main track leaves the merge with two predecessors. Walking back
   from the nose along `prev[0]` puts the carriages on the other line, several units away.
   Drive across such a join and check every vehicle still sits on the route the nose took,
   both live and after the position has been saved and restored. */
import { createTrain, poseOn, along, CARS, COUPLING } from '../../pocket-express/sim.js';

const SEED = 111;
const BRANCH = { id: 1, baseId: 0, d: 24, side: 1, length: 32, path: [{ length: 16, turn: 1 }, { length: 16, turn: 0 }], active: false };

export default function () {
  const problems = [], check = (ok, message) => { if (!ok) problems.push(message); };
  const blank = createTrain({ seed: SEED }).save();
  const tt = createTrain({ seed: SEED, saved: { ...blank, branches: [BRANCH] } });
  const branch = tt.layout.branches[0];
  const part = (name) => tt.layout.pieces.find((p) => p.branchId === branch.id && p.branchPart === name);
  const curve = part('curve'), straight = part('straight-0'), curve1 = part('curve-1'), end = part('straight-1');
  const target = tt.layout.pieces[end.next[0]];
  if (!curve || !straight || !curve1 || !end || !target || !target.next.length) {
    return { pass: false, detail: 'the rejoining siding was not built' };
  }

  const chain = [target.id, end.id, curve1.id, straight.id, curve.id, curve.prev[0]];
  const poseBack = (dist) => {
    let i = 0, d = tt.S.d - dist;
    while (d < 0 && i < chain.length - 1) { i++; d += tt.layout.pieces[chain[i]].len; }
    return poseOn(tt.layout.pieces[chain[i]], Math.max(0, d));
  };
  const expectedCars = () => {
    let back = 0;
    return CARS.map((c) => {
      const mid = back + c.len / 2, wb = c.len * 0.6;
      const f = poseBack(mid - wb / 2), r = poseBack(mid + wb / 2);
      back += c.len + COUPLING;
      return { x: (f.x + r.x) / 2, z: (f.z + r.z) / 2, h: Math.atan2(f.z - r.z, f.x - r.x) };
    });
  };
  const gap = (cars, wanted) => Math.max(...cars.map((c, i) => Math.hypot(c.x - wanted[i].x, c.z - wanted[i].z)));

  // The nose comes off the siding and through the join without stopping.
  tt.S.piece = end.id; tt.S.d = end.len - 0.01; tt.S.speed = 2;
  tt.setThrottle(1); tt.step(0.1);
  check(tt.S.piece === target.id && !tt.S.ended, 'the train did not pass through the rejoined track');
  const wanted = expectedCars();
  const liveGap = gap(tt.cars(), wanted);
  check(liveGap < 1e-6, `the cars left the route by ${liveGap.toFixed(2)} after the join`);

  // The old first-predecessor walk really would have put a car on the other line.
  let back = 0, oldGap = 0;
  CARS.forEach((c, i) => {
    const mid = back + c.len / 2, wb = c.len * 0.6;
    back += c.len + COUPLING;
    const fw = along(tt.layout, { piece: tt.S.piece, d: tt.S.d }, -(mid - wb / 2));
    const rw = along(tt.layout, { piece: tt.S.piece, d: tt.S.d }, -(mid + wb / 2));
    const f = poseOn(tt.layout.pieces[fw.piece], fw.d), r = poseOn(tt.layout.pieces[rw.piece], rw.d);
    oldGap = Math.max(oldGap, Math.hypot((f.x + r.x) / 2 - wanted[i].x, (f.z + r.z) / 2 - wanted[i].z));
  });
  check(oldGap > 4, `the fallback route was only ${oldGap.toFixed(2)} away; this case does not test a hop`);

  // A save taken just past the join keeps the same route when loaded.
  const kept = JSON.parse(JSON.stringify(tt.save()));
  const restored = createTrain({ seed: SEED, saved: kept });
  const savedGap = gap(restored.cars(), wanted);
  check(savedGap < 2e-3, `the restored cars left the route by ${savedGap.toFixed(2)}`);

  return {
    pass: !problems.length,
    detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
      `join at piece ${target.id}: live ${liveGap.toExponential(1)} and restored ${savedGap.toExponential(1)} from the true route; ` +
      `the old prev[0] walk was ${oldGap.toFixed(2)} away`,
  };
}
