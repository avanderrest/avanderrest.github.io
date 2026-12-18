/* Snowman Yard: the screen. A Three.js diorama of the yard seen from the south: fresh
   snow in drifts, the ground showing where a ball has been, the dressing lying out in the
   yard, the snowman standing where the little one builds it. The pointer walks the little
   one and orders pushes (a ray onto the ground plane turns a tap into a yard spot); the
   canvas HUD on top carries the tray and the buttons; sound and the save live here too.
   Nothing in here changes the rules. */

import { createYard, W, H, BANDS, TIERS, CELL, GW, GH, KID_R, LIFT_REACH, MIN_STACK } from './sim.js';
import { newSeed, streamFor, hash2 } from '../lib/rng.js';
import { store } from '../lib/save.js';
import { readSeed, writeSeed } from '../lib/seed.js';
import { createAudio } from '../lib/audio.js';
import { fixedLoop } from '../lib/loop.js';
import { expose } from '../lib/debug.js';

// ---------- constants ----------
const save = store('snowman-yard-save-v1');
const audio = createAudio('snowman-yard-sound');
const INK = '#33415e';
const PAPER = '#fff8ec';
const FLAKES = 64;
const DPR_CAP = 2;

const $ = (s) => document.querySelector(s);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const canvas = $('#yard');
const hud = $('#hud'), hctx = hud.getContext('2d');
let vw = 0, vh = 0, dpr = 1;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- the game ----------
const urlSeed = readSeed();
const stored = save.load();
let simSaved = stored && stored.sim;
if (simSaved && urlSeed != null && simSaved.seed !== urlSeed) simSaved = null;
const yard = createYard({ saved: simSaved, seed: urlSeed ?? newSeed(), on: onEvent });
const S = yard.S;
writeSeed(S.seed);

let dirty = false, held = false, heldPush = false, heldBallId = null;
const steer = new Set();
let flakes = [];

// ---------- sound ----------
const sfx = {
  roll(v) { audio.noise({ dur: 0.12, vol: 0.015 + 0.03 * v, filter: 'lowpass', freq: 500 + 500 * v, q: 0.6 }); },
  plop() {
    audio.tone({ freq: 180, to: 90, dur: 0.18, type: 'sine', vol: 0.09 });
    audio.noise({ dur: 0.12, vol: 0.04, filter: 'lowpass', freq: 900 });
  },
  pop() { audio.tone({ freq: 130, to: 260, dur: 0.12, type: 'sine', vol: 0.06 }); },
  tick() { audio.tone({ freq: 660, to: 880, dur: 0.07, type: 'triangle', vol: 0.04 }); },
  judge(stars) {
    const notes = [392, 494, 587, 784].slice(0, 2 + stars);
    notes.forEach((f, i) => audio.tone({ freq: f, dur: 0.3, type: 'triangle', vol: 0.06, delay: i * 0.13 }));
  },
  chime() { [523, 659, 784].forEach((f, i) => audio.tone({ freq: f, dur: 0.25, type: 'sine', vol: 0.05, delay: i * 0.09 })); },
};

// ---------- events out of the sim ----------
const toastEl = $('#toast');
let toastAt = 0;
function toast(txt) {
  toastEl.textContent = txt;
  toastEl.hidden = false;
  toastAt = performance.now() + 2800;
}
// the lift: the ball the kid just put on arcs up from where it lay
let liftAnim = null;
function onEvent(ev, d = {}) {
  switch (ev) {
    case 'roll': sfx.roll(d.v); break;
    case 'stack':
      sfx.plop();
      liftAnim = { id: d.id, x0: d.x, y0: d.y, r: d.r, t0: performance.now() };
      break;
    case 'unstack': sfx.pop(); break;
    case 'pick': sfx.chime(); toast(`+ ${ITEM_NAMES[d.kind]}`); break;
    case 'make': sfx.plop(); toast('A snowball, packed and ready.'); break;
    case 'dress': sfx.tick(); break;
    case 'toosmall': toast(d.txt); break;
    case 'fullmat': sfx.chime(); toast(d.txt); break;
    case 'judge': sfx.judge(d.stars); toast(`${d.points} of ${d.max} — ${d.stars} star${d.stars === 1 ? '' : 's'}`); break;
    case 'say': toast(d.txt); break;
    case 'newyard':
      paintBase(); makeFlakes(); writeSeed(S.seed);
      if (three) { three.pan.set(0, 0); three.orbit = 0; three.spin = 0; three.zoom = 1; three.dist = three.fitCamera(); repaintGround(); rebuildWorld(); }
      break;
    case 'save': dirty = true; break;
  }
}

// what the yard's dressing is called when it is found or in the basket
const ITEM_NAMES = { hat: 'a bobble hat', scarf: 'a red scarf', carrot: 'a carrot', twig: 'a twig', coal: 'a lump of coal' };

// ---------- the base layer: painted once per yard, used as the ground's texture ----------
let baseLayer = null;
function paintBase() {
  baseLayer = document.createElement('canvas');
  baseLayer.width = W; baseLayer.height = H;
  const x = baseLayer.getContext('2d');
  const R = streamFor(S.seed, 'paint');
  x.fillStyle = '#d5e1f3';
  x.fillRect(0, 0, W, H);
  // soft drifts of light and shade
  for (let k = 0; k < 26; k++) {
    const gx = R() * W, gy = R() * H, r = 120 + R() * 260;
    const g = x.createRadialGradient(gx, gy, 0, gx, gy, r);
    g.addColorStop(0, R() < 0.5 ? 'rgba(255,255,255,0.45)' : 'rgba(214,226,240,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.beginPath(); x.arc(gx, gy, r, 0, 7); x.fill();
  }
  // the yard's cells: drifts stand a little proud (that is where the snow is deep),
  // bare patches are flags and winter grass
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const v = S.base[j * GW + i], cx = (i + 0.5) * CELL, cy = (j + 0.5) * CELL;
    if (v === 2) {
      x.fillStyle = 'rgba(150, 170, 200, 0.2)';
      x.beginPath(); x.arc(cx + 2, cy + 4, CELL * 0.74, 0, 7); x.fill();
      x.fillStyle = 'rgba(255, 255, 255, 0.75)';
      x.beginPath(); x.arc(cx, cy, CELL * 0.7, 0, 7); x.fill();
    } else if (v === 0) {
      x.fillStyle = hash2(i, j) < 0.5 ? '#d0d5c3' : '#c8ceba';
      x.beginPath(); x.arc(cx, cy, CELL * 0.42, 0, 7); x.fill();
      if (hash2(i, j, 3) < 0.2) {
        x.fillStyle = 'rgba(105, 115, 92, 0.22)';
        x.beginPath(); x.arc(cx + (hash2(i, j, 5) - 0.5) * 10, cy + (hash2(i, j, 7) - 0.5) * 10, 1.6, 0, 7); x.fill();
      }
    }
  }
  // a grain of shadow in the snow
  x.fillStyle = 'rgba(120,140,170,0.06)';
  for (let k = 0; k < 2400; k++) x.fillRect(R() * W, R() * H, 2, 2);
}

