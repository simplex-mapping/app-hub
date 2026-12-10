/* Header scene: a survey aircraft flies flight lines over a wireframe city and "models" each
   building it passes. Colors come from the simplex-brand CSS variables only. */
(() => {
  'use strict';

  const canvas = document.getElementById('city');
  const band = document.getElementById('band');
  if (!canvas || !band || !canvas.getContext) return;
  const ctx = canvas.getContext('2d');
  const hud = {
    x: document.getElementById('hud-x'),
    y: document.getElementById('hud-y'),
    cov: document.getElementById('hud-cov'),
  };
  const reduceMQ = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- colors from brand tokens ---------- */
  const css = getComputedStyle(document.documentElement);
  const token = (name) => {
    let v = css.getPropertyValue(name).trim().replace('#', '');
    if (v.length === 3) v = v.split('').map((c) => c + c).join('');
    const n = parseInt(v, 16);
    return Number.isNaN(n) ? null : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const MINT = token('--sx-simplex-green');
  const MISCHKA = token('--sx-mischka');
  const BUNKER = token('--sx-bunker');
  const SEASALT = token('--sx-seasalt');
  if (!MINT || !MISCHKA || !BUNKER || !SEASALT) return;
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const FACE_RIGHT = rgba(MISCHKA, 1);
  const FACE_LEFT = rgba(mix(MISCHKA, BUNKER, 0.55), 1);
  const TOP_SETTLED = mix(MISCHKA, MINT, 0.5);

  /* ---------- the city (same every visit) ---------- */
  function rng(seed) {
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const rand = rng(3013);
  const BLOCKS = 4, LOTS = 3, LOT = 1, GAP = 0.2, STREET = 0.85;
  const PITCH = LOTS * LOT + STREET;
  const SIZE = BLOCKS * PITCH - STREET;
  const MID = SIZE / 2;
  const buildings = [];
  const blocks = [];
  for (let bx = 0; bx < BLOCKS; bx++) {
    for (let by = 0; by < BLOCKS; by++) {
      blocks.push([bx * PITCH, by * PITCH]);
      const park = rand() < 0.08;
      for (let lx = 0; lx < LOTS; lx++) {
        for (let ly = 0; ly < LOTS; ly++) {
          const x0 = bx * PITCH + lx * LOT + GAP / 2;
          const y0 = by * PITCH + ly * LOT + GAP / 2;
          if (park || rand() < 0.1) continue;
          const cx = x0 + (LOT - GAP) / 2, cy = y0 + (LOT - GAP) / 2;
          const d = Math.hypot(cx - MID, cy - MID) / MID;          // 0 centre .. ~1.4 corner
          const downtown = 1 + 1.5 * Math.exp(-d * d * 2.2);
          let h = (0.35 + Math.pow(rand(), 1.7) * 1.9) * downtown;
          if (rand() < 0.05) h += 2.5;
          buildings.push({
            x0, y0, x1: x0 + LOT - GAP, y1: y0 + LOT - GAP, cx, cy,
            h: Math.min(h, 7.2),
            rise: d * 520 + rand() * 260,   // intro delay (ms)
            t0: -1,                         // when it got modeled
          });
        }
      }
    }
  }
  buildings.sort((a, b) => (a.x0 + a.y0) - (b.x0 + b.y0)); // back to front

  /* ---------- flight plan ---------- */
  const LINES = 5, MARGIN = 1.4, SPEED = 6.2, ALT = 8.4;
  const SWATH = SIZE / LINES;
  let survey = 0, segs = [], total = 0;
  function plan() {
    segs = [];
    const ends = [-MARGIN, SIZE + MARGIN];
    let prev = null;
    for (let i = 0; i < LINES; i++) {
      const c = SWATH * (i + 0.5);
      const [s, e] = i % 2 ? [ends[1], ends[0]] : ends;
      const a = survey % 2 ? [c, s] : [s, c];
      const b = survey % 2 ? [c, e] : [e, c];
      if (prev) segs.push({ a: prev, b: a, capture: false });
      segs.push({ a, b, capture: true });
      prev = b;
    }
    total = 0;
    for (const s of segs) { s.len = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]); s.from = total; total += s.len; }
  }
  function at(d) {
    for (const s of segs) {
      if (d <= s.from + s.len) {
        const t = Math.max(0, (d - s.from) / s.len);
        return { x: s.a[0] + (s.b[0] - s.a[0]) * t, y: s.a[1] + (s.b[1] - s.a[1]) * t, seg: s };
      }
    }
    const s = segs[segs.length - 1];
    return { x: s.b[0], y: s.b[1], seg: s };
  }
  plan();

  /* ---------- state ---------- */
  let phase = 'fly', dist = 0, phaseAt = 0, captured = 0;
  const startAt = performance.now();
  const cam = { x: MID, y: MID, s: 0, ox: 0, oy: 0 };
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  let W = 0, H = 0, R = { x: 0, y: 0, w: 0, h: 0 }, fit = 10;

  const ease = (t) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
  const footprint = (p) => {
    const along = 0.95, across = SWATH * 0.62;
    const horiz = survey % 2 === 0;
    return horiz ? [p.x - along, p.y - across, p.x + along, p.y + across] : [p.x - across, p.y - along, p.x + across, p.y + along];
  };

  function capture(p, now) {
    if (!p.seg.capture) return;
    const [ax, ay, bx, by] = footprint(p);
    for (const b of buildings) {
      if (b.t0 < 0 && b.cx >= ax && b.cx <= bx && b.cy >= ay && b.cy <= by) { b.t0 = now; captured++; }
    }
  }

  function step(now, dt) {
    if (phase === 'fly') {
      const before = dist;
      dist = Math.min(total, dist + SPEED * dt);
      for (let d = before; d <= dist; d += 0.25) capture(at(d), now);
      capture(at(dist), now);
      if (dist >= total) { phase = 'hold'; phaseAt = now; }
    } else if (phase === 'hold' && now - phaseAt > 2200) {
      phase = 'clear'; phaseAt = now;
    } else if (phase === 'clear' && now - phaseAt > 1000) {
      for (const b of buildings) b.t0 = -1;
      captured = 0; dist = 0; survey++; plan();
      phase = 'fly';
    }
  }

  /* ---------- camera / layout ---------- */
  const C = Math.cos(Math.PI / 6), S = 0.5, ZK = 0.82;
  const P = (x, y, z) => [cam.ox + (x - y) * C * cam.s, cam.oy + (x + y) * S * cam.s - z * ZK * cam.s];

  function region() {
    const cw = canvas.clientWidth, ch = canvas.clientHeight;
    if (getComputedStyle(canvas).position !== 'absolute') return { x: 0, y: 0, w: cw, h: ch };
    const body = band.querySelector('.band__body');
    const top = band.classList.contains('band--compact') ? 64 : 20;
    const right = body ? body.getBoundingClientRect().left - canvas.getBoundingClientRect().left - 32 : cw * 0.55;
    return { x: 0, y: top, w: Math.max(220, right), h: Math.max(120, ch - top) };
  }

  function layout() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    W = canvas.clientWidth; H = canvas.clientHeight;
    if (!W || !H) return false;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    R = region();
    const isoW = 2 * SIZE * C, isoH = SIZE + 7 * ZK;
    fit = Math.min((R.w * 0.92) / isoW, (R.h * 1.02) / isoH);
    if (!cam.s) cam.s = fit;
    return true;
  }

  function aimCamera(dt, p) {
    const compact = band.classList.contains('band--compact');
    const ts = compact ? fit * 1.9 : fit;
    const tx = compact ? p.x : MID, ty = compact ? p.y : MID;
    const k = dt ? 1 - Math.exp(-dt * 3.2) : 1;
    cam.s += (ts - cam.s) * k;
    cam.x += (tx - cam.x) * k;
    cam.y += (ty - cam.y) * k;
    mouse.x += (mouse.tx - mouse.x) * (dt ? 1 - Math.exp(-dt * 4) : 1);
    mouse.y += (mouse.ty - mouse.y) * (dt ? 1 - Math.exp(-dt * 4) : 1);
    const rcx = R.x + R.w / 2 + mouse.x, rcy = R.y + R.h / 2 + (compact ? 1.2 : 2.4) * cam.s + mouse.y;
    cam.ox = rcx - (cam.x - cam.y) * C * cam.s;
    cam.oy = rcy - (cam.x + cam.y) * S * cam.s;
  }

  /* ---------- drawing ---------- */
  function poly(pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  }
  function line(a, b) { ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }

  function drawBuilding(b, now, fade) {
    const intro = reduceMQ.matches ? 1 : ease((now - startAt - b.rise) / 900);
    if (intro <= 0) return;
    const hw = b.h * intro;
    // solid (modeled) part
    if (b.t0 >= 0) {
      const grow = reduceMQ.matches ? 1 : ease((now - b.t0) / 650);
      const hs = hw * grow * fade;
      if (hs > 0.01) {
        const g = [P(b.x0, b.y0, 0), P(b.x1, b.y0, 0), P(b.x1, b.y1, 0), P(b.x0, b.y1, 0)];
        const t = [P(b.x0, b.y0, hs), P(b.x1, b.y0, hs), P(b.x1, b.y1, hs), P(b.x0, b.y1, hs)];
        ctx.globalAlpha = fade;
        ctx.fillStyle = FACE_RIGHT; poly([g[1], g[2], t[2], t[1]]); ctx.fill();
        ctx.fillStyle = FACE_LEFT; poly([g[2], g[3], t[3], t[2]]); ctx.fill();
        const settle = reduceMQ.matches ? 1 : Math.min(1, Math.max(0, (now - b.t0 - 350) / 1300));
        ctx.fillStyle = rgba(mix(MINT, TOP_SETTLED, settle), 1); poly(t); ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
    // wireframe of the full height
    const g = [P(b.x0, b.y0, 0), P(b.x1, b.y0, 0), P(b.x1, b.y1, 0), P(b.x0, b.y1, 0)];
    const t = [P(b.x0, b.y0, hw), P(b.x1, b.y0, hw), P(b.x1, b.y1, hw), P(b.x0, b.y1, hw)];
    ctx.beginPath();
    for (let i = 0; i < 4; i++) { line(g[i], g[(i + 1) % 4]); line(t[i], t[(i + 1) % 4]); line(g[i], t[i]); }
    ctx.strokeStyle = b.t0 >= 0 && fade > 0.5 ? rgba(MINT, 0.38) : rgba(SEASALT, 0.2);
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function draw(now, p) {
    ctx.clearRect(0, 0, W, H);
    const fade = phase === 'clear' ? 1 - ease((now - phaseAt) / 900) : 1;

    // ground: blocks
    ctx.beginPath();
    for (const [bx, by] of blocks) {
      const q = [P(bx, by, 0), P(bx + LOTS, by, 0), P(bx + LOTS, by + LOTS, 0), P(bx, by + LOTS, 0)];
      ctx.moveTo(q[0][0], q[0][1]); q.slice(1).forEach((v) => ctx.lineTo(v[0], v[1])); ctx.closePath();
    }
    ctx.strokeStyle = rgba(SEASALT, 0.08); ctx.lineWidth = 1; ctx.stroke();

    // flight lines: planned (dashed) and flown (solid)
    const flying = phase === 'fly';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 6]);
    ctx.beginPath();
    for (const s of segs) if (s.capture) line(P(s.a[0], s.a[1], 0), P(s.b[0], s.b[1], 0));
    ctx.strokeStyle = rgba(MINT, 0.22 * fade); ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    for (const s of segs) {
      if (!s.capture || s.from > dist) continue;
      const end = dist >= s.from + s.len ? s.b : [p.x, p.y];
      line(P(s.a[0], s.a[1], 0), P(end[0], end[1], 0));
    }
    ctx.strokeStyle = rgba(MINT, 0.55 * fade); ctx.lineWidth = 1.5; ctx.stroke();

    // camera footprint on the ground
    if (flying && p.seg.capture) {
      const [ax, ay, bx, by] = footprint(p);
      poly([P(ax, ay, 0), P(bx, ay, 0), P(bx, by, 0), P(ax, by, 0)]);
      ctx.fillStyle = rgba(MINT, 0.1); ctx.fill();
      ctx.strokeStyle = rgba(MINT, 0.75); ctx.lineWidth = 1; ctx.stroke();
    }

    for (const b of buildings) drawBuilding(b, now, fade);

    // aircraft and its view cone
    if (flying) {
      const plane = P(p.x, p.y, ALT);
      if (p.seg.capture) {
        const [ax, ay, bx, by] = footprint(p);
        ctx.beginPath();
        [[ax, ay], [bx, ay], [bx, by], [ax, by]].forEach(([x, y]) => line(plane, P(x, y, 0)));
        ctx.strokeStyle = rgba(MINT, 0.2); ctx.lineWidth = 1; ctx.stroke();
      }
      const pulse = ((now - startAt) % 1600) / 1600;
      ctx.beginPath(); ctx.arc(plane[0], plane[1], 4 + pulse * 14, 0, Math.PI * 2);
      ctx.strokeStyle = rgba(MINT, 0.6 * (1 - pulse)); ctx.lineWidth = 1.5; ctx.stroke();
      ctx.beginPath(); ctx.arc(plane[0], plane[1], 3.5, 0, Math.PI * 2);
      ctx.fillStyle = rgba(MINT, 1); ctx.fill();
    }
  }

  let hudAt = 0;
  function updateHud(now, p) {
    if (now - hudAt < 150 || !hud.x) return;
    hudAt = now;
    hud.x.textContent = `X ${(34.7652 + p.x * 0.0011).toFixed(4)}°`;
    hud.y.textContent = `Y ${(32.0718 + p.y * 0.0009).toFixed(4)}°`;
    hud.cov.textContent = `Coverage ${Math.round((captured / buildings.length) * 100)}%`;
  }

  /* ---------- loop ---------- */
  let raf = 0, running = false, last = 0, inView = true;
  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    step(now, dt);
    const p = at(dist);
    aimCamera(dt, p);
    draw(now, p);
    updateHud(now, p);
    raf = requestAnimationFrame(frame);
  }
  function start() {
    if (running || reduceMQ.matches || !inView || document.hidden || !W) return;
    running = true; last = performance.now();
    raf = requestAnimationFrame(frame);
  }
  function stop() { running = false; cancelAnimationFrame(raf); }

  // Reduced motion: one still frame, part of the city modeled
  function still() {
    const now = performance.now();
    dist = total * 0.62; captured = 0;
    for (const b of buildings) b.t0 = -1;
    for (let d = 0; d <= dist; d += 0.25) capture(at(d), now);
    phase = 'fly';
    const p = at(dist);
    aimCamera(0, p);
    draw(now, p);
    hudAt = 0; updateHud(now, p);
  }

  function refresh() {
    if (!layout()) return;
    if (reduceMQ.matches) still(); else start();
  }

  new ResizeObserver(refresh).observe(canvas);
  new IntersectionObserver((e) => { inView = e[0].isIntersecting; inView ? refresh() : stop(); }).observe(band);
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  reduceMQ.addEventListener('change', () => { stop(); refresh(); });
  new MutationObserver(() => { if (reduceMQ.matches) { layout(); still(); } }).observe(band, { attributes: true, attributeFilter: ['class'] });
  band.addEventListener('pointermove', (e) => {
    const r = band.getBoundingClientRect();
    mouse.tx = ((e.clientX - r.left) / r.width - 0.5) * -18;
    mouse.ty = ((e.clientY - r.top) / r.height - 0.5) * -10;
  });
  band.addEventListener('pointerleave', () => { mouse.tx = 0; mouse.ty = 0; });

  // Lets the page relayout after the header changes size (folder pages)
  window.addEventListener('apphub:view', () => { layout(); if (reduceMQ.matches) still(); });
})();
