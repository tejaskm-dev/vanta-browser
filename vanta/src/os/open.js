// Opening a file from anywhere (Files, Terminal, Downloads) picks the right app.
import { B } from '../browser/store.js';
import { typeOf } from '../icons/FileIcon.jsx';
import { stat, normalize } from './fs.js';

export const TEXTY = ['text', 'markdown', 'log', 'code', 'html', 'json', 'script', 'sheet', 'key', 'unknown'];

export function appFor(path) {
  let n = null;
  try { n = stat(path); } catch { /* missing */ }
  if (!n) return null;
  if (n.type === 'dir') return 'files';
  if (/\.(mzl\.json|mzl)$/i.test(path)) return 'path';
  const type = typeOf(path.split('/').pop());
  if (type === 'image') return 'viewer';
  if (type === 'video' || type === 'audio') return 'player';
  if (type === 'pdf') return 'papers';
  if (n.binary) return null;
  if (TEXTY.includes(type)) return 'editor';
  return null;
}

export function openPath(path, { cwd, newTab = true } = {}) {
  const p = normalize(path, cwd);
  const app = appFor(p);
  if (!app) return { ok: false, path: p };
  const url = `vanta://${app}${p}`;
  if (newTab) B.newTab(url, { focusOmni: false });
  else B.navigate(undefined, url, { raw: true });
  return { ok: true, path: p, app };
}

export const TYPE_NAME = {
  text: 'Plain text document', markdown: 'Markdown document', log: 'Log file', pdf: 'PDF document', image: 'Image',
  audio: 'Audio', video: 'Video', archive: 'Archive', code: 'Source code', html: 'HTML document', json: 'JSON document',
  script: 'Shell script', package: 'Software package', font: 'Font', sheet: 'Spreadsheet', key: 'Key', unknown: 'Document',
};
