// The working browser's chrome: tabs, toolbar, omnibox, bookmarks bar, find bar.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Icon } from '../components/Icon.jsx';
import { VMark } from '../components/VMark.jsx';
import { AppIcon, PAGE_APP } from '../icons/AppIcon.jsx';
import { Avatar } from '../components/Avatar.jsx';
import { Folder } from '../icons/FileIcon.jsx';
import { isMac, isTauri, minimize, toggleMaximize, closeWindow } from '../lib/native.js';
import { B, useB, cur, activeTab, getB, INCOGNITO } from './store.js';
import { parse, display, resolve, titleFor, faviconFor, isSearch, searchTerms, SEARCH, PAGES, hostOf } from './urls.js';
import { mainMenu, tabMenu } from './menus.js';
import { nativeMenu } from './Menu.jsx';
import { pick } from './actions.js';
import { run } from './commands.js';
import { web, overlay } from './native.js';

const anchorAt = (el, alignRight = true) => {
  const r = el.getBoundingClientRect();
  return { x: alignRight ? r.right : r.left, y: r.bottom + 6, alignRight };
};

// Opens a menu. VANTA always draws its own: in this page, or, when a website's
// native view covers the page, in the overlay above it. The system menu is the
// fallback only if the overlay cannot be made.
export function openMenu(items, at, onPick = pick, label, { onClose } = {}) {
  const t = activeTab(getB());
  const overWeb = isTauri && parse(cur(t).url).kind === 'web';
  // Buttons that keep the menu open (zoom − / +) refresh the value they show.
  const refresh = list => list.map(i => (i.zoom ? { ...i, value: activeTab(getB()).zoom } : i));
  let shown = items;
  const chosen = item => {
    onPick(item);
    if (!item.keep) return;
    shown = refresh(shown);
    if (overWeb) overlay.update(shown);
    else B.menu({ at, items: shown, onPick: chosen, label });
  };
  if (overWeb) {
    overlay.menu(items, at, chosen, label, onClose).then(ok => {
      if (ok) return;
      nativeMenu(items, onPick, { x: at.alignRight ? at.x - 240 : at.x, y: at.y }).then(ok2 => {
        if (ok2) onClose?.();
        else B.menu({ at, items, onPick: chosen, label });
      });
    });
    return;
  }
  B.menu({ at, items, onPick: chosen, label });
}

/* Favicons */
function WebIcon({ url, size }) {
  const [bad, setBad] = useState(false);
  const src = faviconFor(url);
  useEffect(() => setBad(false), [src]);
  if (!src || bad) return <Icon name="globe" size={size - 1} />;
  return <img src={src} width={size} height={size} alt="" onError={() => setBad(true)} draggable={false} />;
}

export function PageIcon({ url, size = 16, loading }) {
  if (loading) return <span className="throbber" style={{ width: size, height: size }} aria-label="Loading" />;
  const p = parse(url);
  if (p.kind === 'internal') {
    const app = PAGE_APP[p.page];
    return app ? <AppIcon app={app} size={size} /> : <VMark size={size} />;
  }
  if (p.kind === 'source') return <Icon name="code" size={size - 2} />;
  if (p.kind === 'web') return <WebIcon url={url} size={size} />;
  return <Icon name="globe" size={size - 1} />;
}

/* Tabs */
function WindowControls() {
  return (
    <div className="winctl">
      <button aria-label="Minimize" onClick={minimize}><Icon name="minimize" size={14} /></button>
      <button aria-label="Maximize" onClick={toggleMaximize}><Icon name="maximize" size={12} /></button>
      <button aria-label="Close" className="winctl-x" onClick={closeWindow}><Icon name="x" size={14} /></button>
    </div>
  );
}

