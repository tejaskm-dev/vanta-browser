// What a typed address means, and what VANTA calls its own pages.
export const SEARCH = {
  google: { name: 'Google', host: 'google.com', url: 'https://www.google.com/search?q=%s' },
  bing: { name: 'Bing', host: 'bing.com', url: 'https://www.bing.com/search?q=%s' },
  duckduckgo: { name: 'DuckDuckGo', host: 'duckduckgo.com', url: 'https://duckduckgo.com/?q=%s' },
  brave: { name: 'Brave', host: 'search.brave.com', url: 'https://search.brave.com/search?q=%s' },
  ecosia: { name: 'Ecosia', host: 'ecosia.org', url: 'https://www.ecosia.org/search?q=%s' },
  yahoo: { name: 'Yahoo!', host: 'search.yahoo.com', url: 'https://search.yahoo.com/search?p=%s' },
};

// vanta:// pages and their tab titles.
export const PAGES = {
  newtab: 'New Tab',
  settings: 'Settings',
  history: 'History',
  downloads: 'Downloads',
  bookmarks: 'Bookmarks',
  extensions: 'Extensions',
  files: 'Files',
  terminal: 'Terminal',
  path: 'The Path',
  editor: 'Text Editor',
  viewer: 'Image Viewer',
  player: 'Videos',
  papers: 'Document Viewer',
  flags: 'Experiments',
  version: 'About Version',
  about: 'About VANTA',
  'task-manager': 'Task Manager',
  help: 'VANTA Help',
  welcome: 'Welcome to VANTA',
};

const ALIASES = { 'chrome:': 'vanta:', 'edge:': 'vanta:', 'brave:': 'vanta:', 'opera:': 'vanta:', 'about:': 'vanta:' };

export const NEWTAB = 'vanta://newtab';

export function resolve(input, engine = 'google') {
  let s = (input || '').trim();
  if (!s) return null;
  const lower = s.toLowerCase();
  if (lower === 'about:blank') return 'about:blank';
  for (const [a, b] of Object.entries(ALIASES)) {
    if (lower.startsWith(a)) { s = b + s.slice(a.length).replace(/^\/*/, '//'); break; }
  }
  if (/^view-source:/i.test(s)) return 'view-source:' + (resolve(s.slice(12), engine) || '');
  if (/^vanta:\/\//i.test(s)) {
    // Page names are case-blind; file paths after them are not.
    const rest = s.slice(8).replace(/\/+$/, '');
    const cut = rest.search(/[/?]/);
    return 'vanta://' + (cut < 0 ? rest.toLowerCase() : rest.slice(0, cut).toLowerCase() + rest.slice(cut));
  }
  if (/^vanta:/i.test(s)) return 'vanta://' + s.slice(6).replace(/^\/*/, '');
  if (/^(https?|file|data|mailto):/i.test(s)) return s;
  if (/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/.*)?$/i.test(s)) return 'http://' + s;
  if (/^\d{1,3}(\.\d{1,3}){3}(:\d+)?(\/.*)?$/.test(s)) return 'http://' + s;
  if (!/\s/.test(s) && /^[^\s/?#]+\.[a-z]{2,}(:\d+)?([/?#].*)?$/i.test(s)) return 'https://' + s;
  const e = SEARCH[engine] || SEARCH.google;
  return e.url.replace('%s', encodeURIComponent(s));
}

// { kind: 'internal' | 'source' | 'web' | 'blank', page, path, query }
export function parse(url = '') {
  if (!url || url === 'about:blank') return { kind: 'blank', url };
  if (url.startsWith('view-source:')) return { kind: 'source', url, target: url.slice(12) };
  if (url.startsWith('vanta://')) {
    const rest = url.slice(8);
    const [pathPart, query = ''] = rest.split('?');
    const [page, ...path] = pathPart.split('/');
    return { kind: 'internal', url, page: page || 'newtab', path: path.join('/'), query: new URLSearchParams(query) };
  }
  return { kind: 'web', url };
}

export function titleFor(url) {
  const p = parse(url);
  if (p.kind === 'internal') return PAGES[p.page] || p.page;
  if (p.kind === 'source') return url;
  if (p.kind === 'blank') return 'about:blank';
  try { return new URL(url).host || url; } catch { return url; }
}

export function hostOf(url) {
  try { return new URL(url).host; } catch { return ''; }
}

// How the address bar shows a URL: the host stands out, the scheme steps back.
export function display(url) {
  const p = parse(url);
  if (p.kind === 'internal') return { scheme: 'vanta://', host: url.slice(8), rest: '' };
  if (p.kind === 'web') {
    try {
      const u = new URL(url);
      const host = u.host.replace(/^www\./, '');
      const rest = (u.pathname === '/' ? '' : u.pathname) + u.search + u.hash;
      return { scheme: u.protocol === 'https:' ? '' : u.protocol + '//', host, rest, secure: u.protocol === 'https:' };
    } catch { /* fall through */ }
  }
  return { scheme: '', host: url, rest: '' };
}

export function isSearch(url) {
  return Object.values(SEARCH).some(e => url.startsWith(e.url.split('%s')[0]));
}

export function searchTerms(url) {
  for (const e of Object.values(SEARCH)) {
    const [pre] = e.url.split('%s');
    if (url.startsWith(pre)) {
      const q = url.slice(pre.length).split('&')[0];
      try { return decodeURIComponent(q.replace(/\+/g, ' ')); } catch { return q; }
    }
  }
  return null;
}

// Straight from the site, the way browsers do it: no third-party lookup.
export const faviconFor = url => {
  try { const u = new URL(url); return /^https?:$/.test(u.protocol) ? `${u.origin}/favicon.ico` : null; } catch { return null; }
};
