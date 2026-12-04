/* Scrapbook's planner, "Make plans": a notebook to-do page off the forecast.

   The same planner as the old dark drawer in main.js ("Custom activities:"), redrawn as a
   ruled notebook page. Closed, it is a strip of washi tape under the forecast; open, the
   page lies over the games to the left of the forecast column (on phones it opens in
   place below the forecast). Closed on every visit.

   What it does is unchanged. It plans against the forecast's week (the 'wx-forecast'
   event on document): one weather-picked idea and one to-do, paired on the same day when
   their hours allow; the visitor's own activities (any of four weathers, temperature
   bands, hours, time of day) and to-dos (deadline or repeat); the hours free on each day
   (weekdays start with none); and the list of every idea with its filter. The saves keep
   the old keys and shapes, so plans made on the old wall carry over:
     ca-activities-v1   [{ id, name, type, kinds, temps, time, hours, deadline, repeat }]
     ca-days-v2         { 'YYYY-MM-DD': [free hours, 8..21] }   (from ca-days-v1 once)
     ca-list-filter-v1  'both' | 'activity' | 'todo'
   window.__activities is the same debug handle the old planner had. */

// ---------- constants ----------
const KEY = 'ca-activities-v1';
const FILTER_KEY = 'ca-list-filter-v1';
const DAY_KEY = 'ca-days-v2';
const OLD_DAY_KEY = 'ca-days-v1';
const MAX_ITEMS = 12;
const FILTERS = ['both', 'activity', 'todo'];
const FILTER_LABELS = { both: 'Everything', activity: 'Activities', todo: 'To-dos' };
const KINDS = { sunny: 'Sunny', dry: 'Dry', breezy: 'Breezy', warm: 'Warm' };
// Temperature bands use the forecast's feels-like value, so a sunny but chilly hour can
// suit one plan and not another.
const TEMPS = { cold: 'Below 10°', cool: '10–15°', mild: '15–20°', warm: '20–25°', hot: '25°+' };
const REPEATS = { once: 'One-off', daily: 'Every day', weekly: 'Every week', monthly: 'Every month' };
const REPEAT_RANK = { daily: 0, weekly: 1, monthly: 2 };
// The calendar runs from 08:00 to 22:00. A time of day keeps the whole plan inside one of
// these stretches, not just its first hour.
const TIMES = { morning: [8, 12], lunchtime: [12, 15], afternoon: [15, 18], evening: [18, 22] };
const TIME_LABELS = { any: 'Any time', morning: 'Morning', lunchtime: 'Lunchtime', afternoon: 'Afternoon', evening: 'Evening' };
const ALL_HOURS = Array.from({ length: 14 }, (_, i) => 8 + i);
const TINTS = ['butter', 'pink', 'mint', 'sky', 'peach', 'lilac'];

// Ideas the planner can suggest before anyone adds one of their own: things most people
// really do, and that really depend on the weather (chores included: the washing line,
// the lawn, the car). Earlier wins a tie, so the rarer the weather, the higher it sits:
// a warm sunny day offers the picnic before the walk. Kites first: the forecast flies its
// kite on the same breezy, dry hours. Temperature bands are generous; none means any.
const IDEAS = [
  { name: 'Fly a kite', kinds: ['breezy'], temps: ['cool', 'mild', 'warm'], hours: 2, time: 'any' },
  { name: 'Have a picnic', kinds: ['sunny'], temps: ['warm', 'hot'], hours: 2, time: 'lunchtime' },
  { name: 'Have a barbecue', kinds: ['dry'], temps: ['warm', 'hot'], hours: 3, time: 'evening' },
  { name: 'Read in the park', kinds: ['sunny'], temps: ['mild', 'warm', 'hot'], hours: 2, time: 'afternoon' },
  { name: 'Hang the washing out', kinds: ['dry'], temps: ['cool', 'mild', 'warm', 'hot'], hours: 4, time: 'any' },
  { name: 'Have a day out somewhere new', kinds: ['dry'], temps: ['cool', 'mild', 'warm'], hours: 5, time: 'any' },
  { name: 'Go for a bike ride', kinds: ['dry'], temps: ['cool', 'mild', 'warm'], hours: 2, time: 'any' },
  { name: 'Take photos outside', kinds: ['sunny'], temps: [], hours: 2, time: 'any' },
  { name: 'Do some gardening', kinds: ['dry'], temps: ['cool', 'mild', 'warm'], hours: 2, time: 'any' },
  { name: 'Mow the lawn', kinds: ['dry'], temps: ['mild', 'warm', 'hot'], hours: 1, time: 'any' },
  { name: 'Wash the car', kinds: ['dry'], temps: ['cool', 'mild', 'warm'], hours: 1, time: 'any' },
  { name: 'Go for a long walk', kinds: ['dry'], temps: ['cold', 'cool', 'mild', 'warm'], hours: 2, time: 'any' },
  { name: 'Go for a run', kinds: ['dry'], temps: ['cold', 'cool', 'mild'], hours: 1, time: 'morning' },
];
// To-dos need no weather: the regular jobs worth finding an hour for. These keep one
// to-do on the page before anyone saves their own; the first is the fallback.
const TODO_IDEAS = [
  { name: 'Do the food shop', hours: 1, time: 'any', type: 'todo', deadline: '', repeat: 'weekly' },
  { name: 'Change the bed sheets', hours: 1, time: 'any', type: 'todo', deadline: '', repeat: 'weekly' },
  { name: 'Clean the bathroom', hours: 1, time: 'any', type: 'todo', deadline: '', repeat: 'weekly' },
  { name: 'Cook for the week ahead', hours: 2, time: 'afternoon', type: 'todo', deadline: '', repeat: 'weekly' },
  { name: 'Sort the post and bills', hours: 1, time: 'any', type: 'todo', deadline: '', repeat: 'monthly' },
];

// Little stickers, drawn in plum on a pastel disc.
const ICONS = {
  sunny: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>',
  dry: '<path d="M7 18h10.5a3.8 3.8 0 0 0 .4-7.6A5.6 5.6 0 0 0 7.2 9.1 4.5 4.5 0 0 0 7 18z"/>',
  breezy: '<path d="M3 9h10.5a2.8 2.8 0 1 0-2.8-2.8M3 14h15a2.8 2.8 0 1 1-2.8 2.8M3 19h7"/>',
  warm: '<path d="M10 13.6V5a2 2 0 0 1 4 0v8.6a4 4 0 1 1-4 0z"/><path d="M12 9v7"/>',
};
const KIND_TINT = { sunny: 'butter', dry: 'sky', breezy: 'mint', warm: 'peach' };
const PENCIL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1.2-4.6L15.8 4.8a2 2 0 0 1 2.8 0l.6.6a2 2 0 0 1 0 2.8L8.6 18.8z"/><path d="M14 6.6l3.4 3.4M4 20l4.6-1.2"/></svg>';

