/* Letters to Ashfield: the words and the map. Every place, person, round of post, mystery,
   photograph subject and line of chat, as plain data. No page access: sim.js and the Node
   tests read this too.

   Coordinates are in metres-ish units: x runs east, z runs south, the village is 112 x 92,
   and the ground is flat (y = 0). A rect is [x0, z0, x1, z1]. */

// ---------- the map ----------
export const W = 112, H = 92;

// Roads are only paint and a cheaper step for the pathfinder.
export const ROADS = [
  [2, 59.5, 110, 64.5],     // High Street
  [31, 22, 35, 64],         // Green Road, west of the green
  [65, 22, 69, 64],         // Green Road, east
  [18, 27, 81, 31],         // the top of the green, from the farm track to the vicarage drive
  [48, 17, 52, 31],         // Church Lane, up to the lychgate
  [65, 40, 100, 44],        // Mill Lane, over the bridge to the mill yard
  [18, 14, 22, 31],         // the farm track
  [76.5, 15, 79.5, 31],     // the vicarage drive
  [96, 36, 101, 44],        // the mill yard
];
export const GREEN = [35, 31, 65, 59.5];
export const POND = { x: 48, z: 45, r: 6 };
export const ISLAND = { x: 49, z: 45.6, r: 1.8 };
export const STONES = [[48.2, 50.4], [48.5, 49.1], [48.8, 47.8]];
export const STREAM = { x0: 88, x1: 92 };
export const BRIDGES = [[87, 40, 93, 44], [87, 59.5, 93, 64.5]];
export const FIELD = [3, 33, 16, 56];   // the sheep field, hedged all round

/* Places: every building. `door` is where the letterbox is; `face` is the way the door
   looks out ('n' is -z). `who` is the person who answers it (a place with no `who` has a
   `voice` instead). Walls: stone (honey Cotswold), render (white), brick, timber (black and
   white). */
export const PLACES = [
  { id: 'post', name: 'Post Office', addr: 'Post Office, High Street', rect: [41, 66, 51, 74], h: 4.2, wall: 'brick', roof: 'slate', door: [46, 65.9], face: 'n', doorColor: '#b8322a', who: 'ottery' },
  { id: 'bakery', name: "Crumb's Bakery", addr: "Crumb's Bakery, High Street", rect: [26, 66, 34, 74], h: 4, wall: 'render', roof: 'tile', door: [30, 65.9], face: 'n', doorColor: '#d98a3a', who: 'crumb', awning: '#e9b0a6' },
  { id: 'school', name: 'Ashfield School', addr: 'Ashfield School, High Street', rect: [7, 66, 21, 74], h: 4.4, wall: 'brick', roof: 'slate', door: [14, 65.9], face: 'n', doorColor: '#3f6a8a', voice: 'children' },
  { id: 'plough', name: 'The Plough', addr: 'The Plough Inn, High Street', rect: [56, 65.5, 68, 74.5], h: 4.6, wall: 'timber', roof: 'thatch', door: [62, 65.4], face: 'n', doorColor: '#4a3326', who: 'bill' },
  { id: 'kettle', name: 'Kettle Cottage', addr: 'Kettle Cottage, High Street', rect: [74, 66.5, 82, 73.5], h: 3.8, wall: 'stone', roof: 'thatch', door: [78, 66.4], face: 'n', doorColor: '#b8322a', who: 'bramley' },
  { id: 'library', name: 'Ashfield Library', addr: 'Ashfield Library, High Street', rect: [19.5, 50.5, 28.5, 57.5], h: 4.4, wall: 'stone', roof: 'slate', door: [24, 57.6], face: 's', doorColor: '#2f5a4a', who: 'ada' },
  { id: 'rose', name: 'Rose Cottage', addr: 'Rose Cottage, Green Road', rect: [20, 38.5, 28, 45.5], h: 3.6, wall: 'stone', roof: 'thatch', door: [28.1, 42], face: 'e', doorColor: '#e8c23a', who: 'hobb' },
  { id: 'pondview', name: 'Pond View', addr: 'Pond View, Green Road', rect: [36.5, 19, 43.5, 25], h: 3.8, wall: 'render', roof: 'slate', door: [40, 25.1], face: 's', doorColor: '#4f8a52', who: 'quill' },
  { id: 'willow', name: 'Willow Cottage', addr: 'Willow Cottage, Green Road', rect: [56.5, 19, 63.5, 25], h: 3.8, wall: 'stone', roof: 'tile', door: [60, 25.1], face: 's', doorColor: '#4a78b8', who: 'lark' },
  { id: 'no1', name: '1 Mill Lane', addr: '1 Mill Lane', rect: [70.5, 32, 77.5, 37.5], h: 3.6, wall: 'brick', roof: 'tile', door: [74, 37.6], face: 's', doorColor: '#f1ede2', who: 'dunn' },
  { id: 'no3', name: '3 Mill Lane', addr: '3 Mill Lane', rect: [79.5, 32, 86.5, 37.5], h: 3.6, wall: 'brick', roof: 'tile', door: [83, 37.6], face: 's', doorColor: '#8fae86', who: 'pell' },
  { id: 'forge', name: 'The Forge', addr: 'The Forge, Mill Lane', rect: [71, 46.5, 81, 53.5], h: 4, wall: 'stone', roof: 'slate', door: [76, 46.4], face: 'n', doorColor: '#3a3a3a', who: 'tom' },
  { id: 'vicarage', name: 'The Vicarage', addr: 'The Vicarage, Church Lane', rect: [73.5, 7.5, 82.5, 14.5], h: 4.6, wall: 'stone', roof: 'slate', door: [78, 14.6], face: 's', doorColor: '#6a2f3a', who: 'gale' },
  { id: 'farm', name: 'Top Farm', addr: 'Top Farm', rect: [7, 6, 17, 14], h: 4.4, wall: 'render', roof: 'tile', door: [12, 14.1], face: 's', doorColor: '#7a5a3a', who: 'patterson' },
  { id: 'church', name: "St Michael's", addr: "St Michael's Church", rect: [48, 6.5, 64, 13.5], h: 6, wall: 'church', roof: 'slate', door: [45, 12.9], face: 's', doorColor: '#5a3a26', church: true },
  { id: 'tower', name: 'The church tower', rect: [42.25, 7.25, 47.75, 12.75], h: 14, wall: 'church', roof: 'none', tower: true },
  { id: 'mill', name: 'The Old Mill', addr: 'The Old Mill', rect: [94, 26, 104, 36], h: 8, wall: 'stone', roof: 'slate', door: [99, 36.1], face: 's', doorColor: '#5d4a36', mill: true },
  { id: 'barn', name: 'The barn', rect: [21.5, 3.5, 30.5, 12.5], h: 5.5, wall: 'barn', roof: 'tin', barn: true },
  { id: 'shed', name: 'The vicarage shed', rect: [84.5, 11.5, 87.5, 14.5], h: 2.4, wall: 'shed', roof: 'tin' },
];
export const placeBy = Object.fromEntries(PLACES.map((p) => [p.id, p]));
const FACE = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
export const faceVec = (f) => FACE[f] || [0, 1];
// where to stand to use a door: a step out from it
export function doorStep(p, d = 1.1) { const [fx, fz] = faceVec(p.face); return { x: p.door[0] + fx * d, z: p.door[1] + fz * d }; }

