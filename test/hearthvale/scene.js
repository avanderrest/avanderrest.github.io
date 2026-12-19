/* The page draws what the sim holds, and the villagers row on screen.

   Through the debug handle: a new lake on a fixed seed, the layers built (ground, water,
   rooms, roofs, people), a bedroom laid out through the handle — it goes up at once while
   nobody lives here — a first villager placed at its bed, a boathouse raised by them, and a
   fisher whose skiff crosses the lake, and the day and night light: the sky darkens and
   windows glow after dark. */
const H = window.__hearthvale, w = H.w;
const problems = [];
H.newGame(4242);
H.frame(); H.frame();   // the first frames build the layers

// the layers stand: ground and water on the empty clearing (the village starts with no homes),
// and a mesh per villager — of which there are none yet
const layers = H.layers;
for (const l of ['ground', 'water']) {
  if (!layers[l] || !layers[l].children.length) problems.push(`no ${l} layer on screen`);
}
if (H.people.size !== w.V.length) problems.push(`${H.people.size} people drawn for ${w.V.length} villagers`);

// a bedroom through the handle, near the green, and the villagers raise it
H.setTool({ kind: 'piece', t: 'bedroom' });
if (!H.tool || H.tool.t !== 'bedroom') problems.push('the bedroom tool did not set');
let spot = null;
for (let ring = 1; ring <= 8 && !spot; ring++) for (let dz = -ring; dz <= ring && !spot; dz++) for (let dx = -ring; dx <= ring && !spot; dx++) {
  if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
  for (let r = 0; r < 4; r++) {
    const f = w.fits('bedroom', w.GREEN.x + dx, w.GREEN.z + dz, r);
    if (f.ok && !f.loose) spot = { x: w.GREEN.x + dx, z: w.GREEN.z + dz, r };
  }
}
if (!spot) problems.push('no spot for a bedroom near the green');
else {
  const bed = w.place('bedroom', spot.x, spot.z, spot.r).piece;
  if (!bed.built) problems.push('the first bedroom did not go up at once while nobody lived here');
  const folk = w.placePerson(null);   // the first villager, into the first bed
  if (!folk.ok) problems.push('nobody could be placed in the first home: ' + folk.why);
  H.frame(); H.frame();
  for (const l of ['rooms', 'roofs']) {
    if (!layers[l] || !layers[l].children.length) problems.push(`no ${l} layer on screen`);
  }
  const roofs = layers.roofs.children.length;
  if (roofs < 1) problems.push(`${roofs} roofs for the first bedroom`);
  const bricks = layers.rooms.userData.bricks.mesh.count;
  if (bricks < 40) problems.push(`${bricks} bricks on screen`);
}

// a boathouse, then a fisher: their skiff crosses the lake
spot = null;
for (let ring = 1; ring <= 10 && !spot; ring++) for (let dz = -ring; dz <= ring && !spot; dz++) for (let dx = -ring; dx <= ring && !spot; dx++) {
  if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
  for (let r = 0; r < 4; r++) {
    const f = w.fits('boathouse', w.GREEN.x + dx, w.GREEN.z + dz, r);
    if (f.ok && !f.loose) spot = { x: w.GREEN.x + dx, z: w.GREEN.z + dz, r };
  }
}
if (!spot) problems.push('no spot for a boathouse near the green');
else {
  const boat = w.place('boathouse', spot.x, spot.z, spot.r).piece;
  H.fast(12);
  H.frame();
  if (!boat.built) problems.push('the boathouse was not built after 12 hours');
  const fisher = w.placePerson('fisher');
  if (!fisher.ok) problems.push('no fisher could be placed: ' + fisher.why);
  else {
    // into the work day, then watch for the skiff: the sim afloat, a skiff drawn under them
    w.S.hour = 9;
    let seen = false, afloat = null;
    for (let i = 0; i < 40 && !seen; i++) {
      H.fast(0.5);
      H.frame();
      afloat = w.V.find((v) => v.afloat);
      if (afloat && H.skiffs.size) seen = true;
    }
    if (!seen) problems.push(`no skiff ever appeared (fisher's task: ${fisher.v.task && fisher.v.task.k}, afloat ${!!fisher.v.afloat}, skiffs ${H.skiffs.size})`);
    else {
      const sk = H.skiffs.get(afloat.id);
      if (!sk) problems.push('the skiff map has no entry for the afloat villager');
      else if (Math.hypot(sk.m.position.x - afloat.x, sk.m.position.z - afloat.z) > 2) {
        problems.push('the skiff is not under its rower');
      }
    }
  }
}

// day and night: the sky darkens and the windows glow after dark
H.roofs(true);
w.S.hour = 12;
H.frame();
const daySky = H.scene.background.getHexString();
const dayGlow = layers.rooms.userData.glass.material.emissiveIntensity;
w.S.hour = 23;
H.frame();
const nightSky = H.scene.background.getHexString();
const nightGlow = layers.rooms.userData.glass.material.emissiveIntensity;
w.S.hour = 9;
if (daySky === nightSky) problems.push(`the sky is ${daySky} at noon and at night`);
if (nightGlow < 0.3) problems.push(`the windows glow ${nightGlow.toFixed(2)} at night`);
if (dayGlow > 0.05) problems.push(`the windows glow ${dayGlow.toFixed(2)} at noon`);
H.frame();

return JSON.stringify({ pass: !problems.length, detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
  `${layers.rooms.userData.bricks.mesh.count} bricks, ${layers.roofs.children.length} roofs, ${H.people.size} people; ` +
  `sky ${daySky} -> ${nightSky}, glow ${dayGlow.toFixed(2)} -> ${nightGlow.toFixed(2)}; skiff seen and under its rower` });
