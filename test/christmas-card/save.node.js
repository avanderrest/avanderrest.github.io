/* A card survives its link, and a link cannot sneak anything in.

   Make a card with every field used (emoji and a newline in the message), encode it,
   decode it: the same card. Same scene and seed, same layout. Then hostile and broken
   links: bad base64, a wrong format number, huge numbers, unknown stickers, control
   characters, an over-long message. Each comes back clamped, or as null. */
import { createCard, decode, encode, layout, clean, MAX, dice } from '../../christmas-card/sim.js';

export default function () {
  const problems = [];
  const c = createCard({ rnd: dice(3) });
  c.setScene('woods'); c.setSky('aurora'); c.setSnow(2); c.shuffle();
  for (const k of ['deer', 'star', 'present', 'lamp']) c.addSticker(k);
  c.resizeSticker(2, 1.6); c.flipSticker(1);
  c.setText('to', 'Nan 🎄'); c.setText('msg', 'Merry Christmas!\nLove & hugs ❄️ — «snow»'); c.setText('from', 'Amber');
  c.setFont('story'); c.setInk('holly');
  const code = c.encode();
  const back = decode(code);
  const same = JSON.stringify(back) === JSON.stringify(c.card);
  if (!same) problems.push('round trip differs:\n' + JSON.stringify(c.card) + '\n' + JSON.stringify(back));
  if (JSON.stringify(layout('woods', back.seed)) !== JSON.stringify(c.layout)) problems.push('same seed, different layout');
  if (JSON.stringify(layout('village', 1)) === JSON.stringify(layout('village', 2))) problems.push('two seeds gave one village');

  // the longest card a person can make still makes a usable link
  const big = createCard({ rnd: dice(4) });
  for (let i = 0; i < 40; i++) big.addSticker(['snowman', 'robin', 'tree'][i % 3]);
  big.setText('msg', '🎅'.repeat(1000));
  big.setText('to', 'x'.repeat(100)); big.setText('from', 'y'.repeat(100));
  const bigCode = big.encode();
  if (big.card.stickers.length !== MAX.stickers) problems.push('sticker cap not kept: ' + big.card.stickers.length);
  if (Array.from(big.card.msg).length !== MAX.msg) problems.push('message cap not kept');
  if (JSON.stringify(decode(bigCode)) !== JSON.stringify(big.card)) problems.push('the biggest card did not round trip');

  // broken and hostile links
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const bad = ['', '!!!', 'abc', b64([2, 0, 0]), b64({ a: 1 }), 'A'.repeat(9000)];
  for (const s of bad) if (decode(s) !== null) problems.push('accepted a bad link: ' + s.slice(0, 20));
  const evil = decode(b64([1, 99, -1, 1e30, -5, 7, 'x', null, '<img src=x onerror=alert(1)>\u0007', 'hi\u0000\n\n\n\nthere', 42,
    [[999, 0, 0, 100, 0], [0, 1e9, -1e9, 1e6, 'yes'], 'junk', [3]]]));
  if (!evil) problems.push('a mangled but well-formed link was refused outright');
  else {
    const ok = evil.scene === 'village' && evil.sky === 'dusk' && evil.snow === 1 && evil.font === 'hand' && evil.ink === 'berry'
      && evil.msg === 'hi\n\nthere' && evil.from === '' && !/\u0007/.test(evil.to)
      && evil.stickers.length === 2 && evil.stickers[0].x === 1.5 && evil.stickers[0].y === 0 && evil.stickers[0].s === 2.2 && evil.stickers[0].f === 1;
    if (!ok) problems.push('hostile link not clamped: ' + JSON.stringify(evil));
  }
  if (JSON.stringify(clean(null)) !== JSON.stringify(clean({}))) problems.push('clean(null) differs from clean({})');
  return { pass: !problems.length, detail: problems.join('\n') || `round trip ok; a full card's link is ${code.length} chars, the biggest possible ${bigCode.length}` };
}
