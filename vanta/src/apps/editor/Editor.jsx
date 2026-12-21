// Text Editor (GNOME Text Editor) and Image Viewer (GNOME Image Viewer), both
// reading and writing VANTA's own disk.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../../components/Icon.jsx';
import { B } from '../../browser/store.js';
import { openMenu } from '../../browser/BrowserChrome.jsx';
import * as fs from '../../os/fs.js';
import { typeOf } from '../../icons/FileIcon.jsx';
import { isMac } from '../../lib/native.js';
import { gsize } from '../files/Files.jsx';
import { urlOf } from '../../os/media.js';

const mod = e => (isMac ? e.metaKey : e.ctrlKey);

export function Editor({ tab, path: raw }) {
  const path = raw ? fs.normalize('/' + raw, '/') : null;
  const [doc, setDoc] = useState(() => load(path));
  const [text, setText] = useState(doc.text);
  const [saved, setSaved] = useState(doc.text);
  const [lines, setLines] = useState(() => localStorage.getItem('vanta.editor.lines') !== '0');
  const [wrap, setWrap] = useState(() => localStorage.getItem('vanta.editor.wrap') === '1');
  const [pos, setPos] = useState({ ln: 1, col: 1 });
  const [banner, setBanner] = useState(doc.error ? { text: doc.error, bad: true } : doc.readonly ? { text: 'This document is read-only. Use “Save As…” to keep your changes.' } : null);
  const [saveAs, setSaveAs] = useState(null);
  const [find, setFind] = useState(null);
  const ta = useRef(null);
  const gutter = useRef(null);
  const dirty = text !== saved;
  const name = path ? fs.basename(path) : 'New Document';

  useEffect(() => { B.setTitle(tab.id, `${dirty ? '• ' : ''}${name}`); }, [dirty, name, tab.id]);
  useEffect(() => { localStorage.setItem('vanta.editor.lines', lines ? '1' : '0'); }, [lines]);
  useEffect(() => { localStorage.setItem('vanta.editor.wrap', wrap ? '1' : '0'); }, [wrap]);
  useEffect(() => { ta.current?.focus(); }, []);

  const count = useMemo(() => text.split('\n').length, [text]);
  const save = (to = path) => {
    if (!to) return setSaveAs(fs.join(`${fs.normalize('~/Documents')}`, 'Untitled Document.txt'));
    try {
      fs.write(to, text);
      setSaved(text);
      setBanner(null);
      if (to !== path) B.replace(tab.id, `vanta://editor${to}`, fs.basename(to));
    } catch (e) {
      setBanner({ text: `Could not save “${fs.basename(to)}”: ${e.message}`, bad: true });
    }
  };
  const caret = () => {
    const el = ta.current;
    if (!el) return;
    const before = el.value.slice(0, el.selectionStart);
    const ln = before.split('\n').length;
    setPos({ ln, col: el.selectionStart - before.lastIndexOf('\n') });
  };
  const onKey = e => {
    if (mod(e) && e.key.toLowerCase() === 's') { e.preventDefault(); e.stopPropagation(); e.shiftKey ? setSaveAs(path || fs.normalize('~/Documents/Untitled Document.txt')) : save(); }
    else if (mod(e) && e.key.toLowerCase() === 'f') { e.preventDefault(); e.stopPropagation(); setFind({ q: '' }); }
    else if (e.key === 'Tab' && !e.shiftKey) {
      e.preventDefault();
      const el = e.currentTarget;
      const { selectionStart: s, selectionEnd: en } = el;
      const v = el.value.slice(0, s) + '\t' + el.value.slice(en);
      setText(v);
      requestAnimationFrame(() => el.setSelectionRange(s + 1, s + 1));
    }
  };
  const findNext = q => {
    const el = ta.current;
    if (!q || !el) return;
    let i = el.value.toLowerCase().indexOf(q.toLowerCase(), el.selectionEnd);
    if (i < 0) i = el.value.toLowerCase().indexOf(q.toLowerCase());
    if (i >= 0) { el.focus(); el.setSelectionRange(i, i + q.length); caret(); }
  };

  const menu = e => {
    const r = e.currentTarget.getBoundingClientRect();
    openMenu([
      { id: 'new', label: 'New Window' }, { sep: true },
      { id: 'save', label: 'Save', shortcut: isMac ? '⌘S' : 'Ctrl+S' },
      { id: 'saveas', label: 'Save As…', shortcut: isMac ? '⇧⌘S' : 'Shift+Ctrl+S' },
      { id: 'find', label: 'Find/Replace…', shortcut: isMac ? '⌘F' : 'Ctrl+F' }, { sep: true },
      { id: 'lines', label: 'Show Line Numbers', checked: lines },
      { id: 'wrap', label: 'Text Wrapping', checked: wrap }, { sep: true },
      { id: 'files', label: 'Show in Files' },
      { id: 'about', label: 'About Text Editor' },
    ], { x: r.right, y: r.bottom + 6, alignRight: true }, it => {
      if (it.id === 'new') B.newTab('vanta://editor', { focusOmni: false });
      if (it.id === 'save') save();
      if (it.id === 'saveas') setSaveAs(path || fs.normalize('~/Documents/Untitled Document.txt'));
      if (it.id === 'find') setFind({ q: '' });
      if (it.id === 'lines') setLines(l => !l);
      if (it.id === 'wrap') setWrap(w => !w);
      if (it.id === 'files' && path) B.newTab(`vanta://files${fs.dirname(path)}?select=${encodeURIComponent(name)}`, { focusOmni: false });
      if (it.id === 'about') B.toast('Text Editor 46 — a simple text editor');
    });
  };

  return (
    <div className="app-editor" onKeyDown={onKey}>
      <header className="ge-head">
        <button type="button" className="f-btn" onClick={() => B.newTab('vanta://files', { focusOmni: false })}>Open<Icon name="chevdown" size={12} /></button>
        <button type="button" className="f-btn flat" aria-label="New document" onClick={() => B.newTab('vanta://editor', { focusOmni: false })}><Icon name="plus" size={16} /></button>
        <div className="ge-title"><b>{dirty && <span className="ge-dot">•</span>}{name}</b><small>{path ? fs.pretty(fs.dirname(path)) : 'Draft'}</small></div>
        <button type="button" className="f-btn flat" aria-label="Main menu" onClick={menu}><Icon name="menu" size={16} /></button>
      </header>
      {banner && <div className={`ge-banner ${banner.bad ? 'bad' : ''}`}><span>{banner.text}</span>{!banner.bad && <button type="button" className="f-btn" onClick={() => setSaveAs(fs.normalize('~/Documents/' + name))}>Save As…</button>}<button type="button" className="f-btn flat sm" aria-label="Dismiss" onClick={() => setBanner(null)}><Icon name="x" size={13} /></button></div>}
      {find && (
        <div className="ge-find">
          <input autoFocus value={find.q} placeholder="Find" onChange={e => setFind({ q: e.target.value })}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); findNext(find.q); } if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setFind(null); ta.current?.focus(); } }} />
          <button type="button" className="f-btn flat sm" aria-label="Next match" onClick={() => findNext(find.q)}><Icon name="chevdown" size={14} /></button>
          <button type="button" className="f-btn flat sm" aria-label="Close" onClick={() => setFind(null)}><Icon name="x" size={13} /></button>
        </div>
      )}
      <div className="ge-body">
        {lines && (
          <div className="ge-gutter" ref={gutter} aria-hidden="true">
            {Array.from({ length: count }, (_, i) => <span key={i} className={i + 1 === pos.ln ? 'on' : ''}>{i + 1}</span>)}
          </div>
        )}
        <textarea ref={ta} className={`ge-text ${wrap ? 'wrap' : ''}`} value={text} spellCheck={false} aria-label={name}
          onChange={e => { setText(e.target.value); caret(); }} onSelect={caret} onKeyUp={caret} onClick={caret}
          onScroll={e => { if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop; }} />
      </div>
      <footer className="ge-status">{doc.binary ? 'Binary file' : `Ln ${pos.ln}, Col ${pos.col}`}</footer>
      {saveAs && <SaveAs initial={saveAs} onClose={() => setSaveAs(null)} onSave={to => { setSaveAs(null); save(to); }} />}
    </div>
  );
}