// Small solid things: [x, z, radius]
export const POSTS = [
  [50, 35, 0.9],            // the war memorial
  [40, 58.4, 0.45],         // the postbox
  [61, 58, 0.8],            // the phone box
  [40.3, 44.6, 0.5],        // the bench by the pond
  [22, 35, 0.5], [24, 35, 0.5], [26, 35, 0.5],   // Nan Hobb's beehives
  [55, 64.6, 0.3],          // the Plough's signpost
  [9.5, 44, 0.5],           // the scarecrow
];
// Trees: [x, z, kind, size]
export const TREES = [
  [37.5, 34, 'oak', 1.2], [62, 52, 'oak', 1.3], [61, 36, 'oak', 1], [38, 54.5, 'birch', 1],
  [49, 45.6, 'willow', 1.1],
  [41, 15, 'yew', 1.1], [66, 16, 'yew', 1], [58, 15.5, 'yew', 0.8],
  [86, 22, 'oak', 1.3], [84, 28, 'birch', 1], [70, 24, 'birch', 0.9], [30, 20, 'oak', 1.2], [33, 9, 'oak', 1.4],
  [4, 62, 'oak', 1.3], [24, 78, 'oak', 1.1], [38, 80, 'birch', 1], [54, 80, 'oak', 1.2], [70, 80, 'oak', 1.4], [86, 76, 'birch', 1],
  [95, 50, 'willow', 1.2], [86, 54, 'oak', 1.1], [106, 46, 'oak', 1.4], [105, 14, 'pine', 1.2], [96, 10, 'pine', 1.1],
  [8, 26, 'oak', 1.2], [17, 20, 'birch', 0.9], [44, 26.5, 'birch', 0.8], [54, 26, 'birch', 0.7],
  [3, 80, 'pine', 1.2], [14, 84, 'oak', 1.3], [100, 84, 'oak', 1.3], [108, 66, 'pine', 1.1], [66, 4, 'pine', 1.2], [38, 4, 'pine', 1.1],
];

// ---------- people ----------
/* `at` is where they stand. Looks: skin, top, legs (or skirt), hair, and extras. */
export const PEOPLE = {
  ottery: { name: 'Mrs Ottery', role: 'the postmistress', at: [46, 64.4], look: { top: '#8a4f7d', skirt: '#4a3f5a', hair: '#d9d4cc', bun: true, glasses: true, cardigan: true } },
  crumb: { name: 'Mrs Crumb', role: 'the baker', at: [30, 64.4], look: { top: '#e7a98f', skirt: '#7a4f3a', hair: '#7a3f22', apron: '#f6efe2', bun: true, round: true } },
  gale: { name: 'Reverend Gale', role: 'the vicar', at: [78, 16], look: { top: '#2b2b33', legs: '#2b2b33', hair: '#b9b2a6', collar: true, tall: true, bald: true } },
  ada: { name: 'Ada Fairweather', role: 'the librarian', at: [24, 59], look: { top: '#6e8f6a', skirt: '#3f4f6a', hair: '#2e2420', glasses: true, bob: true } },
  tom: { name: 'Tom Ashby', role: 'the blacksmith', at: [76, 45], look: { top: '#b6563a', legs: '#4a4038', hair: '#3a2a1e', apron: '#5a4a3a', beard: true, broad: true } },
  pell: { name: 'Mr Pell', role: 'collects garden gnomes', at: [83, 39], look: { top: '#c9b77a', legs: '#5a6a4a', hair: '#efeae0', bald: true, glasses: true, cardigan: true, short: true } },
  hobb: { name: 'Nan Hobb', role: 'keeps bees', at: [29.6, 42], look: { top: '#c97f9a', skirt: '#6a5a7a', hair: '#f1ede6', bun: true, shawl: '#e6c25a', short: true } },
  lark: { name: 'Miss Lark', role: 'the schoolteacher', at: [60, 26.6], look: { top: '#e3c25a', skirt: '#3f6a8a', hair: '#c8743a', long: true } },
  quill: { name: 'Mr Quill', role: 'writes a great many letters', at: [40, 26.6], look: { top: '#5a6a7a', legs: '#3a3a40', hair: '#9a9a9a', tweed: true, moustache: true, cap: '#6a5a4a' } },
  patterson: { name: 'Farmer Patterson', role: 'Top Farm', at: [12, 15.6], look: { top: '#5f7a44', legs: '#4a5a6a', hair: '#7a5a3a', cap: '#3f4f3a', broad: true, wellies: true } },
  bill: { name: 'Bill', role: 'landlord of the Plough', at: [62, 64.2], look: { top: '#f0ece2', legs: '#2f2f2f', hair: '#4a3a2e', apron: '#3a4a5a', moustache: true, round: true } },
  bramley: { name: 'Mrs Bramley', role: 'Kettle Cottage', at: [78, 65.1], look: { top: '#5a8ab0', skirt: '#a65a4a', hair: '#e3c8a0', bob: true } },
  dunn: { name: 'Mr Dunn', role: '1 Mill Lane', at: [74, 39], look: { top: '#7a3a3a', legs: '#3a3a4a', hair: '#2a2a2a', tall: true } },
};
export const VOICES = { children: 'the children' };
/* Routines. The village keeps a gentle day (DAY seconds of play, starting mid-morning) that
   nothing is timed against: it only says where people are. Each slot starts at `t` (a fraction
   of the day) and is either `in` a building (knock and they come out) or `at` a spot, doing
   something (`do`: sweep, garden, fish, knit, read, chat, feed, hammer, bees, post, sit, look,
   stand). `face` turns them at the spot. A slot away from home has a `note`: what is pinned on
   their door while they are out. */
