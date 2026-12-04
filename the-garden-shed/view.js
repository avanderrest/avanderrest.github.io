/* The Garden Shed: the screen. Three places along one lane, left to right: the garden, where
   the flowers grow; the shed, where they are made up; and the stall at the end of the lane,
   where people come and ask. Since 2026-12-04 they are one three.js scene (models.js builds
   it) and the camera glides between them. This file keeps the scene in step with the shop,
   turns clicks and drags on it into the shop's verbs, and draws what floats over it: the
   customer's words, the card by the vase, the sheets. The rules are in sim.js. */

import * as THREE from 'three';
import {
  POT_MAX, POT_PRICE, KIT, KIT_ORDER, STEM_DROOP, GROW_EVERY, DAY_SLOTS, TAGS, COLOURS, FLOWERS, VASES, VASE_ORDER, FOLK, WEATHER, ROUGH,
  markupOf, clamp, cap, NUMW, mid, listText, vkey, flowerOf, varName, bunchText, meaningOf,
  readBunch, fitFor, judge, orderChecks, regrowDays, potRipe, QUESTIONS, createShed,
} from './sim.js';
import {
  PLACE_BOX, AT, buildWorld, bake, proxy, boxProxy, arrangementProxy, makeArrangement, makeVase, makeStem, makePot, makePlant, makeCan, makePacket,
  makeReel, makeBucket, makePerson, makeRainButt, makeColdFrame, makeCoolShelf, makeLaneSign, makeHangingSign,
  textBoard, SEASON_GRASS, SEASON_HEDGE, VASE3, hashStr,
} from './models.js';
import { store } from '../lib/save.js';
import { expose } from '../lib/debug.js';

// ---------- constants ----------
// The shed was a cottage life sim until 2026-09-25, saved under -v2. That diary is a
// different game and is left where it is; the shop starts its own.
const save = store('the-garden-shed-v3');
const FOV = 36;
const GLIDE = 5.5;              // how quickly the camera settles on a new place (per second)
const DRAG_PX = 6;              // a press that travels less than this is a click
const SLOW_MS = 28, FAST_MS = 14;
const SKY = { sunny: '#bfe0f0', cloudy: '#c9d3d8', rain: '#a9b6bd', windy: '#c4dce6', heat: '#f3dcb0', frost: '#dfe8ee', fog: '#d6dcdc', storm: '#8d989f', sleet: '#c2ccd2' };

// ---------- helpers ----------
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (id) => document.getElementById(id);
const ink = (glyph) => `<i class="ink-plate">${glyph}</i>`;
// her painted stems, for the sheets and the badges (the scene builds its own flowers)
const ART = {};
for (const [f, fl] of Object.entries(FLOWERS)) for (const c of fl.colours) ART[vkey(f, c)] = `assets/flowers/${vkey(f, c)}.png`;
const pic = (k) => `<img class="spr" src="${ART[k]}" alt="">`;

// ---------- the shop and the screen ----------
let held = null;   // 'can' while the watering can is in hand
let nextAt = 0;    // when the next one comes up the lane (performance.now() time; not saved)
const shop = createShed({ saved: save.load(), on: onEvent });
const S = () => shop.S;
function onEvent(ev, d) {
  if (ev === 'changed') { save.save(shop.serialize()); render(); }
  else if (ev === 'redraw') render();
  else if (ev === 'toast') toast(d);
  else if (ev === 'soon') soon(d);
  else if (ev === 'go') goId(d);
  else if (ev === 'arrived') { nextAt = 0; toast(`${d.face} ${at('view-stall') ? 'Somebody at the counter.' : 'Somebody at the stall.'}`); }
}

// ---------- the diary and the corner of the screen ----------
function openDiary() {
  const days = [];
  for (const e of S().diary) {
    if (e.day) days.push({ label: e.day, w: e.w, lines: [] });
    else if (days.length) days[days.length - 1].lines.push(e.t);
  }
  let html = `<h2>The diary</h2>
    <p class="lead ink">At the shed. ${days.length ? `The last ${days.length === 1 ? 'day' : `${days.length} days`} of it.` : 'Nothing written down yet.'}</p>
    <div class="diary-book">`;
  for (let i = days.length - 1; i >= 0; i--) {
    const d = days[i];
    const w = WEATHER[d.w];
    html += `<section class="diary-day${i === days.length - 1 ? ' today' : ''}">
      <h3>${esc(d.label)}${w ? ` <span class="wx">${ink(w.icon)} ${esc(w.name.toLowerCase())}</span>` : ''}</h3>
      ${d.lines.length ? `<p>${d.lines.map(esc).join(' ')}</p>` : '<p class="quiet">A day where nothing much was written down.</p>'}
    </section>`;
  }
  html += '</div><div class="foot"><button class="primary" id="sheet-cancel">Close the book</button></div>';
  openSheet(html);
  $('sheet-cancel').addEventListener('click', closeSheet);
}
const LOG_MAX = 4;
function logLine(text, cls) {
  const el = $('log');
  const line = document.createElement('div');
  line.className = `log-line ${cls || ''}`;
  line.textContent = text;
  el.appendChild(line);
  while (el.children.length > LOG_MAX) el.firstChild.remove();
  setTimeout(() => {
    line.classList.add('out');
    setTimeout(() => line.remove(), 500);
  }, cls === 'day' ? 9000 : 7000);
}
function toast(msg) { logLine(msg, 'toast'); }

// ---------- the pots ----------
function takeCan() {
  held = held === 'can' ? null : 'can';
  render();
  if (held) toast('Got the can. Click a pot.');
}
function potClick(i) {
  if (held === 'can') { shop.waterPot(i); return; }
  const p = S().pots[i];
  if (!p.crop) { openSowSheet(i); return; }
  if (potRipe(p)) { shop.cutPot(i); return; }
  openPotSheet(i);
}
function sowPot(i, k) { if (shop.sowPot(i, k)) closeSheet(); }
function openSowSheet(i) {
  let html = '<h2>An empty pot</h2><p>Anything grows in these, in any season, but only from seed you have. Seed comes from the catalogue, and now and then off your own plants when you cut them.</p>';
  if (!S().packets.length) html += '<p class="ink">No packets in the tray. The seed catalogue is up in the corner.</p>';
  html += '<div class="options">';
  for (const p of S().packets) {
    const f = FLOWERS[flowerOf(p.k)];
    html += `<button class="opt seed" data-sow="${p.k}">
      <span class="icon">${pic(p.k)}</span>
      <span><span class="t">${esc(varName(p.k))}${p.n > 1 ? ` <span class="tiny-tag">×${p.n}</span>` : ''}</span><br><span class="d">${esc(meaningOf(p.k))} · ${f.days} spells to the first cut, then every ${regrowDays(p.k)} · ${f.yield[0]}–${f.yield[1]} stems</span></span>
      <span class="r good">sow</span></button>`;
  }
  html += '</div><div class="foot"><button id="sheet-shop">Seed catalogue</button><button class="primary" id="sheet-cancel">Never mind</button></div>';
  openSheet(html);
  $('sheet').querySelectorAll('[data-sow]').forEach((b) => b.addEventListener('click', () => sowPot(i, b.dataset.sow)));
  $('sheet-cancel').addEventListener('click', closeSheet);
  $('sheet-shop').addEventListener('click', openCatalogue);
}
function openPotSheet(i) {
  const p = S().pots[i];
  const f = FLOWERS[flowerOf(p.crop)];
  const left = f.days - p.progress;
  const growth = p.wilted
    ? 'Wilted and sulking. Water it and it will come back, a day behind.'
    : `Growing. ${left} more spell${left === 1 ? '' : 's'} until ${p.picks ? 'the next cut' : 'the first cut'}. A spell passes every ${NUMW[GROW_EVERY]} customers, or the same time with the stall closed.`;
  const water = p.dry === 0 ? 'Watered today.' : p.dry === 1 ? 'Fine for now. Water it tomorrow.' : 'Thirsty. It will wilt soon without a drink.';
  openSheet(`<h2>${pic(p.crop)} ${esc(varName(p.crop))}</h2>
    <p class="ink">${growth}</p><p>${water} Pick up the watering can and click the pot to water it.</p>
    <div class="foot"><button id="pot-pull">Pull it out</button><button class="primary" id="sheet-cancel">Leave it</button></div>`);
  $('sheet-cancel').addEventListener('click', closeSheet);
  $('pot-pull').addEventListener('click', () => { closeSheet(); shop.pullPot(i); });
}
const stageOf = (p) => {
  if (!p.crop) return -1;
  if (potRipe(p)) return 3;
  const frac = p.progress / FLOWERS[flowerOf(p.crop)].days;
  return frac >= 0.66 ? 2 : frac >= 0.33 ? 1 : 0;
};
function potTitle(p) {
  if (!p.crop) return 'An empty pot. Click to sow something.';
  const name = varName(p.crop), left = FLOWERS[flowerOf(p.crop)].days - p.progress;
  const wet = p.dry === 0 ? 'watered' : p.dry === 1 ? 'fine' : p.dry === 2 ? 'thirsty' : 'parched';
  return p.wilted ? `${name}, wilted. Water it.` : potRipe(p) ? `${name}, in flower. Click to cut.` : `${name}, ${left} more spell${left === 1 ? '' : 's'} of growing. Soil ${wet}.`;
}
function potState(p) {
  if (!p.crop) return ['sow', 'empty'];
  if (p.wilted) return ['wilted', 'bad'];
  if (potRipe(p)) return ['cut me', 'ripe'];
  if (p.dry >= 2) return ['thirsty', 'dry'];
  const left = FLOWERS[flowerOf(p.crop)].days - p.progress;
  return ['●'.repeat(Math.floor(p.progress)) + '○'.repeat(Math.ceil(left)), ''];
}

