/* A bot lives at Reedwater for three weeks through the real verbs, on three seeds.

   On land it plays the way a player might: keeps Isla's needs up first (sleep at night, eat,
   swim, chat to hikers or call home, sketch, sit down), then works through the builds in
   order (campfire, stall, workbench, garden beds, the cabin frame, a coop, the cabin, the dock
   and boat, then the rooms), gathering or ordering whatever the next one is short of, and
   swimming out for litter by the bank. Spare time goes on fishing, cooking and making things,
   and keeping the honesty stall stocked.

   Once there is a boat it goes out most days and rows it through row({ L, R, back }) alone,
   as a player does, steering by the sim's pilot along a route over the water: sweeping up
   litter, leading lost young home slowly enough that they keep up, ferrying animals home off
   their logs, freeing tangled birds, landing on the island and the far shore, and rowing back
   to the dock before dark.

   The case checks the whole arc comes off: the cabin stands, the stall earns, Isla is not left
   struggling, the boat reaches the island and the far shore, the lake gets tidied and its
   creatures helped, and nothing got stuck. live(seed, days) is exported so save.node.js can
   grow a homestead the same way. */
import { createReedwater } from '../../reedwater/sim.js';
import { BUILDS, CROPS, RECIPES, CRAFTS, ITEMS, SHOP_BY, valueOf, hasTag, item, base, HOLD_CAP } from '../../reedwater/content.js';

const PLAN = ['campfire', 'stall', 'workbench', 'bed', 'seat', 'bed', 'frame', 'coop', 'cabin', 'dock', 'boat', 'porch', 'kitchen', 'bathroom', 'bedroom', 'loft', 'hammock'];

const d2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const regionOf = (w, p) => w.region[w.idx(Math.floor(p.x), Math.floor(p.z))];
// the nearest thing on the same bit of land as Isla (the far shore needs the boat)
function nearest(w, test, from = w.P) {
  let best = null, bd = Infinity;
  const here = regionOf(w, w.P);
  for (const o of w.things) if (test(o) && regionOf(w, o) === here) { const d = d2(o, from); if (d < bd) { bd = d; best = o; } }
  return best;
}
function spot(w, b) {
  const spec = BUILDS[b];
  if (spec.at === 'plot' || spec.at === 'dock') return w.fits(b, 0, 0).ok ? { x: 0, z: 0 } : null;
  const c = w.S.camp;
  if (spec.at === 'shore') {
    const cands = [];
    for (let z = 3; z < w.H - 3; z++) for (let x = 3; x < w.W - 3; x++) if (w.ground[w.idx(x, z)] === 0 && w.landDist[w.idx(x, z)] <= 1 && w.region[w.idx(x, z)] === 1) cands.push({ x: x + 0.5, z: z + 0.5, d: Math.hypot(x - c.x, z - c.z) });
    cands.sort((a, q) => a.d - q.d);
    for (const q of cands.slice(0, 200)) if (w.fits('dock', q.x, q.z).ok) return q;
    return null;
  }
  if (spec.at === 'path') {
    const s0 = w.pathS(c.x, c.z + 28);
    for (let ds = 0; ds < 30; ds += 1) for (const sg of [1, -1]) {
      const p = w.pathAt(s0 + ds * sg);
      for (const off of [-2.6, 2.6]) {
        const x = p.x + Math.cos(p.dir) * off, z = p.z - Math.sin(p.dir) * off;
        const f = w.fits(b, x, z, 0);
        if (f.ok) return { x, z };
      }
    }
    return null;
  }
  for (let r = 3; r < 20; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
    const x = c.x + dx + 0.5, z = c.z + dz + 0.5;
    const f = w.fits(b, x, z, 0);
    if (!f.ok) continue;
    // keep a ring clear round it so nothing walls anything in
    let clear = true;
    for (const q of f.cells) for (let ez = -1; ez <= 1; ez++) for (let ex = -1; ex <= 1; ex++) {
      const i = w.idx(q.x + ex, q.z + ez);
      if (w.solid[i] || w.pathMask[i] || w.inPlot(q.x + ex, q.z + ez)) clear = false;
    }
    if (clear) return { x, z };
  }
  return null;
}

