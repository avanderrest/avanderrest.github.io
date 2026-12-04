/* Creator rooms chef service: cook, then one plate at a time to the closest hall dining
   table; a seated NPC can sit and eat a served plate; then the chef clears used plates
   back to the kitchen one at a time. Plates are conserved. */
const R = window.__rooms;
const problems = [];
const day = () => R.setTime('day');
const kitchenOf = () => R.sim.pieces.find((p) => p.t === 'kitchen');
const hallOf = () => R.sim.pieces.find((p) => p.t === 'hall');

// ---- Part 1: a lone chef cooks and serves one plate at a time to the hall ----
R.sim.load([]); R.setMode('build'); day(); R.ui.npc = 'maid';
R.pick('kitchen'); R.tapCell(2, 5, true);
R.pick('hall'); R.tapCell(2, 3, true);
R.pick('arch'); R.tapEdge('h', 2, 5, 1, true);
R.setTool('npc'); R.ui.npc = 'chef'; R.tapCell(2, 5, true); R.draw();

const hall1 = hallOf(), kitchen1 = kitchenOf(), dining1 = () => R.diningState(hall1);
if (!R.npcJob(0)) problems.push('the chef could not start');
let sawCook = false, sawCarry = false, sawServeTask = false, maxCarried = 0;
for (let i = 0; i < 400 && !(sawCook && sawCarry && sawServeTask && dining1().clean >= 1); i++) {
  R.animateNpcs(0.05);
  const c = R.npcStates().find((s) => s.t === 'chef');
  if (c && c.jobKind === 'chef' && !(c.work && c.work.task)) sawCook = true;
  if (c && c.hasPlate) sawCarry = true;
  if (c && c.work && c.work.task === 'serve') sawServeTask = true;
  maxCarried = Math.max(maxCarried, c && c.hasPlate ? 1 : 0);
}
if (!sawCook) problems.push('the chef never cooked at the stove');
if (!sawCarry) problems.push('the chef never carried a plate in hand');
if (!sawServeTask) problems.push('no serve task reached the hall table');
if (dining1().clean < 1) problems.push(`no plate set out on the hall table: ${JSON.stringify(dining1())}`);
if (maxCarried > 1) problems.push('carried more than one plate at a time');
// one served plate so far; nothing dirty, nothing in the kitchen yet
if (dining1().dirty !== 0 || dining1().eating !== 0) problems.push('table not clean before eating');

// ---- Part 2: a seated NPC sits and eats a served plate ----
R.sim.load([]); R.setMode('build'); day();
R.pick('hall'); R.tapCell(2, 3, true);
R.setTool('npc'); R.ui.npc = 'guard'; R.tapCell(3, 4, true); R.draw();
const hall2 = hallOf(), dining2 = () => R.diningState(hall2);
dining2().clean = 3;                          // pretend a chef has set plates out
let sawSit = false, sawEat = false, sawDirty = false, sawConserve = true;
for (let i = 0; i < 3600; i++) {         // up to 3 minutes: a guard may patrol a while before sitting down
  R.animateNpcs(0.05);
  const g = R.npcStates().find((s) => s.t === 'guard'), d = dining2();
  if (g && g.mode === 'sit' && g.seat && g.seat.key.startsWith('hall:')) sawSit = true;
  if (g && g.eating != null) sawEat = true;
  if (d.dirty > 0) sawDirty = true;
  if (d.clean < 0 || d.eating < 0 || d.dirty < 0 || d.clean + d.eating + d.dirty > 3) sawConserve = false;
  if (sawDirty) break;
}
if (!sawSit) problems.push('nobody sat at a hall dining table');
if (!sawEat) problems.push('nobody sat and ate a served plate');
if (!sawDirty) problems.push('no dirty plate was left after eating');
if (!sawConserve) problems.push('plates were not conserved');

// ---- Part 3: the chef clears used plates back to the kitchen one at a time ----
R.sim.load([]); R.setMode('build'); day();
R.pick('kitchen'); R.tapCell(2, 5, true);
R.pick('hall'); R.tapCell(2, 3, true);
R.pick('arch'); R.tapEdge('h', 2, 5, 1, true);
R.setTool('npc'); R.ui.npc = 'chef'; R.tapCell(2, 5, true); R.draw();
const hall3 = hallOf(), kitchen3 = kitchenOf();
const dining3 = () => R.diningState(hall3), kplates3 = () => R.kitchenPlateState(kitchen3).plates;
const chefIdx = R.sim.npcs.findIndex((n) => n.t === 'chef');
dining3().dirty = 2;                          // two used plates waiting on the table
R.npcJob(chefIdx);
let sawRetrieve = false, sawReturn = false, sawKitchen = false, maxInHand = 0, negative = false;
for (let i = 0; i < 600 && kplates3() < 2; i++) {
  R.animateNpcs(0.05);
  const c = R.npcStates().find((s) => s.t === 'chef'), d = dining3();
  if (c && c.work && c.work.task === 'retrieve') sawRetrieve = true;
  if (c && c.work && c.work.task === 'return') sawReturn = true;
  if (c && c.hasPlate && c.plateTask === 'return') maxInHand = Math.max(maxInHand, 1);
  if (kplates3() > 0) sawKitchen = true;
  if (d.dirty < 0 || d.clean < 0 || d.eating < 0 || kplates3() < 0) negative = true;
}
if (!sawRetrieve) problems.push('the chef never went to clear a used plate');
if (!sawReturn) problems.push('no return task reached the kitchen');
if (!sawKitchen) problems.push('no plate was carried back to the kitchen');
if (kplates3() !== 2) problems.push(`kitchen has ${kplates3()} plates, wanted 2`);
if (dining3().dirty !== 0) problems.push('a used plate was left on the table');
if (maxInHand > 1) problems.push('carried back more than one plate at a time');
if (negative) problems.push('a plate count went negative');

// ---- Part 4: the home kitchen and dining room share the same chef service ----
let homeServed = false;
R.sim.load([]); R.setMode('build'); day();
R.pick('home_kitchen'); R.tapCell(2, 5, true);
R.pick('home_dining'); R.tapCell(2, 4, true);
R.pick('arch'); R.tapEdge('h', 2, 5, 1, true);
R.setTool('npc'); R.ui.npc = 'chef'; R.tapCell(2, 5, true); R.draw();
const homeDining = R.sim.pieces.find((p) => p.t === 'home_dining');
if (!homeDining) problems.push('the home dining room did not go down');
else if (!R.npcJob(0)) problems.push('the chef could not start in the home kitchen');
else {
  for (let i = 0; i < 600 && !homeServed; i++) {
    R.animateNpcs(0.05);
    if (R.diningState(homeDining).clean > 0) homeServed = true;
  }
  if (!homeServed) problems.push('the chef never served the home dining table');
}

return JSON.stringify({
  pass: !problems.length,
  detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
    `cook ${sawCook} carry ${sawCarry} serve ${sawServeTask} | sit ${sawSit} eat ${sawEat} dirty ${sawDirty} ` +
    `| clear ${sawRetrieve} return ${sawReturn} kitchen ${sawKitchen} kitchenPlates ${kplates3()} home ${homeServed}`,
});
