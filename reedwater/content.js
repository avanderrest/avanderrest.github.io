/* Reedwater: the things in the world, as data. What every item is worth, what the campfire
   and the workbench make, what the laptop can order, what each build costs, the litter and
   the creatures out on the lake, and the words the hikers leave. No page access; sim.js,
   view.js and the tests all read it.

   Item keys are plain words. A cooked or crafted thing made while Isla is Inspired is
   "fine" and carries a trailing '*' on its key ('jam*'); base() strips it. */

// ---------- the world ----------
export const W = 160, H = 146;                  // the map, in one-unit cells; the lake runs across it
export const SEC_PER_HOUR = 24;                 // real seconds to a game hour: a waking day is about seven minutes
export const SLEEP_WARP = 14;                   // how much faster the night runs while Isla sleeps
export const WAKE = 6, DARK = 20.5, LIGHT = 5.5;
export const START = { money: 40, hour: 8 };

// ---------- items ----------
// v: what it is worth at the stall; tags group them for recipes; food: what eating it does
export const ITEMS = {
  stick: { n: 'Sticks', i: '🥢', v: 1, tags: ['raw'] },
  wood: { n: 'Wood', i: '🪵', v: 3, tags: ['raw'] },
  stone: { n: 'Stone', i: '🪨', v: 1, tags: ['raw'] },
  reed: { n: 'Reeds', i: '🎋', v: 1, tags: ['raw'] },
  blackberry: { n: 'Blackberries', i: '🫐', v: 2, tags: ['forage', 'berry', 'fruit'], food: { hunger: 4 } },
  raspberry: { n: 'Raspberries', i: '🍒', v: 2, tags: ['forage', 'berry', 'fruit'], food: { hunger: 4 } },
  apple: { n: 'Apples', i: '🍎', v: 2, tags: ['forage', 'fruit'], food: { hunger: 7 } },
  hazelnut: { n: 'Hazelnuts', i: '🌰', v: 2, tags: ['forage'], food: { hunger: 5 } },
  mushroom: { n: 'Chanterelles', i: '🍄', v: 4, tags: ['forage'] },
  garlic: { n: 'Wild garlic', i: '🧄', v: 2, tags: ['forage', 'herb'] },
  mint: { n: 'Water mint', i: '🌱', v: 2, tags: ['forage', 'herb'] },
  flower: { n: 'Wildflowers', i: '🌼', v: 2, tags: ['forage', 'flower'] },
  orchid: { n: 'Island orchid', i: '🪷', v: 9, tags: ['forage', 'flower'] },
  lily: { n: 'Water lily', i: '🌸', v: 5, tags: ['forage', 'flower'] },
  perch: { n: 'Perch', i: '🐟', v: 5, tags: ['fish'] },
  roach: { n: 'Roach', i: '🐟', v: 4, tags: ['fish'] },
  trout: { n: 'Trout', i: '🐟', v: 9, tags: ['fish'] },
  pike: { n: 'Pike', i: '🐊', v: 14, tags: ['fish', 'big'] },
  carp: { n: 'Golden carp', i: '🐠', v: 24, tags: ['fish', 'big'] },
  carrot: { n: 'Carrots', i: '🥕', v: 3, tags: ['crop', 'veg'], food: { hunger: 6 } },
  lettuce: { n: 'Lettuce', i: '🥬', v: 3, tags: ['crop', 'veg'], food: { hunger: 5 } },
  potato: { n: 'Potatoes', i: '🥔', v: 3, tags: ['crop', 'veg'] },
  tomato: { n: 'Tomatoes', i: '🍅', v: 4, tags: ['crop', 'veg', 'fruit'], food: { hunger: 6 } },
  pumpkin: { n: 'Pumpkin', i: '🎃', v: 12, tags: ['crop', 'veg'] },
  strawberry: { n: 'Strawberries', i: '🍓', v: 4, tags: ['crop', 'berry', 'fruit'], food: { hunger: 5 } },
  egg: { n: 'Eggs', i: '🥚', v: 3, tags: ['egg'] },
  granola: { n: 'Granola bar', i: '🍫', v: 2, tags: ['supply'], food: { hunger: 16 } },
  feed: { n: 'Chicken feed', i: '🌽', v: 1, tags: ['supply'] },
  nails: { n: 'Nails', i: '🔩', v: 1, tags: ['supply'] },
  glass: { n: 'Glass pane', i: '🪟', v: 6, tags: ['supply'] },
  jar: { n: 'Jam jar', i: '🫙', v: 1, tags: ['supply'] },
  flour: { n: 'Flour', i: '🥡', v: 1, tags: ['supply'] },
  tarp: { n: 'Tarp', i: '⛺', v: 8, tags: ['supply'] },
  rope: { n: 'Rope', i: '🪢', v: 2, tags: ['supply', 'salvage'] },
  // salvage: what the litter fished out of the lake turns into
  bottle: { n: 'Old bottles', i: '🍾', v: 0, tags: ['salvage'] },
  scrap: { n: 'Scrap metal', i: '🥫', v: 0, tags: ['salvage'] },
  tyre: { n: 'Old tyre', i: '🛞', v: 0, tags: ['salvage'] },
  // cooked
  grilledFish: { n: 'Grilled fish', i: '🍢', v: 11, tags: ['cooked'], food: { hunger: 36, fun: 3 } },
  roastMushrooms: { n: 'Roast chanterelles', i: '🍳', v: 12, tags: ['cooked'], food: { hunger: 24, fun: 4 } },
  tea: { n: 'Mint tea', i: '🍵', v: 6, tags: ['cooked'], food: { hunger: 4, fun: 6, comfort: 12 } },
  jam: { n: 'Berry jam', i: '🍯', v: 16, tags: ['cooked'], food: { hunger: 12, fun: 8 } },
  salad: { n: 'Garden salad', i: '🥗', v: 12, tags: ['cooked'], food: { hunger: 28, fun: 3 } },
  garlicPotatoes: { n: 'Garlic potatoes', i: '🥘', v: 13, tags: ['cooked'], food: { hunger: 44, fun: 4 } },
  omelette: { n: 'Herb omelette', i: '🥚', v: 12, tags: ['cooked'], food: { hunger: 38, fun: 4 } },
  vegStew: { n: 'Veg stew', i: '🥣', v: 16, tags: ['cooked'], food: { hunger: 50, comfort: 6 } },
  fishStew: { n: 'Fish stew', i: '🍲', v: 22, tags: ['cooked'], food: { hunger: 60, comfort: 8, fun: 4 } },
  crumble: { n: 'Apple crumble', i: '🥧', v: 26, tags: ['cooked', 'baked'], food: { hunger: 40, fun: 12 } },
  pumpkinPie: { n: 'Pumpkin pie', i: '🥧', v: 34, tags: ['cooked', 'baked'], food: { hunger: 45, fun: 14 } },
  // crafted
  bouquet: { n: 'Bouquet', i: '💐', v: 12, tags: ['crafted'] },
  basket: { n: 'Reed basket', i: '🧺', v: 16, tags: ['crafted'] },
  spoon: { n: 'Carved spoon', i: '🥄', v: 10, tags: ['crafted'] },
  chime: { n: 'Driftwood chime', i: '🎐', v: 18, tags: ['crafted'] },
  birdhouse: { n: 'Bird house', i: '🐦', v: 24, tags: ['crafted'] },
  bottleLamp: { n: 'Bottle lantern', i: '🏮', v: 15, tags: ['crafted'] },
};
export const base = (k) => (k && k.endsWith('*') ? k.slice(0, -1) : k);
export const isFine = (k) => !!k && k.endsWith('*');
export const item = (k) => ITEMS[base(k)] || null;
export const FINE = 1.3;                        // a fine thing is worth this much more
export const valueOf = (k) => { const it = item(k); return it ? it.v * (isFine(k) ? FINE : 1) : 0; };
export const hasTag = (k, t) => { const it = item(k); return !!it && it.tags.includes(t); };

