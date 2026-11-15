# Gift Finder

Grew from a one-file prototype (a fixed 8-question form ranking 52 broad ideas) on
2026-11-15. The test case it is built around: Amber's mum, who wants Judi Dench's new
autobiography and a yoga mat.

## The one loop

Answer a question; the next one is narrower. A few broad questions (who, age, occasion,
budget), then **"Have they mentioned anything they'd like?"** and **"Has a gift gone down
really well before?"**, then interests, then a chain of follow-ups under each interest that
only appears when the answer above opens it:

    Exercise → They're a gym member → Yoga or pilates classes → A new mat → Cushioning
      = "extra thick 8mm yoga mat", with links to each shop's own search

Results: what they asked for first, then live book lists, then the six best catalogue ideas.

## Deliberate rules

- **No scraping.** Shops forbid it, block it from a browser, and a key-holding proxy would
  need a server. Ideas end in a *search phrase*, and the links open each shop's search.
- **The wish answers questions.** "a yoga mat" implies Exercise → Yoga → A new mat, so those
  are skipped and only "which mat?" is asked. Each follow-up's `via` names its parent
  answer so an implied answer brings its parents. A book wish names someone they admire.
- **Routes, not one path.** An idea can be reached several ways (`yoga=mat`, or
  `fit=walk/out=walk`). A route dies when an answer on it disagrees *or* its question can't
  be reached from the answers given. "Not sure" leaves it open.
- **Deeper answers weigh more** (+4, plus 3 per answered question above it in the same
  interest). Without this, grip socks tied with the yoga mat and the cheaper one won.
- At most two ideas per interest, six in all. Ideas they asked for or loved never reappear
  as ideas.
- "Not for them" asks why: too pricey lowers the budget cap, not their kind of thing
  marks the category down, already has one just removes it.

## Live data (the page's only network calls)

All from Open Library, which allows any site to call it and needs no key:

- **Books by / about a person** — `author=` and `person=`, newest first, one edition per
  title. Good: finds Dench's 2025 *Shakespeare* and *Darling Judi* (about her).
- **More like a loved book** — the person-subjects on their books (Actors, Comedians…)
  → newest biographies on those subjects. Only people subjects count: "Humor" on Fry's
  books brought in children's joke books.
- **New memoirs shelf** — the same search for the kind of life chosen.

Every live card also carries bookshop search links, because the catalogue lags.

## Art bible

A gift tag on lavender: the question card has a punched hole and one squared corner.
Bricolage Grotesque for headings, Figtree for text; one accent (cerise), light and dark
palettes in `style.css`. No images except Open Library covers.

## Open questions

- **Stephen Fry → Judi Dench doesn't happen from data.** Open Library catalogues very few
  new memoirs (five actors' memoirs 2024–26), and Dench's newest isn't tagged "Actors".
  The "more like" card finds Katherine Ryan and Pamela Anderson instead. What would fix it:
  a Google Books browser key restricted to the site (much better new-release data; the
  shared keyless quota is always used up), or a hand-kept "new this season" list.
  Undecided.
- The catalogue is hand-written (151 ideas). Interests with no follow-ups yet: outdoors
  is one level, music/tech/travel one level.

## Code layout

- `sim.js` — questions, catalogue (one line per idea), wish parsing, scoring, shop links.
- `view.js` — renders the tag, the Open Library lookups, saving, `window.__gift`.
- Tests: `test/gift-finder/` — `bot.node.js` (both mum scenarios, 300 random runs, the
  catalogue's paths), `save.node.js`, `flow.js` (the page through its buttons),
  `like-this.js` (reports what the live lookups find today; never fails).
