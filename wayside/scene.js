/* Wayside: the land in three dimensions, seen from your own eyes. Built from the sim's cards,
   painted with the pixel art in sprites.js: every ground is a sixteen-pixel texture on a square
   of floor. Buildings, people and the lookout hill are low-poly models (models.js); everything
   else that stands on a card is a flat cut-out that turns to face you, as in the old
   first-person games. Walls, briar and mountain are boxes clad in their own ground. The river
   flows.
   Nothing in here changes the rules; view.js asks for a picture and gets one.

   One world unit is one tile. Card (r, c) covers x c..c+1 and z r..r+1: east is +x, and the
   rows run south as +z, the way they ran down the screen in the top-down game. */

import * as THREE from 'three';
import { CARDS, ROWS, COMPANIONS } from './sim.js';
import { createModels, hillHeight } from './models.js';

// ---------- constants ----------
const FOG_COL = 0x080a16;
const FOG_NEAR = 2.2, FOG_FAR = 8.5;     // tiles: you hold the mist off about three squares (HERO_R)
const BEHIND = 12, AHEAD = 16;           // columns kept built either side of you (the hill sees further)
const FLOW = 4;                          // the river runs this many texture pixels a second
const OFF_ROWS = 2;                      // rows of woods and grass built past each edge of the road
const MIST_TINT = 0x3a4266;              // ground you know nothing about: you see a shape, not a card
const EDGE_TINT = 0x2a3050;              // off the road: none of your business
const FULL_TILE = new Set(['flowers', 'tracks']);   // ground cover: painted into the floor, not stood up
const WATER_Y = -0.1, CHASM_Y = -1.3;
// how tall each cut-out stands, in tiles; people are a little taller than your eyes
const SIZE = {
  tree: 1.15, home: 1.1, hill: 1.15, lighthouse: 2.5, lighthousedark: 2.5, mine: 1.0, mineempty: 1.0,
  shed: 1.0, shedempty: 1.0, tent: 1.0, tentempty: 1.0, well: 0.85, shrine: 0.9, bear: 0.95, troll: 1.05,
  smith: 0.7, gate: 1.3, gateopen: 1.3, cave: 1.6, cavelit: 1.6, beehive: 0.6, beehiveempty: 0.6,
  bush: 0.6, bushpicked: 0.6, purse: 0.4, purseempty: 0.4, chest: 0.5, chestopen: 0.5, reeds: 0.75,
  mushrooms: 0.45, mushroomspicked: 0.45, stump: 0.55, stumpempty: 0.55, fire: 0.55, sign: 0.7, boat: 0.7,
};
const PERSON = 0.58;
const WALL = { wall: 1.35, gate: 1.35, thorns: 0.95, cliff: 2.3, cave: 2.3 };