// ---------- crops ----------
// days: watered days to ripen; yield: what a ripe bed gives; regrow: days to ripen again after
// a pick (the bed keeps the plant); seed: the packet's price on the laptop
export const CROPS = {
  carrot: { days: 3, yield: 4, seed: 2 },
  lettuce: { days: 3, yield: 3, seed: 2 },
  potato: { days: 4, yield: 5, seed: 3 },
  tomato: { days: 5, yield: 3, regrow: 2, seed: 4 },
  strawberry: { days: 4, yield: 3, regrow: 2, seed: 4 },
  pumpkin: { days: 7, yield: 2, seed: 6 },
};
export const CROP_KEYS = Object.keys(CROPS);

// ---------- wild plants ----------
// what grows where, what picking gives, and how many days until it is ready again
export const WILD = {
  blackberry: { n: 'Bramble', gives: 'blackberry', amt: [3, 5], regrow: 3, solid: true },
  raspberry: { n: 'Raspberry canes', gives: 'raspberry', amt: [3, 4], regrow: 3, solid: true },
  hazel: { n: 'Hazel bush', gives: 'hazelnut', amt: [2, 4], regrow: 4, solid: true },
  garlic: { n: 'Wild garlic', gives: 'garlic', amt: [1, 2], regrow: 2 },
  mint: { n: 'Water mint', gives: 'mint', amt: [1, 2], regrow: 2 },
  flower: { n: 'Wildflowers', gives: 'flower', amt: [2, 3], regrow: 2 },
  orchid: { n: 'Island orchid', gives: 'orchid', amt: [1, 1], regrow: 3 },
  reeds: { n: 'Reeds', gives: 'reed', amt: [3, 4], regrow: 2 },
  lily: { n: 'Water lily', gives: 'lily', amt: [1, 1], regrow: 3, water: true },
};

