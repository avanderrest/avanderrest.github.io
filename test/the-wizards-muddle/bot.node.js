/* A bot clears five messes through the same verbs as the page.

   It looks from where a player's camera would be (the front of the dollhouse, swung a
   little left or right, higher or lower), and every tap is a ray from that eye: the tap
   lands where the ray first meets a thing or the room, and the things it passes through
   are what lie under the tap. For each riddle it searches with the detector on a coarse
   grid of the room until something is warm, then closes in on whichever neighbour pings
   hotter, waiting for the detector to recharge when it runs dry, and finally taps the
   answer itself. On "under" it digs: picks up whatever is in the way, carries it to a
   clear bit of floor at the front, lets go and lets it settle, then taps again.

   Checks: every riddle is answerable, the heat words get hotter as the tap gets nearer, a
   buried answer reports "under" rather than a find, no mess (forty seeds) is ever more than
   three things deep, the mess settles and stays inside the room, a thing let go of over a
   shelf comes to rest on it, putting things away moves the count and says so, and the owl
   can read most riddles back. Then a tidy: every thing on the floor is carried over a
   surface and let go, and the room's capacity is reported. */
import { createStudy, THINGS, THING, HUNT, ROOM, SURFACES, DEPTH, BODY, guess, scatter, deepest, onFloor, surfaceAt, reach } from '../../the-wizards-muddle/sim.js';

const RANK = { cold: 0, cool: 1, warm: 2, hot: 3, here: 4 };
const EYES = [[0, 5, 12.5], [-6, 4.5, 11], [6, 4.5, 11], [0, 1.6, 11], [-4, 1.2, 10], [4, 1.2, 10], [0, 8, 9]];
const GRID = [];
for (const y of [0.15, 0.6, 1.7, 2.5, 3.5, 4.6]) for (let x = -5.3; x <= 5.3; x += 1.5) GRID.push([x, y, y < 1 ? 0.6 : -2.4]);

// a tap from an eye toward a point: where it lands, and what lies along it
function look(s, eye, at) {
  const dir = [at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]];
  const hits = s.rayHits(eye, dir);
  const things = hits.filter((h) => h.kind);
  const first = hits[0];
  return { point: first ? first.at : at, kinds: things.map((h) => h.kind) };
}

