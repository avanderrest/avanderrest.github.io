/* Gift Finder: the rules. No page access: this runs in Node for the tests.

   Twenty questions, all multiple choice. A few broad ones (who, age, occasion, budget), then
   what they enjoy, then one narrower question per interest (Exercise -> The gym -> what
   they do there). Then the Akinator move: "what sort of gift?" is asked only when the ideas
   still in the running split across its answers, and only with the answers that would
   actually separate them. The last narrowing happens on the idea itself: a yoga mat offers
   "cushioning / grip / light / natural" as chips, and the chosen one sharpens the search
   phrase the shop links use ("extra thick 8mm yoga mat").

   Live data is the page's job: for memoirs the sim names the shelf ({ subjects }), and the
   view asks Open Library for its newest books. */

// ---------- constants ----------

export const SAVE_KEY = 'gift-finder-save-v2';
export const OLD_KEYS = ['gift-finder-save-v1'];
export const SHOW = 6;          // ideas on the results page
export const PER_ROOT = 2;      // at most this many ideas from one interest
export const SPLIT_TOP = 12;    // the "what sort of gift" question looks at this many leaders

export const REL = [['partner', 'My partner'], ['parent', 'A parent'], ['grand', 'A grandparent'], ['friend', 'A friend'], ['sib', 'A brother or sister'], ['kid', 'A child'], ['work', 'A colleague']];
export const AGE = [['k', 'Under 13'], ['t', '13–17'], ['y', '18–34'], ['m', '35–59'], ['s', '60 or over']];
export const OCC = [['b', 'Birthday'], ['a', 'Anniversary'], ['h', 'Christmas or the holidays'], ['t', 'Saying thank you'], ['w', 'Housewarming'], ['j', 'Just because']];
export const BUD = [[0, 15], [15, 40], [40, 100], [100, 250], [250, 1000]];
export const INT = [['read', 'Reading'], ['fit', 'Exercise and fitness'], ['cook', 'Food and drink'], ['garden', 'Gardening'], ['out', 'The outdoors'], ['game', 'Games and puzzles'], ['craft', 'Making and crafts'], ['music', 'Music'], ['tech', 'Gadgets'], ['travel', 'Travel'], ['relax', 'Unwinding at home'], ['style', 'Clothes, jewellery and looking good']];
export const NEED = [['use', 'Something to use'], ['wear', 'Something to wear'], ['do', 'Something to do: a class, a day out, tickets'], ['read', 'Something to read'], ['treat', 'A treat to enjoy and use up'], ['personal', 'Something personal, made for them']];
export const CAT = { books: 'Books', clothing: 'Clothes and accessories', beauty: 'Toiletries and pampering', gadgets: 'Gadgets', experiences: 'Experiences and days out', food: 'Food and drink', home: 'Things for the home', jewellery: 'Jewellery', plants: 'Plants and garden', personal: 'Personalised gifts', toys: 'Games and craft kits', cards: 'Gift cards and vouchers' };
const OCB = { a: { personal: 2, jewellery: 2, experiences: 2 }, t: { food: 2, plants: 2, cards: 1 }, w: { home: 2, plants: 2, food: 2 }, h: { food: 1, home: 1, toys: 1 } };

/* The questions, in the order they are asked. `when(a)` says whether it applies given the
   answers so far; `root` is the interest a follow-up belongs to. Follow-ups get a "Not sure"
   option, which leaves the answer empty: nothing is ruled out. `adaptive` questions are
   asked only when their answers would split the leading ideas. */
