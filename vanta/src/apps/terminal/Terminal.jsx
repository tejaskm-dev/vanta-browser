// Terminal: GNOME Terminal on Ubuntu, running VANTA's small bash. Several
// sessions can share one tab, the way GNOME Terminal's own tabs work.
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from '../../components/Icon.jsx';
import { B } from '../../browser/store.js';
import { openMenu } from '../../browser/BrowserChrome.jsx';
import { isMac } from '../../lib/native.js';
import { Shell, strip } from './shell.js';

const MAX_LINES = 2000;
const EMPTY = { fg: null, bg: null, b: false, d: false, i: false, u: false, r: false };

// ANSI SGR → runs of { text, s }. State carries across writes.
function sgr(codes, s) {
  const n = { ...s };
  const list = codes.length ? codes : [0];
  for (let k = 0; k < list.length; k++) {
    const c = list[k];
    if (c === 0) Object.assign(n, EMPTY);
    else if (c === 1) n.b = true;
    else if (c === 2) n.d = true;
    else if (c === 3) n.i = true;
    else if (c === 4) n.u = true;
    else if (c === 7) n.r = true;
    else if (c === 22) { n.b = false; n.d = false; }
    else if (c === 23) n.i = false;
    else if (c === 24) n.u = false;
    else if (c === 27) n.r = false;
    else if (c >= 30 && c <= 37) n.fg = c - 30;
    else if (c === 39) n.fg = null;
    else if (c >= 40 && c <= 47) n.bg = c - 40;
    else if (c === 49) n.bg = null;
    else if (c >= 90 && c <= 97) n.fg = c - 90 + 8;
    else if (c >= 100 && c <= 107) n.bg = c - 100 + 8;
    else if ((c === 38 || c === 48) && list[k + 1] === 5) { n[c === 38 ? 'fg' : 'bg'] = list[k + 2] % 16; k += 2; }
  }
  return n;
}

function styleOf(s) {
  if (s === EMPTY) return undefined;
  let fg = s.fg, bg = s.bg;
  if (s.b && fg != null && fg < 8) fg += 8; // bold is bright, as GNOME Terminal ships
  if (s.r) [fg, bg] = [bg ?? 'bg', fg ?? 'fg'];
  const st = {};
  if (fg != null) st.color = fg === 'bg' ? 'var(--t-bg)' : `var(--t${fg})`;
  if (bg != null) st.background = bg === 'fg' ? 'var(--t-fg)' : `var(--t${bg})`;
  if (s.b) st.fontWeight = 700;
  if (s.d) st.opacity = 0.6;
  if (s.i) st.fontStyle = 'italic';
  if (s.u) st.textDecoration = 'underline';
  return st;
}

