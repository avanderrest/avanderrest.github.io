/* Nothing passes through anything else (2026-12-04, after a poker chip flickered through
   another on Workbench Sprint).

   1. Props that overlap rest on each other: a prop whose footprint crosses one laid down
      before it is lifted onto it or leans on it (propPoses), never sunk into it.
   2. Cars stay out of each other: through a crowded race, two cars' bodies (each two circles
      down its length) never sink more than a couple of units into each other, and no car's
      body sinks into a solid prop it is not over.
   3. Raised track keeps its cars on it, nose included: no car's corner pokes through a wall.
   (Faces sharing a plane inside a model are checked by eye in models.js; the comments there
   say which ones were moved.) */
import { createRacers } from '../../toy-racers/sim.js';

export default function () {
  const problems = [];
  const notes = [];
  const base = createRacers({});
  const L = 46, W = 26, BR = W / 2, BT = L / 2 - W / 2;
  const body = (c) => [[c.x + Math.cos(c.ang) * BT, c.y + Math.sin(c.ang) * BT], [c.x - Math.cos(c.ang) * BT, c.y - Math.sin(c.ang) * BT]];

  for (const def of base.TRACKS) {
    // 1. overlapping props rest on each other
    const props = base.trackProps(def);
    const poses = base.propPoses(def);
    const fp = props.map((p) => {
      const k = base.PROP_KINDS[p.img];
      if (!k || p.under) return null;
      const s = p.s || 1, a = ((k[3] + (p.rot || 0)) * Math.PI) / 180, len = k[0] * s, r = (k[1] * s) / 2;
      return { a, len, r, x: p.x, y: p.y };
    });
    const seg = (f, t) => [f.x + Math.cos(f.a) * t, f.y + Math.sin(f.a) * t];
    for (let i = 0; i < props.length; i++) {
      for (let j = 0; j < i; j++) {
        const a = fp[i], b = fp[j];
        if (!a || !b) continue;
        let touching = false;
        for (let t = -a.len / 2 + a.r; t <= a.len / 2 - a.r + 0.01 && !touching; t += 3) {
          const [x, y] = seg(a, t);
          for (let u = -b.len / 2 + b.r; u <= b.len / 2 - b.r + 0.01; u += 3) {
            const [bx, by] = seg(b, u);
            if (Math.hypot(x - bx, y - by) < a.r + b.r - 2) { touching = true; break; }
          }
        }
        if (touching && !poses[i].base && !poses[i].pitch) problems.push(`${def.id}: ${props[i].img} sinks into ${props[j].img}`);
      }
    }

    // 2 and 3. a crowded race
    const R = createRacers({}); R.seedDice(11);
    R.setupRace(R.TRACKS.find((t) => t.id === def.id), { laps: 2, cls: 'hard', colour: 'red' });
    const you = R.state.player;
    you.ai = { skill: 1, nerve: 0.9, line: 0, rubber: 0, t: 0 }; you.isPlayer = false;
    R.state.countdown = 0;
    const tr = R.state.track;
    let carSink = 0, propSink = 0, wallPoke = 0;
    for (let i = 0; i < 120 * 25; i++) {
      R.tick(R.STEP);
      const cars = R.state.cars;
      for (let a = 0; a < cars.length; a++) {
        for (let b = a + 1; b < cars.length; b++) {
          if (cars[a].air !== cars[b].air || Math.abs(cars[a].z - cars[b].z) > 14) continue;
          for (const [ax, ay] of body(cars[a])) for (const [bx, by] of body(cars[b])) carSink = Math.max(carSink, 2 * BR - Math.hypot(ax - bx, ay - by));
        }
        const c = cars[a];
        for (const pr of R.state.props) {
          if (c.z >= pr.top - 1 || (pr.under && c.onTrack)) continue;
          for (const [x, y] of body(c)) propSink = Math.max(propSink, pr.r + BR - Math.hypot(x - pr.x, y - pr.y));
        }
        const p = tr.pts[c.si];
        if (c.onTrack && p.h > 5) {   // past the barrier's tapered start
          const rel = c.ang - p.ang;
          const reach = Math.abs(Math.sin(rel)) * L / 2 + Math.abs(Math.cos(rel)) * W / 2;
          wallPoke = Math.max(wallPoke, Math.abs(c.off) + reach - (p.w + 6));
        }
      }
    }
    // about a step's travel at closing speed is allowed before the push lands
    if (carSink > 5) problems.push(`${def.id}: two cars sank ${carSink.toFixed(1)} into each other`);
    if (propSink > 5) problems.push(`${def.id}: a car sank ${propSink.toFixed(1)} into a prop`);
    if (wallPoke > 3) problems.push(`${def.id}: a car poked ${wallPoke.toFixed(1)} through a raised wall`);
    notes.push(`${def.id} cars ${carSink.toFixed(1)}, props ${propSink.toFixed(1)}, walls ${wallPoke.toFixed(1)}`);
  }
  return { pass: !problems.length, detail: problems.length ? problems.join('; ') : notes.join('; ') };
}
