// Menu contents. Items: { id, label, cmd?, shortcut?, icon?, submenu?, checked?, disabled?, sep?, header?, zoom? }
import { B, getB, activeTab, cur, INCOGNITO } from './store.js';
import { shortcutFor } from './commands.js';
import { parse } from './urls.js';
import { isMac } from '../lib/native.js';

const c = (cmd, label, icon, extra = {}) => ({ id: cmd, cmd, label, icon, shortcut: shortcutFor(cmd), ...extra });
const SEP = { sep: true };

export function mainMenu() {
  const s = getB();
  const t = activeTab(s);
  const closed = s.closed.slice(0, 8).map((x, i) => ({ id: `closed:${i}`, label: x.stack[x.index].title || x.stack[x.index].url, icon: 'globe' }));
  const marks = s.bookmarks.filter(b => b.parent === 'bar' && b.type === 'url').slice(0, 12)
    .map(b => ({ id: `open:${b.url}`, label: b.title, icon: 'globe' }));
  return [
    { id: 'profile', label: INCOGNITO ? 'Incognito' : (localStorage.getItem('vanta.name') || 'Guest'), header: true, icon: 'user', sub: INCOGNITO ? 'Browsing privately' : 'VANTA profile' },
    SEP,
    c('new-tab', 'New tab', 'plus'),
    c('new-window', 'New window', 'window'),
    c('new-incognito', 'New Incognito window', 'incognito'),
    SEP,
    { id: 'pw', label: 'Passwords and autofill', icon: 'key', submenu: [
      { id: 'page:vanta://settings/passwords', label: 'VANTA Password Manager', icon: 'key' },
      { id: 'page:vanta://settings/payments', label: 'Payment methods', icon: 'card' },
      { id: 'page:vanta://settings/addresses', label: 'Addresses and more', icon: 'pin' },
    ] },
    { id: 'hist', label: 'History', icon: 'history', submenu: [
      c('history', 'History', 'history'),
      c('clear-data', 'Delete browsing data…', 'trash'),
      SEP,
      { id: 'closed-h', label: 'Recently closed', header: true },
      ...(closed.length ? closed : [{ id: 'none', label: 'No tabs closed yet', disabled: true }]),
    ] },
    c('downloads', 'Downloads', 'download'),
    { id: 'bm', label: 'Bookmarks and lists', icon: 'star', submenu: [
      c('bookmark', B.bookmarkFor(cur(t).url) ? 'Edit bookmark…' : 'Bookmark this tab…', 'star'),
      c('bookmark-all', 'Bookmark all tabs…', 'bookmarks'),
      c('bookmarks-bar', 'Show bookmarks bar', null, { checked: s.settings.bookmarksBar }),
      c('bookmark-manager', 'Bookmark manager', 'bookmarks'),
      { id: 'page:vanta://settings/import', label: 'Import bookmarks and settings…', icon: 'import' },
      SEP,
      ...marks,
    ] },
    { id: 'ext', label: 'Extensions', icon: 'puzzle', submenu: [
      c('extensions', 'Manage Extensions', 'puzzle'),
      { id: 'page:vanta://extensions/gallery', label: 'Visit the VANTA Extensions Gallery', icon: 'shop' },
    ] },
    c('clear-data', 'Delete browsing data…', 'trash'),
    SEP,
    { id: 'zoom', zoom: true, label: 'Zoom', value: t.zoom },
    SEP,
    c('print', 'Print…', 'print'),
    { id: 'translate', label: 'Translate…', icon: 'translate', disabled: parse(cur(t).url).kind !== 'web' },
    { id: 'fe', label: 'Find and edit', icon: 'search', submenu: [
      c('find', 'Find…', 'search'),
      { id: 'edit:cut', label: 'Cut', shortcut: isMac ? '⌘X' : 'Ctrl+X' },
      { id: 'edit:copy', label: 'Copy', shortcut: isMac ? '⌘C' : 'Ctrl+C' },
      { id: 'edit:paste', label: 'Paste', shortcut: isMac ? '⌘V' : 'Ctrl+V' },
    ] },
    { id: 'share', label: 'Cast, save, and share', icon: 'share', submenu: [
      { id: 'cast', label: 'Cast…', icon: 'cast' },
      c('save-page', 'Save page as…', 'save'),
      { id: 'shortcut', label: 'Create shortcut…', icon: 'link' },
      SEP,
      { id: 'copy-link', label: 'Copy link', icon: 'link' },
    ] },
    { id: 'tools', label: 'More tools', icon: 'tools', submenu: [
      { id: 'name-window', label: 'Name window…' },
      { id: 'page:vanta://settings/performance', label: 'Performance', icon: 'gauge' },
      c('task-manager', 'Task manager', 'gauge'),
      SEP,
      c('files', 'Files', 'folder'),
      c('terminal', 'Terminal', 'terminal'),
      c('path', 'The Path', 'grid'),
      c('view-source', 'View source', 'code'),
      c('devtools', 'Developer tools', 'code'),
    ] },
    SEP,
    { id: 'help-m', label: 'Help', icon: 'help', submenu: [
      c('about', 'About VANTA', 'vmark'),
      { id: 'page:vanta://help/whats-new', label: 'What’s New' },
      c('help', 'Help center', 'help'),
      { id: 'report', label: 'Report an issue…', shortcut: isMac ? '⌥⇧I' : 'Alt+Shift+I' },
    ] },
    c('settings', 'Settings', 'gear'),
    { id: 'quit', cmd: 'quit', label: isMac ? 'Quit VANTA' : 'Exit', icon: 'exit', shortcut: isMac ? '⌘Q' : '' },
  ];
}