// A new tab grows out of the strip and a closed one folds away, so the others
// slide over instead of jumping; reordering slides too.
const TAB_EASE = [0.2, 0.8, 0.2, 1];
function Tab({ tab, active, onDragStart }) {
  const { url, title } = cur(tab);
  const full = tab.pinned ? 56 : 240;
  return (
    <motion.div layout="position" className={`tab ${active ? 'on' : ''} ${tab.pinned ? 'pinned' : ''}`} role="tab" aria-selected={active}
      initial={{ maxWidth: 0, minWidth: 0, opacity: 0 }}
      animate={{ maxWidth: full, minWidth: tab.pinned ? 56 : 52, opacity: 1 }}
      exit={{ maxWidth: 0, minWidth: 0, opacity: 0, pointerEvents: 'none' }}
      transition={{ duration: 0.2, ease: TAB_EASE, layout: { type: 'spring', stiffness: 520, damping: 42 } }}
      title={`${title}\n${hostOf(url) || url}`} data-tab={tab.id}
      onPointerDown={e => { if (e.button === 0 && !e.target.closest('.tab-x, .tab-audio')) { B.activate(tab.id); onDragStart(e, tab.id); } }}
      onAuxClick={e => { if (e.button === 1) { e.preventDefault(); B.closeTab(tab.id); } }}
      onContextMenu={e => { e.preventDefault(); openMenu(tabMenu(tab.id), { x: e.clientX, y: e.clientY }, item => pick(item, { tab: tab.id }), 'Tab'); }}>
      <span className="tab-face">
        <span className="tab-icon"><PageIcon url={url} loading={tab.loading} size={16} /></span>
        {!tab.pinned && <span className="tab-title">{title || titleFor(url)}</span>}
        {tab.muted && (
          <button type="button" className="tab-audio" aria-label="Unmute site" onClick={() => B.mute(tab.id)}><Icon name="speaker" size={13} /></button>
        )}
        {!tab.pinned && (
          <button type="button" className="tab-x" aria-label="Close tab" onClick={() => B.closeTab(tab.id)}><Icon name="x" size={12} /></button>
        )}
      </span>
    </motion.div>
  );
}

