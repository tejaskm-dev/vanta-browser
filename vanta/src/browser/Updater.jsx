// Updates. The main window checks the latest GitHub release a few seconds
// after the browser opens and every few hours after that. A new version asks
// Update now (download, install, restart) or Remind me later (asks again at
// the next check or launch). Signed: the updater rejects anything not signed
// with VANTA's key (public half in src-tauri/tauri.conf.json).
import { useEffect } from 'react';
import { B, getB } from './store.js';
import { isTauri } from '../lib/native.js';

const FIRST = 6e3;
const EVERY = 4 * 36e5;
export const RELEASES = 'https://github.com/tejaskm-dev/vanta-browser/releases/latest';

let checking = null;

// → { update } when one is out, { update: null } when up to date, { error } when the check failed.
export function checkForUpdate() {
  if (!isTauri) return Promise.resolve({ update: null });
  if (!checking) {
    checking = import('@tauri-apps/plugin-updater')
      .then(({ check }) => check({ timeout: 20000 }))
      .then(update => ({ update }), error => { console.warn('[vanta] update check', error); return { error }; })
      .finally(() => { checking = null; });
  }
  return checking;
}

export function offerUpdate(update) {
  if (getB().dialog?.kind === 'update') return;
  B.dialog('update', { update });
}

async function isMainWindow() {
  try {
    const { getCurrentWebviewWindow } = await import('@tauri-apps/api/webviewWindow');
    return getCurrentWebviewWindow().label === 'main';
  } catch { return false; }
}

// Mounted once in the browser. Checks quietly: no toast when up to date or offline.
export function Updater() {
  useEffect(() => {
    if (!isTauri) return;
    let dead = false, timer = 0;
    const run = async () => {
      const { update } = await checkForUpdate();
      if (dead) return;
      // Don't cover a dialog the user is in; ask a minute later.
      if (update && getB().dialog && getB().dialog.kind !== 'update') { timer = setTimeout(run, 6e4); return; }
      if (update) offerUpdate(update);
      timer = setTimeout(run, EVERY);
    };
    isMainWindow().then(main => { if (main && !dead) timer = setTimeout(run, FIRST); });
    return () => { dead = true; clearTimeout(timer); };
  }, []);
  return null;
}

// Download with progress, install, restart. On Windows the installer closes
// VANTA itself; on Ubuntu (.deb) the system asks for your password first.
export async function installUpdate(update, onProgress) {
  let total = 0, got = 0;
  await update.downloadAndInstall(ev => {
    if (ev.event === 'Started') { total = ev.data.contentLength || 0; onProgress({ phase: 'download', got, total }); }
    else if (ev.event === 'Progress') { got += ev.data.chunkLength; onProgress({ phase: 'download', got, total }); }
    else if (ev.event === 'Finished') onProgress({ phase: 'install', got, total });
  });
  onProgress({ phase: 'restart', got, total });
  const { relaunch } = await import('@tauri-apps/plugin-process');
  await relaunch();
}
