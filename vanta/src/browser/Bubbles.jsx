// Bubbles hang from the toolbar: downloads, bookmark editor, site info,
// profile, extensions, zoom, tab search. Dialogs sit in the middle.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Icon } from '../components/Icon.jsx';
import { VMark } from '../components/VMark.jsx';
import { Slab } from '../components/Bits.jsx';
import { FileSheet, typeOf, Folder } from '../icons/FileIcon.jsx';
import { AppIcon } from '../icons/AppIcon.jsx';
import { Avatar } from '../components/Avatar.jsx';
import { B, useB, cur, activeTab, getB, INCOGNITO } from './store.js';
import { parse, display, hostOf } from './urls.js';
import { PageIcon } from './BrowserChrome.jsx';
import { homeDir } from '../os/user.js';
import { installUpdate, RELEASES } from './Updater.jsx';
import { appFor } from '../os/open.js';

export const size = n => {
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(2)} GB`;
};

export const showInFolder = d => {
  const dir = d.path.startsWith('~') ? homeDir() + d.path.slice(1, d.path.lastIndexOf('/')) : d.path.slice(0, d.path.lastIndexOf('/'));
  B.newTab(`vanta://files${dir}?select=${encodeURIComponent(d.name)}`, { focusOmni: false });
};
export const openDownload = d => {
  const p = d.path.startsWith('~') ? homeDir() + d.path.slice(1) : d.path;
  const app = appFor(p);
  if (app) return B.newTab(`vanta://${app}${p}`, { focusOmni: false });
  return showInFolder(d);
};

function DownloadsBubble() {
  const list = useB(s => s.downloads).slice(0, 5);
  return (
    <>
      <header className="bub-h"><b>Recent downloads</b></header>
      <ul className="dl-list">
        {list.map(d => (
          <li key={d.id}>
            <button type="button" className="dl-row" onClick={() => (d.state === 'complete' ? openDownload(d) : null)}>
              <FileSheet size={34} type={typeOf(d.name)} />
              <span className="dl-text">
                <b>{d.name}</b>
                <small>{d.state === 'in_progress' ? `${size(d.received)} of ${size(d.size)}` : d.state === 'failed' ? 'Failed' : `${size(d.size)} • Done`}</small>
                {d.state === 'in_progress' && <span className="bar thin"><span style={{ width: `${(d.received / (d.size || 1)) * 100}%` }} /></span>}
              </span>
            </button>
            <button type="button" className="ib" aria-label={`Show ${d.name} in folder`} title="Show in folder" onClick={() => showInFolder(d)}><Icon name="folder" size={16} /></button>
          </li>
        ))}
        {!list.length && <li className="muted">Files you download appear here</li>}
      </ul>
      <footer className="bub-f"><button type="button" className="bub-link" onClick={() => { B.closeBubble(); B.newTab('vanta://downloads', { focusOmni: false }); }}>Full download history<Icon name="arrow" size={14} /></button></footer>
    </>
  );
}

function folderOptions() {
  const all = getB().bookmarks.filter(b => b.type === 'folder');
  return [{ id: 'bar', title: 'Bookmarks bar' }, { id: 'other', title: 'All bookmarks' }, ...all];
}

function BookmarkBubble({ data }) {
  const b = useB(s => s.bookmarks.find(x => x.id === data?.id));
  const [title, setTitle] = useState(b?.title || '');
  const [parent, setParent] = useState(b?.parent || 'bar');
  const input = useRef(null);
  useEffect(() => { input.current?.select(); }, []);
  if (!b) return null;
  const done = () => { B.updateBookmark(b.id, { title: title.trim() || b.url, parent }); B.closeBubble(); };
  return (
    <form onSubmit={e => { e.preventDefault(); done(); }}>
      <header className="bub-h"><b>{data.fresh ? 'Bookmark added' : 'Edit bookmark'}</b></header>
      <label className="bub-field"><span>Name</span><input ref={input} value={title} onChange={e => setTitle(e.target.value)} /></label>
      <label className="bub-field"><span>Folder</span>
        <span className="sel">
          <select value={parent} onChange={e => setParent(e.target.value)}>
            {folderOptions().map(f => <option key={f.id} value={f.id}>{f.title}</option>)}
          </select>
          <Icon name="chevdown" size={13} />
        </span>
      </label>
      <div className="bub-actions">
        <button type="button" className="btn ghost" onClick={() => { B.closeBubble(); B.newTab('vanta://bookmarks', { focusOmni: false }); }}>More…</button>
        <span className="grow" />
        <button type="button" className="btn" onClick={() => { B.removeBookmark(b.id); B.closeBubble(); }}>Remove</button>
        <button type="submit" className="btn primary">Done</button>
      </div>
    </form>
  );
}