const has = (a, i) => (a.int || []).includes(i);
export const QUESTIONS = [
  { id: 'who', t: 'Who is the gift for?', o: REL },
  { id: 'age', t: 'How old are they?', o: AGE },
  { id: 'occ', t: 'What’s the occasion?', o: OCC },
  { id: 'budget', t: 'What’s your budget?', budget: true },
  { id: 'int', t: 'What do they enjoy in their free time?', s: 'Pick as many as fit.', multi: true, o: INT },

  { id: 'read', root: 'read', t: 'What do they like to read?', o: [['life', 'Memoirs and biographies'], ['crime', 'Crime and thrillers'], ['fiction', 'Novels'], ['hist', 'History'], ['food', 'Cookery books'], ['nature', 'Nature and the outdoors']] },
  { id: 'lives', root: 'read', when: (a) => a.read === 'life', t: 'Whose life stories do they enjoy?', s: 'We’ll look up the newest ones.', o: [['stage', 'Actors and the stage'], ['tv', 'Comedians and TV'], ['music', 'Musicians'], ['sport', 'Sport'], ['politics', 'Politics and public life'], ['explore', 'Explorers and the natural world']] },
  { id: 'rfmt', root: 'read', t: 'How do they read?', o: [['paper', 'Paper books'], ['ebook', 'On an e-reader'], ['audio', 'Listening to audiobooks']] },
  { id: 'fit', root: 'fit', t: 'What kind of exercise?', o: [['walk', 'Walking'], ['run', 'Running'], ['gym', 'The gym'], ['yoga', 'Yoga or pilates'], ['swim', 'Swimming'], ['cycle', 'Cycling']] },
  { id: 'gym', root: 'fit', when: (a) => a.fit === 'gym', t: 'What do they do at the gym?', o: [['weights', 'Weights'], ['cardio', 'Treadmills, bikes and rowers'], ['classes', 'Classes: spin, dance, circuits'], ['yoga', 'Yoga or pilates classes'], ['swim', 'Swimming']] },
  { id: 'cook', root: 'cook', t: 'Which part of food and drink?', o: [['bake', 'Baking'], ['every', 'Everyday cooking'], ['world', 'Food from around the world'], ['coffee', 'Coffee'], ['tea', 'Tea'], ['drinks', 'Wine, gin or cocktails']] },
  { id: 'garden', root: 'garden', t: 'What do they grow?', o: [['veg', 'Fruit and veg'], ['flowers', 'Flowers and borders'], ['house', 'Houseplants'], ['birds', 'It’s more the birds and wildlife']] },
  { id: 'out', root: 'out', t: 'What do they do outdoors?', o: [['walk', 'Walking and hiking'], ['camp', 'Camping'], ['water', 'On the water'], ['stars', 'Stargazing and wildlife']] },
  { id: 'game', root: 'game', t: 'Which kind of games?', o: [['board', 'Board and card games'], ['video', 'Video games'], ['puzzle', 'Jigsaws'], ['words', 'Crosswords and word games']] },
  { id: 'players', root: 'game', when: (a) => a.game === 'board', t: 'Who do they play with?', o: [['two', 'Mostly one other person'], ['group', 'Family and friends'], ['solo', 'On their own']] },
  { id: 'craft', root: 'craft', t: 'What do they make?', o: [['knit', 'Knitting and crochet'], ['sew', 'Sewing and embroidery'], ['paint', 'Drawing and painting'], ['clay', 'Pottery'], ['paper', 'Journals and paper crafts']] },
  { id: 'music', root: 'music', t: 'How do they enjoy music?', o: [['listen', 'Listening at home'], ['live', 'Going to see it live'], ['play', 'Playing an instrument']] },
  { id: 'tech', root: 'tech', t: 'Which kind of gadgets?', o: [['phone', 'Phone accessories'], ['home', 'Smart home'], ['photo', 'Photography'], ['audio', 'Headphones and speakers']] },
  { id: 'travel', root: 'travel', t: 'What kind of trips?', o: [['city', 'City breaks'], ['beach', 'Beach holidays'], ['active', 'Walking holidays'], ['far', 'Long-haul adventures']] },
  { id: 'relax', root: 'relax', t: 'How do they unwind?', o: [['bath', 'Baths and pampering'], ['cosy', 'Cosy nights in'], ['scent', 'Candles and scent'], ['calm', 'Meditation and better sleep']] },
  { id: 'look', root: 'style', t: 'What do they care about most?', o: [['jewel', 'Jewellery and watches'], ['acc', 'Scarves, bags and accessories'], ['skin', 'Skincare and grooming'], ['scent', 'Fragrance']] },

  { id: 'need', adaptive: true, t: 'What sort of gift would suit them?', s: 'Only the kinds still in the running are shown.', o: NEED },
  { id: 'past', t: 'Has a gift gone down well, or badly, before?', s: 'Optional. Mark only the kinds you remember.', past: true },
];
const QBY = Object.fromEntries(QUESTIONS.map((q) => [q.id, q]));
for (const q of QUESTIONS) if ((q.root || q.adaptive) && q.o) q.o = [...q.o, ['', 'Not sure']];
// how many answered questions of the same interest come before this one
const depth = (qid, a) => {
  const i = QUESTIONS.findIndex((q) => q.id === qid), r = QBY[qid].root;
  return QUESTIONS.slice(0, i).filter((q) => q.root === r && q.o && a[q.id] != null && a[q.id] !== '').length;
};

/* Chips on an idea's card: one more choice that sharpens its shop search. `d` is the
   search words when nothing is chosen. The idea's search has `{r}` where they go. */
export const REFINE = {
  'yoga-mat': { t: 'What matters most in a mat?', d: '', o: [['thick', 'Cushioning for knees', 'extra thick 8mm'], ['grip', 'Grip', 'non-slip grip'], ['light', 'Light to carry', 'lightweight travel'], ['eco', 'Natural materials', 'cork natural rubber']] },
  'compact-binoculars': { t: 'For what?', d: 'compact', o: [['pocket', 'A pocket on walks', 'compact 8x25'], ['birds', 'Birdwatching', '8x42 birdwatching'], ['specs', 'They wear glasses', 'long eye relief 8x32']] },
  'cashmere-blend-scarf': { t: 'Which feel?', d: 'cashmere blend', o: [['cashmere', 'Softest', 'cashmere'], ['merino', 'Warmest', 'merino wool'], ['silk', 'Light and smart', 'silk']] },
  'classic-watch': { t: 'Which kind?', d: 'classic minimalist', o: [['hands', 'Classic, with hands', 'classic minimalist analogue'], ['solar', 'Never needs a battery', 'solar powered'], ['smart', 'A smartwatch', 'smartwatch']] },
  'houseplant-in-a-ceramic-pot': { t: 'Which kind?', d: '', o: [['easy', 'Hard to kill', 'easy care low light'], ['pets', 'Safe with pets', 'pet safe'], ['big', 'A big statement', 'large statement'], ['flower', 'Flowering', 'flowering'] ] },
  '1000-piece-jigsaw': { t: 'Which picture?', d: '', o: [['art', 'Famous paintings', 'fine art'], ['places', 'Places and landscapes', 'landscape'], ['animals', 'Animals', 'animal'], ['retro', 'Nostalgic scenes', 'nostalgic'] ] },
  'chef-s-knife': { t: 'Which style?', d: '', o: [['german', 'Sturdy, German', 'German steel'], ['japanese', 'Light and razor-sharp, Japanese', 'Japanese gyuto']] },
  'engraved-pendant': { t: 'Which metal?', d: '', o: [['silver', 'Silver', 'sterling silver'], ['gold', 'Gold', 'gold'], ['rose', 'Rose gold', 'rose gold']] },
  'wireless-earbuds': { t: 'For what?', d: 'noise cancelling', o: [['quiet', 'Shutting out noise', 'noise cancelling'], ['sport', 'Staying put while exercising', 'sports'], ['value', 'Good value', 'budget']] },
};

