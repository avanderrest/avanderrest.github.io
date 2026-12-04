/* A postie plays the whole of Letters to Ashfield, through the same verbs the page calls.

   In Node: every door, person and Edith spot can be walked to from the post office; then a
   bot walks the round (every bag, every door, one wrong door on purpose), and between bags
   works each open case through its steps: it finds the gnome and takes him home, follows
   Biscuit's trail, photographs the violets and shows Ada, mends the clock by trying gears,
   waits for Marmalade at each of her spots, stands on Edith's four spots, opens the mill and
   rings the bell. Then it photographs every sight for the album. Every case must close and
   every sight be caught, all on foot (it never teleports), and the detail says how far and
   how long it walked. */
import { createAshfield, EYE, FOV, route } from '../../letters-to-ashfield/sim.js';
import { PLACES, placeBy, doorStep, CASES, EDITH, SUBJECTS, SIGHTS, LOCK, SYMBOLS, CLOCK, PEOPLE, START, ROUTINES } from '../../letters-to-ashfield/content.js';

const DT = 1 / 20;
const d2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function walkTo(w, x, z, near = 0) {
  if (d2(w.P, { x, z }) <= Math.max(near, 0.05)) return true;
  if (!w.goTo(x, z, near)) return false;
  for (let i = 0; i < 40000 && w.P.path; i++) w.step(DT);
  return d2(w.P, { x, z }) <= near + 0.8;
}
const poseAt = (w, p, y) => {
  const dx = p.x - w.P.x, dz = p.z - w.P.z, r = Math.hypot(dx, dz);
  return { x: w.P.x, z: w.P.z, yaw: Math.atan2(-dx, -dz), pitch: Math.atan2((y ?? 0.5) - EYE, r), fov: FOV, aspect: 1.5 };
};
// stand somewhere the subject can be seen from, and take its picture
export function photograph(w, id, tries = 6) {
  const s = SUBJECTS[id];
  for (let t = 0; t < tries; t++) {
    const pts = w.subjectPoints(id);
    if (!pts.length) { for (let i = 0; i < 40; i++) w.step(0.25); continue; }
    const p = pts[0];
    const spots = [];
    for (const r of [2.5, 3.5, 5, 7, 9]) for (let k = 0; k < 16; k++) {
      const a = k / 16 * Math.PI * 2, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r;
      if (!w.walkableAt(x, z) || r > s.range * 0.9) continue;
      spots.push({ x, z, d: d2(w.P, { x, z }) });
    }
    spots.sort((a, b) => a.d - b.d);
    for (const sp of spots.slice(0, 12)) {
      const pose = { ...poseAt({ P: sp }, p, s.y) };
      if (!w.framed(pose).includes(id)) continue;
      if (!walkTo(w, sp.x, sp.z)) continue;
      const now = w.subjectPoints(id)[0];
      if (!now) break;
      const shot = w.snap(poseAt(w, now, s.y));
      if (shot.photo.subs.includes(id)) return shot.photo;
      break;
    }
  }
  return null;
}
// find someone: walk to where they are (they may be walking), or knock if they are indoors
export function reach(w, id) {
  for (let tries = 0; tries < 8; tries++) {
    const p = w.people[id];
    if (p.inside) {
      const st = doorStep(placeBy[p.inside]);
      if (!walkTo(w, st.x, st.z, 0.4)) return false;
      if (w.people[id].inside) w.knock(w.people[id].inside, id);
      for (let i = 0; i < 4; i++) w.step(DT);
    }
    const q = w.people[id];
    if (Math.hypot(q.x - w.P.x, q.z - w.P.z) < 2.1) return true;
    walkTo(w, q.x, q.z, 1.4);
    const r = w.people[id];
    if (!r.inside && Math.hypot(r.x - w.P.x, r.z - w.P.z) < 2.1) return true;
  }
  return false;
}
const talkTo = (w, id) => reach(w, id) && w.talk(id).ok;