const PERM_LABEL = { location: 'Location', camera: 'Camera', microphone: 'Microphone', notifications: 'Notifications', sound: 'Sound', popups: 'Pop-ups and redirects' };
const PERM_ICON = { location: 'pin', camera: 'camera', microphone: 'mic', notifications: 'bell', sound: 'speaker', popups: 'window' };

function SiteBubble() {
  const t = useB(s => activeTab(s));
  const perms = useB(s => s.settings.sitePerms);
  const { url } = cur(t);
  const p = parse(url);
  const d = display(url);
  const host = p.kind === 'web' ? hostOf(url) : 'VANTA';
  return (
    <>
      <header className="bub-h site-h"><PageIcon url={url} size={18} /><b>{host}</b></header>
      <div className={`site-sec ${p.kind === 'web' && !d.secure ? 'bad' : ''}`}>
        <Icon name={p.kind === 'web' && !d.secure ? 'info' : 'lock'} size={16} />
        <span>
          {p.kind === 'web'
            ? d.secure ? <><b>Connection is secure</b><small>Your information is private when it’s sent to this site.</small></>
              : <><b>Connection is not secure</b><small>Don’t enter passwords or payment details on this site.</small></>
            : <><b>You’re viewing a secure VANTA page</b><small>{url}</small></>}
        </span>
      </div>
      {p.kind === 'web' && (
        <ul className="site-perms">
          {Object.keys(PERM_LABEL).map(k => (
            <li key={k}>
              <Icon name={PERM_ICON[k]} size={15} /><span>{PERM_LABEL[k]}</span>
              <span className="sel sm">
                <select value={perms[k]} onChange={e => B.sitePerm(k, e.target.value)} aria-label={PERM_LABEL[k]}>
                  <option value="ask">Ask (default)</option><option value="allow">Allow</option><option value="block">Block</option>
                </select>
                <Icon name="chevdown" size={12} />
              </span>
            </li>
          ))}
        </ul>
      )}
      <footer className="bub-f col">
        <button type="button" className="bub-row" onClick={() => { B.closeBubble(); B.newTab('vanta://settings/cookies', { focusOmni: false }); }}><Icon name="db" size={15} /><span>Cookies and site data</span><Icon name="chevron" size={13} /></button>
        <button type="button" className="bub-row" onClick={() => { B.closeBubble(); B.newTab('vanta://settings/content', { focusOmni: false }); }}><Icon name="gear" size={15} /><span>Site settings</span><Icon name="link" size={13} /></button>
      </footer>
    </>
  );
}

