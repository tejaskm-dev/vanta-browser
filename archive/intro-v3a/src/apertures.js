// The watchers: lens apertures that open in the dark and follow the cursor.
// Test subjects are observed. Nothing here is alive, which is worse.
import { W, H, clamp, hash, rng, makeCanvas } from './core.js';
import { makeSpeckle } from './draw.js';

export function makeWatchers(seed = 31, count = 20) {
  const r = rng(seed);
  const list = [];
  let guard = 0;
  while (list.length < count && guard++ < 5000) {
    const rad = 22 + Math.pow(r(), 1.7) * 66;
    const x = r() * W, y = r() * H;
    const inText = x > 360 && x < 1560 && y > 320 && y < 770;
    if (inText && r() < 0.85) continue;
    if (list.some(e => Math.hypot(e.x - x, e.y - y) < (e.r + rad) * 1.6)) continue;
    list.push({
      x, y, r: rad,
      blades: r() < 0.5 ? 7 : 9,
      phase: r() * 6.28,
      delay: r(),
      blinkEvery: 3 + r() * 5,
      blinkPhase: r() * 10,
      dim: inText ? 0.4 : 0.7 + r() * 0.3,
      seed: Math.floor(r() * 1e6),
    });
  }
  return list;
}

const housings = new WeakMap();
function housing(a) {
  let c = housings.get(a);
  if (c) return c;
  const R = a.r * 1.2, size = Math.ceil(R * 2 + 6);
  c = makeCanvas(size, size);
  const g = c.getContext('2d');
  g.translate(size / 2, size / 2);
  g.fillStyle = '#0d0607';
  g.beginPath();
  g.arc(0, 0, R, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#561017';
  g.lineWidth = Math.max(1.5, a.r * 0.05);
  g.stroke();
  // Knurled grip.
  g.strokeStyle = 'rgba(150,24,30,0.55)';
  g.lineWidth = 1;
  const ticks = Math.round(a.r * 0.9) + 18;
  for (let i = 0; i < ticks; i++) {
    const t = (i / ticks) * Math.PI * 2;
    g.beginPath();
    g.moveTo(Math.cos(t) * a.r * 1.05, Math.sin(t) * a.r * 1.05);
    g.lineTo(Math.cos(t) * a.r * 1.15, Math.sin(t) * a.r * 1.15);
    g.stroke();
  }
  g.strokeStyle = '#2a0709';
  g.lineWidth = Math.max(1, a.r * 0.03);
  g.beginPath();
  g.arc(0, 0, a.r * 1.02, 0, Math.PI * 2);
  g.stroke();
  housings.set(a, c);
  return c;
}

// open: 0 shut .. 1 wide. lx, ly: -1..1 where the light inside leans.
export function drawAperture(g, a, open, lx, ly) {
  const r = a.r;
  const o = clamp(open, 0, 1.15);
  const hs = housing(a);
  g.drawImage(hs, a.x - hs.width / 2, a.y - hs.height / 2);
  g.save();
  g.translate(a.x, a.y);

  // Blade disc with a hard sheen.
  const sheen = g.createLinearGradient(-r, -r, r, r);
  sheen.addColorStop(0, '#2a0e10');
  sheen.addColorStop(0.45, '#120607');
  sheen.addColorStop(0.55, '#3a1214');
  sheen.addColorStop(1, '#0a0405');
  g.fillStyle = sheen;
  g.beginPath();
  g.arc(0, 0, r, 0, Math.PI * 2);
  g.fill();

  const n = a.blades;
  const ro = Math.max(0.5, r * 0.74 * o);
  const twist = a.phase + (1 - o) * 1.1;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const th = twist + (i / n) * Math.PI * 2;
    pts.push([Math.cos(th) * ro, Math.sin(th) * ro, th]);
  }

  // The opening, and what is behind it.
  if (o > 0.02) {
    g.save();
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.clip();
    const cx = lx * ro * 0.38, cy = ly * ro * 0.38;
    const glow = g.createRadialGradient(cx, cy, 0, cx * 0.4, cy * 0.4, ro * 1.05);
    glow.addColorStop(0, '#ff6a58');
    glow.addColorStop(0.22, '#d41a20');
    glow.addColorStop(0.62, '#3c0406');
    glow.addColorStop(1, '#050101');
    g.fillStyle = glow;
    g.fillRect(-ro, -ro, ro * 2, ro * 2);
    // Lens elements catching the light.
    g.strokeStyle = 'rgba(255,120,110,0.28)';
    g.lineWidth = 1;
    for (const k of [0.45, 0.72]) {
      g.beginPath();
      g.arc(cx * 0.5, cy * 0.5, ro * k, 0, Math.PI * 2);
      g.stroke();
    }
    g.fillStyle = 'rgba(255,244,236,0.9)';
    g.beginPath();
    g.arc(cx + ro * 0.16, cy - ro * 0.18, Math.max(1, ro * 0.09), 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  // Blade seams sweep from each corner of the opening out to the rim.
  g.lineCap = 'round';
  for (const [x, y, th] of pts) {
    const ex = Math.cos(th + 1.35) * r, ey = Math.sin(th + 1.35) * r;
    const mx = Math.cos(th + 0.55) * (ro + r) * 0.55, my = Math.sin(th + 0.55) * (ro + r) * 0.55;
    g.strokeStyle = '#000';
    g.lineWidth = Math.max(1.2, r * 0.035);
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(mx, my, ex, ey);
    g.stroke();
    g.strokeStyle = 'rgba(170,36,42,0.4)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x + 1, y + 1);
    g.quadraticCurveTo(mx + 1, my + 1, ex + 1, ey + 1);
    g.stroke();
  }
  if (o > 0.02) {
    g.strokeStyle = '#000';
    g.lineWidth = 1.5;
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.stroke();
  }
  g.restore();
}

export function createWatcherLayer() {
  const layer = makeCanvas(W, H);
  const g = layer.getContext('2d');
  const speckle = makeSpeckle(512, 512, 0.05, 77);
  return {
    canvas: layer,
    draw(list, t, openAt, look, opt = {}) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, W, H);
      for (const a of list) {
        let o = openAt(a);
        // A shutter blink now and then.
        const bt = (t + a.blinkPhase) % a.blinkEvery;
        if (bt < 0.14 && !opt.noBlink) o *= Math.abs(bt / 0.07 - 1);
        o *= 0.82 + 0.18 * (opt.wide ?? 0);
        let lx = 0, ly = 0;
        if (opt.stare) {
          lx = 0;
          ly = 0;
        } else if (look) {
          lx = clamp((look.x - a.x) / 480, -1, 1);
          ly = clamp((look.y - a.y) / 300, -1, 1);
        } else {
          lx = Math.sin(t * 0.4 + a.seed) * 0.3;
          ly = Math.cos(t * 0.3 + a.seed) * 0.25;
        }
        g.globalAlpha = a.dim * (opt.alpha ?? 1);
        drawAperture(g, a, o, lx, ly);
      }
      g.globalAlpha = 1;
      // Print grit that boils on twos.
      const f = Math.floor(t * 12);
      g.globalCompositeOperation = 'destination-out';
      g.globalAlpha = 0.35;
      const ox = -(hash(f, 1) % 512), oy = -(hash(f, 2) % 512);
      for (let y = oy; y < H; y += 512) for (let x = ox; x < W; x += 512) g.drawImage(speckle, x, y);
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
      return layer;
    },
  };
}
