/* Picking things up: move, turn and remove; couple and uncouple from the train itself.

   On seed 77, with everything unlocked: a cottage, a station, a sawmill and a loose van.
   Each can be picked by a point on it. Moving the cottage to clear grass moves it, and onto
   the track is refused; turning it is a quarter turn. A station turned stands on the other
   side of the track, facing the other way. A business moved keeps its stock. A preview
   (commit false) never moves anything. The van moves along the track; the engine's train
   cannot be moved or removed. Couple, with the van standing a few units behind the train,
   slides the van up and joins it; Uncouple at that coupling leaves it standing again.
   Reversing into a wagon couples it at any speed. Remove takes things away. */
import { createTrain, poseOn, along } from '../../pocket-express/sim.js';

const DT = 1 / 60;

function besideStraights(tt, fn) {
  for (const p of tt.layout.pieces.filter((q) => q.kind === 'straight')) {
    for (let d = 2; d <= p.len - 2; d += 2) {
      const q = poseOn(p, d);
      for (const off of [5, -5]) if (fn(q.x - Math.sin(q.h) * off, q.z + Math.cos(q.h) * off)) return true;
    }
  }
  return false;
}

export default function () {
  const problems = [], notes = [], check = (ok, message) => { if (!ok) problems.push(message); };
  const tt = createTrain({ seed: 77, unlockAll: true });

  // a cottage: pick, preview, move, refuse the track, turn
  let cottage = null;
  for (let x = -12; x <= 12 && !cottage; x += 2) for (let z = -12; z <= 12 && !cottage; z += 2) {
    const r = tt.addSceneryAt('cottage', x, z);
    if (r.ok) cottage = r.item;
  }
  if (!cottage) return { pass: false, detail: 'no room for a cottage' };
  const sel = tt.pickAt(cottage.x + 0.3, cottage.z - 0.2);
  check(sel && sel.type === 'scenery' && sel.ref === cottage, `picking the cottage gave ${sel && sel.type}`);
  const was = { x: cottage.x, z: cottage.z };
  let target = null;
  for (let x = -14; x <= 14 && !target; x += 2) for (let z = -14; z <= 14 && !target; z += 2) {
    if (Math.hypot(x - was.x, z - was.z) > 6 && tt.moveTo(sel, x, z, false).ok) target = { x, z };
  }
  check(!!target && cottage.x === was.x && cottage.z === was.z, 'a preview moved the cottage, or nowhere was clear');
  if (target) {
    check(tt.moveTo(sel, target.x, target.z).ok && cottage.x === target.x && cottage.z === target.z, 'the cottage did not move');
  }
  const rail = poseOn(tt.layout.pieces[0], 4);
  check(!tt.moveTo(sel, rail.x, rail.z).ok && cottage.x === (target || was).x, 'the cottage was moved onto the track');
  const rot = cottage.rot;
  tt.rotate(sel);
  check(Math.abs(((cottage.rot - rot + Math.PI * 4) % (Math.PI * 2)) - Math.PI / 2) < 1e-3, `a turn went from ${rot} to ${cottage.rot}`);

  // a station turns to the other side of the track
  besideStraights(tt, (x, z) => tt.addStationAt(x, z).ok);
  const st = tt.layout.stations[0];
  const before = { x: st.x, z: st.z, h: st.h };
  const ssel = tt.pickAt(st.x, st.z);
  check(ssel && ssel.type === 'station', 'the station could not be picked');
  const turned = tt.rotate(ssel);
  if (turned.ok) {
    check(Math.hypot(st.x - before.x, st.z - before.z) > 4 && Math.abs(Math.cos(st.h - before.h) + 1) < 1e-6,
      `the turned station is at (${st.x.toFixed(1)}, ${st.z.toFixed(1)}) facing ${st.h.toFixed(2)}`);
    notes.push('station turned to the other side');
  } else notes.push('no room to turn the station on this seed');

  // a business moved keeps its stock
  besideStraights(tt, (x, z) => tt.addBusinessAt('forest', x, z).ok);
  const forest = tt.layout.businesses[0];
  const bsel = tt.pickAt(forest.x, forest.z);
  check(bsel && bsel.type === 'business' && bsel.ref === forest, 'the forest could not be picked');
  const stock = JSON.stringify(forest.stock);
  let moved = false;
  besideStraights(tt, (x, z) => (Math.hypot(x - forest.x, z - forest.z) > 10 ? (moved = tt.moveTo(bsel, x, z).ok) : false));
  check(moved && JSON.stringify(forest.stock) === stock, `the forest moved ${moved}, stock ${JSON.stringify(forest.stock)}`);

  // a van: moves along the track; Couple and Uncouple from the train
  const behind = along(tt.layout, { piece: tt.S.piece, d: tt.S.d }, -22);
  const bq = poseOn(tt.layout.pieces[behind.piece], behind.d);
  check(tt.addWagonAt('van', bq.x, bq.z).ok, 'could not put a van behind the train');
  const van = tt.trains.find((t) => t.cars[0].kind === 'van');
  const vq = tt.cars().find((c) => c.kind === 'van');
  const vsel = tt.pickAt(vq.x, vq.z);
  check(vsel && vsel.type === 'wagons' && vsel.ref === van, 'the van could not be picked');
  const tsel = tt.pickAt(tt.cars()[0].x, tt.cars()[0].z);
  check(tsel && tsel.type === 'train' && !tt.moveTo(tsel, bq.x, bq.z).ok && !tt.remove(tsel).ok, "the engine's train could be moved or removed");
  check(!tt.canCouple(tt.S), 'Couple offered with the van far behind');
  // move the van up to within a couple of units of the last coach
  const near = along(tt.layout, { piece: tt.S.piece, d: tt.S.d }, -(3.6 + 3.2 * 2 + 0.6 + 1.4 + 2.5));
  const nq = poseOn(tt.layout.pieces[near.piece], near.d);
  check(tt.moveTo(vsel, nq.x, nq.z).ok, 'the van could not be moved up behind the train');
  check(tt.canCouple(tt.S), 'Couple not offered with the van just behind');
  const joined = tt.coupleNear(tt.S);
  check(joined.ok && tt.trains.length === 1 && tt.S.cars[tt.S.cars.length - 1].kind === 'van', `Couple gave ${JSON.stringify(joined)}`);
  const last = tt.cars()[tt.cars().length - 1];
  const tsel2 = tt.pickAt(last.x, last.z);
  check(tsel2.type === 'train' && tsel2.gap === tt.S.cars.length - 2, `clicking the van picked coupling ${tsel2.gap}`);
  const split = tt.uncoupleTrain(tsel2.ref, tsel2.gap);
  check(split.ok && tt.trains.length === 2 && split.rear === 1, `Uncouple gave ${JSON.stringify(split)}`);
  notes.push('van moved up, coupled with Couple, uncoupled at the clicked coupling');

  // reversing into it, briskly, couples: first put it back a little way off
  const away = along(tt.layout, { piece: tt.S.piece, d: tt.S.d }, -22);
  const aq = poseOn(tt.layout.pieces[away.piece], away.d);
  check(tt.moveTo({ type: 'wagons', ref: tt.trains.find((x) => x.cars[0].kind === 'van') }, aq.x, aq.z).ok, 'could not move the van away again');
  tt.setReverser(-1); tt.setThrottle(1);
  let s = 0;
  while (tt.trains.length > 1 && s < 20) { tt.step(DT); s += DT; }
  check(tt.trains.length === 1, 'reversing into the van did not couple it');
  tt.setThrottle(0); tt.setBrake(1); for (let i = 0; i < 120; i++) tt.step(DT); tt.setBrake(0);
  notes.push(`reversed into the van and coupled after ${s.toFixed(1)}s`);

  // remove
  check(tt.remove(sel).ok && !tt.layout.scenery.includes(cottage) && !tt.exists(sel), 'Remove left the cottage');
  check(tt.remove(bsel).ok && !tt.layout.businesses.length, 'Remove left the forest');

  return { pass: !problems.length, detail: (problems.length ? problems.join(' | ') + ' -- ' : '') + 'cottage picked, previewed, moved, kept off the track, turned; forest moved with its stock; ' + notes.join('; ') + '; removed' };
}
