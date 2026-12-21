// Sound for the first run: VANTA setting itself up, his takeover, the letter,
// the question and the title. His voice and the effects are recordings
// (assets/v3/audio); the music is played here, from code. Every line he says is
// also on screen, so muting loses the atmosphere and nothing else.
//
// One engine for the whole flow, so the music carries across VANTA's pages and
// the intro's canvas. Parts of the flow report their own clock:
//   sound.scene('onboarding' | 'off')     what plays between parts
//   sound.track('A' | 'Q' | 'C', t)       every frame of a part
//   sound.event(name)                     things the viewer does
import { T_VANTA } from './vanta.js';
import { T_LETTER } from './letter.js';
import { T_TITLE } from './title.js';
import { greeting } from './script.js';

const KEY = 'vanta.sound';
const V = T_VANTA, L = T_LETTER, C = T_TITLE;

const FILES = [
  'v-notyet', 'v-greet-evening', 'v-greet-morning', 'v-greet-afternoon', 'v-greet-asleep',
  'v-l1', 'v-l2', 'v-l2b', 'v-l3', 'v-l4', 'v-question', 'v-refuse1', 'v-again', 'v-patience',
  'fx-crtoff', 'fx-glitch', 'fx-impact', 'fx-riser', 'fx-thorns', 'fx-bell', 'fx-envelope', 'fx-choir', 'fx-whoosh',
  'loop-static', 'loop-hall', 'loop-drone',
];

const GREET = {
  'You should be asleep.': 'v-greet-asleep',
  'Good morning.': 'v-greet-morning',
  'Good afternoon.': 'v-greet-afternoon',
  'Good evening.': 'v-greet-evening',
};

// One-off sounds, at a moment of each part. Lines start a little before the
// text, by the time the first word takes to begin in its recording.
// A glitch heard for as long as it is seen (the hits in fx.js).
const tear = (gain, rate, dur, offset = 0) => s => s.fx('fx-glitch', gain * 1.3, { rate, dur: dur + 0.08, offset });

const CUES = {
  A: [
    ...V.done.map(at => [at, s => s.synth('tick')]),
    [V.stall, s => s.wow()],
    [V.freeze, s => { s.tapeStop(); tear(1, 1, 0.22)(s); s.synth('thump'); }],
    [V.delEnd + 0.05, tear(0.6, 1.25, 0.16, 0.25)],
    [V.type - 0.3, s => s.say('v-notyet')],
    [V.type + 0.9, tear(0.8, 0.85, 0.26)],
    [V.type + 1.5, tear(0.55, 1.4, 0.18, 0.4)],
    [V.off, s => s.fx('fx-crtoff', 1.3)],
    [L.on, s => s.fx('fx-bell', 0.42)],
    [L.greet[0] - 0.16, s => s.say(GREET[greeting()] || 'v-greet-evening')],
    [L.l1 - 0.24, s => s.say('v-l1')],
    [L.l1Out + 0.05, tear(0.3, 1.5, 0.08, 0.3)],
    // "…should have been" — and "inevitable" lands as the word changes.
    [L.morph - 3.54, s => s.say('v-l2')],
    [L.morph - 0.02, s => { tear(0.5, 0.9, 0.16)(s); s.fx('fx-impact', 0.28, { rate: 0.8 }); }],
    [L.l2b - 0.24, s => s.say('v-l2b')],
    [L.l2bOut + 0.05, tear(0.3, 1.5, 0.07, 0.3)],
    [L.l3 - 0.16, s => s.say('v-l3')],
    [L.l3b - 0.02, tear(0.45, 1.1, 0.2)],
    [L.l3b + 0.1, s => s.fx('fx-thorns', 0.5)],
    [L.l3Out + 0.05, tear(0.3, 1.5, 0.08, 0.3)],
    [L.l4 - 0.08, s => s.say('v-l4')],
    [L.l4 + 1.05, tear(0.3, 1.2, 0.1, 0.5)],
    [L.end - 0.32, s => { tear(0.6, 0.9, 0.3)(s); s.fx('fx-whoosh', 0.3, { rate: 0.75 }); }],
  ],
  Q: [
    [0.36, s => s.say('v-question')],
  ],
  C: [
    // μLearn's mark out of red mist, the push into its "a", the cut to the lens.
    [C.presents, s => { s.synth('mist'); s.fx('fx-whoosh', 0.22, { rate: 0.5 }); }],
    [C.presents + 2.7, s => s.fx('fx-bell', 0.36, { rate: 0.94 })],
    [C.zoom + 0.05, s => s.fx('fx-whoosh', 0.5, { rate: 1.15 })],
    [C.cut - 0.02, s => { tear(0.75, 1.1, 0.3)(s); s.fx('fx-impact', 0.45, { rate: 1.15 }); s.synth('thump'); }],
    [C.open - 3, s => s.fx('fx-riser', 0.62, { offset: 1 })],
    [C.open, s => s.fx('fx-impact', 1)],
    [C.push, s => s.fx('fx-whoosh', 0.55)],
    [C.logo, s => { s.fx('fx-choir', 0.8); s.fx('fx-impact', 0.38, { rate: 0.85 }); }],
    [C.thorns, s => s.fx('fx-thorns', 0.7)],
  ],
};

