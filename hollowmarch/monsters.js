/* Hollowmarch: the monsters, the knight and a heap of bones, low-poly in code (no image files,
   no loaders). Chunky storybook shapes coloured after her painted sprites in assets/enemy/.

   Units: 1 = one board cell. Each model stands on y = 0, centred on x/z = 0, facing +x; the
   view turns the group with rotation.y. Flying things (wraith, dragon) are modelled from y = 0
   up, and the view lifts them. Every group carries its pivots in userData, and animate(g, t, s)
   poses it from the clock and the state alone (the ram's wheels keep a running angle).

   Left is -z and right is +z when facing +x. */

import * as THREE from 'three';

// ---------- constants ----------
export const MONSTER_TYPES = ['goblin', 'orc', 'skeleton', 'troll', 'wraith', 'ogre', 'dragon', 'wolf', 'sapper', 'shaman', 'siege'];

const C = {
  gob: '#7fa548', gobDark: '#5b7d32', rag: '#7a5a3a', ragDark: '#4e3826', leather: '#5e4330',
  orc: '#5f8a3e', orcDark: '#46692c', tunic: '#7a4a32', trousers: '#4a3b30', boot: '#2e2620',
  bone: '#e6dcc4', boneDark: '#b4a789', socket: '#241c1c', rust: '#8a7564',
  troll: '#71806c', trollDark: '#56634f', moss: '#5f7d3a', loin: '#5a4632',
  wraith: '#a9c3cf', wraithDark: '#6f8c9a', hollow: '#14181c', ghostEye: '#8ff4ff',
  ogre: '#a8634a', ogreDark: '#82493a', gold: '#e0b440', gem: '#c0303a',
  dragon: '#6f4a33', dragonDark: '#4e3322', belly: '#b78c58', wing: '#8a5a3c', horn: '#e8dcc0',
  wolf: '#8c9299', wolfLight: '#c8ccd1', wolfDark: '#4d5259',
  sapSkin: '#8a9a5a', sapCloth: '#6a5240', candle: '#efe4c4',
  cloak: '#5d5a3c', cloakDark: '#45422b', shamSkin: '#7c9a58', feather: '#3fb8a8',
  iron: '#4a4e55', steel: '#c9ced6', steelDark: '#8e959f',
  wood: '#8a5a36', woodDark: '#5b3b22', woodLight: '#a8784a',
  eye: '#ffd84a', ember: '#ff9a3c', red: '#ff4a3a', flame: '#ffcf6e', orb: '#4ff0c8',
  tabard: '#2f5fa8', plume: '#eef0f4', belt: '#5e4330',
};
const PI = Math.PI;
const GHOST = { transparent: true, opacity: 0.82, emissive: '#2c4450', roughness: 0.8 };
const MEMBRANE = { side: THREE.DoubleSide, roughness: 0.8 };
const HURT = new THREE.Color('#ff2a1a');

// Shared unit shapes, scaled per part.
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
const TAPER = new THREE.CylinderGeometry(0.5, 0.28, 1, 7);   // wide end up: clubs
const SPH = new THREE.SphereGeometry(0.5, 10, 7);
const CONE = new THREE.ConeGeometry(0.5, 1, 7);
const TRI = new THREE.ConeGeometry(0.5, 1, 3);               // flattened, a triangle pointing +z
const TORUS = new THREE.TorusGeometry(0.5, 0.2, 5, 10);

const mats = new Map();
function mat(color, extra) {
  const key = color + (extra ? JSON.stringify(extra) : '');
  if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0, flatShading: true, ...(extra || {}) }));
  return mats.get(key);
}
const glow = (c, k = 1.2) => ({ emissive: c, emissiveIntensity: k });
const shiny = { metalness: 0.45, roughness: 0.4 };

function part(parent, geo, color, x, y, z, sx, sy, sz, extra) {
  const m = new THREE.Mesh(geo, mat(color, extra));
  m.position.set(x, y, z); m.scale.set(sx, sy, sz);
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}
const box = (p, c, x, y, z, sx, sy, sz, e) => part(p, BOX, c, x, y, z, sx, sy, sz, e);
function rot(m, x, y, z) { m.rotation.set(x, y, z); return m; }
function pivot(parent, x, y, z) { const p = new THREE.Group(); p.position.set(x, y, z); parent.add(p); return p; }

// Give one model its own copies of a few materials, so a hurt tint stays on that model.
function tintable(g, list) {
  const want = new Set(list), own = new Map();
  g.traverse((o) => {
    if (!o.isMesh || !want.has(o.material)) return;
    if (!own.has(o.material)) { const c = o.material.clone(); c.userData.base = c.emissive.clone(); own.set(o.material, c); }
    o.material = own.get(o.material);
  });
  g.userData.tint = [...own.values()];
}
let born = 0;
const nextPhase = () => (born++ * 2.399) % (PI * 2);

