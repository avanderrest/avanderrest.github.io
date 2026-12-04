/* Lantern Deep: a sensible adventurer. Plays the hero when the player is the Dungeon Master
   (and is the bot in test/lantern-deep/bot.node.js, which balanced the game against it).
   It only ever picks an id from choices(), the same list the buttons are made from: it
   explores the nearest unexplored room first, drinks a potion when it is hurt, talks or
   sneaks when its class is good at that, searches a chest before opening it, rests at a camp
   when it is worn down, buys potions from the pedlar, and takes the stair once the floor is
   mostly explored. A creature the Dungeon Master has named is somebody, not something: it
   would rather talk to them, or slip past, than fight. No page access; it reads the sim and
   nothing else. */

import { ITEMS, MONSTERS } from './content.js';

// The next step towards the nearest room not yet visited, or towards the stair once the
// floor is mostly done (or there is nowhere new left).
function nextStep(g) {
  const S = g.S, rm = g.room(), rooms = S.map.rooms;
  // breadth-first over visited rooms to the nearest unvisited one (or the stair)
  const prev = new Map([[S.at, null]]), q = [S.at];
  let target = null;
  for (let i = 0; i < q.length && target == null; i++) {
    const r = rooms[q[i]];
    for (const d of 'nesw') {
      const to = r.exits[d]; if (to == null || prev.has(to)) continue;
      prev.set(to, q[i]);
      if (!rooms[to].visited) { target = to; break; }
      q.push(to);
    }
  }
  const explored = rooms.filter((r) => r.visited).length / rooms.length;
  if (target == null || (explored > 0.75 && rm.stairs)) {
    const stair = rooms.find((r) => r.stairs || r.throne);
    if (rm.stairs) return 'descend';
    target = stair.id;
    // walk known rooms to it; the stair room is always reachable through visited ones by now
    const p2 = new Map([[S.at, null]]), q2 = [S.at];
    for (let i = 0; i < q2.length; i++) for (const d of 'nesw') { const to = rooms[q2[i]].exits[d]; if (to != null && !p2.has(to)) { p2.set(to, q2[i]); q2.push(to); } }
    let step = target; while (p2.get(step) !== S.at && p2.get(step) != null) step = p2.get(step);
    return 'go:' + 'nesw'.split('').find((d) => rm.exits[d] === step);
  }
  let step = target; while (prev.get(step) !== S.at) step = prev.get(step);
  return 'go:' + 'nesw'.split('').find((d) => rm.exits[d] === step);
}

// somebody, not something: the Dungeon Master gave it a name
const somebody = (f) => !!(f && f.name);

// One adventurer for one delve: it remembers which pedlars it has already traded with.
// choose(g, cs) returns a choice id, or null when there is nothing for the hero to decide
// (the delve is over).
export function createPlayer() {
  const traded = new Set();
  function choose(g, cs) {
    const S = g.S, H = S.hero, live = cs.filter((c) => !c.disabled), ids = new Set(live.map((c) => c.id));
    const pick1 = (...xs) => xs.find((x) => ids.has(x));
    // the first choice of any of these verbs, in the order given
    const byVerb = (...verbs) => { for (const v of verbs) { const c = live.find((x) => x.verb === v); if (c) return c.id; } return null; };
    const hurt = H ? H.hp / H.maxHp : 1;
    const heals = H ? H.bag.filter((b) => ITEMS[b.id].use === 'heal').map((b) => 'use:' + b.id) : [];
    if (S.mode === 'create') return [...ids][0];
    if (S.mode === 'dead' || S.mode === 'won' || S.mode === 'furnish' || S.mode === 'prologue') return null;
    const boost = cs.find((c) => c.verb === 'boost'); if (boost) return boost.id;
    if (S.mode === 'shop') {
      const n = H.bag.filter((b) => ITEMS[b.id].use === 'heal').reduce((a, b) => a + b.n, 0);
      return (n < 4 && pick1('buy:potion-greater', 'buy:potion-heal')) || (H.armour < 2 && pick1('buy:shield-rune', 'buy:shield-iron')) || 'leave';
    }
    if (S.mode === 'fight') {
      const f = g.foe();
      if (hurt < 0.4) { const h = pick1(...heals, 'skill:heal', 'skill:second-wind'); if (h) return h; }
      if (hurt < 0.25 && f.hp / f.maxHp > 0.4) { const r = pick1('skill:smoke', 'flee'); if (r && (r !== 'flee' || cs.find((c) => c.id === 'flee').chance > 0.5)) return r; }
      if (f.hp > 6) { const big = pick1('skill:turn', 'skill:backstab', 'skill:magic-missile', 'skill:smite', 'skill:cleave', 'use:wand-sparks', 'use:flask-fire'); if (big) return big; }
      return pick1('skill:firebolt') || 'attack';
    }
    // exploring
    const rm = g.room(), f = rm.foes.find((x) => x.state === 'hostile');
    if (f) {
      if (hurt < 0.55) { const h = pick1(...heals); if (h) return h; }
      const by = (v) => cs.find((c) => c.id === v);
      // somebody in the way: try words first, then slipping by, before steel
      if (somebody(f)) {
        if (by('parley') && by('parley').chance >= 0.3) return 'parley';
        if (by('sneak') && by('sneak').chance >= 0.4) return 'sneak';
      }
      if (by('parley') && by('parley').chance >= 0.55) return 'parley';
      if (by('sneak') && by('sneak').chance >= 0.6 && (MONSTERS[f.kind].xp > 25 || hurt < 0.6)) return 'sneak';
      if (hurt < 0.3 && by('back')) return 'back';
      return 'fight';
    }
    if (hurt < 0.5) { const h = pick1('skill:heal', 'skill:second-wind'); if (h) return h; }
    if (hurt < 0.35) { const h = pick1(...heals); if (h) return h; }
    if (H.poison) { const a = pick1('use:antidote'); if (a) return a; }
    const trade = live.find((c) => c.verb === 'trade' && !traded.has(S.floor + ':' + S.at + ':' + c.id));
    if (trade) { traded.add(S.floor + ':' + S.at + ':' + trade.id); return trade.id; }
    // what the Dungeon Master left: a friend's gift, then everything else
    const a = byVerb('talk', 'take', 'search', 'open', 'read', 'inspect', 'pray');
    if (a) return a;
    if (byVerb('offer') && H.gold > 60) return byVerb('offer');
    if (byVerb('drink') && hurt < 0.8) return byVerb('drink');
    if (byVerb('rest') && hurt < 0.7) return byVerb('rest');
    if (ids.has('camp') && hurt < 0.45) return 'camp';
    if (ids.has('use:potion-mana') && H.pool < g.poolMax() / 2) return 'use:potion-mana';
    return nextStep(g);
  }
  return { choose };
}
