// Act 5: the film begins. "μLearn presents", then the eclipse and the title.
// Everything leans with the cursor; the eclipse watches it.
import { W, H, C, F, clamp, E, lerp, kf, rng, makeCanvas, hash } from './core.js';
import { font, cover, glowText, blurText, makeFog } from './draw.js';
import { ornament } from './letter.js';
import { LINES } from './script.js';

export const T_TITLE = {
  presents: 1.3, presentsOut: 5.2,
  view: 6.0,
  the: 9.4,
  sweep: 10.0, impact: 11.7,
  orn: 11.8,
  ready: 13.4,
};

const BAR = 132;
const ECL = { x: 960, y: 298, r: 163 };
let fog = null, ash = null, titleLayer = null;

function makeAsh(n = 120) {
  const r = rng(41);
  return Array.from({ length: n }, () => ({
    x: r() * W, y0: r() * H, sp: 14 + r() * 40, sway: 10 + r() * 30, ph: r() * 6.28,
    s: 0.8 + r() * 2.4, red: r() < 0.55, depth: 0.4 + r() * 0.9,
  }));
}

function typedCount(text, dt, per) {
  return Math.max(0, Math.min(text.length, Math.floor(dt / per)));
}

export function drawTitle(ctx, c, S) {
  const t = c.t;
  const T = T_TITLE;
  if (!fog) fog = makeFog(1400, 260);
  if (!ash) ash = makeAsh();
  if (!titleLayer) titleLayer = makeCanvas(W, 320);
  const m = S.mouseN; // -1..1, smoothed
  const mp = S.mousePx; // stage px or null

  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);

  // μLearn presents: typed with a block cursor, as a film's first card.
  if (t >= T.presents - 0.6 && t < T.presentsOut + 0.9) {
    const out = 1 - E.inOut(clamp((t - T.presentsOut) / 0.8));
    const typeAt = T.presents + 0.5;
    const n = typedCount(LINES.presents, t - typeAt, 0.075);
    const s = LINES.presents.slice(0, n);
    ctx.save();
    ctx.translate(m.x * -8, m.y * -5);
    font(ctx, 50);
    const full = ctx.measureText(LINES.presents).width;
    const x = W / 2 - full / 2;
    const y = 545;
    glowText(ctx, s, x, y, C.white, 10, 'rgba(239,231,218,0.35)', out);
    const done = t > typeAt + LINES.presents.length * 0.075;
    if ((Math.floor(t * 2.2) % 2 === 0 || !done) && t < T.presentsOut - 0.6) {
      ctx.fillStyle = C.white;
      ctx.globalAlpha = out;
      ctx.fillRect(x + ctx.measureText(s).width + 6, y - 38, 22, 46);
      ctx.globalAlpha = 1;
    }
    ornament(ctx, W / 2, y + 44, 170 * E.inOut(clamp((t - typeAt - 1.3) / 0.9)), out, C.white);
    ctx.restore();
  }

  if (t < T.view) return;

  // The view: vast, slow, mostly dark.
  const vt = t - T.view;
  const reveal = E.inOut(clamp(vt / 3.2));
  const push = lerp(1.16, 1.05, E.out(clamp(vt / 14)));
  const ox = -m.x * 22, oy = -m.y * 14 + 40;
  cover(ctx, S.img.eclipse, ox, oy, push, reveal);
  const ex = W / 2 + (ECL.x - W / 2) * push + ox;
  const ey = H / 2 + (ECL.y - H / 2) * push + oy;
  const er = ECL.r * push;

  // Corona: slow turning rays laid over the print, brighter near the cursor.
  const near = mp ? clamp(1 - Math.hypot(mp.x - ex, mp.y - ey) / 900) : 0.3;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.translate(ex, ey);
  const rr = rng(7);
  for (let i = 0; i < 70; i++) {
    const a = rr() * Math.PI * 2 + t * (rr() < 0.5 ? 0.02 : -0.03);
    const len = er * (1.25 + rr() * 1.4) * (0.92 + 0.08 * Math.sin(t * 1.7 + i));
    const al = (0.04 + rr() * 0.08) * reveal * (0.7 + near * 0.8);
    const g = ctx.createLinearGradient(Math.cos(a) * er, Math.sin(a) * er, Math.cos(a) * len, Math.sin(a) * len);
    g.addColorStop(0, `rgba(255,70,70,${al})`);
    g.addColorStop(1, 'rgba(255,40,40,0)');
    ctx.strokeStyle = g;
    ctx.lineWidth = 1 + rr() * 3;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * er * 1.01, Math.sin(a) * er * 1.01);
    ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
    ctx.stroke();
  }
  // The ring breathes.
  ctx.strokeStyle = `rgba(255,236,226,${(0.18 + 0.12 * Math.sin(t * 1.3)) * reveal})`;
  ctx.lineWidth = 3;
  ctx.shadowColor = 'rgba(255,60,60,0.9)';
  ctx.shadowBlur = 30 + near * 30;
  ctx.beginPath();
  ctx.arc(0, 0, er * 1.005, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Inside the black disc, something turns to look at the cursor.
  if (reveal > 0.6) {
    const lx = mp ? clamp((mp.x - ex) / 700, -1, 1) : Math.sin(t * 0.3) * 0.3;
    const ly = mp ? clamp((mp.y - ey) / 500, -1, 1) : 0;
    const ix = ex + lx * er * 0.28, iy = ey + ly * er * 0.22;
    const ia = 0.22 * clamp((reveal - 0.6) / 0.4) * (0.6 + near * 0.6);
    ctx.save();
    ctx.beginPath();
    ctx.arc(ex, ey, er * 0.985, 0, Math.PI * 2);
    ctx.clip();
    const ig = ctx.createRadialGradient(ix, iy, er * 0.18, ix, iy, er * 0.62);
    ig.addColorStop(0, 'rgba(0,0,0,0)');
    ig.addColorStop(0.55, `rgba(120,8,14,${ia})`);
    ig.addColorStop(0.7, `rgba(190,20,26,${ia * 1.2})`);
    ig.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = ig;
    ctx.fillRect(ex - er, ey - er, er * 2, er * 2);
    ctx.restore();
  }

  // Fog over the sea, two speeds.
  ctx.save();
  ctx.globalAlpha = 0.32 * reveal;
  const fy = H / 2 + (800 - H / 2) * push + oy;
  for (const [k, sp, dx] of [[1, 18, -m.x * 40], [1.25, -11, -m.x * 64]]) {
    const off = ((t * sp) % 1400 + 1400) % 1400;
    for (let x = -1400 + off + dx; x < W + 1400; x += 1400) {
      ctx.drawImage(fog, x, fy - 150 * k, 1400, 260 * k);
    }
  }
  ctx.restore();

  // Ash rising; it parts around the cursor.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const p of ash) {
    let y = (((p.y0 - vt * p.sp) % H) + H) % H;
    let x = p.x + Math.sin(t * 0.6 + p.ph) * p.sway - m.x * 60 * p.depth;
    if (mp) {
      const dx = x - mp.x, dy = y - mp.y, d2 = dx * dx + dy * dy;
      const k = Math.exp(-d2 / (2 * 140 * 140)) * 90;
      const d = Math.sqrt(d2) + 0.001;
      x += (dx / d) * k;
      y += (dy / d) * k;
    }
    const a = reveal * 0.7 * (0.5 + 0.5 * Math.sin(t * 2 + p.ph));
    ctx.fillStyle = p.red ? `rgba(255,60,50,${a})` : `rgba(239,231,218,${a * 0.6})`;
    ctx.fillRect(x, y, p.s, p.s);
  }
  ctx.restore();

  // The title.
  drawTitleType(ctx, t, m, mp);

  // Letterbox.
  const bar = BAR * E.inOut(clamp(vt / 1.6));
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, bar);
  ctx.fillRect(0, H - bar, W, bar);

  // The way in.
  if (t >= T.ready) {
    const a = clamp((t - T.ready) / 1.0) * (c.leave >= 0 ? 1 - clamp((t - c.leave) / 0.4) : 1);
    const pulse = 0.55 + 0.45 * Math.sin((t - T.ready) * 2.4);
    font(ctx, 30);
    ctx.textAlign = 'center';
    glowText(ctx, LINES.begin, W / 2, 1004, C.white, 8, 'rgba(239,231,218,0.4)', a * pulse);
    if (S.code) {
      font(ctx, 17, F.ui, 'normal', 500);
      ctx.fillStyle = `rgba(239,231,218,${0.42 * a})`;
      ctx.fillText(`Invitation ${S.code} accepted`, W / 2, 1044);
    }
    ctx.textAlign = 'left';
  }

  if (c.leave >= 0) {
    ctx.fillStyle = `rgba(0,0,0,${E.inOut(clamp((t - c.leave) / 1.0))})`;
    ctx.fillRect(0, 0, W, H);
  }
}

