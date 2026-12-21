// The watchers: crude, photocopied red eyes that open in the dark and follow the cursor.
import { W, H, C, clamp, lerp, E, hash, rng, makeCanvas } from './core.js';
import { makeSpeckle } from './draw.js';

export function makeEyes(seed = 31, count = 24) {
  const r = rng(seed);
  const eyes = [];
  let guard = 0;
  while (eyes.length < count && guard++ < 4000) {
    const s = 34 + Math.pow(r(), 1.8) * 120;
    const x = r() * W, y = r() * H;
    const inText = x > 330 && x < 1590 && y > 300 && y < 790;
    if (inText && r() < 0.8) continue;
    if (eyes.some(e => Math.hypot(e.x - x, (e.y - y) * 1.6) < (e.s + s) * 1.25)) continue;
    eyes.push({
      x, y, s,
      rot: (r() - 0.5) * 0.5,
      lid: 0.55 + r() * 0.25,
      delay: r(),
      blinkEvery: 2.6 + r() * 4.5,
      blinkPhase: r() * 10,
      dim: inText ? 0.35 : 0.65 + r() * 0.35,
      seed: Math.floor(r() * 1e6),
    });
  }
  return eyes;
}

function lidPath(g, s, o, upper = 0.66, lower = 0.48) {
  g.beginPath();
  g.moveTo(-s, 0);
  g.bezierCurveTo(-s * 0.45, -s * upper * o, s * 0.45, -s * upper * o, s, 0);
  g.bezierCurveTo(s * 0.45, s * lower * o, -s * 0.45, s * lower * o, -s, 0);
  g.closePath();
}

