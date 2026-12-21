// One app in a window of its own: Files, Terminal, Text Editor, Image Viewer,
// Videos or Document Viewer. The app's header is the title bar: drag it to
// move the window, double-click it to maximise. Links leave for the browser
// (lib/windows.js); a folder or file opens another app window.
import { MotionConfig } from 'motion/react';
import { Suspense, useCallback, useEffect } from 'react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { B, useB, cur, activeTab } from '../browser/store.js';
import { parse } from '../browser/urls.js';
import { Internal } from '../browser/PageHost.jsx';
import { BubbleLayer, DialogLayer, ToastLayer } from '../browser/Bubbles.jsx';
import { MenuLayer } from '../browser/Menu.jsx';
import { Icon } from '../components/Icon.jsx';
import { isTauri, isMac, setTitle, minimize, toggleMaximize, closeWindow } from '../lib/native.js';
import { APP_WINDOW, APP_TITLES, openInBrowser } from '../lib/windows.js';
import { CrashGuard } from '../components/Crash.jsx';

const NOT_DRAG = 'button, a, input, textarea, select, label, [role="button"], [role="tab"], [contenteditable="true"], .aw-nodrag';
const nativeLights = isTauri && isMac;
// Apps that can open an empty window of themselves (⌘N / Ctrl+N).
const FRESH = { files: 'vanta://files', terminal: 'vanta://terminal', editor: 'vanta://editor' };

function WinCtl() {
  return (
    <div className="aw-ctl">
      <button type="button" aria-label="Minimize" onClick={minimize}><Icon name="minimize" size={12} /></button>
      <button type="button" aria-label="Maximize" onClick={toggleMaximize}><Icon name="maximize" size={10} /></button>
      <button type="button" aria-label="Close" onClick={closeWindow}><Icon name="x" size={12} /></button>
    </div>
  );
}

export function AppWindow() {
  const t = useB(s => activeTab(s));
  const menu = useB(s => s.context);
  const theme = useB(s => s.settings.mode);
  const { url, title } = cur(t);
  const p = parse(url);
  const closeMenu = useCallback(() => B.menu(null), []);

  useEffect(() => { document.documentElement.dataset.mode = theme; }, [theme]);
  useEffect(() => { setTitle(title || APP_TITLES[APP_WINDOW] || 'VANTA'); }, [title]);

  useEffect(() => {
    const key = e => {
      const m = isMac ? e.metaKey : e.ctrlKey;
      if (!m || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'w' && !e.shiftKey && APP_WINDOW !== 'terminal') { e.preventDefault(); closeWindow(); }
      else if (k === 'w' && e.shiftKey) { e.preventDefault(); closeWindow(); }
      else if (k === 'n' && FRESH[APP_WINDOW] && !e.shiftKey) { e.preventDefault(); B.newTab(FRESH[APP_WINDOW], { focusOmni: false }); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  // The macOS menu bar sends its commands to the focused window.
  useEffect(() => {
    if (!isTauri) return undefined;
    const un = getCurrentWindow().listen('menu', e => {
      const id = e.payload;
      if (id === 'close-window' || id === 'close-tab') closeWindow();
      else if (id === 'new-window' && FRESH[APP_WINDOW]) B.newTab(FRESH[APP_WINDOW], { focusOmni: false });
      else if (id === 'new-tab' || id === 'new-window') openInBrowser('vanta://newtab');
      else if (id === 'files' || id === 'terminal') B.newTab(`vanta://${id}`, { focusOmni: false });
      else if (id === 'fullscreen') getCurrentWindow().isFullscreen().then(f => getCurrentWindow().setFullscreen(!f));
      else if (['settings', 'history', 'downloads', 'help', 'about', 'extensions'].includes(id)) openInBrowser(`vanta://${id === 'about' ? 'settings/about' : id}`);
    });
    return () => { un.then(f => f()); };
  }, []);

  const onDown = useCallback(e => {
    if (!isTauri || e.button !== 0) return;
    const head = e.target.closest('header');
    if (!head || e.target.closest(NOT_DRAG)) return;
    if (e.detail === 2) toggleMaximize();
    else getCurrentWindow().startDragging().catch(() => {});
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <div className={`appwin aw-${p.page || APP_WINDOW} ${nativeLights ? 'aw-native' : 'aw-drawn'}`} onMouseDown={onDown}>
        <div className={`page on kind-internal pg-${p.page}`}>
          <CrashGuard name={APP_TITLES[p.page] || APP_TITLES[APP_WINDOW]}>
            <Suspense fallback={<div className="page-wait" />}>
              {p.kind === 'internal' ? <Internal key={p.page} tab={t} p={p} active /> : null}
            </Suspense>
          </CrashGuard>
        </div>
        {!nativeLights && <WinCtl />}
        <BubbleLayer />
        <MenuLayer menu={menu} onClose={closeMenu} />
        <DialogLayer />
        <ToastLayer />
      </div>
    </MotionConfig>
  );
}