export const DAY = 480, DAY_START = 0.18, GATHER = 150;
const B1 = [55.4, 33.4], B2 = [56.6, 33.4];            // the bench on the green, facing south
const P1 = [40.8, 43.7], P2 = [40.8, 45.5];            // the pond bench, facing the island
export const ROUTINES = {
  ottery: [
    { t: 0, in: 'post' }, { t: 0.14, at: [46, 64.4], do: 'sweep' }, { t: 0.3, at: [46, 64.4], do: 'stand' },
    { t: 0.5, at: [40.6, 59.4], do: 'post', note: 'Emptying the postbox. Back in two shakes. E.O.' },
    { t: 0.56, at: [46, 64.4], do: 'stand' }, { t: 0.9, in: 'post' },
  ],
  crumb: [
    { t: 0, in: 'bakery' }, { t: 0.16, at: [30, 64.4], do: 'stand' }, { t: 0.36, at: [32.6, 64.6], do: 'sweep' },
    { t: 0.48, at: P2, do: 'sit', face: Math.PI / 2, note: 'Gone for my dinner by the pond. D.C.' },
    { t: 0.6, at: [30, 64.4], do: 'stand' }, { t: 0.84, in: 'bakery' },
  ],
  gale: [
    { t: 0, in: 'vicarage' }, { t: 0.14, at: [83, 16.6], do: 'garden', note: 'In the garden. A.G.' },
    { t: 0.3, at: [50, 18.6], do: 'stand', note: 'At the church gate.' },
    { t: 0.42, in: 'church', note: "In St Michael's, practising Sunday's sermon on the pews." },
    { t: 0.6, at: [50, 36.8], do: 'look', face: Math.PI, note: 'Out on the green.' },
    { t: 0.72, at: [78, 16], do: 'stand' }, { t: 0.88, in: 'vicarage' },
  ],
  ada: [
    { t: 0, in: 'library' }, { t: 0.17, at: [24, 59], do: 'stand' }, { t: 0.3, at: [26.4, 59.2], do: 'read' },
    { t: 0.48, at: B2, do: 'read', sit: true, face: 0, note: 'Library closed for lunch. Back soon. A.F.' },
    { t: 0.6, in: 'library' }, { t: 0.74, at: [24, 59], do: 'stand' }, { t: 0.9, in: 'library' },
  ],
  tom: [
    { t: 0, in: 'forge' }, { t: 0.15, at: [78.6, 45], do: 'hammer', face: Math.PI / 2 },
    { t: 0.48, in: 'plough', note: 'At the Plough for dinner. T.A.' },
    { t: 0.6, at: [78.6, 45], do: 'hammer', face: Math.PI / 2 }, { t: 0.78, at: [74.5, 45.2], do: 'garden' },
    { t: 0.86, in: 'plough', note: 'At the Plough.' },
  ],
  pell: [
    { t: 0, in: 'no3' }, { t: 0.18, at: [83, 39], do: 'garden' },
    { t: 0.4, at: [47, 52.2], do: 'feed', face: Math.PI, note: 'Feeding the ducks. H.P.' },
    { t: 0.56, at: [85.4, 39.2], do: 'garden' }, { t: 0.74, at: [83, 39], do: 'stand' }, { t: 0.86, in: 'no3' },
  ],
  hobb: [
    { t: 0, in: 'rose' }, { t: 0.16, at: [24, 36.4], do: 'bees', face: Math.PI }, { t: 0.36, at: [29.6, 41], do: 'garden' },
    { t: 0.62, at: B2, do: 'knit', sit: true, face: 0, note: "On the green with Joan Bramley. N.H." },
    { t: 0.82, in: 'rose' },
  ],
  lark: [
    { t: 0, in: 'willow' }, { t: 0.1, at: [14, 64.6], do: 'stand', note: 'At school.' },
    { t: 0.48, at: [12, 64.6], do: 'chat', note: 'At school.' }, { t: 0.56, at: [14, 64.6], do: 'stand', note: 'At school.' },
    { t: 0.7, at: [58.4, 26.6], do: 'garden' }, { t: 0.86, in: 'willow' },
  ],
  quill: [
    { t: 0, in: 'pondview' }, { t: 0.18, at: [41, 59.4], do: 'post', note: 'Posting letters. R.Q.' },
    { t: 0.26, at: [40, 26.6], do: 'read' }, { t: 0.42, at: [50.6, 37], do: 'look', face: Math.PI, note: 'At the memorial.' },
    { t: 0.55, at: P1, do: 'read', sit: true, face: Math.PI / 2, note: 'By the pond, composing.' },
    { t: 0.7, in: 'pondview' }, { t: 0.86, in: 'plough', note: 'At the Plough, if you must know.' },
  ],
  patterson: [
    { t: 0, in: 'farm' }, { t: 0.1, at: [17, 45], do: 'look', face: -Math.PI / 2, note: 'Out with the sheep.' },
    { t: 0.34, at: [17, 36], do: 'look', face: -Math.PI / 2, note: 'Out with the sheep.' },
    { t: 0.48, in: 'plough', note: 'Dinner at the Plough. G.P.' },
    { t: 0.6, at: [17, 52], do: 'look', face: -Math.PI / 2, note: 'Out with the sheep.' }, { t: 0.84, in: 'farm' },
  ],
  bill: [
    { t: 0, in: 'plough' }, { t: 0.18, at: [62, 64.2], do: 'sweep' }, { t: 0.3, in: 'plough' },
    { t: 0.6, at: [64.6, 64.3], do: 'stand' }, { t: 0.74, at: [55.6, 63.6], do: 'look', face: Math.PI / 2 },
    { t: 0.8, in: 'plough' },
  ],
  bramley: [
    { t: 0, in: 'kettle' }, { t: 0.2, at: [78, 65.1], do: 'sweep' },
    { t: 0.36, at: [61.6, 59.3], do: 'look', face: 0, note: 'Gone to the phone box for seeds. J.B.' },
    { t: 0.44, at: B1, do: 'knit', sit: true, face: 0, note: 'Knitting on the green. J.B.' },
    { t: 0.82, in: 'kettle' },
  ],
  dunn: [
    { t: 0, in: 'no1' }, { t: 0.14, at: [86.9, 50], do: 'fish', face: Math.PI / 2, note: 'Fishing. K.D.' },
    { t: 0.5, at: [74, 39], do: 'garden' }, { t: 0.62, at: [86.9, 55], do: 'fish', face: Math.PI / 2, note: 'Fishing again. K.D.' },
    { t: 0.78, in: 'no1' },
  ],
};
// The story moves people too: these win over the routine while their `if` holds and the day
// is between `from` and `to`.
export const STORY_MOVES = [
  { who: 'ada', if: 'violets:done', from: 0.62, to: 0.86, slot: { at: P1, do: 'sit', sit: true, face: Math.PI / 2, note: 'On the pond bench with Tom. A.' } },
  { who: 'tom', if: 'violets:done', from: 0.62, to: 0.86, slot: { at: P2, do: 'sit', sit: true, face: Math.PI / 2, note: 'On the pond bench. T.' } },
];
export const SWEETHEARTS = { ada: P1, tom: P2 };
export const KNOCK_LINES = ['Coming!', 'Oh! Hello, Wren.', 'Just a tick!', 'Who is it? Oh, it\'s you.', 'Hang on, hang on...'];
// When the bell rings, everyone comes to the green: in a ring round it
export const BELL = { x: 56, z: 39 };