export function tabMenu(tid) {
  const s = getB();
  const t = s.tabs.find(x => x.id === tid);
  const i = s.tabs.indexOf(t);
  return [
    { id: 'tab:new-right', label: 'New tab to the right' },
    SEP,
    { id: 'tab:reload', label: 'Reload', shortcut: shortcutFor('reload') },
    { id: 'tab:duplicate', label: 'Duplicate' },
    { id: 'tab:pin', label: t.pinned ? 'Unpin' : 'Pin' },
    { id: 'tab:mute', label: t.muted ? 'Unmute site' : 'Mute site' },
    SEP,
    { id: 'tab:close', label: 'Close', shortcut: shortcutFor('close-tab') },
    { id: 'tab:close-others', label: 'Close other tabs', disabled: s.tabs.length < 2 },
    { id: 'tab:close-right', label: 'Close tabs to the right', disabled: i === s.tabs.length - 1 },
    SEP,
    { id: 'tab:reopen', label: 'Reopen closed tab', shortcut: shortcutFor('reopen-tab'), disabled: !s.closed.length },
  ];
}

export function pageMenu({ link, text, editable, image } = {}) {
  const t = activeTab();
  const items = [];
  if (link) {
    items.push(
      { id: `link:tab:${link}`, label: 'Open link in new tab' },
      { id: `link:window:${link}`, label: 'Open link in new window' },
      { id: `link:incognito:${link}`, label: 'Open link in Incognito window' },
      SEP,
      { id: `link:copy:${link}`, label: 'Copy link address' },
      SEP,
    );
  }
  if (image) items.push({ id: `img:tab:${image}`, label: 'Open image in new tab' }, { id: `img:copy:${image}`, label: 'Copy image address' }, SEP);
  if (editable) {
    items.push(
      { id: 'edit:undo', label: 'Undo', shortcut: isMac ? '⌘Z' : 'Ctrl+Z' }, SEP,
      { id: 'edit:cut', label: 'Cut' }, { id: 'edit:copy', label: 'Copy' }, { id: 'edit:paste', label: 'Paste' },
      { id: 'edit:selectAll', label: 'Select all' }, SEP,
    );
  } else if (text) {
    items.push(
      { id: 'edit:copy', label: 'Copy', shortcut: isMac ? '⌘C' : 'Ctrl+C' },
      { id: `search:${text}`, label: `Search ${getSearchName()} for “${text.length > 24 ? text.slice(0, 24) + '…' : text}”` },
      SEP,
    );
  }
  if (!link && !text && !editable && !image) {
    items.push(
      { id: 'back', cmd: 'back', label: 'Back', shortcut: shortcutFor('back'), disabled: t.index === 0 },
      { id: 'forward', cmd: 'forward', label: 'Forward', shortcut: shortcutFor('forward'), disabled: t.index >= t.stack.length - 1 },
      { id: 'reload', cmd: 'reload', label: 'Reload', shortcut: shortcutFor('reload') },
      SEP,
      { id: 'save-page', cmd: 'save-page', label: 'Save as…', shortcut: shortcutFor('save-page') },
      { id: 'print', cmd: 'print', label: 'Print…', shortcut: shortcutFor('print') },
      { id: 'cast', label: 'Cast…' },
      { id: 'translate', label: 'Translate to English', disabled: true },
      SEP,
      { id: 'view-source', cmd: 'view-source', label: 'View page source', shortcut: shortcutFor('view-source') },
    );
  }
  items.push({ id: 'inspect', cmd: 'inspect', label: 'Inspect' });
  return items;
}

function getSearchName() {
  const e = getB().settings.searchEngine;
  return { google: 'Google', bing: 'Bing', duckduckgo: 'DuckDuckGo', brave: 'Brave', ecosia: 'Ecosia', yahoo: 'Yahoo!' }[e] || 'the web';
}