// ---------- the rules (moved from main.js) ----------
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const typeOf = (a) => (a && (a.type || a) === 'todo' ? 'todo' : 'activity');
const hoursOf = (n) => Math.max(1, Math.min(8, Math.round(Number(n) || 2)));
const deadlineOf = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');
const repeatOf = (v) => (v && has(REPEATS, v) ? v : 'once');
const timeOf = (v) => (TIME_LABELS[v] ? v : 'any');
function kindsOf(value) {
  const list = Array.isArray(value) ? value : value ? [value] : [];
  return list.filter((k) => KINDS[k]);
}
function tempsOf(value) {
  const list = Array.isArray(value) ? value : value ? [value] : [];
  return list.filter((t) => TEMPS[t]);
}
// Any one chosen band is enough; none chosen means any temperature.
function tempGood(temps, h) {
  const list = tempsOf(temps);
  if (!list.length) return true;
  const feel = typeof h.feel === 'number' ? h.feel : 18;
  return list.some((t) => {
    if (t === 'cold') return feel < 10;
    if (t === 'cool') return feel >= 10 && feel < 15;
    if (t === 'mild') return feel >= 15 && feel < 20;
    if (t === 'warm') return feel >= 20 && feel < 25;
    return feel >= 25;
  });
}
// Any one chosen weather is enough; none means any. Codes 51 and up are rain or snow, and
// a clear night isn't a sunny afternoon, so plans stay inside the calendar's day.
function goodHour(kinds, h, temps) {
  if (!h || typeof h.code !== 'number' || h.hr < 8 || h.hr >= 22) return false;
  if (!tempGood(temps, h)) return false;
  const list = kindsOf(kinds);
  if (!list.length) return true;
  const prob = h.prob || 0;
  const wind = h.wind || 0;
  const feel = typeof h.feel === 'number' ? h.feel : 18;
  return list.some((kind) => {
    if (kind === 'sunny') return h.code <= 2 && prob < 30;
    if (kind === 'dry') return h.code < 51 && prob < 40;
    if (kind === 'breezy') return h.code < 51 && prob < 40 && wind >= 15 && wind <= 40;
    return kind === 'warm' && h.code < 51 && prob < 50 && feel >= 20;
  });
}

function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}
const clock = (n) => String(n).padStart(2, '0') + ':00';
const dateOf = (iso) => new Date(iso + 'T12:00:00');
function dayLabel(iso, i) {
  const date = dateOf(iso).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  return (i === 0 ? 'Today · ' : '') + date;
}
const weekday = (iso) => dateOf(iso).toLocaleDateString(undefined, { weekday: 'long' });
const shortDay = (iso) => dateOf(iso).toLocaleDateString(undefined, { weekday: 'short' });
const initial = (iso) => dateOf(iso).toLocaleDateString(undefined, { weekday: 'narrow' });
const before = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i]; return false; };
const overlaps = (a, b) => a.to > b.from && b.to > a.from;

// ---------- state ----------
let forecast = [];
let items = [];
let dayHours = {};
let listFilter = 'both';
let view = 'plans';               // 'plans' | 'list' | 'days'
let selectedDay = null;           // the day whose suggestions are shown; null is the week
let editingId = null;
let formOpen = false;
let formAt = null;                // where the open form sits: { id } or { preset } or null for a new line
let isOpen = false;
let ui = null;                    // the mounted page's elements

try {
  const raw = localStorage.getItem(DAY_KEY);
  if (raw) {
    const saved = JSON.parse(raw);
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
      for (const date of Object.keys(saved)) dayHours[date] = normalizeHours(saved[date]);
    }
  } else {
    // Carry the old ignore/free days across: ignored has no hours, free has all.
    const old = JSON.parse(localStorage.getItem(OLD_DAY_KEY) || '{}');
    if (old && typeof old === 'object' && !Array.isArray(old)) {
      for (const date of Object.keys(old)) {
        dayHours[date] = old[date] === 'ignore' || old[date] === 'work' ? [] : ALL_HOURS.slice();
      }
    }
  }
} catch (e) { /* ignore */ }
try {
  const saved = localStorage.getItem(FILTER_KEY) || localStorage.getItem('ca-plan-filter-v1');
  if (FILTERS.includes(saved)) listFilter = saved;
} catch (e) { /* ignore */ }
try {
  const saved = JSON.parse(localStorage.getItem(KEY) || '[]');
  if (Array.isArray(saved)) {
    items = saved.filter((a) => a && typeof a.name === 'string').slice(0, MAX_ITEMS).map((a) => {
      const todo = typeOf(a) === 'todo';
      return {
        id: String(a.id || String(Date.now()) + Math.random()),
        name: a.name.trim().slice(0, 40) || 'Activity',
        type: todo ? 'todo' : 'activity',
        kinds: todo ? [] : kindsOf(Array.isArray(a.kinds) ? a.kinds : a.kind),
        temps: todo ? [] : tempsOf(a.temps),
        time: timeOf(a.time),
        hours: hoursOf(a.hours),
        deadline: todo ? deadlineOf(a.deadline) : '',
        repeat: todo ? repeatOf(a.repeat) : 'once',
      };
    });
  }
} catch (e) { /* ignore */ }

function save() { try { localStorage.setItem(KEY, JSON.stringify(items)); } catch (e) { /* ignore */ } }
function saveDays() { try { localStorage.setItem(DAY_KEY, JSON.stringify(dayHours)); } catch (e) { /* ignore */ } }

// ---------- free hours ----------
function normalizeHours(value) {
  const chosen = Array.isArray(value) ? value : [];
  return ALL_HOURS.filter((hr) => chosen.some((v) => Number(v) === hr));
}
// Plans start on weekends: Monday to Friday have no hours until some are coloured in.
function defaultHours(date) {
  const day = dateOf(date).getDay();
  return day >= 1 && day <= 5 ? [] : ALL_HOURS.slice();
}
function hoursFor(date) { return has(dayHours, date) ? normalizeHours(dayHours[date]) : defaultHours(date); }
function dayState(date) { return hoursFor(date).length ? '' : 'ignore'; }
function setHoursQuiet(date, hours) { dayHours[date] = normalizeHours(hours); saveDays(); }
function setHours(date, hours) { setHoursQuiet(date, hours); render(); }
function setHourAvailable(date, hr, available) {
  if (!ALL_HOURS.includes(Number(hr))) return;
  const hours = hoursFor(date);
  const i = hours.indexOf(Number(hr));
  if (available && i === -1) hours.push(Number(hr));
  if (!available && i !== -1) hours.splice(i, 1);
  setHours(date, hours);
}
// A partly free day counts as free, so the same switch clears it; switching back fills it.
function setDayState(date, state) { setHours(date, state === 'ignore' ? [] : ALL_HOURS); }