function clear(seed) {
  const ev = {};
  const s = createStudy({ seed, on: (e) => { ev[e] = (ev[e] || 0) + 1; } });
  const problems = [];
  let pings = 0, digs = 0, buried = 0, waits = 0;
  if (!s.settle(12)) problems.push(`seed ${seed}: the mess never settled`);
  for (const it of s.S.items) {
    const [x, y, z] = it.p;
    if (x < ROOM.x0 || x > ROOM.x1 || z < ROOM.z0 || z > ROOM.z1 + 0.6 || y < 0 || y > ROOM.h) problems.push(`${it.kind} out of the room at ${it.p.map((v) => v.toFixed(2))}`);
  }
  const tap = (eye, at) => {
    const L = look(s, eye, at);
    let r = s.ping(L.point, L.kinds);
    while (r.result === 'resting') { s.step(0.5); waits++; r = s.ping(L.point, L.kinds); }
    if (r.result === 'heat') pings++;
    return r;
  };
  let spare = 0;
  const clearSpot = () => { spare++; return [-5 + (spare * 1.37) % 10, 1.2, 2.2 - (spare % 3) * 0.35]; };
  for (let n = 0; n < HUNT; n++) {
    const c = s.next();
    if (!c) { problems.push(`no riddle ${n + 1}`); break; }
    const eye = EYES[0];
    // grid until warm
    let best = null, found = false;
    for (const at of GRID) {
      const r = tap(eye, at);
      if (r.result === 'found') { found = true; break; }
      if (r.result === 'under' || (r.result === 'heat' && RANK[r.level] >= 3)) { best = { at, r }; break; }
      if (r.result === 'heat' && (!best || r.d < best.r.d)) best = { at, r };
    }
    // close in: step toward whichever neighbour is hotter
    if (!found && best) {
      let at = best.at.slice(), step = 0.8;
      for (let k = 0; k < 10; k++) {
        let bestN = null;
        for (const [dx, dy] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
          const nx = [at[0] + dx, Math.max(0.1, at[1] + dy), at[2]];
          const r = tap(eye, nx);
          if (r.result === 'found') { found = true; break; }
          if (r.result === 'heat' && (!bestN || r.d < bestN.d)) bestN = { at: nx, d: r.d };
          if (r.result === 'under') { bestN = { at: nx, d: 0 }; break; }
        }
        if (found || !bestN || bestN.d < 0.5) break;
        at = bestN.at; step = Math.max(0.25, step * 0.75);
      }
    }
    // the last step a player makes: look straight at it, from wherever it shows, digging if need be
    for (let tries = 0; tries < 30 && !found; tries++) {
      const m = s.centre(c.kind), aim = [m.x, m.y, m.z];
      const views = EYES.map((e) => ({ e, L: look(s, e, aim) }));
      const clear1 = views.find((v) => v.L.kinds[0] === c.kind);
      if (clear1) {
        const r = tap(clear1.e, aim);
        if (r.result === 'found') { found = true; break; }
        problems.push(`${c.kind}: tapped it in plain view and got ${r.result}`); break;
      }
      // something lies over it from every side: dig out what covers it from the front
      const v = views.find((x) => x.L.kinds.includes(c.kind)) || views[0];
      const r = tap(v.e, aim);
      if (r.result === 'under') buried++;
      const top = v.L.kinds[0];
      if (!top || top === c.kind) { problems.push(`${c.kind}: hidden behind the room from every side`); break; }
      s.place(top, ...clearSpot()); s.settle(6); digs++;
    }
    if (!found) problems.push(`${c.kind} never found (seed ${seed})`);
  }
  if (s.S.hunt.done.length !== HUNT) problems.push(`found ${s.S.hunt.done.length} of ${HUNT}`);
  if (!ev['hunt-done']) problems.push('no hunt-done');

  // let go over a shelf: it comes to rest on it, counts as put away, and says so
  const loose = s.S.items.find((it) => onFloor(it) && BODY[it.kind].h < 0.5);
  const sh = SURFACES.find((q) => q.id === 'case0-1');
  const n0 = s.putAway(), puts = ev.put || 0;
  // over the emptiest bit of the shelf, as a player would choose
  const zc = (sh.z0 + sh.z1) / 2;
  let bestX = (sh.x0 + sh.x1) / 2, low = Infinity;
  for (let x = sh.x0 + 0.25; x < sh.x1 - 0.25; x += 0.1) { const L = s.landing(x, sh.y + 0.9, zc); if (L && L.at[1] < low) { low = L.at[1]; bestX = x; } }
  s.place(loose.kind, bestX, sh.y + 0.5, zc);
  s.settle(6);
  const on = surfaceAt(s.byKind(loose.kind).p);
  if (!on || on.id !== sh.id) problems.push(`let go over ${sh.id}, the ${loose.kind} came to rest on ${on ? on.id : 'the floor'} at ${s.byKind(loose.kind).p.map((v) => v.toFixed(2))}`);
  if (s.putAway() !== n0 + 1 || (ev.put || 0) !== puts + 1) problems.push(`putting away moved the count ${n0} -> ${s.putAway()}, ${(ev.put || 0) - puts} put events`);
  return { problems, pings, digs, buried, waits, stars: s.S.stars, s };
}

// Carry every thing on the floor over a surface, a row at a time, and let go.
function tidy(s) {
  const slots = [];
  for (const q of SURFACES) for (let layer = 0; layer < 2; layer++) for (let x = q.x0 + 0.2; x < q.x1 - 0.15; x += 0.36) for (let z = q.z0 + 0.16; z < q.z1 - 0.1; z += 0.3) slots.push([x, q.y + 0.4 + layer * 0.55, z]);
  let i = 0;
  const loose = s.S.items.filter(onFloor).map((it) => it.kind).sort((a, b) => BODY[b].h - BODY[a].h);
  for (const k of loose) {
    if (i >= slots.length) break;
    s.place(k, ...slots[i++]);
    for (let t = 0; t < 4; t++) s.step(0.05);
  }
  s.settle(15);
  return { tried: loose.length, slots: slots.length };
}