// tracks: the ground canvas = base + one path of every mowed cell, repainted when the
// mowed count changes (snow never comes back, so the count only ever grows)
const groundCanvas = document.createElement('canvas');
groundCanvas.width = W; groundCanvas.height = H;
let mowCount = -1;
function repaintGround() {
  const x = groundCanvas.getContext('2d');
  x.drawImage(baseLayer, 0, 0);
  const p = new Path2D();
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const k = j * GW + i;
    if (S.cur[k] >= S.base[k]) continue;
    p.moveTo((i + 0.5) * CELL + CELL * 0.55, (j + 0.5) * CELL);
    p.arc((i + 0.5) * CELL, (j + 0.5) * CELL, CELL * 0.55, 0, 7);
  }
  x.fillStyle = 'rgba(146,164,196,0.4)';
  x.fill(p);
  if (three) three.groundTex.needsUpdate = true;
}
function updateTracks() {
  let n = 0;
  for (let k = 0; k < GW * GH; k++) if (S.cur[k] < S.base[k]) n++;
  if (n !== mowCount) { mowCount = n; repaintGround(); }
}

// ---------- snowfall ----------
function makeFlakes() {
  const R = streamFor(S.seed, 'flakes');
  flakes = Array.from({ length: FLAKES }, () => ({
    x: R() * W, z: R() * H, y0: R() * 680, s: 2.2 + R() * 2.6, ph: R() * 6.28, sp: 14 + R() * 26, sw: 14 + R() * 26,
  }));
}

// ---------- the three.js scene ----------
let three = null, dyn = null;
let kidGroup = null, kidBody = null, reachRing = null;
let snowGroup = null, snowSig = null, snowTiers = [], snowPos = [];
const ballMeshes = new Map();   // ball id -> { mesh, shadow, ringLo, ringHi, px, pz }
const itemMeshes = new Map();   // item id -> { group }

