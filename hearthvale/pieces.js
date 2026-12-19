/* Hearthvale: the catalogue, as plain data — the old Hearthvale's, with a boathouse, a fisher and a
   catch of fish, and no renown: every room is open from the start. Rooms, plots, deco, jobs,
   goods and furniture, and the little bit of geometry every part needs (footprints, turning,
   where furniture stands in a room). No page access: sim.js, models.js and the Node tests
   all import it.

   A room is a footprint of cells (w x h before turning). Its front is the +z side at r = 0,
   and it is built with one doorway in the front wall of its first cell; the Arch tool opens
   more (between two rooms, or out to the lake). A plot (field, pen) is a rectangle you
   drag out. Deco is one cell, placed at once. */

// ---------- constants ----------
export const CELL = 4;            // world units to a cell
export const GW = 40, GH = 36;    // the land, in build cells (the lake cuts it in two)
export const WALL_H = 3;          // a storey
export const WALL_T = 0.3;        // wall thickness
export const DOOR_W = 1.7;        // the gap a doorway leaves
export const SIDES = ['n', 'e', 's', 'w'];
export const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

// The goods in the barn. `food` goods are eaten (best first); `fine` food cheers whoever eats
// it. Fish comes off the lake, not out of a field.
export const GOODS = {
  logs: { name: 'Logs', icon: '🪵' },
  stone: { name: 'Stone', icon: '🪨' },
  grain: { name: 'Grain', icon: '🌾', food: 1 },
  eggs: { name: 'Eggs', icon: '🥚', food: 2 },
  milk: { name: 'Milk', icon: '🥛', food: 2 },
  fish: { name: 'Fish', icon: '🐟', food: 2, fine: true },
  bread: { name: 'Bread', icon: '🍞', food: 3, fine: true },
  stew: { name: 'Stew', icon: '🍲', food: 4, fine: true },
  wool: { name: 'Wool', icon: '🧶' },
  cloth: { name: 'Cloth', icon: '🧵' },
  tools: { name: 'Tools', icon: '🔨' },
};
export const GOOD_KEYS = Object.keys(GOODS);
export const FOODS = GOOD_KEYS.filter((g) => GOODS[g].food).sort((a, b) => GOODS[b].food - GOODS[a].food);

