/* Toy Racers: the race in 3D, the way the game is drawn (the flat top-down desk only under ?2d).

   view.js bakes two pictures: the floor (the ground and the flat things on it) and the track
   (the toy track, puddles, start line), both lit by the theme's lamp. The floor is laid down
   flat; the track is a ribbon carrying its own picture at the track's own height, so where a
   track is raised it stands on supports, with a skirt down its sides and walls along it.
   Everything else that stands up is a low-poly model from models.js, built to the footprint
   the sim collides with: the props, the cars and the gantries. Flat things (spills, cards,
   suds) stay in the floor's picture.

     createWorld3d({ host, before, sim })
       -> { setTrack(tr, T, floor, track, props, gantries), setMarks(canvas), markDirty(),
            prepare(k), resize(w, h, left, top), render(dt, k, t), project(x, y, h), three }

   World units are the sim's: x is the sim's x, z is the sim's y, y is up. */
import * as THREE from 'three';
import { makeCar, makeGantry, makeBauble, makeProp } from './models.js';

// ---------- constants ----------
const GROUND_SCALE = 1.6;     // the bake is drawn at this many pixels per world unit
const FOV = 55;
// the race camera: how far behind and above your car, and how far ahead it looks
const CHASE_BACK = 190, CHASE_UP = 158, CHASE_AHEAD = 125, CHASE_TURN = 4.2;
const WALL_H = 11;
const MAX_FX = 220;
const EDGE = 20;              // how far the track's picture runs past its edge on the floor
const EDGE_RAISED = 8;        // and up in the air, where the wall is the edge
const DECK = 5;
const TAPER = 5;              // samples over which a barrier's end slopes down               // how thick a raised stretch of track is
const SUPPORT = { col: '#efe8da', band: '#e0574a' };