// ---------- matching ----------
// Every run of hours long enough for the plan, inside the hours free that day and the
// chosen time of day. A to-do ignores weather entirely.
function slotsFor(day, a) {
  if (!day) return [];
  const free = day.date ? hoursFor(day.date) : null;
  if (free && !free.length) return [];
  let hours = day.hourly || [];
  const span = TIMES[timeOf(a.time)];
  if (span) hours = hours.filter((h) => h.hr >= span[0] && h.hr < span[1]);
  const todo = typeOf(a) === 'todo';
  const wanted = todo ? [] : kindsOf(a.kinds);
  const wantedTemps = todo ? [] : tempsOf(a.temps);
  const length = hoursOf(a.hours);
  let run = 0;
  const slots = [];
  for (const h of hours) {
    // An hour not free breaks the run just like bad weather.
    const usable = goodHour(wanted, h, wantedTemps) && (!free || free.includes(h.hr));
    run = usable ? run + 1 : 0;
    if (run >= length) slots.push({ from: h.hr - length + 1, to: h.hr + 1 });
  }
  return slots;
}
function slotFor(day, kinds, length, time, temps) {
  return slotsFor(day, { kinds, hours: length, time, temps, type: 'activity' })[0] || null;
}
// A to-do's deadline allows days up to and including that date.
function slotsOn(day, a) {
  const deadline = typeOf(a) === 'todo' ? deadlineOf(a.deadline) : '';
  return deadline && day.date > deadline ? [] : slotsFor(day, a);
}
function matchesFor(a) {
  return forecast.map((d, i) => ({ i, slot: slotsOn(d, a)[0] || null })).filter((x) => x.slot);
}
// The earliest day that suits a candidate; earlier entries win a tie.
function earliest(candidates, only) {
  let best = null;
  candidates.forEach((item, rank) => {
    const matches = matchesFor(item);
    const first = only == null ? matches[0] : matches.find((m) => m.i === only);
    if (first && (!best || first.i < best.i)) best = { item, i: first.i, rank };
  });
  return best;
}
function pickSuggestion() { const hit = earliest(IDEAS); return hit ? hit.item : null; }
function pickTodo() {
  const hit = earliest(items.filter((a) => typeOf(a) === 'todo').concat(TODO_IDEAS));
  return hit ? hit.item : TODO_IDEAS[0];
}
// Dated to-dos are the most urgent, then repeats from daily to monthly, then the rest.
function todoOrder(a) {
  const due = deadlineOf(a.deadline);
  if (due) return [0, due];
  const repeat = repeatOf(a.repeat);
  if (repeat !== 'once') return [1, REPEAT_RANK[repeat]];
  return [2, ''];
}
function rankedTodos() {
  return items.filter((a) => typeOf(a) === 'todo').concat(TODO_IDEAS)
    .map((a, i) => ({ a, i, key: todoOrder(a) }))
    .sort((x, y) => x.key[0] - y.key[0] || (x.key[1] === y.key[1] ? x.i - y.i : x.key[1] < y.key[1] ? -1 : 1))
    .map((x) => x.a);
}
function emptyPlan(activity, todo, score) {
  return { activity, todo, together: false, i: null, activitySlot: null, todoSlot: null, score };
}
// A chosen day rotates through what suits it, so two days with the same weather need not
// show the same pair.
function dayChoice(candidates, only, day, urgent) {
  const ranked = candidates
    .map((a, rank) => {
      const slots = slotsOn(day, a);
      return slots.length ? { a, rank, slots, key: urgent ? todoOrder(a) : [0, rank] } : null;
    })
    .filter(Boolean)
    .sort((x, y) => x.key[0] - y.key[0] || (x.key[1] === y.key[1] ? x.rank - y.rank : x.key[1] < y.key[1] ? -1 : 1));
  if (!ranked.length) return null;
  const peers = ranked.filter((x) => x.key[0] === ranked[0].key[0]);
  return peers[Math.max(0, only) % peers.length];
}
// The week keeps its best activity and most urgent to-do, paired when their hours allow.
function pickPlan(only) {
  const activities = IDEAS.concat(items.filter((a) => typeOf(a) === 'activity'));
  const todos = rankedTodos();
  if (only != null) {
    const day = forecast[only];
    if (!day) return emptyPlan(null, null, [only, 0, 0, 0, 0]);
    const ap = dayChoice(activities, only, day, false);
    const tp = dayChoice(todos, only, day, true);
    if (!ap || !tp) return emptyPlan(ap ? ap.a : null, tp ? tp.a : null, [only, ap ? ap.rank : 99, tp ? tp.rank : 99, 0, 0]);
    for (const activitySlot of ap.slots) {
      for (const todoSlot of tp.slots) {
        if (!overlaps(activitySlot, todoSlot)) {
          return { activity: ap.a, todo: tp.a, together: true, i: only, activitySlot, todoSlot,
            score: [only, ap.rank, tp.rank, activitySlot.from, todoSlot.from] };
        }
      }
    }
    return emptyPlan(ap.a, tp.a, [only, ap.rank, tp.rank, 0, 0]);
  }
  let best = null;
  activities.forEach((activity, ai) => {
    todos.forEach((todo, ti) => {
      forecast.forEach((day, i) => {
        const aSlots = slotsOn(day, activity);
        if (!aSlots.length) return;
        const tSlots = slotsOn(day, todo);
        for (const activitySlot of aSlots) {
          for (const todoSlot of tSlots) {
            if (overlaps(activitySlot, todoSlot)) continue;
            const score = [i, ai, ti, activitySlot.from, todoSlot.from];
            if (!best || before(score, best.score)) best = { activity, todo, together: true, i, activitySlot, todoSlot, score };
          }
        }
      });
    });
  });
  if (best) return best;
  const ah = earliest(activities, null);
  const th = earliest(todos, null);
  return emptyPlan(ah ? ah.item : null, th ? th.item : null, [forecast.length + 1, 0, 0, 0, 0]);
}