// Every room. kind: home | work | castle (how the walls and roof read). cost comes out of
// the barn; work is builder-hours once the materials are on site. fix: the room's own
// furniture, in local units with the back wall at v = 0 and the front (door side) at
// v = h * CELL; face is the side it looks to.
export const ROOMS = {
  bedroom: {
    name: 'Bedroom', kind: 'home', w: 2, h: 1, cost: { logs: 6 }, work: 4, beds: 2,
    blurb: 'Two beds. Every bed is room for one more villager.',
    fix: [{ k: 'bed', u: 4.6, v: 0.95, face: 2, use: 'sleep' }, { k: 'bed', u: 6.3, v: 0.95, face: 2, use: 'sleep' }],
  },
  dining: {
    name: 'Dining room', kind: 'home', w: 2, h: 1, cost: { logs: 6 }, work: 4,
    blurb: 'A table for the household. Meals eaten at home at a table cheer everyone a little.',
    fix: [{ k: 'table', u: 5, v: 1.0, face: 2 }, { k: 'chair', u: 3.8, v: 1.0, face: 1, use: 'eat' }, { k: 'chair', u: 6.2, v: 1.0, face: 3, use: 'eat' }],
  },
  parlour: {
    name: 'Parlour', kind: 'home', w: 2, h: 1, cost: { logs: 6, stone: 4 }, work: 5,
    blurb: 'A fireplace and a settle. A household with a parlour spends its evenings in it.',
    fix: [{ k: 'hearth', u: 5.5, v: 0.45, face: 2 }, { k: 'settle', u: 5.5, v: 2.75, face: 0, use: 'sit' }],
  },
  kitchen: {
    name: 'Kitchen', kind: 'home', w: 1, h: 1, cost: { logs: 4, stone: 3 }, work: 4, job: 'chef', jobs: 1,
    blurb: 'A stove, where a chef cooks stew for the barn. Stew is the best food there is.',
    fix: [{ k: 'stove', u: 2.6, v: 0.55, face: 2, use: 'work' }, { k: 'worktop', u: 3.5, v: 2.2, face: 3 }],
  },
  barn: {
    name: 'Barn', kind: 'work', w: 2, h: 2, cost: { logs: 10 }, work: 6, store: 100,
    blurb: 'Room for 100 more of each good. Things are carried to the nearest barn, or the green.',
    fix: [{ k: 'crates', u: 6.6, v: 1.0, face: 2 }, { k: 'hay', u: 1.3, v: 0.95, face: 2 }, { k: 'barrel', u: 7.2, v: 6.6, face: 0 }],
  },
  woodcutter: {
    name: 'Woodcutter', kind: 'work', w: 1, h: 1, cost: { logs: 2 }, work: 2, job: 'woodcutter', jobs: 1,
    blurb: 'Fells the trees round about for logs. Felled trees do not grow back by themselves.',
    fix: [{ k: 'logpile', u: 2, v: 0.6, face: 2, use: 'work' }],
  },
  mason: {
    name: 'Mason’s yard', kind: 'work', w: 1, h: 1, cost: { logs: 4 }, work: 3, job: 'miner', jobs: 1,
    blurb: 'Breaks up the rocks round about for stone.',
    fix: [{ k: 'stones', u: 2, v: 0.6, face: 2, use: 'work' }],
  },
  boathouse: {
    name: 'Boathouse', kind: 'work', w: 2, h: 1, cost: { logs: 6 }, work: 4, job: 'fisher', jobs: 1,
    blurb: 'A net rack and a barrel on the shore. The fisher rows out, and the catch feeds the village.',
    fix: [{ k: 'netrack', u: 2.2, v: 0.6, face: 2, use: 'work' }, { k: 'barrel', u: 6.8, v: 0.6, face: 2 }],
  },
  forester: {
    name: 'Forester', kind: 'work', w: 1, h: 1, cost: { logs: 4 }, work: 3, job: 'forester', jobs: 1,
    blurb: 'Plants saplings round the lodge, which grow into trees in two days.',
    fix: [{ k: 'seedlings', u: 2, v: 0.6, face: 2, use: 'work' }],
  },
  bakery: {
    name: 'Bakery', kind: 'work', w: 2, h: 1, cost: { logs: 8, stone: 4 }, work: 5, job: 'baker', jobs: 1,
    blurb: 'Two grain make three loaves, and bread fills you up better than grain.',
    fix: [{ k: 'oven', u: 6, v: 0.7, face: 2, use: 'work' }, { k: 'counter', u: 5.6, v: 3.2, face: 2 }],
  },
  forge: {
    name: 'Forge', kind: 'work', w: 2, h: 1, cost: { logs: 6, stone: 8 }, work: 6, job: 'smith', jobs: 1,
    blurb: 'A log and a stone make a set of tools. The finer rooms and furniture need tools.',
    fix: [{ k: 'furnace', u: 6.4, v: 0.7, face: 2 }, { k: 'anvil', u: 4.6, v: 1.2, face: 2, use: 'work' }],
  },
  laundry: {
    name: 'Laundry', kind: 'work', w: 1, h: 1, cost: { logs: 4, stone: 2 }, work: 3, job: 'maid', jobs: 1,
    blurb: 'Home to a maid, who goes round the homes tidying. A tidy home cheers the people in it.',
    fix: [{ k: 'tub', u: 2.4, v: 0.7, face: 2, use: 'work' }],
  },
  tavern: {
    name: 'Tavern', kind: 'work', w: 2, h: 2, cost: { logs: 14, stone: 4 }, work: 8, job: 'innkeeper', jobs: 1,
    blurb: 'Grain and eggs or milk make stew. The evenings are spent here, and a night out cheers anyone.',
    fix: [{ k: 'bar', u: 4, v: 1.1, face: 2, use: 'work' }, { k: 'table', u: 4, v: 4, face: 2 },
      { k: 'bench', u: 4, v: 3.25, face: 2, use: 'eat' }, { k: 'bench', u: 4, v: 4.75, face: 0, use: 'eat' }],
  },
  weaver: {
    name: 'Weaver', kind: 'work', w: 2, h: 1, cost: { logs: 8 }, work: 5, job: 'weaver', jobs: 1,
    blurb: 'Weaves wool into cloth. Armchairs and pictures want cloth.',
    fix: [{ k: 'loom', u: 5.6, v: 0.9, face: 2, use: 'work' }],
  },
  barber: {
    name: 'Barber', kind: 'work', w: 1, h: 1, cost: { logs: 4, stone: 2, tools: 1 }, work: 3, job: 'barber', jobs: 1,
    blurb: 'Gives the villagers new haircuts, one after another. A fresh cut cheers for three days.',
    fix: [{ k: 'chair', u: 2, v: 1.1, face: 2, use: 'work' }, { k: 'mirror', u: 2, v: 0.15, face: 2 }],
  },
  shop: {
    name: 'Shop', kind: 'work', w: 2, h: 1, cost: { logs: 8, tools: 1 }, work: 5, job: 'merchant', jobs: 1,
    blurb: 'The merchant trades away what the barn has too much of for what it has least of.',
    fix: [{ k: 'counter', u: 6, v: 1.7, face: 2, use: 'work' }, { k: 'shelves', u: 2.6, v: 0.3, face: 2 }],
  },
  library: {
    name: 'Library', kind: 'work', w: 2, h: 1, cost: { logs: 10, stone: 4, cloth: 2 }, work: 6, job: 'librarian', jobs: 1,
    blurb: 'Shelves, a desk and a reading chair. Readers come in the evening; a book cheers whoever reads it.',
    fix: [{ k: 'shelves', u: 5.5, v: 0.3, face: 2 }, { k: 'desk', u: 3, v: 1.0, face: 2, use: 'work' }, { k: 'chair', u: 6.6, v: 2.6, face: 3, use: 'sit' }],
  },
  barracks: {
    name: 'Barracks', kind: 'castle', w: 2, h: 2, cost: { stone: 20, logs: 6, tools: 2 }, work: 10, job: 'guard', jobs: 2,
    blurb: 'Two guards keep watch round the village. Every guard on duty makes everyone feel safer.',
    fix: [{ k: 'rack', u: 4, v: 0.5, face: 2, use: 'work' }, { k: 'bench', u: 4, v: 4, face: 0, use: 'sit' }],
  },
  throne: {
    name: 'Throne room', kind: 'castle', w: 2, h: 2, cost: { stone: 30, logs: 8, cloth: 4, tools: 2 }, work: 14, job: 'royal', jobs: 1,
    blurb: 'A royal holds court here, and the village is proud of it.',
    fix: [{ k: 'throne', u: 4, v: 0.9, face: 2, use: 'work' }, { k: 'carpet', u: 4, v: 4.2, face: 2, flat: true }],
  },
};

