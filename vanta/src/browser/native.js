// The browser's calls into Tauri: website webviews, windows, the menu bar.
// Outside Tauri (vite in a normal browser) websites fall back to iframes.
import { invoke } from '@tauri-apps/api/core';
import { listen, emitTo } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { isTauri } from '../lib/native.js';

export const winLabel = isTauri ? getCurrentWindow().label : 'web';
export const webLabel = tid => `${winLabel}--${tid}`;
export const tabOfLabel = label => (label.startsWith(winLabel + '--') ? label.slice(winLabel.length + 2) : null);

const call = (cmd, args) => (isTauri ? invoke(cmd, args).catch(e => console.warn(`[vanta] ${cmd}:`, e)) : Promise.resolve());

export const web = {
  open: (tid, url, r, incognito) => call('web_open', { label: webLabel(tid), url, x: r.x, y: r.y, w: r.w, h: r.h, incognito }),
  navigate: (tid, url) => call('web_navigate', { label: webLabel(tid), url }),
  bounds: (tid, r) => call('web_bounds', { label: webLabel(tid), x: r.x, y: r.y, w: r.w, h: r.h }),
  visible: (tid, show) => call('web_visible', { label: webLabel(tid), show }),
  focus: tid => call('web_focus', { label: webLabel(tid) }),
  close: tid => call('web_close', { label: webLabel(tid) }),
  eval: (tid, js) => call('web_eval', { label: webLabel(tid), js }),
  reload: tid => call('web_reload', { label: webLabel(tid) }),
  zoom: (tid, factor) => call('web_zoom', { label: webLabel(tid), factor }),
  print: tid => call('web_print', { label: webLabel(tid) }),
  inspect: tid => call('web_inspect', { label: webLabel(tid) }),
};

export function onOpenUrl(fn) {
  if (!isTauri) return () => {};
  const p = getCurrentWindow().listen('open-url', e => fn(e.payload));
  return () => p.then(un => un());
}

export function onWebEvent(fn) {
  if (!isTauri) return () => {};
  const p = listen('web', e => {
    const tid = tabOfLabel(e.payload.label);
    if (tid) fn(tid, e.payload);
  });
  return () => p.then(un => un());
}

export function onMenu(fn) {
  if (!isTauri) return () => {};
  const p = getCurrentWindow().listen('menu', e => fn(e.payload));
  return () => p.then(un => un());
}

export function openWindow(incognito = false) {
  if (isTauri) return call('new_window', { incognito });
  const u = new URL(location.href);
  u.search = incognito ? '?stage=browser&incognito' : '?stage=browser';
  window.open(u.toString(), '_blank', 'width=1360,height=860');
}

// The overlay above the websites (Overlay.jsx, overlay_* in lib.rs). VANTA's
// menus draw there while a website is showing. Items travel as plain data; each
// carries its place (p) so a pick finds the original item, handlers and all.
const overlayLabel = `${winLabel}--overlay`;
let ovReady = null;
let ovMenu = null; // { id, items, onPick }
let ovSeq = 0;

function plain(items, path = []) {
  return items.map((it, i) => {
    const p = [...path, i];
    const o = { p };
    for (const k of ['id', 'cmd', 'label', 'icon', 'shortcut', 'checked', 'disabled', 'sep', 'header', 'sub', 'zoom', 'value']) {
      if (it[k] !== undefined && typeof it[k] !== 'function') o[k] = it[k];
    }
    if (it.submenu) o.submenu = plain(it.submenu, p);
    return o;
  });
}
const at = (items, path) => path.reduce((it, i, k) => (k === 0 ? items[i] : it?.submenu?.[i]), null);

export const overlay = {
  // Made once per window, hidden, so the first menu opens without a load.
  prepare() {
    if (!isTauri) return Promise.resolve(false);
    if (ovReady) return ovReady;
    ovReady = new Promise(resolve => {
      let done = false;
      const finish = ok => { if (!done) { done = true; resolve(ok); } };
      listen('ov:reply', e => {
        const m = e.payload;
        if (m.win !== winLabel) return;
        if (m.type === 'ready') finish(true);
        else if (m.type === 'pick' && ovMenu && m.id === ovMenu.id) {
          const item = (m.path && at(ovMenu.items, m.path)) || m.item;
          ovMenu.onPick(item, ovMenu);
        } else if (m.type === 'closed' && ovMenu && m.id === ovMenu.id) {
          const done = ovMenu.onClose;
          ovMenu = null;
          invoke('overlay_hide').catch(() => {}).finally(() => done?.());
        }
      });
      invoke('overlay_prepare').catch(err => { console.warn('[vanta] overlay', err); finish(false); });
      setTimeout(() => finish(false), 8000);
    });
    return ovReady;
  },
  async menu(items, where, onPick, label, onClose) {
    if (!(await overlay.prepare())) return false;
    const id = ++ovSeq;
    ovMenu = { id, items, onPick, onClose };
    const mode = document.documentElement.dataset.mode;
    // Grow the overlay to the window first, so the menu measures the real
    // window when it places itself.
    await invoke('overlay_show');
    await emitTo(overlayLabel, 'ov:cmd', { win: winLabel, type: 'menu', id, items: plain(items), at: where, label, mode });
    return true;
  },
  // The open menu's items changed (the zoom row after + or −).
  update(items) {
    if (!ovMenu) return;
    ovMenu.items = items;
    emitTo(overlayLabel, 'ov:cmd', { win: winLabel, type: 'update', id: ovMenu.id, items: plain(items) });
  },
  close() {
    if (!ovMenu) return;
    emitTo(overlayLabel, 'ov:cmd', { win: winLabel, type: 'close' });
    ovMenu = null;
    invoke('overlay_hide').catch(() => {});
  },
  get open() { return !!ovMenu; },
};

// The system clipboard through the native side, with the web API as fallback.
export const clip = {
  write: text => (isTauri ? invoke('clip_write', { text }) : navigator.clipboard.writeText(text)),
  read: () => (isTauri ? invoke('clip_read') : navigator.clipboard.readText()),
};