class Screen {
  constructor() { this.lines = [[]]; this.s = EMPTY; this.v = 0; }
  write(text) {
    const parts = text.split(/(\x1b\[[0-9;]*m)/);
    for (const part of parts) {
      if (!part) continue;
      const m = /^\x1b\[([0-9;]*)m$/.exec(part);
      if (m) { const s = sgr(m[1] ? m[1].split(';').map(Number) : [], this.s); this.s = s.fg == null && s.bg == null && !s.b && !s.d && !s.i && !s.u && !s.r ? EMPTY : s; continue; }
      const rows = part.replace(/\r\n/g, '\n').replace(/\t/g, '        ').split('\n');
      rows.forEach((row, i) => {
        if (i > 0) this.lines.push([]);
        if (row) this.lines[this.lines.length - 1].push({ text: row, s: this.s });
      });
    }
    if (this.lines.length > MAX_LINES) this.lines = this.lines.slice(-MAX_LINES);
    this.v++;
  }
  clear() { this.lines = [[]]; this.v++; }
}

const Line = memo(function Line({ runs }) {
  if (!runs.length) return <div className="t-line">{'\u200b'}</div>;
  return <div className="t-line">{runs.map((r, i) => <span key={i} style={styleOf(r.s)}>{r.text}</span>)}</div>;
});

// Every finished line; the last one is where the prompt sits.
const Output = memo(function Output({ lines }) {
  return lines.slice(0, -1).map((runs, i) => <Line key={i} runs={runs} />);
});

function Session({ session, active, onTitle, onExit, cwd }) {
  const box = useRef(null);
  const meas = useRef(null);
  const ta = useRef(null);
  const focusIn = () => ta.current?.focus({ preventScroll: true });
  const sh = session.shell;
  const scr = session.screen;
  const [, render] = useState(0);
  const [line, setLine] = useState('');
  const [pos, setPos] = useState(0);
  const [busy, setBusy] = useState(false);
  const [readOnly, setReadOnly] = useState(false);
  const hist = useRef({ i: -1, draft: '' });
  const tabs = useRef(0);
  const abort = useRef(null);
  const cols = useRef(80);

  const paint = useCallback(() => render(n => n + 1), []);
  const out = useCallback(t => { scr.write(t); paint(); }, [scr, paint]);

  useEffect(() => {
    if (!session.started) {
      session.started = true;
      scr.write(sh.prompt());
      onTitle(sh.title());
      paint();
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => { const el = box.current; if (el) el.scrollTop = el.scrollHeight; });
  useEffect(() => {
    const measure = () => {
      const w = meas.current?.getBoundingClientRect().width || 8;
      cols.current = Math.max(20, Math.floor((box.current?.clientWidth - 24) / w));
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (box.current) ro.observe(box.current);
    return () => ro.disconnect();
  }, []);
  useEffect(() => { if (active) focusIn(); }, [active]);

  const exec = async cmd => {
    scr.write(cmd + '\n');
    setLine(''); setPos(0);
    hist.current = { i: -1, draft: '' };
    setBusy(true);
    paint();
    const ctl = new AbortController();
    abort.current = ctl;
    let exited = false;
    await sh.run(cmd, {
      cols: cols.current, signal: ctl.signal,
      out, err: out,
      clear: () => { scr.clear(); paint(); },
      exit: () => { exited = true; },
    });
    abort.current = null;
    setBusy(false);
    if (exited) return onExit();
    const last = scr.lines[scr.lines.length - 1];
    if (last.length) scr.write('\n');
    scr.write(sh.prompt());
    onTitle(sh.title());
    paint();
  };

  const insert = text => {
    const t = text.replace(/\r/g, '');
    const nl = t.indexOf('\n');
    if (nl >= 0) {
      const first = line.slice(0, pos) + t.slice(0, nl) + line.slice(pos);
      exec(first);
      return;
    }
    setLine(l => l.slice(0, pos) + t + l.slice(pos));
    setPos(p => p + t.length);
  };

  const complete = () => {
    const before = line.slice(0, pos);
    const { word, options } = sh.complete(before);
    if (!options.length) { tabs.current = 0; return; }
    if (options.length === 1) {
      const add = options[0].full.slice(word.length);
      setLine(before + add + line.slice(pos));
      setPos(pos + add.length);
      tabs.current = 0;
      return;
    }
    // Shared prefix first, then the list on a second Tab.
    const fulls = options.map(o => o.full.trimEnd());
    let pre = fulls[0];
    for (const f of fulls) while (!f.startsWith(pre)) pre = pre.slice(0, -1);
    if (pre.length > word.length) {
      const add = pre.slice(word.length);
      setLine(before + add + line.slice(pos));
      setPos(pos + add.length);
      tabs.current = 0;
      return;
    }
    tabs.current++;
    if (tabs.current >= 2) {
      const names = options.map(o => o.text);
      const w = Math.max(...names.map(n => n.length)) + 2;
      const per = Math.max(1, Math.floor(cols.current / w));
      let s = '\n';
      names.forEach((n, i) => { s += n.padEnd(w); if ((i + 1) % per === 0 && i < names.length - 1) s += '\n'; });
      scr.write(s.trimEnd() + '\n' + sh.prompt());
      tabs.current = 0;
      paint();
    }
  };

  const copySel = () => {
    const t = window.getSelection()?.toString();
    if (t) navigator.clipboard?.writeText(t);
  };
  const pasteClip = () => navigator.clipboard?.readText().then(t => !busy && !readOnly && insert(t), () => B.toast('Paste with the keyboard shortcut'));

  const onKey = e => {
    const k = e.key;
    const ctrl = e.ctrlKey && !e.metaKey && !e.altKey;
    const done = () => { e.preventDefault(); e.stopPropagation(); };
    // GNOME Terminal's own: Shift+Ctrl+C / V, and ⌘C / ⌘V on a Mac.
    if ((e.ctrlKey && e.shiftKey && k.toLowerCase() === 'c') || (isMac && e.metaKey && k === 'c')) { done(); copySel(); return; }
    if ((e.ctrlKey && e.shiftKey && k.toLowerCase() === 'v') || (isMac && e.metaKey && k === 'v')) { e.stopPropagation(); return; } // paste event handles it
    if (e.ctrlKey && e.shiftKey && k.toLowerCase() === 't') { done(); session.newTab(); return; }
    if (e.ctrlKey && e.shiftKey && k.toLowerCase() === 'w') { done(); onExit(); return; }
    if (ctrl && k.toLowerCase() === 'c') {
      done();
      if (busy) { abort.current?.abort(); out('^C'); return; }
      scr.write(line + '^C\n' + sh.prompt());
      setLine(''); setPos(0); paint();
      return;
    }
    if (busy || readOnly) { if (k.length === 1 || k === 'Enter' || k === 'Backspace') done(); return; }
    if (ctrl && k.toLowerCase() === 'd') { done(); if (!line) { scr.write('exit\n'); onExit(); } else setLine(l => l.slice(0, pos) + l.slice(pos + 1)); return; }
    if (ctrl && k.toLowerCase() === 'l') { done(); scr.clear(); scr.write(sh.prompt()); paint(); return; }
    if (ctrl && k.toLowerCase() === 'u') { done(); setLine(l => l.slice(pos)); setPos(0); return; }
    if (ctrl && k.toLowerCase() === 'k') { done(); setLine(l => l.slice(0, pos)); return; }
    if (ctrl && k.toLowerCase() === 'a') { done(); setPos(0); return; }
    if (ctrl && k.toLowerCase() === 'e') { done(); setPos(line.length); return; }
    if (ctrl && k.toLowerCase() === 'w') {
      done();
      const before = line.slice(0, pos).replace(/\S+\s*$/, '');
      setLine(before + line.slice(pos));
      setPos(before.length);
      return;
    }
    if (k !== 'Tab') tabs.current = 0;
    if (k === 'Enter') { done(); exec(line); return; }
    if (k === 'Tab') { done(); complete(); return; }
    if (k === 'Backspace') { done(); if (pos > 0) { setLine(l => l.slice(0, pos - 1) + l.slice(pos)); setPos(p => p - 1); } return; }
    if (k === 'Delete') { done(); setLine(l => l.slice(0, pos) + l.slice(pos + 1)); return; }
    if (k === 'ArrowLeft') { done(); setPos(p => Math.max(0, p - 1)); return; }
    if (k === 'ArrowRight') { done(); setPos(p => Math.min(line.length, p + 1)); return; }
    if (k === 'Home') { done(); setPos(0); return; }
    if (k === 'End') { done(); setPos(line.length); return; }
    if (k === 'ArrowUp' || k === 'ArrowDown') {
      done();
      const H = sh.history;
      const h = hist.current;
      if (!H.length) return;
      if (h.i === -1) h.draft = line;
      let i = h.i === -1 ? H.length : h.i;
      i += k === 'ArrowUp' ? -1 : 1;
      if (i < 0) i = 0;
      if (i >= H.length) { h.i = -1; setLine(h.draft); setPos(h.draft.length); return; }
      h.i = i;
      setLine(H[i]); setPos(H[i].length);
      return;
    }
    if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { done(); insert(k); }
  };

  const menu = e => {
    e.preventDefault();
    const sel = window.getSelection()?.toString();
    openMenu([
      { id: 'copy', label: 'Copy', shortcut: isMac ? '⌘C' : 'Shift+Ctrl+C', disabled: !sel },
      { id: 'paste', label: 'Paste', shortcut: isMac ? '⌘V' : 'Shift+Ctrl+V', disabled: busy || readOnly },
      { id: 'all', label: 'Select All' },
      { sep: true },
      { id: 'ro', label: 'Read-Only', checked: readOnly },
      { sep: true },
      { id: 'tab', label: 'New Tab' }, { id: 'win', label: 'New Window' },
    ], { x: e.clientX, y: e.clientY }, it => {
      if (it.id === 'copy') copySel();
      if (it.id === 'paste') pasteClip();
      if (it.id === 'all') { const r = document.createRange(); r.selectNodeContents(box.current); window.getSelection().removeAllRanges(); window.getSelection().addRange(r); }
      if (it.id === 'ro') setReadOnly(v => !v);
      if (it.id === 'tab') session.newTab();
      if (it.id === 'win') B.newTab(`vanta://terminal?cwd=${encodeURIComponent(sh.cwd)}`, { focusOmni: false });
    }, 'Terminal');
  };

  const last = scr.lines[scr.lines.length - 1];
  return (
    <div className={`t-screen ${active ? 'on' : ''}`} ref={box} tabIndex={0} role="textbox" aria-label="Terminal" aria-multiline="true"
      onKeyDown={onKey} onPaste={e => { e.preventDefault(); e.stopPropagation(); if (!busy && !readOnly) insert(e.clipboardData.getData('text')); }}
      onContextMenu={menu} onFocus={e => { if (e.target === box.current) focusIn(); }}
      onMouseUp={() => { if (!window.getSelection()?.toString()) focusIn(); }}>
      <span className="t-measure" ref={meas} aria-hidden="true">M</span>
      {/* Text that arrives without key presses (input methods, dictation, autofill) comes in here. */}
      <textarea ref={ta} className="t-input" aria-label="Terminal input" autoCapitalize="off" autoComplete="off" autoCorrect="off" spellCheck={false} rows={1}
        onInput={e => { if (e.nativeEvent.isComposing) return; const v = e.currentTarget.value; e.currentTarget.value = ''; if (v && !busy && !readOnly) insert(v); }}
        onCompositionEnd={e => { const v = e.currentTarget.value; e.currentTarget.value = ''; if (v && !busy && !readOnly) insert(v); }} />
      <Output lines={scr.lines} v={scr.v} />
      <div className="t-line t-live">
        {last.map((r, i) => <span key={i} style={styleOf(r.s)}>{r.text}</span>)}
        {!busy && <>
          <span>{line.slice(0, pos)}</span>
          <span className="t-cursor">{line[pos] || ' '}</span>
          <span>{line.slice(pos + 1)}</span>
        </>}
        {busy && <span className="t-cursor idle"> </span>}
      </div>
    </div>
  );
}

let sid = 0;
function makeSession(cwd, newTab) {
  return { id: ++sid, shell: new Shell({ cwd }), screen: new Screen(), title: 'Terminal', started: false, newTab };
}

export function Terminal({ tab, query, active }) {
  const startCwd = query?.get('cwd') || undefined;
  const addTab = useRef(null);
  const [sessions, setSessions] = useState(() => [makeSession(startCwd, () => addTab.current())]);
  const [on, setOn] = useState(sessions[0].id);
  const current = sessions.find(s => s.id === on) || sessions[0];

  addTab.current = () => {
    const s = makeSession(current?.shell.cwd, () => addTab.current());
    setSessions(list => [...list, s]);
    setOn(s.id);
  };
  const close = id => {
    setSessions(list => {
      const next = list.filter(s => s.id !== id);
      if (!next.length) { setTimeout(() => B.closeTab(tab.id)); return list; }
      if (id === on) setOn(next[Math.max(0, list.findIndex(s => s.id === id) - 1)].id);
      return next;
    });
  };
  const [, bump] = useState(0);
  const setTitle = (s, t) => { s.title = t; bump(n => n + 1); };
  useEffect(() => { B.setTitle(tab.id, current.title); }, [current.title, tab.id]);

  const hamburger = e => {
    const r = e.currentTarget.getBoundingClientRect();
    openMenu([
      { id: 'win', label: 'New Window' }, { sep: true },
      { id: 'fs', label: 'Full Screen', cmd: 'fullscreen' },
      { zoom: true, value: tab.zoom },
      { id: 'find', label: 'Find…', cmd: 'find' }, { sep: true },
      { id: 'prefs', label: 'Preferences' }, { id: 'keys', label: 'Keyboard Shortcuts' },
      { id: 'help', label: 'Help' }, { id: 'about', label: 'About Terminal' },
    ], { x: r.right, y: r.bottom + 6, alignRight: true }, it => {
      if (it.cmd === 'fullscreen' || it.cmd === 'find') return import('../../browser/commands.js').then(m => m.run(it.cmd));
      if (it.id === 'zoom-in') return B.zoom(tab.id, 1);
      if (it.id === 'zoom-out') return B.zoom(tab.id, -1);
      if (it.id === 'win') return B.newTab(`vanta://terminal?cwd=${encodeURIComponent(current.shell.cwd)}`, { focusOmni: false });
      if (it.id === 'prefs') return B.toast('Preferences are managed by your organization');
      if (it.id === 'keys') return B.newTab('vanta://help/terminal', { focusOmni: false });
      if (it.id === 'help') return B.newTab('vanta://help/terminal', { focusOmni: false });
      if (it.id === 'about') return B.toast('Terminal 3.52.0 — VANTA OS');
    });
  };

  return (
    <div className="app-term">
      <header className="t-head">
        <button type="button" className="f-btn flat" aria-label="New tab" title={isMac ? 'New Tab' : 'New Tab (Shift+Ctrl+T)'} onClick={() => addTab.current()}><Icon name="plus" size={16} /></button>
        <div className="t-title">{current.title}</div>
        <button type="button" className="f-btn flat" aria-label="Find" onClick={() => import('../../browser/commands.js').then(m => m.run('find'))}><Icon name="search" size={16} /></button>
        <button type="button" className="f-btn flat" aria-label="Main menu" onClick={hamburger}><Icon name="menu" size={16} /></button>
      </header>
      {sessions.length > 1 && (
        <div className="t-tabs" role="tablist">
          {sessions.map(s => (
            <div key={s.id} role="tab" aria-selected={s.id === on} className={`t-tab ${s.id === on ? 'on' : ''}`} onClick={() => setOn(s.id)}
              onAuxClick={e => { if (e.button === 1) close(s.id); }}>
              <span>{s.title}</span>
              <button type="button" aria-label="Close tab" onClick={e => { e.stopPropagation(); close(s.id); }}><Icon name="x" size={12} /></button>
            </div>
          ))}
        </div>
      )}
      <div className="t-body">
        {sessions.map(s => (
          <Session key={s.id} session={s} active={active && s.id === on} onTitle={t => setTitle(s, t)} onExit={() => close(s.id)} />
        ))}
      </div>
    </div>
  );
}

export { strip };
