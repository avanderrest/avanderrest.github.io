/* Creator Rooms: the town's trades.

   Each trade makes something that someone else then uses, in plain sight:
     baker      bakes a loaf at the oven, sets it on the counter; a townsperson buys it and
                sits down somewhere to eat it.
     farmer     waters a field until its wheat is ripe, harvests a sheaf and carries it to a
                bakery's flour sacks, so the baker can keep baking.
     innkeeper  pours a mug at the barrels and sets it on the bar; a townsperson takes it to a
                tavern table and drinks; the innkeeper collects the empties and rinses them.
     tailor     sews a hat at the table and hangs it on the stand; a townsperson tries it on
                in front of the mirror and keeps it (sim.wearHat saves it).
     bard       plays the lute on the tavern's stage; townsfolk nearby come and dance.
     toymaker   carves a ball or a wooden horse and puts it on the shelf; a child takes it
                out to the street and plays with it.
     gardener   waters the flowerbeds, picks a posy when one is in bloom and walks it over to
                give to someone, who carries it about for a while.
     painter    paints at the easel and hangs the picture in the studio; townsfolk drop by to
                admire it, and after three admirers it is sold and the wall is free again.
     stablehand forks hay into the stable's trough and brushes the horse; the horse eats
                (and townsfolk, children above all, come to pet it). A farmer brings hay when
                the stable runs low.
     builder    puts up a cottage (a Bedroom with an Arch onto the street) on free land beside a
                path, behind a scaffold that rises as they work; then a newcomer moves in, the
                worker a workshop is missing if there is one. This is the only trade that
                changes the build itself, and only when a builder has been placed.
   Every time someone enjoys one of these (and a chef's meal, and a good book) a heart rises
   over them and the town's cheer grows (sim.addCheer), which opens the next trade.

   This is view detail like the chef's plates: the goods are counts on each piece (WeakMaps),
   drawn here, and the people's carrying, eating and dancing live on their view state `s`.
   view.js owns walking and routes; it hands this module what it needs in `ctx`. */

import * as THREE from 'three';
import { PIECES, HATS, STREET, seats, footprint, townLayout, workspots, turn } from './pieces.js';

// ---------- constants ----------
const CAP = { loaves: 6, flour: 8, mugs: 5, hats: 5, toys: 6, art: 3 };
const MAKE_TIME = { bake: 6, pour: 3, sew: 7, water: 4, harvest: 4, play: 14, carve: 6, paint: 9, pick: 3 };
const TOY_TIME = 9;              // a child plays this long with a new toy
const ADMIRE_TIME = 4;
const ADMIRERS = 3;              // a painting is sold after this many people admired it
const POSY_TIME = 18;            // a given posy is carried about this long
const PARCEL_TIME = 20;          // a shop parcel is carried home this long
const BLADE_TIME = 40;           // a guard shows off a new sword this long
const BLADES = 4;                // swords an armoury rack holds
const BUILD_TIME = 18;           // seconds a builder spends on a cottage
const BUILD_COOL = 90;           // seconds before the next one
const TOWN_FULL = 24;            // the builder stops once the town has this many people
const COTTAGE = 'home_bedroom';
const HAY = 6, TROUGH = 4;       // bales in the stable, forkfuls in the trough
const EAT_TROUGH = 9;            // seconds the horse spends on a forkful
const GROOM_TIME = 6, PET_TIME = 4;
const BLOOM_SECONDS = 70;        // a picked flowerbed comes back into bloom
const STEP_TIME = 1.3;           // setting something down or picking it up
const USE_TIME = { loaf: 6, mug: 7 };
const WEAR_TIME = 3;
const GROW_SECONDS = 110;        // a field ripens on its own in this long; water speeds it up
const WATER_BOOST = 0.3;
const FLOUR_TRICKLE = 50;        // seconds between flour carts when no farmer brings any
const USE_CHANCE = 0.4;          // how often an idle townsperson goes to enjoy something
const USE_COOL = [18, 40];       // seconds before the same person goes again
const DANCERS = 3;
const HEART_RISE = 1.6;          // seconds a heart floats up for

export const TRADE_ROLES = new Set(['baker', 'farmer', 'innkeeper', 'tailor', 'bard', 'toymaker', 'gardener', 'painter', 'builder', 'stablehand']);
const TOYS = ['ball', 'horse'];
const ART = [['#7fb7d9', '#57a253', '#f0c23a'], ['#f2c0a0', '#e2544a', '#7c3f2b'], ['#1f3b5a', '#f2f0e6', '#f0c23a'],
  ['#cfe3ef', '#a8794e', '#e17fb0'], ['#57a253', '#2e86c1', '#fffaf0']];
// What each role needs, for the hint when it is played with nothing to work at.
const WHERE = {
  baker: 'A baker bakes at the oven in a Bakery',
  farmer: 'A farmer tends a Field; lay one beside a path that leads to an Arch',
  innkeeper: 'An innkeeper pours at the barrels in a Tavern',
  tailor: 'A tailor sews at the table in a Tailor',
  bard: 'A bard plays on the stage in a Tavern',
  toymaker: 'A toymaker works at the bench in a Toymaker',
  child: 'A child plays with toys from a Toymaker, and loves a loaf',
  gardener: 'A gardener tends Flowers beside a path',
  painter: 'A painter paints at the easel in a Studio',
  builder: 'A builder puts up cottages on free land beside a path',
  stablehand: 'A stablehand looks after the horse in a Stable',
};
// Who moves into a new cottage: the worker a workshop is missing, else a townsperson.
const NEEDS = [['bakery', 'baker'], ['field', 'farmer'], ['tavern', 'innkeeper'], ['tailor_shop', 'tailor'],
  ['toyshop', 'toymaker'], ['studio', 'painter'], ['kitchen', 'chef'], ['home_kitchen', 'chef'],
  ['library', 'librarian'], ['shop', 'merchant'], ['armoury', 'blacksmith'], ['stable', 'stablehand'],
  ['flowers', 'gardener'], ['tavern', 'bard']];