/* The catalogue. One line per idea:
   name | description | category | low | high | path | search | gift style | ages
   `path` is `question=answer` pairs; answers separated by commas when several fit, `;`
   joins the answers one route needs and `/` separates routes. `search` is what the shop
   links search for. Ages default to 13 and up (k under 13, t teens, y 18-34, m 35-59,
   s 60+). The gift style (useful, treat, experience, personal) and the category decide
   which "sort of gift" an idea is. */
const LINES = `
Newest crime thriller in hardback|The one topping the charts this month, with a good bookmark.|books|12|25|read=crime|new crime thriller hardback bestseller|treat|
Classic crime collection|A handsome set of golden-age mysteries for the shelf.|books|25|70|read=crime|Agatha Christie hardback collection|treat|
Murder mystery party game|A boxed whodunnit for a dinner party of six or eight.|toys|20|35|read=crime|murder mystery dinner party game|experience|yms
Prize-winning novel|This year’s Booker or Women’s Prize shortlist, in hardback.|books|10|25|read=fiction|Booker Prize shortlist hardback|treat|
Signed first edition|A signed copy of a new novel by an author they read.|books|25|80|read=fiction|signed first edition novel|personal|
Fiction subscription|A surprise novel through the door each month for three months.|books|40|120|read=fiction,crime|monthly book subscription gift fiction|treat|
Bestselling memoir|A life story everyone is talking about, in hardback.|books|10|25|read=life|bestselling memoir hardback|treat|
Illustrated history|A big, beautiful hardback on a period they love.|books|20|45|read=hist|illustrated history book hardback|useful|
Historic houses membership|A year of free entry to castles, houses and gardens.|experiences|60|130|read=hist|National Trust gift membership|experience|yms
A favourite chef’s new cookbook|The newest book from a cook they already trust.|books|15|35|read=food|new cookbook hardback bestseller|useful|
Nature writing|A beautifully written book about the wild, for a slow afternoon.|books|10|25|read=nature|nature writing hardback|treat|
Kindle Paperwhite|A waterproof, backlit e-reader that holds thousands of books.|gadgets|120|170|rfmt=ebook|Kindle Paperwhite|useful|
E-reader case|A folio case that wakes and sleeps the e-reader.|gadgets|12|35|rfmt=ebook|Kindle Paperwhite case|useful|
Audiobook membership|Three months of audiobooks, a book a month to keep.|cards|25|80|rfmt=audio|Audible gift membership|treat|
Open-ear headphones|Bone-conduction headphones for audiobooks on a walk.|gadgets|50|130|rfmt=audio/fit=walk,run|bone conduction headphones|useful|
Rechargeable book light|A clip-on light that won’t keep anyone else awake.|home|10|25|rfmt=paper|rechargeable clip on book light|useful|
Book token|Lets them choose in any bookshop.|cards|10|100|int=read|National Book Tokens gift card|useful|ktyms
Reading journal|A notebook to log every book, with space for thoughts.|personal|10|20|int=read|reading journal book log|personal|
Yoga mat|A mat chosen for what they need from it.|home|25|90|fit=yoga/gym=yoga|{r} yoga mat|useful|tyms
Cork blocks and a strap|Steady support for the poses that don’t come easily yet.|home|15|35|fit=yoga/gym=yoga|cork yoga blocks and strap set|useful|tyms
Yoga bolster|A firm, buckwheat-filled cushion for restorative poses.|home|30|60|fit=yoga/gym=yoga|yoga bolster buckwheat|treat|tyms
Yoga class pass|A block of classes at a studio near them.|experiences|40|120|fit=yoga/gym=yoga|yoga class pass gift voucher|experience|tyms
Yoga retreat day|A day away with classes, a good lunch and nothing else to do.|experiences|80|250|fit=yoga/gym=yoga|yoga retreat day gift voucher|experience|yms
Yoga leggings and top|Soft, high-waisted and fine to wear all day.|clothing|35|90|fit=yoga/gym=yoga|high waisted yoga leggings|useful|tyms
Mat carry bag|A sling bag for the mat and a water bottle.|clothing|15|35|fit=yoga/gym=yoga|yoga mat carry bag|useful|tyms
Hi-vis vest and head torch|To keep running when the evenings draw in.|clothing|25|50|fit=run|running head torch rechargeable|useful|tyms
GPS running watch|Pace, distance and heart rate, and maps of every route.|gadgets|120|300|fit=run,cycle|GPS running watch|useful|tyms
Running belt|Holds a phone and keys without bouncing.|clothing|10|25|fit=run|running belt phone|useful|tyms
Race entry|Their next 10k or half marathon, paid for.|experiences|20|60|fit=run|10k race entry gift|experience|tyms
Walking poles|Light, folding poles that save the knees on hills.|gadgets|25|70|fit=walk/out=walk|folding walking poles|useful|yms
Merino walking socks|Two pairs that don’t rub or smell after a long day.|clothing|15|35|fit=walk/out=walk|merino walking socks|useful|tyms
Insulated flask and mug|Keeps tea hot all day on walks and in the car.|gadgets|20|45|fit=walk/out=walk,camp|insulated flask and cup|useful|tyms
Anti-fog goggles|Clear goggles that don’t mist up halfway down the pool.|clothing|15|35|fit=swim/gym=swim|anti fog swimming goggles|useful|ktyms
Waterproof swim headphones|Music or podcasts for lengths that go by faster.|gadgets|60|150|fit=swim/gym=swim|waterproof swimming headphones|treat|tyms
Changing robe|A warm, waterproof robe for cold-water swims and beaches.|clothing|40|150|fit=swim/gym=swim/out=water|changing robe waterproof|useful|tyms
Bike light set|Bright, rechargeable front and back lights.|gadgets|20|60|fit=cycle|rechargeable bike light set|useful|tyms
Bike multi-tool|Every allen key and a chain tool, in a pocket.|gadgets|15|40|fit=cycle|bike multi tool|useful|tyms
Massage gun|A percussion massager for sore legs and shoulders.|gadgets|50|150|fit=gym,run,cycle|massage gun|treat|yms
Foam roller and stretch band|For the stretching everyone means to do.|home|15|35|fit=gym,run,yoga|foam roller and resistance bands|useful|tyms
Gym bag with a shoe pocket|Room for kit, a towel and trainers kept apart.|clothing|25|60|fit=gym|gym bag with shoe compartment|useful|tyms
Lifting gloves and wrist wraps|Better grip and steadier wrists on heavy days.|clothing|15|30|gym=weights|weightlifting gloves and wrist wraps|useful|tyms
Grip socks for classes|Non-slip socks for pilates, barre and yoga.|clothing|10|20|gym=yoga,classes/fit=yoga|pilates grip socks|useful|tyms
Insulated water bottle|Stays cold through a whole class or a long ride.|gadgets|15|35|fit=gym,run,cycle|insulated stainless steel water bottle 750ml|useful|ktyms
Personal training sessions|A few sessions with a trainer for a plan of their own.|experiences|50|200|fit=gym|personal training sessions gift voucher|experience|tyms
Fitness tracker|Steps, sleep and workouts at a glance.|gadgets|50|200|int=fit,tech|fitness tracker|useful|tyms
Stand mixer|Does the creaming and kneading while they do something else.|home|150|450|cook=bake|stand mixer|useful|yms
Baking class|A morning learning bread, pastry or cake decorating.|experiences|50|150|cook=bake|baking class gift voucher|experience|tyms
Sourdough starter kit|A live starter, a proving basket and a scraper.|food|20|40|cook=bake|sourdough starter kit banneton|useful|yms
Good vanilla and spices|Proper vanilla pods and baking spices in a gift tin.|food|10|25|cook=bake|vanilla pods gift set|treat|yms
Cast-iron casserole|A pot for stews, bread and decades of Sundays.|home|50|250|cook=every|cast iron casserole dish|useful|yms
Chef’s knife|One properly sharp knife, the one they’ll reach for daily.|home|40|150|cook=every|{r} chef's knife 20cm|useful|yms
Olive oil tasting set|Single-estate oils to cook with and dip bread in.|food|15|40|cook=every,world|olive oil gift set|treat|yms
Spice kit subscription|A new cuisine each month, with recipes.|food|20|60|cook=world|spice kit subscription|treat|yms
Pasta machine|For fresh pasta on a Sunday afternoon.|home|30|80|cook=world|pasta machine|useful|yms
Cookery class|A few hours learning a cuisine they love, with a meal at the end.|experiences|40|120|cook=world,every|cookery class gift voucher|experience|tyms
Pour-over coffee set|A dripper, server and filters for a proper morning cup.|home|25|60|cook=coffee|pour over coffee set|useful|yms
Coffee subscription|Fresh beans from a different roaster each month.|food|25|60|cook=coffee|coffee subscription gift|treat|yms
Hand coffee grinder|Fresh-ground coffee, quietly.|home|30|100|cook=coffee|manual coffee grinder|useful|yms
Loose-leaf tea sampler|A tasting set of single-origin and blended teas.|food|12|35|cook=tea|loose leaf tea gift set|treat|tyms
Teapot with infuser|A glass or cast-iron pot for loose tea.|home|20|50|cook=tea|teapot with infuser|useful|yms
Afternoon tea for two|Sandwiches, scones and cake somewhere lovely.|experiences|40|100|cook=tea|afternoon tea for two gift voucher|experience|tyms
Gin tasting set|Six miniatures and tonics to find a favourite.|food|25|50|cook=drinks|gin tasting gift set|treat|yms
Wine tasting|A tutored tasting at a vineyard or wine bar.|experiences|40|120|cook=drinks|wine tasting experience gift|experience|yms
Cocktail kit|A shaker, jigger and the recipes to use them.|home|25|70|cook=drinks|cocktail making kit|treat|yms
Raised bed kit|A wooden bed that’s kinder on the back.|plants|40|120|garden=veg|wooden raised bed kit|useful|yms
Heritage seed collection|Unusual tomatoes, beans and salads to grow from seed.|plants|10|25|garden=veg|heritage vegetable seed collection|useful|tyms
Bulb collection|Spring bulbs chosen to flower one after another.|plants|15|40|garden=flowers|spring bulb collection|useful|tyms
A rose with the right name|A rose bush named for a person or occasion that means something.|plants|20|40|garden=flowers|rose bush gift named variety|personal|yms
Kneeler and seat|Flips from a padded kneeler to a seat, with handles to get up.|plants|25|45|int=garden|garden kneeler seat|useful|ms
Good secateurs|A pair that cuts cleanly for twenty years.|plants|30|80|int=garden|bypass secateurs|useful|yms
Gardening gloves|Thorn-proof gloves that still let them feel the soil.|clothing|15|30|int=garden|thornproof gardening gloves|useful|tyms
Houseplant in a ceramic pot|A hardy plant that forgives missed waterings.|plants|15|60|garden=house|{r} houseplant in a ceramic pot|useful|tyms
Plant subscription|A new houseplant each month, with care cards.|plants|30|80|garden=house|houseplant subscription|treat|yms
Bird feeder camera|Photos and video of every visitor to the feeder.|gadgets|60|180|garden=birds/out=stars|bird feeder camera|treat|tyms
Bird feeding station|Feeders, a tray and a season of seed.|plants|20|60|garden=birds|bird feeding station|useful|ktyms
Compact binoculars|Light enough to take on every walk.|gadgets|50|150|out=stars,walk/garden=birds|{r} binoculars|useful|tyms
Beginner telescope|Moon craters and Saturn’s rings from the garden.|gadgets|100|250|out=stars|beginner telescope|treat|ktyms
Personalised walking map|A map of their own area, centred on their home.|personal|30|60|out=walk|personalised OS map|personal|yms
Camping lantern|A rechargeable lantern that also charges a phone.|gadgets|20|50|out=camp|rechargeable camping lantern|useful|tyms
Camping hammock|Packs to the size of a grapefruit, holds two.|gadgets|25|70|out=camp|camping hammock|treat|tyms
Kayak or paddleboard lesson|A morning on the water with an instructor.|experiences|40|120|out=water|paddleboard lesson gift voucher|experience|tyms
Dry bag|Keeps the phone and a jumper dry on the water.|gadgets|15|30|out=water|roll top dry bag|useful|ktyms
Guided hike|A day out with a local guide and nothing to plan.|experiences|35|100|out=walk|guided hike experience gift|experience|tyms
Two-player card game|Quick, clever games made for two, like Jaipur or Lost Cities.|toys|15|30|players=two|two player card game Jaipur|treat|tyms
Party game|Big laughs for groups, like Codenames or Wavelength.|toys|15|35|players=group|party board game Codenames|treat|tyms
Co-operative board game|Everyone wins or loses together, like Pandemic.|toys|25|50|players=group,two|cooperative board game Pandemic|treat|tyms
Solo puzzle game|A board game that plays well alone, like Wingspan.|toys|30|60|players=solo|Wingspan board game|treat|tyms
Game controller|A comfortable pad for their console or PC.|gadgets|40|90|game=video|wireless game controller|useful|tym
Console gift card|Credit for their next game.|cards|15|80|game=video|PlayStation Nintendo Xbox gift card|useful|ktym
Retro mini console|Pre-loaded classics on a plug-and-play box.|gadgets|50|130|game=video|retro mini console|treat|tym
1000-piece jigsaw|A good-quality puzzle with a picture worth doing.|toys|15|30|game=puzzle|1000 piece {r} jigsaw puzzle|treat|tyms
Wooden jigsaw|A laser-cut wooden puzzle with whimsy pieces.|toys|40|120|game=puzzle|Wentworth wooden jigsaw|treat|yms
Crossword collection|A year of cryptic crosswords in one book.|books|8|20|game=words|cryptic crossword book collection|useful|yms
Deluxe Scrabble|The turntable board with the raised grid.|toys|40|120|game=words|Scrabble deluxe edition turntable|treat|tyms
Bananagrams|Fast word tiles in a zip pouch, for anywhere.|toys|10|20|game=words|Bananagrams|treat|ktyms
Luxury yarn kit|Everything for one beautiful project in good wool.|toys|25|60|craft=knit|knitting kit luxury yarn|treat|tyms
Wooden needle set|Interchangeable circular needles in a roll.|toys|30|80|craft=knit|interchangeable circular knitting needle set|useful|yms
Embroidery kit|A modern pattern, hoop, threads and needle.|toys|15|35|craft=sew|modern embroidery kit|treat|tyms
Sewing class|A day making a first garment or cushion.|experiences|50|130|craft=sew|sewing class gift voucher|experience|tyms
Watercolour travel tin|Paints, brushes and a pad in a pocket-size tin.|toys|20|60|craft=paint|watercolour travel set|treat|tyms
Art class|A life-drawing or painting class with an artist.|experiences|40|120|craft=paint|art class gift voucher|experience|tyms
Pottery workshop|Throw a bowl on the wheel and take it home.|experiences|40|90|craft=clay|pottery wheel class gift voucher|experience|tyms
Air-dry clay kit|Clay, tools and ideas, no kiln needed.|toys|15|30|craft=clay|air dry clay kit|treat|ktyms
Calligraphy starter kit|Pens, ink and practice sheets.|toys|15|35|craft=paper|modern calligraphy kit|treat|tyms
Leather journal with their initials|A refillable notebook that wears in nicely.|personal|20|50|craft=paper|personalised leather journal|personal|tyms
Turntable|A Bluetooth-ready record player to start a vinyl shelf.|gadgets|80|250|music=listen|bluetooth turntable|treat|yms
Record voucher|For a record shop, to pick their own albums.|cards|20|60|music=listen|record shop gift card|useful|tyms
Concert or gig tickets|Tickets to an artist or venue they already rave about.|experiences|40|150|music=live|concert tickets|experience|tyms
Theatre tickets|A musical or play they’ve been meaning to see.|experiences|50|200|music=live|theatre tickets gift voucher|experience|tyms
Lessons voucher|A block of lessons on their instrument, or a new one.|experiences|40|150|music=play|music lessons gift voucher|experience|ktyms
Instrument accessories|New strings, a tuner and a stand.|gadgets|15|50|music=play|clip on tuner and guitar strings|useful|tyms
Wireless earbuds|Noise-cancelling pair for commutes, workouts and calls.|gadgets|40|200|tech=audio/music=listen/gym=cardio,weights,classes|{r} wireless earbuds|useful|tyms
Smart speaker|Music, timers and the radio for the kitchen.|gadgets|30|100|tech=home/music=listen|smart speaker|useful|yms
Smart bulbs|Lights they can dim from the sofa or a phone.|gadgets|25|60|tech=home|smart bulbs starter kit|useful|yms
Power bank and item tracker|No more dead phones or lost keys.|gadgets|20|60|tech=phone/travel=city,far|power bank and AirTag key finder|useful|tyms
Wireless charging stand|Charges a phone and earbuds at the bedside.|gadgets|20|50|tech=phone|wireless charging stand|useful|tyms
Instant camera|Prints photos on the spot, great for parties and trips.|gadgets|60|100|tech=photo|instax instant camera|treat|tyms
Photography course|A day learning to take the camera off auto.|experiences|50|150|tech=photo|photography course gift voucher|experience|tyms
Weekend getaway voucher|One or two nights somewhere new.|experiences|100|400|travel=city,beach|weekend break gift voucher|experience|yms
Packing cubes and luggage tags|Keeps a suitcase organised on every trip.|gadgets|15|40|travel=city,far,beach|packing cubes set|useful|tyms
Scratch-off world map|Mark off every place they have been.|home|15|35|travel=far,city|scratch off world map|personal|tyms
Noise-cancelling headphones|Quiet on long flights and trains.|gadgets|100|300|travel=far/tech=audio|noise cancelling over ear headphones|useful|tyms
Turkish beach towel|Light, fast-drying and doubles as a scarf.|home|20|40|travel=beach|turkish hammam towel|useful|tyms
Walking holiday guidebook and rucksack|A trail guide and a daypack for it.|gadgets|40|120|travel=active|day hiking rucksack 20l|useful|tyms
Bath gift set|Oils, salts and a good soap.|beauty|15|40|relax=bath|luxury bath gift set|treat|tyms
Spa day voucher|Time to switch off, treatments included.|experiences|40|200|relax=bath|spa day gift voucher|treat|yms
Waffle dressing gown|Light, soft and spa-like.|clothing|30|80|relax=bath,cosy|waffle dressing gown|treat|tyms
Weighted blanket|A heavy, calming blanket for the sofa.|home|40|120|relax=cosy,calm|weighted blanket|treat|tyms
Sheepskin slippers|Warm, moulded to the foot, and long-lasting.|clothing|40|100|relax=cosy|sheepskin slippers|treat|yms
Cashmere bed socks|The softest thing they’ll own.|clothing|20|50|relax=cosy|cashmere bed socks|treat|yms
Candle and diffuser set|A subtle scent for the home.|home|15|50|relax=scent|luxury scented candle gift set|treat|tyms
Sunrise alarm clock|Wakes them with light that slowly brightens.|gadgets|40|120|relax=calm|sunrise alarm clock|useful|yms
Silk pillowcase|Kinder to hair and skin, and feels lovely.|home|30|80|relax=calm/look=skin|mulberry silk pillowcase|treat|yms
Engraved pendant|A necklace with a name, date or short message.|jewellery|40|180|look=jewel|{r} engraved pendant necklace|personal|tyms
Birthstone earrings|Small studs in their birth month’s stone.|jewellery|30|150|look=jewel|birthstone stud earrings|personal|tyms
Classic watch|A clean-faced everyday watch that won’t date.|jewellery|60|300|look=jewel|{r} watch|useful|tyms
Cashmere-blend scarf|Soft, warm and goes with everything.|clothing|30|150|look=acc|{r} scarf|treat|yms
Leather cardholder|Slim, tough and nicer with age.|clothing|25|100|look=acc|leather cardholder|useful|tyms
Skincare gift set|A cleanser, serum and cream from one good range.|beauty|25|90|look=skin|skincare gift set|treat|tyms
Fragrance discovery set|Miniatures to find a new signature scent.|beauty|25|90|look=scent|fragrance discovery set|treat|yms
Personalised star map|The night sky from a date and place that matters.|personal|25|70||personalised star map print|personal|yms
Custom photo book|Favourite family photos turned into a hardback keepsake.|personal|20|60||personalised photo book|personal|ktyms
Digital photo frame|Family can send new photos to it from their phones.|gadgets|60|150||wifi digital photo frame|personal|ms
Chocolate truffle box|Hand-made truffles in a gift box.|food|15|45||luxury chocolate truffles gift box|treat|ktyms
Open-loop gift card|Lets them choose, and works almost anywhere.|cards|10|200||gift card|useful|tyms
Science experiment kit|Safe, hands-on experiments with real results.|toys|15|40|int=tech,craft|kids science experiment kit|useful|kt
Art and craft box|Paper, pens, stickers and glue for rainy days.|toys|12|35|int=craft|kids craft box|treat|k
Building brick set|A detailed set that rewards an afternoon of focus.|toys|15|150|int=game,craft|LEGO set|treat|ktyms
Explorer kit and kite|Magnifier, compass and a kite for outdoors.|toys|10|30|int=out|kids explorer kit|useful|k
Soft toy|A huggable character to take everywhere.|toys|10|30||soft toy|treat|k
Illustrated story book|A picture book made for reading aloud.|books|8|20|int=read|picture book|treat|k
`;

