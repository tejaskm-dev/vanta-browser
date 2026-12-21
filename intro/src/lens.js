// The last watcher, for the title: an antique lens housing (painted art,
// assets/v3/lens-ring.webp) with an iris drawn here so it can move.
import { clamp, makeCanvas } from './core.js';

// In the ring art: outer radius 869 px, hole radius 452 px, centre at 873.
export const HOLE = 452 / 869;
const ART_R = 869, ART_C = 873;

const sprites = new Map();
// The ring at a given outer radius, pre-scaled once for clean sampling.
function ringAt(img, R) {
  const key = Math.round(R);
  let c = sprites.get(key);
  if (c) return c;
  const k = R / ART_R;
  const size = Math.ceil(img.width * k);
  c = makeCanvas(size, size);
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, size, size);
  sprites.set(key, c);
  return c;
}

export function drawRing(g, img, cx, cy, R, rot = 0, alpha = 1) {
  if (alpha <= 0 || !img) return;
  const big = R > 300;
  const k = R / ART_R;
  g.save();
  g.globalAlpha *= alpha;
  g.translate(cx, cy);
  g.rotate(rot);
  if (big) {
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, -ART_C * k, -ART_C * k, img.width * k, img.height * k);
  } else {
    const s = ringAt(img, R);
    g.drawImage(s, -s.width / 2, -s.height / 2);
  }
  g.restore();
}

// Geometry of an n-blade iris inside radius h. open: 0 shut .. 1 blades at rim.
function irisGeometry(h, open, twist, n) {
  const ro = h * (0.012 + 0.988 * clamp(open, 0, 1));
  const P = [];
  for (let i = 0; i < n; i++) {
    const a = twist + (i / n) * Math.PI * 2;
    P.push([Math.cos(a) * ro, Math.sin(a) * ro]);
  }
  const R2 = h * 1.06;
  const seams = P.map((p, i) => {
    const q = P[(i + 1) % n];
    let dx = p[0] - q[0], dy = p[1] - q[1];
    const dl = Math.hypot(dx, dy) || 1;
    dx /= dl;
    dy /= dl;
    const pd = p[0] * dx + p[1] * dy;
    const s = -pd + Math.sqrt(Math.max(0, pd * pd - (p[0] * p[0] + p[1] * p[1] - R2 * R2)));
    const e = [p[0] + dx * s, p[1] + dy * s];
    // Bow the blade edge outward a little: real blades are curved.
    const nx = -dy, ny = dx;
    const bow = s * 0.1;
    const c = [p[0] + dx * s * 0.5 + nx * bow, p[1] + dy * s * 0.5 + ny * bow];
    return { p, e, c, ang: Math.atan2(e[1], e[0]) };
  });
  return { P, seams, ro, R2 };
}

