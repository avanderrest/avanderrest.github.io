/* Saving and restoring the yard.

   The bar: the same seed lays the same yard twice (postcard, grid, items, ball starts);
   a payload from buildSave() carried through JSON and restored replays everything —
   the grid, the balls, the kid, the basket, the dressing, the best, and the judgement
   scores the same; and a fresh yard at a link's seed ignores the old save's yard but
   keeps the best. */
import { createYard, W, H, CELL, GW, GH, MIN_STACK, LIFT_REACH, KID_R } from '../../snowman-yard/sim.js';

const DT = 1 / 60;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// the nearest fresh snow to the ball between minD and maxD away, deep preferred
function nearestSnow(S, me, minD, maxD, deepBias = 0) {
  let best = null, bs = 1e9;
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const v = S.cur[j * GW + i];
    if (v === 0) continue;
    const cx = (i + 0.5) * CELL, cy = (j + 0.5) * CELL;
    const d = Math.hypot(cx - me.x, cy - me.y);
    if (d < minD || d > maxD) continue;
    const s = d - (v === 2 ? deepBias : 0);
    if (s < bs) { bs = s; best = { x: cx, y: cy, v, d }; }
  }
  return best;
}

const kidAt = (yard, x, y, tol) => Math.hypot(yard.S.kid.x - x, yard.S.kid.y - y) <= tol;

// shove the ball about for a while: the kid chases it, ram after ram
function drive(yard, tx, ty, secs) {
  const ball = yard.S.balls.find((b) => b.stacked == null);
  for (let t = 0; t < secs; t += DT) {
    const ox = ball.x - yard.S.kid.x, oy = ball.y - yard.S.kid.y, od = Math.hypot(ox, oy) || 1;
    yard.kidPush(
      clamp(ball.x + (ox / od) * (ball.r + 130), 24, W - 24),
      clamp(ball.y + (oy / od) * (ball.r + 130), 24, H - 24));
    yard.step(DT);
  }
  return ball;
}

// chase each ball till it is liftable, then build the snowman in pairs
function stackAll(yard) {
  const pushTo = (ball, size) => {
    let guard = 0;
    while (ball.r < size && guard++ < 60) {
      // chase her through the ball: the walk aims well past it from her side
      const ox = ball.x - yard.S.kid.x, oy = ball.y - yard.S.kid.y, od = Math.hypot(ox, oy) || 1;
      yard.kidPush(
        clamp(ball.x + (ox / od) * (ball.r + 130), 24, W - 24),
        clamp(ball.y + (oy / od) * (ball.r + 130), 24, H - 24));
      for (let t = 0; t < 3; t += DT) yard.step(DT);
      if (guard % 5 === 0) {
        const bx = ball.x - W / 2, by = ball.y - H / 2, bd = Math.hypot(bx, by) || 1;
        yard.kidWalk(
          clamp(ball.x + (bx / bd) * (KID_R + ball.r + 50), 24, W - 24),
          clamp(ball.y + (by / bd) * (KID_R + ball.r + 50), 24, H - 24));
        for (let t = 0; t < 6; t += DT) yard.step(DT);
      }
    }
  };
  // the base and the middle sized, then pushed together and lifted as a pair
  pushTo(yard.S.balls[0], 46);
  pushTo(yard.S.balls[1], 35);
  pairUp(yard, yard.S.balls[0], yard.S.balls[1]);
  pushTo(yard.S.balls[2], 25);
  pairUp(yard, yard.S.slots[1], yard.S.balls[2]);
  return yard.judge();
}

// shove `mover` against `onto` and have the little one lift the pair
function pairUp(yard, onto, mover) {
  if (!onto || !mover) return;
  const ddx0 = onto.x - mover.x, ddy0 = onto.y - mover.y, dd0 = Math.hypot(ddx0, ddy0) || 1;
  yard.kidWalk(clamp(mover.x - (ddx0 / dd0) * 140, 24, W - 24), clamp(mover.y - (ddy0 / dd0) * 140, 24, H - 24));
  for (let t = 0; t < 150 && !kidAt(yard, mover.x - (ddx0 / dd0) * 140, mover.y - (ddy0 / dd0) * 140, 40); t += DT) yard.step(DT);
  for (let f = 0; f < 720 && mover.stacked == null
    && Math.hypot(mover.x - onto.x, mover.y - onto.y) > mover.r + onto.r + 10; f++) {
    const ddx = onto.x - mover.x, ddy = onto.y - mover.y, dd = Math.hypot(ddx, ddy) || 1;
    yard.kidPush(
      clamp(mover.x + (ddx / dd) * (mover.r + 130), 24, W - 24),
      clamp(mover.y + (ddy / dd) * (mover.r + 130), 24, H - 24));
    yard.step(DT);
  }
  yard.lift();
}

const gridOf = (yard) => Array.from(yard.S.cur).join('');

