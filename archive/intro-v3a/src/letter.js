// Acts 2–4: the letter. One sentence at a time, small, alone in the dark.
import { W, H, C, F, clamp, E, lerp, rng, hash } from './core.js';
import { font, surfaceWord, layout, wordTimes, blurText, glowText } from './draw.js';
import { LINES, greeting } from './script.js';

export const T_LETTER = {
  on: 12.6,
  greet: [13.1, 15.4],
  l1: 15.9, l1Out: 24.0,
  l2: 24.8, l2Out: 30.2,
  l2b: 31.1, l2bOut: 34.4,
  l3: 35.0, l3b: 39.3, l3Out: 42.9,
  l4: 43.6, l4Out: 52.2,
  end: 52.8,
};

const BONE = C.white;
const RED = '#e3262c';
const SIZE = 46;
const MAXW = 1040;
const cache = new Map();

function laid(ctx, text, size) {
  const k = `${size}|${text}`;
  if (!cache.has(k)) {
    font(ctx, size);
    cache.set(k, layout(ctx, text, MAXW));
  }
  return cache.get(k);
}

// Words surface one by one, centered. red: index of the first red word (or -1).
// override(i, t) may return {skip:true} or {text} for a word.
function sentence(ctx, t, text, t0, out, opt = {}) {
  const size = opt.size ?? SIZE;
  const lines = laid(ctx, text, size);
  const times = opt.times ?? wordTimes(text, t0, opt.per ?? 0.24);
  const lh = size * 1.55;
  const y0 = (opt.cy ?? H / 2) - ((lines.length - 1) * lh) / 2 + size * 0.32;
  const fade = out ? 1 - E.inOut(clamp((t - out) / 0.7)) : 1;
  if (fade <= 0) return times;
  font(ctx, size);
  lines.forEach((line, li) => {
    const x0 = W / 2 - line.w / 2;
    for (const wd of line.words) {
      let word = wd.text;
      const o = opt.override?.(wd.i, t);
      if (o?.skip) continue;
      if (o?.text !== undefined) word = o.text;
      const p = (t - times[wd.i]) / (opt.dur ?? 0.7);
      if (p <= 0) continue;
      const red = opt.red >= 0 && wd.i >= opt.red && (opt.redTo === undefined || wd.i <= opt.redTo);
      const dim = opt.dimExcept !== undefined && t > opt.dimExcept[1] && !(wd.i >= opt.dimExcept[0])
        ? lerp(1, 0.22, E.inOut(clamp((t - opt.dimExcept[1]) / 1.2))) : 1;
      // A failing light: the odd frame drops out.
      const flick = (hash(Math.floor(t * 24), wd.i, li) % 100) < (opt.flicker ?? 2) ? 0.35 : 1;
      ctx.save();
      ctx.globalAlpha = fade * dim * flick;
      surfaceWord(ctx, word, x0 + wd.x, y0 + li * lh, p, red ? RED : BONE, red ? { glow: 16, glowColor: 'rgba(220,20,30,0.75)' } : { glow: 6, glowColor: 'rgba(239,231,218,0.25)' });
      ctx.restore();
    }
  });
  return times;
}

// Letter by letter, each one stuttering on like a bad bulb.
function stutter(ctx, t, text, t0, per, out, size, color, glow) {
  font(ctx, size);
  const w = ctx.measureText(text).width;
  let x = W / 2 - w / 2;
  const fade = out ? 1 - E.inOut(clamp((t - out) / 0.8)) : 1;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const cw = ctx.measureText(ch).width;
    const dt = t - (t0 + i * per);
    if (dt > 0) {
      const on = dt > 0.22 || (hash(Math.floor(t * 24), i) % 3) !== 0;
      if (on) glowText(ctx, ch, x, H / 2 + size * 0.32, color, glow, color, fade * clamp(dt / 0.08));
    }
    x += cw;
  }
}

