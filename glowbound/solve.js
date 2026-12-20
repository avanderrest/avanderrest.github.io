/* Glowbound: the solver, and a player that follows its plan. Node only; the page never
   loads this. The bot test uses it to prove every cave can be finished, and finished with
   three stars, through the real physics.

   solve(i) searches the cave as a list of moves between things that change the blob: a
   drip, a hurt (spikes, cold, lava), a valve, a squeeze, a shove of a boulder, the glow.
   Between those the blob can float anywhere it fits, so a state is (where, how big, which
   drips taken, which doors open, where the boulders lie), and from each state a flood fill
   over a half-cell grid finds every place in reach and every next move. Rules the flood keeps:

   - a node is only passable if the blob fits there with a little room to spare
   - a drip is taken by passing near it, so a node near an untaken drip ends the flood there
     (you cannot float past it); so does a node near anything that hurts, and the glow
   - in a current, a blob smaller than CURRENT_MIN can only go the way the water goes
   - a squeeze and a shove are tried by actually running the sim from the node, so where
     they leave the blob (and the boulder) is the real answer

   play(i, plan) then drives a real sim along the plan, steering like a player would, and
   reports where it went wrong if it did. */
import { createWax, LEVELS, T, radius, fits, nearestCell, flowAt, gateCells, hurtAt, CURRENT_MIN, REACH, STEP, MAX_SIZE, ROCK_R, DROP_CLEAR } from './sim.js';

const G = T / 2;
const SPARE = 0.5;        // px of room a planned node keeps from every wall
const HURT_GAP = 8;       // px a planned path keeps from anything that hurts
const DRIP_GAP = 4;       // px past pickup range that already counts as taking a drip
const DIRS4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

const rockKey = (rocks) => rocks.map((r) => Math.round(r.x / 8) + ',' + Math.round(r.y / 8)).join(';');
// wax left behind (by a slit or a hazard), and whether you have drifted clear of it yet
const dropKey = (drops) => drops.map((d) => Math.round(d.x / 72) + ',' + Math.round(d.y / 72) + 'x' + d.amt + (d.armed ? '+' : '-')).sort().join(';');
const copyDrops = (drops) => drops.map((d) => ({ x: d.x, y: d.y, amt: d.amt, armed: d.armed }));
// lean the blob into whatever hurts, down the hurt field
function leanIn(map, b) {
  const e = 2;
  const gx = hurtAt(map, b.x + e, b.y) - hurtAt(map, b.x - e, b.y), gy = hurtAt(map, b.x, b.y + e) - hurtAt(map, b.x, b.y - e);
  const m = Math.hypot(gx, gy) || 1;
  return [-gx / m, -gy / m];
}
const HURT_DRIFT = 40;    // frames to let the knock-back play out after a hurt

