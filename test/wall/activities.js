// The activity tile leads with a weather-picked idea. The list button opens the
// saved activities, each with Edit; the form doubles as add/editor and has Delete.
// Several weathers can be picked (none means any), a time of day narrows the slot,
// and weekdays start ignored.
const iso = (n) => new Date(Date.UTC(2026, 10, 28 + n)).toISOString().slice(0, 10);
const hours = (code, wind, feel, prob) => Array.from({ length: 12 }, (_, k) => ({
  hr: 8 + k, code, wind, feel, prob, rain: 0
}));
const days = [
  { date: iso(0), hourly: hours(0, 12, 22, 0) },                 // Saturday, sunny
  { date: iso(1), hourly: hours(63, 18, 18, 80) },               // Sunday, wet
  { date: iso(2), hourly: hours(1, 25, 18, 10) },                // Monday, breezy
  { date: iso(3), hourly: hours(3, 10, 15, 20) },
  { date: iso(4), hourly: hours(61, 20, 16, 70) },
  { date: iso(5), hourly: hours(2, 12, 21, 0) },
  { date: iso(6), hourly: hours(0, 10, 19, 0) },
];

const a = window.__activities;
if (!a) return JSON.stringify({ pass: false, detail: 'no activity debug handle on the wall' });

for (const item of a.list.slice()) a.remove(item.id);
a.feed(days);
const added = a.add('Picnic', ['sunny'], 2);
const first = a.slotFor(days[0], ['sunny'], 2);
const li = document.querySelector('#ca-list .ca-row:not(.ca-preset)');
const line = li && li.textContent.trim();
const saved = localStorage.getItem('ca-activities-v1') || '';
const filterEl = document.getElementById('ca-list-filter');

const checks = {
  added,
  slot: !!first && first.from === 8 && first.to === 10,
  shown: !!li && !!line && line.includes('Picnic') && line.includes('Sunny') &&
    line.includes('Any temperature') && line.includes('2h'),
  wetDay: a.slotFor(days[1], ['sunny'], 2) === null,
  presets: !!a.slotFor({ hourly: days[2].hourly }, ['breezy'], 2) &&
    a.slotFor({ hourly: days[2].hourly }, ['warm'], 2) === null,
  saved: saved.includes('Picnic'),
  presetsInList: document.querySelectorAll('#ca-list .ca-preset').length === 21,
};

// The suggested card comes from the forecast, with no Edit button of its own.
// Its built-in picnic is a lunchtime plan, unlike the custom one above.
const sug = document.querySelector('#ca-suggestion .ca-item');
checks.suggested = !!sug && sug.textContent.includes('Have a picnic') &&
  sug.textContent.includes('12:00–14:00') && sug.textContent.includes('Lunchtime') &&
  !sug.querySelector('.ca-edit-item');
// The planner shows one of each, on the same day when they do not overlap.
const firstPlan = a.plan;
const planCards = [...document.querySelectorAll('#ca-suggestion .ca-item')];
checks.planCards = planCards.length === 2 &&
  planCards[0].textContent.includes('Activity') &&
  planCards[1].textContent.includes('To-do');
checks.pairFits = firstPlan.together && firstPlan.i === 0 &&
  (firstPlan.activitySlot.to <= firstPlan.todoSlot.from ||
    firstPlan.todoSlot.to <= firstPlan.activitySlot.from) &&
  planCards[0].textContent.includes('Together');

// Filtering belongs to the all-activities view; plans always show both cards.
checks.plansNoFilter = a.view === 'plans' && !document.querySelector('#ca-view-plans [data-plan-filter]') &&
  document.querySelector('#ca-suggestion').getAttribute('aria-label') === 'Suggested activity and to-do';

const lunch = a.slotFor(days[0], ['sunny'], 2, 'lunchtime');
const evening = a.slotFor(days[0], ['sunny'], 3, 'evening');
checks.timeOfDay = !!lunch && lunch.from === 12 && lunch.to === 14 && evening === null;