// ---------- the post ----------
/* A round is one bag from the post office. Each item: who it is for (`to`, a place), the
   address as written (lines; `_` is a smudge), and what is said at the door when it lands
   (`thanks`). `look`: 'riddle' when the address is a description, 'smudge' when the rain got
   at it. `if` keeps an item out of the bag unless something is true when the bag is made. */
export const ROUNDS = [
  {
    say: "Morning, Wren! Your first round. Five today: the names are on the gates, and nobody bites except the Reverend's puppy, and only bootlaces.",
    post: [
      { id: 'r1-hobb', kind: 'letter', to: 'rose', addr: ['Mrs N. Hobb', 'Rose Cottage', 'Green Road'], thanks: 'From my sister in Whitby! She writes every month, regular as bees.' },
      { id: 'r1-tom', kind: 'letter', to: 'forge', addr: ['T. Ashby Esq.', 'The Forge', 'Mill Lane'], thanks: "Another order for gate hinges. Ta, Wren. Mind the sparks." },
      { id: 'r1-lib', kind: 'letter', to: 'library', addr: ['The Librarian', 'Ashfield Library', 'High Street'], thanks: 'Overdue notices, going the wrong way. Someone has returned a book from 1962!' },
      { id: 'r1-school', kind: 'letter', to: 'school', addr: ['Miss P. Lark', 'Ashfield School', 'High Street'], thanks: 'A dozen faces press to the window and wave.' },
      { id: 'r1-pell', kind: 'parcel', to: 'no3', addr: ['Mr H. Pell', '3 Mill Lane'], thanks: "A tiny fishing rod! For Gregory. Only... Gregory's gone. Gone from his spot by the step. Have you seen him? Red hat, cheerful face, about so high." },
    ],
  },
  {
    say: "Six today. One of them's a puzzle: no name at all, just a description. Ashfield's like that.",
    post: [
      { id: 'r2-crumb', kind: 'parcel', to: 'bakery', addr: ['Mrs D. Crumb', "Crumb's Bakery", 'High Street'], thanks: "My new rolling pin, lovely. Here, Wren, while you're about: something keeps taking buns off my back step. Every morning, two gone! Could you have a look round the back?" },
      { id: 'r2-ada', kind: 'letter', to: 'library', addr: ['Miss A. Fairweather', 'The Library'], thanks: "Another one. No name, no stamp from away, and a pressed violet inside, again. Who on earth...? If you ever find out, Wren, you'll tell me?", note: 'No return address. It smells faintly of violets.' },
      { id: 'r2-bees', kind: 'letter', to: 'rose', look: 'riddle', addr: ['To the lady', 'who keeps the bees,', 'Ashfield'], thanks: "That's me! The bee society. They want my honey for the show." },
      { id: 'r2-bill', kind: 'letter', to: 'plough', addr: ['The Landlord', 'The Plough Inn'], thanks: 'The brewery, wanting money. They can wait till the quiz.' },
      { id: 'r2-farm', kind: 'letter', to: 'farm', addr: ['G. Patterson', 'Top Farm'], thanks: "Walked all the way up here? Good legs. The sheep say thank you." },
      { id: 'r2-kettle', kind: 'parcel', to: 'kettle', addr: ['Mrs J. Bramley', 'Kettle Cottage', 'High Street'], thanks: "Wool! Six balls of it. That's a jumper for the Reverend's puppy, whether he likes it or not." },
    ],
  },
  {
    say: "Before you go, Wren: I was clearing the old drawer and found these. Photographs, from Edith Marsh, who had this counter forty years before me. 'Stand where I stood', she's written. Whatever can she mean? Keep them; you walk more of Ashfield than anyone.",
    give: 'edith',
    post: [
      { id: 'r3-gale', kind: 'letter', to: 'vicarage', addr: ['The Revd. A. Gale', 'The Vicarage', 'Church Lane'], thanks: "The bishop asks why our clock says ten past four all day. Because it stopped, Bishop! Wren, you look nimble. Would you go up the tower and see what's wrong? Here's the key." },
      { id: 'r3-quill', kind: 'letter', to: 'pondview', look: 'smudge', addr: ['Mr R. Q_ill', 'P_nd V_ew'], thanks: 'A reply from the newspaper! They printed my letter about the potholes. Forty-first time lucky.' },
      { id: 'r3-dunn', kind: 'letter', to: 'no1', addr: ['Mr K. Dunn', '1 Mill Lane'], thanks: 'Seed catalogue. Lovely.' },
      { id: 'r3-ada2', kind: 'letter', to: 'library', if: '!violets:done', addr: ['Miss A. Fairweather', 'The Library'], thanks: 'Another violet. I keep them in a book. I have a whole chapter now.' },
      { id: 'r3-farm', kind: 'parcel', to: 'farm', addr: ['G. Patterson', 'Top Farm'], thanks: "New shears! The sheep don't look pleased." },
      { id: 'r3-lark', kind: 'letter', to: 'willow', look: 'riddle', addr: ['To the teacher at home:', 'the blue door,', 'north of the green'], thanks: "That's my door, clever you. A letter from my mother. She worries about my cat." },
    ],
  },
  {
    say: "Six again. And Miss Lark was in asking about her cat. That cat leads a double life, if you ask me.",
    post: [
      { id: 'r4-lark', kind: 'letter', to: 'willow', addr: ['Miss P. Lark', 'Willow Cottage'], thanks: "Wren! Marmalade's gone off again: every day she slips out and comes home smelling of bread and fish and smoke. Would you watch for her on your round, and take her picture wherever she turns up?" },
      { id: 'r4-buns', kind: 'parcel', to: 'vicarage', if: 'paws:done', addr: ['For Biscuit', 'c/o The Vicarage'], thanks: "Buns! From Mrs Crumb, 'for the little thief'. Biscuit, sit. Sit! Oh, he's eaten the label." },
      { id: 'r4-bill', kind: 'letter', to: 'plough', addr: ['The Plough Inn', 'High Street'], thanks: "The quiz questions! Don't look, Wren." },
      { id: 'r4-school', kind: 'parcel', to: 'school', addr: ['Class Two', 'Ashfield School'], thanks: "A box of seaside postcards from their pen-pals. The cheering could lift the roof." },
      { id: 'r4-tom', kind: 'letter', to: 'forge', look: 'riddle', addr: ['To the smith,', 'wherever the anvil rings'], thanks: "That'll be me, then. Clang." },
      { id: 'r4-pell', kind: 'letter', to: 'no3', addr: ['Mr H. Pell', '3 Mill Lane'], thanks: 'The Gnome Fanciers\' Gazette! Gregory might be in it.' },
    ],
  },
  {
    say: "Five. Nice and gentle. Have you noticed how many people are smiling at you now? That's the job, really.",
    post: [
      { id: 'r5-kettle', kind: 'letter', to: 'kettle', addr: ['Mrs J. Bramley', 'Kettle Cottage'], thanks: 'A knitting pattern for a dog jumper. Ha!' },
      { id: 'r5-ada', kind: 'letter', to: 'library', look: 'smudge', addr: ['Miss A. F_irw_ather', '_he L_br_ry'], thanks: 'The rain got at this one. It is a bill. The rain could have kept it.' },
      { id: 'r5-quill', kind: 'parcel', to: 'pondview', addr: ['Mr R. Quill', 'Pond View', 'Green Road'], thanks: 'Ink! Six bottles. Fear me, Parish Council.' },
      { id: 'r5-hobb', kind: 'parcel', to: 'rose', addr: ['Mrs N. Hobb', 'Rose Cottage'], thanks: 'A rosette from the show. Second! The bees will be furious.' },
      { id: 'r5-dunn', kind: 'letter', to: 'no1', look: 'riddle', addr: ['To the white door', 'on Mill Lane'], thanks: 'Mine, yes. How did you know? Oh, the door.' },
    ],
  },
  {
    say: "Last of the big rounds for this week. After this it's just the everyday post, whenever you want it.",
    post: [
      { id: 'r6-crumb', kind: 'letter', to: 'bakery', addr: ["Crumb's Bakery", 'High Street'], thanks: 'An order for the fete: two hundred scones. Two hundred!' },
      { id: 'r6-gale', kind: 'letter', to: 'vicarage', addr: ['The Revd. A. Gale', 'The Vicarage'], thanks: 'From the bishop again. Better-tempered, this one.' },
      { id: 'r6-patterson', kind: 'letter', to: 'farm', look: 'riddle', addr: ['To whoever owns', 'the scarecrow'], thanks: "Old Jack the scarecrow? That's ours. A fan letter. For a scarecrow." },
      { id: 'r6-bramley', kind: 'parcel', to: 'kettle', addr: ['Mrs J. Bramley', 'Kettle Cottage'], thanks: 'More wool. I may have a problem.' },
      { id: 'r6-lark', kind: 'letter', to: 'school', addr: ['Miss P. Lark', 'Ashfield School'], thanks: 'The children shout "post!" all at once, as if you were a celebrity.' },
    ],
  },
];
// After the six rounds, the everyday post: a few letters to houses picked at random
export const EVERYDAY = {
  says: [
    'The everyday post, Wren. No mysteries in it that I can see.',
    "A little bag today. Take your time; it's a lovely day for it.",
    "Here's today's. Mr Quill has written to the council again, I can tell by the envelope.",
  ],
  thanks: ['Thank you, Wren!', 'Ooh, post.', 'Lovely, ta.', "Just what I was waiting for.", 'You are a star.', 'Bills. Still, nice to see you.'],
  places: ['post', 'bakery', 'school', 'plough', 'kettle', 'library', 'rose', 'pondview', 'willow', 'no1', 'no3', 'forge', 'vicarage', 'farm'],
};
export const WRONG = [
  "Not ours, I'm afraid. Have another look at the address?",
  "That's not for us, Wren. Close, though!",
  'Hmm, not this door. Read it again?',
];