// ---------- the biped rig ----------
// Legs from the hips, then a body pivot at the hips holding torso, arms and head, so the
// whole upper body can lean and lunge. The right arm (+z) can hold a weapon on a wrist pivot;
// the weapon points along the wrist's +y.
function humanoid(o) {
  const g = new THREE.Group(), root = pivot(g, 0, 0, 0);
  const legs = [];
  for (const s of [-1, 1]) {
    const p = pivot(root, 0, o.hip, s * o.spread);
    box(p, o.legC, 0, -o.hip / 2, 0, o.legW, o.hip, o.legW);
    if (o.footC) box(p, o.footC, o.legW * 0.4, -o.hip + o.legW * 0.3, 0, o.legW * 1.8, o.legW * 0.6, o.legW * 1.2);
    legs.push(p);
  }
  const body = pivot(root, 0, o.hip, 0);
  const T = o.torso;
  box(body, T.c, 0, T.h / 2, 0, T.d, T.h, T.w);
  const arms = [];
  for (const s of [-1, 1]) {
    const p = pivot(body, 0, T.h * 0.88, s * (T.w / 2 + o.armW * 0.45));
    box(p, o.armC, 0, -o.armLen / 2, 0, o.armW, o.armLen, o.armW);
    if (o.handC) part(p, SPH, o.handC, 0, -o.armLen, 0, o.armW * 1.35, o.armW * 1.35, o.armW * 1.35);
    arms.push(p);
  }
  const wrist = pivot(arms[1], 0, -o.armLen, 0);
  const head = pivot(body, o.headX || 0, T.h, 0);
  return { g, root, body, legs, arms, wrist, head };
}
// What animate needs: gait (steps a second), stride (leg swing, rad), lean, the right arm's
// rest and impact angles, and the wrist's.
function rig(P, h, o) {
  Object.assign(P.g.userData, {
    kind: 'biped', h, phase: nextPhase(),
    root: P.root, body: P.body, legs: P.legs, arms: P.arms, wrist: P.wrist, head: P.head,
    gait: 1.6, stride: 0.55, bob: 0.04, lean: 0, arm: [0.1, 0.2], impact: 1.2, wristRest: 0, wristImpact: 0,
    ...o,
  });
  return P.g;
}

// ---------- the monsters ----------
function goblin() {
  const P = humanoid({ hip: 0.1, legW: 0.035, spread: 0.028, legC: C.gobDark, footC: C.ragDark,
    torso: { w: 0.085, d: 0.07, h: 0.085, c: C.rag }, armLen: 0.085, armW: 0.028, armC: C.gob, handC: C.gob, headX: 0.01 });
  const { body, head, wrist } = P;
  box(body, C.leather, 0, -0.005, 0, 0.075, 0.04, 0.095);
  part(head, SPH, C.gob, 0.01, 0.045, 0, 0.1, 0.09, 0.11);
  rot(part(head, CONE, C.gob, 0.07, 0.035, 0, 0.025, 0.05, 0.025), 0, 0, -PI / 2);
  for (const s of [-1, 1]) {
    rot(part(head, CONE, C.gob, -0.005, 0.06, s * 0.07, 0.035, 0.08, 0.02), s * (PI / 2 - 0.4), 0, 0);
    part(head, SPH, C.eye, 0.05, 0.055, s * 0.022, 0.018, 0.018, 0.018, glow(C.eye));
  }
  box(wrist, C.ragDark, 0, 0.005, 0, 0.012, 0.03, 0.012);
  box(wrist, C.steel, 0, 0.045, 0, 0.006, 0.055, 0.016, shiny);
  tintable(P.g, [mat(C.gob), mat(C.rag)]);
  return rig(P, 0.28, { gait: 2.6, stride: 0.7, lean: 0.25, arm: [0.1, 0.2], impact: 1.3, wristRest: -1.77, wristImpact: -2.7 });
}

function orc() {
  const P = humanoid({ hip: 0.15, legW: 0.06, spread: 0.045, legC: C.trousers, footC: C.boot,
    torso: { w: 0.17, d: 0.12, h: 0.15, c: C.tunic }, armLen: 0.13, armW: 0.055, armC: C.orc, handC: C.orc, headX: 0.01 });
  const { body, head, wrist, arms } = P;
  box(body, C.leather, 0, 0.005, 0, 0.13, 0.03, 0.18);
  box(arms[0], C.leather, 0, 0.0, 0, 0.075, 0.04, 0.075);
  box(body, C.leather, -0.08, 0.09, 0, 0.05, 0.1, 0.12);                      // pack
  part(head, SPH, C.orc, 0.01, 0.055, 0, 0.13, 0.12, 0.13);
  box(head, C.orcDark, 0.05, 0.025, 0, 0.05, 0.04, 0.09);                     // jaw
  box(head, C.orcDark, 0.055, 0.08, 0, 0.03, 0.015, 0.1);                     // brow
  for (const s of [-1, 1]) {
    part(head, CONE, C.horn, 0.075, 0.05, s * 0.03, 0.015, 0.03, 0.015);       // tusk
    part(head, SPH, C.red, 0.065, 0.065, s * 0.025, 0.016, 0.016, 0.016, glow(C.red, 0.8));
    rot(part(head, CONE, C.orc, 0, 0.06, s * 0.07, 0.025, 0.04, 0.015), s * (PI / 2 - 0.3), 0, 0);
  }
  box(wrist, C.woodDark, 0, 0.05, 0, 0.014, 0.15, 0.014);
  box(wrist, C.iron, 0.025, 0.105, 0, 0.04, 0.06, 0.01, shiny);
  tintable(P.g, [mat(C.orc), mat(C.tunic)]);
  return rig(P, 0.42, { gait: 1.5, stride: 0.5, lean: 0.12, arm: [0.1, 0.2], impact: 1.2, wristRest: -0.72, wristImpact: -3.41 });
}

