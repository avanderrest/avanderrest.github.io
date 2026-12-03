/* Neon Roll: the rules and the physics. Ski on Neon (and Tiny Wings before it) with a
   glowing ball in place of the skier. One button: holding presses the ball into the track,
   so it gathers speed down a slope and bleeds it back out going up; letting go lets it fly
   off the next crest. Land along the slope for a Perfect, and three in a row set it on fire.

   The track is stitched from pieces (symmetric cosine hills, and in Snakes & Ladders kicker
   ramps, gaps and landing slopes), each of which knows its own height, slope and curvature
   exactly, so the ball leaves the ground where the physics says it would (the track curving
   away faster than gravity can hold it on) rather than wherever a sampled polyline kinks.

   World y points up. The ball is simulated as its contact point with the tube; the drawn
   ball sits one radius out along the track's normal. No page access here:

     const nr = createRoll({ save, on, pickSeed })
       save      the player's save (shards, skin, bests); finish() writes new bests into it
       pickSeed  the track for the next run in any mode but Sprint (whose course is fixed)
       on        on(event, data): 'sfx' name, 'burst' {x,y,col,n,speed}, 'say' {txt,col,life,dy},
                 'shake' s, 'flash' s, 'trail-reset', 'reset' seed (a new track), 'run',
                 'finish' reason, 'save' */

