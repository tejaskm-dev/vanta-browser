// Document Viewer: GNOME's PDF reader, drawn with Mozilla's pdf.js so every
// system shows PDFs the same way (Linux's web view has no PDF reader of its own).
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { Icon } from '../../components/Icon.jsx';
import { Spot } from '../../components/Spot.jsx';
import { B } from '../../browser/store.js';
import { openMenu } from '../../browser/BrowserChrome.jsx';
import * as fs from '../../os/fs.js';
import { urlOf } from '../../os/media.js';
import { isMac } from '../../lib/native.js';

const mod = e => (isMac ? e.metaKey : e.ctrlKey);
const GAP = 16;
let lib = null;
const pdfjs = () => {
  lib ||= import('pdfjs-dist/legacy/build/pdf.mjs').then(m => { m.GlobalWorkerOptions.workerSrc = workerUrl; return m; });
  return lib;
};

// One page: sized at once from its viewport, drawn when it scrolls near.
function Page({ doc, n, size, scale, root }) {
  const box = useRef(null);
  const canvas = useRef(null);
  const [near, setNear] = useState(n <= 2);
  useEffect(() => {
    const el = box.current;
    if (!el || !root.current) return undefined;
    const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { root: root.current, rootMargin: '800px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [root]);
  useEffect(() => {
    if (!near) return undefined;
    let task = null, dead = false;
    doc.getPage(n).then(page => {
      if (dead) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const vp = page.getViewport({ scale: scale * dpr });
      const c = canvas.current;
      if (!c) return;
      const off = document.createElement('canvas');
      off.width = Math.floor(vp.width); off.height = Math.floor(vp.height);
      task = page.render({ canvas: off, viewport: vp });
      task.promise.then(() => {
        if (dead || !canvas.current) return;
        c.width = off.width; c.height = off.height;
        c.getContext('2d').drawImage(off, 0, 0);
        c.dataset.ready = '1';
      }).catch(() => {});
    }).catch(() => {});
    return () => { dead = true; task?.cancel(); };
  }, [doc, n, scale, near]);
  return (
    <div className="pp-page" ref={box} data-n={n} style={{ width: size.w * scale, height: size.h * scale }}>
      <canvas ref={canvas} style={{ width: '100%', height: '100%' }} />
    </div>
  );
}

export function Papers({ tab, path: raw }) {
  fs.useFs();
  const path = raw ? fs.normalize('/' + raw, '/') : null;
  let node = null;
  try { node = path ? fs.stat(path) : null; } catch { /* locked */ }
  const name = path ? fs.basename(path) : 'Document Viewer';
  const src = urlOf(node);

  const [doc, setDoc] = useState(null);
  const [sizes, setSizes] = useState([]);
  const [err, setErr] = useState(null);
  const [zoom, setZoom] = useState(null);       // null = fit width
  const [fitScale, setFitScale] = useState(1);
  const [at, setAt] = useState(1);
  const [entry, setEntry] = useState(null);
  const scroller = useRef(null);
  const scale = zoom ?? fitScale;

  useEffect(() => { B.setTitle(tab.id, name); if (path) fs.touchRecent(path); }, [name, path, tab.id]);

  useEffect(() => {
    setDoc(null); setSizes([]); setErr(null); setZoom(null);
    if (!src) return undefined;
    let dead = false, loaded = null;
    (async () => {
      try {
        const [m, bytes] = await Promise.all([pdfjs(), fetch(src).then(r => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); })]);
        loaded = await m.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false }).promise;
        if (dead) { loaded.destroy(); return; }
        const list = [];
        for (let i = 1; i <= loaded.numPages; i++) {
          const vp = (await loaded.getPage(i)).getViewport({ scale: 1 });
          list.push({ w: vp.width, h: vp.height });
          if (i === 1 || i === loaded.numPages || i % 24 === 0) { if (dead) return; setSizes([...list]); if (i === 1) setDoc(loaded); }
        }
      } catch (e) {
        if (!dead) setErr(e?.name === 'PasswordException' ? 'This document is protected with a password.' : 'The file may be damaged, or it isn’t a PDF.');
      }
    })();
    return () => { dead = true; loaded?.destroy(); };
  }, [src]);

  // Fit the widest page to the window, as the viewer opens and as it's resized.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || !sizes.length) return undefined;
    const fit = () => setFitScale(Math.min(2, Math.max(0.25, (el.clientWidth - 48) / Math.max(...sizes.map(s => s.w)))));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [sizes]);

  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    const mid = el.scrollTop + el.clientHeight * 0.35;
    let y = GAP, n = 1;
    for (let i = 0; i < sizes.length; i++) {
      const h = sizes[i].h * scale + GAP;
      if (y + h > mid) { n = i + 1; break; }
      y += h; n = i + 1;
    }
    setAt(n);
  };
  const goTo = useCallback(n => {
    const el = scroller.current;
    if (!el || !sizes.length) return;
    const k = Math.max(1, Math.min(sizes.length, n));
    const y = sizes.slice(0, k - 1).reduce((a, s) => a + s.h * scale + GAP, 0);
    el.scrollTo({ top: y, behavior: 'smooth' });
  }, [sizes, scale]);
  const zoomBy = f => setZoom(z => Math.max(0.25, Math.min(5, (z ?? fitScale) * f)));

  const onKey = e => {
    if (e.target.tagName === 'INPUT') return;
    if (mod(e) && (e.key === '=' || e.key === '+')) { e.preventDefault(); zoomBy(1.2); }
    else if (mod(e) && e.key === '-') { e.preventDefault(); zoomBy(1 / 1.2); }
    else if (mod(e) && e.key === '0') { e.preventDefault(); setZoom(null); }
    else if (e.key === 'PageDown' || (e.key === 'ArrowRight' && !mod(e))) { e.preventDefault(); goTo(at + 1); }
    else if (e.key === 'PageUp' || (e.key === 'ArrowLeft' && !mod(e))) { e.preventDefault(); goTo(at - 1); }
    else if (e.key === 'Home' && mod(e)) { e.preventDefault(); goTo(1); }
    else if (e.key === 'End' && mod(e)) { e.preventDefault(); goTo(sizes.length); }
  };

  const menu = e => {
    const r = e.currentTarget.getBoundingClientRect();
    openMenu([
      { id: 'files', label: 'Show in Files', disabled: !path },
      { id: 'fit', label: 'Fit Width', checked: zoom == null },
      { sep: true },
      { id: 'props', label: 'Properties', disabled: !doc },
      { id: 'about', label: 'About Document Viewer' },
    ], { x: r.right, y: r.bottom + 6, alignRight: true }, async it => {
      if (it.id === 'files') B.newTab(`vanta://files${fs.dirname(path)}?select=${encodeURIComponent(name)}`, { focusOmni: false });
      if (it.id === 'fit') setZoom(null);
      if (it.id === 'about') B.toast('Document Viewer 46');
      if (it.id === 'props' && doc) {
        const meta = await doc.getMetadata().catch(() => null);
        const title = meta?.info?.Title || name;
        B.toast(`${title} · ${doc.numPages} page${doc.numPages === 1 ? '' : 's'}${meta?.info?.Author ? ` · ${meta.info.Author}` : ''}`);
      }
    });
  };

  const fail = !src
    ? { title: node ? 'This document can’t be opened' : 'File not found', body: node ? 'There’s nothing in it VANTA can read.' : path ? `${fs.pretty(path)} was moved or deleted.` : 'Open a PDF from Files.' }
    : err ? { title: 'This document can’t be opened', body: err } : null;

  return (
    <div className="app-papers pp" tabIndex={0} onKeyDown={onKey}>
      <header className="pp-head">
        <div className="pp-pages">
          {sizes.length > 0 && (
            <>
              <input className="pp-at" aria-label="Page number" inputMode="numeric" value={entry ?? String(at)}
                onFocus={e => { setEntry(String(at)); e.currentTarget.select(); }}
                onChange={e => setEntry(e.target.value.replace(/\D/g, ''))}
                onBlur={() => setEntry(null)}
                onKeyDown={e => { if (e.key === 'Enter') { goTo(Number(entry) || at); e.currentTarget.blur(); } if (e.key === 'Escape') e.currentTarget.blur(); }} />
              <span>of {doc?.numPages ?? sizes.length}</span>
            </>
          )}
        </div>
        <div className="ge-title"><b>{name}</b></div>
        <div className="gv-zoom">
          <button type="button" className="f-btn flat sm" aria-label="Zoom out" disabled={!doc} onClick={() => zoomBy(1 / 1.2)}>−</button>
          <button type="button" className="f-btn flat sm" disabled={!doc} onClick={() => setZoom(null)}>{zoom ? `${Math.round(scale * 100)}%` : 'Fit'}</button>
          <button type="button" className="f-btn flat sm" aria-label="Zoom in" disabled={!doc} onClick={() => zoomBy(1.2)}>+</button>
        </div>
        <button type="button" className="f-btn flat" aria-label="Main menu" onClick={menu}><Icon name="menu" size={16} /></button>
      </header>
      <div className="pp-scroll" ref={scroller} onScroll={onScroll}
        onWheel={e => { if (mod(e) || e.ctrlKey) { e.preventDefault(); zoomBy(e.deltaY < 0 ? 1.08 : 1 / 1.08); } }}>
        {fail ? (
          <div className="pv-fail"><Spot art="crashed" size={150} /><b>{fail.title}</b><span>{fail.body}</span></div>
        ) : !doc ? (
          <div className="pp-wait"><span className="throbber" /></div>
        ) : (
          <div className="pp-col">
            {sizes.map((s, i) => <Page key={i} doc={doc} n={i + 1} size={s} scale={scale} root={scroller} />)}
          </div>
        )}
      </div>
    </div>
  );
}
