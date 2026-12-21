// The browser's state, one store per window: tabs, history, bookmarks,
// downloads, settings, and which bubble is open. Components subscribe with
// useB(selector); everything changes through the B actions below.
import { useSyncExternalStore } from 'react';
import { resolve, parse, titleFor, NEWTAB } from './urls.js';
import { importedHistory, defaultBookmarks, seedDownloads, defaultExtensions } from './seed.js';
import { APP_WINDOW, routeOut, appOf } from '../lib/windows.js';

const q = new URLSearchParams(location.search);
export const INCOGNITO = q.has('incognito');
const KEY = 'vanta.b.';

const load = (k, d) => {
  if (INCOGNITO && k !== 'settings' && k !== 'bookmarks') return typeof d === 'function' ? d() : d;
  try {
    const raw = localStorage.getItem(KEY + k);
    if (raw != null) return JSON.parse(raw);
  } catch { /* fresh start */ }
  return typeof d === 'function' ? d() : d;
};

export const DEFAULTS = {
  // Appearance
  theme: 'vanta', mode: 'dark', showHome: false, homePage: NEWTAB, bookmarksBar: true, tabPreviews: true,
  fontSize: 'medium', pageZoom: 100, sidePanel: 'right', motion: 'full', wallpaper: 'crimson', wallMotion: true, avatar: 'auto',
  // Search, startup, downloads
  searchEngine: 'google', suggestions: true, startup: 'newtab', startupPages: [], downloadsAsk: false,
  downloadsPath: '~/Downloads', downloadBubble: true,
  // Privacy and security
  cookies: 'block-incognito', safeBrowsing: 'standard', doNotTrack: false, preload: 'standard', secureDns: true,
  httpsFirst: false, adTopics: true, siteAds: true, adMeasurement: true, warnPasswords: true,
  // Autofill
  offerPasswords: true, autoSignIn: true, paymentMethods: true, addresses: true,
  // Performance, system, accessibility, languages
  memorySaver: true, memorySaverMode: 'balanced', energySaver: false, tabAlerts: true, hwAccel: true, backgroundApps: false,
  liveCaption: false, focusHighlight: false, caretBrowsing: false, imageDescriptions: false,
  languages: ['English (United States)', 'English'], spellcheck: true, translate: true,
  // Developer
  devtoolsDock: 'bottom', devtoolsTheme: 'dark', jsEnabled: true,
  sitePerms: {
    location: 'ask', camera: 'ask', microphone: 'ask', motion: 'allow', notifications: 'ask', javascript: 'allow',
    images: 'allow', popups: 'block', ads: 'block', sync: 'allow', downloads: 'ask', handlers: 'ask', midi: 'ask',
    usb: 'ask', serial: 'ask', clipboard: 'ask', payments: 'allow', sound: 'allow', insecure: 'block', windowMgmt: 'ask', fonts: 'ask',
  },
};

let uid = 0;
const id = p => `${p}${Date.now().toString(36)}${(uid++).toString(36)}`;
const now = () => Date.now();

function mkTab(url = NEWTAB, extra = {}) {
  return {
    id: id('t'), stack: [{ url, title: titleFor(url) }], index: 0, loading: false, favicon: null,
    zoom: 1, pinned: false, muted: false, nonce: 0, load: { url, n: 0 }, ...extra,
  };
}

function startTabs(settings) {
  // An app window (Files, Terminal…) and a window opened for a link show just that page.
  if (APP_WINDOW || q.has('url')) {
    const t = mkTab(q.get('url') || `vanta://${APP_WINDOW}`);
    return { tabs: [t], active: t.id };
  }
  const saved = load('session', null);
  if (settings.startup === 'continue' && saved?.tabs?.length) {
    const tabs = saved.tabs.map(t => mkTab(t.url, { pinned: t.pinned }));
    return { tabs, active: tabs[Math.min(saved.active || 0, tabs.length - 1)].id };
  }
  const urls = settings.startup === 'pages' && settings.startupPages.length ? settings.startupPages : [q.get('url') || NEWTAB];
  const tabs = urls.map(u => mkTab(u));
  return { tabs, active: tabs[0].id };
}

const settings0 = { ...DEFAULTS, ...load('settings', {}), sitePerms: { ...DEFAULTS.sitePerms, ...(load('settings', {}).sitePerms || {}) } };

