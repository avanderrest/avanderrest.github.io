/* A small animated GIF encoder, so a card can be saved as a GIF with nothing to install.

     const bytes = encodeGif(frames, width, height, { delay: 10 })   // frames: RGBA arrays
     new Blob([bytes], { type: 'image/gif' })

   One palette for the whole GIF, chosen by median cut over every frame (so the gold of a
   star survives next to a big sky), a light ordered dither to soften the sky's gradient,
   then plain LZW. No page access: it runs in Node too. */

// ---------- constants ----------
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v / 16 - 0.5) * 10);
const BIN = (r, g, b) => ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);

// ---------- the palette ----------
function medianCut(hist, max) {
  const bins = [];
  for (let i = 0; i < hist.length; i++) if (hist[i]) bins.push(i);
  const ch = (i, c) => (c === 0 ? i >> 10 : c === 1 ? (i >> 5) & 31 : i & 31);
  const boxOf = (list) => {
    const lo = [31, 31, 31], hi = [0, 0, 0];
    let n = 0;
    for (const i of list) { for (let c = 0; c < 3; c++) { const v = ch(i, c); if (v < lo[c]) lo[c] = v; if (v > hi[c]) hi[c] = v; } n += hist[i]; }
    const span = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]];
    const axis = span.indexOf(Math.max(...span));
    return { list, n, axis, score: span[axis] * Math.sqrt(n) };
  };
  const boxes = [boxOf(bins)];
  while (boxes.length < max) {
    let bi = -1, best = 0;
    boxes.forEach((b, i) => { if (b.list.length > 1 && b.score > best) { best = b.score; bi = i; } });
    if (bi < 0) break;
    const b = boxes[bi];
    b.list.sort((p, q) => ch(p, b.axis) - ch(q, b.axis));
    let acc = 0, cut = 1;
    for (let k = 0; k < b.list.length - 1; k++) { acc += hist[b.list[k]]; if (acc >= b.n / 2) { cut = k + 1; break; } cut = k + 1; }
    boxes.splice(bi, 1, boxOf(b.list.slice(0, cut)), boxOf(b.list.slice(cut)));
  }
  return boxes.map((b) => {
    let r = 0, g = 0, bl = 0;
    for (const i of b.list) { const w = hist[i]; r += (ch(i, 0) * 8 + 4) * w; g += (ch(i, 1) * 8 + 4) * w; bl += (ch(i, 2) * 8 + 4) * w; }
    return [Math.round(r / b.n), Math.round(g / b.n), Math.round(bl / b.n)];
  });
}

// ---------- LZW ----------
function lzw(indices, minCode) {
  const out = [];
  let cur = 0, bits = 0;
  const clear = 1 << minCode, eoi = clear + 1;
  let size = minCode + 1, next = eoi + 1;
  let dict = new Map();
  const emit = (code) => {
    cur |= code << bits; bits += size;
    while (bits >= 8) { out.push(cur & 255); cur >>>= 8; bits -= 8; }
  };
  emit(clear);
  let prefix = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i], key = prefix * 256 + k;
    const hit = dict.get(key);
    if (hit !== undefined) { prefix = hit; continue; }
    emit(prefix);
    if (next < 4096) {
      dict.set(key, next++);
      if (next > (1 << size) && size < 12) size++;
    } else {
      emit(clear);
      dict = new Map(); size = minCode + 1; next = eoi + 1;
    }
    prefix = k;
  }
  emit(prefix);
  emit(eoi);
  if (bits > 0) out.push(cur & 255);
  return out;
}

// ---------- the file ----------
export function encodeGif(frames, w, h, { delay = 10 } = {}) {
  // the palette from every frame (every other pixel is plenty)
  const hist = new Uint32Array(32768);
  for (const f of frames) for (let p = 0; p < f.length; p += 8) hist[BIN(f[p], f[p + 1], f[p + 2])]++;
  const pal = medianCut(hist, 256);
  while (pal.length < 256) pal.push([0, 0, 0]);
  const near = new Int16Array(32768).fill(-1);
  const nearest = (bin) => {
    if (near[bin] >= 0) return near[bin];
    const r = (bin >> 10) * 8 + 4, g = ((bin >> 5) & 31) * 8 + 4, b = (bin & 31) * 8 + 4;
    let bi = 0, bd = Infinity;
    for (let i = 0; i < pal.length; i++) {
      const dr = pal[i][0] - r, dg = pal[i][1] - g, db = pal[i][2] - b, d = dr * dr * 2 + dg * dg * 4 + db * db * 3;
      if (d < bd) { bd = d; bi = i; }
    }
    return (near[bin] = bi);
  };

  const bytes = [];
  const str = (s) => { for (const ch of s) bytes.push(ch.charCodeAt(0)); };
  const u16 = (v) => bytes.push(v & 255, (v >> 8) & 255);
  str('GIF89a'); u16(w); u16(h);
  bytes.push(0xf7, 0, 0);                    // a global palette of 256
  for (const [r, g, b] of pal) bytes.push(r, g, b);
  // loop forever
  bytes.push(0x21, 0xff, 11); str('NETSCAPE2.0'); bytes.push(3, 1, 0, 0, 0);
  const idx = new Uint8Array(w * h);
  for (const f of frames) {
    for (let y = 0, p = 0; y < h; y++) {
      for (let x = 0; x < w; x++, p++) {
        const d = BAYER[(y & 3) * 4 + (x & 3)], q = p * 4;
        const r = Math.max(0, Math.min(255, f[q] + d)), g = Math.max(0, Math.min(255, f[q + 1] + d)), b = Math.max(0, Math.min(255, f[q + 2] + d));
        idx[p] = nearest(BIN(r, g, b));
      }
    }
    bytes.push(0x21, 0xf9, 4, 0x04, delay & 255, (delay >> 8) & 255, 0, 0);
    bytes.push(0x2c); u16(0); u16(0); u16(w); u16(h); bytes.push(0);
    bytes.push(8);
    const data = lzw(idx, 8);
    for (let i = 0; i < data.length; i += 255) {
      const n = Math.min(255, data.length - i);
      bytes.push(n);
      for (let k = 0; k < n; k++) bytes.push(data[i + k]);
    }
    bytes.push(0);
  }
  bytes.push(0x3b);
  return Uint8Array.from(bytes);
}
