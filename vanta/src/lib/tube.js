// The takeover on the GPU. From the freeze on, the setup screen is a picture
// (lib/snapshot.js) drawn by one shader that does everything the page's own
// layers and tear filter did, in the same order and amounts: red tint,
// scanlines, vignette, grain, colour blocks, torn bands, colour split, the
// burn, the collapse to a line and a dot, and its halo.
//
// Tear frames are drawn 1.4766 times larger from the top-left corner. That is
// how WebKit showed the original tear filter (its filter buffer is capped at
// 2048 pixels and drawn back without undoing the cap), and it is the zoom
// that made the moment: kept on purpose, and now the same in every browser.
//
// Only a few things still change after the freeze, and they are drawn on top
// of the pictures: the last row's label (deleted, then retyped in his hand)
// with its caret, and the interface sinking under his words.
//   A  the screen at the freeze, label cleared
//   B  the same once the tab is his (taken while a glitch hides the work)
//   C  B sunk to the darkest it gets; mixed in as it darkens
import { T_VANTA as V } from '@intro/vanta.js';
import { LINES } from '@intro/script.js';
import { clamp } from '@intro/core.js';
import { rnd } from './rand.js';
import { snapshot, warmSnapshot } from './snapshot.js';
import { label, blink, effects, SINK_MAX } from './setup-clock.js';

const ZOOM = 3024 / 2048;
const PUSH = 0.4;
const DIM = { 'var(--red)': '#6e0a1c', '#9e0c24': '#4c0714' };

const VERT = `attribute vec2 aPos; void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FRAG = `precision highp float;
uniform sampler2D uBase, uSunk, uLabel, uMap, uBlocks;
uniform vec2 uRes, uCanvas;
uniform float uDpr, uSinkK;
uniform vec4 uLRect;
uniform float uTintA, uScanA, uVigA, uGrainA, uBurn, uBlocksOn, uRad;
uniform vec2 uGrainOff;
uniform float uMapOn, uZoom, uSplit;
uniform vec2 uScale;
uniform float uDot, uHalo;
uniform vec2 uHaloSize;

const vec3 TINT = vec3(1.0, 46.0 / 255.0, 40.0 / 255.0);
const vec3 BURN = vec3(1.0, 248.0 / 255.0, 238.0 / 255.0);

float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec3 page(vec2 s) {
  vec2 uv = s / uRes;
  vec3 c = texture2D(uBase, uv).rgb;
  if (uSinkK > 0.0) c = mix(c, texture2D(uSunk, uv).rgb, uSinkK);
  vec2 lu = (s - uLRect.xy) / uLRect.zw;
  if (lu.x >= 0.0 && lu.y >= 0.0 && lu.x <= 1.0 && lu.y <= 1.0) {
    vec4 l = texture2D(uLabel, lu);
    c = mix(c, l.rgb, l.a);
  }
  return c;
}

// The screen element at s, with its layers: what the tear filter was given.
// The layers sit in their own stacking context, so their blend modes only mix
// them with each other: they are built up as one group (premultiplied), then
// laid over the page.
vec4 screen(vec2 s) {
  if (s.x < 0.0 || s.y < 0.0 || s.x > uRes.x || s.y > uRes.y) return vec4(0.0);
  vec2 q = abs(s - uRes * 0.5) - (uRes * 0.5 - uRad);
  float a = clamp(0.5 - (length(max(q, 0.0)) - uRad) * uDpr, 0.0, 1.0);
  vec4 G = vec4(TINT * uTintA, uTintA);
  float sa = mod(s.y, 3.0) < 1.0 ? 0.14 * uScanA : 0.0;
  G = vec4(0.0, 0.0, 0.0, sa) + G * (1.0 - sa);
  float r = length((s - uRes * 0.5) / (uRes * vec2(0.78, 0.72)));
  float va = 0.85 * clamp((r - 0.42) / 0.58, 0.0, 1.0) * uVigA;
  G = vec4(0.0, 0.0, 0.0, va) + G * (1.0 - va);
  vec3 cb = G.a > 0.0 ? G.rgb / G.a : vec3(0.0);
  float g = hash(floor(s + uGrainOff));
  vec3 ov = mix(2.0 * cb * g, 1.0 - 2.0 * (1.0 - cb) * (1.0 - g), step(0.5, cb));
  vec3 gs = mix(vec3(g), ov, G.a);
  G = vec4(gs * uGrainA, uGrainA) + G * (1.0 - uGrainA);
  if (uBlocksOn > 0.5) {
    vec4 b = texture2D(uBlocks, s / uRes);
    cb = G.a > 0.0 ? G.rgb / G.a : vec3(0.0);
    vec3 bs = mix(b.rgb, abs(cb - b.rgb), G.a);
    G = mix(G, vec4(bs, 1.0), b.a);
  }
  G = vec4(BURN * uBurn, uBurn) + G * (1.0 - uBurn);
  vec3 c = G.rgb + page(s) * (1.0 - G.a);
  return vec4(c, a);
}

