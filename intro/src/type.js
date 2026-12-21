// His handwriting, so to speak: letters resolve out of a soft blur one at a
// time, settle, and leave as smoke. Everything is a pure function of time.
import { W, H, clamp, E, lerp, INK, hash } from './core.js';
import { blurText } from './draw.js';

const cache = new Map();

// Split text into centred lines with each character's x (kerning kept).
export function layoutChars(ctx, text, maxW = 1200) {
  const key = `${ctx.font}|${maxW}|${text}`;
  let L = cache.get(key);
  if (L) return L;
  const words = text.split(' ');
  const wrap = lim => {
    const out = [];
    let cur = '';
    for (const w of words) {
      const next = cur ? `${cur} ${w}` : w;
      if (cur && ctx.measureText(next).width > lim) {
        out.push(cur);
        cur = w;
      } else cur = next;
    }
    if (cur) out.push(cur);
    return out;
  };
  // Balanced: the narrowest measure that keeps the same number of lines,
  // so no word is ever left alone on the last line.
  let rows = wrap(maxW);
  if (rows.length > 1) {
    let lo = maxW * 0.4, hi = maxW;
    for (let i = 0; i < 14; i++) {
      const mid = (lo + hi) / 2;
      if (wrap(mid).length > rows.length) lo = mid;
      else hi = mid;
    }
    rows = wrap(hi);
  }
  let gi = 0;
  L = rows.map(row => {
    const width = ctx.measureText(row).width;
    const chars = [];
    for (let i = 0; i < row.length; i++) {
      const ch = row[i];
      const end = ctx.measureText(row.slice(0, i + 1)).width;
      chars.push({ ch, x: end - ctx.measureText(ch).width, gi: gi + i });
    }
    const line = { text: row, width, chars, start: gi };
    gi += row.length + 1;
    return line;
  });
  cache.set(key, L);
  return L;
}

// When each character begins, with breath after punctuation.
export function charTimes(text, t0, stagger = 0.026, comma = 0.18, stop = 0.34) {
  const out = [];
  let t = t0;
  for (let i = 0; i < text.length; i++) {
    out.push(t);
    const ch = text[i];
    t += ch === ' ' ? stagger * 0.6 : stagger;
    if (/[,:;]/.test(ch)) t += comma;
    if (/[.?!]/.test(ch) && i < text.length - 1) t += stop;
  }
  out.end = t;
  return out;
}

export function indexOf(text, part) {
  const i = text.indexOf(part);
  return i < 0 ? null : [i, i + part.length - 1];
}

const inRange = (gi, r) => r && gi >= r[0] && gi <= r[1];

// Draw a sentence. opt:
//   t0, out (exit start or null), cy, size, style ('normal'|'italic'), weight,
//   stagger, dur, color, red: [from, to] global char range, skip: range not drawn,
//   dim: { keep: range, at, to }, maxW, lh (line height factor)
// Returns { lines, times, y0, lh } so callers can place things relative to it.
export function drawSentence(ctx, text, t, opt = {}) {
  const size = opt.size ?? 50;
  const style = opt.style ?? 'normal';
  const weight = opt.weight ?? 500;
  ctx.font = `${style} ${weight} ${size}px "Cormorant Garamond", Garamond, Georgia, serif`;
  const lines = layoutChars(ctx, text, opt.maxW ?? 1200);
  const times = opt.times ?? charTimes(text, opt.t0 ?? 0, opt.stagger ?? 0.026);
  const lh = size * (opt.lh ?? 1.42);
  const y0 = (opt.cy ?? H / 2) - ((lines.length - 1) * lh) / 2 + size * 0.3;
  const res = { lines, times, y0, lh, size };
  const dur = opt.dur ?? 0.95;
  const outT = opt.out ?? null;
  if (t < times[0]) return res;
  if (outT !== null && t > outT + 0.9 + text.length * 0.006) {
    if (opt.embers !== false && t < outT + 2.4 + text.length * 0.006) drawEmbers(ctx, res, t, outT, opt);
    return res;
  }

  const bone = opt.color ?? INK.bone;
  const dimAt = opt.dim ? clamp((t - opt.dim.at) / 1.4) : 0;
  const dimTo = opt.dim?.to ?? 0.26;

  ctx.save();
  ctx.textBaseline = 'alphabetic';
  lines.forEach((line, li) => {
    const x0 = (opt.cx ?? W / 2) - line.width / 2;
    const y = y0 + li * lh;
    const last = line.chars[line.chars.length - 1].gi;
    const settled = t >= times[last] + dur && (outT === null || t < outT);
    if (settled) {
      // One run per colour: exact kerning, cheap.
      let run = '', runX = 0, runRed = false, runDim = 1;
      const flush = () => {
        if (!run.trim()) return;
        paint(ctx, run, runX, y, runRed, runDim, bone);
      };
      for (const c of line.chars) {
        if (inRange(c.gi, opt.skip)) {
          flush();
          run = '';
          continue;
        }
        const red = inRange(c.gi, opt.red);
        const dm = opt.dim && !inRange(c.gi, opt.dim.keep) ? lerp(1, dimTo, E.inOut(dimAt)) : 1;
        if (!run || red !== runRed || dm !== runDim) {
          flush();
          run = c.ch;
          runX = x0 + c.x;
          runRed = red;
          runDim = dm;
        } else run += c.ch;
      }
      flush();
      return;
    }
    for (const c of line.chars) {
      if (c.ch === ' ' || inRange(c.gi, opt.skip)) continue;
      const p = clamp((t - times[c.gi]) / dur);
      if (p <= 0) continue;
      const u = E.out(p);
      let v = 0;
      if (outT !== null) v = E.inOut(clamp((t - outT - c.gi * 0.006) / 0.85));
      const red = inRange(c.gi, opt.red);
      const dm = opt.dim && !inRange(c.gi, opt.dim.keep) ? lerp(1, dimTo, E.inOut(dimAt)) : 1;
      const a = u * (1 - v) * dm;
      if (a <= 0.003) continue;
      const blur = (1 - u) * 14 + v * 16;
      const dy = (1 - u) * 7 - v * 14;
      // Tracking settles inward as the letter lands.
      const dx = (1 - u) * (c.x - line.width / 2) * 0.035;
      const x = x0 + c.x + dx;
      const color = red ? INK.red : bone;
      if (blur > 0.6) blurText(ctx, c.ch, x, y + dy, blur, color, a * 0.9);
      const crisp = clamp((u - 0.45) / 0.55) * (1 - v) ** 2 * dm;
      if (crisp > 0.003) paint(ctx, c.ch, x, y + dy, red, crisp, bone);
    }
  });
  ctx.restore();
  if (outT !== null && t > outT && opt.embers !== false) drawEmbers(ctx, res, t, outT, opt);
  return res;
}

