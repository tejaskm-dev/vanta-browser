// What VANTA "imported" from the previous browser. Staged, all of it: nothing
// here was read from the machine. Edit freely; this is story content.
import { FEED } from '../lib/staged.js';

const H = 3600e3, D = 24 * H;
const day0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); };

const SITES = [
  ['https://mulearn.org/', 'μLearn'],
  ['https://en.wikipedia.org/wiki/Candle', 'Candle - Wikipedia'],
  ['https://github.com/tauri-apps/tauri', 'tauri-apps/tauri: Build smaller, faster, and more secure desktop applications'],
  ['https://stackoverflow.com/questions/72238175', 'Why useEffect running twice and how to handle it well in React?'],
  ['https://www.youtube.com/watch?v=jfKfPfyJRdk', 'lofi hip hop radio - beats to relax/study to'],
  ['https://en.wikipedia.org/wiki/Bran_Castle', 'Bran Castle - Wikipedia'],
  ['https://developer.mozilla.org/en-US/docs/Web/CSS/clip-path', 'clip-path - CSS: Cascading Style Sheets | MDN'],
  ['https://mail.google.com/mail/u/0/#inbox', 'Inbox (3)'],
  ['https://www.timeanddate.com/sun/', 'Sunrise and sunset times'],
  ['https://en.wikipedia.org/wiki/Envelope', 'Envelope - Wikipedia'],
  ['https://en.wikipedia.org/wiki/Sealing_wax', 'Sealing wax - Wikipedia'],
  ['https://translate.google.com/?sl=la&tl=en', 'Google Translate'],
];

// Most recent first. Two entries sit at an hour nobody remembers browsing.
export function importedHistory() {
  const t0 = day0();
  const out = [];
  let id = 1;
  const push = (url, title, time) => out.push({ id: `i${id++}`, url, title, time, imported: true });
  FEED.forEach((q, i) => {
    const time = t0 - Math.floor(i / 4) * D + (21 - (i % 4) * 3) * H - i * 7 * 60e3;
    push(`https://www.google.com/search?q=${encodeURIComponent(q)}`, `${q} - Google Search`, time);
  });
  SITES.forEach(([u, t], i) => push(u, t, t0 - Math.floor(i / 3) * D + (16 - (i % 3) * 2) * H + i * 11 * 60e3));
  push('https://www.google.com/search?q=who+sent+me+this+envelope', 'who sent me this envelope - Google Search', t0 - D + 3 * H + 13 * 60e3);
  push('https://www.google.com/search?q=why+do+i+wake+up+at+3am', 'why do i wake up at 3am - Google Search', t0 - 2 * D + 3 * H + 13 * 60e3);
  return out.sort((a, b) => b.time - a.time);
}

let n = 0;
const bm = (title, url, parent = 'bar') => ({ id: `b${++n}`, type: 'url', title, url, parent, added: Date.now() - n * D });
const folder = (title, parent, id) => ({ id, type: 'folder', title, parent, added: Date.now() - 9 * D });

export function defaultBookmarks() {
  n = 0;
  return [
    bm('μLearn', 'https://mulearn.org/'),
    bm('Files', 'vanta://files'),
    bm('Terminal', 'vanta://terminal'),
    folder('Imported', 'bar', 'f-imported'),
    bm('MDN Web Docs', 'https://developer.mozilla.org/', 'f-imported'),
    bm('GitHub', 'https://github.com/', 'f-imported'),
    bm('Wikipedia', 'https://en.wikipedia.org/', 'f-imported'),
    bm('Stack Overflow', 'https://stackoverflow.com/', 'f-imported'),
    bm('YouTube', 'https://www.youtube.com/', 'f-imported'),
    bm('Bran Castle - Wikipedia', 'https://en.wikipedia.org/wiki/Bran_Castle', 'f-imported'),
    bm('Sunrise and sunset times', 'https://www.timeanddate.com/sun/', 'f-imported'),
    bm('Tauri', 'https://tauri.app/', 'other'),
    bm('React', 'https://react.dev/', 'other'),
  ];
}

// The installer nobody remembers downloading, and the card it came with.
export function seedDownloads() {
  const t = day0() - D + 3 * H + 13 * 60e3;
  return [
    { id: 'd1', name: 'VANTA-Setup.pkg', url: 'https://vanta.invalid/setup/VANTA-Setup.pkg', size: 94371840, received: 94371840, state: 'complete', time: t, path: '~/Downloads/VANTA-Setup.pkg' },
    { id: 'd2', name: 'invitation.txt', url: 'vanta://welcome/invitation.txt', size: 412, received: 412, state: 'complete', time: t + 60e3, path: '~/Downloads/invitation.txt' },
  ];
}

// Twenty-one saved logins. Passwords never show.
export function savedPasswords(user = 'guest') {
  const sites = ['accounts.google.com', 'github.com', 'mulearn.org', 'instagram.com', 'discord.com', 'linkedin.com', 'leetcode.com',
    'figma.com', 'notion.so', 'spotify.com', 'netflix.com', 'amazon.in', 'flipkart.com', 'irctc.co.in', 'canva.com', 'medium.com',
    'reddit.com', 'x.com', 'stackoverflow.com', 'vercel.com', 'vanta.invalid'];
  return sites.map((host, i) => ({ id: `p${i}`, host, user: host === 'vanta.invalid' ? 'guest-list' : `${user}${i % 3 ? '' : '.' + (i + 2) * 7}` }));
}

// Installed extensions. One came with the browser and answers to "your organization".
export function defaultExtensions() {
  return [
    { id: 'e-guest', name: 'Guest List', version: '1.0.0', desc: 'Keeps the list of who is expected.', publisher: 'Your organization', enabled: true, pinned: true, managed: true, perms: ['Read your browsing history', 'Read and change all your data on all websites', 'Know when you are idle'] },
    { id: 'e-shield', name: 'VANTA Shield', version: '3.2.1', desc: 'Blocks trackers and the ads that follow them.', publisher: 'VANTA', enabled: true, pinned: false, perms: ['Block content on any page'] },
    { id: 'e-dark', name: 'Night Reader', version: '0.9.4', desc: 'Dark mode for every website.', publisher: 'μLearn Labs', enabled: false, pinned: false, perms: ['Read and change all your data on all websites'] },
    { id: 'e-pal', name: 'Colour Picker', version: '2.0.3', desc: 'Pick any colour from a page.', publisher: 'μLearn Labs', enabled: true, pinned: false, perms: ['Read and change all your data on the current site'] },
  ];
}
