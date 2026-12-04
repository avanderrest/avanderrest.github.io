/* The forecast's paper doll, drawn in code: no image files.

   She is one card figure standing square to us, arms a little out, feet together, and
   every garment is cut from the same measurements as her (TORSO, ARM, LEG, FOOT below),
   so a sleeve runs exactly down her arm and a trouser leg exactly down her leg. Nothing
   is stretched or placed by eye. Each garment is its own piece of paper: a white cut
   edge and a soft shadow on whatever is under it. (No fold-over tabs: tried, and they
   looked odd on her.)

       paperDoll(pieces, { id })   one <svg> string, viewBox 280x594 (the same box
                                         as the old pixel doll), overflow visible for the
                                         umbrella and kite. pieces are the forecast's look
                                         words: 'jeans white-socks trainers tee umbrella'
       GARMENTS                          every piece by name: { slot, draw() }
       PIECES                            their names */

// ---------- constants ----------
const CX = 140;
const EDGE = '#fffdf8';            // the paper's white, round every cut piece
const EDGE_W = 7;
const OUTLINE = 3.4;               // the pencil line, in her units (she is shown ~130px tall of 594)
const PENCIL = '#4d3a33';
// Her head, hair, hats and hood are drawn at storybook size and shrunk about her chin,
// a little: between her chunky first look and her painted reference (0.8 looked stretched).
const HEAD_K = 0.9;
const CHIN = 146;
const INK = '#3a2e4f';
const LINE = 'rgba(58, 46, 79, 0.32)';
const SKIN = '#f4cdb0';
const SKIN_SHADE = '#e6b092';
const CHEEK = '#f29a9a';
const HAIR = '#7a4b30';
const HAIR_LIGHT = '#9c6a48';

// Half her width at each height down her body.
const TORSO = [[166, 15], [176, 33], [186, 44], [204, 45], [230, 39], [262, 34], [292, 33], [322, 40], [350, 43], [372, 43]];
// Each leg: [y, centre's distance from the middle, half width].
const LEG = [[340, 21, 21], [450, 19.5, 14.5], [542, 18, 10.5]];
// Each arm runs from the shoulder joint (sx, sy) to the wrist (wx, wy), w0 to w1 half wide.
const ARM = { sx: 37, sy: 190, wx: 70, wy: 338, w0: 13, w1: 8 };
// Feet hang from the ankles at y, turned out a little.
const FOOT = { x: 17.5, y: 540, turn: 8 };

// ---------- geometry ----------
let ID = 'pdp';
const url = (name) => `url(#${ID}-${name})`;
const r1 = (v) => Math.round(v * 10) / 10;
const P = (pts) => 'M' + pts.map(([x, y]) => r1(x) + ' ' + r1(y)).join('L') + 'Z';
const open = (pts) => 'M' + pts.map(([x, y]) => r1(x) + ' ' + r1(y)).join('L');
const mirror = (pts) => pts.map(([x, y]) => [2 * CX - x, y]);
const lerp = (a, b, t) => a + (b - a) * t;

