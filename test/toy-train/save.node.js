/* The train is where you left it, on the table you left it on.

   Drive part of the way round, save, and hand the save to a fresh sim on the same seed: it
   saves back identical, at rest with the throttle shut, and the two then run on alike under
   the same driving. The same save offered to another seed's table is ignored (its position
   would mean nothing there), and so is a damaged one. */
import { createTrain } from '../../toy-train/sim.js';

const DT = 1 / 60;
const run = (tt, secs, throttle) => { tt.setThrottle(throttle); for (let i = 0; i < secs * 60; i++) tt.step(DT); };
const stop = (tt) => { tt.setThrottle(0); tt.setBrake(1); while (tt.S.speed > 0) tt.step(DT); tt.setBrake(0); };

export default function () {
  const problems = [];
  const a = createTrain({ seed: 77 });
  run(a, 25, 0.8); stop(a);
  const kept = JSON.parse(JSON.stringify(a.save()));

  const b = createTrain({ seed: 77, saved: kept });
  if (JSON.stringify(b.save()) !== JSON.stringify(kept)) problems.push(`restored as ${JSON.stringify(b.save())}, saved as ${JSON.stringify(kept)}`);
  if (b.S.speed !== 0 || b.S.throttle !== 0) problems.push('came back moving');
  if (b.S.laps !== a.S.laps) problems.push(`laps ${a.S.laps} came back as ${b.S.laps}`);
  run(a, 12, 1); run(b, 12, 1);
  const pa = a.cars()[0], pb = b.cars()[0], drift = Math.hypot(pa.x - pb.x, pa.z - pb.z);
  if (drift > 0.01) problems.push(`after 12s more the two are ${drift.toFixed(3)} apart`);

  const other = createTrain({ seed: 78, saved: kept }), fresh = createTrain({ seed: 78 });
  if (JSON.stringify(other.save()) !== JSON.stringify(fresh.save())) problems.push("seed 78 took seed 77's save");
  const legacy = { v: 1, seed: 77, piece: kept.piece, d: kept.d, odo: kept.odo };
  const migrated = createTrain({ seed: 77, saved: legacy });
  if (migrated.S.piece !== legacy.piece || migrated.S.d !== legacy.d || migrated.S.odo !== legacy.odo) {
    problems.push('a v1 save did not carry its train position into the new format');
  }
  const oldBranchBase = a.layout.basePieces.find((piece) => piece.kind === 'straight' && piece.len >= 16);
  const oldV2 = {
    v: 2, seed: 77, piece: 0, d: 0, odo: 0, laps: 0, ended: false,
    branches: [{ id: 1, baseId: oldBranchBase.id, d: 8, side: -1, length: 16, active: true }],
    scenery: a.layout.scenery,
  };
  const migratedV2 = createTrain({ seed: 77, saved: oldV2 });
  if (migratedV2.layout.branches[0]?.path?.length !== 1 || migratedV2.layout.branches[0].path[0].turn !== 0) {
    problems.push('a v2 siding did not migrate to a straight v3 path');
  }
  for (const broken of [{ ...kept, piece: 999 }, { ...kept, d: -4 }, { ...kept, v: 0 }, { ...kept, odo: 'far' }]) {
    const c = createTrain({ seed: 77, saved: broken });
    if (JSON.stringify(c.save()) !== JSON.stringify(createTrain({ seed: 77 }).save())) problems.push(`a damaged save was used: ${JSON.stringify(broken)}`);
  }

  return {
    pass: !problems.length,
    detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
      `saved on piece ${kept.piece} at ${kept.d}, ${kept.odo} run (${a.layout.length.toFixed(0)} a lap); restored identical, ${drift.toExponential(1)} apart 12s on; v1/v2 migrated, another seed and four damaged saves ignored`,
  };
}
