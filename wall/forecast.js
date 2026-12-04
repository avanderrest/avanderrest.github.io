/* Scrapbook's forecast: a paper doll page.

   Her girl, cut out as a paper doll and dressed for the chosen day in paper clothes,
   stands in front of a torn-out picture of the park in that day's weather,
   with the rain or snow still falling over the picture. The week is a row of seven
   stamps to pick a day from; the place is written on a luggage tag (tap it to change);
   the numbers are on a ticket, and a handwritten note says what to wear.

   The weather logic is the old wall forecast's (main.js), moved here whole: the same
   Open-Meteo requests, the hours-out summary (8am to 10pm), look() and the wardrobe,
   the place saved under "wx-place" in the same shape, and the same 'wx-forecast' event
   on document with the same days, which the planner reads.

       mountForecast(el)   draws into el and starts loading the week
       window.__forecast   { days, place, select(i), feed(days, place, now), show(day, hour), … } */

import { paperDoll } from './paperdoll.js';

// ---------- constants ----------
const IMG = new URL('../images/weather/', import.meta.url).href;
// The paper doll (paperdoll.js) is the girl now; ?pixel still shows the old pixel-art one.
const PIXEL_DOLL = /[?&]pixel\b/.test(location.search);
// Where the forecast lands when the visitor won't, or can't, share a location.
const DEFAULT_PLACE = { name: 'London, UK', lat: 51.5072, lon: -0.1276 };
const STORE_KEY = 'wx-place';
const DAYS = 7;
const SHOWN = 3;                 // day stamps on show at once, with an arrow either side
// The hours someone is likely to be out, 8am to 10pm. The picture shows the weather
// they'll mostly get in them; the girl is dressed for the worst of it. Open-Meteo's
// daily code is the worst hour of all 24, so a shower at 3am used to paint the day wet.
const OUT_FROM = 8;
const OUT_TO = 22;
const TINTS = ['pink', 'sky', 'mint', 'lilac', 'butter', 'peach', 'sky'];

const CODES = {
  0: 'Clear sky', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast',
  45: 'Fog', 48: 'Freezing fog',
  51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle', 56: 'Freezing drizzle', 57: 'Freezing drizzle',
  61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 66: 'Freezing rain', 67: 'Freezing rain',
  71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains',
  80: 'Light showers', 81: 'Showers', 82: 'Heavy showers', 85: 'Snow showers', 86: 'Snow showers',
  95: 'Thunderstorm', 96: 'Storm with hail', 99: 'Storm with hail',
};

// ---------- the weather, as the old forecast read it ----------
const describe = (code) => CODES[code] || 'Changeable';
const isSnow = (code) => (code >= 71 && code <= 77) || code === 85 || code === 86;
const isWet = (code) => code >= 51 && code <= 99 && !isSnow(code);

// One word for the sky, which picks the park, the doodle and the moving weather.
function skyKind(code) {
  if (code === 0) return 'clear';
  if (code === 1) return 'mostly';
  if (code === 2) return 'partly';
  if (code === 3) return 'overcast';
  if (code === 45 || code === 48) return 'fog';
  if (code >= 95) return 'storm';
  if (isSnow(code)) return 'snow';
  if (code >= 51 && code <= 57) return 'drizzle';
  if (code >= 51) return 'rain';
  return 'partly';
}

// What to be ready for, from the worst of the hours out: any real rain in them means a
// raincoat even when the picture is mostly sunny.
function readyFor(d) {
  const snowy = isSnow(d.worst);
  const rainy = !snowy && (d.rainProb >= 60 || d.rainSum >= 3 || d.wetHours >= 3);
  const maybeRain = !snowy && !rainy && (d.rainProb >= 35 || d.rainSum >= 0.5 || d.wetHours > 0);
  return { snowy, rainy, maybeRain };
}

// One hour good for a kite: a steady 15-40 km/h, dry and clear of fog and thunder.
function kiteHour(code, wind, prob) {
  return wind >= 15 && wind < 40 && prob < 35 && !isWet(code) && !isSnow(code) && code !== 45 && code !== 48;
}

// A kite day is one where most of the hours out are good for it, and no rain threatens.
// Never after dark.
function kiteDay(d, evening) {
  const r = readyFor(d);
  return !evening && !r.rainy && !r.maybeRain && !r.snowy && d.kiteHours >= 3 && d.kiteHours * 2 >= d.hours;
}

