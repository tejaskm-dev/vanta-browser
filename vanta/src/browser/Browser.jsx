// The working browser: one window's tabs, toolbar, pages, DevTools and the
// layers that float over them.
import { MotionConfig } from 'motion/react';
import { lazy, Suspense, useCallback, useEffect } from 'react';
import { setTitle } from '../lib/native.js';
import { B, useB, cur, activeTab, INCOGNITO } from './store.js';
import { parse } from './urls.js';
import { onMenu, onWebEvent, onOpenUrl, overlay } from './native.js';
import { handleKey, run } from './commands.js';
import { pick } from './actions.js';
import { Tabs, Toolbar, BookmarksBar, FindBar } from './BrowserChrome.jsx';
import { BubbleLayer, DialogLayer, ToastLayer } from './Bubbles.jsx';
import { Updater } from './Updater.jsx';
import { MenuLayer } from './Menu.jsx';
import { PageHost, webContextMenu } from './PageHost.jsx';

const DevTools = lazy(() => import('../devtools/DevTools.jsx'));

export function Browser() {
  const bar = useB(s => s.settings.bookmarksBar);
  const t = useB(s => activeTab(s));
  const menu = useB(s => s.context);
  const covered = useB(s => !!(s.bubble || s.dialog || s.context || s.omniOpen));
  const dt = useB(s => s.devtools);
  const dock = useB(s => s.settings.devtoolsDock);
  const theme = useB(s => s.settings.mode);
  const { url, title } = cur(t);
  const kind = parse(url).kind;
  const onNewTab = url === 'vanta://newtab';

  useEffect(() => {
    const k = e => handleKey(e);
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  useEffect(() => onMenu(id => { if (!run(id)) pick({ id }); }), []);
  useEffect(() => onWebEvent((tid, ev) => (ev.kind === 'ctx' ? webContextMenu(tid, ev.title) : B.web(tid, ev))), []);
  useEffect(() => { overlay.prepare(); }, []);
  // Links opened from Files, Terminal and the other app windows arrive here.
  useEffect(() => onOpenUrl(u => B.newTab(u, { focusOmni: false })), []);
  useEffect(() => { setTitle(`${(title || 'New Tab').replace(/ - VANTA$/, '')} - VANTA${INCOGNITO ? ' (Incognito)' : ''}`); }, [title]);
  useEffect(() => { document.documentElement.dataset.mode = theme; }, [theme]);

  const closeMenu = useCallback(() => B.menu(null), []);
  const devtools = dt.open && (
    <Suspense fallback={null}>
      <DevTools dock={dock} />
    </Suspense>
  );

  return (
    <MotionConfig reducedMotion="user">
    <div className={`browser ${INCOGNITO ? 'incog' : ''} ${dt.open ? `dt-${dock}` : ''}`}>
      <Tabs />
      <Toolbar />
      {(bar || onNewTab) && <BookmarksBar />}
      <div className="content">
        <div className="stage-b">
          <PageHost covered={covered} />
          <FindBar docked={kind === 'web'} />
        </div>
        {devtools}
      </div>
      <BubbleLayer />
      <MenuLayer menu={menu} onClose={closeMenu} />
      <DialogLayer />
      <Updater />
      <ToastLayer />
    </div>
    </MotionConfig>
  );
}
