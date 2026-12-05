/* A bot makes cards the way a person would, through the real verbs: scenes, skies,
   rearranging, lights, stickers dropped, dragged, sized, flipped and removed, the message
   typed. Every card it makes must round trip through its link, every sticker must stay
   on the card, and every scene must have a house to light. */
import { createCard, decode, SCENES, SKIES, STICKERS, ASPECT, dice } from '../../christmas-card/sim.js';

export default function () {
  const problems = [];
  let houses = [], longest = 0, toys = 0;
  const seen = new Set();
  for (let seed = 1; seed <= 40; seed++) {
    const R = dice(seed);
    const c = createCard({ rnd: R });
    const pick = (a) => a[Math.floor(R() * a.length)];
    for (let move = 0; move < 60; move++) {
      const r = R();
      if (r < 0.08) c.setScene(pick(SCENES));
      else if (r < 0.14) c.setSky(pick(SKIES));
      else if (r < 0.2) c.shuffle();
      else if (r < 0.32) { const h = c.houseAt(R() * ASPECT, 0.5 + R() * 0.35); if (h >= 0) c.toggleHouse(h); }
      else if (r < 0.5) c.addSticker(pick(Object.keys(STICKERS)));
      else if (r < 0.65 && c.card.stickers.length) { const i = Math.floor(R() * c.card.stickers.length); c.moveSticker(c.raise(i), R() * 2 - 0.25, R() * 1.4 - 0.2); }
      else if (r < 0.72 && c.card.stickers.length) c.resizeSticker(Math.floor(R() * c.card.stickers.length), R() < 0.5 ? 1.15 : 0.87);
      else if (r < 0.76 && c.card.stickers.length) c.flipSticker(Math.floor(R() * c.card.stickers.length));
      else if (r < 0.8 && c.card.stickers.length) c.removeSticker(Math.floor(R() * c.card.stickers.length));
      else if (r < 0.9) c.setText(pick(['to', 'msg', 'from']), 'Merry Christmas '.repeat(1 + Math.floor(R() * 30)));
      else { const i = c.stickerAt(R() * ASPECT, R()); if (i >= 0) c.select(i); }
    }
    for (const s of c.card.stickers) if (s.x < 0 || s.x > ASPECT || s.y < 0 || s.y > 1.1) problems.push(`seed ${seed}: sticker off the card ${JSON.stringify(s)}`);
    // every scene has something to play with, and aiming at each thing hits that thing
    const L = c.layout, aims = [];
    L.houses.forEach((h, i) => aims.push(['house', h.x + h.w / 2, h.top + h.h / 2, i]));
    if (L.tree) { aims.push(['star', L.tree.star.x, L.tree.star.y]); L.baubles.forEach((b, i) => aims.push(['bauble', b.x, b.y, i])); L.presents.forEach((p, i) => aims.push(['present', p.x, p.y - p.h / 2, i])); }
    if (L.fire) { aims.push(['fire', L.fire.x, L.fire.y - 0.05], ['cat', L.cat.x, L.cat.y - 0.04]); L.stockings.forEach((s, i) => aims.push(['stocking', s.x, s.y + s.len / 2, i])); }
    if (L.globe) aims.push(['base', L.base.x, (L.base.top + L.base.bottom) / 2], ['globe', L.globe.x, L.globe.y - L.globe.r * 0.5]);
    if (L.moon) aims.push(['moon', L.moon.x, L.moon.y]);
    if (aims.length < 2) problems.push(`seed ${seed}: ${L.scene} has only ${aims.length} things to play with`);
    for (const [kind, ax, ay, i] of aims) {
      const hit = c.hitAt(ax, ay);
      if (!hit || hit.kind !== kind || (i != null && hit.i !== i)) problems.push(`seed ${seed}: ${L.scene}: aimed at ${kind}${i ?? ''}, hit ${JSON.stringify(hit)}`);
    }
    toys += aims.length;
    for (const h of c.layout.houses) {
      const mid = c.houseAt(h.x + h.w / 2, h.top + h.h / 2);
      if (mid < 0) problems.push(`seed ${seed}: the middle of a house does not pick it`);
    }
    houses.push(c.layout.houses.length);
    seen.add(c.card.scene);
    const code = c.encode();
    longest = Math.max(longest, code.length);
    if (JSON.stringify(decode(code)) !== JSON.stringify(c.card)) problems.push(`seed ${seed}: card did not round trip`);
  }
  return { pass: !problems.length, detail: problems.slice(0, 8).join('\n') || `40 cards made and sent across ${seen.size} scenes; ${toys} taps aimed at things, all hit; longest link code ${longest} chars` };
}