function initThree() {
  if (!window.THREE) {
    const note = document.createElement('div');
    note.className = 'three-fallback';
    note.textContent = 'The 3D view could not load — check your connection and refresh.';
    document.querySelector('.stage').appendChild(note);
    return;
  }
  const T = window.THREE;
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(DPR_CAP, devicePixelRatio || 1));

  const scene = new T.Scene();
  scene.background = new T.Color('#22304e');
  scene.add(new T.HemisphereLight(0xffffff, 0x9fb4d8, 0.6));
  const sun = new T.DirectionalLight(0xffffff, 1.15);   // strong enough to round the balls
  sun.position.set(-700, 1500, 1100);   // from the south-west: camera-facing sides are lit
  scene.add(sun);

  // the snowfield: a huge plane that follows the view's centre, so the snow runs out
  // past the fog in every direction — the world never shows an edge
  const snowfield = new T.Mesh(
    new T.PlaneGeometry(24000, 24000),
    new T.MeshLambertMaterial({ color: '#d5e1f3' }));
  snowfield.rotation.x = -Math.PI / 2;
  snowfield.position.set(W / 2, 0.4, H / 2);
  scene.add(snowfield);

  // white haze over the far snow: the fog ramps up past mid-yard and is solid well
  // before the snowfield can end; the fit keeps it scaled to the camera's distance
  const fog = new T.Fog(0xdde6f4, 2600, 4500);
  scene.fog = fog;

  // the yard: the painted base as the texture on the ground plane
  const groundTex = new T.CanvasTexture(groundCanvas);
  groundTex.colorSpace = T.SRGBColorSpace;
  groundTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const ground = new T.Mesh(new T.PlaneGeometry(W, H), new T.MeshLambertMaterial({ map: groundTex }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(W / 2, 0.5, H / 2);
  scene.add(ground);

  // snowfall
  const flakeGeo = new T.BufferGeometry();
  flakeGeo.setAttribute('position', new T.BufferAttribute(new Float32Array(FLAKES * 3), 3));
  // screen-space dots: a fixed pixel size, whatever the camera distance (world-scaled
  // points ballooned when one drifted close to the lens)
  const flakePts = new T.Points(flakeGeo, new T.PointsMaterial({
    color: '#c3d2e4', size: 2.6 * Math.min(DPR_CAP, devicePixelRatio || 1), sizeAttenuation: false,
    transparent: true, opacity: 0.9, depthWrite: false,
  }));
  scene.add(flakePts);
  // the camera: parked south of the yard, pulled back until the whole yard fits. Middle
  // mouse pans it round the yard (the fit pulls back just enough to keep the yard in view)
  const camera = new T.PerspectiveCamera(40, 1, 20, 30000);
  const target = new T.Vector3(W / 2, 0, H / 2 - 40);
  const tgt = new T.Vector3();     // where the view is centred right now (target + pan)
  const elev = 0.62, az = 0.06;
  const dir = new T.Vector3(Math.sin(az) * Math.cos(elev), Math.sin(elev), Math.cos(az) * Math.cos(elev));
  const pan = new T.Vector2(0, 0);   // world offset of the view's centre, from middle-drag
  function fitCamera() {
    camera.aspect = vw / vh;
    tgt.set(target.x + pan.x, 0, target.z + pan.y);
    const odir = new T.Vector3(
      Math.sin(az + three.orbit) * Math.cos(elev),
      Math.sin(elev),
      Math.cos(az + three.orbit) * Math.cos(elev));
    let fitDist = 2400;
    const v = new T.Vector3();
    for (let i = 0; i < 30; i++) {
      camera.position.copy(tgt).addScaledVector(odir, fitDist);
      camera.lookAt(tgt);
      camera.updateProjectionMatrix();
      let worst = 0;
      for (const [cx, cz] of [[0, 0], [W, 0], [0, H], [W, H]]) {
        v.set(cx, 0, cz).project(camera);
        worst = Math.max(worst, Math.abs(v.x), Math.abs(v.y));
      }
      if (Math.abs(worst - 0.9) < 0.01) break;
      fitDist = Math.max(500, Math.min(15000, fitDist * (worst / 0.9)));
    }
    // the scroll wheel's zoom rides on top of the whole-yard fit
    const dist = clamp(fitDist * three.zoom, 400, 18000);
    camera.position.copy(tgt).addScaledVector(odir, dist);
    camera.lookAt(tgt);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    // the haze lives at the yard's far edge wherever the zoom has put the camera: it
    // starts a little past the yard's centre and goes solid just past the far corner
    fog.near = dist + 300;
    fog.far = dist + 1500;
    snowfield.position.set(tgt.x, 0.4, tgt.z);
    return dist;
  }

  // shared geometries and materials for everything the yard is made of
  const geos = {
    ball: new T.SphereGeometry(1, 36, 24),
    disc: new T.CircleGeometry(1, 24).rotateX(-Math.PI / 2),
    ring: new T.RingGeometry(0.96, 1, 64).rotateX(-Math.PI / 2),
    coal: new T.IcosahedronGeometry(1, 0),
    cone: new T.ConeGeometry(1, 1, 12).rotateZ(-Math.PI / 2),   // apex points +x
    cyl: new T.CylinderGeometry(1, 1, 1, 24),
    twigCyl: new T.CylinderGeometry(0.7, 1, 1, 6).rotateZ(Math.PI / 2),  // lies along +x
    torus: new T.TorusGeometry(1, 0.16, 10, 32).rotateX(Math.PI / 2),    // collar round Y
    box: new T.BoxGeometry(1, 1, 1),
    glint: new T.OctahedronGeometry(1, 0),
  };
  const lam = (color) => new T.MeshLambertMaterial({ color });
  // the snow look: a baked top-lit gradient, so balls read against the snow whatever the
  // lights do — the 3D take on the 2D radial gradient
  const ballC = document.createElement('canvas');
  ballC.width = 4; ballC.height = 64;
  const bx = ballC.getContext('2d');
  const bg = bx.createLinearGradient(0, 0, 0, 64);
  bg.addColorStop(0, '#ffffff');
  bg.addColorStop(0.55, '#eef3f9');
  bg.addColorStop(1, '#bccbdd');
  bx.fillStyle = bg; bx.fillRect(0, 0, 4, 64);
  const ballTex = new T.CanvasTexture(ballC);
  ballTex.colorSpace = T.SRGBColorSpace;
  const mats = {
    snow: new T.MeshBasicMaterial({ map: ballTex }),
    suit: lam('#d96a4b'),
    mitten: lam('#8f5a3c'),
    skin: lam('#f3ddc0'),
    hatKid: lam('#4f74b8'),
    bobble: lam('#ffffff'),
    coal: lam('#2c2c34'),
    carrot: lam('#e08a3c'),
    scarf: lam('#c94f4f'),
    twig: lam('#7b6146'),
    stem: lam('#4f8f5c'),
    shadow: new T.MeshBasicMaterial({ color: '#324564', transparent: true, opacity: 0.34, depthWrite: false }),
    ringStrong: new T.MeshBasicMaterial({ color: '#5070a0', transparent: true, opacity: 0.45, depthWrite: false, side: T.DoubleSide }),
    ringSoft: new T.MeshBasicMaterial({ color: '#5070a0', transparent: true, opacity: 0.22, depthWrite: false, side: T.DoubleSide }),
    glint: new T.MeshBasicMaterial({ color: '#f0b429', transparent: true, opacity: 0.5, depthWrite: false }),
  };

  dyn = new T.Group();
  scene.add(dyn);

  three = {
    T, renderer, scene, camera, fitCamera, groundTex,
    geos, mats,
    raycaster: new T.Raycaster(),
    ndc: new T.Vector2(),
    groundPlane: new T.Plane(new T.Vector3(0, 1, 0), 0),
    hit: new T.Vector3(),
    tmp: new T.Vector3(),
    flakeGeo,
    flakePts,
    pan,
    tgt,
    sinElev: Math.sin(elev),
    dist: 2400,
    zoom: 1,           // scroll wheel: 1 fits the whole yard, smaller is zoomed in
    orbit: 0,          // right-drag: azimuth round the yard, radians
    spin: 0,           // right-drag spin speed, for inertia after release
  };

  buildKid();
}

// the little one: snowsuit, mittens, head, bobble hat; faces where she walks
function buildKid() {
  const T = three.T, t = three;
  kidGroup = new T.Group();
  kidGroup.scale.setScalar(1.3);   // she reads a touch larger against the big yard
  const shadow = new T.Mesh(t.geos.disc, t.mats.shadow);
  shadow.scale.set(13, 1, 6);
  shadow.position.set(0, 0.8, 1);
  kidGroup.add(shadow);
  kidBody = new T.Group();
  const suit = new T.Mesh(t.geos.ball, t.mats.suit);
  suit.scale.set(9.5, 11.5, 8.5); suit.position.y = 12;
  kidBody.add(suit);
  for (const side of [-1, 1]) {
    const mit = new T.Mesh(t.geos.ball, t.mats.mitten);
    mit.scale.setScalar(3.2); mit.position.set(side * 8.5, 10, 2);
    kidBody.add(mit);
  }
  const head = new T.Mesh(t.geos.ball, t.mats.skin);
  head.scale.setScalar(7.4); head.position.y = 27;
  kidBody.add(head);
  const hat = new T.Mesh(t.geos.ball, t.mats.hatKid);
  hat.scale.set(7.6, 4.7, 7.6); hat.position.y = 30;
  kidBody.add(hat);
  const bobble = new T.Mesh(t.geos.ball, t.mats.bobble);
  bobble.scale.setScalar(3); bobble.position.y = 37;
  kidBody.add(bobble);
  for (const side of [-1, 1]) {
    const eye = new T.Mesh(t.geos.coal, t.mats.coal);
    eye.scale.setScalar(1.3); eye.position.set(side * 2.6, 27, 6.4);
    kidBody.add(eye);
  }
  kidGroup.add(kidBody);
  dyn.add(kidGroup);

  // her lifting reach, lit when a ball big enough to lift is standing by
  const pts = [];
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    pts.push(new T.Vector3(Math.cos(a) * LIFT_REACH, 0, Math.sin(a) * LIFT_REACH));
  }
  reachRing = new T.Line(
    new T.BufferGeometry().setFromPoints(pts),
    new T.LineDashedMaterial({ color: '#d96a4b', dashSize: 6, gapSize: 9, transparent: true, opacity: 0.65 }));
  reachRing.computeLineDistances();
  reachRing.visible = false;
  dyn.add(reachRing);
}

