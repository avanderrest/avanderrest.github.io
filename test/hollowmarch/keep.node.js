/* The keep is what the game is about (2026-12-04): it can be raised three levels, each one
   paid for, each adding walls the keep gets at once and archers that hit harder from
   further; past the top it refuses. And a save from before the village went must load with
   its farms, houses and the rest taken off the board and paid back. */
import { createGame, CASTLE, KEEP_LEVELS, keepMax, W } from '../../hollowmarch/sim.js';

export default function () {
  const notes = [];
  let pass = true;
  const check = (name, ok, extra) => { if (!ok) pass = false; notes.push(name + (ok ? ' ok' : ' FAILED') + (extra ? ` (${extra})` : '')); };

  const g = createGame();
  const s = g.state;
  check('a new keep is level 1', s.keepLvl === 1 && s.castleHp === KEEP_LEVELS[0].hp);
  s.gold = 50;
  check('raising it costs gold it has', !g.place(CASTLE, 'keep').ok && s.keepLvl === 1, `${s.gold}g against ${KEEP_LEVELS[1].cost}g`);
  check('the keep tool does nothing off the keep', !g.place(10, 'keep').ok && !s.grid[10]);
  s.gold = 1000;
  s.castleHp = 15;
  const st1 = g.tileStats(CASTLE);
  check('raising it', g.place(CASTLE, 'keep').ok && s.keepLvl === 2 && s.gold === 1000 - KEEP_LEVELS[1].cost, `gold ${s.gold}`);
  check('adds the new walls at once', s.castleHp === 15 + KEEP_LEVELS[1].hp - KEEP_LEVELS[0].hp && keepMax(s) === KEEP_LEVELS[1].hp, `${s.castleHp}/${keepMax(s)}`);
  const st2 = g.tileStats(CASTLE);
  check('and the keep shoots harder and further', st2.dmg > st1.dmg && st2.range > st1.range, `dmg ${st1.dmg} -> ${st2.dmg}, range ${st1.range} -> ${st2.range}`);
  while (g.place(CASTLE, 'keep').ok);
  check('it stops at the top level', s.keepLvl === KEEP_LEVELS.length, `level ${s.keepLvl}`);

  // a keep raised mid-wave fights at once with the new archers
  const h = createGame();
  h.state.gold = 1000;
  h.place(6 * W + 6, 'tower');
  h.startWave();
  h.place(CASTLE, 'keep');
  const d = h.sim.defenders.find((x) => x.i === CASTLE);
  check('raised mid-wave, its archers change at once', d && d.dmg === KEEP_LEVELS[1].dmg, d ? `dmg ${d.dmg}` : 'no keep defender');

  // an old save with the village still on it
  const old = createGame().serialize();
  old.grid[10] = 'farm'; old.hp[10] = 40;
  old.grid[11] = 'tavern'; old.hp[11] = 40;
  old.grid[12] = 'tower'; old.hp[12] = 40;
  delete old.keepLvl;
  old.gold = 5;
  const m = createGame({ saved: JSON.parse(JSON.stringify(old)) });
  check('an old save loads with the village gone and paid back', !m.state.grid[10] && !m.state.grid[11] && m.state.grid[12] === 'tower' && m.state.gold === 5 + 20 + 35 && m.state.keepLvl === 1,
    `grid ${m.state.grid[10]},${m.state.grid[11]},${m.state.grid[12]}; gold ${m.state.gold}; keep ${m.state.keepLvl}`);

  return { pass, detail: notes.join('; ') };
}
