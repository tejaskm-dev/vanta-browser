// μLearn ASI's mark, taking form out of red mist, the way he travels.
// Particles sampled from the mark rise on a slow spiral, blood-red while they
// travel and pale as they settle; the solid mark condenses behind them, left to
// right, inside a red aura that cools. A few bats tear loose.
// Pure function of tau (seconds since the mist began), drawn in the mark's own
// coordinates: (0, 0) is its top-left corner, w × h its size.
import { clamp, E, lerp, rng, makeCanvas, INK } from './core.js';
import { bat } from './mist.js';

const N = 2400;
const PAD = 60;
// When the last particle has settled and only the mark is left.
export const MARK_SETTLED = 3.2;

const BATS = [
  { at: 1.15, x: 0.18, dir: [-0.8, -0.6], v: 320, s: 16 },
  { at: 1.3, x: 0.55, dir: [0.35, -0.94], v: 300, s: 13 },
  { at: 1.45, x: 0.83, dir: [0.85, -0.5], v: 360, s: 18 },
  { at: 1.7, x: 0.4, dir: [-0.3, -0.95], v: 260, s: 11 },
];

function tint(src, w, h, color) {
  const c = makeCanvas(w + PAD * 2, h + PAD * 2);
  const g = c.getContext('2d');
  g.drawImage(src, PAD, PAD, w, h);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = color;
  g.fillRect(0, 0, c.width, c.height);
  return c;
}