// What to wear, coldest first, by how warm the day feels: the advice line, and the looks
// that match it (one picked per date, so a run of similar days doesn't repeat her
// clothes). They share a row so the picture always shows what the words say.
const WARDROBE = [
  [3, 'Heavy coat, hat, gloves and a scarf.',
    ['jeans-dark grey-socks boots jumper puffer beanie', 'jeans-dark grey-socks boots cable puffer earmuffs']],
  [8, 'Warm coat and a scarf. Layer up.',
    ['jeans grey-socks chelsea jumper trench', 'cords grey-socks boots cable trench', 'jeans-dark grey-socks boots jumper fleece beanie']],
  [13, 'A proper jacket or a thick jumper.',
    ['cords grey-socks chelsea flannel khaki', 'jeans white-socks trainers tee-grey khaki', 'jeans-dark grey-socks loafers jumper gilet']],
  [18, 'Light jacket or a hoodie.',
    ['chinos white-socks trainers tee denim', 'skirt white-socks mary-janes tee-stripe bomber', 'jeans white-socks hi-tops flannel', 'jeans white-socks white-flats floral-top cardigan']],
  [23, 'Long sleeves or a tee with jeans.',
    ['jeans white-socks trainers tee-stripe', 'jeans white-socks hi-tops tee', 'jeans white-socks loafers tee-grey', 'stripes white-socks white-flats', 'dungarees white-socks trainers']],
  [28, 'T-shirt and something light on the legs.',
    ['sundress', 'mint', 'blouse', 'skirt gingham', 'skirt tee-stripe']],
  [99, 'Loose, light fabrics. Stay in the shade.',
    ['tank cap', 'sundress sunhat', 'blouse sunhat', 'skirt camisole']],
];
const wardrobeFor = (feel) => WARDROBE.find(([below]) => feel < below);
// Rain means the hooded raincoat, over something for a cold or a mild day.
const RAIN_LOOKS = { cold: 'jeans-dark grey-socks boots cable raincoat', mild: 'jeans white-socks chelsea tee raincoat' };

function whatToWear(d) {
  const feel = d.appMax;
  const morning = d.appMin;
  const main = wardrobeFor(feel)[1];
  const extras = [];
  const windy = d.wind >= 40;
  const breezy = d.wind >= 25 && !windy;
  const { snowy, rainy, maybeRain } = readyFor(d);
  if (snowy) extras.push('Boots with grip.');
  if (rainy && windy) extras.push('Wet and windy: hooded raincoat, leave the brolly.');
  else if (rainy) extras.push('Umbrella and shoes that can take a puddle.');
  else if (maybeRain) extras.push('Pack a brolly just in case.');
  else if (windy) extras.push("Windproof layer, it'll be blowy.");
  else if (breezy) extras.push('A breezy one, bring a windbreaker.');
  if (morning < feel - 7 && feel >= 10) extras.push('Chilly start, take a layer you can shed.');
  if (d.uv >= 6) extras.push('Sunscreen and sunglasses.');
  else if (d.uv >= 3 && !rainy) extras.push("Sunglasses wouldn't hurt.");
  return { main, extras: extras.slice(0, 2) };
}

