/* A village that listens to itself gets through spring: three villages, a whole season each.

   A bot plays the real sim in Node through the same verbs the buttons call (build, pave the
   way to each door, hire, top up a till, place flowers and benches). It starts as a player
   would: a cottage, a grocer and an allotment by the lane, and the three villagers hired
   into them. Every evening it reads the notice and the wants board and builds for them,
   keeping a little in the purse. It hires anyone idle every hour.

   It has to end the season with the village grown (8 or more), nobody leaving miserable,
   nobody left starving once the shop is open (after day 3, nobody more than six hours on
   an empty stomach: a missed meal and then some). Villages of 24-30 still see someone at
   zero for one to five hours once or twice a season, usually a porter at the far end of
   the lane when the shops run behind; the evening notice names them, which is the game
   working. Before the fixes of 2026-11-15 it was 18-213 hours: people walled in by a new
   cottage, a full shop that sent them wandering past their own larder, staff still
   walking in at opening time. Every shop
   restocked by its porters at least once, and the judges having been round. The detail
   prints the numbers that tune the balance: purse, taxes, grants, sales, turned away. */
import { createVillage } from '../../village-sim/sim.js';

const SEEDS = [11, 2024, 777];

function run(seed) {
  const w = createVillage({});
  w.seedDice(seed);
  w.newGame(seed);
  const { S, P, V, GREEN, LANE_Y, KINDS } = w;
  const hours = (h) => { for (let i = 0; i < h * 20; i++) w.step(0.5); };   // 0.5 s at 1x is 0.05 h

  // somewhere for a w x h place: the nearest open ground to the bend of the lane
  const near = { x: GREEN.x + 6, y: LANE_Y - 1 };
  function put(kind, wd, ht) {
    let best = null, bd = Infinity;
    for (let y = 0; y < w.MH; y++) for (let x = 0; x < w.MW; x++) {
      const d = Math.hypot(x + wd / 2 - near.x, y + ht / 2 - near.y);
      if (d >= bd || w.whyNot(kind, x, y, wd, ht)) continue;
      bd = d; best = { x, y };
    }
    if (!best) return null;
    if (w.build(kind, best.x, best.y, wd, ht)) return null;
    const p = P[P.length - 1];
    w.pathToDoor(p);
    return p;
  }
  function decor(kind, n) {
    // round the green's edge, where everyone walks
    let placed = 0;
    for (let k = 0; k < 400 && placed < n; k++) {
      const a = k * 2.399, r = 1 + (k % 6) * 0.9;
      const x = Math.round(GREEN.x + Math.cos(a) * r * 1.3), y = Math.round(GREEN.y + Math.sin(a) * r * 0.9);
      if (kind === 'bench' && !w.isGreen(x, y)) continue;
      if (!w.placeDecor(kind, x, y)) placed++;
    }
    return placed;
  }
  const PRIORITY = ['grocer', 'depot', 'allotment', 'bakery', 'tearoom', 'pub'];
  function hireAll() {
    for (const v of w.idlers()) {
      for (const kind of PRIORITY) {
        const p = P.find((q) => q && q.kind === kind && w.openings(q) > 0);
        if (p) { w.hire(v, p); break; }
      }
    }
  }
  const has = (kind) => P.some((p) => p && p.kind === kind);
  const count = (kind) => P.filter((p) => p && p.kind === kind).length;
  const afford = (n) => S.purse - 25 >= n;

  // the first morning
  put('cottage', 4, 5);
  put('grocer', 4, 4);
  put('allotment', 5, 5);
  hireAll();

  const built = [];
  let worstHunger = 100, starvedDays = 0, longestEmpty = 0;
  const empty = new Map();   // villager -> hours on an empty stomach, in a row
  for (let d = 0; d < w.SEASON_DAYS; d++) {
    // to eight in the evening, hiring as they come
    while (!(S.t >= 20 && S.t < 20.1)) {
      hours(0.05);
      if (Math.floor(S.t * 20) % 20 === 0) hireAll();
      if (S.day > 3) for (const v of w.living()) {
        const e = v.needs.hunger < 1 ? (empty.get(v) || 0) + 0.05 : 0;
        empty.set(v, e); longestEmpty = Math.max(longestEmpty, e);
      }
    }
    if (S.day > 3) { const low = Math.min(...w.living().map((v) => v.needs.hunger)); worstHunger = Math.min(worstHunger, S.today.minHunger, low); if (S.today.minHunger < 1) starvedDays++; }
    // top up any till that has run dry
    for (const p of P) if (p && p.broke) w.topUp(p, 30);
    // pave anything left unconnected
    for (const p of w.unpathed()) w.pathToDoor(p);
    const board = S.board.map((b) => b.id);
    const tryBuild = (kind, wd, ht) => { if (afford(w.costOf(kind, wd, ht)) && !w.whyNot(kind, 0, 0, 0, 0)?.startsWith('Needs ' + KINDS[kind].star)) { const p = put(kind, wd, ht); if (p) built.push(S.day + ':' + kind); return p; } return null; };
    // someone going hungry comes before anything else
    const short = (S.notice || []).map((n) => n.k);
    if (short.includes('food')) { if (w.pop() > count('grocer') * 6) tryBuild('grocer', 4, 4); else tryBuild('allotment', 5, 5); }
    // what the board asks for
    if (board.includes('flowers4') || board.includes('flowers10') || board.includes('cheer')) decor('flowers', 2);
    if (board.includes('bench')) decor('bench', 1);
    if (board.includes('bread') && !has('bakery')) tryBuild('bakery', 4, 4);
    if (board.includes('tea') && !has('tearoom')) tryBuild('tearoom', 5, 5);
    if (board.includes('pub') && !has('pub')) tryBuild('pub', 5, 5);
    if (board.includes('allot2') && count('allotment') < 2) tryBuild('allotment', 5, 5);
    // what the notice says
    if (w.bedsFree() < 2) tryBuild('cottage', 4, 5);
    if (short.includes('idle') && !P.some((p) => p && w.openings(p) > 0)) {
      if (count('allotment') <= count('grocer')) tryBuild('allotment', 5, 5); else tryBuild('grocer', 4, 4);
    }
    if (short.includes('turned') && w.pop() > count('grocer') * 7) tryBuild('grocer', 4, 4);
    if (w.avgNeed('cheer') < 50) decor('flowers', 1);
    if (w.avgNeed('company') < 45 && !has('tearoom') && S.standing >= 2) tryBuild('tearoom', 5, 5);
    if (w.pop() > count('allotment') * 7) tryBuild('allotment', 5, 5);
    // the hunger bar running low: another shop, or more veg for the ones there are
    if (w.avgNeed('hunger') < 50 || short.includes('food')) { if (w.pop() > count('grocer') * 6) tryBuild('grocer', 4, 4); else tryBuild('allotment', 5, 5); }
    hours(0.2);
  }
  // to the end of the last day, past the judging
  hours(6);
  const shops = P.filter((p) => p && w.KINDS[p.kind].sells);
  return {
    seed, pop: w.pop(), left: S.stats.left, mood: Math.round(w.avgMood()), needs: ['hunger', 'rest', 'company', 'cheer'].map((k) => k[0] + Math.round(w.avgNeed(k))).join(' '),
    purse: Math.round(S.purse), standing: S.standing, wants: S.doneWants.length, taxes: Math.round(S.stats.taxes), grants: S.stats.grants,
    sales: S.stats.sales, turned: S.stats.turned, why: S.stats.why, closedBy: S.stats.closedBy, restocks: S.stats.restocks, worstHunger: Math.round(worstHunger), starvedDays, longestEmpty: Math.round(longestEmpty * 10) / 10,
    unstocked: shops.filter((p) => !p.restocks && p.built < w.SEASON_DAYS - 1).map((p) => p.kind), places: P.filter(Boolean).map((p) => p.kind).join(','),
    judged: S.judged, built: built.join(' '),
  };
}

