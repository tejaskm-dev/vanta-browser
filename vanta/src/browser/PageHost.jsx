// What sits under the toolbar: every tab's page, kept alive while you look
// elsewhere. VANTA's own pages are React; websites get a native webview each
// (an iframe outside Tauri).
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from '../components/Icon.jsx';
import { Spot } from '../components/Spot.jsx';
import { isTauri } from '../lib/native.js';
import { B, useB, cur, getB, INCOGNITO } from './store.js';
import { parse, hostOf } from './urls.js';
import { web, clip } from './native.js';
import { openMenu, PageIcon } from './BrowserChrome.jsx';
import { pageMenu } from './menus.js';
import { pick } from './actions.js';

const Files = lazy(() => import('../apps/files/Files.jsx').then(m => ({ default: m.Files })));
const Editor = lazy(() => import('../apps/editor/Editor.jsx').then(m => ({ default: m.Editor })));
const Viewer = lazy(() => import('../apps/editor/Editor.jsx').then(m => ({ default: m.Viewer })));
const Player = lazy(() => import('../apps/viewers/Player.jsx').then(m => ({ default: m.Player })));
const Papers = lazy(() => import('../apps/viewers/Papers.jsx').then(m => ({ default: m.Papers })));
const Terminal = lazy(() => import('../apps/terminal/Terminal.jsx').then(m => ({ default: m.Terminal })));
const PathApp = lazy(() => import('../apps/path/PathApp.jsx').then(m => ({ default: m.PathApp })));
const Settings = lazy(() => import('../pages/browser/Settings.jsx').then(m => ({ default: m.Settings })));
const History = lazy(() => import('../pages/browser/Lists.jsx').then(m => ({ default: m.History })));
const Downloads = lazy(() => import('../pages/browser/Lists.jsx').then(m => ({ default: m.Downloads })));
const Bookmarks = lazy(() => import('../pages/browser/Lists.jsx').then(m => ({ default: m.Bookmarks })));
const Misc = lazy(() => import('../pages/browser/Misc.jsx'));

const MISC = ['newtab', 'extensions', 'flags', 'version', 'about', 'task-manager', 'help', 'welcome'];

export function Internal({ tab, p, active }) {
  const props = { tab, url: p.url, path: p.path, query: p.query, active };
  switch (p.page) {
    case 'files': return <Files {...props} />;
    case 'editor': return <Editor key={p.url} {...props} />;
    case 'viewer': return <Viewer {...props} />;
    case 'terminal': return <Terminal {...props} />;
    case 'path': return <PathApp key={p.url} {...props} />;
    case 'player': return <Player key={p.url} {...props} />;
    case 'papers': return <Papers key={p.url} {...props} />;
    case 'settings': return <Settings {...props} />;
    case 'history': return <History {...props} />;
    case 'downloads': return <Downloads {...props} />;
    case 'bookmarks': return <Bookmarks {...props} />;
    default: return <MiscPage page={MISC.includes(p.page) ? p.page : 'error'} {...props} />;
  }
}

function MiscPage({ page, ...props }) {
  return <Misc page={page} {...props} />;
}