// VANTA's own music, under setup.
const SETUP = 1.5;

// What keeps playing underneath, at each moment of each part (gain per bed;
// anything left out fades away).
const BEDS = {
  A: t => ({
    setup: t < V.freeze ? SETUP : 0,
    static: t >= V.off - 1.1 && t < V.off ? 0.6 : 0,
    hall: t >= L.on ? 0.75 : 0,
    drone: t >= L.on + 1 ? 0.5 : 0,
    letter: t >= L.l1 - 2 ? 1 : 0,
  }),
  Q: (t, s) => s.accepted ? { hall: 0.3 } : { hall: 0.55, drone: 0.45 },
  C: (t, s) => s.leaving ? {} : t >= C.logo + 1 ? { drone: 0.35, title: 0.75 } : {},
};

// How fast each bed comes in and goes.
const FADE = {
  setup: [2, 1.2], static: [0.7, 0.04], hall: [3, 2], drone: [6, 2.5],
  letter: [7, 3], title: [5, 1.3],
};
const LOOPS = { static: 'loop-static', hall: 'loop-hall', drone: 'loop-drone' };

// The frame's heartbeat (beat() in fx.js), heard: [start, period, level].
// Each period has a beat and a softer one 0.3 s after it.
const clamp01 = x => Math.max(0, Math.min(1, x));
const HEART = {
  A: t => t >= L.l3b && t < L.l4Out + 1.4 ? [[L.l3b, 1.45, clamp01((t - L.l3b) / 0.8) * (1 - clamp01((t - L.l4Out) / 1.4))]] : [],
  Q: (t, s, q) => s.accepted ? [] : [
    [0, 1.45, 0.6],
    // A refusal sets it racing for a moment.
    ...(q && q.react >= 0 && t - q.react < 2.4 ? [[q.react, 0.62, 1 - (t - q.react) / 2.4]] : []),
  ],
  C: (t, s) => s.leaving || t < C.logo + 1.6 ? [] : [[0, 1.45, 0.8 * clamp01((t - C.logo - 1.6) / 1.2)]],
};

class Sound {
  constructor() {
    this.ctx = null;
    this.base = null;
    this.buffers = new Map();
    this.scores = new Map();
    this.beds = new Map();
    this.want = {};
    this.last = {};
    this.listeners = new Set();
    this.voice = null;
    this.voiceEnd = 0;
    this.accepted = false;
    this.leaving = false;
    let stored = null;
    try { stored = localStorage.getItem(KEY); } catch {}
    this.muted = stored === 'off';
  }

