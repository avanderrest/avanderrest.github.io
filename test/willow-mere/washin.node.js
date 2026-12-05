/* Litter washes in overnight, so a lake is never finished for good.

   A busy lake gets nothing at first light (more than WASH_WHEN pieces still afloat). A
   tidied lake gets WASH_IN more by the reeds at the next dawn, all reachable, none on the
   jetty or under the boat; it opens again (done false) but still counts as a lake tidied,
   and tidying it once more completes it again. The same seed brings the same litter, and a
   saved lake carries on without a second wash-in for a dawn already passed. */
import { createMere, DAY, WASH_IN, WASH_WHEN, N_LITTER } from '../../willow-mere/sim.js';

const tidy = (m) => {
  const S = m.S;
  for (const l of S.litter) if (l.state !== 'crate') { l.state = 'crate'; S.tidied++; }
  for (const y of S.young) y.state = 'home';
  for (const f of S.friends) f.state = 'home';
  for (const t of S.tangled) t.state = 'free';
  S.chain = []; S.hold = [];
};
const toDawn = (m) => { m.S.clock = Math.ceil(m.S.clock / DAY + 0.03) * DAY - 0.03 * DAY - 0.01; m.step(1 / 60); };

export default function () {
  const problems = [], notes = [];

  // a busy lake: the first dawn brings nothing
  const busy = createMere({ seed: 42 });
  toDawn(busy);
  if (busy.S.litter.length !== N_LITTER) problems.push(`a busy lake grew to ${busy.S.litter.length} pieces`);

  // a tidy lake: the next dawn brings a small round
  const events = [];
  const m = createMere({ seed: 42, on: (e, d) => events.push([e, d]) });
  tidy(m); m.step(1 / 60);
  if (!m.S.done) problems.push('tidying did not complete the lake');
  toDawn(m);
  const added = m.S.litter.slice(N_LITTER);
  const wash = events.find(([e]) => e === 'washin');
  if (added.length < WASH_IN[0] || added.length > WASH_IN[1]) problems.push(`${added.length} pieces washed in`);
  if (!wash || wash[1].n !== added.length) problems.push('no washin event matching the pieces');
  if (m.S.done) problems.push('the lake stayed done with litter afloat');
  if (!m.S.cleared) problems.push('the lake lost its tidied mark');
  for (const l of added) {
    if (!m.lake.reachAt(l.x, l.y)) problems.push(`piece ${l.id} out of reach`);
    if (Math.hypot(l.x - m.lake.jetty.end.x, l.y - m.lake.jetty.end.y) < 200) problems.push(`piece ${l.id} by the jetty`);
    if (Math.hypot(l.x - m.S.boat.x, l.y - m.S.boat.y) < 160) problems.push(`piece ${l.id} under the boat`);
    if (m.S.litter[l.id] !== l) problems.push(`piece ${l.id} not at its index`);
  }
  notes.push(`${added.length} washed in, ${m.sdAt(added[0].x, added[0].y) | 0}px off the bank`);

  // the same lake, the same dawn, the same litter
  const twin = createMere({ seed: 42 });
  tidy(twin); twin.step(1 / 60); toDawn(twin);
  if (JSON.stringify(twin.S.litter.slice(N_LITTER)) !== JSON.stringify(added)) problems.push('same seed washed in different litter');

  // saved and restored mid-day: no second wash-in for the dawn already passed
  const back = createMere({ saved: JSON.parse(JSON.stringify(m.S)) });
  back.step(1 / 60);
  if (back.S.litter.length !== m.S.litter.length) problems.push('a restored lake washed in again');

  // a few left afloat is still "nearly tidy": the next dawn tops it up; tidy it all and it completes again
  events.length = 0;
  tidy(m); m.step(1 / 60);
  const again = events.find(([e]) => e === 'complete');
  if (!again || !again[1].again) problems.push('tidying the second round did not complete it again');
  const before = m.S.litter.length;
  m.S.litter[0].state = 'water'; m.S.tidied--;   // one left: under WASH_WHEN, so the next dawn adds more
  toDawn(m);
  const topped = m.S.litter.length - before;
  if (!topped) problems.push(`one piece afloat (<= ${WASH_WHEN}) and nothing washed in`);
  m.newLake(7);
  if (m.S.lakes !== 1) problems.push(`moving on counted ${m.S.lakes} lakes, not 1`);
  notes.push(`next dawn with one afloat +${topped}; moving on counted ${m.S.lakes} lake`);

  return { pass: !problems.length, detail: problems.length ? problems.join('; ') : notes.join('; ') };
}
