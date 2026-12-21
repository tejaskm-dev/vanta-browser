// Files: GNOME Files (Nautilus) as it ships on Ubuntu, on VANTA's own disk.
// Folder moves go through the tab's history, so Back and Forward just work.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../../components/Icon.jsx';
import { Folder, FileSheet, NodeIcon, TrashIcon, DriveIcon, typeOf } from '../../icons/FileIcon.jsx';
import { B } from '../../browser/store.js';
import { openMenu } from '../../browser/BrowserChrome.jsx';
import * as fs from '../../os/fs.js';
import { homeDir, userName } from '../../os/user.js';
import { openPath, TYPE_NAME } from '../../os/open.js';
import { isMac } from '../../lib/native.js';

const PLACES = [
  { id: 'recent', label: 'Recent', icon: 'recent', view: 'recent' },
  { id: 'starred', label: 'Starred', icon: 'star2', view: 'starred' },
  { id: 'home', label: 'Home', emblem: 'home', path: () => homeDir() },
  { id: 'desktop', label: 'Desktop', emblem: 'desktop', path: () => `${homeDir()}/Desktop` },
  { id: 'documents', label: 'Documents', emblem: 'documents', path: () => `${homeDir()}/Documents` },
  { id: 'downloads', label: 'Downloads', emblem: 'downloads', path: () => `${homeDir()}/Downloads` },
  { id: 'music', label: 'Music', emblem: 'music', path: () => `${homeDir()}/Music` },
  { id: 'pictures', label: 'Pictures', emblem: 'pictures', path: () => `${homeDir()}/Pictures` },
  { id: 'videos', label: 'Videos', emblem: 'videos', path: () => `${homeDir()}/Videos` },
  { id: 'trash', label: 'Trash', icon: 'trash', view: 'trash' },
];
const EMBLEM_FOR = () => Object.fromEntries(PLACES.filter(p => p.path).map(p => [p.path(), p.emblem]).concat([[`${homeDir()}/Templates`, 'templates'], [`${homeDir()}/Public`, 'public']]));
const VIEW_TITLE = { recent: 'Recent', starred: 'Starred', trash: 'Trash', other: 'Other Locations' };

// GNOME counts in powers of ten.
export const gsize = n => (n < 1000 ? `${n} byte${n === 1 ? '' : 's'}` : n < 1e6 ? `${(n / 1e3).toFixed(1)} kB` : n < 1e9 ? `${(n / 1e6).toFixed(1)} MB` : `${(n / 1e9).toFixed(1)} GB`);
export const gdate = ms => {
  const d = new Date(ms);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  if (ms >= today.getTime()) return d.toTimeString().slice(0, 5);
  if (ms >= today.getTime() - 864e5) return 'Yesterday';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
};
const itemCount = n => { const k = Object.keys(n.children || {}).length; return `${k} item${k === 1 ? '' : 's'}`; };

let clip = { mode: null, paths: [] };
const mod = e => (isMac ? e.metaKey : e.ctrlKey);

function err(e) { B.toast(e?.message || 'Something went wrong'); }

function collect(view, path, q, hidden) {
  try {
    if (q) {
      const out = [];
      const base = view ? homeDir() : path;
      const visit = p => {
        let kids = [];
        try { kids = fs.list(p); } catch { return; }
        for (const k of kids) {
          if (!hidden && k.name.startsWith('.')) continue;
          if (k.name.toLowerCase().includes(q.toLowerCase())) out.push(k);
          if (k.node.type === 'dir' && !k.locked && out.length < 300) visit(k.path);
        }
      };
      visit(base);
      return out;
    }
    if (view === 'recent') return fs.recent().map(p => ({ name: fs.basename(p), path: p, node: fs.stat(p) })).filter(x => x.node);
    if (view === 'starred') return fs.starred().map(p => ({ name: fs.basename(p), path: p, node: fs.stat(p) })).filter(x => x.node);
    if (view === 'trash') return fs.list(fs.trashFiles()).map(x => ({ ...x, origin: fs.trashInfo(x.name) }));
    if (view === 'other') return [];
    return fs.list(path).filter(x => hidden || !x.name.startsWith('.'));
  } catch (e) {
    return { error: e };
  }
}

function sortItems(items, { key, dir }) {
  const k = { name: x => x.name.toLowerCase(), size: x => fs.sizeOf(x.node), mtime: x => x.node.mtime || 0, type: x => (x.node.type === 'dir' ? '' : typeOf(x.name)) }[key];
  return [...items].sort((a, b) => {
    const fa = a.node.type === 'dir' ? 0 : 1, fb = b.node.type === 'dir' ? 0 : 1;
    if (fa !== fb) return fa - fb;
    const va = k(a), vb = k(b);
    const c = typeof va === 'string' ? va.localeCompare(vb, undefined, { numeric: true }) : va - vb;
    return dir === 'asc' ? c : -c;
  });
}

function PathBar({ path, view, onGo, onEdit }) {
  const home = homeDir();
  if (view) return <div className="f-path"><span className="f-crumb cur"><Icon name={PLACES.find(p => p.view === view)?.icon || 'server'} size={15} />{VIEW_TITLE[view]}</span></div>;
  const inHome = path === home || path.startsWith(home + '/');
  const parts = inHome ? path.slice(home.length).split('/').filter(Boolean) : path.split('/').filter(Boolean);
  const crumbs = [{ label: inHome ? 'Home' : 'Computer', icon: inHome ? 'home' : 'server', p: inHome ? home : '/' }];
  let acc = inHome ? home : '';
  for (const part of parts) { acc += '/' + part; crumbs.push({ label: part, p: acc }); }
  return (
    <div className="f-path" onDoubleClick={e => { if (e.target === e.currentTarget) onEdit(); }} onClick={e => { if (e.target === e.currentTarget) onEdit(); }}>
      {crumbs.map((c, i) => (
        <span key={c.p} className="f-crumb-wrap">
          {i > 0 && <span className="f-slash">/</span>}
          <button type="button" className={`f-crumb ${i === crumbs.length - 1 ? 'cur' : ''}`} onClick={() => onGo(c.p)}
            onContextMenu={e => { e.preventDefault(); openMenu([{ id: 'tab', label: 'Open in New Window' }, { id: 'props', label: 'Properties' }], { x: e.clientX, y: e.clientY }, it => (it.id === 'tab' ? B.newTab(`vanta://files${c.p}`, { focusOmni: false }) : null)); }}
            data-drop={c.p}>
            {c.icon && <Icon name={c.icon} size={15} />}{c.label}
          </button>
        </span>
      ))}
    </div>
  );
}

