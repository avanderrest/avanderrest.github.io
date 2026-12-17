/* A patient player sizes all three snowballs through the real verbs.

   The bot plays rounds in Node through kidWalk/kidPush (her walks and her shoves):
   first she gathers every bit of dressing into the basket; then, ball by ball, she
   pushes it in chases until it sits inside the postcard's band for its tier — the base
   43-59, the middle 28-42, the head 20-30. The packing (make), the pairing (two balls
   near each other + Enter) and the dressing are exercised in the real page by
   test/snowman-yard/keys.js.

   The bar: on every seed tried, all three balls land inside their bands, and the
   gathering brings the whole scatter in. */
import { createYard, W, H, BANDS, TIERS, CELL, GW, GH, KID_R } from '../../snowman-yard/sim.js';

const DT = 1 / 60;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// one ball, one tier: she keeps after the ball, shoving it along (re-aimed every frame,
// so the push never stutters), until it is just inside the band's lower edge. A stall —
// the ball pinned at a fence, or spent snow — sends her round its fence side to push
// it back through the middle, where the snow is fresh.
function buildTier(yard, ball, slot, log) {
  const [lo, hi] = BANDS[TIERS[slot]];
  const target = lo + 1;
  let guard = 0, recent = 0;
  while (ball.r < target - 1 && guard++ < 250) {
    const r0 = ball.r;
    for (let t = 0; t < 4; t += DT) {
      const ox = ball.x - yard.S.kid.x, oy = ball.y - yard.S.kid.y, od = Math.hypot(ox, oy) || 1;
      yard.kidPush(
        clamp(ball.x + (ox / od) * (ball.r + 130), 24, W - 24),
        clamp(ball.y + (oy / od) * (ball.r + 130), 24, H - 24));
      yard.step(DT);
    }
    log.legs++;
    recent += ball.r - r0;
    if (recent < 0.3 && guard % 2 === 0) {
      const cx = ball.x - W / 2, cy = ball.y - H / 2, cd = Math.hypot(cx, cy) || 1;
      yard.kidWalk(
        clamp(ball.x + (cx / cd) * (KID_R + ball.r + 40), 24, W - 24),
        clamp(ball.y + (cy / cd) * (KID_R + ball.r + 40), 24, H - 24));
      for (let t = 0; t < 6; t += DT) yard.step(DT);
      recent = 0;
    }
    if (guard % 8 === 0) recent = 0;
  }
}

// the kid walks the whole yard and gathers every bit of dressing
function collectAll(yard, log) {
  for (const it of yard.S.items) {
    if (it.taken) continue;
    yard.kidWalk(it.x, it.y);
    for (let t = 0; t < 40 && !it.taken; t += DT) yard.step(DT);
    if (!it.taken) log.pickMisses++;
  }
}

function round(seed, log) {
  const yard = createYard({ seed, on: (ev, d = {}) => {
    if (ev === 'pick') log.picks++;
    if (ev === 'say') log.says.push(d.txt);
  } });
  const S = yard.S;
  collectAll(yard, log);
  for (let slot = 0; slot < 3; slot++) buildTier(yard, S.balls[slot], slot, log);
  return S.balls;
}

export default () => {
  const seeds = [11, 4242, 90210, 20261215, 777, 31337];
  const notes = [];
  let pass = true;
  for (const seed of seeds) {
    const log = { legs: 0, picks: 0, pickMisses: 0, says: [] };
    const balls = round(seed, log);
    const inBand = TIERS.map((tier, slot) => {
      const [lo, hi] = BANDS[tier];
      return balls[slot].r >= lo && balls[slot].r <= hi;
    });
    const ok = inBand.every(Boolean) && log.pickMisses === 0
      && balls.every((b) => b.x >= b.r - 1 && b.x <= W - b.r + 1 && b.y >= b.r - 1 && b.y <= H - b.r + 1);
    pass = pass && ok;
    notes.push(`seed ${seed}: ${TIERS.map((t, i) => `${t} ${Math.round(balls[i].r)}`).join(' / ')}`
      + ` (${inBand.every(Boolean) ? 'all in band' : 'OUT OF BAND: ' + TIERS.filter((t, i) => !inBand[i]).join(',')})`
      + `, picks ${log.picks}/${createYard({ seed }).S.items.length}${log.pickMisses ? ' (MISSED)' : ''}`);
  }
  return { pass, detail: notes.join(' | ') };
};
