/* Wizz Delivery: the town in 3D, the way the game is drawn (the painted town only under ?2d).

   The street surface is still her painting: view.js bakes the whole ground (tarmac, kerbs,
   lines, gardens, the green, the courts) into one canvas and it is laid flat as a texture.
   Everything that stands up is a model: Kenney's CC0 city and car kits (see ASSETS.md),
   with the round trees, bushes, benches and signal heads built here from boxes and balls.
   Pins, bubbles and labels are not in the scene at all: view.js paints them on the 2D
   canvas over this one, at the points project() hands back.

     createWorld3d({ host, before, sim, ... })   -> { render, project, resize, setCamera, ... }

   World units are the sim's tiles: x is the sim's x, z is the sim's y, y is up. */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { surroundings } from './outskirts.js';

// ---------- constants ----------
const MODELS = 'assets/models/';
const HOUSE_MODELS = 'abcdefghijkl'.split('').map((c) => 'city-kit-suburban/building-type-' + c);
const SHOP_MODELS = 'abcdefgh'.split('').map((c) => 'city-kit-commercial/building-' + c);
const BLOCK_MODELS = 'abcd'.split('').map((c) => 'city-kit-commercial/low-detail-building-' + c);
const TRAFFIC_MODELS = ['sedan', 'suv', 'taxi', 'van', 'hatchback-sports', 'suv-luxury', 'truck', 'sedan', 'suv', 'police']
  .map((n) => 'car-kit/' + n);
const PLAYER_MODEL = 'car-kit/sedan-sports';
const VAN_MODEL = 'car-kit/delivery';
const PINE_MODEL = 'city-kit-suburban/tree-large';
const SAPLING_MODEL = 'city-kit-suburban/tree-small';
const LAMP_MODEL = 'city-kit-roads/light-curved';

const HOUSE_FIT = 0.98;      // a house's longer side, in tiles
const SHOP_FIT = 1.08;
const CAR_SCALE = 0.2;       // the kit's cars are about 2.5 long; the sim's about half a tile
const GROUND_PPT = 64;       // pixels per tile of the baked ground
const SKY = '#bfe0ee';
const LEAF = ['#5f9a4a', '#4f8a44', '#6ba552', '#417a3f', '#7aae58'];
const BUSH = ['#4f8442', '#5d9449', '#447a3c'];
const LAMPS = { red: '#ff4b3e', amber: '#ffc93c', green: '#4be072' };
const LAMP_OFF = '#2a2c30';
const CAMERAS = ['high', 'chase'];
// The kit's houses all come with a green roof and white walls. Each house is given one of
// these instead, by repainting the kit's little palette picture: [roof, walls].
const HOUSE_COATS = [
  ['#b5583c', '#fbf3e4'], ['#5d6672', '#f6efe2'], ['#8f5b3c', '#f3e2c2'], ['#a8483a', '#e9d3b4'],
  ['#6b5a4e', '#fbf3e4'], ['#c0683f', '#f1e6d0'], ['#4f5a66', '#dfc3a4'],
];

