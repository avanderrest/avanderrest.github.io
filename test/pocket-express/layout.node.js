/* Every seed lays a loop a train can go round.

   The track is built corner by corner from a seeded outline, and none of the ways that can
   go wrong show on a table that merely looks like a loop: a curve turning the wrong way
   leaves a gap the train teleports across, a piece a hair short puts a kink in every lap.
   Over 400 seeds: each piece ends exactly where and which way the next begins, round to
   the first again; the loop's length is the sum of its pieces; the track stays on the
   table; scenery keeps its distance from the rails; and one seed is one layout while the
   seeds between them give a spread of shapes. */
import { buildLayout, poseOn, along, GAUGE } from '../../pocket-express/sim.js';

const SEEDS = 400;
const turnsOf = (L) => L.pieces.filter((p) => p.kind === 'curve').map((p) => (p.turn > 0 ? 'L' : 'R')).join('');

export default function () {
  const problems = [], shapes = new Set();
  let worstJoin = 0, nearest = Infinity, shortest = Infinity, longest = 0, scenery = 0;
  for (let seed = 1; seed <= SEEDS; seed++) {
    const L = buildLayout(seed);
    const bad = (m) => { if (problems.length < 6) problems.push(`seed ${seed}: ${m}`); };
    let sum = 0;
    for (const p of L.pieces) {
      const end = poseOn(p, p.len), q = L.pieces[p.next[0]], start = poseOn(q, 0);
      const gap = Math.hypot(end.x - start.x, end.z - start.z);
      const dh = Math.abs(Math.atan2(Math.sin(end.h - start.h), Math.cos(end.h - start.h)));
      worstJoin = Math.max(worstJoin, gap, dh);
      if (gap > 1e-6 || dh > 1e-6) bad(`piece ${p.id} ends ${gap.toFixed(4)} away and ${dh.toFixed(4)} rad off piece ${q.id}`);
      if (q.prev[0] !== p.id) bad(`piece ${q.id} does not lead back to ${p.id}`);
      if (!(p.len > 0)) bad(`piece ${p.id} has no length`);
      sum += p.len;
    }
    if (Math.abs(sum - L.length) > 1e-6) bad(`length ${L.length} but the pieces add to ${sum}`);
    if (L.pieces[0].kind !== 'straight') bad('the train starts on a curve');
    // once round by distance brings you back to the same spot
    const round = along(L, L.start, L.length - 1e-9), a = poseOn(L.pieces[round.piece], round.d), b = poseOn(L.pieces[L.start.piece], L.start.d);
    if (Math.hypot(a.x - b.x, a.z - b.z) > 1e-6) bad('a lap by distance does not come back to the start');

    const rail = [];
    for (const p of L.pieces) for (let d = 0; d <= p.len; d += 0.25) rail.push(poseOn(p, d));
    for (const q of rail) if (Math.abs(q.x) > L.table.hx - 2 || Math.abs(q.z) > L.table.hz - 2) { bad('track within 2 of the table edge'); break; }
    for (const s of L.scenery) {
      const near = Math.min(...rail.map((q) => Math.hypot(q.x - s.x, q.z - s.z)));
      nearest = Math.min(nearest, near);
      if (near < GAUGE / 2 + 1.2) bad(`a ${s.kind} ${near.toFixed(2)} from the track`);
      if (Math.abs(s.x) > L.table.hx || Math.abs(s.z) > L.table.hz) bad(`a ${s.kind} off the table`);
    }
    scenery += L.scenery.length;
    shortest = Math.min(shortest, L.length); longest = Math.max(longest, L.length);
    shapes.add(turnsOf(L) + '|' + L.pieces.map((p) => Math.round(p.len)).join(','));
    if (JSON.stringify(buildLayout(seed)) !== JSON.stringify(L)) bad('built twice, two layouts');
  }
  if (shapes.size < 20) problems.push(`only ${shapes.size} different loops in ${SEEDS} seeds`);
  return {
    pass: !problems.length,
    detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
      `${SEEDS} seeds, ${shapes.size} different loops, ${shortest.toFixed(0)}-${longest.toFixed(0)} long; worst join ${worstJoin.toExponential(1)}; ` +
      `${(scenery / SEEDS).toFixed(1)} scenery a table, nearest ${nearest.toFixed(2)} from the rails`,
  };
}
