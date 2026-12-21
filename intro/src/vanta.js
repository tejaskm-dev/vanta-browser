// Act 1: VANTA finishing setup. A sleek, modern browser first; the Persona
// DNA lives in the details (the slanted red highlight, the V mark, one red
// stripe). Then someone else's hand is on the keyboard.
import { W, H, clamp, E, kf, lerp } from './core.js';
import { sans, rrect } from './draw.js';
import { UI } from './script.js';

export const T_VANTA = { done: [2.0, 3.2, 4.4], stall: 6.6, freeze: 8.6, delEnd: 9.6, type: 10.0, off: 12.4 };

const U = {
  bg: '#09090b', bar: '#0d0d10', surf: '#121215', surf2: '#19191d',
  line: 'rgba(255,255,255,0.075)', text: '#f4f4f5', text2: '#a1a1aa', text3: '#62626a',
  red: '#e5242b', red2: '#ff5140',
};
const CARD = { x: 600, y: 236, w: 720, h: 612 };

// The V mark: two blades, slanted.
function mark(ctx, x, y, s, color = U.red) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(s * 0.34, 0);
  ctx.lineTo(s * 0.62, s * 0.78);
  ctx.lineTo(s * 0.47, s);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(s * 0.66, 0);
  ctx.lineTo(s * 1.0, 0);
  ctx.lineTo(s * 0.56, s);
  ctx.lineTo(s * 0.48, s * 0.84);
  ctx.closePath();
  ctx.globalAlpha *= 0.72;
  ctx.fill();
  ctx.restore();
}

function tracked(ctx, text, x, y, track) {
  let cx = x;
  for (const ch of text) {
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + track;
  }
}

// Spinner angle: full speed, slowing through the stall, stopped at the freeze.
function spin(t) {
  const { stall, freeze } = T_VANTA;
  const D = freeze - stall, v = 5.2;
  if (t <= stall) return t * v;
  const tau = Math.min(t, freeze) - stall;
  return stall * v + v * (tau - (tau * tau) / (2 * D));
}