function load(path) {
  if (!path) return { text: '' };
  try {
    const n = fs.stat(path);
    if (!n) return { text: '', error: `“${fs.pretty(path)}” does not exist. Saving will create it.`, missing: true };
    if (n.binary) return { text: '\uFFFD'.repeat(16) + '\n', binary: true, readonly: true, error: 'This file is not a text document and cannot be edited.' };
    const text = fs.read(path);
    const h = fs.normalize('~');
    const readonly = !(path.startsWith(h + '/') || path.startsWith('/tmp/')) || (n.mode && !n.mode.includes('w'));
    return { text, readonly };
  } catch (e) {
    return { text: '', error: `Could not open “${fs.basename(path)}”: ${e.message}` };
  }
}

function SaveAs({ initial, onSave, onClose }) {
  const [v, setV] = useState(initial);
  return (
    <div className="f-dlg-back" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <form className="f-dlg" onSubmit={e => { e.preventDefault(); onSave(fs.normalize(v)); }}>
        <h3>Save As</h3>
        <div className="f-dlg-body"><label className="f-entry-label">Location<input className="f-entry" autoFocus value={v} onChange={e => setV(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') onClose(); }} /></label></div>
        <div className="f-dlg-actions"><button type="button" className="f-btn" onClick={onClose}>Cancel</button><button type="submit" className="f-btn suggested">Save</button></div>
      </form>
    </div>
  );
}

const srcOf = (node, path) => {
  if (!node) return null;
  if (node.src || node.real) return urlOf(node);
  if (node.content?.startsWith('<svg')) return `data:image/svg+xml;utf8,${encodeURIComponent(node.content)}`;
  if (node.content?.startsWith('data:')) return node.content;
  return null;
};

export function Viewer({ tab, path: raw }) {
  fs.useFs();
  const path = raw ? fs.normalize('/' + raw, '/') : null;
  const [zoom, setZoom] = useState(null);
  const [rot, setRot] = useState(0);
  const [info, setInfo] = useState(false);
  const [dims, setDims] = useState(null);
  let node = null;
  try { node = path ? fs.stat(path) : null; } catch { /* locked */ }
  const siblings = useMemo(() => {
    if (!path) return [];
    try { return fs.list(fs.dirname(path)).filter(x => typeOf(x.name) === 'image' && !x.name.startsWith('.')).map(x => x.path).sort(); } catch { return []; }
  }, [path]);
  const i = siblings.indexOf(path);
  const name = path ? fs.basename(path) : 'Image Viewer';
  useEffect(() => { B.setTitle(tab.id, name); setZoom(null); setRot(0); if (path) fs.touchRecent(path); }, [path, name, tab.id]);
  const step = d => { const p = siblings[(i + d + siblings.length) % siblings.length]; if (p && p !== path) B.replace(tab.id, `vanta://viewer${p}`, fs.basename(p)); };
  const src = srcOf(node, path);
  const scale = zoom ?? 1;
  const stage = useRef(null);
  // Zooming starts from the size the picture has while fitted, as GNOME's viewer does.
  const fitScale = () => {
    const el = stage.current;
    if (!el || !dims?.w) return 1;
    return Math.min((el.clientWidth - 32) / dims.w, (el.clientHeight - 32) / dims.h);
  };
  const zoomBy = f => setZoom(z => Math.max(0.1, Math.min(8, (z ?? fitScale()) * f)));
  const onKey = e => {
    if (e.key === 'ArrowRight') step(1);
    else if (e.key === 'ArrowLeft') step(-1);
    else if (mod(e) && (e.key === '=' || e.key === '+')) { e.preventDefault(); e.stopPropagation(); zoomBy(1.25); }
    else if (mod(e) && e.key === '-') { e.preventDefault(); e.stopPropagation(); zoomBy(0.8); }
    else if (mod(e) && e.key === '0') { e.preventDefault(); e.stopPropagation(); setZoom(null); }
    else if (mod(e) && e.key.toLowerCase() === 'r') { e.preventDefault(); e.stopPropagation(); setRot(r => r + (e.shiftKey ? -90 : 90)); }
  };
  return (
    <div className="app-viewer" tabIndex={0} onKeyDown={onKey}>
      <header className="ge-head dark">
        <button type="button" className="f-btn flat" aria-label="Rotate left" onClick={() => setRot(r => r - 90)}><Icon name="reset" size={16} style={{ transform: 'scaleX(-1)' }} /></button>
        <button type="button" className="f-btn flat" aria-label="Rotate right" onClick={() => setRot(r => r + 90)}><Icon name="reset" size={16} /></button>
        <div className="ge-title"><b>{name}</b>{siblings.length > 1 && <small>{i + 1} of {siblings.length}</small>}</div>
        <div className="gv-zoom">
          <button type="button" className="f-btn flat sm" aria-label="Zoom out" onClick={() => zoomBy(0.8)}>−</button>
          <button type="button" className="f-btn flat sm" onClick={() => setZoom(null)}>{zoom ? `${Math.round(scale * 100)}%` : 'Fit'}</button>
          <button type="button" className="f-btn flat sm" aria-label="Zoom in" onClick={() => zoomBy(1.25)}>+</button>
        </div>
        <button type="button" className={`f-btn flat ${info ? 'on' : ''}`} aria-label="Image properties" onClick={() => setInfo(v => !v)}><Icon name="info" size={16} /></button>
        <button type="button" className="f-btn flat" aria-label="Main menu" onClick={e => {
          const r = e.currentTarget.getBoundingClientRect();
          openMenu([{ id: 'files', label: 'Show in Files' }, { id: 'copy', label: 'Copy' }, { id: 'trash', label: 'Move to Trash', disabled: !path }, { sep: true }, { id: 'about', label: 'About Image Viewer' }],
            { x: r.right, y: r.bottom + 6, alignRight: true }, it => {
              if (it.id === 'files' && path) B.newTab(`vanta://files${fs.dirname(path)}?select=${encodeURIComponent(name)}`, { focusOmni: false });
              if (it.id === 'copy') B.toast('Image copied');
              if (it.id === 'trash') { try { fs.trash(path); B.toast(`“${name}” moved to trash`); B.closeTab(tab.id); } catch (er) { B.toast(er.message); } }
              if (it.id === 'about') B.toast('Image Viewer 46');
            });
        }}><Icon name="menu" size={16} /></button>
      </header>
      <div className="gv-body">
        <div className="gv-stage" ref={stage} onWheel={e => { if (mod(e)) { e.preventDefault(); zoomBy(e.deltaY < 0 ? 1.1 : 0.9); } }}>
          {src ? <img src={src} alt={name} draggable={false} onLoad={e => setDims({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
            className={zoom ? 'zoomed' : 'fit'}
            style={zoom ? { width: (dims?.w || 800) * scale, height: 'auto', transform: `rotate(${rot}deg)` } : { transform: `rotate(${rot}deg)` }} />
            : <div className="f-empty"><Icon name="image" size={64} /><b>{node ? 'Could not load image' : 'No image'}</b><span>{path ? fs.pretty(path) : 'Open an image from Files'}</span></div>}
          {siblings.length > 1 && <>
            <button type="button" className="gv-arrow l" aria-label="Previous image" onClick={() => step(-1)}><Icon name="back" size={18} /></button>
            <button type="button" className="gv-arrow r" aria-label="Next image" onClick={() => step(1)}><Icon name="forward" size={18} /></button>
          </>}
        </div>
        {info && node && (
          <aside className="gv-info">
            <dl>
              <dt>Name</dt><dd>{name}</dd>
              {dims && <><dt>Image Size</dt><dd>{dims.w} × {dims.h}</dd></>}
              <dt>Image Type</dt><dd>{name.split('.').pop().toUpperCase()}</dd>
              <dt>File Size</dt><dd>{gsize(fs.sizeOf(node))}</dd>
              <dt>Folder</dt><dd>{fs.pretty(fs.dirname(path))}</dd>
              <dt>Modified</dt><dd>{new Date(node.mtime).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</dd>
            </dl>
          </aside>
        )}
      </div>
    </div>
  );
}
