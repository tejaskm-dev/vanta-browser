// Builds src/assets/media/boo26-certificate.pdf, the certificate in
// ~/Documents on VANTA's disk, with VANTA's own fonts (both OFL).
// pdf-lib can't embed variable fonts, so first make static copies with fontTools:
//   fonttools varLib.instancer node_modules/@fontsource-variable/cormorant-garamond/files/cormorant-garamond-latin-wght-normal.woff2 wght=500 -o serif.ttf
//   (the same for …-wght-italic.woff2 → italic.ttf, and geist-latin-wght-normal.woff2 wght=450 → sans.ttf, saved unflavored)
//   node scripts/make-certificate.mjs <folder with serif.ttf italic.ttf sans.ttf>
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';

const root = fileURLToPath(new URL('..', import.meta.url));
const dir = process.argv[2];
if (!dir) { console.error('usage: node scripts/make-certificate.mjs <fonts folder>'); process.exit(1); }
const font = n => readFileSync(`${dir}/${n}.ttf`);

const doc = await PDFDocument.create();
doc.registerFontkit(fontkit);
doc.setTitle('BOO! 26 — Certificate of participation');
doc.setAuthor('µLearn');
doc.setCreator('µLearn');
doc.setProducer('VANTA');

const serif = await doc.embedFont(font('serif'), { subset: true });
const italic = await doc.embedFont(font('italic'), { subset: true });
const sans = await doc.embedFont(font('sans'), { subset: true });

const PAPER = rgb(0.949, 0.937, 0.91);
const INK = rgb(0.043, 0.043, 0.051);
const SOFT = rgb(0.36, 0.35, 0.33);
const RED = rgb(0.784, 0.063, 0.18);
const W = 842, H = 595;

const centre = (page, text, f, size, y, color = INK, spacing = 0) => {
  const w = f.widthOfTextAtSize(text, size) + spacing * (text.length - 1);
  if (!spacing) return page.drawText(text, { x: (W - w) / 2, y, size, font: f, color });
  let x = (W - w) / 2;
  for (const ch of text) { page.drawText(ch, { x, y, size, font: f, color }); x += f.widthOfTextAtSize(ch, size) + spacing; }
};

// Page 1: the certificate.
const p1 = doc.addPage([W, H]);
p1.drawRectangle({ x: 0, y: 0, width: W, height: H, color: PAPER });
p1.drawRectangle({ x: 28, y: 28, width: W - 56, height: H - 56, borderColor: INK, borderWidth: 2.5 });
p1.drawRectangle({ x: 38, y: 38, width: W - 76, height: H - 76, borderColor: INK, borderWidth: 0.6 });
centre(p1, 'CERTIFICATE OF PARTICIPATION', sans, 10, 470, SOFT, 3.2);
centre(p1, 'BOO! 26', serif, 92, 368);
p1.drawRectangle({ x: W / 2 - 60, y: 350, width: 120, height: 2, color: RED });
centre(p1, 'This certifies that the bearer of this page', italic, 21, 300, INK);
centre(p1, 'took part in BOO! 26, and stayed until the end.', italic, 21, 274, INK);
centre(p1, 'Presented by µLearn', sans, 11, 224, SOFT);
// Signatures.
const sig = (x, label) => {
  p1.drawLine({ start: { x, y: 128 }, end: { x: x + 190, y: 128 }, thickness: 0.7, color: INK });
  p1.drawText(label, { x: x + (190 - sans.widthOfTextAtSize(label, 9)) / 2, y: 112, size: 9, font: sans, color: SOFT });
};
sig(118, 'Organising committee');
sig(W - 118 - 190, 'Campus lead');
// The seal.
p1.drawCircle({ x: W / 2, y: 128, size: 34, color: RED });
p1.drawCircle({ x: W / 2, y: 128, size: 25, borderColor: rgb(0.45, 0.02, 0.09), borderWidth: 2.5 });
centre(p1, '26', serif, 22, 120, PAPER);

// Page 2: it was blank when it was printed.
const p2 = doc.addPage([W, H]);
p2.drawRectangle({ x: 0, y: 0, width: W, height: H, color: PAPER });
centre(p2, 'You kept the lights on. Someone noticed.', italic, 15, 64, RED);

const out = `${root}src/assets/media/boo26-certificate.pdf`;
writeFileSync(out, await doc.save());
console.log('wrote', out);
