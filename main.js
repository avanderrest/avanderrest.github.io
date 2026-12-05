/* The front page's behaviour. tools/build-wall.js writes the page itself into index.html
   (every game and photograph is a plain link that works without this); this module adds:

   - the forecast (wall/forecast.js), the planner (wall/planner.js) and the toys
     (wall/toys.js, wall/toys-more.js), mounted into the slots the page leaves for them. The forecast
     announces each week as a 'wx-forecast' event on document; the planner listens for it.
   - the planner's button, moved into the forecast's top row beside the place tag.
   - each row's arrows: a strip's worth at a time, greyed at either end. A row that only
     just overflows shrinks its cards a little to fit instead of growing arrows.
   - phones (2026-12-05): the rows are two-column grids in style.css, the first few games
     and photos then "More games" / "More photos" links to games.html and photos.html (all
     written by build-wall.js). A photograph stays a link to its journal post, which has
     the gallery for it (her call). */
import { mountForecast } from './wall/forecast.js';
import { mountPlanner } from './wall/planner.js';
import { mountGarden, mountPond } from './wall/toys.js';
import { mountDandelions, mountBubbles, mountSnow } from './wall/toys-more.js';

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
  mountDandelions(page.querySelector('[data-toy="dandelions"]'));
  mountBubbles(page.querySelector('[data-toy="bubbles"]'));
  mountSnow(page.querySelector('[data-toy="snow"]'));
  // a toy that opens a folder (Christmas Card): a click opens it; hovering still plays
  for (const fig of page.querySelectorAll('.sb-play[data-href]')) {
    fig.addEventListener('click', (e) => { if (!e.target.closest('a')) location.href = fig.dataset.href; });
  }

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

  // ---------- phones: rows are grids (style.css), so re-measure when crossing over ----------
  const phone = matchMedia(PHONE);
  phone.addEventListener('change', () => refits.forEach((f) => f(true)));
}
