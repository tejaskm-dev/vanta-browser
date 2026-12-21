// Act 5: μLearn presents, then the title. The last watcher opens in the dark;
// we move through its aperture, and the title is waiting inside, written in
// ink that bleeds onto the glass. Briars climb the frame. The cursor is a
// light the lens follows. On Enter the iris closes.
import { W, H, clamp, E, kf, lerp, INK, makeCanvas, hash } from './core.js';
import { vnoise, makeMotes, drawMotes, sans, makeFog } from './draw.js';
import { revealRun } from './type.js';
import { drawIris, drawRing, HOLE } from './lens.js';
import { LINES } from './script.js';
import { createMarkMist, MARK_SETTLED } from './markmist.js';

export const T_TITLE = { presents: 0.6, zoom: 4.6, cut: 5.42, lens: 5.28, open: 7.1, push: 8.2, logo: 9.6, thorns: 9.9, ready: 13.0 };
const T = T_TITLE;
const R0 = 230, HT = 470, RMAX = HT / HOLE;
const motes = makeMotes(46, 23, [W / 2 - HT, H / 2 - HT, HT * 2, HT * 2]);

// Where the red diamond sits in each logo file (fractions of width, height).
const DIAMOND = { thorn: [0.4997, 0.9215], blade: [0.494, 0.2316] };

// Red haze for inside the lens, made once.
let haze = null;
function getHaze() {
  if (haze) return haze;
  haze = makeFog(1400, 520, 41);
  const g = haze.getContext('2d');
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = 'rgb(200,70,64)';
  g.fillRect(0, 0, haze.width, haze.height);
  return haze;
}

// Embers rising through the light inside the lens.
const EMBERS = Array.from({ length: 46 }, (_, i) => {
  const h = (k) => (hash(i, k, 77) % 10000) / 10000;
  return { x: h(1) * 2 - 1, sp: 26 + h(2) * 54, off: h(3), sway: 8 + h(4) * 22, ph: h(5) * 6.28, s: 1 + h(6) * 2.2, hot: h(7) };
});
function embers(ctx, cx, cy, h, t, a, mouse) {
  if (a <= 0) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const e of EMBERS) {
    const life = (t * e.sp / (h * 2) + e.off) % 1;
    let x = cx + e.x * h * 0.9 + Math.sin(t * 0.9 + e.ph) * e.sway;
    let y = cy + h - life * h * 2;
    if (mouse) {
      const dx = x - mouse.x, dy = y - mouse.y, d = Math.hypot(dx, dy);
      if (d < 160 && d > 1) {
        x += (dx / d) * (160 - d) * 0.35;
        y += (dy / d) * (160 - d) * 0.2;
      }
    }
    const al = a * Math.sin(Math.PI * life) * (0.55 + 0.45 * Math.sin(t * 17 + e.ph * 9));
    const s = e.s * (1.1 - life * 0.5);
    ctx.fillStyle = `rgba(210,40,36,${al * 0.22})`;
    ctx.beginPath();
    ctx.arc(x, y, s * 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = e.hot > 0.7 ? `rgba(255,214,170,${al})` : `rgba(255,104,72,${al})`;
    ctx.fillRect(x - s / 2, y - s / 2, s, s);
  }
  ctx.restore();
}