const slug = (s) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const needOf = (c, st) => (st === 'personal' ? 'personal' : c === 'experiences' ? 'do' : c === 'clothing' || c === 'jewellery' ? 'wear'
  : c === 'books' ? 'read' : c === 'food' || c === 'beauty' ? 'treat' : c === 'cards' ? 'any' : 'use');
export const IDEAS = LINES.trim().split('\n').map((l) => {
  const [n, d, c, lo, hi, p, q, st, ag] = l.split('|');
  const alts = (p || '').split('/').filter(Boolean).map((alt) => {
    const path = {};
    for (const pair of alt.split(';').filter(Boolean)) {
      const [k, v] = pair.split('=');
      if (k !== 'int' && !QBY[k]) throw new Error(`${n}: no question "${k}"`);
      path[k] = v.split(',');
    }
    return path;
  });
  // the interests this idea belongs to: from int=, or from each route's follow-up questions
  const roots = [...new Set(alts.flatMap((path) => (path.int ? path.int : Object.keys(path).map((k) => QBY[k].root))))];
  return { id: slug(n), n, d, c, lo: +lo, hi: +hi, alts, roots, q, st, need: needOf(c, st), ag: ag || 'tyms' };
});
export const IDEA = Object.fromEntries(IDEAS.map((g) => [g.id, g]));
for (const id of Object.keys(REFINE)) if (!IDEA[id]) throw new Error('REFINE names no idea ' + id);