// The built-in presets cover every feasible weather/temperature pair and window.
const ideas = a.ideas;
const idea = (name) => ideas.find((x) => x.name === name);
const slotOfIdea = (name) => {
  const x = idea(name);
  return x && a.slotFor(days[0], x.kinds, x.hours, x.time, x.temps);
};
const presets = ['sunny', 'dry', 'breezy', 'warm'];
const bands = ['cold', 'cool', 'mild', 'warm', 'hot'];
const windows = ['any', 'morning', 'lunchtime', 'afternoon', 'evening'];
checks.moreIdeas = ideas.length >= 19 && new Set(ideas.map((x) => x.name)).size === ideas.length &&
  ideas.every((x) => x.hours >= 1 && x.hours <= 8 && x.kinds.length && x.temps.length &&
    x.kinds.every((k) => presets.includes(k)) && x.temps.every((t) => bands.includes(t)) &&
    windows.includes(x.time)) &&
  bands.every((t) => ideas.some((x) => x.temps.includes(t))) &&
  presets.every((k) => bands.every((t) => {
    // "Warm" weather already means 20°+, so colder bands cannot pair with it.
    if (k === 'warm' && t !== 'warm' && t !== 'hot') return true;
    return ideas.some((x) => x.kinds.includes(k) && x.temps.includes(t));
  })) &&
  windows.every((t) => ideas.some((x) => x.time === t));
const dogSlot = slotOfIdea('Walk the dog');
const sunsetSlot = slotOfIdea('Watch the sunset');
const beachSlot = slotOfIdea('Spend a day at the beach');
const bbqSlot = slotOfIdea('Have a barbecue');
checks.shortMorning = !!dogSlot && dogSlot.from === 8 && dogSlot.to === 9;
checks.sunset = !!sunsetSlot && sunsetSlot.from === 18 && sunsetSlot.to === 19;
checks.longDay = !!beachSlot && beachSlot.from === 8 && beachSlot.to === 12;
checks.warmLunch = !!bbqSlot && bbqSlot.from === 12 && bbqSlot.to === 14;

// A run can mix hours that suit different chosen weathers: sunny OR warm.
const mixed = { date: iso(0), hourly: [
  { hr: 8, code: 0, feel: 15, wind: 10, prob: 0 },
  { hr: 9, code: 2, feel: 22, wind: 10, prob: 0 },
  { hr: 10, code: 3, feel: 23, wind: 10, prob: 0 },
  { hr: 11, code: 1, feel: 12, wind: 10, prob: 10 },
] };

// The list icon opens the saved activities. Add new opens the form at the top of
// that view; saving keeps both chosen weathers and stays in the list.
const listBtn = document.getElementById('ca-list-open');
const editBtn = document.getElementById('ca-edit-days');
const confirmBtn = document.getElementById('ca-confirm');
const plansView = document.getElementById('ca-view-plans');
const daysView = document.getElementById('ca-view-days');
const listView = document.getElementById('ca-view-list');
const listHeadEl = listView.querySelector('.ca-list-head');
const addNewBtn = document.getElementById('ca-add-new');
const form = document.getElementById('ca-form');
const deleteBtn = document.getElementById('ca-delete');
const saveBtn = form.querySelector('.ca-add');
const boxes = [...form.querySelectorAll('input[name=kind]')];
const tempBoxes = [...form.querySelectorAll('input[name=temp]')];
const typeRadios = [...form.querySelectorAll('input[name=type]')];
const kindsEl = form.querySelector('.ca-kinds');
const tempsEl = form.querySelector('.ca-temps');
const deadlineField = form.querySelector('.ca-deadline');
const deadlineEl = document.getElementById('ca-deadline');
const repeatField = form.querySelector('.ca-repeat');
const repeatEl = document.getElementById('ca-repeat');
const listEl = document.getElementById('ca-list');
const submit = () => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

checks.initialView = a.view === 'plans' && !plansView.hidden && daysView.hidden && listView.hidden;
checks.viewGaps = getComputedStyle(plansView).display === 'flex' &&
  [plansView, daysView, listView].every((v) => getComputedStyle(v).rowGap === '8px') &&
  getComputedStyle(document.querySelector('.ca-card')).rowGap === '11px';
checks.formHidden = form.hidden && boxes.every((b) => !b.checked) && tempBoxes.every((b) => !b.checked) &&
  typeRadios.find((r) => r.value === 'activity').checked && deadlineField.hidden &&
  repeatField.hidden && !kindsEl.hidden && !tempsEl.hidden;
listBtn.click();
checks.listOpens = a.view === 'list' && !listView.hidden && plansView.hidden && daysView.hidden &&
  listBtn.getAttribute('aria-expanded') === 'true' && listBtn.classList.contains('is-on');
checks.listHeadStack = getComputedStyle(listHeadEl).flexDirection === 'column' &&
  addNewBtn.getBoundingClientRect().top >= filterEl.getBoundingClientRect().bottom &&
  Math.round(addNewBtn.getBoundingClientRect().width) === Math.round(filterEl.getBoundingClientRect().width);