export default function () {
  const problems = [], lines = [];
  for (const seed of SEEDS) {
    const r = run(seed);
    lines.push(`seed ${seed}: ${r.pop} people (${r.left} left), mood ${r.mood} [${r.needs}], purse £${r.purse}, ★${r.standing} (${r.wants} wants), taxes £${r.taxes}, grants £${r.grants}, ` +
      `${r.sales} sales / ${r.turned} turned away ${JSON.stringify(r.why)} shut because ${JSON.stringify(r.closedBy)}, ${r.restocks} crates, worst hunger ${r.worstHunger} (zero on ${r.starvedDays} days, longest ${r.longestEmpty}h), ` +
      `judged ${r.judged ? r.judged.score + ' ' + r.judged.rosette + ' ' + JSON.stringify(r.judged.parts) : 'never'}\n    ${r.places}\n    built: ${r.built}`);
    if (r.pop < 8) problems.push(`seed ${seed}: only ${r.pop} villagers by the end of spring`);
    if (r.left > 1) problems.push(`seed ${seed}: ${r.left} left miserable`);
    if (r.longestEmpty > 6) problems.push(`seed ${seed}: someone went ${r.longestEmpty} hours on an empty stomach`);
    if (r.unstocked.length) problems.push(`seed ${seed}: never restocked: ${r.unstocked.join(', ')}`);
    if (!r.judged) problems.push(`seed ${seed}: the judges never came`);
  }
  return { pass: !problems.length, detail: (problems.length ? problems.join('; ') + '\n' : '') + lines.join('\n') };
}