function skeleton() {
  const P = humanoid({ hip: 0.15, legW: 0.024, spread: 0.035, legC: C.bone, footC: C.bone,
    torso: { w: 0.09, d: 0.055, h: 0.11, c: C.bone }, armLen: 0.12, armW: 0.022, armC: C.bone, handC: C.boneDark });
  const { body, head, wrist } = P;
  box(body, C.boneDark, 0, 0.0, 0, 0.045, 0.03, 0.08);                        // pelvis
  for (const y of [0.04, 0.072]) box(body, C.socket, 0.026, y, 0, 0.006, 0.01, 0.085);
  part(head, SPH, C.bone, 0, 0.05, 0, 0.1, 0.095, 0.095);
  box(head, C.bone, 0.028, 0.012, 0, 0.045, 0.025, 0.06);                     // jaw
  for (const s of [-1, 1]) part(head, SPH, C.socket, 0.04, 0.055, s * 0.02, 0.026, 0.026, 0.026, glow('#7a1a10', 0.6));
  box(wrist, C.boneDark, 0, 0.0, 0, 0.012, 0.03, 0.04);
  box(wrist, C.rust, 0, 0.075, 0, 0.006, 0.12, 0.02, shiny);
  tintable(P.g, [mat(C.bone)]);
  return rig(P, 0.36, { gait: 1.7, stride: 0.6, lean: 0.05, arm: [0.15, 0.25], impact: 1.3, wristRest: -1.25, wristImpact: -3.3 });
}

function troll() {
  const P = humanoid({ hip: 0.2, legW: 0.085, spread: 0.06, legC: C.trollDark, footC: C.troll,
    torso: { w: 0.25, d: 0.17, h: 0.24, c: C.troll }, armLen: 0.25, armW: 0.07, armC: C.troll, handC: C.trollDark, headX: 0.05 });
  const { body, head, wrist } = P;
  part(body, SPH, C.troll, 0.04, 0.08, 0, 0.16, 0.17, 0.22);                  // belly
  box(body, C.loin, 0, 0.0, 0, 0.18, 0.08, 0.26);
  for (const s of [-1, 1]) box(body, C.moss, -0.01, 0.24, s * 0.08, 0.13, 0.035, 0.08);
  part(head, SPH, C.troll, 0.02, 0.05, 0, 0.15, 0.13, 0.15);
  part(head, SPH, C.trollDark, 0.085, 0.045, 0, 0.05, 0.045, 0.045);          // nose
  box(head, C.moss, -0.02, 0.11, 0, 0.08, 0.03, 0.07);                        // mossy scalp
  for (const s of [-1, 1]) {
    part(head, CONE, C.horn, 0.07, 0.015, s * 0.035, 0.018, 0.035, 0.018);
    part(head, SPH, C.eye, 0.07, 0.075, s * 0.03, 0.018, 0.018, 0.018, glow(C.eye, 0.9));
    part(head, SPH, C.troll, 0, 0.06, s * 0.075, 0.03, 0.05, 0.03);
  }
  part(wrist, TAPER, C.woodDark, 0, 0.15, 0, 0.06, 0.34, 0.06);              // club
  box(wrist, C.moss, 0, 0.3, 0, 0.065, 0.03, 0.065);
  tintable(P.g, [mat(C.troll)]);
  return rig(P, 0.55, { gait: 1.0, stride: 0.4, bob: 0.035, lean: 0.28, arm: [0.15, 0.15], impact: 1.1, wristRest: 0.25, wristImpact: -2.7 });
}

function ogre() {
  const P = humanoid({ hip: 0.24, legW: 0.1, spread: 0.075, legC: C.ogre, footC: C.ogreDark,
    torso: { w: 0.33, d: 0.21, h: 0.27, c: C.ogre }, armLen: 0.25, armW: 0.09, armC: C.ogre, handC: C.ogre, headX: 0.02 });
  const { body, head, wrist, arms } = P;
  part(body, SPH, C.ogre, 0.05, 0.09, 0, 0.22, 0.2, 0.3);                     // belly
  box(body, C.leather, 0, 0.0, 0, 0.23, 0.1, 0.34);                           // loincloth
  rot(box(body, C.leather, 0, 0.16, 0, 0.215, 0.03, 0.4), 0.7, 0, 0);         // strap
  box(arms[0], C.iron, 0, -0.0, 0, 0.11, 0.06, 0.11, shiny);                  // pauldron
  for (const a of arms) box(a, C.leather, 0, -0.17, 0, 0.1, 0.06, 0.1);       // bracers
  part(head, SPH, C.ogre, 0.02, 0.07, 0, 0.17, 0.16, 0.17);
  box(head, C.ogreDark, 0.07, 0.03, 0, 0.07, 0.05, 0.12);                     // jaw
  box(head, C.ogreDark, 0.085, 0.1, 0, 0.03, 0.02, 0.13);                     // brow
  part(head, SPH, C.ogreDark, 0.105, 0.07, 0, 0.04, 0.04, 0.04);              // nose
  for (const s of [-1, 1]) {
    part(head, CONE, C.horn, 0.1, 0.06, s * 0.035, 0.02, 0.04, 0.02);
    part(head, SPH, C.ember, 0.09, 0.09, s * 0.035, 0.02, 0.02, 0.02, glow(C.ember));
  }
  part(head, CYL, C.gold, 0.01, 0.14, 0, 0.14, 0.035, 0.14, shiny);           // crown
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * PI * 2;
    part(head, CONE, C.gold, 0.01 + Math.cos(a) * 0.058, 0.175, Math.sin(a) * 0.058, 0.03, 0.045, 0.03, shiny);
  }
  part(head, SPH, C.gem, 0.08, 0.14, 0, 0.02, 0.02, 0.02, glow(C.gem, 0.6));
  part(wrist, CYL, C.woodDark, 0, 0.12, 0, 0.028, 0.3, 0.028);                // mace
  part(wrist, SPH, C.iron, 0, 0.28, 0, 0.09, 0.09, 0.09, shiny);
  for (const [x, z] of [[1, 0], [-0.5, 0.87], [-0.5, -0.87]]) {
    rot(part(wrist, CONE, C.steelDark, x * 0.05, 0.28, z * 0.05, 0.025, 0.04, 0.025, shiny), z * PI / 2, 0, -x * PI / 2);
  }
  tintable(P.g, [mat(C.ogre)]);
  return rig(P, 0.75, { gait: 0.9, stride: 0.35, bob: 0.03, lean: 0.1, arm: [0.1, 0.2], impact: 1.2, wristRest: -0.7, wristImpact: -3.3 });
}

