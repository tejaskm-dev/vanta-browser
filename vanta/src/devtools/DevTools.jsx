// VANTA's DevTools: Elements, Console, Sources, Network and Application, docked
// under or beside the page. It inspects VANTA's own pages for real; a
// website's inspector is the system one, opened from here.
import { createPortal } from 'react-dom';
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Icon } from '../components/Icon.jsx';
import { B, useB, cur, activeTab, getB } from '../browser/store.js';
import { parse, hostOf } from '../browser/urls.js';
import { web } from '../browser/native.js';
import { openMenu } from '../browser/BrowserChrome.jsx';
import { isTauri, isMac } from '../lib/native.js';
import { userName, realName } from '../os/user.js';
import * as fs from '../os/fs.js';
import { consoleLog, onLog, push, clearLog, stagedRequests, BOOT } from './capture.js';

const PANELS = [['elements', 'Elements'], ['console', 'Console'], ['sources', 'Sources'], ['network', 'Network'], ['application', 'Application']];
const pageRoot = () => document.querySelector('.page.on');
const isOurs = el => !!el?.closest?.('.dt, .dt-hl, .vmenu-layer');

/* Shared: selected element */
let selected = null;
const selSubs = new Set();
const selectEl = el => { selected = el; try { window.$0 = el; } catch { /* read-only */ } selSubs.forEach(f => f()); };
const useSelected = () => useSyncExternalStore(f => { selSubs.add(f); return () => selSubs.delete(f); }, () => selected);

function cssPath(el) {
  const parts = [];
  for (let e = el; e && e.nodeType === 1 && e !== document.documentElement; e = e.parentElement) {
    let p = e.localName;
    if (e.id) { parts.unshift(`${p}#${e.id}`); break; }
    const cls = [...e.classList].slice(0, 2).join('.');
    if (cls) p += `.${cls}`;
    const sib = e.parentElement ? [...e.parentElement.children].filter(x => x.localName === e.localName) : [];
    if (sib.length > 1) p += `:nth-of-type(${sib.indexOf(e) + 1})`;
    parts.unshift(p);
  }
  return parts.join(' > ');
}
const label = el => `${el.localName}${el.id ? '#' + el.id : ''}${[...(el.classList || [])].slice(0, 3).map(c => '.' + c).join('')}`;

/* Highlighter: margin, border, padding and content boxes, like every inspector */
function Highlight({ el, tip = true }) {
  const [r, setR] = useState(null);
  useLayoutEffect(() => {
    if (!el || !el.isConnected) return setR(null);
    let raf;
    let last = '';
    const measure = () => {
      const b = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      const n = k => parseFloat(cs[k]) || 0;
      const sig = `${b.left},${b.top},${b.width},${b.height},${cs.margin},${cs.padding},${cs.borderWidth}`;
      if (sig === last) { raf = requestAnimationFrame(measure); return; }
      last = sig;
      setR({ b, m: [n('marginTop'), n('marginRight'), n('marginBottom'), n('marginLeft')], p: [n('paddingTop'), n('paddingRight'), n('paddingBottom'), n('paddingLeft')], bw: [n('borderTopWidth'), n('borderRightWidth'), n('borderBottomWidth'), n('borderLeftWidth')] });
      raf = requestAnimationFrame(measure);
    };
    measure();
    return () => cancelAnimationFrame(raf);
  }, [el]);
  if (!r) return null;
  const { b, m, p, bw } = r;
  const box = (x, y, w, h, cls) => <div className={`dt-hl-box ${cls}`} style={{ left: x, top: y, width: Math.max(0, w), height: Math.max(0, h) }} />;
  return createPortal(
    <div className="dt-hl" aria-hidden="true">
      {box(b.left - m[3], b.top - m[0], b.width + m[1] + m[3], b.height + m[0] + m[2], 'm')}
      {box(b.left, b.top, b.width, b.height, 'b')}
      {box(b.left + bw[3], b.top + bw[0], b.width - bw[1] - bw[3], b.height - bw[0] - bw[2], 'p')}
      {box(b.left + bw[3] + p[3], b.top + bw[0] + p[0], b.width - bw[1] - bw[3] - p[1] - p[3], b.height - bw[0] - bw[2] - p[0] - p[2], 'c')}
      {tip && (
        <div className="dt-tip" style={{ left: Math.max(4, Math.min(b.left, window.innerWidth - 260)), top: b.bottom + 8 > window.innerHeight - 40 ? Math.max(4, b.top - 34) : b.bottom + 8 }}>
          <b>{el.localName}</b><span>{el.id ? '#' + el.id : ''}{[...el.classList].slice(0, 3).map(c => '.' + c).join('')}</span>
          <em>{Math.round(b.width * 100) / 100} × {Math.round(b.height * 100) / 100}</em>
        </div>
      )}
    </div>,
    document.body,
  );
}

/* Elements: the tree */
let nid = 0;
const ids = new WeakMap();
const byId = new Map();
const idOf = n => { if (!ids.has(n)) { ids.set(n, ++nid); byId.set(nid, new WeakRef(n)); } return ids.get(n); };
const nodeOf = id => byId.get(id)?.deref() || null;
const kids = n => [...n.childNodes].filter(c => (c.nodeType === 1 && !c.classList?.contains('dt') && !c.classList?.contains('dt-hl')) || (c.nodeType === 3 && c.data.trim()) || c.nodeType === 8);
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);

function Attrs({ el }) {
  return [...el.attributes].map(a => (
    <Fragment key={a.name}> <span className="dt-an">{a.name}</span>{a.value !== '' && <>=<span className="dt-av">"{a.value.length > 120 ? a.value.slice(0, 120) + '…' : a.value}"</span></>}</Fragment>
  ));
}

