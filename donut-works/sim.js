/* Donut Works: the rules. A small donut factory: machines and belts on a grid, dough goes
   in one end and money comes out the other.

   Nothing here touches the page. view.js draws the factory in 3D and feeds clicks in;
   test/donut-works/*.node.js run lines in Node.

     const f = createFactory({ saved, rnd, on })
       saved   a previous f.serialize()
       rnd     the dice ([0, 1)); Math.random by default
       on      on(event, data):
                 'sale'      { c, r, total, quip, good, it }   something was sold, at the hatch or boxed up
                 'note'      { text, c, r, col, life }     a remark to float over a tile
                 'refund'    { c, r, amount }
                 'sfx'       kind ('place', 'tick', 'bad', 'level')
                 'level-up'  the order just filled
                 'floor'     { tiles }   new floor just built
                 'shelf'     a kind of shelf, ready to build now the stars allow
                 'changed'   anything the side panel or bench shows has moved

   The floor starts as the kitchen, columns 0-11 and rows 0-7, and grows a rectangle at a time
   wherever you pay for it (`buildFloor`), into negative rows and columns as readily as
   positive ones, so the kitchen's coordinates never move. The hatch to the shop sits on any
   outside edge, and the tiles in front of it are kept clear for the shop. */

// ---------- constants ----------
export const COLS = 12, ROWS = 8, T = 60;   // the kitchen; T is a tile in the belt geometry's units
export const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
const SPACING = 0.42;          // minimum gap between items on a belt, in tiles
export const BELT_SPEED = 1.1; // tiles per second
export const START_CASH = 1000;       // pence: the first line (about 8.60 into the hatch) and a little over
const DOUGH_COST = 5;
export const CASH_FLOOR = -300;       // the hopper stops when you are this far in the red
export const MAX_TOPS = 2;
const SPECIAL_LENGTH = 90;     // seconds a regular waits at the counter
export const SPECIAL_FROM_LEVEL = 2;  // index into LEVELS
export const STUCK_AFTER = 1.2;       // seconds truly blocked before we flag it
export const USE_WINDOW = 30;         // seconds a machine's working / waiting / backed-up shares look back over
const SLOWEST_BUSY = 0.85, SLOWEST_STARVED = 0.25;  // flat out; waiting this much for a mixer
export const SIM_STEP = 1 / 30;
export const BELT_COST = 10;
export const RAMP_COST = 60;          // a bridge is two ramps, the belt on stilts between them is free
export const BRIDGE_GAP = 4;          // the most tiles a bridge can pass over
export const MODULE_BOOST = 0.65;     // each module beside a machine takes this share of its time
export const MAX_BOOSTS = 2;          // modules past the second do nothing more for that machine
export const REP_PER_ORDER = 3;       // stars for filling an order; a served regular tips one more

export const GLAZES = {
  sugar: { name: 'Sugar glaze', short: 'Sugar', col: '#fbf1dc', edge: '#e6d3ad', cost: 4 },
  pink: { name: 'Pink glaze', short: 'Pink', col: '#f48fb1', edge: '#d8648f', cost: 4 },
  choc: { name: 'Chocolate', short: 'Choc', col: '#5b3a1e', edge: '#3e2712', cost: 5 },
  maple: { name: 'Maple', short: 'Maple', col: '#c8843a', edge: '#a3642a', cost: 5 },
  blue: { name: 'Bubblegum blue', short: 'Blue', col: '#5fb8e8', edge: '#3a8fc0', cost: 6 },
  lemon: { name: 'Lemon curd', short: 'Lemon', col: '#f2dd63', edge: '#c9b333', cost: 6 },
  mint: { name: 'Mint', short: 'Mint', col: '#a7ddb8', edge: '#6fae85', cost: 6 },
  licorice: { name: 'Liquorice', short: 'Liquorice', col: '#2f2b33', edge: '#161418', cost: 7 },
  honey: { name: 'Honey', short: 'Honey', col: '#e8b23a', edge: '#b9861c', cost: 6 },
  caramel: { name: 'Caramel', short: 'Caramel', col: '#b8733a', edge: '#8a5124', cost: 7 },
  whitechoc: { name: 'White chocolate', short: 'White choc', col: '#f3ead6', edge: '#d4c4a2', cost: 7 },
  raspberry: { name: 'Raspberry', short: 'Raspberry', col: '#d9466f', edge: '#a82c50', cost: 7 },
};
export const FILLINGS = {
  jam: { name: 'Jam', short: 'Jam', col: '#c8323c', cost: 8 },
  custard: { name: 'Custard', short: 'Custard', col: '#f2c94c', cost: 8 },
  beans: { name: 'Baked beans', short: 'Beans', col: '#d9622b', cost: 5, silly: true },
  mystery: { name: 'Mystery filling', short: 'Mystery', col: '#8a5cc4', cost: 10, silly: true },
  cream: { name: 'Clotted cream', short: 'Cream', col: '#f7efd8', cost: 9 },
  marmite: { name: 'Marmite', short: 'Marmite', col: '#3b2410', cost: 6, silly: true },
  gravy: { name: 'Gravy', short: 'Gravy', col: '#7a4a24', cost: 6, silly: true },
  icecream: { name: 'Ice cream', short: 'Ice cream', col: '#f6f1e3', cost: 10 },
};
export const MYSTERIES = [
  'spaghetti', 'a small coin', 'more donut', 'a single sock', 'existential dread',
  'gravy', 'confetti', 'a note that just says "hi"', 'lukewarm soup', 'marbles (do not eat)',
  'a second, smaller donut', 'mashed potato', 'the colour blue', 'jelly and a fork',
  'a receipt for a different donut', 'wasps (asleep)', 'the sound of a fridge',
  'somebody’s house keys', 'unset custard, and regret', 'a very small library',
  'Tuesday', 'three peas in a line', 'warm lemonade', 'a folded map of nowhere',
  'the inside of another donut', 'a promise you made', 'gravel, sorry, granola',
  'one (1) crouton', 'a tooth. not yours.', 'the smell of a swimming pool',
  'a smaller sock', 'an apology, laminated', 'weather', 'half a conversation',
];
// draw: procedural (sprinkles, chips, cereal) or an emoji
export const TOPS = {
  sprinkles: { name: 'Sprinkles', short: 'Sprinkles', cost: 4, draw: 'sprinkles' },
  chocchips: { name: 'Choc chips', short: 'Choc bits', cost: 5, draw: 'chips' },
  cereal: { name: 'Cereal loops', short: 'Cereal', cost: 4, draw: 'cereal' },
  bacon: { name: 'Bacon', short: 'Bacon', ico: '🥓', cost: 9, silly: true },
  worms: { name: 'Gummy worms', short: 'Worms', ico: '🪱', cost: 6, silly: true },
  pickle: { name: 'A whole pickle', short: 'Pickle', ico: '🥒', cost: 6, silly: true },
  fish: { name: 'Gummy fish', short: 'Fish', ico: '🐟', cost: 6, silly: true },
  chips: { name: 'Chips', short: 'Chips', ico: '🍟', cost: 7, silly: true },
  eyes: { name: 'Googly eyes', short: 'Eyes', ico: '👀', cost: 5, silly: true },
  hat: { name: 'A tiny hat', short: 'Tiny hat', ico: '🎩', cost: 8, silly: true },
  glitter: { name: 'Edible glitter', short: 'Glitter', ico: '✨', cost: 7, silly: true },
  popping: { name: 'Popping candy', short: 'Popping', ico: '💥', cost: 6, silly: true },
  dice: { name: 'Lucky dip', short: 'Lucky dip', ico: '🎲', cost: 6, silly: true, random: true },
  bee: { name: 'One bee', short: 'Bee', ico: '🐝', cost: 8, silly: true },
  cress: { name: 'A little cress', short: 'Cress', ico: '🌱', cost: 5, silly: true },
  cheese: { name: 'Grated cheese', short: 'Cheese', ico: '🧀', cost: 7, silly: true },
  candle: { name: 'A lit candle', short: 'Candle', ico: '🕯️', cost: 9, silly: true },
  crown: { name: 'A paper crown', short: 'Crown', ico: '👑', cost: 9, silly: true },
  egg: { name: 'A fried egg', short: 'Egg', ico: '🍳', cost: 8, silly: true },
  toast: { name: 'A toast soldier', short: 'Toast', ico: '🍞', cost: 6, silly: true },
  coin: { name: 'A chocolate coin', short: 'Coin', cost: 8, draw: 'coin' },
  marshmallow: { name: 'Marshmallows', short: 'Mallows', cost: 6, draw: 'marshmallow' },
  cherry: { name: 'A cherry', short: 'Cherry', ico: '🍒', cost: 7 },
  snow: { name: 'Snowflakes', short: 'Snow', ico: '❄️', cost: 6, silly: true },
};

