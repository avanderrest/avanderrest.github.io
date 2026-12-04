// The page: the cave draws, the blob is born out of the goo, a push moves it, a drip grows
// it and the HUD follows, a squeeze through the real page loses a size, the camera follows,
// and every cave's painted rock builds.
const W = window.__wax;
const problems = [];
const S = W.S;
W.load(0);
if (S.phase !== 'birth') problems.push('a cave did not start with the birth');
W.born();
if (S.phase !== 'play') problems.push(`after the birth the phase is ${S.phase}`);
const x0 = S.blob.x;
W.push(1, 0, 40);
if (!(S.blob.x > x0 + 20)) problems.push(`a push right moved the blob ${Math.round(S.blob.x - x0)} px`);
// float to the nearest drip
const d = S.map.drips.slice().sort((a, b) => Math.hypot(a.x - S.blob.x, a.y - S.blob.y) - Math.hypot(b.x - S.blob.x, b.y - S.blob.y))[0];
const size0 = S.size;
for (let i = 0; i < 900 && !S.collected.includes(d.id); i++) {
  const dx = d.x - S.blob.x, dy = d.y - S.blob.y, m = Math.hypot(dx, dy) || 1;
  W.push(dx / m, dy / m, 1);
}
if (!S.collected.includes(d.id) || S.size !== size0 + d.amt) problems.push(`the drip was not taken (size ${S.size})`);
await new Promise((r) => setTimeout(r, 150));
const pips = document.querySelectorAll('#hud-size .ww-pip.on').length;
if (pips !== S.size) problems.push(`HUD shows ${pips} pips for size ${S.size}`);
const cx = W.cam.x;
if (Math.abs(cx - S.blob.x) > 400) problems.push(`the camera is ${Math.round(cx - S.blob.x)} px from the blob`);

// cave 2: put the blob beside its first slit and push into it
W.load(1); W.born();
const slit = (() => { for (let y = 0; y < S.map.h; y++) for (let x = 0; x < S.map.w; x++) if (S.map.grid[y][x] === 'S') return { x, y }; })();
W.sim.place({ x: slit.x * 24 - 40, y: (slit.y + 1) * 24, size: 4 });
const before = S.size;
for (let i = 0; i < 300 && S.squeezes === 0; i++) W.push(1, 0, 1);
W.push(0, 0, 60);
if (S.squeezes !== 1 || S.size !== before - 1 || S.blob.x < (slit.x + 1) * 24) problems.push(`squeeze: ${S.squeezes} squeezes, size ${before}->${S.size}, x ${Math.round(S.blob.x)}`);

// every cave builds and draws
let drawn = 0, ms = 0;
for (let i = 0; i < W.LEVELS.length; i++) { const t0 = performance.now(); W.load(i); W.draw(); ms = Math.max(ms, performance.now() - t0); drawn++; }
W.load(0);
const c = document.getElementById('screen');
if (!(c.width > 100 && c.height > 50)) problems.push(`canvas is ${c.width}x${c.height}`);

return JSON.stringify({ pass: !problems.length, detail: (problems.length ? problems.join(' | ') + ' -- ' : '') + `drew ${drawn} caves, slowest load ${Math.round(ms)} ms; canvas ${c.width}x${c.height}; ${W.text()}` });
