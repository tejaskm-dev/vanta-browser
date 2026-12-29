// Tiny synthesized Web Audio feedback for keypad clicks, errors, broken keys, and unlock chimes.
// Zero audio files required; respects mute toggle.
let ctx = null;

function ac() {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    ctx = new AudioCtx();
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function tone(freq, dur, { type = 'triangle', gain = 0.05, delay = 0, slide = null } = {}) {
  const c = ac();
  if (!c) return;
  const t0 = c.currentTime + delay;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(slide, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g);
  g.connect(c.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export const pathSound = {
  press(step = 0) {
    const f = 220 * Math.pow(1.045, Math.min(step, 14));
    tone(f, 0.06, { type: 'triangle', gain: 0.045, slide: f * 0.85 });
  },
  back() {
    tone(185, 0.05, { type: 'sine', gain: 0.035, slide: 130 });
  },
  broken() {
    tone(140, 0.09, { type: 'sawtooth', gain: 0.04, slide: 78 });
    tone(96, 0.12, { type: 'square', gain: 0.025, delay: 0.03, slide: 62 });
  },
  fail() {
    tone(160, 0.14, { type: 'sawtooth', gain: 0.04, slide: 120 });
    tone(120, 0.22, { type: 'sawtooth', gain: 0.04, delay: 0.11, slide: 85 });
  },
  grant() {
    tone(330, 0.22, { type: 'triangle', gain: 0.05, delay: 0 });
    tone(440, 0.26, { type: 'triangle', gain: 0.048, delay: 0.08 });
    tone(554.37, 0.34, { type: 'triangle', gain: 0.05, delay: 0.16 });
    tone(659.25, 0.55, { type: 'sine', gain: 0.045, delay: 0.24 });
  },
  edit() {
    tone(420, 0.035, { type: 'sine', gain: 0.02 });
  },
};
