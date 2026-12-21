// The invitation code: five letters, a dash, three digits, each in its own
// slanted cell. One real input underneath takes typing and pasting.
import { forwardRef, useState } from 'react';
import { LETTERS, LENGTH, sanitize } from '../lib/invites.js';

const PLACEHOLDER = 'UMBRA713';

export const CodeInput = forwardRef(function CodeInput({ value, onChange, onSubmit, state = 'idle', disabled }, ref) {
  const [focused, setFocused] = useState(false);
  const [nudge, setNudge] = useState(0);

  const onInput = e => {
    const raw = e.target.value;
    const next = sanitize(raw);
    // A character that did not fit its slot: shake the cell it was meant for.
    if (raw.replace(/[^A-Za-z0-9]/g, '').length > next.length && next.length < LENGTH) setNudge(n => n + 1);
    onChange(next);
  };

  const cells = [];
  for (let i = 0; i < LENGTH; i++) {
    if (i === LETTERS) cells.push(<span key="dash" className="code-dash" aria-hidden="true">–</span>);
    const ch = value[i];
    const active = focused && !disabled && i === Math.min(value.length, LENGTH - 1) && state !== 'ok';
    cells.push(
      <span key={active ? `n${nudge}` : i} className={`cell ${ch ? 'filled' : ''} ${active ? 'active' : ''} ${active && nudge ? 'nudge' : ''}`}
        style={{ '--i': i }}>
        <span className="glyph">{ch || <span className="ph">{PLACEHOLDER[i]}</span>}</span>
        {active && !ch && <span className="caret" />}
      </span>,
    );
  }

  return (
    <div className={`code code-${state}`}>
      {cells}
      <input ref={ref} className="code-input" value={value} onChange={onInput}
        onKeyDown={e => { if (e.key === 'Enter') onSubmit?.(); }}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        maxLength={12} autoComplete="off" autoCorrect="off" autoCapitalize="characters" spellCheck={false}
        aria-label="Invitation code, five letters then three numbers" aria-invalid={state === 'bad'} disabled={disabled} />
    </div>
  );
});
