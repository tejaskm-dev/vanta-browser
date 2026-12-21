// The watchers: hand-drawn red eyes that wake in the dark and follow the
// cursor. Ink-and-xerox in spirit, but drawn with care: tapered lids, curled
// lashes, a veined dark sclera, a fibred iris. They glance the way eyes do
// (quick saccades, then stillness) and blink fast-closed, slow-open.
import { W, H, clamp, lerp, E, hash, rng, makeCanvas } from './core.js';
import { makeSpeckle } from './draw.js';

export function makeEyes(seed = 31, count = 16) {
  const r = rng(seed);
  const eyes = [];
  let guard = 0;
  while (eyes.length < count && guard++ < 6000) {
    const s = 40 + Math.pow(r(), 1.6) * 86;
    const x = 60 + r() * (W - 120), y = 60 + r() * (H - 120);
    if (x + s > 330 && x - s < 1590 && y + s * 0.8 > 330 && y - s * 0.8 < 760) continue;
    if (eyes.some(e => Math.hypot(e.x - x, (e.y - y) * 1.7) < (e.s + s) * 1.35)) continue;
    eyes.push({
      x, y, s,
      rot: (r() - 0.5) * 0.36,
      flip: r() < 0.5 ? -1 : 1,
      lid: 0.74 + r() * 0.18,
      blinkEvery: 4 + r() * 5,
      blinkPhase: r() * 20,
      double: r() < 0.3,
      pupil: 0.36 + r() * 0.1,
      seed: Math.floor(r() * 1e6),
    });
  }
  // Waking order: scattered, not left-to-right.
  const idx = eyes.map((_, i) => i).sort((a, b) => hash(a, 9) - hash(b, 9));
  idx.forEach((ei, k) => { eyes[ei].order = k; });
  return eyes;
}

// Upper and lower lid curves for openness o (0 shut .. 1 open).
function lids(s, o) {
  const uh = s * (0.74 * o - 0.12 * (1 - o));
  const lh = s * (0.15 + 0.31 * o);
  return {
    upper: [[-s, 0], [-s * 0.55, -uh], [s * 0.35, -uh * 0.96], [s, -s * 0.05]],
    lower: [[s, -s * 0.05], [s * 0.42, lh], [-s * 0.5, lh * 0.92], [-s, 0]],
  };
}

function bez(p, u) {
  const v = 1 - u;
  return [
    v * v * v * p[0][0] + 3 * v * v * u * p[1][0] + 3 * v * u * u * p[2][0] + u * u * u * p[3][0],
    v * v * v * p[0][1] + 3 * v * v * u * p[1][1] + 3 * v * u * u * p[2][1] + u * u * u * p[3][1],
  ];
}

function almond(g, L) {
  g.beginPath();
  g.moveTo(...L.upper[0]);
  g.bezierCurveTo(...L.upper[1], ...L.upper[2], ...L.upper[3]);
  g.bezierCurveTo(...L.lower[1], ...L.lower[2], ...L.lower[3]);
  g.closePath();
}

// A tapered stroke along a bezier: thick in the middle, fine at the ends.
function taper(g, p, w, normalSign = 1) {
  const n = 22, left = [], right = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const a = bez(p, Math.max(0, u - 0.01)), b = bez(p, Math.min(1, u + 0.01));
    const c = bez(p, u);
    let tx = b[0] - a[0], ty = b[1] - a[1];
    const tl = Math.hypot(tx, ty) || 1;
    tx /= tl;
    ty /= tl;
    const ww = (w * Math.pow(Math.sin(u * Math.PI), 0.55) + 0.6) / 2;
    left.push([c[0] - ty * ww * normalSign, c[1] + tx * ww * normalSign]);
    right.push([c[0] + ty * ww * normalSign, c[1] - tx * ww * normalSign]);
  }
  g.beginPath();
  left.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  for (let i = right.length - 1; i >= 0; i--) g.lineTo(...right[i]);
  g.closePath();
  g.fill();
}