// A closed Catmull-Rom curve through the points: for her, her hair and anything soft.
function smooth(pts) {
  const n = pts.length;
  const g = (i) => pts[(i + n) % n];
  let d = `M${r1(pts[0][0])} ${r1(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [g(i - 1), g(i), g(i + 1), g(i + 2)];
    d += `C${r1(p1[0] + (p2[0] - p0[0]) / 6)} ${r1(p1[1] + (p2[1] - p0[1]) / 6)} ` +
      `${r1(p2[0] - (p3[0] - p1[0]) / 6)} ${r1(p2[1] - (p3[1] - p1[1]) / 6)} ${r1(p2[0])} ${r1(p2[1])}`;
  }
  return d + 'Z';
}
const ellipseD = (x, y, rx, ry = rx) => `M${r1(x - rx)} ${r1(y)}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`;
function rectD(x, y, w, h, r = 0) {
  if (!r) return `M${r1(x)} ${r1(y)}h${r1(w)}v${r1(h)}h${r1(-w)}Z`;
  return `M${r1(x + r)} ${r1(y)}h${r1(w - 2 * r)}a${r} ${r} 0 0 1 ${r} ${r}v${r1(h - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${r}` +
    `h${r1(-(w - 2 * r))}a${r} ${r} 0 0 1 ${-r} ${-r}v${r1(-(h - 2 * r))}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
}

function interp(table, y, col = 1) {
  if (y <= table[0][0]) return table[0][col];
  for (let i = 1; i < table.length; i++) {
    if (y <= table[i][0]) {
      const a = table[i - 1], b = table[i];
      return lerp(a[col], b[col], (y - a[0]) / (b[0] - a[0]));
    }
  }
  return table[table.length - 1][col];
}
const hw = (y) => interp(TORSO, y);
const legC = (y) => interp(LEG, y, 1);
const legH = (y) => interp(LEG, y, 2);

// A point on an arm: t runs shoulder (0) to wrist (1), o is across it.
function armFrame(s) {
  const S = [CX + s * ARM.sx, ARM.sy];
  const dx = s * (ARM.wx - ARM.sx), dy = ARM.wy - ARM.sy;
  const L = Math.hypot(dx, dy);
  const d = [dx / L, dy / L];
  return { S, d, n: [-d[1], d[0]], L };
}
function armAt(s, t, o) {
  const { S, d, n, L } = armFrame(s);
  return [S[0] + d[0] * L * t + n[0] * o, S[1] + d[1] * L * t + n[1] * o];
}
const armW = (t) => lerp(ARM.w0, ARM.w1, Math.max(0, Math.min(1, t)));
function armQuad(s, t0, t1, pad, cuff = 0) {
  return [armAt(s, t0, armW(t0) + pad), armAt(s, t1, armW(t1) + pad + cuff),
    armAt(s, t1, -armW(t1) - pad - cuff), armAt(s, t0, -armW(t0) - pad)];
}
const armAngle = (s) => { const { d } = armFrame(s); return Math.atan2(d[1], d[0]) * 180 / Math.PI - 90; };

// A leg from y0 down to y1, widened by pad, flared toward the bottom.
function legPts(s, y0, y1, pad, flare = 0) {
  const ys = [y0, ...LEG.map((l) => l[0]).filter((y) => y > y0 && y < y1), y1];
  const fl = (y) => flare * (y - y0) / Math.max(1, y1 - y0);
  const outer = ys.map((y) => [CX + s * (legC(y) + legH(y) + pad + fl(y)), y]);
  const inner = ys.map((y) => [CX + s * (legC(y) - legH(y) - pad - fl(y) * 0.4), y]).reverse();
  return [...outer, ...inner];
}
const footTf = (s) => `translate(${CX + s * FOOT.x} ${FOOT.y}) rotate(${-s * FOOT.turn})`;

// The body of a top, dress or coat. top: 'crew' | 'v' | 'strap' (from the chest, on
// straps) | 'off' (off the shoulder). gap opens the front, for an open coat.
function bodice({ top = 'crew', yTop = 170, neckW = 16, neckD = 9, bot = 318, pad = 3, flare = 0, flareFrom = 300, gap = 0, gapBot = gap, hem = 3 } = {}) {
  const sx = (y) => hw(y) + pad + Math.max(0, y - flareFrom) * flare;
  const low = top === 'strap' || top === 'off';
  const start = low ? yTop : 178;
  const ys = [start, ...TORSO.map((t) => t[0]).filter((y) => y > start && y < bot), bot];
  const L = ys.map((y) => [CX - sx(y), y]);
  const R = ys.map((y) => [CX + sx(y), y]).reverse();
  const hemPts = [[CX - sx(bot) * 0.5, bot + hem * 0.7], [CX, bot + hem], [CX + sx(bot) * 0.5, bot + hem * 0.7]];
  let neck;   // right to left
  if (low) neck = [[CX + sx(yTop) * 0.45, yTop + 4], [CX, yTop + 6], [CX - sx(yTop) * 0.45, yTop + 4]];
  else if (top === 'v') neck = [[CX + neckW, yTop], [CX, yTop + neckD], [CX - neckW, yTop]];
  else {
    neck = [];
    for (let i = 0; i <= 8; i++) { const f = 1 - i / 4; neck.push([CX + neckW * f, yTop + neckD * (1 - f * f)]); }
  }
  let ds;
  if (!gap) ds = [P([...L, ...hemPts, ...R, ...neck])];
  else {
    const half = [[CX - neckW, yTop], ...L, [CX - sx(bot) * 0.5, bot + hem * 0.7], [CX - gapBot, bot + hem], [CX - gap, yTop + neckD + 34]];
    ds = [P(half), P(mirror(half))];
  }
  const across = (y, inset = 4) => `M${r1(CX - sx(y) + inset)} ${y}H${r1(CX + sx(y) - inset)}`;
  return { ds, sx, neck, across, yTop, bot };
}

// Both sleeves, each with a round cap so it sits over the shoulder.
function sleeves(t1, pad, cuff = 0, t0 = -0.06) {
  const out = [];
  for (const s of [-1, 1]) {
    out.push(P(armQuad(s, t0, t1, pad, cuff)));
    const [x, y] = armAt(s, 0, 0);
    out.push(ellipseD(x, y + 1, ARM.w0 + pad));
  }
  // the lower sleeve again, to go over the garment's body: her arms hang in front of it
  out.over = [-1, 1].map((s) => P(armQuad(s, 0.24, t1, pad, cuff)));
  return out;
}
const acrossArm = (s, t, pad) => open([armAt(s, t, armW(t) + pad - 1.5), armAt(s, t, -armW(t) - pad + 1.5)]);
const alongArm = (s, t0, t1, o) => open([armAt(s, t0, o), armAt(s, t1, o)]);

// Trousers or shorts: a block over the hips and a leg each.
function trousers({ top = 288, bot = 546, pad = 3, flare = 0 } = {}) {
  const sx = (y) => hw(y) + pad;
  const ys = [top, 322, 350, 372];
  const hip = P([...ys.map((y) => [CX - sx(y), y]), ...ys.slice().reverse().map((y) => [CX + sx(y), y])]);
  return [hip, P(legPts(-1, 340, bot, pad, flare)), P(legPts(1, 340, bot, pad, flare))];
}
function skirtD({ top = 288, bot = 418, pad = 3, flare = 0.26 } = {}) {
  const sx = (y) => hw(top) + pad + (y - top) * flare + (y > top ? 4 : 0);
  return P([[CX - sx(top), top], [CX - sx(350), 350], [CX - sx(bot), bot], [CX - sx(bot) * 0.5, bot + 4], [CX, bot + 5],
    [CX + sx(bot) * 0.5, bot + 4], [CX + sx(bot), bot], [CX + sx(350), 350], [CX + sx(top), top]]);
}

// ---------- drawing ----------
// One piece of paper: every shape's white cut edge first, then the shapes, then details
// (stitches, buttons) on top, with a soft shadow on whatever lies under it.
function layer(shapes, details = '', { shadow = true, edge = true } = {}) {
  const at = (s) => (s.tf ? ` transform="${s.tf}"` : '') + (s.rule ? ` fill-rule="${s.rule}"` : '');
  const edges = edge ? shapes.map((s) => s.stroke
    ? `<path d="${s.d}"${at(s)} fill="none" stroke="${EDGE}" stroke-width="${s.sw + EDGE_W}" stroke-linecap="round"/>`
    : `<path d="${s.d}"${at(s)} fill="${EDGE}" stroke="${EDGE}" stroke-width="${EDGE_W}"/>`).join('') : '';
  const fills = shapes.map((s) => s.stroke
    ? `<path d="${s.d}"${at(s)} fill="none" stroke="${s.stroke}" stroke-width="${s.sw}" stroke-linecap="round"/>`
    : `<path d="${s.d}"${at(s)} fill="${s.fill}"/>`).join('');
  return `<g${shadow ? ` filter="url(#${ID}-sh)"` : ''} stroke-linejoin="round">${edges}${inked(fills + details)}</g>`;
}
const inked = (body) => `<g filter="url(#${ID}-ol)">${body}</g>`;
const fillAll = (ds, fill, extra = {}) => ds.map((d) => ({ d, fill, ...extra }));
const line = (d, c = LINE, w = 2.5) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const stitch = (d, c = 'rgba(255, 255, 255, 0.75)', w = 2) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-dasharray="4 4" stroke-linecap="round"/>`;
const dot = (x, y, r, c) => `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r}" fill="${c}"/>`;
const tf = (t, body) => `<g transform="${t}">${body}</g>`;

// ---------- patterns ----------
function flower(x, y, c) {
  let out = '';
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 2 / 5;
    out += dot(x + Math.cos(a) * 3.2, y + Math.sin(a) * 3.2, 2.3, c);
  }
  return out + dot(x, y, 1.7, '#f6cf4e');
}
function defs() {
  const pat = (name, w, h, body) => `<pattern id="${ID}-${name}" width="${w}" height="${h}" patternUnits="userSpaceOnUse">${body}</pattern>`;
  return '<defs>' +
    `<filter id="${ID}-sh" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="2.5" stdDeviation="1.6" flood-color="${INK}" flood-opacity="0.26"/></filter>` +
    // An ink line round each piece's silhouette, about a pixel at the size she is shown.
    `<filter id="${ID}-ol" x="-10%" y="-10%" width="120%" height="120%"><feMorphology in="SourceAlpha" operator="dilate" radius="${OUTLINE}" result="d"/>` +
    // Soft painted shading first: light from the top left falling off over each piece's
    // rounded edges, multiplied into its colours.
    `<feGaussianBlur in="SourceAlpha" stdDeviation="9" result="b"/>` +
    `<feDiffuseLighting in="b" surfaceScale="3" diffuseConstant="1.06" lighting-color="#fff" result="lit"><feDistantLight azimuth="225" elevation="64"/></feDiffuseLighting>` +
    `<feBlend in="SourceGraphic" in2="lit" mode="multiply" result="sh"/><feComposite in="sh" in2="SourceAlpha" operator="in" result="g"/>` +
    `<feFlood flood-color="${PENCIL}" flood-opacity="0.8"/><feComposite in2="d" operator="in" result="o"/><feMerge><feMergeNode in="o"/><feMergeNode in="g"/></feMerge></filter>` +
    pat('stripe', 12, 14, '<rect width="12" height="14" fill="#fbf8f2"/><rect width="12" height="6" fill="#4a6597"/>') +
    pat('breton', 12, 16, '<rect width="12" height="16" fill="#fbf8f2"/><rect width="12" height="5" fill="#e07a7a"/>') +
    pat('gingham', 14, 14, '<rect width="14" height="14" fill="#fff"/><rect width="7" height="14" fill="#f2a9be" opacity="0.55"/><rect width="14" height="7" fill="#f2a9be" opacity="0.55"/>') +
    pat('plaid', 28, 28, '<rect width="28" height="28" fill="#d9706c"/><rect width="10" height="28" fill="#a94c52" opacity="0.5"/><rect width="28" height="10" fill="#a94c52" opacity="0.5"/>' +
      '<rect x="18" width="2.5" height="28" fill="#f6d27a" opacity="0.85"/><rect y="18" width="28" height="2.5" fill="#f6d27a" opacity="0.85"/>') +
    pat('floral', 26, 26, '<rect width="26" height="26" fill="#fde4ea"/>' + flower(7, 7, '#e9799a') + flower(20, 19, '#8fb0dc')) +
    pat('dots', 18, 18, '<rect width="18" height="18" fill="#f9e08a"/><circle cx="4" cy="4" r="2.6" fill="#fff"/><circle cx="13" cy="13" r="2.6" fill="#fff"/>') +
    pat('cord', 6, 10, '<rect width="6" height="10" fill="#b9785a"/><rect width="2.2" height="10" fill="#9c5f45"/>') +
    pat('fleece', 12, 12, '<rect width="12" height="12" fill="#f4c3d3"/><circle cx="3" cy="3" r="2" fill="#f8d8e3"/><circle cx="9" cy="9" r="2" fill="#f8d8e3"/>') +
    pat('knit', 10, 10, '<rect width="10" height="10" fill="#f1e6cc"/><path d="M1 2L5 7L9 2" fill="none" stroke="#e0cfa9" stroke-width="1.5"/>') +
    '</defs>';
}

