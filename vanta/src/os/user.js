// Who the fake Linux machine thinks you are. Your name from setup becomes
// your username; the machine is always called vanta.
export const HOST = 'vanta';

export function userName() {
  const n = (localStorage.getItem('vanta.name') || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '').slice(0, 16);
  return /^[a-z]/.test(n) ? n : n ? `u${n}` : 'guest';
}

export const homeDir = () => `/home/${userName()}`;
export const realName = () => localStorage.getItem('vanta.name') || 'Guest';
