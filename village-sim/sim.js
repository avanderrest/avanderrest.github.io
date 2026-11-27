/* Village Sim: the rules. A village of drawn rectangles and the people who walk between
   them to meet their needs; shops supplied by allotments; a parish purse
   filled from taxes; and a board of things the village wants. No page access, so the tests
   run whole seasons of it in Node.

     const w = createVillage({ rnd, on })
       rnd  the villagers' dice (w.seedDice(n) swaps in a seeded one). The map itself always
            comes from the seed given to w.newGame(seed), which is what the URL carries.
       on   on(event, data):
              'sfx'     name                       a sound
              'toast'   { text, tone }             a line for the corner ('good' | 'bad' | '')
              'notice'  list | null                the evening notice: what holds the village back
              'want'    { want, grant }            a want on the board was met
              'judged'  { score, rosette, parts }  the Best Kept Village judges have been
              'new-game'
              'save'                               a good moment to save (w.serialize())

   Verbs the page (and the bot) call: build, pave, clearAt, placeDecor, hire, letGo, turnDoor,
   topUp, setTax, pathToDoor, setSpeed. Each returns null when it worked, or a reason. */

import { createPather } from '../lib/path.js';
import { streamFor, hash2 } from '../lib/rng.js';

export function createVillage({ rnd, on = () => {} } = {}) {

  // ---------- constants ----------
  const MW = 44, MH = 32, N = MW * MH;
  const GREEN = { x: 15, y: 16, rx: 5.2, ry: 3.6 };
  const SEC_PER_HOUR = 10;                  // real seconds in a village hour at 1x
  const NIGHT_SPEED = 6;                    // the small hours go this much faster when everyone is abed
  const WAKE = 7, BED = 22.5;
  const SEASON_DAYS = 20, JUDGE_HOUR = 15;
  const WALK = 18, PATH_BONUS = 1.6;        // tiles a village hour; paths are quicker
  const OVERDUE_DAYS = 6, OVERDUE_MOOD = 3;
  const LARDER_EACH = 2, HOME_MEAL = 35;    // meals a cottage keeps per bed, and what one is worth
  const LUNCH = [12, 14];
  const CHAT = 10, CHAT_EVERY = 4;          // company a chat is worth, and hours between chats                   // the hours anyone on shift will stop to eat
  const START_PURSE = 320;
  const TAX = {
    low:  { name: 'Low',  rates: 0.10, ct: 1, mood: 4 },
    fair: { name: 'Fair', rates: 0.20, ct: 2, mood: 0 },
    high: { name: 'High', rates: 0.35, ct: 3.5, mood: -8 },
  };
  const TAX_ORDER = ['low', 'fair', 'high'];

  const LEGACY_LANE = 2; // The old road tile's serialized value; convert it on load.
  const G = { GRASS: 0, PATH: 1, WATER: 3, GREEN: 4 };
  const O = { NONE: 0, TREE: 1, HEDGE: 2, FLOWERS: 3, BENCH: 4 };
  const SOLID_O = (o) => o === O.TREE || o === O.HEDGE || o === O.FLOWERS;
  const CLEAR_COST = { [O.TREE]: 4, [O.HEDGE]: 3 };
  const PATH_COST = 1;
  const DECOR = {
    flowers: { name: 'Flower bed', o: O.FLOWERS, cost: 8, blurb: 'Brightens the ground round about. Folk walking past cheer up.' },
    bench:   { name: 'Bench', o: O.BENCH, cost: 10, blurb: 'Somewhere to sit and watch the world go by. Better among flowers, best with company.' },
  };
  const OBJECTS = {
    bed:     { name: 'Bed', cost: 14, rooms: ['cottage'] },
    counter: { name: 'Counter', cost: 16, rooms: ['allotment', 'grocer', 'bakery', 'tearoom', 'pub'] },
    shelf:   { name: 'Shelf', cost: 10, rooms: ['grocer', 'bakery', 'tearoom', 'pub'] },
    oven:    { name: 'Oven', cost: 18, rooms: ['bakery'] },
    table:   { name: 'Table', cost: 12, rooms: ['tearoom', 'pub'] },
    chair:   { name: 'Chair', cost: 5, rooms: ['tearoom', 'pub'] },
  };

  // Allotments supply the village shops; bakeries make bread from locally grown flour.
  const GOODS = {
    groceries: { name: 'Groceries', cost: 1.5, from: 'allotment' },
    flour:     { name: 'Flour', cost: 1, from: 'allotment' },
    tea:       { name: 'Tea', cost: 1.5, from: 'allotment' },
    ale:       { name: 'Ale', cost: 1.5, from: 'allotment' },
    veg:       { name: 'Veg', cost: 1, from: 'allotment' },
    bread:     { name: 'Bread', cost: 1.5, from: 'bakery' },
  };
  const FARM_GOODS = Object.keys(GOODS).filter((g) => GOODS[g].from === 'allotment');

  // Every kind of place. A place is a rectangle you draw, walls (or a fence) round the edge
  // and a door in one side; its floor area (inside the walls) sets how much it holds.
  //   jobs(a)  staff it takes      hours  when it opens      sells/orders  goods
  //   meets    needs a visit meets, and by how much           price  what a visit pays
  const KINDS = {
    cottage:   { name: 'Cottage', min: 4, max: 7, base: 20, per: 2, star: 0,
      blurb: 'Beds: one for every two squares of floor.' },
    allotment: { name: 'Allotment', min: 4, max: 8, base: 10, per: 1, star: 0, fence: true, job: 'Gardener', jobs: (a) => (a >= 12 ? 2 : 1), hours: [8, 17], makes: 'veg', cap: 30,
      blurb: 'A gardener grows local produce for the village shops.' },
    grocer:    { name: 'Grocer', min: 4, max: 7, base: 40, per: 3, star: 0, job: 'Grocer', jobs: (a) => (a >= 9 ? 2 : 1), hours: [8, 18], sells: ['veg', 'groceries'], orders: ['veg', 'groceries'], meets: { hunger: 45 }, price: 3, float: 25, visit: 0.3,
      blurb: 'Sells locally grown produce. Meets hunger.' },
    bakery:    { name: 'Bakery', min: 4, max: 7, base: 50, per: 3, star: 1, job: 'Baker', jobs: () => 1, hours: [7, 17], sells: ['bread'], orders: ['flour'], meets: { hunger: 50 }, price: 3, float: 25, makes: 'bread', cap: 30, visit: 0.3,
      blurb: 'Bakes three loaves from locally grown flour. Sells bread, and supplies the tea room.' },
    tearoom:   { name: 'Tea room', min: 4, max: 7, base: 50, per: 3, star: 2, job: 'Server', jobs: (a) => (a >= 12 ? 2 : 1), hours: [10, 18], sells: ['tea'], orders: ['tea', 'bread'], meets: { company: 40, hunger: 20 }, price: 4, float: 30, visit: 0.8,
      blurb: 'Tea from the allotments and bread from the bakery. Somewhere to sit and talk.' },
    pub:       { name: 'Pub', min: 5, max: 8, base: 70, per: 3, star: 3, job: 'Bar staff', jobs: (a) => (a >= 12 ? 2 : 1), hours: [12, 23], sells: ['ale'], orders: ['ale'], meets: { company: 50, cheer: 12 }, price: 4, float: 30, visit: 1.2,
      blurb: 'Locally grown ale, and the evenings spent together.' },
    foundation:{ name: 'Foundation', min: 4, max: 8, base: 10, per: 1, star: 0,
      blurb: 'An empty shell. Choose what the room will be, then add the objects it needs.' },
  };
  const BUILDABLE = ['cottage', 'allotment', 'grocer', 'bakery', 'tearoom', 'pub'];
  const SHOPS = ['grocer', 'bakery', 'tearoom', 'pub'];

  // The wants board: three at a time, taken in this order once standing allows.
  const WANTS = [
    { id: 'homes', text: 'A bed for everyone', grant: 40, ok: () => pop() > 0 && homeless() === 0 },
    { id: 'shop', text: 'A village shop', grant: 50, ok: () => (S.today.sold.grocer || 0) > 0 },
    { id: 'flowers4', text: 'Four flower beds', grant: 30, ok: () => countO(O.FLOWERS) >= 4, n: () => countO(O.FLOWERS) + '/4' },
    { id: 'paths', text: 'A path to every door', grant: 30, ok: () => P.filter(Boolean).length >= 2 && unpathed().length === 0, n: () => unpathed().length + ' without' },
    { id: 'fed', text: 'Nobody hungry for a whole day', grant: 40, ok: () => S.day > 1 && S.yest.minHunger >= 25 },
    { id: 'bench', text: 'A bench on the green', grant: 25, ok: () => benchOnGreen() },
    { id: 'bread', text: 'Fresh bread: 8 loaves sold in a day', grant: 60, star: 1, ok: () => Math.max(S.today.sold.bakery || 0, S.yest.sold.bakery || 0) >= 8, n: () => (S.today.sold.bakery || 0) + '/8 today' },
    { id: 'tea', text: 'Somewhere for a cuppa', grant: 60, star: 2, ok: () => (S.today.sold.tearoom || 0) > 0 },
    { id: 'stocked', text: 'No shop turns anyone away all day', grant: 40, ok: () => S.day > 1 && S.yest.turned === 0 && S.yest.visits >= 6 },
    { id: 'cheer', text: 'A cheerful village (cheer 60+)', grant: 40, ok: () => avgNeed('cheer') >= 60, n: () => Math.round(avgNeed('cheer')) + '/60' },
    { id: 'pub', text: 'A pub to call our own', grant: 80, star: 3, ok: () => (S.today.sold.pub || 0) > 0 },
    { id: 'allot2', text: 'Two allotments', grant: 30, ok: () => P.filter((p) => p && p.kind === 'allotment').length >= 2 },
    { id: 'flowers10', text: 'Ten flower beds', grant: 50, ok: () => countO(O.FLOWERS) >= 10, n: () => countO(O.FLOWERS) + '/10' },
    { id: 'mood', text: 'Everyone in good spirits (mood 70+)', grant: 60, ok: () => pop() > 0 && avgMood() >= 70, n: () => Math.round(avgMood()) + '/70' },
  ];
  const ROSETTES = [[175, 'First prize'], [140, 'Second prize'], [105, 'Third prize'], [0, 'Highly commended']];

  const NAMES = ['Nell', 'Bert', 'Hattie', 'Alf', 'Maud', 'Wilf', 'Ivy', 'Stan', 'Edie', 'Reg', 'Dot', 'Percy', 'Vera', 'Cyril',
    'Peggy', 'Arthur', 'Mabel', 'Fred', 'Elsie', 'Harold', 'Rose', 'Len', 'Joan', 'Walter', 'Win', 'Ted', 'Iris', 'Norman', 'Lil', 'George'];
  const SKINS = ['#f2cfae', '#e6b893', '#cf9a72', '#a8714d', '#7b4e35', '#efc6a0'];
  const HAIRS = ['#3a2a1c', '#6a4426', '#9a6a3a', '#d2ad6a', '#2a2420', '#9a9a9a', '#e4ddd0', '#a8502a'];
  const COATS = ['#7a8f5a', '#4f6d8f', '#a04a3e', '#c8a24a', '#6e4f7a', '#3f7a6e', '#b86a4a', '#8c8c7a', '#5a6a8a', '#c07a8a', '#4a5a3a', '#d8c8a0'];

  // ---------- small helpers ----------
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const idx = (x, y) => y * MW + x;
  const inb = (x, y) => x >= 0 && y >= 0 && x < MW && y < MH;
  const cx = (c) => c % MW, cy = (c) => (c / MW) | 0;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const hhmm = (t) => { const h = Math.floor(t) % 24, m = Math.floor((t % 1) * 6) * 10; return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0'); };
  const money = (n) => '£' + Math.floor(n);
  let R = rnd || Math.random;

  // ---------- the map ----------
  const ground = new Uint8Array(N);
  const obst = new Uint8Array(N);
  const pid = new Int16Array(N).fill(-1);   // which place covers the cell
  const beauty = new Float32Array(N);
  const P = [];                             // places by id (null once pulled down); always this array
  const V = [];                             // villagers; always this array
  const S = {
    seed: 1, day: 1, t: 8, purse: START_PURSE, standing: 0, tax: 'fair', speed: 1, paused: false,
    board: [], doneWants: [], nextId: 1,
    today: blankDay(), yest: blankDay(),
    lastTax: null, judged: null, notice: null,
    stats: { why: {}, closedBy: {}, left: 0, sales: 0, turned: 0, restocks: 0, bakes: 0, harvests: 0, taxes: 0, grants: 0 },
    dirty: true, beautyDirty: true,
  };
  function blankDay() { return { minHunger: 100, turned: 0, visits: 0, sold: {}, takings: 0 }; }

  // ---------- places ----------
  const countObject = (p, kind) => (p.objects || []).filter((o) => o.kind === kind).length;
  function def(p) {
    const d = KINDS[p.kind];
    if (!p.custom || !d.meets || !d.meets.company) return d;
    const seats = Math.min(countObject(p, 'chair'), countObject(p, 'table') * 4);
    if (!seats) {
      const meets = { ...d.meets };
      delete meets.company;
      return { ...d, meets };
    }
    return { ...d, meets: { ...d.meets, company: Math.min(d.meets.company, seats * 10) } };
  }
  const area = (p) => Math.max(0, (p.w - 2) * (p.h - 2));
  const DIRS = [[0, 1], [-1, 0], [0, -1], [1, 0]];          // door sides: south, west, north, east
  const SIDE_NAMES = ['south', 'west', 'north', 'east'];
  function doorCell(x, y, w, h, side) {
    const mx = x + ((w - 1) >> 1), my = y + ((h - 1) >> 1);
    return side === 0 ? { x: mx, y: y + h - 1 } : side === 1 ? { x, y: my } : side === 2 ? { x: mx, y } : { x: x + w - 1, y: my };
  }
  function outsideOf(x, y, w, h, side) { const d = doorCell(x, y, w, h, side); return { x: d.x + DIRS[side][0], y: d.y + DIRS[side][1] }; }
  const door = (p) => doorCell(p.x, p.y, p.w, p.h, p.side);
  const outside = (p) => outsideOf(p.x, p.y, p.w, p.h, p.side);
  const inside = (p) => { const d = door(p); return { x: d.x - DIRS[p.side][0], y: d.y - DIRS[p.side][1] }; };
  const outCell = (p) => { const o = outside(p); return idx(o.x, o.y); };
  const inCell = (p) => { const o = inside(p); return idx(o.x, o.y); };
  function isWall(p, x, y) {
    if (x > p.x && y > p.y && x < p.x + p.w - 1 && y < p.y + p.h - 1) return false;
    const d = door(p);
    return !(d.x === x && d.y === y);
  }
  // the floor, far side from the door first: staff stand at the back, customers nearer the door
  function inner(p) {
    if (p._inner) return p._inner;
    const out = [], ic = inside(p);
    for (let y = p.y + 1; y < p.y + p.h - 1; y++) for (let x = p.x + 1; x < p.x + p.w - 1; x++) out.push(idx(x, y));
    out.sort((a, b) => (Math.hypot(cx(b) - ic.x, cy(b) - ic.y) - Math.hypot(cx(a) - ic.x, cy(a) - ic.y)) || a - b);
    p._inner = out;
    return out;
  }
  const objectAt = (p, c) => (p.objects || []).some((o) => idx(o.x, o.y) === c);
  const jobsOf = (p) => {
    const d = def(p);
    if (!d.jobs) return 0;
    const base = d.jobs(area(p));
    if (p.custom) return Math.min(base, countObject(p, 'counter'));
    const free = inner(p).filter((c) => !objectAt(p, c)).length;
    return Math.min(base + countObject(p, 'counter'), free);
  };
  const staffSpots = (p) => inner(p).filter((c) => !objectAt(p, c)).slice(0, jobsOf(p));
  function presetFurnitureAt(p, c) {
    if (p.custom) return false;
    if (p.kind === 'cottage') {
      const cells = inner(p), beds = new Set();
      for (let i = 0; i < Math.floor(area(p) / 2); i++) beds.add(cells[(i * 2) % cells.length]);
      if (beds.has(c)) return true;
      const rest = cells.filter((tile) => !beds.has(tile) && tile !== inCell(p));
      return rest[0] === c || rest[1] === c;
    }
    return staffSpots(p).includes(c);
  }
  const larderCap = (p) => bedsOf(p) * LARDER_EACH;
  const custSpots = (p) => {
    const spots = inner(p).filter((c) => c !== inCell(p) && !objectAt(p, c));
    if (p.custom && def(p).meets && def(p).meets.company) return spots.slice(0, Math.min(countObject(p, 'chair'), countObject(p, 'table') * 4));
    return spots.slice(jobsOf(p));
  };
  const bedsOf = (p) => p.kind === 'cottage'
    ? (p.custom ? countObject(p, 'bed') : Math.floor(area(p) / 2) + countObject(p, 'bed'))
    : 0;
  const stockCap = (p, g) => {
    const base = def(p).makes && (!g || g === def(p).makes) ? def(p).cap : 10 + 3 * area(p);
    return (p.custom ? 0 : base) + countObject(p, 'shelf') * 18;
  };
  const costOf = (kind, w, h) => KINDS[kind].base + KINDS[kind].per * w * h + (KINDS[kind].float || 0);

  // can a person stand here?
  function walkable(c) {
    if (ground[c] === G.WATER || SOLID_O(obst[c])) return false;
    const s = pid[c];
    if (s >= 0) { const p = P[s]; return !isWall(p, cx(c), cy(c)) && !objectAt(p, c); }
    return true;
  }
  function stepCost(c) {
    const g = ground[c];
    if (g === G.PATH) return 1 / PATH_BONUS;
    return pid[c] >= 0 && P[pid[c]].kind === 'allotment' ? 1.6 : 1;
  }
  const pather = createPather(MW, MH, { walkable, cost: stepCost });
  function greenCells(extraSolid) {
    const starts = [];
    for (let c = 0; c < N; c++) {
      const x = cx(c), y = cy(c);
      if (isGreen(x, y) && walkable(c) && !(extraSolid && extraSolid(x, y))) starts.push(c);
    }
    return starts;
  }
  // for laying a path: over open ground only, keeping to paths already down
  const layer = createPather(MW, MH, {
    walkable: (c) => ground[c] !== G.WATER && pid[c] < 0 && !SOLID_O(obst[c]),
    cost: (c) => (ground[c] === G.PATH ? 0.25 : 1),
  });
  function villageEdge() {
    const edge = [];
    for (let x = 0; x < MW; x++) {
      if (walkable(idx(x, 0))) edge.push(idx(x, 0));
      if (walkable(idx(x, MH - 1))) edge.push(idx(x, MH - 1));
    }
    for (let y = 1; y < MH - 1; y++) {
      if (walkable(idx(0, y))) edge.push(idx(0, y));
      if (walkable(idx(MW - 1, y))) edge.push(idx(MW - 1, y));
    }
    return edge;
  }

  function addPlace(kind, x, y, w, h, side) {
    const p = { id: P.length, kind, x, y, w, h, side, stock: {}, till: KINDS[kind].float || 0, takings: 0, staff: [], plots: null, objects: [], custom: false, costPaid: costOf(kind, w, h), broke: false, turned: 0, sold: 0, built: S.day };
    P.push(p);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const c = idx(x + i, y + j); pid[c] = p.id; obst[c] = O.NONE; if (ground[c] === G.PATH) ground[c] = G.GRASS; }
    if (kind === 'allotment') p.plots = inner(p).map(() => ({ st: -1, g: 0 }));
    // anyone standing where a wall goes steps aside
    for (const v of V) {
      if (v.gone) continue;
      const c = cellOf(v);
      if (pid[c] === p.id && !walkable(c)) { const to = nearestWalkable(v.x, v.y); if (to) { v.x = to.x; v.y = to.y; } v.path = null; v.task = null; }
    }
    S.dirty = true; S.beautyDirty = true;
    return p;
  }
  function removePlace(p) {
    for (const v of V) {
      if (v.home === p.id) v.home = -1;
      if (v.job === p.id) v.job = -1;
      if (v.task && v.task.pid === p.id) { v.task = null; v.path = null; }
    }
    for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) pid[idx(p.x + i, p.y + j)] = -1;
    P[p.id] = null;
    S.dirty = true; S.beautyDirty = true;
    housePeople();
  }
  const placesOf = (kind) => P.filter((p) => p && p.kind === kind);
  const shops = () => P.filter((p) => p && KINDS[p.kind].sells);
  const countO = (o) => { let n = 0; for (let c = 0; c < N; c++) if (obst[c] === o) n++; return n; };

  // ---------- where things may go ----------
  function pathNear(x, y, r) {
    let best = 99;
    for (let j = y - r; j <= y + r; j++) for (let i = x - r; i <= x + r; i++) {
      if (!inb(i, j) || pid[idx(i, j)] >= 0) continue;
      const g = ground[idx(i, j)];
      if (g === G.PATH) best = Math.min(best, Math.abs(i - x) + Math.abs(j - y));
    }
    return best;
  }
  function doorOk(x, y, w, h, side) {
    const o = outsideOf(x, y, w, h, side);
    if (!inb(o.x, o.y)) return false;
    const c = idx(o.x, o.y);
    return ground[c] !== G.WATER && pid[c] < 0 && !SOLID_O(obst[c]);
  }
  // the side whose doorstep is nearest a path, else facing south
  function chooseSide(x, y, w, h) {
    let best = -1, bs = Infinity;
    for (let s = 0; s < 4; s++) {
      if (!doorOk(x, y, w, h, s)) continue;
      const o = outsideOf(x, y, w, h, s);
      const sc = pathNear(o.x, o.y, 8) + s * 0.01;
      if (sc < bs) { bs = sc; best = s; }
    }
    return best;
  }
  // would walls here cut a door (or the new one) off from the green?
  function cutsOff(x, y, w, h, side, skip) {
    const d = doorCell(x, y, w, h, side);
    const wall = (i, j) => i >= x && j >= y && i < x + w && j < y + h && (i === x || j === y || i === x + w - 1 || j === y + h - 1) && !(i === d.x && j === d.y);
    const seen = pather.flood(greenCells(wall), wall);
    const o = outsideOf(x, y, w, h, side);
    if (!seen[idx(o.x, o.y)]) return 'Nobody could reach the door';
    for (const p of P) if (p && p !== skip && !seen[outCell(p)]) return 'It would cut off the ' + KINDS[p.kind].name.toLowerCase();
    // and nobody standing about may be shut in (anyone inside the new walls steps out)
    for (const v of V) {
      if (v.gone) continue;
      const c = cellOf(v), vx = cx(c), vy = cy(c);
      if (vx >= x && vy >= y && vx < x + w && vy < y + h) continue;
      if (!seen[c]) return 'It would shut ' + v.name + ' in';
    }
    return null;
  }
  // why a place can't go here (null if it can), and the side its door would face
  function whyNot(kind, x, y, w, h) {
    const d = KINDS[kind];
    if (!d || d.fixed) return 'Not something you can build';
    if (S.standing < d.star) return 'Needs ' + d.star + ' standing ★';
    if (w < d.min || h < d.min) return 'At least ' + d.min + '×' + d.min;
    if (w > d.max || h > d.max) return 'At most ' + d.max + '×' + d.max;
    if (x < 0 || y < 0 || x + w > MW || y + h > MH) return 'Off the edge';
    if (S.purse < costOf(kind, w, h)) return 'Needs ' + money(costOf(kind, w, h)) + ' in the purse';
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const c = idx(x + i, y + j);
      if (pid[c] >= 0) return 'Something is in the way';
      if (ground[c] === G.WATER) return 'Not on the pond';
      if (ground[c] === G.GREEN) return 'The green is common land: paths, flowers and benches only';
      if (obst[c] === O.TREE || obst[c] === O.HEDGE) return 'A ' + (obst[c] === O.TREE ? 'tree' : 'hedge') + ' is in the way: clear it first';
      if (obst[c]) return 'Clear the ' + (obst[c] === O.BENCH ? 'bench' : 'flowers') + ' first';
    }
    const side = chooseSide(x, y, w, h);
    if (side < 0) return 'The door needs open ground on one side';
    return cutsOff(x, y, w, h, side);
  }
  function build(kind, x, y, w, h) {
    const why = whyNot(kind, x, y, w, h);
    if (why) return why;
    S.purse -= costOf(kind, w, h);
    const p = addPlace(kind, x, y, w, h, chooseSide(x, y, w, h));
    if (kind === 'cottage') housePeople();
    toast(kind === 'foundation' ? 'Foundation laid: choose what to build here' : 'A ' + KINDS[kind].name.toLowerCase() + ' goes up' + (KINDS[kind].jobs ? ': hire someone to run it' : ''), 'good');
    sfx('build');
    on('save');
    return null;
  }
  function assignUse(p, kind) {
    if (!p || p.kind !== 'foundation') return 'Select an unassigned foundation';
    if (!BUILDABLE.includes(kind)) return 'That room type cannot go here';
    if (S.standing < KINDS[kind].star) return 'Needs ' + KINDS[kind].star + ' standing ★';
    if (p.w < KINDS[kind].min || p.h < KINDS[kind].min || p.w > KINDS[kind].max || p.h > KINDS[kind].max) return 'This foundation is the wrong size for a ' + KINDS[kind].name.toLowerCase();
    const cost = costOf(kind, p.w, p.h), extra = cost - p.costPaid;
    if (extra > S.purse) return 'Needs ' + money(extra) + ' to fit out this room';
    S.purse -= extra;
    p.kind = kind;
    p.custom = true;
    p.costPaid = cost;
    p.till = KINDS[kind].float || 0;
    p.plots = kind === 'allotment' ? inner(p).map(() => ({ st: -1, g: 0 })) : null;
    p.stock = {};
    S.dirty = true; S.beautyDirty = true;
    housePeople();
    toast('Foundation assigned as a ' + KINDS[kind].name.toLowerCase(), 'good');
    sfx('build');
    on('save');
    return null;
  }
  function turnDoor(p) {
    for (let k = 1; k <= 4; k++) {
      const s = (p.side + k) % 4;
      if (!doorOk(p.x, p.y, p.w, p.h, s) || cutsOff(p.x, p.y, p.w, p.h, s, p)) continue;
      p.side = s; p._inner = null;
      if (p.plots) p.plots = inner(p).map((c, i) => p.plots[i] || { st: -1, g: 0 });
      for (const v of V) if (v.task && v.task.pid === p.id) { v.task = null; v.path = null; }
      S.dirty = true;
      sfx('place');
      return null;
    }
    return 'The door has nowhere else to go';
  }
  function paveWhy(x, y) {
    if (!inb(x, y)) return 'Off the edge';
    const c = idx(x, y);
    if (pid[c] >= 0) return 'Not inside a building';
    if (ground[c] !== G.GRASS && ground[c] !== G.GREEN) return ground[c] === G.PATH ? 'Already a path' : 'Not on the pond';
    if (obst[c] && obst[c] !== O.BENCH) return 'Clear it first';
    if (S.purse < PATH_COST) return 'The purse is empty';
    return null;
  }
  function pave(x, y) {
    const why = paveWhy(x, y);
    if (why) return why;
    const c = idx(x, y);
    ground[c] = G.PATH; obst[c] = O.NONE; S.purse -= PATH_COST;
    S.dirty = true; S.beautyDirty = true;
    return null;
  }
  // a path from a place's doorstep to the nearest path or the green, laid tile by tile
  function pathToDoor(p) {
    const o = outCell(p), net = pathNet();
    if (net[o]) return 'Already on a path';
    const goals = [];
    for (let c = 0; c < N; c++) if (net[c]) goals.push(c);
    const route = layer.find(cx(o), cy(o), goals, { minCost: 0.25 });
    if (!route) return 'No way through';
    let laid = 0;
    for (const c of route) {
      if (ground[c] === G.GRASS || ground[c] === G.GREEN) { if (pave(cx(c), cy(c))) break; laid++; }
    }
    if (laid) sfx('place');
    return laid || route.length ? null : 'Nothing to lay';
  }
  function decorWhy(kind, x, y) {
    const d = DECOR[kind];
    if (!inb(x, y)) return 'Off the edge';
    const c = idx(x, y);
    if (pid[c] >= 0) return 'Not inside a building';
    if (ground[c] === G.WATER) return 'Not there';
    if (obst[c]) return 'Something is in the way';
    if (S.purse < d.cost) return 'Needs ' + money(d.cost);
    if (SOLID_O(d.o)) {
      const blocked = (i, j) => i === x && j === y;
      const seen = pather.flood(greenCells(blocked), blocked);
      for (const p of P) if (p && !seen[outCell(p)]) return 'It would block a door';
      for (const v of V) if (!v.gone && cellOf(v) === c) return 'Someone is standing there';
    }
    return null;
  }
  function placeDecor(kind, x, y) {
    const why = decorWhy(kind, x, y);
    if (why) return why;
    const c = idx(x, y);
    obst[c] = DECOR[kind].o; S.purse -= DECOR[kind].cost;
    if (ground[c] === G.PATH && SOLID_O(DECOR[kind].o)) ground[c] = G.GRASS;
    S.dirty = true; S.beautyDirty = true;
    sfx('place');
    return null;
  }
  function objectWhy(kind, x, y) {
    const d = OBJECTS[kind];
    if (!d || !inb(x, y)) return 'Choose an object and a room';
    const p = P[pid[idx(x, y)]];
    if (!p) return 'Tap inside a room to place an object';
    if (p.kind === 'foundation') return 'Assign this foundation a room type before adding objects';
    if (!d.rooms.includes(p.kind)) {
      const fits = d.rooms.map((room) => KINDS[room].name.toLowerCase());
      const roomList = fits.length > 1 ? fits.slice(0, -1).join(', ') + ' or ' + fits[fits.length - 1] : fits[0];
      return OBJECTS[kind].name + ' fits in ' + roomList + ' only';
    }
    const c = idx(x, y);
    if (isWall(p, x, y) || objectAt(p, c)) return 'That square is already occupied';
    if (presetFurnitureAt(p, c)) return 'That square already has furniture';
    if (c === inCell(p)) return 'Keep the doorway clear';
    if (V.some((v) => !v.gone && cellOf(v) === c)) return 'Someone is standing there';
    if (S.purse < d.cost) return 'Needs ' + money(d.cost);
    const blocked = new Set((p.objects || []).map((o) => idx(o.x, o.y)));
    blocked.add(c);
    const start = inCell(p), seen = new Set([start]), todo = [start];
    while (todo.length) {
      const at = todo.pop(), ax = cx(at), ay = cy(at);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = ax + dx, ny = ay + dy, next = idx(nx, ny);
        if (nx <= p.x || ny <= p.y || nx >= p.x + p.w - 1 || ny >= p.y + p.h - 1 || blocked.has(next) || seen.has(next)) continue;
        seen.add(next); todo.push(next);
      }
    }
    for (const tile of inner(p)) if (!blocked.has(tile) && !seen.has(tile)) return 'Leave a clear route through the room';
    return null;
  }
  function placeObject(kind, x, y) {
    const why = objectWhy(kind, x, y);
    if (why) return why;
    const p = P[pid[idx(x, y)]];
    p.objects.push({ kind, x, y });
    S.purse -= OBJECTS[kind].cost;
    if (p.kind === 'allotment' && kind === 'counter') {
      const plot = p.plots[inner(p).indexOf(idx(x, y))];
      if (plot) plot.st = 4;
    }
    S.dirty = true; S.beautyDirty = true;
    if (kind === 'bed') housePeople();
    sfx('place');
    on('save');
    return null;
  }
  function removeObject(p, objectIndex) {
    const o = p && p.objects && p.objects[objectIndex];
    if (!o) return 'No object there';
    if (o.kind === 'bed' && residents(p).length >= bedsOf(p)) return 'Build another bed before taking this one away';
    if (o.kind === 'counter' && p.staff.length >= jobsOf(p)) return 'Let someone go before removing this counter';
    p.objects.splice(objectIndex, 1);
    if (p.kind === 'allotment' && o.kind === 'counter') {
      const plot = p.plots[inner(p).indexOf(idx(o.x, o.y))];
      if (plot) { plot.st = -1; plot.g = 0; }
    }
    S.purse += Math.floor(OBJECTS[o.kind].cost / 2);
    S.dirty = true; S.beautyDirty = true;
    if (o.kind === 'bed') housePeople();
    sfx('clear');
    on('save');
    return null;
  }
  // what clearing this square would do: { label, cost } or { why }
  function clearWhat(x, y) {
    if (!inb(x, y)) return null;
    const c = idx(x, y);
    if (pid[c] >= 0) {
      const p = P[pid[c]];
      return { p, label: 'Pull down the ' + KINDS[p.kind].name.toLowerCase() + ' (half back)', cost: 0 };
    }
    const o = obst[c];
    if (o === O.TREE || o === O.HEDGE) return { c, label: 'Clear the ' + (o === O.TREE ? 'tree' : 'hedge'), cost: CLEAR_COST[o] };
    if (o === O.FLOWERS || o === O.BENCH) return { c, label: 'Take up the ' + (o === O.BENCH ? 'bench' : 'flowers') + ' (half back)', cost: 0 };
    if (ground[c] === G.PATH) return { c, label: 'Take up the path', cost: 0 };
    return null;
  }
  function clearAt(x, y) {
    const w = clearWhat(x, y);
    if (!w) return 'Nothing to clear';
    if (w.why) return w.why;
    if (S.purse < w.cost) return 'Needs ' + money(w.cost);
    if (w.p) {
      S.purse += Math.floor(costOf(w.p.kind, w.p.w, w.p.h) / 2) + Math.floor(w.p.till);
      removePlace(w.p);
    } else {
      const c = w.c, o = obst[c];
      if (o === O.FLOWERS || o === O.BENCH) { S.purse += Math.floor(DECOR[o === O.BENCH ? 'bench' : 'flowers'].cost / 2); obst[c] = O.NONE; }
      else if (o) { S.purse -= w.cost; obst[c] = O.NONE; }
      else if (ground[c] === G.PATH) ground[c] = isGreen(x, y) ? G.GREEN : G.GRASS;
    }
    S.dirty = true; S.beautyDirty = true;
    sfx('clear');
    return null;
  }
  function topUp(p, n = 20) {
    if (!p || !def(p).sells && !def(p).makes) return 'Nothing to top up';
    if (S.purse < n) return 'The purse is short';
    S.purse -= n; p.till += n; p.broke = false;
    sfx('coin');
    return null;
  }
  function setTax(k) { if (TAX[k]) { S.tax = k; on('save'); } return TAX[k] ? null : 'No such rate'; }

  // ---------- generating the village ----------
  function isGreen(x, y) { return ((x + 0.5 - GREEN.x) / GREEN.rx) ** 2 + ((y + 0.5 - GREEN.y) / GREEN.ry) ** 2 < 1; }
  function noise(x, y, sc, k) {
    const gx = x / sc, gy = y / sc, x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0;
    const sm = (t) => t * t * (3 - 2 * t);
    const a = hash2(x0, y0, k), b = hash2(x0 + 1, y0, k), c = hash2(x0, y0 + 1, k), d = hash2(x0 + 1, y0 + 1, k);
    const u = sm(fx), v = sm(fy);
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  }
  function genMap(seed) {
    const Rm = streamFor(seed, 'map');
    ground.fill(G.GRASS); obst.fill(O.NONE); pid.fill(-1);
    P.length = 0; V.length = 0;
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (isGreen(x, y)) ground[idx(x, y)] = G.GREEN;
    // the pond, beside the green to the north-west or south-west
    const north = Rm() < 0.5;
    const px = GREEN.x - GREEN.rx - 1 + Rm() * 2, py = north ? GREEN.y - GREEN.ry - 1.5 : GREEN.y + GREEN.ry + 1.5;
    const prx = 2.4 + Rm() * 0.8, pry = 1.6 + Rm() * 0.5;
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      if (((x + 0.5 - px) / prx) ** 2 + ((y + 0.5 - py) / pry) ** 2 < 1) ground[idx(x, y)] = G.WATER;
    }
    // woods thicken towards the edges; nothing on the green
    const k = (seed % 9973) + 1;
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      const c = idx(x, y);
      if (ground[c] !== G.GRASS) continue;
      const d = Math.hypot((x - GREEN.x) * 0.75, y - GREEN.y);
      const edge = Math.min(x, y, MW - 1 - x, MH - 1 - y);
      const n = noise(x, y, 4, k) * 0.65 + noise(x, y, 1.7, k + 7) * 0.35;
      let p = d < 9 ? 0 : clamp((d - 9) / 9, 0, 1) * (n > 0.5 ? 0.8 : 0.08);
      if (edge < 2) p = Math.max(p, n > 0.35 ? 0.75 : 0.3);
      if (Rm() < p) obst[c] = O.TREE;
    }
    // a few old hedgerows, with gaps in them
    const hedges = 4 + Math.floor(Rm() * 3);
    for (let h = 0; h < hedges; h++) {
      const horiz = Rm() < 0.5, len = 6 + Math.floor(Rm() * 7);
      let x = Math.floor(Rm() * MW), y = Math.floor(Rm() * MH);
      if (Math.hypot(x - GREEN.x, y - GREEN.y) < 9) continue;
      for (let i = 0; i < len; i++) {
        const c = idx(x, y);
        if (inb(x, y) && ground[c] === G.GRASS && Rm() > 0.12) obst[c] = O.HEDGE;
        if (horiz) x++; else y++;
        if (!inb(x, y)) break;
      }
    }
    S.beautyDirty = true; S.dirty = true;
  }
  const HOME_SPOT = () => ({ x: GREEN.x, y: GREEN.y });

  // ---------- beauty ----------
  // Every square has a beauty: the green, water and trees nearby, flowers above all, and a
  // cosy room. Walking through it is what cheer comes from.
  function addAround(x, y, r, amt) {
    for (let j = Math.max(0, y - r); j <= Math.min(MH - 1, y + r); j++) for (let i = Math.max(0, x - r); i <= Math.min(MW - 1, x + r); i++) {
      const d = Math.hypot(i - x, j - y);
      if (d <= r) beauty[idx(i, j)] += amt * (1 - d / (r + 1));
    }
  }
  function calcBeauty() {
    beauty.fill(0);
    for (let c = 0; c < N; c++) {
      const x = cx(c), y = cy(c);
      if (ground[c] === G.GREEN) beauty[c] += 2;
      if (ground[c] === G.WATER) addAround(x, y, 2, 0.5);
      if (obst[c] === O.TREE) addAround(x, y, 2, 0.35);
      if (obst[c] === O.FLOWERS) addAround(x, y, 3, 2.6);
      if (obst[c] === O.BENCH) addAround(x, y, 1, 0.8);
      if (pid[c] >= 0) { const k = P[pid[c]].kind; beauty[c] += k === 'tearoom' || k === 'pub' ? 2.5 : k === 'cottage' ? 2 : k === 'allotment' ? 1.5 : 1; }
    }
    for (let c = 0; c < N; c++) beauty[c] = clamp(beauty[c], -1, 9);
    S.beautyDirty = false;
  }
  const beautyAt = (c) => { if (S.beautyDirty) calcBeauty(); return beauty[c]; };
  // nice places to sit: benches first, then the prettiest open squares
  function niceSpots() {
    if (S.beautyDirty) calcBeauty();
    const out = [];
    for (let c = 0; c < N; c++) {
      if (pid[c] >= 0 || !walkable(c)) continue;
      if (obst[c] === O.BENCH) out.push({ c, b: beauty[c] + 1.5, bench: true });
      else if (beauty[c] >= 3) out.push({ c, b: beauty[c] });
    }
    return out;
  }

  // ---------- villagers ----------
  function randomLook(Rl) {
    return { skin: (Rl() * SKINS.length) | 0, hair: (Rl() * HAIRS.length) | 0, coat: (Rl() * COATS.length) | 0, style: (Rl() * 4) | 0 };
  }
  function makeVillager(name, x, y) {
    const v = {
      id: S.nextId++, name, look: randomLook(R), x, y, ang: Math.PI / 2, home: -1, job: -1,
      needs: { hunger: 85 + R() * 10, rest: 80, company: 65 + R() * 10, cheer: 60 + R() * 10 },
      mood: 60, joy: 0, task: null, path: null, pi: 0, wait: 0, asleep: false,
      avoid: {}, fails: 0, lowDays: 0, leaving: false, gone: false, thought: '', moving: false, anim: 0,
      bedAt: BED + R() * 0.8, wakeAt: WAKE + R() * 0.7,
    };
    V.push(v);
    return v;
  }
  const vById = (id) => V.find((v) => v.id === id);
  const living = () => V.filter((v) => !v.gone);
  const pop = () => living().length;
  const cellOf = (v) => idx(clamp(v.x | 0, 0, MW - 1), clamp(v.y | 0, 0, MH - 1));
  const residents = (p) => V.filter((v) => !v.gone && v.home === p.id);
  const homeless = () => V.filter((v) => !v.gone && !v.leaving && v.home < 0).length;
  const bedsFree = () => P.reduce((n, p) => n + (p && p.kind === 'cottage' ? bedsOf(p) - residents(p).length : 0), 0);
  function housePeople() {
    for (const v of V) {
      if (v.gone || v.leaving || (v.home >= 0 && P[v.home])) continue;
      v.home = -1;
      const h = P.find((p) => p && p.kind === 'cottage' && residents(p).length < bedsOf(p));
      if (h) { v.home = h.id; if (v.asleep) wake(v); }
    }
  }
  const avgNeed = (k) => { const l = living(); return l.length ? l.reduce((s, v) => s + v.needs[k], 0) / l.length : 0; };
  const avgMood = () => { const l = living(); return l.length ? l.reduce((s, v) => s + v.mood, 0) / l.length : 0; };

  // jobs
  const jobP = (v) => (v.job >= 0 ? P[v.job] : null);
  const openings = (p) => (p ? jobsOf(p) - p.staff.length : 0);
  function hire(v, p) {
    if (!v || v.gone) return 'Nobody to hire';
    if (!p || !KINDS[p.kind].jobs) return 'Nobody works there';
    if (v.job === p.id) return v.name + ' already works there';
    if (openings(p) <= 0) return 'No opening there';
    letGo(v, true);
    v.job = p.id; p.staff.push(v.id);
    v.task = null; v.path = null;
    toast(v.name + ' is the new ' + KINDS[p.kind].job.toLowerCase(), 'good');
    sfx('hire');
    return null;
  }
  function letGo(v, quiet) {
    const p = jobP(v);
    if (p) p.staff = p.staff.filter((id) => id !== v.id);
    v.job = -1;
    if (v.task && v.task.duty) { v.task = null; v.path = null; }
    if (!quiet && p) toast(v.name + ' has left the ' + KINDS[p.kind].name.toLowerCase(), '');
    return null;
  }
  const onShift = (v, t = S.t) => { const p = jobP(v); if (!p) return false; const h = def(p).hours; return t >= h[0] && t < h[1]; };
  const EARLY = 0.75;   // staff set off this long before opening, so the shop opens on time
  const dueAtWork = (v) => onShift(v) || onShift(v, S.t + EARLY);
  // open: in its hours, with one of its own staff standing inside
  function openNow(p) {
    const h = def(p).hours;
    if (!h || S.t < h[0] || S.t >= h[1]) return false;
    return p.staff.some((id) => { const v = vById(id); return v && !v.gone && !v.asleep && pid[cellOf(v)] === p.id; });
  }
  const idlers = () => V.filter((v) => !v.gone && !v.leaving && v.job < 0);

  // ---------- the clock ----------
  const clock = () => S.day * 24 + S.t;

  // ---------- local supply ----------
  function orderUp() {
    for (const p of shops()) {
      const d = def(p);
      if (!d.orders) continue;
      for (const g of d.orders) {
        const cap = stockCap(p, g);
        if (cap <= 0) continue;
        const G2 = GOODS[g];
        const producers = placesOf(G2.from).filter((q) => q.staff.length && (q.stock[g] || 0) > 0);
        if (!producers.length) continue;
        // A shop that orders two things keeps half of each when both have a local source.
        const both = d.orders.length > 1 && d.orders.every((o) => placesOf(GOODS[o].from).some((q) => q.staff.length));
        const target = both ? Math.floor(cap / 2) : cap;
        const have = p.stock[g] || 0;
        if (have > target * 0.6) continue;
        let qty = target - have;
        const afford = Math.floor(p.till / G2.cost);
        qty = Math.min(qty, afford);
        if (qty <= 0) { if (!p.broke) toast('The ' + d.name.toLowerCase() + '’s till is empty: it can’t order ' + G2.name.toLowerCase(), 'bad'); p.broke = true; continue; }
        producers.sort((a, b) => (b.stock[g] || 0) - (a.stock[g] || 0) || dist(outside(a), outside(p)) - dist(outside(b), outside(p)));
        const q = producers[0];
        qty = Math.min(qty, q.stock[g] || 0);
        if (qty <= 0) continue;
        p.broke = false;
        p.till -= qty * G2.cost;
        q.stock[g] -= qty;
        q.till += qty * G2.cost; q.takings += qty * G2.cost; S.today.takings += qty * G2.cost;
        p.stock[g] = (p.stock[g] || 0) + qty;
        S.stats.restocks++; p.restocks = (p.restocks || 0) + 1;
      }
    }
  }

  // ---------- the wants board ----------
  function fillBoard() {
    while (S.board.length < 3) {
      const next = WANTS.find((w) => !S.doneWants.includes(w.id) && !S.board.some((b) => b.id === w.id) && (w.star || 0) <= S.standing);
      if (!next) break;
      S.board.push({ id: next.id, since: S.day });
    }
  }
  const wantDef = (id) => WANTS.find((w) => w.id === id);
  function checkWants() {
    for (const b of S.board.slice()) {
      const w = wantDef(b.id);
      if (!w.ok()) continue;
      S.board = S.board.filter((x) => x !== b);
      S.doneWants.push(w.id);
      S.purse += w.grant; S.standing++; S.stats.grants += w.grant;
      on('want', { want: w.text, grant: w.grant });
      toast('The village is delighted: ' + w.text.toLowerCase() + '. Grant ' + money(w.grant) + ', +1 standing ★', 'good');
      sfx('want');
    }
    fillBoard();
  }
  const overdue = () => S.board.filter((b) => S.day - b.since >= OVERDUE_DAYS).length;
  function unpathed() {
    const seen = pathNet();
    return P.filter((p) => p && !seen[outCell(p)]);
  }
  // the paths joined up to the village green
  function pathNet() {
    const seen = new Uint8Array(N), q = [];
    for (const c of greenCells()) { seen[c] = 1; q.push(c); }
    while (q.length) {
      const c = q.pop(), x = cx(c), y = cy(c);
      for (const [dx, dy] of DIRS) {
        const nx = x + dx, ny = y + dy;
        if (!inb(nx, ny)) continue;
        const n = idx(nx, ny);
        if (seen[n] || pid[n] >= 0 || !walkable(n) || (ground[n] !== G.PATH && !isGreen(nx, ny))) continue;
        seen[n] = 1; q.push(n);
      }
    }
    return seen;
  }
  function benchOnGreen() {
    for (let c = 0; c < N; c++) if (obst[c] === O.BENCH && isGreen(cx(c), cy(c))) return true;
    return false;
  }

  // ---------- villagers' tasks ----------
  // A task is somewhere to go and something to do there for a while:
  //   { kind, pid, goal: [cells], dur (hours), label, duty, start(v), done(v) }
  // `start` runs on arriving (and may cancel by returning false), `done` when the time is up.
  function setTask(v, task) {
    v.task = Object.assign({ t: 0, arrived: false }, task);
    v.path = null;
    v.thought = task.label || '';
  }
  function say(v, text) { v.bubble = { text, t: 2.5 }; }
  function claimSpot(p, v, spots) {
    const taken = new Set(V.filter((o) => o !== v && !o.gone && o.task && o.task.pid === p.id && o.task.spot >= 0).map((o) => o.task.spot));
    const ok = spots.filter((c) => !taken.has(c));
    if (!ok.length) return -1;
    // nearest the door that is free, with a little shuffle
    return ok[ok.length - 1 - Math.floor(R() * Math.min(3, ok.length))];
  }
  function turnAway(v, p, why) {
    v.avoid[p.id] = clock() + (why === 'full' ? 1 : why === 'empty' ? 2 : 4);
    p.turned++; S.today.turned++; S.stats.turned++; S.stats.why[why] = (S.stats.why[why] || 0) + 1;
    v.joy -= 5;
    say(v, why === 'empty' ? 'Nothing on the shelves!' : why === 'closed' ? 'Shut!' : 'No room in here');
    v.task = null; v.path = null; v.wait = 0.2;
  }

  // a visit to a shop: walk to a free spot inside, buy on arrival, feel better on leaving
  function visitTask(v, p) {
    const d = def(p);
    const spots = custSpots(p);
    const spot = claimSpot(p, v, spots.length ? spots : [inCell(p)]);
    if (spot < 0) { v.avoid[p.id] = clock() + 1; return null; }
    return {
      kind: 'visit', pid: p.id, spot, goal: [spot], dur: d.visit, label: 'Off to the ' + d.name.toLowerCase(),
      start(v) {
        if (!P[p.id]) return false;
        S.today.visits++;
        if (!openNow(p)) {
          // what kept the staff away, for the tests and the notice
          const h = d.hours, why = S.t < h[0] || S.t >= h[1] ? 'hours' : p.staff.map((id) => { const o = vById(id); return !o ? 'gone' : o.asleep ? 'asleep' : o.task ? o.task.kind : 'between'; }).join('+');
          S.stats.closedBy[why] = (S.stats.closedBy[why] || 0) + 1;
          turnAway(v, p, 'closed'); return false;
        }
        let g = d.sells.find((s) => (p.stock[s] || 0) > 0);
        if (!g) { turnAway(v, p, 'empty'); return false; }
        p.stock[g]--;
        let paid = d.price;
        const extra = p.kind === 'tearoom' && (p.stock.bread || 0) > 0 ? (p.stock.bread--, true) : false;
        // the grocer and the baker sell a basket: one for now, one for the larder at home
        const h = v.home >= 0 ? P[v.home] : null;
        if ((p.kind === 'grocer' || p.kind === 'bakery') && h && (h.stock.larder || 0) < larderCap(h)) {
          const g2 = d.sells.find((s) => (p.stock[s] || 0) > 0);
          if (g2) { p.stock[g2]--; h.stock.larder = (h.stock.larder || 0) + 1; paid += d.price; }
        }
        p.till += paid; p.takings += paid; S.today.takings += paid;
        p.sold++; S.today.sold[p.kind] = (S.today.sold[p.kind] || 0) + 1; S.stats.sales++;
        this.extra = extra;
        v.thought = p.kind === 'pub' ? 'A pint at the pub' : p.kind === 'tearoom' ? 'Tea' + (extra ? ' and a slice' : '') + ' at the tea room' : 'Buying ' + GOODS[g].name.toLowerCase();
        sfx('till');
        return true;
      },
      done(v) {
        for (const k in d.meets) v.needs[k] = clamp(v.needs[k] + d.meets[k] + (k === 'hunger' && this.extra ? 20 : 0), 0, 100);
        v.joy += 3;
      },
    };
  }
  function staffMeal(v, p) {
    const d = def(p);
    if (!d.meets || !d.meets.hunger || pid[cellOf(v)] !== p.id) return false;
    const g = d.sells.find((s) => (p.stock[s] || 0) > 0);
    if (!g) return false;
    p.stock[g]--; p.till += d.price; p.takings += d.price; S.today.takings += d.price; S.stats.sales++;
    S.today.sold[p.kind] = (S.today.sold[p.kind] || 0) + 1;
    setTask(v, { kind: 'work', pid: p.id, goal: [cellOf(v)], dur: 0.3, duty: true, label: 'A bite behind the counter',
      done(v) { v.needs.hunger = clamp(v.needs.hunger + d.meets.hunger, 0, 100); } });
    return true;
  }
  function homeMealTask(v, h) {
    return {
      kind: 'eat', pid: h.id, goal: [inCell(h)], dur: 0.4, label: 'Home for something to eat',
      start(v) { if ((h.stock.larder || 0) <= 0) { v.avoid[h.id] = clock() + 3; return false; } h.stock.larder--; v.thought = 'Eating at home'; return true; },
      done(v) { v.needs.hunger = clamp(v.needs.hunger + HOME_MEAL, 0, 100); },
    };
  }
  function strollTask(v, spot) {
    return {
      kind: 'stroll', pid: -1, goal: [spot.c], dur: 0.8 + R() * 0.6, label: spot.bench ? 'A sit on the bench' : 'A stroll in the air',
      done(v) {
        v.needs.cheer = clamp(v.needs.cheer + beautyAt(spot.c) * 4 + (spot.bench ? 6 : 0), 0, 100);
        if (spot.bench) v.needs.rest = clamp(v.needs.rest + 5, 0, 100);
      },
    };
  }
  function sleepTask(v) {
    const h = v.home >= 0 ? P[v.home] : null;
    let goal;
    if (h) { const beds = inner(h), i = residents(h).indexOf(v); goal = [beds[(i * 2) % beds.length]]; }
    else {
      // a blanket on the green
      const at = nearestWalkable(GREEN.x - 2 + (v.id % 5) + 0.5, GREEN.y - 1 + ((v.id / 5) | 0) % 3 + 0.5) || v;
      goal = [cellOf(at)];
    }
    return { kind: 'sleep', pid: h ? h.id : -1, goal, dur: 99, label: h ? 'Off home to bed' : 'Sleeping out on the green', start(v) { v.asleep = true; v.thought = h ? 'Asleep' : 'Asleep under the stars'; return true; } };
  }

  // ---------- choosing ----------
  // Every need scores how urgent it is against how far the walk is; the best wins.
  const urg = (v, k) => clamp(1 - v.needs[k] / 100, 0, 1);
  function bestNeed(v) {
    let best = null;
    const now = S.t;
    // starving trumps everything: only food will do
    const starving = v.needs.hunger < 25;
    for (const p of shops()) {
      const d = def(p);
      if (!d.meets || !p.staff.length || (starving && !d.meets.hunger)) continue;
      if ((v.avoid[p.id] || 0) > clock()) continue;
      const o = outside(p), dd = Math.hypot(o.x - v.x, o.y - v.y);
      const eta = now + dd / WALK;
      if (eta < d.hours[0] + 0.5 || eta > d.hours[1] - 0.3) continue;
      let s = 0;
      for (const k in d.meets) s += urg(v, k) ** 2 * d.meets[k] / 50;
      s /= 1 + dd / 30;
      if (!best || s > best.s) best = { s, p };
    }
    // the larder at home, any time
    const h = v.home >= 0 ? P[v.home] : null;
    if (h && (h.stock.larder || 0) > 0 && (v.avoid[h.id] || 0) <= clock()) {
      const o = outside(h), dd = Math.hypot(o.x - v.x, o.y - v.y);
      const s = urg(v, 'hunger') ** 2 * HOME_MEAL / 50 / (1 + dd / 30) * 1.1;
      if (!best || s > best.s) best = { s, home: h };
    }
    // a breath of air for cheer (and a bench, for company now and then)
    if (!starving && urg(v, 'cheer') > 0.25) {
      const spots = niceSpots();
      let bs = null, bv = -1;
      for (const sp of spots) {
        const dd = Math.hypot(cx(sp.c) + 0.5 - v.x, cy(sp.c) + 0.5 - v.y);
        if (dd > 22) continue;
        const val = sp.b / (1 + dd / 20) + R() * 0.3;
        if (val > bv) { bv = val; bs = sp; }
      }
      if (bs) {
        const dd = Math.hypot(cx(bs.c) - v.x, cy(bs.c) - v.y);
        const s = urg(v, 'cheer') ** 2 * (beautyAt(bs.c) * 4 + 6) / 50 / (1 + dd / 30);
        if (!best || s > best.s) best = { s, spot: bs };
      }
    }
    return best;
  }

  function think(v) {
    const t = S.t;
    if (v.leaving) {
      setTask(v, { kind: 'leave', pid: -1, goal: villageEdge(), dur: 0, label: 'Leaving the village', start(v) { v.gone = true; S.stats.left++; return false; } });
      return;
    }
    if (t >= v.bedAt || t < v.wakeAt || v.needs.rest < 8) {
      // supper from the larder before bed, if there is any
      const h = v.home >= 0 ? P[v.home] : null;
      if (h && v.needs.hunger < 45 && (h.stock.larder || 0) > 0 && (v.avoid[h.id] || 0) <= clock()) { setTask(v, homeMealTask(v, h)); return; }
      setTask(v, sleepTask(v)); return;
    }
    const shift = dueAtWork(v);
    // a lunch hour, for anyone whose going would not shut a shop
    const shopStaff = shift && jobP(v) && KINDS[jobP(v).kind].sells;
    const lunch = !shopStaff && t >= LUNCH[0] && t < LUNCH[1] && v.needs.hunger < 70;
    // behind the counter of a food shop, a bite off the shelf (paid for like anyone else)
    if (shopStaff && v.needs.hunger < 45 && staffMeal(v, jobP(v))) return;
    const desperate = v.needs.hunger < 20 || v.needs.rest < 12;
    // the best thing to do; a shop with no room puts itself off for an hour, so try the next
    for (let k = 0; k < 3; k++) {
      const best = bestNeed(v);
      if (!best || best.s <= (shift && !lunch && !desperate ? 0.42 : 0.1)) break;
      const task = best.p ? visitTask(v, best.p) : best.home ? homeMealTask(v, best.home) : strollTask(v, best.spot);
      if (task) { setTask(v, task); return; }
    }
    if (shift && workAI(v)) return;
    // free time: a chat with anyone idling close by, else home or the green
    if (chat(v)) return;
    const h = v.home >= 0 ? P[v.home] : null;
    const anchor = t >= 19 || !h ? HOME_SPOT() : inside(h);
    wander(v, anchor, h && t >= 19 ? 1 : 3);
  }
  const LINES = ['Lovely day for it', 'How’s your mother?', 'Did you hear about…', 'Turned out nice again', 'Kettle’s on', 'Mustn’t grumble'];
  function chat(v) {
    if ((v.lastChat || 0) + CHAT_EVERY > clock() || v.needs.hunger < 25) return false;
    const o = V.find((o) => o !== v && !o.gone && !o.asleep && !o.leaving && o.needs.hunger >= 25 && (o.lastChat || 0) + CHAT_EVERY <= clock()
      && (!o.task || o.task.kind === 'idle' || o.task.kind === 'stroll') && Math.hypot(o.x - v.x, o.y - v.y) < 5);
    if (!o) return false;
    const t = clock();
    for (const [a, b] of [[v, o], [o, v]]) {
      a.lastChat = t;
      a.path = null;
      a.ang = Math.atan2(b.y - a.y, b.x - a.x);
      setTask(a, { kind: 'chat', pid: -1, goal: [cellOf(a)], dur: 0.5, label: 'A chat with ' + b.name, with: b.id,
        done(a) { a.needs.company = clamp(a.needs.company + CHAT, 0, 100); a.joy += 2; } });
    }
    say(v, LINES[(R() * LINES.length) | 0]);
    return true;
  }
  function wander(v, at, r) {
    for (let k = 0; k < 6; k++) {
      const x = Math.round(at.x + (R() * 2 - 1) * r), y = Math.round(at.y + (R() * 2 - 1) * r);
      if (!inb(x, y) || !walkable(idx(x, y))) continue;
      setTask(v, { kind: 'idle', pid: -1, goal: [idx(x, y)], dur: 0.3 + R() * 0.7, label: v.job < 0 ? 'Nothing much to do' : 'Pottering about' });
      return;
    }
    v.wait = 0.3;
  }

  // ---------- work ----------
  function dutyTask(v, p, label, dur, done) {
    const spots = staffSpots(p), i = Math.max(0, p.staff.indexOf(v.id));
    const spot = spots[i % Math.max(1, spots.length)] ?? inCell(p);
    return { kind: 'work', pid: p.id, goal: [spot], dur, label, duty: true, done };
  }
  function workAI(v) {
    const p = jobP(v);
    if (!p) return false;
    switch (p.kind) {
      case 'allotment': {
        const cells = inner(p), plots = p.plots;
        let pick = -1, kind = '';
        let bd = Infinity;
        plots.forEach((pl, i) => {
          const want = pl.st === 3 ? (FARM_GOODS.some((g) => (p.stock[g] || 0) < def(p).cap) ? 'lift' : '') : pl.st < 0 ? 'sow' : '';
          if (!want) return;
          if (V.some((o) => o !== v && o.task && o.task.plot === i && o.task.pid === p.id)) return;
          const d = Math.hypot(cx(cells[i]) - v.x, cy(cells[i]) - v.y) - (want === 'lift' ? 3 : 0);
          if (d < bd) { bd = d; pick = i; kind = want; }
        });
        if (pick < 0) { setTask(v, dutyTask(v, p, 'Weeding', 0.5)); return true; }
        setTask(v, { kind: 'work', pid: p.id, plot: pick, goal: [cells[pick]], dur: kind === 'lift' ? 0.25 : 0.15, duty: true,
          label: kind === 'lift' ? 'Lifting produce' : 'Sowing',
          done() {
            const pl = p.plots[pick];
            if (!pl) return;
            if (kind === 'lift' && pl.st === 3) {
              pl.st = -1; pl.g = 0;
              for (const g of FARM_GOODS) p.stock[g] = Math.min(def(p).cap, (p.stock[g] || 0) + (g === 'veg' ? 2 : 1));
              S.stats.harvests++; sfx('dig');
            }
            else if (kind === 'sow' && pl.st < 0) { pl.st = 0; pl.g = 0; }
          } });
        return true;
      }
      case 'bakery': {
        if ((!p.custom || countObject(p, 'oven') > 0) && (p.stock.flour || 0) > 0 && (p.stock.bread || 0) < def(p).cap - 3) {
          setTask(v, dutyTask(v, p, 'Baking', 0.6, () => {
            if ((p.stock.flour || 0) <= 0) return;
            p.stock.flour--; p.stock.bread = Math.min(def(p).cap, (p.stock.bread || 0) + 3); S.stats.bakes++; sfx('bake');
          }));
          return true;
        }
        setTask(v, dutyTask(v, p, 'Behind the counter', 0.6));
        return true;
      }
      default: {
        setTask(v, dutyTask(v, p, 'Behind the counter', 0.6));
        return true;
      }
    }
  }

  // ---------- moving ----------
  function nearestWalkable(x, y) {
    for (let r = 0; r <= 6; r++) {
      let best = null, bd = Infinity;
      for (let j = (y | 0) - r; j <= (y | 0) + r; j++) for (let i = (x | 0) - r; i <= (x | 0) + r; i++) {
        if (!inb(i, j) || !walkable(idx(i, j))) continue;
        const d = Math.hypot(i + 0.5 - x, j + 0.5 - y);
        if (d < bd) { bd = d; best = { x: i + 0.5, y: j + 0.5 }; }
      }
      if (best) return best;
    }
    return null;
  }
  function reachableNear(v) {
    const seen = pather.flood([cellOf(v)]);
    let best = null, bd = Infinity;
    for (let c = 0; c < N; c++) {
      if (!seen[c] || pid[c] >= 0) continue;
      const d = Math.hypot(cx(c) + 0.5 - v.x, cy(c) + 0.5 - v.y);
      if (d < bd) { bd = d; best = { x: cx(c) + 0.5, y: cy(c) + 0.5 }; }
    }
    return best;
  }
  function followPath(v, dh) {
    const c0 = cellOf(v), g = ground[c0];
    let left = WALK * dh * (g === G.PATH ? PATH_BONUS : 1) * (v.needs.rest < 15 ? 0.75 : 1);
    v.moving = true;
    while (left > 0 && v.path) {
      if (v.pi >= v.path.length) { v.path = null; break; }
      const c = v.path[v.pi];
      if (!walkable(c)) { v.path = null; break; }
      const tx = cx(c) + 0.5, ty = cy(c) + 0.5, dx = tx - v.x, dy = ty - v.y, d = Math.hypot(dx, dy);
      if (d > 0.001) v.ang = Math.atan2(dy, dx);
      if (d <= left) { v.x = tx; v.y = ty; left -= d; v.pi++; }
      else { v.x += dx / d * left; v.y += dy / d * left; left = 0; }
    }
    v.anim += dh * 40;
  }

  // ---------- one villager, one tick ----------
  function updVillager(v, dh) {
    if (v.gone) return;
    const n = v.needs, awake = !v.asleep;
    n.hunger = clamp(n.hunger - dh * (awake ? 3.2 : 1.2), 0, 100);
    if (awake) {
      n.rest = clamp(n.rest - dh * 4, 0, 100);
      n.company = clamp(n.company - dh * 2.2, 0, 100);
      // company from anyone close by, cheer from what is round about
      let near = 0;
      for (const o of V) if (o !== v && !o.gone && !o.asleep && Math.abs(o.x - v.x) < 2.5 && Math.abs(o.y - v.y) < 2.5) near++;
      n.company = clamp(n.company + dh * 1.6 * Math.min(2, near), 0, 100);
      n.cheer = clamp(n.cheer + dh * (beautyAt(cellOf(v)) - 3) * 1.1, 0, 100);
    } else {
      n.rest = clamp(n.rest + dh * (v.home >= 0 ? 10 : 6), 0, 100);
    }
    if (n.hunger < S.today.minHunger) S.today.minHunger = n.hunger;
    if (n.hunger < 10) v.hungryDay = S.day;
    v.joy = v.joy > 0 ? Math.max(0, v.joy - dh * 1.5) : Math.min(0, v.joy + dh * 1.5);
    const target = 0.3 * n.hunger + 0.2 * n.rest + 0.25 * n.company + 0.25 * n.cheer
      + (v.home >= 0 ? 6 : -14) + (v.job >= 0 ? 4 : -4) + TAX[S.tax].mood - OVERDUE_MOOD * overdue() + clamp(v.joy, -20, 20);
    v.mood += (clamp(target, 0, 100) - v.mood) * Math.min(1, dh * 0.25);
    if (v.bubble) { v.bubble.t -= dh * 4; if (v.bubble.t <= 0) v.bubble = null; }

    if (v.asleep) {
      if (S.t >= v.wakeAt && S.t < v.bedAt && (n.rest >= 55 || S.t >= v.wakeAt + 2)) wake(v);
      else return;
    }
    if (v.wait > 0) { v.wait -= dh; v.moving = false; return; }
    const tk = v.task;
    if (!tk) { think(v); return; }
    if (!tk.arrived) {
      if (v.path) { followPath(v, dh); return; }
      v.moving = false;
      const here = cellOf(v);
      if (tk.goal.includes(here)) {
        tk.arrived = true;
        if (tk.start && tk.start(v) === false) { if (v.task === tk) { v.task = null; } return; }
        return;
      }
      if (S.pathBudget <= 0) return;
      S.pathBudget--;
      const p = pather.find(v.x, v.y, tk.goal, { minCost: 1 / PATH_BONUS });
      if (!p) {
        if (tk.cancel) tk.cancel();
        v.task = null; v.wait = 0.4;
        // three failures in a row: they squeeze out through a hedge to where the village can reach
        if (++v.fails >= 3) { const to = reachableNear(v); if (to) { v.x = to.x; v.y = to.y; } v.fails = 0; }
        return;
      }
      v.fails = 0;
      v.path = p; v.pi = 1;
      return;
    }
    v.moving = false;
    // a shift ends, or a need gets the better of the work: put it down
    if (tk.duty && (!dueAtWork(v) || !jobP(v) || jobP(v).id !== tk.pid)) { v.task = null; return; }
    tk.t += dh;
    if (tk.t >= tk.dur) {
      v.task = null;
      if (tk.done) tk.done(v);
    }
  }
  function wake(v) {
    v.asleep = false; v.task = null; v.path = null;
    v.wakeAt = WAKE + R() * 0.7; v.bedAt = BED + R() * 0.8;
  }

  // ---------- the world ----------
  function updWorld(dh) {
    for (const p of P) {
      if (!p || !p.plots) continue;
      for (const pl of p.plots) if (pl.st >= 0 && pl.st < 3) { pl.g += dh; if (pl.g >= 7) { pl.st++; pl.g = 0; } }
    }
  }

  // ---------- the day turning ----------
  function onHour(h) {
    if (h >= 6 && h <= 20) orderUp();
    if (h === 20) dusk();
    if (S.day === SEASON_DAYS && h === JUDGE_HOUR && !S.judged) judge();
    checkWants();
    if (h % 6 === 0) on('save');
  }
  function newDay() {
    S.day++;
    // taxes: rates on what every business took yesterday, council tax on every household
    const T = TAX[S.tax];
    let rates = 0;
    for (const p of P) {
      if (!p || !p.takings) continue;
      const r = Math.min(p.till, Math.round(p.takings * T.rates * 100) / 100);
      p.till -= r; rates += r; p.takings = 0;
    }
    const ct = V.filter((v) => !v.gone && v.home >= 0).length * T.ct;
    S.purse += rates + ct; S.stats.taxes += rates + ct;
    S.lastTax = { rates: Math.round(rates), ct };
    S.yest = S.today; S.today = blankDay();
    for (const v of V) {
      if (v.gone) continue;
      if (v.mood < 20 && !v.leaving) { v.lowDays++; if (v.lowDays >= 2) { v.leaving = true; v.task = null; v.path = null; letGo(v, true); v.home = -1; toast(v.name + ' has had enough and is leaving', 'bad'); } }
      else v.lowDays = 0;
      for (const k in v.avoid) if (v.avoid[k] < clock()) delete v.avoid[k];
    }
    housePeople();
    toast('Taxes in: ' + money(rates) + ' rates, ' + money(ct) + ' council tax', '');
  }
  function villageNeeds() {
    const out = [];
    const hungry = living().filter((v) => v.hungryDay === S.day && !v.leaving);
    if (hungry.length) out.push({ k: 'food', text: hungry.slice(0, 3).map((v) => v.name).join(', ') + (hungry.length > 1 ? ' are' : ' is') + ' went hungry today: keep the shops stocked from the allotments' });
    else if (pop() && avgNeed('hunger') < 40) out.push({ k: 'food', text: 'Food is running short: grow more produce and keep the shops stocked' });
    if (pop() && avgMood() < 50) {
      const worst = ['hunger', 'rest', 'company', 'cheer'].sort((a, b) => avgNeed(a) - avgNeed(b))[0];
      const hint = { hunger: 'they are hungry: more shops, more stock', rest: 'they are tired: beds, and shorter walks', company: 'they are lonely: a tea room, a pub, a bench', cheer: 'they are glum: flowers and benches' }[worst];
      out.push({ k: 'mood', text: 'Folk are in low spirits: ' + hint });
    }
    return out;
  }
  // every evening: what is holding the village back
  function notice() {
    const out = villageNeeds();
    const idle = idlers();
    if (idle.length) {
      const open = P.reduce((m, p) => m + (p ? Math.max(0, openings(p)) : 0), 0);
      out.push({ k: 'idle', text: idle.map((v) => v.name).slice(0, 3).join(', ') + (idle.length > 3 ? ' and more' : '') + (open ? ' could take one of the ' + open + ' jobs going' : ' have no work: build a shop or an allotment') });
    }
    for (const p of P) {
      if (!p || !KINDS[p.kind].jobs) continue;
      if (!p.staff.length) out.push({ k: 'staff', text: 'Nobody works at the ' + KINDS[p.kind].name.toLowerCase() + ': tap it and hire someone' });
      else if (p.broke) out.push({ k: 'till', text: 'The ' + KINDS[p.kind].name.toLowerCase() + '’s till is empty, so it can’t order: top it up from the purse' });
      else if (p.turned >= 3) out.push({ k: 'turned', text: 'The ' + KINDS[p.kind].name.toLowerCase() + ' turned ' + p.turned + ' people away today' });
    }
    const lateW = S.board.filter((b) => S.day - b.since >= OVERDUE_DAYS);
    for (const b of lateW) out.push({ k: 'want', text: 'They are still waiting for: ' + wantDef(b.id).text.toLowerCase() });
    return out;
  }
  function dusk() {
    const n = notice();
    S.notice = n.length ? n : null;
    on('notice', S.notice);
    for (const p of P) if (p) p.turned = 0;
  }
  function judge() {
    const parts = {
      standing: S.standing * 4,
      mood: Math.round(avgMood() * 0.5),
      cheer: Math.round(avgNeed('cheer') * 0.3),
      people: Math.round(pop() * 1.5),
      blooms: Math.min(20, countO(O.FLOWERS) + countO(O.BENCH)),
    };
    const score = Object.values(parts).reduce((a, b) => a + b, 0);
    const rosette = ROSETTES.find(([n]) => score >= n)[1];
    S.judged = { score, rosette, parts, day: S.day };
    on('judged', S.judged);
    sfx('judged');
  }

  // ---------- time ----------
  function tick(dh) {
    while (dh > 0) {
      const d = Math.min(dh, 0.05);
      dh -= d;
      const t0 = S.t;
      S.t += d;
      if (S.beautyDirty) calcBeauty();
      S.pathBudget = 10;
      updWorld(d);
      for (const v of V) updVillager(v, d);
      for (let h = Math.floor(t0) + 1; h <= Math.floor(S.t); h++) {
        if (h === 24) { S.t -= 24; newDay(); onHour(0); break; }
        onHour(h);
      }
    }
  }
  const allAsleep = () => { const l = living(); return l.length > 0 && l.every((v) => v.asleep); };
  // real seconds go in; how many village hours that is depends on the speed
  function step(dt) {
    if (S.paused || !S.started) return;
    let dh = dt * S.speed / SEC_PER_HOUR;
    if (allAsleep()) dh *= NIGHT_SPEED;
    tick(dh);
  }
  function setSpeed(n) { if (n === 0) S.paused = true; else { S.paused = false; S.speed = n; } }

  // ---------- messages ----------
  function toast(text, tone) { on('toast', { text, tone: tone || '' }); }
  function sfx(name) { on('sfx', name); }

  // ---------- new game, save and restore ----------
  function newGame(seed) {
    S.seed = seed >>> 0; S.day = 1; S.t = 8; S.purse = START_PURSE; S.standing = 0; S.tax = 'fair';
    S.board = []; S.doneWants = []; S.nextId = 1;
    S.today = blankDay(); S.yest = blankDay(); S.lastTax = null; S.judged = null; S.notice = null;
    for (const k in S.stats) S.stats[k] = 0;
    S.stats.why = {}; S.stats.closedBy = {};
    genMap(S.seed);
    for (let i = 0; i < 3; i++) {
      const v = makeVillager(NAMES[i], GREEN.x - 1 + i + 0.5, GREEN.y + 0.5);
      v.ang = Math.PI / 2;
    }
    fillBoard();
    S.started = true;
    on('new-game');
  }
  const pack = (arr) => Array.from(arr).map((n) => n.toString(36)).join('');
  const unpack = (s, arr) => { for (let i = 0; i < arr.length; i++) arr[i] = parseInt(s[i] || '0', 36); };
  function serialize() {
    return {
      v: 3,
      S: { seed: S.seed, day: S.day, t: Math.round(S.t * 1e4) / 1e4, purse: S.purse, standing: S.standing, tax: S.tax, speed: S.speed,
        board: S.board, doneWants: S.doneWants, nextId: S.nextId, today: S.today, yest: S.yest,
        lastTax: S.lastTax, judged: S.judged, stats: S.stats },
      ground: pack(ground), obst: pack(obst),
      places: P.map((p) => p && { id: p.id, kind: p.kind, x: p.x, y: p.y, w: p.w, h: p.h, side: p.side, stock: p.stock, till: p.till, takings: p.takings,
        staff: p.staff, plots: p.plots, objects: p.objects, custom: p.custom, costPaid: p.costPaid, broke: p.broke, turned: p.turned, sold: p.sold, built: p.built, restocks: p.restocks || 0 }),
      people: V.map((v) => ({ id: v.id, name: v.name, look: v.look, x: v.x, y: v.y, home: v.home, job: v.job, needs: v.needs, mood: v.mood, joy: v.joy,
        asleep: v.asleep, avoid: v.avoid, lastChat: v.lastChat || 0, hungryDay: v.hungryDay || 0, lowDays: v.lowDays, leaving: v.leaving, gone: v.gone, bedAt: v.bedAt, wakeAt: v.wakeAt })),
    };
  }
  function restore(d) {
    if (!d || (d.v !== 1 && d.v !== 2 && d.v !== 3)) return false;
    Object.assign(S, d.S);
    const savedStats = d.S.stats || {};
    S.stats = {
      why: savedStats.why || {}, closedBy: savedStats.closedBy || {}, left: savedStats.left || 0,
      sales: savedStats.sales || 0, turned: savedStats.turned || 0, restocks: savedStats.restocks || 0,
      bakes: savedStats.bakes || 0, harvests: savedStats.harvests || 0, taxes: savedStats.taxes || 0, grants: savedStats.grants || 0,
    };
    delete S.nextCrate;
    delete S.van;
    S.board = (S.board || []).filter((b) => WANTS.some((w) => w.id === b.id));
    S.doneWants = S.doneWants || [];
    S.started = true; S.paused = false; S.notice = null;
    unpack(d.ground, ground); unpack(d.obst, obst);
    for (let c = 0; c < N; c++) if (ground[c] === LEGACY_LANE) ground[c] = G.GRASS;
    pid.fill(-1); P.length = 0;
    const placeIds = new Map();
    for (let oldId = 0; oldId < d.places.length; oldId++) {
      const q = d.places[oldId];
      if (!q) { placeIds.set(oldId, P.length); P.push(null); continue; }
      if (q.kind === 'depot') { placeIds.set(oldId, -1); continue; }
      const id = P.length;
      const p = Object.assign({ _inner: null, objects: [], custom: false, costPaid: costOf(q.kind, q.w, q.h) }, JSON.parse(JSON.stringify(q)));
      p.id = id;
      placeIds.set(oldId, id);
      P.push(p);
      for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) pid[idx(p.x + i, p.y + j)] = p.id;
    }
    V.length = 0;
    for (const q of d.people) {
      const v = Object.assign({ fails: 0, ang: Math.PI / 2, task: null, path: null, pi: 0, wait: 0, thought: '', moving: false, anim: 0 }, JSON.parse(JSON.stringify(q)));
      v.home = placeIds.has(q.home) ? placeIds.get(q.home) : -1;
      v.job = placeIds.has(q.job) ? placeIds.get(q.job) : -1;
      delete v.carry;
      V.push(v);
    }
    S.beautyDirty = true; S.dirty = true;
    return true;
  }
  function seedDice(n) { let s = n >>> 0; R = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  function text() {
    return JSON.stringify({ day: S.day, t: hhmm(S.t), purse: Math.round(S.purse), standing: S.standing, pop: pop(), mood: Math.round(avgMood()),
      needs: ['hunger', 'rest', 'company', 'cheer'].map((k) => k[0] + Math.round(avgNeed(k))).join(' '),
      places: P.filter(Boolean).map((p) => p.kind + '#' + p.id + (p.staff.length ? '(' + p.staff.length + ')' : '') + JSON.stringify(p.stock)).join(' '),
      board: S.board.map((b) => b.id) });
  }

  return {
    MW, MH, N, GREEN, SEC_PER_HOUR, WAKE, BED, SEASON_DAYS, JUDGE_HOUR, TAX, TAX_ORDER, G, O, DECOR, OBJECTS, GOODS, KINDS, BUILDABLE, SHOPS, WANTS, SIDE_NAMES,
    S, P, V, ground, obst, pid, beauty, beautyAt, calcBeauty,
    idx, inb, cx, cy, hhmm, money, clamp,
    larderCap, def, area, door, outside, inside, inner, isWall, staffSpots, custSpots, bedsOf, stockCap, costOf, jobsOf, countObject, openings, residents, openNow, isGreen,
    walkable, whyNot, build, assignUse, placeObject, objectWhy, removeObject, turnDoor, pave, paveWhy, pathToDoor, decorWhy, placeDecor, clearWhat, clearAt, topUp, setTax, hire, letGo,
    pathNet, pop, living, avgNeed, avgMood, bedsFree, homeless, idlers, wantDef, overdue, unpathed, notice, jobP, onShift, vById, chooseSide,
    step, tick, setSpeed, newGame, serialize, restore, seedDice, text, HOME_SPOT, SKINS, HAIRS, COATS,
  };
}