// ---------- her ----------
const HAIR_LONG = [[140, 28], [180, 34], [200, 66], [206, 118], [200, 160], [210, 204], [204, 246], [214, 284], [200, 312], [180, 300], [100, 300], [80, 312], [66, 284], [76, 246], [70, 204], [80, 160], [74, 118], [80, 66], [100, 34]];
const HAIR_SHORT = [[140, 30], [178, 36], [196, 66], [198, 120], [190, 166], [90, 166], [82, 120], [84, 66], [102, 36]];

function hairBack(hooded) {
  const d = smooth(hooded ? HAIR_SHORT : HAIR_LONG);
  return inked(`<path d="${d}" fill="${HAIR}"/>` +
    (hooded ? '' : line('M88 150Q80 200 90 250T84 298M192 150Q200 200 190 250T196 298', HAIR_LIGHT, 3.5)));
}

// Two long locks in front of her shoulders. Not drawn: she wanted the hair behind, so her
// clothes show. Kept in case a look ever wants it.
function hairFront() {
  const lock = [[178, 92], [198, 118], [212, 160], [206, 200], [216, 240], [208, 276], [190, 290], [184, 258], [178, 216], [182, 176], [174, 132], [166, 106]];
  let out = '';
  for (const pts of [lock, mirror(lock)]) out += `<path d="${smooth(pts)}" fill="${HAIR}"/>`;
  out += line('M192 126Q204 160 196 198T204 270M90 126Q76 160 84 198T76 270M182 140Q188 180 184 220M98 140Q92 180 96 220', HAIR_LIGHT, 3);
  return inked(out);
}

function body() {
  let out = `<path d="${rectD(131, 126, 18, 50, 7)}" fill="${SKIN}"/>`;
  for (const s of [-1, 1]) {
    out += `<path d="${P(legPts(s, 340, 548, 0))}" fill="${SKIN}"/>`;
    out += `<path d="${smooth([[-8, -2], [8, -2], [11, 10], [10.5, 22], [0, 29], [-10.5, 22], [-11, 10]])}" transform="${footTf(s)}" fill="${SKIN}"/>`;
    out += line(`M${CX + s * 13} 452Q${CX + s * 19} 457 ${CX + s * 25} 452`, SKIN_SHADE, 2.5);
    out += `<path d="${P(armQuad(s, -0.05, 1, 0))}" fill="${SKIN}"/>`;
    const [x, y] = armAt(s, 0, 0);
    out += `<path d="${ellipseD(x, y + 1, ARM.w0)}" fill="${SKIN}"/>`;
  }
  const torso = [...TORSO.map(([y, h]) => [CX - h, y]), ...TORSO.slice().reverse().map(([y, h]) => [CX + h, y])];
  out += `<path d="${smooth(torso)}" fill="${SKIN}"/>`;
  out += line('M128 178Q134 182 138 180M152 178Q146 182 142 180', SKIN_SHADE, 2);
  return inked(out);
}

// A white vest and pink shorts, so she is never bare under anything.
function underthings() {
  const vest = bodice({ top: 'strap', yTop: 206, bot: 300, pad: 1.5 });
  const straps = [-1, 1].map((s) => P([[CX + s * 20, 208], [CX + s * 26, 178], [CX + s * 31, 178], [CX + s * 26, 208]]));
  return layer([...fillAll(straps, '#fdf8f1'), ...fillAll(vest.ds, '#fdf8f1'), ...fillAll(trousers({ bot: 384, pad: 2 }), '#f6dbe3')], '', { shadow: false, edge: false });
}

// Her hands, over everything she wears: a long coat's hem must never swallow them.
function hands() {
  let out = '';
  for (const s of [-1, 1]) {
    const [hx, hy] = armAt(s, 1.08, 0);
    out += `<ellipse cx="${r1(hx)}" cy="${r1(hy)}" rx="9.5" ry="12" transform="rotate(${r1(armAngle(s))} ${r1(hx)} ${r1(hy)})" fill="${SKIN}"/>`;
  }
  return inked(out);
}

