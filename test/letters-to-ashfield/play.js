/* The page plays: in the real page, through the debug handle and real DOM clicks.

   W walks Wren and letting go stops; at the post office the prompt's first button collects
   the bag; at Rose Cottage "Post something here" opens the bag at that door and the
   envelope's own button delivers it (and the wrong envelope does not); the camera, aimed at
   the church tower, takes a picture that is kept as an image and catches the clock; Edith's
   four old prints were made; the clock puzzle is solved by tapping its pegs; the lock by
   its dial buttons. No errors on the way. */
const L = window.__ashfield, w = L.w;
const problems = [], notes = [];
const errors = [];
window.addEventListener('error', (e) => errors.push(e.message));
for (const d of document.querySelectorAll('dialog[open]')) d.close();
w.newGame();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
const put = (x, z) => { w.stop(); w.P.x = x; w.P.z = z; L.frame(); };

// 1. walking
let x0 = w.P.x, z0 = w.P.z;
key('keydown', 'KeyS'); await wait(600); key('keyup', 'KeyS'); await wait(200);
const walked = Math.hypot(w.P.x - x0, w.P.z - z0);
if (walked < 1) problems.push(`S held 0.6 s only moved Wren ${walked.toFixed(2)}`);
x0 = w.P.x; z0 = w.P.z; await wait(250);
if (Math.hypot(w.P.x - x0, w.P.z - z0) > 0.01) problems.push('still walking after the key came up');
notes.push(`walked ${walked.toFixed(1)}`);

// 2. the bag, from the prompt
put(46, 64.8); await wait(300);
const first = document.querySelector('#prompt button.first');
if (!first || !/round/i.test(first.textContent)) problems.push(`no "collect" on the post office prompt (${document.getElementById('prompt').textContent})`);
else first.click();
if (w.S.bag.length !== 5) problems.push(`bag has ${w.S.bag.length} after collecting`);

// 3. posting through Rose Cottage's door
put(29.2, 42); await wait(300);
const postBtn = [...document.querySelectorAll('#prompt button')].find((b) => /Post/.test(b.textContent));
if (!postBtn) problems.push('no Post button at Rose Cottage');
else {
  postBtn.click(); await wait(50);
  const wrong = document.querySelector('.post-btn[data-id="r1-tom"]');
  wrong.click(); await wait(50);
  if (!w.S.bag.find((b) => b.id === 'r1-tom')) problems.push("Tom's letter went through Nan Hobb's door");
  document.querySelector('.post-btn[data-id="r1-hobb"]').click(); await wait(50);
  if (w.S.bag.find((b) => b.id === 'r1-hobb')) problems.push("Nan Hobb's letter was not delivered");
  if (!document.querySelector('.bubble')) problems.push('nobody said anything at the door');
}

// 3b. knocking: someone indoors comes out when knocked; someone out has a note on the door
{
  w.S.t = 300;                      // into the evening, when most are home
  for (let i = 0; i < 600; i++) w.step(1 / 30);
  const inside = Object.keys(w.people).find((k) => w.people[k].inside && w.people[k].inside !== 'plough');
  if (!inside) problems.push('nobody is indoors in the evening');
  else {
    const place = w.people[inside].inside;
    const door = document.querySelector('#prompt');
    const pl = { post: [46, 64.8] };
    const it = w.interactables().find((q) => q.type === 'door' && q.id === place);
    put(it.x, it.z); await wait(300);
    const kb = [...door.querySelectorAll('button')].find((b) => /Knock/.test(b.textContent));
    if (!kb) problems.push(`no Knock at ${place} (${door.textContent})`);
    else {
      kb.click(); L.frame(); await wait(100);
      if (w.people[inside].inside) problems.push(`${inside} did not come out`);
      else if (!L.folk[inside].visible) problems.push(`${inside} came out but is not drawn`);
      notes.push(`knocked at ${place}: ${inside} came out`);
    }
  }
  const away = Object.keys(w.people).find((k) => { const h = w.slotFor(k); return !w.people[k].inside && h.note; });
  if (away) {
    const home = { ottery: 'post', crumb: 'bakery', gale: 'vicarage', ada: 'library', tom: 'forge', pell: 'no3', hobb: 'rose', lark: 'willow', quill: 'pondview', patterson: 'farm', bill: 'plough', bramley: 'kettle', dunn: 'no1' }[away];
    const it = w.interactables().find((q) => q.type === 'door' && q.id === home);
    put(it.x, it.z); await wait(300);
    const txt = document.querySelector('#prompt').textContent;
    if (!/note on the door/.test(txt)) problems.push(`${away} is out but ${home}'s door has no note (${txt})`);
  }
}

// 4. the camera
put(50, 22); await wait(100);
L.lensOn(); L.lens.yaw = 0.5; L.lens.pitch = 0.6; L.frame(); await wait(250);
const chips = document.getElementById('lens-chips').textContent;
L.snap(); await wait(100);
const last = w.S.photos[w.S.photos.length - 1];
if (!last) problems.push('no photo taken');
else {
  if (!last.subs.includes('clock')) problems.push(`photo of the tower missed the clock: ${last.subs}`);
  const img = L.pics()[last.n] || '';
  if (img.length < 4000) problems.push(`photo kept as only ${img.length} chars`);
  notes.push(`photo "${last.cap}" ${img.length} chars; chips: ${chips}`);
}
L.lensOff();
if (document.getElementById('lens').hidden !== true) problems.push('the lens did not close');
const ed = L.edithPics.filter((s) => s && s.length > 6000).length;
if (ed !== 4) problems.push(`${ed} of Edith's prints were made`);

// 5. the clock's gears, by tapping the pegs
w.S.f['d:r3-gale'] = 1;
L.openPuzzle('clock'); await wait(50);
const tapPeg = (i, n) => { for (let k = 0; k < n; k++) document.querySelector(`#puzzle [data-peg="${i}"]`).dispatchEvent(new MouseEvent('click', { bubbles: true })); };
tapPeg(0, 3); tapPeg(1, 1); tapPeg(2, 2);
if (!w.flag('solved:clock')) problems.push(`the clock did not go (gears ${w.S.gears})`);
L.closePuzzle();

// 6. the mill's dials
L.openPuzzle('lock'); await wait(50);
const goal = ['bird', 'fish', 'key', 'wheel'], SYM = ['bird', 'fish', 'key', 'wheel', 'star', 'heart'];
for (let i = 0; i < 4; i++) for (let k = 0; k < SYM.indexOf(goal[i]); k++) document.querySelector(`#puzzle [data-dial="${i}"][data-by="1"]`).click();
if (!w.flag('solved:lock')) problems.push(`the lock did not open (${w.S.dials})`);
L.closePuzzle();

if (errors.length) problems.push('errors: ' + errors.slice(0, 2).join(' | '));
return JSON.stringify({ pass: !problems.length, detail: [...problems, ...notes].join('; ') });