function syncKid() {
  const k = S.kid;
  kidGroup.position.set(k.x, 0, k.y);
  const moving = Math.hypot(k.tx - k.x, k.ty - k.y) > 6;
  const t = performance.now() / 1000;
  kidBody.position.y = moving && !reduce.matches ? Math.abs(Math.sin(t * 9)) * 2.6 : 0;
  if (moving && Math.abs(k.fdx) + Math.abs(k.fdy) > 0.01) {
    kidGroup.rotation.y = Math.atan2(k.fdx, k.fdy);
  }
  const near = S.balls.some((b) => b.stacked == null && b.r >= MIN_STACK
    && Math.hypot(b.x - k.x, b.y - k.y) <= LIFT_REACH);
  reachRing.visible = near && S.slots.some((s) => s == null);
  if (reachRing.visible) reachRing.position.set(k.x, 1.4, k.y);
}

function syncBalls() {
  const T = three.T, t = three;
  const seen = new Set();
  const nextSlot = S.slots.indexOf(null);
  const touch = S.balls.find((b) => b.stacked == null
    && Math.hypot(b.x - S.kid.x, b.y - S.kid.y) < b.r + KID_R + 10);
  for (const b of S.balls) {
    seen.add(b.id);
    let m = ballMeshes.get(b.id);
    if (!m) {
      const mesh = new T.Mesh(t.geos.ball, t.mats.snow);
      const shadow = new T.Mesh(t.geos.disc, t.mats.shadow);
      const ringLo = new T.Mesh(t.geos.ring, t.mats.ringStrong);
      const ringHi = new T.Mesh(t.geos.ring, t.mats.ringSoft);
      dyn.add(mesh, shadow, ringLo, ringHi);
      m = { mesh, shadow, ringLo, ringHi, px: b.x, pz: b.y };
      ballMeshes.set(b.id, m);
    }
    if (b.stacked != null) {   // she has lifted it: the snowman shows it now
      m.mesh.visible = m.shadow.visible = m.ringLo.visible = m.ringHi.visible = false;
      continue;
    }
    m.mesh.visible = m.shadow.visible = true;
    // rolling: turn about the axis across the motion, by the distance travelled
    const dx = b.x - m.px, dz = b.y - m.pz;
    const d = Math.hypot(dx, dz);
    if (d > b.r * 8) { m.px = b.x; m.pz = b.y; }   // teleported (take-back): don't spin
    else if (d > 0.05) {
      const q = new T.Quaternion().setFromAxisAngle(three.tmp.set(dz / d, 0, -dx / d), d / b.r);
      m.mesh.quaternion.premultiply(q);
      m.px = b.x; m.pz = b.y;
    }
    m.mesh.position.set(b.x, b.r, b.y);
    m.mesh.scale.setScalar(b.r);
    // the shadow sits centred under the ball: the sphere hides its middle, so its rim
    // shows round the base and the ball reads against the snow, like the 2D stroke did
    m.shadow.position.set(b.x, 0.8, b.y);
    m.shadow.scale.set(b.r * 1.16, 1, b.r * 0.78);
    // the ball she is pushing shows the band the postcard wants next
    const show = touch === b && nextSlot >= 0;
    const [lo, hi] = show ? BANDS[TIERS[nextSlot]] : [0, 0];
    m.ringLo.visible = m.ringHi.visible = show;
    if (show) {
      m.ringLo.position.set(b.x, 1.2, b.y); m.ringLo.scale.setScalar(lo);
      m.ringHi.position.set(b.x, 1.2, b.y); m.ringHi.scale.setScalar(hi);
    }
  }
  for (const [id, m] of ballMeshes) {
    if (seen.has(id)) continue;
    dyn.remove(m.mesh, m.shadow, m.ringLo, m.ringHi);
    ballMeshes.delete(id);
  }
}

// how high each item's glint hovers (the hat is the tallest thing out there)
const GLINT_Y = { hat: 28, scarf: 15, carrot: 13, twig: 13, coal: 14 };

function buildItem(it) {
  const T = three.T, t = three;
  const g = new T.Group();
  const sh = new T.Mesh(t.geos.disc, t.mats.shadow);
  sh.scale.set(16, 1, 8); sh.position.y = 0.7;
  g.add(sh);
  // a twinkling glint so the dressing is findable in all that white
  const glint = new T.Mesh(t.geos.glint, t.mats.glint.clone());
  glint.position.y = GLINT_Y[it.kind] || 16;
  g.add(glint);
  if (it.kind === 'hat') {
    // a proper bobble hat lying in the snow: brim, dome and bobble — built at about
    // twice the old size, since the 3D fit shows the yard at half the 2D scale
    const brim = new T.Mesh(t.geos.cyl, t.mats.hatKid);
    brim.scale.set(18, 3.5, 18); brim.position.y = 1.7;
    g.add(brim);
    const dome = new T.Mesh(t.geos.ball, t.mats.hatKid);
    dome.scale.set(12, 10, 12); dome.position.y = 9;
    g.add(dome);
    const b = new T.Mesh(t.geos.ball, t.mats.bobble);
    b.scale.setScalar(5); b.position.y = 19;
    g.add(b);
  } else if (it.kind === 'scarf') {
    const s = new T.Mesh(t.geos.torus, t.mats.scarf);
    s.scale.set(14, 4.5, 14); s.rotation.y = 0.5; s.position.y = 3.5;
    g.add(s);
    const tail = new T.Mesh(t.geos.box, t.mats.scarf);
    tail.scale.set(4.5, 3, 10); tail.position.set(9, 2.5, 7); tail.rotation.y = 0.4;
    g.add(tail);
  } else if (it.kind === 'carrot') {
    const c = new T.Mesh(t.geos.cone, t.mats.carrot);
    c.scale.set(22, 4.6, 4.6); c.position.y = 3.5;
    g.add(c);
    for (const side of [-1, 1]) {
      const stem = new T.Mesh(t.geos.twigCyl, t.mats.stem);
      stem.scale.set(7, 1, 1);
      stem.position.set(-15, 7, side * 2.5);
      stem.rotation.z = Math.PI / 2 + side * 0.4;
      g.add(stem);
    }
  } else if (it.kind === 'twig') {
    const w = new T.Mesh(t.geos.twigCyl, t.mats.twig);
    w.scale.set(26, 1, 1); w.rotation.y = 0.35; w.position.y = 2.2;
    g.add(w);
    const b = new T.Mesh(t.geos.twigCyl, t.mats.twig);
    b.scale.set(9, 1, 1); b.position.set(3, 6, 0); b.rotation.set(0, 0.35, 0.8);
    g.add(b);
  } else if (it.kind === 'coal') {
    const c = new T.Mesh(t.geos.coal, t.mats.coal);
    c.scale.set(6.5, 5, 6.5); c.position.y = 4.5; c.rotation.y = 0.7;
    g.add(c);
  }
  return { group: g, glint };
}

