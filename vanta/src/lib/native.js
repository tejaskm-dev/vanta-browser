// The thin layer between VANTA's web interface and its Tauri window.
// In a plain browser (vite dev) every call quietly does the web equivalent.
import { getCurrentWindow } from '@tauri-apps/api/window';

export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
export const isMac = /Mac/i.test(navigator.userAgent);
export const mod = isMac ? '⌘' : 'Ctrl+';

const win = () => (isTauri ? getCurrentWindow() : null);

export function setTitle(s) {
  document.title = s;
  win()?.setTitle(s).catch(() => {});
}
export const minimize = () => win()?.minimize();
export const toggleMaximize = () => win()?.toggleMaximize();
export const closeWindow = () => win()?.close();

export async function toggleFullscreen() {
  const w = win();
  if (!w) {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.();
    return;
  }
  w.setFullscreen(!(await w.isFullscreen()));
}

// macOS hides the window buttons in full screen. Say so on <html>, so the tab
// strip and app window headers stop keeping room for them.
export function watchFullscreen() {
  const w = win();
  if (!w || !isMac) return;
  const check = () => w.isFullscreen().then(f => document.documentElement.classList.toggle('fullscreen', f)).catch(() => {});
  check();
  w.onResized(check).catch(() => {});
}
