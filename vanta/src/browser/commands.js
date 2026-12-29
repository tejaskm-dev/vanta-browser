// Every browser action has one id. Keyboard shortcuts, the ⋮ menu, the macOS
// menu bar and context menus all run the same command.
import { B, getB, activeTab, cur, INCOGNITO } from './store.js';
import { parse, NEWTAB } from './urls.js';
import { web } from './native.js';
import { isMac, isTauri, toggleFullscreen, closeWindow } from '../lib/native.js';

const tab = () => activeTab(getB());
const isWeb = () => parse(cur(tab()).url).kind === 'web';
const webInspector = () => {
  if (!isTauri || !isWeb()) return false;
  web.inspect(tab().id);
  return true;
};
const openPage = (url, newTab = true) => {
  const existing = getB().tabs.find(t => cur(t).url.split('?')[0] === url.split('?')[0] && url !== NEWTAB);
  if (existing && newTab) return B.activate(existing.id);
  return newTab ? B.newTab(url, { focusOmni: false }) : B.navigate(undefined, url, { raw: true });
};

export const COMMANDS = {
  'new-tab': () => B.newTab(NEWTAB),
  'new-window': () => B.newWindow(false),
  'new-incognito': () => B.newWindow(true),
  'reopen-tab': () => B.reopenClosed(),
  'open-location': () => B.focusOmni(),
  'close-tab': () => B.closeTab(),
  'close-window': () => (isTauri ? closeWindow() : window.close()),
  'save-page': () => {
    const t = tab();
    const { url, title } = cur(t);
    const name = `${(title || 'page').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60)}.html`;
    B.download({ url, name, size: 18000 + Math.round(Math.random() * 9000), content: document.querySelector('.page.on')?.outerHTML || '' });
  },
  print: () => (isWeb() ? web.print(tab().id) : window.print()),
  files: () => openPage('vanta://files'),
  terminal: () => B.newTab('vanta://terminal', { focusOmni: false }),
  path: () => openPage('vanta://path'),
  find: () => B.find({ open: true, n: getB().find.n + 1 }),
  'find-next': () => B.find({ open: true, step: 1, n: getB().find.n + 1 }),
  'find-prev': () => B.find({ open: true, step: -1, n: getB().find.n + 1 }),
  'view-source': () => {
    const { url } = cur(tab());
    if (!url.startsWith('view-source:')) B.newTab('view-source:' + url, { focusOmni: false });
  },
  // On a website these open the system Web Inspector on the page itself, as
  // they did before VANTA had its own menus; VANTA's DevTools inspects VANTA's
  // own pages, which a website's inspector cannot see.
  devtools: () => (webInspector() || B.devtools(d => ({ open: !d.open, picking: false }))),
  inspect: () => (webInspector() || B.devtools(d => ({ open: true, panel: 'elements', picking: !d.picking }))),
  console: () => (webInspector() || B.devtools(d => ({ open: !(d.open && d.panel === 'console'), panel: 'console' }))),
  'bookmarks-bar': () => B.setting('bookmarksBar', !getB().settings.bookmarksBar),
  stop: () => { const t = tab(); if (t.loading) { web.eval(t.id, 'window.stop()'); B.setLoading(t.id, false); } },
  reload: () => { const t = tab(); if (isWeb()) web.reload(t.id); B.reload(t.id); },
  'hard-reload': () => COMMANDS.reload(),
  fullscreen: () => toggleFullscreen(),
  'zoom-in': () => B.zoom(undefined, 1),
  'zoom-out': () => B.zoom(undefined, -1),
  'zoom-reset': () => B.zoom(undefined, 0),
  home: () => B.home(),
  back: () => B.back(),
  forward: () => B.forward(),
  history: () => openPage('vanta://history'),
  'bookmark-manager': () => openPage('vanta://bookmarks'),
  bookmark: () => {
    const t = tab();
    const have = B.bookmarkFor(cur(t).url) || B.addBookmark({ title: cur(t).title, url: cur(t).url });
    B.bubble('bookmark', '.key-star', { id: have.id, fresh: true });
  },
  'bookmark-all': () => {
    const f = B.addFolder(`Saved tabs ${new Date().toLocaleDateString()}`, 'other');
    getB().tabs.forEach(t => B.addBookmark({ title: cur(t).title, url: cur(t).url, parent: f.id }));
    B.toast(`Saved ${getB().tabs.length} tabs to “${f.title}”`);
  },
  'next-tab': () => B.cycle(1),
  'prev-tab': () => B.cycle(-1),
  'duplicate-tab': () => B.duplicate(),
  'pin-tab': () => B.pin(),
  'mute-tab': () => B.mute(),
  downloads: () => openPage('vanta://downloads'),
  'task-manager': () => openPage('vanta://task-manager'),
  help: () => openPage('vanta://help'),
  about: () => openPage('vanta://settings/help'),
  settings: () => openPage('vanta://settings'),
  extensions: () => openPage('vanta://extensions'),
  passwords: () => openPage('vanta://settings/passwords'),
  'clear-data': () => { openPage('vanta://settings/privacy'); B.dialog('clear-data'); },
  'tab-search': () => B.bubble('tab-search', '.tab-search'),
  quit: () => (isTauri ? closeWindow() : null),
};
for (let i = 1; i <= 9; i++) COMMANDS[`tab-${i}`] = () => B.activateIndex(i);

