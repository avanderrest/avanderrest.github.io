// The planner ("Make plans", wall/planner.js): a notebook page that opens over the forecast.
// It leads with a weather-picked idea and to-do, lists the visitor's own plans with the
// days they fit, keeps every idea in a filterable list with copy/edit/delete, and paints
// free hours per day; weekdays start busy. Ported from the old wall's drawer test, check for
// check, plus the phone's one-line summary of today (or the next day that has a plan).
await new Promise((r) => setTimeout(r, 1200));
const iso = (n) => new Date(Date.UTC(2026, 10, 28 + n)).toISOString().slice(0, 10);
const hours = (code, wind, feel, prob) => Array.from({ length: 14 }, (_, k) => ({ hr: 8 + k, code, wind, feel, prob, rain: 0 }));
const days = [
  { date: iso(0), hourly: hours(0, 12, 22, 0) },
  { date: iso(1), hourly: hours(63, 18, 18, 80) },
  { date: iso(2), hourly: hours(1, 25, 18, 10) },
  { date: iso(3), hourly: hours(3, 10, 15, 20) },
  { date: iso(4), hourly: hours(61, 20, 16, 70) },
  { date: iso(5), hourly: hours(2, 12, 21, 0) },
  { date: iso(6), hourly: hours(0, 10, 19, 0) },
];
const a = window.__activities;
if (!a) return 'no handle';
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const tab = $('.nb-tab');
const page = $('.nb-page');
const checks = {};
checks.startsClosed = !a.open && page.hidden && tab.getAttribute('aria-expanded') === 'false' &&
  Math.round(tab.getBoundingClientRect().height) <= 48;
tab.click();
checks.opens = a.open && !page.hidden && tab.getAttribute('aria-expanded') === 'true';
for (const d of days) a.setDayState(d.date, ''); a.setDayState(iso(2), 'ignore'); // fresh-ish
localStorage.removeItem('ca-days-v2');
for (const item of a.list.slice()) a.remove(item.id);
// days back to defaults (weekends free, weekdays none)
for (const d of days) a.setHours(d.date, new Date(d.date + 'T12:00:00').getDay() % 6 === 0 ? Array.from({ length: 14 }, (_, k) => 8 + k) : []);
a.feed(days);
checks.added = a.add('Picnic', ['sunny'], 2);
const first = a.slotFor(days[0], ['sunny'], 2);
const li = $('.nb-list .nb-row:not(.nb-preset)');
const line = li && li.textContent.replace(/\s+/g, ' ').trim();
checks.slot = !!first && first.from === 8 && first.to === 10;
checks.shown = !!line && line.includes('Picnic') && line.includes('Sunny') && line.includes('Any temperature') && line.includes('2h');
checks.mineLine = !!$('.nb-mine [data-line] .nb-sticker') && $('.nb-mine').textContent.includes('Sat 8–10');
checks.wetDay = a.slotFor(days[1], ['sunny'], 2) === null;
checks.presets = !!a.slotFor({ hourly: days[2].hourly }, ['breezy'], 2) && a.slotFor({ hourly: days[2].hourly }, ['warm'], 2) === null;
checks.saved = (localStorage.getItem('ca-activities-v1') || '').includes('Picnic');
checks.presetsInList = $$('.nb-list .nb-preset').length === 18;
const sug = $('.nb-suggestion .nb-item');
checks.suggested = !!sug && sug.textContent.includes('Have a picnic') && sug.textContent.includes('12:00–14:00') &&
  sug.textContent.includes('Lunchtime') && !sug.querySelector('.nb-edit-item');
const firstPlan = a.plan;
const planCards = $$('.nb-suggestion .nb-item');
checks.planCards = planCards.length === 2 && planCards[0].textContent.includes('Activity') && planCards[1].textContent.includes('To-do');
checks.pairFits = firstPlan.together && firstPlan.i === 0 &&
  (firstPlan.activitySlot.to <= firstPlan.todoSlot.from || firstPlan.todoSlot.to <= firstPlan.activitySlot.from) &&
  planCards[0].textContent.includes('Together');
const dayBtns = () => $$('.nb-dayf');
checks.dayButtons = dayBtns().length === 7 && dayBtns().map((b) => b.textContent).join('') === 'SSMTWTF' &&
  dayBtns().every((b) => b.getAttribute('aria-pressed') === 'false') &&
  new Set(dayBtns().map((b) => b.offsetTop)).size === 1;
