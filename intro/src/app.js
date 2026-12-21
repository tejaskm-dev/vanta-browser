// mountIntro(root, options) → { destroy, jump, state }
// Framework-free so VANTA (Tauri + React) can mount it from a component.
import { W, H, clamp, makeCanvas } from './core.js';
import { createPost } from './post.js';
import { loadAll } from './assets.js';
import { drawVanta, T_VANTA } from './vanta.js';
import { drawLetter, T_LETTER } from './letter.js';
import { drawQuestion } from './question.js';
import { drawTitle, T_TITLE, createLogo } from './title.js';
import { fxA, fxQ, fxC } from './fx.js';
import { makeEyes, createEyeLayer } from './eyes.js';
import { makeRoses, createRoseLayer } from './roses.js';
import { createVines, LETTER_ROOTS, TITLE_ROOTS } from './vines.js';
import { LINES, ACCEPT, greeting } from './script.js';
import { drawSentence } from './type.js';
import { sound } from './sound.js';

const A_END = T_LETTER.end;
const SR_LINES = [
  [T_LETTER.l1, LINES.l1],
  [T_LETTER.morph + 3, LINES.l2],
  [T_LETTER.l2b, LINES.l2b],
  [T_LETTER.l3, `${LINES.l3a} ${LINES.l3b}`],
  [T_LETTER.l4, `${LINES.l4a} ${LINES.l4Red} ${LINES.l4b}`],
];