function ProfileBubble() {
  const name = localStorage.getItem('vanta.name') || 'Guest';
  const go = u => { B.closeBubble(); B.newTab(u, { focusOmni: false }); };
  return (
    <>
      <div className="prof-top">
        {INCOGNITO ? <span className="avatar big"><Icon name="incognito" size={30} /></span> : <Avatar name={name} className="big" />}
        <b>{INCOGNITO ? 'Incognito' : name}</b>
        <small>{INCOGNITO ? 'Your activity in this window isn’t saved' : 'VANTA profile • Managed by your organization'}</small>
        {!INCOGNITO && <span className="prof-stamp">Invited</span>}
      </div>
      {!INCOGNITO && (
        <div className="prof-row">
          <button type="button" onClick={() => go('vanta://settings/passwords')}><Icon name="key" size={18} /><span>Passwords</span></button>
          <button type="button" onClick={() => go('vanta://settings/payments')}><Icon name="card" size={18} /><span>Payments</span></button>
          <button type="button" onClick={() => go('vanta://settings/addresses')}><Icon name="pin" size={18} /><span>Addresses</span></button>
        </div>
      )}
      <footer className="bub-f col">
        <button type="button" className="bub-row" onClick={() => go('vanta://settings/people')}><Icon name="rename" size={15} /><span>Customize profile</span></button>
        <button type="button" className="bub-row" onClick={() => { B.closeBubble(); B.newWindow(true); }}><Icon name="incognito" size={15} /><span>Open Guest profile</span></button>
        <button type="button" className="bub-row" onClick={() => go('vanta://settings/people')}><Icon name="gear" size={15} /><span>Manage profiles</span></button>
      </footer>
    </>
  );
}

function ExtensionsBubble() {
  const list = useB(s => s.extensions);
  return (
    <>
      <header className="bub-h"><b>Extensions</b></header>
      <p className="bub-sub">Full access: these extensions can see and change information on this site.</p>
      <ul className="ext-mini">
        {list.filter(e => e.enabled).map(e => (
          <li key={e.id}>
            <span className="ext-ico">{e.name[0]}</span>
            <span className="grow">{e.name}{e.managed && <small> • Managed</small>}</span>
            <button type="button" className={`ib ${e.pinned ? 'on' : ''}`} aria-label={e.pinned ? `Unpin ${e.name}` : `Pin ${e.name}`} onClick={() => B.ext(e.id, { pinned: !e.pinned })}><Icon name="pin" size={15} filled={e.pinned} /></button>
          </li>
        ))}
      </ul>
      <footer className="bub-f col">
        <button type="button" className="bub-row" onClick={() => { B.closeBubble(); B.newTab('vanta://extensions', { focusOmni: false }); }}><Icon name="gear" size={15} /><span>Manage extensions</span></button>
      </footer>
    </>
  );
}

function ZoomBubble() {
  const t = useB(s => activeTab(s));
  return (
    <div className="zoom-b">
      <span>Zoom: <b>{Math.round(t.zoom * 100)}%</b></span>
      <button type="button" className="btn sq" aria-label="Zoom out" onClick={() => B.zoom(t.id, -1)}>−</button>
      <button type="button" className="btn sq" aria-label="Zoom in" onClick={() => B.zoom(t.id, 1)}>+</button>
      <button type="button" className="btn" onClick={() => B.zoom(t.id, 0)}>Reset</button>
    </div>
  );
}

