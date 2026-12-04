/* The Wizard's Muddle: the room. A stone study open at the front like a dollhouse: two
   bookcases, the moonlit window and its sill, the desk, the cauldron on its fire, two little
   wall shelves, a rug, a star chart, herbs drying from the beam, and the owl on its perch
   over the window. Everything is built in code from kit.js parts (finished like the things,
   toon fills and ink lines); the stone, the floorboards, the rug, the chart and the night
   sky are painted on canvases. The shapes match sim.js's solid room exactly. */

import * as THREE from 'three';
import * as K from './kit.js';
import { finish, GRADIENT } from './models.js';
import { ROOM, CASES, CASE, PLANKS, BOARD, BOOKS, RAIL, SILL, WINDOW, DESK, CAULDRON, WALL_SHELF } from './sim.js';

// ---------- constants ----------
const { WOOD, BRASS, INK } = K;
const STONE = '#3e3456';
export const FRONT = 0.3;       // how far the floor runs past the room's open front, to its dark edge
const hash = (a, b, c = 0) => { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 2147483647)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

function canvas(w, h, paint) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const texMat = (map, extra) => new THREE.MeshToonMaterial({ map, gradientMap: GRADIENT, ...(extra || {}) });

// ---------- painted surfaces ----------
// stone blocks, a 2 x 2 unit tile
function stoneTex() {
  const t = canvas(512, 512, (c, w, h) => {
    c.fillStyle = STONE; c.fillRect(0, 0, w, h);
    const rows = 6, bh = h / rows;
    for (let r = 0; r < rows; r++) {
      const n = 4, bw = w / n, off = r % 2 ? bw / 2 : 0;
      for (let i = -1; i < n + 1; i++) {
        const x = i * bw + off, k = hash(i, r, 3);
        c.beginPath(); c.roundRect(x + 4, r * bh + 4, bw - 8, bh - 8, 14);
        c.fillStyle = `rgb(${66 + k * 22},${56 + k * 16},${92 + k * 20})`; c.fill();
        c.strokeStyle = 'rgba(20,14,34,0.55)'; c.lineWidth = 5; c.stroke();
        c.fillStyle = 'rgba(255,255,255,0.05)'; c.fillRect(x + 12, r * bh + 10, bw - 30, 6);
      }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function floorTex() {
  const t = canvas(512, 512, (c, w, h) => {
    const n = 6, bh = h / n;
    for (let r = 0; r < n; r++) {
      const k = hash(r, 9, 1);
      c.fillStyle = `rgb(${86 + k * 16},${56 + k * 10},${42 + k * 8})`; c.fillRect(0, r * bh, w, bh);
      c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(0, r * bh, w, 4);
      for (let j = 0; j < 2; j++) { const x = hash(r, j, 7) * w; c.fillRect(x, r * bh, 4, bh); }
      c.strokeStyle = 'rgba(0,0,0,0.12)'; c.lineWidth = 2;
      for (let j = 0; j < 3; j++) { c.beginPath(); const y = r * bh + 18 + j * 22; c.moveTo(0, y); c.bezierCurveTo(w * 0.3, y + 6, w * 0.6, y - 6, w, y + 2); c.stroke(); }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function rugTex() {
  return canvas(512, 512, (c, w) => {
    const m = w / 2;
    c.beginPath(); c.arc(m, m, m - 4, 0, Math.PI * 2); c.fillStyle = '#6b2e57'; c.fill();
    c.lineWidth = 8; c.strokeStyle = INK; c.stroke();
    c.beginPath(); c.arc(m, m, m - 30, 0, Math.PI * 2); c.lineWidth = 10; c.strokeStyle = '#d9a64a'; c.stroke();
    c.setLineDash([18, 22]); c.beginPath(); c.arc(m, m, m - 80, 0, Math.PI * 2); c.lineWidth = 6; c.strokeStyle = 'rgba(217,166,74,0.6)'; c.stroke(); c.setLineDash([]);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, x = m + Math.cos(a) * (m - 130), y = m + Math.sin(a) * (m - 130);
      c.beginPath();
      for (let k = 0; k < 8; k++) { const r = k % 2 ? 6 : 20, b = (k / 8) * Math.PI * 2; c.lineTo(x + Math.cos(b) * r, y + Math.sin(b) * r); }
      c.fillStyle = 'rgba(240,200,110,0.8)'; c.fill();
    }
    c.beginPath(); c.arc(m, m, 46, 0, Math.PI * 2); c.fillStyle = 'rgba(240,200,110,0.5)'; c.fill();
  });
}
function skyTex() {
  return canvas(512, 512, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#16204a'); g.addColorStop(0.6, '#2c3f86'); g.addColorStop(1, '#5a6fb5');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { c.fillStyle = `rgba(255,255,230,${0.4 + hash(i, 3, 9) * 0.6})`; const s = 2 + hash(i, 4, 9) * 2; c.fillRect(hash(i, 1, 9) * w, hash(i, 2, 9) * h * 0.75, s, s); }
    c.beginPath(); c.arc(w * 0.7, h * 0.24, 44, 0, Math.PI * 2); c.fillStyle = '#fff4c8'; c.fill();
    c.beginPath(); c.arc(w * 0.7 - 18, h * 0.24 - 10, 40, 0, Math.PI * 2); c.fillStyle = '#20306a'; c.fill();
    c.fillStyle = '#1b2654';
    c.beginPath(); c.moveTo(0, h * 0.82); c.quadraticCurveTo(w * 0.3, h * 0.68, w * 0.5, h * 0.8); c.quadraticCurveTo(w * 0.7, h * 0.7, w, h * 0.78); c.lineTo(w, h); c.lineTo(0, h); c.fill();
    c.fillRect(w * 0.26, h * 0.6, 26, 90); c.beginPath(); c.moveTo(w * 0.26 - 8, h * 0.6 + 2); c.lineTo(w * 0.26 + 13, h * 0.52); c.lineTo(w * 0.26 + 34, h * 0.6 + 2); c.fill();
    c.fillStyle = '#ffd77a'; c.fillRect(w * 0.26 + 9, h * 0.63, 8, 12);
  });
}
function chartTex() {
  return canvas(256, 320, (c, w, h) => {
    c.fillStyle = '#e8d6aa'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#3c285a'; c.fillRect(14, 14, w - 28, h - 28);
    for (let i = 0; i < 30; i++) { c.fillStyle = '#f4e6b0'; const s = 2 + hash(i, 6, 2) * 3; c.fillRect(24 + hash(i, 5, 2) * (w - 48), 24 + hash(i, 7, 2) * (h - 48), s, s); }
    c.strokeStyle = 'rgba(244,230,176,0.7)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(50, 80); c.lineTo(100, 60); c.lineTo(150, 100); c.lineTo(200, 76); c.moveTo(60, 230); c.lineTo(110, 255); c.lineTo(180, 215); c.stroke();
    c.beginPath(); c.arc(w / 2, h / 2, 60, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.arc(w / 2, h / 2, 30, 0, Math.PI * 2); c.stroke();
  });
}

// ---------- furniture ----------
function bookcase(g, c) {
  const z0 = ROOM.z0, d = CASE.d, zc = z0 + d / 2, w = c.x1 - c.x0, xc = (c.x0 + c.x1) / 2;
  K.box(g, '#2e1b18', xc, CASE.h / 2, z0 + 0.03, w - 0.1, CASE.h - 0.1, 0.06, { ink: false });      // the dark back
  K.box(g, WOOD.mid, c.x0 + CASE.side / 2, CASE.h / 2, zc, CASE.side, CASE.h, d);
  K.box(g, WOOD.mid, c.x1 - CASE.side / 2, CASE.h / 2, zc, CASE.side, CASE.h, d);
  K.box(g, WOOD.light, xc, CASE.h - BOARD / 2, zc + 0.02, w + 0.12, BOARD, d + 0.08);
  K.box(g, WOOD.dark, xc, CASE.h + 0.08, zc, w - 0.2, 0.06, d - 0.1);
  // the cupboard below the first shelf: two doors and their knobs
  K.box(g, WOOD.mid, xc, CASE.plinth / 2, zc, w - CASE.side * 2, CASE.plinth, d);
  for (const s of [-1, 1]) {
    K.box(g, WOOD.light, xc + s * (w / 4 - 0.04), CASE.plinth / 2, z0 + d + 0.012, w / 2 - 0.26, CASE.plinth - 0.24, 0.03);
    K.ball(g, BRASS.mid, xc + s * 0.12, CASE.plinth / 2, z0 + d + 0.05, 0.045);
  }
  for (const y of PLANKS.slice(1)) K.box(g, WOOD.light, xc, y - BOARD / 2, zc + 0.01, w - CASE.side * 2, BOARD, d + 0.02);
  for (const y of PLANKS) K.box(g, WOOD.edge, xc, y + RAIL.h / 2, z0 + d - RAIL.d / 2, w - CASE.side * 2, RAIL.h, RAIL.d);
  // the painted books at the back of each shelf, dark so they never pass for a thing
  for (const [j, y] of PLANKS.entries()) {
    let x = c.x0 + CASE.side + 0.03;
    for (let i = 0; x < c.x1 - CASE.side - 0.12; i++) {
      const k = hash(i, j, c.x0 * 10), bw = 0.07 + k * 0.08, bh = BOOKS.h * (0.62 + hash(i, j, 5) * 0.38);
      const col = ['#3b2a3e', '#2f3448', '#41302a', '#2f3b33', '#463042'][Math.floor(hash(i, j, 8) * 5)];
      if (hash(i, j, 11) < 0.12 && x < c.x1 - 0.6) { x += 0.12; continue; }       // a gap now and then
      K.box(g, col, x + bw / 2, y + bh / 2, z0 + 0.06 + BOOKS.d / 2, bw - 0.012, bh, BOOKS.d, { ink: false });
      x += bw;
    }
  }
}
function desk(g) {
  const { x0, x1, z0, z1, y, leg } = DESK, xc = (x0 + x1) / 2, zc = (z0 + z1) / 2;
  K.box(g, WOOD.light, xc, y - 0.05, zc, x1 - x0, 0.1, z1 - z0);
  for (const x of [x0 + leg / 2 + 0.04, x1 - leg / 2 - 0.04]) for (const z of [z0 + leg / 2 + 0.04, z1 - leg / 2 - 0.04])
    K.box(g, WOOD.dark, x, (y - 0.1) / 2, z, leg, y - 0.1, leg);
  K.box(g, WOOD.mid, xc - 0.5, y - 0.26, z1 - 0.07, 1.1, 0.28, 0.1);              // a drawer
  K.ball(g, BRASS.mid, xc - 0.5, y - 0.26, z1 - 0.01, 0.04);
  K.box(g, WOOD.mid, xc, y - 0.17, z0 + 0.05, x1 - x0 - 0.3, 0.14, 0.06);
}
function cauldron(g) {
  const { x, z, r, h } = CAULDRON;
  K.lathe(g, '#24242e', x, 0.02, z, [[0, 0.05], [r * 0.5, 0.06], [r * 0.9, h * 0.3], [r, h * 0.55], [r * 0.95, h * 0.82], [r * 0.86, h * 0.98], [r * 0.82, h]], { seg: 24 });
  K.torus(g, '#33333f', x, h, z, r * 0.86, 0.06, { seg: 28 });
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.5; K.box(g, '#1c1c24', x + Math.cos(a) * r * 0.6, 0.06, z + Math.sin(a) * r * 0.6, 0.12, 0.14, 0.12); }
  for (const s of [-1, 1]) K.torus(g, '#33333f', x + s * r * 0.98, h * 0.8, z, 0.12, 0.025, { rz: Math.PI / 2, seg: 12 });
  K.ball(g, '#2d2d38', x - r * 0.45, h * 0.6, z + r * 0.75, 0.09, 0.2, 0.05, { ink: false });   // a shine
  K.cyl(g, '#62d84a', x, h - 0.03, z, r * 0.8, r * 0.8, 0.02, { glow: true, seg: 28 });
  K.cyl(g, '#b8ff8a', x, h - 0.015, z, r * 0.5, r * 0.5, 0.01, { glow: true, seg: 28 });
  for (let i = 0; i < 6; i++) { const a = i * 1.7, k = 0.2 + (i % 3) * 0.18; K.ball(g, '#c8ffa0', x + Math.cos(a) * r * k, h + 0.02, z + Math.sin(a) * r * k, 0.05, 0.05, 0.05, { glow: true, live: 'brew' }); }
  // the fire beneath, peeping out at the front
  for (const [dx, s] of [[-0.25, 0.8], [0.05, 1], [0.3, 0.75]]) K.cyl(g, '#ffb347', x + dx, 0.13 * s, z + r * 0.72, 0, 0.09 * s, 0.26 * s, { glow: true, live: 'flame', seg: 7 });
  for (const a of [-0.4, 0.4]) K.cyl(g, WOOD.mid, x, 0.06, z + r * 0.7, 0.05, 0.05, 0.7, { rz: Math.PI / 2, ry: a });
}
function wallShelves(g) {
  const { x0, x1, d, ys } = WALL_SHELF, z0 = ROOM.z0, xc = (x0 + x1) / 2;
  for (const y of ys) {
    K.box(g, WOOD.light, xc, y - 0.04, z0 + d / 2, x1 - x0, 0.08, d);
    K.box(g, WOOD.edge, xc, y + RAIL.h / 2, z0 + d - RAIL.d / 2, x1 - x0, RAIL.h, RAIL.d);
    for (const x of [x0 + 0.16, x1 - 0.16]) K.slab(g, WOOD.dark, x, y - 0.08, z0 + d / 2 - 0.04, [[0, 0], [0.0, -0.32], [0.3, 0]], 0.05, { ry: -Math.PI / 2 });
  }
}
function windowFrame(g) {
  const { x0, x1, y0, y1 } = WINDOW, xc = (x0 + x1) / 2, r = (x1 - x0) / 2, yArc = y1 - r, z = ROOM.z0 - 0.02;
  const pts = [];
  for (let i = 0; i <= 16; i++) { const a = Math.PI - (i / 16) * Math.PI; pts.push([xc + Math.cos(a) * r, yArc + Math.sin(a) * r, z]); }
  K.tube(g, WOOD.mid, [[x0, y0, z], [x0, yArc, z], ...pts, [x1, yArc, z], [x1, y0, z]], 0.08, { steps: 60 });
  K.box(g, WOOD.mid, xc, (y0 + y1) / 2, z, 0.08, y1 - y0, 0.08);
  K.box(g, WOOD.mid, xc, y0 + (yArc - y0) * 0.75, z, x1 - x0, 0.07, 0.08);
  K.box(g, WOOD.edge, xc, SILL.y - 0.07, ROOM.z0 + SILL.d / 2, SILL.x1 - SILL.x0, 0.14, SILL.d);
  K.box(g, WOOD.light, xc, SILL.y + RAIL.h / 2, ROOM.z0 + SILL.d - RAIL.d / 2, SILL.x1 - SILL.x0, RAIL.h, RAIL.d);
}
function beam(g) {
  K.box(g, WOOD.mid, 0, ROOM.h - 0.2, ROOM.z0 + 0.25, ROOM.x1 - ROOM.x0, 0.36, 0.5);
  for (let i = 0; i < 7; i++) {
    const x = -2.9 + i * 0.95;
    if (x > WINDOW.x0 - 0.2 && x < WINDOW.x1 + 0.2) continue;
    const z = ROOM.z0 + 0.55, top = ROOM.h - 0.38;
    K.cyl(g, '#c9b48a', x, top - 0.12, z, 0.008, 0.008, 0.24, { ink: false });
    for (let k = 0; k < 6; k++) {
      const a = (k - 2.5) * 0.25;
      K.tube(g, i % 2 ? '#7aa55a' : '#a77fbf', [[x, top - 0.24, z], [x + Math.sin(a) * 0.12, top - 0.5, z + Math.cos(a * 3) * 0.04], [x + Math.sin(a) * 0.2, top - 0.75 - (k % 2) * 0.06, z + 0.03]], 0.022, { ink: false, steps: 10, seg: 5 });
    }
    K.box(g, '#c4413c', x, top - 0.24, z, 0.1, 0.06, 0.06, { ink: false });
  }
}
// the owl on a perch over the window: it sets the riddles
export function owl() {
  const g = new THREE.Group(), body = new THREE.Group(), raw = new THREE.Group();
  K.ball(raw, '#8a6248', 0, 0.42, 0, 0.3, 0.38, 0.26);
  K.ball(raw, '#e8cfa6', 0, 0.34, 0.12, 0.2, 0.24, 0.16, { ink: false });
  for (const s of [-1, 1]) {
    K.ball(raw, '#f6ead2', s * 0.12, 0.6, 0.2, 0.11, 0.11, 0.06);
    K.ball(raw, INK, s * 0.12, 0.6, 0.255, 0.055, 0.055, 0.02, { ink: false });
    K.ball(raw, '#ffffff', s * 0.12 + 0.02, 0.62, 0.27, 0.018, 0.018, 0.01, { ink: false });
    K.cyl(raw, '#8a6248', s * 0.2, 0.84, 0.02, 0, 0.07, 0.16, { rz: -s * 0.4 });
    K.ball(raw, '#7a5440', s * 0.27, 0.4, 0.02, 0.08, 0.26, 0.16, { rz: s * 0.15 });
  }
  K.cyl(raw, '#f0b23a', 0, 0.5, 0.27, 0, 0.04, 0.1, { rx: Math.PI, seg: 6 });
  for (const s of [-1, 1]) K.ball(raw, '#f0b23a', s * 0.08, 0.06, 0.12, 0.06, 0.03, 0.06, { ink: false });
  body.add(finish(raw));
  g.add(body);
  const perch = new THREE.Group();
  K.cyl(perch, WOOD.mid, 0, 0.02, 0.02, 0.05, 0.05, 1.1, { rz: Math.PI / 2 });
  for (const s of [-1, 1]) K.box(perch, WOOD.dark, s * 0.5, 0.02, -0.18, 0.06, 0.06, 0.4);
  g.add(finish(perch));
  g.userData.body = body;
  return g;
}

// ---------- the whole room ----------
export function buildRoom() {
  const g = new THREE.Group();
  const stone = stoneTex();
  // the back wall, with an arched hole for the window
  const { x0, x1, y0, y1 } = WINDOW, r = (x1 - x0) / 2, yArc = y1 - r;
  const wall = new THREE.Shape([new THREE.Vector2(ROOM.x0, 0), new THREE.Vector2(ROOM.x1, 0), new THREE.Vector2(ROOM.x1, ROOM.h), new THREE.Vector2(ROOM.x0, ROOM.h)]);
  const hole = new THREE.Path();
  hole.moveTo(x0, y0); hole.lineTo(x1, y0); hole.lineTo(x1, yArc); hole.absarc((x0 + x1) / 2, yArc, r, 0, Math.PI, false); hole.lineTo(x0, y0);
  wall.holes.push(hole);
  const wgeo = new THREE.ShapeGeometry(wall, 24);
  const uv = wgeo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 2, uv.getY(i) / 2);
  const back = new THREE.Mesh(wgeo, texMat(stone));
  back.position.z = ROOM.z0; back.receiveShadow = true;
  g.add(back);
  // the window's depth: a stone reveal round the hole, and the sky beyond
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0 + 0.6, y1 - y0 + 0.6), new THREE.MeshBasicMaterial({ map: skyTex() }));
  sky.position.set((x0 + x1) / 2, (y0 + y1) / 2, ROOM.z0 - 0.5);
  g.add(sky);
  const revealShape = new THREE.Shape(hole.getPoints(32));
  const reveal = new THREE.Mesh(new THREE.ExtrudeGeometry(revealShape, { depth: 0.45, bevelEnabled: false }), [new THREE.MeshBasicMaterial({ visible: false }), new THREE.MeshToonMaterial({ color: '#2e2742', gradientMap: GRADIENT, side: THREE.BackSide })]);   // sides only: the caps would hide the sky
  reveal.position.z = ROOM.z0 - 0.47;
  g.add(reveal);
  // side walls, a shade darker
  for (const s of [-1, 1]) {
    const t = stone.clone(); t.needsUpdate = true; t.repeat.set((ROOM.z1 - ROOM.z0 + 1) / 2, ROOM.h / 2);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.z1 - ROOM.z0 + 1, ROOM.h), texMat(t, { color: '#c9c0dc' }));
    m.rotation.y = -s * Math.PI / 2; m.position.set(s > 0 ? ROOM.x1 : ROOM.x0, ROOM.h / 2, (ROOM.z0 + ROOM.z1 + 1) / 2);
    m.receiveShadow = true;
    g.add(m);
  }
  // the floor, and its rug
  const ft = floorTex(); ft.repeat.set((ROOM.x1 - ROOM.x0) / 2.4, (ROOM.z1 - ROOM.z0 + FRONT) / 2.4);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.x1 - ROOM.x0, ROOM.z1 - ROOM.z0 + FRONT), texMat(ft));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, (ROOM.z0 + ROOM.z1 + FRONT) / 2); floor.receiveShadow = true;
  g.add(floor);
  const rug = new THREE.Mesh(new THREE.CircleGeometry(1, 48), texMat(rugTex(), { transparent: true }));
  rug.rotation.x = -Math.PI / 2; rug.scale.set(2.9, 1.9, 1); rug.position.set(0.2, 0.006, 0.7); rug.receiveShadow = true;
  g.add(rug);
  // the floor's front edge, so the dollhouse has a lip
  const lip = new THREE.Group();
  K.box(lip, WOOD.dark, 0, -0.15, ROOM.z1 + FRONT - 0.06, ROOM.x1 - ROOM.x0 + 0.2, 0.3, 0.12);
  g.add(finish(lip));
  // the star chart above the desk
  const chart = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.5), texMat(chartTex()));
  chart.position.set(-2.45, 3.6, ROOM.z0 + 0.02); chart.rotation.z = 0.03;
  g.add(chart);

  const furn = new THREE.Group();
  for (const c of CASES) bookcase(furn, c);
  desk(furn); cauldron(furn); wallShelves(furn); windowFrame(furn); beam(furn);
  const f = finish(furn);
  f.traverse((m) => { if (m.isMesh && !m.userData.glow) m.receiveShadow = true; });
  g.add(f);

  const o = owl();
  o.position.set((x0 + x1) / 2, y1 + 0.14, ROOM.z0 + 0.32);
  g.add(o);
  g.userData.owl = o;
  return g;
}