function FDialog({ title, children, onClose, actions }) {
  useEffect(() => {
    const k = e => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }, [onClose]);
  return (
    <div className="f-dlg-back" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="f-dlg" role="dialog" aria-modal="true" aria-label={title}>
        <h3>{title}</h3>
        <div className="f-dlg-body">{children}</div>
        {actions && <div className="f-dlg-actions">{actions}</div>}
      </div>
    </div>
  );
}

function NameDialog({ title, initial = '', action, dir, folder, onDone, onClose, self }) {
  const [v, setV] = useState(initial);
  const input = useRef(null);
  useLayoutEffect(() => {
    const el = input.current;
    if (!el) return;
    el.focus();
    const dot = folder ? -1 : initial.lastIndexOf('.');
    el.setSelectionRange(0, dot > 0 ? dot : initial.length);
  }, [initial, folder]);
  const name = v.trim();
  let problem = '';
  if (name.includes('/')) problem = `${folder ? 'Folder' : 'File'} names cannot contain “/”.`;
  else if (name === '.' || name === '..') problem = `A ${folder ? 'folder' : 'file'} cannot be called “${name}”.`;
  else if (name && name !== self && fs.exists(`${dir}/${name}`)) problem = `A ${fs.isDir(`${dir}/${name}`) ? 'folder' : 'file'} with that name already exists.`;
  else if (name.startsWith('.')) problem = `${folder ? 'Folders' : 'Files'} with “.” at the beginning of their name are hidden.`;
  const blocked = !name || (problem && !problem.includes('hidden'));
  const submit = () => { if (!blocked) onDone(name); };
  return (
    <FDialog title={title} onClose={onClose} actions={<button type="button" className="f-btn suggested" disabled={blocked} onClick={submit}>{action}</button>}>
      <label className="f-entry-label">{folder ? 'Folder name' : 'File name'}
        <input ref={input} className="f-entry" value={v} onChange={e => setV(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); submit(); } }} />
      </label>
      <p className={`f-hint ${problem ? 'show' : ''}`}>{problem || ' '}</p>
    </FDialog>
  );
}

function PropsDialog({ item, onClose }) {
  const n = item.node;
  const isDir = n.type === 'dir';
  let contents = '';
  if (isDir) {
    let files = 0, total = 0;
    const visit = node => { for (const c of Object.values(node.children || {})) { if (c.type === 'dir') visit(c); else { files++; total += fs.sizeOf(c); } } };
    visit(n);
    contents = `${itemCount(n)}, totalling ${gsize(total)}${files ? '' : ''}`;
  }
  return (
    <FDialog title="Properties" onClose={onClose}>
      <div className="f-props">
        <NodeIcon node={{ ...n, name: item.name }} size={96} emblem={EMBLEM_FOR()[item.path]} />
        <b className="f-props-name">{item.name}</b>
        <span className="muted">{isDir ? contents : `${gsize(fs.sizeOf(n))}`}</span>
      </div>
      <dl className="f-props-list">
        <dt>Type</dt><dd>{isDir ? 'Folder' : TYPE_NAME[typeOf(item.name)]}</dd>
        <dt>Parent Folder</dt><dd>{fs.pretty(fs.dirname(item.path))}</dd>
        <dt>Modified</dt><dd>{new Date(n.mtime || 0).toLocaleString('en-GB', { dateStyle: 'long', timeStyle: 'short' })}</dd>
        <dt>Owner</dt><dd>{n.owner === userName() ? 'Me' : n.owner || 'root'}</dd>
        <dt>Permissions</dt><dd><code>{n.mode || (isDir ? 'drwxr-xr-x' : '-rw-r--r--')}</code></dd>
      </dl>
    </FDialog>
  );
}

function Chooser({ title, action, onDone, onClose }) {
  const [at, setAt] = useState(homeDir());
  let kids = [];
  try { kids = fs.list(at).filter(k => k.node.type === 'dir' && !k.name.startsWith('.')); } catch { /* locked */ }
  return (
    <FDialog title={title} onClose={onClose} actions={<><button type="button" className="f-btn" onClick={onClose}>Cancel</button><button type="button" className="f-btn suggested" onClick={() => onDone(at)}>{action}</button></>}>
      <div className="f-chooser-path">
        <button type="button" className="f-btn flat" disabled={at === '/'} onClick={() => setAt(fs.dirname(at))}><Icon name="up" size={15} /></button>
        <span>{fs.pretty(at)}</span>
      </div>
      <ul className="f-chooser">
        {kids.map(k => <li key={k.path}><button type="button" onDoubleClick={() => setAt(k.path)} onClick={() => setAt(k.path)}><Folder size={22} />{k.name}</button></li>)}
        {!kids.length && <li className="muted">No folders here</li>}
      </ul>
    </FDialog>
  );
}