let boatDay = 0;
export function brain(w, log) {
  const S = w.S, P = w.P, n = S.needs, hr = w.hour();
  const tent = w.things.find((o) => o.k === 'tent');
  const house = w.builds('cabin').find((o) => o.done);
  const signal = w.things.find((o) => o.k === 'signal');
  const stall = w.stallOf();
  const fire = w.builds('campfire').find((o) => o.done);
  const bench = w.builds('workbench').find((o) => o.done);
  const go = (verb, o, arg, extra) => { const r = w.act(verb, o ? o.id : null, arg, extra); if (log) log.push(`${w.day()} ${hr.toFixed(1)} ${verb} ${o ? o.k + (o.b || o.sp || '') : ''} ${arg || ''} ${r.ok ? '' : r.why}`); return r.ok; };

  // ashore on the island or the far shore: pick what is there, then back to the boat
  const reg = regionOf(w, P);
  if (reg !== 1 && w.has('boat')) {
    const late = hr >= 18.5 || n.energy < 25 || n.hunger < 30;
    if (!late && reg === 3) { const o = nearest(w, (q) => q.k === 'wild' && q.ready && ['orchid', 'raspberry', 'flower'].includes(q.sp)); if (o) return go('pick', o); }
    if (!late && reg === 2) {
      const ruin = nearest(w, (q) => q.k === 'ruin');
      if (ruin && S.rummaged !== w.day()) return go('rummage', ruin);
      const ap = nearest(w, (q) => q.k === 'tree' && q.sp === 'apple' && q.fruit && d2(q, P) < 20);
      if (ap) return go('pick', ap);
      const fl = nearest(w, (q) => q.k === 'pickup' && d2(q, P) < 14);
      if (fl) return go('gather', fl);
    }
    return go('row', w.builds('boat')[0]);
  }

  // ---- needs first ----
  if (hr >= 21.5 || hr < 5.5 || n.energy < 16) {
    if (house) return go('sleep', house);
    return go('sleep', tent);
  }
  const foods = Object.keys(S.inv).filter((k) => item(k) && item(k).food);
  if (n.hunger < 45) {
    // eat the most filling cooked thing, else cook, else snack
    const cooked = foods.filter((k) => hasTag(k, 'cooked')).sort((a, b) => item(b).food.hunger - item(a).food.hunger);
    if (cooked.length) return go('eat', null, cooked[0]);
    if (fire) for (const r of ['fishStew', 'garlicPotatoes', 'omelette', 'grilledFish', 'vegStew', 'roastMushrooms', 'salad']) if (w.needsFor(RECIPES[r].in)) return go('cook', house && w.has('kitchen') ? house : fire, r);
    if (foods.length) { foods.sort((a, b) => item(b).food.hunger - item(a).food.hunger); return go('eat', null, foods[0]); }
    const berry = nearest(w, (o) => (o.k === 'wild' && o.ready && ['blackberry', 'raspberry', 'hazel'].includes(o.sp)) || (o.k === 'tree' && o.sp === 'apple' && o.fruit));
    if (berry) return go('pick', berry);
  }
  if (n.hygiene < 30) {
    if (w.has('bathroom')) return go('shower', house);
    return go('swim', null, null, { x: P.x, z: P.z });
  }
  if (n.social < 35) {
    const h = w.hikers.filter((q) => !q.chatted && Math.hypot(q.x - P.x, q.z - P.z) < 30)[0];
    if (h) return go('chat', h);
    if (S.called !== w.day() && hr >= 8 && hr < 21) return go('call', w.has('loft') ? house : signal);
  }
  if (n.fun < 28) return go('play');
  if (n.comfort < 28) {
    const seat = (w.has('porch') && house) || w.builds('seat').find((o) => o.done) || fire;
    if (seat) return go(seat === house ? 'relax' : 'sit', seat);
  }

  // ---- errands ----
  if (S.mail.length) return go('mail', w.things.find((o) => o.k === 'mailbox'));
  if (stall && (stall.cash >= 20 || stall.notes.length >= 2) && Math.hypot(stall.x - P.x, stall.z - P.z) < 30) return go('collect', stall);
  // stock the stall when there is something worth selling and room for it
  const sellable = Object.keys(S.inv).filter((k) => (hasTag(k, 'cooked') || hasTag(k, 'crafted')) && !(item(k).food && n.hunger < 60 && S.inv[k] < 2));
  if (stall && sellable.length && Object.values(stall.stock).reduce((a, b) => a + b, 0) < 18) {
    if (Math.hypot(stall.x - P.x, stall.z - P.z) < 3) { for (const k of sellable) w.stock(k, S.inv[k]); }
    else return go('use', stall);
  }
  // hens and beds
  for (const c of w.builds('coop').filter((o) => o.done)) {
    if (c.eggs >= 2) return go('eggs', c);
    if (c.hens && c.feed < c.hens * 2 && w.have('feed')) return go('feed', c);
    if (c.hens && S.petted !== w.day()) return go('pet', c);
  }
  for (const b of w.builds('bed').filter((o) => o.done)) {
    if (b.ready) return go('harvest', b);
    if (b.crop && !b.watered) return go('water', b);
    if (!b.crop) { const c = Object.keys(CROPS).find((k) => w.have(k + 'Seed')); if (c) return go('plant', b, c); }
  }

  // ---- out on the lake, once a day when there is a boat ----
  if (w.has('boat') && hr >= 8.5 && hr < 15 && n.energy > 45 && n.hunger > 50 && n.social > 30 && boatDay !== w.day()) { boatDay = w.day(); return go('row', w.builds('boat')[0]); }

  // ---- shopping: what the next builds and the garden want ----
  const want = shoppingList(w);
  if (want.length) {
    if (w.nearLaptop()) {
      for (const [k, q] of want) { const r = w.buy(k, q); if (log) log.push(`${w.day()} ${hr.toFixed(1)} buy ${k} x${q} ${r.ok ? '' : r.why}`); }
    } else if (S.money >= SHOP_BY[want[0][0]].price * want[0][1]) return go('use', signal);
  }

  // ---- building ----
  const site = w.builds().find((o) => !o.done);
  if (site && n.energy > 25) return go('build', site);
  for (const b of PLAN) {
    if (w.started(b)) continue;
    const spec = BUILDS[b];
    if (spec.needs && !w.has(spec.needs)) break;
    const lack = w.canAfford(spec.cost);
    if (!lack.length) {
      const sp = spot(w, b);
      if (!sp) { if (log) log.push(`no spot for ${b}`); continue; }
      const r = w.place(b, sp.x, sp.z, 0);
      if (log) log.push(`${w.day()} ${hr.toFixed(1)} place ${b} ${r.ok ? '' : r.why}`);
      if (r.ok) return true;
    }
    // gather what this one is short of (money and bought things are handled above and by selling)
    for (const [k, q] of Object.entries(spec.cost)) {
      if (k === '$' || w.have(k, q)) continue;
      if (gather(w, k, go)) return true;
    }
    break;
  }

  // ---- earning ----
  // turn raw catch into food to sell, then craft, then fish
  if (fire && n.energy > 20) for (const r of ['fishStew', 'jam', 'garlicPotatoes', 'grilledFish', 'roastMushrooms', 'omelette', 'salad']) {
    if (r === 'jam' && !w.have('jar')) continue;
    if (w.needsFor(RECIPES[r].in)) return go('cook', fire, r);
  }
  if (house && w.has('kitchen') && w.needsFor(RECIPES.crumble.in)) return go('cook', house, 'crumble');
  // out on the lake once there is a boat; otherwise fish whenever the catch runs low
  // salvage made good
  if (bench && w.have('scrap', 2)) return go('craft', bench, 'nails');
  if (bench && w.have('bottle', 4)) return go('craft', bench, 'glass');
  // swim out for litter close in by the bank
  const wet = S.litter.filter((l) => l.state === 'water' && w.sdAt(l.x, l.z) <= 4 && d2(l, P) < 24 && regionOf(w, w.P) === 1).sort((a2, b2) => d2(a2, P) - d2(b2, P))[0];
  if (wet && n.energy > 30 && n.hygiene < 90) { const r = w.act('wade', wet.id); if (r.ok) return true; }
  const catchN = Object.keys(S.inv).filter((k) => hasTag(k, 'fish')).reduce((a, k) => a + S.inv[k], 0);
  if (catchN < 2 && hr < 20 && n.energy > 25) {
    const dk = w.builds('dock').find((o) => o.done);
    if (dk) return go('fishDock', dk);
    return go('fish', null, null, { x: S.camp.x + 4, z: S.camp.z - 8 });
  }
  if (w.needsFor(CRAFTS.bouquet.in)) return go('craft', null, 'bouquet');
  if (bench) for (const r of ['basket', 'chime', 'birdhouse', 'spoon']) {
    const reserve = r === 'spoon' || r === 'chime' || r === 'birdhouse' ? 30 : 0;     // keep wood for building
    if ((S.inv.wood || 0) < reserve && r !== 'basket') continue;
    if (w.needsFor(CRAFTS[r].in)) return go('craft', bench, r);
  }
  // pick what is ripe near by, for cooking and bouquets
  const ripe = nearest(w, (o) => o.k === 'wild' && o.ready && !['lily', 'orchid'].includes(o.sp) && d2(o, P) < 14);
  if (ripe && Math.random() < 2) return go('pick', ripe);
  const pick = nearest(w, (o) => o.k === 'pickup' && d2(o, P) < 12);
  if (pick) return go('gather', pick);
  if ((S.inv.wood || 0) < 40 && S.tools.axe) { const t = nearest(w, (o) => o.k === 'tree' && !o.stump && o.sp !== 'apple' && d2(o, S.camp) < 30); if (t) return go('chop', t); }
  const dock = w.builds('dock').find((o) => o.done);
  if (dock && Math.random() < 1) return go('fishDock', dock);
  return go('fish', null, null, { x: S.camp.x + 4, z: S.camp.z - 8 });
}