function TabSearch() {
  const tabs = useB(s => s.tabs);
  const closed = useB(s => s.closed);
  const [q, setQ] = useState('');
  const m = x => !q || (x.title || '').toLowerCase().includes(q.toLowerCase()) || (x.url || '').toLowerCase().includes(q.toLowerCase());
  return (
    <>
      <label className="ts-input"><Icon name="search" size={15} /><input autoFocus placeholder="Search tabs" value={q} onChange={e => setQ(e.target.value)} /></label>
      <div className="ts-h">Open tabs</div>
      <ul className="ts-list">
        {tabs.filter(t => m(cur(t))).map(t => (
          <li key={t.id}>
            <button type="button" onClick={() => { B.activate(t.id); B.closeBubble(); }}>
              <PageIcon url={cur(t).url} size={16} />
              <span className="grow"><b>{cur(t).title}</b><small>{hostOf(cur(t).url) || cur(t).url}</small></span>
            </button>
            <button type="button" className="ib" aria-label="Close tab" onClick={() => B.closeTab(t.id)}><Icon name="x" size={13} /></button>
          </li>
        ))}
      </ul>
      {closed.length > 0 && <div className="ts-h">Recently closed</div>}
      <ul className="ts-list">
        {closed.filter(c => m(c.stack[c.index])).slice(0, 5).map((c, i) => (
          <li key={i}>
            <button type="button" onClick={() => { B.reopenClosed(i); B.closeBubble(); }}>
              <PageIcon url={c.stack[c.index].url} size={16} />
              <span className="grow"><b>{c.stack[c.index].title}</b><small>{hostOf(c.stack[c.index].url)}</small></span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

const KINDS = {
  downloads: [DownloadsBubble, 360], bookmark: [BookmarkBubble, 340], site: [SiteBubble, 340, 'left'], profile: [ProfileBubble, 320],
  extensions: [ExtensionsBubble, 330], zoom: [ZoomBubble, 290], 'tab-search': [TabSearch, 380],
};

export function BubbleLayer() {
  const bubble = useB(s => s.bubble);
  const ref = useRef(null);
  const [pos, setPos] = useState(null);

  useLayoutEffect(() => {
    if (!bubble) return setPos(null);
    const [, w, side] = KINDS[bubble.kind] || [];
    const a = typeof bubble.anchor === 'string' ? document.querySelector(bubble.anchor) : null;
    const r = a?.getBoundingClientRect() || { left: window.innerWidth - 20, right: window.innerWidth - 12, bottom: 100 };
    const left = side === 'left' ? Math.max(8, r.left - 6) : Math.min(window.innerWidth - w - 8, Math.max(8, r.right - w + 6));
    setPos({ left, top: r.bottom + 8, width: w, caret: Math.max(14, Math.min(w - 24, (r.left + r.right) / 2 - left - 7)) });
  }, [bubble]);

  useEffect(() => {
    if (!bubble) return;
    const down = e => {
      if (e.target.closest?.('.bubble')) return;
      if (e.target.closest?.('.key-dl, .key-ext, .key-user, .omni-site, .tab-search, .key-star, .omni-zoom')) return;
      B.closeBubble();
    };
    const key = e => { if (e.key === 'Escape') B.closeBubble(); };
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('pointerdown', down, true); window.removeEventListener('keydown', key); };
  }, [bubble]);

  const C = bubble && pos && KINDS[bubble.kind]?.[0];
  return (
    <AnimatePresence>
      {C && (
        <motion.div ref={ref} key={bubble.kind} className={`bubble bub-${bubble.kind}`} role="dialog"
          style={{ left: pos.left, top: pos.top, width: pos.width, transformOrigin: `${pos.caret + 8}px -8px` }}
          initial={{ opacity: 0, y: -6, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -4, scale: 0.97, transition: { duration: 0.11 } }}
          transition={{ duration: 0.17, ease: [0.2, 0.8, 0.2, 1] }}>
          <span className="bub-caret" style={{ left: pos.caret }} aria-hidden="true" />
          <C data={bubble.data} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* Dialogs */
function Modal({ title, children, wide, onClose }) {
  useEffect(() => {
    const key = e => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);
  return (
    <motion.div className="modal-back" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.16 } }} transition={{ duration: 0.16 }}>
      <motion.div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}
        initial={{ opacity: 0, y: 14, scale: 0.97, rotate: -0.6 }} animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
        exit={{ opacity: 0, y: 8, scale: 0.98, transition: { duration: 0.13 } }}
        transition={{ type: 'spring', stiffness: 420, damping: 32 }}>
        <h2 className="modal-h display">{title}</h2>
        {children}
      </motion.div>
    </motion.div>
  );
}

const RANGES = [['hour', 'Last hour', 3600e3], ['day', 'Last 24 hours', 864e5], ['week', 'Last 7 days', 6048e5], ['month', 'Last 4 weeks', 24192e5], ['all', 'All time', Infinity]];

function ClearData() {
  const [tab, setTab] = useState('basic');
  const [range, setRange] = useState('hour');
  const [pick, setPick] = useState({ history: true, cookies: true, cache: true, downloads: false, passwords: false, autofill: false, settings: false });
  const close = () => B.dialog(null);
  const go = () => {
    const ms = RANGES.find(r => r[0] === range)[2];
    const since = ms === Infinity ? 0 : Date.now() - ms;
    B.clearData({ since, history: pick.history, downloads: pick.downloads });
    if (pick.cookies && !INCOGNITO) Object.keys(localStorage).filter(k => k.startsWith('vanta.site.')).forEach(k => localStorage.removeItem(k));
    close();
    B.toast('Browsing data deleted');
  };
  const rows = tab === 'basic'
    ? [['history', 'Browsing history', 'Clears history, including in the search box'], ['cookies', 'Cookies and other site data', 'Signs you out of most sites'], ['cache', 'Cached images and files', 'Frees up space. Some sites may load more slowly on your next visit.']]
    : [['history', 'Browsing history', `${getB().history.length.toLocaleString()} items`], ['downloads', 'Download history', `${getB().downloads.length} items`], ['cookies', 'Cookies and other site data', 'From many sites'], ['cache', 'Cached images and files', 'Less than 320 MB'], ['passwords', 'Passwords and passkeys', '21 passwords (imported)'], ['autofill', 'Autofill form data', 'None'], ['settings', 'Site settings', 'None']];
  return (
    <Modal title="Delete browsing data" onClose={close}>
      <div className="modal-seg" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'basic'} className={tab === 'basic' ? 'on' : ''} onClick={() => setTab('basic')}>Basic</button>
        <button type="button" role="tab" aria-selected={tab === 'adv'} className={tab === 'adv' ? 'on' : ''} onClick={() => setTab('adv')}>Advanced</button>
      </div>
      <label className="row-field"><span>Time range</span>
        <span className="sel"><select value={range} onChange={e => setRange(e.target.value)}>{RANGES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select><Icon name="chevdown" size={13} /></span>
      </label>
      <ul className="checks">
        {rows.map(([k, l, d]) => (
          <li key={k}>
            <label className="check">
              <input type="checkbox" checked={!!pick[k]} disabled={k === 'passwords'} onChange={e => setPick(p => ({ ...p, [k]: e.target.checked }))} />
              <span className="box" /><span><b>{l}</b><small>{k === 'passwords' ? 'Locked by your organization' : d}</small></span>
            </label>
          </li>
        ))}
      </ul>
      <div className="modal-actions">
        <button type="button" className="btn" onClick={close}>Cancel</button>
        <Slab arrow={false} onClick={go}>Delete data</Slab>
      </div>
    </Modal>
  );
}

function NameWindow() {
  const [v, setV] = useState(document.title);
  const close = () => B.dialog(null);
  return (
    <Modal title="Name this window" onClose={close}>
      <form onSubmit={e => { e.preventDefault(); if (v.trim()) document.title = v.trim(); close(); }}>
        <label className="row-field col"><span>Window name</span><input autoFocus value={v} onChange={e => setV(e.target.value)} /></label>
        <div className="modal-actions"><button type="button" className="btn" onClick={close}>Cancel</button><Slab arrow={false} type="submit">OK</Slab></div>
      </form>
    </Modal>
  );
}

function Report() {
  const close = () => B.dialog(null);
  return (
    <Modal title="Report an issue" onClose={close}>
      <label className="row-field col"><span>Tell us what is happening</span><textarea rows={5} autoFocus placeholder="Describe what went wrong" /></label>
      <p className="muted small">VANTA keeps reports on this computer. Nothing is sent anywhere.</p>
      <div className="modal-actions"><button type="button" className="btn" onClick={close}>Cancel</button><Slab arrow={false} onClick={() => { close(); B.toast('Report saved'); }}>Save report</Slab></div>
    </Modal>
  );
}

function Confirm({ data }) {
  const close = () => B.dialog(null);
  return (
    <Modal title={data.title} onClose={close}>
      {data.body && <p className="modal-p">{data.body}</p>}
      <div className="modal-actions">
        <button type="button" className="btn" onClick={close}>Cancel</button>
        <Slab arrow={false} onClick={() => { close(); data.onOk?.(); }}>{data.ok || 'OK'}</Slab>
      </div>
    </Modal>
  );
}

export function DialogLayer() {
  const d = useB(s => s.dialog);
  const C = d && DIALOGS[d.kind];
  return <AnimatePresence>{C && <C key={d.kind} data={d.data} />}</AnimatePresence>;
}
// The release's what's-new lines as plain text: list items only (tables,
// headings and install steps are for the download page), markdown removed.
function updateNotes(body = '') {
  const plain = l => l.replace(/\*\*|__|`/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').trim();
  const lines = body.split('\n').map(l => l.trim());
  const items = lines.filter(l => /^[-*]\s+/.test(l)).map(l => plain(l.replace(/^[-*]\s+/, '')));
  return items.filter(Boolean).slice(0, 6);
}

// A new version: Update now or Remind me later. While it installs it can't be dismissed.
function UpdateDialog({ data }) {
  const { update } = data;
  const [st, setSt] = useState({ phase: 'ask' });
  const working = st.phase === 'download' || st.phase === 'install' || st.phase === 'restart';
  const close = () => { if (!working) B.dialog(null); };
  const go = () => {
    setSt({ phase: 'download', got: 0, total: 0 });
    installUpdate(update, p => setSt(p)).catch(err => setSt({ phase: 'error', msg: String(err?.message || err) }));
  };
  const pct = st.total ? Math.min(100, Math.round((st.got / st.total) * 100)) : null;
  const notes = updateNotes(update.body);
  return (
    <Modal title={st.phase === 'error' ? 'Update didn’t install' : `VANTA ${update.version} is ready`} onClose={close}>
      {st.phase === 'ask' && <>
        <p className="modal-p">You have version {update.currentVersion}. Updating takes a moment, then VANTA restarts with your tabs.</p>
        {notes.length > 0 && <ul className="upd-notes">{notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
      </>}
      {working && <>
        <p className="modal-p">{st.phase === 'download' ? (pct == null ? 'Downloading…' : `Downloading… ${pct}%`) : st.phase === 'install' ? 'Installing…' : 'Restarting VANTA…'}</p>
        <div className="upd-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct ?? undefined}>
          <span style={{ width: st.phase === 'download' ? `${pct ?? 8}%` : '100%' }} className={pct == null && st.phase === 'download' ? 'indet' : ''} />
        </div>
      </>}
      {st.phase === 'error' && <p className="modal-p">{st.msg}. You can try again, or download it yourself from GitHub.</p>}
      <div className="modal-actions">
        {st.phase === 'ask' && <><button type="button" className="btn" onClick={close}>Remind me later</button><Slab arrow={false} onClick={go}>Update now</Slab></>}
        {st.phase === 'error' && <>
          <button type="button" className="btn" onClick={() => { B.dialog(null); B.newTab(RELEASES); }}>Open download page</button>
          <Slab arrow={false} onClick={go}>Try again</Slab>
        </>}
      </div>
    </Modal>
  );
}

const DIALOGS = { 'clear-data': ClearData, 'name-window': NameWindow, report: Report, confirm: Confirm, update: UpdateDialog };

export function ToastLayer() {
  const t = useB(s => s.toast);
  const [shown, setShown] = useState(null);
  useEffect(() => {
    if (!t) return;
    setShown(t);
    const h = setTimeout(() => setShown(null), 2600);
    return () => clearTimeout(h);
  }, [t]);
  return (
    <AnimatePresence>
      {shown && (
        <motion.div key={shown.n} className="vtoast" role="status"
          initial={{ x: '-50%', opacity: 0, y: 12, rotate: -2 }} animate={{ x: '-50%', opacity: 1, y: 0, rotate: -1 }}
          exit={{ x: '-50%', opacity: 0, y: 8, transition: { duration: 0.16 } }} transition={{ type: 'spring', stiffness: 420, damping: 30 }}>
          <span className="toast-face">{shown.text}</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export { VMark, AppIcon, Folder };