// ---------- the three places ----------
// The garden, the shed and the stall, left to right, with an arrow at either edge of the
// screen. You start in the shed, between the two.
const PLACES = [['view-garden', 'The garden'], ['view-sill', 'The shed'], ['view-stall', 'The stall']];
let place = 1;
function goTo(i) {
  i = clamp(i, 0, PLACES.length - 1);
  if (i === place) return;
  place = i;
  pan = 0;
  if (held === 'can' && PLACES[i][0] !== 'view-garden') held = null; // the can stays outside
  aimCamera();
  render();
}
const goId = (id) => goTo(PLACES.findIndex(([v]) => v === id));
const at = (id) => PLACES[place][0] === id;

// An arrow says where it goes, and carries a badge when something there wants you:
// somebody waiting at the stall, or pots to cut or water in the garden.
function renderNav() {
  const st = S();
  const waiting = !!(st.shop.cust && !st.shop.cust.accepted);
  const garden = st.pots.some((p) => potRipe(p) || (p.crop && (p.wilted || p.dry >= 2)));
  const ripe = st.pots.find(potRipe);
  const gardenIco = ripe ? `<img src="${ART[ripe.crop]}" alt="">` : garden ? '💧' : '';
  for (const [side, to] of [['left', place - 1], ['right', place + 1]]) {
    const b = $(`nav-${side}`);
    const there = PLACES[to];
    b.classList.toggle('hidden', !there);
    if (!there) continue;
    $(`nav-${side}-lb`).textContent = there[1];
    b.title = `${there[1]} (${side === 'left' ? '←' : '→'})`;
    b.classList.toggle('badged', side === 'right' ? waiting : garden);
    const badge = b.querySelector('.na-badge');
    const ico = side === 'left' ? gardenIco : '';
    if (badge.dataset.ico !== ico) { badge.dataset.ico = ico; badge.innerHTML = ico; }
    badge.classList.toggle('ico', !!ico);
  }
  const who = $('nav-right-who');
  const face = waiting && place < 2 ? st.shop.cust.face : '';
  if (who.dataset.face !== face) {
    who.dataset.face = face;
    who.innerHTML = face ? `<span class="nw-face">${face}</span><span class="nw-t">at the stall</span>` : '';
    who.classList.toggle('on', !!face);
  }
}

// ---------- the lane ----------
// The stall is always open. People come up the lane on their own time, one at a time, and
// a customer stands at the counter until you have seen to them. The gap is the shop's to
// decide (gapMs); the clock is wall time, so it lives here.
function soon(ms) {
  const due = performance.now() + (ms == null ? shop.gapMs() : ms);
  nextAt = nextAt && nextAt > performance.now() ? Math.min(nextAt, due) : due;
}
setInterval(() => {
  const st = S();
  if (!st || document.hidden) return;
  if (!st.shop.paused && (st.shop.cust || st.shop.last)) return;
  if (!$('overlay').classList.contains('hidden')) return;
  if (!nextAt) { soon(); return; }
  if (performance.now() < nextAt) return;
  nextAt = 0;
  if (st.shop.paused) shop.idleSlot();
  else shop.nextCustomer();
}, 1000);

// ---------- at the counter ----------
// Somebody comes up to the stall and says what they want, in a speech bubble by their head,
// a few letters at a time. Each answer to a question is another page of the conversation.
let dlgKey = null;
let typing = null;
const PEOPLE_ART = {
  Ada: 'ada', Tomas: 'tomas', Wren: 'wren', Harold: 'harold', Ines: 'ines', Poppy: 'poppy',
  'A man in a wet coat': 'wet-coat', 'A woman with a bicycle': 'bicycle', 'A student, out of breath': 'student',
  'An old man with a stick': 'old-man', 'The cook from the pub': 'cook', 'A woman in a green headscarf': 'headscarf',
  'A lad from the farm': 'farm-lad', 'A lady in a good hat': 'good-hat', 'A van driver, engine running': 'van-driver',
  'A nervous young man': 'nervous', 'The schoolteacher': 'schoolteacher', "Somebody's grandad": 'grandad',
};
function finishTyping() { $('dialog').querySelector('.dlg-typed') && $('dialog').click(); }
function renderDialog() {
  const el = $('dialog');
  const st = S();
  const last = st.shop.last;
  const c = st.shop.cust;
  const conv = last || c;
  el.classList.toggle('hidden', !conv);
  if (!conv) { dlgKey = null; clearInterval(typing); return; }
  const pages = last ? last.pages : shop.pagesOf(c);
  const i = clamp(conv.page || 0, 0, pages.length - 1);
  const pg = pages[i];
  const atEnd = i === pages.length - 1;
  const state = last ? 'r' : c.accepted ? 'w' : 'a';
  const key = `${state}-${conv.id}-${i}-${pages.length}-${last ? '' : (c.qs || []).join(',')}`;
  if (key === dlgKey) return;
  dlgKey = key;

  const reg = !last && c.regular ? FOLK.find((f) => f.id === c.regular) : null;
  let extra = '';
  let choices = [];
  if (last && pg.result) {
    extra = `<div class="dlg-result"><img class="dlg-vase" src="${snapshot(last.vid, last.stems, last.ribbon)}" alt="">
      <span><span class="stars" aria-label="${last.stars} of 3 stars">${'★'.repeat(last.stars)}<span class="off">${'★'.repeat(3 - last.stars)}</span></span>
      <span class="paid">🪙 ${last.pay}${last.tip ? ` and ${last.tip} in the tip jar` : ''}</span>
      ${last.hint ? `<span class="dlg-hint">${esc(last.hint)}</span>` : ''}</span></div>`;
  }
  if (last) {
    choices = [['dlg-done', 'Thank you', 'primary']];
  } else {
    const open = c.qs.filter((q) => !c.asked.includes(q));
    choices = open.map((q) => [`dlg-q-${q}`, QUESTIONS[q], 'ask']);
    choices.push(...(c.browse
      ? [['dlg-no', 'Sorry, not that one', ''], ['dlg-sell', 'Yes, it\'s yours', 'primary']]
      : c.accepted
        ? [['dlg-no', 'Say you can\'t', ''], ['dlg-go', 'To the shed →', 'primary']]
        : [['dlg-no', 'Sorry, not today', ''], ['dlg-yes', 'I\'ll make that', 'primary']]));
  }
  const nav = pages.length > 1
    ? `<div class="dlg-nav"><button class="dlg-arrow" id="dlg-prev" ${i ? '' : 'disabled'} title="Back">‹</button><span class="dlg-page">${i + 1} / ${pages.length}</span><button class="dlg-arrow" id="dlg-fwd" ${atEnd ? 'disabled' : ''} title="On">›</button></div>`
    : '';
  const portrait = PEOPLE_ART[conv.who] ? `<img class="dlg-face" src="assets/people/${PEOPLE_ART[conv.who]}.png" alt="">` : `<span class="dlg-face emo">${conv.face || ''}</span>`;
  el.innerHTML = `<div class="dlg-name">${portrait}${esc(conv.who)}</div>${nav}
    ${reg && i === 0 && !last ? `<p class="dlg-lead">${esc(reg.hi)}${st.folk[reg.id].visits ? '' : ' First time in the shop.'}</p>` : ''}
    ${pg.q ? `<p class="dlg-you">You: ${esc(pg.q)}</p>` : ''}
    <p class="dlg-text"><span class="dlg-typed"></span></p>
    <div class="dlg-after">${extra}<div class="dlg-choices">${choices.map(([id, t, cls]) => `<button id="${id}"${cls ? ` class="${cls}"` : ''}>${esc(t)}</button>`).join('')}</div></div>`;

  const text = `"${pg.text}"`;
  const out = el.querySelector('.dlg-typed');
  const seen = conv.seen || (conv.seen = []);
  const finish = () => {
    clearInterval(typing);
    typing = null;
    out.textContent = text;
    el.classList.add('said');
    if (!seen.includes(i)) seen.push(i);
  };
  el.classList.remove('said');
  clearInterval(typing);
  let n = 0;
  if (seen.includes(i) || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) finish();
  else typing = setInterval(() => { n += 2; out.textContent = text.slice(0, n); if (n >= text.length) finish(); }, 28);
  el.onclick = (e) => { if (!e.target.closest('button')) finish(); };
  $('dlg-prev')?.addEventListener('click', (e) => { e.stopPropagation(); shop.turnPage(-1); });
  $('dlg-fwd')?.addEventListener('click', (e) => { e.stopPropagation(); shop.turnPage(1); });
  for (const q of Object.keys(QUESTIONS)) $(`dlg-q-${q}`)?.addEventListener('click', () => shop.askQ(q));
  $('dlg-yes')?.addEventListener('click', () => shop.acceptOrder());
  $('dlg-sell')?.addEventListener('click', () => shop.giveMade(c.browse));
  $('dlg-no')?.addEventListener('click', () => shop.declineOrder());
  $('dlg-go')?.addEventListener('click', () => goId('view-sill'));
  $('dlg-done')?.addEventListener('click', () => shop.nextPlease());
}

