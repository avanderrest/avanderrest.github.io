# Lantern Deep

A dungeon crawl, five floors down to whichever boss the quest picked. Built 2026-10-08 from
the "Lightweight Dungeon Master" idea in `ideas/Game ideas` (and its image: a framed dungeon
map and a character sheet on a wooden table).

**No story text since 2026-12-04** (Amber: "only text is functional titles, labels, buttons…
it's just a dungeon delving game"). The built-in storyteller (`tell.js`), the optional
in-browser language model (WebLLM: `dm.js`, `dm-worker.js`, `prompt.js`), the Dungeon
Master's writing (the opening, each room's description, notes, a creature's "who they are")
and the hero's spoken lines all went the same day. They are in git history from before
then.

## The one loop

**Look at the map, pick a button.** The panel's heading says where you are (or what you are
fighting); the list under it says what you can do (number keys work). Anything that can fail
shows the stat it tests and your chance; the d20s show up in a strip above the list. What
happened floats up over the map: damage, healing, gold, and a word or two for the rest
("+Antidote", "Trapped!", "Level 3"). Explore a floor room by room, fight or slip past what
lives there, open chests, pray at altars, drink from fountains, rest, trade with the pedlar,
and take the stair down. On floor 5 the stair room is the boss's throne. Death ends the
delve; the next one is a new dungeon, with its own quest and its own boss.

## Rules that are deliberate

- **The dice decide everything about a floor.** It is laid out from the seed before you set
  foot on it (rooms on a 5x4 grid, a random-growth tree plus a loop or two, the stair down in
  the room furthest from the start, which rooms get which foe and feature). One seed is one
  dungeon.
- **Clues are true.** A passage to a room you haven't been in shows a sign of what is really
  there as its button's tag (the monster's `signs`, the feature's, or a cold draught for the
  stair), if a d20 rolled for that doorway plus your WIS modifier reaches 8. A mimic shows as
  a chest. That is the one lie, and the search check (WIS, rogues with advantage) finds it.
- **d20 + modifier against a DC**, natural 20 always succeeds and 1 always fails. DCs are a
  base plus floor x 1.2. Attacks add proficiency (+2, +3 from level 5) and the AC to beat is
  the foe's. Advantage is roll twice, keep the higher: rogues get it sneaking and on traps,
  and an ambush gets it on the first swing.