// The torn picture at f: each band pushed sideways by the map.
vec4 torn(vec2 f) {
  vec2 s = f;
  if (uMapOn > 0.5) s += (texture2D(uMap, vec2(0.5, f.y / uRes.y)).rg - 0.5) * (${PUSH.toFixed(2)} * uRes.x);
  return screen(s);
}

float erf(float x) {
  float a = 0.147, x2 = x * x;
  return sign(x) * sqrt(1.0 - exp(-x2 * (1.2732395 + a * x2) / (1.0 + a * x2)));
}
float glow(vec2 d, vec2 hb, float sigma) {
  float k = 1.0 / (1.41421356 * sigma);
  return 0.25 * (erf((hb.x - d.x) * k) + erf((hb.x + d.x) * k)) * (erf((hb.y - d.y) * k) + erf((hb.y + d.y) * k));
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uCanvas.y - gl_FragCoord.y) / uDpr;
  vec2 mid = uRes * 0.5;
  vec2 e = mid + (p - mid) / uScale;
  vec3 col = vec3(0.0);
  if (e.x >= 0.0 && e.y >= 0.0 && e.x <= uRes.x && e.y <= uRes.y) {
    vec2 f = e / uZoom;
    vec4 r = torn(f - vec2(uSplit, 0.0));
    vec4 g = torn(f);
    vec4 b = torn(f + vec2(uSplit, 0.0));
    col = vec3(r.r * r.a, g.g * g.a, b.b * b.a) * uDot;
  }
  if (uHalo > 0.0) {
    vec2 d = abs(p - mid), hs = uHaloSize * 0.5;
    float box = step(d.x, hs.x) * step(d.y, hs.y);
    float s2 = glow(d, hs + 34.0, 45.0) * 0.35;
    float s1 = glow(d, hs + 8.0, 12.0) * 0.9;
    vec4 L = vec4(vec3(1.0, 120.0, 110.0) / 255.0 * s2, s2);
    L = vec4(vec3(1.0, 220.0, 210.0) / 255.0 * s1, s1) + L * (1.0 - s1);
    L = vec4(vec3(box), box) + L * (1.0 - box);
    L *= uHalo;
    col = L.rgb + col * (1.0 - L.a);
  }
  gl_FragColor = vec4(col, 1.0);
}`;

const lastRow = root => root.querySelectorAll('.setup-rows .srow')[3];

// The tearing map: a row per three screen lines; red is each band's push.
function bandMap(c, seed, g, rows = 300) {
  c.width = 1;
  c.height = rows;
  const x = c.getContext('2d');
  const img = x.createImageData(1, rows);
  const bands = 6 + Math.floor(rnd(seed, 11) * 36);
  for (let y = 0; y < rows; y++) {
    const band = Math.floor((y / rows) * bands);
    let d = rnd(band, seed) < g * 0.55 ? (rnd(band, seed + 7.1) - 0.5) * 0.32 * g : 0;
    d += (rnd(y, seed + 2) - 0.5) * 0.006 * g;
    img.data[y * 4] = Math.round(clamp(0.5 + d / PUSH) * 255);
    img.data[y * 4 + 1] = 128;
    img.data[y * 4 + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  return c;
}

// Swapped blocks, a cell each on an 18 x 10 grid, in red and cyan.
function blockMap(c, seed, g) {
  c.width = 18;
  c.height = 10;
  const x = c.getContext('2d');
  const img = x.createImageData(18, 10);
  for (let i = 0; i < 180; i++) {
    if (rnd(i, seed * 1.37) >= g * 0.14) continue;
    img.data.set(rnd(i, seed + 13) > 0.5 ? [200, 16, 46, 255] : [25, 211, 216, 255], i * 4);
  }
  x.putImageData(img, 0, 0);
  return c;
}

// The snapshot's copy of the screen, as it will look from the freeze on.
function clearLabel(copy) {
  const l = lastRow(copy)?.children[1];
  if (l) l.textContent = '';
}
function stopped(copy) {
  // The dial and the spinner slow to a stop exactly at the freeze.
  const v = 5.2, a = ((V.stall * v + (v * (V.freeze - V.stall)) / 2) * 180) / Math.PI;
  const ring = copy.querySelector('.setup-art .ring');
  if (ring) ring.style.transform = `rotate(${a}deg)`;
  const mk = lastRow(copy)?.querySelector('.mk.active svg');
  if (mk) mk.style.transform = `rotate(${a}deg)`;
  copy.querySelector('.setup-prog .bar > span')?.classList.add('still');
}
function his(copy) {
  const tab = copy.querySelector('.tab.on');
  tab?.classList.add('his');
  const title = tab?.querySelector('.tab-title');
  if (title) title.textContent = LINES.notYet;
  for (const p of copy.querySelectorAll('.tab.on svg polygon, .setup-art svg polygon')) {
    const to = DIM[p.getAttribute('fill')];
    if (to) p.setAttribute('fill', to);
  }
}
function sunk(copy) {
  for (const el of copy.querySelectorAll('.sink')) el.style.filter = `brightness(${1 - SINK_MAX})`;
}

// The span's font as a canvas font. Some engines refuse a long family list,
// so fall back to the first family alone.
function canvasFont(cs) {
  const x = document.createElement('canvas').getContext('2d');
  const head = `${cs.fontStyle === 'normal' ? '' : cs.fontStyle + ' '}${cs.fontWeight} ${cs.fontSize} `;
  for (const fam of [cs.fontFamily, cs.fontFamily.split(',')[0]]) {
    x.font = '1px x';
    x.font = head + fam;
    if (x.font !== '1px x') return head + fam;
  }
  return head + 'serif';
}

// Where the last row's label sits and how it is drawn. The row's own label is
// swapped for a stand-in, measured, and put back (the same nodes) before
// anything paints.
function measure(shell) {
  const row = lastRow(shell);
  const lab = row?.children[1];
  if (!lab) return null;
  const base = shell.getBoundingClientRect();
  const probe = (cls, text, caretCls) => {
    const keep = [...lab.childNodes], keepCls = lab.className;
    const mark = document.createElement('i');
    mark.style.cssText = 'display:inline-block;width:0;height:0';
    const caret = document.createElement('i');
    caret.className = caretCls;
    lab.className = cls;
    lab.replaceChildren(document.createTextNode(text), mark, caret);
    const s = lab.getBoundingClientRect(), m = mark.getBoundingClientRect(), c = caret.getBoundingClientRect();
    const cs = getComputedStyle(lab), cc = getComputedStyle(caret);
    const sh = /(rgba?\([^)]*\)|#[0-9a-f]+)\s+(-?[\d.]+)px\s+(-?[\d.]+)px\s+([\d.]+)px/i.exec(cs.textShadow || '');
    const out = {
      x: s.left - base.left,
      base: m.top - base.top,
      right: row.getBoundingClientRect().right - base.left,
      font: canvasFont(cs),
      color: cs.color,
      shadow: sh ? { color: sh[1], blur: parseFloat(sh[4]) } : null,
      caret: { gap: c.left - m.left, top: c.top - m.top, w: c.width, h: c.height, color: cc.backgroundColor },
    };
    lab.className = keepCls;
    lab.replaceChildren(...keep);
    return out;
  };
  const pre = probe('srow-l sink', LINES.notYet, 'caret-red');
  const mine = probe('his', LINES.notYet, 'his-caret');
  // One strip that holds either label and its glow.
  const x = Math.min(pre.x, mine.x) - 32, y = Math.min(pre.base, mine.base) - 64;
  return { pre, his: mine, rect: [x, y, Math.max(pre.right, mine.right) - x + 32, 100] };
}

// The screen isn't ready for its picture while it is still sliding in (finite
// animations running) or an image in it hasn't loaded.
const settling = shell => [...shell.querySelectorAll('img')].some(i => !i.complete)
  || document.getAnimations?.().some(a => {
    const el = a.effect?.target;
    const end = a.effect?.getComputedTiming?.().endTime;
    return a.playState === 'running' && el && shell.contains(el) && Number.isFinite(end);
  });

export function createTube(out, shell, { onLive } = {}) {
  if (!out || !shell) return null;
  const gl = out.getContext('webgl', { alpha: false, antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: false });
  if (!gl) return null;

  let prog;
  try {
    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  } catch (err) {
    console.warn('[takeover] shader', err);
    return null;
  }
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(prog, 'aPos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
  const U = {};
  const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const name = gl.getActiveUniform(prog, i).name;
    U[name] = gl.getUniformLocation(prog, name);
  }
  const UNIT = { uBase: 0, uSunk: 1, uLabel: 2, uMap: 3, uBlocks: 4 };
  for (const [k, unit] of Object.entries(UNIT)) gl.uniform1i(U[k], unit);

  const tex = {};
  const make = (key, nearest) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    const f = nearest ? gl.NEAREST : gl.LINEAR;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    tex[key] = t;
  };
  ['A', 'B', 'C', 'label', 'map'].forEach(k => make(k, false));
  make('blocks', true);
  const upload = (key, source) => {
    gl.bindTexture(gl.TEXTURE_2D, tex[key]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  };
  const bind = (unit, key) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex[key]);
  };

  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  const have = { A: false, B: false, C: false };
  const scratch = { map: document.createElement('canvas'), blocks: document.createElement('canvas'), label: document.createElement('canvas') };
  let geo = null, busy = false, dead = false, live = false;
  let mapKey = '', blockKey = '', labelKey = '';
  warmSnapshot(shell);

  // Snapshots, each with the edits up to its own: A [clear, stop], B [+his], C [+sunk].
  const take = async (keys, edits) => {
    busy = true;
    try {
      if (keys[0] === 'A') {
        geo = measure(shell);
        if (!geo) throw new Error('no label row');
      }
      for (let i = 0; i < keys.length; i++) {
        const upto = edits.length - keys.length + 1 + i;
        const c = await snapshot(shell, { scale, edit: copy => edits.slice(0, upto).forEach(f => f(copy)) });
        if (dead) return;
        if (!c.width || !c.height) throw new Error('empty snapshot');
        upload(keys[i], c);
        have[keys[i]] = true;
      }
    } catch (err) {
      console.warn('[takeover] snapshot', keys.join(''), err);
      if (keys[0] === 'A') dead = true; // the page keeps its own layers
    } finally {
      busy = false;
    }
  };

  function drawLabel(t) {
    const lab = label(t);
    const g = lab.his ? geo.his : geo.pre;
    const a = lab.caret ? Math.round(blink(t, lab.his) * 40) / 40 : 0;
    const key = `${lab.text}|${lab.his}|${a}`;
    if (key === labelKey) return;
    labelKey = key;
    const [lx, ly, lw, lh] = geo.rect;
    const c = scratch.label;
    const cw = Math.round(lw * scale), ch = Math.round(lh * scale);
    if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
    const x = c.getContext('2d');
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, cw, ch);
    x.setTransform(scale, 0, 0, scale, -lx * scale, -ly * scale);
    x.font = g.font;
    x.textBaseline = 'alphabetic';
    x.fillStyle = g.color;
    if (g.shadow) {
      x.shadowColor = g.shadow.color;
      x.shadowBlur = g.shadow.blur * scale; // shadows ignore the transform
    }
    x.fillText(lab.text, g.x, g.base);
    x.shadowBlur = 0;
    x.shadowColor = 'transparent';
    if (a > 0) {
      x.globalAlpha = a;
      x.fillStyle = g.caret.color;
      x.fillRect(g.x + x.measureText(lab.text).width + g.caret.gap, g.base + g.caret.top, g.caret.w, g.caret.h);
      x.globalAlpha = 1;
    }
    upload('label', c);
  }

  function render(t) {
    const fx = effects(t);
    const glitch = reduce ? fx.glitch * 0.25 : fx.glitch;
    const W = window.innerWidth, H = window.innerHeight;
    const cw = Math.round(W * scale), ch = Math.round(H * scale);
    if (out.width !== cw || out.height !== ch) { out.width = cw; out.height = ch; }
    gl.viewport(0, 0, cw, ch);

    const split = fx.take * 1.6 + glitch * 16;
    const tearing = glitch > 0.002 || split > 0.05;
    const gq = Math.round(glitch * 40) / 40;
    const mapOn = tearing && gq > 0;
    if (mapOn) {
      const key = `${fx.seed}:${gq}`;
      if (key !== mapKey) { mapKey = key; upload('map', bandMap(scratch.map, fx.seed, gq)); }
    }
    const blocksOn = glitch > 0.08;
    if (blocksOn) {
      const key = `${fx.seed}:${glitch.toFixed(3)}`;
      if (key !== blockKey) { blockKey = key; upload('blocks', blockMap(scratch.blocks, fx.seed, glitch)); }
    }
    drawLabel(t);

    const mine = t >= V.type && have.B;
    bind(0, mine ? 'B' : 'A');
    bind(1, mine && have.C ? 'C' : 'A');
    bind(2, 'label');
    bind(3, 'map');
    bind(4, 'blocks');
    gl.uniform2f(U.uRes, W, H);
    gl.uniform2f(U.uCanvas, cw, ch);
    gl.uniform1f(U.uDpr, cw / W);
    gl.uniform1f(U.uSinkK, mine && have.C ? clamp(fx.sink / SINK_MAX) : 0);
    gl.uniform4f(U.uLRect, ...geo.rect);
    gl.uniform1f(U.uTintA, fx.take * 0.34);
    gl.uniform1f(U.uScanA, fx.take);
    gl.uniform1f(U.uVigA, 0.15 + fx.take * 0.62);
    gl.uniform1f(U.uGrainA, 0.05 + fx.take * 0.1);
    gl.uniform2f(U.uGrainOff, Math.floor(rnd(fx.seed, 3) * 160), Math.floor(rnd(fx.seed, 4) * 160));
    gl.uniform1f(U.uBurn, fx.burn);
    gl.uniform1f(U.uBlocksOn, blocksOn ? 1 : 0);
    gl.uniform1f(U.uRad, fx.take * 22);
    gl.uniform1f(U.uMapOn, mapOn ? 1 : 0);
    gl.uniform1f(U.uZoom, mapOn ? ZOOM : 1);
    gl.uniform1f(U.uSplit, tearing ? split : 0);
    gl.uniform2f(U.uScale, fx.crt < 1 ? fx.sx : 1, fx.crt < 1 ? fx.sy : 1);
    gl.uniform1f(U.uDot, fx.dot);
    gl.uniform1f(U.uHalo, fx.crt < 1 ? (1 - fx.sy) * 0.9 * fx.dot : 0);
    gl.uniform2f(U.uHaloSize, Math.max(fx.sx, 0.004) * W, Math.max(fx.sy * H, 2));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  return {
    // Called every frame with the setup clock. True while the GPU draws.
    frame(t) {
      if (dead) return false;
      if (!busy) {
        if (!have.A && t >= V.freeze - 0.25 && !settling(shell)) take(['A'], [clearLabel, stopped]);
        // B and C together, while the glitch at the end of the deletion hides the work.
        else if (have.A && !have.B && t >= V.delEnd + 0.05) take(['B', 'C'], [clearLabel, stopped, his, sunk]);
      }
      if (!have.A || t < V.freeze) return false;
      render(t);
      if (!live) {
        live = true;
        out.style.display = 'block';
        onLive?.();
      }
      return true;
    },
    destroy() {
      dead = true;
      for (const t of Object.values(tex)) gl.deleteTexture(t);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
    },
  };
}
