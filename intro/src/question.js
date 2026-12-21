// The question. The watchers wake and follow the cursor. Only one answer
// moves things forward.
import { W, H, clamp, E, lerp, INK } from './core.js';
import { sans } from './draw.js';
import { drawSentence } from './type.js';
import { room } from './letter.js';
import { LINES } from './script.js';

const FY = 604, FW = 520;

export function drawQuestion(ctx, q, S) {
  const t = q.t;
  const acc = q.accept >= 0 ? t - q.accept : -1;
  room(ctx, t + 80, S);

  // Refusal: every iris snaps wide and stares, then lets go.
  const react = q.react >= 0 ? t - q.react : -1;
  const wide = react >= 0 ? E.out(clamp(react / 0.25)) * (1 - E.inOut(clamp((react - 1.6) / 1.2))) : 0;
  S.drawWatchers(ctx, t, a => {
    let o = E.inOut(clamp((t - 0.5 - a.order * 0.22) / 1.8));
    if (acc >= 0) o *= 1 - E.inOut(clamp((acc - 0.15 - a.order * 0.04) / 0.7));
    return o;
  }, { wide, stare: wide > 0.5, noBlink: wide > 0 });

  drawSentence(ctx, LINES.question, t, { t0: 0.5, cy: 452, size: 66, stagger: 0.055, dur: 1.1, out: acc >= 0 ? q.accept + 0.35 : null });

  // The field: a single hairline, warmed red while it has focus.
  const appear = E.out(clamp((t - 1.9) / 1.1));
  if (appear > 0) {
    const gone = acc >= 0 ? E.inOut(clamp((acc - 0.4) / 0.6)) : 0;
    const half = (FW / 2) * appear;
    ctx.save();
    ctx.globalAlpha = 1 - gone;
    ctx.fillStyle = 'rgba(236,230,218,0.22)';
    ctx.fillRect(W / 2 - half, FY + 22, half * 2, 1);
    q.fx = lerp(q.fx ?? 0, q.focused || acc >= 0 ? 1 : 0, 0.08);
    const rh = half * q.fx;
    const g = ctx.createLinearGradient(W / 2 - rh, 0, W / 2 + rh, 0);
    g.addColorStop(0, 'rgba(212,42,47,0)');
    g.addColorStop(0.5, 'rgba(212,42,47,0.9)');
    g.addColorStop(1, 'rgba(212,42,47,0)');
    ctx.fillStyle = g;
    ctx.fillRect(W / 2 - rh, FY + 22, rh * 2, 1);

    ctx.font = 'italic 500 46px "Cormorant Garamond", Garamond, Georgia, serif';
    ctx.textAlign = 'center';
    const text = q.answer;
    const tw = ctx.measureText(text).width;
    if (text) {
      ctx.fillStyle = acc >= 0 ? INK.red : INK.bone;
      if (acc >= 0) {
        ctx.shadowColor = INK.glow;
        ctx.shadowBlur = 20;
      }
      ctx.fillText(text, W / 2, FY);
      ctx.shadowBlur = 0;
    }
    if (q.focused && acc < 0) {
      ctx.fillStyle = INK.red;
      ctx.globalAlpha = (1 - gone) * (0.55 + 0.45 * Math.cos(t * 4.2)) * appear;
      ctx.fillRect(W / 2 + tw / 2 + 5, FY - 34, 2, 42);
    }
    ctx.restore();
  }

  // A refused answer goes up like smoke; his reply follows.
  if (react >= 0 && react < 4.5) {
    if (q.lastAnswer) drawSentence(ctx, q.lastAnswer, t, { t0: -99, out: q.react, cy: FY - 15, size: 46, style: 'italic' });
    drawSentence(ctx, q.reply, t, { t0: q.react + 0.35, out: q.react + 2.9, cy: 712, size: 36, style: 'italic', red: [0, q.reply.length - 1], stagger: 0.045 });
  }

  // A hint, if they freeze.
  const idle = t - Math.max(q.lastKey, 2.6);
  if (acc < 0 && !q.answer && idle > 7 && (react < 0 || react > 3.2)) {
    sans(ctx, 17, 400);
    ctx.textAlign = 'center';
    ctx.fillStyle = `rgba(160,154,146,${0.7 * E.inOut(clamp((idle - 7) / 1.2))})`;
    ctx.fillText(LINES.hint, W / 2, 784);
    ctx.textAlign = 'left';
  }
}