export function solve(index, { limit = 4000, graph = false, levels = LEVELS } = {}) {
  const sim = createWax({ levels });
  sim.load(index);
  const map = sim.S.map;
  const NW = Math.floor(map.W / G), NH = Math.floor(map.H / G);
  const pos = (n) => ({ x: (n % NW) * G, y: Math.floor(n / NW) * G });
  const nodeAt = (x, y) => Math.round(y / G) * NW + Math.round(x / G);
  const fitCache = new Map();

  // where a squeeze or a shove from node n in direction d leaves things, by running the sim
  const runCache = new Map();
  function run(kind, n, d, s) {
    const k = [kind, n, d, s.size, s.open, s.collected, rockKey(s.rocks), dropKey(s.drops)].join('|');
    if (runCache.has(k)) return runCache.get(k);
    const p = pos(n);
    sim.load(index);
    sim.place({ x: p.x, y: p.y, size: s.size, collected: s.collected, open: s.open, rocks: s.rocks, drops: s.drops });
    const S = sim.S;
    const wax = (list) => list.reduce((t, d) => t + d.amt, 0);
    const nDrops = s.drops.length, wax0 = wax(s.drops);
    let res = null;
    if (kind === 'hurt') {
      for (let i = 0; i < 180 && !S.hurts; i++) {
        const [ix, iy] = leanIn(map, S.blob); sim.setInput(ix, iy); sim.step(STEP);
        if (S.collected.length !== s.collected.length || wax(S.drops) < wax0) break;
      }
      if (S.hurts === 1) {
        for (let i = 0; i < HURT_DRIFT; i++) { sim.setInput(0, 0); sim.step(STEP); }
        if (S.hurts === 1 && S.collected.length === s.collected.length && wax(S.drops) === wax0 + 1) res = { x: S.blob.x, y: S.blob.y, size: S.size, rocks: S.rocks };
      }
    } else if (kind === 'squeeze') {
      let began = false;
      for (let i = 0; i < 120; i++) {
        sim.setInput(d[0], d[1]); sim.step(STEP);
        if (S.phase !== 'play' || S.collected.length !== s.collected.length || S.hurts) break;
        if (S.squeeze) began = true;
        else if (began) { res = { x: S.blob.x, y: S.blob.y, size: S.size, rocks: S.rocks }; break; }
      }
    } else {
      // push for up to 3 s while the boulder keeps moving, then let it settle
      const r0 = S.rocks.map((q) => ({ x: q.x, y: q.y }));
      for (let i = 0; i < 180; i++) {
        sim.setInput(d[0], d[1]); sim.step(STEP);
        if (S.phase !== 'play' || S.collected.length !== s.collected.length || S.hurts) return (runCache.set(k, null), null);
      }
      for (let i = 0; i < 240; i++) {
        sim.setInput(-d[0] * 0.3, -d[1] * 0.3); sim.step(STEP);
        if (S.phase !== 'play' || S.collected.length !== s.collected.length || S.hurts) return (runCache.set(k, null), null);
      }
      const moved = S.rocks.some((q, i) => Math.hypot(q.x - r0[i].x, q.y - r0[i].y) > T);
      const still = S.rocks.every((q) => Math.hypot(q.vx, q.vy) < 15);
      if (moved && still) res = { x: S.blob.x, y: S.blob.y, size: S.size, rocks: S.rocks.map((q) => ({ x: q.x, y: q.y })) };
    }
    if (res) {
      // snap to the nearest node the blob fits at
      const ok = (m) => passable(m, res.size, s.open.slice().sort().join(''), res.rocks);
      let best = null;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const m = nodeAt(res.x + dx * G, res.y + dy * G), q = pos(m);
        if (!ok(m)) continue;
        const dd = Math.hypot(q.x - res.x, q.y - res.y);
        if (!best || dd < best.dd) best = { m, dd };
      }
      res = best ? { node: best.m, size: res.size, rocks: res.rocks.map((q) => ({ x: q.x, y: q.y })), drops: copyDrops(S.drops) } : null;
    }
    runCache.set(k, res);
    return res;
  }
  // growing where you stand can leave you inside rock or a slit: the sim pushes you out to
  // the nearest place you fit, so do the same
  function settle(n, size, open, rocks) {
    const openStr = open.slice().sort().join('');
    if (passable(n, size, openStr, rocks)) return n;
    const p = pos(n);
    let best = null;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const m = nodeAt(p.x + dx * G, p.y + dy * G);
      if (!passable(m, size, openStr, rocks)) continue;
      const dd = dx * dx + dy * dy;
      if (!best || dd < best.dd) best = { m, dd };
    }
    return best ? best.m : null;
  }
  function passable(n, size, openStr, rocks) {
    const k = n + '|' + size + '|' + openStr + '|' + rockKey(rocks);
    let v = fitCache.get(k);
    if (v == null) { const p = pos(n); v = fits(map, p.x, p.y, radius(size), size, openStr, SPARE, rocks); fitCache.set(k, v); }
    return v;
  }

  const start = { node: nodeAt(map.start.x, map.start.y), size: map.startSize, collected: [], open: [], drops: [], rocks: map.rocks.map((r) => ({ x: r.x, y: r.y })), prev: null, act: null, path: null };
  // the boulders settle before the blob is free: let them
  {
    sim.load(index);
    for (let i = 0; i < 240; i++) sim.step(STEP);
    start.rocks = sim.S.rocks.map((q) => ({ x: q.x, y: q.y }));
  }
  const key = (s) => [s.node, s.size, s.collected.slice().sort().join('.'), s.open.slice().sort().join(''), rockKey(s.rocks), dropKey(s.drops)].join('|');
  const seen = new Set([key(start)]);
  // for dead-end checks: every state's successors, and which states can finish
  const edges = new Map(), finishes = new Set(), info = new Map([[key(start), start]]), areas = new Map();
  const queue = [start];
  const wins = [];
  let states = 0;

  while (queue.length && states < limit) {
    const s = queue.shift();
    const sk = graph ? key(s) : null;
    if (graph) edges.set(sk, []);
    states++;
    const r = radius(s.size), openStr = s.open.slice().sort().join('');
    const near = (n) => {
      const p = pos(n);
      const ev = [];
      for (const d of map.drips) if (s.size < MAX_SIZE && !s.collected.includes(d.id) && Math.hypot(p.x - d.x, p.y - d.y) < r + REACH + DRIP_GAP) ev.push({ type: 'drip', id: d.id, x: d.x, y: d.y, amt: d.amt });
      if (hurtAt(map, p.x, p.y) < r + HURT_GAP) ev.push({ type: 'hurt', x: p.x, y: p.y });
      if (s.size < MAX_SIZE) s.drops.forEach((d, i) => { if (d.armed && Math.hypot(p.x - d.x, p.y - d.y) < r + REACH + DRIP_GAP) ev.push({ type: 'take', drop: i, x: d.x, y: d.y }); });
      if (s.size >= map.need && Math.hypot(p.x - map.exit.x, p.y - map.exit.y) < r + REACH + DRIP_GAP) ev.push({ type: 'win', x: map.exit.x, y: map.exit.y });
      return ev;
    };
    const parent = new Map([[s.node, -1]]);
    const order = [s.node];
    const out = [];
    for (let qi = 0; qi < order.length; qi++) {
      const n = order[qi], p = pos(n);
      const ev = qi === 0 ? [] : near(n);
      if (ev.length) { for (const e of ev) out.push({ n, e }); continue; }
      // far enough from wax you left behind that touching it again would take it back
      s.drops.forEach((d, i) => { if (!d.armed && Math.hypot(p.x - d.x, p.y - d.y) >= r + REACH + DROP_CLEAR + 4) out.push({ n, e: { type: 'arm', drop: i, x: d.x, y: d.y } }); });
      // close enough to lean into something that hurts, on purpose, to get smaller
      if (s.size > 1 && hurtAt(map, p.x, p.y) < r + HURT_GAP + 24) out.push({ n, e: { type: 'hurt', x: p.x, y: p.y } });
      for (const v of map.valves) {
        if (s.open.includes(v.door) || s.size < v.need) continue;
        if (nearestCell(map, p.x, p.y, r + 14, (ch) => ch === v.ch)) out.push({ n, e: { type: 'valve', ch: v.ch, door: v.door, x: v.x, y: v.y } });
      }
      if (s.size >= 2) for (const d of DIRS4) {
        const slit = nearestCell(map, p.x + d[0] * G, p.y + d[1] * G, r + 2, (ch) => ch === 'S');
        if (!slit) continue;
        const sx = slit.cx * T + T / 2 - p.x, sy = slit.cy * T + T / 2 - p.y;
        if (sx * d[0] + sy * d[1] <= 0) continue;
        const gate = gateCells(map, slit.cx, slit.cy).reduce((a, c) => (c[0] + c[1] * 1000 < a[0] + a[1] * 1000 ? c : a));
        out.push({ n, e: { type: 'squeeze', dir: d, x: gate[0] * T, y: gate[1] * T } });
      }
      if (s.size >= map.rockNeed) s.rocks.forEach((q, ri) => {
        const dx = q.x - p.x, dy = q.y - p.y, dd = Math.hypot(dx, dy);
        if (dd > r + ROCK_R + G * 1.5) return;
        // shove it sideways, the way it lies from here
        if (Math.abs(dx) > Math.abs(dy)) out.push({ n, e: { type: 'shove', dir: [Math.sign(dx), 0], rock: ri, x: q.x, y: q.y } });
        else out.push({ n, e: { type: 'shove', dir: [0, Math.sign(dy)], rock: ri, x: q.x, y: q.y } });
      });
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const px = (n % NW) + dx, py = Math.floor(n / NW) + dy;
        if (px < 1 || py < 1 || px >= NW || py >= NH) continue;
        const m = py * NW + px;
        if (parent.has(m) || !passable(m, s.size, openStr, s.rocks)) continue;
        if (dx && dy && (!passable(n + dx, s.size, openStr, s.rocks) || !passable(n + dy * NW, s.size, openStr, s.rocks))) continue;
        if (s.size < CURRENT_MIN) {
          const q = pos(m), f = flowAt(map, q.x, q.y);
          if (f && dx * f.d[0] + dy * f.d[1] <= 0) continue;
        }
        parent.set(m, n);
        order.push(m);
      }
    }
    const pathTo = (n) => { const p = []; for (let k = n; k !== -1; k = parent.get(k)) p.push(pos(k)); return p.reverse(); };
    // two states in the same open water, alike in everything else, have the same future:
    // keep the first and send the other to it
    let lowest = order[0];
    for (const m of order) if (m < lowest) lowest = m;
    const ck = [lowest, s.size, s.collected.slice().sort().join('.'), openStr, rockKey(s.rocks), dropKey(s.drops)].join('|');
    if (areas.has(ck) && areas.get(ck) !== sk) {
      if (graph) edges.get(sk).push(areas.get(ck));
      continue;
    }
    areas.set(ck, sk ?? key(s));

    // one way to do each thing: the nearest place it can be done from (breadth-first, so the
    // first found is the nearest); squeezes and shoves get a few tries, as they can fail
    const did = new Set(), tries = new Map();
    for (const { n, e } of out) {
      const ek = e.type === 'hurt' ? 'hurt' : e.type + '|' + (e.id ?? '') + '|' + (e.door ?? '') + '|' + (e.dir ? e.dir.join(',') : '') + '|' + (e.rock ?? '') + '|' + (e.drop ?? '') + '|' + (e.type === 'squeeze' ? e.x + ',' + e.y : '');
      if (did.has(ek)) continue;
      const retry = e.type === 'squeeze' || e.type === 'shove' || e.type === 'hurt';
      if (retry) { const c = (tries.get(ek) || 0) + 1; tries.set(ek, c); if (c > 10) continue; }
      else did.add(ek);
      let next;
      if (e.type === 'win') { if (graph) finishes.add(sk); wins.push({ ...s, prev: s, act: e, path: pathTo(n), final: s.size }); continue; }
      if (e.type === 'drip') {
        if (s.size >= MAX_SIZE) continue;
        const at = settle(n, Math.min(MAX_SIZE, s.size + e.amt), s.open, s.rocks);
        if (at == null) continue;
        next = { node: at, size: Math.min(MAX_SIZE, s.size + e.amt), collected: [...s.collected, e.id], open: s.open, rocks: s.rocks, drops: s.drops };
      } else if (e.type === 'take') {
        const d = s.drops[e.drop];
        const at = settle(n, Math.min(MAX_SIZE, s.size + d.amt), s.open, s.rocks);
        if (at == null) continue;
        next = { node: at, size: Math.min(MAX_SIZE, s.size + d.amt), collected: s.collected, open: s.open, rocks: s.rocks, drops: s.drops.filter((q, i) => i !== e.drop) };
      } else if (e.type === 'arm') {
        next = { node: n, size: s.size, collected: s.collected, open: s.open, rocks: s.rocks, drops: s.drops.map((q, i) => (i === e.drop ? { ...q, armed: true } : q)) };
      } else if (e.type === 'valve') {
        next = { node: n, size: s.size, collected: s.collected, open: [...s.open, e.door], rocks: s.rocks, drops: s.drops };
      } else {
        if (e.type === 'hurt' && s.size <= 1) continue;
        const land = run(e.type, n, e.dir, s);
        if (!land) continue;
        did.add(ek);
        next = { node: land.node, size: land.size, collected: s.collected, open: s.open, rocks: land.rocks, drops: land.drops };
      }
      const k = key(next);
      if (graph) { edges.get(sk).push(k); if (!info.has(k)) info.set(k, { ...next, act: e, from: s }); }
      if (seen.has(k)) continue;
      seen.add(k);
      queue.push({ ...next, prev: s, act: e, path: pathTo(n) });
    }
  }

  if (graph) {
    // walk back from the states that can finish: whatever is reachable but not on the way back is a dead end
    const back = new Map();
    for (const [a, list] of edges) for (const b of list) { if (!back.has(b)) back.set(b, []); back.get(b).push(a); }
    const good = new Set(finishes), todo = [...finishes];
    while (todo.length) { const k = todo.pop(); for (const a of back.get(k) || []) if (!good.has(a)) { good.add(a); todo.push(a); } }
    const dead = [];
    for (const k of edges.keys()) if (!good.has(k)) {
      const st = info.get(k), p = pos(st.node);
      dead.push({ size: st.size, cx: Math.round(p.x / T), cy: Math.round(p.y / T), drips: st.collected.slice(), open: st.open.slice(), via: st.act ? st.act.type : 'start', from: st.from ? { size: st.from.size, cx: Math.round(pos(st.from.node).x / T), cy: Math.round(pos(st.from.node).y / T) } : null });
    }
    return { complete: !queue.length, states, dead, explored: edges.size };
  }
  if (!wins.length) return { ok: false, states, best: null };
  wins.sort((a, b) => b.final - a.final || depth(a) - depth(b));
  const w = wins[0];
  const plan = [];
  for (let s = w; s && s.act; s = s.prev) plan.push({ path: s.path, act: s.act });
  plan.reverse();
  const finals = [...new Set(wins.map((x) => x.final))].sort((a, b) => a - b);
  return { ok: true, states, best: w.final, finals, plan };
}
function depth(s) { let d = 0; for (; s; s = s.prev) d++; return d; }

