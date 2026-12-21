// Every face VANTA uses ships inside the app: the lab machines may be offline.
// Family names match what the intro's canvas asks for ("Geist", "Cormorant Garamond").
import geist from '@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url';
import geistI from '@fontsource-variable/geist/files/geist-latin-wght-italic.woff2?url';
import mono from '@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2?url';
import archivo from '@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2?url';
import archivoI from '@fontsource-variable/archivo/files/archivo-latin-wdth-italic.woff2?url';
import corm from '@fontsource-variable/cormorant-garamond/files/cormorant-garamond-latin-wght-normal.woff2?url';
import cormI from '@fontsource-variable/cormorant-garamond/files/cormorant-garamond-latin-wght-italic.woff2?url';

export const FACES = [
  ['Geist', geist, { weight: '100 900' }],
  ['Geist', geistI, { weight: '100 900', style: 'italic' }],
  ['Geist Mono', mono, { weight: '100 900' }],
  ['Archivo', archivo, { weight: '100 900', stretch: '62% 125%' }],
  ['Archivo', archivoI, { weight: '100 900', stretch: '62% 125%', style: 'italic' }],
  ['Cormorant Garamond', corm, { weight: '300 700' }],
  ['Cormorant Garamond', cormI, { weight: '300 700', style: 'italic' }],
];

export function loadFonts() {
  return Promise.all(
    FACES.map(([family, url, desc]) => {
      const face = new FontFace(family, `url(${url}) format('woff2')`, desc);
      document.fonts.add(face);
      return face.load().catch(err => console.warn('[fonts]', family, err));
    }),
  );
}