// ---------- shop links ----------

const SHOPS = {
  '£': [['Google Shopping', 'https://www.google.co.uk/search?tbm=shop&q='], ['Amazon', 'https://www.amazon.co.uk/s?k='], ['John Lewis', 'https://www.johnlewis.com/search?search-term=']],
  '$': [['Google Shopping', 'https://www.google.com/search?tbm=shop&q='], ['Amazon', 'https://www.amazon.com/s?k='], ['Target', 'https://www.target.com/s?searchTerm=']],
  '€': [['Google Shopping', 'https://www.google.com/search?tbm=shop&q='], ['Amazon', 'https://www.amazon.de/s?k='], ['Etsy', 'https://www.etsy.com/search?q=']],
};
const BOOKSHOPS = {
  '£': [['Waterstones', 'https://www.waterstones.com/books/search/term/'], ['Bookshop.org', 'https://uk.bookshop.org/search?keywords='], ['Amazon', 'https://www.amazon.co.uk/s?i=stripbooks&k=']],
  '$': [['Bookshop.org', 'https://bookshop.org/search?keywords='], ['Barnes & Noble', 'https://www.barnesandnoble.com/s/'], ['Amazon', 'https://www.amazon.com/s?i=stripbooks&k=']],
  '€': [['Amazon', 'https://www.amazon.de/s?i=stripbooks-intl-ship&k='], ['Google Books', 'https://www.google.com/search?tbm=bks&q=']],
};
export function shopLinks(q, cur = '£', books = false) {
  return ((books ? BOOKSHOPS : SHOPS)[cur] || SHOPS['£']).map(([name, base]) => ({ name, url: base + encodeURIComponent(q) }));
}