// An anamorphic streak: a thin horizontal flare with a soft core.
function streak(ctx, x, y, w, a, hue = '255,120,100') {
  if (a <= 0.003) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createLinearGradient(x - w, 0, x + w, 0);
  g.addColorStop(0, `rgba(${hue},0)`);
  g.addColorStop(0.5, `rgba(${hue},${0.55 * a})`);
  g.addColorStop(1, `rgba(${hue},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(x - w, y - 1.5, w * 2, 3);
  ctx.globalAlpha = a * 0.35;
  ctx.fillRect(x - w * 0.6, y - 7, w * 1.2, 14);
  const r = ctx.createRadialGradient(x, y, 0, x, y, 120);
  r.addColorStop(0, `rgba(255,236,220,${0.5 * a})`);
  r.addColorStop(1, 'rgba(255,236,220,0)');
  ctx.globalAlpha = 1;
  ctx.fillStyle = r;
  ctx.fillRect(x - 120, y - 120, 240, 240);
  ctx.restore();
}

const scratches = new Map();
function scratch(w, h) {
  const k = `${w}x${h}`;
  if (!scratches.has(k)) scratches.set(k, makeCanvas(w, h));
  return scratches.get(k);
}

export function createLogo(img, kind = 'thorn') {
  const ar = img.height / img.width;
  const LW = Math.round(Math.min(800, 860 / Math.sqrt(1 + ar * ar)));
  const LH = Math.round(LW * ar);
  const MW = Math.round(LW / 4), MH = Math.round(LH / 4);
  const order = new Float32Array(MW * MH);
  for (let y = 0; y < MH; y++) {
    for (let x = 0; x < MW; x++) {
      order[y * MW + x] = (x / MW) * 0.5 + vnoise(x / 9, y / 9, 3) * 0.34 + vnoise(x / 2.5, y / 2.5, 8) * 0.16;
    }
  }
  const mask = makeCanvas(MW, MH);
  const mg = mask.getContext('2d');
  const data = mg.createImageData(MW, MH);
  const base = makeCanvas(LW, LH);
  const bg = base.getContext('2d');
  bg.imageSmoothingQuality = 'high';
  bg.drawImage(img, 0, 0, LW, LH);
  const layer = makeCanvas(LW, LH);
  const lg = layer.getContext('2d');
  let lastG = null;
  const dia = DIAMOND[kind] ?? DIAMOND.thorn;

  // Ink bleeding in from the left, through the grain of the paper.
  function bleed(g) {
    const q = Math.round(g * 300) / 300;
    if (q === lastG) return;
    lastG = q;
    const px = data.data;
    for (let i = 0; i < order.length; i++) px[i * 4 + 3] = clamp((q - order[i]) / 0.06) * 255;
    mg.putImageData(data, 0, 0);
    lg.globalCompositeOperation = 'copy';
    lg.drawImage(base, 0, 0);
    lg.globalCompositeOperation = 'destination-in';
    lg.drawImage(mask, 0, 0, LW, LH);
    lg.globalCompositeOperation = 'source-over';
  }

  return function draw(ctx, cx, cy, g, t, mouse) {
    if (g <= -0.05) return;
    let src = base;
    if (g < 1.05) {
      bleed(g);
      src = layer;
    }
    const x0 = cx - LW / 2, y0 = cy - LH / 2;
    const fx = scratch(LW, LH);
    const fg = fx.getContext('2d');
    fg.globalCompositeOperation = 'copy';
    fg.drawImage(src, 0, 0);
    fg.globalCompositeOperation = 'source-atop';
    // Fresh ink is wet and red; it dries to bone.
    const wet = 1 - clamp((g - 0.15) / 0.95);
    if (wet > 0) {
      fg.fillStyle = `rgba(196,22,30,${0.9 * wet})`;
      fg.fillRect(0, 0, LW, LH);
    }
    // Heat where the cursor is, and a sheen that follows it.
    if (mouse) {
      const mx = mouse.x - x0, my = mouse.y - y0;
      const hg = fg.createRadialGradient(mx, my, 0, mx, my, 260);
      hg.addColorStop(0, 'rgba(214,34,40,0.9)');
      hg.addColorStop(0.55, 'rgba(214,34,40,0.32)');
      hg.addColorStop(1, 'rgba(214,34,40,0)');
      fg.fillStyle = hg;
      fg.fillRect(0, 0, LW, LH);
    }
    const sx = mouse ? mouse.x - x0 : ((t * 0.12) % 1.6) * LW - 0.3 * LW;
    const sg = fg.createLinearGradient(sx - 140, 0, sx + 140, 0);
    sg.addColorStop(0, 'rgba(255,248,238,0)');
    sg.addColorStop(0.5, 'rgba(255,248,238,0.2)');
    sg.addColorStop(1, 'rgba(255,248,238,0)');
    fg.fillStyle = sg;
    fg.fillRect(0, 0, LW, LH);
    fg.globalCompositeOperation = 'source-over';
    ctx.save();
    ctx.shadowColor = 'rgba(140,8,18,0.6)';
    ctx.shadowBlur = 34;
    ctx.drawImage(fx, x0, y0);
    ctx.restore();

    // The diamond beats, slowly, like something with a pulse.
    const ph = t % 1.45;
    const beat = Math.exp(-((ph / 0.09) ** 2)) + 0.6 * Math.exp(-(((ph - 0.3) / 0.09) ** 2));
    const dx = x0 + dia[0] * LW, dy = y0 + dia[1] * LH;
    const al = clamp(g - 0.6) * (0.35 + 0.65 * beat);
    if (al > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const r = 18 + 26 * beat;
      const rg = ctx.createRadialGradient(dx, dy, 0, dx, dy, r);
      rg.addColorStop(0, `rgba(255,60,60,${0.55 * al})`);
      rg.addColorStop(1, 'rgba(255,60,60,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(dx - r, dy - r, r * 2, r * 2);
      ctx.restore();
    }
  };
}

// μLearn ASI's mark takes form out of red mist. Then a quick push into the
// round of its "a": by the time the mark tears away, that round is the lens.
const MARK_W = 1080;
// The a's counter in mulearn-asi.webp, as fractions of the picture.
const A_HOLE = { x: 1454.5 / 2400, y: 225.4 / 665, r: 117.5 / 2400 };
let markMist = null;
function presents(ctx, t, img) {
  if (!img) return presentsType(ctx, t);
  if (t > T.cut + 0.8) return;
  markMist ??= createMarkMist(img, MARK_W); // made in the dark, before it shows
  if (t < T.presents) return;
  const mm = markMist, w = mm.w, h = mm.h;
  const tau = t - T.presents;
  const x0 = W / 2 - w / 2, y0 = H / 2 - 52 - h / 2;
  const hx = x0 + A_HOLE.x * w, hy = y0 + A_HOLE.y * h;
  // While it holds it leans toward the "a"; then the push, which ends with the
  // a's hole centred and just larger than the whole lens, so the lens sits
  // inside it with the letter wrapped around its ring.
  const lean = 1 + 0.03 * E.inOut(clamp((tau - 2.4) / (T.zoom - T.presents - 2.4)));
  const z = E.inOut(clamp((t - T.zoom) / (T.cut - T.zoom)));
  const s = Math.pow(lean, 1 - z) * Math.pow((R0 * 1.04) / (A_HOLE.r * w), z);
  const place = g => {
    g.translate(lerp(hx, W / 2, z), lerp(hy, H / 2, z));
    g.scale(s, s);
    g.translate(x0 - hx, y0 - hy);
  };

  if (t < T.cut - 0.12) {
    ctx.save();
    place(ctx);
    if (tau < MARK_SETTLED) mm.condense(ctx, tau);
    else mm.mark(ctx, 1, mm.glowAt(tau));
    ctx.restore();
  } else {
    // The cut: the mark tears in bands and goes, while the lens arrives.
    const amp = kf(t, [[T.cut - 0.12, 0.4], [T.cut, 1], [T.cut + 0.18, 0.45], [T.cut + 0.3, 0.85], [T.cut + 0.6, 0]]);
    const gone = E.in(clamp((t - T.cut) / 0.55));
    const frame = Math.floor(t * 24);
    const bands = 9;
    for (let k = 0; k < bands; k++) {
      const hs = hash(frame, k, 11);
      const off = hs % 3 === 0 ? (hs % 2 ? 1 : -1) * (14 + (hs % 80)) * amp : 0;
      const al = (1 - gone) * (hs % 7 === 0 ? 0.25 : 1);
      if (al <= 0.01) continue;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, (k / bands) * H, W, H / bands + 1);
      ctx.clip();
      ctx.translate(off, 0);
      place(ctx);
      mm.mark(ctx, al, mm.glowAt(tau) + 0.5 * amp);
      mm.fringe(ctx, amp * al);
      ctx.restore();
    }
  }

  const fb = 'italic 400 44px "Cormorant Garamond", Georgia, serif', b = 'presents';
  ctx.font = fb;
  const wb = ctx.measureText(b).width;
  revealRun(ctx, b, W / 2 - wb / 2, y0 + h + 108, t, T.presents + 2.0, T.zoom - 0.6, fb, '#b9b2a6', { stagger: 0.07, dur: 1.3 });
}

// The same card in type, if the mark couldn't be loaded.
function presentsType(ctx, t) {
  const a = '\u03bcLearn', b = 'presents';
  const fa = 'normal 600 34px "Geist", system-ui, sans-serif';
  const fb = 'italic 400 40px "Cormorant Garamond", Georgia, serif';
  ctx.font = fa;
  const wa = ctx.measureText(a).width;
  ctx.font = fb;
  const wb = ctx.measureText(b).width;
  const gap = 14, x = W / 2 - (wa + gap + wb) / 2, y = H / 2 + 12;
  revealRun(ctx, a, x, y, t, T.presents + 0.4, T.zoom, fa, INK.bone, { stagger: 0.07, dur: 1.2 });
  revealRun(ctx, b, x + wa + gap, y, t, T.presents + 1.15, T.zoom + 0.15, fb, '#b9b2a6', { stagger: 0.06, dur: 1.2 });
}

export function drawTitle(ctx, c, S) {
  const t = c.t;
  const leave = c.leave >= 0 ? t - c.leave : -1;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  presents(ctx, t, S.img?.mulearn);
  if (t < T.lens) return;

  // The lens flickers in over the a's round, in the same cut that tears the mark away.
  const ap = clamp((t - T.lens) / 0.42);
  const appear = E.out(ap) * (ap < 1 && hash(Math.floor(t * 30), 5, 9) % 3 === 0 ? 0.3 : 1);
  const push = E.inOut(clamp((t - T.push) / 2.1));
  // The camera never quite stops: a slow breath once we are inside.
  const R = R0 * Math.pow(RMAX / R0, push) * (0.95 + 0.05 * appear) * (1 + 0.007 * Math.sin(t * 0.4) * push);
  const m = S.mouseN;
  const cx = W / 2 - m.x * 16 * push, cy = H / 2 - m.y * 10 * push;
  const h = R * HOLE;
  let open = 0.5 * E.inOut(clamp((t - T.open) / 1.3)) + 0.5 * push;
  open *= 1 - 0.03 * (0.5 + 0.5 * Math.sin(t * 0.7)) * push;
  if (leave >= 0) open *= 1 - E.inOut(clamp(leave / 0.95));
  const rot = t * 0.03 + m.x * 0.06 * push;

  // Inside the lens: a deep red light that leans toward the cursor.
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, h, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#040102';
  ctx.fillRect(cx - h, cy - h, h * 2, h * 2);
  const lx = cx + m.x * h * 0.32, ly = cy + m.y * h * 0.32;
  const gl = ctx.createRadialGradient(lx, ly, 0, cx, cy, h * 1.02);
  const c0 = [lerp(255, 132, push), lerp(96, 12, push), lerp(80, 18, push)].map(Math.round);
  const c1 = [lerp(200, 62, push), lerp(26, 5, push), lerp(34, 10, push)].map(Math.round);
  gl.addColorStop(0, `rgba(${c0},${appear})`);
  gl.addColorStop(lerp(0.3, 0.55, push), `rgba(${c1},${appear})`);
  gl.addColorStop(1, `rgba(6,1,2,${appear})`);
  ctx.fillStyle = gl;
  ctx.fillRect(cx - h, cy - h, h * 2, h * 2);
  if (push > 0.3) {
    // Haze drifting across the light, two layers at two speeds.
    const hz = getHaze();
    const ha = clamp((push - 0.3) / 0.7);
    ctx.save();
    for (const [sp, y, a] of [[14, cy - 330, 0.55], [-9, cy - 40, 0.4]]) {
      const ox = ((t * sp) % hz.width + hz.width) % hz.width;
      ctx.globalAlpha = a * ha;
      ctx.drawImage(hz, cx - h - ox, y);
      ctx.drawImage(hz, cx - h - ox + hz.width, y);
    }
    ctx.restore();
    drawMotes(ctx, motes, t, clamp((push - 0.5) * 2), '255,214,200', [W / 2 - HT, H / 2 - HT, HT * 2, HT * 2], S.mousePx);
    embers(ctx, cx, cy, h, t, clamp((push - 0.6) / 0.4) * (leave >= 0 ? 1 - clamp(leave / 0.8) : 1), S.mousePx);
    // Depth: the window darkens toward its rim.
    const ish = ctx.createRadialGradient(cx, cy, h * 0.7, cx, cy, h);
    ish.addColorStop(0, 'rgba(0,0,0,0)');
    ish.addColorStop(1, `rgba(0,0,0,${0.55 * ha})`);
    ctx.fillStyle = ish;
    ctx.fillRect(cx - h, cy - h, h * 2, h * 2);
  }
  const logoG = kf(t, [[T.logo, -0.1, 'inOut'], [T.logo + 2.8, 1.1]]);
  S.logo(ctx, cx + m.x * 8 * push, cy - 18 + m.y * 5 * push, logoG, t, S.mousePx);
  // The ink takes: a streak of light across the name.
  const land = t - (T.logo + 1.7);
  if (land > 0 && land < 2.4) streak(ctx, cx + m.x * 8 * push, cy - 18, 760 * E.out(clamp(land / 0.5)), Math.exp(-land * 2.2) * clamp(land / 0.08));
  if (t >= T.ready && leave < 0.4) {
    const pa = E.inOut(clamp((t - T.ready) / 1.2)) * (leave >= 0 ? 1 - clamp(leave / 0.3) : 1);
    sans(ctx, 17, 500);
    ctx.textAlign = 'center';
    ctx.fillStyle = `rgba(236,230,218,${pa * (0.62 + 0.18 * Math.sin(t * 1.6))})`;
    ctx.fillText(LINES.begin, cx, cy + 336);
    if (S.code) {
      sans(ctx, 13, 400);
      ctx.fillStyle = `rgba(170,160,150,${pa * 0.6})`;
      ctx.fillText(`Invitation ${S.code} accepted`, cx, cy + 364);
    }
    ctx.textAlign = 'left';
  }
  ctx.restore();

  // The iris, then the housing over it, with a slow glint across the metal.
  drawIris(ctx, cx, cy, h, open, { n: 9, twist: rot * 0.5 + 0.4, interior: false, light: -2.3, rim: 0.7 });
  drawRing(ctx, S.img.lens, cx, cy, R, rot, appear);
  // Grade the metal into the palette: red light spills from the aperture
  // onto the housing and falls away to black at its edge.
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, R + 1, 0, Math.PI * 2);
  ctx.arc(cx, cy, h - 1, 0, Math.PI * 2, true);
  ctx.clip();
  ctx.globalAlpha = appear;
  ctx.globalCompositeOperation = 'multiply';
  const mg = ctx.createRadialGradient(cx, cy, h, cx, cy, R);
  mg.addColorStop(0, 'rgb(236,184,178)');
  mg.addColorStop(0.45, 'rgb(140,96,96)');
  mg.addColorStop(1, 'rgb(34,22,24)');
  ctx.fillStyle = mg;
  ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
  ctx.globalCompositeOperation = 'lighter';
  const spill = 0.3 + 0.08 * Math.sin(t * 0.9);
  const sp = ctx.createRadialGradient(cx, cy, h * 0.98, cx, cy, h * 1.4);
  sp.addColorStop(0, `rgba(214,32,40,${spill})`);
  sp.addColorStop(1, 'rgba(214,32,40,0)');
  ctx.fillStyle = sp;
  ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
  ctx.restore();
  if (ctx.createConicGradient && appear > 0) {
    const cg = ctx.createConicGradient(t * 0.22 - 0.8, cx, cy);
    cg.addColorStop(0, 'rgba(255,236,226,0)');
    cg.addColorStop(0.04, 'rgba(255,236,226,0.1)');
    cg.addColorStop(0.08, 'rgba(255,236,226,0)');
    cg.addColorStop(0.5, 'rgba(255,236,226,0)');
    cg.addColorStop(0.53, 'rgba(255,236,226,0.045)');
    cg.addColorStop(0.56, 'rgba(255,236,226,0)');
    cg.addColorStop(1, 'rgba(255,236,226,0)');
    ctx.save();
    ctx.globalAlpha = appear;
    ctx.globalCompositeOperation = 'lighter';
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.arc(cx, cy, h, 0, Math.PI * 2, true);
    ctx.fillStyle = cg;
    ctx.fill();
    ctx.restore();
  }

  // The aperture snapping open throws light out of the dark.
  const flare = t - T.open;
  if (flare > 0 && flare < 2.5) {
    const fa = Math.exp(-flare * 2.4) * clamp(flare / 0.05);
    streak(ctx, cx, cy, 1100 * E.out(clamp(flare / 0.35)), fa, '255,90,80');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const fr = h * (1.2 + flare * 1.6);
    const fg = ctx.createRadialGradient(cx, cy, h * 0.2, cx, cy, fr);
    fg.addColorStop(0, `rgba(255,70,60,${0.35 * fa})`);
    fg.addColorStop(1, 'rgba(255,70,60,0)');
    ctx.fillStyle = fg;
    ctx.fillRect(cx - fr, cy - fr, fr * 2, fr * 2);
    ctx.restore();
  }

  // Briars grow over the housing once we are inside.
  S.vinesT(ctx, t, T.thorns, 1, S.mousePx, { fill: '#140205', rim: 'rgba(232,56,62,0.85)', thorn: '#1a0306', rimDepth: 1 });

  if (leave > 0.8) {
    ctx.fillStyle = `rgba(0,0,0,${E.inOut(clamp((leave - 0.8) / 0.5))})`;
    ctx.fillRect(0, 0, W, H);
  }
}
