// Generated art for the browser (design/vanta-art/raw, cut by tools/cut-art.py):
// New Tab wallpapers and profile pictures.
const byName = glob => Object.fromEntries(Object.entries(glob).map(([k, v]) => [k.split('/').pop().replace(/\.webp$/, ''), v]));
const WALLS = byName(import.meta.glob('../assets/ui/walls/*.webp', { eager: true, import: 'default' }));
const PICS = byName(import.meta.glob('../assets/ui/avatars/*.webp', { eager: true, import: 'default' }));

export const WALLPAPERS = [
  { id: 'crimson', label: 'Crimson' },
  { id: 'nightfall', label: 'Nightfall' },
  { id: 'letters', label: 'Letters' },
  { id: 'none', label: 'Plain' },
].map(w => ({ ...w, src: WALLS[w.id] || null, thumb: WALLS[`${w.id}-thumb`] || null }));

export const wallpaper = id => WALLPAPERS.find(w => w.id === id) || WALLPAPERS[0];

export const AVATARS = ['bat', 'rose', 'key', 'candle', 'moon', 'raven', 'knight', 'hourglass']
  .map(id => ({ id, label: id[0].toUpperCase() + id.slice(1), src: PICS[id] }));

// 'auto' picks one from the name, so every player starts with their own;
// 'letter' is the plain initial.
export function avatarFor(setting, name = '') {
  if (setting === 'letter') return null;
  const chosen = AVATARS.find(a => a.id === setting);
  if (chosen) return chosen;
  let h = 7;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return AVATARS[h % AVATARS.length];
}
