/* Lettering for the posters: a display font shaped in SVG, the way a sign painter would
   build a title up in layers.

     lettering(svg, {
       text: 'Hearthvale', font: 'Lilita One', x: 360, y: 160, width: 600,
       fill: ['#fff6d8', '#ffd36b'],            // a colour, or top-to-bottom gradient stops
       letters: ['#e33', '#fc2', ...],          // or a colour per letter, in turn
       outline: [[26, '#fff3d6'], [16, '#4a2a14']],   // strokes, widest first
       extrude: { depth: 10, dx: 0, dy: 1, from: '#4a2a14', to: '#22120a' },
       glow: { color: '#22e6ff', blur: 14, width: 6 },
       shadow: { dx: 0, dy: 10, blur: 12, color: 'rgba(0,0,0,.45)' },
       arc: 900,                                // radius of an arch (negative sags)
       rotate: [-4, 3, ...], bounce: [0, -6, ...],   // per letter, degrees and px
       sheen: 0.45,                             // a glassy highlight on the top half
       inside: (clipId) => '<g>…</g>',          // decoration clipped to the letters
     });

   The size is found by measuring: the text is set at a trial size and scaled so its width
   is `width` (or capped by `size`). Everything happens after the fonts have loaded. */

const NS = 'http://www.w3.org/2000/svg';
let uid = 0;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

function measure(svg, o, size) {
  const t = document.createElementNS(NS, 'text');
  t.setAttribute('font-family', `'${o.font}'`);
  t.setAttribute('font-size', size);
  if (o.weight) t.setAttribute('font-weight', o.weight);
  if (o.italic) t.setAttribute('font-style', 'italic');
  if (o.spacing) t.setAttribute('letter-spacing', o.spacing);
  if (o.variation) t.style.fontVariationSettings = o.variation;
  t.textContent = o.text;
  svg.appendChild(t);
  const w = t.getComputedTextLength();
  t.remove();
  return w;
}

function mix(a, b, k) {
  const p = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const A = p(a), B = p(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, '0')).join('');
}

