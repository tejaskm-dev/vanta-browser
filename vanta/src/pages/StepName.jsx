import { useEffect, useRef, useState } from 'react';
import { Sticker, Slab } from '../components/Bits.jsx';
import { useToast } from '../components/Toast.jsx';

const MAX = 24;

export function StepName({ data, setData, next, back }) {
  const [name, setName] = useState(data.name || '');
  const ref = useRef(null);
  const toast = useToast();
  useEffect(() => {
    const h = setTimeout(() => ref.current?.focus({ preventScroll: true }), 650);
    return () => clearTimeout(h);
  }, []);
  const ok = name.trim().length > 0;
  const submit = () => {
    if (!ok) { ref.current?.focus(); return; }
    if (/^(count\s+)?(dracula|vlad)/i.test(name.trim())) { toast('That name is taken.'); return; }
    next();
  };
  return (
    <div className="step step-name">
      <Sticker tilt={3}>Step 2 of 4</Sticker>
      <h1 className="display h">What should VANTA call you?</h1>
      <p className="sub">This is how your browser will greet you.</p>
      <label className="field">
        <span className="sr-only">Your name</span>
        <input ref={ref} value={name} maxLength={MAX} placeholder="Your name" autoComplete="off" spellCheck={false}
          onChange={e => { setName(e.target.value); setData(d => ({ ...d, name: e.target.value })); }}
          onKeyDown={e => { if (e.key === 'Enter') submit(); }} />
        <span className="count">{name.length}/{MAX}</span>
      </label>
      <div className="actions">
        <Slab onClick={submit} className={ok ? 'ready' : ''}>Continue</Slab>
        <button type="button" className="link quiet" onClick={back}>Back</button>
      </div>
    </div>
  );
}
