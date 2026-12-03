/* Walking on a grid: A* and a flood fill, for any game laid out in square cells.

     const P = createPather(W, H, { walkable: (c) => bool, cost: (c) => number });
     P.find(sx, sy, goals, { maxSteps, minCost })   cells from (sx, sy) to the nearest goal, or null
     P.flood(starts, extraSolid)                     Uint8Array: 1 where reachable (4 ways)

   Cells are y * W + x. `goals` is a list of cells; the path ends on whichever it reaches
   first. Diagonal steps are allowed but never cut a corner past something solid. `cost` is
   what stepping onto a cell costs (1 on grass; less on a path makes people keep to it), and
   `minCost` (the cheapest any cell can be) keeps the estimate honest so paths stay shortest.
   `extraSolid(x, y)` lets a flood pretend cells are blocked, which is how a game asks "would
   building here cut that door off?" before building it.

   Lifted from Furrow's own copy (Furrow was replaced by Hearthvale on 2026-12-03; Hearthvale keeps
   its own A* because its walls stand on cell edges, which this does not model). No page access. */

export function createPather(W, H, { walkable, cost = () => 1 }) {
  const N = W * H;
  const g = new Float32Array(N), came = new Int32Array(N), stamp = new Int32Array(N), closed = new Int32Array(N);
  let stampN = 0;
  const heap = [], heapF = [];
  function push(n, f) {
    heap.push(n); heapF.push(f);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heapF[p] <= f) break;
      heap[i] = heap[p]; heapF[i] = heapF[p]; i = p;
    }
    heap[i] = n; heapF[i] = f;
  }
  function pop() {
    const top = heap[0], ln = heap.pop(), lf = heapF.pop();
    if (heap.length) {
      let i = 0;
      const n = heap.length;
      for (;;) {
        const l = i * 2 + 1, r = l + 1;
        let m = i, mf = lf;
        if (l < n && heapF[l] < mf) { m = l; mf = heapF[l]; }
        if (r < n && heapF[r] < mf) m = r;
        if (m === i) break;
        heap[i] = heap[m]; heapF[i] = heapF[m]; i = m;
      }
      heap[i] = ln; heapF[i] = lf;
    }
    return top;
  }
  const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;

  function find(sx, sy, goals, { maxSteps = 14000, minCost = 1 } = {}) {
    if (!goals || !goals.length) return null;
    const s = Math.min(H - 1, Math.max(0, sy | 0)) * W + Math.min(W - 1, Math.max(0, sx | 0));
    const goal = new Set(goals);
    if (goal.has(s)) return [s];
    stampN++;
    heap.length = 0; heapF.length = 0;
    const gl = goals.length <= 8 ? goals : [goals[0]];
    const hf = (c) => {
      const x = c % W, y = (c / W) | 0;
      let best = Infinity;
      for (const t of gl) {
        const dx = Math.abs(x - t % W), dy = Math.abs(y - ((t / W) | 0));
        const d = Math.max(dx, dy) + 0.414 * Math.min(dx, dy);
        if (d < best) best = d;
      }
      return best * minCost;
    };
    stamp[s] = stampN; g[s] = 0; came[s] = -1;
    push(s, hf(s));
    let steps = 0;
    while (heap.length) {
      const c = pop();
      if (closed[c] === stampN) continue;
      closed[c] = stampN;
      if (goal.has(c)) {
        const out = [];
        for (let k = c; k !== -1; k = came[k]) out.push(k);
        return out.reverse();
      }
      if (++steps > maxSteps) return null;
      const x = c % W, y = (c / W) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx, ny = y + dy;
        if (!inb(nx, ny)) continue;
        const n = ny * W + nx;
        if (closed[n] === stampN || !walkable(n)) continue;
        if (dx && dy && (!walkable(y * W + nx) || !walkable(ny * W + x))) continue;
        const ng = g[c] + cost(n) * (dx && dy ? 1.414 : 1);
        if (stamp[n] === stampN && ng >= g[n]) continue;
        stamp[n] = stampN; g[n] = ng; came[n] = c;
        push(n, ng + hf(n));
      }
    }
    return null;
  }

  const seen = new Uint8Array(N), q = new Int32Array(N);
  function flood(starts, extraSolid) {
    seen.fill(0);
    let h = 0, t = 0;
    for (const s of starts) if (!seen[s]) { seen[s] = 1; q[t++] = s; }
    while (h < t) {
      const c = q[h++], x = c % W, y = (c / W) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (!inb(nx, ny)) continue;
        const n = ny * W + nx;
        if (seen[n] || !walkable(n) || (extraSolid && extraSolid(nx, ny))) continue;
        seen[n] = 1; q[t++] = n;
      }
    }
    return seen;
  }

  return { find, flood };
}