// Thorns that creep in from the edges while he talks about defiance.
function makeThorns(seed = 5) {
  const r = rng(seed);
  const branches = [];
  const grow = (x, y, a, len, depth, delay) => {
    const pts = [[x, y]];
    let L = 0;
    while (L < len) {
      a += (r() - 0.5) * 0.5;
      x += Math.cos(a) * 16;
      y += Math.sin(a) * 16;
      L += 16;
      pts.push([x, y]);
      if (depth < 2 && r() < 0.06) grow(x, y, a + (r() < 0.5 ? -1 : 1) * (0.6 + r() * 0.6), len * 0.45, depth + 1, delay + (L / len) * 0.6);
    }
    branches.push({ pts, depth, delay, thorns: pts.map(() => (r() < 0.35 ? (r() < 0.5 ? -1 : 1) : 0)) });
  };
  const roots = [];
  for (let i = 0; i < 16; i++) {
    const side = i % 4;
    const u = 0.08 + r() * 0.84;
    if (side === 0) roots.push([u * W, -10, Math.PI / 2]);
    if (side === 1) roots.push([W + 10, u * H, Math.PI]);
    if (side === 2) roots.push([u * W, H + 10, -Math.PI / 2]);
    if (side === 3) roots.push([-10, u * H, 0]);
  }
  roots.forEach(([x, y, a], i) => grow(x, y, a + (r() - 0.5) * 0.7, 260 + r() * 360, 0, r() * 0.25));
  return branches;
}
let thorns = null;

