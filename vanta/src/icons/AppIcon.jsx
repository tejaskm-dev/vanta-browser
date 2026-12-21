// App icons for VANTA's built-in tools and pages: generated art, each glyph on a
// slanted red shard (design/vanta-art/raw/icons-c.png, cut by tools/cut-art.py).
// Menus keep the plain line icons in components/Icon.jsx.
const SRC = import.meta.glob('../assets/ui/icons/*.webp', { eager: true, import: 'default' });
const ICON = Object.fromEntries(Object.entries(SRC).map(([k, v]) => [k.split('/').pop().replace('.webp', ''), v]));

export const appIconSrc = app => ICON[app] || ICON.vanta;

export function AppIcon({ app, size = 48 }) {
  return <img className="app-icon" src={ICON[app] || ICON.vanta} width={size} height={size} alt="" draggable={false} />;
}

// The small picture a tab shows for VANTA's own pages.
export const PAGE_APP = {
  files: 'files', terminal: 'terminal', editor: 'editor', viewer: 'viewer', settings: 'settings', history: 'history',
  downloads: 'downloads', bookmarks: 'bookmarks', extensions: 'extensions', 'task-manager': 'task-manager', flags: 'devtools',
};