export async function createWorld3d({ host, before, sim }) {
  const { state, COLOURS, DESK_W, DESK_H, SURF, TAU, PROP_KINDS, UNDER_R, supports } = sim;

  // ---------- renderer and scene ----------
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const gl = renderer.domElement;
  gl.className = 'gl';
  host.insertBefore(gl, before);
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#151017');
  scene.fog = new THREE.Fog('#151017', 3000, 9000);
  const camera = new THREE.PerspectiveCamera(FOV, 1.6, 8, 12000);

  const ambient = new THREE.HemisphereLight('#fff8ee', '#5a4a3c', 1.25);
  scene.add(ambient);
  const sun = new THREE.DirectionalLight('#fff3e0', 1.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.6;
  scene.add(sun);
  scene.add(sun.target);

  // the room beyond the desk, so the edge of the world is a floor in the dark, not a void
  const room = new THREE.Mesh(new THREE.PlaneGeometry(30000, 30000), new THREE.MeshLambertMaterial({ color: '#2a2117' }));
  room.rotation.x = -Math.PI / 2;
  room.position.set(DESK_W / 2, -12, DESK_H / 2);
  room.receiveShadow = true;
  scene.add(room);

  // the desk itself: the bake on a slab with a little thickness to it
  const groundTex = new THREE.CanvasTexture(document.createElement('canvas'));
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(DESK_W, DESK_H),
    new THREE.MeshLambertMaterial({ map: groundTex }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(DESK_W / 2, 0, DESK_H / 2);
  ground.receiveShadow = true;
  scene.add(ground);
  const edge = new THREE.Mesh(new THREE.BoxGeometry(DESK_W, 6, DESK_H), new THREE.MeshLambertMaterial({ color: '#3a2e24' }));
  edge.position.set(DESK_W / 2, -4, DESK_H / 2);   // its top 1 under the floor: closer and it fights the floor from afar
  scene.add(edge);

  // the skid marks: the sim's layer, on a sheet just above the floor
  const marksTex = new THREE.CanvasTexture(document.createElement('canvas'));
  const marks = new THREE.Mesh(new THREE.PlaneGeometry(DESK_W, DESK_H),
    new THREE.MeshBasicMaterial({ map: marksTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  marks.rotation.x = -Math.PI / 2;
  marks.position.set(DESK_W / 2, 0.2, DESK_H / 2);
  marks.renderOrder = 1;
  scene.add(marks);
  let marksDirty = false, marksT = 0;

  // the track's own picture, carried on a ribbon at the track's height (setTrack)
  const trackTex = new THREE.CanvasTexture(document.createElement('canvas'));
  const trackMat = new THREE.MeshLambertMaterial({ map: trackTex, transparent: true, alphaTest: 0.02, side: THREE.DoubleSide });
  const marksMat = new THREE.MeshBasicMaterial({ map: marksTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });

  // everything that belongs to one track, thrown away when the next one is laid out
  let trackGroup = new THREE.Group();
  scene.add(trackGroup);
  let lamps = [];

  // ---------- the cars ----------
  const carModels = new Map();   // car object -> model
  const carGroup = new THREE.Group();
  scene.add(carGroup);
  const caretGeo = new THREE.ConeGeometry(3, 6, 4);
  caretGeo.rotateX(Math.PI);

  function modelFor(car) {
    let m = carModels.get(car);
    if (m) return m;
    m = makeCar(COLOURS[car.colour] || COLOURS.red);
    m.group.traverse((o) => { if (o.isMesh && o.material.type !== 'MeshBasicMaterial') o.castShadow = true; });
    m.roll = 0; m.pitch = 0; m.spin = 0; m.lastV = 0;
    if (!car.isPlayer) {
      // a little marker over each rival, so the standings can be read on the track too
      m.caret = new THREE.Mesh(caretGeo, new THREE.MeshBasicMaterial({ color: COLOURS[car.colour].body }));
      m.caret.position.y = 36;
      m.group.add(m.caret);
    }
    carModels.set(car, m);
    carGroup.add(m.group);
    return m;
  }

  function syncCars(dt, t) {
    const live = new Set(state.cars);
    for (const [car, m] of carModels) {
      if (!live.has(car)) { carGroup.remove(m.group); carModels.delete(car); }
    }
    for (const car of state.cars) {
      const m = modelFor(car);
      m.group.position.set(car.x, car.z || 0, car.y);
      m.group.rotation.order = 'YZX';
      m.group.rotation.y = -car.ang;
      // tipped to the slope it is on, eased so the crest of a ramp does not snap it
      const tr = state.track;
      const p = tr && car.si != null ? tr.pts[car.si] : null;
      const grade = p && car.onTrack && !car.air ? p.g * Math.cos(car.ang - p.ang) : (m.grade || 0) * 0.98;
      m.grade = (m.grade || 0) + (grade - (m.grade || 0)) * Math.min(1, dt * 10);
      m.group.rotation.z = Math.atan(m.grade);
      const c = Math.cos(car.ang), s = Math.sin(car.ang);
      const fwd = car.vx * c + car.vy * s;
      const lat = -car.vx * s + car.vy * c;
      // the wheels roll with the ground, the front pair turn with the steering
      m.spin -= (fwd * dt) / m.wheelR;
      for (const w of m.wheels) w.rotation.z = m.spin;
      for (const f of m.front) f.rotation.y = -(car.steer || 0) * 0.42;
      // the body leans out of a slide and squats under power, eased so it never twitches
      const e = 1 - Math.exp(-dt * 8);
      const accel = dt > 0 ? (fwd - m.lastV) / dt : 0;
      m.lastV = fwd;
      const wantRoll = THREE.MathUtils.clamp(-lat / 260, -1, 1) * 0.13;
      const wantPitch = car.air ? THREE.MathUtils.clamp(car.vz / 60, -1, 1) * 0.18
        : THREE.MathUtils.clamp(accel / 900, -1, 1) * 0.05;
      m.roll += (wantRoll - m.roll) * e;
      m.pitch += (wantPitch - m.pitch) * e;
      m.body.rotation.x = m.roll;
      m.body.rotation.z = m.pitch;
      m.flame.visible = car.boost > 0;
      if (m.flame.visible) m.flame.scale.set(1, 0.8 + 0.3 * Math.sin(t * 40 + car.x), 1);
      if (m.caret) {
        m.caret.position.y = 36 + Math.sin(t * 3 + car.y * 0.01) * 2;
        m.caret.rotation.y = t * 1.5;
      }
    }
  }

  // ---------- particles ----------
  const dot = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.5, 'rgba(255,255,255,0.7)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const fxPool = [];
  const fxGroup = new THREE.Group();
  scene.add(fxGroup);
  for (let i = 0; i < MAX_FX; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, transparent: true, depthWrite: false }));
    sp.visible = false;
    fxGroup.add(sp);
    fxPool.push(sp);
  }
  function syncFx() {
    let i = 0;
    for (const f of state.fx) {
      if (i >= MAX_FX) break;
      const sp = fxPool[i++];
      const a = 1 - f.t / f.life;
      const spark = f.kind === 'spark';
      sp.visible = true;
      sp.material.color.set(f.colour);
      sp.material.blending = spark ? THREE.AdditiveBlending : THREE.NormalBlending;
      sp.material.opacity = spark ? a : a * (f.kind === 'smoke' ? 0.45 : 0.6);
      const r = spark ? f.r * 2.2 : f.r * 2 * (1 + (1 - a) * 0.8);
      sp.scale.set(r, r, 1);
      sp.position.set(f.x, (f.z || 0) + (spark ? 6 + a * 4 : r * 0.35 + (f.kind === 'smoke' ? (1 - a) * 14 : 0)), f.y);
    }
    for (; i < MAX_FX; i++) fxPool[i].visible = false;
  }

  // ---------- laying out a track ----------
  // A prop as its low-poly model, turned the way it lies. What a ramp rests on is squashed
  // to fit under the track there.
  function propModel(p, tr, pose) {
    const kind = PROP_KINDS[p.img];
    if (!kind) return null;
    const s = p.s || 1;
    let [L, W, H] = [kind[0] * s, kind[1] * s, kind[2] * s];
    if (p.under) {
      let best = tr.pts[0], bd = Infinity;
      for (const q of tr.pts) { const d = (q.x - p.x) ** 2 + (q.y - p.y) ** 2; if (d < bd) { bd = d; best = q; } }
      const k = (UNDER_R * 2) / Math.max(L, W);
      L *= k; W *= k; H = Math.max(2, best.h - 1);
    }
    const model = makeProp(p.img, L, W, H);
    if (!model) return null;
    // resting on whatever is under it: lifted, or one end on the floor and leaning (the
    // pose comes from the sim, which collides with it in the same place)
    const g = new THREE.Group();
    const lean = new THREE.Group();
    g.add(lean);
    lean.add(model);
    if (pose && !p.under) {
      lean.position.set(pose.te, pose.base, 0);
      lean.rotation.z = pose.pitch;
      model.position.x = -pose.te;
    }
    g.position.set(p.x, 0, p.y);
    g.rotation.y = -(((kind[3] + (p.rot || 0)) * Math.PI) / 180);
    return g;
  }

  // A strip along the track between two offsets from its centreline (or, with `drop`, a
  // skirt hanging down from its edge): the walls, the deck's sides and its underside.
  function strip(tr, from, to, edgeA, edgeB, yA, yB, material, opts = {}) {
    const pos = [], idx = [], uv = [];
    const n = to - from;
    for (let i = 0; i <= n; i++) {
      const p = tr.pts[(from + i) % tr.count];
      const a = edgeA(p), b = edgeB(p);
      pos.push(p.x + p.nx * a, yA(p), p.y + p.ny * a, p.x + p.nx * b, yB(p), p.y + p.ny * b);
      if (opts.uv) uv.push(...opts.uv(p, a), ...opts.uv(p, b));
      if (i < n) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (opts.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, material);
    m.castShadow = opts.cast !== false && !material.transparent;
    m.receiveShadow = true;
    if (opts.order) m.renderOrder = opts.order;
    trackGroup.add(m);
    return m;
  }

  // The runs of samples where `test` holds, as [from, to] index pairs (to may pass count).
  function spans(tr, test) {
    const out = [];
    const c = tr.count;
    let start = -1;
    for (let i = 0; i < c; i++) {
      if (test(tr.pts[i])) { if (start < 0) start = i; }
      else if (start >= 0) { out.push([start, i]); start = -1; }
    }
    if (start >= 0) {
      // it runs on round the start of the lap: join it to a span starting at 0
      if (out.length && out[0][0] === 0) { const first = out.shift(); out.push([start, c + first[1]]); }
      else out.push([start, c]);
    }
    return out;
  }

  function setTrack(tr, T, groundCanvas, trackCanvas, props, gantries) {
    scene.remove(trackGroup);
    trackGroup.traverse((o) => { if (o.isMesh && o.geometry) o.geometry.dispose(); });
    trackGroup = new THREE.Group();
    scene.add(trackGroup);

    groundTex.image = groundCanvas;
    groundTex.colorSpace = THREE.SRGBColorSpace;
    groundTex.anisotropy = maxAniso;
    groundTex.needsUpdate = true;

    // the room takes the ground's own colour, in shadow
    const base = new THREE.Color(T.base || '#6a5a48').multiplyScalar(0.32);
    room.material.color.copy(base);
    scene.background = base.clone().multiplyScalar(0.7);
    scene.fog.color.copy(scene.background);

    // the lamp: where the theme's light comes from, so shadows fall away from it
    const L = T.light || { x: 0.15, y: 0.1 };
    sun.userData.from = new THREE.Vector3((L.x - 0.5) * 1400 - 300, 1400, (L.y - 0.5) * 1000 - 400);

    // ---- the track itself: its picture on a ribbon at its own height ----
    trackTex.image = trackCanvas;
    trackTex.colorSpace = THREE.SRGBColorSpace;
    trackTex.anisotropy = maxAniso;
    trackTex.needsUpdate = true;
    const raisedK = (p) => Math.min(1, p.h / 4);
    const margin = (p) => p.w + EDGE - (EDGE - EDGE_RAISED) * raisedK(p);
    const uvOf = (p, off) => [(p.x + p.nx * off) / DESK_W, 1 - (p.y + p.ny * off) / DESK_H];
    const lift = (p) => p.h + 1.2;    // well clear of the floor and its skid marks
    strip(tr, 0, tr.count, (p) => -margin(p), (p) => margin(p), lift, lift, trackMat, { uv: uvOf, order: 2 });
    strip(tr, 0, tr.count, (p) => -margin(p), (p) => margin(p), (p) => lift(p) + 0.4, (p) => lift(p) + 0.4, marksMat, { uv: uvOf, cast: false, order: 3 });

    // where it is up in the air: a deck with sides and an underside, and posts under it
    const deck = new THREE.MeshStandardMaterial({ color: T.road ? T.road.rim : '#d9dde2', roughness: 0.6, side: THREE.DoubleSide });
    for (const [a, b] of spans(tr, (p) => p.h > 1)) {
      for (const side of [-1, 1]) {
        strip(tr, a, b, (p) => side * margin(p), (p) => side * margin(p), lift, (p) => Math.max(0, lift(p) - DECK), deck);
      }
    }
    // the underside only where there is room under it, or it fights the floor
    for (const [a, b] of spans(tr, (p) => p.h > DECK + 2)) {
      strip(tr, a, b, (p) => -margin(p), (p) => margin(p), (p) => lift(p) - DECK, (p) => lift(p) - DECK, deck);
    }
    const postMat = new THREE.MeshStandardMaterial({ color: SUPPORT.col, roughness: 0.5, flatShading: true });
    const bandMat = new THREE.MeshStandardMaterial({ color: T.road ? T.road.cols ? T.road.cols[0] : SUPPORT.band : SUPPORT.band, roughness: 0.5, flatShading: true });
    for (const sp of supports(tr)) {
      const h = Math.max(1, sp.top - DECK + 3);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(sp.r * 0.8, sp.r, h, 8), postMat);
      post.position.set(sp.x, h / 2, sp.y);
      post.castShadow = post.receiveShadow = true;
      trackGroup.add(post);
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(sp.r * 1.6, sp.r * 1.8, 3, 8), bandMat);
      foot.position.set(sp.x, 1.5, sp.y);
      foot.receiveShadow = true;
      trackGroup.add(foot);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(sp.r * 0.95, sp.r * 0.95, 3, 8), bandMat);
      band.position.set(sp.x, h * 0.6, sp.y);
      trackGroup.add(band);
    }

    // the walls: steel barriers on a toy track, clear tubing on bare ground
    const clear = new THREE.MeshStandardMaterial({ color: '#dff0fb', transparent: true, opacity: 0.32, roughness: 0.05, side: THREE.DoubleSide, depthWrite: false });
    const steel = new THREE.MeshStandardMaterial({ color: '#c9ced6', roughness: 0.35, metalness: 0.55, side: THREE.DoubleSide });
    const rimClear = new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.75, roughness: 0.1, side: THREE.DoubleSide });
    const rimSteel = new THREE.MeshStandardMaterial({ color: '#eef1f4', roughness: 0.25, metalness: 0.6, side: THREE.DoubleSide });
    const walled = (p) => (SURF[p.surf] && SURF[p.surf].wall) || p.h > 2;
    for (const [a, b] of spans(tr, walled)) {
      for (const side of [-1, 1]) {
        const raised = tr.pts[(a + 2) % tr.count].h > 2 && !T.road;
        const steelOn = T.road || raised;
        const off = steelOn ? 6 : 4, h = steelOn ? WALL_H * 0.75 : WALL_H;
        const face = steelOn ? steel : clear, rim = steelOn ? rimSteel : rimClear;
        const at = (p) => side * (p.w + off);
        // each end slopes down to nothing over TAPER samples, so a barrier starts as a ramp
        // you drive past rather than a blunt end a car's corner can be inside for a frame
        const idx = new Map();
        for (let i = a; i <= b; i++) idx.set(tr.pts[i % tr.count], i);
        const tall = (p) => h * Math.min(1, (idx.get(p) - a) / TAPER, (b - idx.get(p)) / TAPER);
        strip(tr, a, b, at, at, lift, (p) => lift(p) + tall(p), face);
        strip(tr, a, b, (p) => side * (p.w + off - 1.6), (p) => side * (p.w + off + 1.6), (p) => lift(p) + tall(p), (p) => lift(p) + tall(p), rim, { cast: false });
      }
    }

    const all = sim.trackProps(tr.def), poses = sim.propPoses(tr.def);
    for (const p of props) {
      if (p.draw === 'bauble') {
        const b = makeBauble(p.size || 26, p.colour || '#c8202c');
        b.position.set(p.x, 0, p.y);
        b.rotation.y = -((p.rot || 0) * Math.PI) / 180;
        b.traverse((o) => { o.castShadow = true; });
        trackGroup.add(b);
        continue;
      }
      const g = propModel(p, tr, poses[all.indexOf(p)]);
      if (g) trackGroup.add(g);
    }

    lamps = [];
    for (const gt of gantries) {
      const g = makeGantry(gt.span, gt.start, T.road && T.road.kerb === 'neon' ? T.road.cols : null);
      g.group.position.set(gt.x, gt.h || 0, gt.y);
      g.group.rotation.y = -gt.ang;
      g.group.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      trackGroup.add(g.group);
      if (gt.start) lamps = g.lamps;
    }
  }

  // Before the countdown: a model for every car, every shader compiled, every texture on
  // the GPU and the shadows drawn once, from the whole-desk view where all of it is on screen.
  async function prepare(k) {
    for (const car of state.cars) modelFor(car);
    placeCamera(k, 0, 0);
    syncCars(0, 0);
    if (renderer.compileAsync) await renderer.compileAsync(scene, camera);
    for (const t of [groundTex, marksTex, trackTex]) renderer.initTexture(t);
    renderer.render(scene, camera);
    await new Promise((r) => requestAnimationFrame(r));
  }

  function setMarks(canvas) {
    marksTex.image = canvas;
    marksTex.colorSpace = THREE.SRGBColorSpace;
    marksTex.needsUpdate = true;
  }

  // ---------- the camera ----------
  const cam = { h: null, eye: new THREE.Vector3(), at: new THREE.Vector3() };
  const over = { eye: new THREE.Vector3(), at: new THREE.Vector3() };
  const chase = { eye: new THREE.Vector3(), at: new THREE.Vector3() };
  let aspect = 1.6;

  // the whole desk, tilted back so it reads as a table in a room
  function overview(t) {
    const tilt = 0.95;  // rad above the horizontal
    const vh = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const d = Math.max((DESK_W * 0.52) / (vh * aspect), (DESK_H * 0.62) / vh);
    const sway = Math.sin(t * 0.12) * 0.05;
    over.at.set(DESK_W / 2, 0, DESK_H / 2 + 40);
    over.eye.set(DESK_W / 2 + Math.sin(sway) * d * 0.5, Math.sin(tilt) * d, DESK_H / 2 + Math.cos(tilt) * d);
  }

  function chaseCam(dt) {
    const you = state.player;
    if (!you) return false;
    // follow the way the car is going rather than the way its nose points, so a slide
    // does not swing the world about; slowly, so a spin does not whip it round either
    const sp = Math.hypot(you.vx, you.vy);
    const want = sp > 40 ? Math.atan2(you.vy, you.vx) : you.ang;
    if (cam.h === null || dt === 0) cam.h = want;
    else {
      let d = want - cam.h;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      cam.h += d * (1 - Math.exp(-dt * CHASE_TURN));
    }
    const c = Math.cos(cam.h), s = Math.sin(cam.h);
    // its height eases after the car's, so a jump lifts the view a little rather than jolting it
    const zz = you.z || 0;
    cam.z = cam.z == null || dt === 0 ? zz : cam.z + (zz - cam.z) * Math.min(1, dt * 3);
    chase.eye.set(you.x - c * CHASE_BACK, CHASE_UP + cam.z, you.y - s * CHASE_BACK);
    chase.at.set(you.x + c * CHASE_AHEAD, cam.z * 0.8, you.y + s * CHASE_AHEAD);
    return true;
  }

  function placeCamera(k, dt, t) {
    overview(t);
    const racing = chaseCam(dt);
    if (!racing) k = 0;
    if (k <= 0) cam.h = null;
    const e = k * k * (3 - 2 * k);
    cam.eye.lerpVectors(over.eye, chase.eye, e);
    cam.at.lerpVectors(over.at, chase.at, e);
    camera.position.copy(cam.eye);
    camera.lookAt(cam.at);
    // fog only once the camera is down at the cars, so the far end of the desk softens
    scene.fog.near = THREE.MathUtils.lerp(8000, 1100, e);
    scene.fog.far = THREE.MathUtils.lerp(14000, 3400, e);
    // the shadow box follows what is on screen: the whole desk, or the stretch round your car
    const size = THREE.MathUtils.lerp(1500, 520, e);
    const cx = THREE.MathUtils.lerp(DESK_W / 2, chase.at.x, e), cz = THREE.MathUtils.lerp(DESK_H / 2, chase.at.z, e);
    const texel = (size * 2) / sun.shadow.mapSize.x;
    const sx = Math.round(cx / texel) * texel, sz = Math.round(cz / texel) * texel;
    const from = sun.userData.from || new THREE.Vector3(-500, 900, -600);
    sun.target.position.set(sx, 0, sz);
    sun.position.set(sx + from.x, from.y, sz + from.z);
    const sc = sun.shadow.camera;
    if (sc.right !== size) {
      sc.left = -size; sc.right = size; sc.top = size; sc.bottom = -size;
      sc.near = 10; sc.far = 4000;
      sc.updateProjectionMatrix();
      // the bias has to grow with the texel, or the whole-desk view stripes itself in acne
      sun.shadow.normalBias = texel * 1.6;
      sun.shadow.bias = -0.0004 - texel * 0.0004;
    }
  }

  // ---------- each frame ----------
  function render(dt, k, t) {
    placeCamera(k, dt, t);
    syncCars(dt, t);
    syncFx();
    // the start lights: red one by one over the countdown, all green at GO, then dark
    if (lamps.length) {
      const racing = state.screen === 'racing';
      const cd = state.countdown;
      const green = racing && cd <= 0 && state.time < 1500;
      lamps.forEach((lamp, i) => {
        const on = racing && (green || (cd > 0 && cd < 3 - i * 0.55));
        lamp.material.color.set(on ? (green ? '#5dff86' : '#ff4a3a') : '#3a3c42');
        lamp.material.emissive.set(on ? (green ? '#2bd860' : '#ff2a1a') : '#000000');
        lamp.material.emissiveIntensity = on ? 1.6 : 0;
      });
    }
    marksT += dt;
    if (marksDirty && marksT > 0.12) { marksTex.needsUpdate = true; marksDirty = false; marksT = 0; }
    renderer.render(scene, camera);
  }

  function resize(w, h, left, top) {
    aspect = w / Math.max(1, h);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    gl.style.left = left + 'px';
    gl.style.top = top + 'px';
  }

  // a point on the desk (h above it) to CSS pixels in the arena
  const v = new THREE.Vector3();
  function project(x, y, h) {
    v.set(x, h || 0, y).project(camera);
    return { x: (v.x + 1) / 2 * gl.clientWidth, y: (1 - v.y) / 2 * gl.clientHeight, behind: v.z > 1 };
  }

  return {
    setTrack, setMarks, prepare, markDirty() { marksDirty = true; }, resize, render, project,
    GROUND_SCALE,
    three: { renderer, scene, camera, carModels, get trackGroup() { return trackGroup; }, get lamps() { return lamps; } },
  };
}
