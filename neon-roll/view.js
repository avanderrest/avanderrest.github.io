/* Neon Roll: the screen. The neon backdrop, the tube, the ball and its trail, the landing
   marker, the HUD, the synth sound, and the one button. See sim.js for the physics. */
import { createRoll } from './sim.js';
import { readSeed, writeSeed } from '../lib/seed.js';
import { newSeed } from '../lib/rng.js';
import { expose } from '../lib/debug.js';

  // A #seed= in the address is a track somebody shared: the first run is on it. Every new
  // track is written back, so the address is always the track in front of you.
  const SAVE_KEY = 'neon-roll-save-v1';
  let pinned = readSeed();
  const pickSeed = () => { if (pinned != null) { const s = pinned; pinned = null; return s; } return newSeed() & 0x7fffffff; };
  // the backdrops the Scene card offers (drawn by SCENES, further down) and their prices in
  // shards, first the default, which is free; the others are bought like balls
  const SCENE_COSTS = { aurora: 0, city: 80, woods: 150, sea: 250, vapor: 400, disco: 600 };
  const SCENE_IDS = Object.keys(SCENE_COSTS);
  // true opens every scene free (Amber tried them out that way, 2026-12-03); false: bought with shards
  let SCENES_FREE_FOR_TESTING = false;
  const sceneOwned = (id) => SCENES_FREE_FOR_TESTING || save.scenesOwned.includes(id);
  const save = freshSave();
  const nr = createRoll({ save, on: onEvent, pickSeed });
  const {
    mulberry32, hsl, skinRGB, makeTrack, newBall, resetWorld, startRun, finish, tick, rollStep, takeOff, leaveGround, flyStep, touchDown, judge, ignite, fell, PX_PER_M, STEP, G, AIR_G, CRUISE, FLOW_SPEED, FLOW_MAX, FLOW_POP, BASE_POP, CRUISE_PULL, CRUISE_EASE, CLIMB_ASSIST, CRUISE_FLOOR, HOLD_G, DIVE_G, DRAG, ROLL, MAX_SPEED, R, PERFECT_DEG, GOOD_DEG, GLIDE_STREAK, GLIDE_G, SETTLE, HOP_AIR, GOOD_KEEP, SLAM_MIN, LIP_KINK, LIP_CURVE, BOOST_MARGIN, LAND_SLOPE, LAND_RUN, RAMP_Q, RIPPLE, RIPPLE_SLOPE, BIG_HILL, BIG_SLOPE, SWELL_MIN, SWELL_HOLD, BIG_WAVE, LAUNCH_KEEP, REACH_FIT, PERFECT_KICK, FEVER_STREAK, FEVER_TIME, FEVER_KICK, FEVER_PUSH, BIG_AIR, START_SPEED, CHASE_START, CHASE_RAMP, CHASE_MAX, CHASE_LAG, CHASE_OPEN, SPRINT_M, SPRINT_SEED, SPRINT_FALL, LADDERS_M, LADDER_M, SNAKE_M, RACE_M, rubberBand, NO_PROGRESS, PROGRESS_PX, RESPAWN_SPEED, FALL_DEPTH, ZONE_M, LEAD_FROM, UPPER_WAVE, UPPER_GAP_MIN_SPACING, CEILING_STICKINESS, CEILING_GLIDE_HOLD, CEILING_GLIDE_FADE, UPPER_FIRST_UNLOCK, UPPER_LAYER_SPACING, MODES, ZONES, SKINS, LIME, RED, FIRE, WHITE, clamp, lerp, rgba, mix, O, Q, cruise, airG, selectMode,
  } = nr;
  /* Race: a second sim on the same seed is the second player. Everything that draws one
     player reads S (its state), NR (its sim), cam (its camera), TRAIL and SKIN; as(p, fn)
     swaps them to p's for the length of fn, so the one-player drawing serves both. */
  const save2 = { shards: 0, skin: 'sun', owned: ['sun'], best: { race: {} } };
  const nr2 = createRoll({ save: save2, on: onEvent2, pickSeed });
  const save3 = { shards: 0, skin: 'lime', owned: ['lime'], best: { airtime: { air: 0 } } };
  const nr3 = createRoll({ save: save3, on: onEvent3, pickSeed });
  const save4 = { shards: 0, skin: 'rose', owned: ['rose'], best: { airtime: { air: 0 } } };
  const nr4 = createRoll({ save: save4, on: onEvent4, pickSeed });
  const cam = { x: 0, y: 0, s: 1 }, cam2 = { x: 0, y: 0, s: 1 };
  const cam3 = { x: 0, y: 0, s: 1 }, cam4 = { x: 0, y: 0, s: 1 };
  const fx = { parts: [], texts: [], trail: [], shake: 0, flash: 0 };
  const P1 = { nr, S: nr.S, cam, trail: fx.trail, skin: () => save.skin, name: 'Cyan' };
  const P2 = { nr: nr2, S: nr2.S, cam: cam2, trail: [], skin: () => (save.skin === 'sun' ? 'cyan' : 'sun'), name: 'Orange' };
  const P3 = { nr: nr3, S: nr3.S, cam: cam3, trail: [], skin: () => 'lime', name: 'Lime' };
  const P4 = { nr: nr4, S: nr4.S, cam: cam4, trail: [], skin: () => 'rose', name: 'Pink' };
  let opponentCount = 0;
  const airtimePlayers = () => [P1, ...[P2, P3, P4].slice(0, opponentCount)];
  let S = nr.S, NR = nr, CAM = cam, TRAIL = fx.trail, SKIN = P1.skin;
  // withCam false: the player's ball and marks, drawn with the camera already in use
  function as(p, fn, withCam = true) {
    const keep = [S, NR, CAM, TRAIL, SKIN];
    S = p.S; NR = p.nr; TRAIL = p.trail; SKIN = p.skin;
    if (withCam) CAM = p.cam;
    try { return fn(); } finally { [S, NR, CAM, TRAIL, SKIN] = keep; }
  }
  const racing = () => P1.S.mode === 'race';
  const race = { split: false, winner: null };
  Object.assign(save, loadSave());
  opponentCount = save.opponentCount || 0;

  function onEvent(ev, d) {
    switch (ev) {
      case 'sfx': Snd.sfx(d); break;
      case 'burst': burst(d.x, d.y, d.col, d.n, d.speed); break;
      case 'say': say(d.txt, d.col, d.life, d.dy); break;
      case 'shake': fx.shake = Math.max(fx.shake, d); break;
      case 'flash': fx.flash = d; break;
      case 'trail-reset': P1.trail.length = 0; break;
      case 'reset':
        fx.parts.length = 0; fx.texts.length = 0; P1.trail.length = 0; P2.trail.length = 0;
        P3.trail.length = 0; P4.trail.length = 0;
        // a race: the second ball gets the same track
        if (P1.S.mode === 'race') { nr2.S.mode = 'race'; nr2.S.phase = 'menu'; nr2.resetWorld(d); race.winner = null; race.split = false; }
        if (P1.S.mode === 'airtime') syncAirTimeOpponents(d);
        snapCamera();
        if (P1.S.mode !== 'sprint') writeSeed(d);
        break;
      case 'run':
        panel.hidden = true;
        $('btn-quit').hidden = false;
        if (racing()) { nr2.S.phase = 'menu'; nr2.startRun(); }
        else if (P1.S.mode === 'airtime') for (const p of airtimePlayers().slice(1)) p.nr.startRun();
        break;
      case 'finish':
        $('btn-quit').hidden = true;
        if (racing()) raceOver(); else showPanel();
        break;
      case 'save': persist(); break;
    }
  }

  // the second player's sim: its sounds and bursts are shared, its words sit over its ball
  function onEvent2(ev, d) {
    switch (ev) {
      case 'sfx': Snd.sfx(d); break;
      case 'burst': burst(d.x, d.y, d.col, d.n, d.speed); break;
      case 'say': as(P2, () => say(d.txt, d.col, d.life, (d.dy || 0) + 26)); break;   // a line lower than the first player's
      case 'shake': fx.shake = Math.max(fx.shake, d * 0.6); break;
      case 'trail-reset': P2.trail.length = 0; break;
      case 'finish': raceOver(); break;
    }
  }
  function onEvent3(ev, d) {
    if (ev === 'sfx') Snd.sfx(d);
  }
  function onEvent4(ev, d) {
    if (ev === 'sfx') Snd.sfx(d);
  }
  function syncAirTimeOpponents(seed) {
    for (const p of [P2, P3, P4]) {
      p.S.mode = 'airtime';
      p.S.phase = 'menu';
      p.nr.resetWorld(seed);
      p.trail.length = 0;
    }
  }
  // the first ball over the line wins; the other stops where it is
  function raceOver() {
    if (race.winner) return;
    const a = P1.S, b = P2.S;
    race.winner = a.phase === 'over' && a.overReason === 'finish' ? P1 : b.phase === 'over' && b.overReason === 'finish' ? P2 : (a.ball.x >= b.ball.x ? P1 : P2);
    for (const p of [P1, P2]) if (p.S.phase === 'run') p.nr.finish('beaten');
    showPanel();
  }

  // ---------- save ----------
  function freshSave() {
    return {
      v: 1, shards: 0, owned: ['cyan'], skin: 'cyan', scene: 'aurora', scenesOwned: ['aurora'], sound: false, mode: 'airtime', opponentCount: 0,
      best: { endless: { score: 0, dist: 0 }, airtime: { dist: 0, height: 0, air: 0 }, sprint: { time: 0 }, ladders: { time: 0 }, race: {} },
    };
  }

  function loadSave() {
    const d = freshSave();
    try {
      const s = JSON.parse(localStorage.getItem(SAVE_KEY));
      if (s && s.v === 1) {
        Object.assign(d, s);
        d.best = Object.assign(freshSave().best, s.best);
        d.best.airtime = Object.assign({ dist: 0, height: 0, air: 0 }, s.best && s.best.airtime);
        if (!Array.isArray(d.owned) || !d.owned.includes('cyan')) d.owned = ['cyan'].concat(d.owned || []);
        if (d.mode === 'gaps') d.mode = 'ladders';          // the Gaps mode became Snakes & Ladders
        delete d.best.gaps;
        if (!MODES[d.mode] || d.mode !== 'airtime') d.mode = 'airtime';
        d.opponentCount = clamp(Number(d.opponentCount) || 0, 0, 3);
        if (!Array.isArray(d.scenesOwned)) d.scenesOwned = [];
        d.scenesOwned = d.scenesOwned.filter((id) => SCENE_IDS.includes(id));
        if (!d.scenesOwned.includes('aurora')) d.scenesOwned.unshift('aurora');
        // none from before scenes, one since removed, or (testing over) one never bought
        if (!SCENE_IDS.includes(d.scene) || !(SCENES_FREE_FOR_TESTING || d.scenesOwned.includes(d.scene))) d.scene = 'aurora';
      }
    } catch (e) { /* private window or corrupt: start fresh */ }
    return d;
  }

  let wiping = false; // set on the way out of a full restart, so the unload save can't put it back
  function persist() {
    if (wiping) return;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* storage blocked */ }
  }

  // ---------- page ----------
  const stage = document.getElementById('stage');
  const cv = document.getElementById('screen');
  const ctx = cv.getContext('2d');
  const panel = document.getElementById('panel');
  const $ = (id) => document.getElementById(id);

  let W = 800, H = 500, DPR = 1;
  // a touch screen at all (a Surface with its keyboard on still counts): the words say hold, not keys
  const TOUCH = matchMedia('(any-pointer: coarse)').matches;

  function resize() {
    const r = stage.getBoundingClientRect();
    W = Math.max(200, r.width); H = Math.max(160, r.height);
    DPR = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    sunCache.clear();
    snapCamera();
  }


  function setMode(mode) {
    if (!selectMode(mode || 'airtime')) return;
    save.mode = mode || 'airtime';
    persist();
    showPanel();
  }

  // a fresh run in the same mode, from anywhere; an abandoned run records nothing
  function restart() {
    if (modalOpen()) return;
    releaseAll();
    P1.S.phase = 'menu';
    resetWorld();
    startRun();
  }

  const fmtTime = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;

  function showPanel() {
    if (racing()) return showRacePanel();
    const m = S.mode, best = save.best[m];
    $('panel-kicker').textContent = MODES[m].label;
    const rows = [];
    const row = (k, v, isBest) => rows.push(`<dt>${k}</dt><dd${isBest ? ' class="best"' : ''}>${v}</dd>`);
    const hint = $('panel-hint');
    $('btn-wipe').hidden = S.phase !== 'paused';
    if (S.phase === 'menu') {
      $('panel-title').textContent = 'Neon Roll';
      $('panel-blurb').textContent = MODES[m].blurb;
      if (m === 'endless' && best.score) { row('best score', best.score); row('furthest', `${best.dist} m`); }
      if (m === 'airtime' && best.dist) row('best distance', `${Math.floor(best.dist)} m`);
      if (m === 'airtime' && best.height) row('best height', `${best.height.toFixed(1)} m`);
      if (m === 'airtime' && best.air) row('best air time', `${best.air.toFixed(1)} s`);
      if (m === 'ladders' && best.time) row('best time', fmtTime(best.time));
      if (m === 'sprint' && best.time) row('best time', fmtTime(best.time));
      row('shards', save.shards);
      hint.textContent = TOUCH ? 'Hold anywhere to roll' : 'Hold anywhere, or Space, to roll';
      hint.classList.remove('wait');
    } else if (S.phase === 'paused') {
      $('panel-title').textContent = 'Paused';
      $('panel-blurb').textContent = '';
      hint.textContent = TOUCH ? 'Hold to carry on' : 'Hold, or P, to carry on';
      hint.classList.remove('wait');
    } else {
      const titles = { caught: 'The blackout caught you', void: 'Lost in the void', finish: 'Finished', quit: 'Run saved' };
      $('panel-title').textContent = titles[S.overReason] || 'Run over';
      $('panel-blurb').textContent = '';
      const nb = S.newBest, dist = Math.floor(S.dist);
      if (m === 'endless') {
        row('score', dist + S.bonus + (nb.score ? ' &middot; best!' : ''), nb.score);
        row('distance', `${dist} m`, nb.dist);
        if (!nb.score) row('best', best.score);
      } else if (m === 'airtime') {
        row('distance', `${dist} m` + (nb.dist ? ' &middot; best!' : ''), nb.dist);
        row('height', `${S.maxHeight.toFixed(1)} m` + (nb.height ? ' &middot; best!' : ''), nb.height);
        row('air time', `${S.airSec.toFixed(1)} s` + (nb.air ? ' &middot; best!' : ''), nb.air);
      } else if (m === 'ladders') {
        row('time', fmtTime(S.clock) + (nb.time ? ' &middot; best!' : ''), nb.time);
        row('ladders · snakes', `${S.ladders} · ${S.snakes}`);
        if (!nb.time && best.time) row('best', fmtTime(best.time));
      } else {
        row('time', fmtTime(S.clock + S.penalty) + (nb.time ? ' &middot; best!' : ''), nb.time);
        if (S.penalty) row('falls', `${S.falls} (+${S.penalty}s)`);
        if (!nb.time && best.time) row('best', fmtTime(best.time));
      }
      row('perfects', S.perfects);
      row('shards', `+${S.runShards}`);
      hint.textContent = 'Hold to go again';
      hint.classList.add('wait');
    }
    $('panel-stats').innerHTML = rows.join('');
    panel.hidden = false;
  }

  function showRacePanel() {
    const a = P1.S, b = P2.S;
    const rows = [];
    const row = (k, v) => rows.push(`<dt>${k}</dt><dd>${v}</dd>`);
    $('panel-kicker').textContent = MODES.race.label;
    $('btn-wipe').hidden = a.phase !== 'paused';
    const hint = $('panel-hint');
    if (a.phase === 'menu') {
      $('panel-title').textContent = 'Neon Roll';
      $('panel-blurb').textContent = MODES.race.blurb;
      hint.textContent = TOUCH ? 'Hold either half of the screen to start' : 'W A S D or the arrows (or either half of the screen) to start';
      hint.classList.remove('wait');
    } else if (a.phase === 'paused') {
      $('panel-title').textContent = 'Paused';
      $('panel-blurb').textContent = '';
      hint.textContent = 'P to carry on';
      hint.classList.remove('wait');
    } else {
      const w = race.winner || P1, l = w === P1 ? P2 : P1;
      $('panel-title').textContent = `${w.name} wins!`;
      $('panel-blurb').textContent = '';
      row(`${w.name}`, fmtTime(w.S.clock));
      row(`${l.name}`, `${Math.max(0, Math.round((w.S.ball.x - l.S.ball.x) / PX_PER_M))} m behind`);
      row('perfects', `${a.perfects} · ${b.perfects}`);
      hint.textContent = 'Press to race again';
      hint.classList.add('wait');
    }
    $('panel-stats').innerHTML = rows.join('');
    panel.hidden = false;
  }

  try { localStorage.removeItem('neon-roll-log-v1'); } catch (e) { /* storage blocked */ }   // the old play log

  // ---------- effects ----------
  function burst(x, y, col, n, speed) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random() * 0.7);
      fx.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v + speed * 0.3, life: 0, max: 0.4 + Math.random() * 0.5, col, size: 1.5 + Math.random() * 2.5, g: 900 });
    }
  }

  function say(txt, col, life = 0.9, dy = 0) {
    const b = S.ball;
    fx.texts.push({ txt, col, t: 0, life, x: b.x + b.offx, y: b.y + b.offy, dy });
  }

  function updateFx(dt) {
    for (let i = fx.parts.length - 1; i >= 0; i--) {
      const p = fx.parts[i];
      p.life += dt;
      if (p.life >= p.max) { fx.parts.splice(i, 1); continue; }
      p.vy -= p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
    for (let i = fx.texts.length - 1; i >= 0; i--) {
      fx.texts[i].t += dt;
      if (fx.texts[i].t >= fx.texts[i].life) fx.texts.splice(i, 1);
    }
    fx.shake = Math.max(0, fx.shake - dt);
    fx.flash = Math.max(0, fx.flash - dt);

    for (const p of racing() ? [P1, P2] : [P1]) as(p, () => trailAndFire());
    if (fx.parts.length > 600) fx.parts.splice(0, fx.parts.length - 600);
  }
  function trailAndFire() {
    const b = S.ball;
    if (S.phase === 'run') {
      TRAIL.push({ x: b.x + b.offx, y: b.y + b.offy });
      if (TRAIL.length > 34) TRAIL.shift();
      if (S.fever > 0) {
        for (let i = 0; i < 3; i++) {
          fx.parts.push({
            x: b.x + b.offx + (Math.random() - 0.5) * R, y: b.y + b.offy + (Math.random() - 0.5) * R,
            vx: -(b.on || S.upperOn ? b.s : b.vx) * 0.15 + (Math.random() - 0.5) * 60, vy: 60 + Math.random() * 90,
            life: 0, max: 0.25 + Math.random() * 0.3, col: Math.random() < 0.5 ? FIRE : [255, 230, 90], size: 3 + Math.random() * 4, g: -200,
          });
        }
      }
    }
  }

  // ---------- camera ----------
  function baseScale() {
    // a wide view: at 1300 px/s the ball crosses 1500px in about a second
    return Math.min(W / (W >= H ? 2400 : 1500), H / 900);
  }

  function camTarget() {
    const b = S.ball, T = S.track, base = baseScale();
    const viewW = W / base;
    let low = Infinity;
    for (let i = 0; i <= 14; i++) {
      const X = b.x - 150 + i * (viewW * 0.75 / 14);
      if (T.ground(X, Q)) low = Math.min(low, Q.y);
    }
    if (!isFinite(low)) low = b.y - 200;
    let top = Math.max(b.y, low) + 190, bottom = Math.min(low, b.y) - 130;
    // in the air, keep where the ball will come down in shot, or the landing ring is no use
    const L = S.phase === 'run' && !b.on && !S.upperOn ? NR.predictLanding(false) : null;   // the let-go landing is the far one
    if (L) { top = Math.max(top, L.y + 190); bottom = Math.min(bottom, L.y - 130); }
    let s = clamp(H / ((top - bottom) * 1.1), base * 0.3, base);
    let cx = b.x + (W / s) * 0.18;
    if (L && L.x > b.x) {
      const left = b.x - 150, right = L.x + 260;
      s = clamp(Math.min(s, W / (right - left)), base * 0.3, base);
      cx = Math.max(cx, (left + right) / 2);
    }
    return { s, x: cx, y: (top + bottom) / 2 };
  }

  // Race, shared: frame both balls; zoom out as far as RACE_ZOOM of the usual view before
  // splitting the screen into a half each, and come back together once they are closer
  const RACE_ZOOM = 0.55;
  function raceTarget() {
    const a = P1.S.ball, b = P2.S.ball, T = P1.S.track, base = baseScale();
    const left = Math.min(a.x, b.x) - 200, right = Math.max(a.x, b.x) + 700;
    let low = Infinity, high = Math.max(a.y, b.y);
    for (let i = 0; i <= 16; i++) { const X = left + (right - left) * i / 16; if (T.ground(X, Q)) low = Math.min(low, Q.y); }
    if (!isFinite(low)) low = Math.min(a.y, b.y) - 200;
    const top = high + 220, bottom = Math.min(low, a.y, b.y) - 140;
    const s = clamp(Math.min(base, W / (right - left), H / ((top - bottom) * 1.1)), base * 0.25, base);
    return { s, x: (left + right) / 2, y: (top + bottom) / 2 };
  }
  function raceSplit() {
    const need = Math.abs(P1.S.ball.x - P2.S.ball.x) + 900, room = W / (baseScale() * RACE_ZOOM);
    if (!race.split && need > room) race.split = true;
    else if (race.split && need < room * 0.8) { race.split = false; snapTo(cam, raceTarget()); }
    return race.split;
  }
  const snapTo = (c, t) => { c.x = t.x; c.y = t.y; c.s = t.s; };
  function ease(c, t, dt, w) {
    c.s += (t.s - c.s) * (1 - Math.exp(-dt * 2.2));
    c.x += (t.x - c.x) * (1 - Math.exp(-dt * 7));
    c.y += (t.y - c.y) * (1 - Math.exp(-dt * 4));
    if (Math.abs(t.x - c.x) > w / c.s) c.x = t.x;          // after a respawn, don't pan across the gap
  }
  // each half of a split screen is half as wide: the cameras work it out at that width
  function halfWide(fn) { const w = W; W = w / 2; try { return fn(); } finally { W = w; } }

  function snapCamera() {
    if (!P1.S.track) return;
    if (racing() && P2.S.track) {
      if (raceSplit()) for (const p of [P1, P2]) halfWide(() => as(p, () => snapTo(p.cam, camTarget())));
      else snapTo(cam, raceTarget());
      return;
    }
    snapTo(cam, camTarget());
  }

  function updateCamera(dt) {
    if (racing()) {
      if (raceSplit()) for (const p of [P1, P2]) halfWide(() => as(p, () => ease(p.cam, camTarget(), dt, W)));
      else ease(cam, raceTarget(), dt, W);
      return;
    }
    ease(cam, camTarget(), dt, W);
  }

  const sx = (X) => (X - CAM.x) * CAM.s + W / 2;
  const sy = (Y) => H / 2 - (Y - CAM.y) * CAM.s;

  // ---------- drawing ----------
  const STARS = Array.from({ length: 140 }, (_, i) => {
    const r = mulberry32(i * 7919 + 13);
    return { x: r(), y: r() * 0.75, s: 0.5 + r() * 1.3, p: r() * 6.28 };
  });

  function zone() {
    const z = Math.max(0, CAM.x) / PX_PER_M / ZONE_M;
    const i = Math.floor(z), f = z - i;
    const a = ZONES[i % ZONES.length], b = ZONES[(i + 1) % ZONES.length];
    const t = clamp((f - 0.85) / 0.15, 0, 1);
    return { tube: mix(a.tube, b.tube, t), sky: mix(a.sky, b.sky, t) };
  }

  function ridge(u, k) {
    return (1 - Math.abs(Math.sin(u * 0.0023 + k))) * 0.55 +
      (1 - Math.abs(Math.sin(u * 0.0061 + k * 2.3))) * 0.3 +
      (1 - Math.abs(Math.sin(u * 0.017 + k * 4.1))) * 0.15;
  }

  /* Scenes: the backdrop behind the track, picked from the Scene card (Amber, 2026-12-03:
     "some new background options"). Each draws on context g, w x h, horizon at hz, with the
     zone colours z and the camera's x for parallax, so the card can paint small previews with
     the same code. All of them stay dark enough for the tube and the ball to glow over. */
  const hash = (i, k = 0) => { const r = mulberry32(i * 2654435761 + k * 40503); return r(); };
  const sunCache = new Map();
  // a disc filled top to bottom with cols, with stripes cut from its lower half if striped
  function sunDisc(r, cols, striped) {
    const key = `${cols.join()}|${striped}|${Math.round(r)}|${DPR}`;
    let c = sunCache.get(key);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = c.height = Math.ceil(r * 2 * DPR);
    const g = c.getContext('2d');
    g.scale(DPR, DPR);
    const gr = g.createLinearGradient(0, 0, 0, r * 2);
    cols.forEach((col, i) => gr.addColorStop(i / (cols.length - 1), col));
    g.fillStyle = gr;
    g.beginPath(); g.arc(r, r, r, 0, Math.PI * 2); g.fill();
    if (striped) {
      g.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 7; i++) g.fillRect(0, r * (1.0 + i * 0.14), r * 2, 1.5 + i * 1.6);
    }
    sunCache.set(key, c);
    return c;
  }
  function drawSun(g, x, y, r, cols, striped, glow) {
    g.save();
    g.globalAlpha = 0.85;
    g.shadowColor = glow; g.shadowBlur = r * 0.4;
    g.drawImage(sunDisc(r, cols, striped), x - r, y - r, r * 2, r * 2);
    g.restore();
  }
  function skyFill(g, w, h, stops) {
    const sky = g.createLinearGradient(0, 0, 0, h);
    for (const [t, col] of stops) sky.addColorStop(t, col);
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
  }
  function starField(g, w, top, camX, now, par = 0.01, alpha = 1) {
    for (const st of STARS) {
      const x = ((st.x * w - camX * par) % w + w) % w;
      g.fillStyle = `rgba(255,255,255,${(0.35 + 0.35 * Math.sin(now * 0.0015 + st.p)) * alpha})`;
      g.fillRect(x, st.y * top, st.s, st.s);
    }
  }
  // the perspective floor grid running to the horizon
  function floorGrid(g, w, h, hz, col, now, camX, alpha = 0.16) {
    g.strokeStyle = rgba(col, alpha);
    g.lineWidth = 1;
    g.beginPath();
    const rows = 10, scroll = (now * 0.00025) % 1;
    for (let i = 0; i < rows; i++) {
      const y = hz + (h - hz) * ((i + scroll) / rows) ** 2;
      g.moveTo(0, y); g.lineTo(w, y);
    }
    const vx = w / 2, sp = 70, off = ((camX * 0.3) % sp + sp) % sp;
    for (let x = -w * 2 - off; x <= w * 3; x += sp) { g.moveTo(vx + (x - vx) * 0.04, hz); g.lineTo(x, h); }
    g.stroke();
    g.strokeStyle = rgba(col, alpha * 3);
    g.beginPath(); g.moveTo(0, hz); g.lineTo(w, hz); g.stroke();
  }
  function ranges(g, w, h, hz, camX, layers, fill, edge) {
    for (const [par, hgt, k, al] of layers) {
      g.beginPath();
      g.moveTo(0, hz);
      for (let x = 0; x <= w + 8; x += 8) g.lineTo(x, hz - ridge(x + camX * par, k) * h * hgt);
      g.lineTo(w, hz);
      g.closePath();
      g.fillStyle = fill;
      g.fill();
      g.strokeStyle = rgba(edge, al * 0.7);
      g.lineWidth = 1.2;
      g.stroke();
    }
  }

  const SCENES = [
    {
      // curtains of aurora over sharp icy peaks, and the grid in cold light
      id: 'aurora', name: 'Aurora Peaks',
      draw(g, w, h, z, now, camX) {
        const hz = h * 0.66;
        skyFill(g, w, hz, [[0, '#010510'], [1, '#062038']]);
        g.fillStyle = '#062038'; g.fillRect(0, hz, w, h - hz);
        starField(g, w, hz, camX, now, 0.008, 0.8);
        g.save();
        g.globalCompositeOperation = 'lighter';
        for (const [base, amp, col, sp] of [[0.22, 0.08, [80, 255, 170], 1], [0.32, 0.06, [170, 90, 255], 1.4], [0.15, 0.05, z.tube, 0.7]]) {
          for (let x = 0; x <= w; x += 6) {
            const u = x + camX * 0.02;
            const y = h * (base + amp * Math.sin(u * 0.004 + now * 0.0003 * sp) + amp * 0.5 * Math.sin(u * 0.011 - now * 0.0005 * sp));
            const len = h * (0.1 + 0.08 * (0.5 + 0.5 * Math.sin(u * 0.007 + now * 0.0007 * sp)));
            const curtain = g.createLinearGradient(0, y, 0, y + len);
            curtain.addColorStop(0, rgba(col, 0)); curtain.addColorStop(0.25, rgba(col, 0.09)); curtain.addColorStop(1, rgba(col, 0));
            g.fillStyle = curtain;
            g.fillRect(x, y, 6, len);
          }
        }
        g.restore();
        ranges(g, w, h, hz, camX, [[0.04, 0.22, 2.9, 0.5], [0.1, 0.3, 7.7, 0.8]], 'rgba(6,14,30,0.95)', [190, 230, 255]);
        const floor = g.createLinearGradient(0, hz, 0, h);
        floor.addColorStop(0, '#041426'); floor.addColorStop(1, '#010308');
        g.fillStyle = floor; g.fillRect(0, hz, w, h - hz);
        floorGrid(g, w, h, hz, [120, 220, 255], now, camX, 0.13);
      },
    },
    {
      // a skyline of towers in two depths, windows lit at random, blinking masts, a wet street
      id: 'city', name: 'Neon City',
      draw(g, w, h, z, now, camX) {
        const hz = h * 0.7;
        skyFill(g, w, hz, [[0, '#04020c'], [0.65, '#1a0630'], [1, '#5a0d4a']]);
        starField(g, w, hz * 0.55, camX, now, 0.005, 0.6);
        const r = Math.min(w, h) * 0.04;            // a small pale moon, up out of the ball's way
        g.save(); g.globalAlpha = 0.6; g.shadowColor = 'rgba(200,220,255,0.5)'; g.shadowBlur = 16;
        g.fillStyle = '#c9d4f5'; g.beginPath(); g.arc(w * 0.86, hz * 0.2, r, 0, Math.PI * 2); g.fill(); g.restore();
        const sc = h / 500;
        for (const [par, base, tall, dark, winA] of [[0.04, 46, 100, [14, 6, 28], 0.35], [0.1, 64, 160, [8, 3, 18], 0.7]]) {
          const shift = camX * par;
          let i = Math.floor((shift - 40) / (base * sc));
          for (let x = i * base * sc - shift; x < w + base * sc; i++, x = i * base * sc - shift) {
            const bw = base * sc * (0.7 + 0.3 * hash(i, par * 100)), bh = tall * sc * (0.35 + 0.65 * hash(i, 7 + par * 100));
            const top = hz - bh;
            g.fillStyle = rgba(dark, 1);
            g.fillRect(x, top, bw, bh);
            g.strokeStyle = rgba(z.tube, winA * 0.5); g.lineWidth = 1;
            g.strokeRect(x + 0.5, top + 0.5, bw - 1, bh);
            // windows: a few lit, in the zone colour or warm white
            const cols = Math.max(1, Math.floor(bw / (9 * sc))), rowsN = Math.floor(bh / (12 * sc));
            for (let cx = 0; cx < cols; cx++) for (let ry = 0; ry < rowsN; ry++) {
              const hsh = hash(i * 131 + cx * 17 + ry, par * 1000);
              if (hsh > 0.22) continue;
              g.fillStyle = hsh < 0.08 ? rgba(z.tube, winA) : `rgba(255,214,150,${winA * 0.8})`;
              g.fillRect(x + 3 * sc + cx * 9 * sc, top + 6 * sc + ry * 12 * sc, 4 * sc, 5 * sc);
            }
            if (hash(i, 99 + par) < 0.3) {         // a mast with a blinking light
              g.fillStyle = rgba(dark, 1); g.fillRect(x + bw / 2 - 1, top - 16 * sc, 2, 16 * sc);
              g.fillStyle = `rgba(255,60,80,${0.4 + 0.6 * (Math.sin(now * 0.004 + i) > 0.6)})`;
              g.fillRect(x + bw / 2 - 2, top - 18 * sc, 4, 4);
            }
          }
        }
        const street = g.createLinearGradient(0, hz, 0, h);
        street.addColorStop(0, '#12051f'); street.addColorStop(1, '#020006');
        g.fillStyle = street; g.fillRect(0, hz, w, h - hz);
        // reflections on the wet street: broken streaks that drift with the camera
        for (let k = 0; k < 26; k++) {
          const y = hz + (h - hz) * (0.06 + 0.94 * hash(k, 3) ** 1.6);
          const x = ((hash(k, 5) * w * 1.5 - camX * 0.12) % (w * 1.5) + w * 1.5) % (w * 1.5) - w * 0.25;
          g.fillStyle = rgba(k % 3 ? z.tube : [255, 200, 140], 0.1 + 0.1 * Math.sin(now * 0.002 + k));
          g.fillRect(x, y, 30 + hash(k, 9) * 120, 1.5);
        }
        g.strokeStyle = rgba(z.tube, 0.45); g.lineWidth = 1;
        g.beginPath(); g.moveTo(0, hz); g.lineTo(w, hz); g.stroke();
      },
    },
    {
      // dusk in a wood: three depths of trees, low fog drifting, leaves coming down
      id: 'woods', name: 'Autumn Woods',
      draw(g, w, h, z, now, camX) {
        const hz = h * 0.72;
        skyFill(g, w, hz, [[0, '#0d0814'], [0.6, '#2a1420'], [1, '#4a2620']]);
        const glow = g.createRadialGradient(w * 0.7, hz, 0, w * 0.7, hz, h * 0.6);
        glow.addColorStop(0, 'rgba(255,140,60,0.22)'); glow.addColorStop(1, 'rgba(255,140,60,0)');
        g.fillStyle = glow; g.fillRect(0, 0, w, hz);
        const sc = h / 500;
        for (const [par, gap, size, col, base] of [[0.03, 46, 70, '#2e1a2a', 0], [0.07, 60, 105, '#1f0f16', 18], [0.13, 80, 150, '#0b0508', 40]]) {
          const shift = camX * par, step = gap * sc;
          g.fillStyle = col;
          for (let i = Math.floor(shift / step) - 2, x = i * step - shift; x < w + step * 2; i++, x = i * step - shift) {
            const th = size * sc * (0.6 + 0.5 * hash(i, par * 100)), tx = x + hash(i, 3 + par) * step * 0.6;
            const gy = hz + base * sc * 0.06;
            g.fillRect(tx - 2 * sc, gy - th * 0.45, 4 * sc, th * 0.45);       // trunk
            if (hash(i, 5 + par) < 0.45) {                                      // a pine: three tiers
              for (let k = 0; k < 3; k++) {
                const tw = th * (0.32 - k * 0.07), ty = gy - th * (0.3 + k * 0.22);
                g.beginPath(); g.moveTo(tx - tw, ty); g.lineTo(tx + tw, ty); g.lineTo(tx, ty - th * 0.36); g.fill();
              }
            } else {                                                            // a round crown of lumps
              for (let k = 0; k < 5; k++) {
                const a = k * 1.3 + i, rr = th * (0.16 + 0.06 * hash(i * 5 + k, par));
                g.beginPath(); g.arc(tx + Math.cos(a) * th * 0.14, gy - th * 0.62 + Math.sin(a) * th * 0.12, rr, 0, Math.PI * 2); g.fill();
              }
            }
          }
          // fog between the layers
          const fy = hz - size * sc * 0.15, fog = g.createLinearGradient(0, fy - 30 * sc, 0, fy + 30 * sc);
          fog.addColorStop(0, 'rgba(180,140,150,0)'); fog.addColorStop(0.5, `rgba(180,140,150,${0.07 + 0.03 * Math.sin(now * 0.0004 + par * 50)})`); fog.addColorStop(1, 'rgba(180,140,150,0)');
          g.fillStyle = fog; g.fillRect(0, fy - 30 * sc, w, 60 * sc);
        }
        const floor = g.createLinearGradient(0, hz, 0, h);
        floor.addColorStop(0, '#120709'); floor.addColorStop(1, '#040203');
        g.fillStyle = floor; g.fillRect(0, hz, w, h - hz);
        // leaves falling, spinning, drifting left with the wind and past with the camera
        const LEAF = ['rgba(214,96,40,0.75)', 'rgba(232,160,48,0.7)', 'rgba(170,48,36,0.75)'];
        for (let k = 0; k < 34; k++) {
          const sp = 0.03 + 0.04 * hash(k, 21), t = now * 0.001;
          const y = ((hash(k, 22) * h + t * sp * 1400) % (h + 20)) - 10;
          const x = (((hash(k, 23) * w * 1.3 - t * 40 - camX * (0.05 + sp)) % (w * 1.3)) + w * 1.3) % (w * 1.3) - w * 0.15 + Math.sin(t * 1.5 + k) * 12;
          g.save(); g.translate(x, y); g.rotate(t * 2 + k); g.scale(1, Math.abs(Math.sin(t * 2.5 + k)) + 0.2);
          g.fillStyle = LEAF[k % 3];
          g.beginPath(); g.ellipse(0, 0, 4 * sc, 2.2 * sc, 0, 0, Math.PI * 2); g.fill();
          g.restore();
        }
      },
    },
    {
      // under the sea: light shafts from the surface, kelp swaying, bubbles and small shoals
      id: 'sea', name: 'Deep Sea',
      draw(g, w, h, z, now, camX) {
        skyFill(g, w, h, [[0, '#0b3550'], [0.45, '#06192e'], [1, '#01050c']]);
        const t = now * 0.001, sc = h / 500;
        g.save();
        g.globalCompositeOperation = 'lighter';
        for (let k = 0; k < 6; k++) {                 // shafts of light, swaying
          const x0 = ((hash(k, 31) * w * 1.4 - camX * 0.01) % (w * 1.4) + w * 1.4) % (w * 1.4) - w * 0.2;
          const sway = Math.sin(t * 0.3 + k * 2) * 30 * sc, wd = (20 + 40 * hash(k, 32)) * sc;
          const shaft = g.createLinearGradient(0, 0, 0, h * 0.8);
          shaft.addColorStop(0, `rgba(140,220,255,${0.06 + 0.03 * Math.sin(t * 0.7 + k)})`); shaft.addColorStop(1, 'rgba(140,220,255,0)');
          g.fillStyle = shaft;
          g.beginPath(); g.moveTo(x0, 0); g.lineTo(x0 + wd, 0); g.lineTo(x0 + wd * 2.5 + sway + 120 * sc, h * 0.8); g.lineTo(x0 + sway + 120 * sc, h * 0.8); g.fill();
        }
        g.restore();
        // shoals of little fish, drifting the other way
        for (let s = 0; s < 3; s++) {
          const cx = ((hash(s, 41) * w * 1.6 + t * 25 * (s + 1) - camX * 0.04) % (w * 1.6) + w * 1.6) % (w * 1.6) - w * 0.3;
          const cy = h * (0.3 + 0.35 * hash(s, 42)) + Math.sin(t * 0.5 + s) * 10 * sc;
          g.fillStyle = `rgba(110,170,200,${0.18 + 0.1 * s / 3})`;
          for (let f = 0; f < 9; f++) {
            const fx = cx + (hash(s * 20 + f, 43) - 0.5) * 90 * sc, fy = cy + (hash(s * 20 + f, 44) - 0.5) * 40 * sc + Math.sin(t * 2 + f) * 2;
            const L = (6 + 3 * hash(s * 20 + f, 45)) * sc;
            g.beginPath(); g.ellipse(fx, fy, L, L * 0.4, 0, 0, Math.PI * 2); g.fill();
            g.beginPath(); g.moveTo(fx - L * 0.8, fy); g.lineTo(fx - L * 1.6, fy - L * 0.5); g.lineTo(fx - L * 1.6, fy + L * 0.5); g.fill();
          }
        }
        // the sea floor: rocks, and kelp rising from it
        const fl = h * 0.86;
        g.fillStyle = '#020a10';
        g.beginPath(); g.moveTo(0, h);
        for (let x = 0; x <= w + 8; x += 8) g.lineTo(x, fl - ridge(x + camX * 0.1, 3.3) * h * 0.09);
        g.lineTo(w, h); g.fill();
        const kStep = 34 * sc, shift = camX * 0.1;
        for (let i = Math.floor(shift / kStep) - 1, x = i * kStep - shift; x < w + kStep; i++, x = i * kStep - shift) {
          if (hash(i, 51) < 0.4) continue;
          const kh = (80 + 160 * hash(i, 52)) * sc, kx = x + hash(i, 53) * kStep;
          g.strokeStyle = hash(i, 54) < 0.5 ? 'rgba(20,70,50,0.85)' : 'rgba(30,90,60,0.7)';
          g.lineWidth = (3 + 2 * hash(i, 55)) * sc; g.lineCap = 'round';
          g.beginPath(); g.moveTo(kx, fl + 4);
          for (let p = 1; p <= 8; p++) {
            const q = p / 8;
            g.lineTo(kx + Math.sin(t * 0.8 + i + q * 3) * 14 * sc * q, fl - kh * q);
          }
          g.stroke();
        }
        g.lineCap = 'butt';
        // bubbles, wobbling up
        g.strokeStyle = 'rgba(180,230,255,0.35)'; g.lineWidth = 1;
        for (let k = 0; k < 28; k++) {
          const sp = 30 + 50 * hash(k, 61), y = h - ((hash(k, 62) * h + t * sp) % (h + 20));
          const x = (((hash(k, 63) * w - camX * 0.06) % w) + w) % w + Math.sin(t * 2 + k) * 4;
          g.beginPath(); g.arc(x, y, (1.5 + 2.5 * hash(k, 64)) * sc, 0, Math.PI * 2); g.stroke();
        }
      },
    },
    {
      // vaporwave: a dusk-pink sky, a scanlined sun, a chequered floor and floating wireframes
      id: 'vapor', name: 'Vapor Plaza',
      draw(g, w, h, z, now, camX) {
        const hz = h * 0.62;
        skyFill(g, w, hz, [[0, '#08031a'], [0.6, '#2a0d3e'], [1, '#5a1d55']]);
        const r = Math.min(w, h) * 0.16, sunX = w * 0.3, sunY = hz - r * 0.75;
        g.save();
        g.globalAlpha = 0.75;
        drawSun(g, sunX, sunY, r, ['#ffc4ea', '#ff7ac4', '#8a5bef'], false, 'rgba(255,140,220,0.6)');
        g.restore();
        g.save();                                   // scanlines across the disc only
        g.beginPath(); g.arc(sunX, sunY, r, 0, Math.PI * 2); g.clip();
        g.fillStyle = 'rgba(12,4,32,0.45)';
        for (let y = sunY - r; y < sunY + r; y += 4) g.fillRect(sunX - r, y, r * 2, 1.5);
        g.restore();
        // the chequered floor: quads between perspective rows and columns
        g.fillStyle = '#0a0418'; g.fillRect(0, hz, w, h - hz);
        const rows = 12, cols = 28, scroll = (now * 0.0002) % 1, vx = w / 2, sp = w / 9;
        const off = ((camX * 0.3) % (sp * 2) + sp * 2) % (sp * 2);
        const rowY = (i) => hz + (h - hz) * Math.max(0, (i + scroll) / rows) ** 2;
        const colX = (c, y) => vx + (c * sp - off - vx) * (0.04 + 0.96 * (y - hz) / (h - hz));
        for (let i = -1; i < rows; i++) {
          const y0 = rowY(i), y1 = rowY(i + 1);
          for (let c = -cols / 2; c < cols; c++) {
            if ((c + i + 1000) % 2) continue;
            g.fillStyle = rgba(mix(z.tube, [255, 120, 220], 0.5), 0.13);
            g.beginPath();
            g.moveTo(colX(c, y0), y0); g.lineTo(colX(c + 1, y0), y0); g.lineTo(colX(c + 1, y1), y1); g.lineTo(colX(c, y1), y1);
            g.fill();
          }
        }
        g.strokeStyle = 'rgba(255,160,230,0.5)'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(0, hz); g.lineTo(w, hz); g.stroke();
        // slowly turning wireframe shapes hanging in the sky
        const sc = Math.min(w, h) / 500;
        for (const [fx, fy, s, sides, k] of [[0.62, 0.22, 34, 4, 0], [0.84, 0.4, 24, 3, 1], [0.48, 0.42, 18, 6, 2]]) {
          const x = (((fx * w - camX * 0.03) % (w * 1.2)) + w * 1.2) % (w * 1.2) - w * 0.1, y = fy * h + Math.sin(now * 0.001 + k) * 6 * sc;
          const a = now * 0.0004 * (k + 1);
          g.strokeStyle = k === 1 ? 'rgba(120,255,230,0.55)' : 'rgba(255,170,240,0.55)';
          g.lineWidth = 1.4;
          g.beginPath();
          for (let p = 0; p <= sides; p++) {
            const t = a + p * Math.PI * 2 / sides, px = x + Math.cos(t) * s * sc, py = y + Math.sin(t) * s * sc * 0.45;
            p ? g.lineTo(px, py) : g.moveTo(px, py);
            g.moveTo(px, py); g.lineTo(x, y - s * sc * 1.1); g.moveTo(px, py);   // edges up to the apex
          }
          g.stroke();
        }
      },
    },
    {
      // an 80s dance floor: tiles lighting up on the beat, a turning mirror ball throwing
      // spots across the room, coloured spotlights sweeping
      id: 'disco', name: 'Disco Floor',
      draw(g, w, h, z, now, camX) {
        const hz = h * 0.6, t = now * 0.001, beat = Math.floor(now / 470);
        skyFill(g, w, hz, [[0, '#06020c'], [1, '#1c0a26']]);
        // the back wall: a sequin curtain of faint vertical stripes
        for (let x = ((-camX * 0.05) % 14 + 14) % 14 - 14; x < w; x += 14) {
          g.fillStyle = `rgba(255,190,240,${0.03 + 0.02 * Math.sin(x * 0.3 + t * 2)})`;
          g.fillRect(x, 0, 6, hz);
        }
        // the floor: a perspective grid of tiles, some lit, changing on the beat
        g.fillStyle = '#07030c'; g.fillRect(0, hz, w, h - hz);
        const COLS = [[255, 60, 170], [60, 200, 255], [255, 210, 60], [140, 90, 255], [80, 255, 160]];
        const rows = 9, vx = w / 2, sp = w / 7, off = ((camX * 0.3) % sp + sp) % sp;
        const rowY = (i) => hz + (h - hz) * (i / rows) ** 1.6;
        const colX = (c, y) => vx + (c * sp - off - vx) * (0.12 + 0.88 * (y - hz) / (h - hz));
        const first = Math.floor(camX * 0.3 / sp);
        for (let i = 0; i < rows; i++) {
          const y0 = rowY(i), y1 = rowY(i + 1);
          for (let c = -6; c < 14; c++) {
            const k = hash((first + c) * 31 + i, beat);
            const lit = k < 0.38;
            g.fillStyle = lit ? rgba(COLS[(k * 100 | 0) % COLS.length], 0.12 + 0.2 * (i / rows)) : 'rgba(30,14,40,0.5)';
            g.beginPath();
            g.moveTo(colX(c, y0) + 1, y0 + 1); g.lineTo(colX(c + 1, y0) - 1, y0 + 1);
            g.lineTo(colX(c + 1, y1) - 1, y1 - 1); g.lineTo(colX(c, y1) + 1, y1 - 1);
            g.fill();
          }
        }
        g.strokeStyle = 'rgba(255,170,230,0.4)'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(0, hz); g.lineTo(w, hz); g.stroke();
        // spotlights from the ceiling corners, sweeping
        g.save();
        g.globalCompositeOperation = 'lighter';
        for (const [ox, col, sp2, ph] of [[0.04, [255, 60, 170], 0.7, 0], [0.96, [60, 200, 255], 0.55, 2], [0.5, [255, 210, 60], 0.9, 4]]) {
          const a = Math.PI / 2 + Math.sin(t * sp2 + ph) * 0.6, L = h * 1.2, spread = 0.09;
          const sx0 = w * ox, beam = g.createLinearGradient(sx0, 0, sx0 + Math.cos(a) * L, Math.sin(a) * L);
          beam.addColorStop(0, rgba(col, 0.13)); beam.addColorStop(1, rgba(col, 0));
          g.fillStyle = beam;
          g.beginPath(); g.moveTo(sx0, 0);
          g.lineTo(sx0 + Math.cos(a - spread) * L, Math.sin(a - spread) * L);
          g.lineTo(sx0 + Math.cos(a + spread) * L, Math.sin(a + spread) * L);
          g.fill();
        }
        // the mirror ball's spots wheeling round the room
        const bx = w * 0.72, by = h * 0.16, br = Math.min(w, h) * 0.06;
        for (let k = 0; k < 40; k++) {
          const ang = hash(k, 91) * Math.PI * 2 + t * 0.35, dist = 0.3 + 0.7 * hash(k, 92);
          const px = ((bx + Math.cos(ang) * w * dist) % w + w) % w, py = by + Math.abs(Math.sin(ang * 1.3 + k)) * h * 0.85 * dist;
          g.fillStyle = rgba(k % 4 ? [255, 240, 255] : COLS[k % COLS.length], 0.16);
          g.beginPath(); g.arc(px, py, (2 + 2.5 * hash(k, 93)) * h / 500, 0, Math.PI * 2); g.fill();
        }
        g.restore();
        // the mirror ball itself, on its wire, facets turning
        g.strokeStyle = 'rgba(200,190,220,0.4)'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(bx, 0); g.lineTo(bx, by - br); g.stroke();
        g.save();
        g.beginPath(); g.arc(bx, by, br, 0, Math.PI * 2); g.clip();
        g.fillStyle = '#2a2436'; g.fillRect(bx - br, by - br, br * 2, br * 2);
        const fs = br / 4, spin = (t * 0.6 * fs) % fs;
        for (let fy = -br; fy < br; fy += fs) for (let fx = -br - fs; fx < br + fs; fx += fs) {
          const k = hash(Math.round((fx - spin) / fs) * 13 + Math.round(fy / fs), Math.floor(t * 2));
          const shade = 70 + 120 * k + 50 * (1 - Math.hypot(fx, fy) / br);
          g.fillStyle = `rgb(${shade | 0},${shade * 0.95 | 0},${Math.min(255, shade * 1.1) | 0})`;
          g.fillRect(bx + fx + spin + 0.5, by + fy + 0.5, fs - 1, fs - 1);
        }
        g.restore();
        if (Math.sin(t * 3) > 0.7) {                // a glint
          g.fillStyle = 'rgba(255,255,255,0.8)';
          g.beginPath(); g.arc(bx - br * 0.4, by - br * 0.4, br * 0.12, 0, Math.PI * 2); g.fill();
        }
      },
    },
  ];
  const sceneOf = (id) => SCENES.find((s) => s.id === id) || SCENES[0];
  if (SCENES.map((sc) => sc.id).join() !== SCENE_IDS.join()) console.warn('Neon Roll: SCENE_IDS is out of step with SCENES');

  function drawBackdrop(z, now) {
    sceneOf(save.scene).draw(ctx, W, H, z, now, CAM.x);
  }

  // runs of screen points along the visible track, broken at gaps
  function trackRuns() {
    const T = S.track, X0 = CAM.x - (W / 2 + 30) / CAM.s, X1 = CAM.x + (W / 2 + 30) / CAM.s;
    const step = 5 / CAM.s;
    const runs = [], caps = [];
    let cur = null;
    for (const seg of T.segs) {
      if (seg.x1 < X0 || seg.x0 > X1) continue;
      if (seg.kind === 'gap') {
        cur = null;
        caps.push([sx(seg.x0), sy(seg.yTop)], [sx(seg.x1), sy(seg.yLow)]);
        continue;
      }
      if (!cur) { cur = []; runs.push(cur); }
      const a = Math.max(seg.x0, X0), b = Math.min(seg.x1, X1);
      for (let X = a; ; X += step) {
        const XX = Math.min(X, b - 1e-6);
        seg.f(XX, Q);
        cur.push(sx(XX), sy(Q.y));
        if (X >= b) break;
      }
    }
    return { runs, caps };
  }

  function strokeRuns(runs) {
    ctx.beginPath();
    for (const r of runs) {
      ctx.moveTo(r[0], r[1]);
      for (let i = 2; i < r.length; i += 2) ctx.lineTo(r[i], r[i + 1]);
    }
    ctx.stroke();
  }

  function drawUpperLine(col) {
    if (S.mode !== 'airtime') return;
    const T = S.track, X0 = CAM.x - (W / 2 + 50) / CAM.s, X1 = CAM.x + (W / 2 + 50) / CAM.s;
    const step = 1.5 / CAM.s;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const k = clamp(CAM.s, 0.45, 1.2);

    for (let line = 0; line < S.upperLines; line++) {
      let run = null;
      const runs = [];
      for (let X = X0; X <= X1 + step; X += step) {
        const y = T.upperAt(X, line);
        if (y == null) { if (run) runs.push(run); run = null; continue; }
        if (!run) { run = []; runs.push(run); }
        run.push(sx(X), sy(y));
      }
      const fade = 1 / (1 + line * 0.2);
      for (const [w, a] of [[18, 0.06], [9, 0.16], [4, 0.55], [1.5, 1]]) {
        ctx.strokeStyle = rgba(col, a * fade);
        ctx.lineWidth = w * k;
        ctx.beginPath();
        for (const r of runs) {
          ctx.moveTo(r[0], r[1]);
          for (let i = 2; i < r.length; i += 2) ctx.lineTo(r[i], r[i + 1]);
        }
        ctx.stroke();
      }
      for (const gap of T.upperGaps) {
        if (gap.x1 < X0 || gap.x0 > X1) continue;
        for (const x of [gap.x0, gap.x1]) {
          const y = T.upperY(x) + line * UPPER_LAYER_SPACING;
          ctx.fillStyle = 'rgba(255,255,255,0.95)';
          ctx.beginPath();
          ctx.arc(sx(x), sy(y), 7 * k, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  function drawTrack(z) {
    const { runs, caps } = trackRuns();
    const col = z.tube;
    drawUpperLine(col);
    // a faint curtain of light hanging under the tube
    for (const r of runs) {
      if (r.length < 4) continue;
      let top = Infinity;
      for (let i = 1; i < r.length; i += 2) top = Math.min(top, r[i]);
      const gr = ctx.createLinearGradient(0, top, 0, top + 320);
      gr.addColorStop(0, rgba(col, 0.13)); gr.addColorStop(1, rgba(col, 0));
      ctx.beginPath();
      ctx.moveTo(r[0], r[1]);
      for (let i = 2; i < r.length; i += 2) ctx.lineTo(r[i], r[i + 1]);
      ctx.lineTo(r[r.length - 2], top + 340);
      ctx.lineTo(r[0], top + 340);
      ctx.closePath();
      ctx.fillStyle = gr;
      ctx.fill();
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const k = clamp(CAM.s, 0.45, 1.2);
    for (const [w, a] of [[26, 0.05], [14, 0.12], [7, 0.3], [3.2, 0.85]]) {
      ctx.strokeStyle = rgba(col, a);
      ctx.lineWidth = w * k;
      strokeRuns(runs);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1.2 * k;
    strokeRuns(runs);
    // bright ends where the tube breaks
    for (const [x, y] of caps) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, 16 * k);
      g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.3, rgba(col, 0.7)); g.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, 16 * k, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    // beads on the tube every few metres, so speed reads even on a straight
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    const T = S.track, gap = 160;
    const X0 = Math.ceil((CAM.x - W / 2 / CAM.s) / gap) * gap, X1 = CAM.x + W / 2 / CAM.s;
    for (let X = X0; X <= X1; X += gap) {
      if (!T.ground(X, Q)) continue;
      ctx.fillRect(sx(X) - 1.5, sy(Q.y) - 1.5, 3, 3);
    }
  }

  function drawFinish() {
    if (S.mode !== 'sprint' && S.mode !== 'ladders' && S.mode !== 'race') return;
    const X = (S.mode === 'sprint' ? SPRINT_M : S.mode === 'race' ? RACE_M : LADDERS_M) * PX_PER_M, x = sx(X);
    if (x < -50 || x > W + 50) return;
    const T = S.track;
    const y0 = T.ground(X, Q) ? sy(Q.y) : sy(CAM.y);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const [w, a] of [[16, 0.08], [6, 0.3], [2, 0.9]]) {
      ctx.strokeStyle = rgba(LIME, a); ctx.lineWidth = w;
      ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y0 - 260 * CAM.s); ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = rgba(LIME, 0.95);
    ctx.font = `700 ${Math.round(14 + 6 * CAM.s)}px Orbitron, ui-monospace, Consolas, monospace`;
    ctx.textAlign = 'center';
    ctx.fillText('FINISH', x, y0 - 270 * CAM.s);
  }

  // Snakes & Ladders: a pad is a glowing stretch of tube, lime (a ladder: land a Perfect on
  // it and leap ahead) or red (a snake: back you go), with its arrow hovering over it
  function drawPads(now) {
    const T = S.track;
    if (!T.pads || !T.pads.length) return;
    const k = clamp(CAM.s, 0.45, 1.2);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const p of T.pads) {
      if (sx(p.x1) < -40 || sx(p.x0) > W + 40) continue;
      const col = p.kind === 'ladder' ? LIME : RED, a = p.used ? 0.25 : 1;
      const pts = [];
      for (let X = p.x0; X <= p.x1; X += 8) if (T.ground(X, Q)) pts.push(sx(X), sy(Q.y));
      if (pts.length < 4) continue;
      const pulse = p.used ? 1 : 0.8 + 0.2 * Math.sin(now * 0.008 + p.x0);
      const line = () => { ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); ctx.stroke(); };
      for (const [w, al] of [[26, 0.14], [13, 0.35]]) { ctx.strokeStyle = rgba(col, al * a * pulse); ctx.lineWidth = w * k; line(); }
      // the core drawn over the tube, not added to it, so lime stays lime against the pink
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = rgba(col, 0.95 * a); ctx.lineWidth = 6 * k; line();
      ctx.globalCompositeOperation = 'lighter';
      if (p.used) continue;
      // the arrow: up for a ladder, down for a snake, bobbing over the middle of the pad
      const mx = pts[(pts.length >> 2) * 2], my = pts[(pts.length >> 2) * 2 + 1] - 60 * k + Math.sin(now * 0.005 + p.x0) * 4;
      const up = p.kind === 'ladder' ? -1 : 1, r = 15 * k;
      ctx.fillStyle = rgba(col, 0.9);
      ctx.beginPath(); ctx.moveTo(mx, my + up * r); ctx.lineTo(mx + r, my - up * r * 0.4); ctx.lineTo(mx - r, my - up * r * 0.4); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  function drawShards(now) {
    const T = S.track, col = skinRGB(SKIN(), S.t);
    const r = Math.max(4, 7 * CAM.s);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const sh of T.shards) {
      if (sh.got || sh.line >= S.upperLines) continue;   // on a rail line not reached yet
      const x = sx(sh.x), y = sy(sh.y);
      if (x < -20 || x > W + 20 || y < -20 || y > H + 20) continue;
      const pulse = 1 + 0.15 * Math.sin(now * 0.006 + sh.x * 0.01);
      ctx.fillStyle = rgba(col, 0.18);
      ctx.beginPath(); ctx.arc(x, y, r * 2.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = rgba(mix(col, WHITE, 0.5), 0.95);
      ctx.beginPath();
      ctx.moveTo(x, y - r * pulse); ctx.lineTo(x + r * 0.65, y); ctx.lineTo(x, y + r * pulse); ctx.lineTo(x - r * 0.65, y);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  function drawChaser(now) {
    if (S.mode !== 'endless' || S.noChase || S.phase === 'menu') return;
    const x = sx(S.chaseX);
    if (x < -40) return;
    ctx.save();
    ctx.fillStyle = 'rgba(2,0,6,0.94)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    for (let y = 0; y <= H; y += 12) ctx.lineTo(x + Math.sin(y * 0.09 + now * 0.02) * 6 + (Math.random() - 0.5) * 8, y);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
    for (const [col, off] of [[[255, 47, 208], -3], [[34, 230, 255], 3]]) {
      ctx.strokeStyle = rgba(col, 0.6); ctx.lineWidth = 2;
      ctx.beginPath();
      for (let y = 0; y <= H; y += 12) {
        const xx = x + off + Math.sin(y * 0.09 + now * 0.02) * 6 + (Math.random() - 0.5) * 8;
        if (y === 0) ctx.moveTo(xx, y); else ctx.lineTo(xx, y);
      }
      ctx.stroke();
    }
    ctx.restore();
    const near = (S.ball.x - S.chaseX) / PX_PER_M;
    if (near < 15 && S.phase === 'run') {
      const a = (1 - near / 15) * 0.35;
      const g = ctx.createLinearGradient(0, 0, W * 0.4, 0);
      g.addColorStop(0, rgba(RED, a)); g.addColorStop(1, rgba(RED, 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W * 0.4, H);
    }
  }
  const gradeCol = (g) => (g === 'perfect' ? LIME : g === 'good' ? [255, 190, 60] : RED);
  function drawLanding(now) {
    const b = S.ball;
    if (S.phase !== 'run' || b.on || S.upperOn || b.air < 0.12) return;
    const L = NR.predictLanding(false);
    if (!L) return;
    const D = NR.predictLanding(true);
    if (D) {
      const dx = sx(D.x), dy = sy(D.y), dr = 6, dc = D.upper ? [255, 230, 90] : gradeCol(D.grade);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = rgba(dc, 0.55); ctx.strokeStyle = rgba(dc, 0.9); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(dx, dy - dr); ctx.lineTo(dx + dr, dy); ctx.lineTo(dx, dy + dr); ctx.lineTo(dx - dr, dy); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    const col = L.upper ? [255, 230, 90] : gradeCol(L.grade);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // the path, as a fading dotted line
    for (let i = 0; i < L.path.length; i += 2) {
      const a = 0.35 * (1 - i / L.path.length);
      ctx.fillStyle = rgba(col, a);
      ctx.fillRect(sx(L.path[i]) - 1.5, sy(L.path[i + 1]) - 1.5, 3, 3);
    }
    // a ring where it touches down, pulsing
    const x = sx(L.x), y = sy(L.y), r = 9 + 2 * Math.sin(now * 0.012);
    ctx.strokeStyle = rgba(col, 0.95); ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = rgba(col, 0.35);
    ctx.beginPath(); ctx.arc(x, y, r * 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawBall(now) {
    const b = S.ball;
    const col = S.fever > 0 ? mix(skinRGB(SKIN(), S.t), FIRE, 0.7) : skinRGB(SKIN(), S.t);
    const r = Math.max(6, R * CAM.s);
    const x = sx(b.x + b.offx), y = sy(b.y + b.offy);

    // trail
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'butt';                  // round caps overlap and add up into beads
    const tr = TRAIL, n = tr.length;
    for (let i = 1; i < n; i++) {
      const t = i / n;
      ctx.strokeStyle = rgba(S.fever > 0 ? mix(col, [255, 230, 90], t) : col, t * 0.5);
      ctx.lineWidth = r * 1.4 * t;
      ctx.beginPath(); ctx.moveTo(sx(tr[i - 1].x), sy(tr[i - 1].y)); ctx.lineTo(sx(tr[i].x), sy(tr[i].y)); ctx.stroke();
    }
    const halo = ctx.createRadialGradient(x, y, r * 0.5, x, y, r * (S.fever > 0 ? 4.5 : 3.2));
    halo.addColorStop(0, rgba(col, 0.55)); halo.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(x, y, r * 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    if (NR.gliding() && !b.on && !S.upperOn && S.phase === 'run') {
      // wings: two soft sweeps either side, beating slowly, folded while diving
      const spread = S.held ? 0.35 : 1, beat = Math.sin(now * 0.008) * 0.25;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = rgba(mix(col, WHITE, 0.4), 0.8);
      ctx.lineWidth = Math.max(2, r * 0.25);
      ctx.lineCap = 'round';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(x + side * r * 0.6, y);
        ctx.quadraticCurveTo(x + side * r * 2.2 * spread, y - r * (1.6 + beat) * spread, x + side * r * 3.4 * spread, y - r * (0.4 + beat) * spread);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.fillStyle = S.fever > 0 ? '#3a1204' : '#0a0514';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-b.ang);                    // screen y is flipped, so the spin is too
    ctx.strokeStyle = rgba(mix(col, WHITE, 0.3), 0.9);
    ctx.lineWidth = Math.max(1.5, r * 0.16);
    ctx.beginPath(); ctx.arc(0, 0, r * 0.55, -0.6, 0.6); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, r * 0.55, Math.PI - 0.6, Math.PI + 0.6); ctx.stroke();
    ctx.fillStyle = rgba(mix(col, WHITE, 0.5), 0.95);
    ctx.beginPath(); ctx.arc(0, -r * 0.55, r * 0.14, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = rgba(mix(col, WHITE, 0.25), 1);
    ctx.lineWidth = Math.max(2, r * 0.22);
    ctx.beginPath(); ctx.arc(x, y, r * 0.9, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath(); ctx.arc(x - r * 0.35, y - r * 0.35, r * 0.18, 0, Math.PI * 2); ctx.fill();
  }

  function drawParts() {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of fx.parts) {
      const a = 1 - p.life / p.max;
      ctx.fillStyle = rgba(p.col, a);
      const s = p.size * Math.max(0.6, CAM.s);
      ctx.fillRect(sx(p.x) - s / 2, sy(p.y) - s / 2, s, s);
    }
    ctx.restore();
  }

  function glowText(txt, x, y, size, col, align = 'left', alpha = 1) {
    ctx.font = `800 ${size}px Orbitron, ui-monospace, "Cascadia Mono", Consolas, monospace`;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.save();
    ctx.shadowColor = rgba(col, 0.9 * alpha); ctx.shadowBlur = size * 0.6;
    ctx.fillStyle = rgba(mix(col, WHITE, 0.55), alpha);
    ctx.fillText(txt, x, y);
    ctx.restore();
  }

  function drawTexts() {
    for (const t of fx.texts) {
      const k = t.t / t.life;
      const a = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
      glowText(t.txt, sx(t.x), sy(t.y) - 40 - k * 36 + t.dy, 18 + (t.txt.length < 6 ? 4 : 0), t.col, 'center', a);
    }
  }

  function drawHud() {
    if (S.phase === 'menu') return;
    const b = S.ball, cyan = [34, 230, 255], pink = [255, 47, 208];
    const small = W < 520;
    const big = small ? 22 : 28;
    glowText(`${Math.floor(S.mode === 'ladders' ? Math.max(0, b.x / PX_PER_M) : S.dist)} m`, 16, 16 + big, big, cyan);
    let line2 = '';
    if (S.mode === 'endless') line2 = `SCORE ${Math.floor(S.dist) + S.bonus}`;
    else if (S.mode === 'sprint') line2 = fmtTime(S.clock + S.penalty) + `  / ${SPRINT_M} m`;
    else if (S.mode === 'ladders') line2 = fmtTime(S.clock) + `  / ${LADDERS_M} m`;
    else line2 = `${S.perfects} perfect`;
    glowText(line2, 16, 16 + big + 22, 14, pink);
    const kmh = Math.round(Math.abs((b.on || S.upperOn) ? b.s : Math.hypot(b.vx, b.vy)) / PX_PER_M * 3.6);
    glowText(`${kmh} km/h`, 16, 16 + big + 42, 12, [200, 190, 255], 'left', 0.8);
    if (S.upperOn && S.upperSide < 0) glowText('CEILING GLIDE', W - 16, 16 + big, 14, [255, 230, 90], 'right');

    // streak pips, or the fever bar while burning
    const px = 16, py = 16 + big + 58;
    if (S.fever > 0) {
      ctx.fillStyle = rgba(FIRE, 0.25); ctx.fillRect(px, py, 90, 6);
      ctx.fillStyle = rgba(FIRE, 0.95); ctx.fillRect(px, py, 90 * S.fever / FEVER_TIME, 6);
    } else {
      for (let i = 0; i < FEVER_STREAK; i++) {
        const on = i < S.streak % FEVER_STREAK;
        const x = px + 6 + i * 16, y = py + 3;
        ctx.fillStyle = on ? rgba(LIME, 1) : 'rgba(255,255,255,0.18)';
        ctx.beginPath(); ctx.moveTo(x, y - 5); ctx.lineTo(x + 4, y); ctx.lineTo(x, y + 5); ctx.lineTo(x - 4, y); ctx.closePath(); ctx.fill();
      }
    }

    if (S.flow > 0) glowText(`FLOW ×${S.flow}`, px + 104, py + 7, 12, S.flow >= FLOW_MAX ? FIRE : LIME, 'left', 0.9);
    if (NR.gliding()) glowText('GLIDE', px + 104, py + 24, 12, [34, 230, 255], 'left', 0.9);

    glowText(`◆ ${S.runShards}`, W - 16, 16 + 22, 20, skinRGB(SKIN(), S.t), 'right');

    if (S.mode === 'airtime') {
      glowText(`${Math.floor(S.dist)} m`, W / 2, 16 + 34, 34, cyan, 'center');
      glowText(`height ${S.maxHeight.toFixed(1)} m`, W / 2, 16 + 52, 12, b.on ? [200, 190, 255] : LIME, 'center', 0.9);
      glowText(`air ${S.airSec.toFixed(1)} s`, W / 2, 16 + 68, 12, b.on ? [200, 190, 255] : LIME, 'center', 0.9);
    }
    if (S.mode === 'endless' && !S.noChase && S.phase === 'run') {
      const near = Math.max(0, (b.x - S.chaseX) / PX_PER_M);
      if (near < 30) glowText(`blackout ${near.toFixed(0)} m`, W - 16, 16 + 44, 12, RED, 'right');
    }

    const lost = S.phase === 'run' && S.noProgT > NO_PROGRESS;
    if (lost) glowText('getting nowhere? press R to restart', W / 2, H - 44, 13, [255, 150, 200], 'center', 0.9);
    stageRestart.hidden = !lost;

    // the button itself, lit while held
    if (S.phase === 'run') {
      const x = W / 2, y = H - 22, on = S.held;
      ctx.strokeStyle = on ? rgba(LIME, 0.9) : 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.stroke();
      if (on) { ctx.fillStyle = rgba(LIME, 0.5); ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill(); }
    }
  }

  function scene(now, players) {
    const z = zone();
    drawBackdrop(z, now);
    ctx.save();
    if (fx.shake > 0) ctx.translate((Math.random() - 0.5) * fx.shake * 24, (Math.random() - 0.5) * fx.shake * 24);
    drawTrack(z);
    drawFinish();
    drawPads(now);
    if (!racing()) drawShards(now);
    for (const p of players) as(p, () => drawLanding(now), false);
    // the other ball too, wherever it happens to be in shot
    const shown = racing() ? [P1, P2] : S.mode === 'airtime' ? airtimePlayers() : [P1];
    for (const p of shown) as(p, () => drawBall(now), false);
    drawParts();
    drawChaser(now);
    drawTexts();
    ctx.restore();
  }

  function render(now) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (racing() && race.split) {
      // a half each: cyan on the left, orange on the right, each following their own ball
      [P1, P2].forEach((p, i) => {
        ctx.save();
        ctx.beginPath(); ctx.rect(i * W / 2, 0, W / 2, H); ctx.clip();
        ctx.translate(i * W / 2, 0);
        halfWide(() => as(p, () => scene(now, [p])));
        ctx.restore();
      });
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillRect(W / 2 - 1, 0, 2, H);
    } else scene(now, racing() ? [P1, P2] : [P1]);
    if (fx.flash > 0) { ctx.fillStyle = `rgba(255,240,220,${fx.flash * 0.5})`; ctx.fillRect(0, 0, W, H); }
    if (racing()) drawRaceHud(); else drawHud();
  }

  // the race's HUD: each player's distance in their colour, the clock, and a strip with
  // both balls on it between the start and the finish line
  function drawRaceHud() {
    if (P1.S.phase === 'menu') return;
    const small = W < 520, big = small ? 20 : 26;
    for (const [p, i] of [[P1, 0], [P2, 1]]) {
      const col = skinRGB(p.skin(), p.S.t), x = i ? W - 16 : 16, al = i ? 'right' : 'left';
      glowText(`${p.name.toUpperCase()} ${Math.floor(Math.max(0, p.S.ball.x) / PX_PER_M)} m`, x, 16 + big, big, col, al);
      const keys = TOUCH ? (i ? 'hold the right half' : 'hold the left half') : i ? 'arrows' : 'W A S D';
      glowText(p.S.held ? 'rolling' : keys, x, 16 + big + 20, 12, [200, 190, 255], al, 0.8);
      if (p.S.buff > 1.01) glowText('catching up', x, 16 + big + 36, 12, LIME, al, 0.85);
    }
    glowText(fmtTime(P1.S.clock), W / 2, 16 + 28, 22, [34, 230, 255], 'center');
    const x0 = W * 0.3, x1 = W * 0.7, y = 16 + 44;
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(x0, y, x1 - x0, 3);
    ctx.fillStyle = rgba(LIME, 0.9); ctx.fillRect(x1 - 2, y - 5, 3, 13);
    for (const p of [P1, P2]) {
      const f = clamp(p.S.ball.x / (RACE_M * PX_PER_M), 0, 1);
      ctx.fillStyle = rgba(skinRGB(p.skin(), p.S.t), 1);
      ctx.beginPath(); ctx.arc(x0 + (x1 - x0) * f, y + 1.5, 6, 0, Math.PI * 2); ctx.fill();
    }
    stageRestart.hidden = true;
  }

  // ---------- sound ----------
  /* Web Audio only. The music's tempo follows the ball's speed. A low hum that rises with speed on the track (no hiss of
     wind or whoosh on take-off: it sounded like a sledge on snow), blips for
     landings and shards, and a small synthwave loop: bass on the
     eighths and an arpeggio on the sixteenths over Am F C G. */
  const Snd = (() => {
    let ac = null, master = null, music = null, on = false;
    let hum, humGain;
    let nextNote = 0, stepN = 0;
    const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
    const CHORDS = [[45, 0, 3, 7], [41, 0, 4, 7], [48, 0, 4, 7], [43, 0, 4, 7]];
    const ARP = [0, 1, 2, 3, 2, 1, 2, 3];
    // the tempo follows the ball: BPM_SLOW rolling along, BPM_FAST flat out, eased so it never lurches
    const BPM_SLOW = 88, BPM_FAST = 150, SPEED_SLOW = 450, SPEED_FAST = 1500;
    let bpm = 110, SIX = 60 / bpm / 4;

    function init() {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ac = new AC();
      master = ac.createGain(); master.gain.value = 0.5; master.connect(ac.destination);
      music = ac.createGain(); music.gain.value = 0.22; music.connect(master);
      hum = ac.createOscillator(); hum.type = 'triangle'; hum.frequency.value = 60;
      humGain = ac.createGain(); humGain.gain.value = 0;
      hum.connect(humGain).connect(master); hum.start();
      nextNote = ac.currentTime + 0.1;
    }

    function voice(freq, t, dur, type, vol, cutoff, dest, slide) {
      const o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter();
      o.type = type; o.frequency.setValueAtTime(freq, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
      f.type = 'lowpass'; f.frequency.value = cutoff;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(f).connect(g).connect(dest || master);
      o.start(t); o.stop(t + dur + 0.02);
    }

    function noiseHit(t, dur, vol, cutoff) {
      const n = Math.floor(ac.sampleRate * dur), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      s.buffer = buf; f.type = 'lowpass'; f.frequency.value = cutoff; g.gain.value = vol;
      s.connect(f).connect(g).connect(master); s.start(t);
    }

    function sfx(name) {
      if (!on || !ac) return;
      const t = ac.currentTime;
      switch (name) {
        case 'perfect': voice(880, t, 0.12, 'sine', 0.18, 6000); voice(1320, t + 0.06, 0.2, 'sine', 0.16, 6000); break;
        case 'good': voice(660, t, 0.12, 'sine', 0.12, 4000); break;
        // a timed jump: a rising pair, the great one a fifth higher and brighter
        case 'jump': voice(midi(64), t, 0.1, 'square', 0.07, 3000); voice(midi(71), t + 0.05, 0.18, 'square', 0.07, 4000); break;
        case 'hop': voice(midi(64), t, 0.08, 'square', 0.05, 2000); voice(midi(67), t + 0.04, 0.12, 'square', 0.05, 2500); break;
        // kept at or under the backing music (its kick lands at about 0.055)
        case 'slam': noiseHit(t, 0.18, 0.06, 700); voice(110, t, 0.2, 'sine', 0.06, 600, null, 50); break;
        case 'shard': voice(1760 + Math.random() * 200, t, 0.08, 'sine', 0.08, 8000); break;
        case 'fever': [0, 4, 7, 12, 16].forEach((n, i) => voice(midi(69 + n), t + i * 0.05, 0.2, 'square', 0.07, 3000)); break;
        case 'go': voice(midi(57), t, 0.15, 'square', 0.08, 2000); voice(midi(69), t + 0.08, 0.25, 'square', 0.08, 2500); break;
        case 'over': voice(440, t, 0.7, 'sawtooth', 0.12, 1200, null, 90); break;
        case 'finish': [0, 4, 7, 12].forEach((n, i) => voice(midi(72 + n), t + i * 0.09, 0.3, 'square', 0.08, 3500)); break;
      }
    }

    function update(ball, speed, phase) {
      if (!on || !ac) return;
      const t = ac.currentTime;
      const running = phase === 'run';
      humGain.gain.setTargetAtTime(running && ball.on ? 0.03 + Math.min(0.05, speed / 40000) : 0, t, 0.05);
      hum.frequency.setTargetAtTime(50 + speed * 0.05, t, 0.05);
      music.gain.setTargetAtTime(running ? 0.22 : 0.1, t, 0.3);
      const want = running ? lerp(BPM_SLOW, BPM_FAST, clamp((speed - SPEED_SLOW) / (SPEED_FAST - SPEED_SLOW), 0, 1)) : 100;
      bpm += (want - bpm) * 0.02;             // about a second to follow, at 60 fps
      SIX = 60 / bpm / 4;
      if (nextNote < t) nextNote = t + 0.05;
      while (nextNote < t + 0.15) {
        const bar = Math.floor(stepN / 16) % 4, s = stepN % 16, ch = CHORDS[bar];
        const tones = [ch[1], ch[2], ch[3], ch[1] + 12];
        voice(midi(ch[0] + 24 + tones[ARP[s % 8]]), nextNote, SIX * 0.9, 'square', 0.05, 2200, music);
        if (s % 2 === 0) voice(midi(ch[0] - 12 + (s % 4 === 2 ? 12 : 0)), nextNote, SIX * 1.8, 'sawtooth', 0.12, 500, music);
        if (running && s % 4 === 0) voice(120, nextNote, 0.18, 'sine', 0.25, 400, music, 40);
        nextNote += SIX; stepN++;
      }
    }

    function setOn(v) {
      on = v;
      if (v && !ac) init();
      if (ac) { if (v) ac.resume(); else ac.suspend(); }
    }
    function wake() { if (on && ac && ac.state === 'suspended') ac.resume(); }

    return { sfx, update, setOn, wake, get on() { return on; } };
  })();

  // ---------- input ----------
  const holds = new Set(), holds2 = new Set();
  const P1_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space']);
  const P2_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter']);
  const modalOpen = () => !$('help').hidden || !$('balls').hidden || !$('scenes').hidden;

  function press(src, second) {
    if (modalOpen()) return;
    if (second) {
      // the orange ball's button: it rolls with the race, and can start one
      holds2.add(src);
      P2.S.held = true;
      if (P1.S.phase === 'menu' || (P1.S.phase === 'over' && P1.S.overT > 0.7) || P1.S.phase === 'paused') { holds2.delete(src); press(src); release(src); holds2.add(src); P2.S.held = true; }
      return;
    }
    if (save.sound && !Snd.on) Snd.setOn(true);     // browsers want a gesture before any audio
    Snd.wake();
    const first = holds.size === 0;
    holds.add(src);
    S.held = true;
    if (!first) return;
    if (S.phase === 'menu') startRun();
    else if (S.phase === 'over' && S.overT > 0.7) startRun();
    else if (S.phase === 'paused') { S.phase = 'run'; panel.hidden = true; }
  }

  function release(src) {
    holds.delete(src); holds2.delete(src);
    P1.S.held = holds.size > 0;
    P2.S.held = holds2.size > 0;
  }

  function releaseAll() { holds.clear(); holds2.clear(); P1.S.held = false; P2.S.held = false; }

  function pause() {
    releaseAll();
    if (S.phase === 'run') { S.phase = 'paused'; showPanel(); }
  }

  stage.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    e.preventDefault();
    try { stage.setPointerCapture(e.pointerId); } catch (err) { /* synthetic event */ }
    // in a race the screen is two buttons: the left half cyan's, the right half orange's
    const r = stage.getBoundingClientRect();
    press('p' + e.pointerId, racing() && e.clientX > r.left + r.width / 2);
  });
  const up = (e) => release('p' + e.pointerId);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
  stage.addEventListener('contextmenu', (e) => e.preventDefault());

  const KEYS = new Set(['Space', 'ArrowDown', 'ArrowUp', 'Enter', 'KeyS']);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeModals(); return; }
    if (e.code === 'KeyP' && !modalOpen()) {
      e.preventDefault();
      if (e.repeat) return;
      if (S.phase === 'run') pause();
      else if (S.phase === 'paused') { S.phase = 'run'; panel.hidden = true; }
      return;
    }
    if (e.code === 'KeyR' && !e.ctrlKey && !e.metaKey && !e.altKey && !modalOpen()) {
      e.preventDefault();
      if (!e.repeat) restart();
      return;
    }
    const raceKey = racing() && (P1_KEYS.has(e.code) || P2_KEYS.has(e.code));
    if ((!KEYS.has(e.code) && !raceKey) || modalOpen()) return;
    e.preventDefault();
    if (e.repeat) return;
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    press('k' + e.code, racing() && P2_KEYS.has(e.code));
  });
  window.addEventListener('keyup', (e) => {
    if (!KEYS.has(e.code) && !(racing() && (P1_KEYS.has(e.code) || P2_KEYS.has(e.code)))) return;
    if (!modalOpen()) e.preventDefault();
    release('k' + e.code);
  });
  window.addEventListener('blur', releaseAll);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); persist(); } });
  window.addEventListener('pagehide', persist);

  // ---------- chrome ----------
  $('btn-restart').addEventListener('click', () => { $('btn-restart').blur(); restart(); });
  $('btn-quit').addEventListener('pointerdown', (e) => e.stopPropagation());
  $('btn-quit').addEventListener('click', () => {
    $('btn-quit').blur();
    if (S.phase !== 'run' && S.phase !== 'paused') return;
    releaseAll();
    if (S.phase === 'paused') S.phase = 'run';
    for (const p of airtimePlayers().slice(1)) {
      p.S.phase = 'over';
      p.S.overReason = 'quit';
    }
    finish('quit');
  });

  $('btn-pause').addEventListener('click', () => {
    $('btn-pause').blur();
    if (S.phase === 'run') pause();
    else if (S.phase === 'paused') { S.phase = 'run'; panel.hidden = true; }
  });
  // start as if the page had never been opened: bests, shards and balls all gone
  const wipe = $('btn-wipe');
  wipe.addEventListener('pointerdown', (e) => e.stopPropagation());
  wipe.addEventListener('click', () => {
    if (!confirm('Start over from scratch? Every best, shard and ball will be wiped.')) return;
    wiping = true;
    try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* storage blocked */ }
    location.reload();
  });

  // the on-screen restart offer: its press must not also count as the main button
  const stageRestart = $('btn-stage-restart');
  stageRestart.addEventListener('pointerdown', (e) => e.stopPropagation());
  stageRestart.addEventListener('click', () => { stageRestart.blur(); restart(); });
  document.querySelectorAll('.mode').forEach((b) => b.addEventListener('click', () => {
    opponentCount = clamp(Number(b.dataset.opponents) || 0, 0, 3);
    save.opponentCount = opponentCount;
    persist();
    document.querySelectorAll('.mode').forEach((other) => {
      const on = other === b;
      other.classList.toggle('on', on);
      other.setAttribute('aria-pressed', on);
    });
    setMode('airtime');
    b.blur();
  }));

  const btnSound = $('btn-sound');
  function syncSound() {
    // the words on a wide screen, a speaker on a phone (style.css swaps them)
    const word = `Sound: ${save.sound ? 'on' : 'off'}`;
    btnSound.innerHTML = `<span class="long">${word}</span>` +
      `<span class="short" aria-hidden="true">${save.sound ? '\u{1F50A}' : '\u{1F507}'}</span>`;
    btnSound.setAttribute('aria-label', word);
    btnSound.setAttribute('aria-pressed', save.sound);
  }
  btnSound.addEventListener('click', () => {
    save.sound = !save.sound; persist();
    Snd.setOn(save.sound); syncSound(); btnSound.blur();
  });

  function openModal(id) { pause(); $(id).hidden = false; }
  function closeModals() { $('help').hidden = true; $('balls').hidden = true; $('scenes').hidden = true; cancelAnimationFrame(sceneAnim); }

  $('btn-help').addEventListener('click', () => openModal('help'));
  $('btn-balls').addEventListener('click', () => { drawSkins(); openModal('balls'); });
  $('btn-scene').addEventListener('click', () => { drawScenes(); openModal('scenes'); });
  document.querySelectorAll('.modal').forEach((m) => {
    m.addEventListener('click', (e) => { if (e.target === m || e.target.classList.contains('close')) closeModals(); });
  });

  function drawSkins() {
    $('purse').textContent = save.shards;
    const box = $('skins');
    box.innerHTML = '';
    for (const sk of SKINS) {
      const owned = save.owned.includes(sk.id);
      const b = document.createElement('button');
      b.className = 'skin' + (save.skin === sk.id ? ' on' : '');
      b.disabled = !owned && save.shards < sk.cost;
      const c = document.createElement('canvas');
      c.width = c.height = 72;
      const g = c.getContext('2d'), col = skinRGB(sk.id, 1.3);
      const halo = g.createRadialGradient(36, 36, 8, 36, 36, 36);
      halo.addColorStop(0, rgba(col, 0.6)); halo.addColorStop(1, rgba(col, 0));
      g.fillStyle = halo; g.fillRect(0, 0, 72, 72);
      g.fillStyle = '#0a0514'; g.beginPath(); g.arc(36, 36, 18, 0, Math.PI * 2); g.fill();
      g.strokeStyle = rgba(mix(col, WHITE, 0.25), 1); g.lineWidth = 4;
      g.beginPath(); g.arc(36, 36, 16, 0, Math.PI * 2); g.stroke();
      b.appendChild(c);
      const label = document.createElement('span');
      label.innerHTML = `<span class="name">${sk.name}</span><span class="cost">${save.skin === sk.id ? 'rolling' : owned ? 'owned' : `◆ ${sk.cost}`}</span>`;
      b.appendChild(label);
      b.addEventListener('click', () => {
        if (!save.owned.includes(sk.id)) {
          if (save.shards < sk.cost) return;
          save.shards -= sk.cost;
          save.owned.push(sk.id);
        }
        save.skin = sk.id;
        persist();
        drawSkins();
        if (S.phase === 'menu') showPanel();
      });
      box.appendChild(b);
    }
  }

  // the Scene card: one button per backdrop, each with a small live preview of it
  let sceneAnim = 0;
  const PREVIEW_W = 160, PREVIEW_H = 90;
  function drawScenes() {
    $('scene-purse').textContent = save.shards;
    const box = $('scenes-list');
    box.innerHTML = '';
    const previews = [];
    for (const sc of SCENES) {
      const b = document.createElement('button'), cost = SCENE_COSTS[sc.id];
      b.className = 'scene' + (save.scene === sc.id ? ' on' : '');
      b.dataset.scene = sc.id;
      b.disabled = !sceneOwned(sc.id) && save.shards < cost;
      b.setAttribute('aria-pressed', save.scene === sc.id ? 'true' : 'false');
      const c = document.createElement('canvas');
      c.width = PREVIEW_W * DPR; c.height = PREVIEW_H * DPR;
      previews.push([sc, c]);
      b.appendChild(c);
      const label = document.createElement('span');
      label.className = 'label';
      const owned = save.scenesOwned.includes(sc.id);
      label.innerHTML = `<span class="name">${sc.name}</span><span class="cost">${save.scene === sc.id ? 'showing' : owned ? 'owned' : SCENES_FREE_FOR_TESTING ? `◆ ${cost} · free to test` : `◆ ${cost}`}</span>`;
      b.appendChild(label);
      b.addEventListener('click', () => {
        if (!sceneOwned(sc.id)) {
          if (save.shards < cost) return;
          save.shards -= cost;
          save.scenesOwned.push(sc.id);
        }
        save.scene = sc.id;
        persist();
        drawScenes();
      });
      box.appendChild(b);
    }
    cancelAnimationFrame(sceneAnim);
    const paint = (now) => {
      if ($('scenes').hidden) return;
      const z = zone();
      for (const [sc, c] of previews) {
        const g = c.getContext('2d');
        g.setTransform(DPR, 0, 0, DPR, 0, 0);
        sc.draw(g, PREVIEW_W, PREVIEW_H, z, now, CAM.x);
      }
      sceneAnim = requestAnimationFrame(paint);
    };
    sceneAnim = requestAnimationFrame(paint);
  }

  // ---------- loop ----------
  let last = performance.now(), acc = 0, trimT = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!S.frozen) {
      if (S.phase === 'run') {
        acc += dt;
        while (acc >= STEP) {
          if (racing()) raceStep();
          else if (S.mode === 'airtime') airtimeStep();
          else tick(STEP);
          acc -= STEP;
          if (S.phase !== 'run') { acc = 0; break; }
        }
      } else {
        acc = 0;
        if (S.phase === 'over') {
          S.overT += dt;
          if (S.overT > 0.7) $('panel-hint').classList.remove('wait');
          if (S.overReason === 'void') flyStep(dt);
        }
      }
      updateFx(dt);
      if (!(S.phase === 'over' && S.overReason === 'void')) updateCamera(dt);   // let a fall drop out of shot
      trimT += dt;
      if (trimT > 5 && S.phase === 'run') {
        trimT = 0;
        const behind = cam.x - W / cam.s;
        // Snakes & Ladders keeps enough track behind for a snake to send the ball back onto
        const keep = S.mode === 'ladders' ? S.ball.x - SNAKE_M * PX_PER_M - 3000 : behind;
        S.track.trim((S.mode === 'endless' ? Math.min(S.chaseX, behind) : Math.min(behind, keep)) - 1500);
      }
    }
    const b = S.ball;
    Snd.update(b, Math.abs((b.on || S.upperOn) ? b.s : Math.hypot(b.vx, b.vy)), S.phase);
    render(now);
    requestAnimationFrame(frame);
  }

  // one physics step of a race: both balls, each nudged by the rubber band
  function raceStep() {
    const gap = (P1.S.ball.x - P2.S.ball.x) / PX_PER_M;
    P1.S.buff = rubberBand(gap);
    P2.S.buff = rubberBand(-gap);
    if (P1.S.phase === 'run') nr.tick(STEP);
    if (P2.S.phase === 'run') nr2.tick(STEP);
  }

  function airtimeStep() {
    if (S.phase === 'run') tick(STEP);
    for (const p of airtimePlayers().slice(1)) {
      if (p.S.phase !== 'run') continue;
      const b = p.S.ball;
      let hold = false;
      if (b.on || p.S.upperOn) {
        const surface = p.S.upperOn ? p.S.track.upperSurface(b.x, O, p.S.upperIndex) : p.S.track.ground(b.x, O);
        hold = b.s >= 0 ? surface && O.dy < 0 : surface && O.dy > 0;
      } else if (!b.on && b.air > 0.35) {
        const dive = p.nr.predictLanding(true), glide = p.nr.predictLanding(false);
        const rank = { perfect: 3, good: 2, slam: 1 };
        hold = !!dive && (!glide || (rank[dive.grade] || 0) > (rank[glide.grade] || 0));
      }
      p.S.held = hold;
      p.nr.tick(STEP);
    }
  }

  // ---------- debug handle ----------
  expose('__neonRoll', {
    get state() { return S; },
    get state2() { return P2.S; },
    get race() { return race; },
    hold2(v) { P2.S.held = !!v; },
    raceStep,
    get track() { return S.track; },
    get save() { return save; },
    get cam() { return cam; },
    get view() { return { W, H, DPR }; },
    constants: { PX_PER_M, STEP, G, AIR_G, GLIDE_G, GLIDE_STREAK, LIP_CURVE, CRUISE, FLOW_SPEED, FLOW_MAX, HOLD_G, DIVE_G, DRAG, R, SPRINT_M, FEVER_STREAK, PERFECT_DEG, GOOD_DEG, GOOD_KEEP, SLAM_MIN, LIP_KINK, UPPER_WAVE, UPPER_GAP_MIN_SPACING, CEILING_STICKINESS, CEILING_GLIDE_HOLD, CEILING_GLIDE_FADE, UPPER_FIRST_UNLOCK, UPPER_LAYER_SPACING },
    setMode,
    // start a run in a mode; opts.seed pins the track, opts.noChase keeps the blackout away
    start(mode, opts = {}) {
      setMode(mode || S.mode);
      if (opts.seed != null) resetWorld(opts.seed);
      S.noChase = !!opts.noChase;
      startRun();
    },
    // advance the simulation by whole physics steps, without drawing
    step(sec) {
      let n = Math.round(sec / STEP);
      while (n-- > 0 && S.phase === 'run') { if (racing()) raceStep(); else if (S.mode === 'airtime') airtimeStep(); else tick(STEP); }
      updateCamera(sec);
    },
    hold(v) { S.held = !!v; },
    restart,
    // the track at world x: { y, dy } or null over a gap
    ground(x) { return S.track.ground(x, Q) ? { y: Q.y, dy: Q.dy } : null; },
    predictLanding: (held) => nr.predictLanding(held),
    freeze(v) { S.frozen = !!v; },
    probe() {
      const b = S.ball, on = b.on && S.track.ground(b.x, Q);
      return {
        phase: S.phase, on: !!on, dy: on ? Q.dy : 0, x: b.x, y: b.y, s: b.s, vx: b.vx, vy: b.vy, air: b.air,
        flow: S.flow, dist: S.dist, t: S.t, falls: S.falls, gaps: S.gaps, ladders: S.ladders, snakes: S.snakes, perfects: S.perfects, slams: S.slams, reason: S.overReason,
        lastLip: S.lastLip,
      };
    },
    snapCamera,
    // the Scene card's testing switch (SCENES_FREE_FOR_TESTING), for the tests
    freeScenes(v) { SCENES_FREE_FOR_TESTING = !!v; },
  });

  // ---------- boot ----------
  new ResizeObserver(resize).observe(stage);
  document.querySelectorAll('.mode').forEach((b) => {
    const on = Number(b.dataset.opponents) === opponentCount;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on);
  });
  setMode(save.mode);
  resize();
  syncSound();                             // the context itself waits for the first press
  requestAnimationFrame(frame);
