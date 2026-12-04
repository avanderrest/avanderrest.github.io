/* The town left running for half an hour, through two nights. Nobody may get stuck: no one
   stays in one mode at one spot for more than a minute and a half of daytime (a sleeper at
   night is fine), nothing goes negative, and the trades keep earning cheer after each night. */
const R = window.__rooms;
const problems = [];
let detail = '';
try {
  R.sim.load([]); R.setTime('day'); R.setMode('build');
  if (R.sim.cheer < 100) R.cheer(100 - R.sim.cheer);
  R.pick('bakery'); R.tapCell(2, 2, true);
  R.pick('tavern'); R.tapCell(6, 1, true);
  R.pick('tailor_shop'); R.tapCell(8, 4, true);
  R.pick('stable'); R.tapCell(12, 2, true);
  R.pick('toyshop'); R.tapCell(2, 5, true);
  R.pick('studio'); R.tapCell(6, 5, true);
  R.pick('path'); for (let x = 2; x <= 12; x++) R.tapCell(x, 3, true);
  R.pick('path'); for (const [x, z] of [[2, 4], [3, 4], [6, 4], [7, 4]]) R.tapCell(x, z, true);
  R.pick('field'); R.tapCell(4, 4, true); R.tapCell(5, 4, true);
  R.pick('flowers'); R.tapCell(9, 2, true);
  R.pick('arch');
  for (const [gx, gz] of [[2, 3], [6, 3], [8, 4], [12, 3], [2, 5], [6, 5]]) R.tapEdge('h', gx, gz, 1, true);
  R.setTool('npc');
  for (const [t, x, z] of [['baker', 2, 2], ['farmer', 3, 2], ['innkeeper', 6, 1], ['bard', 7, 1],
    ['tailor', 8, 4], ['guard', 7, 2], ['maid', 6, 2], ['toymaker', 2, 5], ['child', 3, 5],
    ['painter', 6, 5], ['gardener', 7, 5], ['stablehand', 13, 2], ['builder', 9, 4], ['chef', 3, 2]]) {
    R.ui.npc = t; R.tapCell(x, z, true);
  }
  R.draw();
  const stuck = new Map();       // index -> { key, since }
  let worst = 0, worstWho = '', cheerAt = R.sim.cheer, afterNight = 0;
  const DT = 0.05, MINUTES = 30;
  for (let i = 0; i < MINUTES * 60 / DT; i++) {
    const t = i * DT;
    // night from 8 to 11 minutes and from 20 to 23
    const night = (t > 480 && t < 660) || (t > 1200 && t < 1380);
    if (night !== R.isNight()) { R.setTime(night ? 'night' : 'day'); if (!night) cheerAt = R.sim.cheer; }
    R.animateNpcs(DT);
    if (i % 100) continue;
    if (i % 2000 === 0) R.draw();
    R.npcStates().forEach((s, k) => {
      const key = `${s.mode}:${s.job}:${Math.round(s.x)},${Math.round(s.z)}`;
      const was = stuck.get(k);
      if (!was || was.key !== key || night || s.mode === 'sleep' || s.mode === 'away') stuck.set(k, { key, since: t });
      else if (t - was.since > worst) { worst = t - was.since; worstWho = `${s.t} ${key} carry ${s.carry}`; }
    });
    if (!night && t > 700 && t < 1200) afterNight = R.sim.cheer - cheerAt;
    for (const p of R.sim.pieces) {
      const g = R.trades.state(p);
      for (const [k, v] of Object.entries(g)) {
        if (typeof v === 'number' && v < -0.1 && k !== 'eat') problems.push(`${p.t}.${k} went to ${v}`);
        if (Array.isArray(v) && v.some((n) => typeof n === 'number' && n < 0)) problems.push(`${p.t}.${k} went negative`);
      }
    }
    if (problems.length) break;
  }
  if (worst > 90) problems.push(`someone stood still for ${worst.toFixed(0)} s: ${worstWho}`);
  if (!(afterNight > 0)) problems.push('no cheer earned after the first night');
  const built = R.sim.pieces.filter((p) => p.t === 'home_bedroom').length;
  detail = `cheer ${R.sim.cheer}; longest still ${worst.toFixed(0)} s (${worstWho}); ${afterNight} hearts after the first night; ${built} cottages; ${R.sim.npcs.length} people`;
} catch (e) { problems.push('threw: ' + (e.stack || e).toString().slice(0, 300)); }
return JSON.stringify({ pass: !problems.length, detail: (problems.length ? problems.join('; ') + ' -- ' : '') + detail });