// What the bunch says, as bars: the three loudest things in it.
function readoutHtml(stems, ribbon) {
  const w = readBunch(stems, ribbon);
  const total = Object.values(w).reduce((a, b) => a + b, 0);
  const top = Object.entries(w).sort((a, b) => b[1] - a[1]).slice(0, 3);
  if (!top.length) return '';
  return `<div class="says"><span class="says-t">It says</span>${top.map(([t, n]) =>
    `<span class="says-row"><span class="says-nm">${esc(TAGS[t])}</span><span class="says-bar"><i style="width:${Math.round((n / total) * 100)}%"></i></span></span>`).join('')}</div>`;
}
// The card by the vase on the bench: which vase, what is in it, the ribbon, what all of
// that says so far, and its price.
function renderBenchCard() {
  const card = $('bench-card');
  const st = S();
  const b = st.bench;
  const o = st.shop.cust && st.shop.cust.accepted ? st.shop.cust : null;
  card.classList.toggle('hidden', !b);
  $('bench-hint').classList.toggle('hidden', !!b);
  const ready = !!(b && o && b.stems.length && judge(o, b.stems, b.vase, false, b.ribbon).stars >= 2);
  $('bench-ready').classList.toggle('hidden', !ready);
  if (!b) { card.dataset.key = ''; return; }
  const v = VASES[b.vase];
  const inIt = b.stems.length
    ? `${esc(cap(bunchText(b.stems)))}${b.ribbon ? `, tied with ${/^[aeiou]/.test(b.ribbon) ? 'an' : 'a'} ${b.ribbon} ribbon` : ''}.`
    : `Empty. Drag flowers in off the shelves${b.ribbon ? `; ${b.ribbon} ribbon tied on` : ''}.`;
  const mk = markupOf(b.markup || st.markup);
  card.innerHTML = `<span class="bs-t">${esc(v.name)} <span class="bs-n">${b.stems.length} of ${NUMW[v.holds]}</span></span>
    <span class="bs-in">${inIt}</span>${readoutHtml(b.stems, b.ribbon)}
    <span class="bs-price">Price <button class="mk-arrow" id="mk-down" title="Cheaper">‹</button><b>${esc(mk.name)}</b><button class="mk-arrow" id="mk-up" title="Dearer">›</button>
      <span class="bs-est">${b.stems.length ? `about 🪙 ${shop.priceOf({ vid: b.vase, stems: b.stems, ribbon: b.ribbon, markup: b.markup })}` : ''}${b.markup ? '' : ' · as the board'}</span></span>
    <span class="bs-btns"><button class="bench-back" id="bench-back" title="Put the vase back on the shelf">↩ Shelf</button>
    <button class="bench-give primary" id="bench-give" ${b.stems.length ? '' : 'disabled'}>${o ? 'Take it out to them' : 'Put it out on the stall'}</button></span>`;
  $('bench-back').addEventListener('click', (e) => { e.stopPropagation(); shop.vaseUp(); });
  $('mk-down').addEventListener('click', (e) => { e.stopPropagation(); shop.benchMarkup(-1); });
  $('mk-up').addEventListener('click', (e) => { e.stopPropagation(); shop.benchMarkup(1); });
  $('bench-give').addEventListener('click', (e) => { e.stopPropagation(); shop.handOver(); });
}

// ---------- the seed catalogue ----------
function openCatalogue() {
  const st = S();
  const can = (n) => st.coins >= n;
  let html = `<h2>The seed catalogue</h2><p class="lead ink">Posted on a Thursday, here by Friday, and today since you asked nicely. There is 🪙 ${st.coins} in the tin.</p>
    <h3>Seed</h3><div class="options">`;
  for (const f of Object.keys(FLOWERS)) {
    const fl = FLOWERS[f];
    if (!st.flags.catalogue.includes(f)) {
      html += '<div class="opt unknown"><span class="icon">📜</span><span><span class="t">Something new</span><br><span class="d">The merchant carries more for a shop people talk about.</span></span><span class="r">?</span></div>';
      continue;
    }
    for (const c of fl.colours) {
      const k = vkey(f, c);
      const pk = shop.packetFor(k);
      html += `<button class="opt seed" data-buy-seed="${k}" ${can(fl.seed) ? '' : 'disabled'}>
        <span class="icon">${pic(k)}</span>
        <span><span class="t">${esc(varName(k))}${pk ? ` <span class="tiny-tag">×${pk.n} in the tray</span>` : ''}</span><br><span class="d">${esc(meaningOf(k))} · ${fl.days} spells to flower</span></span>
        <span class="r ${can(fl.seed) ? 'good' : ''}">🪙 ${fl.seed}</span></button>`;
    }
  }
  html += '</div>';
  if (st.pots.length < POT_MAX) {
    html += `<h3>The shed</h3><div class="options"><button class="opt" data-buy-pot="1" ${can(POT_PRICE) ? '' : 'disabled'}>
      <span class="icon">🪴</span><span><span class="t">Another pot on the staging</span><br><span class="d">${st.pots.length} of ${POT_MAX}. More pots, more stems.</span></span>
      <span class="r ${can(POT_PRICE) ? 'good' : ''}">🪙 ${POT_PRICE}</span></button></div>`;
  }
  html += '<h3>For the shed</h3><div class="options">';
  for (const id of KIT_ORDER) {
    const k = KIT[id];
    const have = !!(st.kit && st.kit[id]);
    html += have
      ? `<div class="opt owned"><span class="icon">${k.icon}</span><span><span class="t">${esc(k.name)}</span><br><span class="d">${esc(k.d)}</span></span><span class="r good">✓</span></div>`
      : `<button class="opt" data-buy-kit="${id}" ${can(k.price) ? '' : 'disabled'}>
      <span class="icon">${k.icon}</span><span><span class="t">${esc(k.name)}</span><br><span class="d">${esc(k.d)}</span></span>
      <span class="r ${can(k.price) ? 'good' : ''}">🪙 ${k.price}</span></button>`;
  }
  html += '</div>';
  html += '<div class="foot"><button class="primary" id="sheet-cancel">Close the catalogue</button></div>';
  openSheet(html);
  const sh = $('sheet');
  sh.querySelectorAll('[data-buy-seed]').forEach((b) => b.addEventListener('click', () => { shop.buySeed(b.dataset.buySeed); openCatalogue(); }));
  sh.querySelectorAll('[data-buy-pot]').forEach((b) => b.addEventListener('click', () => { shop.buyPot(); openCatalogue(); }));
  sh.querySelectorAll('[data-buy-kit]').forEach((b) => b.addEventListener('click', () => { shop.buyKit(b.dataset.buyKit); openCatalogue(); }));
  $('sheet-cancel').addEventListener('click', closeSheet);
}

// ---------- the language of flowers ----------
function openBook() {
  let html = `<h2>The Language of Flowers</h2>
    <p class="lead ink">Every flower says one thing, and its colour says something quieter underneath: the flower counts twice what its colour does.</p>
    <h3>Colours</h3><div class="book-colours">${Object.values(COLOURS).map((c) =>
      `<span class="book-col"><i style="background:${c.m}"></i>${cap(c.name)} · ${esc(TAGS[c.tag].toLowerCase())}</span>`).join('')}</div>
    <h3>Flowers</h3><div class="options">`;
  for (const f of Object.keys(FLOWERS)) {
    const fl = FLOWERS[f];
    const open = S().flags.catalogue.includes(f);
    html += `<div class="opt book${open ? '' : ' unknown'}"><span class="icon">${open ? pic(vkey(f, fl.colours[0])) : '📜'}</span>
      <span><span class="t">${open ? esc(fl.name) : 'A page not yet read'}</span><br><span class="d">${open ? `<b>${esc(TAGS[fl.tag])}.</b> ${esc(fl.says)} Comes in ${listText(fl.colours)}.` : 'The seed merchant does not carry it yet.'}</span></span><span class="r"></span></div>`;
  }
  html += `</div><p>Close cousins count for half: cheer sits near celebration and friendship, sympathy near remembrance and calm. Some things fight: nobody wants celebration at a funeral.</p>
    <div class="foot"><button class="primary" id="sheet-cancel">Close the book</button></div>`;
  openSheet(html);
  $('sheet-cancel').addEventListener('click', closeSheet);
}

// ---------- sheets ----------
function openSheet(html) {
  $('sheet').innerHTML = html;
  $('overlay').classList.remove('hidden');
}
function closeSheet() {
  $('overlay').classList.add('hidden');
  $('sheet').innerHTML = '';
}
function newShop() {
  shop.newShop();
  held = null;
  nextAt = 0;
  save.save(shop.serialize());
  goTo(1);
  render();
  toast('The stall is closed for now. Open it from the top bar, or the sign at the stall, when you are ready.');
}
function openHelp() {
  openSheet(`<h2>How to play</h2>
    <p class="lead ink">Grow flowers, and sell them to people who want to say something with them.</p>
    <h3>Getting about</h3>
    <ul>
      <li>Three places along the lane, left to right: <strong>the garden, the shed and the stall</strong>. The arrows at the edges of the screen (or ← and →) go between them, and light up when something over there wants you. The shed door goes out to the garden too. On a narrow screen, drag the scenery sideways to look along it.</li>
    </ul>
    <h3>The garden</h3>
    <ul>
      <li>The garden keeps customer time: a <strong>growing spell</strong> passes every ${NUMW[GROW_EVERY]} customers, and every time somebody would have come while the stall is closed. ${NUMW[DAY_SLOTS]} customers make a day. Each spell, watered pots grow a step and every pot dries a step. <strong>Pick up the can and click a pot</strong> to water it; left dry, a plant wilts, then dies. Heatwaves dry them twice as fast.</li>
      <li><strong>Click a pot in flower to cut it.</strong> The stems go on the shelves in the shed, and the plant grows back from half-way. Stems keep a few days, droop, then go on the compost.</li>
      <li>Sow an empty pot from a seed packet in the tray. Packets come from the <strong>catalogue</strong> (top right), and sometimes off your own plants.</li>
    </ul>
    <h3>The stall and the shed</h3>
    <ul>
      <li>The stall is always open. Customers come up the lane one at a time, say what they want, and wait while you work. A bare stall gets passed by; put something out and they stop sooner. If you are elsewhere when someone arrives, their face pops up by the arrow.</li>
      <li>Take the order and you go through to the shed. <strong>Drag a vase off the shelf onto the table</strong>, then drag flowers off the shelves into it, and a ribbon if you like. Drag a stem out to take it back. (Clicking does the same.) Forgotten what they asked for? The stall is one arrow away, and they will tell you again.</li>
      <li><strong>You don't need an order to make something.</strong> Fill a vase and <em>Put it out on the stall</em>. Passers-by may ask to buy one as it stands, and you can drag one (or click it) to whoever is at the counter. Up to four at once, and they go over in a few days like cut stems do.</li>
      <li><strong>Every flower says one thing, and its colour something quieter</strong>: a flower counts twice what its colour does, and a ribbon counts like a colour. The Language of Flowers on the table has them all.</li>
      <li>Stars: up to two for saying the right thing, one more for a proper bunch (a full vase, or more than one kind). Anything they said it had to have, or had to not, keeps you to one star if you miss it. A size they asked for, or tired stems, cost a star.</li>
      <li>More stars, more people talk: more customers a day, and new seed in the catalogue.</li>
    </ul>
    <h3>Money and satisfaction</h3>
    <ul>
      <li>The <strong>price board</strong> on the counter sets what you charge, from Cheap to Daylight robbery; the card by the vase on the table can price one arrangement differently. Dear prices fetch more but please people less, and someone browsing may walk off.</li>
      <li><strong>Satisfaction</strong>, up in the bar, is how pleased the lane is with you: good bunches and fair prices raise it. The higher it is, the more often people come, the more particular they are, and the more a job pays.</li>
      <li>The <strong>Stall open</strong> button in the bar (or the sign hung at the stall) closes the stall for a while, if you just want to make things up. Nobody new comes until you open again.</li>
      <li>A bunch sells for its stems and its vase, more for more stars, and a happy customer tips. Spend it on seed and more pots. Vases never run out; flowers do.</li>
    </ul>
    <div class="foot"><button id="help-reset">Start again</button><button class="primary" id="sheet-cancel">Back</button></div>`);
  $('sheet-cancel').addEventListener('click', closeSheet);
  $('help-reset').addEventListener('click', startOver);
}
function startOver() {
  if (!confirm('Start a new shop? This one, and everything in it, will be thrown away.')) return;
  save.clear();
  closeSheet();
  newShop();
}

