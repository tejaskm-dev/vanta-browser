// Finishing setup, on the intro's clock. At the freeze, the last row's label
// is deleted by someone else, and replaced.
import { T_VANTA } from '@intro/vanta.js';
import { LINES } from '@intro/script.js';
import { kf, clamp, E, lerp } from '@intro/core.js';
import { Sticker } from '../components/Bits.jsx';
import { Icon } from '../components/Icon.jsx';
import { useSetupClock } from '../components/Takeover.jsx';
import { TOTAL } from '../lib/staged.js';

const V = T_VANTA;
const ROW = 62;

function label(t, orig) {
  if (t < V.freeze) return { text: orig, his: false };
  if (t < V.type) {
    const k = Math.max(0, orig.length - Math.floor(((t - V.freeze) / (V.delEnd - V.freeze)) * orig.length));
    return { text: orig.slice(0, k), his: false, caret: true };
  }
  const steps = [0, 0.11, 0.2, 0.27, 0.5, 0.6, 0.68, 0.8];
  let k = 0;
  for (let i = 0; i < steps.length; i++) if (t - V.type >= steps[i]) k = i + 1;
  return { text: LINES.notYet.slice(0, k), his: true, caret: true };
}

function Mark({ state, t, at }) {
  if (state === 'done') {
    const u = clamp((t - at) / 0.38);
    const c = clamp((t - at - 0.1) / 0.32);
    return (
      <span className="mk done" style={{ transform: `scale(${lerp(0.6, 1, E.outBack(u))})`, opacity: clamp(u * 3) }}>
        <svg viewBox="0 0 24 24" width="16" height="16"><path d="M5 12.5l4.5 4.5L19 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeDasharray="22" strokeDashoffset={22 * (1 - c)} /></svg>
      </span>
    );
  }
  if (state === 'active') {
    const { stall, freeze } = V;
    const D = freeze - stall, v = 5.2;
    const tau = Math.min(t, freeze) - stall;
    const a = t <= stall ? t * v : stall * v + v * (tau - (tau * tau) / (2 * D));
    return (
      <span className="mk active">
        <svg viewBox="0 0 28 28" width="26" height="26" style={{ transform: `rotate(${(a * 180) / Math.PI}deg)` }}>
          <circle cx="14" cy="14" r="11" fill="none" stroke="rgba(242,240,235,.1)" strokeWidth="2.4" />
          <circle cx="14" cy="14" r="11" fill="none" stroke="var(--red-hot)" strokeWidth="2.4" strokeDasharray="21 48" strokeLinecap="square" />
        </svg>
      </span>
    );
  }
  return <span className="mk pending" />;
}

export function StepSetup({ data }) {
  const t = Math.max(0, useSetupClock());
  const rows = [
    ['Invitation verified', data.code || 'UMBRA-713'],
    ['Profile created', data.name || 'Guest'],
    ['History imported', `${TOTAL.toLocaleString('en-US')} items`],
    ['Opening VANTA', null],
  ];
  const { done } = V;
  const active = kf(t, [[0, 0], [done[0] + 0.25, 0, 'inOut'], [done[0] + 0.7, 1], [done[1] + 0.25, 1, 'inOut'], [done[1] + 0.7, 2], [done[2] + 0.25, 2, 'inOut'], [done[2] + 0.7, 3]]);
  const pct = Math.floor(kf(t, [[0.4, 0, 'out'], [done[0], 22, 'out'], [done[1], 48, 'out'], [done[2], 73, 'out'], [6.2, 98], [V.stall, 99]]));
  const last = label(t, rows[3][0]);
  const blink = 0.5 + 0.5 * Math.cos((t - (last.his ? V.type : V.freeze)) * (last.his ? 6 : 7));

  return (
    <div className="step step-setup">
      <div className="sink">
        <Sticker tilt={2}>Step 4 of 4</Sticker>
        <h1 className="display h">Finishing setup</h1>
        <p className="sub">Your invitation checked out. This only takes a moment.</p>
      </div>

      <ol className="setup-rows" style={{ '--row': `${ROW}px` }}>
        <span className="hl sink" style={{ transform: `translateY(${active * ROW}px)`, opacity: clamp((t - 0.6) / 0.6) }} />
        {rows.map(([text, chip], i) => {
          const isDone = i < 3 && t >= done[i];
          const isActive = !isDone && (i === 0 || t >= done[i - 1]);
          const state = isDone ? 'done' : isActive ? 'active' : 'pending';
          const enter = E.out(clamp((t - 0.45 - i * 0.12) / 0.6));
          const mine = i === 3 && last.his;
          return (
            <li key={i} className={`srow ${state}`} style={{ opacity: enter, transform: `translateY(${(1 - enter) * 10}px)` }}>
              <span className="sink"><Mark state={state} t={t} at={done[i] ?? 0} /></span>
              {mine ? (
                <span className="his">
                  {last.text}
                  <i className="his-caret" style={{ opacity: blink }} />
                </span>
              ) : (
                <span className="srow-l sink">
                  {i === 3 ? last.text : text}
                  {i === 3 && last.caret && <i className="caret-red" style={{ opacity: blink }} />}
                </span>
              )}
              {chip && <span className="chip sink">{chip}</span>}
            </li>
          );
        })}
      </ol>

      <div className="setup-prog sink">
        <div className="setup-prog-top"><span>Setting up your browser</span><b>{pct}%</b></div>
        <div className="bar"><span style={{ width: `${pct}%` }} className={t >= V.freeze ? 'still' : ''} /></div>
      </div>
    </div>
  );
}