// ---------- the campfire and the kitchen ----------
// in: items or '#tag' (any one item with that tag, the cheapest first); at: 'fire' (the
// campfire or the kitchen stove) or 'oven' (the kitchen only)
export const RECIPES = {
  grilledFish: { in: { '#fish': 1 }, at: 'fire' },
  roastMushrooms: { in: { mushroom: 2 }, at: 'fire' },
  tea: { in: { mint: 1 }, at: 'fire' },
  jam: { in: { '#berry': 4, jar: 1 }, at: 'fire' },
  salad: { in: { lettuce: 1, tomato: 1 }, at: 'fire' },
  garlicPotatoes: { in: { potato: 2, garlic: 1 }, at: 'fire' },
  omelette: { in: { egg: 2, '#herb': 1 }, at: 'fire' },
  vegStew: { in: { '#veg': 3 }, at: 'fire' },
  fishStew: { in: { '#fish': 1, potato: 1, garlic: 1 }, at: 'fire' },
  crumble: { in: { apple: 3, flour: 1 }, at: 'oven' },
  pumpkinPie: { in: { pumpkin: 1, egg: 1, flour: 1 }, at: 'oven' },
};
// the workbench (a bouquet can be tied anywhere)
export const CRAFTS = {
  bouquet: { in: { '#flower': 3 }, anywhere: true },
  basket: { in: { reed: 4 } },
  spoon: { in: { wood: 1 } },
  chime: { in: { wood: 1, stone: 3 } },
  birdhouse: { in: { wood: 2, nails: 2 } },
  bottleLamp: { in: { bottle: 1, scrap: 1 } },
  // salvage made good: what the lake gives back saves a trip to the laptop
  nails: { in: { scrap: 2 }, makes: 8 },
  glass: { in: { bottle: 4 }, makes: 1 },
  rope: { in: { reed: 6 }, makes: 2 },
};