// A website. In Tauri the page is a native webview laid over this box.
function WebPage({ tab, url, active, covered }) {
  const box = useRef(null);
  const made = useRef(false);
  const shown = active && !covered;
  const zoom = tab.zoom;
  const n = tab.load.n;

  useLayoutEffect(() => {
    if (!isTauri) return undefined;
    const rect = () => {
      const r = box.current.getBoundingClientRect();
      return { x: r.left, y: r.top, w: Math.max(1, r.width), h: Math.max(1, r.height) };
    };
    if (!made.current) {
      made.current = true;
      B.setLoading(tab.id, true);
      web.open(tab.id, url, rect(), INCOGNITO).then(() => web.visible(tab.id, getB().active === tab.id));
    }
    const ro = new ResizeObserver(() => web.bounds(tab.id, rect()));
    ro.observe(box.current);
    const onResize = () => web.bounds(tab.id, rect());
    window.addEventListener('resize', onResize);
    return () => { ro.disconnect(); window.removeEventListener('resize', onResize); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Navigations VANTA starts (typed, back, forward). The webview reports its own.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (isTauri) { B.setLoading(tab.id, true); web.navigate(tab.id, url); }
  }, [n]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!isTauri) return;
    web.visible(tab.id, shown);
    if (shown) {
      const r = box.current.getBoundingClientRect();
      web.bounds(tab.id, { x: r.left, y: r.top, w: r.width, h: r.height });
    }
  }, [shown, tab.id]);
  useEffect(() => { if (isTauri) web.zoom(tab.id, zoom); }, [zoom, tab.id]);
  useEffect(() => () => { if (isTauri) web.close(tab.id); }, [tab.id]);

  if (isTauri) {
    return (
      <div className="webbox" ref={box}>
        {covered && active && (
          <div className="web-hold" aria-hidden="true">
            <PageIcon url={url} size={28} />
            <span>{cur(tab).title || hostOf(url)}</span>
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="webbox" ref={box}>
      <iframe key={`${tab.nonce}:${n}`} src={url} title={cur(tab).title || url} className="webframe"
        style={zoom !== 1 ? { width: `${100 / zoom}%`, height: `${100 / zoom}%`, transform: `scale(${zoom})`, transformOrigin: '0 0' } : undefined}
        sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals allow-downloads"
        referrerPolicy="strict-origin-when-cross-origin"
        onLoad={() => B.setLoading(tab.id, false)} />
      <p className="web-note">Websites open in VANTA’s own window. In this preview, sites that refuse to be framed stay blank.</p>
    </div>
  );
}

function Source({ tab, target }) {
  const [text, setText] = useState(null);
  useEffect(() => {
    let live = true;
    const p = parse(target);
    if (p.kind === 'internal') {
      setText(`<!-- ${target} -->\n<!doctype html>\n<html lang="en" dir="ltr">\n<head>\n  <meta charset="utf-8">\n  <title>${cur(tab).title}</title>\n  <link rel="stylesheet" href="vanta://resources/css/vanta.css">\n  <script type="module" src="vanta://resources/js/${p.page}.js"></script>\n</head>\n<body>\n  <vanta-app page="${p.page}"></vanta-app>\n  <!-- managed by your organization -->\n</body>\n</html>\n`);
      return undefined;
    }
    fetch(target).then(r => r.text()).then(t => live && setText(t), () => live && setText(null));
    return () => { live = false; };
  }, [target, tab]);
  useEffect(() => { B.setTitle(tab.id, `view-source:${target}`); }, [target, tab.id]);
  if (text == null) {
    return (
      <div className="vs vs-empty">
        <p>VANTA can’t show the source of {hostOf(target) || target} here.</p>
        <p className="muted">Sites only share their source with the page itself. Open the page, then use Inspect.</p>
      </div>
    );
  }
  const lines = text.split('\n');
  return (
    <div className="vs">
      <label className="vs-wrap"><input type="checkbox" onChange={e => e.currentTarget.closest('.vs').classList.toggle('wrap', e.currentTarget.checked)} /> Line wrap</label>
      <table><tbody>
        {lines.map((l, i) => (
          <tr key={i}><td className="vs-n">{i + 1}</td><td className="vs-l">{highlight(l)}</td></tr>
        ))}
      </tbody></table>
    </div>
  );
}

function highlight(line) {
  const out = [];
  const re = /(<!--.*?-->)|(<\/?[a-zA-Z][\w-]*)|("[^"]*")|(\/?>)/g;
  let last = 0, m, k = 0;
  while ((m = re.exec(line))) {
    if (m.index > last) out.push(line.slice(last, m.index));
    const cls = m[1] ? 'vs-c' : m[2] ? 'vs-t' : m[3] ? 'vs-v' : 'vs-t';
    out.push(<span key={k++} className={cls}>{m[0]}</span>);
    last = m.index + m[0].length;
  }
  out.push(line.slice(last));
  return out;
}

function Blank() { return <div className="blank-page" />; }

function Page({ tab, active, covered }) {
  const { url } = cur(tab);
  const p = parse(url);
  useEffect(() => { if (p.kind !== 'web' && tab.loading) B.setLoading(tab.id, false); }, [p.kind, tab.loading, tab.id]);
  const zoomStyle = p.kind !== 'web' && tab.zoom !== 1 ? { zoom: tab.zoom } : undefined;

  const onContext = e => {
    if (e.defaultPrevented || p.kind === 'web') return;
    e.preventDefault();
    const a = e.target.closest('a[href]');
    const img = e.target.closest('img');
    const editable = e.target.closest('input, textarea, [contenteditable="true"]');
    const text = window.getSelection()?.toString().trim();
    openMenu(pageMenu({ link: a?.href, image: img?.src?.startsWith('data:') ? null : img?.src, editable: !!editable, text }), { x: e.clientX, y: e.clientY }, pick, 'Page');
  };

  let body;
  if (p.kind === 'internal') body = <Internal key={p.page} tab={tab} p={p} active={active} />;
  else if (p.kind === 'source') body = <Source tab={tab} target={p.target} />;
  else if (p.kind === 'web') body = <WebPage tab={tab} url={url} active={active} covered={covered} />;
  else body = <Blank />;

  return (
    <div className={`page ${active ? 'on' : ''} kind-${p.kind} pg-${p.page || p.kind}`} data-tab={tab.id} style={zoomStyle}
      onContextMenu={onContext} aria-hidden={!active}>
      <Suspense fallback={<div className="page-wait" />}>{body}</Suspense>
    </div>
  );
}

export function PageHost({ covered }) {
  const tabs = useB(s => s.tabs);
  const active = useB(s => s.active);
  return (
    <div className="pages">
      {tabs.map(t => <Page key={t.id} tab={t} active={t.id === active} covered={covered} />)}
    </div>
  );
}

export function SadTab({ onReload }) {
  return (
    <div className="sad"><Spot art="crashed" size={160} /><h2>Aw, snap!</h2><p>Something went wrong while displaying this page.</p><button type="button" className="btn" onClick={onReload}>Reload</button></div>
  );
}

// A right-click inside a website (reported by the page script in lib.rs). The
// menu is VANTA's page menu, drawn in the overlay at the point clicked; editing
// runs in the page, and copy and paste go through the system clipboard.
export function webContextMenu(tid, json) {
  let m;
  try { m = JSON.parse(json); } catch { return; }
  const s = getB();
  const t = s.tabs.find(x => x.id === tid);
  if (!t || s.active !== tid) return;
  const box = document.querySelector(`.page[data-tab="${tid}"] .webbox`);
  if (!box) return;
  const r = box.getBoundingClientRect();
  const z = t.zoom || 1;
  const at = { x: r.left + m.x * z, y: r.top + m.y * z };
  const image = m.image && !m.image.startsWith('data:') ? m.image : null;
  const items = pageMenu({ link: m.link, image, editable: m.editable, text: m.text });
  openMenu(items, at, item => webPick(item, tid, m), 'Page', { onClose: () => web.focus(tid) });
}

function webPick(item, tid, m) {
  const id = item.id || '';
  const run = js => { web.focus(tid); web.eval(tid, js); };
  const copied = p => p.then(() => B.toast('Copied to clipboard'), () => B.toast('Couldn’t copy'));
  if (id === 'edit:copy') return m.text ? copied(clip.write(m.text)) : run("document.execCommand('copy')");
  if (id === 'edit:cut') {
    if (!m.text) return run("document.execCommand('cut')");
    return clip.write(m.text).then(() => run("document.execCommand('delete')"));
  }
  if (id === 'edit:paste') {
    return clip.read().then(txt => { if (txt) run(`document.execCommand('insertText', false, ${JSON.stringify(txt)})`); }, () => B.toast('Couldn’t read the clipboard'));
  }
  if (id.startsWith('edit:')) return run(`document.execCommand(${JSON.stringify(id.slice(5))})`);
  if (id.startsWith('link:copy:') || id.startsWith('img:copy:')) return copied(clip.write(id.split(':').slice(2).join(':')));
  return pick(item);
}