// ---------- the photographs ----------
/* Subjects the camera can catch: where (or a `moving` key the sim fills in), the furthest it
   reads from at the normal zoom (`range`), and `on`, a building to ignore when checking that
   nothing stands in the way (the clock is on the tower). `sight` puts it in the album's
   collection. `line` is what people say when shown a picture of it. */
export const SUBJECTS = {
  heron: { name: 'The heron', moving: true, y: 0.8, range: 12, sight: true, line: "The heron! He's been fishing that pond longer than I've been alive." },
  ducks: { name: 'Ducks on the pond', moving: true, y: 0.2, range: 12, sight: true, line: 'The ducks. Bossy things.' },
  cat: { name: 'Marmalade', moving: true, y: 0.3, range: 8, sight: true, line: "Miss Lark's Marmalade. She's everywhere, that cat." },
  biscuit: { name: 'Biscuit', moving: true, y: 0.3, range: 8, sight: true, line: "The Reverend's puppy! Mind your laces." },
  bees: { name: "Nan Hobb's bees", x: 24, y: 0.8, z: 35, range: 8, sight: true, line: 'Nan Hobb says they know everyone in the village by name.' },
  millwheel: { name: 'The mill wheel', x: 92.6, y: 2.5, z: 31, range: 22, on: 'mill', sight: true, line: "The old wheel still turns, though the mill's been shut since before the war." },
  clock: { name: 'The church clock', x: 45, y: 11.4, z: 12.9, range: 30, on: 'tower', sight: true, line: 'Ten past four, forever. Or until somebody mends it.' },
  phonebox: { name: 'The phone box', x: 61, y: 1.3, z: 58, range: 14, sight: true, line: "Nobody's rung from it since 1998. It's a library for seeds now." },
  postbox: { name: 'The postbox', x: 40, y: 0.8, z: 58.4, range: 9, sight: true, line: 'Where it all starts.' },
  memorial: { name: 'The memorial', x: 50, y: 1.5, z: 35, range: 14, sight: true, line: 'Every name on it has a family still in the village.' },
  willow: { name: 'The willow island', x: 49, y: 2.5, z: 45.6, range: 18, sight: true, line: 'You can only get out there on the stepping stones. The children dare each other.' },
  scarecrow: { name: 'The scarecrow', x: 9.5, y: 1.5, z: 44, range: 16, sight: true, line: "Old Jack. He's been wearing the farmer's grandad's hat since 1950." },
  sheep: { name: 'Sheep', moving: true, y: 0.6, range: 14, sight: true, line: 'Top Farm sheep. They escape every Whit Monday.' },
  pubsign: { name: "The Plough's sign", x: 55, y: 2.6, z: 64.6, range: 12, sight: true, line: "Bill painted that himself. The horse has six legs if you count." },
  gnomes: { name: "Mr Pell's gnomes", x: 83, y: 0.3, z: 39, range: 7, sight: true, line: 'Mr Pell has a name for every one.' },
  sweethearts: { name: 'Ada and Tom', moving: true, y: 1.2, range: 14, sight: true, line: "Ada and Tom, on the bench! About time, the whole village says." },
  bell: { name: 'The Ashfield bell', x: BELL.x, y: 2.4, z: BELL.z, range: 16, sight: true, line: "The bell! Ringing again after all these years." },
  // clues: not in the collection
  gnome: { name: 'Gregory the gnome', moving: true, y: 0.3, range: 9, line: "Gregory! Mr Pell's favourite. What's he doing out there?" },
  pawprints: { name: 'Floury pawprints', x: 31, y: 0.05, z: 75.6, range: 5, line: 'Little floury feet. Not a fox, too small and too bouncy.' },
  'biscuit-bun': { name: 'Biscuit, with a bun', moving: true, y: 0.3, range: 8, line: 'Is that a bun? Is that one of Mrs Crumb\'s buns?' },
  violets: { name: 'Violets', x: 72.6, y: 0.2, z: 45.4, range: 5, line: 'Sweet violets. Only Tom Ashby grows them; nobody else can be bothered.' },
  'cat@bakery': { name: 'Marmalade at the bakery', moving: true, y: 0.3, range: 8, line: 'At the bakery, after crumbs.' },
  'cat@forge': { name: 'Marmalade at the forge', moving: true, y: 0.3, range: 8, line: 'Warming her toes by the forge, cheeky thing.' },
  'cat@plough': { name: 'Marmalade at the Plough', moving: true, y: 0.3, range: 8, line: "On the Plough's step, waiting for scraps of fish." },
  'cat@mill': { name: 'Marmalade by the mill', moving: true, y: 0.3, range: 8, line: 'Down by the mill, watching the water.' },
};
export const SIGHTS = Object.keys(SUBJECTS).filter((k) => SUBJECTS[k].sight);