function shoppingList(w) {
  const S = w.S, out = [];
  const pending = (k) => S.orders.concat(S.mail).some((o) => o.k === k);
  let budget = S.money;
  const add = (k, q = 1) => { const c = SHOP_BY[k].price * q; if (budget >= c && !pending(k)) { out.push([k, q]); budget -= c; } };
  if (!S.tools.axe && budget >= 26) add('axe');
  // what the next unstarted build wants from the shop
  for (const b of PLAN) {
    if (w.started(b)) continue;
    const spec = BUILDS[b];
    if (spec.needs && !w.has(spec.needs)) break;
    for (const k of ['nails', 'glass', 'tarp', 'rope']) {
      const need = (spec.cost[k] || 0) - (S.inv[k] || 0);
      if (need > 0) add(k, k === 'nails' ? Math.ceil(need / 10) : k === 'rope' ? Math.ceil(need / 2) : need);
    }
    break;
  }
  const beds = w.builds('bed').filter((o) => o.done && !o.crop).length;
  const seeds = Object.keys(S.inv).filter((k) => k.endsWith('Seed')).reduce((a, k) => a + S.inv[k], 0);
  if (beds > seeds) add(['potatoSeed', 'carrotSeed', 'tomatoSeed', 'lettuceSeed', 'strawberrySeed'][S.stats.planted % 5]);
  if (!S.tools.pick && budget >= 70) add('pick');
  if (w.has('coop') && w.hens() < 2 && !pending('hen')) add('hen');
  if (w.hens() && (S.inv.feed || 0) < 4 && !pending('feed')) add('feed');
  if (!w.have('jar') && budget > 40 && w.has('workbench')) add('jar');
  if (!S.tools.goodRod && budget >= 120 && w.has('boat')) add('goodRod');
  if (w.has('kitchen') && !w.have('flour') && budget > 30) add('flour');
  return out;
}