function head() {
  let out = `<ellipse cx="${CX}" cy="150" rx="11" ry="4" fill="${SKIN_SHADE}"/>`;
  out += `<path d="${ellipseD(CX, 94, 46, 52)}" fill="${SKIN}"/>`;
  for (const s of [-1, 1]) {
    out += `<ellipse cx="${CX + s * 18}" cy="104" rx="6" ry="7.6" fill="${INK}"/>`;
    out += dot(CX + s * 18 + 2, 101, 2.2, '#fff');
    out += line(`M${CX + s * 23} 99.5l${s * 4.5} -3.5`, INK, 2.6);     // a lash at the outer corner
    out += dot(CX + s * 28, 119, 8.5, CHEEK).replace('/>', ' opacity="0.5"/>');
    out += line(`M${CX + s * 11} 88Q${CX + s * 18} 84 ${CX + s * 25} 87`, HAIR, 3);
  }
  out += line(`M${CX - 2} 111Q${CX} 113 ${CX + 2} 111`, SKIN_SHADE, 2.2);
  out += line(`M${CX - 9} 122Q${CX} 130 ${CX + 9} 122`, '#c0596b', 3.2);
  // Parted in the middle and swept to either side, framing her face.
  const fringe = [[89, 106], [86, 62], [106, 34], [140, 27], [174, 34], [194, 62], [191, 106], [184, 90], [174, 70], [156, 56], [140, 52], [124, 56], [106, 70], [96, 90]];
  out += `<path d="${smooth(fringe)}" fill="${HAIR}"/>`;
  out += line('M140 30V52', 'rgba(58, 46, 79, 0.3)', 2);
  out += line('M112 46Q124 36 136 34M144 34Q156 36 168 46', HAIR_LIGHT, 3.5);
  return inked(out);
}

// ---------- what she wears ----------
function tee(fill, o = {}) {
  const b = bodice({ neckW: 17, neckD: 10, bot: 318, pad: 3.5, ...o });
  const sl = sleeves(o.sleeve ?? 0.3, 4.5, o.cuff ?? 2.5);
  const neck = line(open(b.neck.map(([x, y]) => [x, y + 4])), 'rgba(58, 46, 79, 0.2)', 3);
  return { shapes: [...fillAll(sl, fill), ...fillAll(b.ds, fill), ...fillAll(sl.over, fill)], details: neck + (o.details || '') };
}
function dress(fill, o = {}) {
  const b = bodice({ neckW: 17, neckD: 10, bot: 428, pad: 3, flare: 0.32, flareFrom: 296, hem: 6, ...o });
  return b;
}
function knitCuffs(t1, pad) {
  let out = '';
  for (const s of [-1, 1]) out += line(acrossArm(s, t1 - 0.07, pad), 'rgba(58, 46, 79, 0.25)', 2);
  return out;
}

function quilt(b, from, to, step, pad) {
  let out = '';
  for (let y = from; y < to; y += step) out += line(b.across(y, 3), 'rgba(58, 46, 79, 0.18)', 2.5);
  for (const s of [-1, 1]) for (let t = 0.2; t < 1; t += 0.22) out += line(acrossArm(s, t, pad), 'rgba(58, 46, 79, 0.18)', 2.5);
  return out;
}