checks.scrollable = getComputedStyle(document.getElementById('ca-list')).overflowY === 'auto';
checks.filterDefault = filterEl.tagName === 'SELECT' && filterEl.value === 'both' &&
  [...filterEl.options].map((o) => o.value).join(',') === 'both,activity,todo' &&
  a.listFilter === 'both' && !!document.querySelector('#ca-view-list #ca-list-filter');
// The dropdown narrows rows here, not the plan cards above.
filterEl.value = 'activity';
filterEl.dispatchEvent(new Event('change'));
const activityRows = [...document.querySelectorAll('#ca-list .ca-row')];
checks.filterActivity = a.listFilter === 'activity' &&
  activityRows.length === 20 && activityRows.every((r) => !r.classList.contains('ca-todo-row')) &&
  !document.querySelector('#ca-list').textContent.includes('Tidy up');
filterEl.value = 'todo';
filterEl.dispatchEvent(new Event('change'));
const todoRows = [...document.querySelectorAll('#ca-list .ca-row')];
checks.filterTodo = a.listFilter === 'todo' && todoRows.length === 2 &&
  todoRows.every((r) => r.classList.contains('ca-todo-row')) &&
  document.querySelector('#ca-list').textContent.includes('Tidy up') &&
  !document.querySelector('#ca-list').textContent.includes('Have a picnic');
filterEl.value = 'both';
filterEl.dispatchEvent(new Event('change'));
checks.filterBoth = a.listFilter === 'both' &&
  document.querySelectorAll('#ca-list .ca-row').length === 22 &&
  (localStorage.getItem('ca-list-filter-v1') || '') === 'both';
addNewBtn.click();
checks.addMode = !form.hidden && deleteBtn.hidden && addNewBtn.hidden && listEl.hidden &&
  listHeadEl.hidden && getComputedStyle(listHeadEl).display === 'none' &&
  filterEl.getClientRects().length === 0 &&
  a.editingId === null && saveBtn.textContent === 'Save activity';
document.getElementById('ca-name').value = 'Sketching';
for (const b of boxes) b.checked = b.value === 'sunny' || b.value === 'warm';
document.getElementById('ca-hours').value = '3';
submit();
const sketch = a.list.find((x) => x.name === 'Sketching');
checks.uiAdd = !!sketch && sketch.kinds.join(',') === 'sunny,warm' &&
  sketch.time === 'any' && form.hidden && !addNewBtn.hidden && !listEl.hidden &&
  !listHeadEl.hidden && filterEl.getClientRects().length > 0 &&
  a.view === 'list' && !listView.hidden;
const multi = sketch && a.slotFor(mixed, sketch.kinds, 3);
checks.multiWeather = !!multi && multi.from === 8 && multi.to === 11 &&
  a.slotFor(mixed, ['sunny'], 3) === null &&
  document.querySelector('#ca-list').textContent.includes('Sunny / Warm');

// No weather picked means shopping works even in the rain.
addNewBtn.click();
document.getElementById('ca-name').value = 'Shopping';
submit();
const shop = a.list.find((x) => x.name === 'Shopping');
checks.anyWeather = !!shop && shop.kinds.length === 0 &&
  !!a.slotFor(days[1], shop.kinds, 2) &&
  document.querySelector('#ca-list').textContent.includes('Any weather');

addNewBtn.click();
document.getElementById('ca-name').value = 'Never saved';
document.getElementById('ca-cancel').click();
checks.cancels = form.hidden && !addNewBtn.hidden && !listEl.hidden &&
  !listHeadEl.hidden && a.list.length === 3;

// Edit fills the form from that activity and reveals Delete; saving writes back
// to the same entry instead of adding another one.
const editFor = (name) => [...document.querySelectorAll('#ca-list .ca-edit-item')]
  .find((b) => b.getAttribute('aria-label') === 'Edit ' + name);
const picnic = a.list.find((x) => x.name === 'Picnic');
editFor('Picnic').click();
checks.editMode = !form.hidden && addNewBtn.hidden && a.editingId === picnic.id && !deleteBtn.hidden &&
  saveBtn.textContent === 'Save changes' &&
  document.getElementById('ca-name').value === 'Picnic' &&
  boxes.find((b) => b.value === 'sunny').checked &&
  document.getElementById('ca-time').value === 'any';
