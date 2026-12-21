// Where a file's bytes come from: media that ships with VANTA (src), a real
// download on this computer (real: read through the asset protocol), or the
// file's own text (SVG pictures, data: URLs).
import { convertFileSrc } from '@tauri-apps/api/core';
import { isTauri } from '../lib/native.js';

const BUNDLED = import.meta.glob('../assets/media/*', { eager: true, query: '?url', import: 'default' });
const byName = Object.fromEntries(Object.entries(BUNDLED).map(([k, v]) => [k.split('/').pop(), v]));

const MIME = {
  mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mkv: 'video/x-matroska', mov: 'video/quicktime', ogv: 'video/ogg',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac',
  pdf: 'application/pdf',
};
const ext = s => (s.split('?')[0].split('.').pop() || '').toLowerCase();

// Every place the file can be read from, best first: [{ url, type }].
export function sourcesOf(node) {
  if (!node || node.type !== 'file') return [];
  if (node.src) return node.src.split('|').filter(n => byName[n]).map(n => ({ url: byName[n], type: MIME[ext(n)] || '' }));
  if (node.real) return isTauri ? [{ url: convertFileSrc(node.real), type: MIME[ext(node.real)] || '' }] : [];
  const c = typeof node.content === 'string' ? node.content : '';
  if (c.startsWith('<svg')) return [{ url: `data:image/svg+xml;utf8,${encodeURIComponent(c)}`, type: 'image/svg+xml' }];
  if (c.startsWith('data:')) return [{ url: c, type: c.slice(5, c.indexOf(';')) }];
  return [];
}
export const urlOf = node => sourcesOf(node)[0]?.url || null;
export const posterOf = node => (node?.poster && byName[node.poster]) || null;
// Can VANTA show this file at all? (A size-only placeholder can't be opened.)
export const readable = node => sourcesOf(node).length > 0;