  // Start the engine and fetch the recordings. Safe to call more than once.
  init({ base } = {}) {
    if (!this.base && base) this.base = String(base).replace(/\/?$/, '/');
    if (this.ctx || typeof window === 'undefined') return this;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return this;
    const ctx = (this.ctx = new AC({ latencyHint: 'interactive' }));
    const g = v => { const n = ctx.createGain(); n.gain.value = v; return n; };
    this.master = g(this.muted ? 0 : 0.9);
    // When everything lands at once (the title's impact under his voice), squeeze
    // rather than clip.
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -6;
    limit.knee.value = 4;
    limit.ratio.value = 12;
    limit.attack.value = 0.002;
    limit.release.value = 0.2;
    this.master.connect(limit).connect(ctx.destination);
    this.musicBus = g(0.5);
    this.duck = g(1);
    this.musicBus.connect(this.duck).connect(this.master);
    this.fxBus = g(0.8);
    this.fxBus.connect(this.master);
    this.voiceBus = g(1);
    this.voiceBus.connect(this.master);
    // A little of his voice goes into a large, dark room.
    const room = ctx.createConvolver();
    room.buffer = impulse(ctx, 2.6, 3.2);
    this.voiceRoom = g(0.16);
    this.voiceBus.connect(this.voiceRoom).connect(room).connect(this.master);

    // Browsers start sound only after the viewer touches something.
    const unlock = () => { if (ctx.state !== 'running' && !document.hidden) ctx.resume().catch(() => {}); };
    for (const e of ['pointerdown', 'keydown', 'touchstart']) window.addEventListener(e, unlock, { capture: true, passive: true });
    // Hidden windows stop the animation, so stop the sound with it and keep the two together.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) ctx.suspend().catch(() => {});
      else unlock();
    });
    unlock();

    this.load();
    this.render('setup');
    return this;
  }

  async load() {
    const base = this.base;
    if (!base) return;
    await Promise.all(FILES.map(async name => {
      try {
        const res = await fetch(`${base}${name}.mp3`);
        if (!res.ok) return;
        const data = await res.arrayBuffer();
        this.buffers.set(name, await this.ctx.decodeAudioData(data));
        if (name.startsWith('loop-')) this.apply();
      } catch {}
    }));
  }

  // Muting.
  setMuted(m) {
    this.muted = !!m;
    try { localStorage.setItem(KEY, m ? 'off' : 'on'); } catch {}
    if (this.ctx) ramp(this.master.gain, this.muted ? 0 : 0.9, this.ctx.currentTime, 0.12);
    for (const f of this.listeners) f(this.muted);
  }
  subscribe(f) { this.listeners.add(f); return () => this.listeners.delete(f); }

  // Between parts.
  scene(name) {
    if (!this.ctx) return;
    if (name === 'onboarding') {
      this.accepted = this.leaving = false;
      this.last = {};
      this.apply({ setup: SETUP });
    } else {
      this.apply({});
      this.stopVoice(1);
    }
  }

  // Every frame of a part: fire what has come due, and set the beds.
  track(name, t, info) {
    if (!this.ctx) return;
    const prev = this.last[name];
    this.last[name] = t;
    if (name === 'Q' && prev === undefined) this.accepted = false;
    if (name === 'C' && prev === undefined) this.leaving = false;
    // Jumping in (a fresh start, or a seek) fires nothing from before. Nor does
    // a context still waiting for its first click: those would all play at once
    // when it starts.
    if (this.live() && prev !== undefined && t > prev && t - prev < 0.5) {
      for (const [at, run] of CUES[name]) if (at > prev && at <= t) run(this);
      for (const [t0, period, level] of HEART[name](t, this, info)) {
        if (level < 0.02) continue;
        for (const [off, g] of [[0, 1], [0.3, 0.55]]) {
          const at = t0 + off + Math.floor((t - t0 - off) / period) * period;
          if (at > prev && at <= t) this.synth('heart', level * g);
        }
      }
    }
    this.apply(BEDS[name](t, this));
  }

  live() { return this.ctx?.state === 'running'; }

  // Things the viewer does.
  event(name, data) {
    if (!this.ctx) return;
    if (name === 'accept') this.accepted = true;
    if (name === 'leave') { this.leaving = true; this.apply({}); }
    if (!this.live()) return;
    switch (name) {
      case 'step': this.synth('swish'); break;
      case 'click': this.synth('click'); break;
      case 'code-ok': this.synth('chime'); this.fx('fx-envelope', 0.75, { at: 0.25 }); break;
      case 'code-bad': this.synth('nope'); break;
      case 'fidget': if (!this.speaking()) this.say('v-patience'); break;
      case 'refuse':
        this.say(data?.again ? 'v-again' : 'v-refuse1', { at: 0.2 });
        this.fx('fx-impact', 0.22, { rate: 0.7 });
        break;
      case 'accept':
        this.fx('fx-impact', 0.5, { rate: 0.9 });
        this.fx('fx-whoosh', 0.35, { rate: 0.8, at: 0.9 });
        break;
      case 'leave':
        this.fx('fx-whoosh', 0.45, { rate: 0.7 });
        break;
    }
  }

  // Playing.
  buf(name) { return this.buffers.get(name); }

  // dur cuts a sound short, with a quick fade, after that many seconds.
  play(name, bus, { gain = 1, rate = 1, offset = 0, at = 0, dur = 0 } = {}) {
    const b = this.buf(name);
    if (!b || !this.ctx) return null;
    const ctx = this.ctx, when = ctx.currentTime + at;
    const src = ctx.createBufferSource();
    src.buffer = b;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(g).connect(bus);
    src.start(when, Math.min(offset, b.duration - 0.01));
    let end = when + (b.duration - offset) / rate;
    if (dur > 0 && when + dur < end) {
      end = when + dur;
      g.gain.setValueAtTime(gain, end - 0.04);
      g.gain.linearRampToValueAtTime(0, end);
      src.stop(end + 0.01);
    }
    src.onended = () => g.disconnect();
    return { src, g, when, end };
  }

  fx(name, gain = 1, o = {}) { return this.play(name, this.fxBus, { ...o, gain }); }

  say(name, { at = 0 } = {}) {
    this.stopVoice(0.08);
    const v = this.play(name, this.voiceBus, { at });
    if (!v) return;
    this.voice = v;
    this.voiceEnd = v.end;
    // The music steps back while he speaks.
    const d = this.duck.gain;
    d.cancelScheduledValues(this.ctx.currentTime);
    d.setTargetAtTime(0.5, v.when - 0.05, 0.08);
    d.setTargetAtTime(1, v.end + 0.15, 0.5);
  }

  stopVoice(fade) {
    const v = this.voice;
    if (!v || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (v.end > now) {
      ramp(v.g.gain, 0, now, fade);
      v.src.stop(now + fade + 0.02);
    }
    this.voice = null;
  }

  speaking() { return this.ctx && this.ctx.currentTime < this.voiceEnd; }

  // Beds: looping recordings and the music.
  apply(want = this.want) {
    this.want = want;
    for (const name of new Set([...this.beds.keys(), ...Object.keys(want)])) this.bed(name, want[name] || 0);
  }

  bed(name, gain) {
    const ctx = this.ctx;
    const cur = this.beds.get(name);
    const [fin, fout] = FADE[name] || [1, 1];
    const now = ctx.currentTime;
    if (gain <= 0) {
      if (!cur) return;
      this.beds.delete(name);
      ramp(cur.g.gain, 0, now, fout);
      cur.src.stop(now + fout + 0.05);
      return;
    }
    if (cur) {
      if (cur.gain !== gain) { cur.gain = gain; ramp(cur.g.gain, gain, now, fin); }
      return;
    }
    const b = LOOPS[name] ? this.buf(LOOPS[name]) : this.scores.get(name === 'title' ? 'letter' : name);
    if (!b) {
      if (!LOOPS[name]) this.render(name === 'title' ? 'letter' : name);
      return;
    }
    const src = ctx.createBufferSource();
    src.buffer = b;
    src.loop = true;
    const g = ctx.createGain();
    g.gain.value = 0;
    src.connect(g).connect(name === 'static' ? this.fxBus : this.musicBus);
    src.start(now, name === 'hall' || name === 'drone' ? Math.random() * b.duration * 0.5 : 0);
    ramp(g.gain, gain, now, fin);
    this.beds.set(name, { src, g, gain });
  }

  // The setup music falters at the stall…
  wow() {
    const b = this.beds.get('setup');
    if (!b) return;
    try { b.src.playbackRate.setValueCurveAtTime(new Float32Array([1, 0.985, 0.972, 0.99, 1]), this.ctx.currentTime, 1.8); } catch {}
  }

  // …and dies like a tape pulled to a stop when he takes over.
  tapeStop() {
    const b = this.beds.get('setup');
    if (!b) return;
    this.beds.delete('setup');
    const now = this.ctx.currentTime, r = b.src.playbackRate;
    try {
      r.cancelScheduledValues(now);
      r.setValueAtTime(r.value || 1, now);
      r.exponentialRampToValueAtTime(0.04, now + 0.85);
    } catch {}
    b.g.gain.cancelScheduledValues(now);
    b.g.gain.setValueAtTime(b.g.gain.value, now);
    b.g.gain.linearRampToValueAtTime(0, now + 0.95);
    b.src.stop(now + 1);
  }

  // Small sounds made on the spot.
  synth(kind, level = 1) {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime + 0.005;
    const out = ctx.createGain();
    out.connect(this.fxBus);
    const tone = (f, at, dur, peak, type = 'sine') => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type;
      o.frequency.value = f;
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(peak, at + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      o.connect(g).connect(out);
      o.start(at);
      o.stop(at + dur + 0.02);
      return o;
    };
    if (kind === 'tick') {
      const f = 1567.98 * (1 + (Math.random() - 0.5) * 0.004);
      tone(f, now, 0.5, 0.07);
      tone(f * 2.76, now, 0.18, 0.02);
    } else if (kind === 'chime') {
      tone(1318.5, now, 0.7, 0.07);
      tone(1975.5, now + 0.08, 0.9, 0.06);
      tone(3951, now + 0.08, 0.25, 0.012);
    } else if (kind === 'nope') {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 900;
      out.disconnect();
      out.connect(f).connect(this.fxBus);
      tone(196, now, 0.09, 0.12, 'triangle');
      tone(164.8, now + 0.11, 0.14, 0.12, 'triangle');
    } else if (kind === 'thump') {
      const o = tone(70, now, 0.7, 0.5);
      o.frequency.setValueAtTime(70, now);
      o.frequency.exponentialRampToValueAtTime(30, now + 0.5);
    } else if (kind === 'heart') {
      // Felt more than heard: a falling sine for the body, a dull knock on top
      // so small speakers carry it too.
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 260;
      out.disconnect();
      out.gain.value = level;
      out.connect(lp).connect(this.fxBus);
      const body = tone(64, now, 0.34, 0.6);
      body.frequency.setValueAtTime(64, now);
      body.frequency.exponentialRampToValueAtTime(38, now + 0.24);
      const knock = tone(128, now, 0.09, 0.22, 'triangle');
      knock.frequency.setValueAtTime(128, now);
      knock.frequency.exponentialRampToValueAtTime(80, now + 0.08);
    } else if (kind === 'click') {
      const src = ctx.createBufferSource();
      src.buffer = noise(ctx);
      const f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = 'bandpass';
      f.frequency.value = 3800;
      f.Q.value = 2.5;
      g.gain.setValueAtTime(0.05, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.025);
      src.connect(f).connect(g).connect(out);
      src.start(now, Math.random() * 0.5);
      src.stop(now + 0.03);
    } else if (kind === 'mist') {
      // A dark breath of air rising: noise through a slowly opening low-pass.
      const src = ctx.createBufferSource();
      src.buffer = noise(ctx);
      src.loop = true;
      const f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = 'lowpass';
      f.Q.value = 0.7;
      f.frequency.setValueAtTime(180, now);
      f.frequency.exponentialRampToValueAtTime(900, now + 1.8);
      f.frequency.exponentialRampToValueAtTime(260, now + 3.2);
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(0.16 * level, now + 1.4);
      g.gain.linearRampToValueAtTime(0, now + 3.3);
      src.connect(f).connect(g).connect(out);
      src.start(now);
      src.stop(now + 3.4);
    } else if (kind === 'swish') {
      const src = ctx.createBufferSource();
      src.buffer = noise(ctx);
      const f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = 'bandpass';
      f.Q.value = 1.1;
      f.frequency.setValueAtTime(2600, now);
      f.frequency.exponentialRampToValueAtTime(500, now + 0.34);
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(0.09, now + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
      src.connect(f).connect(g).connect(out);
      src.start(now);
      src.stop(now + 0.4);
    }
    setTimeout(() => out.disconnect(), kind === 'mist' ? 4000 : 2000);
  }

  // The music is played once, off the main thread, into loops.
  render(kind) {
    if (!this.ctx || this.scores.has(kind) || this.rendering?.has(kind)) return;
    (this.rendering ??= new Set()).add(kind);
    renderScore(kind, this.ctx).then(buf => {
      this.scores.set(kind, buf);
      this.apply();
    }).catch(() => {}).finally(() => {
      this.rendering.delete(kind);
      // His music is made while setup is quiet, long before the letter needs it.
      if (kind === 'setup') this.render('letter');
    });
  }
}

// One engine per page, even when the dev server reloads this file: a second
// copy would be silent while the first kept playing.
export const sound = (globalThis.__invitationSound ??= new Sound());

/* Helpers */

function ramp(param, to, at, secs) {
  param.cancelScheduledValues(at);
  param.setValueAtTime(param.value, at);
  param.linearRampToValueAtTime(to, at + Math.max(0.01, secs));
}

let noiseBuf = null;
function noise(ctx) {
  if (noiseBuf) return noiseBuf;
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}

// A room: dark, decaying noise.
function impulse(ctx, secs, decay) {
  const len = Math.floor(ctx.sampleRate * secs);
  const b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      lp += (Math.random() * 2 - 1 - lp) * 0.3;
      d[i] = lp * Math.pow(1 - i / len, decay);
    }
  }
  return b;
}

