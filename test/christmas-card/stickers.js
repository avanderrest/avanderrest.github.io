// Every sticker on the sheet draws something, and its tab shows it. The first ten keep their
// places in the list, since a link stores a sticker by its place (old cards must still open).
return (async () => {
  const { STICKERS, STICKER_GROUPS } = await import('/christmas-card/sim.js');
  const { stickerIcon } = await import('/christmas-card/art.js');
  const fail = [];
  const first = ['snowman', 'tree', 'robin', 'present', 'star', 'deer', 'sledge', 'lamp', 'holly', 'stocking'];
  const ks = Object.keys(STICKERS);
  if (ks.slice(0, 10).join() !== first.join()) fail.push('the first ten stickers moved: ' + ks.slice(0, 10).join());
  const counts = {};
  for (const k of ks) {
    const g = STICKERS[k].g;
    if (!STICKER_GROUPS[g]) fail.push(`${k} has no tab (${g})`);
    counts[g] = (counts[g] || 0) + 1;
    let inked = 0;
    try {
      const c = stickerIcon(k, 64), d = c.getContext('2d').getImageData(0, 0, 64, 64).data;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 40) inked++;
    } catch (e) { fail.push(`${k} threw ${e.message}`); }
    if (inked < 150) fail.push(`${k} draws almost nothing (${inked} px)`);
  }
  // each tab lists its own stickers
  for (const b of document.querySelectorAll('#sticker-tabs button')) {
    b.click();
    const shown = [...document.querySelectorAll('#stickers .sticker')].map((s) => s.dataset.k);
    if (shown.length !== counts[b.dataset.v]) fail.push(`tab ${b.dataset.v} shows ${shown.length} of ${counts[b.dataset.v]}`);
  }
  return JSON.stringify({ pass: !fail.length, detail: `${ks.length} stickers in ${Object.keys(counts).length} tabs (${Object.entries(counts).map(([g, n]) => g + ' ' + n).join(', ')})` + (fail.length ? ' | ' + fail.join('; ') : '') });
})();
