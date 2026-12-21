// The smaller vanta:// pages: New Tab, Extensions, Experiments, About Version,
// the URL list, Task Manager, Help, Welcome, and the error page.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Spot } from '../../components/Spot.jsx';
import { Icon } from '../../components/Icon.jsx';
import { VMark } from '../../components/VMark.jsx';
import { AppIcon, appIconSrc } from '../../icons/AppIcon.jsx';
import { B, useB, cur, getB, INCOGNITO } from '../../browser/store.js';
import { resolve, isSearch, hostOf, PAGES, SEARCH, faviconFor } from '../../browser/urls.js';
import { openMenu, PageIcon } from '../../browser/BrowserChrome.jsx';
import { isMac } from '../../lib/native.js';
import { userName, realName } from '../../os/user.js';
import { VERSION, WallpaperPicker } from './Settings.jsx';
import { wallpaper } from '../../lib/art.js';
import { WallMotion } from '../../components/WallMotion.jsx';

const greet = () => {
  const h = new Date().getHours();
  return h < 5 ? 'Still up' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : h < 22 ? 'Good evening' : 'Still up';
};

/* New Tab */
const HIDDEN = 'vanta.ntp.hidden';
function tiles(history, bookmarks) {
  const hidden = new Set(JSON.parse(localStorage.getItem(HIDDEN) || '[]'));
  const seen = new Map();
  for (const h of history) {
    if (isSearch(h.url)) continue;
    const host = hostOf(h.url);
    if (!host || hidden.has(host)) continue;
    const x = seen.get(host) || { host, url: `https://${host}/`, title: (h.title || host).split(/[|\-–·]/)[0].trim(), n: 0 };
    x.n++;
    seen.set(host, x);
  }
  let list = [...seen.values()].sort((a, b) => b.n - a.n).slice(0, 8);
  if (list.length < 4) list = list.concat(bookmarks.filter(b => b.type === 'url' && b.url.startsWith('http')).map(b => ({ host: hostOf(b.url), url: b.url, title: b.title }))).slice(0, 8);
  return list;
}

