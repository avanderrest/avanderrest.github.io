/* Toy Racers: the models, every one built in code from three.js primitives (no image files
   but her prop sprites, which view3d.js stands up as stacks).

     makeCar(colour)          -> { group, body, wheels, front, flame }   one toy car
     makeGantry(span, start)  -> { group, lamps }                        the steel arch over the track
     makeBauble(r, colour)    -> Group                                   a glass bauble

   Model space: x is forward along the car (or along the track), y is up, z across. */
import * as THREE from 'three';

// ---------- constants ----------
const CAR = { len: 46, wid: 26, ride: 3.2, deck: 9, wheelR: 6.2, wheelW: 5.5 };
const GLASS = '#2a3442';
const TYRE = '#26272b';
const HUB = '#d8dce2';
const STEEL = '#c9ced6';
const STEEL_DARK = '#5a6068';

const mats = new Map();
// one material per colour and kind, shared by every car that wants it
function mat(col, o = {}) {
  const key = col + JSON.stringify(o);
  if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial(Object.assign({ color: col, roughness: 0.42, metalness: 0 }, o)));
  return mats.get(key);
}

// A rounded rectangle in plan, extruded upward with soft edges.
function slab(len, wid, h, r, bevel) {
  const s = new THREE.Shape();
  const x0 = -len / 2, y0 = -wid / 2;
  s.moveTo(x0 + r, y0);
  s.lineTo(x0 + len - r, y0);
  s.quadraticCurveTo(x0 + len, y0, x0 + len, y0 + r);
  s.lineTo(x0 + len, y0 + wid - r);
  s.quadraticCurveTo(x0 + len, y0 + wid, x0 + len - r, y0 + wid);
  s.lineTo(x0 + r, y0 + wid);
  s.quadraticCurveTo(x0, y0 + wid, x0, y0 + wid - r);
  s.lineTo(x0, y0 + r);
  s.quadraticCurveTo(x0, y0, x0 + r, y0);
  const b = bevel || 0;
  const g = new THREE.ExtrudeGeometry(s, {
    depth: Math.max(0.1, h - b * 2), bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelSegments: 3, curveSegments: 6,
  });
  g.rotateX(-Math.PI / 2);   // the extrusion now runs up
  g.translate(0, b, 0);
  return g;
}

function mesh(geo, material, shadow = true) {
  const m = new THREE.Mesh(geo, material);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}