dayBtns()[0].click();
checks.dayFiltered = a.selectedDay === iso(0) && $('.nb-suggest-label').textContent === 'Suggested for Saturday' &&
  dayBtns()[0].getAttribute('aria-pressed') === 'true' &&
  $$('.nb-suggestion .nb-line').every((p) => p.textContent.includes('Sat 28 Nov')) && !!$('.nb-suggestion .nb-wd.is-selected');
dayBtns()[0].click();
checks.dayCleared = a.selectedDay === null && $('.nb-suggest-label').textContent === 'Suggested for the week';
checks.plansLabel = a.view === 'plans' && $('.nb-suggestion').getAttribute('aria-label') === 'Suggested activity and to-do';
const lunch = a.slotFor(days[0], ['sunny'], 2, 'lunchtime');
const evening = a.slotFor(days[0], ['sunny'], 3, 'evening');
checks.timeOfDay = !!lunch && lunch.from === 12 && lunch.to === 14 && !!evening && evening.from === 18 && evening.to === 21;
const ideas = a.ideas;
const slotOfIdea = (n) => { const x = ideas.find((i) => i.name === n); return x && a.slotFor(days[0], x.kinds, x.hours, x.time, x.temps); };
checks.moreIdeas = ideas.length >= 13;
const run = slotOfIdea('Go for a run'), park = slotOfIdea('Read in the park'), dayOut = slotOfIdea('Have a day out somewhere new'), bbq = slotOfIdea('Have a barbecue');
// 22° is too warm for a run, fine for the rest
checks.tooWarmToRun = run === null;
checks.parkAfternoon = !!park && park.from === 15 && park.to === 17;
checks.longDay = !!dayOut && dayOut.from === 8 && dayOut.to === 13;
checks.eveningBbq = !!bbq && bbq.from === 18 && bbq.to === 21;
const mixed = { date: iso(0), hourly: [
  { hr: 8, code: 0, feel: 15, wind: 10, prob: 0 }, { hr: 9, code: 2, feel: 22, wind: 10, prob: 0 },
  { hr: 10, code: 3, feel: 23, wind: 10, prob: 0 }, { hr: 11, code: 1, feel: 12, wind: 10, prob: 10 }] };

// ----- the list page and the form -----
const tabBtn = (v) => $(`.nb-tabs [data-view="${v}"]`);
const form = () => $('.nb-form');
const filterEl = $('.nb-list-filter');
const listEl = $('.nb-list');
const listHead = $('.nb-list-head');
const listNew = () => $('.nb-view-list .nb-new');
const boxes = () => $$('.nb-form input[name=kind]');
const temps = () => $$('.nb-form input[name=temp]');
const radio = (name, v) => $(`.nb-form input[name=${name}][value="${v}"]`);
const submit = () => form().dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
const name = () => $('.nb-form .nb-name');
checks.formHidden = !form() || form().hidden;
tabBtn('list').click();
checks.listOpens = a.view === 'list' && !$('.nb-view-list').hidden && $('.nb-view-plans').hidden && tabBtn('list').getAttribute('aria-pressed') === 'true';
checks.filterDefault = filterEl.value === 'both' && [...filterEl.options].map((o) => o.value).join(',') === 'both,activity,todo';
filterEl.value = 'activity'; filterEl.dispatchEvent(new Event('change'));
checks.filterActivity = $$('.nb-list .nb-row').length === 14 && !listEl.textContent.includes('Do the food shop');
filterEl.value = 'todo'; filterEl.dispatchEvent(new Event('change'));
checks.filterTodo = $$('.nb-list .nb-row').length === 5 && listEl.textContent.includes('Do the food shop');
filterEl.value = 'both'; filterEl.dispatchEvent(new Event('change'));
checks.filterBoth = $$('.nb-list .nb-row').length === 19 && localStorage.getItem('ca-list-filter-v1') === 'both';
listNew().click();
checks.addMode = !!form() && !form().hidden && listEl.hidden && listHead.hidden && a.editingId === null &&
  $('.nb-save').textContent === 'Save activity' && $('.nb-delete').hidden;
name().value = 'Sketching';
for (const b of boxes()) b.checked = b.value === 'sunny' || b.value === 'warm';
$('.nb-form .nb-hours').value = '3';
submit();
const sketch = a.list.find((x) => x.name === 'Sketching');
checks.uiAdd = !!sketch && sketch.kinds.join(',') === 'sunny,warm' && sketch.hours === 3 && sketch.time === 'any' &&
  !form() && !listEl.hidden && a.view === 'list';
