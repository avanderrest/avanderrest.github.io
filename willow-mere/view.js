/* Willow Mere: the screen. A three.js lake: the ground rises from the water to wooded hills,
   the water moves (glints, lapping at the bank, the wake, rings from the oars), and a camera
   follows the boat from a little above and to the south. The light goes round from misty
   dawn to a starlit night with a lantern on the bow. Keys, a held finger or the mouse become
   oar strokes. A flat canvas over the top carries the arrows at the edge, the words that
   rise and the little rings of trust. Sound and the music that follows your rowing live here
   too. Nothing in here changes the rules. */

import * as THREE from 'three';
import { createMere, W, H, GENTLE, TRUST_TIME, HOLD_CAP, LITTER, YOUNG, FRIENDS, TANGLED, PULL, dayPhase, clamp, wrapAngle } from './sim.js';
import { MARGIN, sdAny, groundAt, gradAny, placeDecor, placeLife, blobsFor, paintWater, waveNormals, grassDetail, softDot, lapping, drawBadge, hexRgb } from './art.js';
import * as M from './models.js';
import { newSeed, streamFor } from '../lib/rng.js';
import { store, setting } from '../lib/save.js';
import { readSeed, writeSeed } from '../lib/seed.js';
import { createAudio, whenUnlocked } from '../lib/audio.js';
import { fixedLoop } from '../lib/loop.js';
import { expose } from '../lib/debug.js';

// ---------- constants ----------
const save = store('willow-mere-save-v1');
const seenHelp = setting('willow-mere-seen-help', false);
const camYaw = setting('willow-mere-camera-yaw', 0);
const audio = createAudio('willow-mere-sound');
const VIEW_SPAN = 560;           // world px across the window's shorter side, before clamping
const TOP_SPEED = 105;           // about as fast as steady rowing gets, for the music and the wake
const FOV = 38;                  // the camera's field of view, degrees
const TILT = 54 * Math.PI / 180; // how steeply it looks down on the boat
const CHUNK = 760;               // instanced decor is cut into squares this big, so each culls alone
const STEP = 12;                 // the ground's mesh spacing
const SHADOW_MOVE = 90;          // redraw the shadow map once the camera has moved this far ...
const SHADOW_TURN = 0.002;       // ... or the day has turned this much (about a second)
const SLOW_MS = 21, FAST_MS = 17.5; // frame times that step the resolution down, and back up
const FONT = '"Patrick Hand", "Segoe Print", cursive';
// PadLeft / PadRight / PadBack are the on-screen oars (touch screens), held like keys
const KEY_BOTH = ['KeyW', 'ArrowUp', 'Space'], KEY_LEFT = ['KeyA', 'ArrowLeft', 'PadLeft'], KEY_RIGHT = ['KeyD', 'ArrowRight', 'PadRight'], KEY_BACK = ['KeyS', 'ArrowDown', 'PadBack'], KEY_HELP = ['KeyE', 'Enter'];
const CONTROL = new Set([...KEY_BOTH, ...KEY_LEFT, ...KEY_RIGHT, ...KEY_BACK, ...KEY_HELP]);
// the light through the day: phase, sky and haze, sun colour, sun strength, sky-light strength, mist, night
const SKY = [
  [0.00, '#c3b4d2', '#ffc6a4', 1.3, 1.15, 0.8, 0.25],
  [0.08, '#d8d2df', '#ffd9b4', 2.0, 1.3, 0.45, 0],
  [0.18, '#cfe1e8', '#fff0d8', 2.5, 1.45, 0.08, 0],
  [0.30, '#bcd8e6', '#fffaf0', 2.8, 1.5, 0, 0],
  [0.52, '#bcd8e6', '#fffaf0', 2.8, 1.5, 0, 0],
  [0.62, '#ecd2ac', '#ffbe6a', 2.5, 1.3, 0, 0],
  [0.70, '#dcaab2', '#ff9466', 1.7, 1.05, 0.05, 0.12],
  [0.77, '#6c6f9e', '#a68ad6', 0.7, 0.7, 0.06, 0.75],
  [0.82, '#202a52', '#8ea4e0', 0.45, 0.42, 0.05, 1],
  [0.94, '#202a52', '#8ea4e0', 0.45, 0.42, 0.14, 1],
  [1.00, '#c3b4d2', '#ffc6a4', 1.3, 1.15, 0.8, 0.25],
];
const TIMES = [[0.1, 'Misty dawn'], [0.3, 'Morning'], [0.55, 'Midday'], [0.68, 'Golden hour'], [0.78, 'Dusk'], [0.97, 'Night'], [1, 'First light']];

const $ = (s) => document.querySelector(s);
const canvas = $('#wm-lake'), hudCanvas = $('#wm-hud'), hctx = hudCanvas.getContext('2d');
let vw = 0, vh = 0, dpr = 1;
// the 3D view's resolution: up to the screen's own, stepped down while frames run slow
const res = { cap: 1, scale: 1, acc: 0, n: 0, t: 0, lastDrop: -1e9 };

// ---------- the scene ----------
let renderer = null;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch (e) { $('#wm-oops').hidden = false; }
if (renderer) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // only what stands still casts into the shadow map, so it is redrawn now and then, not every frame
  renderer.shadowMap.autoUpdate = false;
}
const scene = new THREE.Scene();
scene.fog = new THREE.Fog('#bcd8e6', 900, 2400);
const camera = new THREE.PerspectiveCamera(FOV, 1, 40, 6000);
const sun = new THREE.DirectionalLight('#ffffff', 2.8);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 1.2;
sun.shadow.camera.near = 10; sun.shadow.camera.far = 2600;
scene.add(sun, sun.target);
const sky = new THREE.HemisphereLight('#bcd8e6', '#5a6a3a', 1.5);
scene.add(sky);
// lights for the night, there all day at nothing so the shaders never change
const lantern = new THREE.PointLight('#ffcf8a', 0, 340, 2);
const windowLights = [new THREE.PointLight('#ffc070', 0, 220, 2), new THREE.PointLight('#ffc070', 0, 220, 2)];
scene.add(lantern, ...windowLights);
const pmrem = renderer ? new THREE.PMREMGenerator(renderer) : null;
let envRT = null, envPhase = -1;
const envCanvas = document.createElement('canvas'); envCanvas.width = 64; envCanvas.height = 32;
const envTex = new THREE.CanvasTexture(envCanvas); envTex.mapping = THREE.EquirectangularReflectionMapping; envTex.colorSpace = THREE.SRGBColorSpace;

// ---------- the game ----------
const urlSeed = readSeed();
let saved = save.load();
let carried = 0;
if (saved && urlSeed != null && saved.seed !== urlSeed) { carried = (saved.lakes || 0) + (saved.done || saved.cleared ? 1 : 0); saved = null; }
const m = createMere({ saved, seed: urlSeed ?? newSeed(), on: onEvent });
if (carried) m.S.lakes = carried;
writeSeed(m.S.seed);

let art = null;            // the built lake and everything on it
// the water's small life (wake rings, dragonfly darts, fish rises) draws from the lake's own
// stream, not Math.random, so a seed replays the same picture; buildArt() restarts it
let fx = streamFor(m.S.seed, 'fx');
let anim = 0, lastNow = performance.now();
const ripples = [];        // rings on the water: { x, y, r, grow, life, age, a, mesh }
const floats = [];         // words that rise and fade: { x, y, text, age }
const oarView = { L: { phi: 0.08, lift: 0, ph: -1, swirl: 0 }, R: { phi: 0.08, lift: 0, ph: -1, swirl: 0 } };
const keys = new Set();
const pointer = { down: false, x: 0, y: 0, id: null };
let helpHeld = false, dirty = false, frozen = false;
let insets = { top: 64, bottom: 30 }, insetsStale = true;   // where the edge arrows may go (hudInsets)
const seen = new Set();    // hints already given this visit

