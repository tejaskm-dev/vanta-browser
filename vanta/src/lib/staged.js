// Everything VANTA "finds" is staged. Nothing on the machine is read: these
// numbers and entries are written here, for the story.
export const SOURCE = { name: 'Your previous browser', meta: 'Last used today' };

export const KINDS = [
  { id: 'history', label: 'History', icon: 'clock', art: 'history', count: 2791, unit: 'pages' },
  { id: 'bookmarks', label: 'Bookmarks', icon: 'star', art: 'bookmarks', count: 63, unit: 'saved' },
  { id: 'passwords', label: 'Passwords', icon: 'key', art: 'key', count: 21, unit: 'logins' },
  { id: 'searches', label: 'Searches', icon: 'search', art: 'search', count: 1307, unit: 'queries' },
];
export const TOTAL = KINDS.reduce((n, k) => n + k.count, 0); // 4,182

// Shown blurred as they stream past. Two are meant to be caught.
export const FEED = [
  'how to center a div', 'lecture notes unit 3 pdf', 'mulearn karma points', 'cheap flights kochi',
  'why is my laptop so loud', 'boo 26 results', 'is it normal to feel watched', 'inbox (3)',
  'lofi beats to study to', 'react useeffect runs twice', 'nearest open pharmacy', 'how long do candles burn',
  'who sent me this envelope', 'weather tonight', 'git undo last commit', 'tauri window transparent',
  'old castle wallpapers', 'how to sleep faster', 'ticket booking', 'translate latin phrase',
];