document.getElementById('ca-name').value = 'Picnic lunch';
document.getElementById('ca-time').value = 'lunchtime';
submit();
const changed = a.list.find((x) => x.id === picnic.id);
checks.edits = a.list.length === 3 && !!changed && changed.name === 'Picnic lunch' &&
  changed.time === 'lunchtime' && form.hidden &&
  !!a.slotFor(days[0], changed.kinds, 2, 'lunchtime');

editFor('Sketching').click();
checks.deleteShown = !deleteBtn.hidden && a.editingId !== null;
deleteBtn.click();
checks.deleted = a.list.length === 2 && !a.list.some((x) => x.name === 'Sketching') &&
  form.hidden && !addNewBtn.hidden && !listHeadEl.hidden && deleteBtn.hidden && a.editingId === null;

// Temperature presets narrow the feels-like value as well as the weather. None
// chosen means any temperature, and several chosen bands match either one.
checks.tempSection = tempBoxes.length === 5 &&
  tempBoxes.map((b) => b.value).join(',') === 'cold,cool,mild,warm,hot';
addNewBtn.click();
document.getElementById('ca-name').value = 'Warm afternoon';
for (const b of boxes) b.checked = b.value === 'sunny';
for (const b of tempBoxes) b.checked = b.value === 'warm';
submit();
const warm = a.list.find((x) => x.name === 'Warm afternoon');
checks.tempSaved = !!warm && warm.temps.join(',') === 'warm' &&
  !!a.slotFor(days[0], warm.kinds, warm.hours, warm.time, warm.temps) &&
  a.slotFor(days[0], warm.kinds, warm.hours, warm.time, ['cold']) === null &&
  document.querySelector('#ca-list').textContent.includes('20–25°');
const coldDay = { hourly: hours(0, 12, 8, 0) };
checks.coldBand = !!a.slotFor(coldDay, ['sunny'], 2, 'any', ['cold']) &&
  a.slotFor(coldDay, ['sunny'], 2, 'any', ['hot']) === null;
const swing = { hourly: [
  { hr: 8, code: 0, feel: 12, wind: 10, prob: 0 },
  { hr: 9, code: 0, feel: 26, wind: 10, prob: 0 },
] };
checks.tempMix = !!a.slotFor(swing, [], 2, 'any', ['cool', 'hot']) &&
  a.slotFor(swing, [], 2, 'any', ['cold']) === null;

// Weather and temperature both have to hold for every hour of the duration.
const cooling = { hourly: [
  { hr: 8, code: 0, feel: 22, wind: 10, prob: 0 },
  { hr: 9, code: 0, feel: 12, wind: 10, prob: 0 },
] };
const raining = { hourly: [
  { hr: 8, code: 0, feel: 22, wind: 10, prob: 0 },
  { hr: 9, code: 63, feel: 22, wind: 10, prob: 80, rain: 5 },
] };
checks.durationBoth =
  a.slotFor(cooling, ['sunny'], 2, 'any', ['warm']) === null &&
  !!a.slotFor(cooling, ['sunny'], 1, 'any', ['warm']) &&
  !!a.slotFor(cooling, ['sunny'], 2, 'any', ['warm', 'cool']) &&
  a.slotFor(raining, ['sunny'], 2, 'any', ['warm']) === null;
editFor('Warm afternoon').click();
checks.tempEdit = tempBoxes.find((b) => b.value === 'warm').checked &&
  tempBoxes.filter((b) => b.checked).length === 1;
document.getElementById('ca-cancel').click();

// Presets have Edit too: they fill the form but are copied, never overwritten.
editFor('Fly a kite').click();
checks.presetEdit = !form.hidden && a.editingId === null && deleteBtn.hidden &&
  saveBtn.textContent === 'Save activity' &&
  document.getElementById('ca-name').value === 'Fly a kite' &&
  boxes.find((b) => b.value === 'breezy').checked &&
  tempBoxes.find((b) => b.value === 'mild').checked &&
  tempBoxes.filter((b) => b.checked).length === 1;
document.getElementById('ca-cancel').click();

// A to-do drops the weather and temperature fields but gains a repeat picklist.
// The date sits underneath it and only appears for a one-off.
checks.typeSection = typeRadios.length === 2 &&
  typeRadios.map((r) => r.value).join(',') === 'activity,todo';
