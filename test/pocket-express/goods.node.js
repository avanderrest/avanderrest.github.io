/* Goods: wagons couple on, load at one business, are set down at another, and earn unlocks.

   On seed 77: a forest and a sawmill beside the loop, and an open wagon standing on the line
   ahead of the train. Driven gently into it, the train couples it on (and stays a train: the
   wagon goes in front). At full speed it couples just the same. Stood beside the forest, the wagon fills
   with logs; beside the sawmill it sets them down, they count as deliveries, and the sawmill
   turns them into planks. Uncoupling at a stand leaves the wagon behind; reversing gently into
   it couples it at the other end. Enough planks delivered unlock the cottage, which can then
   be built; with unlockAll everything can be built from the start. All of it saves. */
import { createTrain, poseOn, along, COUPLING } from '../../pocket-express/sim.js';

const DT = 1 / 60;
const run = (tt, secs) => { for (let i = 0; i < secs * 60; i++) tt.step(DT); };

// a business of this kind beside any straight with room for it
function placeBusiness(tt, kind, avoid = []) {
  for (const p of tt.layout.pieces.filter((q) => q.kind === 'straight')) {
    for (let d = 2; d <= p.len - 2; d += 2) {
      const q = poseOn(p, d);
      if (avoid.some((a) => Math.hypot(a.x - q.x, a.z - q.z) < 12)) continue;
      for (const off of [5, -5]) {
        const r = tt.addBusinessAt(kind, q.x - Math.sin(q.h) * off, q.z + Math.cos(q.h) * off);
        if (r.ok) return tt.layout.businesses.find((b) => b.id === r.id);
      }
    }
  }
  return null;
}
// Stand the train so that its vehicle i has its middle beside (x, z).
function standBeside(tt, i, x, z) {
  let best = null;
  for (const p of tt.layout.pieces) for (let d = 0; d <= p.len; d += 0.25) {
    const q = poseOn(p, d), dist = Math.hypot(q.x - x, q.z - z);
    if (!best || dist < best.dist) best = { piece: p.id, d, dist };
  }
  const cars = tt.S.cars;
  let ahead = cars[i].len / 2;
  for (let k = 0; k < i; k++) ahead += cars[k].len + COUPLING;
  const front = along(tt.layout, best, ahead);
  tt.S.piece = front.piece; tt.S.d = front.d; tt.S.speed = 0;
}