function gather(w, k, go) {
  const P = w.P, S = w.S;
  const pickup = (sp) => nearest(w, (o) => o.k === 'pickup' && o.sp === sp);
  if (k === 'stick') { const o = pickup('stick'); if (o) return go('gather', o); }
  if (k === 'stone') {
    const o = pickup('pebble');
    const rock = S.tools.pick && nearest(w, (q) => q.k === 'rock');
    if (rock && (!o || d2(rock, P) < d2(o, P) + 6)) return go('mine', rock);
    if (o) return go('gather', o);
  }
  if (k === 'wood') {
    const o = pickup('drift');
    const t = S.tools.axe && nearest(w, (q) => q.k === 'tree' && !q.stump && q.sp !== 'apple');
    if (t && (!o || d2(t, P) < d2(o, P) + 8)) return go('chop', t);
    if (o) return go('gather', o);
  }
  return false;
}

// ---------- the captain: rowing the boat through row() ----------
// Picks a job on the water, routes to it over the water, and steers with the sim's pilot.
function waterBy(w, p, minSd = 1.2, maxSd = 2.6) {
  let best = null, bd = Infinity;
  for (let dz = -14; dz <= 14; dz++) for (let dx = -14; dx <= 14; dx++) {
    const x = Math.floor(p.x) + dx + 0.5, z = Math.floor(p.z) + dz + 0.5;
    if (!w.inside(Math.floor(x), Math.floor(z))) continue;
    const sd = w.sdAt(x, z);
    if (sd < minSd || sd > maxSd || w.ground[w.idx(Math.floor(x), Math.floor(z))] !== 1) continue;
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < bd) { bd = d; best = { x, z }; }
  }
  return best;
}
function chooseJob(w, cap) {
  const S = w.S, P = w.P, n = S.needs, hr = w.hour();
  const dk = w.builds('dock').find((o) => o.done);
  const dockEnd = dk ? (() => { const e = dk.deck[dk.deck.length - 1]; return { x: e.x + 0.5 + dk.dir[0] * 1.6, z: e.z + 0.5 + dk.dir[1] * 1.6 }; })() : waterBy(w, S.camp);
  const home = { k: 'land', ...waterBy(w, dk ? { x: dk.land.x, z: dk.land.z } : S.camp), vmax: 9 };
  const near = (arr) => arr.slice().sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0];
  if (hr >= 18.5 || hr < 6 || n.energy < 22 || n.hunger < 28 || cap.time > 120) return home;
  const aboard = S.friends.find((f) => f.state === 'aboard');
  if (aboard) { const h = S.homes[aboard.kind]; return { k: 'go', x: h.ax, z: h.az, vmax: 9, r: 2 }; }
  if (S.chain.length) { const y = S.young.find((q) => q.id === S.chain[0]); const m = S.nests[y.kind === 'duckling' ? 'duck' : 'swan']; return { k: 'go', x: m.x, z: m.z, vmax: 3.3, r: 3 }; }
  if (w.holdWeight() >= HOLD_CAP - 1) return { k: 'go', ...dockEnd, vmax: 9, r: 2.5, then: 'unload' };
  // litter close by is always worth the detour
  const lit = S.litter.filter((q) => q.state === 'water' && w.sdAt(q.x, q.z) > 1.1);
  const close = near(lit.filter((q) => Math.hypot(q.x - P.x, q.z - P.z) < 9));
  if (close) return { k: 'go', id: close.id, x: close.x, z: close.z, vmax: 9, r: 0.7 };
  // otherwise each outing has a purpose: somewhere new first, then a different kindness each day
  const theme = cap.theme || (cap.theme = !S.stats.island ? 'island' : !S.found.includes('far') ? 'far' : ['young', 'friend', 'bird', 'litter'][w.day() % 4]);
  if (theme === 'island' && !S.stats.island && !cap.gaveUp) return { k: 'land', ...waterBy(w, S.island), vmax: 9 };
  if (theme === 'far' && !S.found.includes('far') && !cap.gaveUp) return { k: 'land', ...waterBy(w, S.spots.boathouse || S.spots.orchard), vmax: 9 };
  const bird = near(S.tangled.filter((t) => t.state === 'tangled'));
  const y = near(S.young.filter((q) => q.state === 'lost'));
  const f = near(S.friends.filter((q) => q.state === 'adrift'));
  const order = { young: ['young', 'friend', 'bird'], friend: ['friend', 'bird', 'young'], bird: ['bird', 'friend', 'young'], litter: [] }[theme] || ['friend', 'bird', 'young'];
  for (const k of order) {
    if (k === 'bird' && bird) return { k: 'help', id: bird.id, x: bird.x, z: bird.z, vmax: 9, r: 2.6 };
    if (k === 'young' && y) return { k: 'wait', id: y.id, x: y.x, z: y.z, vmax: 9, r: 2.2 };
    if (k === 'friend' && f) return { k: 'go', id: f.id, x: f.rx, z: f.rz, vmax: 9, r: 1.8, slow: true };
  }
  const l = near(lit);
  if (l && cap.time < 90) return { k: 'go', id: l.id, x: l.x, z: l.z, vmax: 9, r: 0.7 };
  return home;
}
function captain(w, cap, dt) {
  const S = w.S, P = w.P;
  cap.time += dt; cap.t -= dt; cap.jobT += dt;
  if (!cap.job || cap.t <= 0 || cap.jobT > 70) {
    const j = chooseJob(w, cap);
    if (!cap.job || j.k !== cap.job.k || j.id !== cap.job.id || Math.hypot(j.x - cap.job.x, j.z - cap.job.z) > 3) { cap.job = j; cap.route = null; cap.jobT = 0; cap.stuckT = 0; }
    else Object.assign(cap.job, { x: j.x, z: j.z });
    cap.t = 1.5;
    if (cap.trace) cap.trace.push(`${cap.time.toFixed(0)}s ${cap.job.k}${cap.job.then || ''} ->${cap.job.x.toFixed(0)},${cap.job.z.toFixed(0)} at ${P.x.toFixed(1)},${P.z.toFixed(1)} v${w.boatSpeed().toFixed(1)} a${P.b.a.toFixed(2)}`);
  }
  const j = cap.job;
  if (!j || j.x == null) { w.row({}); return; }
  const d = Math.hypot(j.x - P.x, j.z - P.z);
  w.help(false);
  if (j.k === 'help' && d < 3.5) {
    // stop beside the bird and hold the line steady
    if (w.boatSpeed() > 1.5) w.row({ back: true }); else w.row({});
    w.help(true);
    return;
  }
  if (j.k === 'wait' && d < 3.4) {
    // drift to a stop beside the little ones and let them come to trust her
    const fwd = P.b.vx * Math.cos(P.b.a) + P.b.vz * Math.sin(P.b.a);
    w.row(fwd > 1.2 ? { back: true } : {});
    return;
  }
  if (j.k === 'land' && d < 4.5) {
    const r = w.ashore();
    if (r.ok) { cap.job = null; return; }
    w.row(w.pilot(j.x, j.z, 1.6));
    cap.stuckT += dt;
    if (cap.stuckT > 15) { cap.job = null; cap.stuckT = 0; cap.gaveUp = true; }
    return;
  }
  if (j.then === 'unload' && d < j.r + 1) { w.unloadHold(); cap.job = null; return; }
  // follow the route over the water, a few cells ahead
  if (!cap.route || cap.routeT <= 0) { cap.route = w.boatRoute(j.x, j.z) || [{ x: j.x, z: j.z }]; cap.routeT = 2; }
  cap.routeT -= dt;
  let aim = { x: j.x, z: j.z };
  if (d > 4) for (const p of cap.route) if (Math.hypot(p.x - P.x, p.z - P.z) > 3.2) { aim = p; break; }
  const vmax = j.slow && d < 10 ? 2.4 : (j.k === 'wait' && d < 9) ? 2.0 : j.vmax;
  w.row(w.pilot(aim.x, aim.z, vmax));
  // nudged against a bank for a long while: give that job up
  if (w.boatSpeed() < 0.3) cap.stuckT += dt; else cap.stuckT = 0;
  if (cap.stuckT > 12) { cap.job = null; cap.stuckT = 0; cap.route = null; }
}