// ---------- the car ----------
export function makeCar(c) {
  const group = new THREE.Group();     // placed and turned by the view
  const body = new THREE.Group();      // rolls and pitches inside it
  group.add(body);
  const paint = mat(c.body, { roughness: 0.28 });
  const dark = mat(c.dark, { roughness: 0.5 });
  const light = mat(c.light, { roughness: 0.3 });

  // the tub: a chunky toy chassis with soft edges
  const tub = mesh(slab(CAR.len, CAR.wid - 4, CAR.deck - CAR.ride, 6, 2), paint);
  tub.position.y = CAR.ride;
  body.add(tub);
  // a dark sill under it, so it reads as sitting on its wheels
  const sill = mesh(slab(CAR.len - 6, CAR.wid - 7, 2.4, 4, 0), dark);
  sill.position.y = CAR.ride - 1.2;
  body.add(sill);
  // the cabin: glass all round, a painted roof on top
  const cab = mesh(slab(19, CAR.wid - 9, 6.5, 5, 1.2), mat(GLASS, { roughness: 0.12, metalness: 0.2 }));
  cab.position.set(-3, CAR.deck - 0.5, 0);
  body.add(cab);
  const roof = mesh(slab(15, CAR.wid - 11, 1.6, 4, 0.6), paint);
  roof.position.set(-4, CAR.deck + 5.8, 0);
  body.add(roof);
  // a racing stripe down the bonnet and the roof
  const stripe = mesh(new THREE.BoxGeometry(14, 0.5, 4.2), light, false);
  stripe.position.set(14, CAR.deck + 0.2, 0);
  body.add(stripe);
  const stripe2 = stripe.clone();
  stripe2.scale.set(0.8, 1, 1);
  stripe2.position.set(-4, CAR.deck + 7.5, 0);
  body.add(stripe2);
  // a spoiler on two little struts
  const wing = mesh(new THREE.BoxGeometry(5, 1.4, CAR.wid - 3), dark);
  wing.position.set(-CAR.len / 2 + 3, CAR.deck + 5, 0);
  body.add(wing);
  for (const z of [-7, 7]) {
    const strut = mesh(new THREE.BoxGeometry(2, 5, 1.4), dark);
    strut.position.set(-CAR.len / 2 + 4, CAR.deck + 2.2, z);
    body.add(strut);
  }
  // headlamps and tail lamps
  for (const z of [-7.5, 7.5]) {
    const hl = mesh(new THREE.SphereGeometry(2.1, 10, 8), mat('#fff6d8', { emissive: '#fff1c0', emissiveIntensity: 0.6 }), false);
    hl.position.set(CAR.len / 2 - 1.2, CAR.deck - 2.4, z);
    hl.scale.set(0.6, 1, 1);
    body.add(hl);
    const tl = mesh(new THREE.BoxGeometry(1, 2, 5), mat('#ff3b30', { emissive: '#c0180c', emissiveIntensity: 0.5 }), false);
    tl.position.set(-CAR.len / 2 + 0.6, CAR.deck - 2.6, z);
    body.add(tl);
  }

  // the wheels, each in a holder so the front pair can steer while every one spins
  const tyreGeo = new THREE.CylinderGeometry(CAR.wheelR, CAR.wheelR, CAR.wheelW, 18);
  tyreGeo.rotateX(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(CAR.wheelR * 0.5, CAR.wheelR * 0.5, CAR.wheelW + 0.6, 10);
  hubGeo.rotateX(Math.PI / 2);
  const wheels = [], front = [];
  for (const x of [13.5, -13.5]) {
    for (const z of [-1, 1]) {
      const holder = new THREE.Group();
      holder.position.set(x, CAR.wheelR, z * (CAR.wid / 2 - CAR.wheelW / 2 + 0.8));
      const spin = new THREE.Group();
      spin.add(mesh(tyreGeo, mat(TYRE, { roughness: 0.85 })));
      const hub = mesh(hubGeo, mat(HUB, { roughness: 0.3, metalness: 0.4 }), false);
      spin.add(hub);
      // a notch in the hub so you can see it turn
      const notch = mesh(new THREE.BoxGeometry(CAR.wheelR * 0.9, 1.1, CAR.wheelW + 0.8), mat(STEEL_DARK), false);
      spin.add(notch);
      holder.add(spin);
      group.add(holder);
      wheels.push(spin);
      if (x > 0) front.push(holder);
    }
  }

  // the boost flame out of the back, hidden until a slipstream is spent
  const flame = new THREE.Mesh(new THREE.ConeGeometry(3.2, 10, 10, 1, true),
    new THREE.MeshBasicMaterial({ color: c.trail, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
  flame.rotation.z = Math.PI / 2;
  flame.position.set(-CAR.len / 2 - 5, CAR.deck - 4, 0);
  flame.visible = false;
  body.add(flame);

  return { group, body, wheels, front, flame, wheelR: CAR.wheelR };
}

// ---------- the gantry ----------
// `span` is from the middle of the track out to each post. Lamps are returned so the
// view can light them with the countdown; a chequered board goes on the other one.
export function makeGantry(span, start, neon) {
  const group = new THREE.Group();
  const H = 64;
  const steel = mat(STEEL, { roughness: 0.35, metalness: 0.5 });
  const steelDark = mat(STEEL_DARK, { roughness: 0.5, metalness: 0.4 });
  for (const s of [-1, 1]) {
    const foot = mesh(new THREE.BoxGeometry(24, 4, 24), steelDark);
    foot.position.set(0, 2, s * span);
    group.add(foot);
    const post = mesh(new THREE.BoxGeometry(12, H, 12), steel);
    post.position.set(0, H / 2, s * span);
    group.add(post);
  }
  // the truss: two rails with a zigzag between them
  for (const y of [H - 2, H + 10]) {
    const rail = mesh(new THREE.BoxGeometry(6, 3.5, span * 2 + 12), steel);
    rail.position.set(0, y, 0);
    group.add(rail);
  }
  const n = Math.max(4, Math.round(span / 10));
  const bit = (span * 2) / n;
  for (let i = 0; i < n; i++) {
    const brace = mesh(new THREE.BoxGeometry(2.4, Math.hypot(12, bit), 2.4), steelDark);
    brace.position.set(0, H + 4, -span + bit * (i + 0.5));
    brace.rotation.x = (i % 2 ? 1 : -1) * Math.atan2(bit, 12);
    group.add(brace);
  }
  if (neon && neon.length) {
    // a lit strip along the beam in the track's own colours
    const strip = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2, span * 2),
      new THREE.MeshBasicMaterial({ color: neon[0] }));
    strip.position.set(-3.6, H + 4, 0);
    group.add(strip);
  }
  const lamps = [];
  const board = mesh(new THREE.BoxGeometry(5, 18, start ? 90 : 64), mat('#1d1f24', { roughness: 0.6 }));
  board.position.set(-4, H - 12, 0);
  group.add(board);
  if (start) {
    // five lamps facing the grid, unlit until the countdown
    for (let k = 0; k < 5; k++) {
      const m = new THREE.MeshStandardMaterial({ color: '#3a3c42', emissive: '#000000', roughness: 0.4 });
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(4.6, 14, 10), m);
      lamp.position.set(-7, H - 12, -32 + k * 16);
      group.add(lamp);
      lamps.push(lamp);
    }
  } else {
    // a chequered board, painted once
    const c = document.createElement('canvas');
    c.width = 128; c.height = 32;
    const g = c.getContext('2d');
    for (let r = 0; r < 2; r++) {
      for (let k = 0; k < 8; k++) {
        g.fillStyle = (r + k) % 2 ? '#f4f1ea' : '#26262a';
        g.fillRect(k * 16, r * 16, 16, 16);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(60, 15), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
    face.rotation.y = -Math.PI / 2;
    face.position.set(-6.6, H - 12, 0);
    group.add(face);
    const back = face.clone();
    back.rotation.y = Math.PI / 2;
    back.position.x = -1.4;
    group.add(back);
  }
  return { group, lamps };
}

// ---------- a bauble ----------
export function makeBauble(r, col) {
  const g = new THREE.Group();
  const ball = mesh(new THREE.SphereGeometry(r, 24, 16), mat(col, { roughness: 0.12, metalness: 0.35 }));
  ball.position.y = r;
  g.add(ball);
  const cap = mesh(new THREE.CylinderGeometry(r * 0.22, r * 0.22, 6, 12), mat('#d9b54a', { roughness: 0.3, metalness: 0.7 }));
  cap.rotation.z = Math.PI / 2;      // lying on its side, as it would on a table
  cap.position.set(-r - 2, r, 0);
  g.add(cap);
  return g;
}

// ---------- the props, low poly ----------
// Each is built to the footprint the sim collides with (PROP_KINDS: length along x, width
// along z, height up), lying on y = 0 and centred, so what you hit is what you see.
// Flat shading and few sides throughout: toys on a desk, not photographs of them.
const lp = new Map();
function flat(col, o = {}) {
  const key = col + JSON.stringify(o);
  if (!lp.has(key)) lp.set(key, new THREE.MeshStandardMaterial(Object.assign({ color: col, roughness: 0.7, metalness: 0, flatShading: true }, o)));
  return lp.get(key);
}
const CHROME = { roughness: 0.25, metalness: 0.75 };

// a part: geometry, colour, placed and turned
function part(g, geo, col, x = 0, y = 0, z = 0, o) {
  const m = new THREE.Mesh(geo, typeof col === 'string' ? flat(col, o) : col);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  g.add(m);
  return m;
}
// a rod lying along x, centred, its axis at height y
function rod(g, len, r, col, x, y, z, sides = 8, o) {
  const geo = new THREE.CylinderGeometry(r, r, len, sides);
  geo.rotateZ(Math.PI / 2);
  return part(g, geo, col, x, y, z, o);
}
function cone(g, len, r0, r1, col, x, y, z, sides = 8, o) {
  // r0 at -x, r1 at +x
  const geo = new THREE.CylinderGeometry(r1, r0, len, sides);
  geo.rotateZ(-Math.PI / 2);
  return part(g, geo, col, x, y, z, o);
}
const box = (g, w, h, d, col, x, y, z, o) => part(g, new THREE.BoxGeometry(w, h, d), col, x, y + h / 2, z, o);
const disc = (g, r, h, col, x, y, z, sides = 10, o) => part(g, new THREE.CylinderGeometry(r, r, h, sides), col, x, y + h / 2, z, o);

const PROPS = {
  plant(g, L, W, H) {
    const r = Math.min(L, W) / 2;
    part(g, new THREE.CylinderGeometry(r * 0.78, r * 0.58, H * 0.42, 9), '#c0643a', 0, H * 0.21, 0);
    disc(g, r * 0.8, 3, '#a24f2c', 0, H * 0.4, 0, 9);
    disc(g, r * 0.7, 1, '#3b2a1e', 0, H * 0.4 + 3.4, 0, 9);   // the soil, clear of the rim's top
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + (i % 2) * 0.3;
      const leaf = new THREE.ConeGeometry(r * 0.28, H * (i % 2 ? 0.55 : 0.7), 4);
      leaf.scale(1, 1, 0.35);
      const m = part(g, leaf, i % 3 ? '#4f9a3c' : '#6bb14a', Math.cos(a) * r * 0.25, H * 0.62, Math.sin(a) * r * 0.25);
      m.rotation.set(Math.sin(a) * 0.55, -a, -Math.cos(a) * 0.55);
    }
  },
  lamp(g, L, W, H) {
    const r = Math.min(L, W) / 2;
    disc(g, r * 0.62, 7, '#8a5a3a', 0, 0, 0, 10);
    disc(g, r * 0.3, 5, '#6e4329', 0, 7, 0, 8);
    part(g, new THREE.CylinderGeometry(3, 3, H * 0.5, 6), '#c89b5a', 0, H * 0.3, 0, CHROME);
    part(g, new THREE.CylinderGeometry(r * 0.55, r * 0.95, H * 0.42, 10, 1, true), flat('#ead8b6', { side: THREE.DoubleSide }), 0, H * 0.75, 0);
    part(g, new THREE.SphereGeometry(6, 6, 4), flat('#fff4c8', { emissive: '#ffd877', emissiveIntensity: 1.2 }), 0, H * 0.6, 0);
  },
  toolbox(g, L, W, H) {
    box(g, L, H * 0.62, W, '#d4572a', 0, 0, 0);
    box(g, L * 1.02, H * 0.14, W * 1.04, '#b8441d', 0, H * 0.62, 0);
    for (const x of [-L * 0.32, L * 0.32]) box(g, 4, H * 0.18, 4, '#2b2b2f', x, H * 0.76, 0);
    box(g, L * 0.68, 4, 6, '#2b2b2f', 0, H * 0.92, 0);
    for (const x of [-L * 0.25, L * 0.25]) box(g, 10, 8, 2, '#c9ced6', x, H * 0.45, W / 2 + 1, CHROME);
  },
  'gamepad-snes'(g, L, W, H) {
    const r = W / 2;
    for (const x of [-L / 2 + r, L / 2 - r]) disc(g, r, H, '#c9c9d1', x, 0, 0, 12);
    box(g, L - 2 * r, H, W * 0.8, '#c9c9d1', 0, 0, 0);
    box(g, r * 0.9, 2, r * 0.3, '#2c2c33', -L / 2 + r, H, 0);
    box(g, r * 0.3, 2, r * 0.9, '#2c2c33', -L / 2 + r, H, 0);
    [['#3b8a4a', 0, -1], ['#3b5bd4', -1, 0], ['#d43b3b', 1, 0], ['#e2b83a', 0, 1]].forEach(([c, dx, dz]) =>
      disc(g, r * 0.16, 2.5, c, L / 2 - r + dx * r * 0.38, H, dz * r * 0.38, 8));
    for (const x of [-9, 9]) box(g, 10, 1.5, 3, '#6b6b75', x, H, 4);
  },
  'gamepad-ps'(g, L, W, H) {
    box(g, L * 0.6, H, W * 0.55, '#b9bac4', 0, 0, -W * 0.12);
    for (const s of [-1, 1]) {
      const grip = part(g, new THREE.CylinderGeometry(W * 0.26, W * 0.2, H, 9), '#b9bac4', s * L * 0.32, H / 2, W * 0.05);
      grip.scale.set(1, 1, 1.5);
      disc(g, W * 0.09, H * 0.5, '#2c2c33', s * L * 0.13, H, W * 0.12, 8);
    }
    [['#3b8a4a', 0, -1], ['#d43b8a', 1, 0], ['#3b5bd4', 0, 1], ['#d43b3b', -1, 0]].forEach(([c, dx, dz]) =>
      disc(g, 3, 2, c, L * 0.3 + dx * 9, H, -W * 0.15 + dz * 9, 8));
    box(g, 18, 2, 6, '#2c2c33', -L * 0.3, H, -W * 0.15);
    box(g, 6, 2, 18, '#2c2c33', -L * 0.3, H, -W * 0.15);
  },
  pencil(g, L, W) {
    const r = W / 2;
    rod(g, L * 0.72, r, '#f2b632', -L * 0.06, r, 0, 6);
    cone(g, L * 0.14, r, r * 0.3, '#e7c79a', L * 0.37, r, 0, 6);
    cone(g, L * 0.04, r * 0.3, 0.2, '#3a3a40', L * 0.48, r, 0, 6);
    rod(g, L * 0.05, r * 1.05, '#b9bec4', -L * 0.445, r, 0, 8, CHROME);
    rod(g, L * 0.05, r, '#e98a9a', -L * 0.475, r, 0, 8);
  },
  pen(g, L, W, H, col) {
    const r = W / 2;
    rod(g, L * 0.62, r, '#e8eef3', -L * 0.05, r, 0, 8, { roughness: 0.3 });
    rod(g, L * 0.3, r * 1.08, col, -L * 0.33, r, 0, 8, { roughness: 0.35 });
    box(g, L * 0.2, 2, 3, col, -L * 0.28, r * 1.9, 0);
    cone(g, L * 0.08, r, r * 0.25, col, L * 0.3, r, 0, 8);
  },
  screwdriver(g, L, W) {
    const r = W / 2;
    rod(g, L * 0.38, r, '#e8761f', -L * 0.31, r, 0, 6, { roughness: 0.4 });
    rod(g, L * 0.56, r * 0.22, '#c9ced6', L * 0.16, r, 0, 6, CHROME);
    box(g, L * 0.06, 1.5, r * 0.6, '#c9ced6', L * 0.47, r - 0.75, 0, CHROME);
  },
  pliers(g, L, W, H) {
    box(g, L * 0.34, H * 0.8, W * 0.32, '#9aa1aa', L * 0.33, 0, 0, CHROME);
    disc(g, W * 0.16, H, '#7c838c', L * 0.14, 0, 0, 8, CHROME);
    for (const s of [-1, 1]) {
      const h = box(g, L * 0.62, H * 0.7, W * 0.18, '#b8323a', -L * 0.17, 0, s * W * 0.2);
      h.rotation.y = s * 0.2;
    }
  },
  bolt(g, L, W) {
    const r = W / 2;
    rod(g, L * 0.28, r, '#8c939c', -L * 0.36, r, 0, 6, CHROME);
    rod(g, L * 0.72, r * 0.55, '#a6adb6', L * 0.14, r, 0, 8, CHROME);
    for (let i = 0; i < 5; i++) rod(g, 2, r * 0.64, '#7c838c', L * (-0.12 + i * 0.12), r, 0, 8, CHROME);
  },
  eraser(g, L, W, H) {
    box(g, L * 0.55, H, W, '#f4f1ea', -L * 0.22, 0, 0);
    box(g, L * 0.45, H * 1.02, W * 1.02, '#3a6fd0', L * 0.27, 0, 0);
  },
  paperclip(g, L, W) {
    for (const [s, k] of [[1, 1], [0.72, 0.7]]) {
      const t = new THREE.TorusGeometry(W * 0.5 * k, 1.4, 4, 16);
      t.rotateX(Math.PI / 2);
      t.scale((L * 0.5 * s) / (W * 0.5 * k), 1, 1);
      part(g, t, '#c4c9d0', (1 - s) * L * 0.1, 1.4, 0, CHROME);
    }
  },
  cables(g, L, W, H) {
    ['#c8323a', '#2f62c8', '#3a9a4a', '#e2b83a', '#2a2a2e'].forEach((c, i) => {
      const t = new THREE.TorusGeometry(L * 0.4 - i * 5, 2.4, 4, 18);
      t.rotateX(Math.PI / 2);
      t.scale(1, 1, W / L);
      const m = part(g, t, c, (i - 2) * 6, 2.4 + i * 1.3, (i % 2) * 6);
      m.rotation.y = i * 0.35;
    });
    rod(g, L * 0.3, 2.4, '#2a2a2e', L * 0.45, 2.4, W * 0.3, 6);
  },
  chips(g, L, W, H, tall) {
    const r = W / 2;
    const stacks = tall ? [['#d43b3b', -L / 2 + r, 12], ['#3a9a4a', L / 2 - r, 6]] : [['#d43b3b', -L / 2 + r, 3], ['#3b5bd4', L / 2 - r, 2]];
    const step = H / (tall ? 12 : 3);
    for (const [c, x, n] of stacks) {
      // each chip its own colour with a white one between, the top one coloured; none
      // shares a face with another (a duplicate top chip used to flicker against the last)
      for (let i = 0; i < n; i++) {
        const top = i === n - 1;
        disc(g, r * (0.97 + (i % 2) * 0.02), step * 0.86, top || i % 2 === 0 ? c : '#f4f1ea', x + (i % 3 - 1) * 0.8, i * step, 0, 10);
      }
    }
  },
  ruler(g, L, W, H) {
    box(g, L, H, W, '#c8ccd2', 0, 0, 0, CHROME);
    for (let i = 1; i < 20; i++) box(g, 1, 0.5, i % 5 ? W * 0.2 : W * 0.38, '#4a4f57', -L / 2 + (L * i) / 20, H, -W / 2 + (i % 5 ? W * 0.1 : W * 0.19));
  },
  floppies(g, L, W, H) {
    const n = 5;
    for (let i = 0; i < n; i++) {
      const m = box(g, L * 0.94, H / n - 0.6, W * 0.94, i % 2 ? '#26262c' : '#33333b', (i % 3 - 1) * 2, (i * H) / n, (i % 2) * 2);
      m.rotation.y = (i - 2) * 0.03;
    }
    box(g, L * 0.38, 1, W * 0.3, '#b9bec4', L * 0.18, H, -W * 0.3, CHROME);
    box(g, L * 0.7, 1, W * 0.42, '#f4f1ea', -L * 0.02, H, W * 0.2);
    box(g, L * 0.7, 1.2, W * 0.08, '#d43b3b', -L * 0.02, H, W * 0.04);
  },
  'mug-spill'(g, L, W, H) {
    const r = H / 2;
    const cup = part(g, new THREE.CylinderGeometry(r, r * 0.85, L * 0.75, 12, 1, true), flat('#e8dcc8', { side: THREE.DoubleSide }), -L * 0.12, r, 0);
    cup.rotation.z = Math.PI / 2;
    const bottom = disc(g, r * 0.85, 2, '#e8dcc8', 0, 0, 0, 12);
    bottom.rotation.z = Math.PI / 2;
    bottom.position.set(-L * 0.5, r, 0);
    const handle = new THREE.TorusGeometry(r * 0.45, 3, 4, 10, Math.PI);
    part(g, handle, '#e8dcc8', -L * 0.12, r * 1.6, 0).rotation.x = 0;
    // the coffee, run out of it across the desk
    const spill = new THREE.CircleGeometry(1, 9);
    spill.rotateX(-Math.PI / 2);
    const s = part(g, spill, flat('#4a2c18', { roughness: 0.15 }), L * 0.55, 0.6, 0);
    s.scale.set(L * 0.5, 1, W * 0.75);
    s.castShadow = false;
  },
  hose(g, L, W, H) {
    const R = W * 0.38, r = Math.min(13, H / 2);
    const t = new THREE.TorusGeometry(R, r, 6, 12, Math.PI);
    t.rotateX(Math.PI / 2);
    part(g, t, '#c7ced6', L / 2 - R - r, r, 0, CHROME).rotation.y = -Math.PI / 2;
    for (const s of [-1, 1]) rod(g, L - R - r, r, '#b3bac4', -R * 0.4, r, s * R, 8, CHROME);
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) rod(g, 2.5, r * 1.08, '#9aa1aa', -L * 0.35 + i * 18, r, s * R, 8, CHROME);
  },
  rail(g, L, W) {
    rod(g, L * 0.92, W / 2, '#dfe6ee', 0, W / 2, 0, 10, CHROME);
    for (const x of [-L / 2 + 8, L / 2 - 8]) disc(g, W * 0.6, W * 0.8, '#b3bac4', x, 0, 0, 8, CHROME);
  },
  file(g, L, W, H) {
    const m = box(g, L, H, W, '#cfc8bb', 0, 0, 0);
    m.scale.set(1, 1, 1);
    box(g, L * 0.28, H + 0.6, W * 1.02, '#9a8f80', -L * 0.36, 0, 0);
  },
  book(g, L, W, H) {
    // propped open face down: a tent of two covers, the pages showing at each end
    const tent = (half, h, depth, col, z) => {
      const sh = new THREE.Shape();
      sh.moveTo(-half, 0); sh.lineTo(0, h); sh.lineTo(half, 0); sh.lineTo(-half, 0);
      const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false });
      geo.translate(0, 0, -depth / 2);
      return part(g, geo, col, 0, 0, z);
    };
    tent(L / 2, H, W, '#c84a3a', 0);
    for (const s2 of [-1, 1]) tent(L / 2 - 6, H - 5, 1, '#f2ead8', s2 * (W / 2 + 0.6));
  },
  trowel(g, L, W, H) {
    const r = Math.min(L, W) / 2;
    part(g, new THREE.CylinderGeometry(r * 0.75, r * 0.55, H * 0.5, 9), '#c0643a', 0, H * 0.25, 0);
    disc(g, r * 0.68, 1, '#3b2a1e', 0, H * 0.5 + 0.4, 0, 9);   // on the pot, not inside it
    const blade = part(g, new THREE.ConeGeometry(r * 0.32, H * 0.42, 4), '#9aa1aa', r * 0.1, H * 0.58, 0, CHROME);
    blade.scale.set(1, 1, 0.25);
    blade.rotation.z = Math.PI + 0.35;
    const handle = part(g, new THREE.CylinderGeometry(5, 5, H * 0.32, 6), '#8a5a3a', r * 0.32, H * 0.86, 0);
    handle.rotation.z = 0.35;
  },
  pipe(g, L, W, H) {
    const r = Math.min(W, H) / 2, R = W * 0.9;
    const t = new THREE.TorusGeometry(R, r, 6, 8, Math.PI / 2);
    t.rotateX(Math.PI / 2);
    part(g, t, '#a9a39a', L / 2 - R - r, r, -R / 2, { roughness: 0.5 });
    rod(g, L - R * 1.4, r, '#a9a39a', -R * 0.6, r, R / 2, 8, { roughness: 0.5 });
  },
  tinsel(g, L, W) {
    for (let i = 0; i < 26; i++) {
      const m = part(g, new THREE.OctahedronGeometry(W * 0.22), i % 4 ? '#e0b84a' : '#f4d97a', -L / 2 + (L * i) / 25, W * 0.15, Math.sin(i * 1.7) * W * 0.25, { roughness: 0.25, metalness: 0.8 });
      m.rotation.set(i * 0.7, i * 1.3, i * 0.4);
    }
  },
  tape(g, L, W, H) {
    const s = new THREE.Shape();
    s.absarc(0, 0, L / 2, 0, Math.PI * 2, false);
    const hole = new THREE.Path();
    hole.absarc(0, 0, L * 0.3, 0, Math.PI * 2, true);
    s.holes.push(hole);
    const geo = new THREE.ExtrudeGeometry(s, { depth: H, bevelEnabled: false, curveSegments: 10 });
    geo.rotateX(-Math.PI / 2);
    part(g, geo, '#d8cbb0', 0, 0, 0);
    const core = new THREE.CylinderGeometry(L * 0.28, L * 0.28, H - 0.4, 10, 1, true);   // inside the hole, not on it
    part(g, core, flat('#b08a5a', { side: THREE.DoubleSide }), 0, H / 2, 0);
  },
  pin(g, L, W) {
    const r = W / 2;
    rod(g, L * 0.66, r, '#c99a62', 0, r, 0, 9);
    for (const s of [-1, 1]) rod(g, L * 0.17, r * 0.4, '#a87a48', s * L * 0.415, r, 0, 7);
  },
  straw(g, L, W) {
    rod(g, L * 0.7, W / 2, '#5ab4e8', L * 0.15, W / 2, 0, 7, { roughness: 0.35 });
    const bend = rod(g, L * 0.32, W / 2, '#5ab4e8', -L * 0.32, W / 2, -L * 0.08, 7, { roughness: 0.35 });
    bend.rotation.y = 0.5;
  },
  tray(g, L, W, H) {
    box(g, L, 1.5, W, '#b9bec4', 0, 0, 0, CHROME);
    for (const s of [-1, 1]) {
      box(g, L, H, 2.5, '#c9ced6', 0, 0, s * (W / 2 - 1), CHROME);
      box(g, 2.5, H, W, '#c9ced6', s * (L / 2 - 1), 0, 0, CHROME);
    }
  },
};

const ALIAS = {
  'lamp-small': ['lamp'], 'pen-blue': ['pen', '#2a55c8'], 'pen-green': ['pen', '#2f9a4a'],
  'bolt-small': ['bolt'], 'bolt-tall': ['bolt'], 'bolt-wide': ['bolt'],
  'chips-flat': ['chips', false], 'chips-tall': ['chips', true],
  'bath/hose': ['hose'], 'bath/rail': ['rail'], 'bath/file': ['file'], 'bedroom/book': ['book'],
  'bench/trowel': ['trowel'], 'bench/pipe': ['pipe'], 'christmas/tinsel': ['tinsel'],
  'craft/tape': ['tape'], 'kitchen/pin': ['pin'], 'kitchen/straw': ['straw'], 'kitchen/tray': ['tray'],
};

// One prop as a low-poly model, L x W x H, built along x. Null if there is no model for it.
export function makeProp(kind, L, W, H) {
  const [name, arg] = ALIAS[kind] || [kind];
  const fn = PROPS[name];
  if (!fn) return null;
  const g = new THREE.Group();
  fn(g, L, W, H, arg);
  return g;
}