// Where the moving things go
export const HERON_SPOTS = [[42.6, 41.4], [53.9, 48.6], [44, 50.2]];
export const CAT_HOME = [58.5, 26.2];
export const CAT_SPOTS = [['cat@bakery', 31.5, 76], ['cat@forge', 78.8, 45.6], ['cat@plough', 66.2, 64.9], ['cat@mill', 97, 39.5]];
export const CAT_SIT = 30, CAT_SPEED = 2.6;
export const BISCUIT_SHED = [85.4, 16.2], BISCUIT_DOOR = [79.6, 16.4];
export const GNOME_ISLAND = [49.6, 45.2];
export const GNOME_HOME = [84.2, 38.7];
export const BENCH = [40.3, 44.6];
// Biscuit's floury trail, from the bakery's back step to the vicarage shed
export const PRINTS = [[30.5, 75.2], [36.5, 76], [36.5, 64.5], [38, 58], [38, 33], [52, 29.2], [78, 29], [78, 17.5], [84.6, 16.6]];
export const SHEEP_N = 6;

/* Edith Marsh's photographs: stand where she stood (within `near`), face the way she faced,
   and take the same picture. Each spot has a little carving she pointed at. Their order,
   I to IV, opens the mill. */
export const EDITH = [
  { n: 1, title: 'I. The tower, from the lychgate', x: 50, z: 19.6, yaw: 0.484, pitch: 0.2, mark: 'bird', where: 'a bird carved on the gatepost' },
  { n: 2, title: 'II. The island, from the bench', x: 41.2, z: 47, yaw: -1.446, pitch: -0.04, mark: 'fish', where: 'a fish cut into the arm of the bench' },
  { n: 3, title: 'III. The post office, from the green', x: 46, z: 56.2, yaw: Math.PI, pitch: 0.06, mark: 'key', where: 'a key scratched on the kerbstone' },
  { n: 4, title: 'IV. The mill, from the bridge', x: 90, z: 43, yaw: -0.686, pitch: 0.12, mark: 'wheel', where: 'a wheel cut into the bridge parapet' },
];
export const EDITH_NEAR = 2.4, EDITH_YAW = 0.24, EDITH_PITCH = 0.25;
export const SYMBOLS = ['bird', 'fish', 'key', 'wheel', 'star', 'heart'];
export const SYMBOL_ICON = { bird: '🐦', fish: '🐟', key: '🗝️', wheel: '☸️', star: '⭐', heart: '♥️' };
export const LOCK = EDITH.map((e) => e.mark);