// =====================================================================================
// ---------- the scene ----------
// =====================================================================================
const canvas = $('scene');
let renderer = null;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch (e) { $('oops').hidden = false; }
if (renderer) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
}
const scene = new THREE.Scene();
scene.background = new THREE.Color(SKY.sunny);
scene.fog = new THREE.Fog(SKY.sunny, 1400, 4200);
const camera = new THREE.PerspectiveCamera(FOV, 1, 10, 8000);
const sun = new THREE.DirectionalLight('#fff4e0', 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.6;
sun.shadow.camera.near = 10; sun.shadow.camera.far = 2400;
scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight('#dfeef5', '#6a7a4a', 1.5);
scene.add(hemi);
// the shed's own warm light, so its back is not lost in the roof's shadow
const shedLamp = new THREE.PointLight('#ffd9a0', 260, 520, 1);
shedLamp.position.set(0, 215, 10);
scene.add(shedLamp);
const world = buildWorld();
scene.add(world.root);

// the parts the shop moves: rebuilt whenever what they show changes (see sync)
const dyn = {};
for (const k of ['pots', 'packets', 'can', 'vases', 'reels', 'buckets', 'bench', 'made', 'customer', 'stall', 'kit', 'door', 'book']) {
  dyn[k] = new THREE.Group(); dyn[k].name = k; scene.add(dyn[k]);
}
const sigs = {};
const clear = (g) => { while (g.children.length) g.remove(g.children[0]); };
let shadowDirty = true;
let fontsReady = false;
document.fonts?.ready.then(() => { fontsReady = true; sigs.stall = null; sigs.kit = null; render(); });

// The weather: rain or sleet as falling streaks, in a box round wherever you are; fog thickens.
const RAIN_N = 900;
const rainGeo = new THREE.BufferGeometry();
rainGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RAIN_N * 6), 3));
const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: '#dfe8f0', transparent: true, opacity: 0.55 }));
rain.frustumCulled = false; rain.visible = false;
scene.add(rain);
const drops = Array.from({ length: RAIN_N }, (_, i) => ({ x: Math.random(), y: Math.random(), z: Math.random(), s: 0.7 + (i % 5) * 0.08 }));

function syncWeather() {
  const st = S(), w = st.weather, season = shop.seasonName();
  const sky = new THREE.Color(SKY[w] || SKY.sunny);
  if (season === 'Winter') sky.lerp(new THREE.Color('#dfe6ea'), 0.3);
  // the day goes by with the customers: the light warms towards evening
  const t = (st.daySlots || 0) / DAY_SLOTS;
  sky.lerp(new THREE.Color('#f2c9a0'), Math.max(0, t - 0.6) * 0.8);
  scene.background = sky; scene.fog.color = sky;
  scene.fog.near = w === 'fog' ? 300 : 1400; scene.fog.far = w === 'fog' ? 1600 : 4200;
  const dim = ROUGH.includes(w) || w === 'fog' || w === 'cloudy';
  sun.intensity = dim ? 1.3 : w === 'heat' ? 3.2 : 2.6;
  sun.color.set(w === 'heat' ? '#ffe2b8' : t > 0.66 ? '#ffd6a8' : '#fff4e0');
  hemi.intensity = dim ? 1.9 : 1.5;
  const grass = new THREE.Color(SEASON_GRASS[season]);
  if (w === 'frost' || w === 'sleet') grass.lerp(new THREE.Color('#eef2f2'), 0.45);
  world.grass.color.copy(grass);
  world.hedgeMat.color.set(SEASON_HEDGE[season]);
  rain.visible = ['rain', 'storm', 'sleet'].includes(w);
  rain.material.color.set(w === 'sleet' ? '#ffffff' : '#dfe8f0');
  rain.material.opacity = w === 'storm' ? 0.7 : 0.5;
  // the sun crosses the sky as the day's customers go by
  const a = 0.15 + t * 0.7;
  sunDir.set(Math.cos(a * Math.PI) * -0.8, 0.55 + Math.sin(a * Math.PI) * 0.5, 0.55).normalize();
  shadowDirty = true;
}
const sunDir = new THREE.Vector3(-0.5, 0.9, 0.55).normalize();

