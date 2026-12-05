/* The video: recorded as the film plays (about ten seconds), comes out as a file the
   browser itself can play back, the length of the film. */
const C = window.__card;
const v = await C.makeVideo().catch((e) => ({ error: e.message }));
if (v.error) return JSON.stringify({ pass: false, detail: v.error });
const url = URL.createObjectURL(v.blob);
const el = document.createElement('video');
el.muted = true;
const ok = await new Promise((r) => { el.onloadedmetadata = () => r(true); el.onerror = () => r(false); el.src = url; });
// webm from MediaRecorder reports Infinity until sought to the end
if (ok && !isFinite(el.duration)) { el.currentTime = 1e6; await new Promise((r) => { el.ontimeupdate = r; setTimeout(r, 1500); }); }
const dur = el.duration;
const pass = ok && v.blob.size > 50000 && el.videoWidth === 960 && dur > 8 && dur < 12;
return JSON.stringify({ pass, detail: `${v.name}, ${v.blob.type}, ${Math.round(v.blob.size / 1024)} KB, ${el.videoWidth}x${el.videoHeight}, ${dur.toFixed ? dur.toFixed(1) : dur}s` });