function NewTabPage({ tab }) {
  const history = useB(s => s.history);
  const bookmarks = useB(s => s.bookmarks);
  const engine = useB(s => s.settings.searchEngine);
  const [q, setQ] = useState('');
  const [, bump] = useState(0);
  const list = useMemo(() => tiles(history, bookmarks), [history, bookmarks]); // eslint-disable-line react-hooks/exhaustive-deps
  const name = realName();
  const wall = wallpaper(useB(s => s.settings.wallpaper));
  const animate = useB(s => s.settings.wallMotion);
  const moving = useB(s => s.settings.wallMotion && !s.settings.energySaver);
  const [cust, setCust] = useState(false);
  const custRef = useRef(null);
  useEffect(() => { B.setTitle(tab.id, 'New Tab'); }, [tab.id]);
  useEffect(() => {
    if (!cust) return undefined;
    const away = e => { if (!custRef.current?.contains(e.target) && !e.target.closest?.('.ntp-custom')) setCust(false); };
    const esc = e => { if (e.key === 'Escape') setCust(false); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [cust]);
  const hide = host => { const h = new Set(JSON.parse(localStorage.getItem(HIDDEN) || '[]')); h.add(host); localStorage.setItem(HIDDEN, JSON.stringify([...h])); bump(n => n + 1); B.toast('Shortcut removed'); };

  if (INCOGNITO) {
    return (
      <main className="ntp incog-ntp">
        <Icon name="incognito" size={72} />
        <h1>You’ve gone Incognito</h1>
        <p>Others who use this device won’t see your activity, so you can browse more privately. This won’t change how data is collected by websites you visit and the services they use, including your organization.</p>
        <div className="incog-cols">
          <div><b>VANTA won’t save</b><ul><li>Your browsing history</li><li>Cookies and site data</li><li>Information entered in forms</li></ul></div>
          <div><b>Your activity might still be visible to</b><ul><li>Websites you visit</li><li>Your organization</li><li>Your internet service provider</li></ul></div>
        </div>
      </main>
    );
  }
  return (
    <main className={`ntp ${wall.src ? 'has-wall' : ''}`} style={wall.src ? { '--wall': `url(${wall.src})` } : undefined}>
      {wall.src && moving && <WallMotion id={wall.id} />}
      <div className="ntp-hero">
        <VMark size={84} paper shadow />
        <h1 className="display ntp-h">{greet()}{name && name !== 'Guest' ? `, ${name}` : ''}.</h1>
      </div>
      <form className="ntp-search" onSubmit={e => { e.preventDefault(); const u = resolve(q, engine); if (u) B.navigate(tab.id, u, { raw: true }); }}>
        <Icon name="search" size={19} />
        <input value={q} onChange={e => setQ(e.target.value)} placeholder={`Search ${SEARCH[engine]?.name || 'Google'} or type a URL`} aria-label="Search or type a URL" spellCheck={false} autoComplete="off" />
      </form>
      <ul className="ntp-tiles">
        {list.map(t => (
          <li key={t.host}>
            <a href={t.url} className="tile" onClick={e => { e.preventDefault(); (isMac ? e.metaKey : e.ctrlKey) ? B.newTab(t.url, { active: false, focusOmni: false }) : B.navigate(tab.id, t.url, { raw: true }); }}
              onContextMenu={e => { e.preventDefault(); openMenu([{ id: 'tab', label: 'Open in new tab' }, { id: 'remove', label: 'Remove' }], { x: e.clientX, y: e.clientY }, it => (it.id === 'remove' ? hide(t.host) : B.newTab(t.url, { active: false, focusOmni: false }))); }}>
              <span className="tile-ic"><PageIcon url={t.url} size={24} /></span>
              <span className="tile-t">{t.title}</span>
            </a>
          </li>
        ))}
        <li>
          <button type="button" className="tile" onClick={() => { localStorage.removeItem(HIDDEN); bump(n => n + 1); }}>
            <span className="tile-ic"><Icon name="plus" size={22} /></span><span className="tile-t">Restore</span>
          </button>
        </li>
      </ul>
      <div className="ntp-apps">
        {[['files', 'Files', 'vanta://files'], ['terminal', 'Terminal', 'vanta://terminal'], ['editor', 'Text Editor', 'vanta://editor']].map(([app, label, url]) => (
          <button key={app} type="button" className="ntp-app" onClick={() => B.navigate(tab.id, url, { raw: true })}>
            <span className="fx-ic" style={{ '--ic': `url(${appIconSrc(app)})` }}><AppIcon app={app} size={34} /><i /><i /><i /></span>
            <span className="ntp-app-t">{label}</span>
          </button>
        ))}
      </div>
      <button type="button" className={`ntp-custom ${cust ? 'on' : ''}`} aria-expanded={cust} onClick={() => setCust(v => !v)}><Icon name="edit" size={15} />Customize VANTA</button>
      {cust && (
        <div className="ntp-cust" ref={custRef} role="dialog" aria-label="Customize VANTA">
          <header><b>Customize VANTA</b><button type="button" className="icon-btn" aria-label="Close" onClick={() => setCust(false)}><Icon name="x" size={16} /></button></header>
          <h4>Background</h4>
          <WallpaperPicker compact />
          <div className="ntp-cust-row">
            <span>Animate background</span>
            <button type="button" role="switch" aria-checked={!!animate} aria-label="Animate background" className={`switch ${animate ? 'on' : ''}`} onClick={() => B.setting('wallMotion', !animate)}><span /></button>
          </div>
          <button type="button" className="ntp-cust-more" onClick={() => B.navigate(tab.id, 'vanta://settings/appearance', { raw: true })}><Icon name="palette" size={15} />More appearance settings</button>
        </div>
      )}
    </main>
  );
}

/* Extensions */
function Extensions({ tab, query }) {
  const exts = useB(s => s.extensions);
  const [dev, setDev] = useState(() => localStorage.getItem('vanta.devmode') === '1');
  const [q, setQ] = useState('');
  const [detail, setDetail] = useState(query?.get('id') || null);
  useEffect(() => { B.setTitle(tab.id, 'Extensions'); }, [tab.id]);
  useEffect(() => { localStorage.setItem('vanta.devmode', dev ? '1' : '0'); }, [dev]);
  const list = exts.filter(e => e.name.toLowerCase().includes(q.toLowerCase()));
  const d = exts.find(e => e.id === detail);
  return (
    <div className="ip extensions">
      <header className="ip-top">
        <div className="ip-brand"><Icon name="puzzle" size={24} /><h1>Extensions</h1></div>
        <label className="ip-search"><Icon name="search" size={17} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search extensions" aria-label="Search extensions" /></label>
        <label className="devmode">Developer mode
          <button type="button" role="switch" aria-checked={dev} aria-label="Developer mode" className={`switch ${dev ? 'on' : ''}`} onClick={() => setDev(v => !v)}><span /></button>
        </label>
      </header>
      {dev && (
        <div className="dev-bar">
          <button type="button" className="btn-o" onClick={() => B.toast('Loading unpacked extensions is blocked by your organization')}>Load unpacked</button>
          <button type="button" className="btn-o" onClick={() => B.toast('Packing extensions is blocked by your organization')}>Pack extension</button>
          <button type="button" className="btn-o" onClick={() => B.toast('Extensions are up to date')}>Update</button>
        </div>
      )}
      <main className="ip-main solo">
        <div className="managed-bar static"><Icon name="building" size={16} /><span>Your browser is managed by your organization</span></div>
        {d ? (
          <section className="card ext-detail">
            <div className="card-bar"><button type="button" className="icon-btn" aria-label="Back" onClick={() => setDetail(null)}><Icon name="back" size={18} /></button><h3>{d.name}</h3></div>
            <div className="row"><div className="row-t"><span>{d.enabled ? 'On' : 'Off'}</span></div>
              <button type="button" role="switch" aria-checked={d.enabled} aria-label="Enable" className={`switch ${d.enabled ? 'on' : ''}`} disabled={d.managed} onClick={() => B.ext(d.id, { enabled: !d.enabled })}><span /></button></div>
            <div className="row"><div className="row-t"><span>Description</span><small>{d.desc}</small></div></div>
            <div className="row"><div className="row-t"><span>Version</span><small>{d.version}</small></div></div>
            <div className="row"><div className="row-t"><span>Permissions</span><small>{d.perms.join(' · ')}</small></div></div>
            <div className="row"><div className="row-t"><span>Site access</span><small>{d.managed ? 'On all sites. Your organization set this.' : 'On click'}</small></div></div>
            {dev && <div className="row"><div className="row-t"><span>ID</span><small className="mono">{(d.id + 'mnkfbcjhgidealpo').replace(/[^a-p]/g, 'a').slice(0, 32).padEnd(32, 'k')}</small></div></div>}
            {d.managed ? <div className="row"><div className="row-t"><span>Installed by your organization</span><small>You can’t remove or turn off this extension.</small></div><span className="row-lock"><Icon name="lock" size={15} /></span></div>
              : <button type="button" className="row row-link" onClick={() => { B.removeExt(d.id); setDetail(null); }}><div className="row-t"><span>Remove extension</span></div><Icon name="chevron" size={15} /></button>}
          </section>
        ) : (
          <div className="ext-grid">
            {list.map(e => (
              <article key={e.id} className={`card ext ${e.enabled ? '' : 'off'}`}>
                <div className="ext-top">
                  <span className={`ext-ic ${e.managed ? 'managed' : ''}`}>{e.managed ? <VMark size={26} /> : <Icon name="puzzle" size={24} />}</span>
                  <div><b>{e.name}<em>{e.version}</em></b><p>{e.desc}</p>{dev && <small className="mono">ID: {e.id}</small>}</div>
                </div>
                <div className="ext-foot">
                  <button type="button" className="btn-o" onClick={() => setDetail(e.id)}>Details</button>
                  <button type="button" className="btn-o" disabled={e.managed} title={e.managed ? 'Installed by your organization' : undefined} onClick={() => B.dialog('confirm', { title: `Remove “${e.name}”?`, ok: 'Remove', onOk: () => B.removeExt(e.id) })}>Remove</button>
                  {e.managed && <span className="row-lock" title="Installed by your organization"><Icon name="building" size={15} /></span>}
                  <span className="grow" />
                  <button type="button" role="switch" aria-checked={e.enabled} aria-label={`Enable ${e.name}`} className={`switch ${e.enabled ? 'on' : ''}`} disabled={e.managed} onClick={() => B.ext(e.id, { enabled: !e.enabled })}><span /></button>
                </div>
              </article>
            ))}
          </div>
        )}
        <p className="ext-store"><Icon name="shop" size={16} /> The extension store is turned off by your organization.</p>
      </main>
    </div>
  );
}

/* Experiments */
const FLAGS = [
  ['smooth-scrolling', 'Smooth Scrolling', 'Animate smoothly when scrolling page content.', 'Mac, Windows, Linux'],
  ['enable-parallel-downloading', 'Parallel downloading', 'Create multiple threads to download a file in parallel.', 'Mac, Windows, Linux'],
  ['tab-hover-card-images', 'Tab Hover Card Images', 'Shows a preview image in tab hover cards.', 'Mac, Windows, Linux'],
  ['enable-force-dark', 'Auto Dark Mode for Web Contents', 'Automatically render all web contents using a dark theme.', 'Mac, Windows, Linux'],
  ['overlay-scrollbars', 'Overlay Scrollbars', 'Enable the experimental overlay scrollbars implementation.', 'Linux'],
  ['back-forward-cache', 'Back-forward cache', 'Keeps recently visited pages in memory so going back is instant.', 'Mac, Windows, Linux'],
  ['guest-list-visibility', 'Guest List visibility', 'Shows the guest list to the guest. Controlled by your organization.', 'Mac, Windows, Linux', true],
  ['vanta-watch', 'Watcher', 'Lets your organization see this window. Controlled by your organization.', 'Mac, Windows, Linux', true],
];
function Flags({ tab }) {
  const [q, setQ] = useState('');
  const [vals, setVals] = useState(() => JSON.parse(localStorage.getItem('vanta.flags') || '{}'));
  const [dirty, setDirty] = useState(false);
  useEffect(() => { B.setTitle(tab.id, 'Experiments'); }, [tab.id]);
  const set = (k, v) => { const n = { ...vals, [k]: v }; setVals(n); localStorage.setItem('vanta.flags', JSON.stringify(n)); setDirty(true); };
  const list = FLAGS.filter(f => !q || f.slice(0, 3).join(' ').toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="ip flags">
      <header className="ip-top">
        <div className="ip-brand"><Icon name="flask" size={24} /><h1>Experiments</h1></div>
        <label className="ip-search"><Icon name="search" size={17} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search flags" aria-label="Search flags" /></label>
        <button type="button" className="btn-o" onClick={() => { setVals({}); localStorage.removeItem('vanta.flags'); setDirty(true); }}>Reset all</button>
      </header>
      <main className="ip-main solo">
        <div className="flag-warn"><b>WARNING: EXPERIMENTAL FEATURES AHEAD!</b> By enabling these features, you could lose browser data or compromise your security or privacy. Enabled features apply to all users of this browser. <span className="muted">VANTA {VERSION}</span></div>
        {list.map(([k, name, desc, os, locked]) => (
          <div key={k} className="card flag" id={k}>
            <div className="flag-t"><b>{name}</b><p>{desc} – {os}</p><a href={`#${k}`} className="mono" onClick={e => e.preventDefault()}>#{k}</a></div>
            <label className="sel">
              <select value={locked ? 'Enabled' : vals[k] || 'Default'} disabled={locked} aria-label={name} onChange={e => set(k, e.target.value)}>
                <option>Default</option><option>Enabled</option><option>Disabled</option>
              </select>
              <Icon name="chevdown" size={13} />
            </label>
          </div>
        ))}
      </main>
      {dirty && (
        <div className="flag-relaunch"><span>Your changes will take effect the next time you relaunch VANTA.</span><button type="button" className="btn-p" onClick={() => location.reload()}>Relaunch</button></div>
      )}
    </div>
  );
}

/* About Version */
function Version({ tab }) {
  useEffect(() => { B.setTitle(tab.id, 'About Version'); }, [tab.id]);
  const rows = [
    ['VANTA', `${VERSION} (Official Build) (64-bit)`],
    ['Revision', '9f3c1a13e7b0d2c4a6f8e1d3b5c7a9e0f2d4b6c8-refs/branch-heads/0313@{#13}'],
    ['OS', `${isMac ? 'macOS' : 'Linux'} · VANTA OS 24.04 LTS (Nocturne)`],
    ['JavaScript', 'V8 13.1.201.13'],
    ['User Agent', navigator.userAgent],
    ['Command Line', `/opt/vanta/vanta --guest-list --watch --user-data-dir=/home/${userName()}/.config/vanta --flag-switches-begin --flag-switches-end`],
    ['Executable Path', '/opt/vanta/vanta'],
    ['Profile Path', `/home/${userName()}/.config/vanta/Default`],
    ['Installed by', 'Your organization (policy: guest-list)'],
    ['Variations', '13c1f00d-3ca1f00d\n0313d1e0-ffffffff'],
  ];
  return (
    <main className="ip version">
      <div className="ver-top"><VMark size={52} /><h1>VANTA</h1></div>
      <table className="ver-tbl"><tbody>{rows.map(([k, v]) => <tr key={k}><th>{k}</th><td className="mono">{v}</td></tr>)}</tbody></table>
    </main>
  );
}

/* vanta://about — every page there is */
function UrlList({ tab }) {
  useEffect(() => { B.setTitle(tab.id, 'VANTA URLs'); }, [tab.id]);
  return (
    <main className="ip version">
      <h1>List of VANTA URLs</h1>
      <ul className="url-list">
        {Object.keys(PAGES).sort().map(k => (
          <li key={k}><a href={`vanta://${k}`} onClick={e => { e.preventDefault(); B.navigate(tab.id, `vanta://${k}`, { raw: true }); }}>vanta://{k}</a></li>
        ))}
      </ul>
      <h2>Command-line tools</h2>
      <p className="muted">Open Terminal and type <code>help</code>.</p>
    </main>
  );
}

/* Task Manager */
function TaskManager({ tab }) {
  const tabs = useB(s => s.tabs);
  const exts = useB(s => s.extensions);
  const [tick, setTick] = useState(0);
  const [sel, setSel] = useState(null);
  const [ended, setEnded] = useState(() => new Set());
  useEffect(() => { B.setTitle(tab.id, 'Task Manager - VANTA'); }, [tab.id]);
  useEffect(() => { const h = setInterval(() => setTick(t => t + 1), 1500); return () => clearInterval(h); }, []);
  const jitter = (base, i) => Math.max(0, base + Math.sin(tick * 1.7 + i * 3.1) * base * 0.08);
  const rows = [
    { id: 'browser', name: 'Browser', icon: <VMark size={16} />, mem: 212e6, cpu: 1.3, net: 0, pid: 2048, fixed: true },
    { id: 'gpu', name: 'GPU Process', icon: <Icon name="monitor" size={15} />, mem: 141e6, cpu: 0.6, net: 0, pid: 2051, fixed: true },
    { id: 'net', name: 'Utility: Network Service', icon: <Icon name="network" size={15} />, mem: 21e6, cpu: 0.1, net: 13e3, pid: 2053 },
    ...tabs.map((t, i) => ({ id: t.id, name: `Tab: ${cur(t).title}`, icon: <PageIcon url={cur(t).url} size={15} />, mem: 48e6 + i * 9e6, cpu: t.id === getB().active ? 2.4 : 0.1, net: t.loading ? 220e3 : 0, pid: 3100 + i * 7, tab: t.id })),
    ...exts.filter(e => e.enabled).map((e, i) => ({ id: e.id, name: `Extension: ${e.name}`, icon: <Icon name="puzzle" size={15} />, mem: e.managed ? 313e6 : 18e6, cpu: e.managed ? 3.1 : 0, net: e.managed ? 1313 : 0, pid: e.managed ? 1313 : 2200 + i, managed: e.managed })),
  ].filter(r => !ended.has(r.id));
  const s = rows.find(r => r.id === sel);
  const end = () => {
    if (!s) return;
    if (s.managed) { B.toast('Can’t end this process. It belongs to your organization.'); return; }
    if (s.fixed) { B.toast('Ending this process would close VANTA'); return; }
    if (s.tab) B.closeTab(s.tab); else setEnded(n => new Set(n).add(s.id));
    setSel(null);
  };
  return (
    <main className="ip taskman">
      <table className="tm"><thead><tr><th>Task</th><th>Memory footprint</th><th>CPU</th><th>Network</th><th>Process ID</th></tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.id} className={sel === r.id ? 'sel' : ''} onClick={() => setSel(r.id)} onDoubleClick={() => r.tab && B.activate(r.tab)}>
              <td><span className="tm-n">{r.icon}{r.name}</span></td>
              <td>{(jitter(r.mem, i) / 1e6).toFixed(1).replace(/\.0$/, '')}K</td>
              <td>{jitter(r.cpu, i).toFixed(1)}</td>
              <td>{r.net ? `${(jitter(r.net, i) / 1e3).toFixed(1)} KB/s` : '0'}</td>
              <td>{r.pid}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <footer className="tm-foot"><span className="muted">{rows.length} processes</span><button type="button" className="btn-p" disabled={!s} onClick={end}>End process</button></footer>
    </main>
  );
}

/* Help */
function Help({ tab, path }) {
  useEffect(() => { B.setTitle(tab.id, 'VANTA Help'); }, [tab.id]);
  const m = isMac ? '⌘' : 'Ctrl+';
  const topics = {
    '': { t: 'VANTA Help', body: (
      <>
        <p>VANTA is a browser with a small computer inside it. Websites open in tabs; so do <b>Files</b>, <b>Terminal</b> and the <b>Text Editor</b>, which work on VANTA’s own disk.</p>
        <h3>Keyboard shortcuts</h3>
        <dl className="keys">
          {[['New tab', `${m}T`], ['Close tab', `${m}W`], ['Reopen closed tab', `${m}Shift+T`], ['Address bar', `${m}L`], ['Find in page', `${m}F`], ['Developer tools', isMac ? '⌘⌥I' : 'Ctrl+Shift+I'], ['Inspect element', isMac ? '⌘⌥C' : 'Ctrl+Shift+C'], ['Files', `${m}${isMac ? '⌥' : 'Alt+'}E`], ['Terminal', 'Ctrl+Alt+T'], ['History', isMac ? '⌘Y' : 'Ctrl+H'], ['Downloads', isMac ? '⌘⌥L' : 'Ctrl+J'], ['Bookmark this page', `${m}D`]]
            .map(([a, k]) => <div key={a}><dt>{a}</dt><dd><kbd>{k}</kbd></dd></div>)}
        </dl>
        <h3>More help</h3>
        <ul className="link-list">
          <li><a href="vanta://help/files" onClick={e => { e.preventDefault(); B.navigate(tab.id, 'vanta://help/files', { raw: true }); }}>Using Files</a></li>
          <li><a href="vanta://help/terminal" onClick={e => { e.preventDefault(); B.navigate(tab.id, 'vanta://help/terminal', { raw: true }); }}>Using Terminal</a></li>
        </ul>
      </>
    ) },
    files: { t: 'Using Files', body: (
      <>
        <p>Files shows VANTA’s disk. Your home folder is <code>/home/{userName()}</code>. You can create, rename, move, star and delete anything there; the rest of the disk is read-only, and a few folders are closed.</p>
        <dl className="keys">{[['New folder', 'Shift+Ctrl+N'], ['Rename', 'F2'], ['Move to Trash', 'Delete'], ['Show hidden files', 'Ctrl+H'], ['Type a location', 'Ctrl+L'], ['Parent folder', 'Alt+Up']].map(([a, k]) => <div key={a}><dt>{a}</dt><dd><kbd>{k}</kbd></dd></div>)}</dl>
      </>
    ) },
    terminal: { t: 'Using Terminal', body: (
      <>
        <p>Terminal runs bash on VANTA’s disk. Pipes, redirects, <code>&amp;&amp;</code>, <code>||</code>, variables, globs and Tab completion all work. Type <code>help</code> for the commands.</p>
        <dl className="keys">{[['Copy', isMac ? '⌘C' : 'Shift+Ctrl+C'], ['Paste', isMac ? '⌘V' : 'Shift+Ctrl+V'], ['New terminal tab', 'Shift+Ctrl+T'], ['Clear screen', 'Ctrl+L'], ['Cancel', 'Ctrl+C'], ['Previous command', 'Up']].map(([a, k]) => <div key={a}><dt>{a}</dt><dd><kbd>{k}</kbd></dd></div>)}</dl>
      </>
    ) },
  };
  const page = topics[path] || topics[''];
  return (
    <main className="ip helpdoc">
      <div className="ver-top"><VMark size={40} /><h1>{page.t}</h1></div>
      <article>{page.body}</article>
    </main>
  );
}

function Welcome({ tab }) {
  useEffect(() => { B.setTitle(tab.id, 'Welcome to VANTA'); }, [tab.id]);
  return (
    <main className="ntp welcome">
      <VMark size={96} paper shadow />
      <h1 className="display ntp-h">You’re on the list.</h1>
      <p className="muted">Everything came across. Your bookmarks, your history, your passwords.</p>
      <button type="button" className="btn-p" onClick={() => B.navigate(tab.id, 'vanta://newtab', { raw: true })}>Start browsing</button>
    </main>
  );
}

function ErrorPage({ tab, url }) {
  useEffect(() => { B.setTitle(tab.id, url.replace('vanta://', '')); }, [tab.id, url]);
  return (
    <main className="errpage">
      <div className="err-mark" aria-hidden="true"><Spot art="offline" size={132} /></div>
      <h1>This site can’t be reached</h1>
      <p>The webpage at <b>{url}</b> might be temporarily down or it may have moved permanently to a new web address.</p>
      <code>ERR_INVALID_URL</code>
      <div className="err-acts"><button type="button" className="btn-p" onClick={() => B.navigate(tab.id, 'vanta://about', { raw: true })}>See all pages</button></div>
    </main>
  );
}

export default function Misc({ page, ...p }) {
  switch (page) {
    case 'newtab': return <NewTabPage {...p} />;
    case 'extensions': return <Extensions {...p} />;
    case 'flags': return <Flags {...p} />;
    case 'version': return <Version {...p} />;
    case 'about': return <UrlList {...p} />;
    case 'task-manager': return <TaskManager {...p} />;
    case 'help': return <Help {...p} />;
    case 'welcome': return <Welcome {...p} />;
    default: return <ErrorPage {...p} />;
  }
}

export { faviconFor, useRef };