export default function () {
  const problems = [], notes = [], check = (ok, message) => { if (!ok) problems.push(message); };
  const events = [];
  const tt = createTrain({ seed: 77, on: (e, data) => events.push({ e, ...data }) });
  check(!tt.isUnlocked('cottage') && tt.isUnlocked('forest'), 'the cottage was unlocked from the start, or the forest was not');

  // 1. couple a wagon on, gently
  const start = poseOn(tt.layout.pieces[tt.S.piece], tt.S.d);
  const ahead = along(tt.layout, { piece: tt.S.piece, d: tt.S.d }, 10);
  const spot = poseOn(tt.layout.pieces[ahead.piece], ahead.d);
  check(tt.addWagonAt('open', spot.x, spot.z).ok, 'could not put a wagon on the line');
  check(!tt.addWagonAt('open', spot.x, spot.z).ok, 'a second wagon was put on top of the first');
  check(tt.trains.length === 2, `${tt.trains.length} trains after one wagon`);
  tt.setThrottle(0.25);
  let t = 0, wagonBefore = null;
  while (tt.trains.length > 1 && t < 20) {
    wagonBefore = tt.cars().find((c) => c.kind === 'open');
    tt.step(DT); t += DT;
  }
  // coupling must not make the wagon jump: it is where it stood, give or take one step's run
  const wagonAfter = tt.cars().find((c) => c.kind === 'open');
  const jump = Math.hypot(wagonAfter.x - wagonBefore.x, wagonAfter.z - wagonBefore.z);
  check(jump < 0.05, `coupling moved the wagon ${jump.toFixed(3)}`);
  tt.setThrottle(0); tt.setBrake(1); run(tt, 2); tt.setBrake(0);
  check(tt.trains.length === 1 && tt.S.cars.map((c) => c.kind).join() === 'open,loco,carriage,carriage',
    `after the gentle run the train is ${tt.S.cars.map((c) => c.kind).join()} (${tt.trains.length} trains)`);
  notes.push(`coupled after ${t.toFixed(1)}s from ${Math.hypot(spot.x - start.x, spot.z - start.z).toFixed(0)} away`);

  // 2. at full speed it still couples (her call: buffers meeting always couple), and the
  //    train slows by the weight it has taken on
  {
    const fast = createTrain({ seed: 77, on: (e) => events.push({ e, fast: true }) });
    const far = along(fast.layout, { piece: fast.S.piece, d: fast.S.d }, 40);
    const q = poseOn(fast.layout.pieces[far.piece], far.d);
    fast.addWagonAt('flat', q.x, q.z);
    fast.setThrottle(1);
    let s = 0, before = 0;
    while (!events.some((ev) => ev.fast && ev.e === 'couple') && s < 30) { before = fast.S.speed; fast.step(DT); s += DT; }
    check(fast.trains.length === 1 && fast.S.cars[0].kind === 'flat' && fast.S.speed < before,
      `at ${before.toFixed(1)} the train did not couple the wagon (${fast.trains.length} trains)`);
  }

  // 3. load at the forest, set down at the sawmill
  const forest = placeBusiness(tt, 'forest');
  const sawmill = forest && placeBusiness(tt, 'sawmill', [forest]);
  if (!forest || !sawmill) return { pass: false, detail: 'could not place a forest and a sawmill' };
  standBeside(tt, 0, forest.x, forest.z);
  run(tt, 3);
  const wagon = tt.S.cars[0];
  check(wagon.load && wagon.load.good === 'logs' && wagon.load.n === 4, `at the forest the wagon holds ${JSON.stringify(wagon.load)}`);
  standBeside(tt, 0, sawmill.x, sawmill.z);
  run(tt, 3);
  check(!wagon.load && tt.delivered.logs === 4 && events.filter((ev) => ev.e === 'deliver').length === 4,
    `at the sawmill: wagon ${JSON.stringify(wagon.load)}, delivered ${JSON.stringify(tt.delivered)}`);
  run(tt, 18);
  check((sawmill.stock.planks || 0) === 4 && !sawmill.inbox.logs, `the sawmill made ${sawmill.stock.planks} planks, ${sawmill.inbox.logs} logs left`);
  notes.push(`4 logs loaded at the forest, delivered, sawn into ${sawmill.stock.planks} planks`);

  // 4. uncouple, then reverse into it
  standBeside(tt, 0, forest.x, forest.z);
  const cut = tt.cars();
  const between = { x: (cut[0].x + cut[1].x) / 2, z: (cut[0].z + cut[1].z) / 2 };
  const split = tt.uncoupleAt(between.x, between.z);
  check(split.ok && tt.trains.length === 2 && tt.S.cars[0].kind === 'loco', `uncoupling gave ${JSON.stringify(split)}`);
  // the wagon was in front: back away from it, stop, then drive gently up to it again
  tt.setReverser(-1); tt.setThrottle(0.3); run(tt, 2); tt.setThrottle(0); tt.setBrake(1); run(tt, 1); tt.setBrake(0);
  check(tt.trains.length === 2, 'backing away from the wagon took it along');
  tt.setReverser(1); tt.setThrottle(0.25);
  t = 0;
  while (tt.trains.length > 1 && t < 20) { tt.step(DT); t += DT; }
  tt.setThrottle(0); tt.setBrake(1); run(tt, 2); tt.setBrake(0);
  check(tt.trains.length === 1 && tt.S.cars[0].kind === 'open', 'driving back up to the wagon did not couple it again');
  // and a van put down behind the train is coupled by reversing onto it
  const behindSpot = along(tt.layout, { piece: tt.S.piece, d: tt.S.d }, -20);
  const bq = poseOn(tt.layout.pieces[behindSpot.piece], behindSpot.d);
  check(tt.addWagonAt('van', bq.x, bq.z).ok, 'could not put a van behind the train');
  tt.setReverser(-1); tt.setThrottle(0.25);
  t = 0;
  while (tt.trains.length > 1 && t < 25) { tt.step(DT); t += DT; }
  tt.setThrottle(0); tt.setBrake(1); run(tt, 2); tt.setBrake(0);
  check(tt.trains.length === 1 && tt.S.cars[tt.S.cars.length - 1].kind === 'van',
    `reversing onto the van: ${tt.S.cars.map((c) => c.kind).join()}`);
  notes.push(`uncoupled and recoupled; reversed onto a van: ${tt.S.cars.map((c) => c.kind).join(' ')}`);

  // 5. it all saves
  const kept = JSON.parse(JSON.stringify(tt.save()));
  const back = createTrain({ seed: 77, saved: kept });
  check(JSON.stringify(back.save()) === JSON.stringify(kept), 'businesses, wagons and deliveries did not round-trip');
  check(back.layout.businesses.length === 2 && back.delivered.logs === 4, 'the restored railway lost its businesses or deliveries');

  // 6. unlocks
  const yard = placeBusiness(back, 'yard', back.layout.businesses);
  if (!yard) return { pass: false, detail: problems.concat('no room for a builders\' yard').join(' | ') };
  const s7 = back.save();
  s7.delivered.planks = 7;
  const unlocked = [];
  const u = createTrain({ seed: 77, saved: s7, on: (e, data) => { if (e === 'unlock') unlocked.push(data.kind); } });
  check(u.addSceneryAt('cottage', 0, 0).reason === 'locked', 'a locked cottage could be built');
  const uy = u.layout.businesses.find((b) => b.kind === 'yard');
  // a flat wagon of planks, standing beside the yard on its own
  let placed = null;
  for (const p of u.layout.pieces) {
    for (let d = 0; d <= p.len && !placed; d += 0.5) {
      const q = poseOn(p, d);
      if (Math.hypot(q.x - uy.x, q.z - uy.z) < 2.6 && u.addWagonAt('flat', q.x, q.z).ok) placed = q;
    }
    if (placed) break;
  }
  check(!!placed, 'could not stand a flat wagon beside the yard');
  if (placed) {
    const flat = u.trains.find((tr) => tr.cars[0].kind === 'flat');
    flat.cars[0].load = { good: 'planks', n: 1 };
    run(u, 2);
    check(unlocked.includes('cottage') && u.isUnlocked('cottage'), `one more plank unlocked ${JSON.stringify(unlocked)}`);
    let built = false;
    for (let x = -30; x <= 30 && !built; x += 2) for (let z = -30; z <= 30 && !built; z += 2) built = u.addSceneryAt('cottage', x, z).ok;
    check(built, 'the unlocked cottage could not be built anywhere');
    notes.push('the 8th plank unlocked the cottage, then built');
  }
  const all = createTrain({ seed: 77, unlockAll: true });
  check(['church', 'quarry', 'brickworks', 'windmill'].every((k) => all.isUnlocked(k)) && all.locked().length === 0,
    'unlockAll left something locked');

  return { pass: !problems.length, detail: (problems.length ? problems.join(' | ') + ' -- ' : '') + notes.join('; ') };
}