function dayPick(list, date) {
  let h = 0;
  for (const c of date) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return list[h % list.length];
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- the doll ----------
// She is a paper doll: her body, then each thing she wears as its own picture
// (images/weather/doll/, from notes/weather-assets/doll.py). Every layer is the same
// 280x594 box with the garment already in place on her, so they just stack. Long sleeves
// ("+") are stretched to her wrists; a top under a "+" coat is trimmed to it.
const DOLL = {
  beanie: 'hat', cap: 'hat', sunhat: 'hat', earmuffs: 'hat',
  puffer: 'outer+', trench: 'outer+', denim: 'outer+', gilet: 'outer', khaki: 'outer+',
  bomber: 'outer+', fleece: 'outer+', raincoat: 'outer+', cardigan: 'outer+',
  jumper: 'top+', cable: 'top+', flannel: 'top+', stripes: 'top+', tank: 'top',
  blouse: 'top', sundress: 'top', dungarees: 'top+', mint: 'top+', tee: 'top',
  'floral-top': 'top', gingham: 'top', 'tee-grey': 'top', 'tee-stripe': 'top', camisole: 'top',
  skirt: 'legs', jeans: 'legs', 'jeans-dark': 'legs', chinos: 'legs', cords: 'legs',
  'white-socks': 'socks', 'grey-socks': 'socks',
  'chelsea-tan': 'shoes', trainers: 'shoes', ballet: 'shoes', boots: 'shoes', chelsea: 'shoes',
  sandals: 'shoes', loafers: 'shoes', 'white-flats': 'shoes', 'mary-janes': 'shoes', 'hi-tops': 'shoes',
};
const DOLL_ORDER = ['socks', 'shoes', 'legs', 'top', 'outer', 'head', 'hat'];
// Things she holds, drawn behind her (her own hand closes over the handle or string)...
const HELD = { umbrella: 'pd-brolly', kite: 'pd-kite' };
// ...and the parts of them drawn in front: the umbrella's pole crosses her sleeve.
const HELD_FRONT = { umbrella: 'umbrella-pole' };
const LAYER_BOX = { umbrella: 'pd-brolly', 'umbrella-pole': 'pd-brolly', kite: 'pd-kite' };

// Body, then socks up to hat, with her face and hair over any collar.
function dollLayers(pieces) {
  const held = pieces.filter((p) => HELD[p]);
  pieces = pieces.filter((p) => !HELD[p]);
  const kindOf = (p) => DOLL[p].replace('+', '');
  const coat = pieces.find((p) => DOLL[p] === 'outer+');
  const shoe = pieces.find((p) => DOLL[p] === 'shoes');
  const shod = shoe ? '--' + shoe : '';
  const layers = held.concat('body' + shod);
  for (const k of DOLL_ORDER) {
    if (k === 'head') layers.push('head');
    for (const p of pieces) {
      if (kindOf(p) !== k) continue;
      layers.push(k === 'top' && coat ? p + '--' + coat : k === 'socks' ? p + shod : p);
    }
  }
  for (const p of held) if (HELD_FRONT[p]) layers.push(HELD_FRONT[p]);
  return layers;
}

// ---------- the moving weather over the picture ----------
// A low-res canvas a third of the picture's size, scaled up crisp to match the pixel park.
function makeWeather(canvas) {
  const ctx = canvas.getContext('2d');
  const s = { W: 0, H: 0, fx: '', drops: [], flakes: [], leaves: [], streaks: [], t: 0, flash: 0, nextFlash: 4 };

  s.spawn = () => {
    const { W, H, fx } = s;
    const rand = (n) => Math.random() * n;
    const dropCount = fx === 'drizzle' ? W * 0.35 : fx === 'rain' ? W * 0.8 : fx === 'storm' ? W * 1.2 : 0;
    s.drops = Array.from({ length: Math.round(dropCount) }, () => ({ x: rand(W), y: rand(H), v: fx === 'drizzle' ? 45 + rand(10) : 85 + rand(30) }));
    s.flakes = fx === 'snow' ? Array.from({ length: Math.round(W * 0.7) }, (_, i) => ({ x: rand(W), y: rand(H), v: 6 + rand(8), ph: rand(6), big: i % 5 === 0 })) : [];
    s.leaves = fx === 'wind' ? Array.from({ length: 7 }, () => ({ x: rand(W), y: rand(H * 0.8), ph: rand(6), c: Math.random() < 0.5 ? '#c9803a' : '#6f9a4a' })) : [];
    s.streaks = fx === 'wind' ? Array.from({ length: 4 }, () => ({ x: rand(W), y: 6 + rand(H * 0.6), len: 8 + Math.floor(rand(10)), v: 50 + rand(30) })) : [];
  };

  s.step = (dt) => {
    const { W, H } = s;
    s.t += dt;
    const slant = s.fx === 'storm' ? 18 : 5;
    for (const d of s.drops) {
      d.y += d.v * dt; d.x += slant * dt;
      if (d.y > H) { d.y = -Math.random() * 10; d.x = Math.random() * (W + 10) - 10; }
    }
    for (const f of s.flakes) {
      f.y += f.v * dt; f.x += Math.sin(s.t * 1.5 + f.ph) * 5 * dt;
      if (f.y > H) { f.y = -2; f.x = Math.random() * W; }
    }
    for (const l of s.leaves) {
      l.x += 34 * dt; l.y += Math.sin(s.t * 4 + l.ph) * 10 * dt;
      if (l.x > W + 2) { l.x = -2; l.y = Math.random() * H * 0.8; }
    }
    for (const k of s.streaks) {
      k.x += k.v * dt;
      if (k.x > W + k.len) { k.x = -k.len; k.y = 6 + Math.random() * H * 0.6; }
    }
    if (s.fx === 'storm') {
      if (s.flash > 0) s.flash -= dt;
      s.nextFlash -= dt;
      if (s.nextFlash <= 0) { s.flash = 0.18; s.nextFlash = 3 + Math.random() * 5; }
    }
  };

  s.draw = () => {
    const { W, H } = s;
    if (!W) return;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = s.fx === 'storm' ? 'rgba(200,215,235,0.75)' : 'rgba(214,230,246,0.6)';
    for (const d of s.drops) ctx.fillRect(Math.floor(d.x), Math.floor(d.y), 1, 3);
    ctx.fillStyle = '#f4f7fa';
    for (const f of s.flakes) ctx.fillRect(Math.floor(f.x), Math.floor(f.y), f.big ? 2 : 1, f.big ? 2 : 1);
    for (const l of s.leaves) { ctx.fillStyle = l.c; ctx.fillRect(Math.floor(l.x), Math.floor(l.y), 2, 1); }
    ctx.fillStyle = 'rgba(220,240,250,0.55)';
    for (const k of s.streaks) {
      ctx.fillRect(Math.floor(k.x), Math.floor(k.y), k.len, 1);
      ctx.fillRect(Math.floor(k.x) + k.len, Math.floor(k.y) - 1, 3, 1);
    }
    if (s.fx === 'fog') {
      // Soft drifting banks: thin layers stacked so the edges feather out.
      ctx.fillStyle = 'rgba(232,236,239,0.07)';
      for (let i = 0; i < 4; i++) {
        const mid = H * (0.35 + i * 0.17) + Math.sin(s.t * 0.3 + i * 1.7) * 3;
        for (let k = 0; k < 6; k++) ctx.fillRect(0, Math.floor(mid - k * 1.5), W, 2 + k * 3);
      }
    }
    if (s.flash > 0) { ctx.fillStyle = 'rgba(235,240,255,0.45)'; ctx.fillRect(0, 0, W, H); }
  };

  s.resize = (w, h) => {
    const W = Math.ceil(w / 3), H = Math.ceil(h / 3);
    if (!W || !H || (W === s.W && H === s.H)) return false;
    s.W = W; s.H = H;
    canvas.width = W; canvas.height = H;
    s.spawn();
    return true;
  };
  return s;
}

// ---------- doodles for the stamps ----------
const SUN = (x, y, r) => `<g class="pd-d-sun"><circle cx="${x}" cy="${y}" r="${r}"/>${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => {
  const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180);
  return `<path d="M${(x + c * (r + 2)).toFixed(1)} ${(y + s * (r + 2)).toFixed(1)} L${(x + c * (r + 4.2)).toFixed(1)} ${(y + s * (r + 4.2)).toFixed(1)}"/>`;
}).join('')}</g>`;
const CLOUD = (x, y, k = 1, cls = '') => `<path class="pd-d-cloud ${cls}" transform="translate(${x} ${y}) scale(${k})" d="M-7 4 C-11 4 -11 -2 -7 -2 C-7 -7 0 -8 2 -4 C4 -7 10 -6 9 -1 C12 -1 12 4 8 4 Z"/>`;
function doodle(kind) {
  let g = '';
  if (kind === 'clear') g = SUN(14, 13, 5.5);
  else if (kind === 'mostly') g = SUN(12, 11, 5) + CLOUD(16, 17, 0.7);
  else if (kind === 'partly') g = SUN(9, 9, 4.5) + CLOUD(15, 15, 0.95);
  else if (kind === 'overcast') g = CLOUD(17, 10, 0.75, 'is-grey') + CLOUD(12, 15, 1);
  else if (kind === 'fog') g = '<g class="pd-d-line"><path d="M4 9 H20"/><path d="M7 14 H24"/><path d="M4 19 H19"/></g>';
  else {
    g = CLOUD(14, 10, 1, kind === 'storm' ? 'is-dark' : 'is-grey');
    if (kind === 'drizzle') g += '<g class="pd-d-drop"><path d="M9 17 v2"/><path d="M15 19 v2"/></g>';
    if (kind === 'rain') g += '<g class="pd-d-drop"><path d="M8 17 l-1 3"/><path d="M13 17 l-1 4"/><path d="M18 17 l-1 3"/></g>';
    if (kind === 'snow') g += '<g class="pd-d-flake"><circle cx="8" cy="19" r="1.4"/><circle cx="14" cy="21" r="1.4"/><circle cx="19" cy="18" r="1.4"/></g>';
    if (kind === 'storm') g += '<path class="pd-d-bolt" d="M14 14 L11 19 H14 L12 24 L18 17 H15 L17 14 Z"/>';
  }
  return `<svg class="pd-doodle" viewBox="0 0 28 26" aria-hidden="true">${g}</svg>`;
}

// ---------- the page ----------
export function mountForecast(el) {
  if (!el) return;

  el.classList.add('pd');
  el.innerHTML = `
    <div class="pd-stage" data-pose="plain">
      <div class="pd-tag">
        <svg class="pd-string" viewBox="0 0 40 30" aria-hidden="true"><path d="M38 15 C 26 4, 12 2, 4 10 C -2 18, 10 28, 22 20"/></svg>
        <button type="button" class="pd-place" aria-label="Change place">
          <span class="pd-place-name">London, UK</span><span class="pd-pencil" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 20l1.2-4.6L15.6 5a2 2 0 012.8 0l.6.6a2 2 0 010 2.8L8.6 18.8z" class="pd-pencil-body"/><path d="M4 20l1.2-4.6 3.4 3.4z" class="pd-pencil-tip"/><path d="M14.2 6.4l3.4 3.4"/></svg></span>
        </button>
        <form class="pd-form" autocomplete="off" hidden>
          <input type="text" class="pd-input" placeholder="Type a place" aria-label="Place" enterkeyhint="search">
          <button type="button" class="pd-locate" aria-label="Use my location" title="Use my location"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="5"/><circle cx="10" cy="10" r="1.6"/><path d="M10 1v4M10 15v4M1 10h4M15 10h4"/></svg></button>
        </form>
      </div>
      <div class="pd-pic-wrap">
        <div class="pd-pic" role="img" aria-label="The park">
          <div class="pd-bg"></div>
          <canvas class="pd-fx" aria-hidden="true"></canvas>
        </div>
      </div>
      <div class="pd-shadow" aria-hidden="true"></div>
      <div class="pd-doll" aria-hidden="true"><div class="pd-layers"></div></div>
    </div>
    <div class="pd-ticket">
      <div class="pd-t-main">
        <p class="pd-date">&nbsp;</p>
        <p class="pd-temps"><span class="pd-hi">–</span><span class="pd-small"></span></p>
      </div>
      <div class="pd-t-stub"></div>
    </div>
    <p class="pd-note" aria-live="polite">Checking the sky&hellip;</p>
    <div class="pd-weekbar">
      <button type="button" class="pd-arrow pd-prev" aria-label="Previous day">&lsaquo;</button>
      <div class="pd-week" role="radiogroup" aria-label="Pick a day"></div>
      <button type="button" class="pd-arrow pd-next" aria-label="Next day">&rsaquo;</button>
    </div>`;

  const q = (s) => el.querySelector(s);
  const stage = q('.pd-stage');
  const pic = q('.pd-pic');
  const bg = q('.pd-bg');
  const layersEl = q('.pd-layers');
  const weekEl = q('.pd-week');
  const prevBtn = q('.pd-prev');
  const nextBtn = q('.pd-next');
  const noteEl = q('.pd-note');
  const dateEl = q('.pd-date');
  const hiEl = q('.pd-hi');
  const smallEl = q('.pd-small');
  const stubEl = q('.pd-t-stub');
  const placeBtn = q('.pd-place');
  const placeName = q('.pd-place-name');
  const form = q('.pd-form');
  const input = q('.pd-input');
  const locateBtn = q('.pd-locate');
  const fx = makeWeather(q('.pd-fx'));

  let days = [];
  let dayIndex = 0;
  let nowT = null;
  let nowHour = null;   // the hour where the place is, for dusk in the park
  let place = DEFAULT_PLACE;

  // Autumn by the calendar, whichever half of the world the place is in.
  function isAutumn(d) {
    const m = +d.date.slice(5, 7);
    return place.lat < 0 ? m === 4 || m === 5 : m === 10 || m === 11;
  }

  function look(d, evening) {
    // The park and the moving weather follow the typical sky; her clothes follow the
    // worst of the day.
    const kind = skyKind(d.code);
    const snowy = isSnow(d.code);
    const rainy = !snowy && isWet(d.code);
    const ready = readyFor(d);
    const windy = d.wind >= 25;
    const feel = d.appMax;
    let park;
    if (snowy) park = 'snow';
    else if (kind === 'storm') park = 'storm';
    else if (rainy) park = 'rain';
    else if (kind === 'fog') park = 'fog';
    else if (d.wind >= 50) park = 'gale';
    else if (windy) park = kind === 'overcast' ? 'gusty' : 'breezy';
    else if (kind === 'overcast') park = 'overcast';
    else if (evening) park = 'dusk';
    else if (isAutumn(d)) park = 'autumn';
    else park = kind;

    const fair = kind === 'clear' || kind === 'mostly' || kind === 'partly';
    let girl = dayPick(wardrobeFor(feel)[2], d.date);
    if (ready.rainy) {
      girl = feel < 13 ? RAIN_LOOKS.cold : RAIN_LOOKS.mild;
      // An umbrella when it rains most of the day, but not in a wind that would turn
      // it inside out: then it's the hood alone.
      if (rainy && d.wind < 40) girl += ' umbrella';
    } else if (ready.snowy) girl = dayPick(WARDROBE[0][2], d.date);
    else {
      if (fair && d.uv >= 6 && !/cap|hat|beanie|earmuffs/.test(girl)) girl += ' sunhat';
      if (kiteDay(d, evening)) girl += ' kite';
    }
    let fxKind = '';
    if (snowy) fxKind = 'snow';
    else if (kind === 'storm') fxKind = 'storm';
    else if (rainy) fxKind = kind === 'drizzle' ? 'drizzle' : 'rain';
    else if (kind === 'fog') fxKind = 'fog';
    else if (windy) fxKind = 'wind';
    return { kind, park, girl, fx: fxKind };
  }

  // ---------- dressing her ----------
  function dress(pieces) {
    layersEl.dataset.wear = pieces.join(' ');
    stage.dataset.pose = pieces.includes('kite') ? 'kite' : pieces.includes('umbrella') ? 'umbrella' : 'plain';
    // The paper doll drawn in code (wall/paperdoll.js); ?pixel shows the old pixel-art one.
    if (!PIXEL_DOLL) {
      if (layersEl.dataset.drawn !== layersEl.dataset.wear) layersEl.innerHTML = paperDoll(pieces);
      layersEl.dataset.drawn = layersEl.dataset.wear;
      return;
    }
    if (layersEl.querySelector('svg')) layersEl.textContent = '';
    const layers = dollLayers(pieces);
    const have = layersEl.children;
    for (let i = 0; i < layers.length; i++) {
      let img = have[i];
      if (!img) { img = document.createElement('img'); img.alt = ''; img.decoding = 'async'; layersEl.appendChild(img); }
      const src = IMG + 'doll/' + layers[i] + '.png';
      if (img.getAttribute('src') !== src) img.setAttribute('src', src);
      const base = layers[i].split('--')[0];
      const k = DOLL[base] ? DOLL[base].replace('+', '') : '';
      img.className = (LAYER_BOX[layers[i]] || '') + (k && k !== 'socks' ? ' pd-cloth' : '');
    }
    while (have.length > layers.length) layersEl.lastChild.remove();
    layersEl.dataset.wear = pieces.join(' ');
    stage.dataset.pose = pieces.includes('kite') ? 'kite' : pieces.includes('umbrella') ? 'umbrella' : 'plain';

  }

  // ---------- the moving weather ----------
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let visible = true;
  let raf = 0;
  let last = 0;
  let acc = 0;
  function loop(ts) {
    raf = 0;
    if (!visible || !fx.fx) return;
    const dt = Math.min(0.1, last ? (ts - last) / 1000 : 0);
    last = ts;
    acc += dt;
    if (acc >= 1 / 24) { fx.step(acc); acc = 0; fx.draw(); }
    raf = requestAnimationFrame(loop);
  }
  function kick() {
    if (reduceMotion && fx.fx) fx.step(0.5);  // one still frame of it
    fx.draw();
    if (reduceMotion || !visible || raf || !fx.fx) return;
    last = 0;
    raf = requestAnimationFrame(loop);
  }
  const resize = () => {
    const r = pic.getBoundingClientRect();
    if (fx.resize(r.width, r.height)) kick();
  };
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(pic);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => { visible = entries[0].isIntersecting; if (visible) kick(); }).observe(pic);
  }
  resize();

  // ---------- drawing a day ----------
  const fmt = (iso, opts) => new Date(iso + 'T12:00:00').toLocaleDateString(undefined, opts);

  function drawWeek() {
    weekEl.innerHTML = days.map((d, i) => {
      const name = i === 0 ? 'Today' : fmt(d.date, { weekday: 'long' });
      const letter = i === 0 ? 'Today' : fmt(d.date, { weekday: 'short' }).slice(0, 2);
      const r = ((i * 37) % 7 - 3) * 0.9;
      return `<button type="button" class="pd-stamp sb-t-${TINTS[i % TINTS.length]}" role="radio" aria-checked="false" tabindex="-1"
        aria-label="${esc(name)}: ${esc(describe(d.code))}, high ${Math.round(d.max)}°" style="--r:${r.toFixed(1)}deg">
        <span class="pd-stamp-in"><span class="pd-s-day">${esc(letter)}</span>${doodle(skyKind(d.code))}<span class="pd-s-hi">${Math.round(d.max)}°</span></span>
      </button>`;
    }).join('');
  }

  function render() {
    const d = days[dayIndex];
    if (!d) return;
    // Three stamps show at a time, the chosen day kept among them (in the middle where it can be).
    const start = Math.max(0, Math.min(days.length - SHOWN, dayIndex - 1));
    [...weekEl.children].forEach((b, i) => {
      const on = i === dayIndex;
      b.setAttribute('aria-checked', on);
      b.tabIndex = on ? 0 : -1;
      b.hidden = i < start || i >= start + SHOWN;
    });
    prevBtn.disabled = dayIndex === 0;
    nextBtn.disabled = dayIndex >= days.length - 1;
    const evening = dayIndex === 0 && nowHour !== null && (nowHour >= 19 || nowHour < 6);
    const lk = look(d, evening);
    bg.style.backgroundImage = `url("${IMG}park-${lk.park}.jpg")`;
    stage.dataset.park = lk.park;
    dress(lk.girl.split(' '));
    if (lk.fx !== fx.fx) { fx.fx = lk.fx; fx.flash = 0; fx.spawn(); }
    kick();

    const cond = describe(d.code);
    const wear = whatToWear(d);
    pic.setAttribute('aria-label', `${cond}. A girl out in the park, dressed for it: ${wear.main}`);
    const tag = dayIndex === 0 ? 'today' : dayIndex === 1 ? 'tomorrow' : '';
    dateEl.innerHTML = `${esc(fmt(d.date, { weekday: 'short', day: 'numeric', month: 'short' }))}${tag ? ` <b>${tag}</b>` : ''}`;
    hiEl.textContent = Math.round(d.max) + '°';
    smallEl.innerHTML = `<span>low ${Math.round(d.min)}°</span><span>feels ${Math.round(d.appMax)}°</span>` +
      (dayIndex === 0 && nowT !== null ? `<span>now ${nowT}°</span>` : '');
    stubEl.innerHTML = `<span class="pd-cond">${esc(cond)}</span>
      <span><svg viewBox="0 0 16 16" aria-hidden="true"><path class="pd-i-drop" d="M8 2 C 11 6, 13 8.5, 13 10.5 A5 5 0 0 1 3 10.5 C3 8.5 5 6 8 2Z"/></svg>${Math.round(d.rainProb)}%</span>
      <span><svg viewBox="0 0 16 16" aria-hidden="true"><path class="pd-i-wind" d="M1 6 H10 A2.4 2.4 0 1 0 7.6 3.6 M1 10 H13 A2.4 2.4 0 1 1 10.6 12.4"/></svg>${Math.round(d.wind)} km/h</span>`;
    noteEl.innerHTML = `<b>wear</b> ${esc(wear.main)}${wear.extras.length ? ` <i>${esc(wear.extras[0])}</i>` : ''}`;
    placeName.textContent = place.name;
    placeBtn.setAttribute('aria-label', `Place: ${place.name}. Change place`);
  }

  function select(i) {
    if (!days.length) return;
    dayIndex = Math.max(0, Math.min(days.length - 1, i | 0));
    render();
  }

  function status(msg) { noteEl.textContent = msg; }

  function show(newDays, p) {
    days = newDays;
    dayIndex = 0;
    if (p) place = p;
    drawWeek();
    render();
    // The planner plans against the same week the stamps show.
    document.dispatchEvent(new CustomEvent('wx-forecast', { detail: { days, place } }));
  }

  // ---------- the week: three stamps at a time, an arrow either side ----------
  prevBtn.addEventListener('click', () => select(dayIndex - 1));
  nextBtn.addEventListener('click', () => select(dayIndex + 1));
  weekEl.addEventListener('click', (e) => {
    const b = e.target.closest('.pd-stamp');
    if (b) select([...weekEl.children].indexOf(b));
  });
  weekEl.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
    let to = null;
    if (step) to = dayIndex + step;
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = days.length - 1;
    if (to === null) return;
    e.preventDefault();
    select(to);
    weekEl.children[dayIndex]?.focus();
  });

  // ---------- fetching ----------
  async function fetchForecast(p) {
    const qs = new URLSearchParams({
      latitude: p.lat,
      longitude: p.lon,
      daily: [
        'weather_code', 'temperature_2m_max', 'temperature_2m_min',
        'apparent_temperature_max', 'apparent_temperature_min',
        'precipitation_probability_max', 'precipitation_sum',
        'wind_speed_10m_max', 'uv_index_max',
      ].join(','),
      hourly: ['weather_code', 'apparent_temperature', 'precipitation_probability', 'precipitation', 'wind_speed_10m'].join(','),
      current: 'temperature_2m',
      timezone: 'auto',
      forecast_days: String(DAYS),
    });
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?${qs}`);
    if (!res.ok) throw new Error(`forecast ${res.status}`);
    return res.json();
  }

  function parse(data) {
    const dl = data.daily;
    nowT = data.current && typeof data.current.temperature_2m === 'number' ? Math.round(data.current.temperature_2m) : null;
    nowHour = data.current && data.current.time ? +data.current.time.slice(11, 13) : null;
    return dl.time.map((date, i) => {
      const day = {
        date,
        code: dl.weather_code[i],
        max: dl.temperature_2m_max[i],
        min: dl.temperature_2m_min[i],
        appMax: dl.apparent_temperature_max[i],
        appMin: dl.apparent_temperature_min[i],
        rainProb: dl.precipitation_probability_max[i] || 0,
        rainSum: dl.precipitation_sum[i] || 0,
        wind: dl.wind_speed_10m_max[i] || 0,
        uv: dl.uv_index_max[i] || 0,
      };
      // Without hourly data the whole-day figures stand in.
      const out = data.hourly ? outHours(data.hourly, date, i === 0 ? nowHour : null) : null;
      return Object.assign(day, out || fromDaily(day));
    });
  }

  async function geocode(name) {
    const qs = new URLSearchParams({ name, count: '1', language: 'en', format: 'json' });
    const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${qs}`);
    if (!res.ok) throw new Error(`geocode ${res.status}`);
    const json = await res.json();
    const hit = json.results && json.results[0];
    if (!hit) return null;
    const bits = [hit.name];
    if (hit.admin1 && hit.admin1 !== hit.name) bits.push(hit.admin1);
    else if (hit.country) bits.push(hit.country);
    return { name: bits.join(', '), lat: hit.latitude, lon: hit.longitude };
  }

  let busy = false;
  async function load(p) {
    if (busy) return;
    busy = true;
    status(`Checking the sky over ${p.name}…`);
    try {
      const data = await fetchForecast(p);
      const parsed = parse(data);
      show(parsed, p);
      try { localStorage.setItem(STORE_KEY, JSON.stringify(p)); } catch (e) { /* ignore */ }
    } catch (e) {
      status("Couldn't reach the forecast. Try again in a moment.");
    } finally {
      busy = false;
    }
  }

  // ---------- the luggage tag: tap to change the place ----------
  function editing(on) {
    placeBtn.hidden = on;
    form.hidden = !on;
    stage.classList.toggle('is-editing', on);
    if (on) { input.value = ''; input.focus(); } else placeBtn.focus();
  }
  placeBtn.addEventListener('click', () => editing(true));
  input.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); editing(false); } });
  form.addEventListener('focusout', (e) => {
    if (!form.contains(e.relatedTarget) && !form.hidden) setTimeout(() => { if (!form.contains(document.activeElement)) { placeBtn.hidden = false; form.hidden = true; stage.classList.remove('is-editing'); } }, 0);
  });
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const name = input.value.trim();
    if (!name) { editing(false); return; }
    editing(false);
    status(`Looking for ${name}…`);
    try {
      const found = await geocode(name);
      if (!found) { status(`Couldn't find "${name}". Try a town or city name.`); return; }
      load(found);
    } catch (e) {
      status("Couldn't look that place up right now.");
    }
  });
  // Ask for the visitor's position; anything short of a fix means London.
  locateBtn.addEventListener('click', () => {
    editing(false);
    if (!navigator.geolocation) { load(DEFAULT_PLACE); return; }
    status('Finding you…');
    navigator.geolocation.getCurrentPosition(
      (pos) => load({ name: 'Your location', lat: pos.coords.latitude, lon: pos.coords.longitude }),
      () => load(DEFAULT_PLACE),
      { timeout: 8000, maximumAge: 600000 },
    );
  });

  // ---------- the debug handle ----------
  // A partial day is filled in like the old handle's show(): a mild, dry day, dated
  // from today, with its hours stood in from the daily figures.
  const today = () => { const n = new Date(); return new Date(n.getTime() - n.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const addDays = (iso, k) => { const t = new Date(iso + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + k); return t.toISOString().slice(0, 10); };
  function fill(d, i) {
    const day = Object.assign({ date: addDays(today(), i), code: 2, max: 16, min: 9, appMax: 16, appMin: 9, rainProb: 0, rainSum: 0, wind: 10, uv: 2 }, d);
    return d.hourly ? Object.assign({ worst: day.code, wetHours: 0, hours: d.hourly.length, kiteHours: 0 }, day) : Object.assign(fromDaily(day), day);
  }
  const handle = {
    get days() { return days; },
    get place() { return place; },
    get index() { return dayIndex; },
    scene: fx,
    select,
    // Render these days (partial days are filled in) without fetching; now = { hour, temp }.
    feed(list, p, now = {}) {
      nowHour = now.hour ?? null;
      nowT = now.temp ?? null;
      show(list.map(fill), p ? Object.assign({}, DEFAULT_PLACE, p) : place);
    },
    // The old window.__weather.show(day, hour): one day by hand.
    show(d, hour) { handle.feed([d], null, { hour }); },
    step(sec) { fx.step(sec); fx.draw(); },
    look: (d, evening) => look(fill(d, 0), evening),
    whatToWear, outHours, wardrobe: WARDROBE, rainLooks: RAIN_LOOKS, dollLayers,
    reload: () => load(place),
  };
  window.__forecast = handle;
  window.__weather = handle;

  // A place picked on an earlier visit wins; otherwise London. Location is only asked
  // for when the visitor presses the locate button.
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (e) { /* ignore */ }
  if (saved && typeof saved.lat === 'number' && typeof saved.lon === 'number' && saved.name) load(saved);
  else load(DEFAULT_PLACE);
}

// ---------- the hours out ----------
function fromDaily(d) {
  const hours = OUT_TO - OUT_FROM;
  // No hourly block: stand one in from the day's figures so the planner still has
  // something to look at.
  const hourly = [];
  for (let hr = OUT_FROM; hr < OUT_TO; hr++) {
    hourly.push({ hr, code: d.code, feel: d.appMax, prob: d.rainProb, rain: d.rainSum / hours, wind: d.wind });
  }
  return {
    worst: d.code, wetHours: isWet(d.code) ? hours : 0,
    hours, kiteHours: kiteHour(d.code, d.wind, d.rainProb) ? hours : 0,
    hourly,
  };
}

// Fair, dull, wet or snowy: the typical sky is the group with the most hours, so a
// sunny day with one shower stays a sunny day.
function skyGroup(code) {
  if (code <= 2) return 0;
  if (isSnow(code)) return 3;
  if (isWet(code)) return 2;
  return 1;
}

// Sums up the hours out on one day. Today starts at the current hour, so rain that has
// been and gone doesn't count; after 10pm it's the rest of the evening.
function outHours(h, date, now) {
  let from = OUT_FROM;
  let to = OUT_TO;
  if (now !== null) {
    from = Math.max(from, now);
    if (from >= to) to = 24;
  }
  const hrs = [];
  for (let i = 0; i < h.time.length; i++) {
    if (!h.time[i].startsWith(date)) continue;
    const hr = +h.time[i].slice(11, 13);
    if (hr < from || hr >= to || typeof h.weather_code[i] !== 'number') continue;
    hrs.push({
      hr,
      code: h.weather_code[i],
      feel: h.apparent_temperature[i],
      prob: h.precipitation_probability[i] || 0,
      rain: h.precipitation[i] || 0,
      wind: h.wind_speed_10m[i] || 0,
    });
  }
  if (!hrs.length) return null;
  const groups = [0, 0, 0, 0];
  for (const x of hrs) groups[skyGroup(x.code)]++;
  // Ties go to the worse group: half a day of rain is a rainy day.
  let g = 0;
  for (let k = 1; k < 4; k++) if (groups[k] >= groups[g]) g = k;
  const counts = {};
  for (const x of hrs) if (skyGroup(x.code) === g) counts[x.code] = (counts[x.code] || 0) + 1;
  let code = null;
  for (const c in counts) if (code === null || counts[c] >= counts[code]) code = +c;
  const feels = hrs.map((x) => x.feel).filter((f) => typeof f === 'number');
  const out = {
    code,
    // The hours themselves, so the planner can find a run long enough for whatever
    // someone wants to do, not just a good day overall.
    hourly: hrs,
    worst: Math.max(...hrs.map((x) => x.code)),
    rainProb: Math.max(...hrs.map((x) => x.prob)),
    rainSum: hrs.reduce((s, x) => s + x.rain, 0),
    wind: Math.max(...hrs.map((x) => x.wind)),
    wetHours: hrs.filter((x) => isWet(x.code) || isSnow(x.code)).length,
  };
  if (feels.length) {
    out.appMax = Math.max(...feels);
    out.appMin = Math.min(...feels);
  }
  out.hours = hrs.length;
  out.kiteHours = hrs.filter((x) => kiteHour(x.code, x.wind, x.prob)).length;
  return out;
}

export { whatToWear, outHours, dollLayers, skyKind, readyFor, WARDROBE, RAIN_LOOKS };