function syncItems() {
  const now = performance.now() / 1000;
  for (const it of S.items) {
    let m = itemMeshes.get(it.id);
    if (!m) { m = buildItem(it); itemMeshes.set(it.id, m); dyn.add(m.group); }
    m.group.visible = !it.taken;
    if (!it.taken) {
      m.group.position.set(it.x, 0, it.y);
      // the glint twinkles on its own rhythm, spinning slowly
      const ph = it.id * 1.7;
      m.glint.rotation.y = now * 1.6 + ph;
      const pulse = 0.5 + 0.5 * Math.sin(now * 2.4 + ph);
      m.glint.scale.set(2.2 + pulse * 1.3, 3.4 + pulse * 2.0, 2.2 + pulse * 1.3);
      m.glint.material.opacity = reduce.matches ? 0.45 : 0.25 + 0.55 * pulse;
    }
  }
}

// the snowman: rebuilt whenever the pile or the dressing changes; tiers keep their
// resting spots so the just-lifted ball can arc up to them
function buildSnowman(sig) {
  const T = three.T, t = three;
  if (snowGroup) dyn.remove(snowGroup);
  snowGroup = null; snowTiers = []; snowPos = [];
  snowSig = sig;
  const base = S.slots[0];
  if (!base) return;
  const r = [0, 1, 2].map((k) => (S.slots[k] ? S.slots[k].r : 0));
  const h = [r[0], r[0] + (r[0] + r[1]) * 0.78, r[0] + (r[0] + r[1]) * 0.78 + (r[1] + r[2]) * 0.78];
  const bx = base.x, bz = base.y;
  snowGroup = new T.Group();
  const sh = new T.Mesh(t.geos.disc, t.mats.shadow);
  sh.scale.set(r[0] * 1.1, 1, r[0] * 0.75);
  sh.position.set(bx + r[0] * 0.1, 0.9, bz + r[0] * 0.4);
  snowGroup.add(sh);
  for (let k = 0; k < 3; k++) {
    if (!r[k]) continue;
    const m = new T.Mesh(t.geos.ball, t.mats.snow);
    m.position.set(bx, h[k], bz);
    m.scale.setScalar(r[k]);
    snowGroup.add(m);
    snowTiers[k] = m;
    snowPos[k] = [bx, h[k], bz];
  }
  if (S.dress.arms && r[1]) {
    // a proper twig arm each side, thick enough to read as wood, sweeping up and out,
    // with a small fork near the tip — not four thin spider legs
    const tk = Math.max(1.8, r[1] * 0.1);
    for (const side of [-1, 1]) {
      const arm = new T.Mesh(t.geos.twigCyl, t.mats.twig);
      arm.scale.set(r[1] * 1.35, tk, tk);
      arm.position.set(bx + side * r[1] * 1.0, h[1] + r[1] * 0.3, bz);
      arm.rotation.z = side * 0.5;
      snowGroup.add(arm);
      const fork = new T.Mesh(t.geos.twigCyl, t.mats.twig);
      fork.scale.set(r[1] * 0.55, tk * 0.8, tk * 0.8);
      fork.position.set(bx + side * r[1] * 1.5, h[1] + r[1] * 0.78, bz);
      fork.rotation.z = side * 1.0;
      snowGroup.add(fork);
    }
  }
  if (r[2]) {
    if (S.dress.eyes) {   // the eyes are dressed on with a lump of coal, never automatic
      for (const side of [-1, 1]) {
        const eye = new T.Mesh(t.geos.coal, t.mats.coal);
        eye.scale.setScalar(Math.max(2.4, r[2] * 0.11));
        eye.position.set(bx + side * r[2] * 0.32, h[2] + r[2] * 0.18, bz + r[2] * 0.88);
        snowGroup.add(eye);
      }
    }
    if (S.dress.carrot) {
      const nose = new T.Mesh(t.geos.cone, t.mats.carrot);
      nose.scale.set(r[2] * 0.95, r[2] * 0.26, r[2] * 0.26);
      nose.position.set(bx + r[2] * 0.35, h[2] - r[2] * 0.1, bz + r[2] * 0.78);
      snowGroup.add(nose);
    }
  }
  if (S.dress.buttons && r[1]) {
    for (let k = 0; k < S.dress.buttons; k++) {
      const t0 = S.dress.buttons === 1 ? 0.5 : k / (S.dress.buttons - 1);
      const b = new T.Mesh(t.geos.coal, t.mats.coal);
      b.scale.setScalar(Math.max(2.6, r[1] * 0.12));
      b.position.set(bx, h[1] - r[1] * 0.45 + t0 * r[1] * 0.9, bz + r[1] * 0.94);
      snowGroup.add(b);
    }
  }
  if (S.dress.scarf && r[1]) {
    const ny = h[1] + r[1] * (S.slots[2] ? 0.92 : 0.78);
    const band = new T.Mesh(t.geos.torus, t.mats.scarf);
    band.scale.set(r[1] * 0.92, r[1] * 0.35, r[1] * 0.92);
    band.position.set(bx, ny, bz);
    snowGroup.add(band);
    const tail = new T.Mesh(t.geos.box, t.mats.scarf);
    tail.scale.set(r[1] * 0.3, r[1] * 0.8, r[1] * 0.18);
    tail.position.set(bx + r[1] * 0.5, ny - r[1] * 0.45, bz + r[1] * 0.8);
    snowGroup.add(tail);
  }
  if (S.dress.hat && r[2]) {
    const top = h[2] + r[2];
    const brim = new T.Mesh(t.geos.cyl, t.mats.hatKid);
    brim.scale.set(r[2] * 0.8, 3, r[2] * 0.8);
    brim.position.set(bx, top + 1.5, bz);
    const crown = new T.Mesh(t.geos.cyl, t.mats.hatKid);
    crown.scale.set(r[2] * 0.55, r[2] * 0.55, r[2] * 0.55);
    crown.position.set(bx, top + 3 + r[2] * 0.27, bz);
    const bob = new T.Mesh(t.geos.coal, t.mats.bobble);
    bob.scale.setScalar(Math.max(2.6, r[2] * 0.16));
    bob.position.set(bx, top + 3 + r[2] * 0.62, bz);
    snowGroup.add(brim, crown, bob);
  }
  dyn.add(snowGroup);
}