export async function createWorld3d(o) {
  const { sim, host, before } = o;
  const { W, H, HOUSES, REST, car, traffic, geo, hash2, nearestLane, armState, NEAR_R } = sim;

  // ---------- renderer and scene ----------
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;   // r186 dropped PCFSoftShadowMap; this is the soft default now
  const gl = renderer.domElement;
  gl.className = 'gl';
  host.insertBefore(gl, before);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SKY);
  scene.fog = new THREE.Fog(SKY, 26, 62);
  const camera = new THREE.PerspectiveCamera(36, 1, 0.3, 120);

  scene.add(new THREE.HemisphereLight('#fff6e4', '#8fa27a', 1.9));
  const sun = new THREE.DirectionalLight('#fff0d6', 2.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.02;
  const SHADOW_R = 14;
  Object.assign(sun.shadow.camera, { left: -SHADOW_R, right: SHADOW_R, top: SHADOW_R, bottom: -SHADOW_R, near: 1, far: 70 });
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(sun, sun.target);
  const SUN_OFF = new THREE.Vector3(-9, 20, 11);

  // ---------- the ground ----------
  // One picture of the whole town, laid flat; a wider field of grass under it so the
  // edge of the map is not the edge of the world.
  let sur = null;   // outskirts.js, once the models are in; it paints the gardens onto the bake
  const bake = () => { const c = o.bakeGround(GROUND_PPT); if (sur) sur.paintBlocks(c.getContext('2d'), GROUND_PPT); return c; };
  const groundTex = new THREE.CanvasTexture(bake());
  groundTex.colorSpace = THREE.SRGBColorSpace;
  groundTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshLambertMaterial({ map: groundTex }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(W / 2, 0, H / 2);
  ground.receiveShadow = true;
  const field = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshLambertMaterial({ color: '#7b9c54' }));
  field.rotation.x = -Math.PI / 2;
  field.position.set(W / 2, -0.02, H / 2);
  field.receiveShadow = true;
  scene.add(ground, field);
  const rebake = () => { groundTex.image = bake(); groundTex.needsUpdate = true; };
  if (o.artSettled) o.artSettled.then(rebake);

  // ---------- models ----------
  const loader = new GLTFLoader();
  const wanted = [...new Set([...HOUSE_MODELS, ...SHOP_MODELS, ...BLOCK_MODELS, ...TRAFFIC_MODELS,
    PLAYER_MODEL, VAN_MODEL, PINE_MODEL, SAPLING_MODEL, LAMP_MODEL])];
  const models = {};
  await Promise.all(wanted.map(async (name) => {
    try {
      const g = (await loader.loadAsync(MODELS + name + '.glb')).scene;
      g.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
      g.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(g);
      models[name] = { scene: g, size: box.getSize(new THREE.Vector3()), box };
    } catch (e) { /* a missing model leaves a gap, never a crash */ }
  }));
  const have = (names) => names.filter((n) => models[n]);

  // A copy of a model's material with the palette repainted: every green becomes the
  // roof colour and every white the wall colour, light and shade kept.
  function recoat(material, roof, walls) {
    const src = material.map && material.map.image;
    if (!src) return material;
    const c = document.createElement('canvas');
    c.width = src.width; c.height = src.height;
    const g = c.getContext('2d');
    g.drawImage(src, 0, 0);
    const px = g.getImageData(0, 0, c.width, c.height), d = px.data;
    const R = new THREE.Color(roof), Wl = new THREE.Color(walls);
    const roofRGB = [R.r, R.g, R.b].map((v) => Math.pow(v, 1 / 2.2) * 255);
    const wallRGB = [Wl.r, Wl.g, Wl.b].map((v) => Math.pow(v, 1 / 2.2) * 255);
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], gr = d[i + 1], b = d[i + 2], hi = Math.max(r, gr, b), lo = Math.min(r, gr, b);
      if (gr > r * 1.25 && gr > b * 1.12) {
        const k = Math.min(1.25, hi / 190);
        d[i] = Math.min(255, roofRGB[0] * k); d[i + 1] = Math.min(255, roofRGB[1] * k); d[i + 2] = Math.min(255, roofRGB[2] * k);
      } else if (lo > 185 && hi - lo < 46) {
        const k = hi / 255;
        d[i] = wallRGB[0] * k; d[i + 1] = wallRGB[1] * k; d[i + 2] = wallRGB[2] * k;
      }
    }
    g.putImageData(px, 0, 0);
    const map = material.map.clone();
    map.image = c; map.needsUpdate = true;
    const out = material.clone();
    out.map = map;
    return out;
  }
  const coats = new Map();
  function coatOf(material, i) {
    const key = material.uuid + ':' + i;
    if (!coats.has(key)) coats.set(key, recoat(material, HOUSE_COATS[i][0], HOUSE_COATS[i][1]));
    return coats.get(key);
  }

  // Many copies of one model as instanced meshes: one draw call per part of the model,
  // however many houses wear it.
  function instances(name, mats, coat) {
    const model = models[name];
    if (!model || !mats.length) return;
    model.scene.traverse((m) => {
      if (!m.isMesh) return;
      const inst = new THREE.InstancedMesh(m.geometry, coat === undefined ? m.material : coatOf(m.material, coat), mats.length);
      const tmp = new THREE.Matrix4();
      mats.forEach((mat, i) => inst.setMatrixAt(i, tmp.multiplyMatrices(mat, m.matrixWorld)));
      inst.castShadow = true; inst.receiveShadow = true;
      inst.frustumCulled = false;
      scene.add(inst);
    });
  }
  // One copy of a model as plain meshes. A house is only drawn while it is in view, which
  // an instanced town never is: instancing drew all 246 houses every frame.
  function stand(name, mat, coat) {
    const model = models[name];
    if (!model) return;
    const tmp = new THREE.Matrix4();
    model.scene.traverse((m) => {
      if (!m.isMesh) return;
      const mesh = new THREE.Mesh(m.geometry, coat === undefined ? m.material : coatOf(m.material, coat));
      mesh.matrixAutoUpdate = false;
      mesh.matrix.copy(tmp.multiplyMatrices(mat, m.matrixWorld));
      mesh.castShadow = true; mesh.receiveShadow = true;
      scene.add(mesh);
    });
  }
  const place = (x, y, z, rotY, sx, sy, sz) => new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY),
    new THREE.Vector3(sx, sy === undefined ? sx : sy, sz === undefined ? sx : sz));

  // Which way a kerbside building looks: at the nearest lane, squared to the quarter turn
  // unless its street really does run at a slant.
  function facing(cx, cz) {
    const s = geo && nearestLane(cx, cz);
    if (!s) return 0;
    let a = Math.atan2(s.x - cx, s.y - cz);
    const q = Math.round(a / (Math.PI / 2)) * (Math.PI / 2);
    if (Math.abs(a - q) < 0.3) a = q;
    return a;
  }

  // ---------- houses and restaurants ----------
  const roofOf = new Map();        // 'x,y' -> how high that building stands, for the pins
  {
    const houseNames = have(HOUSE_MODELS);
    for (const h of HOUSES) {
      if (!houseNames.length || sim.restaurantAt(h.x, h.y)) continue;
      const name = houseNames[Math.floor(hash2(h.x + 31, h.y + 19) * houseNames.length) % houseNames.length];
      const m = models[name], s = HOUSE_FIT / Math.max(m.size.x, m.size.z);
      const k = o.kerbInfo(h.x, h.y), cx = h.x + 0.5 + k.ox, cz = h.y + 0.5 + k.oy;
      const coat = Math.floor(hash2(h.x * 7 + 3, h.y * 13 + 5) * HOUSE_COATS.length) % HOUSE_COATS.length;
      stand(name, place(cx, 0, cz, facing(cx, cz), s), coat);
      roofOf.set(h.x + ',' + h.y, m.size.y * s);
    }

    const shopNames = have(SHOP_MODELS);
    REST.forEach((r, i) => {
      if (!shopNames.length) return;
      const name = shopNames[i % shopNames.length], m = models[name];
      const s = SHOP_FIT / Math.max(m.size.x, m.size.z);
      const k = o.kerbInfo(r.x, r.y), cx = r.x + 0.5 + k.ox, cz = r.y + 0.5 + k.oy;
      const a = facing(cx, cz);
      stand(name, place(cx, 0, cz, a, s));
      roofOf.set(r.x + ',' + r.y, m.size.y * s);
      // a band in the restaurant's own colour over the door, so the eight read apart
      const band = new THREE.Mesh(new THREE.BoxGeometry(m.size.x * s * 0.92, 0.1, 0.06),
        new THREE.MeshLambertMaterial({ color: r.roof }));
      band.position.set(cx + Math.sin(a) * (m.size.z * s / 2 + 0.02), 0.5, cz + Math.cos(a) * (m.size.z * s / 2 + 0.02));
      band.rotation.y = a;
      band.castShadow = true;
      scene.add(band);
    });

    // loose blocks of an edited level: stretched over whatever footprint they were given
    const blockNames = have(BLOCK_MODELS);
    for (const lot of o.lots.values()) {
      if (!blockNames.length) break;
      const name = blockNames[Math.floor(hash2(lot.fx + 9, lot.fy + 9) * blockNames.length) % blockNames.length];
      const m = models[name], sx = (lot.fw - 0.08) / m.size.x, sz = (lot.fh - 0.08) / m.size.z;
      stand(name, place(lot.fx + lot.fw / 2, 0, lot.fy + lot.fh / 2, 0, sx, Math.min(sx, sz) * 0.9, sz));
    }
  }

  // ---------- trees and bushes ----------
  {
    const round = [], pines = [], saplings = [], bushes = [];
    for (const [k, p] of o.props) {
      const [x, y] = k.split(',').map(Number);
      const n = hash2(x * 3, y * 5), cx = x + 0.5 + (n - 0.5) * 0.3, cz = y + 0.5 + (hash2(y, x) - 0.5) * 0.3;
      if (p.kind === 'bush') bushes.push([cx, cz, n]);
      else if (p.name.startsWith('pine')) pines.push([cx, cz, n]);
      else if (p.name.startsWith('young')) saplings.push([cx, cz, n]);
      else round.push([cx, cz, n]);
    }
    // the planted middle of each roundabout
    for (const [rx, ry] of sim.activeMap.roundabouts || []) round.push([rx + 0.5, ry + 0.5, 0.9]);

    if (models[PINE_MODEL]) instances(PINE_MODEL, pines.map(([x, z, n]) => place(x, 0, z, n * 6, 1.15 + n * 0.35)));
    else round.push(...pines);
    if (models[SAPLING_MODEL]) instances(SAPLING_MODEL, saplings.map(([x, z, n]) => place(x, 0, z, n * 6, 1.2 + n * 0.3)));
    else round.push(...saplings);

    const flat = (colour) => new THREE.MeshLambertMaterial({ color: colour, flatShading: true });
    const colour = new THREE.Color();
    if (round.length) {
      const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.065, 0.5, 6), flat('#7a5636'), round.length);
      const crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.36, 1), flat('#ffffff'), round.length);
      const tops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.24, 1), flat('#ffffff'), round.length);
      round.forEach(([x, z, n], i) => {
        const s = 0.85 + n * 0.45;
        trunks.setMatrixAt(i, place(x, 0.25 * s, z, 0, s));
        crowns.setMatrixAt(i, place(x, 0.68 * s, z, n * 9, s, s * 0.92, s));
        tops.setMatrixAt(i, place(x + 0.08 * s, 0.98 * s, z - 0.05 * s, n * 5, s));
        crowns.setColorAt(i, colour.set(LEAF[Math.floor(n * 97) % LEAF.length]));
        tops.setColorAt(i, colour.set(LEAF[Math.floor(n * 53 + 2) % LEAF.length]));
      });
      for (const m of [trunks, crowns, tops]) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; scene.add(m); }
    }
    if (bushes.length) {
      const balls = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.2, 1), flat('#ffffff'), bushes.length * 2);
      bushes.forEach(([x, z, n], i) => {
        balls.setMatrixAt(i * 2, place(x - 0.07, 0.12, z, n * 7, 1, 0.8, 1));
        balls.setMatrixAt(i * 2 + 1, place(x + 0.12, 0.1, z + 0.06, n * 3, 0.75, 0.62, 0.75));
        balls.setColorAt(i * 2, colour.set(BUSH[Math.floor(n * 31) % BUSH.length]));
        balls.setColorAt(i * 2 + 1, colour.set(BUSH[Math.floor(n * 71 + 1) % BUSH.length]));
      });
      balls.castShadow = true; balls.receiveShadow = true; balls.frustumCulled = false;
      scene.add(balls);
    }
  }

  // ---------- the blocks' gardens, and the country past the map ----------
  sur = surroundings({ sim, scene, models, have, place, stand, houseModels: HOUSE_MODELS, coats: HOUSE_COATS.length, leaf: LEAF });
  sur.fillBlocks(o.props);
  sur.buildCountry();
  sur.flush();
  rebake();

  // ---------- street furniture ----------
  const lambert = (colour) => new THREE.MeshLambertMaterial({ color: colour });
  if (geo) {
    for (const [bx, by, a] of geo.benches || []) {
      const bench = new THREE.Group();
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.05, 0.2), lambert('#8a6a44'));
      seat.position.y = 0.15;
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.2, 0.04), lambert('#6f5335'));
      back.position.set(0, 0.25, -0.1);
      const legs = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.14, 0.14), lambert('#4c4a48'));
      legs.position.y = 0.07;
      bench.add(seat, back, legs);
      bench.position.set(bx, 0, by); bench.rotation.y = -a;
      bench.traverse((m) => { m.castShadow = true; });
      scene.add(bench);
    }
    if (geo.van && models[VAN_MODEL]) {
      const van = models[VAN_MODEL].scene.clone();
      van.scale.setScalar(CAR_SCALE * 1.15);
      van.position.set(geo.van.x, 0, geo.van.y); van.rotation.y = Math.PI - geo.van.h;
      scene.add(van);
    }
  }
  // ---------- the grounds ----------
  // Her painted grounds have their swings, crops, net and memorial drawn on; here the
  // floor is flat paint (view.js drawFeatureFloors) and these stand on it as models.
  if (geo) {
    const shadowed = (m) => { m.traverse((c) => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } }); scene.add(m); return m; };
    const box = (w, h, d, colour, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lambert(colour)); m.position.set(x, y, z); return m; };
    const rod = (len, r, colour) => new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 6), lambert(colour));
    for (const f of geo.features || []) {
      const kind = f.art.replace(/^ground\//, ''), cx = f.x + f.w / 2, cz = f.y + f.h / 2;
      if (kind === 'tennis') {
        const m = Math.min(f.w, f.h) * 0.12, len = f.h - m * 2 + 0.3;
        const g = new THREE.Group();
        g.add(box(0.03, 0.22, len, '#f4f2ea', 0, 0.2, 0));
        const net = box(0.02, 0.18, len, '#2a2d30', 0, 0.1, 0);
        net.material.transparent = true; net.material.opacity = 0.75;
        g.add(net);
        for (const s of [-1, 1]) { const p = rod(0.34, 0.03, '#3a4a3a'); p.position.set(0, 0.17, s * len / 2); g.add(p); }
        g.position.set(cx, 0, cz);
        shadowed(g);
      } else if (kind === 'allotment') {
        const rows = Math.max(3, Math.round(f.w / 0.62)), per = Math.max(3, Math.floor((f.h - 0.4) / 0.42));
        const kinds = [['#5e9a3c', 0.15, 1], ['#e07b2c', 0.07, 0.6], ['#7cb84a', 0.09, 1.6], ['#c8392f', 0.08, 1]];
        const ball = new THREE.IcosahedronGeometry(1, 1);
        const crops = new THREE.InstancedMesh(ball, new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true }), rows * per);
        const c = new THREE.Color();
        let i = 0;
        for (let r = 0; r < rows; r++) {
          const [col, rad, tall] = kinds[Math.floor(hash2(r + 3, f.x) * kinds.length)];
          for (let k = 0; k < per; k++, i++) {
            const x = f.x + (r + 0.5) * f.w / rows, z = f.y + 0.3 + (k + 0.5) * (f.h - 0.6) / per;
            crops.setMatrixAt(i, place(x, rad * tall, z, hash2(r, k) * 6, rad, rad * tall, rad));
            crops.setColorAt(i, c.set(col));
          }
        }
        crops.castShadow = true; crops.receiveShadow = true;
        scene.add(crops);
        // a shed in the corner
        const shed = new THREE.Group();
        shed.add(box(0.6, 0.45, 0.45, '#7d5b3c', 0, 0.225, 0));
        const roof = box(0.7, 0.05, 0.55, '#4b4f55', 0, 0.48, 0); roof.rotation.z = 0.12; shed.add(roof);
        shed.position.set(f.x + f.w - 0.4, 0, f.y + f.h + 0.35 < H ? f.y + 0.3 : f.y + f.h - 0.3);
        shadowed(shed);
      } else if (kind === 'playground') {
        const metal = '#3f6fb8';
        // swings: an A-frame each end, a bar, two seats on chains
        const sw = new THREE.Group();
        for (const s of [-0.45, 0.45]) for (const t of [-1, 1]) {
          const leg = rod(0.68, 0.025, metal); leg.position.set(s, 0.32, t * 0.14); leg.rotation.x = t * 0.42; sw.add(leg);
        }
        const bar = rod(0.95, 0.025, metal); bar.rotation.z = Math.PI / 2; bar.position.y = 0.62; sw.add(bar);
        for (const s of [-0.2, 0.2]) {
          for (const t of [-0.05, 0.05]) { const ch = rod(0.44, 0.008, '#555'); ch.position.set(s + t, 0.4, 0); sw.add(ch); }
          sw.add(box(0.16, 0.025, 0.08, '#d24a3a', s, 0.18, 0));
        }
        sw.position.set(f.x + f.w * 0.27, 0, f.y + f.h * 0.3);
        shadowed(sw);
        // slide: a ladder tower and a chute down to the sand
        const sl = new THREE.Group();
        sl.add(box(0.3, 0.06, 0.3, '#e0682f', 0, 0.55, 0));
        for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) { const p = rod(0.55, 0.02, metal); p.position.set(a * 0.13, 0.275, b * 0.13); sl.add(p); }
        const chute = box(0.24, 0.03, 0.85, '#7fa8d8', 0, 0.3, 0.52); chute.rotation.x = 0.62; sl.add(chute);
        sl.position.set(f.x + f.w * 0.72, 0, f.y + f.h * 0.25);
        shadowed(sl);
        // two roundabouts
        [[0.28, 0.72, '#2f63c4'], [0.72, 0.72, '#e0682f']].forEach(([u, v, col], n) => {
          const rg = new THREE.Group();
          const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 16), lambert(col)); disc.position.y = 0.08; rg.add(disc);
          const post = rod(0.3, 0.02, '#ddd'); post.position.y = 0.22; rg.add(post);
          for (let k = 0; k < 4; k++) { const h = rod(0.3, 0.012, '#ddd'); h.rotation.z = Math.PI / 2; h.rotation.y = k * Math.PI / 4; h.position.y = 0.3; rg.add(h); }
          rg.position.set(f.x + f.w * u, 0, f.y + f.h * v); rg.rotation.y = n;
          shadowed(rg);
        });
      } else {
        // the green's war memorial: steps, a plinth and a cross
        const g = new THREE.Group();
        const stone = '#c9c4b8';
        g.add(box(0.7, 0.06, 0.7, '#b0ab9f', 0, 0.03, 0), box(0.5, 0.06, 0.5, stone, 0, 0.09, 0), box(0.26, 0.4, 0.26, stone, 0, 0.32, 0));
        g.add(box(0.07, 0.5, 0.07, stone, 0, 0.76, 0), box(0.26, 0.07, 0.07, stone, 0, 0.86, 0));
        g.position.set(cx, 0, cz);
        shadowed(g);
      }
    }
  }
  // street lamps along the main roads, on the pavement, leaning over the lane
  if (geo && models[LAMP_MODEL]) {
    const mats = [];
    for (const r of geo.curves) {
      if (r.minor || r.w < 1.9) continue;
      let run = 2.5, side = 1;
      for (let i = 1; i < r.line.length; i++) {
        const a = r.line[i - 1], b = r.line[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
        run += d;
        if (run < 5) continue;
        run = 0; side = -side;
        const tx = (b[0] - a[0]) / (d || 1), ty = (b[1] - a[1]) / (d || 1);
        const off = (r.w / 2 + 0.2) * side, px = b[0] - ty * off, pz = b[1] + tx * off;
        if (px < 0.5 || pz < 0.5 || px > W - 0.5 || pz > H - 0.5) continue;
        if (nearLaneOther(px, pz, r)) continue;
        // the kit's lamp reaches towards -z; turn that to point back at the road
        mats.push(place(px, 0, pz, Math.atan2(ty * side, -tx * side) + Math.PI / 2, 1.5));
      }
    }
    instances(LAMP_MODEL, mats);
  }
  // true where a lamp would stand in the middle of another road's carriageway
  function nearLaneOther(px, pz, own) {
    for (const r of geo.curves) {
      if (r === own) continue;
      for (const p of r.line) if (Math.hypot(p[0] - px, p[1] - pz) < r.w / 2 + 0.1) return true;
    }
    for (const [rx, ry] of sim.activeMap.roundabouts || []) if (Math.hypot(rx + 0.5 - px, ry + 0.5 - pz) < 2.4) return true;
    return false;
  }

  // ---------- signals ----------
  // One head per approach on its post, lamps facing the traffic it stops.
  const signals = [];
  {
    const poleGeo = new THREE.CylinderGeometry(0.03, 0.035, 0.75, 6);
    const headGeo = new THREE.BoxGeometry(0.16, 0.42, 0.12);
    const lampGeo = new THREE.SphereGeometry(0.05, 10, 8);
    const dark = lambert('#33353a');
    for (const j of sim.junctions) for (const arm of j.arms) {
      const g = new THREE.Group();
      const pole = new THREE.Mesh(poleGeo, dark); pole.position.y = 0.375;
      const head = new THREE.Mesh(headGeo, lambert('#25262a')); head.position.y = 0.92;
      g.add(pole, head);
      const lamps = {};
      [['red', 1.05], ['amber', 0.92], ['green', 0.79]].forEach(([name, y]) => {
        const lamp = new THREE.Mesh(lampGeo, new THREE.MeshBasicMaterial({ color: LAMP_OFF }));
        lamp.position.set(0, y, 0.06);
        lamps[name] = lamp; g.add(lamp);
      });
      g.position.set(arm.postX, 0, arm.postY);
      g.rotation.y = Math.atan2(-arm.ux, -arm.uy);     // +z (the lamps) towards the cars coming in
      g.traverse((m) => { if (m !== lamps.red && m !== lamps.amber && m !== lamps.green) m.castShadow = true; });
      scene.add(g);
      signals.push({ j, arm, lamps, state: '' });
    }
  }

  // ---------- vehicles ----------
  function makeCar(name, scale) {
    const m = models[name];
    const g = new THREE.Group();
    if (m) {
      const body = m.scene.clone();
      body.scale.setScalar(scale);
      g.add(body);
      g.userData.wheels = [];
      g.userData.front = [];
      body.traverse((n) => {
        if (!n.name || !n.name.startsWith('wheel')) return;
        g.userData.wheels.push(n);
        // steer about the car's up before rolling about the axle
        if (n.name.startsWith('wheel-front')) { n.rotation.order = 'YXZ'; g.userData.front.push(n); }
      });
      g.userData.body = body;
    } else {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.48), lambert('#c8483a'));
      body.position.y = 0.11; body.castShadow = true;
      g.add(body);
    }
    return g;
  }
  const turnWheels = (g, dist) => { for (const w of g.userData.wheels || []) w.rotation.x += dist / (0.3 * CAR_SCALE); };

  const player = makeCar(PLAYER_MODEL, CAR_SCALE * 1.05);
  {
    // the courier's topbox: the one thing that says this car is working
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.1, 0.15), lambert('#f0a83c'));
    box.position.set(0, (models[PLAYER_MODEL] ? models[PLAYER_MODEL].size.y * CAR_SCALE * 1.05 : 0.2) + 0.03, -0.06);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.025, 0.16), lambert('#fff6dd'));
    lid.position.set(0, box.position.y + 0.06, -0.06);
    box.castShadow = true;
    player.add(box, lid);
  }
  scene.add(player);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.44, 40),
    new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2;
  scene.add(ring);
  const zone = new THREE.Mesh(new THREE.RingGeometry(NEAR_R - 0.04, NEAR_R, 72),
    new THREE.MeshBasicMaterial({ color: '#e08a35', transparent: true, opacity: 0.5, depthWrite: false }));
  zone.rotation.x = -Math.PI / 2;
  zone.visible = false;
  scene.add(zone);

  const trafficNames = have(TRAFFIC_MODELS);
  const fleet = new Map();       // traffic id -> its model
  function trafficModel(t) {
    let g = fleet.get(t.id);
    if (!g) {
      const name = trafficNames.length
        ? trafficNames[Math.floor(hash2(t.id + 11, t.id * 7 + 3) * trafficNames.length) % trafficNames.length] : '';
      g = makeCar(name, CAR_SCALE);
      scene.add(g);
      fleet.set(t.id, g);
    }
    return g;
  }

  // ---------- the route ----------
  // A ribbon just over the tarmac, rebuilt each frame from the line view.js already works out.
  const ROUTE_MAX = 1200;
  const routeGeo = new THREE.BufferGeometry();
  const routePos = new Float32Array(ROUTE_MAX * 2 * 3);
  routeGeo.setAttribute('position', new THREE.BufferAttribute(routePos, 3));
  {
    const idx = [];
    for (let i = 0; i < ROUTE_MAX - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    routeGeo.setIndex(idx);
  }
  const routeMesh = new THREE.Mesh(routeGeo, new THREE.MeshBasicMaterial({
    color: '#f8ce56', transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide }));
  routeMesh.frustumCulled = false;
  routeMesh.renderOrder = 2;
  scene.add(routeMesh);
  function chaikin(line) {
    const out = [line[0]];
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i], b = line[i + 1];
      out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    out.push(line[line.length - 1]);
    return out;
  }
  function layRoute(line) {
    if (!line || line.length < 2) { routeMesh.visible = false; return; }
    // cut every corner back to within a tile of itself first, so a long leg stays straight
    const pts = [line[0]];
    for (let i = 1; i < line.length - 1; i++) {
      const a = line[i - 1], b = line[i], c = line[i + 1];
      const la = Math.hypot(b[0] - a[0], b[1] - a[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]);
      const ra = Math.min(1.1, la / 2) / (la || 1), rc = Math.min(1.1, lc / 2) / (lc || 1);
      pts.push([b[0] + (a[0] - b[0]) * ra, b[1] + (a[1] - b[1]) * ra], b, [b[0] + (c[0] - b[0]) * rc, b[1] + (c[1] - b[1]) * rc]);
    }
    pts.push(line[line.length - 1]);
    let smooth = chaikin(chaikin(pts));
    if (smooth.length > ROUTE_MAX) smooth = smooth.slice(0, ROUTE_MAX);
    const half = 0.075;
    for (let i = 0; i < smooth.length; i++) {
      const a = smooth[Math.max(0, i - 1)], b = smooth[Math.min(smooth.length - 1, i + 1)];
      const tx = b[0] - a[0], ty = b[1] - a[1], m = Math.hypot(tx, ty) || 1;
      const nx = -ty / m * half, nz = tx / m * half, p = smooth[i];
      routePos.set([p[0] + nx, 0.03, p[1] + nz, p[0] - nx, 0.03, p[1] - nz], i * 6);
    }
    routeGeo.attributes.position.needsUpdate = true;
    routeGeo.setDrawRange(0, (smooth.length - 1) * 6);
    routeMesh.visible = true;
  }

  // ---------- camera ----------
  let mode = CAMERAS.includes(o.camera) ? o.camera : 'high';
  let chaseH = car.h, first = true;
  const eye = new THREE.Vector3(), look = new THREE.Vector3(), wantEye = new THREE.Vector3(), wantLook = new THREE.Vector3();
  function aim(dt, focus) {
    const tall = camera.aspect < 0.9 ? 1.3 : 1;      // a phone held upright stands further back
    if (mode === 'chase') {
      let d = car.h - chaseH;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      chaseH += d * (1 - Math.exp(-3.2 * dt));
      const fx = Math.sin(chaseH), fz = -Math.cos(chaseH);
      wantEye.set(car.x - fx * 3.6 * tall, 3.0 * tall, car.y - fz * 3.6 * tall);
      wantLook.set(car.x + fx * 2.2, 0.2, car.y + fz * 2.2);
    } else {
      chaseH = car.h;
      wantEye.set(focus.x, 12.5 * tall, focus.y + 8.2 * tall);
      wantLook.set(focus.x, 0, focus.y - 0.6);
    }
    const k = first ? 1 : 1 - Math.exp(-(mode === 'chase' ? 9 : 14) * dt);
    eye.lerp(wantEye, k); look.lerp(wantLook, k);
    first = false;
    camera.position.copy(eye);
    camera.lookAt(look);
    camera.updateMatrixWorld();
  }

  function resize() {
    const r = host.getBoundingClientRect();
    const w = Math.max(240, Math.floor(r.width)), h = Math.max(240, Math.floor(r.height));
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = mode === 'chase' ? 50 : 36;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  // ---------- the frame ----------
  const lastAt = { x: car.x, y: car.y };
  function render(dt, focus, now) {
    // the player
    player.position.set(car.x, 0, car.y);
    player.rotation.y = Math.PI - car.h;
    turnWheels(player, Math.hypot(car.x - lastAt.x, car.y - lastAt.y) * Math.sign(car.v || 1));
    // the front wheels show the steering, and the body leans out of a turn a little
    for (const w of player.userData.front || []) w.rotation.y = -(car.steer || 0) * 0.5;
    if (player.userData.body) {
      const lean = Math.max(-0.07, Math.min(0.07, -(car.steer || 0) * car.v * 0.05));
      player.userData.body.rotation.z += (lean - player.userData.body.rotation.z) * Math.min(1, dt * 8);
    }
    lastAt.x = car.x; lastAt.y = car.y;
    ring.position.set(car.x, 0.035, car.y);
    ring.scale.setScalar(1 + Math.sin(now / 420) * 0.04);
    const nr = sim.nearestRestaurant();
    zone.visible = !!nr;
    if (nr) zone.position.set(nr.x + 0.5, 0.032, nr.y + 0.5);

    // the traffic
    const seen = new Set();
    for (const t of traffic) {
      const g = trafficModel(t);
      seen.add(t.id);
      const moved = Math.hypot(t.x - g.position.x, t.y - g.position.z);
      if (moved < 1) turnWheels(g, moved);
      g.position.set(t.x, 0, t.y);
      g.rotation.y = Math.PI - t.heading;
    }
    for (const [id, g] of fleet) if (!seen.has(id)) { scene.remove(g); fleet.delete(id); }

    for (const s of signals) {
      const state = armState(s.j, s.arm);
      if (state === s.state) continue;
      s.state = state;
      for (const name in s.lamps) s.lamps[name].material.color.set(name === state ? LAMPS[name] : LAMP_OFF);
    }

    layRoute(o.routeLine());
    aim(dt, focus);
    sun.target.position.set(look.x, 0, look.z);
    sun.position.copy(sun.target.position).add(SUN_OFF);
    renderer.render(scene, camera);
  }

  // Where a point of the world lands on the canvas, in CSS pixels, and how many pixels a
  // tile is at that depth: what view.js needs to paint a pin there.
  const v = new THREE.Vector3(), v2 = new THREE.Vector3();
  function project(x, height, y) {
    const w = gl.clientWidth, h = gl.clientHeight;
    v.set(x, height, y).project(camera);
    v2.set(x, height + 1, y).project(camera);
    return {
      x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h,
      px: Math.hypot((v2.x - v.x) * 0.5 * w, (v2.y - v.y) * 0.5 * h),
      ok: v.z > -1 && v.z < 1 && Math.abs(v.x) < 1.3 && Math.abs(v.y) < 1.4,
    };
  }

  return {
    render, project, resize, rebake,
    roofAt: (x, y) => roofOf.get(x + ',' + y) || 0.6,
    get camera() { return mode; },
    setCamera(next) { mode = CAMERAS.includes(next) ? next : 'high'; first = true; resize(); return mode; },
    nextCamera() { return this.setCamera(CAMERAS[(CAMERAS.indexOf(mode) + 1) % CAMERAS.length]); },
    three: { scene, camera, renderer, models },
  };
}
