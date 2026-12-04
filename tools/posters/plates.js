/* How each game is photographed for its poster: tools/posters/build.js opens the page at
   `size` (default 720x960, 3:4, always at 2x), waits `settle` ms, runs `before` in the
   page, runs `pieces` (which may return { name: dataURL } for pictures the game paints
   itself, saved as _plates/<slug>-<name>.png), hides every control but `canvas`, runs
   `drive`, waits `wait` ms, and shoots.
   `before` and `drive` are bodies of async functions; the game's debug handle is the way
   in. Leave room at the top for the title: designs.js lays it there. */
'use strict';

const tick = (ms) => `await new Promise((r) => setTimeout(r, ${ms}));`;

module.exports = {
  'hearthvale': {
    canvas: '#screen',
    // a small village round the green, grown for a couple of days
    before: `const H = window.__hearthvale, w = H.w;
      w.newGame(4242);
      const G = w.GREEN;
      const put = (t, x, z, r = 0) => w.place(t, G.x + x, G.z + z, r);
      w.S.renown = 60;
      const fails = [];
      // each building on the nearest open ground to the green, spiralling out
      for (const t of ['bedroom', 'bedroom', 'bedroom', 'kitchen', 'dining', 'woodcutter', 'bakery', 'forge', 'tavern', 'barn', 'well']) {
        let ok = false;
        for (let ring = 2; ring < 14 && !ok; ring++) for (let dx = -ring; dx <= ring && !ok; dx++) for (const dz of [-ring, ring]) {
          if (ok) break;
          const r = put(t, dx, dz, 0); if (r.ok) ok = true;
          else { const r2 = put(t, dz, dx, 0); if (r2.ok) ok = true; }
        }
        if (!ok) fails.push(t);
      }
      window.__posterFails = fails;
      put('flowers', -1, 1); put('flowers', 1, 1); put('bench', 2, 2); put('lamp', -2, 2);
      for (let i = 0; i < 4; i++) w.addPerson(null);
      let done = false;
      for (let dz = 3; dz < 10 && !done; dz++) for (let dx = -9; dx < 4 && !done; dx++)
        if (w.plotFits('field', G.x + dx, G.z + dz, G.x + dx + 3, G.z + dz + 3).ok) { w.paint('field', G.x + dx, G.z + dz, G.x + dx + 3, G.z + dz + 3); done = true; }
      w.grant && w.grant(500);
      H.fast(24 * 4); H.fast(((13 - JSON.parse(H.text()).hour) % 24 + 24) % 24); H.roofs(true);`,
    drive: `const H = window.__hearthvale, G = H.w.GREEN;
      const b = H.w.P.filter((p) => p.built && p.t !== 'cart');
      const mx = b.reduce((a, p) => a + p.x, 0) / b.length, mz = b.reduce((a, p) => a + p.z, 0) / b.length;
      H.look(mx + 1, mz + 2, 44, 0.65, 0.68); ${tick(1500)}
      return H.w.P.filter((p) => p.built).length + ' built of ' + H.w.P.length + '; ' + window.__posterFails.join(', ');`,
    wait: 1500,
  },
  'neon-roll': {
    canvas: '#screen',
    // the menu (no HUD), on the Vapor Plaza backdrop with its sun
    before: `const N = window.__neonRoll; N.freeScenes(true);
      document.getElementById('btn-scene').click(); ${tick(300)}
      document.querySelector('#scenes-list .scene[data-scene="vapor"]').click(); ${tick(200)}
      document.querySelector('#scenes .close').click(); ${tick(1500)}`,
  },
  'wizz-delivery': {
    canvas: 'canvas.gl',
    settle: 4000,
  },
  'pocket-express': {
    canvas: '#screen',
    drive: `const T = window.__train, { camera, controls } = T.three;
      const c = T.cars[0].position;
      // the train low in the picture, the loop and its trees behind it
      controls.target.set(c.x - 4, 0.6, c.z - 5);
      camera.position.set(c.x + 11, 9, c.z + 13);
      controls.update(); ${tick(1500)}`,
    wait: 400,
  },
  'creator-rooms': {
    canvas: '#screen',
    // a small keep: throne room, great hall, barracks, kitchen, library and armoury, opened
    // into each other with arches, torches on the walls, its people at work, trees round it
    before: `const R = window.__rooms, sim = R.sim;
      sim.load([]); R.setMode('build'); R.setTool('place'); R.ui.floor = 0;
      const rooms = [['throne_room', 4, 3, 0], ['hall', 6, 3, 0], ['barracks', 4, 5, 0], ['kitchen', 6, 5, 0],
        ['library', 6, 6, 0], ['armoury', 2, 3, 0], ['dormitory', 2, 4, 0], ['corridor', 3, 5, 0], ['corridor', 3, 6, 0]];
      const fails = [];
      for (const [t, x, z, r] of rooms) if (sim.place(t, x, z, r) < 0) fails.push(t);
      // an arch on one wall between each pair of rooms that touch
      const joined = new Set(), owner = (x, z) => sim.pieceAt(x, z);
      for (let z = 0; z < 12; z++) for (let x = 0; x < 12; x++) for (const r of [0, 1]) {
        const a = owner(x, z), b = r ? owner(x, z - 1) : owner(x - 1, z);
        if (a < 0 || b < 0 || a === b) continue;
        const key = Math.min(a, b) + '-' + Math.max(a, b);
        if (joined.has(key)) continue;
        const n = sim.pieces.length;
        if (sim.place('arch', x, z, r) >= 0) { if (sim.pieces[sim.pieces.length - 1].both) joined.add(key); else sim.undo(); }
        if (sim.pieces.length !== n && !joined.has(key)) sim.undo();
      }
      for (const [x, z, r] of [[4, 3, 0], [7, 3, 1], [4, 6, 0], [7, 6, 1]]) sim.place('torch', x, z, r);
      for (const [t, x, z, r] of [['royal', 4, 3, 2], ['guard', 5, 4, 1], ['guard', 4, 5, 0], ['chef', 6, 5, 2],
        ['librarian', 7, 6, 0], ['blacksmith', 2, 3, 0], ['maid', 6, 3, 1], ['merchant', 7, 4, 3]]) if (sim.placeNpc(t, x, z, r) < 0) fails.push(t);
      for (const [t, x, z] of [['tree', 1, 1], ['tree', 9, 2], ['tree', 10, 6], ['tree', 1, 8], ['tree', 9, 9], ['shrub', 8, 4],
        ['shrub', 2, 6], ['flowers', 8, 6], ['flowers', 5, 7], ['path', 5, 8], ['path', 5, 9], ['path', 5, 10], ['shrub', 8, 8]]) sim.place(t, x, z, 0);
      R.setTime('day'); R.draw();
      window.__posterFails = fails.join(', ') + ' | arches ' + joined.size;`,
    drive: `const R = window.__rooms, { camera, controls } = R.three, V = camera.position.constructor;
      // aim at the middle of everything the castle drew, the rooms just under the title
      let cx = 0, cz = 0, n = 0;
      R.castle.group.updateMatrixWorld(true);
      R.castle.group.traverse((o) => { if (o.isMesh) { const p = o.getWorldPosition(new V()); cx += p.x; cz += p.z; n++; } });
      cx /= n; cz /= n;
      controls.target.set(cx - 2, 0, cz + 3); camera.position.set(cx + 14, 38, cz + 37);
      controls.update(); R.draw(); ${tick(1200)}
      return window.__posterFails + ' | centre ' + cx.toFixed(1) + ',' + cz.toFixed(1);`,
    wait: 800,
  },
  'willow-mere': {
    canvas: '#wm-lake',
    before: `document.querySelector('dialog[open] button, .wm-start, [data-close]')?.click();`,
  },
  'donut-works': {
    canvas: '#floor',
    // a short line making pink sprinkled donuts, seen at an angle
    before: `const D = window.__donut;
      document.getElementById('overlay').hidden = true;
      D.fresh(); D.grant(100000);
      const u = D.factory.unlocked; u.machines.push('glazer', 'topper'); u.glazes.push('pink'); u.tops.push('sprinkles');
      D.place(1, 3, 'mixer', 0); D.belt(2, 3, 0); D.place(3, 3, 'press', 0); D.belt(4, 3, 0);
      D.place(5, 3, 'fryer', 0); D.belt(6, 3, 0); window.__posterFails = [D.place(7, 3, 'glazer', 0), D.place(9, 3, 'topper', 0)].join(); D.belt(8, 3, 0);
      D.belt(10, 3, 0); D.place(11, 3, 'counter', 0);
      D.setSpeed(1); D.step(20); D.draw();`,
    // the game's own painter (paint.js), drawing a box of finished donuts
    pieces: `const P = await import('/donut-works/paint.js');
      for (let i = 0; i < 50 && !P.picturesReady('pink'); i++) await new Promise((r) => setTimeout(r, 100));
      const out = {};
      const box = { pink: ['sprinkles'], choc: ['chips'], lemon: ['bee'], blue: ['crown'], mint: ['candle'], raspberry: ['eyes'], sugar: [], maple: ['bacon'] };
      for (const [glaze, tops] of Object.entries(box)) {
        P.glazeLayer(glaze); ${tick(30)}
        const c = document.createElement('canvas'); c.width = c.height = 260;
        P.drawDonut(c.getContext('2d'), 128, 124, { stage: 'donut', glaze, tops }, 232);
        out['donut-' + glaze] = c.toDataURL();
      }
      return out;`,
    // the whole line side on, mixer to counter left to right, as big as it fits a wide window
    drive: `const D = window.__donut; D.tilt(36);
      const fits = (zoom) => {
        let best = null;
        for (let x = -8; x <= 8; x += 0.5) for (let z = -8; z <= 8; z += 0.5) {
          D.look(zoom, x, z); D.draw();
          const p = D.tileToClient(6, 3), d = Math.hypot(p.x - innerWidth / 2, p.y - innerHeight * 0.56);
          if (!best || d < best.d) best = { d, x, z };
        }
        D.look(zoom, best.x, best.z); D.draw();
        const l = D.tileToClient(1, 3).x, r = D.tileToClient(11, 3).x;
        return { ...best, zoom, ok: l > innerWidth * 0.07 && r < innerWidth * 0.93 };
      };
      // zoom is the camera's distance (1 = fitted): come in from far until the ends would fall off
      let pick = fits(1.2);
      for (let zoom = 1.15; zoom > 0.2; zoom -= 0.03) { const t = fits(zoom); if (!t.ok) break; pick = t; }
      D.look(pick.zoom, pick.x, pick.z); D.draw(); ${tick(1200)}
      return JSON.stringify(pick) + ' glazer,topper placed: ' + window.__posterFails;`,
    size: [1280, 520],
  },
  'backing-band': {
    canvas: '#band',
    size: [960, 600],
    before: `document.querySelector('dialog[open] button')?.click(); window.__game.selectSong('streetlight-anthem');`,
    // the stage at its own pixels (116x30): the shot above stretches it to the window's shape
    pieces: `${tick(600)} return { stage: document.getElementById('band').toDataURL() };`,
  },
  'image-studio': {
    canvas: '#stageCanvas',
    // the same photo through a few of its own presets
    pieces: `const out = {};
      const cards = [...document.querySelectorAll('.pz-card')];
      for (const name of ['Original', 'Candy Cutout', 'Balloon Dawn', 'Storybook', 'Glossy Pop', 'Dusk Teal', 'Instant Film']) {
        const card = cards.find((c) => c.textContent.trim().startsWith(name));
        if (!card) continue;
        card.click(); ${tick(1800)}
        out[name.toLowerCase().replace(/ /g, '-')] = document.getElementById('stageCanvas').toDataURL('image/png');
      }
      cards.find((c) => c.textContent.trim().startsWith('Original'))?.click(); ${tick(1500)}
      return out;`,
  },
  'photo-splats': {
    canvas: '#ps-view',
    settle: 2500,
    // the peacock, turned a little off the photo's own view so the hedge falls away behind it
    before: `const G = window.__splats; await G.openGallery('peacocks');
      G.sim.S.settings.sway = false;`,
    drive: `const G = window.__splats, c = G.sim.S.cam;
      c.yaw = 0.34; c.pitch = -0.12; c.dist *= 0.8; c.panX = -0.04 * c.base; c.panY = -0.1 * c.base; ${tick(2500)}
      return G.text();`,
    wait: 1200,
  },
  'hollowmarch': {
    canvas: 'canvas.board3d',
    // the table mid-wave: towers along the roads, a wall bending them, the keep raised twice,
    // the horde on the road and the next wave on its shelf
    before: `const H = window.__hollowmarch;
      document.getElementById('overlay').hidden = true;
      H.newGame();
      H.state().gold = 5000;
      for (const [x, y, t] of [[5,6,'tower'],[6,6,'smithy'],[3,6,'barracks'],[4,5,'chapel'],[2,3,'wall'],[2,4,'wall'],[3,4,'wall'],[4,4,'wall'],[6,3,'ballista'],[1,5,'mage'],[6,1,'tower'],[5,3,'tower'],[1,2,'tower']]) H.place(x, y, t);
      H.place(7, 7, 'keep'); H.place(7, 7, 'keep');
      H.state().gold = 640;`,
    drive: `const H = window.__hollowmarch;
      // the scene's canvas is see-through over the page's wooden table, which the plate hides:
      // lay the wood under the canvas itself
      document.querySelector('canvas.board3d').style.background = 'url(assets/ui/wood.jpg) 0 0 / 530px 124px repeat';
      H.setSpeed(0); H.state().wave = 10; H.startWave(); H.step(13); H.setSpeed(0.0001);
      document.getElementById('overlay').hidden = true;
      ${tick(1200)}
      return H.text();`,
    wait: 400,
  },
  'glowbound': {
    canvas: '#screen',
    // Thorns: a grown blob drifting in the big right-hand cave, cold rock, a drip, lava and the glow
    // (Glowbound was Wax & Wane until 2026-12-04)
    before: `const X = window.__wax; X.load(4); X.born();
      document.querySelectorAll('.modal').forEach((m) => { m.hidden = true; });`,
    drive: `const X = window.__wax, S = X.S, c = (n) => n * 24 + 12;
      S.size = 8;
      // the camera follows the blob; hold both where the picture wants them, after the game's
      // own frame, and paint again
      const hold = () => {
        Object.assign(S.blob, { x: c(56.5), y: c(16.8), vx: 70, vy: -30 });
        X.cam.x = c(56.5); X.cam.y = c(19); X.cam.z = 1.2; X.draw();
        requestAnimationFrame(hold);
      };
      requestAnimationFrame(hold); ${tick(1500)}
      return X.text();`,
    wait: 300,
  },
  'machine-imaginaire': {
    canvas: '#art',
    // the wall tile's own colours (cream paper, teal, rust, navy), then a few styles at the
    // canvas's own 2400x1500, drawn still; the circle limit is the hero
    before: `const M = window.__machine; await M.ready3d();
      M.S.photo = { pal: M.sim.canon([
        { hex: '#efebe3', w: 0.42 }, { hex: '#2a7f86', w: 0.18 }, { hex: '#d9442a', w: 0.16 },
        { hex: '#1f3b57', w: 0.12 }, { hex: '#7fb5b3', w: 0.12 } ]), lum: null, tone: null, name: null };`,
    pieces: `const M = window.__machine, out = {};
      for (const [style, seed] of [['dunham', 'poster-3'], ['zebra', 'poster-2'], ['riley', 'poster'], ['kelly', 'poster'], ['vasarely', 'poster'], ['escher', 'poster'], ['coxeter', 'poster'], ['hobbs', 'poster']]) {
        M.render({ seed, style }); ${tick(300)}
        out[style] = document.getElementById('art').toDataURL('image/png');
      }
      M.render({ seed: 'poster-3', style: 'dunham' }); ${tick(300)}
      return out;`,
    drive: `document.getElementById('art').style.objectFit = 'cover';`,
  },
  'reedwater': {
    canvas: '#screen',
    // a pink dawn out on the long lake: Isla rowing home with a line of ducklings behind her,
    // the duck waiting by the reeds, a hedgehog adrift on its log, the far shore's pines
    before: `const L = window.__reed, w = L.w;
      document.getElementById('dl-help').close();
      w.newGame(4242);
      for (const [k, n] of Object.entries({ wood: 80, nails: 60 })) w.give(k, n);
      w.S.money = 500;
      const c = w.S.camp, cands = [];
      for (let z = 3; z < w.H - 3; z++) for (let x = 3; x < w.W - 3; x++) if (w.ground[w.idx(x, z)] === 0 && w.landDist[w.idx(x, z)] <= 1 && w.region[w.idx(x, z)] === 1) cands.push({ x: x + 0.5, z: z + 0.5, d: Math.hypot(x - c.x, z - c.z) });
      cands.sort((a, b) => a.d - b.d);
      const spot = cands.find((q) => w.fits('dock', q.x, q.z).ok);
      const up = () => { for (const o of w.builds()) { if (!o.done) { o.left = 0.01; for (let i = 0; i < 300 && !o.done; i++) { if (!w.P.cur && !w.P.queue.length) w.act('build', o.id); w.step(0.1); } } } };
      w.place('dock', spot.x, spot.z); up(); const boat = w.place('boat', 0, 0).thing; up();
      w.act('row', boat.id); for (let i = 0; i < 300 && !w.P.inBoat; i++) w.step(0.1);
      // out by the duck's nest, rowing toward it with three ducklings in her wake
      const n = w.S.nests.duck;
      let p = null;
      for (let r = 9; r < 20 && !p; r++) for (let a = 0; a < 6.28 && !p; a += 0.3) { const x = n.x + Math.cos(a) * r, z = n.z + Math.sin(a) * r; if (w.sdAt(x, z) > 3.5) p = { x, z }; }
      Object.assign(w.P, { x: p.x, z: p.z }); Object.assign(w.P.b, { a: Math.atan2(n.z - p.z, n.x - p.x), vx: 0, vz: 0, w: 0 });
      const ys = w.S.young.filter((y) => y.kind === 'duckling');
      ys.forEach((y, i) => { y.state = 'follow'; y.x = p.x - Math.cos(w.P.b.a) * (2 + i); y.z = p.z - Math.sin(w.P.b.a) * (2 + i); w.S.chain.push(y.id); });
      const f = w.S.friends[0]; f.rx = p.x + 4; f.rz = p.z + 3;
      w.S.t = Math.floor(w.S.t / 24) * 24 + 24 + 6.6;
      w.row({ L: true, R: true });
      for (let i = 0; i < 60; i++) w.step(1 / 30);
      L.loop.stop();
      L.rebuild(true);`,
    drive: `const L = window.__reed;
      L.cam.yaw = L.w.P.face + Math.PI + 0.5; L.cam.dist = 22; L.cam.pitch = 0.55;
      for (let i = 0; i < 80; i++) L.frame(0.05); ${tick(500)}
      return L.text();`,
    wait: 400,
  },
  'the-garden-shed': {
    canvas: '#scene',
    // inside the shed: a full urn of roses, tulips and sweet peas on the bench, the shelves
    // stocked behind it, the garden through the window, the cat asleep on the stool
    before: `const G = window.__gardenShed;
      const S = G.fresh();
      S.bucket = ['rose-red', 'rose-pink', 'tulip-yellow', 'daisy-white', 'sweetpea-pink', 'sunflower-yellow', 'lavender-purple', 'hyacinth-blue', 'iris-purple', 'dahlia-orange']
        .map((k) => ({ k, n: 3, age: 0 }));
      S.bench = { vase: 'urn', stems: ['rose-red', 'rose-pink', 'sweetpea-pink', 'tulip-yellow', 'daisy-white', 'dahlia-pink', 'rose-red'], ribbon: 'pink' };
      S.shop.paused = true;
      S.flags.goalsDone = true;
      G.render();`,
    drive: `const G = window.__gardenShed;
      G.aim([64, 162, 470], [8, 98, -28]); ${tick(900)}
      return G.text();`,
    wait: 600,
  },
  'letters-to-ashfield': {
    canvas: '#screen',
    // the green on a spring morning: the church tower over the pond and the willow island,
    // villagers about their routines, Wren on the green with the bag
    before: `const L = window.__ashfield, w = L.w;
      for (const d of document.querySelectorAll('dialog[open]')) d.close();
      w.newGame(); w.collectBag(); L.step(60);
      for (const b of document.querySelectorAll('.bubble, .toast')) b.remove();
      Object.assign(w.P, { x: 43.2, z: 55.8, face: Math.PI * 0.82 });`,
    drive: `const L = window.__ashfield;
      window.dispatchEvent(new Event('resize'));
      const shoot = () => { L.frame(1 / 60); L.camera.fov = 46; L.camera.aspect = innerWidth / innerHeight; L.camera.updateProjectionMatrix();
        L.camera.position.set(46.4, 4.6, 66.5); L.camera.lookAt(48.6, 5.6, 30); L.renderer.render(L.scene, L.camera); requestAnimationFrame(shoot); };
      shoot(); ${tick(600)}
      return L.w.text();`,
    wait: 600,
  },
  'the-wizards-muddle': {
    canvas: '#cs-room',
    // the study after the cat: the owl on its perch over the moonlit window, the cauldron
    // glowing, the mess settled on the rug; looking a little down into the room
    before: `document.querySelector('#cs-ok')?.click();
      const G = window.__study;
      G.settle(12);`,
    drive: `const G = window.__study;
      const st = document.createElement('style');
      st.textContent = '.topbar, .cs-cluebar, .cs-toast, .cs-heat { display: none !important; } .cs-foot { top: 100vh !important; bottom: auto !important; }';
      document.head.appendChild(st);
      window.dispatchEvent(new Event('resize')); ${tick(200)}
      Object.assign(G.cam, { yaw: 0.08, pitch: 0.16, x: 0, y: 4.6, z: -0.9, dist: G.cam.dist0 * 0.92 }); ${tick(800)}
      return G.text();`,
    wait: 800,
  },
  'blackout': {
    canvas: '#screen',
    // the first mission's yard at night, a few rounds in: lamps, guards' cones, the fence
    before: `const B = window.__blackout;
      B.newGame('normal'); B.start();
      for (let i = 0; i < 4; i++) { B.wait(); B.flush(); }
      document.querySelectorAll('.overlay').forEach((m) => { m.hidden = true; });`,
    drive: `const B = window.__blackout;
      window.dispatchEvent(new Event('resize')); ${tick(800)}
      // the camera is not on the handle: wheel it out and drag it over the yard, as a player would
      const c = document.getElementById('screen'), r = c.getBoundingClientRect();
      const at = (x, y) => ({ clientX: r.left + x, clientY: r.top + y, pointerId: 1, pointerType: 'mouse', bubbles: true });
      for (let i = 0; i < 3; i++) c.dispatchEvent(new WheelEvent('wheel', { deltaY: 140, ...at(r.width / 2, r.height / 2), cancelable: true }));
      c.dispatchEvent(new PointerEvent('pointerdown', at(360, 480)));
      for (let k = 1; k <= 10; k++) c.dispatchEvent(new PointerEvent('pointermove', at(360 - 26 * k, 480 + 6 * k)));
      c.dispatchEvent(new PointerEvent('pointerup', at(100, 540)));
      ${tick(800)}
      return B.state.mode;`,
    wait: 500,
  },
  'lantern-deep': {
    canvas: '#ld-map',
    // a fighter a dozen rooms into the first floor, the lantern lighting the corridor
    before: `const G = window.__lantern, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      if (!document.querySelector('#ld-dialog').hidden) document.querySelector('#ld-go').click();
      for (let i = 0; i < 40 && !document.querySelector('[data-hero]'); i++) await sleep(50);
      document.querySelector('[data-hero="fighter"]').click(); document.querySelector('#ld-begin').click();
      await sleep(100);
      for (let step = 0; step < 24 && G.S.mode !== 'dead'; step++) {
        const cs = G.choices().filter((c) => !c.disabled);
        const go = cs.filter((c) => c.verb === 'go');
        const fresh = go.find((c) => !G.S.map.rooms[G.S.map.rooms[G.S.at].exits[c.id.slice(3)]].visited);
        const pick = cs.find((c) => /^(fight|attack|open|take)/.test(c.id)) || fresh || go[step % Math.max(1, go.length)] || cs[0];
        if (!pick) break;
        await G.choose(pick.id); await sleep(60);
      }`,
    drive: `const G = window.__lantern;
      window.dispatchEvent(new Event('resize')); ${tick(300)}
      G.render && G.render(); ${tick(600)}
      return G.text();`,
    wait: 500,
  },
  'marble-run': {
    canvas: '#board',
    // the walnut pegboard on Zig-zag, solved, the marble halfway down its rails; the
    // levels before it are won through the real verbs so it opens
    before: `const R = window.__run;
      document.querySelectorAll('.overlay').forEach((m) => { m.hidden = true; });
      for (let i = 0; i < 5; i++) {
        R.goLevel(i); R.solve(); R.release();
        for (let k = 0; k < 60 && R.mode === 'run'; k++) R.step(60);
      }
      document.querySelectorAll('.overlay').forEach((m) => { m.hidden = true; });`,
    drive: `const R = window.__run;
      R.loop.stop();
      R.goLevel(5); R.solve(); R.release(); R.step(150);
      document.querySelectorAll('.overlay, .toast, .piece-bar').forEach((m) => { m.hidden = true; });
      ${tick(300)}
      return R.mode + ' ' + R.text();`,
    wait: 300,
  },
  'toy-racers': {
    canvas: 'canvas.gl',
    settle: 3000,
    // Workbench Sprint from the chase camera, the pack bunched ahead of your car round the
    // bend past the toolbox; the markers over the rivals hidden, the clock held
    before: `const P = window.__toyRacers;
      for (let i = 0; i < 150 && !P.world3d; i++) ${tick(100)}
      await P.loadTheme('desk');
      P.start('workbench', { laps: 3, colour: 'red' });
      P.state.countdown = 0;
      document.querySelector('#countdown').hidden = true;
      const you = P.player;
      you.ai = { skill: 1, nerve: 0.6, line: 0, rubber: 0, t: 0 }; you.isPlayer = false;
      P.put(you, 0.55, -10);
      P.state.cars.filter((c) => c !== you).forEach((c, i) => P.put(c, 0.567 + i * 0.011, (i % 2 ? 1 : -1) * 26));
      for (const c of P.state.cars) { c.vx = Math.cos(c.ang) * 200; c.vy = Math.sin(c.ang) * 200; }
      for (let i = 0; i < 400 && P.cam.k < 1; i++) await new Promise((r) => requestAnimationFrame(r));
      ${tick(1500)}
      P.state.paused = true;
      for (const m of P.world3d.three.carModels.values()) if (m.caret) m.caret.visible = false;`,
    wait: 800,
  },
};
