/* How each poster is dressed: the plate (the game photographed by build.js), the game's own
   pictures, and its title lettered in a display font with type.js. Each design draws into a
   720x960 box. Taglines are short on purpose: the wall shows posters about 300px wide. */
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
      line(host, 'build a village, room by room', 'top:222px;font:600 31px Fredoka;color:#5a3216;letter-spacing:.02em');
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
      line(host, 'HOLD &middot; RELEASE &middot; FLY', 'bottom:46px;font:700 26px "Orbitron Variable";letter-spacing:.32em;color:#bff8ff;text-shadow:0 0 10px #22e6ff,0 0 22px #22e6ff');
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
      const spots = [[40, 360, -14, 118], [560, 360, 12, 120], [600, 520, -8, 96], [24, 560, 10, 100], [480, 740, 8, 112], [120, 750, -10, 108]];
      food.forEach((f, i) => {
        const [x, y, rot, s] = spots[i];
        const b = box(host, `left:${x}px;top:${y}px;width:${s}px;height:${s}px;border-radius:50%;background:#fff8e8;border:6px solid #1d2830;
          box-shadow:0 10px 18px rgba(0,0,0,.45);transform:rotate(${rot}deg);display:grid;place-items:center`);
        img(b, `/wizz-delivery/assets/food/${f}.png`, `width:${s * 0.72}px;height:${s * 0.72}px;object-fit:contain`);
      });
      line(host, 'hot food &middot; quick streets', 'bottom:34px;font:30px Bungee;color:#ffd23a;-webkit-text-stroke:2px #1d2830;paint-order:stroke;text-shadow:0 4px 0 #1d2830,0 8px 14px rgba(0,0,0,.6)');
    },
  },

  // ---------- Toy Train: painted wooden letters, each a different toy colour ----------
  'toy-train': {
    fonts: ['100px "Titan One"', '600 30px Fredoka'],
    async draw(host, { plate }) {
      img(host, plate(), 'left:0;top:0;width:100%;height:100%;object-fit:cover;object-position:50% 100%');
      box(host, 'inset:0;background:linear-gradient(180deg,#bfe3f2 0%,rgba(205,234,245,.9) 24%,rgba(220,240,248,0) 44%)');
      const svg = sheet(host);
      const toy = ['#e63b2e', '#f6b51e', '#2f7fd8', '#3aa65a', '#e63b2e', '#f6b51e'];
      const common = {
        font: 'Titan One', outline: [[30, '#1f2a44'], [16, '#ffffff']],
        extrude: { depth: 10, dx: 0.6, dy: 1, from: '#1f2a44', to: '#0d1426' },
        shadow: { dy: 8, blur: 8, color: 'rgba(20,30,60,.35)' }, sheen: 0.45,
      };
      lettering(svg, { ...common, text: 'Toy', x: 360, y: 158, size: 150, letters: toy, rotate: [-7, 4, -3], bounce: [0, -8, 2] });
      lettering(svg, { ...common, text: 'Train', x: 360, y: 300, width: 540, letters: toy.slice(2).concat(toy), rotate: [5, -4, 6, -5, 4], bounce: [0, 6, -4, 5, -2] });
      line(host, 'lay the track &middot; run the line', 'bottom:40px;font:600 32px Fredoka;color:#fff;text-shadow:0 3px 0 #1f2a44,0 0 14px rgba(0,0,0,.4)');
    },
  },

  // ---------- Willow Mere ("Waterway Wanderer", her name for it): a storybook title page ----------
  'willow-mere': {
    fonts: ['italic 800 100px "Fraunces Variable"', '30px "Patrick Hand"'],
    async draw(host, { plate }) {
      img(host, plate(), 'left:0;top:0;width:100%;height:100%;object-fit:cover;object-position:50% 80%');
      box(host, 'inset:0;background:linear-gradient(180deg,rgba(246,241,226,.96) 0%,rgba(246,241,226,.82) 25%,rgba(246,241,226,0) 44%)');
      box(host, 'inset:0;background:radial-gradient(ellipse at 50% 55%,transparent 60%,rgba(20,40,38,.35) 100%)');
      const svg = sheet(host);
      const common = {
        font: 'Fraunces Variable', italic: true, weight: 800, variation: "'SOFT' 100, 'WONK' 1, 'opsz' 144",
        fill: ['#2f6f66', '#1d4a44'], outline: [[14, '#f6f1e2']],
        shadow: { dy: 5, blur: 7, color: 'rgba(20,50,45,.35)' },
      };
      lettering(svg, { ...common, text: 'Waterway', x: 350, y: 132, width: 560 });
      lettering(svg, { ...common, text: 'Wanderer', x: 380, y: 236, width: 560 });
      // a ripple under the title
      svg.insertAdjacentHTML('beforeend', `<path d="M180 272 q22 -12 44 0 t44 0 t44 0 t44 0 t44 0 t44 0 t44 0 t44 0" fill="none" stroke="#2f6f66" stroke-width="4" stroke-linecap="round" opacity=".7"/>`);
      line(host, 'row the mere &middot; bring the ducklings home', 'top:290px;font:31px "Patrick Hand";color:#1d4a44');
    },
  },

  // ---------- Donut Works: a bakery box, pink glaze lettering with sprinkles ----------
  'donut-works': {
    fonts: ['100px "Cherry Bomb One"', '30px "Patrick Hand"'],
    async draw(host, { plate }) {
      box(host, 'inset:0;background:#fbe3ea url(/donut-works/images/paper-grain.jpg);background-size:360px;background-blend-mode:multiply');
      box(host, 'inset:0;background:repeating-linear-gradient(90deg,rgba(244,143,177,.22) 0 40px,transparent 40px 80px)');
      // the factory, in a window
      const win = box(host, 'left:70px;top:350px;width:580px;height:550px;border-radius:34px;overflow:hidden;border:10px solid #fff;box-shadow:0 0 0 6px #5b3a1e,0 18px 30px rgba(91,58,30,.4);transform:rotate(-2deg)');
      img(win, plate(), 'width:100%;height:100%;object-fit:cover;object-position:50% 60%');
      const svg = sheet(host);
      const r = rand(11);
      const cols = ['#ffffff', '#5fb8e8', '#f2dd63', '#a7ddb8', '#ff7aa8', '#c8323c'];
      const sprinkles = (id, size) => {
        let s = '';
        for (let i = 0; i < 160; i++) s += `<rect x="${(r() * 720).toFixed(0)}" y="${(40 + r() * 300).toFixed(0)}" width="${(size * 0.09).toFixed(1)}" height="${(size * 0.032).toFixed(1)}" rx="${(size * 0.016).toFixed(1)}" fill="${cols[i % cols.length]}" transform="rotate(${(r() * 180).toFixed(0)} ${(r() * 720).toFixed(0)} ${(40 + r() * 300).toFixed(0)})"/>`;
        return s;
      };
      const common = {
        font: 'Cherry Bomb One', fill: ['#ffc2d6', '#f48fb1', '#e86a98'],
        outline: [[26, '#fff4e4'], [14, '#5b3a1e']],
        extrude: { depth: 9, dx: 0, dy: 1, from: '#c8843a', to: '#8a5124' },
        shadow: { dy: 8, blur: 8, color: 'rgba(91,58,30,.35)' }, sheen: 0.5, inside: sprinkles,
      };
      lettering(svg, { ...common, text: 'Donut', x: 360, y: 150, width: 470, arc: 700 });
      lettering(svg, { ...common, text: 'Works', x: 360, y: 272, width: 450 });
      const donuts = [['pink', 6, 330, -14, 160], ['choc', 560, 300, 18, 150], ['lemon', -6, 770, 10, 150], ['blue', 572, 800, -16, 160], ['raspberry', 580, 560, 8, 120], ['mint', 8, 560, -6, 118]];
      for (const [k, x, y, rot, s] of donuts) img(host, plate('donut-' + k), `left:${x}px;top:${y}px;width:${s}px;height:${s}px;transform:rotate(${rot}deg);filter:drop-shadow(0 6px 6px rgba(91,58,30,.35))`);
      line(host, 'belts, fryers &amp; very silly orders', 'top:298px;font:30px "Patrick Hand";color:#5b3a1e');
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
        left: (720 - stage.naturalWidth * k) / 2 + 'px', bottom: '70px', boxShadow: '0 -2px 0 #000' });
      const svg = sheet(host);
      const common = {
        font: 'Press Start 2P', fill: ['#fff7b0', '#ffd23a', '#ff8a1f', '#ff3b5c'],
        outline: [[10, '#120614']],
        extrude: { depth: 3, dx: 3, dy: 3, from: '#120614', to: '#120614', step: true },
      };
      lettering(svg, { ...common, text: 'BACKING', x: 360, y: 150, width: 620 });
      lettering(svg, { ...common, text: 'BAND', x: 360, y: 268, width: 420 });
      // pixel quavers
      const note = (x, y, s, c) => {
        const px = [[2, 0], [3, 0], [2, 1], [4, 1], [2, 2], [2, 3], [0, 4], [1, 4], [2, 4], [0, 5], [1, 5], [2, 5]];
        return px.map(([a, b]) => `<rect x="${x + a * s}" y="${y + b * s}" width="${s}" height="${s}" fill="${c}"/>`).join('');
      };
      svg.insertAdjacentHTML('beforeend', note(36, 300, 9, '#22e6ff') + note(640, 40, 8, '#ff2fd0') + note(620, 300, 10, '#ffd23a') + note(52, 22, 7, '#ffd23a'));
      line(host, 'LIVE &middot; PLAY EVERY PART', 'top:330px;font:30px Silkscreen;letter-spacing:.08em;color:#fff7b0;text-shadow:3px 3px 0 #120614');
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
};