// ---------- the laptop ----------
// what can be ordered: price for a pack of n; tool: a thing Isla keeps (no stack); needs: a
// build that must stand first. A parcel comes to the mailbox by the path three hours later.
export const SHOP = [
  { k: 'carrotSeed', n: 'Carrot seeds', i: '🥕', price: 2, tab: 'seeds' },
  { k: 'lettuceSeed', n: 'Lettuce seeds', i: '🥬', price: 2, tab: 'seeds' },
  { k: 'potatoSeed', n: 'Seed potatoes', i: '🥔', price: 3, tab: 'seeds' },
  { k: 'tomatoSeed', n: 'Tomato seedling', i: '🍅', price: 4, tab: 'seeds' },
  { k: 'strawberrySeed', n: 'Strawberry runner', i: '🍓', price: 4, tab: 'seeds' },
  { k: 'pumpkinSeed', n: 'Pumpkin seeds', i: '🎃', price: 6, tab: 'seeds' },
  { k: 'nails', n: 'Nails ×10', i: '🔩', price: 6, n10: 10, tab: 'supplies' },
  { k: 'glass', n: 'Glass pane', i: '🪟', price: 8, tab: 'supplies' },
  { k: 'jar', n: 'Jam jars ×3', i: '🫙', price: 3, n10: 3, tab: 'supplies' },
  { k: 'flour', n: 'Flour ×3', i: '🥡', price: 4, n10: 3, tab: 'supplies' },
  { k: 'feed', n: 'Chicken feed ×6', i: '🌽', price: 4, n10: 6, tab: 'supplies' },
  { k: 'tarp', n: 'Tarp', i: '⛺', price: 12, tab: 'supplies' },
  { k: 'rope', n: 'Rope ×2', i: '🪢', price: 4, n10: 2, tab: 'supplies' },
  { k: 'axe', n: 'Axe', i: '🪓', price: 22, tool: true, tab: 'tools' },
  { k: 'pick', n: 'Pickaxe', i: '⛏️', price: 26, tool: true, tab: 'tools' },
  { k: 'goodRod', n: 'Carbon rod', i: '🎣', price: 30, tool: true, tab: 'tools' },
  { k: 'hen', n: 'Hen', i: '🐔', price: 18, needs: 'coop', tab: 'tools' },
  { k: 'rug', n: 'Rag rug', i: '🟫', price: 14, decor: true, tab: 'home' },
  { k: 'plant', n: 'Fiddle-leaf fig', i: '🪴', price: 12, decor: true, tab: 'home' },
  { k: 'lamp', n: 'Brass lamp', i: '💡', price: 18, decor: true, tab: 'home' },
  { k: 'armchair', n: 'Corduroy armchair', i: '🛋️', price: 40, decor: true, tab: 'home' },
  { k: 'shelf', n: 'Record shelf', i: '📚', price: 32, decor: true, tab: 'home' },
  { k: 'turntable', n: 'Turntable', i: '🎶', price: 55, decor: true, tab: 'home' },
];
export const SHOP_BY = Object.fromEntries(SHOP.map((s) => [s.k, s]));
export const SEED_OF = Object.fromEntries(CROP_KEYS.map((c) => [c + 'Seed', c]));
for (const [k, c] of Object.entries(SEED_OF)) ITEMS[k] = { n: SHOP_BY[k].n, i: SHOP_BY[k].i, v: Math.max(1, CROPS[c].seed - 1), tags: ['seed'] };
export const DELIVERY_HOURS = 3;

