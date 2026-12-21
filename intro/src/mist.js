// "impossible." → "inevitable."
// He does not backspace. The wrong word glitches, comes apart into red mist
// (Stoker's Count travels as mist and as bats), a few bats tear loose, and the
// mist settles into the right word. Pure function of tau = t - start.
import { clamp, E, lerp, kf, hash, rng, makeCanvas, INK } from './core.js';
import { blurText } from './draw.js';

const N = 1100;

function sample(text, fontStr, step = 2) {
  const c = makeCanvas(10, 10);
  let g = c.getContext('2d');
  g.font = fontStr;
  const w = Math.ceil(g.measureText(text).width) + 40;
  const size = parseFloat(/(\d+)px/.exec(fontStr)[1]);
  c.width = w;
  c.height = Math.ceil(size * 1.8);
  g = c.getContext('2d');
  g.font = fontStr;
  g.fillStyle = '#fff';
  const base = Math.round(size * 1.25);
  g.fillText(text, 20, base);
  const d = g.getImageData(0, 0, c.width, c.height).data;
  const r = rng(hash(text.length, 77));
  const pts = [];
  for (let y = 0; y < c.height; y += step) {
    for (let x = 0; x < c.width; x += step) {
      if (d[(y * c.width + x) * 4 + 3] > 120) pts.push([x - 20 + r() * step, y - base + r() * step]);
    }
  }
  pts.sort((a, b) => a[0] - b[0]);
  return { pts, w: w - 40, canvas: c, base };
}

function tinted(src, color) {
  const c = makeCanvas(src.width, src.height);
  const g = c.getContext('2d');
  g.drawImage(src, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = color;
  g.fillRect(0, 0, c.width, c.height);
  return c;
}

export function bat(g, x, y, s, flap, rot, alpha) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.globalAlpha *= alpha;
  const tip = -flap * s * 0.55;
  g.beginPath();
  g.moveTo(0, -s * 0.12);
  for (const m of [1, -1]) {
    g.moveTo(0, -s * 0.1);
    g.quadraticCurveTo(m * s * 0.3, -s * 0.18 + tip * 0.5, m * s, -s * 0.1 + tip);
    g.quadraticCurveTo(m * s * 0.86, s * 0.06 + tip * 0.6, m * s * 0.7, s * 0.02 + tip * 0.5);
    g.quadraticCurveTo(m * s * 0.6, s * 0.16 + tip * 0.3, m * s * 0.44, s * 0.08 + tip * 0.25);
    g.quadraticCurveTo(m * s * 0.32, s * 0.2, m * s * 0.18, s * 0.1);
    g.quadraticCurveTo(m * s * 0.1, s * 0.2, 0, s * 0.18);
  }
  g.fill();
  // Body and ears.
  g.beginPath();
  g.ellipse(0, s * 0.03, s * 0.09, s * 0.17, 0, 0, Math.PI * 2);
  g.moveTo(-s * 0.07, -s * 0.1);
  g.lineTo(-s * 0.05, -s * 0.24);
  g.lineTo(-s * 0.01, -s * 0.12);
  g.lineTo(s * 0.05, -s * 0.24);
  g.lineTo(s * 0.07, -s * 0.1);
  g.fill();
  g.restore();
}

const BATS = [
  { at: 0.95, x: 0.22, dir: [-0.85, -0.55], v: 300, s: 15 },
  { at: 1.05, x: 0.62, dir: [0.6, -0.8], v: 360, s: 19 },
  { at: 1.18, x: 0.4, dir: [-0.2, -1], v: 280, s: 12 },
  { at: 1.3, x: 0.85, dir: [0.95, -0.3], v: 330, s: 16 },
  { at: 1.42, x: 0.1, dir: [-1, -0.15], v: 310, s: 13 },
];

export const MORPH_END = 3.7;

