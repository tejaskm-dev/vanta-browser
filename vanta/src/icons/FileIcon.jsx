// Full-colour icons for VANTA's file manager: folders with emblems, and paper
// sheets for files. Drawn on a 64 grid; scale with size.
import { useId } from 'react';

const EMBLEM = {
  home: 'M22 35l10-8 10 8v10h-6v-6h-8v6h-6z',
  desktop: 'M20 30h24v13H20zM28 47h8M32 43v4',
  documents: 'M24 28h11l5 5v14H24zM35 28v5h5M27 38h10M27 42h10',
  downloads: 'M32 27v14M26 36l6 6 6-6M24 46h16',
  music: 'M28 44V30l12-3v14M28 44a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM40 41a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  pictures: 'M21 29h22v17H21zM21 42l6-6 5 5 4-4 7 7M37 33.5h.01',
  videos: 'M21 30h16v14H21zM37 35l7-4v12l-7-4',
  templates: 'M24 28h16v19H24zM28 33h8M28 37h8M28 41h5',
  public: 'M32 36a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM24 47c1-5 4.5-7 8-7s7 2 8 7',
  share: 'M27 38a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM38 32a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM38 45a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM29.7 33.5l5.6-3M29.7 36.5l5.6 3',
  lock: 'M26 36h12v10H26zM28.5 36v-3a3.5 3.5 0 0 1 7 0v3',
  symlink: 'M25 44c0-8 4-12 12-12M33 28l4 4-4 4',
};