// ---------- words ----------
function weatherLabel(a) {
  const kinds = kindsOf(a.kinds);
  return kinds.length ? kinds.map((k) => KINDS[k]).join(' / ') : 'Any weather';
}
function tempLabel(a) {
  const list = tempsOf(a.temps);
  return list.length ? list.map((t) => TEMPS[t]).join(' / ') : 'Any temperature';
}
// To-dos carry no weather, so their line says what they do need.
function describe(a) {
  if (typeOf(a) !== 'todo') return [tempLabel(a), TIME_LABELS[timeOf(a.time)], hoursOf(a.hours) + 'h'].join(' · ');
  const due = deadlineOf(a.deadline);
  const repeat = repeatOf(a.repeat);
  return [TIME_LABELS[timeOf(a.time)], hoursOf(a.hours) + 'h']
    .concat(repeat === 'once' ? [] : [REPEATS[repeat]])
    .concat(due ? ['by ' + dayLabel(due, -1)] : []).join(' · ');
}
function sticker(kind) {
  return `<span class="nb-sticker nb-t-${KIND_TINT[kind]}" title="${KINDS[kind]}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[kind]}</svg><span class="nb-sr">${KINDS[kind]}</span></span>`;
}
// Weather stickers, or a word for what the plan is when there are none.
function stickers(a) {
  if (typeOf(a) === 'todo') return '<span class="nb-stamp">To-do</span>';
  const kinds = kindsOf(a.kinds);
  return kinds.length ? `<span class="nb-stickers">${kinds.map(sticker).join('')}<span class="nb-sr"> ${esc(weatherLabel(a))}</span></span>`
    : '<span class="nb-anyw">Any weather</span>';
}
const dots = (s) => esc(s).replace(/\s·\s/g, ' &middot; ');

// ---------- drawing ----------
function weekStrip(matches) {
  return forecast.map((d, i) => {
    const free = hoursFor(d.date).length;
    const cls = 'nb-wd' + (!free ? ' is-ignore' : '') + (matches.some((m) => m.i === i) ? ' is-good' : '') +
      (d.date === selectedDay ? ' is-selected' : '');
    return `<span class="${cls}">${esc(initial(d.date))}</span>`;
  }).join('');
}

// The idea is a sticky note; the to-do sits under it as a line of the checklist.
function suggestCard(a, plan, chosen) {
  const matches = matchesFor(a);
  const first = chosen || matches[0];
  const todo = typeOf(a) === 'todo';
  const line = first
    ? `${chosen && plan.together ? 'Together' : 'Best'}: ${dayLabel(forecast[first.i].date, first.i)} · ${clock(first.slot.from)}–${clock(first.slot.to)}`
    : selectedDay ? 'Nothing like that on this day.' : 'No weather like that in the next week.';
  const when = first ? (first.i === 0 ? 'today' : weekday(forecast[first.i].date)) : 'the week';
  const kicker = todo ? 'to do' : 'idea for ' + when;
  const keep = todo ? '' : `<button type="button" class="nb-keep" data-keep="${esc(a.name)}" aria-label="Keep ${esc(a.name)} in my plans">+ keep</button>`;
  return `<li class="nb-item ${todo ? 'nb-todo-sug' : 'nb-sticky'}">
    <p class="nb-kicker"><span>${kicker}</span><span class="nb-type-tag">${todo ? 'To-do' : 'Activity'}</span></p>
    <p class="nb-item-name">${todo ? '<span class="nb-box" aria-hidden="true"></span>' : ''}<span>${esc(a.name)}</span>${todo ? '' : stickers(a)}</p>
    <p class="nb-line">${esc(line)}</p>
    <p class="nb-foot">${dots(describe(a))} &middot; ${matches.length} good day${matches.length === 1 ? '' : 's'}</p>
    <div class="nb-week" aria-hidden="true">${weekStrip(matches)}</div>
    ${keep}
  </li>`;
}

// One of the visitor's own plans as a checklist line: the box, the words, the stickers and
// when it next fits. Tapping the line writes over it.
function mineLine(a) {
  const m = matchesFor(a)[0];
  const fits = m ? `${shortDay(forecast[m.i].date)} ${m.slot.from}–${m.slot.to}` : forecast.length ? 'no fit this week' : '';
  return `<li class="nb-mine-line${typeOf(a) === 'todo' ? ' is-todo' : ''}" data-line="${esc(a.id)}">
    <button type="button" class="nb-edit-item nb-check" data-id="${esc(a.id)}" aria-label="Edit ${esc(a.name)}">
      <span class="nb-box" aria-hidden="true"></span>
      <span class="nb-mine-name">${esc(a.name)}</span>
      ${stickers(a)}
      <span class="nb-fits${m ? '' : ' is-none'}">${esc(fits)}</span>
    </button>
  </li>`;
}

function listRow(a, preset) {
  const key = preset ? ` data-preset="${esc(a.name)}"` : ` data-id="${esc(a.id)}"`;
  const todo = typeOf(a) === 'todo';
  return `<li class="nb-row${preset ? ' nb-preset' : ''}${todo ? ' nb-todo-row' : ''}">
    <span class="nb-row-name">${esc(a.name)}</span>
    ${stickers(a)}
    <span class="nb-row-meta">${dots(describe(a))}</span>
    <button type="button" class="nb-edit-item nb-row-edit"${key} aria-label="${preset ? 'Copy' : 'Edit'} ${esc(a.name)}">${preset ? 'copy' : 'edit'}</button>
  </li>`;
}

