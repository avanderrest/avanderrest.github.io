/* The front page's behaviour. tools/build-wall.js writes the page itself into index.html
   (every game and photograph is a plain link that works without this); this module adds:

   - the forecast (wall/forecast.js), the planner (wall/planner.js) and the two toys
     (wall/toys.js), mounted into the slots the page leaves for them. The forecast
     announces each week as a 'wx-forecast' event on document; the planner listens for it.
   - the planner's button, moved into the forecast's top row beside the place tag.
   - Sad Flower's clip: under the forecast, or in the toys row on phones, where the column
     is the page and there is no room under it.
   - each row's arrows: a strip's worth at a time, greyed at either end. A row that only
     just overflows shrinks its cards a little to fit instead of growing arrows. */
import { mountForecast } from './wall/forecast.js';
import { mountPlanner } from './wall/planner.js';
import { mountGarden, mountPond } from './wall/toys.js';

// ---------- constants ----------
const NEAR_FIT = 0.12;            // a row this close to fitting shrinks to fit instead of scrolling
const PHONE = '(max-width: 719px)';

const page = document.querySelector('.sb-page');
if (page) {
  // ---------- the forecast, the planner and the toys ----------
  mountForecast(page.querySelector('.sb-forecast'));
  mountPlanner(page.querySelector('.sb-planner'));
  const planTab = page.querySelector('.nb-tab');
  const tagRow = page.querySelector('.pd-stage');
  if (planTab && tagRow) tagRow.append(planTab);
  mountGarden(page.querySelector('[data-toy="garden"]'));
  mountPond(page.querySelector('[data-toy="pond"]'));

  // ---------- the arrows ----------
  const refits = [];
  for (const rail of page.querySelectorAll('.sb-rail')) {
    const track = rail.querySelector('.sb-track');
    const prev = rail.querySelector('.sb-prev');
    const next = rail.querySelector('.sb-next');
    const update = () => {
      const max = track.scrollWidth - track.clientWidth;
      prev.disabled = track.scrollLeft <= 2;
      next.disabled = track.scrollLeft >= max - 2;
      rail.classList.toggle('is-still', max <= 2);
    };
    let lastWidth = 0;
    const fit = (force) => {
      if (track.clientWidth === lastWidth && force !== true) return update();
      lastWidth = track.clientWidth;
      track.style.removeProperty('--fit');
      const over = track.scrollWidth - track.clientWidth;
      if (over > 0 && over <= track.clientWidth * NEAR_FIT) {
        track.style.setProperty('--fit', ((track.clientWidth - 4) / track.scrollWidth).toFixed(4));
      }
      update();
    };
    const go = (dir) => {
      const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
      track.scrollBy({ left: dir * track.clientWidth * 0.85, behavior: smooth ? 'smooth' : 'auto' });
    };
    prev.addEventListener('click', () => go(-1));
    next.addEventListener('click', () => go(1));
    track.addEventListener('scroll', update, { passive: true });
    new ResizeObserver(() => fit()).observe(track);
    refits.push(fit);
  }

  // ---------- Sad Flower: under the forecast, or in the toys row on phones ----------
  const sad = page.querySelector('.sb-side-sad > .sb-play');
  const sadHome = page.querySelector('.sb-side-sad');
  const playTrack = page.querySelector('.sb-shelf-play .sb-track');
  const phone = matchMedia(PHONE);
  const placeSad = () => {
    if (sad && playTrack) (phone.matches ? playTrack : sadHome).append(sad);
    refits.forEach((f) => f(true));
  };
  phone.addEventListener('change', placeSad);
  placeSad();
}