function onEvent(ev, d = {}) {
  const b = m.S.boat;
  switch (ev) {
    case 'stroke': sfx.stroke(d.oars === 'both', d.dir < 0, d.rhythm); break;
    case 'pickup':
      sfx.pickup(); ring(d.x, d.y, 4, 26, 0.9, 0.5);
      say(d.x, d.y, `+ ${LITTER[d.kind].name.replace(/^an? /, '')}`);
      once('pickup', 'Into the boat it goes. When she is full, row back to the crate on the jetty.');
      break;
    case 'full': hint(`The boat is full (${HOLD_CAP}). Row back to the crate on the jetty to empty her.`); break;
    case 'drop':
      sfx.drop();
      if (!d.left) { hint(`Emptied into the crate. ${m.S.tidied} of ${m.S.litter.length} pieces tidied.`); say(m.lake.jetty.end.x, m.lake.jetty.end.y, `${m.S.tidied} / ${m.S.litter.length}`, 30); }
      break;
    case 'bump': sfx.bump(Math.min(1, d.v / 90)); break;
    case 'startle':
      sfx.peep(2); ring(d.x, d.y, 3, 20, 0.7, 0.5);
      once('startle', d.kind === 'duckling' ? 'Too quick! The ducklings scattered. Stop rowing and let the boat glide in slowly.' : 'Too quick! The cygnets scattered. Stop rowing and let the boat glide in slowly.');
      break;
    case 'join':
      sfx.peep(1); say(d.x, d.y, d.kind === 'duckling' ? 'peep!' : 'cheep!');
      if (d.n === 1) once('join-' + d.kind, d.kind === 'duckling' ? 'A duckling has decided to trust you and follows your wake. Lead it home to its mother in the reeds, not too fast.' : 'A cygnet is following you. Its mother, the swan, waits by her nest.');
      break;
    case 'left':
      sfx.peep(1); say(d.x, d.y, 'wait!');
      once('left-' + d.kind, d.kind === 'duckling' ? 'A duckling could not keep up and has stopped. Row a little slower with little ones behind you.' : 'A cygnet could not keep up and has stopped. Row a little slower with little ones behind you.');
      break;
    case 'deliver': sfx.quack(d.kind === 'duckling'); break;
    case 'home': {
      sfx.chimes(3); say(d.x, d.y, `${d.n} / ${d.of}`);
      if (d.n === d.of) hint(d.kind === 'duckling' ? 'Every duckling is home with mum.' : 'All the cygnets are safe with the swan.');
      break;
    }
    case 'board': {
      sfx.hop(); const name = FRIENDS[d.kind].name;
      hint(`${cap(name)} hopped aboard. ${d.kind === 'cat' ? 'Take the kitten back to the cottage by the jetty.' : `Its ${FRIENDS[d.kind].home === 'bramble' ? 'bramble' : 'stump'} home is along the shore. Look for the marker.`}`);
      break;
    }
    case 'hop': sfx.hop(); break;
    case 'land': sfx.chimes(4); hint(`${cap(FRIENDS[d.kind].name)} is home safe.`); say(b.x, b.y, 'thank you!', 34); break;
    case 'freed': sfx.chimes(5); ring(d.x, d.y, 6, 40, 1.2, 0.6); hint(`You untangled ${TANGLED[d.kind]}. It shakes out its feathers and paddles off.`); break;
    case 'complete':
      sfx.chimes(9);
      if (d.again) hint('The mere is tidy again.'); else setTimeout(showComplete, 2200);
      break;
    case 'washin':   // overnight litter: give each new piece its mesh, then say so
      if (art) for (const id of d.ids) { const l = m.S.litter[id], g = M.makeLitter(l.kind, l.id); art.group.add(g); art.litter[id] = g; }
      hint(`The water brought in ${d.n} more bits of litter overnight. They are by the reeds.`);
      break;
    case 'newlake': buildArt(); writeSeed(m.S.seed); snapCamera(); break;
    case 'save': dirty = true; break;
  }
  hud();
}
const cap = (s) => s[0].toUpperCase() + s.slice(1);

// ---------- building the lake ----------
// Static things that come in thousands (leaves, trunks, reeds, rocks, flowers, lily pads)
// are instanced, cut into squares so the ones off screen are skipped.
function batcher() {
  const groups = new Map();
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
  return {
    add(key, geo, material, x, y, z, sx, sy, sz, rx, ry, rz, color, shadow = true) {
      const ck = `${key}:${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`;
      let g = groups.get(ck);
      if (!g) groups.set(ck, (g = { geo, material, shadow, m: [], c: [] }));
      m4.compose(p.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), s.set(sx, sy, sz));
      for (let i = 0; i < 16; i++) g.m.push(m4.elements[i]);
      c.set(color); g.c.push(c.r, c.g, c.b);
    },
    build(parent) {
      for (const g of groups.values()) {
        const n = g.c.length / 3, mesh = new THREE.InstancedMesh(g.geo, g.material, n);
        mesh.instanceMatrix.array.set(g.m);
        mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(g.c), 3);
        mesh.castShadow = g.shadow; mesh.receiveShadow = true;
        mesh.computeBoundingSphere();
        parent.add(mesh);
      }
    },
  };
}
function lcg(seed) { let s = (seed % 2147483646) + 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
const SHARED = new Set(Object.values(M.GEO));
const MAT = {
  leaf: new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true }),
  wood: new THREE.MeshLambertMaterial({ color: '#ffffff' }),
  rock: new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true }),
  reed: new THREE.MeshLambertMaterial({ color: '#ffffff', side: THREE.DoubleSide }),
  pad: new THREE.MeshLambertMaterial({ color: '#ffffff', side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }),
  bead: new THREE.MeshLambertMaterial({ color: '#ffffff' }),
};