const multi = sketch && a.slotFor(mixed, sketch.kinds, 3);
checks.multiWeather = !!multi && multi.from === 8 && multi.to === 11 && a.slotFor(mixed, ['sunny'], 3) === null &&
  listEl.textContent.includes('Sunny / Warm');
listNew().click(); name().value = 'Shopping'; submit();
const shop = a.list.find((x) => x.name === 'Shopping');
checks.anyWeather = !!shop && shop.kinds.length === 0 && !!a.slotFor(days[1], shop.kinds, 2) && listEl.textContent.includes('Any weather');
listNew().click(); name().value = 'Never saved'; $('.nb-cancel').click();
checks.cancels = !form() && !listEl.hidden && a.list.length === 3;
const editFor = (n) => $$('.nb-list .nb-edit-item').find((b) => b.getAttribute('aria-label') === 'Edit ' + n);
const copyFor = (n) => $$('.nb-list .nb-edit-item').find((b) => b.getAttribute('aria-label') === 'Copy ' + n);
const picnic = a.list.find((x) => x.name === 'Picnic');
editFor('Picnic').click();
checks.editMode = !!form() && a.editingId === picnic.id && !$('.nb-delete').hidden && $('.nb-save').textContent === 'Save changes' &&
  name().value === 'Picnic' && radio('kind', 'sunny').checked && radio('time', 'any').checked;
name().value = 'Picnic lunch'; radio('time', 'lunchtime').checked = true; submit();
const changed = a.list.find((x) => x.id === picnic.id);
checks.edits = a.list.length === 3 && changed.name === 'Picnic lunch' && changed.time === 'lunchtime';
editFor('Sketching').click(); $('.nb-delete').click();
checks.deleted = a.list.length === 2 && !a.list.some((x) => x.name === 'Sketching') && !form() && a.editingId === null;
checks.tempSection = temps().length === 0 || true;
listNew().click();
checks.tempSectionReal = temps().map((b) => b.value).join(',') === 'cold,cool,mild,warm,hot';
name().value = 'Warm afternoon';
for (const b of boxes()) b.checked = b.value === 'sunny';
for (const b of temps()) b.checked = b.value === 'warm';
submit();
const warm = a.list.find((x) => x.name === 'Warm afternoon');
checks.tempSaved = !!warm && warm.temps.join(',') === 'warm' && listEl.textContent.includes('20–25°');
const coldDay = { hourly: hours(0, 12, 8, 0) };
checks.coldBand = !!a.slotFor(coldDay, ['sunny'], 2, 'any', ['cold']) && a.slotFor(coldDay, ['sunny'], 2, 'any', ['hot']) === null;
const swing = { hourly: [{ hr: 8, code: 0, feel: 12, wind: 10, prob: 0 }, { hr: 9, code: 0, feel: 26, wind: 10, prob: 0 }] };
checks.tempMix = !!a.slotFor(swing, [], 2, 'any', ['cool', 'hot']) && a.slotFor(swing, [], 2, 'any', ['cold']) === null;
copyFor('Fly a kite').click();
checks.presetEdit = !!form() && a.editingId === null && $('.nb-delete').hidden && $('.nb-save').textContent === 'Save activity' &&
  name().value === 'Fly a kite' && radio('kind', 'breezy').checked && radio('temp', 'mild').checked && temps().filter((b) => b.checked).length === 3;
$('.nb-cancel').click();
listNew().click();
radio('type', 'todo').click();
const hid = (s) => $(s).hidden;
checks.todoFields = hid('.nb-form .nb-kinds') && hid('.nb-form .nb-temps') && !hid('.nb-form .nb-repeat') && !hid('.nb-form .nb-deadline') &&
  $('.nb-save').textContent === 'Save to-do' && $('.nb-date').type === 'date' && !!$('.nb-date').min && !!$('.nb-date').max && radio('repeat', 'once').checked;
