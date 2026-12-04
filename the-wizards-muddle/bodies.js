/* The Wizard's Muddle: what each thing is as a solid, for the physics (words only, no page
   access: sim.js reads it in Node). Every thing's size comes from content.js (w across, h
   tall, standing upright, in room pixels: 100 px is one unit of the 3D room); this adds how
   deep it is, front to back, and the shape it tumbles as:

   - 'box'  a w x h x d block
   - 'cyl'  an upright cylinder w across (d is ignored: it is round)
   - 'ball' a ball, (w + h) / 2 across

   models.js builds each mesh to fill that solid: foot at y = 0, centred on x and z, front
   facing +z. Variants (content.js VARIANTS) take their base's shape. */

import { THINGS, VARIANTS } from './content.js';

// [shape, depth in px]; depth is unused for 'cyl' and 'ball'
const OWN = {
  'potion-red': ['cyl'], 'potion-blue': ['cyl'], 'potion-green': ['cyl'], 'potion-purple': ['box', 26], 'potion-gold': ['cyl'],
  'book-red': ['box', 16], 'book-green': ['box', 15], 'book-blue': ['box', 14], scroll: ['box', 18], map: ['box', 6],
  crystal: ['box', 40], gem: ['box', 24], ring: ['box', 8], coins: ['box', 36], bell: ['cyl'], 'key-silver': ['box', 6],
  mushroom: ['cyl'], mandrake: ['cyl'], frog: ['box', 34], egg: ['ball'], pumpkin: ['ball'],
  hourglass: ['cyl'], watch: ['box', 12], candle: ['cyl'], moonjar: ['cyl'],
  orb: ['ball'], magnifier: ['box', 8], specs: ['box', 18], telescope: ['box', 26], compass: ['box', 12], lantern: ['box', 38],
  quill: ['box', 10], inkpot: ['cyl'], scissors: ['box', 6], wand: ['box', 14], spoon: ['box', 10],
  hat: ['cyl'], sock: ['box', 14], horseshoe: ['box', 8], skull: ['box', 40], 'key-brass': ['box', 7],
  teacup: ['cyl'], apple: ['ball'], cheese: ['box', 30], mortar: ['cyl'], dice: ['box', 26], shell: ['box', 22],
  feather: ['box', 6], acorn: ['ball'], pinecone: ['cyl'], scallop: ['box', 12], mouse: ['box', 18], yarn: ['ball'], duck: ['box', 26],
  'potion-black': ['cyl'], 'potion-pink': ['cyl'], 'potion-teal': ['cyl'], 'book-purple': ['box', 15], 'book-open': ['box', 40],
  ship: ['cyl'], candelabra: ['box', 22], star: ['box', 12], ruby: ['box', 22], crown: ['cyl'],
  'mushroom-blue': ['cyl'], cactus: ['cyl'], vase: ['cyl'], snail: ['box', 20], spider: ['box', 26],
  cupcake: ['cyl'], bread: ['box', 28], carrot: ['box', 16], teapot: ['box', 36], hammer: ['box', 12], paintbrush: ['box', 10],
  duster: ['box', 24], cog: ['box', 10], magnet: ['box', 12], padlock: ['box', 14], globe: ['box', 34], envelope: ['box', 4],
  boot: ['box', 22], glove: ['box', 12], teddy: ['box', 30], top: ['cyl'], ball: ['ball'], flute: ['box', 12], drum: ['cyl'],
  cards: ['box', 24], knight: ['box', 22], 'jar-eyes': ['cyl'], 'jar-honey': ['cyl'], 'jar-fireflies': ['cyl'], 'jar-buttons': ['cyl'],
  'jar-marbles': ['cyl'], broom: ['box', 22], umbrella: ['box', 18], clock: ['box', 26], mirror: ['box', 8], comb: ['box', 6],
  scales: ['box', 30], gift: ['box', 40], lollipop: ['box', 10], lemon: ['box', 26], banana: ['box', 18], donut: ['cyl'],
  pie: ['cyl'], milk: ['cyl'], 'apple-gold': ['ball'], bone: ['box', 18], fishbowl: ['ball'], bat: ['box', 14], bunny: ['box', 26],
  ladybird: ['box', 24], butterfly: ['box', 22], robot: ['box', 24], rocket: ['cyl'], plane: ['box', 26], snowglobe: ['cyl'],
  leaf: ['box', 6], rose: ['box', 18], pencil: ['box', 12], palette: ['box', 8], horn: ['box', 26], trophy: ['cyl'], medal: ['box', 6],
};
const BASE_OF = { book: 'book-blue', tallpotion: 'potion-blue', roundpotion: 'potion-red', toadstool: 'mushroom', gem: 'gem',
  candle: 'candle', ball: 'ball', yarn: 'yarn', sock: 'sock', feather: 'feather', scroll: 'scroll', teacup: 'teacup', apple: 'apple', key: 'key-silver' };
export { BASE_OF };

export const UNIT = 100;   // room pixels to one 3D unit

// BODY[kind] = { s, w, h, d } in units: the solid each thing is
export const BODY = {};
for (const t of THINGS) {
  const v = VARIANTS[t.kind];
  const [s, dpx] = OWN[t.kind] || OWN[BASE_OF[v && v.base]] || ['box', Math.min(t.w, t.h)];
  const w = t.w / UNIT, h = t.h / UNIT;
  const d = s === 'cyl' ? w : s === 'ball' ? (w + h) / 2 : (dpx * (v ? t.w / 40 : 1)) / UNIT;
  BODY[t.kind] = s === 'ball' ? { s, w: (w + h) / 2, h: (w + h) / 2, d } : { s, w, h, d };
}