function syncSnowman() {
  const sig = JSON.stringify([
    S.slots.map((s) => (s ? [s.id, Math.round(s.r * 10)] : null)),
    S.dress.buttons, S.dress.hat, S.dress.scarf, S.dress.carrot, S.dress.arms,
  ]);
  if (sig !== snowSig) buildSnowman(sig);
  // the ball just lifted arcs up from where it lay
  const anim = liftAnim && performance.now() - liftAnim.t0 < 420 ? liftAnim : null;
  if (anim) {
    const k = S.slots.findIndex((s) => s && s.id === anim.id);
    if (k >= 0 && snowTiers[k]) {
      const p = Math.min(1, (performance.now() - anim.t0) / 420);
      const e = 1 - Math.pow(1 - p, 3);
      const [tx, ty, tz] = snowPos[k];
      snowTiers[k].position.set(
        anim.x0 + (tx - anim.x0) * e,
        anim.r + (ty - anim.r) * e + Math.sin(p * Math.PI) * 60,
        anim.y0 + (tz - anim.y0) * e);
      snowTiers[k].scale.setScalar(S.slots[k].r * (1 - 0.14 * Math.sin(p * Math.PI)));
    }
  }
}

function updateFlakes() {
  if (!flakes.length) return;
  const t = performance.now() / 1000;
  const show = !reduce.matches;
  three.flakePts.visible = show;
  if (!show) return;
  const pos = three.flakeGeo.attributes.position;
  for (let i = 0; i < flakes.length; i++) {
    const f = flakes[i];
    const y = 660 - ((((f.y0 + f.sp * t) % 680) + 680) % 680);
    const x = f.x + Math.sin(t * 0.7 + f.ph) * f.sw;
    pos.setXYZ(i, x, Math.max(2, y), f.z);
  }
  pos.needsUpdate = true;
}

function rebuildWorld() {
  for (const [, m] of ballMeshes) dyn.remove(m.mesh, m.shadow, m.ringLo, m.ringHi);
  ballMeshes.clear();
  for (const [, m] of itemMeshes) dyn.remove(m.group);
  itemMeshes.clear();
  if (snowGroup) { dyn.remove(snowGroup); snowGroup = null; }
  snowSig = null;
  mowCount = -1;
  liftAnim = null;
  syncItems();
}

// ---------- sizing ----------
let fittedW = 0, fittedH = 0;
function fit() {
  const r = canvas.getBoundingClientRect();
  vw = Math.max(1, r.width); vh = Math.max(1, r.height);
  dpr = Math.min(DPR_CAP, devicePixelRatio || 1);
  if (vw !== fittedW || vh !== fittedH) {
    fittedW = vw; fittedH = vh;
    const w = Math.round(vw * dpr), h = Math.round(vh * dpr);
    if (hud.width !== w || hud.height !== h) { hud.width = w; hud.height = h; }
    if (three) { three.renderer.setSize(vw, vh, false); three.dist = three.fitCamera(); }
  }
}
new ResizeObserver(fit).observe(canvas);

// ---------- drawing a frame ----------
function draw() {
  fit();
  if (three) {
    updateTracks();
    syncBalls();
    syncKid();
    syncSnowman();
    syncItems();
    updateFlakes();
    updatePrompt();
    three.renderer.render(three.scene, three.camera);
  }
  drawHUD();
  if (performance.now() > toastAt && !toastEl.hidden) toastEl.hidden = true;
}

// ---------- the canvas HUD ----------
// The actions (top right), the dressing tray and the score all live on a 2D canvas laid
// over the 3D view: drawn each frame, with their tap rectangles kept for the pointer.
let hudButtons = [];      // the screen-space tappables drawn this frame
const HUD_FONT = '16px "Patrick Hand", "Segoe Print", cursive';

// one pill button on the HUD; keeps its rectangle for the pointer
function hudButton(label, x, y, w, h, disabled, action, active = false) {
  hctx.fillStyle = disabled ? 'rgba(255, 248, 236, 0.55)' : active ? '#dbe6f6' : PAPER;
  hctx.strokeStyle = disabled ? 'rgba(51, 65, 94, 0.22)' : active ? INK : 'rgba(51, 65, 94, 0.45)';
  hctx.lineWidth = active ? 2.5 : 1.5;
  hctx.beginPath(); hctx.roundRect(x, y, w, h, h / 2); hctx.fill(); hctx.stroke();
  hctx.fillStyle = disabled ? 'rgba(51, 65, 94, 0.45)' : INK;
  hctx.font = HUD_FONT;
  hctx.textAlign = 'center';
  hctx.textBaseline = 'middle';
  hctx.fillText(label, x + w / 2, y + h / 2 + 1);
  hctx.textAlign = 'left';
  hctx.textBaseline = 'alphabetic';
  hudButtons.push({ x, y, w, h, disabled, action });
}

function drawHUD() {
  hudButtons = [];
  hctx.setTransform(dpr, 0, 0, dpr, 0, 0);   // screen space
  hctx.clearRect(0, 0, vw, vh);
  hctx.textAlign = 'left';
  hctx.textBaseline = 'alphabetic';

  // the actions, top right
  const bw = 158, bh = 36, bx = vw - bw - 14;
  const py0 = 14;
  const built = S.slots.every((s) => s != null);
  hudButton('Judge the snowman', bx, py0, bw, bh, !built, () => yard.judge());
  hudButton('New yard', bx, py0 + 44, bw, bh, false, () => yard.newYard(newSeed()));
  hudButton('Take a ball back', bx, py0 + 88, bw, bh, !built, () => yard.takeBack());
  hctx.fillStyle = INK;
  hctx.font = '15px "Patrick Hand", "Segoe Print", cursive';
  hctx.fillText(S.judged
    ? `${S.judged.points} of ${S.judged.max} — ${S.judged.stars} star${S.judged.stars === 1 ? '' : 's'}`
    : `Best: ${S.best.stars} star${S.best.stars === 1 ? '' : 's'} over ${S.best.rounds}`, bx + 4, py0 + 142);

  // the dressing tray, along the foot: the basket's counts ride on the labels
  const tray = [
    [`Growing: ${S.growing ? 'on' : 'off'}`, () => yard.toggleGrow()],
    [`Hat ×${S.basket.hat}${S.dress.hat ? ' ✓' : ''}`, () => yard.dress('hat')],
    [`Scarf ×${S.basket.scarf}${S.dress.scarf ? ' ✓' : ''}`, () => yard.dress('scarf')],
    [`Coal ×${S.basket.coal}${S.dress.buttons ? ' ✓' : ''}`, () => yard.dress('buttons')],
    [`Eyes ×${S.basket.coal}${S.dress.eyes ? ' ✓' : ''}`, () => yard.dress('eyes')],
    [`Carrot ×${S.basket.carrot}${S.dress.carrot ? ' ✓' : ''}`, () => yard.dress('carrot')],
    [`Twigs ×${S.basket.twig}${S.dress.arms ? ' ✓' : ''}`, () => yard.dress('arms')],
  ];
  const tw = 132, th = 36, gap = 10;
  const perRow = Math.max(1, Math.floor((vw - 28 + gap) / (tw + gap)));
  tray.forEach(([label, action, active], i) => {
    const row = Math.floor(i / perRow), col = i % perRow;
    const rowN = Math.min(perRow, tray.length - row * perRow);
    const x = (vw - (rowN * tw + (rowN - 1) * gap)) / 2 + col * (tw + gap);
    hudButton(label, x, vh - 14 - th - row * (th + 10), tw, th, false, action, active);
  });
}