export function createMarkMist(img, w) {
  const h = Math.round((w * img.height) / img.width);
  const c = makeCanvas(w, h);
  const cg = c.getContext('2d', { willReadFrequently: true });
  cg.drawImage(img, 0, 0, w, h);
  const data = cg.getImageData(0, 0, w, h).data;
  const ink = [];
  for (let y = 1; y < h; y += 3) for (let x = 1; x < w; x += 3) if (data[(y * w + x) * 4 + 3] > 140) ink.push([x, y]);
  const r = rng(2027);
  const parts = [];
  for (let i = 0; i < N; i++) {
    const [x, y] = ink[Math.floor(r() * ink.length)];
    const travel = 1.15 + r() * 0.55;
    parts.push({
      x: x + (r() - 0.5) * 3, y: y + (r() - 0.5) * 3,
      arrive: 0.95 + (x / w) * 1.0 + r() * 0.35, travel,
      r0: 150 + r() * 430, th: r() * 6.283, spin: (r() < 0.5 ? -1 : 1) * (1.4 + r() * 1.6),
      rise: 70 + r() * 120, ph: r() * 6.283, s: 0.9 + r() * 1.5,
    });
  }
  const bone = tint(img, w, h, INK.bone);
  const red = tint(img, w, h, 'rgb(214,30,40)');
  const cyan = tint(img, w, h, 'rgb(40,220,255)');
  const layer = makeCanvas(w + PAD * 2, h + PAD * 2);
  // Blurred once here, so each frame only fades them: the red aura, and the
  // soft copy the mark sharpens out of.
  const blurred = (src, blur, color) => {
    const c = makeCanvas(src.width, src.height);
    const g = c.getContext('2d');
    g.shadowColor = color;
    g.shadowBlur = blur;
    g.shadowOffsetX = 20000;
    g.drawImage(src, -20000, 0);
    return c;
  };
  const glowC = blurred(red, 34, 'rgba(214,30,40,0.9)');
  const softC = blurred(bone, 14, INK.bone);
  // Where the mark has condensed so far, left to right (follows the particles).
  const front = tau => ((tau - 1.2) / 1.0) * w;

  // The aura: red light around the mark.
  function aura(g, a) {
    if (a <= 0.01) return;
    g.save();
    g.globalAlpha *= a;
    g.drawImage(glowC, -PAD, -PAD);
    g.restore();
  }

  // How much red aura the mark has: strong as it forms, then a trace.
  const glowAt = tau => 0.95 * (1 - 0.8 * clamp((tau - 2.3) / 1.4));

  // The finished mark. alpha: its own, glow: how much red aura is left.
  function mark(g, alpha = 1, glow = 0.19) {
    aura(g, alpha * glow);
    g.save();
    g.globalAlpha = alpha;
    g.drawImage(bone, -PAD, -PAD);
    g.restore();
  }

  // The same, torn apart in a glitch: colour fringes either side.
  function fringe(g, amp) {
    if (amp <= 0.02) return;
    const d = 4 + amp * 10;
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.5 * amp;
    g.drawImage(red, -PAD - d, -PAD);
    g.drawImage(cyan, -PAD + d, -PAD);
    g.restore();
  }

  function condense(g, tau) {
    if (tau < 0) return;
    // Mist rolling up through where the mark will be.
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (let j = 0; j < 18; j++) {
      const st = (j / 18) * 1.3;
      const u = clamp((tau - st) / 2.8);
      if (u <= 0 || u >= 1) continue;
      const px = (j / 17) * w + Math.sin(j * 2.3 + tau * 0.8) * 40;
      const py = h * 0.62 + 120 - u * 190 + Math.sin(j * 1.7) * 30;
      const rad = 90 + u * 170;
      const al = Math.sin(u * Math.PI) * 0.11;
      const grd = g.createRadialGradient(px, py, 0, px, py, rad);
      grd.addColorStop(0, `rgba(150,14,22,${al})`);
      grd.addColorStop(1, 'rgba(150,14,22,0)');
      g.fillStyle = grd;
      g.fillRect(px - rad, py - rad, rad * 2, rad * 2);
    }
    g.restore();

    // The solid mark, condensing behind the particles.
    if (tau > 1.0) {
      const lg = layer.getContext('2d');
      lg.save();
      lg.clearRect(0, 0, layer.width, layer.height);
      lg.translate(PAD, PAD);
      const formed = clamp((tau - 1.2) / 1.6);
      aura(lg, glowAt(tau));
      const unformed = 1 - E.out(formed);
      if (unformed > 0.02) {
        lg.globalAlpha = 0.75 * unformed;
        lg.drawImage(softC, -PAD, -PAD);
      }
      lg.globalAlpha = clamp((formed - 0.15) / 0.85);
      lg.drawImage(bone, -PAD, -PAD);
      lg.globalAlpha = 1;
      lg.globalCompositeOperation = 'destination-in';
      const soft = 340, fx = front(tau) + PAD;
      const grad = lg.createLinearGradient(fx - soft, 0, fx, 0);
      grad.addColorStop(0, 'rgba(0,0,0,1)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      lg.fillStyle = grad;
      lg.fillRect(-PAD, -PAD, layer.width, layer.height);
      lg.restore();
      g.drawImage(layer, -PAD, -PAD);
    }

    // Particles, in colour buckets: blood while airborne, bone as they land.
    const cols = ['196,26,34', '205,44,48', '214,96,92', '226,170,160', '236,230,218'];
    const buckets = [[], [], [], [], []];
    const glow = [];
    for (const p of parts) {
      const u = (tau - (p.arrive - p.travel)) / p.travel;
      if (u <= 0) continue;
      const fade = 1 - clamp((tau - p.arrive - 0.1) / 0.55);
      if (fade <= 0) continue;
      const e = E.inOut(clamp(u));
      const k = Math.pow(1 - e, 1.3);
      const ang = p.th + p.spin * (1 - e);
      const x = p.x + Math.cos(ang) * p.r0 * k + Math.sin(tau * 2.1 + p.ph) * 10 * k;
      const y = p.y + Math.sin(ang) * p.r0 * 0.5 * k + p.rise * k;
      const a = clamp(u / 0.25) * fade * 0.9;
      const bi = Math.min(4, Math.floor(clamp((e - 0.45) / 0.55) * 4.99));
      const s = lerp(2.4, 1.2, e) * p.s;
      buckets[bi].push(x, y, s, a);
      if (e < 0.85) glow.push(x, y, s);
    }
    g.save();
    g.fillStyle = 'rgba(190,22,30,0.06)';
    for (let i = 0; i < glow.length; i += 3) {
      const s = glow[i + 2] * 3.6;
      g.fillRect(glow[i] - s / 2, glow[i + 1] - s / 2, s, s);
    }
    buckets.forEach((arr, bi) => {
      for (let i = 0; i < arr.length; i += 4) {
        g.fillStyle = `rgba(${cols[bi]},${arr[i + 3]})`;
        g.fillRect(arr[i] - arr[i + 2] / 2, arr[i + 1] - arr[i + 2] / 2, arr[i + 2], arr[i + 2]);
      }
    });
    g.restore();

    // A few bats tear loose as it takes form.
    g.save();
    g.fillStyle = '#a3141c';
    g.shadowColor = 'rgba(200,20,30,0.5)';
    g.shadowBlur = 10;
    for (const bt of BATS) {
      const u = tau - bt.at;
      if (u < 0 || u > 1.8) continue;
      const dist = bt.v * u + 140 * u * u;
      const wob = Math.sin(u * 5 + bt.x * 9) * 16;
      const bx = bt.x * w + bt.dir[0] * dist - bt.dir[1] * wob;
      const by = h * 0.45 + bt.dir[1] * dist + bt.dir[0] * wob;
      const al = clamp(u / 0.2) * (1 - clamp((u - 1.3) / 0.5));
      bat(g, bx, by, bt.s * (0.55 + 0.45 * clamp(u / 0.8)), Math.sin(u * 24 + bt.x * 20), Math.atan2(bt.dir[1], bt.dir[0]) + Math.PI / 2, al);
    }
    g.restore();
  }

  return { w, h, condense, mark, fringe, glowAt };
}