function ribbon(lines, width0, width1, y, uScale, heightAt) {
  // a strip along each polyline from width0 to width1 off it (negative is the other side)
  const pos = [], uv = [], idx = [];
  for (const { pts, side } of lines) {
    let u = 0, base = pos.length / 3;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const tx = b.x - a.x, ty = b.y - a.y, l = Math.hypot(tx, ty) || 1;
      let nx = -ty / l, ny = tx / l;
      if (side) { const k = side(p); if (nx * k.x + ny * k.y < 0) { nx = -nx; ny = -ny; } }
      if (i) u += Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) / uScale;
      for (const [w, v] of [[width0, 0], [width1, 1]]) {
        const x = p.x + nx * w, z = p.y + ny * w;
        pos.push(x, heightAt ? heightAt(x, z) + y : y, z); uv.push(u, v);
      }
      if (i) { const k = base + i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

const tex = {};
function textures() {
  if (tex.grass) return;
  tex.grass = new THREE.CanvasTexture(grassDetail()); tex.grass.wrapS = tex.grass.wrapT = THREE.RepeatWrapping; tex.grass.colorSpace = THREE.SRGBColorSpace;
  tex.grass.anisotropy = 4;
  tex.waves = new THREE.CanvasTexture(waveNormals()); tex.waves.wrapS = tex.waves.wrapT = THREE.RepeatWrapping;
  tex.waves2 = tex.waves.clone(); tex.waves2.wrapS = tex.waves2.wrapT = THREE.RepeatWrapping;
  tex.lap = new THREE.CanvasTexture(lapping()); tex.lap.wrapS = THREE.RepeatWrapping; tex.lap.colorSpace = THREE.SRGBColorSpace;
  tex.dot = new THREE.CanvasTexture(softDot()); tex.dot.colorSpace = THREE.SRGBColorSpace;
  tex.warm = new THREE.CanvasTexture(softDot(128, '255,214,150')); tex.warm.colorSpace = THREE.SRGBColorSpace;
  tex.shade = new THREE.CanvasTexture(softDot(128, '12,38,44')); tex.shade.colorSpace = THREE.SRGBColorSpace;
}

// Points that twinkle (glints by day, stars in the water by night) or wander (fireflies).
function sparkles(list, { color, size, thr, wander = false, y = 0.6 }) {
  const n = list.length, pos = new Float32Array(n * 3), ph = new Float32Array(n), sp = new Float32Array(n), r = new Float32Array(n);
  list.forEach((o, i) => { pos.set([o.x, o.h ?? y, o.y], i * 3); ph[i] = o.ph; sp[i] = o.sp || 1.7; r[i] = wander ? o.r : 0; });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aPh', new THREE.BufferAttribute(ph, 1)); g.setAttribute('aSp', new THREE.BufferAttribute(sp, 1)); g.setAttribute('aR', new THREE.BufferAttribute(r, 1));
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uSize: { value: size }, uPx: { value: 500 }, uThr: { value: thr }, uStrength: { value: 0 }, uColor: { value: new THREE.Color(color) } },
    vertexShader: `attribute float aPh; attribute float aSp; attribute float aR;
      uniform float uTime; uniform float uSize; uniform float uPx; uniform float uThr; varying float vA;
      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.4 + aPh) * aR; p.z += cos(uTime * 0.31 + aPh * 1.3) * aR * 0.6; p.y += aR * (0.3 + 0.12 * sin(uTime * 0.7 + aPh));
        float s = sin(uTime * aSp + aPh);
        vA = max(0.0, s - uThr) / (1.0 - uThr);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = uSize * uPx / -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform vec3 uColor; uniform float uStrength; varying float vA;
      void main() {
        float a = smoothstep(0.5, 0.05, length(gl_PointCoord - 0.5)) * vA * uStrength;
        if (a < 0.003) discard;
        gl_FragColor = vec4(uColor, a);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(g, material); pts.frustumCulled = false;
  return pts;
}

function buildArt() {
  fx = streamFor(m.S.seed, 'fx');
  textures();
  if (art) {
    scene.remove(art.group);
    art.group.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      if ((o.isMesh || o.isPoints) && o.geometry && !SHARED.has(o.geometry)) o.geometry.dispose();
    });
    art.waterTex.dispose();
  }
  const lake = m.lake, S = m.S, root = new THREE.Group();
  const ground = (x, y) => groundAt(lake, x, y);
  const decor = placeDecor(lake), life = placeLife(lake, decor);

  // the ground: one mesh over the world and its margin, coloured by how far it is from the water
  const SX = W + MARGIN * 2, SZ = H + MARGIN * 2, nx = Math.round(SX / STEP), nz = Math.round(SZ / STEP);
  const tg = new THREE.PlaneGeometry(SX, SZ, nx, nz).rotateX(-Math.PI / 2).translate(W / 2, 0, H / 2);
  const P = tg.attributes.position, col = new Float32Array(P.count * 3), c = new THREE.Color();
  const GRASS = ['#6c9450', '#7ea459', '#93b865'].map((h) => new THREE.Color(h)), LIP = new THREE.Color('#a7c574'), EARTH = new THREE.Color('#8b6343'), MUD = new THREE.Color('#6f6a4a');
  const LANE = new THREE.Color('#c4ac80'), LANE_EDGE = new THREE.Color('#a88d62');
  const sdN = lake.seed % 991;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), z = P.getZ(i), s = sdAny(lake, x, z);
    P.setY(i, ground(x, z));
    if (s > 2) c.copy(MUD);
    else {
      const u = -s, n = Math.sin(x * 0.011 + sdN) * Math.cos(z * 0.013) * 0.5 + Math.sin(x * 0.0041 - z * 0.0037 + sdN) * 0.5;
      c.copy(GRASS[1]).lerp(n > 0 ? GRASS[2] : GRASS[0], Math.abs(n) * 0.9);
      if (u < 30) c.lerp(LIP, (1 - u / 30) * 0.8);
      if (u < 7) c.lerp(EARTH, 1 - u / 7);
      let dl = 1e9; for (const p of decor.lane) dl = Math.min(dl, Math.hypot(p.x - x, p.y - z));
      if (dl < 22) c.lerp(dl < 14 ? LANE : LANE_EDGE, 0.85);
    }
    col.set([c.r, c.g, c.b], i * 3);
  }
  tg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  tg.computeVertexNormals();
  tex.grass.repeat.set(SX / 150, SZ / 150);
  const terrain = new THREE.Mesh(tg, new THREE.MeshLambertMaterial({ vertexColors: true, map: tex.grass }));
  terrain.receiveShadow = true;
  root.add(terrain);

  // the water
  const waterTex = new THREE.CanvasTexture(paintWater(lake, decor.runs)); waterTex.colorSpace = THREE.SRGBColorSpace;
  tex.waves.repeat.set(W / 260, H / 260); tex.waves2.repeat.set(W / 410, H / 410);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(W, H).rotateX(-Math.PI / 2).translate(W / 2, 0, H / 2),
    new THREE.MeshStandardMaterial({ map: waterTex, normalMap: tex.waves, normalScale: new THREE.Vector2(0.3, 0.3), roughness: 0.22, metalness: 0, envMapIntensity: 0.9 }));
  water.receiveShadow = true;
  root.add(water);
  // the water lapping at the bank, scrolling along it
  const lap = new THREE.Mesh(ribbon(decor.runs.map((pts) => ({ pts, side: (p) => gradAny(lake, p.x, p.y) })), -5, 13, 0.3, 30),
    new THREE.MeshBasicMaterial({ map: tex.lap, transparent: true, depthWrite: false, opacity: 0.8 }));
  root.add(lap);
  // the lane from the cottage door to the jetty, laid on the ground
  const lane = new THREE.Mesh(ribbon([{ pts: decor.lane }], -10, 10, 0.5, 40, ground), new THREE.MeshLambertMaterial({ color: '#c9b287', polygonOffset: true, polygonOffsetFactor: -2 }));
  lane.receiveShadow = true; root.add(lane);

  // what grows
  const B = batcher();
  for (const t of decor.trees) {
    const r = lcg(t.seed), gy = ground(t.x, t.y), R = t.r;
    if (t.type === 'pine') {
      B.add('trunk', M.GEO.trunk, MAT.wood, t.x, gy - 2, t.y, R * 0.13, R * 0.8, R * 0.13, 0, 0, 0, '#5a3e2a');
      for (let i = 0; i < 4; i++) {
        const w = R * (1.05 - i * 0.2), h = R * 1.3, base = gy + R * 0.45 + i * R * 0.66;
        B.add('cone', M.GEO.cone, MAT.leaf, t.x, base + h / 2, t.y, w, h, w, (r() - 0.5) * 0.08, r() * 6, (r() - 0.5) * 0.08, t.pal[[0, 1, 1, 2][i]]);
      }
      continue;
    }
    const birch = t.type === 'birch', th = R * (birch ? 1.25 : 0.95), cy = gy + th + R * 0.35;
    B.add('trunk', M.GEO.trunk, MAT.wood, t.x, gy - 2, t.y, R * (birch ? 0.09 : 0.15), th + R * 0.3, R * (birch ? 0.09 : 0.15), 0, r() * 6, 0, birch ? '#ebe6da' : '#6b4a32');
    for (const b of blobsFor(t)) {
      const tone = b.y > R * 0.15 ? 2 + (b.tone > 0.7 ? 1 : 0) : b.tone < 0.4 ? 0 : 1;
      B.add('lump', M.GEO.lump, MAT.leaf, t.x + b.x, cy + b.y, t.y + b.z, b.s, b.s * 0.85, b.s, r() * 6, r() * 6, r() * 6, t.pal[tone]);
    }
  }
  for (const b of decor.bushes) {
    const r = lcg(b.seed), gy = ground(b.x, b.y);
    for (let i = 0; i < 4; i++) {
      const s = b.r * (0.5 + r() * 0.3);
      B.add('lump', M.GEO.lump, MAT.leaf, b.x + (r() - 0.5) * b.r * 1.3, gy + s * 0.55, b.y + (r() - 0.5) * b.r * 0.8, s, s * 0.8, s, r() * 6, r() * 6, r() * 6, b.pal[1 + (i % 2)]);
    }
    if (b.berries) for (let i = 0; i < 6; i++) B.add('bead', M.GEO.bead, MAT.bead, b.x + (r() - 0.5) * b.r * 1.2, gy + b.r * (0.4 + r() * 0.5), b.y + b.r * 0.45, 1.5, 1.5, 1.5, 0, 0, 0, b.berries, false);
  }
  for (const f of decor.flowers) {
    const r = lcg(f.seed);
    for (let i = 0; i < f.n; i++) {
      const x = f.x + (r() - 0.5) * 34, z = f.y + (r() - 0.5) * 20, s = 1.8 + r() * 1.2;
      B.add('bead', M.GEO.bead, MAT.bead, x, ground(x, z) + 3, z, s, s * 0.7, s, 0, r() * 6, 0, f.col, false);
    }
  }
  for (const k of decor.rocks) B.add('rock', M.GEO.lump, MAT.rock, k.x, Math.max(ground(k.x, k.y), -3) + k.r * 0.15, k.y, k.r, k.r * 0.6, k.r * 0.78, 0, k.a, 0.2, k.mossy ? '#86906a' : '#8d8f86');
  const up = new THREE.Vector3(), eu = new THREE.Euler();
  for (const rd of decor.reeds) {
    const rx = Math.sin(rd.la) * rd.lean, rz = Math.cos(rd.la) * rd.lean, gy = Math.max(ground(rd.x, rd.y), -4);
    B.add('reed', M.GEO.reed, MAT.reed, rd.x, gy, rd.y, 0.9, rd.h - gy, 0.9, rx, 0, rz, rd.col, false);
    if (rd.head) {
      up.set(0, rd.h - gy - 3, 0).applyEuler(eu.set(rx, 0, rz));
      B.add('head', M.GEO.ball, MAT.wood, rd.x + up.x, gy + up.y, rd.y + up.z, 2, 5, 2, rx, 0, rz, '#6b4428');
    }
  }
  // lily pads, their flowers, and frogs
  const frogs = [];
  // each pad at its own height, so where two overlap one is plainly on top (at one height they flicker)
  life.lilies.forEach((p, i) => { p.h = 0.25 + (i % 7) * 0.1; });
  for (const p of life.lilies) {
    B.add('pad', M.GEO.pad, MAT.pad, p.x, p.h, p.y, p.r, 1, p.r * 0.95, 0, -p.a, 0, p.dark ? '#4f8a45' : '#679d4f', false);
    if (p.flower) {
      const fx = p.x + Math.cos(p.a + 3.6) * p.r * 0.3, fz = p.y + Math.sin(p.a + 3.6) * p.r * 0.3;
      B.add('bead', M.GEO.bead, MAT.bead, fx, p.h + 1.3, fz, 4, 2.2, 4, 0, p.ph, 0, p.flower, false);
      B.add('bead', M.GEO.bead, MAT.bead, fx, p.h + 2.7, fz, 1.8, 1.4, 1.8, 0, 0, 0, '#f2cc4a', false);
    }
    if (p.frog) { const f = M.makeFrog(); f.position.set(p.x, p.h + 0.2, p.y); f.rotation.y = -(p.a + 2); root.add(f); frogs.push({ lily: p, mesh: f }); }
  }
  B.build(root);

  // the cottage, the jetty, the crate, the homes and the nests
  const C = lake.cottage, J = lake.jetty;
  const cottage = M.makeCottage();
  cottage.position.set(C.x, Math.min(ground(C.x - 46, C.y), ground(C.x + 46, C.y), ground(C.x, C.y - 60)) - 1, C.y);
  root.add(cottage);
  const glass = cottage.userData.glass;
  windowLights.forEach((l, i) => l.position.set(C.x + (i ? 28 : -28), cottage.position.y + 22, C.y + 16));
  root.add(M.makeJetty(J));
  const crate = M.makeCrate(); crate.position.set(J.end.x, 6, J.end.y); crate.rotation.y = -Math.atan2(J.dy, J.dx); root.add(crate);
  const homes = {};
  const bramble = M.makeBramble(), hb = lake.homes.hedgehog.home; bramble.position.set(hb.x, ground(hb.x, hb.y) - 1, hb.y); root.add(bramble); homes.hedgehog = bramble;
  const stump = M.makeStump(), hs = lake.homes.mouse.home; stump.position.set(hs.x, ground(hs.x, hs.y) - 1, hs.y); root.add(stump); homes.mouse = stump;
  for (const n of Object.values(lake.nests)) { const g = M.makeNest(); g.position.set(n.nest.x, Math.max(ground(n.nest.x, n.nest.y), -1), n.nest.y); root.add(g); }

  // what moves
  const litter = S.litter.map((l) => { const g = M.makeLitter(l.kind, l.id); root.add(g); return g; });
  const friends = S.friends.map((f) => { const raft = M.makeRaft(f.raft), who = M.makeFriend(f.kind); root.add(raft, who); return { raft, who }; });
  const tangled = S.tangled.map((t) => { const g = M.makeBird(t.kind, { tangled: true }); root.add(g); return g; });
  const mothers = {}; for (const who of Object.keys(S.mothers)) { mothers[who] = M.makeBird(who); root.add(mothers[who]); }
  const young = S.young.map((y) => { const g = M.makeBird(y.kind); root.add(g); return g; });
  const markers = [0, 1, 2, 3].map(() => { const g = M.makeMarker(); g.visible = false; root.add(g); return g; });
  const darts = life.darts.map((d) => { const g = M.makeDragonfly(d.col); root.add(g); return { ...d, mesh: g }; });

  // the light on the water: glints by day, stars by night, fireflies along the banks
  const glints = sparkles(life.glints, { color: '#f2fbf6', size: 2.6, thr: 0.7 });
  const stars = sparkles(life.glints, { color: '#fff4d2', size: 2.2, thr: 0.25 });
  const flies = sparkles(life.flies.map((f) => ({ ...f, h: Math.max(0, ground(f.x, f.y)) + 8 })), { color: '#d8ff8a', size: 7, thr: 0.05, wander: true });
  root.add(glints, stars, flies);

  // morning mist: big soft patches drifting low over everything
  const mist = [];
  for (let i = 0; i < 10; i++) {
    const r = 280 + (i % 4) * 70;
    const mm = new THREE.Mesh(new THREE.PlaneGeometry(r * 2.4, r * 2.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex.dot, transparent: true, depthWrite: false, opacity: 0, color: '#f6f2f6', fog: false }));
    mm.position.y = 14 + (i % 3) * 8; mm.renderOrder = 2; root.add(mm); mist.push({ mesh: mm, i });
  }

  // the boat
  const boat = M.makeBoat();
  boat.lamp.material = new THREE.MeshLambertMaterial({ color: '#d8cfa8', emissive: '#ffc070', emissiveIntensity: 0 });
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.warm, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, fog: false }));
  glow.scale.set(38, 38, 1); glow.position.set(28, 17, 0); boat.group.add(glow);
  boat.group.rotation.order = 'YXZ';
  root.add(boat.group);
  // her shadow: a soft dark patch under her, since she is left out of the shadow map
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(84, 44).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex.shade, transparent: true, depthWrite: false, opacity: 0.4 }));
  blob.renderOrder = 1; root.add(blob);

  // the wake: two ribbons spreading from the stern
  const WAKE = 120, wakeGeo = new THREE.BufferGeometry();
  wakeGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(WAKE * 4 * 3), 3));
  wakeGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(WAKE * 4 * 4), 4));
  const wi = [];
  for (let s = 0; s < 2; s++) for (let i = 1; i < WAKE; i++) { const k = s * WAKE * 2 + i * 2; wi.push(k - 2, k - 1, k, k - 1, k + 1, k); }
  wakeGeo.setIndex(wi);
  const wake = new THREE.Mesh(wakeGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
  wake.frustumCulled = false; root.add(wake);

  scene.add(root);
  shadow.dirty = true;
  art = { group: root, blob, decor, life, frogs, darts, glints, stars, flies, mist, water, lap, waterTex, cottage, glass, crate, homes, litter, friends, tangled, mothers, young, markers, boat, glow, wake, fish: 2, ringT: {} };
  ripples.length = 0;
  ringPool.forEach((r) => { r.visible = false; });
  hud();
}

// ---------- the rings on the water ----------
const ringGeo = new THREE.RingGeometry(0.88, 1, 48).rotateX(-Math.PI / 2);
const ringPool = [];
for (let i = 0; i < 160; i++) {
  const r = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#f0faf6', transparent: true, depthWrite: false }));
  r.visible = false; r.position.y = 0.55; r.renderOrder = 1; ringPool.push(r); scene.add(r);
}
function ring(x, y, r, grow, life, a = 0.45) {
  const mesh = ringPool.find((p) => !p.visible) || ripples.shift()?.mesh;
  if (!mesh) return;
  mesh.visible = true;
  ripples.push({ x, y, r, grow, life, age: 0, a, mesh });
}
function say(x, y, text, h = 24) { floats.push({ x, y, h, text, age: 0 }); if (floats.length > 12) floats.shift(); }

// ---------- the camera ----------
// yaw: how far the view is turned round the boat (0 looks north, from the south); hold the
// mouse wheel and drag, or twist two fingers, to turn it
const cam = { x: W / 2, y: H / 2, yaw: Number(camYaw.get()) || 0 };
let dist = 800;
function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  res.cap = Math.min(matchMedia('(any-pointer: coarse)').matches ? 1.5 : 2, dpr);
  res.scale = Math.min(res.scale === 1 && !res.t ? res.cap : res.scale, res.cap);
  vw = window.innerWidth; vh = window.innerHeight;
  if (renderer) { renderer.setPixelRatio(res.scale); renderer.setSize(vw, vh, false); }
  hudCanvas.width = Math.round(vw * dpr); hudCanvas.height = Math.round(vh * dpr);
  camera.aspect = vw / vh; camera.updateProjectionMatrix();
  const short = Math.min(vw, vh), span = short / clamp(short / VIEW_SPAN, 0.62, 1.6);
  const tan = Math.tan(FOV * Math.PI / 360);
  dist = span / (2 * tan * Math.min(camera.aspect, 1 / Math.sin(TILT)));
  const sh = sun.shadow.camera, ext = span * 1.35;
  sh.left = -ext; sh.right = ext; sh.top = ext; sh.bottom = -ext; sh.updateProjectionMatrix();
  if (art) for (const p of [art.glints, art.stars, art.flies]) p.material.uniforms.uPx.value = vh * res.scale * 0.5 / tan;
}
function clampCam() { cam.x = clamp(cam.x, 120, W - 120); cam.y = clamp(cam.y, 120, H - 120); }
function snapCamera() { cam.x = m.S.boat.x; cam.y = m.S.boat.y; clampCam(); placeCamera(); }
function followCamera(dt) {
  const b = m.S.boat;
  const tx = b.x + b.vx * 0.9, ty = b.y + b.vy * 0.9;
  const k = 1 - Math.exp(-2.2 * dt);
  cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k;
  clampCam(); placeCamera();
}
function placeCamera() {
  const h = Math.cos(TILT) * dist;
  camera.position.set(cam.x + Math.sin(cam.yaw) * h, Math.sin(TILT) * dist, cam.y + Math.cos(cam.yaw) * h);
  camera.lookAt(cam.x, 0, cam.y);
  camera.updateMatrixWorld();
}
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), waterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3(), proj = new THREE.Vector3();
function toWorld(sx, sy) {
  ndc.set(sx / vw * 2 - 1, -(sy / vh) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  return ray.ray.intersectPlane(waterPlane, hit) ? { x: hit.x, y: hit.z } : null;
}
function toScreen(x, y, h = 0) {
  proj.set(x, h, y).project(camera);
  return { x: (proj.x + 1) / 2 * vw, y: (1 - proj.y) / 2 * vh, behind: proj.z > 1 };
}

// ---------- the light ----------
function light(ph) {
  let i = 1; while (i < SKY.length - 1 && SKY[i][0] < ph) i++;
  const a = SKY[i - 1], b = SKY[i], f = clamp((ph - a[0]) / (b[0] - a[0]), 0, 1);
  const mix = (x, y) => { const A = hexRgb(x), B = hexRgb(y); return A.map((v, k) => Math.round(v + (B[k] - v) * f)); };
  const lerp = (k) => a[k] + (b[k] - a[k]) * f;
  return { sky: mix(a[1], b[1]), sun: mix(a[2], b[2]), sunI: lerp(3), skyI: lerp(4), mist: lerp(5), night: lerp(6) };
}
const timeName = (ph) => TIMES.find(([p]) => ph < p)[1];
const shadow = { x: 0, y: 0, yaw: 0, ph: -1, night: false, dirty: true, redraws: 0 };
const rgb = (c, a) => c.setRGB(a[0] / 255, a[1] / 255, a[2] / 255, THREE.SRGBColorSpace);
function applyLight(L, ph) {
  rgb(scene.fog.color, L.sky);
  scene.background = scene.fog.color;
  scene.fog.near = dist * (1.05 - 0.55 * L.mist); scene.fog.far = dist * (3.2 - 1.6 * L.mist);
  rgb(sky.color, L.sky); sky.intensity = L.skyI;
  sky.groundColor.setRGB(0.25 + 0.1 * (1 - L.night), 0.3, 0.2, THREE.SRGBColorSpace);
  rgb(sun.color, L.sun); sun.intensity = L.sunI;
  // the sun crosses from the east at dawn to the west at golden hour; the moon stands high in the south
  const day = clamp(ph / 0.76, 0, 1), ang = Math.PI * (0.08 + 0.84 * day);
  const dir = L.night > 0.6 ? new THREE.Vector3(-0.35, 1.2, 0.6) : new THREE.Vector3(Math.cos(ang), 0.45 + Math.sin(ang) * 0.9, 0.55);
  dir.normalize();
  // the sun and its shadow box only move when the shadow map is redrawn, centred a little
  // north of the boat since the camera sees further that way
  if (shadow.dirty || Math.hypot(cam.x - shadow.x, cam.y - shadow.y) > SHADOW_MOVE || Math.abs(wrapAngle(cam.yaw - shadow.yaw)) > 0.12 || Math.abs(ph - shadow.ph) > SHADOW_TURN || (L.night > 0.6) !== shadow.night) {
    shadow.x = cam.x; shadow.y = cam.y; shadow.yaw = cam.yaw; shadow.ph = ph; shadow.night = L.night > 0.6; shadow.dirty = false;
    // centred a little ahead of the boat, the way the camera looks
    const cx = cam.x - Math.sin(cam.yaw) * dist * 0.25, cy = cam.y - Math.cos(cam.yaw) * dist * 0.25;
    sun.target.position.set(cx, 0, cy); sun.target.updateMatrixWorld();
    sun.position.set(cx + dir.x * 1200, dir.y * 1200, cy + dir.z * 1200);
    renderer.shadowMap.needsUpdate = true;
    shadow.redraws++;
  }
  // the sky in the water, remade now and then as the day turns
  if (pmrem && Math.abs(ph - envPhase) > 0.004) {
    envPhase = ph;
    const g = envCanvas.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 32), top = L.sky.map((v) => Math.round(v * 0.82)), low = L.sky.map((v) => Math.min(255, Math.round(v * 1.08 + 12)));
    gr.addColorStop(0, `rgb(${top})`); gr.addColorStop(0.5, `rgb(${low})`); gr.addColorStop(0.52, '#3e5a3c'); gr.addColorStop(1, '#2a3a28');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 32);
    envTex.needsUpdate = true;
    const old = envRT; envRT = pmrem.fromEquirectangular(envTex); scene.environment = envRT.texture; old?.dispose();
  }
}

// ---------- each frame ----------
const v3 = new THREE.Vector3();
function render() {
  const now = performance.now(), raw = now - lastNow, dt = Math.min(0.05, raw / 1000); lastNow = now;
  if (!art || !renderer) return;
  adapt(raw, now);
  if (!frozen) anim += dt;
  followCamera(dt);
  const S = m.S, t = anim, ph = dayPhase(S.clock), L = light(ph), b = S.boat, A = art;
  applyLight(L, ph);
  const day = 1 - L.night, lamp = clamp((L.night - 0.1) / 0.6, 0, 1);

  // the water moves
  tex.waves.offset.set(t * 0.011, t * 0.006);
  A.water.material.normalMap = tex.waves;
  tex.lap.offset.x = -t * 7 / 30;
  A.lap.material.opacity = (0.42 + 0.14 * Math.sin(t * 0.9)) * (0.3 + 0.7 * day);
  for (const [p, k] of [[A.glints, day * 0.55], [A.stars, L.night * 0.9], [A.flies, L.night]]) { p.material.uniforms.uTime.value = t; p.material.uniforms.uStrength.value = k; p.visible = k > 0.02; }

  // the boat and her oars
  const spd = m.speed(), bob = Math.sin(t * 1.4) * 0.5;
  A.boat.group.position.set(b.x, bob, b.y);
  A.blob.position.set(b.x + 4, 0.15, b.y + 6); A.blob.rotation.y = -b.a;
  A.boat.group.rotation.set(clamp(-b.w * 0.08, -0.08, 0.08) + Math.sin(t * 1.1) * 0.015, -b.a, Math.sin(t * 0.9) * 0.012 + clamp(spd / TOP_SPEED, 0, 1) * 0.025);
  for (const side of ['L', 'R']) {
    const o = m.oars[side], v = oarView[side];
    const a = M.oarAngle(o.ph, v.phi); v.phi = a.phi; v.lift = a.lift;
    const caught = o.ph >= 0 && (v.ph < 0 || o.ph < v.ph);
    const finished = v.ph >= 0 && v.ph < PULL && o.ph >= PULL;
    if (caught || finished || (o.ph >= 0 && o.ph < PULL && (v.swirl -= dt) < 0)) {
      const tip = M.oarTip(b, side, v.phi);
      ring(tip.x, tip.y, caught ? 3 : 2, caught ? 26 : 14, caught ? 1.4 : 0.9, caught ? 0.6 : 0.35);
      v.swirl = 0.14;
    }
    v.ph = o.ph;
  }
  M.poseBoat(A.boat, oarView);
  M.setCargo(A.boat, S.hold.map((id) => S.litter[id].kind), S.friends.filter((f) => f.state === 'aboard').map((f) => f.kind));
  for (const c of A.boat.cargo.children) if (c.userData.kind) c.rotation.y = Math.PI + Math.sin(t * 1.5 + c.position.z) * 0.2;
  A.boat.lamp.material.emissiveIntensity = lamp * 2.2;
  A.glow.material.opacity = lamp * 0.4;
  A.boat.group.localToWorld(v3.set(28, 17, 0));
  lantern.position.copy(v3); lantern.intensity = lamp * 26000;
  windowLights.forEach((l) => { l.intensity = L.night * 9000; });
  for (const g of A.glass) g.material.emissiveIntensity = L.night * 1.8;

  // the wake: two lines spreading from the stern, fading with age
  const wp = A.wake.geometry.attributes.position, wc = A.wake.geometry.attributes.color, trail = S.trail, WAKE = 120;
  for (let s = 0; s < 2; s++) {
    const sg = s ? 1 : -1;
    for (let i = 0; i < WAKE; i++) {
      const k = s * WAKE * 2 + i * 2, p = trail[Math.min(i, trail.length - 1)];
      if (!p) { wc.setW(k, 0); wc.setW(k + 1, 0); continue; }
      const q = trail[clamp(i - 1, 0, trail.length - 1)], r2 = trail[Math.min(trail.length - 1, i + 1)];
      const dx = q.x - r2.x, dy = q.y - r2.y, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
      const age = S.clock - p.t, sp = 7 + age * 13, al = i >= trail.length || age > 3.2 ? 0 : 0.42 * (1 - age / 3.2) * Math.min(1, i / 3);
      for (let e = 0; e < 2; e++) {
        const w = sp + (e ? 1.4 : -1.4);
        wp.setXYZ(k + e, p.x + nx * w * sg, 0.45, p.y + ny * w * sg);
        wc.setXYZW(k + e, 0.94, 0.98, 0.96, al);
      }
    }
  }
  wp.needsUpdate = true; wc.needsUpdate = true;
  // a bow wave when she is moving
  if (spd > 30 && fx() < dt * spd / 25) { const hx = Math.cos(b.a), hy = Math.sin(b.a); ring(b.x + hx * 30, b.y + hy * 30, 4, 18, 0.9, clamp(spd / TOP_SPEED, 0, 1) * 0.35); }

  // rings
  for (let i = ripples.length - 1; i >= 0; i--) {
    const r = ripples[i]; r.age += dt;
    if (r.age > r.life) { r.mesh.visible = false; ripples.splice(i, 1); continue; }
    const k = r.age / r.life, rad = r.r + r.grow * Math.sqrt(k);
    r.mesh.position.set(r.x, 0.95, r.y); r.mesh.scale.setScalar(rad); r.mesh.material.opacity = r.a * (1 - k);
  }

  // frogs on the lily pads, who plop in when the boat comes by
  for (const f of A.frogs) {
    const p = f.lily;
    if (p.frog.gone > 0) p.frog.gone -= dt;
    else if (Math.hypot(b.x - p.x, b.y - p.y) < 70) { p.frog.gone = 25; ring(p.x + 6, p.y + 4, 2, 22, 1, 0.6); sfx.plop(); }
    f.mesh.visible = p.frog.gone <= 0;
  }
  // litter, rafts and their passengers, the birds
  S.litter.forEach((l, i) => {
    const g = A.litter[i]; g.visible = l.state === 'water';
    if (!g.visible) return;
    const bb = Math.sin(t * 1.6 + l.ph);
    g.position.set(l.x, bb * 0.5 - 0.5, l.y); g.rotation.set(bb * 0.08, -l.a, bb * 0.06);
  });
  S.friends.forEach((f, i) => {
    const { raft, who } = A.friends[i], bb = Math.sin(t * 0.8 + f.ph);
    raft.position.set(f.rx, bb * 0.6 - 0.5, f.ry); raft.rotation.set(bb * 0.03, -(f.ra + bb * 0.04), 0);
    who.visible = f.state !== 'aboard';
    const top = M.RAFT_TOP[f.raft];
    if (f.state === 'adrift') {
      const sx = Math.sin(t * 0.7 + f.ph) * 3;
      who.position.set(f.rx + Math.cos(f.ra) * sx, top + bb * 0.6 - 0.5, f.ry + Math.sin(f.ra) * sx);
      who.rotation.set(0, -(f.ra + Math.PI / 2 + Math.sin(t * 0.5) * 0.4), 0);
    } else if (f.state === 'hop') {
      const h = m.lake.homes[f.kind].home, k = clamp(f.t / 1.6, 0, 1);
      who.position.set(f.x, Math.max(0, groundAt(m.lake, f.x, f.y)) + 4 + Math.sin(Math.PI * k) * 22, f.y);
      who.rotation.set(0, -Math.atan2(h.y - f.fy, h.x - f.fx), 0);
    } else if (f.state === 'home') {
      const h = m.lake.homes[f.kind].home, x = h.x + 18, y = h.y + 14;
      who.position.set(x, groundAt(m.lake, x, y), y);
      who.rotation.set(0, -(Math.PI * 0.5 + Math.sin(t * 0.4) * 0.3), 0);
    }
  });
  const birdAt = (g, x, y, a, ph, sp = 1) => { g.position.set(x, Math.sin(t * 2.2 * sp + ph) * 0.6 - 0.6, y); g.rotation.y = -a; };
  S.tangled.forEach((tg, i) => {
    const g = A.tangled[i]; birdAt(g, tg.x, tg.y, tg.a, tg.ph);
    g.userData.extra.visible = tg.state === 'tangled';
    const flap = tg.state === 'tangled' && Math.sin(t * 1.3 + tg.ph) > 0.75;
    for (const w of g.userData.wings) { w.pivot.visible = flap; w.pivot.rotation.x = w.s * (0.2 + Math.sin(t * 22) * 0.5); }
  });
  for (const [who, mo] of Object.entries(S.mothers)) {
    birdAt(A.mothers[who], mo.x, mo.y, mo.a, who === 'duck' ? 1 : 2);
    // she looks up when you bring her young near: a soft ring round her
    if (S.chain.some((id) => YOUNG[S.young[id].kind].mother === who)) {
      A.ringT[who] = (A.ringT[who] || 0) - dt;
      if (A.ringT[who] <= 0) { A.ringT[who] = 1.25; ring(mo.x, mo.y, 20, 30, 1.25, 0.6); }
    }
  }
  S.young.forEach((y, i) => {
    birdAt(A.young[i], y.x, y.y, y.a, y.ph, 1.6);
    if (y.state !== 'lost' && fx() < dt * 2) ring(y.x - Math.cos(y.a) * 6, y.y - Math.sin(y.a) * 6, 2, 8, 0.8, 0.3);
  });
  // the crate filling up, and markers over wherever you are taking someone
  const nearCrate = S.hold.length > 0 && Math.hypot(b.x - m.lake.jetty.end.x, b.y - m.lake.jetty.end.y) < 140;
  const fillN = Math.round(S.tidied / S.litter.length * 7);
  A.crate.userData.fill.forEach((f, i) => { f.visible = i < fillN; });
  const marks = [];
  if (nearCrate) marks.push([m.lake.jetty.end.x, 46, m.lake.jetty.end.y]);
  for (const f of S.friends) if (f.state === 'aboard') { const h = m.lake.homes[f.kind].home; marks.push([h.x, groundAt(m.lake, h.x, h.y) + (f.kind === 'cat' ? 110 : 52), h.y]); }
  A.markers.forEach((mk, i) => {
    mk.visible = i < marks.length;
    if (mk.visible) { const [x, y, z] = marks[i]; mk.position.set(x, y + Math.sin(t * 3) * 3, z); mk.rotation.y = t * 1.2; }
  });
  // dragonflies by day
  for (const d of A.darts) {
    d.t -= dt;
    if (d.t <= 0) { d.t = 0.6 + fx() * 1.6; d.hx = d.x + (fx() - 0.5) * 120; d.hy = d.y + (fx() - 0.5) * 80; }
    const ox = d.x, oy = d.y;
    d.x += (d.hx - d.x) * Math.min(1, dt * 4); d.y += (d.hy - d.y) * Math.min(1, dt * 4);
    d.mesh.visible = day > 0.3;
    d.mesh.position.set(d.x, 16 + Math.sin(t * 2 + d.ph) * 4, d.y);
    if (Math.hypot(d.x - ox, d.y - oy) > 0.05) d.mesh.rotation.y = -Math.atan2(d.y - oy, d.x - ox);
    const fl = Math.sin(t * 60 + d.ph) * 0.6;
    d.mesh.userData.wings[0].rotation.x = -Math.PI / 2 + fl; d.mesh.userData.wings[1].rotation.x = -Math.PI / 2 - fl;
  }
  // morning mist
  for (const { mesh, i } of A.mist) {
    mesh.visible = L.mist > 0.01;
    if (!mesh.visible) continue;
    mesh.position.x = ((i * 523 + t * 6) % (W + 900)) - 450;
    mesh.position.z = (i * 337 + Math.sin(t * 0.05 + i) * 60) % H;
    mesh.material.opacity = 0.5 * L.mist;
  }

  renderer.render(scene, camera);
  drawHud(t, L, dt);

  // ambient life that only needs a frame clock: fish rising
  A.fish -= dt;
  if (A.fish <= 0) {
    A.fish = 1.5 + fx() * 4;
    const p = toWorld(fx() * vw, fx() * vh);
    if (p && m.sdAt(p.x, p.y) > 40) { ring(p.x, p.y, 2, 22, 1.8, 0.5); setTimeout(() => ring(p.x, p.y, 2, 16, 1.4, 0.35), 280); }
  }
  updateHelp();
  tickSound(dt, L);
}

// Step the 3D view's resolution down while frames run slow, and back up when there is room.
// The flat layer and the page keep the screen's own resolution throughout.
function adapt(raw, now) {
  if (raw > 500 || document.hidden) return;   // a stall or a hidden tab says nothing
  res.acc += raw; res.n++;
  if (now - res.t < 2000) return;
  const avg = res.acc / res.n; res.acc = 0; res.n = 0; res.t = now;
  let next = res.scale;
  if (avg > SLOW_MS && res.scale > 0.6) { next = Math.max(0.6, res.scale - 0.25); res.lastDrop = now; }
  else if (avg < FAST_MS && res.scale < res.cap && now - res.lastDrop > 10000) next = Math.min(res.cap, res.scale + 0.25);
  if (next !== res.scale) { res.scale = next; resize(); }
  res.avg = avg;
}

// ---------- the flat layer on top ----------
function drawHud(t, L, dt) {
  const g = hctx;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, vw, vh);
  // the vignette is CSS; only how dark it gets changes
  const vig = (0.2 + 0.15 * L.night).toFixed(2);
  if (vig !== drawHud.vig) { drawHud.vig = vig; document.body.style.setProperty('--wm-vignette', vig); }
  // the young making up their minds about the boat: a little ring filling above each
  for (const y of m.S.young) {
    if (y.state !== 'lost' || !(y.trust > 0)) continue;
    const s = toScreen(y.x, y.y, 22), k = y.trust / TRUST_TIME;
    g.strokeStyle = 'rgba(60,50,40,0.35)'; g.lineWidth = 4; g.beginPath(); g.arc(s.x, s.y, 7, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = 'rgba(255,250,232,0.95)'; g.lineWidth = 2.6; g.beginPath(); g.arc(s.x, s.y, 7, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2); g.stroke();
  }
  // words that rise
  g.font = `20px ${FONT}`; g.textAlign = 'center'; g.lineJoin = 'round';
  for (let i = floats.length - 1; i >= 0; i--) {
    const f = floats[i]; f.age += dt;
    if (f.age > 2) { floats.splice(i, 1); continue; }
    const a = f.age < 0.2 ? f.age / 0.2 : 1 - (f.age - 0.2) / 1.8, s = toScreen(f.x, f.y, f.h + f.age * 16);
    g.globalAlpha = a; g.strokeStyle = 'rgba(50,40,30,0.7)'; g.lineWidth = 3.5; g.strokeText(f.text, s.x, s.y);
    g.fillStyle = '#fff8e6'; g.fillText(f.text, s.x, s.y);
  }
  g.globalAlpha = 1;
  if (insetsStale) { insets = hudInsets(); insetsStale = false; }
  for (const p of pointers()) edgeBadge(p, t);
  // the finger or mouse you are rowing toward
  if (pointer.down) {
    g.strokeStyle = 'rgba(255,250,235,0.7)'; g.lineWidth = 2;
    const k = (t * 1.5) % 1;
    g.beginPath(); g.ellipse(pointer.x, pointer.y, 10 + k * 14, (10 + k * 14) * 0.7, 0, 0, Math.PI * 2); g.globalAlpha = 1 - k; g.stroke(); g.globalAlpha = 1;
  }
}

// Where the arrows at the edge point: whoever is aboard to their home, the young to their
// mother, a full boat to the crate, and the last few things left on the lake.
function pointers() {
  const S = m.S, out = [], lake = m.lake;
  for (const f of S.friends) if (f.state === 'aboard') out.push({ ...lake.homes[f.kind].home, what: { friend: f.kind } });
  const kinds = new Set(S.chain.map((id) => S.young[id].kind));
  for (const k of kinds) { const mo = S.mothers[YOUNG[k].mother]; out.push({ x: mo.x, y: mo.y, what: { bird: YOUNG[k].mother } }); }
  const loose = S.litter.filter((l) => l.state === 'water');
  if (m.holdWeight() >= HOLD_CAP - 1 || (S.hold.length && !loose.length)) out.push({ ...lake.jetty.end, what: { crate: true } });
  if (loose.length && loose.length <= 3) for (const l of loose) out.push({ x: l.x, y: l.y, what: { litter: l.kind } });
  const waiting = [...S.young.filter((y) => y.state === 'lost' || y.state === 'startle').map((y) => ({ x: y.x, y: y.y, what: { bird: y.kind } })),
    ...S.friends.filter((f) => f.state === 'adrift').map((f) => ({ x: f.rx, y: f.ry, what: { friend: f.kind } })),
    ...S.tangled.filter((tg) => tg.state === 'tangled').map((tg) => ({ x: tg.x, y: tg.y, what: { bird: tg.kind } }))];
  if (waiting.length && waiting.length <= 3) out.push(...waiting);
  return out;
}
function edgeBadge(p, t) {
  const g = hctx, s = toScreen(p.x, p.y), pad = 30, { top, bottom } = insets;
  if (s.x > pad && s.x < vw - pad && s.y > top && s.y < vh - bottom) return;
  const cx = vw / 2, cy = (top + pad + vh - bottom) / 2, dx = s.x - cx, dy = s.y - cy;
  const k = Math.min((vw / 2 - pad) / Math.abs(dx || 1e-6), ((vh - bottom - top - pad) / 2) / Math.abs(dy || 1e-6));
  const x = cx + dx * k, y = cy + dy * k, a = Math.atan2(dy, dx);
  g.save();
  g.fillStyle = '#f6edd9'; g.strokeStyle = '#8a6d4a'; g.lineWidth = 1.5;
  g.translate(x, y); g.rotate(a);
  g.beginPath(); g.moveTo(31, 0); g.lineTo(18, -9); g.lineTo(18, 9); g.closePath(); g.fill(); g.stroke();
  g.restore();
  drawBadge(g, x, y, 21, p.what, t);
}

// ---------- the controls ----------
const held = (list) => list.some((k) => keys.has(k));
function controls() {
  let L = false, R = false;
  const fw = held(KEY_BOTH), left = held(KEY_LEFT), right = held(KEY_RIGHT), back = held(KEY_BACK);
  if (fw) L = R = true;
  // turning: pull the outside oar; while also going ahead, rest the inside one
  if (left && !right) { R = true; if (fw) L = false; }
  if (right && !left) { L = true; if (fw) R = false; }
  if (left && right) L = R = true;
  if (!fw && !left && !right && !back && pointer.down) {
    // row toward the finger: turn with one oar, then both; near it, only let her glide in
    const w = toWorld(pointer.x, pointer.y), b = m.S.boat;
    if (w) {
      const d = Math.hypot(w.x - b.x, w.y - b.y), err = wrapAngle(Math.atan2(w.y - b.y, w.x - b.x) - b.a);
      if (d > 36 && !(d < 170 && m.speed() > GENTLE * 0.8)) {
        if (Math.abs(err) > 0.3) { if (err > 0) L = true; else R = true; }
        else L = R = true;
      }
    }
  }
  m.row({ L, R, back });
  m.help(held(KEY_HELP) || helpHeld);
}

window.addEventListener('keydown', (e) => {
  if (!dialog.hidden) { if (e.code === 'Escape') closeDialog(); return; }
  if (!CONTROL.has(e.code)) return;
  e.preventDefault(); keys.add(e.code);
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => { keys.clear(); pointer.down = false; helpHeld = false; });
// Turning the view: hold the mouse wheel and drag, or twist two fingers on a touch screen.
// One finger (or the left button) still rows toward where it is held.
const turn = { id: null, x: 0, touches: new Map(), angle: null };
const TURN_PER_PX = 0.006;
function setYaw(a) { cam.yaw = wrapAngle(a); placeCamera(); }
function saveYaw() { camYaw.set(+cam.yaw.toFixed(3)); }
const twistAngle = () => { const [a, b] = [...turn.touches.values()]; return Math.atan2(b.y - a.y, b.x - a.x); };
canvas.addEventListener('pointerdown', (e) => {
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* fine */ }
  // the wheel held down, or the right button / a pen's barrel button, turns the view
  if ((e.pointerType === 'mouse' || e.pointerType === 'pen') && (e.button === 1 || e.button === 2)) { e.preventDefault(); turn.id = e.pointerId; turn.x = e.clientX; return; }
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  if (e.pointerType === 'touch') {
    turn.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (turn.touches.size === 2) { pointer.down = false; turn.angle = twistAngle(); return; }
    if (turn.touches.size > 2) return;
  }
  pointer.down = true; pointer.id = e.pointerId; pointer.x = e.clientX; pointer.y = e.clientY;
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerId === turn.id) { setYaw(cam.yaw - (e.clientX - turn.x) * TURN_PER_PX); turn.x = e.clientX; return; }
  if (turn.touches.has(e.pointerId)) {
    turn.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (turn.touches.size === 2 && turn.angle != null) { const a = twistAngle(); setYaw(cam.yaw - wrapAngle(a - turn.angle)); turn.angle = a; return; }
  }
  if (pointer.down && e.pointerId === pointer.id) { pointer.x = e.clientX; pointer.y = e.clientY; }
});
for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, (e) => {
  if (e.pointerId === turn.id) { turn.id = null; saveYaw(); }
  if (turn.touches.delete(e.pointerId) && turn.angle != null && turn.touches.size < 2) { turn.angle = null; saveYaw(); }
  if (e.pointerId === pointer.id) pointer.down = false;
});
// a middle click would otherwise start the browser's autoscroll
canvas.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); });
canvas.addEventListener('auxclick', (e) => { if (e.button === 1) e.preventDefault(); });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// ---------- the oars on screen ----------
// Each button holds its pad code in \`keys\` while a finger (or pen, or mouse) is on it, so
// controls() reads it exactly as it reads A, D and S; both side oars together row ahead.
// They show whenever the device has a touch screen at all, or once a finger or pen is used.
const oarPad = $('#wm-oars');
function markTouch() { if (!document.body.classList.contains('has-touch')) { document.body.classList.add('has-touch'); insetsStale = true; } }
if (matchMedia('(any-pointer: coarse)').matches) markTouch();
window.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' || e.pointerType === 'pen') markTouch(); }, { capture: true, passive: true });
for (const b of oarPad.querySelectorAll('.wm-oar')) {
  const code = b.dataset.pad, owners = new Set();
  const up = (e) => {
    if (!owners.delete(e.pointerId)) return;
    if (!owners.size) { keys.delete(code); b.classList.remove('held'); }
  };
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    try { b.setPointerCapture(e.pointerId); } catch (err) { /* fine */ }
    owners.add(e.pointerId); keys.add(code); b.classList.add('held');
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, up);
  b.addEventListener('contextmenu', (e) => e.preventDefault());
}
// the edge arrows keep clear of the folded journal at the top and the oars at the bottom
function hudInsets() {
  let top = 64, bottom = 30;
  const j = document.querySelector('.wm-journal').getBoundingClientRect();
  if (j.width > vw * 0.7) top = Math.max(top, j.bottom - 4);   // + pad below: a badge clears it
  if (document.body.classList.contains('has-touch')) {
    let t = vh;
    for (const b of oarPad.querySelectorAll('.wm-oar')) t = Math.min(t, b.getBoundingClientRect().top);
    if (t < vh) bottom = Math.max(bottom, vh - t + 26);
  }
  return { top, bottom };
}

const helpBtn = $('#wm-help');
helpBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); helpHeld = true; });
for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) helpBtn.addEventListener(ev, () => { helpHeld = false; });
function updateHelp() {
  const bird = m.nearHelp();
  helpBtn.hidden = !bird;
  if (bird) {
    helpBtn.style.setProperty('--p', bird.p.toFixed(3));
    helpBtn.querySelector('.wm-help-label').textContent = `Hold ${matchMedia('(any-pointer: coarse)').matches ? 'here' : 'E'} to untangle the ${bird.kind}`;
  }
}

// ---------- the journal ----------
const el = {
  litter: $('#wm-litter'), boat: $('#wm-boat'), duck: $('#wm-ducklings'), cyg: $('#wm-cygnets'), help: $('#wm-friends'),
  time: $('#wm-time'), hint: $('#wm-hint'), lakes: $('#wm-lakes'), sound: $('#wm-sound'),
};
let hintTimer = 0;
function hud() {
  if (!el.litter) return;
  const p = m.progress();
  el.litter.textContent = `${p.tidied} / ${p.litter}`;
  el.boat.textContent = `${p.inBoat} / ${p.cap}`;
  el.boat.parentElement.classList.toggle('full', p.inBoat >= p.cap - 1);
  el.duck.textContent = `${p.ducklings} / ${p.ducklingsOf}`;
  el.cyg.textContent = `${p.cygnets} / ${p.cygnetsOf}`;
  el.help.textContent = `${p.helped} / ${p.helpOf}`;
  for (const [node, done] of [[el.litter, p.tidied === p.litter], [el.duck, p.ducklings === p.ducklingsOf], [el.cyg, p.cygnets === p.cygnetsOf], [el.help, p.helped === p.helpOf]]) node.parentElement.classList.toggle('done', done);
  el.lakes.textContent = m.S.lakes ? `${m.S.lakes} lake${m.S.lakes > 1 ? 's' : ''} tidied before this one` : '';
  el.sound.textContent = audio.on ? '♪ Sound on' : '♪ Sound off';
}
function hint(text) {
  el.hint.textContent = text; el.hint.classList.add('show');
  clearTimeout(hintTimer); hintTimer = setTimeout(() => el.hint.classList.remove('show'), 5200);
}
function once(key, text) { if (seen.has(key)) return; seen.add(key); hint(text); }
setInterval(() => { el.time.textContent = timeName(dayPhase(m.S.clock)); }, 1000);

// ---------- dialogs ----------
const dialog = $('#wm-dialog'), dialogBody = $('#wm-dialog-body');
function openDialog(html, buttons) {
  dialogBody.innerHTML = html;
  const row = document.createElement('div'); row.className = 'wm-actions';
  for (const [label, fn, primary] of buttons) {
    const bt = document.createElement('button'); bt.type = 'button'; bt.textContent = label; if (primary) bt.className = 'primary';
    bt.addEventListener('click', () => { closeDialog(); fn && fn(); });
    row.appendChild(bt);
  }
  dialogBody.appendChild(row);
  dialog.hidden = false; keys.clear(); pointer.down = false;
  // focus without scrolling: the button sits at the foot of a long How to play, and a short
  // screen would otherwise open the dialog on its last line
  row.querySelector('button.primary, button')?.focus({ preventScroll: true });
}
function closeDialog() { dialog.hidden = true; }
dialog.addEventListener('pointerdown', (e) => { if (e.target === dialog) closeDialog(); });
function showHelp() {
  openDialog(`<h2>Willow Mere</h2>
    <p>A quiet lake that needs a little looking after. Nothing can go wrong here, so take your time.</p>
    <ul>
      <li><b>Row</b> with <kbd>W</kbd> / <kbd>↑</kbd> / <kbd>Space</kbd> (both oars), turn with <kbd>A</kbd> <kbd>D</kbd> or <kbd>←</kbd> <kbd>→</kbd>, back water with <kbd>S</kbd> / <kbd>↓</kbd>. Hold a key and the oars keep a steady stroke; press again just as they come round for a stronger one.</li>
      <li>Or <b>hold the mouse or a finger</b> on the water and the boat rows toward it.</li>
      <li>On a touch screen the <b>oars</b> sit in the bottom corners: hold the left one to come round to the left, the right one to the right, both to row ahead, and <b>Back</b> to back water.</li>
      <li><b>Turn the view</b> by dragging with the mouse wheel or right button held (or a pen's barrel button), or by twisting two fingers.</li>
      <li><b>Litter</b> goes in the boat as you pass over it. When she is full, empty her into the crate on the jetty.</li>
      <li><b>Lost ducklings and cygnets</b> are shy. Glide in slowly and wait beside them, nearly still, until they decide to trust you. Then they follow your wake, but they can't keep up if you race off. Lead them to their mothers by the reeds.</li>
      <li><b>Animals adrift</b> hop aboard if you come alongside gently. Take them home.</li>
      <li><b>Birds caught in fishing line</b>: stop beside them and hold <kbd>E</kbd> (or the button that appears) to untangle.</li>
    </ul>`, [['Off we go', () => seenHelp.set(true), true]]);
}
function showComplete() {
  const n = m.S.lakes + 1;
  openDialog(`<h2>The mere is tidy</h2>
    <p>Every piece of litter is in the crate, every duckling and cygnet is home, and the hedgehog, the field mouse and the kitten are back where they belong.</p>
    <p class="quiet">${n === 1 ? 'Your first lake.' : `That makes ${n} lakes.`} You can keep rowing here as long as you like, or find another lake that needs you.</p>`,
  [['Keep rowing', null], ['Row to a new lake', () => m.newLake(newSeed()), true]]);
}
function askNewLake() {
  openDialog(`<h2>A new lake?</h2><p>${m.S.done || m.S.cleared ? 'This one is tidy. ' : 'This lake is not finished yet, and its progress will be lost. '}A new lake has new shores, new litter and new little ones to find.</p>`,
    [['Stay here', null], ['Row to a new lake', () => m.newLake(newSeed()), true]]);
}
$('#wm-howto').addEventListener('click', showHelp);
$('#wm-new').addEventListener('click', askNewLake);
el.sound.addEventListener('click', () => { audio.toggle(); hud(); });

// ---------- sound ----------
const mtof = (n) => 440 * Math.pow(2, (n - 69) / 12);
const SCALE = [62, 64, 66, 69, 71, 74, 76, 78, 81, 83, 86];       // D major pentatonic
const CHORDS = [[50, 57, 62, 66], [47, 54, 59, 62], [43, 50, 55, 59], [45, 52, 57, 61]];
const music = { next: 0, step: 0, bar: 0, note: 4, spd: 0 };
let amb = null, birdT = 3, nightT = 1;
whenUnlocked((c) => {
  const len = c.sampleRate * 3, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
  let last = 0; for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
  const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
  const g = c.createGain(); g.gain.value = 0;
  src.connect(lp).connect(g).connect(audio.out()); src.start();
  amb = { g, lp };
});
const sfx = {
  stroke(both, back, rhythm) {
    audio.noise({ dur: 0.38, vol: both ? 0.05 : 0.035, filter: 'bandpass', freq: back ? 600 : 950, to: 360, q: 0.8 });
    audio.tone({ freq: 118, to: 96, dur: 0.16, type: 'sawtooth', vol: 0.01, delay: 0.03 });
    audio.tone({ freq: 236, to: 200, dur: 0.1, type: 'triangle', vol: 0.012, delay: 0.05 });
    audio.noise({ dur: 0.3, vol: 0.012, filter: 'highpass', freq: 2800, delay: 0.48 });
    if (rhythm) audio.tone({ freq: mtof(SCALE[5 + Math.floor(Math.random() * 5)]), dur: 2, type: 'sine', vol: 0.016, delay: 0.02 });
  },
  pickup() { audio.tone({ freq: 700, to: 1150, dur: 0.12, type: 'sine', vol: 0.03 }); audio.noise({ dur: 0.15, vol: 0.025, filter: 'bandpass', freq: 1500, q: 1.5 }); },
  drop() { audio.tone({ freq: 190, to: 150, dur: 0.12, type: 'triangle', vol: 0.045 }); audio.noise({ dur: 0.12, vol: 0.03, filter: 'lowpass', freq: 700 }); },
  bump(k) { audio.tone({ freq: 95, to: 55, dur: 0.25, type: 'sine', vol: 0.06 * k + 0.02 }); audio.noise({ dur: 0.18, vol: 0.03 * k, filter: 'lowpass', freq: 380 }); },
  peep(n) { for (let i = 0; i < n + 1; i++) audio.tone({ freq: 2700 + Math.random() * 300, to: 3300, dur: 0.06, type: 'sine', vol: 0.018, delay: i * 0.11 }); },
  quack(duck) {
    if (duck) for (let i = 0; i < 2; i++) audio.tone({ freq: 480, to: 340, dur: 0.09, type: 'square', vol: 0.016, delay: i * 0.16 });
    else audio.tone({ freq: 330, to: 270, dur: 0.24, type: 'triangle', vol: 0.03 });
  },
  plop() { audio.tone({ freq: 520, to: 150, dur: 0.13, type: 'sine', vol: 0.04 }); audio.noise({ dur: 0.1, vol: 0.02, filter: 'bandpass', freq: 900 }); },
  hop() { audio.tone({ freq: 600, to: 900, dur: 0.1, type: 'sine', vol: 0.025 }); audio.tone({ freq: 900, to: 1300, dur: 0.1, type: 'sine', vol: 0.02, delay: 0.12 }); },
  chimes(n) { for (let i = 0; i < n; i++) audio.tone({ freq: mtof(SCALE[(i * 2) % SCALE.length] + 12), dur: 2.4, type: 'sine', vol: 0.018, delay: i * 0.13 }); },
};
function tickSound(dt, L) {
  const c = amb ? audio.ctx() : null;
  if (!c || c.state !== 'running') return;
  const sp = clamp(m.speed() / TOP_SPEED, 0, 1);
  music.spd += (sp - music.spd) * Math.min(1, dt * 0.8);
  if (amb) {
    amb.g.gain.setTargetAtTime(audio.on ? 0.045 + music.spd * 0.05 : 0, c.currentTime, 0.4);
    amb.lp.frequency.setTargetAtTime(360 + music.spd * 520, c.currentTime, 0.4);
  }
  if (!audio.on) return;
  // music: a slow pentatonic wander over four chords, quicker and fuller as you row
  const eighth = 30 / (62 + 30 * music.spd);
  if (music.next < c.currentTime) music.next = c.currentTime + 0.08;
  while (music.next < c.currentTime + 0.3) {
    const when = music.next - c.currentTime, night = L.night > 0.5;
    if (music.step % 16 === 0) {
      const ch = CHORDS[music.bar % 4]; music.bar++;
      audio.tone({ freq: mtof(ch[0] - (night ? 12 : 0)), dur: 5, type: 'sine', vol: 0.03, delay: when, attack: 0.06 });
      for (const n of ch.slice(1)) audio.tone({ freq: mtof(n), dur: 5.5, type: 'triangle', vol: 0.0055, delay: when, attack: 0.9 });
    }
    const p = (music.step % 4 === 0 ? 0.3 : 0.1) + 0.45 * music.spd - (night ? 0.08 : 0);
    if (Math.random() < p) {
      music.note = clamp(music.note + Math.floor(Math.random() * 5) - 2, 0, SCALE.length - 1);
      const f = mtof(SCALE[music.note] - (night ? 12 : 0));
      audio.tone({ freq: f, dur: 1.7, type: 'triangle', vol: 0.016 + 0.01 * music.spd, delay: when, attack: 0.006 });
      audio.tone({ freq: f, dur: 1.2, type: 'sine', vol: 0.006, delay: when + eighth * 3, attack: 0.01 });
    }
    music.step++; music.next += eighth;
  }
  // birds by day, crickets and the odd owl by night
  birdT -= dt; nightT -= dt;
  if (L.night < 0.4 && birdT <= 0) {
    birdT = 4 + Math.random() * 7;
    const base = 2600 + Math.random() * 1400, n = 3 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) audio.tone({ freq: base * (1 + (i % 2) * 0.12), to: base * 1.25, dur: 0.07, type: 'sine', vol: 0.008, delay: i * 0.09 });
  }
  if (L.night > 0.5 && nightT <= 0) {
    nightT = 0.7 + Math.random() * 0.6;
    for (let i = 0; i < 3; i++) audio.tone({ freq: 4400, dur: 0.035, type: 'sine', vol: 0.004, delay: i * 0.06 });
    if (Math.random() < 0.03) { audio.tone({ freq: 400, to: 360, dur: 0.4, type: 'sine', vol: 0.02, delay: 0.1 }); audio.tone({ freq: 380, to: 330, dur: 0.6, type: 'sine', vol: 0.02, delay: 0.7 }); }
  }
}

// ---------- saving ----------
function persist() { save.save(m.S); dirty = false; }
setInterval(() => { if (dirty) persist(); }, 2000);
setInterval(persist, 20000);
window.addEventListener('pagehide', persist);
document.addEventListener('visibilitychange', () => { if (document.hidden) persist(); });

// ---------- start ----------
resize();
window.addEventListener('resize', () => { resize(); clampCam(); placeCamera(); insetsStale = true; });
requestAnimationFrame(() => setTimeout(() => {
  if (!renderer) return;
  buildArt();
  resize();
  snapCamera();
  $('#wm-loading').hidden = true;
  if (!seenHelp.get()) showHelp();
  loop.start();
}, 30));
const loop = fixedLoop({ step: (dt) => { if (!frozen) { controls(); m.step(dt); } }, render });

expose('__mere', {
  get S() { return m.S; },
  sim: m,
  get lake() { return m.lake; },
  get art() { return art; },
  scene, camera,
  get renderer() { return renderer; },
  text() { return JSON.stringify(m.progress()); },
  teleport(x, y, a) { const b = m.S.boat; b.x = x; b.y = y; if (a != null) b.a = a; b.vx = b.vy = b.w = 0; m.S.trail.length = 0; snapCamera(); },
  setClock(c) { m.S.clock = c; },
  setYaw(a) { setYaw(a); },
  get yaw() { return cam.yaw; },
  freeze(on = true) { frozen = !!on; },
  render() { lastNow = performance.now(); render(); },
  newLake(seed) { m.newLake(seed ?? newSeed()); },
  toScreen,
  toWorld,
  persist,
  get perf() { return { scale: res.scale, cap: res.cap, avgMs: res.avg, shadowRedraws: shadow.redraws, calls: renderer?.info.render.calls, tris: renderer?.info.render.triangles }; },
});
