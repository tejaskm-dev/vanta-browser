// Briars that grow. Each stem extends from the frame's edge with a pointed,
// searching tip; thorns pop out as it passes, side shoots branch off, and
// tendrils curl at their ends. Fully grown, they sway in a slow wind and lean
// toward the cursor. Growth is a pure function of (t - start).
import { clamp, E, rng } from './core.js';

const STEP = 5;

function grow(r, x, y, a, L, depth, list, base, maxDepth = 2, k0 = 0) {
  const pts = [];
  let s = 0;
  const ph = r() * 100;
  const curl = depth > 0 || r() < 0.4;
  const curlAt = L * (0.74 + r() * 0.12);
  const curlDir = r() < 0.5 ? -1 : 1;
  const wob = 0.6 + r() * 0.8;
  while (s <= L) {
    pts.push({ x, y, s });
    let k = k0 + Math.sin(s * 0.011 * wob + ph) * 0.006 + Math.sin(s * 0.027 + ph * 2) * 0.004;
    if (curl && s > curlAt) k += curlDir * (0.004 + 0.075 * Math.pow((s - curlAt) / (L - curlAt), 1.6));
    a += k * STEP;
    x += Math.cos(a) * STEP;
    y += Math.sin(a) * STEP;
    s += STEP;
  }
  const v = {
    pts, L: pts[pts.length - 1].s, depth,
    w0: [8, 4.4, 2.4][depth],
    base: base ?? 0,
    phase: r() * 6.28,
    thorns: [],
    t0: 0, T: 0,
    parent: null, at: 0,
  };
  let ts = 14 + r() * 10, side = r() < 0.5 ? -1 : 1;
  const stop = curl ? curlAt : v.L - 10;
  while (ts < stop) {
    v.thorns.push({ s: ts, side, len: (r() - 0.3) * 4, lean: 0.38 + r() * 0.2 });
    side = r() < 0.8 ? -side : side;
    ts += (depth ? 16 : 22) + r() * 18;
  }
  list.push(v);
  if (depth < maxDepth) {
    const n = depth === 0 ? 2 + Math.floor(r() * 2) : r() < 0.6 ? 1 : 0;
    for (let i = 0; i < n; i++) {
      const u = 0.22 + r() * 0.5;
      const idx = Math.floor(u * (pts.length - 1));
      const p = pts[idx];
      const q = pts[Math.min(pts.length - 1, idx + 1)];
      const pa = Math.atan2(q.y - p.y, q.x - p.x);
      const child = grow(r, p.x, p.y, pa + (r() < 0.5 ? -1 : 1) * (0.55 + r() * 0.5), L * (0.32 + r() * 0.22), depth + 1, list, v.base + p.s, maxDepth);
      child.parent = v;
      child.at = p.s;
    }
  }
  return v;
}