// ---------- building the parts that change ----------
let building = null;
function rebuild(name, sig, build) {
  if (sigs[name] === sig) return;
  sigs[name] = sig;
  clear(dyn[name]);
  for (const [id, L] of labels) if (L.group === name) { L.el.remove(); labels.delete(id); }
  building = name;
  build(dyn[name]);
  building = null;
  shadowDirty = true;
}
function syncScene() {
  const st = S();
  // the pots on the staging, each with what is growing in it
  rebuild('pots', JSON.stringify([st.pots, !!st.kit.deeppots]), (g) => {
    st.pots.forEach((p, i) => {
      const pg = new THREE.Group();
      const pot = makePot(st.kit.deeppots);
      pg.add(pot);
      const top = st.kit.deeppots ? 15.8 : 12.8;
      const soil = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.2, 0.8, 18), new THREE.MeshLambertMaterial({ color: p.dry === 0 ? '#3e2a1a' : p.dry === 1 ? '#5a4028' : '#8a6a48' }));
      soil.position.y = top; soil.receiveShadow = true; pg.add(soil);
      const stage = stageOf(p);
      if (stage >= 0) { const plant = makePlant(p.crop, stage, p.wilted, i); plant.position.y = top; pg.add(plant); }
      proxy(pg, { t: 'pot', i }, { pad: 3 });
      pg.position.copy(AT.pot(i));
      pg.userData.base = pg.position.clone();
      pg.userData.ripe = potRipe(p);
      g.add(pg);
      label(`pot-${i}`, pg, new THREE.Vector3(0, -4, 10), potState(p), 0);
    });
  });
  // the seed packets, in the tray
  rebuild('packets', JSON.stringify(st.packets.map((p) => [p.k, p.n])), (g) => {
    const show = st.packets.slice(0, 12);
    show.forEach((p, i) => {
      const pk = makePacket(p.k);
      proxy(pk, { t: 'packet', i }, { pad: 1 });
      pk.position.copy(AT.packet(i)); pk.rotation.y = ((hashStr(p.k) % 7) - 3) * 0.04;
      g.add(pk);
      if (p.n > 1) label(`packet-${i}`, pk, new THREE.Vector3(4, 17, 0), [`×${p.n}`, 'count'], 0);
    });
    if (st.packets.length > show.length) label('packets-more', g, new THREE.Vector3(-820, 40, 52), [`+${st.packets.length - show.length} more`, 'more'], 0);
  });
  // the can: on the grass, or in your hand
  rebuild('can', held || '', (g) => {
    const can = makeCan();
    proxy(can, { t: 'can' }, { pad: 2 });
    can.position.copy(AT.can); can.rotation.y = -0.5;
    can.userData.base = can.position.clone();
    g.add(can);
  });
  // the vases on the shelf (never run out), and the ribbon reels over them
  rebuild('vases', 'v', (g) => {
    VASE_ORDER.forEach((vid, i) => {
      const v = makeVase(vid);
      proxy(v, { t: 'vase', vid }, { pad: 2 });
      v.scale.setScalar(1.2);
      v.position.copy(AT.vase(i)); v.userData.base = v.position.clone();
      g.add(v);
    });
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(124, 50, 30), new THREE.MeshBasicMaterial({ visible: false }));
    shelf.position.set(-112, 140, -112); shelf.userData.drop = 'shelf';
    g.add(shelf);
  });
  rebuild('reels', st.bench ? st.bench.ribbon || '-' : '', (g) => {
    Object.keys(COLOURS).forEach((c, i) => {
      const r = makeReel(c);
      proxy(r, { t: 'reel', c }, { pad: 1.5 });
      r.scale.setScalar(1.6);
      r.position.copy(AT.reel(i));
      if (st.bench && st.bench.ribbon === c) r.position.y += 3;
      r.userData.base = r.position.clone();
      g.add(r);
    });
  });
  // the cut flowers, a bucket to a kind, on the shelves right of the window
  const keys = shop.bucketKeys().slice(0, 10);
  rebuild('buckets', JSON.stringify(keys.map((k) => [k, shop.stockLeft(k), shop.tiredIn(k)])), (g) => {
    keys.forEach((k, i) => {
      const n = shop.stockLeft(k), tired = shop.tiredIn(k);
      const b = makeBucket(k, n, tired);
      bake(b);
      boxProxy(b, { t: 'bucket', k }, [18, 50, 18], [0, 24, 0]);
      b.position.copy(AT.bucket(i)); b.userData.base = b.position.clone();
      g.add(b);
      label(`bucket-${i}`, b, new THREE.Vector3(6, 4, 8), [String(n), n ? (tired ? 'count tired' : 'count') : 'count spent'], 1);
    });
    if (shop.bucketKeys().length > 10) label('buckets-more', g, new THREE.Vector3(176, 96, -96), [`+${shop.bucketKeys().length - 10} more`, 'more'], 1);
    if (!shop.bucketKeys().length) label('buckets-none', g, new THREE.Vector3(176, 135, -100), ['Nothing cut yet', 'more'], 1);
  });
  // the vase on the bench, and the mat it stands on
  const b = st.bench;
  rebuild('bench', JSON.stringify(b ? [b.vase, b.stems, b.ribbon, st.bucket.length] : null), (g) => {
    const mat = new THREE.Mesh(new THREE.BoxGeometry(84, 14, 56), new THREE.MeshBasicMaterial({ visible: false }));
    mat.position.copy(AT.bench).add(new THREE.Vector3(0, 6, 0)); mat.userData.drop = 'bench'; mat.userData.hit = { t: 'mat' };
    g.add(mat);
    if (!b) return;
    const a = makeArrangement(b.vase, b.stems, b.ribbon, { pick: true });
    a.scale.setScalar(1.3);
    arrangementProxy(a, b.vase, { t: 'benchvase' }, { drop: 'vase', vaseOnly: true });
    a.position.copy(AT.bench);
    g.add(a);
  });
  // the book, and the door out to the garden
  rebuild('book', 'b', (g) => {
    const bk = new THREE.Group();
    const cover = new THREE.Mesh(new THREE.BoxGeometry(34, 1.6, 24), new THREE.MeshLambertMaterial({ color: '#7b3526' }));
    const pages = new THREE.Mesh(new THREE.BoxGeometry(31, 1.6, 22), new THREE.MeshLambertMaterial({ color: '#f4ead2' }));
    pages.position.y = 1.4;
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.4, 21), new THREE.MeshLambertMaterial({ color: '#c9a23a' }));
    spine.position.y = 2.3;
    const flower = makeStem('rose-red'); flower.scale.setScalar(0.32); flower.rotation.set(-Math.PI / 2, 0, -0.6); flower.position.set(-6, 2.4, 6);
    bk.add(cover, pages, spine, flower);
    for (const m of [cover, pages, spine]) { m.castShadow = true; m.receiveShadow = true; }
    proxy(bk, { t: 'book' }, { pad: 3 });
    bk.position.copy(AT.book); bk.rotation.y = 0.3; bk.userData.base = bk.position.clone();
    g.add(bk);
    const door = new THREE.Mesh(new THREE.BoxGeometry(74, 196, 12), new THREE.MeshBasicMaterial({ visible: false }));
    door.position.copy(AT.door); door.userData.hit = { t: 'door' };
    g.add(door);
    label('door', door, new THREE.Vector3(0, 70, 8), ['the garden', 'door'], 1);
  });
  // arrangements set aside, on the counter at the stall, each with its price
  rebuild('made', JSON.stringify(st.made.map((m) => [m.id, m.vid, m.stems, m.ribbon, m.age >= STEM_DROOP, shop.priceOf(m), !!m.markup])), (g) => {
    st.made.forEach((m, i) => {
      const a = makeArrangement(m.vid, m.stems, m.ribbon, { droop: m.age >= STEM_DROOP });
      a.scale.setScalar(0.78);
      arrangementProxy(a, m.vid, { t: 'made', id: m.id });
      a.position.copy(AT.made(i)); a.userData.base = a.position.clone();
      g.add(a);
      label(`made-${i}`, a, new THREE.Vector3(0, -2, 14), [`🪙 ${shop.priceOf(m)}`, m.markup ? 'price own' : 'price'], 2);
    });
  });
  // whoever is at the counter
  const c = st.shop.cust || st.shop.last;
  rebuild('customer', c ? `${c.id}|${c.who}` : '', (g) => {
    if (!c) return;
    const p = makePerson(c.who);
    proxy(p, { t: 'customer' }, { drop: 'customer', pad: 4 });
    p.position.copy(AT.customer);
    p.userData.base = p.position.clone();
    p.userData.arrive = 0;
    g.add(p);
  });
  // the sign hung over the counter: open, or (red) closed for now
  rebuild('stall', `${!!st.shop.paused}|${fontsReady}`, (g) => {
    const sign = makeHangingSign(textBoard(st.shop.paused ? ['Sorry,', "we're closed"] : ['Open'], { w: 256, h: 136, bg: st.shop.paused ? '#7b3526' : '#3f6b2c', fg: '#fff4dc', size: st.shop.paused ? 58 : 84, border: '#e9d6b0' }));
    proxy(sign, { t: 'sign' }, { pad: 3 });
    sign.position.copy(AT.sign);
    g.add(sign);
  });
  // what has been bought for the shed
  rebuild('kit', `${JSON.stringify(st.kit)}|${fontsReady}`, (g) => {
    if (st.kit.rainbutt) { const r = makeRainButt(); r.position.copy(AT.rainbutt); g.add(r); }
    if (st.kit.coldframe) g.add(makeColdFrame());
    if (st.kit.cellar) g.add(makeCoolShelf());
    if (st.kit.sign) {
      const s = makeLaneSign(textBoard(['The Garden Shed', 'flowers ➜'], { w: 320, h: 152, bg: '#f4ead2', fg: '#5b3418', size: 52, font: 'Lora, serif', border: '#3f6b2c' }));
      s.position.copy(AT.laneSign); s.rotation.y = -0.35; g.add(s);
    }
  });
  syncWeather();
}

// ---------- labels on the scene ----------
// Small tags pinned to things in the scene (a pot's state, a bucket's count, a price): DOM
// elements moved every frame to where their anchor lands on screen.
const labels = new Map();
function label(id, obj, offset, [text, cls], placeIdx) {
  let L = labels.get(id);
  if (!L) {
    const el = document.createElement('span');
    el.className = 'tag';
    $('labels').appendChild(el);
    L = { el };
    labels.set(id, L);
  }
  L.obj = obj; L.offset = offset; L.place = placeIdx; L.group = building;
  if (L.el.textContent !== text) L.el.textContent = text;
  L.el.className = `tag ${cls || ''}`;
}
const tmpV = new THREE.Vector3();
// where a point in the scene lands on the page, in client px; null if behind the camera
function toScreen(v) {
  tmpV.copy(v).project(camera);
  if (tmpV.z > 1) return null;
  const r = canvas.getBoundingClientRect();
  return [r.left + ((tmpV.x + 1) / 2) * r.width, r.top + ((1 - tmpV.y) / 2) * r.height];
}
function placeLabels() {
  const r = canvas.getBoundingClientRect();
  for (const L of labels.values()) {
    const show = L.place === place && !drag?.g;
    if (!show) { L.el.style.display = 'none'; continue; }
    L.obj.updateMatrixWorld();
    const p = toScreen(L.obj.localToWorld(tmpV.copy(L.offset).clone()));
    if (!p) { L.el.style.display = 'none'; continue; }
    L.el.style.display = '';
    L.el.style.transform = `translate(${(p[0] - r.left).toFixed(1)}px, ${(p[1] - r.top).toFixed(1)}px) translate(-50%, 0)`;
  }
  // the floating pieces of page anchored to the scene
  pin($('bench-card'), AT.bench.clone().add(new THREE.Vector3(-46, 34, 0)), 'card');
  pin($('bench-hint'), AT.bench.clone().add(new THREE.Vector3(0, 4, 12)), 'hint');
  pin($('bench-ready'), AT.bench.clone().add(new THREE.Vector3(0, 118, 0)), 'ready');
  pin($('price-board'), AT.board.clone().add(new THREE.Vector3(0, 21, 2)), 'board');
  const cust = dyn.customer.children[0];
  if (cust) pin($('dialog'), cust.position.clone().add(new THREE.Vector3(24, cust.userData.headY + 10, 0)), 'dialog');
}
// Pin a page element to a point in the scene: `card` and `dialog` sit to the right of the
// point (or dock along the bottom on a narrow screen), the others centre on it.
function pin(el, v, how) {
  if (el.classList.contains('hidden') || !el.offsetParent) return;
  const r = canvas.getBoundingClientRect();
  const p = toScreen(v);
  if (!p) return;
  const x = p[0] - r.left, y = p[1] - r.top;
  const narrow = r.width < 640;
  el.classList.toggle('docked', narrow && (how === 'card' || how === 'dialog'));
  if (narrow && (how === 'card' || how === 'dialog')) { el.style.transform = ''; return; }
  if (how === 'card') {
    // its top right corner at the point: left of the vase, under the vase shelf
    const w = el.offsetWidth, h = el.offsetHeight;
    el.style.transform = `translate(${clamp(x - w, 76, r.width - w - 76).toFixed(1)}px, ${clamp(y, 8, r.height - h - 56).toFixed(1)}px)`;
  } else if (how === 'dialog') {
    const w = el.offsetWidth, h = el.offsetHeight;
    el.style.transform = `translate(${clamp(x, 8, r.width - w - 76).toFixed(1)}px, ${clamp(y - h, 8, r.height - h - 8).toFixed(1)}px)`;
  } else {
    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
  }
}