export function run(id) {
  const f = COMMANDS[id];
  if (!f) return false;
  f();
  return true;
}

// Shortcut table: [mac, other] per command. m = ⌘ on Mac, Ctrl elsewhere.
const KEYS = [
  ['new-tab', 'm+t'], ['new-window', 'm+n'], ['new-incognito', 'm+shift+n'], ['reopen-tab', 'm+shift+t'],
  ['open-location', 'm+l'], ['open-location', 'alt+d', 'nonmac'], ['open-location', 'f6'],
  ['close-tab', 'm+w'], ['close-tab', 'ctrl+f4', 'nonmac'], ['close-window', 'm+shift+w'],
  ['save-page', 'm+s'], ['print', 'm+p'], ['find', 'm+f'], ['find-next', 'm+g'], ['find-prev', 'm+shift+g'],
  ['find-next', 'f3', 'nonmac'], ['find-prev', 'shift+f3', 'nonmac'],
  ['view-source', 'm+alt+u', 'mac'], ['view-source', 'ctrl+u', 'nonmac'],
  ['devtools', 'm+alt+i', 'mac'], ['devtools', 'ctrl+shift+i', 'nonmac'], ['devtools', 'f12'],
  ['inspect', 'm+alt+c', 'mac'], ['inspect', 'ctrl+shift+c', 'nonmac'],
  ['console', 'm+alt+j', 'mac'], ['console', 'ctrl+shift+j', 'nonmac'],
  ['bookmarks-bar', 'm+shift+b'], ['reload', 'm+r'], ['reload', 'f5'], ['hard-reload', 'm+shift+r'], ['hard-reload', 'ctrl+f5', 'nonmac'],
  ['fullscreen', 'ctrl+meta+f', 'mac'], ['fullscreen', 'f11', 'nonmac'],
  ['zoom-in', 'm+='], ['zoom-in', 'm+shift+='], ['zoom-out', 'm+-'], ['zoom-reset', 'm+0'],
  ['home', 'm+shift+h', 'mac'], ['home', 'alt+home', 'nonmac'],
  ['back', 'm+[', 'mac'], ['forward', 'm+]', 'mac'], ['back', 'alt+arrowleft', 'nonmac'], ['forward', 'alt+arrowright', 'nonmac'],
  ['history', 'm+y', 'mac'], ['history', 'ctrl+h', 'nonmac'],
  ['bookmark-manager', 'm+alt+b', 'mac'], ['bookmark-manager', 'ctrl+shift+o', 'nonmac'],
  ['bookmark', 'm+d'], ['bookmark-all', 'm+shift+d'],
  ['next-tab', 'ctrl+tab'], ['prev-tab', 'ctrl+shift+tab'], ['next-tab', 'm+alt+arrowright', 'mac'], ['prev-tab', 'm+alt+arrowleft', 'mac'],
  ['next-tab', 'ctrl+pagedown'], ['prev-tab', 'ctrl+pageup'], ['next-tab', 'm+shift+]', 'mac'], ['prev-tab', 'm+shift+[', 'mac'],
  ['downloads', 'm+alt+l', 'mac'], ['downloads', 'ctrl+j', 'nonmac'], ['task-manager', 'shift+escape', 'nonmac'],
  ['settings', 'm+,', 'mac'], ['clear-data', 'm+shift+backspace'], ['clear-data', 'ctrl+shift+delete', 'nonmac'],
  ['terminal', 'ctrl+alt+t'], ['files', 'm+alt+e'], ['tab-search', 'm+shift+a'],
  ...Array.from({ length: 9 }, (_, i) => [`tab-${i + 1}`, `m+${i + 1}`]),
];