// Named recipes: exact match on glaze, filling and the set of toppings.
export const RECIPES = [
  { id: 'party', name: 'Party Ring', glaze: 'pink', filling: null, tops: ['sprinkles'], quip: 'Not to be confused with the biscuit. Legally.' },
  { id: 'dchoc', name: 'Double Choc', glaze: 'choc', filling: null, tops: ['chocchips'], quip: 'Chocolate, but more so.' },
  { id: 'jam', name: 'Classic Jam', glaze: 'sugar', filling: 'jam', tops: [], quip: "Someone's nan approves." },
  { id: 'custard', name: 'Custard Cream', glaze: 'choc', filling: 'custard', tops: [], quip: 'Also not a biscuit. Stop asking.' },
  { id: 'cereal', name: 'Breakfast of Champions', glaze: 'maple', filling: null, tops: ['cereal'], quip: 'Part of a balanced breakfast, allegedly.' },
  { id: 'bakesale', name: 'Bake Sale', glaze: 'pink', filling: 'jam', tops: ['sprinkles'], quip: 'Made with love and about a kilo of sugar.' },
  { id: 'baconroll', name: 'Bacon Roll', glaze: 'sugar', filling: null, tops: ['bacon'], quip: 'The bacon is the point.' },
  { id: 'english', name: 'The Full English', glaze: 'maple', filling: 'beans', tops: ['bacon'], quip: "Breakfast, sorted. Please don't think about it." },
  { id: 'compost', name: 'Compost Heap', glaze: 'choc', filling: null, tops: ['worms'], quip: 'Technically organic.' },
  { id: 'dill', name: 'Dill With It', glaze: 'sugar', filling: null, tops: ['pickle'], quip: 'For people who are fine, actually.' },
  { id: 'salad', name: 'The Salad', glaze: null, filling: null, tops: ['pickle', 'worms'], quip: 'Legally a salad in at least one county.' },
  { id: 'aquarium', name: 'Aquarium', glaze: 'blue', filling: null, tops: ['fish'], quip: 'Please do not tap the glaze.' },
  { id: 'fishsupper', name: 'Fish Supper', glaze: 'sugar', filling: null, tops: ['fish', 'chips'], quip: 'The chip shop is closed. This is what is left.' },
  { id: 'fishing', name: 'Gone Fishing', glaze: 'blue', filling: null, tops: ['fish', 'worms'], quip: 'Bait included.' },
  { id: 'judge', name: 'Judgemental', glaze: 'choc', filling: null, tops: ['eyes'], quip: 'It knows what you did.' },
  { id: 'beans', name: 'Beans On', glaze: null, filling: 'beans', tops: ['eyes'], quip: 'It has seen things. Mostly beans.' },
  { id: 'bureaucrat', name: 'The Bureaucrat', glaze: 'sugar', filling: 'custard', tops: ['hat'], quip: 'Forms available on request.' },
  { id: 'magician', name: 'The Magician', glaze: 'pink', filling: 'mystery', tops: ['hat'], quip: "Something's in there. Ta-da." },
  { id: 'disco', name: 'Disco Inferno', glaze: 'pink', filling: null, tops: ['glitter', 'popping'], quip: 'Burn, baby, burn. Edibly.' },
  { id: 'fizzy', name: 'Fizzy Pop', glaze: 'blue', filling: null, tops: ['popping', 'sprinkles'], quip: 'Keep away from open flames and dentists.' },
  { id: 'posh', name: 'Terribly Posh', glaze: 'choc', filling: 'custard', tops: ['glitter', 'hat'], quip: 'Served with a raised eyebrow.' },
  { id: 'cream', name: 'Cream Tea', glaze: 'lemon', filling: 'cream', tops: [], quip: 'Jam first? We do not do that here. We do not do jam at all.' },
  { id: 'lemondrizzle', name: 'Lemon Drizzle', glaze: 'lemon', filling: null, tops: ['sprinkles'], quip: 'The cake got there first, but only just.' },
  { id: 'afterdinner', name: 'After Dinner', glaze: 'mint', filling: null, tops: ['chocchips'], quip: 'The thin one from the box, but round and enormous.' },
  { id: 'lawn', name: 'The Lawn', glaze: 'mint', filling: null, tops: ['cress'], quip: 'Needs mowing.' },
  { id: 'hive', name: 'The Hive', glaze: 'maple', filling: null, tops: ['bee'], quip: 'One bee. That is the whole idea. Do not question the bee.' },
  { id: 'ploughman', name: "Ploughman's", glaze: 'sugar', filling: 'marmite', tops: ['cheese', 'pickle'], quip: 'A lunch, technically, in the way that a shed is a house.' },
  { id: 'cheesetoast', name: 'Cheese On', glaze: null, filling: 'marmite', tops: ['cheese'], quip: 'Love it or hate it, it is on a donut now.' },
  { id: 'midnight', name: 'Midnight', glaze: 'licorice', filling: null, tops: ['glitter'], quip: 'For people who wear a lot of black and mean it.' },
  { id: 'birthday', name: 'Happy Birthday', glaze: 'pink', filling: 'cream', tops: ['sprinkles', 'candle'], quip: 'Blow it out. Make a wish. Eat the wish.' },
  { id: 'coronation', name: 'The Coronation', glaze: 'licorice', filling: 'cream', tops: ['crown', 'glitter'], quip: 'Long may it reign, which will be about four minutes.' },
  { id: 'seaside', name: 'Seaside', glaze: 'blue', filling: 'cream', tops: ['fish', 'chips'], quip: 'Everything the seaside has, on one donut, including the weather.' },
  { id: 'garden', name: 'Garden Party', glaze: 'mint', filling: 'cream', tops: ['bee', 'cress'], quip: 'Bring a hat. There is a bee.' },
  // the Larder's
  { id: 'sunny', name: 'Sunny Side Up', glaze: 'honey', filling: null, tops: ['egg'], quip: 'Breakfast, but rounder. And sweeter. And worse.' },
  { id: 'dippy', name: 'Dippy Egg', glaze: 'sugar', filling: 'custard', tops: ['egg', 'toast'], quip: 'Dip the soldier in. Into the donut. Yes, really.' },
  { id: 'roast', name: 'Sunday Roast', glaze: null, filling: 'gravy', tops: ['chips'], quip: 'Roast potatoes, if you squint. Gravy, if you do not.' },
  { id: 'honeytoast', name: 'Honey on Toast', glaze: 'honey', filling: null, tops: ['toast'], quip: 'The bee would approve. The bee is not here. Probably.' },
  // the Chocolate Room's
  { id: 'treasure', name: "Pirate's Treasure", glaze: 'caramel', filling: null, tops: ['coin'], quip: 'X marks the donut. The coin is chocolate. Mostly.' },
  { id: 'smore', name: 'Campfire', glaze: 'choc', filling: null, tops: ['marshmallow', 'chocchips'], quip: 'Smells faintly of a scout hut.' },
  { id: 'whiteout', name: 'White Out', glaze: 'whitechoc', filling: 'cream', tops: ['glitter'], quip: 'Snow-blind, but in a nice way.' },
  { id: 'caramelcream', name: 'Caramel Cream', glaze: 'caramel', filling: 'cream', tops: [], quip: 'A pudding that has been to finishing school.' },
  // the Cold Store's
  { id: 'sundae', name: 'Sundae Best', glaze: 'raspberry', filling: 'icecream', tops: ['cherry'], quip: 'Cherry on top. As is traditional. As is the law.' },
  { id: 'knicker', name: 'Knickerbocker Glory', glaze: 'raspberry', filling: 'icecream', tops: ['cherry', 'sprinkles'], quip: 'Needs a long spoon. Has no spoon.' },
  { id: 'brainfreeze', name: 'Brain Freeze', glaze: 'blue', filling: 'icecream', tops: ['snow'], quip: 'Eat it slowly. Nobody ever does.' },
  { id: 'eton', name: 'Eton Mess', glaze: 'whitechoc', filling: 'cream', tops: ['cherry', 'marshmallow'], quip: 'Dropped on purpose, which is the posh bit.' },
];
const RECIPE_MULT = 1.5;
export const VALUE = { donut: 50, blob: 25, charcoal: 5, raw: 2, glaze: 30, filling: 35, top: 25 };
// The hatch through to the shop stands on one of the kitchen's walls: a belt running off the
// floor into one of its slots sells, and it is there from the start. It can be picked up and
// slid along the right, left or bottom wall (`moveHatch`), but never into the floor. A
// boxing station sells the same from anywhere on the floor, for the price of placing one.
export const HATCH_ROWS = [3, 4];   // the slots it starts across, on the right-hand wall
export const HATCH_SPAN = HATCH_ROWS.length;
export const HATCH_WALLS = ['right', 'bottom', 'left', 'top'];   // by the direction a belt leaves through it

// What the Mixer can make. One for now; the machine is built to take more.
export const BATCHES = {
  dough: { name: 'Dough', short: 'Dough', stage: 'dough', cost: DOUGH_COST, mix: 'Flour, sugar, yeast, a splash of milk.' },
};

// A module takes nothing in and makes nothing: it stands beside a machine of its kind and
// makes that machine quicker. One module can stand between two machines and help both.
export const MACHINES = {
  mixer: { name: 'Mixer', cost: 200, time: 2.5, col: '#efe0c4', source: true, cfgKind: 'batch', desc: 'Mixes a batch and plops out one at a time. Click it to pick what goes in.' },
  press: { name: 'Ring Press', cost: 250, time: 1.5, col: '#d3dbe2', desc: 'Punches the hole. Dough in, ring out.' },
  fryer: { name: 'Fryer', cost: 400, time: 4, col: '#dcd6cc', desc: 'Rings in, donuts out. Slow. Fries anything it is given, for better or worse.' },
  glazer: { name: 'Glazer', cost: 600, time: 2, col: '#f2cfdd', cfgKind: 'glaze', desc: 'Dips fried donuts in glaze. Click it to pick the flavour.' },
  topper: { name: 'Topper', cost: 800, time: 2, col: '#c8ddc9', cfgKind: 'top', desc: 'Drops a topping on. Two per donut at most. Click it to choose.' },
  filler: { name: 'Filler', cost: 1000, time: 2.5, col: '#f0e2bb', cfgKind: 'fill', desc: 'Squirts something into the middle. One filling per donut.' },
  counter: { name: 'Boxing Station', cost: 100, time: 0, col: '#bcd7c9', omni: true, sink: true, desc: 'Sells whatever arrives, from any side.' },
  bin: { name: 'Bin', cost: 100, time: 0, col: '#d2ccc5', omni: true, sink: true, desc: 'Eats anything. Handy for mistakes and overflow.' },
  rack: { name: 'Cooling Rack', cost: 300, time: 0, col: '#d9d5cf', module: 'fryer', desc: 'Stand it beside a fryer and the fryer goes a third quicker. Between two fryers it helps both.' },
  bowl: { name: 'Second Bowl', cost: 300, time: 0, col: '#efe0c4', module: 'mixer', desc: 'Beside a mixer, a second bowl on the go: the mixer goes a third quicker.' },
  drip: { name: 'Drip Tray', cost: 400, time: 0, col: '#f2cfdd', module: 'glazer', desc: 'Beside a glazer, so it need not wait for the drips: a third quicker.' },
  hopper2: { name: 'Spare Hopper', cost: 500, time: 0, col: '#c8ddc9', module: 'topper', desc: 'Beside a topper, a second hopper of whatever it is set to: a third quicker.' },
  piping: { name: 'Piping Station', cost: 600, time: 0, col: '#f0e2bb', module: 'filler', desc: 'Beside a filler, a bag filled and waiting: a third quicker.' },
  larder: { name: 'Larder Shelf', cost: 1500, time: 0, col: '#c9a46a', shelf: 'larder', desc: 'Eggs, honey, gravy and bread for toast. Stand one anywhere on the floor and they are yours to use; it restocks itself.' },
  cabinet: { name: 'Chocolate Cabinet', cost: 3000, time: 0, col: '#7a5236', shelf: 'chocolate', desc: 'Caramel, white chocolate, chocolate coins and marshmallows, kept cool. It restocks itself.' },
  freezer: { name: 'Cold Cabinet', cost: 4500, time: 0, col: '#d9eef0', shelf: 'cold', desc: 'Ice cream, raspberry glaze, cherries and snowflakes, behind frosted glass. It restocks itself.' },
};
export const isModule = (type) => !!(MACHINES[type] && MACHINES[type].module);
export const isShelf = (type) => !!(MACHINES[type] && MACHINES[type].shelf);
// helpers and shelves take nothing in and push nothing out
const still = (def) => !!(def.module || def.shelf);

