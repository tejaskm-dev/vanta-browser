// Act 1: VANTA's own setup screen, in the browser's P5-styled skin. Then someone else's hand.
import { W, H, C, F, clamp, kf, E, onTwos, lerp } from './core.js';
import { font, para, makeHalftone, blurText, glowText } from './draw.js';
import { LINES } from './script.js';

export const T_VANTA = {
  rowsIn: 0.45,
  done: [1.6, 2.5, 3.3],
  stall: 4.6,
  freeze: 7.3,
  delEnd: 8.0,
  type: 8.45,
  off: 10.15,
};

const ROWS = code => [
  code ? `INVITATION CODE ${code} VERIFIED` : 'INVITATION CODE VERIFIED',
  'PROFILE CREATED',
  'PREFERENCES SAVED',
  'OPENING VANTA',
];

let tone = null;

export function drawVanta(ctx, t, S) {
  if (!tone) tone = makeHalftone(760, 520, C.red, 9, 18, (x, y) => (1 - x) * 0.9 * y + 0.05);
  const tt = onTwos(t);
  ctx.fillStyle = C.black;
  ctx.fillRect(0, 0, W, H);

  ctx.globalAlpha = 0.5 * E.out(clamp(t / 0.6));
  ctx.drawImage(tone, 0, H - 520);
  ctx.globalAlpha = 1;

  // The red band and the wordmark.
  const bx = kf(tt, [[0, -1250], [0.38, 0, 'outExpo']]);
  ctx.fillStyle = C.red;
  para(ctx, bx - 80, 96, 1120, 196, 64);
  ctx.fill();
  ctx.fillStyle = C.black;
  para(ctx, bx + 1040, 96, 60, 196, 64);
  ctx.fill();
  ctx.save();
  ctx.translate(126, 262);
  ctx.transform(1, 0, -0.2, 1, 0, 0);
  font(ctx, 178, F.anton, 'normal', 400);
  let x = 0;
  'VANTA'.split('').forEach((ch, i) => {
    const p = clamp((tt - 0.22 - i * 0.05) / 0.16);
    const s = lerp(1.7, 1, E.outBack(p));
    const w = ctx.measureText(ch).width;
    if (p > 0) {
      ctx.save();
      ctx.translate(x + w / 2, 0);
      ctx.scale(s, s);
      ctx.fillStyle = C.black;
      ctx.fillText(ch, -w / 2, 0);
      ctx.restore();
    }
    x += w + 4;
  });
  ctx.restore();

  font(ctx, 28, F.ui, 'normal', 600);
  ctx.fillStyle = C.white;
  ctx.globalAlpha = clamp((t - 0.5) / 0.3);
  ctx.fillText('Setting up your browser', 132, 340);
  ctx.globalAlpha = 1;

  // The white card.
  const px = kf(tt, [[0.12, 1200], [0.55, 0, 'outExpo']]);
  ctx.save();
  ctx.translate(px, 0);
  ctx.fillStyle = C.white;
  para(ctx, 820, 360, 980, 520, 56);
  ctx.fill();
  ctx.fillStyle = C.red;
  para(ctx, 1730, 360, 70, 520, 56);
  ctx.fill();

  font(ctx, 70, F.anton, 'normal', 400);
  ctx.fillStyle = C.black;
  ctx.fillText('FINISHING SETUP', 902, 460);
  ctx.fillStyle = C.red;
  para(ctx, 902, 478, 260 * E.out(clamp((t - 0.5) / 0.3)), 10, 3);
  ctx.fill();

  const rows = ROWS(S.code);
  rows.forEach((label, i) => {
    const y = 518 + i * 88;
    const ri = clamp((tt - T_VANTA.rowsIn - i * 0.12) / 0.3);
    if (ri <= 0) return;
    const rx = 872 + (880 - y) * 0.1 + (1 - E.outBack(ri)) * 420;
    ctx.globalAlpha = ri;
    ctx.fillStyle = C.black;
    para(ctx, rx, y, 820, 66, 7);
    ctx.fill();

    const done = i < 3 && t >= T_VANTA.done[i];
    const active = i === 3 || (i < 3 && t >= (i ? T_VANTA.done[i - 1] : 0.8) && !done);
    font(ctx, 38, F.anton, 'normal', 400);
    ctx.fillStyle = active || done ? C.white : '#6b6460';

    if (i === 3) drawHijackedRow(ctx, t, rx, y, label);
    else ctx.fillText(label, rx + 30, y + 49);

    // Status chip.
    const cx = rx + 690;
    if (done) {
      const sp = clamp((t - T_VANTA.done[i]) / 0.12);
      ctx.save();
      ctx.translate(cx + 55, y + 33);
      ctx.scale(lerp(1.6, 1, E.out(sp)), lerp(1.6, 1, E.out(sp)));
      ctx.fillStyle = C.red;
      para(ctx, -60, -24, 116, 48, 8);
      ctx.fill();
      font(ctx, 30, F.anton, 'normal', 400);
      ctx.fillStyle = C.black;
      ctx.fillText('DONE', -34, 12);
      ctx.restore();
    } else if (active && !(i === 3 && t >= T_VANTA.delEnd)) {
      const frozen = i === 3 && t >= T_VANTA.freeze;
      const a0 = (frozen ? T_VANTA.freeze : tt) * 7;
      ctx.strokeStyle = C.white;
      ctx.lineWidth = 6;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.arc(cx + 55, y + 33, 16, a0, a0 + 4.2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  });
  ctx.restore();

  // Percent, huge, with a hard red shadow.
  const pct = Math.floor(kf(t, [[0.5, 0], [1.6, 28], [2.5, 55], [3.3, 78, 'out'], [T_VANTA.stall, 99]]));
  const flick = t > 6.4 && t < 6.48 ? 100 : pct;
  font(ctx, 250, F.anton, 'normal', 400);
  const num = String(flick);
  ctx.fillStyle = C.red;
  ctx.fillText(num, 118, 1022);
  ctx.fillStyle = C.white;
  ctx.fillText(num, 106, 1010);
  const nw = ctx.measureText(num).width;
  font(ctx, 110, F.anton, 'normal', 400);
  ctx.fillText('%', 120 + nw, 1010);

  // Progress bar.
  ctx.strokeStyle = C.white;
  ctx.lineWidth = 3;
  para(ctx, 820 + px, 926, 980, 30, 14);
  ctx.stroke();
  ctx.fillStyle = C.red;
  para(ctx, 826 + px, 931, 968 * (flick / 100), 20, 10);
  ctx.fill();

  font(ctx, 20, F.ui, 'normal', 500);
  ctx.fillStyle = 'rgba(239,231,218,0.5)';
  ctx.textAlign = 'right';
  ctx.fillText('Provided by μLearn', 1800, 1010);
  ctx.textAlign = 'left';
}

// "OPENING VANTA" is deleted from the end, one key at a time, then he types.
function drawHijackedRow(ctx, t, rx, y, label) {
  const base = rx + 30, by = y + 49;
  if (t < T_VANTA.freeze) {
    ctx.fillText(label, base, by);
    return;
  }
  const per = (T_VANTA.delEnd - T_VANTA.freeze) / label.length;
  const keep = Math.max(0, label.length - Math.floor((t - T_VANTA.freeze) / per));
  let caretX = base;
  if (t < T_VANTA.type) {
    const s = label.slice(0, keep);
    ctx.fillText(s, base, by);
    caretX = base + ctx.measureText(s).width + 4;
  } else {
    const s = typed(LINES.notYet, t - T_VANTA.type, [0.12, 0.12, 0.12, 0.42, 0.11, 0.11, 0.11, 0.2]);
    font(ctx, 46, F.serif, 'italic', 500);
    glowText(ctx, s, base, by + 2, '#ff3b3f', 14, 'rgba(255,40,40,0.8)');
    caretX = base + ctx.measureText(s).width + 6;
  }
  if (Math.floor(t * 1.9) % 2 === 0 || t < T_VANTA.type + 1.2) {
    ctx.fillStyle = t >= T_VANTA.type ? '#ff3b3f' : C.white;
    ctx.fillRect(caretX, y + 14, 4, 40);
  }
}

export function typed(text, dt, gaps) {
  if (dt <= 0) return '';
  let acc = 0;
  for (let i = 0; i < text.length; i++) {
    acc += gaps ? gaps[Math.min(i, gaps.length - 1)] : 0.1;
    if (dt < acc) return text.slice(0, i);
  }
  return text;
}