// Free hours: one row of fourteen boxes a day, coloured in where the day is free.
function hourGrid() {
  const head = `<div class="nb-hrhead" aria-hidden="true"><span></span><div class="nb-hrs">${Object.keys(TIMES).map((k) =>
    `<span style="--span:${TIMES[k][1] - TIMES[k][0]}">${k === 'lunchtime' ? 'lunch' : k === 'afternoon' ? 'aft.' : k === 'morning' ? 'morn.' : 'eve.'}</span>`).join('')}</div></div>`;
  return head + forecast.map((d, i) => {
    const free = hoursFor(d.date);
    const state = !free.length ? 'ignore' : free.length === ALL_HOURS.length ? 'free' : 'partial';
    const summary = !free.length ? 'busy' : free.length === ALL_HOURS.length ? 'all day' : free.length + 'h';
    const tip = `${dayLabel(d.date, -1)} · ${!free.length ? 'not free' : summary + ' free'}. Tap to ${free.length ? 'clear' : 'fill'} the day.`;
    const boxes = ALL_HOURS.map((hr) => {
      const on = free.includes(hr);
      const edge = Object.values(TIMES).some((s) => s[0] === hr && hr !== 8);
      return `<button type="button" class="nb-hr${on ? ' is-on' : ''}${edge ? ' is-edge' : ''}" data-date="${esc(d.date)}" data-hr="${hr}" aria-pressed="${on}" aria-label="${esc(shortDay(d.date))} ${clock(hr)}">${hr === 8 || edge ? `<i>${hr > 12 ? hr - 12 : hr}</i>` : ''}</button>`;
    }).join('');
    return `<div class="nb-dayrow nb-t-${TINTS[i % TINTS.length]}">
      <button type="button" class="nb-daytoggle is-${state}" data-day-toggle="${esc(d.date)}" aria-pressed="${free.length > 0}" aria-label="${esc(tip)}" title="${esc(tip)}">
        <b>${esc(shortDay(d.date))}</b><small>${esc(summary)}</small></button>
      <div class="nb-hrs" role="group" aria-label="${esc(dayLabel(d.date, -1))} hours">${boxes}</div>
    </div>`;
  }).join('');
}

function render() {
  if (!ui) return;
  const { page, form } = ui;
  if (selectedDay && !forecast.some((d) => d.date === selectedDay)) selectedDay = null;
  // The form is one node moved to where it is being written; lift it out while redrawing.
  form.remove();
  syncDeadline();

  for (const b of page.querySelectorAll('.nb-tabs [data-view]')) {
    b.setAttribute('aria-pressed', String(b.dataset.view === view));
    b.classList.toggle('is-on', b.dataset.view === view);
  }
  ui.plansView.hidden = view !== 'plans';
  ui.listView.hidden = view !== 'list';
  ui.daysView.hidden = view !== 'days';
  ui.status.hidden = forecast.length > 0;

  // ----- today, in brief: what phones show in place of the notebook -----
  // Today's, or failing that the week's, with the day it fits on.
  const brief = (kind) => {
    const a = pickPlan(0)[kind];
    if (a) return { a, when: '' };
    const w = pickPlan(null)[kind];
    const m = w ? matchesFor(w)[0] : null;
    return w ? { a: w, when: m ? shortDay(forecast[m.i].date) : '' } : null;
  };
  const briefs = { activity: forecast.length ? brief('activity') : null, todo: forecast.length ? brief('todo') : null };
  ui.todayTitle.textContent = Object.values(briefs).some((b) => b && b.when) ? 'Next up' : 'Today';
  const line = (kind) => {
    const b = briefs[kind];
    return `<li class="nb-today-${kind}"><span>${kind === 'todo' ? 'to do' : 'do'}</span> ${b ? esc(b.a.name) + (b.when ? ` <small>${esc(b.when)}</small>` : '') : '<i>nothing suits this week</i>'}</li>`;
  };
  ui.todayList.innerHTML = forecast.length ? line('activity') + line('todo') : '<li><i>Waiting for the forecast…</i></li>';

  // ----- this week -----
  ui.filterRow.hidden = !forecast.length;
  ui.dayFilter.innerHTML = forecast.map((d) => {
    const on = d.date === selectedDay;
    const tip = dayLabel(d.date, -1) + (on ? ' · show the whole week' : ' · show this day');
    return `<button type="button" class="nb-dayf${on ? ' is-on' : ''}" data-day-filter="${esc(d.date)}" aria-pressed="${on}" title="${esc(tip)}" aria-label="${esc(tip)}">${esc(initial(d.date))}</button>`;
  }).join('');
  ui.suggestLabel.textContent = selectedDay ? 'Suggested for ' + weekday(selectedDay) : 'Suggested for the week';
  if (!forecast.length) ui.suggestion.innerHTML = '';
  else {
    const only = selectedDay ? forecast.findIndex((d) => d.date === selectedDay) : null;
    const plan = pickPlan(only);
    const chosenFor = (a, slot) => {
      const matches = matchesFor(a);
      if (only != null) return plan.together && plan.i === only ? { i: only, slot } : matches.find((m) => m.i === only) || null;
      return plan.together ? { i: plan.i, slot } : null;
    };
    const cards = [];
    if (plan.activity) cards.push(suggestCard(plan.activity, plan, chosenFor(plan.activity, plan.activitySlot)));
    if (plan.todo) cards.push(suggestCard(plan.todo, plan, chosenFor(plan.todo, plan.todoSlot)));
    ui.suggestion.innerHTML = cards.join('') ||
      `<li class="nb-empty">Nothing suitable ${selectedDay ? 'for this day' : 'this week'}.</li>`;
  }
  ui.mine.innerHTML = items.length ? items.map(mineLine).join('')
    : '<li class="nb-none">Nothing of your own yet.</li>';
  ui.newBtn.hidden = items.length >= MAX_ITEMS;

  // ----- every idea -----
  ui.listFilter.value = listFilter;
  const presets = IDEAS.concat(TODO_IDEAS);
  ui.list.innerHTML = presets.concat(items)
    .filter((a) => listFilter === 'both' || typeOf(a) === listFilter)
    .map((a) => listRow(a, presets.includes(a))).join('');

  // ----- free time -----
  if (view === 'days') ui.grid.innerHTML = forecast.length ? hourGrid() : '';

  placeForm();
}