// live `days` days on a seed; returns the world and what happened
export function live(seed, days, dice = seed, log = null) {
  const w = createReedwater({});
  boatDay = 0;
  w.seedDice(dice);
  w.newGame(seed);
  const stats = { low: 0, samples: 0, passOuts: 0, stuck: 0, moodSum: 0, cabinDay: 0, frameDay: 0, boatDay: 0, roomsDay: 0, idle: 0, outings: 0, rowSecs: 0 };
  const end = 24 * days + 8;
  let lastPos = '', still = 0, guard = 0, cap = null;
  while (w.S.t < end && guard++ < 6e6) {
    if (w.P.cur && w.P.cur.bite) w.reel();
    // stop fishing once there is a decent catch, so the day moves on
    if (w.P.cur && (w.P.cur.verb === 'fish' || w.P.cur.verb === 'fishDock') && w.P.cur.phase === 'do') {
      const fish = Object.keys(w.S.inv).filter((k) => hasTag(k, 'fish')).reduce((a, k) => a + w.S.inv[k], 0);
      if (fish >= 4 || w.S.needs.hunger < 40 || w.S.needs.energy < 18 || w.hour() >= 21.5 || w.S.needs.social < 25 || w.S.needs.hygiene < 25) w.cancel();
    }
    let dt = 0.25;
    if (w.P.inBoat) {
      if (!cap) { cap = { time: 0, t: 0, jobT: 0, stuckT: 0, route: null, routeT: 0, trace: log ? [] : null }; stats.outings++; if (log) log.push('OUTING'); }
      if (cap.trace && cap.trace.length) log.push(...cap.trace.splice(0));
      dt = 0.05;
      captain(w, cap, dt);
      stats.rowSecs += dt;
    } else {
      if (cap) { cap = null; w.row({}); w.help(false); }
      if (!w.P.cur && !w.P.queue.length) { if (!brain(w, log)) stats.idle++; }
    }
    const wasSleeping = w.S.sleeping;
    w.step(dt);
    if (w.P.cur && w.P.cur.passOut && !wasSleeping) stats.passOuts++;
    stats.samples++;
    const m = w.mood();
    stats.moodSum += m;
    if (m < 30) stats.low++;
    const pos = w.P.x.toFixed(2) + ',' + w.P.z.toFixed(2) + (w.P.cur ? w.P.cur.verb : '');
    if (pos === lastPos && w.P.cur && w.P.cur.phase === 'walk') { if (++still > 200) { stats.stuck++; w.cancel(); still = 0; } } else still = 0;
    lastPos = pos;
    if (!stats.frameDay && w.has('frame')) stats.frameDay = w.day();
    if (!stats.cabinDay && w.has('cabin')) stats.cabinDay = w.day();
    if (!stats.boatDay && w.S.stats.island) stats.boatDay = w.day();
    if (!stats.roomsDay && ['porch', 'kitchen', 'bathroom', 'bedroom', 'loft'].every((k) => w.has(k))) stats.roomsDay = w.day();
  }
  stats.mood = Math.round(stats.moodSum / stats.samples);
  stats.lowPct = Math.round(stats.low / stats.samples * 100);
  return { w, stats };
}

