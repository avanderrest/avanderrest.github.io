/* Gift Finder: answers half-way through come back exactly, and give the same results. */
import { createGiftFinder } from '../../gift-finder/sim.js';

export default function () {
  const problems = [];
  const f = createGiftFinder();
  f.pick('who', 'parent'); f.pick('age', 's'); f.pick('occ', 'b'); f.pick('budget', 2);
  f.answer('wish', 'a yoga mat'); f.next();
  f.answer('loved', 'Stephen Fry’s autobiography'); f.next();
  f.toggle('int', 'read'); f.toggle('int', 'garden'); f.next();
  f.exclude('heritage-seed-collection', 'have');
  const json = JSON.stringify(f.serialize());
  const g = createGiftFinder({ saved: JSON.parse(json) });
  if (JSON.stringify(g.serialize()) !== json) problems.push('restored state differs');
  if ((f.current() || {}).id !== (g.current() || {}).id) problems.push(`resumes at ${(g.current() || {}).id}, not ${(f.current() || {}).id}`);
  for (const h of [f, g]) while (!h.done()) { const q = h.current(); if (q.o) h.pick(q.id, q.o[0][0]); else h.next(); }
  const a = JSON.stringify(f.results()), b = JSON.stringify(g.results());
  if (a !== b) problems.push('results differ after a restore');
  if (JSON.parse(b).ideas.some((x) => x.id === 'heritage-seed-collection')) problems.push('an excluded idea came back');
  g.restart();
  if (g.current().id !== 'who' || g.S.ans.wish) problems.push('restart did not clear');
  return { pass: !problems.length, detail: problems.join('\n') || `round trip of ${json.length} bytes, same ${JSON.parse(a).ideas.length} ideas` };
}
