/* Sidings, switches and scenery are editable, and a siding ends the run.

   Exercise the editor verbs directly so the track graph and save data are checked without
   depending on camera position or pointer coordinates. */
import { createTrain, poseOn, along } from '../../pocket-express/sim.js';

export default function () {
  const problems = [], events = [];
  const check = (condition, message) => { if (!condition) problems.push(message); };
  const tt = createTrain({ seed: 77, on: (event) => events.push(event) });
  const base = tt.layout.basePieces.find((piece) => piece.kind === 'straight' && piece.len >= 16);
  const point = poseOn(base, 8);
  const added = tt.addTrackAt(point.x, point.z);
  check(added.ok && added.type === 'branch', 'a siding was not added to a straight');
  const branch = tt.layout.branches[0];
  if (!branch) return { pass: false, detail: problems.join(' | ') };

  const junction = poseOn(tt.layout.basePieces[branch.baseId], branch.d);
  const mainEnd = tt.layout.pieces.find((piece) => piece.baseId === branch.baseId
    && Math.abs(piece.baseEnd - branch.d) < 1e-7);
  const onMain = along(tt.layout, { piece: mainEnd.id, d: mainEnd.len - 0.1 }, 0.2);
  check(tt.layout.pieces[onMain.piece].branchId !== branch.id, 'the inactive switch routed onto the siding');
  const switched = tt.switchAt(junction.x, junction.z);
  const onSiding = along(tt.layout, { piece: mainEnd.id, d: mainEnd.len - 0.1 }, 0.2);
  check(switched && switched.active && tt.layout.pieces[onSiding.piece].branchId === branch.id,
    'the switch did not route onto the siding');
  tt.switchAt(junction.x, junction.z);
  check(!tt.layout.branches[0].active, 'the switch did not return to the main loop');
  check(!tt.addTrackAt(point.x, point.z).ok, 'a second siding was placed at the same junction');

  const siding = tt.layout.pieces.find((piece) => piece.branchId === branch.id
    && piece.kind === 'straight' && piece.next.length === 0);
  let ended = false;
  tt.S.piece = siding.id;
  tt.S.d = siding.len - 0.05;
  tt.S.speed = 1;
  tt.setThrottle(1);
  tt.step(0.1);
  ended = tt.S.ended;
  check(ended && tt.S.speed === 0 && tt.S.throttle === 0 && events.includes('end'),
    'the train did not stop at the siding end');

  let planted = null;
  for (let x = -tt.layout.table.hx + 3; x <= tt.layout.table.hx - 3 && !planted; x += 2) {
    for (let z = -tt.layout.table.hz + 3; z <= tt.layout.table.hz - 3 && !planted; z += 2) {
      if (tt.addTreeAt(x, z)) planted = { x, z };
    }
  }
  check(!!planted, 'no clear grass spot accepted a tree');
  check(!tt.addTreeAt(point.x, point.z), 'a tree was allowed on the track');

  if (planted) {
    const saved = tt.save();
    const restored = createTrain({ seed: 77, saved });
    check(JSON.stringify(restored.save()) === JSON.stringify(saved), 'the siding, stopped train or scenery did not round-trip');
  }

  const end = poseOn(siding, siding.len);
  const extended = tt.addTrackAt(end.x, end.z);
  check(extended.ok && extended.type === 'extended' && !tt.S.ended, 'the siding did not extend from its end');
  tt.setThrottle(1);
  tt.step(0.1);
  check(!tt.S.ended && tt.S.speed > 0, 'the train did not leave the extended siding end');

  const curve = tt.layout.pieces.find((piece) => piece.branchId === branch.id && piece.branchPart === 'curve');
  const branchMiddle = poseOn(curve, curve.len / 2);
  const blocked = tt.deleteAt(branchMiddle.x, branchMiddle.z);
  check(!blocked.ok && blocked.reason === 'train-on-branch', 'the siding was deletable under the train');
  tt.S.piece = tt.layout.start.piece;
  tt.S.d = tt.layout.start.d;
  const removed = tt.deleteAt(branchMiddle.x, branchMiddle.z);
  check(removed.ok && removed.type === 'branch' && tt.layout.branches.length === 0, 'the siding could not be deleted');
  if (planted) {
    const removedTree = tt.deleteAt(planted.x, planted.z);
    check(removedTree.ok && removedTree.type === 'tree', 'the planted tree could not be deleted');
  }

  const idSave = createTrain({ seed: 77 }).save();
  idSave.branches = [{ id: 9, baseId: base.id, d: 8, side: -1, length: 16, active: true }];
  const idRestored = createTrain({ seed: 77, saved: idSave });
  check(idRestored.layout.branches[0] && idRestored.layout.branches[0].id === 9,
    'a saved branch ID was reassigned');

  const dragTrain = createTrain({ seed: 77 });
  const dragBase = dragTrain.layout.basePieces.find((piece) => piece.kind === 'straight' && piece.len >= 16);
  const dragStart = poseOn(dragBase, 1), normal = { x: -Math.sin(dragBase.h), z: Math.cos(dragBase.h) };
  const dragAdded = dragTrain.addTrackFromDrag(
    dragStart.x, dragStart.z, dragStart.x + normal.x * 20, dragStart.z + normal.z * 20,
  );
  const dragBranch = dragTrain.layout.branches[0];
  check(dragAdded.ok && dragBranch && dragBranch.d === 8 && dragBranch.length === 16,
    'a drag near the straight end did not snap to a usable siding junction');
  if (dragBranch) {
    const straight = dragTrain.layout.pieces.find((piece) => piece.branchId === dragBranch.id
      && piece.kind === 'straight' && piece.next.length === 0);
    const end = poseOn(straight, straight.len);
    const extendedByDrag = dragTrain.addTrackFromDrag(
      end.x, end.z, end.x + Math.cos(straight.h) * 24, end.z + Math.sin(straight.h) * 24,
    );
    check(extendedByDrag.ok && dragBranch.length === 40, 'a drag from the siding end did not extend it');
    const extendedStraight = dragTrain.layout.pieces.find((piece) => piece.branchId === dragBranch.id
      && piece.kind === 'straight' && piece.next.length === 0);
    const extendedEnd = poseOn(extendedStraight, extendedStraight.len);
    const h = extendedStraight.h;
    const turnX = extendedEnd.x + Math.cos(h) * 8 - Math.sin(h) * 16;
    const turnZ = extendedEnd.z + Math.sin(h) * 8 + Math.cos(h) * 16;
    const extendedTurn = dragTrain.addTrackFromDrag(extendedEnd.x, extendedEnd.z, turnX, turnZ);
    check(extendedTurn.ok && dragBranch.path.some((leg) => leg.turn !== 0),
      'dragging left or right from the siding end did not add a curve');
  }

  const previewTrain = createTrain({ seed: 77 });
  const previewBase = previewTrain.layout.basePieces.find((piece) => piece.kind === 'straight' && piece.len >= 16);
  const previewStart = poseOn(previewBase, 1);
  const previewNormal = { x: -Math.sin(previewBase.h), z: Math.cos(previewBase.h) };
  const started = previewTrain.beginTrackDrag(previewStart.x, previewStart.z);
  const placed = previewTrain.updateTrackDrag(
    previewStart.x + previewNormal.x * 20, previewStart.z + previewNormal.z * 20,
  );
  check(started.ok && placed.ok && previewTrain.layout.branches[0].length === 16,
    'track was not present in the layout during the drag');
  const pulledBack = previewTrain.updateTrackDrag(
    previewStart.x + previewNormal.x * 12, previewStart.z + previewNormal.z * 12,
  );
  check(pulledBack.ok && previewTrain.layout.branches[0].length === 8,
    'pulling back did not remove the last preview piece');
  const removedPreview = previewTrain.updateTrackDrag(previewStart.x, previewStart.z);
  check(removedPreview.ok && previewTrain.layout.branches.length === 0,
    'pulling back to the start did not remove the preview');
  previewTrain.updateTrackDrag(
    previewStart.x + previewNormal.x * 20, previewStart.z + previewNormal.z * 20,
  );
  const keptPreview = previewTrain.finishTrackDrag(true);
  check(keptPreview.ok && previewTrain.layout.branches[0].length === 16,
    'releasing did not keep the live track preview');
  const previewStraight = previewTrain.layout.pieces.find((piece) => piece.branchId === keptPreview.id
    && piece.kind === 'straight' && piece.next.length === 0);
  const previewEnd = poseOn(previewStraight, previewStraight.len);
  previewTrain.beginTrackDrag(previewEnd.x, previewEnd.z);
  previewTrain.updateTrackDrag(
    previewEnd.x + Math.cos(previewStraight.h) * 24,
    previewEnd.z + Math.sin(previewStraight.h) * 24,
  );
  const canceledExtension = previewTrain.finishTrackDrag(false);
  check(!canceledExtension.ok && previewTrain.layout.branches[0].length === 16,
    'canceling an extension did not restore the original siding');

  const turningTrain = createTrain({ seed: 77 });
  const turningBase = turningTrain.layout.basePieces.find((piece) => piece.kind === 'straight' && piece.len >= 16);
  const turningStart = poseOn(turningBase, 1);
  const turningNormal = { x: -Math.sin(turningBase.h), z: Math.cos(turningBase.h) };
  const turningTangent = { x: Math.cos(turningBase.h), z: Math.sin(turningBase.h) };
  turningTrain.beginTrackDrag(turningStart.x, turningStart.z);
  turningTrain.updateTrackDrag(
    turningStart.x + turningNormal.x * 20,
    turningStart.z + turningNormal.z * 20,
  );
  const belowThreshold = turningTrain.updateTrackDrag(
    turningStart.x + turningNormal.x * 20 + turningTangent.x * 7,
    turningStart.z + turningNormal.z * 20 + turningTangent.z * 7,
  );
  check(belowThreshold.ok && turningTrain.layout.branches[0].path.length === 1,
    'a small sideways cursor movement turned the track before the threshold');
  const turned = turningTrain.updateTrackDrag(
    turningStart.x + turningNormal.x * 20 + turningTangent.x * 16,
    turningStart.z + turningNormal.z * 20 + turningTangent.z * 16,
  );
  const turningBranch = turningTrain.layout.branches[0];
  check(turned.ok && turningBranch.path.length === 2 && turningBranch.path[0].turn === -1,
    'moving sideways past the threshold did not add the expected left turn');
  const beforeTurn = turningTrain.layout.pieces.find((piece) => piece.branchId === turningBranch.id
    && piece.branchPart === 'straight-0');
  turningTrain.S.piece = beforeTurn.id;
  turningTrain.S.d = 4;
  const pulledAcrossTurn = turningTrain.updateTrackDrag(
    turningStart.x + turningNormal.x * 20 + turningTangent.x * 7,
    turningStart.z + turningNormal.z * 20 + turningTangent.z * 7,
  );
  check(pulledAcrossTurn.ok && turningBranch.path.length === 1 && turningBranch.length === 16
    && turningTrain.layout.pieces[turningTrain.S.piece].branchPart === 'straight-0' && turningTrain.S.d === 4,
    'pulling back across a turn did not remove the curve and latest straight');
  turningTrain.updateTrackDrag(
    turningStart.x + turningNormal.x * 20 + turningTangent.x * 16,
    turningStart.z + turningNormal.z * 20 + turningTangent.z * 16,
  );
  turningTrain.finishTrackDrag(true);
  const turnedSave = turningTrain.save();
  const turnedRestore = createTrain({ seed: 77, saved: turnedSave });
  check(JSON.stringify(turnedRestore.save()) === JSON.stringify(turnedSave),
    'a turned track path did not save and restore');
  const oldBranch = turnedSave.branches.map(({ path, ...branch }) => branch);
  const oldSave = { ...turnedSave, v: 2, branches: oldBranch };
  const migratedV2 = createTrain({ seed: 77, saved: oldSave });
  check(migratedV2.layout.branches[0].path.length === 1
    && migratedV2.layout.branches[0].path[0].length === oldBranch[0].length,
  'a v2 siding save did not migrate to a straight path');

  const reconnectTrain = createTrain({ seed: 5 });
  const reconnectBase = reconnectTrain.layout.basePieces[4];
  const reconnectStart = poseOn(reconnectBase, 8);
  const reconnectPoint = {
    x: reconnectStart.x + Math.cos(reconnectBase.h) * 20 + Math.sin(reconnectBase.h) * 12,
    z: reconnectStart.z + Math.sin(reconnectBase.h) * 20 - Math.cos(reconnectBase.h) * 12,
  };
  const reconnected = reconnectTrain.addTrackFromDrag(
    reconnectStart.x, reconnectStart.z, reconnectPoint.x, reconnectPoint.z,
  );
  const reconnectBranch = reconnectTrain.layout.branches.find((item) => item.id === reconnected.id);
  const reconnectEnd = reconnectTrain.layout.pieces.find((piece) => piece.branchId === reconnected.id
    && piece.branchPart === `straight-${reconnectBranch.path.length - 1}`);
  const throughJoin = reconnectEnd && along(reconnectTrain.layout,
    { piece: reconnectEnd.id, d: reconnectEnd.len - 0.1 }, 0.2);
  check(reconnected.ok && reconnected.connected && reconnectEnd && reconnectEnd.next.length === 1
    && throughJoin && !throughJoin.ended
    && reconnectTrain.layout.pieces[throughJoin.piece].branchId == null,
  'a siding that reconnected to the main track still ended at a stop');
  const reconnectedSave = reconnectTrain.save();
  const restoredConnection = createTrain({ seed: 5, saved: reconnectedSave });
  const restoredEnd = restoredConnection.layout.pieces.find((piece) => piece.branchId === reconnectBranch.id
    && piece.branchPart === `straight-${reconnectBranch.path.length - 1}`);
  check(restoredEnd && restoredEnd.next.length === 1,
    'a saved reconnection did not remain connected');

  return {
    pass: !problems.length,
    detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
      `switch routed to and from siding ${branch.id}; turns, pullback, save migration and main-track reconnection verified`,
  };
}