const hz = m => 440 * Math.pow(2, (m - 69) / 12);

// VANTA's own music: calm, glassy, a little too pleasant. Am9, Fmaj9, Cmaj7,
// Gsus2, two bars each, with a soft pluck walking the chords.
function writeSetup(oc, out) {
  const beat = 60 / 84, bar = beat * 4;
  const chords = [
    [33, [57, 64, 67, 71, 72], [69, 72, 76, 79, 83]],
    [29, [53, 60, 64, 67, 69], [65, 69, 72, 76, 79]],
    [36, [48, 55, 59, 64], [67, 71, 72, 76, 79]],
    [31, [55, 62, 67, 69], [67, 69, 74, 79, 81]],
  ];
  const pattern = [0, 2, 1, 3, 2, 4, 3, 1, 0, 2, 1, 3, 4, 3, 2, 1];
  const padLp = oc.createBiquadFilter();
  padLp.type = 'lowpass';
  padLp.frequency.value = 1300;
  padLp.Q.value = 0.4;
  padLp.connect(out);
  const echo = oc.createDelay(1);
  echo.delayTime.value = beat * 0.75;
  const fb = oc.createGain();
  fb.gain.value = 0.32;
  const echoOut = oc.createGain();
  echoOut.gain.value = 0.5;
  echo.connect(fb).connect(echo);
  echo.connect(echoOut).connect(out);
  chords.forEach(([bass, pad, arp], i) => {
    const t0 = i * 2 * bar, t1 = t0 + 2 * bar;
    for (const m of pad) {
      for (const det of [-6, 6]) {
        const o = oc.createOscillator(), g = oc.createGain();
        o.type = 'sawtooth';
        o.frequency.value = hz(m);
        o.detune.value = det;
        g.gain.setValueAtTime(0, t0);
        g.gain.linearRampToValueAtTime(0.022, t0 + 0.9);
        g.gain.setValueAtTime(0.022, t1);
        g.gain.linearRampToValueAtTime(0, t1 + 1.2);
        o.connect(g).connect(padLp);
        o.start(t0);
        o.stop(t1 + 1.3);
      }
    }
    const b = oc.createOscillator(), bg = oc.createGain();
    b.frequency.value = hz(bass + 12);
    bg.gain.setValueAtTime(0, t0);
    bg.gain.linearRampToValueAtTime(0.11, t0 + 0.4);
    bg.gain.setValueAtTime(0.11, t1 - 0.1);
    bg.gain.linearRampToValueAtTime(0, t1 + 0.6);
    b.connect(bg).connect(out);
    b.start(t0);
    b.stop(t1 + 0.7);
    pattern.forEach((p, k) => {
      const at = t0 + k * beat / 2, f = hz(arp[p]);
      const c = oc.createOscillator(), mod = oc.createOscillator(), mg = oc.createGain(), g = oc.createGain(), pan = oc.createStereoPanner();
      c.frequency.value = f;
      mod.frequency.value = f * 2;
      mg.gain.setValueAtTime(f * 1.1, at);
      mg.gain.exponentialRampToValueAtTime(1, at + 0.3);
      mod.connect(mg).connect(c.frequency);
      const peak = k % 4 === 0 ? 0.05 : 0.035;
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(peak, at + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0005, at + 1.1);
      pan.pan.value = k % 2 ? 0.28 : -0.28;
      c.connect(g).connect(pan);
      pan.connect(out);
      pan.connect(echo);
      c.start(at);
      mod.start(at);
      c.stop(at + 1.15);
      mod.stop(at + 1.15);
    });
  });
  return 8 * bar;
}