// Drive a real sim along a plan. Returns { ok, size, stars, time, why }.
export function play(index, plan, { log = false, levels = LEVELS } = {}) {
  const sim = createWax({ levels });
  sim.load(index);
  const S = sim.S;
  let time = 0, why = null;
  const tick = (ix, iy) => { sim.setInput(ix, iy); sim.step(STEP); time += STEP; };
  while (S.phase === 'birth') tick(0, 0);
  const steer = (tx, ty, gain = 0.05) => {
    const b = S.blob;
    let ix = (tx - b.x) * gain - b.vx * 0.09, iy = (ty - b.y) * gain - b.vy * 0.09;
    const m = Math.hypot(ix, iy);
    if (m > 1) { ix /= m; iy /= m; }
    tick(ix, iy);
  };
  const expect = { size: S.size, collected: 0 };
  expect.drops = 0;
  const off = () => S.phase === 'fizzled' || S.collected.length !== expect.collected || S.drops.length < expect.drops || (S.size !== expect.size && !S.squeeze);

  for (let a = 0; a < plan.length && !why; a++) {
    const { path, act } = plan[a];
    let i = 0, frames = 0;
    while (frames++ < 60 * 180) {
      const b = S.blob;
      while (i < path.length - 1 && Math.hypot(path[i].x - b.x, path[i].y - b.y) < 9) i++;
      const last = i === path.length - 1;
      if (last && Math.hypot(path[i].x - b.x, path[i].y - b.y) < 5) break;
      if (S.phase === 'won') break;
      steer(path[i].x, path[i].y, last ? 0.05 : 0.2);
      if (off()) {
        if (act.type === 'drip' && S.collected.includes(act.id) && S.collected.length === expect.collected + 1) break;
        if (act.type === 'hurt' && S.size === expect.size - 1) break;
        if (act.type === 'take' && S.size > expect.size && S.drops.length === expect.drops - 1) break;
        why = `step ${a} (${act.type}): drifted off the plan on the way (size ${S.size}, expected ${expect.size}; drips ${S.collected.length}/${expect.collected}) at ${Math.round(S.blob.x)},${Math.round(S.blob.y)}`;
        break;
      }
    }
    if (why) break;
    if (frames >= 60 * 180) { why = `step ${a} (${act.type}): stuck on the way at ${Math.round(S.blob.x)},${Math.round(S.blob.y)} heading for ${path[i].x},${path[i].y} (node ${i}/${path.length - 1}), v ${Math.round(S.blob.vx)},${Math.round(S.blob.vy)}, input ${S.input.x.toFixed(2)},${S.input.y.toFixed(2)}`; break; }
    let done = false;
    if (act.type === 'squeeze' || act.type === 'shove') {
      if (act.type === 'squeeze') {
        const before = S.squeezes;
        for (let g = 0; g < 200 && !(S.squeezes > before && !S.squeeze) && S.phase === 'play'; g++) tick(S.squeeze ? 0 : act.dir[0], S.squeeze ? 0 : act.dir[1]);
        done = S.squeezes > before && !S.squeeze;
      } else {
        for (let g = 0; g < 180; g++) tick(act.dir[0], act.dir[1]);
        for (let g = 0; g < 240; g++) tick(-act.dir[0] * 0.3, -act.dir[1] * 0.3);
        done = S.phase === 'play';
      }
    } else {
      for (let f = 0; f < 60 * 8 && !done; f++) {
        if (act.type === 'drip') { if (S.collected.includes(act.id)) done = true; else steer(act.x, act.y); }
        else if (act.type === 'hurt') {
          if (S.size < expect.size) done = true;
          else { const [ix, iy] = leanIn(S.map, S.blob); tick(ix, iy); }
        }
        else if (act.type === 'take') {
          if (S.drops.length < expect.drops) done = true;
          else steer(act.x, act.y);
        }
        else if (act.type === 'arm') done = true;
        else if (act.type === 'valve') { if (S.open.includes(act.door)) done = true; else steer(act.x, act.y, 0.3); }
        else if (act.type === 'win') { if (S.phase === 'won') done = true; else steer(act.x, act.y); }
      }
    }
    if (!done) { why = `step ${a} (${act.type}) did not happen at ${Math.round(S.blob.x)},${Math.round(S.blob.y)} size ${S.size}`; break; }
    if (act.type === 'hurt') for (let f = 0; f < HURT_DRIFT; f++) tick(0, 0);
    expect.size = S.size; expect.collected = S.collected.length; expect.drops = S.drops.length;
    if (log) console.log(a, act.type, 'size', S.size, 't', time.toFixed(1), Math.round(S.blob.x), Math.round(S.blob.y));
  }
  if (!why && S.phase !== 'won') why = `the plan ran out without reaching the glow (phase ${S.phase})`;
  return { ok: !why, size: S.size, stars: S.stars, time, why };
}
