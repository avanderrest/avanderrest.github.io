/* A photograph full size, over the page.

   mountLightbox(photos, { when }) takes the .sb-photo links (each a print linking to its
   journal post) and, while when() is true, opens a tapped one in a <dialog>: the picture
   whole, its title, and "Read the post", which is where the tap went before (and still goes
   when when() is false, with a modifier key, or with JavaScript off). The arrows, a sideways
   swipe or the arrow keys go through all of them; ×, Escape or a tap on the dark round the
   picture closes it. The front page uses it on phones only; photos.html at any width. */

// ---------- constants ----------
const SWIPE = 50;                 // px sideways that turns to the next photo

export function mountLightbox(photos, { when = () => true } = {}) {
  if (!photos.length || !('HTMLDialogElement' in window)) return null;
  const box = document.createElement('dialog');
  box.className = 'sb-lightbox';
  box.setAttribute('aria-label', 'Photograph');
  box.innerHTML = `<button type="button" class="sb-lb-close" aria-label="Close">&times;</button>
    <div class="sb-lb-pic"><img alt=""></div>
    <div class="sb-lb-bar"><button type="button" class="sb-lb-prev" aria-label="Previous photo">&lsaquo;</button>
      <p class="sb-lb-cap"><span></span><br><a>Read the post &rarr;</a></p>
      <button type="button" class="sb-lb-next" aria-label="Next photo">&rsaquo;</button></div>`;
  document.body.append(box);
  const img = box.querySelector('img'), cap = box.querySelector('.sb-lb-cap span'), post = box.querySelector('.sb-lb-cap a');
  const prev = box.querySelector('.sb-lb-prev'), next = box.querySelector('.sb-lb-next');
  let at = 0;
  const show = (i) => {
    at = Math.max(0, Math.min(photos.length - 1, i));
    const p = photos[at], src = p.querySelector('img');
    img.src = src.currentSrc || src.src; img.alt = src.alt;
    cap.textContent = p.title || src.alt; post.href = p.href;
    prev.disabled = at === 0; next.disabled = at === photos.length - 1;
  };
  photos.forEach((p, i) => p.addEventListener('click', (e) => {
    if (!when() || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    show(i);
    box.showModal();
  }));
  prev.addEventListener('click', () => show(at - 1));
  next.addEventListener('click', () => show(at + 1));
  box.querySelector('.sb-lb-close').addEventListener('click', () => box.close());
  box.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') show(at - 1);
    if (e.key === 'ArrowRight') show(at + 1);
  });
  // a sideways swipe anywhere; a still tap on the dark round the picture closes
  let sx = null, sy = 0;
  box.addEventListener('pointerdown', (e) => { sx = e.clientX; sy = e.clientY; });
  box.addEventListener('pointerup', (e) => {
    if (sx == null) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    sx = null;
    if (Math.abs(dx) > SWIPE && Math.abs(dx) > Math.abs(dy) * 1.5) show(at + (dx < 0 ? 1 : -1));
    else if (Math.abs(dx) < 8 && Math.abs(dy) < 8 && e.target.classList.contains('sb-lb-pic')) box.close();
  });
  // back on the page, on the print last looked at (when it is showing)
  box.addEventListener('close', () => { if (photos[at].offsetParent) photos[at].focus(); });
  return box;
}