export function shortcutFor(cmd) {
  const k = KEYS.find(([c, , os]) => c === cmd && (!os || os === (isMac ? 'mac' : 'nonmac')));
  if (!k) return '';
  return k[1].split('+').map(p => {
    if (p === 'm') return isMac ? '⌘' : 'Ctrl';
    if (isMac) return { shift: '⇧', alt: '⌥', ctrl: '⌃', meta: '⌘', arrowleft: '←', arrowright: '→', backspace: '⌫', escape: 'Esc', '=': '+' }[p] ?? p.toUpperCase();
    return { shift: 'Shift', alt: 'Alt', ctrl: 'Ctrl', arrowleft: 'Left', arrowright: 'Right', backspace: 'Backspace', escape: 'Esc', '=': '+', pagedown: 'PgDn', pageup: 'PgUp' }[p] ?? (p.length === 1 ? p.toUpperCase() : p[0].toUpperCase() + p.slice(1));
  }).join(isMac ? '' : '+');
}

function combo(e) {
  const parts = [];
  const m = isMac ? e.metaKey : e.ctrlKey;
  if (m) parts.push('m');
  if (isMac && e.ctrlKey) parts.push('ctrl');
  if (!isMac && e.metaKey) parts.push('meta');
  if (e.altKey) parts.push('alt');
  if (e.shiftKey) parts.push('shift');
  let key = e.code?.startsWith('Digit') ? e.code.slice(5) : e.code === 'Equal' ? '=' : e.code === 'Minus' ? '-' :
    e.code === 'BracketLeft' ? '[' : e.code === 'BracketRight' ? ']' : e.code === 'Comma' ? ',' : e.code?.startsWith('Key') ? e.code.slice(3).toLowerCase() : e.key.toLowerCase();
  if (key === ' ') key = 'space';
  parts.push(key);
  return parts;
}

const TABLE = (() => {
  const t = new Map();
  for (const [cmd, keys, os] of KEYS) {
    if (os && os !== (isMac ? 'mac' : 'nonmac')) continue;
    const ps = keys.split('+').map(p => (p === 'meta' && isMac) || (p === 'ctrl' && !isMac) ? 'm' : p);
    const key = ps.pop();
    const mods = ['m', 'ctrl', 'meta', 'alt', 'shift'].filter(x => ps.includes(x));
    t.set([...mods, key].join('+'), cmd);
  }
  return t;
})();

export function handleKey(e) {
  if (e.defaultPrevented) return;
  const id = TABLE.get(combo(e).join('+'));
  if (!id) return;
  // Inside text, leave text editing alone unless the shortcut is browser-level.
  const typing = e.target.closest?.('input, textarea, [contenteditable="true"]');
  if (typing && ['back', 'forward'].includes(id)) return;
  if (id === 'stop' && !tab().loading) return;
  e.preventDefault();
  run(id);
}

export { INCOGNITO };
