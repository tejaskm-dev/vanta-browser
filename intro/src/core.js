// Shared constants and maths for the intro. Every visual is a pure function of
// time, so any moment can be seeked, paused and screenshotted.

export const W = 1920;
export const H = 1080;

export const C = {
  red: '#d7261e',
  red2: '#b81c17',
  black: '#0b0809',
  white: '#f6f1e7',
  ox: '#5e0a10',
  gold: '#caa25e',
  grey: '#b8b0a3',
};

export const F = {
  // His voice.
  serif: '"Cormorant Garamond", Garamond, Georgia, serif',
  // VANTA's interface.
  sans: '"Geist", system-ui, -apple-system, "Segoe UI", sans-serif',
};

// Ink and light for the letter.
export const INK = {
  bone: '#ece6da',
  red: '#d42a2f',
  glow: 'rgba(200,24,34,0.65)',
};

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, u) => a + (b - a) * u;

export const E = {
  lin: u => u,
  in: u => u * u * u,
  out: u => 1 - Math.pow(1 - u, 3),
  inOut: u => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2),
  outExpo: u => (u >= 1 ? 1 : 1 - Math.pow(2, -10 * u)),
  outBack: u => {
    const c1 = 1.9, c3 = c1 + 1;
    return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
  },
};

// keys: [[time, value, easeForTheSegmentStartingHere], ...]
export function kf(t, keys) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, v0, e] = keys[i];
    const [t1, v1] = keys[i + 1];
    if (t < t1) return lerp(v0, v1, E[e || 'lin']((t - t0) / (t1 - t0)));
  }
  return keys[keys.length - 1][1];
}

// Hand-timed frames: the value for frame n after t0 (24 fps), or null before t0.
export function pick(t, t0, frames, fps = 24) {
  if (t < t0) return null;
  return frames[Math.min(frames.length - 1, Math.floor((t - t0) * fps + 1e-6))];
}

// Hold each drawing for two frames: the limited-animation look.
export const onTwos = t => Math.floor(t * 12 + 1e-6) / 12;
export const frameOf = t => Math.floor(t * 24 + 1e-6);

export function hash(...n) {
  let h = 2166136261 >>> 0;
  for (const x of n) {
    h ^= Math.floor(x) >>> 0;
    h = Math.imul(h, 16777619) >>> 0;
    h ^= h >>> 13;
  }
  return h >>> 0;
}

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeCanvas(w = W, h = H) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}
