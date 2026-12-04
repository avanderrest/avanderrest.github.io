/* A Hidden door is a wall the player picks in build mode, with a switch on a wall beside
   it. Standing near the switch does nothing until it is pulled with E or a click. The door
   then takes 1.5 s to sink, keeps blocking until it is down, reports the discovery, saves
   its found flag (but not in a share link), and lets you into the room on the other side. */
import { createCastle, encode, decode, CELL, GRID, RADIUS } from '../../creator-rooms/sim.js';
import { secretInfo } from '../../creator-rooms/pieces.js';

const DT = 1 / 60;
const centre = (x, z) => [(x + 0.5) * CELL, (z + 0.5) * CELL];
const hiddenKey = (x, z) => z * GRID + x;
const doorBox = (L) => L.boxes.find((b) => Math.abs((b[0] + b[2]) / 2 - 5 * CELL) < 0.01 &&
  Math.abs(b[1] - 10 * CELL) < 0.01 && Math.abs(b[3] - 11 * CELL) < 0.01);

export default function () {
  const problems = [], events = [];
  const c = createCastle({ on: (name, data) => { if (name === 'secret') events.push(data); } });
  c.place('corridor', 5, 10, 0);       // the first room, where the figure starts
  c.place('corridor', 4, 10, 0);       // the room behind the secret
  const i = c.place('hidden_door', 5, 10, 2);   // switch on the first room's side
  c.enter();

  if (c.between(4, 10, 5, 10) !== 'secret') problems.push('the wall is not a hidden door');
  const sw = secretInfo(c.pieces[i], CELL);
  if (sw.wall.axis !== 'h' || sw.wall.gx !== 5 || sw.wall.gz !== 10)
    problems.push(`the switch is not on the wall meeting the door: ${JSON.stringify(sw.wall)}`);
  const switchWall = c.layout().edges.find((e) => e.axis === sw.wall.axis && e.gx === sw.wall.gx && e.gz === sw.wall.gz);
  if (!switchWall || switchWall.kind !== 'wall') problems.push('the switch wall is not a wall');
  if (Math.abs(sw.x - 22) > 0.01 || Math.abs(sw.z - 40.72) > 0.01)
    problems.push(`the switch hovered off its wall at ${sw.x.toFixed(2)},${sw.z.toFixed(2)}`);
  if (c.reachable().has(hiddenKey(4, 10))) problems.push('the room is reachable before discovery');
  if (!c.reachable().has(hiddenKey(5, 10))) problems.push('the starting room is not open');
  if (!doorBox(c.layout())) problems.push('the hidden door has no collision box');

  // the wall holds while closed
  c.player.x = centre(5, 10)[0]; c.player.z = centre(5, 10)[1];
  for (let n = 0; n < 90; n++) c.walk(-1, 0, DT);
  if (c.player.x < 5 * CELL + RADIUS - 0.01) problems.push(`walked through the closed door to x ${c.player.x.toFixed(2)}`);

  // standing still does not find it; only pulling the switch does
  c.player.x = centre(5, 10)[0]; c.player.z = centre(5, 10)[1];
  c.step(0.5);
  if (c.found.length || events.length) problems.push('the switch fired just by standing near it');
  if (c.interact() !== i) problems.push('the switch was out of reach');
  if (!c.found.includes(i)) problems.push(`interact did not mark piece ${i} found`);
  if (events.length !== 1 || events[0].i !== i || events[0].t !== 'hidden_door') problems.push(`bad secret event: ${JSON.stringify(events)}`);
  if (c.between(4, 10, 5, 10) !== 'secret') problems.push('the door opened before it finished sinking');
  if (c.reachable().has(hiddenKey(4, 10))) problems.push('the room opened too early');

  c.step(1.5);
  if (c.between(4, 10, 5, 10) !== 'door') problems.push('the door did not open after 1.5 s');
  if (!c.reachable().has(hiddenKey(4, 10))) problems.push('the room stayed unreachable after opening');
  if (doorBox(c.layout())) problems.push('the collision box survived the opening');
  for (let n = 0; n < 90; n++) c.walk(-1, 0, DT);
  if (c.player.x > 4 * CELL + 0.5 * CELL) problems.push(`could not enter the secret room: x ${c.player.x.toFixed(2)}`);

  const saved = JSON.parse(JSON.stringify(c.save()));
  if (!saved.found || saved.found.join() !== String(i)) problems.push(`save lost found: ${JSON.stringify(saved.found)}`);
  const back = createCastle({ saved });
  if (back.found.join() !== String(i) || back.between(4, 10, 5, 10) !== 'door') problems.push('restored castle forgot the secret');
  if (events.length !== 1) problems.push('loading a found secret fired an event');

  const link = c.link();
  const shared = createCastle({ saved: { pieces: decode(link) } });
  if (shared.found.length || shared.between(4, 10, 5, 10) !== 'secret') problems.push('the share link gave away a found secret');
  if (encode(decode(link)) !== link) problems.push('the secret link does not round-trip');

  // the wall line comes from r's low bit; the high bit puts the switch on the other side
  const r = createCastle({});
  r.place('corridor', 4, 3, 0);
  r.place('corridor', 4, 4, 0);
  const j = r.place('hidden_door', 4, 4, 3);
  const e = r.layout().edges.find((e) => e.secret === j);
  if (!e || e.axis !== 'h' || e.gx !== 4 || e.gz !== 4) problems.push(`turned door is at ${JSON.stringify(e)}`);

  // a switch may not be hung on an opening: the wall it meets must still be solid
  const blocked = createCastle({});
  blocked.place('corridor', 5, 10, 0);
  blocked.place('corridor', 4, 10, 0);
  blocked.place('corridor', 5, 9, 0);
  blocked.place('arch', 5, 10, 1);   // opens the north wall where this switch would go
  if (blocked.fits('hidden_door', 5, 10, 2).ok) problems.push('the switch sat on an opening');
  if (!blocked.fits('hidden_door', 5, 10, 4).ok) problems.push('the far room lost its solid switch wall');

  return {
    pass: !problems.length,
    detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
      `switch pulled in 1 event; door ${c.between(4, 10, 5, 10)} after 1.5 s; found ${JSON.stringify(saved.found)}; link "${link}"`,
  };
}