// The floor. More of it is bought a rectangle at a time, touching what is there; it is the
// same kitchen, only bigger. BOUNDS is as far as it can ever go.
export const FLOOR_COST = 300;        // pence a tile: building out is a big decision
export const BOUNDS = { c0: -12, c1: 24, r0: -12, r1: 20 };
export const SHOP_DEPTH = 3;          // tiles in front of the hatch kept clear for the shop
export const inBounds = (c, r) => c >= BOUNDS.c0 && c < BOUNDS.c1 && r >= BOUNDS.r0 && r < BOUNDS.r1;
// where the rooms of 2026-12-03 stood, for saves made while they existed
const OLD_ROOMS = { larder: { c0: 0, r0: -6, w: 6, h: 6 }, chocolate: { c0: 6, r0: -6, w: 6, h: 6 }, cold: { c0: 12, r0: -6, w: 5, h: 6 } };
// A hatch is HATCH_SPAN floor tiles along an outside edge, `d` the way a belt leaves through
// it, (c, r) the first of them: its slots run down the rows for an east or west hatch and
// along the columns for a south or north one.
export function hatchSlots(h) {
  return Array.from({ length: HATCH_SPAN }, (_, i) => ({ c: h.c + (h.d % 2 ? i : 0), r: h.r + (h.d % 2 ? 0 : i) }));
}
// the tiles kept clear in front of a hatch for the shop and its customers
export function shopTiles(h) {
  const out = [];
  for (let k = 1; k <= SHOP_DEPTH; k++) for (let i = -1; i <= HATCH_SPAN; i++) {
    out.push({ c: h.c + DX[h.d] * k + (h.d % 2 ? i : 0), r: h.r + DY[h.d] * k + (h.d % 2 ? 0 : i) });
  }
  return out;
}

// What comes in over time. The orders unlock things as they are filled (LEVELS[].unlock),
// and the reputation they earn unlocks shelves, each with its helper. A shelf on the floor
// puts its ingredients in the cupboard and holds SHELF_CAP portions of them, every glaze,
// filling or topping from it taking one, and it restocks itself a portion every
// SHELF_RESTOCK seconds. A machine that needs one when every shelf of that kind is empty
// waits, so a busy line wants a second shelf.
export const SHELF_CAP = 12;
export const SHELF_RESTOCK = 1.5;
export const SHELVES = [
  {
    id: 'larder', type: 'larder', name: 'The Larder Shelf', rep: 9, helpers: ['bowl'],
    blurb: 'Eggs, honey, gravy and a loaf for toast, and a second mixing bowl to go with them.',
    unlock: { glazes: ['honey'], fillings: ['gravy'], tops: ['egg', 'toast'] },
  },
  {
    id: 'chocolate', type: 'cabinet', name: 'The Chocolate Cabinet', rep: 21, helpers: ['drip', 'hopper2'],
    blurb: 'Caramel, white chocolate, coins and marshmallows, and the trays and hoppers that go with them.',
    unlock: { glazes: ['caramel', 'whitechoc'], tops: ['coin', 'marshmallow'] },
  },
  {
    id: 'cold', type: 'freezer', name: 'The Cold Cabinet', rep: 33, helpers: ['piping'],
    blurb: 'Ice cream, raspberry glaze, cherries and snowflakes, and a piping station.',
    unlock: { glazes: ['raspberry'], fillings: ['icecream'], tops: ['cherry', 'snow'] },
  },
];
export const shelfDef = (id) => SHELVES.find((x) => x.id === id) || null;
// which shelf an ingredient comes off, if any: SHELF_OF.tops.egg === 'larder'
export const SHELF_OF = { glazes: {}, fillings: {}, tops: {} };
for (const sh of SHELVES) for (const k of ['glazes', 'fillings', 'tops']) for (const x of sh.unlock[k] || []) SHELF_OF[k][x] = sh.id;

// The shop's customers. Every order is one of them at the counter with a slip, and between
// orders the regulars come in wanting their favourite (the specials board of old).
export const ANIMALS = {
  badger: { name: 'Mrs Badger', likes: ['jam', 'custard', 'dippy', 'roast'] },
  hedgehog: { name: 'Hedgehog', likes: ['compost', 'salad', 'lawn', 'fishing'] },
  heron: { name: 'Mr Heron', likes: ['aquarium', 'fishsupper', 'fishing', 'seaside'] },
  fox: { name: 'The Fox', likes: ['baconroll', 'english', 'judge', 'magician'] },
  rabbit: { name: 'Bunny', likes: ['party', 'birthday', 'lawn', 'garden'] },
  owl: { name: 'Old Owl', likes: ['bureaucrat', 'posh', 'midnight', 'afterdinner', 'coronation'] },
  mole: { name: 'Mole', likes: ['dchoc', 'cereal', 'sunny', 'honeytoast'] },
  otter: { name: 'Otter', likes: ['fizzy', 'disco', 'brainfreeze', 'sundae'] },
  duck: { name: 'Duck', likes: ['bakesale', 'lemondrizzle', 'cream', 'dill'] },
  mouse: { name: 'Little Mouse', likes: ['cheesetoast', 'ploughman', 'caramelcream', 'beans'] },
  squirrel: { name: 'Squirrel', likes: ['smore', 'hive', 'knicker'] },
  magpie: { name: 'Magpie', likes: ['treasure', 'whiteout', 'eton'] },
};

export const LEVELS = [
  {
    name: 'First Batch', animal: 'badger',
    blurb: 'We open in ten minutes and the shelves are bare. Anything round and fried will do, dear.',
    goals: [{ n: 10, filter: { stage: 'donut' }, label: 'Sell 10 donuts' }],
    unlock: { machines: ['glazer', 'rack'], glazes: ['sugar', 'pink', 'choc'] }, bonus: 800,
    hint: 'Mixer, press, fryer, in that order, joined by belts, and the last belt runs off the floor into the hatch to the shop. Machines push out of the arrow side.',
  },
  {
    name: 'Glazed Over', animal: 'duck',
    blurb: 'Plain is fine. Plain is also plain. Dip them in something.',
    goals: [{ n: 12, filter: { glazed: true }, label: 'Sell 12 glazed donuts' }],
    unlock: { machines: ['topper'], tops: ['sprinkles', 'chocchips'] }, bonus: 1000,
    hint: 'Put a glazer between the fryer and the shop. The fryer is the slow one: a Cooling Rack beside it makes it quicker, and a second fryer doubles your rate.',
  },
  {
    name: 'Party Rings', animal: 'rabbit',
    blurb: 'Pink. Sprinkles. Twelve of them, and no I will not be told they are not biscuits.',
    goals: [{ n: 10, filter: { recipe: 'party' }, label: 'Sell 10 Party Rings' }],
    unlock: { tops: ['cereal'], glazes: ['maple'] }, bonus: 1200,
    hint: 'Pink glaze then sprinkles makes a named recipe worth half again as much. A belt run off the side of another belt splits the line: donuts take turns down each.',
  },
  {
    name: 'Two Lines', animal: 'mole',
    blurb: 'Half the burrow wants pink, half wants chocolate, and they are all glaring at each other.',
    goals: [
      { n: 8, filter: { recipe: 'party' }, label: 'Sell 8 Party Rings' },
      { n: 8, filter: { recipe: 'dchoc' }, label: 'Sell 8 Double Chocs' },
    ],
    unlock: { machines: ['filler'], fillings: ['jam', 'custard'] }, bonus: 1500,
    hint: 'Branch a belt off the side of the line after the fryer and donuts take turns down both. Give each belt its own glazer and topper. If two lines have to cross, a bridge lifts one over the other.',
  },
  {
    name: 'Stuffed', animal: 'badger',
    blurb: 'In my day a donut had jam in it. Where is the jam. Show me the jam.',
    goals: [{ n: 10, filter: { recipe: 'jam' }, label: 'Sell 10 Classic Jams' }],
    unlock: { tops: ['bacon', 'worms', 'pickle'], fillings: ['beans'] }, bonus: 1500,
    hint: 'One line will do it: fryer, then a glazer on sugar, then a filler on jam. Keep the topper off that line — anything on top makes it a different donut.',
  },
  {
    name: 'The Full English', animal: 'fox',
    blurb: 'Maple. Bacon. Beans in the middle. Do not look at me like that, just make it.',
    goals: [{ n: 8, filter: { recipe: 'english' }, label: 'Sell 8 Full Englishes' }],
    unlock: { glazes: ['blue'], tops: ['fish', 'chips', 'eyes'] }, bonus: 2000,
    hint: 'That is a glazer, a filler and a topper in one line. Any order after the fryer works.',
  },
  {
    name: 'Variety Pack', animal: 'heron',
    blurb: 'The window needs a spread. Named recipes only, and at least three different kinds.',
    goals: [{ n: 24, filter: { named: true }, distinct: 3, label: 'Sell 24 named recipes (3+ kinds)' }],
    unlock: { tops: ['hat', 'glitter', 'popping', 'dice'], fillings: ['mystery'] }, bonus: 2500,
    hint: 'A belt with a branch off each side runs three lines. Check the recipe book for combinations.',
  },
  {
    name: 'Open All Hours', animal: 'hedgehog',
    blurb: 'Word has got out about the pickle one. Silly toppings, as many as you can manage.',
    goals: [{ n: 40, filter: { silly: true }, label: 'Sell 40 donuts with a silly topping' }],
    unlock: { glazes: ['lemon'], fillings: ['cream'] }, bonus: 3000,
    hint: 'Anything from bacon onwards counts. A regular at the counter pays double for their favourite while they wait.',
  },
  {
    name: 'Afters', animal: 'duck',
    blurb: 'We do a cream tea. We would like to do a cream tea that is a donut. Do not ask why.',
    goals: [{ n: 20, filter: { filled: true }, label: 'Sell 20 filled donuts' }],
    unlock: { glazes: ['mint'], tops: ['bee', 'cress'] }, bonus: 3500,
    hint: 'Every filled donut counts, whatever is in it. A filler is slow — two of them on a forked belt beats one working twice as hard.',
  },
  {
    name: 'Belt and Braces', animal: 'mouse',
    blurb: 'Two toppings each. On everything. I have seen the window with one on and it is not enough.',
    goals: [{ n: 30, filter: { tops: 2 }, label: 'Sell 30 donuts with two toppings' }],
    unlock: { fillings: ['marmite'], tops: ['cheese'] }, bonus: 4000,
    hint: 'A topper only ever adds one, so two toppings means two toppers in a row. Run the lines into the side of one belt at the end to bring them back to the hatch.',
  },
  {
    name: 'The Long Window', animal: 'heron',
    blurb: 'The whole window filled, and I want to be able to point at eight different things.',
    goals: [{ n: 48, filter: { named: true }, distinct: 8, label: 'Sell 48 named recipes (8+ kinds)' }],
    unlock: { glazes: ['licorice'], tops: ['candle', 'crown'] }, bonus: 5000,
    hint: 'Eight kinds means eight configurations. A belt with a branch off each side feeds three lines, and a branch can fork again.',
  },
  {
    name: 'The Wedding', animal: 'rabbit',
    blurb: 'Sixteen Coronations. Liquorice, cream, a paper crown and glitter. It is a themed wedding.',
    goals: [{ n: 16, filter: { recipe: 'coronation' }, label: 'Sell 16 Coronations' }],
    unlock: {}, bonus: 5500,
    hint: 'Glazer, filler, topper, topper, in any order after the fryer. Every one of those is two seconds, so the line is only as quick as its slowest four.',
  },
  {
    name: 'Quality Street', animal: 'owl',
    blurb: 'I have looked at the books. We are selling a great many cheap donuts. Sell dear ones instead.',
    goals: [{ n: 40, filter: { worth: 160 }, label: 'Sell 40 donuts worth £1.60 or more' }],
    unlock: {}, bonus: 7000,
    hint: 'A named recipe is worth half again, so the dear ones are the fancy ones. Glaze, filling and two toppings, and pick the expensive version of each.',
  },
  // Past the kitchen's orders, each wants something off a shelf.
  {
    name: 'Breakfast Club', animal: 'mole', shelf: 'larder',
    blurb: 'Eggs. On a donut. Sunny side up, with honey under. I have been up since four.',
    goals: [{ n: 12, filter: { recipe: 'sunny' }, label: 'Sell 12 Sunny Side Ups' }],
    unlock: {}, bonus: 6000,
    hint: 'Honey and eggs come off a Larder Shelf: build one, anywhere on the floor. A new line wants room too: the Build floor tool makes more kitchen.',
  },
  {
    name: 'Soldiers', animal: 'badger', shelf: 'larder',
    blurb: 'A dippy egg, dear. Custard for the yolk, a soldier of toast to dip. I know what I said about jam.',
    goals: [{ n: 12, filter: { recipe: 'dippy' }, label: 'Sell 12 Dippy Eggs' }],
    unlock: {}, bonus: 7000,
    hint: 'Sugar glaze, custard, then an egg and a toast soldier: two toppers in a row.',
  },
  {
    name: 'Pieces of Eight', animal: 'magpie', shelf: 'chocolate',
    blurb: 'Shiny. Round. Shiny. Caramel and a coin on top. Shiny.',
    goals: [{ n: 14, filter: { recipe: 'treasure' }, label: "Sell 14 Pirate's Treasures" }],
    unlock: {}, bonus: 8000,
    hint: 'Caramel and the chocolate coins come off a Chocolate Cabinet. A busy line can empty one; a second keeps up.',
  },
  {
    name: 'Round the Fire', animal: 'squirrel', shelf: 'chocolate',
    blurb: 'Chocolate, marshmallows, more chocolate. For the campfire. There is no campfire. Make them anyway.',
    goals: [{ n: 14, filter: { recipe: 'smore' }, label: 'Sell 14 Campfires' }],
    unlock: {}, bonus: 9000,
    hint: 'Chocolate glaze, then marshmallows and choc chips: two toppers. A Spare Hopper beside each makes them quicker.',
  },
  {
    name: 'Heatwave', animal: 'otter', shelf: 'cold',
    blurb: 'It is too hot to swim. Ice cream in the middle, raspberry on top, a cherry on that.',
    goals: [{ n: 14, filter: { recipe: 'sundae' }, label: 'Sell 14 Sundae Bests' }],
    unlock: {}, bonus: 10000,
    hint: 'The ice cream, raspberry glaze and cherries come off a Cold Cabinet.',
  },
  {
    name: 'The Grand Opening', animal: 'owl',
    blurb: 'The whole wood is coming. Every kind you can make. I have put on my good spectacles.',
    goals: [{ n: 60, filter: { named: true }, distinct: 14, label: 'Sell 60 named recipes (14+ kinds)' }],
    unlock: {}, bonus: 20000,
    hint: 'Fourteen kinds: a big floor, and a line for each corner of it.',
  },
];
for (const L of LEVELS) L.who = ANIMALS[L.animal].name;
export const levelDef = (i) => (i >= 0 && i < LEVELS.length ? LEVELS[i] : null);

