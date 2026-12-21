// The roses. At "watched", thorned stems push up out of the dark like the
// briars that come later, buds swell and open ring by ring, and then every
// rose turns its face to the cursor and follows it: a crowd turning to look.
// No eye is drawn. A rose that looks straight at you is a dark red spiral
// that stares back. (The eyes are kept for the question.)
//
// Each head is a small 3D model (rings of cupped petals around a facing axis)
// projected flat, so turning toward the cursor foreshortens it properly.
import { W, H, clamp, lerp, E, rng, makeCanvas } from './core.js';
import { makeSpeckle } from './draw.js';

// The letter's text sits here; no rose may cover it.
const BOX = { x0: 300, x1: 1620, y0: 300, y1: 790 };
const VIEW_Z = 380; // how far in front of the glass the cursor is taken to be

// Rings from the core outward: petal count, base tilt closed/open, length, base radius.
const RINGS = [
  { n: 3, b0: 0.05, b1: 0.22, len: 0.4, r0: 0.03 },
  { n: 5, b0: 0.1, b1: 0.55, len: 0.6, r0: 0.07 },
  { n: 5, b0: 0.14, b1: 0.92, len: 0.8, r0: 0.11 },
  { n: 6, b0: 0.2, b1: 1.28, len: 0.96, r0: 0.15 },
];
const GOLD = 2.39996; // the golden angle: successive petals spiral

export function makeRoses(seed = 61, count = 19) {
  const r = rng(seed);
  const out = [];
  let guard = 0;
  while (out.length < count && guard++ < 9000) {
    const s = 28 + Math.pow(r(), 1.7) * 62;
    const hx = 30 + r() * (W - 60), hy = 50 + r() * (H - 80);
    const R = s * 1.3;
    if (hx + R > BOX.x0 && hx - R < BOX.x1 && hy + R > BOX.y0 && hy - R < BOX.y1) continue;
    if (out.some(o => Math.hypot(o.hx - hx, o.hy - hy) < (o.s + s) * 1.3)) continue;
    // Grown from the nearest edge, the floor preferred; along the top they hang.
    const dB = (H - hy) * 0.75, dL = hx, dR = W - hx, dT = hy * 1.35;
    const m = Math.min(dB, dL, dR, dT);
    let rx, ry, cx, cy;
    if (m === dB) {
      rx = hx + (r() - 0.5) * 180; ry = H + 30;
      cx = lerp(rx, hx, 0.5) + (r() - 0.5) * 140; cy = lerp(ry, hy, 0.55);
    } else if (m === dL || m === dR) {
      rx = m === dL ? -30 : W + 30; ry = Math.min(H + 30, hy + 80 + r() * 170);
      cx = lerp(rx, hx, 0.3); cy = lerp(ry, hy, 0.8);
    } else {
      rx = hx + (r() - 0.5) * 180; ry = -30;
      cx = lerp(rx, hx, 0.5) + (r() - 0.5) * 120; cy = lerp(ry, hy, 0.45);
    }
    const petals = [];
    let az = r() * 6.28;
    RINGS.forEach((ring, k) => {
      for (let i = 0; i < ring.n; i++) {
        az += GOLD;
        petals.push({ k, phi: az + (r() - 0.5) * 0.2, len: 0.88 + r() * 0.24, w: (Math.PI / ring.n) * (1.15 + r() * 0.3), wob: r() * 6.28 });
      }
    });
    const thorns = [];
    for (let u = 0.16 + r() * 0.1; u < 0.86; u += 0.13 + r() * 0.12) thorns.push({ u, side: r() < 0.5 ? -1 : 1, len: 5 + r() * 6, lean: 0.35 + r() * 0.3 });
    const sepals = [];
    for (let i = 0; i < 5; i++) sepals.push({ phi: (i / 5) * 6.28 + r() * 0.4, len: 0.45 + r() * 0.25 });
    out.push({
      hx, hy, s, rx, ry, cx, cy, petals, thorns, sepals,
      grow: 1.05 + r() * 0.4,
      bloom: 1.4 + r() * 0.45,
      tau: 0.22 + r() * 0.42,
      delay: r() * 0.32,
      sway: r() * 6.28,
    });
  }
  // Waking order: scattered, not left to right.
  const keys = out.map(() => r());
  out.map((_, i) => i).sort((a, b) => keys[a] - keys[b]).forEach((ri, k) => { out[ri].order = k; });
  // Smaller roses read as further away: draw them first.
  return out.sort((a, b) => a.s - b.s);
}