export function play({ seed = 1, rounds = 8 } = {}) {
  const w = createAshfield({});
  w.seedDice(seed);
  w.newGame();
  const problems = [], log = [];
  let wrongTried = false;
  const deliverAll = () => {
    let guard = 0;
    while (w.S.bag.length && guard++ < 40) {
      const it = w.S.bag[0], p = placeBy[it.to], st = doorStep(p);
      if (!walkTo(w, st.x, st.z, 0.3)) { problems.push(`could not walk to ${p.name}'s door`); return; }
      if (!wrongTried) {
        wrongTried = true;
        const other = PLACES.find((q) => q.addr && q.id !== it.to);
        if (w.deliver(it.id, other.id).ok) problems.push('a wrong door took the post');
      }
      const r = w.deliver(it.id, it.to);
      if (!r.ok) { problems.push(`${it.id} refused at ${p.name}`); return; }
    }
  };
  function work(c) {
    const st = w.S.cases[c.id]; if (!st || st.done) return false;
    const g = c.steps[st.step].goal, before = st.step;
    if (g.take) { const gn = w.gnome(); if (walkTo(w, gn.x, gn.z, 1.8)) w.take(g.take); }
    else if (g.give) { if (reach(w, g.to)) w.give(g.to); else problems.push(`could not find ${g.to}`); }
    else if (g.photo) { if (!photograph(w, g.photo)) problems.push(`could not photograph ${g.photo}`); }
    else if (g.photos) {
      for (const s of g.photos) {
        if (w.flag('p:' + s)) continue;
        // go to where she will sit, and wait for her
        const spot = { 'cat@bakery': [31.5, 76], 'cat@forge': [78.8, 45.6], 'cat@plough': [66.2, 64.9], 'cat@mill': [97, 39.5] }[s];
        walkTo(w, spot[0], spot[1], 3.5);
        for (let i = 0; i < 4000 && !w.subjectPoints(s).length; i++) w.step(DT);
        const ph = photograph(w, s, 2);
        if (!ph) problems.push(`missed Marmalade at ${s}`);
      }
    }
    else if (g.show) { const ph = w.S.photos.find((p) => p.subs.includes(g.show)); if (ph && reach(w, g.to)) w.show(ph.n, g.to); else problems.push(`could not show ${g.to}`); }
    else if (g.solve === 'clock') {
      const st2 = doorStep(placeBy.church);
      if (walkTo(w, st2.x, st2.z, 0.5) && w.options(w.nearest()).some((o) => o.verb === 'tower')) {
        // try every gear in turn, as a player tapping pegs would
        outer: for (const a of CLOCK.sizes) for (const b of CLOCK.sizes) for (const cc of CLOCK.sizes) {
          w.setGear(0, a); w.setGear(1, b); if (w.setGear(2, cc).solved) break outer;
        }
      } else problems.push('the tower door would not open');
    }
    else if (g.solve === 'lock') {
      const st2 = doorStep(placeBy.mill);
      if (walkTo(w, st2.x, st2.z, 0.5)) LOCK.forEach((sym, i) => { let k = 0; while (SYMBOLS[w.S.dials[i]] !== sym && k++ < 8) w.turnDial(i, 1); });
    }
    else if (g.rephoto) {
      for (const e of EDITH) {
        if (w.S.marks[e.n]) continue;
        if (!walkTo(w, e.x, e.z, 0.4)) { problems.push(`could not reach Edith's spot ${e.n}`); continue; }
        w.snap({ x: w.P.x, z: w.P.z, yaw: e.yaw, pitch: e.pitch, fov: FOV, aspect: 1.5 });
        if (!w.S.marks[e.n]) problems.push(`stood on Edith's spot ${e.n} and it did not count`);
      }
    }
    else if (g.talk) { if (!talkTo(w, g.talk)) problems.push(`could not find ${g.talk}`); }
    else if (g.ring) { if (walkTo(w, 56, 40.2, 1)) w.ring(); }
    else if (g.deliver) deliverAll();
    const now = w.S.cases[c.id];
    return now.done || now.step !== before;
  }
  for (let r = 0; r < rounds; r++) {
    const pd = doorStep(placeBy.post);
    if (!walkTo(w, pd.x, pd.z, 0.3)) { problems.push('could not get back to the post office'); break; }
    if (!w.collectBag().ok) { problems.push(`round ${r + 1}: no bag`); break; }
    deliverAll();
    for (let pass = 0; pass < 12; pass++) {
      let moved = false;
      for (const c of CASES) if (work(c)) moved = true;
      deliverAll();
      if (!moved) break;
    }
    log.push(`r${r + 1}:${w.S.cases ? CASES.filter((c) => w.S.cases[c.id]?.done).length : 0}`);
  }
  return { w, problems, log };
}

