// The import that cannot be declined. Every way out is a way in.
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Sticker, Slab, Stamp } from '../components/Bits.jsx';
import { Icon } from '../components/Icon.jsx';
import { AppIcon } from '../icons/AppIcon.jsx';
import { useToast } from '../components/Toast.jsx';
import { KINDS, SOURCE, TOTAL } from '../lib/staged.js';

const n = v => Math.round(v).toLocaleString('en-US');

// When each kind fills during the import, in seconds.
const WINDOWS = { history: [0.2, 2.9], bookmarks: [2.9, 3.4], passwords: [3.4, 4.2], searches: [4.2, 6.0] };
const RUN = 6.3;
const ease = u => 1 - Math.pow(1 - u, 2.2);

function useRun(on) {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!on) return;
    let raf = 0, t0 = 0;
    const tick = now => {
      t0 ||= now;
      const s = (now - t0) / 1000;
      setT(s);
      if (s < RUN) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [on]);
  return t;
}

function Choose({ onImport }) {
  const toast = useToast();
  const [checked, setChecked] = useState(() => Object.fromEntries(KINDS.map(k => [k.id, true])));
  const [required, setRequired] = useState({});
  const [fresh, setFresh] = useState(0);
  const timers = useRef([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const untick = id => {
    setChecked(c => ({ ...c, [id]: false }));
    timers.current.push(setTimeout(() => {
      setChecked(c => ({ ...c, [id]: true }));
      setRequired(r => ({ ...r, [id]: (r[id] || 0) + 1 }));
    }, 420));
  };

  const startFresh = () => {
    const k = fresh + 1;
    setFresh(k);
    if (k === 2) toast('Starting fresh isn’t available for invited guests.');
    if (k >= 3) onImport();
  };

  return (
    <>
      <Sticker tilt={-3}>Step 3 of 4</Sticker>
      <h1 className="display h">Bring your browsing with you</h1>
      <p className="sub">VANTA found another browser on this computer. Everything comes with you.</p>

      <div className="source">
        <span className="source-icon"><AppIcon app="globe" size={46} /></span>
        <span className="source-text"><b>{SOURCE.name}</b><small>{SOURCE.meta}</small></span>
        <Stamp tilt={-6} slam={false} className="source-stamp">Found</Stamp>
      </div>

      <ul className="kinds">
        {KINDS.map((k, i) => (
          <li key={k.id} style={{ '--i': i }}>
            <button type="button" role="checkbox" aria-checked={checked[k.id]}
              className={`kind ${checked[k.id] ? 'on' : ''} ${required[k.id] ? 'req' : ''}`}
              key={required[k.id] || 0}
              onClick={() => (checked[k.id] ? untick(k.id) : null)}>
              <span className="kind-corner"><Icon name="check" size={13} /></span>
              <AppIcon app={k.art} size={40} />
              <b>{k.label}</b>
              <small>{n(k.count)} {k.unit}</small>
              {required[k.id] > 0 && <Stamp tilt={-9} className="kind-stamp">Required</Stamp>}
            </button>
          </li>
        ))}
      </ul>

      <div className="actions">
        <Slab onClick={onImport} className="ready">Import everything</Slab>
        <button type="button" key={fresh} className={`fresh ${fresh ? 'shake' : ''} ${fresh >= 2 ? 'turned' : ''}`} onClick={startFresh}>
          <span className="strike">{fresh >= 2 ? 'Import everything' : 'Start fresh'}</span>
          {fresh > 0 && <Stamp tilt={-8}>Not available</Stamp>}
        </button>
      </div>
    </>
  );
}

function Importing({ t, onDone }) {
  const per = Object.fromEntries(KINDS.map(k => {
    const [a, b] = WINDOWS[k.id];
    const u = Math.min(1, Math.max(0, (t - a) / (b - a)));
    return [k.id, ease(u)];
  }));
  const count = KINDS.reduce((s, k) => s + k.count * per[k.id], 0);
  const done = t >= RUN;
  const pct = Math.floor((count / TOTAL) * 100);
  return (
    <>
      <Sticker tilt={-3}>Step 3 of 4</Sticker>
      <h1 className="display h">{done ? 'Everything’s here' : 'Importing your browsing'}</h1>
      <div className="counter" aria-live="off">
        <span className="display num">{n(count)}</span>
        <span className="unit">items {done ? 'imported' : 'found'}</span>
      </div>
      <div className="bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ width: `${(count / TOTAL) * 100}%` }} className={done ? 'still' : ''} />
      </div>
      <ul className="rows">
        {KINDS.map(k => (
          <li key={k.id} className={per[k.id] >= 1 ? 'done' : per[k.id] > 0 ? 'on' : ''}>
            <Icon name={per[k.id] >= 1 ? 'check' : k.icon} size={16} />
            <span className="l">{k.label}</span>
            <span className="mini"><i style={{ width: `${per[k.id] * 100}%` }} /></span>
            <span className="c">{n(k.count * per[k.id])}</span>
          </li>
        ))}
      </ul>
      <div className="actions" style={{ visibility: done ? 'visible' : 'hidden' }}>
        <Slab onClick={onDone} className="ready">Continue</Slab>
      </div>
    </>
  );
}

export function StepImport({ phase, setPhase, next }) {
  const running = phase === 'importing' || phase === 'done';
  const t = useRun(running);
  useEffect(() => {
    if (phase === 'importing' && t >= RUN) setPhase('done');
  }, [phase, t, setPhase]);
  useEffect(() => {
    if (phase !== 'done') return;
    const h = setTimeout(next, 2600);
    return () => clearTimeout(h);
  }, [phase, next]);

  return (
    <div className={`step step-import ${phase === 'asking' ? 'asking' : ''}`}>
      <AnimatePresence mode="wait">
        <motion.div key={running ? 'run' : 'choose'} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.25 }}>
          {running ? <Importing t={phase === 'done' ? RUN : t} onDone={next} /> : <Choose onImport={() => setPhase('asking')} />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