// The iris and what is behind it. opt:
//   n blades, twist, light: angle the light comes from, look: {x,y} in -1..1,
//   interior: false to leave the opening transparent (caller drew it),
//   heat: 0..1 brightness of the light inside, rim: highlight on blade edges.
export function drawIris(g, cx, cy, h, open, opt = {}) {
  const n = opt.n ?? 9;
  const twist = (opt.twist ?? 0) + (1 - clamp(open, 0, 1)) * 1.05;
  const { P, seams, ro, R2 } = irisGeometry(h, open, twist, n);
  const light = opt.light ?? -2.2;
  const look = opt.look ?? { x: 0, y: 0 };
  g.save();
  g.translate(cx, cy);
  g.beginPath();
  g.arc(0, 0, h + 0.5, 0, Math.PI * 2);
  g.clip();

  if (opt.interior !== false) {
    g.save();
    g.beginPath();
    P.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.clip();
    const heat = opt.heat ?? 1;
    const lx = look.x * ro * 0.42, ly = look.y * ro * 0.42;
    const grd = g.createRadialGradient(lx, ly, 0, lx * 0.3, ly * 0.3, Math.max(4, ro * 1.1));
    grd.addColorStop(0, `rgba(255,${Math.round(96 + 40 * heat)},${Math.round(80 + 20 * heat)},1)`);
    grd.addColorStop(0.2, '#d01c24');
    grd.addColorStop(0.58, '#43050a');
    grd.addColorStop(1, '#060102');
    g.fillStyle = grd;
    g.fillRect(-ro - 2, -ro - 2, ro * 2 + 4, ro * 2 + 4);
    // Lens elements, and the glint of something looking back.
    g.strokeStyle = 'rgba(255,140,120,0.16)';
    g.lineWidth = 1;
    for (const k of [0.38, 0.66]) {
      g.beginPath();
      g.arc(lx * 0.45, ly * 0.45, ro * k, 0, Math.PI * 2);
      g.stroke();
    }
    g.fillStyle = 'rgba(255,246,238,0.85)';
    g.beginPath();
    g.ellipse(lx + ro * 0.2, ly - ro * 0.22, Math.max(0.8, ro * 0.085), Math.max(0.6, ro * 0.06), -0.6, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  // Blades.
  for (let i = 0; i < n; i++) {
    const s0 = seams[i], s1 = seams[(i + 1) % n];
    let a0 = s0.ang, a1 = s1.ang;
    while (a1 < a0) a1 += Math.PI * 2;
    if (a1 - a0 > Math.PI * 1.5) a1 -= Math.PI * 2;
    g.beginPath();
    g.moveTo(s1.p[0], s1.p[1]);
    g.lineTo(s0.p[0], s0.p[1]);
    g.quadraticCurveTo(s0.c[0], s0.c[1], s0.e[0], s0.e[1]);
    g.arc(0, 0, R2, a0, a1, false);
    g.lineTo(s1.e[0], s1.e[1]);
    g.quadraticCurveTo(s1.c[0], s1.c[1], s1.p[0], s1.p[1]);
    g.closePath();
    const mid = (a0 + a1) / 2;
    const f = 0.35 + 0.65 * Math.max(0, Math.cos(mid - light));
    const gx = Math.cos(mid), gy = Math.sin(mid);
    const lg = g.createLinearGradient(gx * ro, gy * ro, gx * h, gy * h);
    lg.addColorStop(0, `rgb(${Math.round(38 + 46 * f)},${Math.round(14 + 14 * f)},${Math.round(16 + 12 * f)})`);
    lg.addColorStop(1, `rgb(${Math.round(12 + 14 * f)},${Math.round(6 + 5 * f)},${Math.round(7 + 5 * f)})`);
    g.fillStyle = lg;
    g.fill();
  }
  // Seams: a hard shadow line and a thin lit edge.
  g.lineCap = 'round';
  const lw = Math.max(1, h * 0.012);
  for (const s of seams) {
    g.strokeStyle = 'rgba(0,0,0,0.85)';
    g.lineWidth = lw * 1.6;
    g.beginPath();
    g.moveTo(s.p[0], s.p[1]);
    g.quadraticCurveTo(s.c[0], s.c[1], s.e[0], s.e[1]);
    g.stroke();
    g.strokeStyle = 'rgba(210,90,84,0.22)';
    g.lineWidth = lw * 0.7;
    g.beginPath();
    g.moveTo(s.p[0] + lw, s.p[1] + lw);
    g.quadraticCurveTo(s.c[0] + lw, s.c[1] + lw, s.e[0] + lw, s.e[1] + lw);
    g.stroke();
  }
  // Light catching the blade edges around the opening.
  if (open > 0.02) {
    g.strokeStyle = `rgba(255,120,100,${0.42 * (opt.rim ?? 1) * clamp(open * 4)})`;
    g.lineWidth = lw;
    g.beginPath();
    P.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.stroke();
  }
  // The housing's shadow falling across the blades.
  const sh = g.createRadialGradient(0, 0, h * 0.72, 0, 0, h);
  sh.addColorStop(0, 'rgba(0,0,0,0)');
  sh.addColorStop(1, 'rgba(0,0,0,0.7)');
  g.fillStyle = sh;
  g.fillRect(-h, -h, h * 2, h * 2);
  g.restore();
}
