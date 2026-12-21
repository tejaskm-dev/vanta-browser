// Post-effect envelopes per act. Pure functions of local time.
import { clamp, kf, E } from './core.js';
import { T_VANTA } from './vanta.js';
import { T_LETTER } from './letter.js';

// [start, duration, amplitude]
const HITS_A = [
  [5.6, 0.09, 0.35], [6.4, 0.08, 0.22], [6.9, 0.13, 0.55], [7.25, 0.06, 0.3],
  [8.12, 0.1, 0.7], [8.45, 0.05, 0.4], [9.0, 0.08, 0.4], [9.35, 0.1, 0.6],
  [12.6, 0.18, 0.55],
  [T_LETTER.l1Out, 0.14, 0.5],
  [T_LETTER.l2 + 3.25, 0.06, 0.35],
  [T_LETTER.l2bOut + 0.2, 0.1, 0.45],
  [T_LETTER.l3b - 0.1, 0.12, 0.6], [T_LETTER.l3Out, 0.2, 0.85],
  [T_LETTER.l4, 0.08, 0.3], [T_LETTER.l4Out + 0.3, 0.12, 0.5],
];

export function hits(t, list) {
  let g = 0;
  for (const [s, d, a] of list) {
    if (t >= s && t < s + d) g = Math.max(g, a * (1 - ((t - s) / d) * 0.4));
  }
  return g;
}

function crtOff(t, start, dur = 0.6) {
  if (t < start) return 1;
  return 1 - clamp((t - start) / dur);
}
function crtOn(t, start, dur = 0.32) {
  if (t < start) return 0;
  return clamp((t - start) / dur);
}

export function fxA(t) {
  const take = clamp((t - 7.3) / 2.6);
  let glitch = hits(t, HITS_A);
  // He leans on the signal until it gives.
  if (t > 9.55 && t < T_VANTA.off + 0.1) glitch = Math.max(glitch, kf(t, [[9.55, 0.15], [T_VANTA.off, 1, 'in']]));
  let crt = 1;
  if (t < 0.32) crt = 0.55 + 0.45 * E.out(t / 0.32);
  if (t >= T_VANTA.off && t < T_LETTER.on) crt = crtOff(t, T_VANTA.off, 0.62);
  if (t >= T_LETTER.on) crt = 0.55 + 0.45 * E.out(crtOn(t, T_LETTER.on, 0.3));
  const letter = t >= T_LETTER.on;
  return {
    glitch,
    split: letter ? 1.5 : take * 3,
    scan: letter ? 0.16 : 0.03 + take * 0.13,
    grain: letter ? 0.075 : 0.03 + take * 0.05,
    curve: letter ? 0.55 : take * 0.55,
    crt,
    flash: t >= T_LETTER.l3b - 0.1 && t < T_LETTER.l3b ? 0.25 : 0,
    vig: letter ? 0.9 : 0.25 + take * 0.6,
    bloom: letter ? 0.7 : 0.35,
    roll: t > 9.8 && t < T_VANTA.off + 0.5 ? (t * 0.37) % 1 * glitch * 0.15 : 0,
    tint: letter ? 0 : take * 0.55,
  };
}

export function fxQ(q) {
  let glitch = 0;
  if (q.react >= 0) glitch = hits(q.t - q.react, [[0, 0.22, 0.85], [0.4, 0.06, 0.4]]);
  let crt = 1;
  if (q.t < 0.3) crt = 0.55 + 0.45 * E.out(q.t / 0.3);
  if (q.accept >= 0) {
    const a = q.t - q.accept;
    glitch = Math.max(glitch, hits(a, [[0.75, 0.22, 1]]));
    crt = crtOff(a, 0.95, 0.6);
  }
  return { glitch, split: 1.5, scan: 0.16, grain: 0.075, curve: 0.55, crt, flash: 0, vig: 0.9, bloom: 0.7, roll: 0, tint: 0 };
}

// The film: clean glass, grain, bloom. One impact when the title lands.
export function fxC(t, T) {
  const glitch = hits(t, [[T.impact, 0.1, 0.55], [T.impact + 0.16, 0.05, 0.25]]);
  const flash = t >= T.impact && t < T.impact + 0.5 ? 0.5 * (1 - (t - T.impact) / 0.5) ** 2 : 0;
  const crt = T.leave >= 0 ? crtOff(t, T.leave + 0.6, 0.6) : 1;
  return { glitch, split: 0.8 + glitch * 6, scan: 0.025, grain: 0.06, curve: 0, crt, flash, vig: 0.6, bloom: 0.9, roll: 0, tint: 0 };
}