const QUIPS = {
  raw: ['That is... raw.', 'Is this a joke?', 'I can see the flour.', 'Ew.'],
  charcoal: ['Is this a coaster?', 'It is still smoking.', 'Bold.', 'I will take it for the cat.'],
  blob: ['Where is the hole?', 'A donut ball. Sure.', 'Round enough.', 'Bit lumpy.'],
  plain: ['Fine.', 'Yep.', 'Classic.', 'Ta.', 'A donut. Lovely.'],
  nice: ['Ooh!', 'Yes please.', 'Lovely.', 'I will take twelve.', 'That is the one.'],
  silly: ['Is that... bacon?', 'I have questions.', 'Why is it looking at me?', 'Brave.', 'My dentist will hear about this.', 'Say nothing.'],
  recipe: ['Oh, the good one!', 'That is the stuff.', 'Finally.', 'Two, actually.'],
};

// DW-3: taking a thing back only ever returns a fraction of what you put in.
const REFUND_RATE = 0.5;
// DW-4: what a second trip through a station does to a donut. Every value
// lives here so the tuning can breathe without touching the per-donut code.
const DOUBLE_PASS = {
  fry: { from: 2, stage: 'charcoal' },   // a cooked donut's second fry chars it, visibly
  fill: { from: 2, bonus: 2 },           // a second squirt is free and barely moves the value
  top: { bonus: 4 },                     // past the two-topping cap, each extra trip tips the price a little
};

// ---------- items (pure) ----------
export function isFried(it) { return it.stage === 'donut' || it.stage === 'blob'; }
const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
export function matchRecipe(it) {
  if (it.stage !== 'donut') return null;
  return RECIPES.find((r) => r.glaze === it.glaze && r.filling === it.filling && sameSet(r.tops, it.tops)) || null;
}
export function hasSilly(it) {
  return it.tops.some((t) => TOPS[t].silly) || (it.filling && FILLINGS[it.filling].silly);
}
export function recipeValue(r) {
  const v = VALUE.donut + (r.glaze ? VALUE.glaze : 0) + (r.filling ? VALUE.filling : 0) + r.tops.length * VALUE.top;
  return Math.round(v * RECIPE_MULT);
}
// how long a machine takes over one thing: its own time, less a share for each module
// standing beside it (worked out with the belt shapes, whenever the floor changes)
export function procTime(m) { return MACHINES[m.type].time * Math.pow(MODULE_BOOST, Math.min(MAX_BOOSTS, m.boosts || 0)); }
// take-back returns only a fraction of what the thing cost, belts at the same rate as machines
export function refundOf(t) {
  if (t.kind === 'belt') return Math.round((t.lift ? RAMP_COST : BELT_COST) * REFUND_RATE);
  return Math.round(MACHINES[t.type].cost * REFUND_RATE);
}
// what an old save's tune-ups cost, given back when they went (2026-12-03, for modules)
function tuneUpsSpent(type, lvl) { let s = 0; for (let i = 0; i < lvl; i++) s += Math.round(MACHINES[type].cost * 0.6 * (i + 1)); return s; }
export function goalDone(g) { return g.count >= g.n && (!g.distinct || g.kinds.size >= g.distinct); }
export function makeGoals(li) {
  const L = levelDef(li);
  if (!L) return [];
  return L.goals.map((g) => ({ ...g, count: 0, kinds: new Set() }));
}
export function newBelt(dir) { return { kind: 'belt', dir, items: [] }; }
export function newRamp(dir, lift) { return { kind: 'belt', dir, items: [], lift }; }

// Why a thing cannot move on. 'busy' is an ordinary queue and clears itself;
// every other answer never will, and is what the player needs telling about.
export const HARD_BLOCK = { edge: true, dead: true, wrongbelt: true, wrongmachine: true, nointake: true, module: true, shelf: true, noramp: true, rampside: true };
const BLOCK_TEXT = {
  edge: 'A wall. Nothing goes through it but the hatch. The Floor tool builds out past it.',
  dead: 'Nothing ahead to take it. Lay a belt, or a machine facing away.',
  wrongbelt: 'The belt ahead runs the other way. Give it a turn.',
  wrongmachine: 'That machine pushes out this way. Turn it, or feed it from behind.',
  nointake: 'That one only makes things, it does not take them.',
  module: 'That is a helper for the machine beside it. It takes nothing in.',
  shelf: 'That is a shelf. Machines anywhere help themselves to it; it takes nothing in.',
  rampside: 'A ramp only takes things from behind, the way it climbs.',
  noramp: `This ramp goes up, but there is no ramp down within ${BRIDGE_GAP + 1} tiles ahead, facing the same way.`,
};
export function blockText(why) { return BLOCK_TEXT[why] || 'Waiting for the next machine.'; }

// the quarter turn a bend belt makes, in tile-local coordinates (pure geometry, shared
// with the view, which draws belts with it)
export function bendGeom(dir, s) {
  const rad = T / 2;
  const ax = (-DX[s] + DX[dir]) * rad, ay = (-DY[s] + DY[dir]) * rad;
  const a0 = Math.atan2(-DY[s] * rad - ay, -DX[s] * rad - ax);
  const a1 = Math.atan2(DY[dir] * rad - ay, DX[dir] * rad - ax);
  let d = a1 - a0;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return { ax, ay, a0, d, rad };
}
const BEND_SLOW = 0.5 / (Math.PI / 4);   // the corner is a longer path than the straight half

// a sheet of rows BOUNDS.r0..r1-1, each a plain object keyed by column: negative rows and
// columns are ordinary keys
function layer() {
  const g = {};
  for (let r = BOUNDS.r0; r < BOUNDS.r1; r++) g[r] = {};
  return g;
}
const tileKey = (c, r) => `${c},${r}`;