const norm = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix3 = (a, b, k) => [0, 1, 2].map(i => lerp(a[i], b[i], k));
const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

// Inside of the cup, from the outer ring to the core, and the backs of petals.
const IN_OUTER = [188, 20, 32], IN_CORE = [92, 4, 14];
const BACK_OUTER = [96, 8, 16], BACK_CORE = [52, 2, 9];
const DEAD = [24, 2, 6];

function quad(e, u, ox, oy) {
  const v = 1 - u;
  return [
    v * v * e.rx + 2 * v * u * (e.cx + ox * 0.5) + u * u * (e.hx + ox),
    v * v * e.ry + 2 * v * u * (e.cy + oy * 0.5) + u * u * (e.hy + oy),
  ];
}

export function createRoseLayer() {
  const layer = makeCanvas(W, H);
  const g = layer.getContext('2d');
  const speckle = makeSpeckle(512, 512, 0.05, 211);
  const state = new Map();
  const trail = []; // recent cursor positions, so each rose reacts a beat late

  function mouseAt(t, delay) {
    for (let i = trail.length - 1; i >= 0; i--) if (trail[i].t <= t - delay) return trail[i];
    return trail[0] || null;
  }

  // A thorned stem, in the briars' ink.
  function stem(e, grown, ox, oy, alpha) {
    const n = 20, L = [], R = [], C = [], T = [];
    const w0 = 0.75 + e.s / 100;
    for (let i = 0; i <= n; i++) {
      const u = (i / n) * grown;
      const a = quad(e, Math.max(0, u - 0.01), ox, oy), b = quad(e, Math.min(1, u + 0.01), ox, oy), c = quad(e, u, ox, oy);
      let tx = b[0] - a[0], ty = b[1] - a[1];
      const tl = Math.hypot(tx, ty) || 1;
      tx /= tl; ty /= tl;
      const w = (lerp(7, 3, i / n) * w0) / 2;
      C.push(c); T.push([tx, ty]);
      L.push([c[0] - ty * w, c[1] + tx * w]);
      R.push([c[0] + ty * w, c[1] - tx * w]);
    }
    g.globalAlpha = alpha;
    g.fillStyle = '#5c0c13';
    g.beginPath();
    L.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    for (let i = R.length - 1; i >= 0; i--) g.lineTo(...R[i]);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(228,48,56,0.8)';
    g.lineWidth = 1;
    g.beginPath();
    L.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
    // Thorns pop out as the stem passes; they point back toward the root.
    for (const th of e.thorns) {
      const k = E.outBack(clamp((grown - th.u) / 0.12));
      if (k <= 0) continue;
      const i = Math.round((th.u / grown) * n);
      if (i < 0 || i > n) continue;
      const [px, py] = C[i], [tx, ty] = T[i];
      const nx = -ty * th.side, ny = tx * th.side;
      const w = lerp(7, 3, i / n) * w0 * 0.5;
      const bw = w * 0.6 + 1.5, len = (5 + th.len + w) * k;
      const ex = px + nx * w * 0.5, ey = py + ny * w * 0.5;
      const tipX = ex + nx * len - tx * len * th.lean, tipY = ey + ny * len - ty * len * th.lean;
      g.fillStyle = '#6c0f17';
      g.beginPath();
      g.moveTo(ex - tx * bw, ey - ty * bw);
      g.quadraticCurveTo(ex + nx * len * 0.35, ey + ny * len * 0.35, tipX, tipY);
      g.quadraticCurveTo(ex + nx * len * 0.3 + tx * bw * 0.6, ey + ny * len * 0.3 + ty * bw * 0.6, ex + tx * bw, ey + ty * bw);
      g.closePath();
      g.fill();
      g.strokeStyle = 'rgba(228,48,56,0.7)';
      g.lineWidth = 0.7;
      g.beginPath();
      g.moveTo(ex + tx * bw, ey + ty * bw);
      g.quadraticCurveTo(ex + nx * len * 0.3 + tx * bw * 0.6, ey + ny * len * 0.3 + ty * bw * 0.6, tipX, tipY);
      g.stroke();
    }
  }

  function head(e, H0, ax, bloom, wilt, alpha, near) {
    const ref = Math.abs(ax[1]) > 0.97 ? [1, 0, 0] : [0, -1, 0];
    const u = norm(...cross(ref, ax));
    const v = cross(ax, u);
    const S = e.s * lerp(0.62, 1, E.out(bloom));
    const P = (rho, th, zeta) => {
      const c = Math.cos(th), s = Math.sin(th);
      const x = rho * (c * u[0] + s * v[0]) + zeta * ax[0];
      const y = rho * (c * u[1] + s * v[1]) + zeta * ax[1];
      const z = rho * (c * u[2] + s * v[2]) + zeta * ax[2];
      const k = 1 + z / 1400;
      return [H0[0] + x * k, H0[1] + y * k, z];
    };

    // Lit from inside, like the eyes.
    const glow = g.createRadialGradient(H0[0], H0[1], 0, H0[0], H0[1], S * 2.2);
    glow.addColorStop(0, `rgba(150,10,20,${0.2 * bloom * (1 - wilt) * alpha})`);
    glow.addColorStop(1, 'rgba(170,14,24,0)');
    g.globalAlpha = 1;
    g.fillStyle = glow;
    g.fillRect(H0[0] - S * 2.2, H0[1] - S * 2.2, S * 4.4, S * 4.4);
    g.globalAlpha = alpha;

    // Sepals curl back from under the head.
    g.strokeStyle = '#3a0508';
    g.lineCap = 'round';
    g.lineWidth = Math.max(1, S * 0.05);
    for (const sp of e.sepals) {
      g.beginPath();
      for (let i = 0; i <= 6; i++) {
        const l = i / 6;
        const p = P(S * (0.08 + sp.len * l * 0.75), sp.phi, -S * (0.05 + sp.len * l * l * 0.5 * (0.4 + bloom)));
        i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]);
      }
      g.stroke();
    }

    // The dark at the heart of the spiral.
    g.fillStyle = '#1a0105';
    g.beginPath();
    g.arc(H0[0], H0[1], S * 0.16, 0, Math.PI * 2);
    g.fill();

    const parts = [];
    for (const p of e.petals) {
      const ring = RINGS[p.k];
      // Outer rings open first; the core stays tight longest.
      let o = E.inOut(clamp(bloom * 1.5 - (3 - p.k) * 0.16));
      o = clamp(o + near * 0.25 * (p.k / 3)) * (1 - wilt * 0.35);
      const beta = lerp(ring.b0, ring.b1, o) + wilt * 0.35 * (p.k / 3);
      const Lk = S * ring.len * p.len * lerp(0.7, 1, o);
      const r0 = S * ring.r0;
      const reflex = p.k >= 2 ? o * (p.k === 3 ? 0.3 : 0.14) : 0;
      const at = (a, l) => {
        const spread = p.w * (0.4 + 0.6 * Math.sin(Math.min(1, l * 1.7) * Math.PI / 2));
        const th = p.phi + a * spread;
        const l3 = l * l * l;
        const rho = (r0 + Lk * (Math.sin(beta) * l + reflex * l3)) * (1 - 0.05 * a * a);
        const zeta = Lk * (Math.cos(beta) * l - reflex * 1.2 * l3) + Math.sin(a * 2.2 + p.wob) * S * 0.015;
        return P(rho, th, zeta);
      };
      const out = [];
      for (let i = 0; i <= 6; i++) out.push(at(-1, i / 6));
      for (let i = 1; i < 8; i++) {
        const a = -1 + (i / 8) * 2;
        out.push(at(a, 1 - 0.1 * a * a + 0.06 * Math.pow(1 - Math.abs(a), 3) + 0.02 * Math.sin(a * 6 + p.wob)));
      }
      for (let i = 6; i >= 0; i--) out.push(at(1, i / 6));
      // Which face shows: the inside of the cup or the petal's back.
      const c = at(0, 0.6), da = at(0.12, 0.6), db = at(0, 0.72);
      let n = cross([da[0] - c[0], da[1] - c[1], da[2] - c[2]], [db[0] - c[0], db[1] - c[1], db[2] - c[2]]);
      const cc = Math.cos(p.phi), ss = Math.sin(p.phi);
      const inward = [-(cc * u[0] + ss * v[0]) + ax[0] * 0.4, -(cc * u[1] + ss * v[1]) + ax[1] * 0.4, -(cc * u[2] + ss * v[2]) + ax[2] * 0.4];
      if (n[0] * inward[0] + n[1] * inward[1] + n[2] * inward[2] < 0) n = n.map(x => -x);
      const rim = [];
      for (let i = 0; i <= 8; i++) {
        const a = -1 + (i / 8) * 2;
        rim.push(at(a, 1 - 0.1 * a * a + 0.06 * Math.pow(1 - Math.abs(a), 3) + 0.02 * Math.sin(a * 6 + p.wob)));
      }
      const base = at(0, 0.12), top = at(0, 0.97);
      parts.push({ z: c[2] + p.k * 0.6, out, rim, inside: n[2] > 0, k: p.k, base, top });
    }
    parts.sort((a, b) => a.z - b.z);

    g.lineJoin = 'round';
    g.lineCap = 'round';
    for (const p of parts) {
      const depth = p.k / 3;
      let col = p.inside ? mix3(IN_CORE, IN_OUTER, depth) : mix3(BACK_CORE, BACK_OUTER, depth);
      col = mix3(col, DEAD, wilt * 0.85);
      // Deep in shadow where the petal leaves the heart, lit at its rim: the
      // overlapping rims are what make it read as a rose.
      const gr = g.createLinearGradient(p.base[0], p.base[1], p.top[0], p.top[1]);
      if (p.inside) {
        gr.addColorStop(0, rgb(mix3(col, [8, 0, 2], 0.82)));
        gr.addColorStop(0.45, rgb(mix3(col, [8, 0, 2], 0.45)));
        gr.addColorStop(1, rgb(col));
      } else {
        gr.addColorStop(0, rgb(mix3(col, [8, 0, 2], 0.6)));
        gr.addColorStop(1, rgb(col));
      }
      g.fillStyle = gr;
      g.beginPath();
      p.out.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
      g.fill();
      // Ink only along the rim, never down the sides.
      g.strokeStyle = 'rgba(18,0,4,0.85)';
      g.lineWidth = Math.max(1, e.s * 0.03);
      g.beginPath();
      p.rim.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.stroke();
      if (wilt < 0.6) {
        g.strokeStyle = p.inside ? `rgba(236,86,86,${0.5 * (1 - wilt)})` : `rgba(180,36,46,${0.4 * (1 - wilt)})`;
        g.lineWidth = 0.9;
        g.beginPath();
        p.rim.slice(1, -1).forEach(([x, y], i) => (i ? g.lineTo(x + 0.6, y + 1.1) : g.moveTo(x + 0.6, y + 1.1)));
        g.stroke();
      }
    }

    // The heart: a tight spiral, darkest when the rose faces you.
    const face = clamp((ax[2] - 0.2) / 0.6) * clamp(bloom * 1.6 - 0.4);
    if (face > 0) {
      g.strokeStyle = `rgba(14,0,3,${0.85 * face})`;
      g.lineWidth = Math.max(1, e.s * 0.028);
      g.beginPath();
      for (let i = 0; i <= 40; i++) {
        const q = i / 40, th = e.petals[0].phi + q * Math.PI * 3.2, rho = S * (0.015 + 0.17 * q);
        const pt = P(rho, th, S * 0.32 * (1 - q * 0.5));
        i ? g.lineTo(pt[0], pt[1]) : g.moveTo(pt[0], pt[1]);
      }
      g.stroke();
    }
  }

  return {
    // phase(rose) → [age in seconds since it began, closing 0..1]. opt: { mouse }.
    draw(roses, t, phase, opt = {}) {
      if (opt.mouse) trail.push({ t, x: opt.mouse.x, y: opt.mouse.y });
      while (trail.length && (trail[0].t < t - 1 || trail[0].t > t)) trail.shift();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 1;
      g.clearRect(0, 0, W, H);
      let any = false;
      for (const e of roses) {
        const [age, close] = phase(e);
        if (age <= 0 || close >= 1) { state.delete(e); continue; }
        any = true;
        const grown = E.out(clamp(age / e.grow)) * (1 - E.in(clamp((close - 0.45) / 0.55)));
        const bloom = clamp((age - e.grow * 0.8) / e.bloom);
        const watch = clamp((age - e.grow * 0.8 - e.bloom * 0.75) / 0.9) * (1 - clamp(close / 0.35));
        const wilt = E.inOut(clamp(close / 0.6));
        const alpha = clamp(age / 0.3) * (1 - clamp((close - 0.8) / 0.2));

        // Sway, more at the head than the root.
        const ox = Math.sin(t * 0.7 + e.sway) * 6, oy = Math.cos(t * 0.53 + e.sway) * 3;
        const tip = quad(e, grown, ox, oy);
        const pre = quad(e, Math.max(0, grown - 0.04), ox, oy);
        const idle = norm(tip[0] - pre[0], tip[1] - pre[1], Math.hypot(tip[0] - pre[0], tip[1] - pre[1]) * 0.6);

        // Where it wants to look: the cursor (a beat late), or straight out at you.
        const m = opt.mouse ? mouseAt(t, e.delay) || opt.mouse : null;
        const look = m ? norm(m.x - tip[0], m.y - tip[1], VIEW_Z) : [0, 0, 1];
        const droop = norm(idle[0] * 0.4, Math.abs(idle[1]) + 0.9, 0.1);
        let want = norm(...mix3(idle, look, watch));
        if (wilt > 0) want = norm(...mix3(want, droop, wilt));
        let st = state.get(e);
        if (!st || t < st.t - 0.5) { st = { t, a: idle }; state.set(e, st); }
        const dt = clamp(t - st.t, 0, 0.1);
        st.t = t;
        st.a = norm(...mix3(st.a, want, 1 - Math.exp(-dt / e.tau)));

        // Leaning in, and opening wider, when the cursor comes close.
        let near = 0, hx = tip[0], hy = tip[1];
        if (m && watch > 0) {
          const d = Math.hypot(m.x - hx, m.y - hy);
          near = clamp(1 - d / 260) * watch;
          if (d > 1) { hx += ((m.x - hx) / d) * 14 * near; hy += ((m.y - hy) / d) * 14 * near; }
        }
        stem(e, grown, ox + (hx - tip[0]), oy + (hy - tip[1]), alpha);
        if (grown > 0.78) head(e, [hx, hy], st.a, bloom, wilt, alpha * clamp((grown - 0.78) / 0.15), near);
      }
      if (any) {
        // Xerox grit, fixed in place: the print, not the signal.
        g.globalAlpha = 0.3;
        g.globalCompositeOperation = 'destination-out';
        for (let y = -53; y < H; y += 512) for (let x = -17; x < W; x += 512) g.drawImage(speckle, x, y);
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = 1;
      }
      return any ? layer : null;
    },
  };
}