const cache = new WeakMap();
function parts(e) {
  let c = cache.get(e);
  if (c) return c;
  const s = e.s, ir = s * 0.42, pad = 3;
  const size = Math.ceil(ir * 2 + pad * 2);
  const iris = makeCanvas(size, size);
  const g = iris.getContext('2d');
  const r = rng(e.seed);
  g.translate(size / 2, size / 2);
  const base = g.createRadialGradient(0, 0, ir * 0.2, 0, 0, ir);
  base.addColorStop(0, '#ff6a3a');
  base.addColorStop(0.35, '#e0262a');
  base.addColorStop(0.78, '#9c0f17');
  base.addColorStop(1, '#2a0205');
  g.fillStyle = base;
  g.beginPath();
  g.arc(0, 0, ir, 0, Math.PI * 2);
  g.fill();
  g.lineCap = 'round';
  for (let i = 0; i < 70; i++) {
    const a = (i / 70) * Math.PI * 2 + (r() - 0.5) * 0.05;
    const r0 = ir * (0.4 + r() * 0.08), r1 = ir * (0.78 + r() * 0.18);
    const bend = (r() - 0.5) * 0.18;
    g.strokeStyle = r() < 0.55 ? `rgba(30,0,4,${0.25 + r() * 0.3})` : `rgba(255,150,120,${0.1 + r() * 0.18})`;
    g.lineWidth = Math.max(0.6, s * (0.006 + r() * 0.01));
    g.beginPath();
    g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
    g.quadraticCurveTo(Math.cos(a + bend) * (r0 + r1) / 2, Math.sin(a + bend) * (r0 + r1) / 2, Math.cos(a) * r1, Math.sin(a) * r1);
    g.stroke();
  }
  // Collarette: a ragged ring around the pupil.
  g.strokeStyle = 'rgba(255,170,140,0.35)';
  g.lineWidth = Math.max(0.8, s * 0.012);
  g.beginPath();
  for (let i = 0; i <= 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const rr = ir * (0.52 + (i % 2 ? 0.04 : -0.02) + (r() - 0.5) * 0.03);
    i ? g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  g.stroke();
  // Limbal ring.
  g.strokeStyle = 'rgba(10,0,2,0.85)';
  g.lineWidth = s * 0.045;
  g.beginPath();
  g.arc(0, 0, ir - s * 0.022, 0, Math.PI * 2);
  g.stroke();
  // Veins creeping in from the corners of the sclera.
  const veins = [];
  for (let k = 0; k < 7; k++) {
    const side = k % 2 ? 1 : -1;
    let x = side * s * (0.86 + r() * 0.1), y = (r() - 0.5) * s * 0.3;
    let a = side > 0 ? Math.PI + (r() - 0.5) * 0.8 : (r() - 0.5) * 0.8;
    const pts = [[x, y]];
    const n = 4 + Math.floor(r() * 4);
    for (let i = 0; i < n; i++) {
      a += (r() - 0.5) * 0.9;
      x += Math.cos(a) * s * 0.07;
      y += Math.sin(a) * s * 0.07;
      pts.push([x, y]);
    }
    veins.push(pts);
  }
  // Lashes: denser and longer toward the outer corner.
  const lashes = [];
  for (let i = 0; i < 9; i++) {
    const u = 0.3 + Math.pow(i / 8, 0.75) * 0.66 + (r() - 0.5) * 0.03;
    lashes.push({ u, len: s * (0.17 + 0.2 * u + r() * 0.06), tilt: -0.15 + u * 1.05 + (r() - 0.5) * 0.15, curl: 0.45 + r() * 0.35 });
  }
  c = { iris, ir, veins, lashes };
  cache.set(e, c);
  return c;
}

// look: {x,y} in -1..1. pupil: radius as a fraction of the iris.
export function drawEye(g, e, open, look, pupil) {
  const s = e.s;
  const o = clamp(open, 0, 1.15);
  const P = parts(e);
  g.save();
  g.translate(e.x, e.y);
  g.rotate(e.rot);
  g.scale(e.flip, 1);

  // A soft red bloom: the eye is lit from inside.
  if (o > 0.05) {
    const bl = g.createRadialGradient(0, 0, s * 0.2, 0, 0, s * 1.8);
    bl.addColorStop(0, `rgba(170,14,24,${0.2 * clamp(o)})`);
    bl.addColorStop(1, 'rgba(170,14,24,0)');
    g.fillStyle = bl;
    g.fillRect(-s * 1.8, -s * 1.8, s * 3.6, s * 3.6);
  }

  // Socket: red ink, darker toward the brow.
  const sock = lids(s * 1.3, Math.max(0.42, o) * 1.08);
  const sg = g.createRadialGradient(0, -s * 0.05, s * 0.3, 0, 0, s * 1.35);
  sg.addColorStop(0, 'rgba(206,28,36,0.95)');
  sg.addColorStop(0.7, 'rgba(150,14,22,0.85)');
  sg.addColorStop(1, 'rgba(90,6,12,0)');
  g.fillStyle = sg;
  almond(g, sock);
  g.fill();
  // The crease above the lid.
  g.fillStyle = '#0a0002';
  const cr = s * (0.66 + 0.42 * o);
  taper(g, [[-s * 0.9, -s * 0.16], [-s * 0.4, -cr], [s * 0.42, -cr * 0.95], [s * 1.02, -s * 0.2]], s * 0.04);

  const L = lids(s, o);
  if (o > 0.035) {
    g.save();
    almond(g, L);
    g.clip();
    const sc = g.createRadialGradient(0, 0, s * 0.1, 0, 0, s);
    sc.addColorStop(0, '#3e060b');
    sc.addColorStop(1, '#0e0103');
    g.fillStyle = sc;
    g.fillRect(-s, -s, s * 2, s * 2);
    g.strokeStyle = 'rgba(190,24,34,0.45)';
    g.lineWidth = Math.max(0.6, s * 0.01);
    for (const v of P.veins) {
      g.beginPath();
      v.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.stroke();
    }
    const ix = look.x * s * 0.4 * e.flip, iy = look.y * s * 0.15;
    g.drawImage(P.iris, ix - P.iris.width / 2, iy - P.iris.height / 2);
    const pr = P.ir * clamp(pupil, 0.12, 0.7);
    g.fillStyle = '#050001';
    g.beginPath();
    g.arc(ix, iy, pr, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(255,90,70,0.25)';
    g.lineWidth = Math.max(0.6, s * 0.008);
    g.stroke();
    // Catchlights.
    g.fillStyle = 'rgba(255,246,236,0.92)';
    g.beginPath();
    g.ellipse(ix - P.ir * 0.3 * e.flip, iy - P.ir * 0.34, P.ir * 0.13, P.ir * 0.09, -0.5, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255,246,236,0.5)';
    g.beginPath();
    g.arc(ix + P.ir * 0.26 * e.flip, iy + P.ir * 0.22, P.ir * 0.04, 0, Math.PI * 2);
    g.fill();
    // The lid's shadow across the eyeball.
    const top = -s * 0.74 * o;
    const sh = g.createLinearGradient(0, top, 0, top + s * 0.5);
    sh.addColorStop(0, 'rgba(0,0,0,0.75)');
    sh.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = sh;
    g.fillRect(-s, top, s * 2, s * 0.5);
    g.restore();
    // Wet line along the lower lid.
    g.strokeStyle = 'rgba(255,190,176,0.22)';
    g.lineWidth = Math.max(0.6, s * 0.012);
    g.beginPath();
    const lw = L.lower.map(([x, y]) => [x, y - s * 0.03]);
    g.moveTo(...bez(lw, 0.12));
    for (let i = 2; i <= 9; i++) g.lineTo(...bez(lw, i / 10));
    g.stroke();
    // Tear duct.
    g.fillStyle = 'rgba(214,70,74,0.8)';
    g.beginPath();
    g.ellipse(-s * 0.9, s * 0.02, s * 0.06, s * 0.045 * clamp(o * 2), 0, 0, Math.PI * 2);
    g.fill();
  }

  // Lids: tapered ink, the upper heavier.
  g.fillStyle = '#050001';
  taper(g, L.upper, s * 0.11);
  taper(g, L.lower, s * 0.045, -1);
  // Lashes curl up and out from the upper lid (down, when shut).
  // Each lash a tapered hair, sweeping up and curling toward the outer corner.
  g.fillStyle = '#050001';
  g.strokeStyle = '#050001';
  g.lineCap = 'round';
  const shut = o < 0.2 ? 1 - o / 0.2 : 0;
  for (const l of P.lashes) {
    const [bx, by] = bez(L.upper, l.u);
    const dir = lerp(-Math.PI / 2 + l.tilt, Math.PI / 2 - l.tilt * 0.5, shut);
    const sign = shut > 0.5 ? -1 : 1;
    const ex = bx + Math.cos(dir + l.curl * sign) * l.len, ey = by + Math.sin(dir + l.curl * sign) * l.len;
    const cx = bx + Math.cos(dir) * l.len * 0.62, cy = by + Math.sin(dir) * l.len * 0.62;
    const w = Math.max(0.9, s * 0.03) / 2;
    const nx = -Math.sin(dir), ny = Math.cos(dir);
    g.beginPath();
    g.moveTo(bx + nx * w, by + ny * w);
    g.quadraticCurveTo(cx + nx * w * 0.4, cy + ny * w * 0.4, ex, ey);
    g.quadraticCurveTo(cx - nx * w * 0.4, cy - ny * w * 0.4, bx - nx * w, by - ny * w);
    g.closePath();
    g.fill();
  }
  g.lineWidth = Math.max(1, s * 0.022);
  g.lineWidth = Math.max(0.8, s * 0.014);
  for (let i = 0; i < 5; i++) {
    const u = 0.15 + i * 0.12;
    const [bx, by] = bez(L.lower, u);
    g.beginPath();
    g.moveTo(bx, by);
    g.lineTo(bx + s * 0.03, by + s * 0.08);
    g.stroke();
  }
  g.restore();
}

// Blink: fast close, a held beat, slower open. Returns how shut (0..1).
function blink(t, e) {
  const bt = (t + e.blinkPhase) % e.blinkEvery;
  const one = u => (u < 0 ? 0 : u < 0.08 ? E.in(u / 0.08) : u < 0.13 ? 1 : u < 0.32 ? 1 - E.out((u - 0.13) / 0.19) : 0);
  return Math.max(one(bt), e.double ? one(bt - 0.42) : 0);
}

export function createEyeLayer() {
  const layer = makeCanvas(W, H);
  const g = layer.getContext('2d');
  const speckle = makeSpeckle(512, 512, 0.05, 77);
  const state = new Map();

  // Where an eye is looking, with saccades: it jumps, then holds.
  function gaze(e, t, target) {
    let st = state.get(e);
    if (!st || t < st.t0) {
      st = { from: { ...target }, to: { ...target }, cur: { ...target }, t0: t, hold: 0.6, n: 0, pupil: e.pupil };
      state.set(e, st);
    }
    const since = t - st.t0;
    const far = Math.hypot(target.x - st.to.x, target.y - st.to.y) > 0.4;
    if (since > st.hold || (far && since > 0.15)) {
      const h = hash(e.seed, st.n++);
      st.from = { ...st.cur };
      st.to = { x: clamp(target.x + ((h % 1000) / 1000 - 0.5) * 0.14, -1, 1), y: clamp(target.y + ((h >> 10) % 1000 / 1000 - 0.5) * 0.12, -1, 1) };
      st.t0 = t;
      st.hold = 0.45 + ((h >> 20) % 1000) / 1000 * 1.3;
    }
    const k = E.out(clamp((t - st.t0) / 0.075));
    st.cur = { x: lerp(st.from.x, st.to.x, k), y: lerp(st.from.y, st.to.y, k) };
    return st;
  }

  return {
    // openAt(e) → 0..1. opt: { mouse, wide, stare, noBlink, alpha }.
    draw(eyes, t, openAt, opt = {}) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, W, H);
      let any = false;
      for (const e of eyes) {
        const base = openAt(e);
        if (base <= 0) continue;
        any = true;
        let o = E.inOut(clamp(base)) * lerp(e.lid, 1.06, opt.wide ?? 0);
        if (!opt.noBlink) o *= 1 - blink(t, e);
        let target;
        if (opt.stare) target = { x: 0, y: 0 };
        else if (opt.mouse) target = { x: clamp((opt.mouse.x - e.x) / 520, -1, 1), y: clamp((opt.mouse.y - e.y) / 320, -1, 1) };
        else target = { x: Math.sin(t * 0.23 + e.seed) * 0.6, y: Math.cos(t * 0.19 + e.seed * 2) * 0.45 };
        const st = gaze(e, t, target);
        // Pupils widen as the cursor comes close; they pin to a point when staring.
        let want = e.pupil;
        if (opt.mouse) want *= 1 + 0.32 * clamp(1 - Math.hypot(opt.mouse.x - e.x, opt.mouse.y - e.y) / 420);
        if (opt.stare) want = 0.16;
        st.pupil = lerp(st.pupil, want, 0.12);
        g.globalAlpha = clamp(base * 3) * (opt.alpha ?? 1);
        drawEye(g, e, o, st.cur, st.pupil);
      }
      g.globalAlpha = 1;
      if (any) {
        // Xerox grit, fixed in place: the print, not the signal.
        g.globalCompositeOperation = 'destination-out';
        g.globalAlpha = 0.3;
        for (let y = -37; y < H; y += 512) for (let x = -91; x < W; x += 512) g.drawImage(speckle, x, y);
        g.globalAlpha = 1;
        g.globalCompositeOperation = 'source-over';
      }
      return layer;
    },
  };
}
