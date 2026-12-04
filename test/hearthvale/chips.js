/* The stock chips' names, for a finger: a tap on a chip writes every name out and a second
   tap puts them away; Remove stays inside the strip however far the tabs are scrolled. */
const problems = [];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const hud = document.getElementById('hv-hud');
await wait(50);
const chip = document.querySelector('#hv-chips .hv-chip');
const nm = () => getComputedStyle(chip.querySelector('.nm')).display;
if (!chip) problems.push('no stock chip');
else {
  if (nm() !== 'none') problems.push('names show before a tap');
  chip.click();
  // the HUD redraws its chips from scratch every few frames; the names must survive that
  await wait(400);
  const again = document.querySelector('#hv-chips .hv-chip .nm');
  if (!hud.classList.contains('hv-named') || getComputedStyle(again).display === 'none') problems.push('a tap did not show the names');
  document.querySelector('#hv-chips .hv-chip').click();
  if (hud.classList.contains('hv-named')) problems.push('a second tap did not put the names away');
}
const tabs = document.getElementById('hv-tabs');
tabs.scrollLeft = 0;
const rm = tabs.querySelector('.tool').getBoundingClientRect();
const box = tabs.getBoundingClientRect();
if (rm.right > box.right + 1) problems.push(`Remove sticks out of the strip (${Math.round(rm.right)} > ${Math.round(box.right)})`);
return JSON.stringify({ pass: !problems.length, detail: (problems.length ? problems.join(' | ') + ' -- ' : '') + `chip "${chip && chip.textContent.trim()}", Remove at ${Math.round(rm.left)}-${Math.round(rm.right)} of ${Math.round(box.right)}` });