export default () => {
  const seed = 20261215;
  const notes = [];
  const bad = (m) => { notes.push(m); return false; };
  let pass = true;

  // the same seed lays the same yard twice
  const a = createYard({ seed }), b = createYard({ seed });
  const sameWorld = JSON.stringify(a.S.card) === JSON.stringify(b.S.card)
    && gridOf(a) === gridOf(b)
    && JSON.stringify(a.S.items.map((i) => [i.kind, Math.round(i.x), Math.round(i.y)]))
      === JSON.stringify(b.S.items.map((i) => [i.kind, Math.round(i.x), Math.round(i.y)]))
    && a.S.balls.every((p, i) => Math.hypot(p.x - b.S.balls[i].x, p.y - b.S.balls[i].y) < 1e-9);
  pass = pass && (sameWorld || bad('same seed did not lay the same yard'));

  // play a little: shove ball 0 about, gather some dressing, dress, judge with balls missing
  drive(a, 500, 700, 3);
  drive(a, 1200, 500, 4);
  for (const it of a.S.items.slice(0, 4)) {
    a.kidWalk(it.x, it.y);
    for (let t = 0; t < 40 && !it.taken; t += DT) a.step(DT);
  }
  if (a.S.basket.hat + a.S.basket.coal === 0) pass = pass && bad('gathered nothing from four items');
  a.dress('hat'); a.dress('hat');      // on, then off again: the hat is back in the basket
  if (a.S.dress.hat || a.S.basket.hat !== 1) pass = pass && bad('the hat did not come back off');
  a.dress('scarf'); a.dress('buttons'); a.dress('carrot');
  a.judge();                           // refused: says so, judges nothing
  if (a.S.judged != null) pass = pass && bad('judged with balls missing');

  const savePayload = JSON.parse(JSON.stringify(a.buildSave()));
  const r = createYard({ saved: savePayload });
  const diff = (name, x, y) => { if (JSON.stringify(x) !== JSON.stringify(y)) notes.push(`differs: ${name}: ${JSON.stringify(x)} vs ${JSON.stringify(y)}`); };
  diff('kid', a.S.kid, r.S.kid);
  diff('basket', a.S.basket, r.S.basket);
  diff('dress', a.S.dress, r.S.dress);
  diff('best', a.S.best, r.S.best);
  a.S.balls.forEach((p, i) => diff('ball' + i, { x: p.x, y: p.y, vx: p.vx, vy: p.vy, r: p.r, stacked: p.stacked }, { x: r.S.balls[i].x, y: r.S.balls[i].y, vx: r.S.balls[i].vx, vy: r.S.balls[i].vy, r: r.S.balls[i].r, stacked: r.S.balls[i].stacked }));
  const sameSave = r.S.seed === a.S.seed
    && gridOf(r) === gridOf(a)
    && r.S.balls.every((p, i) => Math.hypot(p.x - a.S.balls[i].x, p.y - a.S.balls[i].y) < 1e-6)
    && JSON.stringify(r.S.kid) === JSON.stringify(a.S.kid)
    && r.S.items.every((it, i) => it.taken === a.S.items[i].taken)
    && JSON.stringify(r.S.basket) === JSON.stringify(a.S.basket)
    && JSON.stringify(r.S.dress) === JSON.stringify(a.S.dress)
    && r.S.best.rounds === a.S.best.rounds;
  pass = pass && (sameSave || bad('restore did not carry the yard across'));

  // and a restored yard judges exactly what the original would have
  const ja = stackAll(a), jr = stackAll(createYard({ saved: JSON.parse(JSON.stringify(savePayload)) }));
  const sameJudge = ja && jr && ja.points === jr.points && ja.stars === jr.stars
    && JSON.stringify(ja.checks) === JSON.stringify(jr.checks);
  pass = pass && (sameJudge || bad('restored yard judged differently'));

  // a shared link for another yard starts fresh but keeps the best
  a.newYard(999);
  const carried = a.S.best.rounds;
  const link = createYard({ saved: JSON.parse(JSON.stringify(a.buildSave())), seed: 12345 });
  pass = pass && (link.S.seed === 12345 || bad('link seed ignored'));
  pass = pass && (link.S.best.rounds === carried || bad('best not carried across a new link'));
  pass = pass && (JSON.stringify(link.S.card) !== JSON.stringify(a.S.card) || bad('new link used the old postcard'));

  // a broken payload is refused, not half-kept
  const broken = createYard({ saved: { v: 1, seed: 5, cur: 'xx', balls: [] } });
  pass = pass && (broken.S.seed === 20261215 && broken.S.balls.length === 3 || bad('broken save not refused'));

  const detail = notes.length ? notes.join('; ')
    : `ok: same world, restore replays (judge ${ja.points}/8, ${ja.stars} stars), link keeps best (${carried}), broken refused`;
  return { pass, detail };
};
