import { createVillage } from '../../village-sim/sim.js';

function buildFoundation(w, size) {
  for (let y = 2; y < w.MH - size; y++) for (let x = 1; x < w.MW - size; x++) {
    if (w.whyNot('foundation', x, y, size, size)) continue;
    if (!w.build('foundation', x, y, size, size)) return w.P[w.P.length - 1];
  }
  return null;
}

function buildShortcut(w, kind, size) {
  for (let y = 2; y < w.MH - size; y++) for (let x = 1; x < w.MW - size; x++) {
    if (w.whyNot(kind, x, y, size, size)) continue;
    if (!w.build(kind, x, y, size, size)) return w.P[w.P.length - 1];
  }
  return null;
}

function addObject(w, p, kind) {
  for (const c of w.inner(p)) {
    if (!w.placeObject(kind, w.cx(c), w.cy(c))) return;
  }
  throw new Error('Could not place ' + kind + ' in ' + p.kind);
}

export default function () {
  const problems = [];
  const w = createVillage({});
  w.seedDice(19);
  w.newGame(4242);
  if (w.P.some((p) => p && p.kind === 'depot') || w.KINDS.depot) problems.push('Lane End or its job definition still exists');
  if (w.pop() !== 3 || w.WANTS.some((want) => want.id === 'pop8' || want.id === 'pop12')) problems.push('the village still has newcomer growth');

  const cottage = buildFoundation(w, 5);
  if (!cottage) return { pass: false, detail: 'Could not build a foundation' };
  if (w.assignUse(cottage, 'cottage')) problems.push('could not assign a foundation as a cottage');
  if (w.bedsOf(cottage) !== 0) problems.push('an empty custom cottage already has beds');
  addObject(w, cottage, 'bed');
  addObject(w, cottage, 'bed');
  addObject(w, cottage, 'bed');
  if (w.bedsOf(cottage) !== 3 || w.residents(cottage).length !== 3) problems.push('beds did not house one villager each');
  if (!w.removeObject(cottage, 0)) problems.push('a bed in use could be removed');

  w.S.standing = 2;
  const tearoom = buildFoundation(w, 5);
  if (!tearoom) return { pass: false, detail: problems.concat('Could not build a second foundation').join('; ') };
  if (w.assignUse(tearoom, 'tearoom')) problems.push('could not assign a foundation as a tea room');
  if (w.jobsOf(tearoom) !== 0) problems.push('an unfurnished tea room has jobs');
  if (w.stockCap(tearoom) !== 0) problems.push('an unfurnished tea room has stock capacity');
  addObject(w, tearoom, 'counter');
  addObject(w, tearoom, 'shelf');
  addObject(w, tearoom, 'table');
  addObject(w, tearoom, 'chair');
  addObject(w, tearoom, 'chair');
  if (w.jobsOf(tearoom) !== 1) problems.push('a counter did not create one job');
  if (w.stockCap(tearoom) !== 18) problems.push('a shelf did not add stock capacity');
  if (w.def(tearoom).meets.company !== 20) problems.push('tables and chairs did not add company service');
  if (w.objectWhy('bed', w.cx(w.inner(tearoom)[0]), w.cy(w.inner(tearoom)[0])) == null) problems.push('a bed fit in a tea room');
  if (w.hire(w.V[0], tearoom)) problems.push('could not hire into a furnished tea room');
  if (!w.removeObject(tearoom, 0)) problems.push('a staffed counter could be removed');

  w.S.purse += 1000;
  const shortcut = buildShortcut(w, 'grocer', 5);
  if (!shortcut) return { pass: false, detail: problems.concat('Could not build a shortcut grocer').join('; ') };
  const baseStock = w.stockCap(shortcut);
  addObject(w, shortcut, 'shelf');
  if (w.stockCap(shortcut) !== baseStock + 18) problems.push('a shelf did not add stock capacity to a shortcut room');
  const baseJobs = w.jobsOf(shortcut);
  addObject(w, shortcut, 'counter');
  if (w.jobsOf(shortcut) !== baseJobs + 1) problems.push('a counter did not add a job to a shortcut room');

  const supply = createVillage({});
  supply.newGame(2468);
  const grocer = buildShortcut(supply, 'grocer', 5);
  const allotment = buildShortcut(supply, 'allotment', 5);
  if (!grocer || !allotment) problems.push('could not build a local supplier and shop');
  else {
    supply.hire(supply.V[0], allotment);
    supply.hire(supply.V[1], grocer);
    allotment.stock.veg = 12;
    allotment.stock.groceries = 12;
    supply.S.t = 8.95;
    supply.tick(0.1);
    if (!(grocer.stock.veg > 0) || !(grocer.stock.groceries > 0)) problems.push('allotment stock did not reach the grocer directly');
    if (allotment.stock.veg >= 12 || allotment.stock.groceries >= 12) problems.push('direct restocking did not debit the allotment stock');
  }

  const fixedPopulation = createVillage({});
  fixedPopulation.newGame(4321);
  if (!buildShortcut(fixedPopulation, 'cottage', 5)) problems.push('could not build the spare beds for the no-arrivals check');
  fixedPopulation.S.standing = 2;
  for (const villager of fixedPopulation.V) villager.mood = 100;
  fixedPopulation.S.t = 6.9;
  fixedPopulation.tick(0.2);
  if (fixedPopulation.pop() !== 3) problems.push('new villagers arrived despite the fixed population rule');

  const saved = JSON.stringify(w.serialize());
  const restored = createVillage({});
  restored.restore(JSON.parse(saved));
  if (JSON.stringify(restored.serialize()) !== saved) problems.push('furnishings did not survive save and restore');

  return {
    pass: !problems.length,
    detail: (problems.length ? problems.join('; ') + '; ' : '') +
      `empty shell assigned, ${w.bedsOf(cottage)} beds, local allotment supply tested, fixed population checked, ${w.jobsOf(tearoom)} custom counter job, ${w.stockCap(shortcut)} shortcut stock capacity, ${w.jobsOf(shortcut)} shortcut jobs`,
  };
}
