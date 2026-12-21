// Load the one picture and the fonts before anything plays.

export function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load ${url}`));
    img.src = url;
  });
}

export async function loadFonts() {
  if (!document.fonts) return;
  const sample = 'μLearn presents THE INVITATION Do you accept? 0123456789%';
  await Promise.all([
    document.fonts.load('normal 400 64px "Cormorant Garamond"', sample),
    document.fonts.load('italic 500 64px "Cormorant Garamond"', sample),
    document.fonts.load('normal 600 64px "Cormorant Garamond"', sample),
    document.fonts.load('normal 400 32px "Geist"', sample),
    document.fonts.load('normal 600 32px "Geist"', sample),
  ]).catch(() => {});
}

export async function loadAll(base, logo = 'thorn') {
  const names = { lens: 'lens-ring.webp', logo: `title-${logo === 'blade' ? 'blade' : 'thorn'}.webp` };
  const keys = Object.keys(names);
  const [imgs] = await Promise.all([
    Promise.all(keys.map(k => loadImage(new URL(names[k], base).href))),
    loadFonts(),
  ]);
  return Object.fromEntries(keys.map((k, i) => [k, imgs[i]]));
}
