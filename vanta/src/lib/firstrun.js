// The invitation is played once. When the browser first opens, VANTA remembers
// it and later launches go straight to the browser. "Start over" (Settings →
// Reset settings) wipes everything VANTA keeps here and plays it all again.
import { isTauri } from './native.js';

const DONE = 'vanta.setup';

export function setupDone() {
  try { return localStorage.getItem(DONE) === 'done'; } catch { return false; }
}

export function markSetupDone() {
  try { localStorage.setItem(DONE, 'done'); } catch { /* storage off: plays again next time */ }
}

export async function startOver() {
  // Other VANTA windows hold their own copy of everything and would save it back.
  if (isTauri) {
    try {
      const { getAllWebviewWindows, getCurrentWebviewWindow } = await import('@tauri-apps/api/webviewWindow');
      const me = getCurrentWebviewWindow().label;
      await Promise.all((await getAllWebviewWindows()).filter(w => w.label !== me).map(w => w.destroy()));
    } catch (err) { console.warn('[vanta] start over', err); }
  }
  const keys = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith('vanta.')) keys.push(k);
  }
  keys.forEach(k => localStorage.removeItem(k));
  sessionStorage.clear();
  // Saves wait a few hundred milliseconds; none may land before the reload.
  const write = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) {
    if (!String(k).startsWith('vanta.')) write.call(this, k, v);
  };
  location.replace(location.pathname);
}