// His music: an organ in a cold chapel. Dm, B♭, Gm, A, eight seconds each, the
// top voice holding D until the A pulls it down to C♯.
function writeLetter(oc, out) {
  const chords = [[38, [50, 53, 57, 62]], [34, [50, 53, 58, 62]], [31, [50, 55, 58, 62]], [33, [49, 52, 57, 61]]];
  const lp = oc.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 2100;
  lp.connect(out);
  const voice = (m, t0, t1, level, partials) => {
    const f = hz(m);
    const lfo = oc.createOscillator(), depth = oc.createGain();
    lfo.frequency.value = 4.6 + Math.random() * 0.6;
    depth.gain.value = f * 0.0014;
    lfo.connect(depth);
    const g = oc.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(level, t0 + 2.2);
    g.gain.setValueAtTime(level, t1);
    g.gain.linearRampToValueAtTime(0, t1 + 2.6);
    g.connect(lp);
    partials.forEach(([n, a]) => {
      const o = oc.createOscillator(), pg = oc.createGain();
      o.frequency.value = f * n;
      depth.connect(o.frequency);
      pg.gain.value = a;
      o.connect(pg).connect(g);
      o.start(t0);
      o.stop(t1 + 2.7);
    });
    lfo.start(t0);
    lfo.stop(t1 + 2.7);
  };
  const organ = [[1, 1], [2, 0.42], [3, 0.18], [4, 0.09], [6, 0.03]];
  chords.forEach(([root, notes], i) => {
    const t0 = i * 8, t1 = t0 + 8;
    voice(root - 12, t0, t1, 0.07, [[1, 1], [2, 0.3]]);
    voice(root, t0, t1, 0.035, organ);
    for (const m of notes) voice(m, t0, t1, 0.026, organ);
  });
  return 32;
}