// the hint over a pair of balls the little one could stack: an HTML pill, projected
function updatePrompt() {
  const pill = $('#stackPrompt');
  const s = yard.stackable();
  if (!s || !three) { pill.hidden = true; return; }
  const v = new three.T.Vector3(s.x, 16, s.y).project(three.camera);
  pill.hidden = false;
  pill.style.left = `${(v.x * 0.5 + 0.5) * vw}px`;
  pill.style.top = `${(-v.y * 0.5 + 0.5) * vh - 30}px`;
}

// ---------- input ----------
// a tap on the yard: ray onto the ground plane gives the spot in yard coordinates
function toYard(e) {
  if (!three) return { x: S.kid.x, y: S.kid.y };
  const r = canvas.getBoundingClientRect();
  three.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1));
  three.raycaster.setFromCamera(three.ndc, three.camera);
  if (!three.raycaster.ray.intersectPlane(three.groundPlane, three.hit)) {
    return { x: S.kid.x, y: S.kid.y };
  }
  return { x: clamp(three.hit.x, 24, W - 24), y: clamp(three.hit.z, 24, H - 24) };
}
// middle mouse pans the camera; right mouse swings it round the yard (with a little
// spin when let go). Both keep the whole yard fitted — the camera pulls back as needed.
let panning = false, orbiting = false, camFrom = { x: 0, y: 0 };
function camDrag(e) {
  const dx = e.clientX - camFrom.x, dy = e.clientY - camFrom.y;
  camFrom = { x: e.clientX, y: e.clientY };
  if (panning) {
    const worldPerPx = (2 * three.dist * Math.tan(three.camera.fov * Math.PI / 360)) / vh;
    three.pan.x = clamp(three.pan.x - dx * worldPerPx, -W * 0.35, W * 0.35);
    three.pan.y = clamp(three.pan.y - (dy * worldPerPx) / three.sinElev, -H * 0.35, H * 0.35);
  } else if (orbiting) {
    three.orbit += dx * 0.006;
    three.spin = dx * 0.006 * 60;
  }
  three.dist = three.fitCamera();
}
canvas.addEventListener('mousedown', (e) => { if (e.button === 1 || e.button === 2) e.preventDefault(); });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  if (e.button === 1 || e.button === 2) {
    e.preventDefault();
    panning = e.button === 1; orbiting = e.button === 2;
    camFrom = { x: e.clientX, y: e.clientY };
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* nothing to keep */ }
    return;
  }
  const r = canvas.getBoundingClientRect();
  const cx = e.clientX - r.left, cy = e.clientY - r.top;
  // the HUD's own buttons first
  for (const b of hudButtons) {
    if (cx >= b.x && cx <= b.x + b.w && cy >= b.y && cy <= b.y + b.h) {
      if (!b.disabled) b.action();
      return;
    }
  }
  const p = toYard(e);
  // a drag that starts near a loose ball pushes that ball (she walks up to it, then
  // shoves from touching distance — never from far off, or it rolls away from her). A
  // drag on the snow walks her there, stepping round the balls.
  const pick = S.balls.find((b) => b.stacked == null && Math.hypot(b.x - p.x, b.y - p.y) < b.r + 40);
  heldPush = !!pick; heldBallId = pick ? pick.id : null;
  if (pick) pushBallToward(pick, p.x, p.y);
  else yard.kidWalk(p.x, p.y);
  held = true;
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* nothing to keep */ }
  e.preventDefault();
});
canvas.addEventListener('pointermove', (e) => {
  if (panning || orbiting) { camDrag(e); return; }
  if (!held) return;
  const p = toYard(e);
  if (heldPush) {
    const b = S.balls.find((x) => x.id === heldBallId && x.stacked == null);
    if (b) pushBallToward(b, p.x, p.y);
  } else yard.kidWalk(p.x, p.y);
});
const stopPointer = () => { panning = false; orbiting = false; held = false; heldBallId = null; yard.kidWalk(S.kid.x, S.kid.y); };
canvas.addEventListener('pointerup', stopPointer);
canvas.addEventListener('pointercancel', stopPointer);
// the scroll wheel zooms: scroll up comes in close, scroll down pulls back out. Trackpad
// pinch arrives here too (a wheel with ctrlKey) and is zoom as well, never page zoom.
canvas.addEventListener('wheel', (e) => {
  if (!three) return;
  e.preventDefault();
  three.zoom = clamp(three.zoom * Math.exp(e.deltaY * 0.0012), 0.22, 2.5);
  three.dist = three.fitCamera();
}, { passive: false });

// ---------- keys ----------
$('#btn-sound').addEventListener('click', (e) => {
  const on = audio.toggle();
  e.currentTarget.textContent = `Sound: ${on ? 'on' : 'off'}`;
  e.currentTarget.setAttribute('aria-pressed', String(on));
});
$('#btn-sound').textContent = `Sound: ${audio.on ? 'on' : 'off'}`;
$('#btn-sound').setAttribute('aria-pressed', String(audio.on));
const help = $('#help');
$('#btn-help').addEventListener('click', () => { help.hidden = false; });
$('#btn-help-close').addEventListener('click', () => { help.hidden = true; });
help.addEventListener('click', (e) => { if (e.target === help) help.hidden = true; });
$('#stackPrompt').addEventListener('click', () => yard.lift());
// a button keeps the focus after a click, and Space and Enter would then press the
// button again instead of packing and lifting — every button gives the focus back
for (const b of document.querySelectorAll('button')) {
  b.addEventListener('click', () => b.blur());
}
// Space switches snowball growing when there is a ball at her feet; with none there,
// it packs one — and she stays put either way
function spaceAction() {
  if (yard.ballAtFeet()) yard.toggleGrow();
  else yard.make();
}

