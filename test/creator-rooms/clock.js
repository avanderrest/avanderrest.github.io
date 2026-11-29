/* The clock turns by itself: five minutes of day, three of night. The Time button skips. */
const R = window.__rooms;
const problems = [];
const KEY = 'creator-rooms-time';
localStorage.removeItem(KEY);
R.setTime('day');

if (R.clockLengths.day !== 300 || R.clockLengths.night !== 180)
  problems.push(`phase lengths are ${R.clockLengths.day}/${R.clockLengths.night}`);
if (R.ui.timeLeft !== 300) problems.push(`a new day starts with ${R.ui.timeLeft}s left`);

R.advanceClock(299);
if (R.isNight() || Math.abs(R.ui.timeLeft - 1) > 0.001) problems.push(`day did not run down: ${R.ui.timeLeft}`);
R.advanceClock(1);
if (!R.isNight() || Math.abs(R.ui.timeLeft - 180) > 0.001) problems.push(`day did not turn to night: ${R.ui.time} ${R.ui.timeLeft}`);
if (document.getElementById('time-state').textContent !== 'Night') problems.push('the label stayed on Day');
let stored = null;
try { stored = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* report below */ }
if (!stored || stored.t !== 'night' || Math.abs(stored.left - 180) > 0.001)
  problems.push(`night was not saved: ${JSON.stringify(stored)}`);

R.advanceClock(179);
if (!R.isNight() || Math.abs(R.ui.timeLeft - 1) > 0.001) problems.push(`night did not run down: ${R.ui.timeLeft}`);
R.advanceClock(1);
if (R.isNight() || Math.abs(R.ui.timeLeft - 300) > 0.001) problems.push(`night did not turn to day: ${R.ui.time} ${R.ui.timeLeft}`);

// A long pause can cross more than one phase: day -> night -> day, 30s into that day.
R.advanceClock(510);
if (R.isNight() || Math.abs(R.ui.timeLeft - 270) > 0.001)
  problems.push(`a long step crossed the phases wrong: ${R.ui.time} ${R.ui.timeLeft}`);

// The loop drives the same clock, not just the debug helper.
R.setTime('day');
R.step(10);
if (Math.abs(R.ui.timeLeft - 290) > 0.001) problems.push(`step did not advance the clock: ${R.ui.timeLeft}`);

// A click or T restarts the phase it jumps to.
R.advanceClock(100);
R.setTime('night');
if (Math.abs(R.ui.timeLeft - 180) > 0.001) problems.push(`the button did not restart night: ${R.ui.timeLeft}`);

// The clock flips at once, but the loop eases the light across instead of snapping.
R.setTime('day'); R.step(R.light.seconds);
if (R.light.shade > 0.001) problems.push(`day did not finish fading: ${R.light.shade}`);
R.setTime('night');
if (R.light.shade > 0.001) problems.push(`night snapped dark: ${R.light.shade}`);
R.step(R.light.seconds / 2);
if (!(R.light.shade > 0.4 && R.light.shade < 0.6)) problems.push(`dusk was not halfway: ${R.light.shade}`);
R.step(R.light.seconds);
if (R.light.shade < 0.999) problems.push(`night did not finish fading: ${R.light.shade}`);

// A settled night must stay dark. It used to snap back to shade 0 on the next frame and
// climb again, so the sky and torches went light, dark, light while the clock said night.
const settledSky = R.three.scene.background.getHexString();
for (let i = 0; i < 5; i++) R.light.advance(1);
if (R.light.shade < 0.999 || R.three.scene.background.getHexString() !== settledSky)
  problems.push(`a settled night blinked back towards day: shade ${R.light.shade}, sky ${R.three.scene.background.getHexString()}`);

// Night reaches the people without anyone touching the Time button.
R.sim.load([]);
R.setMode('build');
R.pick('corridor'); R.tapCell(5, 10, true);
R.setTool('npc'); R.ui.npc = 'villager'; R.tapCell(5, 10, true);
R.draw();
R.setTime('day');
R.advanceClock(300);
R.animateNpcs(0.05);
if (R.npcStates()[0].night !== true) problems.push('the automatic night did not reach the villagers');

return JSON.stringify({
  pass: !problems.length,
  detail: (problems.length ? problems.join(' | ') + ' -- ' : '') +
    `day ${R.clockLengths.day}s, night ${R.clockLengths.night}s; after a long step ${R.ui.time} ${R.ui.timeLeft}s left`,
});