function sapper() {
  const P = humanoid({ hip: 0.12, legW: 0.05, spread: 0.04, legC: C.leather, footC: C.boot,
    torso: { w: 0.14, d: 0.1, h: 0.12, c: C.sapCloth }, armLen: 0.11, armW: 0.045, armC: C.sapSkin, handC: C.sapSkin, headX: 0.01 });
  const { body, head, wrist } = P;
  box(body, C.leather, 0, 0.01, 0, 0.11, 0.03, 0.15);                         // belt
  box(body, C.leather, 0.05, 0.0, 0.05, 0.03, 0.04, 0.035);                   // pouch
  box(body, C.leather, -0.085, 0.07, 0, 0.07, 0.11, 0.12);                    // pack
  rot(part(body, CYL, C.rag, -0.085, 0.14, 0, 0.05, 0.13, 0.05), PI / 2, 0, 0); // bedroll
  part(body, CYL, C.candle, -0.09, 0.175, -0.045, 0.018, 0.035, 0.018);       // candle on the pack
  part(body, CONE, C.flame, -0.09, 0.205, -0.045, 0.016, 0.03, 0.016, glow(C.flame, 2));
  part(head, SPH, C.sapSkin, 0.01, 0.05, 0, 0.11, 0.1, 0.11);
  part(head, SPH, C.leather, -0.012, 0.058, 0, 0.125, 0.115, 0.12);           // hood
  rot(part(head, CONE, C.sapSkin, 0.075, 0.04, 0, 0.028, 0.05, 0.028), 0, 0, -PI / 2);
  for (const s of [-1, 1]) {
    part(head, SPH, C.eye, 0.055, 0.06, s * 0.022, 0.016, 0.016, 0.016, glow(C.eye));
    rot(part(head, CONE, C.sapSkin, -0.005, 0.055, s * 0.065, 0.025, 0.05, 0.015), s * (PI / 2 - 0.3), 0, 0);
  }
  box(wrist, C.woodLight, 0, 0.06, 0, 0.014, 0.19, 0.014);                    // pickaxe
  box(wrist, C.iron, 0, 0.15, 0, 0.13, 0.02, 0.02, shiny);
  for (const s of [-1, 1]) rot(part(wrist, CONE, C.iron, s * 0.075, 0.15, 0, 0.02, 0.03, 0.02, shiny), 0, 0, -s * PI / 2);
  tintable(P.g, [mat(C.sapSkin), mat(C.sapCloth)]);
  return rig(P, 0.36, { gait: 1.7, stride: 0.55, lean: 0.12, arm: [0.1, 0.6], impact: 1.3, wristRest: -0.1, wristImpact: -3.1 });
}

function shaman() {
  const P = humanoid({ hip: 0.12, legW: 0.035, spread: 0.03, legC: C.shamSkin, footC: C.cloakDark,
    torso: { w: 0.12, d: 0.09, h: 0.11, c: C.cloak }, armLen: 0.1, armW: 0.035, armC: C.cloak, handC: C.shamSkin, headX: 0.015 });
  const { body, head, wrist } = P;
  part(body, CONE, C.cloakDark, 0, -0.04, 0, 0.17, 0.14, 0.17);              // ragged skirt
  for (let i = 0; i < 3; i++) box(body, C.bone, 0.048, 0.07 - Math.abs(i - 1) * 0.012, (i - 1) * 0.025, 0.012, 0.02, 0.01);
  part(head, SPH, C.shamSkin, 0.01, 0.045, 0, 0.09, 0.09, 0.09);
  rot(part(head, CONE, C.cloak, -0.01, 0.075, 0, 0.13, 0.15, 0.12), 0, 0, 0.35); // hood, peak swept back
  rot(part(head, CONE, C.shamSkin, 0.065, 0.035, 0, 0.022, 0.05, 0.022), 0, 0, -PI / 2 - 0.3);
  for (const s of [-1, 1]) part(head, SPH, C.orb, 0.05, 0.055, s * 0.02, 0.014, 0.014, 0.014, glow(C.orb));
  rot(box(head, C.feather, -0.03, 0.11, -0.04, 0.012, 0.07, 0.025), 0.3, 0, 0.4);
  part(wrist, CYL, C.woodDark, 0, 0.06, 0, 0.016, 0.36, 0.016);              // staff
  rot(part(wrist, TORUS, C.woodDark, 0, 0.255, 0, 0.05, 0.05, 0.05), 0, PI / 2, 0);
  const orbM = part(wrist, SPH, C.orb, 0, 0.26, 0, 0.04, 0.04, 0.04, glow(C.orb, 1.4));
  orbM.castShadow = false;
  orbM.material = orbM.material.clone();
  tintable(P.g, [mat(C.cloak), mat(C.shamSkin)]);
  const g = rig(P, 0.36, { gait: 1.5, stride: 0.45, lean: 0.2, arm: [0.1, 0.15], impact: 0.9, wristRest: -0.15, wristImpact: -1.4 });
  g.userData.orb = orbM.material;
  return g;
}

