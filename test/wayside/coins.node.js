/* No square pays out coins twice.

   Walking is free, so any square you can step off and back onto is a square you can visit as
   often as you like. That made the wishing well a coin farm (a third of the time a coin in
   brought three back, every visit). This puts every kind of card beside you, walks onto it
   twelve times taking the first option on offer each time (fights fought, trades made, coins
   tossed), and counts the visits on which you came away richer: never more than one. */
import { createWayside, CARDS, START } from '../../wayside/sim.js';
import { mulberry32 } from '../../lib/rng.js';

export default function () {
  const twice = [];
  let kinds = 0;
  for (const id of Object.keys(CARDS)) {
    if (CARDS[id].kind === 'action' || CARDS[id].kind === 'block') continue;
    for (const dice of [7, 8, 9]) {
      const w = createWayside({ seed: 2, rnd: mulberry32(dice), best: {}, on: () => {} });
      w.newGame('solo', null, 2);
      const S = w.S, r = START.r;
      for (let rr = 0; rr < 5; rr++) for (let c = 1; c < 4; c++) S.grid[rr][c] = null;
      S.grid[r][1] = { id: 'meadow', up: true, used: true, mine: true, trod: true };
      S.grid[r][2] = { id, up: true, used: false, mine: true, amount: 3, ch: 0 };
      S.coins = 20;
      w.tryMove(r, 1);
      let gains = 0;
      for (let i = 0; i < 12; i++) {
        const before = S.coins;
        w.tryMove(r, 2);
        for (let g = 0; g < 30 && (w.dlg || w.battle); g++) {
          if (w.battle) { if (w.battle.pending) w.battleResolve(); else w.battleMove(0); continue; }
          const k = w.dlg.options.findIndex((o) => !o.disabled);
          w.chooseOption(k < 0 ? w.dlg.options.length - 1 : k);
        }
        if (S.coins > before) gains++;
        S.hearts = S.maxHearts;
        w.tryMove(r, 1);
      }
      if (gains > 1) twice.push(`${id} paid on ${gains} of 12 visits (dice ${dice})`);
    }
    kinds++;
  }
  return { pass: !twice.length, detail: (twice.length ? twice.join(' | ') + ' -- ' : '') + `${kinds} kinds of card, 12 visits each under 3 sets of dice` };
}