function drawThorns(ctx, g, alpha) {
  if (!thorns) thorns = makeThorns();
  if (g <= 0 || alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineCap = 'round';
  for (const b of thorns) {
    const p = clamp((g - b.delay) / (1 - b.delay));
    const n = Math.floor(p * (b.pts.length - 1));
    for (let i = 0; i < n; i++) {
      const [x0, y0] = b.pts[i], [x1, y1] = b.pts[i + 1];
      const taper = 1 - i / b.pts.length;
      ctx.strokeStyle = b.depth ? '#6d0b10' : '#8e0f15';
      ctx.lineWidth = (b.depth ? 3 : 6) * taper + 1;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
      if (b.thorns[i]) {
        const a = Math.atan2(y1 - y0, x1 - x0) + b.thorns[i] * 1.1;
        const s = 14 * taper + 4;
        ctx.fillStyle = '#a3141a';
        ctx.beginPath();
        ctx.moveTo(x0 + Math.cos(a + 1.57) * 3, y0 + Math.sin(a + 1.57) * 3);
        ctx.lineTo(x0 + Math.cos(a) * s, y0 + Math.sin(a) * s);
        ctx.lineTo(x0 - Math.cos(a + 1.57) * 3, y0 - Math.sin(a + 1.57) * 3);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

function ornament(ctx, cx, y, w, alpha, color = RED) {
  if (w <= 0 || alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  const g = ctx.createLinearGradient(cx - w, 0, cx + w, 0);
  g.addColorStop(0, 'rgba(227,38,44,0)');
  g.addColorStop(0.5, color);
  g.addColorStop(1, 'rgba(227,38,44,0)');
  ctx.fillStyle = g;
  ctx.fillRect(cx - w, y - 1, w * 2, 2);
  ctx.translate(cx, y);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = color;
  ctx.fillRect(-5, -5, 10, 10);
  ctx.restore();
}

export function drawLetter(ctx, t, S) {
  ctx.fillStyle = '#050304';
  ctx.fillRect(0, 0, W, H);
  if (t < T_LETTER.on) return;
  const T = T_LETTER;

  // A breath of red in the dark, as if the screen were warm.
  const breathe = 0.5 + 0.5 * Math.sin(t * 0.9);
  const rg = ctx.createRadialGradient(W / 2, H / 2, 60, W / 2, H / 2, 900);
  rg.addColorStop(0, `rgba(90,6,12,${0.16 + 0.06 * breathe})`);
  rg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, W, H);

  // Greeting.
  if (t >= T.greet[0] && t < T.greet[1] + 0.8) {
    sentence(ctx, t, S.greeting || greeting(), T.greet[0], T.greet[1], { per: 0.32, size: 40 });
  }

  // L1, with the watchers.
  if (t >= T.l1 && t < T.l1Out + 0.9) {
    const times = wordTimes(LINES.l1, T.l1, 0.25);
    const watched = times[4];
    S.eyeOpen = e => {
      if (t > T.l1Out) return 1 - clamp((t - T.l1Out - e.delay * 0.15) / 0.12);
      return E.out(clamp((t - watched - e.delay * 1.6) / 0.35));
    };
    S.eyeAlpha = clamp((t - watched + 0.3) / 0.5) * 0.85;
    S.drawEyes(ctx, t);
    // Keep the words readable over the swarm.
    const v = ctx.createRadialGradient(W / 2, H / 2, 80, W / 2, H / 2, 700);
    v.addColorStop(0, 'rgba(5,3,4,0.92)');
    v.addColorStop(1, 'rgba(5,3,4,0)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, W, H);
    sentence(ctx, t, LINES.l1, T.l1, T.l1Out, { times, red: 13 });
  }

  // L2, typed wrong and corrected.
  if (t >= T.l2 && t < T.l2Out + 0.9) {
    const times = wordTimes(LINES.l2, T.l2, 0.27);
    const last = 7;
    const wrongAt = times[last];
    const eraseAt = wrongAt + 1.15;
    const fixAt = eraseAt + 0.75;
    const fixTimes = times.slice();
    fixTimes[last] = fixAt;
    sentence(ctx, t, LINES.l2, T.l2, T.l2Out, {
      times: fixTimes,
      override: i => (i === last ? (t < fixAt ? { skip: true } : null) : null),
    });
    // The wrong word, then a hand deletes it.
    if (t >= wrongAt && t < fixAt) {
      const lines = laid(ctx, LINES.l2, SIZE);
      const ln = lines.find(l => l.words.some(w => w.i === last));
      const li = lines.indexOf(ln);
      const wd = ln.words.find(w => w.i === last);
      const lh = SIZE * 1.55;
      const y = H / 2 - ((lines.length - 1) * lh) / 2 + SIZE * 0.32 + li * lh;
      const x = W / 2 - ln.w / 2 + wd.x;
      const keep = t < eraseAt ? LINES.l2Wrong.length : Math.max(0, LINES.l2Wrong.length - Math.floor((t - eraseAt) / 0.055));
      const s = LINES.l2Wrong.slice(0, keep);
      font(ctx, SIZE);
      surfaceWord(ctx, s, x, y, (t - wrongAt) / 0.7, BONE, { glow: 6, glowColor: 'rgba(239,231,218,0.25)' });
      if (t >= eraseAt) {
        ctx.fillStyle = RED;
        ctx.fillRect(x + ctx.measureText(s).width + 3, y - SIZE * 0.72, 3, SIZE * 0.86);
      }
    }
  }

  // "How fascinating." Small and alone.
  if (t >= T.l2b && t < T.l2bOut + 0.9) {
    stutter(ctx, t, LINES.l2b, T.l2b, 0.1, T.l2bOut, 40, RED, 18);
  }

  // L3: thorns close in, then the rest goes dark around "my undivided attention."
  if (t >= T.l3 && t < T.l3Out + 0.9) {
    const g = E.inOut(clamp((t - T.l3) / (T.l3Out - T.l3 + 0.5)));
    drawThorns(ctx, g, 0.9 * (1 - clamp((t - T.l3Out) / 0.6)));
    const text = `${LINES.l3a} ${LINES.l3b}`;
    const times = wordTimes(LINES.l3a, T.l3, 0.25);
    const n = LINES.l3a.split(' ').length;
    const tb = wordTimes(LINES.l3b, T.l3b, 0.42);
    const all = [...times, ...tb];
    sentence(ctx, t, text, T.l3, T.l3Out, { times: all, red: n, dimExcept: [n, T.l3b + 1.4], dur: 0.9 });
  }

  // L4: the invitation itself, underlined by a thin red seal-line.
  if (t >= T.l4 && t < T.l4Out + 0.9) {
    const text = `${LINES.l4a} ${LINES.l4Red} ${LINES.l4b}`;
    const times = wordTimes(text, T.l4, 0.26);
    sentence(ctx, t, text, T.l4, T.l4Out, { times, red: 2, redTo: 3 });
    const lines = laid(ctx, text, SIZE);
    const bottom = H / 2 + ((lines.length - 1) * SIZE * 1.55) / 2 + SIZE * 1.3;
    const ow = 260 * E.inOut(clamp((t - times[3] - 0.4) / 1.4));
    ornament(ctx, W / 2, bottom, ow, 1 - clamp((t - T.l4Out) / 0.7));
  }
}

export { ornament };