// Plots are dragged out as rectangles (2x2 up to 5x5) and fenced. jobs per plot.
export const PLOTS = {
  field: { name: 'Field', cost: { logs: 2 }, work: 2, job: 'farmer', jobs: 1, max: 5,
    blurb: 'Sown, tended and harvested for grain. A field of nine or more takes two farmers.' },
  coop: { name: 'Hen coop', cost: { logs: 4 }, work: 2, job: 'henwife', jobs: 1, max: 3, animal: 'hen', animals: 4,
    blurb: 'Hens, and whatever they lay.' },
  pen: { name: 'Sheep pen', cost: { logs: 6 }, work: 3, job: 'shepherd', jobs: 1, max: 4, animal: 'sheep', animals: 3,
    blurb: 'Sheep to shear for wool. The weaver wants the wool.' },
  paddock: { name: 'Cow paddock', cost: { logs: 8 }, work: 3, job: 'dairy', jobs: 1, max: 5, animal: 'cow', animals: 2,
    blurb: 'Two cows, milked through the day.' },
};
export const PLOT_MIN = 2;

// The footprint of each fixed thing, [along the back wall, out from it], in room units.
// Walkers bump into these; `flat` ones (a carpet) are walked over.
export const FIXSIZE = {
  bed: [1.2, 1.7], table: [1.4, 0.9], chair: [0.6, 0.6], hearth: [1.8, 0.7], settle: [1.8, 0.5],
  stove: [1.0, 0.8], worktop: [0.7, 1.6], crates: [1.6, 1.4], hay: [1.8, 1.4], barrel: [0.7, 0.7],
  logpile: [1.8, 0.8], stones: [1.6, 0.9], seedlings: [1.8, 0.7], oven: [1.8, 1.0], counter: [2.4, 0.7],
  furnace: [1.4, 1.0], anvil: [0.8, 0.5], tub: [1.2, 0.9], bar: [3.2, 0.8], bench: [1.8, 0.45],
  loom: [1.8, 1.2], mirror: [0.8, 0.15], shelves: [3.0, 0.5], desk: [1.4, 0.8], rack: [2.4, 0.6],
  netrack: [1.8, 0.8],
  throne: [1.0, 1.0], carpet: [1.6, 5.0],
};
export const FLAT = new Set(['carpet']);