// One for each piece: slot, then draw() returning an SVG string. A garment may add
// over() (drawn over her head: the raincoat's hood) or tall (boots go over trousers).
const GARMENTS = {
  // ----- tops -----
  tee: { slot: 'top', draw() { const t = tee('#f7b9a8'); return layer(t.shapes, t.details); } },
  'tee-grey': { slot: 'top', draw() { const t = tee('#c3bfcc'); return layer(t.shapes, t.details); } },
  'tee-stripe': { slot: 'top', draw() { const t = tee(url('stripe')); return layer(t.shapes, t.details); } },
  'floral-top': { slot: 'top', draw() { const t = tee(url('floral'), { sleeve: 0.24, cuff: 5, bot: 326, flare: 0.3 }); return layer(t.shapes, t.details); } },
  jumper: { slot: 'top', draw() {
    const b = bodice({ neckW: 15, neckD: 8, bot: 332, pad: 5 });
    const sl = sleeves(1.02, 4.5, 1);
    return layer([...fillAll(sl, '#a8cfa9'), ...fillAll(b.ds, '#a8cfa9'), ...fillAll(sl.over, '#a8cfa9')],
      line(b.across(322, 2), 'rgba(58, 46, 79, 0.25)', 2) + knitCuffs(1.02, 4.5) + line(open(b.neck.map(([x, y]) => [x, y + 5])), 'rgba(58, 46, 79, 0.25)', 3));
  } },
  cable: { slot: 'top', draw() {
    const b = bodice({ neckW: 14, neckD: 6, bot: 334, pad: 5.5 });
    const sl = sleeves(1.02, 5, 1);
    let cables = '';
    for (const x of [CX - 22, CX, CX + 22]) {
      let d = `M${x} 196`;
      for (let y = 196; y < 320; y += 16) d += `Q${x + 6} ${y + 8} ${x} ${y + 16}`;
      cables += line(d, '#d9c69c', 3);
    }
    return layer([...fillAll(sl, url('knit')), ...fillAll(b.ds, url('knit')), ...fillAll(sl.over, url('knit')), { d: rectD(CX - 18, 160, 36, 22, 8), fill: '#efe2c4' }],
      cables + line(b.across(324, 2), '#d9c69c', 2.5) + knitCuffs(1.02, 5));
  } },
  flannel: { slot: 'top', draw() {
    const b = bodice({ top: 'v', neckW: 15, neckD: 26, bot: 334, pad: 4.5 });
    const sl = sleeves(1.02, 4.5, 1.5);
    const collar = [P([[CX - 16, 168], [CX - 26, 172], [CX - 18, 194], [CX - 2, 188]]), P(mirror([[CX - 16, 168], [CX - 26, 172], [CX - 18, 194], [CX - 2, 188]]))];
    let btn = '';
    for (let y = 204; y < 330; y += 22) btn += dot(CX, y, 2.6, '#f6ecd8');
    return layer([...fillAll(sl, url('plaid')), ...fillAll(b.ds, url('plaid')), ...fillAll(sl.over, url('plaid')), ...fillAll(collar, '#c45a5c')],
      line(`M${CX} 196V334`, 'rgba(58, 46, 79, 0.3)', 2) + btn + knitCuffs(1.02, 4.5));
  } },
  stripes: { slot: 'top', draw() {
    const b = dress(url('breton'), { neckW: 18, neckD: 6, bot: 424 });
    const sl = sleeves(1.02, 4, 1);
    return layer([...fillAll(sl, url('breton')), ...fillAll(b.ds, url('breton')), ...fillAll(sl.over, url('breton'))]);
  } },
  mint: { slot: 'top', draw() {
    const b = dress('#a8e0cf', { neckW: 16, neckD: 8 });
    const sl = sleeves(0.3, 5, 3);
    const collar = [-1, 1].map((s) => smooth([[CX + s * 2, 172], [CX + s * 17, 167], [CX + s * 22, 182], [CX + s * 8, 188]]));
    return layer([...fillAll(sl, '#a8e0cf'), ...fillAll(b.ds, '#a8e0cf'), ...fillAll(sl.over, '#a8e0cf'), ...fillAll(collar, '#fbf8f2')],
      line(b.across(292, 1), '#7fc4ad', 5) + dot(CX, 206, 2.6, '#fbf8f2') + dot(CX, 230, 2.6, '#fbf8f2') + dot(CX, 254, 2.6, '#fbf8f2'));
  } },
  tank: { slot: 'top', draw() {
    const b = bodice({ top: 'strap', yTop: 200, bot: 316, pad: 3 });
    const straps = [-1, 1].map((s) => P([[CX + s * 16, 204], [CX + s * 24, 176], [CX + s * 32, 176], [CX + s * 26, 204]]));
    const shorts = trousers({ bot: 392, pad: 4 });
    return layer(fillAll(shorts, '#8fb0dc'), stitch(`M${CX - 44} 386H${CX - 6}M${CX + 6} 386H${CX + 44}`)) +
      layer([...fillAll(straps, '#f8dc7c'), ...fillAll(b.ds, '#f8dc7c')]);
  } },
  blouse: { slot: 'top', draw() {
    const b = dress('#cfe3f6', { neckW: 19, neckD: 8, bot: 418, flare: 0.36, flareFrom: 280 });
    const sl = sleeves(0.26, 9, 2);
    let smock = '';
    for (let y = 196; y <= 220; y += 8) smock += line(`M${CX - 30} ${y}q5 4 10 0t10 0t10 0t10 0t10 0t10 0`, '#9dbfe0', 2);
    return layer([...fillAll(sl, '#cfe3f6'), ...fillAll(b.ds, '#cfe3f6'), ...fillAll(sl.over, '#cfe3f6')], smock);
  } },
  sundress: { slot: 'top', draw() {
    const b = dress(url('dots'), { top: 'strap', yTop: 204, bot: 430, flare: 0.36, flareFrom: 290 });
    const straps = [-1, 1].map((s) => P([[CX + s * 16, 208], [CX + s * 24, 176], [CX + s * 30, 176], [CX + s * 24, 208]]));
    return layer([...fillAll(straps, '#f9e08a'), ...fillAll(b.ds, url('dots'))],
      line(b.across(292, 1), '#f2b35a', 4) + line(`M${CX + 4} 292l10 16M${CX + 4} 292l-2 18`, '#f2b35a', 3));
  } },
  dungarees: { slot: 'top', draw() {
    const t = tee('#fbf8f2', { sleeve: 0.3 });
    const legs = trousers({ top: 286, bot: 546, pad: 3.5 });
    const bib = rectD(CX - 27, 222, 54, 70, 4);
    const straps = [-1, 1].map((s) => P([[CX + s * 22, 224], [CX + s * 30, 180], [CX + s * 38, 182], [CX + s * 30, 226]]));
    return layer(t.shapes, t.details) +
      layer([...fillAll(legs, '#7d9fd0'), ...fillAll(straps, '#7d9fd0'), { d: bib, fill: '#7d9fd0' }],
        stitch(rectD(CX - 13, 238, 26, 22, 3)) +
        dot(CX - 21, 230, 3, '#f6cf4e') + dot(CX + 21, 230, 3, '#f6cf4e') +
        stitch(`M${CX - 46} 534H${CX - 4}M${CX + 4} 534H${CX + 46}`));
  } },
  gingham: { slot: 'top', draw() {
    const b = bodice({ top: 'off', yTop: 196, bot: 314, pad: 3.5 });
    const puffs = [];
    for (const s of [-1, 1]) puffs.push(P(armQuad(s, 0.06, 0.3, 7, 1)));
    return layer([...fillAll(puffs, url('gingham')), ...fillAll(b.ds, url('gingham'))],
      line(`M${CX - 46} 201Q${CX} 212 ${CX + 46} 201`, '#e98aa6', 3));
  } },
  camisole: { slot: 'top', draw() {
    const b = bodice({ top: 'strap', yTop: 204, bot: 314, pad: 3 });
    const straps = [-1, 1].map((s) => P([[CX + s * 19, 206], [CX + s * 26, 178], [CX + s * 29, 178], [CX + s * 23, 206]]));
    let lace = '';
    for (let x = CX - 40; x <= CX + 40; x += 8) lace += dot(x, 207 + 5 * (1 - ((x - CX) / 46) ** 2), 3.2, '#fbf8f2');
    return layer([...fillAll(straps, '#d6c4ef'), ...fillAll(b.ds, '#d6c4ef')], lace);
  } },

  // ----- legs -----
  jeans: { slot: 'legs', draw() { return jeans('#7d9fd0', '#a7c0e4'); } },
  'jeans-dark': { slot: 'legs', draw() { return jeans('#4a5f8c', '#6c80ab'); } },
  chinos: { slot: 'legs', draw() {
    return layer(fillAll(trousers({ pad: 3.5, flare: 1 }), '#dcc8a0'),
      line(`M${CX - 23} 360V540M${CX + 23} 360V540`, 'rgba(58, 46, 79, 0.15)', 2) + line(`M${CX} 296V336`, 'rgba(58, 46, 79, 0.25)', 2));
  } },
  cords: { slot: 'legs', draw() {
    return layer(fillAll(trousers({ pad: 4, flare: 3 }), url('cord')), line(`M${CX - 50} 296H${CX + 50}`, '#8e5640', 3));
  } },
  skirt: { slot: 'legs', draw() {
    let pleats = '';
    for (const f of [-0.6, -0.2, 0.2, 0.6]) pleats += line(`M${CX + f * 36} 300L${CX + f * 78} 416`, 'rgba(58, 46, 79, 0.18)', 2);
    return layer([{ d: skirtD(), fill: '#e8a0b6' }], pleats + line(`M${CX - 38} 296H${CX + 38}`, '#d07f98', 5));
  } },

  // ----- socks and shoes -----
  'white-socks': { slot: 'socks', draw() { return socks('#fbf8f2'); } },
  'grey-socks': { slot: 'socks', draw() { return socks('#b8b5bf'); } },
  trainers: { slot: 'shoes', draw() { return shoes({ upper: '#fbf8f2', sole: '#e3ddd2', detail: '<path d="M-9 14Q0 8 9 14" fill="none" stroke="#8fb0dc" stroke-width="3.5"/><path d="M-5 5H5M-5 9H5" stroke="rgba(58,46,79,.3)" stroke-width="1.6"/>' }); } },
  'hi-tops': { slot: 'shoes', draw() { return shoes({ upper: '#e98a7a', sole: '#fbf8f2', shaft: 512, toe: '#fbf8f2' }); } },
  boots: { slot: 'shoes', tall: true, draw() { return shoes({ upper: '#8a5a3c', sole: '#4e3426', shaft: 506, cuff: '#efe4d0' }); } },
  chelsea: { slot: 'shoes', draw() { return shoes({ upper: '#4a4150', sole: '#2e2834', shaft: 516, panel: '#716882' }); } },
  'chelsea-tan': { slot: 'shoes', draw() { return shoes({ upper: '#b27a4e', sole: '#6e4a30', shaft: 516, panel: '#8e5e3a' }); } },
  loafers: { slot: 'shoes', draw() { return shoes({ upper: '#7a4a32', sole: '#4e3426', low: true, detail: '<path d="M-8 15H8" stroke="#5c3624" stroke-width="3"/>' }); } },
  'white-flats': { slot: 'shoes', draw() { return shoes({ upper: '#fbf6ee', sole: '#e3ddd2', low: true, detail: '<circle cx="0" cy="15" r="2.2" fill="#f2a9be"/>' }); } },
  ballet: { slot: 'shoes', draw() { return shoes({ upper: '#f4b6c8', sole: '#e098ae', low: true, detail: '<path d="M-3 13l3 2 3-2" fill="none" stroke="#e098ae" stroke-width="2"/>' }); } },
  'mary-janes': { slot: 'shoes', draw() { return shoes({ upper: '#3f3548', sole: '#2a2331', low: true, detail: '<path d="M-12 8H12" stroke="#3f3548" stroke-width="4"/><circle cx="8" cy="8" r="2" fill="#f6cf4e"/>' }); } },
  sandals: { slot: 'shoes', draw() { return shoes({ upper: 'none', sole: '#c99566', sandal: '#c99566' }); } },

  // ----- coats -----
  puffer: { slot: 'outer', draw() {
    const b = bodice({ neckW: 16, neckD: 4, bot: 348, pad: 11, hem: 4 });
    const sl = sleeves(1.03, 9, 1);
    const collar = rectD(CX - 25, 148, 50, 34, 10);
    return layer([{ d: collar, fill: '#b8b4ea' }, ...fillAll(sl, '#b8b4ea'), ...fillAll(b.ds, '#b8b4ea'), ...fillAll(sl.over, '#b8b4ea')],
      quilt(b, 210, 348, 28, 9) + line(`M${CX} 152V350`, 'rgba(58, 46, 79, 0.3)', 2.5) + dot(CX, 160, 3, '#fbf8f2'));
  } },
  trench: { slot: 'outer', draw() {
    const b = bodice({ top: 'v', neckW: 18, neckD: 10, bot: 446, pad: 7, flare: 0.22, flareFrom: 300, gap: 12, gapBot: 16, hem: 2 });
    const sl = sleeves(1.03, 6, 1);
    const lapel = [-1, 1].map((s) => P([[CX + s * 18, 170], [CX + s * 34, 176], [CX + s * 24, 214], [CX + s * 12, 214]]));
    let btn = '';
    for (const y of [236, 262]) for (const s of [-1, 1]) btn += dot(CX + s * 22, y, 3, '#8a6a42');
    return layer([...fillAll(sl, '#d9bb88'), ...fillAll(b.ds, '#d9bb88'), ...fillAll(sl.over, '#d9bb88'), ...fillAll(lapel, '#cba872')],
      `<path d="${rectD(CX - b.sx(296), 288, b.sx(296) * 2, 14)}" fill="#c7a36d"/>` + `<path d="${rectD(CX - 9, 287, 18, 16, 2)}" fill="none" stroke="#8a6a42" stroke-width="2.5"/>` +
      btn + [-1, 1].map((s) => line(acrossArm(s, 0.9, 6), '#b8955f', 4)).join(''));
  } },
  denim: { slot: 'outer', draw() {
    const b = bodice({ top: 'v', neckW: 17, neckD: 8, bot: 322, pad: 6, gap: 13, hem: 1 });
    const sl = sleeves(1.03, 5.5, 1);
    const collar = [-1, 1].map((s) => P([[CX + s * 15, 166], [CX + s * 34, 174], [CX + s * 26, 198], [CX + s * 13, 190]]));
    let pockets = '';
    for (const s of [-1, 1]) pockets += `<path d="${rectD(CX + s * 32 - 11, 214, 22, 14, 2)}" fill="#7d9fd0"/>` + stitch(`M${CX + s * 32 - 8} 224H${CX + s * 32 + 8}`);
    return layer([...fillAll(sl, '#8fb0dc'), ...fillAll(b.ds, '#8fb0dc'), ...fillAll(sl.over, '#8fb0dc'), ...fillAll(collar, '#7d9fd0')],
      pockets + stitch(b.across(306, 4)) + [-1, 1].map((s) => stitch(acrossArm(s, 0.93, 5.5))).join(''));
  } },
  gilet: { slot: 'outer', draw() {
    const b = bodice({ neckW: 16, neckD: 4, bot: 334, pad: 9, hem: 3 });
    const collar = rectD(CX - 22, 154, 44, 26, 8);
    let q = '';
    for (let y = 206; y < 334; y += 24) q += line(b.across(y, 3), 'rgba(255, 255, 255, 0.18)', 2.5);
    return layer([{ d: collar, fill: '#6a84ad' }, ...fillAll(b.ds, '#6a84ad')], q + line(`M${CX} 158V336`, 'rgba(255, 255, 255, 0.35)', 2));
  } },
  khaki: { slot: 'outer', draw() {
    const b = bodice({ neckW: 16, neckD: 8, bot: 340, pad: 7, hem: 2 });
    const sl = sleeves(1.03, 6, 1);
    const collar = [-1, 1].map((s) => P([[CX + s * 2, 168], [CX + s * 30, 170], [CX + s * 26, 192], [CX + s * 6, 186]]));
    let pockets = '';
    for (const s of [-1, 1]) for (const y of [210, 290]) pockets += `<path d="${rectD(CX + s * 30 - 12, y, 24, 22, 2)}" fill="#8b9163"/>` + line(`M${CX + s * 30 - 12} ${y + 7}H${CX + s * 30 + 12}`, 'rgba(58, 46, 79, 0.25)', 2);
    return layer([...fillAll(sl, '#9aa070'), ...fillAll(b.ds, '#9aa070'), ...fillAll(sl.over, '#9aa070'), ...fillAll(collar, '#8b9163')],
      pockets + line(`M${CX} 186V342`, 'rgba(58, 46, 79, 0.3)', 2.5));
  } },
  bomber: { slot: 'outer', draw() {
    const b = bodice({ neckW: 16, neckD: 6, bot: 330, pad: 8, hem: 0 });
    const sl = sleeves(1.03, 7, 0);
    const rib = `<path d="${rectD(CX - b.sx(330) + 1, 316, 2 * b.sx(330) - 2, 16, 5)}" fill="#4f6a57"/>`;
    return layer([...fillAll(sl, '#7f9b84'), ...fillAll(b.ds, '#7f9b84'), ...fillAll(sl.over, '#7f9b84'), { d: rectD(CX - 20, 160, 40, 16, 6), fill: '#4f6a57' }],
      rib + [-1, 1].map((s) => line(acrossArm(s, 0.95, 6), '#4f6a57', 7)).join('') + line(`M${CX} 172V318`, 'rgba(58, 46, 79, 0.3)', 2.5) +
      `<path d="${rectD(CX - 50, 222, 12, 8, 2)}" fill="#e98a7a"/>`);
  } },
  fleece: { slot: 'outer', draw() {
    const b = bodice({ neckW: 16, neckD: 4, bot: 336, pad: 8, hem: 3 });
    const sl = sleeves(1.03, 7, 1);
    return layer([{ d: rectD(CX - 22, 150, 44, 32, 9), fill: url('fleece') }, ...fillAll(sl, url('fleece')), ...fillAll(b.ds, url('fleece')), ...fillAll(sl.over, url('fleece'))],
      line(`M${CX} 154V338`, 'rgba(58, 46, 79, 0.28)', 2.5) + dot(CX, 166, 3.2, '#e98aa6'));
  } },
  raincoat: { slot: 'outer', hood: true, draw() {
    const b = bodice({ neckW: 18, neckD: 6, bot: 412, pad: 8, flare: 0.28, flareFrom: 300, hem: 4 });
    const sl = sleeves(1.03, 7, 2);
    let toggles = '';
    for (const y of [214, 254, 294, 334]) toggles += `<path d="${rectD(CX - 7, y, 14, 5, 2.5)}" fill="#8a6a42"/>`;
    const flaps = [-1, 1].map((s) => `<path d="${rectD(CX + s * 34 - 14, 336, 28, 9, 2)}" fill="#e8b93a"/>`).join('');
    return layer([...fillAll(sl, '#f6cf4e'), ...fillAll(b.ds, '#f6cf4e'), ...fillAll(sl.over, '#f6cf4e')], toggles + flaps + line(`M${CX} 176V414`, 'rgba(58, 46, 79, 0.25)', 2));
  },
  // The hood sits back on her head: it narrows into the collar, and its opening is wide
  // enough to show her fringe and the hair either side of her face, with a rolled rim
  // and drawstrings.
  over() {
    const outer = smooth([[140, 18], [178, 24], [202, 50], [212, 96], [207, 138], [190, 166], [168, 184], [112, 184], [90, 166], [73, 138], [68, 96], [78, 50], [102, 24]]);
    const hole = ellipseD(CX, 98, 52, 61);
    const rim = ellipseD(CX, 98, 60, 69) + hole;
    let strings = '';
    for (const s of [-1, 1]) {
      strings += line(`M${CX + s * 16} 162Q${CX + s * 19} 188 ${CX + s * 17} 212`, '#fbf8f2', 2.6);
      strings += `<path d="${rectD(CX + s * 17 - 3.5, 210, 7, 11, 3)}" fill="#8a6a42"/>`;
    }
    return layer([{ d: outer + hole, fill: '#f6cf4e', rule: 'evenodd' }, { d: rim, fill: '#ecbd34', rule: 'evenodd' }],
      line(open([[CX - 58, 120], [CX - 66, 80], [CX - 44, 42]]), 'rgba(58, 46, 79, 0.12)', 2.5) + strings);
  } },
  cardigan: { slot: 'outer', draw() {
    const b = bodice({ top: 'v', neckW: 17, neckD: 12, bot: 344, pad: 7, gap: 15, gapBot: 17, hem: 2 });
    const sl = sleeves(1.03, 6, 1);
    let btn = '';
    for (let y = 226; y < 340; y += 24) btn += dot(CX - 22, y, 3, '#fbf8f2');
    return layer([...fillAll(sl, '#c7b3e3'), ...fillAll(b.ds, '#c7b3e3'), ...fillAll(sl.over, '#c7b3e3')],
      btn + line(b.across(334, 3), 'rgba(58, 46, 79, 0.2)', 2) + knitCuffs(1.03, 6));
  } },

  // ----- hats -----
  beanie: { slot: 'hat', draw() {
    let rib = '';
    for (let x = 94; x <= 186; x += 9) rib += line(`M${x} 74V90`, 'rgba(58, 46, 79, 0.16)', 2);
    return layer([{ d: smooth([[88, 88], [90, 52], [112, 30], [140, 24], [168, 30], [190, 52], [192, 88]]), fill: '#e98a7a' },
      { d: rectD(85, 70, 110, 22, 10), fill: '#d9715f' }, { d: ellipseD(CX, 22, 13), fill: '#fbf8f2' }], rib);
  } },
  cap: { slot: 'hat', draw() {
    return layer([{ d: smooth([[93, 80], [96, 46], [118, 30], [140, 26], [162, 30], [184, 46], [187, 80]]), fill: '#8fb0dc' },
      { d: smooth([[90, 76], [140, 84], [190, 76], [194, 85], [140, 96], [86, 85]]), fill: '#7d9fd0' }],
    dot(CX, 28, 4, '#7d9fd0') + line('M140 30V80', 'rgba(58, 46, 79, 0.2)', 2));
  } },
  sunhat: { slot: 'hat', draw() {
    return layer([{ d: ellipseD(CX, 66, 104, 24), fill: '#ecd29a' }, { d: smooth([[100, 64], [102, 28], [124, 15], [156, 15], [178, 28], [180, 64]]), fill: '#e5c482' }],
      `<path d="${rectD(100, 48, 80, 13, 3)}" fill="#e8a0b6"/>` + line(open([[60, 70], [140, 82], [220, 70]]), 'rgba(58, 46, 79, 0.15)', 2));
  } },
  earmuffs: { slot: 'hat', draw() {
    return layer([{ d: 'M94 100C88 18 192 18 186 100', stroke: '#9b8fb5', sw: 8 }, { d: ellipseD(92, 104, 17), fill: '#f4b6c8' }, { d: ellipseD(188, 104, 17), fill: '#f4b6c8' }],
      dot(92, 104, 9, '#f8d0dc') + dot(188, 104, 9, '#f8d0dc'));
  } },

  // ----- things she holds: drawn behind her, her hand over the handle or string -----
  umbrella: { slot: 'held', draw() {
    const x = armAt(1, 1.08, 0)[0] + 1;
    const y = 6;   // the canopy's rim, just clear of her head (or hood)
    let canopy = `M${x - 150} ${y}Q${x - 140} ${y - 190} ${x} ${y - 200}Q${x + 140} ${y - 190} ${x + 150} ${y}`;
    for (let i = 0; i < 5; i++) canopy += `Q${x + 150 - 60 * i - 30} ${y - 22} ${x + 150 - 60 * (i + 1)} ${y}`;
    let ribs = '';
    for (let i = 1; i < 5; i++) ribs += line(`M${x} ${y - 198}Q${x + (i - 2.5) * 40} ${y - 120} ${x + 150 - 60 * i} ${y}`, 'rgba(58, 46, 79, 0.2)', 2.5);
    return layer([{ d: canopy + 'Z', fill: '#f4b6c8' }, { d: rectD(x - 3, y - 206, 6, 570 - y, 3), fill: '#6d6475' }, { d: `M${x} 360v18a10 10 0 0 1 -20 0v-4`, stroke: '#6d6475', sw: 6 }],
      ribs + dot(x, y - 208, 5, '#6d6475'));
  } },
  kite: { slot: 'held', draw() {
    const [hx, hy] = armAt(1, 1.08, 0);
    const k = [430, -90];
    const tail = `M${k[0]} -10q-20 30 -4 60t-12 60t-4 50`;
    const bows = [[422, 28], [416, 86], [410, 138]].map(([x, y]) => `<path d="M${x - 9} ${y - 6}L${x + 9} ${y + 6}L${x + 9} ${y - 6}L${x - 9} ${y + 6}Z" fill="#e98a7a"/>`).join('');
    return line(`M${hx} ${hy}Q${hx + 120} ${hy - 120} ${k[0]} -10`, 'rgba(58, 46, 79, 0.55)', 1.6) +
      layer([{ d: P([[k[0], -160], [k[0] + 42, -90], [k[0], -10], [k[0] - 42, -90]]), fill: '#8fb0dc' },
        { d: P([[k[0], -160], [k[0] + 42, -90], [k[0], -90]]), fill: '#f6cf4e' }, { d: P([[k[0], -90], [k[0] - 42, -90], [k[0], -10]]), fill: '#f6cf4e' }],
      line(`M${k[0]} -160V-10M${k[0] - 42} -90H${k[0] + 42}`, 'rgba(58, 46, 79, 0.3)', 2) + line(tail, 'rgba(58, 46, 79, 0.45)', 1.6) + bows);
  } },
};