// ---------- the form: writing a new line ----------
function currentType() {
  const r = ui.form.querySelector('input[name=type]:checked');
  return r ? r.value : 'activity';
}
function syncDeadline() {
  const el = ui.form.querySelector('.nb-date');
  const dates = forecast.map((d) => d.date).filter(Boolean).sort();
  if (dates.length) {
    el.min = dates[0];
    el.max = dates[dates.length - 1];
    if (el.value && (el.value < el.min || el.value > el.max)) el.value = '';
  } else { el.removeAttribute('min'); el.removeAttribute('max'); }
}
function syncTypeFields() {
  const f = ui.form;
  const todo = currentType() === 'todo';
  f.querySelector('.nb-kinds').hidden = todo;
  f.querySelector('.nb-temps').hidden = todo;
  f.querySelector('.nb-repeat').hidden = !todo;
  // A repeating to-do has no single deadline, so the date only shows for a one-off.
  const rep = f.querySelector('input[name=repeat]:checked');
  f.querySelector('.nb-deadline').hidden = !todo || (rep ? rep.value : 'once') !== 'once';
  f.querySelector('.nb-save').textContent = editingId ? 'Save changes' : todo ? 'Save to-do' : 'Save activity';
  f.querySelector('.nb-name').placeholder = todo ? 'Something to get done…' : 'Something to do outside…';
  f.querySelector('.nb-hours-out').textContent = hoursOf(f.querySelector('.nb-hours').value) + 'h';
}
function setRadio(name, value) {
  for (const r of ui.form.querySelectorAll(`input[name=${name}]`)) r.checked = r.value === value;
}
function fillForm(item) {
  const f = ui.form;
  const todo = typeOf(item) === 'todo';
  f.querySelector('.nb-name').value = item ? item.name : '';
  setRadio('type', todo ? 'todo' : 'activity');
  for (const b of f.querySelectorAll('input[name=kind]')) b.checked = !!item && !todo && kindsOf(item.kinds).includes(b.value);
  for (const b of f.querySelectorAll('input[name=temp]')) b.checked = !!item && !todo && tempsOf(item.temps).includes(b.value);
  setRadio('repeat', todo ? repeatOf(item.repeat) : 'once');
  setRadio('time', item ? timeOf(item.time) : 'any');
  f.querySelector('.nb-date').value = todo ? deadlineOf(item.deadline) : '';
  f.querySelector('.nb-hours').value = String(item ? hoursOf(item.hours) : 2);
  f.querySelector('.nb-delete').hidden = !editingId;
  syncTypeFields();
  syncDeadline();
}
// With a saved item the form writes over its line and offers Delete; an idea is copied
// into a new line; nothing at all starts a blank one.
function openForm(item) {
  if (!ui) return;
  editingId = item && item.id ? item.id : null;
  formOpen = true;
  formAt = editingId;
  fillForm(item || null);
  placeForm();
  ui.form.querySelector('.nb-name').focus({ preventScroll: true });
  ui.form.scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' });
}
function closeForm() {
  if (!ui) return;
  formOpen = false;
  editingId = null;
  formAt = null;
  fillForm(null);
  placeForm();
}
function placeForm() {
  const { form } = ui;
  for (const el of ui.page.querySelectorAll('.is-written')) el.classList.remove('is-written');
  ui.listHead.hidden = false;
  ui.list.hidden = false;
  ui.newBtn.classList.remove('is-written');
  if (!formOpen) { form.hidden = true; form.remove(); return; }
  form.hidden = false;
  if (view === 'list') {
    // In the list the form is its own clean screen, as on the old wall.
    ui.listHead.hidden = true;
    ui.list.hidden = true;
    ui.listView.prepend(form);
  } else {
    const line = formAt && ui.mine.querySelector(`[data-line="${CSS.escape(formAt)}"]`);
    if (line) { line.classList.add('is-written'); line.after(form); }
    else { ui.newBtn.classList.add('is-written'); ui.newBtn.before(form); }
  }
}

function submitForm() {
  const f = ui.form;
  const kinds = [...f.querySelectorAll('input[name=kind]:checked')].map((b) => b.value);
  const temps = [...f.querySelectorAll('input[name=temp]:checked')].map((b) => b.value);
  const rep = f.querySelector('input[name=repeat]:checked');
  const time = f.querySelector('input[name=time]:checked');
  const args = [f.querySelector('.nb-name').value, kinds, f.querySelector('.nb-hours').value,
    time ? time.value : 'any', temps, currentType(), f.querySelector('.nb-date').value, rep ? rep.value : 'once'];
  const ok = editingId ? updateItem(editingId, ...args) : addItem(...args);
  if (ok) { closeForm(); focusNew(); }
  else f.querySelector('.nb-name').focus();
}
function focusNew() {
  const target = view === 'list' ? ui.listView.querySelector('.nb-new') : ui.newBtn;
  if (target && !target.hidden) target.focus({ preventScroll: true });
}

// ---------- verbs ----------
function addItem(name, kinds, hours, time, temps, type, deadline, repeat) {
  const clean = String(name || '').trim().slice(0, 40);
  const todo = typeOf(type) === 'todo';
  const repeatKey = todo ? repeatOf(repeat) : 'once';
  if (!clean || items.length >= MAX_ITEMS) return false;
  items.push({
    id: String(Date.now()) + '-' + Math.floor(Math.random() * 100000),
    name: clean,
    type: todo ? 'todo' : 'activity',
    kinds: todo ? [] : kindsOf(kinds),
    temps: todo ? [] : tempsOf(temps),
    time: timeOf(time),
    hours: hoursOf(hours),
    deadline: todo && repeatKey === 'once' ? deadlineOf(deadline) : '',
    repeat: repeatKey,
  });
  save();
  render();
  return true;
}
function updateItem(id, name, kinds, hours, time, temps, type, deadline, repeat) {
  const item = items.find((a) => a.id === id);
  const clean = String(name || '').trim().slice(0, 40);
  const todo = typeOf(type) === 'todo';
  const repeatKey = todo ? repeatOf(repeat) : 'once';
  if (!item || !clean) return false;
  Object.assign(item, {
    name: clean,
    type: todo ? 'todo' : 'activity',
    kinds: todo ? [] : kindsOf(kinds),
    temps: todo ? [] : tempsOf(temps),
    time: timeOf(time),
    hours: hoursOf(hours),
    deadline: todo && repeatKey === 'once' ? deadlineOf(deadline) : '',
    repeat: repeatKey,
  });
  save();
  render();
  return true;
}
function removeItem(id) {
  items = items.filter((a) => a.id !== id);
  if (editingId === id) { editingId = null; formOpen = false; formAt = null; }
  save();
  render();
}
function setListFilter(value) {
  listFilter = FILTERS.includes(value) ? value : 'both';
  try { localStorage.setItem(FILTER_KEY, listFilter); } catch (e) { /* ignore */ }
  render();
}
function setView(next) {
  view = ['plans', 'list', 'days'].includes(next) ? next : 'plans';
  formOpen = false; editingId = null; formAt = null;
  if (ui) fillForm(null);
  render();
}
function selectDay(date) {
  selectedDay = date && forecast.some((d) => d.date === date) && selectedDay !== date ? date : null;
  render();
}
function feed(days) { forecast = Array.isArray(days) ? days : []; render(); }
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function setOpen(open) {
  isOpen = !!open;
  if (!ui) return;
  ui.root.classList.toggle('is-open', isOpen);
  ui.page.hidden = !isOpen;
  ui.tab.setAttribute('aria-expanded', String(isOpen));
  ui.tab.querySelector('.nb-tab-text').textContent = isOpen ? 'Close plans' : 'Make plans';
  if (isOpen) render();
}