// One-cell things: the well is built like a room; deco goes down at once.
export const SINGLES = {
  well: { name: 'Well', cost: { stone: 4, logs: 1 }, work: 2, blocks: true, serves: 8,
    blurb: 'Water for eight people. Short of water, everyone is a little glum.' },
  path: { name: 'Path', cost: {}, deco: true, blurb: 'People walk faster on a path, and keep to it.' },
  flowers: { name: 'Flowers', cost: {}, deco: true, blurb: 'A flowerbed.' },
  shrub: { name: 'Shrub', cost: {}, deco: true, blurb: 'A round green bush.' },
  bench: { name: 'Bench', cost: { logs: 1 }, deco: true, blocks: false, blurb: 'Somewhere to sit of an evening.' },
  lamp: { name: 'Lamp post', cost: { logs: 1, stone: 1 }, deco: true, blocks: true, blurb: 'Lights the way after dark.' },
  fence: { name: 'Fence', cost: { logs: 1 }, deco: true, blocks: true, blurb: 'A short run of fence.' },
  bridge: { name: 'Bridge', cost: { logs: 4 }, deco: true, water: true, blurb: 'Only on the river. People cross on it.' },
};

// The things you put in a room. A home's comfort is how many different kinds its household
// has, worth a little mood each to everyone who lives there. `floor` things go on the middle
// of a cell (a rug), everything else stands against a wall.
export const FURN = {
  rug: { name: 'Rug', cost: { wool: 1 }, floor: true },
  plant: { name: 'Pot plant', cost: { logs: 1 } },
  lamp: { name: 'Lamp', cost: { logs: 1, stone: 1 } },
  chest: { name: 'Chest', cost: { logs: 2 } },
  dresser: { name: 'Dresser', cost: { logs: 3 } },
  bookcase: { name: 'Bookcase', cost: { logs: 3, tools: 1 } },
  armchair: { name: 'Armchair', cost: { logs: 2, cloth: 1 } },
  picture: { name: 'Picture', cost: { logs: 1, cloth: 1 }, wall: true },
  clock: { name: 'Clock', cost: { logs: 2, tools: 1 } },
  vase: { name: 'Flowers', cost: { stone: 1 } },
};
export const FURN_KEYS = Object.keys(FURN);
export const COMFORT_EACH = 1.5;