const SCORES = {
  setup: { write: writeSetup, tail: 4, gain: 0.9, room: 3, wet: 0.35 },
  letter: { write: writeLetter, tail: 6, gain: 1, room: 5, wet: 0.55 },
};

async function renderScore(kind, ctx) {
  const spec = SCORES[kind];
  const sr = ctx.sampleRate;
  // Lengths are known before rendering: setup is 8 bars at 84 bpm, the letter 32 s.
  const loop = kind === 'setup' ? 8 * 4 * 60 / 84 : 32;
  const len = Math.ceil((loop + spec.tail) * sr);
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const oc = new OAC(2, len, sr);
  const out = oc.createGain();
  out.gain.value = spec.gain;
  const room = oc.createConvolver();
  room.buffer = impulse(oc, spec.room, 2.4);
  const wet = oc.createGain();
  wet.gain.value = spec.wet;
  out.connect(oc.destination);
  out.connect(room).connect(wet).connect(oc.destination);
  spec.write(oc, out);
  const buf = await oc.startRendering();
  // Fold the tail back onto the start, so the loop has no seam.
  const n = Math.floor(loop * sr);
  const res = ctx.createBuffer(2, n, sr);
  for (let c = 0; c < 2; c++) {
    const s = buf.getChannelData(c), d = res.getChannelData(c);
    d.set(s.subarray(0, n));
    for (let i = n; i < s.length; i++) d[(i - n) % n] += s[i];
  }
  return res;
}
