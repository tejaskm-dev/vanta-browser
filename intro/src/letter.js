// Acts 2–4: the letter. One sentence at a time, small, alone in the dark,
// paced to be read slowly.
import { W, H, clamp, E, kf, lerp, INK, makeCanvas } from './core.js';
import { makeMotes, drawMotes } from './draw.js';
import { drawSentence, drawEmbers, charTimes, indexOf, rangeBox } from './type.js';
import { createMorph } from './mist.js';
import { LINES } from './script.js';

export const T_LETTER = {
  on: 14.4,
  greet: [15.0, 17.8],
  l1: 18.6, l1Out: 27.2,
  l2: 28.6, morph: 32.5, l2Out: 38.0,
  l2b: 39.2, l2bOut: 42.7,
  // From l3b on, set to his voice: "my" at 50.6, "acceptance." ending at 64.8.
  l3: 43.8, l3b: 50.45, l3Out: 55.0,
  l4: 56.3, l4Out: 64.9,
  end: 66.9,
};
const T = T_LETTER;

const motes = makeMotes(30, 11);
export const L2TEXT = `${LINES.l2.slice(0, LINES.l2.lastIndexOf(' '))} ${LINES.l2Wrong}`;
const L2R = indexOf(L2TEXT, LINES.l2Wrong);
const L4TEXT = `${LINES.l4a} ${LINES.l4Red} ${LINES.l4b}`;
const L4R = indexOf(L4TEXT, LINES.l4Red);
const FONT50 = 'normal 500 50px "Cormorant Garamond", Garamond, Georgia, serif';
const L1T = charTimes(LINES.l1, T.l1);
export const WATCHED = L1T[LINES.l1.indexOf('watched')];
let morph = null;

const STRIP_Y = 400, STRIP_H = 260, REFL_H = 120;
let strip, sg, refl, rg;