function jeans(fill, cuff) {
  const shapes = fillAll(trousers({ pad: 3.5, flare: 1.5 }), fill);
  const d = stitch(`M${CX - 47} 298H${CX + 47}`) + line(`M${CX} 298V334Q${CX} 342 ${CX - 8} 344`, 'rgba(58, 46, 79, 0.3)', 2) +
    line(`M${CX - 44} 304Q${CX - 34} 322 ${CX - 22} 300M${CX + 44} 304Q${CX + 34} 322 ${CX + 22} 300`, 'rgba(58, 46, 79, 0.25)', 2);
  const cuffs = [-1, 1].map((s) => ({ d: P(legPts(s, 532, 546, 5, 0)), fill: cuff }));
  return layer(shapes, d) + layer(cuffs);
}

function socks(fill) {
  const shapes = [];
  for (const s of [-1, 1]) {
    shapes.push({ d: P(legPts(s, 504, 546, 1.5)), fill });
    shapes.push({ d: smooth([[-9, -3], [9, -3], [12, 10], [11.5, 22], [0, 30], [-11.5, 22], [-12, 10]]), tf: footTf(s), fill });
  }
  return layer(shapes, line(`M${CX - 30} 508H${CX - 8}M${CX + 8} 508H${CX + 30}`, 'rgba(58, 46, 79, 0.15)', 2), { shadow: false });
}

