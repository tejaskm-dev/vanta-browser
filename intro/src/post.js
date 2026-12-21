// WebGL post-process: the scene canvas goes in, a CRT comes out.
// Glitch (band tearing, block corruption, RGB split), scanlines, curvature,
// grain, bloom, flash, and the CRT power-off / power-on collapse.
// Falls back to a plain 2D copy when WebGL is missing.

const VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG = `
precision highp float;
uniform sampler2D uTex;
uniform vec2 uRes;
uniform float uTime;
uniform float uSeed;
uniform float uGlitch;
uniform float uSplit;
uniform float uScan;
uniform float uGrain;
uniform float uCurve;
uniform float uCrt;
uniform float uFlash;
uniform float uVig;
uniform float uBloom;
uniform float uRoll;
uniform float uTint;
uniform float uPulse;
varying vec2 vUv;

float h1(float n) { return fract(sin(n * 91.3458) * 47453.5453); }
float h2(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

vec2 bend(vec2 uv) {
  uv = uv * 2.0 - 1.0;
  vec2 off = abs(uv.yx) / vec2(5.5, 4.5);
  uv = uv + uv * off * off * uCurve;
  return uv * 0.5 + 0.5;
}

vec3 tap(vec2 uv) {
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return vec3(0.0);
  return texture2D(uTex, vec2(uv.x, 1.0 - uv.y)).rgb;
}

void main() {
  vec2 uv = bend(vUv);
  vec2 px = 1.0 / uRes;

  // CRT collapse. uCrt: 1 on, 0 off. 1..0.55 squash to a line, 0.55..0.12 line to dot, below that the dot dies.
  float sy = 1.0;
  float sx = 1.0;
  float dotFade = 1.0;
  if (uCrt < 0.999) {
    float c = uCrt;
    sy = c > 0.55 ? mix(0.0025, 1.0, pow((c - 0.55) / 0.45, 2.2)) : 0.0025;
    sx = c > 0.55 ? 1.0 : (c > 0.12 ? mix(0.003, 1.0, pow((c - 0.12) / 0.43, 2.0)) : 0.003);
    dotFade = c > 0.12 ? 1.0 : c / 0.12;
  }
  vec2 cuv = (uv - 0.5) / vec2(sx, sy) + 0.5;
  vec2 pc = cuv - 0.5;
  cuv = 0.5 + pc * (1.0 - uPulse * 0.011);
  vec2 fringe = pc * uPulse * 0.0065;

  // Glitch: torn horizontal bands, fine line jitter, swapped blocks, a vertical roll.
  float g = uGlitch;
  float bands = mix(6.0, 42.0, h1(uSeed));
  float band = floor(cuv.y * bands);
  float on = step(0.001, g);
  float bandHit = step(h2(vec2(band, uSeed)), g * 0.55) * on;
  cuv.x += bandHit * (h2(vec2(band, uSeed + 7.1)) - 0.5) * 0.32 * g;
  cuv.x += (h2(vec2(floor(cuv.y * uRes.y / 3.0), uSeed + 2.0)) - 0.5) * 0.006 * g;
  vec2 blk = floor(cuv * vec2(18.0, 10.0));
  float blkHit = step(h2(blk + uSeed * 1.37), g * 0.14) * on;
  cuv = mix(cuv, fract(cuv + vec2(h2(blk + uSeed + 4.0), h2(blk + uSeed + 9.0)) * 0.21), blkHit);
  cuv.y = fract(cuv.y + uRoll);

  float split = (uSplit + g * 16.0 + bandHit * 22.0 * g) * px.x;
  vec3 col;
  col.r = tap(cuv + vec2(split, 0.0) + fringe).r;
  col.g = tap(cuv).g;
  col.b = tap(cuv - vec2(split, 0.0) - fringe).b;
  col = mix(col, col.gbr * vec3(1.4, 0.2, 0.2), blkHit * step(0.5, h2(blk + uSeed + 13.0)));

  // Bloom-lite: bright neighbours bleed.
  if (uBloom > 0.0) {
    vec3 b = vec3(0.0);
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.785398;
      vec2 o = vec2(cos(a), sin(a));
      b += max(tap(cuv + o * px * 5.0) - 0.55, 0.0);
      b += max(tap(cuv + o * px * 13.0) - 0.55, 0.0) * 0.6;
    }
    col += b * uBloom * 0.16;
  }

  // Collapse region and its burn.
  float inside = step(abs(uv.y - 0.5), sy * 0.5) * step(abs(uv.x - 0.5), sx * 0.5);
  float burn = clamp((1.0 - sy) * 1.15, 0.0, 1.0);
  col = mix(col, vec3(1.0, 0.97, 0.93), burn) * inside;
  if (uCrt < 0.999) {
    vec2 d = max(abs(uv - 0.5) - vec2(sx, sy) * 0.5, 0.0);
    d.x *= uRes.x / uRes.y;
    float halo = exp(-length(d) * 70.0) * (1.0 - sy) * 0.9;
    col += vec3(1.0, 0.86, 0.82) * halo;
    col *= dotFade;
  }

  // Scanlines + aperture.
  float line = 0.5 + 0.5 * sin(uv.y * uRes.y * 2.0944);
  col *= 1.0 - uScan * line;
  col *= 1.0 - uScan * 0.35 * (0.5 + 0.5 * sin(uv.x * uRes.x * 2.0944));

  // Grain.
  col += (h2(uv * uRes + fract(uTime * 7.31) * 113.0) - 0.5) * uGrain;

  // Red-shift of the whole frame (used when he takes over).
  col = mix(col, vec3(dot(col, vec3(0.5, 0.35, 0.15)) * 1.25, col.g * 0.45, col.b * 0.4), uTint);

  // Vignette and bezel.
  float v = smoothstep(1.25, 0.3, length((vUv - 0.5) * vec2(1.0, 0.82)) * 1.55);
  col *= mix(1.0, v, uVig);
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) col = vec3(0.0);

  col = mix(col, vec3(1.0, 0.98, 0.95), uFlash);
  gl_FragColor = vec4(col, 1.0);
}`;

