/* How each poster is dressed: the plate (the game photographed by build.js), the game's own
   pictures, and its title lettered in a display font with type.js. Each design draws into a
   720x960 box. No taglines: a title and the game (her rule, 2026-12-04). */
import { lettering, sheet } from './type.js';

// ---------- helpers ----------
function el(host, tag, css = '', attrs = {}) {
  const e = document.createElement(tag);
  e.style.cssText = css;
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  host.appendChild(e);
  return e;
}
const img = (host, src, css = '') => el(host, 'img', css, { src });
const box = (host, css, html = '') => { const e = el(host, 'div', css); e.innerHTML = html; return e; };
const line = (host, text, css) => box(host, `left:0;width:100%;text-align:center;white-space:nowrap;${css}`, text);
const rand = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

export default {
  // ---------- Hearthvale: a toy-brick village; a painted wooden sign over the valley ----------
  'hearthvale': {
    fonts: ['100px "Lilita One"', '600 30px Fredoka'],
    async draw(host, { plate }) {
      img(host, plate(), 'left:0;top:0;width:100%;height:100%;object-fit:cover;filter:saturate(1.08) brightness(1.04)');
      box(host, 'inset:0;background:linear-gradient(180deg,rgba(255,244,214,.97) 0%,rgba(255,240,205,.85) 19%,rgba(255,236,196,0) 34%)');
      box(host, 'inset:0;background:radial-gradient(ellipse at 50% 60%,transparent 60%,rgba(40,22,8,.35) 100%)');
      const svg = sheet(host);
      lettering(svg, {
        text: 'Hearthvale', font: 'Lilita One', x: 360, y: 170, width: 610, arc: 1100,
        fill: ['#fffbe8', '#ffe08a', '#f2a93b'],
        outline: [[30, '#fff4d8'], [17, '#5a3216']],
        extrude: { depth: 11, dx: 0, dy: 1, from: '#5a3216', to: '#2e170a' },
        shadow: { dy: 6, blur: 10, color: 'rgba(60,30,10,.45)' },
        sheen: 0.5,
      });
    },
  },

  // ---------- Neon Roll: chrome over a vapor sunset, the word Roll in neon script ----------
  'neon-roll': {
    fonts: ['100px Monoton', '100px "Mr Dafoe"', '700 30px "Orbitron Variable"'],
    async draw(host, { plate }) {
      img(host, plate(), 'left:0;top:0;width:100%;height:100%;object-fit:cover');
      box(host, 'inset:0;background:linear-gradient(180deg,rgba(8,2,20,.92) 0%,rgba(8,2,20,.55) 26%,rgba(8,2,20,0) 42%,rgba(8,2,20,0) 80%,rgba(8,2,20,.85) 100%)');
      const svg = sheet(host);
      const r = rand(7);
      let stars = '';
      for (let i = 0; i < 40; i++) stars += `<circle cx="${(r() * 720).toFixed(0)}" cy="${(r() * 330).toFixed(0)}" r="${(0.6 + r() * 1.6).toFixed(1)}" fill="#fff" opacity="${(0.3 + r() * 0.7).toFixed(2)}"/>`;
      svg.insertAdjacentHTML('beforeend', `<g>${stars}</g>`);
      lettering(svg, {
        text: 'NEON', font: 'Monoton', x: 360, y: 205, width: 600,
        fill: ['#ffffff', '#bff8ff', '#22e6ff', '#7a5cff', '#ff2fd0'],
        glow: { color: '#22e6ff', blur: 16, width: 6, passes: 2, opacity: 0.9 },
        outline: [[5, '#170632']],
      });
      lettering(svg, {
        text: 'Roll', font: 'Mr Dafoe', x: 430, y: 330, size: 190, transform: 'rotate(-9 430 300)',
        fill: '#fff6fd',
        glow: { color: '#ff2fd0', blur: 14, width: 12, passes: 3 },
        outline: [[9, '#ff5fdc']],
      });
    },
  },

  // ---------- Wizz Delivery: a road sign over the town, takeaways flying off it ----------
  'wizz-delivery': {
    fonts: ['100px "Bungee Shade"', '100px Bungee'],
    async draw(host, { plate }) {
      img(host, plate(), 'left:0;top:0;width:100%;height:100%;object-fit:cover;object-position:50% 70%');
      box(host, 'inset:0;background:linear-gradient(180deg,rgba(20,28,36,.78) 0%,rgba(20,28,36,.35) 30%,rgba(20,28,36,0) 46%)');
      const svg = sheet(host);
      // speed lines behind the sign
      let lines = '';
      for (let i = 0; i < 7; i++) lines += `<rect x="${-40 + i * 9}" y="${108 + i * 22}" width="${150 - i * 12}" height="7" rx="3.5" fill="#fff" opacity=".85"/>`;
      svg.insertAdjacentHTML('beforeend', `<g transform="rotate(-6 360 200)">${lines}</g>`);
      lettering(svg, {
        text: 'WIZZ', font: 'Bungee Shade', x: 372, y: 212, width: 560, transform: 'rotate(-6 360 160)',
        fill: '#ffd23a', outline: [[16, '#1d2830']],
        shadow: { dy: 8, blur: 8, color: 'rgba(0,0,0,.5)' },
      });
      // DELIVERY on a red ribbon
      svg.insertAdjacentHTML('beforeend', `<g transform="rotate(-6 360 280)">
        <path d="M70 246 h580 l-18 34 18 34 h-580 l18 -34 z" fill="#e8452c" stroke="#1d2830" stroke-width="7" stroke-linejoin="round"/></g>`);
      lettering(svg, {
        text: 'DELIVERY', font: 'Bungee', x: 360, y: 300, width: 470, transform: 'rotate(-6 360 280)',
        fill: '#fff8e8', outline: [[8, '#1d2830']],
      });
      const food = ['burger', 'pizza', 'sushi', 'taco', 'ramen', 'curry'];
      // the burger and pizza sit wholly inside the top 720x480 the wall shows, the rest below it
      const spots = [[44, 350, -14, 106], [566, 336, 12, 112], [600, 520, -8, 96], [24, 560, 10, 100], [480, 740, 8, 112], [120, 750, -10, 108]];
      food.forEach((f, i) => {
        const [x, y, rot, s] = spots[i];
        const b = box(host, `left:${x}px;top:${y}px;width:${s}px;height:${s}px;border-radius:50%;background:#fff8e8;border:6px solid #1d2830;
          box-shadow:0 10px 18px rgba(0,0,0,.45);transform:rotate(${rot}deg);display:grid;place-items:center`);
        img(b, `/wizz-delivery/assets/food/${f}.png`, `width:${s * 0.72}px;height:${s * 0.72}px;object-fit:contain`);
      });
    },
  },

  // ---------- Pocket Express: painted wooden letters, each a different toy colour ----------
  'pocket-express': {
    fonts: ['100px "Titan One"', '600 30px Fredoka'],
    async draw(host, { plate }) {
      img(host, plate(), 'left:0;top:-240px;width:100%;height:calc(100% + 240px);object-fit:cover;object-position:50% 100%');
      box(host, 'inset:0;background:linear-gradient(180deg,#bfe3f2 0%,rgba(205,234,245,.9) 16%,rgba(220,240,248,0) 30%)');
      const svg = sheet(host);
      const toy = ['#e63b2e', '#f6b51e', '#2f7fd8', '#3aa65a', '#e63b2e', '#f6b51e'];
      const common = {
        font: 'Titan One', outline: [[30, '#1f2a44'], [16, '#ffffff']],
        extrude: { depth: 10, dx: 0.6, dy: 1, from: '#1f2a44', to: '#0d1426' },
        shadow: { dy: 8, blur: 8, color: 'rgba(20,30,60,.35)' }, sheen: 0.45,
      };
      lettering(svg, { ...common, text: 'Pocket', x: 360, y: 104, size: 104, letters: toy, rotate: [-7, 4, -3], bounce: [0, -8, 2] });
      lettering(svg, { ...common, text: 'Express', x: 360, y: 200, width: 400, letters: toy.slice(2).concat(toy), rotate: [5, -4, 6, -5, 4], bounce: [0, 6, -4, 5, -2] });
    },
  },

  // ---------- Willow Mere ("Waterway Wanderer", her name for it): a storybook title page ----------
  'willow-mere': {
    fonts: ['italic 800 100px "Fraunces Variable"', '30px "Patrick Hand"'],
    async draw(host, { plate }) {
      img(host, plate(), 'left:0;top:-240px;width:100%;height:calc(100% + 240px);object-fit:cover;object-position:50% 80%');
      box(host, 'inset:0;background:linear-gradient(180deg,rgba(246,241,226,.96) 0%,rgba(246,241,226,.82) 17%,rgba(246,241,226,0) 30%)');
      box(host, 'inset:0;background:radial-gradient(ellipse at 50% 55%,transparent 60%,rgba(20,40,38,.35) 100%)');
      const svg = sheet(host);
      const common = {
        font: 'Fraunces Variable', italic: true, weight: 800, variation: "'SOFT' 100, 'WONK' 1, 'opsz' 144",
        fill: ['#2f6f66', '#1d4a44'], outline: [[14, '#f6f1e2']],
        shadow: { dy: 5, blur: 7, color: 'rgba(20,50,45,.35)' },
      };
      lettering(svg, { ...common, text: 'Waterway', x: 345, y: 88, width: 400 });
      lettering(svg, { ...common, text: 'Wanderer', x: 375, y: 162, width: 400 });
      // a ripple under the title
      svg.insertAdjacentHTML('beforeend', `<path d="M236 188 q22 -12 44 0 t44 0 t44 0 t44 0 t44 0 t44 0" fill="none" stroke="#2f6f66" stroke-width="4" stroke-linecap="round" opacity=".7"/>`);
    },
  },

  // ---------- Donut Works: a bakery box, pink glaze lettering with sprinkles ----------
  'donut-works': {
    fonts: ['100px "Cherry Bomb One"', '30px "Patrick Hand"'],
    async draw(host, { plate }) {
      box(host, 'inset:0;background:#fbe3ea url(/donut-works/images/paper-grain.jpg);background-size:360px;background-blend-mode:multiply');
      box(host, 'inset:0;background:repeating-linear-gradient(90deg,rgba(244,143,177,.22) 0 40px,transparent 40px 80px)');
      // the whole line, mixer to counter, in a wide window inside the top 720x480 the wall shows
      const win = box(host, 'left:34px;top:236px;width:632px;height:206px;border-radius:26px;overflow:hidden;border:10px solid #fff;box-shadow:0 0 0 6px #5b3a1e,0 12px 20px rgba(91,58,30,.35);transform:rotate(-1.5deg)');
      img(win, plate(), 'left:0;top:0;width:100%;height:100%;object-fit:cover;object-position:50% 52%');
      // below the wall's crop: an open box of the game's own painted donuts
      const crate = box(host, 'left:64px;top:532px;width:592px;height:380px;border-radius:22px;background:#f7c5d4;border:6px solid #5b3a1e;box-shadow:inset 0 0 0 14px #fbdbe4,0 16px 26px rgba(91,58,30,.35);transform:rotate(1.5deg)');
      box(host, 'left:84px;top:494px;width:552px;height:56px;border-radius:18px 18px 6px 6px;background:#f48fb1;border:6px solid #5b3a1e;transform:rotate(1.5deg) skewX(-8deg)');
      ['lemon', 'blue', 'mint', 'raspberry', 'sugar', 'maple'].forEach((k, i) => {
        img(crate, plate('donut-' + k), `position:absolute;left:${30 + (i % 3) * 180}px;top:${44 + Math.floor(i / 3) * 162}px;width:170px;height:170px;transform:rotate(${[-8, 6, -4, 10, -6, 4][i]}deg);filter:drop-shadow(0 5px 5px rgba(91,58,30,.35))`);
      });
      const svg = sheet(host);
      const r = rand(11);
      const cols = ['#ffffff', '#5fb8e8', '#f2dd63', '#a7ddb8', '#ff7aa8', '#c8323c'];
      const sprinkles = (id, size) => {
        let s = '';
        for (let i = 0; i < 160; i++) s += `<rect x="${(r() * 720).toFixed(0)}" y="${(30 + r() * 200).toFixed(0)}" width="${(size * 0.09).toFixed(1)}" height="${(size * 0.032).toFixed(1)}" rx="${(size * 0.016).toFixed(1)}" fill="${cols[i % cols.length]}" transform="rotate(${(r() * 180).toFixed(0)} ${(r() * 720).toFixed(0)} ${(30 + r() * 200).toFixed(0)})"/>`;
        return s;
      };
      const common = {
        font: 'Cherry Bomb One', fill: ['#ffc2d6', '#f48fb1', '#e86a98'],
        outline: [[26, '#fff4e4'], [14, '#5b3a1e']],
        extrude: { depth: 9, dx: 0, dy: 1, from: '#c8843a', to: '#8a5124' },
        shadow: { dy: 8, blur: 8, color: 'rgba(91,58,30,.35)' }, sheen: 0.5, inside: sprinkles,
      };
      lettering(svg, { ...common, text: 'Donut', x: 360, y: 104, width: 340, arc: 600 });
      lettering(svg, { ...common, text: 'Works', x: 360, y: 192, width: 330 });
      const donuts = [['pink', 4, 40, -14, 140], ['choc', 576, 30, 18, 130]];
      for (const [k, x, y, rot, s] of donuts) img(host, plate('donut-' + k), `left:${x}px;top:${y}px;width:${s}px;height:${s}px;transform:rotate(${rot}deg);filter:drop-shadow(0 6px 6px rgba(91,58,30,.35))`);
    },
  },

  // ---------- Keep Craft (Creator Rooms): gilt and stone capitals over the cutaway keep, a scroll ----------
  'creator-rooms': {
    fonts: ['900 100px Cinzel', '600 30px Fredoka'],
    async draw(host, { plate }) {
      img(host, plate(), 'left:0;top:0;width:100%;height:100%;object-fit:cover;filter:saturate(1.05)');
      box(host, 'inset:0;background:linear-gradient(180deg,#9fd0ea 0%,rgba(178,220,240,.92) 17%,rgba(200,230,244,0) 31%)');
      box(host, 'inset:0;background:radial-gradient(ellipse at 50% 62%,transparent 58%,rgba(30,40,20,.35) 100%)');
      const svg = sheet(host);
      const common = {
        font: 'Cinzel', weight: 900,
        outline: [[26, '#f6ead0'], [14, '#2b2118']],
        extrude: { depth: 9, dx: 0, dy: 1, from: '#3a2c1f', to: '#1a120b' },
        shadow: { dy: 7, blur: 9, color: 'rgba(20,20,30,.4)' }, sheen: 0.45,
      };
      lettering(svg, { ...common, text: 'KEEP', x: 200, y: 122, width: 250, fill: ['#fff3b8', '#f2c14e', '#b87a1c'] });
      lettering(svg, { ...common, text: 'CRAFT', x: 498, y: 122, width: 310, fill: ['#eef0f2', '#a9b0b8', '#5e6670'] });
    },
  },

  // ---------- Backing Band: a gig poster, the band under spotlights ----------
  'backing-band': {
    fonts: ['40px "Press Start 2P"', '30px Silkscreen'],
    async draw(host, { plate }) {
      box(host, 'inset:0;background:radial-gradient(ellipse at 50% 100%,#3a1650 0%,#1a0a24 55%,#0c0510 100%)');
      // stage lights from the top corners
      const svg0 = sheet(host);
      svg0.innerHTML = `<defs><linearGradient id="beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff2c0" stop-opacity=".55"/><stop offset="1" stop-color="#fff2c0" stop-opacity="0"/></linearGradient></defs>
        <polygon points="60,0 120,0 420,960 150,960" fill="url(#beam)" opacity=".45"/>
        <polygon points="600,0 660,0 570,960 300,960" fill="url(#beam)" opacity=".45"/>
        <polygon points="330,0 390,0 520,960 200,960" fill="url(#beam)" opacity=".25"/>`;
      // the stage at its own pixels, scaled up by a whole number so every pixel stays square
      const stage = img(host, plate('stage'), 'image-rendering:pixelated');
      await stage.decode();
      const k = Math.ceil(720 / stage.naturalWidth) + 1;   // a step bigger: the empty stage ends fall off the sides
      Object.assign(stage.style, { width: stage.naturalWidth * k + 'px', height: stage.naturalHeight * k + 'px',
        left: (720 - stage.naturalWidth * k) / 2 + 'px', top: '246px', boxShadow: '0 -2px 0 #000' });
      // the band inside the wall's 720x480 crop, and its reflection on a glossy floor below
      const mirror = img(host, plate('stage'), 'image-rendering:pixelated;opacity:.32;filter:blur(1px) saturate(1.2)');
      Object.assign(mirror.style, { width: stage.style.width, height: stage.style.height, left: stage.style.left,
        top: 246 + stage.naturalHeight * k + 'px', transform: 'scaleY(-1)',
        webkitMaskImage: 'linear-gradient(0deg,#000 0%,rgba(0,0,0,0) 70%)', maskImage: 'linear-gradient(0deg,#000 0%,rgba(0,0,0,0) 70%)' });
      const svg = sheet(host);
      const common = {
        font: 'Press Start 2P', fill: ['#fff7b0', '#ffd23a', '#ff8a1f', '#ff3b5c'],
        outline: [[10, '#120614']],
        extrude: { depth: 3, dx: 3, dy: 3, from: '#120614', to: '#120614', step: true },
      };
      lettering(svg, { ...common, text: 'BACKING', x: 360, y: 118, width: 620 });
      lettering(svg, { ...common, text: 'BAND', x: 360, y: 222, width: 400 });
      // pixel quavers
      const note = (x, y, s, c) => {
        const px = [[2, 0], [3, 0], [2, 1], [4, 1], [2, 2], [2, 3], [0, 4], [1, 4], [2, 4], [0, 5], [1, 5], [2, 5]];
        return px.map(([a, b]) => `<rect x="${x + a * s}" y="${y + b * s}" width="${s}" height="${s}" fill="${c}"/>`).join('');
      };
      svg.insertAdjacentHTML('beforeend', note(70, 150, 9, '#22e6ff') + note(640, 14, 8, '#ff2fd0') + note(610, 158, 10, '#ffd23a') + note(40, 12, 7, '#ffd23a'));
    },
  },

  // ---------- Image Studio: one photograph run through its own presets, strip by strip ----------
  'image-studio': {
    fonts: ['800 100px "Syne Variable"', 'italic 100px "Instrument Serif"'],
    async draw(host, { plate }) {
      box(host, 'inset:0;background:#0e0d12');
      const looks = ['original', 'candy-cutout', 'balloon-dawn', 'storybook', 'glossy-pop', 'dusk-teal', 'instant-film'];
      const labels = ['Original', 'Candy Cutout', 'Balloon Dawn', 'Storybook', 'Glossy Pop', 'Dusk Teal', 'Instant Film'];
      const n = looks.length, w = 720 / n;
      looks.forEach((k, i) => {
        const strip = box(host, `left:${(i * w).toFixed(2)}px;top:0;width:${(w + 0.5).toFixed(2)}px;height:960px;overflow:hidden`);
        img(strip, plate(k), `position:absolute;height:960px;width:auto;left:${(-i * w - 380).toFixed(1)}px;top:0`);
        box(strip, 'position:absolute;bottom:18px;left:50%;transform:translateX(-50%) rotate(-90deg);transform-origin:50% 50%;white-space:nowrap;font:700 13px "Syne Variable";letter-spacing:.2em;text-transform:uppercase;color:#fff;text-shadow:0 1px 4px rgba(0,0,0,.8);translate:0 -70px', labels[i]);
        if (i) box(host, `left:${(i * w - 1).toFixed(2)}px;top:0;width:2px;height:960px;background:rgba(255,255,255,.75)`);
      });
      box(host, 'inset:0;background:linear-gradient(180deg,rgba(14,13,18,.92) 0%,rgba(14,13,18,.7) 24%,rgba(14,13,18,0) 40%)');
      const svg = sheet(host);
      lettering(svg, { text: 'IMAGE', font: 'Syne Variable', weight: 800, x: 360, y: 150, width: 600, spacing: 4, fill: '#ffffff' });
      lettering(svg, { text: 'Studio', font: 'Instrument Serif', italic: true, x: 400, y: 262, size: 150, fill: ['#ff9bd2', '#ff3c9e'], shadow: { dy: 4, blur: 10, color: 'rgba(0,0,0,.6)' } });
    },
  },

  // ---------- Photo Splats: the peacock turned in 3D, its own sunset title, a print of the photo ----------
  'photo-splats': {
    fonts: ['600 100px "Fraunces Variable"', 'italic 400 30px "Fraunces Variable"'],
    async draw(host, { plate }) {
      img(host, plate(), 'left:0;top:0;width:100%;height:100%;object-fit:cover');
      box(host, 'inset:0;background:linear-gradient(180deg,rgba(22,21,28,.95) 0%,rgba(22,21,28,.8) 22%,rgba(22,21,28,0) 42%,rgba(22,21,28,0) 82%,rgba(22,21,28,.55) 100%)');
      box(host, 'inset:0;background:radial-gradient(700px 420px at 15% -8%,rgba(92,60,120,.55),transparent 70%)');
      const svg = sheet(host);
      // a few loose splats, soft ellipses in the title's colours
      const r = rand(5);
      let blobs = '';
      const cols = ['#f5b971', '#e8875e', '#8fb8e8', '#f1ebe2'];
      for (let i = 0; i < 22; i++) {
        const x = r() * 720, y = 20 + r() * 300, s = 5 + r() * 15, rot = r() * 180;
        blobs += `<ellipse cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" rx="${s.toFixed(1)}" ry="${(s * (0.35 + r() * 0.4)).toFixed(1)}" transform="rotate(${rot.toFixed(0)} ${x.toFixed(0)} ${y.toFixed(0)})" fill="${cols[i % cols.length]}" opacity="${(0.3 + r() * 0.4).toFixed(2)}"/>`;
      }
      svg.insertAdjacentHTML('beforeend', '<defs><filter id="psblur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.5"/></filter></defs>');
      blobs = `<g filter="url(#psblur)">${blobs}</g>`;
      svg.insertAdjacentHTML('beforeend', `<g>${blobs}</g>`);
      const common = {
        font: 'Fraunces Variable', weight: 600, variation: "'SOFT' 100, 'WONK' 0, 'opsz' 144",
        fill: ['#ffe2b0', '#f5b971', '#e8875e'],
        glow: { color: '#e8875e', blur: 18, width: 4, passes: 1, opacity: 0.55 },
        shadow: { dy: 5, blur: 8, color: 'rgba(0,0,0,.55)' },
      };
      lettering(svg, { ...common, text: 'Photo', x: 360, y: 150, width: 420 });
      lettering(svg, { ...common, text: 'Splats', x: 360, y: 285, width: 500 });
      // the flat photo it came from, as a print
      const print = box(host, 'left:34px;bottom:44px;width:210px;padding:10px 10px 34px;background:#f7f2e8;transform:rotate(-6deg);box-shadow:0 12px 24px rgba(0,0,0,.5)');
      img(print, '/images/peacock.jpg', 'position:static;display:block;width:100%;aspect-ratio:900/596;object-fit:cover');
      box(print, 'position:absolute;left:0;right:0;bottom:6px;text-align:center;font:italic 400 20px "Fraunces Variable";color:#3b3749', 'the photo');
    },
  },

  // ---------- Glowbound (Wax & Wane until 2026-12-04): one word of glowing wax over a warm cave ----------
  // ---------- Hollowmarch: banner-gold capitals over a dusk sky, the table of the siege below ----------
  'hollowmarch': {
    fonts: ['900 100px Cinzel'],
    async draw(host, { plate }) {
      img(host, plate(), 'left:0;top:0;width:100%;height:100%;object-fit:cover;filter:saturate(1.06)');
      // dusk over the table: night blue at the top, a last warm band, then the table itself
      box(host, 'inset:0;background:linear-gradient(180deg,#141b33 0%,rgba(28,34,66,.96) 15%,rgba(74,48,58,.78) 25%,rgba(120,70,50,.25) 33%,rgba(0,0,0,0) 40%,rgba(0,0,0,0) 86%,rgba(16,10,6,.6) 100%)');
      const svg = sheet(host);
      const r = rand(17);
      let sky = '';
      for (let i = 0; i < 46; i++) sky += `<circle cx="${(r() * 720).toFixed(0)}" cy="${(r() * 200).toFixed(0)}" r="${(0.6 + r() * 1.6).toFixed(1)}" fill="#fff4d6" opacity="${(0.35 + r() * 0.6).toFixed(2)}"/>`;
      // a crescent moon over the north road
      sky += '<circle cx="612" cy="70" r="34" fill="#fff0c4" opacity=".95"/><circle cx="626" cy="60" r="31" fill="#18203c"/>';
      svg.insertAdjacentHTML('beforeend', sky);
      lettering(svg, {
        text: 'HOLLOWMARCH', font: 'Cinzel', weight: 900, x: 360, y: 190, width: 650,
        fill: ['#fff3c2', '#ffc85c', '#c9821f'],
        outline: [[22, '#2a1408'], [10, '#8e2a22']],
        extrude: { depth: 8, dx: 0, dy: 1, from: '#5a1a14', to: '#22100a' },
        glow: { color: '#ffb04a', blur: 16, width: 4, passes: 1, opacity: 0.45 },
        shadow: { dy: 6, blur: 10, color: 'rgba(0,0,0,.6)' },
        sheen: 0.45,
      });
    },
  },

  'glowbound': {
    fonts: ['900 100px "Fraunces Variable"', '600 30px Fredoka'],
    async draw(host, { plate }) {
      img(host, plate(), 'left:0;top:0;width:100%;height:100%;object-fit:cover');
      box(host, 'inset:0;background:linear-gradient(180deg,rgba(24,14,34,.92) 0%,rgba(28,16,40,.8) 22%,rgba(28,16,40,.3) 33%,rgba(28,16,40,0) 42%,rgba(28,16,40,0) 84%,rgba(20,12,28,.7) 100%)');
      const svg = sheet(host);
      // warm motes and little wax bubbles drifting behind the title
      const r = rand(9);
      let bubbles = '';
      for (let i = 0; i < 9; i++) {
        const x = [40, 660, 120, 600, 30, 690, 250, 470, 360][i], y = 30 + r() * 300, s = 6 + r() * 18;
        bubbles += `<ellipse cx="${x}" cy="${y.toFixed(0)}" rx="${s.toFixed(1)}" ry="${(s * (1.05 + r() * 0.2)).toFixed(1)}" fill="url(#gbbub)" opacity="${(0.4 + r() * 0.4).toFixed(2)}"/>`;
      }
      for (let i = 0; i < 40; i++) bubbles += `<circle cx="${(r() * 720).toFixed(0)}" cy="${(r() * 360).toFixed(0)}" r="${(0.8 + r() * 1.8).toFixed(1)}" fill="#ffd9a0" opacity="${(0.3 + r() * 0.6).toFixed(2)}"/>`;
      svg.insertAdjacentHTML('beforeend', `<defs>
        <radialGradient id="gbbub" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#fff2b8"/><stop offset=".45" stop-color="#ffaa2e"/><stop offset="1" stop-color="#e0561c"/></radialGradient>
        <filter id="gbsoft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1"/></filter>
      </defs><g filter="url(#gbsoft)">${bubbles}</g>`);
      const soft = "'SOFT' 100, 'WONK' 1, 'opsz' 144";
      lettering(svg, {
        text: 'Glowbound', font: 'Fraunces Variable', weight: 900, variation: soft, x: 360, y: 205, width: 640,
        fill: ['#fff6cc', '#ffc64a', '#ff8f24', '#e0541c'],
        glow: { color: '#ff7a1e', blur: 20, width: 6, passes: 2, opacity: 0.8 },
        sheen: 0.4,
      });
    },
  },

  // ---------- Machine Imaginaire: an exhibition poster on its own cream paper ----------
  'machine-imaginaire': {
    fonts: ['700 100px "Syne Variable"', '500 30px "Syne Variable"'],
    async draw(host, { plate }) {
      // the paper is the pictures' own ground colour, read off the hero
      const hero = new Image(); hero.src = plate('dunham'); await hero.decode();
      const cv = document.createElement('canvas'); cv.width = cv.height = 1;
      cv.getContext('2d').drawImage(hero, 4, 4, 1, 1, 0, 0, 1, 1);
      const [pr, pg, pb] = cv.getContext('2d').getImageData(0, 0, 1, 1).data;
      const paper = `rgb(${pr},${pg},${pb})`, ink = '#1f3b57', rust = '#d9442a';
      box(host, `inset:0;background:${paper}`);
      // the circle limit, about 500px across (the disc fills ~1400 of the canvas's 1500)
      const k = 500 / 1400, w = 2400 * k, h = 1500 * k;
      img(host, plate('dunham'), `left:${360 - w / 2}px;top:${568 - h / 2}px;width:${w}px;height:${h}px`);
      // a catalogue row of other styles, each with its artist
      const works = [['kelly', 'Kelly'], ['riley', 'Riley'], ['vasarely', 'Vasarely'], ['escher', 'Escher'], ['hobbs', 'Hobbs']];
      const cw = 116, gap = 15, x0 = (720 - (works.length * cw + (works.length - 1) * gap)) / 2;
      works.forEach(([key, name], i) => {
        const card = box(host, `left:${x0 + i * (cw + gap)}px;top:836px;width:${cw}px;height:${cw * 0.72}px;overflow:hidden;outline:2px solid ${ink}`);
        img(card, plate(key), 'display:block;width:100%;height:100%;object-fit:cover');
        box(host, `left:${x0 + i * (cw + gap)}px;top:${836 + cw * 0.72 + 8}px;width:${cw}px;text-align:center;font:500 15px "Syne Variable";letter-spacing:.14em;text-transform:uppercase;color:${ink}`, name);
      });
      const svg = sheet(host);
      lettering(svg, {
        text: 'MACHINE', font: 'Syne Variable', weight: 700, x: 360, y: 150, width: 650, fill: ink,
        outline: [[5, ink]],
        // Riley's waves run through the letters: thin paper lines, each a little out of phase
        inside: (id, size) => {
          let d = '';
          for (let y = 150 - size; y < 170; y += 9) {
            let p = `M -20 ${y.toFixed(1)}`;
            for (let x = -20; x <= 740; x += 10) p += ` L ${x} ${(y + 3.2 * Math.sin(x / 38 + y / 21)).toFixed(1)}`;
            d += `<path d="${p}" fill="none" stroke="${paper}" stroke-width="2.6"/>`;
          }
          return d;
        },
      });
      lettering(svg, { text: 'imaginaire', font: 'Syne Variable', weight: 500, x: 360, y: 238, width: 560, spacing: 6, fill: rust });
    },
  },

  // ---------- Reedwater: a pink dawn mist, the title in lake blue between two clumps of reeds ----------
  'reedwater': {
    fonts: ['600 100px "Fraunces Variable"', '30px "Patrick Hand"'],
    async draw(host, { plate }) {
      img(host, plate(), 'left:0;top:0;width:100%;height:100%;object-fit:cover;filter:saturate(1.05)');
      box(host, 'inset:0;background:linear-gradient(180deg,#f7e3dc 0%,rgba(247,227,220,.9) 19%,rgba(247,227,220,.5) 30%,rgba(247,227,220,0) 40%,rgba(0,0,0,0) 86%,rgba(30,50,50,.3) 100%)');
      const svg = sheet(host);
      // reeds and bulrushes at both sides of the title, and a heron's flight line
      const reeds = (x0, flip) => {
        let s = '';
        for (let i = 0; i < 7; i++) {
          const x = x0 + flip * i * 11, h = 120 + ((i * 37) % 60), lean = flip * (6 + (i % 3) * 5);
          s += `<path d="M ${x} 330 q ${lean * 0.4} ${-h * 0.5} ${lean} ${-h}" stroke="#4f6e3a" stroke-width="5" fill="none" stroke-linecap="round"/>`;
          if (i % 2 === 0) s += `<rect x="${x + lean - 6}" y="${330 - h - 4}" width="12" height="34" rx="6" fill="#6b4a2e" transform="rotate(${lean * 0.5} ${x + lean} ${330 - h})"/>`;
        }
        return s;
      };
      svg.insertAdjacentHTML('beforeend', `<g opacity=".92">${reeds(28, 1)}${reeds(692, -1)}</g>
        <g fill="none" stroke="#4a5a62" stroke-width="3" stroke-linecap="round"><path d="M 470 64 q 12 -12 24 0 q 12 -12 24 0"/><path d="M 520 92 q 8 -8 16 0 q 8 -8 16 0"/></g>`);
      const soft = "'SOFT' 100, 'WONK' 0, 'opsz' 144";
      lettering(svg, {
        text: 'Reedwater', font: 'Fraunces Variable', weight: 600, variation: soft, x: 360, y: 190, width: 560,
        fill: ['#e9f4f2', '#9cc8cf', '#3f7f95'],
        outline: [[20, '#fbf4ee'], [10, '#24485a']],
        extrude: { depth: 8, dx: 0, dy: 1, from: '#24485a', to: '#12242e' },
        shadow: { dy: 6, blur: 10, color: 'rgba(20,40,50,.35)' },
        sheen: 0.45,
      });
    },
  },

  // ---------- The Garden Shed ("The Florist's Shed", the title on her own painted poster):
  // a pale wooden sign over the bench, roses at its corners ----------
  'the-garden-shed': {
    fonts: ['600 100px "Fraunces Variable"'],
    async draw(host, { plate }) {
      img(host, plate(), 'left:0;top:0;width:100%;height:100%;object-fit:cover;filter:saturate(1.06) brightness(1.03)');
      box(host, 'inset:0;background:radial-gradient(ellipse at 50% 45%,transparent 55%,rgba(40,22,8,.4) 100%)');
      // the sign: boards of pale wood, nailed, hung a little crooked
      const sign = box(host, `left:92px;top:14px;width:536px;height:168px;border-radius:14px;transform:rotate(-1.2deg);
        background:repeating-linear-gradient(180deg,rgba(90,55,25,.16) 0 2px,transparent 2px 68px),
          repeating-linear-gradient(90deg,rgba(120,80,40,.06) 0 3px,transparent 3px 23px),
          linear-gradient(180deg,#f2dcb4,#e3c08c);
        border:6px solid #8a5a32;box-shadow:0 0 0 3px #4a2e16,0 14px 24px rgba(30,16,6,.5),inset 0 2px 0 rgba(255,255,255,.5)`);
      for (const [x, y] of [[14, 12], [502, 12], [14, 136], [502, 136]]) box(sign, `left:${x}px;top:${y}px;width:9px;height:9px;border-radius:50%;background:#5a3a1e;box-shadow:inset 1px 1px 0 rgba(255,255,255,.35)`);
      const svg = sheet(host);
      // roses and leaves at the sign's corners, as on her poster
      const rose = (x, y, r, c, d) => `<g transform="translate(${x} ${y})"><circle r="${r}" fill="${c}" stroke="${d}" stroke-width="2"/>`
        + `<path d="M ${-r * 0.5} ${r * 0.1} q 0 ${-r * 0.6} ${r * 0.5} ${-r * 0.5} q ${r * 0.5} ${r * 0.1} ${r * 0.3} ${r * 0.55} q ${-r * 0.3} ${r * 0.3} ${-r * 0.55} 0" fill="none" stroke="${d}" stroke-width="2.4" stroke-linecap="round"/>`
        + `<path d="M ${-r * 0.85} ${r * 0.2} q ${r * 0.85} ${r * 0.9} ${r * 1.7} 0" fill="none" stroke="${d}" stroke-width="2" opacity=".7"/></g>`;
      const leaf = (x, y, a) => `<path transform="translate(${x} ${y}) rotate(${a})" d="M0 0 q 14 -12 30 0 q -16 12 -30 0z" fill="#5f8f3e" stroke="#3a5a24" stroke-width="1.6"/>`;
      const corner = (x, y, flip) => [leaf(x + flip * 22, y + 12, flip > 0 ? 20 : 160), leaf(x - flip * 6, y + 30, flip > 0 ? 70 : 110), leaf(x + flip * 30, y - 10, flip > 0 ? -30 : 210),
        rose(x, y, 22, '#c9374f', '#7e1e31'), rose(x + flip * 34, y + 18, 15, '#ec9cc0', '#b9579a'), rose(x + flip * 8, y + 36, 11, '#f7f2e6', '#a99f88')].join('');
      svg.insertAdjacentHTML('beforeend', corner(112, 38, 1) + corner(608, 38, -1));
      const soft = "'SOFT' 100, 'WONK' 1, 'opsz' 144";
      const ink = { font: 'Fraunces Variable', weight: 700, variation: soft, fill: ['#6a3a1c', '#4a2410'], outline: [[10, '#f8ead0']], shadow: { dy: 3, blur: 4, color: 'rgba(60,30,10,.3)' } };
      lettering(svg, { ...ink, text: 'The', x: 360, y: 70, size: 38, weight: 600 });
      lettering(svg, { ...ink, text: 'Florist’s Shed', x: 360, y: 146, width: 400 });
    },
  },

  // ---------- Letters to Ashfield: writing paper over the village green, the title in
  // Post Office red, a stamp of the church tower and a wavy postmark ----------
  'letters-to-ashfield': {
    fonts: ['600 100px "Fraunces Variable"', '30px "Patrick Hand"'],
    async draw(host, { plate }) {
      img(host, plate(), 'left:0;top:0;width:100%;height:100%;object-fit:cover;filter:saturate(1.05)');
      box(host, 'inset:0;background:linear-gradient(180deg,#fbf6ea 0%,rgba(251,246,234,.95) 21%,rgba(251,246,234,.55) 31%,rgba(251,246,234,0) 40%)');
      // an airmail edge along the top
      box(host, 'left:0;top:0;width:100%;height:12px;background:repeating-linear-gradient(135deg,#c8352b 0 18px,#fbf6ea 18px 30px,#2f4a7a 30px 48px,#fbf6ea 48px 60px)');
      const svg = sheet(host);
      // the stamp (a perforated edge, the tower and its clock) and the postmark's wavy lines
      svg.insertAdjacentHTML('beforeend', `<g transform="translate(596 34) rotate(6)">
          <rect x="0" y="0" width="92" height="112" fill="#fbf6ea" stroke="#c8352b" stroke-width="3" stroke-dasharray="5 4"/>
          <rect x="9" y="9" width="74" height="94" fill="#cfe4ef"/>
          <rect x="9" y="80" width="74" height="23" fill="#8ab85a"/>
          <rect x="30" y="34" width="32" height="56" fill="#c4bcab"/><rect x="28" y="28" width="7" height="8" fill="#c4bcab"/><rect x="43" y="28" width="7" height="8" fill="#c4bcab"/><rect x="57" y="28" width="7" height="8" fill="#c4bcab"/>
          <circle cx="46" cy="50" r="8" fill="#26303a" stroke="#d6a843" stroke-width="2"/><path d="M46 50 l0 -5 M46 50 l4 2" stroke="#e9cf7a" stroke-width="1.6"/>
          <rect x="42" y="70" width="8" height="20" fill="#5a3a26"/>
        </g>
        <g fill="none" stroke="rgba(47,74,122,.55)" stroke-width="3">
          <circle cx="616" cy="196" r="36"/><circle cx="616" cy="196" r="28"/>
          <path d="M 652 180 q 12 -8 24 0 t 24 0 t 24 0"/><path d="M 652 196 q 12 -8 24 0 t 24 0 t 24 0"/><path d="M 652 212 q 12 -8 24 0 t 24 0 t 24 0"/>
        </g>
        <text x="616" y="193" text-anchor="middle" font-family="Patrick Hand" font-size="13" fill="rgba(47,74,122,.7)">ASHFIELD</text>
        <text x="616" y="208" text-anchor="middle" font-family="Patrick Hand" font-size="12" fill="rgba(47,74,122,.7)">FIRST POST</text>`);
      const soft = "'SOFT' 100, 'WONK' 1, 'opsz' 144";
      const ink = { font: 'Fraunces Variable', weight: 600, variation: soft,
        fill: ['#e8584c', '#c8352b', '#9e271f'], outline: [[18, '#fbf6ea'], [8, '#2f4a7a']],
        extrude: { depth: 6, dx: 0, dy: 1, from: '#2f4a7a', to: '#1a2a48' }, shadow: { dy: 5, blur: 8, color: 'rgba(30,40,60,.3)' }, sheen: 0.35 };
      lettering(svg, { ...ink, text: 'Letters to', x: 290, y: 96, width: 330 });
      lettering(svg, { ...ink, text: 'Ashfield', x: 290, y: 196, width: 470 });
    },
  },

  // ---------- The Wizard's Muddle: the 3D study under a night sky; the title in her pick,
  // Almendra, in warm gold with an ink outline and a candle glow, arched a little like a
  // spellbook's spine, with sparkles ----------
  'the-wizards-muddle': {
    fonts: ['700 100px "Almendra"'],
    async draw(host, { plate }) {
      img(host, plate(), 'left:0;top:0;width:100%;height:100%;object-fit:cover;filter:saturate(1.05)');
      // the night over the beam: deep plum, a few stars, fading into the room
      box(host, 'left:0;top:0;width:100%;height:260px;background:linear-gradient(180deg,#120c24 0%,#1c1434 62%,rgba(28,20,52,0) 100%)');
      const r = rand(11), svg = sheet(host);
      let stars = '';
      for (let i = 0; i < 46; i++) {
        const x = r() * 720, y = 8 + r() * 190, k = 0.6 + r() * 1.6;
        stars += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${k.toFixed(2)}" fill="#fff4cc" opacity="${(0.35 + r() * 0.6).toFixed(2)}"/>`;
      }
      const spark = (x, y, s, c = '#ffe58a') => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 -12 L3 -3 L12 0 L3 3 L0 12 L-3 3 L-12 0 L-3 -3Z" fill="${c}"/>`;
      svg.insertAdjacentHTML('beforeend', stars + spark(70, 70, 1.3) + spark(650, 58, 1.1) + spark(612, 176, 0.8, '#cbb4ff') + spark(104, 190, 0.7, '#cbb4ff'));
      const ink = { font: 'Almendra', weight: 700,
        fill: ['#fff3c4', '#ffd46a', '#e9a334'], outline: [[16, '#2a1b2e']],
        glow: { color: '#ffb84a', blur: 18, width: 6 },
        extrude: { depth: 5, dx: 0, dy: 1, from: '#2a1b2e', to: '#140c18' },
        shadow: { dy: 6, blur: 10, color: 'rgba(0,0,0,.55)' }, sheen: 0.3 };
      lettering(svg, { ...ink, text: 'The', x: 360, y: 62, size: 44 });
      lettering(svg, { ...ink, text: 'Wizard’s Muddle', x: 360, y: 158, width: 620, arc: 1400 });
    },
  },

  // ---------- Blackout: the yard at night under its lamps, lifted into the wall's crop; the
  // title in blocky caps, cold as the fog, with a night-vision green edge; no tagline ----------
  'blackout': {
    fonts: ['100px Bungee'],
    async draw(host, { plate }) {
      box(host, 'inset:0;background:#161c1e');
      img(host, plate(), 'left:-98px;top:-260px;width:915px;height:1220px;object-fit:cover;filter:contrast(1.08) saturate(1.1)');
      box(host, 'left:0;top:0;width:100%;height:280px;background:linear-gradient(180deg,rgba(14,18,20,.96) 0%,rgba(16,21,23,.82) 55%,rgba(16,21,23,0) 100%)');
      // a scanline wash, as through the night-vision goggles
      box(host, 'left:0;top:0;width:100%;height:240px;opacity:.25;background:repeating-linear-gradient(180deg,rgba(125,250,168,.18) 0 1px,rgba(0,0,0,0) 1px 4px)');
      const svg = sheet(host);
      lettering(svg, {
        text: 'BLACKOUT', font: 'Bungee', x: 360, y: 162, width: 620,
        fill: ['#f2f6f4', '#c8d4d1', '#8d9a98'],
        outline: [[14, '#0b0f10'], [5, '#35704b']],
        glow: { color: '#7dfaa8', blur: 16, width: 4, opacity: 0.55 },
        shadow: { dy: 6, blur: 10, color: 'rgba(0,0,0,.7)' }, sheen: 0.3,
      });
      // a lamp's warm pool caught under the title
      box(host, 'left:120px;top:196px;width:480px;height:3px;background:linear-gradient(90deg,rgba(231,207,138,0),#e7cf8a 50%,rgba(231,207,138,0));opacity:.7');
    },
  },

  // ---------- Lantern Deep: a fighter in the torchlit halls; the title in the Tiny Dungeon's
  // own chunky pixels, lit like the lantern; no tagline ----------
  'lantern-deep': {
    fonts: ['400 60px "Press Start 2P"'],
    async draw(host, { plate }) {
      box(host, 'inset:0;background:#0b0705');
      img(host, plate(), 'left:0;top:-70px;width:100%;height:calc(100% + 70px);object-fit:cover;image-rendering:pixelated');
      box(host, 'left:0;top:0;width:100%;height:300px;background:linear-gradient(180deg,rgba(10,6,4,.95) 0%,rgba(10,6,4,.75) 60%,rgba(10,6,4,0) 100%)');
      const svg = sheet(host);
      const r = rand(23);
      let embers = '';
      for (let i = 0; i < 30; i++) {
        const s = 2 + Math.floor(r() * 3) * 2;
        embers += `<rect x="${(r() * 720).toFixed(0)}" y="${(r() * 260).toFixed(0)}" width="${s}" height="${s}" fill="${r() < 0.5 ? '#ffb347' : '#e3b94c'}" opacity="${(0.25 + r() * 0.6).toFixed(2)}"/>`;
      }
      svg.insertAdjacentHTML('beforeend', embers);
      const px = { font: 'Press Start 2P',
        fill: ['#fff3c4', '#ffcf5a', '#e08a2a', '#b33a2b'],
        outline: [[14, '#1c110b']],
        extrude: { depth: 8, dx: 0, dy: 1, from: '#5a3a24', to: '#1c110b' },
        glow: { color: '#ff9a2e', blur: 22, width: 6, opacity: 0.6 },
        shadow: { dy: 6, blur: 8, color: 'rgba(0,0,0,.7)' } };
      lettering(svg, { ...px, text: 'LANTERN', x: 360, y: 118, width: 600 });
      lettering(svg, { ...px, text: 'DEEP', x: 360, y: 218, width: 360 });
    },
  },

  // ---------- Marble Run: the walnut pegboard on the game's own leather desk, the title
  // in polished brass like its frame's corners; no tagline (her rule) ----------
  'marble-run': {
    fonts: ['900 100px Cinzel'],
    async draw(host, { plate }) {
      box(host, "inset:0;background:#221a14 url('/marble-run/assets/leather.jpg') 0 0/360px auto repeat");
      box(host, 'inset:0;background:radial-gradient(ellipse at 50% 45%,rgba(0,0,0,0) 30%,rgba(10,6,2,.7) 100%)');
      // the board alone: the plate's black above and below it cut away
      img(host, plate(), 'left:0;top:28px;width:100%;height:100%;object-fit:cover;clip-path:inset(17.8% 0 18% 0);filter:saturate(1.08) drop-shadow(0 10px 16px rgba(0,0,0,.6))');
      const svg = sheet(host);
      const brass = { font: 'Cinzel', weight: 900,
        fill: ['#fff1bf', '#f1d38c', '#d5a94f', '#9a6a22', '#e2bb68'],
        outline: [[16, '#1c1108'], [6, '#5a3a10']],
        extrude: { depth: 7, dx: 0, dy: 1, from: '#6a4614', to: '#24160a' },
        shadow: { dy: 6, blur: 10, color: 'rgba(0,0,0,.65)' }, sheen: 0.6 };
      lettering(svg, { ...brass, text: 'MARBLE RUN', x: 360, y: 150, width: 650 });
      // a marble resting on the rule under the title
      svg.insertAdjacentHTML('beforeend', `<defs>
        <linearGradient id="mrrule" x1="0" x2="1"><stop offset="0" stop-color="#b8862f" stop-opacity="0"/><stop offset=".2" stop-color="#e2bb68"/><stop offset=".8" stop-color="#e2bb68"/><stop offset="1" stop-color="#b8862f" stop-opacity="0"/></linearGradient>
        <radialGradient id="mrball" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#ffffff"/><stop offset=".25" stop-color="#b9d3ee"/><stop offset=".7" stop-color="#3f6fa8"/><stop offset="1" stop-color="#1a2f52"/></radialGradient>
      </defs>
      <rect x="90" y="176" width="540" height="4" rx="2" fill="url(#mrrule)"/>
      <circle cx="360" cy="165" r="11" fill="url(#mrball)" stroke="#0d1626" stroke-width="1.5"/>`);
    },
  },

  // ---------- Toy Racers: the pack round the bend on the workbench; the game's own logo
  // face, Lilita One, as chunky moulded plastic, each letter in one of the cars' paints,
  // under a chequered-flag band; no tagline (her call) ----------
  'toy-racers': {
    fonts: ['100px "Lilita One"'],
    async draw(host, { plate }) {
      // the picture lifted a little, so the pack is inside the top 720x480 the wall shows
      img(host, plate(), 'left:0;top:-110px;width:100%;height:calc(100% + 110px);object-fit:cover;filter:saturate(1.1) brightness(1.04)');
      // the warm dark of the room behind the desk, deepened so the letters sit on it
      box(host, 'left:0;top:0;width:100%;height:320px;background:linear-gradient(180deg,rgba(34,22,14,.95) 0%,rgba(40,26,16,.8) 60%,rgba(40,26,16,0) 100%)');
      // a strip of chequered flag across the top
      const flag = box(host, 'left:0;top:0;width:100%;height:22px;background:repeating-conic-gradient(#f4f1ea 0 25%,#26262a 0 50%) 0 0/22px 22px;opacity:.9');
      flag.style.boxShadow = '0 3px 8px rgba(0,0,0,.4)';
      const svg = sheet(host);
      const paint = ['#d2402d', '#2c7ecb', '#e9b02a', '#5aa73c', '#8a5cc4', '#2fa5a0', '#e2762a'];
      const plastic = { font: 'Lilita One',
        outline: [[18, '#fffaf0'], [9, '#1d1a22']],
        extrude: { depth: 9, dx: 0, dy: 1, from: '#1d1a22', to: '#0d0b10' },
        shadow: { dy: 8, blur: 12, color: 'rgba(0,0,0,.55)' }, sheen: 0.55 };
      lettering(svg, { ...plastic, text: 'TOY', x: 360, y: 104, size: 78, letters: paint.slice(0, 3), fill: '#d2402d',
        rotate: [-6, 3, -4], bounce: [0, -6, 2] });
      lettering(svg, { ...plastic, text: 'RACERS', x: 360, y: 236, width: 560, letters: paint.slice(3).concat(paint), fill: '#5aa73c',
        rotate: [-3, 2, -2, 3, -2, 2], bounce: [2, -3, 1, -4, 2, -2] });
    },
  },
};