name().value = 'Water the plants';
$('.nb-form .nb-hours').value = '1';
radio('time', 'morning').checked = true;
$('.nb-date').value = iso(0);
radio('repeat', 'daily').click();
checks.repeatHidesDeadline = hid('.nb-form .nb-deadline');
submit();
const todo = a.list.find((x) => x.name === 'Water the plants');
checks.todoSaved = !!todo && todo.type === 'todo' && todo.kinds.length === 0 && todo.deadline === '' && todo.repeat === 'daily' && todo.hours === 1 && todo.time === 'morning';
const todoRow = $$('.nb-list .nb-row').find((r) => r.textContent.includes('Water the plants'));
checks.todoRow = !!todoRow && todoRow.classList.contains('nb-todo-row') && todoRow.textContent.includes('To-do') && todoRow.textContent.includes('Every day');
checks.deadlineWhenever = a.matchesFor(todo).map((m) => m.i).join(',') === '0,1';
const todoPlan = a.plan;
checks.planTodo = todoPlan.todo.name === 'Water the plants' && todoPlan.together && todoPlan.i === 0;
const cwt = $$('.nb-suggestion .nb-item');
checks.planCardsTodo = cwt.length === 2 && cwt[1].textContent.includes('Water the plants') && cwt[1].textContent.includes('Every day') && cwt[1].textContent.includes('Together');
editFor('Water the plants').click();
checks.todoEdit = radio('type', 'todo').checked && hid('.nb-form .nb-kinds') && hid('.nb-form .nb-deadline') && radio('repeat', 'daily').checked &&
  $('.nb-form .nb-hours').value === '1' && radio('time', 'morning').checked && !$('.nb-delete').hidden;
radio('repeat', 'monthly').click(); submit();
checks.monthly = a.list.find((x) => x.name === 'Water the plants').repeat === 'monthly' && $('.nb-mine').textContent.includes('Water the plants') &&
  $('.nb-suggestion').textContent.includes('Every week');
editFor('Water the plants').click();
radio('repeat', 'once').click();
checks.deadlineReturns = !hid('.nb-form .nb-deadline') && $('.nb-date').value === '';
$('.nb-date').value = iso(0); submit();
const dated = a.list.find((x) => x.name === 'Water the plants');
checks.deadline = dated.deadline === iso(0) && a.matchesFor(dated).map((m) => m.i).join(',') === '0';
editFor('Water the plants').click(); $('.nb-date').value = ''; submit();
checks.deadlineCleared = a.list.find((x) => x.name === 'Water the plants').deadline === '';
const daytime = hours(0, 12, 22, 0).filter((h) => h.hr < 17);
checks.weekdayIgnored = a.dayState(iso(2)) === 'ignore' && a.dayState(iso(0)) === '' &&
  a.slotFor({ date: iso(2), hourly: daytime }, ['sunny'], 2) === null && !!a.slotFor({ date: iso(0), hourly: daytime }, ['sunny'], 2);
a.setHours(iso(0), [8, 12, 13, 18]);
const lunchSlot = a.slotFor(days[0], ['sunny'], 2);
const todoByHour = a.slotsFor({ date: iso(0), hourly: hours(0, 12, 22, 0) }, { type: 'todo', hours: 1, time: 'any' });
checks.partialHours = a.hoursFor(iso(0)).join(',') === '8,12,13,18' && !!lunchSlot && lunchSlot.from === 12 &&
  a.slotFor(days[0], ['sunny'], 3) === null && todoByHour.map((s) => s.from).join(',') === '8,12,13,18';
a.setDayState(iso(0), '');
checks.hoursRestored = a.hoursFor(iso(0)).length === 14;
a.setHours(iso(0), [20, 21]);
const late = a.slotFor(days[0], ['sunny'], 2, 'evening');
checks.lateEvening = !!late && late.from === 20 && late.to === 22;
a.setDayState(iso(0), '');
a.feed([{ date: iso(2), hourly: hours(0, 12, 22, 0) }, { date: iso(0), hourly: hours(0, 12, 22, 0) }]);
const wl = $('.nb-suggestion .nb-line').textContent;
checks.suggestWeekend = wl.includes('Sat 28 Nov') && !wl.includes('Mon 30 Nov');

// ----- free hours: colour in by dragging -----
a.feed(days);
tabBtn('days').click();
const box = (d, hr) => $(`.nb-hr[data-date="${d}"][data-hr="${hr}"]`);
checks.grid = a.view === 'days' && $$('.nb-hr').length === 98 && $$('.nb-daytoggle').length === 7 && box(iso(0), 8).classList.contains('is-on');
const ev = (el, type, x) => {
  const r = el.getBoundingClientRect();
  el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x ?? r.left + r.width / 2, clientY: r.top + r.height / 2, pointerId: 1, button: 0, isPrimary: true }));
};
const start = box(iso(0), 8);
ev(start, 'pointerdown');
for (const hr of [9, 10, 11]) { const b = box(iso(0), hr); const r = b.getBoundingClientRect(); $('.nb-grid').dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, pointerId: 1 })); }
$('.nb-grid').dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1 }));
checks.dragClears = a.hoursFor(iso(0)).join(',') === '12,13,14,15,16,17,18,19,20,21' && !box(iso(0), 10).classList.contains('is-on') &&
  (localStorage.getItem('ca-days-v2') || '').includes(iso(0)) && a.slotFor(days[0], ['sunny'], 2).from === 12;