export function createRoll({ save, on = () => {}, pickSeed = () => (Math.random() * 2 ** 31) | 0 } = {}) {
  const sfx = (name) => on('sfx', name);
  const burst = (x, y, col, n, speed) => on('burst', { x, y, col, n, speed });
  const say = (txt, col, life = 0.9, dy = 0) => on('say', { txt, col, life, dy });

  // ---------- constants ----------
  const PX_PER_M = 40;                      // world px in a metre, for the HUD
  const STEP = 1 / 240;                     // fixed physics step (s)
  const G = 1500;                           // px/s² gravity on the track
  const AIR_G = 650;                       // ... and in flight: lighter, so jumps hang in the air
  /* The ball always rolls on. The track draws it towards a cruising speed that
     rises with flow — one level per Perfect in a row — and flow also adds lift
     when it leaves a lip or a crest, so a clean run goes faster AND higher. A
     near miss costs a level; a slam drops it back to plain cruising. */
  const CRUISE = 1300;                      // px/s cruising speed at flow 0
  const FLOW_SPEED = 110;                   // px/s more cruise per level of flow
  const FLOW_MAX = 8;
  const FLOW_POP = 35;                      // px/s of upward lift per level on take-off
  const BASE_POP = 70;                      // ... and at any level, off a lip
  /* Back down to cruise from above at CRUISE_EASE per s. At 1 a Perfect's or a jump's extra
     speed was gone inside a second, so timing well never felt faster (2026-12-03 playtest);
     drag still caps it. Air Time and Endless only: in the course modes (Sprint, Race, Snakes &
     Ladders) the speed carried a good player clean over the kicker landings and their pads,
     and those are tuned around the quick 1. */
  const CRUISE_PULL = 3, CRUISE_EASE = 0.3, COURSE_EASE = 1;
  /* A timed jump (Amber, 2026-12-03: "satisfying jumps if you time it right"): hold down
     through the dip, let go on the way up, and the take-off gets JUMP_POP more lift and
     JUMP_KICK more speed, scaled by how much of the dip was held (JUMP_HOLD s is all of it). */
  const JUMP_POP = 260, JUMP_KICK = 160, JUMP_HOLD = 0.5, JUMP_WINDOW = 1.5;   // s after letting go
  /* Landing aim: while the button is up, air gravity is scaled within AIM, picked at take-off
     (and on letting go of a dive) so the flight comes down on a downslope when one is in
     reach. Flights run 2000 px and their reach goes with the square of the speed, so with
     no aim every Perfect's extra speed carried the ball past the next downslope and into a
     slam: doing well was punished. The ring shows the aimed landing, so nothing is hidden. */
  const AIM = [0.8, 1.25];
  const AIM_DROP = [0.6, 1.6];              // ... wider for a timed jump, and for a fall off the underside of the gold rail, which nothing steers
  const RAIL_GRIP = 4;
  const CEILING_LOOK = 0.05;
  const RAIL_BOUNCE = 0.25;                 // share of the push into the rail's underside that comes back out                      // the top of the gold rail holds the ball over crests this much harder
  const CLIMB_ASSIST = 0.75;                // share of an uphill's pull cancelled while under cruising speed // per s, pull up to cruise from below / down from above
  const CRUISE_FLOOR = 0.55;                // under this fraction of cruise the pull gets firm
  const HOLD_G = 1.6;                       // gravity multiplier while held on the track
  const DIVE_G = 2.6;                       // ... and while held in the air
  const UPPER_COOLDOWN = 0.6;               // prevent an immediate reattach after leaving the rail
  const CEILING_STICKINESS = 20;            // temporary grip keeps the underside attached
  const UPPER_MAX = 35 * PX_PER_M;
  const UPPER_BASE = 1040;
  const UPPER_AMPLITUDE = 360;
  const UPPER_WAVE = 2400;
  const UPPER_GAP_MIN_SPACING = UPPER_WAVE * 2;
  const CEILING_GLIDE_HOLD = UPPER_WAVE / 2;
  const CEILING_GLIDE_FADE = UPPER_WAVE;
  const UPPER_FIRST_UNLOCK = UPPER_MAX + 200;
  const UPPER_LAYER_SPACING = 900;
  const DRAG = 0.00014;                     // quadratic air drag (per px)
  const ROLL = 14;                          // px/s² rolling resistance
  const MAX_SPEED = 3400;                   // px/s, a safety cap
  const R = 15;                             // ball radius (world px)
  const PERFECT_DEG = 24, GOOD_DEG = 44;    // landing mismatch that still counts
  /* Gliding: GLIDE_STREAK Perfects in a row and the ball falls at GLIDE_G of
     normal gravity whenever the button is up, until a landing short of Perfect.
     It carries you further, holding still dives, so a clean chain floats out and
     times its dive onto the next downslope (Amber's idea). */
  const GLIDE_STREAK = 2, GLIDE_G = 0.55;
  const SETTLE = 0.3;                       // s after a landing the ball cannot be thrown off a crest
  const HOP_AIR = 0.3;                      // s; a shorter flight is a skip, not a landing
  const GOOD_KEEP = 0.95;                   // fraction of along-track speed a near-miss keeps (and it costs a level of flow)
  const SLAM_MIN = 260;                     // px/s a slam never leaves the ball below: slowed, not stopped
  const LIP_KINK = 0.25;                    // slope drop at a join that throws the ball off it (only a gap's edge now)
  const LIP_CURVE = 0.004;                  // slope change per px over the rounded top of a jump
  const BOOST_MARGIN = 1.3;                 // a kicker ramp drives the ball to this much over what its gap needs
  /* The tube after a lip is a ski jump's landing hill: it falls away at
     LAND_SLOPE[0] and steepens steadily to LAND_SLOPE[1] over LAND_RUN px, then
     eases out into a valley. A flight meets a slope from above, so it always
     arrives steeper than the slope, and the longer it flew the steeper — so the
     hill steepens the further out it is, and a short hop and a long flight both
     meet it inside the Perfect window. (A straight 50-degree hill had every
     landing 23 degrees off; curves fitted to one flight path suited one speed.) */
  const LAND_SLOPE = [-0.7, -1.8];          // about 35 degrees steepening to 61
  const LAND_RUN = [300, 560];              // px of landing hill
  const RAMP_Q = 1.6;                       // ramp shape: y = h u^q (2 would be a parabola)
  const RIPPLE = [30, 80];                  // px tall: the low waves most of the track is made of
  const RIPPLE_SLOPE = [0.3, 0.5];          // slope at the middle of a ripple's flank
  const BIG_HILL = [220, 380];              // px tall: the big long hills every few ripples
  const BIG_SLOPE = [0.85, 1.1];          // steep: launched off one flank, the ball comes down on the same slope
  const SWELL_MIN = 40;                     // px: the lowest a swell may be squeezed to (flatter reads as a flat)
  const SWELL_HOLD = 0.8;                   // a ripple's crest bends a cruising ball this fraction of what would throw it
  const BIG_WAVE = 0.25;                    // share of big waves, in the Gaps mode's kicker run-ins
  const LAUNCH_KEEP = 0.93;                 // share of cruising speed a ball still has where it leaves a big hill
  const REACH_FIT = 0.95;                   // how far along a cruising flight's reach the next big hill's far side sits
  /* Shards within MAGNET px of the ball are drawn into it at MAGNET_PULL px/s (on top of the
     ball's own speed). Placed by the hill alone, with no pull, under 5% were ever picked up:
     the ball flies most of a run, on paths that differ every time. */
  const MAGNET = 170, MAGNET_PULL = 600;
  /* Shard columns (2026-12-03, Amber: shards were "only at the bottom and there's quite a lot
     of them"; by then a run spent most of its time 200-350 m up the gold-rail stack, far over
     them). One every SHARD_EVERY px, placed SHARD_AHEAD px in front of the ball at the ball's
     own level: from SHARD_FLOOR over the rail line just under it (or the ground), leaning
     forwards up SHARD_COLUMN, so a flight crossing it at any height meets one or two. Now and
     then (SHARD_LURE) a row of three on the line above, worth that line's number plus two. */
  const SHARD_EVERY = [3200, 5200], SHARD_FLOOR = 140, SHARD_COLUMN = 900, SHARD_AHEAD = 4500, SHARD_LURE = 0.35;
  const PERFECT_KICK = 70;                  // px/s a Perfect adds
  const FEVER_STREAK = 3, FEVER_TIME = 6;   // Perfects in a row to ignite, and how long it burns
  const FEVER_KICK = 220, FEVER_PUSH = 180; // px/s on ignition, px/s² while burning
  const BIG_AIR = 1.4;                      // s in the air that earns a mention
  const START_SPEED = 260;                  // px/s the ball is pushed off with
  // Endless: the blackout starts CHASE_OPEN behind, speeds up by CHASE_RAMP each
  // second up to CHASE_MAX, and is never further back than CHASE_LAG.
  const CHASE_START = 300, CHASE_RAMP = 3, CHASE_MAX = 1000, CHASE_LAG = 1900, CHASE_OPEN = 1500;
  // Air Time: open-ended, with live records for distance, height and seconds in the air.
  const SPRINT_M = 1500, SPRINT_SEED = 0x5e1f, SPRINT_FALL = 2;
  /* Snakes & Ladders (the Gaps mode until 2026-10-14, Amber's idea): a course to a finish
     line, like Sprint, over the kickers and breaks. Pads glow on the landing hills: come
     down a Perfect on a lime one (a ladder) and you leap LADDER_M ahead; land on a red one
     (a snake), or fall in a gap, and you slide SNAKE_M back. Each pad works once. */
  const LADDERS_M = 2000, LADDER_M = 150, SNAKE_M = 80;
  const PAD_W = 230, LADDER_SHARE = 0.6;     // px wide; share of pads that are ladders
  /* Race (Amber, 2026-10-14): two balls on one track, first to RACE_M. The page runs two of
     these sims on the same seed, one a player. Rubber banding nudges each ball's cruising
     speed by how far apart they are, the one behind more than the one ahead, and never so
     much that the one behind simply goes past: at RACE_FULL metres apart the leader cruises
     RACE_LEAD slower and the chaser RACE_CHASE faster, and less the closer they are. */
  const RACE_M = 1500, RACE_FULL = 60, RACE_LEAD = 0.06, RACE_CHASE = 0.16;
  function rubberBand(aheadM) {
    const k = clamp(Math.abs(aheadM) / RACE_FULL, 0, 1);
    return aheadM >= 0 ? 1 - RACE_LEAD * k : 1 + RACE_CHASE * k;
  }
  const NO_PROGRESS = 4, PROGRESS_PX = 60;  // no new ground by this many px in this many s offers a restart
  const RESPAWN_SPEED = 520;                // px/s after being put back on the far side of a gap
  const FALL_DEPTH = 700;                   // px below a gap's far edge that counts as gone
  const ZONE_M = 400;                       // metres per colour zone
  const LEAD_FROM = -5200;                  // px: where the scenery to the left of the start begins

  const MODES = {
    endless: { label: 'Endless', blurb: 'The blackout is rolling in behind you, and it keeps getting faster. Stay ahead of it.' },
    airtime: { label: 'Air Time', blurb: 'Keep going. Chase separate records for height and distance.' },
    sprint: { label: 'Sprint', blurb: 'The same 1500 m every time. Race your best.' },
    race: { label: 'Race', blurb: `Two players, one track, first to ${RACE_M} m. W A S D for the cyan ball, the arrow keys for the orange. Whoever is behind gets a little push.` },
    ladders: { label: 'Snakes & Ladders', blurb: `${LADDERS_M} m over kickers and breaks. Land a Perfect on a lime pad to leap ahead; a red pad or a fall sends you back.` },
  };

  // track colours by zone, as rgb, blended as the ball crosses a boundary
  const ZONES = [
    { tube: [255, 47, 208], sky: [34, 6, 58] },
    { tube: [34, 230, 255], sky: [6, 22, 52] },
    { tube: [125, 255, 74], sky: [8, 34, 26] },
    { tube: [255, 176, 46], sky: [44, 16, 8] },
    { tube: [162, 107, 255], sky: [22, 10, 54] },
  ];

  const SKINS = [
    { id: 'cyan', name: 'Cyan', cost: 0, rgb: [34, 230, 255] },
    { id: 'rose', name: 'Hot Pink', cost: 60, rgb: [255, 47, 208] },
    { id: 'lime', name: 'Laser Lime', cost: 150, rgb: [125, 255, 74] },
    { id: 'sun', name: 'Sunset', cost: 300, rgb: [255, 176, 46] },
    { id: 'violet', name: 'Ultraviolet', cost: 500, rgb: [162, 107, 255] },
    { id: 'prism', name: 'Prism', cost: 900, rgb: null },
  ];

  const LIME = [125, 255, 74], RED = [255, 70, 90], FIRE = [255, 150, 40], WHITE = [255, 255, 255];

  // ---------- helpers ----------
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hsl(h, s, l) {
    const k = (n) => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return [f(0) * 255, f(8) * 255, f(4) * 255];
  }

  function skinRGB(id, t) {
    const s = SKINS.find((k) => k.id === id) || SKINS[0];
    return s.rgb || hsl((t * 90) % 360, 1, 0.62);
  }


  // ---------- track ----------
  /* Every piece ends where the next begins, at the same height, and every
     piece but the kicker ramp and the gap ends level — so the joins are
     smooth and only the lip of a kicker throws the ball. A piece's f(X, o)
     fills o with height, slope and second derivative at world X. */
  function makeTrack(seed, opts = {}) {
    const rnd = mulberry32(seed);
    const segs = [];
    const shards = [];
    const upperGaps = [];
    const upperPhase = (seed % 97) * 11;
    const upperRnd = mulberry32(seed ^ 0xa11ce);
    let upperGapPlanX = -900 + upperRnd() * 700;
    let pendingUpperGap = null;
    let lastUpperGapCenter = -Infinity;
    const upperGapScratch = { y: 0, dy: 0, ddy: 0 };
    const upperScratch = { y: 0, dy: 0, ddy: 0 };
    const upperTrendCache = new Map();
    function upperTrendAt(index) {
      if (upperTrendCache.has(index)) return upperTrendCache.get(index);
      const center = index * 1000;
      let total = 0, count = 0;
      for (let X = center - 5000; X <= center + 5000; X += 500) {
        if (ground(X, upperScratch)) { total += upperScratch.y; count++; }
      }
      const trend = count ? total / count : 0;
      if (upperTrendCache.size > 128) upperTrendCache.clear();
      upperTrendCache.set(index, trend);
      return trend;
    }
    function smoothedTrackY(X) {
      const i = Math.floor(X / 1000), t = (X - i * 1000) / 1000;
      const p0 = upperTrendAt(i - 1), p1 = upperTrendAt(i);
      const p2 = upperTrendAt(i + 1), p3 = upperTrendAt(i + 2);
      const t2 = t * t, t3 = t2 * t;
      return 0.5 * ((2 * p1) + (-p0 + p2) * t
        + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2
        + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
    }
    function upperY(X) {
      const u = (X + upperPhase) / UPPER_WAVE;
      const trackY = smoothedTrackY(X);
      const offset = UPPER_BASE + UPPER_AMPLITUDE * Math.sin(u * Math.PI * 2);
      return trackY + Math.min(offset, UPPER_MAX);
    }
    function upperAt(X, line = 0) {
      for (const gap of upperGaps) if (X >= gap.x0 && X <= gap.x1) return null;
      return upperY(X) + line * UPPER_LAYER_SPACING;
    }
    function upperShape(X, o, line = 0) {
      const d = 8, y = upperY(X) + line * UPPER_LAYER_SPACING;
      o.y = y;
      o.dy = (upperY(X + d) - upperY(X - d)) / (2 * d);
      o.ddy = (upperY(X + d) - 2 * upperY(X) + upperY(X - d)) / (d * d);
      return o;
    }
    function upperSurface(X, o, line = 0) {
      for (const gap of upperGaps) if (X >= gap.x0 && X <= gap.x1) return null;
      return upperShape(X, o, line);
    }
    const pads = [];                        // Snakes & Ladders: { x0, x1, kind: 'ladder' | 'snake', used }
    const padRnd = mulberry32(seed ^ 0x9ad5);  // pads have their own dice, so the hills are the old Gaps mode's
    /* Shards on the hills have their own dice, so placing them never changes a seed's hills.
       Since 2026-12-03 there are far fewer of them, and none in Air Time: there shards are
       placed as the run goes, at the ball's own level (see placeShards). */
    const shardRnd = mulberry32(seed ^ 0x5a4d);
    let x = LEAD_FROM, y = 0, last = '', atValley = false;
    /* The track wanders around y = 0 in waves rather than drifting down: every
       crest, valley and lip is picked as a height above or below 0, not relative
       to the last one. (Picked relative, each piece ended a little lower than it
       began, and a run felt like one long slide further and further down.) */
    const wave = (lo, hi) => (rnd() < BIG_WAVE ? 160 + rnd() * 160 : lo + rnd() * (hi - lo)) * (1 + 0.3 * difficulty());
    const O = { y: 0, dy: 0, ddy: 0 };
    let hint = 0;                           // last index found, since lookups walk forward

    function add(seg) {
      seg.x0 = x; seg.x1 = x + seg.w;
      segs.push(seg);
      x = seg.x1; y = seg.yEnd;
      return seg;
    }
    function flat(w) {
      const y0 = y;
      return add({ kind: 'flat', w, yEnd: y0, f(X, o) { o.y = y0; o.dy = 0; o.ddy = 0; } });
    }
    // half a cosine from the current height to y1: level at both ends
    function roll(w, y1) {
      const y0 = y, A = y1 - y0, k = Math.PI / w, x0 = x;
      return add({
        kind: 'roll', w, yEnd: y1,
        f(X, o) {
          const u = (X - x0) * k;
          o.y = y0 + A * (1 - Math.cos(u)) / 2;
          o.dy = A * k * Math.sin(u) / 2;
          o.ddy = A * k * k * Math.cos(u) / 2;
        },
      });
    }
    /* Curling up from level to the lip, y = h u^RAMP_Q: concave all the way, so it
       holds the ball, and with RAMP_Q under 2 it leaves the valley floor sooner
       than a parabola would — a tall parabola ramp lay nearly flat for its first
       300px. The lip's slope is RAMP_Q h / w. */
    function ramp(lipSlope, h) {
      const w = RAMP_Q * h / lipSlope;
      const y0 = y, x0 = x;
      return add({
        kind: 'ramp', w, yEnd: y0 + h,
        f(X, o) {
          const u = Math.max(1e-6, (X - x0) / w), up = Math.pow(u, RAMP_Q - 2);
          o.y = y0 + h * up * u * u;
          o.dy = RAMP_Q * h * up * u / w;
          o.ddy = RAMP_Q * (RAMP_Q - 1) * h * up / (w * w);
        },
      });
    }
    function gap(w, drop) {
      const yLow = y - drop;
      return add({ kind: 'gap', w, yEnd: yLow, yTop: y, yLow });
    }
    // the landing hill after a lip or a gap (see LAND_SLOPE), then shards over it
    function landing(lipX, lipY, a0) {
      const run = LAND_RUN[0] + rnd() * (LAND_RUN[1] - LAND_RUN[0]);
      {
        const y0 = y, x0 = x, m0 = LAND_SLOPE[0], cv = (LAND_SLOPE[1] - LAND_SLOPE[0]) / run;
        add({
          kind: 'steep', w: run, yEnd: y0 + m0 * run + cv * run * run / 2,
          f(X, o) { const u = X - x0; o.y = y0 + m0 * u + cv * u * u / 2; o.dy = m0 + cv * u; o.ddy = cv; },
        });
      }
      // ease the slope out to level at the bottom
      const w2 = 120 + rnd() * 70, A = LAND_SLOPE[1] * 2 * w2 / Math.PI;
      const y0 = y, x0 = x, q = Math.PI / (2 * w2);
      add({
        kind: 'ease', w: w2, yEnd: y0 + A,
        f(X, o) {
          const u = (X - x0) * q;
          o.y = y0 + A * Math.sin(u);
          o.dy = A * q * Math.cos(u);
          o.ddy = -A * q * q * Math.sin(u);
        },
      });
      atValley = true;
      // Snakes & Ladders: a pad somewhere on the landing hill
      if (opts.pads) {
        const at = x0 + run * (0.12 + padRnd() * 0.45);
        pads.push({ x0: at, x1: at + PAD_W, kind: padRnd() < LADDER_SHARE ? 'ladder' : 'snake', used: false });
      }
      // shards along the line a cruising ball flies off the lip
      if (rnd() < 0.75) {
        const v = CRUISE * 1.25, vx = v * Math.cos(a0), t = (v * Math.sin(a0) + BASE_POP) / vx, k = AIR_G / (2 * vx * vx);
        for (let i = 1; i <= 4; i++) {
          const X = i * vx * 0.16;
          shards.push({ x: lipX + X, y: lipY + X * t - k * X * X + R + 4, got: false });
        }
      }
    }

    // a hill starts in a valley: if the last piece ended on a crest, come down into one first
    function climbDone() {
      if (atValley) return;
      const drop = Math.max(120, y + 60);
      roll(drop * Math.PI / (2 * RIPPLE_SLOPE[1]), y - drop).hill = true;
      atValley = true;
    }

    // from the bottom of a landing, back up to a crest (what a kicker starts from)
    function climb() {
      if (!atValley) return;
      const rise = Math.max(60, wave(40, 120) - y);
      roll(rise * (2.3 + rnd() * 1.0), y + rise);
      atValley = false;
    }

    // the speed a ball typically has at a lip: some carried in, plus the run-in's drop

    // a shard sitting on the tube, where the ball's centre will pass
    function shardOnTrack(X) {
      if (!ground(X, O)) return;
      const n = 1 / Math.sqrt(1 + O.dy * O.dy);
      shards.push({ x: X - O.dy * n * (R + 3), y: O.y + n * (R + 3), got: false });
    }

    function difficulty() { return clamp(x / (1600 * PX_PER_M), 0, 1); }

    /* Hills: each up from a valley and down the far side as two halves of one
       cosine, the same shape either side of the crest. Two kinds:
       - big hills, the launch ramps. A ball at cruising speed leaves one on its
         rising flank and flies a predictable distance, so the NEXT big hill is
         placed with its far side — a downslope at the same angle — right where
         that flight comes down. Faster (more flow) overshoots it; the landing
         ring says dive.
       - swells between them: low, and wide enough that their crests cannot throw
         a cruising ball, sized to fill the room before the next big hill.
       The track sits low and the ball flies high above it on speed, as in Ski on
       Neon. (Every earlier layout left long flights coming down wherever the track
       happened to be — half of it uphill: 16 and 65 slams in Amber's logs.) The
       far side of each hill comes down a little more or less than it went up,
       drifting valleys back towards 0, so the track stays level by itself. */
    let nextBig = null, landAt = null;
    function bigSpec() {
      const A = (BIG_HILL[0] + rnd() * (BIG_HILL[1] - BIG_HILL[0])) * (1 + 0.3 * difficulty());
      const slope = BIG_SLOPE[0] + rnd() * (BIG_SLOPE[1] - BIG_SLOPE[0]);
      return { A, slope, w: A * Math.PI / (2 * slope) };
    }
    // rise: the rising flank's width, if wider than w (the far side widens to match its crest)
    function oneHill(A, w, big, rise = w) {
      const B = clamp(A - y * 0.45 + (rnd() - 0.5) * 30, A * 0.75, A * 1.3);
      const x0 = x;
      roll(rise, y + A).hill = true;
      const crestX = x, crestY = y;
      roll(rise * Math.sqrt(B / A), y - B).hill = true;   // same curvature at the crest either side
      // Snakes & Ladders: now and then a pad on a big hill's far side, where flights come down
      if (big && opts.pads && x0 > 2500 && padRnd() < 0.6) {
        const fw = x - crestX, at = crestX + fw * (0.3 + padRnd() * 0.3);
        pads.push({ x0: at, x1: at + PAD_W, kind: padRnd() < LADDER_SHARE ? 'ladder' : 'snake', used: false });
      }
      if (big && rnd() < 0.7) {
        if (shardRnd() < 0.3 && !opts.rails) for (let i = 1; i <= 3; i++) shards.push({ x: crestX + i * 110, y: crestY + 90 - i * i * 8, got: false });
      } else if (!big && rnd() < 0.25) {
        if (shardRnd() < 0.25 && !opts.rails) for (let i = 1; i <= 3; i++) shardOnTrack(x0 + w * (0.9 + i * 0.3));
      }
      atValley = true;
      return crestX;
    }
    function hill() {
      climbDone();
      if (!nextBig) nextBig = bigSpec();
      const B = nextBig;
      // where this big hill's crest must sit so its far side is under the last launch's landing
      const target = landAt === null ? x + B.w : landAt - B.w / 2;
      const room = target - (x + B.w);                     // flat distance left to fill with swells
      if (room < 900) {                                    // too little to fill with a real swell: go now
        /* ...with its rising flank widened to take up what is left. (Dropping the leftover
           put the big hill up to 900 px early, so the flight it was placed for came down on
           its rising face: most of the slams in the 2026-12-03 playtest.) */
        const rise = B.w + Math.max(0, room), x0 = x, y0 = y;
        oneHill(B.A, B.w, true, rise);
        nextBig = bigSpec();
        landAt = flightLand(x0, y0, { A: B.A, w: rise }, y + nextBig.A * 0.5);
        return;
      }
      swell(room);
    }

    /* Where a cruising ball thrown off this big hill's rising flank comes back down to
       height yT: found by flying it, drag and all, from the point where the flank first
       curves away faster than air gravity holds it (the same test rollStep makes). The
       old range formula ignored drag and assumed the middle of the flank, and came out
       200-400 px long. */
    function flightLand(x0, y0, B, yT) {
      const v = CRUISE * LAUNCH_KEEP, k = Math.PI / B.w;
      let lx = x0 + B.w, m = 0;
      for (let X = x0 + B.w / 2; X < x0 + B.w; X += 4) {
        const u = (X - x0) * k, dy = B.A * k * Math.sin(u) / 2, ddy = B.A * k * k * Math.cos(u) / 2;
        const c = 1 / Math.sqrt(1 + dy * dy);
        if (ddy < 0 && v * v * -ddy * c * c * c > AIR_G * c) { lx = X; m = dy; break; }
      }
      const c = 1 / Math.sqrt(1 + m * m), dt = 1 / 120;
      let px = lx, py = y0 + B.A * (1 - Math.cos((lx - x0) * k)) / 2, vx = v * c, vy = v * m * c;
      for (let i = 0; i < 2400; i++) {
        const sp = Math.hypot(vx, vy), vx0 = vx, vy0 = vy;
        vx -= vx * DRAG * sp * dt; vy -= (AIR_G + vy * DRAG * sp) * dt;
        px += (vx0 + vx) / 2 * dt; py += (vy0 + vy) / 2 * dt;
        if (vy < 0 && py <= yT) break;
      }
      return px;
    }

    // a swell, no wider than `room`
    function swell(room) {
      climbDone();
      let A = (RIPPLE[0] + rnd() * (RIPPLE[1] - RIPPLE[0])) * (1 + 0.3 * difficulty());
      let w = Math.max(A * Math.PI / (2 * (RIPPLE_SLOPE[0] + rnd() * (RIPPLE_SLOPE[1] - RIPPLE_SLOPE[0]))),
        Math.PI * Math.sqrt(A * CRUISE * CRUISE / (2 * AIR_G * SWELL_HOLD)));
      if (2 * w > room) { const k = room / (2 * w); A = Math.max(SWELL_MIN, A * k * k); w = room / 2; }   // squeezed: no flatter than SWELL_MIN
      oneHill(A, w, false);
    }

    // Gaps mode only: a run-in, a steep kicker ramp, a break in the tube, and a landing hill
    function kicker() {
      climb();
      const d = difficulty();
      const P = Math.max(180, y + wave(80, 180));         // run-in drop, down to a trough under 0
      // wide enough that a cruising ball rolls down it: a tighter run-in threw the ball off its
      // top, clean over the ramp, and down short of the gap's far edge
      roll(Math.max(P * (2.4 + rnd() * 0.8), Math.PI * Math.sqrt(P * CRUISE * CRUISE / (2 * AIR_G * SWELL_HOLD))), y - P);
      const lip = (25 + rnd() * 13) * Math.PI / 180;
      const tanA = Math.tan(lip), cosA = Math.cos(lip);
      const h = 45 + rnd() * 45;
      const kick = ramp(tanA, h);
      const D = 110 + rnd() * 150;                        // far side sits this far below the lip
      /* The gap is sized for a ball that did nothing at all: dropped from rest
         at the top of the run-in, never held, at 80% of the speed that would
         leave it at the lip. Pumping only makes it easier; holding up the ramp
         or over the gap is the way to fall in. */
      const v = Math.sqrt(2 * G * Math.max(40, P - h)) * 0.8;
      const need = (L) => Math.sqrt(G * L * L / (2 * cosA * cosA * (L * tanA + D)));
      let L = 170 + d * 300 + rnd() * 140;
      while (L > 80 && need(L + 40) > v) L *= 0.92;
      const lipX = x, lipY = y;
      gap(L, D).need = need(L + 40);
      // a booster: whatever happened on the way in (a slam at its foot drops the ball to plain
      // cruising, far too slow), the ramp drives the ball up to what the gap needs, and then some
      kick.boost = need(L + 40) * BOOST_MARGIN;
      landing(lipX, lipY, lip);
      landAt = null;
    }

    function extend(toX) {
      while (x < toX) {
        const r = rnd();
        if (opts.gaps && x > 1500 && last !== 'kicker' && r < 0.35 + 0.15 * difficulty()) {
          // not under a flight still in the air off the last big hill: it would come down in the gap
          while (landAt !== null && x < landAt + 600) swell(Math.max(900, landAt + 600 - x));
          kicker(); last = 'kicker';
        }
        else { hill(); last = 'hill'; }
      }
      scheduleUpperGaps(toX);
    }

    function at(X) {
      if (!segs.length || X < segs[0].x0 || X >= segs[segs.length - 1].x1) return null;
      let i = clamp(hint, 0, segs.length - 1);
      if (X >= segs[i].x0 && X < segs[i].x1) return segs[i];
      if (i + 1 < segs.length && X >= segs[i + 1].x0 && X < segs[i + 1].x1) { hint = i + 1; return segs[i + 1]; }
      let lo = 0, hi = segs.length - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (segs[mid].x0 <= X) lo = mid; else hi = mid - 1;
      }
      hint = lo;
      return segs[lo];
    }

    function ground(X, o) {
      const s = at(X);
      if (!s || s.kind === 'gap') return null;
      s.f(X, o);
      return s;
    }

    function overlapsPerfectLanding(x0, x1) {
      x0 -= 120;
      x1 += 120;
      for (const seg of segs) {
        if (seg.x1 <= x0) continue;
        if (seg.x0 >= x1) break;
        if (seg.kind === 'steep' || seg.kind === 'ease') return true;
      }
      for (let X = x0; X <= x1; X += 40) {
        if (!ground(X, upperGapScratch)) continue;
        if (upperGapScratch.dy <= -0.4 && upperGapScratch.dy >= -2.2) return true;
      }
      return false;
    }

    function scheduleUpperGaps(toX) {
      const limit = Math.min(toX, x, 500000);
      while (upperGapPlanX < limit) {
        if (!pendingUpperGap) {
          const kind = upperRnd() < 0.5 ? 'crest' : 'down';
          const preferredPhase = kind === 'crest' ? 0.25 : 0.42 + upperRnd() * 0.13;
          pendingUpperGap = {
            planX: upperGapPlanX,
            kind,
            preferredPhase,
            phases: kind === 'crest'
              ? [0.2, 0.225, 0.25, 0.275, 0.3]
              : [0.4, 0.43, 0.46, 0.49, 0.52, 0.55, 0.58],
            width: 180 + upperRnd() * 220,
          };
        }

        const nearCycle = Math.round((pendingUpperGap.planX + upperPhase) / UPPER_WAVE - pendingUpperGap.preferredPhase);
        const candidates = [];
        for (let cycle = nearCycle - 2; cycle <= nearCycle + 5; cycle++) {
          for (const phase of pendingUpperGap.phases) {
            const center = (cycle + phase) * UPPER_WAVE - upperPhase;
            // (+1: a gap exactly the minimum apart can measure a hair under it)
            if (center < lastUpperGapCenter + UPPER_GAP_MIN_SPACING + 1 || center + pendingUpperGap.width / 2 > limit) continue;
            candidates.push({ center, phase });
          }
        }
        candidates.sort((a, b) =>
          Math.abs(a.center - pendingUpperGap.planX) - Math.abs(b.center - pendingUpperGap.planX)
          || Math.abs(a.phase - pendingUpperGap.preferredPhase) - Math.abs(b.phase - pendingUpperGap.preferredPhase));
        const placement = candidates.find(({ center }) =>
          !overlapsPerfectLanding(center - pendingUpperGap.width / 2, center + pendingUpperGap.width / 2));

        if (placement) {
          const center = placement.center;
          upperGaps.push({
            x0: center - pendingUpperGap.width / 2,
            x1: center + pendingUpperGap.width / 2,
            kind: pendingUpperGap.kind,
          });
          lastUpperGapCenter = center;
        } else if (limit < pendingUpperGap.planX + 6 * UPPER_WAVE) {
          return;
        }

        pendingUpperGap = null;
        upperGapPlanX += UPPER_GAP_MIN_SPACING + upperRnd() * UPPER_WAVE;
      }
    }

    function next(seg) {
      const i = segs.indexOf(seg);
      return i >= 0 ? segs[i + 1] || null : null;
    }

    // forget track that has scrolled well out of reach
    function trim(beforeX) {
      let n = 0;
      while (n < segs.length - 4 && segs[n].x1 < beforeX) n++;
      if (n) { segs.splice(0, n); hint = 0; }
      for (let i = shards.length - 1; i >= 0; i--) if (shards[i].x < beforeX) shards.splice(i, 1);
      for (let i = pads.length - 1; i >= 0; i--) if (pads[i].x1 < beforeX) pads.splice(i, 1);
      for (let i = upperGaps.length - 1; i >= 0; i--) if (upperGaps[i].x1 < beforeX) upperGaps.splice(i, 1);
    }

    // scenery: swells running off the left of the screen behind the start, ending level at
    // the top of the opening drop so the curve joins smoothly (the ball never goes back there)
    for (const [w, to] of [[1100, -220], [1100, 80], [1150, -180], [1150, 0]]) roll(w, to);
    // every run opens on one steep drop (the only lopsided piece outside the Gaps mode), to get going
    roll(1100, -620);
    atValley = true;
    extend(8000);

    return { seed, segs, shards, pads, upperGaps, upperY, upperAt, upperShape, upperSurface, extend, at, ground, next, trim, get end() { return x; } };
  }


  // ---------- state ----------
  const S = {
    mode: save.mode, phase: 'menu', track: null,
    ball: null, held: false, frozen: false, noChase: false,
    t: 0, dist: 0, bonus: 0, runShards: 0, streak: 0, perfects: 0, fever: 0,
    clock: 0, penalty: 0, chaseX: 0, falls: 0, gaps: 0, slams: 0, maxAir: 0, maxHeight: 0, ladders: 0, snakes: 0,
    overT: 0, overReason: '', newBest: {}, paused: false, lastLip: null, landT: -1, bestX: 0, noProgT: 0, flow: 0,
    buff: 1,                                // Race: the rubber band's nudge to cruising speed
    upperOn: false, upperCooldown: 0, upperSide: 0, upperIndex: 0, upperLines: 1, ceilingGlideDistance: 0, saveBestT: 0,
    aim: 1, wasHeld: false, holdT: 0, pressT: 0, relT: 99, jumps: 0, jumpFlight: false,
  };
  const O = { y: 0, dy: 0, ddy: 0 };        // scratch for physics
  const Q = { y: 0, dy: 0, ddy: 0 };        // scratch for the camera and drawing

  function newBall() {
    return { x: -640, y: 0, vx: 0, vy: 0, s: 0, on: true, ang: 0, spin: 0, air: 0, offx: 0, offy: R };
  }

  function resetWorld(seed) {
    if (seed == null) seed = S.mode === 'sprint' ? SPRINT_SEED : pickSeed();
    S.track = makeTrack(seed, { gaps: S.mode === 'ladders', pads: S.mode === 'ladders', rails: S.mode === 'airtime' });
    S.ball = newBall();
    S.track.ground(S.ball.x, O);
    S.ball.y = O.y;
    Object.assign(S, {
      held: false, noProgT: 0, flow: 0, landT: -1, t: 0, dist: 0, bonus: 0, runShards: 0, streak: 0, perfects: 0, fever: 0,
      clock: 0, airSec: 0, penalty: 0, falls: 0, gaps: 0, slams: 0, maxAir: 0, maxHeight: 0, ladders: 0, snakes: 0,
      chaseX: S.ball.x - CHASE_OPEN, overT: 0, overReason: '', newBest: {}, buff: 1,
      upperOn: false, upperCooldown: 0, upperSide: 0, upperIndex: 0, upperLines: 1, ceilingGlideDistance: 0, saveBestT: 0,
      aim: 1, wasHeld: false, holdT: 0, pressT: 0, relT: 99, jumps: 0, jumpFlight: false,
    });
    S.bestX = S.ball.x;
    S.seed = seed;
    S.shardDice = mulberry32((seed ^ 0x3c6e) >>> 0);
    S.nextShardX = S.ball.x + 1500 + S.shardDice() * 1500;
    on('reset', seed);
  }

  // the state part of choosing a mode; the page does the buttons and the panel
  function selectMode(mode) {
    if (!MODES[mode]) return false;
    S.mode = mode;
    S.phase = 'menu';
    S.noChase = false;                     // a test's start(..., { noChase }) must not outlive it
    resetWorld();
    return true;
  }

  function startRun() {
    if (S.phase === 'over') resetWorld();
    S.phase = 'run';
    S.ball.s = START_SPEED;
    on('run');
    sfx('go');
  }

  function updateAirtimeBests(force = false) {
    if (S.mode !== 'airtime') return false;
    const b = save.best.airtime || (save.best.airtime = {});
    const dist = Math.floor(S.dist);
    const height = +S.maxHeight.toFixed(1);
    const air = +S.airSec.toFixed(1);
    let changed = false;
    if (dist > (b.dist || 0)) { b.dist = dist; changed = true; }
    if (height > (b.height || 0)) { b.height = height; changed = true; }
    if (air > (b.air || 0)) { b.air = air; changed = true; }
    if ((changed && force) || (changed && S.saveBestT <= 0)) {
      S.saveBestT = 1;
      on('save');
    }
    return changed;
  }

  function finish(reason) {
    if (S.phase !== 'run') return;
    S.phase = 'over'; S.overReason = reason; S.overT = 0;
    const m = S.mode, b = save.best[m] || (save.best[m] = {}), nb = {};
    const dist = Math.floor(S.dist);
    if (m === 'endless') {
      const score = dist + S.bonus;
      if (score > b.score) { b.score = score; nb.score = true; }
      if (dist > b.dist) { b.dist = dist; nb.dist = true; }
    } else if (m === 'airtime') {
      const old = { dist: b.dist || 0, height: b.height || 0, air: b.air || 0 };
      updateAirtimeBests(true);
      if (S.dist > old.dist) nb.dist = true;
      if (S.maxHeight > old.height) nb.height = true;
      if (S.airSec > old.air) nb.air = true;
    } else if (m === 'race') {
      // a race has a winner, not a best: the page says who
    } else if (reason === 'finish') {
      const t = S.clock + S.penalty;
      if (!b.time || t < b.time) { b.time = t; nb.time = true; }
    }
    S.newBest = nb;
    on('save');
    if (reason === 'void' || reason === 'caught' || reason === 'time') { on('shake', 0.5); sfx('over'); }
    else sfx('finish');
    on('finish', reason);
  }

  // ---------- physics ----------
  function tick(dt) {
    const b = S.ball, T = S.track;
    S.upperCooldown = Math.max(0, S.upperCooldown - dt);
    S.saveBestT = Math.max(0, S.saveBestT - dt);
    // the button, for timed jumps and landing aim: how long it was held on the ground, and
    // whether it was let go on the way up a slope
    const held = S.held && S.phase === 'run';
    if (held) { if (b.on || S.upperOn) S.holdT += dt; }
    else if (S.wasHeld) {
      S.pressT = S.holdT; S.holdT = 0; S.relT = 0;
      const surf = S.upperOn ? T.upperShape(b.x, O, S.upperIndex) : b.on ? T.ground(b.x, O) : null;
      S.relUp = !!surf && (S.upperOn ? S.upperSide > 0 : true) && O.dy * Math.sign(b.s || 1) > 0;
      if (!b.on && !S.upperOn) aim();                     // let go of a dive: aim the rest of the flight
    } else S.relT += dt;
    S.wasHeld = held;
    if (S.upperOn) upperRollStep(dt);
    else if (b.on) rollStep(dt);
    else flyStep(dt);
    if (S.phase !== 'run') return;

    // the drawn ball sits one radius out along the normal; ease it there after a landing
    if (b.on && T.ground(b.x, O)) {
      const n = 1 / Math.sqrt(1 + O.dy * O.dy);
      const k = 1 - Math.exp(-dt * 30);
      b.offx += (-O.dy * n * R - b.offx) * k;
      b.offy += (n * R - b.offy) * k;
    }

    S.t += dt;
    S.dist = Math.max(S.dist, b.x / PX_PER_M);
    if (T.ground(b.x, O)) {
      const height = Math.max(0, b.y - O.y) / PX_PER_M;
      S.maxHeight = Math.max(S.maxHeight, height);
    }
    if (S.mode === 'airtime') {
      while (S.maxHeight * PX_PER_M >= UPPER_FIRST_UNLOCK + (S.upperLines - 1) * UPPER_LAYER_SPACING) S.upperLines++;
    }
    // the ball always rolls on, but should a run ever stop covering new ground, offer a restart
    if (b.x > S.bestX + PROGRESS_PX) { S.bestX = b.x; S.noProgT = 0; } else S.noProgT += dt;
    if (S.fever > 0) S.fever = Math.max(0, S.fever - dt);
    T.extend(b.x + 7000);
    placeShards();

    // shards
    const cx = b.x + b.offx, cy = b.y + b.offy, rr = (R + 14) * (R + 14);
    for (const sh of T.shards) {
      if (sh.got || Math.abs(sh.x - cx) > MAGNET || sh.line >= S.upperLines) continue;   // not on a rail line still to come
      let dx = sh.x - cx, dy = sh.y - cy;
      const d = Math.hypot(dx, dy);
      if (d < MAGNET && d > 1) {                // drawn in: the ball is in the air most of a run, on no fixed path
        const pull = Math.min(d, (MAGNET_PULL + Math.hypot(b.vx, b.vy)) * dt) / d;
        sh.x -= dx * pull; sh.y -= dy * pull;
        dx = sh.x - cx; dy = sh.y - cy;
      }
      if (dx * dx + dy * dy < rr) {
        sh.got = true;
        const v = (sh.v || 1) * (S.fever > 0 ? 2 : 1);
        S.runShards += v; save.shards += v;
        burst(sh.x, sh.y, skinRGB(save.skin, S.t), 8, 160);
        sfx('shard');
      }
    }

    if (S.mode === 'endless' && !S.noChase) {
      const v = Math.min(CHASE_MAX, CHASE_START + CHASE_RAMP * S.t);
      S.chaseX = Math.max(S.chaseX + v * dt, b.x - CHASE_LAG);
      if (S.chaseX >= b.x) finish('caught');
    } else if (S.mode === 'airtime') {
      if (!b.on) S.airSec += dt;
      updateAirtimeBests();
    } else if (S.mode === 'sprint') {
      S.clock += dt;
      if (b.x >= SPRINT_M * PX_PER_M) finish('finish');
    } else if (S.mode === 'ladders') {
      S.clock += dt;
      if (b.x >= LADDERS_M * PX_PER_M) finish('finish');
    } else if (S.mode === 'race') {
      S.clock += dt;
      if (b.x >= RACE_M * PX_PER_M) finish('finish');
    }
  }

  // shards ahead of the ball, at its level (see SHARD_EVERY)
  const SQ = { y: 0, dy: 0, ddy: 0 };
  function placeShards() {
    const b = S.ball, T = S.track, r = S.shardDice;
    while (S.nextShardX < b.x + SHARD_AHEAD) {
      const X = S.nextShardX;
      let base = T.ground(X, SQ) ? SQ.y : b.y - 300, line = -1;
      if (S.mode === 'airtime') {
        const k = Math.floor((b.y - T.upperY(X)) / UPPER_LAYER_SPACING);
        if (k >= 0) { line = Math.min(k, S.upperLines - 1); base = T.upperY(X) + line * UPPER_LAYER_SPACING; }
      }
      const n = 4 + (r() * 3 | 0);
      for (let i = 0; i < n; i++) T.shards.push({ x: X + i * 45, y: base + SHARD_FLOOR + i * SHARD_COLUMN / 5, got: false });
      const up = line + 1;
      if (S.mode === 'airtime' && r() < SHARD_LURE && up < S.upperLines) {
        for (let i = 0; i < 3; i++) {
          const LX = X + 700 + i * 100, Y = T.upperAt(LX, up);
          if (Y != null) T.shards.push({ x: LX, y: Y + R, got: false, line: up, v: up + 2 });
        }
      }
      S.nextShardX += SHARD_EVERY[0] + r() * (SHARD_EVERY[1] - SHARD_EVERY[0]);
    }
  }

  // Both the ground and the gold rail use one rolling acceleration model.
  function rollSpeedStep(dt, m, boost = 0) {
    const b = S.ball, c = 1 / Math.sqrt(1 + m * m), sn = m * c;
    const g = G * (S.held ? HOLD_G : 1);
    let a = -g * sn - Math.sign(b.s) * (ROLL + DRAG * b.s * b.s);
    if (S.fever > 0 && b.s > 0) a += FEVER_PUSH;
    if (S.phase === 'run') {
      const target = cruise();
      if (b.s > 0 && b.s < target && sn > 0) a += g * sn * CLIMB_ASSIST;
      a += (target - b.s) * (b.s < target ? CRUISE_PULL : S.mode === 'airtime' || S.mode === 'endless' ? CRUISE_EASE : COURSE_EASE);
      if (b.s < target * CRUISE_FLOOR) a = Math.max(a, (target - b.s) * 6);
      if (boost && b.s < boost) a = Math.max(a, (boost - b.s) * 8);
    }
    b.s = clamp(b.s + a * dt, -MAX_SPEED, MAX_SPEED);
    return { c, sn };
  }

  function rollStep(dt) {
    const b = S.ball, T = S.track;
    const cur = T.ground(b.x, O);
    if (!cur) { takeOff(b.s, 0); return; }
    const m = O.dy, c = 1 / Math.sqrt(1 + m * m);
    // The track curves away (convex) faster than gravity can bend the ball's path: it lifts off.
    // Judged against the gravity it would have in the air, or a held ball hops every step.
    const curv = O.ddy * c * c * c;
    // just landed: stay down a moment (a steepening landing hill is convex and would throw it straight back up)
    if (curv < 0 && S.t - S.landT > SETTLE && b.s * b.s * -curv > airG(S.held) * c) { takeOff(b.s, m, cur.lip); return; }
    const { sn } = rollSpeedStep(dt, m, cur.boost);
    const nx = b.x + b.s * c * dt;
    const here = T.at(b.x), seg = T.at(nx);
    if (!seg) { b.s = Math.max(0, b.s); return; }       // the start of the track is a wall
    b.ang -= b.s * dt / R;
    // Over a lip: the next piece turns down more steeply than this one ends, so the ball
    // carries on along the old tangent and the tube drops away beneath it.
    if (seg !== here && seg.kind !== 'gap') {
      const dir = Math.sign(b.s);
      seg.f(nx, Q);
      if (dir * Q.dy < dir * m - LIP_KINK) {
        b.x = nx; b.y += b.s * sn * dt;
        takeOff(b.s, m, true);
        return;
      }
    }
    if (seg.kind === 'gap') {                           // rolled off the end of the tube
      b.vx = b.s * c; b.vy = b.s * sn;
      if (b.vx > 0) b.vy += FLOW_POP * S.flow + BASE_POP;
      b.x = nx; b.y += b.s * sn * dt;
      leaveGround();
      aim();
      if (b.vx > 0) { S.gaps++; S.lastLip = { s: Math.round(b.s), need: Math.round(seg.need) }; }
      return;
    }
    b.x = nx;
    T.ground(nx, O);
    b.y = O.y;
  }

  function upperRollStep(dt) {
    const b = S.ball, T = S.track, side = S.upperSide;
    if (!T.upperSurface(b.x, O, S.upperIndex)) T.upperShape(b.x, O, S.upperIndex);
    const m = O.dy, c = 1 / Math.sqrt(1 + m * m);
    const curv = side * O.ddy * c * c * c;
    const fade = clamp((S.ceilingGlideDistance - CEILING_GLIDE_HOLD) / CEILING_GLIDE_FADE, 0, 1);
    // on top, the rail holds the ball over its crests unless the player has just timed a jump
    const stickiness = side < 0 ? lerp(CEILING_STICKINESS, 1, fade) : jumpReady() ? 1 : RAIL_GRIP;
    const releaseThreshold = airG(S.held) * c * stickiness;
    if ((curv < 0 && S.t - S.landT > SETTLE && b.s * b.s * -curv > releaseThreshold) || (side < 0 && fade > 0 && dropLandsWell(m))) {
      const nx = b.x + b.s * c * dt;
      T.upperShape(nx, Q, S.upperIndex);
      b.x = nx;
      b.y = Q.y + side * R;
      b.ang -= b.s * dt / R;
      takeOff(b.s, Q.dy, true, side);
      S.upperCooldown = UPPER_COOLDOWN;
      return;
    }
    const { c: tangentX, sn } = rollSpeedStep(dt, m);
    const nx = b.x + b.s * tangentX * dt;
    const distance = Math.abs(nx - b.x);
    b.ang -= b.s * dt / R;
    if (!T.upperSurface(nx, Q, S.upperIndex)) T.upperShape(nx, Q, S.upperIndex);
    b.x = nx;
    b.y = Q.y + side * R;
    if (T.upperAt(nx, S.upperIndex) == null) {
      takeOff(b.s, Q.dy, true, side);
      S.upperCooldown = UPPER_COOLDOWN;
      return;
    }
    if (side < 0) S.ceilingGlideDistance += distance;
    b.vx = b.s * tangentX;
    b.vy = b.s * sn;
    b.spin = -b.s / R;
    b.offx = 0;
    b.offy = 0;
  }

  /* While a ceiling glide's grip fades, let go the moment the drop would land a Perfect,
     rather than wherever the grip runs out (a fall of 17-35 m onto whatever lay below: most
     of the slams left after the 2026-12-03 rebalance). Checked every CEILING_LOOK s. */
  let dropLookT = 0;
  function dropLandsWell(m) {
    if (S.t < dropLookT || S.phase !== 'run') return false;
    dropLookT = S.t + CEILING_LOOK;
    const b = S.ball, c = 1 / Math.sqrt(1 + m * m);
    const from = { x: b.x, y: b.y, vx: b.s * c, vy: b.s * m * c - FLOW_POP * S.flow };
    if (from.vx <= 0 || from.vy >= 0) return false;
    const keep = S.aim;
    let ok = false;
    for (const a of AIMS) {
      if (a < AIM_DROP[0] || a > AIM_DROP[1]) continue;
      S.aim = a;
      const L = predictLanding(false, from);
      if (L && L.grade === 'perfect') { ok = true; break; }
    }
    S.aim = keep;
    return ok;
  }

  function takeOff(s, m, lip, side = 1) {
    const b = S.ball, c = 1 / Math.sqrt(1 + m * m);
    b.vx = s * c; b.vy = s * m * c;
    if (S.phase === 'run' && b.vx > 0) b.vy += side * (FLOW_POP * S.flow + (lip ? BASE_POP : 0));
    // a timed jump: let go on the way up, after holding down through the dip
    const jump = S.phase === 'run' && side > 0 && b.vx > 0 && b.vy > 0 && jumpReady();
    if (jump) {
      const q = Math.min(1, S.pressT / JUMP_HOLD), sp = Math.hypot(b.vx, b.vy);
      b.vx += b.vx / sp * JUMP_KICK * q;
      b.vy += b.vy / sp * JUMP_KICK * q + JUMP_POP * q;
      S.relUp = false; S.jumps++;
      if (q > 0.9) { say('GREAT JUMP', [34, 230, 255], 0.8, 30); burst(b.x, b.y, [34, 230, 255], 12, 220); }
      else say('jump', [150, 220, 255], 0.6, 30);
      sfx(q > 0.9 ? 'jump' : 'hop');
    }
    leaveGround();
    S.jumpFlight = jump;
    aim(side < 0 || jump ? AIM_DROP : AIM);              // a timed jump has earned a good landing
  }
  // let go on the way up, recently, after a real press: the next take-off is a timed jump
  const jumpReady = () => !S.held && S.relUp && S.relT < JUMP_WINDOW && S.pressT > 0.12;

  const cruise = () => (CRUISE + FLOW_SPEED * S.flow) * S.buff;
  const gliding = () => S.streak >= GLIDE_STREAK;
  // gravity in flight: a dive while held; a glide on a Perfect streak, and the landing aim, when not
  const airG = (held) => AIR_G * (held ? DIVE_G : (gliding() ? GLIDE_G : 1) * S.aim);

  // pick the landing aim (see AIM): the scale nearest 1 that lands a Perfect, else a Good
  const AIMS = [1, 0.93, 1.07, 0.86, 1.15, 0.8, 1.25, 0.7, 1.4, 0.6, 1.6];
  function aim(range = AIM) {
    S.aim = 1;
    const b = S.ball;
    if (S.phase !== 'run' || b.on || S.upperOn || b.vx <= 0) return;
    let good = null;
    for (const a of AIMS) {
      if (a < range[0] || a > range[1]) continue;
      S.aim = a;
      const L = predictLanding(false);
      if (L && L.grade === 'perfect') return;
      if (L && L.grade === 'good' && good === null) good = a;
    }
    S.aim = good ?? 1;
  }


  function leaveGround() {
    const b = S.ball;
    S.jumpFlight = false;
    b.on = false; S.upperOn = false; S.upperSide = 0; S.upperIndex = 0; S.ceilingGlideDistance = 0; b.air = 0;
    b.spin = -Math.hypot(b.vx, b.vy) * Math.sign(b.vx || 1) / R;
  }

  function flyStep(dt) {
    const b = S.ball, T = S.track;
    const g = airG(S.held && S.phase === 'run');
    const sp = Math.hypot(b.vx, b.vy), vx0 = b.vx, vy0 = b.vy;
    b.vx -= b.vx * DRAG * sp * dt;
    b.vy -= (g + b.vy * DRAG * sp) * dt;
    // average of old and new velocity: exact under gravity, so a lift-off clears the curve it left
    const nx = b.x + (vx0 + b.vx) / 2 * dt, ny = b.y + (vy0 + b.vy) / 2 * dt;
    b.ang += b.spin * dt;
    b.air += dt;
    if (S.phase !== 'run') { b.x = nx; b.y = ny; return; }   // falling away behind the results card
    let upperTarget = null;
    for (let [line, top] = nearLines(nx, ny); line < top; line++) {
      const upperY = T.upperAt(nx, line);
      if (upperY == null || !T.upperSurface(nx, Q, line)) continue;
      const distance = Math.abs(ny - upperY) / Math.sqrt(1 + Q.dy * Q.dy);
      if (distance > R * 1.35 || (upperTarget && distance >= upperTarget.distance)) continue;
      const touch = railContact(b.x, b.y, ny, b.vx, b.vy, line, S.jumpFlight);
      if (touch === 'bounce') {
        if (!railBounce(b, Q.dy)) continue;
        b.x = nx;
        on('shake', 0.08); burst(nx, upperY, [255, 230, 90], 6, 120); sfx('good');
        aim();
        return;
      }
      if (touch === 'catch') upperTarget = { line, y: upperY, distance };
    }
    if (S.mode === 'airtime' && upperTarget && S.upperCooldown <= 0) {
      const upperY = upperTarget.y;
      T.upperSurface(nx, Q, upperTarget.line);
      const previousUpper = T.upperAt(b.x, upperTarget.line);
      S.upperSide = previousUpper == null ? (ny >= upperY ? 1 : -1) : b.y >= previousUpper ? 1 : -1;
      const c = 1 / Math.sqrt(1 + Q.dy * Q.dy), sn = Q.dy * c;
      const air = b.air;
      // on top it is a landing like any other; underneath, a ceiling glide keeps its momentum
      const grade = S.upperSide > 0 ? settle(Q.dy, true) : null;
      // a ceiling glide keeps its speed: the touch was glancing, or it would have passed through
      if (!grade) b.s = clamp(Math.hypot(b.vx, b.vy) * Math.sign(b.vx * c + b.vy * sn || 1), -MAX_SPEED, MAX_SPEED);
      S.aim = 1;
      S.upperOn = true;
      S.upperIndex = upperTarget.line;
      S.ceilingGlideDistance = 0;
      S.landT = S.t;
      b.y = upperY + S.upperSide * R;
      if (grade) { S.maxAir = Math.max(S.maxAir, air); judge(grade, air); }
      b.vx = b.s * c;
      b.vy = b.s * sn;
      b.spin = -b.s / R;
      b.offx = 0;
      b.offy = 0;
      if (S.upperSide < 0) say('CEILING GLIDE', [255, 230, 90], 1.1);
      burst(nx, upperY, [255, 230, 90], 14, 180);
      b.x = nx;
      b.ang += b.spin * dt;
      b.air += dt;
      return;
    }
    const from = T.at(b.x), seg = T.at(nx);
    if (!seg) { b.vx = Math.abs(b.vx) * 0.3; return; }
    if (seg.kind !== 'gap' && T.ground(nx, O) && ny <= O.y) {
      // Coming out of a gap well below the far edge is hitting the end of the tube side-on.
      if (from && from.kind === 'gap' && O.y - ny > R) {
        b.vx = -b.vx * 0.3;
        on('shake', 0.25);
        burst(b.x, b.y + R, RED, 10, 220);
        sfx('slam');
        return;
      }
      b.x = nx;
      touchDown(O);
      return;
    }
    b.x = nx; b.y = ny;
    if (seg.kind === 'gap' && b.y < seg.yLow - FALL_DEPTH) fell(seg);
  }

  // the gold rail lines a ball at (x, y) could be touching: the ones either side of it
  function nearLines(x, y) {
    if (S.mode !== 'airtime') return [0, 0];
    const k = Math.floor((y - S.track.upperY(x)) / UPPER_LAYER_SPACING);
    return [clamp(k, 0, S.upperLines), clamp(k + 2, 0, S.upperLines)];
  }

  /* What a flight does where it meets a gold rail: 'catch' (land on top, or a ceiling glide
     underneath), 'pass' (go on through) or 'bounce' (off the underside).
     - From above it is a landing, except for a timed jump still rising away from it.
     - From below, a timed jump passes up through it, like a platformer's one-way ledge, and
       can come down on top: a level up (Amber, 2026-12-03: "if you time it right ... you can
       try to go up a level"). A glancing touch starts a ceiling glide, and anything else
       bounces softly off, keeping its speed along the rail and its flow. (Every steep rise used
       to stick underneath, losing two thirds of its speed, then drop into a hillside; letting
       every rise through let a ball that never pressed climb rail after rail.) */
  function railContact(x, y, ny, vx, vy, line, jump) {
    const T = S.track, prev = T.upperAt(x, line), here = T.upperAt(x + 1, line);
    T.upperShape(x, Q, line);
    const under = prev == null ? ny < here : y < prev;
    if (!under) return jump && vy - Q.dy * vx > 0 ? 'pass' : 'catch';     // still rising from passing up through it
    const c = 1 / Math.sqrt(1 + Q.dy * Q.dy), sp = Math.hypot(vx, vy) || 1;
    const mis = Math.acos(clamp((vx * c + vy * Q.dy * c) / sp, -1, 1)) * 180 / Math.PI;
    return mis <= PERFECT_DEG ? 'catch' : jump ? 'pass' : 'bounce';
  }
  /* Off the underside of a rail of slope m: a bump of the head. The climb is reversed and
     mostly absorbed, and the forward speed kept. (Reflecting off the rail's normal threw the
     ball backwards off a steep stretch.) */
  function railBounce(v, m) {
    if (v.vy - m * v.vx <= 0) return false;                        // already moving away from it
    v.vy = Math.min(v.vy, m * v.vx) - RAIL_BOUNCE * Math.abs(v.vy);
    return true;
  }

  function touchDown(o) {
    const b = S.ball, air = b.air;
    b.on = true; b.y = o.y; S.landT = S.t;
    const grade = settle(o.dy);
    S.maxAir = Math.max(S.maxAir, air);
    judge(grade, air);
    if (S.mode === 'ladders' && grade !== 'hop') padUnder(grade);
  }

  /* Grade a landing on a surface of slope m and set the ball's rolling speed from it: the
     ground and the top of the gold rail alike. (The rail used to keep only the along-rail
     part of the velocity, so a steep flight onto its flat top stopped the ball dead, or
     rolled it backwards, every few seconds.) */
  function settle(m, rail = false) {
    const b = S.ball, c = 1 / Math.sqrt(1 + m * m);
    S.aim = 1;
    const sp = Math.hypot(b.vx, b.vy) || 1;
    const vt = b.vx * c + b.vy * m * c;
    const mis = Math.acos(clamp(vt / sp, -1, 1)) * 180 / Math.PI;
    const air = b.air;
    let grade;
    if (air < HOP_AIR) { grade = 'hop'; b.s = vt; }
    else if (mis <= PERFECT_DEG && vt > 0) {
      grade = 'perfect';
      S.flow = Math.min(FLOW_MAX, S.flow + 1);
      b.s = Math.max(sp, cruise()) + PERFECT_KICK;
    } else if (rail && mis > GOOD_DEG) {
      /* The gold rail catches like a grind rail: what would be a slam snaps on at cruising
         speed, as a Good that costs a level of flow, unless a timed jump brought it there
         (that is going up a level, the point of a jump). Half of every wave rises to meet a
         falling ball, so graded like the ground, landing up there was mostly slams. */
      grade = 'good';
      if (!S.jumpFlight) S.flow = Math.max(0, S.flow - 1);
      b.s = Math.max(vt * GOOD_KEEP, cruise());
    } else if (mis <= GOOD_DEG) {
      grade = 'good';
      // a small effect: a little speed, no flow gained, none lost (costing a level kept
      // every run under flow 5 however cleanly it was flown)
      b.s = vt * GOOD_KEEP;
    } else {
      // back to plain cruising, still rolling on, and half the flow gone (all of it made a
      // single misjudged hill wipe out a whole chain)
      grade = 'slam';
      S.flow = Math.floor(S.flow / 2);
      b.s = Math.sign(b.vx || 1) * Math.max(SLAM_MIN, CRUISE);
    }
    b.s = clamp(b.s, -MAX_SPEED, MAX_SPEED);
    return grade;
  }

  // ---------- Snakes & Ladders ----------
  const padAt = (X) => S.track.pads.find((p) => !p.used && X >= p.x0 && X <= p.x1) || null;
  function padUnder(grade) {
    const p = padAt(S.ball.x);
    if (!p) return;
    if (p.kind === 'ladder' && grade !== 'perfect') return;    // a ladder wants it exact
    p.used = true;
    if (p.kind === 'ladder') { S.ladders++; warp(LADDER_M, 'LADDER', LIME); }
    else { S.snakes++; warp(-SNAKE_M, 'SNAKE', RED); }
  }
  // Move the ball along the course by `m` metres, onto rolling ground (never into a gap, a
  // kicker's ramp or a landing hill), still rolling at least at cruising speed.
  function warp(m, word, col) {
    const b = S.ball, T = S.track, end = LADDERS_M * PX_PER_M - 400;
    let X = clamp(b.x + m * PX_PER_M, T.segs[0].x0 + 200, Math.max(b.x, end));
    T.extend(X + 7000);
    const step = m > 0 ? 40 : -40;
    for (let i = 0; i < 400; i++, X += step) {
      const seg = T.at(X);
      if (seg && (seg.kind === 'roll' || seg.kind === 'flat') && T.ground(X, O)) break;
    }
    b.x = X; b.y = O.y; b.on = true; b.air = 0; b.offx = 0; b.offy = R;
    b.s = Math.max(Math.abs(b.s), cruise());
    S.landT = S.t;
    S.bestX = Math.max(S.bestX, b.x);
    on('trail-reset');
    on('flash', 0.35);
    say(`${word} ${m > 0 ? '+' : '−'}${Math.abs(m)} m`, col, 1.2, -30);
    sfx(m > 0 ? 'fever' : 'slam');
  }

  function judge(grade, air) {
    const b = S.ball, cx = b.x, cy = b.y + R;
    if (grade === 'hop') return;
    if (air >= BIG_AIR) {
      S.bonus += Math.round(air * 30);
      say(`BIG AIR ${air.toFixed(1)}s`, [34, 230, 255], 0.9);
    }
    if (grade === 'perfect') {
      S.streak++; S.perfects++; S.bonus += 50;
      say('PERFECT', LIME);
      burst(cx, cy, LIME, 14, 260);
      sfx('perfect');
      if (S.streak % FEVER_STREAK === 0) ignite();
    } else if (grade === 'good') {
      S.streak = 0; S.bonus += 10;
      say('good', [200, 190, 255], 0.6);
      burst(cx, cy, skinRGB(save.skin, S.t), 6, 160);
      sfx('good');
    } else {
      S.streak = 0; S.slams++;
      say('SLAM', RED);
      on('shake', 0.35);
      burst(cx, cy, RED, 22, 340);
      sfx('slam');
    }
  }

  function ignite() {
    const b = S.ball;
    S.fever = FEVER_TIME;
    if (b.on) b.s += FEVER_KICK * Math.sign(b.s || 1);
    else { const sp = Math.hypot(b.vx, b.vy) || 1; b.vx += b.vx / sp * FEVER_KICK; b.vy += b.vy / sp * FEVER_KICK; }
    on('flash', 0.5);
    say('ON FIRE', FIRE, 1.2, -34);
    sfx('fever');
  }

  function fell(gapSeg) {
    const b = S.ball, T = S.track;
    S.falls++;
    if (S.mode === 'endless') { finish('void'); return; }
    // Snakes & Ladders: a gap is a snake, back down the course rather than the end of the run
    if (S.mode === 'ladders') { S.snakes++; warp(-SNAKE_M, 'SNAKE', RED); return; }
    // put it back on the far side, rolling, and charge for it
    const far = T.next(gapSeg);
    b.x = (far ? far.x0 : gapSeg.x1) + 60;
    T.extend(b.x + 7000);
    T.ground(b.x, O);
    b.y = O.y; b.on = true; b.s = RESPAWN_SPEED; b.air = 0;
    S.streak = 0;
    on('trail-reset');
    on('flash', 0.35);
    if (S.mode !== 'airtime') { S.penalty += SPRINT_FALL; say(`+${SPRINT_FALL}s`, RED); }
    sfx('slam');
  }


  /* Where the ball will come down if the player keeps doing what they are doing:
     holding (diving) or not. Flies the same physics forward, and grades the
     landing it finds. Amber's slams were all long flights she didn't dive on —
     from high up, where you'll land is hard to judge by eye. */
  // held: fly the rest of the flight holding (a dive) or not; by default, whatever the button is doing now
  // from: fly from this { x, y, vx, vy } rather than the ball (and its rail cooldown)
  function predictLanding(held = S.held, from = null) {
    const b = from || S.ball, T = S.track;
    let x = b.x, y = b.y, vx = b.vx, vy = b.vy;
    let upperCooldown = from ? UPPER_COOLDOWN : S.upperCooldown;
    const g = airG(held), dt = 1 / 60, path = [];
    for (let i = 0; i < 300; i++) {
      upperCooldown = Math.max(0, upperCooldown - dt);
      const sp = Math.hypot(vx, vy), vx0 = vx, vy0 = vy;
      vx -= vx * DRAG * sp * dt; vy -= (g + vy * DRAG * sp) * dt;
      const nx = x + (vx0 + vx) / 2 * dt, ny = y + (vy0 + vy) / 2 * dt;
      let upperTarget = null, bounced = false;
      for (let [line, top] = nearLines(nx, ny); line < top; line++) {
        const upperY = T.upperAt(nx, line);
        if (upperY == null || !T.upperSurface(nx, Q, line)) continue;
        const distance = Math.abs(ny - upperY) / Math.sqrt(1 + Q.dy * Q.dy);
        if (distance > R * 1.35 || (upperTarget && distance >= upperTarget.distance)) continue;
        const touch = railContact(x, y, ny, vx, vy, line, S.jumpFlight);
        if (touch === 'bounce') { const v = { vx, vy }; if (!railBounce(v, Q.dy)) continue; vx = v.vx; vy = v.vy; bounced = true; break; }
        if (touch === 'catch') upperTarget = { line, y: upperY, distance };
      }
      if (bounced) { x = nx; path.push(x, y); continue; }
      if (S.mode === 'airtime' && upperTarget && upperCooldown <= 0) {
        T.upperSurface(nx, Q, upperTarget.line);
        const c = 1 / Math.sqrt(1 + Q.dy * Q.dy), speed = Math.hypot(vx, vy) || 1;
        const mis = Math.acos(clamp((vx * c + vy * Q.dy * c) / speed, -1, 1)) * 180 / Math.PI;
        path.push(nx, ny);
        return { x: nx, y: upperTarget.y, dy: Q.dy, grade: mis <= PERFECT_DEG ? 'perfect' : mis <= GOOD_DEG ? 'good' : 'slam', path, upper: true, upperIndex: upperTarget.line };
      }
      const from = T.at(x), seg = T.at(nx);
      if (!seg) return null;
      if (seg.kind !== 'gap' && T.ground(nx, Q) && ny <= Q.y) {
        if (from && from.kind === 'gap' && Q.y - ny > R) return { x: nx, y: Q.y, grade: 'slam', path };
        const c = 1 / Math.sqrt(1 + Q.dy * Q.dy), s2 = Math.hypot(vx, vy) || 1;
        const mis = Math.acos(clamp((vx * c + vy * Q.dy * c) / s2, -1, 1)) * 180 / Math.PI;
        return { x: nx, y: Q.y, dy: Q.dy, grade: mis <= PERFECT_DEG ? 'perfect' : mis <= GOOD_DEG ? 'good' : 'slam', path };
      }
      x = nx; y = ny;
      if (i % 4 === 0) path.push(x, y);
      if (seg.kind === 'gap' && y < seg.yLow - FALL_DEPTH) return { x, y, grade: 'slam', path };
    }
    return null;
  }

  /* The ring is where you come down if you let go now; the small diamond is where you
     come down if you hold all the way. Holding bends the flight down as you go, so the
     ring slides back steadily towards the diamond rather than jumping. (One marker that
     followed the button leapt to the dive spot on a press and back on a release.) */

  return {
    mulberry32, hsl, skinRGB, makeTrack, newBall, resetWorld, startRun, finish, tick, rollStep, takeOff, leaveGround, flyStep, touchDown, judge, ignite, fell, predictLanding, PX_PER_M, STEP, G, AIR_G, CRUISE, FLOW_SPEED, FLOW_MAX, FLOW_POP, BASE_POP, CRUISE_PULL, CRUISE_EASE, CLIMB_ASSIST, CRUISE_FLOOR, HOLD_G, DIVE_G, DRAG, ROLL, MAX_SPEED, R, PERFECT_DEG, GOOD_DEG, GLIDE_STREAK, GLIDE_G, SETTLE, HOP_AIR, GOOD_KEEP, SLAM_MIN, LIP_KINK, LIP_CURVE, BOOST_MARGIN, LAND_SLOPE, LAND_RUN, RAMP_Q, RIPPLE, RIPPLE_SLOPE, BIG_HILL, BIG_SLOPE, SWELL_MIN, SWELL_HOLD, BIG_WAVE, LAUNCH_KEEP, REACH_FIT, PERFECT_KICK, FEVER_STREAK, FEVER_TIME, FEVER_KICK, FEVER_PUSH, BIG_AIR, START_SPEED, CHASE_START, CHASE_RAMP, CHASE_MAX, CHASE_LAG, CHASE_OPEN, SPRINT_M, SPRINT_SEED, SPRINT_FALL, LADDERS_M, LADDER_M, SNAKE_M, padAt, warp, RACE_M, RACE_FULL, RACE_LEAD, RACE_CHASE, rubberBand, NO_PROGRESS, PROGRESS_PX, RESPAWN_SPEED, FALL_DEPTH, ZONE_M, LEAD_FROM, UPPER_WAVE, UPPER_GAP_MIN_SPACING, CEILING_STICKINESS, CEILING_GLIDE_HOLD, CEILING_GLIDE_FADE, UPPER_FIRST_UNLOCK, UPPER_LAYER_SPACING, MODES, ZONES, SKINS, LIME, RED, FIRE, WHITE, clamp, lerp, rgba, mix, S, O, Q, cruise, gliding, airG,
    selectMode,
  };
}