// ---------- the factory ----------
export function createFactory({ saved = null, rnd = Math.random, on = () => {} } = {}) {
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  let grid, cash, level, goals, sold, discovered, unlocked, special, simTime, saleLog, binned, hatch, rep, shelvesReady;
  let floor, cells;
  let topoDirty = true, bendCache = null, forkCache = null, mergeCache = null, rampCache = null;

  // whether (c, r) is floor you can build on
  const isOpen = (c, r) => floor.has(tileKey(c, r));
  const at = (c, r) => (isOpen(c, r) ? grid[r][c] || null : null);
  function rebuildCells() {
    cells = [...floor].map((k) => k.split(',').map(Number));
    // row by row, back to front, so the step order is fixed
    cells.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
    topoDirty = true;
  }
  const kitchenTiles = () => { const out = []; for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) out.push(tileKey(c, r)); return out; };
  // a hatch stands on floor, with no floor beyond it and none where the shop goes
  function hatchOk(h) {
    if (!h || h.d < 0 || h.d > 3) return false;
    for (const t of hatchSlots(h)) if (!isOpen(t.c, t.r) || isOpen(t.c + DX[h.d], t.r + DY[h.d])) return false;
    for (const t of shopTiles(h)) if (isOpen(t.c, t.r)) return false;
    return true;
  }
  // every place the hatch could go, facing d (or any way)
  function hatchSpots(d) {
    const out = [];
    for (const [c, r] of cells) for (const dd of d == null ? [0, 1, 2, 3] : [d]) { const h = { c, r, d: dd }; if (hatchOk(h)) out.push(h); }
    return out;
  }
  const hatchAt = (h) => (h.d % 2 ? h.c : h.r);
  const sameHatch = (a, b) => a.c === b.c && a.r === b.r && a.d === b.d;
  // the hatch on a wall at a row or column, the nearest it can be to that, outermost first
  function hatchOnWall(d, want) {
    let best = null, bestK = Infinity;
    for (const h of hatchSpots(d)) {
      const k = Math.abs(hatchAt(h) - want) * 1000 - (DX[d] * h.c + DY[d] * h.r);
      if (k < bestK) { bestK = k; best = h; }
    }
    return best;
  }
  // the spot nearest a point on the floor (in tiles), for dragging the hatch about
  function hatchNear(x, z) {
    let best = null, bestD = Infinity;
    for (const h of hatchSpots()) {
      const sl = hatchSlots(h);
      const mx = (sl[0].c + sl[sl.length - 1].c) / 2 + 0.5 + DX[h.d] * 0.5, mz = (sl[0].r + sl[sl.length - 1].r) / 2 + 0.5 + DY[h.d] * 0.5;
      const dd = (mx - x) ** 2 + (mz - z) ** 2;
      if (dd < bestD) { bestD = dd; best = h; }
    }
    return best;
  }
  const DEFAULT_HATCH = { c: COLS - 1, r: HATCH_ROWS[0], d: 0 };

  function fresh() {
    grid = layer();
    cash = START_CASH; level = 0; sold = 0; binned = 0; simTime = 0; rep = 0;
    floor = new Set(kitchenTiles());
    hatch = { ...DEFAULT_HATCH };
    shelvesReady = new Set();
    discovered = new Set(); saleLog = [];
    unlocked = { machines: ['mixer', 'press', 'fryer', 'counter', 'bin'], glazes: [], tops: [], fillings: [], batches: ['dough'] };
    special = null;
    goals = makeGoals(level);
    rebuildCells();
  }
  function changed() { topoDirty = true; on('changed'); }
  function grant(u) {
    for (const k of ['machines', 'glazes', 'tops', 'fillings']) for (const x of (u && u[k]) || []) if (!unlocked[k].includes(x)) unlocked[k].push(x);
  }

  function defaultCfg(type) {
    const k = MACHINES[type].cfgKind;
    if (k === 'glaze') return unlocked.glazes[0] || 'sugar';
    if (k === 'top') return unlocked.tops[0] || 'sprinkles';
    if (k === 'fill') return unlocked.fillings[0] || 'jam';
    if (k === 'batch') return unlocked.batches[0] || 'dough';
    return null;
  }
  function newMachine(type, dir) {
    return { kind: 'machine', type, dir, cfg: defaultCfg(type), boosts: 0, stock: MACHINES[type].shelf ? SHELF_CAP : 0, wants: null, inBuf: null, cur: null, outBuf: null, t: 0, anim: 0, stuck: 0, why: null,
      use: { work: 0, wait: 0, full: 0, seen: 0 } };
  }
  function makeBatch(id) {
    const b = BATCHES[id] || BATCHES.dough;
    return { stage: b.stage, glaze: null, filling: null, tops: [], note: null, fillVal: 0, passes: { fry: 0, fill: 0, top: 0 } };
  }

  function valueOf(it) {
    let total;
    if (it.stage === 'donut') total = VALUE.donut;
    else if (it.stage === 'blob') total = VALUE.blob;
    else if (it.stage === 'charcoal') total = VALUE.charcoal;
    else total = VALUE.raw;
    let recipe = null;
    if (isFried(it)) {
      if (it.glaze) total += VALUE.glaze;
      if (it.filling) total += it.filling === 'mystery' ? it.fillVal : VALUE.filling;
      total += it.tops.length * VALUE.top;
      // second trips through a station nudge the price; see DOUBLE_PASS
      const fp = (it.passes && it.passes.fill) || 0;
      const tp = (it.passes && it.passes.top) || 0;
      if (it.filling && fp >= DOUBLE_PASS.fill.from) total += (fp - DOUBLE_PASS.fill.from + 1) * DOUBLE_PASS.fill.bonus;
      if (tp > MAX_TOPS) total += (tp - MAX_TOPS) * DOUBLE_PASS.top.bonus;
      recipe = matchRecipe(it);
      if (recipe) total = Math.round(total * RECIPE_MULT);
      if (recipe && special && special.id === recipe.id) total *= 2;
    }
    return { total, recipe };
  }
  function recipeCraftable(r) {
    return (!r.glaze || unlocked.glazes.includes(r.glaze)) &&
      (!r.filling || unlocked.fillings.includes(r.filling)) &&
      r.tops.every((t) => unlocked.tops.includes(t));
  }

  // ---------- belt shape ----------
  // A belt fed only from one side reads far better as a corner piece than as a straight
  // run with donuts popping into being halfway along it. Which shape a belt is depends on
  // its neighbours, so it is worked out once per change.
  function feedsInto(c, r, s) {
    const t = at(c - DX[s], r - DY[s]);
    if (!t) return false;
    if (t.kind === 'belt') return t.dir === s && t.lift !== 'up';   // an up ramp's things go over
    const def = MACHINES[t.type];
    if (def.sink || still(def)) return false;
    return t.dir === s;
  }
  // whether the thing off a belt's side would take what comes off its side: a belt aimed
  // away, or a machine with its intake on that side (a fryer with a belt above it, say)
  function takesFromSide(c, r, o) {
    const n = at(c + DX[o], r + DY[o]);
    if (!n) return false;
    if (n.kind === 'belt') return n.dir === o && !n.lift;   // ramps only take from behind
    const def = MACHINES[n.type];
    if (def.source || still(def)) return false;
    return def.omni || o !== (n.dir + 2) % 4;   // not through its front
  }
  // A belt with another belt (or a machine it can feed) leading away off its side curves
  // round into it. If the line also carries on straight ahead it is a fork, and whatever
  // comes onto it takes turns between straight on and each curve; if nothing can ever take
  // it straight ahead, it is just a corner (or a Y, with one off each side). Splitting a
  // line is a matter of laying belts, the way merging is.
  function forkOuts(c, r, t) {
    const outs = [];
    for (const o of [(t.dir + 1) % 4, (t.dir + 3) % 4]) if (takesFromSide(c, r, o)) outs.push(o);
    if (!outs.length) return null;
    const ahead = !HARD_BLOCK[blockReason(c + DX[t.dir], r + DY[t.dir], t.dir)];
    return { outs, ahead, ways: ahead ? [t.dir, ...outs] : outs };
  }
  // What shape a belt is, from its neighbours: a fork curving out of its side, a merge with
  // belts curving in (from both sides, or from a side as well as from behind), a bend fed
  // from one side only, or a plain straight run. Ramps are always straight.
  function shapeOf(c, r, t) {
    if (t.lift) return {};
    const fork = forkOuts(c, r, t);
    if (fork) return { fork };
    const behind = feedsInto(c, r, t.dir);
    const l = (t.dir + 3) % 4, rt = (t.dir + 1) % 4;   // the travel directions coming in
    const ins = [l, rt].filter((s) => feedsInto(c, r, s));
    if (ins.length && (behind || ins.length === 2)) return { merge: { ins, behind } };
    if (!behind && ins.length === 1) return { bend: ins[0] };
    return {};
  }
  // An up ramp's partner: the first ramp ahead along its line, if it is a down ramp facing
  // the same way. Whatever is on the tiles between runs on underneath.
  function rampPair(c, r, t) {
    for (let k = 1; k <= BRIDGE_GAP + 1; k++) {
      const nc = c + DX[t.dir] * k, nr = r + DY[t.dir] * k;
      const n = at(nc, nr);
      if (n && n.kind === 'belt' && n.lift && n.dir === t.dir) return n.lift === 'down' ? { c: nc, r: nr, gap: k - 1 } : null;
    }
    return null;
  }
  function rebuildBends() {
    bendCache = layer(); forkCache = layer(); mergeCache = layer(); rampCache = layer();
    for (const [c, r] of cells) {
      const t = grid[r][c];
      if (!t) continue;
      if (t.kind === 'machine') {
        // how many modules of its kind stand beside it
        let n = 0;
        if (!MACHINES[t.type].module) {
          for (let d = 0; d < 4; d++) {
            const m = at(c + DX[d], r + DY[d]);
            if (m && m.kind === 'machine' && MACHINES[m.type].module === t.type) n++;
          }
        }
        t.boosts = n;
        continue;
      }
      if (t.lift === 'up') { rampCache[r][c] = rampPair(c, r, t); continue; }
      const sh = shapeOf(c, r, t);
      if (sh.fork) forkCache[r][c] = sh.fork;
      if (sh.merge) mergeCache[r][c] = sh.merge;
      if (sh.bend != null) bendCache[r][c] = sh.bend;
    }
    topoDirty = false;
  }
  // the shape a belt would take if it were laid here now, for the ghost under the pointer
  function shapeIf(c, r, dir) {
    if (!isOpen(c, r)) return {};
    const was = grid[r][c];
    if (was && was.kind !== 'belt') return {};
    grid[r][c] = newBelt(dir);
    const sh = shapeOf(c, r, grid[r][c]);
    grid[r][c] = was;
    return sh;
  }
  // the belts beside (c, r) that would change shape if `thing` (a belt or a machine) were
  // put down there now, each with the shape it would take, for the ghosts under the pointer
  function shapesAround(c, r, thing) {
    if (!isOpen(c, r)) return [];
    const near = [];
    for (let d = 0; d < 4; d++) {
      const nc = c + DX[d], nr = r + DY[d];
      const t = at(nc, nr);
      if (t && t.kind === 'belt') near.push({ c: nc, r: nr, t, before: JSON.stringify(shapeOf(nc, nr, t)) });
    }
    const was = grid[r][c];
    grid[r][c] = thing;
    const out = [];
    for (const n of near) {
      const sh = shapeOf(n.c, n.r, n.t);
      if (JSON.stringify(sh) !== n.before) out.push({ c: n.c, r: n.r, dir: n.t.dir, shape: sh });
    }
    grid[r][c] = was;
    return out;
  }
  const cached = (layerOf) => (c, r) => {
    if (topoDirty) rebuildBends();
    return isOpen(c, r) ? layerOf()[r][c] ?? null : null;
  };
  const mergeAt = cached(() => mergeCache), bendAt = cached(() => bendCache), forkAt = cached(() => forkCache), rampAt = cached(() => rampCache);

  // ---------- machine processing ----------
  // ---------- shelves ----------
  // what shelf this machine would take a portion from to finish this item, if any
  function needShelf(m, it) {
    const cfg = m.cfg;
    if (!isFried(it)) return null;
    if (m.type === 'glazer' && GLAZES[cfg] && it.glaze !== cfg) return SHELF_OF.glazes[cfg] || null;
    if (m.type === 'filler' && FILLINGS[cfg] && !it.filling) return SHELF_OF.fillings[cfg] || null;
    if (m.type === 'topper' && TOPS[cfg] && !TOPS[cfg].random && it.tops.length < MAX_TOPS && !it.tops.includes(cfg)) return SHELF_OF.tops[cfg] || null;
    return null;
  }
  // a portion off any shelf of this kind (or, with `look`, whether there is one)
  function takeStock(id, look) {
    for (const [c, r] of cells) {
      const t = grid[r][c];
      if (!t || t.kind !== 'machine' || MACHINES[t.type].shelf !== id || !(t.stock >= 1)) continue;
      if (!look) t.stock--;
      return true;
    }
    return false;
  }
  function stockOf(id) {
    let n = 0, cap = 0;
    for (const [c, r] of cells) { const t = grid[r][c]; if (t && t.kind === 'machine' && MACHINES[t.type].shelf === id) { n += t.stock; cap += SHELF_CAP; } }
    return { n, cap };
  }
  // shelves come within reach as the stars come in, each with its helpers
  function checkShelves(quiet) {
    for (const sh of SHELVES) {
      if (shelvesReady.has(sh.id) || rep < sh.rep) continue;
      shelvesReady.add(sh.id);
      grant({ machines: [sh.type, ...sh.helpers] });
      if (!quiet) { on('sfx', 'level'); on('shelf', sh); }
    }
  }

  function machineOutput(m, it) {
    const cfg = m.cfg;
    it.passes = it.passes || { fry: 0, fill: 0, top: 0 };
    switch (m.type) {
      case 'press':
        if (it.stage === 'dough') it.stage = 'ring';
        break;
      case 'fryer':
        it.passes.fry++;
        if (it.stage === 'dough') it.stage = 'blob';
        else if (it.stage === 'ring') it.stage = 'donut';
        else if (it.passes.fry >= DOUBLE_PASS.fry.from) it.stage = DOUBLE_PASS.fry.stage;
        break;
      case 'glazer':
        if (isFried(it) && GLAZES[cfg] && it.glaze !== cfg) { it.glaze = cfg; cash -= GLAZES[cfg].cost; }
        break;
      case 'topper': {
        it.passes.top++;
        if (!isFried(it) || it.tops.length >= MAX_TOPS) break;
        let top = cfg;
        if (TOPS[top] && TOPS[top].random) {
          // a lucky dip only dips into what is on the shelves now
          const pool = unlocked.tops.filter((t) => !TOPS[t].random && !it.tops.includes(t) && (!SHELF_OF.tops[t] || takeStock(SHELF_OF.tops[t], true)));
          top = pool.length ? pool[Math.floor(rnd() * pool.length)] : null;
          if (top && SHELF_OF.tops[top]) takeStock(SHELF_OF.tops[top]);
        }
        if (top && TOPS[top] && !it.tops.includes(top)) { it.tops.push(top); cash -= TOPS[top].cost; }
        break;
      }
      case 'filler':
        it.passes.fill++;
        if (isFried(it) && !it.filling && FILLINGS[cfg]) {
          it.filling = cfg; cash -= FILLINGS[cfg].cost;
          if (cfg === 'mystery') {
            it.note = MYSTERIES[Math.floor(rnd() * MYSTERIES.length)];
            it.fillVal = 5 + Math.floor(rnd() * 80);
          }
        }
        break;
    }
    return it;
  }
  function machineAccept(m, it, travelDir, c, r) {
    const def = MACHINES[m.type];
    if (def.source || still(def)) return false;
    if (!def.omni && travelDir === (m.dir + 2) % 4) return false;   // came in through the front
    if (m.type === 'counter') { sell(it, c, r, true); m.anim = 0.5; return true; }
    if (m.type === 'bin') { binned++; m.anim = 0.4; return true; }
    if (m.inBuf) return false;
    m.inBuf = it;
    return true;
  }
  // a belt running off the floor through one of the hatch's slots sells
  function isHatch(c, r, travelDir) {
    if (travelDir !== hatch.d || isOpen(c, r)) return false;
    const pc = c - DX[travelDir], pr = r - DY[travelDir];
    return hatchSlots(hatch).some((t) => t.c === pc && t.r === pr);
  }
  function blockReason(c, r, travelDir) {
    if (isHatch(c, r, travelDir)) return 'busy';
    if (!isOpen(c, r)) return 'edge';
    const t = grid[r][c];
    if (!t) return 'dead';
    if (t.kind === 'belt') return t.dir === (travelDir + 2) % 4 ? 'wrongbelt' : t.lift && t.dir !== travelDir ? 'rampside' : 'busy';
    const def = MACHINES[t.type];
    if (def.module) return 'module';
    if (def.shelf) return 'shelf';
    if (def.source) return 'nointake';
    if (!def.omni && travelDir === (t.dir + 2) % 4) return 'wrongmachine';
    return 'busy';
  }
  // where on a belt something coming in this way starts: at the back edge from behind, or
  // onto a merge's curve; halfway along if it joins from the side of a plain belt or bend
  function entryOf(t, c, r, travelDir) {
    if (t.dir === travelDir) return 0;
    const m = mergeAt(c, r);
    return m && m.ins.includes(travelDir) ? 0 : 0.5;
  }
  // whether tryEnter would take something right now, without taking it
  function hasRoom(c, r, travelDir) {
    if (isHatch(c, r, travelDir)) return true;
    const t = at(c, r);
    if (!t) return false;
    if (t.kind === 'belt') {
      if (t.dir === (travelDir + 2) % 4 || (t.lift && t.dir !== travelDir)) return false;
      const entry = entryOf(t, c, r, travelDir);
      return !t.items.some((b) => Math.abs(b.p - entry) < SPACING);
    }
    const def = MACHINES[t.type];
    if (def.source || still(def) || (!def.omni && travelDir === (t.dir + 2) % 4)) return false;
    return !!def.sink || !t.inBuf;
  }
  function tryEnter(c, r, it, travelDir) {
    if (isHatch(c, r, travelDir)) { sell(it, c - DX[travelDir], r - DY[travelDir], false); return true; }
    const t = at(c, r);
    if (!t) return false;
    if (t.kind === 'belt') {
      if (t.dir === (travelDir + 2) % 4) return false;                // head on
      if (t.lift && t.dir !== travelDir) return false;                // a ramp's side
      const entry = entryOf(t, c, r, travelDir);
      for (const b of t.items) if (Math.abs(b.p - entry) < SPACING) return false;
      t.items.push(entry === 0 && t.dir !== travelDir ? { p: 0, it, stuck: 0, inn: travelDir } : { p: entry, it, stuck: 0 });
      return true;
    }
    return machineAccept(t, it, travelDir, c, r);
  }
  function stepMachine(m, c, r, dt) {
    const def = MACHINES[m.type];
    if (def.shelf) {
      // a portion back every SHELF_RESTOCK seconds, up to full
      if (m.stock >= SHELF_CAP) { m.t = 0; return; }
      m.t += dt;
      while (m.t >= SHELF_RESTOCK && m.stock < SHELF_CAP) { m.t -= SHELF_RESTOCK; m.stock++; }
      return;
    }
    if (def.module) return;
    runMachine(m, c, r, dt);
    if (!MACHINES[m.type].sink) tally(m, dt);
  }
  // How the last USE_WINDOW seconds went, as a moving average of three states: holding
  // something it cannot push out (backed up), making something (working), or neither
  // (waiting for input; a mixer waits when the money has run out).
  function tally(m, dt) {
    const u = m.use || (m.use = { work: 0, wait: 0, full: 0, seen: 0 });
    const now = m.outBuf ? 'full' : MACHINES[m.type].source ? (cash <= CASH_FLOOR ? 'wait' : 'work') : m.cur ? 'work' : 'wait';
    const k = Math.min(1, dt / USE_WINDOW);
    u.work += ((now === 'work') - u.work) * k;
    u.wait += ((now === 'wait') - u.wait) * k;
    u.full += ((now === 'full') - u.full) * k;
    u.seen = Math.min(USE_WINDOW, u.seen + dt);
  }
  function runMachine(m, c, r, dt) {
    const def = MACHINES[m.type];
    if (m.anim > 0) m.anim -= dt;
    if (def.sink) return;
    if (def.source) {
      if (m.outBuf) { pushOut(m, c, r, dt); return; }
      if (cash <= CASH_FLOOR) return;
      m.t += dt;
      if (m.t >= procTime(m)) { m.t = 0; m.outBuf = makeBatch(m.cfg); cash -= (BATCHES[m.cfg] || BATCHES.dough).cost; }
      if (m.outBuf) pushOut(m, c, r, dt);
      return;
    }
    if (m.cur) {
      m.t -= dt;
      if (m.t <= 0 && !m.outBuf) {
        // done, if the shelf it needs has a portion to give; otherwise it waits for one
        const need = needShelf(m, m.cur);
        if (need && !takeStock(need, true)) m.wants = need;
        else { m.wants = null; if (need) takeStock(need); m.outBuf = machineOutput(m, m.cur); m.cur = null; m.t = 0; }
      }
    }
    if (!m.cur && m.inBuf) { m.cur = m.inBuf; m.inBuf = null; m.t = procTime(m); }
    if (m.outBuf) pushOut(m, c, r, dt);
    else { m.stuck = 0; m.why = null; }
  }
  function pushOut(m, c, r, dt) {
    if (tryEnter(c + DX[m.dir], r + DY[m.dir], m.outBuf, m.dir)) { m.outBuf = null; m.stuck = 0; m.why = null; return; }
    m.why = blockReason(c + DX[m.dir], r + DY[m.dir], m.dir);
    m.stuck += dt;
  }
  // An up ramp is a longer belt: its items run on from p = 1 over the tiles it bridges, and
  // come down onto the down ramp at the far end, as if from behind.
  function stepBelt(b, c, r, dt) {
    if (!b.items.length) return;
    const pair = b.lift === 'up' ? rampAt(c, r) : null;
    const end = pair ? 1 + pair.gap : 1;
    const spd = BELT_SPEED * (bendAt(c, r) != null ? BEND_SLOW : 1);
    const fork = forkAt(c, r);
    b.items.sort((x, y) => y.p - x.p);
    for (let i = 0; i < b.items.length; i++) {
      const e = b.items[i];
      // as it comes onto a fork, each item takes the next way in turn that has room, and
      // waits at the edge if none has. Something merging in at the side carries straight on.
      let hold = false;
      if (fork && e.out == null) {
        const ways = fork.ways;
        if (e.p >= 0.5) e.out = fork.ahead ? b.dir : ways[0];
        else {
          b.rr = b.rr || 0;
          let k = 0;
          for (; k < ways.length; k++) {
            const d = ways[(b.rr + k) % ways.length];
            const crowded = b.items.some((x) => x !== e && x.out === d && x.p < SPACING);
            if (!crowded && hasRoom(c + DX[d], r + DY[d], d)) break;
          }
          if (k < ways.length) { e.out = ways[(b.rr + k) % ways.length]; b.rr = (b.rr + k + 1) % ways.length; }
          else hold = true;
        }
      }
      // queue behind the item in front on the same way; on a fork the ways part at once
      let cap = Infinity;
      for (let j = i - 1; j >= 0; j--) {
        const a = b.items[j];
        if (fork && a.out != null && e.out != null && a.out !== e.out) continue;
        cap = Math.min(cap, a.p - SPACING); break;
      }
      let np = hold ? e.p : Math.min(e.p + spd * dt, cap);
      const way = e.out != null ? e.out : b.dir;
      if (np >= end) {
        if (b.lift === 'up') {
          if (pair && tryEnter(pair.c, pair.r, e.it, b.dir)) { b.items.splice(i, 1); i--; continue; }
          e.why = pair ? 'busy' : 'noramp';
        } else {
          if (tryEnter(c + DX[way], r + DY[way], e.it, way)) { b.items.splice(i, 1); i--; continue; }
          e.why = blockReason(c + DX[way], r + DY[way], way);
        }
        np = end; e.stuck += dt;
      } else if (hold) { e.stuck += dt; e.why = 'busy'; }
      else { e.stuck = 0; e.why = null; }
      e.p = Math.max(e.p, Math.min(np, end));
    }
  }
  function simulate(dt) {
    if (topoDirty) rebuildBends();
    simTime += dt;
    for (const [c, r] of cells) {
      const t = grid[r][c];
      if (t && t.kind === 'machine') stepMachine(t, c, r, dt);
    }
    for (const [c, r] of cells) {
      const t = grid[r][c];
      if (t && t.kind === 'belt') stepBelt(t, c, r, dt);
    }
    // a regular at the counter, wanting their favourite
    if (level >= SPECIAL_FROM_LEVEL) {
      if (!special || special.until <= simTime) rollSpecial();
    }
    saleLog = saleLog.filter((t) => t > simTime - 60);
  }
  // Advance by `sec` seconds in fixed steps.
  function step(sec) {
    let remain = sec;
    while (remain > 1e-9) { const s = Math.min(remain, SIM_STEP); simulate(s); remain -= s; }
  }
  function rollSpecial() {
    const pool = RECIPES.filter((r) => recipeCraftable(r) && (!special || r.id !== special.id));
    if (!pool.length) { special = null; return; }
    const r = pool[Math.floor(rnd() * pool.length)];
    const fans = Object.keys(ANIMALS).filter((a) => ANIMALS[a].likes.includes(r.id));
    const who = fans.length ? fans[Math.floor(rnd() * fans.length)] : pick(Object.keys(ANIMALS));
    special = { id: r.id, until: simTime + SPECIAL_LENGTH, who, served: false };
    on('changed');
  }

  // ---------- selling ----------
  function sell(it, c, r, boxed) {
    const { total, recipe } = valueOf(it);
    cash += total; sold++;
    saleLog.push(simTime);
    if (recipe && !discovered.has(recipe.id)) { discovered.add(recipe.id); on('note', { text: `New recipe: ${recipe.name}!`, c, r, col: '#e0568a', life: 2.6 }); }
    for (const g of goals) {
      if (g.count >= g.n && !g.distinct) continue;
      if (goalMatch(g.filter, it, recipe)) { g.count++; if (recipe) g.kinds.add(recipe.id); }
    }
    let quip;
    const regular = recipe && special && special.id === recipe.id;
    if (it.stage === 'dough' || it.stage === 'ring') quip = pick(QUIPS.raw);
    else if (it.stage === 'charcoal') quip = pick(QUIPS.charcoal);
    else if (regular) quip = special.served ? 'Another! Double again!' : `${ANIMALS[special.who].name} tips a star!`;
    else if (recipe) quip = pick(QUIPS.recipe);
    else if (hasSilly(it)) quip = pick(QUIPS.silly);
    else if (it.stage === 'blob') quip = pick(QUIPS.blob);
    else if (it.glaze || it.tops.length || it.filling) quip = pick(QUIPS.nice);
    else quip = pick(QUIPS.plain);
    if (it.filling === 'mystery' && rnd() < 0.5) quip = `Is this ${it.note}?`;
    if (regular && !special.served) { special.served = true; rep++; checkShelves(); }
    on('sale', { c, r, total, quip, good: total >= VALUE.donut, boxed: !!boxed, recipe: recipe ? recipe.id : null, regular: !!regular, it });
    checkLevel();
    changed();
  }
  function goalMatch(f, it, recipe) {
    if (f.stage && it.stage !== f.stage) return false;
    if (f.glazed && !(it.stage === 'donut' && it.glaze)) return false;
    if (f.recipe && (!recipe || recipe.id !== f.recipe)) return false;
    if (f.named && !recipe) return false;
    if (f.silly && !(it.stage === 'donut' && it.tops.some((t) => TOPS[t].silly))) return false;
    if (f.filled && !(it.stage === 'donut' && it.filling)) return false;
    if (f.tops && !(it.stage === 'donut' && it.tops.length >= f.tops)) return false;
    if (f.worth && valueOf(it).total < f.worth) return false;
    return true;
  }
  function checkLevel() {
    if (!goals.length || !goals.every(goalDone)) return;
    const L = levelDef(level);
    cash += L.bonus;
    rep += REP_PER_ORDER;
    grant(L.unlock);
    checkShelves();
    level++;
    goals = makeGoals(level);
    if (level >= SPECIAL_FROM_LEVEL && !special) rollSpecial();
    on('sfx', 'level');
    on('level-up', L);
  }

  // ---------- the floor, and deliveries ----------
  // What a rectangle of new floor from (c0, r0) to (c1, r1) would be: the tiles that are not
  // floor yet, what they cost, and why it cannot be built if it cannot ('none', 'reserved'
  // for the shop's ground, 'apart' if it touches no floor, 'cash').
  function floorPlan(c0, r0, c1, r1) {
    const xa = Math.min(c0, c1), xb = Math.max(c0, c1), ya = Math.min(r0, r1), yb = Math.max(r0, r1);
    const tiles = [];
    for (let r = ya; r <= yb; r++) for (let c = xa; c <= xb; c++) if (inBounds(c, r) && !isOpen(c, r)) tiles.push({ c, r });
    const cost = tiles.length * FLOOR_COST;
    let why = null;
    const shop = new Set(shopTiles(hatch).map((t) => tileKey(t.c, t.r)));
    if (!tiles.length) why = 'none';
    else if (tiles.some((t) => shop.has(tileKey(t.c, t.r)))) why = 'reserved';
    else if (!tiles.some((t) => [0, 1, 2, 3].some((d) => isOpen(t.c + DX[d], t.r + DY[d])))) why = 'apart';
    else if (cash < cost) why = 'cash';
    return { tiles, cost, why };
  }
  function buildFloor(c0, r0, c1, r1) {
    const plan = floorPlan(c0, r0, c1, r1);
    const t = plan.tiles[0] || { c: c0, r: r0 };
    if (plan.why === 'none') return false;
    if (plan.why === 'reserved') return refuse('The shop stands there. Move the hatch first.', t.c, t.r);
    if (plan.why === 'apart') return refuse('New floor has to join on to the floor you have.', t.c, t.r);
    if (plan.why === 'cash') return refuse(`That much floor is ${(plan.cost / 100).toFixed(2)} pounds`, t.c, t.r);
    cash -= plan.cost;
    for (const x of plan.tiles) floor.add(tileKey(x.c, x.r));
    rebuildCells();
    on('sfx', 'place');
    on('floor', { tiles: plan.tiles });
    changed();
    return true;
  }
  // ---------- building ----------
  const canAfford = (cost) => cash >= cost;
  const refuse = (text, c, r) => { on('note', { text, c, r, col: '#b8483a' }); on('sfx', 'bad'); return false; };
  // pick a thing up and put it down somewhere else; two things swap places. True if it moved.
  function moveTile(from, to) {
    if (from.c === to.c && from.r === to.r) return false;
    if (!isOpen(from.c, from.r) || !isOpen(to.c, to.r)) return false;
    const a = grid[from.r][from.c];
    if (!a) return false;
    const b = grid[to.r][to.c];
    grid[from.r][from.c] = b || null;
    grid[to.r][to.c] = a;
    on('sfx', 'place');
    changed();
    return true;
  }
  function placeMachine(c, r, type, dir) {
    const def = MACHINES[type];
    if (!def || !unlocked.machines.includes(type)) return false;
    if (!isOpen(c, r)) return false;
    if (!canAfford(def.cost)) return refuse('Not enough cash', c, r);
    // DW-2: placing over an occupied tile removes what is there, refunded the same way a
    // take-back would be.
    if (grid[r][c]) removeTile(c, r, true);
    cash -= def.cost;
    grid[r][c] = newMachine(type, dir);
    if (def.shelf) {
      const sh = shelfDef(def.shelf), fresh2 = ['glazes', 'fillings', 'tops'].some((k) => (sh.unlock[k] || []).some((x) => !unlocked[k].includes(x)));
      grant(sh.unlock);
      if (fresh2) on('note', { text: `${def.name}: new things in the cupboard!`, c, r, col: '#e0568a', life: 2.6 });
    }
    on('sfx', 'place');
    changed();
    return true;
  }
  function placeBelt(c, r, dir, paint) {
    if (!isOpen(c, r)) return false;
    const t = grid[r][c];
    if (t && t.kind === 'belt' && !t.lift) { t.dir = dir; changed(); return true; }
    if (t) {
      // painting a run never swallows machines or ramps; an explicit click does, the same
      // replacement-and-refund as placing a machine over one
      if (paint) return false;
      if (!canAfford(BELT_COST)) return refuse('Not enough cash', c, r);
      removeTile(c, r, true);
    }
    if (!canAfford(BELT_COST)) return refuse('Not enough cash', c, r);
    cash -= BELT_COST;
    grid[r][c] = newBelt(dir);
    on('sfx', 'tick');
    changed();
    return true;
  }
  // which way a ramp put down here would go: down, if the nearest ramp behind it on this line
  // (close enough to bridge to) goes up; otherwise up
  function rampLiftAt(c, r, dir) {
    for (let k = 1; k <= BRIDGE_GAP + 1; k++) {
      const t = at(c - DX[dir] * k, r - DY[dir] * k);
      if (t && t.kind === 'belt' && t.lift && t.dir === dir) return t.lift === 'up' ? 'down' : 'up';
    }
    return 'up';
  }
  function placeRamp(c, r, dir) {
    if (!isOpen(c, r)) return false;
    if (!canAfford(RAMP_COST)) return refuse('Not enough cash', c, r);
    const lift = rampLiftAt(c, r, dir);
    if (grid[r][c]) removeTile(c, r, true);
    cash -= RAMP_COST;
    grid[r][c] = newRamp(dir, lift);
    on('sfx', 'place');
    changed();
    return true;
  }
  // `replacing` when something else is going straight down in its place; otherwise a corner
  // that turned towards this tile and now turns into nothing straightens back out along the
  // line it was on, since a drag round a corner turns the tile at the corner
  function removeTile(c, r, replacing) {
    const t = at(c, r);
    if (!t) return;
    const refund = refundOf(t);
    cash += refund;
    grid[r][c] = null;
    if (!replacing) {
      for (let d = 0; d < 4; d++) {
        const nc = c - DX[d], nr = r - DY[d];
        const n = at(nc, nr);
        if (!n || n.kind !== 'belt' || n.dir !== d) continue;
        const sh = shapeOf(nc, nr, n);
        if (sh.bend != null) n.dir = sh.bend;
      }
    }
    on('sfx', 'tick');
    if (refund > 0) on('refund', { c, r, amount: refund });
    changed();
  }
  function rotate(c, r) {
    const t = at(c, r);
    if (!t || (t.kind === 'machine' && (MACHINES[t.type].sink || still(MACHINES[t.type])))) return;
    t.dir = (t.dir + 1) % 4;
    changed();
  }
  function setCfg(c, r, cfg) {
    const t = at(c, r);
    if (!t || t.kind !== 'machine') return;
    t.cfg = cfg;
    on('sfx', 'tick');
    changed();
  }

  // what, if anything, is genuinely stuck on this tile
  function tileStuck(c, r) {
    const t = at(c, r);
    if (!t) return null;
    if (t.kind === 'belt') {
      for (const e of t.items) if (e.stuck > STUCK_AFTER && HARD_BLOCK[e.why]) return e.why;
      return null;
    }
    if (t.stuck > STUCK_AFTER && HARD_BLOCK[t.why]) return t.why;
    return null;
  }
  // A machine's shares of its recent time, adding to 1 (null until it has run a while).
  function usage(c, r) {
    const t = at(c, r);
    if (!t || t.kind !== 'machine' || !t.use || t.use.seen < 5) return null;
    const u = t.use, sum = u.work + u.wait + u.full;
    if (sum <= 0) return null;
    return { work: u.work / sum, wait: u.wait / sum, full: u.full / sum, seen: u.seen };
  }
  // The machine holding the line up: the busiest machine on the line if it is flat out
  // (never short of input, never backed up, so nothing gets past it faster), otherwise a
  // flat-out mixer while something after it sits waiting. Null when nothing is: a line
  // run into a wall has nothing working, so it is stuck, not slow.
  function slowest() {
    let mid = null, src = null, starved = false;
    for (const [c, r] of cells) {
      const u = usage(c, r);
      if (!u || u.seen < 10) continue;
      const source = !!MACHINES[grid[r][c].type].source;
      if (!source && u.wait >= SLOWEST_STARVED) starved = true;
      const best = source ? src : mid;
      if (!best || u.work > best.work) { if (source) src = { c, r, work: u.work }; else mid = { c, r, work: u.work }; }
    }
    if (mid && mid.work >= SLOWEST_BUSY) return mid;
    if (src && src.work >= SLOWEST_BUSY && starved) return src;
    return null;
  }
  function countMachines(type) {
    let n = 0;
    for (const [c, r] of cells) {
      const t = grid[r][c];
      if (t && t.kind === 'machine' && t.type === type) n++;
    }
    return n;
  }
  // every built tile, for the view: { c, r, t }
  function tiles() {
    const out = [];
    for (const [c, r] of cells) if (grid[r][c]) out.push({ c, r, t: grid[r][c] });
    return out;
  }

  // ---------- save / load ----------
  function serialize() {
    const list = [];
    for (const [c, r] of cells) {
      const t = grid[r][c];
      if (!t) continue;
      if (t.kind === 'belt') list.push(t.lift ? { c, r, k: 'b', d: t.dir, l: t.lift } : { c, r, k: 'b', d: t.dir });
      else list.push({ c, r, k: 'm', t: t.type, d: t.dir, cfg: t.cfg });
    }
    return {
      v: 3, tiles: list, hatch: { c: hatch.c, r: hatch.r, d: hatch.d }, cash, level, sold, binned, simTime, rep,
      floor: cells.filter(([c, r]) => !(c >= 0 && c < COLS && r >= 0 && r < ROWS)),
      goals: goals.map((g) => ({ count: g.count, kinds: [...g.kinds] })),
      discovered: [...discovered], unlocked, special,
    };
  }
  function restore(s) {
    fresh();
    cash = s.cash; level = Math.max(0, s.level | 0); sold = s.sold || 0; binned = s.binned || 0; simTime = s.simTime || 0;
    discovered = new Set(s.discovered || []);
    unlocked = s.unlocked || unlocked;
    for (const k of ['machines', 'glazes', 'tops', 'fillings']) if (!unlocked[k]) unlocked[k] = [];
    if (!unlocked.batches) unlocked.batches = ['dough'];
    unlocked.machines = unlocked.machines.map((m) => (m === 'hopper' ? 'mixer' : m));
    unlocked.machines = unlocked.machines.filter((m) => MACHINES[m]);
    if (!unlocked.machines.includes('mixer')) unlocked.machines.push('mixer');
    // Before 2026-12-03 (no `v`) past the thirteenth order came endless standing orders;
    // those saves pick up at the first order that wants a room, with stars for what they did.
    const old = !s.v;
    let resetGoals = false;
    if (old && level >= 13) { level = 13; resetGoals = true; }
    level = Math.min(level, LEVELS.length);
    rep = s.rep != null ? s.rep : level * REP_PER_ORDER;
    // the floor: the kitchen, what was built, and the rooms a save from their day had open
    for (const [c, r] of s.floor || []) if (inBounds(c, r)) floor.add(tileKey(c, r));
    for (const id of s.rooms || []) {
      const m = OLD_ROOMS[id];
      if (m) for (let r = m.r0; r < m.r0 + m.h; r++) for (let c = m.c0; c < m.c0 + m.w; c++) floor.add(tileKey(c, r));
    }
    rebuildCells();
    // the hatch: { c, r, d } now; before, a kitchen wall and a row or column (or a bare row)
    const hs = s.hatch;
    const kitchenWall = (wall, at0) => {
      const a = Math.max(0, Math.min((wall === 'bottom' ? COLS : ROWS) - HATCH_SPAN, at0 | 0));
      return wall === 'left' ? { c: 0, r: a, d: 2 } : wall === 'bottom' ? { c: a, r: ROWS - 1, d: 1 } : { c: COLS - 1, r: a, d: 0 };
    };
    if (typeof hs === 'number') hatch = kitchenWall('right', hs);
    else if (hs && hs.d != null) hatch = { c: hs.c | 0, r: hs.r | 0, d: hs.d | 0 };
    else if (hs && hs.wall) hatch = kitchenWall(hs.wall, hs.at);
    if (!hatchOk(hatch)) hatch = hatchOk(DEFAULT_HATCH) ? { ...DEFAULT_HATCH } : (hatchSpots()[0] || { ...DEFAULT_HATCH });
    // and everything the levels already passed and the stars brought, in case an unlock has
    // moved since this was saved (the crown did, or The Wedding could never be done)
    for (let i = 0; i < level; i++) grant(levelDef(i).unlock);
    checkShelves(true);
    special = s.special || null;
    if (special && !special.who) {
      const fans = Object.keys(ANIMALS).filter((a) => ANIMALS[a].likes.includes(special.id));
      special.who = fans[0] || 'badger';
    }
    goals = makeGoals(level);
    if (!resetGoals) (s.goals || []).forEach((g, i) => { if (goals[i]) { goals[i].count = g.count; goals[i].kinds = new Set(g.kinds || []); } });
    for (const t of s.tiles || []) {
      if (!isOpen(t.c, t.r)) continue;
      if (t.k === 'b') { grid[t.r][t.c] = t.l ? newRamp(t.d, t.l) : newBelt(t.d); continue; }
      const type = t.t === 'hopper' ? 'mixer' : t.t;
      // splitters and joiners went on 2026-10-08: belts fork and merge on their own now,
      // so each becomes a belt facing the same way, with half its price back
      if (type === 'splitter' || type === 'joiner') { grid[t.r][t.c] = newBelt(t.d); cash += 250 - BELT_COST; continue; }
      if (!MACHINES[type]) continue;
      const m = newMachine(type, t.d);
      if (t.cfg && MACHINES[type].cfgKind) m.cfg = t.cfg;
      // tune-ups went on 2026-12-03, for modules: what they cost comes back in full
      if (t.lvl) cash += tuneUpsSpent(type, t.lvl);
      grid[t.r][t.c] = m;
    }
    topoDirty = true;
  }

  fresh();
  let loaded = false;
  if (saved) { try { restore(saved); loaded = true; } catch (e) { fresh(); } }

  return {
    get grid() { return grid; }, get cash() { return cash; }, set cash(v) { cash = v; },
    get level() { return level; }, get goals() { return goals; }, get sold() { return sold; }, get binned() { return binned; },
    get discovered() { return discovered; }, get unlocked() { return unlocked; }, get special() { return special; },
    get simTime() { return simTime; }, get perMinute() { return saleLog.length; }, loaded,
    get rep() { return rep; }, set rep(v) { rep = v; checkShelves(); }, get shelvesReady() { return shelvesReady; }, stockOf,
    get floorSize() { return floor.size; },
    get hatch() { return { wall: HATCH_WALLS[hatch.d], at: hatchAt(hatch), c: hatch.c, r: hatch.r, d: hatch.d }; },
    // put the hatch on a wall ('right', 'bottom', 'left' or 'top') at a row or column, or as
    // near as it can be: the outermost edge of the floor facing that way
    moveHatch(wall, at) {
      if (typeof wall === 'number') { at = wall; wall = HATCH_WALLS[hatch.d]; }
      const d = HATCH_WALLS.indexOf(wall);
      if (d < 0) return false;
      const next = hatchOnWall(d, at);
      if (!next || sameHatch(next, hatch)) return false;
      hatch = next; changed(); return true;
    },
    // put it exactly here, if it can stand here
    placeHatch(h) {
      if (!h || !hatchOk(h) || sameHatch(h, hatch)) return false;
      hatch = { c: h.c, r: h.r, d: h.d }; changed(); return true;
    },
    hatchNear, hatchOk, floorPlan, buildFloor,
    setLevel(i) { level = i; goals = makeGoals(level); on('changed'); },
    fresh() { fresh(); on('changed'); },
    simulate, step, valueOf, recipeCraftable, sell,
    placeMachine, placeBelt, placeRamp, rampLiftAt, removeTile, moveTile, rotate, setCfg,
    isOpen, at, tiles, get cells() { return cells; },
    canAfford, bendAt, forkAt, mergeAt, rampAt, shapeIf, shapesAround, tileStuck, usage, slowest, countMachines, newMachine, isHatch,
    serialize, restore,
    state: () => ({ cash, level, sold, goals, unlocked, discovered, special, rep, floor: floor.size, shelves: [...shelvesReady] }),
  };
}