function chrome(ctx, t, S) {
  ctx.fillStyle = U.bar;
  ctx.fillRect(0, 0, W, 56);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fillRect(0, 56, W, 1);
  for (const x of [30, 52, 74]) {
    ctx.fillStyle = '#2b2b30';
    ctx.beginPath();
    ctx.arc(x, 28, 6.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Tab.
  rrect(ctx, 112, 10, 240, 37, 10);
  ctx.fillStyle = U.surf2;
  ctx.fill();
  ctx.strokeStyle = U.line;
  ctx.lineWidth = 1;
  ctx.stroke();
  const hijacked = t >= T_VANTA.type;
  mark(ctx, 128, 21, 15, hijacked ? '#8f1218' : U.red);
  if (hijacked) {
    ctx.font = 'italic 500 17px "Cormorant Garamond", Georgia, serif';
    ctx.fillStyle = '#e0383c';
    ctx.fillText(UI.notYetTab, 154, 34);
  } else {
    sans(ctx, 14, 500);
    ctx.fillStyle = U.text;
    ctx.fillText(UI.tab, 154, 33);
  }
  ctx.strokeStyle = U.text3;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(330, 24); ctx.lineTo(338, 32);
  ctx.moveTo(338, 24); ctx.lineTo(330, 32);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(374, 28); ctx.lineTo(386, 28);
  ctx.moveTo(380, 22); ctx.lineTo(380, 34);
  ctx.stroke();
  // Address bar.
  rrect(ctx, 640, 11, 640, 35, 10);
  ctx.fillStyle = '#141418';
  ctx.fill();
  ctx.strokeStyle = U.line;
  ctx.stroke();
  ctx.strokeStyle = U.text3;
  ctx.lineWidth = 1.5;
  rrect(ctx, 660, 26, 11, 9, 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(665.5, 26, 3.6, Math.PI, 0);
  ctx.stroke();
  sans(ctx, 14, 400);
  ctx.fillStyle = U.text2;
  ctx.fillText(UI.address, 684, 33);
  for (const dy of [-6, 0, 6]) {
    ctx.fillStyle = U.text3;
    ctx.beginPath();
    ctx.arc(W - 36, 28 + dy, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
}

function icon(ctx, x, y, state, t, doneAt) {
  if (state === 'done') {
    const u = clamp((t - doneAt) / 0.38);
    const s = lerp(0.6, 1, E.outBack(u));
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.fillStyle = U.red;
    ctx.globalAlpha *= clamp(u * 3);
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.fill();
    const c = clamp((t - doneAt - 0.1) / 0.32);
    if (c > 0) {
      const pts = [[-5.5, 0.4], [-1.6, 4.2], [5.8, -4.2]];
      const l1 = Math.hypot(3.9, 3.8), l2 = Math.hypot(7.4, 8.4);
      const L = c * (l1 + l2);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2.3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(...pts[0]);
      if (L <= l1) ctx.lineTo(lerp(pts[0][0], pts[1][0], L / l1), lerp(pts[0][1], pts[1][1], L / l1));
      else {
        ctx.lineTo(...pts[1]);
        const k = (L - l1) / l2;
        ctx.lineTo(lerp(pts[1][0], pts[2][0], k), lerp(pts[1][1], pts[2][1], k));
      }
      ctx.stroke();
    }
    ctx.restore();
    return;
  }
  if (state === 'active') {
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(x, y, 12, 0, Math.PI * 2);
    ctx.stroke();
    const a = spin(t);
    ctx.strokeStyle = U.red;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(x, y, 12, a, a + 1.9);
    ctx.stroke();
    return;
  }
  ctx.strokeStyle = '#2f2f36';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(x, y, 12, 0, Math.PI * 2);
  ctx.stroke();
}

// The last row's label, as someone else edits it.
function hijackedLabel(t) {
  const { freeze, delEnd, type } = T_VANTA;
  const orig = UI.rows[3];
  if (t < freeze) return { text: orig, his: false };
  if (t < type) {
    const n = Math.max(0, orig.length - Math.floor(((t - freeze) / (delEnd - freeze)) * orig.length));
    return { text: orig.slice(0, n), his: false, caret: true };
  }
  const msg = UI.notYet;
  const steps = [0, 0.11, 0.2, 0.27, 0.5, 0.6, 0.68, 0.8];
  let n = 0;
  for (let i = 0; i < steps.length; i++) if (t - type >= steps[i]) n = i + 1;
  return { text: msg.slice(0, n), his: true, caret: true };
}

export function drawVanta(ctx, t, S) {
  const enter = E.out(clamp(t / 1.0));
  const mx = S.mouseN.x, my = S.mouseN.y;
  ctx.fillStyle = U.bg;
  ctx.fillRect(0, 0, W, H);

  // Ambient light, and one Persona stripe across the room.
  let g = ctx.createRadialGradient(240, H + 60, 0, 240, H + 60, 980);
  g.addColorStop(0, `rgba(229,36,43,${0.13 * enter})`);
  g.addColorStop(1, 'rgba(229,36,43,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  g = ctx.createRadialGradient(1720, 80, 0, 1720, 80, 900);
  g.addColorStop(0, `rgba(255,255,255,${0.035 * enter})`);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  if (S.mousePx) {
    g = ctx.createRadialGradient(S.mousePx.x, S.mousePx.y, 0, S.mousePx.x, S.mousePx.y, 420);
    g.addColorStop(0, 'rgba(255,255,255,0.028)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.save();
  ctx.translate(-mx * 14, -my * 8);
  const sw = E.inOut(clamp((t - 0.2) / 1.4));
  ctx.beginPath();
  ctx.moveTo(-200, 930);
  ctx.lineTo(lerp(-200, 2120, sw), lerp(930, 330, sw));
  ctx.lineTo(lerp(-200, 2120, sw), lerp(930, 330, sw) + 150);
  ctx.lineTo(-200, 1080);
  ctx.closePath();
  ctx.fillStyle = 'rgba(229,36,43,0.05)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(229,36,43,0.2)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-200, 930);
  ctx.lineTo(lerp(-200, 2120, sw), lerp(930, 330, sw));
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = enter;
  chrome(ctx, t, S);
  ctx.restore();

  // The card.
  const { x, w, h } = CARD;
  const y = CARD.y + (1 - enter) * 22;
  ctx.save();
  ctx.globalAlpha = enter;
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 90;
  ctx.shadowOffsetY = 34;
  rrect(ctx, x, y, w, h, 24);
  g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#151518');
  g.addColorStop(1, '#0f0f12');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.globalAlpha = enter;
  rrect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 24);
  ctx.strokeStyle = 'rgba(255,255,255,0.085)';
  ctx.lineWidth = 1;
  ctx.stroke();
  g = ctx.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.12)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x + 40, y + 1, w - 80, 1);

  // Wordmark.
  mark(ctx, x + 56, y + 52, 26);
  sans(ctx, 19, 700);
  ctx.fillStyle = U.text;
  tracked(ctx, 'VANTA', x + 94, y + 73, 3.2);

  sans(ctx, 44, 600);
  ctx.fillStyle = U.text;
  ctx.fillText(UI.heading, x + 56, y + 160);
  sans(ctx, 18, 400);
  ctx.fillStyle = U.text2;
  ctx.fillText(UI.sub, x + 56, y + 198);

  // Steps.
  const top0 = y + 246, rowH = 64;
  const { done } = T_VANTA;
  const active = kf(t, [[0, 0], [done[0] + 0.25, 0, 'inOut'], [done[0] + 0.7, 1], [done[1] + 0.25, 1, 'inOut'], [done[1] + 0.7, 2], [done[2] + 0.25, 2, 'inOut'], [done[2] + 0.7, 3]]);
  // The slanted highlight (the Persona note), sliding to the active row.
  const hy = top0 + active * rowH + 7;
  const hl = clamp((t - 0.6) / 0.6);
  ctx.save();
  ctx.globalAlpha *= hl;
  ctx.beginPath();
  ctx.moveTo(x + 40 + 14, hy);
  ctx.lineTo(x + w - 36, hy);
  ctx.lineTo(x + w - 36 - 14, hy + 50);
  ctx.lineTo(x + 40, hy + 50);
  ctx.closePath();
  g = ctx.createLinearGradient(x + 40, 0, x + w - 36, 0);
  g.addColorStop(0, 'rgba(229,36,43,0.16)');
  g.addColorStop(1, 'rgba(229,36,43,0.02)');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + 40 + 14, hy);
  ctx.lineTo(x + 40 + 19, hy);
  ctx.lineTo(x + 45, hy + 50);
  ctx.lineTo(x + 40, hy + 50);
  ctx.closePath();
  ctx.fillStyle = U.red;
  ctx.fill();
  ctx.restore();

  const label = hijackedLabel(t);
  for (let i = 0; i < 4; i++) {
    const rt = 0.45 + i * 0.12;
    const ra = E.out(clamp((t - rt) / 0.6));
    if (ra <= 0) continue;
    const ry = top0 + i * rowH + (1 - ra) * 10;
    const cy = ry + 32;
    const isDone = i < 3 && t >= done[i];
    const isActive = !isDone && (i === 0 || t >= done[i - 1]);
    const state = isDone ? 'done' : isActive ? 'active' : 'pending';
    ctx.save();
    ctx.globalAlpha *= ra;
    icon(ctx, x + 72, cy, state, t, done[i] ?? 0);
    if (i === 3 && label.his) {
      ctx.restore();
      continue;
    }
    sans(ctx, 19, 500);
    ctx.fillStyle = state === 'pending' ? U.text3 : state === 'active' ? U.text : '#cfcfd4';
    const text = i === 3 ? label.text : UI.rows[i];
    ctx.fillText(text, x + 104, cy + 7);
    if (i === 3 && label.caret && t >= T_VANTA.freeze) {
      const cw = ctx.measureText(text).width;
      ctx.fillStyle = U.red;
      ctx.globalAlpha *= 0.5 + 0.5 * Math.cos((t - T_VANTA.freeze) * 7);
      ctx.fillRect(x + 106 + cw, cy - 12, 2, 24);
    }
    if (i === 0 && S.code) {
      sans(ctx, 14, 500);
      const tw = ctx.measureText(S.code).width;
      rrect(ctx, x + w - 56 - tw - 24, cy - 15, tw + 24, 30, 8);
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.fill();
      ctx.strokeStyle = U.line;
      ctx.stroke();
      ctx.fillStyle = '#d4d4d8';
      ctx.fillText(S.code, x + w - 56 - tw - 12, cy + 5);
    }
    if (i < 3) {
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.fillRect(x + 56, ry + rowH, w - 112, 1);
    }
    ctx.restore();
  }

  // Progress.
  const pct = Math.floor(kf(t, [[0.4, 0, 'out'], [done[0], 22, 'out'], [done[1], 48, 'out'], [done[2], 73, 'out'], [6.2, 98], [T_VANTA.stall, 99]]));
  const py = y + 528;
  sans(ctx, 15, 400);
  ctx.fillStyle = U.text3;
  ctx.fillText(UI.progress, x + 56, py);
  sans(ctx, 15, 500);
  ctx.fillStyle = U.text2;
  ctx.textAlign = 'right';
  ctx.fillText(`${pct}%`, x + w - 56, py);
  ctx.textAlign = 'left';
  const bw = w - 112;
  rrect(ctx, x + 56, py + 20, bw, 4, 2);
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  ctx.fill();
  if (pct > 0) {
    const fw = (bw * pct) / 100;
    rrect(ctx, x + 56, py + 20, fw, 4, 2);
    g = ctx.createLinearGradient(x + 56, 0, x + 56 + fw, 0);
    g.addColorStop(0, '#b3161c');
    g.addColorStop(1, U.red2);
    ctx.fillStyle = g;
    ctx.fill();
    if (t < T_VANTA.freeze) {
      const sx = x + 56 + ((t * 0.55) % 1.4) * fw - 0.2 * fw;
      g = ctx.createLinearGradient(sx - 60, 0, sx + 60, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.45)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.save();
      rrect(ctx, x + 56, py + 20, fw, 4, 2);
      ctx.clip();
      ctx.fillStyle = g;
      ctx.fillRect(sx - 60, py + 20, 120, 4);
      ctx.restore();
    }
  }
  ctx.restore();

  sans(ctx, 14, 400);
  ctx.fillStyle = `rgba(113,113,122,${enter})`;
  ctx.textAlign = 'center';
  ctx.fillText(UI.footer, W / 2, 1024);
  ctx.textAlign = 'left';

  // He takes the room: the interface sinks, his words stay lit.
  if (t >= T_VANTA.type - 0.4) {
    ctx.fillStyle = `rgba(3,1,2,${0.55 * E.inOut(clamp((t - T_VANTA.type - 0.6) / 1.8))})`;
    ctx.fillRect(0, 0, W, H);
  }
  if (label.his) {
    const cy = top0 + 3 * rowH + 32;
    ctx.font = 'italic 500 30px "Cormorant Garamond", Georgia, serif';
    ctx.fillStyle = '#e0383c';
    ctx.save();
    ctx.shadowColor = 'rgba(220,20,30,0.7)';
    ctx.shadowBlur = 16;
    ctx.fillText(label.text, x + 104, cy + 9);
    ctx.restore();
    const cw = ctx.measureText(label.text).width;
    ctx.fillStyle = '#e0383c';
    ctx.globalAlpha = 0.5 + 0.5 * Math.cos((t - T_VANTA.type) * 6);
    ctx.fillRect(x + 108 + cw, cy - 14, 2, 28);
    ctx.globalAlpha = 1;
  }
}
