(() => {
  const canvas = document.getElementById("pond-canvas");
  const ctx = canvas.getContext("2d");

  const mouse = { x: 0, y: 0, active: false };
  let W = 0;
  let H = 0;

  const FLY_COUNT = 26;
  const flies = [];
  const ripples = [];
  let rippleTimer = 0.8;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = rect.width;
    H = rect.height;
    canvas.width = Math.max(1, Math.round(W * dpr));
    canvas.height = Math.max(1, Math.round(H * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const f of flies) {
      f.x = Math.min(Math.max(f.x, 8), W - 8);
      f.y = Math.min(Math.max(f.y, 8), H - 8);
    }
  }

  function spawnFlies() {
    for (let i = 0; i < FLY_COUNT; i++) {
      flies.push({
        x: Math.random() * W,
        y: Math.random() * H,
        vx: 0,
        vy: 0,
        phase: Math.random() * Math.PI * 2,
        hue: 42 + Math.random() * 34
      });
    }
  }

  function pointerPos(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  // a finger has no hover, so a tap counts too, and the flies keep after the
  // spot for a moment once it lifts
  let leaveTimer = 0;
  function follow(e) {
    clearTimeout(leaveTimer);
    const p = pointerPos(e);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.active = true;
  }
  canvas.addEventListener("pointermove", follow);
  canvas.addEventListener("pointerdown", follow);

  canvas.addEventListener("pointerleave", (e) => {
    clearTimeout(leaveTimer);
    if (e.pointerType === "mouse") mouse.active = false;
    else leaveTimer = setTimeout(() => { mouse.active = false; }, 1200);
  });

  function step(dt) {
    rippleTimer -= dt;
    if (rippleTimer <= 0) {
      rippleTimer = 1.4 + Math.random() * 1.6;
      ripples.push({ x: Math.random() * W, y: Math.random() * H, r: 2, a: 0.3 });
    }
    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i];
      rp.r += 26 * dt;
      rp.a -= 0.12 * dt;
      if (rp.a <= 0) ripples.splice(i, 1);
    }

    for (const f of flies) {
      f.phase += dt * (1.5 + Math.random());
      let ax = (Math.random() - 0.5) * 260;
      let ay = (Math.random() - 0.5) * 260;

      if (mouse.active) {
        const dx = mouse.x - f.x;
        const dy = mouse.y - f.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d > 16 && d < 150) {
          const pull = (1 - d / 150) * 420;
          ax += (dx / d) * pull;
          ay += (dy / d) * pull;
        } else if (d <= 16) {
          ax -= (dx / d) * 500;
          ay -= (dy / d) * 500;
        }
      }

      ax += (W / 2 - f.x) * 0.12;
      ay += (H / 2 - f.y) * 0.12;

      f.vx = (f.vx + ax * dt) * Math.pow(0.55, dt);
      f.vy = (f.vy + ay * dt) * Math.pow(0.55, dt);

      const sp = Math.hypot(f.vx, f.vy);
      if (sp > 70) {
        f.vx = (f.vx / sp) * 70;
        f.vy = (f.vy / sp) * 70;
      }

      f.x += f.vx * dt;
      f.y += f.vy * dt;

      if (f.x < 8) { f.x = 8; f.vx = Math.abs(f.vx) * 0.6; }
      if (f.x > W - 8) { f.x = W - 8; f.vx = -Math.abs(f.vx) * 0.6; }
      if (f.y < 8) { f.y = 8; f.vy = Math.abs(f.vy) * 0.6; }
      if (f.y > H - 8) { f.y = H - 8; f.vy = -Math.abs(f.vy) * 0.6; }
    }
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);

    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#081420");
    bg.addColorStop(1, "#0c2735");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.lineWidth = 1;
    for (const rp of ripples) {
      ctx.strokeStyle = `rgba(148, 210, 255, ${rp.a})`;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (const f of flies) {
      const pulse = 0.5 + 0.5 * Math.sin(f.phase);
      ctx.shadowColor = `hsla(${f.hue}, 95%, 62%, 0.9)`;
      ctx.shadowBlur = 6 + 10 * pulse;
      ctx.fillStyle = `hsla(${f.hue}, 95%, 68%, ${0.35 + 0.6 * pulse})`;
      ctx.beginPath();
      ctx.arc(f.x, f.y, 1.4 + 1.4 * pulse, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;

    if (mouse.active) {
      const halo = ctx.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, 36);
      halo.addColorStop(0, "rgba(255, 232, 160, 0.30)");
      halo.addColorStop(1, "rgba(255, 232, 160, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(mouse.x, mouse.y, 36, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#ffe9a8";
      ctx.beginPath();
      ctx.arc(mouse.x, mouse.y, 5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#fffdf4";
      ctx.beginPath();
      ctx.arc(mouse.x, mouse.y, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    step(dt);
    draw();
    requestAnimationFrame(frame);
  }

  resize();
  spawnFlies();
  window.addEventListener("resize", resize);
  requestAnimationFrame(frame);
})();

(() => {
  const holder = document.getElementById("synth-keys");
  if (!holder) return;

  const NOTES = [
    ["C", 60, 355], ["D", 62, 28], ["E", 64, 52], ["F", 65, 105],
    ["G", 67, 168], ["A", 69, 212], ["B", 71, 262], ["C", 72, 315]
  ];
  const KEYCHARS = ["A", "S", "D", "F", "G", "H", "J", "K"];
  let audio;

  function playNote(midi, btn) {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === "suspended") audio.resume();

    const freq = 440 * Math.pow(2, (midi - 69) / 12);
    const t = audio.currentTime;
    const osc = audio.createOscillator();
    const gain = audio.createGain();

    osc.type = "triangle";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.22, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);

    osc.connect(gain).connect(audio.destination);
    osc.start(t);
    osc.stop(t + 1);

    btn.classList.add("active");
    clearTimeout(btn._keyTimer);
    btn._keyTimer = setTimeout(() => btn.classList.remove("active"), 160);
  }

  const keyMap = {};
  NOTES.forEach(([label, midi, hue], i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "key";
    btn.style.setProperty("--h", hue);
    const name = document.createElement("span");
    name.textContent = label;
    const kbd = document.createElement("kbd");
    kbd.textContent = KEYCHARS[i];
    btn.append(name, kbd);
    btn.addEventListener("pointerdown", () => playNote(midi, btn));
    holder.appendChild(btn);
    keyMap[KEYCHARS[i]] = [midi, btn];
  });

  document.addEventListener("keydown", (e) => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = (e.target.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea") return;
    const hit = keyMap[e.key.toUpperCase()];
    if (hit) playNote(hit[0], hit[1]);
  });
})();

function watchVisible(el, cb) {
  if (typeof IntersectionObserver === "undefined") {
    cb(true);
    return;
  }
  const io = new IntersectionObserver(
    (entries) => entries.forEach((en) => cb(en.isIntersecting)),
    { rootMargin: "60px" }
  );
  io.observe(el);
}

(() => {
  const canvas = document.getElementById("murmur-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");

  const pointer = { x: 0, y: 0, active: false };
  const birds = [];
  const stars = [];
  const N = 88;
  let W = 0;
  let H = 0;
  let seen = true;
  let t = Math.random() * 100;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = rect.width;
    H = rect.height;
    canvas.width = Math.max(1, Math.round(W * dpr));
    canvas.height = Math.max(1, Math.round(H * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function pointerPos(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  // a finger has no hover, so a tap counts too, and the flock keeps clear of
  // the spot for a moment once it lifts
  let leaveTimer = 0;
  function follow(e) {
    clearTimeout(leaveTimer);
    const p = pointerPos(e);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.active = true;
  }
  canvas.addEventListener("pointermove", follow);
  canvas.addEventListener("pointerdown", follow);

  canvas.addEventListener("pointerleave", (e) => {
    clearTimeout(leaveTimer);
    if (e.pointerType === "mouse") pointer.active = false;
    else leaveTimer = setTimeout(() => { pointer.active = false; }, 1200);
  });

  function spawn() {
    for (let i = 0; i < N; i++) {
      const ang = Math.random() * Math.PI * 2;
      const sp = 60 + Math.random() * 50;
      birds.push({
        x: Math.random() * W,
        y: Math.random() * H,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        ph: Math.random() * Math.PI * 2
      });
    }
    for (let i = 0; i < 26; i++) {
      stars.push({
        x: Math.random(),
        y: Math.random() * 0.55,
        r: 0.5 + Math.random() * 0.9,
        ph: Math.random() * Math.PI * 2
      });
    }
  }

  function step(dt) {
    t += dt;
    const ax = W * (0.5 + 0.36 * Math.sin(t * 0.21) + 0.14 * Math.sin(t * 0.53 + 2));
    const ay = H * (0.5 + 0.3 * Math.cos(t * 0.17) + 0.12 * Math.sin(t * 0.47));

    for (let i = 0; i < N; i++) {
      const b = birds[i];
      let fx = (ax - b.x) * 0.55;
      let fy = (ay - b.y) * 0.55;
      let sx = 0;
      let sy = 0;
      let alx = 0;
      let aly = 0;
      let cnt = 0;

      for (let j = 0; j < N; j++) {
        if (j === i) continue;
        const o = birds[j];
        const dx = o.x - b.x;
        const dy = o.y - b.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > 2500) continue;
        const d = Math.sqrt(d2) || 1;
        if (d < 26) {
          const push = (26 - d) / 26;
          sx -= (dx / d) * push * 300;
          sy -= (dy / d) * push * 300;
        }
        alx += o.vx;
        aly += o.vy;
        cnt++;
      }
      if (cnt) {
        fx += ((alx / cnt) - b.vx) * 1.15;
        fy += ((aly / cnt) - b.vy) * 1.15;
      }
      fx += sx;
      fy += sy;

      if (pointer.active) {
        const dx = b.x - pointer.x;
        const dy = b.y - pointer.y;
        const d = Math.hypot(dx, dy);
        if (d < 130 && d > 0.01) {
          const push = (1 - d / 130) * 1600;
          fx += (dx / d) * push;
          fy += (dy / d) * push;
        }
      }

      b.vx += fx * dt;
      b.vy += fy * dt;
      const sp = Math.hypot(b.vx, b.vy);
      if (sp > 165) {
        b.vx *= 165 / sp;
        b.vy *= 165 / sp;
      } else if (sp < 46 && sp > 0.01) {
        b.vx *= 46 / sp;
        b.vy *= 46 / sp;
      }

      const ex = (W / 2 - b.x) / (W * 0.47);
      const ey = (H / 2 - b.y) / (H * 0.47);
      if (ex * ex + ey * ey > 1) {
        b.vx += ex * 240 * dt;
        b.vy += ey * 240 * dt;
      }

      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.ph += dt * (13 + sp * 0.08);
    }
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#0b1322");
    bg.addColorStop(0.65, "#171430");
    bg.addColorStop(1, "#221838");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    for (const s of stars) {
      ctx.globalAlpha = 0.25 + 0.3 * (0.5 + 0.5 * Math.sin(t * 1.7 + s.ph));
      ctx.fillStyle = "#dfe6f0";
      ctx.beginPath();
      ctx.arc(s.x * W, s.y * H, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    const moonGlow = ctx.createRadialGradient(W * 0.83, H * 0.2, 0, W * 0.83, H * 0.2, 34);
    moonGlow.addColorStop(0, "rgba(226, 232, 244, 0.32)");
    moonGlow.addColorStop(1, "rgba(226, 232, 244, 0)");
    ctx.fillStyle = moonGlow;
    ctx.beginPath();
    ctx.arc(W * 0.83, H * 0.2, 34, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineWidth = 1.3;
    ctx.lineCap = "round";
    for (const b of birds) {
      const sp = Math.hypot(b.vx, b.vy);
      const len = (3.4 + sp * 0.02) * (1 + 0.28 * Math.sin(b.ph));
      const ux = b.vx / (sp || 1);
      const uy = b.vy / (sp || 1);
      ctx.strokeStyle = `rgba(226, 232, 240, ${0.5 + 0.35 * Math.sin(b.ph * 0.53)})`;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x - ux * len, b.y - uy * len);
      ctx.stroke();
    }

    if (pointer.active) {
      ctx.strokeStyle = "rgba(255, 176, 120, 0.55)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(pointer.x, pointer.y, 9, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  resize();
  spawn();
  window.addEventListener("resize", resize);
  watchVisible(canvas, (v) => { seen = v; });
  let last = performance.now();
  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (seen) {
      step(dt);
      draw();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();

(() => {
  const canvas = document.getElementById("frog-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");

  const pads = [
    { fx: 0.16, fy: 0.48 },
    { fx: 0.52, fy: 0.78 },
    { fx: 0.84, fy: 0.36 },
    { fx: 0.44, fy: 0.18 }
  ];
  const frog = { pi: 0, x: 0, y: 0, angle: 0, hop: null, squash: 0, tongue: 0, tongueTo: null, bubble: null, air: 0 };
  const flies = [];
  const ripples = [];
  const sparks = [];
  let W = 0;
  let H = 0;
  let seen = true;
  let time = 0;
  let spawnT = 2.5;

  function padPos(i) {
    return { x: pads[i].fx * W, y: pads[i].fy * H };
  }

  function padR() {
    return Math.min(W, H) * 0.135 + 6;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = rect.width;
    H = rect.height;
    canvas.width = Math.max(1, Math.round(W * dpr));
    canvas.height = Math.max(1, Math.round(H * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!frog.x) {
      const c = padPos(frog.pi);
      frog.x = c.x;
      frog.y = c.y;
    }
  }

  function pointerPos(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  canvas.addEventListener("pointerdown", (e) => {
    const p = pointerPos(e);
    ripples.push({ x: p.x, y: p.y, r: 2, a: 0.38 });
    let best = -1;
    let bd = padR() + 16;
    pads.forEach((pd, i) => {
      const c = padPos(i);
      const d = Math.hypot(c.x - p.x, c.y - p.y);
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    if (best >= 0 && best !== frog.pi && !frog.hop) {
      const c = padPos(best);
      const dist = Math.hypot(c.x - frog.x, c.y - frog.y);
      frog.angle = Math.atan2(c.y - frog.y, c.x - frog.x);
      frog.hop = {
        fx: frog.x,
        fy: frog.y,
        tx: c.x,
        ty: c.y,
        ti: best,
        t: 0,
        dur: 0.45 + dist / 700,
        h: 18 + dist * 0.2
      };
      ripples.push({ x: frog.x, y: frog.y, r: 2, a: 0.35 });
    }
  });

  function step(dt) {
    time += dt;

    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i];
      rp.r += 22 * dt;
      rp.a -= 0.4 * dt;
      if (rp.a <= 0) ripples.splice(i, 1);
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      sparks[i].a -= dt * 1.6;
      if (sparks[i].a <= 0) sparks.splice(i, 1);
    }

    frog.squash = Math.max(0, frog.squash - dt * 3);
    if (frog.tongue > 0) frog.tongue -= dt;
    if (frog.bubble) {
      frog.bubble.t -= dt;
      if (frog.bubble.t <= 0) frog.bubble = null;
    }

    if (frog.hop) {
      const hp = frog.hop;
      hp.t += dt / hp.dur;
      if (hp.t >= 1) {
        frog.x = hp.tx;
        frog.y = hp.ty;
        frog.pi = hp.ti;
        frog.squash = 1;
        frog.air = 0;
        ripples.push({ x: frog.x, y: frog.y, r: 3, a: 0.42 });
        if (Math.random() < 0.5) frog.bubble = { text: "ribbit.", t: 1.3 };
        frog.hop = null;
      } else {
        const e = hp.t * hp.t * (3 - 2 * hp.t);
        frog.x = hp.fx + (hp.tx - hp.fx) * e;
        frog.y = hp.fy + (hp.ty - hp.fy) * e;
        frog.air = Math.sin(hp.t * Math.PI) * hp.h;
      }
    } else {
      frog.air = 0;
      const c = padPos(frog.pi);
      frog.x += (c.x - frog.x) * Math.min(1, dt * 6);
      frog.y += (c.y - frog.y) * Math.min(1, dt * 6);
    }

    spawnT -= dt;
    if (spawnT <= 0 && flies.length === 0) {
      spawnT = 4 + Math.random() * 4;
      const side = Math.random() < 0.5 ? -14 : W + 14;
      flies.push({
        x: side,
        y: H * (0.2 + Math.random() * 0.55),
        vx: (side < 0 ? 1 : -1) * (26 + Math.random() * 18),
        ph: Math.random() * 6
      });
    }
    for (let i = flies.length - 1; i >= 0; i--) {
      const fl = flies[i];
      fl.x += fl.vx * dt;
      fl.y += Math.sin(time * 6 + fl.ph) * 12 * dt;
      if (fl.x < -24 || fl.x > W + 24) flies.splice(i, 1);
    }

    if (frog.tongueTo && frog.tongue <= 0.07) {
      sparks.push({ x: frog.tongueTo.x, y: frog.tongueTo.y, a: 0.9 });
      ripples.push({ x: frog.tongueTo.x, y: frog.tongueTo.y, r: 1.5, a: 0.3 });
      flies.length = 0;
      frog.bubble = { text: "gulp.", t: 1 };
      frog.tongueTo = null;
    }

    if (!frog.hop && frog.tongue <= 0 && frog.tongueTo === null && flies.length) {
      const fl = flies[0];
      if (Math.hypot(fl.x - frog.x, fl.y - frog.y) < 36) {
        frog.tongue = 0.14;
        frog.tongueTo = { x: fl.x, y: fl.y };
      }
    }
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#0a1c29");
    bg.addColorStop(1, "#0d2b3a");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.lineWidth = 1;
    for (const rp of ripples) {
      ctx.strokeStyle = `rgba(148, 210, 255, ${rp.a})`;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    const pr = padR();
    pads.forEach((pd, i) => {
      const px = pd.fx * W;
      const py = pd.fy * H;
      const pa = i * 1.7 + 0.6;
      ctx.fillStyle = "#173e33";
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.arc(px, py, pr, pa + 0.32, pa - 0.32 + Math.PI * 2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(148, 210, 255, 0.12)";
      ctx.beginPath();
      ctx.arc(px, py, pr - 1.5, pa + 0.45, pa + 2.1);
      ctx.stroke();
    });

    for (const fl of flies) {
      const pulse = 0.6 + 0.4 * Math.sin(time * 9 + fl.ph);
      const halo = ctx.createRadialGradient(fl.x, fl.y, 0, fl.x, fl.y, 9);
      halo.addColorStop(0, `rgba(232, 197, 106, ${0.35 * pulse})`);
      halo.addColorStop(1, "rgba(232, 197, 106, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(fl.x, fl.y, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffd97a";
      ctx.beginPath();
      ctx.arc(fl.x, fl.y, 1.7, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const s of sparks) {
      ctx.strokeStyle = `rgba(232, 197, 106, ${s.a})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(s.x, s.y, (0.9 - s.a) * 16 + 3, 0, Math.PI * 2);
      ctx.stroke();
    }

    const size = 13;
    const airY = frog.air;
    ctx.fillStyle = `rgba(0, 0, 0, ${0.18 * Math.max(0.15, 1 - airY / 70)})`;
    ctx.beginPath();
    ctx.ellipse(frog.x + 1, frog.y + 3, size * Math.max(0.5, 1 - airY / 90), size * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(frog.x, frog.y - airY);
    ctx.rotate(frog.angle);
    const sq = frog.squash;
    const st = frog.hop ? 0.12 : 0;
    ctx.scale(1 + sq * 0.28 - st, 1 - sq * 0.3 + st);
    ctx.fillStyle = "#3f7d4e";
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(-size * 0.5, side * size * 0.66, size * 0.5, size * 0.24, side * 0.85, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#57a56a";
    ctx.beginPath();
    ctx.ellipse(0, 0, size, size * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(233, 240, 220, 0.35)";
    ctx.beginPath();
    ctx.ellipse(size * 0.18, 0, size * 0.55, size * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const side of [-1, 1]) {
      const ex = Math.cos(side * 0.55) * size * 0.74;
      const ey = Math.sin(side * 0.55) * size * 0.74;
      ctx.fillStyle = "#57a56a";
      ctx.beginPath();
      ctx.arc(ex, ey, size * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#17251c";
      ctx.beginPath();
      ctx.arc(ex + Math.cos(frog.angle) * size * 0.07, ey + Math.sin(frog.angle) * size * 0.07, size * 0.13, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#3f7d4e";
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(Math.cos(side * 1.2) * size * 0.95, Math.sin(side * 1.2) * size * 0.95, size * 0.15, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    if (frog.tongue > 0 && frog.tongueTo) {
      const mx = frog.x + Math.cos(frog.angle) * size;
      const my = frog.y - airY + Math.sin(frog.angle) * size;
      ctx.strokeStyle = "#ff8fa3";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(mx, my);
      ctx.lineTo(frog.tongueTo.x, frog.tongueTo.y);
      ctx.stroke();
      ctx.fillStyle = "#ff8fa3";
      ctx.beginPath();
      ctx.arc(frog.tongueTo.x, frog.tongueTo.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    if (frog.bubble) {
      const alpha = Math.min(1, frog.bubble.t * 2);
      const bx = frog.x + Math.cos(frog.angle) * size * 1.6;
      const by = frog.y - airY + Math.sin(frog.angle) * size * 1.6 - 10;
      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.7)";
      ctx.shadowBlur = 4;
      ctx.font = "italic 10px ui-sans-serif, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = `rgba(238, 232, 213, ${alpha})`;
      ctx.fillText(frog.bubble.text, bx, by);
      ctx.restore();
    }
  }

  resize();
  window.addEventListener("resize", resize);
  watchVisible(canvas, (v) => { seen = v; });
  let last = performance.now();
  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (seen) {
      step(dt);
      draw();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();

(() => {
  const canvas = document.getElementById("bokeh-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");

  const pointer = { x: 0, y: 0, active: false };
  const orbs = [];
  const pulses = [];
  const HUES = [38, 48, 190, 205, 170, 320];
  let W = 0;
  let H = 0;
  let seen = true;
  let time = 0;

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function addOrb(x, y, born) {
    orbs.push({
      x: x !== undefined ? x : Math.random() * W,
      y: y !== undefined ? y : Math.random() * H,
      r: 9 + Math.random() * 20,
      hue: pick(HUES),
      vx: (Math.random() - 0.5) * 11,
      vy: (Math.random() - 0.5) * 11,
      ph: Math.random() * Math.PI * 2,
      s: 0,
      born
    });
    if (orbs.length > 44) orbs.shift();
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = rect.width;
    H = rect.height;
    canvas.width = Math.max(1, Math.round(W * dpr));
    canvas.height = Math.max(1, Math.round(H * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function pointerPos(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  canvas.addEventListener("pointermove", (e) => {
    const p = pointerPos(e);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.active = true;
  });

  canvas.addEventListener("pointerleave", () => {
    pointer.active = false;
  });

  canvas.addEventListener("pointerdown", (e) => {
    const p = pointerPos(e);
    pulses.push({ x: p.x, y: p.y, r: 4, a: 0.5 });
    addOrb(p.x, p.y, time);
  });

  function step(dt) {
    time += dt;
    for (let i = pulses.length - 1; i >= 0; i--) {
      pulses[i].r += 44 * dt;
      pulses[i].a -= 1.3 * dt;
      if (pulses[i].a <= 0) pulses.splice(i, 1);
    }
    for (const o of orbs) {
      o.x += o.vx * dt + Math.sin(time * 0.5 + o.ph) * 3 * dt;
      o.y += o.vy * dt + Math.cos(time * 0.4 + o.ph) * 3 * dt;
      const m = o.r * 1.9;
      if (o.x < -m) o.x = W + m;
      if (o.x > W + m) o.x = -m;
      if (o.y < -m) o.y = H + m;
      if (o.y > H + m) o.y = -m;
      let target = 0;
      if (pointer.active) {
        target = Math.max(0, 1 - Math.hypot(pointer.x - o.x, pointer.y - o.y) / 150);
      }
      o.s += (target - o.s) * Math.min(1, dt * 6);
    }
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#070d14";
    ctx.fillRect(0, 0, W, H);

    const warm = ctx.createRadialGradient(W / 2, H * 0.45, 0, W / 2, H * 0.45, Math.max(W, H) * 0.65);
    warm.addColorStop(0, "rgba(64, 54, 36, 0.32)");
    warm.addColorStop(1, "rgba(64, 54, 36, 0)");
    ctx.fillStyle = warm;
    ctx.fillRect(0, 0, W, H);

    ctx.globalCompositeOperation = "lighter";
    for (const o of orbs) {
      const sc = o.born < 0 ? 1 : Math.min(1, (time - o.born) / 0.4);
      const R = (o.r + (3.5 + o.r * 0.14 - o.r) * o.s) * sc;
      const A = (0.09 + o.r * 0.004) + (0.62 - (0.09 + o.r * 0.004)) * o.s;
      ctx.fillStyle = `hsla(${o.hue}, 70%, 60%, ${A * 0.3})`;
      ctx.beginPath();
      ctx.arc(o.x, o.y, R * 1.75, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `hsla(${o.hue}, 80%, 72%, ${A})`;
      ctx.beginPath();
      ctx.arc(o.x, o.y, R, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const pu of pulses) {
      ctx.strokeStyle = `hsla(45, 80%, 70%, ${pu.a})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(pu.x, pu.y, pu.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = "source-over";

    if (pointer.active) {
      ctx.strokeStyle = "rgba(238, 232, 213, 0.45)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(pointer.x, pointer.y, 15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "rgba(238, 232, 213, 0.6)";
      ctx.beginPath();
      ctx.arc(pointer.x, pointer.y, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  resize();
  for (let i = 0; i < 30; i++) addOrb(undefined, undefined, -9);
  window.addEventListener("resize", resize);
  watchVisible(canvas, (v) => { seen = v; });
  let last = performance.now();
  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (seen) {
      step(dt);
      draw();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();

(() => {
  const tile = document.getElementById("weather-widget");
  if (!tile) return;
  const daysEl = document.getElementById("wx-days");
  const form = document.getElementById("wx-form");
  const input = document.getElementById("wx-place");
  const locateBtn = document.getElementById("wx-locate");
  const dateEl = document.getElementById("wx-date");
  const prevBtn = document.getElementById("wx-prev");
  const nextBtn = document.getElementById("wx-next");
  const canvas = document.getElementById("wx-canvas");
  const ctx = canvas.getContext("2d");

  // Where the forecast lands when the visitor won't, or can't, share a location.
  const DEFAULT_PLACE = { name: "London, UK", lat: 51.5072, lon: -0.1276 };
  const STORE_KEY = "wx-place";
  const DAYS = 7;
  // The hours someone is likely to be out, 8am to 10pm. The scene shows the
  // weather they'll mostly get in them; the girl is dressed for the worst of it.
  // Open-Meteo's daily code is the worst hour of all 24, so a shower at 3am
  // used to paint the whole day wet.
  const OUT_FROM = 8;
  const OUT_TO = 22;

  const CODES = {
    0: "Clear sky", 1: "Mainly clear", 2: "Partly cloudy", 3: "Overcast",
    45: "Fog", 48: "Freezing fog",
    51: "Light drizzle", 53: "Drizzle", 55: "Heavy drizzle", 56: "Freezing drizzle", 57: "Freezing drizzle",
    61: "Light rain", 63: "Rain", 65: "Heavy rain", 66: "Freezing rain", 67: "Freezing rain",
    71: "Light snow", 73: "Snow", 75: "Heavy snow", 77: "Snow grains",
    80: "Light showers", 81: "Showers", 82: "Heavy showers", 85: "Snow showers", 86: "Snow showers",
    95: "Thunderstorm", 96: "Storm with hail", 99: "Storm with hail"
  };

  function describe(code) {
    return CODES[code] || "Changeable";
  }

  function isSnow(code) {
    return (code >= 71 && code <= 77) || code === 85 || code === 86;
  }

  function isWet(code) {
    return code >= 51 && code <= 99 && !isSnow(code);
  }

  // One word for the sky, which picks the scene, the icon and the palette.
  function skyKind(code) {
    if (code === 0) return "clear";
    if (code === 1) return "mostly";
    if (code === 2) return "partly";
    if (code === 3) return "overcast";
    if (code === 45 || code === 48) return "fog";
    if (code >= 95) return "storm";
    if (isSnow(code)) return "snow";
    if (code >= 51 && code <= 57) return "drizzle";
    if (code >= 51) return "rain";
    return "partly";
  }

  // What to be ready for, from the worst of the hours out: any real rain in
  // them means a raincoat even when the scene is mostly sunny.
  function readyFor(d) {
    const snowy = isSnow(d.worst);
    const rainy = !snowy && (d.rainProb >= 60 || d.rainSum >= 3 || d.wetHours >= 3);
    const maybeRain = !snowy && !rainy && (d.rainProb >= 35 || d.rainSum >= 0.5 || d.wetHours > 0);
    return { snowy, rainy, maybeRain };
  }

  // One hour good for a kite: a steady 15-40 km/h, dry and clear of fog and
  // thunder. Most kites climb from about 15, and past 40 they are a fight.
  function kiteHour(code, wind, prob) {
    return wind >= 15 && wind < 40 && prob < 35 && !isWet(code) && !isSnow(code) &&
      code !== 45 && code !== 48;
  }

  // A kite day is one where most of the hours out are good for it, not just
  // the breeziest one, and no rain threatens. Never after dark.
  function kiteDay(d, evening) {
    const r = readyFor(d);
    return !evening && !r.rainy && !r.maybeRain && !r.snowy &&
      d.kiteHours >= 3 && d.kiteHours * 2 >= d.hours;
  }

  function whatToWear(d) {
    const feel = d.appMax;
    const morning = d.appMin;
    const main = wardrobeFor(feel)[1];

    const extras = [];
    const windy = d.wind >= 40;
    const breezy = d.wind >= 25 && !windy;
    const { snowy, rainy, maybeRain } = readyFor(d);

    if (snowy) extras.push("Boots with grip.");
    if (rainy && windy) extras.push("Wet and windy: hooded raincoat, leave the brolly.");
    else if (rainy) extras.push("Umbrella and shoes that can take a puddle.");
    else if (maybeRain) extras.push("Pack a brolly just in case.");
    else if (windy) extras.push("Windproof layer, it'll be blowy.");
    else if (breezy) extras.push("A breezy one, bring a windbreaker.");

    if (morning < feel - 7 && feel >= 10) extras.push("Chilly start, take a layer you can shed.");
    if (d.uv >= 6) extras.push("Sunscreen and sunglasses.");
    else if (d.uv >= 3 && !rainy) extras.push("Sunglasses wouldn't hurt.");

    return { main, extras: extras.slice(0, 2) };
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  }

  // ---------- scene ----------
  // Her painted park in the day's weather, the girl dressed for it walking the
  // path, and a low-res canvas on top that keeps the weather moving.
  const sceneEl = document.getElementById("wx-scene");
  const bgEl = document.getElementById("wx-bg");
  const girlEl = document.getElementById("wx-girl");
  // She is a paper doll: her body, then each thing she wears as its own
  // picture (images/weather/doll/, from notes/weather-assets/doll.py). Every
  // layer is the same size with the garment already in place on her, so they
  // just stack. Hair to toes she is this share of the scene's height --
  // measured off the paintings: the benches are ~18% of the height with their
  // feet ~76% down; someone beside one would be ~1.8x as tall, and she stands
  // nearer, at the front of the path, where it is ~1.7x as wide.
  const GIRL_H = 55;
  const DOLL_TALL = 594 / 551;     // the layers' box over her, hat room and soles included
  // Which layer each piece is. Long sleeves ("+") are stretched to reach her
  // wrists; a top under a "+" coat is trimmed to it. Some tops come with
  // their own bottoms.
  const DOLL = {
    beanie: "hat", cap: "hat", sunhat: "hat", earmuffs: "hat",
    puffer: "outer+", trench: "outer+", denim: "outer+", gilet: "outer", khaki: "outer+",
    bomber: "outer+", fleece: "outer+", raincoat: "outer+", cardigan: "outer+",
    jumper: "top+", cable: "top+", flannel: "top+", stripes: "top+", tank: "top",
    blouse: "top", sundress: "top", dungarees: "top+", mint: "top+", tee: "top",
    "floral-top": "top", gingham: "top", "tee-grey": "top", "tee-stripe": "top", camisole: "top",
    skirt: "legs", jeans: "legs", "jeans-dark": "legs", chinos: "legs", cords: "legs",
    "white-socks": "socks", "grey-socks": "socks",
    "chelsea-tan": "shoes", trainers: "shoes", ballet: "shoes", boots: "shoes", chelsea: "shoes",
    sandals: "shoes", loafers: "shoes", "white-flats": "shoes", "mary-janes": "shoes", "hi-tops": "shoes"
  };
  const DOLL_ORDER = ["socks", "shoes", "legs", "top", "outer", "head", "hat"];
  // Things she holds, drawn behind her, and the class that sizes each one's box.
  const HELD = { umbrella: "wx-brolly", kite: "wx-kite" };
  // ...and the parts of them drawn in front of her: the umbrella's pole
  // crosses the edge of her sleeve.
  const HELD_FRONT = { umbrella: "umbrella-pole" };
  const LAYER_BOX = { umbrella: "wx-brolly", "umbrella-pole": "wx-brolly", kite: "wx-kite" };
  // What to wear, coldest first, by how warm the day feels: the advice line,
  // and the looks that match it -- one is picked per date, so a run of similar
  // days doesn't repeat her clothes. They share a row so the picture always
  // shows what the words say. Boots on cold days; summer looks leave her feet bare.
  const WARDROBE = [
    [3, "Heavy coat, hat, gloves and a scarf.",
      ["jeans-dark grey-socks boots jumper puffer beanie", "jeans-dark grey-socks boots cable puffer earmuffs"]],
    [8, "Warm coat and a scarf. Layer up.",
      ["jeans grey-socks chelsea jumper trench", "cords grey-socks boots cable trench", "jeans-dark grey-socks boots jumper fleece beanie"]],
    [13, "A proper jacket or a thick jumper.",
      ["cords grey-socks chelsea flannel khaki", "jeans white-socks trainers tee-grey khaki", "jeans-dark grey-socks loafers jumper gilet"]],
    [18, "Light jacket or a hoodie.",
      ["chinos white-socks trainers tee denim", "skirt white-socks mary-janes tee-stripe bomber", "jeans white-socks hi-tops flannel", "jeans white-socks white-flats floral-top cardigan"]],
    [23, "Long sleeves or a tee with jeans.",
      ["jeans white-socks trainers tee-stripe", "jeans white-socks hi-tops tee", "jeans white-socks loafers tee-grey", "stripes white-socks white-flats", "dungarees white-socks trainers"]],
    [28, "T-shirt and something light on the legs.",
      ["sundress", "mint", "blouse", "skirt gingham", "skirt tee-stripe"]],
    [99, "Loose, light fabrics. Stay in the shade.",
      ["tank cap", "sundress sunhat", "blouse sunhat", "skirt camisole"]]
  ];
  function wardrobeFor(feel) {
    return WARDROBE.find(([below]) => feel < below);
  }
  // Rain means the hooded raincoat, over something for a cold or a mild day.
  const RAIN_LOOKS = { cold: "jeans-dark grey-socks boots cable raincoat", mild: "jeans white-socks chelsea tee raincoat" };

  function dayPick(list, date) {
    let h = 0;
    for (const c of date) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return list[h % list.length];
  }

  // Autumn by the calendar, whichever half of the world the place is in.
  function isAutumn(d) {
    const m = +d.date.slice(5, 7);
    return place.lat < 0 ? m === 4 || m === 5 : m === 10 || m === 11;
  }

  function look(d, evening) {
    // The park and the moving weather follow the typical sky; her clothes
    // follow the worst of the day.
    const kind = skyKind(d.code);
    const snowy = isSnow(d.code);
    const rainy = !snowy && isWet(d.code);
    const ready = readyFor(d);
    const windy = d.wind >= 25;
    const feel = d.appMax;

    let park;
    if (snowy) park = "snow";
    else if (kind === "storm") park = "storm";
    else if (rainy) park = "rain";
    else if (kind === "fog") park = "fog";
    else if (d.wind >= 50) park = "gale";
    else if (windy) park = kind === "overcast" ? "gusty" : "breezy";
    else if (kind === "overcast") park = "overcast";
    else if (evening) park = "dusk";
    else if (isAutumn(d)) park = "autumn";
    else park = kind;

    const fair = kind === "clear" || kind === "mostly" || kind === "partly";
    let girl = dayPick(wardrobeFor(feel)[2], d.date);
    if (ready.rainy) {
      girl = feel < 13 ? RAIN_LOOKS.cold : RAIN_LOOKS.mild;
      // An umbrella when it rains most of the day, but not in a wind that
      // would turn it inside out: then it's the hood alone.
      if (rainy && d.wind < 40) girl += " umbrella";
    } else if (ready.snowy) girl = dayPick(WARDROBE[0][2], d.date);
    else {
      if (fair && d.uv >= 6 && !/cap|hat|beanie|earmuffs/.test(girl)) girl += " sunhat";
      if (kiteDay(d, evening)) girl += " kite";
    }

    let fx = "";
    if (snowy) fx = "snow";
    else if (kind === "storm") fx = "storm";
    else if (rainy) fx = kind === "drizzle" ? "drizzle" : "rain";
    else if (kind === "fog") fx = "fog";
    else if (windy) fx = "wind";
    return { kind, park, girl, fx };
  }

  // ---------- pixel helpers (the icon, and the moving weather) ----------
  const CLOUD_PAL = {
    clear: ["#ffffff", "#dfe7ee"], mostly: ["#ffffff", "#dfe7ee"], partly: ["#ffffff", "#dfe7ee"],
    overcast: ["#d5dbe0", "#aeb7bf"], fog: ["#dfe3e6", "#c3c9ce"], snow: ["#e4e9ee", "#c2cad2"],
    drizzle: ["#b9c2ca", "#98a2ab"], rain: ["#8b95a0", "#6b747e"], storm: ["#5d6570", "#454c55"]
  };
  const ICON_CLOUD = [
    "...###....",
    ".######...",
    "#########.",
    "##########",
    ".ssssssss."
  ];

  function painter(g) {
    return (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.floor(x), Math.floor(y), w, h); };
  }

  function sprite(P, rows, x, y, pal) {
    for (let r = 0; r < rows.length; r++) {
      for (let c = 0; c < rows[r].length; c++) {
        const col = pal[rows[r][c]];
        if (col) P(x + c, y + r, 1, 1, col);
      }
    }
  }

  function drawSun(P, x, y) {
    const Y = "#ffd34d";
    P(x - 2, y - 3, 5, 7, Y);
    P(x - 3, y - 2, 7, 5, Y);
    P(x - 1, y - 2, 2, 1, "#fff1a8");
    P(x, y - 6, 1, 2, Y); P(x, y + 5, 1, 2, Y); P(x - 6, y, 2, 1, Y); P(x + 5, y, 2, 1, Y);
  }

  function drawIcon(el, kind) {
    const g = el.getContext("2d");
    g.clearRect(0, 0, 16, 16);
    const Q = painter(g);
    const [cMain, cShade] = CLOUD_PAL[kind];
    const cloud = (x, y) => sprite(Q, ICON_CLOUD, x, y, { "#": cMain, s: cShade });
    if (kind === "clear" || kind === "mostly") drawSun(Q, 8, 8);
    if (kind === "mostly") sprite(Q, ICON_CLOUD, 7, 10, { "#": "#ffffff", s: "#dfe7ee" });
    if (kind === "partly") { drawSun(Q, 6, 6); cloud(5, 9); }
    if (kind === "overcast") { sprite(Q, ICON_CLOUD, 5, 3, { "#": "#aeb7bf", s: "#8b95a0" }); cloud(1, 7); }
    if (kind === "fog") { Q(1, 5, 11, 2, "#c3c9ce"); Q(4, 8, 11, 2, "#dfe3e6"); Q(1, 11, 11, 2, "#c3c9ce"); }
    if (kind === "drizzle" || kind === "rain" || kind === "storm" || kind === "snow") cloud(3, 2);
    if (kind === "drizzle") { Q(5, 9, 1, 2, "#7fb7e8"); Q(9, 11, 1, 2, "#7fb7e8"); }
    if (kind === "rain") { Q(4, 9, 1, 2, "#5aa0e0"); Q(7, 11, 1, 2, "#5aa0e0"); Q(10, 9, 1, 2, "#5aa0e0"); Q(6, 14, 1, 2, "#5aa0e0"); Q(11, 13, 1, 2, "#5aa0e0"); }
    if (kind === "snow") { Q(4, 9, 1, 1, "#ffffff"); Q(8, 11, 1, 1, "#ffffff"); Q(11, 9, 1, 1, "#ffffff"); Q(6, 13, 1, 1, "#ffffff"); Q(10, 14, 1, 1, "#ffffff"); }
    if (kind === "storm") { Q(8, 8, 2, 2, "#ffd34d"); Q(7, 10, 2, 2, "#ffd34d"); Q(8, 12, 2, 1, "#ffd34d"); Q(7, 13, 1, 2, "#ffd34d"); }
  }

  // The moving layer: drawn a third of the scene's size, scaled up crisp.
  const scene = {
    W: 0, H: 0, fx: "", look: null,
    drops: [], flakes: [], leaves: [], streaks: [],
    t: 0, flash: 0, nextFlash: 4
  };

  function spawnAll() {
    const { W, H, fx } = scene;
    const rand = (n) => Math.random() * n;
    const dropCount = fx === "drizzle" ? W * 0.35 : fx === "rain" ? W * 0.8 : fx === "storm" ? W * 1.2 : 0;
    scene.drops = Array.from({ length: Math.round(dropCount) }, () => ({
      x: rand(W), y: rand(H), v: fx === "drizzle" ? 45 + rand(10) : 85 + rand(30)
    }));
    scene.flakes = fx === "snow" ? Array.from({ length: Math.round(W * 0.7) }, (_, i) => ({
      x: rand(W), y: rand(H), v: 6 + rand(8), ph: rand(6), big: i % 5 === 0
    })) : [];
    scene.leaves = fx === "wind" ? Array.from({ length: 7 }, () => ({
      x: rand(W), y: rand(H * 0.8), ph: rand(6), c: Math.random() < 0.5 ? "#c9803a" : "#6f9a4a"
    })) : [];
    scene.streaks = fx === "wind" ? Array.from({ length: 4 }, () => ({
      x: rand(W), y: 6 + rand(H * 0.6), len: 8 + Math.floor(rand(10)), v: 50 + rand(30)
    })) : [];
  }

  function step(dt) {
    const s = scene;
    const { W, H } = s;
    s.t += dt;
    const slant = s.fx === "storm" ? 18 : 5;
    for (const d of s.drops) {
      d.y += d.v * dt;
      d.x += slant * dt;
      if (d.y > H) { d.y = -Math.random() * 10; d.x = Math.random() * (W + 10) - 10; }
    }
    for (const f of s.flakes) {
      f.y += f.v * dt;
      f.x += Math.sin(s.t * 1.5 + f.ph) * 5 * dt;
      if (f.y > H) { f.y = -2; f.x = Math.random() * W; }
    }
    for (const l of s.leaves) {
      l.x += 34 * dt;
      l.y += Math.sin(s.t * 4 + l.ph) * 10 * dt;
      if (l.x > W + 2) { l.x = -2; l.y = Math.random() * H * 0.8; }
    }
    for (const k of s.streaks) {
      k.x += k.v * dt;
      if (k.x > W + k.len) { k.x = -k.len; k.y = 6 + Math.random() * H * 0.6; }
    }
    if (s.fx === "storm") {
      if (s.flash > 0) s.flash -= dt;
      s.nextFlash -= dt;
      if (s.nextFlash <= 0) { s.flash = 0.18; s.nextFlash = 3 + Math.random() * 5; }
    }
  }

  function draw() {
    const s = scene;
    const { W, H } = s;
    if (!W) return;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = s.fx === "storm" ? "rgba(200,215,235,0.75)" : "rgba(214,230,246,0.6)";
    for (const d of s.drops) ctx.fillRect(Math.floor(d.x), Math.floor(d.y), 1, 3);
    ctx.fillStyle = "#f4f7fa";
    for (const f of s.flakes) ctx.fillRect(Math.floor(f.x), Math.floor(f.y), f.big ? 2 : 1, f.big ? 2 : 1);
    for (const l of s.leaves) { ctx.fillStyle = l.c; ctx.fillRect(Math.floor(l.x), Math.floor(l.y), 2, 1); }
    ctx.fillStyle = "rgba(220,240,250,0.55)";
    for (const k of s.streaks) {
      ctx.fillRect(Math.floor(k.x), Math.floor(k.y), k.len, 1);
      ctx.fillRect(Math.floor(k.x) + k.len, Math.floor(k.y) - 1, 3, 1);
    }
    if (s.fx === "fog") {
      // Soft drifting banks: thin layers stacked so the edges feather out.
      ctx.fillStyle = "rgba(232,236,239,0.07)";
      for (let i = 0; i < 4; i++) {
        const mid = H * (0.35 + i * 0.17) + Math.sin(s.t * 0.3 + i * 1.7) * 3;
        for (let k = 0; k < 6; k++) ctx.fillRect(0, Math.floor(mid - k * 1.5), W, 2 + k * 3);
      }
    }
    if (s.flash > 0) { ctx.fillStyle = "rgba(235,240,255,0.45)"; ctx.fillRect(0, 0, W, H); }
  }

  // Stack her layers: body, then socks up to hat, with her face and hair
  // over any collar.
  girlEl.style.height = (GIRL_H * DOLL_TALL).toFixed(1) + "%";
  function dollLayers(pieces) {
    // What she holds goes behind everything, so her arms never move: her own
    // hand at her side closes over the umbrella's handle or the kite's string
    // (notes/weather-assets/brolly.py and kite.py).
    const held = pieces.filter((p) => HELD[p]);
    pieces = pieces.filter((p) => !HELD[p]);
    const kindOf = (p) => DOLL[p].replace("+", "");
    // Under a long-sleeved coat she wears a copy of her top trimmed to the
    // coat, so no sleeve pokes out of it.
    const coat = pieces.find((p) => DOLL[p] === "outer+");
    // In shoes, her body and socks come with the foot trimmed to the shoe.
    const shoe = pieces.find((p) => DOLL[p] === "shoes");
    const shod = shoe ? "--" + shoe : "";
    const layers = held.concat("body" + shod);
    for (const k of DOLL_ORDER) {
      if (k === "head") layers.push("head");
      for (const p of pieces) {
        if (kindOf(p) !== k) continue;
        layers.push(k === "top" && coat ? p + "--" + coat : k === "socks" ? p + shod : p);
      }
    }
    for (const p of held) if (HELD_FRONT[p]) layers.push(HELD_FRONT[p]);
    return layers;
  }

  function dressDoll(pieces) {
    const layers = dollLayers(pieces);
    const have = girlEl.children;
    for (let i = 0; i < layers.length; i++) {
      let img = have[i];
      if (!img) { img = document.createElement("img"); img.alt = ""; girlEl.appendChild(img); }
      const src = `images/weather/doll/${layers[i]}.png`;
      if (img.getAttribute("src") !== src) img.setAttribute("src", src);
      // What she holds is drawn in a bigger box than hers; CSS places it.
      img.className = LAYER_BOX[layers[i]] || "";
    }
    while (have.length > layers.length) girlEl.lastChild.remove();
    girlEl.dataset.wear = pieces.join(" ");
  }

  function setScene(d, evening) {
    const lk = look(d, evening);
    scene.look = lk;
    bgEl.style.backgroundImage = `url(images/weather/park-${lk.park}.jpg)`;
    dressDoll(lk.girl.split(" "));
    if (lk.fx !== scene.fx) {
      scene.fx = lk.fx;
      scene.flash = 0;
      spawnAll();
    }
    kick();
  }

  // ---------- loop ----------
  const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let visible = false;
  let raf = 0;
  let last = 0;
  let acc = 0;

  function loop(ts) {
    raf = 0;
    if (!visible || !scene.fx) return;
    const dt = Math.min(0.1, last ? (ts - last) / 1000 : 0);
    last = ts;
    acc += dt;
    if (acc >= 1 / 24) {
      step(acc);
      acc = 0;
      draw();
    }
    raf = requestAnimationFrame(loop);
  }

  function kick() {
    draw();
    if (reduceMotion || !visible || raf || !scene.fx) return;
    last = 0;
    raf = requestAnimationFrame(loop);
  }

  function resizeScene() {
    const r = sceneEl.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const W = Math.ceil(r.width / 3), H = Math.ceil(r.height / 3);
    if (W === scene.W && H === scene.H) return;
    scene.W = W; scene.H = H;
    canvas.width = W; canvas.height = H;
    spawnAll();
    kick();
  }

  if ("ResizeObserver" in window) new ResizeObserver(resizeScene).observe(sceneEl);
  if ("IntersectionObserver" in window) {
    new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting;
      if (visible) kick();
    }).observe(sceneEl);
  } else {
    visible = true;
  }
  resizeScene();

  // ---------- forecast ----------
  let days = [];
  let dayIndex = 0;
  let nowT = null;
  let nowHour = null; // the hour where the place is, for dusk in the park
  let place = DEFAULT_PLACE;

  function dateLabel(i, iso) {
    const d = new Date(iso + "T12:00:00");
    const date = d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
    const tag = i === 0 ? "Today" : i === 1 ? "Tomorrow" : "";
    return tag ? `<b>${tag}</b> &middot; ${esc(date)}` : esc(date);
  }

  function render() {
    const d = days[dayIndex];
    if (!d) return;
    dateEl.innerHTML = dateLabel(dayIndex, d.date);
    prevBtn.disabled = dayIndex === 0;
    nextBtn.disabled = dayIndex >= days.length - 1;
    const cond = describe(d.code);
    const wear = whatToWear(d);
    const evening = dayIndex === 0 && nowHour !== null && (nowHour >= 19 || nowHour < 6);
    const meta = [];
    if (dayIndex === 0 && nowT !== null) meta.push(`Now ${nowT}&deg;`);
    meta.push(`Rain ${Math.round(d.rainProb)}%`);
    meta.push(`Wind ${Math.round(d.wind)} km/h`);
    daysEl.innerHTML = `
      <div class="wx-main">
        <canvas class="wx-icon" width="16" height="16" aria-hidden="true"></canvas>
        <span class="wx-hi">${Math.round(d.max)}&deg;</span>
        <span class="wx-lo">low ${Math.round(d.min)}&deg;<br>feels ${Math.round(d.appMax)}&deg;</span>
      </div>
      <div class="wx-meta">${meta.map((m) => `<span>${m}</span>`).join("")}</div>`;
    drawIcon(daysEl.querySelector(".wx-icon"), skyKind(d.code));
    setScene(d, evening);
    sceneEl.setAttribute("aria-label", `${cond}. A girl out in the park, dressed for it: ${wear.main}`);
    let nameEl = form.querySelector(".wx-place-name");
    if (!nameEl) {
      nameEl = document.createElement("span");
      nameEl.className = "wx-place-name";
      form.appendChild(nameEl);
    }
    nameEl.textContent = place.name;
  }

  function status(msg) {
    daysEl.innerHTML = `<p class="wx-status">${esc(msg)}</p>`;
  }

  prevBtn.addEventListener("click", () => { if (dayIndex > 0) { dayIndex--; render(); } });
  nextBtn.addEventListener("click", () => { if (dayIndex < days.length - 1) { dayIndex++; render(); } });

  async function fetchForecast(p) {
    const q = new URLSearchParams({
      latitude: p.lat,
      longitude: p.lon,
      daily: [
        "weather_code", "temperature_2m_max", "temperature_2m_min",
        "apparent_temperature_max", "apparent_temperature_min",
        "precipitation_probability_max", "precipitation_sum",
        "wind_speed_10m_max", "uv_index_max"
      ].join(","),
      hourly: [
        "weather_code", "apparent_temperature", "precipitation_probability",
        "precipitation", "wind_speed_10m"
      ].join(","),
      current: "temperature_2m",
      timezone: "auto",
      forecast_days: String(DAYS)
    });
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?${q}`);
    if (!res.ok) throw new Error(`forecast ${res.status}`);
    return res.json();
  }

  function parse(data) {
    const dl = data.daily;
    nowT = data.current && typeof data.current.temperature_2m === "number"
      ? Math.round(data.current.temperature_2m) : null;
    nowHour = data.current && data.current.time ? +data.current.time.slice(11, 13) : null;
    return dl.time.map((date, i) => {
      const day = {
        date,
        code: dl.weather_code[i],
        max: dl.temperature_2m_max[i],
        min: dl.temperature_2m_min[i],
        appMax: dl.apparent_temperature_max[i],
        appMin: dl.apparent_temperature_min[i],
        rainProb: dl.precipitation_probability_max[i] || 0,
        rainSum: dl.precipitation_sum[i] || 0,
        wind: dl.wind_speed_10m_max[i] || 0,
        uv: dl.uv_index_max[i] || 0
      };
      // Without hourly data the whole-day figures stand in.
      const out = data.hourly ? outHours(data.hourly, date, i === 0 ? nowHour : null) : null;
      return Object.assign(day, out || fromDaily(day));
    });
  }

  function fromDaily(d) {
    const hours = OUT_TO - OUT_FROM;
    // No hourly block: stand one in from the day's figures so the activity
    // tile still has something to look at.
    const hourly = [];
    for (let hr = OUT_FROM; hr < OUT_TO; hr++) {
      hourly.push({ hr, code: d.code, feel: d.appMax, prob: d.rainProb, rain: d.rainSum / hours, wind: d.wind });
    }
    return {
      worst: d.code, wetHours: isWet(d.code) ? hours : 0,
      hours, kiteHours: kiteHour(d.code, d.wind, d.rainProb) ? hours : 0,
      hourly
    };
  }

  // Fair, dull, wet or snowy: the typical sky is the group with the most hours,
  // so a sunny day with one shower stays a sunny day.
  function skyGroup(code) {
    if (code <= 2) return 0;
    if (isSnow(code)) return 3;
    if (isWet(code)) return 2;
    return 1;
  }

  // Sums up the hours out on one day. Today starts at the current hour, so
  // rain that has been and gone doesn't count; after 10pm it's the rest of
  // the evening.
  function outHours(h, date, now) {
    let from = OUT_FROM;
    let to = OUT_TO;
    if (now !== null) {
      from = Math.max(from, now);
      if (from >= to) to = 24;
    }
    const hrs = [];
    for (let i = 0; i < h.time.length; i++) {
      if (!h.time[i].startsWith(date)) continue;
      const hr = +h.time[i].slice(11, 13);
      if (hr < from || hr >= to || typeof h.weather_code[i] !== "number") continue;
      hrs.push({
        hr,
        code: h.weather_code[i],
        feel: h.apparent_temperature[i],
        prob: h.precipitation_probability[i] || 0,
        rain: h.precipitation[i] || 0,
        wind: h.wind_speed_10m[i] || 0
      });
    }
    if (!hrs.length) return null;

    const groups = [0, 0, 0, 0];
    for (const x of hrs) groups[skyGroup(x.code)]++;
    // Ties go to the worse group: half a day of rain is a rainy day.
    let g = 0;
    for (let k = 1; k < 4; k++) if (groups[k] >= groups[g]) g = k;
    const counts = {};
    for (const x of hrs) if (skyGroup(x.code) === g) counts[x.code] = (counts[x.code] || 0) + 1;
    let code = null;
    for (const c in counts) if (code === null || counts[c] >= counts[code]) code = +c;

    const feels = hrs.map((x) => x.feel).filter((f) => typeof f === "number");
    const out = {
      code,
      // The hours themselves, so the activity tile can find a run long enough
      // for whatever someone wants to do, not just a good day overall.
      hourly: hrs,
      worst: Math.max(...hrs.map((x) => x.code)),
      rainProb: Math.max(...hrs.map((x) => x.prob)),
      rainSum: hrs.reduce((s, x) => s + x.rain, 0),
      wind: Math.max(...hrs.map((x) => x.wind)),
      wetHours: hrs.filter((x) => isWet(x.code) || isSnow(x.code)).length
    };
    if (feels.length) {
      out.appMax = Math.max(...feels);
      out.appMin = Math.min(...feels);
    }
    const kite = hrs.filter((x) => kiteHour(x.code, x.wind, x.prob));
    out.hours = hrs.length;
    out.kiteHours = kite.length;
    return out;
  }

  async function geocode(name) {
    const q = new URLSearchParams({ name, count: "1", language: "en", format: "json" });
    const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${q}`);
    if (!res.ok) throw new Error(`geocode ${res.status}`);
    const json = await res.json();
    const hit = json.results && json.results[0];
    if (!hit) return null;
    const bits = [hit.name];
    if (hit.admin1 && hit.admin1 !== hit.name) bits.push(hit.admin1);
    else if (hit.country) bits.push(hit.country);
    return { name: bits.join(", "), lat: hit.latitude, lon: hit.longitude };
  }

  let busy = false;
  async function load(p) {
    if (busy) return;
    busy = true;
    status(`Checking the sky over ${p.name}…`);
    try {
      const data = await fetchForecast(p);
      days = parse(data);
      dayIndex = 0;
      place = p;
      render();
      // The activity tile plans against the same week the calendar shows.
      document.dispatchEvent(new CustomEvent("wx-forecast", { detail: { days, place: p } }));
      try { localStorage.setItem(STORE_KEY, JSON.stringify(p)); } catch (e) { /* ignore */ }
    } catch (e) {
      status("Couldn't reach the forecast. Try again in a moment.");
    } finally {
      busy = false;
    }
  }

  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const name = input.value.trim();
    if (!name) return;
    status(`Looking for ${name}…`);
    try {
      const found = await geocode(name);
      if (!found) {
        status(`Couldn't find "${name}". Try a town or city name.`);
        return;
      }
      input.value = "";
      load(found);
    } catch (e) {
      status("Couldn't look that place up right now.");
    }
  });

  // Ask for the visitor's position; anything short of a fix means London.
  function locate() {
    if (!navigator.geolocation) {
      load(DEFAULT_PLACE);
      return;
    }
    status("Finding you…");
    navigator.geolocation.getCurrentPosition(
      (pos) => load({ name: "Your location", lat: pos.coords.latitude, lon: pos.coords.longitude }),
      () => load(DEFAULT_PLACE),
      { timeout: 8000, maximumAge: 600000 }
    );
  }

  locateBtn.addEventListener("click", locate);

  // A debug handle, like the games have: set any day's weather by hand.
  window.__weather = {
    scene,
    get days() { return days; },
    show(d, hour) {
      nowHour = hour === undefined ? null : hour;
      const day = Object.assign({ date: new Date().toISOString().slice(0, 10), code: 2, max: 16, min: 9, appMax: 16, appMin: 9, rainProb: 0, rainSum: 0, wind: 10, uv: 2 }, d);
      days = [Object.assign(fromDaily(day), day)];
      dayIndex = 0;
      render();
    },
    step(sec) { step(sec); draw(); },
    // Sums up one day of an Open-Meteo hourly block, as parse() does.
    outHours,
    // For test/weather-doll.html: every look she can wear, and its layers.
    wardrobe: WARDROBE, rainLooks: RAIN_LOOKS, dollLayers
  };

  // A place picked on an earlier visit wins; otherwise London. Location is
  // only asked for when the visitor presses the locate button.
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
  } catch (e) { /* ignore */ }
  if (saved && typeof saved.lat === "number" && typeof saved.lon === "number" && saved.name) load(saved);
  else load(DEFAULT_PLACE);
})();

// Custom activities: the same week of weather, planned by hand. The tile leads with
// one idea picked from the forecast, then lists activities added by the visitor.
// Each has a name, any set of the four weathers (none means all) and a number of hours;
// the tile looks for a continuous stretch that suits it inside the hours marked free
// on each day of the calendar's forecast. To-dos need no weather, only time.
(() => {
  const tile = document.getElementById("activities-widget");
  if (!tile) return;
  const form = document.getElementById("ca-form");
  const nameEl = document.getElementById("ca-name");
  const typeRadios = [...form.querySelectorAll("input[name=type]")];
  const kindBoxes = [...form.querySelectorAll("input[name=kind]")];
  const tempBoxes = [...form.querySelectorAll("input[name=temp]")];
  const kindsEl = form.querySelector(".ca-kinds");
  const tempsEl = form.querySelector(".ca-temps");
  const deadlineField = form.querySelector(".ca-deadline");
  const deadlineEl = document.getElementById("ca-deadline");
  const repeatField = form.querySelector(".ca-repeat");
  const repeatEl = document.getElementById("ca-repeat");
  const hoursEl = document.getElementById("ca-hours");
  const timeEl = document.getElementById("ca-time");
  const listBtn = document.getElementById("ca-list-open");
  const listFilterEl = document.getElementById("ca-list-filter");
  const addNewBtn = document.getElementById("ca-add-new");
  const cancelBtn = document.getElementById("ca-cancel");
  const deleteBtn = document.getElementById("ca-delete");
  const saveBtn = form.querySelector(".ca-add");
  const editBtn = document.getElementById("ca-edit-days");
  const confirmBtn = document.getElementById("ca-confirm");
  const plansView = document.getElementById("ca-view-plans");
  const daysView = document.getElementById("ca-view-days");
  const listView = document.getElementById("ca-view-list");
  const listHeadEl = listView.querySelector(".ca-list-head");
  const daysEl = document.getElementById("ca-days");
  const suggestEl = document.getElementById("ca-suggestion");
  const suggestLabel = document.getElementById("ca-suggest-label");
  const filterEl = document.getElementById("ca-day-filter");
  const listEl = document.getElementById("ca-list");
  const statusEl = document.getElementById("ca-status");

  const KEY = "ca-activities-v1";
  const FILTER_KEY = "ca-list-filter-v1";
  const FILTERS = ["both", "activity", "todo"];
  const KINDS = { sunny: "Sunny", dry: "Dry", breezy: "Breezy", warm: "Warm" };
  // Temperature bands use the forecast's feels-like value, so a sunny but chilly
  // hour can suit one plan and not another.
  const TEMPS = {
    cold: "Below 10°", cool: "10–15°", mild: "15–20°",
    warm: "20–25°", hot: "25°+"
  };
  // Old saves had no type, so they count as activities. A to-do has no weather
  // needs at all; only its duration, time of day and optional deadline matter.
  const typeOf = (a) => (a && (a.type || a) === "todo" ? "todo" : "activity");
  const hoursOf = (n) => Math.max(1, Math.min(8, Math.round(Number(n) || 2)));
  function deadlineOf(value) {
    return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
  }
  // Recurrence is a planning hint: one-off, every free day, or the same week
  // again. Old to-dos had no choice and count as one-off.
  const REPEATS = {
    once: "One-off", daily: "Every day", weekly: "Every week", monthly: "Every month"
  };
  const repeatOf = (value) =>
    value && Object.prototype.hasOwnProperty.call(REPEATS, value) ? value : "once";
  // The calendar runs from 08:00 to 22:00. A time-of-day choice keeps the whole
  // activity inside one of these stretches, not just its starting hour.
  const TIMES = {
    morning: [8, 12], lunchtime: [12, 15], afternoon: [15, 18], evening: [18, 22]
  };
  const TIME_LABELS = {
    any: "Any time", morning: "Morning", lunchtime: "Lunchtime",
    afternoon: "Afternoon", evening: "Evening"
  };
  // Older saves held just one preset; now an activity can hold several, or none at
  // all, which means it suits any weather.
  function kindsOf(value) {
    const list = Array.isArray(value) ? value : value ? [value] : [];
    return list.filter((k) => KINDS[k]);
  }
  function tempsOf(value) {
    const list = Array.isArray(value) ? value : value ? [value] : [];
    return list.filter((t) => TEMPS[t]);
  }
  // Any one chosen band is enough; none chosen means any temperature.
  function tempGood(temps, h) {
    const list = tempsOf(temps);
    if (!list.length) return true;
    const feel = typeof h.feel === "number" ? h.feel : 18;
    return list.some((t) => {
      if (t === "cold") return feel < 10;
      if (t === "cool") return feel >= 10 && feel < 15;
      if (t === "mild") return feel >= 15 && feel < 20;
      if (t === "warm") return feel >= 20 && feel < 25;
      return feel >= 25;
    });
  }
  const timeOf = (value) => TIME_LABELS[value] ? value : "any";
  // Ideas the calendar can suggest before anyone adds one of their own. Kites first:
  // the forecast tile flies its kite on the same breezy, dry hours. A picnic wants
  // lunchtime; the rest cover short errands, long days out and every time of day.
  const IDEAS = [
    { name: "Fly a kite", kinds: ["breezy"], temps: ["mild"], hours: 2, time: "any" },
    { name: "Have a picnic", kinds: ["sunny"], temps: ["warm"], hours: 2, time: "lunchtime" },
    { name: "Go for a long walk", kinds: ["dry"], temps: ["cold"], hours: 3, time: "any" },
    { name: "Laze in the sun", kinds: ["warm"], temps: ["hot"], hours: 2, time: "any" },
    { name: "Walk the dog", kinds: ["dry"], temps: ["warm"], hours: 1, time: "morning" },
    { name: "Go for a bike ride", kinds: ["dry"], temps: ["cool"], hours: 3, time: "morning" },
    { name: "Read in the park", kinds: ["dry"], temps: ["hot"], hours: 2, time: "afternoon" },
    { name: "Have a barbecue", kinds: ["warm"], temps: ["warm"], hours: 2, time: "lunchtime" },
    { name: "Take photos outside", kinds: ["sunny"], temps: ["cool"], hours: 2, time: "afternoon" },
    { name: "Play tennis", kinds: ["dry"], temps: ["mild"], hours: 2, time: "any" },
    { name: "Watch the sunset", kinds: ["sunny"], temps: ["warm"], hours: 1, time: "evening" },
    { name: "Spend a day at the beach", kinds: ["sunny"], temps: ["warm"], hours: 4, time: "any" },
    { name: "Winter sun stroll", kinds: ["sunny"], temps: ["cold"], hours: 2, time: "morning" },
    { name: "Afternoon in the garden", kinds: ["sunny"], temps: ["mild"], hours: 2, time: "afternoon" },
    { name: "Cool off in the pool", kinds: ["sunny"], temps: ["hot"], hours: 2, time: "afternoon" },
    { name: "Brisk seaside walk", kinds: ["breezy"], temps: ["cold"], hours: 2, time: "morning" },
    { name: "Cycle along the coast", kinds: ["breezy"], temps: ["cool"], hours: 3, time: "any" },
    { name: "Sail a model boat", kinds: ["breezy"], temps: ["warm"], hours: 2, time: "afternoon" },
    { name: "Windy beach afternoon", kinds: ["breezy"], temps: ["hot"], hours: 3, time: "afternoon" }
  ];
  // To-dos need no weather. These two keep the planner showing one of each even
  // before anyone saves a to-do of their own.
  const TODO_IDEAS = [
    { name: "Tidy up", hours: 1, time: "any", type: "todo", deadline: "", repeat: "once" },
    { name: "Do the washing up", hours: 1, time: "any", type: "todo", deadline: "", repeat: "once" }
  ];

  function esc(s) {
    return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  }

  const DAY_KEY = "ca-days-v2";
  const OLD_DAY_KEY = "ca-days-v1";
  // A day now holds the hours you are free, rather than one ignore/free switch.
  // 08:00–22:00 is the calendar's whole day, split into four windows below.
  const ALL_HOURS = Array.from({ length: 14 }, (_, i) => 8 + i);
  let dayHours = {};
  function normalizeHours(value) {
    const chosen = Array.isArray(value) ? value : [];
    return ALL_HOURS.filter((hr) => chosen.some((v) => Number(v) === hr));
  }
  function saveDays() {
    try { localStorage.setItem(DAY_KEY, JSON.stringify(dayHours)); } catch (e) { /* ignore */ }
  }
  try {
    const raw = localStorage.getItem(DAY_KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      if (saved && typeof saved === "object" && !Array.isArray(saved)) {
        for (const date of Object.keys(saved)) dayHours[date] = normalizeHours(saved[date]);
      }
    } else {
      // Carry the old ignore/free days across: ignored has no hours, free has all.
      const old = JSON.parse(localStorage.getItem(OLD_DAY_KEY) || "{}");
      if (old && typeof old === "object" && !Array.isArray(old)) {
        for (const date of Object.keys(old)) {
          const ignored = old[date] === "ignore" || old[date] === "work";
          dayHours[date] = ignored ? [] : ALL_HOURS.slice();
        }
      }
    }
  } catch (e) { /* ignore */ }

  // Plans start on weekends: Monday to Friday have no hours until switched on.
  function defaultHours(date) {
    const day = new Date(date + "T12:00:00").getDay();
    return day >= 1 && day <= 5 ? [] : ALL_HOURS.slice();
  }
  function hoursFor(date) {
    return Object.prototype.hasOwnProperty.call(dayHours, date)
      ? normalizeHours(dayHours[date]) : defaultHours(date);
  }
  function dayState(date) {
    return hoursFor(date).length ? "" : "ignore";
  }
  function setHoursQuiet(date, hours) {
    dayHours[date] = normalizeHours(hours);
    saveDays();
  }
  function setHours(date, hours) {
    setHoursQuiet(date, hours);
    render();
  }
  function setHourAvailable(date, hr, available) {
    if (!ALL_HOURS.includes(Number(hr))) return;
    const hours = hoursFor(date);
    const i = hours.indexOf(Number(hr));
    if (available && i === -1) hours.push(Number(hr));
    if (!available && i !== -1) hours.splice(i, 1);
    setHours(date, hours);
  }
  // A partly picked day counts as free, so the same switch ignores it; switching
  // back gives the whole day.
  function setDayState(date, state) {
    setHours(date, state === "ignore" ? [] : ALL_HOURS);
  }

  // The chosen presets, checked hour by hour. Any one of them is enough; none
  // selected means any weather. Codes 51 and up are rain or snow, and a clear
  // night isn't a sunny afternoon, so plans stay in the calendar's day.
  function goodHour(kinds, h, temps) {
    if (!h || typeof h.code !== "number" || h.hr < 8 || h.hr >= 22) return false;
    if (!tempGood(temps, h)) return false;
    const list = kindsOf(kinds);
    if (!list.length) return true;
    const prob = h.prob || 0;
    const wind = h.wind || 0;
    const feel = typeof h.feel === "number" ? h.feel : 18;
    return list.some((kind) => {
      if (kind === "sunny") return h.code <= 2 && prob < 30;
      if (kind === "dry") return h.code < 51 && prob < 40;
      if (kind === "breezy") return h.code < 51 && prob < 40 && wind >= 15 && wind <= 40;
      return kind === "warm" && h.code < 51 && prob < 50 && feel >= 20;
    });
  }

  // Every run of hours long enough for the plan. Only the hours marked free on
  // that day count, a chosen time of day has to hold the whole run, and a to-do
  // ignores weather entirely.
  function slotsFor(day, a) {
    if (!day) return [];
    const free = day.date ? hoursFor(day.date) : null;
    if (free && !free.length) return [];
    let hours = day.hourly || [];
    const span = TIMES[timeOf(a.time)];
    if (span) hours = hours.filter((h) => h.hr >= span[0] && h.hr < span[1]);
    const todo = typeOf(a) === "todo";
    const wanted = todo ? [] : kindsOf(a.kinds);
    const wantedTemps = todo ? [] : tempsOf(a.temps);
    const length = hoursOf(a.hours);
    let run = 0;
    const slots = [];
    for (const h of hours) {
      // A free hour breaks the run just like bad weather: gaps are not hours.
      const usable = goodHour(wanted, h, wantedTemps) && (!free || free.includes(h.hr));
      run = usable ? run + 1 : 0;
      if (run >= length) slots.push({ from: h.hr - length + 1, to: h.hr + 1 });
    }
    return slots;
  }

  // The first suitable run; kept as the small public matcher used by the tests.
  function slotFor(day, kinds, length, time, temps) {
    return slotsFor(day, { kinds, hours: length, time, temps, type: "activity" })[0] || null;
  }

  const clock = (n) => String(n).padStart(2, "0") + ":00";
  function dayLabel(iso, i) {
    const d = new Date(iso + "T12:00:00");
    const date = d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
    return (i === 0 ? "Today · " : "") + date;
  }
  const weekday = (iso) =>
    new Date(iso + "T12:00:00").toLocaleDateString(undefined, { weekday: "long" });
  function initial(iso) {
    const d = new Date(iso + "T12:00:00");
    return d.toLocaleDateString(undefined, { weekday: "narrow" });
  }

  let forecast = [];
  let items = [];
  // The tile has one view at a time: plans, the day editor, or the saved list.
  // Inside the list, the form doubles as an editor for one saved activity.
  let view = "plans";
  let editDay = null;              // the one day being edited; null shows the day chooser
  let selectedDay = null;          // day whose suggestions are shown; null means the week
  let editingId = null;
  let listFilter = "both";
  try {
    const saved = localStorage.getItem(FILTER_KEY) || localStorage.getItem("ca-plan-filter-v1");
    if (FILTERS.includes(saved)) listFilter = saved;
  } catch (e) { /* ignore */ }
  listFilterEl.value = listFilter;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "[]");
    if (Array.isArray(saved)) {
      items = saved.filter((a) => a && typeof a.name === "string").slice(0, 12).map((a) => {
        const todo = typeOf(a) === "todo";
        return {
          id: String(a.id || String(Date.now()) + Math.random()),
          name: a.name.trim().slice(0, 40) || "Activity",
          type: todo ? "todo" : "activity",
          kinds: todo ? [] : kindsOf(Array.isArray(a.kinds) ? a.kinds : a.kind),
          temps: todo ? [] : tempsOf(a.temps),
          time: timeOf(a.time),
          hours: hoursOf(a.hours),
          deadline: todo ? deadlineOf(a.deadline) : "",
          repeat: todo ? repeatOf(a.repeat) : "once"
        };
      });
    }
  } catch (e) { /* ignore */ }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(items)); } catch (e) { /* ignore */ }
  }

  function currentType() {
    const checked = typeRadios.find((radio) => radio.checked);
    return checked ? checked.value : "activity";
  }

  // The date picker is bounded by the forecast week. Clearing it in the native
  // picker means the to-do can happen whenever a free slot turns up.
  function syncDeadline() {
    const dates = forecast.map((d) => d.date).filter(Boolean).sort();
    if (dates.length) {
      deadlineEl.min = dates[0];
      deadlineEl.max = dates[dates.length - 1];
      if (deadlineEl.value && (deadlineEl.value < dates[0] || deadlineEl.value > dates[dates.length - 1])) {
        deadlineEl.value = "";
      }
    } else {
      deadlineEl.removeAttribute("min");
      deadlineEl.removeAttribute("max");
    }
  }

  function setListFilter(value) {
    listFilter = FILTERS.includes(value) ? value : "both";
    listFilterEl.value = listFilter;
    try { localStorage.setItem(FILTER_KEY, listFilter); } catch (e) { /* ignore */ }
    render();
  }

  function syncTypeFields() {
    const todo = currentType() === "todo";
    kindsEl.hidden = todo;
    tempsEl.hidden = todo;
    // A recurring to-do has no single deadline, so the date sits under Repeat
    // and only appears for a one-off.
    deadlineField.hidden = !todo || repeatOf(repeatEl.value) !== "once";
    repeatField.hidden = !todo;
    saveBtn.textContent = editingId ? "Save changes" : todo ? "Save to-do" : "Save activity";
  }

  // A to-do's deadline only allows days up to and including that date.
  function slotsOn(day, a) {
    const deadline = typeOf(a) === "todo" ? deadlineOf(a.deadline) : "";
    return deadline && day.date > deadline ? [] : slotsFor(day, a);
  }
  // Ignored days yield no slot, so the first match is the first free day.
  function matchesFor(a) {
    return forecast
      .map((d, i) => ({ i, slot: slotsOn(d, a)[0] || null }))
      .filter((x) => x.slot);
  }

  // Several presets read as "Sunny / Warm"; none reads as "Any weather".
  function weatherLabel(a) {
    const kinds = kindsOf(a.kinds);
    return kinds.length ? kinds.map((k) => KINDS[k]).join(" / ") : "Any weather";
  }

  function tempLabel(a) {
    const list = tempsOf(a.temps);
    return list.length ? list.map((t) => TEMPS[t]).join(" / ") : "Any temperature";
  }

  // To-dos carry no weather or temperature, so their line says what they do need:
  // the window, the time needed, how often they repeat and any deadline.
  function describe(a) {
    if (typeOf(a) !== "todo") {
      return [weatherLabel(a), tempLabel(a), TIME_LABELS[timeOf(a.time)], a.hours + "h"].join(" · ");
    }
    const due = deadlineOf(a.deadline);
    const repeat = repeatOf(a.repeat);
    return ["To-do", TIME_LABELS[timeOf(a.time)], a.hours + "h"]
      .concat(repeat === "once" ? [] : [REPEATS[repeat]])
      .concat(due ? ["by " + dayLabel(due, -1)] : []).join(" · ");
  }

  // Each card carries a small summary strip; it is never a control.
  function dayChips(matches) {
    return forecast.map((d, i) => {
      const hit = matches.some((m) => m.i === i);
      const free = hoursFor(d.date).length;
      const tip = dayLabel(d.date, i) + " · " +
        (!free ? "ignored" : free === ALL_HOURS.length ? "free all day" : free + "h free");
      const cls = "ca-day" + (!free ? " is-ignore" : free < ALL_HOURS.length ? " is-partial" : "") +
        (hit ? " is-good" : "") + (d.date === selectedDay ? " is-selected" : "");
      return `<span class="${cls}" title="${esc(tip)}">${esc(initial(d.date))}</span>`;
    }).join("");
  }

  // A window's hours become one continuous range, with the end thumb just past
  // the last free hour so the two thumbs never have to sit on the same spot.
  function rangeFor(date, key) {
    const span = TIMES[key];
    const present = hoursFor(date).filter((hr) => hr >= span[0] && hr < span[1]);
    return present.length ? { start: Math.min(...present), end: Math.max(...present) + 1 } : null;
  }
  function hoursFromRanges(ranges) {
    return ALL_HOURS.filter((hr) => Object.keys(ranges).some((key) => {
      const r = ranges[key];
      return r && hr >= r.start && hr < r.end;
    }));
  }
  function windowRange(row) {
    return {
      start: Number(row.querySelector('input[data-bound="start"]').value),
      end: Number(row.querySelector('input[data-bound="end"]').value)
    };
  }
  function rangesFromEditor() {
    const ranges = {};
    for (const key of Object.keys(TIMES)) {
      const row = daysEl.querySelector('.ca-window[data-window="' + key + '"]');
      if (!row || row.classList.contains("is-off")) continue;
      ranges[key] = windowRange(row);
    }
    return ranges;
  }
  // Each end gets its own visible block; the native thumb underneath stays
  // transparent for keyboard use. Positions match the thumb centres, leaving room
  // for the blocks at either end of the track.
  function paintRange(row) {
    const from = Number(row.dataset.from);
    const to = Number(row.dataset.to);
    const start = Number(row.querySelector('input[data-bound="start"]').value);
    const end = Number(row.querySelector('input[data-bound="end"]').value);
    const place = (hr) => "calc(16px + (100% - 32px) * " + ((hr - from) / (to - from)).toFixed(4) + ")";
    row.querySelector(".ca-range-fill").style.left = place(start);
    row.querySelector(".ca-range-fill").style.width =
      "calc((100% - 32px) * " + ((end - start) / (to - from)).toFixed(4) + ")";
    row.querySelector(".ca-range-handle-start").style.left = place(start);
    row.querySelector(".ca-range-handle-end").style.left = place(end);
    row.querySelector(".ca-range-handle-start").textContent = String(start).padStart(2, "0");
    row.querySelector(".ca-range-handle-end").textContent = String(end).padStart(2, "0");
    row.querySelector(".ca-range-readout").textContent = clock(start) + " – " + clock(end);
  }
  // The two thumbs always leave at least one hour between them. Their min/max stay
  // fixed to the window so the native thumbs and the visible blocks share one scale;
  // clamping the values is enough, and keeps the drag under the block you grabbed.
  function paintBound(input) {
    const start = input.closest(".ca-range").querySelector('input[data-bound="start"]');
    const end = input.closest(".ca-range").querySelector('input[data-bound="end"]');
    let from = Number(start.value);
    let to = Number(end.value);
    if (from >= to) {
      if (input.dataset.bound === "start") { from = to - 1; start.value = String(from); }
      else { to = from + 1; end.value = String(to); }
    }
    paintRange(input.closest(".ca-window"));
  }
  // Sliders write straight to storage and update the visible labels in place.
  // Rebuilding the editor on every tick would drop the thumb being dragged.
  function syncEditor(date) {
    setHoursQuiet(date, hoursFromRanges(rangesFromEditor()));
    const free = hoursFor(date);
    const ignored = !free.length;
    const label = ignored ? "Ignore" : free.length === ALL_HOURS.length ? "Free" : free.length + "h";
    const cls = ignored ? "ignore" : free.length === ALL_HOURS.length ? "free" : "partial";
    const btn = daysEl.querySelector('.ca-day-toggle[data-date="' + date + '"]');
    if (!btn) return;
    btn.className = "ca-day-toggle is-" + cls;
    btn.lastElementChild.textContent = label;
    btn.setAttribute("aria-pressed", String(!ignored));
    const tip = dayLabel(date, -1) + " · " + label + ". Tap to change.";
    btn.setAttribute("aria-label", tip);
    btn.title = tip;
  }

  // The cog starts with one button per day. Picking a day replaces that list with
  // just that day's switch and two sliders per window; the other days come back
  // on Confirm. The windows are the same four the planner uses for time of day.
  function editorDays() {
    if (!editDay) {
      return forecast.map((d) => {
        const free = hoursFor(d.date).length;
        const summary = !free ? "Ignore" : free === ALL_HOURS.length ? "Free" : free + "h";
        const stateClass = !free ? "ignore" : free === ALL_HOURS.length ? "free" : "partial";
        const tip = dayLabel(d.date, -1) + " · " + summary + ". Tap to edit.";
        return `<li><button type="button" class="ca-day-pick is-${stateClass}" data-pick-day="${esc(d.date)}"
          title="${esc(tip)}" aria-label="${esc(tip)}">
          <span>${esc(initial(d.date))}</span><span>${esc(summary)}</span></button></li>`;
      }).join("");
    }
    const day = forecast.find((d) => d.date === editDay);
    if (!day) return "";
    const free = hoursFor(editDay);
    const ignored = !free.length;
    const label = ignored ? "Ignore" : free.length === ALL_HOURS.length ? "Free" : free.length + "h";
    const stateClass = ignored ? "ignore" : free.length === ALL_HOURS.length ? "free" : "partial";
    const tip = dayLabel(editDay, -1) + " · " + label + ". Tap to change.";
    const windows = Object.keys(TIMES).map((time) => {
      const span = TIMES[time];
      const range = rangeFor(editDay, time);
      const start = range ? range.start : span[0];
      const end = range ? range.end : span[1];
      const action = range ? "Clear" : "Set";
      const actionTip = action + " " + TIME_LABELS[time] + " hours";
      return `<div class="ca-window${range ? "" : " is-off"}" data-window="${time}"
        data-from="${span[0]}" data-to="${span[1]}" role="group" aria-label="${TIME_LABELS[time]} hours">
        <div class="ca-window-head">
          <p class="ca-window-name">${TIME_LABELS[time]}</p>
          <button type="button" class="ca-window-toggle" data-window-toggle="${time}"
            aria-label="${actionTip}" aria-pressed="${!!range}">${action}</button>
        </div>
        <p class="ca-range-readout">${clock(start)} – ${clock(end)}</p>
        <div class="ca-range"${range ? "" : " hidden"}>
          <div class="ca-range-track"></div>
          <div class="ca-range-fill"></div>
          <div class="ca-range-handle ca-range-handle-start" aria-hidden="true"></div>
          <div class="ca-range-handle ca-range-handle-end" aria-hidden="true"></div>
          <input type="range" class="ca-range-start" data-bound="start" data-date="${esc(editDay)}"
            min="${span[0]}" max="${span[1] - 1}" step="1" value="${start}"
            aria-label="${TIME_LABELS[time]} start" />
          <input type="range" class="ca-range-end" data-bound="end" data-date="${esc(editDay)}"
            min="${span[0] + 1}" max="${span[1]}" step="1" value="${end}"
            aria-label="${TIME_LABELS[time]} end" />
        </div>
      </div>`;
    }).join("");
    return `<li class="ca-day-editor">
      <p class="ca-label ca-edit-day">Editing ${esc(dayLabel(editDay, -1))}</p>
      <div class="ca-day-row">
        <button type="button" class="ca-day-toggle is-${stateClass}" data-date="${esc(editDay)}"
          title="${esc(tip)}" aria-label="${esc(tip)}" aria-pressed="${!ignored}">
          <span>${esc(initial(editDay))}</span><span>${label}</span></button>
      </div>
      <div class="ca-hours" id="ca-hours-edit">${windows}</div>
    </li>`;
  }

  // The full list uses one compact row per activity. Presets and saved entries
  // share the shape, and every row opens in the form; presets are copied, not changed.
  function listRow(a, preset) {
    const key = preset ? ` data-preset="${esc(a.name)}"` : ` data-id="${esc(a.id)}"`;
    const todo = typeOf(a) === "todo";
    const due = todo && deadlineOf(a.deadline) ? " · by " + dayLabel(a.deadline, -1) : "";
    const repeat = todo && repeatOf(a.repeat) !== "once" ? " · " + REPEATS[repeatOf(a.repeat)] : "";
    const weather = todo ? "To-do" : weatherLabel(a);
    const meta = todo
      ? TIME_LABELS[timeOf(a.time)] + " · " + a.hours + "h" + repeat + due
      : tempLabel(a) + " · " + TIME_LABELS[timeOf(a.time)] + " · " + a.hours + "h";
    return `<li class="ca-row${preset ? " ca-preset" : ""}${todo ? " ca-todo-row" : ""}">
      <span class="ca-row-name" title="${esc(a.name)}">${esc(a.name)}</span>
      <span class="ca-row-weather">${esc(weather)}</span>
      <span class="ca-row-meta" title="${esc(meta)}">${esc(meta).replace(/\s·\s/g, " &middot; ")}</span>
      <button type="button" class="ca-edit-item"${key} aria-label="Edit ${esc(a.name)}">Edit</button>
    </li>`;
  }

  // The same card serves the day's activity and to-do on the main view. When the
  // planner found a shared day, the chosen slot is shown instead of the first one.
  function card(a, matches, editable, plan) {
    const chosen = plan && plan.chosen;
    const first = chosen || matches[0];
    const line = first
      ? `${chosen && plan.together ? "Together" : "Best"}: ` +
        `${dayLabel(forecast[first.i].date, first.i)} · ` +
        `${clock(first.slot.from)}–${clock(first.slot.to)}`
      : selectedDay ? "Nothing like that on this day." : "No weather like that in the next week.";
    const week = dayChips(matches);
    const action = editable
      ? `<button type="button" class="ca-edit-item" data-id="${esc(a.id)}" aria-label="Edit ${esc(a.name)}">Edit</button>`
      : "";
    const tag = plan && plan.tag ? `<span class="ca-type-tag">${esc(plan.tag)}</span>` : "";
    const cls = ["ca-item", editable ? "" : "ca-suggest",
      typeOf(a) === "todo" ? "ca-todo" : ""].filter(Boolean).join(" ");
    return `<li class="${cls}">
      <div class="ca-item-head">
        <span class="ca-title"><span class="ca-item-name">${esc(a.name)}</span>${tag}</span>
        ${action}
      </div>
      <p class="ca-line">${esc(line)}</p>
      <p class="ca-foot">${esc(describe(a))} &middot; ${matches.length} good day${matches.length === 1 ? "" : "s"}</p>
      <div class="ca-week" aria-hidden="true">${week}</div>
    </li>`;
  }

  // The earliest free day that suits a candidate, or the match on one chosen
  // day. Earlier entries win a tie, so built-ins keep their lead over later saves.
  function earliest(candidates, only) {
    let best = null;
    candidates.forEach((item, rank) => {
      const matches = matchesFor(item);
      const first = only == null ? matches[0] : matches.find((m) => m.i === only);
      if (first && (!best || first.i < best.i)) best = { item, i: first.i, rank };
    });
    return best;
  }

  function pickSuggestion() {
    const hit = earliest(IDEAS);
    return hit ? hit.item : null;
  }

  function pickTodo() {
    const hit = earliest(items.filter((a) => typeOf(a) === "todo").concat(TODO_IDEAS));
    return hit ? hit.item : TODO_IDEAS[0];
  }

  function before(a, b) {
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) return a[i] < b[i];
    }
    return false;
  }

  // Dated to-dos are the most urgent, then repeats from daily to monthly, then
  // anything without a due date. Ties keep saved order ahead of the built-ins.
  const REPEAT_RANK = { daily: 0, weekly: 1, monthly: 2 };
  function todoOrder(a) {
    const due = deadlineOf(a.deadline);
    if (due) return [0, due];
    const repeat = repeatOf(a.repeat);
    if (repeat !== "once") return [1, REPEAT_RANK[repeat]];
    return [2, ""];
  }
  function rankedTodos() {
    return items.filter((a) => typeOf(a) === "todo")
      .concat(TODO_IDEAS)
      .map((a, i) => ({ a, i, key: todoOrder(a) }))
      .sort((x, y) => x.key[0] - y.key[0] ||
        (x.key[1] === y.key[1] ? x.i - y.i : x.key[1] < y.key[1] ? -1 : 1))
      .map((x) => x.a);
  }

  const overlaps = (a, b) => a.to > b.from && b.to > a.from;
  function emptyPlan(activity, todo, score) {
    return {
      activity, todo, together: false, i: null,
      activitySlot: null, todoSlot: null, score
    };
  }

  // A chosen day rotates through what suits it: activities take the next idea
  // each day, to-dos the next one in the most urgent tier that fits. Two days
  // with the same weather therefore need not show the same pair.
  function dayChoice(candidates, only, day, urgent) {
    const ranked = candidates
      .map((a, rank) => {
        const slots = slotsOn(day, a);
        return slots.length ? { a, rank, slots, key: urgent ? todoOrder(a) : [0, rank] } : null;
      })
      .filter(Boolean)
      .sort((x, y) => x.key[0] - y.key[0] ||
        (x.key[1] === y.key[1] ? x.rank - y.rank : x.key[1] < y.key[1] ? -1 : 1));
    if (!ranked.length) return null;
    const tier = ranked[0].key[0];
    const peers = ranked.filter((x) => x.key[0] === tier);
    return peers[Math.max(0, only) % peers.length];
  }

  // The week keeps its best activity and most urgent to-do, paired when their
  // hours allow. A single day uses that day's own rotation instead.
  function pickPlan(only) {
    const activities = IDEAS.concat(items.filter((a) => typeOf(a) === "activity"));
    const todos = rankedTodos();
    if (only != null) {
      const day = forecast[only];
      if (!day) return emptyPlan(null, null, [only, 0, 0, 0, 0]);
      const activityPick = dayChoice(activities, only, day, false);
      const todoPick = dayChoice(todos, only, day, true);
      if (!activityPick || !todoPick) {
        return emptyPlan(
          activityPick ? activityPick.a : null,
          todoPick ? todoPick.a : null,
          [only, activityPick ? activityPick.rank : 99, todoPick ? todoPick.rank : 99, 0, 0]
        );
      }
      for (const activitySlot of activityPick.slots) {
        for (const todoSlot of todoPick.slots) {
          if (!overlaps(activitySlot, todoSlot)) {
            return {
              activity: activityPick.a, todo: todoPick.a, together: true, i: only,
              activitySlot, todoSlot,
              score: [only, activityPick.rank, todoPick.rank, activitySlot.from, todoSlot.from]
            };
          }
        }
      }
      return emptyPlan(activityPick.a, todoPick.a,
        [only, activityPick.rank, todoPick.rank, 0, 0]);
    }
    let best = null;
    activities.forEach((activity, ai) => {
      todos.forEach((todo, ti) => {
        forecast.forEach((day, i) => {
          const activitySlots = slotsOn(day, activity);
          if (!activitySlots.length) return;
          const todoSlots = slotsOn(day, todo);
          for (const activitySlot of activitySlots) {
            for (const todoSlot of todoSlots) {
              if (overlaps(activitySlot, todoSlot)) continue;
              const score = [i, ai, ti, activitySlot.from, todoSlot.from];
              if (!best || before(score, best.score)) {
                best = { activity, todo, together: true, i, activitySlot, todoSlot, score };
              }
            }
          }
        });
      });
    });
    if (best) return best;
    const activityHit = earliest(activities, null);
    const todoHit = earliest(todos, null);
    return emptyPlan(
      activityHit ? activityHit.item : null,
      todoHit ? todoHit.item : null,
      [forecast.length + 1, 0, 0, 0, 0]
    );
  }

  function render() {
    syncDeadline();
    statusEl.hidden = forecast.length > 0;
    plansView.hidden = view !== "plans";
    daysView.hidden = view !== "days";
    listView.hidden = view !== "list";
    const cogLabel = view === "days" ? "Done editing days" : "Set plan days";
    editBtn.setAttribute("aria-label", cogLabel);
    editBtn.setAttribute("title", cogLabel);
    editBtn.classList.toggle("is-on", view === "days");
    editBtn.setAttribute("aria-expanded", String(view === "days"));
    const listLabel = view === "list" ? "Close activities" : "See all activities";
    listBtn.setAttribute("aria-label", listLabel);
    listBtn.setAttribute("title", listLabel);
    listBtn.classList.toggle("is-on", view === "list");
    listBtn.setAttribute("aria-expanded", String(view === "list"));
    if (editDay && !forecast.some((d) => d.date === editDay)) editDay = null;
    if (selectedDay && !forecast.some((d) => d.date === selectedDay)) selectedDay = null;
    if (view === "days") {
      daysEl.innerHTML = editorDays();
      for (const row of daysEl.querySelectorAll(".ca-window")) paintRange(row);
    }
    confirmBtn.hidden = view !== "days";
    confirmBtn.textContent = editDay ? "Confirm day" : "Done";
    if (view !== "list") closeForm();
    // With the form open the Show dropdown, Add new and saved rows all step
    // aside, leaving the form as its own clean screen.
    listEl.hidden = view === "list" && !form.hidden;
    listHeadEl.hidden = listEl.hidden;
    suggestLabel.hidden = !forecast.length;
    filterEl.hidden = !forecast.length;
    filterEl.innerHTML = forecast.map((d) => {
      const on = d.date === selectedDay;
      const tip = dayLabel(d.date, -1) + (on ? " · show the whole week" : " · show this day");
      return `<button type="button" class="ca-day-filter-btn${on ? " is-on" : ""}" ` +
        `data-day-filter="${esc(d.date)}" aria-pressed="${on}" title="${esc(tip)}" ` +
        `aria-label="${esc(tip)}">${esc(initial(d.date))}</button>`;
    }).join("");
    suggestLabel.textContent = selectedDay
      ? "Suggested for " + weekday(selectedDay) : "Suggested for the week";
    // Both kinds of built-in idea stay visible in the list; saved entries follow
    // them. The dropdown in this view narrows the rows, never the plan cards.
    const presets = IDEAS.concat(TODO_IDEAS);
    listEl.innerHTML = presets.concat(items)
      .filter((a) => listFilter === "both" || typeOf(a) === listFilter)
      .map((a) => listRow(a, presets.indexOf(a) !== -1)).join("");
    if (!forecast.length) {
      suggestEl.innerHTML = "";
      return;
    }
    // Only show cards for what actually fits. A chosen day can suit a different
    // pair from the week's, so each card is picked from that day's matches.
    const only = selectedDay ? forecast.findIndex((d) => d.date === selectedDay) : null;
    const plan = pickPlan(only);
    const together = plan.together;
    const chosenFor = (matches, slot) => {
      if (only != null) {
        return together && plan.i === only
          ? { i: only, slot }
          : matches.find((m) => m.i === only) || null;
      }
      return together ? { i: plan.i, slot } : null;
    };
    const cards = [];
    if (plan.activity) {
      const matches = matchesFor(plan.activity);
      cards.push(card(plan.activity, matches, false, {
        tag: "Activity", together, chosen: chosenFor(matches, plan.activitySlot)
      }));
    }
    if (plan.todo) {
      const matches = matchesFor(plan.todo);
      cards.push(card(plan.todo, matches, false, {
        tag: "To-do", together, chosen: chosenFor(matches, plan.todoSlot)
      }));
    }
    suggestEl.innerHTML = cards.join("") ||
      `<li class="ca-empty">Nothing suitable ${selectedDay ? "for this day" : "this week"}.</li>`;
  }

  function addItem(name, kinds, hours, time, temps, type, deadline, repeat) {
    const clean = String(name || "").trim().slice(0, 40);
    const todo = typeOf(type) === "todo";
    const repeatKey = todo ? repeatOf(repeat) : "once";
    if (!clean || items.length >= 12) return false;
    items.push({
      id: String(Date.now()) + "-" + Math.floor(Math.random() * 100000),
      name: clean,
      type: todo ? "todo" : "activity",
      kinds: todo ? [] : kindsOf(kinds),
      temps: todo ? [] : tempsOf(temps),
      time: timeOf(time),
      hours: hoursOf(hours),
      deadline: todo && repeatKey === "once" ? deadlineOf(deadline) : "",
      repeat: repeatKey
    });
    save();
    render();
    return true;
  }

  // Editing fills the same form, then writes back to the entry being edited.
  function updateItem(id, name, kinds, hours, time, temps, type, deadline, repeat) {
    const item = items.find((a) => a.id === id);
    const clean = String(name || "").trim().slice(0, 40);
    const todo = typeOf(type) === "todo";
    const repeatKey = todo ? repeatOf(repeat) : "once";
    if (!item || !clean) return false;
    item.name = clean;
    item.type = todo ? "todo" : "activity";
    item.kinds = todo ? [] : kindsOf(kinds);
    item.temps = todo ? [] : tempsOf(temps);
    item.time = timeOf(time);
    item.hours = hoursOf(hours);
    item.deadline = todo && repeatKey === "once" ? deadlineOf(deadline) : "";
    item.repeat = repeatKey;
    save();
    render();
    return true;
  }

  function removeItem(id) {
    items = items.filter((a) => a.id !== id);
    save();
    render();
  }

  function showView(next, focus) {
    view = next;
    render();
    const target = typeof focus === "function" ? focus() : focus;
    if (target) target.focus();
  }

  function closeForm() {
    form.hidden = true;
    addNewBtn.hidden = false;
    listEl.hidden = false;
    listHeadEl.hidden = false;
    editingId = null;
    deleteBtn.hidden = true;
    nameEl.value = "";
    for (const radio of typeRadios) radio.checked = radio.value === "activity";
    for (const box of kindBoxes) box.checked = false;
    for (const box of tempBoxes) box.checked = false;
    deadlineEl.value = "";
    repeatEl.value = "once";
    hoursEl.value = "2";
    timeEl.value = "any";
    syncTypeFields();
    syncDeadline();
  }

  // With an item, the form edits it and offers Delete; without one it adds a new
  // activity or to-do. While it is open the saved rows step out of the way.
  function openForm(item) {
    editingId = item && item.id ? item.id : null;
    const todo = typeOf(item) === "todo";
    nameEl.value = item ? item.name : "";
    for (const radio of typeRadios) radio.checked = radio.value === (todo ? "todo" : "activity");
    for (const box of kindBoxes) box.checked = item && !todo ? item.kinds.includes(box.value) : false;
    for (const box of tempBoxes) box.checked = item && !todo ? (item.temps || []).includes(box.value) : false;
    deadlineEl.value = todo ? deadlineOf(item.deadline) : "";
    repeatEl.value = todo ? repeatOf(item.repeat) : "once";
    hoursEl.value = item ? item.hours : "2";
    timeEl.value = item ? item.time : "any";
    deleteBtn.hidden = !editingId;
    form.hidden = false;
    addNewBtn.hidden = true;
    listEl.hidden = true;
    listHeadEl.hidden = true;
    syncTypeFields();
    syncDeadline();
    nameEl.focus();
  }

  function cycleDay(date, container) {
    const state = dayState(date);
    setDayState(date, state === "ignore" ? "" : "ignore");
    // The day list was rebuilt by render(); hand focus back to the same date.
    const again = container && container.querySelector('.ca-day-toggle[data-date="' + date + '"]');
    if (again) again.focus();
  }

  listBtn.addEventListener("click", () => {
    if (view === "list") showView("plans", listBtn);
    else showView("list", addNewBtn);
  });
  addNewBtn.addEventListener("click", () => openForm(null));
  listFilterEl.addEventListener("change", () => setListFilter(listFilterEl.value));
  for (const radio of typeRadios) radio.addEventListener("change", syncTypeFields);
  repeatEl.addEventListener("change", syncTypeFields);
  cancelBtn.addEventListener("click", () => { closeForm(); addNewBtn.focus(); });

  editBtn.addEventListener("click", () => {
    editDay = null;
    if (view === "days") showView("plans", editBtn);
    else showView("days", () => daysEl.querySelector(".ca-day-pick"));
  });
  // Confirm leaves one day at a time: first the other days come back, then the
  // editor closes for good. The cog closes it from either step.
  confirmBtn.addEventListener("click", () => {
    if (editDay) {
      editDay = null;
      render();
      const first = daysEl.querySelector(".ca-day-pick");
      if (first) first.focus();
    } else {
      showView("plans", editBtn);
    }
  });

  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const kinds = kindBoxes.filter((box) => box.checked).map((box) => box.value);
    const temps = tempBoxes.filter((box) => box.checked).map((box) => box.value);
    const type = currentType();
    const ok = editingId
      ? updateItem(editingId, nameEl.value, kinds, hoursEl.value, timeEl.value, temps, type, deadlineEl.value, repeatEl.value)
      : addItem(nameEl.value, kinds, hoursEl.value, timeEl.value, temps, type, deadlineEl.value, repeatEl.value);
    if (ok) {
      closeForm();
      addNewBtn.focus();
    }
  });

  deleteBtn.addEventListener("click", () => {
    if (editingId) removeItem(editingId);
    closeForm();
    addNewBtn.focus();
  });

  tile.addEventListener("click", (ev) => {
    // Tapping the chosen letter again clears the filter and restores the week.
    const dayFilter = ev.target.closest(".ca-day-filter-btn[data-day-filter]");
    if (view === "plans" && dayFilter) {
      selectedDay = selectedDay === dayFilter.dataset.dayFilter ? null : dayFilter.dataset.dayFilter;
      render();
      const again = selectedDay
        ? filterEl.querySelector('.ca-day-filter-btn[data-day-filter="' + selectedDay + '"]')
        : filterEl.querySelector('.ca-day-filter-btn[aria-pressed="true"]');
      if (again) again.focus();
      return;
    }
    const pick = ev.target.closest(".ca-day-pick[data-pick-day]");
    if (view === "days" && pick) {
      editDay = pick.dataset.pickDay;
      render();
      const toggle = daysEl.querySelector(".ca-day-toggle");
      if (toggle) toggle.focus();
      return;
    }
    const windowBtn = ev.target.closest(".ca-window-toggle[data-window-toggle]");
    if (view === "days" && windowBtn) {
      const row = windowBtn.closest(".ca-window");
      const key = windowBtn.dataset.windowToggle;
      const start = row.querySelector('input[data-bound="start"]');
      const end = row.querySelector('input[data-bound="end"]');
      if (row.classList.contains("is-off")) {
        // Restore the last range, or the whole window if it was never set.
        start.max = String(TIMES[key][1] - 1);
        end.min = String(TIMES[key][0] + 1);
        start.value = String(row.dataset.savedStart === undefined ? TIMES[key][0] : Number(row.dataset.savedStart));
        end.value = String(row.dataset.savedEnd === undefined ? TIMES[key][1] : Number(row.dataset.savedEnd));
        row.classList.remove("is-off");
        row.querySelector(".ca-range").hidden = false;
        windowBtn.textContent = "Clear";
        windowBtn.setAttribute("aria-pressed", "true");
        windowBtn.setAttribute("aria-label", "Clear " + TIME_LABELS[key] + " hours");
      } else {
        row.dataset.savedStart = start.value;
        row.dataset.savedEnd = end.value;
        row.classList.add("is-off");
        row.querySelector(".ca-range").hidden = true;
        windowBtn.textContent = "Set";
        windowBtn.setAttribute("aria-pressed", "false");
        windowBtn.setAttribute("aria-label", "Set " + TIME_LABELS[key] + " hours");
      }
      paintBound(start);
      syncEditor(editDay);
      windowBtn.focus();
      return;
    }
    const day = ev.target.closest(".ca-day-toggle[data-date]");
    if (view === "days" && day) { cycleDay(day.dataset.date, daysEl); return; }
    const edit = ev.target.closest(".ca-edit-item");
    if (view === "list" && edit) {
      if (edit.dataset.id) {
        const item = items.find((a) => a.id === edit.dataset.id);
        if (item) openForm(item);
      } else if (edit.dataset.preset) {
        const idea = IDEAS.find((x) => x.name === edit.dataset.preset);
        if (idea) openForm(idea);
      }
    }
  });

  // Dragging a slider updates storage as it moves; a full render here would drop
  // the thumb. "input" also fires while dragging, "change" only after release.
  tile.addEventListener("input", (ev) => {
    const input = ev.target.closest(".ca-range input[data-bound][data-date]");
    if (view !== "days" || !input) return;
    paintBound(input);
    syncEditor(input.dataset.date);
  });

  // The visible blocks are the pointer targets. The native thumbs underneath stay
  // transparent for keyboard use, but only the pseudo thumbs were taking pointer
  // events and they were not reliably hittable. Drive the matching input instead;
  // pointer capture keeps the grab while the block moves under the finger.
  tile.addEventListener("pointerdown", (ev) => {
    const handle = ev.target.closest(".ca-range-handle");
    if (view !== "days" || !handle || ev.button !== 0) return;
    const input = handle.closest(".ca-window")
      .querySelector('input[data-bound="' +
        (handle.classList.contains("ca-range-handle-end") ? "end" : "start") + '"]');
    if (!input) return;
    ev.preventDefault();
    input.focus();
    try { handle.setPointerCapture(ev.pointerId); } catch (e) { /* synthetic pointer */ }
    const move = (e) => {
      const rect = input.getBoundingClientRect();
      const spread = Math.max(1, rect.width - 32);
      const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left - 16) / spread));
      input.value = String(Math.round(Number(input.min) + ratio * (Number(input.max) - Number(input.min))));
      input.dispatchEvent(new Event("input", { bubbles: true }));
    };
    const stop = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", stop);
      handle.removeEventListener("pointercancel", stop);
      try { handle.releasePointerCapture(ev.pointerId); } catch (e) { /* already gone */ }
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", stop);
    handle.addEventListener("pointercancel", stop);
  });

  // The planner is a drawer off the forecast's left edge, closed on every visit.
  // It opens to the left when the wall has room there, else below the forecast.
  const host = tile.closest(".tile-weather");
  const toggle = document.getElementById("ca-toggle");
  function placeDrawer() {
    if (!host) return;
    const box = host.getBoundingClientRect();
    // The same size as the forecast card; a longer plan scrolls inside it.
    const width = Math.round(box.width);
    host.style.setProperty("--ca-w", width + "px");
    host.style.setProperty("--ca-h", Math.round(box.height) + "px");
    const over = box.left < width + 24;
    host.classList.toggle("ca-over", over);
    // Without room on the left it drops below the forecast, clear of its button.
    const below = Math.round(toggle.getBoundingClientRect().bottom - box.top + 6);
    host.style.setProperty("--ca-top", over ? below + "px" : "0px");
  }
  function setDrawer(open) {
    tile.hidden = !open;
    if (host) host.classList.toggle("ca-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.classList.toggle("is-on", open);
    const label = open ? "Hide plans" : "Make plans";
    toggle.setAttribute("title", label);
    toggle.setAttribute("aria-label", label);
    placeDrawer();
  }
  if (toggle) {
    toggle.addEventListener("click", () => setDrawer(tile.hidden));
    window.addEventListener("resize", placeDrawer);
    if ("ResizeObserver" in window && host) new ResizeObserver(placeDrawer).observe(host);
    placeDrawer();
    tile.addEventListener("keydown", (ev) => {
      if (ev.key !== "Escape" || !form.hidden) return;
      setDrawer(false);
      toggle.focus();
    });
  }

  document.addEventListener("wx-forecast", (ev) => {
    const detail = ev.detail || {};
    forecast = Array.isArray(detail.days) ? detail.days : [];
    render();
  });

  // The forecast can arrive before this tile's listener is attached.
  if (window.__weather && window.__weather.days && window.__weather.days.length) {
    forecast = window.__weather.days;
  }
  render();

  // Debug handle, like the weather tile has: feed a week in by hand to check the matching.
  window.__activities = {
    get ideas() { return IDEAS.map((idea) => Object.assign({}, idea)); },
    get todoIdeas() { return TODO_IDEAS.map((idea) => Object.assign({}, idea)); },
    get list() { return items.slice(); },
    get days() { return forecast; },
    get suggestion() { return pickSuggestion(); },
    get todoSuggestion() { return pickTodo(); },
    get plan() {
      return pickPlan(selectedDay ? forecast.findIndex((d) => d.date === selectedDay) : null);
    },
    get listFilter() { return listFilter; },
    get selectedDay() { return selectedDay; },
    get view() { return view; },
    get editing() { return view === "days"; },
    get editingId() { return editingId; },
    feed(days) { forecast = Array.isArray(days) ? days : []; render(); },
    get open() { return !tile.hidden; },
    setOpen(open) { setDrawer(!!open); },
    setListFilter,
    add: addItem,
    update: updateItem,
    remove: removeItem,
    dayState,
    setDayState,
    hoursFor,
    setHours,
    setHourAvailable,
    slotFor,
    slotsFor,
    matchesFor,
    goodHour,
    kindsOf,
    tempsOf,
    typeOf
  };
})();

// Animation tile: the cropped clip loops over the still on its own. It is muted, so
// browsers autoplay it; play() again after a blocked first try or when the tab returns.
// With reduced motion, the still stays put and the clip never starts.
(() => {
  const tile = document.querySelector(".sf-tile");
  const video = tile && tile.querySelector(".sf-video");
  if (!video) return;
  const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduceMotion) {
    video.removeAttribute("autoplay");
    video.pause();
    tile.classList.remove("sf-playing");
    return;
  }
  const start = () => {
    video.play().then(() => tile.classList.add("sf-playing")).catch(() => {
      // Autoplay was refused; the poster still shows and a later canplay retries.
    });
  };
  start();
  video.addEventListener("canplay", start);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) start();
  });
})();

// The wall packs itself into columns. CSS grid can only pack whole tracks, and a
// row-based wall would open a hole under every short frame beside the tall forecast. So
// each frame is measured after layout and given a span in 2px rows; the grid's dense flow
// then packs the columns by height. Frames keep their own size; the gaps are even and the
// bottom edge is allowed to be ragged. Without JavaScript the same markup is a plain row
// grid.
(() => {
  const wall = document.getElementById("wall");
  if (!wall) return;
  const tiles = [...wall.children].filter((el) => el.classList.contains("tile"));
  if (!tiles.length) return;
  const UNIT = 2;                 // one grid row; style.css: grid-auto-rows
  let queued = 0;

  function hang() {
    queued = 0;
    for (const tile of tiles) {
      const cs = getComputedStyle(tile);
      const gap = (parseFloat(cs.marginTop) || 0) + (parseFloat(cs.marginBottom) || 0);
      const height = tile.getBoundingClientRect().height + gap;
      tile.style.setProperty("--row-span", String(Math.max(1, Math.ceil(height / UNIT))));
    }
    wall.classList.add("is-hung");
  }

  const later = () => { if (!queued) queued = requestAnimationFrame(hang); };

  later();
  window.addEventListener("resize", later);
  window.addEventListener("load", later);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(later);

  // The forecast and the activity planner change height after the first layout.
  if ("ResizeObserver" in window) {
    const changing = wall.querySelectorAll(".tile-weather");
    for (const tile of changing) new ResizeObserver(later).observe(tile);
  }
})();
