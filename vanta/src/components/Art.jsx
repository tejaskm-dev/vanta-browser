// The red panel's pictures, one per step: generated cut-paper art
// (design/vanta-art/raw, cut by tools/cut-art.py) with code-driven motion.
import { T_VANTA } from '@intro/vanta.js';
import { VMark } from './VMark.jsx';
import envelopeArt from '../assets/ui/onboard/envelope.webp';
import badgeArt from '../assets/ui/onboard/badge.webp';
import windowsArt from '../assets/ui/onboard/windows.webp';
import burstArt from '../assets/ui/onboard/burst.webp';
import dialArt from '../assets/ui/onboard/dial.webp';
import { FEED } from '../lib/staged.js';
import { rnd } from '../lib/rand.js';

export function Envelope({ open }) {
  return (
    <div className={`env ${open ? 'open' : ''}`}>
      <div className="env-card">
        <VMark size={64} paper shadow />
        <span className="display">Admit one</span>
        <span className="env-rule" />
      </div>
      <img className="env-img" src={envelopeArt} alt="" draggable={false} />
    </div>
  );
}

export function NameTag({ name }) {
  const n = name.trim();
  const size = n.length > 14 ? 34 : n.length > 9 ? 44 : 56;
  return (
    <div className="tag">
      <img className="tag-img" src={badgeArt} alt="" draggable={false} />
      <div className="tag-top">
        <span className="display">Hello</span>
        <small>my name is</small>
      </div>
      <div className="tag-name display" style={{ fontSize: size }}>
        {n || <span className="tag-blank">_ _ _ _ _</span>}
      </div>
    </div>
  );
}

export function ImportArt({ phase }) {
  const pulling = phase === 'importing';
  const done = phase === 'done';
  return (
    <div className={`imp-art ${pulling ? 'pulling' : ''} ${done ? 'done' : ''}`}>
      <img className="imp-wins" src={windowsArt} alt="" draggable={false} />
      <img className="imp-v" src={burstArt} alt="" draggable={false} />
      {pulling && (
        <div className="imp-stream" aria-hidden="true">
          {FEED.map((q, i) => (
            <span key={q} className={`strip ${i === 6 || i === 12 ? 'caught' : ''}`} style={{ '--d': `${i * 0.27}s`, '--y': `${Math.round(rnd(i, 4) * 220 - 110)}px` }}>{q}</span>
          ))}
        </div>
      )}
    </div>
  );
}

// The loader slows through the stall and stops when he reaches the keyboard.
function spin(t) {
  const { stall, freeze } = T_VANTA;
  const D = freeze - stall, v = 5.2;
  if (t <= stall) return t * v;
  const tau = Math.min(t, freeze) - stall;
  return stall * v + v * (tau - (tau * tau) / (2 * D));
}

export function SetupArt({ t }) {
  const a = (spin(Math.max(0, t)) * 180) / Math.PI;
  const his = t >= T_VANTA.type;
  return (
    <div className="setup-art">
      <img className="ring" src={dialArt} alt="" draggable={false} style={{ transform: `rotate(${a}deg)` }} />
      <VMark size={170} paper shadow dim={his} />
    </div>
  );
}
