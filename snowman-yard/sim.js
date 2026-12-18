/* Snowman Yard: the rules. A seeded yard of snow, three snowballs, a little kid and a
   build mat. Roll a ball over fresh snow and it grows (the ground shows where the snow
   is spent, and a ball that crosses its own tracks gains nothing); the dressing — a
   bobble hat, a scarf, coal, a carrot, twigs — lies out in the yard, and the kid
   gathers what it walks past into its basket. Drag the snow and the kid toddles there;
   roll a ball within the kid's reach and the Put-it-on button has the kid lift it onto
   the snowman; dress to match the postcard, then judge. No page access in here: the
   world comes from the seed's streams, time is whatever step(dt) is given, and anything
   the page should hear about goes out through on(event, data).

     const yard = createYard({ saved, seed, on })
       saved    a payload from buildSave() to carry on from, or null
       seed     the yard's seed when there is no save (the page takes it from the URL)
       on       on(event, data): 'roll' {v} while a ball is pushed along, 'stack'
                {slot, r, x, y}, 'unstack' {slot}, 'pick' {kind}, 'dress' {kind, value},
                'judge', 'say' {txt}, 'newyard' {seed} and 'save' after every change

   Verbs: kidWalk(x, y) sends the kid toddling — walking into a ball shoves it along;
   lift() has the kid put the nearest ball it can reach on top of the snowman;
   takeBack() lifts the top ball off; dress(kind) puts a dressing on if the basket can
   pay, or takes it off and pays back; judge() scores the snowman against the postcard;
   newYard(seed) starts over; buildSave() returns the plain payload the page keeps. */

import { streamFor, pick } from '../lib/rng.js';

// ---------- constants ----------
export const W = 1800, H = 1300;           // the yard, in px
export const CELL = 25;                    // the snow grid
export const GW = W / CELL, GH = H / CELL; // 72 x 52 cells
export const MAT = { x: 900, y: 215, r: 96 };   // the build mat
export const BALL_MIN = 16, BALL_MAX = 62;     // a ball starts here and never passes that
export const MIN_STACK = BALL_MIN;         // a packed ball can be lifted; no max, small sits on big
export const TIERS = ['bottom', 'middle', 'head'];
export const BANDS = { bottom: [43, 59], middle: [28, 42], head: [20, 30] };
export const KID_PACE = 130;               // the little one's walking pace, px/s
export const KID_R = 12;                   // the little one's shoulder, for pushing
export const LIFT_REACH = 92;              // how close a ball must come to be lifted
export const PICK_REACH = 34;              // ... and how close a twig, to be gathered
export const KID_HOME = { x: MAT.x - MAT.r - 70, y: MAT.y + 60 };

const DEPTH_GROW = [0, 0.8, 1.6];          // px/s of radius on bare ground, snow, deep snow
const MAXV = 460;                          // px/s, a safety cap
const FRICTION = 2.2, FRICTION_BARE = 5.5; // bare ground drags a rolling ball harder
const BOUNCE = 0.4;                        // off the fence
const WALLIN = 60;                         // the snow is banked against the fence: a
                                           // ball's middle never comes this close in
const MOW = 0.6;                           // the swath a ball mows, as a share of its radius
const DEEP_BLOBS = 12, BARE_BLOBS = 4;     // the yard's drifts and bare patches, from the seed
const WANTED_BUTTONS = [0, 2, 2, 3, 3, 0]; // what postcards ask for (a lone button is odd)