export default function () {
  const problems = [], notes = [];
  // never more than three deep, and the cat really does spread things about
  let worst = 0, floorShare = 0;
  for (let seed = 1; seed <= 40; seed++) {
    worst = Math.max(worst, deepest(seed));
    floorShare += scatter(seed).filter((it) => !surfaceAt([it.p[0], it.p[1], it.p[2]])).length / THINGS.length / 40;
  }
  if (worst > DEPTH) problems.push(`a mess was ${worst} deep`);
  notes.push(`40 messes: deepest ${worst}, ${(floorShare * 100).toFixed(0)}% on the floor`);
  // heat gets hotter as you near
  {
    const s = createStudy({ seed: 3 });
    s.settle(10);
    const c = s.next(), m = s.centre(c.kind);
    let last = -1, mono = true;
    for (const d of [5, 3, 1.8, 1, 0.6]) {
      s.S.charge = 5;
      const x = m.x + d < ROOM.x1 ? m.x + d : m.x - d;
      const r = s.ping([x, m.y, m.z], []);
      if (r.result !== 'heat') continue;
      if (RANK[r.level] < last) mono = false;
      last = RANK[r.level];
    }
    if (!mono) problems.push('heat did not rise as the tap neared');
  }

  let pings = 0, digs = 0, buried = 0, waits = 0, last;
  for (const seed of [1, 2, 3, 4, 5]) {
    const r = clear(seed);
    problems.push(...r.problems);
    pings += r.pings; digs += r.digs; buried += r.buried; waits += r.waits; last = r.s;
  }
  notes.push(`5 messes: ${(pings / 40).toFixed(1)} pings a riddle, ${buried} answers buried (${digs} things moved to dig them out), ${waits} recharge waits`);

  // tidy the last mess
  const t = tidy(last), away = last.putAway();
  if (away < THINGS.length * 0.7) problems.push(`a tidy put only ${away} of ${THINGS.length} away`);
  notes.push(`a tidy: ${t.tried} carried from the floor, ${away} of ${THINGS.length} now put away`);

  // the owl reads the riddles back
  let top1 = 0, top3 = 0, n = 0;
  for (const th of THINGS) {
    if (!th.clue) continue; n++;
    const g = guess(th.clue).map((x) => x.kind);
    if (g[0] === th.kind) top1++;
    if (g.slice(0, 3).includes(th.kind)) top3++;
  }
  if (top3 / n < 0.85) problems.push(`the owl only gets ${top3} of ${n} riddles in three`);
  // and the way players describe things: by what they look like and what they want.
  // (Amber thought of the rubber duck as a duck: "something that loves food".)
  const SAID = [
    ['something that loves food', 'duck', 4], ['something that loves bread', 'duck', 1], ['something that quacks', 'duck', 1],
    ['something that looks like a duck', 'duck', 1], ['something that loves honey', 'teddy', 1], ['a horse that loves carrots', 'knight', 1],
    ['something that keeps time, but has no hands', 'hourglass', 1], ['something a horse would wear', 'horseshoe', 1],
    ['a potion that will not stop bubbling', 'potion-green', 1],
  ];
  for (const [said, kind, within] of SAID) {
    const g = guess(said).map((x) => x.kind);
    if (!g.slice(0, within).includes(kind)) problems.push(`"${said}" did not find the ${kind} in ${within} (${g.slice(0, 4).join(', ')})`);
  }
  const eat = guess('something you would like to eat').slice(0, 4).filter((x) => !THING[x.kind].tags.includes('eat'));
  if (eat.length) problems.push(`"you would like to eat" guessed ${eat.map((x) => x.kind).join(', ')}`);
  if (guess('something that loves food').slice(0, 4).some((x) => ['apple', 'bread', 'cheese', 'cupcake'].includes(x.kind))) problems.push('"loves food" guessed a food');
  notes.push(`owl reads riddles: ${top1}/${n} first guess, ${top3}/${n} in three`);
  return { pass: !problems.length, detail: (problems.length ? problems.slice(0, 8).join(' | ') + ' -- ' : '') + notes.join('; ') };
}