function wolf() {
  const g = new THREE.Group(), root = pivot(g, 0, 0, 0);
  const body = pivot(root, 0, 0.125, 0);
  box(body, C.wolf, -0.02, 0, 0, 0.22, 0.085, 0.085);
  part(body, SPH, C.wolf, 0.065, 0.005, 0, 0.13, 0.115, 0.105);              // chest and ruff
  box(body, C.wolfLight, 0, -0.042, 0, 0.16, 0.025, 0.065);
  box(body, C.wolfDark, -0.03, 0.043, 0, 0.16, 0.012, 0.05);                  // dark back
  const head = pivot(body, 0.12, 0.035, 0);
  box(head, C.wolf, 0.03, 0.01, 0, 0.08, 0.065, 0.07);
  box(head, C.wolf, 0.085, -0.008, 0, 0.065, 0.032, 0.04);                    // snout
  box(head, C.wolfDark, 0.12, -0.0, 0, 0.012, 0.016, 0.02);                   // nose
  const jaw = box(head, C.wolfLight, 0.075, -0.03, 0, 0.06, 0.014, 0.034);
  for (const s of [-1, 1]) {
    part(head, CONE, C.wolfDark, 0.01, 0.055, s * 0.022, 0.022, 0.04, 0.018);
    part(head, SPH, C.eye, 0.065, 0.02, s * 0.021, 0.012, 0.012, 0.012, glow(C.eye));
  }
  const legs = [];
  for (const [x, s] of [[0.065, -1], [0.065, 1], [-0.095, -1], [-0.095, 1]]) {
    const p = pivot(body, x, -0.02, s * 0.034);
    box(p, C.wolf, 0, -0.05, 0, 0.03, 0.105, 0.028);
    box(p, C.wolfDark, 0.01, -0.1, 0, 0.04, 0.012, 0.03);
    legs.push(p);
  }
  const tail = pivot(body, -0.125, 0.02, 0);
  box(tail, C.wolf, -0.035, 0, 0, 0.07, 0.034, 0.034);
  box(tail, C.wolfLight, -0.08, 0, 0, 0.025, 0.028, 0.028);
  tintable(g, [mat(C.wolf)]);
  Object.assign(g.userData, { kind: 'wolf', h: 0.22, phase: nextPhase(), root, body, head, jaw, legs, tail, gait: 2.6 });
  return g;
}

function wraith() {
  const g = new THREE.Group(), root = pivot(g, 0, 0, 0);
  const body = pivot(root, 0, 0, 0);
  part(body, CONE, C.wraith, 0, 0.21, 0, 0.24, 0.3, 0.22, GHOST);           // robe
  part(body, SPH, C.wraith, 0, 0.32, 0, 0.13, 0.13, 0.13, GHOST);           // hood
  rot(part(body, CONE, C.wraith, -0.03, 0.385, 0, 0.06, 0.06, 0.06, GHOST), 0, 0, 0.6);
  part(body, SPH, C.hollow, 0.028, 0.315, 0, 0.09, 0.09, 0.08);              // the dark under the hood
  for (const s of [-1, 1]) part(body, SPH, C.ghostEye, 0.07, 0.325, s * 0.017, 0.016, 0.016, 0.016, glow(C.ghostEye, 2));
  const arms = [];
  for (const s of [-1, 1]) {
    const p = pivot(body, 0.02, 0.27, s * 0.075);
    rot(part(p, CONE, C.wraith, 0, -0.06, 0, 0.05, 0.12, 0.05, GHOST), 0, 0, PI);
    part(p, SPH, C.wraithDark, 0, -0.125, 0, 0.03, 0.04, 0.025, GHOST);
    arms.push(p);
  }
  const hem = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2;
    const p = pivot(body, Math.cos(a) * 0.1, 0.08, Math.sin(a) * 0.1);
    p.rotation.y = -a;                                    // local +x points outward
    box(p, i % 2 ? C.wraith : C.wraithDark, 0, -0.04 - (i % 3) * 0.004, 0, 0.012, 0.08, 0.055, GHOST);
    hem.push({ p, a });
  }
  tintable(g, [mat(C.wraith, GHOST)]);
  Object.assign(g.userData, { kind: 'wraith', h: 0.4, phase: nextPhase(), root, body, arms, hem });
  return g;
}

