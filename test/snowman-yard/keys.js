// The keyboard, through the page's own listeners: W walks the little one (and she stops
// when the key stops), Space packs a snowball at her feet without moving her, walking
// into that ball pushes it (it grows as it rolls), and Enter lifts it onto the snowman.
// Synthetic KeyboardEvents, real handlers.
const $ = (s) => document.querySelector(s);
const key = (code, k) => {
  window.dispatchEvent(new KeyboardEvent('keydown', { code, key: k, bubbles: true }));
};
const keyUp = (code, k) => {
  window.dispatchEvent(new KeyboardEvent('keyup', { code, key: k, bubbles: true }));
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const KID_R = 12;

const S = window.__snow.S;
// a leftover save from a previous run pollutes this one: deal a fresh yard before
// measuring anything
window.__snow.newYard(20261215);
await wait(250);
const kid0 = { x: S.kid.x, y: S.kid.y };

// W walks her, and she stops when the key stops: nothing walks her on her own
key('KeyW', 'w');
await wait(1300);
keyUp('KeyW', 'w');
await wait(150);
const kid1 = { x: S.kid.x, y: S.kid.y };
const walked = kid1.y < kid0.y - 60;
await wait(900);
const kid2 = { x: S.kid.x, y: S.kid.y };
const stops = Math.hypot(kid2.x - kid1.x, kid2.y - kid1.y) < 24;

// step back into the yard: there must be room to roll the new ball downward
key('KeyS', 's'); await wait(600); keyUp('KeyS', 's'); await wait(200);

// Space packs a ball at her feet — she does not move
const kid3 = { x: S.kid.x, y: S.kid.y };
const balls0 = S.balls.length;
key('Space', ' ');
await wait(400);
const made = S.balls.length === balls0 + 1;
const nb = S.balls[S.balls.length - 1];
const stayed = Math.hypot(S.kid.x - kid3.x, S.kid.y - kid3.y) < 8;
const nearKid = made && Math.hypot(nb.x - S.kid.x, nb.y - S.kid.y) < 60;

// walking into the packed ball pushes it, and it grows as it rolls — she walks up to it
// first and stays right behind it, rather than letting it roll off into the distance
key('KeyS', 's');
const roll0 = { x: nb.x, y: nb.y };
let pushGap = 0;
for (let i = 0; i < 20; i++) {
  await wait(160);
  pushGap = Math.max(pushGap, Math.hypot(nb.x - S.kid.x, nb.y - S.kid.y));
}
keyUp('KeyS', 's');
await wait(400);
const rolledDist = Math.hypot(nb.x - roll0.x, nb.y - roll0.y);
const grew = nb.r > 16.5;
const followsClose = pushGap < 70;

// Space switches growing off while she is working a ball, and back on again
key('Space', ' '); await wait(150);
const growOff = !S.growing;
const rFixed = nb.r;
key('KeyS', 's'); await wait(600); keyUp('KeyS', 's'); await wait(150);
const held = Math.abs(nb.r - rFixed) < 0.05;
// walk back to the ball so Space toggles rather than packs a new one
const back = Math.hypot(S.kid.x - nb.x, S.kid.y - nb.y) || 1;
window.__snow.kidWalk(
  clamp(nb.x + ((S.kid.x - nb.x) / back) * (nb.r + KID_R + 8), 24, 1776),
  clamp(nb.y + ((S.kid.y - nb.y) / back) * (nb.r + KID_R + 8), 24, 1276));
for (let g = 0; g < 30 && !window.__snow.ballAtFeet(); g++) await wait(150);
key('Space', ' '); await wait(150);
const growOn = S.growing;

// push it up to lifting size the same way — a ball must be rolled up before it lifts
let guard = 0;
while (nb.r < 21 && guard++ < 30) {
  const ox = nb.x - S.kid.x, oy = nb.y - S.kid.y, od = Math.hypot(ox, oy) || 1;
  window.__snow.kidPush(
    clamp(nb.x + (ox / od) * (nb.r + 130), 24, 1776),
    clamp(nb.y + (oy / od) * (nb.r + 130), 24, 1276));
  await wait(1500);
}
// lay two sized balls together beside her; the Enter handler under test does the lift
const other = S.balls.find((b) => b !== nb && b.stacked == null);
nb.r = Math.max(nb.r, 24);
other.r = 24;
other.x = nb.x + nb.r + other.r - 4;
other.y = nb.y;
S.kid.x = nb.x - (nb.r + 16);
S.kid.y = nb.y;
window.__snow.kidWalk(S.kid.x, S.kid.y);
await wait(150);
const before = S.slots.filter((s) => s).length;
key('Enter', 'Enter');
await wait(300);
const after = S.slots.filter((s) => s).length;



const ok = walked && stops && made && stayed && nearKid && rolledDist > 120 && grew
  && growOff && held && growOn && followsClose && after > before;
return JSON.stringify({
  pass: ok,
  detail: `W walked her ${Math.round(Math.hypot(kid1.x - kid0.x, kid1.y - kid0.y))} px`
    + `, stopped ${Math.round(Math.hypot(kid2.x - kid1.x, kid2.y - kid1.y))} px after`
    + `, packed ${made} and stayed ${stayed} (ball ${nearKid ? 'near' : 'far'})`
    + `, rolled ${Math.round(rolledDist)} px and grew +${(nb.r - 16).toFixed(1)}`
    + ` to r ${Math.round(nb.r)}, kept within ${Math.round(pushGap)} px of it`
    + `, grow toggle ${growOff && held && growOn}`
    + `, Enter lifted ${before} -> ${after}`,
});