// ---------- memoir shelves ----------

// Open Library subjects for each kind of life story. Its tagging is patchy, so each shelf
// asks for several subjects and merges them.
export const LIVES = {
  stage: { subjects: ['Actors', 'Actresses', 'Theatrical producers and directors'], q: 'actor memoir' },
  tv: { subjects: ['Comedians', 'Television personalities', 'Entertainers'], q: 'comedian memoir' },
  music: { subjects: ['Musicians', 'Singers', 'Rock musicians'], q: 'music memoir' },
  sport: { subjects: ['Athletes', 'Soccer players', 'Cricket players'], q: 'sports autobiography' },
  politics: { subjects: ['Politicians', 'Prime ministers', 'Journalists'], q: 'political memoir' },
  explore: { subjects: ['Explorers', 'Naturalists', 'Mountaineers'], q: 'explorer memoir' },
};

// ---------- the finder ----------

const blank = () => ({ ans: { int: [], pastGood: [], pastBad: [] }, step: 0, ex: [], notStyle: [], cap: null, refine: {} });

export function createGiftFinder({ saved, on = () => {} } = {}) {
  let S = blank();
  if (saved && saved.ans) S = { ...blank(), ...JSON.parse(JSON.stringify(saved)) };
  const changed = () => on('change', {});

  // ---------- scoring ----------

  function budget() { const b = BUD[S.ans.budget] || BUD[2]; return [b[0], S.cap == null ? b[1] : Math.min(b[1], S.cap)]; }

  function score(g, a) {
    const [bl, bh] = budget();
    if (g.lo > bh * 1.1 || g.hi < bl * 0.5) return null;
    let s = 0; const why = [], bad = [];
    if (a.age) {
      if (g.ag.includes(a.age)) s += 2;
      else if ('kt'.includes(a.age) || /^[kt]+$/.test(g.ag)) return null;
      else s -= 2;
    }
    if (g.roots.length) {
      if (g.roots.some((r) => has(a, r))) { s += 5; why.push('Fits ' + lab(INT, g.roots.find((r) => has(a, r))).toLowerCase()); } else s -= 3;
    }
    // An idea can have several routes (a yoga mat: Yoga, or The gym -> yoga classes). A route
    // dies when an answer on it disagrees, or when its question can't be reached from the
    // answers given. "Not sure" leaves it open. The best live route scores; deeper answers
    // weigh more, so the narrowest match wins a tie.
    if (g.alts.length) {
      let best = null;
      for (const path of g.alts) {
        let rs = 0; const rw = []; let dead = false;
        for (const [k, vs] of Object.entries(path)) {
          if (k === 'int') continue;
          const q = QBY[k], v = a[k];
          if (!has(a, q.root) || (q.when && !q.when(a))) { dead = true; break; }
          if (v == null || v === '') continue;
          if (vs.includes(v)) { rs += 4 + 3 * depth(k, a); rw.push(lab(q.o, v)); } else { dead = true; break; }
        }
        if (!dead && (!best || rs > best.rs)) best = { rs, rw };
      }
      if (!best) return null;
      s += best.rs; why.push(...best.rw);
    }
    if (a.need) {
      if (g.need === a.need) { s += 6; why.push(lab(NEED, a.need).split(':')[0]); }
      else if (g.need !== 'any') s -= 8;
    }
    if (a.who === 'work' && ['jewellery', 'personal', 'beauty'].includes(g.c)) s -= 6;
    if (a.who === 'partner' && ['jewellery', 'personal', 'experiences'].includes(g.c)) s += 2;
    if (['parent', 'grand'].includes(a.who) && ['personal', 'food', 'plants'].includes(g.c)) s += 1;
    const ob = (OCB[a.occ] || {})[g.c]; if (ob) { s += ob; why.push('Suits ' + lab(OCC, a.occ).toLowerCase()); }
    if (a.pastGood.includes(g.c)) { s += 3; why.push('This kind went down well before'); }
    if (a.pastBad.includes(g.c)) { s -= 6; bad.push('This kind missed before'); }
    if (S.notStyle.includes(g.c)) s -= 4;
    return { s, why, bad };
  }

  function ranked(a) {
    return IDEAS.filter((g) => !S.ex.includes(g.id)).map((g) => ({ g, r: score(g, a) })).filter((x) => x.r)
      .sort((x, y) => y.r.s - x.r.s || x.g.lo - y.g.lo);
  }

  // The "what sort of gift" answers that would split the leaders: each must cover at least
  // two of them. Worked out without its own answer, so answering it doesn't hide it.
  function splits(q) {
    const a = { ...S.ans, [q.id]: undefined };
    const count = {};
    for (const { g } of ranked(a).slice(0, SPLIT_TOP)) if (g.need !== 'any') count[g.need] = (count[g.need] || 0) + 1;
    return q.o.filter(([v]) => v === '' || (count[v] || 0) >= 2);
  }

  // ---------- the questions ----------

  function questions() {
    const a = S.ans;
    return QUESTIONS.filter((q) => {
      if (q.root && !has(a, q.root)) return false;
      if (q.when && !q.when(a)) return false;
      if (q.adaptive && splits(q).length < 3) return false;  // two real answers plus Not sure
      return true;
    });
  }
  const options = (q) => (q.adaptive ? splits(q) : q.o);
  const current = () => questions()[S.step] || null;
  const done = () => S.step >= questions().length;

  function answer(id, value) {
    if (id === 'budget') value = +value;
    S.ans[id] = value;
    // an answer can switch off follow-ups below it; drop their stale answers
    const live = new Set(questions().map((q) => q.id));
    for (const q of QUESTIONS) if ((q.root || q.adaptive) && !live.has(q.id) && S.ans[q.id] != null) delete S.ans[q.id];
    changed();
  }
  function pick(id, value) { answer(id, value); S.step++; changed(); }
  function toggle(id, value) {
    if (id === 'int') {
      const l = S.ans.int; const i = l.indexOf(value);
      if (i < 0) l.push(value); else l.splice(i, 1);
      answer('int', l);
    } else if (id === 'pastGood' || id === 'pastBad') {
      const other = id === 'pastGood' ? 'pastBad' : 'pastGood';
      const l = S.ans[id]; const i = l.indexOf(value);
      if (i < 0) { l.push(value); S.ans[other] = S.ans[other].filter((x) => x !== value); } else l.splice(i, 1);
      changed();
    }
  }
  function next() { if (!done()) S.step++; changed(); }
  function back() { S.step = Math.max(0, Math.min(S.step, questions().length) - 1); changed(); }
  function restart() { S = blank(); changed(); }
  function refine(id, key) { if (!REFINE[id]) return; S.refine[id] = S.refine[id] === key ? undefined : key; changed(); }

  // "Not for them": why decides what else goes
  function exclude(id, why = 'other') {
    const g = IDEA[id]; if (!g) return;
    if (!S.ex.includes(id)) S.ex.push(id);
    if (why === 'price') S.cap = Math.min(S.cap == null ? Infinity : S.cap, g.lo - 1);
    if (why === 'style' && !S.notStyle.includes(g.c)) S.notStyle.push(g.c);
    changed();
  }

  function search(g) {
    const R = REFINE[g.id];
    const term = R ? ((R.o.find((o) => o[0] === S.refine[g.id]) || [])[2] ?? R.d) : '';
    return g.q.replace('{r}', term).replace(/\s+/g, ' ').trim();
  }

  function results() {
    const a = S.ans;
    const per = {}, ideas = [];
    for (const { g, r } of ranked(a)) {
      const root = g.roots[0] || g.c;
      if ((per[root] || 0) >= PER_ROOT) continue;
      per[root] = (per[root] || 0) + 1;
      const R = REFINE[g.id];
      ideas.push({
        id: g.id, n: g.n, d: g.d, c: g.c, lo: g.lo, hi: g.hi, q: search(g), s: r.s,
        pct: Math.max(30, Math.min(98, Math.round(40 + r.s * 3))), why: [...new Set(r.why)], bad: r.bad,
        refine: R ? { t: R.t, o: R.o.map(([k, l]) => [k, l]), chosen: S.refine[g.id] || null } : null,
      });
      if (ideas.length >= SHOW) break;
    }
    const memoirs = has(a, 'read') && a.lives && LIVES[a.lives] ? { lives: a.lives, label: lab(QBY.lives.o, a.lives), ...LIVES[a.lives] } : null;
    return { ideas, memoirs };
  }

  function summary() {
    const a = S.ans; const [bl, bh] = budget();
    return [lab(REL, a.who), lab(AGE, a.age), lab(OCC, a.occ), a.budget == null ? '' : bh >= 1000 ? `${bl}+` : `${bl}–${bh}`].filter(Boolean);
  }

  const serialize = () => JSON.parse(JSON.stringify(S));
  return {
    get S() { return S; }, questions, options, current, done, answer, pick, toggle, next, back, restart, refine, exclude, results, summary, serialize, budget,
  };
}

export const lab = (list, v) => ((list || []).find((x) => String(x[0]) === String(v)) || ['', ''])[1];