export default function () {
  const problems = [], lines = [];
  for (const seed of [4242, 7, 1234]) {
    const log = [];
    const { w, stats } = live(seed, 21, seed, log);
    const S = w.S, st = S.stats;
    const built = w.builds().filter((o) => o.done).map((o) => o.b);
    lines.push(`seed ${seed}: frame d${stats.frameDay}, cabin d${stats.cabinDay}, island d${stats.boatDay}, all rooms d${stats.roomsDay || '-'}; ` +
      `sold ${st.sold} for $${st.earned}, $${S.money} left; ${st.fish} fish, ${st.cooked} cooked, ${st.crafted} crafted, ${st.salvaged} salvaged, ${st.chats} chats; ` +
      `${stats.outings} outings (${Math.round(stats.rowSecs / 60)} min rowing): ${st.tidied} litter, ${st.young} young home, ${st.friends} ferried, ${st.freed} freed, found ${S.found.join('+') || '-'}; ` +
      `mood avg ${stats.mood}, ${stats.lowPct}% struggling, ${stats.passOuts} pass-outs, ${stats.stuck} stuck; goals ${S.goals.length}`);
    if (!w.has('cabin')) problems.push(`seed ${seed}: no cabin after 3 weeks (built: ${built.join(',')}; last: ${log.slice(-6).join(' / ')})`);
    else if (stats.cabinDay > 14) problems.push(`seed ${seed}: the cabin took until day ${stats.cabinDay}`);
    if (!st.island) problems.push(`seed ${seed}: never reached the island`);
    if (!S.found.includes('far')) problems.push(`seed ${seed}: never landed on the far shore`);
    if (st.tidied < 20) problems.push(`seed ${seed}: only ${st.tidied} bits of litter tidied`);
    if (st.young < 2) problems.push(`seed ${seed}: only ${st.young} young led home`);
    if (st.friends < 1) problems.push(`seed ${seed}: nobody ferried home`);
    if (st.freed < 1) problems.push(`seed ${seed}: no bird freed`);
    if (st.earned < 250) problems.push(`seed ${seed}: the stall earned only $${st.earned}`);
    if (stats.mood < 45) problems.push(`seed ${seed}: average mood ${stats.mood}`);
    if (stats.lowPct > 12) problems.push(`seed ${seed}: struggling ${stats.lowPct}% of the time`);
    if (stats.stuck > 3) problems.push(`seed ${seed}: stuck walking ${stats.stuck} times`);
    if (stats.passOuts > 2) problems.push(`seed ${seed}: passed out ${stats.passOuts} times`);
  }
  return { pass: !problems.length, detail: (problems.length ? problems.join(' | ') + ' -- ' : '') + lines.join(' || ') };
}