export function createPost(canvas, source) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: true });
  if (!gl) return fallback(canvas, source);

  const sh = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  let prog;
  try {
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  } catch (err) {
    console.warn('[intro] WebGL post disabled:', err);
    return fallback(canvas, source);
  }
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'aPos');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const names = ['uRes', 'uTime', 'uSeed', 'uGlitch', 'uSplit', 'uScan', 'uGrain', 'uCurve', 'uCrt', 'uFlash', 'uVig', 'uBloom', 'uRoll', 'uTint', 'uPulse'];
  const u = Object.fromEntries(names.map(n => [n, gl.getUniformLocation(prog, n)]));

  return {
    webgl: true,
    render(fx) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
      gl.uniform2f(u.uRes, canvas.width, canvas.height);
      gl.uniform1f(u.uTime, fx.time);
      gl.uniform1f(u.uSeed, fx.seed);
      gl.uniform1f(u.uGlitch, fx.glitch);
      gl.uniform1f(u.uSplit, fx.split);
      gl.uniform1f(u.uScan, fx.scan);
      gl.uniform1f(u.uGrain, fx.grain);
      gl.uniform1f(u.uCurve, fx.curve);
      gl.uniform1f(u.uCrt, fx.crt);
      gl.uniform1f(u.uFlash, fx.flash);
      gl.uniform1f(u.uVig, fx.vig);
      gl.uniform1f(u.uBloom, fx.bloom);
      gl.uniform1f(u.uRoll, fx.roll);
      gl.uniform1f(u.uTint, fx.tint);
      gl.uniform1f(u.uPulse, fx.pulse || 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    destroy() {
      gl.deleteTexture(tex);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
    },
  };
}

// No WebGL: copy the frame, and fake the CRT collapse with a squash.
function fallback(canvas, source) {
  const ctx = canvas.getContext('2d');
  return {
    webgl: false,
    render(fx) {
      const w = canvas.width, h = canvas.height;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, w, h);
      const c = fx.crt;
      const sy = c > 0.55 ? Math.max(0.003, ((c - 0.55) / 0.45) ** 2.2) : 0.003;
      const sx = c > 0.55 ? 1 : c > 0.12 ? Math.max(0.003, ((c - 0.12) / 0.43) ** 2) : 0.003;
      ctx.globalAlpha = c > 0.12 ? 1 : c / 0.12;
      ctx.drawImage(source, (w - w * sx) / 2, (h - h * sy) / 2, w * sx, h * sy);
      ctx.globalAlpha = 1;
      if (fx.flash > 0) {
        ctx.fillStyle = `rgba(255,250,242,${fx.flash})`;
        ctx.fillRect(0, 0, w, h);
      }
    },
    destroy() {},
  };
}
