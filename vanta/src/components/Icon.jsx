// VANTA's line icons: 2px, square ends, drawn on a 24 grid.
const P = {
  back: 'M20 12H5M11 6l-6 6 6 6',
  forward: 'M4 12h15M13 6l6 6-6 6',
  reload: 'M19 12a7 7 0 1 1-2.05-4.95M19 4v4h-4',
  stop: 'M6 6l12 12M18 6L6 18',
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  star: 'M12 3.5l2.6 5.7 6.2.6-4.7 4.2 1.4 6.2L12 17l-5.5 3.2 1.4-6.2-4.7-4.2 6.2-.6z',
  download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  puzzle: 'M8 5h3.5a1.5 1.5 0 0 1 3 0H18v4.5a1.5 1.5 0 0 1 0 3V18h-4.5a1.5 1.5 0 0 0-3 0H6v-4.5a1.5 1.5 0 0 0 0-3V5z',
  user: 'M12 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20c1.5-3.5 4.5-5 7.5-5s6 1.5 7.5 5',
  shield: 'M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z',
  clock: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 7.5V12l3 2',
  share: 'M12 3v12M7 8l5-5 5 5M5 13v7h14v-7',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  plus: 'M12 5v14M5 12h14',
  x: 'M7 7l10 10M17 7L7 17',
  check: 'M5 12.5l4.5 4.5L19 7',
  key: 'M8 19a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM11 12l8-8M16 7l2.5 2.5M14 9l2 2',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5L20 20',
  globe: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM3.5 12h17M12 3.5c3 3 3 14 0 17-3-3-3-14 0-17z',
  arrow: 'M4 12h14M13 6l6 6-6 6',
  minimize: 'M6 12h12',
  maximize: 'M6 6h12v12H6z',
  speaker: 'M4 9h4l5-4v14l-5-4H4zM16.5 9a4 4 0 0 1 0 6',
  window: 'M3 5h18v14H3zM3 9h18',
  bookmarks: 'M6 4h12v16l-6-4-6 4z',
  history: 'M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4M12 8v4l3 2',
  incognito: 'M3 11h18M6 11l2-6h8l2 6M8 19a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM16 19a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM10.5 16.5h3',
  card: 'M3 6h18v12H3zM3 10h18M7 15h4',
  pin: 'M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6',
  import: 'M12 3v11M7 9l5 5 5-5M4 14v6h16v-6',
  shop: 'M4 9l1.5-5h13L20 9M4 9h16v11H4zM9 20v-6h6v6',
  print: 'M7 9V4h10v5M6 18H4v-8h16v8h-2M7 14h10v6H7z',
  translate: 'M4 5h10M9 3v2M6 5c0 4 3 7 7 8M12 5c0 4-3 7-7 8M13 21l4-9 4 9M14.5 18h5',
  save: 'M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6',
  cast: 'M3 7V5h18v14h-6M3 11a8 8 0 0 1 8 8M3 15a4 4 0 0 1 4 4M3 19h.01',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2',
  tools: 'M14.5 6.5a4 4 0 0 0 5 5l-9 9a2.1 2.1 0 0 1-3-3l9-9a4 4 0 0 0-2-2z',
  gauge: 'M4 18a8 8 0 1 1 16 0M12 18l4-6',
  folder: 'M3 6h6l2 2h10v11H3z',
  terminal: 'M3 5h18v14H3zM7 10l3 2.5L7 15M12 15h5',
  code: 'M9 7l-5 5 5 5M15 7l5 5-5 5',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 13.5l1.6 1-2 3.4-1.8-.7a7 7 0 0 1-2.2 1.3L14.8 21h-4l-.4-2.5a7 7 0 0 1-2.2-1.3l-1.8.7-2-3.4 1.6-1a7 7 0 0 1 0-3l-1.6-1 2-3.4 1.8.7a7 7 0 0 1 2.2-1.3L10.8 3h4l.4 2.5a7 7 0 0 1 2.2 1.3l1.8-.7 2 3.4-1.6 1a7 7 0 0 1 0 3z',
  exit: 'M14 4h6v16h-6M10 8l-4 4 4 4M6 12h10',
  cursor: 'M5 3l14 7-6 2-2 6z',
  device: 'M7 3h10v18H7zM11 18h2',
  chevron: 'M9 6l6 6-6 6',
  chevdown: 'M6 9l6 6 6-6',
  chevup: 'M6 15l6-6 6 6',
  menu: 'M4 7h16M4 12h16M4 17h16',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  sort: 'M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4',
  copy: 'M8 8h12v12H8zM4 16V4h12',
  cut: 'M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.5 7.5L20 19M8.5 16.5L20 5',
  paste: 'M9 4h6v3H9zM7 5H5v16h14V5h-2',
  rename: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v6M12 7.5h.01',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  eyeoff: 'M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3 3.9M6.5 6.6A17 17 0 0 0 2 12s3.5 7 10 7a10 10 0 0 0 4.4-1M9.9 9.9a3 3 0 0 0 4.2 4.2',
  filter: 'M3 5h18l-7 8v6l-4 2v-8z',
  ban: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM5.6 5.6l12.8 12.8',
  play: 'M7 4l13 8-13 8z',
  pause: 'M7 4h4v16H7zM13 4h4v16h-4z',
  dock: 'M3 4h18v16H3zM3 14h18',
  dockright: 'M3 4h18v16H3zM14 4v16',
  undock: 'M8 8h12v12H8zM4 16V4h12',
  bug: 'M8 9h8v6a4 4 0 0 1-8 0zM9 9V7a3 3 0 0 1 6 0v2M4 13h4M16 13h4M5 8l3 2M19 8l-3 2M5 19l3-2M19 19l-3-2',
  network: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  db: 'M12 9c4.4 0 8-1.3 8-3s-3.6-3-8-3-8 1.3-8 3 3.6 3 8 3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',
  sidebar: 'M3 4h18v16H3zM9 4v16',
  monitor: 'M3 4h18v12H3zM8 20h8M12 16v4',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  access: 'M12 6a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM4 8l8 2 8-2M12 10v5l-3 7M12 15l3 7',
  lang: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18',
  reset: 'M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4',
  power: 'M12 3v9M6.3 6.3a8 8 0 1 0 11.4 0',
  sliders: 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4',
  mic: 'M9 3h6v10H9zM5 11a7 7 0 0 0 14 0M12 18v3',
  camera: 'M3 7h4l2-3h6l2 3h4v13H3zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4',
  image: 'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M15.5 9.5h.01',
  music: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  video: 'M3 6h13v12H3zM16 10l5-3v10l-5-3',
  doc: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6',
  star2: 'M12 3.5l2.6 5.7 6.2.6-4.7 4.2 1.4 6.2L12 17l-5.5 3.2 1.4-6.2-4.7-4.2 6.2-.6z',
  recent: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  desktop: 'M3 4h18v12H3zM8 20h8',
  server: 'M4 4h16v6H4zM4 14h16v6H4zM8 7h.01M8 17h.01',
  plusbox: 'M4 4h16v16H4zM12 8v8M8 12h8',
  up: 'M12 19V5M6 11l6-6 6 6',
  palette: 'M12 20.5a8.5 8.5 0 1 1 8.5-8.5c0 2.5-2 3.5-4 3.5h-2a2 2 0 0 0-1.4 3.4c.6.6.2 1.6-1.1 1.6zM7.5 11.5h.01M10 7.5h.01M15 7.5h.01',
  cookie: 'M20.5 12A8.5 8.5 0 1 1 12 3.5a3 3 0 0 0 4 3.5 3 3 0 0 0 4.5 5zM9 10h.01M8 15h.01M13 14h.01',
  browser: 'M3 5h18v14H3zM3 9h18M6 7h.01M9 7h.01',
  building: 'M5 20V4h10v16M15 9h4v11M3 20h18M8 8h4M8 12h4M8 16h4',
  external: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  more: 'M12 5h.01M12 12h.01M12 19h.01',
  filter2: 'M4 6h16M7 12h10M10 18h4',
  folderopen: 'M3 7V5h7l2 2h9v3M3 7v12h15l3-9H6l-3 9',
  export: 'M12 15V3M7 8l5-5 5 5M5 14v6h14v-6',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5',
  file: 'M6 3h8l4 4v14H6zM14 3v4h4',
  flask: 'M9 3h6M10 3v6l-5 10h14L14 9V3M7.5 14h9',
  task: 'M4 5h16v14H4zM8 15V11M12 15V8M16 15v-3',
};

export function Icon({ name, size = 18, filled = false, className, style }) {
  if (name === 'vmark') {
    return (
      <svg className={className} style={style} width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
        <polygon points="6,10 33,10 50,60 67,10 94,10 50,94" fill="currentColor" />
      </svg>
    );
  }
  if (name === 'dots') {
    return (
      <svg className={className} style={style} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
        {[5, 12, 19].map(y => <rect key={y} x="10.4" y={y - 1.6} width="3.2" height="3.2" fill="currentColor" />)}
      </svg>
    );
  }
  return (
    <svg className={className} style={style} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"
      fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="square" strokeLinejoin="miter">
      <path d={P[name] || P.globe} />
    </svg>
  );
}
