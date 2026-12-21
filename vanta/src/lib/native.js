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