let state = {
  ...startTabs(settings0),
  closed: [],
  history: load('history', importedHistory),
  bookmarks: load('bookmarks', defaultBookmarks),
  downloads: load('downloads', seedDownloads),
  extensions: load('extensions', defaultExtensions),
  settings: settings0,
  bubble: null,          // the open popover: { kind, anchor, data }
  context: null,         // the open menu: { at, items, onPick, label }
  dialog: null,          // a modal: { kind, data }
  find: { open: false, query: '', index: 0, count: 0, n: 0 },
  devtools: { open: false, panel: 'elements', size: 340, picking: false, selected: null },
  focusOmni: 0,
  omniOpen: false,
  toast: null,
};

const subs = new Set();
const PERSIST = ['history', 'bookmarks', 'downloads', 'settings', 'extensions'];
let saveTimer = null;
function persist() {
  // App windows read the browser's data but never write it back.
  if (APP_WINDOW) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      for (const k of PERSIST) {
        if (INCOGNITO && (k === 'history' || k === 'downloads')) continue;
        localStorage.setItem(KEY + k, JSON.stringify(state[k]));
      }
      if (!INCOGNITO) {
        localStorage.setItem(KEY + 'session', JSON.stringify({
          tabs: state.tabs.map(t => ({ url: cur(t).url, pinned: t.pinned })),
          active: state.tabs.findIndex(t => t.id === state.active),
        }));
      }
    } catch { /* storage full: keep running */ }
  }, 300);
}

export const getB = () => state;
function set(fn) {
  const next = fn(state);
  if (!next || next === state) return;
  state = next;
  persist();
  subs.forEach(f => f());
}
const subscribe = f => { subs.add(f); return () => subs.delete(f); };
export const useB = sel => useSyncExternalStore(subscribe, () => sel(state));

// Helpers
export const cur = t => t.stack[t.index];
export const activeTab = (s = state) => s.tabs.find(t => t.id === s.active) || s.tabs[0];
const patchTab = (s, tid, fn) => ({ ...s, tabs: s.tabs.map(t => (t.id === tid ? fn(t) : t)) });
const sameUrl = (a, b) => (a || '').replace(/\/$/, '') === (b || '').replace(/\/$/, '');

function remember(s, url, title) {
  if (INCOGNITO) return s;
  const p = parse(url);
  if (p.kind !== 'web') return s;
  const last = s.history[0];
  if (last && sameUrl(last.url, url) && now() - last.time < 30e3) return s;
  return { ...s, history: [{ id: id('h'), url, title: title || titleFor(url), time: now() }, ...s.history].slice(0, 5000) };
}

// A finished website download also appears in VANTA's own ~/Downloads, so Files
// lists it and opens it in VANTA's viewers. Small text files are copied in.
const TEXT_EXT = /\.(txt|md|log|csv|json|js|jsx|ts|py|rs|c|css|html?|sh|xml|ya?ml|toml|ini)$/i;
async function shelve(url, realPath, size) {
  const [fs, { convertFileSrc }] = await Promise.all([import('../os/fs.js'), import('@tauri-apps/api/core')]);
  const name = realPath.split(/[\\/]/).pop();
  let text = null;
  if (TEXT_EXT.test(name) && (size ?? 0) < 1048576) {
    try { text = await (await fetch(convertFileSrc(realPath))).text(); } catch { /* keep it as a real file */ }
  }
  try {
    const at = fs.addDownload(name, realPath, size, text);
    const shown = fs.pretty(at);
    set(s => ({ ...s, downloads: s.downloads.map(d => (d.url === url && d.real && !d.shelved ? { ...d, name: fs.basename(at), path: shown, shelved: true } : d)) }));
  } catch (e) { console.warn('[vanta] download not shelved', e); }
}

