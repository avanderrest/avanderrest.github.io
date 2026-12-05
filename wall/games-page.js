/* games.html's behaviour: the live toys from the front page, playable here too.

   build-wall.js writes the page (every tile a plain link or a toy's box); this mounts each
   toy into its box: Paper Garden and Pond Light from wall/toys.js, any other cut-paper toy
   from wall/toys-more.js (loaded only when the page has one). A toy that also opens a
   folder (data-href, the Christmas Card) opens it on a click, as on the front page. */
import { mountGarden, mountPond } from './toys.js';

const boxes = [...document.querySelectorAll('[data-toy]')];
const box = (name) => boxes.find((b) => b.dataset.toy === name) || null;
if (box('garden')) mountGarden(box('garden'));
if (box('pond')) mountPond(box('pond'));
const more = { dandelions: 'mountDandelions', bubbles: 'mountBubbles', snow: 'mountSnow' };
if (boxes.some((b) => more[b.dataset.toy])) {
  import('./toys-more.js').then((m) => {
    for (const b of boxes) if (more[b.dataset.toy] && m[more[b.dataset.toy]]) m[more[b.dataset.toy]](b);
  });
}
for (const fig of document.querySelectorAll('.sb-play[data-href]')) {
  fig.addEventListener('click', (e) => { if (!e.target.closest('a')) location.href = fig.dataset.href; });
}
