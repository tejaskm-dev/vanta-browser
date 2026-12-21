// VANTA's apps live in windows of their own, as on a desktop. Opening a folder
// or file from anywhere launches the app for it; a link opened from an app
// goes back to a browser window. Outside Tauri (the vite preview) everything
// stays in tabs, so nothing here runs.
import { invoke } from '@tauri-apps/api/core';
import { isTauri } from './native.js';

const q = new URLSearchParams(location.search);

// This window's app (files, terminal, …) when it is an app window; null in a browser window.
export const APP_WINDOW = q.get('stage') === 'app' ? q.get('app') || 'files' : null;

export const APP_TITLES = {
  files: 'Files', terminal: 'Terminal', editor: 'Text Editor', viewer: 'Image Viewer', player: 'Videos', papers: 'Document Viewer',
};

export function appOf(url) {
  if (typeof url !== 'string' || !url.startsWith('vanta://')) return null;
  const page = url.slice(8).split(/[/?]/)[0];
  return page in APP_TITLES ? page : null;
}

export function launch(url) {
  const app = appOf(url);
  if (!app) return Promise.resolve();
  const query = new URLSearchParams({ app, url }).toString();
  return invoke('open_app', { kind: app, query, title: APP_TITLES[app] }).catch(e => console.warn('[vanta] open app', e));
}

export function openInBrowser(url) {
  return invoke('open_in_browser', { url }).catch(e => console.warn('[vanta] open in browser', e));
}

// Where a URL should open, given the window asking. `fresh` is a new tab or
// window; otherwise it's the same view moving on (Files going into a folder).
// → true when it was sent elsewhere and the caller should do nothing more.
export function routeOut(url, fresh) {
  if (!isTauri) return false;
  const app = appOf(url);
  if (APP_WINDOW) {
    if (app === APP_WINDOW && !fresh) return false;
    if (app) launch(url);
    else openInBrowser(url);
    return true;
  }
  if (app) { launch(url); return true; }
  return false;
}
