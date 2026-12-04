/* What the study keeps, it keeps right, and one seed is one mess.

   Let the mess settle, find two riddles, carry a few things about, save, restore into a
   fresh sim, save again: identical, every position and turn. Both restored studies then
   play on alike, physics and all. The same seed scatters the same mess and asks the same
   riddles; another seed does not. A new mess keeps the owl's score and the stars, and a
   flat-room (v2) save keeps its score and gets a 3D mess. */
import { createStudy, THINGS } from '../../the-wizards-muddle/sim.js';

const copy = (o) => JSON.parse(JSON.stringify(o));
const findAll = (s, k) => { for (let i = 0; i < k; i++) { const c = s.next(); const m = s.centre(c.kind); s.ping([m.x, m.y, m.z], [c.kind]); } };
const carry = (s) => { s.place(s.S.items[3].kind, -1.5, 2.2, -2); s.place(s.S.items[9].kind, 2.5, 3.6, -2.8); s.settle(8); };

export default function () {
  const problems = [];
  const a = createStudy({ seed: 77 });
  a.settle(12);
  findAll(a, 2);
  a.next(); a.hint(); a.hint();
  carry(a);
  a.spyRound(true);
  const saved = copy(a.S);
  const b = createStudy({ saved: copy(saved), seed: 1 });
  if (JSON.stringify(b.S) !== JSON.stringify(saved)) problems.push('restoring changed the save');
  if (b.S.hunt.done.length !== 2 || !b.cur || b.cur.hints !== 2) problems.push('the hunt did not come back as it was');
  b.step(1);
  const drift = Math.max(...b.S.items.map((it, i) => Math.hypot(...it.p.map((v, k) => v - saved.items[i].p[k]))));
  if (drift > 0.02) problems.push(`a restored room shifted by ${drift.toFixed(3)} in its first second`);

  const a2 = createStudy({ saved: copy(saved) }), b2 = createStudy({ saved: copy(saved) });
  for (const s of [a2, b2]) { s.ping([0, 1, 0], []); s.step(3); carry(s); findAll(s, 3); }
  if (JSON.stringify(a2.S) !== JSON.stringify(b2.S)) problems.push('two restored studies played apart');

  const x = createStudy({ seed: 5 }), y = createStudy({ seed: 5 }), z = createStudy({ seed: 6 });
  if (JSON.stringify(x.S.items) !== JSON.stringify(y.S.items)) problems.push('one seed made two messes');
  x.settle(10); y.settle(10);
  if (JSON.stringify(x.S.items) !== JSON.stringify(y.S.items)) problems.push('one seed settled two ways');
  if (x.next().kind !== y.next().kind) problems.push('one seed asked two first riddles');
  if (JSON.stringify(x.S.items) === JSON.stringify(z.S.items)) problems.push('two seeds made one mess');

  const bad = createStudy({ saved: { v: 1, items: [{ kind: 'nope' }] }, seed: 9 });
  if (bad.S.items.length !== THINGS.length || bad.S.seed !== 9) problems.push('a broken save was not replaced with a fresh mess');
  const flat = createStudy({ saved: { v: 2, seed: 4, items: [], stars: 17, found: 6, owl: { owl: 2, you: 3 }, mess: 4 }, seed: 11 });
  if (flat.S.v !== 3 || flat.S.seed !== 11 || flat.S.stars !== 17 || flat.S.owl.you !== 3 || !flat.S.items[0].q) problems.push('a flat-room save did not keep its score in a new 3D mess');

  a.newMess(1234);
  if (a.S.owl.owl !== 1 || a.S.stars !== saved.stars || a.S.mess !== 2 || a.S.hunt.done.length) problems.push(`a new mess lost the score or kept the hunt (${JSON.stringify(a.S.owl)}, stars ${a.S.stars}, mess ${a.S.mess})`);

  return {
    pass: !problems.length,
    detail: (problems.length ? problems.join(' | ') + ' -- ' : '') + `saved with ${saved.hunt.done.length} found, ${saved.stars} stars, ${b.putAway()} put away (${JSON.stringify(saved).length} bytes); restore identical, drift ${drift.toFixed(4)}, plays alike; seeds 5/5 alike, 5/6 differ`,
  };
}