// ---------- the camera ----------
// Each place has a box that must stay in view. On a narrow screen the box would be tiny, so
// the camera comes in closer and you drag the scenery sideways to see along it.
let vw = 1, vh = 1, pan = 0, panMax = 0, panHinted = false;
let fixedCam = null;   // { pos, look } while a poster or a test holds the camera still
const res = { cap: 1, scale: 1, acc: 0, n: 0, t: 0, lastDrop: -1e9, avg: 0 };
const camNow = { pos: new THREE.Vector3(0, 200, 500), look: new THREE.Vector3(0, 130, -40) };
const camGoal = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
function aimCamera(snap) {
  const b = PLACE_BOX[place], asp = vw / vh, t = Math.tan((FOV * Math.PI) / 360);
  // the whole place where it fits; on a narrow screen no smaller than about 1.7px a
  // unit (and at least 40% of the place), and you pan along for the rest
  const seenW = Math.min(b.w, Math.max(b.w * 0.4, vw / 1.7));
  const dH = b.h / 2 / t, dW = seenW / 2 / (t * asp);
  const dist = (asp < 1 ? dW : Math.max(dH, dW)) * 1.04;
  const seen = 2 * dist * t * asp;
  panMax = b.w - seen > 8 ? (b.w - seen) / 2 + 10 : 0;
  if (panMax && !panHinted) { panHinted = true; setTimeout(() => toast('Drag the scenery sideways to look along it.'), 1500); }
  pan = clamp(pan, -panMax, panMax);
  camGoal.look.set(b.x + pan, b.y, b.z);
  camGoal.pos.set(b.x + pan, b.y + Math.sin(b.pitch) * dist, b.z + Math.cos(b.pitch) * dist);
  if (fixedCam) { camGoal.pos.copy(fixedCam.pos); camGoal.look.copy(fixedCam.look); snap = true; }
  if (snap) { camNow.pos.copy(camGoal.pos); camNow.look.copy(camGoal.look); }
  const sh = sun.shadow.camera, ext = Math.max(b.w, b.h) * 0.75;
  sh.left = -ext; sh.right = ext; sh.top = ext; sh.bottom = -ext; sh.updateProjectionMatrix();
  shadowDirty = true;
}
function resize() {
  const r = $('stage').getBoundingClientRect();
  vw = Math.max(1, r.width); vh = Math.max(1, r.height);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  res.cap = Math.min(matchMedia('(any-pointer: coarse)').matches ? 1.5 : 2, dpr);
  res.scale = Math.min(res.scale === 1 && !res.t ? res.cap : res.scale, res.cap);
  if (renderer) { renderer.setPixelRatio(res.scale); renderer.setSize(vw, vh, false); }
  camera.aspect = vw / vh; camera.updateProjectionMatrix();
  aimCamera();
}
function adapt(raw, now) {
  if (raw > 500 || document.hidden) return;
  res.acc += raw; res.n++;
  if (now - res.t < 2000) return;
  const avg = res.acc / res.n; res.acc = 0; res.n = 0; res.t = now;
  let next = res.scale;
  if (avg > SLOW_MS && res.scale > 0.6) { next = Math.max(0.6, res.scale - 0.25); res.lastDrop = now; }
  else if (avg < FAST_MS && res.scale < res.cap && now - res.lastDrop > 10000) next = Math.min(res.cap, res.scale + 0.25);
  if (next !== res.scale) { res.scale = next; resize(); }
  res.avg = avg;
}

// ---------- picking ----------
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function rayAt(x, y) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  return ray;
}
function targets(want) {
  const out = [];
  for (const g of Object.values(dyn)) g.traverse((o) => { if (o.userData[want]) out.push(o); });
  return out;
}
// What is under a point on screen: the nearest thing you can click (a flower in the bench
// vase before the vase itself). On a touch screen a near miss still counts.
function pickAt(x, y, want = 'hit', skip = null) {
  rayAt(x, y);
  const list = targets(want).filter((o) => !skip || !isUnder(o, skip));
  const hits = ray.intersectObjects(list, false);
  if (hits.length) {
    const top = Math.max(...hits.map((h) => h.object.userData.pri || 0));
    return hits.find((h) => (h.object.userData.pri || 0) === top).object;
  }
  if (lastPointer !== 'touch') return null;
  let best = null, bd = 26;
  for (const o of list) {
    if (!o.userData.hit || o.userData.hit.t === 'mat') continue;
    const p = toScreen(o.getWorldPosition(new THREE.Vector3()));
    if (!p) continue;
    const d = Math.hypot(p[0] - x, p[1] - y);
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}
const isUnder = (o, root) => { for (let x = o; x; x = x.parent) if (x === root) return true; return false; };

// ---------- clicking and dragging ----------
// Pointer events on the canvas. A press that doesn't travel is a click; one that does picks
// the thing up and carries it, and what it lands on decides what happens.
let drag = null;
let hover = null;
let lastPointer = 'mouse';
function clickHit(h) {
  const st = S();
  switch (h.t) {
    case 'pot': potClick(h.i); break;
    case 'can': takeCan(); break;
    case 'packet': {
      const free = st.pots.findIndex((pt) => !pt.crop);
      if (free < 0) { toast('Every pot is busy. Pull something out, or buy another pot.'); break; }
      shop.sowPot(free, st.packets[h.i].k);
      break;
    }
    case 'door': goId('view-garden'); break;
    case 'vase': shop.vaseDown(h.vid); break;
    case 'reel': shop.tieRibbon(h.c, true); break;
    case 'bucket':
      if (st.bench && shop.stockLeft(h.k) > 0) shop.addStem(h.k);
      else toast(`${varName(h.k)}: ${meaningOf(h.k).toLowerCase()}.${st.bench ? '' : ' Put a vase on the table first.'}`);
      break;
    case 'book': openBook(); break;
    case 'stem': shop.removeStem(h.i); break;
    case 'made': {
      const m = st.made.find((x) => x.id === h.id);
      if (st.shop.cust) shop.giveMade(h.id);
      else if (m) toast(titleOf(h));
      break;
    }
    case 'customer': finishTyping(); break;
    case 'sign': shop.togglePause(); break;
    case 'ground': if (held === 'can') { held = null; render(); } break;
    default: break;
  }
}
// what each kind of thing becomes when you pick it up
function dragOf(h) {
  if (h.t === 'vase') return { t: 'vase', vid: h.vid };
  if (h.t === 'bucket' && shop.stockLeft(h.k) > 0) return { t: 'stem', k: h.k };
  if (h.t === 'reel') return { t: 'ribbon', c: h.c };
  if (h.t === 'stem') return { t: 'out', i: h.i, k: h.k };
  if (h.t === 'benchvase') return { t: 'bench' };
  if (h.t === 'made') return { t: 'made', id: h.id };
  return null;
}
function ghostOf(what) {
  const st = S();
  if (what.t === 'vase') return makeVase(what.vid);
  if (what.t === 'stem' || what.t === 'out') return makeStem(what.k);
  if (what.t === 'ribbon') return makeReel(what.c);
  if (what.t === 'bench') return makeArrangement(st.bench.vase, st.bench.stems, st.bench.ribbon);
  const m = st.made.find((x) => x.id === what.id);
  return makeArrangement(m.vid, m.stems, m.ribbon);
}
// what each kind of thing does when it lands on each kind of place
function landing(what, target, stemHit) {
  const to = target ? target.userData.drop : null;
  if (what.t === 'vase') return to === 'bench' || to === 'vase' ? () => shop.vaseDown(what.vid) : null;
  if (what.t === 'stem') return to === 'bench' || to === 'vase' ? () => shop.addStem(what.k) : null;
  if (what.t === 'ribbon') return to === 'bench' || to === 'vase' ? () => shop.tieRibbon(what.c, false) : null;
  if (what.t === 'out') {
    if (to !== 'vase') return () => shop.removeStem(what.i);
    const j = stemHit ? stemHit.userData.hit.i : null;
    return j != null && j !== what.i ? () => shop.swapStems(what.i, j) : null;
  }
  if (what.t === 'bench') return to === 'shelf' ? () => shop.vaseUp() : null;
  if (what.t === 'made') return to === 'customer' && S().shop.cust ? () => shop.giveMade(what.id) : null;
  return null;
}
function titleOf(h) {
  const st = S();
  switch (h.t) {
    case 'pot': return potTitle(st.pots[h.i]);
    case 'can': return held ? 'Put the can down' : 'Watering can. Click to pick it up.';
    case 'packet': { const p = st.packets[h.i]; return p ? `${varName(p.k)} seed${p.n > 1 ? `, ${p.n} packets` : ''}. Click to sow it in an empty pot.` : ''; }
    case 'door': return 'Out to the garden';
    case 'vase': { const v = VASES[h.vid]; return `${v.name}, holds ${NUMW[v.holds]}. Drag it onto the table.`; }
    case 'reel': return `${cap(h.c)} ribbon: ${TAGS[COLOURS[h.c].tag].toLowerCase()}. Drag it onto the vase on the table.`;
    case 'bucket': { const n = shop.stockLeft(h.k); return `${varName(h.k)} · ${n} stem${n === 1 ? '' : 's'}. ${meaningOf(h.k)}.${shop.tiredIn(h.k) ? ' Some are going over.' : ''} Drag it into the vase on the table.`; }
    case 'book': return 'The Language of Flowers';
    case 'stem': return `${varName(h.k)}. Drag it out to take it back, or onto another to swap them.`;
    case 'benchvase': return `${VASES[st.bench.vase].name}. Drag flowers and ribbon onto it; drag it to the shelf to put it away.`;
    case 'made': {
      const m = st.made.find((x) => x.id === h.id);
      if (!m) return '';
      const top = Object.entries(readBunch(m.stems, m.ribbon)).sort((a, b) => b[1] - a[1])[0];
      return `${cap(bunchText(m.stems))} in the ${VASES[m.vid].name.toLowerCase()}${m.ribbon ? `, ${m.ribbon} ribbon` : ''}. Says ${TAGS[top[0]].toLowerCase()}, mostly.${m.age >= STEM_DROOP ? ' Going over.' : ''} ${markupOf(m.markup || st.markup).name} at 🪙 ${shop.priceOf(m)}.`;
    }
    case 'customer': { const c = st.shop.cust || st.shop.last; return c ? c.who : ''; }
    case 'sign': return st.shop.paused ? 'Closed for now. Click to open again.' : 'Open. Click to close the stall for a while.';
    default: return '';
  }
}
function setHover(o) {
  if (hover === o) return;
  if (hover) { const w = hover.userData.owner; if (w?.userData.base) w.position.y = w.userData.base.y; }
  hover = o;
  canvas.style.cursor = o && o.userData.hit && o.userData.hit.t !== 'mat' && o.userData.hit.t !== 'ground' ? 'pointer' : held ? 'crosshair' : '';
}
function showTip(o, x, y) {
  const tip = $('tip');
  const t = o && lastPointer === 'mouse' && !drag?.g ? titleOf(o.userData.hit) : '';
  tip.classList.toggle('hidden', !t);
  if (!t) return;
  tip.textContent = t;
  const r = $('stage').getBoundingClientRect();
  tip.style.transform = `translate(${clamp(x - r.left + 14, 4, r.width - tip.offsetWidth - 4)}px, ${clamp(y - r.top + 18, 4, r.height - tip.offsetHeight - 4)}px)`;
}
// the can follows the pointer while you carry it, over the staging
const canPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
function carryCan(x, y) {
  const can = dyn.can.children[0];
  if (!can || held !== 'can') return;
  rayAt(x, y);
  canPlane.constant = -12;
  const p = new THREE.Vector3();
  if (!ray.ray.intersectPlane(canPlane, p)) return;
  can.position.set(clamp(p.x, -900, -480), clamp(p.y + 22, 70, 200), 12);
  can.rotation.set(0, -0.2, -0.35);
}
canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  lastPointer = e.pointerType || 'mouse';
  const o = pickAt(e.clientX, e.clientY);
  drag = { o, x: e.clientX, y: e.clientY, g: null, what: o ? dragOf(o.userData.hit) : null, pan: !o || o.userData.hit?.t === 'ground' || o.userData.hit?.t === 'mat', pan0: pan };
  try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* a synthetic pointer */ }
});
canvas.addEventListener('pointermove', (e) => {
  lastPointer = e.pointerType || 'mouse';
  if (!drag) {
    const o = pickAt(e.clientX, e.clientY);
    setHover(o && o.userData.hit?.t !== 'ground' && o.userData.hit?.t !== 'mat' ? o : null);
    showTip(hover, e.clientX, e.clientY);
    if (held === 'can' && at('view-garden')) carryCan(e.clientX, e.clientY);
    return;
  }
  const moved = Math.hypot(e.clientX - drag.x, e.clientY - drag.y);
  if (drag.pan) {
    // drag the scenery sideways, where the place is wider than the screen
    if (panMax > 0 && moved >= DRAG_PX) {
      drag.panning = true;
      const perPx = (2 * camNow.pos.distanceTo(camNow.look) * Math.tan((FOV * Math.PI) / 360)) / vh;
      pan = clamp(drag.pan0 - (e.clientX - drag.x) * perPx, -panMax, panMax);
      aimCamera();
    }
    return;
  }
  if (!drag.what) return;
  if (!drag.g) {
    if (moved < DRAG_PX) return;
    drag.g = ghostOf(drag.what);
    if (drag.what.t === 'bench') drag.g.scale.setScalar(1.3);
    drag.dist = camera.position.distanceTo(drag.o.getWorldPosition(new THREE.Vector3())) * 0.9;
    scene.add(drag.g);
    document.body.classList.add('dragging');
    setHover(null); showTip(null);
  }
  rayAt(e.clientX, e.clientY);
  drag.g.position.copy(ray.ray.origin).addScaledVector(ray.ray.direction, drag.dist).add(new THREE.Vector3(0, -12, 0));
  drag.g.rotation.z = Math.sin(performance.now() / 160) * 0.05 - 0.1;
  const t = pickAt(e.clientX, e.clientY, 'drop', drag.g);
  const stemHit = drag.what.t === 'out' ? pickStem(e.clientX, e.clientY) : null;
  setDropGlow(t && landing(drag.what, t, stemHit) ? t : null);
});
function pickStem(x, y) {
  rayAt(x, y);
  const hits = ray.intersectObjects(targets('hit').filter((o) => o.userData.hit.t === 'stem'), false);
  return hits.length ? hits[0].object : null;
}
let glowing = null;
function setDropGlow(t) {
  const who = t ? (t.userData.owner || t) : null;
  if (glowing === who) return;
  if (glowing) glowing.scale.multiplyScalar(1 / 1.05);
  glowing = who;
  if (glowing) glowing.scale.multiplyScalar(1.05);
  $('stage').classList.toggle('drop-ok', !!t);
}
function endDrag(e) {
  if (!drag) return;
  const d = drag;
  drag = null;
  setDropGlow(null);
  if (d.g) {
    scene.remove(d.g);
    document.body.classList.remove('dragging');
    if (e.type === 'pointerup') {
      const go = landing(d.what, pickAt(e.clientX, e.clientY, 'drop', d.g), d.what.t === 'out' ? pickStem(e.clientX, e.clientY) : null);
      if (go) go();
    }
    return;
  }
  if (d.panning || e.type !== 'pointerup') return;
  if (d.o) clickHit(d.o.userData.hit);
  else if (held === 'can') { held = null; render(); }
}
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);
canvas.addEventListener('pointerleave', () => { if (!drag) { setHover(null); showTip(null); } });

