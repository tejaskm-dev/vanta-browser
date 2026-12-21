// vanta://history, vanta://downloads, vanta://bookmarks — the three list pages
// every browser keeps, laid out the way they all lay them out.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../../components/Icon.jsx';
import { VMark } from '../../components/VMark.jsx';
import { Spot } from '../../components/Spot.jsx';
import { Folder, FileSheet, typeOf } from '../../icons/FileIcon.jsx';
import { B, useB, getB, INCOGNITO } from '../../browser/store.js';
import { hostOf, parse } from '../../browser/urls.js';
import { PageIcon, openMenu } from '../../browser/BrowserChrome.jsx';
import { size as fmtSize, showInFolder, openDownload } from '../../browser/Bubbles.jsx';
import { isMac } from '../../lib/native.js';

const mod = e => (isMac ? e.metaKey : e.ctrlKey);
const dayKey = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
function dayLabel(t) {
  const today = dayKey(Date.now());
  const d = new Date(t);
  const long = d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  if (t === today) return `Today - ${long}`;
  if (t === today - 864e5) return `Yesterday - ${long}`;
  return long;
}
const time = t => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const openUrl = (url, e) => (e && (mod(e) || e.button === 1) ? B.newTab(url, { active: false, focusOmni: false }) : B.navigate(undefined, url, { raw: true }));