export function mountIntro(root, options = {}) {
  const o = {
    code: '',
    speed: 1,
    assetBase: new URL('../../assets/v3/', import.meta.url),
    onTitle: s => { document.title = s; },
    onAccepted: null,
    onStart: null,
    start: 'A',
    startAt: 0,
    paused: false,
    debug: false,
    logo: 'thorn',
    ...options,
  };
  sound.init({ base: new URL('audio/', o.assetBase) });
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  // DOM.
  const wrap = document.createElement('div');
  Object.assign(wrap.style, { position: 'absolute', inset: '0', background: '#000', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' });
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  out.setAttribute('role', 'img');
  out.setAttribute('aria-label', 'The Invitation');
  Object.assign(out.style, { display: 'block' });
  const input = document.createElement('input');
  Object.assign(input, { type: 'text', autocomplete: 'off', spellcheck: false, maxLength: 40 });
  input.setAttribute('aria-label', 'Your answer');
  Object.assign(input.style, { position: 'absolute', left: '0', top: '0', width: '1px', height: '1px', opacity: '0', border: '0', padding: '0' });
  input.tabIndex = -1;
  const sr = document.createElement('p');
  sr.setAttribute('aria-live', 'polite');
  Object.assign(sr.style, { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' });
  const dbg = document.createElement('div');
  Object.assign(dbg.style, { position: 'absolute', left: '8px', top: '8px', font: '12px ui-monospace, monospace', color: '#9f9', background: 'rgba(0,0,0,.6)', padding: '3px 6px', display: o.debug ? 'block' : 'none', pointerEvents: 'none' });
  wrap.append(out, input, sr, dbg);
  root.append(wrap);

  const scene = makeCanvas(W, H);
  const ctx = scene.getContext('2d');
  const post = createPost(out, scene);

  const fit = () => {
    if (o.at1x) {
      // Review aid: show the frame at native size, scrolled to a region.
      Object.assign(out.style, { width: `${W}px`, height: `${H}px`, position: 'absolute', left: `${-o.at1x[0]}px`, top: `${-o.at1x[1]}px` });
      return;
    }
    const r = wrap.getBoundingClientRect();
    const k = Math.min(r.width / W, r.height / H);
    out.style.width = `${Math.round(W * k)}px`;
    out.style.height = `${Math.round(H * k)}px`;
  };
  const ro = new ResizeObserver(fit);
  ro.observe(wrap);
  fit();

  // State.
  const eyes = makeEyes();
  const eyeLayer = createEyeLayer();
  const roses = makeRoses();
  const roseLayer = createRoseLayer();
  const S = {
    code: o.code,
    greeting: greeting(),
    img: null,
    mouse: null,
    smooth: { x: W / 2, y: H / 2 },
    mouseN: { x: 0, y: 0 },
    mousePx: null,
    fidgetAt: -99,
    vinesL: createVines(LETTER_ROOTS, 5, 125),
    vinesT: createVines(TITLE_ROOTS, 12, 150, 1),
    logo: () => {},
  };
  S.drawWatchers = (c, t, open, opt = {}) => c.drawImage(eyeLayer.draw(eyes, t, open, { mouse: S.mousePx, ...opt }), 0, 0);
  S.drawRoses = (c, t, phase) => {
    const l = roseLayer.draw(roses, t, phase, { mouse: S.mousePx });
    if (l) c.drawImage(l, 0, 0);
  };

  const st = { phase: 'load', t: 0, q: null, c: null, title: '', srAt: -1, logged: false, paused: o.paused };
  const newQ = () => ({ t: 0, answer: '', refusals: 0, react: -1, accept: -1, lastKey: 0, focused: false });
  const newC = () => ({ t: 0, leave: -1 });

  function enter(phase, t = 0) {
    st.phase = phase;
    st.t = phase === 'A' ? t : 0;
    if (phase === 'Q') {
      st.q = newQ();
      st.q.t = t;
      input.value = '';
      input.tabIndex = 0;
      input.focus({ preventScroll: true });
      sr.textContent = LINES.question;
    }
    if (phase === 'C') {
      st.c = newC();
      st.c.t = t;
      input.blur();
      input.tabIndex = -1;
    }
  }

  function retitle(s) {
    if (s !== st.title) {
      st.title = s;
      o.onTitle?.(s);
    }
  }

  // Input.
  const toStage = e => {
    const r = out.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  };
  const onMove = e => { S.mouse = toStage(e); };
  const onLeave = () => { S.mouse = null; };
  // Impatience is noticed, once in a while.
  const fidget = () => {
    if (st.phase === 'A' && st.t > T_VANTA.freeze && st.t - S.fidgetAt > 9 && st.t < T_LETTER.end - 3) {
      S.fidgetAt = st.t;
      sound.event('fidget');
    }
  };
  // The answer lives in a hidden field. While the question is open it keeps the
  // keyboard: a click anywhere, the window coming back, or a stray key returns it.
  const asking = () => st.phase === 'Q' && st.q.accept < 0;
  const reclaim = () => { if (asking() && document.activeElement !== input) input.focus({ preventScroll: true }); };
  const onDown = e => {
    fidget();
    reclaim();
    leave();
  };
  const leave = () => {
    if (st.phase !== 'C' || st.c.t < T_TITLE.ready || st.c.leave >= 0) return;
    st.c.leave = st.c.t;
    sound.event('leave');
  };
  // A press on the stage would otherwise move focus to the page and take it from the field.
  const onMouseDown = e => { if (asking()) e.preventDefault(); };
  const onKey = e => {
    fidget();
    if (asking() && document.activeElement !== input && !e.metaKey && !e.ctrlKey && !e.altKey && !e.isComposing) {
      // Focus went elsewhere (the title bar, another window): take the key here.
      const k = e.key;
      if (k.length === 1 || k === 'Backspace') {
        e.preventDefault();
        input.focus({ preventScroll: true });
        input.value = k === 'Backspace' ? input.value.slice(0, -1) : (input.value + k).slice(0, input.maxLength);
        onInput();
        return;
      }
    }
    if (st.phase === 'Q' && e.key === 'Enter') submit();
    if (e.key === 'Enter') leave();
  };
  const onInput = () => {
    if (!asking()) return;
    st.q.answer = input.value;
    st.q.lastKey = st.q.t;
  };
  wrap.addEventListener('pointermove', onMove);
  wrap.addEventListener('pointerleave', onLeave);
  wrap.addEventListener('pointerdown', onDown);
  wrap.addEventListener('mousedown', onMouseDown);
  wrap.addEventListener('click', reclaim);
  window.addEventListener('keydown', onKey);
  window.addEventListener('focus', reclaim);
  input.addEventListener('input', onInput);

  function submit() {
    const q = st.q;
    if (q.accept >= 0) return;
    const answer = q.answer.trim();
    if (!answer) return;
    const reacting = q.react >= 0 && q.t - q.react < 2.6;
    if (ACCEPT.test(answer)) {
      q.accept = q.t;
      sound.event('accept');
      input.blur();
      const detail = { code: o.code, answer };
      wrap.dispatchEvent(new CustomEvent('vanta:intro-accepted', { bubbles: true, detail }));
      o.onAccepted?.(detail);
    } else {
      if (reacting) return;
      q.refusals += 1;
      q.react = q.t;
      q.lastAnswer = answer;
      q.reply = q.refusals > 1 ? LINES.refuseN : LINES.refuse1;
      sound.event('refuse', { again: q.refusals > 1 });
      q.answer = '';
      input.value = '';
      sr.textContent = q.reply;
    }
  }

  // Frame.
  let raf = 0, last = 0, alive = true;
  const perf = { draw: 0, post: 0, fps: 0 };
  function frame(now) {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    if (st.phase === 'load') return;

    // Smoothed cursor.
    const k = 1 - Math.exp(-dt * 7);
    if (S.mouse) {
      S.smooth.x += (S.mouse.x - S.smooth.x) * k;
      S.smooth.y += (S.mouse.y - S.smooth.y) * k;
    }
    S.mousePx = S.mouse ? { x: S.smooth.x, y: S.smooth.y } : null;
    S.mouseN = { x: clamp((S.smooth.x / W - 0.5) * 2, -1, 1), y: clamp((S.smooth.y / H - 0.5) * 2, -1, 1) };

    const step = st.paused ? 0 : dt * o.speed;
    const p0 = performance.now();
    let fx;
    if (st.phase === 'A') {
      st.t += step;
      const t = st.t;
      if (t < T_VANTA.off + 0.7) drawVanta(ctx, t, S);
      else drawLetter(ctx, t, S);
      drawFidget(t);
      fx = fxA(t);
      sound.track('A', t);
      retitle(t < T_VANTA.type ? 'VANTA' : t < T_LETTER.on ? LINES.notYet : S.greeting);
      for (const [at, line] of SR_LINES) if (t >= at && st.srAt < at) { st.srAt = at; sr.textContent = line; }
      if (t >= T_LETTER.l2b && !st.logged) {
        st.logged = true;
        console.log('%cHow fascinating.', 'color:#d42a2f;font:italic 22px "Cormorant Garamond", Georgia, serif');
      }
      if (t >= A_END) enter('Q');
    } else if (st.phase === 'Q') {
      const q = st.q;
      q.t += step;
      q.focused = document.activeElement === input;
      drawQuestion(ctx, q, S);
      fx = fxQ(q);
      sound.track('Q', q.t, q);
      retitle(LINES.question);
      if (q.accept >= 0 && q.t - q.accept > 1.7) enter('C');
    } else if (st.phase === 'C') {
      const c = st.c;
      c.t += step;
      drawTitle(ctx, c, S);
      fx = fxC(c.t, c.leave >= 0 ? c.t - c.leave : -1);
      sound.track('C', c.t);
      retitle('The Invitation');
      if (c.leave >= 0 && c.t - c.leave > 1.4) {
        st.phase = 'end';
        const detail = { code: o.code };
        wrap.dispatchEvent(new CustomEvent('vanta:intro-start', { bubbles: true, detail }));
        o.onStart?.(detail);
      }
    } else {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
      fx = fxC(0);
    }

    if (reduce) {
      fx.glitch *= 0.25;
      fx.roll = 0;
      fx.flash *= 0.3;
      fx.pulse = (fx.pulse || 0) * 0.3;
    }
    const lt = st.phase === 'A' ? st.t : st.phase === 'Q' ? st.q.t : st.c ? st.c.t : 0;
    fx.time = lt;
    fx.seed = (Math.floor(lt * 12) % 97) + 1.37;
    const p1 = performance.now();
    post.render(fx);
    if (o.debug) {
      const p2 = performance.now();
      perf.draw = perf.draw * 0.9 + (p1 - p0) * 0.1;
      perf.post = perf.post * 0.9 + (p2 - p1) * 0.1;
      perf.fps = perf.fps * 0.9 + (dt ? 1 / dt : 0) * 0.1;
      dbg.textContent = `${st.phase} ${lt.toFixed(2)}s  draw ${perf.draw.toFixed(1)}ms  post ${perf.post.toFixed(1)}ms  ${perf.fps.toFixed(0)}fps`;
    }
  }

  function drawFidget(t) {
    const d = t - S.fidgetAt;
    if (d < 0 || d > 4) return;
    drawSentence(ctx, LINES.fidget, t, { t0: S.fidgetAt, out: S.fidgetAt + 2.2, cy: 946, size: 34, style: 'italic', red: [0, LINES.fidget.length - 1], stagger: 0.05, dur: 0.9 });
  }

  raf = requestAnimationFrame(frame);
  loadAll(o.assetBase, o.logo).then(img => {
    S.img = img;
    S.logo = createLogo(img.logo, o.logo);
    enter(o.start, o.startAt);
  }).catch(err => console.error('[intro]', err));

  return {
    destroy() {
      alive = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('focus', reclaim);
      post.destroy();
      wrap.remove();
    },
    jump(phase, t = 0) { enter(phase, t); },
    pause(p = true) { st.paused = p; },
    // Review aid: a full-resolution crop of the current frame (before post effects).
    crop(x = 0, y = 0, w = W, h = H, scale = 1) {
      const c = makeCanvas(Math.round(w * scale), Math.round(h * scale));
      c.getContext('2d').drawImage(scene, x, y, w, h, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.9);
    },
    get state() { return { phase: st.phase, t: st.phase === 'A' ? st.t : st.phase === 'Q' ? st.q.t : st.c?.t ?? 0 }; },
  };
}
