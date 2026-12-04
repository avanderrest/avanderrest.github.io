/* One home railway; a shared link is a visit; the reverser button drives the sim.

   The real Reverser button flips the driven train's direction, its label and the brass lever
   on the engine. A link with another seed opens that layout as a visit, with the banner up,
   and leaves the home save alone; Back home returns to it with what was built there. New
   layout asks first, and Keep it changes nothing. */
const T = window.__train;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [], check = (ok, message) => { if (!ok) problems.push(message); };
const $ = (id) => document.getElementById(id);
const homeKey = 'pocket-express-home-v1';
const readHome = () => JSON.parse(localStorage.getItem(homeKey) || 'null');

try {
  T.build(77);
  check(T.mode === 'home' && $('tt-visit').hidden, `a fresh railway opened as ${T.mode}`);

  // the reverser
  const rev = $('btn-reverser');
  const lever = T.cars[0].userData.reverser;
  rev.click(); T.draw();
  check(T.S.dir === -1 && $('tt-rev-label').textContent === 'Reverse' && rev.getAttribute('aria-pressed') === 'true',
    `after one press the reverser reads ${$('tt-rev-label').textContent}, sim dir ${T.S.dir}`);
  const leanBack = lever.rotation.z;
  rev.click(); T.draw();
  check(T.S.dir === 1 && $('tt-rev-label').textContent === 'Forward', 'a second press did not put it back to forward');
  check(leanBack > 0.3 && lever.rotation.z < -0.3, `the lever leant ${leanBack.toFixed(2)} then ${lever.rotation.z.toFixed(2)}`);

  // build something at home so we can see it come back
  const base = T.layout.basePieces.find((p) => p.kind === 'straight' && p.len >= 16);
  const q = { x: base.x + Math.cos(base.h) * 8, z: base.z + Math.sin(base.h) * 8 };
  check(T.sim.addTrackAt(q.x, q.z).ok, 'could not lay a siding at home');
  T.goHome();                                      // saves, and reloads home from its save
  check(T.layout.branches.length === 1, 'the home siding did not survive a reload');
  const homeBefore = localStorage.getItem(homeKey);

  // a shared link with another seed is a visit
  location.hash = 'seed=4242';
  await wait(150);
  check(T.mode === 'visit' && !$('tt-visit').hidden && T.sim.save().seed === 4242,
    `the link opened ${T.mode} on seed ${T.sim.save().seed}`);
  check(T.layout.branches.length === 0, 'the visit was not a fresh copy');
  T.sim.addTrackAt(T.layout.basePieces[0].x, T.layout.basePieces[0].z);
  T.brake(true); T.brake(false);
  await wait(50);
  check(localStorage.getItem(homeKey) === homeBefore, 'visiting changed the home save');

  $('tt-visit-home').click();
  await wait(50);
  check(T.mode === 'home' && $('tt-visit').hidden && readHome().seed === 77 && T.layout.branches.length === 1,
    `Back home gave ${T.mode} on ${T.sim.save().seed} with ${T.layout.branches.length} sidings`);
  check(/seed=77/.test(location.hash), `the address says ${location.hash} at home`);

  // New layout asks first
  $('btn-new').click();
  await wait(30);
  check(!$('tt-ask').hidden, 'New layout did not ask before replacing the railway');
  $('tt-ask-no').click();
  await wait(30);
  check($('tt-ask').hidden && T.sim.save().seed === 77 && T.layout.branches.length === 1, 'Keep it did not keep the railway');

  return JSON.stringify({
    pass: !problems.length,
    detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
      'reverser button flips sim, label and lever; a link to seed 4242 visited without touching home; Back home kept its siding; New layout asked and Keep it kept',
  });
} catch (e) {
  return JSON.stringify({ pass: false, detail: 'threw: ' + (e && e.stack ? e.stack : String(e)) });
}