function drawTitleType(ctx, t, m, mp) {
  const T = T_TITLE;
  if (t < T.the) return;
  const tx = m.x * 8, ty = m.y * 5;
  const cy = 684 + ty;

  // THE: tracking closes in as it fades up.
  const pa = E.inOut(clamp((t - T.the) / 1.1));
  font(ctx, 44, F.serif, 'italic', 500);
  const track = lerp(34, 18, E.out(clamp((t - T.the) / 2.5)));
  const theW = [...LINES.title1].reduce((s, ch) => s + ctx.measureText(ch).width + track, -track);
  let x = W / 2 - theW / 2 + tx;
  for (const ch of LINES.title1) {
    blurText(ctx, ch, x, cy - 124, (1 - pa) * 10 + 0.5, C.white, pa * 0.6);
    glowText(ctx, ch, x, cy - 124, C.white, 6, 'rgba(239,231,218,0.3)', pa);
    x += ctx.measureText(ch).width + track;
  }

  // INVITATION: struck into being by a travelling light.
  if (t < T.sweep) return;
  const g = titleLayer.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, W, 320);
  font(g, 158, F.serif, 'italic', 500);
  const tr = 14;
  const letters = [...LINES.title2];
  const widths = letters.map(ch => g.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0) + tr * (letters.length - 1);
  const sweepX = lerp(W / 2 - total / 2 - 260, W / 2 + total / 2 + 260, E.inOut(clamp((t - T.sweep) / (T.impact - T.sweep))));
  let lx = W / 2 - total / 2 + tx;
  const base = 210;
  letters.forEach((ch, i) => {
    const cx = lx + widths[i] / 2;
    const lit = clamp((sweepX - cx) / 140 + 0.5);
    let lift = 0, heat = 0;
    if (mp && t > T.impact) {
      const d = Math.hypot(mp.x - cx, (mp.y - (cy - 50)) * 1.4);
      heat = Math.exp(-(d * d) / (2 * 170 * 170));
      lift = heat * 9;
    }
    if (lit > 0) {
      const col = heat > 0.05 ? `rgb(${239},${Math.round(231 - heat * 190)},${Math.round(218 - heat * 190)})` : C.white;
      g.save();
      g.globalAlpha = lit;
      g.shadowColor = heat > 0.05 ? `rgba(230,30,36,${0.9 * heat})` : 'rgba(239,231,218,0.25)';
      g.shadowBlur = 14 + heat * 26;
      g.fillStyle = col;
      g.fillText(ch, lx, base - lift);
      g.restore();
    }
    lx += widths[i] + tr;
  });
  // Light that sits on the letters where the cursor is.
  const sheenX = t > T.impact ? (mp ? mp.x : W / 2 + Math.sin(t * 0.5) * 500) : sweepX;
  g.globalCompositeOperation = 'source-atop';
  const sg = g.createLinearGradient(sheenX - 220, 0, sheenX + 220, 0);
  const sa = t > T.impact ? 0.35 : 0.9;
  sg.addColorStop(0, 'rgba(255,255,255,0)');
  sg.addColorStop(0.5, `rgba(255,250,244,${sa})`);
  sg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = sg;
  g.fillRect(0, 0, W, 320);
  g.globalCompositeOperation = 'source-over';
  ctx.drawImage(titleLayer, 0, cy - base);

  // Anamorphic streak at the head of the sweep.
  if (t < T.impact + 0.6) {
    const fa = t < T.impact ? clamp((t - T.sweep) / 0.3) : 1 - clamp((t - T.impact) / 0.6);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const fg = ctx.createLinearGradient(sweepX - 900, 0, sweepX + 900, 0);
    fg.addColorStop(0, 'rgba(255,40,40,0)');
    fg.addColorStop(0.5, `rgba(255,220,210,${0.85 * fa})`);
    fg.addColorStop(1, 'rgba(255,40,40,0)');
    ctx.fillStyle = fg;
    ctx.fillRect(sweepX - 900, cy - 52, 1800, 3);
    const hg = ctx.createRadialGradient(sweepX, cy - 50, 0, sweepX, cy - 50, 120);
    hg.addColorStop(0, `rgba(255,230,220,${0.7 * fa})`);
    hg.addColorStop(1, 'rgba(255,40,40,0)');
    ctx.fillStyle = hg;
    ctx.fillRect(sweepX - 120, cy - 170, 240, 240);
    ctx.restore();
  }

  ornament(ctx, W / 2 + tx, cy + 56, 330 * E.inOut(clamp((t - T.orn) / 1.2)), 1, '#e3262c');
}