export function Tabs() {
  const tabs = useB(s => s.tabs);
  const active = useB(s => s.active);
  const strip = useRef(null);
  const drag = useRef(null);

  const onDragStart = (e, tid) => {
    drag.current = { tid, x: e.clientX, moved: false };
    const move = ev => {
      const d = drag.current;
      if (!d) return;
      if (!d.moved && Math.abs(ev.clientX - d.x) < 6) return;
      d.moved = true;
      const els = [...strip.current.querySelectorAll('[data-tab]')];
      const to = els.findIndex(el => { const r = el.getBoundingClientRect(); return ev.clientX < r.left + r.width / 2; });
      const from = getB().tabs.findIndex(t => t.id === d.tid);
      const target = to < 0 ? els.length - 1 : to > from ? to - 1 : to;
      if (target !== from) B.move(d.tid, target);
    };
    const up = () => { drag.current = null; window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  return (
    <header className={`tabstrip ${isTauri && isMac ? 'native-lights' : ''}`} data-tauri-drag-region>
      {!isTauri && <span className="lights" aria-hidden="true"><i /><i /><i /></span>}
      {INCOGNITO && <span className="incog-chip"><Icon name="incognito" size={15} /> Incognito</span>}
      <div className="tabs" role="tablist" ref={strip} data-tauri-drag-region>
        <AnimatePresence initial={false}>
          {tabs.map(t => <Tab key={t.id} tab={t} active={t.id === active} onDragStart={onDragStart} />)}
        </AnimatePresence>
        <button className="newtab" aria-label="New tab" title={`New tab (${isMac ? '⌘T' : 'Ctrl+T'})`} onClick={() => run('new-tab')}>
          <Icon name="plus" size={15} />
        </button>
      </div>
      <button type="button" className="tab-search key" aria-label="Search tabs" title="Search tabs" onClick={e => B.bubble('tab-search', '.tab-search')}>
        <span className="key-face"><Icon name="chevdown" size={15} /></span>
      </button>
      {isTauri && !isMac && <WindowControls />}
    </header>
  );
}

/* Toolbar */
function Key({ icon, label, onClick, disabled, active, filled, className = '', children, ...rest }) {
  return (
    <button type="button" className={`key ${active ? 'on' : ''} ${className}`} aria-label={label} title={label} disabled={disabled} onClick={onClick} {...rest}>
      <span className="key-face">{children || <Icon name={icon} size={17} filled={filled} />}</span>
    </button>
  );
}

function suggestions(input) {
  const s = getB();
  const q = input.trim().toLowerCase();
  const out = [];
  const seen = new Set();
  const add = (x) => { const k = x.url; if (seen.has(k)) return; seen.add(k); out.push(x); };
  if (!q) {
    s.history.filter(h => !isSearch(h.url)).slice(0, 6).forEach(h => add({ kind: 'history', url: h.url, title: h.title }));
    return out;
  }
  const target = resolve(input, s.settings.searchEngine);
  const engine = SEARCH[s.settings.searchEngine] || SEARCH.google;
  add(isSearch(target) && !/^https?:\/\//i.test(input)
    ? { kind: 'search', url: target, title: input, sub: `${engine.name} Search` }
    : { kind: 'url', url: target, title: target });
  const match = (title = '', url = '') => title.toLowerCase().includes(q) || url.toLowerCase().replace(/^https?:\/\/(www\.)?/, '').includes(q);
  Object.entries(PAGES).filter(([k]) => `vanta://${k}`.includes(q) || PAGES[k].toLowerCase().includes(q)).slice(0, 2)
    .forEach(([k, t]) => add({ kind: 'page', url: `vanta://${k}`, title: t }));
  s.tabs.filter(t => t.id !== s.active && match(cur(t).title, cur(t).url)).slice(0, 2)
    .forEach(t => add({ kind: 'tab', url: cur(t).url, title: cur(t).title, tab: t.id }));
  s.bookmarks.filter(b => b.type === 'url' && match(b.title, b.url)).slice(0, 3).forEach(b => add({ kind: 'bookmark', url: b.url, title: b.title }));
  const searches = s.history.filter(h => isSearch(h.url) && (searchTerms(h.url) || '').toLowerCase().startsWith(q)).slice(0, 3);
  searches.forEach(h => add({ kind: 'search', url: h.url, title: searchTerms(h.url), sub: 'Searched before' }));
  s.history.filter(h => !isSearch(h.url) && match(h.title, h.url)).slice(0, 6).forEach(h => add({ kind: 'history', url: h.url, title: h.title }));
  return out.slice(0, 8);
}

function inlineCompletion(typed) {
  if (!typed || /\s/.test(typed) || typed.length < 2) return '';
  const q = typed.toLowerCase();
  const pool = [...getB().bookmarks.filter(b => b.type === 'url').map(b => b.url), ...getB().history.filter(h => !isSearch(h.url)).map(h => h.url)];
  for (const u of pool) {
    const bare = u.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
    if (bare.toLowerCase().startsWith(q) && bare.length > q.length) {
      const host = bare.split('/')[0];
      const done = host.toLowerCase().startsWith(q) && host.length > q.length ? host : bare;
      return done.slice(typed.length);
    }
  }
  return '';
}

function SuggestIcon({ s }) {
  if (s.kind === 'search') return <Icon name="search" size={15} />;
  if (s.kind === 'history') return <Icon name="history" size={15} />;
  if (s.kind === 'bookmark') return <Icon name="star" size={15} />;
  if (s.kind === 'tab') return <Icon name="window" size={15} />;
  return <PageIcon url={s.url} size={15} />;
}

export function Omnibox() {
  const t = useB(s => activeTab(s));
  const focusN = useB(s => s.focusOmni);
  const zoom = t.zoom;
  const { url } = cur(t);
  const marked = useB(s => !!s.bookmarks.find(b => b.type === 'url' && b.url === url));
  const [editing, setEditing] = useState(false);
  const [typed, setTyped] = useState('');
  const [completion, setCompletion] = useState('');
  const [list, setList] = useState([]);
  const [hl, setHl] = useState(0);
  const [open, setOpen] = useState(false);
  const input = useRef(null);
  const wrap = useRef(null);
  const p = parse(url);
  const d = display(url);

  useEffect(() => { if (focusN) { input.current?.focus(); input.current?.select(); } }, [focusN]);
  useEffect(() => { if (!editing) { setTyped(''); setCompletion(''); setOpen(false); } }, [url, editing]);
  useLayoutEffect(() => {
    if (completion && input.current) input.current.setSelectionRange(typed.length, typed.length + completion.length);
  }, [typed, completion]);

  const startEdit = () => {
    if (editing) return;
    const v = p.kind === 'internal' && cur(t).url === 'vanta://newtab' ? '' : url;
    setEditing(true);
    setTyped(v);
    setList(suggestions(''));
    setOpen(true);
    setHl(-1);
    requestAnimationFrame(() => input.current?.select());
  };
  const stop = () => { setEditing(false); setOpen(false); };
  const go = (target, how = 'current') => {
    stop();
    input.current?.blur();
    if (!target) return;
    if (target.tab) return B.activate(target.tab);
    if (how === 'tab') B.newTab(target.url, { focusOmni: false });
    else B.navigate(t.id, target.url, { raw: true });
  };
  const onChange = e => {
    const v = e.target.value;
    const deleting = e.nativeEvent.inputType?.startsWith('delete');
    setTyped(v);
    const c = deleting ? '' : inlineCompletion(v);
    setCompletion(c);
    setList(suggestions(v));
    setHl(0);
    setOpen(true);
  };
  const onKey = e => {
    const full = typed + completion;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = list.length;
      if (!n) return;
      const i = e.key === 'ArrowDown' ? (hl + 1) % n : (hl - 1 + n) % n;
      setHl(i);
      setCompletion('');
      setTyped(list[i].kind === 'search' ? list[i].title : list[i].url);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const chosen = hl > 0 && list[hl] ? list[hl] : { url: resolve(full, getB().settings.searchEngine) };
      go(chosen, e.altKey || (isMac ? e.metaKey : e.ctrlKey) ? 'tab' : 'current');
    } else if (e.key === 'Escape') {
      e.preventDefault();
      if (open && typed !== url) { setTyped(url); setCompletion(''); setOpen(false); }
      else { stop(); input.current?.blur(); }
    } else if (e.key === 'Tab' && completion) {
      e.preventDefault();
      setTyped(full);
      setCompletion('');
    }
  };

  useEffect(() => { B.omniOpen(open && list.length > 0); }, [open, list.length]);
  useEffect(() => {
    if (!open) return;
    const down = e => { if (!wrap.current?.contains(e.target)) stop(); };
    window.addEventListener('pointerdown', down, true);
    return () => window.removeEventListener('pointerdown', down, true);
  }, [open]);

  const chip = p.kind === 'internal' || p.kind === 'source'
    ? <span className="omni-chip"><VMark size={16} paper /><span>VANTA</span></span>
    : p.kind === 'web' && !d.secure
      ? <span className="omni-chip warn"><Icon name="info" size={15} /><span>Not secure</span></span>
      : <span className="omni-chip"><Icon name="sliders" size={15} /></span>;

  return (
    <div className={`omni ${editing ? 'open' : ''} ${open && list.length ? 'dropped' : ''}`} ref={wrap}>
      <div className="omni-face">
        <button type="button" className="omni-site" aria-label="View site information" onClick={() => B.bubble('site', '.omni-site')}>{chip}</button>
        {editing ? (
          <input ref={input} className="omni-input" value={typed + completion} onChange={onChange} onKeyDown={onKey}
            onBlur={() => setTimeout(() => { if (!wrap.current?.contains(document.activeElement)) stop(); }, 120)}
            spellCheck={false} autoComplete="off" aria-label="Address and search bar" aria-expanded={open} aria-controls="omni-list" role="combobox" />
        ) : (
          <button type="button" className="omni-url" onClick={startEdit} onFocus={startEdit} aria-label="Address and search bar">
            {p.kind === 'internal' && url === 'vanta://newtab'
              ? <span className="omni-ph">Search {SEARCH[getB().settings.searchEngine]?.name || 'Google'} or type a URL</span>
              : <><span className="scheme">{d.scheme}</span><span className="host">{d.host}</span><span className="rest">{d.rest}</span></>}
          </button>
        )}
        {zoom !== 1 && (
          <button type="button" className="omni-zoom" aria-label={`Zoom: ${Math.round(zoom * 100)}%`} onClick={() => B.bubble('zoom', '.omni-zoom')}>
            <Icon name={zoom > 1 ? 'plus' : 'minimize'} size={13} />
          </button>
        )}
        <button type="button" className={`omni-star key-star ${marked ? 'on' : ''}`} aria-label={marked ? 'Edit bookmark for this tab' : 'Bookmark this tab'}
          title={marked ? 'Edit bookmark' : 'Bookmark this tab'} onClick={() => run('bookmark')}>
          <Icon name="star" size={16} filled={marked} />
        </button>
      </div>
      {open && list.length > 0 && (
        <ul className="omni-list" id="omni-list" role="listbox">
          {list.map((s, i) => (
            <li key={s.url + i} role="option" aria-selected={i === hl}>
              <button type="button" className={i === hl ? 'hl' : ''} onMouseEnter={() => setHl(i)} onMouseDown={e => e.preventDefault()} onClick={() => go(s)}>
                <span className="omni-li-i"><SuggestIcon s={s} /></span>
                <span className="t">{s.kind === 'url' ? s.url : s.title}</span>
                {s.kind !== 'url' && s.kind !== 'search' && <span className="u">— {display(s.url).host}{display(s.url).rest}</span>}
                {s.sub && <span className="u">— {s.sub}</span>}
                {s.kind === 'tab' && <span className="omni-switch">Switch to this tab</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function Toolbar() {
  const t = useB(s => activeTab(s));
  const showHome = useB(s => s.settings.showHome);
  const downloads = useB(s => s.downloads);
  const recent = useMemo(() => downloads.filter(d => d.state === 'in_progress' || Date.now() - d.time < 3600e3), [downloads]);
  const active = recent.filter(d => d.state === 'in_progress');
  const pct = active.length ? active.reduce((n, d) => n + d.received / (d.size || 1), 0) / active.length : 1;
  const name = localStorage.getItem('vanta.name') || 'Guest';
  const canBack = t.index > 0;
  const canFwd = t.index < t.stack.length - 1;
  const histMenu = (dir, e) => {
    e.preventDefault();
    const items = [];
    if (dir < 0) for (let i = t.index - 1; i >= 0 && items.length < 12; i--) items.push({ id: `go:${i - t.index}`, label: t.stack[i].title || t.stack[i].url, icon: 'globe' });
    else for (let i = t.index + 1; i < t.stack.length && items.length < 12; i++) items.push({ id: `go:${i - t.index}`, label: t.stack[i].title || t.stack[i].url, icon: 'globe' });
    items.push({ sep: true }, { id: 'history', cmd: 'history', label: 'Show full history', icon: 'history' });
    openMenu(items, anchorAt(e.currentTarget, false), it => (it.id.startsWith('go:') ? B.go(t.id, Number(it.id.slice(3))) : pick(it)));
  };
  return (
    <div className="toolbar">
      <div className="nav">
        <Key icon="back" label="Back" disabled={!canBack} onClick={() => B.back()} onContextMenu={e => histMenu(-1, e)} />
        <Key icon="forward" label="Forward" disabled={!canFwd} onClick={() => B.forward()} onContextMenu={e => histMenu(1, e)} />
        {t.loading
          ? <Key icon="stop" label="Stop loading this page" onClick={() => run('stop')} />
          : <Key icon="reload" label="Reload this page" onClick={() => run('reload')} />}
        {showHome && <Key icon="home" label="Home" onClick={() => run('home')} />}
      </div>
      <Omnibox />
      <div className="tools">
        <Key icon="puzzle" label="Extensions" className="key-ext" onClick={() => B.bubble('extensions', '.key-ext')} />
        {recent.length > 0 && (
          <Key label="Downloads" className="key-dl" onClick={() => B.bubble('downloads', '.key-dl')}>
            <Icon name="download" size={17} />
            {active.length > 0 && (
              <svg className="dl-ring" viewBox="0 0 36 36" aria-hidden="true">
                <circle cx="18" cy="18" r="15" pathLength="100" strokeDasharray={`${pct * 100} 100`} />
              </svg>
            )}
          </Key>
        )}
        <Key label={INCOGNITO ? 'Incognito' : name} className="key-user" onClick={() => B.bubble('profile', '.key-user')}>
          {INCOGNITO ? <Icon name="incognito" size={17} /> : <Avatar name={name} />}
        </Key>
        <Key icon="dots" label="Customize and control VANTA" className="key-menu"
          onClick={e => openMenu(mainMenu(), anchorAt(e.currentTarget), pick, 'VANTA menu')} />
      </div>
    </div>
  );
}

/* Bookmarks bar */
function folderItems(fid) {
  const kids = getB().bookmarks.filter(b => b.parent === fid);
  if (!kids.length) return [{ id: 'empty', label: '(empty)', disabled: true }];
  return kids.map(b => (b.type === 'folder'
    ? { id: `f:${b.id}`, label: b.title, icon: 'folder', submenu: folderItems(b.id) }
    : { id: `bm:open:${b.id}`, label: b.title, icon: 'globe' }));
}

function bookmarkContext(b, e) {
  e.preventDefault();
  const items = b.type === 'folder'
    ? [{ id: `bm:edit:${b.id}`, label: 'Rename…' }, { id: `bm:delete:${b.id}`, label: 'Delete' }]
    : [
      { id: `bm:tab:${b.id}`, label: 'Open in new tab' }, { sep: true },
      { id: `bm:edit:${b.id}`, label: 'Edit…' }, { id: `bm:copy:${b.id}`, label: 'Copy link' }, { id: `bm:delete:${b.id}`, label: 'Delete' },
      { sep: true }, { id: 'bookmark-manager', cmd: 'bookmark-manager', label: 'Bookmark manager' },
      { id: 'bookmarks-bar', cmd: 'bookmarks-bar', label: 'Show bookmarks bar', checked: true },
    ];
  openMenu(items, { x: e.clientX, y: e.clientY });
}

export function BookmarksBar() {
  const items = useB(s => s.bookmarks);
  const bar = items.filter(b => b.parent === 'bar');
  const other = items.filter(b => b.parent === 'other');
  return (
    <nav className="bmbar" aria-label="Bookmarks bar"
      onContextMenu={e => { if (e.target === e.currentTarget) { e.preventDefault(); openMenu([{ id: 'bookmark', cmd: 'bookmark', label: 'Add page…' }, { id: 'newf', label: 'Add folder…' }, { sep: true }, { id: 'bookmark-manager', cmd: 'bookmark-manager', label: 'Bookmark manager' }, { id: 'bookmarks-bar', cmd: 'bookmarks-bar', label: 'Show bookmarks bar', checked: true }], { x: e.clientX, y: e.clientY }, it => (it.id === 'newf' ? B.addFolder('New folder') : pick(it))); } }}>
      {bar.map(b => (b.type === 'folder' ? (
        <button key={b.id} type="button" className="bm" data-bm={b.id} onContextMenu={e => bookmarkContext(b, e)}
          onClick={e => openMenu(folderItems(b.id), anchorAt(e.currentTarget, false), it => pick(it), b.title)}>
          <Folder size={16} /><span>{b.title}</span>
        </button>
      ) : (
        <button key={b.id} type="button" className="bm" data-bm={b.id} title={`${b.title}\n${b.url}`} onContextMenu={e => bookmarkContext(b, e)}
          onClick={e => ((isMac ? e.metaKey : e.ctrlKey) ? B.newTab(b.url, { active: false, focusOmni: false }) : B.navigate(undefined, b.url, { raw: true }))}
          onAuxClick={e => { if (e.button === 1) B.newTab(b.url, { active: false, focusOmni: false }); }}>
          <PageIcon url={b.url} size={15} /><span>{b.title}</span>
        </button>
      )))}
      {other.length > 0 && (
        <button type="button" className="bm bm-other" onClick={e => openMenu(folderItems('other'), anchorAt(e.currentTarget), it => pick(it), 'All bookmarks')}>
          <Folder size={16} /><span>All bookmarks</span>
        </button>
      )}
    </nav>
  );
}

/* Find in page */
const canHighlight = typeof CSS !== 'undefined' && 'highlights' in CSS && typeof Highlight !== 'undefined';

function findRanges(root, q) {
  const out = [];
  if (!root || !q) return out;
  const needle = q.toLowerCase();
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: n => (n.parentElement?.closest('script, style, [aria-hidden="true"], .fx, .dt') || !n.parentElement?.offsetParent ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const text = n.data.toLowerCase();
    for (let i = text.indexOf(needle); i >= 0; i = text.indexOf(needle, i + needle.length)) {
      const r = document.createRange();
      r.setStart(n, i);
      r.setEnd(n, i + needle.length);
      out.push(r);
    }
  }
  return out;
}

export function FindBar({ docked }) {
  const find = useB(s => s.find);
  const t = useB(s => activeTab(s));
  const input = useRef(null);
  const [state, setState] = useState({ i: 0, n: 0 });
  const ranges = useRef([]);
  const isWeb = parse(cur(t).url).kind === 'web';

  useEffect(() => { if (find.open) { input.current?.focus(); input.current?.select(); } }, [find.open, find.n]);

  const apply = (q, idx) => {
    if (isWeb) {
      if (q) web.eval(t.id, `window.find(${JSON.stringify(q)}, false, ${idx < 0}, true)`);
      return;
    }
    const root = document.querySelector('.page.on');
    const rs = findRanges(root, q);
    ranges.current = rs;
    const n = rs.length;
    const i = n ? ((idx % n) + n) % n : 0;
    setState({ i, n });
    if (canHighlight) {
      CSS.highlights.set('find', new Highlight(...rs));
      CSS.highlights.set('find-on', rs[i] ? new Highlight(rs[i]) : new Highlight());
    }
    rs[i]?.startContainer.parentElement?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };

  useEffect(() => {
    if (!find.open) { if (canHighlight) { CSS.highlights.delete('find'); CSS.highlights.delete('find-on'); } return; }
    if (find.step) { apply(find.query, state.i + find.step); B.find({ step: 0 }); }
  }, [find.open, find.n]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (find.open) apply(find.query, 0); }, [find.query, t.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!find.open) return null;
  const close = () => { B.find({ open: false }); };
  return (
    <div className={`findbar ${docked ? 'docked' : ''}`} role="search">
      <input ref={input} value={find.query} placeholder="Find in page" aria-label="Find in page" spellCheck={false}
        onChange={e => B.find({ query: e.target.value })}
        onKeyDown={e => {
          if (e.key === 'Enter') { e.preventDefault(); apply(find.query, state.i + (e.shiftKey ? -1 : 1)); }
          if (e.key === 'Escape') { e.preventDefault(); close(); }
        }} />
      {!isWeb && <span className="find-count">{find.query ? `${state.n ? state.i + 1 : 0}/${state.n}` : ''}</span>}
      <span className="find-sep" />
      <button type="button" aria-label="Previous result" onClick={() => apply(find.query, state.i - 1)}><Icon name="chevup" size={15} /></button>
      <button type="button" aria-label="Next result" onClick={() => apply(find.query, state.i + 1)}><Icon name="chevdown" size={15} /></button>
      <button type="button" aria-label="Close find bar" onClick={close}><Icon name="x" size={14} /></button>
    </div>
  );
}