// The forecast can arrive before or after the page is mounted.
document.addEventListener('wx-forecast', (ev) => {
  const d = ev.detail || {};
  forecast = Array.isArray(d.days) ? d.days : [];
  render();
});

// ---------- markup ----------
const chip = (type, name, value, label, extra = '') =>
  `<label class="nb-chip${extra}"><input type="${type}" name="${name}" value="${value}"><span>${label}</span></label>`;

function formHTML() {
  return `<form class="nb-form" hidden autocomplete="off" aria-label="Write a plan">
    <input class="nb-name" name="name" maxlength="40" placeholder="Something to do outside…" aria-label="What's the plan?">
    <div class="nb-chips nb-type" role="radiogroup" aria-label="Kind of plan">
      ${chip('radio', 'type', 'activity', 'Activity')}${chip('radio', 'type', 'todo', 'To-do')}
    </div>
    <fieldset class="nb-kinds"><legend>when it's…</legend><div class="nb-chips">
      ${Object.keys(KINDS).map((k) => chip('checkbox', 'kind', k, `<span class="nb-sticker nb-t-${KIND_TINT[k]}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg></span>${KINDS[k]}`, ' nb-chip-w')).join('')}
    </div></fieldset>
    <fieldset class="nb-temps"><legend>feels like</legend><div class="nb-chips">
      ${Object.keys(TEMPS).map((t) => chip('checkbox', 'temp', t, TEMPS[t])).join('')}
    </div></fieldset>
    <fieldset class="nb-repeat" hidden><legend>how often</legend><div class="nb-chips">
      ${Object.keys(REPEATS).map((r) => chip('radio', 'repeat', r, REPEATS[r])).join('')}
    </div></fieldset>
    <label class="nb-deadline" hidden><span>do it by</span><input type="date" class="nb-date" aria-label="Do it by"></label>
    <fieldset class="nb-when"><legend>time of day</legend><div class="nb-chips">
      ${Object.keys(TIME_LABELS).map((t) => chip('radio', 'time', t, TIME_LABELS[t])).join('')}
    </div></fieldset>
    <div class="nb-howlong"><span class="nb-legend">how long</span>
      <button type="button" class="nb-step" data-step="-1" aria-label="An hour less">&minus;</button>
      <output class="nb-hours-out" aria-live="polite">2h</output>
      <button type="button" class="nb-step" data-step="1" aria-label="An hour more">+</button>
      <input type="hidden" class="nb-hours" value="2">
    </div>
    <div class="nb-actions">
      <button type="submit" class="nb-save">Save activity</button>
      <button type="button" class="nb-cancel">Cancel</button>
      <button type="button" class="nb-delete" hidden>Delete</button>
    </div>
  </form>`;
}

export function mountPlanner(el) {
  if (!el) return;
  el.innerHTML = `<div class="nb">
    <button type="button" class="nb-tab" aria-expanded="false" aria-controls="nb-page">${PENCIL}<span class="nb-tab-text">Make plans</span></button>
    <section class="nb-page" id="nb-page" hidden aria-label="My plans notebook">
      <div class="nb-paper">
        <div class="nb-scroll">
          <header class="nb-head">
            <h2 class="nb-title">My plans</h2>
            <button type="button" class="nb-close" aria-label="Close plans">&times;</button>
          </header>
          <nav class="nb-tabs" aria-label="Notebook pages">
            <button type="button" data-view="plans" class="nb-t-butter">This week</button>
            <button type="button" data-view="list" class="nb-t-pink">All ideas</button>
            <button type="button" data-view="days" class="nb-t-mint">Free time</button>
          </nav>
          <p class="nb-status">Waiting for the forecast…</p>
          <div class="nb-view nb-view-plans">
            <div class="nb-filter-row"><span class="nb-suggest-label">Suggested for the week</span><div class="nb-dayfs"></div></div>
            <ul class="nb-suggestion" aria-label="Suggested activity and to-do"></ul>
            <h3 class="nb-sub">My own plans</h3>
            <ul class="nb-mine"></ul>
            <button type="button" class="nb-new">+ write a new plan…</button>
          </div>
          <div class="nb-view nb-view-list" hidden>
            <div class="nb-list-head">
              <label class="nb-show">show <select class="nb-list-filter">${FILTERS.map((f) => `<option value="${f}">${FILTER_LABELS[f]}</option>`).join('')}</select></label>
              <button type="button" class="nb-new">+ write a new plan…</button>
            </div>
            <ul class="nb-list"></ul>
          </div>
          <div class="nb-view nb-view-days" hidden>
            <p class="nb-hint">Colour in the hours you're free &mdash; tap or drag along a row. Tap a day to fill or clear it.</p>
            <div class="nb-grid"></div>
          </div>
        </div>
      </div>
    </section>
    <section class="nb-today" aria-label="Today's plans">
      <header class="nb-today-head"><b class="nb-today-title">Today</b><button type="button" class="nb-close nb-today-close" aria-label="Close plans">&times;</button></header>
      <ul class="nb-today-list"></ul>
    </section>
  </div>`;
  const root = el.querySelector('.nb');
  const page = root.querySelector('.nb-page');
  const tpl = document.createElement('template');
  tpl.innerHTML = formHTML();
  ui = {
    root, page,
    tab: root.querySelector('.nb-tab'),
    form: tpl.content.firstElementChild,
    status: page.querySelector('.nb-status'),
    plansView: page.querySelector('.nb-view-plans'),
    listView: page.querySelector('.nb-view-list'),
    daysView: page.querySelector('.nb-view-days'),
    filterRow: page.querySelector('.nb-filter-row'),
    dayFilter: page.querySelector('.nb-dayfs'),
    suggestLabel: page.querySelector('.nb-suggest-label'),
    suggestion: page.querySelector('.nb-suggestion'),
    mine: page.querySelector('.nb-mine'),
    newBtn: page.querySelector('.nb-view-plans .nb-new'),
    listHead: page.querySelector('.nb-list-head'),
    listFilter: page.querySelector('.nb-list-filter'),
    list: page.querySelector('.nb-list'),
    grid: page.querySelector('.nb-grid'),
    todayList: root.querySelector('.nb-today-list'),
    todayTitle: root.querySelector('.nb-today-title'),
  };
  const { form, tab } = ui;

  tab.addEventListener('click', () => setOpen(!isOpen));
  root.querySelector('.nb-today-close').addEventListener('click', () => { setOpen(false); tab.focus(); });
  ui.listFilter.addEventListener('change', () => setListFilter(ui.listFilter.value));
  form.addEventListener('change', (ev) => {
    if (ev.target.name === 'type' || ev.target.name === 'repeat') syncTypeFields();
  });
  form.addEventListener('submit', (ev) => { ev.preventDefault(); submitForm(); });
  form.addEventListener('click', (ev) => {
    const step = ev.target.closest('.nb-step');
    if (step) {
      const h = form.querySelector('.nb-hours');
      h.value = String(hoursOf(Number(h.value) + Number(step.dataset.step)));
      syncTypeFields();
    } else if (ev.target.closest('.nb-cancel')) { closeForm(); focusNew(); }
    else if (ev.target.closest('.nb-delete')) { if (editingId) removeItem(editingId); closeForm(); focusNew(); }
  });

  page.addEventListener('click', (ev) => {
    const t = ev.target;
    if (form.contains(t)) return;
    let b;
    if (t.closest('.nb-close')) { setOpen(false); tab.focus(); return; }
    if ((b = t.closest('.nb-tabs [data-view]'))) { setView(b.dataset.view); b.focus(); return; }
    if ((b = t.closest('[data-day-filter]'))) {
      selectDay(b.dataset.dayFilter);
      const again = ui.dayFilter.querySelector(`[data-day-filter="${b.dataset.dayFilter}"]`);
      if (again) again.focus();
      return;
    }
    if (t.closest('.nb-new')) { openForm(null); return; }
    if ((b = t.closest('[data-keep]'))) { const idea = IDEAS.find((x) => x.name === b.dataset.keep); if (idea) openForm(idea); return; }
    if ((b = t.closest('.nb-edit-item'))) {
      if (b.dataset.id) { const item = items.find((a) => a.id === b.dataset.id); if (item) openForm(item); }
      else if (b.dataset.preset) {
        const idea = IDEAS.concat(TODO_IDEAS).find((x) => x.name === b.dataset.preset);
        if (idea) openForm(idea);
      }
      return;
    }
    if ((b = t.closest('[data-day-toggle]'))) {
      const date = b.dataset.dayToggle;
      setDayState(date, dayState(date) === 'ignore' ? '' : 'ignore');
      const again = ui.grid.querySelector(`[data-day-toggle="${date}"]`);
      if (again) again.focus();
      return;
    }
    // A keyboard press on an hour box (a pointer press already painted on pointerdown).
    if ((b = t.closest('.nb-hr')) && ev.detail === 0) {
      setHourAvailable(b.dataset.date, Number(b.dataset.hr), !b.classList.contains('is-on'));
      const again = ui.grid.querySelector(`.nb-hr[data-date="${b.dataset.date}"][data-hr="${b.dataset.hr}"]`);
      if (again) again.focus();
    }
  });

  // Colouring in: press on a box to flip it, then drag along the row (or across days) to
  // paint the rest the same way. Rows pan vertically, so a sideways drag paints and an
  // up-and-down one still scrolls the page on a touch screen.
  let paint = null;
  const paintBox = (box) => {
    if (!box || !paint) return;
    const date = box.dataset.date;
    const hr = Number(box.dataset.hr);
    if (box.classList.contains('is-on') === paint.on) return;
    const hours = hoursFor(date);
    if (paint.on) hours.push(hr); else hours.splice(hours.indexOf(hr), 1);
    setHoursQuiet(date, hours);
    box.classList.toggle('is-on', paint.on);
    box.setAttribute('aria-pressed', String(paint.on));
    paint.dirty = true;
    const free = hoursFor(date).length;
    const dt = ui.grid.querySelector(`[data-day-toggle="${date}"]`);
    if (dt) {
      dt.className = 'nb-daytoggle is-' + (!free ? 'ignore' : free === ALL_HOURS.length ? 'free' : 'partial');
      dt.lastElementChild.textContent = !free ? 'busy' : free === ALL_HOURS.length ? 'all day' : free + 'h';
    }
  };
  ui.grid.addEventListener('pointerdown', (ev) => {
    const box = ev.target.closest('.nb-hr');
    if (!box || ev.button > 0) return;
    ev.preventDefault();
    paint = { on: !box.classList.contains('is-on'), dirty: false, id: ev.pointerId };
    try { ui.grid.setPointerCapture(ev.pointerId); } catch (e) { /* synthetic pointer */ }
    paintBox(box);
  });
  ui.grid.addEventListener('pointermove', (ev) => {
    if (!paint || ev.pointerId !== paint.id) return;
    const hit = document.elementFromPoint(ev.clientX, ev.clientY);
    paintBox(hit && hit.closest('.nb-hr'));
  });
  const stopPaint = () => {
    if (!paint) return;
    const dirty = paint.dirty;
    paint = null;
    if (dirty) render();
  };
  ui.grid.addEventListener('pointerup', stopPaint);
  ui.grid.addEventListener('pointercancel', stopPaint);
  ui.grid.addEventListener('lostpointercapture', stopPaint);

  root.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Escape' || !isOpen) return;
    if (formOpen) { closeForm(); focusNew(); return; }
    setOpen(false);
    tab.focus();
  });

  // An old forecast on the page may already have its week.
  if (!forecast.length && window.__weather && Array.isArray(window.__weather.days)) forecast = window.__weather.days;
  fillForm(null);
  setOpen(false);
  render();
}

// Debug handle, the same one the old planner had: feed a week in by hand to check the matching.
window.__activities = {
  get ideas() { return IDEAS.map((idea) => Object.assign({}, idea)); },
  get todoIdeas() { return TODO_IDEAS.map((idea) => Object.assign({}, idea)); },
  get list() { return items.slice(); },
  get days() { return forecast; },
  get suggestion() { return pickSuggestion(); },
  get todoSuggestion() { return pickTodo(); },
  get plan() { return pickPlan(selectedDay ? forecast.findIndex((d) => d.date === selectedDay) : null); },
  get listFilter() { return listFilter; },
  get selectedDay() { return selectedDay; },
  get view() { return view; },
  get editing() { return view === 'days'; },
  get editingId() { return editingId; },
  get formOpen() { return formOpen; },
  get open() { return isOpen; },
  feed,
  setOpen,
  setView,
  selectDay,
  openForm(idOrItem) { openForm(typeof idOrItem === 'string' ? items.find((a) => a.id === idOrItem) : idOrItem || null); },
  closeForm,
  setListFilter,
  add: addItem,
  update: updateItem,
  remove: removeItem,
  dayState,
  setDayState,
  hoursFor,
  setHours,
  setHourAvailable,
  slotFor,
  slotsFor,
  matchesFor,
  goodHour,
  kindsOf,
  tempsOf,
  typeOf,
};
window.__planner = window.__activities;