addNewBtn.click();
typeRadios.find((r) => r.value === 'todo').click();
checks.todoFields = kindsEl.hidden && tempsEl.hidden && !repeatField.hidden &&
  !deadlineField.hidden && saveBtn.textContent === 'Save to-do' &&
  deadlineEl.type === 'date' && !!deadlineEl.min && !!deadlineEl.max &&
  [...repeatEl.options].map((o) => o.value).join(',') === 'once,daily,weekly,monthly' &&
  repeatEl.value === 'once' && listEl.hidden;
checks.fieldOrder = !!(repeatField.compareDocumentPosition(deadlineField) &
  Node.DOCUMENT_POSITION_FOLLOWING);
document.getElementById('ca-name').value = 'Water the plants';
document.getElementById('ca-hours').value = '1';
document.getElementById('ca-time').value = 'morning';
deadlineEl.value = iso(0);
repeatEl.value = 'daily';
repeatEl.dispatchEvent(new Event('change'));
checks.repeatHidesDeadline = deadlineField.hidden;
submit();
const todo = a.list.find((x) => x.name === 'Water the plants');
checks.todoSaved = !!todo && todo.type === 'todo' && todo.kinds.length === 0 &&
  todo.temps.length === 0 && todo.deadline === '' && todo.repeat === 'daily' &&
  todo.hours === 1 && todo.time === 'morning' && form.hidden && !listEl.hidden;
const todoRow = [...document.querySelectorAll('#ca-list .ca-row')]
  .find((row) => row.textContent.includes('Water the plants'));
checks.todoRow = !!todoRow && todoRow.classList.contains('ca-todo-row') &&
  todoRow.textContent.includes('To-do') && todoRow.textContent.includes('Every day') &&
  !todoRow.textContent.includes('by Sat');
checks.deadlineWhenever = a.matchesFor(todo).map((m) => m.i).join(',') === '0,1';

// The saved to-do replaces the built-in one and pairs with the activity without
// taking the same hours.
const todoPlan = a.plan;
checks.planTodo = todoPlan.todo.name === 'Water the plants' && todoPlan.together &&
  todoPlan.i === 0 &&
  (todoPlan.activitySlot.to <= todoPlan.todoSlot.from ||
    todoPlan.todoSlot.to <= todoPlan.activitySlot.from);
const cardsWithTodo = [...document.querySelectorAll('#ca-suggestion .ca-item')];
checks.planCardsTodo = cardsWithTodo.length === 2 &&
  cardsWithTodo[1].textContent.includes('Water the plants') &&
  cardsWithTodo[1].textContent.includes('Every day') &&
  cardsWithTodo[1].textContent.includes('Together');

// The dropdown also finds the saved to-do among the built-in ones.
filterEl.value = 'todo';
filterEl.dispatchEvent(new Event('change'));
const todoOnly = document.querySelector('#ca-list').textContent;
checks.filterSavedTodo = a.listFilter === 'todo' &&
  todoOnly.includes('Water the plants') && todoOnly.includes('Tidy up') &&
  !todoOnly.includes('Have a picnic');
filterEl.value = 'both';
filterEl.dispatchEvent(new Event('change'));

editFor('Water the plants').click();
checks.todoEdit = typeRadios.find((r) => r.value === 'todo').checked &&
  kindsEl.hidden && tempsEl.hidden && !repeatField.hidden &&
  deadlineField.hidden && deadlineEl.value === '' && repeatEl.value === 'daily' &&
  document.getElementById('ca-hours').value === '1' &&
  document.getElementById('ca-time').value === 'morning' &&
  !deleteBtn.hidden && saveBtn.textContent === 'Save changes' && listEl.hidden;
repeatEl.value = 'monthly';
repeatEl.dispatchEvent(new Event('change'));
submit();
const monthly = a.list.find((x) => x.name === 'Water the plants');
checks.monthly = !!monthly && monthly.repeat === 'monthly' && monthly.deadline === '' &&
  document.querySelector('#ca-suggestion').textContent.includes('Every month') &&
  document.querySelector('#ca-list').textContent.includes('Every month');

// Switching back to One-off brings the date back; choosing a date limits the
// to-do to that day, while clearing it in the native picker means whenever.
editFor('Water the plants').click();
repeatEl.value = 'once';
repeatEl.dispatchEvent(new Event('change'));
checks.deadlineReturns = !deadlineField.hidden && deadlineEl.value === '';
deadlineEl.value = iso(0);
submit();
const dated = a.list.find((x) => x.name === 'Water the plants');
checks.deadline = !!dated && dated.deadline === iso(0) && dated.repeat === 'once' &&
  a.matchesFor(dated).map((m) => m.i).join(',') === '0';