function Top({ icon, title, q, setQ, placeholder, extra }) {
  const ref = useRef(null);
  useEffect(() => {
    const k = e => { if (e.key === '/' && !e.target.closest('input, textarea')) { e.preventDefault(); ref.current?.focus(); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  return (
    <header className="ip-top">
      <div className="ip-brand">{icon}<h1>{title}</h1></div>
      <label className="ip-search">
        <Icon name="search" size={17} />
        <input ref={ref} value={q} onChange={e => setQ(e.target.value)} placeholder={placeholder} aria-label={placeholder} spellCheck={false} />
        {q && <button type="button" aria-label="Clear search" onClick={() => setQ('')}><Icon name="x" size={14} /></button>}
      </label>
      <div className="ip-extra">{extra}</div>
    </header>
  );
}

/* History */
export function History({ tab, path }) {
  const all = useB(s => s.history);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(() => new Set());
  const view = path === 'syncedTabs' ? 'synced' : 'list';
  useEffect(() => { B.setTitle(tab.id, 'History'); }, [tab.id]);

  const list = useMemo(() => {
    const k = q.trim().toLowerCase();
    return k ? all.filter(h => (h.title || '').toLowerCase().includes(k) || h.url.toLowerCase().includes(k)) : all;
  }, [all, q]);
  const groups = useMemo(() => {
    const m = new Map();
    for (const h of list.slice(0, 600)) {
      const k = dayKey(h.time);
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(h);
    }
    return [...m.entries()];
  }, [list]);
  const toggle = id => setSel(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const remove = ids => {
    B.dialog('confirm', { title: 'Remove selected items?', body: `${ids.length} item${ids.length === 1 ? '' : 's'} will be removed from your history on this device.`, ok: 'Remove', onOk: () => { B.deleteHistory(ids); setSel(new Set()); } });
  };
  const more = (h, e) => {
    const r = e.currentTarget.getBoundingClientRect();
    openMenu([
      { id: 'site', label: 'More from this site' },
      { id: 'remove', label: 'Remove from history' },
      { sep: true },
      { id: 'tab', label: 'Open in new tab' },
    ], { x: r.right, y: r.bottom + 4, alignRight: true }, it => {
      if (it.id === 'site') setQ(hostOf(h.url));
      if (it.id === 'remove') B.deleteHistory([h.id]);
      if (it.id === 'tab') B.newTab(h.url, { active: false, focusOmni: false });
    });
  };

  return (
    <div className="ip history">
      {sel.size > 0 ? (
        <header className="ip-top selbar">
          <button type="button" className="icon-btn" aria-label="Cancel selection" onClick={() => setSel(new Set())}><Icon name="x" size={18} /></button>
          <b>{sel.size} selected</b>
          <span className="grow" />
          <button type="button" className="btn-o" onClick={() => setSel(new Set())}>Cancel</button>
          <button type="button" className="btn-p" onClick={() => remove([...sel])}>Delete</button>
        </header>
      ) : <Top icon={<Icon name="history" size={24} />} title="History" q={q} setQ={setQ} placeholder="Search history" />}
      <div className="ip-body">
        <nav className="ip-side" aria-label="History">
          <button type="button" className={`ip-nav ${view === 'list' ? 'on' : ''}`} onClick={() => B.navigate(undefined, 'vanta://history', { raw: true })}><Icon name="history" size={18} /><span>VANTA history</span></button>
          <button type="button" className={`ip-nav ${view === 'synced' ? 'on' : ''}`} onClick={() => B.navigate(undefined, 'vanta://history/syncedTabs', { raw: true })}><Icon name="device" size={18} /><span>Tabs from other devices</span></button>
          <div className="ip-sep" />
          <button type="button" className="ip-nav" onClick={() => B.dialog('clear-data')}><Icon name="trash" size={18} /><span>Delete browsing data</span><Icon name="external" size={13} /></button>
        </nav>
        <main className="ip-main">
          {INCOGNITO && <div className="note-card"><Icon name="incognito" size={18} /> Pages you view in Incognito tabs won’t stick around in your history.</div>}
          {view === 'synced' ? (
            <div className="ip-empty"><Spot art="offline" /><p>No tabs from other devices</p><small>Sync is turned off by your organization.</small></div>
          ) : !groups.length ? (
            <div className="ip-empty"><Spot key={q ? 'q' : 'e'} art={q ? 'no-results' : 'waiting'} /><p>{q ? 'No search results found' : 'Your browsing history appears here'}</p></div>
          ) : groups.map(([day, items]) => (
            <section key={day} className="card hcard">
              <h3 className="card-h">{dayLabel(day)}</h3>
              {items.map(h => (
                <div key={h.id} className={`hrow ${sel.has(h.id) ? 'sel' : ''}`}>
                  <label className="chk"><input type="checkbox" checked={sel.has(h.id)} onChange={() => toggle(h.id)} aria-label={`Select ${h.title}`} /><span /></label>
                  <span className="h-time">{time(h.time)}</span>
                  <span className="h-ic"><PageIcon url={h.url} size={16} /></span>
                  <a className="h-title" href={h.url} onClick={e => { e.preventDefault(); openUrl(h.url, e); }} onAuxClick={e => { e.preventDefault(); openUrl(h.url, e); }} title={h.url}>{h.title || h.url}</a>
                  <span className="h-host">{hostOf(h.url)}</span>
                  <button type="button" className="icon-btn" aria-label={`Actions for ${h.title}`} onClick={e => more(h, e)}><Icon name="dots" size={16} /></button>
                </div>
              ))}
            </section>
          ))}
        </main>
      </div>
    </div>
  );
}

/* Downloads */
export function Downloads({ tab }) {
  const all = useB(s => s.downloads);
  const [q, setQ] = useState('');
  useEffect(() => { B.setTitle(tab.id, 'Downloads'); }, [tab.id]);
  const list = all.filter(d => !q || d.name.toLowerCase().includes(q.toLowerCase()) || d.url.toLowerCase().includes(q.toLowerCase()));
  const groups = [];
  for (const d of list) {
    const k = dayKey(d.time);
    const g = groups.find(x => x.k === k);
    if (g) g.items.push(d); else groups.push({ k, items: [d] });
  }
  const menu = e => {
    const r = e.currentTarget.getBoundingClientRect();
    openMenu([{ id: 'clear', label: 'Clear all', disabled: !all.length }, { id: 'folder', label: 'Open downloads folder' }], { x: r.right, y: r.bottom + 4, alignRight: true }, it => {
      if (it.id === 'clear') B.clearDownloads();
      if (it.id === 'folder') import('../../os/user.js').then(m => B.navigate(undefined, `vanta://files${m.homeDir()}/Downloads`, { raw: true }));
    });
  };
  return (
    <div className="ip downloads">
      <Top icon={<Icon name="download" size={24} />} title="Downloads" q={q} setQ={setQ} placeholder="Search downloads"
        extra={<button type="button" className="icon-btn" aria-label="More actions" onClick={menu}><Icon name="dots" size={18} /></button>} />
      <main className="ip-main solo">
        {!groups.length ? (
          <div className="ip-empty"><Spot key={q ? 'q' : 'e'} art={q ? 'no-results' : 'empty'} /><p>{q ? 'No search results found' : 'Files you download appear here'}</p></div>
        ) : groups.map(g => (
          <section key={g.k} className="dl-day">
            <h3 className="card-h">{dayLabel(g.k)}</h3>
            {g.items.map(d => {
              const done = d.state === 'complete';
              const gone = d.state === 'failed' || d.removed;
              return (
                <div key={d.id} className={`card dl-card ${gone ? 'gone' : ''}`}>
                  <span className="dl-ic"><FileSheet size={36} type={typeOf(d.name)} /></span>
                  <div className="dl-t">
                    {done ? <button type="button" className="dl-name" onClick={() => openDownload(d)}>{d.name}</button> : <span className="dl-name">{d.name}</span>}
                    <a className="dl-url" href={d.url} onClick={e => { e.preventDefault(); if (parse(d.url).kind === 'web') B.newTab(d.url, { focusOmni: false }); }}>{d.url}</a>
                    {d.state === 'in_progress' && (
                      <>
                        <div className="dl-bar"><span style={{ width: `${(d.received / (d.size || 1)) * 100}%` }} /></div>
                        <small>{fmtSize(d.received)} of {fmtSize(d.size)}</small>
                      </>
                    )}
                    {d.state === 'failed' && <small className="bad">Failed - Network error</small>}
                    {done && (
                      <div className="dl-acts">
                        <button type="button" className="link" onClick={() => showInFolder(d)}>Show in folder</button>
                      </div>
                    )}
                  </div>
                  <span className="dl-size">{done ? fmtSize(d.size) : ''}</span>
                  <button type="button" className="icon-btn" aria-label={`Remove ${d.name} from list`} onClick={() => B.removeDownload(d.id)}><Icon name="x" size={16} /></button>
                </div>
              );
            })}
          </section>
        ))}
      </main>
    </div>
  );
}

/* Bookmarks manager */
function folderTitle(id, all) {
  if (id === 'bar') return 'Bookmarks bar';
  if (id === 'other') return 'Other bookmarks';
  return all.find(b => b.id === id)?.title || 'Bookmarks';
}

function Tree({ parent, all, at, depth = 0 }) {
  const kids = all.filter(b => b.parent === parent && b.type === 'folder');
  return kids.map(f => (
    <div key={f.id}>
      <button type="button" className={`ip-nav tree ${at === f.id ? 'on' : ''}`} style={{ paddingLeft: 16 + depth * 18 }} onClick={() => B.navigate(undefined, `vanta://bookmarks/${f.id}`, { raw: true })}>
        <Folder size={18} /><span>{f.title}</span>
      </button>
      <Tree parent={f.id} all={all} at={at} depth={depth + 1} />
    </div>
  ));
}

function EditBookmark({ b, onClose }) {
  const [title, setTitle] = useState(b?.title || '');
  const [url, setUrl] = useState(b?.url || '');
  const folder = b?.type === 'folder' || b?.newFolder;
  const save = e => {
    e.preventDefault();
    if (b.newFolder) B.addFolder(title || 'New folder', b.parent);
    else if (b.newUrl) { if (url) B.addBookmark({ title: title || url, url, parent: b.parent }); }
    else B.updateBookmark(b.id, folder ? { title } : { title, url });
    onClose();
  };
  return (
    <div className="f-dlg-back" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <form className="modal-card" onSubmit={save} onKeyDown={e => { if (e.key === 'Escape') onClose(); }}>
        <h3>{b.newFolder ? 'Add new folder' : b.newUrl ? 'Add new bookmark' : folder ? 'Rename folder' : 'Edit bookmark'}</h3>
        <label className="fld">Name<input autoFocus value={title} onChange={e => setTitle(e.target.value)} /></label>
        {!folder && <label className="fld">URL<input value={url} onChange={e => setUrl(e.target.value)} spellCheck={false} /></label>}
        <div className="modal-actions"><button type="button" className="btn-o" onClick={onClose}>Cancel</button><button type="submit" className="btn-p">Save</button></div>
      </form>
    </div>
  );
}

export function Bookmarks({ tab, path }) {
  const all = useB(s => s.bookmarks);
  const at = path || 'bar';
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState(null);
  const [sel, setSel] = useState(null);
  useEffect(() => { B.setTitle(tab.id, 'Bookmarks'); }, [tab.id]);
  const items = q
    ? all.filter(b => b.type === 'url' && (b.title.toLowerCase().includes(q.toLowerCase()) || b.url.toLowerCase().includes(q.toLowerCase())))
    : all.filter(b => b.parent === at);

  const itemMenu = (b, e) => {
    e.preventDefault();
    const r = e.currentTarget.getBoundingClientRect();
    const at2 = e.type === 'contextmenu' ? { x: e.clientX, y: e.clientY } : { x: r.right, y: r.bottom + 4, alignRight: true };
    setSel(b.id);
    openMenu(b.type === 'folder' ? [
      { id: 'open', label: 'Open' }, { id: 'edit', label: 'Rename' }, { sep: true }, { id: 'delete', label: 'Delete' },
    ] : [
      { id: 'edit', label: 'Edit' }, { id: 'copy', label: 'Copy URL' }, { sep: true },
      { id: 'tab', label: 'Open in new tab' }, { id: 'window', label: 'Open in new window' }, { id: 'incog', label: 'Open in Incognito window' },
      { sep: true }, { id: 'delete', label: 'Delete' },
    ], at2, it => {
      if (it.id === 'open') B.navigate(undefined, `vanta://bookmarks/${b.id}`, { raw: true });
      if (it.id === 'edit') setEdit(b);
      if (it.id === 'copy') navigator.clipboard?.writeText(b.url).then(() => B.toast('URL copied'));
      if (it.id === 'tab') B.newTab(b.url, { active: false, focusOmni: false });
      if (it.id === 'window') B.newWindow(false);
      if (it.id === 'incog') B.newWindow(true);
      if (it.id === 'delete') { B.removeBookmark(b.id); B.toast(`Deleted “${b.title}”`); }
    }, 'Bookmark');
  };
  const pageMenu = e => {
    const r = e.currentTarget.getBoundingClientRect();
    openMenu([
      { id: 'new', label: 'Add new bookmark' }, { id: 'folder', label: 'Add new folder' }, { sep: true },
      { id: 'import', label: 'Import bookmarks' }, { id: 'export', label: 'Export bookmarks' },
    ], { x: r.right, y: r.bottom + 4, alignRight: true }, it => {
      if (it.id === 'new') setEdit({ newUrl: true, parent: at });
      if (it.id === 'folder') setEdit({ newFolder: true, parent: at });
      if (it.id === 'import') B.toast('Bookmarks were already imported. All of them.');
      if (it.id === 'export') {
        const html = `<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<TITLE>Bookmarks</TITLE>\n<H1>Bookmarks</H1>\n<DL><p>\n${getB().bookmarks.filter(b => b.type === 'url').map(b => `    <DT><A HREF="${b.url}">${b.title}</A>`).join('\n')}\n</DL><p>\n`;
        import('../../os/fs.js').then(fs => {
          const dir = fs.normalize('~/Downloads');
          const name = fs.freeName(dir, `bookmarks_${new Date().toISOString().slice(0, 10).replace(/-/g, '_')}.html`);
          fs.write(`${dir}/${name}`, html);
          B.download({ url: 'vanta://bookmarks/export', name, size: html.length });
        });
      }
    });
  };

  return (
    <div className="ip bookmarks">
      <Top icon={<Icon name="bookmarks" size={24} />} title="Bookmarks" q={q} setQ={setQ} placeholder="Search bookmarks"
        extra={<button type="button" className="icon-btn" aria-label="Organize" onClick={pageMenu}><Icon name="dots" size={18} /></button>} />
      <div className="ip-body">
        <nav className="ip-side" aria-label="Bookmark folders">
          {['bar', 'other'].map(id => (
            <div key={id}>
              <button type="button" className={`ip-nav tree ${!q && at === id ? 'on' : ''}`} onClick={() => B.navigate(undefined, `vanta://bookmarks/${id}`, { raw: true })}>
                <Folder size={18} /><span>{folderTitle(id, all)}</span>
              </button>
              <Tree parent={id} all={all} at={at} depth={1} />
            </div>
          ))}
        </nav>
        <main className="ip-main">
          {!q && <h2 className="bm-path">{folderTitle(at, all)}</h2>}
          {!items.length ? (
            <div className="ip-empty"><Spot key={q ? 'q' : 'e'} art={q ? 'no-results' : 'tag'} /><p>{q ? 'No search results found' : 'This folder is empty'}</p></div>
          ) : (
            <div className="card bm-list" role="list">
              {items.map(b => (
                <div key={b.id} role="listitem" className={`bm-row ${sel === b.id ? 'sel' : ''}`} tabIndex={0}
                  onClick={() => setSel(b.id)} onContextMenu={e => itemMenu(b, e)}
                  onDoubleClick={e => (b.type === 'folder' ? B.navigate(undefined, `vanta://bookmarks/${b.id}`, { raw: true }) : openUrl(b.url, e))}
                  onKeyDown={e => { if (e.key === 'Enter') (b.type === 'folder' ? B.navigate(undefined, `vanta://bookmarks/${b.id}`, { raw: true }) : openUrl(b.url, e)); if (e.key === 'Delete') B.removeBookmark(b.id); }}>
                  <span className="bm-ic">{b.type === 'folder' ? <Folder size={20} /> : <PageIcon url={b.url} size={16} />}</span>
                  <span className="bm-title">{b.title}</span>
                  <span className="bm-url">{b.type === 'url' ? b.url : ''}</span>
                  <button type="button" className="icon-btn" aria-label={`Actions for ${b.title}`} onClick={e => { e.stopPropagation(); itemMenu(b, e); }}><Icon name="dots" size={16} /></button>
                </div>
              ))}
            </div>
          )}
        </main>
      </div>
      {edit && <EditBookmark b={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

export { VMark };
