# Backing Band: plan

Hear the band play a simplified pop backing, watch every button light as it is pressed,
then take one instrument at a time and play its part back. Thirty songs and Mega Jam, a
drum machine over every sound in the band. Grown out of the wall's Pocket Synth.

## The one loop

**Listen, then play it back.** Pick a section, watch an instrument, take its turn and press
what it played, beat by beat. Every part at 100% and the whole band plays your song back.

Good feels like: the riff from a song you know, coming out of your own taps.

## Rules that are deliberate (Amber's calls, see the backing-band notes)

- A song must be **recognisable from the band alone**; Seven Nation Army is the
  benchmark. Prefer a hook that is a rhythm or a riff over a melody that might be wrong.
- Scoring is by order, not timing. Notes on the same beat go in either order. A wrong note
  costs that beat's share and lights the right button, and never sends you back.
- **The singer is flair, not a part**: leads sing by themselves (a distorted,
  vowel-morphing "eeeaaaooo"), with a Vocals switch. They are never scored and never a row
  of buttons. A singer only on a signature vocal (eh-oh, rah rah); no filler oohs.
  Instrumentals (`instrumental: true`) show no switch.
- **Single-note guitar** where the riff allows; chords only for a chord song.
- Ten Easy, ten Medium, ten Hard: a song's load is its three hardest turns, and the songs
  are split into thirds, so the labels stay balanced as songs are added.
- A long note must not look like "hold this": it flashes, then rings half-lit with a
  draining bar, and is one tap.
- Timeline mode never shows where notes belong; its tally says how many are still to
  find, never where. The one exception (Amber, 2026-10-14): playing back tints red the
  column of any step where a note belongs and nothing at all was placed, not even a step
  out (`scoreTimeline().gaps`); near misses still only colour the note.
- Every part has its own player on stage (Garage rock's bass once shared the guitarist).
- Keys and synth are as loud on one note as on a chord: a chord's notes share the level
  (a lone keyboard note used to be a quarter as loud as the bass).

- **Mega Jam is the synth screen's function in this rack's colours** (Amber, 2026-10-15):
  knobs over the whole jam (Length, Cutoff, Reso, Drive, Echo, Volume), sixteen pads that
  can each be any sound in the band, a one-bar sixteen-step sequencer with a row per pad,
  grooves (the old synth's Night drive, Arcade, Slow burn note for note, plus Disco and
  Stomp), tempo, and Record writing pad presses onto the nearest step. It replaced the
  free-time looper. The page always opens on Mega Jam.
- Only sequencer rows with steps show; **+ Add a row** brings one back, a row name tapped
  twice, or **− Remove a row**, removes it. The band on stage is whoever the mix uses.
- **The address bar is the share**: it always holds the mix as `#jam=` (base64, not meant
  to be read), and opening that link plays that mix. No Share button.
- **Band / Scope** switch on the stage: the scope is the whole mix after the compressor.
- **One screen, no modes** (Amber, 2026-10-15): no Play along / Timeline switch, no
  instrument tabs, no Show me. The left shows every instrument playing in the section
  picked (one resting there is not shown) with My turn; the timeline below the band is
  headed by the sections, This section, Clear and Play mine on one row.
- **The timeline is one section, every instrument**, drawn like Mega Jam's sequencer: a row
  per button named "🥁 Kick", no gaps between instruments, no ruler or words above, every
  row the full width of the section (a shorter loop repeats, either copy the same note).
  Notes are dragged from the left pads. One line of text under it: help, or the tally.
- **Play-along and timeline are scored apart**: My turn plays and scores only your taps
  (`save.pct`), Play mine only the timeline (`save.tl`, shown as "timeline 45%"). Only
  playing along completes a part. The left pads stay dark while Play mine plays; the band
  and scope follow whatever is sounding.
- **Wide screens fit the window** (≥1000px): Mega Jam has knobs and pads left, the band
  above the sequencer right, the sequencer scrolling on its own. A song mirrors it:
  instruments left, band over the timeline right; the timeline is only as tall as it
  needs. Help is a small round "i".
- **Touch** (phones, and the Surface with or without its keyboard): everything is a tap,
  the keys are only shortcuts. A knob turns by dragging up *or* right, and a double tap with
  a finger or pen resets it (a double click with a mouse). Under `any-pointer: coarse` the
  sequencer steps are 34px tall and the timeline slots 32x36 (it scrolls sideways). A phone
  on its side keeps the stage to about half the height, letterboxed, so the pads stay near.

## Art bible

- **Projection:** a side-on stage, the band drawn in code (`BANDS`, `STAGES`), one look per
  song; below it the rack, a row of rounded pads per instrument.
- **Palette:** each song's stage sets its own colours; the pads take the instrument's.
- **Light:** stage lights in time with the band; a pad lights while its note sounds.
- **Sound is the art:** everything is synthesised (drums from noise and swept sines,
  guitar by Karplus-Strong, the singer by a sawtooth through three formant filters).

## Code

- `sim.js`: `INST`, `SPEEDS`, the songs as data and how they are parsed (`parsePart`,
  `buildVoice`, `problems`), the levels, Mega Jam's buttons (`MEGA`, `byMk`),
  `scoreTimeline`, `freshSave`, `fromV1`, and `createBand({ save, on })`: the state, scores
  (`pctOf`, `sectionDone`, `allDone`) and the verbs `beginTurn`, `pressTurn`, `finishTurn`,
  `keepPct`, `chooseSong`. No page access.
- `view.js`: Web Audio, the band on stage, the rack, lights, playback, the turn on screen,
  the timeline dock and its drafts, the looper, and the save (`backing-band-save-v2`, v1
  carried across).
- Debug handle `window.__band` (also `window.__game`), with the sim as `__band.sim`.
- Tests: `bot.node.js` (every song to the whole band, and on the timeline) and
  `save.node.js` in Node; eight page cases for the sound, the stage and the dock.

- Mega Jam's rig: `createJam` in `sim.js` (`JAM_KNOBS`, `JAM_GROOVES`, `toCode`/`fromCode`
  for the link); in `view.js` the "mega jam: the rig" and "the scope" sections, and
  `jamFx()` (drive → lowpass → echo → volume). Saved as `save.jam`; an old looper save
  starts on Night drive.