// As a line leaves, its letters shed embers that rise and go out: red words
// burn hotter. Deterministic per character, so scrubbing is exact.
export function drawEmbers(ctx, res, t, outT, opt = {}) {
  const { lines, y0, lh, size } = res;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  lines.forEach((line, li) => {
    const x0 = (opt.cx ?? W / 2) - line.width / 2;
    const y = y0 + li * lh;
    for (const c of line.chars) {
      if (c.ch === ' ' || inRange(c.gi, opt.skip)) continue;
      const red = inRange(c.gi, opt.red);
      for (let k = 0; k < (red ? 2 : 1); k++) {
        const h = hash(c.gi * 7 + k, 991);
        const r1 = (h & 1023) / 1023, r2 = ((h >> 10) & 1023) / 1023, r3 = ((h >> 20) & 1023) / 1023;
        if (!red && r3 > 0.45) continue;
        const born = outT + c.gi * 0.006 + 0.05 + r1 * 0.75;
        const a = (t - born) / (0.8 + r2 * 1.1);
        if (a <= 0 || a >= 1) continue;
        const px = x0 + c.x + r2 * size * 0.42 + Math.sin(t * 2.2 + r1 * 40) * 9 * a + (r2 - 0.5) * 70 * a;
        const py = y - size * (0.2 + r1 * 0.5) - (26 + r3 * 120) * a - 46 * a * a;
        const al = Math.pow(Math.sin(Math.PI * Math.sqrt(a)), 1.2) * (0.6 + 0.4 * Math.sin(t * 19 + r2 * 60));
        const s = (red ? 1.1 + r3 * 1.7 : 0.9 + r3 * 1.1) * (1 - a * 0.5);
        ctx.fillStyle = red ? `rgba(200,26,30,${al * 0.22})` : `rgba(190,60,44,${al * 0.16})`;
        ctx.beginPath();
        ctx.arc(px, py, s * 1.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = red ? `rgba(255,${90 + Math.round(r3 * 80)},70,${al})` : `rgba(255,170,124,${al * 0.7})`;
        ctx.fillRect(px - s / 2, py - s / 2, s, s);
      }
    }
  });
  ctx.restore();
}

function paint(ctx, s, x, y, red, alpha, bone) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = red ? INK.red : bone;
  if (red) {
    ctx.shadowColor = INK.glow;
    ctx.shadowBlur = 18;
  } else {
    ctx.shadowColor = 'rgba(236,230,218,0.18)';
    ctx.shadowBlur = 8;
  }
  ctx.fillText(s, x, y);
  ctx.restore();
}

// x of a character range's start within its line, for anchoring effects.
export function rangeBox(res, range) {
  for (const line of res.lines) {
    for (const c of line.chars) {
      if (c.gi === range[0]) {
        const li = res.lines.indexOf(line);
        return { x: W / 2 - line.width / 2 + c.x, y: res.y0 + li * res.lh, line };
      }
    }
  }
  return null;
}

// A single run of text in any font, revealed letter by letter from x (left).
export function revealRun(ctx, text, x, y, t, t0, out, fontStr, color, opt = {}) {
  const stagger = opt.stagger ?? 0.045, dur = opt.dur ?? 1.0;
  ctx.save();
  ctx.font = fontStr;
  ctx.textBaseline = 'alphabetic';
  const w = ctx.measureText(text).width;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === ' ') continue;
    const cx = ctx.measureText(text.slice(0, i + 1)).width - ctx.measureText(ch).width;
    const u = E.out(clamp((t - t0 - i * stagger) / dur));
    if (u <= 0) continue;
    let v = 0;
    if (out !== null && out !== undefined) v = E.inOut(clamp((t - out - i * 0.02) / 1.0));
    const a = u * (1 - v) * (opt.alpha ?? 1);
    if (a <= 0.003) continue;
    const px = x + cx + (1 - u) * (cx - w / 2) * 0.04;
    const py = y + (1 - u) * 6 - v * 12;
    const blur = (1 - u) * 12 + v * 14;
    if (blur > 0.6) blurText(ctx, ch, px, py, blur, color, a * 0.85);
    ctx.globalAlpha = clamp((u - 0.45) / 0.55) * (1 - v) ** 2 * (opt.alpha ?? 1);
    ctx.fillStyle = color;
    ctx.fillText(ch, px, py);
  }
  ctx.restore();
  return w;
}
