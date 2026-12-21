// Small pieces of the VANTA kit: stickers, stamps, slab buttons, the stepper,
// ransom letters, the wax seal and the starburst.
import { rnd } from '../lib/rand.js';
import { Icon } from './Icon.jsx';
import { VMark } from './VMark.jsx';

export function Sticker({ children, tilt = -4, className = '' }) {
  return <span className={`sticker ${className}`} style={{ '--tilt': `${tilt}deg` }}>{children}</span>;
}

export function Stamp({ children, tilt = -8, slam = true, className = '', style }) {
  return <span className={`stamp ${slam ? 'slam' : ''} ${className}`} style={{ '--tilt': `${tilt}deg`, ...style }}>{children}</span>;
}

// A red slab with a hard shadow. The shadow sits on the button and the slanted
// face is clipped inside it, so the clip never eats the shadow.
export function Slab({ children, variant = 'primary', arrow = true, className = '', ...rest }) {
  return (
    <button type="button" className={`slab slab-${variant} ${className}`} {...rest}>
      <span className="slab-face">
        <span className="slab-label">{children}</span>
        {arrow && <Icon name="arrow" size={18} />}
      </span>
    </button>
  );
}

export function Stepper({ step, labels }) {
  return (
    <ol className="stepper" aria-label={`Step ${step + 1} of ${labels.length}`}>
      {labels.map((l, i) => (
        <li key={l} className={i < step ? 'done' : i === step ? 'on' : ''}>
          <span className="seg" />
          <span className="lab">{l}</span>
        </li>
      ))}
    </ol>
  );
}

// Each letter cut from a different page.
const CUTS = ['paper', 'red', 'ink', 'paper', 'red', 'paper', 'ink', 'red'];
const FACES = ['a', 'b', 'c', 'd'];
export function Ransom({ word, seed = 3 }) {
  return (
    <span className="ransom" aria-label={word}>
      {[...word].map((ch, i) => {
        const r = rnd(i, seed);
        const cut = CUTS[Math.floor(rnd(i, seed + 1) * CUTS.length)];
        const face = FACES[Math.floor(rnd(i, seed + 2) * FACES.length)];
        return (
          <span key={i} aria-hidden="true" className={`cut cut-${cut} face-${face}`}
            style={{ '--r': `${(r - 0.5) * 12}deg`, '--y': `${(rnd(i, seed + 3) - 0.5) * 0.12}em` }}>
            {ch}
          </span>
        );
      })}
    </span>
  );
}

// Red wax, pressed with the V. Irregular rim from a seeded blob.
function blob(n = 22, seed = 7) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = 46 + (rnd(i, seed) - 0.5) * 7;
    pts.push(`${(50 + Math.cos(a) * r).toFixed(1)},${(50 + Math.sin(a) * r).toFixed(1)}`);
  }
  return pts.join(' ');
}
const BLOB = blob();
export function WaxSeal({ size = 72, className = '' }) {
  return (
    <span className={`wax ${className}`} style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 100 100" width={size} height={size}>
        <defs>
          <radialGradient id="waxg" cx="38%" cy="34%" r="70%">
            <stop offset="0" stopColor="#e0283f" />
            <stop offset="0.55" stopColor="#b10d27" />
            <stop offset="1" stopColor="#6a0614" />
          </radialGradient>
        </defs>
        <polygon points={BLOB} fill="url(#waxg)" stroke="#5a0511" strokeWidth="1.5" />
        <circle cx="50" cy="50" r="31" fill="none" stroke="#7d0718" strokeWidth="3" />
        <circle cx="50" cy="50" r="31" fill="none" stroke="#ff5a6a" strokeOpacity="0.35" strokeWidth="1" transform="translate(-1 -1)" />
        <g transform="translate(29 30) scale(0.42)">
          <polygon points="6,10 33,10 50,60 67,10 94,10 50,94" fill="#7d0718" transform="translate(2 2)" />
          <polygon points="6,10 33,10 50,60 67,10 94,10 50,94" fill="#d81c35" />
        </g>
        <ellipse cx="36" cy="30" rx="12" ry="6" fill="#fff" opacity="0.16" transform="rotate(-30 36 30)" />
      </svg>
    </span>
  );
}

export function Burst({ size = 48, points = 12, color = '#000', className = '', style }) {
  const pts = [];
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 ? 26 + rnd(i, 5) * 8 : 48;
    pts.push(`${(50 + Math.cos(a) * r).toFixed(1)},${(50 + Math.sin(a) * r).toFixed(1)}`);
  }
  return (
    <svg className={className} style={style} width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <polygon points={pts.join(' ')} fill={color} />
    </svg>
  );
}

export function Favicon({ size = 14 }) {
  return <VMark size={size} />;
}
