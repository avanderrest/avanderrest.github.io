# Christmas Card

Made 2026-12-05, from First Snow on the front page: the snowy paper village made Amber want a card
you can make and send. The goal is sending it: a link anyone can open, and a video or GIF for
WhatsApp, Facebook and anywhere else that will not open a link as a page.

## The one loop

Make the front (scene, sky, snow, lit windows, stickers), write inside (to, message, from,
lettering, ink), send it. The person it is sent to gets an envelope with their name on it, taps
it open, sees the card with its windows lighting up one by one, opens it to the message, and
at the bottom finds **Make your own card**, which opens a clean maker.

## The scenes, and what to play with in each

Six scenes, three out of doors and three in. Every one has things to tap, for the maker and for
whoever the card is sent to (the guest's taps on them play; a tap anywhere else opens the card).

| scene | play |
|---|---|
| Village, In the woods, Cottage | tap a house to light its windows; the moon sends Santa's sleigh across the sky; the sky throws a shooting star |
| Christmas tree | each bauble swings and plays a note, low at the bottom of the tree to high at the top (pentatonic, so any tune sounds kind); the star switches the fairy lights and runs a twinkle down them; presents hop |
| Fireside | the fire flares with sparks and a crackle; the stockings swing and jingle; the cat on the rug wakes, looks up and purrs (asleep, it breathes and puffs z's) |
| Snow globe | drag across it to shake it: the snow swirls and settles in about nine seconds; tap the base for the music box; the little houses light too |

Indoors the snow falls through the window (the globe has its own). The video and the GIF open
with each scene's trick (`showoff()`): the sleigh, the twinkle and the baubles swinging, the
fire flaring, the globe shaken.

## Deliberate rules

- **The whole card is in the link** (`#card=`, packed by `encode()` in `sim.js`). Nothing is
  stored anywhere, which is what GitHub Pages allows. A full card's link is about 280
  characters; the largest possible (400 emoji, 30 stickers) about 3000.
- **A link is untrusted.** `decode()` clamps every field, drops unknown stickers and control
  characters, and refuses anything that is not a format-1 card. Text is only ever drawn on a
  canvas or set with `textContent`, never as HTML. A broken link opens the maker with a toast.
- **Stickers are stored by their place in `STICKERS`**, so new ones are only ever appended
  (`test/christmas-card/stickers.js` checks the first ten have not moved). 57 of them in six tabs:
  Classics, Characters, Treats, Decorations, Toys & fun, Words. Words never mirror when
  flipped; the Santa hat and antlers are for popping on other stickers.
- **The guest's card never overwrites the maker's draft.** The draft is
  `christmas-card-draft-v1`, saved only from the maker.
- **The video and the GIF play one film** (`FILM` in `view.js`): 3.6 s of the front with its
  lights coming on, a 1.1 s turn, 4.8 s of the message. Inside the film the message page
  carries "Make your own card at avanderrest.github.io/christmas-card/" along its foot,
  because a video has no link to tap.
- **Video is MP4 where the browser records it** (Chrome, Edge, Safari), otherwise WebM, which
  WhatsApp handles less well; the GIF works everywhere. On a phone the *Send* buttons hand the
  file to the share sheet (`navigator.share` with files), which goes straight into WhatsApp.
- **Link previews are one picture for every card.** WhatsApp and Facebook read the `og:` tags in
  the HTML, and a static page cannot change them per card, so every link shows
  `images/thumbs/christmas-card.jpg` and "A Christmas card for you".

- **The maker fits one screen on a computer.** The card is sized by the window's height, and the
  panel beside it folds into sections (Scene, Sky and snow, Stickers; Message, Lettering and
  ink; Send it), one open at a time. No hint text under the card.

## Art bible

Cut paper on a winter night, the same hand as First Snow (`wall/toys-more.js`): flat fills
with a soft drop shadow (`paper()` in `art.js`), snow caps that drip over the eaves, lamplight
added with `lighter`. Skies: dusk (lilac to pink, First Snow's), midnight, dawn, northern
lights. Stickers are drawn standing on their foot, one unit high (`STICKERS` in `sim.js` gives
each its height and width), so they sit on the snow where they are dropped. Inside: cream
card, a thin ink border, holly in two corners. Fonts: Caveat, Fraunces, DM Sans.

## Open questions

- The GIF is about 2–2.5 MB (450x300, 10 fps, about 95 frames); falling snow is what makes
  it big. Fewer flakes in the film would make it smaller if a chat app refuses it.
- There is no sound in the video yet; the music box only plays on the page.
- No pinch to resize a sticker: the Smaller and Bigger buttons do it.

## Code

- `sim.js`: the card as data and its verbs, `layout()` (the scene from its seed), `encode()` /
  `decode()` for the link. Runs in Node.
- `art.js`: `createRenderer()`, which draws the front, the inside and the turn between them at
  any size, and `stickerIcon()` for the sticker buttons.
- `rooms.js`: the indoor scenes' painting, and everything that moves when played with
  (`createFx`, `poke`, `shake`, `stepFx`, `drawFx`, `showoff`). The scenes' layouts and the tap
  tests (`hitAt`) are in `sim.js`, so the bot checks that every toy can be hit.
- `stickers.js`: the 47 stickers after the first ten (characters, treats, decorations, toys,
  words), drawn with `paper()` from `art.js`, which merges them into its own.
- `gif.js`: an animated GIF encoder (median-cut palette, ordered dither, LZW).
- `view.js`: the maker, the guest's envelope and card, sending, video and GIF.
- Tests: `test/christmas-card/` (`save.node.js` link round trip and hostile links,
  `bot.node.js` 40 bot-made cards, aiming a tap at every toy in each, `send.js` link to envelope to Make your own plus the GIF read
  back by the browser, `video.js` the recording plays back at the right length, `play.js` every toy answers a tap in
  the real page and in the guest's view, `stickers.js` every sticker draws and sits under its tab).