// ---------- building ----------
// cost: items (from the pack) and $; hours: work to raise it (0: done at once); at: 'free'
// (placed where you like), 'plot' (the house plot, in order), 'shore' (sticks out into the
// lake), 'dock' (beside the dock), 'path' (beside the dirt path); size: cells w x d
export const BUILDS = {
  campfire: { n: 'Campfire', i: '🔥', cost: { stone: 5, stick: 3 }, hours: 0, at: 'free', size: [1, 1], tier: 0 },
  seat: { n: 'Log seat', i: '🪑', cost: { wood: 2 }, hours: 0, at: 'free', size: [2, 1], tier: 0 },
  bed: { n: 'Garden bed', i: '🌱', cost: { stick: 4, stone: 2 }, hours: 0, at: 'free', size: [2, 2], tier: 0 },
  stall: { n: 'Honesty stall', i: '🪧', cost: { wood: 4, stick: 4 }, hours: 1, at: 'path', size: [2, 1], tier: 0, one: true },
  workbench: { n: 'Workbench', i: '🪚', cost: { wood: 4, stone: 2 }, hours: 0, at: 'free', size: [2, 1], tier: 0, one: true },
  hammock: { n: 'Hammock', i: '🌴', cost: { wood: 3, rope: 3 }, hours: 1, at: 'free', size: [3, 1], tier: 1, one: true },
  swing: { n: 'Tyre swing', i: '🛞', cost: { tyre: 1, rope: 2, wood: 2 }, hours: 1, at: 'free', size: [2, 2], tier: 1, one: true },
  coop: { n: 'Chicken coop', i: '🐔', cost: { wood: 8, nails: 6 }, hours: 2, at: 'free', size: [3, 3], tier: 1, one: true },
  dock: { n: 'Dock', i: '🛶', cost: { wood: 10, nails: 8 }, hours: 3, at: 'shore', size: [2, 6], tier: 1, one: true },
  boat: { n: 'Rowing boat', i: '🚣', cost: { wood: 14, nails: 10, $: 30 }, hours: 5, at: 'dock', tier: 2, one: true, needs: 'dock' },
  frame: { n: 'Cabin frame', i: '🏗️', cost: { wood: 12, stone: 8, nails: 10 }, hours: 4, at: 'plot', tier: 1, one: true },
  cabin: { n: 'Cabin', i: '🏡', cost: { wood: 16, glass: 2, nails: 14, $: 30 }, hours: 5, at: 'plot', tier: 2, one: true, needs: 'frame' },
  porch: { n: 'Porch', i: '🪵', cost: { wood: 10, nails: 8 }, hours: 3, at: 'plot', tier: 3, one: true, needs: 'cabin' },
  kitchen: { n: 'Kitchen', i: '🍳', cost: { wood: 12, stone: 8, nails: 10, $: 60 }, hours: 4, at: 'plot', tier: 3, one: true, needs: 'cabin' },
  bathroom: { n: 'Bathroom', i: '🚿', cost: { wood: 10, stone: 6, nails: 10, $: 90 }, hours: 4, at: 'plot', tier: 3, one: true, needs: 'cabin' },
  bedroom: { n: 'Bedroom', i: '🛏️', cost: { wood: 14, nails: 12, glass: 2, $: 70 }, hours: 4, at: 'plot', tier: 3, one: true, needs: 'cabin' },
  loft: { n: 'Loft studio', i: '📡', cost: { wood: 16, nails: 14, glass: 3, $: 120 }, hours: 5, at: 'plot', tier: 3, one: true, needs: 'cabin' },
};
export const BUILD_KEYS = Object.keys(BUILDS);
export const HOUSE_PARTS = ['frame', 'cabin', 'porch', 'kitchen', 'bathroom', 'bedroom', 'loft'];
// where each house part stands, in cells from the plot's corner (x, z, w, d); the frame and
// cabin share one footprint; the porch is a deck you can stand on; the loft sits on the roof
export const HOUSE_SLOTS = {
  frame: [0, 0, 6, 5], cabin: [0, 0, 6, 5], porch: [0, 5, 6, 2], kitchen: [6, 0, 4, 5],
  bathroom: [-3, 0, 3, 3], bedroom: [0, -4, 6, 4], loft: [0, 0, 6, 5],
};
export const HOUSE_DOOR = { x: 3, z: 5 };     // the front door, in plot cells (in front of the cabin)