// roots: [[x, y, angle, length], ...]
export function createVines(roots, seed = 5, speed = 170, maxDepth = 2) {
  const r = rng(seed);
  const list = [];
  // A root is [x, y, angle, length, curvature?]; curvature 1/R follows a circle.
  roots.forEach(([x, y, a, L, k0 = 0, delay = null]) => {
    const v = grow(r, x, y, a, L, 0, list, 0, maxDepth, k0);
    v.t0 = delay ?? r() * 0.7;
  });
  // Timing: a child starts when its parent's tip reaches the fork.
  const time = v => {
    v.T = (v.L * 1.4) / speed;
    if (v.parent) {
      if (!v.parent.T) time(v.parent);
      const u = 1 - Math.pow(1 - clamp(v.at / v.parent.L, 0, 0.999), 1 / 1.7);
      v.t0 = v.parent.t0 + v.parent.T * u;
    }
  };
  list.forEach(time);
  list.sort((a, b) => b.depth - a.depth);

  const wind = (x, y, t, reach) => [
    (Math.sin(x * 0.004 + t * 0.62) + Math.sin(y * 0.006 - t * 0.41) * 0.6) * reach,
    (Math.cos(y * 0.005 + t * 0.5) + Math.sin(x * 0.003 + t * 0.33) * 0.6) * reach * 0.6,
  ];

  return function draw(ctx, t, start, alpha = 1, mouse = null, style = {}) {
    if (alpha <= 0 || t < start) return;
    const tau = t - start;
    const fill = style.fill ?? '#5c0c13';
    const rim = style.rim ?? 'rgba(228,48,56,0.9)';
    const thornFill = style.thorn ?? '#6c0f17';
    ctx.save();
    ctx.globalAlpha *= alpha;
    for (const v of list) {
      const gu = clamp((tau - v.t0) / v.T);
      const G = v.L * (1 - Math.pow(1 - gu, 1.7));
      if (G <= 1) continue;
      const growing = G < v.L - 0.5;
      // Displaced points up to the tip.
      const P = [];
      const n = Math.min(v.pts.length - 1, Math.floor(G / STEP));
      for (let i = 0; i <= n + 1; i++) {
        let p = v.pts[Math.min(i, v.pts.length - 1)];
        if (i === n + 1) {
          if (!growing) break;
          const q = v.pts[Math.min(i, v.pts.length - 1)], b = v.pts[n];
          const k = (G - b.s) / STEP;
          p = { x: b.x + (q.x - b.x) * k, y: b.y + (q.y - b.y) * k, s: G };
        }
        const reach = Math.min(1, (v.base + p.s) / 520) ** 1.6 * 9;
        let [dx, dy] = wind(p.x, p.y, t, reach);
        if (mouse) {
          const mx = mouse.x - p.x, my = mouse.y - p.y, d = Math.hypot(mx, my);
          const pull = clamp(1 - d / 380) * Math.min(1, (v.base + p.s) / 600) ** 2 * 18;
          if (d > 1) {
            dx += (mx / d) * pull;
            dy += (my / d) * pull;
          }
        }
        P.push({ x: p.x + dx, y: p.y + dy, s: p.s });
      }
      if (P.length < 2) continue;
      // A growing tip searches.
      if (growing) {
        for (let i = 1; i < P.length; i++) {
          const back = G - P[i].s;
          if (back > 40) continue;
          const a = P[i - 1], b = P[i];
          let nx = -(b.y - a.y), ny = b.x - a.x;
          const nl = Math.hypot(nx, ny) || 1;
          const w = Math.sin(t * 3.1 + v.phase) * 3.2 * (1 - back / 40) ** 2;
          b.x += (nx / nl) * w;
          b.y += (ny / nl) * w;
        }
      }
      // Width: tapering from the base, pointed at a growing tip.
      const width = s => (v.w0 * Math.pow(1 - s / v.L, 0.6) + 0.7) * Math.pow(clamp((G - s) / 26), 0.55);
      const left = [], right = [], nrm = [];
      for (let i = 0; i < P.length; i++) {
        const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
        let tx = b.x - a.x, ty = b.y - a.y;
        const tl = Math.hypot(tx, ty) || 1;
        tx /= tl;
        ty /= tl;
        nrm.push([tx, ty]);
        const w = width(P[i].s) / 2;
        left.push([P[i].x - ty * w, P[i].y + tx * w]);
        right.push([P[i].x + ty * w, P[i].y - tx * w]);
      }
      ctx.fillStyle = fill;
      ctx.beginPath();
      left.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(...right[i]);
      ctx.closePath();
      ctx.fill();
      // Rim light on one edge.
      if (v.depth < (style.rimDepth ?? 3)) {
        ctx.strokeStyle = rim;
        ctx.lineWidth = v.depth ? 0.8 : 1.2;
        ctx.beginPath();
        left.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.stroke();
      }

      // Thorns, popping out as the stem passes; they point back toward the root.
      for (const th of v.thorns) {
        const u = clamp((G - th.s - 4) / 22);
        if (u <= 0) continue;
        const k = E.outBack(u);
        const i = Math.min(P.length - 1, Math.round(th.s / STEP));
        const p = P[i];
        const [tx, ty] = nrm[i];
        const nx = -ty * th.side, ny = tx * th.side;
        const w = width(th.s);
        const ex = p.x + nx * w * 0.45, ey = p.y + ny * w * 0.45;
        const bw = w * 0.5 + 1.4;
        const len = (6 + w * 1.5 + th.len) * k;
        const tipX = ex + nx * len - tx * len * th.lean, tipY = ey + ny * len - ty * len * th.lean;
        ctx.fillStyle = thornFill;
        ctx.beginPath();
        ctx.moveTo(ex - tx * bw, ey - ty * bw);
        ctx.quadraticCurveTo(ex + nx * len * 0.35 - tx * bw * 0.2, ey + ny * len * 0.35 - ty * bw * 0.2, tipX, tipY);
        ctx.quadraticCurveTo(ex + nx * len * 0.3 + tx * bw * 0.6, ey + ny * len * 0.3 + ty * bw * 0.6, ex + tx * bw, ey + ty * bw);
        ctx.closePath();
        ctx.fill();
        if (v.depth >= (style.rimDepth ?? 3)) continue;
        ctx.strokeStyle = rim;
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(ex + tx * bw, ey + ty * bw);
        ctx.quadraticCurveTo(ex + nx * len * 0.3 + tx * bw * 0.6, ey + ny * len * 0.3 + ty * bw * 0.6, tipX, tipY);
        ctx.stroke();
      }
    }
    ctx.restore();
  };
}

// Roots for the letter: from the edges and corners, stopping short of the text.
export const LETTER_ROOTS = [
  [-10, 120, 0.35, 430], [-10, 520, -0.12, 340], [-10, 900, -0.4, 420], [160, 1090, -1.35, 300],
  [520, 1090, -1.75, 230], [1400, 1090, -1.4, 240], [1760, 1090, -1.85, 330], [1930, 860, 3.5, 400],
  [1930, 470, 3.05, 350], [1930, 130, 2.8, 420], [1690, -10, 1.95, 300], [1250, -10, 1.45, 230],
  [640, -10, 1.7, 230], [230, -10, 1.15, 300],
];

// Roots for the title: corners and sides, wrapping the lens housing.
// Roots for the title: corners and sides, plus four that climb the housing
// itself, following its curve (radius ~680 around the centre).
const RING = 1 / 680;
export const TITLE_ROOTS = [
  [-10, 90, 0.42, 520], [-10, 330, 0.12, 360], [-10, 610, -0.1, 400], [-10, 840, -0.3, 360], [-10, 1010, -0.62, 520],
  [1930, 70, 2.7, 520], [1930, 300, 3.05, 360], [1930, 480, 3.22, 400], [1930, 780, 3.4, 360], [1930, 1030, 3.7, 520],
  [300, 1090, -1.05, 260], [1640, 1090, -2.05, 260], [280, -10, 1.0, 260], [1650, -10, 2.15, 260],
  [560, 1090, -2.512, 620, RING, 0.5], [1360, 1090, -0.63, 620, -RING, 0.7],
  [560, -10, 2.512, 600, -RING, 0.9], [1360, -10, 0.63, 600, RING, 1.1],
];