editFor('Water the plants').click();
deadlineEl.value = '';
submit();
const cleared = a.list.find((x) => x.name === 'Water the plants');
checks.deadlineCleared = !!cleared && cleared.deadline === '' &&
  a.matchesFor(cleared).map((m) => m.i).join(',') === '0,1';
addNewBtn.click();
typeRadios.find((r) => r.value === 'activity').click();
checks.typeBack = !kindsEl.hidden && !tempsEl.hidden && deadlineField.hidden &&
  repeatField.hidden && saveBtn.textContent === 'Save activity';
document.getElementById('ca-cancel').click();

// Weekdays start ignored, with no leftover work-hour rules.
const daytime = hours(0, 12, 22, 0).filter((h) => h.hr < 17);
checks.weekdayIgnored = a.dayState(iso(2)) === 'ignore' && a.dayState(iso(0)) === '' &&
  a.slotFor({ date: iso(2), hourly: daytime }, ['sunny'], 2) === null &&
  !!a.slotFor({ date: iso(0), hourly: daytime }, ['sunny'], 2);

// Even when Monday comes first in the week, the idea lands on the free weekend day.
a.feed([
  { date: iso(2), hourly: hours(0, 12, 22, 0) },
  { date: iso(0), hourly: hours(0, 12, 22, 0) },
]);
const weekendLine = document.querySelector('#ca-suggestion .ca-line').textContent;
checks.suggestWeekend = weekendLine.includes('Sat 28 Nov') && !weekendLine.includes('Mon 30 Nov');

// The cog opens its own view: only day switches and Confirm, no plans or form.
a.feed(days);
listBtn.click(); // close the list so the header is back to its resting labels
const chip = () => document.querySelector('#ca-days .ca-day-toggle[data-date="' + iso(0) + '"]');
checks.headerIcons = !!document.querySelector('.ca-head-actions > #ca-edit-days') &&
  editBtn.getAttribute('aria-label') === 'Set ignore days' &&
  !!document.querySelector('.ca-head-actions > #ca-list-open') &&
  listBtn.getAttribute('aria-label') === 'See all activities';
editBtn.click();
checks.editOpens = a.view === 'days' && !daysView.hidden && plansView.hidden && listView.hidden &&
  editBtn.getAttribute('aria-expanded') === 'true' && !!chip();
checks.cogOn = editBtn.classList.contains('is-on') &&
  editBtn.getAttribute('aria-label') === 'Done editing days' &&
  !!document.querySelector('#ca-view-days #ca-confirm');
chip().click();
checks.toggleIgnore = a.dayState(iso(0)) === 'ignore' && chip().classList.contains('is-ignore') &&
  (localStorage.getItem('ca-days-v1') || '').includes(iso(0)) &&
  a.slotFor(days[0], ['sunny'], 2) === null;
chip().click();
checks.toggleBack = a.dayState(iso(0)) === '' && !!a.slotFor(days[0], ['sunny'], 2);

// Ignoring the whole week must not take the editor or the suggested card with it.
for (const d of days) a.setDayState(d.date, 'ignore');
checks.allIgnored = a.suggestion === null && !!chip() &&
  !!document.querySelector('#ca-suggestion .ca-item') &&
  document.querySelector('#ca-suggestion').textContent.includes('No weather like that');
for (const d of days) a.setDayState(d.date, '');

confirmBtn.click();
checks.confirmed = a.view === 'plans' && !plansView.hidden && daysView.hidden && listView.hidden &&
  editBtn.getAttribute('aria-label') === 'Set ignore days' && !editBtn.classList.contains('is-on');

// A breezy day puts the kite first, as on the weather tile.
a.feed([{ date: iso(0), hourly: hours(1, 25, 18, 10) }].concat(days.slice(1)));
checks.kite = !!a.suggestion && a.suggestion.name === 'Fly a kite' &&
  document.querySelector('#ca-suggestion').textContent.includes('Fly a kite');

for (const item of a.list.slice()) a.remove(item.id);
checks.removed = a.list.length === 0 && !document.querySelector('#ca-list .ca-row:not(.ca-preset)') &&
  document.querySelectorAll('#ca-list .ca-preset').length === 21;

const failed = Object.keys(checks).filter((k) => !checks[k]);
return JSON.stringify({
  pass: !failed.length,
  detail: failed.length ? failed.join(', ') + ' failed; line=' + line :
    'all-activities dropdown, paired plans, spacing, monthly repeats, one-off deadlines and day states all correct; ' + line,
});