const irisCache = new WeakMap();
function irisSprite(e, red) {
  let c = irisCache.get(e);
  if (c) return c;
  const s = e.s, ir = s * 0.4, pad = 4;
  const size = Math.ceil(ir * 2 + pad * 2);
  c = makeCanvas(size, size);
  const g = c.getContext('2d');
  g.translate(size / 2, size / 2);
  g.fillStyle = red;
  g.beginPath();
  g.arc(0, 0, ir, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#000';
  g.lineWidth = Math.max(1, s * 0.022);
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    g.beginPath();
    g.moveTo(Math.cos(a) * ir * 0.42, Math.sin(a) * ir * 0.42);
    g.lineTo(Math.cos(a) * ir * 0.94, Math.sin(a) * ir * 0.94);
    g.stroke();
  }
  g.lineWidth = s * 0.05;
  g.beginPath();
  g.arc(0, 0, ir - s * 0.025, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = '#000';
  g.beginPath();
  g.arc(0, 0, ir * 0.42, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = C.white;
  g.globalAlpha = 0.85;
  g.beginPath();
  g.arc(-ir * 0.28, -ir * 0.3, ir * 0.11, 0, Math.PI * 2);
  g.fill();
  irisCache.set(e, c);
  return c;
}

export function drawEye(g, e, open, lx, ly, red = C.red) {
  const s = e.s;
  const o = clamp(open, 0, 1.2);
  g.save();
  g.translate(e.x, e.y);
  g.rotate(e.rot);

  // Socket: a wider lid of red ink with hatching.
  g.fillStyle = red;
  g.globalAlpha = 0.9;
  lidPath(g, s * 1.28, Math.max(0.35, o) * 1.05, 0.8, 0.55);
  g.fill();
  g.globalAlpha = 1;

  g.strokeStyle = '#000';
  g.lineCap = 'round';
  // Crease above the lid.
  g.lineWidth = s * 0.05;
  g.beginPath();
  g.moveTo(-s * 0.95, -s * 0.12);
  g.bezierCurveTo(-s * 0.4, -s * (0.55 + 0.35 * o), s * 0.4, -s * (0.55 + 0.35 * o), s * 0.95, -s * 0.08);
  g.stroke();
  // Hatching on the lid.
  g.lineWidth = Math.max(1, s * 0.018);
  const hr = rng(e.seed);
  for (let i = 0; i < 9; i++) {
    const a = -0.8 + i * 0.2;
    const px = Math.sin(a) * s * 0.9, py = -s * (0.45 + 0.1 * hr());
    g.beginPath();
    g.moveTo(px, py * (0.6 + 0.4 * o));
    g.lineTo(px + s * 0.08, (py - s * 0.18) * (0.6 + 0.4 * o));
    g.stroke();
  }

  if (o < 0.06) {
    // Shut: one heavy line with lashes.
    g.lineWidth = s * 0.09;
    g.beginPath();
    g.moveTo(-s, 0);
    g.quadraticCurveTo(0, s * 0.22, s, 0);
    g.stroke();
    g.restore();
    return;
  }

  // The white of the eye is dark: these are not kind eyes.
  lidPath(g, s, o);
  g.fillStyle = '#2b0306';
  g.fill();
  g.save();
  lidPath(g, s, o);
  g.clip();
  const ix = lx * s * 0.42, iy = ly * s * 0.16;
  const iris = irisSprite(e, red);
  g.drawImage(iris, ix - iris.width / 2, iy - iris.height / 2);
  // Shadow of the upper lid on the eyeball.
  g.fillStyle = 'rgba(0,0,0,0.55)';
  g.fillRect(-s, -s, s * 2, s * 0.42 * (1.2 - o * 0.5));
  g.restore();

  // Lid line and lashes.
  g.strokeStyle = '#000';
  g.lineWidth = s * 0.085;
  g.beginPath();
  g.moveTo(-s, 0);
  g.bezierCurveTo(-s * 0.45, -s * 0.66 * o, s * 0.45, -s * 0.66 * o, s, 0);
  g.stroke();
  g.lineWidth = s * 0.035;
  g.beginPath();
  g.moveTo(s, 0);
  g.bezierCurveTo(s * 0.45, s * 0.48 * o, -s * 0.45, s * 0.48 * o, -s, 0);
  g.stroke();
  g.lineWidth = Math.max(1, s * 0.03);
  for (let i = 1; i < 10; i++) {
    const u = i / 10;
    const bx = lerp(-s, s, u);
    const by = -Math.sin(u * Math.PI) * s * 0.5 * o;
    g.beginPath();
    g.moveTo(bx, by);
    g.lineTo(bx + (u - 0.5) * s * 0.25, by - s * 0.14);
    g.stroke();
  }
  g.restore();
}

export function createEyeLayer() {
  const layer = makeCanvas(W, H);
  const g = layer.getContext('2d');
  const speckle = makeSpeckle(512, 512, 0.08, 77);
  return {
    canvas: layer,
    // openAt(e) -> 0..1 ; look: {x,y} in stage px or null.
    draw(eyes, t, openAt, look, opt = {}) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, W, H);
      for (const e of eyes) {
        let o = openAt(e);
        if (o <= 0) {
          if (opt.showShut) drawEye(g, e, 0, 0, 0);
          continue;
        }
        // Blinks.
        const bt = (t + e.blinkPhase) % e.blinkEvery;
        if (bt < 0.16 && !opt.noBlink) o *= Math.abs(bt / 0.08 - 1);
        o *= e.lid + (1 - e.lid) * (opt.wide ?? 0);
        let lx = 0, ly = 0;
        if (opt.stare) {
          lx = 0;
          ly = 0;
        } else if (look) {
          lx = clamp((look.x - e.x) / 520, -1, 1);
          ly = clamp((look.y - e.y) / 300, -1, 1);
        } else {
          lx = Math.sin(t * 0.4 + e.seed) * 0.25;
          ly = Math.cos(t * 0.3 + e.seed) * 0.2;
        }
        g.globalAlpha = e.dim * (opt.alpha ?? 1);
        drawEye(g, e, o, lx, ly);
        g.globalAlpha = 1;
      }
      // Photocopy grit that boils on twos.
      const f = Math.floor(t * 12);
      g.globalCompositeOperation = 'destination-out';
      g.globalAlpha = 0.55;
      const ox = -(hash(f, 1) % 512), oy = -(hash(f, 2) % 512);
      for (let y = oy; y < H; y += 512) for (let x = ox; x < W; x += 512) g.drawImage(speckle, x, y);
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
      return layer;
    },
  };
}