// ---------- needs ----------
export const NEEDS = ['hunger', 'energy', 'hygiene', 'fun', 'social', 'comfort'];
export const NEED_INFO = {
  hunger: { n: 'Hunger', i: '🍽️', awake: 4.2, asleep: 1.4, w: 1.3 },
  energy: { n: 'Energy', i: '⚡', awake: 4.8, asleep: 0, w: 1.3 },
  hygiene: { n: 'Hygiene', i: '🫧', awake: 2.6, asleep: 0.8, w: 1 },
  fun: { n: 'Fun', i: '🎈', awake: 3.4, asleep: 0, w: 1 },
  social: { n: 'Social', i: '💬', awake: 2.4, asleep: 0.4, w: 1 },
  comfort: { n: 'Comfort', i: '🛋️', awake: 2.8, asleep: 0, w: 1 },
};
export const MOODLETS = {
  ateWell: { n: 'Ate a proper meal', v: 8, h: 6 },
  lovelyView: { n: 'Lovely view of the lake', v: 6, h: 4 },
  realBed: { n: 'Slept in a real bed', v: 7, h: 10 },
  stiff: { n: 'Stiff from the tent', v: -4, h: 4 },
  swim: { n: 'Fresh from a wild swim', v: 7, h: 4 },
  helped: { n: 'Helped a little one home', v: 6, h: 5 },
  sketched: { n: 'Filled a page of the sketchbook', v: 5, h: 4 },
  tidy: { n: 'The lake looks cleaner', v: 3, h: 3 },
  far: { n: 'Found somewhere new', v: 6, h: 5 },
  chat: { n: 'Had a good chat', v: 5, h: 4 },
  bigOne: { n: 'Caught a big one!', v: 7, h: 3 },
  note: { n: 'Someone left a kind note', v: 5, h: 5 },
  home: { n: 'Home, sweet home', v: 12, h: 30 },
  passedOut: { n: 'Nodded off in the dirt', v: -10, h: 8 },
  rain: { n: 'Soggy', v: -3, h: 1 },
  stinky: { n: 'A bit whiffy', v: -6, h: 1 },
  lonely: { n: 'Lonely', v: -6, h: 1 },
  sore: { n: 'Sore back', v: -5, h: 1 },
  starving: { n: 'Starving', v: -8, h: 1 },
  music: { n: 'Lost in the music', v: 5, h: 3 },
  calledHome: { n: 'Called home', v: 6, h: 6 },
  hens: { n: 'The hens are sweet', v: 4, h: 4 },
};

// ---------- people on the path ----------
export const HIKER_NAMES = ['Juniper', 'Marco', 'Priya', 'Dale', 'Odette', 'Kofi', 'Rosa', 'Theo', 'Hana', 'Bea',
  'Luis', 'Maeve', 'Sam', 'Ingrid', 'Femi', 'Ollie', 'Wren', 'Yusuf', 'Clara', 'Ravi', 'Nell', 'Arlo', 'Mina', 'Gus'];
export const NOTES = [
  'Best jam I have had all summer. Thank you!',
  'Left a bit extra, buy yourself something nice.',
  'My kid will not stop talking about your stall.',
  'Honesty boxes give me hope. Keep going!',
  'Took two, paid for three. You earned it.',
  'Your cabin is looking great!',
  'Saw you swimming at dawn. Brave!',
  'Thank you for clearing the bottles out of the lake.',
  'Sorry, only had coins. It was delicious.',
  'This is the highlight of my hike.',
  'We will come back next weekend!',
  'Drew you a little duck. 🦆',
  'Smells amazing round here.',
];
export const CHATS = [
  'Lovely spot you have here.', 'Is that a sketchbook? Can I see?', 'How long have you been out here?', 'You swim in that? It must be freezing!',
  'The lake looks so still today.', 'Any bites this morning?', 'I would trade my desk for this in a heartbeat.',
  'Heard there are golden carp out by the island.', 'My grandad built a cabin like that once.',
  'Someone says there is an old boathouse on the far shore.', 'Saw a duck with only half her ducklings this morning.',
  'Wi-fi out here? Only on the big rock, right?', 'Your hens look very content.',
];
export const HIKER_COLS = ['#d0643f', '#3f7fd0', '#5aa15a', '#c9a13a', '#8f5bb8', '#e48aa0', '#2f8f8a', '#7a6d5c', '#e07a2f'];
export const SKIN = ['#f1c8a0', '#e2a77f', '#c68b62', '#9a6646', '#6e4a33', '#f5d6bb'];
export const HAIR = ['#2b2320', '#5a3a25', '#a0673a', '#d8b46a', '#8a8a8a', '#c4472f', '#1d1d24'];

