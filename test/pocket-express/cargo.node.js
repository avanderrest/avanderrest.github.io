/* Cargo stations: a platform by the track that serves the businesses standing near it.

   On seed 77, everything unlocked: a forest put down well back from the track stands on its
   own (no platform of its own), and a cargo station beside the track within reach serves it.
   A second cargo station elsewhere serves a sawmill, also standing back. An open wagon
   stopped at the first loads the forest's logs; at the second it sets them down at the
   sawmill. A cargo station with nothing in reach serves nothing. It all saves, and a cargo
   station can be picked, moved and removed like anything else. */
import { createTrain, poseOn, along, COUPLING, CARGO_REACH } from '../../pocket-express/sim.js';

const DT = 1 / 60;
const run = (tt, secs) => { for (let i = 0; i < secs * 60; i++) tt.step(DT); };

// a cargo station beside a straight, and a business of `kind` standing back behind it
function yardWith(tt, kind, avoid) {
  for (const p of tt.layout.pieces.filter((q) => q.kind === 'straight')) {
    for (let d = 2; d <= p.len - 2; d += 2) {
      const q = poseOn(p, d);
      if (avoid.some((a) => Math.hypot(a.x - q.x, a.z - q.z) < 20)) continue;
      for (const side of [1, -1]) {
        const nx = -Math.sin(q.h) * side, nz = Math.cos(q.h) * side;
        const b = tt.addBusinessAt(kind, q.x + nx * 12, q.z + nz * 12);
        if (!b.ok) continue;
        const c = tt.addCargoAt(q.x + nx * 3, q.z + nz * 3);
        if (c.ok) return { business: b.business, cargo: c.cargo };
        tt.remove({ type: 'business', ref: b.business });
      }
    }
  }
  return null;
}
function standAt(tt, x, z) {
  let best = null;
  for (const p of tt.layout.pieces) for (let d = 0; d <= p.len; d += 0.25) {
    const q = poseOn(p, d), dist = Math.hypot(q.x - x, q.z - z);
    if (!best || dist < best.dist) best = { piece: p.id, d, dist };
  }
  const front = along(tt.layout, best, tt.S.cars[0].len / 2);
  tt.S.piece = front.piece; tt.S.d = front.d; tt.S.speed = 0;
}

export default function () {
  const problems = [], notes = [], check = (ok, message) => { if (!ok) problems.push(message); };
  const tt = createTrain({ seed: 77, unlockAll: true });
  const a = yardWith(tt, 'forest', []);
  const b = a && yardWith(tt, 'sawmill', [a.cargo]);
  if (!a || !b) return { pass: false, detail: 'no room for two yards with a business behind each' };
  check(a.business.free && b.business.free, 'a business put down well back from the track got a platform of its own');
  check(tt.servedBy(a.cargo).includes(a.business) && !tt.servedBy(a.cargo).includes(b.business), 'the first cargo station serves the wrong businesses');
  notes.push(`forest ${Math.hypot(a.business.x - a.cargo.x, a.business.z - a.cargo.z).toFixed(1)} from its cargo station (reach ${CARGO_REACH})`);

  // an open wagon in front of the engine
  const ahead = along(tt.layout, { piece: tt.S.piece, d: tt.S.d }, 6);
  const q = poseOn(tt.layout.pieces[ahead.piece], ahead.d);
  tt.addWagonAt('open', q.x, q.z);
  tt.setThrottle(0.3);
  for (let s = 0; s < 20 && tt.trains.length > 1; s += DT) tt.step(DT);
  tt.setThrottle(0); tt.setBrake(1); run(tt, 1); tt.setBrake(0);
  check(tt.S.cars[0].kind === 'open', `the wagon was not coupled on: ${tt.S.cars.map((c) => c.kind).join()}`);

  standAt(tt, a.cargo.x, a.cargo.z);
  run(tt, 3);
  const w = tt.S.cars[0];
  check(w.load && w.load.good === 'logs' && w.load.n === 4, `at the forest's cargo station the wagon holds ${JSON.stringify(w.load)}`);
  standAt(tt, b.cargo.x, b.cargo.z);
  run(tt, 3);
  check(!w.load && (b.business.inbox.logs || 0) + (b.business.stock.planks || 0) === 4 && tt.delivered.logs === 4,
    `at the sawmill's cargo station: wagon ${JSON.stringify(w.load)}, sawmill ${JSON.stringify(b.business.inbox)}`);
  notes.push('4 logs loaded at one cargo station and set down at the other');

  // it saves, and can be picked, moved, removed
  const kept = JSON.parse(JSON.stringify(tt.save()));
  const back = createTrain({ seed: 77, saved: kept, unlockAll: true });
  check(JSON.stringify(back.save()) === JSON.stringify(kept) && back.layout.cargo.length === 2
    && back.layout.businesses.every((x) => x.free), 'cargo stations or free-standing businesses did not round-trip');
  const sel = tt.pickAt(a.cargo.x, a.cargo.z);
  check(sel && sel.type === 'cargo', `picking the cargo station gave ${sel && sel.type}`);
  check(tt.remove(sel).ok && tt.layout.cargo.length === 1 && tt.servedBy(b.cargo).length === 1, 'removing the cargo station went wrong');

  return { pass: !problems.length, detail: (problems.length ? problems.join(' | ') + ' -- ' : '') + notes.join('; ') + '; saved, picked, removed' };
}