export function Files({ tab, url, query, path: rawPath, active }) {
  useFsVersion();
  const view = query?.get('view') || null;
  const path = view ? '' : fs.normalize(rawPath ? `/${rawPath}` : homeDir(), '/');
  const root = useRef(null);
  const body = useRef(null);
  const [sel, setSel] = useState(() => new Set());
  const anchor = useRef(null);
  const [mode, setMode] = useState(() => localStorage.getItem('vanta.files.mode') || 'grid');
  const [sort, setSort] = useState({ key: 'name', dir: 'asc' });
  const [hidden, setHidden] = useState(() => localStorage.getItem('vanta.files.hidden') === '1');
  const [search, setSearch] = useState(null);
  const [editLoc, setEditLoc] = useState(false);
  const [dialog, setDialog] = useState(null);
  const [toast, setToast] = useState(null);
  const [band, setBand] = useState(null);
  const [dropOn, setDropOn] = useState(null);

  const go = p => { setSearch(null); setEditLoc(false); B.navigate(tab.id, `vanta://files${p}`, { raw: true }); };
  const goView = v => { setSearch(null); B.navigate(tab.id, `vanta://files?view=${v}`, { raw: true }); };

  useEffect(() => { localStorage.setItem('vanta.files.mode', mode); }, [mode]);
  useEffect(() => { localStorage.setItem('vanta.files.hidden', hidden ? '1' : '0'); }, [hidden]);
  useEffect(() => {
    const sel0 = query?.get('select');
    setSel(sel0 ? new Set([`${path}/${sel0}`]) : new Set());
    anchor.current = null;
    B.setTitle(tab.id, view ? VIEW_TITLE[view] : path === homeDir() ? 'Home' : path === '/' ? 'Computer' : fs.basename(path));
  }, [url]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (active) root.current?.focus({ preventScroll: true }); }, [active, url]);

  const raw = collect(view, path, search?.q, hidden);
  const error = raw.error;
  const items = useMemo(() => (error ? [] : view === 'recent' ? raw : sortItems(raw, sort)), [raw, sort, error, view]); // eslint-disable-line react-hooks/exhaustive-deps
  const emblems = EMBLEM_FOR();
  const selected = items.filter(i => sel.has(i.path));
  const inTrash = view === 'trash';
  const canWrite = !view && !error && (path === homeDir() || path.startsWith(homeDir() + '/') || path.startsWith('/tmp'));

  const note = (text, undo) => { setToast({ text, undo, n: Date.now() }); };
  useEffect(() => { if (!toast) return; const h = setTimeout(() => setToast(null), 5000); return () => clearTimeout(h); }, [toast]);

  const open = (item, how) => {
    if (inTrash) return setDialog({ kind: 'props', item });
    if (item.node.type === 'dir') {
      if (item.locked || item.node.locked) return setDialog({ kind: 'noperm', item });
      return how === 'tab' ? B.newTab(`vanta://files${item.path}`, { focusOmni: false }) : go(item.path);
    }
    const r = openPath(item.path);
    if (!r.ok) setDialog({ kind: 'noapp', item });
  };

  const toTrash = list => {
    if (!list.length) return;
    try {
      const names = list.map(i => ({ name: fs.trash(i.path), from: i.path }));
      note(list.length === 1 ? `“${list[0].name}” moved to trash` : `${list.length} files moved to trash`, () => names.forEach(n => { try { fs.restore(n.name); } catch (e) { err(e); } }));
      setSel(new Set());
    } catch (e) { err(e); }
  };
  const deleteForever = list => setDialog({
    kind: 'confirm', title: list.length === 1 ? `Permanently Delete “${list[0].name}”?` : `Permanently Delete ${list.length} Items?`,
    body: 'If you delete an item, it will be permanently lost.', ok: 'Delete', danger: true,
    run: () => { list.forEach(i => { try { fs.remove(i.path, { recursive: true }); fs.remove(`${homeDir()}/.local/share/Trash/info/${i.name}.trashinfo`); } catch { /* gone */ } }); setSel(new Set()); },
  });
  const paste = (into = path) => {
    if (!clip.paths.length || !canWrite) return;
    try {
      for (const p of clip.paths) {
        const name = fs.freeName(into, fs.basename(p));
        if (clip.mode === 'cut') fs.move(p, `${into}/${name}`); else fs.copy(p, `${into}/${name}`);
      }
      if (clip.mode === 'cut') clip = { mode: null, paths: [] };
    } catch (e) { err(e); }
  };
  const newFolder = () => canWrite && setDialog({ kind: 'name', title: 'New Folder', action: 'Create', folder: true, initial: fs.freeName(path, 'Untitled Folder'),
    done: name => { try { fs.mkdir(`${path}/${name}`); setSel(new Set([`${path}/${name}`])); } catch (e) { err(e); } } });
  const newDoc = () => canWrite && setDialog({ kind: 'name', title: 'New Document', action: 'Create', initial: fs.freeName(path, 'Untitled Document'),
    done: name => { try { fs.write(`${path}/${name}`, ''); setSel(new Set([`${path}/${name}`])); } catch (e) { err(e); } } });
  const rename = item => setDialog({ kind: 'name', title: item.node.type === 'dir' ? 'Rename Folder' : 'Rename File', action: 'Rename', folder: item.node.type === 'dir', initial: item.name, self: item.name, dir: fs.dirname(item.path),
    done: name => { if (name === item.name) return; try { const to = fs.move(item.path, `${fs.dirname(item.path)}/${name}`); setSel(new Set([to])); } catch (e) { err(e); } } });
  const toggleStar = list => { const all = list.every(i => fs.starred().includes(i.path)); list.forEach(i => (all ? fs.unstar(i.path) : fs.star(i.path))); };

  const itemMenu = (item, e) => {
    e.preventDefault();
    e.stopPropagation();
    let list = selected;
    if (!sel.has(item.path)) { setSel(new Set([item.path])); list = [item]; }
    const one = list.length === 1;
    const dirItem = one && item.node.type === 'dir';
    const allStar = list.every(i => fs.starred().includes(i.path));
    const items = inTrash ? [
      { id: 'restore', label: 'Restore From Trash' }, { id: 'forever', label: 'Delete From Trash…' },
    ] : [
      { id: 'open', label: dirItem ? 'Open' : 'Open', disabled: !one },
      dirItem ? { id: 'opentab', label: 'Open in New Window' } : { id: 'openwith', label: 'Open With…', submenu: [{ id: 'with:editor', label: 'Text Editor' }, { id: 'with:viewer', label: 'Image Viewer' }, { id: 'with:player', label: 'Videos' }, { id: 'with:papers', label: 'Document Viewer' }] },
      { sep: true },
      { id: 'cut', label: 'Cut', shortcut: isMac ? '⌘X' : 'Ctrl+X' }, { id: 'copy', label: 'Copy', shortcut: isMac ? '⌘C' : 'Ctrl+C' },
      { id: 'moveto', label: 'Move to…' }, { id: 'copyto', label: 'Copy to…' },
      { sep: true },
      { id: 'rename', label: 'Rename…', shortcut: 'F2', disabled: !one },
      { id: 'star', label: allStar ? 'Remove From Starred' : 'Star' },
      { id: 'trash', label: 'Move to Trash', shortcut: 'Delete' },
      { sep: true },
      ...(dirItem ? [{ id: 'terminal', label: 'Open in Terminal' }] : []),
      { id: 'props', label: 'Properties', disabled: !one },
    ];
    openMenu(items, { x: e.clientX, y: e.clientY }, it => {
      const id = it.id;
      if (id === 'open') open(item);
      if (id === 'opentab') open(item, 'tab');
      if (id.startsWith('with:')) B.newTab(`vanta://${id.slice(5)}${item.path}`, { focusOmni: false });
      if (id === 'cut' || id === 'copy') clip = { mode: id, paths: list.map(i => i.path) };
      if (id === 'moveto' || id === 'copyto') setDialog({ kind: 'choose', title: id === 'moveto' ? 'Select Move Destination' : 'Select Copy Destination', action: id === 'moveto' ? 'Move' : 'Copy', done: to => list.forEach(i => { try { const n = fs.freeName(to, i.name); id === 'moveto' ? fs.move(i.path, `${to}/${n}`) : fs.copy(i.path, `${to}/${n}`); } catch (er) { err(er); } }) });
      if (id === 'rename') rename(item);
      if (id === 'star') toggleStar(list);
      if (id === 'trash') toTrash(list);
      if (id === 'terminal') B.newTab(`vanta://terminal?cwd=${encodeURIComponent(item.path)}`, { focusOmni: false });
      if (id === 'props') setDialog({ kind: 'props', item });
      if (id === 'restore') list.forEach(i => { try { fs.restore(i.name); } catch (er) { err(er); } });
      if (id === 'forever') deleteForever(list);
    }, 'File');
  };

  const bgMenu = e => {
    if (e.target.closest('.f-item')) return;
    e.preventDefault();
    setSel(new Set());
    const items = inTrash ? [{ id: 'empty', label: 'Empty Trash…', disabled: !items0().length }] : [
      { id: 'newfolder', label: 'New Folder…', shortcut: isMac ? '⇧⌘N' : 'Shift+Ctrl+N', disabled: !canWrite },
      { id: 'newdoc', label: 'New Document', disabled: !canWrite, submenu: [{ id: 'newdoc', label: 'Empty Document' }] },
      { id: 'paste', label: 'Paste', shortcut: isMac ? '⌘V' : 'Ctrl+V', disabled: !clip.paths.length || !canWrite },
      { id: 'selectall', label: 'Select All', shortcut: isMac ? '⌘A' : 'Ctrl+A' },
      { sep: true },
      { id: 'terminal', label: 'Open in Terminal', disabled: !!view },
      { id: 'hidden', label: 'Show Hidden Files', checked: hidden },
      { sep: true },
      { id: 'props', label: 'Properties', disabled: !!view },
    ];
    openMenu(items, { x: e.clientX, y: e.clientY }, it => {
      if (it.id === 'newfolder') newFolder();
      if (it.id === 'newdoc') newDoc();
      if (it.id === 'paste') paste();
      if (it.id === 'selectall') setSel(new Set(items0().map(i => i.path)));
      if (it.id === 'terminal') B.newTab(`vanta://terminal?cwd=${encodeURIComponent(path)}`, { focusOmni: false });
      if (it.id === 'hidden') setHidden(h => !h);
      if (it.id === 'props') setDialog({ kind: 'props', item: { name: fs.basename(path), path, node: fs.stat(path) } });
      if (it.id === 'empty') setDialog({ kind: 'confirm', title: 'Empty Trash?', body: 'All items in the Trash will be permanently deleted.', ok: 'Empty Trash', danger: true, run: () => fs.emptyTrash() });
    }, 'Folder');
  };
  const items0 = () => items;

  const clickItem = (item, e) => {
    e.stopPropagation();
    const i = items.indexOf(item);
    if (e.shiftKey && anchor.current != null) {
      const a = Math.min(anchor.current, i), b = Math.max(anchor.current, i);
      setSel(new Set(items.slice(a, b + 1).map(x => x.path)));
      return;
    }
    if (mod(e)) {
      setSel(s => { const n = new Set(s); n.has(item.path) ? n.delete(item.path) : n.add(item.path); return n; });
    } else setSel(new Set([item.path]));
    anchor.current = i;
  };

  const onKey = e => {
    if (dialog || e.target.closest('input, textarea')) return;
    const m = mod(e);
    const k = e.key;
    const stop = () => { e.preventDefault(); e.stopPropagation(); };
    if (m && k.toLowerCase() === 'a') { stop(); setSel(new Set(items.map(i => i.path))); }
    else if (m && k.toLowerCase() === 'h') { stop(); setHidden(h => !h); }
    else if (m && k.toLowerCase() === 'l') { stop(); setEditLoc(true); }
    else if (m && k.toLowerCase() === 'f') { stop(); setSearch({ q: '' }); }
    else if (m && e.shiftKey && k.toLowerCase() === 'n') { stop(); newFolder(); }
    else if (m && k.toLowerCase() === 'c' && selected.length) { stop(); clip = { mode: 'copy', paths: selected.map(i => i.path) }; }
    else if (m && k.toLowerCase() === 'x' && selected.length) { stop(); clip = { mode: 'cut', paths: selected.map(i => i.path) }; }
    else if (m && k.toLowerCase() === 'v') { stop(); paste(); }
    else if (m && k === '1') { stop(); setMode('list'); }
    else if (m && k === '2') { stop(); setMode('grid'); }
    else if (k === 'Delete' || (isMac && m && k === 'Backspace')) { stop(); if (inTrash || e.shiftKey) deleteForever(selected); else toTrash(selected); }
    else if (k === 'F2' && selected.length === 1) { stop(); rename(selected[0]); }
    else if (k === 'Enter' && selected.length) { stop(); selected.forEach(i => open(i)); }
    else if (e.altKey && k === 'ArrowUp' && !view && path !== '/') { stop(); go(fs.dirname(path)); }
    else if (e.altKey && k === 'Enter' && selected.length === 1) { stop(); setDialog({ kind: 'props', item: selected[0] }); }
    else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(k) && items.length) {
      stop();
      const cur = selected.length ? items.indexOf(selected[selected.length - 1]) : -1;
      const cols = mode === 'grid' ? Math.max(1, Math.floor((body.current?.clientWidth || 600) / 120)) : 1;
      let n = cur < 0 ? 0 : cur;
      if (cur >= 0) {
        if (k === 'ArrowLeft') n = mode === 'grid' ? cur - 1 : cur;
        if (k === 'ArrowRight') n = mode === 'grid' ? cur + 1 : cur;
        if (k === 'ArrowUp') n = cur - cols;
        if (k === 'ArrowDown') n = cur + cols;
      }
      if (k === 'Home') n = 0;
      if (k === 'End') n = items.length - 1;
      n = Math.max(0, Math.min(items.length - 1, n));
      setSel(new Set([items[n].path]));
      anchor.current = n;
      body.current?.querySelector(`[data-i="${n}"]`)?.scrollIntoView({ block: 'nearest' });
    } else if (k.length === 1 && !m && !e.altKey && /\S/.test(k) && !view) {
      setSearch({ q: k });
    }
  };

  // Rubber-band selection
  const startBand = e => {
    if (e.button !== 0 || e.target.closest('.f-item') || !body.current) return;
    const r0 = body.current.getBoundingClientRect();
    const x0 = e.clientX, y0 = e.clientY + 0;
    const st0 = body.current.scrollTop;
    const keep = mod(e) || e.shiftKey ? new Set(sel) : new Set();
    if (!mod(e) && !e.shiftKey) setSel(new Set());
    const move = ev => {
      const dy = body.current.scrollTop - st0;
      const x = Math.min(x0, ev.clientX), y = Math.min(y0 - dy, ev.clientY), w = Math.abs(ev.clientX - x0), h = Math.abs(ev.clientY - (y0 - dy));
      if (w < 3 && h < 3) return;
      setBand({ x: x - r0.left, y: y - r0.top + body.current.scrollTop, w, h });
      const hit = new Set(keep);
      body.current.querySelectorAll('.f-item').forEach(el => {
        const r = el.getBoundingClientRect();
        if (r.right > x && r.left < x + w && r.bottom > y && r.top < y + h) hit.add(el.dataset.path);
      });
      setSel(hit);
    };
    const up = () => { setBand(null); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  // Drag and drop between folders
  const DT = 'application/x-vanta-paths';
  const dragStart = (item, e) => {
    const list = sel.has(item.path) ? selected.map(i => i.path) : [item.path];
    e.dataTransfer.setData(DT, JSON.stringify(list));
    e.dataTransfer.setData('text/plain', list.join('\n'));
    e.dataTransfer.effectAllowed = 'copyMove';
  };
  const dropProps = target => ({
    onDragOver: e => { if (e.dataTransfer.types.includes(DT)) { e.preventDefault(); e.dataTransfer.dropEffect = mod(e) || e.altKey ? 'copy' : 'move'; setDropOn(target); } },
    onDragLeave: () => setDropOn(d => (d === target ? null : d)),
    onDrop: e => {
      e.preventDefault();
      setDropOn(null);
      let list = [];
      try { list = JSON.parse(e.dataTransfer.getData(DT)); } catch { return; }
      for (const p of list) {
        if (p === target || fs.dirname(p) === target) continue;
        try { const n = fs.freeName(target, fs.basename(p)); mod(e) || e.altKey ? fs.copy(p, `${target}/${n}`) : fs.move(p, `${target}/${n}`); } catch (er) { err(er); }
      }
    },
  });

  const status = selected.length === 1
    ? `“${selected[0].name}” selected (${selected[0].node.type === 'dir' ? `containing ${itemCount(selected[0].node)}` : gsize(fs.sizeOf(selected[0].node))})`
    : selected.length > 1 ? `${selected.length} items selected (${gsize(selected.reduce((n, i) => n + fs.sizeOf(i.node), 0))})` : '';
  const title = view ? VIEW_TITLE[view] : path === homeDir() ? 'Home' : fs.basename(path);
  const hereStar = !view && fs.starred().includes(path);

  return (
    <div className="files" ref={root} tabIndex={-1} onKeyDown={onKey}>
      <aside className="f-side">
        <header className="f-side-h">
          <button type="button" className="f-btn flat" aria-label="Main menu" onClick={e => openMenu([
            { id: 'newwin', label: 'New Window' }, { sep: true },
            { id: 'hidden', label: 'Show Hidden Files', checked: hidden }, { sep: true },
            { id: 'keys', label: 'Keyboard Shortcuts' }, { id: 'help', label: 'Help' }, { id: 'about', label: 'About Files' },
          ], { x: e.currentTarget.getBoundingClientRect().left, y: e.currentTarget.getBoundingClientRect().bottom + 6 }, it => {
            if (it.id === 'newwin') B.newTab(`vanta://files${path || ''}`, { focusOmni: false });
            if (it.id === 'hidden') setHidden(h => !h);
            if (it.id === 'keys') setDialog({ kind: 'keys' });
            if (it.id === 'about') setDialog({ kind: 'about' });
            if (it.id === 'help') B.newTab('vanta://help/files', { focusOmni: false });
          })}><Icon name="menu" size={16} /></button>
          <b>Files</b>
          <span className="f-side-sp" />
        </header>
        <nav className="f-places" aria-label="Places">
          {PLACES.map(p => {
            const target = p.path?.();
            const on = p.view ? view === p.view : !view && !search && path === target;
            return (
              <button key={p.id} type="button" className={`f-place ${on ? 'on' : ''} ${dropOn === target ? 'drop' : ''}`}
                onClick={() => (p.view ? goView(p.view) : go(target))} {...(target ? dropProps(target) : {})}
                onContextMenu={e => { e.preventDefault(); if (target) openMenu([{ id: 't', label: 'Open in New Window' }], { x: e.clientX, y: e.clientY }, () => B.newTab(`vanta://files${target}`, { focusOmni: false })); }}>
                {p.icon ? <Icon name={p.icon} size={16} /> : <Folder size={18} emblem={p.emblem} />}
                <span>{p.label}</span>
              </button>
            );
          })}
          <div className="f-sep" />
          <button type="button" className={`f-place ${view === 'other' ? 'on' : ''}`} onClick={() => goView('other')}><Icon name="plusbox" size={16} /><span>Other Locations</span></button>
        </nav>
      </aside>

      <main className="f-main">
        <header className="f-head">
          <div className="f-navs">
            <button type="button" className="f-btn flat" aria-label="Back" disabled={tab.index === 0} onClick={() => B.back(tab.id)}><Icon name="back" size={16} /></button>
            <button type="button" className="f-btn flat" aria-label="Forward" disabled={tab.index >= tab.stack.length - 1} onClick={() => B.forward(tab.id)}><Icon name="forward" size={16} /></button>
          </div>
          {search ? (
            <label className="f-search">
              <Icon name="search" size={15} />
              <input autoFocus value={search.q} placeholder={`Search ${view ? 'Home' : title}`} onChange={e => setSearch({ q: e.target.value })}
                onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setSearch(null); root.current?.focus(); } }} />
              <button type="button" className="f-btn flat sm" aria-label="Stop searching" onClick={() => { setSearch(null); root.current?.focus(); }}><Icon name="x" size={13} /></button>
            </label>
          ) : editLoc ? (
            <LocationEntry path={path || homeDir()} onGo={p => (fs.isDir(p) ? go(p) : (openPath(p).ok || B.toast(`Unable to find the requested file. Please check the spelling and try again.`)))} onClose={() => { setEditLoc(false); root.current?.focus(); }} />
          ) : (
            <PathBar path={path} view={view} onGo={go} onEdit={() => !view && setEditLoc(true)} />
          )}
          <div className="f-tools">
            {!view && (
              <button type="button" className={`f-btn flat ${hereStar ? 'starred' : ''}`} aria-label={hereStar ? 'Unstar this folder' : 'Star this folder'} onClick={() => (hereStar ? fs.unstar(path) : fs.star(path))}><Icon name="star2" size={16} filled={hereStar} /></button>
            )}
            <button type="button" className={`f-btn flat ${search ? 'on' : ''}`} aria-label="Search" onClick={() => setSearch(s => (s ? null : { q: '' }))}><Icon name="search" size={16} /></button>
            <div className="f-split">
              <button type="button" className="f-btn flat" aria-label={mode === 'grid' ? 'View as list' : 'View as grid'} onClick={() => setMode(m => (m === 'grid' ? 'list' : 'grid'))}><Icon name={mode === 'grid' ? 'list' : 'grid'} size={16} /></button>
              <button type="button" className="f-btn flat narrow" aria-label="View options" onClick={e => {
                const r = e.currentTarget.getBoundingClientRect();
                openMenu([
                  { id: 'h', label: 'Sort', header: true },
                  { id: 'name-asc', label: 'A–Z', checked: sort.key === 'name' && sort.dir === 'asc' },
                  { id: 'name-desc', label: 'Z–A', checked: sort.key === 'name' && sort.dir === 'desc' },
                  { id: 'mtime-desc', label: 'Last Modified', checked: sort.key === 'mtime' && sort.dir === 'desc' },
                  { id: 'mtime-asc', label: 'First Modified', checked: sort.key === 'mtime' && sort.dir === 'asc' },
                  { id: 'size-desc', label: 'Size', checked: sort.key === 'size' },
                  { id: 'type-asc', label: 'Type', checked: sort.key === 'type' },
                  { sep: true },
                  { id: 'hidden', label: 'Show Hidden Files', checked: hidden },
                ], { x: r.right, y: r.bottom + 6, alignRight: true }, it => {
                  if (it.id === 'hidden') return setHidden(h => !h);
                  const [key, dir] = it.id.split('-');
                  setSort({ key, dir });
                });
              }}><Icon name="chevdown" size={13} /></button>
            </div>
          </div>
        </header>

        {inTrash && items.length > 0 && (
          <div className="f-banner"><span>Trash</span><span className="grow" /><button type="button" className="f-btn" onClick={() => setDialog({ kind: 'restoreall' })}>Restore</button><button type="button" className="f-btn destructive" onClick={() => setDialog({ kind: 'confirm', title: 'Empty Trash?', body: 'All items in the Trash will be permanently deleted.', ok: 'Empty Trash', danger: true, run: () => fs.emptyTrash() })}>Empty…</button></div>
        )}

        <div className={`f-body ${mode}`} ref={body} onPointerDown={startBand} onContextMenu={bgMenu} {...(canWrite ? dropProps(path) : {})}>
          {view === 'other' ? <OtherLocations onGo={go} /> : error ? (
            <div className="f-empty"><Icon name="lock" size={64} /><b>{error.code === 'EACCES' ? 'This location could not be displayed.' : 'Unable to find the requested file.'}</b><span>{error.code === 'EACCES' ? 'You do not have the permissions necessary to view the contents of this folder.' : fs.pretty(path)}</span></div>
          ) : !items.length ? (
            <div className="f-empty">
              {search ? <Icon name="search" size={64} /> : inTrash ? <TrashIcon size={84} /> : view === 'starred' ? <Icon name="star2" size={64} /> : view === 'recent' ? <Icon name="recent" size={64} /> : <Folder size={96} />}
              <b>{search ? 'No Results Found' : inTrash ? 'Trash is Empty' : view === 'starred' ? 'No Starred Files' : view === 'recent' ? 'No Recent Files' : 'Folder is Empty'}</b>
              {search && <span>Try a different search.</span>}
            </div>
          ) : mode === 'grid' ? (
            <div className="f-grid" role="listbox" aria-multiselectable="true" aria-label={title}>
              {items.map((it, i) => (
                <button key={it.path} type="button" role="option" aria-selected={sel.has(it.path)} data-i={i} data-path={it.path}
                  className={`f-item ${sel.has(it.path) ? 'sel' : ''} ${it.name.startsWith('.') ? 'dim' : ''} ${clip.mode === 'cut' && clip.paths.includes(it.path) ? 'cut' : ''} ${dropOn === it.path ? 'drop' : ''}`}
                  draggable onDragStart={e => dragStart(it, e)} {...(it.node.type === 'dir' ? dropProps(it.path) : {})}
                  onClick={e => clickItem(it, e)} onDoubleClick={() => open(it)} onContextMenu={e => itemMenu(it, e)}>
                  <span className="f-icon">
                    {typeOf(it.name) === 'image' && it.node.content?.startsWith('<svg') ? <img src={`data:image/svg+xml;utf8,${encodeURIComponent(it.node.content)}`} alt="" className="f-thumb" draggable={false} />
                      : <NodeIcon node={it.node.type === 'dir' ? { ...it.node, locked: it.locked } : { ...it.node, name: it.name }} size={64} emblem={emblems[it.path]} />}
                    {fs.starred().includes(it.path) && <span className="f-star"><Icon name="star2" size={12} filled /></span>}
                  </span>
                  <span className="f-name">{it.name}</span>
                </button>
              ))}
            </div>
          ) : (
            <div className="f-list" role="grid" aria-label={title}>
              <div className="f-lhead" role="row">
                {[['name', 'Name'], ['size', 'Size'], ['mtime', inTrash ? 'Trashed On' : 'Modified']].map(([k, l]) => (
                  <button key={k} type="button" role="columnheader" className={`f-col-${k} ${sort.key === k ? 'sorted' : ''}`} onClick={() => setSort(s => ({ key: k, dir: s.key === k && s.dir === 'asc' ? 'desc' : 'asc' }))}>
                    {l}{sort.key === k && <Icon name={sort.dir === 'asc' ? 'chevup' : 'chevdown'} size={12} />}
                  </button>
                ))}
                {(search || inTrash || view) && <span className="f-col-loc" role="columnheader">{inTrash ? 'Original Location' : 'Location'}</span>}
                <span className="f-col-star" role="columnheader" aria-label="Starred" />
              </div>
              {items.map((it, i) => {
                const st = fs.starred().includes(it.path);
                return (
                  <div key={it.path} role="row" aria-selected={sel.has(it.path)} tabIndex={-1} data-i={i} data-path={it.path}
                    className={`f-item f-row ${sel.has(it.path) ? 'sel' : ''} ${it.name.startsWith('.') ? 'dim' : ''} ${dropOn === it.path ? 'drop' : ''}`}
                    draggable onDragStart={e => dragStart(it, e)} {...(it.node.type === 'dir' ? dropProps(it.path) : {})}
                    onClick={e => clickItem(it, e)} onDoubleClick={() => open(it)} onContextMenu={e => itemMenu(it, e)}>
                    <span className="f-col-name"><NodeIcon node={{ ...it.node, name: it.name }} size={24} emblem={emblems[it.path]} /><span>{it.name}</span></span>
                    <span className="f-col-size">{it.node.type === 'dir' ? itemCount(it.node) : gsize(fs.sizeOf(it.node))}</span>
                    <span className="f-col-mtime">{inTrash && it.origin?.date ? gdate(new Date(it.origin.date).getTime()) : gdate(it.node.mtime || 0)}</span>
                    {(search || inTrash || view) && <span className="f-col-loc">{fs.pretty(inTrash ? fs.dirname(it.origin?.path || '') : fs.dirname(it.path))}</span>}
                    <button type="button" className={`f-col-star ${st ? 'on' : ''}`} aria-label={st ? 'Unstar' : 'Star'} onClick={e => { e.stopPropagation(); st ? fs.unstar(it.path) : fs.star(it.path); }}><Icon name="star2" size={15} filled={st} /></button>
                  </div>
                );
              })}
            </div>
          )}
          {band && <div className="f-band" style={{ left: band.x, top: band.y, width: band.w, height: band.h }} />}
        </div>

        {status && <div className="f-status">{status}</div>}
        {toast && (
          <div className="f-toast" role="status">
            <span>{toast.text}</span>
            {toast.undo && <button type="button" className="f-btn" onClick={() => { toast.undo(); setToast(null); }}>Undo</button>}
            <button type="button" className="f-btn flat sm" aria-label="Dismiss" onClick={() => setToast(null)}><Icon name="x" size={13} /></button>
          </div>
        )}
      </main>

      {dialog?.kind === 'name' && <NameDialog {...dialog} dir={dialog.dir || path} onClose={() => setDialog(null)} onDone={n => { setDialog(null); dialog.done(n); root.current?.focus(); }} />}
      {dialog?.kind === 'props' && <PropsDialog item={dialog.item} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'choose' && <Chooser title={dialog.title} action={dialog.action} onClose={() => setDialog(null)} onDone={to => { setDialog(null); dialog.done(to); }} />}
      {dialog?.kind === 'confirm' && (
        <FDialog title={dialog.title} onClose={() => setDialog(null)} actions={<><button type="button" className="f-btn" onClick={() => setDialog(null)}>Cancel</button><button type="button" className={`f-btn ${dialog.danger ? 'destructive' : 'suggested'}`} autoFocus onClick={() => { setDialog(null); dialog.run(); }}>{dialog.ok}</button></>}>
          <p>{dialog.body}</p>
        </FDialog>
      )}
      {dialog?.kind === 'restoreall' && (
        <FDialog title="Restore All Items From Trash?" onClose={() => setDialog(null)} actions={<><button type="button" className="f-btn" onClick={() => setDialog(null)}>Cancel</button><button type="button" className="f-btn suggested" onClick={() => { setDialog(null); items.forEach(i => { try { fs.restore(i.name); } catch (e) { err(e); } }); }}>Restore</button></>}>
          <p>All items in the Trash will be moved back to their original locations.</p>
        </FDialog>
      )}
      {dialog?.kind === 'noapp' && (
        <FDialog title={`There is no app installed for “${TYPE_NAME[typeOf(dialog.item.name)]}” files.`} onClose={() => setDialog(null)} actions={<button type="button" className="f-btn suggested" onClick={() => setDialog(null)}>OK</button>}>
          <p>{typeOf(dialog.item.name) === 'package' ? 'VANTA is already installed on this computer.' : 'Do you want to search for an app to open this file?'}</p>
        </FDialog>
      )}
      {dialog?.kind === 'noperm' && (
        <FDialog title={`Could not display “${dialog.item.name}”.`} onClose={() => setDialog(null)} actions={<button type="button" className="f-btn suggested" onClick={() => setDialog(null)}>OK</button>}>
          <p>You do not have the permissions necessary to view the contents of “{dialog.item.name}”.</p>
        </FDialog>
      )}
      {dialog?.kind === 'about' && (
        <FDialog title="Files" onClose={() => setDialog(null)} actions={<button type="button" className="f-btn" onClick={() => setDialog(null)}>Close</button>}>
          <div className="f-props"><Folder size={96} emblem="home" /><b className="f-props-name">Files</b><span className="muted">46.vanta — Access and organize files</span></div>
        </FDialog>
      )}
      {dialog?.kind === 'keys' && (
        <FDialog title="Keyboard Shortcuts" onClose={() => setDialog(null)}>
          <dl className="f-keys">
            {[['New folder', 'Shift+Ctrl+N'], ['Rename', 'F2'], ['Move to Trash', 'Delete'], ['Delete permanently', 'Shift+Delete'], ['Select all', 'Ctrl+A'], ['Show hidden files', 'Ctrl+H'], ['Search', 'Ctrl+F'], ['Enter location', 'Ctrl+L'], ['Parent folder', 'Alt+Up'], ['List / grid view', 'Ctrl+1 / Ctrl+2'], ['Properties', 'Alt+Enter']]
              .map(([a, k]) => <div key={a}><dt>{a}</dt><dd><kbd>{isMac ? k.replace(/Ctrl\+/g, '⌘').replace(/Shift\+/g, '⇧').replace(/Alt\+/g, '⌥') : k}</kbd></dd></div>)}
          </dl>
        </FDialog>
      )}
    </div>
  );
}

