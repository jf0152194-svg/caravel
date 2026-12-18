/* =====================================================================
   CARAVEL — animated backgrounds (Appearance › Background)
   One small canvas behind the tab screens. Drawn at 30 fps at most,
   stopped while the app is hidden, a page/sheet or the menu is open,
   and drawn once (still) when Reduce Motion is on.
   ===================================================================== */
(function(){
  const TAU = Math.PI * 2;
  // cheap smooth noise from a few sines (no tables, deterministic)
  const wob = (x, s = 0) => Math.sin(x * 1.0 + s) * .5 + Math.sin(x * 2.17 + s * 1.7) * .3 + Math.sin(x * 4.31 + s * 2.3) * .2;
  const rnd = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  const SCENES = {
    /* 1 · Horizon: a calm sea line, the sun glow breathing under it, light glinting on the water */
    horizon: {name: 'Horizon', init(st, w, h){ const r = rnd(7); st.gl = Array.from({length: 70}, () => ({x: r(), y: r(), l: .02 + r() * .08, p: r() * TAU})); },
      draw(g, w, h, t, st, A){
        const hy = h * .3, br = .75 + .25 * Math.sin(t * .35);
        let gr = g.createRadialGradient(w / 2, hy + h * .05, 0, w / 2, hy + h * .05, h * .55);
        gr.addColorStop(0, A.rgba(.30 * br)); gr.addColorStop(.35, A.rgba(.10 * br)); gr.addColorStop(1, A.rgba(0));
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
        gr = g.createLinearGradient(0, hy, 0, h); gr.addColorStop(0, 'rgba(0,0,0,.35)'); gr.addColorStop(.6, 'rgba(0,0,0,.95)'); g.fillStyle = gr; g.fillRect(0, hy, w, h - hy);
        gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, A.rgba(0)); gr.addColorStop(.5, A.rgba(.55 * br)); gr.addColorStop(1, A.rgba(0));
        g.fillStyle = gr; g.fillRect(0, hy - .5, w, 1);
        for (const p of st.gl){ const y = hy + 6 + p.y * p.y * h * .3, k = (y - hy) / (h * .3), x = (p.x * w + t * 6 * (1 + k)) % (w + 40) - 20;
          const a = (.18 + .25 * Math.sin(t * 1.3 + p.p)) * (1 - Math.abs(x / w - .5) * 1.6) * (1 - k * .6); if (a <= 0) continue;
          g.fillStyle = A.rgba(a); g.fillRect(x, y, p.l * w * (.5 + k), 1); }
      }},
    /* 2 · Liquid: slow mesh gradient, like ink in dark water */
    liquid: {name: 'Liquid', draw(g, w, h, t, st, A){
        const blobs = [[A.r, A.g, A.b, .34, .3, .2, .7], [40, 90, 255, .26, .75, .35, .9], [150, 60, 255, .20, .35, .75, 1.1], [20, 190, 170, .16, .8, .85, .8]];
        g.globalCompositeOperation = 'lighter';
        blobs.forEach(([r, gg, b, a, bx, by, s], i) => {
          const x = w * (bx + .22 * Math.sin(t * .07 * s + i * 2)), y = h * (by + .14 * Math.cos(t * .05 * s + i)), R = Math.max(w, h) * (.42 + .08 * Math.sin(t * .09 + i));
          const gr = g.createRadialGradient(x, y, 0, x, y, R); gr.addColorStop(0, `rgba(${r},${gg},${b},${a})`); gr.addColorStop(1, `rgba(${r},${gg},${b},0)`);
          g.fillStyle = gr; g.fillRect(0, 0, w, h); });
        g.globalCompositeOperation = 'source-over';
        const v = g.createLinearGradient(0, 0, 0, h); v.addColorStop(0, 'rgba(0,0,0,.15)'); v.addColorStop(.5, 'rgba(0,0,0,.45)'); v.addColorStop(1, 'rgba(0,0,0,.7)'); g.fillStyle = v; g.fillRect(0, 0, w, h);
      }},
    /* 3 · Silk: ribbons made of fine threads, folding slowly */
    silk: {name: 'Silk', draw(g, w, h, t, st, A){
        g.lineWidth = 1; g.globalCompositeOperation = 'lighter';
        const rib = [[.16, 0, .9, 1], [.34, 2.1, .7, .6]];
        for (const [cy, ph, amp, op] of rib) for (let j = 0; j < 26; j++){
          const k = j / 25; g.strokeStyle = A.rgba(.09 * op * (1 - Math.abs(k - .5) * 1.4)); g.beginPath();
          for (let i = 0; i <= 48; i++){ const x = i / 48 * w, u = i / 48 * 3 + t * .08 + ph;
            const y = h * cy + Math.sin(u + k * 1.4) * h * .09 * amp + wob(u * .7 + k * .8, ph + t * .05) * h * .06 + (k - .5) * h * .1 * Math.cos(u * .8 + t * .1);
            i ? g.lineTo(x, y) : g.moveTo(x, y); }
          g.stroke(); }
        g.globalCompositeOperation = 'source-over';
      }},
    /* 4 · Starfield: three depths of stars drifting, a shooting star now and then */
    stars: {name: 'Starfield', init(st){ const r = rnd(11); st.s = Array.from({length: 150}, () => ({x: r(), y: r(), z: r(), p: r() * TAU})); st.sh = {t0: 4, x: .2, y: .15}; },
      draw(g, w, h, t, st, A){
        for (const s of st.s){ const sp = .004 + s.z * .012, x = ((s.x + t * sp * .4) % 1) * w, y = ((s.y + t * sp) % 1) * h;
          const a = (.25 + .55 * s.z) * (.6 + .4 * Math.sin(t * (1 + s.z * 2) + s.p)), r = .5 + s.z * 1.1;
          g.fillStyle = s.z > .9 ? A.rgba(a) : `rgba(255,255,255,${a})`; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
        const sh = st.sh, k = (t - sh.t0) / 1.1;
        if (k > 0 && k < 1){ const x = (sh.x + k * .45) * w, y = (sh.y + k * .22) * h, gr = g.createLinearGradient(x - 90, y - 44, x, y);
          gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, `rgba(255,255,255,${.7 * Math.sin(k * Math.PI)})`);
          g.strokeStyle = gr; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x - 90, y - 44); g.lineTo(x, y); g.stroke(); }
        else if (k >= 1){ sh.t0 = t + 9 + Math.random() * 10; sh.x = Math.random() * .5; sh.y = Math.random() * .35; }
        const gr = g.createRadialGradient(w * .5, h * 1.1, 0, w * .5, h * 1.1, h * .7); gr.addColorStop(0, A.rgba(.14)); gr.addColorStop(1, A.rgba(0)); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      }},
    /* 5 · Constellation: points drifting, joined when they come close */
    network: {name: 'Constellation', init(st){ const r = rnd(5); st.n = Array.from({length: 46}, () => ({x: r(), y: r(), vx: (r() - .5) * .012, vy: (r() - .5) * .012, a: r() > .85})); },
      draw(g, w, h, t, st, A){
        const P = st.n.map(n => { const x = ((n.x + n.vx * t) % 1 + 1) % 1 * w, y = ((n.y + n.vy * t) % 1 + 1) % 1 * h; return [x, y, n.a]; });
        const D = Math.min(w, h) * .3; g.lineWidth = 1;
        for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++){ const dx = P[i][0] - P[j][0], dy = P[i][1] - P[j][1], d = Math.hypot(dx, dy);
          if (d < D){ g.strokeStyle = (P[i][2] || P[j][2]) ? A.rgba(.22 * (1 - d / D)) : `rgba(255,255,255,${.1 * (1 - d / D)})`; g.beginPath(); g.moveTo(P[i][0], P[i][1]); g.lineTo(P[j][0], P[j][1]); g.stroke(); } }
        for (const [x, y, a] of P){ g.fillStyle = a ? A.rgba(.9) : 'rgba(255,255,255,.45)'; g.beginPath(); g.arc(x, y, a ? 1.8 : 1.2, 0, TAU); g.fill(); }
      }},
    /* 6 · Swell: layered ocean swell at the bottom, lit along the crests */
    swell: {name: 'Swell', draw(g, w, h, t, st, A){
        const L = 5;
        for (let l = 0; l < L; l++){ const k = l / (L - 1), base = h * (.22 + k * .2), amp = h * (.018 + k * .03), sp = .15 + k * .35;
          g.beginPath(); g.moveTo(0, h);
          for (let i = 0; i <= 40; i++){ const x = i / 40 * w, u = i / 40 * (2.2 - k) * TAU / 2; g.lineTo(x, base + Math.sin(u + t * sp + l) * amp + wob(u * .6, t * sp * .5 + l * 3) * amp * .8); }
          g.lineTo(w, h); g.closePath();
          g.fillStyle = `rgba(${2 + k * 4},${4 + k * 6},${8 + k * 8},${.7 + k * .3})`; g.fill();
          g.strokeStyle = A.rgba(.12 + k * .22); g.lineWidth = 1; g.stroke(); }
        const gr = g.createRadialGradient(w * .7, h * .18, 0, w * .7, h * .18, h * .4); gr.addColorStop(0, A.rgba(.12)); gr.addColorStop(1, A.rgba(0));
        g.globalCompositeOperation = 'destination-over'; g.fillStyle = gr; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over';
      }},
    /* 7 · Ghost chart: a faint price line that keeps on trading behind the app */
    chart: {name: 'Ghost chart', draw(g, w, h, t, st, A){
        const N = 90, step = w / (N - 6), off = (t * 9) % step, i0 = Math.floor(t * 9 / step);
        const price = i => h * .2 - wob(i * .11, 1) * h * .07 - wob(i * .031, 4) * h * .08 - Math.sin(i * .9) * h * .008;
        g.beginPath(); for (let i = 0; i < N; i++){ const x = i * step - off, y = price(i + i0); i ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.save(); g.lineTo(w + step, h); g.lineTo(-step, h); g.closePath();
        const gr = g.createLinearGradient(0, h * .1, 0, h * .45); gr.addColorStop(0, A.rgba(.07)); gr.addColorStop(1, A.rgba(0)); g.fillStyle = gr; g.fill(); g.restore();
        g.beginPath(); for (let i = 0; i < N; i++){ const x = i * step - off, y = price(i + i0); i ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.strokeStyle = A.rgba(.26); g.lineWidth = 1.2; g.stroke();
        g.fillStyle = 'rgba(255,255,255,.05)'; for (let y = h * .12; y < h * .5; y += h * .08) g.fillRect(0, y, w, 1);
        const lx = (N - 7) * step - off, ly = price(N - 7 + i0), p = .5 + .5 * Math.sin(t * 3);
        g.fillStyle = A.rgba(.18 * p); g.beginPath(); g.arc(lx, ly, 9 * p + 3, 0, TAU); g.fill(); g.fillStyle = A.rgba(.85); g.beginPath(); g.arc(lx, ly, 2.4, 0, TAU); g.fill();
      }},
    /* 8 · Grid: a perspective floor gliding towards you, fading at the horizon */
    grid: {name: 'Grid', draw(g, w, h, t, st, A){
        const hy = h * .2, cx = w / 2; g.lineWidth = 1;
        for (let i = -14; i <= 14; i++){ g.strokeStyle = A.rgba(.13 * (1 - Math.abs(i) / 15)); g.beginPath(); g.moveTo(cx + i * w * .015, hy); g.lineTo(cx + i * w * .34, h * .7); g.stroke(); }
        const sp = (t * .25) % 1;
        for (let j = 0; j < 14; j++){ const z = (j + 1 - sp), y = hy + (h * .5) / (z * z * .25 + .001) * .12; if (y > h * .7 || y < hy) continue;
          const k = Math.min(1, (y - hy) / (h * .3)); g.strokeStyle = A.rgba(.32 * k); g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
        let gr = g.createLinearGradient(0, hy - 2, 0, hy + h * .1); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, hy - 2, w, h * .1 + 2);
        gr = g.createLinearGradient(0, h * .4, 0, h * .7); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,1)'); g.fillStyle = gr; g.fillRect(0, h * .4, w, h * .3 + 1);
        gr = g.createRadialGradient(cx, hy, 0, cx, hy, w * .7); gr.addColorStop(0, A.rgba(.22)); gr.addColorStop(1, A.rgba(0)); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      }},
    /* 9 · Northern lights: curtains of light swaying high in the sky */
    aurora: {name: 'Northern lights', draw(g, w, h, t, st, A){
        g.globalCompositeOperation = 'lighter';
        const bands = [[60, 230, 170, .9, 0], [A.r, A.g, A.b, .7, 2], [120, 120, 255, .5, 4]];
        for (const [r, gg, b, op, ph] of bands) for (let i = 0; i < 70; i++){
          const u = i / 69, x = u * w, top = h * (.08 + .1 * wob(u * 3 + t * .06, ph) + .05 * Math.sin(u * 7 + t * .3 + ph)), len = h * (.18 + .12 * wob(u * 5 - t * .1, ph + 1));
          const a = .07 * op * (.6 + .4 * Math.sin(u * 20 + t * .8 + ph)) * Math.sin(u * Math.PI);
          const gr = g.createLinearGradient(0, top, 0, top + len); gr.addColorStop(0, `rgba(${r},${gg},${b},0)`); gr.addColorStop(.25, `rgba(${r},${gg},${b},${a})`); gr.addColorStop(1, `rgba(${r},${gg},${b},0)`);
          g.fillStyle = gr; g.fillRect(x - w / 70, top, w / 35, len); }
        g.globalCompositeOperation = 'source-over';
      }},
    /* 10 · Topography: contour lines of a slowly shifting landscape */
    topo: {name: 'Topography', draw(g, w, h, t, st, A){
        g.lineWidth = 1;
        const centres = [[.82, .1, 1], [.12, .38, .75]];
        for (const [cx, cy, s] of centres) for (let k = 1; k <= 13; k++){
          const R = k * Math.min(w, h) * .055 * s; g.strokeStyle = k % 5 === 0 ? A.rgba(.24) : `rgba(255,255,255,${.07})`; g.beginPath();
          for (let i = 0; i <= 72; i++){ const a = i / 72 * TAU, rr = R * (1 + .16 * wob(a * 2 + k * .3, t * .12 + cx * 9) + .05 * Math.sin(a * 5 + t * .2));
            const x = cx * w + Math.cos(a) * rr, y = cy * h + Math.sin(a) * rr * .85; i ? g.lineTo(x, y) : g.moveTo(x, y); }
          g.stroke(); }
      }},
    /* 11 · Bokeh: soft out-of-focus lights floating up */
    bokeh: {name: 'Bokeh', init(st){ const r = rnd(3); st.b = Array.from({length: 18}, () => ({x: r(), y: r(), s: .02 + r() * .09, v: .004 + r() * .01, a: r() > .55, p: r() * TAU})); },
      draw(g, w, h, t, st, A){
        g.globalCompositeOperation = 'lighter';
        for (const b of st.b){ const R = b.s * w, y = (((b.y - t * b.v) % 1.2) + 1.2) % 1.2 * h * .6 - R, x = b.x * w + Math.sin(t * .2 + b.p) * 18;
          const gr = g.createRadialGradient(x, y, R * .55, x, y, R), al = .11 * (.7 + .3 * Math.sin(t * .5 + b.p));
          const c = b.a ? A.rgba : a => `rgba(255,255,255,${a * .6})`;
          gr.addColorStop(0, c(al)); gr.addColorStop(.85, c(al * .9)); gr.addColorStop(1, c(0)); g.fillStyle = gr; g.beginPath(); g.arc(x, y, R, 0, TAU); g.fill(); }
        g.globalCompositeOperation = 'source-over';
      }},
    /* 12 · Sonar: soft rings sent out from the bottom, like a ship's sonar */
    sonar: {name: 'Sonar', draw(g, w, h, t, st, A){
        const cx = w / 2, cy = h * .16, M = Math.hypot(w, h) * .55;
        g.lineWidth = 1; g.strokeStyle = 'rgba(255,255,255,.04)';
        for (let i = 1; i < 7; i++){ g.beginPath(); g.arc(cx, cy, i * M * .15, 0, TAU); g.stroke(); }
        for (let i = 0; i < 12; i++){ const a = i * TAU / 12; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * M, cy + Math.sin(a) * M); g.stroke(); }
        for (let k = 0; k < 3; k++){ const p = ((t / 4.5) + k / 3) % 1, R = p * M * .95;
          g.strokeStyle = A.rgba(.42 * (1 - p) * (1 - p)); g.lineWidth = 1.5; g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.stroke(); }
        const sw = t * .5, gr = g.createLinearGradient(cx, cy, cx + Math.cos(sw) * M * .9, cy + Math.sin(sw) * M * .9);
        gr.addColorStop(0, A.rgba(.25)); gr.addColorStop(1, A.rgba(0)); g.strokeStyle = gr; g.lineWidth = 1.2; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(sw) * M, cy + Math.sin(sw) * M); g.stroke();
      }},
    /* 13 · Meridian: a fine wireframe globe turning slowly at the bottom */
    globe: {name: 'Meridian', draw(g, w, h, t, st, A){
        const R = w * .62, cx = w / 2, cy = h * .1 + R, rot = t * .06; g.lineWidth = 1;
        const gr = g.createRadialGradient(cx, cy - R, 0, cx, cy - R, R * .9); gr.addColorStop(0, A.rgba(.16)); gr.addColorStop(1, A.rgba(0)); g.fillStyle = gr; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 18; i++){ const lon = i / 18 * Math.PI + rot % (Math.PI / 18) * 18 / 18, c = Math.cos(lon), front = Math.sin(lon) > 0;
          g.strokeStyle = A.rgba(.07 + .22 * Math.abs(Math.sin(lon)) * (front ? 1 : .4)); g.beginPath(); g.ellipse(cx, cy, Math.abs(R * c), R, 0, 0, TAU); g.stroke(); }
        for (let j = 1; j < 9; j++){ const lat = j / 9 * Math.PI / 2, y = cy - Math.sin(lat) * R, rr = Math.cos(lat) * R;
          g.strokeStyle = A.rgba(.12); g.beginPath(); g.ellipse(cx, y, rr, rr * .16, 0, 0, TAU); g.stroke(); }
        g.strokeStyle = A.rgba(.45); g.lineWidth = 1.2; g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.stroke();
        const f = g.createLinearGradient(0, h * .3, 0, h * .62); f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(1, 'rgba(0,0,0,1)'); g.fillStyle = f; g.fillRect(0, h * .3, w, h * .7);
      }},
    /* 14 · Embers: warm sparks rising and fading */
    embers: {name: 'Embers', init(st){ const r = rnd(9); st.e = Array.from({length: 60}, () => ({x: r(), o: r(), v: .03 + r() * .05, s: .6 + r() * 1.6, p: r() * TAU})); },
      draw(g, w, h, t, st, A){
        let gr = g.createRadialGradient(w / 2, h * .62, 0, w / 2, h * .62, h * .45); gr.addColorStop(0, A.rgba(.16)); gr.addColorStop(1, A.rgba(0)); g.fillStyle = gr; g.fillRect(0, 0, w, h);
        g.globalCompositeOperation = 'lighter';
        for (const e of st.e){ const k = (e.o + t * e.v) % 1, y = h * (.62 - k * .64), x = e.x * w + Math.sin(t * .8 + e.p + k * 6) * 14 * k, a = Math.sin(k * Math.PI) * .75;
          g.fillStyle = A.rgba(a * .25); g.beginPath(); g.arc(x, y, e.s * 3, 0, TAU); g.fill(); g.fillStyle = A.rgba(a); g.beginPath(); g.arc(x, y, e.s * .8, 0, TAU); g.fill(); }
        g.globalCompositeOperation = 'source-over';
      }},
    /* 15 · Ridges: rows of fine lines that rise like a mountain range */
    ridges: {name: 'Ridges', draw(g, w, h, t, st, A){
        const rows = 22, top = h * .06, gap = h * .4 / rows; g.lineWidth = 1;
        for (let r = 0; r < rows; r++){ const y0 = top + r * gap, k = r / rows, pts = [];
          for (let i = 0; i <= 60; i++){ const u = i / 60, env = Math.exp(-((u - .5) ** 2) / .03);
            pts.push([u * w, y0 - env * gap * 5 * Math.max(0, .35 + wob(u * 9 + r * 1.3, t * .25 + r * .5) * .9)]); }
          g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.lineTo(w + 2, y0 + gap * 4); g.lineTo(-2, y0 + gap * 4); g.closePath(); g.fillStyle = '#000'; g.fill();
          g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
          const fade = k > .75 ? 1 - (k - .75) * 4 : 1;
          g.strokeStyle = r % 6 === 3 ? A.rgba(.5 * (.4 + k * .6) * fade) : `rgba(255,255,255,${(.1 + k * .14) * fade})`; g.stroke(); }
      }},
    /* 16 · Glow: the simplest one, a soft light breathing at the top */
    glow: {name: 'Glow', draw(g, w, h, t, st, A){
        const b = .75 + .25 * Math.sin(t * .4), gr = g.createRadialGradient(w * (.5 + .1 * Math.sin(t * .1)), -h * .1, 0, w / 2, -h * .1, h * .8);
        gr.addColorStop(0, A.rgba(.30 * b)); gr.addColorStop(.5, A.rgba(.08 * b)); gr.addColorStop(1, A.rgba(0)); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      }}
  };

  let cv = null, g = null, cur = null, st = {}, acc = {r: 239, g: 196, b: 88}, raf = 0, last = 0, t0 = performance.now(), W = 0, H = 0, still = false;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const A = () => ({...acc, rgba: a => `rgba(${acc.r},${acc.g},${acc.b},${Math.max(0, a)})`});
  const paused = () => document.hidden || document.body.classList.contains('layer-open') || document.body.classList.contains('drawer-open');
  function size(){
    if (!cv) return; const r = cv.parentNode.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
    W = r.width; H = r.height; cv.width = Math.round(W * d); cv.height = Math.round(H * d); g.setTransform(d, 0, 0, d, 0, 0); frame(true);
  }
  function frame(force){
    if (!cur || !g) return;
    const t = (performance.now() - t0) / 1000;
    g.clearRect(0, 0, W, H); SCENES[cur].draw(g, W, H, still ? 20 : t, st, A());
  }
  function loop(now){
    raf = 0; if (!cur || paused() || reduce.matches) return;
    if (now - last > 32){ last = now; frame(); }
    raf = requestAnimationFrame(loop);
  }
  const kick = () => { if (!raf && cur && !paused() && !reduce.matches) raf = requestAnimationFrame(loop); };
  function set(key, hex){
    const host = document.getElementById('bgfx'); if (!host) return;
    if (hex){ const m = hex.match(/\w\w/g).map(x => parseInt(x, 16)); acc = {r: m[0], g: m[1], b: m[2]}; }
    if (!SCENES[key]){ cur = null; host.hidden = true; if (raf) cancelAnimationFrame(raf), raf = 0; return; }
    host.hidden = false;
    if (!cv){ cv = document.createElement('canvas'); host.appendChild(cv); g = cv.getContext('2d'); addEventListener('resize', size); }
    if (key !== cur){ cur = key; st = {}; SCENES[key].init && SCENES[key].init(st, W, H); }
    size(); still = reduce.matches; kick();
  }
  document.addEventListener('visibilitychange', kick);
  new MutationObserver(kick).observe(document.body, {attributes: true, attributeFilter: ['class']});
  reduce.addEventListener && reduce.addEventListener('change', () => { still = reduce.matches; frame(); kick(); });
  window.CaravelBG = {scenes: Object.fromEntries(Object.entries(SCENES).map(([k, s]) => [k, s.name])), set,
    // draws one still frame of a scene into a small canvas (for the picker)
    thumb(c, key, hex){ const s = SCENES[key]; if (!s) return; const x = c.getContext('2d'), d = 2, w = c.clientWidth || 100, h = c.clientHeight || 160;
      c.width = w * d; c.height = h * d; x.setTransform(d, 0, 0, d, 0, 0); const m = (hex || '#efc458').match(/\w\w/g).map(v => parseInt(v, 16)), aa = {r: m[0], g: m[1], b: m[2]};
      const s2 = {}; s.init && s.init(s2, w, h); s.draw(x, w, h, 20, s2, {...aa, rgba: a => `rgba(${aa.r},${aa.g},${aa.b},${Math.max(0, a)})`}); }};
})();