// Every job. at: where the work is. make: what a stint makes; use: what it takes from the
// barn first; hours: how long a stint is. `kind` picks the special behaviour.
export const JOBS = {
  farmer: { name: 'Farmer', at: 'field', kind: 'plot', make: { grain: 2 }, hours: 2, task: 'Tend the field' },
  woodcutter: { name: 'Woodcutter', at: 'woodcutter', kind: 'trees', make: { logs: 3 }, hours: 1.5, task: 'Fell a tree' },
  forester: { name: 'Forester', at: 'forester', kind: 'plant', hours: 0.6, task: 'Plant a sapling' },
  miner: { name: 'Miner', at: 'mason', kind: 'rocks', make: { stone: 2 }, hours: 1.5, task: 'Break up a rock' },
  fisher: { name: 'Fisher', at: 'boathouse', kind: 'fish', make: { fish: 2 }, hours: 1.5, task: 'Row out and fish' },
  henwife: { name: 'Hen-keeper', at: 'coop', kind: 'plot', make: { eggs: 2 }, hours: 2, task: 'Collect the eggs' },
  shepherd: { name: 'Shepherd', at: 'pen', kind: 'plot', make: { wool: 1 }, hours: 2, task: 'Shear a sheep' },
  dairy: { name: 'Dairymaid', at: 'paddock', kind: 'plot', make: { milk: 2 }, hours: 2, task: 'Milk the cows' },
  baker: { name: 'Baker', at: 'bakery', kind: 'craft', use: { grain: 2 }, make: { bread: 3 }, hours: 1.5, task: 'Bake bread' },
  smith: { name: 'Blacksmith', at: 'forge', kind: 'craft', use: { logs: 1, stone: 1 }, make: { tools: 1 }, hours: 2, task: 'Forge tools' },
  weaver: { name: 'Weaver', at: 'weaver', kind: 'craft', use: { wool: 1 }, make: { cloth: 1 }, hours: 1.5, task: 'Weave cloth' },
  innkeeper: { name: 'Innkeeper', at: 'tavern', kind: 'craft', use: { grain: 1, eggs: 1 }, alt: { grain: 1, milk: 1 }, make: { stew: 3 }, hours: 1.5, task: 'Cook stew' },
  chef: { name: 'Chef', at: 'kitchen', kind: 'craft', use: { grain: 1, eggs: 1 }, alt: { grain: 1, milk: 1 }, make: { stew: 3 }, hours: 1.5, task: 'Cook stew' },
  maid: { name: 'Maid', at: 'laundry', kind: 'tidy', hours: 1, task: 'Tidy a home' },
  barber: { name: 'Barber', at: 'barber', kind: 'cut', hours: 1, task: 'Give a haircut' },
  merchant: { name: 'Merchant', at: 'shop', kind: 'trade', hours: 2, task: 'Trade' },
  librarian: { name: 'Librarian', at: 'library', kind: 'renown', renown: 1, hours: 2, task: 'Shelve books' },
  guard: { name: 'Guard', at: 'barracks', kind: 'watch', hours: 2, task: 'Keep watch' },
  royal: { name: 'Royal', at: 'throne', kind: 'renown', renown: 3, hours: 2, task: 'Hold court' },
};
export const JOB_KEYS = Object.keys(JOBS);

// How each kind of person looks: tunic colour and a mark (hat, apron, tool).
export const LOOKS = {
  none: { tunic: '#7a8c5a', mark: 'none' },
  farmer: { tunic: '#8a9a3c', mark: 'straw' },
  woodcutter: { tunic: '#7a3b2e', mark: 'axe' },
  forester: { tunic: '#3f7a3f', mark: 'hood' },
  miner: { tunic: '#6d6e73', mark: 'cap' },
  fisher: { tunic: '#1f5f7a', mark: 'hat' },
  henwife: { tunic: '#c98a3a', mark: 'bonnet' },
  shepherd: { tunic: '#e0d4b0', mark: 'crook' },
  dairy: { tunic: '#6c9ac8', mark: 'bonnet' },
  baker: { tunic: '#e9d8b4', mark: 'chef' },
  smith: { tunic: '#4a4048', mark: 'smith' },
  weaver: { tunic: '#9a5a9a', mark: 'cap' },
  innkeeper: { tunic: '#8c4a2a', mark: 'apron' },
  chef: { tunic: '#f2efe6', mark: 'chef' },
  maid: { tunic: '#3a4a6a', mark: 'maid' },
  barber: { tunic: '#c03a3a', mark: 'apron' },
  merchant: { tunic: '#2f7a7a', mark: 'pack' },
  librarian: { tunic: '#5a3a7a', mark: 'cap' },
  guard: { tunic: '#2f4f8c', mark: 'helm' },
  royal: { tunic: '#7a2a5a', mark: 'crown' },
};
export const HAIR = ['#3b2a1e', '#6b4226', '#c8893c', '#e6c27a', '#8c8c8c', '#1e1e24', '#a8452a'];
export const SKIN = ['#f1c8a0', '#e0ab80', '#c68a5e', '#9a6440', '#f5d6bb'];
export const HAIRDOS = 5;
export const NAMES = ['Ada', 'Bram', 'Cora', 'Dell', 'Edda', 'Finn', 'Greta', 'Hal', 'Ivy', 'Jory', 'Kit', 'Lark',
  'Mabel', 'Ned', 'Olive', 'Pip', 'Quill', 'Rosa', 'Sam', 'Tilda', 'Ulric', 'Vera', 'Wren', 'Yara', 'Abe', 'Bess',
  'Cal', 'Dot', 'Elm', 'Fern', 'Gus', 'Hattie', 'Ike', 'June', 'Kip', 'Lottie', 'Moss', 'Nell', 'Otto', 'Poppy'];

