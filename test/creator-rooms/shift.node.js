/* A building moves as one: its rooms, the tools on its walls and the people standing in it.
   Turning it about the cell you picked up keeps every wall where the rooms put it; a drop
   that will not fit changes nothing at all; and one Undo puts the whole building back. */
import { createCastle } from '../../creator-rooms/sim.js';
import { secretInfo } from '../../creator-rooms/pieces.js';

const json = (v) => JSON.stringify(v);
const at = (c, x, z, f = 0) => c.pieces.find((p) => p.x === x && p.z === z && (p.y || 0) === f);

// A little house: two rooms joined by an arch, a window facing the plate, a maid inside.
function house() {
  const c = createCastle({});
  c.place('home_bedroom', 2, 2, 0);      // cells 2,2 and 3,2
  c.place('home_kitchen', 2, 3, 0);      // cells 2,3 and 3,3
  c.place('arch', 2, 3, 1);              // between the two rooms
  c.place('window', 2, 2, 1);            // the bedroom's north wall
  c.placeNpc('maid', 3, 2, 0, 0);
  return c;
}

export default function () {
  const problems = [];

  // ---- what travels ----
  const a = house();
  a.place('hall', 9, 8, 0);              // the castle next door, never walked into
  const sel = a.buildingAt(2, 2, 0);
  if (!sel) return { pass: false, detail: 'no building found at the bedroom' };
  if (sel.rooms.length !== 2) problems.push(`the house travels as ${sel.rooms.length} rooms, wanted 2`);
  if (sel.tools.length !== 2) problems.push(`it carries ${sel.tools.length} wall tools, wanted the arch and the window`);
  if (sel.rooms.some((i) => a.pieces[i].t === 'hall')) problems.push('the castle came along with the house');

  // ---- a straight move ----
  const before = json(a.pieces), beforeNpcs = json(a.npcs);
  const moved = a.shift(sel, { anchor: { x: 2, z: 2 }, to: { x: 5, z: 6 } });
  if (!moved.ok) problems.push(`the house would not move: ${moved.why}`);
  const bed = at(a, 5, 6), kitchen = at(a, 5, 7);
  if (!bed || bed.t !== 'home_bedroom') problems.push('the bedroom is not at 5,6 after the move');
  if (!kitchen || kitchen.t !== 'home_kitchen') problems.push('the kitchen did not come along');
  const arch = a.pieces.find((p) => p.t === 'arch'), win = a.pieces.find((p) => p.t === 'window');
  if (!arch || arch.x !== 5 || arch.z !== 7) problems.push(`the arch moved to ${arch && arch.x + ',' + arch.z}, wanted 5,7`);
  if (!win || win.x !== 5 || win.z !== 6) problems.push(`the window moved to ${win && win.x + ',' + win.z}, wanted 5,6`);
  if (!a.pieces.some((p) => p.t === 'hall' && p.x === 9 && p.z === 8)) problems.push('the castle moved with the house');
  const maid = a.npcs[0];
  if (!maid || maid.x !== 6 || maid.z !== 6) problems.push(`the maid is at ${maid && maid.x + ',' + maid.z}, wanted 6,6`);
  if (json(a.pieces) === before && json(a.npcs) === beforeNpcs) problems.push('the move changed nothing');

  // ---- one undo puts it all back ----
  a.undo();
  if (json(a.pieces) !== before) problems.push('undo did not restore the building');
  if (json(a.npcs) !== beforeNpcs) problems.push('undo did not put the maid back');

  // ---- turning it in place ----
  const b = house();
  const bsel = b.buildingAt(2, 2, 0);
  const turned = b.shift(bsel, { anchor: { x: 2, z: 2 }, to: { x: 2, z: 2 }, turns: 1 });
  if (!turned.ok) problems.push(`the house would not turn: ${turned.why}`);
  const spinBed = at(b, 2, 2), spinKitchen = at(b, 1, 2);
  if (!spinBed || spinBed.r !== 1) problems.push(`the turned bedroom has r ${spinBed && spinBed.r}`);
  if (!spinKitchen || spinKitchen.t !== 'home_kitchen' || spinKitchen.r !== 1)
    problems.push('the kitchen did not turn with the bedroom');
  // the walls turned with the rooms: the arch now faces the other way and the window is on an east wall
  const spinArch = b.pieces.find((p) => p.t === 'arch'), spinWin = b.pieces.find((p) => p.t === 'window');
  if (!spinArch || spinArch.r !== 0 || spinArch.x !== 2 || spinArch.z !== 2)
    problems.push(`the arch turned to ${spinArch && `${spinArch.r}@${spinArch.x},${spinArch.z}`}, wanted 0@2,2`);
  if (!spinWin || spinWin.r !== 0 || spinWin.x !== 3 || spinWin.z !== 2)
    problems.push(`the window turned to ${spinWin && `${spinWin.r}@${spinWin.x},${spinWin.z}`}, wanted 0@3,2`);
  // both tools still sit on a wall of the turned building
  for (const t of [spinArch, spinWin]) {
    if (!t) continue;
    const e = b.layout().edges.find((q) => q.axis === (t.r & 1 ? 'h' : 'v') && q.gx === t.x && q.gz === t.z);
    if (!e || e.kind === 'wall') problems.push(`the ${t.t} left its wall when the house turned`);
  }
  const spinMaid = b.npcs[0];
  if (!spinMaid || spinMaid.x !== 2 || spinMaid.z !== 3) problems.push(`the turned maid is at ${spinMaid && spinMaid.x + ',' + spinMaid.z}, wanted 2,3`);

  // ---- a hidden door keeps its switch in the room ----
  const d = house();
  if (d.place('hidden_door', 2, 4, 1) < 0) problems.push('the hidden door would not go on the kitchen wall');
  const dsel = d.buildingAt(2, 2, 0);
  const dturn = d.shift(dsel, { anchor: { x: 2, z: 2 }, to: { x: 6, z: 6 }, turns: 3 });
  if (!dturn.ok) problems.push(`the hidden door stopped the turn: ${dturn.why}`);
  const door = d.pieces.find((p) => p.t === 'hidden_door');
  if (door) {
    const s = secretInfo(door, 4);
    const owned = d.pieceAt(s.cellAt[0], s.cellAt[1], 0);
    if (owned < 0) problems.push('the secret switch came out of the building');
    const wall = d.layout().edges.find((q) => q.axis === s.wall.axis && q.gx === s.wall.gx && q.gz === s.wall.gz);
    if (!wall || wall.kind !== 'wall') problems.push('the secret switch is not on a plain wall any more');
  } else problems.push('the hidden door was dropped by the move');

  // ---- a drop that does not fit changes nothing ----
  const e = house();
  e.place('hall', 5, 6, 0);
  const esel = e.buildingAt(2, 2, 0);
  const shot = json(e.pieces), shotNpcs = json(e.npcs);
  const blocked = e.shift(esel, { anchor: { x: 2, z: 2 }, to: { x: 5, z: 6 } });
  if (blocked.ok) problems.push('the house moved on top of the castle');
  if (json(e.pieces) !== shot) problems.push('the refused move left the castle changed');
  if (json(e.npcs) !== shotNpcs) problems.push('the refused move left the people changed');

  return {
    pass: !problems.length,
    detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
      'house, arch, window, hidden door and maid moved and turned as one; refusals change nothing',
  };
}
