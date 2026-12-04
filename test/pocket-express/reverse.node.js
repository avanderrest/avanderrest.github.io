/* The reverser: back the train up and it retraces its route.

   Three things a reverser has to get right. Thrown with the train running, steam against the
   motion has to slow it to a stand (sooner than coasting would) and then take it away the
   other way. Backing over a merge, the vehicles have to go back the way they came, not along
   the piece's first predecessor: drive off a rejoining siding onto the main line, reverse,
   and every vehicle must be back on the siding. And a train stopped at a buffer stays there
   going forward but backs out when reversed. */
import { createTrain, poseOn, CARS, COUPLING } from '../../pocket-express/sim.js';

const DT = 1 / 60;
const BRANCH = { id: 1, baseId: 0, d: 24, side: 1, length: 32, path: [{ length: 16, turn: 1 }, { length: 16, turn: 0 }], active: false };

export default function () {
  const problems = [], check = (ok, message) => { if (!ok) problems.push(message); };
  const notes = [];

  // 1. Steam against the motion stops it, then it pulls away backwards.
  {
    const tt = createTrain({ seed: 3 });
    tt.setThrottle(1);
    for (let i = 0; i < 6 * 60; i++) tt.step(DT);
    const fast = tt.S.speed;
    tt.setReverser(-1);
    let t = 0;
    while (tt.S.moving > 0 && t < 20) { tt.step(DT); t += DT; }
    const odo = tt.S.odo, roll = tt.S.roll;
    for (let i = 0; i < 3 * 60; i++) tt.step(DT);
    check(t < 3, `reversing at ${fast.toFixed(1)} took ${t.toFixed(1)}s to stop (coasting takes over 6)`);
    check(tt.S.moving === -1 && tt.S.speed > 1, `after reversing the train is going ${tt.S.moving} at ${tt.S.speed.toFixed(2)}`);
    check(tt.S.odo > odo && tt.S.roll < roll, 'backing up did not add to the distance run or turn the wheels backwards');
    notes.push(`from ${fast.toFixed(1)} to a stand in ${t.toFixed(2)}s, then back at ${tt.S.speed.toFixed(1)}`);
  }

  // 2. Backing over a merge retraces the siding.
  {
    const blank = createTrain({ seed: 111 }).save();
    const tt = createTrain({ seed: 111, saved: { ...blank, branches: [BRANCH] } });
    const part = (name) => tt.layout.pieces.find((p) => p.branchId === 1 && p.branchPart === name);
    const curve = part('curve'), straight = part('straight-0'), curve1 = part('curve-1'), end = part('straight-1');
    const target = tt.layout.pieces[end.next[0]];
    check(target.prev.length === 2 && target.prev[0] !== end.id, 'this layout does not have the merge the case needs');
    const chain = [end.id, curve1.id, straight.id, curve.id, curve.prev[0]];
    const expected = () => {
      const back = (dist) => {
        let i = 0, d = tt.S.d - dist;
        while (d < 0 && i < chain.length - 1) { i++; d += tt.layout.pieces[chain[i]].len; }
        return poseOn(tt.layout.pieces[chain[i]], Math.max(0, d));
      };
      let at = 0;
      return CARS.map((c) => {
        const mid = at + c.len / 2, wb = c.len * 0.6;
        const f = back(mid - wb / 2), r = back(mid + wb / 2);
        at += c.len + COUPLING;
        return { x: (f.x + r.x) / 2, z: (f.z + r.z) / 2 };
      });
    };
    // start the whole train on the siding and drive it out onto the main line
    tt.S.piece = end.id; tt.S.d = end.len - 1;
    tt.setThrottle(0.6);
    let t = 0;
    while (!(tt.S.piece !== end.id && tt.layout.pieces[tt.S.piece].branchId == null && tt.S.d > 6) && t < 20) { tt.step(DT); t += DT; }
    check(tt.S.piece === target.id, `the train did not run out onto the main line (front on piece ${tt.S.piece})`);
    tt.setReverser(-1);
    t = 0;
    while (tt.S.piece !== end.id && t < 30) { tt.step(DT); t += DT; }
    for (let i = 0; i < 20; i++) tt.step(DT);
    tt.setThrottle(0); tt.setBrake(1);
    while (tt.S.speed > 0) tt.step(DT);
    check(tt.S.piece === end.id, `backing up, the front ended on piece ${tt.S.piece}, not the siding`);
    const want = expected(), got = tt.cars();
    const gap = Math.max(...got.map((c, i) => Math.hypot(c.x - want[i].x, c.z - want[i].z)));
    check(gap < 1e-6, `backed over the merge, a vehicle is ${gap.toFixed(2)} off the siding`);
    notes.push(`backed off the main line onto the siding, ${gap.toExponential(1)} off its route`);
  }

  // 3. At the buffer: forward holds, reverse backs out.
  {
    const tt = createTrain({ seed: 77 });
    const base = tt.layout.basePieces.find((p) => p.kind === 'straight' && p.len >= 16);
    const point = poseOn(base, 8);
    check(tt.addTrackAt(point.x, point.z).ok, 'no siding for the buffer case');
    const siding = tt.layout.pieces.find((p) => p.branchId === 1 && p.kind === 'straight' && p.next.length === 0);
    tt.S.piece = siding.id; tt.S.d = siding.len - 0.05; tt.S.speed = 1;
    tt.setThrottle(1); tt.step(0.1);
    check(tt.S.ended, 'the train did not stop at the buffer');
    tt.setThrottle(1);
    for (let i = 0; i < 60; i++) tt.step(DT);
    check(tt.S.ended && tt.S.speed === 0 && tt.S.d === siding.len, 'forward, the train pushed through the buffer');
    tt.setReverser(-1);
    for (let i = 0; i < 120; i++) tt.step(DT);
    check(!tt.S.ended && tt.S.d < siding.len - 1, `reversed, the train did not back away from the buffer (d ${tt.S.d.toFixed(2)})`);
    const saved = createTrain({ seed: 77, saved: JSON.parse(JSON.stringify(tt.save())) });
    check(saved.S.dir === -1, 'the reverser setting was not saved');
    notes.push('held at the buffer going forward, backed out in reverse, reverser saved');
  }

  return { pass: !problems.length, detail: (problems.length ? problems.join(' | ') + ' -- ' : '') + notes.join('; ') };
}
