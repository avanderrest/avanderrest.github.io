/* Every backdrop on the Scene card can be picked, is saved, and leaves the track readable;
   and with the testing switch off, scenes cost shards like balls.

   Opens the card from the top bar, checks every scene's preview painted something, then
   picks each scene by its button and, with the world frozen mid-run, reads pixels back:
   the tube under the middle of the screen must still be lit, and the backdrop away from the
   track must stay dark overall (its median), or the glow of the track and ball is lost. */
return (async () => {
  const N = window.__neonRoll;
  const problems = [], notes = [];
  const frames = (n) => new Promise((r) => { const f = () => (--n ? requestAnimationFrame(f) : r()); requestAnimationFrame(f); });
  const lumOf = (d, i) => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];

  N.freeScenes(true);           // every scene open for the look of them; buying is checked below
  N.start('airtime', { seed: 777 });
  N.freeze(false);
  await frames(70);            // let any flash left by an earlier case fade (effects only run unfrozen)
  N.freeze(true);
  N.step(4);
  await frames(3);

  // the card, and its previews
  document.getElementById('btn-scene').click();
  await frames(4);
  const buttons = [...document.querySelectorAll('#scenes-list .scene')];
  if (buttons.length < 6) problems.push(`the Scene card shows ${buttons.length} scenes, not 6`);
  for (const b of buttons) {
    const c = b.querySelector('canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let lit = 0;
    for (let i = 0; i < d.length; i += 4 * 7) if (lumOf(d, i) > 30) lit++;
    if (lit < 20) problems.push(`the ${b.dataset.scene} preview is blank`);
  }

  const cv = document.getElementById('screen'), g = cv.getContext('2d');
  const ids = buttons.map((b) => b.dataset.scene);
  for (const id of ids) {
    document.getElementById('btn-scene').click();
    await frames(1);
    document.querySelector(`#scenes-list .scene[data-scene="${id}"]`).click();
    document.querySelector('#scenes .close').click();
    if (N.save.scene !== id) { problems.push(`picking ${id} left the scene at ${N.save.scene}`); continue; }
    await frames(3);

    const { W, H, DPR } = N.view, cam = N.cam;
    const sx = (X) => (X - cam.x) * cam.s + W / 2, sy = (Y) => H / 2 - (Y - cam.y) * cam.s;
    const px = (x, y, r) => {
      const d = g.getImageData(Math.round(x * DPR) - r, Math.round(y * DPR) - r, r * 2 + 1, r * 2 + 1).data;
      let best = 0;
      for (let i = 0; i < d.length; i += 4) best = Math.max(best, lumOf(d, i));
      return best;
    };
    let tube = -1;
    for (let k = 0; k < 40 && tube < 0; k++) {
      const X = cam.x + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 20, gr = N.ground(X);
      if (gr && sy(gr.y) > 8 && sy(gr.y) < H - 8) tube = px(sx(X), sy(gr.y), 4);
    }
    // the backdrop: a grid of points well clear of the track and the gold rails
    const whole = g.getImageData(0, 0, cv.width, cv.height).data, back = [];
    for (let x = 20; x < W - 20; x += W / 24) {
      const gr = N.ground(cam.x + (x - W / 2) / cam.s), ty = gr ? sy(gr.y) : -999;
      for (let y = 20; y < H - 20; y += H / 16) {
        if (Math.abs(y - ty) < 60) continue;
        back.push(lumOf(whole, (Math.round(y * DPR) * cv.width + Math.round(x * DPR)) * 4));
      }
    }
    back.sort((a, b) => a - b);
    const median = Math.round(back[back.length >> 1] || 0);
    if (tube < 180) problems.push(`${id}: the tube is not lit (${Math.round(tube)})`);
    if (median > 70) problems.push(`${id}: the backdrop is too bright to glow over (median ${median})`);
    notes.push(`${id} tube ${Math.round(tube)} back ${median}`);
  }

  // it is saved
  const stored = JSON.parse(localStorage.getItem('neon-roll-save-v1') || '{}');
  if (stored.scene !== ids[ids.length - 1]) problems.push(`the scene was not saved (${stored.scene})`);
  if (ids[0] !== 'aurora') problems.push(`the first (default) scene is ${ids[0]}, not aurora`);

  // with the testing switch off: locked until bought, bought with shards, then kept
  const save = N.save, keep = { shards: save.shards, owned: save.scenesOwned.slice(), scene: save.scene };
  N.freeScenes(false);
  save.scenesOwned = ['aurora']; save.scene = 'aurora'; save.shards = 100;
  document.getElementById('btn-scene').click();
  await frames(1);
  const btn = (id) => document.querySelector(`#scenes-list .scene[data-scene="${id}"]`);
  if (!btn('disco').disabled) problems.push('Disco Floor (600) was not locked with 100 shards');
  if (btn('city').disabled) problems.push('Neon City (80) was locked with 100 shards');
  btn('city').click();
  if (save.scene !== 'city' || save.shards !== 20 || !save.scenesOwned.includes('city')) problems.push(`buying Neon City left scene ${save.scene}, ${save.shards} shards, owned ${save.scenesOwned}`);
  btn('aurora').click(); btn('city').click();
  if (save.shards !== 20) problems.push(`picking an owned scene again cost shards (${save.shards})`);
  if (!/◆ 600/.test(btn('disco').textContent)) problems.push('a locked scene does not show its price');
  notes.push(`bought Neon City for 80, ${save.shards} left; Disco Floor locked`);
  Object.assign(save, { shards: keep.shards, scenesOwned: keep.owned, scene: 'aurora' });
  document.querySelector('#scenes .close').click();
  N.freeze(false);
  return JSON.stringify({ pass: problems.length === 0, detail: `${problems.join('; ') || 'ok'} | ${notes.join('; ')}` });
})();