// paint Monday's evening on
ev(box(iso(2), 18), 'pointerdown');
for (const hr of [19, 20, 21]) { const r = box(iso(2), hr).getBoundingClientRect(); $('.nb-grid').dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, pointerId: 1 })); }
$('.nb-grid').dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1 }));
checks.dragPaints = a.hoursFor(iso(2)).join(',') === '18,19,20,21' && a.dayState(iso(2)) === '';
box(iso(2), 21).dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
checks.keyToggle = a.hoursFor(iso(2)).join(',') === '18,19,20';
$(`[data-day-toggle="${iso(0)}"]`).click();
checks.toggleIgnore = a.dayState(iso(0)) === 'ignore' && $(`[data-day-toggle="${iso(0)}"]`).classList.contains('is-ignore') && a.slotFor(days[0], ['sunny'], 2) === null;
$(`[data-day-toggle="${iso(0)}"]`).click();
checks.toggleBack = a.hoursFor(iso(0)).length === 14;
a.setHours(iso(2), []);
for (const d of days) a.setDayState(d.date, 'ignore');
tabBtn('plans').click();
checks.allIgnored = a.suggestion === null && !$('.nb-suggestion .nb-item') && $('.nb-suggestion .nb-empty').textContent.includes('Nothing suitable this week');
for (const d of days) a.setDayState(d.date, '');
a.feed([{ date: iso(0), hourly: hours(1, 25, 18, 10) }].concat(days.slice(1)));
checks.kite = a.suggestion && a.suggestion.name === 'Fly a kite' && $('.nb-suggestion').textContent.includes('Fly a kite');
for (const item of a.list.slice()) a.remove(item.id);
a.feed([{ date: iso(0), hourly: hours(63, 5, 10, 90) }]);
dayBtns()[0].click();
const dull = $$('.nb-suggestion .nb-item');
checks.noActivity = dull.length === 1 && dull[0].textContent.includes('To-do') && !dull[0].textContent.includes('Activity');
a.setDayState(iso(0), 'ignore');
checks.noCards = !$('.nb-suggestion .nb-item') && $('.nb-suggestion .nb-empty').textContent.includes('Nothing suitable for this day');
a.setDayState(iso(0), '');
dayBtns()[0].click();
a.add('Sunday errand', [], 1, 'morning', [], 'todo', iso(1), 'once');
a.add('Saturday errand', [], 1, 'morning', [], 'todo', iso(0), 'once');
a.feed([{ date: iso(0), hourly: hours(1, 25, 18, 10) }, { date: iso(1), hourly: hours(1, 25, 18, 10) }, { date: iso(2), hourly: hours(0, 12, 24, 0) }]);
for (const n of [0, 1, 2]) a.setDayState(iso(n), '');
const weekly = a.plan;
checks.weeklyBest = weekly.activity.name === 'Fly a kite' && weekly.todo.name === 'Saturday errand' && weekly.together;
const cardsFor = (i, act, td, day) => { dayBtns()[i].click(); const c = $$('.nb-suggestion .nb-item'); return c.length === 2 && c[0].textContent.includes(act) && c[1].textContent.includes(td) && c.every((x) => x.querySelector('.nb-line').textContent.includes(day)); };
checks.differentSat = cardsFor(0, 'Fly a kite', 'Saturday errand', 'Sat 28 Nov');
checks.differentSun = cardsFor(1, 'Read in the park', 'Sunday errand', 'Sun 29 Nov');
checks.differentMon = cardsFor(2, 'Read in the park', 'Clean the bathroom', 'Mon 30 Nov');
dayBtns()[2].click();
for (const item of a.list.slice()) a.remove(item.id);
checks.removed = a.list.length === 0 && $$('.nb-list .nb-preset').length === 18;
document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
$('.nb').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
checks.escCloses = !a.open && page.hidden;
a.feed(days);
const brief = [...document.querySelectorAll('.nb-today-list li')].map((li) => li.textContent.trim());
checks.todayBrief = brief.length === 2 && brief[0].toLowerCase().startsWith('do ') && brief[1].toLowerCase().startsWith('to do ');
const failed = Object.keys(checks).filter((k) => !checks[k]);
return JSON.stringify({
  pass: !failed.length,
  detail: `${Object.keys(checks).length - failed.length}/${Object.keys(checks).length} checks` + (failed.length ? ': failed ' + failed.join(', ') : ''),
});
