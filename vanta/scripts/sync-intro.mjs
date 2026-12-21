// Copies the intro's pictures and sound into public/ so dev and the packaged
// app serve them from /intro-assets/. Fonts are bundled through src/lib/fonts.js.
import { cpSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const from = fileURLToPath(new URL('../../assets/v3/', import.meta.url));
const to = fileURLToPath(new URL('../public/intro-assets/', import.meta.url));
mkdirSync(to, { recursive: true });
for (const f of ['lens-ring.webp', 'title-thorn.webp', 'title-blade.webp', 'mulearn-asi.webp']) cpSync(from + f, to + f);
cpSync(from + 'audio/', to + 'audio/', { recursive: true });
console.log('[sync] intro assets copied');