function Node({ n, depth, open, toggle, sel, hover, onSel }) {
  if (n.nodeType === 3) return <div className="dt-row" style={{ paddingLeft: depth * 14 + 18 }}><span className="dt-text">"{n.data.trim().slice(0, 300)}"</span></div>;
  if (n.nodeType === 8) return <div className="dt-row" style={{ paddingLeft: depth * 14 + 18 }}><span className="dt-cm">&lt;!--{n.data.slice(0, 120)}--&gt;</span></div>;
  const id = idOf(n);
  const ks = kids(n);
  const isOpen = open.has(id);
  const inline = ks.length === 1 && ks[0].nodeType === 3 && ks[0].data.trim().length < 60;
  const tag = n.localName;
  return (
    <>
      <div className={`dt-row ${sel === n ? 'sel' : ''}`} style={{ paddingLeft: depth * 14 + 4 }} data-nid={id}
        onMouseEnter={() => hover(n)} onMouseLeave={() => hover(null)} onClick={() => onSel(n)}
        onContextMenu={e => { e.preventDefault(); onSel(n); nodeMenu(n, e); }}>
        {ks.length && !inline ? <button type="button" className={`dt-tw ${isOpen ? 'open' : ''}`} aria-label={isOpen ? 'Collapse' : 'Expand'} onClick={e => { e.stopPropagation(); toggle(id, e.altKey ? n : null); }}>▶</button> : <span className="dt-tw sp" />}
        <span className="dt-tag">&lt;{tag}</span><Attrs el={n} /><span className="dt-tag">&gt;</span>
        {inline && <><span className="dt-text">{ks[0].data.trim()}</span><span className="dt-tag">&lt;/{tag}&gt;</span></>}
        {!inline && ks.length > 0 && !isOpen && <><span className="dt-ell">…</span><span className="dt-tag">&lt;/{tag}&gt;</span></>}
        {!ks.length && !VOID.has(tag) && <span className="dt-tag">&lt;/{tag}&gt;</span>}
        {sel === n && <span className="dt-eq"> == $0</span>}
      </div>
      {isOpen && !inline && ks.slice(0, 400).map(k => <Node key={k.nodeType === 1 ? idOf(k) : `t${idOf(k)}`} n={k} depth={depth + 1} open={open} toggle={toggle} sel={sel} hover={hover} onSel={onSel} />)}
      {isOpen && !inline && <div className="dt-row" style={{ paddingLeft: depth * 14 + 18 }}><span className="dt-tag">&lt;/{tag}&gt;</span></div>}
    </>
  );
}

function nodeMenu(n, e) {
  openMenu([
    { id: 'hide', label: n.style.visibility === 'hidden' ? 'Show element' : 'Hide element' },
    { sep: true },
    { id: 'copy:html', label: 'Copy outerHTML' }, { id: 'copy:sel', label: 'Copy selector' }, { id: 'copy:js', label: 'Copy JS path' },
    { sep: true },
    { id: 'scroll', label: 'Scroll into view' }, { id: 'global', label: 'Store as global variable' },
  ], { x: e.clientX, y: e.clientY }, it => {
    const copy = t => navigator.clipboard?.writeText(t).then(() => B.toast('Copied'));
    if (it.id === 'hide') n.style.visibility = n.style.visibility === 'hidden' ? '' : 'hidden';
    if (it.id === 'copy:html') copy(n.outerHTML);
    if (it.id === 'copy:sel') copy(cssPath(n));
    if (it.id === 'copy:js') copy(`document.querySelector(${JSON.stringify(cssPath(n))})`);
    if (it.id === 'scroll') n.scrollIntoView({ block: 'center', behavior: 'smooth' });
    if (it.id === 'global') { let i = 1; while (`temp${i}` in window) i++; window[`temp${i}`] = n; push('log', [`temp${i}`], { echo: true }); push('log', [n], { result: true }); B.devtools({ panel: 'console' }); }
  }, 'Element');
}

function useMutations(root) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (!root) return undefined;
    let t = 0;
    const mo = new MutationObserver(muts => {
      if (muts.every(m => isOurs(m.target))) return;
      clearTimeout(t);
      t = setTimeout(() => setV(x => x + 1), 250);
    });
    mo.observe(root, { subtree: true, childList: true, attributes: true, characterData: true });
    return () => { mo.disconnect(); clearTimeout(t); };
  }, [root]);
  return v;
}

function matchedRules(el) {
  const out = [];
  const walk = (rules, src) => {
    for (const r of rules) {
      if (r.selectorText && r.style) {
        let ok = false;
        try { ok = el.matches(r.selectorText); } catch { /* pseudo */ }
        if (ok) out.push({ sel: r.selectorText, style: r.style, src });
      } else if (r.cssRules) {
        if (r.media && !matchMedia(r.media.mediaText).matches) continue;
        walk(r.cssRules, src);
      }
    }
  };
  for (const s of document.styleSheets) {
    let rules;
    try { rules = s.cssRules; } catch { continue; }
    const node = s.ownerNode;
    const src = node?.dataset?.viteDevId?.split('/').pop() || (s.href ? s.href.split('/').pop().split('?')[0] : 'inline');
    walk(rules, src);
  }
  return out.reverse();
}