function dragon() {
  const g = new THREE.Group(), root = pivot(g, 0, 0, 0);
  const body = pivot(root, 0, 0.22, 0);
  part(body, SPH, C.dragon, 0, 0, 0, 0.34, 0.17, 0.17);
  part(body, SPH, C.belly, 0.02, -0.04, 0, 0.26, 0.11, 0.13);
  for (let i = 0; i < 3; i++) part(body, CONE, C.horn, -0.08 + i * 0.08, 0.085, 0, 0.025, 0.04, 0.02);
  const neck = pivot(body, 0.13, 0.04, 0);
  rot(part(neck, CYL, C.dragon, 0.04, 0.07, 0, 0.07, 0.17, 0.07), 0, 0, -0.5);
  const head = pivot(neck, 0.085, 0.145, 0);
  box(head, C.dragon, 0.03, 0, 0, 0.1, 0.065, 0.075);
  box(head, C.dragon, 0.095, -0.008, 0, 0.07, 0.04, 0.055);                   // snout
  const jaw = box(head, C.belly, 0.08, -0.035, 0, 0.08, 0.02, 0.05);
  for (const s of [-1, 1]) {
    rot(part(head, CONE, C.horn, -0.01, 0.045, s * 0.025, 0.02, 0.07, 0.02), 0, 0, 0.9);
    part(head, SPH, C.ember, 0.06, 0.018, s * 0.035, 0.016, 0.016, 0.016, glow(C.ember, 1.6));
  }
  const tail = [];
  let tp = body, tx = -0.15;
  for (let i = 0; i < 3; i++) {
    const p = pivot(tp, tx, i ? 0 : -0.01, 0);
    const w = 0.06 - i * 0.015;
    box(p, C.dragon, -0.05, 0, 0, 0.11, w, w);
    tail.push(p); tp = p; tx = -0.1;
  }
  rot(part(tp, TRI, C.dragonDark, -0.12, 0, 0, 0.07, 0.01, 0.06), 0, -PI / 2, 0).scale.set(0.07, 0.01, 0.07);
  for (const [x, s] of [[0.08, -1], [0.08, 1], [-0.07, -1], [-0.07, 1]]) {
    const p = pivot(body, x, -0.05, s * 0.06);
    p.rotation.z = -0.6;
    box(p, C.dragonDark, 0, -0.05, 0, 0.035, 0.1, 0.035);
  }
  const wings = [];
  for (const s of [-1, 1]) {
    const w = pivot(body, 0.02, 0.06, s * 0.06);
    box(w, C.dragonDark, 0.02, 0, s * 0.11, 0.03, 0.025, 0.22);               // arm
    box(w, C.dragonDark, 0.0, 0, s * 0.28, 0.025, 0.02, 0.17);                 // forearm
    part(w, CONE, C.horn, 0.0, 0, s * 0.375, 0.02, 0.04, 0.02).rotation.x = s * PI / 2;
    rot(part(w, TRI, C.wing, -0.05, 0, s * 0.185, 0.3, 0.008, 0.4, MEMBRANE), 0, s > 0 ? 0 : PI, 0);
    rot(part(w, TRI, C.wing, -0.1, 0, s * 0.23, 0.3, 0.008, 0.22, MEMBRANE), 0, -PI / 2, 0);
    wings.push(w);
  }
  tintable(g, [mat(C.dragon)]);
  Object.assign(g.userData, { kind: 'dragon', h: 0.5, phase: nextPhase(), root, body, neck, head, jaw, tail, wings });
  return g;
}

function siege() {
  const g = new THREE.Group(), root = pivot(g, 0, 0, 0);
  box(root, C.wood, 0, 0.09, 0, 0.4, 0.04, 0.2);                             // bed
  const wheels = [];
  for (const [x, z] of [[0.13, 0.115], [-0.13, 0.115], [0.13, -0.115], [-0.13, -0.115]]) {
    const p = pivot(root, x, 0.07, z);
    rot(part(p, CYL, C.woodDark, 0, 0, 0, 0.14, 0.03, 0.14), PI / 2, 0, 0);
    box(p, C.woodLight, 0, 0, 0, 0.13, 0.022, 0.034);
    wheels.push(p);
  }
  for (const [x, z] of [[0.15, 0.09], [-0.15, 0.09], [0.15, -0.09], [-0.15, -0.09]]) box(root, C.woodDark, x, 0.21, z, 0.03, 0.22, 0.03);
  for (const s of [-1, 1]) rot(box(root, C.woodLight, 0, 0.355, s * 0.06, 0.46, 0.015, 0.15), s * 0.55, 0, 0);
  box(root, C.woodDark, 0, 0.395, 0, 0.48, 0.025, 0.025);                     // ridge
  const log = pivot(root, 0, 0.32, 0);
  for (const x of [-0.1, 0.1]) box(log, C.iron, x, -0.05, 0, 0.008, 0.1, 0.008);
  rot(part(log, CYL, C.wood, 0.02, -0.11, 0, 0.075, 0.42, 0.075), 0, 0, PI / 2);
  rot(part(log, CYL, C.iron, 0.245, -0.11, 0, 0.09, 0.06, 0.09, shiny), 0, 0, PI / 2);
  for (const s of [-1, 1]) part(log, TORUS, C.iron, 0.24, -0.1, s * 0.05, 0.05, 0.05, 0.05, shiny); // ram's horns
  tintable(g, [mat(C.wood), mat(C.woodLight)]);
  Object.assign(g.userData, { kind: 'siege', h: 0.4, phase: nextPhase(), root, wheels, log, spin: 0, lastT: null });
  return g;
}

const BUILD = { goblin, orc, skeleton, troll, wraith, ogre, dragon, wolf, sapper, shaman, siege };
export function makeMonster(type) {
  const g = (BUILD[type] || goblin)();
  g.userData.type = BUILD[type] ? type : 'goblin';
  return g;
}