// the journal: small goals in order, so a new player has a thread to pull
export const GOALS = [
  { k: 'campfire', n: 'Gather stones and sticks, and light a campfire', test: (w) => w.has('campfire') },
  { k: 'fish', n: 'Catch a fish from the shore', test: (w) => w.S.stats.fish > 0 },
  { k: 'cook', n: 'Cook something on the fire', test: (w) => w.S.stats.cooked > 0 },
  { k: 'stall', n: 'Build an honesty stall by the path', test: (w) => w.has('stall') },
  { k: 'sell', n: 'Sell something at the stall', test: (w) => w.S.stats.sold > 0 },
  { k: 'bed', n: 'Dig a garden bed and plant seeds from the laptop', test: (w) => w.S.stats.planted > 0 },
  { k: 'workbench', n: 'Make a workbench and craft something to sell', test: (w) => w.S.stats.crafted > 0 },
  { k: 'frame', n: 'Raise the cabin frame', test: (w) => w.has('frame') },
  { k: 'coop', n: 'Build a coop and order a hen', test: (w) => w.hens() > 0 },
  { k: 'cabin', n: 'Finish the cabin and sleep in a real bed', test: (w) => w.has('cabin') },
  { k: 'dock', n: 'Build a dock out into the lake', test: (w) => w.has('dock') },
  { k: 'wade', n: 'Swim out for a bit of litter by the shore', test: (w) => w.S.stats.tidied > 0 },
  { k: 'boat', n: 'Build a boat and row to the island', test: (w) => w.S.stats.island > 0 },
  { k: 'far', n: 'Row across and land on the far shore', test: (w) => w.S.found.includes('far') },
  { k: 'boathouse', n: 'Find the old boathouse', test: (w) => w.S.found.includes('boathouse') },
  { k: 'young', n: 'Lead a lost duckling or cygnet home to its mother', test: (w) => w.S.stats.young > 0 },
  { k: 'friend', n: 'Ferry a little animal home from a drifting log', test: (w) => w.S.stats.friends > 0 },
  { k: 'tangle', n: 'Free a bird caught in fishing line', test: (w) => w.S.stats.freed > 0 },
  { k: 'salvage', n: 'Make nails or glass from salvage at the workbench', test: (w) => w.S.stats.salvaged > 0 },
  { k: 'rooms', n: 'Add a porch, kitchen, bathroom, bedroom and loft', test: (w) => ['porch', 'kitchen', 'bathroom', 'bedroom', 'loft'].every((k) => w.has(k)) },
];

// ---------- out on the lake ----------
// Litter drifts about until the boat sweeps it up (or Isla swims out for it near the shore);
// each piece is salvage once it is ashore. w: how much room it takes in the boat's hold.
export const LITTER = {
  bottle: { n: 'a bottle', w: 1, gives: { bottle: 1 } },
  can: { n: 'a drinks can', w: 1, gives: { scrap: 1 } },
  crisps: { n: 'a crisp packet', w: 1, gives: {} },
  net: { n: 'a tangle of old net', w: 1, gives: { rope: 1 } },
  crate: { n: 'a broken crate', w: 2, gives: { wood: 2, nails: 2 } },
  boot: { n: 'a lost welly', w: 1, gives: {} },
  tyre: { n: 'an old tyre', w: 2, gives: { tyre: 1 } },
};
export const LITTER_MIX = ['bottle', 'bottle', 'bottle', 'can', 'can', 'can', 'crisps', 'crisps', 'net', 'net', 'crate', 'crate', 'boot', 'tyre'];
export const HOLD_CAP = 8;
// the young and their mothers; little animals adrift and where they live; birds in fishing line
export const YOUNG = { duckling: { mother: 'duck', n: 'duckling' }, cygnet: { mother: 'swan', n: 'cygnet' } };
export const FRIENDS = {
  hedgehog: { n: 'the hedgehog', raft: 'log' },
  mouse: { n: 'the field mouse', raft: 'crate' },
  rabbit: { n: 'the rabbit', raft: 'branch' },
};
export const TANGLED = { coot: 'a coot', goose: 'a goose', heron: 'a heron' };
// places worth rowing to: a toast and a moodlet the first time Isla lands there
export const SPOTS = {
  far: '🌲 The far shore. Nobody comes here but the herons.',
  boathouse: '🏚️ An old boathouse, roof half in. There might be something useful inside.',
  orchard: '🍎 An old orchard gone wild, apples nobody has picked in years.',
  cove: '🏖️ A sandy cove. Everything the lake loses washes up here.',
};