export const B = {
  // Tabs
  newTab(url = NEWTAB, { active = true, after = state.active, focusOmni = url === NEWTAB } = {}) {
    if (routeOut(url, true)) return null;
    const t = mkTab(url);
    set(s => {
      const i = s.tabs.findIndex(x => x.id === after);
      const tabs = [...s.tabs];
      tabs.splice(i < 0 ? tabs.length : i + 1, 0, t);
      return { ...s, tabs, active: active ? t.id : s.active, focusOmni: focusOmni ? s.focusOmni + 1 : s.focusOmni };
    });
    return t.id;
  },
  open(url, how = 'current') {
    if (how === 'tab') return B.newTab(url, { focusOmni: false });
    if (how === 'background') return B.newTab(url, { active: false, focusOmni: false });
    if (how === 'window') return B.newWindow();
    return B.navigate(state.active, url, { raw: true });
  },
  closeTab(tid = state.active) {
    set(s => {
      const i = s.tabs.findIndex(t => t.id === tid);
      if (i < 0) return s;
      const t = s.tabs[i];
      const tabs = s.tabs.filter(x => x.id !== tid);
      const closed = [{ stack: t.stack, index: t.index, at: i }, ...s.closed].slice(0, 25);
      if (!tabs.length && APP_WINDOW) {
        import('../lib/native.js').then(m => m.closeWindow());
        return s;
      }
      if (!tabs.length) {
        const fresh = mkTab(NEWTAB);
        return { ...s, tabs: [fresh], active: fresh.id, closed };
      }
      const active = s.active === tid ? tabs[Math.min(i, tabs.length - 1)].id : s.active;
      return { ...s, tabs, active, closed };
    });
  },
  closeOthers(tid) { state.tabs.filter(t => t.id !== tid && !t.pinned).forEach(t => B.closeTab(t.id)); },
  closeRight(tid) {
    const i = state.tabs.findIndex(t => t.id === tid);
    state.tabs.slice(i + 1).forEach(t => B.closeTab(t.id));
  },
  reopenClosed(at = 0) {
    const c = state.closed[at];
    if (!c) return;
    const t = { ...mkTab(c.stack[c.index].url), stack: c.stack, index: c.index };
    set(s => {
      const tabs = [...s.tabs];
      tabs.splice(Math.min(c.at, tabs.length), 0, t);
      return { ...s, tabs, active: t.id, closed: s.closed.filter((_, i) => i !== at) };
    });
  },
  activate(tid) { set(s => (s.active === tid ? s : { ...s, active: tid, find: { ...s.find, open: false } })); },
  activateIndex(n) {
    const t = n === 9 ? state.tabs[state.tabs.length - 1] : state.tabs[n - 1];
    if (t) B.activate(t.id);
  },
  cycle(dir) {
    const i = state.tabs.findIndex(t => t.id === state.active);
    const t = state.tabs[(i + dir + state.tabs.length) % state.tabs.length];
    B.activate(t.id);
  },
  move(tid, to) {
    set(s => {
      const tabs = [...s.tabs];
      const i = tabs.findIndex(t => t.id === tid);
      const [t] = tabs.splice(i, 1);
      tabs.splice(Math.max(0, Math.min(to, tabs.length)), 0, t);
      return { ...s, tabs };
    });
  },
  duplicate(tid = state.active) {
    const t = state.tabs.find(x => x.id === tid);
    const nt = B.newTab(cur(t).url, { after: tid, focusOmni: false });
    set(s => patchTab(s, nt, x => ({ ...x, stack: t.stack, index: t.index })));
  },
  pin(tid = state.active) {
    set(s => {
      const tabs = s.tabs.map(t => (t.id === tid ? { ...t, pinned: !t.pinned } : t));
      return { ...s, tabs: [...tabs.filter(t => t.pinned), ...tabs.filter(t => !t.pinned)] };
    });
  },
  mute(tid = state.active) { set(s => patchTab(s, tid, t => ({ ...t, muted: !t.muted }))); },

  // Navigation
  navigate(tid = state.active, input, { raw = false } = {}) {
    const url = raw ? input : resolve(input, state.settings.searchEngine);
    if (!url) return;
    // An app already open in this tab (a restored Files tab) keeps moving inside it.
    const here = state.tabs.find(t => t.id === tid);
    const same = here && appOf(cur(here).url) && appOf(cur(here).url) === appOf(url);
    if (!same && routeOut(url, false)) return;
    set(s => {
      const next = patchTab(s, tid, t => {
        const stack = [...t.stack.slice(0, t.index + 1), { url, title: titleFor(url) }];
        return { ...t, stack, index: stack.length - 1, favicon: null, load: { url, n: t.load.n + 1 } };
      });
      return { ...remember(next, url), find: { ...next.find, open: false } };
    });
  },
  // Rewrites the current entry without adding history (Files moving between folders, redirects).
  replace(tid, url, title) {
    set(s => patchTab(s, tid, t => {
      const stack = [...t.stack];
      stack[t.index] = { url, title: title || titleFor(url) };
      return { ...t, stack };
    }));
  },
  go(tid = state.active, delta) {
    set(s => patchTab(s, tid, t => {
      const index = Math.max(0, Math.min(t.stack.length - 1, t.index + delta));
      if (index === t.index) return t;
      return { ...t, index, favicon: null, load: { url: t.stack[index].url, n: t.load.n + 1 } };
    }));
  },
  back(tid) { B.go(tid, -1); },
  forward(tid) { B.go(tid, 1); },
  reload(tid = state.active) { set(s => patchTab(s, tid, t => ({ ...t, nonce: t.nonce + 1 }))); },
  home(tid) { B.navigate(tid, state.settings.homePage, { raw: true }); },

  // Events reported by a website's webview.
  web(tid, ev) {
    set(s => {
      const t = s.tabs.find(x => x.id === tid);
      if (!t) return s;
      const here = cur(t);
      if (ev.kind === 'start') {
        if (sameUrl(ev.url, here.url)) return patchTab(s, tid, x => ({ ...x, loading: true }));
        // A second start before the first finished is a redirect: rewrite, don't stack.
        const entry = { url: ev.url, title: titleFor(ev.url) };
        const stack = t.loading
          ? t.stack.map((e, i) => (i === t.index ? entry : e))
          : [...t.stack.slice(0, t.index + 1), entry];
        const index = t.loading ? t.index : stack.length - 1;
        return remember(patchTab(s, tid, x => ({ ...x, stack, index, loading: true })), ev.url);
      }
      if (ev.kind === 'finish') {
        return patchTab(s, tid, x => {
          const stack = sameUrl(ev.url, here.url) ? x.stack : x.stack.map((e, i) => (i === x.index ? { ...e, url: ev.url } : e));
          return { ...x, stack, loading: false };
        });
      }
      if (ev.kind === 'title' && ev.title) {
        const next = patchTab(s, tid, x => ({ ...x, stack: x.stack.map((e, i) => (i === x.index ? { ...e, title: ev.title } : e)) }));
        return { ...next, history: next.history.map((h, i) => (i === 0 && sameUrl(h.url, here.url) ? { ...h, title: ev.title } : h)) };
      }
      return s;
    });
    if (ev.kind === 'newwin' && ev.url) B.newTab(ev.url, { after: tid, focusOmni: false });
    if (ev.kind === 'download' && ev.url) B.download({ url: ev.url, real: true, name: ev.title ? ev.title.split(/[\\/]/).pop() : undefined });
    if (ev.kind === 'downloaded' && ev.url) {
      const size = ev.size ?? undefined;
      set(s => ({ ...s, downloads: s.downloads.map(d => (d.url === ev.url && d.state === 'in_progress' ? { ...d, state: ev.ok ? 'complete' : 'failed', size: size ?? d.size, received: size ?? d.size } : d)) }));
      if (ev.ok && ev.title) shelve(ev.url, ev.title, size);
    }
  },
  setTitle(tid, title) {
    set(s => patchTab(s, tid, t => (cur(t).title === title ? t : { ...t, stack: t.stack.map((e, i) => (i === t.index ? { ...e, title } : e)) })));
  },
  setFavicon(tid, favicon) { set(s => patchTab(s, tid, t => (t.favicon === favicon ? t : { ...t, favicon }))); },
  setLoading(tid, loading) { set(s => patchTab(s, tid, t => (t.loading === loading ? t : { ...t, loading }))); },
  zoom(tid = state.active, step) {
    const Z = [0.25, 0.33, 0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5];
    set(s => patchTab(s, tid, t => {
      if (step === 0) return { ...t, zoom: 1 };
      const i = Z.findIndex(z => z >= t.zoom - 1e-3);
      return { ...t, zoom: Z[Math.max(0, Math.min(Z.length - 1, i + step))] };
    }));
  },

  // History
  deleteHistory(ids) { const k = new Set(ids); set(s => ({ ...s, history: s.history.filter(h => !k.has(h.id)) })); },
  clearData({ since = 0, history = true, downloads = false } = {}) {
    set(s => ({
      ...s,
      history: history ? s.history.filter(h => h.time < since) : s.history,
      downloads: downloads ? s.downloads.filter(d => d.time < since) : s.downloads,
    }));
  },

  // Bookmarks
  bookmarkFor: url => state.bookmarks.find(b => b.type === 'url' && sameUrl(b.url, url)),
  addBookmark({ title, url, parent = 'bar' }) {
    const b = { id: id('b'), type: 'url', title, url, parent, added: now() };
    set(s => ({ ...s, bookmarks: [...s.bookmarks, b] }));
    return b;
  },
  addFolder(title = 'New folder', parent = 'bar') {
    const f = { id: id('f'), type: 'folder', title, parent, added: now() };
    set(s => ({ ...s, bookmarks: [...s.bookmarks, f] }));
    return f;
  },
  updateBookmark(bid, patch) { set(s => ({ ...s, bookmarks: s.bookmarks.map(b => (b.id === bid ? { ...b, ...patch } : b)) })); },
  removeBookmark(bid) {
    const gone = new Set([bid]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const b of state.bookmarks) if (gone.has(b.parent) && !gone.has(b.id)) { gone.add(b.id); grew = true; }
    }
    set(s => ({ ...s, bookmarks: s.bookmarks.filter(b => !gone.has(b.id)) }));
  },
  toggleBookmark(tid = state.active) {
    const t = state.tabs.find(x => x.id === tid);
    const { url, title } = cur(t);
    const have = B.bookmarkFor(url);
    if (have) { B.removeBookmark(have.id); return null; }
    return B.addBookmark({ title, url });
  },

  // Downloads. Website downloads are real (the system saves them); VANTA's
  // own are written into the virtual disk by whoever calls this.
  download({ url, name, size, real = false, content }) {
    const base = name || decodeURIComponent((url.split('?')[0].split('/').pop() || 'download')) || 'download';
    const d = {
      id: id('d'), name: base, url, size: size ?? (content ? content.length : 0), received: 0,
      state: 'in_progress', time: now(), path: `${state.settings.downloadsPath}/${base}`, real,
    };
    set(s => ({ ...s, downloads: [d, ...s.downloads] }));
    if (!real) {
      let got = 0;
      const step = () => {
        got = Math.min(d.size, got + Math.max(1, d.size / 12));
        set(s => ({ ...s, downloads: s.downloads.map(x => (x.id === d.id ? { ...x, received: got, state: got >= d.size ? 'complete' : 'in_progress' } : x)) }));
        if (got < d.size) setTimeout(step, 90);
      };
      setTimeout(step, 120);
    }
    if (state.settings.downloadBubble) B.bubble('downloads');
    return d;
  },
  removeDownload(did) { set(s => ({ ...s, downloads: s.downloads.filter(d => d.id !== did) })); },
  clearDownloads() { set(s => ({ ...s, downloads: s.downloads.filter(d => d.state === 'in_progress') })); },

  // Extensions
  ext(eid, patch) { set(s => ({ ...s, extensions: s.extensions.map(e => (e.id === eid && (!e.managed || !('enabled' in patch)) ? { ...e, ...patch } : e)) })); },
  removeExt(eid) { set(s => ({ ...s, extensions: s.extensions.filter(e => e.id !== eid || e.managed) })); },

  // Settings
  setting(k, v) { set(s => ({ ...s, settings: { ...s.settings, [k]: v } })); },
  sitePerm(k, v) { set(s => ({ ...s, settings: { ...s.settings, sitePerms: { ...s.settings.sitePerms, [k]: v } } })); },
  resetSettings() { set(s => ({ ...s, settings: { ...DEFAULTS } })); },

  // Interface state
  bubble(kind, anchor = null, data = null) { set(s => ({ ...s, bubble: kind ? { kind, anchor, data } : null, context: null })); },
  closeBubble() { set(s => (s.bubble || s.context ? { ...s, bubble: null, context: null } : s)); },
  // menu: { at: { x, y, alignRight? }, items, onPick, label }
  menu(m) { set(s => ({ ...s, context: m, bubble: null })); },
  dialog(kind, data = null) { set(s => ({ ...s, dialog: kind ? { kind, data } : null })); },
  find(patch) { set(s => ({ ...s, find: { ...s.find, ...patch } })); },
  devtools(patch) {
    set(s => {
      const d = typeof patch === 'function' ? patch(s.devtools) : patch;
      return { ...s, devtools: { ...s.devtools, ...d } };
    });
  },
  focusOmni() { set(s => ({ ...s, focusOmni: s.focusOmni + 1 })); },
  omniOpen(open) { set(s => (s.omniOpen === open ? s : { ...s, omniOpen: open })); },
  toast(text) { set(s => ({ ...s, toast: { text, n: (s.toast?.n || 0) + 1 } })); },
  newWindow(incognito = false) {
    import('./native.js').then(m => m.openWindow(incognito));
  },
};

if (import.meta.env.DEV) window.B = B;