const COMPUTED = ['display', 'position', 'top', 'left', 'width', 'height', 'margin', 'padding', 'border', 'box-sizing', 'color', 'background-color', 'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'text-align', 'opacity', 'z-index', 'overflow', 'transform', 'clip-path', 'filter', 'cursor', 'gap', 'grid-template-columns', 'flex-direction', 'align-items', 'justify-content'];

// Declarations as written, so shorthands with var() don't show as empty longhands.
function decls(style) {
  const out = [];
  const text = style.cssText;
  let depth = 0, quote = '', start = 0;
  for (let i = 0; i <= text.length; i++) {
    const c = text[i];
    if (quote) { if (c === quote && text[i - 1] !== '\\') quote = ''; continue; }
    if (c === '"' || c === "'") quote = c;
    else if (c === '(') depth++;
    else if (c === ')') depth--;
    else if (i === text.length || (c === ';' && depth === 0)) {
      const part = text.slice(start, i).trim();
      start = i + 1;
      const j = part.indexOf(':');
      if (j > 0) {
        const v = part.slice(j + 1).trim();
        out.push([part.slice(0, j).trim(), v.replace(/\s*!important$/, ''), /!important$/.test(v)]);
      }
    }
  }
  return out;
}

function Swatch({ v }) {
  const m = /(#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\))/i.exec(v);
  return m ? <span className="dt-sw" style={{ background: m[1] }} /> : null;
}

function StylesPane({ el, tab, setTab }) {
  const [add, setAdd] = useState('');
  const [, bump] = useState(0);
  if (!el || el.nodeType !== 1) return <div className="dt-side muted pad">Select an element</div>;
  const rules = tab === 'styles' ? matchedRules(el) : [];
  const cs = getComputedStyle(el);
  const b = el.getBoundingClientRect();
  const n = k => Math.round(parseFloat(cs[k]) || 0);
  return (
    <div className="dt-side">
      <div className="dt-subtabs">
        {[['styles', 'Styles'], ['computed', 'Computed']].map(([k, l]) => <button key={k} type="button" className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      {tab === 'styles' ? (
        <div className="dt-rules">
          <div className="dt-rule">
            <div className="dt-sel">element.style {'{'}</div>
            {decls(el.style).map(([p, v]) => <div key={p} className="dt-decl"><span className="dt-pn">{p}</span>: <Swatch v={v} /><span className="dt-pv">{v}</span>;</div>)}
            <form onSubmit={e => { e.preventDefault(); const [k, ...v] = add.split(':'); if (k && v.length) { el.style.setProperty(k.trim(), v.join(':').replace(/;$/, '').trim()); setAdd(''); bump(x => x + 1); } }}>
              <input className="dt-add" value={add} onChange={e => setAdd(e.target.value)} placeholder="property: value" aria-label="Add a style to this element" spellCheck={false} />
            </form>
            <div className="dt-sel">{'}'}</div>
          </div>
          {rules.slice(0, 60).map((r, i) => (
            <div key={i} className="dt-rule">
              <div className="dt-sel"><span className="dt-src">{r.src}</span>{r.sel} {'{'}</div>
              {decls(r.style).map(([p, v, imp], j) => <div key={j} className="dt-decl"><span className="dt-pn">{p}</span>: <Swatch v={v} /><span className="dt-pv">{v}{imp ? ' !important' : ''}</span>;</div>)}
              <div className="dt-sel">{'}'}</div>
            </div>
          ))}
        </div>
      ) : (
        <div className="dt-rules">
          <div className="dt-boxm">
            <div className="bm-m"><span>margin</span><i className="t">{n('marginTop') || '–'}</i><i className="r">{n('marginRight') || '–'}</i><i className="b">{n('marginBottom') || '–'}</i><i className="l">{n('marginLeft') || '–'}</i>
              <div className="bm-b"><span>border</span><i className="t">{n('borderTopWidth') || '–'}</i><i className="r">{n('borderRightWidth') || '–'}</i><i className="b">{n('borderBottomWidth') || '–'}</i><i className="l">{n('borderLeftWidth') || '–'}</i>
                <div className="bm-p"><span>padding</span><i className="t">{n('paddingTop') || '–'}</i><i className="r">{n('paddingRight') || '–'}</i><i className="b">{n('paddingBottom') || '–'}</i><i className="l">{n('paddingLeft') || '–'}</i>
                  <div className="bm-c">{Math.round(b.width - n('paddingLeft') - n('paddingRight') - n('borderLeftWidth') - n('borderRightWidth'))} × {Math.round(b.height - n('paddingTop') - n('paddingBottom') - n('borderTopWidth') - n('borderBottomWidth'))}</div>
                </div>
              </div>
            </div>
          </div>
          {COMPUTED.map(p => <div key={p} className="dt-decl"><span className="dt-pn">{p}</span>: <Swatch v={cs.getPropertyValue(p)} /><span className="dt-pv">{cs.getPropertyValue(p)}</span></div>)}
        </div>
      )}
    </div>
  );
}

function Elements({ isWeb, tid }) {
  const root = document.documentElement;
  const sel = useSelected();
  const [open, setOpen] = useState(() => new Set());
  const [hov, setHov] = useState(null);
  const [side, setSide] = useState('styles');
  const v = useMutations(root);
  const tree = useRef(null);

  const toScroll = useRef(null);
  const reveal = useCallback(el => {
    setOpen(o => {
      let grew = false;
      const nx = new Set(o);
      for (let e = el.parentElement; e; e = e.parentElement) if (!nx.has(idOf(e))) { nx.add(idOf(e)); grew = true; }
      return grew ? nx : o;
    });
    toScroll.current = el;
  }, []);
  // After the tree has rendered the newly opened rows, bring the selected one into view.
  useLayoutEffect(() => {
    const el = toScroll.current;
    if (!el) return;
    const row = tree.current?.querySelector(`[data-nid="${idOf(el)}"]`);
    if (row) {
      const box = tree.current;
      const top = row.offsetTop;
      if (top < box.scrollTop || top > box.scrollTop + box.clientHeight - 24) box.scrollTop = top - box.clientHeight / 2;
      toScroll.current = null;
    }
  });
  useEffect(() => {
    if (!selected || !selected.isConnected) {
      const start = pageRoot()?.firstElementChild || pageRoot() || document.body;
      selectEl(start);
    }
    reveal(selected);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (sel?.isConnected) reveal(sel); }, [sel, reveal]);

  const toggle = (id, deep) => setOpen(o => {
    const nx = new Set(o);
    if (nx.has(id)) nx.delete(id);
    else { nx.add(id); if (deep) deep.querySelectorAll('*').forEach(e => nx.add(idOf(e))); }
    return nx;
  });
  const onKey = e => {
    if (!sel) return;
    const rows = [...tree.current.querySelectorAll('[data-nid]')];
    const i = rows.findIndex(r => Number(r.dataset.nid) === idOf(sel));
    const nodeAt = r => nodeOf(Number(r?.dataset.nid));
    if (e.key === 'ArrowDown' && rows[i + 1]) { e.preventDefault(); selectEl(nodeAt(rows[i + 1])); }
    if (e.key === 'ArrowUp' && rows[i - 1]) { e.preventDefault(); selectEl(nodeAt(rows[i - 1])); }
    if (e.key === 'ArrowRight') { e.preventDefault(); setOpen(o => new Set(o).add(idOf(sel))); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); if (open.has(idOf(sel))) toggle(idOf(sel)); else if (sel.parentElement) selectEl(sel.parentElement); }
    if (e.key === 'h' && !e.metaKey && !e.ctrlKey) sel.style.visibility = sel.style.visibility === 'hidden' ? '' : 'hidden';
  };
  const crumbs = [];
  for (let e = sel; e && e.nodeType === 1; e = e.parentElement) crumbs.unshift(e);

  return (
    <div className="dt-elements">
      {isWeb && (
        <div className="dt-webnote">
          <Icon name="globe" size={16} />
          <span>This tab shows a website. Its page is inspected by the system inspector{isTauri ? '' : ', which opens in the VANTA app'}; here you are looking at VANTA itself.</span>
          {isTauri && <button type="button" className="btn-o" onClick={() => web.inspect(tid)}>Inspect website</button>}
        </div>
      )}
      <div className="dt-split">
        <div className="dt-tree" ref={tree} tabIndex={0} onKeyDown={onKey} data-v={v}>
          <div className="dt-row"><span className="dt-cm">&lt;!DOCTYPE html&gt;</span></div>
          <Node n={root} depth={0} open={open} toggle={toggle} sel={sel} hover={setHov} onSel={selectEl} />
        </div>
        <StylesPane el={sel} key={sel ? idOf(sel) : 0} tab={side} setTab={setSide} v={v} />
      </div>
      <div className="dt-crumbs">{crumbs.map(e => <button key={idOf(e)} type="button" className={e === sel ? 'on' : ''} onClick={() => selectEl(e)}>{label(e)}</button>)}</div>
      {hov && hov.nodeType === 1 && <Highlight el={hov} />}
    </div>
  );
}

/* Console */
function fmtArgs(args) {
  if (typeof args[0] === 'string' && /%[sdifoOc]/.test(args[0])) {
    const [fmt, ...rest] = args;
    const parts = [];
    let style = '';
    let i = 0;
    fmt.split(/(%[sdifoOc])/).forEach(tok => {
      if (/^%[sdifoOc]$/.test(tok)) {
        const v = rest[i++];
        if (tok === '%c') style = v || '';
        else if (tok === '%o' || tok === '%O') parts.push({ value: v });
        else parts.push({ text: tok === '%d' || tok === '%i' ? String(parseInt(v, 10)) : tok === '%f' ? String(parseFloat(v)) : String(v), style });
      } else if (tok) parts.push({ text: tok, style });
    });
    return [...parts, ...rest.slice(i).map(value => ({ value }))];
  }
  return args.map(value => (typeof value === 'string' ? { text: value } : { value }));
}
const cssToObj = s => Object.fromEntries((s || '').split(';').map(x => x.split(':')).filter(x => x.length > 1).map(([k, ...v]) => [k.trim().replace(/-([a-z])/g, (_, c) => c.toUpperCase()), v.join(':').trim()]));

function preview(v, depth = 0) {
  if (v === null) return <span className="v-null">null</span>;
  if (v === undefined) return <span className="v-und">undefined</span>;
  const t = typeof v;
  if (t === 'string') return depth ? <span className="v-str">'{v.length > 80 ? v.slice(0, 80) + '…' : v}'</span> : <span>{v}</span>;
  if (t === 'number' || t === 'bigint') return <span className="v-num">{String(v)}</span>;
  if (t === 'boolean') return <span className="v-bool">{String(v)}</span>;
  if (t === 'symbol') return <span className="v-sym">{v.toString()}</span>;
  if (t === 'function') return <span className="v-fn"><i>ƒ</i> {v.name || 'anonymous'}()</span>;
  if (v instanceof Element) return <button type="button" className="v-el" onClick={() => { selectEl(v); B.devtools({ panel: 'elements' }); }}>{label(v)}</button>;
  if (v instanceof Error) return <span className="v-err">{v.stack || `${v.name}: ${v.message}`}</span>;
  if (depth > 1) return <span className="v-obj">{Array.isArray(v) ? `Array(${v.length})` : '{…}'}</span>;
  if (Array.isArray(v)) return <span className="v-obj">({v.length}) [{v.slice(0, 8).map((x, i) => <Fragment key={i}>{i ? ', ' : ''}{preview(x, depth + 1)}</Fragment>)}{v.length > 8 ? ', …' : ''}]</span>;
  let keys = [];
  try { keys = Object.keys(v); } catch { /* exotic */ }
  const name = v.constructor && v.constructor !== Object ? v.constructor.name + ' ' : '';
  return <span className="v-obj">{name}{'{'}{keys.slice(0, 6).map((k, i) => <Fragment key={k}>{i ? ', ' : ''}<span className="v-key">{k}</span>: {preview(v[k], depth + 1)}</Fragment>)}{keys.length > 6 ? ', …' : ''}{'}'}</span>;
}

function Value({ v, root = true }) {
  const [open, setOpen] = useState(false);
  const expandable = v && typeof v === 'object' && !(v instanceof Element) && !(v instanceof Error);
  if (!expandable) return preview(v, root ? 0 : 1);
  let keys = [];
  try { keys = Object.keys(v); } catch { /* exotic */ }
  return (
    <span className="v-tree">
      <button type="button" className={`dt-tw ${open ? 'open' : ''}`} onClick={() => setOpen(o => !o)} aria-label={open ? 'Collapse' : 'Expand'}>▶</button>{preview(v, 1)}
      {open && (
        <span className="v-kids">
          {keys.slice(0, 200).map(k => { let x; try { x = v[k]; } catch (e) { x = e; } return <span key={k} className="v-kv"><span className="v-key">{k}</span>: <Value v={x} root={false} /></span>; })}
          {keys.length > 200 && <span className="muted">… {keys.length - 200} more</span>}
          {Array.isArray(v) && <span className="v-kv"><span className="v-key dim">length</span>: <span className="v-num">{v.length}</span></span>}
        </span>
      )}
    </span>
  );
}

function evaluate(code) {
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const copy = x => navigator.clipboard?.writeText(typeof x === 'string' ? x : JSON.stringify(x, null, 2));
  const clear = () => { clearLog(); return undefined; };
  const uses = /\$0|\$\$?\(|\bclear\(|\bcopy\(/.test(code);
  // eslint-disable-next-line no-new-func
  const scoped = new Function('$0', '$', '$$', 'clear', 'copy', '__c', 'return eval(__c)');
  const run = c => (uses ? scoped(selected, $, $$, clear, copy, c) : (0, eval)(c));
  try { return run(/^\s*\{/.test(code) ? `(${code})` : code); } catch (e) {
    if (e instanceof SyntaxError && /\bawait\b/.test(code)) return run(`(async () => { return (${code}) })()`);
    throw e;
  }
}

const LEVELS = { verbose: ['debug'], info: ['log', 'info'], warnings: ['warn'], errors: ['error'] };

function Console() {
  const list = useSyncExternalStore(onLog, () => consoleLog().length + ':' + (consoleLog()[consoleLog().length - 1]?.id || 0));
  const logs = consoleLog();
  const [code, setCode] = useState('');
  const [filter, setFilter] = useState('');
  const [levels, setLevels] = useState({ verbose: false, info: true, warnings: true, errors: true });
  const hist = useRef({ items: [], i: -1 });
  const box = useRef(null);
  useLayoutEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [list]);

  const shown = logs.filter(l => {
    if (l.echo || l.result || l.system) return true;
    const lvl = Object.entries(LEVELS).find(([, v]) => v.includes(l.level))?.[0];
    if (!levels[lvl]) return false;
    if (!filter) return true;
    return l.args.some(a => String(typeof a === 'object' ? JSON.stringify(a) : a).toLowerCase().includes(filter.toLowerCase()));
  });
  const runCode = () => {
    const c = code.trim();
    if (!c) return;
    hist.current.items.push(c);
    hist.current.i = -1;
    setCode('');
    push('log', [c], { echo: true });
    try {
      const v = evaluate(c);
      if (v instanceof Promise) v.then(x => push('log', [x], { result: true }), e => push('error', [`Uncaught (in promise) ${e?.message || e}`]));
      else push('log', [v], { result: true });
    } catch (e) {
      push('error', [`Uncaught ${e?.name || 'Error'}: ${e?.message || e}`]);
    }
  };
  return (
    <div className="dt-console">
      <div className="dt-bar">
        <button type="button" className="dt-ib" aria-label="Clear console" title="Clear console" onClick={clearLog}><Icon name="ban" size={14} /></button>
        <span className="dt-ctx">top <Icon name="chevdown" size={11} /></span>
        <label className="dt-filter"><input value={filter} onChange={e => setFilter(e.target.value)} placeholder="Filter" aria-label="Filter console" /></label>
        <button type="button" className="dt-lvl" onClick={e => {
          const r = e.currentTarget.getBoundingClientRect();
          openMenu(Object.keys(LEVELS).map(k => ({ id: k, label: k[0].toUpperCase() + k.slice(1), checked: levels[k] })), { x: r.left, y: r.bottom + 4 }, it => setLevels(l => ({ ...l, [it.id]: !l[it.id] })));
        }}>{levels.verbose ? 'All levels' : 'Default levels'} <Icon name="chevdown" size={11} /></button>
      </div>
      <div className="dt-logs" ref={box} onClick={e => { if (!window.getSelection()?.toString() && e.target === e.currentTarget) box.current.querySelector('textarea')?.focus(); }}>
        {shown.map(l => (
          <div key={l.id} className={`dt-log lv-${l.level} ${l.echo ? 'echo' : ''} ${l.result ? 'res' : ''}`}>
            <span className="dt-li">{l.echo ? '›' : l.result ? '‹' : l.level === 'error' ? <Icon name="x" size={11} /> : l.level === 'warn' ? '⚠' : ''}</span>
            <span className="dt-lm">
              {l.echo ? <code>{l.args[0]}</code> : l.result && typeof l.args[0] === 'string' ? <span className="v-str">'{l.args[0]}'</span> : fmtArgs(l.args).map((p, i) => (p.text !== undefined
                ? <span key={i} style={cssToObj(p.style)}>{p.text}{' '}</span>
                : <Fragment key={i}><Value v={p.value} />{' '}</Fragment>))}
            </span>
            {l.src && <span className="dt-src">{l.src}</span>}
          </div>
        ))}
        <div className="dt-prompt">
          <span className="dt-li">›</span>
          <textarea value={code} rows={Math.min(8, code.split('\n').length)} spellCheck={false} aria-label="Console prompt"
            onChange={e => setCode(e.target.value)}
            onKeyDown={e => {
              const h = hist.current;
              if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); runCode(); }
              else if (e.key === 'ArrowUp' && !code.includes('\n') && h.items.length) { e.preventDefault(); h.i = h.i < 0 ? h.items.length - 1 : Math.max(0, h.i - 1); setCode(h.items[h.i]); }
              else if (e.key === 'ArrowDown' && h.i >= 0) { e.preventDefault(); h.i++; if (h.i >= h.items.length) { h.i = -1; setCode(''); } else setCode(h.items[h.i]); }
              else if (e.key === 'l' && e.ctrlKey) { e.preventDefault(); clearLog(); }
            }} />
        </div>
      </div>
    </div>
  );
}

let bannered = false;
function banner() {
  if (bannered) return;
  bannered = true;
  push('log', ['%cStop.', 'color:#e3233f;font:italic 900 34px/1.1 Archivo,sans-serif;letter-spacing:-.01em'], { system: true });
  push('log', ['%cThis is a tool for developers. If someone asked you to paste something here, they are asking for the keys to this window.', 'font-size:13px;color:#dcd8cf'], { system: true });
  push('log', ['%cYou are not the only one with it open.', 'font-size:13px;color:#8a8790;font-style:italic'], { system: true });
}

/* Sources */
function scriptEntries() {
  const list = performance.getEntriesByType('resource').filter(e => /\.(m?jsx?|css)(\?|$)/.test(e.name) && !/node_modules|@vite|@react-refresh/.test(e.name));
  return [...new Map(list.map(e => [e.name.split('?')[0], e])).values()];
}

function Sources() {
  const [side, setSide] = useState('page');
  const [file, setFile] = useState(null);
  const [text, setText] = useState('');
  const [openDirs, setOpenDirs] = useState(() => new Set([fs.normalize('~')]));
  fs.useFs();
  const t = activeTab(getB());
  const sheets = [...document.styleSheets].map((s, i) => ({ id: `css${i}`, name: s.ownerNode?.dataset?.viteDevId?.split('/').pop() || (s.href ? s.href.split('/').pop().split('?')[0] : `inline-${i}.css`), sheet: s }));
  const scripts = scriptEntries().filter(e => !/\.css/.test(e.name)).map(e => ({ id: e.name, name: e.name.split('/').pop().split('?')[0], url: e.name }));

  useEffect(() => {
    if (!file) return;
    let live = true;
    if (file.sheet) {
      try { setText([...file.sheet.cssRules].map(r => r.cssText).join('\n').replace(/; /g, ';\n  ').replace(/\{ /g, '{\n  ').replace(/ \}/g, '\n}')); } catch { setText('/* This stylesheet can’t be read from here. */'); }
    } else if (file.url) {
      fetch(file.url).then(r => r.text()).then(x => live && setText(x), () => live && setText('// Could not load this file.'));
    } else if (file.path) {
      try { const n = fs.stat(file.path); setText(n?.binary ? '// Binary file not shown.' : fs.read(file.path)); } catch (e) { setText(`// ${e.message}`); }
    }
    return () => { live = false; };
  }, [file]);

  const FsTree = ({ dir, depth }) => {
    let list = [];
    try { list = fs.list(dir).sort((a, b) => (a.node.type === 'dir' ? 0 : 1) - (b.node.type === 'dir' ? 0 : 1) || a.name.localeCompare(b.name)); } catch { return null; }
    return list.map(k => (
      <Fragment key={k.path}>
        <button type="button" className={`dt-file ${file?.path === k.path ? 'on' : ''}`} style={{ paddingLeft: 8 + depth * 12 }}
          onClick={() => (k.node.type === 'dir' ? setOpenDirs(s => { const n = new Set(s); n.has(k.path) ? n.delete(k.path) : n.add(k.path); return n; }) : setFile({ id: k.path, name: k.name, path: k.path }))}>
          {k.node.type === 'dir' ? <><span className={`dt-tw ${openDirs.has(k.path) ? 'open' : ''}`}>▶</span><Icon name="folder" size={13} /></> : <><span className="dt-tw sp" /><Icon name="file" size={13} /></>}
          <span>{k.name}</span>{k.locked && <Icon name="lock" size={11} />}
        </button>
        {k.node.type === 'dir' && openDirs.has(k.path) && !k.locked && <FsTree dir={k.path} depth={depth + 1} />}
      </Fragment>
    ));
  };

  const lines = text.split('\n');
  return (
    <div className="dt-sources">
      <div className="dt-nav">
        <div className="dt-subtabs">
          {[['page', 'Page'], ['fs', 'Filesystem']].map(([k, l]) => <button key={k} type="button" className={side === k ? 'on' : ''} onClick={() => setSide(k)}>{l}</button>)}
        </div>
        <div className="dt-files">
          {side === 'page' ? (
            <>
              <div className="dt-file head"><Icon name="window" size={13} /><span>top</span></div>
              <div className="dt-file head" style={{ paddingLeft: 20 }}><Icon name="globe" size={13} /><span>{parse(cur(t).url).kind === 'web' ? hostOf(cur(t).url) : 'vanta://' + (parse(cur(t).url).page || '')}</span></div>
              {sheets.map(s => <button key={s.id} type="button" className={`dt-file ${file?.id === s.id ? 'on' : ''}`} style={{ paddingLeft: 32 }} onClick={() => setFile(s)}><Icon name="file" size={13} /><span>{s.name}</span></button>)}
              {scripts.map(s => <button key={s.id} type="button" className={`dt-file ${file?.id === s.id ? 'on' : ''}`} style={{ paddingLeft: 32 }} onClick={() => setFile(s)}><Icon name="code" size={13} /><span>{s.name}</span></button>)}
            </>
          ) : <FsTree dir="/" depth={0} />}
        </div>
      </div>
      <div className="dt-code">
        {file ? (
          <>
            <div className="dt-codetab">{file.name}</div>
            <div className="dt-codebody">
              <table><tbody>{lines.slice(0, 5000).map((l, i) => <tr key={i}><td className="vs-n">{i + 1}</td><td className="vs-l">{l}</td></tr>)}</tbody></table>
            </div>
          </>
        ) : <div className="dt-empty"><p>Select a file to view its source</p><small>{isMac ? '⌘P' : 'Ctrl+P'} opens files by name in other browsers. Here, pick from the list.</small></div>}
      </div>
    </div>
  );
}

/* Network */
function Network() {
  const [rows, setRows] = useState([]);
  const [sel, setSel] = useState(null);
  const [type, setType] = useState('All');
  const [filter, setFilter] = useState('');
  const [rec, setRec] = useState(true);
  const [tab, setTab] = useState('headers');
  const [, tick] = useState(0);
  const staged = useMemo(() => stagedRequests(userName(), realName()), []);
  useEffect(() => {
    const read = () => {
      const nav = performance.getEntriesByType('navigation').map(e => ({ id: 'doc', name: location.pathname.split('/').pop() || location.host, url: location.href, method: 'GET', status: 200, type: 'document', initiator: 'Other', size: e.transferSize || e.encodedBodySize || 0, time: Math.round(e.duration), start: 0 }));
      const res = performance.getEntriesByType('resource').map((e, i) => ({
        id: `r${i}:${e.name}`, name: e.name.split('/').pop().split('?')[0] || e.name, url: e.name, method: 'GET', status: e.responseStatus || 200,
        type: { script: 'script', link: 'stylesheet', css: 'stylesheet', img: 'img', fetch: 'fetch', xmlhttprequest: 'xhr', other: /\.woff2?/.test(e.name) ? 'font' : 'other' }[e.initiatorType] || e.initiatorType,
        initiator: e.initiatorType === 'script' ? 'main.jsx' : e.initiatorType, size: e.transferSize || e.encodedBodySize || 0, time: Math.round(e.duration), start: Math.round(e.startTime),
      }));
      setRows([...nav, ...res]);
    };
    read();
    if (!rec) return undefined;
    const po = new PerformanceObserver(read);
    try { po.observe({ type: 'resource', buffered: false }); } catch { /* old engine */ }
    const h = setInterval(() => tick(n => n + 1), 1000);
    return () => { po.disconnect(); clearInterval(h); };
  }, [rec]);
  const all = [...rows, ...staged];
  const TYPES = { All: () => true, 'Fetch/XHR': r => ['fetch', 'xhr', 'eventsource', 'ping'].includes(r.type), Doc: r => r.type === 'document', CSS: r => r.type === 'stylesheet', JS: r => r.type === 'script', Font: r => r.type === 'font', Img: r => r.type === 'img' };
  const shown = all.filter(r => TYPES[type](r) && (!filter || r.url.toLowerCase().includes(filter.toLowerCase())));
  const span = Math.max(1, ...all.map(r => (r.start || 0) + (r.time ?? (Date.now() - BOOT))));
  const s = all.find(r => r.id === sel);
  const total = shown.reduce((n, r) => n + (r.size || 0), 0);
  const kb = n => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} kB` : `${(n / 1048576).toFixed(1)} MB`);
  return (
    <div className="dt-network">
      <div className="dt-bar">
        <button type="button" className={`dt-ib rec ${rec ? 'on' : ''}`} aria-label={rec ? 'Stop recording network log' : 'Record network log'} title="Record network log" onClick={() => setRec(r => !r)}><span className="dot" /></button>
        <button type="button" className="dt-ib" aria-label="Clear" title="Clear" onClick={() => { performance.clearResourceTimings(); setRows([]); }}><Icon name="ban" size={14} /></button>
        <label className="dt-filter"><input value={filter} onChange={e => setFilter(e.target.value)} placeholder="Filter" aria-label="Filter requests" /></label>
        <label className="dt-check"><input type="checkbox" /> Preserve log</label>
        <label className="dt-check"><input type="checkbox" /> Disable cache</label>
      </div>
      <div className="dt-types">{Object.keys(TYPES).map(k => <button key={k} type="button" className={type === k ? 'on' : ''} onClick={() => setType(k)}>{k}</button>)}</div>
      <div className={`dt-netsplit ${s ? 'with' : ''}`}>
        <div className="dt-tblwrap">
          <table className="dt-tbl">
            <thead><tr><th>Name</th>{!s && <><th>Status</th><th>Type</th><th>Initiator</th><th>Size</th><th>Time</th><th className="wf">Waterfall</th></>}</tr></thead>
            <tbody>
              {shown.map(r => (
                <tr key={r.id} className={`${sel === r.id ? 'sel' : ''} ${r.status >= 400 ? 'bad' : ''} ${r.pending ? 'pend' : ''}`} onClick={() => setSel(r.id)}>
                  <td title={r.url}>{r.name}</td>
                  {!s && <>
                    <td>{r.pending ? '(pending)' : r.status}</td><td>{r.type}</td><td className="muted">{r.initiator}</td>
                    <td>{r.pending ? '0 B' : kb(r.size)}</td><td>{r.pending ? 'Pending' : `${r.time} ms`}</td>
                    <td className="wf"><span className="wf-bar" style={{ left: `${((r.start || 0) / span) * 100}%`, width: `${Math.max(0.5, ((r.time ?? (Date.now() - BOOT - (r.start || 0))) / span) * 100)}%` }} /></td>
                  </>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {s && (
          <div className="dt-detail">
            <div className="dt-subtabs">
              <button type="button" className="dt-ib" aria-label="Close" onClick={() => setSel(null)}><Icon name="x" size={12} /></button>
              {[['headers', 'Headers'], ['preview', 'Preview'], ['response', 'Response'], ['timing', 'Timing']].map(([k, l]) => <button key={k} type="button" className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
            </div>
            <div className="dt-detailbody">
              {tab === 'headers' && (
                <>
                  <h4>General</h4>
                  <dl><dt>Request URL</dt><dd>{s.url}</dd><dt>Request Method</dt><dd>{s.method}</dd><dt>Status Code</dt><dd>{s.pending ? '(pending)' : <><span className={`dot ${s.status < 400 ? 'ok' : 'bad'}`} />{s.status}</>}</dd><dt>Remote Address</dt><dd>{s.url.includes('vanta') ? '10.13.0.13:443' : '[::1]:1420'}</dd><dt>Referrer Policy</dt><dd>strict-origin-when-cross-origin</dd></dl>
                  {s.resHeaders && <><h4>Response Headers</h4><dl>{Object.entries(s.resHeaders).map(([k, v]) => <Fragment key={k}><dt>{k}</dt><dd>{v}</dd></Fragment>)}</dl></>}
                  {s.reqHeaders && <><h4>Request Headers</h4><dl>{Object.entries(s.reqHeaders).map(([k, v]) => <Fragment key={k}><dt>{k}</dt><dd>{v}</dd></Fragment>)}</dl></>}
                  {!s.reqHeaders && <p className="muted">Provisional headers are shown.</p>}
                </>
              )}
              {tab === 'preview' && (s.body ? <Value v={(() => { try { return JSON.parse(s.body); } catch { return s.body; } })()} /> : <p className="muted">{s.pending ? 'This request is still open.' : 'This request has no response data available.'}</p>)}
              {tab === 'response' && (s.body ? <pre>{s.body}</pre> : <p className="muted">{s.pending ? 'Waiting for the next event…' : 'This request has no response data available.'}</p>)}
              {tab === 'timing' && <p className="muted">{s.pending ? `Started ${Math.round((Date.now() - BOOT) / 1000)} s ago. Still connected.` : `Total ${s.time} ms`}</p>}
            </div>
          </div>
        )}
      </div>
      <div className="dt-status">{shown.length} requests · {kb(total)} transferred</div>
    </div>
  );
}

/* Application */
function Application() {
  const [store, setStore] = useState('local');
  const [sel, setSel] = useState(null);
  const [, bump] = useState(0);
  const area = store === 'local' ? localStorage : store === 'session' ? sessionStorage : null;
  const keys = area ? Object.keys(area).sort() : [];
  const cookies = document.cookie ? document.cookie.split('; ').map(c => c.split('=')) : [];
  const val = sel && area ? area.getItem(sel) : null;
  let pretty = val;
  try { pretty = val && JSON.stringify(JSON.parse(val), null, 2); } catch { /* plain */ }
  return (
    <div className="dt-app">
      <nav className="dt-nav">
        <h5>Application</h5>
        <button type="button" className="dt-file" onClick={() => setStore('manifest')}><Icon name="file" size={13} />Manifest</button>
        <button type="button" className="dt-file" onClick={() => setStore('sw')}><Icon name="tools" size={13} />Service workers</button>
        <h5>Storage</h5>
        <button type="button" className={`dt-file ${store === 'local' ? 'on' : ''}`} onClick={() => { setStore('local'); setSel(null); }}><Icon name="db" size={13} />Local storage</button>
        <button type="button" className={`dt-file ${store === 'session' ? 'on' : ''}`} onClick={() => { setStore('session'); setSel(null); }}><Icon name="db" size={13} />Session storage</button>
        <button type="button" className={`dt-file ${store === 'idb' ? 'on' : ''}`} onClick={() => setStore('idb')}><Icon name="db" size={13} />IndexedDB</button>
        <button type="button" className={`dt-file ${store === 'cookies' ? 'on' : ''}`} onClick={() => setStore('cookies')}><Icon name="cookie" size={13} />Cookies</button>
      </nav>
      <div className="dt-appmain">
        {area ? (
          <>
            <div className="dt-bar">
              <button type="button" className="dt-ib" title="Refresh" aria-label="Refresh" onClick={() => bump(n => n + 1)}><Icon name="reload" size={13} /></button>
              <button type="button" className="dt-ib" title="Delete selected" aria-label="Delete selected" disabled={!sel} onClick={() => B.dialog('confirm', { title: `Delete “${sel}”?`, body: 'VANTA may forget something it was keeping for you.', ok: 'Delete', onOk: () => { area.removeItem(sel); setSel(null); bump(n => n + 1); } })}><Icon name="x" size={13} /></button>
              <span className="muted">{location.origin}</span>
            </div>
            <div className="dt-kv">
              <table className="dt-tbl"><thead><tr><th>Key</th><th>Value</th></tr></thead>
                <tbody>{keys.map(k => <tr key={k} className={sel === k ? 'sel' : ''} onClick={() => setSel(k)}><td>{k}</td><td>{(area.getItem(k) || '').slice(0, 160)}</td></tr>)}</tbody>
              </table>
              {sel && <pre className="dt-val">{pretty}</pre>}
            </div>
          </>
        ) : store === 'cookies' ? (
          <table className="dt-tbl"><thead><tr><th>Name</th><th>Value</th><th>Domain</th></tr></thead><tbody>{cookies.length ? cookies.map(([k, v]) => <tr key={k}><td>{k}</td><td>{v}</td><td>{location.hostname}</td></tr>) : <tr><td colSpan={3} className="muted">No cookies</td></tr>}</tbody></table>
        ) : store === 'manifest' ? (
          <div className="pad"><h4>Identity</h4><dl className="dt-dl"><dt>Name</dt><dd>VANTA</dd><dt>Short name</dt><dd>VANTA</dd><dt>Installed by</dt><dd>Your organization</dd></dl></div>
        ) : store === 'sw' ? (
          <div className="pad muted">No service workers. Something else is listening.</div>
        ) : <div className="pad muted">No databases.</div>}
      </div>
    </div>
  );
}

/* Device toolbar */
const DEVICES = [['Responsive', null], ['iPhone SE', [375, 667]], ['iPhone 15 Pro', [393, 852]], ['Pixel 8', [412, 915]], ['iPad Air', [820, 1180]]];
function useDevice(w, h) {
  useEffect(() => {
    const st = document.querySelector('.stage-b');
    if (!st || !w) return undefined;
    st.dataset.device = '1';
    st.style.setProperty('--dw', `${w}px`);
    st.style.setProperty('--dh', `${h}px`);
    return () => { delete st.dataset.device; };
  }, [w, h]);
}

export default function DevTools({ dock }) {
  const dt = useB(s => s.devtools);
  const t = useB(s => activeTab(s));
  const isWeb = parse(cur(t).url).kind === 'web';
  const [device, setDevice] = useState(null);
  const [devOn, setDevOn] = useState(false);
  const [pickHover, setPickHover] = useState(null);
  const counts = useSyncExternalStore(onLog, () => consoleLog().reduce((a, l) => a + (l.level === 'error' ? 1000 : l.level === 'warn' ? 1 : 0), 0));
  const errors = Math.floor(counts / 1000), warns = counts % 1000;
  useDevice(devOn ? (device || [375, 667])[0] : 0, devOn ? (device || [375, 667])[1] : 0);
  useEffect(() => { if (dt.panel === 'console') banner(); }, [dt.panel]);

  // The picker: hover to highlight, click to select.
  useEffect(() => {
    if (!dt.picking) { setPickHover(null); return undefined; }
    const over = e => { if (isOurs(e.target)) return; setPickHover(e.target); };
    const click = e => {
      if (isOurs(e.target)) return;
      e.preventDefault(); e.stopPropagation();
      selectEl(e.target);
      B.devtools({ picking: false, panel: 'elements' });
    };
    const key = e => { if (e.key === 'Escape') B.devtools({ picking: false }); };
    document.addEventListener('pointerover', over, true);
    document.addEventListener('click', click, true);
    document.addEventListener('pointerdown', stopIt, true);
    window.addEventListener('keydown', key, true);
    return () => {
      document.removeEventListener('pointerover', over, true);
      document.removeEventListener('click', click, true);
      document.removeEventListener('pointerdown', stopIt, true);
      window.removeEventListener('keydown', key, true);
    };
  }, [dt.picking]);

  const resize = e => {
    e.preventDefault();
    const start = dock === 'right' ? e.clientX : e.clientY;
    const size0 = dt.size;
    const move = ev => {
      const d = dock === 'right' ? start - ev.clientX : start - ev.clientY;
      B.devtools({ size: Math.max(180, Math.min((dock === 'right' ? window.innerWidth : window.innerHeight) - 220, size0 + d)) });
    };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const more = e => {
    const r = e.currentTarget.getBoundingClientRect();
    openMenu([
      { id: 'h', label: 'Dock side', header: true },
      { id: 'bottom', label: 'Dock to bottom', checked: dock === 'bottom' },
      { id: 'right', label: 'Dock to right', checked: dock === 'right' },
      { sep: true },
      { id: 'console', label: 'Show console', checked: dt.panel === 'console' },
      { id: 'web', label: 'Inspect website (system inspector)', disabled: !isTauri || !isWeb },
      { sep: true },
      { id: 'shortcuts', label: 'Shortcuts' }, { id: 'help', label: 'Help' },
    ], { x: r.right, y: r.bottom + 4, alignRight: true }, it => {
      if (it.id === 'bottom' || it.id === 'right') B.setting('devtoolsDock', it.id);
      if (it.id === 'console') B.devtools({ panel: 'console' });
      if (it.id === 'web') web.inspect(t.id);
      if (it.id === 'shortcuts' || it.id === 'help') B.newTab('vanta://help', { focusOmni: false });
    }, 'DevTools');
  };

  const Panel = { elements: Elements, console: Console, sources: Sources, network: Network, application: Application }[dt.panel] || Elements;
  return (
    <aside className={`dt dock-${dock}`} style={dock === 'right' ? { width: dt.size } : { height: dt.size }} aria-label="Developer tools">
      <div className="dt-grip" onPointerDown={resize} role="separator" aria-orientation={dock === 'right' ? 'vertical' : 'horizontal'} />
      <header className="dt-head">
        <button type="button" className={`dt-ib ${dt.picking ? 'on' : ''}`} aria-label="Select an element in the page to inspect it" title={`Select an element in the page to inspect it (${isMac ? '⌘⌥C' : 'Ctrl+Shift+C'})`} onClick={() => B.devtools(d => ({ picking: !d.picking }))}><Icon name="cursor" size={15} /></button>
        <button type="button" className={`dt-ib ${devOn ? 'on' : ''}`} aria-label="Toggle device toolbar" title="Toggle device toolbar" onClick={() => setDevOn(v => !v)}><Icon name="device" size={15} /></button>
        <span className="dt-vsep" />
        <nav className="dt-tabs" role="tablist">
          {PANELS.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={dt.panel === k} className={dt.panel === k ? 'on' : ''} onClick={() => B.devtools({ panel: k })}>{l}</button>)}
        </nav>
        <span className="grow" />
        {(errors > 0 || warns > 0) && (
          <button type="button" className="dt-counts" onClick={() => B.devtools({ panel: 'console' })}>
            {errors > 0 && <span className="e"><Icon name="x" size={11} />{errors}</span>}
            {warns > 0 && <span className="w">⚠{warns}</span>}
          </button>
        )}
        <button type="button" className="dt-ib" aria-label="Customize and control DevTools" onClick={more}><Icon name="dots" size={15} /></button>
        <button type="button" className="dt-ib" aria-label="Close DevTools" onClick={() => B.devtools({ open: false, picking: false })}><Icon name="x" size={15} /></button>
      </header>
      {devOn && (
        <div className="dt-devbar">
          <label className="sel sm">
            <select value={device ? DEVICES.find(d => d[1] && d[1][0] === device[0])?.[0] : 'Responsive'} onChange={e => setDevice(DEVICES.find(d => d[0] === e.target.value)?.[1] || null)} aria-label="Device">
              {DEVICES.map(([n]) => <option key={n}>{n}</option>)}
            </select>
            <Icon name="chevdown" size={11} />
          </label>
          <span className="mono">{(device || [375, 667]).join(' × ')}</span>
        </div>
      )}
      <div className="dt-body"><Panel isWeb={isWeb} tid={t.id} /></div>
      {dt.picking && pickHover && <Highlight el={pickHover} />}
    </aside>
  );
}

function stopIt(e) { if (!isOurs(e.target)) { e.preventDefault(); e.stopPropagation(); } }
