// The last setup step's script, shared by the page (pages/StepSetup.jsx) and the
// takeover that draws it on the GPU (lib/tube.js), so both show the same thing.
import { T_VANTA as V } from '@intro/vanta.js';
import { LINES } from '@intro/script.js';
import { clamp, E, kf, lerp } from '@intro/core.js';
import { hits } from '@intro/fx.js';

export const LAST_ROW = 'Opening VANTA';

// The last row's label: deleted by someone else at the freeze, then retyped.
export function label(t, orig = LAST_ROW) {
  if (t < V.freeze) return { text: orig, his: false };
  if (t < V.type) {
    const k = Math.max(0, orig.length - Math.floor(((t - V.freeze) / (V.delEnd - V.freeze)) * orig.length));
    return { text: orig.slice(0, k), his: false, caret: true };
  }
  const steps = [0, 0.11, 0.2, 0.27, 0.5, 0.6, 0.68, 0.8];
  let k = 0;
  for (let i = 0; i < steps.length; i++) if (t - V.type >= steps[i]) k = i + 1;
  return { text: LINES.notYet.slice(0, k), his: true, caret: true };
}

export const blink = (t, his) => 0.5 + 0.5 * Math.cos((t - (his ? V.type : V.freeze)) * (his ? 6 : 7));

// How far the interface has sunk under his words (0..0.55).
export const sinkAt = t => (t >= V.type - 0.4 ? 0.55 * E.inOut(clamp((t - V.type - 0.6) / 1.8)) : 0);
export const SINK_MAX = 0.55;

// What he does to the screen, moment by moment (lib/tube.js draws it).

export const HANDOFF = V.off + 0.7;
const HITS = [[V.freeze, 0.07, 0.22], [V.delEnd + 0.05, 0.05, 0.16], [V.type + 0.9, 0.08, 0.26], [V.type + 1.5, 0.05, 0.18]];

export function effects(t) {
  const take = E.inOut(clamp((t - V.freeze) / 3.2));
  let glitch = hits(t, HITS);
  if (t > V.off - 1.1) glitch = Math.max(glitch, kf(t, [[V.off - 1.1, 0.06, 'in'], [V.off, 0.8]]));
  const crt = t < V.off ? 1 : 1 - clamp((t - V.off) / 0.62);
  const sy = crt > 0.55 ? lerp(0.0025, 1, ((crt - 0.55) / 0.45) ** 2.2) : 0.0025;
  const sx = crt > 0.55 ? 1 : crt > 0.12 ? lerp(0.003, 1, ((crt - 0.12) / 0.43) ** 2) : 0.003;
  return {
    take, glitch, crt, sx, sy, sink: sinkAt(t),
    dot: crt > 0.12 ? 1 : crt / 0.12,
    burn: clamp((1 - sy) * 1.15),
    split: take * 1.6 + glitch * 16,
    seed: Math.floor(t * 12),
  };
}
