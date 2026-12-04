/* Stations are placed beside an existing track by clicking near it.

   Place one, save/restore, delete. */
import { createTrain, poseOn } from '../../pocket-express/sim.js';

export default function () {
  const problems = [], check = (ok, message) => { if (!ok) problems.push(message); };
  const tt = createTrain({ seed: 77 });
  const base = tt.layout.basePieces.find((piece) => piece.kind === 'straight' && piece.len >= 16);
  if (!base) return { pass: false, detail: 'no straight long enough' };
  const start = poseOn(base, 8);
  const normal = { x: -Math.sin(base.h), z: Math.cos(base.h) };
  // pick a click that yields a clear preview
  let added = null;
  for (const off of [8, -8, 10, -10, 12, -12, 14, -14]) {
    const click = { x: start.x + normal.x * off, z: start.z + normal.z * off };
    const r = tt.addStationAt(click.x, click.z);
    if (r.ok) { added = r; break; }
  }
  check(!!added, 'a station was not placed near track');
  if (!added) return { pass: false, detail: problems.join(' | ') };

  const station = tt.layout.stations[0];
  check(Number.isFinite(station.h), 'station missing heading');
  check(!tt.addTreeAt(station.x, station.z), 'a tree was allowed through the station');
  const pose = tt.stationPose(station);
  check(pose.connected, 'a placed station should be connected');

  const saved = tt.save();
  check(saved.v === 7 && saved.stations.length === 1, `the station was not saved in v7: ${JSON.stringify(saved.stations)}`);
  const restored = createTrain({ seed: 77, saved: JSON.parse(JSON.stringify(saved)) });
  check(JSON.stringify(restored.save()) === JSON.stringify(saved), 'the station did not round-trip');
  check(createTrain({ seed: 77, saved: { ...saved, v: 4, stations: undefined } }).layout.stations.length === 0,
    'an old v4 save was given a station it never had');
  for (const bad of [[{ id: 1, x: 1, z: 1 }], [{ id: 1, x: 0, z: 0 }, { id: 2, x: 0, z: 0 }], 'nope']) {
    const ignored = createTrain({ seed: 77, saved: { ...saved, stations: bad } });
    check(JSON.stringify(ignored.save()) === JSON.stringify(createTrain({ seed: 77 }).save()),
      `a damaged station save was used: ${JSON.stringify(bad)}`);
  }

  const removed = tt.deleteAt(station.x, station.z);
  check(removed.ok && removed.type === 'station' && tt.layout.stations.length === 0,
    `the Delete verb did not remove the station: ${JSON.stringify(removed)}`);

  return {
    pass: !problems.length,
    detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
      `station placed at (${station.x.toFixed(1)}, ${station.z.toFixed(1)}), saved and deleted`,
  };
}