// ---------- the knight ----------
export function makeKnight() {
  const P = humanoid({ hip: 0.11, legW: 0.04, spread: 0.03, legC: C.steel, footC: C.steelDark,
    torso: { w: 0.11, d: 0.075, h: 0.095, c: C.steel }, armLen: 0.09, armW: 0.034, armC: C.steel, handC: C.steelDark });
  const { body, head, wrist, arms } = P;
  box(body, C.tabard, 0, 0.035, 0, 0.083, 0.13, 0.095);
  box(body, C.gold, 0.043, 0.055, 0, 0.004, 0.04, 0.012);                    // the gold mark
  box(body, C.gold, 0.043, 0.062, 0, 0.004, 0.012, 0.036);
  box(body, C.belt, 0, 0.0, 0, 0.088, 0.014, 0.1);
  for (const s of [-1, 1]) part(body, SPH, C.steel, 0, 0.09, s * 0.062, 0.05, 0.04, 0.05, shiny);
  part(head, CYL, C.steel, 0.005, 0.04, 0, 0.085, 0.075, 0.085, shiny);
  part(head, SPH, C.steel, 0.005, 0.078, 0, 0.085, 0.055, 0.085, shiny);
  box(head, '#1a1c22', 0.047, 0.045, 0, 0.006, 0.01, 0.055);                 // visor slit
  rot(box(head, C.plume, -0.01, 0.105, 0, 0.06, 0.025, 0.012), 0, 0, 0.3);
  box(arms[0], C.tabard, 0, -0.06, -0.025, 0.075, 0.09, 0.012);
  part(arms[0], SPH, C.gold, 0, -0.06, -0.033, 0.025, 0.025, 0.012, shiny);
  part(wrist, SPH, C.gold, 0, -0.02, 0, 0.016, 0.016, 0.016, shiny);
  box(wrist, C.belt, 0, 0.0, 0, 0.012, 0.03, 0.012);
  box(wrist, C.gold, 0, 0.018, 0, 0.012, 0.008, 0.05, shiny);
  box(wrist, C.steel, 0, 0.08, 0, 0.006, 0.115, 0.02, shiny);
  tintable(P.g, [mat(C.tabard)]);
  const g = rig(P, 0.32, { gait: 1.8, stride: 0.55, lean: 0.04, arm: [0.25, 0.3], impact: 1.4, wristRest: -0.7, wristImpact: -3.3 });
  g.userData.knight = true;
  return g;
}

// ---------- a cut-down skeleton ----------
export function makeBones() {
  const g = new THREE.Group(), root = pivot(g, 0, 0, 0);
  const skull = pivot(root, 0.04, 0.03, 0.02);
  skull.rotation.set(0.3, 0.6, 0.2);
  part(skull, SPH, C.bone, 0, 0, 0, 0.07, 0.06, 0.065);
  for (const s of [-1, 1]) part(skull, SPH, C.socket, 0.027, 0.006, s * 0.014, 0.02, 0.02, 0.02);
  rot(box(root, C.bone, 0.075, 0.008, -0.01, 0.04, 0.016, 0.05), 0, 0.9, 0.1);  // jaw, fallen off
  rot(box(root, C.bone, -0.04, 0.02, -0.03, 0.06, 0.03, 0.07), 0.25, 0.4, 0);  // ribcage
  for (const z of [-0.01, 0.015]) rot(box(root, C.socket, -0.04, 0.034, -0.03 + z * 0.4, 0.062, 0.006, 0.01), 0.25, 0.4, 0);
  for (const [x, z, ry, len] of [[0, -0.07, 0.3, 0.12], [-0.02, 0.05, -0.8, 0.11], [0.06, 0.07, 1.6, 0.09], [-0.08, 0.02, 2.2, 0.1]]) {
    const b = pivot(root, x, 0.008, z);
    b.rotation.y = ry;
    box(b, C.bone, 0, 0, 0, len, 0.014, 0.014);
    for (const e of [-1, 1]) part(b, SPH, C.bone, e * len / 2, 0.002, 0, 0.026, 0.022, 0.026);
  }
  rot(box(root, C.boneDark, -0.09, 0.01, -0.06, 0.04, 0.02, 0.07), 0, 0.5, 0);  // pelvis
  Object.assign(g.userData, { kind: 'bones', h: 0.06, root });
  root.position.y = 0.02;
  return g;
}

// ---------- animation ----------
const lerp = (a, b, k) => a + (b - a) * k;

function poseBiped(g, t, s, u) {
  const mv = s.moving ? 1 : 0, a = Math.max(0, Math.min(1, s.attack || 0)), k = Math.pow(a, 0.6);
  const ph = t * u.gait * PI * 2 + u.phase;
  const sw = Math.sin(ph) * u.stride * mv;
  u.legs[0].rotation.z = sw; u.legs[1].rotation.z = -sw;
  const breathe = Math.sin(t * 2 + u.phase) * 0.004 * u.h;
  u.root.position.set(k * 0.08 * u.h, mv * Math.abs(Math.cos(ph)) * u.bob * u.h + breathe, 0);
  u.root.rotation.set(0, 0, 0);
  u.body.rotation.z = -u.lean - k * 0.3 + mv * Math.sin(ph * 2) * 0.03;
  u.arms[0].rotation.z = u.arm[0] - sw * 0.7;
  u.arms[1].rotation.z = lerp(u.arm[1] + sw * 0.35, u.impact, k);
  u.wrist.rotation.z = lerp(u.wristRest, u.wristImpact, k);
  u.head.rotation.set(0, Math.sin(t * 0.7 + u.phase) * 0.15 * (1 - k), 0);
  if (u.orb) u.orb.emissiveIntensity = 1.2 + Math.sin(t * 3 + u.phase) * 0.6 + a * 1.5;
  if (u.knight && s.dead) {                               // down on its side, still
    u.legs[0].rotation.z = 0.2; u.legs[1].rotation.z = -0.1;
    u.arms[0].rotation.z = 0.4; u.arms[1].rotation.z = 0.9; u.wrist.rotation.z = -0.4;
    u.body.rotation.z = 0; u.head.rotation.set(0, 0, 0);
    u.root.rotation.set(PI / 2, 0, 0);
    u.root.position.set(0, 0.09, -u.h / 2);
  }
}