// The build strip, in tabs.
export const BUILD_TABS = [
  { id: 'homes', name: 'Homes', items: ['bedroom', 'dining', 'parlour', 'kitchen', 'well'] },
  { id: 'work', name: 'Work', items: ['barn', 'woodcutter', 'mason', 'boathouse', 'forester', 'bakery', 'forge', 'laundry', 'weaver'] },
  { id: 'farm', name: 'Farm', items: ['field', 'coop', 'pen', 'paddock'] },
  { id: 'village', name: 'Village', items: ['tavern', 'barber', 'shop', 'library', 'barracks', 'throne'] },
  { id: 'deco', name: 'Outdoors', items: ['path', 'flowers', 'shrub', 'bench', 'lamp', 'fence', 'bridge'] },
  { id: 'walls', name: 'Walls', items: ['arch', 'window'] },
  { id: 'furnish', name: 'Furnish', items: FURN_KEYS },
  { id: 'people', name: 'People', items: [] },
];
export const EDGE_TOOLS = { arch: { name: 'Arch', blurb: 'Opens a doorway: between two rooms, or out to the valley.' },
  window: { name: 'Window', blurb: 'Glazes a plain wall.' } };

export const specOf = (t) => ROOMS[t] || PLOTS[t] || SINGLES[t] || null;
export const nameOf = (t) => (specOf(t) || EDGE_TOOLS[t] || FURN[t] || { name: t }).name;

// ---------- geometry ----------
// A room's cells, turned by r quarter turns (clockwise seen from above) and laid from (x, z).
export function footprint(t, x, z, r = 0) {
  const s = ROOMS[t];
  if (!s) return [{ x, z }];
  const odd = r & 1, W = odd ? s.h : s.w, H = odd ? s.w : s.h;
  const out = [];
  for (let dz = 0; dz < H; dz++) for (let dx = 0; dx < W; dx++) out.push({ x: x + dx, z: z + dz });
  return out;
}
export function dims(t, r = 0) {
  const s = ROOMS[t];
  if (!s) return { W: 1, H: 1 };
  return r & 1 ? { W: s.h, H: s.w } : { W: s.w, H: s.h };
}

// Room-local units (u along the back wall, v from the back wall to the front) to world x/z.
export function toWorld(p, u, v) {
  const s = ROOMS[p.t], W = s.w * CELL, H = s.h * CELL;
  const ox = p.x * CELL, oz = p.z * CELL;
  switch (p.r & 3) {
    case 1: return { x: ox + (H - v), z: oz + u };
    case 2: return { x: ox + (W - u), z: oz + (H - v) };
    case 3: return { x: ox + v, z: oz + (W - u) };
    default: return { x: ox + u, z: oz + v };
  }
}
export const turnSide = (side, r) => (side + r) & 3;
// A side's facing angle for three.js (rotation.y), where side 2 (+z) is 0.
export const sideAngle = (side) => [Math.PI, Math.PI / 2, 0, -Math.PI / 2][side & 3];

// The doorway a room is built with: the front wall of its first cell (local (0, h-1)).
export function frontDoor(t, x, z, r) {
  const s = ROOMS[t];
  if (!s) return null;
  const c = toWorld({ t, x, z, r }, CELL / 2, s.h * CELL - CELL / 2);
  const cx = Math.floor(c.x / CELL), cz = Math.floor(c.z / CELL);
  return { x: cx, z: cz, side: turnSide(2, r) };
}

// An edge between a cell and its neighbour on `side`, as one key whichever cell names it.
export function edgeKey(x, z, side) {
  switch (side & 3) {
    case 0: return 'h' + x + ',' + z;
    case 2: return 'h' + x + ',' + (z + 1);
    case 3: return 'v' + x + ',' + z;
    default: return 'v' + (x + 1) + ',' + z;
  }
}
// The two cells either side of an edge key, and its midpoint in world units.
export function edgeCells(key) {
  const vert = key[0] === 'v';
  const [a, b] = key.slice(1).split(',').map(Number);
  return vert
    ? { a: { x: a - 1, z: b }, b: { x: a, z: b }, mid: { x: a * CELL, z: (b + 0.5) * CELL }, vert }
    : { a: { x: a, z: b - 1 }, b: { x: a, z: b }, mid: { x: (a + 0.5) * CELL, z: b * CELL }, vert };
}

export const costText = (cost) => Object.entries(cost || {}).map(([g, n]) => n + ' ' + GOODS[g].name.toLowerCase()).join(', ') || 'free';