const hash = (r, c, k) => {
  let h = (r * 374761393 + c * 668265263 + k * 2246822519) >>> 0;
  h = (h ^ (h >>> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

// The road, exactly as the top-down game drew it: a sandy track out to each side it joins, on a
// sixteen-pixel square at the context's origin. The minimap paints with it too.
export function paintRoad(ctx, PAL, mask) {
  ctx.fillStyle = PAL.T;
  if (mask & 1) ctx.fillRect(5, 0, 6, 8);
  if (mask & 2) ctx.fillRect(8, 5, 8, 6);
  if (mask & 4) ctx.fillRect(5, 8, 6, 8);
  if (mask & 8) ctx.fillRect(0, 5, 8, 6);
  ctx.fillRect(5, 5, 6, 6);
  ctx.fillStyle = PAL.t;
  ctx.fillRect(7, 7, 1, 1); ctx.fillRect(9, 9, 1, 1);
  if (mask & 1) ctx.fillRect(6, 2, 1, 1);
  if (mask & 4) ctx.fillRect(9, 13, 1, 1);
  if (mask & 2) ctx.fillRect(13, 6, 1, 1);
  if (mask & 8) ctx.fillRect(2, 9, 1, 1);
}

export function createScene(canvas, w, ART) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'low-power' });
  const models = createModels(ART.PAL, ART.PEOPLE);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(FOG_COL);
  scene.fog = new THREE.Fog(FOG_COL, FOG_NEAR, FOG_FAR);
  const camera = new THREE.PerspectiveCamera(76, 1, 0.05, 40);
  camera.rotation.order = 'YXZ';

  // ---------- textures and materials, each made once ----------
  const texCache = new Map(), matCache = new Map();
  function tex(key, paint, tw = 16, th = 16) {
    if (texCache.has(key)) return texCache.get(key);
    const c = document.createElement('canvas');
    c.width = tw; c.height = th;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    paint(ctx, tw, th);
    const t = new THREE.CanvasTexture(c);
    t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.colorSpace = THREE.SRGBColorSpace;
    texCache.set(key, t);
    return t;
  }
  function mat(key, make) {
    if (!matCache.has(key)) matCache.set(key, make());
    return matCache.get(key);
  }

  const drawRoad = (ctx, mask) => paintRoad(ctx, ART.PAL, mask);
  // a floor: the ground, the road over it, and anything that lies flat on it
  const flowing = new Set();               // the water textures, scrolled a pixel at a time
  function floorTex(base, mask, flat) {
    const t = tex(`f|${base}|${mask}|${flat || ''}`, (ctx) => {
      ctx.drawImage(ART.base(base), 0, 0);
      if (mask >= 0) drawRoad(ctx, mask);
      if (flat) ctx.drawImage(ART.sprite(flat), 0, 0);
    });
    if (base === 'water' && mask < 0 && !flat && !flowing.has(t)) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.needsUpdate = true;
      flowing.add(t);
    }
    return t;
  }
  function floorMat(base, mask, flat, tint) {
    return mat(`fm|${base}|${mask}|${flat || ''}|${tint || ''}`,
      () => new THREE.MeshBasicMaterial({ map: floorTex(base, mask, flat), color: tint || 0xffffff }));
  }
  // a wall face: the ground stood on end and tiled up to the height of the wall, with a sprite
  // (the gate, the cave mouth) at the foot of it
  function faceMat(base, h, sprite, sprH) {
    return mat(`wm|${base}|${h}|${sprite || ''}`, () => new THREE.MeshBasicMaterial({
      map: tex(`w|${base}|${h}|${sprite || ''}`, (ctx, W, H) => {
        for (let y = H; y > -16; y -= 16) ctx.drawImage(ART.base(base), 0, y - 16);
        if (sprite) { const s = Math.round(16 * sprH); ctx.drawImage(ART.sprite(sprite), (W - s) / 2, H - s, s, s); }
      }, 16, Math.round(16 * h)),
    }));
  }
  function spriteMat(name, ghost) {
    return mat(`s|${name}|${ghost ? 'g' : ''}`, () => new THREE.MeshBasicMaterial({
      map: tex(`s|${name}`, (ctx) => ctx.drawImage(ART.sprite(name), 0, 0)),
      alphaTest: 0.5, side: THREE.DoubleSide,
      transparent: !!ghost, opacity: ghost ? 0.55 : 1, depthWrite: !ghost,
    }));
  }

  // ---------- shared shapes ----------
  const floorGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const cutGeo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);    // stands on its bottom edge
  const boxGeo = new Map();
  const box = (h) => {
    if (!boxGeo.has(h)) boxGeo.set(h, new THREE.BoxGeometry(1, h, 1).translate(0, h / 2, 0));
    return boxGeo.get(h);
  };

  const cutouts = [];                        // every cut-out, so they can all be turned to face you
  function cutout(group, name, x, z, size, ghost) {
    const m = new THREE.Mesh(cutGeo, spriteMat(name, ghost));
    const s = (size || SIZE[name] || PERSON) * (ghost ? 0.7 : 1);
    m.scale.set(s, s, 1);
    m.position.set(x, 0, z);
    m.userData.cut = true;
    group.add(m);
    return m;
  }
  function floor(group, m, x, z, y = 0) {
    const f = new THREE.Mesh(floorGeo, m);
    f.position.set(x, y, z);
    group.add(f);
  }
  function wall(group, x, z, h, base, sprite, sprH) {
    const side = faceMat(base, h);
    const front = sprite ? faceMat(base, h, sprite, sprH) : side;
    const top = floorMat(base, -1);
    // faces: +x, -x, +y, -y, +z, -z. The road runs east-west, so the gate and the cave mouth
    // face east and west.
    const b = new THREE.Mesh(box(h), [front, front, top, top, side, side]);
    b.position.set(x, 0, z);
    group.add(b);
  }
  function lintel(group, x, z, h, base, from) {
    const side = faceMat(base, h - from);
    const top = floorMat(base, -1);
    const b = new THREE.Mesh(box(h - from), [side, side, top, top, side, side]);
    b.position.set(x, from, z);
    group.add(b);
  }

  // ---------- one square of the land ----------
  // What you take an unturned square to be: grass, unless it is part of a river, which you can
  // make out from a fair way off. Off the road it is grass and pine.
  function guessBase(cell, r, c) {
    if (cell && (CARDS[cell.id].base === 'water' || CARDS[cell.id].base === 'bridge')) return 'water';
    if (r < 0 || r >= ROWS) return hash(r, c, 7) < 0.32 ? 'woods' : 'grass';
    return 'grass';
  }

  function signature(r, c) {
    if (c < 0) return `sea|${c}`;
    const cell = w.cellAt(r, c);
    if (!cell || !cell.up) return `m|${guessBase(cell, r, c)}`;
    return `${cell.id}|${cell.used ? 1 : 0}|${w.roadMask(r, c)}`;
  }

  function buildSquare(r, c) {
    const g = new THREE.Group();
    const x = c + 0.5, z = r + 0.5;
    // the sea, west of home: a strip of sand, then water
    if (c < 0) {
      if (c === -1) floor(g, floorMat('sand', -1, null, EDGE_TINT), x, z);
      else floor(g, floorMat('water', -1, null, EDGE_TINT), x, z, WATER_Y);
      return g;
    }
    const cell = w.cellAt(r, c);
    if (r < 0 || r >= ROWS) {
      const base = guessBase(cell, r, c);
      floor(g, floorMat(base, -1, null, EDGE_TINT), x, z);
      // the woods either side of the road stand close, so the land reads as a strip
      const n = base === 'woods' ? 2 : hash(r, c, 9) < 0.35 ? 1 : 0;
      for (let i = 0; i < n; i++) cutout(g, 'tree', c + 0.2 + 0.6 * hash(r, c, 11 + i), r + 0.2 + 0.6 * hash(r, c, 13 + i), 1.1 + 0.5 * hash(r, c, 15 + i));
      return g;
    }
    if (!cell || !cell.up) {
      const base = guessBase(cell, r, c);
      floor(g, floorMat(base, -1, null, MIST_TINT), x, z, base === 'water' ? WATER_Y : 0);
      return g;
    }
    const def = CARDS[cell.id];
    const look = cell.used && def.spent ? def.spent : def;
    const base = look.base || def.base;
    const roadOk = base !== 'bridge' && base !== 'plankbridge' && base !== 'water';
    const mask = roadOk && (w.roadMask(r, c) || w.carriesRoad(cell)) ? w.roadMask(r, c) : -1;
    const spr = look.sprite;
    const id = cell.id;

    if (WALL[id] && !cell.used) {                 // still shut: a wall of its own ground
      const front = id === 'gate' ? 'gate' : id === 'cave' ? 'cave' : null;
      wall(g, x, z, WALL[id], base, front, id === 'cave' ? 1.2 : 1);
      return g;
    }
    if (WALL[id]) {                               // opened: a way through, under a lintel
      floor(g, floorMat(base, mask), x, z);
      lintel(g, x, z, WALL[id], base, id === 'gate' ? 1.0 : 1.35);
      return g;
    }
    if (id === 'chasm') { floor(g, floorMat('dark', -1), x, z, CHASM_Y); return g; }
    if (id === 'brokenbridge' && !cell.used) { floor(g, floorMat('dark', -1, 'brokenbridge'), x, z); return g; }
    floor(g, floorMat(base, mask, spr && FULL_TILE.has(spr) ? spr : null), x, z, base === 'water' ? WATER_Y : 0);
    if (spr && models.has(spr)) {
      const m = models.build(spr);
      m.position.set(x, 0, z);
      g.add(m);
    } else if (spr && !FULL_TILE.has(spr)) cutout(g, spr, x, z);
    if (id === 'lighthouse' && cell.used) {       // a lit lamp shows from a long way off
      const glow = new THREE.Sprite(glowMat);
      glow.scale.set(1.4, 1.4, 1);
      glow.position.set(x, 2.15, z);
      g.add(glow);
    }
    return g;
  }
  const glowMat = new THREE.SpriteMaterial({
    map: tex('glow', (ctx, W) => {
      const gr = ctx.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2);
      gr.addColorStop(0, 'rgba(255,236,150,0.95)'); gr.addColorStop(0.4, 'rgba(248,216,76,0.45)'); gr.addColorStop(1, 'rgba(248,216,76,0)');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, W, W);
    }, 64, 64),
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  });

  // ---------- the stars ----------
  const sky = new THREE.Group();
  {
    const n = 420, pos = new Float32Array(n * 3), rng = ART.rng(77);
    for (let i = 0; i < n; i++) {
      const a = rng() * Math.PI * 2, up = 0.08 + rng() * 0.9;
      const rr = Math.sqrt(1 - up * up);
      pos.set([Math.cos(a) * rr * 30, up * 30, Math.sin(a) * rr * 30], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    sky.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xc0c8f0, size: 1.6, sizeAttenuation: false, fog: false })));
  }
  scene.add(sky);

  // ---------- keeping the land built around you ----------
  const squares = new Map();                 // "r,c" -> { sig, group }
  const land = new THREE.Group();
  scene.add(land);
  function refresh() {
    const hc = w.S.hero.c;
    const c0 = hc - BEHIND, c1 = hc + AHEAD;
    for (const [k, sq] of squares) {
      const c = +k.split(',')[1];
      if (c < c0 || c > c1) { land.remove(sq.group); squares.delete(k); }
    }
    for (let c = Math.max(-4, c0); c <= c1; c++) for (let r = -OFF_ROWS; r < ROWS + OFF_ROWS; r++) {
      const k = `${r},${c}`, sig = signature(r, c);
      const sq = squares.get(k);
      if (sq && sq.sig === sig) continue;
      if (sq) land.remove(sq.group);
      const group = buildSquare(r, c);
      group.userData.rc = [r, c];
      land.add(group);
      squares.set(k, { sig, group });
    }
  }

  // ---------- the companion ----------
  const partner = new THREE.Group();
  scene.add(partner);
  // a little figure of blocks, like everyone else; she faces the way she walks, and you when
  // she is standing still
  let partnerLook = '', partnerBody = null;
  function setPartner(p) {
    partner.visible = !!p;
    if (!p) return;
    const key = p.look + (p.onBoat ? '+boat' : '');
    if (key !== partnerLook) {
      partner.clear();
      partnerBody = models.build(p.look);
      partnerBody.userData.person = false;     // she turns herself, below
      partner.add(partnerBody);
      if (p.onBoat) cutout(partner, 'boat', 0, 0.01, 0.8);
      partnerLook = key;
    }
    partner.position.set(p.x, 0, p.z);
    partner.userData.heading = p.moving ? p.heading : null;
    models.pose(partnerBody, p.phase, p.moving ? 1 : 0);
  }

  // ---------- marks: the square you face, the card in your hand, slipline targets ----------
  const ringTex = tex('ring', (ctx) => {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 16, 1); ctx.fillRect(0, 15, 16, 1); ctx.fillRect(0, 0, 1, 16); ctx.fillRect(15, 0, 1, 16);
  });
  const dotTex = tex('dots', (ctx) => {
    ctx.fillStyle = '#fff';
    for (let i = 1; i < 15; i += 2) { ctx.fillRect(i, 1, 1, 1); ctx.fillRect(i, 14, 1, 1); ctx.fillRect(1, i, 1, 1); ctx.fillRect(14, i, 1, 1); }
  });
  const marks = new THREE.Group();
  scene.add(marks);
  const ringMats = new Map();
  function ringMat(colour, dotted) {
    const k = colour + (dotted ? 'd' : '');
    if (!ringMats.has(k)) ringMats.set(k, new THREE.MeshBasicMaterial({ map: dotted ? dotTex : ringTex, color: colour, transparent: true, depthWrite: false, fog: false }));
    return ringMats.get(k);
  }
  const fillMat = new THREE.MeshBasicMaterial({ color: 0xf8d84c, transparent: true, opacity: 0.2, depthWrite: false, fog: false });
  // marks: [{ r, c, colour, dotted, fill, ghost: cardId }]
  function setMarks(list, t) {
    marks.clear();
    const pulse = 0.55 + 0.35 * Math.sin(t / 220);
    for (const m of list) {
      const x = m.c + 0.5, z = m.r + 0.5;
      const ring = new THREE.Mesh(floorGeo, ringMat(m.colour, m.dotted));
      ring.position.set(x, 0.015, z);
      ring.material.opacity = m.dotted ? 0.5 : pulse;
      marks.add(ring);
      if (m.fill) { const f = new THREE.Mesh(floorGeo, fillMat); f.position.set(x, 0.01, z); fillMat.opacity = 0.12 + 0.12 * pulse; marks.add(f); }
      if (m.ghost) {
        const d = CARDS[m.ghost];
        const gm = mat(`ghost|${d.base}|${d.sprite}`, () => new THREE.MeshBasicMaterial({
          map: floorTex(d.base, 0, d.sprite && FULL_TILE.has(d.sprite) ? d.sprite : null), transparent: true, opacity: 0.5, depthWrite: false,
        }));
        const f = new THREE.Mesh(floorGeo, gm);
        f.position.set(x, 0.012, z);
        marks.add(f);
        if (d.sprite && !FULL_TILE.has(d.sprite)) cutout(marks, d.sprite, x, z, null, true);
      }
    }
  }

  // ---------- each frame ----------
  function resize(width, height, pixelRatio) {
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // A phone held upright would see a slit of the world at a fixed vertical angle, so on a tall
    // screen the angle opens up until you see about seventy degrees across.
    const across = 2 * Math.atan(Math.tan((70 * Math.PI / 180) / 2) / camera.aspect) * 180 / Math.PI;
    camera.fov = Math.min(100, Math.max(76, across));
    camera.updateProjectionMatrix();
  }
  function draw(eye, t = 0) {
    camera.position.set(eye.x, eye.y, eye.z);
    const far = eye.fog || 1;                  // up on a hill the mist stands further off
    scene.fog.near = FOG_NEAR * far; scene.fog.far = FOG_FAR * far;
    const shift = Math.floor(t / 1000 * FLOW) / 16;
    for (const tx of flowing) tx.offset.y = shift;
    camera.rotation.y = -eye.yaw - Math.PI / 2;
    camera.rotation.x = eye.pitch;
    sky.position.copy(camera.position);
    // every cut-out turns about its own upright to face the way you look, and one you are
    // standing in the middle of steps aside rather than filling your eyes
    const ry = camera.rotation.y;
    // people turn to look at you, and step aside too when you stand where they stand
    const turn = (o) => {
      if (o.userData.cut) {
        o.rotation.y = ry;
        const p = o.getWorldPosition(tmp);
        o.visible = Math.hypot(p.x - eye.x, p.z - eye.z) > 0.3;
      } else if (o.userData.person) {
        const p = o.getWorldPosition(tmp);
        o.rotation.y = Math.atan2(eye.x - p.x, eye.z - p.z);
        o.visible = Math.hypot(p.x - eye.x, p.z - eye.z) > 0.3;
      }
    };
    land.traverse(turn); partner.traverse(turn); marks.traverse(turn);
    if (partner.visible) {
      const h = partner.userData.heading;
      partner.rotation.y = h != null ? h : Math.atan2(eye.x - partner.position.x, eye.z - partner.position.z);
      partner.visible = Math.hypot(partner.position.x - eye.x, partner.position.z - eye.z) > 0.3;
    }
    renderer.render(scene, camera);
  }
  const tmp = new THREE.Vector3();

  // the square under a point on the screen (-1..1 each way), or null
  const ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
  function pick(nx, ny) {
    ray.setFromCamera(new THREE.Vector2(nx, ny), camera);
    if (!ray.ray.intersectPlane(ground, hit)) return null;
    if (hit.distanceTo(camera.position) > 9) return null;
    return { r: Math.floor(hit.z), c: Math.floor(hit.x) };
  }

  // How high the ground is under a point: the lookout hill is the one rise you can walk up.
  function groundAt(x, z) {
    const r = Math.floor(z), c = Math.floor(x);
    const cell = w.cellAt(r, c);
    if (!cell || !cell.up) return 0;
    const def = CARDS[cell.id];
    const look = cell.used && def.spent ? def.spent : def;
    return look.sprite === 'hill' ? hillHeight(x - c - 0.5, z - r - 0.5) : 0;
  }

  return { refresh, draw, resize, pick, setPartner, setMarks, groundAt, renderer, camera, models, partnerLookFor: (type) => (COMPANIONS[type] || COMPANIONS.maren).sprite };
}