export default function () {
  const problems = [];
  // everything can be reached on foot from the post office
  for (const p of PLACES) if (p.door) { const s = doorStep(p); if (!route(START.x, START.z, s.x, s.z, 0.3)) problems.push(`${p.name}: no way to its door`); }
  for (const [id, list] of Object.entries(ROUTINES)) for (const sl of list) {
    const at = sl.in ? doorStep(placeBy[sl.in]) : { x: sl.at[0], z: sl.at[1] };
    if (!route(START.x, START.z, at.x, at.z, 0)) problems.push(`${id} at ${sl.t}: (${at.x},${at.z}) cannot be reached`);
  }
  for (const e of EDITH) if (!route(START.x, START.z, e.x, e.z, 0.4)) problems.push(`Edith's spot ${e.n} cannot be reached`);
  // the camera does not see through the back of its head
  {
    const w = createAshfield({});
    const clockAhead = w.framed({ x: 50, z: 22, yaw: 0.5, pitch: 0.6, fov: FOV, aspect: 1.5 });
    const clockBehind = w.framed({ x: 50, z: 22, yaw: 0.5 + Math.PI, pitch: 0.6, fov: FOV, aspect: 1.5 });
    if (!clockAhead.includes('clock')) problems.push(`facing the tower missed the clock (${clockAhead})`);
    if (clockBehind.includes('clock')) problems.push('the clock was caught from behind');
    const throughWall = w.framed({ x: 46, z: 76, yaw: 0, pitch: 0.1, fov: FOV, aspect: 1.5 });     // behind the post office, facing the postbox
    if (throughWall.includes('postbox')) problems.push('photographed the postbox through the post office');
  }
  const notes = [];
  for (const seed of [1, 2]) {
    const { w, problems: pr, log } = play({ seed, rounds: 8 });
    problems.push(...pr.map((p) => `seed ${seed}: ${p}`));
    const open = CASES.filter((c) => !w.S.cases[c.id]?.done).map((c) => `${c.id}@${w.S.cases[c.id]?.step ?? '-'}`);
    if (open.length) problems.push(`seed ${seed}: cases left open: ${open.join(', ')}`);
    // the album
    for (const s of SIGHTS) if (!w.S.sights[s]) {
      // some sights keep hours (Ada and Tom sit on the bench in the afternoon): wait for them
      for (let i = 0; i < 2400 && !w.subjectPoints(s).length; i++) w.step(0.25);
      photograph(w, s);
    }
    const missing = SIGHTS.filter((s) => !w.S.sights[s]);
    if (missing.length) problems.push(`seed ${seed}: sights never caught: ${missing.join(', ')}`);
    if (!w.flag('rang')) problems.push(`seed ${seed}: the bell never rang`);
    const kn = w.S.knocks || 0;
    notes.push(`seed ${seed}: ${log.join(' ')}; ${Math.round(w.S.walked)} m walked in ${Math.round(w.S.t / 60)} min; ${w.S.photos.length} photos, ${Object.keys(w.S.sights).length}/${SIGHTS.length} sights, ${w.S.wrong} wrong door`);
  }
  return { pass: !problems.length, detail: [...problems.slice(0, 12), ...notes].join('; ') };
}