export function createTrades(ctx) {
  const { sim, models, CELL, UPPER } = ctx;
  const goods = new WeakMap();
  const meshes = new WeakMap();
  const town = (t) => sim.pieces.filter((p) => p.t === t);
  const alive = (p) => !!p && sim.pieces.includes(p);
  const floorOf = (p) => p.y || 0;

  function state(p) {
    let g = goods.get(p);
    if (!g) {
      if (p.t === 'bakery') g = { flour: 4, loaves: 0 };
      else if (p.t === 'tavern') g = { mugs: 0, empties: [0, 0] };
      else if (p.t === 'tailor_shop') g = { hats: [] };
      else if (p.t === 'field') g = { grow: 0.35 + Math.random() * 0.5 };
      else if (p.t === 'flowers') g = { grow: 0.5 + Math.random() * 0.5 };
      else if (p.t === 'toyshop') g = { toys: [] };
      else if (p.t === 'studio') g = { art: [] };
      else if (p.t === 'armoury') g = { blades: 0 };
      else if (p.t === 'stable') g = { hay: 4, trough: 1, eat: 0, petted: 0 };
      else g = {};
      goods.set(p, g);
    }
    return g;
  }
  const L = (p) => townLayout(p.t, p.x, p.z, p.r, CELL);

  // ---------- spots ----------
  // A spot is where someone stands (x, z), which way they look (face), and what happens
  // there (act). Keys keep two people from claiming the same one.
  const spot = (p, at, act, extra = {}) => ({
    x: at.x, z: at.z, y: 0, face: at.face || [0, -1], floor: floorOf(p), piece: p,
    trade: true, act, key: `${act}:${p.x},${p.z},${floorOf(p)}${extra.k != null ? ':' + extra.k : ''}`, ...extra,
  });
  function spotsOf(p) {
    const l = lay(p);
    if (!l) return [];
    if (p.t === 'bakery') return [spot(p, l.make, 'bake'), spot(p, l.drop, 'set-loaf'),
      spot(p, l.take, 'buy-loaf'), spot(p, l.sackDrop, 'drop-sheaf')];
    if (p.t === 'tavern') return [spot(p, l.pour, 'pour'), spot(p, l.drop, 'set-mug'),
      spot(p, l.take, 'take-mug'), spot(p, l.pour, 'rinse', { k: 'r' }), spot(p, l.stage, 'play'),
      ...l.tables.map((tb, i) => spot(p, tb.collect, 'collect', { k: i, table: i })),
      ...l.dance.map((d, i) => spot(p, d, 'dance', { k: i }))];
    if (p.t === 'tailor_shop') return [spot(p, l.stool, 'sew', { sit: true }), spot(p, l.drop, 'hang-hat'),
      spot(p, l.drop, 'take-hat', { k: 't' }), spot(p, l.wear, 'wear')];
    if (p.t === 'field') return [spot(p, l.tend, 'tend')];
    if (p.t === 'flowers') return [spot(p, l.tend, 'garden')];
    if (p.t === 'shop') return [spot(p, l.buy, 'buy-goods')];
    if (p.t === 'armoury') return l.take ? [spot(p, l.take, 'take-blade')] : [];
    if (p.t === 'toyshop') return [spot(p, l.make, 'carve'), spot(p, l.drop, 'set-toy'), spot(p, l.drop, 'take-toy', { k: 't' })];
    if (p.t === 'stable') return [spot(p, l.fork, 'fork-hay'), spot(p, l.fork, 'drop-hay', { k: 'h' }),
      spot(p, l.fill, 'fill-trough'), spot(p, l.brush, 'groom'), spot(p, l.pet, 'pet-horse')];
    if (p.t === 'studio') return [spot(p, l.paint, 'paint'), spot(p, l.hang, 'hang-art'),
      ...l.admire.map((d, i) => spot(p, d, 'admire', { k: i }))];
    return [];
  }
  // The merchant's shop (an older room) takes customers too: they stand at the end of its
  // counter, where the merchant hands the goods over.
  const L0 = L;
  const lay = (p) => (p.t === 'shop' ? shopSpot(p) : p.t === 'armoury' ? rackSpot(p) : L0(p));
  // The armoury's rack: the blacksmith's swords wait here for a guard (the guard's own spot).
  function rackSpot(p) {
    const lay0 = sim.layout(floorOf(p));
    const g = workspots(p.t, p.x, p.z, p.r, CELL, lay0).find((w) => w.kind === 'guard');
    const n = (seats(p.t, p.x, p.z, p.r, CELL, lay0)[0] || {}).face || turn(0, -1, p.r);
    const c = footprint(p.t, p.x, p.z, p.r)[0];
    return { rack: { x: (c.x + 0.5) * CELL + n[0] * 1.3, z: (c.z + 0.5) * CELL + n[1] * 1.3 }, n, along: [n[1], -n[0]],
      take: g ? { x: g.x, z: g.z, face: g.face } : null };
  }
  function shopSpot(p) {
    const k = models.shopLayout(p);
    return { buy: { x: k.cx + k.s[0] * 0.75 + k.along[0] * 1.6, z: k.cz + k.s[1] * 0.75 + k.along[1] * 1.6,
      face: [-k.along[0], -k.along[1]] } };
  }
  const hasSpots = (p) => p.t === 'shop' || p.t === 'armoury' || !!townLayout(p.t, 0, 0, 0);
  const allSpots = (act) => sim.pieces.flatMap((p) => (hasSpots(p) ? spotsOf(p) : []))
    .filter((s) => !act || act.includes(s.act));

  // Reachable, unclaimed spots for `a`, nearest first. `ok` filters on the spot.
  function options(a, actors, acts, ok = () => true) {
    const from = [a.s.floor, ...sim.cellOf(a.s.x, a.s.z)], out = [];
    for (const sp of allSpots(acts)) {
      if (!ok(sp) || ctx.keyTaken(actors, a, sp.key)) continue;
      const cells = ctx.route(from, [sp.floor, ...sim.cellOf(sp.x, sp.z)]);
      if (cells) out.push({ spot: sp, cells });
    }
    return out.sort((x, y) => x.cells.length - y.cells.length);
  }
  const go = (a, o) => !!o && ctx.walkTo(a, o.cells, o.spot);

  // ---------- the workers ----------
  // What each trade carries as its own work; anything else in hand is to be enjoyed.
  const OWN = { baker: ['loaf'], farmer: ['sheaf'], innkeeper: ['mug', 'empty'], tailor: ['hat'], bard: [],
    toymaker: TOYS, gardener: ['posy'], painter: ['painting'], builder: [], stablehand: ['hay'] };
  function startWork(a, actors) {
    const s = a.s, t = a.npc.t;
    if (s.carry && !(OWN[t] || []).includes(s.carry)) return startUse(a, actors, true) || drop(a);
    if (t === 'baker') {
      if (s.carry === 'loaf')
        return go(a, options(a, actors, ['set-loaf'], (sp) => state(sp.piece).loaves < CAP.loaves)[0]) || startUse(a, actors, true);
      return go(a, options(a, actors, ['bake'], (sp) => state(sp.piece).flour > 0 && state(sp.piece).loaves < CAP.loaves)[0]);
    }
    if (t === 'farmer') {
      if (s.carry === 'sheaf') {
        // The sheaf goes where it is wanted most: flour for a bakery or hay for a stable.
        const drops = [...options(a, actors, ['drop-sheaf'], (sp) => state(sp.piece).flour < CAP.flour)
          .map((o) => ({ o, need: 1 - state(o.spot.piece).flour / CAP.flour })),
        ...options(a, actors, ['drop-hay'], (sp) => state(sp.piece).hay < HAY)
          .map((o) => ({ o, need: 1 - state(o.spot.piece).hay / HAY }))].sort((x, y) => y.need - x.need);
        const drop = drops[0] && drops[0].o;
        if (drop) return go(a, drop);
        s.carry = null;                       // no bakery wants it: it goes on the compost
      }
      const ripe = options(a, actors, ['tend'], (sp) => state(sp.piece).grow >= 1);
      if (ripe.length) return go(a, { ...ripe[0], spot: { ...ripe[0].spot, task: 'harvest' } });
      const dry = options(a, actors, ['tend'], (sp) => state(sp.piece).grow < 0.92)
        .sort((x, y) => state(x.spot.piece).grow - state(y.spot.piece).grow);
      return go(a, dry[0] && { ...dry[0], spot: { ...dry[0].spot, task: 'water' } });
    }
    if (t === 'innkeeper') {
      if (s.carry === 'mug') return go(a, options(a, actors, ['set-mug'], (sp) => state(sp.piece).mugs < CAP.mugs)[0]) || drop(a);
      if (s.carry === 'empty') return go(a, options(a, actors, ['rinse'])[0]) || drop(a);
      const dirty = options(a, actors, ['collect'], (sp) => state(sp.piece).empties[sp.table] > 0);
      if (dirty.length) return go(a, dirty[0]);
      return go(a, options(a, actors, ['pour'], (sp) => state(sp.piece).mugs < CAP.mugs - 1)[0]);
    }
    if (t === 'tailor') {
      if (s.carry === 'hat') return go(a, options(a, actors, ['hang-hat'], (sp) => state(sp.piece).hats.length < CAP.hats)[0]) || drop(a);
      return go(a, options(a, actors, ['sew'], (sp) => state(sp.piece).hats.length < CAP.hats && !ctx.seatTaken(sp))[0]);
    }
    if (t === 'bard') {
      if (Math.random() < 0.5 && startUse(a, actors, true)) return true;
      return go(a, options(a, actors, ['play'])[0]);
    }
    if (t === 'toymaker') {
      if (TOYS.includes(s.carry)) return go(a, options(a, actors, ['set-toy'], (sp) => state(sp.piece).toys.length < CAP.toys)[0]) || drop(a);
      return go(a, options(a, actors, ['carve'], (sp) => state(sp.piece).toys.length < CAP.toys)[0]);
    }
    if (t === 'painter') {
      if (s.carry === 'painting') return go(a, options(a, actors, ['hang-art'], (sp) => state(sp.piece).art.length < CAP.art)[0]) || drop(a);
      return go(a, options(a, actors, ['paint'], (sp) => state(sp.piece).art.length < CAP.art)[0]);
    }
    if (t === 'stablehand') {
      if (s.carry === 'hay') return go(a, options(a, actors, ['fill-trough'], (sp) => state(sp.piece).trough < TROUGH)[0]) || drop(a);
      const low = options(a, actors, ['fork-hay'], (sp) => state(sp.piece).trough < 2 && state(sp.piece).hay > 0);
      if (low.length) return go(a, low[0]);
      if ((s.groomCool || 0) > 0) return false;
      s.groomCool = 12 + Math.random() * 8;              // a rest between brushings
      return go(a, options(a, actors, ['groom'])[0]);
    }
    if (t === 'builder') {
      if ((s.buildCool || 0) > 0 || sim.npcs.length >= TOWN_FULL || (ctx.canBuild && !ctx.canBuild())) return false;
      const plot = findPlot(a, actors);
      if (!plot) { s.buildCool = 15; return false; }
      return go(a, plot);
    }
    if (t === 'gardener') {
      if (s.carry === 'posy') return giveTo(a, actors) || (s.posyTries = (s.posyTries || 0) + 1, s.posyTries > 4 ? drop(a) : false);
      const ripe = options(a, actors, ['garden'], (sp) => state(sp.piece).grow >= 1);
      if (ripe.length && Math.random() < 0.7) return go(a, { ...ripe[0], spot: { ...ripe[0].spot, task: 'pick' } });
      const dry = options(a, actors, ['garden'], (sp) => state(sp.piece).grow < 0.95)
        .sort((x, y) => state(x.spot.piece).grow - state(y.spot.piece).grow);
      return go(a, dry[0] && { ...dry[0], spot: { ...dry[0].spot, task: 'water' } });
    }
    return false;
  }
  // ---------- the builder ----------
  // Free land for a cottage: a Bedroom that fits there (the usual rules, so never leaning on
  // another kind of building) with one of its cells beside a street cell for its Arch.
  function plotsNear(x0, z0) {
    const L = sim.layout(0), G = ctx.GRID, out = [];
    const street = (x, z) => sim.inPlate(x, z) && L.owner[z * G + x] >= 0 && STREET.has(sim.pieces[L.owner[z * G + x]].t);
    for (let z = 0; z < sim.land; z++) for (let x = 0; x < sim.land; x++) for (let r = 0; r < 4; r++) {
      if (!sim.fits(COTTAGE, x, z, r, 0).ok) continue;
      const cells = footprint(COTTAGE, x, z, r);
      for (const c of cells) for (const [dx, dz] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
        const nx = c.x + dx, nz = c.z + dz;
        if (!street(nx, nz)) continue;
        const arch = dx ? { gx: Math.max(c.x, nx), gz: c.z, r: 0 } : { gx: c.x, gz: Math.max(c.z, nz), r: 1 };
        out.push({ t: COTTAGE, x, z, r, cells, arch, street: [nx, nz], at: c,
          d: Math.hypot(nx - x0, nz - z0) });
      }
    }
    return out.sort((p, q) => p.d - q.d);
  }
  function findPlot(a, actors) {
    const s = a.s, from = [s.floor, ...sim.cellOf(s.x, s.z)];
    for (const site of plotsNear(from[1], from[2]).slice(0, 12)) {
      const key = `build:${site.x},${site.z}`;
      if (ctx.keyTaken(actors, a, key)) continue;
      const cells = ctx.route(from, [0, ...site.street]);
      if (!cells) continue;
      const sx = (site.street[0] + 0.5) * CELL, sz = (site.street[1] + 0.5) * CELL;
      const tx = (site.at.x + 0.5) * CELL, tz = (site.at.z + 0.5) * CELL;
      const d = Math.hypot(tx - sx, tz - sz) || 1, face = [(tx - sx) / d, (tz - sz) / d];
      return { cells, spot: { x: sx + face[0] * 0.9, z: sz + face[1] * 0.9, y: 0, face, floor: 0,
        trade: true, act: 'build', site, key } };
    }
    return null;
  }
  // Put the cottage up: the room, its Arch onto the street, and a newcomer in its chair cell.
  function buildSite(site) {
    if (!site || !sim.fits(site.t, site.x, site.z, site.r, 0).ok) return false;
    if (sim.place(site.t, site.x, site.z, site.r, 0) < 0) return false;
    if (sim.place('arch', site.arch.gx, site.arch.gz, site.arch.r, 0) < 0) { sim.undo(); return false; }
    const have = new Set(sim.npcs.map((n) => n.t));
    const need = NEEDS.find(([piece, role]) => town(piece).length && !have.has(role) && sim.isOpen('npc', role));
    const pool = ['maid', 'guard', 'merchant', ...(sim.isOpen('npc', 'child') ? ['child', 'child'] : [])];
    const who = need ? need[1] : pool[Math.floor(Math.random() * pool.length)];
    const home = site.cells[1] || site.cells[0];
    sim.placeNpc(who, home.x, home.z, 0, 0);
    heartAt((home.x + 0.5) * CELL, (home.z + 0.5) * CELL, 0, 'a new home');
    return true;
  }
  // The scaffold over every cottage being built, rising with the work.
  function sitesSig(actors) {
    return actors.filter((o) => o.s.mode === 'work' && o.s.job === 'build' && o.s.work && o.s.work.site)
      .map((o) => ({ site: o.s.work.site, k: Math.min(1, 1 - o.s.timer / BUILD_TIME) }));
  }
  let siteGroup = null, siteSig = '';
  function syncSites(groups, actors) {
    if (!groups || !groups[0]) return;
    const sites = sitesSig(actors);
    if (ctx.ui.task && ctx.ui.task.act === 'build') sites.push({ site: ctx.ui.task.spot.site, k: 1 - ctx.ui.task.timer / ctx.ui.task.total });
    const sig = sites.map((q) => `${q.site.x},${q.site.z},${q.site.r}:${Math.floor(q.k * 8)}`).join('|');
    if (sig === siteSig && siteGroup && siteGroup.parent === groups[0]) return;
    if (siteGroup && siteGroup.parent) siteGroup.parent.remove(siteGroup);
    siteSig = sig;
    siteGroup = new THREE.Group(); siteGroup.name = 'town-sites';
    for (const { site, k } of sites) {
      const xs = site.cells.map((c) => c.x), zs = site.cells.map((c) => c.z);
      const x0 = Math.min(...xs) * CELL + 0.2, x1 = (Math.max(...xs) + 1) * CELL - 0.2;
      const z0 = Math.min(...zs) * CELL + 0.2, z1 = (Math.max(...zs) + 1) * CELL - 0.2;
      const h = 0.3 + k * 2.6, F = models.FLOOR_T;
      part(siteGroup, GEO.box, '#d8bd84', (x0 + x1) / 2, F, (z0 + z1) / 2, x1 - x0, 0.06, z1 - z0);   // the floor laid first
      for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) part(siteGroup, GEO.box, '#c9a46a', x, F + h / 2, z, 0.14, h, 0.14);
      for (let y = 0.8; y < h; y += 0.9) {
        part(siteGroup, GEO.box, '#a8794e', (x0 + x1) / 2, F + y, z0, x1 - x0, 0.08, 0.1);
        part(siteGroup, GEO.box, '#a8794e', (x0 + x1) / 2, F + y, z1, x1 - x0, 0.08, 0.1);
        part(siteGroup, GEO.box, '#a8794e', x0, F + y, (z0 + z1) / 2, 0.1, 0.08, z1 - z0);
        part(siteGroup, GEO.box, '#a8794e', x1, F + y, (z0 + z1) / 2, 0.1, 0.08, z1 - z0);
      }
      // a pile of planks waiting, shrinking as they go up
      for (let i = 0; i < Math.round((1 - k) * 5); i++)
        part(siteGroup, GEO.box, '#c9a46a', x0 + 0.6, F + 0.06 + i * 0.1, (z0 + z1) / 2, 0.3, 0.08, 1.6);
    }
    groups[0].add(siteGroup);
  }

  // The gardener walks a posy over to someone standing or sitting nearby, who waits for it.
  function giveTo(a, actors) {
    const s = a.s, from = [s.floor, ...sim.cellOf(s.x, s.z)];
    const near = actors.filter((o) => o !== a && o.npc.t !== 'gardener' && (o.s.mode === 'idle' || o.s.mode === 'sit') &&
      !o.s.partner && !o.s.heldBy && !(o.s.posy > 0) && o.s.jobKind !== 'trade')
      .map((o) => ({ o, cells: ctx.route(from, [o.s.floor, ...sim.cellOf(o.s.x, o.s.z)]) }))
      .filter((x) => x.cells && x.cells.length <= 10)
      .sort((x, y) => x.cells.length - y.cells.length);
    const pick = near[0];
    if (!pick) return false;
    const o = pick.o, d = Math.hypot(s.x - o.s.x, s.z - o.s.z) || 1;
    const dx = (s.x - o.s.x) / d, dz = (s.z - o.s.z) / d;
    const at = { x: o.s.x + dx * 0.8, z: o.s.z + dz * 0.8 };
    o.s.heldBy = a.npc; o.s.timer = Math.max(o.s.timer, 6 + pick.cells.length * 2);
    s.posyTries = 0;
    return ctx.walkTo(a, pick.cells, { ...at, y: 0, face: [-dx, -dz], floor: o.s.floor, trade: true, act: 'give',
      target: o.npc, key: 'give:' + Math.random() });
  }
  // A child with a new toy runs out to play: to a street cell a few steps away if there is
  // one, or right where they stand.
  function playOut(a, actors) {
    const s = a.s, from = [s.floor, ...sim.cellOf(s.x, s.z)], out = [];
    for (const p of sim.pieces) {
      if (!['path', 'field', 'flowers'].includes(p.t) || floorOf(p) !== s.floor) continue;
      const c = footprint(p.t, p.x, p.z, p.r)[0], key = `toy:${c.x},${c.z}`;
      if (ctx.keyTaken(actors, a, key)) continue;
      const cells = ctx.route(from, [0, c.x, c.z]);
      if (cells && cells.length <= 8) out.push({ cells, spot: { x: (c.x + 0.5) * CELL + (Math.random() - 0.5), z: (c.z + 0.5) * CELL + (Math.random() - 0.5),
        y: 0, face: [0, 1], floor: 0, trade: true, act: 'play-toy', key } });
    }
    const o = out[Math.floor(Math.random() * out.length)];
    if (o) return go(a, o);
    Object.assign(s, { mode: 'work', job: 'play-toy', jobKind: 'trade', timer: TOY_TIME,
      work: { x: s.x, z: s.z, face: [0, 1], trade: true, act: 'play-toy', key: 'toy:' + Math.random(), floor: s.floor } });
    return true;
  }

  // ---------- the customers ----------
  // Anyone with a free moment may go and enjoy something: a loaf, a mug, a new hat. Whatever
  // is in hand comes first: a loaf or a mug goes to a seat to be eaten or drunk.
  function startUse(a, actors, force = false) {
    const s = a.s;
    if (s.carry === 'loaf' || s.carry === 'mug') return sitWith(a, actors);
    if (s.carry === 'hat' && a.npc.t !== 'tailor') return go(a, options(a, actors, ['wear'])[0]) || drop(a);
    if (TOYS.includes(s.carry) && a.npc.t !== 'toymaker') return playOut(a, actors);
    if (s.carry) return false;
    // A child never needs asking twice when there is a toy on the shelf.
    if (a.npc.t === 'child' && !((s.useCool || 0) > 0) && Math.random() < 0.8) {
      const toys = options(a, actors, ['take-toy'], (sp) => state(sp.piece).toys.length > 0);
      if (toys.length) { s.useCool = USE_COOL[0]; return go(a, toys[0]); }
    }
    if (!force && ((s.useCool || 0) > 0 || Math.random() > USE_CHANCE)) return false;
    const t = a.npc.t, picks = [];
    if (t !== 'baker') picks.push(...options(a, actors, ['buy-loaf'], (sp) => state(sp.piece).loaves > 0));
    if (t !== 'innkeeper') picks.push(...options(a, actors, ['take-mug'], (sp) => state(sp.piece).mugs > 0));
    if (t !== 'tailor' && (a.npc.hat == null || Math.random() < 0.3))
      picks.push(...options(a, actors, ['take-hat'], (sp) => state(sp.piece).hats.length > 0));
    // A child wants a toy above all; anyone may drop in to look at a new painting.
    if (t === 'child') {
      const toys = options(a, actors, ['take-toy'], (sp) => state(sp.piece).toys.length > 0);
      if (toys.length && Math.random() < 0.7) picks.length = 0;
      picks.push(...toys);
    }
    if (t !== 'painter') picks.push(...options(a, actors, ['admire'], (sp) => state(sp.piece).art.length > 0));
    if (t !== 'stablehand') {
      const pets = options(a, actors, ['pet-horse']);
      picks.push(...pets, ...(t === 'child' ? pets : []));        // children love the horse
    }
    if (t === 'guard' && !(s.blade > 0)) {
      const blades = options(a, actors, ['take-blade'], (sp) => state(sp.piece).blades > 0);
      if (blades.length) { s.useCool = USE_COOL[0]; return go(a, blades[0]); }
    }
    if (t !== 'merchant' && !(s.parcel > 0)) picks.push(...options(a, actors, ['buy-goods'], (sp) => ctx.shopState(sp.piece).display > 0));
    if (!picks.length) return false;
    s.useCool = USE_COOL[0] + Math.random() * (USE_COOL[1] - USE_COOL[0]);
    return go(a, picks[Math.floor(Math.random() * picks.length)]);
  }
  // Take a loaf or a mug to a free seat: a mug stays in its tavern, a loaf goes anywhere a
  // chair is free (a tavern stool, a hall bench, a kitchen stool), nearest first.
  function sitWith(a, actors) {
    const s = a.s, from = [s.floor, ...sim.cellOf(s.x, s.z)], out = [];
    for (const p of sim.pieces) {
      if (PIECES[p.t].edge || PIECES[p.t].deco) continue;
      if (s.carry === 'mug' && p.t !== 'tavern') continue;
      const floor = floorOf(p), lay = sim.layout(floor);
      for (const raw of seats(p.t, p.x, p.z, p.r, CELL, lay)) {
        if (raw.kind === 'bed' || raw.kind === 'throne') continue;
        const seat = { ...raw, floor, piece: p };
        if (ctx.seatTaken(seat)) continue;
        const cells = ctx.route(from, [floor, ...sim.cellOf(seat.x, seat.z)]);
        if (cells) out.push({ seat, cells });
      }
    }
    out.sort((x, y) => x.cells.length - y.cells.length);
    const best = out[0];
    if (best) return ctx.sitAt(a, best.cells, best.seat);
    // Nowhere to sit: enjoy it standing where they are.
    Object.assign(s, { mode: 'work', job: s.carry === 'mug' ? 'drink' : 'eat', jobKind: 'trade',
      timer: USE_TIME[s.carry] || 5, work: { x: s.x, z: s.z, face: [Math.sin(-s.yaw) || 0, -Math.cos(s.yaw) || -1],
        trade: true, act: 'use-standing', key: 'stand:' + Math.random(), floor: s.floor } });
    return true;
  }
  // While seated with a loaf or a mug: eat or drink it, then a heart; a mug is left empty on
  // the nearest tavern table for the innkeeper. Returns true to keep the person sitting.
  function sitTick(a, dt) {
    const s = a.s;
    // A tailor sews seated: the view's sit branch runs no work timer, so it is run here.
    if (s.jobKind === 'trade' && s.job === 'sew') {
      s.timer -= dt;
      if (s.timer <= 0) finish(a);
      return true;
    }
    if (s.carry !== 'loaf' && s.carry !== 'mug') return false;
    if (s.using == null) s.using = USE_TIME[s.carry];
    s.job = s.carry === 'mug' ? 'drink' : 'eat';
    s.using -= dt;
    if (s.using > 0) return true;
    finishUse(a, s.seat && s.seat.piece);
    return false;
  }
  function finishUse(a, piece) {
    const s = a.s, what = s.carry;
    if (what === 'mug') {
      const tav = piece && piece.t === 'tavern' && alive(piece) ? piece
        : town('tavern').find((p) => floorOf(p) === s.floor) || town('tavern')[0];
      if (tav) state(tav).empties[nearestTable(tav, s)]++;
    }
    s.carry = null; s.using = null; s.job = null;
    heart(a, what === 'mug' ? 'a mug of ale' : 'fresh bread');
  }
  function nearestTable(tav, s) {
    const l = L(tav);
    return l.tables.map((tb, i) => ({ i, d: Math.hypot(tb.x - s.x, tb.z - s.z) }))
      .sort((x, y) => x.d - y.d)[0].i;
  }
  // Drop whatever is in hand (night, a lost room): a full mug back to its bar, the rest gone.
  function drop(a) {
    const s = a.s, w = s.work;
    // A job cut short (night, being played) gives back what it took on arrival.
    if (w && w.trade && w.piece && alive(w.piece) && (s.mode === 'work' || s.mode === 'sit')) {
      const g = state(w.piece);
      if (w.act === 'bake') g.flour = Math.min(CAP.flour, g.flour + 1);
      if (w.act === 'fork-hay' && s.carry !== 'hay') g.hay = Math.min(HAY, g.hay + 1);
      if (w.act === 'take-blade') g.blades = Math.min(BLADES, g.blades + 1);
      if (w.act === 'buy-goods') ctx.shopState(w.piece).display++;
    }
    const back = (t, fn) => { const p = town(t)[0]; if (p) fn(state(p)); };
    if (s.carry === 'hat' && s.carryHat != null) back('tailor_shop', (g) => { if (g.hats.length < CAP.hats) g.hats.push(s.carryHat); });
    if (s.carry === 'painting') back('studio', (g) => { if (g.art.length < CAP.art) g.art.push({ look: s.artPick || 0, seen: 0 }); });
    if (s.carry === 'sheaf') back('bakery', (g) => { g.flour = Math.min(CAP.flour, g.flour + 2); });
    if (s.carry === 'mug') { const tav = town('tavern')[0]; if (tav) state(tav).mugs = Math.min(CAP.mugs, state(tav).mugs + 1); }
    if (s.carry === 'hay') { const b = town('stable')[0]; if (b) state(b).hay = Math.min(HAY, state(b).hay + 1); }
    if (s.carry === 'loaf') { const b = town('bakery')[0]; if (b) state(b).loaves = Math.min(CAP.loaves, state(b).loaves + 1); }
    if (TOYS.includes(s.carry)) { const b = town('toyshop')[0]; if (b && state(b).toys.length < CAP.toys) state(b).toys.push(s.carry); }
    s.carry = null; s.carryHat = null; s.using = null;
    return false;
  }

  // ---------- arriving at a spot, and finishing there ----------
  function begin(a, sp) {
    const s = a.s, g = sp.piece && alive(sp.piece) ? state(sp.piece) : null;
    const idle = () => { Object.assign(s, { mode: 'idle', timer: 0.4 + Math.random(), work: null, job: null, jobKind: null }); };
    if (sp.act === 'build') {
      if (!sim.fits(sp.site.t, sp.site.x, sp.site.z, sp.site.r, 0).ok) return idle();
      Object.assign(s, { mode: 'work', job: 'build', jobKind: 'trade', timer: BUILD_TIME, work: sp,
        cell: sim.cellOf(sp.x, sp.z), floor: 0, workGoal: null, seatGoal: null, intent: null, jobCool: 1 });
      return;
    }
    if (sp.act === 'give' || sp.act === 'play-toy') {
      // Not at a piece: a person to hand a posy to, or a patch of street to play on.
      const target = sp.act === 'give' ? ctx.actors().find((o) => o.npc === sp.target) : null;
      if (sp.act === 'give' && (!target || Math.hypot(target.s.x - s.x, target.s.z - s.z) > 2.2)) {
        if (target && target.s.heldBy === a.npc) target.s.heldBy = null;
        return idle();
      }
      Object.assign(s, { mode: 'work', job: sp.act, jobKind: 'trade', timer: sp.act === 'give' ? STEP_TIME : TOY_TIME, work: sp,
        cell: sim.cellOf(sp.x, sp.z), floor: sp.floor, workGoal: null, seatGoal: null, intent: null, jobCool: 0.5 });
      if (target) target.s.timer = Math.max(target.s.timer, 3);
      return;
    }
    if (!g) return idle();
    let job = sp.act, time = STEP_TIME;
    switch (sp.act) {
      case 'bake': if (g.flour <= 0) return idle(); g.flour--; time = MAKE_TIME.bake; break;
      case 'pour': time = MAKE_TIME.pour; break;
      case 'sew': time = MAKE_TIME.sew; break;
      case 'tend': job = sp.task === 'harvest' ? 'harvest' : 'water'; time = MAKE_TIME[job]; break;
      case 'play': time = MAKE_TIME.play; break;
      case 'buy-loaf': if (g.loaves <= 0) return idle(); g.loaves--; s.carry = 'loaf'; break;
      case 'take-mug': if (g.mugs <= 0) return idle(); g.mugs--; s.carry = 'mug'; break;
      case 'take-hat': if (!g.hats.length) return idle(); s.carryHat = g.hats.shift(); s.carry = 'hat'; break;
      case 'collect': if (!(g.empties[sp.table] > 0)) return idle(); g.empties[sp.table]--; s.carry = 'empty'; break;
      case 'wear': time = WEAR_TIME; break;
      case 'dance': time = Math.max(4, (sp.until || 8)); break;
      case 'carve': time = MAKE_TIME.carve; break;
      case 'paint': time = MAKE_TIME.paint; break;
      case 'garden': job = sp.task === 'pick' ? 'pick' : 'water'; time = MAKE_TIME[job === 'pick' ? 'pick' : 'water']; break;
      case 'take-toy': if (!g.toys.length) return idle(); s.carry = g.toys.shift(); break;
      case 'admire': if (!g.art.length) return idle(); time = ADMIRE_TIME; break;
      case 'buy-goods': if (!(ctx.shopState(sp.piece).display > 0)) return idle(); ctx.shopState(sp.piece).display--; time = 2; break;
      case 'build': if (!sim.fits(sp.site.t, sp.site.x, sp.site.z, sp.site.r, 0).ok) return idle(); time = BUILD_TIME; break;
      case 'take-blade': if (!(g.blades > 0)) return idle(); g.blades--; time = 2; break;
      case 'fork-hay': if (!(g.hay > 0)) return idle(); g.hay--; time = 2.5; break;
      case 'fill-trough': time = 2; break;
      case 'groom': time = GROOM_TIME; break;
      case 'pet-horse': time = PET_TIME; break;
      default: break;
    }
    Object.assign(s, {
      mode: sp.sit ? 'sit' : 'work', job, jobKind: 'trade', timer: time, work: sp,
      seat: sp.sit ? sp : null, sitDir: sp.sit ? sp.face : null,
      cell: sim.cellOf(sp.x, sp.z), floor: sp.floor, workGoal: null, seatGoal: null, intent: null,
      jobCool: sp.act === 'play' || sp.act === 'sew' ? 4 + Math.random() * 4 : 0.3,
    });
  }
  // Called by the view when the work timer runs out (and for a seated sewer, by tick()).
  function finish(a) {
    const s = a.s, sp = s.work, g = sp && sp.piece && alive(sp.piece) ? state(sp.piece) : null;
    if (sp && g) switch (sp.act) {
      case 'bake': s.carry = 'loaf'; break;
      case 'set-loaf': if (s.carry === 'loaf') { g.loaves = Math.min(CAP.loaves, g.loaves + 1); s.carry = null; } break;
      case 'drop-sheaf': if (s.carry === 'sheaf') { g.flour = Math.min(CAP.flour, g.flour + 2); s.carry = null; } break;
      case 'pour': s.carry = 'mug'; break;
      case 'set-mug': if (s.carry === 'mug') { g.mugs = Math.min(CAP.mugs, g.mugs + 1); s.carry = null; } break;
      case 'rinse': if (s.carry === 'empty') s.carry = null; break;
      case 'sew': s.carry = 'hat'; s.carryHat = Math.floor(Math.random() * HATS.length); break;
      case 'hang-hat': if (s.carry === 'hat') { g.hats.push(s.carryHat); s.carry = null; s.carryHat = null; } break;
      case 'tend':
        if (s.job === 'harvest' && g.grow >= 1) { g.grow = 0; s.carry = 'sheaf'; }
        else g.grow = Math.min(1, g.grow + WATER_BOOST);
        break;
      case 'wear':
        if (s.carry === 'hat') { sim.wearHat(a.npc, s.carryHat); s.carry = null; s.carryHat = null; heart(a, 'a new hat'); ctx.persist(); }
        break;
      case 'dance': heart(a, 'a dance'); break;
      case 'carve': s.carry = TOYS[Math.floor(Math.random() * TOYS.length)]; break;
      case 'set-toy': if (TOYS.includes(s.carry)) { g.toys.push(s.carry); s.carry = null; } break;
      case 'paint': s.carry = 'painting'; s.artPick = Math.floor(Math.random() * ART.length); break;
      case 'hang-art': if (s.carry === 'painting') { g.art.push({ look: s.artPick || 0, seen: 0 }); s.carry = null; } break;
      case 'admire':
        if (g.art.length) {
          heart(a, 'a lovely painting');
          if (++g.art[0].seen >= ADMIRERS) g.art.shift();    // sold: the wall is free for the next
        }
        break;
      case 'garden':
        if (s.job === 'pick' && g.grow >= 1) { g.grow = 0; s.carry = 'posy'; }
        else g.grow = Math.min(1, g.grow + WATER_BOOST);
        break;
      case 'fork-hay': s.carry = 'hay'; break;
      case 'drop-hay': if (s.carry === 'sheaf') { g.hay = Math.min(HAY, g.hay + 2); s.carry = null; } break;
      case 'fill-trough': if (s.carry === 'hay') { g.trough = Math.min(TROUGH, g.trough + 2); s.carry = null; } break;
      case 'groom': horseHeart(sp.piece, 'a good brushing'); break;
      case 'pet-horse': g.petted = 2; heart(a, 'a friendly horse'); break;
      default: break;
    }
    if (sp && sp.act === 'give') {
      const o = ctx.actors().find((x) => x.npc === sp.target);
      if (o && s.carry === 'posy') { o.s.posy = POSY_TIME; s.carry = null; heart(o, 'a posy of flowers'); }
      if (o && o.s.heldBy === a.npc) o.s.heldBy = null;
    }
    if (sp && sp.act === 'play-toy' && TOYS.includes(s.carry)) { s.carry = null; heart(a, 'a new toy'); }
    if (sp && sp.act === 'buy-goods') { s.parcel = PARCEL_TIME; heart(a, 'a bargain at the shop'); }
    if (sp && sp.act === 'take-blade') { s.blade = BLADE_TIME; heart(a, 'a fine new sword'); }
    if (sp && sp.act === 'build') { buildSite(sp.site); s.buildCool = BUILD_COOL; }
    if (sp && sp.act === 'use-standing' && s.carry) finishUse(a, null);
    Object.assign(s, { mode: 'idle', timer: 0.3 + Math.random() * 0.6, work: null, job: null, jobKind: null,
      seat: null, sitDir: null, intent: null });
    // Something just made goes straight on its way.
    if (s.carry && (TRADE_ROLES.has(a.npc.t) || s.carry === 'loaf' || s.carry === 'mug' || s.carry === 'hat')) s.timer = 0.1;
  }
  const urgent = (a) => !!a.s.carry;

  // ---------- the bard's dancers ----------
  // While a bard plays, idle townsfolk nearby come over and dance until the tune ends.
  function recruitDancers(actors) {
    for (const bard of actors) {
      const s = bard.s;
      if (s.job !== 'play' || s.mode !== 'work' || !s.work) continue;
      callDancers(actors, s.work.piece, s.timer, bard);
    }
  }
  function callDancers(actors, piece, left, bard = null) {
    if (!piece || left < 4) return;
    const busy = actors.filter((o) => o.s.work && o.s.work.act === 'dance' && o.s.work.piece === piece ||
      o.s.workGoal && o.s.workGoal.act === 'dance' && o.s.workGoal.piece === piece).length;
    if (busy >= DANCERS) return;
    const free = actors.filter((o) => o !== bard && o.s.mode === 'idle' && !o.s.carry && !o.s.partner &&
      !o.s.heldBy && o.s.floor === floorOf(piece) && !ctx.isNight());
    for (const o of free.slice(0, DANCERS - busy)) {
      const opts = options(o, actors, ['dance'], (sp) => sp.piece === piece).filter((x) => x.cells.length <= 8);
      if (opts[0]) go(o, { ...opts[0], spot: { ...opts[0].spot, until: left - opts[0].cells.length * 2 } });
    }
  }
  const playing = (actors) => actors.some((o) => o.s.job === 'play' && o.s.mode === 'work') ||
    (ctx.ui.task && ctx.ui.task.act === 'play');

  // ---------- the clock: fields grow, flour trickles in, hearts float ----------
  let flourTimer = FLOUR_TRICKLE, danceTimer = 1, clock = 0;
  const horses = new WeakMap();
  function horseHeart(st, why) {
    const l = L(st);
    if (l) heartAt(l.horse.x, l.horse.z, floorOf(st), why);
  }
  function tick(dt, actors) {
    for (const f of town('field')) { const g = state(f); g.grow = Math.min(1, g.grow + dt / GROW_SECONDS); }
    for (const f of town('flowers')) { const g = state(f); g.grow = Math.min(1, g.grow + dt / BLOOM_SECONDS); }
    const hero = ctx.hero && ctx.hero();
    for (const q of [...ctx.actors().map((a) => a.s), ...(hero ? [hero] : [])]) {
      if (q.posy > 0) q.posy = Math.max(0, q.posy - dt);
      if (q.parcel > 0) q.parcel = Math.max(0, q.parcel - dt);
      if (q.blade > 0) q.blade = Math.max(0, q.blade - dt);
      if (q.buildCool > 0) q.buildCool = Math.max(0, q.buildCool - dt);
      if (q.groomCool > 0) q.groomCool = Math.max(0, q.groomCool - dt);
    }
    flourTimer -= dt;
    if (flourTimer <= 0) {
      flourTimer = FLOUR_TRICKLE;
      for (const b of town('bakery')) { const g = state(b); if (g.flour < 3) g.flour++; }
      for (const b of town('stable')) { const g = state(b); if (g.hay < 2) g.hay++; }
    }
    // A horse with hay in its trough eats it, a forkful at a time, and is happy for it.
    clock += dt;
    for (const st of town('stable')) {
      const g = state(st);
      g.petted = Math.max(0, g.petted - dt);
      if (g.eat > 0) { g.eat -= dt; if (g.eat <= 0) { g.trough = Math.max(0, g.trough - 1); horseHeart(st, 'a full trough'); } }
      else if (g.trough > 0 && Math.random() < dt / 6) g.eat = EAT_TROUGH;
      const hm = horses.get(st);
      if (hm) {
        const u = hm.horse.userData;
        u.neck.rotation.x = g.eat > 0 ? 0.85 + Math.sin(clock * 4) * 0.08 : g.petted > 0 ? -0.15 + Math.sin(clock * 3) * 0.05 : Math.sin(clock * 0.7) * 0.08;
        u.tail.rotation.z = Math.sin(clock * (g.petted > 0 ? 6 : 2.5)) * 0.35;
      }
    }
    for (const a of actors) a.s.useCool = Math.max(0, (a.s.useCool || 0) - dt);
    // Calling dancers walks routes, so it is done once a second rather than every frame.
    danceTimer -= dt;
    if (danceTimer <= 0) {
      danceTimer = 1;
      recruitDancers(actors);
      if (ctx.ui.task && ctx.ui.task.act === 'play') callDancers(actors, ctx.ui.task.spot.piece, ctx.ui.task.timer);
    }
    floatHearts(dt);
  }

  // ---------- hearts ----------
  let heartTex = null;
  const hearts = [];
  function heartTexture() {
    if (heartTex) return heartTex;
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = '#e8456b'; g.strokeStyle = '#fff'; g.lineWidth = 5;
    g.beginPath();
    g.moveTo(32, 54); g.bezierCurveTo(4, 36, 6, 10, 22, 10); g.bezierCurveTo(28, 10, 32, 16, 32, 20);
    g.bezierCurveTo(32, 16, 36, 10, 42, 10); g.bezierCurveTo(58, 10, 60, 36, 32, 54); g.closePath();
    g.stroke(); g.fill();
    heartTex = new THREE.CanvasTexture(c);
    return heartTex;
  }
  function heartAt(x, z, floor, why = '') {
    sim.addCheer(1, why);
    if (typeof document === 'undefined' || !ctx.world) return;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: heartTexture(), transparent: true, depthTest: false }));
    sprite.scale.set(0.7, 0.7, 0.7);
    sprite.renderOrder = 10;
    const y = models.FLOOR_T + (floor || 0) * UPPER + 2.3;
    sprite.position.set(x, y, z);
    sprite.userData = { t: 0, y };
    ctx.world.add(sprite);
    hearts.push(sprite);
    ctx.sfx('pop');
  }
  function heart(a, why) { heartAt(a.s.x, a.s.z, a.s.floor, why); }
  function floatHearts(dt) {
    for (let i = hearts.length - 1; i >= 0; i--) {
      const h = hearts[i], u = h.userData;
      u.t += dt;
      h.position.y = u.y + u.t * 0.8;
      h.material.opacity = Math.max(0, 1 - u.t / HEART_RISE);
      if (u.t >= HEART_RISE) { h.parent && h.parent.remove(h); h.material.dispose(); hearts.splice(i, 1); }
    }
  }

  // ---------- poses ----------
  const ITEM = { loaf: 'loaf', sheaf: 'sheaf', mug: 'mug', empty: 'empty', hat: 'hat', ball: 'ball', horse: 'horse',
    posy: 'posy', painting: 'painting' };
  const TOOL = { water: 'can', play: 'lute', paint: 'brush', groom: 'currycomb' };
  ITEM.hay = 'fork';
  function showHeld(u, s, job) {
    if (!u.held) return;
    const show = s.carry && ITEM[s.carry] ? ITEM[s.carry] : TOOL[job] || (s.parcel > 0 ? 'parcel' : s.blade > 0 ? 'blade' : null);
    for (const k in u.held) u.held[k].visible = k === show;
    if (u.posy) u.posy.visible = s.posy > 0;
    if (u.held.ball) u.held.ball.position.y = job === 'play-toy' ? -0.5 - Math.abs(Math.sin((s.time || 0) * 5)) * 0.4 : -0.5;
    if (show === 'hat' && s.carryHat != null && u.heldHat !== s.carryHat) {
      models.setHatColour(u.held.hat, s.carryHat); u.heldHat = s.carryHat;
    }
    // A loaf or a mug shrinks a little as it is enjoyed.
    if (show === 'loaf') u.held.loaf.scale.setScalar(s.using != null ? 0.45 + 0.55 * Math.max(0, s.using / USE_TIME.loaf) : 1);
  }
  function showHat(u, npc) {
    if (!u.hat) return;
    u.hat.visible = npc && npc.hat != null;
    if (u.hat.visible && u.hatShown !== npc.hat) { models.setHatColour(u.hat, npc.hat); u.hatShown = npc.hat; }
  }
  function gesture(u, job, time, s = null) {
    const arm = u.arms, w = (x) => Math.sin(time * x);
    if (!job || !arm) return;
    if (job === 'bake') { arm[0].rotation.x = 1.2 - w(5) * 0.35; arm[1].rotation.x = 1.2 + w(5) * 0.35; u.body.rotation.x = -0.15; }
    else if (job === 'pour' || job === 'rinse') { arm[0].rotation.x = 1.0; arm[1].rotation.x = 0.7 + w(3) * 0.1; if (u.head) u.head.rotation.x = 0.25; }
    else if (job === 'sew') { arm[0].rotation.x = 1.0 + w(9) * 0.25; arm[1].rotation.x = 0.95; if (u.head) u.head.rotation.x = 0.3; }
    else if (job === 'water') { arm[0].rotation.x = 1.0; arm[0].rotation.z = 0.3 + w(2) * 0.1; u.body.rotation.x = -0.15; }
    else if (job === 'harvest') { u.body.rotation.x = -0.45; arm[0].rotation.x = 1.3 + w(6) * 0.4; arm[1].rotation.x = 1.3 - w(6) * 0.4; }
    else if (job === 'play') {
      arm[0].rotation.x = 0.9; arm[1].rotation.x = 0.8 + w(14) * 0.15; arm[1].rotation.z = -0.4;
      u.body.rotation.z = w(2.5) * 0.08; if (u.head) u.head.rotation.z = w(2.5) * 0.12;
    } else if (job === 'dance') {
      u.body.rotation.y = time * 3.2;
      u.body.position.y += Math.abs(w(6)) * 0.12;
      arm[0].rotation.z = 2.3 + w(6) * 0.3; arm[1].rotation.z = -2.3 - w(6) * 0.3;
      arm[0].rotation.x = 0; arm[1].rotation.x = 0;
    } else if (job === 'eat' || job === 'drink') {
      const sip = (Math.sin(time * 2.2) + 1) / 2;
      arm[0].rotation.x = 1.4 + sip * 1.1; if (u.head) u.head.rotation.x = -0.1 * sip;
    } else if (job === 'wear') {
      arm[0].rotation.x = 2.7; arm[1].rotation.x = 2.7; arm[0].rotation.z = 0.3; arm[1].rotation.z = -0.3;
      if (u.head) u.head.rotation.z = w(3) * 0.1;
      if (s && s.carry !== 'hat' && u.held) u.held.hat.visible = false;
    } else if (job === 'carve') {
      arm[0].rotation.x = 1.1 - w(7) * 0.35; arm[1].rotation.x = 0.9; if (u.head) u.head.rotation.x = 0.25;
    } else if (job === 'paint') {
      arm[0].rotation.x = 1.4 + w(3) * 0.15; arm[0].rotation.z = Math.cos(time * 3) * 0.15; arm[1].rotation.x = 0.4;
      if (u.head) u.head.rotation.z = w(0.8) * 0.1;
    } else if (job === 'admire') {
      arm[0].rotation.x = -0.35; arm[1].rotation.x = -0.35;      // hands behind the back
      if (u.head) { u.head.rotation.z = 0.15 + w(0.7) * 0.08; u.head.rotation.x = -0.1; }
    } else if (job === 'pick') {
      u.body.rotation.x = -0.5; arm[0].rotation.x = 1.5 + w(4) * 0.2; arm[1].rotation.x = 1.3;
    } else if (job === 'play-toy') {
      const hop = Math.abs(w(5));
      u.body.position.y += hop * 0.15;
      arm[0].rotation.x = 0.4 + hop * 1.0; arm[1].rotation.x = 0.4 + hop * 0.8;
    } else if (job === 'groom') {
      arm[0].rotation.x = 1.3 + w(4) * 0.25; arm[0].rotation.z = Math.cos(time * 4) * 0.2; arm[1].rotation.x = 1.0;
    } else if (job === 'pet-horse') {
      arm[0].rotation.x = 1.7 + w(2.5) * 0.12; if (u.head) u.head.rotation.z = 0.12;
    } else if (job === 'fork-hay' || job === 'fill-trough' || job === 'drop-hay') {
      u.body.rotation.x = -0.25 - Math.abs(w(3)) * 0.2; arm[0].rotation.x = 1.2; arm[1].rotation.x = 1.0;
    } else if (job === 'build') {
      arm[0].rotation.x = 1.6 - Math.abs(w(6)) * 0.9; arm[1].rotation.x = 1.0; u.body.rotation.x = -0.1;
    } else if (job === 'give') {
      arm[0].rotation.x = 1.5; arm[1].rotation.x = 0.3;
    } else if (['set-loaf', 'set-mug', 'hang-hat', 'drop-sheaf', 'buy-loaf', 'take-mug', 'take-hat', 'collect',
      'set-toy', 'take-toy', 'hang-art', 'buy-goods', 'take-blade'].includes(job)) {
      arm[0].rotation.x = 1.3 - w(4) * 0.1; arm[1].rotation.x = 0.9;
    }
  }
  function pose(a) {
    const u = a.obj.userData, s = a.s;
    if (!u || !u.body) return;
    showHat(u, a.npc);
    const job = (s.mode === 'work' || s.mode === 'sit') && (s.jobKind === 'trade' || s.job === 'eat' || s.job === 'drink') ? s.job : null;
    showHeld(u, s, job);
    gesture(u, job, s.time, s);
    if (s.carry && !job) u.arms[0].rotation.x = Math.max(u.arms[0].rotation.x, 0.6);   // carried before them
  }

  // ---------- the goods on show ----------
  const GEO = { box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 10) };
  const MAT = {};
  const matOf = (c) => MAT[c] || (MAT[c] = new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, flatShading: true }));
  function part(g, geo, c, x, y, z, sx, sy, sz) {
    const m = new THREE.Mesh(geo, matOf(c));
    m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; g.add(m);
    return m;
  }
  function drawGoods(p) {
    const g = state(p), l = lay(p), out = new THREE.Group(), F = models.FLOOR_T;
    const n = l.n, a = l.along, row = (at, k, dn = 0) => [at.x + a[0] * k + n[0] * dn, at.z + a[1] * k + n[1] * dn];
    if (p.t === 'bakery') {
      for (let i = 0; i < g.loaves; i++) {
        const [x, z] = row(l.counter, (i - (CAP.loaves - 1) / 2) * 0.42);
        part(out, GEO.box, '#c98a4b', x, F + 1.14, z, Math.abs(a[0]) * 0.34 + Math.abs(n[0]) * 0.2, 0.16, Math.abs(a[1]) * 0.34 + Math.abs(n[1]) * 0.2);
      }
      for (let i = 0; i < g.flour; i++) {
        const [x, z] = row(l.sacks, 0, (i % 4 - 1.5) * 0.55);
        part(out, GEO.box, '#efe6cf', x, F + 0.22 + Math.floor(i / 4) * 0.42, z, 0.42, 0.42, 0.42);
      }
    } else if (p.t === 'tavern') {
      for (let i = 0; i < g.mugs; i++) {
        const [x, z] = row(l.bar, (i - 2) * 0.45);
        part(out, GEO.cyl, '#b9a27a', x, F + 1.27, z, 0.16, 0.2, 0.16);
        part(out, GEO.cyl, '#fff6dc', x, F + 1.38, z, 0.15, 0.04, 0.15);
      }
      l.tables.forEach((tb, ti) => {
        for (let i = 0; i < g.empties[ti]; i++)
          part(out, GEO.cyl, '#9c8866', tb.x + (i % 3 - 1) * 0.25, F + 0.88, tb.z + (Math.floor(i / 3) - 0.5) * 0.25, 0.15, 0.18, 0.15);
      });
    } else if (p.t === 'tailor_shop') {
      g.hats.forEach((h, i) => {
        const [x, z] = row(l.rack, (i - 2) * 0.48, -0.12);
        part(out, GEO.cyl, HATS[h], x, F + 1.56, z, 0.34, 0.05, 0.34);
        part(out, GEO.cyl, HATS[h], x, F + 1.66, z, 0.22, 0.16, 0.22);
      });
    } else if (p.t === 'toyshop') {
      g.toys.forEach((k, i) => {
        const [x, z] = row(l.shelf, ((i % 3) - 1) * 0.75, -0.25);
        const y = F + (i < 3 ? 0.68 : 1.28);
        if (k === 'ball') part(out, GEO.cyl, ['#e2544a', '#2e86c1', '#f1c40f'][i % 3], x, y + 0.1, z, 0.26, 0.24, 0.26);
        else { part(out, GEO.box, '#d9a066', x, y + 0.12, z, 0.34, 0.18, 0.14); part(out, GEO.box, '#d9a066', x + a[0] * 0.15, y + 0.27, z + a[1] * 0.15, 0.1, 0.2, 0.1); }
      });
    } else if (p.t === 'studio') {
      g.art.forEach((pic, i) => {
        const [x, z] = row(l.wall, (i - 1) * 1.05, -0.04), look = ART[pic.look % ART.length];
        const w = Math.abs(a[0]) * 0.9 + Math.abs(n[0]) * 0.05, d = Math.abs(a[1]) * 0.9 + Math.abs(n[1]) * 0.05;
        part(out, GEO.box, '#7c3f2b', x, F + 1.75, z, w, 0.75, d);
        look.forEach((c, k) => part(out, GEO.box, c, x - n[0] * 0.03, F + 1.97 - k * 0.22, z - n[1] * 0.03,
          w * 0.85 + Math.abs(n[0]) * 0.0, 0.2, d * 0.85));
      });
    } else if (p.t === 'stable') {
      for (let i = 0; i < g.hay; i++) {
        const [x, z] = row(l.hay, ((i % 3) - 1) * 0.75, -Math.floor(i / 3) * 0.05);
        part(out, GEO.box, i % 2 ? '#e0c060' : '#d4b24e', x, F + 0.25 + Math.floor(i / 3) * 0.46, z, 0.7, 0.44, 0.5);
      }
      if (g.trough > 0) part(out, GEO.box, '#e0c060', l.trough.x, F + 0.56 + g.trough * 0.02, l.trough.z,
        Math.abs(a[0]) * 1.0 + Math.abs(n[0]) * 0.3, 0.06 + g.trough * 0.03, Math.abs(a[1]) * 1.0 + Math.abs(n[1]) * 0.3);
    } else if (p.t === 'armoury') {
      for (let i = 0; i < g.blades; i++) {
        const k = (i - 1.5) * 0.45, x = l.rack.x + l.along[0] * k, z = l.rack.z + l.along[1] * k;
        part(out, GEO.box, '#d8dde3', x, F + 0.75, z, 0.07, 0.8, 0.07);
        part(out, GEO.box, '#e1b440', x, F + 1.18, z, Math.abs(l.along[0]) * 0.22 + 0.05, 0.05, Math.abs(l.along[1]) * 0.22 + 0.05);
      }
    } else if (p.t === 'field') {
      const c = l.cells[0], cx = (c.x + 0.5) * CELL, cz = (c.z + 0.5) * CELL;
      const ripe = g.grow >= 1, h = 0.15 + g.grow * 0.75;
      const colour = ripe ? '#e3c25a' : g.grow > 0.6 ? '#a9b84a' : '#6fa344';
      for (const dn of [-1.2, -0.4, 0.4, 1.2]) for (const da of [-1.4, -0.7, 0, 0.7, 1.4]) {
        const x = cx + n[0] * dn + a[0] * da, z = cz + n[1] * dn + a[1] * da;
        part(out, GEO.box, colour, x, 0.17 + h / 2, z, 0.16, h, 0.16);
        if (ripe) part(out, GEO.box, '#f0d57a', x, 0.2 + h, z, 0.22, 0.18, 0.22);
      }
    }
    return out;
  }
  function sigOf(p) {
    const g = state(p);
    if (p.t === 'field') return `${p.x},${p.z},${p.r}:${Math.min(10, Math.floor(g.grow * 10))}`;
    if (p.t === 'flowers') return 'flowers';
    if (p.t === 'armoury') return `${p.x},${p.z},${p.r}:${g.blades}:${sim.version}`;
    if (p.t === 'stable') return `${p.x},${p.z},${p.r}:${g.hay},${g.trough}`;
    return `${p.x},${p.z},${p.r}:${g.loaves},${g.flour},${g.mugs},${g.empties},${g.hats},${g.toys},${(g.art || []).map((q) => q.look)}`;
  }
  function syncGoods(groups) {
    if (!groups) return;
    for (const p of sim.pieces) {
      if (!townLayout(p.t, 0, 0, 0) && p.t !== 'armoury') continue;
      const parent = groups[floorOf(p)], prev = meshes.get(p), sig = sigOf(p);
      if (!parent) continue;
      if (prev && prev.sig === sig && prev.group.parent === parent) continue;
      if (prev && prev.group.parent) prev.group.parent.remove(prev.group);
      const made = drawGoods(p);
      made.name = 'town-goods';
      parent.add(made);
      meshes.set(p, { sig, group: made });
    }
    // Each stable's horse is its own mesh, kept across goods changes so it can keep moving.
    for (const p of town('stable')) {
      const parent = groups[floorOf(p)], l = L(p);
      let hm = horses.get(p);
      if (!hm || hm.key !== `${p.x},${p.z},${p.r}`) {
        if (hm && hm.horse.parent) hm.horse.parent.remove(hm.horse);
        hm = { horse: models.horse(), key: `${p.x},${p.z},${p.r}` };
        hm.horse.name = 'town-horse';
        hm.horse.position.set(l.horse.x, models.FLOOR_T, l.horse.z);
        hm.horse.rotation.y = -Math.atan2(l.horse.face[0], -l.horse.face[1]);
        horses.set(p, hm);
      }
      if (parent && hm.horse.parent !== parent) parent.add(hm.horse);
    }
    syncSites(groups, ctx.actors());
  }

  // ---------- doing it by hand ----------
  // What E would do at a town spot within reach, for the person being played. `near(sp)`
  // is the view's reach test (same room, arm's length).
  function playerIntents(npc, s, near) {
    const out = [], t = npc.t, add = (sp, label, extra = {}) => out.push({ type: 'task', kind: 'trade', act: sp.act, spot: sp, label, at: [sp.x, sp.z], ...extra });
    for (const sp of allSpots()) {
      if (!near(sp)) continue;
      const g = state(sp.piece);
      switch (sp.act) {
        case 'bake': if (t === 'baker' && !s.carry && g.flour > 0) add(sp, 'Bake bread'); break;
        case 'set-loaf': if (s.carry === 'loaf' && t === 'baker' && g.loaves < CAP.loaves) add(sp, 'Set out the loaf'); break;
        case 'buy-loaf': if (t !== 'baker' && !s.carry && g.loaves > 0) add(sp, 'Buy a loaf and eat it'); break;
        case 'drop-sheaf': if (s.carry === 'sheaf') add(sp, 'Fill the flour sacks'); break;
        case 'pour': if (t === 'innkeeper' && !s.carry) add(sp, 'Pour a mug'); break;
        case 'rinse': if (s.carry === 'empty') add(sp, 'Rinse the mug'); break;
        case 'set-mug': if (s.carry === 'mug' && t === 'innkeeper' && g.mugs < CAP.mugs) add(sp, 'Set the mug on the bar'); break;
        case 'take-mug': if (t !== 'innkeeper' && !s.carry && g.mugs > 0) add(sp, 'Have a mug of ale'); break;
        case 'collect': if (t === 'innkeeper' && !s.carry && g.empties[sp.table] > 0) add(sp, 'Collect the empty mug'); break;
        case 'play': if (t === 'bard') add(sp, 'Play the lute'); break;
        case 'dance': if (t !== 'bard' && ctx.anyPlaying()) add(sp, 'Dance'); break;
        case 'sew': if (t === 'tailor' && !s.carry && g.hats.length < CAP.hats) add(sp, 'Sew a hat'); break;
        case 'hang-hat': if (t === 'tailor' && s.carry === 'hat' && g.hats.length < CAP.hats) add(sp, 'Hang the hat on the stand'); break;
        case 'take-hat': if (t !== 'tailor' && !s.carry && g.hats.length) add(sp, 'Try on a hat'); break;
        case 'tend': if (t === 'farmer' && !s.carry) add(sp, g.grow >= 1 ? 'Harvest the wheat' : 'Water the crops', { task: g.grow >= 1 ? 'harvest' : 'water' }); break;
        case 'garden': if (t === 'gardener' && !s.carry) add(sp, g.grow >= 1 ? 'Pick a posy' : 'Water the flowers', { task: g.grow >= 1 ? 'pick' : 'water' }); break;
        case 'carve': if (t === 'toymaker' && !s.carry && g.toys.length < CAP.toys) add(sp, 'Carve a toy'); break;
        case 'set-toy': if (t === 'toymaker' && TOYS.includes(s.carry) && g.toys.length < CAP.toys) add(sp, 'Put the toy on the shelf'); break;
        case 'take-toy': if (t === 'child' && !s.carry && g.toys.length) add(sp, 'Play with a toy'); break;
        case 'paint': if (t === 'painter' && !s.carry && g.art.length < CAP.art) add(sp, 'Paint a picture'); break;
        case 'hang-art': if (t === 'painter' && s.carry === 'painting' && g.art.length < CAP.art) add(sp, 'Hang the painting'); break;
        case 'admire': if (t !== 'painter' && g.art.length) add(sp, 'Admire the painting'); break;
        case 'buy-goods': if (t !== 'merchant' && !s.carry && ctx.shopState(sp.piece).display > 0) add(sp, 'Buy something'); break;
        case 'fork-hay': if (t === 'stablehand' && !s.carry && g.hay > 0) add(sp, 'Fork some hay'); break;
        case 'drop-hay': if (s.carry === 'sheaf' && g.hay < HAY) add(sp, 'Leave the hay for the horse'); break;
        case 'fill-trough': if (s.carry === 'hay' && g.trough < TROUGH) add(sp, 'Fill the trough'); break;
        case 'groom': if (t === 'stablehand' && !s.carry) add(sp, 'Brush the horse'); break;
        case 'pet-horse': if (t !== 'stablehand' && !s.carry) add(sp, 'Pet the horse'); break;
        default: break;
      }
    }
    // A builder standing on a street cell beside free land can put a cottage up there.
    if (t === 'builder' && !s.carry) {
      const P = sim.player, [cx, cz] = sim.cellOf(P.x, P.z);
      const site = P.level === 0 && plotsNear(cx, cz).find((q) => q.street[0] === cx && q.street[1] === cz);
      if (site) out.push({ type: 'task', kind: 'trade', act: 'build', label: 'Build a cottage',
        at: [(site.at.x + 0.5) * CELL, (site.at.z + 0.5) * CELL], spot: { x: (site.at.x + 0.5) * CELL, z: (site.at.z + 0.5) * CELL, floor: 0, act: 'build', site } });
    }
    // A gardener with a posy can hand it to anyone in arm's reach.
    if (t === 'gardener' && s.carry === 'posy') {
      const P = sim.player;
      for (const o of ctx.actors()) {
        if (o.s.floor !== P.level || o.s.posy > 0 || Math.hypot(o.s.x - P.x, o.s.z - P.z) > 2.2) continue;
        out.push({ type: 'task', kind: 'trade', act: 'give', label: 'Give the posy', at: [o.s.x, o.s.z],
          spot: { x: o.s.x, z: o.s.z, floor: o.s.floor, act: 'give', target: o.npc } });
      }
    }
    return out;
  }
  // Starting a task by hand: claim what it takes now; finishPlayer() hands over the result.
  function beginPlayer(intent, s) {
    const sp = intent.spot;
    if (sp.act === 'give') return { kind: 'trade', act: 'give', job: 'give', spot: sp, label: intent.label, timer: STEP_TIME, time: 0 };
    if (sp.act === 'build') return { kind: 'trade', act: 'build', job: 'build', spot: sp, label: intent.label, timer: 8, total: 8, time: 0 };
    const g = state(sp.piece);
    let time = STEP_TIME * 1.4, job = sp.act;
    switch (sp.act) {
      case 'bake': if (g.flour <= 0) return null; g.flour--; time = 3.5; break;
      case 'pour': time = 2.5; break;
      case 'sew': time = 4; break;
      case 'tend': job = intent.task; time = 3; break;
      case 'play': time = 12; break;
      case 'dance': time = 6; break;
      case 'buy-loaf': if (g.loaves <= 0) return null; g.loaves--; s.carry = 'loaf'; s.using = 4; job = 'eat'; time = 4; break;
      case 'take-mug': if (g.mugs <= 0) return null; g.mugs--; s.carry = 'mug'; s.using = 4; job = 'drink'; time = 4; break;
      case 'take-hat': if (!g.hats.length) return null; s.carryHat = g.hats.shift(); s.carry = 'hat'; job = 'wear'; time = 3; break;
      case 'collect': if (!(g.empties[sp.table] > 0)) return null; g.empties[sp.table]--; s.carry = 'empty'; break;
      case 'garden': job = intent.task; time = 3; break;
      case 'carve': time = 4; break;
      case 'paint': time = 5; break;
      case 'take-toy': if (!g.toys.length) return null; s.carry = g.toys.shift(); job = 'play-toy'; time = 6; break;
      case 'admire': if (!g.art.length) return null; time = 4; break;
      case 'buy-goods': if (!(ctx.shopState(sp.piece).display > 0)) return null; ctx.shopState(sp.piece).display--; time = 2; break;
      case 'fork-hay': if (!(g.hay > 0)) return null; g.hay--; time = 2; break;
      case 'groom': time = 4; break;
      case 'pet-horse': time = 3; break;
      default: break;
    }
    return { kind: 'trade', act: sp.act, job, spot: sp, label: intent.label, timer: time, time: 0 };
  }
  function finishPlayer(task, s, npc, P) {
    const sp = task.spot, g = sp.piece && alive(sp.piece) ? state(sp.piece) : null;
    const here = (why) => heartAt(P.x, P.z, P.level, why);
    if (task.act === 'build') {
      if (buildSite(sp.site)) ctx.toast('A new cottage, and someone has moved in');
      else ctx.toast('Something is in the way');
      return;
    }
    if (task.act === 'give') {
      const o = ctx.actors().find((x) => x.npc === sp.target);
      if (o && s.carry === 'posy') { o.s.posy = POSY_TIME; s.carry = null; heart(o, 'a posy of flowers'); }
      return;
    }
    if (!g) return;
    switch (task.act) {
      case 'bake': s.carry = 'loaf'; ctx.toast('A warm loaf, fresh from the oven'); break;
      case 'set-loaf': if (s.carry === 'loaf') { g.loaves = Math.min(CAP.loaves, g.loaves + 1); s.carry = null; ctx.toast('The loaf is on the counter'); } break;
      case 'buy-loaf': s.carry = null; s.using = null; here('fresh bread'); break;
      case 'drop-sheaf': if (s.carry === 'sheaf') { g.flour = Math.min(CAP.flour, g.flour + 2); s.carry = null; ctx.toast('Flour for the baker'); } break;
      case 'pour': s.carry = 'mug'; break;
      case 'set-mug': if (s.carry === 'mug') { g.mugs = Math.min(CAP.mugs, g.mugs + 1); s.carry = null; } break;
      case 'take-mug': s.carry = null; s.using = null; g.empties[nearestTable(sp.piece, { x: P.x, z: P.z })]++; here('a mug of ale'); break;
      case 'collect': break;
      case 'rinse': if (s.carry === 'empty') s.carry = null; break;
      case 'sew': s.carry = 'hat'; s.carryHat = Math.floor(Math.random() * HATS.length); ctx.toast('A new hat!'); break;
      case 'hang-hat': if (s.carry === 'hat') { g.hats.push(s.carryHat); s.carry = null; s.carryHat = null; } break;
      case 'take-hat': if (s.carry === 'hat') { sim.wearHat(npc, s.carryHat); s.carry = null; s.carryHat = null; here('a new hat'); ctx.persist(); } break;
      case 'tend':
        if (task.job === 'harvest' && g.grow >= 1) { g.grow = 0; s.carry = 'sheaf'; ctx.toast('A sheaf of wheat: take it to a bakery'); }
        else { g.grow = Math.min(1, g.grow + WATER_BOOST); ctx.toast('Watered'); }
        break;
      case 'dance': here('a dance'); break;
      case 'play': ctx.toast('What a tune!'); break;
      case 'garden':
        if (task.job === 'pick' && g.grow >= 1) { g.grow = 0; s.carry = 'posy'; ctx.toast('A posy: give it to someone'); }
        else { g.grow = Math.min(1, g.grow + WATER_BOOST); ctx.toast('Watered'); }
        break;
      case 'carve': s.carry = TOYS[Math.floor(Math.random() * TOYS.length)]; ctx.toast(s.carry === 'ball' ? 'A bright ball' : 'A little wooden horse'); break;
      case 'set-toy': if (TOYS.includes(s.carry)) { g.toys.push(s.carry); s.carry = null; } break;
      case 'take-toy': s.carry = null; here('a new toy'); break;
      case 'paint': s.carry = 'painting'; s.artPick = Math.floor(Math.random() * ART.length); ctx.toast('A painting, still wet'); break;
      case 'hang-art': if (s.carry === 'painting') { g.art.push({ look: s.artPick || 0, seen: 0 }); s.carry = null; } break;
      case 'admire': if (g.art.length) { here('a lovely painting'); if (++g.art[0].seen >= ADMIRERS) g.art.shift(); } break;
      case 'buy-goods': s.parcel = PARCEL_TIME; here('a bargain at the shop'); break;
      case 'fork-hay': s.carry = 'hay'; break;
      case 'drop-hay': if (s.carry === 'sheaf') { g.hay = Math.min(HAY, g.hay + 2); s.carry = null; ctx.toast('Hay for the horse'); } break;
      case 'fill-trough': if (s.carry === 'hay') { g.trough = Math.min(TROUGH, g.trough + 2); s.carry = null; } break;
      case 'groom': horseHeart(sp.piece, 'a good brushing'); break;
      case 'pet-horse': g.petted = 2; here('a friendly horse'); break;
      default: break;
    }
  }
  // A cancelled task gives back what it had claimed.
  function cancelPlayer(task, s) {
    const g = task.spot && alive(task.spot.piece) ? state(task.spot.piece) : null;
    if (!g) return;
    if (task.act === 'bake') g.flour++;
    if (task.act === 'buy-loaf' && s.carry === 'loaf') { g.loaves++; s.carry = null; s.using = null; }
    if (task.act === 'take-mug' && s.carry === 'mug') { g.mugs++; s.carry = null; s.using = null; }
    if (task.act === 'take-hat' && s.carry === 'hat') { g.hats.unshift(s.carryHat); s.carry = null; s.carryHat = null; }
    if (task.act === 'take-toy' && TOYS.includes(s.carry)) { g.toys.unshift(s.carry); s.carry = null; }
    if (task.act === 'buy-goods') ctx.shopState(task.spot.piece).display++;
    if (task.act === 'fork-hay') g.hay++;
  }
  function posePlayer(u, task) { gesture(u, task.job, task.time); }

  // A spell at the anvil puts a new sword on that armoury's rack.
  function forged(p) { if (p && p.t === 'armoury' && alive(p)) { const g = state(p); g.blades = Math.min(BLADES, g.blades + 1); } }
  return {
    forged, state, spotsOf, startWork, startUse, sitTick, begin, finish, urgent, drop, tick, pose, showHeld, showHat,
    syncGoods, heartAt, playerIntents, beginPlayer, finishPlayer, cancelPlayer, posePlayer, playing,
    where: (t) => WHERE[t] || null,
  };
}
