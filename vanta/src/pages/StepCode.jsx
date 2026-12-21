import { useEffect, useRef, useState } from 'react';
import { sound } from '@intro/sound.js';
import { AnimatePresence, motion } from 'motion/react';
import { Sticker, Slab, Ransom, WaxSeal } from '../components/Bits.jsx';
import { CodeInput } from '../components/CodeInput.jsx';
import { LENGTH, check, format, sanitize } from '../lib/invites.js';

const MSG = {
  short: 'Five letters, then three numbers. It’s all on the card.',
  bad: 'That code isn’t on the guest list. Check the card in your envelope.',
  ok: 'You’re on the list.',
};

export function StepCode({ data, setData, setUi, next }) {
  const [code, setCode] = useState(data.code ? sanitize(data.code) : '');
  const [state, setState] = useState('idle');
  const [msg, setMsg] = useState('');
  const [help, setHelp] = useState(false);
  const input = useRef(null);
  const timers = useRef([]);

  useEffect(() => {
    const h = setTimeout(() => input.current?.focus({ preventScroll: true }), 700);
    return () => { clearTimeout(h); timers.current.forEach(clearTimeout); };
  }, []);

  const later = (fn, ms) => timers.current.push(setTimeout(fn, ms));

  const change = v => {
    setCode(v);
    if (state === 'bad') { setState('idle'); setMsg(''); }
  };

  const submit = () => {
    if (state === 'checking' || state === 'ok') return;
    if (code.length < LENGTH) {
      sound.event('code-bad');
      setState('bad');
      setMsg(MSG.short);
      input.current?.focus();
      return;
    }
    setState('checking');
    setMsg('');
    later(() => {
      if (!check(code)) {
        sound.event('code-bad');
        setState('bad');
        setMsg(MSG.bad);
        input.current?.focus();
        return;
      }
      sound.event('code-ok');
      setState('ok');
      setMsg(MSG.ok);
      setData(d => ({ ...d, code: format(code) }));
      setUi(u => ({ ...u, envelope: true }));
      later(next, 1900);
    }, 700);
  };

  return (
    <div className="step step-code">
      <Sticker>Step 1 of 4</Sticker>
      <h1 className="display h">Enter your <Ransom word="invitation" /> code</h1>
      <p className="sub">It’s printed on the card inside your envelope.</p>

      <div className="code-row" onClick={() => input.current?.focus()}>
        <CodeInput ref={input} value={code} onChange={change} onSubmit={submit} state={state} disabled={state === 'ok'} />
        <AnimatePresence>
          {state === 'ok' && (
            <motion.span className="code-seal" initial={{ scale: 2.6, rotate: -40, opacity: 0 }} animate={{ scale: 1, rotate: -10, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 700, damping: 18 }}>
              <WaxSeal size={84} />
            </motion.span>
          )}
        </AnimatePresence>
      </div>

      <p className={`msg msg-${state}`} role={state === 'bad' ? 'alert' : 'status'}>{msg || '\u00a0'}</p>

      <div className="actions">
        <Slab onClick={submit} disabled={state === 'checking' || state === 'ok'} className={code.length === LENGTH ? 'ready' : ''}>
          {state === 'checking' ? 'Checking' : state === 'ok' ? 'Accepted' : 'Continue'}
        </Slab>
        <button type="button" className="link" aria-expanded={help} onClick={() => setHelp(h => !h)}>Need help finding your code?</button>
      </div>
      <AnimatePresence>
        {help && (
          <motion.p className="help" initial={{ opacity: 0, y: -6, height: 0 }} animate={{ opacity: 1, y: 0, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
            Open the envelope you were given. The code is on the card under the wax seal: five letters, a dash, then three numbers.
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