export function Folder({ size = 64, emblem, open = false, className, style }) {
  const g = useId();
  return (
    <svg className={className} style={style} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id={`${g}f`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ef3a52" />
          <stop offset="1" stopColor="#b80d29" />
        </linearGradient>
        <linearGradient id={`${g}b`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8e0a20" />
          <stop offset="1" stopColor="#5e0615" />
        </linearGradient>
      </defs>
      <path d="M6 13a3 3 0 0 1 3-3h15l5 5h26a3 3 0 0 1 3 3v31H6z" fill={`url(#${g}b)`} />
      <rect x="10" y="17" width="44" height="12" rx="1.5" fill="#f2f0eb" opacity=".92" transform={open ? 'rotate(-4 32 23)' : undefined} />
      <path d={open ? 'M4 27a3 3 0 0 1 3-3h52l-3 28a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3z' : 'M5 25a3 3 0 0 1 3-3h48a3 3 0 0 1 3 3v25a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3z'} fill={`url(#${g}f)`} />
      <path d="M5 25a3 3 0 0 1 3-3h48a3 3 0 0 1 3 3v1H5z" fill="#fff" opacity=".18" />
      {emblem && EMBLEM[emblem] && (
        <path d={EMBLEM[emblem]} transform="translate(0 1)" fill="none" stroke="#4a0510" strokeOpacity=".75" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      )}
    </svg>
  );
}

// Each type: band colour, band label, glyph drawn in the sheet.
const TYPES = {
  text: { band: '#6e6c74', label: 'TXT', glyph: 'lines' },
  markdown: { band: '#3d3d45', label: 'MD', glyph: 'md' },
  log: { band: '#8e0a20', label: 'LOG', glyph: 'lines' },
  pdf: { band: '#c8102e', label: 'PDF', glyph: 'pdf' },
  image: { band: '#d9472b', label: 'IMG', glyph: 'image' },
  audio: { band: '#d88a1c', label: 'AUD', glyph: 'note' },
  video: { band: '#6a3fb5', label: 'VID', glyph: 'film' },
  archive: { band: '#7a5a3a', label: 'ZIP', glyph: 'zip' },
  code: { band: '#2d6fd6', label: 'SRC', glyph: 'code' },
  html: { band: '#e0662a', label: 'HTML', glyph: 'code' },
  json: { band: '#c9a227', label: 'JSON', glyph: 'braces' },
  script: { band: '#2e9a52', label: 'SH', glyph: 'prompt' },
  package: { band: '#17171a', label: 'PKG', glyph: 'box' },
  font: { band: '#34343b', label: 'FONT', glyph: 'font' },
  sheet: { band: '#1f8a4c', label: 'XLS', glyph: 'grid' },
  key: { band: '#17171a', label: 'KEY', glyph: 'key' },
  unknown: { band: '#55545c', label: '', glyph: 'q' },
};

function Glyph({ kind, color }) {
  const s = { fill: 'none', stroke: color, strokeWidth: 2.4, strokeLinecap: 'round', strokeLinejoin: 'round' };
  switch (kind) {
    case 'lines': return <path {...s} d="M20 22h20M20 28h24M20 34h18M20 40h22" strokeWidth="2" opacity=".55" />;
    case 'md': return <path {...s} d="M18 38V24l6 7 6-7v14M38 24v14M34 34l4 4 4-4" />;
    case 'pdf': return <path {...s} d="M22 40c4-3 7-9 8-16 1 8 5 13 12 15-6-1-14 0-20 1z" />;
    case 'image': return <><path {...s} d="M18 22h28v20H18zM18 38l7-7 6 6 4-4 11 9" /><circle cx="39" cy="27" r="2.4" fill={color} /></>;
    case 'note': return <path {...s} d="M27 40V24l13-3v16M27 40a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0zM40 37a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0z" />;
    case 'film': return <path {...s} d="M19 23h26v19H19zM19 28h26M19 37h26M25 23v5M31 23v5M37 23v5M25 37v5M31 37v5M37 37v5" />;
    case 'zip': return <path {...s} d="M32 12v4M30 16h4M32 20v4M30 24h4M32 28v4M28 32h8v8h-8z" />;
    case 'code': return <path {...s} d="M26 25l-7 7 7 7M38 25l7 7-7 7M34 22l-4 20" />;
    case 'braces': return <path {...s} d="M26 22c-4 0-4 2-4 5s0 5-3 5c3 0 3 2 3 5s0 5 4 5M38 22c4 0 4 2 4 5s0 5 3 5c-3 0-3 2-3 5s0 5-4 5" />;
    case 'prompt': return <path {...s} d="M20 26l7 6-7 6M30 40h13" />;
    case 'box': return <path {...s} d="M32 20l12 6v12l-12 6-12-6V26zM20 26l12 6 12-6M32 32v12" />;
    case 'font': return <path {...s} d="M20 41l7-19 7 19M22.5 35h9M37 34a4 4 0 1 0 8 0v7M45 34a4 4 0 1 0-8 0" />;
    case 'grid': return <path {...s} d="M19 22h26v20H19zM19 29h26M19 35h26M28 22v20M37 22v20" strokeWidth="2" />;
    case 'key': return <path {...s} d="M26 38a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM30 31l14 0M40 31v4M44 31v3" />;
    default: return <path {...s} d="M27 27a5 5 0 1 1 7 4.6c-1.2.5-2 1.6-2 3v1.4M32 41h.01" />;
  }
}

export function FileSheet({ size = 64, type = 'unknown', label, className, style }) {
  const g = useId();
  const t = TYPES[type] || TYPES.unknown;
  const text = label ?? t.label;
  return (
    <svg className={className} style={style} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id={g} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fbfaf6" />
          <stop offset="1" stopColor="#e6e1d6" />
        </linearGradient>
      </defs>
      <path d="M13 6h27l11 11v39a2 2 0 0 1-2 2H13a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z" fill={`url(#${g})`} />
      <path d="M40 6v9a2 2 0 0 0 2 2h9z" fill="#cfc9bc" />
      <Glyph kind={t.glyph} color={t.band} />
      {text && (
        <>
          <path d="M11 47h40v9a2 2 0 0 1-2 2H13a2 2 0 0 1-2-2z" fill={t.band} />
          <text x="31" y="55.2" textAnchor="middle" fontFamily="Geist Mono, ui-monospace, monospace" fontWeight="700" fontSize={text.length > 3 ? 7 : 8.4} letterSpacing=".6" fill="#fff">{text}</text>
        </>
      )}
    </svg>
  );
}

export function TrashIcon({ size = 64, full = false, className }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <path d="M14 18h36l-3 38a3 3 0 0 1-3 3H20a3 3 0 0 1-3-3z" fill="#34343b" />
      <path d="M14 18h36l-.4 5H14.4z" fill="#000" opacity=".25" />
      {full && <path d="M20 18c2-6 6-8 9-5 2-5 8-5 10 0 3-2 6 0 7 5z" fill="#f2f0eb" />}
      <rect x="10" y="12" width="44" height="7" rx="2" fill="#c8102e" />
      <rect x="26" y="8" width="12" height="5" rx="1.5" fill="#8e0a20" />
      <path d="M25 28v22M32 28v22M39 28v22" stroke="#17171a" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

export function DriveIcon({ size = 64, className }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect x="8" y="20" width="48" height="26" rx="4" fill="#26262b" />
      <rect x="8" y="20" width="48" height="8" rx="4" fill="#34343b" />
      <rect x="14" y="36" width="20" height="3" rx="1.5" fill="#6e6c74" />
      <circle cx="47" cy="37.5" r="3" fill="#c8102e" />
    </svg>
  );
}

// Choose the right picture for a filesystem node.
const EXT = {
  txt: 'text', md: 'markdown', log: 'log', pdf: 'pdf', png: 'image', jpg: 'image', jpeg: 'image', gif: 'image', webp: 'image', svg: 'image',
  mp3: 'audio', wav: 'audio', ogg: 'audio', oga: 'audio', opus: 'audio', flac: 'audio', m4a: 'audio', aac: 'audio', mp4: 'video', m4v: 'video', mkv: 'video', webm: 'video', mov: 'video', ogv: 'video', avif: 'image', bmp: 'image', ico: 'image',
  zip: 'archive', gz: 'archive', tar: 'archive', xz: 'archive', '7z': 'archive', deb: 'package', pkg: 'package', dmg: 'package', appimage: 'package',
  js: 'code', jsx: 'code', ts: 'code', py: 'code', rs: 'code', c: 'code', css: 'code', html: 'html', htm: 'html', json: 'json',
  sh: 'script', bash: 'script', ttf: 'font', otf: 'font', woff2: 'font', csv: 'sheet', xlsx: 'sheet', pem: 'key', key: 'key', gpg: 'key', asc: 'key',
};

export const typeOf = name => {
  const m = /\.([a-z0-9]+)$/i.exec(name);
  if (!m) return /^(readme|license|notes|todo)$/i.test(name) || name.startsWith('.') ? 'text' : 'unknown';
  return EXT[m[1].toLowerCase()] || 'unknown';
};

export function NodeIcon({ node, size = 64, emblem, className }) {
  if (!node) return null;
  if (node.type === 'dir') return <Folder size={size} emblem={emblem || (node.link ? 'symlink' : node.locked ? 'lock' : undefined)} className={className} />;
  return <FileSheet size={size} type={typeOf(node.name)} className={className} />;
}