// what each dressing takes out of the basket: arms are two twigs, a button or a pair
// of eyes one coal
export const DRESS_COST = { hat: { hat: 1 }, scarf: { scarf: 1 }, carrot: { carrot: 1 }, arms: { twig: 2 }, buttons: { coal: 1 }, eyes: { coal: 1 } };
export const DRESS_KINDS = ['hat', 'scarf', 'buttons', 'carrot', 'arms'];
export const TRAIT_LABELS = {
  hat: (on) => (on ? 'a bobble hat' : 'no hat'),
  scarf: (on) => (on ? 'a red scarf' : 'no scarf'),
  buttons: (n) => (n ? `${n} coal button${n === 1 ? '' : 's'}` : 'no buttons'),
  carrot: (on) => (on ? 'a carrot nose' : 'no carrot'),
  arms: (on) => (on ? 'twig arms' : 'no arms'),
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ---------- the yard ----------
// Deep drifts give the most snow, bare patches are flags and grass. The mat stands on
// paved flags. Everything is laid out from the seed alone, so a link carries a yard.
function buildYard(seed) {
  const rnd = streamFor(seed, 'yard');
  const cur = new Uint8Array(GW * GH).fill(1);
  const blob = (n, val, rmin, rmax) => {
    for (let k = 0; k < n; k++) {
      const cx = 3 + rnd() * (GW - 6), cy = 3 + rnd() * (GH - 6), rad = rmin + rnd() * (rmax - rmin);
      for (let j = Math.max(0, Math.floor(cy - rad)); j <= Math.min(GH - 1, Math.ceil(cy + rad)); j++)
        for (let i = Math.max(0, Math.floor(cx - rad)); i <= Math.min(GW - 1, Math.ceil(cx + rad)); i++)
          if ((i + 0.5 - cx) ** 2 + (j + 0.5 - cy) ** 2 <= rad * rad) cur[j * GW + i] = val;
    }
  };
  blob(DEEP_BLOBS, 2, 3, 8);
  blob(BARE_BLOBS, 0, 2, 5);
  // flags under the mat, a little wider than the mat itself
  const mi = MAT.x / CELL, mj = MAT.y / CELL, mr = (MAT.r + 14) / CELL;
  for (let j = Math.max(0, Math.floor(mj - mr)); j <= Math.min(GH - 1, Math.ceil(mj + mr)); j++)
    for (let i = Math.max(0, Math.floor(mi - mr)); i <= Math.min(GW - 1, Math.ceil(mi + mr)); i++)
      if ((i + 0.5 - mi) ** 2 + (j + 0.5 - mj) ** 2 <= mr * mr) cur[j * GW + i] = 0;
  const base = Uint8Array.from(cur);
  const starts = [];
  for (let k = 0; k < 3; k++) {
    starts.push({
      x: W * (0.24 + 0.26 * k) + (rnd() - 0.5) * 90,
      y: H - 150 + (rnd() - 0.5) * 70,
    });
  }
  return { cur, base, starts };
}

// ---------- the postcard ----------
const PATRONS = ['Mrs Fircone', 'Uncle Hollis', 'the Larkspur twins', 'Miss Ember',
  'Doctor Sorrel', 'the vicar', 'Nan Winn', 'the Puddle family'];
const WISHES = ['wants a snowman by teatime', 'has ordered a gentleman of snow',
  'asks for a snowman, well brushed', 'would like a snowman to wave at',
  'has written in about a snowman', 'hopes for one before the thaw',
  'wants a snowman with presence', 'requests a snowman, and hurry'];

export function buildPostcard(seed) {
  const rnd = streamFor(seed, 'postcard');
  return {
    seed,
    patron: pick(rnd, PATRONS),
    wish: pick(rnd, WISHES),
    want: {
      hat: rnd() < 0.65,
      scarf: rnd() < 0.7,
      buttons: pick(rnd, WANTED_BUTTONS),
      carrot: rnd() < 0.75,
      arms: rnd() < 0.7,
    },
  };
}

// ---------- the dressing, out in the yard ----------
// A yard always holds what its postcard asks for (the same seed lays both), plus a few
// extras; the kid gathers them into the basket by walking past.
export const ITEM_KINDS = ['hat', 'scarf', 'carrot', 'twig', 'coal'];
const ITEM_NAMES = { hat: 'a bobble hat', scarf: 'a red scarf', carrot: 'a carrot', twig: 'a twig', coal: 'a lump of coal' };

function buildItems(seed, want, starts) {
  const rnd = streamFor(seed, 'items');
  const items = [];
  const add = (kind, n) => { for (let k = 0; k < n; k++) items.push({ id: items.length, kind, x: 0, y: 0, taken: false }); };
  add('hat', (want.hat ? 1 : 0) + (rnd() < 0.4 ? 1 : 0));
  add('scarf', (want.scarf ? 1 : 0) + (rnd() < 0.4 ? 1 : 0));
  add('carrot', (want.carrot ? 1 : 0) + 1 + (rnd() < 0.5 ? 1 : 0));
  add('twig', (want.arms ? 2 : 0) + 3);
  add('coal', want.buttons + 4);
  for (const it of items) {
    for (let tries = 0; tries < 40; tries++) {
      const x = 90 + rnd() * (W - 180), y = 90 + rnd() * (H - 180);
      if (Math.hypot(x - MAT.x, y - MAT.y) < MAT.r + 70) continue;
      if (starts.some((p) => Math.hypot(x - p.x, y - p.y) < 80)) continue;
      if (items.some((o) => !o.taken && o.x && Math.hypot(x - o.x, y - o.y) < 44)) continue;
      it.x = x; it.y = y;
      break;
    }
    if (!it.x && !it.y) { it.x = 120 + rnd() * (W - 240); it.y = H - 200 - rnd() * 300; }
  }
  return items;
}

// ---------- the game ----------
export function createYard({ saved, seed, on = () => {} } = {}) {
  const emit = on;
  const S = {};
  const roll = { t: 0 };         // time since the last crunch
  const said = new Map();        // throttles for the once-in-a-while remarks
  let clock = 0;                 // a small sim clock, only for throttling remarks

  // ----- starting, restoring -----
  function fresh(s) {
    const y = buildYard(s >>> 0);
    S.seed = s >>> 0;
    S.cur = y.cur;
    S.base = y.base;
    S.balls = y.starts.map((p, i) => ({ id: i, x: p.x, y: p.y, vx: 0, vy: 0, r: BALL_MIN, stacked: null }));
    S.slots = [null, null, null];
    S.kid = { x: KID_HOME.x, y: KID_HOME.y, tx: KID_HOME.x, ty: KID_HOME.y, face: 1, mode: 'walk', fdx: 0, fdy: 1, detour: null };
    S.card = buildPostcard(S.seed);
    S.items = buildItems(S.seed, S.card.want, y.starts);
    S.basket = { hat: 0, scarf: 0, carrot: 0, twig: 0, coal: 0 };
    S.dress = { hat: false, scarf: false, buttons: 0, carrot: false, arms: false, eyes: false };
    S.growing = true;                 // Space switches the snow's grip on and off
    S.judged = null;
    S.best = { rounds: 0, stars: 0 };
  }

  function restore(v) {
    if (!v || v.v !== 1 || typeof v.seed !== 'number') return false;
    if (typeof v.cur !== 'string' || v.cur.length !== GW * GH || /[^0-2]/.test(v.cur)) return false;
    if (!Array.isArray(v.balls) || v.balls.length < 3) return false;
    const y = buildYard(v.seed);
    S.seed = v.seed >>> 0;
    S.cur = y.cur;
    S.base = y.base;
    for (let k = 0; k < GW * GH; k++) S.cur[k] = v.cur.charCodeAt(k) - 48;
    S.balls = v.balls.map((b, i) => {
      const ok = b && Number.isFinite(b.x) && Number.isFinite(b.y) && Number.isFinite(b.r);
      const st = b && (b.stacked === 0 || b.stacked === 1 || b.stacked === 2) ? b.stacked : null;
      return ok ? { id: i, x: b.x, y: b.y, vx: b.vx || 0, vy: b.vy || 0, r: clamp(b.r, BALL_MIN, BALL_MAX), stacked: st } : null;
    });
    if (S.balls.some((b) => b == null)) return false;
    S.slots = [null, null, null];
    for (const b of S.balls) if (b.stacked != null) S.slots[b.stacked] = b;
    S.kid = v.kid && Number.isFinite(v.kid.x) && Number.isFinite(v.kid.y)
      ? { x: clamp(v.kid.x, 20, W - 20), y: clamp(v.kid.y, 20, H - 20), tx: clamp(v.kid.tx || v.kid.x, 20, W - 20), ty: clamp(v.kid.ty || v.kid.y, 20, H - 20), face: v.kid.face || 1, mode: v.kid.mode === 'push' ? 'push' : 'walk', fdx: Number.isFinite(v.kid.fdx) ? clamp(v.kid.fdx, -1, 1) : 0, fdy: Number.isFinite(v.kid.fdy) ? clamp(v.kid.fdy, -1, 1) : 1, detour: null }
      : { x: KID_HOME.x, y: KID_HOME.y, tx: KID_HOME.x, ty: KID_HOME.y, face: 1, mode: 'walk', fdx: 0, fdy: 1, detour: null };
    S.card = buildPostcard(S.seed);
    S.items = buildItems(S.seed, S.card.want, y.starts);
    if (Array.isArray(v.items) && v.items.length === S.items.length) {
      for (let k = 0; k < S.items.length; k++) S.items[k].taken = !!v.items[k].taken;
    } else return false;
    S.basket = { hat: 0, scarf: 0, carrot: 0, twig: 0, coal: 0 };
    if (v.basket) for (const k of ITEM_KINDS) S.basket[k] = Number.isInteger(v.basket[k]) && v.basket[k] >= 0 ? v.basket[k] : 0;
    S.dress = {
      hat: !!(v.dress && v.dress.hat),
      scarf: !!(v.dress && v.dress.scarf),
      buttons: Number.isInteger(v.dress?.buttons) && v.dress.buttons >= 0 && v.dress.buttons <= 3 ? v.dress.buttons : 0,
      carrot: !!(v.dress && v.dress.carrot),
      arms: !!(v.dress && v.dress.arms),
      eyes: !!(v.dress && v.dress.eyes),
    };
    S.judged = v.judged && Number.isFinite(v.judged.points) ? { ...v.judged } : null;
    S.growing = v.growing !== false;   // a save from before the toggle was always growing
    S.best = v.best && Number.isFinite(v.best.rounds)
      ? { rounds: v.best.rounds, stars: v.best.stars || 0 } : { rounds: 0, stars: 0 };
    return true;
  }

  if (!(saved && restore(saved))) fresh(seed != null ? seed : 20261215);
  else if (seed != null && (seed >>> 0) !== S.seed) {
    // a shared link names another yard: lay that one fresh, keep the player's best
    const best = S.best;
    fresh(seed >>> 0);
    S.best = best;
  }

  // ----- small helpers -----
  const depthAt = (x, y) => {
    const i = Math.floor(x / CELL), j = Math.floor(y / CELL);
    return i >= 0 && j >= 0 && i < GW && j < GH ? S.cur[j * GW + i] : 0;
  };
  // where a ball in this slot is drawn: the pile stands where its base ball was laid
  const stackTop = (slot) => {
    const base = S.slots[0];
    let y = (base ? base.y : MAT.y) + 14;
    for (let k = 0; k <= slot; k++) {
      const r = S.slots[k] ? S.slots[k].r : (BANDS[TIERS[k]][0] + BANDS[TIERS[k]][1]) / 2;
      y -= k === 0 ? r : (S.slots[k - 1].r + r) * 0.78;
    }
    return y;
  };
  function once(key, every, txt) {
    const last = said.get(key);
    if (last != null && clock - last < every) return;
    said.set(key, clock);
    emit('say', { txt });
  }

  // ----- the little one -----
  // kidWalk is a walk (she steps round the balls); kidPush is a push order (walking
  // into the ball shoves it along, and it gathers as it rolls)
  function kidWalk(x, y) {
    S.kid.tx = clamp(x, 24, W - 24);
    S.kid.ty = clamp(y, 24, H - 24);
    S.kid.mode = 'walk';
  }
  function kidPush(x, y) {
    S.kid.tx = clamp(x, 24, W - 24);
    S.kid.ty = clamp(y, 24, H - 24);
    S.kid.mode = 'push';
  }

  // the kid puts a ball on top of the snowman: the one you name, or the nearest it can
  // reach when the button is pressed without one
  function lift() {
    const loose = S.balls.filter((b) => b.stacked == null);
    const top = topBall();
    const kidNear = (x, y) => Math.hypot(x - S.kid.x, y - S.kid.y) < 220;
    // two loose balls touching, or a loose ball touching the pile's top: the smaller
    // goes on top of the larger, and the snowman stands where it was made. The one going
    // on must exist as a real ball (MIN_STACK = packed size) — no maximum, so a small head
    // is always welcome on a big base. When several pairs qualify, pick the one the kid is
    // nearest to — so the ball you just pushed is the one that stacks.
    let onto = null, mover = null, bd = 1e9, tooSmall = false;
    for (let a = 0; a < loose.length; a++) for (let c = a + 1; c < loose.length; c++) {
      const p = loose[a], q = loose[c];
      const d = Math.hypot(p.x - q.x, p.y - q.y);
      if (d > p.r + q.r + 32) continue;
      if (!kidNear((p.x + q.x) / 2, (p.y + q.y) / 2)) continue;
      const small = p.r <= q.r ? p : q;
      if (small.r < MIN_STACK) { tooSmall = true; continue; }
      const kd = Math.hypot((p.x + q.x) / 2 - S.kid.x, (p.y + q.y) / 2 - S.kid.y);
      if (kd < bd) { bd = kd; onto = small === p ? q : p; mover = small; }
    }
    // only add to an existing pile when it is not already a finished snowman
    if (top && !S.slots.every((s) => s != null)) {
      // a loose ball laid against any tier of the pile goes on top of it — with a
      // generous touch, so the second of a pair still counts after the first went up
      const base = S.slots[0];
      for (const b of loose) {
        let touching = false;
        for (let k = 0; k < S.slots.length; k++) {
          const t = S.slots[k];
          if (!t) continue;
          const td = Math.hypot(b.x - base.x, b.y - stackTop(k));
          if (td <= t.r + b.r + 44) { touching = true; break; }
        }
        if (!touching) continue;
        if (!kidNear((b.x + base.x) / 2, (b.y + base.y) / 2)) continue;
        if (b.r < MIN_STACK) { tooSmall = true; continue; }
        // any size above the minimum can go on: the pile sorts itself biggest-at-bottom
        // afterwards, so a small head is welcome and a big ball takes its proper place
        const kd = Math.hypot((b.x + base.x) / 2 - S.kid.x, (b.y + base.y) / 2 - S.kid.y);
        if (kd < bd) { bd = kd; onto = top; mover = b; }
      }
    }
    // a finished snowman stays put — unless the kid is by a new loose pair (closest to
    // her). Then take the old one apart so that pair can become the new snowman here.
    if (S.slots.every((s) => s != null)) {
      if (mover && onto && onto.stacked == null) {
        for (let k = S.slots.length - 1; k >= 0; k--) takeBack();
      } else {
        once('fullmat', 3, 'That snowman is already built — take a ball back, or start a new yard.');
        return null;
      }
    }
    if (!mover) {
      once(tooSmall ? 'toosmall' : 'nopair', 2, tooSmall
        ? 'That one is too small to put on — roll it a little first.'
        : 'Push two snowballs together, then press Enter to put one on top.');
      return null;
    }
    const fx = mover.x, fy = mover.y;
    if (S.slots[0] == null) {
      // the pair becomes the snowman: the larger underneath, the smaller on top
      onto.stacked = 0; S.slots[0] = onto;
      mover.stacked = 1; S.slots[1] = mover;
      mover.x = onto.x; mover.y = onto.y;
      emit('stack', { slot: 0, r: onto.r, id: onto.id, x: onto.x, y: onto.y });
      emit('stack', { slot: 1, r: mover.r, id: mover.id, x: fx, y: fy });
    } else {
      const slot = S.slots.indexOf(null);
      if (slot < 0) { once('fullstack', 3, 'The snowman is built — judge it, or take a ball back.'); return null; }
      mover.stacked = slot;
      S.slots[slot] = mover;
      mover.x = onto.x; mover.y = onto.y;
      // the little one sets the pile right: biggest on the bottom, smallest on top
      const standing = S.slots.filter(Boolean).sort((p, q) => q.r - p.r);
      S.slots.fill(null);
      standing.forEach((b, k) => { b.stacked = k; S.slots[k] = b; });
      emit('stack', { slot: mover.stacked, r: mover.r, id: mover.id, x: fx, y: fy });
    }
    mover.vx = mover.vy = 0;
    emit('save');
    return mover;
  }

  // the topmost ball of a standing pile, if one is going
  function topBall() {
    for (let slot = S.slots.length - 1; slot >= 0; slot--) if (S.slots[slot]) return S.slots[slot];
    return null;
  }

  // a pair the little one could lift right now, for the prompt and the button.
  // Only shows for balls the kid is actually standing by (not across the yard).
  function stackable() {
    const loose = S.balls.filter((b) => b.stacked == null);
    const top = topBall();
    const near = (x, y) => Math.hypot(x - S.kid.x, y - S.kid.y) < 220;
    let best = null, bd = 1e9;
    for (let a = 0; a < loose.length; a++) for (let c = a + 1; c < loose.length; c++) {
      const p = loose[a], q = loose[c];
      if (Math.min(p.r, q.r) < MIN_STACK) continue;
      if (Math.hypot(p.x - q.x, p.y - q.y) > p.r + q.r + 32) continue;
      const x = (p.x + q.x) / 2, y = (p.y + q.y) / 2;
      const kd = Math.hypot(x - S.kid.x, y - S.kid.y);
      if (near(x, y) && kd < bd) { bd = kd; best = { x, y, ids: [p.id, q.id] }; }
    }
    // a finished pile can't take more, but a nearby loose pair can start a new one
    if (S.slots.every((s) => s != null)) return best;
    if (top) for (const b of loose) {
      if (b.r < MIN_STACK) continue;
      if (Math.hypot(b.x - top.x, b.y - top.y) > top.r + b.r + 44) continue;
      const x = (b.x + top.x) / 2, y = (b.y + top.y) / 2;
      const kd = Math.hypot(x - S.kid.x, y - S.kid.y);
      if (near(x, y) && kd < bd) { bd = kd; best = { x, y, ids: [b.id, top.id] }; }
    }
    return best;
  }

  // Space switches the snow's grip: with growing off she can roll a ball about without
  // fattening it — handy when a head is already the size it needs to be
  function toggleGrow() {
    S.growing = !S.growing;
    // say it every time — a toggle that gives no feedback feels broken
    emit('say', { txt: S.growing ? 'Snowballs grow as you roll them.' : 'Snowballs will stay this size.' });
    emit('save');
    return S.growing;
  }

  // the loose ball she is standing over — right at her feet, touching — is the one
  // Space toggles growing on. A ball merely nearby does not stop her packing a new one
  function ballAtFeet() {
    let best = null, bd = 1e9;
    for (const b of S.balls) {
      if (b.stacked != null) continue;
      const d = Math.hypot(b.x - S.kid.x, b.y - S.kid.y);
      if (d <= b.r + KID_R + 6 && d < bd) { bd = d; best = b; }
    }
    return best;
  }

  // the little one packs a snowball out of the snow at her feet: any snow about her
  // will do (her cell or a neighbour's), and with room for a ball of its own. The snow
  // she scoops is spent making it.
  function make() {
    const kd = S.kid;
    const ci = Math.floor(kd.x / CELL), cj = Math.floor(kd.y / CELL);
    let snowy = null;
    for (let j = cj - 2; j <= cj + 2 && !snowy; j++) {
      for (let i = ci - 2; i <= ci + 2 && !snowy; i++) {
        if (i < 0 || j < 0 || i >= GW || j >= GH) continue;
        if (S.cur[j * GW + i] > 0) snowy = { i, j };
      }
    }
    if (!snowy) {
      once('nosnow', 1.5, 'No snow here — this patch is spent. Find the white stuff.');
      return null;
    }
    for (const b of S.balls) {
      if (b.stacked != null) continue;
      if (Math.hypot(b.x - kd.x, b.y - kd.y) < b.r + BALL_MIN - 12) {
        once('crowded', 1.5, 'Too close to another snowball — walk a little way off first.');
        return null;
      }
    }
    const fd = Math.hypot(kd.fdx, kd.fdy) || 1;
    const fx = kd.fdx / fd, fy = kd.fdy / fd;
    const ball = {
      id: S.balls.length,
      x: clamp(kd.x + fx * (KID_R + BALL_MIN - 2), 24, W - 24),
      y: clamp(kd.y + fy * (KID_R + BALL_MIN - 2), 24, H - 24),
      vx: 0, vy: 0, r: BALL_MIN, stacked: null,
    };
    S.balls.push(ball);
    if (S.cur[snowy.j * GW + snowy.i] > 0) S.cur[snowy.j * GW + snowy.i]--;
    emit('make', { id: ball.id, x: ball.x, y: ball.y });
    emit('save');
    return ball;
  }

  function takeBack() {
    for (let slot = S.slots.length - 1; slot >= 0; slot--) {
      const b = S.slots[slot];
      if (!b) continue;
      S.slots[slot] = null;
      b.stacked = null;
      // laid down just south of the pile, touching its base ball's circle so the pair
      // is ready for the next lift
      const base = S.slots[0];
      if (base) {
        b.x = base.x;
        b.y = stackTop(0) + base.r + b.r - 8;
      }
      b.vx = b.vy = 0;
      emit('unstack', { slot, id: b.id });
      emit('save');
      return b;
    }
    return null;
  }

  // ----- dressing, out of the basket -----
  function dress(kind) {
    if (kind === 'buttons') {
      if (S.dress.buttons >= 3) {           // brush them all off and back into the basket
        S.basket.coal += S.dress.buttons;
        S.dress.buttons = 0;
        emit('dress', { kind, value: 0 });
        emit('save');
        return 0;
      }
      if (S.basket.coal < 1) {
        once('no-coal', 2, 'No coal in the basket yet — little dark lumps are out in the yard.');
        return null;
      }
      S.basket.coal--;
      S.dress.buttons++;
      emit('dress', { kind, value: S.dress.buttons });
      emit('save');
      return S.dress.buttons;
    }
    const item = { hat: 'hat', scarf: 'scarf', carrot: 'carrot', arms: 'twig', eyes: 'coal' }[kind];
    if (!item) return null;
    if (S.dress[kind]) {                    // take it off: the bits go back in the basket
      S.basket[item] += item === 'twig' ? 2 : 1;
      S.dress[kind] = false;
      emit('dress', { kind, value: false });
      emit('save');
      return false;
    }
    const need = DRESS_COST[kind][item];
    if (S.basket[item] < need) {
      if (kind === 'eyes') {
        once('no-eyes', 2, 'No coal in the basket yet — little dark lumps are out in the yard.');
        return null;
      }
      once('no-' + kind, 2, `No ${ITEM_NAMES[item]}${need > 1 ? 's' : ''} in the basket yet — they are out in the yard somewhere.`);
      return null;
    }
    S.basket[item] -= need;
    S.dress[kind] = true;
    emit('dress', { kind, value: true });
    emit('save');
    return true;
  }

  // the one coal button does both coal jobs in a fixed order: a button on the body,
  // three of those, then the eyes on the face — and one more press brushes everything
  // coal back into the basket. Coal is never spent on a snowman that has no spot for it.
  function dressCoal() {
    if (S.dress.eyes && S.dress.buttons >= 3) {
      S.basket.coal += S.dress.buttons + 1;
      S.dress.buttons = 0;
      S.dress.eyes = false;
      emit('dress', { kind: 'coal', value: 0 });
      once('coalsweep', 2, 'All the coal is back in the basket.');
      emit('save');
      return 0;
    }
    if (!S.slots[1]) {
      once('needbody', 2, 'The coal goes on the snowman — stack a middle ball first.');
      return null;
    }
    const wantEyes = S.dress.buttons >= 3;
    if (wantEyes && !S.slots[2]) {
      once('needhead', 2, 'The eyes go on the head — stack all three balls first.');
      return null;
    }
    if (S.basket.coal < 1) {
      once('no-coal', 2, 'No coal in the basket yet — little dark lumps are out in the yard.');
      return null;
    }
    S.basket.coal--;
    if (!wantEyes) {
      S.dress.buttons++;
      emit('say', { txt: `A coal button — ${S.dress.buttons} of 3.` });
      emit('dress', { kind: 'buttons', value: S.dress.buttons });
      emit('save');
      return S.dress.buttons;
    }
    S.dress.eyes = true;
    emit('say', { txt: 'Coal eyes, on the face.' });
    emit('dress', { kind: 'eyes', value: true });
    emit('save');
    return true;
  }

  // ----- the postcard's judgement -----
  function judge() {
    if (S.slots.some((s) => s == null)) {
      once('needstack', 2, 'Stack all three balls on the mat first.');
      return null;
    }
    const want = S.card.want, got = S.dress;
    const checks = {};
    const notes = [];
    let points = 0;
    for (let k = 0; k < 3; k++) {
      const tier = TIERS[k], [lo, hi] = BANDS[tier];
      const r = S.slots[k].r, ok = r >= lo && r <= hi;
      checks[tier] = ok;
      if (ok) points++;
      notes.push(`the ${tier} ball is ${Math.round(r * 2)} across — ${ok ? 'right' : r < lo ? 'too small' : 'too big'} (wanted about ${Math.round(lo + hi)} across)`);
    }
    for (const kind of DRESS_KINDS) {
      const ok = got[kind] === want[kind];
      checks[kind] = ok;
      if (ok) points++;
      notes.push(`${ok ? 'thank you for' : 'wanted'} ${TRAIT_LABELS[kind](want[kind])}`);
    }
    const max = 8;
    const stars = points >= 7 ? 3 : points >= 5 ? 2 : points >= 3 ? 1 : 0;
    S.judged = { points, max, stars, checks, notes };
    if (!said.has('judged-round')) S.best.rounds++;
    said.set('judged-round', 1);
    S.best.stars = Math.max(S.best.stars, stars);
    emit('judge', S.judged);
    emit('save');
    return S.judged;
  }

  function newYard(next) {
    const best = S.best;         // a new yard is the player's choice; the best stays
    fresh(Number.isFinite(next) ? next : 20261215);
    S.best = best;
    said.clear();
    emit('newyard', { seed: S.seed });
    emit('save');
  }

  // ----- the world tick -----
  function step(dt) {
    if (!(dt > 0)) return;
    clock += dt;
    // the little one walks towards the pointer's last word. Walking into a ball shoves
    // it along at a pace its size allows — but only when the walk is aimed at it (the
    // target lies just beyond it, within arm's reach of a push); when just travelling,
    // she steps round the balls in her way. A ball only gathers snow under a push.
    const kd = S.kid;
    const pushed = new Set();
    const kdx = kd.tx - kd.x, kdy = kd.ty - kd.y, kdd = Math.hypot(kdx, kdy);
    if (kdd > 2) {
      const ux = kdx / kdd, uy = kdy / kdd;
      let capLen = Math.min(KID_PACE * dt, kdd);
      let mx = ux, my = uy;
      if (kd.mode === 'push') {
        // a push order: the nearest ball in her path is shoved along, and gathers as
        // it rolls
        let shove = null, shoveAlong = 1e9;
        for (const b of S.balls) {
          if (b.stacked != null) continue;
          const bx = b.x - kd.x, by = b.y - kd.y;
          const alongB = bx * ux + by * uy;
          if (alongB <= -(KID_R + b.r) || alongB > 620) continue;
          const off = Math.abs(bx * uy - by * ux);
          if (off > b.r + KID_R + 6) continue;
          if (alongB < shoveAlong) { shoveAlong = alongB; shove = b; }
        }
        if (shove) {
          // the nearest ball in her path is the one she shoves — a fresh ball at her
          // feet counts even though it is barely in front of her. Only cap her stride
          // while she is still closing a gap; once touching/overlapping she keeps moving
          // with the push (capping to 0 would freeze her and let the ball zip away).
          const edge = shoveAlong - (KID_R + shove.r);
          if (edge > 0) capLen = Math.min(capLen, edge);
          const pace = KID_PACE * (0.3 + 0.7 * Math.min(1, 28 / shove.r));
          shove.vx = ux * pace;
          shove.vy = uy * pace;
          pushed.add(shove);
        }
      } else {
        // just walking: a ball in her path gets stepped round — she commits to a
        // detour point beside it, then carries on. Gathering never fattens a ball.
        let detour = kd.detour;
        if (detour && Math.hypot(detour.x - kd.x, detour.y - kd.y) < 12) detour = kd.detour = null;
        if (!detour) {
          for (const b of S.balls) {
            if (b.stacked != null) continue;
            const bx = b.x - kd.x, by = b.y - kd.y;
            const alongB = bx * ux + by * uy;
            if (alongB <= 0 || alongB > kdd) continue;
            const off = bx * uy - by * ux;
            if (Math.abs(off) < b.r + KID_R + 8) {
              const side = Math.sign(off) || 1;
              detour = kd.detour = {
                x: clamp(b.x + uy * side * (b.r + KID_R + 60), 24, W - 24),
                y: clamp(b.y - ux * side * (b.r + KID_R + 60), 24, H - 24),
              };
              break;
            }
          }
        }
        if (detour) {
          const ddx = detour.x - kd.x, ddy = detour.y - kd.y, ddn = Math.hypot(ddx, ddy) || 1;
          mx = ddx / ddn; my = ddy / ddn;
          capLen = Math.min(KID_PACE * dt, ddn);
        }
      }
      kd.x += (kd.mode === 'push' ? ux : mx) * capLen;
      kd.y += (kd.mode === 'push' ? uy : my) * capLen;
      if (capLen > 0) { kd.fdx = kd.mode === 'push' ? ux : mx; kd.fdy = kd.mode === 'push' ? uy : my; }
      if (Math.abs(kdx) > 4) kd.face = Math.sign(kdx);
    }
    // the little one gathers what comes close, walking or standing
    for (const it of S.items) {
      if (it.taken) continue;
      if (Math.hypot(it.x - kd.x, it.y - kd.y) < PICK_REACH) {
        it.taken = true;
        S.basket[it.kind]++;
        emit('pick', { kind: it.kind, id: it.id });
        emit('save');
      }
    }
    for (const b of S.balls) {
      if (b.stacked != null) continue;
      const k = Math.exp(-(depthAt(b.x, b.y) === 0 ? FRICTION_BARE : FRICTION) * dt);
      b.vx *= k; b.vy *= k;
      const sp = Math.hypot(b.vx, b.vy);
      if (sp > MAXV) { b.vx *= MAXV / sp; b.vy *= MAXV / sp; }
      const px = b.x, py = b.y;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      // the fence round the yard, banked with snow: a ball's middle keeps WALLIN off it
      if (b.x < WALLIN + b.r) { b.x = WALLIN + b.r; if (b.vx < 0) b.vx = -b.vx * BOUNCE; }
      if (b.x > W - WALLIN - b.r) { b.x = W - WALLIN - b.r; if (b.vx > 0) b.vx = -b.vx * BOUNCE; }
      if (b.y < WALLIN + b.r) { b.y = WALLIN + b.r; if (b.vy < 0) b.vy = -b.vy * BOUNCE; }
      if (b.y > H - WALLIN - b.r) { b.y = H - WALLIN - b.r; if (b.vy > 0) b.vy = -b.vy * BOUNCE; }
      // fresh snow grows the ball — but only under the kid's push, and only while the
      // ball really travels (a ball pressed against the bank gathers nothing). The
      // sample rides a cell ahead of the ball, so a cell pays out as it is crossed; the
      // pass mows only behind the motion, so the snow ahead is always fresh to roll
      // into and a ball never grows sitting still. Crossing your own tracks gains
      // nothing.
      const pushedNow = pushed.has(b);
      const moved = Math.hypot(b.x - px, b.y - py);
      const ahead = CELL / 250;                  // s: a cell's width at a middling pace
      const ld = (pushedNow && moved > 0.5) ? depthAt(b.x + b.vx * ahead, b.y + b.vy * ahead) : 0;
      if (ld > 0 && S.growing && b.r < BALL_MAX) b.r = Math.min(BALL_MAX, b.r + DEPTH_GROW[ld] * dt);
      const mowR = Math.max(b.r * MOW, CELL * 0.7);
      const i0 = Math.max(0, Math.floor((b.x - mowR) / CELL)), i1 = Math.min(GW - 1, Math.floor((b.x + mowR) / CELL));
      const j0 = Math.max(0, Math.floor((b.y - mowR) / CELL)), j1 = Math.min(GH - 1, Math.floor((b.y + mowR) / CELL));
      const moving = sp > 8;
      const ci = Math.floor(b.x / CELL), cj = Math.floor(b.y / CELL);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const dx = (i + 0.5) * CELL - b.x, dy = (j + 0.5) * CELL - b.y;
        if (dx * dx + dy * dy > mowR * mowR) continue;
        if (moving) { if (b.vx * dx + b.vy * dy >= 0) continue; }  // ahead of the ball: not yet
        else if (i !== ci || j !== cj) continue;                   // standing: only the middle cell
        if (S.cur[j * GW + i] > 0) S.cur[j * GW + i]--;
      }
      // crunches while the kid pushes a ball that is actually rolling
      if (pushedNow && moved > 0.5 && sp > 20) {
        roll.t += dt;
        if (roll.t > 0.16) { roll.t = 0; emit('roll', { v: Math.min(1, sp / KID_PACE) }); }
      }
    }
    // balls nudge each other aside
    const free = S.balls.filter((b) => b.stacked == null);
    for (let a = 0; a < free.length; a++) for (let c = a + 1; c < free.length; c++) {
      const p = free[a], q = free[c];
      const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy), min = p.r + q.r;
      if (d > 0 && d < min) {
        const push = (min - d) / 2, nx = dx / d, ny = dy / d;
        p.x -= nx * push; p.y -= ny * push;
        q.x += nx * push; q.y += ny * push;
        const rel = (q.vx - p.vx) * nx + (q.vy - p.vy) * ny;
        if (rel < 0) {
          p.vx += nx * rel * 0.6; p.vy += ny * rel * 0.6;
          q.vx -= nx * rel * 0.6; q.vy -= ny * rel * 0.6;
        }
      }
    }
  }

  // ----- keeping the game -----
  const buildSave = () => ({
    v: 1,
    seed: S.seed,
    cur: Array.from(S.cur).join(''),
    balls: S.balls.map((b) => ({ x: b.x, y: b.y, vx: b.vx, vy: b.vy, r: b.r, stacked: b.stacked })),
    kid: { x: S.kid.x, y: S.kid.y, tx: S.kid.tx, ty: S.kid.ty, face: S.kid.face, mode: S.kid.mode, fdx: S.kid.fdx, fdy: S.kid.fdy },
    items: S.items.map((it) => ({ taken: it.taken })),
    basket: { ...S.basket },
    dress: { ...S.dress },
    growing: S.growing,
    judged: S.judged ? JSON.parse(JSON.stringify(S.judged)) : null,
    best: { ...S.best },
  });

  const text = () => JSON.stringify({
    seed: S.seed,
    balls: S.balls.map((b) => ({ r: Math.round(b.r), stacked: b.stacked })),
    basket: S.basket,
    dress: S.dress,
    growing: S.growing,
    judged: S.judged && S.judged.points,
    best: S.best,
  });

  return {
    S,
    step, kidWalk, kidPush, make, lift, takeBack, dress, dressCoal, judge, newYard, buildSave,
    toggleGrow, ballAtFeet,
    stackable, depthAt, stackTop,
    text,
  };
}
