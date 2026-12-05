/* The level editor still opens, on the town, with all its art.

   The editor draws its map from her sprites (buildings, shops, trees, grounds, food,
   the pin), which the game itself no longer loads, so deleting art for the game could
   quietly take the editor's with it. Open editor.html?level=town in a frame and check
   its handle is up, the town was rebuilt in its sim, nothing threw, and every picture it
   asked for came back. */
return (async () => {
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;left:-9999px;top:0;width:1200px;height:800px';
  f.src = '/wizz-delivery/editor.html?level=town';
  const errors = [];
  document.body.appendChild(f);
  await new Promise((r) => { f.onload = r; });
  const w = f.contentWindow;
  w.addEventListener('error', (e) => errors.push(e.message));
  let E = null;
  for (let i = 0; i < 50 && !E; i++) { await new Promise((r) => setTimeout(r, 100)); E = w.__editor; }
  await new Promise((r) => setTimeout(r, 500));
  const problems = [];
  if (!E) problems.push('window.__editor never appeared');
  const counts = E ? E.counts() : {};
  if (E && !(counts.houses > 0)) problems.push('the town has no houses in the editor');
  const pngs = w.performance.getEntriesByType('resource').filter((e) => e.name.includes('/wizz-delivery/assets/') && e.name.endsWith('.png'));
  const failed = pngs.filter((e) => e.responseStatus && e.responseStatus !== 200).map((e) => e.name.split('/assets/')[1]);
  if (failed.length) problems.push('pictures missing: ' + failed.join(', '));
  if (pngs.length < 40) problems.push('only ' + pngs.length + ' pictures were asked for');
  if (errors.length) problems.push('errors: ' + errors.join(' | '));
  f.remove();
  return JSON.stringify({
    pass: !problems.length,
    detail: (problems.length ? problems.join('; ') + '; ' : '') + pngs.length + ' pictures fetched, '
      + counts.houses + ' houses, ' + counts.restaurants + ' restaurants',
  });
})();