/* The church clock: a row of pegs between the drive gear and the hands. Each gap is how far
   apart two pegs are; two gears mesh when their radii add up to the gap exactly. */
export const CLOCK = { drive: 2, hands: 3, gaps: [5, 4, 3, 5], sizes: [1, 2, 3] };

// ---------- the mysteries ----------
/* A case opens when `opens` holds (see cond() in sim.js), then its steps go one at a time.
   A step's goal: photo (a subject is in some photograph), photos (all of these), show (a
   photo of it shown to someone), take, give, deliver, solve (a puzzle), rephoto (all of
   Edith's spots), talk (speak to someone once the step is open), ring. `then` happens as
   the step is done: someone says something, post is added to the bag, a flag is set. */
export const CASES = [
  {
    id: 'gnome', title: 'The Gnome Who Went Walking', size: 'small', opens: 'd:r1-pell',
    steps: [
      { goal: { take: 'gnome' }, text: "Gregory, Mr Pell's favourite gnome, has gone from his step. Red hat, cheerful face. Have a look round the village: somewhere a gnome would never go on his own." },
      { goal: { give: 'gnome', to: 'pell' }, text: 'Found him, out on the willow island! Take Gregory home to Mr Pell at 3 Mill Lane.', then: { say: ['pell', "Gregory! On the island? Those ducks. Every spring they fancy a red hat. Thank you, Wren. He shall have his rod at once."] } },
    ],
  },
  {
    id: 'paws', title: 'Who Is Eating the Buns?', size: 'small', opens: 'd:r2-crumb',
    steps: [
      { goal: { photo: 'pawprints' }, text: "Two buns go from Mrs Crumb's back step every morning. Go round the back of the bakery and photograph whatever's been there." },
      { goal: { photo: 'biscuit-bun' }, text: "Floury pawprints, little and bouncy. They lead off across the village. Follow them and photograph the culprit, ideally mid-bun." },
      { goal: { show: 'biscuit-bun', to: 'crumb' }, text: 'Caught him: Biscuit, the vicarage puppy, with a bun in his mouth. Show Mrs Crumb the evidence.', then: { say: ['crumb', "Biscuit! The little monkey. Well, I can't be cross at that face. I'll send a bag of yesterday's up to the vicarage, then he needn't steal them."] } },
    ],
  },
  {
    id: 'violets', title: 'The Pressed Violets', size: 'small', opens: 'd:r2-ada',
    steps: [
      { goal: { photo: 'violets' }, text: "Someone keeps sending Ada Fairweather letters with no name, and a pressed violet inside. Violets don't grow just anywhere. Find where they grow in Ashfield, and photograph them." },
      { goal: { show: 'violets', to: 'ada' }, text: 'Sweet violets, in the bed by the Forge door. Show Ada.', then: { say: ['ada', "The Forge? Tom Ashby? Tom, who blushes when he asks for a book on welding? Oh. Oh! Wren, would you take him a reply?"], addPost: { id: 'ada-reply', kind: 'letter', to: 'forge', addr: ['Tom', 'The Forge'], note: 'In Ada\'s neat hand. It has a violet drawn on the back.', thanks: "From Ada? From Ada! She says... she says yes to tea. Wren, I could kiss you. I won't. But I could." } } },
      { goal: { deliver: 'ada-reply' }, text: "Ada has written a reply. Take it to Tom at the Forge." },
    ],
  },
  {
    id: 'clock', title: 'The Stopped Clock', size: 'big', opens: 'd:r3-gale',
    steps: [
      { goal: { solve: 'clock' }, text: "St Michael's clock stopped at ten past four. The Reverend gave you the key to the tower: go in by the tower door and get the gears turning again." },
      { goal: { talk: 'gale' }, text: 'The clock is going! Tell the Reverend.', then: { say: ['gale', "I heard it strike from the vestry. I nearly dropped the hymn books. Wren, the bishop will be speechless, which is a first."] } },
    ],
  },
  {
    id: 'cat', title: "Marmalade's Round", size: 'small', opens: 'd:r4-lark',
    steps: [
      { goal: { photos: ['cat@bakery', 'cat@forge', 'cat@plough', 'cat@mill'] }, text: "Miss Lark's cat slips out every day and comes home smelling of bread, fish and smoke. Watch for her on your round and photograph her in every place she visits. She doesn't stay long anywhere." },
      { goal: { talk: 'lark' }, text: 'Four places: the bakery, the Forge, the Plough and the mill. Tell Miss Lark.', then: { say: ['lark', "Bread, smoke, fish and the millpond. She's doing a round! Just like you, Wren. I think she's been learning from you."] } },
    ],
  },
  {
    id: 'edith', title: "Edith's Photographs", size: 'big', opens: 'edith',
    steps: [
      { goal: { rephoto: true }, text: "Four old photographs from Edith Marsh, postmistress for forty years, and a note: 'Stand where I stood.' Find each place, stand on Edith's spot, face her way, and take the same picture. (Hold one of her photos up in the viewfinder to line it up.)" },
      { goal: { solve: 'lock' }, text: "At every spot Edith had photographed a little carving: a bird, a fish, a key and a wheel, numbered I to IV. And the Old Mill's door has a lock of four picture dials..." },
      { goal: { talk: 'ottery' }, text: "Inside the mill, under sacking, is a church bell with ASHFIELD 1887 on its lip: the bell everyone said was melted down in the war. Edith hid it! Tell Mrs Ottery.", then: { say: ['ottery', "Edith's bell! Gran always said Edith wouldn't let them take it. Kept it forty years and told nobody. We'll hang it on the green, Wren, and you shall ring it."], flag: 'bell-up' } },
      { goal: { ring: true }, text: "They've hung the Ashfield bell in a frame on the green, by the memorial. Ring it." },
    ],
  },
];

