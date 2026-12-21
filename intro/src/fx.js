// Post-effect envelopes per act. Pure functions of local time.
// Restraint: the picture is clean until he touches it. Glitches are reserved
// for his hand: the takeover, the wrong word, a refusal, the acceptance.
import { clamp, kf, E } from './core.js';
import { T_VANTA } from './vanta.js';
import { T_LETTER, WATCHED } from './letter.js';
import { T_TITLE } from './title.js';

// [start, duration, amplitude]
export function hits(t, list) {
  let g = 0;
  for (const [s, d, a] of list) {
    if (t >= s && t < s + d) g = Math.max(g, a * (1 - ((t - s) / d) * 0.4));
  }
  return g;
}

const crtOff = (t, start, dur = 0.62) => (t < start ? 1 : 1 - clamp((t - start) / dur));

// A heartbeat: lub, then a softer dub. 0..1.
export function beat(t, period = 1.45) {
  const ph = ((t % period) + period) % period;
  return Math.exp(-((ph / 0.09) ** 2)) + 0.6 * Math.exp(-(((ph - 0.3) / 0.09) ** 2));
}

const V = T_VANTA, L = T_LETTER;
const HITS_V = [[V.freeze, 0.07, 0.22], [V.delEnd + 0.05, 0.05, 0.16], [V.type + 0.9, 0.08, 0.26], [V.type + 1.5, 0.05, 0.18]];
// His touches in the letter: the roses waking, each line torn away as it
// goes, the wrong word, and "my undivided attention".
const HITS_L = [
  [WATCHED + 0.05, 0.07, 0.12],
  [L.l1Out + 0.05, 0.05, 0.08],
  [L.morph + 0.02, 0.1, 0.16], [L.morph + 0.3, 0.06, 0.1],
  [L.l2bOut + 0.05, 0.05, 0.07],
  [L.l3b - 0.02, 0.09, 0.2], [L.l3b + 0.16, 0.05, 0.1],
  [L.l3Out + 0.05, 0.05, 0.08],
  [L.l4 + 1.05, 0.06, 0.1],
  [L.end - 0.32, 0.12, 0.3], [L.end - 0.12, 0.08, 0.18],
];

export function fxA(t) {
  if (t < V.off + 0.7) {
    // VANTA: crisp glass until he takes the screen, then the tube shows through.
    const take = E.inOut(clamp((t - V.freeze) / 3.2));
    let glitch = hits(t, HITS_V);
    if (t > V.off - 1.1) glitch = Math.max(glitch, kf(t, [[V.off - 1.1, 0.06, 'in'], [V.off, 0.8]]));
    return {
      glitch,
      split: take * 1.6,
      scan: take * 0.11,
      grain: 0.02 + take * 0.04,
      curve: take * 0.42,
      crt: crtOff(t, V.off),
      flash: 0,
      vig: 0.15 + take * 0.62,
      bloom: 0.3,
      roll: t > V.off - 0.6 ? ((t * 0.37) % 1) * glitch * 0.1 : 0,
      tint: take * 0.32,
    };
  }
  // The letter: an old tube, warm and steady. From "my undivided attention"
  // on, the picture beats with his pulse.
  const on = clamp((t - L.on) / 0.38);
  const hb = beat(t - L.l3b) * kf(t, [[L.l3b, 0, 'inOut'], [L.l3b + 0.8, 1], [L.l4Out, 1, 'inOut'], [L.l4Out + 1.4, 0]]);
  return {
    glitch: hits(t, HITS_L),
    split: 0.6 + hb * 0.9,
    scan: 0.07,
    grain: 0.045,
    curve: 0.32,
    crt: t < L.on ? 0 : 0.55 + 0.45 * E.out(on),
    flash: 0,
    vig: 0.85 + hb * 0.1,
    bloom: 0.62 + hb * 0.2,
    roll: 0,
    tint: 0,
    pulse: hb,
  };
}

export function fxQ(q) {
  let glitch = 0;
  if (q.react >= 0) glitch = hits(q.t - q.react, [[0, 0.14, 0.34], [0.3, 0.05, 0.14]]);
  let crt = 1;
  if (q.t < 0.38) crt = 0.55 + 0.45 * E.out(q.t / 0.38);
  if (q.accept >= 0) {
    const a = q.t - q.accept;
    glitch = Math.max(glitch, hits(a, [[0.8, 0.14, 0.5]]));
    crt = crtOff(a, 0.98);
  }
  // The question waits with a slow pulse; a refusal makes it jump.
  const pulse = beat(q.t) * 0.45 + (q.react >= 0 ? beat(q.t - q.react, 0.62) * (1 - clamp((q.t - q.react) / 2.4)) : 0);
  return { glitch, split: 0.6 + pulse * 0.6, scan: 0.07, grain: 0.045, curve: 0.32, crt, flash: 0, vig: 0.85, bloom: 0.62, roll: 0, tint: 0, pulse };
}

// The title: clean film. No tube, no tearing; just grain and light, and the
// logotype's heartbeat felt in the whole frame.
export function fxC(t, leave = -1) {
  const TT = T_TITLE;
  const hb = beat(t) * clamp((t - TT.logo - 1.6) / 1.2);
  // The iris catching light as it opens, and as it shuts.
  const open = t > TT.open ? Math.exp(-(t - TT.open) * 3.2) * clamp((t - TT.open) / 0.06) : 0;
  const shut = leave >= 0 ? Math.exp(-(((leave - 0.92) / 0.12) ** 2)) : 0;
  // The cut from μLearn's "a" to the lens.
  const cut = hits(t, [[TT.cut - 0.12, 0.1, 0.12], [TT.cut, 0.16, 0.28], [TT.cut + 0.3, 0.12, 0.16]]);
  return {
    glitch: Math.max(shut * 0.18, cut),
    split: 0.45 + hb * 0.7 + open * 2.4 + cut * 4,
    scan: 0, grain: 0.04, curve: 0, crt: 1,
    flash: open * 0.08,
    vig: 0.45 + hb * 0.08,
    bloom: 0.85 + hb * 0.25 + open * 0.8,
    roll: 0, tint: 0,
    pulse: hb * 0.8 + open * 1.4 + shut * 1.6,
  };
}