function LocationEntry({ path, onGo, onClose }) {
  const [v, setV] = useState(path);
  const ref = useRef(null);
  useLayoutEffect(() => { ref.current?.focus(); ref.current?.select(); }, []);
  return (
    <label className="f-search loc">
      <Icon name="folder" size={15} />
      <input ref={ref} value={v} onChange={e => setV(e.target.value)} onBlur={onClose} spellCheck={false}
        onKeyDown={e => {
          if (e.key === 'Enter') { e.preventDefault(); onGo(fs.normalize(v, path)); onClose(); }
          if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); }
        }} />
    </label>
  );
}

function OtherLocations({ onGo }) {
  const used = fs.usage() + 18.3e9;
  const total = 256e9;
  return (
    <div className="f-other">
      <h4>On This Computer</h4>
      <button type="button" className="f-other-row" onClick={() => onGo('/')}>
        <DriveIcon size={40} />
        <span className="grow"><b>Computer</b><small>{gsize(total - used)} / {gsize(total)} available</small></span>
        <span className="f-meter"><span style={{ width: `${(used / total) * 100}%` }} /></span>
        <span className="muted">/</span>
      </button>
      <button type="button" className="f-other-row" onClick={() => onGo(homeDir())}>
        <Folder size={40} emblem="home" />
        <span className="grow"><b>{userName()}</b><small>Your home folder</small></span>
        <span className="muted">{fs.pretty(homeDir())}</span>
      </button>
      <h4>Networks</h4>
      <div className="f-other-row muted"><Icon name="network" size={28} /><span className="grow">No network locations found</span></div>
      <div className="f-connect">
        <input placeholder="Enter server address…" aria-label="Server address" />
        <button type="button" className="f-btn" onClick={() => B.toast('VANTA is not allowed to connect to other computers')}>Connect</button>
      </div>
    </div>
  );
}

function useFsVersion() { return fs.useFs(); }

export { FileSheet };
