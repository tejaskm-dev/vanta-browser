// Slight motion over the New Tab wallpapers (styles/wallmotion.css).
// Built for slow machines: a handful of small elements that only move and fade,
// so the page never repaints the wallpaper itself. Off when the system asks for
// reduced motion, while Energy Saver is on, or when "Animate background" is off.
import { useLayoutEffect, useRef } from 'react';

// Inline SVG bits, drawn in the wallpapers' cut-paper style.
const Bat = ({ flip }) => (
  <svg className={`wm-bat-svg ${flip ? 'flip' : ''}`} viewBox="-30 -14 60 28" aria-hidden="true">
    <g className="wm-wing l"><path d="M-3-2C-9-9-18-10-28-6c4 1 6 4 6 7 3-2 6-2 8 1 2-3 6-3 8-1 1-2 2-3 3-3z" /></g>
    <g className="wm-wing r"><path d="M3-2C9-9 18-10 28-6c-4 1-6 4-6 7-3-2-6-2-8 1-2-3-6-3-8-1-1-2-2-3-3-3z" /></g>
    <path d="M0-7l2 3c2 1 2 5 0 8L0 6l-2-2c-2-3-2-7 0-8z" />
  </svg>
);

const Petal = () => (
  <svg className="wm-petal-svg" viewBox="0 0 24 20" aria-hidden="true">
    <defs>
      <radialGradient id="wm-petal" cx="40%" cy="35%" r="75%">
        <stop offset="0" stopColor="#b3122f" />
        <stop offset="0.65" stopColor="#7d0a1f" />
        <stop offset="1" stopColor="#4a0613" />
      </radialGradient>
    </defs>
    <path d="M2 11C1 5 7 1 13 2c6 1 10 5 9 10-1 5-7 8-12 7C5 18 2 15 2 11z" fill="url(#wm-petal)" />
    <path d="M6 12c3-1 7-1 11 1" fill="none" stroke="rgba(0,0,0,0.25)" strokeWidth="0.8" />
  </svg>
);

const Shard = ({ red }) => (
  <svg className="wm-shard-svg" viewBox="0 0 40 40" aria-hidden="true">
    <path d="M2 34L38 4 26 38z" fill={red ? '#c8102e' : '#141416'} stroke={red ? 'rgba(0,0,0,0.35)' : 'rgba(255,255,255,0.1)'} strokeWidth="1" />
  </svg>
);

// Places a child on the wallpaper picture itself: x, y and size are percentages
// of the picture's width, whatever part of it the window crops.
const At = ({ x, y, w, className, children, style }) => (
  <span className={`wm-at ${className || ''}`} style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, ...style }}>{children}</span>
);

// Each scene has parts pinned to the picture (art) and parts that roam the
// visible window (free).
const crimson = {
  art: (
    <>
      <At x={11} y={14} w={2.6} className="wm-drift d1"><Shard /></At>
      <At x={22.5} y={31} w={1.6} className="wm-drift d2"><Shard red /></At>
      <At x={86} y={40} w={2.2} className="wm-drift d3"><Shard /></At>
      <At x={79} y={86} w={2.8} className="wm-drift d4"><Shard /></At>
      <At x={14} y={83} w={1.8} className="wm-drift d5"><Shard red /></At>
      <At x={4} y={63} w={22} className="wm-slice s1" />
      <At x={72} y={27} w={17} className="wm-slice s2" />
    </>
  ),
};

const nightfall = {
  art: (
    <>
      <At x={88.3} y={22} w={36} className="wm-moon" />
      <At x={69.5} y={77.4} w={2.4} className="wm-clock" />
    </>
  ),
  free: (
    <>
      <span className="wm-lane l1"><Bat /></span>
      <span className="wm-lane l2"><Bat flip /></span>
    </>
  ),
};

const letters = {
  art: (
    <>
      <At x={14.6} y={21} w={1.7} className="wm-glint g1" />
      <At x={86.4} y={7.4} w={1.7} className="wm-glint g2" />
      <At x={80.9} y={92.6} w={1.7} className="wm-glint g3" />
    </>
  ),
  free: ['p1', 'p2', 'p3', 'p4'].map(p => (
    <span key={p} className={`wm-fall ${p}`}><span className="wm-sway"><Petal /></span></span>
  )),
};

const SCENES = { crimson, nightfall, letters };

export function WallMotion({ id }) {
  const ref = useRef(null);
  // Size the picture box the way background-size: cover does, so the glows sit
  // on the moon and the seals at any window size. Runs only on resize.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const fit = () => {
      const { width: w, height: h } = el.getBoundingClientRect();
      const aw = Math.max(w, (h * 16) / 9);
      el.style.setProperty('--aw', `${aw}px`);
      el.style.setProperty('--ah', `${(aw * 9) / 16}px`);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const scene = SCENES[id];
  return (
    <div className={`wm wm-${id}`} ref={ref} aria-hidden="true">
      {scene && <div className="wm-art">{scene.art}</div>}
      {scene?.free}
    </div>
  );
}
