// What a picked menu item does. Ids carry their argument after a colon.
import { B, getB, activeTab, cur } from './store.js';
import { run } from './commands.js';
import { resolve } from './urls.js';
import { openWindow } from './native.js';

const copy = text => navigator.clipboard?.writeText(text).then(() => B.toast('Copied to clipboard'), () => B.toast('Couldn’t copy'));

export function pick(item, ctx = {}) {
  if (!item) return;
  const id = typeof item === 'string' ? item : item.id;
  const cmd = typeof item === 'string' ? null : item.cmd;
  if (cmd && run(cmd)) return;
  if (run(id)) return;
  const [kind, ...rest] = id.split(':');
  const arg = rest.join(':');
  const t = activeTab(getB());
  switch (kind) {
    case 'page': return B.newTab(arg, { focusOmni: false });
    case 'open': return B.navigate(undefined, arg, { raw: true });
    case 'closed': return B.reopenClosed(Number(arg));
    case 'edit': {
      if (arg === 'paste') {
        navigator.clipboard?.readText().then(txt => document.execCommand('insertText', false, txt), () => B.toast('Paste with the keyboard shortcut'));
        return;
      }
      document.execCommand(arg);
      return;
    }
    case 'link': {
      const [how, ...u] = arg.split(':');
      const url = u.join(':');
      if (how === 'tab') return B.newTab(url, { active: false, focusOmni: false });
      if (how === 'window') return openWindow(false);
      if (how === 'incognito') return openWindow(true);
      if (how === 'copy') return copy(url);
      return;
    }
    case 'img': {
      const [how, ...u] = arg.split(':');
      const url = u.join(':');
      return how === 'copy' ? copy(url) : B.newTab(url, { focusOmni: false });
    }
    case 'search': return B.newTab(resolve(arg.startsWith('http') ? `"${arg}"` : arg, getB().settings.searchEngine), { focusOmni: false });
    case 'tab': {
      const tid = ctx.tab || t.id;
      if (arg === 'new-right') return B.newTab(undefined, { after: tid });
      if (arg === 'reload') return B.reload(tid);
      if (arg === 'duplicate') return B.duplicate(tid);
      if (arg === 'pin') return B.pin(tid);
      if (arg === 'mute') return B.mute(tid);
      if (arg === 'close') return B.closeTab(tid);
      if (arg === 'close-others') return B.closeOthers(tid);
      if (arg === 'close-right') return B.closeRight(tid);
      if (arg === 'reopen') return B.reopenClosed();
      return;
    }
    case 'bm': {
      const b = getB().bookmarks.find(x => x.id === arg.split(':').pop());
      const how = arg.split(':')[0];
      if (!b) return;
      if (how === 'open') return B.navigate(undefined, b.url, { raw: true });
      if (how === 'tab') return B.newTab(b.url, { active: false, focusOmni: false });
      if (how === 'edit') return B.bubble('bookmark', `[data-bm="${b.id}"]`, { id: b.id });
      if (how === 'delete') return B.removeBookmark(b.id);
      if (how === 'copy') return copy(b.url);
      return;
    }
    default: break;
  }
  switch (id) {
    case 'profile': return B.bubble('profile', '.key-user');
    case 'copy-link': return copy(cur(t).url);
    case 'qr': return B.bubble('qr', '.omni', { url: cur(t).url });
    case 'cast': return B.toast('No cast devices found on this network');
    case 'shortcut': return B.toast('Shortcuts are created by your system. Use bookmarks in VANTA.');
    case 'name-window': return B.dialog('name-window');
    case 'translate': return B.toast('Translate is not available for this page');
    case 'report': return B.dialog('report');
    case 'zoom-in': return B.zoom(undefined, 1);
    case 'zoom-out': return B.zoom(undefined, -1);
    case 'zoom-reset': return B.zoom(undefined, 0);
    default: return undefined;
  }
}