function shoes({ upper, sole, shaft = 0, low = false, toe = '', detail = '', panel = '', sandal = '', shaftLine = '', cuff = '' }) {
  const shapes = [];
  let det = '';
  for (const s of [-1, 1]) {
    const t = footTf(s);
    shapes.push({ d: smooth([[-13.5, 18], [13.5, 18], [12.5, 30], [0, 36], [-12.5, 30]]), tf: t, fill: sole });
    if (shaft) shapes.push({ d: P(legPts(s, shaft, 548, 3.5)), fill: upper });
    if (sandal) {
      shapes.push({ d: rectD(-12, 4, 24, 5, 2.5), tf: t, fill: sandal }, { d: rectD(-12.5, 14, 25, 5, 2.5), tf: t, fill: sandal });
    } else {
      const top = low ? 10 : 2;
      shapes.push({ d: smooth([[-12.5, top], [0, top + (low ? 3 : -3)], [12.5, top], [13.5, 16], [11.5, 27], [0, 32], [-11.5, 27], [-13.5, 16]]), tf: t, fill: upper });
      if (toe) shapes.push({ d: smooth([[-11, 18], [11, 18], [10, 27], [0, 31.5], [-10, 27]]), tf: t, fill: toe });
    }
    if (detail) det += tf(t, detail);
    if (panel) det += `<path d="${P(legPts(s, 520, 540, -3))}" fill="${panel}"/>`;
    if (cuff) shapes.push({ d: P(legPts(s, shaft - 6, shaft + 8, 6)), fill: cuff });
    if (shaftLine) det += line(`M${CX + s * (legC(490) + legH(490) + 2)} 490H${CX + s * (legC(490) - legH(490) - 2)}`, shaftLine, 4);
  }
  return layer(shapes, det, { shadow: !sandal });
}

const PIECES = Object.keys(GARMENTS);
const head$ = (body) => `<g transform="translate(${CX} ${CHIN}) scale(${HEAD_K}) translate(${-CX} ${-CHIN})">${body}</g>`;

// ---------- her, dressed ----------
export function paperDoll(pieces, { id = 'pdp' } = {}) {
  ID = id;
  const wear = pieces.filter((p) => GARMENTS[p]);
  const of = (slot, f = () => true) => wear.filter((p) => GARMENTS[p].slot === slot && f(GARMENTS[p])).map((p) => GARMENTS[p].draw()).join('');
  const hooded = wear.some((p) => GARMENTS[p].hood);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 594" overflow="visible" aria-hidden="true">` + defs() +
    of('held') + head$(hairBack(hooded)) + body() + underthings() +
    of('socks') + of('shoes', (g) => !g.tall) + of('legs') + of('shoes', (g) => g.tall) +
    of('top') + of('outer') +
    hands() + head$(head() + wear.filter((p) => GARMENTS[p].over).map((p) => GARMENTS[p].over()).join('') + of('hat')) +
    '</svg>';
}

export { GARMENTS, PIECES };