export function lettering(svg, o) {
  const id = 'l' + (++uid);
  let size = o.size || 100;
  if (o.width) {
    const trial = measure(svg, o, 100);
    size = 100 * o.width / trial;
    if (o.size) size = Math.min(size, o.size);
  }
  const chars = [...o.text];
  const defs = [];
  const attrs = [
    `font-family="'${o.font}'"`, `font-size="${size.toFixed(1)}"`, 'text-anchor="middle"',
    o.weight ? `font-weight="${o.weight}"` : '', o.italic ? 'font-style="italic"' : '',
    o.spacing ? `letter-spacing="${o.spacing}"` : '',
    o.variation ? `style="font-variation-settings:${o.variation}"` : '',
    o.rotate ? `rotate="${chars.map((_, i) => o.rotate[i % o.rotate.length] || 0).join(' ')}"` : '',
  ].filter(Boolean).join(' ');

  // the letters themselves, with a fill per letter if asked
  let dyList = '';
  if (o.bounce) {
    const abs = chars.map((_, i) => o.bounce[i % o.bounce.length] || 0);
    dyList = abs.map((v, i) => (v - (i ? abs[i - 1] : 0)).toFixed(1)).join(' ');
  }
  const body = (perLetter) => {
    const inner = perLetter && o.letters
      ? chars.map((c, i) => `<tspan fill="${o.letters[i % o.letters.length]}">${esc(c)}</tspan>`).join('')
      : esc(o.text);
    if (o.arc) {
      const r = Math.abs(o.arc), up = o.arc > 0;
      const cy = up ? o.y + r : o.y - r;
      const d = up
        ? `M ${o.x - r} ${cy} A ${r} ${r} 0 0 1 ${o.x + r} ${cy}`
        : `M ${o.x - r} ${cy} A ${r} ${r} 0 0 0 ${o.x + r} ${cy}`;
      if (!defs.some((s) => s.includes(id + 'p'))) defs.push(`<path id="${id}p" d="${d}"/>`);
      return `<textPath href="#${id}p" startOffset="50%"${dyList ? ` dy="${dyList}"` : ''}>${inner}</textPath>`;
    }
    return dyList ? `<tspan x="${o.x}" y="${o.y}" dy="${dyList}">${inner}</tspan>` : inner;
  };
  const pos = o.arc ? '' : `x="${o.x}" y="${o.y}"`;
  const text = (extra, perLetter = false) => `<text ${pos} ${attrs} ${extra}>${body(perLetter)}</text>`;

  // fill
  let fill = o.fill || '#fff';
  if (Array.isArray(o.fill)) {
    const top = o.y - size * 0.8, bot = o.y + size * 0.1;
    defs.push(`<linearGradient id="${id}g" gradientUnits="userSpaceOnUse" x1="0" y1="${top}" x2="0" y2="${bot}">` +
      o.fill.map((c, i) => `<stop offset="${i / (o.fill.length - 1)}" stop-color="${c}"/>`).join('') + '</linearGradient>');
    fill = `url(#${id}g)`;
  }
  const out = [];
  const outline = o.outline || [];
  const widest = outline.length ? outline[0][0] : 0;
  const lj = 'stroke-linejoin="round" stroke-linecap="round"';

  if (o.shadow) {
    const s = o.shadow;
    defs.push(`<filter id="${id}s" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="${s.blur || 8}"/></filter>`);
    const depth = o.extrude ? o.extrude.depth : 0;
    out.push(`<g transform="translate(${(s.dx || 0) + (o.extrude ? o.extrude.dx * depth : 0)} ${(s.dy || 0) + (o.extrude ? o.extrude.dy * depth : 0)})" filter="url(#${id}s)">` +
      text(`fill="${s.color}" stroke="${s.color}" stroke-width="${widest}" ${lj}`) + '</g>');
  }
  if (o.glow) {
    const g = o.glow;
    defs.push(`<filter id="${id}w" x="-30%" y="-80%" width="160%" height="260%"><feGaussianBlur stdDeviation="${g.blur || 12}"/></filter>`);
    for (let k = 0; k < (g.passes || 2); k++) out.push(`<g filter="url(#${id}w)" opacity="${g.opacity || 1}">` + text(`fill="${g.color}" stroke="${g.color}" stroke-width="${g.width || 4}" ${lj}`) + '</g>');
  }
  if (o.extrude) {
    const e = o.extrude;
    for (let i = e.depth; i >= 1; i--) {
      const c = e.step ? (i % 2 ? e.from : e.to) : mix(e.from, e.to, i / e.depth);
      out.push(`<g transform="translate(${(e.dx * i).toFixed(2)} ${(e.dy * i).toFixed(2)})">` +
        text(`fill="${c}" stroke="${c}" stroke-width="${widest}" ${lj}`) + '</g>');
    }
  }
  for (const [w, c] of outline) out.push(text(`fill="${c}" stroke="${c}" stroke-width="${w}" ${lj}`));
  out.push(text(`fill="${fill}"`, true));
  if (o.inside) {
    defs.push(`<clipPath id="${id}c">${text('')}</clipPath>`);
    out.push(`<g clip-path="url(#${id}c)">${o.inside(id, size)}</g>`);
  }
  if (o.sheen) {
    const top = o.y - size * 0.8;
    defs.push(`<linearGradient id="${id}h" gradientUnits="userSpaceOnUse" x1="0" y1="${top}" x2="0" y2="${o.y}">` +
      `<stop offset="0" stop-color="#fff" stop-opacity="${o.sheen}"/><stop offset=".45" stop-color="#fff" stop-opacity="${o.sheen * 0.35}"/>` +
      `<stop offset=".5" stop-color="#fff" stop-opacity="0"/></linearGradient>`);
    out.push(text(`fill="url(#${id}h)"`));
  }
  if (o.inline) out.push(text(`fill="none" stroke="${o.inline[1]}" stroke-width="${o.inline[0]}" ${lj} opacity="${o.inline[2] || 1}"`));
  const g = document.createElementNS(NS, 'g');
  if (o.transform) g.setAttribute('transform', o.transform);
  g.innerHTML = `<defs>${defs.join('')}</defs>${out.join('')}`;
  svg.appendChild(g);
  return { size, g };
}

// a poster-sized SVG to letter on, on top of everything placed so far
export function sheet(host, w = 720, h = 960) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.setAttribute('width', w); svg.setAttribute('height', h);
  svg.style.cssText = 'position:absolute;left:0;top:0;overflow:visible';
  host.appendChild(svg);
  return svg;
}