addEventListener('keydown', (e) => {
  if (e.repeat || e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  if (e.key === 'Escape') help.hidden = true;
  else if (e.key === 'Enter') { e.preventDefault(); yard.lift(); }
  else if (e.code === 'Space') { e.preventDefault(); spaceAction(); }
  else if (e.key === 'j' || e.key === 'J') yard.judge();
  else if (e.key === 'l' || e.key === 'L') yard.lift();
  else if (e.key === 'n' || e.key === 'N') yard.newYard(newSeed());
  else if (e.key === 't' || e.key === 'T') yard.takeBack();
  else if (e.code.startsWith('Arrow') || ['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) {
    steer.add(e.code);
    e.preventDefault();
  }
});
addEventListener('keyup', (e) => {
  steer.delete(e.code);
  if (!steer.size) yard.kidWalk(S.kid.x, S.kid.y);   // the moment the keys stop, she stops
});

// ---------- keeping the game ----------
setInterval(() => {
  if (!dirty) return;
  dirty = false;
  save.save({ v: 1, sim: yard.buildSave() });
}, 1500);
addEventListener('beforeunload', () => { if (dirty) save.save({ v: 1, sim: yard.buildSave() }); });

// drag-push: keep her behind the ball on the side away from the pointer, so she
// actually stands at the ball and shoves it rather than aiming at it from across it
function pushBallToward(ball, tx, ty) {
  const dx = tx - ball.x, dy = ty - ball.y, d = Math.hypot(dx, dy) || 1;
  const ux = dx / d, uy = dy / d;
  const closeEnough = Math.hypot(ball.x - S.kid.x, ball.y - S.kid.y) <= ball.r + KID_R + 14;
  if (closeEnough) {
    yard.kidPush(
      clamp(ball.x + ux * (ball.r + KID_R + 30), 24, W - 24),
      clamp(ball.y + uy * (ball.r + KID_R + 30), 24, H - 24));
  } else {
    const stand = ball.r + KID_R + 2;
    const gx = ball.x - ux * stand, gy = ball.y - uy * stand;
    const sx = gx - S.kid.x, sy = gy - S.kid.y, sd = Math.hypot(sx, sy) || 1;
    yard.kidWalk(clamp(S.kid.x + (sx / sd) * 34, 24, W - 24), clamp(S.kid.y + (sy / sd) * 34, 24, H - 24));
  }
}

// ---------- the loop and the handle ----------
// The keyboard is her legs: WASD or the arrows walk her a short stride while held (she
// stops the moment they stop), and when a ball stands dead ahead of the stride the walk
// becomes a push, so the keys roll a ball along. The pointer outranks them while a drag
// is down, and nothing here ever sends her off on her own.
function steerKid() {
  if (held) return;
  let dx = 0, dy = 0;
  if (steer.has('ArrowLeft') || steer.has('KeyA')) dx -= 1;
  if (steer.has('ArrowRight') || steer.has('KeyD')) dx += 1;
  if (steer.has('ArrowUp') || steer.has('KeyW')) dy -= 1;
  if (steer.has('ArrowDown') || steer.has('KeyS')) dy += 1;
  if (!(dx || dy)) return;
  const n = Math.hypot(dx, dy);
  const ux = dx / n, uy = dy / n;

  // a push sent from far off rolls the ball away while she trails behind. So before any
  // shove she walks a short stride up to the ball, then pushes from touching distance —
  // the keyup still stops her dead.
  const upTo = (ball) => {
    const tx = ball.x - S.kid.x, ty = ball.y - S.kid.y, td = Math.hypot(tx, ty) || 1;
    yard.kidWalk(
      clamp(S.kid.x + (tx / td) * 34, 24, W - 24),
      clamp(S.kid.y + (ty / td) * 34, 24, H - 24));
  };
  const closeEnough = (ball) => Math.hypot(ball.x - S.kid.x, ball.y - S.kid.y) <= ball.r + KID_R + 14;

  // the ball she walks into is the nearest one in the stride's path — a fresh ball at
  // her feet wins over an older ball farther off, whichever way she decides to walk
  let pushBall = null, nearest = 1e9;
  for (const b of S.balls) {
    if (b.stacked != null) continue;
    const bx = b.x - S.kid.x, by = b.y - S.kid.y;
    const along = bx * ux + by * uy;
    if (along <= -(b.r + KID_R + 4) || along > b.r + KID_R + 60) continue;
    if (Math.abs(bx * uy - by * ux) > b.r + KID_R + 6) continue;
    if (Math.max(0, along) <= nearest) { nearest = Math.max(0, along); pushBall = b; }
  }
  if (pushBall) {
    if (closeEnough(pushBall)) {
      // a short stride in the key's direction, re-aimed every frame while it is held;
      // let go and there is no far-off target left for her to walk to on her own
      yard.kidPush(
        clamp(S.kid.x + ux * 34, 24, W - 24),
        clamp(S.kid.y + uy * 34, 24, H - 24));
    } else upTo(pushBall);   // close the gap first, so the ball cannot roll away from her
  } else {
    yard.kidWalk(S.kid.x + (dx / n) * 34, S.kid.y + (dy / n) * 34);
  }
}

paintBase();
initThree();
rebuildWorld();
makeFlakes();
const loop = fixedLoop({
  step: (dt) => {
    steerKid();
    yard.step(dt);
  },
  render: () => draw(),
});
loop.start();
// a key held through a tab switch never sees its keyup: let go of everything
addEventListener('blur', () => { steer.clear(); held = false; heldBallId = null; panning = false; orbiting = false; yard.kidWalk(S.kid.x, S.kid.y); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { steer.clear(); held = false; heldBallId = null; panning = false; orbiting = false; yard.kidWalk(S.kid.x, S.kid.y); }
});

expose('__snow', {
  get S() { return S; },
  kidWalk: yard.kidWalk, kidPush: yard.kidPush, lift: yard.lift,
  dress: yard.dress, judge: yard.judge, takeBack: yard.takeBack,
  newYard: yard.newYard, buildSave: yard.buildSave, step: yard.step,
  toggleGrow: yard.toggleGrow, ballAtFeet: yard.ballAtFeet,
  text: yard.text,
  get three() { return three; },   // debug/tests: the renderer, scene, camera
});
