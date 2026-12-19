/* The rules of laying out, one by one, through the real verbs.

   Beds cap the people and a trade needs a place; every room comes with a doorway in front;
   a room on a doorstep is fine but a well there is refused; nothing may cut a doorway off —
   the refusing case and the yellow one; an Arch joins two homes into one household and a
   Window does not, and an Arch wants the wall clear of fixtures; footprints turn.
   Hearthvale's own: a route may cross the lake (a far-shore doorway is reachable with no
   bridge), a room fits an island build cell once its old tree is felled (the woodcutter rows
   out), a boathouse builds on plain land and not on the water, the green itself is the store
   and nothing may shut it in, plots drag out to a size, and the forester's saplings never cut
   a doorway off.

   Pieces this test stands up by hand are stood with stand(), which bumps the layout counter
   exactly as the sim's own finishing does — hand-set built flags alone would leave the
   reachability cache serving the pre-wall world. */
import { createHearthvale } from '../../hearthvale/sim.js';
import { DIRS, GW, GH, edgeKey, edgeCells, footprint, dims, frontDoor } from '../../hearthvale/pieces.js';
import { FW, FH } from '../../hearthvale/world.js';

export default function () {
  const problems = [];
  const say = [];
  const w = createHearthvale({});
  w.seedDice(3);
  w.newGame(90210);
  const G = w.GREEN;
  // a piece the rules need standing now, not in a day: stood the way the sim stands one
  const stand = (p) => { p.built = true; p.left = 0; w.S.layoutV++; return p; };
  const land = (bx, bz) => w.world.cellLand(bx, bz) && !w.pieceAt(bx, bz);
  const clearCell = (bx, bz) => {
    if (!land(bx, bz)) return false;
    for (let dz = 0; dz < 4; dz++) for (let dx = 0; dx < 4; dx++) {
      const n = w.nature[(bz * 4 + dz) * FW + bx * 4 + dx];
      if (n === 1 || n === 4) return false;   // tree or rock
    }
    return true;
  };

  // a spot for a room: fits, its doorway reachable, a ring of clear ground round it
  const spot = (t, avoid = [], onlyR = null) => {
    for (let ring = 1; ring <= 12; ring++) for (let dz = -ring; dz <= ring; dz++) for (let dx = -ring; dx <= ring; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
      const x = G.x + dx, z = G.z + dz;
      if (avoid.some((a) => a && Math.abs(a.x - x) < 5 && Math.abs(a.z - z) < 5)) continue;
      for (let r = 0; r < 4; r++) {
        if (onlyR != null && r !== onlyR) continue;
        const f = w.fits(t, x, z, r);
        if (f.ok && !f.loose) return { x, z, r };
      }
    }
    return null;
  };

  // ---------- a settler may come before any bed, and however the founding rooms are
  // ordered, the village gets housed: a kitchen-first village stands its kitchen at once,
  // the settler camps, and the bedroom — the room that ends the founding — stands too ----------
  {
    const e = createHearthvale({});
    e.seedDice(4);
    e.newGame(90210);
    const kit = e.place('kitchen', e.GREEN.x + 2, e.GREEN.z, 0);
    if (!kit.ok) problems.push('the founding kitchen was refused: ' + kit.why);
    else if (!kit.piece.built) problems.push('the founding kitchen did not stand at once');
    const settler = e.placePerson(null);
    if (!settler.ok) problems.push('the first settler could not come before any bed: ' + settler.why);
    else {
      if (settler.v.bed) problems.push('the first settler took a bed that did not exist');
      let bed = null;
      for (let ring = 1; ring <= 6 && !bed; ring++) for (let dz = -ring; dz <= ring && !bed; dz++) for (let dx = -ring; dx <= ring && !bed; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
        for (let r = 0; r < 4 && !bed; r++) {
          const f = e.fits('bedroom', e.GREEN.x + dx, e.GREEN.z + dz, r);
          if (f.ok && !f.loose) bed = e.place('bedroom', e.GREEN.x + dx, e.GREEN.z + dz, r).piece;
        }
      }
      if (!bed) problems.push('the kitchen-first village could not place its bedroom');
      else if (!bed.built) problems.push('the bedroom did not stand at once while nobody was housed');
      else if (!settler.v.bed) problems.push('the camping settler was not given the first bed');
      else say.push('a kitchen-first village: kitchen and bedroom stood at once, and the camping settler took the first bed');
    }
  }

  // ---------- the empty start: the first home at once, beds cap the people, a trade needs a place ----------
  const bs = spot('bedroom');
  if (!bs) problems.push('no spot for the first bedroom');
  const first = bs && w.place('bedroom', bs.x, bs.z, bs.r).piece;   // up at once: nobody lives here yet
  if (!first || !first.built) problems.push('the first bedroom did not stand at once');
  if (!w.placePerson(null).ok) problems.push('nobody could take the first bed');
  if (w.room() !== 1) problems.push(`room for ${w.room()} with one villager in two beds`);
  if (!w.placePerson(null).ok) problems.push('the second person could not take the free bed');
  if (w.placePerson(null).ok) problems.push('a third person moved into two beds');
  const noFisher = w.placePerson('fisher');
  if (noFisher.ok) problems.push('a fisher moved in with no boathouse');
  else say.push(`fisher with no boathouse: "${noFisher.why}"`);
  if (w.setTrade(w.V[0].id, 'fisher').ok) problems.push('a trade was taken with no place free');

  // ---------- the doorway, a room on the doorstep, and nothing cutting it off ----------
  // a second bedroom whose doorstep has three clear land sides, none of them the green
  // (the green stays clear, so the trap has to be built of wells on ordinary ground)
  let s2 = null, d2 = null, out2 = null, trapSides = null;
  for (let ring = 1; ring <= 12 && !s2; ring++) for (let dz = -ring; dz <= ring && !s2; dz++) for (let dx = -ring; dx <= ring && !s2; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
    const x = G.x + dx, z = G.z + dz;
    if (x === G.x && z === G.z) continue;
    for (let r = 0; r < 4; r++) {
      const f = w.fits('bedroom', x, z, r);
      if (!f.ok || f.loose) continue;
      const d = frontDoor('bedroom', x, z, r);
      const ox = d.x + DIRS[d.side][0], oz = d.z + DIRS[d.side][1];
      const sides = [0, 1, 2, 3].filter((s) => {
        const nx = ox + DIRS[s][0], nz = oz + DIRS[s][1];
        return !(nx === d.x && nz === d.z);
      });
      if (sides.length === 3 && sides.every((s) => {
        const nx = ox + DIRS[s][0], nz = oz + DIRS[s][1];
        return !(nx === G.x && nz === G.z) && clearCell(nx, nz);
      })) {
        s2 = { x, z, r }; d2 = d; out2 = { x: ox, z: oz }; trapSides = sides;
      }
    }
  }
  if (!s2) problems.push('no second bedroom with a three-sided doorstep to trap');
  else {
    const b2p = w.place('bedroom', s2.x, s2.z, s2.r).piece;
    if (b2p.built) problems.push('the second bedroom stood at once too');
    stand(b2p);
    if (w.edges.get(edgeKey(d2.x, d2.z, d2.side)) !== 'arch') problems.push('the bedroom has no doorway in front');
    // a well on the doorstep is refused; a room there is fine (the doorway opens into it)
    const block = w.fits('well', out2.x, out2.z, 0);
    if (block.ok) problems.push('a well was allowed on the bedroom doorstep');
    else say.push(`doorstep well: "${block.why}"`);
    const hut = w.fits('woodcutter', out2.x, out2.z, 0);
    if (!hut.ok) problems.push('a room on the doorstep was refused: ' + hut.why);

    // wall two of the three sides with wells; the third would leave the doorway open only
    // through its own arch, so the village could not reach it — refused
    let placedWells = 0, refusedWhy = null;
    for (const s of trapSides) {
      const nx = out2.x + DIRS[s][0], nz = out2.z + DIRS[s][1];
      const r = w.place('well', nx, nz, 0);
      if (!r.ok) { refusedWhy = r.why; break; }
      stand(r.piece);   // a well site is walked through until it stands
      placedWells++;
      if (placedWells === 2) {
        const last = trapSides.find((q) => land(out2.x + DIRS[q][0], out2.z + DIRS[q][1]));
        const lx = out2.x + DIRS[last][0], lz = out2.z + DIRS[last][1];
        const lf = w.fits('well', lx, lz, 0);
        if (lf.ok || !/shut in/.test(lf.why || '')) {
          problems.push(`a well that would shut the doorway in was ${lf.ok ? 'allowed' : 'refused for "' + lf.why + '"'}`);
        } else say.push(`shut-in refused: "${lf.why}"`);
        break;
      }
    }
    if (refusedWhy) say.push(`trap stopped early: "${refusedWhy}"`);
    if (placedWells < 2 && !refusedWhy) problems.push(`only ${placedWells} trap wells placed`);
  }

  // ---------- the yellow case: a doorway that opens onto nowhere ----------
  let looseSpot = null;
  outer: for (let bz = 0; bz < GH; bz++) for (let bx = 0; bx < GW; bx++) {
    if (bx > 2 && bx < GW - 3 && bz > 2 && bz < GH - 3) continue;   // the edges, where a door can face off the map
    for (let r = 0; r < 4; r++) {
      const f = w.fits('bedroom', bx, bz, r);
      if (f.ok && f.loose) { looseSpot = { bx, bz, r, why: f.why }; break outer; }
    }
  }
  if (!looseSpot) problems.push('no yellow spot: a doorway that would open onto nothing reachable');
  else if (!/Nobody can get to this/.test(looseSpot.why)) problems.push(`the yellow case says "${looseSpot.why}"`);
  else say.push(`yellow at ${looseSpot.bx},${looseSpot.bz}r${looseSpot.r}: "${looseSpot.why}"`);

  // ---------- arch and window: households, and fixtures in the way ----------
  // a parlour beside the dining room, on a shared wall whose middle an arch may cross: a
  // candidate whose only shared walls are fixture-blocked is removed and the next is tried
  const sd = spot('dining');
  if (!sd) problems.push('no spot for a dining room');
  else {
    const din = stand(w.place('dining', sd.x, sd.z, sd.r).piece);
    const sharedWalls = (a, b) => {
      const out = [];
      for (const c of w.cellsOf(a)) for (let s = 0; s < 4; s++) {
        if (w.pieceAt(c.x + DIRS[s][0], c.z + DIRS[s][1]) === b) out.push({ x: c.x, z: c.z, side: s });
      }
      return out;
    };
    let par = null, shared = null;
    for (let r = 0; r < 4 && !par; r++) for (let s = 0; s < 4 && !par; s++) {
      const px = sd.x + DIRS[s][0] * 2, pz = sd.z + DIRS[s][1] * 2;
      const f = w.fits('parlour', px, pz, r);
      if (!f.ok || f.loose) continue;
      const cand = w.place('parlour', px, pz, r).piece;
      const ok = sharedWalls(din, cand).find((sh) => w.edgeFits('arch', sh.x, sh.z, sh.side).ok);
      if (ok) { par = cand; shared = ok; } else w.remove(cand.id);
    }
    if (!par) problems.push('no parlour beside the dining room with a wall free for an arch');
    else {
      if (w.household(din) === w.household(par)) problems.push('two rooms were one home before any arch');
      const win = w.setEdge('window', shared.x, shared.z, shared.side);
      if (!win.ok) problems.push('window: ' + win.why);
      if (w.household(w.piece(din.id)) === w.household(w.piece(par.id))) problems.push('a window joined two homes');
      const arch = w.setEdge('arch', shared.x, shared.z, shared.side);
      if (!arch.ok) problems.push('arch: ' + arch.why);
      if (w.household(w.piece(din.id)) !== w.household(w.piece(par.id))) problems.push('an arch did not join two rooms into one home');
    }
    // an arch wants the middle of the wall clear of fixtures: a bedroom's bed stands by the
    // middle of its back wall's second span, so an arch there is refused
    const s3 = spot('bedroom', [first, s2, sd], 0);
    if (!s3) problems.push('no bedroom spot at r=0 for the fixture rule');
    else {
      const bed3site = stand(w.place('bedroom', s3.x, s3.z, 0).piece);
      const blocked = w.edgeFits('arch', s3.x + 1, s3.z, 0);
      if (blocked.ok) problems.push('an arch was allowed over the bed against the back wall');
      else say.push(`arch over the bed: "${blocked.why}"`);
      const free = w.edgeFits('arch', s3.x, s3.z, 0);
      if (!free.ok) say.push(`arch on the free back wall: "${free.why}"`);
      else {
        const arches = [...w.edges.values()].filter((k) => k === 'arch').length;
        w.setEdge('arch', s3.x, s3.z, 0);
        if ([...w.edges.values()].filter((k) => k === 'arch').length !== arches + 1) {
          problems.push('an arch out to the open ground made no doorway');
        }
      }
    }
  }

  // ---------- footprints and turning ----------
  const f0 = footprint('bedroom', 5, 5, 0), f1 = footprint('bedroom', 5, 5, 1);
  if (f0.length !== 2 || f0[1].x !== 6) problems.push('a bedroom at r=0 is not two cells along x');
  if (f1.length !== 2 || f1[1].z !== 6) problems.push('a bedroom at r=1 is not two cells along z');
  if (dims('bedroom', 1).W !== 1 || dims('bedroom', 1).H !== 2) problems.push('dims at r=1 wrong');
  const doorSides = [0, 1, 2, 3].map((r) => frontDoor('bedroom', 5, 5, r).side);
  if (doorSides.join() !== '2,3,0,1') problems.push(`the doorway sides for r=0..3 are ${doorSides.join()}, wanted 2,3,0,1 (the front turns with the room)`);

  // ---------- plots ----------
  const tiny = w.plotFits('field', G.x, G.z, G.x, G.z);
  if (tiny.ok) problems.push('a one-cell field was allowed');
  else if (!/At least/.test(tiny.why)) say.push(`tiny field: "${tiny.why}"`);
  const big = w.plotFits('field', G.x, G.z, G.x + 5, G.z + 5);
  if (big.ok) problems.push('a 6x6 field was allowed');
  else if (!/At most/.test(big.why)) say.push(`big field: "${big.why}"`);
  let field = null, size = 0;
  for (const sz of [3, 2]) {
    for (let ring = 1; ring <= 12 && !field; ring++) for (let dz = -ring; dz <= ring && !field; dz++) for (let dx = -ring; dx <= ring && !field; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
      const f = w.plotFits('field', G.x + dx, G.z + dz, G.x + dx + sz - 1, G.z + dz + sz - 1);
      if (f.ok && !f.loose) { field = { x: G.x + dx, z: G.z + dz }; size = sz; }
    }
    if (field) break;
  }
  if (!field) problems.push('no plot fitted within twelve cells of the green');
  else {
    const painted = w.paint('field', field.x, field.z, field.x + size - 1, field.z + size - 1).piece;
    if (painted.w !== size || painted.h !== size) problems.push(`a ${size}x${size} field painted ${painted.w}x${painted.h}`);
    if (w.openings().farmer !== 0) problems.push("a farmer's place opened before the field was built");
    stand(painted);
    const want = size * size >= 9 ? 2 : 1;
    if (w.openings().farmer !== want) problems.push(`a ${size}x${size} field opened ${w.openings().farmer} places, wanted ${want}`);
  }

  // ---------- a route may cross the water ----------
  let far = null;
  for (let bz = 0; bz < GH && !far; bz++) for (let bx = 0; bx < GW && !far; bx++) {
    if (w.world.region(bx, bz) !== 2 || !w.world.cellLand(bx, bz)) continue;
    for (let r = 0; r < 4 && !far; r++) {
      const f = w.fits('bedroom', bx, bz, r);
      if (f.ok && !f.loose) far = { bx, bz, r };
    }
  }
  if (!far) problems.push('no far-shore spot fitted');
  else if (!w.reachCell(far.bx, far.bz)) problems.push('the far shore is not reachable');
  else if (w.P.some((p) => p.t === 'bridge')) problems.push('a bridge exists; the reach test was supposed to row');
  else say.push(`far-shore bedroom fits at ${far.bx},${far.bz}r${far.r}, reachable with no bridge`);
  let wet = 0;
  for (let i = 0; i < FW * FH && wet < 3; i++) if (w.rowable(i % FW, (i / FW) | 0)) wet++;
  if (wet < 3) problems.push('no rowable water');

  // ---------- a boathouse builds on plain land, not on the water ----------
  const shore = spot('boathouse');
  if (!shore) problems.push('no spot for a boathouse on plain land');
  else if (!w.fits('boathouse', shore.x, shore.z, shore.r).ok) problems.push('a boathouse was refused on plain land');
  let waterCell = null;
  for (let bz = 0; bz < GH && !waterCell; bz++) for (let bx = 0; bx < GW && !waterCell; bx++) if (!w.world.cellLand(bx, bz)) waterCell = { bx, bz };
  if (!waterCell) problems.push('no water cell on the map');
  else {
    const f = w.fits('boathouse', waterCell.bx, waterCell.bz, 0);
    if (f.ok) problems.push('a boathouse was allowed on the water');
    else if (!/lake/.test(f.why)) say.push(`boathouse on water: "${f.why}"`);
  }

  // ---------- a room fits an island build cell, once its old tree is down ----------
  let lodge = null, bed3 = null, isl = null;
  // the island build cell nearest the green, and the tree standing in it
  let islTree = null;
  for (let bz = 0; bz < GH; bz++) for (let bx = 0; bx < GW; bx++) {
    if (w.world.region(bx, bz) < 3 || !w.world.cellLand(bx, bz)) continue;
    const d = Math.hypot(bx - G.x, bz - G.z);
    if (isl && d >= isl.d) continue;
    let treeFine = -1, fits = false, rot = 0;
    for (let r = 0; r < 4; r++) {
      const f = w.fits('kitchen', bx, bz, r);
      if (f.ok) { fits = true; rot = r; break; }
      if (/tree/i.test(f.why || '')) {
        for (let dz = 0; dz < 4 && treeFine < 0; dz++) for (let dx = 0; dx < 4 && treeFine < 0; dx++) {
          const i = (bz * 4 + dz) * FW + bx * 4 + dx;
          if (w.nature[i] === 1) treeFine = i;
        }
        if (treeFine >= 0) { rot = r; break; }
      }
    }
    isl = { bx, bz, d, treeFine, fits, rot };
  }
  if (!isl) problems.push('no island build cell at all');
  else if (isl.fits) {
    const r0 = w.place('kitchen', isl.bx, isl.bz, isl.rot);
    if (!r0.ok) problems.push('the island kitchen was refused: ' + r0.why);
    else { stand(r0.piece); say.push(`island kitchen placed at ${isl.bx},${isl.bz} (no tree in the way)`); }
  } else {
    say.push(`island cell ${isl.bx},${isl.bz} holds its old tree`);
    if (!w.mark(isl.bx, isl.bz).ok) problems.push('the island tree could not be marked');
    // the lodge nearest the tree among the spots the village can build: a marked tree is
    // only felled within its woodcutter's reach, and the row out is part of the job
    const tx = isl.treeFine % FW, tz = (isl.treeFine / FW) | 0;
    let best = null, bd = Infinity;
    for (let ring = 1; ring <= 12; ring++) for (let dz = -ring; dz <= ring; dz++) for (let dx = -ring; dx <= ring; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
      const x = G.x + dx, z = G.z + dz;
      for (let r = 0; r < 4; r++) {
        const f = w.fits('woodcutter', x, z, r);
        if (!f.ok || f.loose) continue;
        const d = Math.hypot(x * 4 + 2 - tx, z * 4 + 2 - tz);
        if (d < bd) { bd = d; best = { x, z, r }; }
      }
    }
    lodge = best;
    if (!lodge) problems.push('no spot for a woodcutter to fell the island tree');
    else if (bd > 60) problems.push(`the nearest lodge is ${Math.round(bd)} fine cells from the marked tree, past its reach`);
    else {
      stand(w.place('woodcutter', lodge.x, lodge.z, lodge.r).piece);
      bed3 = spot('bedroom', [first, s2, sd, lodge]);
      const bed3p = bed3 && stand(w.place('bedroom', bed3.x, bed3.z, bed3.r).piece);
      if (!bed3p) problems.push('no third bedroom for the woodcutter to sleep in');
      const wo = w.placePerson('woodcutter');
      if (!wo.ok) problems.push('no woodcutter could be placed: ' + wo.why);
      else {
        // run three days and watch the tree: the woodcutter rows out and fells it
        let afloatSteps = 0, felled = false;
        const watch = [];
        for (let i = 0; i < 3 * 24 * 120 && !felled; i++) {
          w.step(0.25);
          if (wo.v.afloat) afloatSteps++;
          if (i % 480 === 0) watch.push(`${Math.floor(w.S.hour)}h ${wo.v.task ? wo.v.task.k + (wo.v.task.cell ? '@' + wo.v.task.cell.x + ',' + wo.v.task.cell.z : '') + (wo.v.task.short ? '!' : '') : 'null'}${wo.v.afloat ? '~' : ''}`);
          if (w.nature[isl.treeFine] !== 1) felled = true;
        }
        if (!felled) problems.push(`the woodcutter never felled the marked island tree (afloat ${afloatSteps} steps; ${watch.join(' ; ')}; lost ${w.S.lost} ${(w.S.lostWhy || []).slice(0, 4).join(' ; ')})`);
        else {
          if (afloatSteps <= 0) problems.push('the woodcutter felled the island tree without rowing');
          const f = w.fits('kitchen', isl.bx, isl.bz, isl.rot);
          if (!f.ok) problems.push(`a kitchen still would not fit the island: ${f.why}`);
          else if (f.loose) problems.push('the island kitchen is unreachable even for a rower');
          else {
            const r = w.place('kitchen', isl.bx, isl.bz, isl.rot);
            if (!r.ok) problems.push('the island kitchen was refused: ' + r.why);
            else { stand(r.piece); say.push(`island kitchen placed at ${isl.bx},${isl.bz} after ${afloatSteps} afloat steps of rowing`); }
          }
        }
      }
    }
  }

  // ---------- foresters never plant where a grown tree would cut a doorway off ----------
  // (every piece this test laid is standing, so the only new walls are the saplings' own)
  {
    const cutNow = [];
    for (const [key, kind] of w.edges) {
      if (kind !== 'arch') continue;
      const { a, b } = edgeCells(key);
      const ra = w.pieceAt(a.x, a.z), rb = w.pieceAt(b.x, b.z);
      const d = ra && !rb ? b : rb && !ra ? a : null;
      if (d && !w.reachCell(d.x, d.z)) cutNow.push(`${d.x},${d.z}`);
    }
    if (cutNow.length) problems.push(`${cutNow.length} doorway(s) already cut before the forester ran ${cutNow.join(' ')}`);
  }
  const fore = spot('forester', [s2, sd, lodge, bed3]);
  if (!fore) problems.push('no spot for a forester');
  else {
    stand(w.place('forester', fore.x, fore.z, fore.r).piece);
    const fo = w.placePerson('forester');
    if (!fo.ok) problems.push('no forester could be placed: ' + fo.why);
    else {
      const doorways = () => {
        const out = [];
        for (const [key, kind] of w.edges) {
          if (kind !== 'arch') continue;
          const { a, b } = edgeCells(key);
          const ra = w.pieceAt(a.x, a.z), rb = w.pieceAt(b.x, b.z);
          if (ra && !rb) out.push(b);
          else if (rb && !ra) out.push(a);
        }
        return out;
      };
      let saplings = 0;
      const seen = new Set();
      for (let i = 0; i < 2 * 24 * 120; i++) {
        w.step(0.25);
        if (i % 480 === 0) {
          for (let k = 0; k < w.nature.length; k++) if (w.nature[k] === 2 && !seen.has(k)) { seen.add(k); saplings++; }
        }
      }
      if (saplings <= 0) problems.push('the forester never planted a sapling in two days');
      else {
        const cut = doorways().filter((d) => !w.reachCell(d.x, d.z));
        if (cut.length) problems.push(`${cut.length} doorway(s) cut off with ${saplings} saplings planted`);
        else say.push(`${saplings} saplings planted, every doorway still reached (rowing counts)`);
      }
    }
  }

  return { pass: !problems.length, detail: (problems.length ? problems.join(' | ') + ' -- ' : '') + say.join('; ') };
}