function poseWolf(g, t, s, u) {
  const mv = s.moving ? 1 : 0, a = Math.max(0, Math.min(1, s.attack || 0));
  const ph = t * u.gait * PI * 2 + u.phase;
  const L = u.legs;
  L[0].rotation.z = Math.sin(ph) * 0.75 * mv;
  L[1].rotation.z = Math.sin(ph - 0.35) * 0.75 * mv;
  L[2].rotation.z = Math.sin(ph + PI) * 0.75 * mv;
  L[3].rotation.z = Math.sin(ph + PI - 0.35) * 0.75 * mv;
  u.body.rotation.z = Math.sin(ph) * 0.12 * mv - a * 0.15;
  u.root.position.set(a * 0.05, Math.abs(Math.sin(ph)) * 0.02 * mv + Math.sin(t * 2.2 + u.phase) * 0.0015, 0);
  u.head.rotation.z = -a * 0.35 + (1 - mv) * Math.sin(t * 0.9 + u.phase) * 0.06;
  u.jaw.rotation.z = a * 0.6;
  u.jaw.position.y = -0.03 - a * 0.008;
  u.tail.rotation.set(Math.sin(t * (mv ? 10 : 3) + u.phase) * 0.3, 0, mv ? 0.25 : 0.7);
}

function poseWraith(g, t, s, u) {
  const mv = s.moving ? 1 : 0, a = Math.max(0, Math.min(1, s.attack || 0));
  u.root.position.set(a * 0.04, 0.015 + Math.sin(t * 1.8 + u.phase) * 0.015, 0);
  u.body.rotation.z = -mv * 0.15 - a * 0.2;
  u.arms.forEach((p, i) => { p.rotation.z = 0.9 + a * 0.7 + Math.sin(t * 2.5 + i * 1.7 + u.phase) * 0.12; });
  for (let i = 0; i < u.hem.length; i++) {
    const { p, a: ang } = u.hem[i];
    const trail = mv * Math.max(0, -Math.cos(ang)) * 0.5;
    p.rotation.z = 0.2 + trail + Math.sin(t * 5 + i * 1.3 + u.phase) * 0.3;
  }
}

function poseDragon(g, t, s, u) {
  const a = Math.max(0, Math.min(1, s.attack || 0)), mv = s.moving ? 1 : 0;
  const ph = t * (mv ? 3.2 : 2.4) * PI * 2 * 0.5 + u.phase;
  const flap = Math.sin(ph);
  u.wings.forEach((w, i) => { const sd = i ? 1 : -1; w.rotation.x = -sd * (0.3 + flap * 0.6); });
  u.root.position.set(a * 0.04, -flap * 0.02 + 0.02, 0);
  u.body.rotation.z = mv * 0.06 + Math.sin(ph + 1) * 0.04;
  u.neck.rotation.z = -a * 0.5 + Math.sin(t * 1.3 + u.phase) * 0.06;
  u.head.rotation.z = a * 0.25;
  u.jaw.rotation.z = a * 0.5;
  u.tail.forEach((p, i) => { p.rotation.y = Math.sin(t * 2.5 - i * 0.9 + u.phase) * 0.25; p.rotation.z = 0.12; });
}

function poseSiege(g, t, s, u) {
  const a = Math.max(0, Math.min(1, s.attack || 0)), mv = s.moving ? 1 : 0;
  const dt = u.lastT == null ? 0 : Math.max(0, Math.min(0.1, t - u.lastT));
  u.lastT = t;
  u.spin += mv * dt * 6.4;
  for (const w of u.wheels) w.rotation.z = -u.spin;
  u.log.rotation.z = a * 0.55 * Math.cos((1 - a) * PI * 3) + mv * Math.sin(t * 3 + u.phase) * 0.06;
  u.root.position.y = mv * Math.abs(Math.sin(u.spin * 2)) * 0.004;
}

export function animate(g, t, s = {}) {
  const u = g.userData;
  if (!u || !u.kind) return;
  if (u.kind === 'biped') poseBiped(g, t, s, u);
  else if (u.kind === 'wolf') poseWolf(g, t, s, u);
  else if (u.kind === 'wraith') poseWraith(g, t, s, u);
  else if (u.kind === 'dragon') poseDragon(g, t, s, u);
  else if (u.kind === 'siege') poseSiege(g, t, s, u);
  if (u.tint) {
    const h = Math.max(0, Math.min(1, s.hurt || 0)) * 0.75;
    for (const m of u.tint) m.emissive.copy(m.userData.base).lerp(HURT, h);
  }
}
