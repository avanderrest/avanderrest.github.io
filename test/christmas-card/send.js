/* Sending, end to end in the real page: make a card, take its link, arrive on that link
   (the envelope, the card, turning it to the message), and find "Make your own" at the
   bottom pointing at a clean maker. Then the GIF: made, loaded back by the browser's own
   decoder at the right size, and not a blank picture. */
const C = window.__card;
const problems = [];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
if (C.mode !== 'make') problems.push('a first visit did not open the maker');
C.maker.reset();
C.maker.setScene('cottage');
C.maker.addSticker('snowman');
C.maker.setText('to', 'Gran');
C.maker.setText('msg', 'Merry Christmas ❄️');
C.maker.setText('from', 'Amber');
const link = C.link();
const code = link.split('#card=')[1];
location.hash = 'card=' + code;
await wait(200);
if (C.mode !== 'view') problems.push('the link did not open the card');
const envTo = document.getElementById('env-to').textContent;
if (envTo !== 'To Gran') problems.push('envelope says ' + envTo);
C.openEnvelope();
await wait(900);
if (!C.opened) problems.push('the envelope did not open');
C.turn();
await wait(1400);
if (C.guestSide !== 1) problems.push('the card did not turn to its inside: ' + C.guestSide);
const own = document.getElementById('own');
const ownOk = own && own.offsetParent && /Make your own/.test(own.textContent) && !own.href.includes('#') && own.href.endsWith('/christmas-card/');
if (!ownOk) problems.push('no visible "Make your own" link to the clean maker: ' + (own && own.href));
if (C.guest.card.msg !== 'Merry Christmas ❄️' || C.guest.card.from !== 'Amber') problems.push('the message changed on the way: ' + JSON.stringify(C.guest.card));
// a broken link falls back to the maker
location.hash = 'card=nonsense';
await wait(200);
if (C.mode !== 'make') problems.push('a broken link did not fall back to the maker');
history.replaceState(null, '', location.pathname);

// the GIF
const t0 = performance.now();
const gif = await C.makeGif();
const ms = Math.round(performance.now() - t0);
const url = URL.createObjectURL(gif.blob);
const img = new Image();
const loaded = await new Promise((r) => { img.onload = () => r(true); img.onerror = () => r(false); img.src = url; });
let spread = 0;
if (!loaded) problems.push('the browser could not read the GIF');
else {
  if (img.naturalWidth !== 450 || img.naturalHeight !== 300) problems.push(`GIF is ${img.naturalWidth}x${img.naturalHeight}`);
  const c = document.createElement('canvas'); c.width = 450; c.height = 300;
  const x = c.getContext('2d'); x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, 450, 300).data;
  const seen = new Set();
  for (let i = 0; i < d.length; i += 4 * 37) seen.add((d[i] >> 4) * 256 + (d[i + 1] >> 4) * 16 + (d[i + 2] >> 4));
  spread = seen.size;
  if (spread < 40) problems.push('the GIF looks blank: ' + spread + ' colours');
}
const kb = Math.round(gif.blob.size / 1024);
if (kb > 8000) problems.push('the GIF is too big to send: ' + kb + ' KB');
return JSON.stringify({ pass: !problems.length, detail: (problems.join('; ') || 'link opened, envelope, turned, Make your own found') + ` | link ${link.length} chars; GIF ${kb} KB in ${ms} ms, ${spread} colour buckets` });