// ---------- a picture of an arrangement ----------
// The customer's thank-you shows what they were given: the arrangement, drawn once on a
// small canvas of its own and kept by what is in it.
let snapR = null;
const snaps = new Map();
function snapshot(vid, stems, ribbon) {
  const key = `${vid}|${stems.join(',')}|${ribbon || ''}`;
  if (snaps.has(key)) return snaps.get(key);
  let url = '';
  try {
    if (!snapR) { snapR = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); snapR.setSize(150, 200, false); snapR.setPixelRatio(1); }
    const sc = new THREE.Scene();
    sc.add(new THREE.HemisphereLight('#ffffff', '#8a7a5a', 2.2));
    const dl = new THREE.DirectionalLight('#fff4e0', 2); dl.position.set(-1, 2, 2); sc.add(dl);
    const a = makeArrangement(vid, stems, ribbon);
    sc.add(a);
    const cam = new THREE.PerspectiveCamera(30, 150 / 200, 1, 1000);
    const h = VASE3[vid].mouth[0] + VASE3[vid].reach + 8;
    cam.position.set(0, h * 0.55, h * 2.2); cam.lookAt(0, h * 0.5, 0);
    snapR.render(sc, cam);
    url = snapR.domElement.toDataURL('image/png');
  } catch (e) { url = ''; }
  snaps.set(key, url);
  return url;
}

// ---------- every frame ----------
let lastNow = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const raw = now - lastNow, dt = Math.min(0.05, raw / 1000);
  lastNow = now;
  if (!renderer) return;
  // the camera glides to where it is going
  const k = 1 - Math.exp(-GLIDE * dt);
  camNow.pos.lerp(camGoal.pos, k); camNow.look.lerp(camGoal.look, k);
  camera.position.copy(camNow.pos); camera.lookAt(camNow.look);
  // the sun's shadow box goes with you
  sun.target.position.copy(camGoal.look);
  sun.position.copy(camGoal.look).addScaledVector(sunDir, 900);
  // little lives: ripe pots nod, the customer walks up and breathes, the hovered thing lifts
  const t = now / 1000;
  for (const pg of dyn.pots.children) if (pg.userData.ripe) pg.rotation.z = Math.sin(t * 2.2 + pg.position.x) * 0.03;
  const cust = dyn.customer.children[0];
  if (cust) {
    const u = cust.userData;
    u.arrive = Math.min(1, u.arrive + dt / 1.6);
    const e = 1 - (1 - u.arrive) ** 3;
    cust.position.x = u.base.x + (1 - e) * 340;
    cust.position.z = u.base.z - (1 - e) * 70;
    cust.rotation.y = (1 - e) * -1.2;
    cust.position.y = u.arrive < 1 ? Math.abs(Math.sin(t * 9)) * 2 : 0;
    if (u.head) u.head.rotation.z = Math.sin(t * 0.9) * 0.05;
    if (u.arrive < 1) shadowDirty = true;
  }
  if (hover && !drag) { const w = hover.userData.owner; if (w?.userData.base) w.position.y = w.userData.base.y + 1.5 + Math.sin(t * 6) * 0.6; }
  if (rain.visible) stepRain(dt);
  if (shadowDirty) { renderer.shadowMap.needsUpdate = true; shadowDirty = false; }
  renderer.render(scene, camera);
  placeLabels();
  adapt(raw, now);
}
function stepRain(dt) {
  const b = PLACE_BOX[place], pos = rainGeo.attributes.position.array;
  const sleet = S().weather === 'sleet', fall = sleet ? 260 : 900, len = sleet ? 3 : 16, wind = S().weather === 'storm' ? 0.35 : 0.12;
  const inShed = place === 1;
  for (let i = 0; i < RAIN_N; i++) {
    const d = drops[i];
    d.y -= (dt * fall * d.s) / 400;
    if (d.y < 0) { d.y += 1; d.x = Math.random(); d.z = Math.random(); }
    const x = b.x - 400 + d.x * 800, y = d.y * 400, z = inShed ? -140 - d.z * 300 : -320 + d.z * 420;
    pos.set([x, y, z, x - wind * len, y + len, z], i * 6);
  }
  rainGeo.attributes.position.needsUpdate = true;
}

