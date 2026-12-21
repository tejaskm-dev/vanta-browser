/* THE INVITATION — intro sequence engine.
 *
 * Every element is a pure function of time t (seconds), so any moment can be
 * opened directly:  ?t=17.9  (seek)   ?pause  (freeze)   ?debug  (scrubber)
 *                   ?code=ABC123  (shows "Invitation no. ABC123" on the title)
 *
 * Drawn layers move "on twos" (12 fps) for the limited-animation look; slams
 * and impacts are hand-timed per frame at 24 fps. The monologue text moves
 * smoothly, because Dracula never hurries.
 *
 * When the player accepts on the title screen, the page fires
 *   window  'vanta:intro-accepted'  (CustomEvent, detail: { code })
 */
(() => {
  'use strict';

  // ---------------------------------------------------------------- config
  const W = 1920, H = 1080;
  const Q = new URLSearchParams(location.search);
  const DEBUG = Q.has('debug');
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ASSETS = '../assets/frames/web/';
  const EYE_PLATE = '04-dracula-glare-c2.jpg';
  const CODE = (Q.get('code') || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 16).toUpperCase();

  // Each scene owns [start, end).
  const T = {
    hijack: [0, 2.8],
    arcade: [2.8, 7.6],
    vortex: [7.6, 13.6],
    drac:   [13.6, 20.4],
    eye:    [20.4, 27.8],
    seal:   [27.8, 36.4],
    credit: [36.4, 39.8],
    title:  [39.8, Infinity],
  };
  const PROMPT_AT = 42.4;

  // Global punctuation: inverted impact frames, flashes, camera shake, wipes.
  const IMPACTS = [13.5, 17.86, 25.36, 29.08];
  const FLASHES = [
    { t: 2.08, d: 0.09, c: '#d7261e' },
    { t: 29.12, d: 0.12, c: '#ede3d0' },
    { t: 41.5, d: 0.1, c: '#b8975a' },
  ];
  const SHAKES = [
    { t: 17.9, a: 16, d: 0.45 },
    { t: 25.4, a: 12, d: 0.4 },
    { t: 29.08, a: 26, d: 0.55 },
    { t: 41.5, a: 5, d: 0.25 },
  ];
  const WIPES = [{ t: 7.3, d: 0.3 }, { t: 36.0, d: 0.32 }];

  // ------------------------------------------------------------------ math
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, u) => a + (b - a) * u;
  const E = {
    lin: u => u,
    out: u => 1 - Math.pow(1 - u, 3),
    in: u => u * u * u,
    inOut: u => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2),
  };
  // keys: [[time, value, easeForTheSegmentThatStartsHere], ...]
  function kf(t, keys) {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 0; i < keys.length - 1; i++) {
      const [t0, v0, e] = keys[i], [t1, v1] = keys[i + 1];
      if (t < t1) return lerp(v0, v1, E[e || 'lin']((t - t0) / (t1 - t0)));
    }
    return keys[keys.length - 1][1];
  }
  // Quantise time: drawn layers hold each drawing for 2 frames.
  const step = (t, fps = 12) => Math.floor(t * fps + 1e-6) / fps;
  // Hand-timed frames: value for frame n after t0, or null before t0.
  function pick(t, t0, frames, fps = 24) {
    if (t < t0) return null;
    return frames[Math.min(frames.length - 1, Math.floor((t - t0) * fps + 1e-6))];
  }
  function hash(...n) {
    let h = 2166136261 >>> 0;
    for (const x of n) {
      h ^= Math.floor(x) >>> 0;
      h = Math.imul(h, 16777619) >>> 0;
      h ^= h >>> 13;
    }
    return h >>> 0;
  }
  function rng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ------------------------------------------------------------------- dom
  const stage = document.getElementById('stage');
  const world = document.getElementById('world');
  const fxLayer = document.getElementById('fx');
  const flashEl = document.getElementById('flash');
  const curtain = document.getElementById('curtain');
  const grainEl = document.getElementById('grain');
  const SVGNS = 'http://www.w3.org/2000/svg';

  function h(tag, cls, parent, html) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (html != null) el.innerHTML = html;
    if (parent) parent.appendChild(el);
    return el;
  }
  function s(tag, attrs, parent) {
    const el = document.createElementNS(SVGNS, tag);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(el);
    return el;
  }
  const images = [];
  function img(src, cls, parent) {
    const el = h('img', cls || 'plate', parent);
    el.src = ASSETS + src;
    el.alt = '';
    el.draggable = false;
    images.push(el);
    return el;
  }
  function place(el, o) {
    for (const k in o) el.style[k] = typeof o[k] === 'number' ? o[k] + 'px' : o[k];
    return el;
  }
  const fullSvg = parent => s('svg', { class: 'full', viewBox: `0 0 ${W} ${H}` }, parent);

  // Only touch the DOM when a value actually changes.
  const cache = new WeakMap();
  function css(el, prop, val) {
    let c = cache.get(el);
    if (!c) cache.set(el, (c = {}));
    if (c[prop] !== val) { c[prop] = val; el.style[prop] = val; }
  }
  function attr(el, name, val) {
    let c = cache.get(el);
    if (!c) cache.set(el, (c = {}));
    const k = '@' + name;
    if (c[k] !== val) { c[k] = val; el.setAttribute(name, val); }
  }

  // ------------------------------------------------------- shared builders
  // Calm monologue: word-by-word, with a breath after punctuation.
  function lines(parent, rows, t0, opt = {}) {
    const box = h('div', 'lines' + (opt.cls ? ' ' + opt.cls : ''), parent);
    const list = [];
    let tt = t0;
    const per = opt.per || 0.12;
    rows.forEach((row, ri) => {
      if (ri) h('br', null, box);
      row.split(' ').forEach((word, wi) => {
        if (wi) box.appendChild(document.createTextNode(' '));
        const sp = h('span', 'w', box);
        sp.textContent = word;
        list.push({ el: sp, t: tt });
        tt += per + (/[,:;]$/.test(word) ? 0.22 : /\.$/.test(word) ? 0.35 : 0);
      });
    });
    return { box, list, end: tt };
  }
  function renderLines(L, t) {
    for (const w of L.list) {
      const u = clamp((t - w.t) / 0.42);
      const e = E.out(u);
      css(w.el, 'opacity', e.toFixed(3));
      css(w.el, 'transform', u >= 1 ? 'none' : `translateY(${((1 - e) * 12).toFixed(1)}px)`);
      css(w.el, 'filter', u >= 1 || u <= 0 ? 'none' : `blur(${((1 - e) * 7).toFixed(1)}px)`);
    }
  }

  // Skewed black slab that slams in from the left in 3 drawings.
  function slab(parent, box) {
    return place(h('div', 'slab', parent), box);
  }
  function renderSlab(el, t, t0) {
    const v = pick(t, t0, [-1.05, -0.4, 0.04, 0]);
    css(el, 'opacity', v === null ? '0' : '1');
    if (v !== null) css(el, 'transform', `translateX(${(v * 100).toFixed(1)}%)`);
  }

  // Letter-card slam: every letter is its own cut-out card, one per frame.
  function slam(parent, text, t0, opt) {
    const el = h('div', 'slam', parent);
    const R = rng(opt.seed);
    const cards = [];
    let prev = -1;
    text.split('\n').forEach(rowText => {
      const row = h('div', 'row', el);
      for (const ch of rowText) {
        if (ch === ' ') { h('span', 'gap', row).style.width = (opt.size * 0.32).toFixed(0) + 'px'; continue; }
        let k = Math.floor(R() * opt.kinds.length);
        if (k === prev) k = (k + 1) % opt.kinds.length;
        prev = k;
        const c = h('span', 'card ' + opt.kinds[k], row);
        c.textContent = ch;
        const size = opt.size * (0.84 + R() * 0.32);
        c.style.fontSize = size.toFixed(0) + 'px';
        cards.push({
          el: c,
          t: t0 + cards.length * (opt.per || 1 / 24),
          rot: (R() - 0.5) * 14,
          dy: (R() - 0.5) * 0.16 * size,
        });
      }
    });
    return { el, cards, end: t0 + cards.length * (opt.per || 1 / 24) };
  }
  function renderSlam(S, t) {
    for (const c of S.cards) {
      const sc = pick(t, c.t, [2.2, 0.86, 1.06, 1]);
      css(c.el, 'opacity', sc === null ? '0' : '1');
      if (sc !== null) {
        const k = REDUCED ? 1 : sc;
        css(c.el, 'transform', `translateY(${c.dy.toFixed(1)}px) rotate(${c.rot.toFixed(1)}deg) scale(${k})`);
      }
    }
  }

  // Radial speed lines, redrawn every frame so they flicker like hand-drawn ones.
  function speedLines(g, key, cx, cy, n, inner, colors, seed) {
    if (g._key === key) return;
    g._key = key;
    if (key === null || REDUCED) { g.innerHTML = ''; return; }
    const R = rng(hash(key, seed));
    let out = '';
    for (let i = 0; i < n; i++) {
      const ang = R() * Math.PI * 2;
      const dw = 0.004 + R() * 0.016;
      const r0 = inner * (0.85 + R() * 0.7);
      const r1 = 2400;
      const p = (a, r) => `${(cx + Math.cos(a) * r).toFixed(0)},${(cy + Math.sin(a) * r).toFixed(0)}`;
      out += `<polygon points="${p(ang, r0)} ${p(ang - dw, r1)} ${p(ang + dw, r1)}" fill="${colors[i % colors.length]}"/>`;
    }
    g.innerHTML = out;
  }

  const scenes = [];
  function scene(name, render) {
    const el = h('div', 'scene', world);
    el.dataset.scene = name;
    const [a, b] = T[name];
    const sc = { el, a, b, render: null };
    scenes.push(sc);
    return sc;
  }

  // ===================================================== S0 — the hijack
  // The VANTA onboarding the player was just in, glitching, then cut in two.
  (function buildHijack() {
    const sc = scene('hijack');
    const { el, a } = sc;
    el.style.background = '#000';
    const ONBOARD = `<div class="onboard"><div class="onboard-card">
        <div class="onboard-mark">VANTA</div>
        <h1 class="onboard-title">Setting up your browser</h1>
        <div class="onboard-bar"><div class="onboard-fill"></div></div>
        <div class="onboard-note">Verifying your invitation…</div></div></div>`;
    // The cut runs from (-100, 650) to (2020, 430).
    const ux = 2120, uy = -220, len = Math.hypot(ux, uy);
    const u = [ux / len, uy / len], n = [-u[1], u[0]];
    const halves = [
      'polygon(0 0, 1920px 0, 1920px 440px, 0 640px)',
      'polygon(0 640px, 1920px 440px, 1920px 1080px, 0 1080px)',
    ].map(clip => {
      const half = h('div', 'layer', el, ONBOARD);
      half.style.clipPath = clip;
      return half;
    });
    const fills = el.querySelectorAll('.onboard-fill');
    const notes = el.querySelectorAll('.onboard-note');
    const svg = fullSvg(el);
    const cut = s('line', {
      x1: -100, y1: 650, x2: 2020, y2: 430, stroke: '#d7261e', 'stroke-width': 7,
      pathLength: 1, 'stroke-dasharray': 1, 'stroke-dashoffset': 1,
    }, svg);

    sc.render = t => {
      const prog = kf(t, [[a + 0.15, 0, 'out'], [a + 1.55, 0.74]]);
      fills.forEach(f => css(f, 'width', (prog * 100).toFixed(1) + '%'));
      const glitch = t >= 1.6 && t < 2.05;
      const fi = Math.floor(t * 24);
      const whisper = glitch && fi % 4 === 1;
      notes.forEach(nn => {
        const txt = whisper ? 'I have been expecting you.' : 'Verifying your invitation…';
        if (nn.textContent !== txt) nn.textContent = txt;
        css(nn, 'color', whisper ? '#d7261e' : '');
      });
      const d = kf(t, [[2.1, 0, 'in'], [2.5, 820]]);
      halves.forEach((half, i) => {
        const sgn = i === 0 ? -1 : 1;
        let x = sgn * (n[0] * d + u[0] * d * 0.35);
        let y = sgn * (n[1] * d + u[1] * d * 0.35);
        if (glitch && !REDUCED) {
          const R = rng(hash(fi, i + 1));
          x += (R() - 0.5) * (R() > 0.5 ? 70 : 14);
        }
        css(half, 'transform', `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`);
        css(half, 'filter', glitch && fi % 3 !== 0 ? 'drop-shadow(9px 0 0 rgba(215,38,30,.9))' : 'none');
      });
      const draw = pick(t, 1.95, [0.7, 0.3, 0]);
      attr(cut, 'stroke-dashoffset', draw === null ? 1 : draw);
      css(cut, 'opacity', String(kf(t, [[2.45, 1], [2.7, 0]])));
    };
  })();

  // ============================================ S1 — the cloister (line 1a)
  (function buildArcade() {
    const sc = scene('arcade');
    const { el, a, b } = sc;
    const wrap = h('div', 'layer', el);
    const plate = img('01-arcade.jpg', 'plate', wrap);
    plate.style.transformOrigin = '18% 46%';
    const txt = lines(el, ['For centuries,', 'I have watched humanity'], a + 0.6);
    place(txt.box, { left: 1300, top: 455, width: 600 });

    sc.render = t => {
      const tq = step(t);
      // Cut-in: a diagonal band that widens to full frame in 3 drawings.
      const p = pick(t, a, [0, 0.35, 1]);
      if (p === null || p >= 1) css(wrap, 'clipPath', 'none');
      else {
        const x0 = lerp(46, -40, p), x1 = lerp(54, 140, p);
        css(wrap, 'clipPath', `polygon(${x0 + 8}% 0, ${x1 + 8}% 0, ${x1 - 8}% 100%, ${x0 - 8}% 100%)`);
      }
      css(plate, 'transform', `scale(${kf(tq, [[a, 1.0, 'out'], [b, 1.07]]).toFixed(4)})`);
      renderLines(txt, t);
    };
  })();

  // ===================================== S2 — the clock and vortex (line 1b)
  (function buildVortex() {
    const sc = scene('vortex');
    const { el, a, b } = sc;
    const CX = 1300, CY = 560;
    const plate = img('02-clock.jpg', 'plate', el);
    plate.style.transformOrigin = '96% 86%';
    plate.style.filter = 'brightness(.42) contrast(1.15) saturate(.8)';
    const glow = h('div', 'layer', el);
    glow.style.background = `radial-gradient(circle at ${CX}px ${CY}px, rgba(215,38,30,.6), rgba(94,10,16,.35) 32%, transparent 62%)`;
    glow.style.mixBlendMode = 'screen';
    const vx = h('div', 'vortex', el);
    vx.style.perspectiveOrigin = `${CX}px ${CY}px`;
    const orbit = place(h('div', 'orbit', vx), { left: CX, top: CY });

    const HAND = `<svg class="vhand" width="70" height="460" viewBox="-35 -430 70 460">
      <path d="M0-430 12-360 5-352 18-318 0-286-18-318-5-352-12-360Z M-5-286 5-286 7-40 16-30 0 0-16-30-7-40Z"
        fill="#0b0809" stroke="#ede3d0" stroke-width="3" stroke-linejoin="round"/>
      <circle r="15" fill="#d7261e" stroke="#0b0809" stroke-width="4"/></svg>`;
    const R = rng(77);
    const suits = [['♠', 0], ['♥', 1], ['♦', 1], ['♣', 0]];
    const ranks = ['A', 'K', 'Q', 'J', 'X', 'VII', 'III'];
    const romans = ['XII', 'III', 'VI', 'IX', 'I', 'IV', 'VIII', 'XI'];
    const items = [];
    for (let i = 0; i < 36; i++) {
      const wrap = h('div', 'vx', orbit);
      if (i < 22) {
        const c = h('div', 'vcard', wrap);
        const [su, red] = suits[i % 4];
        const rk = ranks[Math.floor(R() * ranks.length)];
        h('div', 'face' + (red ? ' red' : ''), c, `<span class="idx">${rk}<br>${su}</span><span class="pip">${su}</span>`);
        h('div', 'back', c, '◆');
      } else if (i < 31) {
        const nEl = h('div', 'vnum', wrap);
        nEl.textContent = romans[(i - 22) % romans.length];
        nEl.style.fontSize = (110 + R() * 130).toFixed(0) + 'px';
        nEl.style.color = R() > 0.4 ? 'var(--ivory)' : 'var(--red)';
        nEl.style.webkitTextStroke = '2px #0b0809';
      } else {
        wrap.innerHTML = HAND;
      }
      items.push({
        el: wrap,
        z0: R() * 3400, v: 700 + R() * 700,
        phi0: R() * Math.PI * 2, w: 0.45 + R() * 0.35,
        r: 260 + R() * 760,
        rx: R() * 360, ry: R() * 360, rz: R() * 360,
        sx: (R() - 0.5) * 160, sy: (R() - 0.5) * 220, sz: (R() - 0.5) * 120,
      });
    }

    const slb = slab(el, { left: -60, top: 400, width: 1010, height: 270 });
    const txt = lines(el, ['search for answers to questions', 'it was never prepared to ask.'], a + 0.55);
    place(txt.box, { left: 96, top: 445, width: 860 });

    sc.render = t => {
      const tq = REDUCED ? t : step(t);
      const entry = pick(t, a, [1.18, 1.06, 1]) || 1;
      const sc0 = kf(tq, [[a, 1.0, 'out'], [b, 1.09]]) * entry;
      const rot = kf(tq, [[a, 0, 'out'], [b, -3]]);
      css(plate, 'transform', `scale(${sc0.toFixed(4)}) rotate(${rot.toFixed(2)}deg)`);
      const lt = (tq - a) * (REDUCED ? 0.35 : 1) + 3;
      for (const it of items) {
        const z = ((it.z0 + lt * it.v) % 3400) - 2700;
        const phi = it.phi0 + lt * it.w;
        const x = Math.cos(phi) * it.r, y = Math.sin(phi) * it.r * 0.82;
        const op = clamp((z + 2700) / 700) * clamp((700 - z) / 260);
        css(it.el, 'opacity', op.toFixed(2));
        css(it.el, 'transform',
          `translate3d(${x.toFixed(0)}px, ${y.toFixed(0)}px, ${z.toFixed(0)}px) ` +
          `rotateZ(${(it.rz + lt * it.sz).toFixed(0)}deg) rotateY(${(it.ry + lt * it.sy).toFixed(0)}deg) ` +
          `rotateX(${(it.rx + lt * it.sx).toFixed(0)}deg)`);
      }
      renderSlab(slb, t, a + 0.3);
      renderLines(txt, t);
    };
  })();

  // ==================== S3 — Dracula: "Yet you defied…" / "How fascinating."
  (function buildDracula() {
    const sc = scene('drac');
    const { el, a } = sc;
    h('div', 'fill', el).style.background = 'var(--red)';
    const svg = fullSvg(el);
    // Cut-paper shards that "boil": redrawn with a slight wobble 8 times a second.
    const SHARDS = [
      { c: '#0b0809', p: [[-20, -20], [820, -20], [470, 150], [210, 430], [-20, 560]] },
      { c: '#5e0a10', p: [[260, 640], [1010, 360], [1060, 410], [380, 720]] },
      { c: '#0b0809', p: [[-20, 930], [1340, 250], [1372, 276], [-20, 985]] },
      { c: '#0b0809', p: [[1940, 1100], [1940, 600], [1480, 880], [1120, 1100]] },
      { c: '#ede3d0', p: [[640, 120], [770, 76], [700, 190]] },
      { c: '#ede3d0', p: [[104, 636], [196, 596], [150, 706]] },
    ];
    const shardEls = SHARDS.map(sh => s('polygon', { fill: sh.c }, svg));
    const gSpeed = s('g', {}, svg);
    const fig = img('03-dracula-watch-cutout.png', 'plate', el);
    fig.style.filter = 'drop-shadow(-16px 12px 0 #0b0809)';
    const slb = slab(el, { left: -60, top: 790, width: 1180, height: 200 });
    const txt = lines(el, ['Yet you defied', 'what should have been inevitable.'], a + 0.8);
    place(txt.box, { left: 104, top: 812, width: 1000 });
    const sm = slam(el, 'How\nfascinating.', a + 4.3, {
      size: 108, seed: 11, kinds: ['k-ivory', 'k-black', 'k-bare', 'k-blackred'],
    });
    place(sm.el, { left: 70, top: 214 });

    sc.render = t => {
      const key = Math.floor(t * 8);
      if (svg._boil !== key) {
        svg._boil = key;
        SHARDS.forEach((sh, i) => {
          const R = rng(hash(key, i + 40));
          attr(shardEls[i], 'points', sh.p.map(([x, y]) =>
            `${(x + (R() - 0.5) * 18).toFixed(0)},${(y + (R() - 0.5) * 18).toFixed(0)}`).join(' '));
        });
      }
      const tq = step(t);
      const slide = pick(t, a, [380, 380, 90, 90, -18, -18, 0]) ?? 0;
      css(fig, 'transform', `translateX(${slide}px) scale(${kf(tq, [[a, 1, 'out'], [sc.b, 1.045]]).toFixed(4)})`);
      const sl = t >= a + 4.26 && t < a + 4.9 ? Math.floor(t * 24) : null;
      speedLines(gSpeed, sl, 560, 400, 44, 260, ['#0b0809', '#0b0809', '#ede3d0'], 5);
      renderSlab(slb, t, a + 0.55);
      renderLines(txt, t);
      renderSlam(sm, t);
    };
  })();

  // ===================== S4 — the eye: "I confess…" / "my undivided attention."
  (function buildEye() {
    const sc = scene('eye');
    const { el, a, b } = sc;
    el.style.background = '#000';
    const wrap = h('div', 'layer', el);
    const plate = img(EYE_PLATE, 'plate', wrap);
    plate.style.transformOrigin = '50% 58%';
    const dim = h('div', 'fill', el);
    dim.style.background = '#000';
    const svg = fullSvg(el);
    const gSpeed = s('g', {}, svg);
    const slb = slab(el, { left: -60, top: 868, width: 2040, height: 150 });
    const txt = lines(el, ['I confess, your defiance has earned what few mortals ever have:'], a + 1.0, { cls: 'small' });
    place(txt.box, { left: 0, top: 902, width: 1920, textAlign: 'center' });
    const SLAM_AT = a + 4.96;
    const sm = slam(el, 'my undivided\nattention.', SLAM_AT, {
      size: 118, seed: 23, kinds: ['k-ivory', 'k-red', 'k-black', 'k-bare', 'k-blackred'],
    });
    place(sm.el, { left: 110, top: 130 });

    sc.render = t => {
      // Eyelid: an almond mask that opens and later closes in held drawings.
      const open = pick(t, a + 0.1, [2, 2, 9, 9, 26, 26, 200]);
      const close = pick(t, b - 0.3, [26, 9, 2, 0]);
      const ry = close !== null ? close : open === null ? 0 : open;
      css(wrap, 'clipPath', ry >= 200 ? 'none' : `ellipse(62% ${ry}% at 50% 57%)`);
      const tq = step(t);
      let k = kf(tq, [[a, 1.02, 'out'], [SLAM_AT - 0.04, 1.1]]);
      const crash = pick(t, SLAM_AT - 0.04, [1.25, 1.42, 1.55]);
      if (crash !== null) k = crash + kf(tq, [[SLAM_AT, 0], [b, 0.05]]);
      css(plate, 'transform', `scale(${k.toFixed(4)})`);
      css(dim, 'opacity', String(kf(t, [[SLAM_AT, 0], [SLAM_AT + 0.08, 0.32]])));
      const sl = t >= SLAM_AT - 0.04 && t < SLAM_AT + 0.75 ? Math.floor(t * 24) : null;
      speedLines(gSpeed, sl, 960, 626, 52, 330, ['#ede3d0', '#d7261e', '#ede3d0'], 9);
      renderSlab(slb, t, a + 0.75);
      renderLines(txt, t);
      renderSlam(sm, t);
    };
  })();

  // ======================= S5 — the seal: "Consider this an invitation, …"
  (function buildSeal() {
    const sc = scene('seal');
    const { el, a, b } = sc;
    const SEAL = [912, 518];
    const IMPACT = 29.08;
    const plates = h('div', 'layer', el);
    const before = img('05-seal-before.jpg', 'plate', plates);
    const after = img('05-seal-after.jpg', 'plate', plates);
    for (const p of [before, after]) p.style.transformOrigin = `${SEAL[0]}px ${SEAL[1]}px`;
    const svg = fullSvg(el);
    const gSpeed = s('g', {}, svg);
    const drops = Array.from({ length: 11 }, () => s('ellipse', { fill: '#a3121a', rx: 0, ry: 0 }, svg));
    // The stamp cut-out: its face centre sits at (188, 400) inside a 580px box.
    const stamp = place(h('div', 'stamp', el), {
      left: SEAL[0] - 188, top: SEAL[1] - 400, width: 580, height: 580, transformOrigin: '188px 400px',
    });
    img('05-stamp-cutout.png', 'plate', stamp).style.objectFit = 'contain';
    const glint = s('g', {}, svg);
    s('path', { d: 'M0-64 9-9 64 0 9 9 0 64-9 9-64 0-9-9Z', fill: '#b8975a' }, glint);
    s('path', { d: 'M0-30 4-4 30 0 4 4 0 30-4 4-30 0-4-4Z', fill: '#fff6e0' }, glint);

    const top = slab(el, { left: -60, top: 64, width: 1500, height: 176 });
    const t1 = lines(el, ['Consider this'], a + 2.4);
    place(t1.box, { left: 100, top: 112 });
    const sm = slam(el, 'an invitation,', a + 3.2, {
      size: 96, seed: 31, kinds: ['k-goldblack', 'k-ox', 'k-goldbare', 'k-goldblack'],
    });
    place(sm.el, { left: 470, top: 92 });
    const bot = slab(el, { left: 250, top: 878, width: 1760, height: 150 });
    const t2 = lines(el, ['though I cannot promise you will remain unchanged by its acceptance.'], a + 4.1, { cls: 'small' });
    place(t2.box, { right: 96, top: 912, textAlign: 'right' });

    sc.render = t => {
      const tq = step(t);
      const settle = pick(t, a, [1.12, 1.04, 1]) || 1;
      const push = kf(tq, [[IMPACT + 0.5, 1, 'inOut'], [b, 1.16]]);
      for (const p of [before, after]) css(p, 'transform', `scale(${(settle * push).toFixed(4)})`);
      css(after, 'opacity', t >= IMPACT ? '1' : '0');

      // Stamp: approach, anticipation, a 3-frame drop, hold, snap away.
      let st = null;
      if (t >= a + 0.1 && t < IMPACT) {
        if (t < 28.5) {
          const u = E.out(clamp((tq - (a + 0.1)) / (28.5 - a - 0.1)));
          st = [lerp(560, 70, u), lerp(-520, -80, u), lerp(1.9, 1.12, u)];
        } else if (t < 28.95) {
          const u = E.inOut(clamp((tq - 28.5) / 0.45));
          st = [lerp(70, 96, u), lerp(-80, -124, u), lerp(1.12, 1.2, u)];
        } else {
          st = pick(t, 28.95, [[96, -124, 1.2], [46, -56, 1.09], [14, -16, 1.02]]);
        }
      } else if (t >= IMPACT && t < 29.5) {
        st = pick(t, IMPACT, [[0, 0, 0.97], [0, 0, 0.97], [0, 0, 1]]);
      } else if (t >= 29.5) {
        st = pick(t, 29.5, [[120, -150, 1.15], [320, -380, 1.5], [640, -700, 2.1], null]);
      }
      css(stamp, 'display', st ? 'block' : 'none');
      if (st) css(stamp, 'transform', `translate(${st[0]}px, ${st[1]}px) scale(${st[2]})`);

      // Wax splat: droplets thrown out radially for 7 frames.
      const f = Math.floor((t - IMPACT) * 24);
      drops.forEach((d, i) => {
        if (f < 0 || f > 6 || REDUCED) { attr(d, 'rx', 0); attr(d, 'ry', 0); return; }
        const R = rng(hash(i, 3));
        const ang = R() * Math.PI * 2, dist = 120 + R() * 60 + f * (34 + R() * 30);
        const size = (10 + R() * 14) * (1 - f / 8);
        attr(d, 'cx', (SEAL[0] + Math.cos(ang) * dist).toFixed(0));
        attr(d, 'cy', (SEAL[1] + Math.sin(ang) * dist * 0.7).toFixed(0));
        attr(d, 'rx', (size * 1.8).toFixed(1));
        attr(d, 'ry', size.toFixed(1));
        attr(d, 'transform', `rotate(${(ang * 180 / Math.PI).toFixed(0)} ${(SEAL[0] + Math.cos(ang) * dist).toFixed(0)} ${(SEAL[1] + Math.sin(ang) * dist * 0.7).toFixed(0)})`);
      });
      const sl = t >= IMPACT && t < IMPACT + 0.38 ? Math.floor(t * 24) : null;
      speedLines(gSpeed, sl, SEAL[0], SEAL[1], 48, 240, ['#0b0809', '#0b0809', '#d7261e'], 13);

      // Gold glint on the crest once the stamp lifts.
      const g = kf(t, [[29.72, 0, 'out'], [29.9, 1.25, 'in'], [30.3, 0]]);
      const gp = push * settle;
      const gx = SEAL[0] + 40 * gp, gy = SEAL[1] - 30 * gp;
      attr(glint, 'transform', `translate(${gx.toFixed(0)} ${gy.toFixed(0)}) rotate(${(kf(t, [[29.72, 0], [30.3, 60]])).toFixed(0)}) scale(${g.toFixed(3)})`);

      renderSlab(top, t, a + 2.2);
      renderLines(t1, t);
      renderSlam(sm, t);
      renderSlab(bot, t, a + 3.9);
      renderLines(t2, t);
    };
  })();

  // ============================================== S6 — "μLearn presents"
  (function buildCredit() {
    const sc = scene('credit');
    const { el, a } = sc;
    el.style.background = '#000';
    const credit = h('div', 'credit', el);
    const chars = [...'μLearn presents'].map(ch => {
      const sp = h('span', 'ch', credit);
      sp.textContent = ch;
      return sp;
    });
    const cursor = h('span', 'cursor', credit);
    const rule = place(h('div', 'rule', el), { top: 590 });
    rule.innerHTML = `<svg viewBox="-260 -14 520 28">
      <line class="rl" x1="-24" y1="0" x2="-250" y2="0" stroke="#ede3d0" stroke-width="2" pathLength="1" stroke-dasharray="1"/>
      <line class="rl" x1="24" y1="0" x2="250" y2="0" stroke="#ede3d0" stroke-width="2" pathLength="1" stroke-dasharray="1"/>
      <path class="rd" d="M0-11 11 0 0 11-11 0Z" fill="#d7261e"/></svg>`;
    const rl = rule.querySelectorAll('.rl');
    const rd = rule.querySelector('.rd');
    const T0 = a + 0.4, PER = 0.055, OUT = 39.4;

    sc.render = t => {
      const on = t < OUT;
      css(credit, 'opacity', on ? '1' : '0');
      css(rule, 'opacity', on ? '1' : '0');
      const typed = Math.floor((t - T0) / PER) + 1;
      chars.forEach((c, i) => css(c, 'opacity', i < typed ? '1' : '0'));
      const typing = t >= T0 && typed <= chars.length;
      const blink = typing || Math.floor((t - T0) * 2) % 2 === 0;
      css(cursor, 'opacity', t >= a + 0.1 && blink ? '1' : '0');
      const r = kf(t, [[T0 + 1.15, 1, 'out'], [T0 + 1.55, 0]]);
      rl.forEach(l => attr(l, 'stroke-dashoffset', r.toFixed(3)));
      attr(rd, 'transform', `scale(${(pick(t, T0 + 1.1, [1.8, 0.8, 1]) ?? 0)})`);
    };
  })();

  // ================================================= S7 — THE INVITATION
  (function buildTitle() {
    const sc = scene('title');
    const { el, a } = sc;
    el.style.background = '#000';
    const plate = img('07-title-bg.jpg', 'plate', el);
    const embers = h('canvas', 'embers', el);
    embers.width = W; embers.height = H;
    const ctx = embers.getContext('2d');
    // A code-drawn clock bezel that turns behind the title.
    const svg = fullSvg(el);
    const ring = s('g', {}, svg);
    const ringIn = s('g', {}, svg);
    const CX = 960, CY = 500;
    s('circle', { r: 430, fill: 'none', stroke: 'rgba(184,151,90,.38)', 'stroke-width': 2 }, ring);
    s('circle', { r: 404, fill: 'none', stroke: 'rgba(184,151,90,.22)', 'stroke-width': 1 }, ring);
    for (let i = 0; i < 60; i++) {
      const ang = (i / 60) * Math.PI * 2, major = i % 5 === 0;
      const r0 = 404, r1 = 404 - (major ? 26 : 10);
      s('line', {
        x1: (Math.cos(ang) * r0).toFixed(1), y1: (Math.sin(ang) * r0).toFixed(1),
        x2: (Math.cos(ang) * r1).toFixed(1), y2: (Math.sin(ang) * r1).toFixed(1),
        stroke: major ? 'rgba(215,38,30,.75)' : 'rgba(237,227,208,.22)', 'stroke-width': major ? 3 : 1.5,
      }, ring);
    }
    ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((rn, i) => {
      const ang = (i / 12) * 360;
      const g = s('g', { transform: `rotate(${ang}) translate(0 -352)` }, ring);
      const tx = s('text', {
        'text-anchor': 'middle', 'dominant-baseline': 'middle', fill: 'rgba(237,227,208,.26)',
        'font-family': 'Bodoni Moda, Didot, Georgia, serif', 'font-size': 34, 'font-weight': 600,
      }, g);
      tx.textContent = rn;
    });
    s('circle', { r: 300, fill: 'none', stroke: 'rgba(184,151,90,.2)', 'stroke-width': 1.5, 'stroke-dasharray': '2 10' }, ringIn);
    for (let i = 0; i < 4; i++) {
      s('path', { d: 'M0-312 9-300 0-288-9-300Z', fill: 'rgba(215,38,30,.7)', transform: `rotate(${i * 90 + 45})` }, ringIn);
    }

    const wrapT = h('div', 'title-wrap', el);
    const the = h('div', 'title-the', wrapT);
    the.textContent = 'THE';
    const main = h('div', 'title-main', wrapT);
    const letters = [...'INVITATION'].map(ch => {
      const sp = h('span', 'L', main);
      sp.textContent = ch;
      return sp;
    });
    const orn = h('div', 'title-orn', wrapT);
    orn.innerHTML = `<svg viewBox="-450 -30 900 60">
      <line class="ol" x1="-40" y1="0" x2="-420" y2="0" stroke="#b8975a" stroke-width="2" pathLength="1" stroke-dasharray="1"/>
      <line class="ol" x1="40" y1="0" x2="420" y2="0" stroke="#b8975a" stroke-width="2" pathLength="1" stroke-dasharray="1"/>
      <g class="od"><path d="M0-24 24 0 0 24-24 0Z" fill="none" stroke="#b8975a" stroke-width="2"/>
      <path d="M0-11 11 0 0 11-11 0Z" fill="#d7261e"/></g>
      <circle class="oc" cx="-432" r="4" fill="#b8975a"/><circle class="oc" cx="432" r="4" fill="#b8975a"/></svg>`;
    const ol = orn.querySelectorAll('.ol');
    const od = orn.querySelector('.od');
    const oc = orn.querySelectorAll('.oc');
    const codeLine = h('div', 'code-line', wrapT);
    if (CODE) codeLine.textContent = 'Invitation no. ' + CODE;
    const slash = s('polygon', { fill: '#d7261e', points: '' }, svg);
    const prompt = h('div', 'prompt', el);
    prompt.textContent = 'Press any key to accept';

    const L0 = 40.55, LPER = 0.075;
    sc.render = t => {
      css(plate, 'opacity', String(kf(t, [[a, 0], [a + 0.45, 1]])));
      css(plate, 'transform', `scale(${kf(t, [[a, 1.08, 'out'], [a + 1.6, 1]]).toFixed(4)})`);
      const spin = REDUCED ? 0 : (t - a) * 3;
      const ringOp = kf(t, [[a + 0.1, 0], [a + 0.8, 1]]);
      attr(ring, 'transform', `translate(${CX} ${CY}) rotate(${spin.toFixed(2)})`);
      attr(ringIn, 'transform', `translate(${CX} ${CY}) rotate(${(-spin * 1.6).toFixed(2)})`);
      css(ring, 'opacity', ringOp.toFixed(3));
      css(ringIn, 'opacity', ringOp.toFixed(3));

      css(the, 'opacity', String(kf(t, [[40.2, 0, 'out'], [40.6, 1]])));
      css(the, 'letterSpacing', kf(t, [[40.2, 0.6, 'out'], [40.8, 0.34]]).toFixed(3) + 'em');
      letters.forEach((l, i) => {
        const dir = i % 2 ? 1 : -1;
        const f = pick(t, L0 + i * LPER, [0, 1, 2, 3], 12);
        if (f === null) { css(l, 'opacity', '0'); return; }
        const dx = [340, 90, -12, 0][f] * dir, blur = [14, 5, 0, 0][f];
        css(l, 'opacity', f === 0 ? '0.6' : '1');
        css(l, 'transform', REDUCED || f === 3 ? 'none' : `translateX(${dx}px) skewX(${-dir * [18, 6, 0, 0][f]}deg)`);
        css(l, 'filter', REDUCED || blur === 0 ? 'none' : `blur(${blur}px)`);
      });

      // Landing flare: a red slash across the title for 3 frames.
      const sf = pick(t, 41.5, [0, 1, 2, 3]);
      if (sf === null || sf === 3) attr(slash, 'points', '');
      else {
        const x0 = [-200, 500, 1300][sf];
        attr(slash, 'points', `${x0},612 ${x0 + 900},470 ${x0 + 900},486 ${x0},630`);
      }
      const oDraw = kf(t, [[41.55, 1, 'out'], [42.0, 0]]);
      ol.forEach(l => attr(l, 'stroke-dashoffset', oDraw.toFixed(3)));
      attr(od, 'transform', `scale(${(pick(t, 41.55, [1.9, 0.8, 1.05, 1]) ?? 0)})`);
      oc.forEach(c => css(c, 'opacity', t >= 41.95 ? '1' : '0'));
      css(codeLine, 'opacity', String(kf(t, [[42.0, 0], [42.5, 1]])));

      const pOp = t < PROMPT_AT ? 0 : 0.42 + 0.58 * (0.5 + 0.5 * Math.cos(((t - PROMPT_AT) / 2.4) * Math.PI * 2 + Math.PI));
      css(prompt, 'opacity', (t < PROMPT_AT ? 0 : Math.min(pOp, kf(t, [[PROMPT_AT, 0], [PROMPT_AT + 0.6, 1]]))).toFixed(3));

      // Embers: deterministic in t, so the idle loop never repeats a pattern visibly.
      ctx.clearRect(0, 0, W, H);
      const emOp = kf(t, [[a + 0.2, 0], [a + 1.2, 1]]);
      for (let i = 0; i < 70; i++) {
        const R = rng(hash(i, 71));
        const v = 22 + R() * 46, x0 = R() * W, amp = 10 + R() * 40, w = 0.3 + R() * 0.8, ph = R() * 6.28;
        const yy = H + 40 - ((t * v + R() * 1300) % 1300);
        const xx = x0 + Math.sin(t * w + ph) * amp;
        const size = 1.2 + R() * 2.8;
        const life = clamp((H + 40 - yy) / 200) * clamp(yy / 380);
        ctx.globalAlpha = emOp * life * (0.45 + R() * 0.55);
        ctx.fillStyle = R() > 0.3 ? '#d7261e' : '#b8975a';
        ctx.fillRect(xx, yy, size, size);
      }
      ctx.globalAlpha = 1;
      if (acceptedAt !== null) {
        const u = clamp((t - acceptedAt) / 0.7);
        css(wrapT, 'transform', `scale(${(1 - 0.05 * E.out(u)).toFixed(4)})`);
      }
    };
  })();

  // ============================================================ fx layer
  const wipeBlack = h('div', 'fill', fxLayer);
  wipeBlack.style.background = '#000';
  const wipeRed = h('div', 'fill', fxLayer);
  wipeRed.style.background = 'var(--red)';
  function renderWipes(t) {
    const w = WIPES.find(w => t >= w.t && t < w.t + w.d);
    css(wipeRed, 'display', w ? 'block' : 'none');
    css(wipeBlack, 'display', w ? 'block' : 'none');
    if (!w) return;
    const frames = Math.max(2, Math.round(w.d * 24));
    const p = clamp(Math.floor((t - w.t) * 24) / (frames - 1));
    const X = lerp(W + 200, -760, p);
    css(wipeRed, 'clipPath', `polygon(${X}px 0, ${X + 440}px 0, ${X + 180}px ${H}px, ${X - 260}px ${H}px)`);
    css(wipeBlack, 'clipPath', `polygon(${X + 440}px 0, ${W + 900}px 0, ${W + 900}px ${H}px, ${X + 180}px ${H}px)`);
  }
  function shakeAt(t) {
    let x = 0, y = 0, r = 0;
    for (const sh of SHAKES) {
      const dt = t - sh.t;
      if (dt < 0 || dt > sh.d) continue;
      const k = 1 - dt / sh.d;
      const R = rng(hash(Math.floor(t * 12), sh.t * 100));
      x += (R() - 0.5) * 2 * sh.a * k;
      y += (R() - 0.5) * 2 * sh.a * k;
      r += (R() - 0.5) * sh.a * 0.05 * k;
    }
    return { x, y, r };
  }

  // Print grain: one noise tile, nudged 12 times a second.
  (function makeGrain() {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    const d = g.createImageData(256, 256);
    const R = rng(1234);
    for (let i = 0; i < d.data.length; i += 4) {
      const v = (R() * 255) | 0;
      d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
      d.data[i + 3] = 255;
    }
    g.putImageData(d, 0, 0);
    grainEl.style.backgroundImage = `url(${c.toDataURL()})`;
  })();

  // ============================================================ the clock
  let startT = parseFloat(Q.get('t')) || 0;
  let paused = Q.has('pause');
  let clock0 = performance.now();
  let frozen = startT;
  let acceptedAt = null, fired = false, lastGrain = -1;
  const now = () => (paused ? frozen : startT + (performance.now() - clock0) / 1000);
  function seek(t) { startT = frozen = Math.max(0, t); clock0 = performance.now(); acceptedAt = null; fired = false; }
  function setPaused(p) { if (p) frozen = now(); else { startT = frozen; clock0 = performance.now(); } paused = p; }

  function render(t) {
    for (const sc of scenes) {
      const on = t >= sc.a && t < sc.b;
      css(sc.el, 'display', on ? 'block' : 'none');
      if (on) sc.render(t);
    }
    renderWipes(t);
    const sh = REDUCED ? { x: 0, y: 0, r: 0 } : shakeAt(t);
    css(world, 'transform', sh.x || sh.y ? `translate(${sh.x.toFixed(1)}px, ${sh.y.toFixed(1)}px) rotate(${sh.r.toFixed(2)}deg)` : 'none');
    const inv = !REDUCED && IMPACTS.some(i => t >= i && t < i + 2 / 24);
    css(world, 'filter', inv ? 'invert(1) grayscale(1) contrast(1.6)' : 'none');
    let fl = 0, flc = '#ede3d0';
    for (const f of FLASHES) if (t >= f.t && t < f.t + f.d) { fl = 1 - (t - f.t) / f.d; flc = f.c; }
    css(flashEl, 'opacity', REDUCED ? '0' : fl.toFixed(2));
    css(flashEl, 'background', flc);
    const gk = Math.floor(t * 12);
    if (gk !== lastGrain) {
      lastGrain = gk;
      const R = rng(hash(gk, 9));
      grainEl.style.backgroundPosition = `${(R() * 256) | 0}px ${(R() * 256) | 0}px`;
    }
    let cur = 0;
    if (acceptedAt !== null) {
      cur = clamp((t - acceptedAt) / 0.7);
      if (cur >= 1 && !fired) {
        fired = true;
        document.documentElement.dataset.state = 'accepted';
        window.dispatchEvent(new CustomEvent('vanta:intro-accepted', { detail: { code: CODE || null } }));
      }
    }
    css(curtain, 'opacity', cur.toFixed(3));
    if (DEBUG) updateDebug(t);
  }

  function accept() {
    const t = now();
    if (acceptedAt !== null || t < PROMPT_AT) return;
    acceptedAt = t;
  }
  addEventListener('keydown', e => {
    if (DEBUG && debugKey(e)) return;
    if (e.repeat || e.metaKey || e.ctrlKey) return;
    accept();
  });
  stage.addEventListener('pointerdown', accept);

  // Fit the 1920×1080 stage to any window.
  function fit() { stage.style.transform = `translate(-50%, -50%) scale(${Math.min(innerWidth / W, innerHeight / H)})`; }
  addEventListener('resize', fit);
  fit();

  // ---------------------------------------------------------------- debug
  let updateDebug = () => {}, debugKey = () => false;
  if (DEBUG) {
    document.body.classList.add('debug');
    const bar = document.getElementById('debug');
    bar.hidden = false;
    const btn = document.getElementById('dbg-play');
    const scrub = document.getElementById('dbg-scrub');
    const out = document.getElementById('dbg-time');
    let dragging = false;
    btn.addEventListener('click', () => setPaused(!paused));
    scrub.addEventListener('pointerdown', () => { dragging = true; });
    scrub.addEventListener('pointerup', () => { dragging = false; });
    scrub.addEventListener('input', () => { seek(parseFloat(scrub.value)); if (paused) frozen = startT; });
    updateDebug = t => {
      btn.textContent = paused ? 'Play' : 'Pause';
      if (!dragging) scrub.value = String(Math.min(t, 50));
      out.textContent = t.toFixed(2);
    };
    debugKey = e => {
      const stepBy = e.shiftKey ? 1 : 1 / 24;
      if (e.key === ' ') { setPaused(!paused); }
      else if (e.key === 'ArrowRight') { setPaused(true); frozen = now() + stepBy; }
      else if (e.key === 'ArrowLeft') { setPaused(true); frozen = Math.max(0, now() - stepBy); }
      else return false;
      e.preventDefault();
      return true;
    };
  }

  // ---------------------------------------------------------------- start
  function loop() { render(now()); requestAnimationFrame(loop); }
  const ready = Promise.all(images.map(i => i.decode().catch(() => {})));
  const fonts = document.fonts ? document.fonts.ready : Promise.resolve();
  Promise.race([Promise.all([ready, fonts]), new Promise(r => setTimeout(r, 6000))]).then(() => {
    clock0 = performance.now();
    if (paused) frozen = startT;
    requestAnimationFrame(loop);
  });
  // Expose a tiny handle for capture scripts and the VANTA shell.
  window.INTRO = { seek, pause: () => setPaused(true), play: () => setPaused(false), now, render };
})();