- **Not fighting is a real choice.** Sneaking past (DEX vs the monster's alertness + floor)
  and talking past (CHA, only things that talk: bandits, cultists, ogres) both give half the
  monster's XP. A sneak leaves it asleep, and you can come back and ambush it with advantage.
  A failed sneak or parley starts the fight with the monster getting the first swing.
- **One round = your action, then its swing.** Dodge (DEX vs its attack + 9) cancels its
  swing and gives +2 to your next attack; a failed dodge still gives +2 AC. Fleeing (DEX)
  goes back to the room you came from and leaves it there, still hurt.
- **Recovery is scarce on purpose**, and every source has a cost: potions (bought, found),
  a level up (a full heal), the stair down (30% of max HP, and your class pool refilled),
  campfires (half HP, once each, 20% something finds you), and one short rest a floor in any
  quiet room (35% HP, 35% something finds you). The short rest exists because without it a
  hurt hero with no potions had no move but to walk into the next fight and die.
- **Classes** (all from the sheet: dwarf fighter 87, human wizard 84, halfling rogue 88, elf
  cleric 99). Fighter: 24 HP, AC 15, Second Wind and Cleave. Wizard: 20 HP, AC 12, Firebolt
  free and Magic Missile, both + level - 1 damage, and Shield (+6 AC for one swing). Rogue:
  +1d6 on every weapon hit, Backstab on the first round, Smoke Bomb to escape. Cleric: AC 16,
  Healing Word, Smite (double against the undead), Turn Undead.
- **Bosses.** One of `BOSSES` (`content.js`) waits on floor 5: the Hollow King, the Ogre
  Chieftain, the Cult Matriarch or the Ember Queen, mechanically identical (same
  HP/AC/attack/damage/XP/gold; only two are undead, for Smite). Picked on the new-game screen,
  or "Random" (the seed's, `chooseQuest()`).
- **Balance, from the bot (160 delves, 40 per class):** 45 won (28%): fighter 15, wizard
  12, rogue 11, cleric 7. Deaths cluster on floor 5 (the boss) and floor 3. It took five
  passes to get there: first nobody passed floor 2 (more starting HP, a full heal on level
  up, the stair breather); then wizards never won (Firebolt went free, spells scale with
  level, AC 12, +4 HP); then rogues never won (+1d6 dirty fighting, XP for sneaking). The
  bosses dropped cleric from 10 to 7 (Smite only doubles against the two undead ones); still
  inside the band, so left as is. A cleric fix if it drifts further would be a flat Smite
  bonus against bosses.
- **Saves** are the sim's state as is (`lantern-deep-save-v2`, the state's own `v` 3). An
  older state is upgraded as it loads (`upgradeSave()`): v1 rooms held one of each; v2 could
  be waiting on the Dungeon Master's opening or at a door, and held notes, parts and a page
  of story, all dropped.

## The Dungeon Master's mode (you fill the rooms, the adventurer plays)

Built 2026-10-08 at Amber's ask ("a mode where you tell the story and the AI plays. When the
AI picks a room, you place the items in it before they walk in"), rebuilt the same night from
her note, and stripped of its writing on 2026-12-04 (her call: keep it, without text).

- **Chosen before a delve** on the new-game screen (Mode: "Play the hero" / "Dungeon
  Master"), with the boss. It is `S.role`, kept across new delves and Start over.
- **The dice still make the floor**: rooms, passages, the stair (furthest from the start),
  the throne and its boss. Every room but the start starts *bare* (`bareFloor()`), keeping
  the dice's own pick as `room.suggest`.
- **The map is the editor** (`editor.js`). The rooms beside any the hero has been in glow,
  outlined; the palette under the map has the floor's creatures, every feature, a snare,
  coins, every item and the floor's weapons. Pick one, tap a tile in a glowing room, and it
  is there; tap it to open its options or "Take it away"; with nothing picked, tap an empty
  tile to move the selected one. A drag looks around ("Back to the hero"). The room the hero
  is in and every room they have been in are settled. What is planned lives in `room.plan`
  and is checked every time (`cleanPlan()`): this floor's monsters only, none in the start
  room or beside the throne's boss, one pedlar a floor (plans counted), no pedlar or campfire
  beside a monster, at most 6 creatures and 8 things, one to a tile, inside the room. It
  becomes real the moment the hero walks in (`furnishRoom()`), the dice rolling only what was
  left to them (hit points; a chest "the dice decide" filling). A room nobody planned is
  empty.
- **Options.** A creature: a name (a label: the choices say "Fight Tom"), a temper (friendly:
  does not fight, and may hold a gift it hands over when spoken to; wary: the ordinary;
  fierce: charges the moment the hero walks in, and is 3 harder to talk down; asleep: can be
  tiptoed past or ambushed) and wits (dull: cannot be reasoned with, easier to creep past;
  sharp: can be reasoned with even as a beast, 4 easier to talk to, 2 harder to creep past).
  A chest: no trap, a needle or a mimic; gold (the dice, none, some, lots); up to three
  items; a weapon. A body: gold, items, rot grubs. A statue: gold and items. A fountain: what
  the water does. Coins: a few or a heap. A snare (pit, darts, gas): hidden from the hero,
  goes off on the way in unless a WIS check (DC 12 + floor, rogues with advantage) spots it;
  pit and darts hurt (DEX for half), gas poisons (CON resists).
- **Rooms hold lists**: `foes` and `things` (the dice still put one of each at most, so the
  ordinary game plays as before). Several hostile creatures fight together: the one the hero
  faces swings, and one of the others joins in each round, taking turns, at -2. When one
  falls the next steps up. Sneaking past a crowd is one roll against the most alert of them,
  +2 for each extra. Choices about a thing carry its place ('open:1'), and a second chest is
  "the second chest".
- **The adventurer** (`player.js`) plays the hero: nearest unexplored room first, a potion
  when hurt, words or sneaking when its class is good at them, a chest searched before it is
  opened. A named creature is somebody: it tries words first (30% is enough), then slipping
  by (40%), before steel. Continue (or the space bar) makes each move; its pick glows on the
  list for a moment first. The hero's choices are shown but never pressable.
- **What placing does** (`dm-mode.node.js`, 40 delves each, every visible room planned): a
  random Dungeon Master (pairs of creatures, fierce ones, traps) wins a handful, floor ~3.5;
  a cruel one (the floor's worst monster, fierce, and a trapped empty chest in every room)
  0/40, floor ~1.8; a kind one (healing water, potions, coins, no monsters) reaches the boss
  every time but at level 1, and rarely wins. Kindness gets the hero deep but not strong.

## Art bible

- **Projection:** top-down pixel map, 16px tiles from Kenney's Tiny Dungeon (CC0,
  `assets/tiny-dungeon.png`, the packed 192x176 sheet, 12 cells a row), drawn at a whole-number
  scale (2x on a laptop) with smoothing off. Floors are procedural flagstones per floor
  palette; the north wall of each room is sheet stone (40, 57-59) tinted by the floor's wall
  colour; side walls are 3px outlines.
- **Light:** the lantern (4.6 tiles, 5.4 when blessed) flickers round the hero; two torches
  on the north wall of each room you have been in; campfires, altars and fountains glow.
  Everything else is near-black, with rooms you remember a little lifted.
- **Palette:** walnut table (`--wood-*`), parchment (`--parch`), brass trim (`--brass`).
  Each floor has its own flagstone and light colour in `THEMES`: warm cellars, grey mine,
  blue-cold crypt, green fungus, purple-red throne.
- **Floating words** over the map: numbers for damage (white, gold on a crit), hurt (red),
  healing (green) and gold; a short label for anything else, blue for good news and red for
  bad (`WORDS` in view.js). Never a sentence.
- **Type:** Cinzel for titles and buttons, IM Fell English for small print.
- **Layout** (redone 2026-10-09, Amber: "make it fit on the screen, without scrolling"):
  the page never scrolls; a column that cannot fit what it holds scrolls inside itself. Wide
  screens: the panel on the left (a parchment heading card, then the dice, Continue and the
  choices); the map in the middle, with the hero's box (portrait, bars, stats) and the bag
  side by side under it, the bag exactly the box's height (fitBag); a Dungeon Master's map
  tools on the right. Tablets: the panel beside the map (the tools behind a tab), the hero
  and bag under them; held upright, all stacked under the map. Phones: the map, then one
  panel with tabs (Play, Hero with the bag, Map tools). A new game is its own screen: Mode,
  Boss, Hero, the picked hero's numbers shown before "Go down". With something picked in the
  editor, the tile under the pointer shows gold where it can go and red and crossed where it
  cannot; a refused tap flashes red and says why.
- **Sprites:** heroes 84/87/88/99, monsters 108-112 and 120-124, mimic 92, chests 89/90,
  potions 113-116 and 127/128, weapons 103-107 and 117-119, wands 129-131. The Hollow King
  is the spirit (121) drawn at 2x. Corpses, campfires, coins and torches are drawn in code.
- **Briefing a new sheet:** 16px, top-down with the slight front view Kenney uses, dark
  outline, same 12-wide packed layout, so `sprite(idx)` keeps working.

## Open questions

- `content.js` still holds the old storyteller's word data (class and boss blurbs, death
  lines, attack verbs, quest reasons and floor premises, theme word banks). Nothing shows it
  now; it could go, or come back as tooltips.

## Code layout

- `content.js`: the tables: classes, skills, weapons, items, monsters (including the four
  bosses and `BOSSES`), features, `QUESTS`, the five floor themes.
- `sim.js`: `createDelve({ saved, seed, rnd, on })` → `{ S, choices(), act(id, extra), facts() }`.
  Every move is a choice from `choices()`; `act(id, extra)` returns the events (`roll`, `hit`,
  `hurt`, `kill`, `enter`, ...); `extra = { quest }` on `'class:*'` only. Also exports
  `makeFloor(seed, floor, bossKind)`, `chooseQuest(seed)`, `questFor(boss)`,
  `monstersFor(floor)`, `featuresFor()`, and for the Dungeon Master's mode `bareFloor()`,
  `furnishMenu(floorObj, roomId)`, `cleanPlan(floorObj, roomId, plan)`,
  `furnishRoom(seed, floorObj, roomId, spec)`, `editableRooms()`, `upgradeSave()`; the delve
  also has `setRole(role)`, `furnishMenu(roomId)`, `editable()`, `setPlan(roomId, plan)` and
  `foe()`.
- `player.js`: the adventurer (`createPlayer().choose(g, choices)`), also the bot in the tests.
- `editor.js`: the Dungeon Master's map editor: the palette and the inspector under the map,
  taps handed over as tiles by view.js, `scene()` for the map to draw.
- `art.js`: the map (`paintFloor` once per change, `drawScene` every frame) and sprite icons.
- `view.js`: the panel heading, the dice strip, choices and their groups, the floating words,
  sound, saving, the debug handle `window.__lantern`; in the Dungeon Master's mode Continue
  (`aiTurn`) and the map's taps and drags.
- Tests in `test/lantern-deep/`: `bot.node.js`, `save.node.js`, `play.js`, `restart.js`, and
  for the Dungeon Master's mode `dm-mode.node.js` (bare floors, plans and what they refuse,
  names, tempers, wits, crowds, snares, gifts, v1 and v2 saves, three Dungeon Masters' whole
  delves) and `dm-play.js` (the real page: no box to write in, the palette and real taps on
  the canvas, options, a refusal with its reason, a drag, Continue).
