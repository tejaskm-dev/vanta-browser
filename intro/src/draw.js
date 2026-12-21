// Drawing helpers: type, blur, glow, shapes, textures.
import { C, F, W, H, clamp, E, hash, rng, makeCanvas } from './core.js';

export function font(ctx, size, family = F.serif, style = 'italic', weight = 400) {
  ctx.font = `${style} ${weight} ${size}px ${family}`;
}

export function sans(ctx, size, weight = 400) {
  ctx.font = `normal ${weight} ${size}px ${F.sans}`;
}

export function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h);
}

// Smooth value noise in [0, 1].
export function vnoise(x, y, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const h = (a, b) => (hash(a, b, seed) % 10000) / 10000;
  const s = u => u * u * (3 - 2 * u);
  const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
  const u = s(xf), v = s(yf);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// Drifting dust in the dark. Pure function of time.
export function makeMotes(n, seed, box = [0, 0, W, H]) {
  const r = rng(seed);
  return Array.from({ length: n }, () => ({
    x: box[0] + r() * box[2], y: box[1] + r() * box[3],
    s: 0.8 + r() * 1.8, a: 0.05 + r() * 0.14, sp: 6 + r() * 14, ph: r() * 6.28,
  }));
}

export function drawMotes(ctx, motes, t, alpha = 1, color = '236,230,218', box = [0, 0, W, H], push = null) {
  if (alpha <= 0) return;
  ctx.save();
  for (const m of motes) {
    let y = m.y - t * m.sp;
    y = box[1] + (((y - box[1]) % box[3]) + box[3]) % box[3];
    let x = m.x + Math.sin(t * 0.3 + m.ph) * 18;
    if (push) {
      const dx = x - push.x, dy = y - push.y, d = Math.hypot(dx, dy);
      if (d < 160 && d > 0.1) {
        const k = (1 - d / 160) ** 2 * 60;
        x += (dx / d) * k;
        y += (dy / d) * k;
      }
    }
    const tw = 0.6 + 0.4 * Math.sin(t * 0.8 + m.ph * 3);
    ctx.fillStyle = `rgba(${color},${m.a * tw * alpha})`;
    ctx.beginPath();
    ctx.arc(x, y, m.s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// Blurred text that works in every webview: draw only the shadow, far off-canvas.
// Only valid while the context has no scale or rotation.
export function blurText(ctx, text, x, y, blur, color, alpha = 1) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
  ctx.shadowOffsetX = 20000;
  ctx.fillStyle = color;
  ctx.fillText(text, x - 20000, y);
  ctx.restore();
}

export function glowText(ctx, text, x, y, color, glow, glowColor, alpha = 1) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = color;
  if (glow > 0) {
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = glow;
  }
  ctx.fillText(text, x, y);
  ctx.restore();
}

// A word that surfaces out of the dark: blur and drift collapse into sharp ink.
export function surfaceWord(ctx, word, x, y, p, color, opt = {}) {
  if (p <= 0) return;
  const u = E.out(clamp(p));
  const blur = (1 - u) * (opt.blur ?? 18);
  const dy = (1 - u) * (opt.rise ?? 10);
  if (u < 1) blurText(ctx, word, x, y + dy, blur + 0.5, color, u * 0.9);
  if (u > 0.35) glowText(ctx, word, x, y + dy, color, opt.glow ?? 0, opt.glowColor ?? color, clamp((u - 0.35) / 0.65));
}

// Lay words out into lines. Returns [{words:[{text,x,w,i}], w}] with x from the line start.
export function layout(ctx, text, maxW) {
  const words = text.split(' ');
  const space = ctx.measureText(' ').width;
  const lines = [];
  let cur = { words: [], w: 0 };
  words.forEach((t, i) => {
    const w = ctx.measureText(t).width;
    const nx = cur.words.length ? cur.w + space : 0;
    if (cur.words.length && nx + w > maxW) {
      lines.push(cur);
      cur = { words: [], w: 0 };
      cur.words.push({ text: t, x: 0, w, i });
      cur.w = w;
    } else {
      cur.words.push({ text: t, x: nx, w, i });
      cur.w = nx + w;
    }
  });
  if (cur.words.length) lines.push(cur);
  return lines;
}

// Word start times with reading rhythm: pauses after punctuation.
export function wordTimes(text, t0, per, comma = 0.32, stop = 0.55) {
  const out = [];
  let t = t0;
  for (const w of text.split(' ')) {
    out.push(t);
    t += per + Math.min(0.12, w.length * 0.012);
    if (/[,:;]$/.test(w)) t += comma;
    if (/[.?!]$/.test(w)) t += stop;
  }
  out.end = t;
  return out;
}

export function para(ctx, x, y, w, h, skew) {
  ctx.beginPath();
  ctx.moveTo(x + skew, y);
  ctx.lineTo(x + w + skew, y);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.closePath();
}

export function cover(ctx, img, ox = 0, oy = 0, scale = 1, alpha = 1, cx = W / 2, cy = H / 2) {
  if (!img || alpha <= 0) return;
  const k = Math.max(W / img.width, H / img.height) * scale;
  const w = img.width * k, h = img.height * k;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.drawImage(img, cx - w * (cx / W) + ox, cy - h * (cy / H) + oy, w, h);
  ctx.restore();
}

// Pre-rendered textures.
export function makeHalftone(w, h, color, max = 7, step = 16, falloff = (x, y) => 1 - y) {
  const c = makeCanvas(w, h);
  const g = c.getContext('2d');
  g.fillStyle = color;
  for (let y = 0; y < h; y += step) {
    for (let x = (y / step) % 2 ? step / 2 : 0; x < w; x += step) {
      const r = max * clamp(falloff(x / w, y / h));
      if (r < 0.4) continue;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
  }
  return c;
}

// Photocopy speckle, used to eat into ink.
export function makeSpeckle(w, h, density = 0.06, seed = 9) {
  const c = makeCanvas(w, h);
  const g = c.getContext('2d');
  const r = rng(seed);
  g.fillStyle = '#000';
  const n = Math.floor(w * h * density / 9);
  for (let i = 0; i < n; i++) {
    const s = r() < 0.92 ? 1 + r() * 2 : 3 + r() * 5;
    g.fillRect(Math.floor(r() * w), Math.floor(r() * h), s, s * (0.5 + r()));
  }
  for (let i = 0; i < 40; i++) {
    g.globalAlpha = 0.5;
    g.fillRect(0, Math.floor(r() * h), w, 1);
  }
  return c;
}

// Soft fog strip, tileable horizontally.
export function makeFog(w, h, seed = 3) {
  const c = makeCanvas(w, h);
  const g = c.getContext('2d');
  const r = rng(seed);
  for (let i = 0; i < 70; i++) {
    const x = r() * w, y = h * (0.3 + r() * 0.5), rad = 60 + r() * 200;
    for (const dx of [-w, 0, w]) {
      const grd = g.createRadialGradient(x + dx, y, 0, x + dx, y, rad);
      const a = 0.05 + r() * 0.07;
      grd.addColorStop(0, `rgba(236,227,211,${a})`);
      grd.addColorStop(1, 'rgba(236,227,211,0)');
      g.fillStyle = grd;
      g.beginPath();
      g.ellipse(x + dx, y, rad * 2.2, rad * 0.45, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
  return c;
}

export function noiseAt(t, k, salt = 0) {
  return (hash(Math.floor(t * k), salt) % 10000) / 10000;
}

export { C, F, W, H };