// ---------- chat ----------
/* What people say when you talk to them. The last line whose `if` holds wins, so later
   lines come after earlier ones. */
export const TALK = {
  ottery: [
    { say: "The bag's on the counter when you're ready, Wren. No hurry. Post's patient." },
    { if: 'edith', say: "Edith knew every stone in this village. If she said stand where she stood, she meant it exactly." },
    { if: 'rang', say: "Listen to it! Edith would be so pleased. Forty years she kept that secret." },
  ],
  crumb: [
    { say: "Fresh scones at eleven, Wren. Postal workers get the burnt ones free." },
    { if: 'paws:done', say: "Biscuit sits at my door now and waits, like a gentleman. Bribery works." },
  ],
  gale: [
    { say: 'Bless you, Wren. Mind Biscuit; he eats bootlaces.' },
    { if: 'clock:done', say: 'Hear that? Quarter past. Lovely. I keep checking it like a new watch.' },
  ],
  ada: [
    { say: "The library's open whenever I'm in it, which is always. We have a book about postmen. It's very dull." },
    { if: 'violets:done', say: "Tom's reading poetry now. He reads it very loudly, as if it were an instruction manual. I adore him." },
  ],
  tom: [
    { say: 'Mind the forge, it bites. What can I do for you, Wren?' },
    { if: 'violets:done', say: "Ada says I'm to read a poem a week. This week's about a skylark. I made her a skylark, in iron." },
  ],
  pell: [
    { say: 'Good morning! This is Bartholomew, this is Ermintrude, this is Small Kevin...' },
    { if: 'gnome@1', say: "Any sign of Gregory? He's never wandered before. Gnomes are very loyal." },
    { if: 'gnome:done', say: "Gregory's had a terrible fright. He's fishing to calm his nerves." },
  ],
  hobb: [
    { say: "Speak nicely near the hives, dear. Bees can tell a cross word." },
    { if: 'gnome@0 !gnome:done', say: "A red hat on the pond island? I saw it from my window, but my knees don't do stepping stones." },
  ],
  lark: [
    { say: "Have you seen a ginger cat with ideas above her station?" },
    { if: 'cat:done', say: "A cat with a round. I've told the class. They want her on the stamps." },
  ],
  quill: [
    { say: 'I am writing to the council about the potholes. Again. Have you seen the potholes? Of course you have, you walk them.' },
    { if: 'edith', say: "Edith Marsh? I remember her. Camera round her neck, always. She photographed the same places every spring, she said, so she'd see what changed." },
  ],
  patterson: [
    { say: "Mind the gate, the sheep have opinions." },
    { if: 'edith', say: "Grandad said Edith Marsh used to come up to the mill with a wheelbarrow, during the war. Never said what was in it." },
  ],
  bill: [
    { say: 'Quiz is Thursday. The Post Office team is you and Mrs Ottery. She is ruthless.' },
    { if: 'rang', say: 'That bell! Drinks on the house. Well, a drink. On the house.' },
  ],
  bramley: [
    { say: "I'm knitting the whole village jumpers. You're next, Wren. What's your favourite colour? Don't answer, it's going to be mustard." },
  ],
  dunn: [
    { say: "Quiet out here by the lane. Just the mill wheel going round, and Pell talking to his gnomes." },
    { if: 'edith', say: "Edith's photographs? The mill's been padlocked my whole life. Funny old lock, pictures instead of numbers." },
  ],
};
export const VOICE_LINES = { children: 'A great cheer of "POST!" comes from the classroom window.' };

// ---------- the first visit ----------
export const START = { x: 46, z: 61.6, face: Math.PI };