// The room: near black, a slow red breath, dust.
export function room(ctx, t, S, dust = 1) {
  ctx.fillStyle = '#040203';
  ctx.fillRect(0, 0, W, H);
  const br = 0.075 + 0.03 * Math.sin(t * 0.55);
  const g = ctx.createRadialGradient(W / 2, H * 0.6, 0, W / 2, H * 0.6, 1050);
  g.addColorStop(0, `rgba(84,8,14,${br})`);
  g.addColorStop(1, 'rgba(84,8,14,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  drawMotes(ctx, motes, t, dust * 0.8, '236,230,218', [0, 0, W, H], S.mousePx);
}

export function ornament(ctx, cx, y, u, alpha = 1) {
  if (u <= 0 || alpha <= 0) return;
  const half = 230 * E.inOut(clamp(u));
  ctx.save();
  ctx.globalAlpha *= alpha;
  for (const s of [-1, 1]) {
    const g = ctx.createLinearGradient(cx + s * 14, 0, cx + s * (14 + half), 0);
    g.addColorStop(0, 'rgba(212,42,47,0.9)');
    g.addColorStop(1, 'rgba(212,42,47,0)');
    ctx.fillStyle = g;
    ctx.fillRect(Math.min(cx + s * 14, cx + s * (14 + half)), y - 0.5, half, 1);
  }
  const d = 6 * E.outBack(clamp(u * 1.6));
  ctx.fillStyle = INK.red;
  ctx.shadowColor = INK.glow;
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.moveTo(cx, y - d);
  ctx.lineTo(cx + d, y);
  ctx.lineTo(cx, y + d);
  ctx.lineTo(cx - d, y);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// Black glass under the line: only things that are really there reflect.
function reflect(ctx, axis) {
  rg.setTransform(1, 0, 0, 1, 0, 0);
  rg.globalCompositeOperation = 'source-over';
  rg.clearRect(0, 0, W, REFL_H);
  rg.setTransform(1, 0, 0, -1, 0, axis - STRIP_Y);
  rg.drawImage(strip, 0, 0);
  rg.setTransform(1, 0, 0, 1, 0, 0);
  rg.globalCompositeOperation = 'destination-in';
  const g = rg.createLinearGradient(0, 0, 0, REFL_H);
  g.addColorStop(0, 'rgba(0,0,0,0.26)');
  g.addColorStop(0.45, 'rgba(0,0,0,0.07)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  rg.fillStyle = g;
  rg.fillRect(0, 0, W, REFL_H);
  rg.globalCompositeOperation = 'source-over';
  ctx.drawImage(refl, 0, axis);
}

function lineTwo(ctx, t, S) {
  if (!strip) {
    strip = makeCanvas(W, STRIP_H);
    sg = strip.getContext('2d');
    refl = makeCanvas(W, REFL_H);
    rg = refl.getContext('2d');
  }
  if (!morph) morph = createMorph(LINES.l2Wrong, LINES.l2Fix, FONT50);
  const tau = t - T.morph;
  sg.setTransform(1, 0, 0, 1, 0, 0);
  sg.clearRect(0, 0, W, STRIP_H);
  sg.setTransform(1, 0, 0, 1, 0, -STRIP_Y);
  const res = drawSentence(sg, L2TEXT, t, { t0: T.l2, out: T.l2Out, cy: H / 2, skip: tau >= 0 ? L2R : null, embers: false });
  const box = rangeBox(res, L2R);
  if (tau >= 0) morph.source(sg, tau, box.x, box.y);
  sg.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(strip, 0, STRIP_Y);
  reflect(ctx, box.y + 15);
  if (tau >= 0) morph.mist(ctx, tau, box.x, box.y, T.l2Out - T.morph, L2R[0]);
  if (t > T.l2Out) drawEmbers(ctx, res, t, T.l2Out, { skip: L2R });
}

export function drawLetter(ctx, t, S) {
  room(ctx, t, S, clamp((t - T.on) / 2));

  if (t >= T.greet[0] && t < T.greet[1] + 2) {
    drawSentence(ctx, S.greeting, t, { t0: T.greet[0], out: T.greet[1], size: 44, style: 'italic', weight: 400, stagger: 0.05 });
  }

  // I: he has watched. Roses grow out of the dark, open, and turn to look at
  // you. (The eyes wait for the question.)
  if (t >= T.l1 - 0.2 && t < T.l1Out + 3.2) {
    S.drawRoses(ctx, t, a => [t - (WATCHED + 0.1 + a.order * 0.16), clamp((t - (T.l1Out - 0.4 + a.order * 0.05)) / 1.4)]);
    drawSentence(ctx, LINES.l1, t, { t0: T.l1, out: T.l1Out, times: L1T });
  }

  // II: the wrong word, and the right one.
  if (t >= T.l2 - 0.2 && t < T.l2Out + 3.2) lineTwo(ctx, t, S);

  if (t >= T.l2b - 0.2 && t < T.l2bOut + 2.6) {
    drawSentence(ctx, LINES.l2b, t, { t0: T.l2b, out: T.l2bOut, size: 42, style: 'italic', weight: 400, stagger: 0.06 });
  }

  // III: his attention. The briars close in.
  const thornsA = kf(t, [[T.l3Out, 1, 'inOut'], [T.l3Out + 1.4, 0.45], [T.l4Out, 0.45, 'inOut'], [T.l4Out + 1.6, 0]]);
  if (t >= T.l3b && t < T.l4Out + 1.7) S.vinesL(ctx, t, T.l3b + 0.2, thornsA, S.mousePx);
  if (t >= T.l3 - 0.2 && t < T.l3Out + 3.2) {
    drawSentence(ctx, LINES.l3a, t, { t0: T.l3, out: T.l3Out, cy: H / 2 - 40, dim: { keep: null, at: T.l3b + 1.4, to: 0.32 } });
    drawSentence(ctx, LINES.l3b, t, { t0: T.l3b, out: T.l3Out, cy: H / 2 + 44, size: 56, red: [0, LINES.l3b.length - 1], stagger: 0.05, dur: 1.2 });
  }

  // IV: the invitation.
  if (t >= T.l4 - 0.2 && t < T.l4Out + 3.2) {
    const res = drawSentence(ctx, L4TEXT, t, { t0: T.l4, out: T.l4Out, cy: H / 2 - 24, red: L4R });
    const oy = res.y0 + (res.lines.length - 1) * res.lh + 66;
    const u = clamp((t - res.times.end - 0.2) / 1.6);
    ornament(ctx, W / 2, oy, u, 1 - E.inOut(clamp((t - T.l4Out - 0.3) / 1.0)));
  }
}

export { lerp };