export function createMorph(fromText, toText, fontStr) {
  let S = null;
  function init() {
    const a = sample(fromText, fontStr);
    const b = sample(toText, fontStr);
    const r = rng(1897);
    const parts = [];
    for (let i = 0; i < N; i++) {
      const f = i / N;
      const s = a.pts[Math.floor(f * a.pts.length)];
      const j = clamp(f + (r() - 0.5) * 0.06, 0, 0.9999);
      const d = b.pts[Math.floor(j * b.pts.length)];
      parts.push({
        s, d,
        leave: 0.5 + (s[0] / a.w) * 0.6 + r() * 0.12,
        arrive: 1.7 + (d[0] / b.w) * 0.6 + r() * 0.15,
        vx: (r() - 0.5) * 70 + 18, vy: 22 + r() * 46,
        p1: r() * 6.28, p2: r() * 6.28,
      });
    }
    const g = makeCanvas(4, 4).getContext('2d');
    g.font = fontStr;
    const xs = [];
    for (let i = 0; i < toText.length; i++) {
      xs.push(g.measureText(toText.slice(0, i + 1)).width - g.measureText(toText[i]).width);
    }
    S = { a, b, parts, xs, bone: tinted(a.canvas, INK.bone), red: tinted(a.canvas, 'rgba(255,40,40,1)'), cyan: tinted(a.canvas, 'rgba(40,220,255,1)') };
  }

  // The wrong word, glitching and coming apart. Drawn where it can be reflected.
  function source(g, tau, x0, y) {
    if (!S) init();
    if (tau < 0 || tau > 1.3) return;
    const { a } = S;
    const amp = kf(tau, [[0, 0], [0.05, 1], [0.18, 0.3], [0.28, 0.95], [0.42, 0.45], [0.6, 0.8], [0.9, 0.35], [1.2, 0]]);
    const front = clamp((tau - 0.5) / 0.6) * (a.w + 20) - 10;
    const frame = Math.floor(tau * 24);
    const sh = a.canvas.height, slices = 7, sl = sh / slices;
    g.save();
    g.beginPath();
    g.rect(x0 + front, y - a.base - 20, a.w + 80, sh + 40);
    g.clip();
    for (let k = 0; k < slices; k++) {
      const hsh = hash(frame, k, 3);
      const off = hsh % 3 === 0 ? ((hsh % 2 ? 1 : -1) * (5 + (hsh % 23))) * amp : 0;
      g.drawImage(S.bone, 0, k * sl, a.canvas.width, sl, x0 - 20 + off, y - a.base + k * sl, a.canvas.width, sl);
    }
    if (amp > 0.02) {
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = 0.45 * amp;
      const d = 3 + amp * 6;
      g.drawImage(S.red, x0 - 20 - d, y - a.base);
      g.drawImage(S.cyan, x0 - 20 + d, y - a.base);
    }
    g.restore();
  }

  // Mist, bats and the right word. Not reflected: he has no reflection.
  // out: the sentence's exit time relative to tau, gi0: the word's first char index.
  function mist(g, tau, x0, y, outTau = null, gi0 = 0) {
    if (!S) init();
    if (tau < 0.45) return;
    const { parts, b } = S;
    // Soft puffs of mist.
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (let j = 0; j < 14; j++) {
      const st = 0.5 + (j / 14) * 0.6;
      const u = clamp((tau - st) / 2.4);
      if (u <= 0 || u >= 1) continue;
      const px = x0 + (j / 13) * S.a.w + Math.sin(j * 2.3 + tau) * 14;
      const py = y - 14 - u * 70;
      const rad = 30 + u * 90;
      const al = Math.sin(u * Math.PI) * 0.085;
      const grd = g.createRadialGradient(px, py, 0, px, py, rad);
      grd.addColorStop(0, `rgba(150,16,24,${al})`);
      grd.addColorStop(1, 'rgba(150,16,24,0)');
      g.fillStyle = grd;
      g.fillRect(px - rad, py - rad, rad * 2, rad * 2);
    }
    g.restore();

    // Particles, in colour buckets: bone as they leave, blood once airborne.
    const buckets = [[], [], [], [], []];
    const glow = [];
    for (const p of parts) {
      if (tau < p.leave) continue;
      const tp = tau - p.leave;
      const m = E.inOut(clamp((tau - p.arrive) / 1.0));
      const fadeEnd = 1 - clamp((tau - p.arrive - 1.0) / 0.45);
      if (fadeEnd <= 0) continue;
      const k = Math.min(1, tp);
      const dx = p.vx * tp + 14 * Math.sin(tp * 2.6 + p.p1) * k;
      const dy = -p.vy * tp - 8 * tp * tp + 9 * Math.sin(tp * 3.1 + p.p2) * k;
      const x = x0 + lerp(p.s[0] + dx, p.d[0], m);
      const yy = y + lerp(p.s[1] + dy, p.d[1], m);
      const size = lerp(1.3 + 1.3 * clamp(tp / 1.2), 1.15, m);
      const a = 0.9 * (1 - 0.4 * clamp(tp / 1.2) * (1 - m)) * fadeEnd;
      const bi = Math.min(4, Math.floor(clamp(tp / 0.7) * 4.99));
      buckets[bi].push(x, yy, size, a);
      glow.push(x, yy, size);
    }
    const cols = ['236,230,218', '226,170,160', '214,96,92', '205,44,48', '196,26,34'];
    g.save();
    g.fillStyle = 'rgba(190,22,30,0.06)';
    for (let i = 0; i < glow.length; i += 3) {
      const s = glow[i + 2] * 3.4;
      g.fillRect(glow[i] - s / 2, glow[i + 1] - s / 2, s, s);
    }
    buckets.forEach((arr, bi) => {
      for (let i = 0; i < arr.length; i += 4) {
        g.fillStyle = `rgba(${cols[bi]},${arr[i + 3]})`;
        g.fillRect(arr[i] - arr[i + 2] / 2, arr[i + 1] - arr[i + 2] / 2, arr[i + 2], arr[i + 2]);
      }
    });
    g.restore();

    // A few bats tear loose from the mist.
    g.save();
    g.fillStyle = '#a3141c';
    g.shadowColor = 'rgba(200,20,30,0.5)';
    g.shadowBlur = 10;
    for (const bt of BATS) {
      const u = tau - bt.at;
      if (u < 0 || u > 1.7) continue;
      const dist = bt.v * u + 120 * u * u;
      const wob = Math.sin(u * 5 + bt.x * 9) * 16;
      const bx = x0 + bt.x * S.a.w + bt.dir[0] * dist - bt.dir[1] * wob;
      const by = y - 30 + bt.dir[1] * dist + bt.dir[0] * wob;
      const al = clamp(u / 0.2) * (1 - clamp((u - 1.2) / 0.5));
      const flap = Math.sin(u * 24 + bt.x * 20);
      bat(g, bx, by, bt.s * (0.55 + 0.45 * clamp(u / 0.8)), flap, Math.atan2(bt.dir[1], bt.dir[0]) + Math.PI / 2, al);
    }
    g.restore();

    // The right word, condensing out of the mist, left to right.
    const pulse = Math.exp(-(((tau - 3.0) / 0.35) ** 2));
    g.save();
    g.font = fontStr;
    g.textBaseline = 'alphabetic';
    for (let i = 0; i < toText.length; i++) {
      const ch = toText[i];
      const st = 1.7 + (S.xs[i] / b.w) * 0.6 + 0.8;
      const u = E.out(clamp((tau - st) / 0.6));
      let v = 0;
      if (outTau !== null) v = E.inOut(clamp((tau - outTau - (gi0 + i) * 0.012) / 1.2));
      const al = u * (1 - v);
      if (al <= 0.003) continue;
      const cx = x0 + S.xs[i];
      const cy = y - v * 14;
      if (u < 1 || v > 0) blurText(g, ch, cx, cy, (1 - u) * 10 + v * 16 + 0.6, INK.red, al * 0.8);
      g.save();
      g.globalAlpha *= clamp((u - 0.4) / 0.6) * (1 - v) ** 2;
      g.fillStyle = INK.red;
      g.shadowColor = INK.glow;
      g.shadowBlur = 18 + 26 * pulse;
      g.fillText(ch, cx, cy);
      g.restore();
    }
    g.restore();
  }

  return { source, mist };
}