// ---------- render ----------
function render() {
  const st = S();
  if (!st) return;
  document.body.dataset.season = shop.seasonName();
  $('hud-date').innerHTML = `<b>${shop.seasonName()}</b> · day ${st.day} · year ${st.year}`;
  const w = WEATHER[st.weather];
  $('hud-weather').innerHTML = `${ink(w.icon)} ${esc(w.name)}`;
  $('hud-actions').innerHTML = `<span class="coins" title="In the tin">🪙 ${st.coins}</span><span class="sat" title="Customer satisfaction: ${esc(shop.repWord())}. Happier customers come more often, ask for more and pay more.">${st.rep >= 75 ? '😄' : st.rep >= 50 ? '🙂' : st.rep >= 25 ? '😐' : '😞'}<i class="sat-bar"><b style="width:${st.rep}%"></b></i><span class="sat-n">${Math.round(st.rep)}%</span></span>`;
  $('btn-pause').textContent = st.shop.paused ? 'Stall closed' : 'Stall open';
  $('btn-pause').classList.toggle('closed', !!st.shop.paused);
  $('btn-pause').title = st.shop.paused ? 'The stall is closed: nobody new will come. Click to open.' : 'The stall is open. Click to close it for a while and just make things.';
  document.body.classList.toggle('carrying', held === 'can');
  $('stage').dataset.place = PLACES[place][0];

  syncScene();
  renderBenchCard();
  renderDialog();
  const board = $('price-board');
  board.innerHTML = `<span class="pb-t">Prices</span><button class="mk-arrow" id="pb-down" title="Cheaper">‹</button><b>${esc(markupOf(st.markup).name)}</b><button class="mk-arrow" id="pb-up" title="Dearer">›</button>`;
  $('pb-down').addEventListener('click', (e) => { e.stopPropagation(); shop.boardMarkup(-1); });
  $('pb-up').addEventListener('click', (e) => { e.stopPropagation(); shop.boardMarkup(1); });
  renderNav();
  renderGoals();

  const ready = st.pots.filter(potRipe).length;
  const thirsty = st.pots.filter((p) => p.crop && !p.wilted && p.dry >= 2).length;
  const wilted = st.pots.filter((p) => p.crop && p.wilted).length;
  const c = st.shop.cust;
  const stems = st.bucket.reduce((a, b) => a + b.n, 0);
  const b = st.bench;
  let note = '';
  if (at('view-garden')) {
    note = held === 'can'
      ? 'Carrying the can. Click a pot to water it, or the can to put it down.'
      : [ready ? `${ready} pot${ready === 1 ? '' : 's'} in flower to cut.` : '', wilted ? `${wilted} wilted, water ${wilted === 1 ? 'it' : 'them'}.` : '', thirsty ? `${thirsty} will wilt soon without water.` : '']
        .filter(Boolean).join(' ') || 'Everything watered, nothing to cut. Pick up the can tomorrow.';
  } else if (at('view-sill')) {
    note = c && c.accepted
      ? (b ? `Making up ${mid(c.who)}'s order. Drag flowers from the shelves into the vase.` : `Making up ${mid(c.who)}'s order. Drag a vase off the shelf onto the table.`)
      : c ? `${c.who} is waiting at the stall.`
        : b ? 'Making something up. Put it out on the stall when it is done, for whoever wants it.' : stems ? `${stems} stem${stems === 1 ? '' : 's'} on the shelves. Orders come in at the stall.` : 'Nothing cut yet. The flowers are out in the garden.';
  } else {
    note = c || st.shop.last ? ''
      : st.shop.paused ? 'Closed for now. Click the sign by the counter when you want people again.' : st.made.length ? 'Your flowers are out. Somebody will stop.' : 'Nothing out on the stall. Folk walk past a bare counter.';
  }
  $('note').textContent = note;
}
function renderGoals() {
  const t = S().flags.goals;
  $('goals').classList.toggle('hidden', !!S().flags.goalsDone);
  const lis = [...document.querySelectorAll('#goals [data-goal]')];
  lis.forEach((li) => li.classList.toggle('done', !!t[li.dataset.goal]));
  const next = lis.find((li) => !t[li.dataset.goal]);
  $('goals-next').textContent = next ? next.querySelector('.g-txt').textContent : 'All done';
  $('goals-n').textContent = `${lis.filter((li) => t[li.dataset.goal]).length}/${lis.length}`;
}

// ---------- boot ----------
$('btn-pause').addEventListener('click', () => shop.togglePause());
$('btn-shop').addEventListener('click', openCatalogue);
$('btn-help').addEventListener('click', openHelp);
$('btn-restart').addEventListener('click', startOver);
$('btn-diary').addEventListener('click', openDiary);
$('goals-hide').addEventListener('click', (e) => { e.stopPropagation(); shop.markGoalHide(); });
$('goals-toggle').addEventListener('click', () => $('goals').classList.toggle('open'));
$('nav-left').addEventListener('click', () => goTo(place - 1));
$('nav-right').addEventListener('click', () => goTo(place + 1));
$('overlay').addEventListener('click', (e) => { if (e.target === $('overlay')) closeSheet(); });
document.addEventListener('keydown', (e) => {
  if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && $('overlay').classList.contains('hidden') && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) {
    goTo(place + (e.key === 'ArrowLeft' ? -1 : 1));
    return;
  }
  if (e.key !== 'Escape') return;
  if (held !== null) { held = null; render(); return; }
  if (!$('overlay').classList.contains('hidden')) closeSheet();
});
window.addEventListener('resize', resize);
if (window.ResizeObserver) new ResizeObserver(resize).observe($('stage'));
resize();
aimCamera(true);

// straight in: the saved shop if there is one, a new one if not
if (save.load()) render(); else newShop();
requestAnimationFrame(frame);

// Where a thing in the scene is on screen, for the tests: the middle of its pick box.
function where(t, key) {
  const o = targets('hit').find((x) => { const h = x.userData.hit; return h.t === t && (key == null || h.i === key || h.k === key || h.vid === key || h.c === key || h.id === key); })
    || (t === 'shelf' || t === 'bench' ? targets('drop').find((x) => x.userData.drop === t) : null);
  if (!o) return null;
  o.updateMatrixWorld();
  return toScreen(o.getWorldPosition(new THREE.Vector3()));
}
// every clickable thing in the place you are in, with its box on screen
function clickables() {
  camera.updateMatrixWorld();
  const out = [];
  const box = new THREE.Box3(), corner = new THREE.Vector3();
  for (const o of targets('hit')) {
    const h = o.userData.hit;
    if (h.t === 'ground' || h.t === 'mat') continue;
    const placeOf = ['pot', 'packet', 'can'].includes(h.t) ? 0 : ['made', 'customer', 'sign'].includes(h.t) ? 2 : 1;
    if (placeOf !== place) continue;
    o.updateMatrixWorld();
    box.setFromObject(o);
    let l = Infinity, r = -Infinity, tp = Infinity, bt = -Infinity;
    for (let k = 0; k < 8; k++) {
      corner.set(k & 1 ? box.max.x : box.min.x, k & 2 ? box.max.y : box.min.y, k & 4 ? box.max.z : box.min.z);
      const p = toScreen(corner);
      if (!p) continue;
      l = Math.min(l, p[0]); r = Math.max(r, p[0]); tp = Math.min(tp, p[1]); bt = Math.max(bt, p[1]);
    }
    const c = toScreen(o.getWorldPosition(new THREE.Vector3()));
    out.push({ name: `${h.t}${h.i ?? h.k ?? h.vid ?? h.c ?? h.id ?? ''}`, kind: h.t, rect: { left: l, right: r, top: tp, bottom: bt }, x: c[0], y: c[1] });
  }
  return out;
}

// The debug handle, for tests: the live state and the verbs, so a case can play a customer
// without clicking at the scene; where() and clickables() say where things are on screen.
expose('__gardenShed', {
  shop,
  get S() { return S(); }, FLOWERS, COLOURS, TAGS, VASES, FOLK,
  render, newDay: () => shop.newDay(), ageStems: () => shop.ageStems(), nextCustomer: (b) => shop.nextCustomer(b),
  growSpell: (q) => shop.growSpell(q), slotPassed: () => shop.slotPassed(), newOrder: () => shop.newOrder(), cutPot: (i) => shop.cutPot(i),
  goTo, askQ: (q) => shop.askQ(q), turnPage: (d) => shop.turnPage(d),
  acceptOrder: () => shop.acceptOrder(), declineOrder: () => shop.declineOrder(), nextPlease: () => shop.nextPlease(), togglePause: () => shop.togglePause(),
  benchMarkup: (d) => shop.benchMarkup(d), boardMarkup: (d) => shop.boardMarkup(d), priceOf: (m) => shop.priceOf(m),
  vaseDown: (v) => shop.vaseDown(v), vaseUp: () => shop.vaseUp(), addStem: (k) => shop.addStem(k), removeStem: (i) => shop.removeStem(i),
  tieRibbon: (c, t) => shop.tieRibbon(c, t), handOver: () => shop.handOver(), setAside: () => shop.setAside(), giveMade: (id) => shop.giveMade(id),
  get place() { return PLACES[place][0]; },
  readBunch, fitFor, judge, orderChecks, vkey, save: () => save.save(shop.serialize()),
  where, clickables, pickAt: (x, y) => pickAt(x, y)?.userData.hit || null,
  settle() { camNow.pos.copy(camGoal.pos); camNow.look.copy(camGoal.look); camera.position.copy(camNow.pos); camera.lookAt(camNow.look); camera.updateMatrixWorld(); placeLabels(); },
  // hold the camera at a point looking at another (both [x, y, z]); aim(null) lets it go
  aim(pos, look) { fixedCam = pos ? { pos: new THREE.Vector3(...pos), look: new THREE.Vector3(...look) } : null; aimCamera(true); },
  get perf() { return { scale: res.scale, avgMs: res.avg, calls: renderer?.info.render.calls, tris: renderer?.info.render.triangles }; },
  get pan() { return { pan, panMax }; },
  // a new shop in place of whatever is loaded, since cases share one page
  fresh() { const s = shop.fresh(); held = null; closeSheet(); goTo(1); render(); return s; },
  text: () => JSON.stringify({ day: S().day, coins: S().coins, rep: S().rep, cust: !!S().shop.cust, made: S().made.length }),
});
