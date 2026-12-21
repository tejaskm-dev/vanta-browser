// The question. The player answers in VANTA's own type: their hand, his page.
import { W, H, C, F, clamp, E, hash } from './core.js';
import { font, para, glowText } from './draw.js';
import { LINES } from './script.js';

const RED = '#e3262c';

function stutterAt(ctx, text, t, per, size, color, glow, y, alpha = 1) {
  font(ctx, size);
  const w = ctx.measureText(text).width;
  let x = W / 2 - w / 2;
  for (let i = 0; i < text.length; i++) {
    const cw = ctx.measureText(text[i]).width;
    const dt = t - i * per;
    if (dt > 0) {
      const on = dt > 0.2 || (hash(Math.floor(t * 24), i, 7) % 3) !== 0;
      if (on) glowText(ctx, text[i], x, y, color, glow, color, alpha * clamp(dt / 0.08));
    }
    x += cw;
  }
}

export function drawQuestion(ctx, q, S) {
  const t = q.t;
  ctx.fillStyle = '#050304';
  ctx.fillRect(0, 0, W, H);

  const acc = q.accept >= 0 ? t - q.accept : -1;
  const reacting = q.react >= 0 && t - q.react < 2.6;

  // The watchers come back and look at whoever is holding the mouse.
  S.eyeOpen = e => {
    if (acc >= 0) return 1 - clamp((acc - 0.15 - e.delay * 0.5) / 0.1);
    return E.out(clamp((t - 0.6 - e.delay * 1.2) / 0.4));
  };
  S.eyeAlpha = 0.75;
  S.eyeWide = reacting ? 1 - clamp((t - q.react - 1.6) / 1) : 0;
  S.eyeStare = reacting;
  S.drawEyes(ctx, t);

  const v = ctx.createRadialGradient(W / 2, 520, 60, W / 2, 520, 720);
  v.addColorStop(0, 'rgba(5,3,4,0.95)');
  v.addColorStop(1, 'rgba(5,3,4,0)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);

  const out = acc >= 0 ? 1 - clamp((acc - 0.2) / 0.5) : 1;

  // The line above the field: the question, or his reply to a refusal.
  if (reacting) {
    const msg = q.refusals > 1 ? LINES.refuseN : LINES.refuse1;
    stutterAt(ctx, msg, t - q.react - 0.25, 0.06, 54, RED, 20, 460, out);
  } else {
    const since = q.react >= 0 ? t - q.react - 2.6 : t - 0.4;
    stutterAt(ctx, LINES.question, since, 0.07, 58, C.white, 8, 460, out);
  }

  // The field.
  const fa = clamp((t - 1.4) / 0.35) * out;
  if (fa > 0) {
    const hot = acc >= 0 && acc < 0.6;
    ctx.save();
    ctx.globalAlpha = fa;
    const x = 660, y = 540, w = 600, h = 84;
    ctx.fillStyle = '#0b0809';
    para(ctx, x, y, w, h, 16);
    ctx.fill();
    ctx.strokeStyle = hot ? RED : q.focused ? C.white : 'rgba(239,231,218,0.55)';
    ctx.lineWidth = 3;
    para(ctx, x, y, w, h, 16);
    ctx.stroke();
    ctx.fillStyle = RED;
    para(ctx, x - 22, y + 12, 12, h - 24, 4);
    ctx.fill();

    font(ctx, 42, F.anton, 'normal', 400);
    ctx.save();
    para(ctx, x + 4, y + 4, w - 8, h - 8, 15);
    ctx.clip();
    const txt = q.answer;
    const tw = ctx.measureText(txt).width;
    const tx = Math.min(x + 40, x + w - 60 - tw);
    ctx.fillStyle = hot ? RED : C.white;
    ctx.fillText(txt, tx, y + 59);
    if (!hot && Math.floor(t * 1.9) % 2 === 0) {
      ctx.fillStyle = C.white;
      ctx.fillRect(tx + tw + 6, y + 20, 18, 46);
    }
    ctx.restore();
    ctx.restore();
  }

  // Hint, only after seven quiet seconds.
  const idle = t - Math.max(q.lastKey, 1.4);
  if (acc < 0 && !reacting && idle > 7) {
    font(ctx, 22, F.ui, 'normal', 500);
    ctx.fillStyle = `rgba(239,231,218,${0.45 * clamp((idle - 7) / 0.8)})`;
    ctx.textAlign = 'center';
    ctx.fillText(LINES.hint, W / 2, 700);
    ctx.textAlign = 'left';
  }
}
